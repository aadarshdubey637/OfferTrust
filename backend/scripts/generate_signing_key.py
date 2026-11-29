"""Print a fresh Ed25519 signing seed (base64) for CREDENTIAL_SIGNING_KEY. Store it in a secret manager."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.core.keystore import generate_seed_b64  # noqa: E402

if __name__ == "__main__":
    print(generate_seed_b64())
