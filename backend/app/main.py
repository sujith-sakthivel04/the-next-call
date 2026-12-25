"""The API. It records recommendations; nothing here blocks, pays or contacts anyone."""
from contextlib import asynccontextmanager
from types import SimpleNamespace

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from . import budget, db, llm, models, seed, service, store, workflow
from .meko_client import open_meko


@asynccontextmanager
async def lifespan(app: FastAPI):
    with db.connect() as conn:
        db.migrate(conn)
        seed.seed_if_empty(conn)
    yield


app = FastAPI(title="The Next Call", lifespan=lifespan)
services = SimpleNamespace(open_meko=open_meko,     # tests put fakes here
                           model=llm.Gemini(reuse=True))   # identical prompts reuse the saved answer


@app.exception_handler(service.NotFound)
def not_found(request: Request, error: service.NotFound):
    return JSONResponse(status_code=404, content={"detail": str(error)})


@app.exception_handler(service.Refused)
def refused(request: Request, error: service.Refused):
    return JSONResponse(status_code=409, content={"detail": str(error)})


@app.exception_handler(workflow.PublishFailed)
def publish_failed(request: Request, error: workflow.PublishFailed):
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
        if row is None or row["kind"] != "open":
            raise service.NotFound(f"No open case {case_id}")
        return {**_summary(conn, row), "events": store.events(conn, case_id), "chat": store.chat(conn, case_id),
                "comparisons": store.comparison_view(conn, case_id), "decisions": store.decisions(conn, case_id)}


@app.get("/past-cases", response_model=list[models.PastCase])
def list_past_cases():
    with db.connect() as conn:
        return [{**p, "events": store.events(conn, p["id"]), "chat": store.chat(conn, p["id"])}
                for p in store.past_cases(conn)]


@app.get("/lessons/{lesson_id}", response_model=models.Lesson)
def get_lesson(lesson_id: str):
    with db.connect() as conn:
        return service.lesson_view(conn, lesson_id)


@app.post("/lessons/{lesson_id}/approve", response_model=models.ApproveResult)
async def approve_lesson(lesson_id: str, body: models.ApproveRequest):
    decisions = await workflow.approve_and_publish(services.open_meko, services.model, lesson_id,
                                                   body.approved_by)
    with db.connect() as conn:
        return {"lesson": service.lesson_view(conn, lesson_id), "decisions": decisions}


@app.put("/memories/{past_case_id}", response_model=models.SwitchResult)
def switch_memory(past_case_id: str, body: models.SwitchRequest):
    with db.connect() as conn:
        return service.switch_memory(conn, past_case_id, body.enabled)


@app.post("/recheck", response_model=list[models.Decision])
async def recheck():
    with db.connect() as conn:
        if not conn.execute("SELECT 1 FROM meko_memories WHERE role = 'signals'").fetchone():
            return service.decide_saved(conn, "manual recheck")
    return await workflow.review_open_cases(services.open_meko, services.model, "manual recheck")


@app.post("/reset")
def reset():
    with db.connect() as conn:
        seed.reset(conn)
    return {"status": "sample data reloaded"}
