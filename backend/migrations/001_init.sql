-- Open cases and past cases. No "reason" column: an agent must work that out from the chat.
CREATE TABLE cases (
    id             text PRIMARY KEY,
    kind           text NOT NULL CHECK (kind IN ('open', 'past')),
    name           text,
    language       text NOT NULL,
    check_question text NOT NULL,
    passed_check   boolean,                       -- NULL = unknown, goes to human review
    is_sample      boolean NOT NULL DEFAULT false
);

CREATE TABLE account_events (
    id          text PRIMARY KEY,
    case_id     text NOT NULL REFERENCES cases(id),
    type        text NOT NULL,
    occurred_at timestamptz NOT NULL,
    detail      text NOT NULL DEFAULT '',
    position    integer NOT NULL                  -- original order, breaks ties
);

CREATE TABLE chat_messages (
    id       bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    case_id  text NOT NULL REFERENCES cases(id),
    position integer NOT NULL,
    sender   text NOT NULL CHECK (sender IN ('bank', 'customer')),
    text     text NOT NULL,
    english  text,                                -- display translation only
    UNIQUE (case_id, position)
);

CREATE TABLE past_case_outcomes (
    case_id    text PRIMARY KEY REFERENCES cases(id),
    incident   text NOT NULL,                     -- duplicate reports share this
    outcome    text NOT NULL CHECK (outcome IN ('confirmed', 'cleared')),
    decided_on date NOT NULL,
    note       text NOT NULL
);

-- Added by the agents (not built yet). The newest row for a pair is the one used.
CREATE TABLE comparisons (
    id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    open_case_id text NOT NULL REFERENCES cases(id),
    past_case_id text NOT NULL REFERENCES cases(id),
    same_reason  boolean,                         -- NULL = the comparison was tried and failed
    why          text NOT NULL,
    source       text NOT NULL CHECK (source <> ''),
    created_at   timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE lessons (
    id             text PRIMARY KEY,
    check_question text NOT NULL,
    next_question  text NOT NULL,
    drafted_at     timestamptz NOT NULL,
    is_sample      boolean NOT NULL DEFAULT false
);

CREATE TABLE lesson_supporting_cases (
    lesson_id text NOT NULL REFERENCES lessons(id),
    case_id   text NOT NULL REFERENCES past_case_outcomes(case_id),
    PRIMARY KEY (lesson_id, case_id)
);

CREATE TABLE approvals (
    id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    lesson_id   text NOT NULL UNIQUE REFERENCES lessons(id),
    approved_by text NOT NULL,
    approved_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

-- A past case with no row here is switched on.
CREATE TABLE memory_switches (
    past_case_id text PRIMARY KEY REFERENCES past_case_outcomes(case_id),
    enabled      boolean NOT NULL,
    changed_at   timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE decisions (
    id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    case_id    text NOT NULL REFERENCES cases(id),
    result     text NOT NULL CHECK (result IN ('monitor', 'ask_another_question', 'human_review')),
    reason     text NOT NULL,
    evidence   jsonb NOT NULL,                    -- ids of everything the decision used
    trigger    text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

-- History is only added to. The sample-data reset uses TRUNCATE, which these do not block.
CREATE FUNCTION refuse_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION '% rows are never changed or deleted', TG_TABLE_NAME;
END $$;

CREATE TRIGGER decisions_add_only BEFORE UPDATE OR DELETE ON decisions
    FOR EACH ROW EXECUTE FUNCTION refuse_change();
CREATE TRIGGER comparisons_add_only BEFORE UPDATE OR DELETE ON comparisons
    FOR EACH ROW EXECUTE FUNCTION refuse_change();
CREATE TRIGGER approvals_add_only BEFORE UPDATE OR DELETE ON approvals
    FOR EACH ROW EXECUTE FUNCTION refuse_change();
