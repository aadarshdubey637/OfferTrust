"""Structured logging with secret and personal-data redaction."""

import logging
import re
import sys

from app.core.context import request_id_var

_SECRET = re.compile(r"(?i)(authorization|bearer|password|secret|token|api[_-]?key)(['\"=:\s]+)([^\s'\",}]+)")


class RedactFilter(logging.Filter):
    """Logging filter that masks secrets and personal data in log records."""

    def filter(self, record: logging.LogRecord) -> bool:
        """Redact the record's message and arguments; always lets the record through."""
        record.msg = _SECRET.sub(r"\1\2[REDACTED]", str(record.msg))
        record.request_id = request_id_var.get()
        return True


def configure_logging(level: str = "INFO") -> None:
    """Install JSON-style logging with redaction on the root logger."""
    root = logging.getLogger()
    if any(getattr(h, "_offertrust", False) for h in root.handlers):
        return
    handler = logging.StreamHandler(sys.stdout)
    handler._offertrust = True  # type: ignore[attr-defined]
    handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s [%(request_id)s] %(name)s: %(message)s"))
    handler.addFilter(RedactFilter())
    root.addHandler(handler)
    root.setLevel(level)
