"""Shared data-access helpers (pagination, lookup-or-404)."""

from __future__ import annotations

import uuid
from typing import TypeVar

from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session

from app.core.exceptions import NotFound

T = TypeVar("T")


def get_or_404[T](db: Session, model: type[T], pk: uuid.UUID, what: str | None = None) -> T:
    obj = db.get(model, pk)
    if obj is None:
        raise NotFound(f"{what or model.__name__} not found")
    return obj


def paginate(db: Session, query: Select, limit: int, offset: int):
    total = db.scalar(select(func.count()).select_from(query.order_by(None).subquery())) or 0
    items = db.execute(query.limit(limit).offset(offset)).scalars().all()
    return items, total


def sort_clause(model, sort: str | None, allowed: set[str], default: str):
    """sort='-created_at' => DESC. Only whitelisted columns."""
    field = (sort or default).lstrip("-")
    desc = (sort or default).startswith("-")
    if field not in allowed:
        field, desc = default.lstrip("-"), default.startswith("-")
    col = getattr(model, field)
    return col.desc() if desc else col.asc()
