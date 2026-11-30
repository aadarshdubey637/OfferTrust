"""Public scam-check endpoint: screen an offer-letter PDF for red flags without an account."""

from typing import Literal

from fastapi import APIRouter, File, Form, UploadFile
from pydantic import BaseModel

from app.core.config import get_settings
from app.core.ratelimit import rate_limit
from app.schemas.common import ERROR_RESPONSES
from app.services import scam_check_service

router = APIRouter(prefix="/public", tags=["Public scam check"], responses={429: ERROR_RESPONSES[429]})


class ScamFlag(BaseModel):
    """One warning sign found in the letter."""

    code: str
    severity: Literal["HIGH", "MEDIUM", "LOW"]
    message: str


class ScamCheckOut(BaseModel):
    """Screening result. Guidance only, never proof of fraud or of authenticity."""

    level: Literal["HIGH_CONCERN", "REVIEW", "NO_RED_FLAGS_FOUND"]
    flags: list[ScamFlag]
    pages_checked: int
    disclaimer: str


@router.post(
    "/scam-check",
    response_model=ScamCheckOut,
    summary="Screen an offer-letter PDF for scam warning signs. Nothing is stored.",
    dependencies=[rate_limit("scamcheck", "rl_scam_check")],
)
def scam_check(file: UploadFile = File(...), sender_email: str | None = Form(default=None, max_length=254)):
    """Validate and screen the PDF in memory; the file and its text are discarded after the response."""
    data = file.file.read(get_settings().max_upload_bytes + 1)  # bounded read
    return scam_check_service.screen_pdf(file.filename, file.content_type, data, sender_email)
