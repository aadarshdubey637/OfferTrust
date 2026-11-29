import pymupdf

from app.core.config import reset_settings_cache
from app.integrations.ocr.ocr import OCRPage, set_ocr
from app.models.enums import Role
from tests.helpers import auth, make_user, offer_pdf, upload


def _offer(client, email="c@example.com", name="Priya Sharma", org=None):
    make_user(email, Role.CANDIDATE, name)
    h = auth(client, email)
    body = {"job_title": "Engineer"}
    if org:
        body["organization_id"] = str(org)
    return h, client.post("/api/v1/offers", headers=h, json=body).json()


def _blank_pdf(pages=1):
    d = pymupdf.open()
    for _ in range(pages):
        d.new_page()
    out = d.tobytes()
    d.close()
    return out


def test_valid_pdf_is_stored_privately_with_random_name(client, tmp_path):
    h, o = _offer(client)
    r = upload(client, h, o["id"], offer_pdf(), name="../../etc/passwd.pdf")
    assert r.status_code == 202, r.text
    d = r.json()
    assert d["page_count"] == 1 and len(d["document_hash"]) == 64
    assert "storage" not in r.text and "/" not in d["display_name"] and ".." not in d["display_name"]
    assert d["processing_status"] in ("STORED", "PROCESSING", "AWAITING_CONFIRMATION")
    import os

    from app.core.config import get_settings

    root = get_settings().storage_dir
    files = [f for _, _, fs in os.walk(root) for f in fs]
    assert len(files) == 1 and "passwd" not in files[0] and len(files[0]) == 48


def test_rejects_non_pdf_variants(client):
    h, o = _offer(client)
    good = offer_pdf()
    cases = {
        "text file renamed .pdf": (
            b"hello world, definitely not a pdf" * 10,
            "a.pdf",
            "application/pdf",
            "INVALID_FILE_SIGNATURE",
        ),
        "wrong extension": (good, "offer.exe", "application/pdf", "INVALID_EXTENSION"),
        "wrong mime": (good, "offer.pdf", "image/png", "INVALID_MIME_TYPE"),
        "html as pdf": (
            b"<html><script>alert(1)</script></html>",
            "x.pdf",
            "application/pdf",
            "INVALID_FILE_SIGNATURE",
        ),
        "empty": (b"", "x.pdf", "application/pdf", "EMPTY_FILE"),
        "corrupt": (b"%PDF-1.7\n1 0 obj\n<< garbage >>\nendobj\n%%EOF", "x.pdf", "application/pdf", "CORRUPT_PDF"),
        "truncated": (good[: len(good) // 3], "x.pdf", "application/pdf", "CORRUPT_PDF"),
    }
    for label, (data, name, ctype, code) in cases.items():
        r = upload(client, h, o["id"], data, name, ctype)
        assert r.status_code in (422, 413), (label, r.status_code, r.text)
        assert r.json()["error"]["code"] == code, (label, r.json())
    assert client.get(f"/api/v1/offers/{o['id']}/documents", headers=h).json() == []


def test_oversized_and_too_many_pages(client, monkeypatch):
    h, o = _offer(client)
    monkeypatch.setenv("MAX_UPLOAD_BYTES", "2000")
    reset_settings_cache()
    r = upload(client, h, o["id"], offer_pdf() + b"0" * 5000)
    assert r.status_code == 413 and r.json()["error"]["code"] == "FILE_TOO_LARGE"
    monkeypatch.setenv("MAX_UPLOAD_BYTES", "5000000")
    monkeypatch.setenv("MAX_PDF_PAGES", "3")
    reset_settings_cache()
    r = upload(client, h, o["id"], _blank_pdf(5))
    assert r.status_code == 422 and r.json()["error"]["code"] == "TOO_MANY_PAGES"


def test_encrypted_pdf_rejected(client):
    h, o = _offer(client)
    d = pymupdf.open()
    d.new_page().insert_text((50, 50), "secret")
    enc = d.tobytes(encryption=pymupdf.PDF_ENCRYPT_AES_256, owner_pw="owner", user_pw="user")
    r = upload(client, h, o["id"], enc)
    assert r.status_code == 422 and r.json()["error"]["code"] == "ENCRYPTED_PDF"


def test_pdf_with_javascript_rejected(client):
    h, o = _offer(client)
    d = pymupdf.open()
    p = d.new_page()
    p.insert_text((50, 50), "hello")
    xref = d.get_new_xref()
    d.update_object(xref, "<< /S /JavaScript /JS (app.alert\\(1\\)) >>")
    d.xref_set_key(d.pdf_catalog(), "OpenAction", f"{xref} 0 R")
    r = upload(client, h, o["id"], d.tobytes())
    assert r.status_code == 422 and r.json()["error"]["code"] == "ACTIVE_CONTENT_REJECTED"


def test_upload_rate_limit(client, monkeypatch):
    h, o = _offer(client)
    monkeypatch.setenv("RL_UPLOAD", "2/3600")
    reset_settings_cache()
    codes = [upload(client, h, o["id"], offer_pdf(ref=f"R{i}")).status_code for i in range(4)]
    assert codes == [202, 202, 429, 429]


def test_download_requires_ownership_and_is_audited(client):
    h, o = _offer(client)
    doc = upload(client, h, o["id"], offer_pdf()).json()
    make_user("other@example.com")
    ho = auth(client, "other@example.com")
    assert client.get(f"/api/v1/documents/{doc['id']}/download", headers=ho).status_code == 404
    assert client.get(f"/api/v1/documents/{doc['id']}/download").status_code == 401
    r = client.get(f"/api/v1/documents/{doc['id']}/download", headers=h)
    assert r.status_code == 200 and r.content.startswith(b"%PDF-")
    assert "attachment" in r.headers["content-disposition"] and r.headers["cache-control"] == "private, no-store"
    make_user("va@example.com", Role.VERIFICATION_ADMIN)
    hv = auth(client, "va@example.com")
    logs = client.get("/api/v1/admin/audit-logs", headers=hv, params={"action": "DOCUMENT_DOWNLOAD"}).json()
    assert logs["total"] == 1


def test_low_confidence_fields_need_confirmation_and_ocr_path(client):
    h, o = _offer(client)

    class FakeOCR:
        available = True

        def ocr_pdf(self, data, max_pages):
            return [
                OCRPage(
                    1,
                    "Acme Technologies Pvt Ltd\nPosition: Senior Engineer\nAnnual CTC: INR 1,200,000\nDate: 15 March 2026",
                    0.5,
                )
            ]

    set_ocr(FakeOCR())
    doc = upload(client, h, o["id"], _blank_pdf()).json()  # image-only/blank page -> text layer empty -> OCR fallback
    ex = client.get(f"/api/v1/documents/{doc['id']}/extraction", headers=h).json()
    assert ex["document"]["text_source"] == "OCR" and ex["document"]["processing_status"] == "AWAITING_CONFIRMATION"
    f = {x["field_name"]: x for x in ex["fields"]}
    assert f["job_title"]["validation_state"] == "NEEDS_CONFIRMATION" and f["job_title"]["confidence"] < 0.7
    assert f["job_title"]["source"] == "OCR"


def test_unreadable_document_goes_to_needs_review_not_failure(client):
    h, o = _offer(client)
    doc = upload(client, h, o["id"], _blank_pdf()).json()
    st = client.get(f"/api/v1/documents/{doc['id']}/status", headers=h).json()
    assert st["processing_status"] == "NEEDS_REVIEW"
    v = client.get(f"/api/v1/offers/{o['id']}/verification", headers=h).json()
    assert v["verification_status"] != "VERIFIED"


def test_processing_is_idempotent_and_failure_is_recorded(client, db):
    from app.core.storage import get_storage
    from app.models import OfferDocument
    from app.services import extraction_service

    h, o = _offer(client)
    doc = upload(client, h, o["id"], offer_pdf()).json()
    import uuid

    did = uuid.UUID(doc["id"])
    before = db.get(OfferDocument, did).processing_attempts
    extraction_service.process_document(db, did)  # already AWAITING_CONFIRMATION -> no re-processing
    db.expire_all()
    assert db.get(OfferDocument, did).processing_attempts == before == 1
    # simulate a vanished object: a new upload whose file is deleted before processing
    d2 = upload(client, h, o["id"], offer_pdf(ref="OTHER")).json()
    row = db.get(OfferDocument, uuid.UUID(d2["id"]))
    get_storage().delete(row.storage_object_id)
    row.processing_status = "STORED"
    row.processing_attempts = 0
    db.commit()
    extraction_service.process_document(db, row.id)
    db.expire_all()
    r = db.get(OfferDocument, row.id)
    assert r.processing_status.value == "FAILED" and "FileNotFoundError" in r.processing_error
    v = client.get(f"/api/v1/offers/{o['id']}/verification", headers=h).json()
    integ = next(c for c in v["checks"] if c["check_type"] == "DOCUMENT_INTEGRITY")
    assert integ["result"] == "FAIL" and v["verification_status"] == "EVIDENCE_REVIEW"
