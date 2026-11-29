import os
import shutil
import tempfile
import warnings

_TMP = tempfile.mkdtemp(prefix="offertrust-test-")
os.environ.update(
    {
        "ENVIRONMENT": "test",
        "DATABASE_URL": os.environ.get("TEST_DATABASE_URL")
        or f"sqlite:///{_TMP}/test.db",  # set TEST_DATABASE_URL to run the suite on Postgres
        "STORAGE_DIR": f"{_TMP}/storage",
        "CREDENTIAL_KEY_DIR": f"{_TMP}/keys",
        "SECRET_KEY": "test-secret-key-0123456789-abcdefghijklmnopqrstuvwxyz",
        "RL_LOGIN": "1000/300",
        "RL_REGISTER": "1000/3600",
        "RL_UPLOAD": "1000/3600",
        "RL_VERIFY": "1000/60",
        "RL_PUBLIC": "1000/60",
        "RL_CONSENT_REQUEST": "1000/86400",
        "RL_FRAUD_REPORT": "1000/86400",
        "RL_ASSISTANT": "1000/300",
        "AI_PROVIDER": "none",
    }
)
warnings.filterwarnings("ignore")

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.core import ratelimit  # noqa: E402
from app.core.config import reset_settings_cache  # noqa: E402
from app.core.database import get_engine, get_session_factory  # noqa: E402
from app.core.storage import set_storage  # noqa: E402
from app.integrations.ai.provider import set_provider  # noqa: E402
from app.integrations.company_verification.domain import set_domain_checker  # noqa: E402
from app.integrations.ocr.ocr import set_ocr  # noqa: E402
from app.integrations.storage.malware import set_scanner  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Base  # noqa: E402


@pytest.fixture(autouse=True)
def _clean_state():
    reset_settings_cache()
    eng = get_engine()
    Base.metadata.drop_all(eng)
    Base.metadata.create_all(eng)
    ratelimit.reset()
    shutil.rmtree(os.environ["STORAGE_DIR"], ignore_errors=True)
    set_storage(None)
    set_provider(None)
    set_ocr(None)
    set_scanner(None)
    set_domain_checker(None)
    yield
    reset_settings_cache()


@pytest.fixture
def client():
    return TestClient(app, raise_server_exceptions=False)


@pytest.fixture
def db():
    s = get_session_factory()()
    try:
        yield s
    finally:
        s.close()
