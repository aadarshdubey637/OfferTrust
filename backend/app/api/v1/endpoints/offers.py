"""Offer endpoints: create, update, lifecycle, uploads, verification, timeline and credential issuing."""

import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, File, Query, UploadFile
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.config import get_settings
from app.core.database import get_db
from app.core.ratelimit import rate_limit
from app.models import User
from app.schemas.common import ERROR_RESPONSES, Page, PageParams
from app.schemas.credential import CredentialIssued
from app.schemas.offer import (
    ConfirmRequest,
    DocumentOut,
    OfferAmend,
    OfferCreate,
    OfferOut,
    OfferUpdate,
    Reason,
    TimelineItem,
    VerificationOut,
)
from app.services import credential_service, document_service, offer_service, verification_service
from app.tasks.documents import process_document_task

router = APIRouter(prefix="/offers", tags=["Offers"], responses=ERROR_RESPONSES)


def _view(db: Session, user: User, offer):
    return OfferOut.model_validate(offer_service.build_view(db, user, offer))


@router.post(
    "",
    response_model=OfferOut,
    status_code=201,
    summary="Create an offer (candidate: submit one; HR/company admin: issue one to a candidate)",
)
def create_offer(body: OfferCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Create an offer (candidate: submit one; HR/company admin: issue one to a candidate)."""
    offer = offer_service.create_offer(db, user, body.model_dump(exclude_unset=True))
    return _view(db, user, offer)


@router.get("", response_model=Page[OfferOut], summary="List offers visible to you (filterable, sortable, paginated)")
def list_offers(
    status: str | None = Query(None, description="Lifecycle status"),
    verification_status: str | None = None,
    organization_id: uuid.UUID | None = None,
    q: str | None = Query(None, max_length=100),
    sort: str | None = Query(None, description="e.g. -created_at, job_title"),
    p: PageParams = Depends(),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List offers visible to you (filterable, sortable, paginated)."""
    items, total = offer_service.list_offers(
        db,
        user,
        status=status,
        verification=verification_status,
        org_id=organization_id,
        q=q,
        sort=sort,
        limit=p.limit,
        offset=p.offset,
    )
    return {"items": [_view(db, user, o) for o in items], "total": total, "limit": p.limit, "offset": p.offset}


@router.get("/{offer_id}", response_model=OfferOut)
def get_offer(offer_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """One offer, with fields limited to what the caller may see."""
    return _view(db, user, offer_service.load_offer_for_user(db, user, offer_id))


@router.patch(
    "/{offer_id}", response_model=OfferOut, summary="Edit a candidate-submitted offer that is not yet verified"
)
def patch_offer(
    offer_id: uuid.UUID, body: OfferUpdate, user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    """Edit a candidate-submitted offer that is not yet verified."""
    return _view(db, user, offer_service.update_offer(db, user, offer_id, body.model_dump(exclude_unset=True)))


@router.post(
    "/{offer_id}/documents",
    response_model=DocumentOut,
    status_code=202,
    dependencies=[rate_limit("upload", "rl_upload", per="user")],
    summary="Upload the offer-letter PDF (validated, privately stored, processed in the background)",
)
def upload_document(
    offer_id: uuid.UUID,
    background: BackgroundTasks,
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Upload the offer-letter PDF (validated, privately stored, processed in the background)."""
    limit = get_settings().max_upload_bytes
    data = file.file.read(limit + 1)  # bounded read: never buffer an unbounded body
    doc = document_service.upload_document(db, user, offer_id, file.filename, file.content_type, data)
    background.add_task(process_document_task, doc.id)
    return doc


@router.get("/{offer_id}/documents", response_model=list[DocumentOut])
def list_documents(offer_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Documents attached to an offer."""
    return document_service.list_documents(db, user, offer_id)


@router.get(
    "/{offer_id}/verification",
    response_model=VerificationOut,
    summary="Current verification status, evidence checks and credential eligibility",
)
def get_verification(offer_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Current verification status, evidence checks and credential eligibility."""
    return verification_service.get_verification(db, user, offer_id)


@router.get(
    "/{offer_id}/timeline",
    response_model=list[TimelineItem],
    summary="Merged lifecycle + verification history (append-only)",
)
def timeline(offer_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Merged lifecycle + verification history (append-only)."""
    return offer_service.timeline(db, user, offer_id)


@router.post(
    "/{offer_id}/confirm",
    response_model=OfferOut,
    summary="Issuer confirmation of a candidate-submitted offer (verified organization members only)",
)
def confirm(
    offer_id: uuid.UUID, body: ConfirmRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    """Issuer confirmation of a candidate-submitted offer (verified organization members only)."""
    offer = verification_service.issuer_confirm(
        db, user, offer_id, body.result, body.confirmed_fields, body.reason, body.evidence_references
    )
    return _view(db, user, offer)


@router.post(
    "/{offer_id}/amend",
    response_model=OfferOut,
    summary="Amend an offer (creates a new version; credentials are superseded)",
)
def amend(offer_id: uuid.UUID, body: OfferAmend, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Amend an offer (creates a new version; credentials are superseded)."""
    data = body.model_dump(exclude_unset=True)
    reason = data.pop("reason")
    return _view(db, user, offer_service.amend_offer(db, user, offer_id, data, reason))


def _lifecycle(action: str):
    def endpoint(
        offer_id: uuid.UUID,
        body: Reason | None = None,
        user: User = Depends(get_current_user),
        db: Session = Depends(get_db),
    ):
        """Apply this lifecycle transition to the offer on behalf of the signed-in user."""
        return _view(db, user, offer_service.transition(db, user, offer_id, action, body.reason if body else None))

    endpoint.__name__ = f"offer_{action}"
    return endpoint


for _a, _doc in (
    ("withdraw", "Withdraw the offer (issuer; revokes active credentials)"),
    ("accept", "Candidate accepts the offer"),
    ("decline", "Candidate declines the offer"),
    ("joined", "Record that the candidate joined"),
):
    router.add_api_route(f"/{{offer_id}}/{_a}", _lifecycle(_a), methods=["POST"], response_model=OfferOut, summary=_doc)


@router.post(
    "/{offer_id}/credentials",
    response_model=CredentialIssued,
    status_code=201,
    tags=["Credentials"],
    summary="Issue a signed portable credential (only for VERIFIED offers of verified issuers)",
)
def issue_credential(offer_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Issue a signed portable credential (only for VERIFIED offers of verified issuers)."""
    from app.core.config import get_settings as gs

    c = credential_service.issue_credential(db, user, offer_id)
    return CredentialIssued(
        credential_id=c.credential_id,
        verification_level=c.verification_level,
        issued_at=c.issued_at,
        expires_at=c.expires_at,
        verification_url=f"{gs().backend_url.rstrip('/')}/api/v1/public/credentials/{c.credential_id}",
    )
