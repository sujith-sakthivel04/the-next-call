"""Creates this run's four datapacks. Old ones are left alone (nothing is ever deleted), so a later
run adds a time suffix to get clean ones."""
import time

from .. import db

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
