"""In-process sliding-window rate limiter.

Single-process only. For multi-instance deployments swap `_store` for Redis
(REDIS_URL) behind the same `hit()` interface – see ARCHITECTURE.md.
"""

from __future__ import annotations

import threading
import time
from collections import defaultdict, deque

from fastapi import Depends, Request

from app.core.config import get_settings
from app.core.exceptions import RateLimited

_lock = threading.Lock()
_store: dict[str, deque[float]] = defaultdict(deque)


def reset() -> None:
    """Clear all counters (used by tests)."""
    with _lock:
        _store.clear()


def _parse(spec: str) -> tuple[int, int]:
    count, window = spec.split("/")
    return int(count), int(window)


def hit(key: str, limit: int, window: int) -> None:
    """Count a request under a key; raises RateLimited once the limit is exceeded within the window."""
    now = time.monotonic()
    with _lock:
        q = _store[key]
        while q and q[0] <= now - window:
            q.popleft()
        if len(q) >= limit:
            retry = int(window - (now - q[0])) + 1
            raise RateLimited("Too many requests", details={"retry_after_seconds": retry})
        q.append(now)


def client_ip(request: Request) -> str:
    """The caller's address as seen by the server."""
    return request.client.host if request.client else "unknown"


def rate_limit(name: str, setting: str, per: str = "ip"):
    """FastAPI dependency factory. per='ip' or 'user' (user falls back to ip)."""

    def dep(request: Request) -> None:
        """Count this request against the configured window; raise 429 when over the limit."""
        s = get_settings()
        if not s.rate_limit_enabled:
            return
        limit, window = _parse(getattr(s, setting))
        ident = client_ip(request)
        if per == "user":
            ident = getattr(request.state, "user_id", None) or ident
        hit(f"{name}:{ident}", limit, window)

    return Depends(dep)


def hit_named(name: str, ident: str, setting: str) -> None:
    """Apply a named, per-identity limit whose size comes from the given setting."""
    s = get_settings()
    if not s.rate_limit_enabled:
        return
    limit, window = _parse(getattr(s, setting))
    hit(f"{name}:{ident}", limit, window)
