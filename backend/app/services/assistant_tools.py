"""OfferBuddy tools: thin, READ-ONLY wrappers over existing services.

Every tool runs as the logged-in user through the same authorization the normal UI uses (ownership checks, consent,
role-specific visibility). Tools never mutate anything. Roles come from the database, never from the model.
"""

from __future__ import annotations

import uuid
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from sqlalchemy.orm import Session

from app.core.exceptions import AppError
from app.models import User
from app.models.enums import Role
from app.services import compensation_service, offer_service, verification_service

CANDIDATE = {Role.CANDIDATE}
ORG_AND_ADMIN = {Role.HR, Role.COMPANY_ADMIN, Role.VERIFICATION_ADMIN, Role.SUPER_ADMIN}

CHECK_LABELS = {
    "ORGANIZATION_IDENTITY": "Issuer identity",
    "ISSUER_CONFIRMATION": "Issuer confirmation",
    "OFFER_REFERENCE": "Reference and field match",
    "CANDIDATE_MATCH": "Candidate match",
    "DOCUMENT_INTEGRITY": "Document integrity",
    "DUPLICATE": "Duplicate check",
    "INCONSISTENCY": "Consistency analysis",
    "PROMPT_INJECTION": "Hostile-content screen",
    "LIFECYCLE": "Offer lifecycle",
    "AI_ADVISORY": "AI observations (advisory)",
    "ENTITY_FLAG": "Review flags",
    "DOCUMENT_FORENSICS": "Document forensics",
    "SENDER_IDENTITY": "Sender identity",
}
RESULT_TEXT = {
    "PASS": "passed",
    "FAIL": "failed",
    "WARN": "needs attention",
    "PENDING": "pending",
    "UNKNOWN": "could not be determined",
    "INFO": "informational",
}


@dataclass
class ToolResult:
    data: dict[str, Any]
    card: dict[str, Any] | None = None


@dataclass
class Tool:
    name: str
    description: str
    schema: dict[str, Any]
    roles: set[Role]
    fn: Callable[[Session, User, dict], ToolResult]

    def spec(self) -> dict:
        return {"name": self.name, "description": self.description, "input_schema": self.schema}


def _uuid(v: Any) -> uuid.UUID:
    try:
        return uuid.UUID(str(v))
    except (ValueError, AttributeError, TypeError):
        raise AppError("A valid offer id is required", code="INVALID_ID") from None


def _resolve(db: Session, user: User, value: Any) -> uuid.UUID | None:
    """Accepts an offer UUID, an OfferTrust ID (OT-...) or a job title. Title/ID lookups only search offers the user can already see."""
    try:
        return uuid.UUID(str(value))
    except (ValueError, TypeError):
        pass
    text = str(value or "").strip()
    if len(text) < 2:
        return None
    items, _ = offer_service.list_offers(
        db, user, status=None, verification=None, org_id=None, q=text, sort="-created_at", limit=2, offset=0
    )
    return items[0].id if len(items) == 1 else None  # ambiguous or unknown -> the caller refuses


def _fail(code: str) -> ToolResult:
    return ToolResult({"error": code})


# ---------- tools ----------
def get_my_offers(db: Session, user: User, args: dict) -> ToolResult:
    items, total = offer_service.list_offers(
        db, user, status=None, verification=None, org_id=None, q=None, sort="-created_at", limit=20, offset=0
    )
    rows = []
    for o in items:
        v = offer_service.build_view(db, user, o)
        comp = v.get("compensation") or {}
        rows.append(
            {
                "offer_id": str(o.id),
                "offertrust_id": o.offertrust_id,
                "company": v.get("organization_name") or o.claimed_company_name,
                "job_title": o.job_title,
                "location": o.location,
                "offer_status": o.current_offer_status.value,
                "verification_status": o.verification_status.value,
                "issue_date": o.issue_date.isoformat() if o.issue_date else None,
                "joining_date": o.joining_date.isoformat() if o.joining_date else None,
                "currency": comp.get("currency") or o.currency,
                "annual_ctc": comp.get("annual_ctc"),
                "fixed": comp.get("fixed_compensation"),
                "variable": comp.get("variable_compensation"),
            }
        )
    return ToolResult({"total": total, "offers": rows}, {"type": "offer_list", "offers": rows})


def explain_verification(db: Session, user: User, args: dict) -> ToolResult:
    oid = _resolve(db, user, args.get("offer_id"))
    if oid is None:
        return _fail("offer_not_found_or_ambiguous")
    try:
        v = verification_service.get_verification(db, user, oid)
    except AppError:
        return _fail("offer_not_found_or_not_allowed")  # same answer for "missing" and "not yours"
    checks = []
    for c in v["checks"]:
        det = c.get("details") or {}
        extra = [s.get("message") for s in det.get("signals", []) if isinstance(s, dict)][:5]
        checks.append(
            {
                "type": c["check_type"],
                "label": CHECK_LABELS.get(c["check_type"], c["check_type"]),
                "result": c["result"],
                "result_text": RESULT_TEXT.get(c["result"], c["result"]),
                "reason": c["explanation"],
                "observations": extra,
            }
        )
    data = {
        "offer_id": str(v["offer_id"]),
        "offertrust_id": v["offertrust_id"],
        "verification_status": v["verification_status"].value,
        "lifecycle_status": v["lifecycle_status"].value,
        "checks": checks,
        "credential_eligible": v["credential_eligible"],
        "credential_blockers": v["credential_ineligibility_reasons"],
    }
    return ToolResult(data, {"type": "verification", **data})


def compare_offers(db: Session, user: User, args: dict) -> ToolResult:
    raw = args.get("offer_ids") or []
    if not isinstance(raw, list) or not (2 <= len(raw) <= 5):
        return _fail("provide_between_2_and_5_offer_ids")
    ids = [_resolve(db, user, x) for x in raw]
    if any(i is None for i in ids):
        return _fail("offer_not_found_or_ambiguous")
    try:
        cmp = compensation_service.compare_my_offers(db, user, ids)
    except AppError:
        return _fail("offer_not_found_or_no_compensation")
    rows = [
        {
            "offer_id": str(o["offer_id"]),
            "offertrust_id": o["offertrust_id"],
            "job_title": o["job_title"],
            "currency": o["currency"],
            "annual_ctc": o["annual_ctc"],
            "fixed": o["fixed_compensation"],
            "variable": o["variable_compensation"],
            "variable_share": o["variable_share_of_ctc"],
            "rank": o.get("rank_in_currency"),
            "delta_vs_highest": o.get("delta_vs_highest"),
            "verification_status": o["verification_status"],
        }
        for o in cmp["offers"]
    ]
    return ToolResult(
        {"offers": rows, "note": cmp["note"]}, {"type": "comparison", "offers": rows, "note": cmp["note"]}
    )


_ID = {
    "type": "string",
    "description": "The offer_id from get_my_offers (preferred), or its OfferTrust ID (OT-...) or exact job title",
}
REGISTRY: dict[str, Tool] = {
    t.name: t
    for t in [
        Tool(
            "get_my_offers",
            "List the signed-in candidate's own offers with company, role, statuses and compensation they are allowed to see.",
            {"type": "object", "properties": {}, "required": []},
            CANDIDATE,
            get_my_offers,
        ),
        Tool(
            "explain_verification",
            "Explain WHY an offer has its verification status: every check with its result and reason. Read-only.",
            {"type": "object", "properties": {"offer_id": _ID}, "required": ["offer_id"]},
            CANDIDATE | ORG_AND_ADMIN,
            explain_verification,
        ),
        Tool(
            "compare_offers",
            "Compare the candidate's own offers' compensation (same-currency ranking). Needs 2 to 5 offer ids.",
            {
                "type": "object",
                "properties": {"offer_ids": {"type": "array", "items": _ID, "minItems": 2, "maxItems": 5}},
                "required": ["offer_ids"],
            },
            CANDIDATE,
            compare_offers,
        ),
    ]
}


def tools_for(role: Role) -> list[Tool]:
    return [t for t in REGISTRY.values() if role in t.roles]


def run_tool(db: Session, user: User, name: str, args: dict) -> ToolResult:
    """Role gate first. An unknown or unauthorized tool returns a refusal, never data."""
    tool = REGISTRY.get(name)
    if tool is None or user.role not in tool.roles:
        return _fail("tool_not_available")
    try:
        return tool.fn(db, user, args if isinstance(args, dict) else {})
    except AppError as exc:
        return _fail(exc.code.lower())
