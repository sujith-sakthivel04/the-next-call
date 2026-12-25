"""The policy's inputs as JSON, so a decision can be recomputed later with no Meko or model call."""
from dataclasses import asdict

from . import policy
from .policy import ORIGINAL_CHECK, Comparison, Event, FollowUp, Lesson, OpenCase, PastCase, Question


def dump(case: OpenCase, lessons: list[Lesson], questions: list[Question] = (), passages: dict | None = None) -> dict:
    """passages: question -> the playbook passage it came from."""
    return {"case": asdict(case), "lessons": [asdict(l) for l in lessons],
            "questions": [asdict(q) for q in questions], "passages": passages or {}}


def follow_ups(rows) -> tuple[FollowUp, ...]:
    return tuple(FollowUp(f["question"], f["passed"]) for f in rows)


def _check(saved: dict) -> dict:
    """Evidence saved before checks were recorded has neither key."""
    return {"check_question": saved.get("check_question", ORIGINAL_CHECK),
            "follow_ups": follow_ups(saved.get("follow_ups", ()))}


def load(inputs: dict, disabled: set[str], retired: set[str] = frozenset()) -> tuple[OpenCase, list[Lesson]]:
    """Rebuild the evidence, applying the memory switches and retired lessons as they are now."""
    def past(p):
        return PastCase(p["id"], p["incident"], p["confirmed"], p["passed_check"],
                        tuple(Event(**e) for e in p["events"]), p["id"] not in disabled, **_check(p))

    c = inputs["case"]
    case = OpenCase(c["id"], c["passed_check"], tuple(Event(**e) for e in c["events"]),
                    tuple(past(p) for p in c["retrieved"]),
                    {k: Comparison(**v) for k, v in c["comparisons"].items()}, c["failure"], **_check(c))
    lessons = [Lesson(l["id"], tuple(past(p) for p in l["supports"]), l["approval_id"],
                      l.get("check_question", ORIGINAL_CHECK), l["id"] in retired) for l in inputs["lessons"]]
    return case, lessons


def decide(inputs: dict, disabled: set[str], retired: set[str]) -> tuple[policy.Decision, dict | None]:
    """The decision and suggested question as this evidence gives them now."""
    case, lessons = load(inputs, disabled, retired)
    old = inputs.get("playbook")             # saved before several questions were kept
    passages = inputs.get("passages") or ({old["question"]: old} if old else {})
    questions = [Question(q["question"], tuple(q["fooled_in"])) for q in inputs.get("questions", ())] or \
                [Question(q) for q in passages]
    if not questions:
        # No question was looked up, because nothing was flagged then.
        decision = policy.decide(case, lessons)
        return decision, None
    decision, question = policy.add_question(policy.decide(case, lessons), case, questions, disabled)
    return decision, passages[question] if question else None
