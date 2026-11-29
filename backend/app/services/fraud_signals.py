"""Privacy-safe fraud intelligence signals and the lifecycle of evidence-backed flags (expiry, review, renewal)."""

from __future__ import annotations

import uuid
from collections import defaultdict
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import Conflict, NotFound
from app.models import (
    EntityFlag,
    FraudIntelligenceSignal,
    FraudReport,
    Offer,
    OfferFingerprint,
    User,
)
from app.models.enums import (
    FraudCategory,
    SignalConfidence,
    SignalStatus,
)
from app.repositories.common import paginate
from app.services import audit_service
from app.services.fraud_common import FLAG_REVIEW_DAYS
from app.utils.time import utcnow


def lapse_expired_flags(db: Session) -> int:
    """Flags lapse when their review date passes without renewal by a new decision."""
    n = 0
    for f in db.execute(
        select(EntityFlag).where(EntityFlag.active.is_(True), EntityFlag.review_due_at < utcnow())
    ).scalars():
        f.active, f.deactivated_at = False, utcnow()
        n += 1
    db.commit()
    return n


# ---------- intelligence signals ----------
def _upsert_signal(
    db: Session, stype: str, kind: str, key: str, occ: int, sources: int, conf: SignalConfidence, why: str
) -> None:
    sig = db.execute(
        select(FraudIntelligenceSignal).where(
            FraudIntelligenceSignal.signal_type == stype, FraudIntelligenceSignal.subject_key == key
        )
    ).scalar_one_or_none()
    if sig is None:
        db.add(
            FraudIntelligenceSignal(
                signal_type=stype,
                subject_kind=kind,
                subject_key=key,
                confidence=conf,
                occurrences=occ,
                independent_sources=sources,
                explanation=why,
            )
        )
    elif sig.status == SignalStatus.OPEN or occ > sig.occurrences:
        sig.occurrences, sig.independent_sources, sig.confidence, sig.explanation = occ, sources, conf, why


def _reporters_by_org_and_contact(db: Session) -> tuple[dict, dict]:
    by_org: dict = defaultdict(set)
    by_contact: dict = defaultdict(set)
    for rep in db.execute(select(FraudReport)).scalars():
        if rep.reported_org_id and rep.category in (FraudCategory.COMPANY_IMPERSONATION, FraudCategory.FAKE_OFFER):
            by_org[rep.reported_org_id].add(rep.reporter_id)
        if rep.contact_hash:
            by_contact[rep.contact_hash].add(rep.reporter_id)
    return by_org, by_contact


def _candidates_by_fingerprint(db: Session) -> dict:
    groups: dict = defaultdict(set)
    for fp, offer in db.execute(
        select(OfferFingerprint, Offer).join(Offer, Offer.id == OfferFingerprint.offer_id)
    ).all():
        groups[fp.exact_sha256].add(offer.candidate_id)
    return groups


def aggregate_signals(db: Session) -> None:
    """Idempotent aggregation. Signals are leads for human review – never findings, never public."""
    db.flush()
    by_org, by_contact = _reporters_by_org_and_contact(db)
    for org_id, reporters in by_org.items():
        n = len(reporters)
        if n >= 2:
            why = (
                f"{n} independent reporters filed impersonation/fake-offer reports about the same organization record."
            )
            _upsert_signal(
                db, "REPEATED_ORG_REPORTS", "ORGANIZATION", str(org_id), n, n, _confidence(n, high_at=4), why
            )
    for h, reporters in by_contact.items():
        n = len(reporters)
        if n >= 2:
            why = f"The same reported contact (pseudonymised) appears in {n} independent reports."
            _upsert_signal(db, "REUSED_CONTACT", "CONTACT", h[:24], n, n, _confidence(n, high_at=3), why)
    for h, cands in _candidates_by_fingerprint(db).items():
        n = len(cands)
        if n >= 2:
            why = (
                f"An identical document was uploaded by {n} different candidate accounts. "
                "This may indicate reuse of a forged template, or a legitimately circulated document; "
                "it is not proof of fraud."
            )
            _upsert_signal(
                db, "DOCUMENT_REUSED_ACROSS_CANDIDATES", "FINGERPRINT", h[:24], n, n, _confidence(n, high_at=4), why
            )


def _confidence(count: int, high_at: int) -> SignalConfidence:
    return SignalConfidence.HIGH if count >= high_at else SignalConfidence.MEDIUM


def list_signals(db: Session, status: str | None, limit: int, offset: int):
    """Intelligence signals, optionally by status."""
    q = select(FraudIntelligenceSignal)
    if status:
        q = q.where(FraudIntelligenceSignal.status == SignalStatus(status))
    return paginate(db, q.order_by(FraudIntelligenceSignal.updated_at.desc()), limit, offset)


def review_signal(db: Session, admin: User, signal_id: uuid.UUID, status: SignalStatus) -> FraudIntelligenceSignal:
    """An admin marks a signal reviewed, dismissed or actioned."""
    sig = db.get(FraudIntelligenceSignal, signal_id)
    if sig is None:
        raise NotFound("Signal not found")
    sig.status, sig.reviewed_by = status, admin.id
    audit_service.record(
        db,
        "FRAUD_SIGNAL_REVIEW",
        actor=admin,
        resource_type="fraud_signal",
        resource_id=sig.id,
        metadata={"status": status.value},
    )
    db.commit()
    return sig


def list_flags(db: Session, active: bool | None, limit: int, offset: int):
    """Entity flags, optionally only active or inactive ones."""
    q = select(EntityFlag)
    if active is not None:
        q = q.where(EntityFlag.active.is_(active))
    return paginate(db, q.order_by(EntityFlag.created_at.desc()), limit, offset)


def renew_flag(db: Session, admin: User, flag_id: uuid.UUID, reason: str) -> EntityFlag:
    """Periodic review: a reviewer re-confirms that a flag should stand, pushing the next review date."""
    f = db.get(EntityFlag, flag_id)
    if f is None:
        raise NotFound("Flag not found")
    if not f.active:
        raise Conflict("Flag is no longer active", code="FLAG_INACTIVE")
    f.review_due_at = utcnow() + timedelta(days=FLAG_REVIEW_DAYS)
    audit_service.record(
        db, "FLAG_REVIEW_RENEW", actor=admin, resource_type="flag", resource_id=f.id, metadata={"reason": reason}
    )
    db.commit()
    return f
