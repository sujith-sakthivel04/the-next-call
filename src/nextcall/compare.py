"""Comparison step. Gemini only says whether an open case matches each past case on reason and on event order.
It never sees outcomes or resolution notes. Plain Python (decide) makes the recommendation."""
import json, re, unicodedata
from . import gemini, order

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


# ---- Version 3: only the reason text is compared, and the copied words are checked in code. ----
# Versions 1 and 2 above are unchanged.

SYSTEM[3] = """You compare one open bank support case with earlier cases. Each case is a short text about why a customer has a new phone.

A cause is what the text states made the customer need or get the new phone. Having or using a new or different phone is not itself a cause.

For every past case listed, in the order given, return one object with these fields, in this order:
- case_id: the id as given
- open_reason: the exact words, copied from the open case text, that state the cause of the new phone; null if the open case text states no cause
- past_reason: the exact words, copied from that past case's text, that state its cause; null if it states no cause
- same_reason: true only if both state a cause and the two are the same kind of cause. Similar meaning counts; the words do not need to match.
- why: one short sentence

Judge only what is written. Never add, assume or infer a cause that is not stated. If either case gives no cause, same_reason is false.

Reply with JSON only: a list of these objects."""

FIELDS_V3 = ("case_id", "open_reason", "past_reason", "same_reason", "why")


def reason_only(summary: str, events: list[dict]) -> str:
    """Drops every sentence that contains one of this case's own event type names."""
    names = {e["type"].lower() for e in events}
    sentences = re.split(r"(?<=[.!?])\s+", summary.strip())
    return " ".join(x for x in sentences if x and not any(n in x.lower() for n in names))


def _failed(why: str) -> dict:
    return {"same_reason": None, "failed": why}


QUOTES = str.maketrans({"\u2018": "'", "\u2019": "'", "\u201c": '"', "\u201d": '"'})


def plain(text: str) -> str:
    """Capital letters, repeated spaces and curly quotes do not count."""
    return " ".join(text.translate(QUOTES).casefold().split())


def _edge(c: str) -> bool:
    return c.isspace() or unicodedata.category(c).startswith("P")


def copied_from(words: str, text: str) -> bool:
    """All the copied words are in the text, whole and in the same order. Punctuation at either end is ignored."""
    w = plain(words)
    while w and _edge(w[0]):
        w = w[1:]
    while w and _edge(w[-1]):
        w = w[:-1]
    return bool(w) and re.search(rf"(?<![a-z0-9]){re.escape(w)}(?![a-z0-9])", plain(text)) is not None


def _bare(case_id):
    """"[p08]" means p08."""
    if isinstance(case_id, str) and case_id.startswith("[") and case_id.endswith("]"):
        return case_id[1:-1]
    return case_id


def check_v3(answer: str, open_text: str, past: dict[str, str]) -> dict[str, dict]:
    """One entry per past case. same_reason is None (with `failed`) if the answer cannot be trusted."""
    try:
        rows = json.loads(answer)
        if isinstance(rows, dict):      # a wrapped list, accepted as compare() above does
            rows = next((v for v in rows.values() if isinstance(v, list)), [])
        rows = rows if isinstance(rows, list) else []
    except ValueError:
        rows = []
    out = {}
    for case_id, past_text in past.items():
        found = [r for r in rows if isinstance(r, dict) and _bare(r.get("case_id")) == case_id]
        if len(found) != 1 or any(f not in found[0] for f in FIELDS_V3):
            out[case_id] = _failed("no single complete answer")
            continue
        row = {f: found[0][f] for f in FIELDS_V3[1:]}
        bad = [name for name, text in (("open_reason", open_text), ("past_reason", past_text))
               if row[name] is not None and not (isinstance(row[name], str) and copied_from(row[name], text))]
        if bad:
            out[case_id] = {**row, **_failed(f"{' and '.join(bad)}: the copied words are not in the text")}
        elif not isinstance(row["same_reason"], bool):
            out[case_id] = {**row, **_failed("same_reason is not true or false")}
        else:
            no_cause = row["open_reason"] is None or row["past_reason"] is None
            out[case_id] = {**row, "same_reason": False if no_cause else row["same_reason"], "failed": None}
    return out


def compare_v3(open_text: str, past: dict[str, str]) -> dict:
    """open_text and past values must already be reason_only(). An empty text is a failed comparison."""
    empty = _failed("no reason text was left")
    sendable = {k: v for k, v in past.items() if v} if open_text else {}
    out = gemini.generate(SYSTEM[3], user_text(open_text, sendable), json_mode=True) if sendable else {"text": ""}
    checked = check_v3(out["text"], open_text, sendable)
    out["items"] = {k: checked.get(k, dict(empty)) for k in past}
    return out


def decide_v3(items: dict, outcomes: dict[str, str]) -> tuple[str, list[str]]:
    """A confirmed case matching reason and order asks. Otherwise a failed comparison gives human_review only if
    it could have changed that: a confirmed past case with a matching event order."""
    if not items:
        return "human_review", []
    flag, causes = decide(items, outcomes)
    if flag:
        return "ask_another_question", causes
    could_change = any(x["same_reason"] is None and x["same_event_order"] and outcomes.get(k) == "confirmed_takeover"
                       for k, x in items.items())
    return ("human_review" if could_change else "monitor"), []


def failed(items: dict) -> list[str]:
    """Every failed comparison, whether or not it changed the result."""
    return [k for k, x in items.items() if x["same_reason"] is None]


def judge_v3(events: list[dict], summary: str, past: dict[str, dict]) -> dict:
    """The whole of version 3 for one open case. The run script and the app both call this.
    `past` is {case id: {"summary", "events", "outcome"}}."""
    open_text = reason_only(summary, events)
    texts = {k: reason_only(p["summary"], p["events"]) for k, p in past.items()}
    res = compare_v3(open_text, texts)
    items = {k: {**res["items"][k], "same_event_order": order.order_matches(events, p["events"])}
             for k, p in past.items()}
    result, causes = decide_v3(items, {k: p["outcome"] for k, p in past.items()})
    return {"version": 3, "provided": list(past), "open_text": open_text, "past_texts": texts, "items": items,
            "result": result, "causes": causes, "failed": failed(items), "raw": res["text"],
            "model_version": res.get("model_version")}


# ---- Version 4: version 2 unchanged, plus one question about the open case, asked only when v2 would flag. ----

REASON_PROMPT_V4 = """You read a short text about a bank customer and a new phone.

Copy the exact words from the text that state why the customer needed or got the new phone. Having, using or buying a new phone is not itself a reason. If the text states no reason, return null. Judge only what is written; never add a reason that is not stated.

Reply with JSON only: {"reason": "<words copied exactly from the text>"} or {"reason": null}"""


def check_reason_v4(answer: str, open_text: str) -> tuple[str, str | None]:
    """(result, copied words). An answer that cannot be checked gives human_review."""
    try:
        data = json.loads(answer)
    except ValueError:
        return "human_review", None
    if not isinstance(data, dict) or "reason" not in data:
        return "human_review", None
    words = data["reason"]
    if words is None:
        return "monitor", None
    if isinstance(words, str) and copied_from(words, open_text):
        return "ask_another_question", words
    return "human_review", None


def compare_v2_case(events: list[dict], summary: str, past: dict[str, dict]) -> dict:
    """Version 2 as it is: same prompt, order checked in code. `past` is {id: {"summary", "events", "outcome"}}."""
    res = compare(2, summary, {k: p["summary"] for k, p in past.items()})
    items = {k: {"same_reason": res["items"].get(k, {}).get("same_reason"), "why": res["items"].get(k, {}).get("why", ""),
                 "same_event_order": order.order_matches(events, p["events"])} for k, p in past.items()}
    return {"items": items, "raw": res["text"], "model_version": res.get("model_version")}


def judge_v4(events: list[dict], summary: str, past: dict[str, dict], v2: dict | None = None) -> dict:
    """The whole of version 4 for one open case. `v2` may be a saved compare_v2_case() answer."""
    v2 = v2 or compare_v2_case(events, summary, past)
    flag, causes = decide(v2["items"], {k: p["outcome"] for k, p in past.items()})
    open_text = reason_only(summary, events)
    result, words, raw, model_version = "monitor", None, None, None
    if flag and open_text:
        out = gemini.generate(REASON_PROMPT_V4, "TEXT\n" + open_text, json_mode=True)
        raw, model_version = out["text"], out.get("model_version")
        result, words = check_reason_v4(raw, open_text)
    return {"version": 4, "v2": v2, "v2_flag": flag, "causes": causes, "open_text": open_text,
            "asked": raw is not None, "reason_words": words, "reason_raw": raw,
            "model_version": model_version, "failed": failed(v2["items"]), "result": result}
