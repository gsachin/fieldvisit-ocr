"""Tests for P0-29 backlog, RACI and risk governance."""

from __future__ import annotations

import importlib.util
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location(
    "governance_register", ROOT / "scripts" / "check_governance_register.py"
)
assert SPEC and SPEC.loader
checker = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = checker
SPEC.loader.exec_module(checker)


def register() -> dict:
    return json.loads((ROOT / "architecture" / "governance_register.json").read_text(encoding="utf-8"))


def test_repository_governance_passes() -> None:
    assert checker.validate(register(), ROOT) == []


def test_wrong_row_count_is_reported() -> None:
    data = register()
    data["backlog"]["required_rows"] = 148
    errors = checker.validate(data, ROOT)
    assert "backlog.required_rows must be 149" in errors


def test_missing_raci_workstream_is_reported() -> None:
    data = register()
    del data["raci"]["Gate 0"]
    errors = checker.validate(data, ROOT)
    assert "raci must contain the nine required workstreams" in errors


def test_missing_risk_owner_is_reported() -> None:
    data = register()
    data["risks"][0]["owner"] = ""
    errors = checker.validate(data, ROOT)
    assert any(".owner is required" in error for error in errors)


def test_missing_treatment_is_reported() -> None:
    data = register()
    data["risks"][0]["treatment"] = ""
    errors = checker.validate(data, ROOT)
    assert any(".treatment is required" in error for error in errors)
