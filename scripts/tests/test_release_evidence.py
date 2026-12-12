"""Tests for the F-08 release evidence gate."""

from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

import pytest
import yaml

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location(
    "release_evidence", ROOT / "scripts" / "check_release_evidence.py"
)
assert SPEC and SPEC.loader
release = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = release
SPEC.loader.exec_module(release)

COMPLETE = {
    "candidate": {"name": "R1.2-rc1", "commit": "abc1234"},
    "tests": {"report": "https://ci/run/1", "contract": "85/105, 0 breaking"},
    "pii": {"high_findings": 0, "report": "https://ci/run/1/pii"},
    "dpia": {"reference": "DPIA-2026-01", "retention_reviewed": True},
    "gpl": {"reference": "GPL-2026-01", "licence_checked": True},
    "gate0": {"status": "go", "evidence": "gate0-report.pdf"},
    "approval": {"approver": "QA lead", "date": "2026-12-20"},
}


def _write(tmp_path, data) -> Path:
    path = tmp_path / "evidence.yaml"
    path.write_text(yaml.safe_dump(data), encoding="utf-8")
    return path


def test_complete_evidence_passes(tmp_path, capsys):
    path = _write(tmp_path, COMPLETE)
    assert release.main(["--file", str(path)]) == 0
    assert "Release evidence complete" in capsys.readouterr().out


def test_missing_dpia_blocks(tmp_path, capsys):
    data = dict(COMPLETE, dpia={"reference": "", "retention_reviewed": False})
    assert release.main(["--file", str(_write(tmp_path, data))]) == 1
    err = capsys.readouterr().err
    assert "dpia.reference" in err and "retention_reviewed" in err


def test_pii_high_finding_blocks(tmp_path):
    data = dict(COMPLETE, pii={"high_findings": 1, "report": "r"})
    assert release.main(["--file", str(_write(tmp_path, data))]) == 1


def test_placeholders_block(tmp_path, capsys):
    data = dict(
        COMPLETE,
        candidate={"name": "TBD", "commit": "TODO"},
        gpl={"reference": "PENDING", "licence_checked": True},
    )
    assert release.main(["--file", str(_write(tmp_path, data))]) == 1
    err = capsys.readouterr().err
    assert "candidate.name" in err and "gpl.reference" in err


def test_gate0_status_is_validated(tmp_path):
    data = dict(COMPLETE, gate0={"status": "pending", "evidence": "x"})
    assert release.main(["--file", str(_write(tmp_path, data))]) == 1


def test_missing_file_blocks(tmp_path):
    assert release.main(["--file", str(tmp_path / "nope.yaml")]) == 1


def test_shipped_template_is_incomplete_and_blocks():
    assert release.main(["--file", str(ROOT / "release" / "evidence.yaml")]) == 1
