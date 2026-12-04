"""A company profile: one invented telehealth company's states and kinds of visit (M7, D30).

A demo can open on a company instead of a single visit: its own states, each with the answers
for the visits it offers. The profile is a file in `profiles/`, checked by code here. The answers
come from the same engine and the same rules as the preflight (rule 9); `make evals` writes them
to `evals/results/company_<slug>.json`, and the site reads that file like every other result
(rule 19). Every company here is invented (rule 17).
"""

from datetime import date, datetime
from pathlib import Path
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from telecompass import batch, preflight, scope
from telecompass.api import STATES, PrescriptionChoice, Profession, PublicVisit
from telecompass.db import Connection
from telecompass.engine import Modality, decide

PROFILES_DIR = Path("profiles")


class OfferedVisit(BaseModel):
    """One kind of visit the company offers, the same in each of its states."""

    model_config = ConfigDict(extra="forbid")

    key: str = Field(pattern=r"^[a-z0-9_]+$")
    label: str
    profession: Profession
    # licensed where the patient is, or only in the company's home state
    licensed: Literal["patient_state", "home_state_only"]
    registered_in_patient_state: bool = False
    modality: Modality
    payer: Literal["medicaid", "medicare", "private", "self_pay"]
    service_category: Literal["behavioral_health", "other"]
    prescription: PrescriptionChoice = "none"

    def in_state(self, code: str, home_state: str, on: date) -> PublicVisit:
        """This visit with a patient in the given state, as the public preflight takes it."""
        return PublicVisit(
            profession=self.profession,
            licensed_in=[code] if self.licensed == "patient_state" else [home_state],
            registered_in_patient_state=self.registered_in_patient_state,
            patient_state=code,
            modality=self.modality,
            payer=self.payer,
            service_category=self.service_category,
            prescription=self.prescription,
            visit_date=on,
        )


class CompanyProfile(BaseModel):
    model_config = ConfigDict(extra="forbid")

    slug: str = Field(pattern=r"^[a-z0-9-]+$")
    name: str
    invented: Literal[True]  # no real company, no real patient (rule 17)
    about: str
    home_state: str
    states: list[str] = Field(min_length=1)
    visits: list[OfferedVisit] = Field(min_length=1)

    @field_validator("home_state")
    @classmethod
    def known_home(cls, value: str) -> str:
        if value not in STATES:
            raise ValueError(f"not a US state code: {value}")
        return value

    @field_validator("states")
    @classmethod
    def known_states(cls, value: list[str]) -> list[str]:
        unknown = [code for code in value if code not in STATES]
        if unknown:
            raise ValueError(f"not US state codes: {', '.join(unknown)}")
        if len(set(value)) != len(value):
            raise ValueError("a state is listed twice")
        return value

    @model_validator(mode="after")
    def distinct_visits(self) -> "CompanyProfile":
        keys = [visit.key for visit in self.visits]
        if len(set(keys)) != len(keys):
            raise ValueError("two visits share a key")
        return self


def load(path: Path) -> CompanyProfile:
    return CompanyProfile.model_validate_json(path.read_text(encoding="utf-8"))


def load_all(folder: Path = PROFILES_DIR) -> list[CompanyProfile]:
    profiles = [load(path) for path in sorted(folder.glob("*.json"))]
    for profile, path in zip(profiles, sorted(folder.glob("*.json")), strict=True):
        if path.stem != profile.slug:
            raise ValueError(f"{path.name}: the file name must be the slug, {profile.slug}")
    return profiles


def report(conn: Connection, profile: CompanyProfile, on: date, now: datetime) -> dict[str, Any]:
    """Every offered visit decided in each of the company's states, on one date. A state whose
    law is not read in full gets no answers, so an unread state never looks silent."""
    # Approved rules only, as the live check uses them: a row and its "Open the check" agree.
    federal = preflight.rules_for(conn, scope.FEDERAL, only_approved=True)
    states = []
    for code in profile.states:
        jurisdiction = scope.STATE_JURISDICTIONS[code]
        entry: dict[str, Any] = {"code": code, "name": STATES[code], "read_in_full": False}
        if batch.run_is_finished(conn, jurisdiction):
            rules = preflight.rules_for(conn, jurisdiction, only_approved=True)
            entry["read_in_full"] = True
            entry["answers"] = {}
            for offered in profile.visits:
                visit = offered.in_state(code, profile.home_state, on)
                decision = decide(visit.to_visit(), rules, federal)
                entry["answers"][offered.key] = {
                    "visit": visit.model_dump(mode="json"),
                    "lines": [
                        {
                            "key": line.key,
                            "title": line.title,
                            "verdict": line.verdict.value,
                            "reason": line.reason,
                            "rule_ids": [item.rule_id for item in line.evidence],
                        }
                        for line in decision.lines
                    ],
                }
        states.append(entry)
    return {
        "generated_at": now.isoformat(timespec="seconds"),
        "not_legal_advice": "Not legal advice.",
        "visit_date": on.isoformat(),
        "uses_only_approved_rules": True,
        "profile": profile.model_dump(mode="json"),
        "states": states,
    }


def reports(
    conn: Connection, on: date, now: datetime, folder: Path = PROFILES_DIR
) -> dict[str, dict[str, Any]]:
    """One results file per profile, by file name."""
    return {f"company_{p.slug}.json": report(conn, p, on, now) for p in load_all(folder)}
