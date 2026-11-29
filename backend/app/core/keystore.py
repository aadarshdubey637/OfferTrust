"""Ed25519 signing-key management with key IDs and rotation support.

* The active private key comes from CREDENTIAL_SIGNING_KEY (base64 32-byte seed) – never from the DB.
* In development/test only, a key file is auto-generated under CREDENTIAL_KEY_DIR (git-ignored).
* Retired keys keep verifying old credentials via CREDENTIAL_RETIRED_PUBLIC_KEYS ({"kid": "b64pub"}).
* REVOKED_KEY_IDS (comma separated) marks compromised keys: credentials signed by them stop verifying.
"""

from __future__ import annotations

import base64
import json
import os
from pathlib import Path

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey, Ed25519PublicKey

from app.core.config import get_settings

_RAW = serialization.Encoding.Raw, serialization.PublicFormat.Raw


def _pub_b64(key: Ed25519PrivateKey | Ed25519PublicKey) -> str:
    pub = key.public_key() if isinstance(key, Ed25519PrivateKey) else key
    return base64.b64encode(pub.public_bytes(*_RAW)).decode()


def generate_seed_b64() -> str:
    """A new random Ed25519 seed, base64-encoded (for generating signing keys)."""
    seed = Ed25519PrivateKey.generate().private_bytes(
        serialization.Encoding.Raw, serialization.PrivateFormat.Raw, serialization.NoEncryption()
    )
    return base64.b64encode(seed).decode()


def _load_private() -> Ed25519PrivateKey:
    s = get_settings()
    if s.credential_signing_key:
        return Ed25519PrivateKey.from_private_bytes(base64.b64decode(s.credential_signing_key))
    if s.environment in ("production", "staging"):
        raise RuntimeError("CREDENTIAL_SIGNING_KEY is required outside development")
    path = Path(s.credential_key_dir) / f"{s.credential_key_id}.key"
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(generate_seed_b64())
        try:
            os.chmod(path, 0o600)
        except OSError:
            pass
    return Ed25519PrivateKey.from_private_bytes(base64.b64decode(path.read_text().strip()))


_cache: dict[tuple[str, str | None, str], Ed25519PrivateKey] = {}


def active_key_id() -> str:
    """Identifier of the key currently used to sign credentials."""
    return get_settings().credential_key_id


def active_private_key() -> Ed25519PrivateKey:
    """The active Ed25519 private key, derived from the configured seed."""
    s = get_settings()
    ck = (s.credential_key_id, s.credential_signing_key, s.credential_key_dir)
    if ck not in _cache:
        _cache[ck] = _load_private()
    return _cache[ck]


def active_public_b64() -> str:
    """The active public key, base64-encoded."""
    return _pub_b64(active_private_key())


def revoked_key_ids() -> set[str]:
    """Key ids whose signatures must no longer verify."""
    return {k.strip() for k in get_settings().revoked_key_ids.split(",") if k.strip()}


def public_key_for(key_id: str) -> Ed25519PublicKey | None:
    """Trusted public key for a key id, or None if unknown / revoked."""
    if key_id in revoked_key_ids():
        return None
    if key_id == active_key_id():
        return active_private_key().public_key()
    try:
        retired = json.loads(get_settings().credential_retired_public_keys or "{}")
        if key_id in retired:
            return Ed25519PublicKey.from_public_bytes(base64.b64decode(retired[key_id]))
    except Exception:
        return None
    return None


def sign(message: bytes) -> bytes:
    """Sign a payload with the active key."""
    return active_private_key().sign(message)
