"""Consent vault + privacy-preserving claim verification.

Consent is explicit, purpose-bound, offer-specific, grantee-user-specific, expirable and revocable.
Every disclosure path calls `authorize()` which re-reads grant state under a row lock in the same
transaction as the disclosure, so a revocation committed before the read always wins.
"""

from __future__ import annotations

import uuid
from datetime import timedelta
from typing import Any

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core import ratelimit
from app.core.context import request_id_var
from app.core.exceptions import Conflict, Forbidden, NotFound, ValidationFailed
from app.core.permissions import get_membership, is_admin, org_is_verified, user_memberships
from app.models import (
    ConsentAccessLog,
    ConsentGrant,
    Offer,
    OfferCompensation,
    OfferVerificationCheck,
    Organization,
    User,
    VerificationRequest,
)
from app.models.enums import CheckResult, CheckType, ConsentPermission, ConsentStatus, Role
from app.services import audit_service, credential_service, notification_service
from app.utils.time import utcnow

P = ConsentPermission
SUPPORTED_PERMISSIONS = {p for p in P if p != P.VIEW_DOCUMENT}  # no HR document-download surface exists
CONTEXTS = {"recruitment", "background_check", "onboarding", "admission", "compliance"}
MAX_PENDING_PER_ORG_CANDIDATE = 5

# verification-API claims
PUBLIC_CLAIMS = {
    "ISSUER",
    "CREDENTIAL_VALIDITY",
    "OFFER_STATUS",
    "DOCUMENT_INTEGRITY",
    "REVOCATION",
    "COMPENSATION_DISCLOSURE_AUTHORIZED",
}
CONSENT_CLAIMS = {
    "ROLE": P.VIEW_ROLE,
    "DATES": P.VIEW_DATES,
    "LIFECYCLE_STATUS": P.VIEW_OFFER_STATUS,
    "COMPENSATION": P.VIEW_COMPENSATION,
    "CANDIDATE_MATCH": P.VIEW_OFFER_EXISTENCE,
    "COMPANY_DETAILS": P.VIEW_COMPANY,
}
ALL_CLAIMS = PUBLIC_CLAIMS | set(CONSENT_CLAIMS)


def effective_status(g: ConsentGrant) -> ConsentStatus:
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


def _resolve_verifier_org(db: Session, user: User, org_id: uuid.UUID | None, permission: str) -> Organization:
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
        org = db.get(Organization, m.organization_id)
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
    ratelimit.hit_named("consent-request", str(hr.id), "rl_consent_request")
    org = _resolve_verifier_org(db, hr, org_id, "REQUEST_CONSENT")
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
    org = _resolve_verifier_org(db, hr, org_id, "REQUEST_CONSENT")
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
    g = db.get(ConsentGrant, consent_id)
    if g is None or user.id not in (g.candidate_id, g.grantee_user_id):
        raise NotFound("Consent not found")
    return g


def list_for_user(db: Session, user: User, status: str | None, limit: int, offset: int):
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


def _disclose(db: Session, offer: Offer, perm: ConsentPermission) -> dict[str, Any]:
    if perm == P.VIEW_OFFER_EXISTENCE:
        return {"offer_exists": True}
    if perm == P.VIEW_COMPANY:
        org = db.get(Organization, offer.organization_id) if offer.organization_id else None
        return {"company": org.display_name if org else offer.claimed_company_name}
    if perm == P.VIEW_ROLE:
        return {"job_title": offer.job_title, "department": offer.department, "employment_type": offer.employment_type}
    if perm == P.VIEW_OFFER_STATUS:
        return {
            "lifecycle_status": offer.current_offer_status.value,
            "verification_status": offer.verification_status.value,
        }
    if perm == P.VIEW_DATES:
        return {
            k: getattr(offer, k).isoformat() if getattr(offer, k) else None
            for k in ("issue_date", "joining_date", "expiry_date")
        }
    if perm == P.VIEW_COMPENSATION:
        c = db.get(OfferCompensation, offer.id)
        return {
            "compensation": {
                k: getattr(c, k)
                for k in ("currency", "annual_ctc", "fixed_compensation", "variable_compensation", "bonus", "benefits")
            }
            if c
            else None
        }
    return {}


def hr_authorized_claims(db: Session, hr: User, offer_ref: str | None, limit: int, offset: int) -> list[dict]:
    """What this HR user may currently see - evaluated live, logged per offer.
    Candidate-wide grants expand to every offer the candidate holds."""
    offer_ids: list[uuid.UUID] = []
    for g in db.execute(
        select(ConsentGrant).where(ConsentGrant.grantee_user_id == hr.id, ConsentGrant.status == ConsentStatus.ACTIVE)
    ).scalars():
        if effective_status(g) != ConsentStatus.ACTIVE:
            continue
        if g.offer_id:
            offer_ids.append(g.offer_id)
        else:
            offer_ids += list(db.execute(select(Offer.id).where(Offer.candidate_id == g.candidate_id)).scalars())
    offer_ids = list(dict.fromkeys(offer_ids))
    results = []
    for oid in offer_ids:
        offer = db.get(Offer, oid)
        if offer_ref and offer_ref.strip().upper() != offer.offertrust_id:
            continue
        perms = set()
        for g in db.execute(
            select(ConsentGrant).where(
                or_(
                    ConsentGrant.offer_id == oid,
                    (ConsentGrant.offer_id.is_(None)) & (ConsentGrant.candidate_id == offer.candidate_id),
                ),
                ConsentGrant.grantee_user_id == hr.id,
            )
        ).scalars():
            perms |= {ConsentPermission(p) for p in g.permissions}
        auth = authorize(db, hr, offer, perms)
        claims: dict[str, Any] = {}
        granted = []
        for p, g in auth.items():
            if g:
                granted.append(p.value)
                claims.update(_disclose(db, offer, p))
        if granted:
            results.append(
                {"offertrust_id": offer.offertrust_id, "granted_permissions": sorted(granted), "claims": claims}
            )
    db.commit()
    return results[offset : offset + limit]


# ---------- cross-company verification API ----------
def verify_request(
    db: Session, user: User, credential_id: str, requested: list[str], context: str, org_id: uuid.UUID | None
) -> dict:
    ratelimit.hit_named("verify-api", str(user.id), "rl_verify")
    org = _resolve_verifier_org(db, user, org_id, "VERIFY_CREDENTIALS")
    if context not in CONTEXTS:
        raise ValidationFailed(f"verification_context must be one of {sorted(CONTEXTS)}", code="INVALID_CONTEXT")
    claims = sorted({c.upper() for c in requested})
    unknown = [c for c in claims if c not in ALL_CLAIMS]
    if not claims or unknown:
        raise ValidationFailed(
            f"Unknown or empty claims {unknown}; allowed: {sorted(ALL_CLAIMS)}", code="INVALID_CLAIMS"
        )
    cred = credential_service.find_credential(db, credential_id)
    if cred is None:
        db.add(
            VerificationRequest(
                verifier_user_id=user.id,
                verifier_org_id=org.id,
                credential_ref=credential_id[:60],
                context=context,
                requested_claims=claims,
                granted_claims=[],
                denied_claims={},
                outcome="NOT_FOUND",
                request_id=request_id_var.get(),
            )
        )
        audit_service.record(
            db,
            "VERIFICATION_REQUEST",
            actor=user,
            resource_type="credential",
            outcome="NOT_FOUND",
            metadata={"claims": claims, "organization_id": str(org.id)},
        )
        db.commit()
        raise NotFound("Credential not found")
    st = credential_service.evaluate(db, cred)
    offer: Offer = st["offer"]
    needed = {CONSENT_CLAIMS[c] for c in claims if c in CONSENT_CLAIMS}
    auth = authorize(db, user, offer, needed) if needed else {}
    result: dict[str, Any] = {}
    denied: dict[str, str] = {}
    for c in claims:
        if c == "ISSUER":
            result[c] = {"name": st["issuer_name"], "verification_state": st["issuer_state"]}
        elif c == "CREDENTIAL_VALIDITY":
            result[c] = {
                "valid": st["valid"],
                "status": st["credential_status"],
                "signature_valid": st["signature_valid"],
            }
        elif c == "OFFER_STATUS":
            result[c] = {"offer_validity": st["offer_validity"]}
        elif c == "DOCUMENT_INTEGRITY":
            result[c] = {"integrity_state": st["integrity_state"]}
        elif c == "REVOCATION":
            result[c] = {"revoked": st["revoked"], "expired": st["expired"]}
        elif c == "COMPENSATION_DISCLOSURE_AUTHORIZED":
            g = authorize(db, user, offer, {P.VIEW_COMPENSATION})[P.VIEW_COMPENSATION]
            result[c] = {"authorized": g is not None}  # the boolean itself reveals nothing about the amount
        else:
            perm = CONSENT_CLAIMS[c]
            if auth.get(perm) is None:
                denied[c] = "CONSENT_REQUIRED"
                continue
            if c == "CANDIDATE_MATCH":
                chk = (
                    db.execute(
                        select(OfferVerificationCheck).where(
                            OfferVerificationCheck.offer_id == offer.id,
                            OfferVerificationCheck.check_type == CheckType.CANDIDATE_MATCH,
                            OfferVerificationCheck.is_current.is_(True),
                        )
                    )
                    .scalars()
                    .first()
                )
                result[c] = {"candidate_match_confirmed": bool(chk and chk.result == CheckResult.PASS)}
            else:
                result[c] = _disclose(db, offer, perm)
    vr = VerificationRequest(
        verifier_user_id=user.id,
        verifier_org_id=org.id,
        credential_ref=cred.credential_id,
        offer_id=offer.id,
        context=context,
        requested_claims=claims,
        granted_claims=sorted(result),
        denied_claims=denied,
        outcome="PARTIAL" if denied and result else ("DENIED" if denied else "OK"),
        request_id=request_id_var.get(),
    )
    db.add(vr)
    db.flush()
    audit_service.record(
        db,
        "VERIFICATION_REQUEST",
        actor=user,
        resource_type="credential",
        resource_id=cred.id,
        metadata={"claims": claims, "denied": sorted(denied), "organization_id": str(org.id), "context": context},
    )
    db.commit()
    return {
        "request_id": vr.id,
        "credential_id": cred.credential_id,
        "context": context,
        "claims": result,
        "denied_claims": denied,
        "evaluated_at": utcnow(),
    }


def list_verification_requests(db: Session, user: User, limit: int, offset: int):
    from app.repositories.common import paginate

    q = select(VerificationRequest)
    if user.role == Role.CANDIDATE:
        q = q.where(VerificationRequest.offer_id.in_(select(Offer.id).where(Offer.candidate_id == user.id)))
    elif is_admin(user):
        pass
    else:
        q = q.where(VerificationRequest.verifier_user_id == user.id)
    return paginate(db, q.order_by(VerificationRequest.created_at.desc()), limit, offset)


def get_verification_request(db: Session, user: User, request_id: uuid.UUID) -> VerificationRequest:
    vr = db.get(VerificationRequest, request_id)
    if vr is None:
        raise NotFound("Verification request not found")
    owner_candidate = vr.offer_id and (db.get(Offer, vr.offer_id).candidate_id == user.id)
    if vr.verifier_user_id == user.id or owner_candidate or is_admin(user):
        return vr
    raise NotFound("Verification request not found")
