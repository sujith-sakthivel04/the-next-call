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


def decide(case: OpenCase, lessons: list[Lesson]) -> Decision:
    evidence = {"event_ids": [e.id for e in case.events], "lesson_ids": [], "approval_ids": [],
                "past_case_ids": [], "comparison_ids": []}

    if case.failure:
        return Decision(REVIEW, f"Failed evidence: {case.failure}", evidence)
    if case.passed_check is None:
        return Decision(REVIEW, "Missing evidence: it is not known whether the check was passed.", evidence)
    if not case.events:
        return Decision(REVIEW, "Missing evidence: the case has no account events.", evidence)
    if not case.passed_check:
        return Decision(MONITOR, "The customer did not pass the check, so no lesson about it applies.", evidence)

    live = [l for l in lessons if l.approval_id is not None and incident_count(l) >= MIN_INCIDENTS]
    if not live:
        return Decision(MONITOR, "No approved lesson has two separate confirmed incidents.", evidence)

    matched, missing, failed, different = [], [], [], []
    for lesson in live:
        evidence["lesson_ids"].append(lesson.id)
        evidence["approval_ids"].append(lesson.approval_id)
        supports = active_supports(lesson)
        for past in supports:
            evidence["past_case_ids"].append(past.id)
            if not order_matches(_ordered(case.events), _ordered(past.events)):
                continue
            comparison = case.comparisons.get(past.id)
            if comparison is None:
                missing.append(past.id)
                continue
            evidence["comparison_ids"].append(comparison.id)
            if comparison.same_reason is None:
                failed.append(past.id)
            elif comparison.same_reason:
                matched.append((lesson.id, past.id, len(supports)))
            else:
                different.append(past.id)

    for key, ids in evidence.items():
        evidence[key] = list(dict.fromkeys(ids))   # drop repeats, keep order

    if matched:
        lesson_id, _, total = matched[0]
        ids = [past_id for lid, past_id, _ in matched if lid == lesson_id]
        return Decision(ASK, f"Passed the check, with the same reason and event order as {len(ids)} of {total} "
                             f"confirmed cases behind {lesson_id}: {', '.join(ids)}.", evidence)
    if missing or failed:
        parts = []
        if missing:
            parts.append(f"not compared yet with {', '.join(dict.fromkeys(missing))}")
        if failed:
            parts.append(f"comparison failed with {', '.join(dict.fromkeys(failed))}")
        return Decision(REVIEW, f"The event order matches, but the case is {' and '.join(parts)}.", evidence)
    if different:
        return Decision(MONITOR, "The event order matches, but the reason is different.", evidence)
    return Decision(MONITOR, "The event order does not match any case behind an approved lesson.", evidence)
