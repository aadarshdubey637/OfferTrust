"""Password hashing, JWT issuing/verification, HMAC pseudonyms, canonical JSON."""

from __future__ import annotations

import hashlib
import hmac
import json
import secrets
import uuid
from datetime import timedelta
from typing import Any

import jwt
from jwt import PyJWKClient

from app.core.config import get_settings
from app.core.exceptions import Unauthorized
from app.utils.time import utcnow

# ---------- passwords (scrypt, stdlib) ----------
_N, _R, _P = 2**14, 8, 1


def hash_password(password: str) -> str:
    """Hash a password with scrypt and a random salt."""
    salt = secrets.token_bytes(16)
    dk = hashlib.scrypt(password.encode(), salt=salt, n=_N, r=_R, p=_P, dklen=32)
    return f"scrypt${_N}${_R}${_P}${salt.hex()}${dk.hex()}"


def verify_password(password: str, stored: str | None) -> bool:
    """Constant-time check of a password against its stored hash."""
    if not stored:
        # constant-ish work to blunt user-enumeration timing
        hashlib.scrypt(b"x", salt=b"0" * 16, n=_N, r=_R, p=_P, dklen=32)
        return False
    try:
        _, n, r, p, salt, dk = stored.split("$")
        calc = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=int(n), r=int(r), p=int(p), dklen=32)
        return hmac.compare_digest(calc.hex(), dk)
    except Exception:
        return False


# ---------- JWT ----------
_REQUIRED = ["exp", "iat", "sub", "iss", "aud"]
_jwks_client: PyJWKClient | None = None


def create_access_token(user_id: uuid.UUID) -> tuple[str, int]:
    """Issue a signed JWT carrying issuer, audience, expiry and the user id."""
    s = get_settings()
    now = utcnow()
    ttl = timedelta(minutes=s.access_token_ttl_minutes)
    claims = {
        "sub": str(user_id),
        "iss": s.jwt_issuer,
        "aud": s.jwt_audience,
        "iat": now,
        "exp": now + ttl,
        "jti": uuid.uuid4().hex,
    }
    return jwt.encode(claims, s.secret_key, algorithm="HS256"), int(ttl.total_seconds())


def verify_access_token(token: str) -> dict[str, Any]:
    """Fully verifies signature, issuer, audience, expiry. Never trusts role claims."""
    s = get_settings()
    try:
        if s.auth_provider == "supabase":
            issuer = f"{s.supabase_url.rstrip('/')}/auth/v1" if s.supabase_url else s.jwt_issuer
            audience = "authenticated"
            header = jwt.get_unverified_header(token)  # only to pick the key; signature verified below
            alg = header.get("alg", "")
            if alg == "HS256" and s.supabase_jwt_secret:
                key: Any = s.supabase_jwt_secret
                algs = ["HS256"]
            elif alg in ("RS256", "ES256") and s.supabase_jwks_url:
                global _jwks_client
                if _jwks_client is None:
                    _jwks_client = PyJWKClient(s.supabase_jwks_url, cache_keys=True)
                key = _jwks_client.get_signing_key_from_jwt(token).key
                algs = [alg]
            else:
                raise Unauthorized("Unsupported token algorithm", code="INVALID_TOKEN")
        else:
            issuer, audience, key, algs = s.jwt_issuer, s.jwt_audience, s.secret_key, ["HS256"]
        claims = jwt.decode(
            token, key, algorithms=algs, audience=audience, issuer=issuer, options={"require": _REQUIRED}, leeway=10
        )
    except Unauthorized:
        raise
    except jwt.ExpiredSignatureError:
        raise Unauthorized("Token expired", code="TOKEN_EXPIRED") from None
    except Exception:
        raise Unauthorized("Invalid token", code="INVALID_TOKEN") from None
    sub = str(claims.get("sub", ""))
    if not sub or len(sub) > 255:
        raise Unauthorized("Invalid token subject", code="INVALID_TOKEN")
    return claims


# ---------- hashing / pseudonyms ----------
def canonical_json(obj: Any) -> bytes:
    """Deterministic JSON bytes (sorted keys, no whitespace) so signatures and hashes are reproducible."""
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False, default=str).encode()


def sha256_hex(data: bytes | str) -> str:
    """SHA-256 of the given bytes as a hex string."""
    return hashlib.sha256(data.encode() if isinstance(data, str) else data).hexdigest()


def hmac_pseudonym(value: str, purpose: str, length: int = 24) -> str:
    """Stable, non-reversible reference derived with the server secret."""
    key = get_settings().secret_key.encode()
    return hmac.new(key, f"{purpose}:{value}".encode(), hashlib.sha256).hexdigest()[:length]
