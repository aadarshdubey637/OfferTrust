"""Portable Offer Verification Credential: issue, sign (Ed25519), verify, revoke, supersede.

Not a legally certified document: it attests that, at issuance, an OfferTrust-verified organization had
confirmed the offer. Live state (revocation, lifecycle, issuer standing) is always re-checked on verification.
"""

from __future__ import annotations

import base64
import io
import uuid
from datetime import datetime, timedelta
from typing import Any

from cryptography.exceptions import InvalidSignature
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import keystore
from app.core.config import get_settings
from app.core.exceptions import Conflict, Forbidden, NotFound
from app.core.permissions import effective_org_verification, get_membership, is_admin
from app.core.security import canonical_json, hmac_pseudonym, sha256_hex
from app.models import (
    CredentialRevocation,
    CredentialSignature,
    Offer,
    OfferCredential,
    OfferDocument,
    Organization,
    User,
)
from app.models.enums import CredentialStatus, OfferSource, OfferStatus, VerificationStatus
from app.repositories.common import get_or_404
from app.services import audit_service, notification_service, verification_service
from app.utils.ids import new_credential_id
from app.utils.time import utcnow

SCHEMA_VERSION = "1.0"
DISCLAIMER = (
    "Informational verification record issued within the OfferTrust network; "
    "not a legally certified or universally recognised document."
)


def candidate_reference(candidate_id: uuid.UUID) -> str:
    """Stable pseudonymous reference for a candidate that reveals no identity."""
    return "cand_" + hmac_pseudonym(str(candidate_id), "candidate-ref", 20)


# ---------- issue ----------
def _load_for_issue(db: Session, user: User, offer_id: uuid.UUID) -> Offer:
    """The offer a user may issue a credential for: its candidate, or an org member holding ISSUE_OFFERS."""
    offer = db.get(Offer, offer_id)
    if offer is None:
        raise NotFound("Offer not found")
    is_owner = offer.candidate_id == user.id
    member = offer.organization_id and get_membership(db, offer.organization_id, user.id)
    if not (is_owner or member):
        raise NotFound("Offer not found")
    if member and not is_owner and "ISSUE_OFFERS" not in (member.permissions or []):
        raise Forbidden("Missing organization permission ISSUE_OFFERS", code="ORG_PERMISSION_MISSING")
    return offer


def _first_credential(
    db: Session, offer: Offer, status: CredentialStatus, newest: bool = False
) -> OfferCredential | None:
    query = select(OfferCredential).where(OfferCredential.offer_id == offer.id, OfferCredential.status == status)
    if newest:
        query = query.order_by(OfferCredential.issued_at.desc())
    return db.execute(query).scalars().first()


def _credential_payload(
    offer: Offer, org: Organization, cid: str, level: str, integrity_ok: bool, now: datetime, expires: datetime
) -> dict[str, Any]:
    """The signed claims. Only public-safe fields: no compensation and no candidate identity."""
    return {
        "schema_version": SCHEMA_VERSION,
        "credential_id": cid,
        "issuer": {"organization_id": str(org.id), "name": org.display_name, "verification_status": "VERIFIED"},
        "subject": {"candidate_reference": candidate_reference(offer.candidate_id)},
        "claims": {
            "offertrust_id": offer.offertrust_id,
            "job_title": offer.job_title,
            "issue_date": offer.issue_date.isoformat() if offer.issue_date else None,
            "offer_version": offer.version,
            "record_hash": offer.record_hash,
        },
        "verification": {
            "issuer_confirmed": True,
            "document_integrity": "VALID" if integrity_ok else "NOT_ASSESSED",
            "verification_level": level,
        },
        "issued_at": now.isoformat(),
        "expires_at": expires.isoformat(),
        "key_id": keystore.active_key_id(),
    }


def issue_credential(db: Session, user: User, offer_id: uuid.UUID) -> OfferCredential:
    """Sign and store a Verification Passport for an eligible (VERIFIED) offer."""
    offer = _load_for_issue(db, user, offer_id)
    eligible, reasons = verification_service.credential_eligibility(db, offer)
    if not eligible:
        raise Conflict(
            "Offer is not eligible for a verified credential", code="NOT_ELIGIBLE", details={"reasons": reasons}
        )
    active = _first_credential(db, offer, CredentialStatus.ACTIVE)
    if active and active.expires_at > utcnow():
        raise Conflict(
            "An active credential already exists for this offer",
            code="CREDENTIAL_EXISTS",
            details={"credential_id": active.credential_id},
        )
    org = get_or_404(db, Organization, offer.organization_id)
    docs = list(db.execute(select(OfferDocument).where(OfferDocument.offer_id == offer.id)).scalars())
    integrity = verification_service.integrity_check(offer, docs)
    now = utcnow()
    cid = new_credential_id()
    expires = now + timedelta(days=get_settings().credential_ttl_days)
    level = "ISSUER_ISSUED" if offer.source == OfferSource.ISSUER_ISSUED else "ISSUER_CONFIRMED"
    prev = _first_credential(db, offer, CredentialStatus.SUPERSEDED, newest=True)
    payload = _credential_payload(offer, org, cid, level, integrity[1].value == "PASS", now, expires)
    body = canonical_json(payload)
    sig = keystore.sign(body)
    cred = OfferCredential(
        credential_id=cid,
        offer_id=offer.id,
        organization_id=org.id,
        offer_version=offer.version,
        status=CredentialStatus.ACTIVE,
        payload=payload,
        record_hash=offer.record_hash or "",
        document_hash=docs[0].document_hash if docs else None,
        verification_level=level,
        issued_by=user.id,
        supersedes_id=prev.id if prev else None,
        issued_at=now,
        expires_at=expires,
    )
    db.add(cred)
    db.flush()
    db.add(
        CredentialSignature(
            credential_pk=cred.id,
            algorithm="Ed25519",
            key_id=keystore.active_key_id(),
            public_key=keystore.active_public_b64(),
            signature=base64.b64encode(sig).decode(),
            signed_payload_hash=sha256_hex(body),
        )
    )
    audit_service.record(
        db,
        "CREDENTIAL_ISSUE",
        actor=user,
        resource_type="credential",
        resource_id=cred.id,
        metadata={"credential_id": cid, "offer_id": str(offer.id), "key_id": keystore.active_key_id()},
    )
    verification_service.record_event(
        db,
        offer,
        "CREDENTIAL_ISSUED",
        user,
        prev=offer.verification_status.value,
        new=offer.verification_status.value,
        evidence={"credential_id": cid},
    )
    notification_service.notify(
        db,
        offer.candidate_id,
        "CREDENTIAL_ISSUED",
        "A verification credential was issued for your offer",
        resource_type="credential",
        resource_id=cid,
    )
    db.commit()
    return cred


# ---------- revoke / supersede ----------
def _revoke(db: Session, cred: OfferCredential, code: str, reason: str | None, actor: User | None) -> None:
    cred.status = CredentialStatus.REVOKED
    db.add(
        CredentialRevocation(
            credential_pk=cred.id, reason_code=code, reason=reason, revoked_by=actor.id if actor else None
        )
    )
    audit_service.record(
        db,
        "CREDENTIAL_REVOKE",
        actor=actor,
        resource_type="credential",
        resource_id=cred.id,
        metadata={"credential_id": cred.credential_id, "reason_code": code},
    )


def revoke_for_offer(db: Session, offer: Offer, code: str, actor: User | None, reason: str | None) -> int:
    """Revoke every active credential of an offer; returns how many."""
    n = 0
    for cred in db.execute(
        select(OfferCredential).where(
            OfferCredential.offer_id == offer.id, OfferCredential.status == CredentialStatus.ACTIVE
        )
    ).scalars():
        _revoke(db, cred, code, reason, actor)
        n += 1
    return n


def supersede_for_offer(db: Session, offer: Offer) -> int:
    """Mark active credentials of an offer as superseded after an amendment; returns how many."""
    n = 0
    for cred in db.execute(
        select(OfferCredential).where(
            OfferCredential.offer_id == offer.id, OfferCredential.status == CredentialStatus.ACTIVE
        )
    ).scalars():
        cred.status = CredentialStatus.SUPERSEDED
        audit_service.record(
            db,
            "CREDENTIAL_SUPERSEDE",
            resource_type="credential",
            resource_id=cred.id,
            metadata={"credential_id": cred.credential_id, "reason": "offer amended"},
        )
        n += 1
    return n


def _load_for_manager(db: Session, user: User, credential_id: str) -> tuple[OfferCredential, Offer]:
    cred = db.execute(
        select(OfferCredential).where(OfferCredential.credential_id == credential_id.upper())
    ).scalar_one_or_none()
    offer = db.get(Offer, cred.offer_id) if cred else None
    if cred is None or offer is None:
        raise NotFound("Credential not found")
    if offer.candidate_id == user.id or is_admin(user) or get_membership(db, cred.organization_id, user.id):
        return cred, offer
    raise NotFound("Credential not found")


def revoke_credential(
    db: Session, user: User, credential_id: str, reason_code: str, reason: str | None
) -> OfferCredential:
    """Revoke a credential on behalf of its candidate or an authorised issuer member."""
    cred, offer = _load_for_manager(db, user, credential_id)
    member = get_membership(db, cred.organization_id, user.id)
    if member and offer.candidate_id != user.id and "ISSUE_OFFERS" not in (member.permissions or []):
        raise Forbidden("Missing organization permission ISSUE_OFFERS", code="ORG_PERMISSION_MISSING")
    if cred.status == CredentialStatus.REVOKED:
        raise Conflict("Credential already revoked", code="ALREADY_REVOKED")
    _revoke(db, cred, reason_code, reason, user)
    db.commit()
    return cred


def get_credential_for_manager(db: Session, user: User, credential_id: str) -> dict:
    """Full credential view (with signature) for its candidate, issuer members and admins."""
    cred, offer = _load_for_manager(db, user, credential_id)
    state = evaluate(db, cred)
    return {
        "credential": {
            **cred.payload,
            "credential_status": state["credential_status"],
            "claims": {**cred.payload["claims"], "offer_status": state["offer_validity"]},
        },
        "signature": _sig_view(db, cred),
        "disclaimer": DISCLAIMER,
    }


def _sig_view(db: Session, cred: OfferCredential) -> dict:
    sig = db.execute(select(CredentialSignature).where(CredentialSignature.credential_pk == cred.id)).scalar_one()
    return {"algorithm": sig.algorithm, "key_id": sig.key_id, "signature": sig.signature, "public_key": sig.public_key}


# ---------- evaluate ----------
def find_credential(db: Session, credential_id: str) -> OfferCredential | None:
    """Look up a credential by its public id."""
    return db.execute(
        select(OfferCredential).where(OfferCredential.credential_id == credential_id.strip().upper())
    ).scalar_one_or_none()


def _signature_state(db: Session, cred: OfferCredential) -> tuple[bool, bool]:
    """(signature valid, signing key known) for the stored signature."""
    sig = db.execute(
        select(CredentialSignature).where(CredentialSignature.credential_pk == cred.id)
    ).scalar_one_or_none()
    if sig is None:
        return False, False
    pub = keystore.public_key_for(sig.key_id)
    if pub is None:
        return False, False
    body = canonical_json(cred.payload)
    consistent = (
        sha256_hex(body) == sig.signed_payload_hash
        and cred.payload.get("credential_id") == cred.credential_id
        and cred.payload.get("key_id") == sig.key_id
    )
    if not consistent:
        return False, True
    try:
        pub.verify(base64.b64decode(sig.signature), body)
    except (InvalidSignature, ValueError):
        return False, True
    return True, True


def _live_status(db: Session, cred: OfferCredential, now: datetime) -> tuple[CredentialStatus, bool]:
    """(status after expiry and revocation, revoked)."""
    status = cred.status
    if status == CredentialStatus.ACTIVE and cred.expires_at <= now:
        status = CredentialStatus.EXPIRED
    revoked = status == CredentialStatus.REVOKED or bool(
        db.execute(select(CredentialRevocation.id).where(CredentialRevocation.credential_pk == cred.id)).first()
    )
    return (CredentialStatus.REVOKED if revoked else status), revoked


def _offer_validity(offer: Offer, cred: OfferCredential) -> str:
    if offer.current_offer_status in (OfferStatus.WITHDRAWN, OfferStatus.EXPIRED, OfferStatus.DECLINED):
        return offer.current_offer_status.value
    if offer.verification_status in (VerificationStatus.REJECTED, VerificationStatus.DISPUTED):
        return "UNDER_DISPUTE"
    return "AMENDED" if offer.version != cred.offer_version else "ACTIVE"


def _integrity_state(db: Session, cred: OfferCredential, offer: Offer, sig_valid: bool, key_valid: bool) -> str:
    if not sig_valid:
        return "INVALID_SIGNATURE" if key_valid else "UNKNOWN_KEY"
    if offer.version != cred.offer_version:
        return "SUPERSEDED"
    if offer.record_hash != cred.record_hash:
        return "RECORD_MISMATCH"
    if cred.document_hash:
        docs = db.execute(select(OfferDocument.document_hash).where(OfferDocument.offer_id == offer.id)).scalars().all()
        if cred.document_hash not in docs:
            return "DOCUMENT_MISMATCH"
    return "VALID"


def evaluate(db: Session, cred: OfferCredential) -> dict[str, Any]:
    """Authoritative live evaluation. Used by public, authenticated and owner views."""
    offer = get_or_404(db, Offer, cred.offer_id)
    org = get_or_404(db, Organization, cred.organization_id)
    sig_valid, key_valid = _signature_state(db, cred)
    status, revoked = _live_status(db, cred, utcnow())
    issuer_state = effective_org_verification(org).value
    offer_validity = _offer_validity(offer, cred)
    integrity = _integrity_state(db, cred, offer, sig_valid, key_valid)
    valid = (
        sig_valid
        and key_valid
        and status == CredentialStatus.ACTIVE
        and issuer_state == "VERIFIED"
        and offer_validity == "ACTIVE"
        and integrity == "VALID"
    )
    return {
        "signature_valid": sig_valid,
        "key_valid": key_valid,
        "credential_status": status.value,
        "revoked": revoked,
        "expired": status == CredentialStatus.EXPIRED,
        "issuer_state": issuer_state,
        "issuer_name": org.display_name,
        "offer_validity": offer_validity,
        "integrity_state": integrity,
        "valid": valid,
        "offer": offer,
        "org": org,
    }


def status_view(db: Session, user: User, credential_id: str) -> dict:
    """Live status summary of a credential for its managers."""
    cred, _ = _load_for_manager(db, user, credential_id)
    st = evaluate(db, cred)
    return {
        "credential_id": cred.credential_id,
        "credential_status": st["credential_status"],
        "valid": st["valid"],
        "signature_valid": st["signature_valid"],
        "issuer_verification_state": st["issuer_state"],
        "offer_validity": st["offer_validity"],
        "integrity_state": st["integrity_state"],
        "expires_at": cred.expires_at,
        "supersedes": cred.supersedes_id is not None,
    }


def public_view(st: dict, cred: OfferCredential) -> dict:
    """Public-safe projection: no candidate data, no role/compensation, no evidence."""
    return {
        "credential_id": cred.credential_id,
        "valid": st["valid"],
        "issuer_name": st["issuer_name"],
        "issuer_verification_state": st["issuer_state"],
        "offer_validity": st["offer_validity"],
        "integrity_state": st["integrity_state"],
        "credential_status": st["credential_status"],
        "revocation_state": "REVOKED" if st["revoked"] else "NOT_REVOKED",
        "issued_at": cred.issued_at,
        "expires_at": cred.expires_at,
        "verification_level": cred.verification_level,
        "disclaimer": DISCLAIMER,
    }


def qr_png(credential_id: str) -> bytes:
    """QR code (PNG bytes) linking to the credential's public check page."""
    import qrcode

    url = f"{get_settings().backend_url.rstrip('/')}/api/v1/public/credentials/{credential_id}"
    img = qrcode.make(url)  # the QR carries a URL only – never private data
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def expire_due(db: Session) -> int:
    """Mark active credentials past their expiry as expired; returns how many."""
    n = 0
    for c in db.execute(
        select(OfferCredential).where(
            OfferCredential.status == CredentialStatus.ACTIVE, OfferCredential.expires_at <= utcnow()
        )
    ).scalars():
        c.status = CredentialStatus.EXPIRED
        n += 1
    db.commit()
    return n


def list_for_user(db: Session, user: User, limit: int, offset: int) -> tuple[list[dict], int]:
    """Credentials the caller may manage: candidate (own offers), issuing-org members, admins."""
    from sqlalchemy import func

    from app.core.permissions import user_memberships

    q = select(OfferCredential)
    if user.role.value == "CANDIDATE":
        q = q.where(OfferCredential.offer_id.in_(select(Offer.id).where(Offer.candidate_id == user.id)))
    elif not is_admin(user):
        org_ids = [m.organization_id for m in user_memberships(db, user.id)]
        if not org_ids:
            return [], 0
        q = q.where(OfferCredential.organization_id.in_(org_ids))
    total = db.scalar(select(func.count()).select_from(q.subquery())) or 0
    rows = db.execute(q.order_by(OfferCredential.issued_at.desc()).limit(limit).offset(offset)).scalars().all()
    out = []
    for c in rows:
        st = evaluate(db, c)
        offer = st["offer"]
        out.append(
            {
                "credential_id": c.credential_id,
                "offer_id": c.offer_id,
                "offertrust_id": offer.offertrust_id,
                "job_title": offer.job_title,
                "issuer_name": st["issuer_name"],
                "credential_status": st["credential_status"],
                "valid": st["valid"],
                "verification_level": c.verification_level,
                "issued_at": c.issued_at,
                "expires_at": c.expires_at,
            }
        )
    return out, total
