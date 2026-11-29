"""Credential endpoints: public check page, signed passport management and the verifier claims API."""

from fastapi import APIRouter, Depends
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.core.exceptions import NotFound
from app.core.ratelimit import rate_limit
from app.models import User
from app.schemas.common import ERROR_RESPONSES, PageParams
from app.schemas.credential import (
    CredentialOut,
    CredentialStatusOut,
    PublicCredentialOut,
    PublicVerifyRequest,
    RevokeRequest,
    VerifyRequest,
    VerifyResponse,
)
from app.services import claim_verification_service, credential_service

router = APIRouter(tags=["Credentials"], responses=ERROR_RESPONSES)
public = APIRouter(
    prefix="/public", tags=["Public verification"], responses={404: ERROR_RESPONSES[404], 429: ERROR_RESPONSES[429]}
)


@public.get(
    "/credentials/{credential_id}",
    response_model=PublicCredentialOut,
    dependencies=[rate_limit("public", "rl_public")],
    summary="Public-safe credential check (no candidate data, no role, no compensation)",
)
def public_credential(credential_id: str, db: Session = Depends(get_db)):
    """Public-safe credential check (no candidate data, no role, no compensation)."""
    cred = credential_service.find_credential(db, credential_id)
    if cred is None:
        raise NotFound("Credential not found")
    return credential_service.public_view(credential_service.evaluate(db, cred), cred)


@public.post(
    "/credentials/verify",
    response_model=PublicCredentialOut,
    dependencies=[rate_limit("public", "rl_public")],
    summary="Same as the GET form, for clients that prefer POST",
)
def public_verify(body: PublicVerifyRequest, db: Session = Depends(get_db)):
    """Same as the GET form, for clients that prefer POST."""
    return public_credential(body.credential_id, db)


@public.get(
    "/credentials/{credential_id}/qr",
    dependencies=[rate_limit("public", "rl_public")],
    responses={200: {"content": {"image/png": {}}}},
    summary="QR code that encodes ONLY the public verification URL",
)
def public_qr(credential_id: str, db: Session = Depends(get_db)):
    """QR code that encodes ONLY the public verification URL."""
    cred = credential_service.find_credential(db, credential_id)
    if cred is None:
        raise NotFound("Credential not found")
    return Response(content=credential_service.qr_png(cred.credential_id), media_type="image/png")


@router.post(
    "/credentials/verify",
    response_model=VerifyResponse,
    tags=["Cross-company verification"],
    summary="Authenticated claim verification for HR/organizations (minimal, consent-aware)",
)
def verify(body: VerifyRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Authenticated claim verification for HR/organizations (minimal, consent-aware)."""
    return claim_verification_service.verify_request(
        db, user, body.credential_id, body.requested_claims, body.verification_context, body.organization_id
    )


@router.get("/credentials", summary="Credentials you can manage (candidate: own; org member: issuer org; admin: all)")
def list_credentials(p: PageParams = Depends(), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Credentials you can manage (candidate: own; org member: issuer org; admin: all)."""
    items, total = credential_service.list_for_user(db, user, p.limit, p.offset)
    return {"items": items, "total": total, "limit": p.limit, "offset": p.offset}


@router.get(
    "/credentials/{credential_id}",
    response_model=CredentialOut,
    summary="Full signed credential (candidate owner, issuing org members, admins)",
)
def get_credential(credential_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Full signed credential (candidate owner, issuing org members, admins)."""
    return credential_service.get_credential_for_manager(db, user, credential_id)


@router.get("/credentials/{credential_id}/status", response_model=CredentialStatusOut)
def credential_status(credential_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Live status of a credential for its managers."""
    return credential_service.status_view(db, user, credential_id)


@router.post("/credentials/{credential_id}/revoke", response_model=CredentialStatusOut)
def revoke(
    credential_id: str, body: RevokeRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    """Revoke a credential."""
    credential_service.revoke_credential(db, user, credential_id, body.reason_code, body.reason)
    return credential_service.status_view(db, user, credential_id)
