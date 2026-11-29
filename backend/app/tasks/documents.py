"""Background jobs. Uses FastAPI BackgroundTasks (in-process) with an idempotent, retry-aware worker.

Upgrade path: the same `process_document_task(document_id)` can be enqueued on Celery/RQ with Redis;
`extraction_service.process_document` is idempotent (only STORED/FAILED documents run, bounded attempts).
"""

import logging
import uuid

from app.core.database import get_session_factory
from app.services import extraction_service

log = logging.getLogger(__name__)


def process_document_task(document_id: uuid.UUID) -> None:
    """Background entry point that opens its own session and processes one document."""
    db = get_session_factory()()
    try:
        extraction_service.process_document(db, document_id)
    except Exception as exc:  # never crash the worker; status/error are recorded on the document
        db.rollback()
        log.error("document processing crashed: %s", type(exc).__name__)
    finally:
        db.close()
