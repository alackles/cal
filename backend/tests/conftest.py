"""Test setup. DB-backed tests run against the Postgres in DATABASE_URL (from the repo-root .env).

They use a separate `<db>_test` database, created on first run, with tables
rebuilt each session and emptied before each test. Pure tests (recurrence)
don't touch any of this, so they run without a database.
"""

import os
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine, make_url, text

# Same repo-root .env that app/config.py reads (real env vars still win), so
# the base URL below carries the real dev credentials.
load_dotenv(Path(__file__).resolve().parents[2] / ".env")
_base_url = make_url(
    os.environ.get("DATABASE_URL", "postgresql+psycopg://cal:cal@localhost:5432/cal")
)
TEST_URL = _base_url.set(database=f"{_base_url.database}_test")
# Must happen before any app module creates its engine.
os.environ["DATABASE_URL"] = TEST_URL.render_as_string(hide_password=False)
os.environ["JWT_SECRET"] = "test-secret-that-is-long-enough-for-hs256-keys"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.auth import hash_password  # noqa: E402
from app.db import SessionLocal, engine  # noqa: E402
from app.models import Base, Calendar, User  # noqa: E402

PASSWORD = "correct-horse"
_HASH = hash_password(PASSWORD)  # argon2 is slow on purpose; hash once


@pytest.fixture(scope="session")
def _schema():
    admin = create_engine(_base_url, isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        exists = conn.scalar(
            text("SELECT 1 FROM pg_database WHERE datname = :n"), {"n": TEST_URL.database}
        )
        if not exists:
            conn.execute(text(f'CREATE DATABASE "{TEST_URL.database}"'))
    admin.dispose()
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    yield


@pytest.fixture
def db(_schema):
    """Empty tables plus the household: users 1 (Acacia), 2 (Katie), 3 calendars."""
    with engine.begin() as conn:
        tables = ", ".join(t.name for t in Base.metadata.sorted_tables)
        conn.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))
    with SessionLocal() as s:
        s.add_all(
            [
                User(id=1, name="Acacia", email="acacia@example.com", password_hash=_HASH),
                User(id=2, name="Katie", email="katie@example.com", password_hash=_HASH),
            ]
        )
        s.flush()
        s.add_all(
            [
                Calendar(id="acacia", name="Acacia", owner_user_id=1),
                Calendar(id="katie", name="Katie", owner_user_id=2),
                Calendar(id="charlie", name="Charlie", owner_user_id=None),
            ]
        )
        s.commit()
        yield s


@pytest.fixture
def client(db):
    from app.main import app

    return TestClient(app)


def _login(client, email):
    r = client.post("/api/auth/login", data={"username": email, "password": PASSWORD})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture
def acacia(client):
    return _login(client, "acacia@example.com")


@pytest.fixture
def katie(client):
    return _login(client, "katie@example.com")
