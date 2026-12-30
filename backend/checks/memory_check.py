"""Do the finished cases, signals and lessons in Meko still match the bank's own records, as the review agent checks them?

    DATABASE_URL=...the database of a finished run... python backend/checks/memory_check.py

Only reads: the database connection refuses changes, and from Meko it uses memory_get_by_id alone (about 100 calls, no
searches, no new conversation, no Gemini). It prints ids and "matches" or "DIFFERS", never what a memory says."""
import asyncio
import os
import sys
from pathlib import Path

sys.path[:0] = [str(Path(__file__).resolve().parents[1]), str(Path(__file__).resolve().parents[2] / "src")]
os.environ["PGOPTIONS"] = "-c default_transaction_read_only=on"

from app import db, store                                        # noqa: E402
from app.agents.base import ODD, Run, agrees, same_events, same_summary    # noqa: E402
from app.agents.review import _as_approved                       # noqa: E402
from app.meko_client import MekoError, open_meko                 # noqa: E402


def matches(kind: str, subject: str, meta: dict) -> bool:
    if kind == "past_case":
        return agrees(meta) and meta["case_id"] == subject
    if kind == "lesson":
        return _as_approved(meta)
    with db.connect() as conn:
        return same_events(conn, subject, meta["events"]) if kind == "account_signals" \
            else bool(meta.get("steering")) or same_summary(conn, subject, meta["summary"])


async def main(open_session=open_meko) -> int:
    with db.connect() as conn:
        packs = store.datapacks(conn)
        rows = conn.execute("SELECT meko_id, role, kind, subject_id FROM meko_memories ORDER BY kind, subject_id").fetchall()
        talk = conn.execute("SELECT conversation_id FROM agent_runs WHERE conversation_id IS NOT NULL "
                            "ORDER BY id DESC LIMIT 1").fetchone()
    if not rows or not talk or not packs:
        print("This database holds no finished run.")
        return 1
    bad = 0
    async with open_session() as meko:
        agent = Run("nextcall_review", None, meko, packs, talk["conversation_id"])
        for row in rows:
            try:
                found = matches(row["kind"], row["subject_id"], (await agent.read_memory(row["role"], row["meko_id"]))["metadata"])
            except (MekoError, *ODD) as e:
                print(f"{row['kind']} {row['subject_id']}: could not be checked ({type(e).__name__})")
                found = False
            if not found:
                bad += 1
                print(f"{row['kind']} {row['subject_id']} ({row['meko_id']}): DIFFERS")
    print(f"{len(rows) - bad} of {len(rows)} memories match the bank's records.")
    return bool(bad)


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
