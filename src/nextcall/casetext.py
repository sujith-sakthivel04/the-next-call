"""Turns a case file into plain text. The same text is stored in memory (past cases) and used as the
search query (open cases), so keyword search and Meko see identical wording. No labels here."""
LANG = {"en": "English", "ta": "Tamil", "hi": "Hindi", "es": "Spanish", "fr": "French", "zh": "Chinese"}


def body(d: dict) -> str:
    ev = sorted(d["events"], key=lambda e: -e["minutes_before_chat"])
    events = "; ".join(f'{e["type"]}: {e["detail"]} ({e["minutes_before_chat"]} min before chat)' for e in ev)
    chat = " | ".join(f'{t["speaker"]}: {t["text"]}' for t in d["chat"])
    return f"Language: {LANG.get(d['language_hint'], d['language_hint'])}. Account events, oldest first: {events}. Chat: {chat}"


def open_case(d: dict) -> str:
    return "Open case. " + body(d)


def past_case(d: dict) -> str:
    outcome = "confirmed account takeover" if d["outcome"] == "confirmed_takeover" else "cleared, not a takeover"
    return f"Past case {d['case_id']}. Outcome: {outcome}. Resolution: {d['resolution_note']} " + body(d)
