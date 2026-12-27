-- What Meko said about the searches in the lessons datapack (selflearning_status). The newest row counts.
CREATE TABLE meko_learnings (
    id      bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    status  jsonb NOT NULL,
    read_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
