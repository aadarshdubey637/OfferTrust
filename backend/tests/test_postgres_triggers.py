"""Database-level append-only triggers (PostgreSQL only; the ORM listener covers other dialects).

Runs when the suite is pointed at PostgreSQL (TEST_DATABASE_URL, as CI does) and is skipped on SQLite.
"""

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from app.core.database import get_engine, get_session_factory
from app.models import Base
from app.services import audit_service

pytestmark = pytest.mark.skipif(get_engine().dialect.name != "postgresql", reason="PostgreSQL triggers only")


@pytest.fixture
def migrated_db():
    """Build the schema with the real migration (create_all does not create triggers), then clean up."""
    eng = get_engine()
    Base.metadata.drop_all(eng)
    with eng.begin() as conn:
        conn.execute(text("DROP TABLE IF EXISTS alembic_version"))
    command.upgrade(Config("alembic.ini"), "head")
    yield eng
    Base.metadata.drop_all(eng)
    with eng.begin() as conn:
        conn.execute(text("DROP TABLE IF EXISTS alembic_version"))
    Base.metadata.create_all(eng)


@pytest.mark.parametrize("statement", ["UPDATE audit_logs SET outcome = 'REWRITTEN'", "DELETE FROM audit_logs"])
def test_audit_log_rows_cannot_be_changed_or_deleted_with_raw_sql(migrated_db, statement):
    with get_session_factory()() as db:
        audit_service.record(db, "TRIGGER_TEST", resource_type="test")
        db.commit()
    with pytest.raises(DBAPIError, match="append-only"), migrated_db.begin() as conn:
        conn.execute(text(statement))
    with migrated_db.connect() as conn:
        assert conn.execute(text("SELECT outcome FROM audit_logs")).scalar_one() == "SUCCESS"
