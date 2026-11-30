"""Public "Scam Check": red-flag screening of an offer-letter PDF without an account.

Privacy: the file is read in memory, screened and discarded. Nothing is stored, logged or returned
except the flags themselves (no document text, names or contact details). The result is guidance for
a human, never proof: a clean result does not mean an offer is genuine (only the issuer can confirm).
"""

from __future__ import annotations

import re

import pymupdf

from app.core.config import get_settings
from app.services import document_service, forensics_service
from app.services.verification_doc_checks import FREE_MAIL

DISCLAIMER = (
    "These are warning signs, not proof. A clean result does not mean an offer is genuine: "
    "confirm it with the company through its official website or a verified OfferTrust profile."
)
_EMAIL = re.compile(r"[\w.+-]+@([\w-]+(?:\.[\w-]+)+)")
_RULES: tuple[tuple[str, str, str, re.Pattern[str]], ...] = (
    (
        "FEE_REQUESTED",
        "HIGH",
        "The letter asks for money (a fee or deposit). Genuine employers do not charge candidates to hire them.",
        re.compile(
            r"(registration|processing|security|training|kit|refundable|joining|verification)\s+"
            r"(fee|fees|deposit|charges?|amount)|pay\s+(rs\.?|inr|₹)\s*[\d,]+",
            re.I,
        ),
    ),
    (
        "MESSAGING_APP",
        "MEDIUM",
        "The process happens over WhatsApp, Telegram or Signal. Real recruiters use official company channels.",
        re.compile(r"\b(whatsapp|telegram|signal)\b", re.I),
    ),
    (
        "URGENCY",
        "MEDIUM",
        "The letter pressures you to act quickly (for example 'within 24 hours'). Scams rely on urgency.",
        re.compile(r"within\s+\d+\s*(hours?|hrs)|immediately|today only|last chance|urgent(ly)?", re.I),
    ),
    (
        "PERSONAL_DOCS",
        "MEDIUM",
        "The letter asks for bank, card or ID-card details before you have joined.",
        re.compile(r"(bank account|debit card|credit card|cvv|otp|aadhaar|aadhar|pan card)\b", re.I),
    ),
)
_SEVERITY_ORDER = {"HIGH": 0, "MEDIUM": 1, "LOW": 2}
_MAX_TEXT_CHARS = 200_000


def _extract_text(data: bytes) -> str:
    """Plain text of the first pages (bounded). Never returned to the caller."""
    parts: list[str] = []
    with pymupdf.open(stream=data, filetype="pdf") as doc:
        for page in doc.pages(0, min(doc.page_count, get_settings().max_pdf_pages)):
            parts.append(page.get_text("text") or "")
    return "\n".join(parts)[:_MAX_TEXT_CHARS]


def _flag(code: str, severity: str, message: str) -> dict:
    return {"code": code, "severity": severity, "message": message}


def _text_flags(text: str) -> list[dict]:
    return [_flag(code, sev, msg) for code, sev, msg, rx in _RULES if rx.search(text)]


def _free_mail_flag(text: str, sender_email: str | None) -> list[dict]:
    """Flag a free-mail address (Gmail, Yahoo...) as the contact in the letter or as the sender."""
    domains = {m.group(1).lower() for m in _EMAIL.finditer(text)}
    if sender_email and "@" in sender_email:
        domains.add(sender_email.rsplit("@", 1)[1].strip().lower())
    if domains & FREE_MAIL:
        return [
            _flag(
                "FREE_MAIL_CONTACT",
                "MEDIUM",
                "A free personal email address (like Gmail or Yahoo) is used as the company contact.",
            )
        ]
    return []


def _forensic_flags(data: bytes) -> list[dict]:
    """Editing traces from the existing forensics heuristics (WARN means worth a human look)."""
    result = forensics_service.analyze_pdf(data, get_settings().max_pdf_pages)
    return [_flag(s["code"], "MEDIUM" if s["severity"] == "WARN" else "LOW", s["message"]) for s in result["signals"]]


def _level(flags: list[dict]) -> str:
    severities = {f["severity"] for f in flags}
    if "HIGH" in severities:
        return "HIGH_CONCERN"
    return "REVIEW" if "MEDIUM" in severities else "NO_RED_FLAGS_FOUND"


def screen_pdf(filename: str | None, content_type: str | None, data: bytes, sender_email: str | None = None) -> dict:
    """Validate the PDF like any upload, then return {level, flags, disclaimer}. Nothing is persisted."""
    pages = document_service.validate_pdf(filename, content_type, data)
    text = _extract_text(data)
    flags = _text_flags(text) + _free_mail_flag(text, sender_email) + _forensic_flags(data)
    flags.sort(key=lambda f: _SEVERITY_ORDER[f["severity"]])
    return {"level": _level(flags), "flags": flags, "pages_checked": pages, "disclaimer": DISCLAIMER}
