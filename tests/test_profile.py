"""Company profiles (M7, D30): checked by code, decided by the engine, invented."""

import json
from datetime import date
from pathlib import Path

import pytest
from pydantic import ValidationError

from fakes import AT
from telecompass import batch, profile, rule_store, store
from telecompass.db import Connection
from telecompass.sources import scoped_entries
from test_preflight import seed_rules


def offered(**fields: object) -> dict:
    values = {
        "key": "phone", "label": "Therapy by phone", "profession": "counselor",
        "licensed": "patient_state", "modality": "audio_only", "payer": "medicaid",
        "service_category": "behavioral_health",
    }  # fmt: skip
    return values | fields


def company(**fields: object) -> dict:
    values = {
        "slug": "acme", "name": "Acme", "invented": True, "about": "Invented.",
        "home_state": "NY", "states": ["FL", "NJ"], "visits": [offered()],
    }  # fmt: skip
    return values | fields


def test_every_shipped_profile_loads_is_invented_and_is_named_by_its_slug() -> None:
    profiles = profile.load_all()
    assert profiles, "profiles/ holds at least the demo company"
    assert all(p.invented for p in profiles)


@pytest.mark.parametrize(
    "bad",
    [
        {"states": ["FL", "ZZ"]},
        {"states": ["FL", "FL"]},
        {"home_state": "Narnia"},
        {"invented": False},
        {"visits": [offered(), offered()]},
        {"visits": [offered(modality="carrier_pigeon")]},
        {"visits": [offered(patient_name="nobody")]},  # no field for patient data
    ],
)
def test_a_bad_profile_is_refused(bad: dict) -> None:
    with pytest.raises(ValidationError):
        profile.CompanyProfile.model_validate(company(**bad))


def test_a_visit_is_licensed_where_the_profile_says() -> None:
    here = profile.OfferedVisit.model_validate(offered())
    home = profile.OfferedVisit.model_validate(offered(licensed="home_state_only"))
    on = date(2026, 12, 1)
    assert here.in_state("FL", "NY", on).licensed_in == ["FL"]
    assert home.in_state("FL", "NY", on).licensed_in == ["NY"]
    assert home.in_state("FL", "NY", on).patient_state == "FL"


def test_the_report_decides_read_states_and_leaves_unread_ones_empty(conn: Connection) -> None:
    for rule_id in seed_rules(conn):  # Florida rules only
        rule_store.save_rule_review(conn, rule_id, "approved", None, "A Tester", AT)
    run = rule_store.latest_run(conn, "florida")
    for entry, rule_type in scoped_entries(store.stored_entries_for(conn, run["parse_run_id"])):
        rule_store.save_item(conn, run["id"], entry.id, rule_type, "rules", None, False)
    assert batch.run_is_finished(conn, "florida")
    acme = profile.CompanyProfile.model_validate(company())

    found = profile.report(conn, acme, date(2026, 12, 1), AT)

    florida, new_jersey = found["states"]
    assert florida["read_in_full"] and not new_jersey["read_in_full"]
    assert "answers" not in new_jersey  # an unread state never looks silent
    lines = {line["key"]: line for line in florida["answers"]["phone"]["lines"]}
    assert lines["medicaid_modality"]["verdict"] == "not_allowed"
    assert lines["medicaid_modality"]["rule_ids"]
    assert florida["answers"]["phone"]["visit"]["patient_state"] == "FL"
    assert found["not_legal_advice"] == "Not legal advice."


def test_profiles_are_read_from_their_folder(tmp_path: Path) -> None:
    (tmp_path / "acme.json").write_text(json.dumps(company()), encoding="utf-8")
    assert [p.slug for p in profile.load_all(tmp_path)] == ["acme"]
    (tmp_path / "other.json").write_text(json.dumps(company(slug="beta")), encoding="utf-8")
    with pytest.raises(ValueError, match="file name must be the slug"):
        profile.load_all(tmp_path)
