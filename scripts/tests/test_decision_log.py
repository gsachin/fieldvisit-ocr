"""Tests for the P0-01 decision log."""

from __future__ import annotations

import copy
import importlib.util
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location(
    "decision_log_model",
    ROOT / "scripts" / "decision_log.py",
)
assert SPEC and SPEC.loader
model = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = model
SPEC.loader.exec_module(model)


def log() -> dict:
    return model.load_json(model.DEFAULT_LOG)


def api() -> dict:
    return model.load_json(model.DEFAULT_API_REGISTRY)


def events() -> dict:
    return model.load_json(model.DEFAULT_EVENT_REGISTRY)


def errors(data: dict, *, require: bool = False) -> list[str]:
    return model.validate(data, api(), events(), ROOT, require_dispositioned=require)


def sign(entry: dict, outcome: str = "accept") -> None:
    entry["status"] = "signed"
    entry["outcome"] = outcome
    entry["decision"] = "Approved by the decision owner."
    entry["decided_by"] = "Decision owner"
    entry["decision_date"] = "2026-11-27"
    entry["signature_ref"] = "signed-record-001"


def unsigned(entry: dict) -> dict:
    result = copy.deepcopy(entry)
    result.update(
        {
            "status": "proposed",
            "decision": None,
            "outcome": None,
            "decided_by": None,
            "decision_date": None,
            "signature_ref": None,
            "decision_conditions": [],
            "deferred_until": None,
            "superseded_by": None,
        }
    )
    return result


def test_repository_log_passes() -> None:
    assert errors(log()) == []


def test_log_has_fourteen_adrs_and_eight_business_decisions() -> None:
    data = log()
    assert len(data["production_decisions"]) == 14
    assert len(data["business_decisions"]) == 8
    assert [item["id"] for item in data["production_decisions"]] == list(model.EXPECTED_PDS)
    assert [item["id"] for item in data["business_decisions"]] == model.EXPECTED_DS


def test_proposed_entry_cannot_have_signature() -> None:
    data = log()
    data["production_decisions"][0] = unsigned(data["production_decisions"][0])
    data["production_decisions"][0]["signature_ref"] = "signed-record-001"
    assert any("signature_ref must be null while proposed" in error for error in errors(data))


def test_signed_entry_requires_signature_fields() -> None:
    data = log()
    entry = unsigned(data["production_decisions"][0])
    entry["status"] = "signed"
    entry["outcome"] = "accept"
    entry["decision"] = "Approved."
    data["production_decisions"][0] = entry
    assert any("decided_by is required" in error for error in errors(data))
    assert any("signature_ref is required" in error for error in errors(data))


def test_conditional_signature_requires_conditions() -> None:
    data = log()
    entry = data["production_decisions"][0]
    sign(entry, outcome="condition")
    entry["decision_conditions"] = []
    assert any("decision_conditions is required" in error for error in errors(data))


def test_unknown_service_reference_is_rejected() -> None:
    data = log()
    data["production_decisions"][0]["affected_services"].append("ZZZ")
    assert any("unknown entries" in error for error in errors(data))


def test_unknown_event_reference_is_rejected() -> None:
    data = log()
    data["business_decisions"][0]["affected_events"].append("missing.event")
    assert any("unknown entries" in error for error in errors(data))


def test_signed_decision_before_dependency_is_rejected() -> None:
    data = log()
    for index, item in enumerate(data["business_decisions"]):
        if item["id"] == "D-02":
            data["business_decisions"][index] = unsigned(item)
    d03 = next(item for item in data["business_decisions"] if item["id"] == "D-03")
    sign(d03)
    assert any("signed before dependency D-02" in error for error in errors(data))


def test_summary_drift_is_rejected() -> None:
    data = log()
    data["summary"]["production_total"] = 13
    assert any("summary does not match" in error for error in errors(data))


def test_require_dispositioned_fails_while_proposed() -> None:
    data = log()
    data["production_decisions"][0] = unsigned(data["production_decisions"][0])
    assert any(
        "P0-01 is not complete" in error for error in errors(data, require=True)
    )


def test_adr_mapping_must_match() -> None:
    data = log()
    data["production_decisions"][1]["adr"] = "ADR-003"
    assert any("adr must be ADR-002" in error for error in errors(data))


def test_duplicate_production_decision_is_rejected() -> None:
    data = log()
    data["production_decisions"].append(copy.deepcopy(data["production_decisions"][0]))
    assert any("duplicate production decision" in error for error in errors(data))
