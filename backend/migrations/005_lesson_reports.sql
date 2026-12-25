-- The one-page case report of an approved lesson, as saved to Meko as an artifact. The newest row counts.
CREATE TABLE lesson_reports (
    id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    lesson_id    text NOT NULL REFERENCES lessons(id),
    filename     text NOT NULL,
    content      text NOT NULL,
    content_hash text NOT NULL,                   -- SHA-256, Meko's id for the artifact
    run_id       bigint NOT NULL REFERENCES agent_runs(id),
    created_at   timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TRIGGER lesson_reports_add_only BEFORE UPDATE OR DELETE ON lesson_reports
    FOR EACH ROW EXECUTE FUNCTION refuse_change();
