"""API tests use a real PostgreSQL database, separate from the app's one, and wipe it."""
import os

import psycopg
import pytest
from psycopg import sql
from psycopg.conninfo import conninfo_to_dict, make_conninfo

DEFAULT = "postgresql://nextcall:nextcall_local_dev@127.0.0.1:5433/nextcall_test"


def _test_url() -> str:
    url = os.environ.get("TEST_DATABASE_URL", DEFAULT)
    name = conninfo_to_dict(url).get("dbname", "")
    if not name.endswith("_test"):
        pytest.exit(f"TEST_DATABASE_URL must name a database ending in _test, not '{name}'", returncode=1)
    return url


def _create_database(url: str) -> None:
    name = conninfo_to_dict(url)["dbname"]
    with psycopg.connect(make_conninfo(url, dbname="postgres"), autocommit=True, connect_timeout=5) as conn:
        if not conn.execute("SELECT 1 FROM pg_database WHERE datname = %s", (name,)).fetchone():
            conn.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(name)))


@pytest.fixture(scope="session")
def database():
    url = _test_url()
    _create_database(url)
    before = os.environ.get("DATABASE_URL")
    os.environ["DATABASE_URL"] = url
    yield url
    if before is None:
        del os.environ["DATABASE_URL"]
    else:
        os.environ["DATABASE_URL"] = before


@pytest.fixture
def client(database, monkeypatch):
    from fastapi.testclient import TestClient

    from app.main import app

    monkeypatch.setenv("REVIEWERS", "Test Reviewer=test-token-0123456789")
    with TestClient(app, headers={"Authorization": "Bearer test-token-0123456789"}) as client:
        assert client.post("/reset").status_code == 200
        with psycopg.connect(database) as conn:
            conn.execute("DELETE FROM meko_datapacks")
        yield client


@pytest.fixture(autouse=True)
def no_live_services(monkeypatch, tmp_path):
    """No test calls Meko or Gemini, or writes to the real ledger or cache."""
    from app import llm
    from fakes import FakeGemini
    from nextcall import gemini, meko

    monkeypatch.setattr(meko, "LEDGER", tmp_path / "ledger.jsonl")
    monkeypatch.setattr(gemini, "LEDGER", tmp_path / "ledger.jsonl")
    monkeypatch.setattr(llm, "CACHE", tmp_path / "gemini")
    monkeypatch.setattr(gemini, "_client", FakeGemini())
