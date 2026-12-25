"""Shared steps for the tests: run the agents against fakes up to a draft, or a published lesson."""
import asyncio

from app import db, llm, seed, store, workflow
from app.agents import account, conversation, datapacks, learning, loader

ELENA, DANIEL, NEW = "CASE-4417", "CASE-4423", "CASE-3587"


def run(coroutine):
    return asyncio.run(coroutine)


def fresh_database():
    with db.connect() as conn:
        db.migrate(conn)
        seed.reset(conn)
        conn.execute("DELETE FROM meko_datapacks")


def latest(case_id):
    with db.connect() as conn:
        return store.decisions(conn, case_id)[-1]


def results():
    return {c: latest(c)["result"] for c in (ELENA, DANIEL)}


async def up_to_draft(fake, library=False):
    packs, model = await datapacks.create(fake), llm.Gemini()
    for case_id in ("CASE-2968", "CASE-3105", "CASE-3342", "CASE-3790"):
        await account.run(fake, packs, case_id)
        finding = await conversation.run(fake, packs, model, case_id)
        await learning.publish_past_case(fake, packs, case_id, finding)
    if library:
        await loader.load_library(fake, packs)
    for case_id in (ELENA, DANIEL, NEW):
        await account.run(fake, packs, case_id)
        finding = await conversation.run(fake, packs, model, case_id)
    drafts = await learning.confirmed(fake, packs, model, NEW, finding)
    return packs, model, drafts[0] if drafts else None


async def up_to_published(fake, **kwargs):
    packs, model, lesson_id = await up_to_draft(fake, **kwargs)
    await workflow.approve_and_publish(fake.session, model, lesson_id, "test reviewer")
    return packs, model, lesson_id
