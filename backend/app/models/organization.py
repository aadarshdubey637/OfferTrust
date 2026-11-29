"""Organization, membership and organization-verification tables."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import ForeignKey, String, Text, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, JSONType, TimestampMixin, UTCDateTime, enum_col, uuid_pk
from app.models.enums import (
    MemberStatus,
    OrganizationStatus,
    OrgMemberRole,
    OrgVerificationMethod,
    OrgVerificationStatus,
)
from app.utils.time import utcnow


class Organization(Base, TimestampMixin):
    """Database table: organization."""

    __tablename__ = "organizations"
    id: Mapped[uuid.UUID] = uuid_pk()
    legal_name: Mapped[str] = mapped_column(String(300), index=True)
    display_name: Mapped[str] = mapped_column(String(300))
    official_domain: Mapped[str | None] = mapped_column(String(255), index=True)
    website: Mapped[str | None] = mapped_column(String(500))
    registration_identifier: Mapped[str | None] = mapped_column(String(120))
    industry: Mapped[str | None] = mapped_column(String(120))
    organization_status: Mapped[OrganizationStatus] = mapped_column(
        enum_col(OrganizationStatus), default=OrganizationStatus.ACTIVE
    )
    verification_status: Mapped[OrgVerificationStatus] = mapped_column(
        enum_col(OrgVerificationStatus), default=OrgVerificationStatus.UNVERIFIED, index=True
    )
    verification_expires_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    created_by: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id"))
    normalized_name: Mapped[str] = mapped_column(String(300), index=True, default="")


class OrganizationMember(Base):
    """Database table: organization member."""

    __tablename__ = "organization_members"
    __table_args__ = (UniqueConstraint("organization_id", "user_id", name="uq_org_member"),)
    id: Mapped[uuid.UUID] = uuid_pk()
    organization_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("organizations.id"), index=True)
    user_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id"), index=True)
    role: Mapped[OrgMemberRole] = mapped_column(enum_col(OrgMemberRole))
    status: Mapped[MemberStatus] = mapped_column(enum_col(MemberStatus), default=MemberStatus.ACTIVE)
    permissions: Mapped[list] = mapped_column(JSONType, default=list)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class OrganizationVerificationRecord(Base):
    """Database table: organization verification record."""

    __tablename__ = "organization_verification_records"
    id: Mapped[uuid.UUID] = uuid_pk()
    organization_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("organizations.id"), index=True)
    method: Mapped[OrgVerificationMethod] = mapped_column(enum_col(OrgVerificationMethod))
    verification_status: Mapped[OrgVerificationStatus] = mapped_column(enum_col(OrgVerificationStatus))
    evidence_references: Mapped[list] = mapped_column(JSONType, default=list)
    reviewer_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("users.id"))
    explanation: Mapped[str | None] = mapped_column(Text)
    challenge_token_hash: Mapped[str | None] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, index=True)
