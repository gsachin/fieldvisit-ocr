#!/usr/bin/env python3
"""Production preflight/postflight check for MM migrations 0025/0026.

Run against a staging copy before and after the migrations:

    python scripts/mm_migration_check.py --check
    python scripts/mm_migration_check.py --check --strict

The check is read-only. It fails when:
* a non-null part number is duplicated (migration 0025's unique index cannot
  be created);
* an inventory transaction has a missing/invalid condition (migration 0026);
* the materialised balance projection drifts from the append-only ledger.

Active holds with a NULL expiry are reported as a policy warning (migration
0026/DG-MM-06); ``--strict`` makes them a failure for operators who intend to
backfill legacy holds. No data is changed.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

from sqlalchemy import create_engine, inspect, text

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.config import Settings  # noqa: E402
from app.db.session import build_session_factory  # noqa: E402
from app.services import inventory as inventory_service  # noqa: E402


def duplicate_part_numbers(engine) -> list[tuple[str, int]]:
    with engine.connect() as connection:
        rows = connection.execute(
            text(
                """
                SELECT part_number, count(*) AS duplicate_count
                FROM materials
                WHERE part_number IS NOT NULL
                GROUP BY part_number
                HAVING count(*) > 1
                ORDER BY part_number
                """
            )
        ).all()
    return [(str(part_number), int(count)) for part_number, count in rows]


def legacy_null_expiry_holds(engine) -> list[dict]:
    with engine.connect() as connection:
        rows = connection.execute(
            text(
                """
                SELECT id, material_id, location_id, quantity, created_at
                FROM inventory_holds
                WHERE status = 'active' AND expires_at IS NULL
                ORDER BY created_at
                """
            )
        ).all()
    return [
        {
            "id": str(row[0]),
            "material_id": str(row[1]),
            "location_id": str(row[2]),
            "quantity": float(row[3]),
            "created_at": row[4],
        }
        for row in rows
    ]


def condition_counts(engine) -> dict[str, int] | None:
    inspector = inspect(engine)
    columns = {
        column["name"] for column in inspector.get_columns("inventory_transactions")
    }
    if "condition" not in columns:
        return None
    with engine.connect() as connection:
        rows = connection.execute(
            text(
                "SELECT condition, count(*) FROM inventory_transactions "
                "GROUP BY condition"
            )
        ).all()
    return {str(condition): int(count) for condition, count in rows}


def table_counts(engine) -> dict[str, int]:
    counts: dict[str, int] = {}
    with engine.connect() as connection:
        for table in (
            "materials",
            "inventory_transactions",
            "inventory_balances",
            "inventory_holds",
        ):
            counts[table] = int(
                connection.execute(text(f"SELECT count(*) FROM {table}")).scalar_one()
            )
    return counts


def balance_drift(engine) -> list[dict]:
    factory = build_session_factory(engine)
    with factory() as db:
        return inventory_service.balance_drift(db)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--database-url", default=None)
    parser.add_argument(
        "--check",
        action="store_true",
        help="read-only check (the default; kept explicit for runbooks/CI)",
    )
    parser.add_argument(
        "--strict",
        action="store_true",
        help="fail when active holds have a NULL expiry",
    )
    args = parser.parse_args(argv)

    url = args.database_url or Settings().database_url
    engine = create_engine(url)
    try:
        duplicates = duplicate_part_numbers(engine)
        legacy_holds = legacy_null_expiry_holds(engine)
        conditions = condition_counts(engine)
        counts = table_counts(engine)
        drift = balance_drift(engine)
    finally:
        engine.dispose()

    print("MM migration check (read-only)")
    for table, count in counts.items():
        print(f"  {table}: {count}")
    if conditions is None:
        print("  condition column: absent (pre-0026)")
        invalid_conditions = 0
    else:
        invalid = {
            key: value
            for key, value in conditions.items()
            if key not in ("new", "used")
        }
        summary = ", ".join(
            f"{key}={value}" for key, value in sorted(conditions.items())
        )
        print(f"  condition rows: {summary or '0'}")
        invalid_conditions = sum(invalid.values())

    if duplicates:
        print(f"DUPLICATE part numbers: {len(duplicates)}")
        for part_number, count in duplicates[:20]:
            print(f"  {part_number}: {count}")
    else:
        print("  duplicate part numbers: 0")

    print(f"  balance drift rows: {len(drift)}")
    for row in drift[:20]:
        print(
            f"  drift {row['material_id']} {row['location_id']} "
            f"{row['field']}: expected {row['expected']} actual {row['actual']}"
        )

    if legacy_holds:
        oldest = legacy_holds[0]["created_at"]
        print(
            f"WARNING active holds with NULL expiry: {len(legacy_holds)} "
            f"(oldest {oldest})"
        )
    else:
        print("  active holds with NULL expiry: 0")

    problems = len(duplicates) + len(drift) + invalid_conditions
    if args.strict:
        problems += len(legacy_holds)
    if problems:
        print(f"FAIL: {problems} migration-readiness problem(s).")
        return 1
    print("OK: no duplicate part numbers, condition issues or balance drift.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
