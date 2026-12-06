#!/usr/bin/env python3
"""Run a production-like master-data import dry run.

Generates a deterministic synthetic extract (or accepts a real extract), runs the
P0-21 validator, produces an error report, reconciles accepted/rejected rows,
measures timing and rehearses batch staging plus rollback. No database writes.

Run from the repository root:

    python3 scripts/run_import_dry_run.py --profile production-like \
        --report-json docs/build-brds/delta/import/dry-run/dry_run_v1.0.json \
        --error-csv docs/build-brds/delta/import/dry-run/error_report_v1.0.csv
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import importlib.util
import json
import re
import shutil
import sys
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

try:
    import resource
except ImportError:  # Windows has no getrusage; RSS reporting is best-effort.
    resource = None  # type: ignore[assignment]

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_MANIFEST = ROOT / "architecture" / "master_data_templates.json"
ERROR_RE = re.compile(
    r"^(?P<file>[^:]+):(?P<line>\d+):(?:(?P<column>[^:]+): )?(?P<message>.*)$"
)
ERROR_CATEGORIES = (
    "required",
    "format",
    "enum",
    "date",
    "duplicate",
    "reference",
    "cross_field",
    "header",
    "other",
)

PROFILES: dict[str, dict[str, Any]] = {
    "small": {
        "rows": {"models": 10, "centres": 100, "equipment": 200, "materials": 50},
        "prices_per_material": 2,
        "opening_per_material": 3,
        "defects": {
            "centres": {"invalid_pin": 3, "missing_name": 2, "duplicate_code": 1},
            "equipment": {"unknown_centre": 3, "warranty_before_install": 2, "missing_model": 1},
            "materials": {"missing_name": 2, "missing_unit": 1},
            "prices": {"invalid_gst": 2, "duplicate_combination": 1, "date_order": 2},
            "opening_stock": {"unit_mismatch": 2, "zero_quantity": 1, "duplicate_batch": 1},
        },
    },
    "production-like": {
        "rows": {"models": 50, "centres": 3000, "equipment": 6000, "materials": 1500},
        "prices_per_material": 2,
        "opening_per_material": 3,
        "defects": {
            "centres": {"invalid_pin": 30, "missing_name": 15, "duplicate_code": 10},
            "equipment": {"unknown_centre": 30, "warranty_before_install": 15, "missing_model": 10},
            "materials": {"missing_name": 15, "missing_unit": 10},
            "prices": {"invalid_gst": 15, "duplicate_combination": 10, "date_order": 10},
            "opening_stock": {"unit_mismatch": 15, "zero_quantity": 10, "duplicate_batch": 10},
        },
    },
}


def load_validator():
    path = Path(__file__).with_name("check_master_data_templates.py")
    spec = importlib.util.spec_from_file_location("master_data_templates", path)
    if spec is None or spec.loader is None:
        raise RuntimeError("Cannot load the master-data validator.")
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


def row_counts(profile: str) -> dict[str, int]:
    config = PROFILES[profile]
    counts = dict(config["rows"])
    counts["prices"] = counts["materials"] * config["prices_per_material"]
    counts["opening_stock"] = counts["materials"] * config["opening_per_material"]
    return counts


def _blank(columns: list[dict[str, Any]]) -> dict[str, str]:
    return {column["name"]: "" for column in columns}


def _dataset_rows(
    manifest: dict[str, Any],
    counts: dict[str, int],
    profile: str,
    clean: bool,
) -> tuple[dict[str, list[dict[str, str]]], dict[str, int]]:
    models: list[dict[str, str]] = []
    for index in range(counts["models"]):
        values = _blank(manifest["datasets"]["models"]["columns"])
        values.update(
            {
                "product_code": f"MOD-{index:05d}",
                "name": f"Demo Model {index:05d}",
                "brand": "Anita",
                "family": "Demo",
                "active": "true",
                "website_published": "false",
                "public_description": "",
            }
        )
        models.append(values)

    centres: list[dict[str, str]] = []
    for index in range(counts["centres"]):
        values = _blank(manifest["datasets"]["centres"]["columns"])
        values.update(
            {
                "centre_crm_id": "",
                "centre_code": f"C-{index:06d}",
                "centre_name": f"Demo Centre {index:06d}",
                "owner_name": f"Demo Owner {index:06d}",
                "contact_name": f"Demo Contact {index:06d}",
                "phones": "+919876543210",
                "services": "CT scan|X-ray",
                "working_hours": "9 AM to 8 PM",
                "address_line1": f"{index} Demo Road",
                "address_line2": "",
                "locality": "Demo Locality",
                "district": "Pune",
                "state": "Maharashtra",
                "pin": "411001",
                "post_office": "Pune City",
                "post_office_name": "Pune City",
                "latitude": "18.520400",
                "longitude": "73.856700",
                "status": "active",
            }
        )
        centres.append(values)

    equipment: list[dict[str, str]] = []
    for index in range(counts["equipment"]):
        values = _blank(manifest["datasets"]["equipment"]["columns"])
        values.update(
            {
                "equipment_crm_id": "",
                "centre_crm_id": "",
                "centre_code": centres[index % len(centres)]["centre_code"],
                "model_product_code": models[index % len(models)]["product_code"],
                "make": "Anita",
                "model_text": "",
                "serial_number": f"SN-{index:08d}",
                "asset_ref": f"ASSET-{index:08d}",
                "status": "active",
                "install_date": "2024-04-15",
                "warranty_until": "2027-04-14",
                "contract_status": "warranty",
                "contract_ref": "",
                "software_version": "1.0.0",
            }
        )
        equipment.append(values)

    materials: list[dict[str, str]] = []
    for index in range(counts["materials"]):
        values = _blank(manifest["datasets"]["materials"]["columns"])
        values.update(
            {
                "material_code": f"PART-{index:06d}",
                "part_number": f"PN-{index:06d}",
                "name": f"Demo Part {index:06d}",
                "description": "Demo part for dry run",
                "category": "Consumables",
                "unit": "pcs",
                "active": "true",
                "default_stock_location": "WH-PUNE",
                "minimum_level": "5.000",
                "barcode": f"89{index:011d}",
                "image_ref": f"demo://parts/part-{index:06d}.png",
                "hsn_sac": "90229090",
            }
        )
        materials.append(values)

    prices: list[dict[str, str]] = []
    for material in materials:
        for sequence, (price, start, end) in enumerate(
            (("1250.00", "2026-04-01", "2026-09-30"), ("1350.00", "2026-10-01", ""))
        ):
            values = _blank(manifest["datasets"]["prices"]["columns"])
            values.update(
                {
                    "material_code": material["material_code"],
                    "currency": "INR",
                    "sale_price_inr": price,
                    "gst_rate_percent": "18",
                    "effective_from": start,
                    "effective_to": end,
                    "note": f"Demo price {sequence + 1}",
                }
            )
            prices.append(values)

    opening: list[dict[str, str]] = []
    for material in materials:
        for sequence, (location, quantity, valuation) in enumerate(
            (
                ("WH-PUNE", "10.000", "12500.00"),
                ("SITE-VAN-01", "2.000", "2500.00"),
                ("WH-DELHI", "5.000", "6250.00"),
            )
        ):
            values = _blank(manifest["datasets"]["opening_stock"]["columns"])
            values.update(
                {
                    "opening_batch": f"OPEN-{len(opening):08d}",
                    "material_code": material["material_code"],
                    "stock_location": location,
                    "quantity": quantity,
                    "unit": "pcs",
                    "as_of_date": "2026-11-01",
                    "valuation_inr": valuation,
                    "remarks": f"Demo opening balance {sequence + 1}",
                }
            )
            opening.append(values)

    rows = {
        "models": models,
        "centres": centres,
        "equipment": equipment,
        "materials": materials,
        "prices": prices,
        "opening_stock": opening,
    }
    expected: dict[str, int] = {name: 0 for name in rows}

    if clean:
        return rows, expected

    defects = PROFILES[profile]["defects"]
    for name, count in defects.get("centres", {}).items():
        expected["centres"] += count
    for name, count in defects.get("equipment", {}).items():
        expected["equipment"] += count
    for name, count in defects.get("materials", {}).items():
        expected["materials"] += count
    for name, count in defects.get("prices", {}).items():
        expected["prices"] += count
    for name, count in defects.get("opening_stock", {}).items():
        expected["opening_stock"] += count

    def segments(total: int, counts: dict[str, int]) -> dict[str, range]:
        start = total - sum(counts.values())
        result: dict[str, range] = {}
        cursor = start
        for defect_name, count in counts.items():
            result[defect_name] = range(cursor, cursor + count)
            cursor += count
        return result

    centre_segments = segments(len(centres), defects.get("centres", {}))
    for index in centre_segments.get("invalid_pin", ()):
        centres[index]["pin"] = "12345"
    for index in centre_segments.get("missing_name", ()):
        centres[index]["centre_name"] = ""
    renamed_centres: dict[str, str] = {}
    for index in centre_segments.get("duplicate_code", ()):
        old_code = centres[index]["centre_code"]
        centres[index]["centre_code"] = centres[0]["centre_code"]
        renamed_centres[old_code] = centres[0]["centre_code"]
    for row in equipment:
        if row["centre_code"] in renamed_centres:
            row["centre_code"] = renamed_centres[row["centre_code"]]

    equipment_segments = segments(len(equipment), defects.get("equipment", {}))
    for index in equipment_segments.get("unknown_centre", ()):
        equipment[index]["centre_code"] = "C-MISSING"
    for index in equipment_segments.get("warranty_before_install", ()):
        equipment[index]["install_date"] = "2025-01-01"
        equipment[index]["warranty_until"] = "2024-01-01"
    for index in equipment_segments.get("missing_model", ()):
        equipment[index]["model_product_code"] = ""
        equipment[index]["model_text"] = ""

    material_segments = segments(len(materials), defects.get("materials", {}))
    for index in material_segments.get("missing_name", ()):
        materials[index]["name"] = ""
    for index in material_segments.get("missing_unit", ()):
        materials[index]["unit"] = ""

    price_segments = segments(len(prices), defects.get("prices", {}))
    for index in price_segments.get("invalid_gst", ()):
        prices[index]["gst_rate_percent"] = "99"
    for index in price_segments.get("duplicate_combination", ()):
        prices[index]["material_code"] = prices[0]["material_code"]
        prices[index]["effective_from"] = prices[0]["effective_from"]
    for index in price_segments.get("date_order", ()):
        prices[index]["effective_from"] = "2026-10-01"
        prices[index]["effective_to"] = "2026-09-30"

    # Unit mismatches are injected on early opening rows so they never collide
    # with materials whose unit is intentionally missing at the end of the file.
    unit_mismatches = defects.get("opening_stock", {}).get("unit_mismatch", 0)
    for index in range(unit_mismatches):
        opening[index]["unit"] = "litre"
    opening_segments = segments(len(opening), defects.get("opening_stock", {}))
    for index in opening_segments.get("zero_quantity", ()):
        opening[index]["quantity"] = "0.000"
    for index in opening_segments.get("duplicate_batch", ()):
        opening[index]["opening_batch"] = opening[0]["opening_batch"]

    return rows, expected


def generate_extract(
    manifest: dict[str, Any],
    profile: str,
    target: Path,
    clean: bool,
) -> dict[str, int]:
    counts = row_counts(profile)
    rows, expected = _dataset_rows(manifest, counts, profile, clean)
    target.mkdir(parents=True, exist_ok=True)
    for name in manifest["import_order"]:
        spec = manifest["datasets"][name]
        headers = [column["name"] for column in spec["columns"]]
        with (target / spec["file"]).open("w", newline="", encoding="utf-8") as handle:
            writer = csv.DictWriter(handle, fieldnames=headers, lineterminator="\n")
            writer.writeheader()
            writer.writerows(rows[name])
    return expected


def _sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _categorise(message: str) -> str:
    if "required value is missing" in message:
        return "required"
    if "header mismatch" in message or "file is missing" in message or "more columns" in message:
        return "header"
    if "duplicate" in message:
        return "duplicate"
    if "not found in" in message:
        return "reference"
    if "must be one of" in message:
        return "enum"
    if "must use YYYY-MM-DD" in message or "not a valid date" in message or "before" in message:
        return "date"
    if "unit must match" in message or "is required" in message:
        return "cross_field"
    if (
        "must be true or false" in message
        or "must be a decimal" in message
        or "must be an integer" in message
        or "does not match" in message
        or "longer than" in message
        or "more than" in message
        or "decimal places" in message
        or "must be >=" in message
        or "must be <=" in message
        or "must be >" in message
        or "E.164" in message
        or "empty list item" in message
    ):
        return "format"
    return "other"


def _parse_errors(
    manifest: dict[str, Any],
    errors: list[str],
) -> list[dict[str, Any]]:
    file_to_dataset = {
        spec["file"]: name for name, spec in manifest["datasets"].items()
    }
    details: list[dict[str, Any]] = []
    for error in errors:
        match = ERROR_RE.match(error)
        if match:
            file_name = match.group("file")
            details.append(
                {
                    "dataset": file_to_dataset.get(file_name, "unknown"),
                    "file": file_name,
                    "row": int(match.group("line")),
                    "column": match.group("column") or "",
                    "category": _categorise(match.group("message")),
                    "message": match.group("message").strip(),
                }
            )
        else:
            file_name = error.split(":", 1)[0]
            details.append(
                {
                    "dataset": file_to_dataset.get(file_name, "unknown"),
                    "file": file_name,
                    "row": None,
                    "column": "",
                    "category": "header",
                    "message": error,
                }
            )
    return details


def run_dry_run(
    manifest: dict[str, Any],
    validator,
    *,
    profile: str,
    clean: bool,
    data_dir: Path,
    work_dir: Path,
    keep_staging: bool = False,
    expected_rejected: dict[str, int] | None = None,
) -> dict[str, Any]:
    started = time.perf_counter()
    validate_started = time.perf_counter()
    result = validator.validate_pack(manifest, data_dir)
    validate_seconds = time.perf_counter() - validate_started

    details = _parse_errors(manifest, result["errors"])
    rejected_rows: dict[str, int] = {name: 0 for name in result["datasets"]}
    rejected_seen: set[tuple[str, int]] = set()
    for detail in details:
        if detail["row"] is None:
            continue
        key = (detail["file"], detail["row"])
        if key in rejected_seen:
            continue
        rejected_seen.add(key)
        if detail["dataset"] in rejected_rows:
            rejected_rows[detail["dataset"]] += 1

    per_dataset: dict[str, dict[str, int | float]] = {}
    total_accepted = 0
    total_rejected = 0
    total_errors = 0
    for name, rows in result["datasets"].items():
        dataset_errors = sum(1 for detail in details if detail["dataset"] == name)
        accepted = rows - rejected_rows[name]
        per_dataset[name] = {
            "rows": rows,
            "accepted": accepted,
            "rejected": rejected_rows[name],
            "errors": dataset_errors,
        }
        total_accepted += accepted
        total_rejected += rejected_rows[name]
        total_errors += dataset_errors

    categories = {category: 0 for category in ERROR_CATEGORIES}
    for detail in details:
        categories[detail["category"]] += 1

    files: dict[str, dict[str, Any]] = {}
    for name in manifest["import_order"]:
        path = data_dir / manifest["datasets"][name]["file"]
        files[name] = {
            "file": path.name,
            "bytes": path.stat().st_size,
            "sha256": _sha256(path),
            "rows": result["datasets"][name],
        }

    batch_id = f"{profile}-{'clean' if clean else 'defects'}-{datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')}"
    staging_dir = work_dir / f"staging-{batch_id}"
    staging_dir.mkdir(parents=True, exist_ok=False)
    stage_started = time.perf_counter()
    for name in manifest["import_order"]:
        shutil.copy2(data_dir / manifest["datasets"][name]["file"], staging_dir)
    (staging_dir / "batch_manifest.json").write_text(
        json.dumps(
            {
                "batch_id": batch_id,
                "profile": profile,
                "clean": clean,
                "rows": result["rows"],
                "accepted": total_accepted,
                "rejected": total_rejected,
                "files": files,
            },
            indent=2,
            sort_keys=True,
        ),
        encoding="utf-8",
    )
    stage_seconds = time.perf_counter() - stage_started

    rollback_started = time.perf_counter()
    if keep_staging:
        staging_removed = False
    else:
        shutil.rmtree(staging_dir)
        staging_removed = not staging_dir.exists()
    rollback_seconds = time.perf_counter() - rollback_started

    expected_total = (
        sum(expected_rejected.values()) if expected_rejected is not None else None
    )
    expected_match = (
        expected_total is not None and total_rejected == expected_total
    )
    counts_match = all(
        item["accepted"] + item["rejected"] == item["rows"]
        for item in per_dataset.values()
    )
    reconciliation_ok = counts_match and (expected_match if expected_total is not None else True)

    total_seconds = time.perf_counter() - started
    if resource is not None:
        rss = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
        max_rss_mb = (
            round(rss / (1024 * 1024), 1) if sys.platform == "darwin" else round(rss / 1024, 1)
        )
    else:
        max_rss_mb = 0.0

    return {
        "report_version": "1.0",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "profile": profile,
        "clean": clean,
        "source": "synthetic" if expected_rejected is not None else "provided",
        "files": files,
        "datasets": per_dataset,
        "totals": {
            "rows": result["rows"],
            "accepted": total_accepted,
            "rejected": total_rejected,
            "errors": total_errors,
            "warnings": len(result["warnings"]),
        },
        "error_categories": categories,
        "warnings": result["warnings"],
        "timings_seconds": {
            "validation": round(validate_seconds, 3),
            "staging": round(stage_seconds, 3),
            "rollback": round(rollback_seconds, 3),
            "total": round(total_seconds, 3),
        },
        "throughput_rows_per_second": (
            round(result["rows"] / validate_seconds, 1) if validate_seconds else None
        ),
        "max_rss_mb": max_rss_mb,
        "reconciliation": {
            "ok": reconciliation_ok,
            "counts_match": counts_match,
            "expected_rejected": expected_rejected,
            "expected_match": expected_match if expected_total is not None else None,
        },
        "rollback": {
            "batch_id": batch_id,
            "staged_files": len(manifest["import_order"]),
            "staged_rows": result["rows"],
            "staging_removed": staging_removed,
            "duration_seconds": round(rollback_seconds, 3),
        },
        "limitations": [
            "Synthetic values; real client extract still required.",
            "No product import API or staging tables (MST-08/AUD-05).",
            "Opening stock cannot be committed until INV-06.",
            "No database writes were made.",
        ],
        "error_details": details,
    }


def write_error_csv(report: dict[str, Any], path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(
            handle,
            fieldnames=["dataset", "file", "row", "column", "category", "message"],
            lineterminator="\n",
        )
        writer.writeheader()
        for detail in report["error_details"]:
            writer.writerow(
                {
                    "dataset": detail["dataset"],
                    "file": detail["file"],
                    "row": detail["row"] if detail["row"] is not None else "",
                    "column": detail["column"],
                    "category": detail["category"],
                    "message": detail["message"],
                }
            )


def public_report(report: dict[str, Any]) -> dict[str, Any]:
    return {key: value for key, value in report.items() if key != "error_details"}


def print_summary(report: dict[str, Any]) -> None:
    print(
        f"Import dry run: {report['profile']} "
        f"({'clean' if report['clean'] else 'defect-injected'}), "
        f"{report['totals']['rows']} rows"
    )
    for name, item in report["datasets"].items():
        print(
            f"  {name}: {item['rows']} rows, {item['accepted']} accepted, "
            f"{item['rejected']} rejected, {item['errors']} errors"
        )
    print(
        f"Totals: {report['totals']['accepted']} accepted, "
        f"{report['totals']['rejected']} rejected, {report['totals']['errors']} errors"
    )
    reconciliation = report["reconciliation"]
    print(
        f"Reconciliation: {'OK' if reconciliation['ok'] else 'FAILED'} "
        f"(counts_match={reconciliation['counts_match']}, "
        f"expected_match={reconciliation['expected_match']})"
    )
    timings = report["timings_seconds"]
    print(
        f"Timing: validation {timings['validation']}s, total {timings['total']}s, "
        f"{report['throughput_rows_per_second']} rows/s, max RSS {report['max_rss_mb']} MB"
    )
    print(
        f"Rollback: staged {report['rollback']['staged_rows']} rows, "
        f"removed={report['rollback']['staging_removed']}, "
        f"{report['rollback']['duration_seconds']}s"
    )


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--manifest", type=Path, default=DEFAULT_MANIFEST)
    parser.add_argument("--profile", choices=sorted(PROFILES), default="production-like")
    parser.add_argument("--clean", action="store_true")
    parser.add_argument("--data-dir", type=Path)
    parser.add_argument("--report-json", type=Path)
    parser.add_argument("--error-csv", type=Path)
    parser.add_argument("--keep-staging", action="store_true")
    parser.add_argument("--json", action="store_true")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    if args.data_dir is not None and args.clean:
        parser.error("--clean cannot be used with --data-dir")

    validator = load_validator()
    manifest = validator.load_manifest(args.manifest)

    with tempfile.TemporaryDirectory(prefix="anita-import-dry-run-") as temp:
        work_dir = Path(temp)
        expected_rejected: dict[str, int] | None = None
        if args.data_dir is None:
            data_dir = work_dir / "extract"
            expected_rejected = generate_extract(
                manifest, args.profile, data_dir, args.clean
            )
        else:
            data_dir = args.data_dir

        report = run_dry_run(
            manifest,
            validator,
            profile=args.profile,
            clean=args.clean,
            data_dir=data_dir,
            work_dir=work_dir,
            keep_staging=args.keep_staging,
            expected_rejected=expected_rejected,
        )

        if args.report_json:
            args.report_json.parent.mkdir(parents=True, exist_ok=True)
            args.report_json.write_text(
                json.dumps(public_report(report), indent=2, sort_keys=True) + "\n",
                encoding="utf-8",
            )
        if args.error_csv:
            write_error_csv(report, args.error_csv)

        if args.json:
            print(json.dumps(public_report(report), indent=2, sort_keys=True))
        else:
            print_summary(report)

        if args.check and not report["reconciliation"]["ok"]:
            return 1
        return 0


if __name__ == "__main__":
    sys.exit(main())
