"""Import every model so Base.metadata is complete (Alembic / create_all)."""

from sqlalchemy import event

from app.models.base import Base
from app.models.credential import (  # noqa: F401
    ConsentAccessLog,
    ConsentGrant,
    CredentialRevocation,
    CredentialSignature,
    OfferCredential,
    VerificationRequest,
)
from app.models.fraud import (  # noqa: F401
    Appeal,
    EntityFlag,
    FraudEvidence,
    FraudIntelligenceSignal,
    FraudReport,
    InvestigationCase,
    InvestigationDecision,
    InvestigationEvent,
)
from app.models.misc import AuditLog, DomainChallenge, Notification  # noqa: F401
from app.models.offer import (  # noqa: F401
    ExtractedOfferField,
    IssuerConfirmation,
    Offer,
    OfferCompensation,
    OfferDocument,
    OfferFingerprint,
    OfferLifecycleEvent,
    OfferVerificationCheck,
    OfferVerificationEvent,
    OfferVersion,
)
from app.models.organization import (  # noqa: F401
    Organization,
    OrganizationMember,
    OrganizationVerificationRecord,
)
from app.models.user import Profile, User  # noqa: F401


def _forbid(*_a, **_k):
    raise RuntimeError("This table is append-only: updates and deletes are not permitted")


for _model in (AuditLog, OfferVerificationEvent, OfferLifecycleEvent, ConsentAccessLog, CredentialRevocation):
    event.listen(_model, "before_update", _forbid)
    event.listen(_model, "before_delete", _forbid)

APPEND_ONLY_TABLES = (
    "audit_logs",
    "offer_verification_events",
    "offer_lifecycle_events",
    "consent_access_logs",
    "credential_revocations",
)
