"""Version 3 comparison, with hand-written answers. No Gemini or Meko."""
import json
import re

import pytest

from nextcall import compare, gemini, meko, order

ROOT = meko.ROOT
OPEN = "The customer stated their phone was dropped."
PAST = {"p1": "The customer said the phone fell into a lake.", "p2": "The customer bought a phone."}
OUTCOMES = {"p1": "confirmed_takeover", "p2": "cleared"}


def row(case_id="p1", open_reason="phone was dropped", past_reason="fell into a lake", same=True, why="x"):
    return {"case_id": case_id, "open_reason": open_reason, "past_reason": past_reason,
            "same_reason": same, "why": why}


def checked(*rows, past=PAST):
    return compare.check_v3(json.dumps(list(rows)), OPEN, past)


def test_event_sentences_are_removed_and_the_reason_stays():
    events = [{"type": "device_registered"}, {"type": "payee_added"}]
    summary = OPEN + " The account events happened in this order: device_registered, then payee_added."
    assert compare.reason_only(summary, events) == OPEN
    assert compare.reason_only("Order: PAYEE_ADDED.", events) == ""


def test_a_good_answer_is_accepted():
    out = checked(row(), row("p2", past_reason=None, same=False), )
    assert out["p1"]["same_reason"] is True and out["p1"]["failed"] is None
    assert out["p2"]["same_reason"] is False


@pytest.mark.parametrize("field", ["open_reason", "past_reason"])
def test_a_null_reason_forces_false(field):
    out = checked(row(**{field: None}), past={"p1": PAST["p1"]})
    assert out["p1"]["same_reason"] is False and out["p1"]["failed"] is None


@pytest.mark.parametrize("bad", [
    row(open_reason="phone screen broke"),          # not in the open text
    row(past_reason="phone was dropped"),           # copied from the wrong text
    row(open_reason=""),
    row(same="true"),
    {"case_id": "p1", "same_reason": True},         # incomplete
    row("p9"),                                      # no answer for p1
])
def test_an_answer_that_cannot_be_checked_fails(bad):
    out = checked(bad, past={"p1": PAST["p1"]})
    assert out["p1"]["same_reason"] is None and out["p1"]["failed"]


def test_broken_json_and_duplicates_fail():
    assert compare.check_v3("not json", OPEN, {"p1": PAST["p1"]})["p1"]["same_reason"] is None
    assert checked(row(), row(), past={"p1": PAST["p1"]})["p1"]["same_reason"] is None
    assert compare.check_v3(json.dumps({"results": [row()]}), OPEN, {"p1": PAST["p1"]})["p1"]["same_reason"] is True


def test_empty_text_is_a_failed_comparison_and_is_not_sent(monkeypatch):
    sent = []
    monkeypatch.setattr(gemini, "generate", lambda system, text, json_mode: sent.append(text) or {"text": "[]"})
    assert compare.compare_v3("", PAST)["items"]["p1"]["same_reason"] is None and not sent
    out = compare.compare_v3(OPEN, {"p1": "", "p2": PAST["p2"]})
    assert "[p1]" not in sent[0] and out["items"]["p1"]["same_reason"] is None


def item(same, ordered=True):
    return {"same_reason": same, "same_event_order": ordered}


def test_decision():
    decide = compare.decide_v3
    assert decide({"p1": item(True)}, OUTCOMES) == ("ask_another_question", ["p1"])
    assert decide({"p1": item(True, False), "p2": item(True)}, OUTCOMES) == ("monitor", [])
    assert decide({"p1": item(True), "p2": item(None)}, OUTCOMES) == ("human_review", [])
    assert decide({}, OUTCOMES) == ("human_review", [])


def test_the_new_cases_are_as_the_protocol_says():
    """Reads cases and pairs only, never the labels."""
    cases = [json.loads(p.read_text(encoding="utf-8")) for p in (ROOT / "data/dev_v3/cases").glob("*.json")]
    pairs = json.loads((ROOT / "data/dev_v3/pairs.json").read_text(encoding="utf-8"))
    assert sorted(c["language_hint"] for c in cases) == sorted(["en", "es", "fr", "zh"] * 5)
    for case in cases:
        past = [json.loads((ROOT / f"data/phase0/past/{p}.json").read_text(encoding="utf-8")) for p in pairs[case["case_id"]]]
        assert [p["outcome"] for p in past] == ["confirmed_takeover", "confirmed_takeover", "cleared"]
        assert all(order.order_matches(case["events"], p["events"]) for p in past)


def test_the_comparison_code_and_runner_never_name_the_labels():
    for path in [*(ROOT / "src/nextcall").glob("*.py"), ROOT / "scripts/14_v3_run.py"]:
        text = path.read_text(encoding="utf-8")
        assert not re.search(r"dev_v3_labels|_labels\.json|\beval/", text), path.name
