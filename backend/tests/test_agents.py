"""The agents, with a fake Meko and saved Gemini answers (recorded/gemini.json says which are recorded)."""
import inspect
import json

import pytest

from app import db, library, llm, service, store   # first: makes nextcall importable
from app.agents import account, conversation, datapacks, learning, review
from app.agents.base import NeedsReading
from app.meko_client import MekoError
from nextcall import gemini, meko
from fakes import FakeGemini, FakeMeko
from flow import DANIEL, ELENA, NEW, fresh_database, latest, results, run, up_to_draft, up_to_published
from story import resume, story


@pytest.fixture(autouse=True)
def ready(database):
    fresh_database()


def one(sql):
    with db.connect() as conn:
        return next(iter(conn.execute(sql).fetchone().values()))


def answer(**changes):
    return json.dumps({"reason": "r", "check_message": 2, "passed_check": True, "reason_message": 1, **changes})


CHAT = [{"sender": "customer", "text": "手机屏幕碎了。"}, {"sender": "bank", "text": "Is this your new phone?"}]


def test_the_quote_is_the_numbered_message_copied_exactly():
    found = conversation.checked(answer(), CHAT)
    assert found["quote"] == CHAT[0]["text"] and found["check_asked"] == CHAT[1]["text"]
    assert conversation.checked(answer(reason_message=None), CHAT)["quote"] is None


@pytest.mark.parametrize("number", [0, 3, -1, 2, "0", "2", "one", "1.0", "", 1.0, True])
def test_an_invalid_message_number_is_a_failed_reading(number):
    with pytest.raises(llm.GeminiError, match="invalid message number"):
        conversation.checked(answer(reason_message=number), CHAT)


def test_a_message_number_written_as_text_is_accepted():
    found = conversation.checked(answer(reason_message="1", check_message="2"), CHAT)
    assert found["quote"] == CHAT[0]["text"] and found["check_asked"] == CHAT[1]["text"]


def test_a_failed_reading_gives_human_review(monkeypatch):
    monkeypatch.setattr(gemini, "_client", FakeGemini(chat_override={ELENA: answer(reason_message=9)}))
    fake = FakeMeko()

    async def go():
        packs, model = await datapacks.create(fake), llm.Gemini()
        await account.run(fake, packs, ELENA)
        assert await conversation.run(fake, packs, model, ELENA) is None
        await review.run(fake, packs, model, ELENA)

    run(go())
    assert not any(m["metadata"]["kind"] == "chat_finding" for m in fake.memories.values())
    assert latest(ELENA)["result"] == "human_review"


def test_the_library_is_loaded_in_the_final_test_format_without_gemini():
    fake = FakeMeko()

    async def go():
        packs, _, _ = await up_to_draft(fake, library=True)
        return packs

    run(go())
    texts = {m["metadata"]["case_id"]: m["text"] for m in fake.in_pack("finished").values()}
    assert len(texts) == 85
    for case in library.cases():
        outcome = "confirmed account takeover" if case["outcome"] == "confirmed_takeover" else "cleared, not a takeover"
        assert texts[case["case_id"]] == (f"Past case {case['case_id']}. Summary: "
                                          f"{library.summaries()[case['case_id']]} Outcome: {outcome}. "
                                          f"Resolution: {case['resolution_note']}")
    assert one("SELECT count(*) FROM cases WHERE is_library AND NOT is_sample") == 80
    assert one("SELECT count(*) FROM gemini_results WHERE subject_id NOT LIKE 'CASE-%'") == 0


def test_a_matching_library_case_is_read_before_it_can_support_a_lesson(monkeypatch):
    lib = next(c for c in library.cases() if c["outcome"] == "confirmed_takeover"
               and [e["type"] for e in sorted(c["events"], key=lambda e: -e["minutes_before_chat"])
                    if e["type"] != "transfer_attempt"] == ["device_registered", "password_reset", "payee_added"])
    case_id = lib["case_id"]
    monkeypatch.setattr(gemini, "_client", FakeGemini(compare_override={
        f"{NEW}>{case_id}": {"case_id": case_id, "same_reason": True, "why": "test"}}))
    fake = FakeMeko(nearest=[case_id, "CASE-2968", "CASE-3342"])
    _, _, lesson_id = run(up_to_draft(fake, library=True))
    with db.connect() as conn:
        assert store.supporting_ids(conn, lesson_id) == sorted([NEW, case_id])
        assert store.case(conn, case_id)["passed_check"] is True
    assert one(f"SELECT count(*) FROM gemini_results WHERE subject_id = '{case_id}' AND purpose = 'chat'") == 1
    assert one(f"SELECT count(*) FROM gemini_results WHERE subject_id = '{case_id}' AND purpose = 'summary'") == 0


def test_each_job_has_its_own_datapack():
    fake = FakeMeko()
    run(up_to_published(fake))
    kinds = {role: {m["metadata"]["kind"] for m in fake.in_pack(role).values()} for role in fake.packs}
    assert kinds == {"signals": {"account_signals", "chat_finding"}, "finished": {"past_case"},
                     "lessons": {"lesson"}, "traces": set()}
    for tool, args in fake.calls:
        if tool in ("conversation_create", "conversation_add_message"):
            assert args.get("datapack_id") in (fake.packs["traces"], None)


def test_a_draft_lesson_is_never_sent_to_meko():
    fake = FakeMeko()

    async def go():
        packs, _, lesson_id = await up_to_draft(fake)
        assert lesson_id == "LESSON-1"
        assert lesson_id not in json.dumps([args for _, args in fake.calls], ensure_ascii=False)
        before = len(fake.calls)
        with pytest.raises(PermissionError):
            await learning.publish_lesson(fake, packs, lesson_id)
        assert len(fake.calls) == before

    run(go())


def test_review_agent_gets_no_lesson_directly():
    assert list(inspect.signature(review.run).parameters) == ["meko", "packs", "model", "case_id", "notice"]
    fake = FakeMeko()

    async def go():
        packs, model, _ = await up_to_published(fake)
        for memory_id in list(fake.in_pack("lessons")):   # approved in Postgres, but Meko no longer returns it
            del fake.memories[memory_id]
        await review.run(fake, packs, model, ELENA)

    run(go())
    # Not "ask", because the lesson is only used from Meko. Not "monitor" either: a missing lesson hides a match.
    assert latest(ELENA)["result"] == "human_review"


def test_review_searches_as_the_final_test_did():
    fake = FakeMeko()
    run(up_to_published(fake))
    searches = [args for tool, args in fake.calls
                if tool == "memory_search" and args["datapack_id"] == fake.packs["finished"]
                and args["agent_id"] == "nextcall_review"]
    assert searches and all(a["limit"] == 3 and a["query"].startswith("Open case. Summary: ") for a in searches)


def test_without_a_supporting_case_in_the_top_three_nothing_changes():
    fake = FakeMeko()

    async def go():
        packs, model, _ = await up_to_published(fake)
        fake.nearest = ["CASE-2968", "CASE-3790", "CASE-3342"]
        await review.run(fake, packs, model, ELENA)

    run(go())
    assert latest(ELENA)["result"] == "monitor"


@pytest.mark.parametrize("tool", ["memory_get_all", "memory_search", "knowledgebase_search",
                                  "conversation_add_message", "conversation_create"])
def test_a_meko_failure_gives_human_review(tool):
    fake = FakeMeko()

    async def go():
        packs, model, _ = await up_to_published(fake)
        fake.fail = tool
        await review.run(fake, packs, model, ELENA)

    run(go())
    decision = latest(ELENA)
    assert decision["result"] == "human_review" and "Failed evidence" in decision["reason"]
    assert decision["playbook"] is None


@pytest.mark.parametrize("broken", [FakeGemini(fail=True), FakeGemini(compare_override={
    f"{ELENA}>CASE-3105": {"case_id": "CASE-3105", "why": "no verdict"}})])
def test_a_failed_or_incomplete_gemini_answer_gives_human_review(monkeypatch, broken, tmp_path):
    fake = FakeMeko()

    async def go():
        packs, model, _ = await up_to_published(fake)
        monkeypatch.setattr(gemini, "_client", broken)
        monkeypatch.setattr(llm, "CACHE", tmp_path / "empty")
        await review.run(fake, packs, llm.Gemini(), ELENA)

    run(go())
    assert latest(ELENA)["result"] == "human_review"


def test_saved_ids_are_the_ones_meko_returned():
    fake = FakeMeko()
    run(up_to_published(fake))
    with db.connect() as conn:
        saved = {r["meko_id"] for r in conn.execute("SELECT meko_id FROM meko_memories")}
        conversations = {r["conversation_id"] for r in conn.execute("SELECT conversation_id FROM agent_runs")}
    decision = latest(ELENA)
    assert saved == set(fake.memories)
    assert conversations <= set(fake.conversations)
    assert decision["conversation_id"] in fake.conversations
    assert decision["memory_ids"] and set(decision["memory_ids"]) <= set(fake.memories)


def test_the_whole_story_and_switching_needs_no_calls():
    fake = FakeMeko()
    stages = dict(run(story(fake.session, llm.Gemini(), lambda _: "test reviewer", wait=0)))
    assert stages["before approval"] == {ELENA: "monitor", DANIEL: "monitor"}
    assert stages["after approval"] == {ELENA: "ask_another_question", DANIEL: "monitor"}
    assert stages["French case switched off"] == {ELENA: "monitor", DANIEL: "monitor"}
    assert stages["Unrelated case switched off"] == {ELENA: "monitor", DANIEL: "monitor"}
    assert stages["Extra check: French case back on, unrelated still off"][ELENA] == "ask_another_question"
    before, requests = len(fake.calls), meko.LEDGER.read_text().count("gemini_request")
    with db.connect() as conn:
        service.switch_memory(conn, "CASE-3105", False)
    assert results()[ELENA] == "monitor"
    assert (len(fake.calls), meko.LEDGER.read_text().count("gemini_request")) == (before, requests)




def test_errors_inside_a_live_session_are_not_hidden_in_a_group(monkeypatch):
    from contextlib import asynccontextmanager

    from app import meko_client

    @asynccontextmanager
    async def grouping_session(headers):
        try:
            yield object()
        except Exception as e:
            raise ExceptionGroup("task group", [ExceptionGroup("inner", [e])])

    monkeypatch.setattr(meko, "session", grouping_session)
    monkeypatch.setattr(meko, "KEY", "test")

    async def go():
        async with meko_client.open_meko():
            raise meko_client.MekoError("memory_add failed: test")

    with pytest.raises(meko_client.MekoError, match="memory_add failed"):
        run(go())


def test_saved_datapacks_survive_a_reset_and_are_reused():
    fake = FakeMeko()

    async def go():
        first = await datapacks.ensure(fake)
        with db.connect() as conn:
            from app import seed
            seed.reset(conn)
        assert await datapacks.ensure(fake) == first

    run(go())
    assert sum(tool == "datapack_create" for tool, _ in fake.calls) == 4


def test_a_run_stops_before_loading_if_a_datapack_is_not_empty():
    fake = FakeMeko()

    async def go():
        packs = await datapacks.ensure(fake)
        fake.memories["old"] = {"pack": packs["lessons"], "text": "old lesson", "metadata": {}}
        with pytest.raises(MekoError, match="not empty: lessons"):
            await story(fake.session, llm.Gemini(), lambda _: "test reviewer", wait=0)

    run(go())
    assert not any(tool in ("memory_add", "knowledgebase_upload_document") for tool, _ in fake.calls)


@pytest.mark.parametrize("case_id", ["CASE-3105", NEW])
def test_a_failed_reading_stops_the_run_and_publishes_nothing_for_that_case(monkeypatch, case_id):
    monkeypatch.setattr(gemini, "_client", FakeGemini(chat_override={case_id: answer(reason_message=9)}))
    fake = FakeMeko()
    with pytest.raises(NeedsReading, match=case_id):
        run(story(fake.session, llm.Gemini(), lambda _: "test reviewer", wait=0))
    assert not any(m["metadata"].get("case_id") == case_id for m in fake.in_pack("finished").values())


def test_resuming_after_that_stop_keeps_the_earlier_work(monkeypatch):
    fake = FakeMeko()
    monkeypatch.setattr(gemini, "_client", FakeGemini(chat_override={NEW: answer(reason_message=9)}))
    with pytest.raises(NeedsReading):
        run(story(fake.session, llm.Gemini(), lambda _: "test reviewer", wait=0))
    loaded = len(fake.memories)
    monkeypatch.setattr(gemini, "_client", FakeGemini())
    stages = dict(run(resume(fake.session, llm.Gemini(), lambda _: "test reviewer")))
    assert stages["after approval"] == {ELENA: "ask_another_question", DANIEL: "monitor"}
    assert len(fake.memories) == loaded + 3          # chat finding, finished case, lesson: nothing reloaded
    with db.connect() as conn:
        assert store.supporting_ids(conn, "LESSON-1") == ["CASE-3105", NEW]
