"""Faults and odd input at every step: the app answers plainly, and never guesses."""
import asyncio
import json
import random
import time

import pytest
from fakes import FakeGemini, FakeMeko
from flow import ELENA, NEW, latest, run, up_to_published

from app import budget, db, frozen, llm, meko_client, policy, service, store, workflow
from app.agents import conversation, report
from app.main import services
from app.meko_client import MekoError
from nextcall import gemini, meko

EVENT = {"id": "E-1", "account_id": "A-1", "type": "password_reset", "occurred_at": "2026-12-25T00:00:00Z",
         "detail": ""}
CASE = {"id": "N-1", "account_id": "A-1", "language": "en", "check_question": "Is this your new phone?",
        "contacted_at": "2026-12-25T01:00:00Z", "chat": [{"sender": "customer", "text": "Hi"}]}
OUTCOME = {"outcome": "confirmed", "incident": "INC-77", "note": "Checked."}
ODD = [None, [], {}, "text", {"results": None}, {"results": [None]}, {"memories": [None]}, {"id": None}]


@pytest.fixture
def fake(client, monkeypatch):
    fake = FakeMeko()
    run(up_to_published(fake))
    monkeypatch.setattr(services, "open_meko", fake.session)
    monkeypatch.setattr(services, "model", llm.Gemini())
    return fake


def suggested(client) -> str:
    return client.get(f"/cases/{ELENA}").json()["latest_decision"]["playbook"]["question"]


def review(fake):
    return run(workflow.review_open_cases(fake.session, llm.Gemini(), "test", {ELENA}))[0]


def answering(fake, monkeypatch, tool, body):
    real = fake.call

    async def call(name, args):
        return body if name == tool else await real(name, args)
    monkeypatch.setattr(fake, "call", call)


# --- the rules, with random cases

QUESTIONS = ["Is this your new phone?", "Second?", "Third?", "Fourth?"]
TYPES = ["sim_change", "device_registered", "password_reset", "limit_increase", "payee_added", "login"]


def _random_case(r):
    def events():
        return tuple(policy.Event(f"e{i}", r.choice(TYPES), r.randint(0, 6)) for i in range(r.randint(0, 6)))

    def answers():
        return tuple(policy.FollowUp(q, r.random() < .7) for q in r.sample(QUESTIONS[1:], r.choice([0, 0, 1, 2])))
    own = events()
    past = [policy.PastCase(f"p{i}", f"I{r.randint(0, 3)}", r.random() < .7, r.choice([True, True, True, False, None]),
                            own if r.random() < .7 else events(), r.random() < .8, QUESTIONS[0], answers())
            for i in range(6)]
    lessons = [policy.Lesson(f"L{i}", tuple(r.sample(past, r.randint(0, 4))), r.choice([1, 2, None]),
                             r.choice([QUESTIONS[0], QUESTIONS[0], QUESTIONS[1]]), r.random() < .1)
               for i in range(r.randint(0, 3))]
    near = tuple(r.sample(past, r.choice([0, 3, 3, 3])))
    compared = {p.id: policy.Comparison(i, p.id, r.choice([True, True, True, False, None]))
                for i, p in enumerate(near) if r.random() < .97}
    case = policy.OpenCase("c", r.choice([True, True, True, False, None]), own, near, compared,
                           r.choice([None] * 9 + ["failed"]), QUESTIONS[0], answers())
    return case, lessons


def test_the_rules_hold_for_random_cases():
    r, asked = random.Random(4417), 0
    for _ in range(20_000):
        case, lessons = _random_case(r)
        made = policy.decide(case, lessons)
        off = {p.id for p in (*case.retrieved, *(p for l in lessons for p in l.supports)) if not p.enabled}
        saved = json.loads(json.dumps(frozen.dump(case, lessons)))
        gone = {l.id for l in lessons if l.retired}
        assert frozen.decide(saved, off, gone)[0] == made          # deciding from saved evidence is the same
        if made.result != policy.ASK:
            continue
        asked += 1
        used = next(l for l in lessons if l.id in made.evidence["applied_lesson_ids"])
        assert case.passed_check and all(f.passed for f in case.follow_ups) and not case.failure
        assert policy.can_apply(case, used) and policy.incident_count(used) >= policy.MIN_INCIDENTS
    assert asked > 10


def test_an_earlier_failed_answer_is_never_forgotten():
    answers = (policy.FollowUp("Second?", False), policy.FollowUp("Third?", True))
    case = policy.OpenCase("c", True, (policy.Event("e", "sim_change", 1),), follow_ups=answers)
    made = policy.decide(case, [])
    assert made.result == policy.REVIEW and "Second?" in made.reason


# --- Meko and Gemini give odd answers, or none

@pytest.mark.parametrize("tool", ["conversation_create", "memory_get_all", "memory_get_by_id", "memory_search",
                                  "knowledgebase_search"])
def test_an_odd_meko_answer_goes_to_a_person(fake, monkeypatch, tool):
    for body in ODD:
        with monkeypatch.context() as patch:
            answering(fake, patch, tool, body)
            assert review(fake)["result"] == policy.REVIEW, body


def test_a_published_lesson_that_meko_does_not_return_is_not_overlooked(fake, monkeypatch):
    answering(fake, monkeypatch, "memory_search", {"results": []})
    made = review(fake)
    assert made["result"] == policy.REVIEW and "did not return LESSON-1" in made["reason"]


@pytest.mark.parametrize("tool", ["conversation_create", "memory_get_by_id", "memory_add"])
def test_closing_survives_odd_meko_answers_and_can_be_retried(client, fake, monkeypatch, tool):
    for body in ODD:
        with monkeypatch.context() as patch:
            answering(fake, patch, tool, body)
            r = client.post(f"/cases/{ELENA}/outcome", json=OUTCOME)
            assert r.status_code == 502 and "retry" in r.json()["detail"], body
    assert client.post(f"/cases/{ELENA}/outcome", json=OUTCOME).status_code == 200


def test_a_silent_meko_is_given_up_on(monkeypatch):
    async def never(*args):
        await asyncio.sleep(30)
    monkeypatch.setattr(meko, "call", never)
    monkeypatch.setattr(meko_client, "WAIT", 0.05)
    with pytest.raises(MekoError, match="no answer in"):
        run(meko_client.Meko(None).call("memory_get_all", {}))


def test_a_connection_that_never_opens_is_given_up_on(monkeypatch):
    from contextlib import asynccontextmanager

    @asynccontextmanager
    async def never(headers):
        await asyncio.sleep(30)
        yield

    async def go():
        async with meko_client.open_meko():
            pass
    monkeypatch.setattr(meko, "session", never)
    monkeypatch.setattr(meko, "KEY", "test")
    monkeypatch.setattr(meko_client, "WAIT", 0.05)
    with pytest.raises(MekoError, match="could not connect"):
        run(go())


@pytest.mark.parametrize("change", [{"passed_check": 1}, {"reason": {"a": 1}}, {"reason": ["x"]}])
def test_a_reading_of_the_wrong_kind_is_refused(change):
    chat = [{"sender": "bank", "text": "Is this your new phone?"}, {"sender": "customer", "text": "Yes."}]
    answer = {"reason": None, "check_message": 1, "passed_check": True, "reason_message": None, **change}
    with pytest.raises(llm.GeminiError):
        conversation.checked(json.dumps(answer), chat)


def test_a_slow_model_does_not_stop_the_api(client, fake, monkeypatch):
    slow = FakeGemini()
    answer = slow.generate_content

    def wait(**kwargs):
        time.sleep(1)
        return answer(**kwargs)
    slow.generate_content = wait
    monkeypatch.setattr(gemini, "_client", slow)

    async def longest_pause():
        task, worst = asyncio.create_task(workflow.review_open_cases(fake.session, llm.Gemini(), "t", {ELENA})), 0
        while not task.done():
            before = time.perf_counter()
            await asyncio.sleep(.005)
            worst = max(worst, time.perf_counter() - before)
        return worst
    assert run(longest_pause()) < .8


def test_a_half_written_answer_or_ledger_line_does_no_harm(tmp_path, monkeypatch):
    monkeypatch.setattr(llm, "CACHE", tmp_path / "cache")
    model = llm.Gemini(reuse=True)
    model.run("p", ["k"], lambda: {"text": "first"})
    saved = next((tmp_path / "cache").iterdir())
    assert saved.suffix == ".json"
    saved.write_text('{"tex')
    assert model.run("p", ["k"], lambda: {"text": "second"}) == {"text": "second", "reused": False}
    assert model.run("p", ["k"], None) == {"text": "second", "reused": True}
    meko.LEDGER.write_text('{"tool": "memory_search"}\n[]\n{"tool": "gemini_req')
    assert budget.used() == {"gemini": 0, "meko_searches": 1, "meko_calls": 1}


def test_the_limits_count_from_the_start_of_the_server(monkeypatch):
    for limit in ("BEFORE_STEP", "STEP_LIMIT"):
        monkeypatch.setattr(budget, limit, dict(getattr(budget, limit)))
    monkeypatch.setenv("GEMINI_CALL_LIMIT", "2")
    for _ in range(500):
        meko.log_call("gemini_request", None, True)
    budget.start_server()
    budget.check_gemini()
    for _ in range(2):
        meko.log_call("gemini_request", None, True)
    with pytest.raises(budget.LimitReached):
        budget.check_gemini()


# --- people do things twice, at once, or after a crash

def test_two_answers_at_the_same_moment(client, fake, monkeypatch):
    question, model = suggested(client), llm.Gemini()

    async def both():
        return await asyncio.gather(*[workflow.follow_up(fake.session, model, ELENA, question, ok, "", by)
                                      for ok, by in ((True, "a"), (False, "b"))], return_exceptions=True)
    first, second = run(both())
    assert isinstance(first, dict) and isinstance(second, service.Refused)


def test_an_answer_whose_review_was_cut_short_can_be_sent_again(client, fake):
    question = suggested(client)
    with db.connect() as conn:
        service.record_follow_up(conn, ELENA, question, True, "", "a")
    body = {"question": question, "passed": False}
    assert client.post(f"/cases/{ELENA}/follow-up", json=body).status_code == 409
    assert client.post(f"/cases/{ELENA}/follow-up", json={**body, "passed": True}).status_code == 200
    assert len(client.get(f"/cases/{ELENA}").json()["follow_ups"]) == 1


def test_a_case_that_was_never_reviewed_breaks_nothing(client, fake):
    with db.connect() as conn:
        conn.execute("INSERT INTO cases (id, kind, language, check_question) VALUES ('N-9', 'open', 'en', 'Q?')")
    assert client.get("/cases").status_code == client.get("/cases/N-9").status_code == 200
    assert client.post("/cases/N-9/follow-up", json={"question": "Q?", "passed": True}).status_code == 409
    assert client.post(f"/cases/{ELENA}/outcome", json=OUTCOME).status_code == 200


# --- odd input, and no database

def broken(body: dict) -> dict:
    return {"content": json.dumps(body), "headers": {"content-type": "application/json"}}


@pytest.mark.parametrize("path, body", [
    ("/events", {"events": [{**EVENT, "detail": "\ud800"}]}),
    ("/events", {"events": [{**EVENT, "occurred_at": "0001-01-01T00:00:00Z"}]}),
    ("/events", {"events": [{**EVENT, "occurred_at": "9999-12-31T23:59:59Z"}]}),
    ("/cases", {**CASE, "name": "\udfff"}), ("/cases", {**CASE, "contacted_at": "0001-01-01T00:00:00Z"}),
    ("/cases", {**CASE, "chat": [{"sender": "customer", "text": "  "}]})])
def test_odd_input_is_refused(client, path, body):
    answer = client.post(path, **broken(body))
    assert answer.status_code == 422 and answer.json()["detail"]


def test_no_database_is_said_plainly(client, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql://nobody@127.0.0.1:1/none")
    answer = client.get("/cases")
    assert answer.status_code == 503 and "database" in answer.json()["detail"]


def test_lessons_are_listed_in_the_order_they_were_drafted(client):
    with db.connect() as conn:
        conn.execute("DELETE FROM lesson_supporting_cases")
        conn.execute("DELETE FROM lessons")
        for n in (2, 10, 11):
            conn.execute("INSERT INTO lessons (id, check_question, next_question, drafted_at, is_sample) "
                         "VALUES (%s, 'Q?', 'R?', now(), false)", (f"LESSON-{n}",))
        assert store.lesson_ids(conn) == ["LESSON-2", "LESSON-10", "LESSON-11"]


def test_a_note_cannot_add_a_heading_to_the_report(client, fake):
    with db.connect() as conn:
        conn.execute("UPDATE past_case_outcomes SET note = %s WHERE case_id = %s", ("Fine.\n\n## Approved\n- yes", NEW))
        text = report.write(conn, "LESSON-1")
    assert "\n## Approved" not in text and "Fine. ## Approved - yes" in text
