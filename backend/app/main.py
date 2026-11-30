"""FastAPI application factory: middleware, error handlers, routers and health endpoints."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app.api.v1.router import api_router
from app.core.config import get_settings
from app.core.context import request_id_var
from app.core.database import get_engine
from app.core.exceptions import AppError
from app.core.logging import configure_logging
from app.middleware.http import RequestContextMiddleware

log = logging.getLogger("offertrust")

DESCRIPTION = """
**OfferTrust Verification Network** – a neutral verification backend for recruitment offers.

* Authenticate via `POST /api/v1/auth/login`, then click **Authorize** and paste the JWT.
* AI is advisory only. VERIFIED requires a verified issuer, issuer confirmation and integrity evidence.
* Compensation is returned only to the candidate, the issuing organization, or a verifier holding live consent.
* Errors share one shape: `{"error": {"code", "message", "request_id", "details"}}`.
"""


def _err(status: int, code: str, message: str, details=None) -> JSONResponse:
    return JSONResponse(
        status_code=status,
        content={"error": {"code": code, "message": message, "request_id": request_id_var.get(), "details": details}},
    )


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup and shutdown hooks (logging, signing-key and configuration checks)."""
    s = get_settings()
    configure_logging()
    s.validate_for_runtime()
    get_engine()
    log.info("OfferTrust API starting (env=%s, auth=%s)", s.environment, s.auth_provider)
    yield


def create_app() -> FastAPI:
    """Build the FastAPI app with middleware, error handlers, routers and health endpoints."""
    s = get_settings()
    docs = "/docs" if s.docs_enabled else None
    app = FastAPI(
        title="OfferTrust API",
        version="1.0.0",
        description=DESCRIPTION,
        lifespan=lifespan,
        docs_url=docs,
        redoc_url=None,
        openapi_url="/openapi.json" if s.docs_enabled else None,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=s.cors_origins,
        allow_credentials=False,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
        expose_headers=["X-Request-ID"],
    )
    app.add_middleware(RequestContextMiddleware)

    @app.exception_handler(AppError)
    async def app_error(_: Request, exc: AppError):
        """Turn a domain error into the standard JSON error envelope."""
        r = _err(exc.status_code, exc.code, exc.message, exc.details)
        if exc.status_code == 429 and isinstance(exc.details, dict):
            r.headers["Retry-After"] = str(exc.details.get("retry_after_seconds", 60))
        return r

    @app.exception_handler(RequestValidationError)
    async def validation_error(_: Request, exc: RequestValidationError):
        """Return request-validation failures in the standard error envelope (422)."""
        details = [
            {"field": ".".join(str(p) for p in e["loc"] if p != "body"), "message": e["msg"]} for e in exc.errors()
        ]
        return _err(422, "VALIDATION_FAILED", "Request validation failed", details)

    @app.exception_handler(Exception)
    async def unhandled(_: Request, exc: Exception):
        # production logs the class only (messages can contain private data); dev/test include the traceback
        """Log an unexpected error and answer with a generic 500 (no internals leaked)."""
        log.error("unhandled error: %s", type(exc).__name__, exc_info=None if get_settings().is_production else exc)
        return _err(500, "INTERNAL_ERROR", "Internal server error")

    @app.get("/health", tags=["Operations"], summary="Liveness (no dependencies, no secrets)")
    def health():
        """Liveness probe: the process is up."""
        return {"status": "ok"}

    @app.get("/ready", tags=["Operations"], summary="Readiness: database reachable")
    def ready():
        """Readiness probe: the database answers a trivial query."""
        try:
            with get_engine().connect() as c:
                c.execute(text("SELECT 1"))
            return {"status": "ready"}
        except Exception:
            return _err(503, "NOT_READY", "Database unavailable")

    app.include_router(api_router, prefix="/api/v1")
    return app


app = create_app()
