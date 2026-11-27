"""Tests for the table ownership matrix checker."""

from __future__ import annotations

import importlib.util
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location(
    "table_ownership", ROOT / "scripts" / "check_table_ownership.py"
)
assert SPEC and SPEC.loader
ownership = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = ownership
SPEC.loader.exec_module(ownership)


def table(name: str = "users", **overrides: Any) -> dict[str, Any]:
    entry = {
        "table": name,
        "service": "IAM",
        "steward": "IAM admin",
        "classification": "Internal",
        "retention": "8 years",
        "write_path": "IAM",
    }
    entry.update(overrides)
    return entry


def manifest(
    tables: list[dict[str, Any]],
    *,
    services: dict[str, Any] | None = None,
    planned: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    return {
        "services": services or {"IAM": {"phase": 1, "owner": "IAM lead"}},
        "tables": tables,
        "planned_tables": planned or [],
        "derived": [],
    }


def test_repository_manifest_covers_every_model_table() -> None:
    loaded = ownership.load_manifest(ROOT / "architecture" / "table_ownership.json")
    actual = ownership.model_tables(ROOT / "backend" / "app" / "db" / "models")

    assert actual
    assert ownership.validate_manifest(loaded, actual) == []
    assert {entry["table"] for entry in loaded["tables"]} == actual


def test_missing_table_is_reported() -> None:
    errors = ownership.validate_manifest(
        manifest([table("users")]),
        {"users", "roles"},
    )

    assert "missing ownership for table: roles" in errors


def test_unknown_table_is_reported() -> None:
    errors = ownership.validate_manifest(
        manifest([table("users"), table("ghost")]),
        {"users"},
    )

    assert "unknown table in manifest: ghost" in errors


def test_planned_table_cannot_shadow_an_existing_table() -> None:
    errors = ownership.validate_manifest(
        manifest(
            [table("users")],
            planned=[{"table": "users", "service": "IAM", "release": "R1.1"}],
        ),
        {"users"},
    )

    assert "planned table users: collides with an existing table" in errors


def test_service_without_data_needs_an_explicit_flag() -> None:
    errors = ownership.validate_manifest(
        manifest(
            [],
            services={"GW": {"phase": 0, "owner": "Platform"}},
        ),
        set(),
    )

    assert "service GW: no domain tables and no_domain_data is not true" in errors
