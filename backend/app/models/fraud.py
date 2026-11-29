"""Fraud report, evidence, investigation, decision, appeal and signal tables."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import Boolean, ForeignKey, Integer, String, Text, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base, JSONType, TimestampMixin, UTCDateTime, enum_col, uuid_pk
from app.models.enums import (
    AppealStatus,
    CaseStatus,
    DecisionType,
    FraudCategory,
    ReportStatus,
    SignalConfidence,
    SignalStatus,
)
from app.utils.time import utcnow


class FraudReport(Base, TimestampMixin):
    """Database table: fraud report."""

    __tablename__ = "fraud_reports"
    id: Mapped[uuid.UUID] = uuid_pk()
    reporter_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id"), index=True)
    category: Mapped[FraudCategory] = mapped_column(enum_col(FraudCategory), index=True)
    status: Mapped[ReportStatus] = mapped_column(enum_col(ReportStatus), default=ReportStatus.SUBMITTED, index=True)
    description: Mapped[str] = mapped_column(Text)
    reported_org_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("organizations.id"), index=True)
    reported_offer_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("offers.id"), index=True)
    reported_entity_label: Mapped[str | None] = mapped_column(String(300))  # free-text, private
    contact_hash: Mapped[str | None] = mapped_column(String(64), index=True)  # HMAC of reported contact (never exposed)
    triage_note: Mapped[str | None] = mapped_column(Text)


class FraudEvidence(Base):
    """Database table: fraud evidence."""

    __tablename__ = "fraud_evidence"
    id: Mapped[uuid.UUID] = uuid_pk()
    report_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("fraud_reports.id"), index=True)
    case_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("investigation_cases.id"), index=True)
    submitted_by: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id"))
    kind: Mapped[str] = mapped_column(
        String(40)
    )  # SCREENSHOT_REFERENCE | MESSAGE_TEXT | URL | DOCUMENT_REFERENCE | NOTE
    description: Mapped[str] = mapped_column(Text)
    content: Mapped[str | None] = mapped_column(Text)
    content_hash: Mapped[str | None] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class InvestigationCase(Base, TimestampMixin):
    """Database table: investigation case."""

    __tablename__ = "investigation_cases"
    id: Mapped[uuid.UUID] = uuid_pk()
    case_number: Mapped[str] = mapped_column(String(32), unique=True, index=True)
    report_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("fraud_reports.id"), unique=True)
    status: Mapped[CaseStatus] = mapped_column(enum_col(CaseStatus), default=CaseStatus.OPEN, index=True)
    assigned_to: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("users.id"), index=True)
    opened_by: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id"))
    closed_at: Mapped[datetime | None] = mapped_column(UTCDateTime)


class InvestigationEvent(Base):
    """Timeline + reviewer notes (append-only by convention)."""

    __tablename__ = "investigation_events"
    id: Mapped[uuid.UUID] = uuid_pk()
    case_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("investigation_cases.id"), index=True)
    actor_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("users.id"))
    event_type: Mapped[str] = mapped_column(String(40))
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class InvestigationDecision(Base):
    """Database table: investigation decision."""

    __tablename__ = "investigation_decisions"
    id: Mapped[uuid.UUID] = uuid_pk()
    case_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("investigation_cases.id"), index=True)
    decided_by: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id"))
    decision: Mapped[DecisionType] = mapped_column(enum_col(DecisionType))
    reason: Mapped[str] = mapped_column(Text)
    evidence_ids: Mapped[list] = mapped_column(JSONType, default=list)
    flag_applied: Mapped[bool] = mapped_column(Boolean, default=False)
    review_due_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    superseded: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)


class Appeal(Base):
    """Database table: appeal."""

    __tablename__ = "appeals"
    id: Mapped[uuid.UUID] = uuid_pk()
    case_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("investigation_cases.id"), index=True)
    decision_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("investigation_decisions.id"))
    appellant_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("users.id"), index=True)
    grounds: Mapped[str] = mapped_column(Text)
    status: Mapped[AppealStatus] = mapped_column(enum_col(AppealStatus), default=AppealStatus.SUBMITTED, index=True)
    reviewer_id: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("users.id"))
    decision_reason: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    decided_at: Mapped[datetime | None] = mapped_column(UTCDateTime)


class EntityFlag(Base):
    """Evidence-backed flag created ONLY by a human investigation decision; never public."""

    __tablename__ = "entity_flags"
    id: Mapped[uuid.UUID] = uuid_pk()
    entity_type: Mapped[str] = mapped_column(String(20), index=True)  # ORGANIZATION | OFFER | CONTACT
    entity_ref: Mapped[str] = mapped_column(String(120), index=True)
    case_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("investigation_cases.id"))
    decision_id: Mapped[uuid.UUID] = mapped_column(Uuid, ForeignKey("investigation_decisions.id"))
    reason: Mapped[str] = mapped_column(Text)
    active: Mapped[bool] = mapped_column(Boolean, default=True, index=True)
    review_due_at: Mapped[datetime | None] = mapped_column(UTCDateTime)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utcnow)
    deactivated_at: Mapped[datetime | None] = mapped_column(UTCDateTime)


class FraudIntelligenceSignal(Base, TimestampMixin):
    """Database table: fraud intelligence signal."""

    __tablename__ = "fraud_intelligence_signals"
    id: Mapped[uuid.UUID] = uuid_pk()
    signal_type: Mapped[str] = mapped_column(String(50), index=True)
    subject_kind: Mapped[str] = mapped_column(String(20))  # ORGANIZATION | FINGERPRINT | CONTACT
    subject_key: Mapped[str] = mapped_column(String(80), index=True)  # org id or pseudonymous hash prefix
    confidence: Mapped[SignalConfidence] = mapped_column(enum_col(SignalConfidence))
    occurrences: Mapped[int] = mapped_column(Integer, default=1)
    independent_sources: Mapped[int] = mapped_column(Integer, default=1)
    explanation: Mapped[str] = mapped_column(Text)
    status: Mapped[SignalStatus] = mapped_column(enum_col(SignalStatus), default=SignalStatus.OPEN, index=True)
    reviewed_by: Mapped[uuid.UUID | None] = mapped_column(Uuid, ForeignKey("users.id"))
