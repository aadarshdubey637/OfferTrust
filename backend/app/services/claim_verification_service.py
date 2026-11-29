"""Cross-company claim verification API and what an HR user may currently see.

HR verifiers ask about a credential's *claims*, never the document. Public claims need no consent; everything
about the candidate's offer is released only through `consent_service.authorize`, which re-checks live grants.
"""

from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core import ratelimit
from app.core.context import request_id_var
from app.core.exceptions import NotFound, ValidationFailed
from app.core.permissions import is_admin
from app.models import (
    ConsentGrant,
    Offer,
    OfferCompensation,
    OfferVerificationCheck,
    Organization,
    User,
    VerificationRequest,
)
from app.models.enums import CheckResult, CheckType, ConsentPermission, ConsentStatus, Role
from app.repositories.common import get_or_404, paginate
from app.services import audit_service, credential_service
from app.services.consent_service import P, authorize, effective_status, resolve_verifier_org
from app.utils.time import utcnow

CONTEXTS = {"recruitment", "background_check", "onboarding", "admission", "compliance"}

# claims answerable without consent (issuer-side facts)
PUBLIC_CLAIMS = {
    "ISSUER",
    "CREDENTIAL_VALIDITY",
    "OFFER_STATUS",
    "DOCUMENT_INTEGRITY",
    "REVOCATION",
    "COMPENSATION_DISCLOSURE_AUTHORIZED",
}
# claims that need the candidate's consent, mapped to the permission that unlocks each
CONSENT_CLAIMS = {
    "ROLE": P.VIEW_ROLE,
    "DATES": P.VIEW_DATES,
    "LIFECYCLE_STATUS": P.VIEW_OFFER_STATUS,
    "COMPENSATION": P.VIEW_COMPENSATION,
    "CANDIDATE_MATCH": P.VIEW_OFFER_EXISTENCE,
    "COMPANY_DETAILS": P.VIEW_COMPANY,
}
ALL_CLAIMS = PUBLIC_CLAIMS | set(CONSENT_CLAIMS)


def _disclose(db: Session, offer: Offer, perm: ConsentPermission) -> dict[str, Any]:
    """The data a single granted permission unlocks. Callers must already have passed `authorize`."""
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
        fields = ("currency", "annual_ctc", "fixed_compensation", "variable_compensation", "bonus", "benefits")
        return {"compensation": {k: getattr(c, k) for k in fields} if c else None}
    return {}


def _granted_offer_ids(db: Session, hr: User) -> list[uuid.UUID]:
    """Offers covered by this HR user's active grants; candidate-wide grants expand to every offer of the candidate."""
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
    return list(dict.fromkeys(offer_ids))


def _requested_permissions(db: Session, hr: User, offer: Offer) -> set[ConsentPermission]:
    perms: set[ConsentPermission] = set()
    for g in db.execute(
        select(ConsentGrant).where(
            or_(
                ConsentGrant.offer_id == offer.id,
                (ConsentGrant.offer_id.is_(None)) & (ConsentGrant.candidate_id == offer.candidate_id),
            ),
            ConsentGrant.grantee_user_id == hr.id,
        )
    ).scalars():
        perms |= {ConsentPermission(p) for p in g.permissions}
    return perms


def hr_authorized_claims(db: Session, hr: User, offer_ref: str | None, limit: int, offset: int) -> list[dict]:
    """What this HR user may currently see - evaluated live, logged per offer."""
    results = []
    for oid in _granted_offer_ids(db, hr):
        offer = get_or_404(db, Offer, oid)
        if offer_ref and offer_ref.strip().upper() != offer.offertrust_id:
            continue
        auth = authorize(db, hr, offer, _requested_permissions(db, hr, offer))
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
def _validated_claims(requested: list[str], context: str) -> list[str]:
    if context not in CONTEXTS:
        raise ValidationFailed(f"verification_context must be one of {sorted(CONTEXTS)}", code="INVALID_CONTEXT")
    claims = sorted({c.upper() for c in requested})
    unknown = [c for c in claims if c not in ALL_CLAIMS]
    if not claims or unknown:
        raise ValidationFailed(
            f"Unknown or empty claims {unknown}; allowed: {sorted(ALL_CLAIMS)}", code="INVALID_CLAIMS"
        )
    return claims


def _record_unknown_credential(
    db: Session, user: User, org: Organization, credential_id: str, context: str, claims: list[str]
) -> None:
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


def _public_claim(db: Session, user: User, offer: Offer, st: dict[str, Any], claim: str) -> dict[str, Any]:
    """Answer a claim that needs no consent (issuer-side facts) from the live credential evaluation."""
    if claim == "ISSUER":
        return {"name": st["issuer_name"], "verification_state": st["issuer_state"]}
    if claim == "CREDENTIAL_VALIDITY":
        return {"valid": st["valid"], "status": st["credential_status"], "signature_valid": st["signature_valid"]}
    if claim == "OFFER_STATUS":
        return {"offer_validity": st["offer_validity"]}
    if claim == "DOCUMENT_INTEGRITY":
        return {"integrity_state": st["integrity_state"]}
    if claim == "REVOCATION":
        return {"revoked": st["revoked"], "expired": st["expired"]}
    # COMPENSATION_DISCLOSURE_AUTHORIZED: the boolean itself reveals nothing about the amount
    g = authorize(db, user, offer, {P.VIEW_COMPENSATION})[P.VIEW_COMPENSATION]
    return {"authorized": g is not None}


def _candidate_match_claim(db: Session, offer: Offer) -> dict[str, Any]:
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
    return {"candidate_match_confirmed": bool(chk and chk.result == CheckResult.PASS)}


def _answer_claims(
    db: Session, user: User, offer: Offer, st: dict[str, Any], claims: list[str]
) -> tuple[dict[str, Any], dict[str, str]]:
    """(answers, denied) for every requested claim; consent-bound claims are denied without a live grant."""
    needed = {CONSENT_CLAIMS[c] for c in claims if c in CONSENT_CLAIMS}
    auth = authorize(db, user, offer, needed) if needed else {}
    result: dict[str, Any] = {}
    denied: dict[str, str] = {}
    for c in claims:
        if c in PUBLIC_CLAIMS:
            result[c] = _public_claim(db, user, offer, st, c)
        elif auth.get(CONSENT_CLAIMS[c]) is None:
            denied[c] = "CONSENT_REQUIRED"
        elif c == "CANDIDATE_MATCH":
            result[c] = _candidate_match_claim(db, offer)
        else:
            result[c] = _disclose(db, offer, CONSENT_CLAIMS[c])
    return result, denied


def verify_request(
    db: Session, user: User, credential_id: str, requested: list[str], context: str, org_id: uuid.UUID | None
) -> dict:
    """Answer a verifier's claim request for a credential, logging it and releasing only authorised claims."""
    ratelimit.hit_named("verify-api", str(user.id), "rl_verify")
    org = resolve_verifier_org(db, user, org_id, "VERIFY_CREDENTIALS")
    claims = _validated_claims(requested, context)
    cred = credential_service.find_credential(db, credential_id)
    if cred is None:
        _record_unknown_credential(db, user, org, credential_id, context, claims)
        raise NotFound("Credential not found")
    st = credential_service.evaluate(db, cred)
    offer: Offer = st["offer"]
    result, denied = _answer_claims(db, user, offer, st, claims)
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
    """Verification requests visible to the caller: a candidate's own offers, a verifier's own, or all for admins."""
    q = select(VerificationRequest)
    if user.role == Role.CANDIDATE:
        q = q.where(VerificationRequest.offer_id.in_(select(Offer.id).where(Offer.candidate_id == user.id)))
    elif not is_admin(user):
        q = q.where(VerificationRequest.verifier_user_id == user.id)
    return paginate(db, q.order_by(VerificationRequest.created_at.desc()), limit, offset)


def get_verification_request(db: Session, user: User, request_id: uuid.UUID) -> VerificationRequest:
    """One verification request, visible to its verifier, the offer's candidate and admins (404 otherwise)."""
    vr = db.get(VerificationRequest, request_id)
    if vr is None:
        raise NotFound("Verification request not found")
    owner_candidate = vr.offer_id and (get_or_404(db, Offer, vr.offer_id).candidate_id == user.id)
    if vr.verifier_user_id == user.id or owner_candidate or is_admin(user):
        return vr
    raise NotFound("Verification request not found")
