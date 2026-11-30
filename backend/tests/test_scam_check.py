"""Public scam check: flags, privacy (nothing stored), input validation and rate limiting."""

import pymupdf

from app.core.config import get_settings
from app.core.database import get_session_factory
from app.models import AuditLog

URL = "/api/v1/public/scam-check"


def _pdf(text: str) -> bytes:
    doc = pymupdf.open()
    page = doc.new_page()
    page.insert_text((72, 72), text)
    data = doc.tobytes()
    doc.close()
    return data


def _post(client, data: bytes, name="offer.pdf", ctype="application/pdf", **form):
    return client.post(URL, files={"file": (name, data, ctype)}, data=form)


def test_scam_letter_is_flagged_high(client):
    r = _post(
        client,
        _pdf("Pay registration fee Rs. 5000 within 24 hours. Contact hr.jobs@gmail.com on WhatsApp. Share Aadhaar."),
    )
    assert r.status_code == 200
    body = r.json()
    codes = {f["code"] for f in body["flags"]}
    assert body["level"] == "HIGH_CONCERN"
    assert {"FEE_REQUESTED", "MESSAGING_APP", "URGENCY", "FREE_MAIL_CONTACT", "PERSONAL_DOCS"} <= codes
    assert body["flags"][0]["severity"] == "HIGH" and "not proof" in body["disclaimer"]


def test_clean_letter_is_never_called_safe(client):
    body = _post(client, _pdf("Offer of employment as Analyst. Annual CTC 800000. Joining 1 Jan.")).json()
    assert body["level"] == "NO_RED_FLAGS_FOUND" and "genuine" in body["disclaimer"]


def test_sender_email_domain_is_checked(client):
    body = _post(client, _pdf("Offer of employment as Analyst."), sender_email="hr@yahoo.com").json()
    assert body["level"] == "REVIEW" and body["flags"][0]["code"] == "FREE_MAIL_CONTACT"


def test_nothing_is_stored_or_echoed(client):
    db = get_session_factory()()
    before = db.query(AuditLog).count()
    secret = "Priya Sharma secret-token-12345"
    text = _post(client, _pdf(f"Dear {secret}. Offer of employment.")).text
    assert secret not in text and "Priya" not in text
    assert db.query(AuditLog).count() == before
    db.close()


def test_rejects_non_pdf_and_oversize(client):
    assert _post(client, b"MZ not a pdf", name="x.exe", ctype="application/octet-stream").status_code == 422
    assert _post(client, b"%PDF-1.4 " + b"0" * (get_settings().max_upload_bytes + 10)).status_code in (413, 422)


def test_rate_limited(client):
    pdf = _pdf("Offer of employment.")
    codes = [_post(client, pdf).status_code for _ in range(12)]
    assert 429 in codes
