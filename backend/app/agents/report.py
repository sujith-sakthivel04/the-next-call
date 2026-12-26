"""The case report of an approved lesson: one page for a person, written by code from the bank's records and saved
to Meko as an artifact, so that any other agent or team with the datapack can open it. No model writes any of it."""
import base64
import hashlib

from nextcall.order import KEPT

from .. import db, service, store
from ..meko_client import MekoError
from .account import signals
from .base import FAILURES, STOPS, Run

AGENT = "nextcall_learning"
LANGUAGES = {"en": "English", "es": "Spanish", "fr": "French", "zh": "Chinese"}
EVENTS = {"sim_change": "SIM changed", "device_registered": "new phone signed in", "password_reset": "password reset",
          "payee_added": "new payee added", "limit_increase": "daily limit raised"}


def _line(text) -> str:
    """On one line, so that text written by a person or a model cannot add a heading or a list to the report."""
    return " ".join(str(text).split())


def write(conn, lesson_id: str) -> str:
    view, row = service.lesson_view(conn, lesson_id), store.lesson(conn, lesson_id)
    past = {p["id"]: p for p in store.past_cases(conn)}

    def case(case_id):
        p, read = past[case_id], service.reading(conn, case_id)
        order = ", then ".join(EVENTS[s["type"]] for s in signals(store.events(conn, case_id)) if s["type"] in KEPT)
        return [f"### {case_id}", "",
                f"- Outcome: {'confirmed takeover' if p['outcome'] == 'confirmed' else 'genuine customer'}, incident "
                f"{p['incident']}, {p['decided_on'] or 'date not recorded'}",
                f"- Chat language: {LANGUAGES.get(p['language'], p['language'])}",
                f"- Reason given, as the conversation agent read it: {_line(read['reason']) if read and read['reason'] else 'not recorded'}",
                f"- Account events: {order}",
                f"- Investigation note: {_line(p['note'])}",
                f"- Meko memory: {store.memory_of(conn, 'past_case', case_id) or 'not recorded'}", ""]

    lines = [f"# {lesson_id}: “{row['check_question']}” was not enough", "",
             "Synthetic data. The system only recommends: it never blocks, pays or contacts anyone.", "",
             view["statement"], "",
             f"Approved by {view['approval']['approved_by']} on {view['approval']['approved_at']:%Y-%m-%d %H:%M} UTC. "
             f"Separate incidents behind it: {view['incident_count']}, and at least {view['incidents_needed']} are "
             "needed.", "",
             "## Cases behind this lesson", ""]
    for p in view["supporting_cases"]:
        lines += case(p["case_id"])
    lines += ["## The closest genuine customer", ""]
    lines += case(row["closest_innocent_case_id"]) if row["closest_innocent_case_id"] else ["None was found.", ""]
    lines += ["## What to ask instead", "", f"“{row['next_question']}” is the next question in the bank's playbook. "
              "Before suggesting any question, the review agent checks that it was not already passed in a confirmed "
              "takeover with the same events.", "",
              "## Limits", "", "A lesson applies only to customers who passed this question, with the same kind of "
              "reason and the same order of events. It describes earlier cases and is not a prediction.", ""]
    return "\n".join(lines)


async def save(meko, packs, lesson_id: str) -> str | None:
    """Saves the report and reads it back. A failure is recorded and never undoes the approval: returns None."""
    agent, failure = Run(AGENT, lesson_id, meko, packs), None
    with db.connect() as conn:
        if not store.approval(conn, lesson_id):
            raise service.Refused(f"{lesson_id} is not approved, so it has no report.")
        text = write(conn, lesson_id)
    data, name = text.encode("utf-8"), f"{lesson_id.lower()}-case-report.md"
    digest = hashlib.sha256(data).hexdigest()
    try:
        await agent.open()
        made = await meko.call("artifact_put", {
            "filename": name, "content_base64": base64.b64encode(data).decode(), "content_type": "text/markdown",
            "conversation_id": agent.conversation_id, "datapack_id": packs["lessons"], "agent_id": AGENT})
        if made.get("content_hash") not in (None, digest):
            raise MekoError("Meko reported a different hash for the case report")
        got = await meko.call("artifact_get", {
            "content_hash": digest, "conversation_id": agent.conversation_id, "datapack_id": packs["lessons"],
            "agent_id": AGENT})
        if base64.b64decode(got.get("content_base64") or "") != data:
            raise MekoError("the case report came back from Meko different, or empty")
        agent.step(f"saved {name} to lessons as an artifact ({len(data)} bytes, {digest}) and read it back unchanged")
        await agent.save_trace(f"case report saved for {lesson_id}", "Written by code from the bank's records.")
    except FAILURES as e:
        failure = str(e)
        agent.step(f"FAILED: {failure}")
        if isinstance(e, STOPS):
            raise
    finally:
        with db.connect() as conn:
            agent.record(conn, failure)
            if not failure:
                conn.execute("INSERT INTO lesson_reports (lesson_id, filename, content, content_hash, run_id) VALUES "
                             "(%s, %s, %s, %s, %s)", (lesson_id, name, text, digest, agent.run_row))
    return None if failure else digest
