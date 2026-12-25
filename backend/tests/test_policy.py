from app.policy import ASK, MONITOR, REVIEW, Comparison, Event, Lesson, OpenCase, PastCase, decide, incident_count

FULL = ("device_registered", "password_reset", "payee_added")


def events(prefix, types=FULL):
    return tuple(Event(f"T-{prefix}-{i}", t, float(i)) for i, t in enumerate(types))


def past(case_id, incident, confirmed=True, enabled=True, passed=True, types=FULL):
    return PastCase(case_id, incident, confirmed, passed, events(case_id, types), enabled)


def lesson(*supports, approved=True):
    return Lesson("T-LESSON", supports, 1 if approved else None)


def case(near, same, passed=True, types=FULL, failure=None):
    comparisons = {p: Comparison(n, p, v) for n, (p, v) in enumerate(same.items(), 1)}
    return OpenCase("T-OPEN", passed, events("open", types), tuple(near), comparisons, failure)


A, B = past("A", "I-1"), past("B", "I-2")
C = past("C", "I-3", confirmed=False)
SAME = {"A": True, "B": True, "C": True}


def result(open_case, *lessons):
    return decide(open_case, list(lessons)).result


def test_a_matching_case_behind_an_approved_lesson_asks_another_question():
    decision = decide(case([A, C], SAME), [lesson(A, B)])
    assert decision.result == ASK and "as A: confirmed as a takeover and behind T-LESSON" in decision.reason
    assert decision.evidence["past_case_ids"] == ["A", "C"]


def test_no_supporting_case_among_the_closest_means_the_lesson_does_not_apply():
    other = past("D", "I-4")
    decision = decide(case([other, C], {"D": True, "C": True}), [lesson(A, B)])
    assert decision.result == MONITOR and "not behind an approved lesson" in decision.reason


def test_a_cleared_match_does_not_flag():
    assert result(case([C], SAME), lesson(A, B)) == MONITOR


def test_one_case_is_not_enough_and_duplicate_incidents_count_once():
    assert result(case([A], SAME), lesson(A)) == MONITOR
    duplicate = lesson(A, past("A2", "I-1"))
    assert incident_count(duplicate) == 1 and result(case([A], SAME), duplicate) == MONITOR


def test_no_change_before_approval():
    assert result(case([A, B], SAME), lesson(A, B, approved=False)) == MONITOR


def test_switching_off_a_support_stops_the_lesson():
    off = past("B", "I-2", enabled=False)
    assert result(case([A, off], SAME), lesson(A, off)) == MONITOR


def test_reason_order_and_check_must_all_hold():
    live = lesson(A, B)
    assert result(case([A, B], {"A": False, "B": False}), live) == MONITOR
    reordered = ("password_reset", "device_registered", "payee_added")
    assert result(case([A, B], SAME, types=reordered), live) == MONITOR
    assert result(case([A, B], SAME, passed=False), live) == MONITOR


def test_missing_failed_or_incomplete_evidence_is_human_review():
    live = lesson(A, B)
    assert result(case([A], SAME, types=()), live) == REVIEW
    assert result(case([A], SAME, passed=None), live) == REVIEW
    assert result(case([], {}), live) == REVIEW
    assert result(case([A, B], {"A": True}), live) == REVIEW
    assert result(case([A, B], {"A": True, "B": None}), live) == REVIEW
    assert result(case([A, B], SAME, failure="x"), live) == REVIEW
