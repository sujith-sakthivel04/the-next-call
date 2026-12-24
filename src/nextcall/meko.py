"""Thin Meko MCP client. Every call is counted in a local ledger."""
import json, os, time
from contextlib import asynccontextmanager
from pathlib import Path

from dotenv import load_dotenv
from mcp import ClientSession
from mcp.client.streamable_http import create_mcp_http_client, streamable_http_client

ROOT = Path(__file__).resolve().parents[2]
LEDGER = ROOT / "data" / "ledger.jsonl"
load_dotenv(ROOT / ".env")

URL = os.getenv("MEKO_MCP_URL", "https://mcp.mekodata.ai/mcp")
KEY = os.getenv("MEKO_API_KEY", "")
# Header name is unverified. Candidates are tried in order unless MEKO_AUTH_HEADER is set.
CANDIDATES = ["Authorization", "API_KEY", "X-API-Key"]


def header_variants() -> list[dict[str, str]]:
    names = [os.getenv("MEKO_AUTH_HEADER")] if os.getenv("MEKO_AUTH_HEADER") else CANDIDATES
    out = []
    for n in names:
        out.append({n: f"Bearer {KEY}" if n.lower() == "authorization" else KEY})
    return out


def log_call(name: str, args: dict | None, ok: bool, note: str = "") -> None:
    LEDGER.parent.mkdir(parents=True, exist_ok=True)
    rec = {"t": time.time(), "tool": name, "ok": ok, "note": note[:200]}
    with LEDGER.open("a", encoding="utf-8") as f:
        f.write(json.dumps(rec) + "\n")


@asynccontextmanager
async def session(headers: dict[str, str]):
    http = create_mcp_http_client(headers=headers)
    async with http:
        async with streamable_http_client(URL, http_client=http) as streams:
            read, write = streams[0], streams[1]
            async with ClientSession(read, write) as s:
                await s.initialize()
                yield s


async def call(s: ClientSession, name: str, args: dict):
    try:
        res = await s.call_tool(name, args)
        log_call(name, args, not res.is_error)
        return res
    except Exception as e:
        log_call(name, args, False, repr(e))
        raise
