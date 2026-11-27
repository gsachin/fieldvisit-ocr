"""Tests for the production-like import dry-run harness."""

from __future__ import annotations

import csv
import importlib.util
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location(
    "import_dry_run", ROOT / "scripts" / "run_import_dry_run.py"
)
assert SPEC and SPEC.loader
dryrun = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = dryrun
SPEC.loader.exec_module(dryrun)


def run_small(tmp_path: Path, *, clean: bool = False) -> tuple[dict[str, Any], Path]:
    manifest = dryrun.load_validator().load_manifest(
        ROOT / "architecture" / "master_data_templates.json"
    )
    data_dir = tmp_path / "extract"
    work_dir = tmp_path / "work"
    work_dir.mkdir()
    expected = dryrun.generate_extract(manifest, "small", data_dir, clean)
    report = dryrun.run_dry_run(
        manifest,
        dryrun.load_validator(),
        profile="small",
        clean=clean,
        data_dir=data_dir,
        work_dir=work_dir,
        expected_rejected=expected,
    )
    return report, work_dir


def test_defect_run_reconciles(tmp_path: Path) -> None:
    report, _ = run_small(tmp_path)

    assert report["totals"]["rows"] == 610
    assert report["totals"]["rejected"] == 24
    assert report["totals"]["errors"] == 25
    assert report["reconciliation"]["ok"] is True
    assert report["reconciliation"]["expected_match"] is True
    assert all(
        item["accepted"] + item["rejected"] == item["rows"]
        for item in report["datasets"].values()
    )


def test_clean_run_has_no_errors(tmp_path: Path) -> None:
    report, _ = run_small(tmp_path, clean=True)

    assert report["totals"]["rows"] == 610
    assert report["totals"]["rejected"] == 0
    assert report["totals"]["errors"] == 0
    assert report["reconciliation"]["ok"] is True


def test_error_csv_contains_categories(tmp_path: Path) -> None:
    report, _ = run_small(tmp_path)
    path = tmp_path / "errors.csv"
    dryrun.write_error_csv(report, path)

    with path.open(newline="", encoding="utf-8") as handle:
        rows = list(csv.DictReader(handle))

    assert len(rows) == report["totals"]["errors"]
    categories = {row["category"] for row in rows}
    assert {"required", "duplicate", "reference", "enum", "date", "cross_field"} <= categories


def test_rollback_removes_the_staging_batch(tmp_path: Path) -> None:
    report, work_dir = run_small(tmp_path)

    assert report["rollback"]["staged_rows"] == 610
    assert report["rollback"]["staging_removed"] is True
    assert not (work_dir / f"staging-{report['rollback']['batch_id']}").exists()


def test_production_profile_stays_within_the_row_limit() -> None:
    counts = dryrun.row_counts("production-like")

    assert counts["prices"] == 3000
    assert counts["opening_stock"] == 4500
    assert sum(counts.values()) == 18050
    assert all(count <= 10_000 for count in counts.values())
    assert sum(
        sum(profile.values())
        for profile in dryrun.PROFILES["production-like"]["defects"].values()
    ) == 205
