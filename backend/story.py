"""The whole sample story with live Meko and Gemini. It wipes and reloads the app database first.

    python backend/story.py --approve-as "Your Name"

or, to approve the lesson on the screen yourself:

    python backend/story.py --new-database --stop-at-draft
    python backend/live_server.py --name "Your Name"
    python backend/story.py --finish

--reuse-gemini replays saved Gemini answers for identical inputs (for a rerun when quota is short)."""
import argparse
import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from app import budget, db, llm, seed, service, store, workflow   # noqa: E402
from app.agents import account, conversation, datapacks, learning, loader, playbook   # noqa: E402
from app.agents.base import NeedsReading   # noqa: E402
from app.meko_client import MekoError, open_meko   # noqa: E402

ELENA, DANIEL, FRENCH, UNRELATED = "CASE-4417", "CASE-4423", "CASE-3105", "CASE-2968"
NEWLY_CONFIRMED = "CASE-3587"


def title(text: str) -> None:
    print(f"\n=== {text}")


def show() -> dict:
    with db.connect() as conn:
        latest = {row["id"]: (row["name"], store.decisions(conn, row["id"])[-1]) for row in store.cases(conn, "open")}
    for case_id, (name, d) in latest.items():
        print(f"  {name} ({case_id}): {d['result']}\n      why: {d['reason']}")
        print(f"      decision {d['id']}, conversation {d['conversation_id']}, memories {d['memory_ids']}")
        if d["playbook"]:
            print(f"      suggested question: {d['playbook']['question']}\n      from passage {d['playbook']['chunk_id']} "
                  f"of document {d['playbook']['document_id']}")
    return {case_id: d["result"] for case_id, (_, d) in latest.items()}


async def load_past(meko, packs, model, post=None, wait: float = 15, leave_out=frozenset()) -> None:
    """The playbook, the sample past cases and the library."""
    title("Playbook")
    print(f"    playbook document key: {await playbook.upload(meko, packs, post)}")

    title("Past cases loaded: sample cases, then 80 synthetic library cases")
    with db.connect() as conn:
        sample_past = [p["id"] for p in store.past_cases(conn) if p["is_sample"]]
    for case_id in sample_past:
        if case_id not in leave_out:
            await account.run(meko, packs, case_id)
            finding = await conversation.run(meko, packs, model, case_id)
            await learning.publish_past_case(meko, packs, case_id, finding)
    await loader.load_library(meko, packs)
    await asyncio.sleep(wait)          # indexing can lag; the final test waited the same


async def story(open_session, model, approver, post=None, wait: float = 15) -> list[tuple[str, dict]]:
    """Returns the open cases' results after each stage."""
    stages = []

    def stage(name):
        stages.append((name, show()))

    with db.connect() as conn:
        db.migrate(conn)

    title("Datapacks: each must be empty before anything is loaded")
    async with open_session() as meko:
        packs = await datapacks.ensure(meko)
        await datapacks.check_empty(meko, packs)

    with db.connect() as conn:
        seed.reset(conn)
        open_ids = [c["id"] for c in store.cases(conn, "open")]

    async with open_session() as meko:
        await load_past(meko, packs, model, post, wait, leave_out={NEWLY_CONFIRMED})

        title("Open cases read by the account and conversation agents")
        for case_id in open_ids:
            await account.run(meko, packs, case_id)
            await conversation.run(meko, packs, model, case_id)

    title("Review before approval")
    await workflow.review_open_cases(open_session, model, "nothing new")
    stage("before approval")

    await from_confirmation(open_session, model, approver, packs, stage)
    return stages


async def confirm(open_session, model, packs) -> str | None:
    """The newly confirmed case is read, shared and learned from. Returns the drafted lesson."""
    title(f"{NEWLY_CONFIRMED} is newly confirmed: the learning agent runs")
    async with open_session() as meko:
        with db.connect() as conn:
            saved = store.memory_of(conn, "account_signals", NEWLY_CONFIRMED)
        if not saved:
            await account.run(meko, packs, NEWLY_CONFIRMED)
        finding = await conversation.run(meko, packs, model, NEWLY_CONFIRMED)
        drafts = await learning.confirmed(meko, packs, model, NEWLY_CONFIRMED, finding)
    lesson_id = drafts[0] if drafts else None      # the sample case was asked one question: at most one draft
    print(f"  draft: {lesson_id or 'none'}")
    return lesson_id


async def from_confirmation(open_session, model, approver, packs, stage) -> None:
    """Everything from the newly confirmed case onwards."""
    lesson_id = await confirm(open_session, model, packs)
    if approver is None:
        title("STOPPED AT THE DRAFT, for a person to approve it on the screen" if lesson_id else "There is no draft")
        return

    title("Lesson approved, published and rechecked")
    name = lesson_id and approver(lesson_id)
    if not name:
        print("  Nothing approved." if lesson_id else "  There is no draft to approve.")
        await workflow.review_open_cases(open_session, model, "nothing new")
    else:
        print(f"  {lesson_id} approved by {name}")
        await workflow.approve_and_publish(open_session, model, lesson_id, name)
    stage("after approval")

    for label, past_id, enabled in (("French case switched off", FRENCH, False),
                                    ("Unrelated case switched off", UNRELATED, False),
                                    ("Extra check: French case back on, unrelated still off", FRENCH, True)):
        title(f"{label} ({past_id}); recalculated from saved evidence, no model call")
        with db.connect() as conn:
            service.switch_memory(conn, past_id, enabled)
        stage(label)


async def resume(open_session, model, approver) -> list[tuple[str, dict]]:
    """Carries on from the newly confirmed case with the records and datapacks as they are. Not a clean run."""
    stages = []

    def stage(name):
        stages.append((name, show()))

    with db.connect() as conn:
        db.migrate(conn)
        packs = store.datapacks(conn)
        if not packs or store.lesson_ids(conn):
            raise MekoError("nothing to resume: there are no saved datapacks, or a lesson already exists")
    title("RESUMED RUN, not a clean run: past and open cases were loaded by an earlier run")
    stage("as left by the earlier run")
    await from_confirmation(open_session, model, approver, packs, stage)
    return stages


async def finish(open_session, model) -> bool:
    """After a person approved the lesson on the screen: does again what failed, and asks Meko how its searches did."""
    with db.connect() as conn:
        unpublished = [a for i in store.lesson_ids(conn)
                       if (a := store.approval(conn, i)) and not store.memory_of(conn, "lesson", i)]
    for a in unpublished:
        title(f"Published again, because it failed before: {a['lesson_id']}, approved by {a['approved_by']}")
        await workflow.approve_and_publish(open_session, model, a["lesson_id"], a["approved_by"])
    with db.connect() as conn:
        published = [i for i in store.lesson_ids(conn) if store.memory_of(conn, "lesson", i)]
        failed = {c["id"] for c in store.cases(conn, "open")
                  if ((store.decisions(conn, c["id"])[-1]["inputs"] or {}).get("case") or {}).get("failure")}
        unsaved = [i for i in published if not store.report(conn, i)]
    if not published:
        print("No lesson is approved and published yet. Approve it on the screen first (backend/live_server.py).")
        return False
    if failed:
        title(f"Reviewed again, because it failed before: {sorted(failed)}")
        await workflow.review_open_cases(open_session, model, "a failed review", failed)
    for lesson_id in unsaved:
        await workflow.save_report(open_session, lesson_id)
    title("Meko's own view of the playbook searches")
    print(f"  {await workflow.save_learnings(open_session)}")
    title("After approval")
    show()
    return True


def ask_person(lesson_id: str) -> str | None:
    answer = input(f"Approve {lesson_id}? Type your name to approve, or press Enter to refuse: ").strip()
    return answer or None


async def main() -> int:
    args = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    args.add_argument("--approve-as", help="approve without prompting, under this name")
    args.add_argument("--reuse-gemini", action="store_true")
    args.add_argument("--resume", action="store_true", help="carry on from the newly confirmed case")
    args.add_argument("--gemini-limit", type=int, default=200, help="most Gemini calls for this run (200)")
    args.add_argument("--search-limit", type=int, default=100, help="most Meko searches for this run (100)")
    args.add_argument("--new-database", action="store_true", help="first make the database that DATABASE_URL names")
    args.add_argument("--stop-at-draft", action="store_true",
                      help="stop once a lesson is drafted, to approve it on the screen (backend/live_server.py)")
    args.add_argument("--finish", action="store_true", help="after that approval: complete the run and show it")
    args.add_argument("--erase-saved-run", action="store_true", help="wipe the run this database holds now")
    options = args.parse_args()
    if options.stop_at_draft and (options.approve_as or options.finish):
        args.error("--stop-at-draft leaves the approval to the screen, so it cannot go with --approve-as or --finish")
    if options.new_database and (options.resume or options.finish):
        args.error("--new-database starts a run, so it cannot go with --resume or --finish")
    try:
        if options.new_database:
            db.create(db.database_url())
        with db.connect() as conn:
            db.refuse_older(conn)
    except db.OlderRun as e:
        print(f"STOPPED: {e} Nothing was changed.")
        return 1
    if not options.resume and not options.finish and not options.erase_saved_run:
        try:
            with db.connect() as conn:
                seed.refuse_to_erase(conn)
        except seed.HoldsRun as e:
            print(f"{e} Back it up first (README, \"Keep a run\"), then add --erase-saved-run, or use another "
                  "database. Nothing was changed.")
            return 1
    sys.stdout.reconfigure(encoding="utf-8", line_buffering=True)
    approver = (lambda _: options.approve_as) if options.approve_as else ask_person
    if options.stop_at_draft:
        approver = None
    budget.start_step(options.gemini_limit, options.search_limit)
    start = budget.used()
    code = 0
    try:
        model = llm.Gemini(options.reuse_gemini)
        if options.finish:
            code = 0 if await finish(open_meko, model) else 1
        else:
            await (resume if options.resume else story)(open_meko, model, approver)
    except (llm.QuotaExhausted, budget.LimitReached) as e:
        print(f"\nSTOPPED: {e}. Nothing after this point ran.")
        code = 2
    except (MekoError, llm.GeminiError, NeedsReading, workflow.PublishFailed) as e:
        print(f"\nSTOPPED: {e}")
        code = 1
    end = budget.used()
    if options.resume:
        print("\nThis was a RESUMED run, not a clean one.")
    title("Calls")
    for key in end:
        print(f"  {key}: {end[key] - start[key]} this run, {end[key]} in total")
    return code


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
