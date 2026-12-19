"""R-04 contract migration: the legacy location columns are dropped safely."""

from __future__ import annotations

import uuid
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import Session

from app.db.models import StockLocation, User, UserStatus

BACKEND_DIR = Path(__file__).resolve().parents[1]


def _alembic_config(db_path: Path, monkeypatch) -> Config:
    url = f"sqlite:///{db_path}"
    monkeypatch.setenv("DATABASE_URL", url)
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_DIR / "migrations"))
    config.set_main_option("prepend_sys_path", str(BACKEND_DIR))
    config.set_main_option("sqlalchemy.url", url)
    return config


def _seed_pre_contract_rows(engine) -> None:
    with Session(engine) as db:
        admin = User(
            phone="+919000000077",
            name="Contract seed",
            status=UserStatus.ACTIVE,
        )
        location = StockLocation(
            code="STORE-A", name="Store A", kind="stores", active=True
        )
        db.add_all([admin, location])
        db.flush()
        # Seed the material with SQL limited to the 0021 schema: the ORM model
        # also carries columns added by later migrations (0025), and an ORM
        # insert against an older revision would reference them.
        material_id = uuid.uuid4()
        db.execute(
            text(
                "INSERT INTO materials "
                "(id, code, name, unit, active, unit_price_minor, serialised) "
                "VALUES (:id, 'DROP-M1', 'Drop part', 'pcs', 1, 0, 0)"
            ),
            {"id": material_id.hex},
        )
        # Seed the ledger with SQL limited to the 0021 schema: the ORM model
        # also carries condition, added by migration 0026.
        db.execute(
            text(
                "INSERT INTO inventory_transactions "
                "(id, material_id, transaction_type, quantity, unit, status, "
                "submitted_by, approved_by, location_id) "
                "VALUES (:id, :material_id, 'returned', 2, 'pcs', 'approved', "
                ":submitted_by, :approved_by, :location_id)"
            ),
            {
                "id": uuid.uuid4().hex,
                "material_id": material_id.hex,
                "submitted_by": admin.id.hex,
                "approved_by": admin.id.hex,
                "location_id": location.id.hex,
            },
        )
        db.commit()

    # Simulate rows written before the FK-only phase.
    with engine.begin() as connection:
        connection.execute(
            text(
                "UPDATE materials SET default_location_id = "
                "(SELECT id FROM stock_locations WHERE code = 'STORE-A'), "
                "default_stock_location = 'STORE-A' WHERE code = 'DROP-M1'"
            )
        )
        connection.execute(
            text("UPDATE inventory_transactions SET stock_location = 'STORE-A'")
        )


def test_0022_drops_columns_and_downgrade_restores_codes(tmp_path, monkeypatch):
    db_path = tmp_path / "migration-0022.db"
    config = _alembic_config(db_path, monkeypatch)
    command.upgrade(config, "0021")

    engine = create_engine(f"sqlite:///{db_path}")
    _seed_pre_contract_rows(engine)

    command.upgrade(config, "head")
    inspector = inspect(engine)
    assert "default_stock_location" not in {
        column["name"] for column in inspector.get_columns("materials")
    }
    assert "stock_location" not in {
        column["name"] for column in inspector.get_columns("inventory_transactions")
    }
    with Session(engine) as db:
        material = db.scalar(
            text("SELECT default_location_id FROM materials WHERE code = 'DROP-M1'")
        )
        assert material is not None

    command.downgrade(config, "0021")
    inspector = inspect(engine)
    assert "default_stock_location" in {
        column["name"] for column in inspector.get_columns("materials")
    }
    assert "stock_location" in {
        column["name"] for column in inspector.get_columns("inventory_transactions")
    }
    with engine.connect() as connection:
        assert connection.execute(
            text("SELECT default_stock_location FROM materials WHERE code = 'DROP-M1'")
        ).scalar_one() == "STORE-A"
        assert connection.execute(
            text("SELECT stock_location FROM inventory_transactions")
        ).scalar_one() == "STORE-A"

    command.upgrade(config, "head")
    engine.dispose()


def test_0022_refuses_to_drop_unmapped_legacy_values(tmp_path, monkeypatch):
    db_path = tmp_path / "migration-0022-guard.db"
    config = _alembic_config(db_path, monkeypatch)
    command.upgrade(config, "0021")

    engine = create_engine(f"sqlite:///{db_path}")
    with engine.begin() as connection:
        connection.execute(
            text(
                "INSERT INTO materials "
                "(id, code, name, unit, active, default_location_id, "
                "default_stock_location, unit_price_minor, serialised, "
                "created_at, updated_at) VALUES "
                "('00000000-0000-0000-0000-000000000001', 'BAD-M1', 'Bad part', "
                "'pcs', 1, NULL, 'NO-SUCH-STORE', 0, 0, CURRENT_TIMESTAMP, "
                "CURRENT_TIMESTAMP)"
            )
        )

    with pytest.raises(RuntimeError, match="Legacy location contract is not clean"):
        command.upgrade(config, "head")

    inspector = inspect(engine)
    assert "default_stock_location" in {
        column["name"] for column in inspector.get_columns("materials")
    }
    engine.dispose()
