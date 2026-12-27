"""Follow-up questions, each check's record, lesson control, sign-in and the event intake.
Fake Meko and stand-in Gemini answers, as in the other tests."""
import itertools
import json
import random

import pytest

from app import db, llm, policy, service, store
from app.agents import review
from app.agents.playbook import questions
from app.main import services
from app.policy import ASK, MONITOR, ORIGINAL_CHECK, REVIEW, Comparison, Event, FollowUp, Lesson, OpenCase, PastCase
from app.policy import Question, add_question, can_apply, decide
from fakes import FakeGemini, FakeMeko
from flow import DANIEL, ELENA, NEW, latest, results, run, up_to_draft
from nextcall import gemini

MODEL_Q, CALL_Q, PAYEE_Q = questions()
FULL = ("device_registered", "password_reset", "payee_added")


def events(prefix, types=FULL):
    return tuple(Event(f"{prefix}-{i}", t, float(i)) for i, t in enumerate(types))


def past(case_id, *follow_ups, **changes):
    values = {"id": case_id, "incident": f"I-{case_id}", "confirmed": True, "passed_check": True,
              "events": events(case_id), "follow_ups": tuple(follow_ups), **changes}
    return PastCase(**values)


def open_case(near, *follow_ups, types=FULL):
    return OpenCase("O", True, events("O", types), tuple(near),
                    {p.id: Comparison(n, p.id, True) for n, p in enumerate(near)}, follow_ups=tuple(follow_ups))


# ---- policy

def test_a_lesson_only_applies_to_the_check_it_is_about():
    a, b = past("A"), past("B")
    assert decide(open_case([a, b]), [Lesson("L", (a, b), 1)]).result == ASK
    other = decide(open_case([a, b]), [Lesson("L", (a, b), 1, check_question="Other?")])
    assert other.result == MONITOR and ORIGINAL_CHECK in other.reason


def test_a_support_must_have_passed_the_question_the_lesson_is_about():
    a, b = past("A", FollowUp(MODEL_Q, True)), past("B", FollowUp(MODEL_Q, False))
    about_model = Lesson("L", (a, b), 1, check_question=MODEL_Q)
    assert policy.incident_count(about_model) == 1
    assert decide(open_case([a, b], FollowUp(MODEL_Q, True)), [about_model]).result == MONITOR


def test_after_a_follow_up_the_newest_question_is_what_counts():
    a, b = past("A", FollowUp(MODEL_Q, True)), past("B", FollowUp(MODEL_Q, True))
    first, second = Lesson("L1", (a, b), 1), Lesson("L2", (a, b), 2, check_question=MODEL_Q)
    passed, failed = FollowUp(MODEL_Q, True), FollowUp(MODEL_Q, False)
    assert decide(open_case([a, b], passed), [first]).result == MONITOR
    assert decide(open_case([a, b], passed), [first, second]).evidence["applied_lesson_ids"] == ["L2"]
    assert decide(open_case([a, b], failed), [first, second]).result == REVIEW


def test_a_retired_lesson_never_flags():
    a, b = past("A"), past("B")
    assert decide(open_case([a, b]), [Lesson("L", (a, b), 1, retired=True)]).result == MONITOR


def test_questions_that_were_asked_or_fooled_are_not_suggested():
    a, b = past("A"), past("B")
    case = open_case([a, b])
    flagged = decide(case, [Lesson("L", (a, b), 1)])
    asks = [Question(MODEL_Q, ("A",)), Question(CALL_Q), Question(PAYEE_Q)]
    decision, chosen = add_question(flagged, case, asks)
    assert chosen == CALL_Q and MODEL_Q in decision.reason and "A" in decision.reason
    assert add_question(flagged, case, asks, {"A"})[1] == MODEL_Q          # that memory is switched off
    asked = open_case([a, b], FollowUp(CALL_Q, True))
    assert add_question(flagged, asked, asks)[1] == PAYEE_Q
    none_left = add_question(flagged, case, [Question(MODEL_Q, ("A",))])
    assert none_left[0].result == REVIEW and none_left[1] is None
    calm = decide(case, [])
    assert add_question(calm, case, asks) == (calm, None)


def test_skipping_never_hides_a_flag():
    """Over random cases: if can_apply says no, the case is never flagged, whatever the switches and answers."""
    rng = random.Random(7)
    types = ("device_registered", "password_reset", "payee_added", "sim_change", "limit_increase")
    skipped = flagged = 0
    for _ in range(4000):
        def some(case_id):
            follow_ups = tuple(FollowUp(q, rng.random() < .7) for q in rng.sample([MODEL_Q, CALL_Q], rng.randint(0, 2)))
            order = tuple(rng.sample(types, rng.choice([3, 3, 4]))) if rng.random() < .5 else FULL
            return past(case_id, *follow_ups, events=events(case_id, order), confirmed=rng.random() < .8,
                        passed_check=rng.choice([True, True, True, False, None]))
        cases = [some(x) for x in "ABCD"]
        lessons = [Lesson(f"L{n}", tuple(rng.sample(cases, 2)), rng.choice([1, 1, None]),
                          rng.choice([ORIGINAL_CHECK, MODEL_Q]), rng.random() < .1) for n in range(2)]
        case = open_case(cases, *([FollowUp(MODEL_Q, True)] if rng.random() < .4 else []),
                         types=FULL if rng.random() < .5 else tuple(rng.sample(types, 4)))
        result = decide(case, lessons).result
        flagged += result == ASK
        if not any(can_apply(case, l) for l in lessons):
            skipped += 1
            assert result == MONITOR
    assert skipped > 500 and flagged > 100                                # the test really covered both


# ---- the whole loop, through the API

@pytest.fixture
def fake(client, monkeypatch):
    fake = FakeMeko()
    run(up_to_draft(fake))
    monkeypatch.setattr(services, "open_meko", fake.session)
    monkeypatch.setattr(services, "model", llm.Gemini())
    assert client.post("/lessons/LESSON-1/approve").status_code == 200
    return fake


def post(client, path, expected=200, **body):
    response = client.post(path, json=body)
    assert response.status_code == expected, response.text
    return response.json()


def answer(client, case_id, question, passed, expected=200):
    return post(client, f"/cases/{case_id}/follow-up", expected, question=question, passed=passed)


def close(client, case_id, outcome, incident, expected=200):
    return post(client, f"/cases/{case_id}/outcome", expected, outcome=outcome, incident=incident, note="test")


def like_elena(client, case_id, account):
    """Another customer with Elena's event order. The fake reader knows Elena's chat, so it is reused."""
    post(client, "/events", events=[
        {"id": f"{account}-{n}", "account_id": account, "type": t, "occurred_at": f"2026-12-25T10:0{n}:00Z"}
        for n, t in enumerate(FULL)])
    chat = [{"sender": m["sender"], "text": m["text"]} for m in client.get(f"/cases/{ELENA}").json()["chat"]]
    return post(client, "/cases", 201, id=case_id, account_id=account, language="es", check_question=ORIGINAL_CHECK,
                contacted_at="2026-12-25T11:00:00Z", chat=chat)


def record(client, question):
    return next(c for c in client.get("/checks").json() if c["question"] == question)


def test_a_passed_or_failed_follow_up_changes_the_recommendation(client, fake):
    assert latest(ELENA)["playbook"]["question"] == MODEL_Q
    answer(client, ELENA, CALL_Q, True, expected=409)                     # not the suggested one
    assert answer(client, ELENA, MODEL_Q, True)["result"] == "monitor"
    assert client.get(f"/cases/{ELENA}").json()["follow_ups"][0]["recorded_by"] == "Test Reviewer"
    answer(client, ELENA, MODEL_Q, True, expected=409)                    # nothing is suggested any more
    answer(client, DANIEL, MODEL_Q, True, expected=409)
    assert like_elena(client, "CASE-5001", "ACC-1")["result"] == "ask_another_question"
    assert answer(client, "CASE-5001", MODEL_Q, False)["result"] == "human_review"


def test_when_scammers_beat_the_new_question_the_app_learns_it(client, fake):
    fake.nearest = [ELENA, "CASE-5001", "CASE-3105"]
    answer(client, ELENA, MODEL_Q, True)
    waiting = like_elena(client, "CASE-5001", "ACC-1")
    assert waiting["playbook"]["question"] == MODEL_Q
    # Elena turns out to be a takeover that passed the new question: one failure is enough to stop suggesting it.
    closed = close(client, ELENA, "confirmed", "INC-100")
    assert closed["drafted_lesson_ids"] == []                             # LESSON-1 covers the first check already
    assert [d["case_id"] for d in closed["decisions"]] == ["CASE-5001"]
    now = latest("CASE-5001")
    assert now["result"] == "ask_another_question" and now["playbook"]["question"] == CALL_Q
    assert f"passed in {ELENA}" in now["reason"]
    assert record(client, MODEL_Q)["status"] == "fooled once"
    # Switching Elena's memory off brings the question back, from saved evidence.
    calls = len(fake.calls)
    client.put(f"/memories/{ELENA}", json={"enabled": False})
    assert latest("CASE-5001")["playbook"]["question"] == MODEL_Q
    client.put(f"/memories/{ELENA}", json={"enabled": True})
    assert len(fake.calls) == calls


def test_two_failures_of_the_new_question_become_a_lesson_about_it(client, fake, monkeypatch):
    # The new cases reuse Elena's chat, so the fake reader compares "Elena" with them.
    monkeypatch.setattr(gemini, "_client", FakeGemini(compare_override={
        f"{ELENA}>{c}": {"case_id": c, "same_reason": True, "why": "test"} for c in (ELENA, "CASE-5001")}))
    fake.nearest = [ELENA, "CASE-5001", "CASE-3105"]
    like_elena(client, "CASE-5001", "ACC-1")
    third = like_elena(client, "CASE-5002", "ACC-2")
    assert third["playbook"]["question"] == MODEL_Q
    for case_id in (ELENA, "CASE-5001", "CASE-5002"):                     # all answered before any was found out
        assert answer(client, case_id, MODEL_Q, True)["result"] == "monitor"
    assert close(client, ELENA, "confirmed", "INC-100")["drafted_lesson_ids"] == []
    assert close(client, "CASE-5001", "confirmed", "INC-101")["drafted_lesson_ids"] == ["LESSON-2"]
    lesson = client.get("/lessons/LESSON-2").json()
    assert lesson["check_question"] == MODEL_Q and lesson["status"] == "draft"
    assert {s["case_id"] for s in lesson["supporting_cases"]} == {ELENA, "CASE-5001"}
    assert latest("CASE-5002")["result"] == "monitor"                     # not before a person approves
    post(client, "/lessons/LESSON-2/approve")
    now = latest("CASE-5002")
    assert now["result"] == "ask_another_question" and now["playbook"]["question"] == CALL_Q
    assert now["evidence"]["applied_lesson_ids"] == ["LESSON-2"]
    assert record(client, MODEL_Q)["status"] == "wearing out"


def test_check_records_count_incidents_and_say_what_is_unknown(client, fake):
    first = record(client, ORIGINAL_CHECK)
    assert first["status"] == "wearing out" and first["lesson_ids"] == ["LESSON-1"]
    assert first["situations"][0] == {"event_order": list(FULL), "incidents": 2, "case_ids": ["CASE-3105", NEW],
                                      "wearing_out": True}
    assert not any(s["wearing_out"] for s in first["situations"][1:])
    assert first["answer_unknown"] == 80                                  # library chats nobody has read yet
    assert record(client, CALL_Q)["status"] == "never asked"
    client.put("/memories/CASE-3105", json={"enabled": False})
    alone = record(client, ORIGINAL_CHECK)["situations"][0]
    assert (alone["incidents"], alone["wearing_out"]) == (1, False)


def test_a_new_example_joins_the_lesson_and_counts_even_if_the_first_two_are_not_found(client, fake, monkeypatch):
    monkeypatch.setattr(gemini, "_client", FakeGemini(compare_override={
        f"{ELENA}>{ELENA}": {"case_id": ELENA, "same_reason": True, "why": "test"}}))
    assert close(client, ELENA, "confirmed", "INC-100")["drafted_lesson_ids"] == []
    lesson = client.get("/lessons/LESSON-1").json()
    assert lesson["incident_count"] == 3 and len(fake.in_pack("lessons")) == 1
    fake.nearest = [ELENA, "CASE-3790", "CASE-2968"]                      # the first two are no longer the closest
    assert like_elena(client, "CASE-5001", "ACC-1")["result"] == "ask_another_question"
    client.put(f"/memories/{ELENA}", json={"enabled": False})
    assert latest("CASE-5001")["result"] == "monitor"


# ---- closing cases safely

@pytest.mark.parametrize("tool", ["conversation_create", "memory_search", "memory_add", "conversation_add_message"])
def test_a_failure_while_closing_can_be_retried(client, fake, tool):
    fake.fail = tool
    assert "retry" in close(client, ELENA, "confirmed", "INC-100", expected=502)["detail"]
    fake.fail = None
    close(client, ELENA, "cleared", "INC-100", expected=409)              # a retry cannot change the outcome
    close(client, ELENA, "confirmed", "INC-100")
    close(client, ELENA, "confirmed", "INC-100", expected=409)
    copies = [m for m in fake.in_pack("finished").values() if m["metadata"]["case_id"] == ELENA]
    assert len(copies) == 1


def test_a_follow_up_answer_that_did_not_reach_meko_is_never_ignored(client, fake):
    fake.fail = "memory_add"
    assert answer(client, ELENA, MODEL_Q, True)["result"] == "monitor"    # decided from the bank's own record
    fake.fail = None
    packs = dict(fake.packs)
    run(review.run(fake, packs, llm.Gemini(), ELENA))                     # a review that relies on Meko refuses
    assert latest(ELENA)["result"] == "human_review" and "has not reached Meko" in latest(ELENA)["reason"]


def test_a_failed_chat_reading_is_tried_again_on_recheck(client, fake, monkeypatch, tmp_path):
    monkeypatch.setattr(gemini, "_client", FakeGemini(fail=True))
    assert like_elena(client, "CASE-5001", "ACC-1")["result"] == "human_review"
    monkeypatch.setattr(gemini, "_client", FakeGemini())
    client.post("/recheck")
    assert latest("CASE-5001")["result"] == "ask_another_question"


# ---- lesson control

def test_clearing_a_flagged_customer_sends_the_lesson_back(client, fake):
    assert close(client, ELENA, "cleared", "INC-100")["lessons_sent_back"] == ["LESSON-1"]
    lesson = client.get("/lessons/LESSON-1").json()
    assert lesson["status"] == "approved, needs review" and ELENA in lesson["last_change"]["reason"]
    assert post(client, "/lessons/LESSON-1/keep", reason="one false alarm is fine")["lesson"]["status"] == "approved"
    post(client, "/lessons/LESSON-1/keep", 409, reason="again")


def test_clearing_a_customer_nobody_flagged_sends_nothing_back(client, fake):
    assert close(client, DANIEL, "cleared", "INC-100")["lessons_sent_back"] == []


def test_retiring_a_lesson_stops_it_at_once_and_for_good(client, fake):
    calls = len(fake.calls)
    post(client, "/lessons/LESSON-1/retire", reason="too many false alarms")
    assert results()[ELENA] == "monitor" and len(fake.calls) == calls
    client.post("/recheck")
    assert results()[ELENA] == "monitor"
    post(client, "/lessons/LESSON-1/approve", 409)
    fresh = like_elena(client, "CASE-5001", "ACC-1")                      # Meko still holds the lesson
    assert fresh["result"] == "monitor"


def test_rejecting_a_draft(client, monkeypatch):
    fake = FakeMeko()
    run(up_to_draft(fake))
    monkeypatch.setattr(services, "open_meko", fake.session)
    post(client, "/lessons/LESSON-1/retire", 409, reason="not approved yet")
    assert post(client, "/lessons/LESSON-1/reject", reason="not convincing")["lesson"]["status"] == "rejected"
    post(client, "/lessons/LESSON-1/approve", 409)
    post(client, "/lessons/LESSON-1/reject", 422, reason="   ")
    assert not [m for m in fake.in_pack("lessons").values()]


# ---- explaining a decision

def test_a_decision_can_be_explained_from_what_was_recorded(client, fake):
    decision = latest(ELENA)
    got = client.get(f"/decisions/{decision['id']}").json()
    assert got["decision"]["evidence"]["matched_case_ids"] == ["CASE-3105", NEW]
    assert [(c["case_id"], c["outcome"], c["same_reason"], c["order_matches"], c["matched"], c["score"])
            for c in got["closest"]] == [("CASE-3105", "confirmed", True, True, True, .5),
                                         (NEW, "confirmed", True, True, True, .5),
                                         ("CASE-3790", "cleared", True, False, False, .5)]
    assert all(c["why"] for c in got["closest"])
    assert got["trace"]["conversation_id"] == decision["conversation_id"] and got["trace"]["steps"]
    assert {m["meko_id"] for m in got["memories"]} == set(decision["memory_ids"])
    assert {(m["kind"], m["subject_id"]) for m in got["memories"]} >= {("lesson", "LESSON-1"), ("chat_finding", ELENA)}
    case = client.get(f"/cases/{ELENA}").json()
    assert case["reading"]["quote"] == case["chat"][0]["text"] and "screen" in case["reading"]["reason"]
    assert ORIGINAL_CHECK in client.get("/lessons/LESSON-1").json()["statement"]
    assert client.get("/decisions/999999").status_code == 404


def test_what_was_not_recorded_is_null_not_guessed(client):
    first = client.get(f"/cases/{ELENA}").json()                          # sample data only: no agent has run
    assert first["reading"] is None
    got = client.get(f"/decisions/{first['latest_decision']['id']}").json()
    assert got["closest"] == [] and got["trace"] is None and got["memories"] == []
    with db.connect() as conn:                                            # an answer the app rejected
        conn.execute("INSERT INTO gemini_results (purpose, subject_id, model_requested, reused, text) "
                     "VALUES ('chat', %s, 'm', false, 'not json')", (ELENA,))
    assert client.get(f"/cases/{ELENA}").json()["reading"] is None


def test_after_a_switch_the_explanation_says_what_no_longer_counts(client, fake):
    """One case left is not enough for the lesson, so nothing counts as a match any more."""
    client.put("/memories/CASE-3105", json={"enabled": False})
    got = client.get(f"/decisions/{latest(ELENA)['id']}").json()
    assert {c["case_id"]: c["matched"] for c in got["closest"]} == {"CASE-3105": False, NEW: False, "CASE-3790": False}


# ---- sign-in

CHANGES = [("post", "/events"), ("post", "/cases"), ("post", f"/cases/{ELENA}/follow-up"),
           ("post", f"/cases/{ELENA}/outcome"), ("post", "/lessons/LESSON-1/approve"),
           ("post", "/lessons/LESSON-1/reject"), ("post", "/lessons/LESSON-1/retire"),
           ("post", "/lessons/LESSON-1/keep"), ("post", "/lessons/LESSON-1/report"),
           ("put", "/memories/CASE-3105"), ("post", "/learnings"), ("post", "/recheck"),
           ("post", "/reset")]


@pytest.mark.parametrize("header", ["", "Bearer wrong-token-0123456789", "Bearer ", "test-token-0123456789",
                                    "Basic test-token-0123456789", "Bearer té"])
def test_every_change_needs_a_reviewer(client, header):
    for method, path in CHANGES:
        response = getattr(client, method)(path, headers={"Authorization": header.encode("utf-8")})
        assert response.status_code == 401, (method, path)


def test_no_route_that_changes_something_was_forgotten(client):
    from app.main import app
    paths = {(m.lower(), r.path.replace("{case_id}", ELENA).replace("{lesson_id}", "LESSON-1")
              .replace("{past_case_id}", "CASE-3105"))
             for r in app.routes for m in getattr(r, "methods", None) or () if m not in ("GET", "HEAD")}
    assert paths == set(CHANGES)


@pytest.mark.parametrize("setting", ["", "Ana", "Ana=short", "=test-token-0123456789"])
def test_without_a_proper_reviewer_nothing_can_be_changed(client, monkeypatch, setting):
    monkeypatch.setenv("REVIEWERS", setting)
    assert client.post("/reset").status_code == 503
    assert client.get("/cases").status_code == 200


# ---- intake and skipping

def test_an_event_counts_once_and_cannot_change(client):
    event = {"id": "EV-1", "account_id": "ACC-1", "type": "payee_added", "occurred_at": "2026-12-25T10:00:00Z"}
    assert post(client, "/events", events=[event]) == {"received": 1, "added": 1}
    assert post(client, "/events", events=[event])["added"] == 0
    changed = {**event, "type": "sim_change"}
    post(client, "/events", 409, events=[{**event, "id": "EV-2"}, changed])
    assert post(client, "/events", events=[{**event, "id": "EV-2"}])["added"] == 1      # the bad batch left nothing
    post(client, "/events", 422, events=[{**event, "occurred_at": "2026-12-25T10:00:00"}])   # no time zone


def test_a_case_takes_only_its_own_recent_events(client, fake):
    base = {"type": "sim_change"}
    post(client, "/events", events=[
        {**base, "id": "old", "account_id": "ACC-1", "occurred_at": "2026-12-20T10:00:00Z"},
        {**base, "id": "later", "account_id": "ACC-1", "occurred_at": "2026-12-25T12:00:00Z"},
        {**base, "id": "other", "account_id": "ACC-2", "occurred_at": "2026-12-25T10:00:00Z"}])
    like_elena(client, "CASE-5001", "ACC-1")
    assert [e["id"] for e in client.get("/cases/CASE-5001").json()["events"]] == ["ACC-1-0", "ACC-1-1", "ACC-1-2"]
    body = {"account_id": "ACC-9", "language": "en", "check_question": "q", "contacted_at": "2026-12-25T11:00:00Z",
            "chat": [{"sender": "customer", "text": "hi"}]}
    post(client, "/cases", 409, id="CASE-5009", **body)                   # no events at all
    post(client, "/cases", 409, id="CASE-5001", **{**body, "account_id": "ACC-1"})


def test_a_case_no_lesson_can_apply_to_costs_no_search_or_comparison(client, fake):
    post(client, "/events", events=[{"id": "x1", "account_id": "ACC-3", "type": "payee_added",
                                     "occurred_at": "2026-12-25T10:00:00Z"}])
    before = len(fake.calls)
    chat = [{"sender": m["sender"], "text": m["text"]} for m in client.get(f"/cases/{ELENA}").json()["chat"]]
    made = post(client, "/cases", 201, id="CASE-5003", account_id="ACC-3", language="es", chat=chat,
                check_question=ORIGINAL_CHECK, contacted_at="2026-12-25T11:00:00Z")
    assert made["result"] == "monitor" and "no lesson can apply" in made["trigger"]
    assert "memory_search" not in [t for t, _ in fake.calls[before:]]
    before = len(fake.calls)
    client.post("/recheck")
    searched = {a["conversation_id"] for t, a in fake.calls[before:] if t == "memory_search"}
    assert len(searched) == 2                                             # Elena and Daniel only
    assert len(client.get("/cases/CASE-5003").json()["decisions"]) == 1   # an unchanged answer adds no line


def test_evidence_saved_by_the_previous_version_still_works(client, fake):
    """Before this version, saved evidence had no check, follow-up or question fields."""
    inputs = json.loads(json.dumps(latest(ELENA)["inputs"]))
    for part in [inputs["case"], *inputs["lessons"], *inputs["case"]["retrieved"],
                 *itertools.chain(*(l["supports"] for l in inputs["lessons"]))]:
        part.pop("check_question", None), part.pop("follow_ups", None), part.pop("retired", None)
    inputs["playbook"] = {"question": MODEL_Q, "passage": "p", "chunk_id": "c", "document_id": "d"}
    del inputs["questions"], inputs["passages"]
    with db.connect() as conn:
        store.add_decision(conn, ELENA, policy.Decision(ASK, "old", {}), "old version", inputs=inputs)
        service.switch_memory(conn, "CASE-2968", False)
    assert latest(ELENA)["result"] == ASK and latest(ELENA)["playbook"]["question"] == MODEL_Q
