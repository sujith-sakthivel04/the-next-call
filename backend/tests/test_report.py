"""The case report of a lesson, saved as a Meko artifact. Stand-ins for Meko and Gemini."""
import pytest

from app import llm
from app.main import services
from fakes import FakeMeko
from flow import results, run, up_to_draft


@pytest.fixture
def fake(client, monkeypatch):
    fake = FakeMeko()
    run(up_to_draft(fake))
    monkeypatch.setattr(services, "open_meko", fake.session)
    monkeypatch.setattr(services, "model", llm.Gemini())
    return fake


def test_an_approved_lesson_gets_a_report_in_meko(client, fake):
    assert client.get("/lessons/LESSON-1").json()["report"] is None
    assert client.get("/lessons/LESSON-1/report").status_code == 404
    assert not fake.artifacts                                                # a draft is never sent
    lesson = client.post("/lessons/LESSON-1/approve").json()["lesson"]
    (digest, saved), = fake.artifacts.items()
    assert lesson["report"]["content_hash"] == digest
    assert saved["datapack_id"] == fake.packs["lessons"]
    answer = client.get("/lessons/LESSON-1/report")
    assert answer.headers["content-type"].startswith("text/markdown") and answer.content == saved["data"]
    for part in ("CASE-3105", "CASE-3587", "INC-68", "CASE-3790", "Test Reviewer", "genuine customer",
                 "new phone signed in, then password reset, then new payee added", "not a prediction"):
        assert part in answer.text
    assert "None" not in answer.text and "Elena" not in answer.text and "Daniel" not in answer.text


@pytest.mark.parametrize("broken", ["artifact_put", "artifact_get"])
def test_a_failed_report_does_not_undo_the_approval_and_can_be_retried(client, fake, broken):
    fake.fail = broken
    body = client.post("/lessons/LESSON-1/approve").json()
    assert body["lesson"]["status"] == "approved" and body["lesson"]["report"] is None
    assert "ask_another_question" in results().values()
    assert client.post("/lessons/LESSON-1/report").status_code == 502
    fake.fail = None
    assert client.post("/lessons/LESSON-1/report").json()["report"]


def test_a_changed_file_is_not_accepted(client, fake, monkeypatch):
    real = fake.call

    async def changed(tool, args):
        return {"content_base64": "eA=="} if tool == "artifact_get" else await real(tool, args)

    monkeypatch.setattr(fake, "call", changed)
    assert client.post("/lessons/LESSON-1/approve").json()["lesson"]["report"] is None


def test_only_a_reviewer_can_save_one_and_only_for_an_approved_lesson(client, fake):
    assert client.post("/lessons/LESSON-1/report").status_code == 409
    assert client.post("/lessons/LESSON-1/report", headers={"Authorization": ""}).status_code == 401
    assert client.post("/lessons/LESSON-9/report").status_code == 404
