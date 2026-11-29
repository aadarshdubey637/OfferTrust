"""The individual verification signals.

Each `*_check` function inspects one aspect of an offer and returns a `Check` tuple. They never decide the offer's
status: `verification_service.aggregate` applies fixed rules over their results. AI output is only ever advisory.
"""

from __future__ import annotations

from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.permissions import effective_org_verification, get_membership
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
from app.services.verification_doc_checks import (
    _PLAIN_ISSUE_FIELDS as _PLAIN_ISSUE_FIELDS,
)
from app.services.verification_doc_checks import (
    FREE_MAIL as FREE_MAIL,
)
from app.services.verification_doc_checks import (
    Check as Check,
)
from app.services.verification_doc_checks import (
    _norm as _norm,
)
from app.services.verification_doc_checks import (
    advisory_check as advisory_check,
)
from app.services.verification_doc_checks import (
    chk as chk,
)
from app.services.verification_doc_checks import (
    forensics_check as forensics_check,
)
from app.services.verification_doc_checks import (
    injection_check as injection_check,
)
from app.services.verification_doc_checks import (
    integrity_check as integrity_check,
)
from app.services.verification_doc_checks import (
    name_match as name_match,
)
from app.services.verification_doc_checks import (
    sender_check as sender_check,
)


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
