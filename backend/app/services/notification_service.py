"""In-app notifications."""

from __future__ import annotations

import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.exceptions import NotFound
from app.models import Notification
from app.utils.time import utcnow


def notify(
    db: Session,
    user_id: uuid.UUID,
    type_: str,
    title: str,
    body: str | None = None,
    resource_type: str | None = None,
    resource_id=None,
) -> Notification:
    """In-app notification (delivery channel for email/push is a documented extension point)."""
    n = Notification(
        user_id=user_id,
        type=type_,
        title=title[:200],
        body=(body or None),
        resource_type=resource_type,
        resource_id=str(resource_id) if resource_id else None,
        created_at=utcnow(),
    )
    db.add(n)
    return n


def list_for_user(db: Session, user_id: uuid.UUID, unread_only: bool, limit: int, offset: int):
    """The user's notifications, newest first."""
    q = select(Notification).where(Notification.user_id == user_id)
    if unread_only:
        q = q.where(Notification.is_read.is_(False))
    total = db.scalar(select(func.count()).select_from(q.subquery()))
    items = db.execute(q.order_by(Notification.created_at.desc()).limit(limit).offset(offset)).scalars().all()
    return items, total or 0


def mark_read(db: Session, user_id: uuid.UUID, notification_id: uuid.UUID) -> Notification:
    """Mark one of the user's notifications as read."""
    n = db.get(Notification, notification_id)
    if n is None or n.user_id != user_id:
        raise NotFound("Notification not found")
    n.is_read = True
    db.commit()
    return n
