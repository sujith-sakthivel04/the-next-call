"""Saves four existing, empty Meko datapacks as the ones every run uses.

    python backend/use_datapacks.py signals=<id> finished=<id> lessons=<id> traces=<id>"""
import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from app import db, store   # noqa: E402
from app.agents import datapacks   # noqa: E402
from app.meko_client import MekoError, open_meko   # noqa: E402


async def save(open_session, packs: dict) -> None:
    if set(packs) != set(datapacks.ROLES) or len(set(packs.values())) != 4:
        raise MekoError("give four different ids: signals, finished, lessons and traces")
    with db.connect() as conn:
        db.migrate(conn)
    async with open_session() as meko:
        setup = await meko.call("conversation_create", {"agent_id": "nextcall_setup", "title": "choose datapacks",
                                                        "datapack_id": packs["traces"]})
        listed = await meko.call("datapack_list", {"conversation_id": setup["id"]})
        names = {p["datapack_id"]: p["datapack_name"] for p in listed}
        await datapacks.check_empty(meko, packs)
    with db.connect() as conn:
        conn.execute("DELETE FROM meko_datapacks")
        for role, pack in packs.items():
            conn.execute("INSERT INTO meko_datapacks (role, datapack_id, name) VALUES (%s, %s, %s)",
                         (role, pack, names[pack]))
            print(f"    saved {role}: {names[pack]} ({pack})")


if __name__ == "__main__":
    try:
        asyncio.run(save(open_meko, dict(a.split("=", 1) for a in sys.argv[1:])))
    except MekoError as e:
        sys.exit(f"STOPPED: {e}")
