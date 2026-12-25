"""Part A: does each Meko feature work? Throwaway data only, no promote, share or delete.
Run one step at a time:  python backend/checks/meko_check.py datapacks|memory|kb|conversation|artifact|learnings
Raw responses are saved to backend/.cache/meko_check.json (gitignored)."""
import asyncio, base64, hashlib, json, sys, time, uuid
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import httpx
from app.meko_client import open_meko

STATE = Path(__file__).resolve().parents[1] / ".cache" / "meko_check.json"
AGENT = "nextcall_check"


def load():
    return json.loads(STATE.read_text(encoding="utf-8")) if STATE.exists() else {}


def keep(state, label, value):
    state.setdefault("raw", {})[label] = value
    STATE.write_text(json.dumps(state, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"--- {label}: {json.dumps(value, ensure_ascii=False)[:900]}")
    return value


async def datapacks(m, s):
    cid = keep(s, "conversation_create (no datapack)", await m.call("conversation_create", {"agent_id": AGENT, "title": "check setup"}))["id"]
    s["mark"] = s.get("mark") or uuid.uuid4().hex[:6]
    for side in ("a", "b"):
        made = keep(s, f"datapack_create {side}", await m.call("datapack_create", {
            "name": f"nextcall-check-{s['mark']}-{side}", "conversation_id": cid, "description": "Throwaway check data."}))
        s[f"pack_{side}"] = made.get("datapack_id") or made.get("id")
    keep(s, "datapack_list", await m.call("datapack_list", {"conversation_id": cid, "query": "nextcall-check"}))


async def conv(m, pack, title):
    return (await m.call("conversation_create", {"agent_id": AGENT, "title": title, "datapack_id": pack}))["id"]


async def memory(m, s):
    pack = s["pack_a"]
    cid = await conv(m, pack, "check memory")
    base = "Past case {}. Outcome: confirmed. Customer said the old phone screen broke. Events: device_registered, password_reset, payee_added."
    for case in ("CHECK-1", "CHECK-2"):   # two nearly identical memories: does Meko merge or rewrite them?
        s[f"text_{case}"] = base.format(case)
        keep(s, f"memory_add {case}", await m.call("memory_add", {
            "text": base.format(case), "conversation_id": cid, "agent_id": AGENT, "datapack_id": pack,
            "metadata": json.dumps({"kind": "check", "case_id": case, "events": ["device_registered", "password_reset"], "passed": True})}))
    keep(s, "memory_get_all", await m.call("memory_get_all", {"conversation_id": cid, "datapack_id": pack, "page_size": 20}))
    for attempt in range(6):
        found = await m.call("memory_search", {"query": "broken phone screen takeover", "conversation_id": cid, "datapack_id": pack, "limit": 5, "agent_id": AGENT})
        if found.get("results"):
            break
        await asyncio.sleep(10)
    keep(s, f"memory_search (pack a, attempt {attempt + 1})", found)
    if found.get("results"):
        keep(s, "memory_get_by_id", await m.call("memory_get_by_id", {"memory_id": found["results"][0]["id"], "conversation_id": cid, "datapack_id": pack}))
    other = await conv(m, s["pack_b"], "check isolation")
    keep(s, "memory_search (pack b, should not see pack a)", await m.call("memory_search", {"query": "broken phone screen takeover", "conversation_id": other, "datapack_id": s["pack_b"], "limit": 5}))


async def kb(m, s):
    pack = s["pack_b"]
    cid = await conv(m, pack, "check knowledge base")
    data = b"# Throwaway note\n\n## Delivery questions\nFor a new bicycle delivery, ask which colour the bicycle is.\n"
    ticket = await m.call("knowledgebase_upload_document", {
        "filename": "check-note.md", "size": len(data), "content_hash": hashlib.sha256(data).hexdigest(),
        "conversation_id": cid, "datapack_id": pack, "content_head_base64": base64.b64encode(data[:3072]).decode()})
    shown = {k: ("<hidden: presigned>" if k in ("url", "fields", "upload_url", "presigned_url", "headers") else v) for k, v in ticket.items()}
    keep(s, "knowledgebase_upload_document (presigned parts hidden)", shown)
    url = ticket.get("url") or ticket.get("upload_url") or ticket.get("presigned_url")
    async with httpx.AsyncClient(timeout=30) as http:
        sent = await http.post(url, data=ticket.get("fields") or {}, files={"file": ("check-note.md", data)})
    keep(s, "upload POST status", sent.status_code)
    for _ in range(24):
        status = await m.call("knowledgebase_document_status", {"document_key": ticket["key"], "conversation_id": cid, "datapack_id": pack})
        if str(status.get("state", "")).lower() in ("indexed", "completed", "ready", "failed", "error"):
            break
        await asyncio.sleep(10)
    keep(s, "knowledgebase_document_status", status)
    keep(s, "knowledgebase_search", await m.call("knowledgebase_search", {"query": "what to ask about a bicycle delivery", "conversation_id": cid, "datapack_id": pack, "limit": 3}))


async def conversation(m, s):
    pack = s["pack_a"]
    cid = await conv(m, pack, "check trace")
    keep(s, "conversation_add_message", await m.call("conversation_add_message", {
        "conversation_id": cid, "agent_id": AGENT, "datapack_id": pack, "input": "Check step for throwaway case CHECK-1.",
        "output": "Done.", "reasoning": "Testing that reasoning is stored.", "plan": ["Write one turn.", "Read it back."]}))
    for attempt in range(6):
        got = await m.call("conversation_get", {"conversation_id": cid, "include_messages": True, "datapack_id": pack, "agent_id": AGENT})
        if got.get("messages"):
            break
        await asyncio.sleep(10)
    keep(s, f"conversation_get (attempt {attempt + 1})", got)


async def artifact(m, s):
    """Uses the check datapack of the earlier steps. Answers: what does artifact_put return, and is the file the same?"""
    pack = s["pack_a"]
    cid, data = await conv(m, pack, "check artifact"), "# Throwaway report\n\nÉté, 新手机.\n".encode()
    keep(s, "artifact_put", await m.call("artifact_put", {
        "filename": "check-report.md", "content_base64": base64.b64encode(data).decode(), "content_type": "text/markdown",
        "conversation_id": cid, "datapack_id": pack, "agent_id": AGENT}))
    got = keep(s, "artifact_get", await m.call("artifact_get", {
        "content_hash": hashlib.sha256(data).hexdigest(), "conversation_id": cid, "datapack_id": pack}))
    print("same bytes back:", base64.b64decode(got.get("content_base64") or "") == data)


async def learnings(m, s):
    """Self-learning counts only context_search. One search, then what the datapack's Self-learning tab says."""
    pack = s["pack_a"]
    cid = await conv(m, pack, "check learnings")
    keep(s, "context_search", await m.call("context_search", {
        "query": "which question to ask about a cracked phone", "conversation_id": cid, "datapack_id": pack, "limit": 3}))
    keep(s, "selflearning_status", await m.call("selflearning_status", {"datapack_id": pack, "conversation_id": cid}))


async def main(step):
    state = load()
    async with open_meko() as m:
        await {"datapacks": datapacks, "memory": memory, "kb": kb, "conversation": conversation,
               "artifact": artifact, "learnings": learnings}[step](m, state)


if __name__ == "__main__":
    asyncio.run(main(sys.argv[1]))
