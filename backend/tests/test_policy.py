from app.policy import ASK, MONITOR, REVIEW, decide, incident_count
from testdata import lesson, open_case, past

A = past("A", "I-1")
B = past("B", "I-2")
BOTH_SAME = {"A": True, "B": True}


def result(case, *lessons):
    return decide(case, list(lessons)).result


def test_two_separate_incidents_and_approval_ask_another_question():
    decision = decide(open_case(BOTH_SAME), [lesson(A, B)])
    assert decision.result == ASK
    assert "2 of 2" in decision.reason
    assert decision.evidence["past_case_ids"] == ["A", "B"]
    assert decision.evidence["comparison_ids"] == [1, 2]


def test_one_case_is_not_enough():
    assert result(open_case(BOTH_SAME), lesson(A)) == MONITOR


def test_duplicate_incidents_count_once():
    duplicate = lesson(A, past("A2", "I-1"))
    assert incident_count(duplicate) == 1
    assert result(open_case({"A": True, "A2": True}), duplicate) == MONITOR


def test_cleared_case_does_not_support_a_lesson():
    assert result(open_case(BOTH_SAME), lesson(A, past("B", "I-2", confirmed=False))) == MONITOR


def test_no_change_before_approval():
    assert result(open_case(BOTH_SAME), lesson(A, B, approved=False)) == MONITOR


def test_switched_off_support_stops_the_lesson():
    assert result(open_case(BOTH_SAME), lesson(A, past("B", "I-2", enabled=False))) == MONITOR


def test_different_reason_is_monitor():
    assert result(open_case({"A": False, "B": False}), lesson(A, B)) == MONITOR


def test_different_event_order_is_monitor():
    case = open_case(BOTH_SAME, types=("password_reset", "device_registered", "payee_added"))
    assert result(case, lesson(A, B)) == MONITOR


def test_check_not_passed_is_monitor():
    assert result(open_case(BOTH_SAME, passed_check=False), lesson(A, B)) == MONITOR


def test_missing_evidence_is_human_review():
    live = lesson(A, B)
    assert result(open_case(BOTH_SAME, types=()), live) == REVIEW
    assert result(open_case(BOTH_SAME, passed_check=None), live) == REVIEW
    not_compared = decide(open_case(), [live])
    assert not_compared.result == REVIEW
    assert "not compared yet" in not_compared.reason
    assert result(open_case({"A": None, "B": False}), live) == REVIEW


def test_one_full_match_is_enough_even_if_another_is_missing():
    assert result(open_case({"A": True}), lesson(A, B)) == ASK
