"""Tests for the master-data template validator."""

from __future__ import annotations

import csv
import importlib.util
import shutil
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
TEMPLATES = ROOT / "docs" / "build-brds" / "delta" / "import" / "master-data"
SPEC = importlib.util.spec_from_file_location(
    "master_data_templates", ROOT / "scripts" / "check_master_data_templates.py"
)
assert SPEC and SPEC.loader
templates = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = templates
SPEC.loader.exec_module(templates)


def load_csv(path: Path) -> tuple[list[str], list[dict[str, Any]]]:
    with path.open(newline="", encoding="utf-8") as handle:
        reader = csv.DictReader(handle)
        return list(reader.fieldnames or []), list(reader)


def save_csv(path: Path, headers: list[str], rows: list[dict[str, Any]]) -> None:
    with path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=headers)
        writer.writeheader()
        writer.writerows(rows)


def copy_pack(tmp_path: Path) -> Path:
    target = tmp_path / "master-data"
    shutil.copytree(TEMPLATES, target)
    return target


def test_repository_pack_is_valid() -> None:
    manifest = templates.load_manifest(ROOT / "architecture" / "master_data_templates.json")
    result = templates.validate_pack(manifest, TEMPLATES)

    assert result["errors"] == []
    assert result["rows"] == 14
    assert len(result["datasets"]) == 6


def test_header_mismatch_is_reported(tmp_path: Path) -> None:
    pack = copy_pack(tmp_path)
    path = pack / "centres_v1.0.csv"
    path.write_text(
        path.read_text(encoding="utf-8").replace("centre_crm_id", "crm_id", 1),
        encoding="utf-8",
    )

    manifest = templates.load_manifest(ROOT / "architecture" / "master_data_templates.json")
    result = templates.validate_pack(manifest, pack)

    assert any("header mismatch" in error for error in result["errors"])


def test_missing_required_value_is_reported(tmp_path: Path) -> None:
    pack = copy_pack(tmp_path)
    path = pack / "centres_v1.0.csv"
    headers, rows = load_csv(path)
    rows[0]["centre_name"] = ""
    save_csv(path, headers, rows)

    manifest = templates.load_manifest(ROOT / "architecture" / "master_data_templates.json")
    result = templates.validate_pack(manifest, pack)

    assert "centres_v1.0.csv:2:centre_name: required value is missing" in result["errors"]


def test_duplicate_unique_value_is_reported(tmp_path: Path) -> None:
    pack = copy_pack(tmp_path)
    path = pack / "centres_v1.0.csv"
    headers, rows = load_csv(path)
    rows[1]["centre_code"] = rows[0]["centre_code"]
    save_csv(path, headers, rows)

    manifest = templates.load_manifest(ROOT / "architecture" / "master_data_templates.json")
    result = templates.validate_pack(manifest, pack)

    assert any("duplicate value" in error for error in result["errors"])


def test_broken_reference_is_reported(tmp_path: Path) -> None:
    pack = copy_pack(tmp_path)
    path = pack / "equipment_v1.0.csv"
    headers, rows = load_csv(path)
    rows[0]["centre_code"] = "C-9999"
    save_csv(path, headers, rows)

    manifest = templates.load_manifest(ROOT / "architecture" / "master_data_templates.json")
    result = templates.validate_pack(manifest, pack)

    assert any("reference 'C-9999' not found" in error for error in result["errors"])
