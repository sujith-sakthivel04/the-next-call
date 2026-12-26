"""The API against a real test database, with a fake Meko and saved Gemini answers."""
import psycopg
import pytest

from app import db, llm
from app.main import services
from fakes import FakeMeko
from flow import DANIEL, ELENA, NEW, results, run, up_to_draft

CASE_A, UNRELATED = "CASE-3105", "CASE-2968"


@pytest.fixture
def fake(client, monkeypatch):
    """The agents have run up to a draft lesson; the API then uses the same fake Meko."""
    fake = FakeMeko()
    run(up_to_draft(fake))
    monkeypatch.setattr(services, "open_meko", fake.session)
    monkeypatch.setattr(services, "model", llm.Gemini())
    return fake


def approve(client, expected=200):
    response = client.post("/lessons/LESSON-1/approve")
    assert response.status_code == expected, response.text
    return response.json()


def switch(client, past_id, enabled):
    assert client.put(f"/memories/{past_id}", json={"enabled": enabled}).status_code == 200


def lessons_sent(fake):
    return [a for t, a in fake.calls if t == "memory_add" and a["datapack_id"] == fake.packs["lessons"]]


def test_health_and_lists(client):
    assert client.get("/health").json() == {"status": "ok"}
    assert [c["id"] for c in client.get("/cases").json()] == [ELENA, DANIEL]
    past = client.get("/past-cases").json()
    assert sum(p["is_sample"] for p in past) == 5 and sum(p["is_library"] for p in past) == 80
    assert all("reason" not in p for p in past)
    case = client.get(f"/cases/{ELENA}").json()
    assert case["latest_decision"]["result"] == "monitor"
    assert {c["status"] for c in case["comparisons"]} == {"not compared yet"}


def test_approving_publishes_then_rechecks(client, fake):
    assert not lessons_sent(fake)
    body = approve(client)
    assert body["lesson"]["status"] == "approved" and len(lessons_sent(fake)) == 1
    assert results() == {ELENA: "ask_another_question", DANIEL: "monitor"}
    latest = client.get(f"/cases/{ELENA}").json()["latest_decision"]
    assert latest["playbook"]["question"].startswith("What model is the new phone")
    approve(client, expected=409)


@pytest.mark.parametrize("tool", ["memory_add", "conversation_create"])
def test_a_failed_publish_says_so_and_changes_nothing(client, fake, tool):
    before = client.get(f"/cases/{ELENA}").json()["decisions"]
    fake.fail = tool
    detail = approve(client, expected=502)["detail"]
    assert "NOT published" in detail and "unchanged" in detail
    assert client.get(f"/cases/{ELENA}").json()["decisions"] == before
    assert client.get("/lessons/LESSON-1").json()["status"] == "approved, not published"
    fake.fail = None
    approve(client)                                # retry works
    assert results()[ELENA] == "ask_another_question"


def test_switching_memories(client, fake):
    approve(client)
    switch(client, UNRELATED, False)
    assert results() == {ELENA: "ask_another_question", DANIEL: "monitor"}
    calls = len(fake.calls)
    switch(client, CASE_A, False)
    assert results() == {ELENA: "monitor", DANIEL: "monitor"}
    switch(client, CASE_A, True)
    assert results()[ELENA] == "ask_another_question"
    assert len(fake.calls) == calls


def test_old_decisions_are_kept_and_cannot_be_changed(client, fake):
    first = client.get(f"/cases/{ELENA}").json()["decisions"]
    approve(client)
    switch(client, NEW, False)
    history = client.get(f"/cases/{ELENA}").json()["decisions"]
    assert history[: len(first)] == first
    assert [d["result"] for d in history][-2:] == ["ask_another_question", "monitor"]
    for statement in ("UPDATE decisions SET result = 'monitor'", "DELETE FROM decisions"):
        with pytest.raises(psycopg.errors.RaiseException), db.connect() as conn:
            conn.execute(statement)


def test_refusals_and_reset(client, fake):
    assert client.get("/cases/NOPE").status_code == 404
    assert client.get(f"/cases/{CASE_A}").status_code == 404
    assert client.get("/lessons/NOPE").status_code == 404
    assert client.put(f"/memories/{ELENA}", json={"enabled": False}).status_code == 404
    switch(client, CASE_A, False)
    approve(client, expected=409)                  # one incident left
    assert client.post("/reset").status_code == 409     # it would erase the saved run
    assert client.get("/lessons/LESSON-1").status_code == 200
    with db.connect() as conn:
        conn.execute("TRUNCATE agent_runs CASCADE")
    assert client.post("/reset").status_code == 200
    assert results() == {ELENA: "monitor", DANIEL: "monitor"}
    assert client.get("/lessons/LESSON-1").status_code == 404
