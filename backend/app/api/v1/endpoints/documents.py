"""Document processing status, extraction review/confirmation and private download endpoints."""

import uuid

from fastapi import APIRouter, Depends
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.models import User
from app.models.enums import ConfirmationState, FieldValidationState
from app.schemas.common import ERROR_RESPONSES
from app.schemas.offer import ConfirmExtractionRequest, DocumentOut, ExtractedFieldOut, ExtractionOut
from app.services import document_service, extraction_service

router = APIRouter(prefix="/documents", tags=["Documents"], responses=ERROR_RESPONSES)


@router.get("/{document_id}/status", response_model=DocumentOut)
def status(document_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Processing status of a document."""
    doc, _ = document_service.get_document_for_user(db, user, document_id)
    return doc


@router.get(
    "/{document_id}/extraction",
    response_model=ExtractionOut,
    summary="Extracted fields with confidence, page, evidence and validation state",
)
def extraction(document_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Extracted fields with confidence, page, evidence and validation state."""
    doc, fields = document_service.extraction_view(db, user, document_id)
    needs = any(
        f.confirmation_state == ConfirmationState.PENDING or f.validation_state != FieldValidationState.VALID
        for f in fields
    )
    return ExtractionOut(
        document=DocumentOut.model_validate(doc),
        fields=[ExtractedFieldOut.model_validate(f) for f in fields],
        needs_confirmation=needs,
    )


@router.post(
    "/{document_id}/confirm-extraction",
    response_model=ExtractionOut,
    summary="Candidate confirms / corrects / rejects extracted fields (originals are preserved)",
)
def confirm(
    document_id: uuid.UUID,
    body: ConfirmExtractionRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Candidate confirms / corrects / rejects extracted fields (originals are preserved)."""
    extraction_service.confirm_extraction(
        db, user, document_id, [d.model_dump() for d in body.decisions], body.confirm_all_remaining
    )
    return extraction(document_id, user, db)


@router.get(
    "/{document_id}/download", summary="Download the original PDF (candidate / issuing organization only; audited)"
)
def download(document_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Download the original PDF (candidate / issuing organization only; audited)."""
    data, name = document_service.download(db, user, document_id)
    return Response(
        content=data,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{name}"',
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, no-store",
        },
    )
