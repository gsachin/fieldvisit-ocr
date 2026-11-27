"""Tests for P0-27 incident and disaster-recovery runbooks."""

from __future__ import annotations

import copy
import importlib.util
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location(
    "incident_runbooks", ROOT / "scripts" / "check_incident_runbooks.py"
)
assert SPEC and SPEC.loader
checker = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = checker
SPEC.loader.exec_module(checker)


def manifest() -> dict:
    return json.loads((ROOT / "architecture" / "incident_response.json").read_text(encoding="utf-8"))


def test_repository_runbooks_pass() -> None:
    assert checker.validate(manifest(), ROOT) == []


def test_missing_severity_is_reported() -> None:
    data = manifest()
    del data["severity"]["SEV4"]
    errors = checker.validate(data, ROOT)
    assert any("severity must contain SEV1" in error for error in errors)


def test_wrong_cert_in_deadline_is_reported() -> None:
    data = manifest()
    data["regulatory"]["cert_in_hours"] = 24
    errors = checker.validate(data, ROOT)
    assert "regulatory.cert_in_hours must be 6" in errors


def test_missing_dr_section_is_reported(tmp_path: Path) -> None:
    data = manifest()
    dr = tmp_path / "docs/runbooks"
    dr.mkdir(parents=True)
    (dr / "disaster-recovery.md").write_text("# Disaster Recovery\n## Activation\n")
    errors = checker.validate(data, tmp_path)
    assert any("Tier 1 restore" in error for error in errors)


def test_wrong_tier_targets_are_reported() -> None:
    data = manifest()
    data["dr_tiers"]["1"]["rpo_minutes"] = 15
    errors = checker.validate(data, ROOT)
    assert "dr_tiers.1: rpo_minutes must be 5" in errors
