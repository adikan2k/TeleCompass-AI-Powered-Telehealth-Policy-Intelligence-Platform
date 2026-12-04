"""Release check (D31): what the site publishes must agree with what the live check answers.

The company and findings pages are written by `make evals`; the check on the first page asks the
live API. An external review found four company rows whose "Open the check" gave a different
verdict, because the published files used every quote-checked rule and the API only approved
ones. This sends every published visit to the API, compares each line's verdict, and lists any
disagreement. Run it after `publish` and a deploy, before calling a release done.
"""

import json
from collections.abc import Callable
from pathlib import Path
from typing import Any

import httpx

from telecompass.grade import RESULTS_DIR

LIVE_API = "https://telecompass-api-396394870423.us-east4.run.app"

Ask = Callable[[dict[str, Any]], dict[str, str]]


def company_cases(folder: Path = RESULTS_DIR) -> list[tuple[str, dict[str, Any], dict[str, str]]]:
    """(label, visit, verdict by line) for every answered visit in every company file."""
    cases = []
    for path in sorted(folder.glob("company_*.json")):
        report = json.loads(path.read_text(encoding="utf-8"))
        for state in report["states"]:
            for key, answer in (state.get("answers") or {}).items():
                verdicts = {line["key"]: line["verdict"] for line in answer["lines"]}
                cases.append((f"{path.stem} {state['code']} {key}", answer["visit"], verdicts))
    return cases


def disagreements(cases: list[tuple[str, dict[str, Any], dict[str, str]]], ask: Ask) -> list[str]:
    """Every line where the published verdict and the live verdict differ."""
    found = []
    for label, visit, published in cases:
        live = ask(visit)
        for key, verdict in published.items():
            if live.get(key) != verdict:
                found.append(f"{label} {key}: published {verdict}, live {live.get(key)}")
    return found


def live_asker(api: str = LIVE_API, client: httpx.Client | None = None) -> Ask:
    """Asks the live API, without saving the answer, and returns its verdict by line."""
    http = client or httpx.Client(timeout=30)

    def ask(visit: dict[str, Any]) -> dict[str, str]:
        response = http.post(f"{api}/preflight", params={"store": "false"}, json=visit)
        response.raise_for_status()
        return {line["key"]: line["verdict"] for line in response.json()["lines"]}

    return ask
