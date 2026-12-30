"""Stand-ins for Meko and Gemini. Response shapes and Gemini answers come from tests/recorded."""
import base64
import copy
import hashlib
import json
from contextlib import asynccontextmanager
from pathlib import Path
from types import SimpleNamespace

from app.meko_client import MekoError   # first: makes nextcall importable
from app.agents import conversation
from nextcall import compare, summarize

HERE = Path(__file__).parent
MEKO = json.loads((HERE / "recorded" / "meko.json").read_text(encoding="utf-8"))
GEMINI = json.loads((HERE / "recorded" / "gemini.json").read_text(encoding="utf-8"))
SAMPLE = json.loads((HERE.parent / "app" / "sample_data.json").read_text(encoding="utf-8"))
NEAREST = ["CASE-3105", "CASE-3587", "CASE-3790", "CASE-2968"]


class FakeMeko:
    """Behaves as the live checks showed: text stored as sent, metadata on get-by-id and search.
    Search order is not real ranking: finished cases come back in the order given by `nearest`."""

    def __init__(self, fail: str | None = None, nearest: list[str] | None = None):
        self.fail = fail                      # name of a tool that should fail
        self.nearest = nearest or list(NEAREST)
        self.calls, self.memories, self.conversations, self.count = [], {}, [], 0
        self.packs, self.artifacts = {}, {}
        self.context = True                   # whether context_search finds the playbook

    def _id(self, kind):
        self.count += 1
        return f"test-{kind}-{self.count}"

    def _reply(self, tool, **changes):
        return {**copy.deepcopy(MEKO.get(tool, {})), **changes}

    def in_pack(self, role):
        return {i: m for i, m in self.memories.items() if m["pack"] == self.packs[role]}

    def _rank(self, item):
        case_id = item[1]["metadata"].get("case_id")
        return self.nearest.index(case_id) if case_id in self.nearest else len(self.nearest)

    async def call(self, tool, args):
        self.calls.append((tool, args))
        if tool == self.fail:
            raise MekoError(f"{tool} failed: test")
        if tool == "conversation_create":
            self.conversations.append(self._id("conversation"))
            return self._reply(tool, id=self.conversations[-1])
        if tool == "datapack_list":
            return []
        if tool == "datapack_create":
            made = self._id("pack")
            self.packs[args["name"].split("-")[1]] = made
            return self._reply(tool, datapack_id=made, name=args["name"])
        if tool == "memory_add":
            memory_id = self._id("memory")
            self.memories[memory_id] = {"pack": args["datapack_id"], "text": args["text"],
                                        "metadata": json.loads(args["metadata"])}
            return {"results": [{**MEKO[tool]["results"][0], "id": memory_id, "memory": args["text"]}]}
        if tool == "memory_get_all":
            rows = [{"id": i, "data": m["text"]} for i, m in self.memories.items() if m["pack"] == args["datapack_id"]]
            start = (args.get("page", 1) - 1) * args["page_size"]
            return {"memories": rows[start:start + args["page_size"]], "total": len(rows)}
        if tool == "memory_get_by_id":
            if args["memory_id"] not in self.memories:
                raise MekoError("memory_get_by_id failed: no such memory")
            m = self.memories[args["memory_id"]]
            return self._reply(tool, id=args["memory_id"], memory=m["text"], metadata=m["metadata"])
        if tool == "memory_search":
            here = [(i, m) for i, m in self.memories.items() if m["pack"] == args["datapack_id"]]
            return {"results": [{"id": i, "memory": m["text"], "metadata": m["metadata"], "score": 0.5}
                                for i, m in sorted(here, key=self._rank)[:args["limit"]]]}
        if tool == "conversation_add_message":
            return self._reply(tool, message_id=self._id("message"))
        if tool == "knowledgebase_upload_document":
            return {"already_uploaded": True, "key": "test-document"}
        if tool == "knowledgebase_document_status":
            return self._reply(tool)
        if tool == "knowledgebase_search":
            # One passage for each section, its lines joined into one, as Meko returned them on 25 Dec.
            title, *sections = (HERE.parent / "playbook.md").read_text(encoding="utf-8").split("\n## ")
            title, hit = title.splitlines()[0].removeprefix("# "), MEKO[tool]["results"][0]
            passages = [(name, " ".join(lines.split())) for name, _, lines in (s.partition("\n") for s in sections)]
            return {"results": [{**hit, "id": f"test-chunk-{i}", "chunk_text": f"Section: {title} > {name}\n\n{text}"}
                                for i, (name, text) in enumerate(passages, 1)]}
        if tool == "context_search":          # shape seen live on 27 Dec; its playbook part was empty then
            hits = (await self.call("knowledgebase_search", args))["results"] if self.context else []
            return {"results": {"knowledge_base": hits, "memory": [], "conversation": {"hits": [], "thread": []}},
                    "match_quality": "high" if hits else "low", "agent_hint": "Test advice that must be ignored."}
        if tool == "selflearning_status":     # as seen live on 27 Dec
            return copy.deepcopy(MEKO[tool])
        if tool == "artifact_put":            # shape seen live on 27 Dec
            data = base64.b64decode(args["content_base64"])
            digest = hashlib.sha256(data).hexdigest()
            self.artifacts[digest] = {**args, "data": data}
            return {"artifact_id": self._id("artifact"), "content_hash": digest, "filename": args["filename"],
                    "content_type": args["content_type"], "size_bytes": len(data), "stored_in": "test"}
        if tool == "artifact_get":
            found = self.artifacts[args["content_hash"]]
            return {"content_base64": base64.b64encode(found["data"]).decode(), "filename": found["filename"]}
        raise AssertionError(f"unexpected tool {tool}")

    @asynccontextmanager
    async def session(self):
        yield self


class FakeGemini:
    """The google client's shape, answering from the saved file."""

    def __init__(self, fail: bool = False, chat_override: dict | None = None, compare_override: dict | None = None):
        self.fail, self.models = fail, self
        self.chats = chat_override or {}
        self.pairs = {**GEMINI["compare"], **(compare_override or {})}

    def _case_by_chat(self, contents):
        for case in SAMPLE["open_cases"] + SAMPLE["past_cases"]:
            if contents == conversation.numbered(case["chat"]):
                return case["id"]
        return None

    def generate_content(self, model, contents, config):
        if self.fail:
            raise ValueError("test failure")
        system = config.system_instruction
        if system == compare.SYSTEM[2]:
            open_summary = contents.split("OPEN CASE\n")[1].split("\n\nPAST CASES")[0]
            open_id = next(k for k, v in GEMINI["summary"].items() if v == open_summary)
            past = [line[1:line.index("]")] for line in contents.split("PAST CASES\n")[1].split("\n")
                    if line.startswith("[")]
            text = json.dumps([self.pairs.get(f"{open_id}>{p}", {"case_id": p, "same_reason": False, "why": "-"})
                               for p in past])
        elif system == summarize.PROMPT:
            case = next(c for c in SAMPLE["open_cases"] + SAMPLE["past_cases"]
                        if next(m["text"] for m in c["chat"] if m["sender"] == "customer") in contents)
            text = GEMINI["summary"][case["id"]]
        elif case_id := self._case_by_chat(contents):
            text = self.chats.get(case_id, GEMINI["chat"][case_id])
        else:                                 # a library chat
            text = self.chats.get("library", json.dumps(
                {"reason": "r", "check_message": None, "passed_check": True, "reason_message": None}))
        return SimpleNamespace(text=text, model_version=model,
                               usage_metadata=SimpleNamespace(prompt_token_count=0, candidates_token_count=0))


