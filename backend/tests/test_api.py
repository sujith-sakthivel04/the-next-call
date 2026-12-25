"""The API against a real test database. Comparisons inserted here are TEST DATA, not agent output."""
import psycopg
import pytest

from app import db, store
from testdata import SOURCE

ELENA, DANIEL = "CASE-4417", "CASE-4423"
CASE_A, CASE_B, UNRELATED = "CASE-3105", "CASE-3587", "CASE-2968"


def add_comparisons():
    with db.connect() as conn:
        for past_id in (CASE_A, CASE_B):
            store.add_comparison(conn, ELENA, past_id, True, "test: same reason", SOURCE)
            store.add_comparison(conn, DANIEL, past_id, False, "test: different reason", SOURCE)


def results(client):
    return {c["id"]: c["latest_decision"]["result"] for c in client.get("/cases").json()}


def approve(client):
    response = client.post("/lessons/LESSON-1/approve", json={"approved_by": "test reviewer"})
    assert response.status_code == 200, response.text
    return response.json()


def switch(client, past_id, enabled):
    response = client.put(f"/memories/{past_id}", json={"enabled": enabled})
    assert response.status_code == 200, response.text


def test_health_and_lists(client):
    assert client.get("/health").json() == {"status": "ok"}
    assert [c["id"] for c in client.get("/cases").json()] == [ELENA, DANIEL]
    past = client.get("/past-cases").json()
    assert len(past) == 5
    assert all(p["is_sample"] and p["enabled"] and "reason" not in p for p in past)


def test_case_shows_evidence_and_not_compared_yet(client):
    case = client.get(f"/cases/{ELENA}").json()
    assert [e["type"] for e in case["events"]] == ["device_registered", "password_reset", "payee_added"]
    assert case["chat"][1]["english"] == "Is this your new phone?"
    assert {c["status"] for c in case["comparisons"]} == {"not compared yet"}
    assert all(c["same_reason"] is None for c in case["comparisons"])


def test_nothing_changes_before_approval(client):
    add_comparisons()
    assert client.post("/recheck").status_code == 200
    assert results(client) == {ELENA: "monitor", DANIEL: "monitor"}
    assert client.get("/lessons/LESSON-1").json()["status"] == "draft"


def test_elena_changes_after_approval_and_daniel_does_not(client):
    add_comparisons()
    assert approve(client)["lesson"]["status"] == "approved"
    assert results(client) == {ELENA: "ask_another_question", DANIEL: "monitor"}
    evidence = client.get(f"/cases/{ELENA}").json()["latest_decision"]["evidence"]
    assert evidence["event_ids"] == ["E-301", "E-302", "E-303"]
    assert evidence["past_case_ids"] == [CASE_A, CASE_B]
    assert evidence["lesson_ids"] == ["LESSON-1"]
    assert len(evidence["comparison_ids"]) == 2 and len(evidence["approval_ids"]) == 1


def test_without_comparisons_approval_gives_human_review_not_a_guess(client):
    approve(client)
    latest = client.get(f"/cases/{ELENA}").json()["latest_decision"]
    assert latest["result"] == "human_review"
    assert "not compared yet" in latest["reason"]


def test_removing_case_b_changes_elena_back(client):
    add_comparisons()
    approve(client)
    switch(client, CASE_B, False)
    assert results(client) == {ELENA: "monitor", DANIEL: "monitor"}
    assert client.get("/lessons/LESSON-1").json()["status"] == "approved, not enough support"
    switch(client, CASE_B, True)
    assert results(client)[ELENA] == "ask_another_question"


def test_removing_an_unrelated_case_changes_nothing(client):
    add_comparisons()
    approve(client)
    before = client.get(f"/cases/{ELENA}").json()["latest_decision"]
    switch(client, UNRELATED, False)
    after = client.get(f"/cases/{ELENA}").json()["latest_decision"]
    assert after["id"] > before["id"]
    assert all(after[key] == before[key] for key in ("result", "reason", "evidence"))
    assert results(client)[DANIEL] == "monitor"


def test_old_decisions_are_kept_and_cannot_be_changed(client):
    add_comparisons()
    first = client.get(f"/cases/{ELENA}").json()["decisions"]
    approve(client)
    switch(client, CASE_B, False)
    history = client.get(f"/cases/{ELENA}").json()["decisions"]
    assert history[: len(first)] == first
    assert [d["result"] for d in history] == ["monitor", "ask_another_question", "monitor"]
    for statement in ("UPDATE decisions SET result = 'monitor'", "DELETE FROM decisions"):
        with pytest.raises(psycopg.errors.RaiseException), db.connect() as conn:
            conn.execute(statement)


def test_refusals(client):
    assert client.get("/cases/NOPE").status_code == 404
    assert client.get(f"/cases/{CASE_A}").status_code == 404
    assert client.get("/lessons/NOPE").status_code == 404
    assert client.put(f"/memories/{ELENA}", json={"enabled": False}).status_code == 404
    assert client.post("/lessons/LESSON-1/approve", json={"approved_by": "  "}).status_code == 422
    switch(client, CASE_B, False)
    refused = client.post("/lessons/LESSON-1/approve", json={"approved_by": "test reviewer"})
    assert refused.status_code == 409
    switch(client, CASE_B, True)
    approve(client)
    again = client.post("/lessons/LESSON-1/approve", json={"approved_by": "test reviewer"})
    assert again.status_code == 409


def test_reset_restores_the_sample_data(client):
    add_comparisons()
    approve(client)
    client.post("/reset")
    assert results(client) == {ELENA: "monitor", DANIEL: "monitor"}
    assert client.get("/lessons/LESSON-1").json()["approval"] is None
