"""The policy's inputs as JSON, so a decision can be recomputed later with no Meko or model call."""
from dataclasses import asdict

from .policy import Comparison, Event, Lesson, OpenCase, PastCase


def dump(case: OpenCase, lessons: list[Lesson]) -> dict:
    return {"case": asdict(case), "lessons": [asdict(l) for l in lessons]}


def _events(rows) -> tuple[Event, ...]:
    return tuple(Event(**e) for e in rows)


def load(inputs: dict, disabled: set[str]) -> tuple[OpenCase, list[Lesson]]:
    """Rebuild the evidence, applying the memory switches as they are now."""
    def past(p):
        return PastCase(**{**p, "events": _events(p["events"]), "enabled": p["id"] not in disabled})

    c = inputs["case"]
    case = OpenCase(c["id"], c["passed_check"], _events(c["events"]), tuple(past(p) for p in c["retrieved"]),
                    {k: Comparison(**v) for k, v in c["comparisons"].items()}, c["failure"])
    lessons = [Lesson(l["id"], tuple(past(p) for p in l["supports"]), l["approval_id"]) for l in inputs["lessons"]]
    return case, lessons
