"""The page where a visitor poisons the shared memory: its answers are the review agent's own, on the recorded run."""
import importlib.util
import json
from pathlib import Path

import pytest

from app import db, demo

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
