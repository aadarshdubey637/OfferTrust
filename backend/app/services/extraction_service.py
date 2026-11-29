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
from app.repositories.common import get_or_404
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
    """A field value found by a rule or the AI, with its evidence location and confidence."""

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
    """Parse the date formats seen on offer letters; None if unrecognised."""
    raw = raw.strip().rstrip(".")
    for fmt in _DATE_FORMATS:
        try:
            return datetime.strptime(raw, fmt).date()
        except ValueError:
            continue
    return None


def parse_amount(raw: str) -> float | None:
    """Parse an amount such as '12,00,000' or '12.5 LPA' into a number."""
    m = re.search(_AMT, raw)
    try:
        return float(m.group(0).replace(",", "")) if m else None
    except ValueError:
        return None


def detect_currency(text: str) -> str | None:
    """Guess the currency from symbols and codes in the text."""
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
    """Text of one page and how it was obtained (embedded or OCR)."""

    page: int
    text: str
    source: str  # TEXT_LAYER | OCR
    confidence: float


def extract_pages(data: bytes, deadline: float) -> list[PageText]:
    """Per-page text from a PDF, falling back to OCR for pages with no text."""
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
    """Deterministic extraction of offer fields with evidence snippets."""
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
    clauses = collect_clause_terms(pages)
    if clauses:
        found["offer_terms"] = clauses
    return found


_CLAUSE_SENTENCE = re.compile(
    r"[^.\n]*\b(?:probation|notice period|service bond|bond|minimum service|liquidated damages|penalty"
    r"|non[- ]?compete|restrictive covenant)\b[^.\n]*\.?",
    re.I,
)
_MAX_CLAUSES = 6


def collect_clause_terms(pages: list[PageText]) -> Candidate | None:
    """Gather every probation, notice, bond, penalty or non-compete sentence into one ``offer_terms`` value.

    The labelled rule only keeps the first "Probation:" line; letters usually state these terms as
    prose spread over the page, so the assistant's clause explainer needs all of them. Text is copied
    verbatim (never paraphrased) and capped at six sentences.
    """
    hits: list[str] = []
    first: tuple[PageText, re.Match[str]] | None = None
    for p in pages:
        for m in _CLAUSE_SENTENCE.finditer(p.text):
            sentence = " ".join(m.group(0).split())
            if len(sentence) >= 8 and sentence not in hits:
                hits.append(sentence)
                first = first or (p, m)
    if first is None:
        return None
    hits = hits[:_MAX_CLAUSES]
    page, match = first
    conf = 0.8 * (page.confidence if page.source == "OCR" else 1.0)
    source = "OCR" if page.source == "OCR" else "RULE"
    return Candidate(" ".join(hits), round(conf, 3), page.page, match.start(), match.end(), hits[0][:300], source)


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


def _forensics(data: bytes, max_pages: int) -> dict:
    """Forensic signals for the PDF; best-effort, so a failure never fails processing."""
    from app.services import forensics_service

    try:
        return forensics_service.analyze_pdf(data, max_pages)
    except Exception:
        return {"version": forensics_service.VERSION, "signals": [], "error": True}


def _store_fields(db: Session, doc: OfferDocument, found: dict[str, Candidate]) -> None:
    """Persist the extracted candidates as PENDING fields awaiting the candidate's confirmation."""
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


def _extract_and_store(db: Session, doc: OfferDocument, pages: list, text: str, analysis: dict) -> None:
    """Rule extraction (plus guarded AI help) for a readable document; sets the resulting document status."""
    hits = detect_prompt_injection(text)
    analysis["injection_hits"] = hits
    found = rule_extract(pages)
    if not hits:  # never feed an apparently hostile document to the model
        found = _merge_ai(found, text, analysis)
    _store_fields(db, doc, found)
    if not hits:
        analysis["ai_notes"] = _ai_notes(found)
    doc.analysis = analysis
    document_service.set_doc_status(doc, DocumentStatus.AWAITING_CONFIRMATION)


def _run_pipeline(db: Session, doc: OfferDocument) -> None:
    """Read the stored PDF, run forensics, fingerprint it and extract fields."""
    from app.core.storage import get_storage
    from app.services import duplicate_service

    s = get_settings()
    deadline = time.monotonic() + s.processing_timeout_seconds
    data = get_storage().get(doc.storage_object_id)
    pages = extract_pages(data, deadline)
    text = "\n".join(p.text for p in pages)
    usable = len(text.strip()) >= 30
    analysis: dict = {"text_chars": len(text.strip()), "injection_hits": [], "ai_used": False}
    doc.text_source = pages[0].source if pages and usable else "NONE"
    if any(p.source == "OCR" for p in pages):
        analysis["ocr_confidence"] = round(sum(p.confidence for p in pages) / len(pages), 3)
    analysis["forensics"] = _forensics(data, s.max_pdf_pages)
    duplicate_service.create_fingerprint(db, doc, normalize_text(text) if usable else "")
    db.query(ExtractedOfferField).filter(ExtractedOfferField.document_id == doc.id).delete()
    if usable:
        _extract_and_store(db, doc, pages, text, analysis)
        return
    analysis["reason"] = "NO_TEXT_AND_OCR_UNAVAILABLE" if not get_ocr().available else "NO_TEXT"
    doc.analysis = analysis
    document_service.set_doc_status(doc, DocumentStatus.NEEDS_REVIEW, "No readable text could be extracted")


def _record_failure(db: Session, doc_id: uuid.UUID, reason: str) -> None:
    db.rollback()
    document_service.set_doc_status(get_or_404(db, OfferDocument, doc_id), DocumentStatus.FAILED, reason)
    db.commit()


def process_document(db: Session, doc_id: uuid.UUID) -> OfferDocument | None:
    """Idempotent pipeline step. Only a STORED (or FAILED, retry) document is processed."""
    from app.services import fraud_signals, verification_service

    doc = db.get(OfferDocument, doc_id)
    if doc is None:
        return None
    if doc.processing_status not in (DocumentStatus.STORED, DocumentStatus.FAILED):
        return doc  # already processed / in progress: do not repeat work
    max_attempts = get_settings().processing_max_attempts
    if doc.processing_status == DocumentStatus.FAILED and doc.processing_attempts >= max_attempts:
        return doc
    doc.processing_attempts += 1
    document_service.set_doc_status(doc, DocumentStatus.PROCESSING)
    db.commit()
    verification_service.mark_processing(db, get_or_404(db, Offer, doc.offer_id))
    db.commit()
    try:
        _run_pipeline(db, doc)
        db.commit()
    except TimeoutError:
        _record_failure(db, doc_id, "Processing timed out")
    except Exception as exc:  # unexpected – record only the exception class, never document content
        _record_failure(db, doc_id, f"Processing error: {type(exc).__name__}")
    doc = get_or_404(db, OfferDocument, doc_id)
    audit_service.record(
        db,
        "DOCUMENT_PROCESSED",
        actor_id=None,
        resource_type="document",
        resource_id=doc.id,
        metadata={"status": doc.processing_status.value, "attempt": doc.processing_attempts},
    )
    offer = get_or_404(db, Offer, doc.offer_id)
    verification_service.run_verification(db, offer, actor=None, reason="Document processed")
    fraud_signals.aggregate_signals(db)  # refresh privacy-safe duplicate-reuse leads for reviewers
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
    """The value a field currently stands at: the candidate's correction, else the extracted value."""
    if f.confirmation_state == ConfirmationState.REJECTED:
        return None
    return f.candidate_value if f.candidate_value is not None else f.value


def _field_for_decision(db: Session, doc: OfferDocument, offer: Offer, fields: dict, d: dict) -> ExtractedOfferField:
    """The field a decision targets; a CORRECT may introduce a field the extractor missed."""
    f = fields.get(d["field_name"])
    if f is None and d["action"] == "CORRECT":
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
    return f


def _apply_decision(f: ExtractedOfferField, d: dict) -> None:
    """Apply CONFIRM / REJECT / CORRECT to a field. The original extracted value is always preserved."""
    if d["action"] == "CONFIRM":
        f.confirmation_state = ConfirmationState.CONFIRMED
        return
    if d["action"] == "REJECT":
        f.confirmation_state = ConfirmationState.REJECTED
        return
    new = (d.get("value") or "").strip()
    if not new:
        raise ValidationFailed("CORRECT requires a value", code="VALUE_REQUIRED")
    if d["field_name"] in DATE_FIELDS and parse_date(new) is None and not re.match(r"^\d{4}-\d{2}-\d{2}$", new):
        raise ValidationFailed(f"{d['field_name']} must be a valid date", code="INVALID_DATE")
    f.candidate_value = _normalize_value(d["field_name"], new)
    f.confirmation_state = ConfirmationState.CORRECTED


def confirm_extraction(
    db: Session, user: User, doc_id: uuid.UUID, decisions: list[dict], confirm_all: bool
) -> OfferDocument:
    """Apply the candidate's field decisions, write confirmed values to the offer and re-run verification."""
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
        f = _field_for_decision(db, doc, offer, fields, d)
        _apply_decision(f, d)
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


def _apply_offer_field(offer: Offer, name: str, val: str) -> bool:
    """Copy a confirmed plain field onto the offer; True when the offer changed."""
    attr = _FIELD_TO_OFFER[name]
    new: object = parse_date(val) if name in DATE_FIELDS else val
    if new is None or getattr(offer, attr) == new:
        return False
    setattr(offer, attr, new)
    return True


def _apply_to_offer(db: Session, offer: Offer, fields: dict[str, ExtractedOfferField]) -> None:
    """Write every confirmed/corrected field to the offer and its compensation, versioning the offer on change."""
    changed = False
    comp = db.get(OfferCompensation, offer.id)
    for name, f in fields.items():
        val = effective_value(f)
        if val is None or f.confirmation_state not in (ConfirmationState.CONFIRMED, ConfirmationState.CORRECTED):
            continue
        if name in _FIELD_TO_OFFER:
            changed |= _apply_offer_field(offer, name, val)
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
