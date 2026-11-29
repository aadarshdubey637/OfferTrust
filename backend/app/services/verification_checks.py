"""The individual verification signals.

Each `*_check` function inspects one aspect of an offer and returns a `Check` tuple. They never decide the offer's
status: `verification_service.aggregate` applies fixed rules over their results. AI output is only ever advisory.
"""

from __future__ import annotations

from datetime import date
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.permissions import effective_org_verification, get_membership
from app.core.security import sha256_hex
from app.core.storage import get_storage
from app.models import (
    EntityFlag,
    ExtractedOfferField,
    IssuerConfirmation,
    Offer,
    OfferDocument,
    Organization,
    Profile,
)
from app.models.enums import CheckResult, CheckType, ConfirmationState, OfferSource, OrgVerificationStatus
from app.repositories.common import get_or_404
from app.services import duplicate_service
from app.utils.text import normalize_text

Check = tuple[CheckType, CheckResult, str, str, dict]  # type, result, source, explanation, details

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

# (field in the extracted data, attribute on the offer) pairs compared for issuer-issued offers.
_PLAIN_ISSUE_FIELDS = (("job_title", "job_title"), ("offer_reference", "offer_reference"))


def chk(t: CheckType, r: CheckResult, src: str, why: str, details: dict | None = None) -> Check:
    """Build a check tuple (type, result, source, explanation, details)."""
    return (t, r, src, why, details or {})


def _norm(v: Any) -> str:
    return normalize_text(str(v)) if v is not None else ""


def name_match(a: str, b: str) -> bool:
    """True when one name's tokens are contained in the other's and at least two tokens (or all) overlap."""
    ta, tb = set(_norm(a).split()), set(_norm(b).split())
    return bool(ta and tb and (ta <= tb or tb <= ta) and len(ta & tb) >= min(2, len(ta), len(tb)))


# ---------- issuer-side signals ----------
def org_check(db: Session, offer: Offer) -> Check:
    """Is the issuing organization itself verified?"""
    t = CheckType.ORGANIZATION_IDENTITY
    if not offer.organization_id:
        return chk(t, CheckResult.UNKNOWN, "SYSTEM", "No organization is linked to this offer")
    eff = effective_org_verification(get_or_404(db, Organization, offer.organization_id))
    if eff == OrgVerificationStatus.VERIFIED:
        return chk(t, CheckResult.PASS, "SYSTEM", "Issuer organization is verified")
    if eff == OrgVerificationStatus.PENDING:
        return chk(t, CheckResult.PENDING, "SYSTEM", "Issuer organization verification is pending")
    return chk(t, CheckResult.UNKNOWN, "SYSTEM", f"Issuer organization is not verified ({eff.value})")


def latest_confirmation(db: Session, offer: Offer) -> IssuerConfirmation | None:
    """The newest issuer confirmation recorded for this offer's current version."""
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


def issuer_check(db: Session, offer: Offer) -> Check:
    """Did the issuer issue or confirm this offer?"""
    t = CheckType.ISSUER_CONFIRMATION
    if not offer.organization_id:
        return chk(t, CheckResult.UNKNOWN, "SYSTEM", "No issuer organization to confirm this offer")
    if offer.source == OfferSource.ISSUER_ISSUED:
        m = get_membership(db, offer.organization_id, offer.created_by)
        if m is None or "ISSUE_OFFERS" not in (m.permissions or []):
            return chk(t, CheckResult.WARN, "SYSTEM", "Issuing member no longer holds issuing authority")
        return chk(
            t, CheckResult.PASS, "ISSUER", "Offer was issued through the platform by an authorized organization member"
        )
    conf = latest_confirmation(db, offer)
    if conf is None:
        return chk(t, CheckResult.PENDING, "SYSTEM", "Awaiting confirmation from the issuing organization")
    if conf.result == "CONFIRMED":
        details = {"confirmed_at": conf.created_at.isoformat()}
        return chk(t, CheckResult.PASS, "ISSUER", "Authorized organization member confirmed this offer", details)
    if conf.result == "DENIED":
        return chk(t, CheckResult.FAIL, "ISSUER", "The issuing organization denied issuing this offer")
    return chk(t, CheckResult.WARN, "ISSUER", "The issuing organization could not confirm this offer")


def _mismatched_fields(db: Session, offer: Offer, asserted: dict) -> list[str]:
    """Names of issuer-asserted fields that differ from the offer as submitted."""
    mismatched = []
    for field, value in asserted.items():
        if field == "candidate_name":
            prof = db.get(Profile, offer.candidate_id)
            if prof and prof.full_name and not name_match(prof.full_name, str(value)):
                mismatched.append(field)
            continue
        mine = getattr(offer, field, None)
        mine = mine.isoformat() if isinstance(mine, date) else mine
        if _norm(mine) != _norm(value):
            mismatched.append(field)
    return mismatched


def reference_check(db: Session, offer: Offer) -> Check:
    """Do the fields the issuer asserted match what the candidate submitted?"""
    t = CheckType.OFFER_REFERENCE
    if offer.source == OfferSource.ISSUER_ISSUED:
        return chk(t, CheckResult.PASS, "ISSUER", "Offer record originates from the issuer")
    conf = latest_confirmation(db, offer)
    if conf is None or conf.result != "CONFIRMED" or not conf.confirmed_fields:
        return chk(t, CheckResult.UNKNOWN, "SYSTEM", "No issuer-asserted fields to compare")
    mismatched = _mismatched_fields(db, offer, conf.confirmed_fields)
    if mismatched:
        return chk(
            t,
            CheckResult.WARN,
            "ISSUER",
            "Issuer-asserted fields differ from the submitted offer",
            {"mismatched_fields": mismatched},
        )
    return chk(
        t,
        CheckResult.PASS,
        "ISSUER",
        "Issuer-asserted fields match the submitted offer",
        {"compared_fields": sorted(conf.confirmed_fields)},
    )


# ---------- document-side signals ----------
def effective_fields(db: Session, offer: Offer) -> dict[str, str]:
    """Extracted fields as the candidate left them (corrected value wins; rejected fields are dropped)."""
    out: dict[str, str] = {}
    for f in db.execute(select(ExtractedOfferField).where(ExtractedOfferField.offer_id == offer.id)).scalars():
        if f.confirmation_state == ConfirmationState.REJECTED:
            continue
        v = f.candidate_value if f.candidate_value is not None else f.value
        if v:
            out[f.field_name] = v
    return out


def candidate_check(db: Session, offer: Offer, fields: dict[str, str]) -> Check:
    """Does the name on the document match the candidate's profile?"""
    t = CheckType.CANDIDATE_MATCH
    if offer.source == OfferSource.ISSUER_ISSUED:
        return chk(t, CheckResult.PASS, "ISSUER", "Issuer addressed the offer to this candidate account")
    prof = db.get(Profile, offer.candidate_id)
    name = fields.get("candidate_name")
    if not name or not prof or not prof.full_name:
        return chk(t, CheckResult.UNKNOWN, "SYSTEM", "Candidate name could not be compared")
    if name_match(prof.full_name, name):
        return chk(t, CheckResult.PASS, "RULE", "Name on the document matches the candidate profile")
    return chk(t, CheckResult.WARN, "RULE", "Name on the document differs from the candidate profile")


def _document_intact(doc: OfferDocument) -> bool:
    try:
        return sha256_hex(get_storage().get(doc.storage_object_id)) == doc.document_hash
    except Exception:  # unreadable storage counts as a failed integrity check
        return False


def integrity_check(offer: Offer, docs: list[OfferDocument]) -> Check:
    """Do stored documents (or, for issuer-issued offers, the record) still match their recorded hashes?"""
    from app.services.offer_service import compute_record_hash

    t = CheckType.DOCUMENT_INTEGRITY
    if docs:
        if not all(_document_intact(d) for d in docs):
            return chk(t, CheckResult.FAIL, "SYSTEM", "Stored document no longer matches its recorded hash")
        return chk(
            t,
            CheckResult.PASS,
            "SYSTEM",
            "Stored document(s) match their recorded SHA-256 hashes",
            {"basis": "DOCUMENT", "documents": len(docs)},
        )
    if offer.source == OfferSource.ISSUER_ISSUED:
        if offer.record_hash and offer.record_hash == compute_record_hash(offer):
            return chk(t, CheckResult.PASS, "SYSTEM", "Offer record matches its recorded hash", {"basis": "RECORD"})
        return chk(t, CheckResult.FAIL, "SYSTEM", "Offer record does not match its recorded hash")
    return chk(t, CheckResult.UNKNOWN, "SYSTEM", "No document uploaded to check")


def duplicate_check(db: Session, offer: Offer) -> Check:
    """Surface the privacy-safe duplicate-detection signal."""
    sig = duplicate_service.public_signal(duplicate_service.classify(db, offer))
    status = sig["duplicate_status"]
    if status == "NOT_ANALYZED":
        result = CheckResult.UNKNOWN
    elif status == "NONE":
        result = CheckResult.PASS
    else:
        result = CheckResult.WARN if sig["requires_review"] else CheckResult.INFO
    details = {k: sig[k] for k in ("duplicate_status", "requires_review", "match_count")}
    return chk(CheckType.DUPLICATE, result, "RULE", sig["privacy_safe_message"], details)


def _field_date(fields: dict[str, str], name: str) -> date | None:
    try:
        return date.fromisoformat(fields[name]) if name in fields else None
    except ValueError:
        return None


def _date_issues(offer: Offer, fields: dict[str, str]) -> list[str]:
    issued = _field_date(fields, "issue_date") or offer.issue_date
    joining = _field_date(fields, "joining_date") or offer.joining_date
    expiry = _field_date(fields, "expiry_date") or offer.expiry_date
    issues = []
    if issued and joining and joining < issued:
        issues.append("JOINING_BEFORE_ISSUE")
    if issued and expiry and expiry < issued:
        issues.append("EXPIRY_BEFORE_ISSUE")
    return issues


def _amount_issues(fields: dict[str, str]) -> list[str]:
    try:
        fixed, variable, total = (
            float(fields[k]) if k in fields else None for k in ("fixed_pay", "variable_pay", "annual_ctc")
        )
    except ValueError:
        return ["UNPARSEABLE_AMOUNT"]
    if total and fixed is not None and (fixed + (variable or 0)) > total * 1.01:
        return ["COMPONENTS_EXCEED_TOTAL_CTC"]
    return []


def _company_name_issues(db: Session, offer: Offer, fields: dict[str, str]) -> list[str]:
    if not (offer.organization_id and "company_legal_name" in fields):
        return []
    org = get_or_404(db, Organization, offer.organization_id)
    doc_name = _norm(fields["company_legal_name"])
    names = {org.normalized_name, _norm(org.display_name)}
    if doc_name and not any(n and (n in doc_name or doc_name in n) for n in names):
        return ["COMPANY_NAME_MISMATCH"]
    return []


def _reference_issues(offer: Offer, fields: dict[str, str]) -> list[str]:
    if offer.source != OfferSource.ISSUER_ISSUED:
        return []
    return [
        f"{name.upper()}_MISMATCH"
        for name, attr in _PLAIN_ISSUE_FIELDS
        if name in fields and getattr(offer, attr) and _norm(fields[name]) != _norm(getattr(offer, attr))
    ]


def inconsistency_check(db: Session, offer: Offer, fields: dict[str, str], docs: list[OfferDocument]) -> Check:
    """Rule-based consistency analysis of dates, amounts, company name and issuer-asserted fields."""
    t = CheckType.INCONSISTENCY
    issues = [
        *_date_issues(offer, fields),
        *_amount_issues(fields),
        *_company_name_issues(db, offer, fields),
        *_reference_issues(offer, fields),
    ]
    if docs and not {"job_title", "company_legal_name"} <= set(fields):
        issues.append("KEY_FIELDS_MISSING")
    if issues:
        return chk(t, CheckResult.WARN, "RULE", "Rule-based consistency analysis found issues", {"issues": issues})
    if not docs:
        return chk(t, CheckResult.UNKNOWN, "RULE", "No document to analyse")
    return chk(t, CheckResult.PASS, "RULE", "No consistency issues detected by rules")


def forensics_check(docs: list[OfferDocument]) -> Check:
    """Summarise the PDF-structure forensic signals recorded at upload time."""
    t = CheckType.DOCUMENT_FORENSICS
    if not docs:
        return chk(t, CheckResult.UNKNOWN, "RULE", "No document to examine")
    analysed = [f for d in docs if (f := (d.analysis or {}).get("forensics"))]
    if not analysed:
        return chk(t, CheckResult.UNKNOWN, "RULE", "Forensic analysis has not run yet")
    sigs = [s for f in analysed for s in f.get("signals", [])]
    strong = [s for s in sigs if s["severity"] in ("MEDIUM", "HIGH")]
    det = {
        "signals": [{"code": s["code"], "severity": s["severity"], "message": s["message"]} for s in sigs],
        "analysis_version": analysed[0].get("version"),
    }
    if strong:
        return chk(
            t,
            CheckResult.WARN,
            "RULE",
            "The PDF shows signs that it may have been edited or altered; a reviewer should look at it",
            det,
        )
    if sigs:
        return chk(t, CheckResult.INFO, "RULE", "Minor file-history observations (not suspicious on their own)", det)
    return chk(
        t,
        CheckResult.PASS,
        "RULE",
        "No editing or concealment signals found in the PDF structure (this is not proof of authenticity)",
        det,
    )


def _registry_findings(org: Organization, det: dict) -> list[str]:
    """Consult the optional company registry; records its outcome in `det` and returns any issues found."""
    from app.integrations.company_verification.registry import get_registry

    reg = get_registry()
    if not (org.registration_identifier and reg.configured):
        det["registry"] = "NOT_CONFIGURED" if not reg.configured else "NO_REGISTRATION_ID"
        return []
    rec = reg.lookup(org.registration_identifier)
    if rec is None:
        det["registry"] = "UNAVAILABLE"
        return []
    if not rec.get("found"):
        det["registry"] = "NOT_FOUND"
        return ["The registration number was not found in the configured registry"]
    status_ok = str(rec.get("status", "ACTIVE")).upper() == "ACTIVE"
    legal = normalize_text(str(rec["legal_name"])) if rec.get("legal_name") else None
    name_ok = legal is None or legal in (org.normalized_name, _norm(org.display_name)) or org.normalized_name in legal
    det["registry"] = "MATCH" if (status_ok and name_ok) else "MISMATCH"
    if status_ok and name_ok:
        return []
    return ["The registry record does not match this organization or is not active"]


def _domain_findings(org: Organization, domain: str, det: dict) -> tuple[bool, list[str]]:
    """(domain matches, issues) comparing the letter's contact domain with the organization's official domain."""
    official = (org.official_domain or "").lower()
    if not official:
        return False, []
    if domain == official or domain.endswith("." + official):
        return True, []
    det["organization_domain"] = official
    return False, ["The contact email domain does not match the organization's registered domain"]


def sender_check(db: Session, offer: Offer, fields: dict[str, str], docs: list[OfferDocument]) -> Check:
    """Compare the contact on the letter with the organization's verified domain; optionally consult a registry."""
    t = CheckType.SENDER_IDENTITY
    contact = fields.get("hr_contact", "")
    if not docs or "@" not in contact:
        return chk(t, CheckResult.UNKNOWN, "RULE", "The document names no contact email to compare")
    domain = contact.rsplit("@", 1)[1].strip().lower()
    org = db.get(Organization, offer.organization_id) if offer.organization_id else None
    det: dict = {"contact_domain": domain}
    if domain in FREE_MAIL:
        msg = "The letter's HR contact uses a free personal email domain, which genuine employers rarely use"
        return chk(t, CheckResult.WARN, "RULE", msg, det)
    if org is None:
        return chk(t, CheckResult.UNKNOWN, "RULE", "No linked organization to compare the contact domain with", det)
    domain_ok, issues = _domain_findings(org, domain, det)
    issues += _registry_findings(org, det)
    if issues:
        return chk(t, CheckResult.WARN, "RULE", "; ".join(issues), det)
    if domain_ok:
        msg = "The contact email domain matches the organization's registered domain"
        return chk(t, CheckResult.PASS, "RULE", msg, det)
    return chk(t, CheckResult.UNKNOWN, "RULE", "The organization has no registered domain to compare with", det)


def flag_check(db: Session, offer: Offer) -> Check:
    """Count active evidence-based flags on the offer, its candidate or its organization (details stay private)."""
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
        return chk(
            CheckType.ENTITY_FLAG,
            CheckResult.WARN,
            "SYSTEM",
            "An active evidence-based flag applies to a party of this offer; details are restricted to reviewers",
            {"active_flags": n},
        )
    return chk(CheckType.ENTITY_FLAG, CheckResult.PASS, "SYSTEM", "No active flags")


def injection_check(docs: list[OfferDocument]) -> Check:
    """Did the document text contain instruction-like content aimed at automated systems?"""
    t = CheckType.PROMPT_INJECTION
    hits = sorted({h for d in docs for h in ((d.analysis or {}).get("injection_hits") or [])})
    if hits:
        return chk(
            t,
            CheckResult.WARN,
            "RULE",
            "Document text contains instruction-like content aimed at automated systems; AI was not used",
            {"hit_count": len(hits)},
        )
    return chk(
        t,
        CheckResult.PASS if docs else CheckResult.UNKNOWN,
        "RULE",
        "No instruction-injection patterns found" if docs else "No document",
    )


def advisory_check(docs: list[OfferDocument]) -> Check | None:
    """AI observations, advisory only; None when the AI produced none."""
    notes = [n for d in docs for n in ((d.analysis or {}).get("ai_notes") or [])]
    if not notes:
        return None
    return chk(
        CheckType.AI_ADVISORY,
        CheckResult.INFO,
        "AI",
        "AI-generated observations (advisory only, never used to decide status)",
        {"notes": notes[:5]},
    )


def _apply_acknowledgements(offer: Offer, checks: list[Check]) -> list[Check]:
    """Downgrade reviewer-acknowledged warnings to INFO, preserving the acknowledgement in the details."""
    out = []
    for t, r, s, why, det in checks:
        ack = (offer.review_overrides or {}).get(t.value)
        if r == CheckResult.WARN and ack:
            r, why, det = CheckResult.INFO, f"{why} (acknowledged by reviewer)", {**det, "acknowledged": ack}
        out.append((t, r, s, why, det))
    return out


def compute_checks(db: Session, offer: Offer) -> list[Check]:
    """Run every signal for the offer and return the checks (before aggregation)."""
    docs = list(db.execute(select(OfferDocument).where(OfferDocument.offer_id == offer.id)).scalars())
    fields = effective_fields(db, offer)
    checks = [
        org_check(db, offer),
        issuer_check(db, offer),
        reference_check(db, offer),
        candidate_check(db, offer, fields),
        integrity_check(offer, docs),
        duplicate_check(db, offer),
        inconsistency_check(db, offer, fields, docs),
        injection_check(docs),
        flag_check(db, offer),
        forensics_check(docs),
        sender_check(db, offer, fields, docs),
        chk(CheckType.LIFECYCLE, CheckResult.INFO, "SYSTEM", f"Lifecycle status: {offer.current_offer_status.value}"),
    ]
    advisory = advisory_check(docs)
    if advisory:
        checks.append(advisory)
    return _apply_acknowledgements(offer, checks)
