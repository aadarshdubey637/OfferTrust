from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.models import User
from app.schemas.common import ERROR_RESPONSES
from app.services import assistant_service

router = APIRouter(prefix="/assistant", tags=["Assistant"], responses=ERROR_RESPONSES)


class Turn(BaseModel):
    """One earlier message of the conversation."""

    role: Literal["user", "assistant"]
    content: str = Field(max_length=2000)


class ChatIn(BaseModel):
    """A chat request: the new message plus bounded history."""

    message: str = Field(min_length=1, max_length=1000, examples=["Why is my offer still pending?"])
    history: list[Turn] = Field(
        default_factory=list, max_length=20, description="Recent turns; re-validated and capped by the server"
    )
    conversation_id: str | None = Field(default=None, max_length=64)
    language: Literal["auto", "en", "hi"] = "auto"


class ChatOut(BaseModel):
    """The assistant's reply with any structured cards."""

    reply: str
    cards: list[dict]
    conversation_id: str
    mode: Literal["ai", "unavailable", "refused", "quick"]


@router.post(
    "/chat",
    response_model=ChatOut,
    summary="OfferBuddy: read-only, role-aware assistant. It explains and suggests; it never changes anything.",
)
def chat(body: ChatIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Answer one message using read-only, role-gated tools (never changes data)."""
    return assistant_service.chat(
        db, user, body.message, [t.model_dump() for t in body.history], body.conversation_id, body.language
    )
