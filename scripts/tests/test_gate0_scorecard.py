"""Tests for the P0-28 Gate 0 scorecard checker."""

from __future__ import annotations

import copy
import importlib.util
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location(
    "gate0_scorecard", ROOT / "scripts" / "check_gate0_scorecard.py"
)
assert SPEC and SPEC.loader
checker = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = checker
SPEC.loader.exec_module(checker)


def scorecard() -> dict:
    return json.loads((ROOT / "architecture" / "gate0_scorecard.json").read_text(encoding="utf-8"))


def test_repository_scorecard_passes() -> None:
    assert checker.validate(scorecard()) == []


def test_total_is_60_percent_and_no_go() -> None:
    data = scorecard()
    total = sum(float(area["score"]) for area in data["areas"].values())
    assert total == 60
    assert data["decision"] == "NO-GO"


def test_open_critical_requires_no_go() -> None:
    data = scorecard()
    data["decision"] = "CONDITIONAL-GO"
    errors = checker.validate(data)
    assert "open critical items require decision NO-GO" in errors


def test_wrong_area_weight_is_reported() -> None:
    data = scorecard()
    data["areas"]["data"]["weight"] = 9
    errors = checker.validate(data)
    assert "areas.data.weight must be 10" in errors


def test_missing_evidence_is_reported() -> None:
    data = scorecard()
    data["areas"]["architecture"]["evidence"] = ""
    errors = checker.validate(data)
    assert "areas.architecture.evidence is required" in errors
