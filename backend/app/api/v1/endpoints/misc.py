"""Notifications, personal audit trail, compensation tools."""

import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.auth import ADMIN_ROLES, current_candidate, get_current_user, require_roles
from app.core.database import get_db
from app.models import AuditLog, User
from app.models.enums import Role
from app.repositories.common import paginate
from app.schemas.common import ERROR_RESPONSES, Page, PageParams
from app.services import compensation_service, notification_service, trends_service

notifications = APIRouter(prefix="/notifications", tags=["Notifications"], responses=ERROR_RESPONSES)
audit = APIRouter(prefix="/audit", tags=["Audit"], responses=ERROR_RESPONSES)
compensation = APIRouter(prefix="/compensation", tags=["Compensation"], responses=ERROR_RESPONSES)


class NotificationOut(BaseModel):
    """One in-app notification."""

    id: uuid.UUID
    type: str
    title: str
    body: str | None
    resource_type: str | None
    resource_id: str | None
    is_read: bool
    created_at: datetime

    model_config = {"from_attributes": True}


@notifications.get("", response_model=Page[NotificationOut])
def list_notifications(
    unread_only: bool = False,
    p: PageParams = Depends(),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """The signed-in user's notifications, newest first."""
    items, total = notification_service.list_for_user(db, user.id, unread_only, p.limit, p.offset)
    return {
        "items": [NotificationOut.model_validate(n) for n in items],
        "total": total,
        "limit": p.limit,
        "offset": p.offset,
    }


@notifications.post("/{notification_id}/read", response_model=NotificationOut)
def mark_read(notification_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Mark one of the user's own notifications as read."""
    return notification_service.mark_read(db, user.id, notification_id)


@audit.get("/me", summary="Your own audit trail (actions you performed)")
def my_audit(p: PageParams = Depends(), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Audit entries about the signed-in user's own actions."""
    items, total = paginate(
        db, select(AuditLog).where(AuditLog.actor_id == user.id).order_by(AuditLog.id.desc()), p.limit, p.offset
    )
    return {
        "items": [
            {
                "id": a.id,
                "action": a.action,
                "resource_type": a.resource_type,
                "resource_id": a.resource_id,
                "outcome": a.outcome,
                "created_at": a.created_at,
            }
            for a in items
        ],
        "total": total,
        "limit": p.limit,
        "offset": p.offset,
    }


@compensation.get("/comparison", summary="Compare your own offers (same-currency ranking)")
def compare(
    offer_ids: list[uuid.UUID] | None = Query(None),
    user: User = Depends(current_candidate),
    db: Session = Depends(get_db),
):
    """Compare the candidate's own offers."""
    return compensation_service.compare_my_offers(db, user, offer_ids)


@compensation.get(
    "/benchmarks", summary="k-anonymous market benchmark from VERIFIED offers (suppressed below 5 samples)"
)
def benchmarks(
    job_title: str = Query(min_length=3, max_length=100),
    currency: str = Query(min_length=3, max_length=3),
    location: str | None = Query(None, max_length=100),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """K-anonymous pay benchmark for a job title (suppressed for small groups)."""
    return compensation_service.benchmarks(db, job_title, currency, location)


transparency = APIRouter(prefix="/transparency", tags=["Transparency dashboard"], responses=ERROR_RESPONSES)
coordinator = APIRouter(prefix="/coordinator", tags=["Placement coordinator"], responses=ERROR_RESPONSES)


@transparency.get(
    "/verified-offers", summary="Verified offers by company and role (aggregate counts only, small groups suppressed)"
)
def verified_offers(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Aggregate counts of verified offers (no candidate data)."""
    return compensation_service.transparency_overview(db)


@transparency.get(
    "/trends", summary="Recruitment trends: monthly offer volumes and top verified roles (aggregates only)"
)
def recruitment_trends(
    months: int = Query(6, ge=1, le=24), user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    """Monthly recruitment trends (aggregates only)."""
    return trends_service.recruitment_trends(db, months)


@coordinator.get("/dashboard", summary="Placement coordinator / admin overview (aggregates only; no confidential data)")
def coordinator_dashboard(
    user: User = Depends(require_roles(Role.PLACEMENT_COORDINATOR, *ADMIN_ROLES)), db: Session = Depends(get_db)
):
    """Aggregate placement overview for coordinators and admins."""
    return compensation_service.transparency_overview(db)


directory = APIRouter(prefix="/directory", tags=["Transparency dashboard"], responses=ERROR_RESPONSES)


@directory.get(
    "/verified-offers", summary="Browse verified offers by company and role (no candidate data; small groups hidden)"
)
def verified_directory(
    q: str | None = Query(None, max_length=100),
    p: PageParams = Depends(),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Directory of verified offers by company and role (small groups hidden)."""
    return compensation_service.verified_directory(db, q, p.limit, p.offset)
