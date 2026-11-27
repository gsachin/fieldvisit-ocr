#!/usr/bin/env python3
"""Validate master-data CSV templates against the field manifest.

The manifest is the reviewed contract for the P0-21 template pack. This script
checks headers, required values, types, enums, dates, decimals, uniqueness,
cross-dataset references and the dataset-specific rules. The same script is the
validator for the P0-22 dry run.

Run from the repository root:

    python3 scripts/check_master_data_templates.py
    python3 scripts/check_master_data_templates.py --data-dir /path/to/extract
    python3 scripts/check_master_data_templates.py --json
"""

from __future__ import annotations

import argparse
import csv
import json
import re
import sys
from datetime import date
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_MANIFEST = ROOT / "architecture" / "master_data_templates.json"
PHONE_RE = re.compile(r"^\+91[6-9]\d{9}$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def load_manifest(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def _parse_list(value: str) -> list[str]:
    return [item.strip() for item in value.split("|")]


def _value_error(
    file: str,
    line: int,
    column: str,
    message: str,
) -> str:
    return f"{file}:{line}:{column}: {message}"


def validate_value(
    column: dict[str, Any],
    raw: str,
    *,
    file: str,
    line: int,
) -> tuple[Any, list[str]]:
    name = column["name"]
    errors: list[str] = []
    kind = column["type"]

    if kind == "string":
        if "max_length" in column and len(raw) > column["max_length"]:
            errors.append(
                _value_error(file, line, name, f"longer than {column['max_length']} characters")
            )
        if "pattern" in column and not re.fullmatch(column["pattern"], raw):
            errors.append(_value_error(file, line, name, "does not match the required pattern"))
        return (raw, errors) if not errors else (None, errors)

    if kind == "boolean":
        if raw.lower() not in {"true", "false"}:
            return None, [_value_error(file, line, name, "must be true or false")]
        return raw.lower() == "true", errors

    if kind == "integer":
        if not re.fullmatch(r"-?\d+", raw):
            return None, [_value_error(file, line, name, "must be an integer")]
        return int(raw), errors

    if kind == "decimal":
        try:
            number = Decimal(raw)
        except InvalidOperation:
            return None, [_value_error(file, line, name, "must be a decimal number")]
        if not number.is_finite():
            return None, [_value_error(file, line, name, "must be a finite number")]
        scale = max(0, -number.as_tuple().exponent)
        if "max_scale" in column and scale > column["max_scale"]:
            errors.append(
                _value_error(file, line, name, f"has more than {column['max_scale']} decimal places")
            )
        if "ge" in column and number < Decimal(str(column["ge"])):
            errors.append(_value_error(file, line, name, f"must be >= {column['ge']}"))
        if "gt" in column and number <= Decimal(str(column["gt"])):
            errors.append(_value_error(file, line, name, f"must be > {column['gt']}"))
        if "le" in column and number > Decimal(str(column["le"])):
            errors.append(_value_error(file, line, name, f"must be <= {column['le']}"))
        return (number, errors) if not errors else (None, errors)

    if kind == "date":
        if not DATE_RE.fullmatch(raw):
            return None, [_value_error(file, line, name, "must use YYYY-MM-DD")]
        try:
            return date.fromisoformat(raw), errors
        except ValueError:
            return None, [_value_error(file, line, name, "is not a valid date")]

    if kind == "enum":
        allowed = column.get("enum", [])
        if raw not in allowed:
            return None, [
                _value_error(file, line, name, f"must be one of {', '.join(allowed)}")
            ]
        return raw, errors

    if kind == "phone_list":
        numbers = _parse_list(raw)
        if len(numbers) < column.get("min_items", 1):
            errors.append(_value_error(file, line, name, "requires at least one phone"))
        if len(numbers) > column.get("max_items", 10):
            errors.append(
                _value_error(file, line, name, f"has more than {column.get('max_items', 10)} phones")
            )
        for number in numbers:
            if not number or not PHONE_RE.fullmatch(number):
                errors.append(
                    _value_error(file, line, name, f"phone {number!r} is not E.164 India format")
                )
        return (numbers, errors) if not errors else (None, errors)

    if kind == "string_list":
        items = _parse_list(raw)
        if len(items) > column.get("max_items", 999):
            errors.append(
                _value_error(file, line, name, f"has more than {column.get('max_items')} items")
            )
        for item in items:
            if not item:
                errors.append(_value_error(file, line, name, "contains an empty list item"))
            elif len(item) > column.get("item_max_length", 9999):
                errors.append(
                    _value_error(file, line, name, "contains an over-long list item")
                )
        return (items, errors) if not errors else (None, errors)

    return None, [_value_error(file, line, name, f"unknown column type {kind!r}")]


def validate_pack(manifest: dict[str, Any], data_dir: Path) -> dict[str, Any]:
    errors: list[str] = []
    warnings: list[str] = []
    datasets = manifest["datasets"]
    order = manifest["import_order"]
    rows_by_dataset: dict[str, int] = {}
    parsed_rows: dict[str, list[dict[str, Any]]] = {}
    references: list[tuple[str, int, str, str, Any]] = []

    for dataset_name in order:
        spec = datasets[dataset_name]
        file_name = spec["file"]
        path = data_dir / file_name
        rows_by_dataset[dataset_name] = 0
        parsed_rows[dataset_name] = []
        if not path.is_file():
            errors.append(f"{file_name}: file is missing")
            continue

        expected = [column["name"] for column in spec["columns"]]
        with path.open(newline="", encoding="utf-8") as handle:
            reader = csv.DictReader(handle)
            if reader.fieldnames != expected:
                errors.append(
                    f"{file_name}: header mismatch; expected {','.join(expected)}"
                )
                continue

            unique_values: dict[str, set[Any]] = {
                column["name"]: set()
                for column in spec["columns"]
                if column.get("unique")
            }
            unique_together: dict[tuple[str, ...], set[tuple[Any, ...]]] = {
                tuple(columns): set() for columns in spec.get("unique_together", [])
            }

            for line, row in enumerate(reader, start=2):
                if None in row:
                    errors.append(f"{file_name}:{line}: has more columns than the header")
                values = {key: (value or "").strip() for key, value in row.items() if key}
                if not any(values.values()):
                    continue
                rows_by_dataset[dataset_name] += 1
                parsed: dict[str, Any] = {}

                for column in spec["columns"]:
                    name = column["name"]
                    raw = values.get(name, "")
                    if not raw:
                        if column.get("required"):
                            errors.append(
                                _value_error(file_name, line, name, "required value is missing")
                            )
                        parsed[name] = None
                        continue
                    value, value_errors = validate_value(
                        column, raw, file=file_name, line=line
                    )
                    errors.extend(value_errors)
                    parsed[name] = value

                for name, seen in unique_values.items():
                    value = parsed.get(name)
                    if value is None:
                        continue
                    if value in seen:
                        errors.append(
                            _value_error(file_name, line, name, f"duplicate value {value!r}")
                        )
                    else:
                        seen.add(value)

                for columns, seen in unique_together.items():
                    values_tuple = tuple(parsed.get(name) for name in columns)
                    if any(value is None for value in values_tuple):
                        continue
                    if values_tuple in seen:
                        errors.append(
                            f"{file_name}:{line}: duplicate combination of {', '.join(columns)}"
                        )
                    else:
                        seen.add(values_tuple)

                for column in spec["columns"]:
                    reference = column.get("reference")
                    value = parsed.get(column["name"])
                    if reference and value is not None:
                        references.append(
                            (file_name, line, column["name"], reference, value)
                        )
                parsed_rows[dataset_name].append(parsed)

    # Cross-dataset references.
    for file_name, line, column, reference, value in references:
        target_dataset, target_column = reference.split(".", 1)
        target_rows = parsed_rows.get(target_dataset, [])
        target_values = {row.get(target_column) for row in target_rows}
        if value not in target_values:
            errors.append(
                _value_error(
                    file_name,
                    line,
                    column,
                    f"reference {value!r} not found in {reference}",
                )
            )

    # Dataset-specific rules.
    for index, row in enumerate(parsed_rows.get("centres", []), start=2):
        if not row.get("centre_crm_id") and not row.get("centre_code"):
            errors.append(
                f"centres_v1.0.csv:{index}: centre_crm_id or centre_code is required"
            )

    material_units = {
        row.get("material_code"): row.get("unit")
        for row in parsed_rows.get("materials", [])
        if row.get("material_code")
    }
    serials: dict[str, int] = {}
    for index, row in enumerate(parsed_rows.get("equipment", []), start=2):
        if not row.get("centre_crm_id") and not row.get("centre_code"):
            errors.append(
                f"equipment_v1.0.csv:{index}: centre_crm_id or centre_code is required"
            )
        if not row.get("model_product_code") and not row.get("model_text"):
            errors.append(
                f"equipment_v1.0.csv:{index}: model_product_code or model_text is required"
            )
        install = row.get("install_date")
        warranty = row.get("warranty_until")
        if install and warranty and warranty < install:
            errors.append(
                f"equipment_v1.0.csv:{index}: warranty_until is before install_date"
            )
        serial = row.get("serial_number")
        if serial:
            if serial in serials:
                warnings.append(
                    f"equipment_v1.0.csv:{index}: duplicate serial_number {serial!r}; review before commit"
                )
            else:
                serials[serial] = index

    for index, row in enumerate(parsed_rows.get("prices", []), start=2):
        start = row.get("effective_from")
        end = row.get("effective_to")
        if start and end and end < start:
            errors.append(
                f"prices_v1.0.csv:{index}: effective_to is before effective_from"
            )

    for index, row in enumerate(parsed_rows.get("opening_stock", []), start=2):
        material_code = row.get("material_code")
        expected_unit = material_units.get(material_code)
        if expected_unit and row.get("unit") != expected_unit:
            errors.append(
                f"opening_stock_v1.0.csv:{index}: unit must match material unit {expected_unit!r}"
            )

    return {
        "datasets": rows_by_dataset,
        "rows": sum(rows_by_dataset.values()),
        "errors": errors,
        "warnings": warnings,
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--manifest", type=Path, default=DEFAULT_MANIFEST)
    parser.add_argument("--data-dir", type=Path)
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()

    manifest = load_manifest(args.manifest)
    data_dir = args.data_dir or ROOT / manifest["template_dir"]
    result = validate_pack(manifest, data_dir)

    if args.json:
        print(json.dumps({**result, "passed": not result["errors"]}, indent=2, sort_keys=True))
        return 1 if result["errors"] else 0

    print(
        f"Master-data templates: {len(result['datasets'])} datasets, "
        f"{result['rows']} rows"
    )
    for name, count in result["datasets"].items():
        print(f"  {name}: {count} rows")
    print(f"Warnings: {len(result['warnings'])}")
    for warning in result["warnings"]:
        print(f"  WARN {warning}")
    for error in result["errors"]:
        print(f"  ERROR {error}")
    if result["errors"]:
        print("Master-data templates FAILED")
        return 1
    print("Master-data templates PASSED")
    return 0


if __name__ == "__main__":
    sys.exit(main())
