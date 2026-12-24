from nextcall.order import kept_sequence, order_matches

def ev(*pairs):
    """ev(("device_registered", 40), ...) -> events; the number is minutes before the chat."""
    return [{"type": t, "minutes_before_chat": m} for t, m in pairs]

PAST = ev(("device_registered", 40), ("password_reset", 30), ("payee_added", 20))

def test_same_sequence_matches():
    assert order_matches(PAST, PAST)

def test_extra_events_allowed_in_open_case():
    open_ = ev(("sim_change", 90), ("device_registered", 40), ("limit_increase", 35), ("password_reset", 30), ("payee_added", 20))
    assert order_matches(open_, PAST)

def test_wrong_order_does_not_match():
    open_ = ev(("password_reset", 40), ("device_registered", 30), ("payee_added", 20))
    assert not order_matches(open_, PAST)

def test_missing_past_event_does_not_match():
    open_ = ev(("device_registered", 40), ("payee_added", 20))
    assert not order_matches(open_, PAST)

def test_past_case_with_fewer_than_three_kept_events_never_matches():
    short = ev(("device_registered", 40), ("payee_added", 20))
    assert not order_matches(short, short)
    assert not order_matches(PAST, short)

def test_non_kept_events_are_ignored_not_counted():
    past = ev(("login", 100), ("device_registered", 40), ("remote_session", 35), ("payee_added", 20), ("transfer_attempt", 10))
    assert kept_sequence(past) == ["device_registered", "payee_added"]
    assert not order_matches(PAST, past)           # only 2 kept events, so never matches
    open_ = ev(("remote_session", 80), ("device_registered", 40), ("login", 35), ("password_reset", 30), ("payee_added", 20), ("transfer_attempt", 5))
    assert order_matches(open_, PAST)

def test_order_comes_from_minutes_not_list_position():
    shuffled = ev(("payee_added", 20), ("device_registered", 40), ("password_reset", 30))   # file order is wrong, times are right
    assert kept_sequence(shuffled) == ["device_registered", "password_reset", "payee_added"]
    assert order_matches(shuffled, PAST)

def test_repeated_types_need_enough_occurrences_in_order():
    past = ev(("device_registered", 50), ("payee_added", 40), ("payee_added", 30))
    assert not order_matches(ev(("device_registered", 50), ("payee_added", 40)), past)
    assert order_matches(ev(("device_registered", 60), ("payee_added", 45), ("password_reset", 40), ("payee_added", 20)), past)

def test_open_case_with_no_kept_events_does_not_match():
    assert not order_matches(ev(("login", 5)), PAST)
    assert not order_matches([], PAST)

def test_four_event_past_case_needs_all_four():
    past = ev(("sim_change", 70), ("device_registered", 60), ("limit_increase", 40), ("payee_added", 20))
    assert order_matches(past, past)
    assert not order_matches(ev(("sim_change", 70), ("device_registered", 60), ("payee_added", 20)), past)
