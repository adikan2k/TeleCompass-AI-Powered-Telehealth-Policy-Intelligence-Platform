"""The release check (D31): published answers must agree with the live check."""

import json
from pathlib import Path

import httpx

from telecompass import release_check


def write_company(folder: Path) -> None:
    visit = {"profession": "psychiatrist", "patient_state": "TX", "visit_date": "2026-12-04"}
    report = {
        "states": [
            {
                "code": "TX",
                "answers": {
                    "first_evaluation": {
                        "visit": visit,
                        "lines": [
                            {"key": "medicaid_modality", "verdict": "not_allowed"},
                            {"key": "consent", "verdict": "silent"},
                        ],
                    }
                },
            },
            {"code": "NY", "read_in_full": False},  # unread: nothing to compare
        ]
    }
    (folder / "company_acme.json").write_text(json.dumps(report), encoding="utf-8")


def test_agreement_passes(tmp_path: Path) -> None:
    write_company(tmp_path)
    cases = release_check.company_cases(tmp_path)
    same = {"medicaid_modality": "not_allowed", "consent": "silent"}

    assert len(cases) == 1
    assert release_check.disagreements(cases, lambda visit: same) == []


def test_each_disagreeing_line_is_named(tmp_path: Path) -> None:
    """The case the external review found: Texas, published not allowed, live with conditions."""
    write_company(tmp_path)
    live = {"medicaid_modality": "allowed_with_conditions", "consent": "silent"}

    found = release_check.disagreements(release_check.company_cases(tmp_path), lambda v: live)

    assert found == [
        "company_acme TX first_evaluation medicaid_modality: "
        "published not_allowed, live allowed_with_conditions"
    ]


def test_the_live_question_is_never_stored() -> None:
    seen = []

    def answer(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(200, json={"lines": [{"key": "consent", "verdict": "silent"}]})

    client = httpx.Client(transport=httpx.MockTransport(answer))
    ask = release_check.live_asker("https://api.example", client)

    assert ask({"patient_state": "TX"}) == {"consent": "silent"}
    assert seen[0].url.params["store"] == "false" and seen[0].method == "POST"
