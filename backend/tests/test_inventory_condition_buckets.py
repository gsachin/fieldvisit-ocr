"""DG-MM-01 / US-MM-00: stock condition and condition-based buckets."""

from __future__ import annotations

import uuid
from decimal import Decimal
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, select, text
from sqlalchemy.orm import Session

from app.db.models import (
    InventoryBalance,
    InventoryTransaction,
    StockLocation,
    User,
)
from app.db.models.enums import InventoryTxnType, UserStatus
from app.services import inventory as inventory_service
from tests.conftest import ADMIN_PHONE, SERVICE_KEY
from tests.step5_support import add_material, approve_material, in_progress_ticket

ADMIN_HEADERS = {
    "X-Service-Key": SERVICE_KEY,
    "X-Actor-Phone": ADMIN_PHONE,
}
BACKEND_DIR = Path(__file__).resolve().parents[1]


def _location(client, *, code: str, key: str) -> dict:
    response = client.post(
        "/v1/stock-locations",
        json={"code": code, "name": code, "kind": "stores"},
        headers={**ADMIN_HEADERS, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _material(client, *, code: str, location_id: str, key: str) -> dict:
    response = client.post(
        "/v1/materials",
        json={
            "code": code,
            "name": code,
            "unit": "pcs",
            "default_location_id": location_id,
        },
        headers={**ADMIN_HEADERS, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _availability(client, **params) -> dict:
    response = client.get(
        "/v1/inventory/availability", params=params, headers=ADMIN_HEADERS
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_condition_buckets_use_condition_not_sign(
    client, headers, approved_centre, mobile_headers
):
    location = _location(client, code="DG1-LOC", key="dg1-loc")
    material = _material(
        client, code="DG1-MAT", location_id=location["id"], key="dg1-mat"
    )
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="dg1-ticket"
    )

    seed = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        transaction_type="returned",
        quantity=10,
        key="dg1-seed",
    )
    assert seed.status_code == 201, seed.text
    assert seed.json()["condition"] == "new"
    approve_material(client, headers, seed.json()["id"], key="dg1-seed-ok")

    # A new part consumed with condition=new reduces new stock (not used flow).
    used_new = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        transaction_type="used",
        quantity=2,
        condition="new",
        key="dg1-used-new",
    )
    assert used_new.status_code == 201, used_new.text
    assert used_new.json()["condition"] == "new"
    approve_material(client, headers, used_new.json()["id"], key="dg1-used-new-ok")

    row = _availability(client, material_id=material["id"], location_id=location["id"])[
        "items"
    ][0]
    assert row["on_hand"] == 8
    assert row["new_quantity"] == 8
    assert row["used_collected_quantity"] == 0

    # A used/collected part adds to the used flow without touching new stock.
    used_used = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        transaction_type="used",
        quantity=3,
        condition="used",
        key="dg1-used-used",
    )
    assert used_used.status_code == 201, used_used.text
    assert used_used.json()["condition"] == "used"
    approve_material(client, headers, used_used.json()["id"], key="dg1-used-used-ok")

    row = _availability(client, material_id=material["id"], location_id=location["id"])[
        "items"
    ][0]
    assert row["on_hand"] == 5
    assert row["new_quantity"] == 8
    assert row["used_collected_quantity"] == 3

    # A used part returned to stock is used-condition and adds to the flow.
    returned_used = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        transaction_type="returned",
        quantity=4,
        condition="used",
        key="dg1-returned-used",
    )
    assert returned_used.status_code == 201, returned_used.text
    approve_material(client, headers, returned_used.json()["id"], key="dg1-returned-ok")

    row = _availability(client, material_id=material["id"], location_id=location["id"])[
        "items"
    ][0]
    assert row["on_hand"] == 9
    assert row["new_quantity"] == 8
    assert row["used_collected_quantity"] == 7

    assert len(
        _availability(client, material_id=material["id"], view="new_for_replacement")[
            "items"
        ]
    ) == 1
    assert [
        item["used_collected_quantity"]
        for item in _availability(
            client, material_id=material["id"], view="used_collected"
        )["items"]
    ] == [7]

    factory = client.app.state.session_factory
    with factory() as db:
        assert inventory_service.balance_drift(db) == []


def test_condition_defaults_by_type(client, headers, approved_centre, mobile_headers):
    location = _location(client, code="DG1-DEF", key="dg1-def")
    material = _material(
        client, code="DG1-DEF-M", location_id=location["id"], key="dg1-def-m"
    )
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="dg1-def-ticket"
    )

    returned = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        transaction_type="returned",
        quantity=1,
        key="dg1-def-returned",
    )
    used = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        transaction_type="used",
        quantity=1,
        key="dg1-def-used",
    )
    adjustment_up = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        transaction_type="adjustment",
        quantity=2,
        key="dg1-def-adjust-up",
    )
    adjustment_down = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        transaction_type="adjustment",
        quantity=1,
        direction="decrease",
        key="dg1-def-adjust-down",
    )

    assert returned.json()["condition"] == "new"
    assert used.json()["condition"] == "used"
    assert adjustment_up.json()["condition"] == "new"
    assert adjustment_down.json()["condition"] == "used"


def test_condition_rejects_unknown_value(
    client, headers, approved_centre, mobile_headers
):
    location = _location(client, code="DG1-BAD", key="dg1-bad")
    material = _material(
        client, code="DG1-BAD-M", location_id=location["id"], key="dg1-bad-m"
    )
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="dg1-bad-ticket"
    )

    response = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        quantity=1,
        condition="refurbished",
        key="dg1-bad-condition",
    )
    assert response.status_code == 422, response.text


def _alembic_config(db_path: Path, monkeypatch) -> Config:
    url = f"sqlite:///{db_path}"
    monkeypatch.setenv("DATABASE_URL", url)
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_DIR / "migrations"))
    config.set_main_option("prepend_sys_path", str(BACKEND_DIR))
    config.set_main_option("sqlalchemy.url", url)
    return config


def test_migration_0026_backfills_conditions_and_rebuilds_balances(
    tmp_path, monkeypatch
):
    db_path = tmp_path / "migration-0026.db"
    config = _alembic_config(db_path, monkeypatch)
    command.upgrade(config, "0025")

    engine = create_engine(f"sqlite:///{db_path}")
    try:
        with Session(engine) as db:
            admin = User(
                phone="+919000000099",
                name="Condition seed",
                status=UserStatus.ACTIVE,
            )
            location = StockLocation(
                code="DG1-STORE", name="DG1 store", kind="stores", active=True
            )
            db.add_all([admin, location])
            db.flush()
            # The ORM model also carries columns added by later migrations
            # (0028 chargeable/cost_price_minor), so seed the 0025 schema with
            # SQL limited to its columns.
            material_id = uuid.uuid4()
            db.execute(
                text(
                    "INSERT INTO materials "
                    "(id, code, name, unit, active, default_location_id, "
                    "unit_price_minor, serialised) "
                    "VALUES (:id, 'DG1-MIG', 'Condition migration part', "
                    "'pcs', 1, :location_id, 0, 0)"
                ),
                {
                    "id": material_id.hex,
                    "location_id": location.id.hex,
                },
            )
            # 2025 schema has no condition column: seed with SQL.
            rows = [
                ("returned", Decimal("10")),
                ("used", Decimal("2")),
                ("adjustment", Decimal("-1")),
                ("adjustment", Decimal("3")),
            ]
            for transaction_type, quantity in rows:
                db.execute(
                    text(
                        "INSERT INTO inventory_transactions "
                        "(id, material_id, transaction_type, quantity, unit, status, "
                        "submitted_by, approved_by, location_id) "
                        "VALUES (:id, :material_id, :type, :quantity, 'pcs', "
                        "'approved', :submitted_by, :approved_by, :location_id)"
                    ),
                    {
                        "id": uuid.uuid4().hex,
                        "material_id": material_id.hex,
                        "type": transaction_type,
                        "quantity": float(quantity),
                        "submitted_by": admin.id.hex,
                        "approved_by": admin.id.hex,
                        "location_id": location.id.hex,
                    },
                )
            # Old sign-based projection: positives 10 + 3 = 13; negatives 2 + 1 = 3.
            db.execute(
                text(
                    "INSERT INTO inventory_balances "
                    "(id, material_id, location_id, on_hand, new_quantity, "
                    "used_quantity, proposed_signed) "
                    "VALUES (:id, :material_id, :location_id, 10, 13, 3, 0)"
                ),
                {
                    "id": uuid.uuid4().hex,
                    "material_id": material_id.hex,
                    "location_id": location.id.hex,
                },
            )
            db.commit()

        command.upgrade(config, "head")
        with Session(engine) as db:
            conditions = {
                row.transaction_type.value: row.condition
                for row in db.scalars(select(InventoryTransaction)).all()
            }
            assert conditions["returned"] == "new"
            assert conditions["used"] == "used"
            assert conditions["adjustment"] in {"new", "used"}
            adjustment_conditions = {
                Decimal(row.quantity): row.condition
                for row in db.scalars(
                    select(InventoryTransaction).where(
                        InventoryTransaction.transaction_type
                        == InventoryTxnType.ADJUSTMENT
                    )
                ).all()
            }
            assert adjustment_conditions[Decimal("-1")] == "used"
            assert adjustment_conditions[Decimal("3")] == "new"

            balance = db.scalar(select(InventoryBalance))
            assert balance is not None
            assert Decimal(balance.on_hand) == Decimal("10")
            assert Decimal(balance.new_quantity) == Decimal("13")
            assert Decimal(balance.used_quantity) == Decimal("3")
            assert inventory_service.balance_drift(db) == []

        command.downgrade(config, "0025")
        inspector = inspect(engine)
        assert "condition" not in {
            column["name"]
            for column in inspector.get_columns("inventory_transactions")
        }
        with Session(engine) as db:
            balance = db.scalar(select(InventoryBalance))
            assert balance is not None
            assert Decimal(balance.new_quantity) == Decimal("13")
            assert Decimal(balance.used_quantity) == Decimal("3")
    finally:
        engine.dispose()
