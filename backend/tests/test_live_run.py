"""The live run that a person approves on the screen, and Meko's learnings. Stand-ins for Meko and Gemini."""
import json
import sys
from pathlib import Path
from uuid import uuid4

import psycopg
import pytest
from psycopg import sql
from starlette.testclient import TestClient

import live_server
import story
from app import db, llm, seed, store, workflow
from app.agents import learnings, review
from app.agents.playbook import asks, questions
from app.main import services
from app.meko_client import MekoError
from fakes import FakeMeko
from flow import DANIEL, ELENA, latest, results, run, up_to_published

ASK, WATCH = "ask_another_question", "monitor"


@pytest.fixture
def fake(client, monkeypatch):
    fake = FakeMeko()
    monkeypatch.setattr(services, "open_meko", fake.session)
    monkeypatch.setattr(services, "model", llm.Gemini())
    monkeypatch.setattr(story, "open_meko", fake.session)
    return fake


@pytest.fixture
def stopped(fake):
    with db.connect() as conn:
        seed.reset(conn)
    run(story.story(fake.session, llm.Gemini(), None))
    return fake


@pytest.fixture
def screen(stopped):
    with TestClient(live_server.build("Asha", None), base_url="http://localhost:8090") as c:
        yield c


def command(monkeypatch, *options):
    monkeypatch.setattr(sys, "argv", ["story.py", *options])
    return run(story.main())


# --- stopping, approving on the screen, finishing

def test_the_run_stops_at_the_draft_and_nothing_is_approved(stopped):
    assert results() == {ELENA: WATCH, DANIEL: WATCH}
    with db.connect() as conn:
        lesson, = store.lesson_ids(conn)
        assert not store.approval(conn, lesson) and not store.memory_of(conn, "lesson", lesson)


def test_a_person_approves_on_the_screen_and_the_run_is_finished(stopped, screen, capsys):
    assert screen.get("/api/demo").json() == {"changed": False, "reviewer": "Asha"}
    done = screen.post("/api/lessons/LESSON-1/approve", json={})
    assert done.status_code == 200 and done.json()["lesson"]["approval"]["approved_by"] == "Asha"
    assert results()[ELENA] == ASK
    assert screen.get("/api/learnings").json() is None
    assert run(story.finish(stopped.session, llm.Gemini()))
    assert screen.get("/api/learnings").json()["searches"] == 0
    assert "Asha" not in capsys.readouterr().err


def test_finishing_before_the_approval_changes_nothing(stopped):
    calls = len(stopped.calls)
    assert not run(story.finish(stopped.session, llm.Gemini()))
    assert len(stopped.calls) == calls and results()[ELENA] == WATCH


def test_finishing_retries_a_failed_publish_under_the_name_that_approved(stopped, screen, monkeypatch):
    real = stopped.call

    async def down(tool, args):
        if tool == "memory_add":
            raise MekoError("Meko is down")
        return await real(tool, args)
    monkeypatch.setattr(stopped, "call", down)
    assert screen.post("/api/lessons/LESSON-1/approve", json={}).status_code >= 500
    monkeypatch.setattr(stopped, "call", real)
    assert run(story.finish(stopped.session, llm.Gemini()))
    assert results()[ELENA] == ASK
    assert screen.get("/api/lessons/LESSON-1").json()["approval"]["approved_by"] == "Asha"


def test_finishing_reviews_a_failed_case_again(stopped, screen, monkeypatch):
    real = review.pick_questions
    monkeypatch.setattr(review, "pick_questions", lambda results: (_ for _ in ()).throw(MekoError("no playbook")))
    screen.post("/api/lessons/LESSON-1/approve", json={})
    assert results()[ELENA] == "human_review"
    monkeypatch.setattr(review, "pick_questions", real)
    assert run(story.finish(stopped.session, llm.Gemini())) and results()[ELENA] == ASK


# --- the live server lets through only what the screen needs

def test_the_screen_can_only_read_switch_and_approve(screen):
    for method, path in [("post", "/reset"), ("post", "/recheck"), ("post", "/cases"), ("post", "/events"),
                         ("post", "/learnings"), ("post", "/lessons/LESSON-1/reject"), ("get", "/openapi.json"),
                         ("post", "/lessons/LESSON-1/approve/../../../reset"), ("delete", "/memories/CASE-3105")]:
        assert getattr(screen, method)("/api" + path).status_code in (403, 404, 405), path
    assert screen.put("/api/memories/CASE-3105", json={"enabled": False}).status_code == 200


def test_another_web_page_cannot_approve(stopped, screen):
    path, calls = "/api/lessons/LESSON-1/approve", len(stopped.calls)
    assert screen.post(path, content="{}", headers={"content-type": "text/plain"}).status_code == 415
    assert screen.post(path, json={}, headers={"host": "evil.example"}).status_code == 403
    assert screen.get("/api/cases", headers={"host": "evil.example:8090"}).status_code == 403
    assert len(stopped.calls) == calls


def test_a_token_from_the_browser_is_not_used(screen):
    done = screen.post("/api/lessons/LESSON-1/approve", json={}, headers={"authorization": "Bearer guess"})
    assert done.json()["lesson"]["approval"]["approved_by"] == "Asha"


def test_the_live_server_needs_a_run_and_a_name(client):
    with pytest.raises(ValueError, match="no live run"):
        live_server.build("Asha", None)
    for name in ("", "  ", "a=b", "a;b"):
        with pytest.raises(ValueError, match="name"):
            live_server.build(name, None)


# --- the database of a run

@pytest.fixture
def new_url(database, monkeypatch):
    name = f"nextcall_{uuid4().hex[:8]}_test"
    url = psycopg.conninfo.make_conninfo(database, dbname=name)
    monkeypatch.setenv("DATABASE_URL", url)
    yield url
    with psycopg.connect(database, autocommit=True) as conn:
        conn.execute(sql.SQL("DROP DATABASE IF EXISTS {} WITH (FORCE)").format(sql.Identifier(name)))


def test_a_run_in_a_new_database(fake, new_url, monkeypatch, capsys):
    assert command(monkeypatch, "--new-database", "--stop-at-draft") == 0
    assert "STOPPED AT THE DRAFT" in capsys.readouterr().out
    assert results() == {ELENA: WATCH, DANIEL: WATCH}
    calls = len(fake.calls)
    assert command(monkeypatch, "--new-database", "--stop-at-draft") == 1
    assert "already there" in capsys.readouterr().out
    assert command(monkeypatch, "--stop-at-draft") == 1                     # and it does not erase it either
    assert len(fake.calls) == calls


def test_a_run_from_an_earlier_version_is_never_touched(stopped, monkeypatch, capsys):
    with db.connect() as conn:
        conn.execute("DELETE FROM schema_migrations WHERE name = '006_meko_learnings.sql'")
    try:
        for options in (["--stop-at-draft"], ["--erase-saved-run"], ["--resume"], ["--finish"]):
            assert command(monkeypatch, *options) == 1
            assert "earlier version" in capsys.readouterr().out
        with pytest.raises(db.OlderRun):
            live_server.build("Asha", None)
        assert latest(ELENA)["result"] == WATCH
    finally:
        with db.connect() as conn:
            conn.execute("INSERT INTO schema_migrations (name) VALUES ('006_meko_learnings.sql')")


# --- Meko's learnings

def tools(fake, name):
    return [args for tool, args in fake.calls if tool == name]


@pytest.mark.parametrize("found", [True, False])
def test_the_playbook_is_found_whether_or_not_context_search_has_it(fake, found):
    fake.context = found
    run(up_to_published(fake))
    assert latest(ELENA)["result"] == ASK and latest(ELENA)["playbook"]["question"]
    asked = tools(fake, "context_search")
    assert asked and all(a["force_source"] == "knowledge_base" and a["datapack_id"] == fake.packs["lessons"] for a in asked)


@pytest.mark.parametrize("body", [None, [], {}, {"results": []}, {"results": {"knowledge_base": None}},
                                  {"results": {"knowledge_base": [{"id": "x"}]}}])
def test_an_odd_context_search_answer_falls_back_to_the_plain_search(fake, monkeypatch, body):
    real = fake.call

    async def odd(tool, args):
        return body if tool == "context_search" else await real(tool, args)
    monkeypatch.setattr(fake, "call", odd)
    run(up_to_published(fake))
    assert latest(ELENA)["result"] == ASK


def test_cases_are_still_found_with_the_tested_search(fake):
    run(up_to_published(fake))
    assert any(a["datapack_id"] == fake.packs["finished"] and a["limit"] == 3 for a in tools(fake, "memory_search"))
    assert not any(a["datapack_id"] == fake.packs["finished"] for a in tools(fake, "context_search"))


def test_advice_from_meko_is_not_kept_anywhere(fake):
    run(up_to_published(fake))
    run(workflow.save_learnings(fake.session))
    with db.connect() as conn:
        for table in ("agent_runs", "decisions", "meko_learnings"):
            assert "must be ignored" not in str(conn.execute(f"SELECT * FROM {table}").fetchall())
        assert "Nothing to fix" not in str(store.learnings(conn))


def test_the_learnings_are_saved_as_numbers(client, fake):
    assert client.get("/learnings").json() is None
    assert client.post("/learnings").status_code >= 400                      # no datapacks yet
    run(up_to_published(fake))
    saved = client.post("/learnings").json()
    assert saved == client.get("/learnings").json()
    assert saved["to_do"] == ["Run your first searches from an agent"] and saved["quality_pct"] is None


@pytest.mark.parametrize("body", [None, [], {}, {"quality": None}, {"quality": {"searches": "3"}, "breakdown": {}}])
def test_an_odd_learnings_answer_is_refused(body):
    with pytest.raises(MekoError):
        learnings.checked(body)


# --- the playbook, in the form Meko returns it

def test_a_question_is_found_in_a_passage_as_meko_saved_it_in_the_recorded_run():
    run_file = Path(__file__).resolve().parents[2] / "data" / "demo" / "run.json"
    saved = [d["playbook"] for d in json.loads(run_file.read_text(encoding="utf-8"))["decisions"] if d.get("playbook")]
    assert saved and all(asks(p["passage"]) == [p["question"]] for p in saved)
    assert not any("\nAsk:" in p["passage"] for p in saved)                  # the lines really are joined


@pytest.mark.parametrize("text, found", [
    ("Check it.\nAsk: Is it here?\n", ["Is it here?"]),
    ("Check it. Ask: Is it here? Ask: Is it new?", ["Is it here?", "Is it new?"]),
    ("Ask:Is it here?", ["Is it here?"]),
    ("Ask: What model is the new", []),                                       # cut off
    ("Ask:\n\n## Next part. Is this one?", []),
    ("Task: Is it here? ask which colour. Ask: ?", []),
    ("", [])])
def test_what_counts_as_a_question(text, found):
    assert asks(text) == found


def test_every_section_of_the_playbook_has_its_question(fake):
    assert len(questions()) == 3
    hits = run(fake.call("knowledgebase_search", {}))["results"]
    assert list(review.pick_questions(hits)) == questions()


@pytest.mark.parametrize("found, steps", [
    (True, ["context_search returned 3 passages with 3 questions"]),
    (False, ["context_search returned 0 passages with 0 questions", "knowledgebase_search returned 3 passages with 3 questions"])])
def test_the_steps_say_how_many_passages_came_back(fake, found, steps):
    fake.context = found
    run(up_to_published(fake))
    with db.connect() as conn:
        saved = conn.execute("SELECT steps FROM agent_runs WHERE agent_id = 'nextcall_review' AND case_id = %s "
                             "ORDER BY id DESC LIMIT 1", (ELENA,)).fetchone()["steps"]
    assert all(any(s.startswith(step) for s in saved) for step in steps)
