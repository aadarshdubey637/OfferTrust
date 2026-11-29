"""Resource-level authorization helpers (organization membership, permissions)."""

from __future__ import annotations

import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import Forbidden, NotFound
from app.models import Organization, OrganizationMember, User
from app.models.enums import MemberStatus, OrgMemberRole, OrgVerificationStatus, Role

ORG_PERMISSIONS = {"ISSUE_OFFERS", "CONFIRM_OFFERS", "VERIFY_CREDENTIALS", "REQUEST_CONSENT", "MANAGE_MEMBERS"}
DEFAULT_PERMISSIONS = {
    OrgMemberRole.ADMIN: sorted(ORG_PERMISSIONS),
    OrgMemberRole.HR: ["ISSUE_OFFERS", "CONFIRM_OFFERS", "VERIFY_CREDENTIALS", "REQUEST_CONSENT"],
}


def is_admin(user: User) -> bool:
    return user.role in (Role.VERIFICATION_ADMIN, Role.SUPER_ADMIN)


def get_membership(db: Session, org_id: uuid.UUID, user_id: uuid.UUID) -> OrganizationMember | None:
    return db.execute(
        select(OrganizationMember).where(
            OrganizationMember.organization_id == org_id,
            OrganizationMember.user_id == user_id,
            OrganizationMember.status == MemberStatus.ACTIVE,
        )
    ).scalar_one_or_none()


def user_memberships(db: Session, user_id: uuid.UUID) -> list[OrganizationMember]:
    return list(
        db.execute(
            select(OrganizationMember).where(
                OrganizationMember.user_id == user_id, OrganizationMember.status == MemberStatus.ACTIVE
            )
        ).scalars()
    )


def require_member(db: Session, org_id: uuid.UUID, user: User, permission: str | None = None) -> OrganizationMember:
    """404 for non-members (no organisation enumeration), 403 for missing permission."""
    m = get_membership(db, org_id, user.id)
    if m is None:
        raise NotFound("Organization not found")
    if permission and permission not in (m.permissions or []):
        raise Forbidden(f"Missing organization permission {permission}", code="ORG_PERMISSION_MISSING")
    return m


def org_is_verified(org: Organization) -> bool:
    from app.utils.time import utcnow

    if org.verification_status != OrgVerificationStatus.VERIFIED:
        return False
    return org.verification_expires_at is None or org.verification_expires_at > utcnow()


def effective_org_verification(org: Organization) -> OrgVerificationStatus:
    from app.utils.time import utcnow

    if (
        org.verification_status == OrgVerificationStatus.VERIFIED
        and org.verification_expires_at is not None
        and org.verification_expires_at <= utcnow()
    ):
        return OrgVerificationStatus.EXPIRED
    return org.verification_status
