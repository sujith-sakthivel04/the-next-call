"""The decision rules. Plain Python: no database, no network, no LLM."""
from dataclasses import dataclass, field

from nextcall.order import order_matches

MIN_INCIDENTS = 2
MONITOR = "monitor"
ASK = "ask_another_question"
REVIEW = "human_review"
# The only check that existed before checks were recorded, so evidence saved without one is about this.
ORIGINAL_CHECK = "Is this your new phone?"


@dataclass(frozen=True)
class Event:
    id: str
    type: str
    at: float                      # minutes on any shared clock; larger is later


@dataclass(frozen=True)
class FollowUp:
    question: str
    passed: bool


@dataclass(frozen=True)
class PastCase:
    id: str
    incident: str
    confirmed: bool
    passed_check: bool | None
    events: tuple[Event, ...]
    enabled: bool = True           # memory switch
    check_question: str = ORIGINAL_CHECK
    follow_ups: tuple[FollowUp, ...] = ()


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
    check_question: str = ORIGINAL_CHECK
    retired: bool = False


@dataclass(frozen=True)
class OpenCase:
    id: str
    passed_check: bool | None
    events: tuple[Event, ...]
    retrieved: tuple[PastCase, ...] = ()     # the closest finished cases memory returned
    comparisons: dict[str, Comparison] = field(default_factory=dict)   # by past case id
    failure: str | None = None     # Meko or Gemini failed while gathering evidence
    check_question: str = ORIGINAL_CHECK
    follow_ups: tuple[FollowUp, ...] = ()    # oldest first


@dataclass(frozen=True)
class Question:
    """A follow-up question from the playbook, best match first."""
    question: str
    fooled_in: tuple[str, ...] = ()          # confirmed cases with this event order that passed it


@dataclass(frozen=True)
class Decision:
    result: str
    reason: str
    evidence: dict


def passed(case, question: str) -> bool | None:
    """Did this case pass that question? None = it was not asked, or not known."""
    if question == case.check_question:
        return case.passed_check
    return next((f.passed for f in case.follow_ups if f.question == question), None)


def active_supports(lesson: Lesson) -> list[PastCase]:
    return [p for p in lesson.supports if p.enabled and p.confirmed and passed(p, lesson.check_question)]


def incident_count(lesson: Lesson) -> int:
    """Duplicate reports of one incident count once."""
    return len({p.incident for p in active_supports(lesson)})


def _ordered(events) -> list[dict]:
    # order.py counts backwards from the chat; only the relative order matters.
    return [{"type": e.type, "minutes_before_chat": -e.at} for e in events]


def same_order(case_events, past_events) -> bool:
    return order_matches(_ordered(case_events), _ordered(past_events))


def latest_check(case: OpenCase) -> str:
    return case.follow_ups[-1].question if case.follow_ups else case.check_question


def can_apply(case: OpenCase, lesson: Lesson) -> bool:
    """False only if this lesson cannot flag this case whatever the comparisons say and whichever memories
    are switched on, so nothing needs to be searched or compared for it."""
    return (lesson.approval_id is not None and not lesson.retired and lesson.check_question == latest_check(case)
            and any(p.confirmed and passed(p, lesson.check_question) and same_order(case.events, p.events)
                    for p in lesson.supports))


def decide(case: OpenCase, lessons: list[Lesson]) -> Decision:
    check = latest_check(case)
    live = [l for l in lessons if l.approval_id is not None and not l.retired and l.check_question == check
            and incident_count(l) >= MIN_INCIDENTS]
    evidence = {"event_ids": [e.id for e in case.events], "past_case_ids": [p.id for p in case.retrieved],
                "comparison_ids": [c.id for c in case.comparisons.values()],
                "lesson_ids": [l.id for l in live], "approval_ids": [l.approval_id for l in live],
                "applied_lesson_ids": [], "matched_case_ids": []}

    if case.failure:
        return Decision(REVIEW, f"Failed evidence: {case.failure}", evidence)
    if case.passed_check is None:
        return Decision(REVIEW, "Missing evidence: it is not known whether the check was passed.", evidence)
    if not case.events:
        return Decision(REVIEW, "Missing evidence: the case has no account events.", evidence)
    if failed := next((f.question for f in case.follow_ups if not f.passed), None):
        return Decision(REVIEW, f'The customer did not pass the follow-up question "{failed}".', evidence)
    if not case.passed_check:
        return Decision(REVIEW, f'The customer did not pass "{case.check_question}".', evidence)
    if not live:
        return Decision(MONITOR, f'No approved lesson about "{check}" has two separate confirmed incidents.', evidence)
    if not any(same_order(case.events, p.events) for l in live for p in active_supports(l)):
        return Decision(MONITOR, f'No approved lesson about "{check}" has this event order.', evidence)

    answers = [case.comparisons.get(p.id) for p in case.retrieved]
    if not answers or any(a is None or a.same_reason is None for a in answers):
        return Decision(REVIEW, "Incomplete evidence: the closest finished cases were not all compared.", evidence)

    matched = [p for p in case.retrieved
               if p.enabled and p.confirmed and case.comparisons[p.id].same_reason
               and same_order(case.events, p.events)]
    evidence = {**evidence, "matched_case_ids": [p.id for p in matched]}
    for lesson in live:
        behind = {p.id for p in active_supports(lesson)}
        ids = [p.id for p in matched if p.id in behind]
        if ids:
            return Decision(ASK, f'Passed "{check}", with the same reason and event order as {", ".join(ids)}: '
                                 f"confirmed as {'a takeover' if len(ids) == 1 else 'takeovers'} and behind "
                                 f"{lesson.id}.",
                            {**evidence, "applied_lesson_ids": [lesson.id], "matched_case_ids": ids})
    if matched:
        return Decision(MONITOR, f"{', '.join(p.id for p in matched)} matches, but is not behind an approved "
                                 "lesson about this check.", evidence)
    return Decision(MONITOR, "None of the closest finished cases is a confirmed case with the same reason and "
                             "event order.", evidence)


def add_question(decision: Decision, case: OpenCase, questions: list[Question],
                 switched_off: set[str] = frozenset()) -> tuple[Decision, str | None]:
    """Picks the first question that this customer has not been asked and that has not been fooled in this
    event order. If none is left, a person takes over."""
    if decision.result != ASK:
        return decision, None
    asked = {case.check_question, *(f.question for f in case.follow_ups)}
    avoided = []
    for q in questions:
        if q.question in asked:
            continue
        fooled = [i for i in q.fooled_in if i not in switched_off]
        if not fooled:
            note = f" Not suggested: {'; '.join(avoided)}." if avoided else ""
            return Decision(ASK, decision.reason + note, decision.evidence), q.question
        avoided.append(f'"{q.question}" was passed in {", ".join(fooled)}, later confirmed as takeovers')
    why = f" ({'; '.join(avoided)})" if avoided else ""
    return Decision(REVIEW, f"{decision.reason} No follow-up question is left to suggest{why}.",
                    decision.evidence), None
