"""Loads the finished cases into memory, in the text format of the final test (scripts/12_final.py)."""
import json

from .. import db, library, store
from .base import Run

AGENT = "nextcall_loader"


def past_text(case_id: str, summary: str, outcome: str, note: str) -> str:
    oc = "confirmed account takeover" if outcome == "confirmed" else "cleared, not a takeover"
    return f"Past case {case_id}. Summary: {summary} Outcome: {oc}. Resolution: {note}"


async def add_finished(agent: Run, past: dict, summary: str, events: list[dict], passed_check, reason,
                       follow_ups: list[dict] = (), lessons: list[str] = ()) -> str:
    """lessons: published lessons that this case is one more example of."""
    return await agent.add_memory(
        "finished", "past_case", past["id"], past_text(past["id"], summary, past["outcome"], past["note"]),
        json.dumps({"kind": "past_case", "case_id": past["id"], "incident": past["incident"],
                    "outcome": past["outcome"], "events": events, "passed_check": passed_check, "reason": reason,
                    "check_question": past["check_question"], "follow_ups": list(follow_ups),
                    "lessons": list(lessons), "summary": summary}, ensure_ascii=False))


async def load_library(meko, packs) -> None:
    """The 80 library cases, with their saved summaries: no Gemini calls."""
    summaries = library.summaries()
    with db.connect() as conn:
        past = {p["id"]: p for p in store.past_cases(conn)}
    agent = Run(AGENT, None, meko, packs)
    await agent.open()
    agent.step = agent.steps.append          # 80 lines would drown the story
    failure = None
    try:
        for case in library.cases():
            events = [{"id": e["event_id"], "type": e["type"], "minutes_before_chat": e["minutes_before_chat"]}
                      for e in case["events"]]
            await add_finished(agent, past[case["case_id"]], summaries[case["case_id"]], events, None, None)
        await agent.save_trace(f"{len(summaries)} synthetic library cases loaded", "The library of the final test.")
    except Exception as e:
        failure = str(e)
        raise
    finally:
        with db.connect() as conn:
            agent.record(conn, failure)
    print(f"    [{AGENT}] {len(agent.memories)} synthetic library cases saved to finished")
