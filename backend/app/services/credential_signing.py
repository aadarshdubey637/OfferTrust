"""Credential payload construction, Ed25519 signature state and QR rendering helpers for offer credentials."""

from __future__ import annotations

import base64
import io
import uuid
from datetime import datetime
from typing import Any

from cryptography.exceptions import InvalidSignature
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import keystore
from app.core.config import get_settings
from app.core.security import canonical_json, hmac_pseudonym, sha256_hex
from app.models import (
    CredentialSignature,
    Offer,
    OfferCredential,
    Organization,
)

SCHEMA_VERSION = "1.0"
DISCLAIMER = (
    "Informational verification record issued within the OfferTrust network; "
    "not a legally certified or universally recognised document."
)


def candidate_reference(candidate_id: uuid.UUID) -> str:
    """Stable pseudonymous reference for a candidate that reveals no identity."""
    return "cand_" + hmac_pseudonym(str(candidate_id), "candidate-ref", 20)


# ---------- payload ----------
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


def _sig_view(db: Session, cred: OfferCredential) -> dict:
    sig = db.execute(select(CredentialSignature).where(CredentialSignature.credential_pk == cred.id)).scalar_one()
    return {"algorithm": sig.algorithm, "key_id": sig.key_id, "signature": sig.signature, "public_key": sig.public_key}


# ---------- signature / QR ----------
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


def qr_png(credential_id: str) -> bytes:
    """QR code (PNG bytes) linking to the credential's public check page."""
    import qrcode

    url = f"{get_settings().backend_url.rstrip('/')}/api/v1/public/credentials/{credential_id}"
    img = qrcode.make(url)  # the QR carries a URL only – never private data
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()
