"""Fraud reports, investigations, decisions, appeals, flags and privacy-safe intelligence signals.

Principles: reports never auto-blacklist; only a human admin decision with evidence can create a flag;
AI may summarise but never decides; appeals are reviewed by a different admin than the decider.
"""

from __future__ import annotations

import uuid
from collections import defaultdict
from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import ratelimit
from app.core.exceptions import Conflict, Forbidden, NotFound, ValidationFailed
from app.core.permissions import get_membership, is_admin
from app.core.security import hmac_pseudonym, sha256_hex
from app.integrations.ai.provider import get_provider
from app.models import (
    Appeal,
    EntityFlag,
    FraudEvidence,
    FraudIntelligenceSignal,
    FraudReport,
    InvestigationCase,
    InvestigationDecision,
    InvestigationEvent,
    Offer,
    OfferFingerprint,
    Organization,
    User,
)
from app.models.enums import (
    AppealStatus,
    CaseStatus,
    DecisionType,
    FraudCategory,
    ReportStatus,
    SignalConfidence,
    SignalStatus,
    VerificationStatus,
)
from app.repositories.common import paginate
from app.services import audit_service, notification_service, verification_service
from app.utils.ids import new_case_number
from app.utils.time import utcnow

EVIDENCE_KINDS = {"SCREENSHOT_REFERENCE", "MESSAGE_TEXT", "URL", "DOCUMENT_REFERENCE", "NOTE", "PAYMENT_REQUEST"}
FLAG_REVIEW_DAYS = 180
APPEAL_WINDOW_DAYS = 30
MAX_OPEN_REPORTS_PER_USER = 20


def _event(db: Session, case: InvestigationCase, actor: User | None, type_: str, note: str | None = None) -> None:
    db.add(InvestigationEvent(case_id=case.id, actor_id=actor.id if actor else None, event_type=type_, note=note))


def _contact_hash(contact: str | None) -> str | None:
    if not contact:
        return None
    norm = "".join(ch for ch in contact.lower().strip() if ch.isalnum() or ch in "@.+")
    return hmac_pseudonym(norm, "reported-contact", 64) if norm else None


# ---------- reports ----------
def submit_report(db: Session, user: User, data: dict) -> FraudReport:
    ratelimit.hit_named("fraud-report", str(user.id), "rl_fraud_report")
    if is_admin(user):
        raise Forbidden("Administrators investigate reports rather than file them", code="ROLE_FORBIDDEN")
    org_id = data.get("reported_organization_id")
    if org_id and db.get(Organization, org_id) is None:
        raise ValidationFailed("Unknown organization", code="UNKNOWN_ORGANIZATION")
    offer = None
    if data.get("offer_reference"):
        from app.services.consent_service import _find_offer_by_ref

        offer = _find_offer_by_ref(db, data["offer_reference"])
        org_id = org_id or offer.organization_id
    chash = _contact_hash(data.get("reported_contact"))
    if not (org_id or offer or chash or data.get("reported_entity_label")):
        raise ValidationFailed(
            "Identify the reported entity (organization, offer, contact or label)", code="ENTITY_REQUIRED"
        )
    cat = FraudCategory(data["category"])
    since = utcnow() - timedelta(days=1)
    dup = (
        db.scalar(
            select(func.count())
            .select_from(FraudReport)
            .where(
                FraudReport.reporter_id == user.id,
                FraudReport.category == cat,
                FraudReport.created_at >= since,
                FraudReport.reported_org_id == org_id,
                FraudReport.reported_offer_id == (offer.id if offer else None),
                FraudReport.contact_hash == chash,
            )
        )
        or 0
    )
    if dup:
        raise Conflict("You already submitted a matching report in the last 24 hours", code="DUPLICATE_REPORT")
    open_count = (
        db.scalar(
            select(func.count())
            .select_from(FraudReport)
            .where(
                FraudReport.reporter_id == user.id,
                FraudReport.status.in_(
                    [
                        ReportStatus.SUBMITTED,
                        ReportStatus.TRIAGED,
                        ReportStatus.INVESTIGATING,
                        ReportStatus.NEEDS_EVIDENCE,
                    ]
                ),
            )
        )
        or 0
    )
    if open_count >= MAX_OPEN_REPORTS_PER_USER:
        raise Conflict("Too many open reports", code="TOO_MANY_OPEN_REPORTS")
    rep = FraudReport(
        reporter_id=user.id,
        category=cat,
        description=data["description"],
        reported_org_id=org_id,
        reported_offer_id=offer.id if offer else None,
        reported_entity_label=data.get("reported_entity_label"),
        contact_hash=chash,
    )
    db.add(rep)
    db.flush()
    audit_service.record(
        db,
        "FRAUD_REPORT",
        actor=user,
        resource_type="fraud_report",
        resource_id=rep.id,
        metadata={"category": cat.value},
    )
    aggregate_signals(db)
    db.commit()
    return rep


def add_report_evidence(
    db: Session, user: User, report_id: uuid.UUID, kind: str, description: str, content: str | None
) -> FraudEvidence:
    rep = db.get(FraudReport, report_id)
    if rep is None or rep.reporter_id != user.id:
        raise NotFound("Report not found")
    if rep.status in (ReportStatus.RESOLVED, ReportStatus.DISMISSED):
        raise Conflict("Report is closed", code="REPORT_CLOSED")
    return _add_evidence(db, user, rep, kind, description, content)


def _add_evidence(
    db: Session, user: User, rep: FraudReport, kind: str, description: str, content: str | None
) -> FraudEvidence:
    if kind not in EVIDENCE_KINDS:
        raise ValidationFailed(f"kind must be one of {sorted(EVIDENCE_KINDS)}", code="INVALID_EVIDENCE_KIND")
    case = db.execute(select(InvestigationCase).where(InvestigationCase.report_id == rep.id)).scalar_one_or_none()
    ev = FraudEvidence(
        report_id=rep.id,
        case_id=case.id if case else None,
        submitted_by=user.id,
        kind=kind,
        description=description,
        content=content,
        content_hash=sha256_hex(content) if content else None,
    )
    db.add(ev)
    db.flush()
    audit_service.record(
        db,
        "FRAUD_EVIDENCE_ADD",
        actor=user,
        resource_type="fraud_report",
        resource_id=rep.id,
        metadata={"kind": kind, "evidence_id": str(ev.id)},
    )
    if case:
        _event(db, case, user, "EVIDENCE_ADDED", f"{kind}")
    if rep.status == ReportStatus.NEEDS_EVIDENCE:
        rep.status = ReportStatus.INVESTIGATING if case else ReportStatus.TRIAGED
    db.commit()
    return ev


def list_reports(db: Session, user: User, status: str | None, category: str | None, limit: int, offset: int):
    q = select(FraudReport)
    if not is_admin(user):
        q = q.where(FraudReport.reporter_id == user.id)
    if status:
        q = q.where(FraudReport.status == ReportStatus(status))
    if category:
        q = q.where(FraudReport.category == FraudCategory(category))
    return paginate(db, q.order_by(FraudReport.created_at.desc()), limit, offset)


def get_report(db: Session, user: User, report_id: uuid.UUID) -> tuple[FraudReport, list[FraudEvidence]]:
    rep = db.get(FraudReport, report_id)
    if rep is None or (rep.reporter_id != user.id and not is_admin(user)):
        raise NotFound("Report not found")
    evidence = list(
        db.execute(
            select(FraudEvidence).where(FraudEvidence.report_id == rep.id).order_by(FraudEvidence.created_at)
        ).scalars()
    )
    if not is_admin(user):
        evidence = [e for e in evidence if e.submitted_by == user.id]
    return rep, evidence


def triage(db: Session, admin: User, report_id: uuid.UUID, status: ReportStatus, note: str | None) -> FraudReport:
    rep = db.get(FraudReport, report_id)
    if rep is None:
        raise NotFound("Report not found")
    if status not in (ReportStatus.TRIAGED, ReportStatus.NEEDS_EVIDENCE, ReportStatus.DISMISSED):
        raise ValidationFailed("Triage may set TRIAGED, NEEDS_EVIDENCE or DISMISSED", code="INVALID_TRIAGE")
    if rep.status in (ReportStatus.RESOLVED, ReportStatus.DISMISSED):
        raise Conflict("Report is closed", code="REPORT_CLOSED")
    if status == ReportStatus.DISMISSED and not note:
        raise ValidationFailed("A dismissal needs a reason", code="REASON_REQUIRED")
    rep.status, rep.triage_note = status, note
    audit_service.record(
        db,
        "FRAUD_REPORT_TRIAGE",
        actor=admin,
        resource_type="fraud_report",
        resource_id=rep.id,
        metadata={"status": status.value},
    )
    if status == ReportStatus.NEEDS_EVIDENCE:
        notification_service.notify(
            db,
            rep.reporter_id,
            "REPORT_NEEDS_EVIDENCE",
            "Your report needs more evidence",
            resource_type="fraud_report",
            resource_id=rep.id,
        )
    db.commit()
    return rep


# ---------- cases ----------
def open_case(db: Session, admin: User, report_id: uuid.UUID, assignee_id: uuid.UUID | None) -> InvestigationCase:
    rep = db.get(FraudReport, report_id)
    if rep is None:
        raise NotFound("Report not found")
    if db.scalar(select(func.count()).select_from(InvestigationCase).where(InvestigationCase.report_id == rep.id)):
        raise Conflict("A case already exists for this report", code="CASE_EXISTS")
    if rep.status in (ReportStatus.RESOLVED, ReportStatus.DISMISSED):
        raise Conflict("Report is closed", code="REPORT_CLOSED")
    assignee = db.get(User, assignee_id) if assignee_id else admin
    if assignee is None or not is_admin(assignee):
        raise ValidationFailed("Assignee must be an administrator", code="INVALID_ASSIGNEE")
    case = InvestigationCase(
        case_number=new_case_number(), report_id=rep.id, assigned_to=assignee.id, opened_by=admin.id
    )
    db.add(case)
    db.flush()
    rep.status = ReportStatus.INVESTIGATING
    for ev in db.execute(select(FraudEvidence).where(FraudEvidence.report_id == rep.id)).scalars():
        ev.case_id = case.id
    _event(db, case, admin, "CASE_OPENED", f"assigned to {assignee.id}")
    audit_service.record(
        db,
        "INVESTIGATION_OPEN",
        actor=admin,
        resource_type="investigation",
        resource_id=case.id,
        metadata={"report_id": str(rep.id), "assignee": str(assignee.id)},
    )
    db.commit()
    return case


def _case(db: Session, case_id: uuid.UUID) -> InvestigationCase:
    case = db.get(InvestigationCase, case_id)
    if case is None:
        raise NotFound("Case not found")
    return case


def list_cases(db: Session, status: str | None, assigned_to: uuid.UUID | None, limit: int, offset: int):
    q = select(InvestigationCase)
    if status:
        q = q.where(InvestigationCase.status == CaseStatus(status))
    if assigned_to:
        q = q.where(InvestigationCase.assigned_to == assigned_to)
    return paginate(db, q.order_by(InvestigationCase.created_at.desc()), limit, offset)


def case_detail(db: Session, admin: User, case_id: uuid.UUID) -> dict:
    case = _case(db, case_id)
    rep = db.get(FraudReport, case.report_id)
    audit_service.record(db, "INVESTIGATION_VIEW", actor=admin, resource_type="investigation", resource_id=case.id)
    db.commit()
    return {
        "case": case,
        "report": rep,
        "evidence": list(
            db.execute(
                select(FraudEvidence).where(FraudEvidence.report_id == rep.id).order_by(FraudEvidence.created_at)
            ).scalars()
        ),
        "timeline": list(
            db.execute(
                select(InvestigationEvent)
                .where(InvestigationEvent.case_id == case.id)
                .order_by(InvestigationEvent.created_at)
            ).scalars()
        ),
        "decisions": list(
            db.execute(
                select(InvestigationDecision)
                .where(InvestigationDecision.case_id == case.id)
                .order_by(InvestigationDecision.created_at)
            ).scalars()
        ),
        "appeals": list(
            db.execute(select(Appeal).where(Appeal.case_id == case.id).order_by(Appeal.created_at)).scalars()
        ),
    }


def add_case_evidence(
    db: Session, admin: User, case_id: uuid.UUID, kind: str, description: str, content: str | None
) -> FraudEvidence:
    case = _case(db, case_id)
    if case.status == CaseStatus.CLOSED:
        raise Conflict("Case is closed", code="CASE_CLOSED")
    return _add_evidence(db, admin, db.get(FraudReport, case.report_id), kind, description, content)


def add_note(db: Session, admin: User, case_id: uuid.UUID, note: str) -> None:
    case = _case(db, case_id)
    _event(db, case, admin, "NOTE", note)
    db.commit()


def _allowed_flag_targets(db: Session, rep: FraudReport) -> tuple[set[uuid.UUID], set[uuid.UUID]]:
    """(user ids, organization ids) a reviewer may flag in this case: people/orgs tied to the reported offer/org."""
    from app.models import OrganizationMember
    from app.models.enums import MemberStatus

    users: set[uuid.UUID] = set()
    orgs: set[uuid.UUID] = set()
    if rep.reported_offer_id:
        offer = db.get(Offer, rep.reported_offer_id)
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


def decide(
    db: Session,
    admin: User,
    case_id: uuid.UUID,
    decision: DecisionType,
    reason: str,
    evidence_ids: list[uuid.UUID],
    flag_targets: list[dict] | None = None,
) -> InvestigationDecision:
    case = _case(db, case_id)
    if case.status in (CaseStatus.CLOSED, CaseStatus.APPEALED):
        raise Conflict(f"Case is {case.status.value}; decisions are made through appeals", code="CASE_NOT_DECIDABLE")
    rep = db.get(FraudReport, case.report_id)
    valid_ids = {e.id for e in db.execute(select(FraudEvidence).where(FraudEvidence.report_id == rep.id)).scalars()}
    if set(evidence_ids) - valid_ids:
        raise ValidationFailed("Evidence ids must belong to this case", code="INVALID_EVIDENCE")
    if decision == DecisionType.VERIFIED_ISSUE and not evidence_ids:
        raise ValidationFailed("A VERIFIED_ISSUE decision must cite evidence", code="EVIDENCE_REQUIRED")
    prior = (
        db.execute(
            select(InvestigationDecision).where(
                InvestigationDecision.case_id == case.id, InvestigationDecision.superseded.is_(False)
            )
        )
        .scalars()
        .all()
    )
    for p in prior:
        p.superseded = True
    flag_targets = flag_targets or []
    if flag_targets and decision != DecisionType.VERIFIED_ISSUE:
        raise ValidationFailed(
            "Flags can only accompany a VERIFIED_ISSUE decision", code="FLAG_REQUIRES_VERIFIED_ISSUE"
        )
    ok_users, ok_orgs = _allowed_flag_targets(db, rep)
    for t in flag_targets:
        allowed = ok_users if t["entity_type"] == "USER" else ok_orgs
        if t["entity_id"] not in allowed:
            raise ValidationFailed("Flag target is not connected to this case", code="INVALID_FLAG_TARGET")
    d = InvestigationDecision(
        case_id=case.id,
        decided_by=admin.id,
        decision=decision,
        reason=reason,
        evidence_ids=[str(i) for i in evidence_ids],
    )
    db.add(d)
    db.flush()
    notify_parties = False
    if decision == DecisionType.VERIFIED_ISSUE:
        d.flag_applied = True
        d.review_due_at = utcnow() + timedelta(days=FLAG_REVIEW_DAYS)
        # The reported offer/contact are flagged automatically (as a consequence of the human decision);
        # people and organizations are flagged only when the reviewer names them explicitly.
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
                        reason=reason[:500],
                        review_due_at=d.review_due_at,
                    )
                )
        db.flush()
        for t in flag_targets:  # re-evaluate affected offers so the flag shows up as a review signal
            q = (
                select(Offer)
                .where(
                    Offer.candidate_id == t["entity_id"]
                    if t["entity_type"] == "USER"
                    else Offer.organization_id == t["entity_id"]
                )
                .limit(200)
            )
            for o in db.execute(q).scalars():
                verification_service.run_verification(db, o, admin, f"Flag applied: {case.case_number}")
        if rep.reported_offer_id:
            offer = db.get(Offer, rep.reported_offer_id)
            target = (
                VerificationStatus.REJECTED
                if rep.category in (FraudCategory.FAKE_OFFER, FraudCategory.DUPLICATE_DOCUMENT)
                else VerificationStatus.DISPUTED
            )
            if offer.verification_status != target:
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
        notify_parties = True
    rep.status = {
        DecisionType.VERIFIED_ISSUE: ReportStatus.RESOLVED,
        DecisionType.NO_ISSUE: ReportStatus.RESOLVED,
        DecisionType.INSUFFICIENT_EVIDENCE: ReportStatus.NEEDS_EVIDENCE,
        DecisionType.REFERRED: ReportStatus.TRIAGED,
    }[decision]
    case.status = (
        CaseStatus.OPEN
        if decision in (DecisionType.REFERRED, DecisionType.INSUFFICIENT_EVIDENCE)
        else CaseStatus.DECIDED
    )
    _event(db, case, admin, "DECISION", f"{decision.value}: {reason[:200]}")
    audit_service.record(
        db,
        "INVESTIGATION_DECISION",
        actor=admin,
        resource_type="investigation",
        resource_id=case.id,
        metadata={"decision": decision.value, "flag": d.flag_applied},
    )
    notification_service.notify(
        db,
        rep.reporter_id,
        "REPORT_OUTCOME",
        f"Your report was reviewed: {decision.value}",
        resource_type="fraud_report",
        resource_id=rep.id,
    )
    if notify_parties:
        for uid in _affected_user_ids(db, rep):
            notification_service.notify(
                db,
                uid,
                "DECISION_AFFECTS_YOU",
                "A decision affecting your offer or organization was recorded; you may appeal.",
                resource_type="investigation",
                resource_id=case.id,
            )
    aggregate_signals(db)
    db.commit()
    return d


def _affected_user_ids(db: Session, rep: FraudReport) -> set[uuid.UUID]:
    from app.models import OrganizationMember
    from app.models.enums import MemberStatus

    ids: set[uuid.UUID] = set()
    if rep.reported_offer_id:
        ids.add(db.get(Offer, rep.reported_offer_id).candidate_id)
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
    case = _case(db, case_id)
    rep = db.get(FraudReport, case.report_id)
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
    case = _case(db, case_id)
    rep = db.get(FraudReport, case.report_id)
    allowed = False
    if rep.reported_offer_id and db.get(Offer, rep.reported_offer_id).candidate_id == user.id:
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
    _event(db, case, user, "APPEAL_SUBMITTED", None)
    db.flush()
    audit_service.record(
        db, "APPEAL_SUBMIT", actor=user, resource_type="appeal", resource_id=ap.id, metadata={"case_id": str(case.id)}
    )
    db.commit()
    return ap


def list_appeals(db: Session, user: User, status: str | None, limit: int, offset: int):
    q = select(Appeal)
    if not is_admin(user):
        q = q.where(Appeal.appellant_id == user.id)
    if status:
        q = q.where(Appeal.status == AppealStatus(status))
    return paginate(db, q.order_by(Appeal.created_at.desc()), limit, offset)


def decide_appeal(db: Session, admin: User, appeal_id: uuid.UUID, outcome: AppealStatus, reason: str) -> Appeal:
    ap = db.get(Appeal, appeal_id)
    if ap is None:
        raise NotFound("Appeal not found")
    if ap.status != AppealStatus.SUBMITTED:
        raise Conflict("Appeal already decided", code="ALREADY_DECIDED")
    if outcome == AppealStatus.SUBMITTED:
        raise ValidationFailed("outcome must be UPHELD or OVERTURNED")
    d = db.get(InvestigationDecision, ap.decision_id)
    if d.decided_by == admin.id:
        raise Forbidden("The original decision-maker cannot review the appeal", code="CONFLICT_OF_INTEREST")
    case = _case(db, ap.case_id)
    ap.status, ap.reviewer_id, ap.decision_reason, ap.decided_at = outcome, admin.id, reason, utcnow()
    if outcome == AppealStatus.OVERTURNED:
        d.superseded = True
        for f in db.execute(
            select(EntityFlag).where(EntityFlag.decision_id == d.id, EntityFlag.active.is_(True))
        ).scalars():
            f.active, f.deactivated_at = False, utcnow()
        rep = db.get(FraudReport, case.report_id)
        rep.status = ReportStatus.DISMISSED
        if rep.reported_offer_id:
            offer = db.get(Offer, rep.reported_offer_id)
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
    _event(db, case, admin, f"APPEAL_{outcome.value}", reason[:200])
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


def lapse_expired_flags(db: Session) -> int:
    """Flags lapse when their review date passes without renewal by a new decision."""
    n = 0
    for f in db.execute(
        select(EntityFlag).where(EntityFlag.active.is_(True), EntityFlag.review_due_at < utcnow())
    ).scalars():
        f.active, f.deactivated_at = False, utcnow()
        n += 1
    db.commit()
    return n


# ---------- intelligence signals ----------
def _upsert_signal(
    db: Session, stype: str, kind: str, key: str, occ: int, sources: int, conf: SignalConfidence, why: str
) -> None:
    sig = db.execute(
        select(FraudIntelligenceSignal).where(
            FraudIntelligenceSignal.signal_type == stype, FraudIntelligenceSignal.subject_key == key
        )
    ).scalar_one_or_none()
    if sig is None:
        db.add(
            FraudIntelligenceSignal(
                signal_type=stype,
                subject_kind=kind,
                subject_key=key,
                confidence=conf,
                occurrences=occ,
                independent_sources=sources,
                explanation=why,
            )
        )
    elif sig.status == SignalStatus.OPEN or occ > sig.occurrences:
        sig.occurrences, sig.independent_sources, sig.confidence, sig.explanation = occ, sources, conf, why


def aggregate_signals(db: Session) -> None:
    """Idempotent aggregation. Signals are leads for human review – never findings, never public."""
    db.flush()
    by_org: dict = defaultdict(set)
    by_contact: dict = defaultdict(set)
    for rep in db.execute(select(FraudReport)).scalars():
        if rep.reported_org_id and rep.category in (FraudCategory.COMPANY_IMPERSONATION, FraudCategory.FAKE_OFFER):
            by_org[rep.reported_org_id].add(rep.reporter_id)
        if rep.contact_hash:
            by_contact[rep.contact_hash].add(rep.reporter_id)
    for org_id, reporters in by_org.items():
        if len(reporters) >= 2:
            _upsert_signal(
                db,
                "REPEATED_ORG_REPORTS",
                "ORGANIZATION",
                str(org_id),
                len(reporters),
                len(reporters),
                SignalConfidence.HIGH if len(reporters) >= 4 else SignalConfidence.MEDIUM,
                f"{len(reporters)} independent reporters filed impersonation/fake-offer reports about the same organization record.",
            )
    for h, reporters in by_contact.items():
        if len(reporters) >= 2:
            _upsert_signal(
                db,
                "REUSED_CONTACT",
                "CONTACT",
                h[:24],
                len(reporters),
                len(reporters),
                SignalConfidence.HIGH if len(reporters) >= 3 else SignalConfidence.MEDIUM,
                f"The same reported contact (pseudonymised) appears in {len(reporters)} independent reports.",
            )
    groups: dict = defaultdict(set)
    for fp, offer in db.execute(
        select(OfferFingerprint, Offer).join(Offer, Offer.id == OfferFingerprint.offer_id)
    ).all():
        groups[fp.exact_sha256].add(offer.candidate_id)
    for h, cands in groups.items():
        if len(cands) >= 2:
            _upsert_signal(
                db,
                "DOCUMENT_REUSED_ACROSS_CANDIDATES",
                "FINGERPRINT",
                h[:24],
                len(cands),
                len(cands),
                SignalConfidence.HIGH if len(cands) >= 4 else SignalConfidence.MEDIUM,
                f"An identical document was uploaded by {len(cands)} different candidate accounts. "
                "This may indicate reuse of a forged template, or a legitimately circulated document; it is not proof of fraud.",
            )


def list_signals(db: Session, status: str | None, limit: int, offset: int):
    q = select(FraudIntelligenceSignal)
    if status:
        q = q.where(FraudIntelligenceSignal.status == SignalStatus(status))
    return paginate(db, q.order_by(FraudIntelligenceSignal.updated_at.desc()), limit, offset)


def review_signal(db: Session, admin: User, signal_id: uuid.UUID, status: SignalStatus) -> FraudIntelligenceSignal:
    sig = db.get(FraudIntelligenceSignal, signal_id)
    if sig is None:
        raise NotFound("Signal not found")
    sig.status, sig.reviewed_by = status, admin.id
    audit_service.record(
        db,
        "FRAUD_SIGNAL_REVIEW",
        actor=admin,
        resource_type="fraud_signal",
        resource_id=sig.id,
        metadata={"status": status.value},
    )
    db.commit()
    return sig


def list_flags(db: Session, active: bool | None, limit: int, offset: int):
    q = select(EntityFlag)
    if active is not None:
        q = q.where(EntityFlag.active.is_(active))
    return paginate(db, q.order_by(EntityFlag.created_at.desc()), limit, offset)


def renew_flag(db: Session, admin: User, flag_id: uuid.UUID, reason: str) -> EntityFlag:
    """Periodic review: a reviewer re-confirms that a flag should stand, pushing the next review date."""
    f = db.get(EntityFlag, flag_id)
    if f is None:
        raise NotFound("Flag not found")
    if not f.active:
        raise Conflict("Flag is no longer active", code="FLAG_INACTIVE")
    f.review_due_at = utcnow() + timedelta(days=FLAG_REVIEW_DAYS)
    audit_service.record(
        db, "FLAG_REVIEW_RENEW", actor=admin, resource_type="flag", resource_id=f.id, metadata={"reason": reason}
    )
    db.commit()
    return f
