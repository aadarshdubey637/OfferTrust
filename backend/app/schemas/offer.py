"""Schemas for offers, documents, extraction, verification and compensation."""

from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, EmailStr, Field

from app.models.enums import VerificationStatus
from app.schemas.common import ORM


class CompensationIn(BaseModel):
    """API request body: compensation."""

    currency: str | None = Field(default=None, min_length=3, max_length=3, examples=["INR"])
    annual_ctc: float | None = Field(default=None, ge=0, le=1e11)
    fixed_compensation: float | None = Field(default=None, ge=0, le=1e11)
    variable_compensation: float | None = Field(default=None, ge=0, le=1e11)
    bonus: float | None = Field(default=None, ge=0, le=1e11)
    benefits: list[str] | None = Field(default=None, max_length=30)
    stock_components: dict | None = None
    compensation_metadata: dict | None = None


class OfferCreate(BaseModel):
    """API request body: offer."""

    job_title: str = Field(
        default="Pending extraction", min_length=2, max_length=200, examples=["Senior Software Engineer"]
    )
    organization_id: uuid.UUID | None = None
    claimed_company_name: str | None = Field(default=None, max_length=300)
    candidate_email: EmailStr | None = Field(
        default=None, description="Issuers only: the candidate receiving the offer"
    )
    department: str | None = Field(default=None, max_length=200)
    location: str | None = Field(default=None, max_length=200)
    employment_type: str | None = Field(default=None, max_length=60)
    currency: str | None = Field(default=None, min_length=3, max_length=3)
    offer_reference: str | None = Field(default=None, max_length=120)
    issue_date: date | None = None
    joining_date: date | None = None
    expiry_date: date | None = None
    compensation: CompensationIn | None = None


class OfferUpdate(BaseModel):
    """API request body: offer."""

    job_title: str | None = Field(default=None, min_length=2, max_length=200)
    organization_id: uuid.UUID | None = None
    claimed_company_name: str | None = Field(default=None, max_length=300)
    department: str | None = None
    location: str | None = None
    employment_type: str | None = None
    currency: str | None = Field(default=None, min_length=3, max_length=3)
    offer_reference: str | None = None
    issue_date: date | None = None
    joining_date: date | None = None
    expiry_date: date | None = None
    compensation: CompensationIn | None = None


class OfferAmend(OfferUpdate):
    """API schema: offer amend."""

    reason: str = Field(min_length=5, max_length=500)


class Reason(BaseModel):
    """API schema: reason."""

    reason: str | None = Field(default=None, max_length=500)


class OfferOut(BaseModel):
    """API response: offer."""

    id: uuid.UUID
    offertrust_id: str
    candidate_id: uuid.UUID
    organization_id: uuid.UUID | None
    organization_name: str | None = None
    candidate_name: str | None = None
    claimed_company_name: str | None
    source: str
    job_title: str
    department: str | None
    location: str | None
    employment_type: str | None
    currency: str | None
    offer_reference: str | None
    issue_date: date | None
    joining_date: date | None
    expiry_date: date | None
    current_offer_status: str
    verification_status: str
    version: int
    created_at: datetime
    updated_at: datetime
    viewer_relationship: str
    compensation: dict | None = Field(
        default=None, description="Present only for the candidate or the issuing organization"
    )


class ConfirmRequest(BaseModel):
    """API request body: confirm."""

    result: Literal["CONFIRMED", "DENIED", "CANNOT_CONFIRM"]
    confirmed_fields: dict[str, Any] | None = Field(
        default=None, examples=[{"job_title": "Senior Software Engineer", "offer_reference": "ACME/HR/2026/0042"}]
    )
    reason: str | None = Field(default=None, max_length=1000)
    evidence_references: list[str] = Field(default_factory=list, max_length=20)


class TimelineItem(BaseModel):
    """API schema: timeline item."""

    kind: str
    event_type: str
    previous_state: str | None
    new_state: str | None
    reason: str | None
    actor_id: uuid.UUID | None
    version: int | None
    audit_id: int | None
    created_at: datetime


class CheckOut(BaseModel):
    """API response: check."""

    check_type: str
    result: str
    source: str
    explanation: str | None
    details: dict | None
    checked_at: datetime


class VerificationOut(BaseModel):
    """API response: verification."""

    offer_id: uuid.UUID
    offertrust_id: str
    verification_status: VerificationStatus
    lifecycle_status: str
    checks: list[CheckOut]
    credential_eligible: bool
    credential_ineligibility_reasons: list[str]
    duplicate: dict | None = None


class DocumentOut(ORM):
    """API response: document."""

    id: uuid.UUID
    offer_id: uuid.UUID
    display_name: str | None
    document_hash: str
    file_size: int
    page_count: int
    processing_status: str
    processing_error: str | None
    text_source: str | None
    uploaded_at: datetime


class ExtractedFieldOut(ORM):
    """API response: extracted field."""

    id: uuid.UUID
    field_name: str
    value: str | None
    confidence: float
    source: str
    source_page: int | None
    evidence_ref: str | None
    evidence_text: str | None
    validation_state: str
    candidate_value: str | None
    confirmation_state: str
    confirmed_at: datetime | None


class ExtractionOut(BaseModel):
    """API response: extraction."""

    document: DocumentOut
    fields: list[ExtractedFieldOut]
    needs_confirmation: bool


class FieldDecision(BaseModel):
    """API schema: field decision."""

    field_name: str = Field(max_length=60)
    action: Literal["CONFIRM", "CORRECT", "REJECT"]
    value: str | None = Field(default=None, max_length=500)


class ConfirmExtractionRequest(BaseModel):
    """API request body: confirm extraction."""

    decisions: list[FieldDecision] = Field(default_factory=list, max_length=40)
    confirm_all_remaining: bool = False
