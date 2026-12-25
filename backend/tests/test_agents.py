"""The agents, with a fake Meko and saved Gemini answers (recorded/gemini.json says which are recorded). Nothing here calls a live service."""
import asyncio
import inspect
import json

import pytest

from app import db, llm, seed, service, store   # first: makes nextcall importable
from nextcall import gemini, meko
from app.agents import account, conversation, datapacks, learning, review
from fakes import GEMINI, SAMPLE, FakeGemini, FakeMeko
from story import story

ELENA, DANIEL = "CASE-4417", "CASE-4423"


@pytest.fixture(autouse=True)
def no_live_services(monkeypatch, tmp_path):
    monkeypatch.setattr(meko, "LEDGER", tmp_path / "ledger.jsonl")
    monkeypatch.setattr(gemini, "LEDGER", tmp_path / "ledger.jsonl")
    monkeypatch.setattr(llm, "CACHE", tmp_path / "gemini")
    monkeypatch.setattr(gemini, "_client", FakeGemini())


@pytest.fixture
def ready(database):
    with db.connect() as conn:
        db.migrate(conn)
        seed.reset(conn, sample_lesson=False)


def run(coroutine):
    return asyncio.run(coroutine)


def latest(case_id):
    with db.connect() as conn:
        return store.decisions(conn, case_id)[-1]


def count(sql):
    with db.connect() as conn:
        return conn.execute(sql).fetchone()["count"]


async def up_to_draft(fake):
    packs, model = await datapacks.create(fake), llm.Gemini()
    with db.connect() as conn:
        past = [p["id"] for p in store.past_cases(conn)]
    for case_id in past:
        events = await account.run(fake, packs, case_id)
        finding = await conversation.run(fake, packs, model, case_id)
        await learning.publish_past_case(fake, packs, case_id, finding, events)
    for case_id in (ELENA, DANIEL):
        await account.run(fake, packs, case_id)
        await conversation.run(fake, packs, model, case_id)
    return packs, model, await learning.draft(fake, packs, model)


async def up_to_published(fake):
    packs, model, lesson_id = await up_to_draft(fake)
    with db.connect() as conn:
        service.record_approval(conn, lesson_id, "test reviewer")
    await learning.publish_lesson(fake, packs, lesson_id)
    return packs, model


def test_quote_not_in_the_chat_is_rejected():
    chat = [{"sender": "customer", "text": "My screen broke."}, {"sender": "bank", "text": "Is this your new phone?"}]
    answer = {"reason": "r", "check_asked": "q", "passed_check": True, "quote": "My screen broke."}
    assert conversation.checked(json.dumps(answer), chat)["quote"] == "My screen broke."
    for quote in ("My screen is broken.", "Is this your new phone?"):
        with pytest.raises(llm.GeminiError, match="quote rejected"):
            conversation.checked(json.dumps({**answer, "quote": quote}), chat)


def test_a_rejected_quote_gives_no_finding_and_human_review(ready, monkeypatch):
    bad = json.dumps({"reason": "r", "check_asked": "q", "passed_check": True, "quote": "words nobody said"})
    monkeypatch.setattr(gemini, "_client", FakeGemini(chat_override={ELENA: bad}))
    fake = FakeMeko()

    async def go():
        packs, model = await datapacks.create(fake), llm.Gemini()
        await account.run(fake, packs, ELENA)
        assert await conversation.run(fake, packs, model, ELENA) is None
        await review.run(fake, packs, model, ELENA)

    run(go())
    assert not any(m["metadata"]["kind"] == "chat_finding" for m in fake.memories.values())
    assert latest(ELENA)["result"] == "human_review"


def test_a_draft_lesson_is_never_sent_to_meko(ready):
    fake = FakeMeko()

    async def go():
        packs, _, lesson_id = await up_to_draft(fake)
        assert lesson_id == "LESSON-1"
        sent = json.dumps([args for _, args in fake.calls], ensure_ascii=False)
        assert lesson_id not in sent
        assert not any(m["metadata"]["kind"] == "lesson" for m in fake.memories.values())
        before = len(fake.calls)
        with pytest.raises(PermissionError):
            await learning.publish_lesson(fake, packs, lesson_id)
        assert len(fake.calls) == before

    run(go())


def test_review_agent_gets_no_lesson_directly(ready):
    assert list(inspect.signature(review.run).parameters) == ["meko", "packs", "model", "case_id", "notice"]
    fake = FakeMeko()

    async def go():
        packs, model = await up_to_published(fake)
        # Postgres has an approved lesson, but Meko no longer returns it: no lesson may apply.
        for memory_id in [i for i, m in fake.memories.items() if m["metadata"]["kind"] == "lesson"]:
            del fake.memories[memory_id]
        await review.run(fake, packs, model, ELENA)

    run(go())
    assert latest(ELENA)["result"] == "monitor"


@pytest.mark.parametrize("tool", ["memory_get_all", "memory_search", "knowledgebase_search",
                                  "conversation_add_message", "conversation_create"])
def test_a_meko_failure_gives_human_review(ready, tool):
    fake = FakeMeko()

    async def go():
        packs, model = await up_to_published(fake)
        fake.fail = tool
        await review.run(fake, packs, model, ELENA)

    run(go())
    decision = latest(ELENA)
    assert decision["result"] == "human_review" and "Failed evidence" in decision["reason"]
    assert decision["playbook"] is None


def test_a_gemini_failure_gives_human_review(ready, monkeypatch):
    fake = FakeMeko()

    async def go():
        packs, model = await up_to_published(fake)
        monkeypatch.setattr(gemini, "_client", FakeGemini(fail=True))
        await review.run(fake, packs, llm.Gemini(), ELENA)

    run(go())
    assert latest(ELENA)["result"] == "human_review"


def test_saved_ids_are_the_ones_meko_returned(ready):
    fake = FakeMeko()

    async def go():
        packs, model = await up_to_published(fake)
        await review.run(fake, packs, model, ELENA)

    run(go())
    with db.connect() as conn:
        saved = {r["meko_id"] for r in conn.execute("SELECT meko_id FROM meko_memories")}
        conversations = {r["conversation_id"] for r in conn.execute("SELECT conversation_id FROM agent_runs")}
    decision = latest(ELENA)
    assert saved == set(fake.memories)
    assert conversations <= set(fake.conversations)
    assert decision["conversation_id"] == fake.conversations[-1]
    assert decision["memory_ids"] and set(decision["memory_ids"]) <= set(fake.memories)


def test_the_whole_story_and_switching_needs_no_calls(ready):
    fake = FakeMeko()
    stages = dict(run(story(fake.session, llm.Gemini(), lambda _: "test reviewer")))
    assert stages["before approval"] == {ELENA: "monitor", DANIEL: "monitor"}
    assert stages["after approval"] == {ELENA: "ask_another_question", DANIEL: "monitor"}
    assert stages["French case switched off"] == {ELENA: "monitor", DANIEL: "monitor"}
    assert stages["Unrelated case switched off"] == {ELENA: "monitor", DANIEL: "monitor"}
    assert stages["Extra check: French case back on, unrelated still off"][ELENA] == "ask_another_question"
    assert count("SELECT count(*) FROM agent_runs") > 0
    before, requests = len(fake.calls), meko.LEDGER.read_text().count("gemini_request")
    with db.connect() as conn:
        service.switch_memory(conn, "CASE-3105", False)
    assert latest(ELENA)["result"] == "monitor"
    assert (len(fake.calls), meko.LEDGER.read_text().count("gemini_request")) == (before, requests)


def test_the_quote_gemini_miscopied_in_the_live_run_is_rejected():
    chat = next(c["chat"] for c in SAMPLE["past_cases"] if c["id"] == "CASE-3587")
    with pytest.raises(llm.GeminiError, match="quote rejected"):
        conversation.checked(GEMINI["chat_3587_as_recorded"], chat)


def test_with_that_answer_no_lesson_is_drafted_and_nothing_changes(ready, monkeypatch):
    monkeypatch.setattr(gemini, "_client", FakeGemini(chat_override={"CASE-3587": GEMINI["chat_3587_as_recorded"]}))
    stages = dict(run(story(FakeMeko().session, llm.Gemini(), lambda _: "test reviewer")))
    assert all(result == {ELENA: "monitor", DANIEL: "monitor"} for result in stages.values())
    assert count("SELECT count(*) FROM lessons") == 0


def test_findings_are_found_past_the_first_page_of_memories(ready):
    fake = FakeMeko()

    async def go():
        packs, model = await datapacks.create(fake), llm.Gemini()
        for n in range(120):   # notes Meko adds by itself
            fake.memories[f"note-{n}"] = {"pack": packs["signals"], "text": "a note", "metadata": {}}
        await account.run(fake, packs, ELENA)
        await conversation.run(fake, packs, model, ELENA)
        await review.run(fake, packs, model, ELENA)

    run(go())
    assert latest(ELENA)["result"] == "monitor"


def test_the_recorded_comparison_for_daniel_would_flag_him(ready, monkeypatch):
    """A known wrong answer from the live model, kept as it was. policy.py flags what it is told matches."""
    monkeypatch.setitem(GEMINI, "compare", {**GEMINI["compare"], **GEMINI["compare_daniel_as_recorded"]})
    stages = dict(run(story(FakeMeko().session, llm.Gemini(), lambda _: "test reviewer")))
    assert stages["after approval"] == {ELENA: "ask_another_question", DANIEL: "ask_another_question"}
