"""OfferBuddy tools: thin, READ-ONLY wrappers over existing services.

Every tool runs as the logged-in user through the same authorization the normal UI uses (ownership checks, consent,
role-specific visibility). Tools never mutate anything. Roles come from the database, never from the model.
"""

from __future__ import annotations

from typing import Any

from sqlalchemy.orm import Session

from app.core.exceptions import AppError
from app.models import User
from app.models.enums import Role
from app.services import assistant_tools_ext as ext
from app.services import compensation_service, offer_service, verification_service
from app.services.assistant_common import (
    ADMINS,
    CANDIDATE,
    ID_PROP,
    ORG_AND_ADMIN,
    ORG_ROLES,
    Tool,
    ToolResult,
    fail,
    resolve,
)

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


# ---------- tools ----------
def get_my_offers(db: Session, user: User, args: dict) -> ToolResult:
    """The signed-in candidate's own offers with status and verification state."""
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
    """Each verification check of one of the user's offers, with its plain explanation."""
    oid = resolve(db, user, args.get("offer_id"))
    if oid is None:
        return fail("offer_not_found_or_ambiguous")
    try:
        v = verification_service.get_verification(db, user, oid)
    except AppError:
        return fail("offer_not_found_or_not_allowed")  # same answer for "missing" and "not yours"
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
    """Side-by-side comparison of the candidate's own offers."""
    raw = args.get("offer_ids") or []
    if not isinstance(raw, list) or not (2 <= len(raw) <= 5):
        return fail("provide_between_2_and_5_offer_ids")
    resolved = [resolve(db, user, x) for x in raw]
    ids = [i for i in resolved if i is not None]
    if len(ids) != len(resolved):
        return fail("offer_not_found_or_ambiguous")
    try:
        cmp = compensation_service.compare_my_offers(db, user, ids)
    except AppError:
        return fail("offer_not_found_or_no_compensation")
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


def _t(name: str, desc: str, props: dict, required: list[str], roles: set[Role], fn: Any) -> Tool:
    return Tool(name, desc, {"type": "object", "properties": props, "required": required}, roles, fn)


_OFFER = {"offer_id": ID_PROP}
_ADMIN_REF = {"report_id": {"type": "string", "description": "Report id or investigation case id"}}
REGISTRY: dict[str, Tool] = {
    t.name: t
    for t in [
        _t(
            "get_my_offers",
            "List the signed-in candidate's own offers with company, role, statuses and compensation they are allowed to see.",
            {},
            [],
            CANDIDATE,
            get_my_offers,
        ),
        _t(
            "explain_verification",
            "Explain WHY an offer has its verification status: every check with its result and reason. Read-only.",
            _OFFER,
            ["offer_id"],
            CANDIDATE | ORG_AND_ADMIN,
            explain_verification,
        ),
        _t(
            "compare_offers",
            "Compare the candidate's own offers' compensation (same-currency ranking). Needs 2 to 5 offer ids.",
            {"offer_ids": {"type": "array", "items": ID_PROP, "minItems": 2, "maxItems": 5}},
            ["offer_ids"],
            CANDIDATE,
            compare_offers,
        ),
        _t(
            "get_offer_details",
            "Details of one offer the user may see (compensation only if allowed).",
            _OFFER,
            ["offer_id"],
            CANDIDATE | ORG_AND_ADMIN,
            ext.get_offer_details,
        ),
        _t(
            "explain_clauses",
            "Show probation, notice, bond, penalty and non-compete text found in the stored extracted fields. Never invents clauses.",
            _OFFER,
            ["offer_id"],
            CANDIDATE,
            ext.explain_clauses,
        ),
        _t(
            "estimate_in_hand",
            "Approximate monthly in-hand pay for an INR offer (deterministic calculator; do not do the maths yourself).",
            _OFFER,
            ["offer_id"],
            CANDIDATE,
            ext.estimate_in_hand,
        ),
        _t(
            "get_pending_actions",
            "List what needs the candidate's attention: reviews, consent requests, expiring consent or offers.",
            {},
            [],
            CANDIDATE,
            ext.get_pending_actions,
        ),
        _t(
            "prepare_fraud_report",
            "Prepare a DRAFT fraud report for the user to review and submit themselves. Never submits.",
            {**_OFFER, "reason": {"type": "string", "description": "Why the user is concerned"}},
            ["offer_id", "reason"],
            CANDIDATE,
            ext.prepare_fraud_report,
        ),
        _t(
            "get_verification_queue",
            "Offers in the user's organization waiting for confirmation or review.",
            {},
            [],
            ORG_ROLES,
            ext.get_verification_queue,
        ),
        _t(
            "get_offer_status",
            "Status of one offer in the user's organization.",
            _OFFER,
            ["offer_id"],
            ORG_ROLES,
            ext.get_offer_status,
        ),
        _t(
            "summarize_case",
            "Advisory summary of a fraud report or case. Suggestion only.",
            _ADMIN_REF,
            ["report_id"],
            ADMINS,
            ext.summarize_case,
        ),
        _t(
            "find_similar_cases",
            "Ids and categories of similar fraud reports. Suggestion only.",
            _ADMIN_REF,
            ["report_id"],
            ADMINS,
            ext.find_similar_cases,
        ),
        _t(
            "fraud_stats",
            "Aggregate fraud report counts by category.",
            {"period": {"type": "string", "enum": ["7d", "30d", "90d"]}},
            [],
            ADMINS,
            ext.fraud_stats,
        ),
    ]
}


def tools_for(role: Role) -> list[Tool]:
    """Tools the given role may call (role gating happens here)."""
    return [t for t in REGISTRY.values() if role in t.roles]


def run_tool(db: Session, user: User, name: str, args: dict) -> ToolResult:
    """Role gate first. An unknown or unauthorized tool returns a refusal, never data."""
    tool = REGISTRY.get(name)
    if tool is None or user.role not in tool.roles:
        return fail("tool_not_available")
    try:
        return tool.fn(db, user, args if isinstance(args, dict) else {})
    except AppError as exc:
        return fail(exc.code.lower())
