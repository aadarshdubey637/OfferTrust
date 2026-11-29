"""Secure PDF upload, validation, private storage, access-controlled download."""

from __future__ import annotations

import os
import re
import uuid

import pymupdf
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import Conflict, Forbidden, InvalidTransition, NotFound, PayloadTooLarge, ValidationFailed
from app.core.permissions import get_membership, is_admin
from app.core.security import sha256_hex
from app.core.storage import get_storage
from app.integrations.storage.malware import get_scanner
from app.models import ExtractedOfferField, Offer, OfferDocument, User
from app.models.enums import DocumentStatus, OfferSource
from app.services import audit_service, offer_service

MAX_DOCS_PER_OFFER = 5
_ACTIVE_CONTENT = re.compile(r"/(JavaScript|JS|Launch|EmbeddedFile|OpenAction|RichMedia)(?![A-Za-z])")

DOC_TRANSITIONS: dict[DocumentStatus, set[DocumentStatus]] = {
    DocumentStatus.STORED: {DocumentStatus.PROCESSING},
    DocumentStatus.PROCESSING: {
        DocumentStatus.AWAITING_CONFIRMATION,
        DocumentStatus.NEEDS_REVIEW,
        DocumentStatus.FAILED,
    },
    DocumentStatus.AWAITING_CONFIRMATION: {DocumentStatus.CONFIRMED, DocumentStatus.PROCESSING},
    DocumentStatus.NEEDS_REVIEW: {DocumentStatus.CONFIRMED, DocumentStatus.PROCESSING},
    DocumentStatus.FAILED: {DocumentStatus.PROCESSING},  # controlled retry
    DocumentStatus.CONFIRMED: set(),
}


def set_doc_status(doc: OfferDocument, new: DocumentStatus, error: str | None = None) -> None:
    if new != doc.processing_status and new not in DOC_TRANSITIONS[doc.processing_status]:
        raise InvalidTransition(f"Document cannot move from {doc.processing_status.value} to {new.value}")
    doc.processing_status = new
    doc.processing_error = error[:300] if error else None


def _safe_label(filename: str | None) -> str:
    base = os.path.basename((filename or "document.pdf").replace("\\", "/"))
    return re.sub(r"[^A-Za-z0-9._ -]", "_", base)[:100] or "document.pdf"


def validate_pdf(filename: str | None, content_type: str | None, data: bytes) -> int:
    """All three signals (extension, MIME, magic bytes) must agree, then the file must parse safely."""
    s = get_settings()
    if not data:
        raise ValidationFailed("Empty file", code="EMPTY_FILE")
    if len(data) > s.max_upload_bytes:
        raise PayloadTooLarge(f"File exceeds {s.max_upload_bytes} bytes", code="FILE_TOO_LARGE")
    if not (filename or "").lower().endswith(".pdf"):
        raise ValidationFailed("Only .pdf files are accepted", code="INVALID_EXTENSION")
    if (content_type or "").split(";")[0].strip().lower() != "application/pdf":
        raise ValidationFailed("Content-Type must be application/pdf", code="INVALID_MIME_TYPE")
    if not data.startswith(b"%PDF-"):
        raise ValidationFailed("File is not a PDF (bad signature)", code="INVALID_FILE_SIGNATURE")
    try:
        with pymupdf.open(stream=data, filetype="pdf") as doc:
            if doc.is_encrypted or doc.needs_pass:
                raise ValidationFailed("Encrypted PDFs are not supported", code="ENCRYPTED_PDF")
            pages = doc.page_count
            if pages < 1:
                raise ValidationFailed("PDF has no pages", code="CORRUPT_PDF")
            if pages > s.max_pdf_pages:
                raise ValidationFailed(f"PDF exceeds {s.max_pdf_pages} pages", code="TOO_MANY_PAGES")
            doc.load_page(0)  # force a structural parse
            # Inspect PDF object dictionaries (not compressed stream bytes) for active/embedded content.
            for xref in range(1, doc.xref_length()):
                try:
                    obj = doc.xref_object(xref, compressed=False)
                except Exception:
                    continue
                if _ACTIVE_CONTENT.search(obj):
                    raise ValidationFailed("PDF contains active or embedded content", code="ACTIVE_CONTENT_REJECTED")
            return pages
    except ValidationFailed:
        raise
    except Exception:
        raise ValidationFailed("PDF is corrupted or unreadable", code="CORRUPT_PDF") from None


def upload_document(
    db: Session, user: User, offer_id: uuid.UUID, filename: str | None, content_type: str | None, data: bytes
) -> OfferDocument:
    offer = offer_service.load_offer_for_user(db, user, offer_id, org_permission="ISSUE_OFFERS", allow_admin=False)
    is_owner = offer.candidate_id == user.id
    issuer = offer.source == OfferSource.ISSUER_ISSUED and not is_owner
    if not (is_owner or issuer):
        raise Forbidden(
            "Only the candidate (or the issuing organization) can upload documents", code="UPLOAD_FORBIDDEN"
        )
    count = db.scalar(select(func.count()).select_from(OfferDocument).where(OfferDocument.offer_id == offer.id)) or 0
    if count >= MAX_DOCS_PER_OFFER:
        raise Conflict("Document limit reached for this offer", code="DOCUMENT_LIMIT")
    try:
        pages = validate_pdf(filename, content_type, data)
    except Exception as exc:
        audit_service.record_isolated(
            "DOCUMENT_UPLOAD",
            actor_id=user.id,
            resource_type="offer",
            resource_id=offer.id,
            outcome="REJECTED",
            metadata={"code": getattr(exc, "code", "ERROR")},
        )
        raise
    scan = get_scanner().scan(data)
    if scan == "INFECTED":
        audit_service.record_isolated(
            "DOCUMENT_UPLOAD",
            actor_id=user.id,
            resource_type="offer",
            resource_id=offer.id,
            outcome="REJECTED",
            metadata={"code": "MALWARE_DETECTED"},
        )
        raise ValidationFailed("File failed malware scan", code="MALWARE_DETECTED")
    object_id = get_storage().put(data)  # random id; the user-supplied filename is never used as a path
    doc = OfferDocument(
        offer_id=offer.id,
        storage_object_id=object_id,
        display_name=_safe_label(filename),
        document_hash=sha256_hex(data),
        file_size=len(data),
        page_count=pages,
        processing_status=DocumentStatus.STORED,
        scan_result=scan,
        uploaded_by=user.id,
    )
    db.add(doc)
    db.flush()
    audit_service.record(
        db,
        "DOCUMENT_UPLOAD",
        actor=user,
        resource_type="document",
        resource_id=doc.id,
        metadata={"offer_id": str(offer.id), "pages": pages, "size": len(data), "scan": scan},
    )
    try:
        db.commit()
    except Exception:
        get_storage().delete(object_id)
        raise
    return doc


def get_document_for_user(
    db: Session, user: User, doc_id: uuid.UUID, *, owner_only: bool = False
) -> tuple[OfferDocument, Offer]:
    """404 unless user is the candidate, a member of the issuing org (issued offers), or (metadata) an admin."""
    doc = db.get(OfferDocument, doc_id)
    offer = db.get(Offer, doc.offer_id) if doc else None
    if doc is None or offer is None:
        raise NotFound("Document not found")
    if offer.candidate_id == user.id:
        return doc, offer
    if not owner_only:
        if (
            offer.source == OfferSource.ISSUER_ISSUED
            and offer.organization_id
            and get_membership(db, offer.organization_id, user.id)
        ):
            return doc, offer
        if is_admin(user):
            return doc, offer
    raise NotFound("Document not found")


def list_documents(db: Session, user: User, offer_id: uuid.UUID) -> list[OfferDocument]:
    offer = offer_service.load_offer_for_user(db, user, offer_id)
    return list(
        db.execute(
            select(OfferDocument).where(OfferDocument.offer_id == offer.id).order_by(OfferDocument.uploaded_at)
        ).scalars()
    )


def download(db: Session, user: User, doc_id: uuid.UUID) -> tuple[bytes, str]:
    doc, offer = get_document_for_user(db, user, doc_id)
    if is_admin(user) and offer.candidate_id != user.id:
        raise Forbidden("Administrators cannot download private offer documents", code="ADMIN_DOWNLOAD_FORBIDDEN")
    data = get_storage().get(doc.storage_object_id)
    audit_service.record(db, "DOCUMENT_DOWNLOAD", actor=user, resource_type="document", resource_id=doc.id)
    db.commit()
    return data, doc.display_name or "offer.pdf"


def extraction_view(db: Session, user: User, doc_id: uuid.UUID) -> tuple[OfferDocument, list[ExtractedOfferField]]:
    doc, offer = get_document_for_user(db, user, doc_id)
    if offer.candidate_id != user.id and not (
        offer.organization_id and get_membership(db, offer.organization_id, user.id)
    ):
        raise Forbidden("Extraction details are private to the candidate and issuer", code="EXTRACTION_FORBIDDEN")
    fields = list(
        db.execute(
            select(ExtractedOfferField)
            .where(ExtractedOfferField.document_id == doc.id)
            .order_by(ExtractedOfferField.field_name)
        ).scalars()
    )
    return doc, fields
