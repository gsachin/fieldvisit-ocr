#!/usr/bin/env python3
"""R-04 verification: legacy location strings must agree with the FK.

The expand/contract migration (0015) kept ``materials.default_stock_location``
and ``inventory_transactions.stock_location`` as display/fallback columns. New
writes are FK-only; this report proves the legacy values still agree with the
master before the columns can be dropped.

Run from the repository root:

    backend/.venv/Scripts/python.exe scripts/check_legacy_locations.py --strict
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

from sqlalchemy import create_engine, inspect, text

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))

from app.config import Settings  # noqa: E402

QUERIES = {
    "material_mismatch": """
        SELECT count(*) FROM materials m
        JOIN stock_locations l ON l.id = m.default_location_id
        WHERE m.default_stock_location IS NOT NULL
          AND lower(trim(m.default_stock_location)) <> lower(trim(l.code))
    """,
    "material_unmapped": """
        SELECT count(*) FROM materials
        WHERE default_stock_location IS NOT NULL
          AND default_location_id IS NULL
    """,
    "transaction_mismatch": """
        SELECT count(*) FROM inventory_transactions t
        JOIN stock_locations l ON l.id = t.location_id
        WHERE t.stock_location IS NOT NULL
          AND lower(trim(t.stock_location)) <> lower(trim(l.code))
    """,
    "transaction_unmapped": """
        SELECT count(*) FROM inventory_transactions
        WHERE stock_location IS NOT NULL
          AND location_id IS NULL
    """,
}


def legacy_columns_present(engine) -> bool:
    """True while either expand-phase column still exists."""
    inspector = inspect(engine)
    material_cols = {col["name"] for col in inspector.get_columns("materials")}
    transaction_cols = {
        col["name"] for col in inspector.get_columns("inventory_transactions")
    }
    return (
        "default_stock_location" in material_cols
        or "stock_location" in transaction_cols
    )


def audit_legacy_locations(engine) -> dict[str, int]:
    result: dict[str, int] = {}
    with engine.connect() as connection:
        for name, query in QUERIES.items():
            result[name] = int(connection.execute(text(query)).scalar_one())
    return result


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--database-url", default=None)
    parser.add_argument("--strict", action="store_true")
    args = parser.parse_args()

    url = args.database_url or Settings().database_url
    engine = create_engine(url)
    try:
        if not legacy_columns_present(engine):
            print("Legacy location columns are absent; contract complete.")
            return 0
        counts = audit_legacy_locations(engine)
    finally:
        engine.dispose()

    for name, count in counts.items():
        print(f"{name}: {count}")
    problems = sum(counts.values())
    if problems:
        print(
            "Legacy location values are not safe to drop; map or correct them first."
        )
        return 1 if args.strict else 0
    print("Legacy location values agree with the FK master.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
