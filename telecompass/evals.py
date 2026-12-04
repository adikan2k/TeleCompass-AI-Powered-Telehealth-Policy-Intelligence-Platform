"""The numbers for the evals and findings pages (M6). Every figure the site shows comes from the
files written here (rule 19); nothing on the site is typed by hand.

  summary.json   across all states: answer-key accuracy per rule type with 95% intervals, the
                 quote-check pass rate, how often TeleCompass says "silent", the second model's
                 review, the human labels, cost, and every failure listed.
  states.json    the same three invented visits decided in every state, by the plain engine,
                 for the findings page and its map.

Intervals are Wilson score intervals: they behave at 0 and at 100 percent and on small counts,
where the plain "p plus or minus 2 standard errors" breaks down.
"""

import json
import math
from collections import Counter
from datetime import date, datetime
from pathlib import Path
from typing import Any

from telecompass import batch, preflight, rule_store, scope
from telecompass.db import Connection
from telecompass.engine import Prescription, Visit, decide
from telecompass.fetch import STATE_NAMES
from telecompass.grade import AGREE, AGREE_NOTHING_FOUND, CAUSES, MISS, RESULTS_DIR, WRONG
from telecompass.review import distinct_quoted_rules

Z95 = 1.959964


def wilson(successes: int, total: int) -> dict[str, Any]:
    """A share with its 95% Wilson interval. With no trials there is no share to report."""
    if total == 0:
        return {"count": 0, "total": 0, "share": None, "low": None, "high": None}
    p = successes / total
    denominator = 1 + Z95**2 / total
    centre = (p + Z95**2 / (2 * total)) / denominator
    half = Z95 * math.sqrt(p * (1 - p) / total + Z95**2 / (4 * total**2)) / denominator
    return {
        "count": successes,
        "total": total,
        "share": round(p, 4),
        "low": round(max(centre - half, 0.0), 4),
        "high": round(min(centre + half, 1.0), 4),
    }


def state_results(directory: Path = RESULTS_DIR) -> list[dict[str, Any]]:
    """Every state's results file (the federal one has no answer key, so it is left out)."""
    files = sorted(directory.glob("extraction_*.json"))
    loaded = [json.loads(path.read_text(encoding="utf-8")) for path in files]
    return [item for item in loaded if item["jurisdiction"] != scope.FEDERAL]


def against_always_yes(lines: list[dict[str, Any]]) -> dict[str, Any]:
    """The plain yes-or-no lines, scored for TeleCompass and for a "system" that always says
    yes. The index says yes on most lines, so agreement alone flatters any eager answer."""
    plain = [line for line in lines if line["cchp"] in ("yes", "no")]
    matched = sum(1 for line in plain if line["outcome"] in (AGREE, AGREE_NOTHING_FOUND))
    return {
        "lines": len(plain),
        "telecompass": wilson(matched, len(plain)),
        "always_yes": wilson(sum(1 for line in plain if line["cchp"] == "yes"), len(plain)),
        "note": (
            "Only lines the index answers yes or no; the compact lists are left out. Always "
            "saying yes scores the share of lines where the index says yes. Agreement does not "
            "say which mistakes a system avoids: see the kinds of miss."
        ),
    }


def kinds_of_miss(lines: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Every line that did not match, by what TeleCompass said. A wrong yes is the costly
    mistake (it would let a visit go ahead); saying silent is an abstention, not an answer."""

    def kind(line: dict[str, Any]) -> str | None:
        ours, theirs = line["ours"], line["cchp"]
        if line["outcome"] in (AGREE, AGREE_NOTHING_FOUND):
            return None
        if isinstance(theirs, list):
            return "compact_list_empty" if not ours else "compact_list_partial"
        if ours == "silent":
            return "silent"
        return "said_yes_index_no" if ours == "yes" else "said_no_index_yes"

    counts = Counter(k for k in map(kind, lines) if k)
    return [
        {"kind": name, "count": counts[name], "text": text} for name, text in MISS_KINDS.items()
    ]


MISS_KINDS = {
    "said_yes_index_no": "Said yes where the index says no (a wrong permission)",
    "said_no_index_yes": "Said no where the index says yes (a wrong refusal)",
    "silent": "Said silent where the index says yes (no rule held: an abstention)",
    "compact_list_partial": "Named some of the index's compacts, not all",
    "compact_list_empty": "Named none of the index's compacts",
}


def summarise(results: list[dict[str, Any]], now: datetime) -> dict[str, Any]:
    lines = [
        {**line, "jurisdiction": item["jurisdiction"]}
        for item in results
        for line in item["answer_key"]["lines"]
    ]
    by_type: dict[str, list[dict]] = {}
    for line in lines:
        by_type.setdefault(line["rule_type"], []).append(line)

    def accuracy(group: list[dict]) -> dict[str, Any]:
        outcomes = Counter(line["outcome"] for line in group)
        matched = outcomes[AGREE] + outcomes[AGREE_NOTHING_FOUND]
        return {
            "matched": wilson(matched, len(group)),
            "wrong": wilson(outcomes[WRONG], len(group)),
            "silent": wilson(sum(1 for line in group if line["ours"] == "silent"), len(group)),
            "outcomes": {
                name: outcomes[name] for name in (AGREE, AGREE_NOTHING_FOUND, MISS, WRONG)
            },
        }

    failed = [line for line in lines if line["outcome"] in (WRONG, MISS)]
    causes = Counter(line.get("cause") or "not_worked_out" for line in failed)
    quotes = [item["rules"]["quote_check"] for item in results]
    review = [item["automated_review"] for item in results]
    labels = [item["labels"] for item in results]
    entries = Counter()
    for item in results:
        entries.update(item["entries"]["by_outcome"])
    return {
        "generated_at": now.isoformat(timespec="seconds"),
        "not_legal_advice": "Not legal advice.",
        "states": len(results),
        "state_list": [item["jurisdiction"] for item in results],
        "answer_key": {
            "all": accuracy(lines),
            "by_rule_type": {
                rule_type: {"label": scope.RULE_TYPE_LABELS[rule_type], **accuracy(group)}
                for rule_type, group in sorted(by_type.items())
            },
            "against_always_yes": against_always_yes(lines),
            "kinds_of_miss": kinds_of_miss(lines),
            "why_not_matched": [
                {
                    "cause": cause,
                    "count": count,
                    "text": CAUSES.get(cause, "Not worked out for this run."),
                }
                for cause, count in causes.most_common()
            ],
            "what_it_is": (
                "CCHP's own yes or no answers for each state ('At a Glance'), set against what "
                "TeleCompass derives from the law it read. 'Matched' counts agreement, including "
                "both sides finding nothing; 'silent' counts lines where TeleCompass holds no rule."
            ),
        },
        "quote_check": wilson(sum(q["passed"] for q in quotes), sum(q["checked"] for q in quotes)),
        "automated_review": {
            "right": wilson(sum(r["right"] for r in review), sum(r["reviewed"] for r in review)),
            "wrong": wilson(sum(r["wrong"] for r in review), sum(r["reviewed"] for r in review)),
            "note": "A second model's check of each rule against the law. Not a human review.",
        },
        "human_labels": {
            "labelled": sum(label["labelled"] for label in labels),
            "right": sum(label["right"] for label in labels),
            "wrong": sum(label["wrong"] for label in labels),
            "note": "Written only by a person on the labelling page. None is made up.",
        },
        "entries": {
            "in_scope": sum(item["entries"]["in_scope"] for item in results),
            "by_outcome": dict(entries.most_common()),
        },
        "cost_usd": round(sum(item["cost"]["cost_usd"] for item in results), 4),
        "failures": {
            "answer_key": [
                {
                    key: line[key]
                    for key in (
                        "jurisdiction",
                        "section",
                        "question",
                        "cchp",
                        "ours",
                        "outcome",
                        "cause",
                        "untracked",
                    )
                    if key in line
                }
                for line in failed
            ],
            "per_state": [
                {
                    "jurisdiction": item["jurisdiction"],
                    "matched": item["answer_key"]["matched"],
                    "total": item["answer_key"]["total"],
                    "wrong": item["answer_key"]["counts"].get(WRONG, 0),
                    "entries_without_rules": len(item["entries"]["without_rules"]),
                }
                for item in results
            ],
        },
    }


# Three invented visits, the same in every state. No real patient (rule 17).
VISITS = {
    "out_of_state_video": {
        "label": "A psychiatrist licensed in another state sees a patient by live video, Medicaid",
        "lines": ["cross_state_licensure", "medicaid_modality"],
        "visit": dict(
            profession="psychiatrist", modality="live_video", payer="medicaid",
            service="psychiatric evaluation", service_category="behavioral_health",
        ),
    },
    "audio_only_therapy": {
        "label": "A counselor licensed in the state gives therapy by phone (audio only), Medicaid",
        "lines": ["medicaid_modality", "consent"],
        "visit": dict(
            profession="counselor", modality="audio_only", payer="medicaid",
            service="psychotherapy", service_category="behavioral_health", licensed_here=True,
        ),
    },
    "stimulant_renewal": {
        "label": "A psychiatrist licensed in the state renews a Schedule II stimulant by video",
        "lines": ["online_prescribing", "private_payer_parity"],
        "visit": dict(
            profession="psychiatrist", modality="live_video", payer="private",
            service="psychiatric medication management", service_category="behavioral_health",
            licensed_here=True, stimulant=True,
        ),
    },
}  # fmt: skip


def _visit(code: str, spec: dict[str, Any], on: date) -> Visit:
    fields = dict(spec)
    licensed_here = fields.pop("licensed_here", False)
    stimulant = fields.pop("stimulant", False)
    elsewhere = "NJ" if code == "NY" else "NY"
    return Visit(
        licensed_in=[code] if licensed_here else [elsewhere],
        patient_state=code,
        visit_date=on,
        prescription=Prescription(drug="a stimulant", schedule="II", renewal=True)
        if stimulant
        else None,
        **fields,
    )


def compare_states(conn: Connection, on: date, now: datetime) -> dict[str, Any]:
    """Decide the three visits in every state that has quote-checked rules."""
    # Approved rules only, exactly as the live check uses them, so the two never disagree.
    federal = preflight.rules_for(conn, scope.FEDERAL, only_approved=True)
    states = []
    for code, jurisdiction in sorted(scope.STATE_JURISDICTIONS.items()):
        if not batch.run_is_finished(conn, jurisdiction):
            continue  # not read yet, or answers still out in a batch
        rules = preflight.rules_for(conn, jurisdiction, only_approved=True)
        # The count beside each state: every quote-checked rule, and how many a person approved.
        distinct = distinct_quoted_rules(
            preflight.rules_for(conn, jurisdiction, only_approved=False)
        )
        approved = rule_store.latest_rule_reviews(conn, [rule.id for rule in distinct])
        answers = {}
        for key, spec in VISITS.items():
            decision = decide(_visit(code, spec["visit"], on), rules, federal)
            by_key = {line.key: line for line in decision.lines}
            answers[key] = {
                line_key: {
                    "verdict": by_key[line_key].verdict.value,
                    "reason": by_key[line_key].reason,
                    "rule_ids": [item.rule_id for item in by_key[line_key].evidence],
                    # what the law offers that would change the answer (a registration route,
                    # another modality), each with the rule it comes from
                    "routes": [
                        {"rule_id": item.rule_id, "summary": item.summary}
                        for item in by_key[line_key].would_allow
                    ],
                }
                for line_key in spec["lines"]
                if line_key in by_key
            }
        states.append(
            {
                "code": code,
                "name": STATE_NAMES[code],
                "rules": len(distinct),
                "approved_by_a_person": sum(
                    1
                    for rule in distinct
                    if approved.get(rule.id, {}).get("decision") == "approved"
                ),
                "answers": answers,
            }
        )
    return {
        "generated_at": now.isoformat(timespec="seconds"),
        "not_legal_advice": "Not legal advice.",
        "visit_date": on.isoformat(),
        "uses_only_approved_rules": True,
        "visits": {key: {"label": v["label"], "lines": v["lines"]} for key, v in VISITS.items()},
        "states": states,
    }


SITE_COPY = Path("web") / "data" / "results"


def copy_for_site(source: Path = RESULTS_DIR, target: Path = SITE_COPY) -> int:
    """Copy the results files into the site, which is deployed from web/ on its own. A test
    checks the two folders match, so the site never shows a number the files do not hold."""
    target.mkdir(parents=True, exist_ok=True)
    count = 0
    for path in sorted(source.glob("*.json")):
        (target / path.name).write_bytes(path.read_bytes())
        count += 1
    return count


def write(name: str, data: dict[str, Any], directory: Path = RESULTS_DIR) -> Path:
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / name
    path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return path
