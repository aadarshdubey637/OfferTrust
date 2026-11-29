"""Organization registration, membership and verification endpoints."""

import uuid

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.auth import get_current_user
from app.core.database import get_db
from app.core.permissions import is_admin
from app.models import User
from app.schemas.common import ERROR_RESPONSES, Page, PageParams, page_of
from app.schemas.organization import (
    MemberCreate,
    MemberOut,
    OrganizationCreate,
    OrganizationOut,
    OrgVerificationOut,
    VerificationRecordOut,
    VerificationSubmit,
)
from app.services import organization_service as svc

router = APIRouter(prefix="/organizations", tags=["Organizations"], responses=ERROR_RESPONSES)


@router.post(
    "",
    response_model=OrganizationOut,
    status_code=201,
    summary="Register an organization (HR / company users). Starts UNVERIFIED.",
)
def create(body: OrganizationCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Register an organization (HR / company users). Starts UNVERIFIED."""
    return svc.create_organization(db, user, body.model_dump())


@router.get(
    "", response_model=Page[OrganizationOut], summary="List organizations (members see their own with mine=true)"
)
def list_(
    q: str | None = None,
    verification_status: str | None = None,
    mine: bool = False,
    p: PageParams = Depends(),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List organizations (members see their own with mine=true)."""
    items, total = svc.list_organizations(db, user, q, verification_status, mine, p.limit, p.offset)
    return page_of(items, total, p, OrganizationOut)


@router.get("/{organization_id}", response_model=OrganizationOut)
def get_one(organization_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """One organization."""
    org = svc.get_org_or_404(db, organization_id)
    return org


@router.post(
    "/{organization_id}/verification",
    summary="Org-side verification steps (domain challenge / evidence). Cannot set VERIFIED.",
)
def submit_verification(
    organization_id: uuid.UUID,
    body: VerificationSubmit,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Org-side verification steps (domain challenge / evidence). Cannot set VERIFIED."""
    return svc.submit_verification(db, user, organization_id, body.action, body.evidence_references, body.explanation)


@router.get("/{organization_id}/verification", response_model=OrgVerificationOut)
def verification_status(
    organization_id: uuid.UUID, user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    """Verification history of an organization."""
    org, recs = svc.verification_history(db, user, organization_id, admin=is_admin(user))
    return OrgVerificationOut(
        organization_id=org.id,
        verification_status=svc.effective_org_verification(org),
        history=[VerificationRecordOut.model_validate(r) for r in recs],
    )


@router.post(
    "/{organization_id}/members",
    response_model=MemberOut,
    status_code=201,
    summary="Add an existing HR user to the organization (org ADMIN only)",
)
def add_member(
    organization_id: uuid.UUID,
    body: MemberCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Add an existing HR user to the organization (org ADMIN only)."""
    m = svc.add_member(db, user, organization_id, body.email, body.role, body.permissions)
    return MemberOut(
        user_id=m.user_id, email=body.email.lower(), role=m.role, permissions=m.permissions, created_at=m.created_at
    )


@router.get("/{organization_id}/members", response_model=Page[MemberOut])
def list_members(
    organization_id: uuid.UUID,
    p: PageParams = Depends(),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Members of an organization."""
    rows, total = svc.list_members(db, user, organization_id, p.limit, p.offset)
    items = [
        MemberOut(user_id=m.user_id, email=email, role=m.role, permissions=m.permissions, created_at=m.created_at)
        for m, email in rows
    ]
    return {"items": items, "total": total, "limit": p.limit, "offset": p.offset}
