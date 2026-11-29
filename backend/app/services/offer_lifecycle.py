"""Offer lifecycle primitives: allowed transitions, record hashing, version snapshots and lifecycle events."""

from __future__ import annotations

from datetime import date

from sqlalchemy.orm import Session

from app.core.exceptions import InvalidTransition
from app.core.security import canonical_json, sha256_hex
from app.models import (
    Offer,
    OfferCompensation,
    OfferLifecycleEvent,
    OfferVersion,
    User,
)
from app.models.enums import (
    LifecycleEventType,
    OfferStatus,
)
from app.services import audit_service, notification_service

LIFECYCLE_TRANSITIONS: dict[OfferStatus, set[OfferStatus]] = {
    OfferStatus.OFFERED: {
        OfferStatus.ACCEPTED,
        OfferStatus.DECLINED,
        OfferStatus.WITHDRAWN,
        OfferStatus.AMENDED,
        OfferStatus.EXPIRED,
    },
    OfferStatus.AMENDED: {
        OfferStatus.ACCEPTED,
        OfferStatus.DECLINED,
        OfferStatus.WITHDRAWN,
        OfferStatus.AMENDED,
        OfferStatus.EXPIRED,
    },
    OfferStatus.ACCEPTED: {OfferStatus.JOINED, OfferStatus.DECLINED, OfferStatus.WITHDRAWN, OfferStatus.AMENDED},
    OfferStatus.DECLINED: set(),
    OfferStatus.WITHDRAWN: set(),
    OfferStatus.EXPIRED: set(),
    OfferStatus.JOINED: set(),
}
EVENT_FOR = {
    OfferStatus.ACCEPTED: LifecycleEventType.OFFER_ACCEPTED,
    OfferStatus.DECLINED: LifecycleEventType.OFFER_DECLINED,
    OfferStatus.WITHDRAWN: LifecycleEventType.OFFER_WITHDRAWN,
    OfferStatus.AMENDED: LifecycleEventType.OFFER_AMENDED,
    OfferStatus.EXPIRED: LifecycleEventType.OFFER_EXPIRED,
    OfferStatus.JOINED: LifecycleEventType.CANDIDATE_JOINED,
}
CORE_FIELDS = [
    "job_title",
    "department",
    "location",
    "employment_type",
    "currency",
    "offer_reference",
    "issue_date",
    "joining_date",
    "expiry_date",
    "claimed_company_name",
]
COMP_FIELDS = [
    "currency",
    "annual_ctc",
    "fixed_compensation",
    "variable_compensation",
    "bonus",
    "benefits",
    "stock_components",
    "compensation_metadata",
]


# ---------- hashing / versions ----------
def compute_record_hash(offer: Offer) -> str:
    """SHA-256 over the normalised, non-compensation record. Compensation is intentionally excluded."""
    rec = {k: (v.isoformat() if isinstance(v, date) else v) for k, v in ((k, getattr(offer, k)) for k in CORE_FIELDS)}
    rec.update(
        offertrust_id=offer.offertrust_id,
        organization_id=str(offer.organization_id) if offer.organization_id else None,
        candidate_id=str(offer.candidate_id),
        version=offer.version,
    )
    return sha256_hex(canonical_json(rec))


def _snapshot(db: Session, offer: Offer) -> dict:
    snap = {k: (v.isoformat() if isinstance(v, date) else v) for k, v in ((k, getattr(offer, k)) for k in CORE_FIELDS)}
    comp = db.get(OfferCompensation, offer.id)
    if comp:
        snap["compensation"] = {k: getattr(comp, k) for k in COMP_FIELDS}
    return snap


def _write_version(db: Session, offer: Offer, actor: User | None, reason: str | None) -> None:
    offer.record_hash = compute_record_hash(offer)
    db.add(
        OfferVersion(
            offer_id=offer.id,
            version=offer.version,
            snapshot=_snapshot(db, offer),
            record_hash=offer.record_hash,
            reason=reason,
            created_by=actor.id if actor else None,
        )
    )


def add_lifecycle_event(
    db: Session,
    offer: Offer,
    event: LifecycleEventType,
    actor: User | None,
    *,
    previous: str | None,
    new: str,
    reason: str | None = None,
    evidence_ref: str | None = None,
    org_id=None,
    audit_action: str | None = None,
) -> OfferLifecycleEvent:
    """Record a lifecycle event with its audit entry."""
    audit = audit_service.record(
        db,
        audit_action or f"OFFER_{event.value}",
        actor=actor,
        resource_type="offer",
        resource_id=offer.id,
        metadata={"previous": previous, "new": new},
    )
    ev = OfferLifecycleEvent(
        offer_id=offer.id,
        event_type=event,
        actor_id=actor.id if actor else None,
        organization_id=org_id or offer.organization_id,
        previous_state=previous,
        new_state=new,
        reason=reason,
        evidence_ref=evidence_ref,
        version=offer.version,
        audit_id=audit.id,
    )
    db.add(ev)
    return ev


# ---------- lifecycle ----------
def _do_transition(
    db: Session,
    offer: Offer,
    new: OfferStatus,
    actor: User | None,
    reason: str | None,
    *,
    system: bool = False,
    evidence_ref: str | None = None,
) -> None:
    prev = offer.current_offer_status
    if new not in LIFECYCLE_TRANSITIONS[prev]:
        raise InvalidTransition(f"Offer cannot move from {prev.value} to {new.value}")
    offer.current_offer_status = new
    add_lifecycle_event(
        db, offer, EVENT_FOR[new], actor, previous=prev.value, new=new.value, reason=reason, evidence_ref=evidence_ref
    )
    if new in (OfferStatus.WITHDRAWN, OfferStatus.EXPIRED):
        from app.services import credential_service

        credential_service.revoke_for_offer(
            db, offer, "OFFER_" + new.value, actor, reason or f"Offer {new.value.lower()}"
        )
    if new == OfferStatus.AMENDED:
        from app.services import credential_service

        credential_service.supersede_for_offer(db, offer)
    if actor is None or actor.id != offer.candidate_id:
        notification_service.notify(
            db,
            offer.candidate_id,
            f"OFFER_{new.value}",
            f"Offer status changed to {new.value}",
            resource_type="offer",
            resource_id=offer.id,
        )
