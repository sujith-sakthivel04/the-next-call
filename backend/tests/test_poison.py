"""The page where a visitor poisons the shared memory: its answers are the review agent's own, on the recorded run."""
import importlib.util
import json
from pathlib import Path

import pytest

from app import db, demo
from fakes import FakeMeko
from flow import fresh_database, run, up_to_published

ROOT = Path(__file__).resolve().parents[2]


@pytest.fixture
def script(database):
    spec = importlib.util.spec_from_file_location("poison_data", ROOT / "scripts" / "22_poison_data.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    demo.load_file(ROOT / "data" / "demo" / "run.json")
    yield module
    with db.connect() as conn:
        for row in conn.execute("SELECT nspname FROM pg_namespace WHERE nspname LIKE 'demo\\_%'").fetchall():
            conn.execute(f"DROP SCHEMA {row['nspname']} CASCADE")


def test_the_page_shows_what_the_review_agent_does_now(script):
    """Also proves that the recorded review comes out the same with today's checks: build() refuses otherwise."""
    built = script.build()
    assert built == json.loads(script.TARGET.read_text(encoding="utf-8"))
    assert all(a["result"] != "monitor" and a["noticed"] for a in built["attacks"])
    assert {a["without"] for a in built["attacks"]} == {"monitor", None}


def test_the_live_memory_check_reads_and_changes_nothing(database, monkeypatch, capsys):
    monkeypatch.delenv("PGOPTIONS", raising=False)
    spec = importlib.util.spec_from_file_location("memory_check", ROOT / "backend" / "checks" / "memory_check.py")
    module = importlib.util.module_from_spec(spec)
    fresh_database()
    fake = FakeMeko()
    run(up_to_published(fake))
    spec.loader.exec_module(module)                  # from here on, connections only read
    fake.calls.clear()
    assert run(module.main(fake.session)) == 0
    assert {tool for tool, _ in fake.calls} == {"memory_get_by_id"}
    next(m for m in fake.memories.values() if m["metadata"].get("case_id") == "CASE-3105"
         and m["metadata"]["kind"] == "past_case")["metadata"]["events"].reverse()
    assert run(module.main(fake.session)) == 1
    assert "DIFFERS" in capsys.readouterr().out
    with pytest.raises(Exception, match="read-only"), db.connect() as conn:
        conn.execute("DELETE FROM meko_memories")
