"""Shared data-access helpers (pagination, lookup-or-404)."""

from __future__ import annotations

import uuid
from typing import TypeVar

from sqlalchemy import Select, func, select
from sqlalchemy.orm import Session

from app.core.exceptions import NotFound

T = TypeVar("T")


def get_or_404[T](db: Session, model: type[T], pk: uuid.UUID | None, what: str | None = None) -> T:
    """Load a row by primary key or raise NotFound (also when the key itself is missing)."""
    obj = db.get(model, pk) if pk is not None else None
    if obj is None:
        raise NotFound(f"{what or model.__name__} not found")
    return obj


def paginate(db: Session, query: Select, limit: int, offset: int):
    """(items, total) for a query with limit and offset applied."""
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
