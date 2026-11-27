"""Extraction through OpenAI's Batch API, at half price (D25).

The same extractor prepares each call and stores each answer, so batch and direct runs give the
same rules for the same reply. What changes is only how the calls travel:

  submit   prepare every pending entry of the chosen states; send as many calls as fit under
           the caps (each call reserved at its worst-case cost); record the batch.
  collect  for each finished batch, record every answer's real cost in model_call, store its
           rules with the quote check, and release the reservation.

Two caps hold at once: each state's run cap (as for direct runs), and a total cap over all
batch spend, so the whole job cannot cost more than was agreed. Calls that do not fit wait for
the next `submit`, after earlier batches are collected and their real cost is known.
"""

import json
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import datetime
from decimal import Decimal
from typing import Any, Protocol

from pydantic import BaseModel, ValidationError

from telecompass import rule_store, store
from telecompass.db import Connection
from telecompass.extract import (
    PROMPT_VERSION,
    SOURCE_NOT_FETCHED,
    SYSTEM_PROMPT,
    Extraction,
    Extractor,
    LawTexts,
    PreparedCall,
    needs_law,
)
from telecompass.llm import EXTRACTION_MODEL, ModelGate, ModelReply, Tracer, Usage, worst_case_cost
from telecompass.sources import cited_urls, scoped_entries

BATCH_MAX_OUTPUT_TOKENS = 5_000  # the largest extraction answer so far used 3,325
RUN_CAP_USD = Decimal("5.00")
TRACE_EVERY = 10  # rule 20: a sample of bulk calls is traced in Langfuse
FINAL = {"completed", "failed", "expired", "cancelled"}


@dataclass
class BatchState:
    status: str
    lines: dict[str, dict[str, Any]] = field(default_factory=dict)  # by custom_id


class BatchClient(Protocol):
    def submit(self, lines: list[dict[str, Any]]) -> str: ...

    def check(self, provider_batch_id: str) -> BatchState: ...


class OpenAIBatchClient:
    """Uploads a JSONL file of /v1/responses requests and reads the results back."""

    def __init__(self) -> None:
        from openai import OpenAI

        self._client = OpenAI()

    def submit(self, lines: list[dict[str, Any]]) -> str:
        data = "\n".join(json.dumps(line) for line in lines).encode("utf-8")
        upload = self._client.files.create(file=("requests.jsonl", data), purpose="batch")
        batch = self._client.batches.create(
            input_file_id=upload.id, endpoint="/v1/responses", completion_window="24h"
        )
        return batch.id

    def check(self, provider_batch_id: str) -> BatchState:
        batch = self._client.batches.retrieve(provider_batch_id)
        state = BatchState(status=batch.status)
        if batch.status in FINAL:
            for file_id in (batch.output_file_id, batch.error_file_id):
                if file_id:
                    text = self._client.files.content(file_id).text
                    for raw in text.splitlines():
                        if raw.strip():
                            line = json.loads(raw)
                            state.lines[line["custom_id"]] = line
        return state


def request_line(custom_id: str, user: str) -> dict[str, Any]:
    """One extraction request, exactly as a direct call would make it, as a batch line."""
    from openai.lib._parsing._responses import type_to_text_format_param

    return {
        "custom_id": custom_id,
        "method": "POST",
        "url": "/v1/responses",
        "body": {
            "model": EXTRACTION_MODEL,
            "input": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": user},
            ],
            "text": {"format": type_to_text_format_param(Extraction)},
            "max_output_tokens": BATCH_MAX_OUTPUT_TOKENS,
            "store": False,
        },
    }


def read_line(line: dict[str, Any] | None, schema: type[BaseModel]) -> ModelReply:
    """One batch result as a reply: the parsed answer and usage, or why there is none."""
    if line is None:
        return ModelReply(None, Usage(), "No result came back for this request.")
    response = line.get("response")
    if line.get("error") or not response:
        error = line.get("error") or {}
        return ModelReply(
            None, Usage(), f"Batch error: {error.get('code')}: {error.get('message')}"
        )
    body = response.get("body") or {}
    usage_raw = body.get("usage") or {}
    usage = Usage(
        input_tokens=usage_raw.get("input_tokens") or 0,
        cached_tokens=(usage_raw.get("input_tokens_details") or {}).get("cached_tokens") or 0,
        output_tokens=usage_raw.get("output_tokens") or 0,
    )
    response_id = body.get("id")
    if response.get("status_code") != 200:
        message = (body.get("error") or {}).get("message", "unknown")
        failure = f"The API answered {response.get('status_code')}: {message}"
        return ModelReply(None, usage, failure[:500], response_id)
    if body.get("status") == "incomplete":
        reason = (body.get("incomplete_details") or {}).get("reason", "unknown")
        return ModelReply(None, usage, f"The answer was cut off ({reason}).", response_id)
    texts = [
        part.get("text", "")
        for item in body.get("output") or []
        if item.get("type") == "message"
        for part in item.get("content") or []
        if part.get("type") == "output_text"
    ]
    if not texts:
        failure = "No structured answer came back (a refusal or an empty reply)."
        return ModelReply(None, usage, failure, response_id)
    try:
        return ModelReply(schema.model_validate_json(texts[-1]), usage, None, response_id)
    except ValidationError as error:
        return ModelReply(None, usage, f"The answer did not fit the schema: {error}"[:500])


def _batch_spent(conn: Connection) -> Decimal:
    row = conn.execute(
        "SELECT coalesce(sum(cost_usd), 0) AS usd FROM model_call WHERE batch_id IS NOT NULL"
    ).fetchone()
    return Decimal(row["usd"])


def _reserved(conn: Connection, run_id: int | None = None) -> Decimal:
    """Worst-case cost of requests sent but not yet collected (all, or one run's)."""
    sql = (
        "SELECT coalesce(sum(worst_case_usd), 0) AS usd FROM batch_request "
        "WHERE collected_at IS NULL"
    )
    params: tuple = ()
    if run_id is not None:
        sql += " AND run_id = %s"
        params = (run_id,)
    return Decimal(conn.execute(sql, params).fetchone()["usd"])


def _run_for(conn: Connection, jurisdiction: str, now: datetime) -> tuple[int, int] | None:
    """The full extraction run for the state's newest parse: reused if it exists, else made."""
    snapshot = store.latest_snapshot(conn, jurisdiction)
    parse_run = store.latest_parse_run(conn, snapshot.id) if snapshot else None
    if parse_run is None:
        return None
    run = rule_store.latest_run(conn, jurisdiction)
    if run is not None and run["parse_run_id"] == parse_run.id:
        return run["id"], parse_run.id
    run_id = rule_store.start_run(
        conn, jurisdiction, parse_run.id, EXTRACTION_MODEL, RUN_CAP_USD, now, PROMPT_VERSION
    )
    return run_id, parse_run.id


def _pending(conn: Connection, run_id: int, parse_run_id: int):
    """In-scope entries of a run with no stored outcome and no request in a batch."""
    latest = {item["entry_id"]: item["outcome"] for item in rule_store.items_for(conn, run_id)}
    in_flight = {
        row["entry_id"]
        for row in conn.execute(
            "SELECT entry_id FROM batch_request WHERE run_id = %s AND collected_at IS NULL",
            (run_id,),
        ).fetchall()
    }
    entries = store.stored_entries_for(conn, parse_run_id)
    pending = []
    for entry, rule_type in scoped_entries(entries):
        if entry.id in in_flight:
            continue
        outcome = latest.get(entry.id)
        if outcome is None or (outcome == SOURCE_NOT_FETCHED and _law_now_fetched(conn, entry)):
            pending.append((entry, rule_type))
    return pending


def _law_now_fetched(conn: Connection, entry) -> bool:
    """True when some law the entry cites, missing when it was first read, has been fetched
    since, so the entry is worth reading again."""
    urls = [link.url for link in entry.source_links]
    row = conn.execute(
        "SELECT count(*) AS n FROM (SELECT DISTINCT ON (url) outcome FROM source_text "
        "WHERE url = ANY(%s) ORDER BY url, id DESC) latest WHERE outcome = 'fetched'",
        (urls,),
    ).fetchone()
    return row["n"] > 0


def run_is_finished(conn: Connection, jurisdiction: str) -> bool:
    """True when the state's newest full run has an outcome for every in-scope entry and
    nothing still out in a batch, so its grade is final."""
    run = rule_store.latest_run(conn, jurisdiction)
    if run is None:
        return False
    return not _pending(conn, run["id"], run["parse_run_id"]) and _reserved(conn, run["id"]) == 0


def sources_ready(conn: Connection, jurisdiction: str) -> bool:
    """True once every link the state's in-scope entries cite has been tried at least once.
    Before that, an entry could be recorded as 'source not fetched' only because its turn to
    be fetched had not come yet."""
    snapshot = store.latest_snapshot(conn, jurisdiction)
    parse_run = store.latest_parse_run(conn, snapshot.id) if snapshot else None
    if parse_run is None:
        return False
    urls = cited_urls(store.stored_entries_for(conn, parse_run.id))
    tried = conn.execute(
        "SELECT count(DISTINCT url) AS n FROM source_text WHERE url = ANY(%s)", (urls,)
    ).fetchone()["n"]
    return tried == len(set(urls))


@dataclass
class Submitted:
    batch_id: int | None
    requests: int
    settled_without_model: int
    waiting: int  # need the law read, but no call could fit under the caps or limit this time
    worst_case_usd: Decimal
    not_ready: list[str] = field(default_factory=list)  # law still downloading
    law_chars_read: int = 0  # law text pulled from the database to build prompts


def smallest_call_usd() -> Decimal:
    """The least any extraction call can reserve: the system prompt alone, plus the largest
    answer allowed. Below this, nothing can be sent, so no law needs reading."""
    chars = len(SYSTEM_PROMPT)
    return worst_case_cost(EXTRACTION_MODEL, chars, BATCH_MAX_OUTPUT_TOKENS, batch=True)


def submit(
    conn: Connection,
    client: BatchClient,
    jurisdictions: list[str],
    total_cap_usd: Decimal,
    now: Callable[[], datetime],
    limit: int | None = None,
) -> Submitted:
    """Prepare the pending calls of these states and send what fits under both caps.

    Law is read from the database only for calls that could still fit: when the budget is
    spent, waiting entries are counted without loading the statutes they cite (D27).
    """
    budget = total_cap_usd - _batch_spent(conn) - _reserved(conn)
    smallest = smallest_call_usd()
    texts = LawTexts(conn)  # each cited statute read once per submit, across all states
    chosen: list[tuple[int, PreparedCall, Decimal]] = []
    settled = waiting = 0
    not_ready: list[str] = []
    for jurisdiction in jurisdictions:
        if not sources_ready(conn, jurisdiction):
            not_ready.append(jurisdiction)
            continue
        made = _run_for(conn, jurisdiction, now())
        if made is None:
            continue
        run_id, parse_run_id = made
        extractor = Extractor(conn, None, run_id, jurisdiction, now, texts)  # type: ignore[arg-type]
        run_room = RUN_CAP_USD - rule_store.call_totals(conn, run_id)["cost_usd"]
        run_room -= _reserved(conn, run_id)
        for entry, rule_type in _pending(conn, run_id, parse_run_id):
            full = limit is not None and len(chosen) >= limit
            if needs_law(entry) and (full or min(budget, run_room) < smallest):
                waiting += 1  # no call could fit: leave the law unread
                continue
            call = extractor.prepare(entry, rule_type)
            if call is None:
                settled += 1
                continue
            chars = len(SYSTEM_PROMPT) + len(call.prompt)
            worst = worst_case_cost(EXTRACTION_MODEL, chars, BATCH_MAX_OUTPUT_TOKENS, batch=True)
            if worst > budget or worst > run_room:
                waiting += 1
                continue
            budget -= worst
            run_room -= worst
            chosen.append((run_id, call, worst))
    if not chosen:
        return Submitted(None, 0, settled, waiting, Decimal(0), not_ready, texts.chars_read)
    total = sum((worst for _, _, worst in chosen), Decimal(0))
    batch_id = conn.execute(
        "INSERT INTO model_batch (model, purpose, request_count, worst_case_usd, status, "
        "submitted_at) VALUES (%s, 'extract_rules', %s, %s, 'preparing', %s) RETURNING id",
        (EXTRACTION_MODEL, len(chosen), total, now()),
    ).fetchone()["id"]
    lines = []
    for run_id, call, worst in chosen:
        custom_id = f"b{batch_id}-r{run_id}-e{call.entry.id}"
        conn.execute(
            "INSERT INTO batch_request (batch_id, custom_id, run_id, entry_id, rule_type, "
            "source_text_ids, note, cut, worst_case_usd) "
            "VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)",
            (
                batch_id,
                custom_id,
                run_id,
                call.entry.id,
                call.rule_type,
                [source.id for source in call.sources],
                call.note,
                call.cut,
                worst,
            ),
        )
        lines.append(request_line(custom_id, call.prompt))
    conn.commit()  # the reservation is on record before anything is sent
    provider_id = client.submit(lines)
    conn.execute(
        "UPDATE model_batch SET provider_batch_id = %s, status = 'submitted' WHERE id = %s",
        (provider_id, batch_id),
    )
    conn.commit()
    return Submitted(batch_id, len(chosen), settled, waiting, total, not_ready, texts.chars_read)


@dataclass
class Collected:
    batch_id: int
    status: str
    answers: int = 0
    failures: int = 0
    requeued: int = 0
    cost_usd: Decimal = Decimal(0)


NOT_RUN_CODES = {"batch_expired", "batch_cancelled"}


def _not_run(status: str, line: dict[str, Any] | None) -> bool:
    """True when a request was never answered, so it cost nothing and should be sent again."""
    if status == "failed" or line is None:
        return True
    error = line.get("error") or {}
    return error.get("code") in NOT_RUN_CODES


def collect(
    conn: Connection,
    client: BatchClient,
    tracer: Tracer,
    now: Callable[[], datetime],
) -> list[Collected]:
    """Store the answers of every finished batch. Unfinished ones are left to wait."""
    done = []
    batches = conn.execute(
        "SELECT * FROM model_batch WHERE collected_at IS NULL AND provider_batch_id IS NOT NULL "
        "ORDER BY id"
    ).fetchall()
    for batch in batches:
        state = client.check(batch["provider_batch_id"])
        conn.execute(
            "UPDATE model_batch SET status = %s WHERE id = %s", (state.status, batch["id"])
        )
        conn.commit()
        result = Collected(batch["id"], state.status)
        if state.status in FINAL:
            _store_answers(conn, batch, state, tracer, now, result)
        done.append(result)
    return done


def _store_answers(conn, batch, state: BatchState, tracer: Tracer, now, result: Collected) -> None:
    requests = conn.execute(
        "SELECT q.*, r.jurisdiction, r.parse_run_id FROM batch_request q "
        "JOIN extraction_run r ON r.id = q.run_id WHERE q.batch_id = %s AND q.collected_at IS NULL "
        "ORDER BY q.id",
        (batch["id"],),
    ).fetchall()
    entries: dict[int, dict] = {}
    for number, request in enumerate(requests):
        parse_run_id = request["parse_run_id"]
        if parse_run_id not in entries:
            entries[parse_run_id] = {e.id: e for e in store.stored_entries_for(conn, parse_run_id)}
        entry = entries[parse_run_id][request["entry_id"]]
        line = state.lines.get(request["custom_id"])
        if _not_run(state.status, line):
            # Never answered (the batch failed as a whole, expired or was cancelled): nothing was
            # charged. Release the reservation; the entry is sent again with the next batch.
            conn.execute(
                "UPDATE batch_request SET collected_at = %s WHERE id = %s", (now(), request["id"])
            )
            conn.commit()
            result.requeued += 1
            continue
        sources = [store.source_text_by_id(conn, i) for i in request["source_text_ids"]]
        call = PreparedCall(
            entry, request["rule_type"], sources, request["note"], request["cut"], ""
        )
        reply = read_line(line, Extraction)
        gate = ModelGate(conn, None, tracer, request["run_id"], RUN_CAP_USD, now=now)  # type: ignore[arg-type]
        trace = None
        if number % TRACE_EVERY == 0:
            from telecompass.extract import build_prompt

            prompt, _ = build_prompt(entry, call.rule_type, sources, request["jurisdiction"])
            trace = (SYSTEM_PROMPT, prompt)
        cost = gate.record_batch_reply(
            model=batch["model"],
            purpose="extract_rules",
            entry_id=entry.id,
            reply=reply,
            batch_id=batch["id"],
            submitted_at=batch["submitted_at"],
            trace_input=trace,
        )
        Extractor(conn, gate, request["run_id"], request["jurisdiction"], now).apply_reply(
            call, reply.parsed, reply.failure
        )
        conn.execute(
            "UPDATE batch_request SET collected_at = %s WHERE id = %s", (now(), request["id"])
        )
        conn.commit()
        result.answers += 1
        result.failures += reply.failure is not None
        result.cost_usd += cost
    conn.execute("UPDATE model_batch SET collected_at = %s WHERE id = %s", (now(), batch["id"]))
    conn.commit()
