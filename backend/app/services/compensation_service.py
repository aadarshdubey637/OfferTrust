"""Compensation comparison (own offers) and k-anonymous market benchmarks."""

from __future__ import annotations

import statistics
import uuid
from collections import Counter, defaultdict
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import NotFound, ValidationFailed
from app.core.permissions import org_is_verified
from app.models import Offer, OfferCompensation, Organization, User
from app.models.enums import OfferStatus, VerificationStatus
from app.utils.text import normalize_text

K_ANONYMITY_MIN = 5


def _comparison_item(o: Offer, c: OfferCompensation) -> dict[str, Any]:
    total = c.annual_ctc
    var_share = round((c.variable_compensation or 0) / total, 4) if total and c.variable_compensation else None
    return {
        "offer_id": o.id,
        "offertrust_id": o.offertrust_id,
        "job_title": o.job_title,
        "currency": c.currency or o.currency,
        "annual_ctc": total,
        "fixed_compensation": c.fixed_compensation,
        "variable_compensation": c.variable_compensation,
        "bonus": c.bonus,
        "variable_share_of_ctc": var_share,
        "verification_status": o.verification_status.value,
    }


def _rank_within_currency(items: list[dict[str, Any]]) -> dict[str | None, list[dict[str, Any]]]:
    """Adds rank and delta fields per currency group (no FX conversion is performed)."""
    by_cur: dict[str | None, list[dict[str, Any]]] = {}
    for i in items:
        by_cur.setdefault(i["currency"], []).append(i)
    for group in by_cur.values():
        ranked = sorted([g for g in group if g["annual_ctc"]], key=lambda g: g["annual_ctc"], reverse=True)
        top = ranked[0]["annual_ctc"] if ranked else None
        for pos, g in enumerate(ranked, 1):
            g["rank_in_currency"] = pos
            g["delta_vs_highest"] = round(g["annual_ctc"] - top, 2)
            g["pct_of_highest"] = round(g["annual_ctc"] / top, 4) if top else None
    return by_cur


def compare_my_offers(db: Session, user: User, offer_ids: list[uuid.UUID] | None) -> dict:
    """Compares the candidate's OWN offers; ranking happens only within one currency."""
    q = (
        select(Offer, OfferCompensation)
        .join(OfferCompensation, OfferCompensation.offer_id == Offer.id)
        .where(Offer.candidate_id == user.id)
    )
    if offer_ids:
        q = q.where(Offer.id.in_(offer_ids))
        found = {o.id for o, _ in db.execute(q).all()}
        if set(offer_ids) - found:
            raise NotFound("One or more offers not found or have no compensation data")
    items = [_comparison_item(o, c) for o, c in db.execute(q.order_by(Offer.created_at)).all()]
    by_cur = _rank_within_currency(items)
    return {
        "offers": items,
        "currencies": sorted(c for c in by_cur if c),
        "note": "Offers are ranked only within the same currency; no exchange-rate conversion is applied.",
    }


def benchmarks(db: Session, job_title: str, currency: str, location: str | None) -> dict:
    """Aggregate over VERIFIED offers only; suppressed below k=5 so individuals cannot be inferred."""
    if len(job_title.strip()) < 3:
        raise ValidationFailed("job_title too short")
    needle = normalize_text(job_title)
    rows = db.execute(
        select(Offer, OfferCompensation)
        .join(OfferCompensation, OfferCompensation.offer_id == Offer.id)
        .where(Offer.verification_status == VerificationStatus.VERIFIED)
    ).all()
    vals = []
    for o, c in rows:
        if (c.currency or o.currency) != currency.upper() or not c.annual_ctc:
            continue
        if needle not in normalize_text(o.job_title):
            continue
        if location and normalize_text(location) not in normalize_text(o.location or ""):
            continue
        vals.append(c.annual_ctc)
    if len(vals) < K_ANONYMITY_MIN:
        return {
            "job_title": job_title,
            "currency": currency.upper(),
            "sample_size": None,
            "suppressed": True,
            "reason": f"Fewer than {K_ANONYMITY_MIN} verified offers match; statistics are withheld to protect privacy.",
        }
    q = statistics.quantiles(vals, n=4, method="inclusive")
    return {
        "job_title": job_title,
        "currency": currency.upper(),
        "suppressed": False,
        "sample_size": len(vals),
        "p25": round(q[0], 2),
        "median": round(statistics.median(vals), 2),
        "p75": round(q[2], 2),
        "basis": "annual CTC of VERIFIED offers only",
    }


MIN_GROUP = 2  # groups smaller than this are suppressed so a single offer cannot be singled out


def transparency_overview(db: Session) -> dict:
    """Public-safe aggregates: verified offers by company and role, plus status counts. No CTC, no people."""
    rows = db.execute(
        select(Offer, Organization).join(Organization, Organization.id == Offer.organization_id, isouter=True)
    ).all()
    by_status = Counter(o.verification_status.value for o, _ in rows)
    lifecycle = Counter(o.current_offer_status.value for o, _ in rows)
    groups: Counter = Counter()
    for o, org in rows:
        if o.verification_status == VerificationStatus.VERIFIED and org is not None:
            groups[(org.display_name, normalize_text(o.job_title).title())] += 1
    verified = [
        {"company": c, "role": r, "verified_offers": n} for (c, r), n in sorted(groups.items()) if n >= MIN_GROUP
    ]
    return {
        "offers_by_verification_status": dict(by_status),
        "offers_by_lifecycle_status": dict(lifecycle),
        "verified_offers_by_company_and_role": verified,
        "suppressed_groups_below": MIN_GROUP,
    }


def _compensation_range(items: list[tuple], min_samples: int) -> dict | None:
    """25th/median/75th percentile of the largest same-currency sample, only when it is big enough."""
    by_cur: dict[str, list[float]] = defaultdict(list)
    for o, _, c in items:
        if c and c.annual_ctc:
            by_cur[c.currency or o.currency or "INR"].append(c.annual_ctc)
    if not by_cur:
        return None
    cur, vals = max(by_cur.items(), key=lambda kv: len(kv[1]))
    if len(vals) < min_samples:
        return None
    qs = statistics.quantiles(vals, n=4, method="inclusive")
    return {
        "currency": cur,
        "p25": round(qs[0], 2),
        "median": round(statistics.median(vals), 2),
        "p75": round(qs[2], 2),
        "sample_size": len(vals),
    }


def _directory_entry(items: list[tuple], min_samples: int) -> dict[str, Any]:
    org = items[0][1]
    return {
        "organization_id": org.id,
        "company": org.display_name,
        "domain": org.official_domain,
        "role": Counter(o.job_title for o, _, _ in items).most_common(1)[0][0],
        "locations": [loc for loc, _ in Counter(o.location for o, _, _ in items if o.location).most_common(3)],
        "employment_types": sorted({o.employment_type for o, _, _ in items if o.employment_type}),
        "verified_offers": len(items),
        "latest_verified": max(o.updated_at for o, _, _ in items).strftime("%Y-%m"),
        "compensation": _compensation_range(items, min_samples),
    }


def _matches(entry: dict[str, Any], needle: str) -> bool:
    return not needle or needle in normalize_text(entry["role"]) or needle in normalize_text(entry["company"])


def _verified_groups(db: Session) -> dict[tuple, list[tuple]]:
    """Valid VERIFIED offers of verified organizations, grouped by (organization, normalized role)."""
    live = [OfferStatus.OFFERED, OfferStatus.ACCEPTED, OfferStatus.AMENDED, OfferStatus.JOINED]
    rows = db.execute(
        select(Offer, Organization, OfferCompensation)
        .join(Organization, Organization.id == Offer.organization_id)
        .join(OfferCompensation, OfferCompensation.offer_id == Offer.id, isouter=True)
        .where(Offer.verification_status == VerificationStatus.VERIFIED, Offer.current_offer_status.in_(live))
    ).all()
    groups: dict[tuple, list[tuple]] = defaultdict(list)
    for offer, org, comp in rows:
        if org_is_verified(org):
            groups[(org.id, normalize_text(offer.job_title))].append((offer, org, comp))
    return groups


def verified_directory(db: Session, q: str | None, limit: int, offset: int) -> dict:
    """Browsable directory of VERIFIED, currently valid offers grouped by company and role.

    Privacy: no candidate data of any kind; groups smaller than `directory_min_group` are hidden; a compensation
    range (25th / median / 75th percentile) appears only when enough same-currency samples exist (k-anonymity).
    """
    s = get_settings()
    needle = normalize_text(q) if q else ""
    entries = [
        e
        for e in (
            _directory_entry(items, s.directory_comp_min_samples)
            for items in _verified_groups(db).values()
            if len(items) >= s.directory_min_group
        )
        if _matches(e, needle)
    ]
    entries.sort(key=lambda e: (e["company"].lower(), e["role"].lower()))
    return {
        "items": entries[offset : offset + limit],
        "total": len(entries),
        "limit": limit,
        "offset": offset,
        "privacy_note": f"Groups with fewer than {s.directory_min_group} verified offers are hidden; compensation ranges need at least "
        f"{s.directory_comp_min_samples} offers. No candidate information is shown.",
    }
