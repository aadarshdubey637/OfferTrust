"""Consent vault: requests, grants, revocation and the single authorisation choke-point.

Claim verification built on top of it lives in `claim_verification_service`.

Consent is explicit, purpose-bound, offer-specific, grantee-user-specific, expirable and revocable.
Every disclosure path calls `authorize()` which re-reads grant state under a row lock in the same
transaction as the disclosure, so a revocation committed before the read always wins.
"""

from __future__ import annotations

import uuid
from datetime import timedelta

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core import ratelimit
from app.core.context import request_id_var
from app.core.exceptions import Conflict, Forbidden, NotFound, ValidationFailed
from app.core.permissions import get_membership, org_is_verified, user_memberships
from app.models import (
    ConsentAccessLog,
    ConsentGrant,
    Offer,
    Organization,
    User,
)
from app.models.enums import ConsentPermission, ConsentStatus, Role
from app.repositories.common import get_or_404
from app.services import audit_service, credential_service, notification_service
from app.utils.time import utcnow

P = ConsentPermission
SUPPORTED_PERMISSIONS = {p for p in P if p != P.VIEW_DOCUMENT}  # no HR document-download surface exists
MAX_PENDING_PER_ORG_CANDIDATE = 5


def effective_status(g: ConsentGrant) -> ConsentStatus:
    """A grant's status with expiry applied."""
    if g.status == ConsentStatus.ACTIVE and g.expires_at and g.expires_at <= utcnow():
        return ConsentStatus.EXPIRED
    return g.status


def _validate_permissions(perms: list[ConsentPermission]) -> list[str]:
    if not perms:
        raise ValidationFailed("At least one permission is required", code="PERMISSIONS_REQUIRED")
    unsupported = [p for p in perms if p not in SUPPORTED_PERMISSIONS]
    if unsupported:
        raise ValidationFailed(f"{unsupported[0].value} is not yet supported", code="PERMISSION_NOT_SUPPORTED")
    return sorted({p.value for p in perms})


def _find_offer_by_ref(db: Session, ref: str) -> Offer:
    ref = ref.strip().upper()
    if ref.startswith("OTC-"):
        cred = credential_service.find_credential(db, ref)
        offer = db.get(Offer, cred.offer_id) if cred else None
    else:
        offer = db.execute(select(Offer).where(Offer.offertrust_id == ref)).scalar_one_or_none()
    if offer is None:
        raise NotFound("Offer reference not found")
    return offer


def resolve_verifier_org(db: Session, user: User, org_id: uuid.UUID | None, permission: str) -> Organization:
    """The verified organization an HR user acts for, checking role, permission and verification."""
    if user.role not in (Role.HR, Role.COMPANY_ADMIN):
        raise Forbidden("Only HR/company users may do this", code="ROLE_FORBIDDEN")
    mems = [
        m
        for m in user_memberships(db, user.id)
        if permission in (m.permissions or []) and (org_id is None or m.organization_id == org_id)
    ]
    if not mems:
        raise Forbidden(f"You need the {permission} permission in an organization", code="ORG_PERMISSION_MISSING")
    for m in mems:
        org = get_or_404(db, Organization, m.organization_id)
        if org_is_verified(org):
            return org
    raise Forbidden("Your organization must be verified to do this", code="ORG_NOT_VERIFIED")


# ---------- request / grant / respond / revoke ----------
def hr_request(
    db: Session,
    hr: User,
    offer_ref: str,
    permissions: list[ConsentPermission],
    purpose: str,
    expires_in_days: int,
    org_id: uuid.UUID | None,
) -> ConsentGrant:
    """HR asks a candidate for consent on one offer (rate-limited, purpose-bound)."""
    ratelimit.hit_named("consent-request", str(hr.id), "rl_consent_request")
    org = resolve_verifier_org(db, hr, org_id, "REQUEST_CONSENT")
    perms = _validate_permissions(permissions)
    offer = _find_offer_by_ref(db, offer_ref)
    dup = (
        db.scalar(
            select(func.count())
            .select_from(ConsentGrant)
            .where(
                ConsentGrant.offer_id == offer.id,
                ConsentGrant.grantee_user_id == hr.id,
                ConsentGrant.status.in_([ConsentStatus.REQUESTED, ConsentStatus.ACTIVE]),
            )
        )
        or 0
    )
    if dup:
        raise Conflict("A pending or active consent already exists for this offer", code="CONSENT_EXISTS")
    pending = (
        db.scalar(
            select(func.count())
            .select_from(ConsentGrant)
            .where(
                ConsentGrant.candidate_id == offer.candidate_id,
                ConsentGrant.grantee_org_id == org.id,
                ConsentGrant.status == ConsentStatus.REQUESTED,
            )
        )
        or 0
    )
    if pending >= MAX_PENDING_PER_ORG_CANDIDATE:
        raise Conflict("Too many pending requests to this candidate", code="TOO_MANY_PENDING")
    g = ConsentGrant(
        offer_id=offer.id,
        candidate_id=offer.candidate_id,
        grantee_org_id=org.id,
        grantee_user_id=hr.id,
        permissions=perms,
        purpose=purpose,
        status=ConsentStatus.REQUESTED,
        initiated_by="HR",
        expires_at=utcnow() + timedelta(days=expires_in_days),
    )  # expiry applies once active
    db.add(g)
    db.flush()
    audit_service.record(
        db,
        "CONSENT_REQUEST",
        actor=hr,
        resource_type="consent",
        resource_id=g.id,
        metadata={"permissions": perms, "organization_id": str(org.id)},
    )
    notification_service.notify(
        db,
        offer.candidate_id,
        "CONSENT_REQUESTED",
        f"{org.display_name} requested access to your offer information",
        resource_type="consent",
        resource_id=g.id,
    )
    db.commit()
    return g


def hr_request_candidate_scope(
    db: Session,
    hr: User,
    candidate_email: str,
    permissions: list[ConsentPermission],
    purpose: str,
    expires_in_days: int,
    org_id: uuid.UUID | None,
) -> dict:
    """Ask a candidate for consent over ALL their offers (e.g. do you hold another offer?).
    The response is identical whether or not the candidate exists, so it cannot enumerate accounts."""
    ratelimit.hit_named("consent-request", str(hr.id), "rl_consent_request")
    org = resolve_verifier_org(db, hr, org_id, "REQUEST_CONSENT")
    perms = _validate_permissions(permissions)
    cand = db.execute(
        select(User).where(User.email == candidate_email.lower().strip(), User.role == Role.CANDIDATE)
    ).scalar_one_or_none()
    if cand is not None:
        exists = (
            db.scalar(
                select(func.count())
                .select_from(ConsentGrant)
                .where(
                    ConsentGrant.candidate_id == cand.id,
                    ConsentGrant.grantee_user_id == hr.id,
                    ConsentGrant.offer_id.is_(None),
                    ConsentGrant.status.in_([ConsentStatus.REQUESTED, ConsentStatus.ACTIVE]),
                )
            )
            or 0
        )
        pending = (
            db.scalar(
                select(func.count())
                .select_from(ConsentGrant)
                .where(
                    ConsentGrant.candidate_id == cand.id,
                    ConsentGrant.grantee_org_id == org.id,
                    ConsentGrant.status == ConsentStatus.REQUESTED,
                )
            )
            or 0
        )
        if not exists and pending < MAX_PENDING_PER_ORG_CANDIDATE:
            g = ConsentGrant(
                offer_id=None,
                scope="ALL_OFFERS",
                candidate_id=cand.id,
                grantee_org_id=org.id,
                grantee_user_id=hr.id,
                permissions=perms,
                purpose=purpose,
                status=ConsentStatus.REQUESTED,
                initiated_by="HR",
                expires_at=utcnow() + timedelta(days=expires_in_days),
            )
            db.add(g)
            db.flush()
            audit_service.record(
                db,
                "CONSENT_REQUEST",
                actor=hr,
                resource_type="consent",
                resource_id=g.id,
                metadata={"permissions": perms, "organization_id": str(org.id), "scope": "ALL_OFFERS"},
            )
            notification_service.notify(
                db,
                cand.id,
                "CONSENT_REQUESTED",
                f"{org.display_name} asked to see which offers you hold",
                resource_type="consent",
                resource_id=g.id,
            )
    db.commit()
    return {
        "status": "REQUEST_RECORDED",
        "note": "If the candidate is registered they will be asked; track it under /hr/consent-requests.",
    }


def candidate_grant(
    db: Session,
    candidate: User,
    offer_id: uuid.UUID | None,
    org_id: uuid.UUID,
    grantee_email: str,
    permissions: list[ConsentPermission],
    purpose: str,
    expires_in_days: int,
) -> ConsentGrant:
    """The candidate proactively grants an organization access to an offer or all their offers."""
    offer = None
    if offer_id is not None:
        offer = db.get(Offer, offer_id)
        if offer is None or offer.candidate_id != candidate.id:
            raise NotFound("Offer not found")
    org = db.get(Organization, org_id)
    grantee = db.execute(select(User).where(User.email == grantee_email.lower().strip())).scalar_one_or_none()
    if org is None or grantee is None or not get_membership(db, org.id, grantee.id):
        raise ValidationFailed("Grantee must be an active member of that organization", code="INVALID_GRANTEE")
    perms = _validate_permissions(permissions)
    g = ConsentGrant(
        offer_id=offer.id if offer else None,
        scope="OFFER" if offer else "ALL_OFFERS",
        candidate_id=candidate.id,
        grantee_org_id=org.id,
        grantee_user_id=grantee.id,
        permissions=perms,
        purpose=purpose,
        status=ConsentStatus.ACTIVE,
        initiated_by="CANDIDATE",
        decided_at=utcnow(),
        expires_at=utcnow() + timedelta(days=expires_in_days),
    )
    db.add(g)
    db.flush()
    audit_service.record(
        db,
        "CONSENT_GRANT",
        actor=candidate,
        resource_type="consent",
        resource_id=g.id,
        metadata={"permissions": perms, "organization_id": str(org.id), "proactive": True},
    )
    notification_service.notify(
        db,
        grantee.id,
        "CONSENT_GRANTED",
        "A candidate shared offer information with you",
        resource_type="consent",
        resource_id=g.id,
    )
    db.commit()
    return g


def _locked(db: Session, consent_id: uuid.UUID) -> ConsentGrant | None:
    return db.execute(select(ConsentGrant).where(ConsentGrant.id == consent_id).with_for_update()).scalar_one_or_none()


def respond(
    db: Session,
    candidate: User,
    consent_id: uuid.UUID,
    approve: bool,
    permissions: list[ConsentPermission] | None,
    expires_in_days: int | None,
) -> ConsentGrant:
    """The candidate approves (optionally narrowing permissions) or rejects a request."""
    g = _locked(db, consent_id)
    if g is None or g.candidate_id != candidate.id:
        raise NotFound("Consent not found")
    if g.status != ConsentStatus.REQUESTED:
        raise Conflict(f"Consent is {effective_status(g).value}", code="NOT_PENDING")
    now = utcnow()
    if approve:
        if permissions:
            narrowed = set(_validate_permissions(permissions))
            if not narrowed <= set(g.permissions):
                raise ValidationFailed("You can only narrow, not widen, the requested permissions", code="CANNOT_WIDEN")
            g.permissions = sorted(narrowed)
        g.status = ConsentStatus.ACTIVE
        requested_span = (g.expires_at - g.requested_at) if g.expires_at else timedelta(days=30)
        g.expires_at = now + (timedelta(days=expires_in_days) if expires_in_days else requested_span)
    else:
        g.status = ConsentStatus.REJECTED
    g.decided_at = now
    audit_service.record(
        db,
        "CONSENT_GRANT" if approve else "CONSENT_REJECT",
        actor=candidate,
        resource_type="consent",
        resource_id=g.id,
        metadata={"permissions": g.permissions},
    )
    notification_service.notify(
        db,
        g.grantee_user_id,
        "CONSENT_" + ("GRANTED" if approve else "REJECTED"),
        "Your consent request was " + ("approved" if approve else "declined"),
        resource_type="consent",
        resource_id=g.id,
    )
    db.commit()
    return g


def revoke(db: Session, candidate: User, consent_id: uuid.UUID, reason: str | None) -> ConsentGrant:
    """Revoke a grant; takes effect immediately for every later read."""
    g = _locked(db, consent_id)
    if g is None or g.candidate_id != candidate.id:
        raise NotFound("Consent not found")
    if g.status in (ConsentStatus.REVOKED, ConsentStatus.REJECTED):
        raise Conflict(f"Consent is already {g.status.value}", code="ALREADY_CLOSED")
    g.status, g.revoked_at, g.revoked_reason = ConsentStatus.REVOKED, utcnow(), reason
    audit_service.record(db, "CONSENT_REVOKE", actor=candidate, resource_type="consent", resource_id=g.id)
    notification_service.notify(
        db,
        g.grantee_user_id,
        "CONSENT_REVOKED",
        "A candidate revoked your access",
        resource_type="consent",
        resource_id=g.id,
    )
    db.commit()
    return g


def get_for_user(db: Session, user: User, consent_id: uuid.UUID) -> ConsentGrant:
    """One grant, visible only to its candidate, grantee or admins."""
    g = db.get(ConsentGrant, consent_id)
    if g is None or user.id not in (g.candidate_id, g.grantee_user_id):
        raise NotFound("Consent not found")
    return g


def list_for_user(db: Session, user: User, status: str | None, limit: int, offset: int):
    """Grants relevant to the user (candidate's own, or the HR user's requests)."""
    from app.repositories.common import paginate

    q = select(ConsentGrant)
    q = (
        q.where(ConsentGrant.candidate_id == user.id)
        if user.role == Role.CANDIDATE
        else q.where(ConsentGrant.grantee_user_id == user.id)
    )
    if status:
        q = q.where(ConsentGrant.status == ConsentStatus(status))
    return paginate(db, q.order_by(ConsentGrant.requested_at.desc()), limit, offset)


def access_history(db: Session, candidate: User, consent_id: uuid.UUID):
    """Every time a grant was used, newest first (candidate only)."""
    g = db.get(ConsentGrant, consent_id)
    if g is None or g.candidate_id != candidate.id:
        raise NotFound("Consent not found")
    return list(
        db.execute(
            select(ConsentAccessLog)
            .where(ConsentAccessLog.consent_id == g.id)
            .order_by(ConsentAccessLog.created_at.desc())
        ).scalars()
    )


# ---------- the single authorization choke-point ----------
def authorize(
    db: Session, accessor: User, offer: Offer, needed: set[ConsentPermission]
) -> dict[ConsentPermission, ConsentGrant | None]:
    """Locks grant rows, evaluates them, logs the access. Caller commits (same transaction as the disclosure)."""
    grants = (
        db.execute(
            select(ConsentGrant)
            .where(
                or_(
                    ConsentGrant.offer_id == offer.id,
                    (ConsentGrant.offer_id.is_(None)) & (ConsentGrant.candidate_id == offer.candidate_id),
                ),
                ConsentGrant.grantee_user_id == accessor.id,
                ConsentGrant.status == ConsentStatus.ACTIVE,
            )
            .with_for_update()
        )
        .scalars()
        .all()
    )
    live = [
        g
        for g in grants
        if effective_status(g) == ConsentStatus.ACTIVE and get_membership(db, g.grantee_org_id, accessor.id) is not None
    ]
    out: dict[ConsentPermission, ConsentGrant | None] = {}
    for p in needed:
        out[p] = next((g for g in live if p.value in g.permissions), None)
    allowed = [p for p, g in out.items() if g]
    outcome = "ALLOWED" if len(allowed) == len(needed) else ("PARTIAL" if allowed else "DENIED")
    used_grants = {g.id: g for g in out.values() if g}
    if used_grants:
        for g in used_grants.values():
            db.add(
                ConsentAccessLog(
                    consent_id=g.id,
                    accessor_user_id=accessor.id,
                    organization_id=g.grantee_org_id,
                    offer_id=offer.id,
                    permissions_used=sorted(p.value for p, gg in out.items() if gg is g),
                    outcome=outcome,
                    request_id=request_id_var.get(),
                )
            )
    else:
        db.add(
            ConsentAccessLog(
                consent_id=None,
                accessor_user_id=accessor.id,
                offer_id=offer.id,
                permissions_used=sorted(p.value for p in needed),
                outcome="DENIED",
                reason="NO_ACTIVE_CONSENT",
                request_id=request_id_var.get(),
            )
        )
    return out
