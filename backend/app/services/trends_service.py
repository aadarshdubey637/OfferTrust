"""Recruitment trends: monthly offer volumes and top verified roles. Aggregates only, no personal or pay data."""

from __future__ import annotations

from collections import Counter
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import Offer
from app.models.enums import OfferSource, VerificationStatus
from app.utils.text import normalize_text

TOP_ROLES = 8


def _month_keys(months: int, now: datetime) -> list[str]:
    """Returns the last `months` calendar months as YYYY-MM, oldest first."""
    year, month = now.year, now.month
    keys: list[str] = []
    for _ in range(months):
        keys.append(f"{year:04d}-{month:02d}")
        month -= 1
        if month == 0:
            year, month = year - 1, 12
    return keys[::-1]


def _empty_bucket(key: str) -> dict:
    return {"month": key, "offers_created": 0, "verified": 0, "issuer_issued": 0, "candidate_submitted": 0}


def _add_to_bucket(bucket: dict, offer: Offer) -> None:
    bucket["offers_created"] += 1
    if offer.verification_status == VerificationStatus.VERIFIED:
        bucket["verified"] += 1
    key = "issuer_issued" if offer.source == OfferSource.ISSUER_ISSUED else "candidate_submitted"
    bucket[key] += 1


def _top_roles(offers: list[Offer], min_group: int) -> list[dict]:
    """Most common verified roles; groups smaller than `min_group` are suppressed (k-anonymity)."""
    counts: Counter[str] = Counter(
        normalize_text(o.job_title).title() for o in offers if o.verification_status == VerificationStatus.VERIFIED
    )
    shown = [{"role": r, "verified_offers": n} for r, n in counts.most_common() if n >= min_group]
    return shown[:TOP_ROLES]


def recruitment_trends(db: Session, months: int) -> dict:
    """Aggregate trends for the last `months` months (1..24). Buckets are built in Python for DB portability."""
    now = datetime.now(UTC)
    keys = _month_keys(months, now)
    buckets = {k: _empty_bucket(k) for k in keys}
    offers = list(db.execute(select(Offer)).scalars())
    for o in offers:
        bucket = buckets.get(o.created_at.strftime("%Y-%m"))
        if bucket is not None:
            _add_to_bucket(bucket, o)
    min_group = get_settings().directory_min_group
    return {
        "months": [buckets[k] for k in keys],
        "by_role": _top_roles(offers, min_group),
        "suppressed_groups_below": min_group,
        "generated_at": now.isoformat(),
    }
