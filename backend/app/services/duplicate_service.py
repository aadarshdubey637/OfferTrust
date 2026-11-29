"""Exact + similarity duplicate intelligence. Results exposed to normal users are privacy-safe:
status, counts and a generic message only – never other candidates' identities or offer ids."""

from __future__ import annotations

from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import Offer, OfferDocument, OfferFingerprint
from app.utils.text import SIMHASH_ALGORITHM, SIMHASH_VERSION, sha256_hex, simhash64, similarity, template_skeleton

_MASK = 1 << 64


def _to_signed(n: int) -> int:
    return n - _MASK if n >= (1 << 63) else n


def _to_unsigned(n: int) -> int:
    return n + _MASK if n < 0 else n


def create_fingerprint(db: Session, doc: OfferDocument, normalized_text: str) -> OfferFingerprint:
    """Store exact, normalised-text and SimHash fingerprints of a document."""
    existing = db.execute(select(OfferFingerprint).where(OfferFingerprint.document_id == doc.id)).scalar_one_or_none()
    if existing:
        return existing
    fp = OfferFingerprint(
        offer_id=doc.offer_id,
        document_id=doc.id,
        exact_sha256=doc.document_hash,
        normalized_text_sha256=sha256_hex(normalized_text) if normalized_text else None,
        simhash=_to_signed(simhash64(normalized_text)) if normalized_text else None,
        skeleton_sha256=sha256_hex(template_skeleton(normalized_text)) if normalized_text else None,
        skeleton_simhash=_to_signed(simhash64(template_skeleton(normalized_text))) if normalized_text else None,
        algorithm=SIMHASH_ALGORITHM,
        algorithm_version=SIMHASH_VERSION,
        token_count=len(normalized_text.split()),
    )
    db.add(fp)
    db.flush()
    return fp


_RANK = {"NONE": 0, "SIMILAR_TEMPLATE": 1, "LIKELY_SAME_OFFER": 2, "EXACT_MATCH": 3}


def _similarity_kind(m: OfferFingerprint, fp: OfferFingerprint, s) -> tuple[str | None, float]:
    """Compare two fingerprints; returns (match kind or None, similarity)."""
    if fp.exact_sha256 == m.exact_sha256:
        return "EXACT_MATCH", 1.0
    if m.normalized_text_sha256 and fp.normalized_text_sha256 == m.normalized_text_sha256:
        return "LIKELY_SAME_OFFER", 1.0
    if m.simhash is None or fp.simhash is None:
        return None, 0.0
    sim = similarity(_to_unsigned(m.simhash), _to_unsigned(fp.simhash))
    if sim >= s.similarity_likely_same:
        return "LIKELY_SAME_OFFER", sim
    # same wording with different names/numbers => shared template, not the same offer
    tsim = (
        similarity(_to_unsigned(m.skeleton_simhash), _to_unsigned(fp.skeleton_simhash))
        if m.skeleton_simhash is not None and fp.skeleton_simhash is not None
        else 0.0
    )
    if tsim >= s.similarity_similar_template or (m.skeleton_sha256 and fp.skeleton_sha256 == m.skeleton_sha256):
        return "SIMILAR_TEMPLATE", max(sim, tsim)
    return None, sim


def _match_row(other: Offer, kind: str, sim: float) -> dict[str, Any]:
    return {
        "offer_id": other.id,
        "organization_id": other.organization_id,
        "candidate_id": other.candidate_id,
        "kind": kind,
        "similarity": round(sim, 4),
    }


def _is_common_company_template(offer: Offer, template_hits: list[Offer], s) -> bool:
    """A template shared across several candidates of the SAME organisation is normal HR practice."""
    if not offer.organization_id:
        return False
    same_org = {o.candidate_id for o in template_hits if o.organization_id == offer.organization_id}
    return len(same_org) + 1 >= s.common_template_min_orgs_docs and all(
        o.organization_id == offer.organization_id for o in template_hits
    )


def classify(db: Session, offer: Offer) -> dict[str, Any]:
    """Internal analysis (may include match ids – only returned via `public_signal` or admin_matches)."""
    s = get_settings()
    mine = db.execute(select(OfferFingerprint).where(OfferFingerprint.offer_id == offer.id)).scalars().all()
    matches: list[dict[str, Any]] = []
    result: dict[str, Any] = {
        "status": "NONE",
        "matches": matches,
        "thresholds": {"likely_same": s.similarity_likely_same, "similar_template": s.similarity_similar_template},
    }
    if not mine:
        result["status"] = "NOT_ANALYZED"
        return result
    others = db.execute(
        select(OfferFingerprint, Offer)
        .join(Offer, Offer.id == OfferFingerprint.offer_id)
        .where(OfferFingerprint.offer_id != offer.id)
    ).all()
    best = "NONE"
    template_hits: list[Offer] = []
    for m in mine:
        for fp, other in others:
            kind, sim = _similarity_kind(m, fp, s)
            if kind is None:
                continue
            if other.candidate_id == offer.candidate_id:
                # the candidate's own other documents are not a cross-party signal
                matches.append(_match_row(other, "OWN_RESUBMISSION", sim))
                continue
            if kind == "SIMILAR_TEMPLATE":
                template_hits.append(other)
            matches.append(_match_row(other, kind, sim))
            if _RANK[kind] > _RANK[best]:
                best = kind
    if best == "SIMILAR_TEMPLATE" and _is_common_company_template(offer, template_hits, s):
        best = "COMMON_COMPANY_TEMPLATE"
    result["status"] = best
    return result


_MESSAGES = {
    "NONE": "No matching document fingerprint was found in the verification network.",
    "NOT_ANALYZED": "No document has been analysed for this offer yet.",
    "EXACT_MATCH": "A matching document fingerprint exists in the verification network.",
    "LIKELY_SAME_OFFER": "A document with very similar content exists in the verification network.",
    "SIMILAR_TEMPLATE": "A document with a similar template exists; shared templates are common and not proof of fraud.",
    "COMMON_COMPANY_TEMPLATE": "This document follows a template commonly used by this organization.",
}


def public_signal(result: dict) -> dict:
    """Privacy-safe projection of a duplicate analysis: status and counts only."""
    status = result["status"]
    return {
        "duplicate_status": status,
        "requires_review": status in ("EXACT_MATCH", "LIKELY_SAME_OFFER"),
        "match_count": sum(1 for m in result["matches"] if m["kind"] != "OWN_RESUBMISSION"),
        "privacy_safe_message": _MESSAGES.get(status, ""),
        "thresholds": result["thresholds"],
        "algorithm": f"{SIMHASH_ALGORITHM}/{SIMHASH_VERSION}+sha256",
    }


def admin_matches(db: Session, offer: Offer) -> dict:
    """Cross-record details – callers must be authorised administrators and the access is audited."""
    r = classify(db, offer)
    return {**public_signal(r), "matches": r["matches"]}
