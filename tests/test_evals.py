"""The evals summary and the state comparison, and that the site holds the same files."""

from datetime import date
from pathlib import Path

import pytest

from fakes import AT
from telecompass import batch, evals, rule_store, store
from telecompass.db import Connection
from telecompass.grade import RESULTS_DIR
from telecompass.sources import scoped_entries
from test_preflight import seed_rules


def test_wilson_interval_matches_known_values() -> None:
    eight_of_ten = evals.wilson(8, 10)
    assert eight_of_ten["share"] == 0.8
    assert (eight_of_ten["low"], eight_of_ten["high"]) == pytest.approx((0.4902, 0.9433), abs=1e-3)
    all_of_them = evals.wilson(62, 62)
    assert all_of_them["high"] == 1.0 and all_of_them["low"] < 1.0  # 100% is not certainty
    assert evals.wilson(0, 0)["share"] is None  # no trials, no claim


def state(name: str, outcomes: list[tuple[str, str, str]]) -> dict:
    """A small results file: (rule_type, ours, outcome) per answer-key line."""
    lines = [
        {
            "section": "S",
            "question": f"Q{i}",
            "rule_type": t,
            "cchp": "yes",
            "ours": o,
            "outcome": r,
        }
        for i, (t, o, r) in enumerate(outcomes)
    ]
    return {
        "jurisdiction": name,
        "answer_key": {
            "lines": lines,
            "matched": sum(r in ("agree", "agree_nothing_found") for _, _, r in outcomes),
            "total": len(lines),
            "counts": {"wrong": sum(r == "wrong" for _, _, r in outcomes)},
        },
        "rules": {"quote_check": {"checked": 10, "passed": 9}},
        "automated_review": {"reviewed": 4, "right": 3, "wrong": 1},
        "labels": {"labelled": 0, "right": 0, "wrong": 0},
        "entries": {
            "in_scope": 5,
            "by_outcome": {"rules": 3, "source_not_fetchable": 2},
            "without_rules": [1, 2],
        },
        "cost": {"cost_usd": 0.25},
    }


def test_summary_pools_states_and_lists_every_failure() -> None:
    results = [
        state("avalon", [("consent", "yes", "agree"), ("consent", "silent", "miss")]),
        state("borduria", [("consent", "no", "wrong"), ("medicaid_modality", "yes", "agree")]),
    ]

    summary = evals.summarise(results, AT)

    consent = summary["answer_key"]["by_rule_type"]["consent"]
    assert consent["matched"]["count"] == 1 and consent["matched"]["total"] == 3
    assert consent["silent"]["count"] == 1 and consent["wrong"]["count"] == 1
    assert summary["quote_check"]["count"] == 18 and summary["quote_check"]["total"] == 20
    assert summary["human_labels"]["labelled"] == 0
    assert summary["cost_usd"] == 0.5
    assert {f["outcome"] for f in summary["failures"]["answer_key"]} == {"miss", "wrong"}


def test_the_same_visits_are_decided_in_every_state_with_rules(conn: Connection) -> None:
    for rule_id in seed_rules(conn):  # Florida rules only
        rule_store.save_rule_review(conn, rule_id, "approved", None, "A Tester", AT)
    run = rule_store.latest_run(conn, "florida")
    for entry, rule_type in scoped_entries(store.stored_entries_for(conn, run["parse_run_id"])):
        rule_store.save_item(conn, run["id"], entry.id, rule_type, "rules", None, False)
    assert batch.run_is_finished(conn, "florida")

    comparison = evals.compare_states(conn, date(2026, 12, 1), AT)

    assert [s["code"] for s in comparison["states"]] == ["FL"]
    florida = comparison["states"][0]
    audio = florida["answers"]["audio_only_therapy"]["medicaid_modality"]
    assert audio["verdict"] == "not_allowed" and audio["rule_ids"]
    assert set(comparison["visits"]) == set(evals.VISITS)


def test_the_site_holds_exactly_the_results_files() -> None:
    """Run `python -m telecompass evals` (or `make evals`) after any change to the results."""
    site = Path("web") / "data" / "results"
    ours = {p.name: p.read_bytes() for p in RESULTS_DIR.glob("*.json")}
    theirs = {p.name: p.read_bytes() for p in site.glob("*.json")}
    assert theirs == ours


def test_summary_counts_why_lines_did_not_match() -> None:
    results = [
        state("avalon", [("consent", "silent", "miss"), ("consent", "silent", "miss")]),
        state("borduria", [("consent", "no", "wrong"), ("consent", "yes", "agree")]),
    ]
    results[0]["answer_key"]["lines"][0]["cause"] = "site_forbids"
    results[0]["answer_key"]["lines"][1]["cause"] = "site_forbids"
    results[1]["answer_key"]["lines"][0]["cause"] = "rules_disagree"

    why = evals.summarise(results, AT)["answer_key"]["why_not_matched"]

    assert [(w["cause"], w["count"]) for w in why] == [("site_forbids", 2), ("rules_disagree", 1)]
    assert all(w["text"] for w in why)


def test_the_published_comparison_uses_only_approved_rules(conn: Connection) -> None:
    """The findings and company pages must say what the live check says, which uses approved
    rules only; an unapproved rule must not decide a published answer."""
    seed_rules(conn)  # nobody approved these
    run = rule_store.latest_run(conn, "florida")
    for entry, rule_type in scoped_entries(store.stored_entries_for(conn, run["parse_run_id"])):
        rule_store.save_item(conn, run["id"], entry.id, rule_type, "rules", None, False)

    comparison = evals.compare_states(conn, date(2026, 12, 1), AT)

    florida = comparison["states"][0]
    audio = florida["answers"]["audio_only_therapy"]["medicaid_modality"]
    assert audio["verdict"] == "silent" and audio["rule_ids"] == []
    assert comparison["uses_only_approved_rules"] is True
    assert florida["rules"] >= 1 and florida["approved_by_a_person"] == 0


def test_summary_sets_agreement_against_always_saying_yes() -> None:
    results = [
        state("avalon", [("consent", "yes", "agree"), ("consent", "silent", "miss")]),
        state(
            "borduria", [("consent", "no", "wrong"), ("consent", "silent", "agree_nothing_found")]
        ),
    ]
    results[1]["answer_key"]["lines"][1]["cchp"] = "no"

    key = evals.summarise(results, AT)["answer_key"]
    baseline = key["against_always_yes"]

    assert baseline["lines"] == 4
    assert baseline["telecompass"]["count"] == 2  # the agree and the agree-on-nothing
    assert baseline["always_yes"]["count"] == 3  # the index says yes on three
    misses = {item["kind"]: item["count"] for item in key["kinds_of_miss"]}
    assert misses["silent"] == 1 and misses["said_no_index_yes"] == 1
    assert misses["said_yes_index_no"] == 0
