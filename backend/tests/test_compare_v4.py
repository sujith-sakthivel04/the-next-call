"""Version 4, with stand-in answers. No Gemini or Meko."""
import json
import re

import pytest

from nextcall import compare, gemini, meko, order

ROOT = meko.ROOT
EVENTS = [{"type": t, "minutes_before_chat": m} for t, m in
          (("device_registered", 30), ("password_reset", 20), ("payee_added", 10))]
OPEN = "The customer stated their phone fell in the bath."
SUMMARY = OPEN + " The events were device_registered, password_reset, payee_added."
PAST = {"p1": {"summary": "s1", "events": EVENTS, "outcome": "confirmed_takeover"},
        "p2": {"summary": "s2", "events": EVENTS, "outcome": "cleared"}}


def stand_in(monkeypatch, reason_answer, same=("p1",)):
    sent = []

    def fake(system, text, json_mode=False):
        sent.append(system)
        if system == compare.REASON_PROMPT_V4:
            assert text == "TEXT\n" + OPEN
            return {"text": reason_answer}
        return {"text": json.dumps([{"case_id": k, "same_reason": k in same, "why": "x"} for k in PAST])}

    monkeypatch.setattr(gemini, "generate", fake)
    return sent


@pytest.mark.parametrize("answer, result", [
    ('{"reason": "fell in the bath"}', "ask_another_question"),
    ('{"reason": "Fell in the bath."}', "ask_another_question"),
    ('{"reason": null}', "monitor"),
    ('{"reason": "fell in a lake"}', "human_review"),
    ('{"reason": ""}', "human_review"),
    ('{"reason": 3}', "human_review"),
    ('{"why": "x"}', "human_review"),
    ('[null]', "human_review"),
    ("not json", "human_review"),
])
def test_the_one_extra_question_decides(monkeypatch, answer, result):
    sent = stand_in(monkeypatch, answer)
    out = compare.judge_v4(EVENTS, SUMMARY, PAST)
    assert out["result"] == result and out["v2_flag"] and len(sent) == 2 and sent[0] == compare.SYSTEM[2]


def test_the_question_is_not_asked_unless_v2_flags(monkeypatch):
    sent = stand_in(monkeypatch, "unused", same=("p2",))        # only the cleared case matches
    out = compare.judge_v4(EVENTS, SUMMARY, PAST)
    assert out["result"] == "monitor" and not out["asked"] and len(sent) == 1


def test_no_reason_text_left_is_monitor_without_asking(monkeypatch):
    sent = stand_in(monkeypatch, "unused")
    out = compare.judge_v4(EVENTS, "The events were device_registered.", PAST)
    assert out["result"] == "monitor" and out["v2_flag"] and len(sent) == 1


def test_a_saved_v2_answer_is_not_asked_again(monkeypatch):
    stand_in(monkeypatch, '{"reason": null}')
    saved = compare.compare_v2_case(EVENTS, SUMMARY, PAST)
    sent = stand_in(monkeypatch, '{"reason": "fell in the bath"}')
    out = compare.judge_v4(EVENTS, SUMMARY, PAST, v2=saved)
    assert out["result"] == "ask_another_question" and sent == [compare.REASON_PROMPT_V4]


def load(path):
    return json.loads((ROOT / path).read_text(encoding="utf-8"))


def test_the_new_cases_are_as_the_protocol_says():
    """Reads cases and pairs only, never the labels."""
    pairs = load("data/dev_v4/pairs.json")
    cases = [load(f"data/dev_v4/cases/{k}.json") for k in pairs]
    assert sorted(c["language_hint"] for c in cases) == sorted(["en", "es", "fr", "zh"] * 10)
    assert all(set(c) == {"case_id", "language_hint", "events", "chat"} for c in cases)
    matching = 0
    for case in cases:
        past = [load(f"data/phase0/past/{p}.json") for p in pairs[case["case_id"]]]
        assert [p["outcome"] for p in past] == ["confirmed_takeover", "confirmed_takeover", "cleared"]
        answers = {order.order_matches(case["events"], p["events"]) for p in past}
        assert len(answers) == 1                    # all three the same way
        matching += answers.pop()
    assert matching == 36


def test_the_comparison_code_and_runner_never_name_the_labels():
    for path in [*(ROOT / "src/nextcall").glob("*.py"), ROOT / "scripts/16_v4_run.py"]:
        text = path.read_text(encoding="utf-8")
        assert not re.search(r"dev_v4_labels|_labels\.json|\beval/", text), path.name
