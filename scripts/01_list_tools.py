"""Phase 0 step 1: connect to Meko, list live tools, save real schemas."""
import asyncio, json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from nextcall import meko

OUT = meko.ROOT / "docs" / "meko-tools.json"


async def main():
    if not meko.KEY:
        sys.exit("MEKO_API_KEY is empty. Put it in .env (see .env.example).")
    last = None
    for h in meko.header_variants():
        name = next(iter(h))
        try:
            async with meko.session(h) as s:
                tools = (await s.list_tools()).tools
            print(f"Connected with header '{name}'. {len(tools)} tools.")
            OUT.write_text(json.dumps(
                {"url": meko.URL, "auth_header": name, "tools": [t.model_dump(mode="json") for t in tools]},
                indent=2), encoding="utf-8")
            for t in tools:
                d = t.model_dump(mode="json")
                sch = d.get("input_schema") or d.get("inputSchema") or {}
                print(" -", t.name, list(sch.get("properties", {}).keys()))
            print("Saved", OUT)
            return
        except BaseException as e:  # noqa
            last = e
            print(f"Header '{name}' failed: {type(e).__name__}: {e}")
    sys.exit(f"All header variants failed. Last: {last!r}")

asyncio.run(main())
