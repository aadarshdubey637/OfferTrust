"""Offer creation, versioning, lifecycle transitions, amendment and role-aware views."""

from __future__ import annotations

import uuid
from datetime import date
from typing import Any

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.exceptions import Conflict, Forbidden, InvalidTransition, NotFound, ValidationFailed
from app.core.permissions import get_membership, is_admin, org_is_verified, require_member, user_memberships
from app.core.security import canonical_json, sha256_hex
from app.models import (
    Offer,
    OfferCompensation,
    OfferLifecycleEvent,
    OfferVersion,
    Organization,
    Profile,
    User,
)
from app.models.enums import (
    LifecycleEventType,
    OfferSource,
    OfferStatus,
    Role,
    VerificationStatus,
)
from app.repositories.common import paginate, sort_clause
from app.services import audit_service, notification_service
from app.utils.ids import new_offertrust_id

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


# ---------- access ----------
def can_see_compensation(db: Session, user: User, offer: Offer) -> bool:
    """Whether the user may see this offer's compensation (candidate, or issuing-org member with permission)."""
    if offer.candidate_id == user.id:
        return True
    if offer.source == OfferSource.ISSUER_ISSUED and offer.organization_id:
        return get_membership(db, offer.organization_id, user.id) is not None
    return False


def load_offer_for_user(
    db: Session, user: User, offer_id: uuid.UUID, *, org_permission: str | None = None, allow_admin: bool = True
) -> Offer:
    """Returns the offer or 404 (never reveals existence to unauthorised users)."""
    offer = db.get(Offer, offer_id)
    if offer is None:
        raise NotFound("Offer not found")
    if offer.candidate_id == user.id:
        _apply_expiry(db, offer)
        return offer
    if offer.organization_id:
        m = get_membership(db, offer.organization_id, user.id)
        if m is not None:
            if org_permission and org_permission not in (m.permissions or []):
                raise Forbidden(f"Missing organization permission {org_permission}", code="ORG_PERMISSION_MISSING")
            _apply_expiry(db, offer)
            return offer
    if allow_admin and is_admin(user):
        return offer
    raise NotFound("Offer not found")


def _apply_expiry(db: Session, offer: Offer) -> None:
    if (
        offer.expiry_date
        and offer.expiry_date < date.today()
        and offer.current_offer_status in (OfferStatus.OFFERED, OfferStatus.AMENDED)
    ):
        _do_transition(db, offer, OfferStatus.EXPIRED, None, "Offer expiry date passed", system=True)
        db.commit()


def build_view(db: Session, user: User, offer: Offer) -> dict[str, Any]:
    """Role-aware offer view: compensation and private fields are included only where allowed."""
    is_owner = offer.candidate_id == user.id
    view: dict[str, Any] = {
        c.key: getattr(offer, c.key)
        for c in Offer.__table__.columns
        if c.key not in ("record_hash", "review_overrides", "created_by")
    }
    view["viewer_relationship"] = (
        "CANDIDATE"
        if is_owner
        else ("ISSUER_ORG" if offer.organization_id and get_membership(db, offer.organization_id, user.id) else "ADMIN")
    )
    comp = db.get(OfferCompensation, offer.id) if can_see_compensation(db, user, offer) else None
    view["compensation"] = {k: getattr(comp, k) for k in COMP_FIELDS} if comp else None
    if not is_owner:
        prof = db.get(Profile, offer.candidate_id)
        view["candidate_name"] = prof.full_name if prof and view["viewer_relationship"] == "ISSUER_ORG" else None
    if offer.organization_id:
        org = db.get(Organization, offer.organization_id)
        view["organization_name"] = org.display_name if org else None
    return view


# ---------- create / update ----------
def _validate_dates(d: dict) -> None:
    iss, join, exp = d.get("issue_date"), d.get("joining_date"), d.get("expiry_date")
    if iss and join and join < iss:
        raise ValidationFailed("joining_date cannot precede issue_date", code="INVALID_DATES")
    if iss and exp and exp < iss:
        raise ValidationFailed("expiry_date cannot precede issue_date", code="INVALID_DATES")


def _upsert_comp(db: Session, offer: Offer, comp: dict | None) -> None:
    if not comp:
        return
    row = db.get(OfferCompensation, offer.id)
    if row is None:
        row = OfferCompensation(offer_id=offer.id, benefits=[])
        db.add(row)
    for k in COMP_FIELDS:
        if k in comp and comp[k] is not None:
            setattr(row, k, comp[k])
    row.currency = row.currency or offer.currency


def _issuer_target(db: Session, user: User, data: dict, org: Organization | None, candidate_email: str | None) -> User:
    """Validate an HR/company-admin issuing request and return the candidate account the offer is addressed to."""
    org_id = data.get("organization_id")
    if not org_id or not candidate_email or org is None:
        raise ValidationFailed(
            "Issuing an offer requires organization_id and candidate_email", code="ISSUE_FIELDS_REQUIRED"
        )
    require_member(db, org_id, user, "ISSUE_OFFERS")
    if not data.get("job_title"):
        raise ValidationFailed("job_title is required when issuing an offer", code="JOB_TITLE_REQUIRED")
    candidate = db.execute(
        select(User).where(User.email == candidate_email.lower().strip(), User.role == Role.CANDIDATE)
    ).scalar_one_or_none()
    if candidate is None:
        raise ValidationFailed("Candidate must have an OfferTrust account", code="CANDIDATE_NOT_FOUND")
    data["claimed_company_name"] = org.display_name
    return candidate


def _creation_target(
    db: Session, user: User, data: dict, org: Organization | None, candidate_email: str | None
) -> tuple[User, OfferSource]:
    """(candidate the offer belongs to, source) for the creating user's role."""
    if user.role == Role.CANDIDATE:
        data.setdefault("job_title", "Pending extraction")  # replaced when the candidate confirms the extraction
        return user, OfferSource.CANDIDATE_SUBMITTED
    if user.role in (Role.HR, Role.COMPANY_ADMIN):
        return _issuer_target(db, user, data, org, candidate_email), OfferSource.ISSUER_ISSUED
    raise Forbidden("Your role cannot create offers", code="ROLE_FORBIDDEN")


def create_offer(db: Session, user: User, data: dict) -> Offer:
    """Create an offer (candidate-submitted or issuer-issued), version it, audit it and run verification."""
    from app.services import verification_service

    _validate_dates(data)
    comp = data.pop("compensation", None)
    candidate_email = data.pop("candidate_email", None)
    org_id = data.get("organization_id")
    org = None
    if org_id:
        org = db.get(Organization, org_id)
        if org is None:
            raise ValidationFailed("Unknown organization", code="UNKNOWN_ORGANIZATION")
    candidate, source = _creation_target(db, user, data, org, candidate_email)

    offer = Offer(
        offertrust_id=new_offertrust_id(),
        candidate_id=candidate.id,
        source=source,
        created_by=user.id,
        verification_status=VerificationStatus.PENDING,
        **{k: v for k, v in data.items() if k in CORE_FIELDS + ["organization_id"]},
    )
    for _ in range(3):  # extremely unlikely collision retry
        if not db.scalar(select(Offer.id).where(Offer.offertrust_id == offer.offertrust_id)):
            break
        offer.offertrust_id = new_offertrust_id()
    db.add(offer)
    db.flush()
    _upsert_comp(db, offer, comp)
    _write_version(db, offer, user, "created")
    add_lifecycle_event(
        db,
        offer,
        LifecycleEventType.OFFER_CREATED,
        user,
        previous=None,
        new=OfferStatus.OFFERED.value,
        audit_action="OFFER_CREATE",
    )
    if source == OfferSource.ISSUER_ISSUED:
        add_lifecycle_event(
            db,
            offer,
            LifecycleEventType.OFFER_ISSUED,
            user,
            previous=OfferStatus.OFFERED.value,
            new=OfferStatus.OFFERED.value,
            reason="Issued by organization",
            audit_action="OFFER_ISSUE",
        )
        notification_service.notify(
            db,
            candidate.id,
            "OFFER_ISSUED",
            "A new offer was issued to you",
            resource_type="offer",
            resource_id=offer.id,
        )
    verification_service.run_verification(db, offer, actor=user, reason="Offer created")
    db.commit()
    return offer


def update_offer(db: Session, user: User, offer_id: uuid.UUID, data: dict) -> Offer:
    """Edit an offer's core fields (before it is confirmed or amended)."""
    from app.services import verification_service

    offer = load_offer_for_user(db, user, offer_id, allow_admin=False)
    if offer.candidate_id != user.id or offer.source != OfferSource.CANDIDATE_SUBMITTED:
        raise Forbidden(
            "Only the submitting candidate can edit a candidate-submitted offer; issuers use /amend",
            code="EDIT_FORBIDDEN",
        )
    if offer.verification_status in (
        VerificationStatus.VERIFIED,
        VerificationStatus.REJECTED,
        VerificationStatus.DISPUTED,
    ):
        raise Conflict("Verified/rejected/disputed offers must be amended, not edited", code="USE_AMEND")
    comp = data.pop("compensation", None)
    new_org = data.get("organization_id")
    if new_org and not db.get(Organization, new_org):
        raise ValidationFailed("Unknown organization", code="UNKNOWN_ORGANIZATION")
    merged = {k: data.get(k, getattr(offer, k)) for k in ("issue_date", "joining_date", "expiry_date")}
    _validate_dates(merged)
    for k, v in data.items():
        if k in CORE_FIELDS + ["organization_id"]:
            setattr(offer, k, v)
    _upsert_comp(db, offer, comp)
    offer.version += 1
    _write_version(db, offer, user, "candidate edit")
    audit_service.record(
        db, "OFFER_UPDATE", actor=user, resource_type="offer", resource_id=offer.id, metadata={"fields": sorted(data)}
    )
    verification_service.run_verification(db, offer, actor=user, reason="Offer edited")
    db.commit()
    return offer


def list_offers(
    db: Session,
    user: User,
    *,
    status: str | None,
    verification: str | None,
    org_id: uuid.UUID | None,
    q: str | None,
    sort: str | None,
    limit: int,
    offset: int,
):
    """Offers visible to the user with optional filters."""
    query = select(Offer)
    if user.role == Role.CANDIDATE:
        query = query.where(Offer.candidate_id == user.id)
    elif is_admin(user):
        pass
    else:
        org_ids = [m.organization_id for m in user_memberships(db, user.id)]
        if not org_ids:
            return [], 0
        query = query.where(Offer.organization_id.in_(org_ids))
    if status:
        query = query.where(Offer.current_offer_status == OfferStatus(status))
    if verification:
        query = query.where(Offer.verification_status == VerificationStatus(verification))
    if org_id:
        query = query.where(Offer.organization_id == org_id)
    if q:
        query = query.where(or_(Offer.job_title.ilike(f"%{q}%"), Offer.offertrust_id.ilike(f"%{q}%")))
    query = query.order_by(
        sort_clause(Offer, sort, {"created_at", "updated_at", "issue_date", "job_title"}, "-created_at")
    )
    return paginate(db, query, limit, offset)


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


def transition(db: Session, user: User, offer_id: uuid.UUID, action: str, reason: str | None) -> Offer:
    """Move an offer through accept/decline/withdraw/join according to who is acting."""
    from app.services import verification_service

    target = {
        "accept": OfferStatus.ACCEPTED,
        "decline": OfferStatus.DECLINED,
        "withdraw": OfferStatus.WITHDRAWN,
        "joined": OfferStatus.JOINED,
    }[action]
    offer = load_offer_for_user(db, user, offer_id, allow_admin=False)
    is_owner = offer.candidate_id == user.id
    org_member = bool(offer.organization_id and get_membership(db, offer.organization_id, user.id))
    issuer_side = org_member and offer.source == OfferSource.ISSUER_ISSUED
    if action in ("accept", "decline"):
        allowed = is_owner
    elif action == "joined":
        allowed = is_owner or issuer_side
    else:  # withdraw
        allowed = issuer_side or (
            is_owner and (offer.organization_id is None or offer.source == OfferSource.CANDIDATE_SUBMITTED)
        )
    if not allowed:
        raise Forbidden(f"You are not permitted to {action} this offer", code="LIFECYCLE_FORBIDDEN")
    if issuer_side and not is_owner and offer.organization_id:
        require_member(db, offer.organization_id, user, "ISSUE_OFFERS")
    _do_transition(db, offer, target, user, reason)
    verification_service.run_verification(db, offer, actor=user, reason=f"Lifecycle: {target.value}")
    db.commit()
    return offer


def amend_offer(db: Session, user: User, offer_id: uuid.UUID, data: dict, reason: str) -> Offer:
    """Change an offer's terms with a reason; creates a new version and supersedes credentials."""
    from app.services import verification_service

    offer = load_offer_for_user(db, user, offer_id, allow_admin=False)
    is_owner = offer.candidate_id == user.id and offer.source == OfferSource.CANDIDATE_SUBMITTED
    issuer = bool(
        offer.organization_id
        and offer.source == OfferSource.ISSUER_ISSUED
        and get_membership(db, offer.organization_id, user.id)
    )
    if not (is_owner or issuer):
        raise Forbidden("You are not permitted to amend this offer", code="LIFECYCLE_FORBIDDEN")
    if issuer and offer.organization_id:
        require_member(db, offer.organization_id, user, "ISSUE_OFFERS")
    comp = data.pop("compensation", None)
    merged = {k: data.get(k, getattr(offer, k)) for k in ("issue_date", "joining_date", "expiry_date")}
    _validate_dates(merged)
    offer.version += 1  # amendments always create a new version; the lifecycle event carries it
    _do_transition(db, offer, OfferStatus.AMENDED, user, reason)  # raises if terminal (request is rolled back)
    for k, v in data.items():
        if k in CORE_FIELDS:
            setattr(offer, k, v)
    _upsert_comp(db, offer, comp)
    _write_version(db, offer, user, reason)  # new version record; old versions are preserved
    verification_service.run_verification(db, offer, actor=user, reason="Offer amended – re-verification required")
    db.commit()
    return offer


def timeline(db: Session, user: User, offer_id: uuid.UUID) -> list[dict]:
    """Lifecycle and verification events of an offer, oldest first."""
    from app.models import OfferVerificationEvent

    offer = load_offer_for_user(db, user, offer_id)
    items: list[dict] = []
    for e in db.execute(select(OfferLifecycleEvent).where(OfferLifecycleEvent.offer_id == offer.id)).scalars():
        items.append(
            {
                "kind": "LIFECYCLE",
                "event_type": e.event_type.value,
                "previous_state": e.previous_state,
                "new_state": e.new_state,
                "reason": e.reason,
                "actor_id": e.actor_id,
                "version": e.version,
                "audit_id": e.audit_id,
                "created_at": e.created_at,
            }
        )
    for v in db.execute(select(OfferVerificationEvent).where(OfferVerificationEvent.offer_id == offer.id)).scalars():
        items.append(
            {
                "kind": "VERIFICATION",
                "event_type": v.event_type,
                "previous_state": v.previous_status,
                "new_state": v.new_status,
                "reason": v.reason,
                "actor_id": v.actor_id,
                "version": None,
                "audit_id": v.audit_id,
                "created_at": v.created_at,
            }
        )
    return sorted(items, key=lambda i: i["created_at"])


def organization_verified_for(db: Session, offer: Offer) -> bool:
    """True when the offer's issuing organization is currently verified."""
    org = db.get(Organization, offer.organization_id) if offer.organization_id else None
    return bool(org and org_is_verified(org))
