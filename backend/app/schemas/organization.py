from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.models.enums import OrgMemberRole, OrgVerificationMethod, OrgVerificationStatus
from app.schemas.common import ORM


class OrganizationCreate(BaseModel):
    legal_name: str = Field(min_length=2, max_length=300, examples=["Acme Technologies Pvt Ltd"])
    display_name: str | None = Field(default=None, max_length=300, examples=["Acme"])
    official_domain: str | None = Field(default=None, max_length=255, examples=["acme.example"])
    website: str | None = Field(default=None, max_length=500)
    registration_identifier: str | None = Field(default=None, max_length=120)
    industry: str | None = Field(default=None, max_length=120)


class OrganizationOut(ORM):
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
    email: str = Field(max_length=320)
    role: OrgMemberRole = OrgMemberRole.HR
    permissions: list[str] | None = None


class MemberOut(BaseModel):
    user_id: uuid.UUID
    email: str
    role: OrgMemberRole
    permissions: list[str]
    created_at: datetime


class VerificationSubmit(BaseModel):
    action: Literal["REQUEST_DOMAIN_CHALLENGE", "CHECK_DOMAIN_CHALLENGE", "SUBMIT_EVIDENCE"]
    evidence_references: list[str] = Field(default_factory=list, max_length=20)
    explanation: str | None = Field(default=None, max_length=1000)


class VerificationRecordOut(ORM):
    id: uuid.UUID
    method: OrgVerificationMethod
    verification_status: OrgVerificationStatus
    evidence_references: list
    explanation: str | None
    reviewer_id: uuid.UUID | None
    created_at: datetime


class OrgVerificationOut(BaseModel):
    organization_id: uuid.UUID
    verification_status: OrgVerificationStatus
    history: list[VerificationRecordOut]


class OrgDecision(BaseModel):
    status: OrgVerificationStatus
    explanation: str = Field(min_length=10, max_length=1000)
    evidence_references: list[str] = Field(default_factory=list, max_length=20)
