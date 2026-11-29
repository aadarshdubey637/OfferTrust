"""PDF forensic signals. Heuristics that make editing and tampering *visible* to reviewers.

They never prove forgery and never decide anything: a WARN routes the offer to human review, and a clean result
is not proof of authenticity (verification still needs the issuer). No document text is stored or returned.
"""

from __future__ import annotations

import re
from datetime import datetime

import pymupdf

VERSION = "forensics-v1"
# Online/ad-hoc PDF editors. Word processors and normal exporters are deliberately NOT listed.
EDITOR_TOOLS = (
    "ilovepdf",
    "smallpdf",
    "sejda",
    "pdfescape",
    "pdf24",
    "pdfsimpli",
    "pdffiller",
    "soda pdf",
    "foxit phantom",
    "pdf-xchange editor",
    "photoshop",
    "gimp",
)
_SUBSET = re.compile(r"^[A-Z]{6}\+")
_STYLE = re.compile(r"[-,_ ]?(bold|italic|oblique|regular|roman|medium|light|semibold|black|mt)+$", re.I)
_DIGITS = re.compile(r"\d{2,}")


def _sig(code: str, severity: str, message: str) -> dict:
    return {"code": code, "severity": severity, "message": message}


def _family(font: str) -> str:
    f = _SUBSET.sub("", font or "")
    return _STYLE.sub("", f).lower()


def _pdf_date(raw: str | None) -> datetime | None:
    if not raw:
        return None
    m = re.match(r"D:(\d{4})(\d{2})?(\d{2})?(\d{2})?(\d{2})?(\d{2})?", raw)
    if not m:
        return None
    try:
        y, mo, d, h, mi, sec = (
            int(g) if g else dflt for g, dflt in zip(m.groups(), (1970, 1, 1, 0, 0, 0), strict=False)
        )
        return datetime(y, mo, d, h, mi, sec)
    except ValueError:
        return None


def _metadata_signals(data: bytes, md: dict) -> tuple[list[dict], dict]:
    """Signals from the document info dictionary and the file's save history."""
    # a linearized file legitimately carries two %%EOF markers
    eofs = data.count(b"%%EOF") - (1 if b"/Linearized" in data[:2048] else 0)
    producer, creator = (md.get("producer") or ""), (md.get("creator") or "")
    tool = f"{producer} {creator}".lower()
    editor = next((t for t in EDITOR_TOOLS if t in tool), None)
    signals: list[dict] = []
    if editor:
        signals.append(_sig("EDITING_TOOL", "MEDIUM", f"Produced or last saved with a PDF editing tool ({editor})"))
    created, modified = _pdf_date(md.get("creationDate")), _pdf_date(md.get("modDate"))
    if created and modified and (modified - created).total_seconds() > 86400:
        days = (modified - created).days
        signals.append(_sig("MODIFIED_AFTER_CREATION", "LOW", f"Modified {days} day(s) after it was created"))
    if eofs > 1:
        msg = f"The file was saved {eofs} times; content may have been edited after creation"
        signals.append(_sig("INCREMENTAL_UPDATE", "MEDIUM" if editor else "LOW", msg))
    return signals, {"producer": producer[:80], "creator": creator[:80]}


def _small_images(page) -> list:
    """Rectangles of images small enough to be pasted over a figure (under a quarter of the page)."""
    page_area = max(page.rect.width * page.rect.height, 1)
    try:
        return [
            pymupdf.Rect(i["bbox"])
            for i in page.get_image_info()
            if pymupdf.Rect(i["bbox"]).get_area() < 0.25 * page_area
        ]
    except Exception:  # image info is best-effort; a failure just removes the overlap signal
        return []


class _SpanStats:
    """Counters gathered over the text spans of a document."""

    def __init__(self) -> None:
        self.font_spans: dict[str, int] = {}
        self.font_numeric: dict[str, int] = {}
        self.hidden = self.tiny = self.covered = 0

    def add(self, span: dict, imgs: list) -> None:
        """Fold one text span into the running counters."""
        text = span.get("text", "")
        if not text.strip():
            return
        fam = _family(span.get("font", ""))
        self.font_spans[fam] = self.font_spans.get(fam, 0) + 1
        has_num = bool(_DIGITS.search(text))
        if has_num:
            self.font_numeric[fam] = self.font_numeric.get(fam, 0) + 1
        if span.get("color") == 0xFFFFFF:
            self.hidden += 1
        elif span.get("size", 10) < 2:
            self.tiny += 1
        if has_num and imgs and any(pymupdf.Rect(span["bbox"]).intersects(i) for i in imgs):
            self.covered += 1


def _collect_spans(doc, max_pages: int) -> _SpanStats:
    stats = _SpanStats()
    for pno, page in enumerate(doc):
        if pno >= max_pages:
            break
        imgs = _small_images(page)
        for block in page.get_text("dict").get("blocks", []):
            for line in block.get("lines", []):
                for span in line.get("spans", []):
                    stats.add(span, imgs)
    return stats


def _numeric_font_mismatch(stats: _SpanStats) -> bool:
    if len(stats.font_spans) < 2:
        return False
    body = max(stats.font_spans, key=lambda f: stats.font_spans[f])
    return any(fam != body and n <= 2 and stats.font_numeric.get(fam, 0) == n for fam, n in stats.font_spans.items())


def _content_signals(stats: _SpanStats) -> list[dict]:
    signals = []
    if stats.hidden:
        signals.append(_sig("HIDDEN_TEXT", "HIGH", f"{stats.hidden} text run(s) are white and invisible to a reader"))
    if stats.tiny:
        signals.append(_sig("TINY_TEXT", "MEDIUM", f"{stats.tiny} text run(s) are too small to read"))
    if stats.covered:
        msg = f"A small image overlaps {stats.covered} text run(s) containing numbers"
        signals.append(_sig("IMAGE_OVER_FIGURES", "MEDIUM", msg))
    if _numeric_font_mismatch(stats):
        msg = "Some figures use a typeface that appears nowhere else in the document"
        signals.append(_sig("NUMERIC_FONT_MISMATCH", "MEDIUM", msg))
    return signals


def analyze_pdf(data: bytes, max_pages: int = 20) -> dict:
    """Run all forensic heuristics over a PDF and return {version, signals, metadata} (no document text)."""
    with pymupdf.open(stream=data, filetype="pdf") as doc:
        signals, meta_out = _metadata_signals(data, doc.metadata or {})
        signals += _content_signals(_collect_spans(doc, max_pages))
    return {"version": VERSION, "signals": signals, "metadata": meta_out}
