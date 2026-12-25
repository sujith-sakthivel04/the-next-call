"""API request and response shapes."""
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field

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


class CaseDetail(CaseSummary):
    check_question: str
    passed_check: bool | None
    events: list[Event]
    chat: list[Message]
    comparisons: list[Comparison]
    decisions: list[Decision]


class PastCase(BaseModel):
    id: str
    language: str
    passed_check: bool | None
    is_sample: bool
    is_library: bool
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


class Support(BaseModel):
    case_id: str
    incident: str
    enabled: bool


class Lesson(BaseModel):
    id: str
    check_question: str
    next_question: str
    drafted_at: datetime
    is_sample: bool
    status: str
    approval: Approval | None
    incident_count: int
    incidents_needed: int
    supporting_cases: list[Support]


class ApproveRequest(BaseModel):
    approved_by: str = Field(min_length=1, max_length=100, pattern=r"\S")


class SwitchRequest(BaseModel):
    enabled: bool


class ApproveResult(BaseModel):
    lesson: Lesson
    decisions: list[Decision]


class SwitchResult(BaseModel):
    past_case_id: str
    enabled: bool
    decisions: list[Decision]
