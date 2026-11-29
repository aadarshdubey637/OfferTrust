"""Shared check helpers plus the document-level verification signals (integrity, forensics, sender, injection, AI advisory)."""

from __future__ import annotations

from typing import Any

from sqlalchemy.orm import Session

from app.core.security import sha256_hex
from app.core.storage import get_storage
from app.models import (
    Offer,
    OfferDocument,
    Organization,
)
from app.models.enums import CheckResult, CheckType, OfferSource
from app.utils.text import normalize_text

Check = tuple[CheckType, CheckResult, str, str, dict]  # type, result, source, explanation, details

FREE_MAIL = {
    "gmail.com",
    "googlemail.com",
    "yahoo.com",
    "yahoo.in",
    "outlook.com",
    "hotmail.com",
    "live.com",
    "proton.me",
    "protonmail.com",
    "icloud.com",
    "rediffmail.com",
    "aol.com",
    "mail.com",
    "yandex.com",
}

# (field in the extracted data, attribute on the offer) pairs compared for issuer-issued offers.
_PLAIN_ISSUE_FIELDS = (("job_title", "job_title"), ("offer_reference", "offer_reference"))


def chk(t: CheckType, r: CheckResult, src: str, why: str, details: dict | None = None) -> Check:
    """Build a check tuple (type, result, source, explanation, details)."""
    return (t, r, src, why, details or {})


def _norm(v: Any) -> str:
    return normalize_text(str(v)) if v is not None else ""


def name_match(a: str, b: str) -> bool:
    """True when one name's tokens are contained in the other's and at least two tokens (or all) overlap."""
    ta, tb = set(_norm(a).split()), set(_norm(b).split())
    return bool(ta and tb and (ta <= tb or tb <= ta) and len(ta & tb) >= min(2, len(ta), len(tb)))


# ---------- document integrity ----------
def _document_intact(doc: OfferDocument) -> bool:
    try:
        return sha256_hex(get_storage().get(doc.storage_object_id)) == doc.document_hash
    except Exception:  # unreadable storage counts as a failed integrity check
        return False


def integrity_check(offer: Offer, docs: list[OfferDocument]) -> Check:
    """Do stored documents (or, for issuer-issued offers, the record) still match their recorded hashes?"""
    from app.services.offer_service import compute_record_hash

    t = CheckType.DOCUMENT_INTEGRITY
    if docs:
        if not all(_document_intact(d) for d in docs):
            return chk(t, CheckResult.FAIL, "SYSTEM", "Stored document no longer matches its recorded hash")
        return chk(
            t,
            CheckResult.PASS,
            "SYSTEM",
            "Stored document(s) match their recorded SHA-256 hashes",
            {"basis": "DOCUMENT", "documents": len(docs)},
        )
    if offer.source == OfferSource.ISSUER_ISSUED:
        if offer.record_hash and offer.record_hash == compute_record_hash(offer):
            return chk(t, CheckResult.PASS, "SYSTEM", "Offer record matches its recorded hash", {"basis": "RECORD"})
        return chk(t, CheckResult.FAIL, "SYSTEM", "Offer record does not match its recorded hash")
    return chk(t, CheckResult.UNKNOWN, "SYSTEM", "No document uploaded to check")


def forensics_check(docs: list[OfferDocument]) -> Check:
    """Summarise the PDF-structure forensic signals recorded at upload time."""
    t = CheckType.DOCUMENT_FORENSICS
    if not docs:
        return chk(t, CheckResult.UNKNOWN, "RULE", "No document to examine")
    analysed = [f for d in docs if (f := (d.analysis or {}).get("forensics"))]
    if not analysed:
        return chk(t, CheckResult.UNKNOWN, "RULE", "Forensic analysis has not run yet")
    sigs = [s for f in analysed for s in f.get("signals", [])]
    strong = [s for s in sigs if s["severity"] in ("MEDIUM", "HIGH")]
    det = {
        "signals": [{"code": s["code"], "severity": s["severity"], "message": s["message"]} for s in sigs],
        "analysis_version": analysed[0].get("version"),
    }
    if strong:
        return chk(
            t,
            CheckResult.WARN,
            "RULE",
            "The PDF shows signs that it may have been edited or altered; a reviewer should look at it",
            det,
        )
    if sigs:
        return chk(t, CheckResult.INFO, "RULE", "Minor file-history observations (not suspicious on their own)", det)
    return chk(
        t,
        CheckResult.PASS,
        "RULE",
        "No editing or concealment signals found in the PDF structure (this is not proof of authenticity)",
        det,
    )


def _registry_findings(org: Organization, det: dict) -> list[str]:
    """Consult the optional company registry; records its outcome in `det` and returns any issues found."""
    from app.integrations.company_verification.registry import get_registry

    reg = get_registry()
    if not (org.registration_identifier and reg.configured):
        det["registry"] = "NOT_CONFIGURED" if not reg.configured else "NO_REGISTRATION_ID"
        return []
    rec = reg.lookup(org.registration_identifier)
    if rec is None:
        det["registry"] = "UNAVAILABLE"
        return []
    if not rec.get("found"):
        det["registry"] = "NOT_FOUND"
        return ["The registration number was not found in the configured registry"]
    status_ok = str(rec.get("status", "ACTIVE")).upper() == "ACTIVE"
    legal = normalize_text(str(rec["legal_name"])) if rec.get("legal_name") else None
    name_ok = legal is None or legal in (org.normalized_name, _norm(org.display_name)) or org.normalized_name in legal
    det["registry"] = "MATCH" if (status_ok and name_ok) else "MISMATCH"
    if status_ok and name_ok:
        return []
    return ["The registry record does not match this organization or is not active"]


def _domain_findings(org: Organization, domain: str, det: dict) -> tuple[bool, list[str]]:
    """(domain matches, issues) comparing the letter's contact domain with the organization's official domain."""
    official = (org.official_domain or "").lower()
    if not official:
        return False, []
    if domain == official or domain.endswith("." + official):
        return True, []
    det["organization_domain"] = official
    return False, ["The contact email domain does not match the organization's registered domain"]


def sender_check(db: Session, offer: Offer, fields: dict[str, str], docs: list[OfferDocument]) -> Check:
    """Compare the contact on the letter with the organization's verified domain; optionally consult a registry."""
    t = CheckType.SENDER_IDENTITY
    contact = fields.get("hr_contact", "")
    if not docs or "@" not in contact:
        return chk(t, CheckResult.UNKNOWN, "RULE", "The document names no contact email to compare")
    domain = contact.rsplit("@", 1)[1].strip().lower()
    org = db.get(Organization, offer.organization_id) if offer.organization_id else None
    det: dict = {"contact_domain": domain}
    if domain in FREE_MAIL:
        msg = "The letter's HR contact uses a free personal email domain, which genuine employers rarely use"
        return chk(t, CheckResult.WARN, "RULE", msg, det)
    if org is None:
        return chk(t, CheckResult.UNKNOWN, "RULE", "No linked organization to compare the contact domain with", det)
    domain_ok, issues = _domain_findings(org, domain, det)
    issues += _registry_findings(org, det)
    if issues:
        return chk(t, CheckResult.WARN, "RULE", "; ".join(issues), det)
    if domain_ok:
        msg = "The contact email domain matches the organization's registered domain"
        return chk(t, CheckResult.PASS, "RULE", msg, det)
    return chk(t, CheckResult.UNKNOWN, "RULE", "The organization has no registered domain to compare with", det)


def injection_check(docs: list[OfferDocument]) -> Check:
    """Did the document text contain instruction-like content aimed at automated systems?"""
    t = CheckType.PROMPT_INJECTION
    hits = sorted({h for d in docs for h in ((d.analysis or {}).get("injection_hits") or [])})
    if hits:
        return chk(
            t,
            CheckResult.WARN,
            "RULE",
            "Document text contains instruction-like content aimed at automated systems; AI was not used",
            {"hit_count": len(hits)},
        )
    return chk(
        t,
        CheckResult.PASS if docs else CheckResult.UNKNOWN,
        "RULE",
        "No instruction-injection patterns found" if docs else "No document",
    )


def advisory_check(docs: list[OfferDocument]) -> Check | None:
    """AI observations, advisory only; None when the AI produced none."""
    notes = [n for d in docs for n in ((d.analysis or {}).get("ai_notes") or [])]
    if not notes:
        return None
    return chk(
        CheckType.AI_ADVISORY,
        CheckResult.INFO,
        "AI",
        "AI-generated observations (advisory only, never used to decide status)",
        {"notes": notes[:5]},
    )
