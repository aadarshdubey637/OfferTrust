"""Fraud reports, investigations, decisions, appeals, flags and privacy-safe intelligence signals.

Principles: reports never auto-blacklist; only a human admin decision with evidence can create a flag;
AI may summarise but never decides; appeals are reviewed by a different admin than the decider.
"""

from __future__ import annotations

import uuid
from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core import ratelimit
from app.core.exceptions import Conflict, Forbidden, NotFound, ValidationFailed
from app.core.permissions import is_admin
from app.core.security import hmac_pseudonym, sha256_hex
from app.models import (
    Appeal,
    FraudEvidence,
    FraudReport,
    InvestigationCase,
    InvestigationDecision,
    InvestigationEvent,
    Organization,
    User,
)
from app.models.enums import (
    CaseStatus,
    FraudCategory,
    ReportStatus,
)
from app.repositories.common import get_or_404, paginate
from app.services import audit_service, notification_service
from app.services.fraud_common import case_event, load_case
from app.services.fraud_signals import aggregate_signals
from app.utils.ids import new_case_number
from app.utils.time import utcnow

EVIDENCE_KINDS = {"SCREENSHOT_REFERENCE", "MESSAGE_TEXT", "URL", "DOCUMENT_REFERENCE", "NOTE", "PAYMENT_REQUEST"}
MAX_OPEN_REPORTS_PER_USER = 20


def _contact_hash(contact: str | None) -> str | None:
    if not contact:
        return None
    norm = "".join(ch for ch in contact.lower().strip() if ch.isalnum() or ch in "@.+")
    return hmac_pseudonym(norm, "reported-contact", 64) if norm else None


# ---------- reports ----------
def submit_report(db: Session, user: User, data: dict) -> FraudReport:
    """File a fraud report (rate-limited); never auto-flags anyone."""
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
    """Attach evidence to the reporter's own open report."""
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
        case_event(db, case, user, "EVIDENCE_ADDED", f"{kind}")
    if rep.status == ReportStatus.NEEDS_EVIDENCE:
        rep.status = ReportStatus.INVESTIGATING if case else ReportStatus.TRIAGED
    db.commit()
    return ev


def list_reports(db: Session, user: User, status: str | None, category: str | None, limit: int, offset: int):
    """Reports visible to the user (their own, or all for admins)."""
    q = select(FraudReport)
    if not is_admin(user):
        q = q.where(FraudReport.reporter_id == user.id)
    if status:
        q = q.where(FraudReport.status == ReportStatus(status))
    if category:
        q = q.where(FraudReport.category == FraudCategory(category))
    return paginate(db, q.order_by(FraudReport.created_at.desc()), limit, offset)


def get_report(db: Session, user: User, report_id: uuid.UUID) -> tuple[FraudReport, list[FraudEvidence]]:
    """One report with its evidence, for its reporter or an admin."""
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
    """Admin sets a report's triage status."""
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
    """Open an investigation case for a report and assign it."""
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
    case_event(db, case, admin, "CASE_OPENED", f"assigned to {assignee.id}")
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
    return case


def list_cases(db: Session, status: str | None, assigned_to: uuid.UUID | None, limit: int, offset: int):
    """Investigation cases, optionally filtered by status or assignee."""
    q = select(InvestigationCase)
    if status:
        q = q.where(InvestigationCase.status == CaseStatus(status))
    if assigned_to:
        q = q.where(InvestigationCase.assigned_to == assigned_to)
    return paginate(db, q.order_by(InvestigationCase.created_at.desc()), limit, offset)


def case_detail(db: Session, admin: User, case_id: uuid.UUID) -> dict:
    """Case, report, evidence and timeline for admins."""
    case = load_case(db, case_id)
    rep = get_or_404(db, FraudReport, case.report_id)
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
    """Admin adds evidence to a case's report."""
    case = load_case(db, case_id)
    if case.status == CaseStatus.CLOSED:
        raise Conflict("Case is closed", code="CASE_CLOSED")
    return _add_evidence(db, admin, get_or_404(db, FraudReport, case.report_id), kind, description, content)


def add_note(db: Session, admin: User, case_id: uuid.UUID, note: str) -> None:
    """Admin adds a note to the case timeline."""
    case = load_case(db, case_id)
    case_event(db, case, admin, "NOTE", note)
    db.commit()
