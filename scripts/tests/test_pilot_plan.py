"""Tests for P0-30 pilot plan and device-matrix checker."""

from __future__ import annotations

import importlib.util
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location(
    "pilot_plan", ROOT / "scripts" / "check_pilot_plan.py"
)
assert SPEC and SPEC.loader
checker = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = checker
SPEC.loader.exec_module(checker)


def plan() -> dict:
    return json.loads((ROOT / "architecture" / "pilot_plan.json").read_text(encoding="utf-8"))


def test_repository_pilot_plan_passes() -> None:
    assert checker.validate(plan()) == []


def test_wrong_engineer_count_is_reported() -> None:
    data = plan()
    data["pilot"]["engineers"] = 9
    errors = checker.validate(data)
    assert "pilot.engineers must be 10" in errors


def test_wrong_ticket_count_is_reported() -> None:
    data = plan()
    data["pilot"]["tickets"] = 100
    errors = checker.validate(data)
    assert "pilot.tickets must be 200" in errors


def test_missing_minimum_device_is_reported() -> None:
    data = plan()
    for device in data["device_matrix"]:
        if device["api_level"] == 26:
            device["api_level"] = 27
    errors = checker.validate(data)
    assert "device matrix must include minimum API 26" in errors


def test_missing_data_loss_exit_is_reported() -> None:
    data = plan()
    data["exit_metrics"]["data_loss_tickets"]["target"] = 1
    errors = checker.validate(data)
    assert "data_loss_tickets target must be 0" in errors
