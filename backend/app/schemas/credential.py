"""Schemas for credentials, consent and claim verification."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.models.enums import ConsentPermission, ConsentStatus
from app.schemas.common import ORM


class PublicCredentialOut(BaseModel):
    """API response: public credential."""

    credential_id: str
    valid: bool
    issuer_name: str
    issuer_verification_state: str
    offer_validity: str
    integrity_state: str
    credential_status: str
    revocation_state: str
    issued_at: datetime
    expires_at: datetime
    verification_level: str
    disclaimer: str


class PublicVerifyRequest(BaseModel):
    """API request body: public verify."""

    credential_id: str = Field(min_length=8, max_length=40)


class RevokeRequest(BaseModel):
    """API request body: revoke."""

    reason_code: Literal["ISSUER_REQUEST", "CANDIDATE_REQUEST", "ERROR", "FRAUD", "OTHER"] = "OTHER"
    reason: str | None = Field(default=None, max_length=500)


class CredentialStatusOut(BaseModel):
    """API response: credential status."""

    credential_id: str
    credential_status: str
    valid: bool
    signature_valid: bool
    issuer_verification_state: str
    offer_validity: str
    integrity_state: str
    expires_at: datetime
    supersedes: bool


class CredentialOut(BaseModel):
    """API response: credential."""

    credential: dict
    signature: dict
    disclaimer: str


class CredentialIssued(BaseModel):
    """API schema: credential issued."""

    credential_id: str
    verification_level: str
    issued_at: datetime
    expires_at: datetime
    verification_url: str


class VerifyRequest(BaseModel):
    """API request body: verify."""

    credential_id: str = Field(min_length=8, max_length=40)
    requested_claims: list[str] = Field(
        min_length=1, max_length=12, examples=[["ISSUER", "OFFER_STATUS", "DOCUMENT_INTEGRITY"]]
    )
    verification_context: str = Field(examples=["recruitment"])
    organization_id: uuid.UUID | None = Field(
        default=None, description="Needed only if you belong to several organizations"
    )


class VerifyResponse(BaseModel):
    """API schema: verify response."""

    request_id: uuid.UUID
    credential_id: str
    context: str
    claims: dict
    denied_claims: dict[str, str]
    evaluated_at: datetime


class VerificationRequestOut(ORM):
    """API response: verification request."""

    id: uuid.UUID
    verifier_org_id: uuid.UUID | None
    credential_ref: str
    context: str | None
    requested_claims: list
    granted_claims: list
    denied_claims: dict
    outcome: str
    created_at: datetime


class ConsentRequestIn(BaseModel):
    """API request body: consent request."""

    offer_reference: str = Field(
        min_length=6, max_length=40, description="Credential ID (OTC-...) or OfferTrust ID (OT-...)"
    )
    permissions: list[ConsentPermission] = Field(min_length=1)
    purpose: str = Field(
        min_length=10, max_length=500, examples=["Pre-employment offer verification for hiring decision"]
    )
    expires_in_days: int = Field(default=30, ge=1, le=365)
    organization_id: uuid.UUID | None = None


class CandidateConsentRequestIn(BaseModel):
    """API request body: candidate consent request."""

    candidate_email: str = Field(max_length=320)
    permissions: list[ConsentPermission] = Field(
        min_length=1, examples=[["VIEW_OFFER_EXISTENCE", "VIEW_COMPANY", "VIEW_COMPENSATION"]]
    )
    purpose: str = Field(min_length=10, max_length=500)
    expires_in_days: int = Field(default=30, ge=1, le=365)
    organization_id: uuid.UUID | None = None


class ConsentGrantIn(BaseModel):
    """API request body: consent grant."""

    offer_id: uuid.UUID | None = Field(default=None, description="Omit to grant over all of your offers")
    organization_id: uuid.UUID
    grantee_email: str = Field(max_length=320)
    permissions: list[ConsentPermission] = Field(min_length=1)
    purpose: str = Field(min_length=10, max_length=500)
    expires_in_days: int = Field(default=30, ge=1, le=365)


class ConsentRespond(BaseModel):
    """API schema: consent respond."""

    permissions: list[ConsentPermission] | None = Field(
        default=None, description="Optionally narrow the requested permissions"
    )
    expires_in_days: int | None = Field(default=None, ge=1, le=365)


class ConsentRevoke(BaseModel):
    """API schema: consent revoke."""

    reason: str | None = Field(default=None, max_length=500)


class ConsentOut(BaseModel):
    """API response: consent."""

    id: uuid.UUID
    scope: str = "OFFER"
    offer_id: uuid.UUID | None
    grantee_org_id: uuid.UUID
    grantee_user_id: uuid.UUID
    permissions: list[str]
    purpose: str
    status: ConsentStatus
    initiated_by: str
    requested_at: datetime
    decided_at: datetime | None
    expires_at: datetime | None
    revoked_at: datetime | None


class AccessLogOut(ORM):
    """API response: access log."""

    id: uuid.UUID
    accessor_user_id: uuid.UUID
    permissions_used: list
    outcome: str
    reason: str | None
    created_at: datetime


class AuthorizedClaimsOut(BaseModel):
    """API response: authorized claims."""

    offertrust_id: str
    granted_permissions: list[str]
    claims: dict
