"""Public, signed checkpoints of the audit hash chain ("blockchain-style anchoring").

Every audit entry already hashes the previous one, so rewriting any record changes every
later hash. A checkpoint publishes the current head (sequence number + hash) signed with the
platform's Ed25519 key. Anyone can save a checkpoint, store it outside OfferTrust (email,
a public post, a notary, or a real blockchain transaction) and later ask whether the ledger
still holds the same hash at that sequence. A mismatch proves history was rewritten.

This gives the tamper-evidence of a blockchain without putting personal data on a public
chain, paying fees or waiting for block confirmations. Checkpoints contain only a counter,
a hash and a timestamp: no user, offer or compensation data.
"""

from __future__ import annotations

import base64
import binascii

from cryptography.exceptions import InvalidSignature
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import keystore
from app.core.security import canonical_json
from app.models import AuditLog
from app.services.audit_service import GENESIS, recompute_hash
from app.utils.time import utcnow

ALGORITHM = "Ed25519"


def _signed_fields(sequence: int, head_hash: str, anchored_at: str, key_id: str) -> bytes:
    return canonical_json({"sequence": sequence, "head_hash": head_hash, "anchored_at": anchored_at, "key_id": key_id})


def current_checkpoint(db: Session) -> dict:
    """Signed checkpoint of the newest audit entry (sequence 0 and the genesis hash when empty)."""
    last = db.execute(select(AuditLog).order_by(AuditLog.id.desc()).limit(1)).scalar_one_or_none()
    sequence, head_hash = (last.id, last.entry_hash) if last else (0, GENESIS)
    anchored_at = utcnow().isoformat()
    key_id = keystore.active_key_id()
    signature = keystore.sign(_signed_fields(sequence, head_hash, anchored_at, key_id))
    return {
        "sequence": sequence,
        "head_hash": head_hash,
        "anchored_at": anchored_at,
        "key_id": key_id,
        "algorithm": ALGORITHM,
        "signature": base64.b64encode(signature).decode(),
        "public_key": keystore.active_public_b64(),
    }


def _signature_valid(cp: dict) -> bool:
    """True when the checkpoint was signed by a trusted (not revoked) OfferTrust key."""
    key = keystore.public_key_for(cp["key_id"])
    if key is None:
        return False
    try:
        sig = base64.b64decode(cp["signature"], validate=True)
        key.verify(sig, _signed_fields(cp["sequence"], cp["head_hash"], cp["anchored_at"], cp["key_id"]))
    except (InvalidSignature, binascii.Error, ValueError):
        return False
    return True


def verify_checkpoint(db: Session, cp: dict) -> dict:
    """Check a saved checkpoint against the ledger today.

    Returns ``status``:
      * ``INTACT``: signature is genuine and the entry at that sequence still has the same,
        correctly computed hash, so nothing up to that point was rewritten;
      * ``TAMPERED``: the stored entry differs from the checkpoint or no longer hashes correctly;
      * ``UNKNOWN_SEQUENCE``: no entry with that sequence exists (deleted, or never existed);
      * ``INVALID_SIGNATURE``: the checkpoint was not issued by OfferTrust (or was edited).
    """
    if not _signature_valid(cp):
        return {"status": "INVALID_SIGNATURE", "sequence": cp["sequence"]}
    if cp["sequence"] == 0:
        status = "INTACT" if cp["head_hash"] == GENESIS else "TAMPERED"
        return {"status": status, "sequence": 0}
    row = db.get(AuditLog, cp["sequence"])
    if row is None:
        return {"status": "UNKNOWN_SEQUENCE", "sequence": cp["sequence"]}
    intact = row.entry_hash == cp["head_hash"] and recompute_hash(row) == row.entry_hash
    return {"status": "INTACT" if intact else "TAMPERED", "sequence": cp["sequence"]}
