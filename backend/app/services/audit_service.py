"""Centralised, append-only, hash-chained audit logging.

Each entry hashes (previous hash || canonical entry), so tampering with or deleting
historical rows is detectable by `verify_chain`. Limitations are documented in SECURITY.md:
a DB superuser can rewrite the whole chain; anchor the head hash externally for stronger guarantees.
"""

from __future__ import annotations

import threading
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.context import request_id_var
from app.core.database import get_session_factory
from app.core.security import canonical_json, sha256_hex
from app.models import AuditLog, User
from app.repositories.common import paginate
from app.utils.time import utcnow

GENESIS = "0" * 64
_chain_lock = threading.Lock()
_SENSITIVE = {
    "password",
    "token",
    "secret",
    "authorization",
    "api_key",
    "apikey",
    "annual_ctc",
    "salary",
    "fixed_compensation",
    "variable_compensation",
    "bonus",
    "compensation",
    "text",
    "content",
    "pdf",
    "email",
    "phone",
}


def safe_metadata(meta: Any, depth: int = 0) -> Any:
    """Copy of audit metadata with secrets masked and depth/size capped."""
    if depth > 4:
        return "[TRUNCATED]"
    if isinstance(meta, dict):
        return {
            str(k): ("[REDACTED]" if str(k).lower() in _SENSITIVE else safe_metadata(v, depth + 1))
            for k, v in meta.items()
        }
    if isinstance(meta, (list, tuple)):
        return [safe_metadata(v, depth + 1) for v in meta[:50]]
    if isinstance(meta, str):
        return meta[:300]
    return meta


def _entry_hash(prev: str, e: dict) -> str:
    return sha256_hex(prev.encode() + canonical_json(e))


def _payload(row: AuditLog) -> dict:
    return {
        "actor_id": str(row.actor_id) if row.actor_id else None,
        "actor_role": row.actor_role,
        "action": row.action,
        "resource_type": row.resource_type,
        "resource_id": row.resource_id,
        "outcome": row.outcome,
        "request_id": row.request_id,
        "metadata": row.log_metadata,
        "created_at": row.created_at.isoformat(),
    }


def record(
    db: Session,
    action: str,
    *,
    actor: User | None = None,
    actor_id=None,
    resource_type: str | None = None,
    resource_id: Any = None,
    outcome: str = "SUCCESS",
    metadata: dict | None = None,
) -> AuditLog:
    """Adds an audit row to the caller's transaction (committed with the business change)."""
    with _chain_lock:
        last = db.execute(select(AuditLog).order_by(AuditLog.id.desc()).limit(1).with_for_update()).scalar_one_or_none()
        row = AuditLog(
            actor_id=actor.id if actor else actor_id,
            actor_role=actor.role.value if actor else None,
            action=action,
            resource_type=resource_type,
            resource_id=str(resource_id) if resource_id is not None else None,
            outcome=outcome,
            request_id=request_id_var.get(),
            log_metadata=safe_metadata(metadata) if metadata else None,
            created_at=utcnow(),
            prev_hash=last.entry_hash if last else GENESIS,
            entry_hash="pending",
        )
        row.entry_hash = _entry_hash(row.prev_hash, _payload(row))
        db.add(row)
        db.flush()  # assigns id; keeps the chain consistent for later records in this transaction
    return row


def record_isolated(action: str, **kwargs) -> None:
    """Audit in its own transaction (for denials / failures that roll back the main one)."""
    db = get_session_factory()()
    try:
        record(db, action, **kwargs)
        db.commit()
    except Exception:
        db.rollback()
    finally:
        db.close()


def recompute_hash(row: AuditLog) -> str:
    """The hash this row should carry given its stored content and previous hash."""
    return _entry_hash(row.prev_hash, _payload(row))


def verify_chain(db: Session, limit: int = 100000) -> dict:
    """Recompute the audit hash chain; returns whether it is intact and where it breaks."""
    prev = GENESIS
    count = 0
    for row in db.execute(select(AuditLog).order_by(AuditLog.id).limit(limit)).scalars():
        if row.prev_hash != prev or row.entry_hash != _entry_hash(prev, _payload(row)):
            return {"valid": False, "checked": count, "first_invalid_id": row.id}
        prev = row.entry_hash
        count += 1
    return {"valid": True, "checked": count, "head_hash": prev}


_FILTERS = {
    "action": AuditLog.action,
    "actor_id": AuditLog.actor_id,
    "resource_type": AuditLog.resource_type,
    "resource_id": AuditLog.resource_id,
}


def search_logs(db: Session, filters: dict[str, Any], limit: int, offset: int) -> tuple[list[AuditLog], int]:
    """Newest-first page of audit entries; `filters` may set action, actor_id, resource_type, resource_id."""
    q = select(AuditLog)
    for name, value in filters.items():
        if value is not None:
            q = q.where(_FILTERS[name] == value)
    return paginate(db, q.order_by(AuditLog.id.desc()), limit, offset)


def entry_view(row: AuditLog) -> dict:
    """Public shape of one audit entry (metadata is already sanitised when written)."""
    return {
        "id": row.id,
        "actor_id": row.actor_id,
        "actor_role": row.actor_role,
        "action": row.action,
        "resource_type": row.resource_type,
        "resource_id": row.resource_id,
        "outcome": row.outcome,
        "request_id": row.request_id,
        "metadata": row.log_metadata,
        "created_at": row.created_at,
        "entry_hash": row.entry_hash,
    }
