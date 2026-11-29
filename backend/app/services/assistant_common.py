"""Shared building blocks for OfferBuddy tools: result types, role sets and id resolution."""

from __future__ import annotations

import uuid
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from sqlalchemy.orm import Session

from app.core.exceptions import AppError
from app.models import Offer, User
from app.models.enums import Role
from app.services import offer_service

CANDIDATE = {Role.CANDIDATE}
ORG_ROLES = {Role.HR, Role.COMPANY_ADMIN}
ADMINS = {Role.VERIFICATION_ADMIN, Role.SUPER_ADMIN}
ORG_AND_ADMIN = ORG_ROLES | ADMINS

ID_PROP = {
    "type": "string",
    "description": "The offer_id from get_my_offers (preferred), or its OfferTrust ID (OT-...) or exact job title",
}


@dataclass
class ToolResult:
    """What a tool returns: data for the model (sanitised later) and an optional card for the UI."""

    data: dict[str, Any]
    card: dict[str, Any] | None = None


@dataclass
class Tool:
    """A registered, role-gated, read-only tool."""

    name: str
    description: str
    schema: dict[str, Any]
    roles: set[Role]
    fn: Callable[[Session, User, dict], ToolResult]

    def spec(self) -> dict:
        """Provider-neutral tool definition."""
        return {"name": self.name, "description": self.description, "input_schema": self.schema}


def fail(code: str) -> ToolResult:
    """A refusal that never distinguishes 'missing' from 'not yours'."""
    return ToolResult({"error": code})


def as_uuid(v: Any) -> uuid.UUID:
    """Parses an id or raises an AppError."""
    try:
        return uuid.UUID(str(v))
    except (ValueError, AttributeError, TypeError):
        raise AppError("A valid id is required", code="INVALID_ID") from None


def resolve(db: Session, user: User, value: Any) -> uuid.UUID | None:
    """Accepts an offer UUID, an OfferTrust ID (OT-...) or a job title. Lookups only search offers the user can see."""
    try:
        return uuid.UUID(str(value))
    except (ValueError, TypeError):
        pass
    text = str(value or "").strip()
    if len(text) < 2:
        return None
    items, _ = offer_service.list_offers(
        db, user, status=None, verification=None, org_id=None, q=text, sort="-created_at", limit=2, offset=0
    )
    return items[0].id if len(items) == 1 else None  # ambiguous or unknown -> the caller refuses


def own_offer(db: Session, user: User, value: Any) -> Offer | None:
    """The candidate's own offer, or None (same answer for missing and not-yours)."""
    oid = resolve(db, user, value)
    offer = db.get(Offer, oid) if oid else None
    if offer is None or offer.candidate_id != user.id:
        return None
    return offer
