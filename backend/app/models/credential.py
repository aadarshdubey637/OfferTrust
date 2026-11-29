"""Credential, signature, revocation, consent and verification-request tables."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import ForeignKey, Integer, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, JSONType, UTCDateTime, enum_col, uuid_pk
from app.models.enums import (
    ConsentStatus,
    CredentialStatus,
)
from app.utils.time import utcnow


class OfferCredential(Base):
    """Database table: offer credential."""

    __tablename__ = "offer_credentials"
    id: Mapped[uuid.UUID] = uuid_pk()
    credential_id: Mapped[str] = mapped_column(String(40), unique=True, index=True)
    offer_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("offers.id"), index=True)
    organization_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("organizations.id"), index=True)
    offer_version: Mapped[int] = mapped_column(Integer)
    status: Mapped[CredentialStatus] = mapped_column(
        enum_col(CredentialStatus), default=CredentialStatus.ACTIVE, index=True
    )
    payload: Mapped[dict] = mapped_column(JSONType)  # the signed, public-safe credential body
    record_hash: Mapped[str] = mapped_column(String(64))
    document_hash: Mapped[str | None] = mapped_column(String(64))
    verification_level: Mapped[str] = mapped_column(String(40))
    issued_by: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id"))
    supersedes_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("offer_credentials.id"))
    issued_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(UTCDateTime)


class CredentialSignature(Base):
    """Database table: credential signature."""

    __tablename__ = "credential_signatures"
    id: Mapped[uuid.UUID] = uuid_pk()
    credential_pk: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("offer_credentials.id"), unique=True)
    algorithm: Mapped[str] = mapped_column(String(20), default="Ed25519")
    key_id: Mapped[str] = mapped_column(String(80), index=True)
    public_key: Mapped[str] = mapped_column(String(100))
    signature: Mapped[str] = mapped_column(String(200))
    signed_payload_hash: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class CredentialRevocation(Base):
    """Database table: credential revocation."""

    __tablename__ = "credential_revocations"
    id: Mapped[uuid.UUID] = uuid_pk()
    credential_pk: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("offer_credentials.id"), index=True)
    reason_code: Mapped[str] = mapped_column(String(40))
    reason: Mapped[str | None] = mapped_column(Text)
    revoked_by: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("users.id"))  # NULL = system
    revoked_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class ConsentGrant(Base):
    """Database table: consent grant."""

    __tablename__ = "consent_grants"
    id: Mapped[uuid.UUID] = uuid_pk()
    offer_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("offers.id"), index=True)  # NULL = all offers
    scope: Mapped[str] = mapped_column(String(12), default="OFFER")  # OFFER | ALL_OFFERS
    candidate_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id"), index=True)
    grantee_org_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("organizations.id"), index=True)
    grantee_user_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id"), index=True)
    permissions: Mapped[list] = mapped_column(JSONType)
    purpose: Mapped[str] = mapped_column(Text)
    status: Mapped[ConsentStatus] = mapped_column(enum_col(ConsentStatus), index=True)
    initiated_by: Mapped[str] = mapped_column(String(12))  # HR | CANDIDATE
    requested_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    decided_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    expires_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    revoked_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    revoked_reason: Mapped[str | None] = mapped_column(Text)


class ConsentAccessLog(Base):
    """Database table: consent access log."""

    __tablename__ = "consent_access_logs"
    id: Mapped[uuid.UUID] = uuid_pk()
    consent_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("consent_grants.id"), index=True)
    accessor_user_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id"))
    organization_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("organizations.id"))
    offer_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("offers.id"), index=True)
    permissions_used: Mapped[list] = mapped_column(JSONType)
    outcome: Mapped[str] = mapped_column(String(20))  # ALLOWED | DENIED
    reason: Mapped[str | None] = mapped_column(String(120))
    request_id: Mapped[str | None] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, index=True)


class VerificationRequest(Base):
    """Database table: verification request."""

    __tablename__ = "verification_requests"
    id: Mapped[uuid.UUID] = uuid_pk()
    verifier_user_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("users.id"), index=True)
    verifier_org_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("organizations.id"), index=True)
    credential_ref: Mapped[str] = mapped_column(String(60), index=True)
    offer_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("offers.id"))
    context: Mapped[str | None] = mapped_column(String(60))
    requested_claims: Mapped[list] = mapped_column(JSONType)
    granted_claims: Mapped[list] = mapped_column(JSONType)
    denied_claims: Mapped[dict] = mapped_column(JSONType)
    outcome: Mapped[str] = mapped_column(String(30))
    request_id: Mapped[str | None] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, index=True)
