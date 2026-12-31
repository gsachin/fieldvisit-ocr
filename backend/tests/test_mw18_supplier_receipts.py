"""MW-18: supplier receipts / GRN with the distinct received movement type.

Covers DEC-01/DEC-04:

* direct-post by inventory_user/system_admin only; read list by INVENTORY_ROLES;
* required supplier + GRN or invoice, new condition, active material/location,
  positive quantity, optional serial/line/invoice date/reason;
* cost snapshot role gate (COST_ROLES) and valuation;
* duplicate receipt protection (`RECEIPT_DUPLICATE`) + idempotent replay;
* serial duplicate receipt conflict;
* distinct `received` ledger/list/report type, no ticket/commercial release;
* migration 0033 upgrade/downgrade.
"""

from __future__ import annotations

import uuid
from decimal import Decimal

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, select

from app.db.models import AuditLog, InventoryBalance, InventoryTransaction, Material
from app.db.models.enums import InventoryTxnType
from tests.conftest import ADMIN_PHONE
from tests.test_mw13_security import (
    _install_workload,
    _register_and_login,
    _workload_headers,
)

INVENTORY_PHONE = "+919700000460"
MDA_PHONE = "+919700000461"
RM_PHONE = "+919700000462"
BACKEND_DIR = __import__("pathlib").Path(__file__).resolve().parents[1]


def _headers_for(client, register_user, phone: str, roles: tuple[str, ...], key: str):
    return _register_and_login(
        client, register_user, phone, name=f"MW18 {key}", roles=roles, key=f"mw18-{key}"
    )


def _location(client, headers, code: str, *, key: str):
    response = client.post(
        "/v1/stock-locations",
        json={"code": code, "name": code, "kind": "stores"},
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _material(
    client,
    headers,
    code: str,
    *,
    location_id: str | None = None,
    chargeable: bool = False,
    price: int = 0,
    cost: int | None = None,
    serialised: bool = False,
    key: str,
):
    body: dict[str, object] = {
        "code": code,
        "name": code,
        "unit": "pcs",
        "chargeable": chargeable,
        "unit_price_minor": price,
        "serialised": serialised,
    }
    if location_id:
        body["default_location_id"] = location_id
    if cost is not None:
        body["cost_price_minor"] = cost
    response = client.post(
        "/v1/materials",
        json=body,
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _receipt(
    client,
    headers,
    *,
    material_id: str,
    location_id: str,
    key: str,
    supplier: str = "MedSupply",
    grn: str | None = "GRN-001",
    invoice: str | None = None,
    quantity: float = 10,
    invoice_date: str | None = None,
    grn_line_no: str | None = None,
    part_serial: str | None = None,
    reason: str | None = None,
    cost: int | None = None,
    include_grn: bool = True,
    include_cost: bool = False,
    extra: dict | None = None,
):
    body: dict[str, object] = {
        "material_id": material_id,
        "location_id": location_id,
        "quantity": quantity,
        "condition": "new",
        "supplier_name": supplier,
    }
    if include_grn and grn is not None:
        body["grn_reference"] = grn
    if invoice is not None:
        body["invoice_reference"] = invoice
    if invoice_date is not None:
        body["invoice_date"] = invoice_date
    if grn_line_no is not None:
        body["grn_line_no"] = grn_line_no
    if part_serial is not None:
        body["part_serial"] = part_serial
    if reason is not None:
        body["reason"] = reason
    if include_cost:
        body["received_cost_price_minor"] = cost
    if extra:
        body.update(extra)
    return client.post(
        "/v1/inventory/receipts",
        json=body,
        headers={**headers, "Idempotency-Key": key},
    )


def _availability(client, headers, material_id: str, location_id: str) -> dict:
    response = client.get(
        "/v1/inventory/availability",
        params={"material_id": material_id, "location_id": location_id},
        headers=headers,
    )
    assert response.status_code == 200, response.text
    return next(
        item
        for item in response.json()["items"]
        if item["material_id"] == material_id
        and item["location_id"] == location_id
    )


def test_receipt_direct_post_balance_ledger_list_and_no_release(
    client, headers, approved_centre, register_user
) -> None:
    inventory_headers, inventory_id = _headers_for(
        client, register_user, INVENTORY_PHONE, ("inventory_user",), "inv"
    )
    location = _location(client, headers, "MW18-LOC", key="mw18-loc")
    material = _material(
        client,
        headers,
        "MW18-CHARGE",
        location_id=location["id"],
        chargeable=True,
        price=15000,
        cost=80000,
        key="mw18-mat",
    )

    posted = _receipt(
        client,
        inventory_headers,
        material_id=material["id"],
        location_id=location["id"],
        key="mw18-receipt-1",
        supplier="MedSupply",
        grn="GRN-001",
        quantity=10,
        invoice_date="2026-12-01",
        reason="Monthly replenishment",
    )
    assert posted.status_code == 201, posted.text
    body = posted.json()
    assert body["transaction_type"] == "received"
    assert body["status"] == "approved"
    assert body["condition"] == "new"
    assert body["quantity"] == 10
    assert body["supplier_name"] == "MedSupply"
    assert body["grn_reference"] == "GRN-001"
    assert body["invoice_date"] == "2026-12-01"
    assert body["location_id"] == location["id"]
    assert body["ticket_id"] is None
    assert body["release_required"] is False
    assert body["received_cost_price_minor"] is None

    avail = _availability(
        client, inventory_headers, material["id"], location["id"]
    )
    assert avail["on_hand"] == 10
    assert avail["new_quantity"] == 10
    assert avail["proposed"] == 0
    assert avail["available"] == 10

    factory = client.app.state.session_factory
    with factory() as db:
        balance = db.scalar(
            select(InventoryBalance).where(
                InventoryBalance.material_id == uuid.UUID(material["id"]),
                InventoryBalance.location_id == uuid.UUID(location["id"]),
            )
        )
        assert balance is not None
        assert Decimal(balance.on_hand) == Decimal("10")
        assert Decimal(balance.new_quantity) == Decimal("10")
        audit = db.scalar(
            select(AuditLog).where(
                AuditLog.action == "inventory.received",
                AuditLog.entity_id == uuid.UUID(body["id"]),
            )
        )
        assert audit is not None
        assert audit.actor_user_id == uuid.UUID(inventory_id)
        assert audit.after["supplier_name"] == "MedSupply"
        assert audit.after["grn_reference"] == "GRN-001"
        assert audit.after["received_cost_price_minor"] is None
        assert audit.after["balance_after"]["on_hand"] == 10.0

    # Ledger/list/report distinguish received; no ticket/commercial context.
    ledger = client.get(
        "/v1/inventory/transactions",
        params={"transaction_type": "received"},
        headers=inventory_headers,
    )
    assert ledger.status_code == 200, ledger.text
    assert [item["id"] for item in ledger.json()["items"]] == [body["id"]]
    receipts = client.get(
        "/v1/inventory/receipts",
        params={"supplier": "medsupply"},
        headers=inventory_headers,
    )
    assert receipts.status_code == 200, receipts.text
    assert receipts.json()["items"][0]["id"] == body["id"]
    assert receipts.json()["items"][0]["transaction_type"] == "received"

    # Opening stock is blocked after a supplier receipt at the location.
    opening = client.post(
        "/v1/inventory/opening-stock",
        json={
            "material_id": material["id"],
            "location_id": location["id"],
            "quantity": 1,
            "condition": "new",
            "reason": "Opening stock at go-live",
        },
        headers={**inventory_headers, "Idempotency-Key": "mw18-opening-blocked"},
    )
    assert opening.status_code == 409, opening.text
    assert opening.json()["code"] == "OPENING_STOCK_ALREADY_POSTED"


def test_receipt_cost_snapshot_is_cost_role_only_and_valuation(
    client, headers, approved_centre, register_user
) -> None:
    inventory_headers, _ = _headers_for(
        client, register_user, INVENTORY_PHONE, ("inventory_user",), "inv-cost"
    )
    system_headers, _ = _headers_for(
        client, register_user, "+919700000463", ("system_admin",), "sys-cost"
    )
    location = _location(client, headers, "MW18-COST-LOC", key="mw18-cost-loc")
    material = _material(
        client,
        headers,
        "MW18-COST-MAT",
        location_id=location["id"],
        cost=80000,
        key="mw18-cost-mat",
    )

    denied = _receipt(
        client,
        inventory_headers,
        material_id=material["id"],
        location_id=location["id"],
        key="mw18-cost-denied",
        supplier="MedSupply",
        grn="GRN-COST-0",
        quantity=1,
        cost=50000,
        include_cost=True,
    )
    assert denied.status_code == 403, denied.text
    assert denied.json()["code"] == "COMMERCIAL_FIELD_FORBIDDEN"
    assert [f["field"] for f in denied.json()["fields"]] == [
        "received_cost_price_minor"
    ]

    explicit = _receipt(
        client,
        system_headers,
        material_id=material["id"],
        location_id=location["id"],
        key="mw18-cost-ok",
        supplier="MedSupply",
        grn="GRN-COST-1",
        quantity=3,
        cost=50000,
        include_cost=True,
    )
    assert explicit.status_code == 201, explicit.text
    assert explicit.json()["received_cost_price_minor"] == 50000
    factory = client.app.state.session_factory
    with factory() as db:
        audit = db.scalar(
            select(AuditLog).where(
                AuditLog.action == "inventory.received",
                AuditLog.entity_id == uuid.UUID(explicit.json()["id"]),
            )
        )
        assert audit is not None
        assert audit.after["received_cost_price_minor"] == 50000
        # Cost is masked on the inventory ledger read for non-cost roles.
    inv_read = client.get(
        f"/v1/inventory/transactions/{explicit.json()['id']}",
        headers=inventory_headers,
    )
    assert inv_read.status_code == 200, inv_read.text
    assert inv_read.json()["received_cost_price_minor"] is None

    # Cost role with blank cost snapshots the material standard cost.
    blank = _receipt(
        client,
        system_headers,
        material_id=material["id"],
        location_id=location["id"],
        key="mw18-cost-blank",
        supplier="MedSupply",
        grn="GRN-COST-2",
        quantity=2,
    )
    assert blank.status_code == 201, blank.text
    assert blank.json()["received_cost_price_minor"] == 80000

    # Valuation (COST_ROLES only) uses the latest snapshot at the location
    # (2*80000 latest + 3 on hand) = 5 * 80000 = 400000; inventory_user sees
    # masked null.
    listed = client.get(
        "/v1/materials",
        params={"q": "MW18-COST-MAT"},
        headers=system_headers,
    )
    assert listed.status_code == 200, listed.text
    assert listed.json()["items"][0]["stock_value_minor"] == 400000
    hidden = client.get(
        "/v1/materials",
        params={"q": "MW18-COST-MAT"},
        headers=inventory_headers,
    )
    assert hidden.status_code == 200, hidden.text
    assert hidden.json()["items"][0]["stock_value_minor"] is None

    # Inventory user receipt (blank cost) stores null snapshot.
    inv_receipt = _receipt(
        client,
        inventory_headers,
        material_id=material["id"],
        location_id=location["id"],
        key="mw18-cost-inv-null",
        supplier="MedSupply",
        grn="GRN-COST-3",
        quantity=1,
    )
    assert inv_receipt.status_code == 201, inv_receipt.text
    assert inv_receipt.json()["received_cost_price_minor"] is None


def test_receipt_validation_and_role_gates(
    client, headers, approved_centre, register_user, mobile_headers
) -> None:
    _install_workload(client)
    inventory_headers, _ = _headers_for(
        client, register_user, INVENTORY_PHONE, ("inventory_user",), "inv-val"
    )
    mda_headers, _ = _headers_for(
        client, register_user, MDA_PHONE, ("master_data_admin",), "mda-val"
    )
    rm_headers, _ = _headers_for(
        client, register_user, RM_PHONE, ("reporting_manager",), "rm-val"
    )
    location = _location(client, headers, "MW18-VAL-LOC", key="mw18-val-loc")
    material = _material(
        client,
        headers,
        "MW18-VAL-MAT",
        location_id=location["id"],
        key="mw18-val-mat",
    )

    # Blank/missing supplier or blank GRN+invoice -> 422.
    blank_supplier = _receipt(
        client,
        inventory_headers,
        material_id=material["id"],
        location_id=location["id"],
        key="mw18-val-supplier",
        supplier="   ",
        grn="GRN-VAL-1",
    )
    assert blank_supplier.status_code == 422, blank_supplier.text
    assert blank_supplier.json()["fields"][0]["field"] == "supplier_name"

    no_ref = _receipt(
        client,
        inventory_headers,
        material_id=material["id"],
        location_id=location["id"],
        key="mw18-val-ref",
        supplier="MedSupply",
        grn="   ",
        include_grn=True,
    )
    assert no_ref.status_code == 422, no_ref.text
    assert no_ref.json()["fields"][0]["field"] == "grn_reference"

    missing_grn_key = _receipt(
        client,
        inventory_headers,
        material_id=material["id"],
        location_id=location["id"],
        key="mw18-val-missing-ref",
        supplier="MedSupply",
        grn=None,
        include_grn=False,
    )
    assert missing_grn_key.status_code == 422, missing_grn_key.text

    for index, quantity in enumerate((0, -1)):
        bad_qty = _receipt(
            client,
            inventory_headers,
            material_id=material["id"],
            location_id=location["id"],
            key=f"mw18-val-qty-{index}",
            supplier="MedSupply",
            grn=f"GRN-QTY-{index}",
            quantity=quantity,
        )
        assert bad_qty.status_code == 422, bad_qty.text

    bad_condition = _receipt(
        client,
        inventory_headers,
        material_id=material["id"],
        location_id=location["id"],
        key="mw18-val-condition",
        supplier="MedSupply",
        grn="GRN-COND",
        extra={"condition": "used"},
    )
    assert bad_condition.status_code == 422, bad_condition.text

    bad_cost = _receipt(
        client,
        headers,
        material_id=material["id"],
        location_id=location["id"],
        key="mw18-val-cost",
        supplier="MedSupply",
        grn="GRN-COST-NEG",
        include_cost=True,
        cost=-1,
    )
    assert bad_cost.status_code == 422, bad_cost.text

    # Invoice-only is valid.
    invoice_only = _receipt(
        client,
        inventory_headers,
        material_id=material["id"],
        location_id=location["id"],
        key="mw18-val-invoice-only",
        supplier="MedSupply",
        grn=None,
        include_grn=False,
        invoice="INV-2026-001",
    )
    assert invoice_only.status_code == 201, invoice_only.text
    assert invoice_only.json()["grn_reference"] is None
    assert invoice_only.json()["invoice_reference"] == "INV-2026-001"

    # Inactive material / location -> 422.
    inactive_material = _material(
        client,
        headers,
        "MW18-INACTIVE-MAT",
        location_id=location["id"],
        key="mw18-inactive-mat",
    )
    deactivated = client.patch(
        f"/v1/materials/{inactive_material['id']}",
        json={"active": False},
        headers={
            **headers,
            "X-Actor-Phone": ADMIN_PHONE,
            "Idempotency-Key": "mw18-deactivate-mat",
        },
    )
    assert deactivated.status_code == 200, deactivated.text
    inactive_attempt = _receipt(
        client,
        inventory_headers,
        material_id=inactive_material["id"],
        location_id=location["id"],
        key="mw18-val-inactive-mat",
        supplier="MedSupply",
        grn="GRN-INACTIVE-MAT",
    )
    assert inactive_attempt.status_code == 422, inactive_attempt.text
    assert inactive_attempt.json()["fields"][0]["field"] == "material_id"

    inactive_location = _location(client, headers, "MW18-INACTIVE-LOC", key="mw18-inactive-loc")
    loc_off = client.patch(
        f"/v1/stock-locations/{inactive_location['id']}",
        json={"active": False},
        headers={
            **headers,
            "X-Actor-Phone": ADMIN_PHONE,
            "Idempotency-Key": "mw18-deactivate-loc",
        },
    )
    assert loc_off.status_code == 200, loc_off.text
    inactive_loc_attempt = _receipt(
        client,
        inventory_headers,
        material_id=material["id"],
        location_id=inactive_location["id"],
        key="mw18-val-inactive-loc",
        supplier="MedSupply",
        grn="GRN-INACTIVE-LOC",
    )
    assert inactive_loc_attempt.status_code == 422, inactive_loc_attempt.text
    assert inactive_loc_attempt.json()["code"] == "LOCATION_INACTIVE"

    # Role gates: only inventory_user/system_admin direct-post; field,
    # reporting_manager and master_data_admin are denied; inventory roles can
    # read the list; missing workload actor fails closed.
    for label, auth_headers in (
        ("field", mobile_headers),
        ("reporting_manager", rm_headers),
        ("master_data_admin", mda_headers),
    ):
        denied = _receipt(
            client,
            auth_headers,
            material_id=material["id"],
            location_id=location["id"],
            key=f"mw18-role-{label}",
            supplier="MedSupply",
            grn=f"GRN-ROLE-{label}",
        )
        assert denied.status_code == 403, (label, denied.text)
        assert denied.json()["code"] == "FORBIDDEN"

    for label, auth_headers in (
        ("field", mobile_headers),
        ("reporting_manager", rm_headers),
    ):
        denied_list = client.get(
            "/v1/inventory/receipts", headers=auth_headers
        )
        assert denied_list.status_code == 403, (label, denied_list.text)

    mda_list = client.get("/v1/inventory/receipts", headers=mda_headers)
    assert mda_list.status_code == 200, mda_list.text

    missing_actor = client.post(
        "/v1/inventory/receipts",
        json={
            "material_id": material["id"],
            "location_id": location["id"],
            "quantity": 1,
            "supplier_name": "MedSupply",
            "grn_reference": "GRN-NOACTOR",
        },
        headers={**_workload_headers(), "Idempotency-Key": "mw18-noactor"},
    )
    assert missing_actor.status_code == 401, missing_actor.text
    assert missing_actor.json()["code"] == "ACTOR_REQUIRED"

    workload_ok = client.post(
        "/v1/inventory/receipts",
        json={
            "material_id": material["id"],
            "location_id": location["id"],
            "quantity": 2,
            "supplier_name": "MedSupply",
            "grn_reference": "GRN-WORKLOAD",
        },
        headers={
            **_workload_headers(INVENTORY_PHONE),
            "Idempotency-Key": "mw18-workload-ok",
        },
    )
    assert workload_ok.status_code == 201, workload_ok.text


def test_receipt_duplicates_idempotency_and_serials(
    client, headers, approved_centre, register_user
) -> None:
    inventory_headers, _ = _headers_for(
        client, register_user, INVENTORY_PHONE, ("inventory_user",), "inv-dup"
    )
    location = _location(client, headers, "MW18-DUP-LOC", key="mw18-dup-loc")
    material = _material(
        client,
        headers,
        "MW18-DUP-MAT",
        location_id=location["id"],
        key="mw18-dup-mat",
    )

    first = _receipt(
        client,
        inventory_headers,
        material_id=material["id"],
        location_id=location["id"],
        key="mw18-dup-1",
        supplier="MedSupply",
        grn="GRN-DUP-1",
        quantity=5,
    )
    assert first.status_code == 201, first.text
    first_id = first.json()["id"]

    # Same idempotency key replays; no duplicate balance/audit/row.
    replay = _receipt(
        client,
        inventory_headers,
        material_id=material["id"],
        location_id=location["id"],
        key="mw18-dup-1",
        supplier="MedSupply",
        grn="GRN-DUP-1",
        quantity=5,
    )
    assert replay.status_code == 201, replay.text
    assert replay.headers.get("Idempotent-Replay") == "true"
    assert replay.json()["id"] == first_id
    assert _availability(
        client, inventory_headers, material["id"], location["id"]
    )["on_hand"] == 5

    # Same supplier+GRN+material with a new key -> RECEIPT_DUPLICATE.
    duplicate = _receipt(
        client,
        inventory_headers,
        material_id=material["id"],
        location_id=location["id"],
        key="mw18-dup-2",
        supplier="medsupply",
        grn="grn-dup-1",
        quantity=5,
    )
    assert duplicate.status_code == 409, duplicate.text
    dup_body = duplicate.json()
    assert dup_body["code"] == "RECEIPT_DUPLICATE"
    assert dup_body["allowed_actions"] == ["view_existing_receipt"]
    assert any(
        field["field"] == "existing_receipt_id" and field["message"] == first_id
        for field in dup_body["fields"]
    )
    assert _availability(
        client, inventory_headers, material["id"], location["id"]
    )["on_hand"] == 5

    factory = client.app.state.session_factory
    with factory() as db:
        rows = db.scalars(
            select(InventoryTransaction).where(
                InventoryTransaction.material_id == uuid.UUID(material["id"]),
                InventoryTransaction.transaction_type == InventoryTxnType.RECEIVED,
            )
        ).all()
        assert len(rows) == 1

    # A distinct GRN line allows another line on the same GRN/material.
    line_two = _receipt(
        client,
        inventory_headers,
        material_id=material["id"],
        location_id=location["id"],
        key="mw18-dup-line-2",
        supplier="MedSupply",
        grn="GRN-DUP-1",
        grn_line_no="2",
        quantity=2,
    )
    assert line_two.status_code == 201, line_two.text

    # Invoice-only duplicates are also blocked.
    inv_one = _receipt(
        client,
        inventory_headers,
        material_id=material["id"],
        location_id=location["id"],
        key="mw18-dup-inv-1",
        supplier="OtherSupply",
        grn=None,
        include_grn=False,
        invoice="INV-DUP-1",
        quantity=1,
    )
    assert inv_one.status_code == 201, inv_one.text
    inv_dup = _receipt(
        client,
        inventory_headers,
        material_id=material["id"],
        location_id=location["id"],
        key="mw18-dup-inv-2",
        supplier="OtherSupply",
        grn=None,
        include_grn=False,
        invoice="inv-dup-1",
        quantity=1,
    )
    assert inv_dup.status_code == 409, inv_dup.text
    assert inv_dup.json()["code"] == "RECEIPT_DUPLICATE"

    # Serialised material: serial required; duplicate serial receipt conflict.
    serialised = _material(
        client,
        headers,
        "MW18-SERIAL-MAT",
        location_id=location["id"],
        serialised=True,
        key="mw18-serial-mat",
    )
    missing_serial = _receipt(
        client,
        inventory_headers,
        material_id=serialised["id"],
        location_id=location["id"],
        key="mw18-serial-missing",
        supplier="MedSupply",
        grn="GRN-SER-0",
        quantity=1,
    )
    assert missing_serial.status_code == 422, missing_serial.text
    assert missing_serial.json()["fields"][0]["field"] == "part_serial"

    bulk_serial = _receipt(
        client,
        inventory_headers,
        material_id=serialised["id"],
        location_id=location["id"],
        key="mw18-serial-bulk-qty",
        supplier="MedSupply",
        grn="GRN-SER-BULK",
        quantity=50,
        part_serial="SN-MW18-BULK",
    )
    assert bulk_serial.status_code == 422, bulk_serial.text
    bulk_body = bulk_serial.json()
    assert bulk_body["code"] == "VALIDATION_FAILED"
    assert bulk_body["fields"][0]["field"] == "quantity"
    assert "quantity 1" in bulk_body["fields"][0]["message"]

    serial_ok = _receipt(
        client,
        inventory_headers,
        material_id=serialised["id"],
        location_id=location["id"],
        key="mw18-serial-ok",
        supplier="MedSupply",
        grn="GRN-SER-1",
        quantity=1,
        part_serial="SN-MW18-1",
    )
    assert serial_ok.status_code == 201, serial_ok.text
    assert serial_ok.json()["part_serial"] == "SN-MW18-1"

    same_serial_dup_ref = _receipt(
        client,
        inventory_headers,
        material_id=serialised["id"],
        location_id=location["id"],
        key="mw18-serial-dup-ref",
        supplier="MedSupply",
        grn="GRN-SER-1",
        quantity=1,
        part_serial="SN-MW18-1",
    )
    assert same_serial_dup_ref.status_code == 409, same_serial_dup_ref.text
    assert same_serial_dup_ref.json()["code"] == "RECEIPT_DUPLICATE"

    same_serial_other_ref = _receipt(
        client,
        inventory_headers,
        material_id=serialised["id"],
        location_id=location["id"],
        key="mw18-serial-dup-other",
        supplier="MedSupply",
        grn="GRN-SER-2",
        quantity=1,
        part_serial="SN-MW18-1",
    )
    assert same_serial_other_ref.status_code == 409, same_serial_other_ref.text
    serial_dup_body = same_serial_other_ref.json()
    assert serial_dup_body["code"] == "SERIAL_ALREADY_RECEIVED"
    first_serial_receipt = _receipt(
        client,
        inventory_headers,
        material_id=serialised["id"],
        location_id=location["id"],
        key="mw18-serial-first-for-link",
        supplier="MedSupply",
        grn="GRN-SER-3",
        quantity=1,
        part_serial="SN-MW18-2",
    )
    assert first_serial_receipt.status_code == 201, first_serial_receipt.text
    serialised_existing_id = first_serial_receipt.json()["id"]
    same_serial_new = _receipt(
        client,
        inventory_headers,
        material_id=serialised["id"],
        location_id=location["id"],
        key="mw18-serial-dup-link",
        supplier="MedSupply",
        grn="GRN-SER-4",
        quantity=1,
        part_serial="SN-MW18-2",
    )
    assert same_serial_new.status_code == 409, same_serial_new.text
    serial_link_body = same_serial_new.json()
    assert serial_link_body["code"] == "SERIAL_ALREADY_RECEIVED"
    assert any(
        field["field"] == "existing_receipt_id"
        and field["message"] == serialised_existing_id
        for field in serial_link_body["fields"]
    )
    assert set(serial_link_body["allowed_actions"]) >= {
        "view_existing_receipt",
        "use_another_serial",
    }
    assert serial_dup_body["allowed_actions"] == [
        "view_existing_receipt",
        "use_another_serial",
    ]


def test_migration_0033_received_type_and_receipt_columns(
    tmp_path, monkeypatch
) -> None:
    db_path = tmp_path / "migration-0033.db"
    url = f"sqlite:///{db_path}"
    monkeypatch.setenv("DATABASE_URL", url)
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_DIR / "migrations"))
    config.set_main_option("prepend_sys_path", str(BACKEND_DIR))
    config.set_main_option("sqlalchemy.url", url)
    command.upgrade(config, "0032")
    engine = create_engine(url)
    try:
        columns_before = {
            c["name"]
            for c in inspect(engine).get_columns("inventory_transactions")
        }
        assert "supplier_name" not in columns_before
        assert "grn_reference" not in columns_before

        command.upgrade(config, "head")
        inspector = inspect(engine)
        columns = {c["name"]: c for c in inspector.get_columns("inventory_transactions")}
        for name in (
            "supplier_name",
            "grn_reference",
            "invoice_reference",
            "invoice_date",
            "grn_line_no",
            "received_cost_price_minor",
        ):
            assert name in columns
            assert columns[name]["nullable"] is True
        checks = " ".join(
            str(item.get("sqltext", ""))
            for item in inspector.get_check_constraints("inventory_transactions")
        )
        assert "'received'" in checks

        command.downgrade(config, "0032")
        columns_after = {
            c["name"]
            for c in inspect(engine).get_columns("inventory_transactions")
        }
        for name in (
            "supplier_name",
            "grn_reference",
            "invoice_reference",
            "invoice_date",
            "grn_line_no",
        ):
            assert name not in columns_after
        checks_after = " ".join(
            str(item.get("sqltext", ""))
            for item in inspect(engine).get_check_constraints(
                "inventory_transactions"
            )
        )
        assert "'received'" not in checks_after
    finally:
        engine.dispose()
