"""Templated OfferBuddy answers for the quick chips. Same read-only tools and permissions as the AI path, no model."""

from __future__ import annotations

import re
from collections.abc import Callable

from sqlalchemy.orm import Session

from app.models import User
from app.models.enums import Role
from app.services import assistant_tools as tools_mod

Answer = tuple[str, list[dict]]
GREETING_WORDS = {"hi", "hii", "hy", "hey", "hello", "namaste", "help"}


def _human(s: str) -> str:
    return s.replace("_", " ").lower()


def _is_greeting(m: str) -> bool:
    words = set(re.findall(r"[a-z]+", m))
    return bool(words & GREETING_WORDS) and len(words) <= 4 or "what can you" in m


def _greeting(user: User) -> Answer:
    hint = (
        "Try: Check my offer status, Why this verification result?, Compare my offers, or What needs my attention?"
        if user.role == Role.CANDIDATE
        else "Try: Explain verification checks for an offer."
    )
    return (
        "Hi, I'm OfferBuddy. I explain your offers and their verification results in plain language, and I can only "
        "read, never change anything. " + hint
    ), []


def _intent(m: str) -> str | None:
    """Maps a message to a quick-answer intent. Order matters: specific intents first."""
    rules: list[tuple[str, tuple[str, ...]]] = [
        ("in_hand", ("in hand", "in-hand", "inhand", "take home", "take-home")),
        ("clauses", ("clause", "probation", "notice period", "bond")),
        ("attention", ("attention", "pending action", "to do", "todo")),
        ("compare", ("compar", "better")),
        ("why", ("why", "verification result", "risky", "safe", "explain", "pending", "review")),
        ("status", ("status", "my offers", "offers ka")),
    ]
    for name, keys in rules:
        if any(k in m for k in keys):
            return name
    return None


def _call(db: Session, user: User, name: str, args: dict):
    return tools_mod.run_tool(db, user, name, args)


def _list_text(offers: list[dict]) -> str:
    lines = [
        f"{o['job_title']} ({o['company'] or 'company not linked'}): {_human(o['offer_status'])}, "
        f"verification {_human(o['verification_status'])}"
        for o in offers[:6]
    ]
    return "Your offers:" + chr(10) + chr(10).join(lines)


def _compare(db: Session, user: User, offers: list[dict], cards: list[dict]) -> Answer:
    if len(offers) < 2:
        return "You need at least two offers to compare them.", cards
    cmp = _call(db, user, "compare_offers", {"offer_ids": [o["offer_id"] for o in offers[:5]]})
    if not cmp.card:
        return "I couldn't compare those offers.", cards
    rated = [o for o in cmp.data["offers"] if o.get("annual_ctc")]
    best = max(rated, key=lambda o: o["annual_ctc"], default=None)
    txt = (
        f"Highest annual CTC: {best['job_title']} ({best['annual_ctc']:,.0f} {best['currency']})."
        if best
        else "No compensation figures to compare."
    )
    return txt + " " + cmp.data["note"], [cmp.card]


def _why(db: Session, user: User, offers: list[dict], cards: list[dict]) -> Answer | None:
    target = next((o for o in offers if o["verification_status"] != "VERIFIED"), offers[0])
    v = _call(db, user, "explain_verification", {"offer_id": target["offer_id"]})
    if not v.card:
        return None
    issues = [f"{c['label']}: {c['reason']}" for c in v.data["checks"] if c["result"] in ("WARN", "FAIL", "PENDING")][
        :4
    ]
    txt = f"{target['job_title']} is {_human(v.data['verification_status'])}."
    txt += (" Why: " + " ".join(issues)) if issues else " All checks that could run passed."
    return txt, cards + [v.card]


def _in_hand(db: Session, user: User, offers: list[dict]) -> Answer:
    """Estimate for the newest offer that has usable pay data (offers are newest first)."""
    errors: set[str | None] = set()
    for offer in offers:
        res = _call(db, user, "estimate_in_hand", {"offer_id": offer["offer_id"]})
        if res.card:
            d = res.data
            return (
                f"Estimated in-hand pay for {offer['job_title']}: about {d['monthly_in_hand']:,.0f} {d['currency']} "
                f"per month (new tax regime, approximate, not tax advice).",
                [res.card],
            )
        errors.add(res.data.get("error"))
    if errors == {"only_inr_supported"}:
        return "The in-hand estimate supports INR offers only.", []
    return "I need compensation figures on the offer to estimate in-hand pay.", []


def _clauses(db: Session, user: User, offers: list[dict]) -> Answer:
    res = _call(db, user, "explain_clauses", {"offer_id": offers[0]["offer_id"]})
    if not res.card:
        return "I couldn't read the clauses for that offer.", []
    found = [c["topic"].replace("_", " ") for c in res.data["clauses"] if c["status"] == "FOUND"]
    txt = (
        ("Clauses mentioned in the extracted terms: " + ", ".join(found) + ".")
        if found
        else ("No probation, notice, bond, penalty or non-compete text was found in the extracted fields.")
    )
    return txt + " General information, not legal advice.", [res.card]


def _attention(db: Session, user: User) -> Answer:
    res = _call(db, user, "get_pending_actions", {})
    items = res.data.get("items", [])
    if not items:
        return "Nothing needs your attention right now.", []
    return "Needs your attention:" + chr(10) + chr(10).join(i["label"] for i in items[:6]), [
        res.card
    ] if res.card else []


def _candidate_answer(db: Session, user: User, intent: str) -> Answer | None:
    if intent == "attention":
        return _attention(db, user)
    res = _call(db, user, "get_my_offers", {})
    offers = res.data.get("offers", [])
    if not offers:
        return "You have no offers yet. Upload an offer letter to start verification.", []
    cards = [res.card] if res.card else []
    handlers: dict[str, Callable[[], Answer | None]] = {
        "in_hand": lambda: _in_hand(db, user, offers),
        "clauses": lambda: _clauses(db, user, offers),
        "compare": lambda: _compare(db, user, offers, cards),
        "why": lambda: _why(db, user, offers, cards),
    }
    answer = handlers.get(intent, lambda: None)()
    return answer or (_list_text(offers), cards)


def quick_answer(db: Session, user: User, message: str) -> Answer | None:
    """Templated answers for the quick chips. Returns (text, cards) or None when no template applies."""
    m = message.lower().strip()
    if _is_greeting(m):
        return _greeting(user)
    if user.role != Role.CANDIDATE:
        return None
    intent = _intent(m)
    return _candidate_answer(db, user, intent) if intent else None
