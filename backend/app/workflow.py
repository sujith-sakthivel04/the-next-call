"""What the story, the stream and the API all do: review open cases, publish an approved lesson, take in a new
case, record a follow-up answer and close a case."""
import asyncio
from contextlib import asynccontextmanager
from weakref import WeakValueDictionary

from . import db, policy, service, store
from .agents import account, conversation, learning, learnings, report, review
from .agents.base import FAILURES, ODD, STOPS, NeedsReading, Run
from .meko_client import MekoError


class PublishFailed(Exception):
    pass


_locks: WeakValueDictionary[tuple, asyncio.Lock] = WeakValueDictionary()


@asynccontextmanager
async def _one_at_a_time(subject_id: str):
    """Two people closing the same case, or approving the same lesson, at the same moment would each share it with
    Meko. The second one waits, and is then told it is done. Holds within one server process."""
    lock = _locks.setdefault((id(asyncio.get_running_loop()), subject_id), asyncio.Lock())
    async with lock:
        yield


async def _review(open_meko, packs, model, case_id: str, notice: str) -> dict:
    try:
        async with open_meko() as fresh:   # a new Meko session for every review
            await _read(fresh, packs, model, case_id)
            decision = _skip(case_id, notice)
            return decision or await review.run(fresh, packs, model, case_id, notice)
    except MekoError as e:                 # no session at all: still never a guess
        return review.failed(case_id, str(e))
    except ODD as e:
        return review.failed(case_id, f"an answer was not in the expected form ({type(e).__name__})")


async def _read(meko, packs, model, case_id: str) -> None:
    """Whatever the account and conversation agents have not saved for this case yet. A chat that cannot be
    read stays missing, and the review then gives human_review."""
    with db.connect() as conn:
        missing = [k for k in ("account_signals", "chat_finding") if not store.memory_of(conn, k, case_id)]
    try:
        if "account_signals" in missing:
            await account.run(meko, packs, case_id)
        else:
            await _share_answers(meko, packs, case_id)
        if "chat_finding" in missing:
            await conversation.run(meko, packs, model, case_id)
    except STOPS as e:
        review.failed(case_id, str(e))     # never left without a recommendation
        raise


def _skip(case_id: str, notice: str) -> dict | None:
    """The decision from code alone, if no published lesson can apply to this case."""
    with db.connect() as conn:
        db.lock(conn)
        decision = service.skippable(conn, store.case(conn, case_id))
        if not decision:
            return None
        last = store.decisions(conn, case_id)[-1:]
        if last and (last[0]["result"], last[0]["reason"]) == (decision.result, decision.reason):
            return last[0]                 # nothing changed, so history gets no new line
        return store.add_decision(conn, case_id, decision, f"{notice}; no lesson can apply")


async def _share_answers(meko, packs, case_id: str) -> None:
    """The account agent saves the case again when a follow-up answer is newer than what it last saved."""
    with db.connect() as conn:
        waiting = conn.execute(
            "SELECT 1 FROM follow_ups f WHERE f.case_id = %s AND NOT EXISTS (SELECT 1 FROM agent_runs r "
            "JOIN meko_memories m ON m.run_id = r.id WHERE m.kind = 'account_signals' AND m.subject_id = f.case_id "
            "AND r.created_at > f.recorded_at)", (case_id,)).fetchone()
    if waiting:
        await account.run(meko, packs, case_id)


async def review_open_cases(open_meko, model, notice: str, only: set[str] | None = None) -> list[dict]:
    """Reviews the open cases that a published lesson could apply to. The others get the same answer from code,
    without a Meko search or a Gemini call. only: limit it to these cases."""
    with db.connect() as conn:
        packs = store.datapacks(conn)
        rows = [c for c in store.cases(conn, "open") if only is None or c["id"] in only]
    return [_skip(c["id"], notice) or await _review(open_meko, packs, model, c["id"], notice) for c in rows]


async def approve_and_publish(open_meko, model, lesson_id: str, approved_by: str) -> list[dict]:
    async with _one_at_a_time(lesson_id):
        await _publish(open_meko, lesson_id, approved_by)
    return await review_open_cases(open_meko, model, "something was published")


async def _publish(open_meko, lesson_id: str, approved_by: str) -> None:
    with db.connect() as conn:
        service.record_approval(conn, lesson_id, approved_by)
        packs = store.datapacks(conn)
    try:
        if not packs:
            raise MekoError("there are no datapacks yet; run backend/story.py first")
        async with open_meko() as meko:
            await learning.publish_lesson(meko, packs, lesson_id)
            await report.save(meko, packs, lesson_id)
    except STOPS:
        raise
    except (*FAILURES, *ODD) as e:
        raise PublishFailed(f"{lesson_id} is approved but was NOT published to Meko: {e}. The recommendations "
                            "are unchanged. Approve it again to retry.") from None


async def save_report(open_meko, lesson_id: str) -> None:
    """Writes the case report again: after a failure, or when more cases stand behind the lesson."""
    packs = _packs()
    with db.connect() as conn:
        service.lesson_view(conn, lesson_id)          # NotFound if there is no such lesson
    async with open_meko() as meko:
        if not await report.save(meko, packs, lesson_id):
            raise PublishFailed(f"The case report for {lesson_id} was not saved to Meko. Try again.")


async def save_learnings(open_meko) -> dict:
    """What Meko says about the playbook searches so far. Its count can lag behind by a few minutes."""
    packs = _packs()
    async with open_meko() as meko:
        return await learnings.read(meko, packs)


def _packs() -> dict:
    with db.connect() as conn:
        packs = store.datapacks(conn)
    if not packs:
        raise MekoError("there are no datapacks yet; run backend/story.py first")
    return packs


async def take_in(open_meko, model, case: dict) -> dict:
    """A support contact becomes a case, both agents read it, and it is reviewed."""
    packs = _packs()
    with db.connect() as conn:
        service.open_from_stream(conn, case)
    return (await review_open_cases(open_meko, model, "a new case", {case["id"]}))[0]


async def follow_up(open_meko, model, case_id: str, question: str, passed: bool, note: str, by: str) -> dict:
    """The answer goes to the bank's records, then through Meko to a fresh review."""
    async with _one_at_a_time(case_id):
        with db.connect() as conn:
            service.record_follow_up(conn, case_id, question, passed, note, by)
            packs = store.datapacks(conn)
        return await _review(open_meko, packs, model, case_id, "a follow-up answer was recorded")


async def close(open_meko, model, case_id: str, outcome: str, incident: str, note: str, by: str,
                decided_on=None) -> dict:
    """Closes a case, shares it, and learns from it. Sending the same outcome again retries what failed."""
    # One case at a time learns: two at once would not find each other, or would draft the same lesson twice.
    async with _one_at_a_time(case_id), _one_at_a_time("learning"):
        return await _close(open_meko, model, case_id, outcome, incident, note, by, decided_on)


async def _close(open_meko, model, case_id: str, outcome: str, incident: str, note: str, by: str, decided_on) -> dict:
    packs = _packs()
    with db.connect() as conn:
        saved = conn.execute("SELECT outcome, incident FROM past_case_outcomes WHERE case_id = %s AND decided_by "
                             "IS NOT NULL", (case_id,)).fetchone()
        if saved and _learned(conn, case_id, outcome):
            raise service.Refused(f"{case_id} is already closed and shared.")
        if saved and saved != {"outcome": outcome, "incident": incident}:
            raise service.Refused(f"{case_id} is already closed as {saved['outcome']} ({saved['incident']}).")
        back = [] if saved else service.close_case(conn, case_id, outcome, incident, note, by, decided_on)
    drafts, problem = [], None
    try:
        async with open_meko() as meko:
            finding = await _finding(meko, packs, model, case_id)
            if finding and finding.get("steering"):
                # Text written to steer the system never enters the shared memory of finished cases.
                return {"case_id": case_id, "outcome": outcome, "drafted_lesson_ids": [], "lessons_sent_back": back,
                        "decisions": [], "not_shared": "Its chat tries to steer the system, so it is not learned from."}
            if outcome == "confirmed":
                drafts = await learning.confirmed(meko, packs, model, case_id, finding)
            else:
                await learning.publish_past_case(meko, packs, case_id, finding)
    except STOPS:
        raise
    except (*FAILURES, *ODD, NeedsReading) as e:
        problem = str(e) or type(e).__name__
    with db.connect() as conn:
        if not problem and not _learned(conn, case_id, outcome):
            problem = "the learning agent could not finish"
        if problem:
            raise PublishFailed(f"{case_id} is closed as {outcome}, but this was not fully shared and learned: "
                                f"{problem}. Send the same outcome again to retry.")
        # Only a case with a question suggested can change: that question may have just been fooled.
        waiting = {c["id"] for c in store.cases(conn, "open")
                   if any(d["result"] == policy.ASK for d in store.decisions(conn, c["id"])[-1:])
                   and policy.same_order(store.policy_events(conn, c["id"]), store.policy_events(conn, case_id))}
    decisions = await review_open_cases(open_meko, model, "a case was closed", waiting) \
        if waiting and outcome == "confirmed" else []
    return {"case_id": case_id, "outcome": outcome, "drafted_lesson_ids": drafts, "lessons_sent_back": back,
            "decisions": decisions}


def _learned(conn, case_id: str, outcome: str) -> bool:
    if not store.memory_of(conn, "past_case", case_id):
        return False
    last = conn.execute("SELECT failure, steps FROM agent_runs WHERE agent_id = %s AND case_id = %s ORDER BY id DESC "
                        "LIMIT 1", (learning.AGENT, case_id)).fetchone()
    return outcome == "cleared" or last["failure"] is None


async def _finding(meko, packs, model, case_id: str) -> dict | None:
    """What the conversation agent saved in Meko. If it could not read the chat before, it tries once more."""
    with db.connect() as conn:
        memory_id = store.memory_of(conn, "chat_finding", case_id)
    if not memory_id:
        return await conversation.run(meko, packs, model, case_id)
    agent = Run(learning.AGENT, case_id, meko, packs)
    await agent.open()
    return (await agent.read_memory("signals", memory_id))["metadata"]
