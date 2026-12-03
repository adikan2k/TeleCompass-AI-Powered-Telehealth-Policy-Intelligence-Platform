"""The second-model check (D29): planted changes, unchanged controls, nothing real changed."""

import random
from datetime import date
from decimal import Decimal

from fakes import (
    AT,
    CODE_59_1,
    LAW_59_1,
    FakeModel,
    FakeTracer,
    save_source,
    start_run,
    store_invented_page,
)
from telecompass import review, reviewer_check, rule_store, scope
from telecompass.db import Connection
from telecompass.llm import ModelReply, Usage
from telecompass.models import Rule
from telecompass.review import Review

QUOTE = "The programme reimburses services delivered by live, two-way video."


def rule(**fields: object) -> Rule:
    values = {
        "id": 1, "extraction_run_id": 1, "entry_id": 1, "jurisdiction": "avalon",
        "rule_type": scope.MEDICAID_MODALITY, "aspect": "coverage", "effect": "allow",
        "summary": "Medicaid pays for live video.", "quote": QUOTE, "quote_verified": True,
        "status": "draft", "created_at": AT,
    }  # fmt: skip
    return Rule(**(values | fields))


def test_each_plant_changes_one_field_and_the_summary_only() -> None:
    rng = random.Random(1)
    base = rule(modality="live_video", profession="physician", effective_to=date(2027, 12, 31))

    effect = reviewer_check.plant(base, "effect", rng)
    modality = reviewer_check.plant(base, "modality", rng)
    dates = reviewer_check.plant(base, "dates", rng)
    control = reviewer_check.plant(base, "none", rng)

    assert (effect.was, effect.now, effect.rule.effect) == ("allow", "deny", "deny")
    assert modality.rule.modality != "live_video" and modality.rule.profession == "physician"
    assert dates.rule.effective_to == date(2030, 12, 31)
    assert control.rule.model_dump(exclude={"summary"}) == base.model_dump(exclude={"summary"})
    assert {c.rule.summary for c in (effect, modality, dates, control)} == {
        reviewer_check.NEUTRAL_SUMMARY
    }
    assert base.effect == "allow"  # the rule itself is never changed


def test_a_repeat_is_the_rule_as_first_reviewed() -> None:
    base = rule()
    repeat = reviewer_check.plant(base, "repeat", random.Random(1))
    assert repeat is not None and repeat.rule == base


def test_every_copy_is_shown_the_law_its_original_was() -> None:
    law = " ".join(f"Section {i}. Filler about unrelated licensing fees." for i in range(400))
    law += " The programme reimburses services delivered by live, two-way video."
    base = rule(summary="Medicaid pays for live video visits.")
    copy = reviewer_check.plant(base, "effect", random.Random(1))
    assert copy is not None

    def source_part(prompt: str) -> str:
        return prompt.split(">>>")[0]

    original = review.build_prompt(base, law)
    shown = review.build_prompt(copy.rule, law, copy.focus)
    assert source_part(shown) == source_part(original)


def test_a_plant_that_does_not_fit_the_rule_is_skipped() -> None:
    rng = random.Random(1)
    assert reviewer_check.plant(rule(), "modality", rng) is None
    assert reviewer_check.plant(rule(), "profession", rng) is None
    assert reviewer_check.plant(rule(), "dates", rng) is None
    assert reviewer_check.plant(rule(effect="silent"), "effect", rng) is None


def test_the_pick_is_the_same_for_the_same_seed_and_never_reuses_a_rule() -> None:
    rules = [rule(id=i, modality="live_video", profession="physician") for i in range(1, 30)]

    first = reviewer_check.choose(rules, per_plant=4)
    again = reviewer_check.choose(rules, per_plant=4)

    assert [(c.original_id, c.planted) for c in first] == [
        (c.original_id, c.planted) for c in again
    ]
    assert len({c.original_id for c in first}) == len(first)
    assert {c.planted for c in first} == {"repeat", "none", "effect", "modality", "profession"}


def seed(conn: Connection) -> int:
    _, parse_run, entries = store_invented_page(conn)
    source = save_source(conn, CODE_59_1, LAW_59_1)
    run_id = start_run(conn, parse_run)
    video = next(entry for entry in entries if entry.topic == "Live Video")
    for modality in reviewer_check.MODALITIES:
        saved = rule_store.save_rule(
            conn, run_id=run_id, entry_id=video.id, jurisdiction="avalon",
            rule_type=scope.MEDICAID_MODALITY, aspect="coverage", effect="allow",
            summary=f"Medicaid pays for {modality}.", created_at=AT, payer="medicaid",
            modality=modality, source_text_id=source.id, status="draft", quote_verified=True,
            quote=f"{QUOTE} {modality}",
        )  # fmt: skip
        verdict = Review(
            quote_in_source=True, rule_matches_source=True, verdict="right", reason="ok"
        )
        rule_store.save_review(conn, run_id, saved.id, "gpt-6-luna", verdict, AT)
    conn.commit()
    return run_id


def answer_wrong_when_denied(prompt: str) -> ModelReply:
    verdict = "wrong" if "Effect: deny" in prompt else "right"
    review = Review(
        quote_in_source=True, rule_matches_source=verdict == "right", verdict=verdict, reason="x"
    )
    return ModelReply(review, Usage(input_tokens=500, output_tokens=50))


def test_the_check_asks_the_model_stores_its_verdicts_and_changes_no_rule(
    conn: Connection,
) -> None:
    seed(conn)
    before = conn.execute("SELECT id, effect, modality, summary FROM rule ORDER BY id").fetchall()
    model = FakeModel(answer_wrong_when_denied)

    reviewer_check.run_check(conn, model, FakeTracer(), ["avalon"], lambda: AT, per_plant=1)
    found = reviewer_check.results(conn)

    after = conn.execute("SELECT id, effect, modality, summary FROM rule ORDER BY id").fetchall()
    assert after == before
    neutral = [call for call in model.calls if reviewer_check.NEUTRAL_SUMMARY in call["user"]]
    assert len(neutral) == len(model.calls) - 1  # all but the repeat, which keeps its summary
    plants = {row["planted"]: row for row in found["by_plant"]}
    assert plants["effect"]["wrong"] == 1  # the flipped effect was caught
    assert plants["none"]["right"] == 1  # the unchanged copy was kept
    assert plants["repeat"]["right"] == 1
    assert found["kept"]["count"] == 1 and found["repeated"]["count"] == 1
    assert found["cost_usd"] > 0
    calls = conn.execute("SELECT count(*) AS n FROM model_call WHERE purpose = 'reviewer_check'")
    assert calls.fetchone()["n"] == len(model.calls)


def test_the_check_stops_at_its_cap(conn: Connection) -> None:
    seed(conn)
    model = FakeModel(answer_wrong_when_denied)

    counts = reviewer_check.run_check(
        conn, model, FakeTracer(), ["avalon"], lambda: AT, per_plant=1, cap_usd=Decimal("0.0001")
    )

    assert model.calls == [] and counts["not_attempted_cap_reached"] == 1


def test_no_check_yet_means_no_results(conn: Connection) -> None:
    assert reviewer_check.results(conn) is None
