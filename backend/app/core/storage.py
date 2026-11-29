"""Private object storage. Local-disk backend; swap for S3/Supabase by implementing the same interface."""

from __future__ import annotations

import os
import secrets
from pathlib import Path
from typing import Protocol

from app.core.config import get_settings


class ObjectStorage(Protocol):
    """Interface for private object storage."""

    def put(self, data: bytes) -> str:
        """Store bytes and return their opaque object id."""

    def get(self, object_id: str) -> bytes:
        """Read the bytes of a stored object."""

    def delete(self, object_id: str) -> None:
        """Remove a stored object."""


class LocalPrivateStorage:
    """Files live outside any static/served directory under random, non-guessable names."""

    def __init__(self, root: str):
        self.root = Path(root).resolve()
        self.root.mkdir(parents=True, exist_ok=True)

    def _path(self, object_id: str) -> Path:
        if not object_id.isalnum() or len(object_id) != 48:
            raise ValueError("invalid object id")
        return self.root / object_id[:2] / object_id

    def put(self, data: bytes) -> str:
        """Write bytes to a new file with a random name and 0600 permissions."""
        object_id = secrets.token_hex(24)
        path = self._path(object_id)
        path.parent.mkdir(parents=True, exist_ok=True)
        with open(path, "xb") as fh:
            fh.write(data)
        try:
            os.chmod(path, 0o600)
        except OSError:
            pass
        return object_id

    def get(self, object_id: str) -> bytes:
        """Read a stored file by object id."""
        return self._path(object_id).read_bytes()

    def delete(self, object_id: str) -> None:
        """Delete a stored file if it exists."""
        self._path(object_id).unlink(missing_ok=True)


_storage: ObjectStorage | None = None


def get_storage() -> ObjectStorage:
    """The configured storage backend."""
    global _storage
    if _storage is None:
        _storage = LocalPrivateStorage(get_settings().storage_dir)
    return _storage


def set_storage(storage: ObjectStorage | None) -> None:
    """Replace the storage backend (used by tests)."""
    global _storage
    _storage = storage
