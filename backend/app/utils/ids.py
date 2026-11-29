import secrets
from datetime import UTC, datetime

# Crockford-style base32 alphabet without ambiguous characters.
_ALPHABET = "ABCDEFGHJKMNPQRSTVWXYZ23456789"


def _token(n: int) -> str:
    return "".join(secrets.choice(_ALPHABET) for _ in range(n))


def new_offertrust_id() -> str:
    return f"OT-{datetime.now(UTC).year}-{_token(8)}"


def new_credential_id() -> str:
    # 12 chars from a 30-symbol alphabet is ~58 bits of CSPRNG entropy.
    return f"OTC-{datetime.now(UTC).year}-{_token(12)}"


def new_case_number() -> str:
    return f"CASE-{datetime.now(UTC).year}-{_token(6)}"


def new_domain_token() -> str:
    return secrets.token_urlsafe(24)
