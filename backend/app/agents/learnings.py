"""Meko's own view of how well the playbook search does. Only its numbers and the titles of its to-do list are kept.
They are shown to people and never given to a model or followed."""
from psycopg.types.json import Jsonb

from .. import db
from ..meko_client import MekoError


def checked(body) -> dict:
    """The parts we show, each of the expected kind."""
    try:
        quality, bands = body["quality"], body["breakdown"]["by_band"]
        found = {"searches": quality["searches"], "strong": quality["high"], "quality_pct": quality["pct"],
                 "bands": {b: bands[b] for b in ("high", "mid", "low")},
                 "to_do": [str(t["title"])[:200] for t in body["todos"] if t["state"] == "todo"][:10],
                 "since": str(body["window"]["from"])[:40]}
        numbers = [found["searches"], found["strong"], *found["bands"].values()]
        if any(type(n) is not int for n in numbers) or not isinstance(found["quality_pct"], int | float | None):
            raise TypeError
    except (KeyError, TypeError):
        raise MekoError("selflearning_status gave an answer in an unexpected form") from None
    return found


async def read(meko, packs) -> dict:
    setup = await meko.call("conversation_create", {"agent_id": "nextcall_setup", "title": "learnings",
                                                    "datapack_id": packs["traces"]})
    found = checked(await meko.call("selflearning_status", {"datapack_id": packs["lessons"],
                                                            "conversation_id": setup["id"]}))
    with db.connect() as conn:
        conn.execute("INSERT INTO meko_learnings (status) VALUES (%s)", (Jsonb(found),))
    return found
