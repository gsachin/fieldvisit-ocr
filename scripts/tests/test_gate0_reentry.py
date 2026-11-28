"""Tests for the Gate 0 re-entry pack."""

from __future__ import annotations

import copy
import importlib.util
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
SPEC = importlib.util.spec_from_file_location(
    "gate0_reentry_model",
    ROOT / "scripts" / "gate0_reentry.py",
)
assert SPEC and SPEC.loader
model = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = model
SPEC.loader.exec_module(model)


def manifest() -> dict:
    return model.load_json(model.DEFAULT_MANIFEST)


def scorecard() -> dict:
    return model.load_json(model.DEFAULT_SCORECARD)


def decisions() -> dict:
    return model.load_json(model.DEFAULT_DECISION_LOG)


def api() -> dict:
    return model.load_json(model.DEFAULT_API_REGISTRY)


def events() -> dict:
    return model.load_json(model.DEFAULT_EVENT_REGISTRY)


def errors(data: dict, *, decision_log: dict | None = None) -> list[str]:
    return model.validate(
        data,
        scorecard(),
        decision_log or decisions(),
        api(),
        events(),
        ROOT,
    )


def test_repository_pack_passes() -> None:
    assert errors(manifest()) == []


def test_pack_has_five_criteria_and_not_ready() -> None:
    data = manifest()
    assert [item["id"] for item in data["criteria"]] == model.EXPECTED_CRITERIA
    assert data["reentry_ready"] is False
    assert data["decision"] == "NO-GO"
    assert [item["status"] for item in data["criteria"]] == [
        "met",
        "met",
        "met",
        "open",
        "open",
    ]


def test_met_criterion_requires_evidence() -> None:
    data = manifest()
    data["criteria"][0]["evidence"] = []
    assert any("a met criterion requires evidence" in error for error in errors(data))


def test_open_criterion_requires_blockers() -> None:
    data = manifest()
    data["criteria"][3]["blockers"] = []
    assert any("criterion requires blockers" in error for error in errors(data))


def test_ready_flag_must_match_criteria() -> None:
    data = manifest()
    data["reentry_ready"] = True
    assert any("reentry_ready must match" in error for error in errors(data))


def test_go_decision_rejected_while_not_ready() -> None:
    data = manifest()
    data["decision"] = "GO"
    assert any("decision must be NO-GO" in error for error in errors(data))


def test_re01_met_requires_complete_decision_log() -> None:
    data = manifest()
    decision_log = decisions()
    decision_log["production_decisions"][0]["status"] = "proposed"
    assert any("RE-01" in error for error in errors(data, decision_log=decision_log))


def test_re02_partial_rejected_when_contracts_are_complete() -> None:
    data = manifest()
    data["criteria"][1]["status"] = "partial"
    data["criteria"][1]["blockers"] = ["D-06"]
    data["criteria"][1]["next_action"] = "Re-decide D-06."
    assert any("RE-02" in error for error in errors(data))


def test_missing_evidence_is_rejected() -> None:
    data = manifest()
    data["criteria"][2]["evidence"] = ["docs/does-not-exist.md"]
    assert any("evidence does not exist" in error for error in errors(data))


def test_re04_met_requires_staging_evidence() -> None:
    data = manifest()
    data["criteria"][3]["status"] = "met"
    data["criteria"][3]["blockers"] = []
    assert any("RE-04" in error for error in errors(data))


def test_re05_met_requires_90_percent() -> None:
    data = manifest()
    data["criteria"][4]["status"] = "met"
    data["criteria"][4]["blockers"] = []
    assert any("RE-05" in error for error in errors(data))


def test_met_condition_requires_evidence() -> None:
    data = manifest()
    data["conditions"][0]["status"] = "met"
    data["conditions"][0]["evidence"] = []
    assert any("a met condition requires evidence" in error for error in errors(data))
