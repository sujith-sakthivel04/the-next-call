"""One summarizer prompt for every case, past or open. It never sees outcomes, resolution notes or labels."""
from . import gemini

PROMPT = """You summarize one bank support case for a case library.

You are given the account events (oldest first, with minutes before the chat) and the chat between a bank agent and a customer.

Write 2 to 4 short sentences in English:
- First, the reason the customer gave for having a new phone, in neutral words. If no reason was given, or no new phone was discussed, say so.
- Then the order in which the account events happened, as a plain sequence using the event names exactly as written in the input.

Leave out customer names, money amounts, and the language of the chat. Do not say whether the case is fraudulent or suspicious. Use only what is in the input."""


def render(d: dict) -> str:
    ev = sorted(d["events"], key=lambda e: -e["minutes_before_chat"])
    events = "\n".join(f'- {e["type"]}: {e["detail"]} ({e["minutes_before_chat"]} min before chat)' for e in ev)
    chat = "\n".join(f'{t["speaker"]}: {t["text"]}' for t in d["chat"])
    return f"ACCOUNT EVENTS\n{events}\n\nCHAT\n{chat}"


def summarize(d: dict) -> dict:
    return gemini.generate(PROMPT, render(d))
