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
        parts = [int(g) if g else d for g, d in zip(m.groups(), (1970, 1, 1, 0, 0, 0), strict=False)]
        return datetime(*parts)
    except ValueError:
        return None


def analyze_pdf(data: bytes, max_pages: int = 20) -> dict:
    signals: list[dict] = []
    meta_out: dict = {}

    # 1. saved more than once? (a linearized file legitimately carries two %%EOF markers)
    eofs = data.count(b"%%EOF") - (1 if b"/Linearized" in data[:2048] else 0)
    editor = None
    with pymupdf.open(stream=data, filetype="pdf") as doc:
        md = doc.metadata or {}
        producer, creator = (md.get("producer") or ""), (md.get("creator") or "")
        meta_out = {"producer": producer[:80], "creator": creator[:80]}
        tool = f"{producer} {creator}".lower()
        editor = next((t for t in EDITOR_TOOLS if t in tool), None)
        if editor:
            signals.append(_sig("EDITING_TOOL", "MEDIUM", f"Produced or last saved with a PDF editing tool ({editor})"))
        created, modified = _pdf_date(md.get("creationDate")), _pdf_date(md.get("modDate"))
        if created and modified and (modified - created).total_seconds() > 86400:
            signals.append(
                _sig(
                    "MODIFIED_AFTER_CREATION",
                    "LOW",
                    f"Modified {(modified - created).days} day(s) after it was created",
                )
            )
        if eofs > 1:
            sev = "MEDIUM" if editor else "LOW"
            signals.append(
                _sig(
                    "INCREMENTAL_UPDATE",
                    sev,
                    f"The file was saved {eofs} times; content may have been edited after creation",
                )
            )

        font_spans: dict[str, int] = {}
        font_numeric: dict[str, int] = {}
        hidden = tiny = covered = 0
        for pno, page in enumerate(doc):
            if pno >= max_pages:
                break
            imgs = []
            page_area = max(page.rect.width * page.rect.height, 1)
            try:
                imgs = [
                    pymupdf.Rect(i["bbox"])
                    for i in page.get_image_info()
                    if pymupdf.Rect(i["bbox"]).get_area() < 0.25 * page_area
                ]
            except Exception:
                imgs = []
            for block in page.get_text("dict").get("blocks", []):
                for line in block.get("lines", []):
                    for span in line.get("spans", []):
                        text = span.get("text", "")
                        if not text.strip():
                            continue
                        fam = _family(span.get("font", ""))
                        font_spans[fam] = font_spans.get(fam, 0) + 1
                        has_num = bool(_DIGITS.search(text))
                        if has_num:
                            font_numeric[fam] = font_numeric.get(fam, 0) + 1
                        if span.get("color") == 0xFFFFFF:
                            hidden += 1
                        elif span.get("size", 10) < 2:
                            tiny += 1
                        if has_num and imgs:
                            r = pymupdf.Rect(span["bbox"])
                            if any(r.intersects(i) for i in imgs):
                                covered += 1
        if hidden:
            signals.append(_sig("HIDDEN_TEXT", "HIGH", f"{hidden} text run(s) are white and invisible to a reader"))
        if tiny:
            signals.append(_sig("TINY_TEXT", "MEDIUM", f"{tiny} text run(s) are too small to read"))
        if covered:
            signals.append(
                _sig("IMAGE_OVER_FIGURES", "MEDIUM", f"A small image overlaps {covered} text run(s) containing numbers")
            )
        if len(font_spans) >= 2:
            body = max(font_spans, key=font_spans.get)
            for fam, n in font_spans.items():
                if fam != body and n <= 2 and font_numeric.get(fam, 0) == n:
                    signals.append(
                        _sig(
                            "NUMERIC_FONT_MISMATCH",
                            "MEDIUM",
                            "Some figures use a typeface that appears nowhere else in the document",
                        )
                    )
                    break
    return {"version": VERSION, "signals": signals, "metadata": meta_out}
