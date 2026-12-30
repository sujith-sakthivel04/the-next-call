"""API request and response shapes."""
from datetime import date, datetime, timezone
from typing import Annotated, Literal

from pydantic import AfterValidator, AwareDatetime, BaseModel, Field, StringConstraints

Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]
Id = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9._-]{1,64}$")]


def _in_range(at: datetime) -> datetime:
    if not datetime(2000, 1, 1, tzinfo=timezone.utc) <= at < datetime(2100, 1, 1, tzinfo=timezone.utc):
        raise ValueError("the date must be between 2000 and 2099")
    return at


When = Annotated[AwareDatetime, AfterValidator(_in_range)]
Result = Literal["monitor", "ask_another_question", "human_review"]


class Decision(BaseModel):
    id: int
    case_id: str
    result: Result
    reason: str
    evidence: dict[str, list[str | int]]
    trigger: str
    created_at: datetime
    conversation_id: str | None = None
    memory_ids: list[str] | None = None
    playbook: dict[str, str] | None = None


class CaseSummary(BaseModel):
    id: str
    name: str | None
    language: str
    is_sample: bool
    latest_decision: Decision | None


class Event(BaseModel):
    id: str
    type: str
    occurred_at: datetime | None
    minutes_before_chat: int | None
    detail: str


class Message(BaseModel):
    sender: Literal["bank", "customer"]
    text: str
    english: str | None


class Comparison(BaseModel):
    past_case_id: str
    enabled: bool
    status: Literal["not compared yet", "compared", "failed"]
    comparison_id: int | None
    same_reason: bool | None
    why: str | None
    source: str | None


class FollowUp(BaseModel):
    question: str
    passed: bool
    note: str
    recorded_by: str
    recorded_at: datetime


class Reading(BaseModel):
    reason: str | None
    quote: str | None                  # the customer's whole message, copied by code


class CaseDetail(CaseSummary):
    reading: Reading | None
    kind: Literal["open", "past"]
    follow_ups: list[FollowUp]
    check_question: str
    passed_check: bool | None
    events: list[Event]
    chat: list[Message]
    comparisons: list[Comparison]
    decisions: list[Decision]


class PastCase(BaseModel):
    reading: Reading | None
    id: str
    language: str
    passed_check: bool | None
    is_sample: bool
    is_library: bool
    check_question: str
    decided_by: str | None
    incident: str
    outcome: Literal["confirmed", "cleared"]
    decided_on: date | None
    note: str
    enabled: bool
    events: list[Event]
    chat: list[Message]


class Approval(BaseModel):
    id: int
    approved_by: str
    approved_at: datetime


class LessonChange(BaseModel):
    status: Literal["rejected", "needs_review", "kept", "retired"]
    reason: str
    changed_by: str
    changed_at: datetime


class Support(BaseModel):
    case_id: str
    incident: str
    enabled: bool


class Report(BaseModel):
    filename: str
    content_hash: str                  # Meko's id for the artifact
    created_at: datetime


class Lesson(BaseModel):
    id: str
    check_question: str
    next_question: str
    statement: str
    drafted_at: datetime
    is_sample: bool
    status: str
    approval: Approval | None
    last_change: LessonChange | None
    report: Report | None              # the case report saved in Meko; its text: GET /lessons/{id}/report
    incident_count: int
    incidents_needed: int
    supporting_cases: list[Support]


class Learnings(BaseModel):
    """What Meko said about the playbook searches, as saved."""
    searches: int
    strong: int
    quality_pct: float | None
    bands: dict[str, int]
    to_do: list[str]
    since: str
    read_at: datetime


class Reason(BaseModel):
    reason: Text


class SwitchRequest(BaseModel):
    enabled: bool


class SwitchResult(BaseModel):
    past_case_id: str
    enabled: bool
    decisions: list[Decision]


class Closest(BaseModel):
    case_id: str
    outcome: Literal["confirmed", "cleared"]
    score: float | None
    same_reason: bool | None
    why: str | None
    source: str | None
    order_matches: bool
    matched: bool | None               # used by this decision; null if saved before this was recorded


class Trace(BaseModel):
    agent_id: str
    conversation_id: str
    message_id: str | None
    steps: list[str]
    failure: str | None
    created_at: datetime


class Memory(BaseModel):
    meko_id: str
    role: str
    kind: str
    subject_id: str                    # case id or lesson id


class AgentRun(Trace):
    """One agent run. The memories a review's decision rests on are in used."""
    id: int
    conversation_id: str | None        # Meko could not create one if it was down
    case_id: str | None                # or a lesson id
    saved: list[Memory]
    used: list[Memory]


class DecisionDetail(BaseModel):
    decision: Decision
    closest: list[Closest]
    trace: Trace | None                # of the review whose evidence was used
    memories: list[Memory]


class LessonResult(BaseModel):
    lesson: Lesson
    decisions: list[Decision]


class FollowUpRequest(BaseModel):
    question: Text                     # must be the one suggested now, so a stale screen cannot record a wrong one
    passed: bool
    note: str = Field("", max_length=2000)


class OutcomeRequest(BaseModel):
    outcome: Literal["confirmed", "cleared"]
    incident: Id                       # reports of one incident share it and count once
    note: Text


class OutcomeResult(BaseModel):
    case_id: str
    outcome: Literal["confirmed", "cleared"]
    drafted_lesson_ids: list[str]
    lessons_sent_back: list[str]
    decisions: list[Decision]
    not_shared: str | None = None      # why this case did not go to the shared memory


class NewEvent(BaseModel):
    id: Id
    account_id: Id
    type: Annotated[str, StringConstraints(pattern=r"^[a-z_]{1,40}$")]
    occurred_at: When
    detail: str = Field("", max_length=500)


class EventBatch(BaseModel):
    events: list[NewEvent] = Field(min_length=1, max_length=2000)


class NewMessage(BaseModel):
    sender: Literal["bank", "customer"]
    text: Annotated[str, StringConstraints(max_length=2000, pattern=r"\S")]


class NewCase(BaseModel):
    id: Id
    account_id: Id
    name: str | None = Field(None, max_length=100)
    language: Literal["en", "es", "fr", "zh"]
    check_question: Text
    contacted_at: When
    chat: list[NewMessage] = Field(min_length=1, max_length=100)


class Situation(BaseModel):
    event_order: list[str]
    incidents: int
    case_ids: list[str]
    wearing_out: bool                  # fooled in enough separate takeovers, in this event order, for a lesson


class CheckRecord(BaseModel):
    question: str
    status: Literal["never asked", "no recorded failure", "fooled once", "fooled in different situations",
                    "wearing out"]
    asked: int
    passed_in_takeovers: int
    stopped_takeovers: int
    passed_by_innocent: int
    failed_by_innocent: int
    answer_unknown: int
    situations: list[Situation]
    lesson_ids: list[str]
