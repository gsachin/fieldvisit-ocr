"""Tests for the R-04 legacy-location verifier."""

from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

from sqlalchemy import create_engine, text

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location(
    "legacy_locations", ROOT / "scripts" / "check_legacy_locations.py"
)
assert SPEC and SPEC.loader
legacy = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = legacy
SPEC.loader.exec_module(legacy)


def _engine(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'locations.db'}")
    with engine.begin() as connection:
        connection.execute(text("CREATE TABLE stock_locations (id TEXT PRIMARY KEY, code TEXT)"))
        connection.execute(
            text(
                "CREATE TABLE materials (id TEXT PRIMARY KEY, "
                "default_location_id TEXT, default_stock_location TEXT)"
            )
        )
        connection.execute(
            text(
                "CREATE TABLE inventory_transactions (id TEXT PRIMARY KEY, "
                "location_id TEXT, stock_location TEXT)"
            )
        )
    return engine


def test_contract_columns_are_detected(tmp_path):
    engine = _engine(tmp_path)
    assert legacy.legacy_columns_present(engine) is True
    engine.dispose()


def test_dropped_columns_report_as_complete(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'contract.db'}")
    with engine.begin() as connection:
        connection.execute(text("CREATE TABLE stock_locations (id TEXT PRIMARY KEY, code TEXT)"))
        connection.execute(
            text("CREATE TABLE materials (id TEXT PRIMARY KEY, default_location_id TEXT)")
        )
        connection.execute(
            text(
                "CREATE TABLE inventory_transactions "
                "(id TEXT PRIMARY KEY, location_id TEXT)"
            )
        )
    assert legacy.legacy_columns_present(engine) is False
    engine.dispose()


def test_clean_rows_pass(tmp_path):
    engine = _engine(tmp_path)
    with engine.begin() as connection:
        connection.execute(
            text("INSERT INTO stock_locations (id, code) VALUES ('l1', 'STORE-A')")
        )
        connection.execute(
            text(
                "INSERT INTO materials VALUES ('m1', 'l1', NULL), ('m2', NULL, NULL)"
            )
        )
        connection.execute(
            text(
                "INSERT INTO inventory_transactions VALUES "
                "('t1', 'l1', NULL), ('t2', NULL, 'LEGACY')"
            )
        )
    counts = legacy.audit_legacy_locations(engine)
    assert counts == {
        "material_mismatch": 0,
        "material_unmapped": 0,
        "transaction_mismatch": 0,
        "transaction_unmapped": 1,
    }
    engine.dispose()


def test_mismatch_and_unmapped_are_reported(tmp_path):
    engine = _engine(tmp_path)
    with engine.begin() as connection:
        connection.execute(
            text("INSERT INTO stock_locations (id, code) VALUES ('l1', 'STORE-A')")
        )
        connection.execute(
            text(
                "INSERT INTO materials VALUES "
                "('m1', 'l1', 'STORE-B'), ('m2', NULL, 'STORE-C')"
            )
        )
        connection.execute(
            text(
                "INSERT INTO inventory_transactions VALUES "
                "('t1', 'l1', 'STORE-B'), ('t2', NULL, 'STORE-C')"
            )
        )
    counts = legacy.audit_legacy_locations(engine)
    assert counts["material_mismatch"] == 1
    assert counts["material_unmapped"] == 1
    assert counts["transaction_mismatch"] == 1
    assert counts["transaction_unmapped"] == 1
    engine.dispose()
