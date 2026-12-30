"""What every agent run shares: its own Meko conversation, a trace of its steps, and saved ids."""
from dataclasses import dataclass, field

from psycopg.types.json import Jsonb

from .. import budget, db, library, llm, store
from ..meko_client import MekoError

FAILURES = (MekoError, llm.GeminiError, llm.QuotaExhausted, budget.LimitReached)
MOST_HITS = 27                     # most results asked for when some of the closest had to be ignored
ODD = (KeyError, IndexError, TypeError, AttributeError, ValueError)     # an answer in a form nobody expected
STOPS = (llm.QuotaExhausted, budget.LimitReached)   # the whole run must stop, not just this case


def _part(body, key: str, kind: type, tool: str):
    """One part of a Meko answer. An answer without it is a failure: read as "nothing found", it could hide a match."""
    found = body.get(key) if isinstance(body, dict) else None
    if not isinstance(found, kind) or not found and kind is str \
            or kind is list and not all(isinstance(row, dict) for row in found):
        raise MekoError(f"{tool} gave an answer in an unexpected form")
    return found


def signals(events: list[dict]) -> list[dict]:
    """Oldest first. Times are minutes before the case's latest event (no chat time is stored)."""
    last = max((e["occurred_at"] for e in events if e["occurred_at"]), default=None)
    return [{"id": e["id"], "type": e["type"], "minutes_before_chat":
             e["minutes_before_chat"] if e["minutes_before_chat"] is not None
             else int((last - e["occurred_at"]).total_seconds() // 60)} for e in events]


def _ids(rows) -> list[tuple]:
    return [(e["id"], e["type"], float(e["minutes_before_chat"])) for e in rows]


def same_events(conn, case_id: str, events) -> bool:
    """Are these the bank's own account events for this case?"""
    return _ids(events) == _ids(signals(store.events(conn, case_id)))


def same_checks(conn, case_id: str, meta: dict) -> bool:
    """The same question asked, the same answers. The bank may not know yet whether the first one was passed."""
    case, later = store.case(conn, case_id), store.follow_ups(conn, case_id)
    return meta.get("check_question", case["check_question"]) == case["check_question"] \
        and (None in (meta["passed_check"], case["passed_check"]) or meta["passed_check"] == case["passed_check"]) \
        and [(f["question"], f["passed"]) for f in meta.get("follow_ups", ())] == \
            [(f["question"], f["passed"]) for f in later]


def same_summary(conn, case_id: str, summary) -> bool:
    """Is this a summary the app itself saved for this case? Gemini reads it, so nobody else may write it."""
    saved = {r["text"] for r in conn.execute("SELECT text FROM gemini_results WHERE purpose = 'summary' AND "
                                             "subject_id = %s", (case_id,))} | {library.summaries().get(case_id)}
    return summary in saved


def agrees(meta) -> bool:
    """Does what Meko holds about a finished case match the bank's own record of it?"""
    if not isinstance(meta, dict) or meta.get("kind") != "past_case" or \
            not all(k in meta for k in ("events", "passed_check", "summary")):
        return False
    case_id = str(meta.get("case_id"))
    with db.connect() as conn:
        known = conn.execute("SELECT outcome, incident FROM past_case_outcomes WHERE case_id = %s",
                             (case_id,)).fetchone()
        return known == {"outcome": meta.get("outcome"), "incident": meta.get("incident")} \
            and same_events(conn, case_id, meta["events"]) and same_checks(conn, case_id, meta) \
            and same_summary(conn, case_id, meta["summary"])


class NeedsReading(Exception):
    """A finished case whose chat could not be read is never published. The run stops and names it."""

    def __init__(self, case_id: str):
        super().__init__(f"{case_id} needs its chat read again. It was not published and nothing after it ran.")
        self.case_id = case_id


@dataclass
class Run:
    agent_id: str
    case_id: str | None
    meko: object
    packs: dict                        # datapack id for signals, finished, lessons, traces
    conversation_id: str | None = None
    message_id: str | None = None
    steps: list[str] = field(default_factory=list)
    memories: list[tuple] = field(default_factory=list)
    run_row: int | None = None

    def step(self, text: str) -> None:
        self.steps.append(text)
        print(f"    [{self.agent_id}] {text}")

    async def open(self) -> None:
        made = await self.meko.call("conversation_create", {
            "agent_id": self.agent_id, "datapack_id": self.packs["traces"],
            "title": f"{self.agent_id} {self.case_id or ''}".strip()})
        self.conversation_id = _part(made, "id", str, "conversation_create")
        self.step(f"Meko conversation {self.conversation_id}")

    async def add_memory(self, role: str, kind: str, subject_id: str, text: str, metadata: str) -> str:
        made = await self.meko.call("memory_add", {
            "text": text, "metadata": metadata, "conversation_id": self.conversation_id,
            "agent_id": self.agent_id, "datapack_id": self.packs[role]})
        added = [r for r in _part(made, "results", list, "memory_add") if r.get("event") == "ADD" and r.get("id")]
        if len(added) != 1:
            raise MekoError(f"memory_add did not return one new id for {subject_id}")
        if added[0].get("memory") != text:
            self.step("WARNING: Meko stored different text from what was sent")
        self.memories.append((added[0]["id"], role, kind, subject_id))
        self.step(f"saved memory {added[0]['id']} to {role}: {kind} {subject_id}")
        return added[0]["id"]

    async def search(self, role: str, query: str, limit: int) -> list[dict]:
        self.step(f"memory_search in {role} (limit {limit}): {query}")
        return _part(await self.meko.call("memory_search", {
            "query": query, "conversation_id": self.conversation_id, "datapack_id": self.packs[role],
            "agent_id": self.agent_id, "limit": limit}), "results", list, "memory_search")

    async def closest_cases(self, query: str, limit: int, skip: str | None = None) -> list[dict]:
        """The closest finished cases, each once, best first. A case saved twice (a retry after a lost answer) would
        otherwise take two of the few places. A memory that does not agree with the bank's own record of that case
        is ignored: anyone who can write to the datapack could otherwise invent a finished case."""
        ask = limit + bool(skip)
        while True:
            hits, good, ignored = await self.search("finished", query, ask), {}, []
            for hit in hits:
                meta = hit["metadata"] if isinstance(hit.get("metadata"), dict) else {}
                case_id = meta.get("case_id")
                if not agrees(meta):
                    ignored.append(f"ignored memory {hit.get('id')}: it does not match the bank's record of a "
                                   "finished case")
                elif case_id in good:
                    ignored.append(f"ignored memory {hit.get('id')}: {case_id} was already found")
                elif case_id != skip:
                    good[case_id] = hit
            if len(good) >= limit or len(hits) < ask or ask >= MOST_HITS:
                for line in ignored:
                    self.step(line)
                return list(good.values())[:limit]
            ask = min(ask * 3, MOST_HITS)

    async def read_memory(self, role: str, memory_id: str) -> dict:
        found = await self.meko.call("memory_get_by_id", {
            "memory_id": memory_id, "conversation_id": self.conversation_id,
            "datapack_id": self.packs[role], "agent_id": self.agent_id})
        if not isinstance(found, dict):
            raise MekoError("memory_get_by_id gave an answer in an unexpected form")
        return found

    async def list_memories(self, role: str) -> list[dict]:
        """Every page of the datapack."""
        rows, page = [], 1
        while True:
            got = _part(await self.meko.call("memory_get_all", {
                "conversation_id": self.conversation_id, "datapack_id": self.packs[role],
                "agent_id": self.agent_id, "page": page, "page_size": 100}), "memories", list, "memory_get_all")
            rows += got
            if len(got) < 100:
                return rows
            page += 1

    async def save_trace(self, decided: str, why: str) -> None:
        """The user turn holds only the agent and case id: no labels, drafts or chats."""
        made = await self.meko.call("conversation_add_message", {
            "conversation_id": self.conversation_id, "agent_id": self.agent_id, "datapack_id": self.packs["traces"],
            "input": f"Run {self.agent_id} for {self.case_id or 'the finished cases'}.",
            "output": "\n".join([*self.steps, f"Decided: {decided}"]), "reasoning": why})
        self.message_id = made.get("message_id") if isinstance(made, dict) else None

    def record(self, conn, failure: str | None = None) -> None:
        self.run_row = conn.execute(
            "INSERT INTO agent_runs (agent_id, case_id, conversation_id, message_id, steps, failure) "
            "VALUES (%s, %s, %s, %s, %s, %s) RETURNING id",
            (self.agent_id, self.case_id, self.conversation_id, self.message_id, Jsonb(self.steps),
             failure)).fetchone()["id"]
        for meko_id, role, kind, subject_id in self.memories:
            conn.execute("INSERT INTO meko_memories (meko_id, role, kind, subject_id, run_id) "
                         "VALUES (%s, %s, %s, %s, %s)", (meko_id, role, kind, subject_id, self.run_row))
