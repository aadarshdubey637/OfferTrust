"""Deterministic, explainable verification engine.

Every signal is a separate OfferVerificationCheck row. The aggregate status is computed by fixed rules
(`aggregate`) – never by AI. VERIFIED requires: verified organization + issuer confirmation/issuance
+ document/record integrity + no unacknowledged warnings. Admins cannot set VERIFIED directly.
"""

from __future__ import annotations

import uuid

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.exceptions import Conflict, Forbidden, InvalidTransition, NotFound, ValidationFailed
from app.core.permissions import get_membership, is_admin, org_is_verified, require_member
from app.models import IssuerConfirmation, Offer, OfferVerificationCheck, OfferVerificationEvent, Organization, User
from app.models.enums import CheckResult, CheckType, OfferSource, OfferStatus, VerificationStatus
from app.repositories.common import get_or_404
from app.services import audit_service, duplicate_service, notification_service
from app.services.verification_checks import Check, compute_checks, integrity_check
from app.utils.time import utcnow

__all__ = ["Check", "compute_checks", "integrity_check"]  # re-exported: the signals live in verification_checks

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


def aggregate(checks: dict[CheckType, CheckResult]) -> tuple[V, str]:
    """Fixed rule table mapping check results to a status and a reason. The only place status is decided."""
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
def record_event(
    db: Session,
    offer: Offer,
    event_type: str,
    actor: User | None,
    *,
    prev: str | None = None,
    new: str | None = None,
    reason: str | None = None,
    evidence: dict | None = None,
) -> None:
    """Append a verification event (and its audit entry) for the offer."""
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
    """Move the offer to a new verification status if the transition table allows it; True when it changed."""
    prev = offer.verification_status
    if new == prev:
        return False
    if new not in TRANSITIONS[prev]:
        raise InvalidTransition(f"Verification cannot move from {prev.value} to {new.value}")
    offer.verification_status = new
    record_event(db, offer, event_type, actor, prev=prev.value, new=new.value, reason=reason, evidence=evidence)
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
    """Flag the offer as PROCESSING while a document is being analysed (only from statuses that may re-run)."""
    if offer.verification_status in (
        V.PENDING,
        V.UNCONFIRMED,
        V.NEEDS_REVIEW,
        V.ISSUER_CONFIRMATION_PENDING,
        V.PARTIALLY_VERIFIED,
    ):
        set_status(db, offer, V.PROCESSING, None, "Document processing started")


def run_verification(db: Session, offer: Offer, actor: User | None, reason: str) -> V:
    """Recompute every check, store them as the current set and apply the resulting status unless the offer is REJECTED/DISPUTED."""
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
    record_event(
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
    """Record an authorised member's CONFIRMED/DENIED/UNABLE response for a candidate-submitted offer and re-run verification."""
    offer = db.get(Offer, offer_id)
    if offer is None or not offer.organization_id or not get_membership(db, offer.organization_id, user.id):
        raise NotFound("Offer not found")
    require_member(db, offer.organization_id, user, "CONFIRM_OFFERS")
    if offer.source == OfferSource.ISSUER_ISSUED:
        raise Conflict(
            "Offers issued through the platform are already issuer-originated", code="ALREADY_ISSUER_ORIGINATED"
        )
    org = get_or_404(db, Organization, offer.organization_id)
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
    record_event(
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
    """(eligible, reasons): only VERIFIED offers from a verified issuer with a live lifecycle status may get a credential."""
    reasons = []
    if offer.verification_status != V.VERIFIED:
        reasons.append(f"Offer verification status is {offer.verification_status.value}, not VERIFIED")
    if not offer.organization_id or not org_is_verified(get_or_404(db, Organization, offer.organization_id)):
        reasons.append("Issuer organization is not verified")
    if offer.current_offer_status in NEGATIVE_LIFECYCLE:
        reasons.append(f"Offer lifecycle status is {offer.current_offer_status.value}")
    return (not reasons), reasons


def get_verification(db: Session, user: User, offer_id: uuid.UUID) -> dict:
    """The verification view for one offer; checks private to the candidate and reviewers are hidden from other roles."""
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
    """Apply a reviewer decision (acknowledge warnings, reopen, or set a status). VERIFIED can never be forced."""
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
        record_event(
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
