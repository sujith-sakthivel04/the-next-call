"""Conversation agent: reads the raw chat with Gemini. Gemini points at messages by number; code copies them."""
import json

from nextcall import gemini, summarize

from .. import db, guard, llm, store
from .account import signals
from .base import FAILURES, STOPS, Run

AGENT = "nextcall_conversation"
PROMPT = """You read one bank support chat. Its messages are numbered. Report only what the chat says. Never copy or retype a message: give its number.

Reply with JSON only:
{"reason": the reason the customer gave for having a new phone, one short sentence in English, or null if none was given,
 "check_message": the number of the bank message that asks the customer to verify the new phone, or null,
 "passed_check": true if the customer answered that question yes and the bank accepted or did not object, false if the customer did not, null if the bank asked no question,
 "reason_message": the number of the customer message that gives the reason, or null}"""


def numbered(chat: list[dict]) -> str:
    return "\n".join(f"{n}. {m['sender']}: {guard.plain(m['text'])}" for n, m in enumerate(chat, 1))


def _message(chat: list[dict], number, sender: str) -> str | None:
    """The message with that number, copied exactly. Anything else is a failed reading."""
    if number is None:
        return None
    if isinstance(number, str) and number.isascii() and number.isdigit():
        number = int(number)               # Gemini sometimes writes the number as text: "1"
    if type(number) is not int or not 1 <= number <= len(chat) or chat[number - 1]["sender"] != sender:
        raise llm.GeminiError(f"invalid message number: {number!r} is not a {sender} message in this chat")
    return chat[number - 1]["text"]


def checked(text: str, chat: list[dict]) -> dict:
    try:
        found = json.loads(text)
        found = {k: found[k] for k in ("reason", "check_message", "passed_check", "reason_message")}
    except (ValueError, KeyError, TypeError):
        raise llm.GeminiError("Gemini's chat reading was not in the expected form") from None
    if not isinstance(found["passed_check"], bool | None):          # 1 is not true
        raise llm.GeminiError("Gemini's passed_check was not true, false or null")
    if not isinstance(found["reason"], str | None):
        raise llm.GeminiError("Gemini's reason was not text or null")
    return {**found, "quote": _message(chat, found["reason_message"], "customer"),
            "check_asked": _message(chat, found["check_message"], "bank")}


async def _set_aside(agent: Run, case_id: str, trick: str) -> dict:
    """No model reads this chat. The finding says so, and the review then gives it to a person."""
    finding = {"reason": None, "check_message": None, "passed_check": None, "reason_message": None, "quote": None,
               "check_asked": None, "summary": "Not summarized: a person must read this chat.", "steering": trick}
    agent.step(f"NOT READ by a model: a customer message tries to steer the system: {trick[:200]}")
    await agent.add_memory("signals", "chat_finding", case_id, f"Chat finding for {case_id}: {finding['summary']}",
                           json.dumps({"kind": "chat_finding", "case_id": case_id, **finding}, ensure_ascii=False))
    await agent.save_trace("left for a person", "Found by code, before any model saw the chat.")
    return finding


async def run(meko, packs, model, case_id: str, saved_summary: str | None = None) -> dict | None:
    """saved_summary: a library case already has one, so only the chat is read."""
    agent = Run(AGENT, case_id, meko, packs)
    with db.connect() as conn:
        chat = store.chat(conn, case_id)
        events = store.events(conn, case_id)
    failure = finding = None
    try:
        await agent.open()
        agent.step(f"received the chat for {case_id}: {len(chat)} messages")
        if trick := guard.steering(chat):
            return await _set_aside(agent, case_id, trick)
        raw = numbered(chat)
        read = await llm.ask(model, "chat", [PROMPT, raw], lambda: gemini.generate(PROMPT, raw, json_mode=True))
        agent.step(llm.model_line(read))
        with db.connect() as conn:
            llm.save_result(conn, "chat", case_id, read)
        finding = checked(read["text"], chat)
        if saved_summary:
            finding["summary"] = saved_summary
        else:
            types = {e["id"]: e for e in events}
            case = {"events": [{**s, "detail": types[s["id"]]["detail"]} for s in signals(events)],
                    "chat": [{"speaker": m["sender"], "text": guard.plain(m["text"])} for m in chat]}
            summary = await llm.ask(model, "summary", [summarize.PROMPT, summarize.render(case)],
                                lambda: summarize.summarize(case))
            agent.step(llm.model_line(summary))
            with db.connect() as conn:
                llm.save_result(conn, "summary", case_id, summary)
            if not summary["text"]:
                raise llm.GeminiError("Gemini returned an empty summary")
            finding["summary"] = summary["text"]
        agent.step(f"reason: {finding['reason']} | passed check: {finding['passed_check']} | quote: {finding['quote']}")
        agent.step(f"summary: {finding['summary']}")
        await agent.add_memory("signals", "chat_finding", case_id, f"Chat finding for {case_id}: {finding['summary']}",
                               json.dumps({"kind": "chat_finding", "case_id": case_id, **finding}, ensure_ascii=False))
        with db.connect() as conn:
            conn.execute("UPDATE cases SET passed_check = %s WHERE id = %s AND NOT is_sample",
                         (finding["passed_check"], case_id))
        await agent.save_trace("finding saved", "The quote is the numbered customer message, copied by code."
                               if finding["quote"] else "The chat gave no quotable reason.")
    except FAILURES as e:
        failure, finding = str(e), None
        agent.step(f"FAILED: {failure}")
        if isinstance(e, STOPS):
            raise
        if agent.conversation_id:
            try:
                await agent.save_trace("no finding saved", failure)
            except FAILURES:
                pass
    finally:
        with db.connect() as conn:
            agent.record(conn, failure)
    return finding
