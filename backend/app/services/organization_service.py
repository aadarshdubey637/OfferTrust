"""Organization registration, membership, DNS-challenge verification and admin decisions."""

from __future__ import annotations

import re
import uuid
from datetime import timedelta

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import Conflict, Forbidden, NotFound, ValidationFailed
from app.core.permissions import (
    DEFAULT_PERMISSIONS,
    ORG_PERMISSIONS,
    effective_org_verification,
    get_membership,
    require_member,
)
from app.core.security import sha256_hex
from app.integrations.company_verification.domain import CHALLENGE_PREFIX, TXT_PREFIX, get_domain_checker
from app.models import (
    DomainChallenge,
    Organization,
    OrganizationMember,
    OrganizationVerificationRecord,
    User,
)
from app.models.enums import (
    MemberStatus,
    OrgMemberRole,
    OrgVerificationMethod,
    OrgVerificationStatus,
    Role,
)
from app.repositories.common import get_or_404, paginate
from app.services import audit_service, notification_service
from app.utils.ids import new_domain_token
from app.utils.text import normalize_text
from app.utils.time import utcnow

_DOMAIN = re.compile(r"^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$")


def normalize_domain(value: str | None) -> str | None:
    """Reduce a URL or domain to a bare lower-case host name."""
    if not value:
        return None
    v = value.strip().lower().removeprefix("https://").removeprefix("http://").split("/")[0].removeprefix("www.")
    if not _DOMAIN.match(v):
        raise ValidationFailed("Invalid domain", code="INVALID_DOMAIN")
    return v


def create_organization(db: Session, user: User, data: dict) -> Organization:
    """Register an organization; the creator becomes its admin."""
    if user.role not in (Role.HR, Role.COMPANY_ADMIN):
        raise Forbidden("Only HR / company users can register organizations", code="ROLE_FORBIDDEN")
    domain = normalize_domain(data.get("official_domain"))
    org = Organization(
        legal_name=data["legal_name"].strip(),
        display_name=(data.get("display_name") or data["legal_name"]).strip(),
        official_domain=domain,
        website=data.get("website"),
        registration_identifier=data.get("registration_identifier"),
        industry=data.get("industry"),
        verification_status=OrgVerificationStatus.UNVERIFIED,
        created_by=user.id,
        normalized_name=normalize_text(data["legal_name"]),
    )
    db.add(org)
    db.flush()
    db.add(
        OrganizationMember(
            organization_id=org.id,
            user_id=user.id,
            role=OrgMemberRole.ADMIN,
            permissions=DEFAULT_PERMISSIONS[OrgMemberRole.ADMIN],
        )
    )
    # Creator becomes a COMPANY_ADMIN of *their own* org only; the org stays UNVERIFIED until reviewed.
    if user.role == Role.HR:
        user.role = Role.COMPANY_ADMIN
    audit_service.record(db, "ORG_CREATE", actor=user, resource_type="organization", resource_id=org.id)
    db.commit()
    return org


def get_org_or_404(db: Session, org_id: uuid.UUID) -> Organization:
    """Load an organization or raise NotFound."""
    org = db.get(Organization, org_id)
    if org is None:
        raise NotFound("Organization not found")
    return org


def list_organizations(db: Session, user: User, q: str | None, status: str | None, mine: bool, limit: int, offset: int):
    """Organizations the user belongs to (all for admins)."""
    query = select(Organization)
    if mine:
        ids = select(OrganizationMember.organization_id).where(
            OrganizationMember.user_id == user.id, OrganizationMember.status == MemberStatus.ACTIVE
        )
        query = query.where(Organization.id.in_(ids))
    if q:
        like = f"%{q.lower()}%"
        query = query.where(
            or_(func.lower(Organization.display_name).like(like), func.lower(Organization.legal_name).like(like))
        )
    if status:
        query = query.where(Organization.verification_status == OrgVerificationStatus(status))
    return paginate(db, query.order_by(Organization.created_at.desc()), limit, offset)


def add_member(
    db: Session, actor: User, org_id: uuid.UUID, email: str, role: OrgMemberRole, permissions: list[str] | None
) -> OrganizationMember:
    """Add or invite a member with a role and permissions."""
    require_member(db, org_id, actor, "MANAGE_MEMBERS")
    target = db.execute(select(User).where(User.email == email.lower().strip())).scalar_one_or_none()
    if target is None or target.role not in (Role.HR, Role.COMPANY_ADMIN):
        # same message for both cases (no account enumeration); candidates can never become members
        raise ValidationFailed("No eligible HR user with that email", code="MEMBER_NOT_ELIGIBLE")
    perms = permissions if permissions is not None else DEFAULT_PERMISSIONS[role]
    bad = set(perms) - ORG_PERMISSIONS
    if bad:
        raise ValidationFailed(f"Unknown permissions: {sorted(bad)}")
    existing = db.execute(
        select(OrganizationMember).where(
            OrganizationMember.organization_id == org_id, OrganizationMember.user_id == target.id
        )
    ).scalar_one_or_none()
    if existing and existing.status == MemberStatus.ACTIVE:
        raise Conflict("User is already a member", code="ALREADY_MEMBER")
    if existing:
        existing.status, existing.role, existing.permissions = MemberStatus.ACTIVE, role, perms
        member = existing
    else:
        member = OrganizationMember(organization_id=org_id, user_id=target.id, role=role, permissions=perms)
        db.add(member)
    audit_service.record(
        db,
        "ORG_MEMBER_ADD",
        actor=actor,
        resource_type="organization",
        resource_id=org_id,
        metadata={"member_id": str(target.id), "role": role.value},
    )
    notification_service.notify(
        db,
        target.id,
        "ORG_MEMBER_ADDED",
        "You were added to an organization",
        resource_type="organization",
        resource_id=org_id,
    )
    db.commit()
    return member


def list_members(db: Session, actor: User, org_id: uuid.UUID, limit: int, offset: int):
    """Members of an organization visible to its managers."""
    require_member(db, org_id, actor)
    q = (
        select(OrganizationMember, User.email)
        .join(User, User.id == OrganizationMember.user_id)
        .where(OrganizationMember.organization_id == org_id, OrganizationMember.status == MemberStatus.ACTIVE)
        .order_by(OrganizationMember.created_at)
    )
    total = (
        db.scalar(
            select(func.count()).select_from(
                select(OrganizationMember.id)
                .where(OrganizationMember.organization_id == org_id, OrganizationMember.status == MemberStatus.ACTIVE)
                .subquery()
            )
        )
        or 0
    )
    rows = db.execute(q.limit(limit).offset(offset)).all()
    return rows, total


# ---------- verification workflow ----------
def _record(db, org, method, status, *, reviewer=None, explanation=None, evidence=None, token_hash=None):
    rec = OrganizationVerificationRecord(
        organization_id=org.id,
        method=method,
        verification_status=status,
        reviewer_id=reviewer.id if reviewer else None,
        explanation=explanation,
        evidence_references=evidence or [],
        challenge_token_hash=token_hash,
    )
    db.add(rec)
    return rec


def submit_verification(
    db: Session, actor: User, org_id: uuid.UUID, action: str, evidence_references: list[str], explanation: str | None
) -> dict:
    """Org-side steps: request/check a domain challenge or submit manual evidence.

    Members can NEVER set VERIFIED – that is an admin decision (`admin_decide`).
    """
    require_member(db, org_id, actor, "MANAGE_MEMBERS")
    org = get_org_or_404(db, org_id)
    if org.verification_status in (OrgVerificationStatus.SUSPENDED, OrgVerificationStatus.REJECTED):
        raise Forbidden("Organization verification is closed; contact support", code="ORG_VERIFICATION_CLOSED")
    result: dict = {"action": action}
    if action == "REQUEST_DOMAIN_CHALLENGE":
        if not org.official_domain:
            raise ValidationFailed("Organization has no official_domain", code="NO_DOMAIN")
        token = new_domain_token()
        db.add(
            DomainChallenge(
                organization_id=org.id,
                domain=org.official_domain,
                token_hash=sha256_hex(token),
                expires_at=utcnow() + timedelta(days=7),
            )
        )
        _record(
            db,
            org,
            OrgVerificationMethod.DOMAIN_CHALLENGE_REQUESTED,
            OrgVerificationStatus.PENDING,
            token_hash=sha256_hex(token),
        )
        org.verification_status = OrgVerificationStatus.PENDING
        result["dns_record"] = {
            "type": "TXT",
            "name": f"{CHALLENGE_PREFIX}.{org.official_domain}",
            "value": f"{TXT_PREFIX}{token}",
        }
    elif action == "CHECK_DOMAIN_CHALLENGE":
        ch = (
            db.execute(
                select(DomainChallenge)
                .where(DomainChallenge.organization_id == org.id, DomainChallenge.status == "PENDING")
                .order_by(DomainChallenge.created_at.desc())
            )
            .scalars()
            .first()
        )
        if ch is None or ch.expires_at < utcnow():
            raise Conflict("No active domain challenge; request a new one", code="NO_ACTIVE_CHALLENGE")
        records = get_domain_checker().txt_records(ch.domain)
        if records is None:
            result["outcome"] = "LOOKUP_UNAVAILABLE"
        else:
            hashes = {sha256_hex(r.removeprefix(TXT_PREFIX).strip()) for r in records if r.startswith(TXT_PREFIX)}
            if ch.token_hash in hashes:
                ch.status = "PASSED"
                _record(
                    db,
                    org,
                    OrgVerificationMethod.DOMAIN_CHALLENGE_PASSED,
                    OrgVerificationStatus.PENDING,
                    explanation="Domain TXT challenge matched; awaiting reviewer decision",
                    evidence=[f"dns-txt:{CHALLENGE_PREFIX}.{ch.domain}"],
                )
                result["outcome"] = "PASSED_AWAITING_REVIEW"
            else:
                _record(
                    db,
                    org,
                    OrgVerificationMethod.DOMAIN_CHALLENGE_FAILED,
                    OrgVerificationStatus.PENDING,
                    explanation="Challenge TXT record not found",
                )
                result["outcome"] = "NOT_FOUND"
    elif action == "SUBMIT_EVIDENCE":
        if not evidence_references:
            raise ValidationFailed("evidence_references required", code="EVIDENCE_REQUIRED")
        _record(
            db,
            org,
            OrgVerificationMethod.MANUAL_EVIDENCE_SUBMITTED,
            OrgVerificationStatus.PENDING,
            explanation=explanation,
            evidence=evidence_references[:20],
        )
        org.verification_status = OrgVerificationStatus.PENDING
        result["outcome"] = "SUBMITTED_AWAITING_REVIEW"
    else:
        raise ValidationFailed("Unknown action")
    audit_service.record(
        db,
        "ORG_VERIFICATION_SUBMIT",
        actor=actor,
        resource_type="organization",
        resource_id=org.id,
        metadata={"action": action, "outcome": result.get("outcome")},
    )
    db.commit()
    result["verification_status"] = org.verification_status.value
    return result


def verification_history(db: Session, actor: User, org_id: uuid.UUID, admin: bool = False):
    """Verification attempts and decisions for an organization."""
    if not admin:
        require_member(db, org_id, actor)
    org = get_org_or_404(db, org_id)
    recs = (
        db.execute(
            select(OrganizationVerificationRecord)
            .where(OrganizationVerificationRecord.organization_id == org_id)
            .order_by(OrganizationVerificationRecord.created_at.desc())
        )
        .scalars()
        .all()
    )
    return org, recs


def admin_decide(
    db: Session,
    admin: User,
    org_id: uuid.UUID,
    status: OrgVerificationStatus,
    explanation: str,
    evidence_references: list[str],
) -> Organization:
    """Reviewer approves or rejects an organization's verification."""
    org = get_org_or_404(db, org_id)
    if status not in (
        OrgVerificationStatus.VERIFIED,
        OrgVerificationStatus.REJECTED,
        OrgVerificationStatus.SUSPENDED,
        OrgVerificationStatus.PENDING,
    ):
        raise ValidationFailed("Invalid decision status")
    if status == OrgVerificationStatus.VERIFIED:
        proofs = (
            db.scalar(
                select(func.count())
                .select_from(OrganizationVerificationRecord)
                .where(
                    OrganizationVerificationRecord.organization_id == org.id,
                    OrganizationVerificationRecord.method.in_(
                        [OrgVerificationMethod.DOMAIN_CHALLENGE_PASSED, OrgVerificationMethod.MANUAL_EVIDENCE_SUBMITTED]
                    ),
                )
            )
            or 0
        )
        if not proofs and not evidence_references:
            raise ValidationFailed(
                "Verification needs domain proof, submitted evidence, or reviewer evidence", code="EVIDENCE_REQUIRED"
            )
        org.verification_expires_at = utcnow() + timedelta(days=get_settings().organization_verification_ttl_days)
    prev = org.verification_status
    org.verification_status = status
    _record(
        db,
        org,
        OrgVerificationMethod.MANUAL_REVIEW,
        status,
        reviewer=admin,
        explanation=explanation,
        evidence=evidence_references,
    )
    audit_service.record(
        db,
        "ORG_VERIFICATION_DECISION",
        actor=admin,
        resource_type="organization",
        resource_id=org.id,
        metadata={"from": prev.value, "to": status.value},
    )
    for m in db.execute(
        select(OrganizationMember).where(
            OrganizationMember.organization_id == org.id, OrganizationMember.status == MemberStatus.ACTIVE
        )
    ).scalars():
        notification_service.notify(
            db,
            m.user_id,
            "ORG_VERIFICATION",
            f"Organization verification: {status.value}",
            resource_type="organization",
            resource_id=org.id,
        )
    db.commit()
    _reevaluate_org_offers(db, org)
    return org


def _reevaluate_org_offers(db: Session, org: Organization) -> None:
    from app.models import Offer
    from app.services import verification_service

    ids = db.execute(select(Offer.id).where(Offer.organization_id == org.id)).scalars().all()
    for oid in ids:
        offer = get_or_404(db, Offer, oid)
        verification_service.run_verification(db, offer, actor=None, reason="Organization verification changed")
    db.commit()


def expire_stale_verifications(db: Session) -> int:
    """Housekeeping: mark expired verifications (call from a scheduled task)."""
    n = 0
    for org in db.execute(
        select(Organization).where(
            Organization.verification_status == OrgVerificationStatus.VERIFIED,
            Organization.verification_expires_at < utcnow(),
        )
    ).scalars():
        org.verification_status = OrgVerificationStatus.EXPIRED
        _record(
            db,
            org,
            OrgVerificationMethod.SYSTEM_EXPIRY,
            OrgVerificationStatus.EXPIRED,
            explanation="Verification period elapsed",
        )
        n += 1
    db.commit()
    return n


def public_view(org: Organization) -> dict:
    """Public-safe organization projection."""
    return {
        "id": org.id,
        "display_name": org.display_name,
        "official_domain": org.official_domain,
        "industry": org.industry,
        "verification_status": effective_org_verification(org).value,
    }


def membership_of(db: Session, org_id: uuid.UUID, user: User):
    """The user's membership of the organization, or None."""
    return get_membership(db, org_id, user.id)
