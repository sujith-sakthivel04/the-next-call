"""Stand-ins for Meko and Gemini. Response shapes and Gemini answers come from tests/recorded."""
import copy
import json
from contextlib import asynccontextmanager
from pathlib import Path
from types import SimpleNamespace

from app.meko_client import MekoError   # first: makes nextcall importable
from nextcall import compare, summarize

HERE = Path(__file__).parent
MEKO = json.loads((HERE / "recorded" / "meko.json").read_text(encoding="utf-8"))
GEMINI = json.loads((HERE / "recorded" / "gemini.json").read_text(encoding="utf-8"))
SAMPLE = json.loads((HERE.parent / "app" / "sample_data.json").read_text(encoding="utf-8"))


class FakeMeko:
    """Behaves as the live checks showed: text stored as sent, metadata on get-by-id and search."""

    def __init__(self, fail: str | None = None):
        self.fail = fail                      # name of a tool that should fail
        self.calls, self.memories, self.conversations, self.count = [], {}, [], 0

    def _id(self, kind):
        self.count += 1
        return f"test-{kind}-{self.count}"

    def _reply(self, tool, **changes):
        return {**copy.deepcopy(MEKO.get(tool, {})), **changes}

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
            return self._reply(tool, datapack_id=self._id("pack"), name=args["name"])
        if tool == "memory_add":
            memory_id = self._id("memory")
            self.memories[memory_id] = {"pack": args["datapack_id"], "text": args["text"],
                                        "metadata": json.loads(args["metadata"])}
            return {"results": [{**MEKO[tool]["results"][0], "id": memory_id, "memory": args["text"]}]}
        if tool == "memory_get_all":
            rows = [{"id": i, "data": m["text"]} for i, m in self.memories.items() if m["pack"] == args["datapack_id"]]
            start = (args.get("page", 1) - 1) * args["page_size"]
            return {"memories": rows[start:start + args["page_size"]]}
        if tool == "memory_get_by_id":
            m = self.memories[args["memory_id"]]
            return self._reply(tool, id=args["memory_id"], memory=m["text"], metadata=m["metadata"])
        if tool == "memory_search":
            return {"results": [{"id": i, "memory": m["text"], "metadata": m["metadata"]}
                                for i, m in self.memories.items() if m["pack"] == args["datapack_id"]]}
        if tool == "conversation_add_message":
            return self._reply(tool, message_id=self._id("message"))
        if tool == "knowledgebase_upload_document":
            return {"already_uploaded": True, "key": "test-document"}
        if tool == "knowledgebase_document_status":
            return self._reply(tool)
        if tool == "knowledgebase_search":
            text = (HERE.parent / "playbook.md").read_text(encoding="utf-8")
            hit = MEKO[tool]["results"][0]
            return {"results": [{**hit, "chunk_text": text[text.index("## The phone itself"):]}]}
        raise AssertionError(f"unexpected tool {tool}")

    @asynccontextmanager
    async def session(self):
        yield self


class FakeGemini:
    """The google client's shape, answering from the recorded file."""

    def __init__(self, fail: bool = False, chat_override: dict | None = None):
        self.fail, self.override, self.models = fail, chat_override or {}, self

    def _case_in(self, contents):
        for case in SAMPLE["open_cases"] + SAMPLE["past_cases"]:
            if next(m["text"] for m in case["chat"] if m["sender"] == "customer") in contents:
                return case["id"]
        raise AssertionError("unknown chat")

    def generate_content(self, model, contents, config):
        if self.fail:
            raise ValueError("test failure")
        system = config.system_instruction
        if system == compare.SYSTEM[2]:
            open_summary = contents.split("OPEN CASE\n")[1].split("\n\nPAST CASES")[0]
            open_id = next(k for k, v in GEMINI["summary"].items() if v == open_summary)
            past = [line[1:line.index("]")] for line in contents.split("PAST CASES\n")[1].split("\n")
                    if line.startswith("[CASE")]
            text = json.dumps([GEMINI["compare"][f"{open_id}>{p}"] for p in past])
        elif system == summarize.PROMPT:
            text = GEMINI["summary"][self._case_in(contents)]
        else:
            case_id = self._case_in(contents)
            text = self.override.get(case_id, GEMINI["chat"][case_id])
        return SimpleNamespace(text=text, model_version=model,
                               usage_metadata=SimpleNamespace(prompt_token_count=0, candidates_token_count=0))
