"""Batch extraction (D25): same rules as the direct path, half the price, and the caps hold."""

import json
from collections import Counter
from decimal import Decimal

from fakes import (
    ALERT_7,
    AT,
    CODE_59_1,
    LAW_59_1,
    LAW_200_1,
    STATUTE_200_1,
    STATUTE_200_2,
    FakeModel,
    FakeTracer,
    save_source,
    store_invented_page,
)
from telecompass import batch, extract, rule_store, store
from telecompass.db import Connection
from telecompass.extract import Extraction
from telecompass.llm import EXTRACTION_MODEL, Usage, cost_usd
from test_extract import answer_by_topic, run_extraction


class FakeBatches:
    """Answers each sent line with the fake model, in OpenAI's batch result format."""

    def __init__(self, status: str = "completed", lose: set[str] | None = None) -> None:
        self.sent: list[list[dict]] = []
        self.status = status
        self.lose = lose or set()  # custom ids that come back as expired

    def submit(self, lines: list[dict]) -> str:
        self.sent.append(lines)
        return f"batch_{id(self)}_{len(self.sent)}"

    def check(self, provider_batch_id: str) -> batch.BatchState:
        lines = self.sent[int(provider_batch_id.rsplit("_", 1)[1]) - 1]
        state = batch.BatchState(status=self.status)
        if self.status == "failed":
            return state
        for line in lines:
            custom_id = line["custom_id"]
            if custom_id in self.lose:
                error = {"code": "batch_expired", "message": "not run"}
                state.lines[custom_id] = {"custom_id": custom_id, "response": None, "error": error}
                continue
            answer = answer_by_topic(line["body"]["input"][1]["content"])
            body = {
                "id": f"resp_{custom_id}",
                "status": "completed",
                "output": [
                    {
                        "type": "message",
                        "content": [
                            {"type": "output_text", "text": answer.parsed.model_dump_json()}
                        ],
                    }
                ],
                "usage": {"input_tokens": 1000, "output_tokens": 200},
            }
            state.lines[custom_id] = {
                "custom_id": custom_id,
                "response": {"status_code": 200, "body": body},
                "error": None,
            }
        return state


def seed(conn: Connection, jurisdiction: str = "avalon") -> None:
    store_invented_page(conn, jurisdiction)
    save_source(conn, STATUTE_200_1, LAW_200_1)
    save_source(conn, STATUTE_200_2, None, outcome="failed")
    save_source(conn, CODE_59_1, LAW_59_1)
    save_source(conn, ALERT_7, None, outcome="forbidden")


def now():
    return AT


def latest_run_id(conn: Connection, jurisdiction: str = "avalon") -> int:
    return rule_store.latest_run(conn, jurisdiction)["id"]


def rule_shape(conn: Connection, run_id: int) -> Counter:
    return Counter(
        (r.summary, r.effect, r.status, r.quote_verified, r.effective_from)
        for r in rule_store.rules_for(conn, run_id)
    )


def test_batch_gives_the_same_rules_and_outcomes_as_the_direct_path(conn: Connection) -> None:
    direct_run = run_extraction(conn, FakeModel(answer_by_topic))
    store_invented_page(conn, "borduria")
    client = FakeBatches()

    sent = batch.submit(conn, client, ["borduria"], Decimal("20"), now)
    batch.collect(conn, client, FakeTracer(), now)

    batch_run = latest_run_id(conn, "borduria")
    assert sent.requests == 2 and sent.settled_without_model == 3
    assert rule_shape(conn, batch_run) == rule_shape(conn, direct_run)
    outcomes = lambda run: Counter(i["outcome"] for i in rule_store.items_for(conn, run))  # noqa: E731
    assert outcomes(batch_run) == outcomes(direct_run)


def test_requests_match_a_direct_call_and_ask_for_the_schema(conn: Connection) -> None:
    seed(conn)
    client = FakeBatches()

    batch.submit(conn, client, ["avalon"], Decimal("20"), now)

    line = client.sent[0][0]
    assert line["url"] == "/v1/responses" and line["method"] == "POST"
    body = line["body"]
    assert body["model"] == EXTRACTION_MODEL and body["store"] is False
    assert body["text"]["format"]["type"] == "json_schema"
    assert body["text"]["format"]["strict"] is True
    assert body["input"][0]["content"] == extract.SYSTEM_PROMPT
    json.dumps(client.sent)  # the file sent is plain JSON


def test_answers_are_charged_at_half_price_and_counted_in_the_database(conn: Connection) -> None:
    seed(conn)
    client = FakeBatches()
    batch.submit(conn, client, ["avalon"], Decimal("20"), now)

    collected = batch.collect(conn, client, FakeTracer(), now)

    full = cost_usd(EXTRACTION_MODEL, Usage(input_tokens=1000, output_tokens=200))
    assert collected[0].answers == 2 and collected[0].cost_usd == full  # 2 calls at half price
    rows = conn.execute("SELECT cost_usd, batch_id FROM model_call").fetchall()
    assert len(rows) == 2 and all(row["batch_id"] == collected[0].batch_id for row in rows)
    assert batch._reserved(conn) == 0  # the reservation is released once real costs are known


def test_nothing_is_sent_that_could_pass_the_total_cap(conn: Connection) -> None:
    seed(conn)
    client = FakeBatches()

    sent = batch.submit(conn, client, ["avalon"], Decimal("0.0001"), now)

    # Two readable entries and one whose law failed: none is looked at until money is free.
    assert sent.requests == 0 and sent.waiting == 3
    assert client.sent == []


def test_no_law_is_read_from_the_database_once_the_cap_is_spent(conn: Connection) -> None:
    seed(conn)
    client = FakeBatches()

    sent = batch.submit(conn, client, ["avalon"], batch.smallest_call_usd() / 2, now)

    assert sent.requests == 0 and sent.law_chars_read == 0
    assert sent.waiting >= 2  # still counted, so the report says what is left


def test_each_cited_statute_is_read_once_per_submit(conn: Connection, monkeypatch) -> None:
    seed(conn)
    reads: list[str] = []
    real = store.latest_source_text

    def counting(c, url):
        reads.append(url)
        return real(c, url)

    monkeypatch.setattr(store, "latest_source_text", counting)
    sent = batch.submit(conn, FakeBatches(), ["avalon"], Decimal("20"), now)

    assert sent.requests == 2 and sent.law_chars_read > 0
    assert len(reads) == len(set(reads))


def test_calls_that_do_not_fit_wait_for_the_next_submit(conn: Connection) -> None:
    seed(conn)
    client = FakeBatches()

    first = batch.submit(conn, client, ["avalon"], Decimal("20"), now, limit=1)
    again = batch.submit(conn, client, ["avalon"], Decimal("20"), now)

    assert (first.requests, first.waiting) == (1, 2)  # past the limit, law is left unread
    assert (again.requests, again.waiting) == (1, 0)  # the in-flight one is not sent twice


def test_a_batch_that_failed_whole_is_sent_again_and_charges_nothing(conn: Connection) -> None:
    seed(conn)
    failing = FakeBatches(status="failed")
    batch.submit(conn, failing, ["avalon"], Decimal("20"), now)

    collected = batch.collect(conn, failing, FakeTracer(), now)

    assert collected[0].requeued == 2 and collected[0].answers == 0
    assert conn.execute("SELECT count(*) AS n FROM model_call").fetchone()["n"] == 0
    working = FakeBatches()
    assert batch.submit(conn, working, ["avalon"], Decimal("20"), now).requests == 2


def test_an_expired_request_is_sent_again(conn: Connection) -> None:
    seed(conn)
    client = FakeBatches()
    batch.submit(conn, client, ["avalon"], Decimal("20"), now)
    client.lose = {client.sent[0][0]["custom_id"]}

    collected = batch.collect(conn, client, FakeTracer(), now)

    assert (collected[0].answers, collected[0].requeued) == (1, 1)
    assert batch.submit(conn, client, ["avalon"], Decimal("20"), now).requests == 1


def test_a_state_whose_law_is_still_downloading_is_left_alone(conn: Connection) -> None:
    store_invented_page(conn)
    save_source(conn, STATUTE_200_1, LAW_200_1)  # the other cited links not tried yet

    sent = batch.submit(conn, FakeBatches(), ["avalon"], Decimal("20"), now)

    assert sent.not_ready == ["avalon"] and sent.requests == 0
    assert conn.execute("SELECT count(*) AS n FROM extraction_item").fetchone()["n"] == 0


def test_an_entry_whose_law_arrives_later_is_read_again(conn: Connection) -> None:
    store_invented_page(conn)
    save_source(conn, STATUTE_200_1, LAW_200_1)
    save_source(conn, STATUTE_200_2, None, outcome="failed")
    save_source(conn, CODE_59_1, None, outcome="failed")  # the live video law: not fetched yet
    save_source(conn, ALERT_7, None, outcome="forbidden")
    client = FakeBatches()
    batch.submit(conn, client, ["avalon"], Decimal("20"), now)
    batch.collect(conn, client, FakeTracer(), now)
    run_id = latest_run_id(conn)

    def outcomes() -> Counter:
        return Counter(item["outcome"] for item in rule_store.items_for(conn, run_id))

    assert outcomes()[extract.SOURCE_NOT_FETCHED] == 1
    assert batch.submit(conn, client, ["avalon"], Decimal("20"), now).requests == 0  # no change

    save_source(conn, CODE_59_1, LAW_59_1)  # a retry fetched it
    again = batch.submit(conn, client, ["avalon"], Decimal("20"), now)
    batch.collect(conn, client, FakeTracer(), now)

    assert again.requests == 1
    assert outcomes()[extract.SOURCE_NOT_FETCHED] == 0
    assert outcomes()[extract.SILENT_MODEL] == 1  # the newest outcome counts; the old row stays
    rows = conn.execute("SELECT count(*) AS n FROM extraction_item WHERE run_id = %s", (run_id,))
    assert rows.fetchone()["n"] == len(rule_store.items_for(conn, run_id)) + 1


def test_a_reply_that_breaks_the_schema_is_a_recorded_failure() -> None:
    line = {
        "custom_id": "x",
        "response": {
            "status_code": 200,
            "body": {
                "status": "completed",
                "output": [{"type": "message", "content": [{"type": "output_text", "text": "{}"}]}],
                "usage": {"input_tokens": 10, "output_tokens": 5},
            },
        },
        "error": None,
    }
    reply = batch.read_line(line, Extraction)
    assert reply.parsed is None and "schema" in reply.failure
    assert reply.usage.output_tokens == 5  # still charged, so still counted


def test_a_sample_of_batch_answers_is_traced(conn: Connection) -> None:
    seed(conn)
    client = FakeBatches()
    batch.submit(conn, client, ["avalon"], Decimal("20"), now)
    tracer = FakeTracer()

    batch.collect(conn, client, tracer, now)

    assert len(tracer.finished) >= 1
    assert tracer.started[0]["name"] == "extract_rules (batch)"
