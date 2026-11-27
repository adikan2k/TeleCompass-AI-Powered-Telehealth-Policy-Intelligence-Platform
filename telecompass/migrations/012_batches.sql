-- M6: extraction through OpenAI's Batch API, at half price (D25).

-- One batch sent to OpenAI. Its worst-case cost is reserved against the caps until its answers
-- are collected and their real cost recorded in model_call.
CREATE TABLE model_batch (
    id                 bigserial PRIMARY KEY,
    provider_batch_id  text        UNIQUE,
    model              text        NOT NULL,
    purpose            text        NOT NULL,
    request_count      integer     NOT NULL,
    worst_case_usd     numeric(12, 6) NOT NULL,
    status             text        NOT NULL,
    submitted_at       timestamptz NOT NULL,
    collected_at       timestamptz
);

-- One request inside a batch: enough to store its answer when it comes back.
CREATE TABLE batch_request (
    id               bigserial PRIMARY KEY,
    batch_id         bigint      NOT NULL REFERENCES model_batch (id),
    custom_id        text        NOT NULL UNIQUE,
    run_id           bigint      NOT NULL REFERENCES extraction_run (id),
    entry_id         bigint      NOT NULL REFERENCES entry (id),
    rule_type        text        NOT NULL,
    source_text_ids  bigint[]    NOT NULL,
    note             text,
    cut              boolean     NOT NULL,
    worst_case_usd   numeric(12, 6) NOT NULL,
    collected_at     timestamptz
);

CREATE INDEX batch_request_batch ON batch_request (batch_id);
CREATE INDEX batch_request_run ON batch_request (run_id, entry_id);

-- A call answered through a batch points at it.
ALTER TABLE model_call ADD COLUMN batch_id bigint REFERENCES model_batch (id);
