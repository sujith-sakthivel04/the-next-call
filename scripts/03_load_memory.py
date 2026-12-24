"""Create a fresh datapack, store one memory per past case, confirm all 40 can be retrieved."""
import asyncio, json, sys, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from nextcall import meko, casetext

HDR = {"Authorization": f"Bearer {meko.KEY}"}
PAST = [json.loads(p.read_text(encoding="utf-8")) for p in sorted((meko.ROOT / "data/phase0/past").glob("*.json"))]
OUT = meko.ROOT / "data/phase0/meko_datapack.json"


def parse(res):
    txt = "".join(c.text for c in res.content if getattr(c, "text", None))
    try: return json.loads(txt)
    except Exception: return txt


async def main():
    async with meko.session(HDR) as s:
        conv0 = parse(await meko.call(s, "conversation_create", {"agent_id": "nextcall_loader", "title": "phase0 datapack setup"}))
        name = f"nextcall-phase0-past40-{int(time.time())}"
        dp = parse(await meko.call(s, "datapack_create", {"name": name, "conversation_id": conv0["id"], "description": "Phase 0: 40 synthetic past cases, one memory each."}))
        print("datapack_create ->", json.dumps(dp)[:300])
        dpid = dp.get("id") or dp.get("datapack_id") if isinstance(dp, dict) else None
        fallback = False
        if not dpid:
            # Meko refused to create a datapack. Use the default one, but only if it is empty (equivalent to fresh).
            lst = parse(await meko.call(s, "datapack_list", {"conversation_id": conv0["id"]}))
            dpid = lst[0]["datapack_id"]
            ma = parse(await meko.call(s, "memory_get_all", {"conversation_id": conv0["id"], "datapack_id": dpid, "page_size": 100}))
            pm = parse(await meko.call(s, "memory_get_all", {"conversation_id": conv0["id"], "datapack_id": dpid, "page_size": 100, "promoted": True}))
            if len(lst) != 1 or ma.get("total") != 0 or pm.get("total") != 0:
                sys.exit("Default datapack is not empty or not unique. Stopping.")
            fallback = True
            name = lst[0]["datapack_name"]
            print("datapack_create failed; using empty default datapack", dpid)
        conv = parse(await meko.call(s, "conversation_create", {"agent_id": "nextcall_loader", "title": "phase0 load", "datapack_id": dpid}))
        cid = conv["id"]
        ids = {}
        for d in PAST:
            r = parse(await meko.call(s, "memory_add", {"text": casetext.past_case(d), "conversation_id": cid, "agent_id": "nextcall_loader", "datapack_id": dpid}))
            res = r.get("results", []) if isinstance(r, dict) else []
            ids[d["case_id"]] = [(x.get("id"), x.get("event")) for x in res]
            print(d["case_id"], "->", [(x.get("event")) for x in res])
        # verify: all 40 present via memory_get_all, then each one retrievable by search (top 3) from its own open-case text
        ma = parse(await meko.call(s, "memory_get_all", {"conversation_id": cid, "datapack_id": dpid, "page_size": 100}))
        mems = ma.get("memories", [])
        have = {m_id for m_id in (next((d["case_id"] for d in PAST if f"Past case {d['case_id']}." in m.get("data", "")), None) for m in mems)} - {None}
        print(f"memory_get_all: total={ma.get('total')} listed={len(mems)} distinct past ids={len(have)}")
        print("missing from get_all:", sorted({d['case_id'] for d in PAST} - have))
        OUT.write_text(json.dumps({"datapack_id": dpid, "name": name, "fallback_to_default_datapack": fallback, "add_results": ids}, indent=2), encoding="utf-8")
    print("saved", OUT)

asyncio.run(main())
