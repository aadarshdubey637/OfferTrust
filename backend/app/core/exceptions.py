"""Application error types; each maps to an HTTP status and a stable error code."""

from __future__ import annotations

from typing import Any


class AppError(Exception):
    """Base class: carries an HTTP status, a stable error code and optional details."""

    status_code = 400
    code = "BAD_REQUEST"

    def __init__(self, message: str = "", *, code: str | None = None, details: Any | None = None):
        super().__init__(message or self.code)
        self.message = message or self.code
        if code:
            self.code = code
        self.details = details


class Unauthorized(AppError):
    """401: missing, invalid or expired credentials."""

    status_code = 401
    code = "UNAUTHORIZED"


class Forbidden(AppError):
    """403: authenticated but not permitted."""

    status_code = 403
    code = "FORBIDDEN"


class NotFound(AppError):
    """404: missing, or hidden from this caller."""

    status_code = 404
    code = "NOT_FOUND"


class Conflict(AppError):
    """409: the request conflicts with the current state."""

    status_code = 409
    code = "CONFLICT"


class ValidationFailed(AppError):
    """422: input failed a business validation rule."""

    status_code = 422
    code = "VALIDATION_FAILED"


class PayloadTooLarge(AppError):
    """413: the upload exceeds the size limit."""

    status_code = 413
    code = "PAYLOAD_TOO_LARGE"


class RateLimited(AppError):
    """429: too many requests."""

    status_code = 429
    code = "RATE_LIMITED"


class InvalidTransition(Conflict):
    """409: a status change that the state machine does not allow."""

    code = "INVALID_TRANSITION"
