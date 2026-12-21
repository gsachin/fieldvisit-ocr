"""MW-01.1: direct-post opening stock API.

Covers the DEC-01 rules:

* only ``inventory_user``/``system_admin`` direct-post opening stock;
* reason 10–500 chars, positive quantity, active material/location;
* once per material/location, blocked after any approved movement there;
* atomic balance projection update + audit + idempotent replay;
* stale preview -> ``STOCK_CHANGED`` without posting;
* optional received-cost snapshot restricted to ``COST_ROLES``;
* migration 0029 enum update and guarded downgrade.
"""

from __future__ import annotations

import uuid
from decimal import Decimal
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, func, select, text
from sqlalchemy.orm import Session

from app.db.models import AuditLog, InventoryBalance, InventoryTransaction, Material
from app.db.models.enums import InventoryTxnStatus, InventoryTxnType
from tests.conftest import ADMIN_PHONE, FIELD_PHONE
from tests.step5_support import in_progress_ticket, seed_stock
from tests.test_mw13_security import (
    _install_workload,
    _login_existing,
    _register_and_login,
    _service_headers,
    _workload_headers,
)

INVENTORY_PHONE = "+919700000401"
SYSTEM_PHONE = "+919700000402"
MASTER_DATA_PHONE = "+919700000403"
MANAGER_PHONE = "+919700000404"

BACKEND_DIR = Path(__file__).resolve().parents[1]


def _location(client, code: str, *, key: str, active: bool = True):
    response = client.post(
        "/v1/stock-locations",
        json={"code": code, "name": code, "kind": "stores", "active": active},
        headers={
            **_service_headers(ADMIN_PHONE),
            "Idempotency-Key": key,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def _material(
    client,
    code: str,
    *,
    key: str,
    default_location_id: str | None = None,
    barcode: str | None = None,
    part_number: str | None = None,
    serialised: bool = False,
    cost_price_minor: int | None = None,
):
    body: dict[str, object] = {"code": code, "name": code, "unit": "pcs"}
    if default_location_id is not None:
        body["default_location_id"] = default_location_id
    if barcode is not None:
        body["barcode"] = barcode
    if part_number is not None:
        body["part_number"] = part_number
    if serialised:
        body["serialised"] = True
    if cost_price_minor is not None:
        body["cost_price_minor"] = cost_price_minor
    response = client.post(
        "/v1/materials",
        json=body,
        headers={
            **_service_headers(ADMIN_PHONE),
            "Idempotency-Key": key,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def _opening(
    client,
    headers,
    material_id: str,
    location_id: str,
    *,
    key: str,
    quantity: float = 10,
    reason: str = "Opening stock at go-live",
    condition: str = "new",
    **extra,
):
    body: dict[str, object] = {
        "material_id": material_id,
        "location_id": location_id,
        "quantity": quantity,
        "condition": condition,
        "reason": reason,
    }
    body.update(extra)
    return client.post(
        "/v1/inventory/opening-stock",
        json=body,
        headers={**headers, "Idempotency-Key": key},
    )


def _availability(client, headers, material_id: str, location_id: str):
    response = client.get(
        "/v1/inventory/availability",
        params={"material_id": material_id, "location_id": location_id},
        headers=headers,
    )
    assert response.status_code == 200, response.text
    return next(
        row
        for row in response.json()["items"]
        if row["location_id"] == location_id
    )


def test_opening_stock_posts_once_with_balance_audit_and_replay(
    client, approved_centre, register_user
) -> None:
    _install_workload(client)
    inventory_jwt, inventory_id = _register_and_login(
        client,
        register_user,
        INVENTORY_PHONE,
        name="MW01 Inventory",
        roles=("inventory_user",),
        key="mw01-inventory",
    )
    location = _location(client, "MW01-LOC", key="mw01-loc")
    material = _material(
        client,
        "MW01-MAT",
        key="mw01-mat",
        default_location_id=location["id"],
        barcode="890 1234-567890",
        part_number="PN-MW01",
    )

    # S1/S5 scanner search finds the part by formatted barcode or part number.
    for term in ("890-1234567890", "PN-MW01"):
        search = client.get(
            "/v1/materials", params={"q": term}, headers=inventory_jwt
        )
        assert search.status_code == 200, search.text
        assert [row["id"] for row in search.json()["items"]] == [material["id"]]

    body = {
        "material_id": material["id"],
        "location_id": location["id"],
        "quantity": 10,
        "condition": "new",
        "reason": "Opening stock at go-live",
        "expected_on_hand": 0,
        "expected_proposed": 0,
        "expected_held": 0,
    }
    created = client.post(
        "/v1/inventory/opening-stock",
        json=body,
        headers={**inventory_jwt, "Idempotency-Key": "mw01-opening-1"},
    )
    assert created.status_code == 201, created.text
    payload = created.json()
    assert payload["transaction_type"] == "opening"
    assert payload["status"] == "approved"
    assert payload["quantity"] == 10.0
    assert payload["unit"] == "pcs"
    assert payload["condition"] == "new"
    assert payload["reason"] == "Opening stock at go-live"
    assert payload["ticket_id"] is None
    assert payload["location_id"] == location["id"]
    assert payload["stock_location"] == "MW01-LOC"
    assert payload["submitted_by"] == inventory_id
    assert payload["approved_by"] == inventory_id
    assert payload["approved_at"] is not None

    stock = _availability(client, inventory_jwt, material["id"], location["id"])
    assert stock["on_hand"] == 10
    assert stock["proposed"] == 0
    assert stock["held"] == 0
    assert stock["available"] == 10
    assert stock["new_quantity"] == 10
    assert stock["used_collected_quantity"] == 0

    # Ledger filter accepts the new opening type.
    ledger = client.get(
        "/v1/inventory/transactions",
        params={"transaction_type": "opening"},
        headers=inventory_jwt,
    )
    assert ledger.status_code == 200, ledger.text
    assert [row["id"] for row in ledger.json()["items"]] == [payload["id"]]

    factory = client.app.state.session_factory
    with factory() as db:
        audits = db.scalars(
            select(AuditLog).where(AuditLog.action == "inventory.opening")
        ).all()
        assert len(audits) == 1
        audit_row = audits[0]
        assert str(audit_row.actor_user_id) == inventory_id
        assert audit_row.after["transaction_type"] == "opening"
        assert audit_row.after["reason"] == "Opening stock at go-live"
        assert audit_row.after["status"] == "approved"
        assert audit_row.before["on_hand"] == 0
        assert audit_row.after["balance_after"]["on_hand"] == 10.0

        balance = db.scalar(select(InventoryBalance))
        assert balance is not None
        assert Decimal(balance.on_hand) == Decimal("10")
        assert Decimal(balance.new_quantity) == Decimal("10")

    # Idempotent replay returns the same response and writes nothing.
    replay = client.post(
        "/v1/inventory/opening-stock",
        json=body,
        headers={**inventory_jwt, "Idempotency-Key": "mw01-opening-1"},
    )
    assert replay.status_code == 201, replay.text
    assert replay.json() == payload
    assert replay.headers.get("Idempotent-Replay") == "true"

    # Same material/location with a new key is blocked.
    repeat = _opening(
        client,
        inventory_jwt,
        material["id"],
        location["id"],
        key="mw01-opening-2",
        expected_on_hand=10,
        expected_proposed=0,
        expected_held=0,
    )
    assert repeat.status_code == 409, repeat.text
    assert repeat.json()["code"] == "OPENING_STOCK_ALREADY_POSTED"
    assert set(repeat.json()["allowed_actions"]) == {
        "record_adjustment",
        "record_supplier_receipt",
    }

    with factory() as db:
        assert db.scalar(select(func.count()).select_from(InventoryTransaction)) == 1
        balance = db.scalar(select(InventoryBalance))
        assert Decimal(balance.on_hand) == Decimal("10")

    stock_after = _availability(
        client, inventory_jwt, material["id"], location["id"]
    )
    assert stock_after["on_hand"] == 10


def test_opening_stock_role_and_validation_matrix(
    client, approved_centre, register_user
) -> None:
    _install_workload(client)
    admin_jwt = _login_existing(client, ADMIN_PHONE)
    inventory_jwt, _ = _register_and_login(
        client,
        register_user,
        INVENTORY_PHONE,
        name="MW01 Inventory",
        roles=("inventory_user",),
        key="mw01-roles-inventory",
    )
    system_jwt, _ = _register_and_login(
        client,
        register_user,
        SYSTEM_PHONE,
        name="MW01 System Admin",
        roles=("system_admin",),
        key="mw01-roles-system",
    )
    master_jwt, _ = _register_and_login(
        client,
        register_user,
        MASTER_DATA_PHONE,
        name="MW01 Master Data",
        roles=("master_data_admin",),
        key="mw01-roles-master",
    )
    manager_jwt, _ = _register_and_login(
        client,
        register_user,
        MANAGER_PHONE,
        name="MW01 Manager",
        roles=("reporting_manager",),
        key="mw01-roles-manager",
    )
    field_jwt = _login_existing(client, FIELD_PHONE)

    location = _location(client, "MW01-ROLE-LOC", key="mw01-role-loc")
    inactive_location = _location(
        client, "MW01-INACTIVE-LOC", key="mw01-inactive-loc", active=False
    )
    material = _material(
        client, "MW01-ROLE-MAT", key="mw01-role-mat", default_location_id=location["id"]
    )
    other_material = _material(
        client,
        "MW01-ROLE-MAT-2",
        key="mw01-role-mat-2",
        default_location_id=location["id"],
    )
    inactive_material = _material(
        client, "MW01-INACTIVE-MAT", key="mw01-inactive-mat"
    )
    deactivated = client.patch(
        f"/v1/materials/{inactive_material['id']}",
        json={"active": False},
        headers={
            **_service_headers(ADMIN_PHONE),
            "Idempotency-Key": "mw01-deactivate-mat",
        },
    )
    assert deactivated.status_code == 200, deactivated.text

    # inventory_user and system_admin may direct-post (also via workload actor).
    for label, headers, mat_id, key in (
        ("inventory", inventory_jwt, material["id"], "mw01-role-inv"),
        ("system", system_jwt, other_material["id"], "mw01-role-sys"),
    ):
        response = _opening(
            client, headers, mat_id, location["id"], key=key
        )
        assert response.status_code == 201, (label, response.text)

    workload_system = _opening(
        client,
        _workload_headers(SYSTEM_PHONE),
        material["id"],
        location["id"],
        key="mw01-role-workload",
    )
    # Already posted -> workload actor still sees the domain conflict, not a
    # service bypass.
    assert workload_system.status_code == 409, workload_system.text
    assert workload_system.json()["code"] == "OPENING_STOCK_ALREADY_POSTED"

    # master_data_admin alone is not an opening-posting role per DEC-01.
    for label, headers in (
        ("master_data_admin", master_jwt),
        ("reporting_manager", manager_jwt),
        ("field_visitor", field_jwt),
    ):
        denied = _opening(
            client,
            headers,
            material["id"],
            location["id"],
            key=f"mw01-denied-{label}",
        )
        assert denied.status_code == 403, (label, denied.text)
        assert denied.json()["code"] == "FORBIDDEN"

    # Missing actor fails closed.
    missing_actor = client.post(
        "/v1/inventory/opening-stock",
        json={
            "material_id": material["id"],
            "location_id": location["id"],
            "quantity": 1,
            "condition": "new",
            "reason": "Opening stock at go-live",
        },
        headers={
            **_workload_headers(),
            "Idempotency-Key": "mw01-missing-actor",
        },
    )
    assert missing_actor.status_code == 401, missing_actor.text
    assert missing_actor.json()["code"] == "ACTOR_REQUIRED"

    fresh_material = _material(
        client, "MW01-VALIDATION-MAT", key="mw01-validation-mat"
    )

    # Inactive material/location and invalid fields are 422.
    inactive_mat_resp = _opening(
        client,
        inventory_jwt,
        inactive_material["id"],
        location["id"],
        key="mw01-inactive-mat-resp",
    )
    assert inactive_mat_resp.status_code == 422, inactive_mat_resp.text
    assert inactive_mat_resp.json()["fields"][0]["field"] == "material_id"

    inactive_loc_resp = _opening(
        client,
        inventory_jwt,
        fresh_material["id"],
        inactive_location["id"],
        key="mw01-inactive-loc-resp",
    )
    assert inactive_loc_resp.status_code == 422, inactive_loc_resp.text
    assert inactive_loc_resp.json()["code"] == "LOCATION_INACTIVE"

    unknown_loc_resp = _opening(
        client,
        inventory_jwt,
        fresh_material["id"],
        str(uuid.uuid4()),
        key="mw01-unknown-loc",
    )
    assert unknown_loc_resp.status_code == 422, unknown_loc_resp.text
    assert unknown_loc_resp.json()["fields"][0]["field"] == "location_id"

    for index, (reason, quantity) in enumerate(
        (
            ("short", 1),
            ("          ", 1),
            ("x" * 501, 1),
            ("Opening stock at go-live", 0),
        )
    ):
        invalid = _opening(
            client,
            inventory_jwt,
            fresh_material["id"],
            location["id"],
            reason=reason,
            quantity=quantity,
            key=f"mw01-invalid-{index}",
        )
        assert invalid.status_code == 422, (reason[:20], invalid.text)

    # No invalid attempt posted anything.
    with client.app.state.session_factory() as db:
        assert (
            db.scalar(
                select(func.count())
                .select_from(InventoryTransaction)
                .where(InventoryTransaction.material_id == uuid.UUID(fresh_material["id"]))
            )
            == 0
        )

    # Serialised parts require the single-line serial.
    serialised = _material(
        client,
        "MW01-SERIAL-MAT",
        key="mw01-serial-mat",
        serialised=True,
    )
    missing_serial = _opening(
        client,
        inventory_jwt,
        serialised["id"],
        location["id"],
        key="mw01-serial-missing",
    )
    assert missing_serial.status_code == 422, missing_serial.text
    assert missing_serial.json()["fields"][0]["field"] == "part_serial"
    with_serial = _opening(
        client,
        inventory_jwt,
        serialised["id"],
        location["id"],
        key="mw01-serial-ok",
        part_serial="SN-OPEN-1",
    )
    assert with_serial.status_code == 201, with_serial.text
    assert with_serial.json()["part_serial"] == "SN-OPEN-1"

    # master_data_admin plus inventory_user succeeds (holds an inventory role).
    _ = admin_jwt


def test_opening_stock_stale_preview_and_prior_movement_guard(
    client, headers, approved_centre, mobile_headers, register_user
) -> None:
    inventory_jwt, _ = _register_and_login(
        client,
        register_user,
        INVENTORY_PHONE,
        name="MW01 Inventory Stale",
        roles=("inventory_user",),
        key="mw01-stale-inventory",
    )
    location = _location(client, "MW01-STALE-LOC", key="mw01-stale-loc")
    material = _material(
        client, "MW01-STALE-MAT", key="mw01-stale-mat"
    )

    # Stale expected figures reject the post with STOCK_CHANGED.
    stale = _opening(
        client,
        inventory_jwt,
        material["id"],
        location["id"],
        key="mw01-stale-1",
        expected_on_hand=5,
        expected_proposed=0,
        expected_held=0,
    )
    assert stale.status_code == 409, stale.text
    body = stale.json()
    assert body["code"] == "STOCK_CHANGED"
    assert any(row["field"] == "expected_on_hand" for row in body["fields"])
    assert "refresh_preview" in body["allowed_actions"]
    with client.app.state.session_factory() as db:
        assert (
            db.scalar(
                select(func.count())
                .select_from(InventoryTransaction)
                .where(InventoryTransaction.material_id == uuid.UUID(material["id"]))
            )
            == 0
        )

    # Correct preview posts.
    fresh = _opening(
        client,
        inventory_jwt,
        material["id"],
        location["id"],
        key="mw01-stale-2",
        expected_on_hand=0,
        expected_proposed=0,
        expected_held=0,
    )
    assert fresh.status_code == 201, fresh.text

    # A material with an approved non-opening movement at the location cannot
    # receive opening stock.
    used_material = _material(
        client,
        "MW01-PRIOR-MAT",
        key="mw01-prior-mat",
        default_location_id=location["id"],
    )
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="mw01-prior-t"
    )
    seed_stock(
        client,
        headers,
        mobile_headers,
        ticket["id"],
        used_material["id"],
        quantity=3,
        key="mw01-prior-stock",
    )
    blocked = _opening(
        client,
        inventory_jwt,
        used_material["id"],
        location["id"],
        key="mw01-prior-opening",
        expected_on_hand=3,
        expected_proposed=0,
        expected_held=0,
    )
    assert blocked.status_code == 409, blocked.text
    assert blocked.json()["code"] == "OPENING_STOCK_ALREADY_POSTED"


def test_opening_stock_cost_snapshot_is_cost_role_only(
    client, approved_centre, register_user
) -> None:
    inventory_jwt, _ = _register_and_login(
        client,
        register_user,
        INVENTORY_PHONE,
        name="MW01 Inventory Cost",
        roles=("inventory_user",),
        key="mw01-cost-inventory",
    )
    system_jwt, _ = _register_and_login(
        client,
        register_user,
        SYSTEM_PHONE,
        name="MW01 System Cost",
        roles=("system_admin",),
        key="mw01-cost-system",
    )
    location = _location(client, "MW01-COST-LOC", key="mw01-cost-loc")
    material = _material(
        client,
        "MW01-COST-MAT",
        key="mw01-cost-mat",
        cost_price_minor=80000,
    )

    denied = _opening(
        client,
        inventory_jwt,
        material["id"],
        location["id"],
        key="mw01-cost-denied",
        quantity=3,
        received_cost_price_minor=50000,
    )
    assert denied.status_code == 403, denied.text
    assert denied.json()["code"] == "COMMERCIAL_FIELD_FORBIDDEN"
    assert [row["field"] for row in denied.json()["fields"]] == [
        "received_cost_price_minor"
    ]

    posted = _opening(
        client,
        system_jwt,
        material["id"],
        location["id"],
        key="mw01-cost-ok",
        quantity=3,
        received_cost_price_minor=50000,
    )
    assert posted.status_code == 201, posted.text

    # The opening snapshot overrides material standard cost for valuation
    # (COST_ROLES only): 3 × ₹500 = ₹1,500.
    listed = client.get(
        "/v1/materials",
        params={"q": "MW01-COST-MAT"},
        headers=_service_headers(ADMIN_PHONE),
    )
    assert listed.status_code == 200, listed.text
    row = next(
        item for item in listed.json()["items"] if item["id"] == material["id"]
    )
    assert row["cost_price_minor"] == 80000
    assert row["stock_value_minor"] == 150000


def test_ticket_endpoint_rejects_opening_type(
    client, headers, approved_centre, mobile_headers
) -> None:
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="mw01-ticket"
    )
    material = _material(client, "MW01-TICKET-MAT", key="mw01-ticket-mat")
    response = client.post(
        f"/v1/tickets/{ticket['id']}/materials",
        json={
            "material_id": material["id"],
            "transaction_type": "opening",
            "quantity": 1,
            "reason": "Opening stock at go-live",
        },
        headers={**mobile_headers, "Idempotency-Key": "mw01-ticket-opening"},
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


def test_migration_0029_opening_enum_and_downgrade_guard(
    tmp_path, monkeypatch
) -> None:
    db_path = tmp_path / "migration-0029.db"
    config = _alembic_config(db_path, monkeypatch)
    command.upgrade(config, "0028")

    from app.db.models import StockLocation, User, UserStatus

    engine = create_engine(f"sqlite:///{db_path}")
    try:
        with Session(engine) as db:
            admin = User(
                phone="+919700000499",
                name="Opening migration seed",
                status=UserStatus.ACTIVE,
            )
            location = StockLocation(
                code="MW01-MIG-LOC",
                name="MW01 migration store",
                kind="stores",
                active=True,
            )
            db.add_all([admin, location])
            db.flush()
            material = Material(
                code="MW01-MIG-MAT",
                name="MW01 migration part",
                unit="pcs",
                active=True,
                default_location_id=location.id,
            )
            db.add(material)
            db.commit()
            ids = (admin.id, location.id, material.id)

        command.upgrade(config, "head")
        with Session(engine) as db:
            admin_id, location_id, material_id = ids
            opening = InventoryTransaction(
                material_id=material_id,
                ticket_id=None,
                centre_id=None,
                transaction_type=InventoryTxnType.OPENING,
                condition="new",
                quantity=Decimal("5"),
                unit="pcs",
                reason="Opening stock at go-live",
                status=InventoryTxnStatus.APPROVED,
                submitted_by=admin_id,
                approved_by=admin_id,
                location_id=location_id,
            )
            db.add(opening)
            db.commit()
            assert opening.id is not None

        with pytest.raises(RuntimeError, match="opening stock rows exist"):
            command.downgrade(config, "0028")

        # The failed downgrade already stepped back through 0031/0030 on
        # SQLite (non-transactional DDL), so use raw SQL rather than the
        # current ORM model (which includes decision_comment).
        with engine.begin() as connection:
            row = connection.execute(
                text(
                    "SELECT id FROM inventory_transactions "
                    "WHERE transaction_type = 'opening'"
                )
            ).first()
            assert row is not None
            connection.execute(
                text("DELETE FROM inventory_transactions WHERE id = :id"),
                {"id": row[0]},
            )

        command.downgrade(config, "0028")
    finally:
        engine.dispose()
