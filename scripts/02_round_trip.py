"""Phase 0 step 2: session A writes a memory, a different session B finds it.
Two separate MCP connections, two conversations, two agent_ids. Cleans up after itself."""
import asyncio, json, sys, time, uuid
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from nextcall import meko

HDR = {"Authorization": f"Bearer {meko.KEY}"}
MARK = f"zebra-{uuid.uuid4().hex[:6]}"
TEXT = f"Synthetic test note {MARK}: customers who answered 'yes, my phone' in the coached test group were later confirmed as takeovers."


def parse(res):
    txt = "".join(c.text for c in res.content if getattr(c, "text", None))
    try: return json.loads(txt)
    except Exception: return txt


async def main():
    out = {"marker": MARK}
    async with meko.session(HDR) as a:
        conv_a = parse(await meko.call(a, "conversation_create", {"agent_id": "nextcall_writer", "title": "phase0 round trip writer"}))
        print("A conversation_create ->", conv_a)
        cid_a = conv_a["id"] if isinstance(conv_a, dict) and "id" in conv_a else conv_a.get("conversation_id")
        added = parse(await meko.call(a, "memory_add", {"text": TEXT, "conversation_id": cid_a, "agent_id": "nextcall_writer"}))
        print("A memory_add ->", json.dumps(added)[:600])
        out["added"] = added
    t0 = time.time(); found = None; polls = 0
    async with meko.session(HDR) as b:   # fresh connection, fresh conversation, different agent_id
        conv_b = parse(await meko.call(b, "conversation_create", {"agent_id": "nextcall_reader", "title": "phase0 round trip reader"}))
        cid_b = conv_b["id"] if isinstance(conv_b, dict) and "id" in conv_b else conv_b.get("conversation_id")
        while time.time() - t0 < 90:
            polls += 1
            r = parse(await meko.call(b, "memory_search", {"query": "which customers were confirmed as takeovers after answering yes my phone", "conversation_id": cid_b, "agent_id": "nextcall_reader", "limit": 5}))
            hits = r.get("results", []) if isinstance(r, dict) else []
            found = next((h for h in hits if MARK in json.dumps(h)), None)
            print(f"B poll {polls} at {time.time()-t0:.1f}s: {len(hits)} hits, marker found={bool(found)}")
            if found: break
            await asyncio.sleep(5)
        print("B result ->", json.dumps(found, ensure_ascii=False)[:600] if found else r)
        if found:   # clean up the test memory
            mid = found.get("id")
            print("cleanup ->", json.dumps(parse(await meko.call(b, "memory_delete_by_id", {"memory_id": mid, "conversation_id": cid_b, "agent_id": "nextcall_writer"})))[:300])
    print("ROUND TRIP", "PASS" if found else "FAIL", f"(searches: {polls}, seconds to find: {time.time()-t0:.1f})")

asyncio.run(main())
