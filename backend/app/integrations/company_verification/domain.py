"""Domain-ownership challenge: the org places a TXT record at _offertrust-challenge.<domain>."""

from __future__ import annotations

import logging
from typing import Protocol

log = logging.getLogger(__name__)

CHALLENGE_PREFIX = "_offertrust-challenge"
TXT_PREFIX = "offertrust-verification="


class DomainChecker(Protocol):
    def txt_records(self, domain: str) -> list[str] | None: ...  # None = lookup unavailable


class DnsDomainChecker:
    def txt_records(self, domain: str) -> list[str] | None:
        try:
            import dns.resolver

            answers = dns.resolver.resolve(f"{CHALLENGE_PREFIX}.{domain}", "TXT", lifetime=5)
            return ["".join(p.decode() for p in r.strings) for r in answers]
        except Exception as exc:
            log.info("DNS lookup failed for challenge: %s", type(exc).__name__)
            return None


_override: DomainChecker | None = None


def set_domain_checker(c: DomainChecker | None) -> None:
    global _override
    _override = c


def get_domain_checker() -> DomainChecker:
    return _override or DnsDomainChecker()
