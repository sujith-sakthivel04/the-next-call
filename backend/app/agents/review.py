"""Review agent. It is given a case id and a notice that something was published, nothing else about lessons.
It reads the open case's signals and finds lessons in Meko; policy.py makes the recommendation."""
import re

from nextcall import compare
from nextcall.order import order_matches

from .. import db, frozen, llm, policy, store
from .base import FAILURES, STOPS, Run

AGENT = "nextcall_review"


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


def pick_question(results: list[dict]) -> dict | None:
    """The first 'Ask:' line of the best passage that has one."""
    for hit in results:
        match = re.search(r"Ask:\s*(.+)", hit.get("chunk_text", ""))
        if match:
            return {"question": match.group(1).strip(), "passage": hit["chunk_text"],
                    "chunk_id": str(hit.get("id")), "document_id": str(hit.get("document_id"))}
    return None


async def run(meko, packs, model, case_id: str, notice: str = "something was published") -> dict:
    agent = Run(AGENT, case_id, meko, packs)
    case = policy.OpenCase(case_id, None, ())
    lessons, memory_ids, comparisons, playbook, stop, failure = [], [], {}, None, None, None
    try:
        await agent.open()
        agent.step(f"received case id {case_id} and the notice: {notice}")
        account, chat, used = await _signals(agent, case_id)
        memory_ids += used
        events = _events(account["events"])
        case = policy.OpenCase(case_id, chat["passed_check"], events)

        query = f"Approved lesson about a verification check that was passed by a takeover. {chat['summary']}"
        agent.step(f"memory_search in nextcall-confirmed: {query}")
        hits = (await agent.meko.call("memory_search", {
            "query": query, "conversation_id": agent.conversation_id, "datapack_id": packs["confirmed"],
            "agent_id": AGENT, "limit": 10})).get("results", [])
        found = [h for h in hits if (h.get("metadata") or {}).get("kind") == "lesson"]
        agent.step(f"{len(hits)} memories returned, {len(found)} of them lessons")

        summaries = {}
        for hit in found:
            meta = hit["metadata"]
            memory_ids.append(hit["id"])
            supports = []
            for support in meta["supports"]:
                past = (await agent.read_memory("confirmed", support["memory_id"]))["metadata"]
                memory_ids.append(support["memory_id"])
                with db.connect() as conn:
                    off = past["case_id"] in store.disabled_ids(conn)
                supports.append(policy.PastCase(past["case_id"], past["incident"], past["outcome"] == "confirmed",
                                                past["passed_check"], _events(past["events"]), not off))
                if not off and order_matches(policy._ordered(events), policy._ordered(supports[-1].events)):
                    summaries[past["case_id"]] = past["summary"]
            lessons.append(policy.Lesson(meta["lesson_id"], tuple(supports), meta["approval_id"]))
            agent.step(f"found {meta['lesson_id']} (memory {hit['id']}) with supporting cases "
                       f"{[p.id for p in supports]}")

        if case.passed_check and summaries:
            out = model.run("compare", [compare.SYSTEM[2], chat["summary"], summaries],
                            lambda: compare.compare(2, chat["summary"], summaries))
            agent.step(llm.model_line(out))
            with db.connect() as conn:
                llm.save_result(conn, "compare", case_id, out)
                for past_id in summaries:
                    item = out["items"].get(past_id, {})
                    same = item.get("same_reason") if isinstance(item.get("same_reason"), bool) else None
                    why = str(item.get("why") or "Gemini gave no usable answer for this pair.")
                    row_id = store.add_comparison(conn, case_id, past_id, same, why,
                                                  f"review agent, {out['model_version']}")
                    comparisons[past_id] = policy.Comparison(row_id, past_id, same)
                    agent.step(f"compared with {past_id}: same reason {same}: {why}")
            case = policy.OpenCase(case_id, case.passed_check, events, comparisons)

        if policy.decide(case, lessons).result == policy.ASK:
            query = f"Safe follow-up question for a customer who says this is their new phone. {chat['summary']}"
            agent.step(f"knowledgebase_search: {query}")
            results = (await agent.meko.call("knowledgebase_search", {
                "query": query, "conversation_id": agent.conversation_id, "datapack_id": packs["confirmed"],
                "agent_id": AGENT, "limit": 3})).get("results", [])
            playbook = pick_question(results)
            if not playbook:
                raise llm.GeminiError("no follow-up question found in the knowledge base")
            agent.step(f"suggested question: {playbook['question']} (passage {playbook['chunk_id']})")
    except FAILURES as e:
        failure = str(e)
        agent.step(f"FAILED: {failure}")
        stop = e if isinstance(e, STOPS) else None
        case = policy.OpenCase(case_id, case.passed_check, case.events, comparisons, failure)

    decision = policy.decide(case, lessons)
    try:
        if agent.conversation_id:
            await agent.save_trace(decision.result, decision.reason)
    except FAILURES as e:
        failure = str(e)
        agent.step(f"FAILED to save the trace: {failure}")
        case = policy.OpenCase(case_id, case.passed_check, case.events, comparisons, failure)
        decision, playbook = policy.decide(case, lessons), None
    with db.connect() as conn:
        agent.record(conn, failure)
        row = store.add_decision(
            conn, case_id, decision, "review agent", conversation_id=agent.conversation_id,
            inputs={**frozen.dump(case, lessons), "playbook": playbook},
            memory_ids=list(dict.fromkeys(memory_ids)),
            playbook=playbook if decision.result == policy.ASK else None)
    if stop:
        raise stop
    return row
