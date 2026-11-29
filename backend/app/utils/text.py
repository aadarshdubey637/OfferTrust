"""Text normalisation and similarity fingerprints (SimHash)."""

from __future__ import annotations

import hashlib
import re
import unicodedata

SIMHASH_ALGORITHM = "simhash64"
SIMHASH_VERSION = "v1-shingle3"
_WS = re.compile(r"\s+")
_NUM = re.compile(r"\d+")


def normalize_text(text: str) -> str:
    """Lower-case, strip accents/punctuation, collapse whitespace."""
    text = unicodedata.normalize("NFKD", text).lower()
    text = "".join(c for c in text if not unicodedata.combining(c))
    text = re.sub(r"[^\w\s]", " ", text)
    return _WS.sub(" ", text).strip()


def sha256_hex(data: bytes | str) -> str:
    """SHA-256 of a string or bytes as hex."""
    if isinstance(data, str):
        data = data.encode("utf-8")
    return hashlib.sha256(data).hexdigest()


def _shingles(tokens: list[str], k: int = 3) -> list[str]:
    if len(tokens) < k:
        return [" ".join(tokens)] if tokens else []
    return [" ".join(tokens[i : i + k]) for i in range(len(tokens) - k + 1)]


def simhash64(normalized: str) -> int:
    """64-bit SimHash of normalised text (similar texts get nearby hashes)."""
    feats = _shingles(normalized.split())
    if not feats:
        return 0
    v = [0] * 64
    for f in feats:
        h = int.from_bytes(hashlib.blake2b(f.encode(), digest_size=8).digest(), "big")
        for i in range(64):
            v[i] += 1 if (h >> i) & 1 else -1
    out = 0
    for i in range(64):
        if v[i] > 0:
            out |= 1 << i
    return out


def similarity(a: int, b: int) -> float:
    """1.0 for identical simhashes, decreasing with Hamming distance."""
    return 1.0 - (bin(a ^ b).count("1") / 64.0)


def template_skeleton(normalized: str) -> str:
    """Hash input that ignores numbers, used to spot shared templates."""
    return _NUM.sub("#", normalized)
