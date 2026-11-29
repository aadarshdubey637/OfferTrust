"""Optional external company-registry lookup.

No registry is integrated by default (`configured` is False) and the system never pretends otherwise.
To enable one, set REGISTRY_API_URL (and REGISTRY_API_KEY). The endpoint is called as
GET <url>?id=<registration identifier> and must return JSON: {"found": bool, "legal_name": str, "status": "ACTIVE"|...}.
"""

from __future__ import annotations

import logging
import time
from typing import Protocol

import httpx

from app.core.config import get_settings

log = logging.getLogger(__name__)
_cache: dict[str, tuple[float, dict | None]] = {}
_TTL = 3600


class RegistryProvider(Protocol):
    """Optional company-registry lookup used as an extra signal."""

    configured: bool

    def lookup(self, registration_id: str) -> dict | None:
        """Registry record for a registration number, or None when the registry is unreachable."""


class NullRegistry:
    """Registry not configured."""

    configured = False

    def lookup(self, registration_id: str) -> dict | None:
        """Always None: no registry configured."""
        return None


class HttpRegistry:
    """Registry reached over HTTP."""

    configured = True

    def __init__(self, url: str, key: str | None):
        self.url, self.key = url, key

    def lookup(self, registration_id: str) -> dict | None:
        """Query the registry; any failure yields None."""
        hit = _cache.get(registration_id)
        if hit and time.monotonic() - hit[0] < _TTL:
            return hit[1]
        try:
            r = httpx.get(
                self.url,
                params={"id": registration_id},
                timeout=6,
                headers={"Authorization": f"Bearer {self.key}"} if self.key else None,
            )
            r.raise_for_status()
            data = r.json()
            rec = data if isinstance(data, dict) and "found" in data else None
        except Exception as exc:
            log.info("registry lookup failed: %s", type(exc).__name__)
            return None
        _cache[registration_id] = (time.monotonic(), rec)
        return rec


_override: RegistryProvider | None = None


def set_registry(p: RegistryProvider | None) -> None:
    """Replace the registry (used by tests)."""
    global _override
    _override = p


def get_registry() -> RegistryProvider:
    """The configured registry provider."""
    if _override is not None:
        return _override
    s = get_settings()
    return HttpRegistry(s.registry_api_url, s.registry_api_key) if s.registry_api_url else NullRegistry()
