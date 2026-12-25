"""The four datapacks. Their ids are saved in the app database and reused by every later run, because the
free plan limits how many can exist. Nothing is ever deleted, so a run only starts when all four are empty."""
import time

from .. import db, store
from ..meko_client import MekoError

ROLES = {"signals": ("nextcall-signals", "Raw findings from the account and conversation agents."),
         "finished": ("nextcall-finished", "Finished past cases, with synthetic library cases."),
         "lessons": ("nextcall-lessons", "Approved lessons and the fraud playbook."),
         "traces": ("nextcall-traces", "What each agent run did. Meko's own notes stay here.")}


async def create(meko) -> dict:
    setup = await meko.call("conversation_create", {"agent_id": "nextcall_setup", "title": "datapack setup"})
    packs = {}
    for role, (base, description) in ROLES.items():
        listed = await meko.call("datapack_list", {"conversation_id": setup["id"], "query": base})
        taken = {p["datapack_name"] for p in listed}
        name = base if base not in taken else f"{base}-{int(time.time())}"
        made = await meko.call("datapack_create", {"name": name, "conversation_id": setup["id"],
                                                   "description": description})
        packs[role] = made["datapack_id"]
        with db.connect() as conn:
            conn.execute("INSERT INTO meko_datapacks (role, datapack_id, name) VALUES (%s, %s, %s)",
                         (role, packs[role], name))
        print(f"    datapack {name}: {packs[role]}")
    return packs


async def ensure(meko) -> dict:
    """The saved four, or four new ones if none are saved."""
    with db.connect() as conn:
        saved = store.datapacks(conn)
    if not saved:
        return await create(meko)
    if set(saved) != set(ROLES):
        raise MekoError(f"only some datapacks are saved ({sorted(saved)}); run backend/use_datapacks.py")
    return saved


async def check_empty(meko, packs: dict) -> None:
    """Lists each datapack with memory_get_all. Raises unless all hold 0 memories."""
    setup = await meko.call("conversation_create", {"agent_id": "nextcall_setup", "title": "empty check",
                                                    "datapack_id": packs["traces"]})
    full = []
    for role in ROLES:
        got = await meko.call("memory_get_all", {"conversation_id": setup["id"], "datapack_id": packs[role],
                                                 "page_size": 100})
        total = got.get("total")
        print(f"    {role:8} {packs[role]}: {total} memories")
        if total != 0:
            full.append(role)
    if full:
        raise MekoError(f"not empty: {', '.join(full)}. Nothing was loaded.")
