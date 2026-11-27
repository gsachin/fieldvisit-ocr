"""Tests for the backup/restore drill helpers and committed evidence."""

from __future__ import annotations

import importlib.util
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location(
    "backup_restore_drill", ROOT / "scripts" / "run_backup_restore_drill.py"
)
assert SPEC and SPEC.loader
drill = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = drill
SPEC.loader.exec_module(drill)


def report() -> dict:
    path = ROOT / "docs" / "build-brds" / "delta" / "dr" / "backup_restore_drill_v1.0.json"
    return json.loads(path.read_text(encoding="utf-8"))


def test_committed_evidence_passes() -> None:
    assert drill.validate_report(report()) == []


def test_missing_point_in_time_recovery_is_reported() -> None:
    data = report()
    data["postgres"]["batch_b_rows"] = 5
    data["postgres"]["recovered"] = False

    errors = drill.validate_report(data)

    assert "postgres.recovered must be true" in errors
    assert any("postgres.batch_b_rows must be 0" in error for error in errors)


def test_object_version_restore_matches_the_previous_version(tmp_path: Path) -> None:
    result = drill.object_version_restore(tmp_path / "objects")

    assert result["versions"] == 2
    assert result["deleted"] is True
    assert result["match"] is True
    assert result["restored_sha256"] == result["expected_sha256"]


def test_expected_checksum_is_order_independent() -> None:
    rows = [("A-02", 102), ("A-01", 101)]

    assert drill.expected_checksum(rows) == drill.expected_checksum(list(reversed(rows)))
