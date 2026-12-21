"""MW-04: material pricing, chargeability and cost/valuation fields.

Covers DEC-02 field rights and DEC-10 money handling:

* explicit ``chargeable`` + sale-price invariant on create and partial PATCH;
* optional standard ``cost_price_minor`` and received-cost snapshot valuation;
* role-aware masking of cost/valuation and commercial-field mutation denial;
* exact paise round-trip and audit before/after for permitted editors;
* migration 0028 backfill and downgrade.
"""

from __future__ import annotations

import uuid
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, select, text
from sqlalchemy.orm import Session

from app.db.models import AuditLog, InventoryTransaction, Material
from app.db.models.enums import InventoryTxnStatus
from tests.conftest import ADMIN_PHONE, FIELD_PHONE
from tests.step5_support import in_progress_ticket, seed_stock
from tests.test_mw13_security import (
    _install_workload,
    _login_existing,
    _register_and_login,
    _service_headers,
    _workload_headers,
)

INVENTORY_PHONE = "+919700000301"
WEBSITE_PHONE = "+919700000302"

BACKEND_DIR = Path(__file__).resolve().parents[1]


def _admin_headers():
    return _service_headers(ADMIN_PHONE)


def _create_material(
    client,
    *,
    code: str = "MW04-MAT",
    barcode: str | None = None,
    default_location_id: str | None = None,
    headers: dict[str, str] | None = None,
    **extra,
):
    body: dict[str, object] = {
        "code": code,
        "name": f"{code} part",
        "unit": "pcs",
    }
    if barcode is not None:
        body["barcode"] = barcode
    if default_location_id is not None:
        body["default_location_id"] = default_location_id
    body.update(extra)
    return client.post(
        "/v1/materials",
        json=body,
        headers={
            **(headers or _admin_headers()),
            "Idempotency-Key": f"mw04-create-{code}",
        },
    )


def test_pricing_round_trip_flags_and_audit(
    client, approved_centre, register_user
) -> None:
    _install_workload(client)
    created = _create_material(
        client,
        code="MW04-ROUND",
        barcode="MW04ROUND1",
        chargeable=True,
        unit_price_minor=123456,
        cost_price_minor=80000,
        gst_rate_bp=1800,
        hsn_sac="8481",
    )
    assert created.status_code == 201, created.text
    body = created.json()
    material_id = body["id"]
    assert body["chargeable"] is True
    assert body["unit_price_minor"] == 123456
    assert body["cost_price_minor"] == 80000
    assert body["gst_rate_bp"] == 1800
    assert body["hsn_sac"] == "8481"
    assert body["price_visible"] is True
    assert body["cost_visible"] is True
    # Cost is set but no stock exists yet: valued at ₹0.00, not unavailable.
    assert body["stock_value_minor"] == 0

    listed = client.get(
        "/v1/materials", params={"q": "MW04-ROUND"}, headers=_admin_headers()
    )
    assert listed.status_code == 200, listed.text
    item = next(row for row in listed.json()["items"] if row["id"] == material_id)
    for key in (
        "chargeable",
        "unit_price_minor",
        "cost_price_minor",
        "stock_value_minor",
        "gst_rate_bp",
        "hsn_sac",
    ):
        assert item[key] == body[key], key

    scanned = client.get(
        "/v1/materials/by-barcode/MW04ROUND1", headers=_admin_headers()
    )
    assert scanned.status_code == 200, scanned.text
    scan = scanned.json()
    for key in (
        "chargeable",
        "unit_price_minor",
        "cost_price_minor",
        "stock_value_minor",
        "gst_rate_bp",
        "hsn_sac",
    ):
        assert scan[key] == body[key], key

    patched = client.patch(
        f"/v1/materials/{material_id}",
        json={
            "chargeable": True,
            "unit_price_minor": 150000,
            "cost_price_minor": None,
            "gst_rate_bp": 1750,
        },
        headers={
            **_admin_headers(),
            "Idempotency-Key": "mw04-round-patch",
        },
    )
    assert patched.status_code == 200, patched.text
    saved = patched.json()
    assert saved["chargeable"] is True
    assert saved["unit_price_minor"] == 150000
    assert saved["cost_price_minor"] is None
    assert saved["stock_value_minor"] is None
    assert saved["gst_rate_bp"] == 1750

    factory = client.app.state.session_factory
    with factory() as db:
        audits = db.scalars(
            select(AuditLog)
            .where(
                AuditLog.entity_id == uuid.UUID(material_id),
                AuditLog.action.in_(["material.created", "material.updated"]),
            )
            .order_by(AuditLog.created_at, AuditLog.id)
        ).all()
    assert len(audits) == 2
    created_audit = next(row for row in audits if row.action == "material.created")
    updated_audit = next(row for row in audits if row.action == "material.updated")
    assert created_audit.after["chargeable"] is True
    assert created_audit.after["unit_price_minor"] == 123456
    assert created_audit.after["cost_price_minor"] == 80000
    assert updated_audit.before["unit_price_minor"] == 123456
    assert updated_audit.before["cost_price_minor"] == 80000
    assert updated_audit.after["unit_price_minor"] == 150000
    assert updated_audit.after["cost_price_minor"] is None
    assert updated_audit.after["gst_rate_bp"] == 1750


def test_chargeable_and_sale_price_must_agree(client, approved_centre) -> None:
    blank_price = _create_material(
        client, code="MW04-BAD-1", chargeable=True, unit_price_minor=0
    )
    assert blank_price.status_code == 422, blank_price.text
    error = blank_price.json()
    assert error["code"] == "VALIDATION_FAILED"
    assert error["fields"][0]["field"] == "unit_price_minor"
    assert (
        error["fields"][0]["message"]
        == "Enter a sale price above ₹0 or untick Chargeable part."
    )

    non_chargeable_with_price = _create_material(
        client, code="MW04-BAD-2", chargeable=False, unit_price_minor=100
    )
    assert non_chargeable_with_price.status_code == 422, (
        non_chargeable_with_price.text
    )
    error = non_chargeable_with_price.json()
    assert error["fields"][0]["field"] == "unit_price_minor"
    assert (
        error["fields"][0]["message"]
        == "Sale price must be ₹0 for a non-chargeable part."
    )

    # Legacy default (chargeable omitted) with a price is also ambiguous.
    omitted = _create_material(
        client, code="MW04-BAD-3", unit_price_minor=500
    )
    assert omitted.status_code == 422, omitted.text

    negative_cost = _create_material(
        client,
        code="MW04-BAD-4",
        chargeable=True,
        unit_price_minor=100,
        cost_price_minor=-1,
    )
    assert negative_cost.status_code == 422, negative_cost.text
    assert negative_cost.json()["fields"][0]["field"] == "cost_price_minor"

    over_max = _create_material(
        client,
        code="MW04-BAD-5",
        chargeable=True,
        unit_price_minor=100_000_001,
    )
    assert over_max.status_code == 422, over_max.text

    valid = _create_material(
        client,
        code="MW04-PATCH",
        chargeable=False,
        unit_price_minor=0,
        cost_price_minor=5000,
    )
    assert valid.status_code == 201, valid.text
    material_id = valid.json()["id"]

    def patch(payload: dict[str, object], key: str):
        return client.patch(
            f"/v1/materials/{material_id}",
            json=payload,
            headers={**_admin_headers(), "Idempotency-Key": key},
        )

    only_chargeable = patch({"chargeable": True}, "mw04-p1")
    assert only_chargeable.status_code == 422, only_chargeable.text
    only_price = patch({"unit_price_minor": 100}, "mw04-p2")
    assert only_price.status_code == 422, only_price.text
    both = patch({"chargeable": True, "unit_price_minor": 100}, "mw04-p3")
    assert both.status_code == 200, both.text
    assert both.json()["chargeable"] is True
    assert both.json()["unit_price_minor"] == 100
    zero_without_untick = patch({"unit_price_minor": 0}, "mw04-p4")
    assert zero_without_untick.status_code == 422, zero_without_untick.text
    unticked_and_zero = patch(
        {"chargeable": False, "unit_price_minor": 0}, "mw04-p5"
    )
    assert unticked_and_zero.status_code == 200, unticked_and_zero.text
    assert unticked_and_zero.json()["chargeable"] is False
    assert unticked_and_zero.json()["unit_price_minor"] == 0

    null_chargeable = patch({"chargeable": None}, "mw04-p6")
    assert null_chargeable.status_code == 422, null_chargeable.text

    # Failed patches did not mutate the stored pair.
    listed = client.get(
        "/v1/materials", params={"q": "MW04-PATCH"}, headers=_admin_headers()
    )
    assert listed.status_code == 200, listed.text
    row = listed.json()["items"][0]
    assert row["chargeable"] is False
    assert row["unit_price_minor"] == 0


def test_cost_and_commercial_field_rights_across_roles(
    client, approved_centre, register_user
) -> None:
    _install_workload(client)
    inventory_jwt, _ = _register_and_login(
        client,
        register_user,
        INVENTORY_PHONE,
        name="MW04 Inventory",
        roles=("inventory_user",),
        key="mw04-inventory",
    )
    website_jwt, _ = _register_and_login(
        client,
        register_user,
        WEBSITE_PHONE,
        name="MW04 Website",
        roles=("website_admin",),
        key="mw04-website",
    )
    field_jwt = _login_existing(client, FIELD_PHONE)

    material = _create_material(
        client,
        code="MW04-RIGHTS",
        barcode="MW04RIGHTS1",
        chargeable=True,
        unit_price_minor=123456,
        cost_price_minor=80000,
        gst_rate_bp=1800,
        hsn_sac="8481",
    )
    assert material.status_code == 201, material.text
    material_id = material.json()["id"]

    # inventory_user: price/GST/chargeable visible, cost/valuation hidden.
    for mode, headers in (
        ("user_jwt", inventory_jwt),
        ("service_key_actor", _service_headers(INVENTORY_PHONE)),
        ("workload_actor", _workload_headers(INVENTORY_PHONE)),
    ):
        listed = client.get(
            "/v1/materials", params={"q": "MW04-RIGHTS"}, headers=headers
        )
        assert listed.status_code == 200, (mode, listed.text)
        item = next(
            row for row in listed.json()["items"] if row["id"] == material_id
        )
        assert item["chargeable"] is True, (mode, item)
        assert item["unit_price_minor"] == 123456, (mode, item)
        assert item["gst_rate_bp"] == 1800, (mode, item)
        assert item["price_visible"] is True, (mode, item)
        assert item["cost_price_minor"] is None, (mode, item)
        assert item["stock_value_minor"] is None, (mode, item)
        assert item["cost_visible"] is False, (mode, item)

        scanned = client.get(
            "/v1/materials/by-barcode/MW04RIGHTS1", headers=headers
        )
        assert scanned.status_code == 200, (mode, scanned.text)
        scan = scanned.json()
        assert scan["cost_price_minor"] is None, (mode, scan)
        assert scan["stock_value_minor"] is None, (mode, scan)
        assert scan["cost_visible"] is False, (mode, scan)
        assert scan["unit_price_minor"] == 123456, (mode, scan)

    # inventory_user cannot mutate any commercial field, even with a crafted
    # payload that would otherwise be valid (or invalid) combination.
    for index, (payload, field) in enumerate(
        (
            ({"chargeable": False}, "chargeable"),
            ({"unit_price_minor": 0}, "unit_price_minor"),
            ({"cost_price_minor": 90000}, "cost_price_minor"),
            ({"gst_rate_bp": 1200}, "gst_rate_bp"),
            ({"hsn_sac": "9999"}, "hsn_sac"),
        )
    ):
        denied = client.patch(
            f"/v1/materials/{material_id}",
            json=payload,
            headers={
                **inventory_jwt,
                "Idempotency-Key": f"mw04-inv-deny-{index}",
            },
        )
        assert denied.status_code == 403, (field, denied.text)
        error = denied.json()
        assert error["code"] == "COMMERCIAL_FIELD_FORBIDDEN", (field, error)
        assert [row["field"] for row in error["fields"]] == [field]

    denied_create = _create_material(
        client,
        code="MW04-INV-DENY",
        headers=inventory_jwt,
        chargeable=True,
        cost_price_minor=100,
    )
    assert denied_create.status_code == 403, denied_create.text
    assert denied_create.json()["code"] == "COMMERCIAL_FIELD_FORBIDDEN"

    # Stock fields remain editable and the response still masks cost.
    allowed = client.patch(
        f"/v1/materials/{material_id}",
        json={"name": "MW04 renamed", "minimum_level": 2},
        headers={**inventory_jwt, "Idempotency-Key": "mw04-inv-stock"},
    )
    assert allowed.status_code == 200, allowed.text
    saved = allowed.json()
    assert saved["name"] == "MW04 renamed"
    assert saved["unit_price_minor"] == 123456
    assert saved["chargeable"] is True
    assert saved["cost_price_minor"] is None
    assert saved["stock_value_minor"] is None

    # field_visitor and website_admin see no price, GST or cost, but the
    # non-financial chargeable badge remains visible.
    for label, headers in (
        ("field_visitor", field_jwt),
        ("website_admin", website_jwt),
    ):
        listed = client.get(
            "/v1/materials", params={"q": "MW04-RIGHTS"}, headers=headers
        )
        assert listed.status_code == 200, (label, listed.text)
        item = next(
            row for row in listed.json()["items"] if row["id"] == material_id
        )
        assert item["chargeable"] is True, (label, item)
        assert item["price_visible"] is False, (label, item)
        assert item["cost_visible"] is False, (label, item)
        assert item["unit_price_minor"] is None, (label, item)
        assert item["gst_rate_bp"] is None, (label, item)
        assert item["cost_price_minor"] is None, (label, item)
        assert item["stock_value_minor"] is None, (label, item)

        scanned = client.get(
            "/v1/materials/by-barcode/MW04RIGHTS1", headers=headers
        )
        assert scanned.status_code == 200, (label, scanned.text)
        scan = scanned.json()
        assert scan["chargeable"] is True, (label, scan)
        assert scan["unit_price_minor"] is None, (label, scan)
        assert scan["gst_rate_bp"] is None, (label, scan)
        assert scan["cost_price_minor"] is None, (label, scan)
        assert scan["stock_value_minor"] is None, (label, scan)


def test_stock_valuation_uses_latest_received_cost_snapshot(
    client, headers, approved_centre, mobile_headers, register_user
) -> None:
    _install_workload(client)
    location = client.post(
        "/v1/stock-locations",
        json={"code": "MW04-LOC", "name": "MW04 Store", "kind": "stores"},
        headers={
            **_admin_headers(),
            "Idempotency-Key": "mw04-location",
        },
    )
    assert location.status_code == 201, location.text
    location_id = location.json()["id"]

    material = _create_material(
        client,
        code="MW04-VAL",
        barcode="MW04VAL1",
        default_location_id=location_id,
        chargeable=False,
        unit_price_minor=0,
        cost_price_minor=80000,
    )
    assert material.status_code == 201, material.text
    material_id = material.json()["id"]

    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="mw04-t"
    )
    seed_stock(
        client,
        headers,
        mobile_headers,
        ticket["id"],
        material_id,
        quantity=3,
        key="mw04-stock",
    )

    admin_list = client.get(
        "/v1/materials", params={"q": "MW04-VAL"}, headers=_admin_headers()
    )
    assert admin_list.status_code == 200, admin_list.text
    item = next(
        row for row in admin_list.json()["items"] if row["id"] == material_id
    )
    assert item["cost_price_minor"] == 80000
    assert item["stock_value_minor"] == 240000

    scanned = client.get(
        "/v1/materials/by-barcode/MW04VAL1", headers=_admin_headers()
    )
    assert scanned.status_code == 200, scanned.text
    assert scanned.json()["stock_value_minor"] == 240000

    # A received-cost snapshot at the location overrides the material cost.
    factory = client.app.state.session_factory
    with factory() as db:
        transaction = db.scalar(
            select(InventoryTransaction).where(
                InventoryTransaction.material_id == uuid.UUID(material_id),
                InventoryTransaction.status == InventoryTxnStatus.APPROVED,
            )
        )
        assert transaction is not None
        assert transaction.location_id == uuid.UUID(location_id)
        transaction.received_cost_price_minor = 50000
        db.commit()

    admin_after_snapshot = client.get(
        "/v1/materials/by-barcode/MW04VAL1", headers=_admin_headers()
    )
    assert admin_after_snapshot.status_code == 200, admin_after_snapshot.text
    assert admin_after_snapshot.json()["stock_value_minor"] == 150000

    # inventory_user never receives cost or valuation.
    inventory_jwt, _ = _register_and_login(
        client,
        register_user,
        INVENTORY_PHONE,
        name="MW04 Valuation Inventory",
        roles=("inventory_user",),
        key="mw04-val-inventory",
    )
    inventory_list = client.get(
        "/v1/materials", params={"q": "MW04-VAL"}, headers=inventory_jwt
    )
    assert inventory_list.status_code == 200, inventory_list.text
    hidden = next(
        row
        for row in inventory_list.json()["items"]
        if row["id"] == material_id
    )
    assert hidden["cost_visible"] is False
    assert hidden["cost_price_minor"] is None
    assert hidden["stock_value_minor"] is None

    # Missing cost is "Valuation unavailable" (None), never ₹0.
    no_cost = _create_material(
        client,
        code="MW04-NOCOST",
        barcode="MW04NOCOST1",
        default_location_id=location_id,
        chargeable=False,
        unit_price_minor=0,
    )
    assert no_cost.status_code == 201, no_cost.text
    no_cost_id = no_cost.json()["id"]
    assert no_cost.json()["cost_price_minor"] is None
    assert no_cost.json()["stock_value_minor"] is None
    seed_stock(
        client,
        headers,
        mobile_headers,
        ticket["id"],
        no_cost_id,
        quantity=2,
        key="mw04-stock-nocost",
    )
    no_cost_list = client.get(
        "/v1/materials", params={"q": "MW04-NOCOST"}, headers=_admin_headers()
    )
    assert no_cost_list.status_code == 200, no_cost_list.text
    no_cost_row = next(
        row for row in no_cost_list.json()["items"] if row["id"] == no_cost_id
    )
    assert no_cost_row["cost_price_minor"] is None
    assert no_cost_row["stock_value_minor"] is None


def _alembic_config(db_path: Path, monkeypatch) -> Config:
    url = f"sqlite:///{db_path}"
    monkeypatch.setenv("DATABASE_URL", url)
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_DIR / "migrations"))
    config.set_main_option("prepend_sys_path", str(BACKEND_DIR))
    config.set_main_option("sqlalchemy.url", url)
    return config


def test_migration_0028_backfills_chargeable_and_downgrades(
    tmp_path, monkeypatch
) -> None:
    db_path = tmp_path / "migration-0028.db"
    config = _alembic_config(db_path, monkeypatch)
    command.upgrade(config, "0027")

    engine = create_engine(f"sqlite:///{db_path}")
    try:
        with engine.begin() as connection:
            connection.execute(
                text(
                    "INSERT INTO materials "
                    "(id, code, name, unit, active, unit_price_minor, serialised) "
                    "VALUES (:id, 'MIG-PRICE-0', 'Zero price', 'pcs', 1, 0, 0)"
                ),
                {"id": uuid.uuid4().hex},
            )
            connection.execute(
                text(
                    "INSERT INTO materials "
                    "(id, code, name, unit, active, unit_price_minor, serialised) "
                    "VALUES (:id, 'MIG-PRICE-1', 'Priced', 'pcs', 1, 12345, 0)"
                ),
                {"id": uuid.uuid4().hex},
            )

        command.upgrade(config, "head")
        columns = {
            column["name"] for column in inspect(engine).get_columns("materials")
        }
        assert {"chargeable", "cost_price_minor"} <= columns
        txn_columns = {
            column["name"]
            for column in inspect(engine).get_columns("inventory_transactions")
        }
        assert "received_cost_price_minor" in txn_columns

        with Session(engine) as db:
            rows = {
                material.code: material
                for material in db.scalars(select(Material)).all()
            }
        assert rows["MIG-PRICE-0"].chargeable is False
        assert rows["MIG-PRICE-0"].cost_price_minor is None
        assert rows["MIG-PRICE-1"].chargeable is True
        assert rows["MIG-PRICE-1"].cost_price_minor is None
        assert rows["MIG-PRICE-1"].unit_price_minor == 12345

        command.downgrade(config, "0027")
        columns = {
            column["name"] for column in inspect(engine).get_columns("materials")
        }
        assert "chargeable" not in columns
        assert "cost_price_minor" not in columns
        txn_columns = {
            column["name"]
            for column in inspect(engine).get_columns("inventory_transactions")
        }
        assert "received_cost_price_minor" not in txn_columns
    finally:
        engine.dispose()
