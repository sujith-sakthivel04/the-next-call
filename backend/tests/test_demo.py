"""The public demo: every visitor has a separate copy, and nothing in it can reach Meko, Gemini or anyone else."""
import json

import pytest
from starlette.testclient import TestClient

import demo_server
from app import db, demo, llm
from app.main import services
from fakes import FakeMeko
from flow import DANIEL, ELENA, run, up_to_published

FRENCH = "CASE-3105"
JSON = {"Content-Type": "application/json"}


@pytest.fixture
def app(client, monkeypatch, tmp_path):
    """A recorded run made with stand-ins, exported and loaded the way the real one will be."""
    run(up_to_published(FakeMeko()))
    client.put(f"/memories/{FRENCH}", json={"enabled": False})       # a switch test after the run, to be left out
    with db.connect() as conn:
        data = demo.export(conn)
    file = tmp_path / "run.json"
    file.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")

    def never(*args, **kwargs):
        raise AssertionError("the demo reached for Meko or Gemini")

    monkeypatch.setattr(services, "open_meko", never)
    monkeypatch.setattr(services, "model", never)
    monkeypatch.setattr(llm.Gemini, "run", never)
    monkeypatch.delenv("REVIEWERS")
    yield demo_server.build(file, None)
    with db.connect() as conn:
        for row in conn.execute("SELECT nspname FROM pg_namespace WHERE nspname LIKE 'demo\\_%'").fetchall():
            conn.execute(f"DROP SCHEMA {row['nspname']} CASCADE")


def results(visitor):
    cases = visitor.get("/api/cases").json()
    return {c["id"]: c["latest_decision"]["result"] for c in cases}


def switch(visitor, on, case_id=FRENCH):
    return visitor.put(f"/api/memories/{case_id}", json={"enabled": on})


def copies():
    with db.connect() as conn:
        return conn.execute("SELECT count(*) AS n FROM demo_admin.copies").fetchone()["n"]


FLAGGED, CALM = {ELENA: "ask_another_question", DANIEL: "monitor"}, {ELENA: "monitor", DANIEL: "monitor"}


def test_everyone_starts_with_the_run_as_it_was_after_the_approval(app):
    visitor = TestClient(app)
    assert results(visitor) == FLAGGED
    assert all(p["enabled"] for p in visitor.get("/api/past-cases").json())
    for path in ("/api/checks", "/api/lessons", "/api/health", "/api/demo"):
        assert visitor.get(path).status_code == 200
    assert not visitor.cookies and copies() == 0                      # looking around makes no copy


def test_visitors_never_see_each_others_changes(app, client):
    ana, ben = TestClient(app), TestClient(app)
    changed = switch(ana, False)
    assert changed.status_code == 200 and "httponly" in changed.headers["set-cookie"].lower()
    assert results(ana) == CALM and results(ben) == FLAGGED and results(TestClient(app)) == FLAGGED
    switch(ben, False, "CASE-2968")
    assert results(ben) == FLAGGED and results(ana) == CALM and copies() == 2
    assert switch(ana, True).status_code == 200 and results(ana) == FLAGGED
    # The database's own tables are not part of the demo and did not move.
    assert [p["enabled"] for p in client.get("/past-cases").json() if p["id"] == FRENCH] == [False]


def test_a_visitor_can_take_the_approval_away_and_give_it(app):
    visitor = TestClient(app)
    assert visitor.post("/api/demo/withdraw", json={}).json() == {"changed": True}
    lesson = visitor.get("/api/lessons/LESSON-1").json()
    assert (lesson["status"], lesson["approval"], results(visitor)) == ("draft", None, CALM)
    body = visitor.post("/api/lessons/LESSON-1/approve", json={}).json()
    assert body["lesson"]["status"] == "approved" and body["lesson"]["approval"]["approved_by"] == "a demo visitor"
    assert results(visitor) == FLAGGED and results(TestClient(app)) == FLAGGED
    detail = visitor.get(f"/api/decisions/{body['decisions'][0]['id']}").json()
    assert detail["trace"] and detail["closest"] and "demo visitor" in detail["decision"]["trigger"]
    assert visitor.post("/api/lessons/LESSON-1/approve", json={}).status_code == 409


def test_the_approval_is_worked_out_again_and_not_replayed(app):
    """With one of its two cases switched off, the lesson cannot be approved, and nobody is flagged."""
    visitor = TestClient(app)
    visitor.post("/api/demo/withdraw", json={})
    switch(visitor, False)
    assert visitor.post("/api/lessons/LESSON-1/approve", json={}).status_code == 409
    switch(visitor, True)
    visitor.post("/api/lessons/LESSON-1/approve", json={})
    switch(visitor, False)
    assert results(visitor) == CALM


def test_the_agents_page_gets_what_each_run_saved_and_used(app):
    visitor = TestClient(app)
    runs = visitor.get("/api/runs").json()
    assert [r["id"] for r in runs] == sorted(r["id"] for r in runs) and all(r["steps"] for r in runs)
    saved = [m["meko_id"] for r in runs for m in r["saved"]]
    with db.connect() as conn:
        assert sorted(saved) == sorted(m["meko_id"] for m in conn.execute(
            "SELECT meko_id FROM meko_memories WHERE run_id IS NOT NULL"))
    review = [r for r in runs if r["agent_id"] == "nextcall_review" and r["case_id"] == ELENA][-1]
    assert {m["role"] for m in review["used"]} >= {"signals", "finished", "lessons"}
    switch(visitor, False)                                           # a visitor's switch is not something an agent did
    assert visitor.get("/api/runs").json() == runs


def test_start_again(app):
    visitor = TestClient(app)
    switch(visitor, False)
    assert visitor.get("/api/demo").json() == {"changed": True}
    visitor.post("/api/demo/restart", json={})
    assert results(visitor) == FLAGGED and visitor.get("/api/demo").json() == {"changed": False} and copies() == 0


@pytest.mark.parametrize("method,path", [
    ("POST", "/api/reset"), ("POST", "/api/recheck"), ("POST", "/api/cases"), ("POST", "/api/events"),
    ("POST", f"/api/cases/{ELENA}/follow-up"), ("POST", f"/api/cases/{ELENA}/outcome"),
    ("POST", "/api/lessons/LESSON-1/report"), ("POST", "/api/lessons/LESSON-1/retire"),
    ("DELETE", "/api/cases"), ("GET", "/api/docs"), ("GET", "/api/openapi.json"), ("PUT", "/api/memories/a/b"),
    ("POST", "/api/reset/"), ("POST", "/api//reset"), ("POST", "/api/demo/withdraw/../../reset")])
def test_everything_else_is_refused(app, method, path):
    response = TestClient(app).request(method, path, headers={**JSON, "Authorization": "Bearer test-token-0123456789"},
                                       content=b"{}" if method != "GET" else None, follow_redirects=False)
    assert response.status_code in (403, 404), path
    assert copies() == 0


def test_a_made_up_or_hostile_cookie_gets_nothing(app):
    for value in ("public", "demo_start", "demo_admin", "demo_" + "a" * 32, '"; DROP SCHEMA public; --', "x" * 4000):
        visitor = TestClient(app, headers={"Cookie": f"visitor={value}"})
        assert results(visitor) == FLAGGED
        made = switch(visitor, False)
        assert made.status_code == 200 and value not in made.headers["set-cookie"]


def test_requests_other_sites_could_send_are_refused(app):
    visitor = TestClient(app)
    assert visitor.post("/api/demo/withdraw", data={"a": "b"}).status_code == 415
    assert visitor.post("/api/demo/withdraw", content=b" " * 2000, headers=JSON).status_code == 413
    assert visitor.post("/api/demo/withdraw", content=(b"{" for _ in range(3)), headers=JSON).status_code == 413
    assert copies() == 0


def test_the_demo_does_not_grow_without_end(app, monkeypatch):
    monkeypatch.setattr(demo, "MAX_COPIES", 2)
    first, second, third = TestClient(app), TestClient(app), TestClient(app)
    switch(first, False), switch(second, False)
    assert switch(third, False).status_code == 503 and results(third) == FLAGGED and copies() == 2
    with db.connect() as conn:
        conn.execute("UPDATE demo_admin.copies SET used_at = used_at - interval '2 hours', made_at = made_at - "
                     "interval '2 hours'")
    assert results(second) == CALM                                    # using a copy keeps it
    assert switch(third, False).status_code == 200 and copies() == 2
    assert results(first) == FLAGGED and results(second) == CALM      # the unused one made room
    monkeypatch.setattr(demo, "NEW_PER_MINUTE", 1)
    assert switch(TestClient(app), False).status_code == 503
    monkeypatch.setattr(demo, "MAX_DECISIONS", 3)
    assert switch(second, True).status_code == 503


def test_nothing_private_is_exported(client):
    run(up_to_published(FakeMeko()))
    with db.connect() as conn:
        assert "meko_datapacks" not in demo.export(conn)
    for bad in ("someone@example.com", "postgresql://u:p@host/db"):
        with db.connect() as conn:
            conn.execute("INSERT INTO agent_runs (agent_id, steps) VALUES ('x', jsonb_build_array(%s::text))", (bad,))
        with pytest.raises(ValueError, match="private"), db.connect() as conn:
            demo.export(conn)
        with db.connect() as conn:
            conn.execute("DELETE FROM agent_runs WHERE agent_id = 'x'")


def test_the_server_will_not_start_with_a_key(tmp_path):
    import os
    import subprocess
    import sys
    done = subprocess.run([sys.executable, demo_server.__file__], capture_output=True, text=True, timeout=60,
                          env={**os.environ, "GEMINI_API_KEY": "test-key"})
    assert done.returncode and "Refusing to start" in done.stderr


def test_visitors_who_only_look_are_answered_without_the_database(app):
    first = TestClient(app).get("/api/past-cases")
    TestClient(app).put(f"/api/memories/{FRENCH}", json={"enabled": False})      # someone else's change
    with db.connect() as conn:
        conn.execute("ALTER SCHEMA demo_start RENAME TO demo_away")
    try:
        again = TestClient(app).get("/api/past-cases")
    finally:
        with db.connect() as conn:
            conn.execute("ALTER SCHEMA demo_away RENAME TO demo_start")
    assert again.status_code == 200 and again.json() == first.json()


def withdraw(app, address):
    return TestClient(app).post("/api/demo/withdraw", json={}, headers={"X-Forwarded-For": f"1.2.3.4, {address}"}).status_code


def test_one_address_cannot_use_up_the_demo(app, monkeypatch):
    monkeypatch.setattr(demo, "PER_CLIENT_PER_MINUTE", 3)
    assert [withdraw(app, "5.5.5.5") for _ in range(5)] == [200, 200, 200, 503, 503]
    assert withdraw(app, "6.6.6.6") == 200
    assert withdraw(app, "2001:db8::1") == 200
    assert [withdraw(app, f"2001:db8::{i}") for i in range(2, 5)] == [200, 200, 503]     # one home, many addresses
    with db.connect() as conn:                                        # no address is kept
        assert "5.5.5.5" not in str(conn.execute("SELECT * FROM demo_admin.copies").fetchall())


def test_past_its_share_an_address_gives_up_its_own_oldest_copy(app, monkeypatch):
    monkeypatch.setattr(demo, "PER_CLIENT", 2)
    other, mine = TestClient(app, headers={"X-Real-IP": "6.6.6.6"}), [TestClient(app, headers={"X-Real-IP": "5.5.5.5"}) for _ in range(3)]
    switch(other, False)
    for visitor in mine:
        switch(visitor, False)
    assert copies() == 3
    assert results(mine[0]) == FLAGGED and results(mine[1]) == results(mine[2]) == results(other) == CALM


def test_looking_around_works_while_the_database_is_away(app, monkeypatch):
    with TestClient(app) as visitor, monkeypatch.context() as away:   # the server starts, and reads every page once
        away.setenv("DATABASE_URL", "postgresql://nobody@127.0.0.1:1/none")
        cases = visitor.get("/api/cases")
        assert cases.status_code == 200
        for case in cases.json():
            assert visitor.get(f"/api/cases/{case['id']}").status_code == 200
            assert visitor.get(f"/api/decisions/{case['latest_decision']['id']}").status_code == 200
        for page in ("past-cases", "lessons", "checks", "learnings", "runs"):
            assert visitor.get(f"/api/{page}").status_code == 200
        assert visitor.get("/api/health").status_code == 503
        assert switch(visitor, False).status_code == 503


def test_pages_are_sent_small_and_kept_only_if_their_name_changes_with_them(client, app, tmp_path):
    screen = tmp_path / "screen"
    (screen / "assets").mkdir(parents=True)
    (screen / "index.html").write_text("<p>hello</p>" * 500)
    (screen / "assets" / "a-1.js").write_text("let a = 1;" * 500)
    visitor = TestClient(demo_server.build(tmp_path / "run.json", screen))
    page, script, missing = visitor.get("/"), visitor.get("/assets/a-1.js"), visitor.get("/assets/b.js")
    assert page.headers["content-encoding"] == script.headers["content-encoding"] == "gzip"
    assert page.headers["cache-control"] == "no-cache" and "immutable" in script.headers["cache-control"]
    assert missing.status_code == 404 and missing.headers["cache-control"] == "no-cache"
    assert visitor.get("/api/cases").headers["cache-control"] == "no-store"
