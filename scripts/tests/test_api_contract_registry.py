"""Tests for the P0-02 API contract registry and service contracts."""

from __future__ import annotations

import copy
import importlib.util
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location(
    "api_contract_registry_model",
    ROOT / "scripts" / "api_contract_registry.py",
)
assert SPEC and SPEC.loader
model = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = model
SPEC.loader.exec_module(model)

DECISION_SPEC = importlib.util.spec_from_file_location(
    "decision_log_model_for_api",
    ROOT / "scripts" / "decision_log.py",
)
assert DECISION_SPEC and DECISION_SPEC.loader
decisions = importlib.util.module_from_spec(DECISION_SPEC)
sys.modules[DECISION_SPEC.name] = decisions
DECISION_SPEC.loader.exec_module(decisions)


def decision_status() -> dict[str, str]:
    return decisions.status_map(decisions.load_json(decisions.DEFAULT_LOG))


def registry() -> dict:
    return model.load_json(model.DEFAULT_REGISTRY)


def snapshot() -> dict:
    return model.load_json(model.DEFAULT_SNAPSHOT)


def snapshot_sha() -> str:
    return model.sha256_file(model.DEFAULT_SNAPSHOT)


def test_repository_registry_passes() -> None:
    assert (
        model.validate(
            registry(),
            snapshot(),
            ROOT,
            snapshot_sha=snapshot_sha(),
            decision_status=decision_status(),
        )
        == []
    )


def test_frozen_service_requires_signed_decision() -> None:
    data = registry()
    status = decision_status()
    status["ADR-003"] = "proposed"
    errors = model.validate_metadata(data, snapshot(), decision_status=status)
    assert any("blocker ADR-003 is not signed" in error for error in errors)


def test_frozen_service_requires_freeze_metadata() -> None:
    data = registry()
    del data["services"]["IAM"]["frozen_at"]
    errors = model.validate_metadata(data, snapshot())
    assert any("frozen_at is required" in error for error in errors)


def test_partition_covers_every_snapshot_operation_once() -> None:
    data = registry()
    operations = model.snapshot_operations(snapshot())
    assert len(operations) == 163

    assigned: list[str] = []
    for service in data["services"].values():
        assigned.extend(service["implemented_operations"])
    assigned.extend(data["platform_operations"])
    assigned.extend(item["operation"] for item in data["legacy_operations"])

    assert len(assigned) == len(set(assigned))
    assert set(assigned) == operations


def test_nine_first_cut_and_three_later_services() -> None:
    services = registry()["services"]
    assert sum(1 for item in services.values() if item["extraction"] == "first-cut") == 9
    assert sum(1 for item in services.values() if item["extraction"] == "later") == 3


def test_duplicate_operation_is_rejected() -> None:
    data = registry()
    data["services"]["DOC"]["implemented_operations"].append("POST /v1/auth/login")
    errors = model.validate_metadata(data, snapshot())
    assert any("assigned more than once" in error for error in errors)


def test_unknown_operation_is_rejected() -> None:
    data = registry()
    data["services"]["IAM"]["implemented_operations"].append("GET /v1/invented")
    errors = model.validate_metadata(data, snapshot())
    assert any("not in the OpenAPI snapshot" in error for error in errors)
    assert any("contracts reference unknown operations" in error for error in errors)


def test_frozen_without_signed_decisions_is_rejected() -> None:
    data = registry()
    data["services"]["IAM"]["freeze_state"] = "frozen"
    data["services"]["IAM"]["contract_state"] = "frozen"
    data["services"]["IAM"]["signed_decisions"] = []
    errors = model.validate_metadata(data, snapshot())
    assert any("signed_decisions is required when frozen" in error for error in errors)


def test_missing_contract_file_is_rejected() -> None:
    data = registry()
    data["services"]["IAM"]["contract_file"] = "contracts/openapi/missing.yaml"
    errors = model.validate_contract_files(data, snapshot(), ROOT)
    assert any("contract file is missing" in error for error in errors)


def test_stale_contract_document_is_rejected() -> None:
    data = registry()
    service = data["services"]["IAM"]
    spec = yaml.safe_load((ROOT / service["contract_file"]).read_text(encoding="utf-8"))
    del spec["paths"]["/v1/users/{user_id}"]
    errors = model.validate_contract_document("IAM", service, spec, data["source"]["sha256"])
    assert any("contract is missing operations" in error for error in errors)


def test_legacy_successor_must_be_live() -> None:
    data = registry()
    data["legacy_operations"][0]["successor"] = "POST /v1/not-live"
    errors = model.validate_metadata(data, snapshot())
    assert any("successor is not in the snapshot" in error for error in errors)


def test_generated_contracts_are_current() -> None:
    data = registry()
    rendered = model.render_all(data, snapshot())
    for relative, text in rendered.items():
        assert (ROOT / relative).read_text(encoding="utf-8") == text
