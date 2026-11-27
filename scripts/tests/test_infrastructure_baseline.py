"""Tests for the infrastructure baseline checker."""

from __future__ import annotations

import copy
import importlib.util
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location(
    "infrastructure_baseline", ROOT / "scripts" / "check_infrastructure_baseline.py"
)
assert SPEC and SPEC.loader
infra = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = infra
SPEC.loader.exec_module(infra)


def manifest() -> dict:
    return json.loads((ROOT / "infra" / "environments.json").read_text(encoding="utf-8"))


def test_repository_baseline_passes() -> None:
    assert infra.validate(manifest(), ROOT) == []


def test_missing_environment_is_reported() -> None:
    data = manifest()
    del data["environments"]["staging"]

    errors = infra.validate_manifest_data(data)

    assert "environments must be exactly dev, test, staging and prod" in errors


def test_non_india_region_is_reported() -> None:
    data = manifest()
    data["environments"]["dev"]["terraform"]["region"] = "us-east-1"

    errors = infra.validate_manifest_data(data)

    assert any("region 'us-east-1' is not allowed" in error for error in errors)


def test_production_data_in_non_production_is_reported() -> None:
    data = manifest()
    data["environments"]["dev"]["production_data_allowed"] = True

    errors = infra.validate_manifest_data(data)

    assert any("production data is not allowed" in error for error in errors)


def test_production_safeguards_are_required() -> None:
    data = manifest()
    data["environments"]["prod"]["terraform"]["deletion_protection"] = False
    data["environments"]["prod"]["backup_region"] = "ap-south-1"

    errors = infra.validate_manifest_data(data)

    assert any("deletion protection is required" in error for error in errors)
    assert any("backup region must differ" in error for error in errors)


def test_tfvars_drift_is_reported() -> None:
    data = manifest()
    env = data["environments"]["dev"]
    tfvars = copy.deepcopy(env["terraform"])
    tfvars["backup_retention_days"] = 99

    errors = infra.compare_tfvars("dev", env, tfvars)

    assert any("backup_retention_days does not match" in error for error in errors)
