"""Review agent. It is given a case id and a notice that something was published, nothing else about lessons.
It finds lessons and the closest finished cases in Meko; policy.py makes the recommendation."""
import re

from nextcall import compare

from .. import db, frozen, llm, policy, store
from .base import FAILURES, STOPS, Run

AGENT = "nextcall_review"
CLOSEST = 3                    # as in the final test


async def _signals(agent: Run, case_id: str) -> tuple[dict, dict, list[str]]:
    """The account and chat findings the other agents saved for this case."""
    rows = await agent.list_memories("signals")
    found, used = {}, []
    for kind, prefix in (("account_signals", f"Account signals for {case_id}:"),
                         ("chat_finding", f"Chat finding for {case_id}:")):
        for row in rows:
            if row.get("data", "").startswith(prefix):
                meta = (await agent.read_memory("signals", row["id"])).get("metadata") or {}
                if meta.get("kind") == kind and meta.get("case_id") == case_id:
                    found[kind] = meta
                    used.append(row["id"])
                    break
        if kind not in found:
            raise llm.GeminiError(f"no {kind.replace('_', ' ')} for {case_id} in Meko")
    return found["account_signals"], found["chat_finding"], used


def _events(rows) -> tuple:
    return tuple(policy.Event(e["id"], e["type"], -float(e["minutes_before_chat"])) for e in rows)


def _past(meta: dict) -> policy.PastCase:
    with db.connect() as conn:
        off = meta["case_id"] in store.disabled_ids(conn)
    return policy.PastCase(meta["case_id"], meta["incident"], meta["outcome"] == "confirmed",
                           meta["passed_check"], _events(meta["events"]), not off)


def pick_question(results: list[dict]) -> dict | None:
    """The first 'Ask:' line of the best passage that has one."""
    for hit in results:
        match = re.search(r"Ask:\s*(.+)", hit.get("chunk_text", ""))
        if match:
            return {"question": match.group(1).strip(), "passage": hit["chunk_text"],
                    "chunk_id": str(hit.get("id")), "document_id": str(hit.get("document_id"))}
    return None


def failed(case_id: str, failure: str) -> dict:
    """A human_review decision when a review could not even start."""
    case = policy.OpenCase(case_id, None, (), failure=failure)
    with db.connect() as conn:
        return store.add_decision(conn, case_id, policy.decide(case, []), "review agent",
                                  inputs=frozen.dump(case, []))


async def run(meko, packs, model, case_id: str, notice: str = "something was published") -> dict:
    agent = Run(AGENT, case_id, meko, packs)
    passed_check, events, retrieved, comparisons, lessons = None, (), [], {}, []
    memory_ids, playbook, stop, failure = [], None, None, None

    def case(failure=None):
        return policy.OpenCase(case_id, passed_check, events, tuple(retrieved), comparisons, failure)

    try:
        await agent.open()
        agent.step(f"received case id {case_id} and the notice: {notice}")
        account, chat, used = await _signals(agent, case_id)
        memory_ids += used
        passed_check, events = chat["passed_check"], _events(account["events"])
        query = f"Open case. Summary: {chat['summary']}"

        for hit in await agent.search("lessons", query, 10):
            meta = hit.get("metadata") or {}
            if meta.get("kind") != "lesson":
                continue
            memory_ids.append(hit["id"])
            supports = tuple(_past(s) for s in meta["supports"])
            lessons.append(policy.Lesson(meta["lesson_id"], supports, meta["approval_id"]))
            agent.step(f"found {meta['lesson_id']} (memory {hit['id']}) with supporting cases "
                       f"{[p.id for p in supports]}")
        agent.step(f"{len(lessons)} approved lessons found")

        if passed_check and lessons:
            hits = await agent.search("finished", query, CLOSEST)
            if len(hits) < CLOSEST:
                raise llm.GeminiError(f"Meko returned {len(hits)} finished cases, not {CLOSEST}")
            summaries = {}
            for hit in hits:
                meta = hit["metadata"]
                memory_ids.append(hit["id"])
                retrieved.append(_past(meta))
                summaries[meta["case_id"]] = meta["summary"]
                agent.step(f"Meko returned {meta['case_id']} (score {hit.get('score', 0):.3f}, {meta['outcome']})")
            out = model.run("compare", [compare.SYSTEM[2], chat["summary"], summaries],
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

        if policy.decide(case(), lessons).result == policy.ASK:
            ask = f"Safe follow-up question for a customer who says this is their new phone. {chat['summary']}"
            agent.step(f"knowledgebase_search: {ask}")
            results = (await agent.meko.call("knowledgebase_search", {
                "query": ask, "conversation_id": agent.conversation_id, "datapack_id": packs["lessons"],
                "agent_id": AGENT, "limit": 3})).get("results", [])
            playbook = pick_question(results)
            if not playbook:
                raise llm.GeminiError("no follow-up question found in the knowledge base")
            agent.step(f"suggested question: {playbook['question']} (passage {playbook['chunk_id']})")
    except FAILURES as e:
        failure = str(e)
        agent.step(f"FAILED: {failure}")
        stop = e if isinstance(e, STOPS) else None

    decision = policy.decide(case(failure), lessons)
    try:
        if agent.conversation_id:
            await agent.save_trace(decision.result, decision.reason)
    except FAILURES as e:
        failure = str(e)
        agent.step(f"FAILED to save the trace: {failure}")
        decision, playbook = policy.decide(case(failure), lessons), None
    with db.connect() as conn:
        agent.record(conn, failure)
        row = store.add_decision(
            conn, case_id, decision, "review agent", conversation_id=agent.conversation_id,
            inputs={**frozen.dump(case(failure), lessons), "playbook": playbook},
            memory_ids=list(dict.fromkeys(memory_ids)),
            playbook=playbook if decision.result == policy.ASK else None)
    if stop:
        raise stop
    return row
