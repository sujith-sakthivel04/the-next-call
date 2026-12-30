"""The API. It records recommendations; nothing here blocks, pays or contacts anyone."""
from contextlib import asynccontextmanager
from types import SimpleNamespace
from typing import Annotated

from fastapi import Depends, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, PlainTextResponse
from psycopg import DataError, OperationalError

from . import auth, budget, db, llm, models, seed, service, store, workflow
from .meko_client import MekoError, open_meko


Reviewer = Annotated[str, Depends(auth.reviewer)]


@asynccontextmanager
async def lifespan(app: FastAPI):
    with db.connect() as conn:
        db.migrate(conn)
        seed.seed_if_empty(conn)
    budget.start_server()
    yield


app = FastAPI(title="The Next Call", lifespan=lifespan)
services = SimpleNamespace(open_meko=open_meko,     # tests put fakes here
                           model=llm.Gemini(reuse=True))   # identical prompts reuse the saved answer


@app.exception_handler(service.NotFound)
def not_found(request: Request, error: service.NotFound):
    return JSONResponse(status_code=404, content={"detail": str(error)})


@app.exception_handler(service.Refused)
@app.exception_handler(seed.HoldsRun)
def refused(request: Request, error: service.Refused):
    return JSONResponse(status_code=409, content={"detail": str(error)})


@app.exception_handler(DataError)
def unstorable(request: Request, error: DataError):
    return JSONResponse(status_code=422, content={"detail": "This holds a value that cannot be stored."})


@app.exception_handler(RequestValidationError)
def invalid(request: Request, error: RequestValidationError):
    """What is wrong and where, without repeating what was sent: broken characters could not be sent back."""
    return JSONResponse(status_code=422, content={"detail": [
        {"loc": [str(part).encode("utf-8", "replace").decode() for part in e["loc"]], "msg": e["msg"],
         "type": e["type"]} for e in error.errors()]})


@app.exception_handler(OperationalError)
def database_down(request: Request, error: OperationalError):
    return JSONResponse(status_code=503, content={"detail": "The database cannot be reached. Try again soon."})


@app.exception_handler(MekoError)
@app.exception_handler(workflow.PublishFailed)
def publish_failed(request: Request, error: Exception):
    return JSONResponse(status_code=502, content={"detail": str(error)})


@app.exception_handler(llm.QuotaExhausted)
@app.exception_handler(budget.LimitReached)
def stopped(request: Request, error: Exception):
    return JSONResponse(status_code=503, content={"detail": f"Stopped: {error}."})


@app.get("/health")
def health():
    try:
        with db.connect() as conn:
            conn.execute("SELECT 1")
    except Exception:
        return JSONResponse(status_code=503, content={"status": "database unreachable"})
    return {"status": "ok"}


def _summary(conn, row: dict) -> dict:
    history = store.decisions(conn, row["id"])
    return {**row, "latest_decision": history[-1] if history else None}


@app.get("/cases", response_model=list[models.CaseSummary])
def list_cases():
    with db.connect() as conn:
        return [_summary(conn, row) for row in store.cases(conn, "open")]


@app.get("/cases/{case_id}", response_model=models.CaseDetail)
def get_case(case_id: str):
    with db.connect() as conn:
        row = store.case(conn, case_id)
        if row is None or (row["kind"] != "open" and not store.decisions(conn, case_id)):
            raise service.NotFound(f"No case {case_id} with a history here")   # other past cases: /past-cases
        return {**_summary(conn, row), "events": store.events(conn, case_id), "chat": store.chat(conn, case_id),
                "follow_ups": store.follow_ups(conn, case_id), "reading": service.reading(conn, case_id),
                "comparisons": store.comparison_view(conn, case_id), "decisions": store.decisions(conn, case_id)}


@app.get("/decisions/{decision_id}", response_model=models.DecisionDetail)
def get_decision(decision_id: int):
    """Why this decision was made: the closest cases with scores, the trace steps and the Meko memories."""
    with db.connect() as conn:
        return service.explain(conn, decision_id)


@app.get("/past-cases", response_model=list[models.PastCase])
def list_past_cases():
    with db.connect() as conn:
        return [{**p, "events": store.events(conn, p["id"]), "chat": store.chat(conn, p["id"]),
                 "reading": service.reading(conn, p["id"])}
                for p in store.past_cases(conn)]


@app.get("/lessons", response_model=list[models.Lesson])
def list_lessons():
    with db.connect() as conn:
        return [service.lesson_view(conn, i) for i in store.lesson_ids(conn)]


@app.get("/lessons/{lesson_id}", response_model=models.Lesson)
def get_lesson(lesson_id: str):
    with db.connect() as conn:
        return service.lesson_view(conn, lesson_id)


@app.get("/lessons/{lesson_id}/report", response_class=PlainTextResponse)
def get_report(lesson_id: str):
    """The case report as it was saved to Meko."""
    with db.connect() as conn:
        found = store.report(conn, lesson_id)
    if not found:
        raise service.NotFound(f"No case report was saved for {lesson_id}")
    return PlainTextResponse(found["content"], media_type="text/markdown; charset=utf-8")


@app.post("/lessons/{lesson_id}/report", response_model=models.Lesson)
async def save_report(lesson_id: str, by: Reviewer):
    await workflow.save_report(services.open_meko, lesson_id)
    return get_lesson(lesson_id)


@app.get("/checks", response_model=list[models.CheckRecord])
def list_checks():
    """How each question the bank asks has done so far."""
    with db.connect() as conn:
        return service.check_records(conn)


@app.get("/runs", response_model=list[models.AgentRun])
def list_runs():
    """What every agent did, step by step, with the Meko ids."""
    with db.connect() as conn:
        return service.runs(conn)


@app.get("/learnings", response_model=models.Learnings | None)
def get_learnings():
    with db.connect() as conn:
        return store.learnings(conn)


@app.post("/learnings", response_model=models.Learnings)
async def read_learnings(by: Reviewer):
    """Asks Meko again."""
    await workflow.save_learnings(services.open_meko)
    return get_learnings()


@app.post("/events")
def add_events(body: models.EventBatch, by: Reviewer):
    with db.connect() as conn:
        added = service.add_events(conn, [e.model_dump() for e in body.events])
    return {"received": len(body.events), "added": added}


@app.post("/cases", response_model=models.Decision, status_code=201)
async def new_case(body: models.NewCase, by: Reviewer):
    """A customer contacted support. The case takes the account's recent events from the stream."""
    return await workflow.take_in(services.open_meko, services.model, body.model_dump())


@app.post("/cases/{case_id}/follow-up", response_model=models.Decision)
async def follow_up(case_id: str, body: models.FollowUpRequest, by: Reviewer):
    return await workflow.follow_up(services.open_meko, services.model, case_id, body.question, body.passed,
                                    body.note, by)


@app.post("/cases/{case_id}/outcome", response_model=models.OutcomeResult)
async def close_case(case_id: str, body: models.OutcomeRequest, by: Reviewer):
    return await workflow.close(services.open_meko, services.model, case_id, body.outcome, body.incident,
                                body.note, by)


@app.post("/lessons/{lesson_id}/approve", response_model=models.LessonResult)
async def approve_lesson(lesson_id: str, by: Reviewer):
    decisions = await workflow.approve_and_publish(services.open_meko, services.model, lesson_id, by)
    with db.connect() as conn:
        return {"lesson": service.lesson_view(conn, lesson_id), "decisions": decisions}


def _change(lesson_id: str, status: str, reason: str, by: str) -> dict:
    with db.connect() as conn:
        decisions = service.change_lesson(conn, lesson_id, status, reason, by)
        return {"lesson": service.lesson_view(conn, lesson_id), "decisions": decisions}


@app.post("/lessons/{lesson_id}/reject", response_model=models.LessonResult)
def reject_lesson(lesson_id: str, body: models.Reason, by: Reviewer):
    return _change(lesson_id, "rejected", body.reason, by)


@app.post("/lessons/{lesson_id}/retire", response_model=models.LessonResult)
def retire_lesson(lesson_id: str, body: models.Reason, by: Reviewer):
    return _change(lesson_id, "retired", body.reason, by)


@app.post("/lessons/{lesson_id}/keep", response_model=models.LessonResult)
def keep_lesson(lesson_id: str, body: models.Reason, by: Reviewer):
    return _change(lesson_id, "kept", body.reason, by)


@app.put("/memories/{past_case_id}", response_model=models.SwitchResult)
def switch_memory(past_case_id: str, body: models.SwitchRequest, by: Reviewer):
    with db.connect() as conn:
        return service.switch_memory(conn, past_case_id, body.enabled)


@app.post("/recheck", response_model=list[models.Decision])
async def recheck(by: Reviewer):
    with db.connect() as conn:
        if not conn.execute("SELECT 1 FROM meko_memories WHERE role = 'signals'").fetchone():
            return service.decide_saved(conn, "manual recheck")
    return await workflow.review_open_cases(services.open_meko, services.model, "manual recheck")


@app.post("/reset")
def reset(by: Reviewer):
    with db.connect() as conn:
        seed.refuse_to_erase(conn)
        seed.reset(conn)
    return {"status": "sample data reloaded"}
