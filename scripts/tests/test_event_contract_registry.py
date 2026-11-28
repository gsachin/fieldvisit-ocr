"""Tests for the P0-03 event contract registry and generated schemas."""

from __future__ import annotations

import copy
import importlib.util
import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location(
    "event_contract_registry_model",
    ROOT / "scripts" / "event_contract_registry.py",
)
assert SPEC and SPEC.loader
model = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = model
SPEC.loader.exec_module(model)

DECISION_SPEC = importlib.util.spec_from_file_location(
    "decision_log_model_for_events",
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


def rows() -> list[dict[str, str]]:
    return model.load_catalogue(model.DEFAULT_CATALOGUE)


def catalogue_sha() -> str:
    return model.sha256_file(model.DEFAULT_CATALOGUE)


def test_repository_registry_passes() -> None:
    assert (
        model.validate(
            registry(),
            rows(),
            catalogue_sha(),
            ROOT,
            decision_status=decision_status(),
        )
        == []
    )


def test_frozen_event_requires_signed_blocker() -> None:
    data = registry()
    status = decision_status()
    status["D-03"] = "proposed"
    errors = model.validate_registry(data, rows(), catalogue_sha(), decision_status=status)
    assert any("blocker D-03 is not signed" in error for error in errors)


def test_catalogue_published_remains_deferred() -> None:
    entry = registry()["events"]["catalogue.published"]
    assert entry["freeze_state"] == "blocked"
    assert entry["blocking_decisions"] == ["D-06"]
    assert entry["signed_decisions"] == []


def test_twenty_one_families_are_frozen() -> None:
    events = registry()["events"]
    assert sum(1 for entry in events.values() if entry["freeze_state"] == "frozen") == 21
    assert sum(1 for entry in events.values() if entry["freeze_state"] == "blocked") == 1


def test_catalogue_has_22_families_and_23_types() -> None:
    data = registry()
    assert len(data["events"]) == 22
    assert sum(len(entry["types"]) for entry in data["events"].values()) == 23
    assert len(rows()) == 22
    assert len(list((ROOT / "contracts" / "events").glob("*.schema.json"))) == 23


def test_draft_and_blocked_counts() -> None:
    events = registry()["events"]
    assert sum(1 for entry in events.values() if entry["status"] == "draft") == 9
    assert sum(1 for entry in events.values() if entry["status"] == "blocked") == 13


def test_duplicate_event_type_is_rejected() -> None:
    data = registry()
    data["events"]["submission.created"]["types"].append("ticket.created")
    errors = model.validate_registry(data, rows(), catalogue_sha())
    assert any("registered twice" in error for error in errors)


def test_unknown_producer_is_rejected() -> None:
    data = registry()
    data["events"]["submission.created"]["producer"] = "XYZ"
    errors = model.validate_registry(data, rows(), catalogue_sha())
    assert any("producer is not a known service" in error for error in errors)


def test_blocked_without_decisions_is_rejected() -> None:
    data = registry()
    data["events"]["submission.created"]["status"] = "blocked"
    data["events"]["submission.created"]["blocking_decisions"] = []
    errors = model.validate_registry(data, rows(), catalogue_sha())
    assert any("blocking_decisions is required while blocked" in error for error in errors)


def test_ordering_key_must_be_required() -> None:
    data = registry()
    data["events"]["submission.created"]["data"]["required"].remove("submission_id")
    errors = model.validate_registry(data, rows(), catalogue_sha())
    assert any("must be required" in error for error in errors)


def test_pii_property_is_rejected() -> None:
    data = registry()
    data["events"]["submission.created"]["data"]["properties"]["phone"] = {
        "type": "string"
    }
    errors = model.validate_registry(data, rows(), catalogue_sha())
    assert any("looks like PII" in error for error in errors)


def test_missing_schema_file_is_rejected() -> None:
    data = registry()
    data["events"]["submission.created"]["schema_file"] = (
        "contracts/events/missing.schema.json"
    )
    errors = model.validate_schema_files(data, ROOT)
    assert any("schema file is missing" in error for error in errors)


def test_stale_schema_file_is_rejected(tmp_path: Path) -> None:
    shutil.copytree(ROOT / "contracts" / "events", tmp_path / "contracts" / "events")
    path = tmp_path / "contracts" / "events" / "submission.created.schema.json"
    spec = json.loads(path.read_text(encoding="utf-8"))
    spec["properties"]["data"]["properties"]["submission_id"]["type"] = "integer"
    path.write_text(json.dumps(spec, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    errors = model.validate_schema_files(registry(), tmp_path)
    assert any("data schema is out of date" in error for error in errors)


def test_catalogue_drift_is_rejected() -> None:
    errors = model.validate_catalogue(registry(), rows()[:-1])
    assert any("catalogue must contain 22 rows" in error for error in errors)
    assert any("missing from the CSV" in error for error in errors)


def test_generated_schemas_are_current() -> None:
    rendered = model.render_all(registry())
    for relative, text in rendered.items():
        assert (ROOT / relative).read_text(encoding="utf-8") == text
