-- Does the second model catch mistakes? A run plants one change in copies of rules it judged
-- right, and records what it says about each (D29). Such a run reads no page, so it has no
-- parse run; its model calls are counted and capped like any other run's (rules 20, 21).

ALTER TABLE extraction_run ALTER COLUMN parse_run_id DROP NOT NULL;
ALTER TABLE extraction_run DROP CONSTRAINT extraction_run_kind_check;
ALTER TABLE extraction_run ADD CONSTRAINT extraction_run_kind_check
    CHECK (kind IN ('full', 'change', 'reviewer_check'));
ALTER TABLE extraction_run ADD CONSTRAINT extraction_run_parse_run_needed
    CHECK (parse_run_id IS NOT NULL OR kind = 'reviewer_check');

CREATE TABLE reviewer_check (
    id          bigserial   PRIMARY KEY,
    run_id      bigint      NOT NULL REFERENCES extraction_run (id),
    rule_id     bigint      NOT NULL REFERENCES rule (id),
    planted     text        NOT NULL,  -- 'none' for an unchanged copy, else the field changed
    was         text,                  -- the field's value in the rule
    now         text,                  -- the value planted in the copy
    verdict     text,                  -- the second model's verdict; null if the call failed
    reason      text,
    created_at  timestamptz NOT NULL
);
CREATE INDEX reviewer_check_run ON reviewer_check (run_id);
