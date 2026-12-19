"""F-03 follow-up — materialised inventory balance projection (T15).

Covers parity with the append-only ledger, incremental correctness of the
write hooks, the unresolved-location bucket, default-location re-keying, drift
detection/repair, the CLI surface and migration 0020.
"""

from __future__ import annotations

import uuid
from decimal import Decimal
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, select, text, update
from sqlalchemy.orm import Session

from app.cli import build_parser
from app.db.models import (
    InventoryBalance,
    InventoryTransaction,
    Material,
    StockLocation,
    User,
)
from app.db.models.enums import InventoryTxnStatus, InventoryTxnType, UserStatus
from app.services import inventory as inventory_service
from tests.conftest import ADMIN_PHONE, SERVICE_KEY
from tests.step5_support import (
    add_material,
    approve_material,
    in_progress_ticket,
    seed_stock,
)

ADMIN_HEADERS = {"X-Service-Key": SERVICE_KEY, "X-Actor-Phone": ADMIN_PHONE}
BACKEND_DIR = Path(__file__).resolve().parents[1]


def _location(client, *, code, key, **extra):
    response = client.post(
        "/v1/stock-locations",
        json={"code": code, "name": code, "kind": "stores", **extra},
        headers={**ADMIN_HEADERS, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _material(client, *, code, location_id=None, key):
    body = {"code": code, "name": code, "unit": "pcs"}
    if location_id is not None:
        body["default_location_id"] = location_id
    response = client.post(
        "/v1/materials",
        json=body,
        headers={**ADMIN_HEADERS, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _availability(client, **params):
    response = client.get(
        "/v1/inventory/availability", params=params, headers=ADMIN_HEADERS
    )
    assert response.status_code == 200, response.text
    return response.json()


def _decide(client, transaction_id, decision, *, key):
    response = client.post(
        f"/v1/inventory/transactions/{transaction_id}/decision",
        json={
            "decision": decision,
            "comment": "T15 projection check.",
            "reviewer_phone": ADMIN_PHONE,
        },
        headers={**ADMIN_HEADERS, "Idempotency-Key": key},
    )
    assert response.status_code == 200, response.text
    return response.json()


def _session(client) -> Session:
    return client.app.state.session_factory()


def test_projection_matches_ledger_with_mixed_movements(
    client, headers, approved_centre, mobile_headers
):
    location = _location(client, code="P1-STORE", key="t15-loc-1")
    material = _material(
        client, code="T15-M1", location_id=location["id"], key="t15-mat-1"
    )
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="t15-t1"
    )

    seed_stock(
        client, headers, mobile_headers, ticket["id"], material["id"],
        quantity=10, key="t15-stock",
    )
    used = add_material(
        client, mobile_headers, ticket["id"], material["id"],
        quantity=2, key="t15-used",
    )
    assert used.status_code == 201, used.text
    approve_material(client, headers, used.json()["id"], key="t15-used-approve")

    pending = add_material(
        client, mobile_headers, ticket["id"], material["id"],
        quantity=3, key="t15-pending",
    )
    assert pending.status_code == 201, pending.text

    hold = client.post(
        "/v1/inventory/holds",
        json={
            "material_id": material["id"],
            "location_id": location["id"],
            "quantity": 1,
        },
        headers={**ADMIN_HEADERS, "Idempotency-Key": "t15-hold"},
    )
    assert hold.status_code == 201, hold.text

    body = _availability(
        client, material_id=material["id"], location_id=location["id"]
    )
    row = body["items"][0]
    assert row["on_hand"] == 8  # 10 in, 2 used
    assert row["proposed"] == 3
    assert row["held"] == 1
    assert row["available"] == 4  # 8 - 3 - 1
    assert row["new_quantity"] == 10
    assert row["used_collected_quantity"] == 2

    # AC-2: the projection equals a from-ledger recompute for every key.
    with _session(client) as db:
        assert inventory_service.balance_drift(db) == []
        balances = db.scalars(
            select(InventoryBalance).where(
                InventoryBalance.material_id == uuid.UUID(material["id"])
            )
        ).all()
        assert len(balances) == 1
        assert Decimal(balances[0].on_hand) == Decimal("8")
        assert Decimal(balances[0].proposed_signed) == Decimal("-3")


def test_reject_restores_pending_quantity(
    client, headers, approved_centre, mobile_headers
):
    location = _location(client, code="P2-STORE", key="t15-loc-2")
    material = _material(
        client, code="T15-M2", location_id=location["id"], key="t15-mat-2"
    )
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="t15-t2"
    )
    seed_stock(
        client, headers, mobile_headers, ticket["id"], material["id"],
        quantity=5, key="t15-stock-2",
    )
    pending = add_material(
        client, mobile_headers, ticket["id"], material["id"],
        quantity=2, key="t15-pending-2",
    )
    assert pending.status_code == 201, pending.text

    before = _availability(client, material_id=material["id"])["items"][0]
    assert before["proposed"] == 2
    assert before["available"] == 3

    _decide(client, pending.json()["id"], "reject", key="t15-reject")

    after = _availability(client, material_id=material["id"])["items"][0]
    assert after["proposed"] == 0
    assert after["available"] == 5
    assert after["on_hand"] == 5
    with _session(client) as db:
        assert inventory_service.balance_drift(db) == []


def test_unresolved_location_bucket_is_visible_not_hidden(client, approved_centre):
    """A ledger row with no resolvable location lands in the NULL bucket."""
    with _session(client) as db:
        admin = db.scalar(select(User).where(User.phone == ADMIN_PHONE))
        assert admin is not None
        material = Material(
            code="T15-LEGACY", name="Legacy part", unit="pcs", active=True
        )
        db.add(material)
        db.flush()
        db.add(
            InventoryTransaction(
                material_id=material.id,
                transaction_type=InventoryTxnType.RETURNED,
                condition="new",
                quantity=Decimal("5"),
                unit="pcs",
                status=InventoryTxnStatus.APPROVED,
                submitted_by=admin.id,
                approved_by=admin.id,
            )
        )
        db.commit()
        material_id = str(material.id)
        assert inventory_service.recompute_balances(db, material_id=material.id) == 1

    row = _availability(client, material_id=material_id)["items"][0]
    assert row["location_id"] is None
    assert row["location_code"] == "Unassigned"
    assert row["on_hand"] == 5


def test_default_location_move_rekeys_null_fk_rows(
    client, approved_centre, headers, mobile_headers
):
    first = _location(client, code="P3-FIRST", key="t15-loc-3a")
    second = _location(client, code="P3-SECOND", key="t15-loc-3b")
    material = _material(
        client, code="T15-M3", location_id=first["id"], key="t15-mat-3"
    )
    with _session(client) as db:
        admin = db.scalar(select(User).where(User.phone == ADMIN_PHONE))
        db.add(
            InventoryTransaction(
                material_id=uuid.UUID(material["id"]),
                transaction_type=InventoryTxnType.RETURNED,
                condition="new",
                quantity=Decimal("7"),
                unit="pcs",
                status=InventoryTxnStatus.APPROVED,
                submitted_by=admin.id,
                approved_by=admin.id,
                location_id=None,
            )
        )
        db.commit()
        inventory_service.recompute_balances(
            db, material_id=uuid.UUID(material["id"])
        )

    at_first = _availability(client, material_id=material["id"])["items"]
    assert [(row["location_code"], row["on_hand"]) for row in at_first] == [
        ("P3-FIRST", 7)
    ]

    response = client.patch(
        f"/v1/materials/{material['id']}",
        json={"default_location_id": second["id"]},
        headers={**ADMIN_HEADERS, "Idempotency-Key": "t15-move-default"},
    )
    assert response.status_code == 200, response.text

    moved = _availability(client, material_id=material["id"])["items"]
    assert [(row["location_code"], row["on_hand"]) for row in moved] == [
        ("P3-SECOND", 7)
    ]
    with _session(client) as db:
        assert inventory_service.balance_drift(db) == []


def test_drift_check_detects_and_repair_removes_it(
    client, headers, approved_centre, mobile_headers
):
    location = _location(client, code="P4-STORE", key="t15-loc-4")
    material = _material(
        client, code="T15-M4", location_id=location["id"], key="t15-mat-4"
    )
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="t15-t4"
    )
    seed_stock(
        client, headers, mobile_headers, ticket["id"], material["id"],
        quantity=4, key="t15-stock-4",
    )

    with _session(client) as db:
        assert inventory_service.balance_drift(db) == []
        # AC-6: plant drift, prove it is detected, then repair it.
        db.execute(
            update(InventoryBalance)
            .where(InventoryBalance.material_id == uuid.UUID(material["id"]))
            .values(on_hand=Decimal("99"))
        )
        db.commit()
        drift = inventory_service.balance_drift(db)
        assert any(entry["field"] == "on_hand" for entry in drift)

        inventory_service.recompute_balances(db)
        assert inventory_service.balance_drift(db) == []

    row = _availability(client, material_id=material["id"])["items"][0]
    assert row["on_hand"] == 4


def test_rebuild_cli_surface_is_registered():
    parser = build_parser()
    args = parser.parse_args(["rebuild-inventory-balances", "--check"])
    assert args.check is True
    assert args.material_id is None
    assert args.func.__name__ == "_rebuild_inventory_balances"


def _alembic_config(db_path: Path, monkeypatch) -> Config:
    url = f"sqlite:///{db_path}"
    monkeypatch.setenv("DATABASE_URL", url)
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_DIR / "migrations"))
    config.set_main_option("prepend_sys_path", str(BACKEND_DIR))
    config.set_main_option("sqlalchemy.url", url)
    return config


def test_migration_0020_backfills_and_downgrades(tmp_path, monkeypatch):
    db_path = tmp_path / "migration-0020.db"
    config = _alembic_config(db_path, monkeypatch)
    command.upgrade(config, "0019")

    engine = create_engine(f"sqlite:///{db_path}")
    try:
        with Session(engine) as db:
            admin = User(
                phone="+919000000042",
                name="Migration seed",
                status=UserStatus.ACTIVE,
            )
            location = StockLocation(
                code="MIG-STORE", name="Migration store", kind="stores", active=True
            )
            db.add_all([admin, location])
            db.flush()
            # Seed the material with SQL limited to the 0019 schema: the ORM
            # model also carries columns added by later migrations (0025), and
            # an ORM insert against an older revision would reference them.
            material_id = uuid.uuid4()
            db.execute(
                text(
                    "INSERT INTO materials "
                    "(id, code, name, unit, active, unit_price_minor, serialised) "
                    "VALUES (:id, 'MIG-M1', 'Migration part', 'pcs', 1, 0, 0)"
                ),
                {"id": material_id.hex},
            )
            # Seed the ledger with SQL limited to the 0019 schema: the ORM
            # model also carries condition, added by migration 0026.
            db.execute(
                text(
                    "INSERT INTO inventory_transactions "
                    "(id, material_id, transaction_type, quantity, unit, status, "
                    "submitted_by, approved_by, location_id) "
                    "VALUES (:id, :material_id, 'returned', 6, 'pcs', 'approved', "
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

        command.upgrade(config, "head")
        with Session(engine) as db:
            balance = db.scalar(select(InventoryBalance))
            assert balance is not None
            assert Decimal(balance.on_hand) == Decimal("6")
            assert Decimal(balance.new_quantity) == Decimal("6")

        command.downgrade(config, "0019")
        inspector = inspect(engine)
        assert not inspector.has_table("inventory_balances")
        assert inspector.has_table("inventory_transactions")

        command.upgrade(config, "head")
        with Session(engine) as db:
            balance = db.scalar(select(InventoryBalance))
            assert balance is not None
            assert Decimal(balance.on_hand) == Decimal("6")
    finally:
        engine.dispose()
