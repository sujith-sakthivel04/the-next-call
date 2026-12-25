"""TEST DATA. Invented for tests only; never loaded into the app database."""
from app.policy import Comparison, Event, Lesson, OpenCase, PastCase

SOURCE = "TEST DATA"
FULL = ("device_registered", "password_reset", "payee_added")


def events(prefix: str, types=FULL) -> tuple[Event, ...]:
    return tuple(Event(f"T-{prefix}-{i}", t, float(i)) for i, t in enumerate(types))


def past(case_id: str, incident: str, confirmed=True, enabled=True, types=FULL) -> PastCase:
    return PastCase(case_id, incident, confirmed, True, events(case_id, types), enabled)


def lesson(*supports: PastCase, approved=True) -> Lesson:
    return Lesson("T-LESSON", supports, 1 if approved else None)


def open_case(same: dict | None = None, passed_check=True, types=FULL) -> OpenCase:
    comparisons = {pid: Comparison(n, pid, value) for n, (pid, value) in enumerate((same or {}).items(), 1)}
    return OpenCase("T-OPEN", passed_check, events("open", types), comparisons)
