"""OCR fallback (Tesseract via pytesseract, optional). Returns text + mean confidence in [0, 1]."""

from __future__ import annotations

import io
import logging
from dataclasses import dataclass
from typing import Protocol

log = logging.getLogger(__name__)


@dataclass
class OCRPage:
    page: int
    text: str
    confidence: float


class OCRProvider(Protocol):
    available: bool

    def ocr_pdf(self, data: bytes, max_pages: int) -> list[OCRPage]: ...


class NullOCR:
    available = False

    def ocr_pdf(self, data: bytes, max_pages: int) -> list[OCRPage]:
        return []


class TesseractOCR:
    def __init__(self):
        try:
            import pytesseract

            pytesseract.get_tesseract_version()
            self._pt = pytesseract
            self.available = True
        except Exception:
            self._pt = None
            self.available = False

    def ocr_pdf(self, data: bytes, max_pages: int) -> list[OCRPage]:
        if not self.available:
            return []
        import pymupdf
        from PIL import Image

        out: list[OCRPage] = []
        with pymupdf.open(stream=data, filetype="pdf") as doc:
            for i, page in enumerate(doc):
                if i >= max_pages:
                    break
                pix = page.get_pixmap(dpi=200)
                img = Image.open(io.BytesIO(pix.tobytes("png")))
                d = self._pt.image_to_data(img, output_type=self._pt.Output.DICT)
                words, confs = [], []
                for w, c in zip(d["text"], d["conf"], strict=False):
                    if w.strip() and float(c) >= 0:
                        words.append(w)
                        confs.append(float(c) / 100.0)
                out.append(OCRPage(i + 1, " ".join(words), sum(confs) / len(confs) if confs else 0.0))
        return out


_override: OCRProvider | None = None
_default: OCRProvider | None = None


def set_ocr(p: OCRProvider | None) -> None:
    global _override
    _override = p


def get_ocr() -> OCRProvider:
    global _default
    if _override is not None:
        return _override
    if _default is None:
        _default = TesseractOCR()
    return _default
