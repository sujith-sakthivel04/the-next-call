"""What the story and the API both do: review the open cases, and publish an approved lesson."""
from . import db, service, store
from .agents import learning, review
from .agents.base import FAILURES, STOPS
from .meko_client import MekoError


class PublishFailed(Exception):
    pass


async def review_open_cases(open_meko, model, notice: str) -> list[dict]:
    with db.connect() as conn:
        packs = store.datapacks(conn)
        case_ids = [c["id"] for c in store.cases(conn, "open")]
    made = []
    for case_id in case_ids:
        try:
            async with open_meko() as fresh:   # a new Meko session for every review
                made.append(await review.run(fresh, packs, model, case_id, notice))
        except MekoError as e:                 # no session at all: still never a guess
            made.append(review.failed(case_id, str(e)))
    return made


async def approve_and_publish(open_meko, model, lesson_id: str, approved_by: str) -> list[dict]:
    with db.connect() as conn:
        service.record_approval(conn, lesson_id, approved_by)
        packs = store.datapacks(conn)
    try:
        if not packs:
            raise MekoError("there are no datapacks yet; run backend/story.py first")
        async with open_meko() as meko:
            await learning.publish_lesson(meko, packs, lesson_id)
    except STOPS:
        raise
    except FAILURES as e:
        raise PublishFailed(f"{lesson_id} is approved but was NOT published to Meko: {e}. The recommendations "
                            "are unchanged. Approve it again to retry.") from None
    return await review_open_cases(open_meko, model, "something was published")
