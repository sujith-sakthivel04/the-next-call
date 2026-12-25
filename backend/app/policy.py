"""The decision rules. Plain Python: no database, no network, no LLM."""
from dataclasses import dataclass, field

from nextcall.order import order_matches

MIN_INCIDENTS = 2
MONITOR = "monitor"
ASK = "ask_another_question"
REVIEW = "human_review"


@dataclass(frozen=True)
class Event:
    id: str
    type: str
    at: float                      # minutes on any shared clock; larger is later


@dataclass(frozen=True)
class PastCase:
    id: str
    incident: str
    confirmed: bool
    passed_check: bool | None
    events: tuple[Event, ...]
    enabled: bool = True           # memory switch


@dataclass(frozen=True)
class Comparison:
    id: int
    past_case_id: str
    same_reason: bool | None       # None = tried and failed


@dataclass(frozen=True)
class Lesson:
    id: str
    supports: tuple[PastCase, ...]
    approval_id: int | None = None


@dataclass(frozen=True)
class OpenCase:
    id: str
    passed_check: bool | None
    events: tuple[Event, ...]
    retrieved: tuple[PastCase, ...] = ()     # the closest finished cases memory returned
    comparisons: dict[str, Comparison] = field(default_factory=dict)   # by past case id
    failure: str | None = None     # Meko or Gemini failed while gathering evidence


@dataclass(frozen=True)
class Decision:
    result: str
    reason: str
    evidence: dict


def active_supports(lesson: Lesson) -> list[PastCase]:
    return [p for p in lesson.supports if p.enabled and p.confirmed and p.passed_check]


def incident_count(lesson: Lesson) -> int:
    """Duplicate reports of one incident count once."""
    return len({p.incident for p in active_supports(lesson)})


def _ordered(events) -> list[dict]:
    # order.py counts backwards from the chat; only the relative order matters.
    return [{"type": e.type, "minutes_before_chat": -e.at} for e in events]


def same_order(case_events, past_events) -> bool:
    return order_matches(_ordered(case_events), _ordered(past_events))


def decide(case: OpenCase, lessons: list[Lesson]) -> Decision:
    live = [l for l in lessons if l.approval_id is not None and incident_count(l) >= MIN_INCIDENTS]
    evidence = {"event_ids": [e.id for e in case.events], "past_case_ids": [p.id for p in case.retrieved],
                "comparison_ids": [c.id for c in case.comparisons.values()],
                "lesson_ids": [l.id for l in live], "approval_ids": [l.approval_id for l in live]}

    if case.failure:
        return Decision(REVIEW, f"Failed evidence: {case.failure}", evidence)
    if case.passed_check is None:
        return Decision(REVIEW, "Missing evidence: it is not known whether the check was passed.", evidence)
    if not case.events:
        return Decision(REVIEW, "Missing evidence: the case has no account events.", evidence)
    if not case.passed_check:
        return Decision(MONITOR, "The customer did not pass the check, so no lesson about it applies.", evidence)
    if not live:
        return Decision(MONITOR, "No approved lesson has two separate confirmed incidents.", evidence)

    answers = [case.comparisons.get(p.id) for p in case.retrieved]
    if not answers or any(a is None or a.same_reason is None for a in answers):
        return Decision(REVIEW, "Incomplete evidence: the closest finished cases were not all compared.", evidence)

    matched = [p for p in case.retrieved
               if p.enabled and p.confirmed and case.comparisons[p.id].same_reason
               and same_order(case.events, p.events)]
    for lesson in live:
        behind = {p.id for p in active_supports(lesson)}
        ids = [p.id for p in matched if p.id in behind]
        if ids:
            return Decision(ASK, f"Passed the check, with the same reason and event order as {', '.join(ids)}: "
                                 f"{len(ids)} of {len(behind)} confirmed cases behind {lesson.id}.", evidence)
    if matched:
        return Decision(MONITOR, f"{', '.join(p.id for p in matched)} matches, but is not behind an approved "
                                 "lesson.", evidence)
    return Decision(MONITOR, "None of the closest finished cases is a confirmed case with the same reason and "
                             "event order.", evidence)
