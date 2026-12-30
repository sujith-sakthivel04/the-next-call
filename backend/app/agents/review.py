"""Review agent. It is given a case id and a notice that something was published, nothing else about lessons.
It finds lessons and the closest finished cases in Meko; policy.py makes the recommendation."""
from dataclasses import replace

from nextcall import compare

from .. import db, frozen, llm, policy, store
from ..meko_client import MekoError
from .base import FAILURES, ODD, STOPS, Run, agrees, same_checks, same_events, same_summary
from .playbook import asks

AGENT = "nextcall_review"
CLOSEST = 3                    # as in the final test


async def _signals(agent: Run, case_id: str) -> tuple[dict, dict, list[str]]:
    """The newest account and chat findings the other agents saved for this case. The account agent saves again
    after each follow-up answer, so its newest finding is the one with the most answers."""
    rows = await agent.list_memories("signals")
    found, used = {}, []
    for kind, prefix in (("account_signals", f"Account signals for {case_id}:"),
                         ("chat_finding", f"Chat finding for {case_id}:")):
        best = None
        for row in rows:
            if str(row.get("data")).startswith(prefix):
                meta = (await agent.read_memory("signals", row["id"])).get("metadata")
                if isinstance(meta, dict) and meta.get("kind") == kind and meta.get("case_id") == case_id and (
                        best is None or len(meta.get("follow_ups", ())) > len(best.get("follow_ups", ()))):
                    best, best_id = meta, row["id"]
        if best is None:
            raise llm.GeminiError(f"no {kind.replace('_', ' ')} for {case_id} in Meko")
        found[kind] = best
        used.append(best_id)
    with db.connect() as conn:
        answered = len(store.follow_ups(conn, case_id))
        right = same_events(conn, case_id, found["account_signals"]["events"]) and (
            found["chat_finding"].get("steering") or same_summary(conn, case_id, found["chat_finding"]["summary"]))
    if len(found["account_signals"].get("follow_ups", ())) != answered:
        raise MekoError(f"the latest follow-up answer for {case_id} has not reached Meko")
    if not right:
        raise MekoError(f"the signals of {case_id} in Meko are not what the agents saved there")
    return found["account_signals"], found["chat_finding"], used


async def _playbook(agent: Run, ask: str) -> dict[str, dict]:
    """The playbook's questions for this case. context_search is the only search that Meko's self-learning counts, so
    it comes first; it leaves out weak matches, and then the plain search answers. Its advice to agents
    (agent_hint) is not read: text from outside is never an instruction."""
    where = {"query": ask, "conversation_id": agent.conversation_id, "datapack_id": agent.packs["lessons"],
             "agent_id": AGENT, "limit": 5}
    try:
        agent.step(f"context_search in the playbook: {ask}")
        body = await agent.meko.call("context_search", {**where, "force_source": "knowledge_base"})
        passages = body["results"]["knowledge_base"]
        found = pick_questions(passages)
        agent.step(f"context_search returned {len(passages)} passages with {len(found)} questions, "
                   f"match quality {str(body.get('match_quality'))[:20]}")
    except (MekoError, *ODD) as e:
        agent.step(f"context_search gave no usable answer ({type(e).__name__})")
        found = {}
    if found:
        return found
    agent.step(f"knowledgebase_search: {ask}")
    passages = (await agent.meko.call("knowledgebase_search", where)).get("results", [])
    found = pick_questions(passages)
    agent.step(f"knowledgebase_search returned {len(passages)} passages with {len(found)} questions")
    return found


def _events(rows) -> tuple:
    return tuple(policy.Event(e["id"], e["type"], -float(e["minutes_before_chat"])) for e in rows)


def _check(meta: dict) -> dict:
    return {"check_question": meta.get("check_question", policy.ORIGINAL_CHECK),
            "follow_ups": frozen.follow_ups(meta.get("follow_ups", ()))}


def _past(meta: dict) -> policy.PastCase:
    with db.connect() as conn:
        off = meta["case_id"] in store.disabled_ids(conn)
    return policy.PastCase(meta["case_id"], meta["incident"], meta["outcome"] == "confirmed",
                           meta["passed_check"], _events(meta["events"]), not off, **_check(meta))


def _as_approved(meta: dict) -> bool:
    """The lesson in Meko names the approval and only cases that this app has for it, as the bank recorded them."""
    with db.connect() as conn:
        approval = store.approval(conn, meta["lesson_id"])
        cases = set(store.supporting_ids(conn, meta["lesson_id"]))
        named = {s.get("case_id") for s in meta.get("supports", ())}
        if not approval or meta.get("approval_id") != approval["id"] or not named or not named <= cases:
            return False
        known = {p["id"]: p for p in store.past_cases(conn)}
        return all(s["outcome"] == known[s["case_id"]]["outcome"] and s["incident"] == known[s["case_id"]]["incident"]
                   and s["passed_check"] is not None and same_checks(conn, s["case_id"], s)
                   and same_events(conn, s["case_id"], s["events"])
                   for s in meta["supports"])


async def _untouched(agent: Run, lessons: list[str]) -> None:
    """Every finished case behind these lessons is still in Meko, as the bank recorded it. A changed one would only be
    ignored, and a deleted one would simply not come back: either would silently blind the lesson."""
    with db.connect() as conn:
        behind = {c: store.memory_of(conn, "past_case", c) for i in lessons for c in store.supporting_ids(conn, i)}
    for case_id, memory_id in behind.items():
        if not memory_id:
            continue                       # confirmed a moment ago: it is saved after it joins the lesson
        try:
            meta = (await agent.read_memory("finished", memory_id)).get("metadata")
        except STOPS:
            raise
        except MekoError as e:
            raise MekoError(f"the memory of {case_id}, which a lesson rests on, could not be read: {e}") from None
        if not agrees(meta) or meta["case_id"] != case_id:
            raise MekoError(f"the memory of {case_id}, which a lesson rests on, is not as the bank recorded it")
    agent.step(f"checked the {len(behind)} finished cases behind {', '.join(lessons)}: unchanged in Meko")


def pick_questions(results: list[dict]) -> dict[str, dict]:
    """Every question of the passages found, best passage first, with where it came from."""
    found = {}
    for hit in results:
        for question in asks(hit.get("chunk_text", "")):
            found.setdefault(question, {"question": question, "passage": hit["chunk_text"],
                                        "chunk_id": str(hit.get("id")), "document_id": str(hit.get("document_id"))})
    return found


def fooled_in(conn, events: tuple, question: str) -> tuple[str, ...]:
    """The bank's own record: confirmed takeovers with this event order whose customer passed the question."""
    return tuple(p["id"] for p in store.past_cases(conn) if p["outcome"] == "confirmed"
                 and policy.passed(past := store.policy_past(conn, p), question)
                 and policy.same_order(events, past.events))


def _all_on(case: policy.OpenCase, lessons: list) -> tuple:
    """The same evidence with every memory switched on: what a later switch could turn it into."""
    def on(items):
        return tuple(replace(p, enabled=True) for p in items)

    return replace(case, retrieved=on(case.retrieved)), [replace(l, supports=on(l.supports)) for l in lessons]


def failed(case_id: str, failure: str) -> dict:
    """A human_review decision when a review could not even start."""
    case = policy.OpenCase(case_id, None, (), failure=failure)
    with db.connect() as conn:
        return store.add_decision(conn, case_id, policy.decide(case, []), "review agent",
                                  inputs=frozen.dump(case, []))


async def run(meko, packs, model, case_id: str, notice: str = "something was published") -> dict:
    agent = Run(AGENT, case_id, meko, packs)
    passed_check, events, retrieved, comparisons, lessons = None, (), [], {}, []
    memory_ids, passages, questions, stop, failure = [], {}, [], None, None
    check = {}

    def case(failure=None):
        return policy.OpenCase(case_id, passed_check, events, tuple(retrieved), comparisons, failure,
                               **check)

    try:
        await agent.open()
        agent.step(f"received case id {case_id} and the notice: {notice}")
        account, chat, used = await _signals(agent, case_id)
        memory_ids += used
        if chat.get("steering"):
            raise llm.GeminiError("the chat has text that tries to steer this system, so no model read it. "
                                  "A person must.")
        passed_check, events, check = chat["passed_check"], _events(account["events"]), _check(account)
        query = f"Open case. Summary: {chat['summary']}"

        for hit in await agent.search("lessons", query, 10):
            meta = hit.get("metadata") or {}
            if meta.get("kind") != "lesson" or not meta.get("lesson_id"):
                continue
            with db.connect() as conn:
                known, retired = store.lesson(conn, meta["lesson_id"]), store.retired_ids(conn)
            if meta["lesson_id"] in {l.id for l in lessons}:
                agent.step(f"ignored memory {hit['id']}: {meta['lesson_id']} was already found")
                continue
            if not known or meta["lesson_id"] in retired:
                agent.step(f"ignored {meta['lesson_id']}: " + ("a person took it out of use" if known
                                                               else "this app has no approval for it"))
                continue
            if not _as_approved(meta):
                agent.step(f"ignored memory {hit['id']}: it is not {meta['lesson_id']} as a person approved it")
                continue
            memory_ids.append(hit["id"])
            supports = tuple(_past(s) for s in meta["supports"])
            lessons.append(policy.Lesson(meta["lesson_id"], supports, meta["approval_id"],
                                         meta.get("check_question", policy.ORIGINAL_CHECK)))
            agent.step(f"found {meta['lesson_id']} (memory {hit['id']}) with supporting cases "
                       f"{[p.id for p in supports]}")
        agent.step(f"{len(lessons)} approved lessons found")

        with db.connect() as conn:             # only a check: the lesson itself is always read from Meko
            lost = [l.id for l in store.policy_lessons(conn) if policy.can_apply(case(), l)
                    and store.memory_of(conn, "lesson", l.id) and l.id not in {x.id for x in lessons}]
        if lost:
            raise MekoError(f"Meko did not return {', '.join(lost)}, which could apply to this case")

        possible = [l.id for l in lessons if policy.can_apply(case(), l)]
        if lessons and not possible:
            agent.step("no lesson is about this check and event order, so nothing was searched or compared")
        if passed_check and possible:
            await _untouched(agent, possible)
            hits = await agent.closest_cases(query, CLOSEST)
            if len(hits) < CLOSEST:
                raise llm.GeminiError(f"Meko returned {len(hits)} finished cases, not {CLOSEST}")
            summaries, members = {}, {}
            for hit in hits:
                meta = hit["metadata"]
                memory_ids.append(hit["id"])
                retrieved.append(_past(meta))
                summaries[meta["case_id"]] = meta["summary"]
                for lesson_id in meta.get("lessons", ()):
                    members.setdefault(lesson_id, []).append(retrieved[-1])
                agent.step(f"Meko returned {meta['case_id']} (score {hit.get('score', 0):.3f}, {meta['outcome']})")
            # A finished case can belong to a lesson that was published before it.
            lessons = [replace(l, supports=l.supports + tuple(p for p in members.get(l.id, ()) if p.id not in
                                                              {s.id for s in l.supports})) for l in lessons]
            out = await llm.ask(model, "compare", [compare.SYSTEM[2], chat["summary"], summaries],
                            lambda: compare.compare(2, chat["summary"], summaries))
            agent.step(llm.model_line(out))
            with db.connect() as conn:
                llm.save_result(conn, "compare", case_id, out)
                for past in retrieved:
                    item = out["items"].get(past.id, {})
                    same = item.get("same_reason") if isinstance(item.get("same_reason"), bool) else None
                    why = str(item.get("why") or "Gemini gave no usable answer for this pair.")
                    row_id = store.add_comparison(conn, case_id, past.id, same, why,
                                                  f"review agent, {out['model_version']}")
                    comparisons[past.id] = policy.Comparison(row_id, past.id, same)
                    agent.step(f"{past.id}: Gemini same reason {same}: {why}")
                    agent.step(f"{past.id}: event order matches (code): {policy.same_order(events, past.events)}")

        if policy.decide(*_all_on(case(), lessons)).result == policy.ASK:
            ask = f"Safe follow-up question for a customer who says this is their new phone. {chat['summary']}"
            passages = await _playbook(agent, ask)
            if not passages:
                raise llm.GeminiError("no follow-up question found in the knowledge base")
            with db.connect() as conn:
                questions = [policy.Question(q, fooled_in(conn, events, q)) for q in passages]
            for q in questions:
                agent.step(f'question "{q.question}": passed in confirmed takeovers {list(q.fooled_in) or "never"}')
    except FAILURES as e:
        failure = str(e)
        agent.step(f"FAILED: {failure}")
        stop = e if isinstance(e, STOPS) else None
    except ODD as e:
        failure = f"an agent's evidence was not in the expected form ({type(e).__name__})"
        agent.step(f"FAILED: {failure}")

    def decide():
        with db.connect() as conn:
            off = store.disabled_ids(conn)
        decision, question = policy.add_question(policy.decide(case(failure), lessons), case(failure), questions, off)
        return decision, passages[question] if question else None

    decision, playbook = decide()
    if playbook:
        agent.step(f"suggested question: {playbook['question']} (passage {playbook['chunk_id']})")
    try:
        if agent.conversation_id:
            await agent.save_trace(decision.result, decision.reason)
    except FAILURES as e:
        failure = str(e)
        agent.step(f"FAILED to save the trace: {failure}")
        decision, playbook = decide()
    with db.connect() as conn:
        agent.record(conn, failure)
        row = store.add_decision(
            conn, case_id, decision, "review agent", conversation_id=agent.conversation_id,
            inputs=frozen.dump(case(failure), lessons, questions, passages),
            memory_ids=list(dict.fromkeys(memory_ids)), playbook=playbook)
    if stop:
        raise stop
    return row
