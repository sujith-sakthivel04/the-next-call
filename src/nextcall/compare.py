"""Comparison step. Gemini only says whether an open case matches each past case on reason and on event order.
It never sees outcomes or resolution notes. Plain Python (decide) makes the recommendation."""
import json
from . import gemini

SYSTEM = {
1: """You compare one open bank support case with earlier cases. Each case is summarized as: the reason the customer gave for having a new phone, and the order of account events.

For every past case listed, compare it with the open case and decide two things:
- same_reason: true if the customer gave the same kind of explanation for the new phone. Similar meaning counts; the words do not need to match. Otherwise false.
- same_event_order: true if the main account events occur in the same sequence in both cases. Extra events in either case are allowed. Otherwise false.

Judge only from the summaries. Reply with JSON only: a list with one object per past case, in the same order as given:
{"case_id": "<id as given>", "same_reason": true or false, "same_event_order": true or false, "why": one short sentence}""",
2: """You compare one open bank support case with earlier cases. Each case is summarized as: the reason the customer gave for having a new phone, and the order of account events.

For every past case listed, compare it with the open case and decide one thing:
- same_reason: true if the customer gave the same kind of explanation for the new phone. Similar meaning counts; the words do not need to match. Otherwise false.

Do not judge the order of events. Judge only from the summaries. Reply with JSON only: a list with one object per past case, in the same order as given:
{"case_id": "<id as given>", "same_reason": true or false, "why": one short sentence}""",
}

ORDER_RULE = {1: "Gemini judged same_event_order.",
              2: "Code checks order from raw events (src/nextcall/order.py): keep sim_change, device_registered, password_reset, limit_increase, payee_added, oldest first; the order matches if ALL of the past case's kept events appear in the open case in that sequence; extra events allowed; a past case with fewer than 3 kept events never matches."}


def user_text(open_summary: str, past: dict[str, str]) -> str:
    return "OPEN CASE\n" + open_summary + "\n\nPAST CASES\n" + "\n".join(f"[{k}] {v}" for k, v in past.items())


def compare(version: int, open_summary: str, past: dict[str, str]) -> dict:
    out = gemini.generate(SYSTEM[version], user_text(open_summary, past), json_mode=True)
    try:
        j = json.loads(out["text"])
        if isinstance(j, dict): j = next((v for v in j.values() if isinstance(v, list)), [])
        items = {str(x.get("case_id")): x for x in j if isinstance(x, dict)}
    except Exception:
        items = {}
    out["items"] = items
    return out


def decide(items: dict, outcomes: dict[str, str]):
    """Flag only if at least one CONFIRMED past case matches on both reason and event order. Returns (flag, causing case ids)."""
    causes = [k for k, x in items.items() if outcomes.get(k) == "confirmed_takeover" and x.get("same_reason") is True and x.get("same_event_order") is True]
    return bool(causes), causes
