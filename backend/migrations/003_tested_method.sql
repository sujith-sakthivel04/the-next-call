-- Synthetic library cases: no decision date, and event times only as "minutes before the chat".
ALTER TABLE cases ADD COLUMN is_library boolean NOT NULL DEFAULT false;
ALTER TABLE past_case_outcomes ALTER COLUMN decided_on DROP NOT NULL;
ALTER TABLE account_events ALTER COLUMN occurred_at DROP NOT NULL;
ALTER TABLE account_events ADD COLUMN minutes_before_chat integer;

-- One datapack per job. Rows from the earlier two-datapack layout only point at old Meko datapacks
-- (nothing in Meko is deleted), so they are cleared before the new roles are enforced.
DELETE FROM meko_datapacks;
ALTER TABLE meko_datapacks DROP CONSTRAINT meko_datapacks_role_check;
ALTER TABLE meko_datapacks ADD CONSTRAINT meko_datapacks_role_check
    CHECK (role IN ('signals', 'finished', 'lessons', 'traces'));
