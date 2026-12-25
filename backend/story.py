"""The whole sample story with live Meko and Gemini. It wipes and reloads the app database first.

    python backend/story.py --approve-as "Your Name"

--reuse-gemini replays saved Gemini answers for identical inputs (for a rerun when quota is short)."""
import argparse
import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from app import budget, db, llm, seed, service, store   # noqa: E402
from app.agents import account, conversation, datapacks, learning, playbook, review   # noqa: E402
from app.meko_client import MekoError, open_meko   # noqa: E402

ELENA, DANIEL, FRENCH, UNRELATED = "CASE-4417", "CASE-4423", "CASE-3105", "CASE-2968"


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


async def story(open_session, model, approver, post=None) -> list[tuple[str, dict]]:
    """Returns the open cases' results after each stage."""
    stages = []

    def stage(name):
        stages.append((name, show()))

    with db.connect() as conn:
        db.migrate(conn)
        seed.reset(conn, sample_lesson=False)
        past_ids = [p["id"] for p in store.past_cases(conn)]
        open_ids = [c["id"] for c in store.cases(conn, "open")]

    async with open_session() as meko:
        title("Datapacks and playbook")
        packs = await datapacks.create(meko)
        print(f"    playbook document key: {await playbook.upload(meko, packs, post)}")

        title("Past cases loaded")
        for case_id in past_ids:
            events = await account.run(meko, packs, case_id)
            finding = await conversation.run(meko, packs, model, case_id)
            await learning.publish_past_case(meko, packs, case_id, finding, events)

        title("Open cases read by the account and conversation agents")
        for case_id in open_ids:
            await account.run(meko, packs, case_id)
            await conversation.run(meko, packs, model, case_id)

        title("Lesson drafted")
        lesson_id = await learning.draft(meko, packs, model)
        print(f"  draft: {lesson_id or 'none'}")

    async def review_all(notice):
        for case_id in open_ids:
            async with open_session() as fresh:   # a new Meko session for every review
                await review.run(fresh, packs, model, case_id, notice)

    title("Review before approval")
    await review_all("nothing new")
    stage("before approval")

    title("Lesson approved")
    if not lesson_id:
        print("  There is no draft to approve.")
    elif name := approver(lesson_id):
        with db.connect() as conn:
            service.record_approval(conn, lesson_id, name)
        print(f"  {lesson_id} approved by {name}")
        async with open_session() as meko:
            await learning.publish_lesson(meko, packs, lesson_id)
    else:
        print("  Not approved.")

    title("Recheck")
    await review_all("something was published")
    stage("after approval")

    for name, past_id, enabled in (("French case switched off", FRENCH, False),
                                   ("Unrelated case switched off", UNRELATED, False),
                                   ("Extra check: French case back on, unrelated still off", FRENCH, True)):
        title(f"{name} ({past_id}); recalculated from saved evidence, no model call")
        with db.connect() as conn:
            service.switch_memory(conn, past_id, enabled)
        stage(name)
    return stages


def ask_person(lesson_id: str) -> str | None:
    answer = input(f"Approve {lesson_id}? Type your name to approve, or press Enter to refuse: ").strip()
    return answer or None


async def main() -> int:
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument("--approve-as", help="approve without prompting, under this name")
    args.add_argument("--reuse-gemini", action="store_true")
    options = args.parse_args()
    sys.stdout.reconfigure(encoding="utf-8", line_buffering=True)
    approver = (lambda _: options.approve_as) if options.approve_as else ask_person
    start = budget.used()
    code = 0
    try:
        await story(open_meko, llm.Gemini(options.reuse_gemini), approver)
    except (llm.QuotaExhausted, budget.LimitReached) as e:
        print(f"\nSTOPPED: {e}. Nothing after this point ran.")
        code = 2
    except MekoError as e:
        print(f"\nSTOPPED: {e}")
        code = 1
    end = budget.used()
    title("Calls")
    for key in end:
        print(f"  {key}: {end[key] - start[key]} this run, {end[key]} in total")
    return code


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
