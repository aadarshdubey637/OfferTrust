"""PDF text extraction (text layer -> OCR fallback), rule-based field extraction, optional AI assist.

Original extracted values are stored once and never overwritten; candidate corrections live in
`candidate_value`. AI output is accepted only if its quoted evidence literally appears in the document.
"""

from __future__ import annotations

import re
import time
import uuid
from dataclasses import dataclass
from datetime import date, datetime

import pymupdf
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import Conflict, Forbidden, ValidationFailed
from app.integrations.ai.provider import detect_prompt_injection, get_provider, redact
from app.integrations.ocr.ocr import get_ocr
from app.models import ExtractedOfferField, Offer, OfferCompensation, OfferDocument, Organization, User
from app.models.enums import ConfirmationState, DocumentStatus, FieldValidationState, OfferSource
from app.services import audit_service, document_service, offer_service
from app.utils.text import normalize_text
from app.utils.time import utcnow

FIELD_NAMES = [
    "candidate_name",
    "company_legal_name",
    "company_display_name",
    "job_title",
    "location",
    "offer_reference",
    "issue_date",
    "joining_date",
    "expiry_date",
    "annual_ctc",
    "fixed_pay",
    "variable_pay",
    "bonus",
    "benefits",
    "currency",
    "hr_name",
    "hr_contact",
    "signatory",
    "offer_terms",
]
DATE_FIELDS = {"issue_date", "joining_date", "expiry_date"}
NUM_FIELDS = {"annual_ctc", "fixed_pay", "variable_pay", "bonus"}
_DATE_FORMATS = [
    "%d %B %Y",
    "%d %b %Y",
    "%B %d, %Y",
    "%b %d, %Y",
    "%Y-%m-%d",
    "%d/%m/%Y",
    "%d-%m-%Y",
    "%d %B, %Y",
    "%d.%m.%Y",
]
_CUR = r"(?:INR|USD|EUR|GBP|AED|SGD|CAD|AUD|Rs\.?|₹|\$|€|£)"
_NAME = r"[A-Z][A-Za-z.'\- ]{1,60}"
_EMAIL = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")


@dataclass
class Candidate:
    value: str
    confidence: float
    page: int
    start: int
    end: int
    snippet: str
    source: str = "RULE"


def _labeled(labels: str, value_re: str, conf: float = 0.9):
    return (re.compile(rf"(?im)^[ \t]*(?:{labels})[ \t]*[:\-–][ \t]*({value_re})"), conf)


_P = f"(?:{_CUR}[ \t]*)?"
_AMT = r"[\d][\d,]*(?:\.\d+)?"
RULES: dict[str, list[tuple[re.Pattern, float]]] = {
    "candidate_name": [
        (re.compile(rf"(?m)^[ \t]*Dear[ \t]+(?:Mr\.?|Ms\.?|Mrs\.?|Dr\.?)?[ \t]*({_NAME}?)[ \t]*[,:]"), 0.85),
        _labeled(r"Candidate(?: Name)?|Name of (?:the )?Candidate", _NAME, 0.9),
    ],
    "company_legal_name": [
        _labeled(r"Company(?: Name)?|Employer|Organi[sz]ation", r"[^\n]{2,120}", 0.9),
        (re.compile(r"(?i)position of[^\n]{2,80}? (?:at|with)[ \t]+([A-Z][^\n.,]{2,100})"), 0.75),
        (
            re.compile(
                r"(?m)\A\s*([^\n]{2,100}(?:Ltd|Limited|Pvt|Inc|LLC|LLP|Corp|GmbH|Technologies|Solutions)[^\n]{0,20})"
            ),
            0.7,
        ),
    ],
    "job_title": [
        _labeled(r"Position|Designation|Role|Job Title|Title", r"[^\n]{2,100}", 0.9),
        (re.compile(r"(?i)position of[ \t]+([A-Z][^\n,]{2,80}?)(?:[ \t]+(?:at|with|in)\b|[,.\n])"), 0.8),
    ],
    "location": [_labeled(r"(?:Work )?Location|Place of (?:Work|Posting)|Base Location", r"[^\n]{2,100}", 0.9)],
    "offer_reference": [
        _labeled(
            r"Ref(?:erence)?(?:[ \t]*(?:No|Number|ID)\.?)?|Offer[ \t]*(?:ID|No\.?|Reference|Number)",
            r"[A-Za-z0-9/_\-]{3,60}",
            0.9,
        )
    ],
    "issue_date": [_labeled(r"Date of Issue|Issue Date|Offer Date|Date", r"[^\n]{6,30}", 0.85)],
    "joining_date": [
        _labeled(r"Date of Joining|Joining Date|Start Date|Expected (?:Date of )?Joining", r"[^\n]{6,30}", 0.9)
    ],
    "expiry_date": [
        _labeled(
            r"Offer (?:valid|open) (?:until|till|through)|Valid (?:until|till)|Offer expires on|Expiry Date|Acceptance Deadline",
            r"[^\n]{6,30}",
            0.9,
        )
    ],
    "annual_ctc": [
        _labeled(
            r"Annual CTC|Total CTC|CTC|Total Annual Compensation|Annual Compensation|Total Compensation",
            rf"{_P}{_AMT}",
            0.9,
        )
    ],
    "fixed_pay": [_labeled(r"Fixed (?:Pay|Compensation|Salary)|Base Salary|Annual Fixed", rf"{_P}{_AMT}", 0.9)],
    "variable_pay": [_labeled(r"Variable (?:Pay|Compensation|Component)|Performance Bonus", rf"{_P}{_AMT}", 0.9)],
    "bonus": [_labeled(r"Joining Bonus|Signing Bonus|Annual Bonus|Bonus", rf"{_P}{_AMT}", 0.9)],
    "benefits": [_labeled(r"Benefits|Perquisites", r"[^\n]{3,250}", 0.8)],
    "hr_name": [_labeled(r"HR Contact|HR Manager|Recruiter|Contact Person", _NAME, 0.85)],
    "signatory": [
        _labeled(r"Authori[sz]ed Signatory|Signatory|Signed by", _NAME, 0.9),
        (re.compile(rf"(?im)^[ \t]*(?:Yours sincerely|Sincerely|Regards),?[ \t]*\n[ \t]*({_NAME})[ \t]*$"), 0.7),
    ],
    "offer_terms": [_labeled(r"Probation(?: Period)?|Notice Period|Terms", r"[^\n]{3,250}", 0.8)],
}


def parse_date(raw: str) -> date | None:
    raw = raw.strip().rstrip(".")
    for fmt in _DATE_FORMATS:
        try:
            return datetime.strptime(raw, fmt).date()
        except ValueError:
            continue
    return None


def parse_amount(raw: str) -> float | None:
    m = re.search(_AMT, raw)
    try:
        return float(m.group(0).replace(",", "")) if m else None
    except ValueError:
        return None


def detect_currency(text: str) -> str | None:
    table = {
        "INR": "INR",
        "RS": "INR",
        "₹": "INR",
        "USD": "USD",
        "$": "USD",
        "EUR": "EUR",
        "€": "EUR",
        "GBP": "GBP",
        "£": "GBP",
        "AED": "AED",
        "SGD": "SGD",
        "CAD": "CAD",
        "AUD": "AUD",
    }
    m = re.search(_CUR, text, re.I)
    return table.get(m.group(0).upper().rstrip(".")) if m else None


# ---------- text ----------
@dataclass
class PageText:
    page: int
    text: str
    source: str  # TEXT_LAYER | OCR
    confidence: float


def extract_pages(data: bytes, deadline: float) -> list[PageText]:
    s = get_settings()
    pages: list[PageText] = []
    with pymupdf.open(stream=data, filetype="pdf") as doc:
        for i, page in enumerate(doc):
            if time.monotonic() > deadline:
                raise TimeoutError("text extraction time budget exceeded")
            pages.append(PageText(i + 1, page.get_text("text") or "", "TEXT_LAYER", 1.0))
    if sum(len(p.text.strip()) for p in pages) < 30 and s.ocr_enabled:
        ocr = get_ocr()
        if ocr.available:
            ocr_pages = ocr.ocr_pdf(data, s.max_pdf_pages)
            if ocr_pages:
                return [PageText(o.page, o.text, "OCR", o.confidence) for o in ocr_pages]
    return pages


# ---------- field extraction ----------
def rule_extract(pages: list[PageText]) -> dict[str, Candidate]:
    found: dict[str, Candidate] = {}
    for name, rules in RULES.items():
        for pattern, conf in rules:
            hit = None
            for p in pages:
                m = pattern.search(p.text)
                if m:
                    value = m.group(1).strip().strip(",;")
                    snippet = p.text[max(0, m.start()) : min(len(p.text), m.end() + 20)].strip().replace("\n", " ")
                    hit = Candidate(
                        value,
                        round(conf * (p.confidence if p.source == "OCR" else 1.0), 3),
                        p.page,
                        m.start(1),
                        m.end(1),
                        snippet[:300],
                        "OCR" if p.source == "OCR" else "RULE",
                    )
                    break
            if hit:
                found[name] = hit
                break
    full = "\n".join(p.text for p in pages)
    em = _EMAIL.search(full)
    if em:
        pg = next((p for p in pages if em.group(0) in p.text), pages[0])
        found["hr_contact"] = Candidate(
            em.group(0),
            0.9,
            pg.page,
            pg.text.find(em.group(0)),
            pg.text.find(em.group(0)) + len(em.group(0)),
            em.group(0),
        )
    cur = detect_currency(" ".join(c.snippet for k, c in found.items() if k in NUM_FIELDS) or full)
    if cur:
        found["currency"] = Candidate(cur, 0.8, 1, 0, 0, "currency symbol/code near compensation")
    return found


def _validate(name: str, value: str, conf: float) -> FieldValidationState:
    if name in DATE_FIELDS and parse_date(value) is None:
        return FieldValidationState.INVALID
    if name in NUM_FIELDS and parse_amount(value) is None:
        return FieldValidationState.INVALID
    if conf < get_settings().ocr_min_confidence:
        return FieldValidationState.NEEDS_CONFIRMATION
    return FieldValidationState.VALID


def _normalize_value(name: str, value: str) -> str:
    if name in DATE_FIELDS:
        d = parse_date(value)
        return d.isoformat() if d else value
    if name in NUM_FIELDS:
        a = parse_amount(value)
        return f"{a:.2f}" if a is not None else value
    return value


def process_document(db: Session, doc_id: uuid.UUID) -> OfferDocument | None:
    """Idempotent pipeline step. Only a STORED (or FAILED, retry) document is processed."""
    from app.core.storage import get_storage
    from app.services import duplicate_service, verification_service

    s = get_settings()
    doc = db.get(OfferDocument, doc_id)
    if doc is None:
        return None
    if doc.processing_status not in (DocumentStatus.STORED, DocumentStatus.FAILED):
        return doc  # already processed / in progress: do not repeat work
    if doc.processing_status == DocumentStatus.FAILED and doc.processing_attempts >= s.processing_max_attempts:
        return doc
    offer = db.get(Offer, doc.offer_id)
    doc.processing_attempts += 1
    document_service.set_doc_status(doc, DocumentStatus.PROCESSING)
    db.commit()
    verification_service.mark_processing(db, offer)
    db.commit()
    deadline = time.monotonic() + s.processing_timeout_seconds
    try:
        data = get_storage().get(doc.storage_object_id)
        pages = extract_pages(data, deadline)
        text = "\n".join(p.text for p in pages)
        usable = len(text.strip()) >= 30
        analysis: dict = {"text_chars": len(text.strip()), "injection_hits": [], "ai_used": False}
        doc.text_source = pages[0].source if pages and usable else "NONE"
        if any(p.source == "OCR" for p in pages):
            analysis["ocr_confidence"] = round(sum(p.confidence for p in pages) / len(pages), 3)
        from app.services import forensics_service

        try:
            analysis["forensics"] = forensics_service.analyze_pdf(data, s.max_pdf_pages)
        except Exception:  # forensic analysis is best-effort and must never fail processing
            analysis["forensics"] = {"version": forensics_service.VERSION, "signals": [], "error": True}
        duplicate_service.create_fingerprint(db, doc, normalize_text(text) if usable else "")
        db.query(ExtractedOfferField).filter(ExtractedOfferField.document_id == doc.id).delete()
        if not usable:
            analysis["reason"] = "NO_TEXT_AND_OCR_UNAVAILABLE" if not get_ocr().available else "NO_TEXT"
            doc.analysis = analysis
            document_service.set_doc_status(doc, DocumentStatus.NEEDS_REVIEW, "No readable text could be extracted")
        else:
            hits = detect_prompt_injection(text)
            analysis["injection_hits"] = hits
            found = rule_extract(pages)
            if not hits:  # never feed an apparently hostile document to the model
                found = _merge_ai(found, text, analysis)
            for name, c in found.items():
                val = _normalize_value(name, c.value)
                db.add(
                    ExtractedOfferField(
                        document_id=doc.id,
                        offer_id=doc.offer_id,
                        field_name=name,
                        value=val,
                        confidence=c.confidence,
                        source=c.source,
                        source_page=c.page,
                        evidence_ref=f"p{c.page}:{c.start}-{c.end}",
                        evidence_text=c.snippet[:300],
                        validation_state=_validate(name, val, c.confidence),
                        confirmation_state=ConfirmationState.PENDING,
                    )
                )
            if not hits:
                analysis["ai_notes"] = _ai_notes(found)
            doc.analysis = analysis
            document_service.set_doc_status(doc, DocumentStatus.AWAITING_CONFIRMATION)
        db.commit()
    except TimeoutError:
        db.rollback()
        doc = db.get(OfferDocument, doc_id)
        document_service.set_doc_status(doc, DocumentStatus.FAILED, "Processing timed out")
        db.commit()
    except Exception as exc:  # unexpected – record only the exception class, never document content
        db.rollback()
        doc = db.get(OfferDocument, doc_id)
        document_service.set_doc_status(doc, DocumentStatus.FAILED, f"Processing error: {type(exc).__name__}")
        db.commit()
    doc = db.get(OfferDocument, doc_id)
    offer = db.get(Offer, doc.offer_id)
    audit_service.record(
        db,
        "DOCUMENT_PROCESSED",
        actor_id=None,
        resource_type="document",
        resource_id=doc.id,
        metadata={"status": doc.processing_status.value, "attempt": doc.processing_attempts},
    )
    verification_service.run_verification(db, offer, actor=None, reason="Document processed")
    from app.services import fraud_service

    fraud_service.aggregate_signals(db)  # refresh privacy-safe duplicate-reuse leads for reviewers
    db.commit()
    return doc


def _ai_notes(found: dict[str, Candidate]) -> list[str]:
    """Advisory observations only. Personal fields (names, contacts) are withheld from the model."""
    provider = get_provider()
    if provider.name == "none":
        return []
    minimal = {
        k: c.value for k, c in found.items() if k not in ("candidate_name", "hr_name", "hr_contact", "signatory")
    }
    res = provider.advisory_notes(minimal)
    return [n[:300] for n in res.notes[:5]] if res else []


def _merge_ai(found: dict[str, Candidate], text: str, analysis: dict) -> dict[str, Candidate]:
    provider = get_provider()
    if provider.name == "none":
        return found
    result = provider.extract_fields(redact(text))
    if result is None:
        return found
    analysis["ai_used"] = True
    flat = re.sub(r"\s+", " ", text)
    allowed = set(FIELD_NAMES)
    for name, f in result.fields.items():
        if name not in allowed or name in found:
            continue
        ev = re.sub(r"\s+", " ", f.evidence)
        # reject hallucinations: evidence must be a literal quote and must contain the value
        if ev not in flat or f.value.strip().lower() not in ev.lower():
            continue
        found[name] = Candidate(f.value.strip(), min(f.confidence, 0.65), f.page or 1, 0, 0, ev[:300], "AI")
    return found


# ---------- candidate confirmation ----------
_FIELD_TO_OFFER = {
    "job_title": "job_title",
    "location": "location",
    "offer_reference": "offer_reference",
    "issue_date": "issue_date",
    "joining_date": "joining_date",
    "expiry_date": "expiry_date",
    "company_legal_name": "claimed_company_name",
    "currency": "currency",
}
_FIELD_TO_COMP = {
    "annual_ctc": "annual_ctc",
    "fixed_pay": "fixed_compensation",
    "variable_pay": "variable_compensation",
    "bonus": "bonus",
}


def effective_value(f: ExtractedOfferField) -> str | None:
    if f.confirmation_state == ConfirmationState.REJECTED:
        return None
    return f.candidate_value if f.candidate_value is not None else f.value


def confirm_extraction(
    db: Session, user: User, doc_id: uuid.UUID, decisions: list[dict], confirm_all: bool
) -> OfferDocument:
    from app.services import verification_service

    doc, offer = document_service.get_document_for_user(db, user, doc_id, owner_only=True)
    if offer.source != OfferSource.CANDIDATE_SUBMITTED:
        raise Forbidden("Extraction confirmation applies to candidate-submitted offers", code="NOT_CANDIDATE_OFFER")
    if doc.processing_status not in (
        DocumentStatus.AWAITING_CONFIRMATION,
        DocumentStatus.NEEDS_REVIEW,
        DocumentStatus.CONFIRMED,
    ):
        raise Conflict(f"Document is {doc.processing_status.value}; nothing to confirm yet", code="NOT_READY")
    fields = {
        f.field_name: f
        for f in db.execute(select(ExtractedOfferField).where(ExtractedOfferField.document_id == doc.id)).scalars()
    }
    now = utcnow()
    for d in decisions:
        f = fields.get(d["field_name"])
        if f is None and d["action"] == "CORRECT":  # candidate supplies a field the extractor missed
            f = ExtractedOfferField(
                document_id=doc.id,
                offer_id=offer.id,
                field_name=d["field_name"],
                value=None,
                confidence=0.0,
                source="CANDIDATE",
                validation_state=FieldValidationState.NEEDS_CONFIRMATION,
            )
            db.add(f)
            fields[d["field_name"]] = f
        if f is None:
            raise ValidationFailed(f"Unknown field {d['field_name']}", code="UNKNOWN_FIELD")
        if d["action"] == "CONFIRM":
            f.confirmation_state = ConfirmationState.CONFIRMED
        elif d["action"] == "REJECT":
            f.confirmation_state = ConfirmationState.REJECTED
        else:
            new = (d.get("value") or "").strip()
            if not new:
                raise ValidationFailed("CORRECT requires a value", code="VALUE_REQUIRED")
            if d["field_name"] in DATE_FIELDS and parse_date(new) is None and not re.match(r"^\d{4}-\d{2}-\d{2}$", new):
                raise ValidationFailed(f"{d['field_name']} must be a valid date", code="INVALID_DATE")
            f.candidate_value = _normalize_value(d["field_name"], new)  # original f.value is preserved
            f.confirmation_state = ConfirmationState.CORRECTED
        f.confirmed_at = now
    if confirm_all:
        for f in fields.values():
            if f.confirmation_state == ConfirmationState.PENDING:
                f.confirmation_state = ConfirmationState.CONFIRMED
                f.confirmed_at = now
    _apply_to_offer(db, offer, fields)
    pending = [f for f in fields.values() if f.confirmation_state == ConfirmationState.PENDING]
    if not pending and doc.processing_status != DocumentStatus.CONFIRMED:
        document_service.set_doc_status(doc, DocumentStatus.CONFIRMED)
    audit_service.record(
        db,
        "EXTRACTION_CONFIRM",
        actor=user,
        resource_type="document",
        resource_id=doc.id,
        metadata={"decisions": len(decisions), "pending": len(pending)},
    )
    _auto_link_org(db, offer, fields)
    verification_service.run_verification(db, offer, actor=user, reason="Candidate confirmed extracted fields")
    db.commit()
    return doc


def _apply_to_offer(db: Session, offer: Offer, fields: dict[str, ExtractedOfferField]) -> None:
    changed = False
    comp = db.get(OfferCompensation, offer.id)
    for name, f in fields.items():
        if f.confirmation_state not in (ConfirmationState.CONFIRMED, ConfirmationState.CORRECTED):
            continue
        val = effective_value(f)
        if val is None:
            continue
        if name in _FIELD_TO_OFFER:
            attr = _FIELD_TO_OFFER[name]
            if name in DATE_FIELDS:
                new: object = parse_date(val)
            else:
                new = val
            if new is not None and getattr(offer, attr) != new:
                setattr(offer, attr, new)
                changed = True
        elif name in _FIELD_TO_COMP:
            amt = parse_amount(val)
            if amt is None:
                continue
            if comp is None:
                comp = OfferCompensation(offer_id=offer.id, benefits=[], currency=offer.currency)
                db.add(comp)
            setattr(comp, _FIELD_TO_COMP[name], amt)
            changed = True
        elif name == "benefits" and comp is not None:
            comp.benefits = [b.strip() for b in re.split(r"[;,]", val) if b.strip()][:20]
    if changed:
        offer.version += 1
        offer_service._write_version(db, offer, None, "applied candidate-confirmed extraction")


def _auto_link_org(db: Session, offer: Offer, fields: dict[str, ExtractedOfferField]) -> None:
    """Link only on a UNIQUE exact normalised-name match. Linking is a claim, not verification."""
    if offer.organization_id or offer.source != OfferSource.CANDIDATE_SUBMITTED:
        return
    f = fields.get("company_legal_name")
    val = (
        effective_value(f)
        if f and f.confirmation_state in (ConfirmationState.CONFIRMED, ConfirmationState.CORRECTED)
        else None
    )
    if not val:
        return
    norm = normalize_text(val)
    matches = db.execute(select(Organization).where(Organization.normalized_name == norm)).scalars().all()
    if len(matches) == 1:
        offer.organization_id = matches[0].id
        offer.version += 1
        offer_service._write_version(db, offer, None, "linked to organization by exact name match")
