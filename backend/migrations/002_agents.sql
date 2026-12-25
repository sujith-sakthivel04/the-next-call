-- Meko ids are stored exactly as Meko returned them.
CREATE TABLE meko_datapacks (
    role        text PRIMARY KEY CHECK (role IN ('signals', 'confirmed')),
    datapack_id text NOT NULL,
    name        text NOT NULL
);

CREATE TABLE agent_runs (
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    agent_id        text NOT NULL,
    case_id         text,
    conversation_id text,                         -- NULL if Meko could not create it
    message_id      text,                         -- NULL if the trace could not be saved
    steps           jsonb NOT NULL,
    failure         text,
    created_at      timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE meko_memories (
    meko_id    text PRIMARY KEY,
    role       text NOT NULL,
    kind       text NOT NULL,                     -- account_signals, chat_finding, past_case, lesson
    subject_id text NOT NULL,                     -- case id or lesson id
    run_id     bigint NOT NULL REFERENCES agent_runs(id)
);

CREATE TABLE gemini_results (
    id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    purpose         text NOT NULL,
    subject_id      text NOT NULL,
    model_requested text NOT NULL,
    model_version   text,
    reused          boolean NOT NULL,             -- true = replayed from a saved answer
    text            text NOT NULL,
    created_at      timestamptz NOT NULL DEFAULT clock_timestamp()
);

ALTER TABLE decisions ADD COLUMN conversation_id text;
ALTER TABLE decisions ADD COLUMN inputs jsonb;      -- frozen evidence the policy used
ALTER TABLE decisions ADD COLUMN memory_ids jsonb;
ALTER TABLE decisions ADD COLUMN playbook jsonb;    -- passage and suggested question

ALTER TABLE lessons ADD COLUMN closest_innocent_case_id text REFERENCES cases(id);
