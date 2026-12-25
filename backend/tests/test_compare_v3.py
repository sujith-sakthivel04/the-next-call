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
    row(open_reason="..."),
    row(open_reason="was phone dropped"),           # same words, other order
    row(open_reason="phone dropped"),               # a word left out
    row(open_reason="hone was dropp"),              # parts of words
    row(open_reason="phone, was dropped"),          # punctuation inside must match
    row("(p1)"),
    row(same="true"),
    {"case_id": "p1", "same_reason": True},         # incomplete
    row("p9"),                                      # no answer for p1
])
def test_an_answer_that_cannot_be_checked_fails(bad):
    out = checked(bad, past={"p1": PAST["p1"]})
    assert out["p1"]["same_reason"] is None and out["p1"]["failed"]


@pytest.mark.parametrize("copied", [
    "Phone Was Dropped", "phone   was\ndropped", "phone was dropped.", '"phone was dropped",', "\u2026phone was dropped!",
])
def test_capitals_spaces_and_end_punctuation_do_not_matter(copied):
    assert checked(row(open_reason=copied), past={"p1": PAST["p1"]})["p1"]["failed"] is None


@pytest.mark.parametrize("copied, text", [
    ("customer's old phone", "The customer\u2019s old phone broke."),
    ("customer\u2019s old phone", "The customer's old phone broke."),
    ('a "swap" offer', "They had a \u201cswap\u201d offer."),
])
def test_curly_and_straight_quotes_are_the_same(copied, text):
    assert compare.copied_from(copied, text)


def test_a_case_id_in_square_brackets_is_accepted_but_not_twice():
    assert checked(row("[p1]"), past={"p1": PAST["p1"]})["p1"]["same_reason"] is True
    assert checked(row("[p1]"), row("p1"), past={"p1": PAST["p1"]})["p1"]["same_reason"] is None
    assert checked(row("[[p1]]"), past={"p1": PAST["p1"]})["p1"]["same_reason"] is None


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


CONFIRMED = {"p1": "confirmed_takeover", "p2": "confirmed_takeover", "p3": "cleared"}


@pytest.mark.parametrize("items, result", [
    ({"p1": item(True)}, "ask_another_question"),
    ({"p1": item(True, False), "p3": item(True)}, "monitor"),
    ({"p1": item(None), "p2": item(True)}, "ask_another_question"),     # another one already asks
    ({"p1": item(None), "p2": item(False)}, "human_review"),            # could have changed the result
    ({"p1": item(None, False), "p2": item(False)}, "monitor"),          # order differs: could not
    ({"p3": item(None), "p1": item(False)}, "monitor"),                 # cleared case: could not
    ({}, "human_review"),
])
def test_a_failure_matters_only_if_it_could_change_the_result(items, result):
    assert compare.decide_v3(items, CONFIRMED)[0] == result


def test_every_failure_is_listed_and_the_shared_function_uses_these_rules(monkeypatch):
    events = [{"type": t, "minutes_before_chat": m} for t, m in
              (("device_registered", 30), ("password_reset", 20), ("payee_added", 10))]
    past = {k: {"summary": PAST["p1"], "events": events, "outcome": CONFIRMED[k]} for k in CONFIRMED}
    answers = [row("p1"), row("[p2]", open_reason="made up"), row("p3", open_reason="made up")]
    monkeypatch.setattr(gemini, "generate", lambda system, text, json_mode: {"text": json.dumps(answers)})
    out = compare.judge_v3(events, OPEN + " Then device_registered.", past)
    assert out["open_text"] == OPEN and out["result"] == "ask_another_question"
    assert out["failed"] == ["p2", "p3"]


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
