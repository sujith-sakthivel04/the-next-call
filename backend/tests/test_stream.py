"""The event stream, played with stand-ins. FakeMeko ranks by story and the reader below is always right, so
these results check the plumbing only. They say nothing about how well live Meko and Gemini would do."""
import asyncio
import importlib.util
import json
from collections import Counter, defaultdict
from contextlib import asynccontextmanager
from pathlib import Path
from types import SimpleNamespace

import pytest

import stream
from app import budget, db, llm, service, store, workflow
from app.agents import conversation
from app.meko_client import MekoError
from fakes import GEMINI, SAMPLE, FakeGemini, FakeMeko
from flow import run
from nextcall import compare, gemini, meko, summarize

ROOT = Path(__file__).resolve().parents[2]
CONTACTS, WORLD = stream.read("data/stream/contacts.jsonl"), stream.read("eval/stream/world.jsonl")
STORY = {w["case_id"]: w["story"] for w in WORLD}
SAMPLE_STORY = {"CASE-3105": "broken screen", "CASE-3587": "broken screen", "CASE-3790": "broken screen"}


class PerfectGemini(FakeGemini):
    """Knows each contact's story, so it reads and compares without mistakes."""

    def __init__(self, stop_after=None):
        super().__init__()
        self.count, self.stop_after = 0, stop_after

    def generate_content(self, model, contents, config):
        self.count += 1
        if self.stop_after and self.count > self.stop_after:
            raise ValueError("quota: GenerateRequestsPerDay")
        system = config.system_instruction
        if system == compare.SYSTEM[2]:
            opened, past = contents.split("\n\nPAST CASES\n")
            stories = [(line[1:line.index("]")], line) for line in past.split("\n") if line.startswith("[")]
            mine = opened.split("story: ")[1].split(".")[0]
            rows = [{"case_id": i, "why": "-", "same_reason": SAMPLE_STORY.get(i, STORY.get(i)) == mine
                     and mine != "no reason"} for i, _ in stories]
            return self._text(json.dumps(rows), model)
        for c in CONTACTS:
            if contents == conversation.numbered(c["chat"]):
                return self._text(json.dumps({"reason": "r", "check_message": 2, "passed_check": True,
                                              "reason_message": 1}), model)
            if system == summarize.PROMPT and c["chat"][0]["text"] in contents:
                return self._text(f"story: {STORY[c['id']]}. {c['id']}", model)
        return super().generate_content(model, contents, config)

    def _text(self, text, model):
        return SimpleNamespace(text=text, model_version=model,
                               usage_metadata=SimpleNamespace(prompt_token_count=0, candidates_token_count=0))


class StoryMeko(FakeMeko):
    """Finished cases come back with the same story first, then the newest."""

    async def call(self, tool, args):
        if tool == "memory_search" and "story: " in args["query"]:
            mine = args["query"].split("story: ")[1].split(".")[0]
            ids = [m["metadata"].get("case_id") for m in self.memories.values()][::-1]
            self.nearest = sorted(ids, key=lambda i: SAMPLE_STORY.get(i, STORY.get(i)) != mine)
        return await super().call(tool, args)


@pytest.fixture
def ready(database, monkeypatch):
    with db.connect() as conn:
        db.migrate(conn)
        conn.execute("DELETE FROM meko_datapacks")
    monkeypatch.setattr(gemini, "_client", PerfectGemini())
    monkeypatch.setattr(budget, "STEP_LIMIT", {"gemini": 1000, "meko_searches": 1000})
    # The client retries with real pauses; the tests must not wait for them.
    monkeypatch.setattr(gemini, "time", SimpleNamespace(sleep=lambda s: None, time=lambda: 0), raising=False)


def page_script():
    spec = importlib.util.spec_from_file_location("stream_page", ROOT / "scripts" / "21_stream_page.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def play(fake, path, **options):
    return run(stream.play(fake.session, llm.Gemini(reuse=True), "test reviewer", path, wait=0, **options))


def test_the_whole_stream_runs_and_is_scored(ready, tmp_path, capsys):
    fake = StoryMeko()
    record = play(fake, tmp_path / "live.json")
    result = stream.score(record)
    (tmp_path / "live-score.json").write_text(json.dumps(result), encoding="utf-8")
    shown = page_script().page(tmp_path)["result"]
    assert sum(c["caught"] for c in shown["cases"].values()) == result["caught_before_money_left"]
    assert sum(c["asked"] is not None and not c["takeover"] for c in shown["cases"].values()) == \
        result["innocent_asked_another_question"]
    assert all(c["asked"] + c["early"] == c["money"] for c in shown["cases"].values() if c["caught"])
    (tmp_path / "live.json").write_text(json.dumps({**record, "done": 95}), encoding="utf-8")
    with pytest.raises(SystemExit, match="not finished"):
        page_script().page(tmp_path)
    used = budget.used()
    capsys.readouterr()
    print({k: v for k, v in result.items() if k != "rows"}, used, record["lessons"])
    assert record["done"] == 96 and used["gemini"] < 200 and used["meko_searches"] < 200
    with db.connect() as conn:
        assert conn.execute("SELECT count(*) AS n FROM event_log").fetchone()["n"] == 2000
        assert not store.cases(conn, "open")
        assert not conn.execute("SELECT 1 FROM agent_runs WHERE failure IS NOT NULL").fetchone()
        records = {c["question"]: c for c in service.check_records(conn)}
    rows = {r["case_id"]: r for r in result["rows"]}
    # The new scam cannot be caught until two victims are confirmed, and a one-off scam never is.
    assert result["by_scam"]["three"] == result["by_scam"]["four"] == "0 of 1"
    assert 0 < result["caught_before_money_left"] < result["takeovers"]
    # Only an innocent customer whose reason and event order both match a scam is asked one more question.
    asked = [i for i, r in rows.items() if r["flagged"] and not r["takeover"]]
    assert {STORY[i] for i in asked} <= {"broken screen", "stolen"} and len(asked) <= 2
    # Once the first follow-up question is fooled, it is replaced and the next victims do not pass.
    first = [f for f in record["flags"] if STORY[f["case_id"]] == "broken screen"]
    assert len({f["question"] for f in first}) > 1
    assert records[first[0]["question"]]["passed_in_takeovers"] >= 1


def test_a_stopped_run_resumes_to_the_same_result(ready, tmp_path, monkeypatch):
    whole = play(StoryMeko(), tmp_path / "whole.json")
    with db.connect() as conn:
        conn.execute("DELETE FROM meko_datapacks")
    monkeypatch.setattr(llm, "CACHE", tmp_path / "second")
    monkeypatch.setattr(meko, "LEDGER", tmp_path / "second.jsonl")
    fake, path = StoryMeko(), tmp_path / "parts.json"
    resume = False
    for limit in (23, 31, 17, 40):
        monkeypatch.setattr(gemini, "_client", PerfectGemini(stop_after=limit))
        with pytest.raises(llm.QuotaExhausted):
            play(fake, path, resume=resume)
        resume = True
    monkeypatch.setattr(gemini, "_client", PerfectGemini())
    parts = play(fake, path, resume=True)

    def shape(record):
        return ([(f["case_id"], f["question"], f["passed"], f["at"]) for f in record["flags"]],
                [(x["id"], x["about"], sorted(x["supports"]), x["at"]) for x in record["lessons"]])

    assert shape(parts) == shape(whole)
    published = Counter(m["metadata"]["case_id"] for m in fake.in_pack("finished").values())
    assert set(published.values()) == {1}


class LineDropped(Exception):
    """As on 31 Dec: the client's own timeout reaches stream.py, not a MekoError."""


class DroppingMeko(StoryMeko):
    """Once the past cases are loaded, the line drops at every so many calls."""
    count = 0

    def __init__(self, every: int, as_error: bool):
        super().__init__()
        self.every, self.as_error, self.loaded = every, as_error, False

    async def call(self, tool, args):
        self.count += self.loaded
        if self.loaded and self.count % self.every == 0:
            self.count += 1
            raise MekoError(f"{tool} failed: ConnectTimeout") if self.as_error else asyncio.CancelledError()
        return await super().call(tool, args)

    @asynccontextmanager
    async def session(self):
        try:
            yield self
        except asyncio.CancelledError:
            raise LineDropped from None


@pytest.mark.parametrize("every, as_error", [(83, False), (71, True)])
def test_a_dropped_line_to_meko_changes_no_result(ready, tmp_path, monkeypatch, every, as_error):
    whole = play(StoryMeko(), tmp_path / "whole.json")
    with db.connect() as conn:
        conn.execute("DELETE FROM meko_datapacks")
    monkeypatch.setattr(llm, "CACHE", tmp_path / "second")
    monkeypatch.setattr(meko, "LEDGER", tmp_path / "second.jsonl")
    fake, resume, prepare = DroppingMeko(every, as_error), False, stream._prepare

    async def then_drop(*args):
        await prepare(*args)
        fake.loaded = True

    monkeypatch.setattr(stream, "_prepare", then_drop)
    for _ in range(40):
        try:
            parts = play(fake, tmp_path / "parts.json", resume=resume)
            break
        except (LineDropped, MekoError, workflow.PublishFailed):
            resume = True
    assert parts["resumed"] > 5 and stream.score(parts)["rows"] == stream.score(whole)["rows"]


# ---- the data itself

def test_the_page_never_gives_answers_away_before_a_run():
    saved = json.loads((ROOT / "frontend/src/stream.json").read_text(encoding="utf-8"))
    empty = page_script().page(None)
    assert {**saved, "result": None} == empty and len(empty["events"]) == 2000
    assert not {"takeover", "scam", "incident"} & {key for call in empty["calls"] for key in call}


def test_the_files_are_what_the_script_writes():
    spec = importlib.util.spec_from_file_location("make_stream", ROOT / "scripts" / "16_make_stream.py")
    made = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(made)
    names = ("data/stream/events.jsonl", "data/stream/contacts.jsonl", "eval/stream/world.jsonl")
    for name, rows in zip(names, made.build()):
        assert stream.read(name) == rows


def test_nothing_outside_the_story_and_events_gives_a_takeover_away():
    """No language, reply, time of day, amount of earlier activity or money movement marks a takeover."""
    truth = {w["case_id"]: w["takeover"] for w in WORLD}
    by_account = defaultdict(list)
    for e in stream.read("data/stream/events.jsonl"):
        by_account[e["account_id"]].append(e)
    groups = defaultdict(list)
    for c in CONTACTS:
        mine = by_account[c["account_id"]]
        for feature, value in {
                "language": c["language"], "reply": c["chat"][2]["text"], "hour": c["contacted_at"][11:13],
                "length": len(c["chat"][0]["text"]) // 40 if c["language"] != "zh" else "zh",
                "events": len(mine), "sent money": sum(e["type"] == "transfer_sent" for e in mine),
                "digit": c["id"][-1]}.items():
            groups[feature, value].append(truth[c["id"]])
    for key, found in groups.items():
        if len(found) >= 6:
            assert .1 <= sum(found) / len(found) <= .67, (key, found)
    assert all(set(c) == {"id", "account_id", "name", "language", "check_question", "contacted_at", "chat"}
               for c in CONTACTS)


def test_agent_code_never_reads_the_answers():
    for path in [*(ROOT / "backend" / "app").rglob("*.py"), *(ROOT / "src").rglob("*.py")]:
        text = path.read_text(encoding="utf-8")
        assert "world.jsonl" not in text and "eval/" not in text and "coached_to_pass" not in text, path


def test_the_sample_answers_cover_every_past_case():
    assert {c["id"] for c in SAMPLE["past_cases"]} <= set(GEMINI["chat"])
