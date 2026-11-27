"""Tests for the SLO baseline and Prometheus rule checker."""

from __future__ import annotations

import copy
import importlib.util
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location(
    "slo_baseline", ROOT / "scripts" / "check_slo_baseline.py"
)
assert SPEC and SPEC.loader
slo = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = slo
SPEC.loader.exec_module(slo)


def manifest() -> dict:
    return json.loads((ROOT / "architecture" / "slo_baseline.json").read_text(encoding="utf-8"))


def rules() -> dict:
    return slo.load_rules(ROOT / "deploy" / "observability" / "prometheus-rules.yaml")


def test_repository_baseline_passes() -> None:
    assert slo.validate(ROOT) == []


def test_missing_service_is_reported() -> None:
    data = manifest()
    del data["services"]["MST"]

    errors = slo.validate_manifest(data)

    assert any("services must be exactly the 12 deployables" in error for error in errors)


def test_wrong_target_is_reported() -> None:
    data = manifest()
    data["services"]["IAM"]["slis"][0]["target"] = 0.995

    errors = slo.validate_manifest(data)

    assert any("target must be 0.999" in error for error in errors)


def test_duplicate_sli_is_reported() -> None:
    data = manifest()
    data["services"]["IAM"]["slis"].append(copy.deepcopy(data["services"]["IAM"]["slis"][0]))

    errors = slo.validate_manifest(data)

    assert any("duplicate or missing SLI id" in error for error in errors)


def test_missing_alert_is_reported() -> None:
    data = rules()
    data["groups"][1]["rules"] = [
        rule for rule in data["groups"][1]["rules"] if rule.get("alert") != "AnitaaSloNoData"
    ]

    errors = slo.validate_rules(data)

    assert any("missing alert AnitaaSloNoData" in error for error in errors)


def test_missing_runbook_is_reported() -> None:
    data = manifest()
    data["services"]["IAM"]["runbook"] = "iam.md"

    errors = slo.validate_manifest(data)

    assert any("runbook must be a docs/runbooks" in error for error in errors)
