-- Every check a case was given: cases.check_question is the first one, follow_ups holds the later ones.
CREATE TABLE follow_ups (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    case_id     text NOT NULL REFERENCES cases(id),
    decision_id bigint NOT NULL REFERENCES decisions(id),   -- the recommendation that suggested the question
    question    text NOT NULL,
    passed      boolean NOT NULL,
    note        text NOT NULL DEFAULT '',
    recorded_by text NOT NULL,
    recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    UNIQUE (case_id, question)
);

ALTER TABLE past_case_outcomes ADD COLUMN decided_by text;   -- NULL for sample and library cases

-- What people decided about a lesson besides approving it. The newest row counts.
CREATE TABLE lesson_status (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    lesson_id  text NOT NULL REFERENCES lessons(id),
    status     text NOT NULL CHECK (status IN ('rejected', 'needs_review', 'kept', 'retired')),
    reason     text NOT NULL,
    changed_by text NOT NULL,
    changed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TRIGGER follow_ups_add_only BEFORE UPDATE OR DELETE ON follow_ups
    FOR EACH ROW EXECUTE FUNCTION refuse_change();
CREATE TRIGGER lesson_status_add_only BEFORE UPDATE OR DELETE ON lesson_status
    FOR EACH ROW EXECUTE FUNCTION refuse_change();

-- The bank's event stream. A support contact opens a case with the account's recent events.
CREATE TABLE event_log (
    id          text PRIMARY KEY,
    account_id  text NOT NULL,
    type        text NOT NULL,
    occurred_at timestamptz NOT NULL,
    detail      text NOT NULL DEFAULT '',
    received    bigint GENERATED ALWAYS AS IDENTITY          -- arrival order, breaks ties
);
CREATE INDEX event_log_account ON event_log (account_id, occurred_at);

ALTER TABLE cases ADD COLUMN account_id text;
ALTER TABLE cases ADD COLUMN contacted_at timestamptz;

-- One account can contact the bank twice, so an event can belong to two cases.
ALTER TABLE account_events DROP CONSTRAINT account_events_pkey;
ALTER TABLE account_events ADD PRIMARY KEY (case_id, id);
