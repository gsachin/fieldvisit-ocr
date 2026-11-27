#!/usr/bin/env python3
"""Check the system-of-record ownership matrix against the backend models.

The manifest is the reviewed source of truth for P0-20. Every table must have
exactly one owning service, a steward, a data classification, a retention rule
and a single write path. Planned tables are declared separately so they cannot
silently appear in the schema.

Run from the repository root:

    python3 scripts/check_table_ownership.py
    python3 scripts/check_table_ownership.py --json
"""

from __future__ import annotations

import argparse
import ast
import json
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_MANIFEST = ROOT / "architecture" / "table_ownership.json"
DEFAULT_MODELS = ROOT / "backend" / "app" / "db" / "models"
CLASSIFICATIONS = {"Public", "Internal", "Confidential", "Restricted"}
REQUIRED_TABLE_FIELDS = ("service", "steward", "classification", "retention", "write_path")


def model_tables(models_dir: Path) -> set[str]:
    """Read ``__tablename__`` assignments without importing the backend."""
    tables: set[str] = set()
    for path in sorted(models_dir.glob("*.py")):
        if path.name in {"__init__.py", "enums.py"}:
            continue
        tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
        for node in ast.walk(tree):
            if not isinstance(node, ast.ClassDef):
                continue
            for statement in node.body:
                if not isinstance(statement, ast.Assign):
                    continue
                if not any(
                    isinstance(target, ast.Name) and target.id == "__tablename__"
                    for target in statement.targets
                ):
                    continue
                value = statement.value
                if isinstance(value, ast.Constant) and isinstance(value.value, str):
                    tables.add(value.value)
    return tables


def load_manifest(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def validate_manifest(manifest: dict[str, Any], actual_tables: set[str]) -> list[str]:
    errors: list[str] = []
    services = manifest.get("services")
    if not isinstance(services, dict) or not services:
        return ["manifest: services must be a non-empty object"]
    for name, service in services.items():
        if not isinstance(service, dict):
            errors.append(f"service {name}: must be an object")
            continue
        if not isinstance(service.get("phase"), int):
            errors.append(f"service {name}: numeric phase is required")
        if not service.get("owner"):
            errors.append(f"service {name}: owner is required")

    tables = manifest.get("tables")
    if not isinstance(tables, list):
        return errors + ["manifest: tables must be an array"]

    seen: set[str] = set()
    scheduled: set[str] = set()
    for entry in tables:
        if not isinstance(entry, dict) or not entry.get("table"):
            errors.append("table entry: table name is required")
            continue
        table = entry["table"]
        if table in seen:
            errors.append(f"duplicate table entry: {table}")
            continue
        seen.add(table)
        for field in REQUIRED_TABLE_FIELDS:
            if not entry.get(field):
                errors.append(f"table {table}: {field} is required")
        service = entry.get("service")
        if service not in services:
            errors.append(f"table {table}: service {service!r} is not defined")
        if entry.get("write_path") != service:
            errors.append(f"table {table}: write_path must equal the owning service")
        if entry.get("classification") not in CLASSIFICATIONS:
            errors.append(
                f"table {table}: classification must be one of "
                f"{', '.join(sorted(CLASSIFICATIONS))}"
            )
        scheduled.add(table)

    for table in sorted(actual_tables - seen):
        errors.append(f"missing ownership for table: {table}")
    for table in sorted(seen - actual_tables):
        errors.append(f"unknown table in manifest: {table}")

    planned = manifest.get("planned_tables", [])
    if not isinstance(planned, list):
        errors.append("manifest: planned_tables must be an array")
        planned = []
    planned_seen: set[str] = set()
    planned_names: set[str] = set()
    for entry in planned:
        if not isinstance(entry, dict) or not entry.get("table"):
            errors.append("planned table entry: table name is required")
            continue
        table = entry["table"]
        if table in planned_seen:
            errors.append(f"duplicate planned table entry: {table}")
        planned_seen.add(table)
        planned_names.add(table)
        if table in actual_tables or table in seen:
            errors.append(f"planned table {table}: collides with an existing table")
        if entry.get("service") not in services:
            errors.append(
                f"planned table {table}: service {entry.get('service')!r} is not defined"
            )
        if not entry.get("release"):
            errors.append(f"planned table {table}: release is required")

    for entry in manifest.get("derived", []):
        if entry.get("service") not in services:
            errors.append(
                f"derived {entry.get('name')}: service {entry.get('service')!r} is not defined"
            )

    for name, service in services.items():
        if not isinstance(service, dict):
            continue
        has_tables = any(item.get("service") == name for item in tables if isinstance(item, dict))
        has_planned = any(
            item.get("service") == name for item in planned if isinstance(item, dict)
        )
        if not has_tables and not has_planned and not service.get("no_domain_data"):
            errors.append(
                f"service {name}: no domain tables and no_domain_data is not true"
            )
    return errors


def service_counts(manifest: dict[str, Any]) -> dict[str, int]:
    counts = {name: 0 for name in manifest.get("services", {})}
    for entry in manifest.get("tables", []):
        service = entry.get("service")
        if service in counts:
            counts[service] += 1
    return counts


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--manifest", type=Path, default=DEFAULT_MANIFEST)
    parser.add_argument("--models", type=Path, default=DEFAULT_MODELS)
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()

    manifest = load_manifest(args.manifest)
    actual = model_tables(args.models)
    errors = validate_manifest(manifest, actual)
    counts = service_counts(manifest)

    if args.json:
        print(
            json.dumps(
                {
                    "tables": len(actual),
                    "owned": len(actual) - len(
                        [e for e in errors if e.startswith("missing ownership")]
                    ),
                    "services": counts,
                    "planned_tables": len(manifest.get("planned_tables", [])),
                    "errors": errors,
                },
                indent=2,
                sort_keys=True,
            )
        )
        return 1 if errors else 0

    print(
        f"Table ownership: {len(actual)} tables, "
        f"{sum(counts.values())} owned, {len(actual) - sum(counts.values())} unowned"
    )
    print(
        "Services: "
        + " | ".join(f"{name} {count}" for name, count in counts.items() if count)
        + " | "
        + " | ".join(f"{name} 0" for name, count in counts.items() if not count)
    )
    print(f"Planned tables: {len(manifest.get('planned_tables', []))}")
    for error in errors:
        print(f"  ERROR {error}")
    if errors:
        print("Table ownership check FAILED")
        return 1
    print("Table ownership check PASSED")
    return 0


if __name__ == "__main__":
    sys.exit(main())
