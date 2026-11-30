"""Public Trust Profile and embeddable SVG badge for currently verified employers.

Only organizations whose verification is live (VERIFIED, not lapsed, organization ACTIVE) are visible.
Everything else - unknown, unverified, pending, expired, suspended - is indistinguishable (404), so the
endpoint never reveals whether an unverified organization exists. Counts are k-anonymous buckets computed
with aggregate SQL; no people, compensation, candidate data or fraud signals are ever read here.
"""

from __future__ import annotations

import re
import uuid
from datetime import date, datetime
from typing import Any
from xml.sax.saxutils import escape

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import NotFound
from app.core.permissions import effective_org_verification
from app.models import Offer, Organization, OrganizationVerificationRecord
from app.models.enums import OfferSource, OrganizationStatus, OrgVerificationStatus, VerificationStatus

MAX_DOMAIN_LENGTH = 253
MAX_BADGE_NAME = 40
# RFC 1123 hostname with at least one dot: labels of 1-63 chars, no leading/trailing hyphen, alphabetic TLD.
DOMAIN_RE = re.compile(r"^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$")
NOT_FOUND_MESSAGE = "No verified employer found for this domain"

# (inclusive lower bound, label) from largest to smallest; "1-4" is reported as "fewer than 5".
_BUCKETS: tuple[tuple[int, str], ...] = (
    (100, "100+"),
    (20, "20-99"),
    (5, "5-19"),
    (1, "fewer than 5"),
)


def normalize_domain(raw: str) -> str | None:
    """Lower-case and validate a hostname; return None when it is not a plausible public domain."""
    domain = raw.strip().lower().rstrip(".")
    if len(domain) > MAX_DOMAIN_LENGTH or not DOMAIN_RE.fullmatch(domain):
        return None
    return domain


def bucket(count: int) -> str:
    """Map an exact count to a coarse, k-anonymous bucket label."""
    for floor, label in _BUCKETS:
        if count >= floor:
            return label
    return "0"


def _find_verified(db: Session, raw_domain: str) -> Organization:
    """Return the live-verified organization for a domain, or raise one uniform NotFound."""
    domain = normalize_domain(raw_domain)
    if domain is None:
        raise NotFound(NOT_FOUND_MESSAGE)
    org = db.scalars(
        select(Organization)
        .where(
            func.lower(Organization.official_domain) == domain,
            Organization.verification_status == OrgVerificationStatus.VERIFIED,
            Organization.organization_status == OrganizationStatus.ACTIVE,
        )
        .order_by(Organization.created_at)
        .limit(1)
    ).first()
    if org is None or effective_org_verification(org) != OrgVerificationStatus.VERIFIED:
        raise NotFound(NOT_FOUND_MESSAGE)
    return org


def _verified_since(db: Session, org: Organization) -> date:
    """Date of the most recent VERIFIED decision (falls back to the organization's creation date)."""
    at: datetime | None = db.scalar(
        select(func.max(OrganizationVerificationRecord.created_at)).where(
            OrganizationVerificationRecord.organization_id == org.id,
            OrganizationVerificationRecord.verification_status == OrgVerificationStatus.VERIFIED,
        )
    )
    return (at or org.created_at).date()


def _offer_counts(db: Session, org_id: uuid.UUID) -> tuple[int, int]:
    """(issuer-issued offers, verified offers) for the organization, as one aggregate query."""
    issued = func.count().filter(Offer.source == OfferSource.ISSUER_ISSUED)
    verified = func.count().filter(Offer.verification_status == VerificationStatus.VERIFIED)
    row = db.execute(select(issued, verified).where(Offer.organization_id == org_id)).one()
    return int(row[0] or 0), int(row[1] or 0)


def _urls(domain: str) -> tuple[str, str]:
    """Public profile URL (frontend) and badge URL (backend) for a verified domain."""
    s = get_settings()
    origins = s.cors_origins
    frontend = (origins[0] if origins else s.frontend_origin).rstrip("/")
    backend = s.backend_url.rstrip("/")
    return f"{frontend}/employers/{domain}", f"{backend}/api/v1/public/employers/{domain}/badge.svg"


def public_profile(db: Session, raw_domain: str) -> dict[str, Any]:
    """Public Trust Profile: identity, verification window and bucketed activity. Nothing sensitive."""
    org = _find_verified(db, raw_domain)
    domain = (org.official_domain or "").lower()
    issued, verified = _offer_counts(db, org.id)
    profile_url, badge_url = _urls(domain)
    return {
        "display_name": org.display_name,
        "legal_name": org.legal_name,
        "domain": domain,
        "verified_since": _verified_since(db, org),
        "valid_until": org.verification_expires_at.date() if org.verification_expires_at else None,
        "offers_issued_bucket": bucket(issued),
        "verified_offers_bucket": bucket(verified),
        "profile_url": profile_url,
        "badge_url": badge_url,
    }


def _badge_label(name: str) -> str:
    """Collapse whitespace and cap the display name so the badge stays small."""
    clean = " ".join(name.split())
    return clean if len(clean) <= MAX_BADGE_NAME else clean[: MAX_BADGE_NAME - 1].rstrip() + "…"


def badge_svg(db: Session, raw_domain: str) -> str:
    """Small forest/gold SVG badge for a verified employer; the name is XML-escaped."""
    org = _find_verified(db, raw_domain)
    label = _badge_label(org.display_name)
    name = escape(label, {'"': "&quot;", "'": "&apos;"})
    left = "✓ Verified employer"
    right_len = len(label) + len("OfferTrust · ")
    left_w, right_w = 128, 16 + right_len * 7
    width = left_w + right_w
    title = f"Verified employer on OfferTrust: {name}"
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="28" viewBox="0 0 {width} 28" '
        f'role="img" aria-label="{title}"><title>{title}</title>'
        f'<rect width="{width}" height="28" rx="6" fill="#0f4d3a"/>'
        f'<rect x="{left_w}" width="{right_w}" height="28" rx="6" fill="#e9b949"/>'
        f'<rect x="{left_w}" width="8" height="28" fill="#e9b949"/>'
        '<g font-family="Verdana,DejaVu Sans,sans-serif" font-size="12">'
        f'<text x="10" y="18" fill="#fbf8f1">{left}</text>'
        f'<text x="{left_w + 8}" y="18" fill="#0f4d3a">OfferTrust · {name}</text>'
        "</g></svg>"
    )
