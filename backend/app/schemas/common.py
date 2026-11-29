"""Shared Pydantic bases, pagination envelope and the documented error responses."""

from __future__ import annotations

from typing import Any, TypeVar

from fastapi import Query
from pydantic import BaseModel, ConfigDict

T = TypeVar("T")


class ORM(BaseModel):
    """API schema: orm."""

    model_config = ConfigDict(from_attributes=True, use_enum_values=False)


class Page[T](BaseModel):
    """API schema: page."""

    items: list[T]
    total: int
    limit: int
    offset: int


class ErrorBody(BaseModel):
    """API schema: error body."""

    code: str
    message: str
    request_id: str | None = None
    details: dict | list | None = None


class ErrorResponse(BaseModel):
    """API schema: error response."""

    error: ErrorBody


class PageParams:
    """API schema: page params."""

    def __init__(
        self,
        limit: int = Query(20, ge=1, le=100, description="Page size (max 100)"),
        offset: int = Query(0, ge=0, description="Items to skip"),
    ):
        self.limit, self.offset = limit, offset


def page_of(items, total: int, p: PageParams, schema=None) -> dict:
    """Build a page envelope, serialising items with the given schema when provided."""
    return {
        "items": [schema.model_validate(i) for i in items] if schema else list(items),
        "total": total,
        "limit": p.limit,
        "offset": p.offset,
    }


ERROR_RESPONSES: dict[int | str, dict[str, Any]] = {
    401: {"model": ErrorResponse, "description": "Missing, invalid or expired token"},
    403: {"model": ErrorResponse, "description": "Authenticated but not permitted"},
    404: {"model": ErrorResponse, "description": "Not found (also returned for resources you may not see)"},
    409: {"model": ErrorResponse, "description": "State conflict / invalid transition"},
    422: {"model": ErrorResponse, "description": "Validation failed"},
    429: {"model": ErrorResponse, "description": "Rate limited"},
}
