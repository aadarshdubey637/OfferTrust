"""Deterministic, explainable verification engine.

Every signal is a separate OfferVerificationCheck row. The aggregate status is computed by fixed rules
(`aggregate`) – never by AI. VERIFIED requires: verified organization + issuer confirmation/issuance
+ document/record integrity + no unacknowledged warnings. Admins cannot set VERIFIED directly.
"""

from __future__ import annotations

import uuid
from datetime import date

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.exceptions import Conflict, Forbidden, InvalidTransition, NotFound, ValidationFailed
from app.core.permissions import effective_org_verification, get_membership, is_admin, org_is_verified, require_member
from app.core.security import sha256_hex
from app.core.storage import get_storage
from app.models import (
    ExtractedOfferField,
    IssuerConfirmation,
    Offer,
    OfferDocument,
    OfferVerificationCheck,
    OfferVerificationEvent,
    Organization,
    Profile,
    User,
)
from app.models.enums import (
    CheckResult,
    CheckType,
    ConfirmationState,
    OfferSource,
    OfferStatus,
    OrgVerificationStatus,
    VerificationStatus,
)
from app.services import audit_service, duplicate_service, notification_service
from app.utils.text import normalize_text
from app.utils.time import utcnow

V = VerificationStatus
_ALL = set(V)
TRANSITIONS: dict[V, set[V]] = {s: _ALL - {s, V.PENDING} for s in V}
TRANSITIONS[V.PENDING] = _ALL - {V.PENDING}
TRANSITIONS[V.PROCESSING] = _ALL - {V.PROCESSING}  # processing may fall back to PENDING (e.g. org verification pending)
TRANSITIONS[V.REJECTED] = {V.NEEDS_REVIEW, V.EVIDENCE_REVIEW, V.DISPUTED}
TRANSITIONS[V.DISPUTED] = {V.NEEDS_REVIEW, V.EVIDENCE_REVIEW, V.REJECTED}
STICKY = {V.REJECTED, V.DISPUTED}  # automation may not leave these; an authorised admin must
NEGATIVE_LIFECYCLE = {OfferStatus.WITHDRAWN, OfferStatus.EXPIRED, OfferStatus.DECLINED}
CANDIDATE_PRIVATE_CHECKS = {
    CheckType.DOCUMENT_FORENSICS,
    CheckType.SENDER_IDENTITY,
    CheckType.ENTITY_FLAG,
    CheckType.DUPLICATE,
    CheckType.INCONSISTENCY,
    CheckType.PROMPT_INJECTION,
    CheckType.AI_ADVISORY,
}

Check = tuple[CheckType, CheckResult, str, str, dict]  # type, result, source, explanation, details


def _chk(t: CheckType, r: CheckResult, src: str, why: str, details: dict | None = None) -> Check:
    return (t, r, src, why, details or {})


# ---------- individual signals ----------
def _org_check(db: Session, offer: Offer) -> Check:
    if not offer.organization_id:
        return _chk(
            CheckType.ORGANIZATION_IDENTITY, CheckResult.UNKNOWN, "SYSTEM", "No organization is linked to this offer"
        )
    org = db.get(Organization, offer.organization_id)
    eff = effective_org_verification(org)
    if eff == OrgVerificationStatus.VERIFIED:
        return _chk(CheckType.ORGANIZATION_IDENTITY, CheckResult.PASS, "SYSTEM", "Issuer organization is verified")
    if eff == OrgVerificationStatus.PENDING:
        return _chk(
            CheckType.ORGANIZATION_IDENTITY,
            CheckResult.PENDING,
            "SYSTEM",
            "Issuer organization verification is pending",
        )
    return _chk(
        CheckType.ORGANIZATION_IDENTITY,
        CheckResult.UNKNOWN,
        "SYSTEM",
        f"Issuer organization is not verified ({eff.value})",
    )


def _latest_confirmation(db: Session, offer: Offer) -> IssuerConfirmation | None:
    return (
        db.execute(
            select(IssuerConfirmation)
            .where(
                IssuerConfirmation.offer_id == offer.id,
                IssuerConfirmation.offer_version == offer.version,
                IssuerConfirmation.organization_id == offer.organization_id,
            )
            .order_by(IssuerConfirmation.created_at.desc())
        )
        .scalars()
        .first()
    )


def _issuer_check(db: Session, offer: Offer) -> Check:
    T = CheckType.ISSUER_CONFIRMATION
    if not offer.organization_id:
        return _chk(T, CheckResult.UNKNOWN, "SYSTEM", "No issuer organization to confirm this offer")
    if offer.source == OfferSource.ISSUER_ISSUED:
        m = get_membership(db, offer.organization_id, offer.created_by)
        if m is None or "ISSUE_OFFERS" not in (m.permissions or []):
            return _chk(T, CheckResult.WARN, "SYSTEM", "Issuing member no longer holds issuing authority")
        return _chk(
            T, CheckResult.PASS, "ISSUER", "Offer was issued through the platform by an authorized organization member"
        )
    conf = _latest_confirmation(db, offer)
    if conf is None:
        return _chk(T, CheckResult.PENDING, "SYSTEM", "Awaiting confirmation from the issuing organization")
    if conf.result == "CONFIRMED":
        return _chk(
            T,
            CheckResult.PASS,
            "ISSUER",
            "Authorized organization member confirmed this offer",
            {"confirmed_at": conf.created_at.isoformat()},
        )
    if conf.result == "DENIED":
        return _chk(T, CheckResult.FAIL, "ISSUER", "The issuing organization denied issuing this offer")
    return _chk(T, CheckResult.WARN, "ISSUER", "The issuing organization could not confirm this offer")


def _norm(v) -> str:
    return normalize_text(str(v)) if v is not None else ""


def _reference_check(db: Session, offer: Offer) -> Check:
    T = CheckType.OFFER_REFERENCE
    if offer.source == OfferSource.ISSUER_ISSUED:
        return _chk(T, CheckResult.PASS, "ISSUER", "Offer record originates from the issuer")
    conf = _latest_confirmation(db, offer)
    if conf is None or conf.result != "CONFIRMED" or not conf.confirmed_fields:
        return _chk(T, CheckResult.UNKNOWN, "SYSTEM", "No issuer-asserted fields to compare")
    mism = []
    for f, v in conf.confirmed_fields.items():
        if f == "candidate_name":
            prof = db.get(Profile, offer.candidate_id)
            if prof and prof.full_name and not _name_match(prof.full_name, str(v)):
                mism.append(f)
            continue
        mine = getattr(offer, f, None)
        a = mine.isoformat() if isinstance(mine, date) else mine
        if _norm(a) != _norm(v):
            mism.append(f)
    if mism:
        return _chk(
            T,
            CheckResult.WARN,
            "ISSUER",
            "Issuer-asserted fields differ from the submitted offer",
            {"mismatched_fields": mism},
        )
    return _chk(
        T,
        CheckResult.PASS,
        "ISSUER",
        "Issuer-asserted fields match the submitted offer",
        {"compared_fields": sorted(conf.confirmed_fields)},
    )


def _name_match(a: str, b: str) -> bool:
    ta, tb = set(_norm(a).split()), set(_norm(b).split())
    return bool(ta and tb and (ta <= tb or tb <= ta) and len(ta & tb) >= min(2, len(ta), len(tb)))


def _effective_fields(db: Session, offer: Offer) -> dict[str, str]:
    out: dict[str, str] = {}
    for f in db.execute(select(ExtractedOfferField).where(ExtractedOfferField.offer_id == offer.id)).scalars():
        if f.confirmation_state == ConfirmationState.REJECTED:
            continue
        v = f.candidate_value if f.candidate_value is not None else f.value
        if v:
            out[f.field_name] = v
    return out


def _candidate_check(db: Session, offer: Offer, fields: dict[str, str]) -> Check:
    T = CheckType.CANDIDATE_MATCH
    if offer.source == OfferSource.ISSUER_ISSUED:
        return _chk(T, CheckResult.PASS, "ISSUER", "Issuer addressed the offer to this candidate account")
    prof = db.get(Profile, offer.candidate_id)
    name = fields.get("candidate_name")
    if not name or not prof or not prof.full_name:
        return _chk(T, CheckResult.UNKNOWN, "SYSTEM", "Candidate name could not be compared")
    if _name_match(prof.full_name, name):
        return _chk(T, CheckResult.PASS, "RULE", "Name on the document matches the candidate profile")
    return _chk(T, CheckResult.WARN, "RULE", "Name on the document differs from the candidate profile")


def _integrity_check(db: Session, offer: Offer, docs: list[OfferDocument]) -> Check:
    from app.services.offer_service import compute_record_hash

    T = CheckType.DOCUMENT_INTEGRITY
    if docs:
        for d in docs:
            try:
                ok = sha256_hex(get_storage().get(d.storage_object_id)) == d.document_hash
            except Exception:
                ok = False
            if not ok:
                return _chk(T, CheckResult.FAIL, "SYSTEM", "Stored document no longer matches its recorded hash")
        return _chk(
            T,
            CheckResult.PASS,
            "SYSTEM",
            "Stored document(s) match their recorded SHA-256 hashes",
            {"basis": "DOCUMENT", "documents": len(docs)},
        )
    if offer.source == OfferSource.ISSUER_ISSUED:
        if offer.record_hash and offer.record_hash == compute_record_hash(offer):
            return _chk(T, CheckResult.PASS, "SYSTEM", "Offer record matches its recorded hash", {"basis": "RECORD"})
        return _chk(T, CheckResult.FAIL, "SYSTEM", "Offer record does not match its recorded hash")
    return _chk(T, CheckResult.UNKNOWN, "SYSTEM", "No document uploaded to check")


def _duplicate_check(db: Session, offer: Offer) -> Check:
    T = CheckType.DUPLICATE
    sig = duplicate_service.public_signal(duplicate_service.classify(db, offer))
    st = sig["duplicate_status"]
    res = (
        CheckResult.UNKNOWN
        if st == "NOT_ANALYZED"
        else CheckResult.PASS
        if st == "NONE"
        else CheckResult.WARN
        if sig["requires_review"]
        else CheckResult.INFO
    )
    return _chk(
        T,
        res,
        "RULE",
        sig["privacy_safe_message"],
        {k: sig[k] for k in ("duplicate_status", "requires_review", "match_count")},
    )


def _inconsistency_check(db: Session, offer: Offer, fields: dict[str, str], docs: list[OfferDocument]) -> Check:
    T = CheckType.INCONSISTENCY
    issues: list[str] = []

    def d(name):
        try:
            return date.fromisoformat(fields[name]) if name in fields else None
        except ValueError:
            return None

    iss, join, exp = (
        d("issue_date") or offer.issue_date,
        d("joining_date") or offer.joining_date,
        d("expiry_date") or offer.expiry_date,
    )
    if iss and join and join < iss:
        issues.append("JOINING_BEFORE_ISSUE")
    if iss and exp and exp < iss:
        issues.append("EXPIRY_BEFORE_ISSUE")
    try:
        fixed, var, ctc = (
            float(fields[k]) if k in fields else None for k in ("fixed_pay", "variable_pay", "annual_ctc")
        )
        if ctc and fixed is not None and (fixed + (var or 0)) > ctc * 1.01:
            issues.append("COMPONENTS_EXCEED_TOTAL_CTC")
    except ValueError:
        issues.append("UNPARSEABLE_AMOUNT")
    if offer.organization_id and "company_legal_name" in fields:
        org = db.get(Organization, offer.organization_id)
        doc_name = _norm(fields["company_legal_name"])
        names = {org.normalized_name, _norm(org.display_name)}
        if doc_name and not any(n and (n in doc_name or doc_name in n) for n in names):
            issues.append("COMPANY_NAME_MISMATCH")
    for name, attr in (("job_title", "job_title"), ("offer_reference", "offer_reference")):
        if (
            name in fields
            and getattr(offer, attr)
            and _norm(fields[name]) != _norm(getattr(offer, attr))
            and offer.source == OfferSource.ISSUER_ISSUED
        ):
            issues.append(f"{name.upper()}_MISMATCH")
    if docs and not {"job_title", "company_legal_name"} <= set(fields):
        issues.append("KEY_FIELDS_MISSING")
    if issues:
        return _chk(T, CheckResult.WARN, "RULE", "Rule-based consistency analysis found issues", {"issues": issues})
    if not docs:
        return _chk(T, CheckResult.UNKNOWN, "RULE", "No document to analyse")
    return _chk(T, CheckResult.PASS, "RULE", "No consistency issues detected by rules")


FREE_MAIL = {
    "gmail.com",
    "googlemail.com",
    "yahoo.com",
    "yahoo.in",
    "outlook.com",
    "hotmail.com",
    "live.com",
    "proton.me",
    "protonmail.com",
    "icloud.com",
    "rediffmail.com",
    "aol.com",
    "mail.com",
    "yandex.com",
}


def _forensics_check(docs: list[OfferDocument]) -> Check:
    T = CheckType.DOCUMENT_FORENSICS
    if not docs:
        return _chk(T, CheckResult.UNKNOWN, "RULE", "No document to examine")
    analysed = [(d.analysis or {}).get("forensics") for d in docs if (d.analysis or {}).get("forensics")]
    if not analysed:
        return _chk(T, CheckResult.UNKNOWN, "RULE", "Forensic analysis has not run yet")
    sigs = [s for f in analysed for s in f.get("signals", [])]
    strong = [s for s in sigs if s["severity"] in ("MEDIUM", "HIGH")]
    det = {
        "signals": [{"code": s["code"], "severity": s["severity"], "message": s["message"]} for s in sigs],
        "analysis_version": analysed[0].get("version"),
    }
    if strong:
        return _chk(
            T,
            CheckResult.WARN,
            "RULE",
            "The PDF shows signs that it may have been edited or altered; a reviewer should look at it",
            det,
        )
    if sigs:
        return _chk(T, CheckResult.INFO, "RULE", "Minor file-history observations (not suspicious on their own)", det)
    return _chk(
        T,
        CheckResult.PASS,
        "RULE",
        "No editing or concealment signals found in the PDF structure (this is not proof of authenticity)",
        det,
    )


def _sender_check(db: Session, offer: Offer, fields: dict[str, str], docs: list[OfferDocument]) -> Check:
    """Compares the contact on the letter with the organization's verified domain; optionally consults a registry."""
    from app.integrations.company_verification.registry import get_registry

    T = CheckType.SENDER_IDENTITY
    contact = fields.get("hr_contact", "")
    if not docs or "@" not in contact:
        return _chk(T, CheckResult.UNKNOWN, "RULE", "The document names no contact email to compare")
    domain = contact.rsplit("@", 1)[1].strip().lower()
    org = db.get(Organization, offer.organization_id) if offer.organization_id else None
    det: dict = {"contact_domain": domain}
    if domain in FREE_MAIL:
        return _chk(
            T,
            CheckResult.WARN,
            "RULE",
            "The letter's HR contact uses a free personal email domain, which genuine employers rarely use",
            det,
        )
    if org is None:
        return _chk(T, CheckResult.UNKNOWN, "RULE", "No linked organization to compare the contact domain with", det)
    issues, ok = [], False
    od = (org.official_domain or "").lower()
    if od:
        if domain == od or domain.endswith("." + od):
            ok = True
        else:
            issues.append("The contact email domain does not match the organization's registered domain")
            det["organization_domain"] = od
    reg = get_registry()
    if org.registration_identifier and reg.configured:
        rec = reg.lookup(org.registration_identifier)
        if rec is None:
            det["registry"] = "UNAVAILABLE"
        elif not rec.get("found"):
            issues.append("The registration number was not found in the configured registry")
            det["registry"] = "NOT_FOUND"
        else:
            status_ok = str(rec.get("status", "ACTIVE")).upper() == "ACTIVE"
            name_ok = (
                not rec.get("legal_name")
                or normalize_text(str(rec["legal_name"])) in (org.normalized_name, _norm(org.display_name))
                or org.normalized_name in normalize_text(str(rec["legal_name"]))
            )
            det["registry"] = "MATCH" if (status_ok and name_ok) else "MISMATCH"
            if not status_ok or not name_ok:
                issues.append("The registry record does not match this organization or is not active")
    else:
        det["registry"] = "NOT_CONFIGURED" if not reg.configured else "NO_REGISTRATION_ID"
    if issues:
        return _chk(T, CheckResult.WARN, "RULE", "; ".join(issues), det)
    if ok:
        return _chk(
            T, CheckResult.PASS, "RULE", "The contact email domain matches the organization's registered domain", det
        )
    return _chk(T, CheckResult.UNKNOWN, "RULE", "The organization has no registered domain to compare with", det)


def _flag_check(db: Session, offer: Offer) -> Check:
    from app.models import EntityFlag

    refs = [("OFFER", str(offer.id)), ("USER", str(offer.candidate_id))]
    if offer.organization_id:
        refs.append(("ORGANIZATION", str(offer.organization_id)))
    n = 0
    for etype, ref in refs:
        n += len(
            db.execute(
                select(EntityFlag.id).where(
                    EntityFlag.entity_type == etype, EntityFlag.entity_ref == ref, EntityFlag.active.is_(True)
                )
            ).all()
        )
    if n:
        return _chk(
            CheckType.ENTITY_FLAG,
            CheckResult.WARN,
            "SYSTEM",
            "An active evidence-based flag applies to a party of this offer; details are restricted to reviewers",
            {"active_flags": n},
        )
    return _chk(CheckType.ENTITY_FLAG, CheckResult.PASS, "SYSTEM", "No active flags")


def _injection_check(docs: list[OfferDocument]) -> Check:
    T = CheckType.PROMPT_INJECTION
    hits = sorted({h for d in docs for h in ((d.analysis or {}).get("injection_hits") or [])})
    if hits:
        return _chk(
            T,
            CheckResult.WARN,
            "RULE",
            "Document text contains instruction-like content aimed at automated systems; AI was not used",
            {"hit_count": len(hits)},
        )
    return _chk(
        T,
        CheckResult.PASS if docs else CheckResult.UNKNOWN,
        "RULE",
        "No instruction-injection patterns found" if docs else "No document",
    )


def _advisory_check(docs: list[OfferDocument]) -> Check | None:
    notes = [n for d in docs for n in ((d.analysis or {}).get("ai_notes") or [])]
    if not notes:
        return None
    return _chk(
        CheckType.AI_ADVISORY,
        CheckResult.INFO,
        "AI",
        "AI-generated observations (advisory only, never used to decide status)",
        {"notes": notes[:5]},
    )


def compute_checks(db: Session, offer: Offer) -> list[Check]:
    docs = list(db.execute(select(OfferDocument).where(OfferDocument.offer_id == offer.id)).scalars())
    fields = _effective_fields(db, offer)
    checks = [
        _org_check(db, offer),
        _issuer_check(db, offer),
        _reference_check(db, offer),
        _candidate_check(db, offer, fields),
        _integrity_check(db, offer, docs),
        _duplicate_check(db, offer),
        _inconsistency_check(db, offer, fields, docs),
        _injection_check(docs),
        _flag_check(db, offer),
        _forensics_check(docs),
        _sender_check(db, offer, fields, docs),
        _chk(CheckType.LIFECYCLE, CheckResult.INFO, "SYSTEM", f"Lifecycle status: {offer.current_offer_status.value}"),
    ]
    adv = _advisory_check(docs)
    if adv:
        checks.append(adv)
    # reviewer-acknowledged warnings are downgraded to INFO (with the acknowledgement preserved in details)
    out = []
    for t, r, s, why, det in checks:
        ack = (offer.review_overrides or {}).get(t.value)
        if r == CheckResult.WARN and ack:
            r, why, det = CheckResult.INFO, f"{why} (acknowledged by reviewer)", {**det, "acknowledged": ack}
        out.append((t, r, s, why, det))
    return out


def aggregate(checks: dict[CheckType, CheckResult]) -> tuple[V, str]:
    org, iss, integ = (
        checks[CheckType.ORGANIZATION_IDENTITY],
        checks[CheckType.ISSUER_CONFIRMATION],
        checks[CheckType.DOCUMENT_INTEGRITY],
    )
    P = CheckResult.PASS
    if iss == CheckResult.FAIL:
        return V.REJECTED, "Issuing organization denied the offer"
    if integ == CheckResult.FAIL:
        return V.EVIDENCE_REVIEW, "Document/record integrity could not be confirmed"
    warns = sorted(t.value for t, r in checks.items() if r == CheckResult.WARN)
    if warns:
        return V.NEEDS_REVIEW, f"Signals need human review: {', '.join(warns)}"
    if org == P and iss == P and integ == P:
        return V.VERIFIED, "Verified issuer, issuer confirmation and integrity all satisfied"
    if org == P and iss == P:
        return V.PARTIALLY_VERIFIED, "Issuer confirmed but no document/record integrity evidence"
    if org == P:
        return V.ISSUER_CONFIRMATION_PENDING, "Awaiting issuer confirmation"
    if org == CheckResult.PENDING:
        return V.PENDING, "Issuer organization verification is pending"
    return V.UNCONFIRMED, "Issuer could not be confirmed"


# ---------- status transitions ----------
def _event(
    db: Session, offer: Offer, event_type: str, actor: User | None, *, prev=None, new=None, reason=None, evidence=None
) -> None:
    audit = audit_service.record(
        db,
        f"VERIFICATION_{event_type}",
        actor=actor,
        resource_type="offer",
        resource_id=offer.id,
        metadata={"previous": prev, "new": new},
    )
    db.add(
        OfferVerificationEvent(
            offer_id=offer.id,
            event_type=event_type,
            previous_status=prev,
            new_status=new,
            actor_id=actor.id if actor else None,
            actor_type="USER" if actor else "SYSTEM",
            organization_id=offer.organization_id,
            reason=reason,
            evidence=evidence,
            audit_id=audit.id,
        )
    )


def set_status(
    db: Session,
    offer: Offer,
    new: V,
    actor: User | None,
    reason: str,
    *,
    evidence: dict | None = None,
    event_type: str = "STATUS_CHANGED",
) -> bool:
    prev = offer.verification_status
    if new == prev:
        return False
    if new not in TRANSITIONS[prev]:
        raise InvalidTransition(f"Verification cannot move from {prev.value} to {new.value}")
    offer.verification_status = new
    _event(db, offer, event_type, actor, prev=prev.value, new=new.value, reason=reason, evidence=evidence)
    if new == V.REJECTED:
        from app.services import credential_service

        credential_service.revoke_for_offer(db, offer, "VERIFICATION_REJECTED", actor, reason)
    if new == V.VERIFIED or prev == V.VERIFIED:
        notification_service.notify(
            db,
            offer.candidate_id,
            "VERIFICATION_STATUS",
            f"Offer verification is now {new.value}",
            resource_type="offer",
            resource_id=offer.id,
        )
    return True


def mark_processing(db: Session, offer: Offer) -> None:
    if offer.verification_status in (
        V.PENDING,
        V.UNCONFIRMED,
        V.NEEDS_REVIEW,
        V.ISSUER_CONFIRMATION_PENDING,
        V.PARTIALLY_VERIFIED,
    ):
        set_status(db, offer, V.PROCESSING, None, "Document processing started")


def run_verification(db: Session, offer: Offer, actor: User | None, reason: str) -> V:
    run_id = uuid.uuid4()
    checks = compute_checks(db, offer)
    db.execute(
        update(OfferVerificationCheck)
        .where(OfferVerificationCheck.offer_id == offer.id, OfferVerificationCheck.is_current.is_(True))
        .values(is_current=False)
    )
    for t, r, src, why, det in checks:
        db.add(
            OfferVerificationCheck(
                offer_id=offer.id,
                check_type=t,
                result=r,
                source=src,
                explanation=why,
                details=det,
                run_id=run_id,
                is_current=True,
            )
        )
    summary = {t: r for t, r, *_ in checks}
    target, why = aggregate(summary)
    prev = offer.verification_status
    _event(
        db,
        offer,
        "CHECKS_RUN",
        actor,
        prev=prev.value,
        new=prev.value,
        reason=reason,
        evidence={"summary": {t.value: r.value for t, r in summary.items()}},
    )
    if prev in STICKY and target != prev:
        return prev  # automation never overrides a REJECTED/DISPUTED outcome
    if target != prev and target in TRANSITIONS[prev]:
        set_status(db, offer, target, actor, why)
    return offer.verification_status


# ---------- issuer confirmation ----------
def issuer_confirm(
    db: Session,
    user: User,
    offer_id: uuid.UUID,
    result: str,
    confirmed_fields: dict | None,
    reason: str | None,
    evidence_refs: list[str],
) -> Offer:
    offer = db.get(Offer, offer_id)
    if offer is None or not offer.organization_id or not get_membership(db, offer.organization_id, user.id):
        raise NotFound("Offer not found")
    require_member(db, offer.organization_id, user, "CONFIRM_OFFERS")
    if offer.source == OfferSource.ISSUER_ISSUED:
        raise Conflict(
            "Offers issued through the platform are already issuer-originated", code="ALREADY_ISSUER_ORIGINATED"
        )
    org = db.get(Organization, offer.organization_id)
    if not org_is_verified(org):
        raise Forbidden("Only a verified organization can confirm offers", code="ORG_NOT_VERIFIED")
    allowed = {"job_title", "offer_reference", "issue_date", "joining_date", "candidate_name", "location", "department"}
    cf = {k: v for k, v in (confirmed_fields or {}).items() if k in allowed}
    if result == "CONFIRMED" and not cf:
        raise ValidationFailed(
            "Confirming requires at least one asserted field to compare", code="CONFIRMED_FIELDS_REQUIRED"
        )
    db.add(
        IssuerConfirmation(
            offer_id=offer.id,
            organization_id=org.id,
            member_id=user.id,
            offer_version=offer.version,
            result=result,
            confirmed_fields=cf,
            evidence={"refs": evidence_refs[:20]},
            reason=reason,
        )
    )
    db.flush()
    _event(
        db,
        offer,
        "ISSUER_CONFIRMATION",
        user,
        prev=offer.verification_status.value,
        new=offer.verification_status.value,
        reason=reason,
        evidence={
            "result": result,
            "fields": sorted(cf),
            "refs": evidence_refs[:20],
            "organization_id": str(org.id),
            "offer_version": offer.version,
        },
    )
    notification_service.notify(
        db,
        offer.candidate_id,
        "ISSUER_CONFIRMATION",
        f"Issuer response: {result}",
        resource_type="offer",
        resource_id=offer.id,
    )
    run_verification(db, offer, actor=user, reason=f"Issuer confirmation: {result}")
    db.commit()
    return offer


# ---------- reads ----------
def credential_eligibility(db: Session, offer: Offer) -> tuple[bool, list[str]]:
    reasons = []
    if offer.verification_status != V.VERIFIED:
        reasons.append(f"Offer verification status is {offer.verification_status.value}, not VERIFIED")
    if not offer.organization_id or not org_is_verified(db.get(Organization, offer.organization_id)):
        reasons.append("Issuer organization is not verified")
    if offer.current_offer_status in NEGATIVE_LIFECYCLE:
        reasons.append(f"Offer lifecycle status is {offer.current_offer_status.value}")
    return (not reasons), reasons


def get_verification(db: Session, user: User, offer_id: uuid.UUID) -> dict:
    from app.services import offer_service

    offer = offer_service.load_offer_for_user(db, user, offer_id)
    is_candidate_view = offer.candidate_id == user.id or is_admin(user)
    rows = (
        db.execute(
            select(OfferVerificationCheck)
            .where(OfferVerificationCheck.offer_id == offer.id, OfferVerificationCheck.is_current.is_(True))
            .order_by(OfferVerificationCheck.check_type)
        )
        .scalars()
        .all()
    )
    checks = [
        {
            "check_type": r.check_type.value,
            "result": r.result.value,
            "source": r.source,
            "explanation": r.explanation,
            "details": r.details,
            "checked_at": r.created_at,
        }
        for r in rows
        if is_candidate_view or r.check_type not in CANDIDATE_PRIVATE_CHECKS
    ]
    eligible, reasons = credential_eligibility(db, offer)
    return {
        "offer_id": offer.id,
        "offertrust_id": offer.offertrust_id,
        "verification_status": offer.verification_status,
        "lifecycle_status": offer.current_offer_status,
        "checks": checks,
        "credential_eligible": eligible,
        "credential_ineligibility_reasons": reasons,
        "duplicate": duplicate_service.public_signal(duplicate_service.classify(db, offer))
        if is_candidate_view
        else None,
    }


# ---------- admin ----------
def admin_review(
    db: Session, admin: User, offer_id: uuid.UUID, decision: str, reason: str, acknowledge: list[str]
) -> Offer:
    offer = db.get(Offer, offer_id)
    if offer is None:
        raise NotFound("Offer not found")
    if decision == "ACKNOWLEDGE_WARNINGS":
        valid = {
            t.value
            for t in (
                CheckType.DUPLICATE,
                CheckType.INCONSISTENCY,
                CheckType.PROMPT_INJECTION,
                CheckType.CANDIDATE_MATCH,
                CheckType.OFFER_REFERENCE,
                CheckType.DOCUMENT_FORENSICS,
                CheckType.SENDER_IDENTITY,
            )
        }
        bad = set(acknowledge) - valid
        if not acknowledge or bad:
            raise ValidationFailed(f"acknowledge must list check types from {sorted(valid)}", code="INVALID_ACK")
        ov = dict(offer.review_overrides or {})
        for t in acknowledge:
            ov[t] = {"by": str(admin.id), "at": utcnow().isoformat(), "reason": reason[:300]}
        offer.review_overrides = ov
        _event(
            db,
            offer,
            "WARNINGS_ACKNOWLEDGED",
            admin,
            prev=offer.verification_status.value,
            new=offer.verification_status.value,
            reason=reason,
            evidence={"types": acknowledge},
        )
        run_verification(db, offer, admin, "Reviewer acknowledged warnings")
    elif decision == "REOPEN":
        set_status(db, offer, V.NEEDS_REVIEW, admin, reason, event_type="ADMIN_REVIEW")
        run_verification(db, offer, admin, "Reopened by reviewer")
    else:
        target = V(decision)
        if target == V.VERIFIED:
            raise ValidationFailed(
                "VERIFIED can only be reached through satisfied verification checks", code="CANNOT_FORCE_VERIFIED"
            )
        set_status(db, offer, target, admin, reason, event_type="ADMIN_REVIEW")
    db.commit()
    return offer
