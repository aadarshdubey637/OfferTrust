"""Public signed checkpoints of the audit hash chain (blockchain-style anchoring)."""

import json

from sqlalchemy import update

from app.core.database import get_session_factory
from app.models import AuditLog
from app.services import audit_service

URL = "/api/v1/public/ledger"


def _audit_event(email: str) -> None:
    """Write one audit entry that mentions personal data, as real actions do."""
    db = get_session_factory()()
    audit_service.record(db, "TEST_EVENT", resource_type="user", metadata={"email": email})
    db.commit()
    db.close()


def _checkpoint(client) -> dict:
    r = client.get(f"{URL}/checkpoint")
    assert r.status_code == 200
    return r.json()


def _verify(client, cp: dict) -> str:
    body = {k: cp[k] for k in ("sequence", "head_hash", "anchored_at", "key_id", "signature")}
    r = client.post(f"{URL}/verify", json=body)
    assert r.status_code == 200
    return r.json()["status"]


def test_checkpoint_is_public_signed_and_has_no_personal_data(client):
    _audit_event("ledger1@example.com")
    cp = _checkpoint(client)
    assert cp["sequence"] > 0 and len(cp["head_hash"]) == 64 and cp["algorithm"] == "Ed25519"
    assert "ledger1@example.com" not in json.dumps(cp)
    assert _verify(client, cp) == "INTACT"


def test_old_checkpoint_stays_intact_as_the_chain_grows(client):
    _audit_event("ledger2@example.com")
    old = _checkpoint(client)
    _audit_event("ledger3@example.com")
    new = _checkpoint(client)
    assert new["sequence"] > old["sequence"]
    assert _verify(client, old) == "INTACT"


def test_rewriting_history_is_detected(client):
    _audit_event("ledger4@example.com")
    cp = _checkpoint(client)
    # The ORM refuses updates to the audit table, so simulate an attacker editing the database directly
    # (on PostgreSQL a trigger blocks this too; the checkpoint is what still catches it if both are bypassed).
    with get_session_factory()() as db:
        db.execute(update(AuditLog).where(AuditLog.id == cp["sequence"]).values(outcome="REWRITTEN"))
        db.commit()
    assert _verify(client, cp) == "TAMPERED"


def test_forged_or_edited_checkpoints_are_rejected(client):
    _audit_event("ledger5@example.com")
    cp = _checkpoint(client)
    assert _verify(client, {**cp, "head_hash": "a" * 64}) == "INVALID_SIGNATURE"
    assert _verify(client, {**cp, "signature": "bm90LWEtc2lnbmF0dXJl"}) == "INVALID_SIGNATURE"
    bad = client.post(f"{URL}/verify", json={**cp, "head_hash": "not-hex"})
    assert bad.status_code == 422
