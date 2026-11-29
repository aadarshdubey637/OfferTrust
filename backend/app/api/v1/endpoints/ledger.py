"""Public ledger anchoring endpoints: signed audit-chain checkpoints anyone can save and re-check."""

from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.ratelimit import rate_limit
from app.schemas.common import ERROR_RESPONSES
from app.services import ledger_service

router = APIRouter(prefix="/public/ledger", tags=["Public ledger"], responses={429: ERROR_RESPONSES[429]})


class Checkpoint(BaseModel):
    """A signed audit-chain checkpoint (no personal data)."""

    sequence: int = Field(ge=0)
    head_hash: str = Field(pattern=r"^[0-9a-f]{64}$")
    anchored_at: str = Field(max_length=40)
    key_id: str = Field(max_length=64)
    signature: str = Field(max_length=200)


class CheckpointOut(Checkpoint):
    """Checkpoint plus the algorithm and public key needed to verify it offline."""

    algorithm: str
    public_key: str


class CheckpointVerdict(BaseModel):
    """Result of re-checking a saved checkpoint against today's ledger."""

    status: Literal["INTACT", "TAMPERED", "UNKNOWN_SEQUENCE", "INVALID_SIGNATURE"]
    sequence: int


@router.get(
    "/checkpoint",
    response_model=CheckpointOut,
    summary="Signed checkpoint of the audit hash chain. Save it anywhere; re-check it later.",
    dependencies=[rate_limit("public", "rl_public")],
)
def checkpoint(db: Session = Depends(get_db)):
    """Current ledger head, signed with the platform key."""
    return ledger_service.current_checkpoint(db)


@router.post(
    "/verify",
    response_model=CheckpointVerdict,
    summary="Check a saved checkpoint: INTACT means no audit record up to it was rewritten.",
    dependencies=[rate_limit("public", "rl_public")],
)
def verify(body: Checkpoint, db: Session = Depends(get_db)):
    """Verify signature and that the ledger still holds the same hash at that sequence."""
    return ledger_service.verify_checkpoint(db, body.model_dump())
