from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.models.enums import (
    AppealStatus,
    CaseStatus,
    DecisionType,
    FraudCategory,
    ReportStatus,
    SignalConfidence,
    SignalStatus,
)
from app.schemas.common import ORM


class ReportCreate(BaseModel):
    category: FraudCategory
    description: str = Field(min_length=20, max_length=4000)
    reported_organization_id: uuid.UUID | None = None
    offer_reference: str | None = Field(default=None, max_length=40, description="OT-... or OTC-... reference")
    reported_entity_label: str | None = Field(default=None, max_length=300)
    reported_contact: str | None = Field(default=None, max_length=200, description="Stored only as a keyed hash")


class ReportOut(ORM):
    id: uuid.UUID
    category: FraudCategory
    status: ReportStatus
    description: str
    reported_org_id: uuid.UUID | None
    reported_offer_id: uuid.UUID | None
    reported_entity_label: str | None
    created_at: datetime
    updated_at: datetime


class EvidenceIn(BaseModel):
    kind: str = Field(examples=["MESSAGE_TEXT"])
    description: str = Field(min_length=3, max_length=2000)
    content: str | None = Field(default=None, max_length=10000)


class EvidenceOut(ORM):
    id: uuid.UUID
    report_id: uuid.UUID
    kind: str
    description: str
    content: str | None
    content_hash: str | None
    submitted_by: uuid.UUID
    created_at: datetime


class ReportDetail(BaseModel):
    report: ReportOut
    evidence: list[EvidenceOut]


class Triage(BaseModel):
    status: ReportStatus
    note: str | None = Field(default=None, max_length=1000)


class CaseOpen(BaseModel):
    report_id: uuid.UUID
    assignee_id: uuid.UUID | None = None


class CaseOut(ORM):
    id: uuid.UUID
    case_number: str
    report_id: uuid.UUID
    status: CaseStatus
    assigned_to: uuid.UUID | None
    created_at: datetime
    closed_at: datetime | None


class TimelineEventOut(ORM):
    id: uuid.UUID
    actor_id: uuid.UUID | None
    event_type: str
    note: str | None
    created_at: datetime


class FlagTarget(BaseModel):
    entity_type: Literal["USER", "ORGANIZATION"]
    entity_id: uuid.UUID


class DecisionIn(BaseModel):
    flag_targets: list[FlagTarget] = Field(default_factory=list, max_length=10,
                                           description="Accounts/organizations to flag. Must be tied to this case; VERIFIED_ISSUE only.")
    decision: DecisionType
    reason: str = Field(min_length=20, max_length=3000)
    evidence_ids: list[uuid.UUID] = Field(default_factory=list)


class DecisionOut(ORM):
    id: uuid.UUID
    case_id: uuid.UUID
    decided_by: uuid.UUID
    decision: DecisionType
    reason: str
    evidence_ids: list
    flag_applied: bool
    review_due_at: datetime | None
    superseded: bool
    created_at: datetime


class AppealIn(BaseModel):
    grounds: str = Field(min_length=20, max_length=3000)


class AppealOut(ORM):
    id: uuid.UUID
    case_id: uuid.UUID
    decision_id: uuid.UUID
    appellant_id: uuid.UUID
    grounds: str
    status: AppealStatus
    reviewer_id: uuid.UUID | None
    decision_reason: str | None
    created_at: datetime
    decided_at: datetime | None


class AppealDecision(BaseModel):
    outcome: AppealStatus
    reason: str = Field(min_length=20, max_length=3000)


class CaseDetail(BaseModel):
    case: CaseOut
    report: ReportOut
    evidence: list[EvidenceOut]
    timeline: list[TimelineEventOut]
    decisions: list[DecisionOut]
    appeals: list[AppealOut]


class NoteIn(BaseModel):
    note: str = Field(min_length=3, max_length=3000)


class FlagOut(ORM):
    id: uuid.UUID
    entity_type: str
    entity_ref: str
    case_id: uuid.UUID
    decision_id: uuid.UUID
    reason: str
    active: bool
    review_due_at: datetime | None
    created_at: datetime
    deactivated_at: datetime | None


class FlagRenew(BaseModel):
    reason: str = Field(min_length=20, max_length=2000)


class SignalOut(ORM):
    id: uuid.UUID
    signal_type: str
    subject_kind: str
    subject_key: str
    confidence: SignalConfidence
    occurrences: int
    independent_sources: int
    explanation: str
    status: SignalStatus
    updated_at: datetime


class SignalReview(BaseModel):
    status: SignalStatus
