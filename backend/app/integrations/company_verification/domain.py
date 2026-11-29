"""Domain-ownership challenge: the org places a TXT record at _offertrust-challenge.<domain>."""

from __future__ import annotations

import logging
from typing import Protocol

log = logging.getLogger(__name__)

CHALLENGE_PREFIX = "_offertrust-challenge"
TXT_PREFIX = "offertrust-verification="


class DomainChecker(Protocol):
    """Looks up DNS TXT records for an organization's domain-ownership challenge."""

    def txt_records(self, domain: str) -> list[str] | None:
        """TXT record values published at the domain."""


class DnsDomainChecker:
    """Real DNS lookups."""

    def txt_records(self, domain: str) -> list[str] | None:
        """Resolve TXT records over DNS; failures yield an empty list."""
        try:
            import dns.resolver

            answers = dns.resolver.resolve(f"{CHALLENGE_PREFIX}.{domain}", "TXT", lifetime=5)
            return ["".join(p.decode() for p in r.strings) for r in answers]
        except Exception as exc:
            log.info("DNS lookup failed for challenge: %s", type(exc).__name__)
            return None


_override: DomainChecker | None = None


def set_domain_checker(c: DomainChecker | None) -> None:
    """Replace the checker (used by tests)."""
    global _override
    _override = c


def get_domain_checker() -> DomainChecker:
    """The configured domain checker."""
    return _override or DnsDomainChecker()
