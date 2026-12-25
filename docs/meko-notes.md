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
