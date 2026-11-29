"""Request-ID, client-IP context, security headers, body-size guard."""

from __future__ import annotations

import re
import uuid

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request
from starlette.responses import JSONResponse

from app.core.config import get_settings
from app.core.context import client_ip_var, request_id_var

_RID = re.compile(r"^[A-Za-z0-9\-_.]{8,64}$")

SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Cross-Origin-Resource-Policy": "same-site",
    "Permissions-Policy": "geolocation=(), camera=(), microphone=()",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
}
_DOCS_PATHS = ("/docs", "/redoc", "/openapi.json")


class RequestContextMiddleware(BaseHTTPMiddleware):
    """Assigns a request id, records the client address and adds security headers."""

    async def dispatch(self, request: Request, call_next):
        """Run the request inside the request context and decorate the response."""
        incoming = request.headers.get("x-request-id", "")
        rid = incoming if _RID.match(incoming) else uuid.uuid4().hex
        request_id_var.set(rid)
        client_ip_var.set(request.client.host if request.client else "-")
        s = get_settings()
        cl = request.headers.get("content-length")
        if cl and cl.isdigit() and int(cl) > s.max_upload_bytes + 256 * 1024:
            resp = JSONResponse(
                {"error": {"code": "PAYLOAD_TOO_LARGE", "message": "Request body too large", "request_id": rid}},
                status_code=413,
            )
        else:
            resp = await call_next(request)
        for k, v in SECURITY_HEADERS.items():
            if k == "Content-Security-Policy" and request.url.path.startswith(_DOCS_PATHS):
                continue  # Swagger UI needs to load its assets
            resp.headers.setdefault(k, v)
        if s.is_production:
            resp.headers.setdefault("Strict-Transport-Security", "max-age=63072000; includeSubDomains")
        resp.headers["X-Request-ID"] = rid
        return resp
