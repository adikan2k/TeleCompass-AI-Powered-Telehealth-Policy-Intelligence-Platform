"""Does the second model catch mistakes? Plant one, and see (D29).

The second model's verdicts are only useful if "wrong" means wrong. To measure that, this takes
rules it already judged right, plants one change in a copy (an allowed visit made forbidden, the
wrong modality, the wrong profession, dates moved by three years) and asks it again, exactly as
in a normal review. Two controls are asked too:

  repeat       the rule exactly as first reviewed, summary and all: does it say "right" again?
  none         an unchanged copy with the neutral summary that planted copies carry

  caught       share of planted copies it calls wrong (higher is better)
  kept         share of unchanged ("none") copies it still calls right (higher is better)
  repeated     share of "repeat" copies it still calls right: plain consistency

A planted copy's summary is replaced by a neutral one, or the summary would give the change away.
Every copy is shown the same passages of the law as its original was, so the planted field (or
the summary, for "none") is the only difference. Copies live only in memory and in this check's
own table: no rule is ever changed. Plain code picks the rules and plants the change; the model
only reads.
"""

import random
from collections import Counter
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date, datetime
from decimal import Decimal
from typing import Any

from telecompass import rule_store, store
from telecompass.db import Connection
from telecompass.evals import wilson
from telecompass.fetch import utc_now
from telecompass.llm import CostCapReached, ModelGate
from telecompass.models import Rule
from telecompass.review import (
    REVIEW_MODEL,
    SYSTEM_PROMPT,
    Review,
    build_prompt,
    distinct_quoted_rules,
)

KIND = "reviewer_check"
CONTROLS = {"repeat", "none"}
PLANTS = ("repeat", "none", "effect", "modality", "profession", "dates")
PER_PLANT = 25
SEED = 20261203
CAP_USD = Decimal("1.00")
NEUTRAL_SUMMARY = "The rule is stated by the fields below."

FLIP_EFFECT = {"allow": "deny", "deny": "allow", "require": "deny"}
MODALITIES = ["live_video", "audio_only", "store_and_forward", "remote_patient_monitoring"]
PROFESSIONS = ["psychiatrist", "physician", "psychologist", "nurse practitioner", "counselor",
               "physical therapist", "pharmacist"]  # fmt: skip


@dataclass
class Planted:
    rule: Rule  # the copy that is shown to the second model
    original_id: int
    planted: str
    was: str | None = None
    now: str | None = None
    focus: str = ""  # picks the law passages shown: always the original rule's


def _focus(rule: Rule) -> str:
    return f"{rule.quote} {rule.summary}"


def _moved(day: date, years: int = 3) -> date:
    try:
        return day.replace(year=day.year + years)
    except ValueError:  # 29 February
        return day.replace(year=day.year + years, day=28)


def plant(rule: Rule, planted: str, rng: random.Random) -> Planted | None:
    """A copy of the rule with one change, or None when the change does not apply to it."""
    if planted == "repeat":
        return Planted(rule.model_copy(), rule.id, planted, focus=_focus(rule))
    update: dict[str, Any] = {"summary": NEUTRAL_SUMMARY}
    was = now = None
    if planted == "effect":
        if rule.effect not in FLIP_EFFECT:
            return None
        was, now = rule.effect, FLIP_EFFECT[rule.effect]
        update["effect"] = now
    elif planted == "modality":
        if rule.modality not in MODALITIES:
            return None
        was, now = rule.modality, rng.choice([m for m in MODALITIES if m != rule.modality])
        update["modality"] = now
    elif planted == "profession":
        if not rule.profession:
            return None
        was, now = rule.profession, rng.choice([p for p in PROFESSIONS if p != rule.profession])
        update["profession"] = now
    elif planted == "dates":
        if rule.effective_from is None and rule.effective_to is None:
            return None
        field = "effective_from" if rule.effective_from else "effective_to"
        old: date = getattr(rule, field)
        was, now = old.isoformat(), _moved(old).isoformat()
        update[field] = _moved(old)
    elif planted != "none":
        raise ValueError(f"Unknown change: {planted}")
    return Planted(rule.model_copy(update=update), rule.id, planted, was, now, _focus(rule))


def candidates(conn: Connection, jurisdictions: list[str]) -> list[Rule]:
    """Distinct quoted rules of these states' newest runs that the second model judged right
    and whose law is stored, in a fixed order."""
    chosen = []
    for jurisdiction in jurisdictions:
        run = rule_store.latest_run(conn, jurisdiction)
        if run is None:
            continue
        reviews = rule_store.latest_reviews(conn, run["id"])
        for rule in distinct_quoted_rules(rule_store.rules_for(conn, run["id"])):
            review = reviews.get(rule.id)
            if review and review["verdict"] == "right" and rule.source_text_id:
                chosen.append(rule)
    return sorted(chosen, key=lambda rule: rule.id)


def choose(rules: list[Rule], per_plant: int = PER_PLANT, seed: int = SEED) -> list[Planted]:
    """Up to per_plant copies of each kind, each from a different rule. Same seed, same pick.
    The kinds that fit fewest rules choose first, so the common ones do not use them up."""
    rng = random.Random(seed)
    pool = list(rules)
    rng.shuffle(pool)
    fits = {kind: sum(plant(rule, kind, random.Random(0)) is not None for rule in pool)
            for kind in PLANTS}  # fmt: skip
    used: set[int] = set()
    picked: list[Planted] = []
    for kind in sorted(PLANTS, key=lambda kind: (fits[kind], kind)):
        count = 0
        for rule in pool:
            if count == per_plant:
                break
            if rule.id in used:
                continue
            copy = plant(rule, kind, rng)
            if copy is not None:
                picked.append(copy)
                used.add(rule.id)
                count += 1
    rng.shuffle(picked)  # mixed, so the model never sees a run of one kind
    return picked


def run_check(
    conn: Connection,
    client: Any,
    tracer: Any,
    jurisdictions: list[str],
    now: Callable[[], datetime] = utc_now,
    per_plant: int = PER_PLANT,
    cap_usd: Decimal = CAP_USD,
) -> Counter[str]:
    """Ask the second model about each copy and store what it says. Stops at the cap."""
    copies = choose(candidates(conn, jurisdictions), per_plant)
    run_id = rule_store.start_run(conn, "all", None, REVIEW_MODEL, cap_usd, now(), kind=KIND)  # type: ignore[arg-type]
    gate = ModelGate(conn, client, tracer, run_id, cap_usd, now=now)
    counts: Counter[str] = Counter()
    for copy in copies:
        source = store.source_text_by_id(conn, copy.rule.source_text_id)
        if source is None or not source.text:
            counts["no_source_text"] += 1
            continue
        try:
            reply = gate.call(
                model=REVIEW_MODEL,
                system=SYSTEM_PROMPT,
                user=build_prompt(copy.rule, source.text, copy.focus),
                schema=Review,
                purpose="reviewer_check",
                entry_id=copy.rule.entry_id,
            )
        except CostCapReached:
            counts["not_attempted_cap_reached"] += 1
            break
        parsed = reply.parsed if isinstance(reply.parsed, Review) else None
        conn.execute(
            "INSERT INTO reviewer_check (run_id, rule_id, planted, was, now, verdict, reason, "
            "created_at) VALUES (%s, %s, %s, %s, %s, %s, %s, %s)",
            (
                run_id,
                copy.original_id,
                copy.planted,
                copy.was,
                copy.now,
                parsed.verdict if parsed else None,
                parsed.reason if parsed else reply.failure,
                now(),
            ),
        )
        conn.commit()
        counts[f"{copy.planted}:{parsed.verdict if parsed else 'model_failed'}"] += 1
    return counts


PLANT_TEXT = {
    "repeat": "The rule exactly as first reviewed (control): should stay right",
    "none": "Unchanged, with the neutral summary (control): should stay right",
    "effect": "Allowed made forbidden, or the reverse",
    "modality": "The wrong modality (video, phone, store-and-forward, monitoring)",
    "profession": "The wrong profession",
    "dates": "In force three years later",
}


def results(conn: Connection) -> dict[str, Any] | None:
    """The newest check, as the results file holds it. None if no check has run."""
    run = conn.execute(
        "SELECT * FROM extraction_run WHERE kind = %s ORDER BY id DESC LIMIT 1", (KIND,)
    ).fetchone()
    if run is None:
        return None
    rows = conn.execute(
        "SELECT planted, verdict FROM reviewer_check WHERE run_id = %s AND verdict IS NOT NULL",
        (run["id"],),
    ).fetchall()
    by_plant: dict[str, Counter[str]] = {}
    for row in rows:
        by_plant.setdefault(row["planted"], Counter())[row["verdict"]] += 1
    planted = [verdicts for kind, verdicts in by_plant.items() if kind not in CONTROLS]
    control = by_plant.get("none", Counter())
    repeat = by_plant.get("repeat", Counter())
    spent = rule_store.call_totals(conn, run["id"])["cost_usd"]
    return {
        "run_id": run["id"],
        "model": run["model"],
        "ran_at": run["started_at"].isoformat(),
        "caught": wilson(sum(v["wrong"] for v in planted), sum(sum(v.values()) for v in planted)),
        "kept": wilson(control["right"], sum(control.values())),
        "repeated": wilson(repeat["right"], sum(repeat.values())),
        "by_plant": [
            {
                "planted": kind,
                "text": PLANT_TEXT[kind],
                "asked": sum(by_plant[kind].values()),
                "right": by_plant[kind]["right"],
                "wrong": by_plant[kind]["wrong"],
                "cannot_tell": by_plant[kind]["cannot_tell"],
            }
            for kind in PLANTS
            if kind in by_plant
        ],
        "cost_usd": float(spent),
        "note": (
            "Copies of rules the second model had judged right, each with one planted change, "
            "plus two kinds of unchanged copy. 'Caught' is the share of changed copies it called "
            "wrong; 'kept' is the share of unchanged copies (same neutral summary) it still "
            "called right; 'repeated' is the share it called right again when asked the very "
            "same question as before. Caught means little unless kept is high."
        ),
    }
