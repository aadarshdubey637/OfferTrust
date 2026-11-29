"""Investigation decisions, advisory summaries and appeals.

Only a human admin decision backed by cited evidence can flag or reject; appeals are reviewed by a different admin."""

from __future__ import annotations

import uuid
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import Conflict, Forbidden, NotFound, ValidationFailed
from app.core.permissions import get_membership, is_admin
from app.integrations.ai.provider import get_provider
from app.models import (
    Appeal,
    EntityFlag,
    FraudEvidence,
    FraudReport,
    InvestigationCase,
    InvestigationDecision,
    Offer,
    User,
)
from app.models.enums import (
    AppealStatus,
    CaseStatus,
    DecisionType,
    FraudCategory,
    ReportStatus,
    VerificationStatus,
)
from app.repositories.common import get_or_404, paginate
from app.services import audit_service, notification_service, verification_service
from app.services.fraud_common import FLAG_REVIEW_DAYS, case_event, load_case
from app.services.fraud_signals import aggregate_signals
from app.utils.time import utcnow

APPEAL_WINDOW_DAYS = 30


def _allowed_flag_targets(db: Session, rep: FraudReport) -> tuple[set[uuid.UUID], set[uuid.UUID]]:
    """(user ids, organization ids) a reviewer may flag in this case: people/orgs tied to the reported offer/org."""
    from app.models import OrganizationMember
    from app.models.enums import MemberStatus

    users: set[uuid.UUID] = set()
    orgs: set[uuid.UUID] = set()
    if rep.reported_offer_id:
        offer = get_or_404(db, Offer, rep.reported_offer_id)
        users.add(offer.candidate_id)
        if offer.organization_id:
            orgs.add(offer.organization_id)
    if rep.reported_org_id:
        orgs.add(rep.reported_org_id)
    for oid in orgs:
        users |= set(
            db.execute(
                select(OrganizationMember.user_id).where(
                    OrganizationMember.organization_id == oid, OrganizationMember.status == MemberStatus.ACTIVE
                )
            ).scalars()
        )
    return users, orgs


def _validate_decision_inputs(
    db: Session,
    case: InvestigationCase,
    rep: FraudReport,
    decision: DecisionType,
    evidence_ids: list[uuid.UUID],
    flag_targets: list[dict],
) -> None:
    """Reject decisions that cite foreign evidence, lack required evidence or name unconnected flag targets."""
    valid_ids = {e.id for e in db.execute(select(FraudEvidence).where(FraudEvidence.report_id == rep.id)).scalars()}
    if set(evidence_ids) - valid_ids:
        raise ValidationFailed("Evidence ids must belong to this case", code="INVALID_EVIDENCE")
    if decision == DecisionType.VERIFIED_ISSUE and not evidence_ids:
        raise ValidationFailed("A VERIFIED_ISSUE decision must cite evidence", code="EVIDENCE_REQUIRED")
    if flag_targets and decision != DecisionType.VERIFIED_ISSUE:
        raise ValidationFailed(
            "Flags can only accompany a VERIFIED_ISSUE decision", code="FLAG_REQUIRES_VERIFIED_ISSUE"
        )
    ok_users, ok_orgs = _allowed_flag_targets(db, rep)
    for t in flag_targets:
        allowed = ok_users if t["entity_type"] == "USER" else ok_orgs
        if t["entity_id"] not in allowed:
            raise ValidationFailed("Flag target is not connected to this case", code="INVALID_FLAG_TARGET")


def _supersede_prior_decisions(db: Session, case: InvestigationCase) -> None:
    prior = db.execute(
        select(InvestigationDecision).where(
            InvestigationDecision.case_id == case.id, InvestigationDecision.superseded.is_(False)
        )
    ).scalars()
    for p in prior:
        p.superseded = True


def _add_flags(
    db: Session, case: InvestigationCase, rep: FraudReport, d: InvestigationDecision, flag_targets: list[dict]
) -> None:
    """Flag the reported offer/contact automatically (a consequence of the human decision); people and
    organizations are flagged only when the reviewer names them explicitly."""
    targets = [("OFFER", rep.reported_offer_id), ("CONTACT", rep.contact_hash)]
    targets += [(t["entity_type"], t["entity_id"]) for t in flag_targets]
    for etype, eref in targets:
        if eref:
            db.add(
                EntityFlag(
                    entity_type=etype,
                    entity_ref=str(eref)[:120],
                    case_id=case.id,
                    decision_id=d.id,
                    reason=d.reason[:500],
                    review_due_at=d.review_due_at,
                )
            )
    db.flush()


def _reverify_flagged_offers(db: Session, admin: User, case: InvestigationCase, flag_targets: list[dict]) -> None:
    """Re-evaluate affected offers so the flag shows up as a review signal."""
    for t in flag_targets:
        match = (
            Offer.candidate_id == t["entity_id"]
            if t["entity_type"] == "USER"
            else Offer.organization_id == t["entity_id"]
        )
        for o in db.execute(select(Offer).where(match).limit(200)).scalars():
            verification_service.run_verification(db, o, admin, f"Flag applied: {case.case_number}")


def _adverse_status(db: Session, admin: User, case: InvestigationCase, rep: FraudReport) -> None:
    """Move the reported offer to REJECTED (fake/duplicate) or DISPUTED after a verified issue."""
    if not rep.reported_offer_id:
        return
    offer = get_or_404(db, Offer, rep.reported_offer_id)
    target = (
        VerificationStatus.REJECTED
        if rep.category in (FraudCategory.FAKE_OFFER, FraudCategory.DUPLICATE_DOCUMENT)
        else VerificationStatus.DISPUTED
    )
    if offer.verification_status == target:
        return
    if target not in verification_service.TRANSITIONS[offer.verification_status]:
        target = VerificationStatus.DISPUTED
    verification_service.set_status(
        db,
        offer,
        target,
        admin,
        f"Investigation {case.case_number}: verified issue",
        event_type="INVESTIGATION_DECISION",
    )


_REPORT_STATUS_FOR = {
    DecisionType.VERIFIED_ISSUE: ReportStatus.RESOLVED,
    DecisionType.NO_ISSUE: ReportStatus.RESOLVED,
    DecisionType.INSUFFICIENT_EVIDENCE: ReportStatus.NEEDS_EVIDENCE,
    DecisionType.REFERRED: ReportStatus.TRIAGED,
}


def _notify_decision(db: Session, rep: FraudReport, case: InvestigationCase, decision: DecisionType) -> None:
    notification_service.notify(
        db,
        rep.reporter_id,
        "REPORT_OUTCOME",
        f"Your report was reviewed: {decision.value}",
        resource_type="fraud_report",
        resource_id=rep.id,
    )
    if decision != DecisionType.VERIFIED_ISSUE:
        return
    for uid in _affected_user_ids(db, rep):
        notification_service.notify(
            db,
            uid,
            "DECISION_AFFECTS_YOU",
            "A decision affecting your offer or organization was recorded; you may appeal.",
            resource_type="investigation",
            resource_id=case.id,
        )


def decide(
    db: Session,
    admin: User,
    case_id: uuid.UUID,
    decision: DecisionType,
    reason: str,
    evidence_ids: list[uuid.UUID],
    flag_targets: list[dict] | None = None,
) -> InvestigationDecision:
    """Record a human decision on a case. Only VERIFIED_ISSUE (with cited evidence) can flag or reject anything."""
    case = load_case(db, case_id)
    if case.status in (CaseStatus.CLOSED, CaseStatus.APPEALED):
        raise Conflict(f"Case is {case.status.value}; decisions are made through appeals", code="CASE_NOT_DECIDABLE")
    rep = get_or_404(db, FraudReport, case.report_id)
    targets = flag_targets or []
    _validate_decision_inputs(db, case, rep, decision, evidence_ids, targets)
    _supersede_prior_decisions(db, case)
    d = InvestigationDecision(
        case_id=case.id,
        decided_by=admin.id,
        decision=decision,
        reason=reason,
        evidence_ids=[str(i) for i in evidence_ids],
    )
    db.add(d)
    db.flush()
    if decision == DecisionType.VERIFIED_ISSUE:
        d.flag_applied = True
        d.review_due_at = utcnow() + timedelta(days=FLAG_REVIEW_DAYS)
        _add_flags(db, case, rep, d, targets)
        _reverify_flagged_offers(db, admin, case, targets)
        _adverse_status(db, admin, case, rep)
    rep.status = _REPORT_STATUS_FOR[decision]
    open_again = decision in (DecisionType.REFERRED, DecisionType.INSUFFICIENT_EVIDENCE)
    case.status = CaseStatus.OPEN if open_again else CaseStatus.DECIDED
    case_event(db, case, admin, "DECISION", f"{decision.value}: {reason[:200]}")
    audit_service.record(
        db,
        "INVESTIGATION_DECISION",
        actor=admin,
        resource_type="investigation",
        resource_id=case.id,
        metadata={"decision": decision.value, "flag": d.flag_applied},
    )
    _notify_decision(db, rep, case, decision)
    aggregate_signals(db)
    db.commit()
    return d


def _affected_user_ids(db: Session, rep: FraudReport) -> set[uuid.UUID]:
    from app.models import OrganizationMember
    from app.models.enums import MemberStatus

    ids: set[uuid.UUID] = set()
    if rep.reported_offer_id:
        ids.add(get_or_404(db, Offer, rep.reported_offer_id).candidate_id)
    if rep.reported_org_id:
        ids |= set(
            db.execute(
                select(OrganizationMember.user_id).where(
                    OrganizationMember.organization_id == rep.reported_org_id,
                    OrganizationMember.status == MemberStatus.ACTIVE,
                )
            ).scalars()
        )
    return ids


def summarize_case(db: Session, admin: User, case_id: uuid.UUID) -> dict:
    """Advisory summary. AI sees evidence text only (no reporter identity, no personal records)."""
    case = load_case(db, case_id)
    rep = get_or_404(db, FraudReport, case.report_id)
    items = [f"category: {rep.category.value}", f"report: {rep.description[:800]}"]
    ev = list(db.execute(select(FraudEvidence).where(FraudEvidence.report_id == rep.id)).scalars())
    items += [f"evidence[{e.kind}]: {e.description[:300]}" for e in ev]
    summary = get_provider().summarize_investigation(items)
    source = "AI"
    if not summary:
        source = "RULE_BASED"
        kinds = sorted({e.kind for e in ev})
        summary = (
            f"{rep.category.value} report with {len(ev)} evidence item(s) of kinds {kinds or 'none'}. "
            f"Independent verification of the claims has not been performed by the system."
        )
    audit_service.record(
        db,
        "INVESTIGATION_SUMMARY",
        actor=admin,
        resource_type="investigation",
        resource_id=case.id,
        metadata={"source": source},
    )
    db.commit()
    return {
        "case_id": case.id,
        "summary": summary,
        "source": source,
        "advisory_only": True,
        "notice": "This summary is advisory. It is not a finding and makes no decision.",
    }


# ---------- appeals ----------
def submit_appeal(db: Session, user: User, case_id: uuid.UUID, grounds: str) -> Appeal:
    """A party affected by a verified-issue decision appeals it within the window."""
    case = load_case(db, case_id)
    rep = get_or_404(db, FraudReport, case.report_id)
    allowed = False
    if rep.reported_offer_id and get_or_404(db, Offer, rep.reported_offer_id).candidate_id == user.id:
        allowed = True
    flagged = (
        db.execute(select(EntityFlag).where(EntityFlag.case_id == case.id, EntityFlag.active.is_(True))).scalars().all()
    )
    if any(f.entity_type == "USER" and f.entity_ref == str(user.id) for f in flagged):
        allowed = True
    for f in flagged:
        if f.entity_type == "ORGANIZATION":
            m = get_membership(db, uuid.UUID(f.entity_ref), user.id)
            allowed = allowed or bool(m and "MANAGE_MEMBERS" in (m.permissions or []))
    if rep.reported_org_id:
        m = get_membership(db, rep.reported_org_id, user.id)
        allowed = allowed or bool(m and "MANAGE_MEMBERS" in (m.permissions or []))
    if not allowed:
        raise NotFound("Case not found")  # do not reveal that a case exists to uninvolved users
    d = (
        db.execute(
            select(InvestigationDecision)
            .where(InvestigationDecision.case_id == case.id, InvestigationDecision.superseded.is_(False))
            .order_by(InvestigationDecision.created_at.desc())
        )
        .scalars()
        .first()
    )
    if d is None or d.decision != DecisionType.VERIFIED_ISSUE or case.status != CaseStatus.DECIDED:
        raise Conflict("There is no appealable adverse decision on this case", code="NOT_APPEALABLE")
    if utcnow() > d.created_at + timedelta(days=APPEAL_WINDOW_DAYS):
        raise Conflict("The appeal window has closed", code="APPEAL_WINDOW_CLOSED")
    ap = Appeal(case_id=case.id, decision_id=d.id, appellant_id=user.id, grounds=grounds)
    db.add(ap)
    case.status = CaseStatus.APPEALED
    case_event(db, case, user, "APPEAL_SUBMITTED", None)
    db.flush()
    audit_service.record(
        db, "APPEAL_SUBMIT", actor=user, resource_type="appeal", resource_id=ap.id, metadata={"case_id": str(case.id)}
    )
    db.commit()
    return ap


def list_appeals(db: Session, user: User, status: str | None, limit: int, offset: int):
    """Appeals visible to the user (admins see all, others their own)."""
    q = select(Appeal)
    if not is_admin(user):
        q = q.where(Appeal.appellant_id == user.id)
    if status:
        q = q.where(Appeal.status == AppealStatus(status))
    return paginate(db, q.order_by(Appeal.created_at.desc()), limit, offset)


def decide_appeal(db: Session, admin: User, appeal_id: uuid.UUID, outcome: AppealStatus, reason: str) -> Appeal:
    """A different admin upholds or overturns the decision; overturning lifts the flags."""
    ap = db.get(Appeal, appeal_id)
    if ap is None:
        raise NotFound("Appeal not found")
    if ap.status != AppealStatus.SUBMITTED:
        raise Conflict("Appeal already decided", code="ALREADY_DECIDED")
    if outcome == AppealStatus.SUBMITTED:
        raise ValidationFailed("outcome must be UPHELD or OVERTURNED")
    d = get_or_404(db, InvestigationDecision, ap.decision_id)
    if d.decided_by == admin.id:
        raise Forbidden("The original decision-maker cannot review the appeal", code="CONFLICT_OF_INTEREST")
    case = load_case(db, ap.case_id)
    ap.status, ap.reviewer_id, ap.decision_reason, ap.decided_at = outcome, admin.id, reason, utcnow()
    if outcome == AppealStatus.OVERTURNED:
        d.superseded = True
        for f in db.execute(
            select(EntityFlag).where(EntityFlag.decision_id == d.id, EntityFlag.active.is_(True))
        ).scalars():
            f.active, f.deactivated_at = False, utcnow()
        rep = get_or_404(db, FraudReport, case.report_id)
        rep.status = ReportStatus.DISMISSED
        if rep.reported_offer_id:
            offer = get_or_404(db, Offer, rep.reported_offer_id)
            if offer.verification_status in (VerificationStatus.REJECTED, VerificationStatus.DISPUTED):
                verification_service.set_status(
                    db,
                    offer,
                    VerificationStatus.NEEDS_REVIEW,
                    admin,
                    "Appeal overturned the adverse decision",
                    event_type="APPEAL_OVERTURNED",
                )
                verification_service.run_verification(db, offer, admin, "Re-evaluation after appeal")
    case.status = CaseStatus.CLOSED
    case.closed_at = utcnow()
    case_event(db, case, admin, f"APPEAL_{outcome.value}", reason[:200])
    audit_service.record(
        db,
        "APPEAL_DECISION",
        actor=admin,
        resource_type="appeal",
        resource_id=ap.id,
        metadata={"outcome": outcome.value},
    )
    notification_service.notify(
        db,
        ap.appellant_id,
        "APPEAL_DECIDED",
        f"Your appeal was {outcome.value.lower()}",
        resource_type="appeal",
        resource_id=ap.id,
    )
    db.commit()
    return ap
