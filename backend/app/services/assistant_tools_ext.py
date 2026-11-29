"""OfferBuddy tools, part 2: offer details, clauses, in-hand estimate, pending actions, report draft, HR and admin.

All READ-ONLY. Each runs as the signed-in user through the normal authorization paths.
"""

from __future__ import annotations

import re
from datetime import timedelta

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.exceptions import AppError
from app.models import (
    ConsentGrant,
    ExtractedOfferField,
    FraudReport,
    InvestigationCase,
    Offer,
    OfferCompensation,
    User,
)
from app.models.enums import ConsentStatus, FraudCategory, OfferStatus, VerificationStatus
from app.services import fraud_decisions, inhand_calculator, offer_service, verification_service
from app.services.assistant_common import ToolResult, as_uuid, fail, own_offer, resolve
from app.utils.time import utcnow

NOT_LEGAL = "general information, not legal advice"
CLAUSE_TOPICS: dict[str, tuple[str, ...]] = {
    "probation": ("probation",),
    "notice_period": ("notice period", "notice"),
    "bond": ("bond", "service agreement", "minimum service"),
    "penalty": ("penalty", "liquidated damages", "recover", "reimburse"),
    "non_compete": ("non-compete", "non compete", "noncompete", "restrictive covenant"),
}
QUEUE_STATUSES = (VerificationStatus.ISSUER_CONFIRMATION_PENDING, VerificationStatus.NEEDS_REVIEW)


# ---------- offer details / status ----------
def get_offer_details(db: Session, user: User, args: dict) -> ToolResult:
    """Offer fields the viewer may see; compensation only where build_view allows it."""
    oid = resolve(db, user, args.get("offer_id"))
    if oid is None:
        return fail("offer_not_found_or_ambiguous")
    try:
        offer = offer_service.load_offer_for_user(db, user, oid)
    except AppError:
        return fail("offer_not_found_or_not_allowed")
    v = offer_service.build_view(db, user, offer)
    comp = v.get("compensation") or {}
    data = {
        "offer_id": str(offer.id),
        "offertrust_id": offer.offertrust_id,
        "company": v.get("organization_name") or offer.claimed_company_name,
        "job_title": offer.job_title,
        "location": offer.location,
        "employment_type": offer.employment_type,
        "offer_status": offer.current_offer_status.value,
        "verification_status": offer.verification_status.value,
        "issue_date": offer.issue_date.isoformat() if offer.issue_date else None,
        "joining_date": offer.joining_date.isoformat() if offer.joining_date else None,
        "expiry_date": offer.expiry_date.isoformat() if offer.expiry_date else None,
        "currency": comp.get("currency") or offer.currency,
        "annual_ctc": comp.get("annual_ctc"),
        "fixed": comp.get("fixed_compensation"),
        "variable": comp.get("variable_compensation"),
    }
    return ToolResult(data, {"type": "offer_detail", **data})


def get_offer_status(db: Session, user: User, args: dict) -> ToolResult:
    """Status-only view for HR/company users (no compensation)."""
    oid = resolve(db, user, args.get("offer_id"))
    if oid is None:
        return fail("offer_not_found_or_ambiguous")
    try:
        offer = offer_service.load_offer_for_user(db, user, oid)
    except AppError:
        return fail("offer_not_found_or_not_allowed")
    return ToolResult(
        {
            "offer_id": str(offer.id),
            "offertrust_id": offer.offertrust_id,
            "job_title": offer.job_title,
            "offer_status": offer.current_offer_status.value,
            "verification_status": offer.verification_status.value,
        }
    )


# ---------- clauses ----------
def _snippets(db: Session, offer: Offer) -> list[str]:
    """Stored extracted text for the offer: candidate corrections first, then the original value and evidence."""
    rows = db.execute(select(ExtractedOfferField).where(ExtractedOfferField.offer_id == offer.id)).scalars()
    out: list[str] = []
    for f in rows:
        for text in (f.candidate_value or f.value, f.evidence_text):
            if text and text not in out:
                out.append(text)
    return out


def _clause(topic: str, snippets: list[str]) -> dict:
    """One clause entry. FOUND only when a stored snippet mentions the topic; nothing is inferred."""
    keys = CLAUSE_TOPICS[topic]
    hit = next((s for s in snippets if any(k in s.lower() for k in keys)), None)
    label = topic.replace("_", " ")
    if hit is None:
        return {
            "topic": topic,
            "status": "NOT_FOUND",
            "summary": f"No {label} text was found in the extracted fields. Check the letter itself.",
            "source_excerpt": None,
        }
    return {
        "topic": topic,
        "status": "FOUND",
        "summary": f"The extracted terms mention a {label} clause. Read the exact wording in your letter.",
        "source_excerpt": re.sub(r"\s+", " ", hit).strip()[:200],
    }


def explain_clauses(db: Session, user: User, args: dict) -> ToolResult:
    """Candidate-only: clauses found in the stored extracted fields. Never invents a clause."""
    offer = own_offer(db, user, args.get("offer_id"))
    if offer is None:
        return fail("offer_not_found_or_not_allowed")
    snippets = _snippets(db, offer)
    clauses = [_clause(t, snippets) for t in CLAUSE_TOPICS]
    data = {"offertrust_id": offer.offertrust_id, "clauses": clauses, "note": NOT_LEGAL}
    return ToolResult(data, {"type": "clauses", **data})


# ---------- in-hand ----------
def estimate_in_hand(db: Session, user: User, args: dict) -> ToolResult:
    """Candidate-only deterministic take-home estimate (INR only). The model never does the arithmetic."""
    offer = own_offer(db, user, args.get("offer_id"))
    if offer is None:
        return fail("offer_not_found_or_not_allowed")
    comp = db.get(OfferCompensation, offer.id)
    if comp is None or not comp.annual_ctc:
        return fail("no_compensation_data")
    currency = (comp.currency or offer.currency or "INR").upper()
    if currency != "INR":
        return fail("only_inr_supported")
    est = inhand_calculator.estimate_in_hand(comp.annual_ctc, comp.fixed_compensation)
    data = {"currency": currency, **est, "note": "approximate estimate, not tax advice"}
    return ToolResult(data, {"type": "in_hand", **data})


# ---------- pending actions ----------
def _offer_items(db: Session, user: User) -> list[dict]:
    today = utcnow().date()
    items: list[dict] = []
    for o in db.execute(select(Offer).where(Offer.candidate_id == user.id)).scalars():
        href = f"/candidate/offers/{o.id}"
        if o.verification_status == VerificationStatus.NEEDS_REVIEW:
            items.append({"label": f"{o.job_title}: needs your review", "href": href})
        open_offer = o.current_offer_status in (OfferStatus.OFFERED, OfferStatus.AMENDED)
        if o.expiry_date and open_offer and 0 <= (o.expiry_date - today).days <= 7:
            items.append({"label": f"{o.job_title}: offer expires on {o.expiry_date.isoformat()}", "href": href})
    return items


def _consent_items(db: Session, user: User) -> list[dict]:
    now = utcnow()
    items: list[dict] = []
    for g in db.execute(select(ConsentGrant).where(ConsentGrant.candidate_id == user.id)).scalars():
        if g.status == ConsentStatus.REQUESTED:
            items.append({"label": "A verifier is waiting for your consent decision", "href": "/candidate/consent"})
        elif g.status == ConsentStatus.ACTIVE and g.expires_at and now < g.expires_at <= now + timedelta(days=3):
            items.append({"label": "A consent grant expires within 3 days", "href": "/candidate/consent"})
    return items


def get_pending_actions(db: Session, user: User, args: dict) -> ToolResult:
    """Candidate-only list of things needing attention, from real data."""
    items = _offer_items(db, user) + _consent_items(db, user)
    return ToolResult({"count": len(items), "items": items}, {"type": "pending_actions", "items": items})


# ---------- fraud report draft ----------
def _pick_category(reason: str, failing: set[str]) -> str:
    """Simple keyword rules; fee/deposit requests are checked first because they also mention 'pay'."""
    text = reason.lower()
    rules = (
        (FraudCategory.SUSPICIOUS_PROCESS, ("fee", "deposit", "whatsapp", "telegram", "registration")),
        (FraudCategory.MISLEADING_COMPENSATION, ("salary", "ctc", "compensation", "stipend", "lower pay")),
        (FraudCategory.FAKE_OFFER, ("fake", "forged", "not real", "fraud", "scam")),
    )
    for category, keys in rules:
        if any(k in text for k in keys):
            return category.value
    return (FraudCategory.FAKE_OFFER if "ISSUER_CONFIRMATION" in failing else FraudCategory.OTHER).value


def prepare_fraud_report(db: Session, user: User, args: dict) -> ToolResult:
    """Candidate-only DRAFT. Nothing is submitted; the user files it from the Reports page."""
    offer = own_offer(db, user, args.get("offer_id"))
    if offer is None:
        return fail("offer_not_found_or_not_allowed")
    reason = str(args.get("reason") or "").strip()[:500]
    v = verification_service.get_verification(db, user, offer.id)
    failing = {c["check_type"] for c in v["checks"] if c["result"] == "FAIL"}
    data = {
        "category": _pick_category(reason, failing),
        "description": f"Offer {offer.offertrust_id} ({offer.job_title}): {reason or 'I have a concern about this offer.'}",
        "offer_reference": offer.offertrust_id,
        "href": f"/candidate/reports?offer={offer.offertrust_id}",
        "submitted": False,
    }
    return ToolResult(data, {"type": "report_draft", **data})


# ---------- HR / company ----------
def get_verification_queue(db: Session, user: User, args: dict) -> ToolResult:
    """Offers in the user's organization(s) that are waiting on confirmation or review."""
    rows: list[dict] = []
    for status in QUEUE_STATUSES:
        items, _ = offer_service.list_offers(
            db,
            user,
            status=None,
            verification=status.value,
            org_id=None,
            q=None,
            sort="-created_at",
            limit=20,
            offset=0,
        )
        rows += [
            {
                "offer_id": str(o.id),
                "offertrust_id": o.offertrust_id,
                "job_title": o.job_title,
                "verification_status": o.verification_status.value,
            }
            for o in items
        ]
    return ToolResult({"count": len(rows), "offers": rows[:20]})


# ---------- admin ----------
def _report_for(db: Session, ref: object) -> FraudReport | None:
    """Accepts a report id or a case id."""
    try:
        rid = as_uuid(ref)
    except AppError:
        return None
    rep = db.get(FraudReport, rid)
    if rep is not None:
        return rep
    case = db.get(InvestigationCase, rid)
    return db.get(FraudReport, case.report_id) if case else None


def summarize_case(db: Session, user: User, args: dict) -> ToolResult:
    """Advisory case summary (same semantics as the investigation screen)."""
    rep = _report_for(db, args.get("report_id"))
    case = (
        db.execute(select(InvestigationCase).where(InvestigationCase.report_id == rep.id)).scalar_one_or_none()
        if rep
        else None
    )
    if case is None:
        return fail("case_not_found")
    res = fraud_decisions.summarize_case(db, user, case.id)
    return ToolResult({"summary": res["summary"], "source": res["source"], "advisory_only": True})


def find_similar_cases(db: Session, user: User, args: dict) -> ToolResult:
    """Ids and categories of reports sharing category and the same reported org or contact. Suggestion only."""
    rep = _report_for(db, args.get("report_id"))
    if rep is None:
        return fail("report_not_found")
    links = []
    if rep.reported_org_id:
        links.append(FraudReport.reported_org_id == rep.reported_org_id)
    if rep.contact_hash:
        links.append(FraudReport.contact_hash == rep.contact_hash)
    if not links:
        return ToolResult({"similar": []})
    q = select(FraudReport).where(FraudReport.id != rep.id, FraudReport.category == rep.category, or_(*links)).limit(10)
    similar = [{"report_id": str(r.id), "category": r.category.value} for r in db.execute(q).scalars()]
    return ToolResult({"similar": similar})


def fraud_stats(db: Session, user: User, args: dict) -> ToolResult:
    """Aggregate report counts by category for 7d, 30d or 90d."""
    period = str(args.get("period") or "30d")
    days = {"7d": 7, "30d": 30, "90d": 90}.get(period)
    if days is None:
        return fail("period_must_be_7d_30d_or_90d")
    since = utcnow() - timedelta(days=days)
    rows = db.execute(
        select(FraudReport.category, func.count()).where(FraudReport.created_at >= since).group_by(FraudReport.category)
    ).all()
    by_cat = {c.value: n for c, n in rows}
    return ToolResult({"period": period, "total": sum(by_cat.values()), "by_category": by_cat})
