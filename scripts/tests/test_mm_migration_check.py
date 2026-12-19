"""Tests for the MM migration preflight/postflight checker."""

from __future__ import annotations

import importlib.util
import sys
from decimal import Decimal
from pathlib import Path

from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session

ROOT = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location(
    "mm_migration_check", ROOT / "scripts" / "mm_migration_check.py"
)
assert SPEC and SPEC.loader
checker = importlib.util.module_from_spec(SPEC)
sys.modules[SPEC.name] = checker
SPEC.loader.exec_module(checker)

from app.db.models import (  # noqa: E402
    InventoryBalance,
    InventoryHold,
    InventoryTransaction,
    Material,
    StockLocation,
    User,
)
from app.db.models.enums import (  # noqa: E402
    InventoryTxnStatus,
    InventoryTxnType,
    UserStatus,
)
from app.db.session import create_schema  # noqa: E402


def _database(tmp_path, name: str = "mm-check.db") -> str:
    path = tmp_path / name
    engine = create_engine(f"sqlite:///{path}")
    create_schema(engine)
    engine.dispose()
    return f"sqlite:///{path}"


def _seed_actor(db) -> tuple[User, StockLocation, Material]:
    user = User(phone="+919800000099", name="MM check", status=UserStatus.ACTIVE)
    location = StockLocation(
        code="MM-CHECK", name="MM check store", kind="stores", active=True
    )
    material = Material(code="MM-M1", name="MM part", unit="pcs", active=True)
    db.add_all([user, location, material])
    db.flush()
    return user, location, material


def test_clean_database_passes(tmp_path, capsys):
    url = _database(tmp_path)
    assert checker.main(["--database-url", url]) == 0
    out = capsys.readouterr().out
    assert "duplicate part numbers: 0" in out
    assert "balance drift rows: 0" in out
    assert "OK: no duplicate part numbers" in out


def test_duplicate_part_numbers_fail(tmp_path, capsys):
    url = _database(tmp_path, "duplicates.db")
    engine = create_engine(url)
    try:
        with engine.begin() as connection:
            connection.execute(text("DROP INDEX ix_materials_part_number_unique"))
        with Session(engine) as db:
            db.add_all(
                [
                    Material(
                        code="DUP-1",
                        name="Duplicate one",
                        unit="pcs",
                        part_number="PN-DUP",
                    ),
                    Material(
                        code="DUP-2",
                        name="Duplicate two",
                        unit="pcs",
                        part_number="PN-DUP",
                    ),
                ]
            )
            db.commit()
    finally:
        engine.dispose()

    assert checker.main(["--database-url", url]) == 1
    out = capsys.readouterr().out
    assert "DUPLICATE part numbers: 1" in out
    assert "PN-DUP: 2" in out


def test_balance_drift_fails(tmp_path, capsys):
    url = _database(tmp_path, "drift.db")
    engine = create_engine(url)
    try:
        with Session(engine) as db:
            user, location, material = _seed_actor(db)
            db.add(
                InventoryTransaction(
                    material_id=material.id,
                    transaction_type=InventoryTxnType.RETURNED,
                    condition="new",
                    quantity=Decimal("5"),
                    unit="pcs",
                    status=InventoryTxnStatus.APPROVED,
                    submitted_by=user.id,
                    approved_by=user.id,
                    location_id=location.id,
                )
            )
            db.add(
                InventoryBalance(
                    material_id=material.id,
                    location_id=location.id,
                    on_hand=Decimal("5"),
                    new_quantity=Decimal("4"),  # deliberate drift
                    used_quantity=Decimal("0"),
                    proposed_signed=Decimal("0"),
                )
            )
            db.commit()
    finally:
        engine.dispose()

    assert checker.main(["--database-url", url]) == 1
    out = capsys.readouterr().out
    assert "balance drift rows: 1" in out
    assert "FAIL:" in out


def test_legacy_null_expiry_hold_is_a_strict_failure(tmp_path, capsys):
    url = _database(tmp_path, "legacy-hold.db")
    engine = create_engine(url)
    try:
        with Session(engine) as db:
            user, location, material = _seed_actor(db)
            db.add(
                InventoryHold(
                    material_id=material.id,
                    location_id=location.id,
                    quantity=Decimal("1"),
                    source_type="manual",
                    status="active",
                    expires_at=None,
                    created_by=user.id,
                )
            )
            db.commit()
    finally:
        engine.dispose()

    assert checker.main(["--database-url", url]) == 0
    assert "WARNING active holds with NULL expiry: 1" in capsys.readouterr().out

    assert checker.main(["--database-url", url, "--strict"]) == 1
    assert "FAIL:" in capsys.readouterr().out
