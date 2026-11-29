"""Offer, version, document, extraction, fingerprint, verification-check and issuer-confirmation tables."""

from __future__ import annotations

import uuid
from datetime import date, datetime

from sqlalchemy import (
    BigInteger,
    Boolean,
    Date,
    Float,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    Uuid,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, JSONType, TimestampMixin, UTCDateTime, enum_col, uuid_pk
from app.models.enums import (
    CheckResult,
    CheckType,
    ConfirmationState,
    DocumentStatus,
    FieldValidationState,
    LifecycleEventType,
    OfferSource,
    OfferStatus,
    VerificationStatus,
)
from app.utils.time import utcnow


class Offer(Base, TimestampMixin):
    """Database table: offer."""

    __tablename__ = "offers"
    id: Mapped[uuid.UUID] = uuid_pk()
    offertrust_id: Mapped[str] = mapped_column(String(32), unique=True, index=True)
    candidate_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id"), index=True)
    organization_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("organizations.id"), index=True)
    claimed_company_name: Mapped[str | None] = mapped_column(String(300))
    source: Mapped[OfferSource] = mapped_column(enum_col(OfferSource))
    job_title: Mapped[str] = mapped_column(String(200))
    department: Mapped[str | None] = mapped_column(String(200))
    location: Mapped[str | None] = mapped_column(String(200))
    employment_type: Mapped[str | None] = mapped_column(String(60))
    currency: Mapped[str | None] = mapped_column(String(3))
    offer_reference: Mapped[str | None] = mapped_column(String(120), index=True)
    issue_date: Mapped[date | None] = mapped_column(Date)
    joining_date: Mapped[date | None] = mapped_column(Date)
    expiry_date: Mapped[date | None] = mapped_column(Date)
    current_offer_status: Mapped[OfferStatus] = mapped_column(
        enum_col(OfferStatus), default=OfferStatus.OFFERED, index=True
    )
    verification_status: Mapped[VerificationStatus] = mapped_column(
        enum_col(VerificationStatus), default=VerificationStatus.PENDING, index=True
    )
    version: Mapped[int] = mapped_column(Integer, default=1)
    created_by: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id"))
    record_hash: Mapped[str | None] = mapped_column(String(64))
    # {"DUPLICATE": {"by": uuid, "at": iso, "reason": str}} – reviewer-acknowledged warning types
    review_overrides: Mapped[dict] = mapped_column(JSONType, default=dict)


class OfferCompensation(Base):
    """Separate, access-restricted table (never returned by general offer endpoints)."""

    __tablename__ = "offer_compensation"
    offer_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("offers.id", ondelete="CASCADE"), primary_key=True)
    currency: Mapped[str | None] = mapped_column(String(3))
    annual_ctc: Mapped[float | None] = mapped_column(Numeric(14, 2, asdecimal=False))
    fixed_compensation: Mapped[float | None] = mapped_column(Numeric(14, 2, asdecimal=False))
    variable_compensation: Mapped[float | None] = mapped_column(Numeric(14, 2, asdecimal=False))
    bonus: Mapped[float | None] = mapped_column(Numeric(14, 2, asdecimal=False))
    benefits: Mapped[list] = mapped_column(JSONType, default=list)
    stock_components: Mapped[dict | None] = mapped_column(JSONType)
    compensation_metadata: Mapped[dict | None] = mapped_column(JSONType)
    updated_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, onupdate=utcnow)


class OfferVersion(Base):
    """Database table: offer version."""

    __tablename__ = "offer_versions"
    __table_args__ = (UniqueConstraint("offer_id", "version", name="uq_offer_version"),)
    id: Mapped[uuid.UUID] = uuid_pk()
    offer_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("offers.id"), index=True)
    version: Mapped[int] = mapped_column(Integer)
    snapshot: Mapped[dict] = mapped_column(JSONType)
    record_hash: Mapped[str] = mapped_column(String(64))
    reason: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class OfferDocument(Base):
    """Database table: offer document."""

    __tablename__ = "offer_documents"
    id: Mapped[uuid.UUID] = uuid_pk()
    offer_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("offers.id"), index=True)
    storage_object_id: Mapped[str] = mapped_column(String(64), unique=True)  # random; never the user filename
    display_name: Mapped[str | None] = mapped_column(String(120))  # sanitised label only
    document_hash: Mapped[str] = mapped_column(String(64), index=True)
    file_size: Mapped[int] = mapped_column(Integer)
    page_count: Mapped[int] = mapped_column(Integer)
    mime_type: Mapped[str] = mapped_column(String(80), default="application/pdf")
    processing_status: Mapped[DocumentStatus] = mapped_column(
        enum_col(DocumentStatus), default=DocumentStatus.STORED, index=True
    )
    processing_error: Mapped[str | None] = mapped_column(String(300))
    processing_attempts: Mapped[int] = mapped_column(Integer, default=0)
    text_source: Mapped[str | None] = mapped_column(String(20))  # TEXT_LAYER | OCR | NONE
    scan_result: Mapped[str | None] = mapped_column(String(30))
    # {"injection_hits": [...], "ocr_confidence": f, "text_chars": n, "ai_notes": [...]} - no document text
    analysis: Mapped[dict | None] = mapped_column(JSONType)
    uploaded_by: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id"))
    uploaded_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class ExtractedOfferField(Base):
    """Database table: extracted offer field."""

    __tablename__ = "extracted_offer_fields"
    __table_args__ = (UniqueConstraint("document_id", "field_name", name="uq_doc_field"),)
    id: Mapped[uuid.UUID] = uuid_pk()
    document_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("offer_documents.id"), index=True)
    offer_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("offers.id"), index=True)
    field_name: Mapped[str] = mapped_column(String(60))
    value: Mapped[str | None] = mapped_column(Text)  # ORIGINAL extracted value – never overwritten
    confidence: Mapped[float] = mapped_column(Float)
    source: Mapped[str] = mapped_column(String(20))  # RULE | AI | OCR
    source_page: Mapped[int | None] = mapped_column(Integer)
    evidence_ref: Mapped[str | None] = mapped_column(String(80))
    evidence_text: Mapped[str | None] = mapped_column(String(300))
    validation_state: Mapped[FieldValidationState] = mapped_column(enum_col(FieldValidationState))
    candidate_value: Mapped[str | None] = mapped_column(Text)  # candidate correction, kept separately
    confirmation_state: Mapped[ConfirmationState] = mapped_column(
        enum_col(ConfirmationState), default=ConfirmationState.PENDING
    )
    confirmed_at: Mapped[datetime | None] = mapped_column(UTCDateTime)


class OfferFingerprint(Base):
    """Database table: offer fingerprint."""

    __tablename__ = "offer_fingerprints"
    id: Mapped[uuid.UUID] = uuid_pk()
    offer_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("offers.id"), index=True)
    document_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("offer_documents.id"), unique=True)
    exact_sha256: Mapped[str] = mapped_column(String(64), index=True)
    normalized_text_sha256: Mapped[str | None] = mapped_column(String(64), index=True)
    simhash: Mapped[int | None] = mapped_column(BigInteger().with_variant(Integer, "sqlite"))  # signed 64-bit
    skeleton_sha256: Mapped[str | None] = mapped_column(String(64), index=True)
    skeleton_simhash: Mapped[int | None] = mapped_column(BigInteger().with_variant(Integer, "sqlite"))  # numbers masked
    algorithm: Mapped[str] = mapped_column(String(40))
    algorithm_version: Mapped[str] = mapped_column(String(40))
    token_count: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class OfferVerificationCheck(Base):
    """Database table: offer verification check."""

    __tablename__ = "offer_verification_checks"
    id: Mapped[uuid.UUID] = uuid_pk()
    offer_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("offers.id"), index=True)
    check_type: Mapped[CheckType] = mapped_column(enum_col(CheckType), index=True)
    result: Mapped[CheckResult] = mapped_column(enum_col(CheckResult))
    source: Mapped[str] = mapped_column(String(20), default="RULE")  # RULE | ISSUER | AI | SYSTEM
    explanation: Mapped[str | None] = mapped_column(Text)
    details: Mapped[dict | None] = mapped_column(JSONType)
    is_current: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    run_id: Mapped[uuid.UUID] = mapped_column(Uuid)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class OfferVerificationEvent(Base):
    """Append-only (enforced by ORM listener + DB trigger on PostgreSQL)."""

    __tablename__ = "offer_verification_events"
    id: Mapped[uuid.UUID] = uuid_pk()
    offer_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("offers.id"), index=True)
    event_type: Mapped[str] = mapped_column(String(40))
    previous_status: Mapped[str | None] = mapped_column(String(40))
    new_status: Mapped[str | None] = mapped_column(String(40))
    actor_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("users.id"))
    actor_type: Mapped[str] = mapped_column(String(10), default="SYSTEM")  # USER | SYSTEM
    organization_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("organizations.id"))
    reason: Mapped[str | None] = mapped_column(Text)
    evidence: Mapped[dict | None] = mapped_column(JSONType)
    audit_id: Mapped[int | None] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, index=True)


class OfferLifecycleEvent(Base):
    """Append-only offer lifecycle registry."""

    __tablename__ = "offer_lifecycle_events"
    id: Mapped[uuid.UUID] = uuid_pk()
    offer_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("offers.id"), index=True)
    event_type: Mapped[LifecycleEventType] = mapped_column(enum_col(LifecycleEventType))
    actor_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("users.id"))
    organization_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("organizations.id"))
    previous_state: Mapped[str | None] = mapped_column(String(40))
    new_state: Mapped[str] = mapped_column(String(40))
    reason: Mapped[str | None] = mapped_column(Text)
    evidence_ref: Mapped[str | None] = mapped_column(String(200))
    version: Mapped[int] = mapped_column(Integer, default=1)
    audit_id: Mapped[int | None] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow, index=True)


class IssuerConfirmation(Base):
    """Database table: issuer confirmation."""

    __tablename__ = "issuer_confirmations"
    id: Mapped[uuid.UUID] = uuid_pk()
    offer_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("offers.id"), index=True)
    organization_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("organizations.id"), index=True)
    member_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id"))
    offer_version: Mapped[int] = mapped_column(Integer)
    result: Mapped[str] = mapped_column(String(20))  # CONFIRMED | DENIED | CANNOT_CONFIRM
    confirmed_fields: Mapped[dict | None] = mapped_column(JSONType)
    evidence: Mapped[dict | None] = mapped_column(JSONType)
    reason: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
