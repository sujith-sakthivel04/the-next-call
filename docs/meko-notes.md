# Meko notes (checked live on 25 Dec 2026, throwaway data)

Script: `backend/checks/meko_check.py` (steps `datapacks`, `memory`, `kb`, `conversation`). No promote,
share or delete tool was called. The throwaway datapacks `nextcall-check-327e31-a` and `-b` still exist.

| Check | Result |
|---|---|
| Create two datapacks | Works. `datapack_create` returns `datapack_id`. It failed with INTERNAL_ERROR in Phase 0. |
| `memory_add` with metadata | Works. `metadata` is a JSON string. Returns `results[].id`, `.memory`, `.event`. |
| Text stored as sent | Yes for short texts. Two near-identical memories both got `ADD`; neither was merged or rewritten. |
| `memory_search` | Works at the first attempt. Returns metadata (plus `meko_datapack_id`) and a score. |
| Datapack separation | A search in the second datapack found nothing from the first. |
| `memory_get_by_id` | Returns metadata. |
| `memory_get_all` | Returns `data` (the text), ids and conversation id, but **no metadata**. |
| Knowledge base | `knowledgebase_upload_document` gives `url`, `fields`, `key`; POST the file (204), then poll `knowledgebase_document_status` until `completed`. |
| `knowledgebase_search` | Works. Returns `chunk_text`, `document_id`, `id`, `match_type`, `rerank_score`. |
| Conversations | `conversation_add_message` stores input, output, reasoning and plan. The write is queued: `conversation_get` with `include_messages` showed it on the second try (about 10 s later). |

Things to know:
- Datapack names must be unique across Meko, and nothing is deleted here, so a rerun of the story makes
  `nextcall-signals-<time>` and `nextcall-confirmed-<time>`.
- `memory_get_all` and `datapack_list` responses include the account owner's name and email. Do not save
  raw responses in the repository.
- **Meko writes memories of its own from conversation turns.** After the story run, `nextcall-signals` held
  34 memories: 13 saved by the app and 21 short notes such as "User requested that nextcall_account be run
  for CASE-4417", taken from the trace turns. They held no labels or draft lessons. `nextcall-confirmed`
  held only the 5 the app saved, because every trace conversation is in the signals datapack. The app
  reads every page of `memory_get_all` and ignores anything without its own metadata.

## Datapack limit (25 Dec 2026, step 2b)

The free tier refuses an 11th datapack: `datapack_create` returns `FREE_TIER_DATAPACK_LIMIT`. The account
held 7 before the step 2b live run; the run created 3 and was refused the 4th. No delete tool was used.

| Datapack | Memories |
|---|---|
| `meko_default_datapack` (Phase 0 past cases) | 40 |
| `nextcall-phase0-summaries-1798127526` | 40 |
| `nextcall-final-global-1798186375` (final test) | 80 |
| `nextcall-check-327e31-a` | 2 |
| `nextcall-check-327e31-b` (one throwaway knowledge base note) | 0 |
| `nextcall-signals` (step 2) | 34 |
| `nextcall-confirmed` (step 2) | 5 |
| `nextcall-signals-1798195196`, `nextcall-finished`, `nextcall-lessons` (step 2b, empty) | 0 |

So `story.py` cannot make four fresh datapacks for every run on this plan.

## The four datapacks every run uses

The free plan's limit (10, `FREE_TIER_DATAPACK_LIMIT`) is reached, so `nextcall-check-327e31-b`, a
throwaway from the Part A checks, is reused for traces. All four held 0 memories on 25 Dec 2026 before
anything was loaded (`docs/step2b-datapack-check.txt`).

| Job | Datapack | Id |
|---|---|---|
| Raw signals | `nextcall-signals-1798195196` | `d1115c5a-0072-42fd-84c8-cd67ff378ece` |
| Finished past cases | `nextcall-finished` | `f02701a0-b14d-4189-a69d-3663f42a0ce4` |
| Approved lessons and the playbook | `nextcall-lessons` | `f306022f-2dd6-4d94-ad90-4e03426f17ff` |
| Traces | `nextcall-check-327e31-b` (also holds one old knowledge base note) | `53a51dc1-b890-4d36-b6dc-5b1c29603276` |

The ids are saved in the app database (`meko_datapacks`), and `/reset` keeps them. If that database is
removed, save them again with `backend/use_datapacks.py`. Nothing is deleted in Meko, so after one story
run these datapacks are no longer empty and `story.py` will refuse to load into them again.

## The step 2b live run (25 Dec 2026)

The library loaded (80 cases, plus 4 sample cases) and no lesson was drafted. For CASE-3587 Gemini
answered `"reason_message": "1"` (the right message, but as text); the code accepted only a whole number
and treated it as a failed reading. The learning agent then published CASE-3587 to `nextcall-finished`
with the text "No chat finding.", so that datapack holds 85 memories, one of them a placeholder.
`signals` and `finished` are no longer empty; `lessons` holds no memory.

## The resumed run (25 Dec 2026), not a clean run

- **Placeholder removed.** `afabb378-9bb7-4501-b84b-c51014db6b67` was read, confirmed as CASE-3587 with
  "No chat finding.", and deleted with `memory_delete_by_id` (approved for that one memory). `finished` went
  from 85 to 84 (`docs/step2b-placeholder-removal.txt`). The app database still has its row; the newer
  CASE-3587 memory (`8ee62032-3f9c-4287-81b2-17415fcb4145`) is the one used.
- **Result** (`docs/step2b-resumed-run.txt`): LESSON-1 was drafted from CASE-3587 and CASE-3105, approved by
  the script, published (`92ffbba0-133e-435c-9855-3bab2ad9f8e4`) and found by the review agent. Elena:
  `ask_another_question`. **Daniel: also `ask_another_question`, which is wrong.** His summary says only that
  he purchased a new phone; Gemini answered `same_reason: true` against both broken-screen cases.
- Nothing was deleted other than that one memory.

## Artifacts and self-learning, checked live (27 Dec 2026)

- `artifact_put` answers with `artifact_id`, `content_hash`, `filename`, `content_type`, `size_bytes` and
  `stored_in`. The hash is the SHA-256 of the file. `artifact_get` gave the same bytes back, in `content_base64`.
- `context_search` answers with `results` in three parts (`knowledge_base`, `memory`, `conversation`),
  `match_quality`, `token_savings` and `agent_hint`. Our check found nothing in the knowledge base; the
  recorded run did (below). If it finds no question, the app asks `knowledgebase_search` itself.
- `selflearning_status` counts only `context_search`. Two seconds after a search it still showed 0.
- `agent_hint` and the to-do list are text from outside. No agent reads them; the to-do titles are shown to people.
- The 3 closest finished cases still come from `memory_search`, because that is what the final test measured.

## The first live run of 30 Dec 2026

- **Worked:** a person approved LESSON-1 on the screen, it was published, and its case report was saved as an artifact and
  read back unchanged.
- **Failed:** both reviews ended with "no follow-up question found in the knowledge base". Meko joins the lines of a
  passage, and our code looked for `Ask:` only at the start of a line. Fixed afterwards; the stand-ins now return joined
  lines too, and the steps say how many passages came back.
- **Daniel varied.** Same input, minutes apart: Gemini matched both broken-screen cases, then neither.
- `selflearning_status` counted the 3 `context_search` calls: 0 strong, 3 middling, 0 weak.

## The recorded run (30 Dec 2026)

A fresh run in a new database, with no errors, retries or code changes. `context_search` returned 4 passages with 3
questions for Elena and 3 with 2 for Daniel, so its items do carry `chunk_text`, like those of `knowledgebase_search`.
Elena: `ask_another_question`, on CASE-3587 and CASE-3105. Daniel: `ask_another_question` on CASE-3587, a false alarm.
Meko's own view of the 2 playbook searches: 0 strong, 2 middling.
