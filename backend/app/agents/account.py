"""Account agent: plain code. Turns the bank's records of a case (account events, checks asked) into signals."""
import json

from nextcall.order import KEPT

from .. import db, store
from .base import FAILURES, STOPS, Run, signals

AGENT = "nextcall_account"


async def run(meko, packs, case_id: str) -> list[dict]:
    agent = Run(AGENT, case_id, meko, packs)
    with db.connect() as conn:
        found = signals(store.events(conn, case_id))
        question = store.case(conn, case_id)["check_question"]
        later = [{"question": f["question"], "passed": f["passed"]} for f in store.follow_ups(conn, case_id)]
    failure = None
    try:
        await agent.open()
        agent.step(f"received {len(found)} account events for {case_id}")
        listed = ", ".join(f"{s['type']} ({s['id']})" for s in found)
        await agent.add_memory("signals", "account_signals", case_id,
                               f"Account signals for {case_id}: {listed}, oldest first."
                               + (f" Follow-up questions answered: {len(later)}." if later else ""),
                               json.dumps({"kind": "account_signals", "case_id": case_id, "events": found,
                                           "check_question": question, "follow_ups": later}, ensure_ascii=False))
        others = [s["id"] for s in found if s["type"] not in KEPT]
        await agent.save_trace(f"{len(found)} signals saved", f"Copied from the account events; {len(others)} "
                               "are outside the types used for event order.")
    except FAILURES as e:
        failure = str(e)
        agent.step(f"FAILED: {failure}")
        if isinstance(e, STOPS):
            raise
    finally:
        with db.connect() as conn:
            agent.record(conn, failure)
    return found
