"""Uploads the fraud playbook to the knowledge base and waits until it is indexed."""
import asyncio
import base64
import hashlib
import re
from pathlib import Path

import httpx

from ..meko_client import MekoError
from .base import Run

PLAYBOOK = Path(__file__).resolve().parents[2] / "playbook.md"


def asks(text: str) -> list[str]:
    """Every question that follows an 'Ask:', in order. Meko joins the lines of a passage, so 'Ask:' can stand
    anywhere in one. A question that was cut off, without its question mark, does not count."""
    return re.findall(r"(?<!\S)Ask:[ \t]*([^\s?][^\n?]*\?)", text)


def questions() -> list[str]:
    return asks(PLAYBOOK.read_text(encoding="utf-8"))


async def upload(meko, packs, post=None) -> str:
    agent = Run("nextcall_review", None, meko, packs)
    await agent.open()
    data = PLAYBOOK.read_bytes()
    ticket = await meko.call("knowledgebase_upload_document", {
        "filename": PLAYBOOK.name, "size": len(data), "content_hash": hashlib.sha256(data).hexdigest(),
        "conversation_id": agent.conversation_id, "datapack_id": packs["lessons"],
        "content_head_base64": base64.b64encode(data[:3072]).decode()})
    if not ticket.get("already_uploaded"):
        status = await (post or _post)(ticket["url"], ticket.get("fields") or {}, data)
        if status not in (200, 201, 204):
            raise MekoError(f"playbook upload was refused with status {status}")
    for _ in range(30):
        state = await meko.call("knowledgebase_document_status", {
            "document_key": ticket["key"], "conversation_id": agent.conversation_id, "datapack_id": packs["lessons"]})
        if state.get("state") == "completed":
            return ticket["key"]
        if state.get("state") == "failed":
            break
        print("    playbook indexing: pending")
        await asyncio.sleep(10)
    raise MekoError("the playbook was not indexed in time")


async def _post(url: str, fields: dict, data: bytes) -> int:
    async with httpx.AsyncClient(timeout=30) as http:
        return (await http.post(url, data=fields, files={"file": (PLAYBOOK.name, data)})).status_code
