"""Schemas for organizations, members and organization verification."""

from __future__ import annotations

import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.models.enums import OrgMemberRole, OrgVerificationMethod, OrgVerificationStatus
from app.schemas.common import ORM


class OrganizationCreate(BaseModel):
    """API request body: organization."""

    legal_name: str = Field(min_length=2, max_length=300, examples=["Acme Technologies Pvt Ltd"])
    display_name: str | None = Field(default=None, max_length=300, examples=["Acme"])
    official_domain: str | None = Field(default=None, max_length=255, examples=["acme.example"])
    website: str | None = Field(default=None, max_length=500)
    registration_identifier: str | None = Field(default=None, max_length=120)
    industry: str | None = Field(default=None, max_length=120)


class OrganizationOut(ORM):
    """API response: organization."""

    id: uuid.UUID
    legal_name: str
    display_name: str
    official_domain: str | None
    website: str | None
    industry: str | None
    organization_status: str
    verification_status: OrgVerificationStatus
    verification_expires_at: datetime | None
    created_at: datetime


class MemberCreate(BaseModel):
    """API request body: member."""

    email: str = Field(max_length=320)
    role: OrgMemberRole = OrgMemberRole.HR
    permissions: list[str] | None = None


class MemberOut(BaseModel):
    """API response: member."""

    user_id: uuid.UUID
    email: str
    role: OrgMemberRole
    permissions: list[str]
    created_at: datetime


class VerificationSubmit(BaseModel):
    """API schema: verification submit."""

    action: Literal["REQUEST_DOMAIN_CHALLENGE", "CHECK_DOMAIN_CHALLENGE", "SUBMIT_EVIDENCE"]
    evidence_references: list[str] = Field(default_factory=list, max_length=20)
    explanation: str | None = Field(default=None, max_length=1000)


class VerificationRecordOut(ORM):
    """API response: verification record."""

    id: uuid.UUID
    method: OrgVerificationMethod
    verification_status: OrgVerificationStatus
    evidence_references: list
    explanation: str | None
    reviewer_id: uuid.UUID | None
    created_at: datetime


class OrgVerificationOut(BaseModel):
    """API response: org verification."""

    organization_id: uuid.UUID
    verification_status: OrgVerificationStatus
    history: list[VerificationRecordOut]


class OrgDecision(BaseModel):
    """API schema: org decision."""

    status: OrgVerificationStatus
    explanation: str = Field(min_length=10, max_length=1000)
    evidence_references: list[str] = Field(default_factory=list, max_length=20)


class EmployerProfileOut(BaseModel):
    """API response: public Trust Profile of a currently verified employer (no people, pay or fraud data)."""

    display_name: str
    legal_name: str
    domain: str
    verified_since: date
    valid_until: date | None
    offers_issued_bucket: str
    verified_offers_bucket: str
    profile_url: str
    badge_url: str
