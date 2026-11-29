"""Admin and reviewer endpoints: dashboards, organization and offer review, investigations signals, flags, audit."""

import uuid
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.auth import current_admin, current_super_admin
from app.core.database import get_db
from app.models import (
    Appeal,
    AuditLog,
    EntityFlag,
    FraudReport,
    InvestigationCase,
    Offer,
    Organization,
    User,
)
from app.models.enums import (
    AppealStatus,
    CaseStatus,
    OrgVerificationStatus,
    ReportStatus,
    VerificationStatus,
)
from app.repositories.common import paginate
from app.schemas.auth import RoleChange, StatusChange, UserOut
from app.schemas.common import ERROR_RESPONSES, Page, PageParams, page_of
from app.schemas.fraud import FlagOut, FlagRenew, SignalOut, SignalReview
from app.schemas.offer import OfferOut
from app.schemas.organization import OrganizationOut, OrgDecision
from app.services import (
    audit_service,
    duplicate_service,
    fraud_service,
    offer_service,
    organization_service,
    user_service,
    verification_service,
)
from app.services import fraud_signals as signals_svc
from app.utils.time import utcnow

router = APIRouter(prefix="/admin", tags=["Admin"], responses=ERROR_RESPONSES)


@router.get("/dashboard", summary="Operational counters (no personal data)")
def dashboard(admin: User = Depends(current_admin), db: Session = Depends(get_db)):
    """Operational counters (no personal data)."""

    def count(model, *conds):
        return db.scalar(select(func.count()).select_from(model).where(*conds)) or 0

    return {
        "offers_total": count(Offer),
        "offers_needing_review": count(
            Offer, Offer.verification_status.in_([VerificationStatus.NEEDS_REVIEW, VerificationStatus.EVIDENCE_REVIEW])
        ),
        "offers_awaiting_issuer": count(
            Offer, Offer.verification_status == VerificationStatus.ISSUER_CONFIRMATION_PENDING
        ),
        "organizations_pending": count(Organization, Organization.verification_status == OrgVerificationStatus.PENDING),
        "reports_open": count(
            FraudReport,
            FraudReport.status.in_([ReportStatus.SUBMITTED, ReportStatus.TRIAGED, ReportStatus.NEEDS_EVIDENCE]),
        ),
        "cases_open": count(InvestigationCase, InvestigationCase.status == CaseStatus.OPEN),
        "appeals_pending": count(Appeal, Appeal.status == AppealStatus.SUBMITTED),
        "active_flags": count(EntityFlag, EntityFlag.active.is_(True)),
        "flags_due_for_review": count(EntityFlag, EntityFlag.active.is_(True), EntityFlag.review_due_at < utcnow()),
        "generated_at": utcnow(),
    }


@router.get("/pending-verifications", response_model=Page[OfferOut], summary="Offers waiting on human review")
def pending_verifications(
    p: PageParams = Depends(), admin: User = Depends(current_admin), db: Session = Depends(get_db)
):
    """Offers waiting on human review."""
    q = (
        select(Offer)
        .where(
            Offer.verification_status.in_(
                [VerificationStatus.NEEDS_REVIEW, VerificationStatus.EVIDENCE_REVIEW, VerificationStatus.DISPUTED]
            )
        )
        .order_by(Offer.updated_at)
    )
    items, total = paginate(db, q, p.limit, p.offset)
    return {
        "items": [OfferOut.model_validate(offer_service.build_view(db, admin, o)) for o in items],
        "total": total,
        "limit": p.limit,
        "offset": p.offset,
    }


@router.get("/pending-organizations", response_model=Page[OrganizationOut])
def pending_orgs(p: PageParams = Depends(), admin: User = Depends(current_admin), db: Session = Depends(get_db)):
    """Organizations waiting for verification review."""
    items, total = paginate(
        db,
        select(Organization)
        .where(Organization.verification_status == OrgVerificationStatus.PENDING)
        .order_by(Organization.updated_at),
        p.limit,
        p.offset,
    )
    return page_of(items, total, p, OrganizationOut)


@router.post(
    "/organizations/{organization_id}/verification-decision",
    response_model=OrganizationOut,
    summary="Reviewer decision on an organization (VERIFIED / REJECTED / SUSPENDED / PENDING)",
)
def decide_org(
    organization_id: uuid.UUID, body: OrgDecision, admin: User = Depends(current_admin), db: Session = Depends(get_db)
):
    """Reviewer decision on an organization (VERIFIED / REJECTED / SUSPENDED / PENDING)."""
    return organization_service.admin_decide(
        db, admin, organization_id, body.status, body.explanation, body.evidence_references
    )


class OfferReview(BaseModel):
    """API request body: reviewer decision on an offer."""

    decision: Literal[
        "ACKNOWLEDGE_WARNINGS",
        "REOPEN",
        "EVIDENCE_REVIEW",
        "NEEDS_REVIEW",
        "PARTIALLY_VERIFIED",
        "UNCONFIRMED",
        "REJECTED",
        "DISPUTED",
    ]
    reason: str = Field(min_length=10, max_length=1000)
    acknowledge: list[str] = Field(
        default_factory=list, description="Check types to acknowledge (ACKNOWLEDGE_WARNINGS)"
    )


@router.post("/offers/{offer_id}/review", summary="Reviewer action on an offer. VERIFIED can never be forced.")
def review_offer(
    offer_id: uuid.UUID, body: OfferReview, admin: User = Depends(current_admin), db: Session = Depends(get_db)
):
    """Reviewer action on an offer. VERIFIED can never be forced."""
    offer = verification_service.admin_review(db, admin, offer_id, body.decision, body.reason, body.acknowledge)
    return {"offer_id": offer.id, "verification_status": offer.verification_status}


@router.get(
    "/offers/{offer_id}/duplicate-matches",
    summary="Cross-record duplicate details (admins only; the access is audited)",
)
def duplicate_matches(offer_id: uuid.UUID, admin: User = Depends(current_admin), db: Session = Depends(get_db)):
    """Cross-record duplicate details (admins only; the access is audited)."""
    offer = db.get(Offer, offer_id)
    if offer is None:
        from app.core.exceptions import NotFound

        raise NotFound("Offer not found")
    audit_service.record(db, "ADMIN_DUPLICATE_LOOKUP", actor=admin, resource_type="offer", resource_id=offer.id)
    db.commit()
    return duplicate_service.admin_matches(db, offer)


@router.get("/investigations", summary="Case queue (same data as /investigations)")
def investigations(
    status: str | None = None,
    p: PageParams = Depends(),
    admin: User = Depends(current_admin),
    db: Session = Depends(get_db),
):
    """Case queue (same data as /investigations)."""
    from app.schemas.fraud import CaseOut

    items, total = fraud_service.list_cases(db, status, None, p.limit, p.offset)
    return page_of(items, total, p, CaseOut)


@router.get("/audit-logs", summary="Hash-chained audit trail (filterable). Pass verify=true to validate the chain.")
def audit_logs(
    action: str | None = None,
    actor_id: uuid.UUID | None = None,
    resource_type: str | None = None,
    resource_id: str | None = None,
    verify: bool = False,
    p: PageParams = Depends(),
    admin: User = Depends(current_admin),
    db: Session = Depends(get_db),
):
    """Hash-chained audit trail (filterable). Pass verify=true to validate the chain."""
    q = select(AuditLog)
    for col, val in (
        (AuditLog.action, action),
        (AuditLog.actor_id, actor_id),
        (AuditLog.resource_type, resource_type),
        (AuditLog.resource_id, resource_id),
    ):
        if val is not None:
            q = q.where(col == val)
    items, total = paginate(db, q.order_by(AuditLog.id.desc()), p.limit, p.offset)
    out = {
        "items": [
            {
                "id": a.id,
                "actor_id": a.actor_id,
                "actor_role": a.actor_role,
                "action": a.action,
                "resource_type": a.resource_type,
                "resource_id": a.resource_id,
                "outcome": a.outcome,
                "request_id": a.request_id,
                "metadata": a.log_metadata,
                "created_at": a.created_at,
                "entry_hash": a.entry_hash,
            }
            for a in items
        ],
        "total": total,
        "limit": p.limit,
        "offset": p.offset,
    }
    if verify:
        out["chain"] = audit_service.verify_chain(db)
    return out


@router.get(
    "/fraud-signals", response_model=Page[SignalOut], summary="Privacy-safe, explainable leads for human review"
)
def fraud_signals(
    status: str | None = None,
    p: PageParams = Depends(),
    admin: User = Depends(current_admin),
    db: Session = Depends(get_db),
):
    """Privacy-safe, explainable leads for human review."""
    items, total = signals_svc.list_signals(db, status, p.limit, p.offset)
    return page_of(items, total, p, SignalOut)


@router.post("/fraud-signals/{signal_id}/review", response_model=SignalOut)
def review_signal(
    signal_id: uuid.UUID, body: SignalReview, admin: User = Depends(current_admin), db: Session = Depends(get_db)
):
    """Mark a fraud signal as reviewed."""
    return signals_svc.review_signal(db, admin, signal_id, body.status)


@router.post(
    "/users/{user_id}/role", response_model=UserOut, summary="SUPER_ADMIN only: change a user's role (audited)"
)
def set_role(
    user_id: uuid.UUID, body: RoleChange, admin: User = Depends(current_super_admin), db: Session = Depends(get_db)
):
    """SUPER_ADMIN only: change a user's role (audited)."""
    return user_service.set_role(db, admin, user_id, body.role, body.reason)


@router.post(
    "/users/{user_id}/status", response_model=UserOut, summary="SUPER_ADMIN only: enable/disable an account (audited)"
)
def set_status(
    user_id: uuid.UUID, body: StatusChange, admin: User = Depends(current_super_admin), db: Session = Depends(get_db)
):
    """SUPER_ADMIN only: enable/disable an account (audited)."""
    return user_service.set_status(db, admin, user_id, body.status, body.reason)


@router.get("/flags", response_model=Page[FlagOut], summary="Evidence-backed flags (the blacklist). Never public.")
def list_flags(
    active: bool | None = None,
    p: PageParams = Depends(),
    admin: User = Depends(current_admin),
    db: Session = Depends(get_db),
):
    """Evidence-backed flags (the blacklist). Never public."""
    items, total = signals_svc.list_flags(db, active, p.limit, p.offset)
    return page_of(items, total, p, FlagOut)


@router.post(
    "/flags/{flag_id}/renew", response_model=FlagOut, summary="Periodic review: re-confirm a flag with a reason"
)
def renew_flag(
    flag_id: uuid.UUID, body: FlagRenew, admin: User = Depends(current_admin), db: Session = Depends(get_db)
):
    """Periodic review: re-confirm a flag with a reason."""
    return signals_svc.renew_flag(db, admin, flag_id, body.reason)
