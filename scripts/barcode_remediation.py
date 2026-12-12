#!/usr/bin/env python3
"""R-08: barcode remediation report and repair for master data.

Migration ``0016`` canonicalised barcodes and cleared later duplicates to NULL
so the partial unique index could be created. The cleared values were not
recorded (the migration is data-only), so the affected parts must be re-scanned
or confirmed by master data. This tool makes that loop explicit:

    # What is missing? Writes a re-scan worksheet (barcode column empty).
    python scripts/barcode_remediation.py --report --csv barcodes.csv

    # Apply the filled worksheet (audited via materials.update).
    python scripts/barcode_remediation.py --apply barcodes.csv --actor-phone +91...

    # CI / exit criterion: zero missing barcodes for active parts.
    python scripts/barcode_remediation.py --check

Run from the repository root against the configured database (DATABASE_URL or
``.env``) or pass ``--database-url``.
"""
from __future__ import annotations

import argparse
import csv
import sys
from pathlib import Path

from sqlalchemy import select

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.api_schemas.inventory import MaterialUpdate  # noqa: E402
from app.config import Settings  # noqa: E402
from app.db.models import Material, User  # noqa: E402
from app.db.session import build_engine, build_session_factory  # noqa: E402
from app.services import identity  # noqa: E402
from app.services import inventory as inventory_service  # noqa: E402

REPORT_FIELDS = [
    "code",
    "name",
    "part_number",
    "category",
    "serialised",
    "active",
    "barcode",
]


def _missing_materials(db, *, include_inactive: bool) -> list[Material]:
    stmt = select(Material).where(Material.barcode.is_(None))
    if not include_inactive:
        stmt = stmt.where(Material.active.is_(True))
    return list(db.scalars(stmt.order_by(Material.code)).all())


def report(db, *, include_inactive: bool, csv_path: Path | None) -> int:
    missing = _missing_materials(db, include_inactive=include_inactive)
    by_category: dict[str, int] = {}
    for material in missing:
        key = material.category or "(uncategorised)"
        by_category[key] = by_category.get(key, 0) + 1

    print(
        f"materials without barcode: {len(missing)} "
        f"({'all' if include_inactive else 'active only'})"
    )
    for category, count in sorted(by_category.items()):
        print(f"  {category}: {count}")

    if csv_path is not None:
        with csv_path.open("w", newline="", encoding="utf-8") as handle:
            writer = csv.DictWriter(handle, fieldnames=REPORT_FIELDS)
            writer.writeheader()
            for material in missing:
                writer.writerow(
                    {
                        "code": material.code,
                        "name": material.name,
                        "part_number": material.part_number or "",
                        "category": material.category or "",
                        "serialised": "true" if material.serialised else "false",
                        "active": "true" if material.active else "false",
                        "barcode": "",
                    }
                )
        print(f"worksheet written: {csv_path} (fill the barcode column and --apply)")
    return 0


def _read_worksheet(path: Path) -> list[dict[str, str]]:
    with path.open(newline="", encoding="utf-8-sig") as handle:
        reader = csv.DictReader(handle)
        if reader.fieldnames is None or "code" not in reader.fieldnames:
            raise SystemExit(f"{path}: expected a 'code' column")
        if "barcode" not in reader.fieldnames:
            raise SystemExit(f"{path}: expected a 'barcode' column")
        return [row for row in reader]


def apply_repairs(db, *, path: Path, actor: User, dry_run: bool) -> int:
    rows = _read_worksheet(path)
    if not rows:
        print("no rows to apply")
        return 0

    # Reject duplicate barcodes inside the worksheet before touching the DB:
    # if a barcode appears more than once, every row carrying it is refused
    # (no silent first-wins).
    parsed: list[tuple[int, str, str]] = []
    seen: dict[str, list[tuple[int, str]]] = {}
    errors: list[str] = []
    for index, row in enumerate(rows, start=2):
        code = (row.get("code") or "").strip()
        raw = (row.get("barcode") or "").strip()
        if not code:
            errors.append(f"line {index}: missing material code")
            continue
        if not raw:
            errors.append(f"line {index}: {code}: no barcode supplied")
            continue
        canonical = inventory_service.normalize_barcode(raw)
        if canonical is None:
            errors.append(f"line {index}: {code}: barcode is not usable")
            continue
        parsed.append((index, code, canonical))
        seen.setdefault(canonical, []).append((index, code))

    duplicated = {barcode for barcode, rows_ in seen.items() if len(rows_) > 1}
    planned: list[tuple[str, str]] = []
    for index, code, canonical in parsed:
        if canonical in duplicated:
            errors.append(
                f"line {index}: {code}: barcode {canonical} appears more than once "
                "in the worksheet"
            )
            continue
        planned.append((code, canonical))

    applied = 0
    for code, canonical in planned:
        material = db.scalar(select(Material).where(Material.code == code))
        if material is None:
            errors.append(f"{code}: no such material")
            continue
        if not material.active:
            errors.append(f"{code}: material is inactive")
            continue
        owner = db.scalar(
            select(Material).where(
                Material.barcode == canonical, Material.id != material.id
            )
        )
        if owner is not None:
            errors.append(f"{code}: barcode {canonical} already owned by {owner.code}")
            continue
        if dry_run:
            applied += 1
            continue
        try:
            inventory_service.update_material(
                db,
                material.id,
                MaterialUpdate(barcode=canonical),
                actor=actor,
            )
        except Exception as exc:  # conflict/validation from the service
            errors.append(f"{code}: {exc}")
            continue
        applied += 1

    action = "would apply" if dry_run else "applied"
    print(f"{action}: {applied}")
    if errors:
        print(f"rejected: {len(errors)}", file=sys.stderr)
        for message in errors:
            print(f"  {message}", file=sys.stderr)
        return 1
    return 0


def check(db, *, allow: set[str], include_inactive: bool) -> int:
    missing = [
        material
        for material in _missing_materials(db, include_inactive=include_inactive)
        if material.code not in allow
    ]
    if missing:
        print(
            f"FAIL: {len(missing)} active material(s) without a barcode "
            f"(allowed exceptions: {len(allow)})",
            file=sys.stderr,
        )
        for material in missing[:50]:
            print(f"  {material.code}  {material.name}", file=sys.stderr)
        if len(missing) > 50:
            print(f"  ... {len(missing) - 50} more", file=sys.stderr)
        return 1
    print(
        f"OK: every active material has a barcode "
        f"({len(allow)} documented exception(s))"
    )
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="R-08 barcode remediation")
    parser.add_argument("--database-url", default=None)
    parser.add_argument("--report", action="store_true", help="List/export missing barcodes.")
    parser.add_argument("--csv", default=None, help="Worksheet path for --report.")
    parser.add_argument("--apply", default=None, help="Apply a filled worksheet.")
    parser.add_argument("--dry-run", action="store_true", help="Validate an --apply without writing.")
    parser.add_argument("--check", action="store_true", help="Exit 1 if a required barcode is missing.")
    parser.add_argument(
        "--include-inactive",
        action="store_true",
        help="Include inactive materials in report/check.",
    )
    parser.add_argument(
        "--actor-phone",
        default=None,
        help="Active user recorded on each repair audit row (required for --apply).",
    )
    parser.add_argument(
        "--allow",
        action="append",
        default=[],
        help="Material code exempt from --check; repeat for each documented exception.",
    )
    args = parser.parse_args(argv)

    if not (args.report or args.apply or args.check):
        parser.error("choose at least one of --report, --apply or --check")
    if args.apply and not args.actor_phone:
        parser.error("--apply requires --actor-phone (the audit actor)")

    settings = Settings(database_url=args.database_url) if args.database_url else Settings()
    engine = build_engine(settings)
    try:
        factory = build_session_factory(engine)
        with factory() as db:
            if args.report:
                result = report(
                    db,
                    include_inactive=args.include_inactive,
                    csv_path=Path(args.csv) if args.csv else None,
                )
                if result:
                    return result
            if args.apply:
                phone = identity.normalize_phone(args.actor_phone or "")
                actor = db.scalar(select(User).where(User.phone == phone))
                if actor is None or actor.status.value != "active":
                    print(
                        f"actor {args.actor_phone} is not an active user",
                        file=sys.stderr,
                    )
                    return 2
                result = apply_repairs(
                    db,
                    path=Path(args.apply),
                    actor=actor,
                    dry_run=args.dry_run,
                )
                if result:
                    return result
            if args.check:
                return check(
                    db,
                    allow=set(args.allow),
                    include_inactive=args.include_inactive,
                )
        return 0
    finally:
        engine.dispose()


if __name__ == "__main__":
    raise SystemExit(main())
