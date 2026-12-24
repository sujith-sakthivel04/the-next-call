"""Event-order check, done in code from raw events (not by the LLM).
Keep only five event types, oldest first. A past case matches an open case if ALL of the past case's kept
events appear in the open case in that same sequence. Extra events in the open case are allowed.
A past case with fewer than 3 kept events never matches."""
KEPT = ("sim_change", "device_registered", "password_reset", "limit_increase", "payee_added")
MIN_KEPT = 3


def kept_sequence(events: list[dict]) -> list[str]:
    """Kept event types, oldest first (largest minutes_before_chat first; ties keep file order)."""
    ordered = sorted(events, key=lambda e: -e["minutes_before_chat"])
    return [e["type"] for e in ordered if e["type"] in KEPT]


def order_matches(open_events: list[dict], past_events: list[dict]) -> bool:
    past = kept_sequence(past_events)
    if len(past) < MIN_KEPT:
        return False
    it = iter(kept_sequence(open_events))
    return all(t in it for t in past)   # each `in` consumes the iterator, so this is an ordered subsequence test
