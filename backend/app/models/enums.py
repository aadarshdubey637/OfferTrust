"""Enumerations shared by models, services and schemas."""

from enum import StrEnum


class Role(StrEnum):
    """Allowed values for role."""

    CANDIDATE = "CANDIDATE"
    HR = "HR"
    COMPANY_ADMIN = "COMPANY_ADMIN"
    PLACEMENT_COORDINATOR = "PLACEMENT_COORDINATOR"
    VERIFICATION_ADMIN = "VERIFICATION_ADMIN"
    SUPER_ADMIN = "SUPER_ADMIN"


class UserStatus(StrEnum):
    """Allowed values for user status."""

    ACTIVE = "ACTIVE"
    DISABLED = "DISABLED"


class OrganizationStatus(StrEnum):
    """Allowed values for organization status."""

    ACTIVE = "ACTIVE"
    SUSPENDED = "SUSPENDED"


class OrgVerificationStatus(StrEnum):
    """Allowed values for org verification status."""

    UNVERIFIED = "UNVERIFIED"
    PENDING = "PENDING"
    VERIFIED = "VERIFIED"
    REJECTED = "REJECTED"
    SUSPENDED = "SUSPENDED"
    EXPIRED = "EXPIRED"


class OrgMemberRole(StrEnum):
    """Allowed values for org member role."""

    ADMIN = "ADMIN"
    HR = "HR"


class MemberStatus(StrEnum):
    """Allowed values for member status."""

    ACTIVE = "ACTIVE"
    REMOVED = "REMOVED"


class OrgVerificationMethod(StrEnum):
    """Allowed values for org verification method."""

    DOMAIN_CHALLENGE_REQUESTED = "DOMAIN_CHALLENGE_REQUESTED"
    DOMAIN_CHALLENGE_PASSED = "DOMAIN_CHALLENGE_PASSED"
    DOMAIN_CHALLENGE_FAILED = "DOMAIN_CHALLENGE_FAILED"
    MANUAL_EVIDENCE_SUBMITTED = "MANUAL_EVIDENCE_SUBMITTED"
    MANUAL_REVIEW = "MANUAL_REVIEW"
    SYSTEM_EXPIRY = "SYSTEM_EXPIRY"


class OfferStatus(StrEnum):
    """Allowed values for offer status."""

    OFFERED = "OFFERED"
    ACCEPTED = "ACCEPTED"
    DECLINED = "DECLINED"
    WITHDRAWN = "WITHDRAWN"
    JOINED = "JOINED"
    AMENDED = "AMENDED"
    EXPIRED = "EXPIRED"


class VerificationStatus(StrEnum):
    """Allowed values for verification status."""

    PENDING = "PENDING"
    PROCESSING = "PROCESSING"
    NEEDS_REVIEW = "NEEDS_REVIEW"
    ISSUER_CONFIRMATION_PENDING = "ISSUER_CONFIRMATION_PENDING"
    EVIDENCE_REVIEW = "EVIDENCE_REVIEW"
    VERIFIED = "VERIFIED"
    PARTIALLY_VERIFIED = "PARTIALLY_VERIFIED"
    REJECTED = "REJECTED"
    DISPUTED = "DISPUTED"
    UNCONFIRMED = "UNCONFIRMED"


class OfferSource(StrEnum):
    """Allowed values for offer source."""

    CANDIDATE_SUBMITTED = "CANDIDATE_SUBMITTED"
    ISSUER_ISSUED = "ISSUER_ISSUED"


class LifecycleEventType(StrEnum):
    """Allowed values for lifecycle event type."""

    OFFER_CREATED = "OFFER_CREATED"
    OFFER_ISSUED = "OFFER_ISSUED"
    OFFER_ACCEPTED = "OFFER_ACCEPTED"
    OFFER_DECLINED = "OFFER_DECLINED"
    OFFER_WITHDRAWN = "OFFER_WITHDRAWN"
    OFFER_AMENDED = "OFFER_AMENDED"
    OFFER_EXPIRED = "OFFER_EXPIRED"
    CANDIDATE_JOINED = "CANDIDATE_JOINED"


class DocumentStatus(StrEnum):
    """Allowed values for document status."""

    STORED = "STORED"
    PROCESSING = "PROCESSING"
    AWAITING_CONFIRMATION = "AWAITING_CONFIRMATION"
    CONFIRMED = "CONFIRMED"
    NEEDS_REVIEW = "NEEDS_REVIEW"
    FAILED = "FAILED"


class FieldValidationState(StrEnum):
    """Allowed values for field validation state."""

    VALID = "VALID"
    INVALID = "INVALID"
    NEEDS_CONFIRMATION = "NEEDS_CONFIRMATION"


class ConfirmationState(StrEnum):
    """Allowed values for confirmation state."""

    PENDING = "PENDING"
    CONFIRMED = "CONFIRMED"
    CORRECTED = "CORRECTED"
    REJECTED = "REJECTED"


class CheckType(StrEnum):
    """Allowed values for check type."""

    ORGANIZATION_IDENTITY = "ORGANIZATION_IDENTITY"
    ISSUER_CONFIRMATION = "ISSUER_CONFIRMATION"
    OFFER_REFERENCE = "OFFER_REFERENCE"
    CANDIDATE_MATCH = "CANDIDATE_MATCH"
    DOCUMENT_INTEGRITY = "DOCUMENT_INTEGRITY"
    DUPLICATE = "DUPLICATE"
    INCONSISTENCY = "INCONSISTENCY"
    PROMPT_INJECTION = "PROMPT_INJECTION"
    LIFECYCLE = "LIFECYCLE"
    ENTITY_FLAG = "ENTITY_FLAG"
    DOCUMENT_FORENSICS = "DOCUMENT_FORENSICS"
    SENDER_IDENTITY = "SENDER_IDENTITY"
    AI_ADVISORY = "AI_ADVISORY"


class CheckResult(StrEnum):
    """Allowed values for check result."""

    PASS = "PASS"
    FAIL = "FAIL"
    WARN = "WARN"
    PENDING = "PENDING"
    UNKNOWN = "UNKNOWN"
    INFO = "INFO"


class CredentialStatus(StrEnum):
    """Allowed values for credential status."""

    ACTIVE = "ACTIVE"
    REVOKED = "REVOKED"
    EXPIRED = "EXPIRED"
    SUPERSEDED = "SUPERSEDED"


class ConsentPermission(StrEnum):
    """Allowed values for consent permission."""

    VIEW_OFFER_EXISTENCE = "VIEW_OFFER_EXISTENCE"
    VIEW_COMPANY = "VIEW_COMPANY"
    VIEW_ROLE = "VIEW_ROLE"
    VIEW_OFFER_STATUS = "VIEW_OFFER_STATUS"
    VIEW_COMPENSATION = "VIEW_COMPENSATION"
    VIEW_DATES = "VIEW_DATES"
    VIEW_DOCUMENT = "VIEW_DOCUMENT"


class ConsentStatus(StrEnum):
    """Allowed values for consent status."""

    REQUESTED = "REQUESTED"
    ACTIVE = "ACTIVE"
    REJECTED = "REJECTED"
    REVOKED = "REVOKED"
    EXPIRED = "EXPIRED"


class FraudCategory(StrEnum):
    """Allowed values for fraud category."""

    FAKE_OFFER = "FAKE_OFFER"
    COMPANY_IMPERSONATION = "COMPANY_IMPERSONATION"
    RECRUITER_IMPERSONATION = "RECRUITER_IMPERSONATION"
    MISLEADING_COMPENSATION = "MISLEADING_COMPENSATION"
    DUPLICATE_DOCUMENT = "DUPLICATE_DOCUMENT"
    SUSPICIOUS_PROCESS = "SUSPICIOUS_PROCESS"
    OTHER = "OTHER"


class ReportStatus(StrEnum):
    """Allowed values for report status."""

    SUBMITTED = "SUBMITTED"
    TRIAGED = "TRIAGED"
    INVESTIGATING = "INVESTIGATING"
    NEEDS_EVIDENCE = "NEEDS_EVIDENCE"
    RESOLVED = "RESOLVED"
    DISMISSED = "DISMISSED"


class CaseStatus(StrEnum):
    """Allowed values for case status."""

    OPEN = "OPEN"
    DECIDED = "DECIDED"
    APPEALED = "APPEALED"
    CLOSED = "CLOSED"


class DecisionType(StrEnum):
    """Allowed values for decision type."""

    VERIFIED_ISSUE = "VERIFIED_ISSUE"
    NO_ISSUE = "NO_ISSUE"
    INSUFFICIENT_EVIDENCE = "INSUFFICIENT_EVIDENCE"
    REFERRED = "REFERRED"


class AppealStatus(StrEnum):
    """Allowed values for appeal status."""

    SUBMITTED = "SUBMITTED"
    UPHELD = "UPHELD"
    OVERTURNED = "OVERTURNED"


class SignalConfidence(StrEnum):
    """Allowed values for signal confidence."""

    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"


class SignalStatus(StrEnum):
    """Allowed values for signal status."""

    OPEN = "OPEN"
    REVIEWED = "REVIEWED"
    DISMISSED = "DISMISSED"
