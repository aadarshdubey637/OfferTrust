"""Consent vault endpoints for candidates, plus HR consent requests and authorised-claims views."""

import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.auth import current_candidate, get_current_user
from app.core.database import get_db
from app.models import User
from app.schemas.common import ERROR_RESPONSES, Page, PageParams, page_of
from app.schemas.credential import (
    AccessLogOut,
    AuthorizedClaimsOut,
    CandidateConsentRequestIn,
    ConsentGrantIn,
    ConsentOut,
    ConsentRequestIn,
    ConsentRespond,
    ConsentRevoke,
    VerificationRequestOut,
)
from app.services import claim_verification_service as claims_svc
from app.services import consent_service as svc

router = APIRouter(prefix="/consents", tags=["Consent vault"], responses=ERROR_RESPONSES)
hr = APIRouter(prefix="/hr", tags=["HR"], responses=ERROR_RESPONSES)
vr = APIRouter(prefix="/verification-requests", tags=["Cross-company verification"], responses=ERROR_RESPONSES)


def _out(g) -> ConsentOut:
    out = ConsentOut.model_validate({**{c.key: getattr(g, c.key) for c in g.__table__.columns}})
    out.status = svc.effective_status(g)  # EXPIRED is derived live
    return out


@router.post(
    "",
    response_model=ConsentOut,
    status_code=201,
    summary="Candidate proactively grants specific claims to an HR member",
)
def grant(body: ConsentGrantIn, user: User = Depends(current_candidate), db: Session = Depends(get_db)):
    """Candidate proactively grants specific claims to an HR member."""
    return _out(
        svc.candidate_grant(
            db,
            user,
            body.offer_id,
            body.organization_id,
            body.grantee_email,
            body.permissions,
            body.purpose,
            body.expires_in_days,
        )
    )


@router.get(
    "", response_model=Page[ConsentOut], summary="Candidate: consents on your offers. HR: consents you requested"
)
def list_consents(
    status: str | None = Query(None),
    p: PageParams = Depends(),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Candidate: consents on your offers. HR: consents you requested."""
    items, total = svc.list_for_user(db, user, status, p.limit, p.offset)
    return {"items": [_out(g) for g in items], "total": total, "limit": p.limit, "offset": p.offset}


@router.get("/{consent_id}", response_model=ConsentOut)
def get_consent(consent_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """One consent grant."""
    return _out(svc.get_for_user(db, user, consent_id))


@router.post(
    "/{consent_id}/approve", response_model=ConsentOut, summary="Candidate approves a request (may narrow permissions)"
)
def approve(
    consent_id: uuid.UUID,
    body: ConsentRespond | None = None,
    user: User = Depends(current_candidate),
    db: Session = Depends(get_db),
):
    """Candidate approves a request (may narrow permissions)."""
    body = body or ConsentRespond()
    return _out(svc.respond(db, user, consent_id, True, body.permissions, body.expires_in_days))


@router.post("/{consent_id}/reject", response_model=ConsentOut)
def reject(consent_id: uuid.UUID, user: User = Depends(current_candidate), db: Session = Depends(get_db)):
    """Candidate rejects a consent request."""
    return _out(svc.respond(db, user, consent_id, False, None, None))


@router.post("/{consent_id}/revoke", response_model=ConsentOut, summary="Candidate revokes; effective immediately")
def revoke(
    consent_id: uuid.UUID,
    body: ConsentRevoke | None = None,
    user: User = Depends(current_candidate),
    db: Session = Depends(get_db),
):
    """Candidate revokes; effective immediately."""
    return _out(svc.revoke(db, user, consent_id, body.reason if body else None))


@router.get(
    "/{consent_id}/access-history",
    response_model=list[AccessLogOut],
    summary="Every access attempt made under this consent",
)
def access_history(consent_id: uuid.UUID, user: User = Depends(current_candidate), db: Session = Depends(get_db)):
    """Every access attempt made under this consent."""
    return svc.access_history(db, user, consent_id)


@hr.post(
    "/consent-requests",
    response_model=ConsentOut,
    status_code=201,
    summary="HR (verified organization) requests candidate consent for specific claims",
)
def request_consent(body: ConsentRequestIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """HR (verified organization) requests candidate consent for specific claims."""
    return _out(
        svc.hr_request(
            db, user, body.offer_reference, body.permissions, body.purpose, body.expires_in_days, body.organization_id
        )
    )


@hr.post(
    "/candidate-consent-requests",
    status_code=202,
    summary="Ask a candidate for consent over ALL their offers (does the candidate hold another offer?)",
)
def request_candidate_scope(
    body: CandidateConsentRequestIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    """Ask a candidate for consent over ALL their offers (does the candidate hold another offer?)."""
    return svc.hr_request_candidate_scope(
        db, user, body.candidate_email, body.permissions, body.purpose, body.expires_in_days, body.organization_id
    )


@hr.get("/consent-requests", response_model=Page[ConsentOut])
def my_requests(
    status: str | None = None,
    p: PageParams = Depends(),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Consent requests made by the current HR user."""
    return list_consents(status, p, user, db)


@hr.get(
    "/authorized-claims",
    response_model=list[AuthorizedClaimsOut],
    summary="Claims you may currently see. Evaluated live; every call is access-logged.",
)
def authorized_claims(
    offertrust_id: str | None = None,
    p: PageParams = Depends(),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Claims you may currently see. Evaluated live; every call is access-logged."""
    return claims_svc.hr_authorized_claims(db, user, offertrust_id, p.limit, p.offset)


@vr.get(
    "",
    response_model=Page[VerificationRequestOut],
    summary="Verifier: your requests. Candidate: requests made about your credentials (transparency).",
)
def list_requests(p: PageParams = Depends(), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Verifier: your requests. Candidate: requests made about your credentials (transparency)."""
    items, total = claims_svc.list_verification_requests(db, user, p.limit, p.offset)
    return page_of(items, total, p, VerificationRequestOut)


@vr.get("/{request_id}", response_model=VerificationRequestOut)
def get_request(request_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """One verification request."""
    return claims_svc.get_verification_request(db, user, request_id)
