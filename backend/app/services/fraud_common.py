"""Small helpers shared by the fraud workflow modules (case lookup, case timeline events)."""

from __future__ import annotations

import uuid

from sqlalchemy.orm import Session

from app.core.exceptions import NotFound
from app.models import InvestigationCase, InvestigationEvent, User

FLAG_REVIEW_DAYS = 180


def case_event(db: Session, case: InvestigationCase, actor: User | None, type_: str, note: str | None = None) -> None:
    """Append an entry to the case timeline."""
    db.add(InvestigationEvent(case_id=case.id, actor_id=actor.id if actor else None, event_type=type_, note=note))


def load_case(db: Session, case_id: uuid.UUID) -> InvestigationCase:
    """Fetch an investigation case or raise NotFound."""
    case = db.get(InvestigationCase, case_id)
    if case is None:
        raise NotFound("Case not found")
    return case
