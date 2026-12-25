"""Conversation agent: reads the raw chat with Gemini. A quote that is not in the chat is rejected."""
import json

from nextcall import gemini, summarize

from .. import db, llm, store
from .account import signals
from .base import FAILURES, STOPS, Run

AGENT = "nextcall_conversation"
PROMPT = """You read one bank support chat. Report only what the chat says.

Reply with JSON only:
{"reason": the reason the customer gave for having a new phone, one short sentence in English, or null if none was given,
 "check_asked": the question the bank asked to verify the customer, copied from the chat, or null,
 "passed_check": true if the customer answered that question yes and the bank accepted or did not object, false if the customer did not, null if the bank asked no question,
 "quote": the customer's own words giving the reason, copied exactly from one customer message in its original language, or null}"""


def checked(text: str, chat: list[dict]) -> dict:
    """Parse Gemini's answer. Raises GeminiError if unreadable or if the quote is not in the chat."""
    try:
        found = json.loads(text)
        found = {k: found[k] for k in ("reason", "check_asked", "passed_check", "quote")}
    except (ValueError, KeyError, TypeError):
        raise llm.GeminiError("Gemini's chat reading was not in the expected form") from None
    if found["passed_check"] not in (True, False, None):
        raise llm.GeminiError("Gemini's passed_check was not true, false or null")
    quote = found["quote"]
    if quote and not any(quote in m["text"] for m in chat if m["sender"] == "customer"):
        raise llm.GeminiError("quote rejected: it is not in the chat")
    return found


async def run(meko, packs, model, case_id: str) -> dict | None:
    agent = Run(AGENT, case_id, meko, packs)
    with db.connect() as conn:
        chat = store.chat(conn, case_id)
        events = store.events(conn, case_id)
    failure = finding = None
    try:
        await agent.open()
        agent.step(f"received the chat for {case_id}: {len(chat)} messages")
        raw = "\n".join(f"{m['sender']}: {m['text']}" for m in chat)
        read = model.run("chat", [PROMPT, raw], lambda: gemini.generate(PROMPT, raw, json_mode=True))
        agent.step(llm.model_line(read))
        with db.connect() as conn:
            llm.save_result(conn, "chat", case_id, read)
        finding = checked(read["text"], chat)
        types = {e["id"]: e for e in events}
        case = {"events": [{**s, "detail": types[s["id"]]["detail"]} for s in signals(events)],
                "chat": [{"speaker": m["sender"], "text": m["text"]} for m in chat]}
        summary = model.run("summary", [summarize.PROMPT, summarize.render(case)], lambda: summarize.summarize(case))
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
        await agent.save_trace("finding saved", "The quote was found word for word in a customer message."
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
