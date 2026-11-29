"""Rule-based offer field extraction: regex tables, date/amount/currency parsing, PDF text pages and clause terms."""

from __future__ import annotations

import re
import time
from dataclasses import dataclass
from datetime import date, datetime

import pymupdf

from app.core.config import get_settings
from app.integrations.ocr.ocr import get_ocr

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
