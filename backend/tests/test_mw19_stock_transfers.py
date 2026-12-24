"""MW-19: stock transfers between locations (paired transfer_out/transfer_in).

Covers DEC-01/DEC-04:

* dispatch reduces source on-hand/condition bucket and records in-transit;
  receive adds destination stock and clears in-transit; cancel before receipt
  restores source via compensating transfer_in; receive/cancel after terminal
  state conflict;
* source available check (on_hand - proposed - held) under locks;
* validation (distinct active locations, active material, reason 10–500,
  duplicate material+condition lines, quantities, serials);
* serialised transfers (one serial per unit, source serial state, in-transit,
  receive/cancel restoration, duplicate/unknown rejection);
* roles, idempotent replay, audit, availability transit fields, location
  deactivation guard, migration 0034.
"""

from __future__ import annotations

import uuid
from decimal import Decimal

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, select

from app.db.models import (
    AuditLog,
    InventoryHold,
    InventoryTransaction,
    StockTransfer,
    StockTransferLine,
)
from app.db.models.enums import InventoryTxnStatus, InventoryTxnType
from app.services import inventory as inventory_service
from tests.conftest import ADMIN_PHONE
from tests.test_mw13_security import (
    _install_workload,
    _register_and_login,
    _workload_headers,
)

INV_A_PHONE = "+919700000470"
INV_B_PHONE = "+919700000471"
MDA_PHONE = "+919700000472"
RM_PHONE = "+919700000473"
BACKEND_DIR = __import__("pathlib").Path(__file__).resolve().parents[1]


def _users(client, register_user):
    users = {}
    for key, phone, roles in (
        ("inv_a", INV_A_PHONE, ("inventory_user",)),
        ("inv_b", INV_B_PHONE, ("inventory_user",)),
        ("mda", MDA_PHONE, ("master_data_admin",)),
        ("rm", RM_PHONE, ("reporting_manager",)),
    ):
        headers, user_id = _register_and_login(
            client, register_user, phone, name=f"MW19 {key}", roles=roles, key=f"mw19-{key}"
        )
        users[key] = (headers, user_id)
    return users


def _location(
    client,
    headers,
    code: str,
    *,
    key: str,
    kind: str = "stores",
    warehouse_location_id: str | None = None,
    user_id: str | None = None,
):
    body: dict[str, object] = {"code": code, "name": code, "kind": kind}
    if warehouse_location_id:
        body["warehouse_location_id"] = warehouse_location_id
    if user_id:
        body["user_id"] = user_id
    response = client.post(
        "/v1/stock-locations",
        json=body,
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _material(
    client,
    headers,
    code: str,
    *,
    location_id: str,
    serialised: bool = False,
    key: str,
):
    response = client.post(
        "/v1/materials",
        json={
            "code": code,
            "name": code,
            "unit": "pcs",
            "default_location_id": location_id,
            "serialised": serialised,
        },
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _opening(
    client,
    headers,
    material_id: str,
    location_id: str,
    quantity: float,
    *,
    condition: str = "new",
    key: str,
    part_serial: str | None = None,
):
    body: dict[str, object] = {
        "material_id": material_id,
        "location_id": location_id,
        "quantity": quantity,
        "condition": condition,
        "reason": "Opening stock at go-live",
    }
    if part_serial is not None:
        body["part_serial"] = part_serial
    response = client.post(
        "/v1/inventory/opening-stock",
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
    serial: str,
    key: str,
):
    response = client.post(
        "/v1/inventory/receipts",
        json={
            "material_id": material_id,
            "location_id": location_id,
            "quantity": 1,
            "condition": "new",
            "supplier_name": "MedSupply",
            "grn_reference": f"GRN-{key}",
            "part_serial": serial,
        },
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _transfer(
    client,
    headers,
    *,
    source_id: str,
    destination_id: str,
    lines: list[dict],
    key: str,
    reason: str = "Replenish van stock for the week",
    extra: dict | None = None,
):
    body: dict[str, object] = {
        "source_location_id": source_id,
        "destination_location_id": destination_id,
        "reason": reason,
        "lines": lines,
    }
    if extra:
        body.update(extra)
    return client.post(
        "/v1/inventory/transfers",
        json=body,
        headers={**headers, "Idempotency-Key": key},
    )


def _receive(client, headers, transfer_id: str, *, key: str):
    return client.post(
        f"/v1/inventory/transfers/{transfer_id}/receive",
        headers={**headers, "Idempotency-Key": key},
    )


def _cancel(client, headers, transfer_id: str, *, key: str, reason: str | None = "Vehicle unavailable for loading"):
    body: dict[str, object] = {}
    if reason is not None:
        body["reason"] = reason
    return client.post(
        f"/v1/inventory/transfers/{transfer_id}/cancel",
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
        (
            item
            for item in response.json()["items"]
            if item["material_id"] == material_id
            and item["location_id"] == location_id
        ),
        None,
    ) or {"on_hand": 0, "new_quantity": 0, "used_collected_quantity": 0,
           "proposed": 0, "held": 0, "available": 0,
           "incoming_in_transit": 0, "outgoing_in_transit": 0}


def test_dispatch_receive_balances_availability_audit_and_idempotency(
    client, headers, approved_centre, register_user
) -> None:
    users = _users(client, register_user)
    inv_a = users["inv_a"][0]
    inv_b, inv_b_id = users["inv_b"]
    source = _location(client, headers, "MW19-STORE", key="mw19-store")
    destination = _location(
        client,
        headers,
        "MW19-VAN",
        key="mw19-van",
        kind="van",
        warehouse_location_id=source["id"],
    )
    material = _material(
        client, headers, "MW19-MAT", location_id=source["id"], key="mw19-mat"
    )
    _opening(client, headers, material["id"], source["id"], 10, key="mw19-open")

    dispatched = _transfer(
        client,
        inv_a,
        source_id=source["id"],
        destination_id=destination["id"],
        lines=[{"material_id": material["id"], "quantity": 5, "condition": "new"}],
        key="mw19-dispatch-1",
    )
    assert dispatched.status_code == 201, dispatched.text
    body = dispatched.json()
    transfer_id = body["id"]
    assert body["status"] == "dispatched"
    assert body["code"].startswith("TRF-")
    assert body["transfer_group_id"] == transfer_id
    assert body["source_location_code"] == "MW19-STORE"
    assert body["destination_location_code"] == "MW19-VAN"
    assert body["dispatched_by_name"] == "MW19 inv_a"
    assert body["lines"][0]["quantity"] == 5
    assert body["lines"][0]["in_transit_quantity"] == 5
    assert body["lines"][0]["out_transaction_id"] is not None
    assert body["lines"][0]["in_transaction_id"] is None

    # Source reduced; in-transit visible at source (out) and destination (in);
    # destination on-hand unchanged until receive.
    src = _availability(client, headers, material["id"], source["id"])
    assert src["on_hand"] == 5
    assert src["new_quantity"] == 5
    assert src["outgoing_in_transit"] == 5
    assert src["incoming_in_transit"] == 0
    dst = _availability(client, headers, material["id"], destination["id"])
    assert dst["on_hand"] == 0
    assert dst["incoming_in_transit"] == 5
    assert dst["outgoing_in_transit"] == 0

    # Ledger has one approved transfer_out negative row with transfer links.
    ledger = client.get(
        "/v1/inventory/transactions",
        params={"transaction_type": "transfer_out"},
        headers=headers,
    )
    assert ledger.status_code == 200, ledger.text
    out_rows = ledger.json()["items"]
    assert len(out_rows) == 1
    assert out_rows[0]["quantity"] == -5
    assert out_rows[0]["transfer_group_id"] == transfer_id
    assert out_rows[0]["transfer_line_id"] == body["lines"][0]["id"]

    factory = client.app.state.session_factory
    with factory() as db:
        audit = db.scalar(
            select(AuditLog).where(
                AuditLog.action == "transfer.dispatched",
                AuditLog.entity_id == uuid.UUID(transfer_id),
            )
        )
        assert audit is not None
        assert audit.after["status"] == "dispatched"
        assert audit.after["lines"][0]["in_transit_quantity"] == 5.0

    # Idempotent replay returns the same transfer without duplicate ledger.
    replay = _transfer(
        client,
        inv_a,
        source_id=source["id"],
        destination_id=destination["id"],
        lines=[{"material_id": material["id"], "quantity": 5, "condition": "new"}],
        key="mw19-dispatch-1",
    )
    assert replay.status_code == 201, replay.text
    assert replay.headers.get("Idempotent-Replay") == "true"
    assert replay.json()["id"] == transfer_id

    # List + detail filters.
    listed = client.get(
        "/v1/inventory/transfers",
        params={"status": "dispatched", "material_id": material["id"]},
        headers=inv_b,
    )
    assert listed.status_code == 200, listed.text
    assert [item["id"] for item in listed.json()["items"]] == [transfer_id]
    detail = client.get(
        f"/v1/inventory/transfers/{transfer_id}", headers=users["mda"][0]
    )
    assert detail.status_code == 200, detail.text
    assert detail.json()["status"] == "dispatched"

    # Receive by a different inventory user at destination.
    received = _receive(client, inv_b, transfer_id, key="mw19-receive-1")
    assert received.status_code == 200, received.text
    received_body = received.json()
    assert received_body["status"] == "received"
    assert received_body["received_by_name"] == "MW19 inv_b"
    assert received_body["lines"][0]["in_transit_quantity"] == 0
    assert received_body["lines"][0]["in_transaction_id"] is not None

    src_after = _availability(client, headers, material["id"], source["id"])
    assert src_after["on_hand"] == 5
    assert src_after["outgoing_in_transit"] == 0
    dst_after = _availability(client, headers, material["id"], destination["id"])
    assert dst_after["on_hand"] == 5
    assert dst_after["new_quantity"] == 5
    assert dst_after["incoming_in_transit"] == 0

    ledger_in = client.get(
        "/v1/inventory/transactions",
        params={"transaction_type": "transfer_in"},
        headers=headers,
    )
    assert ledger_in.status_code == 200, ledger_in.text
    in_rows = ledger_in.json()["items"]
    assert len(in_rows) == 1
    assert in_rows[0]["quantity"] == 5
    assert in_rows[0]["stock_location"] == "MW19-VAN"
    assert in_rows[0]["transfer_group_id"] == transfer_id
    assert in_rows[0]["transfer_line_id"] == body["lines"][0]["id"]

    with factory() as db:
        row = db.get(StockTransfer, uuid.UUID(transfer_id))
        assert row is not None
        assert row.received_by is not None
        assert str(row.received_by) == inv_b_id
        audit = db.scalar(
            select(AuditLog).where(
                AuditLog.action == "transfer.received",
                AuditLog.entity_id == uuid.UUID(transfer_id),
            )
        )
        assert audit is not None
        assert audit.actor_user_id == uuid.UUID(inv_b_id)
        assert inventory_service.balance_drift(db) == []

    # Replay receive returns same result; terminal conflicts.
    receive_replay = _receive(client, inv_b, transfer_id, key="mw19-receive-1")
    assert receive_replay.status_code == 200, receive_replay.text
    assert receive_replay.headers.get("Idempotent-Replay") == "true"
    again = _receive(client, inv_b, transfer_id, key="mw19-receive-2")
    assert again.status_code == 409, again.text
    assert again.json()["code"] == "TRANSFER_ALREADY_RECEIVED"
    cancel_after = _cancel(client, inv_b, transfer_id, key="mw19-cancel-after")
    assert cancel_after.status_code == 409, cancel_after.text
    assert cancel_after.json()["code"] == "TRANSFER_ALREADY_RECEIVED"


def test_source_available_checks_and_used_condition_buckets(
    client, headers, approved_centre, register_user
) -> None:
    users = _users(client, register_user)
    inv_a = users["inv_a"][0]
    inv_b = users["inv_b"][0]
    source = _location(client, headers, "MW19-AVAIL-STORE", key="mw19-avail-store")
    destination = _location(
        client,
        headers,
        "MW19-AVAIL-VAN",
        key="mw19-avail-van",
        kind="van",
        warehouse_location_id=source["id"],
    )
    material = _material(
        client, headers, "MW19-AVAIL-MAT", location_id=source["id"], key="mw19-avail-mat"
    )
    _opening(client, headers, material["id"], source["id"], 5, key="mw19-avail-open")

    # Hold 1 and proposed outgoing 2 leave available = 2.
    hold = client.post(
        "/v1/inventory/holds",
        json={
            "material_id": material["id"],
            "location_id": source["id"],
            "quantity": 1,
            "source_type": "manual",
        },
        headers={**inv_b, "Idempotency-Key": "mw19-avail-hold"},
    )
    assert hold.status_code == 201, hold.text
    adjustment = client.post(
        "/v1/inventory/adjustments",
        json={
            "material_id": material["id"],
            "location_id": source["id"],
            "direction": "decrease",
            "quantity": 2,
            "reason": "Physical count correction confirmed by store",
        },
        headers={**inv_a, "Idempotency-Key": "mw19-avail-adj"},
    )
    assert adjustment.status_code == 201, adjustment.text
    avail = _availability(client, headers, material["id"], source["id"])
    assert avail["available"] == 2
    assert avail["proposed"] == 2
    assert avail["held"] == 1

    blocked = _transfer(
        client,
        inv_a,
        source_id=source["id"],
        destination_id=destination["id"],
        lines=[{"material_id": material["id"], "quantity": 3, "condition": "new"}],
        key="mw19-avail-blocked",
    )
    assert blocked.status_code == 409, blocked.text
    body = blocked.json()
    assert body["code"] == "TRANSFER_SOURCE_INSUFFICIENT"
    assert "2 pcs" in body["detail"]
    assert set(body["allowed_actions"]) >= {"record_opening_stock", "reduce_quantity"}
    with client.app.state.session_factory() as db:
        assert db.scalar(select(StockTransfer)) is None
        assert (
            db.scalar(
                select(InventoryTransaction).where(
                    InventoryTransaction.transaction_type
                    == InventoryTxnType.TRANSFER_OUT
                )
            )
            is None
        )

    allowed = _transfer(
        client,
        inv_a,
        source_id=source["id"],
        destination_id=destination["id"],
        lines=[{"material_id": material["id"], "quantity": 2, "condition": "new"}],
        key="mw19-avail-ok",
    )
    assert allowed.status_code == 201, allowed.text
    after = _availability(client, headers, material["id"], source["id"])
    assert after["on_hand"] == 3
    assert after["proposed"] == 2
    assert after["held"] == 1
    assert after["available"] == 0
    with client.app.state.session_factory() as db:
        active_hold = db.scalar(select(InventoryHold))
        assert active_hold is not None and active_hold.status == "active"

    # Used-condition stock preserves the used bucket directionally.
    used_material = _material(
        client,
        headers,
        "MW19-USED-MAT",
        location_id=source["id"],
        key="mw19-used-mat",
    )
    _opening(
        client,
        headers,
        used_material["id"],
        source["id"],
        4,
        condition="used",
        key="mw19-used-open",
    )
    used_transfer = _transfer(
        client,
        inv_a,
        source_id=source["id"],
        destination_id=destination["id"],
        lines=[
            {"material_id": used_material["id"], "quantity": 2, "condition": "used"}
        ],
        key="mw19-used-dispatch",
    )
    assert used_transfer.status_code == 201, used_transfer.text
    used_body = used_transfer.json()
    used_src = _availability(client, headers, used_material["id"], source["id"])
    assert used_src["on_hand"] == 2
    assert used_src["used_collected_quantity"] == 2
    used_dst = _availability(client, headers, used_material["id"], destination["id"])
    assert used_dst["on_hand"] == 0
    assert used_dst["incoming_in_transit"] == 2
    received = _receive(client, inv_b, used_body["id"], key="mw19-used-receive")
    assert received.status_code == 200, received.text
    used_dst_after = _availability(
        client, headers, used_material["id"], destination["id"]
    )
    assert used_dst_after["on_hand"] == 2
    assert used_dst_after["used_collected_quantity"] == 2
    with client.app.state.session_factory() as db:
        assert inventory_service.balance_drift(db) == []


def test_transfer_validation_roles_and_workload_actor(
    client, headers, approved_centre, register_user, mobile_headers
) -> None:
    _install_workload(client)
    users = _users(client, register_user)
    inv_a = users["inv_a"][0]
    mda = users["mda"][0]
    rm = users["rm"][0]
    source = _location(client, headers, "MW19-VAL-SRC", key="mw19-val-src")
    destination = _location(
        client,
        headers,
        "MW19-VAL-DST",
        key="mw19-val-dst",
        kind="van",
        warehouse_location_id=source["id"],
    )
    material = _material(
        client, headers, "MW19-VAL-MAT", location_id=source["id"], key="mw19-val-mat"
    )
    _opening(client, headers, material["id"], source["id"], 5, key="mw19-val-open")

    same = _transfer(
        client,
        inv_a,
        source_id=source["id"],
        destination_id=source["id"],
        lines=[{"material_id": material["id"], "quantity": 1}],
        key="mw19-val-same",
    )
    assert same.status_code == 422, same.text
    assert same.json()["fields"][0]["field"] == "destination_location_id"

    for index, reason in enumerate(("", "short", "123456789", " " * 10, "x" * 501)):
        bad_reason = _transfer(
            client,
            inv_a,
            source_id=source["id"],
            destination_id=destination["id"],
            lines=[{"material_id": material["id"], "quantity": 1}],
            key=f"mw19-val-reason-{index}",
            reason=reason,
        )
        assert bad_reason.status_code == 422, bad_reason.text
        assert bad_reason.json()["code"] == "VALIDATION_FAILED"
        assert bad_reason.json()["fields"][0]["field"] == "reason"

    for index, qty in enumerate((0, -1)):
        bad_qty = _transfer(
            client,
            inv_a,
            source_id=source["id"],
            destination_id=destination["id"],
            lines=[{"material_id": material["id"], "quantity": qty}],
            key=f"mw19-val-qty-{index}",
        )
        assert bad_qty.status_code == 422, bad_qty.text

    no_lines = client.post(
        "/v1/inventory/transfers",
        json={
            "source_location_id": source["id"],
            "destination_location_id": destination["id"],
            "reason": "Replenish van stock for the week",
            "lines": [],
        },
        headers={**inv_a, "Idempotency-Key": "mw19-val-no-lines"},
    )
    assert no_lines.status_code == 422, no_lines.text

    duplicate_table = _transfer(
        client,
        inv_a,
        source_id=source["id"],
        destination_id=destination["id"],
        lines=[
            {"material_id": material["id"], "quantity": 1, "condition": "new"},
            {"material_id": material["id"], "quantity": 2, "condition": "new"},
        ],
        key="mw19-val-duplicate-line",
    )
    assert duplicate_table.status_code == 422, duplicate_table.text

    inactive_material = _material(
        client, headers, "MW19-VAL-INACT", location_id=source["id"], key="mw19-val-inact"
    )
    off = client.patch(
        f"/v1/materials/{inactive_material['id']}",
        json={"active": False},
        headers={
            **headers,
            "X-Actor-Phone": ADMIN_PHONE,
            "Idempotency-Key": "mw19-val-inact-off",
        },
    )
    assert off.status_code == 200, off.text
    inactive_line = _transfer(
        client,
        inv_a,
        source_id=source["id"],
        destination_id=destination["id"],
        lines=[{"material_id": inactive_material["id"], "quantity": 1}],
        key="mw19-val-inactive-mat",
    )
    assert inactive_line.status_code == 422, inactive_line.text

    inactive_location = _location(
        client, headers, "MW19-VAL-INACT-LOC", key="mw19-val-inact-loc"
    )
    loc_off = client.patch(
        f"/v1/stock-locations/{inactive_location['id']}",
        json={"active": False},
        headers={
            **headers,
            "X-Actor-Phone": ADMIN_PHONE,
            "Idempotency-Key": "mw19-val-inact-loc-off",
        },
    )
    assert loc_off.status_code == 200, loc_off.text
    inactive_source = _transfer(
        client,
        inv_a,
        source_id=inactive_location["id"],
        destination_id=destination["id"],
        lines=[{"material_id": material["id"], "quantity": 1}],
        key="mw19-val-inactive-src",
    )
    assert inactive_source.status_code == 422, inactive_source.text
    assert inactive_source.json()["code"] == "LOCATION_INACTIVE"
    inactive_dest = _transfer(
        client,
        inv_a,
        source_id=source["id"],
        destination_id=inactive_location["id"],
        lines=[{"material_id": material["id"], "quantity": 1}],
        key="mw19-val-inactive-dst",
    )
    assert inactive_dest.status_code == 422, inactive_dest.text
    assert inactive_dest.json()["code"] == "LOCATION_INACTIVE"

    # Role gates.
    for label, auth in (
        ("field", mobile_headers),
        ("reporting_manager", rm),
        ("master_data_admin", mda),
    ):
        denied = _transfer(
            client,
            auth,
            source_id=source["id"],
            destination_id=destination["id"],
            lines=[{"material_id": material["id"], "quantity": 1}],
            key=f"mw19-val-role-{label}",
        )
        assert denied.status_code == 403, (label, denied.text)
        assert denied.json()["code"] == "FORBIDDEN"

    rm_list = client.get("/v1/inventory/transfers", headers=rm)
    assert rm_list.status_code == 403, rm_list.text
    mda_list = client.get("/v1/inventory/transfers", headers=mda)
    assert mda_list.status_code == 200, mda_list.text

    missing_actor = _transfer(
        client,
        _workload_headers(),
        source_id=source["id"],
        destination_id=destination["id"],
        lines=[{"material_id": material["id"], "quantity": 1}],
        key="mw19-val-noactor",
    )
    assert missing_actor.status_code == 401, missing_actor.text
    assert missing_actor.json()["code"] == "ACTOR_REQUIRED"

    workload_ok = _transfer(
        client,
        _workload_headers(INV_A_PHONE),
        source_id=source["id"],
        destination_id=destination["id"],
        lines=[{"material_id": material["id"], "quantity": 1}],
        key="mw19-val-workload",
    )
    assert workload_ok.status_code == 201, workload_ok.text


def test_cancel_before_receipt_restores_source_and_blocks_receive(
    client, headers, approved_centre, register_user
) -> None:
    users = _users(client, register_user)
    inv_a = users["inv_a"][0]
    inv_b = users["inv_b"][0]
    source = _location(client, headers, "MW19-CAN-SRC", key="mw19-can-src")
    destination = _location(
        client,
        headers,
        "MW19-CAN-DST",
        key="mw19-can-dst",
        kind="van",
        warehouse_location_id=source["id"],
    )
    material = _material(
        client, headers, "MW19-CAN-MAT", location_id=source["id"], key="mw19-can-mat"
    )
    _opening(client, headers, material["id"], source["id"], 10, key="mw19-can-open")

    dispatched = _transfer(
        client,
        inv_a,
        source_id=source["id"],
        destination_id=destination["id"],
        lines=[{"material_id": material["id"], "quantity": 4, "condition": "new"}],
        key="mw19-can-dispatch",
    )
    assert dispatched.status_code == 201, dispatched.text
    transfer_id = dispatched.json()["id"]

    blank = _cancel(
        client, inv_b, transfer_id, key="mw19-can-blank", reason="   "
    )
    assert blank.status_code == 422, blank.text
    assert blank.json()["fields"][0]["field"] == "reason"

    cancelled = _cancel(
        client,
        inv_b,
        transfer_id,
        key="mw19-can-ok",
        reason="Vehicle unavailable for loading",
    )
    assert cancelled.status_code == 200, cancelled.text
    body = cancelled.json()
    assert body["status"] == "cancelled"
    assert body["cancel_reason"] == "Vehicle unavailable for loading"
    assert body["lines"][0]["in_transit_quantity"] == 0
    assert body["lines"][0]["in_transaction_id"] is not None
    assert body["cancelled_by_name"] == "MW19 inv_b"

    src = _availability(client, headers, material["id"], source["id"])
    assert src["on_hand"] == 10
    assert src["outgoing_in_transit"] == 0
    dst = _availability(client, headers, material["id"], destination["id"])
    assert dst["on_hand"] == 0
    assert dst["incoming_in_transit"] == 0

    factory = client.app.state.session_factory
    with factory() as db:
        rows = db.scalars(
            select(InventoryTransaction).where(
                InventoryTransaction.transfer_group_id
                == uuid.UUID(transfer_id),
                InventoryTransaction.transaction_type
                == InventoryTxnType.TRANSFER_IN,
            )
        ).all()
        assert len(rows) == 1
        assert rows[0].quantity == Decimal("4")
        assert str(rows[0].location_id) == source["id"]
        assert str(rows[0].transfer_line_id) == body["lines"][0]["id"]
        audit = db.scalar(
            select(AuditLog).where(
                AuditLog.action == "transfer.cancelled",
                AuditLog.entity_id == uuid.UUID(transfer_id),
            )
        )
        assert audit is not None
        assert audit.after["cancel_reason"] == "Vehicle unavailable for loading"

    # Cancel replay returns same result; terminal transitions blocked.
    replay = _cancel(
        client,
        inv_b,
        transfer_id,
        key="mw19-can-ok",
        reason="Vehicle unavailable for loading",
    )
    assert replay.status_code == 200, replay.text
    assert replay.headers.get("Idempotent-Replay") == "true"
    receive_cancelled = _receive(client, inv_b, transfer_id, key="mw19-can-receive")
    assert receive_cancelled.status_code == 409, receive_cancelled.text
    assert receive_cancelled.json()["code"] == "TRANSFER_ALREADY_CANCELLED"
    cancel_again = _cancel(client, inv_b, transfer_id, key="mw19-can-again")
    assert cancel_again.status_code == 409, cancel_again.text
    assert cancel_again.json()["code"] == "TRANSFER_ALREADY_CANCELLED"


def test_serialised_transfer_dispatch_receive_cancel_and_serial_validation(
    client, headers, approved_centre, register_user
) -> None:
    users = _users(client, register_user)
    inv_a = users["inv_a"][0]
    inv_b = users["inv_b"][0]
    source = _location(client, headers, "MW19-SER-SRC", key="mw19-ser-src")
    destination = _location(
        client,
        headers,
        "MW19-SER-DST",
        key="mw19-ser-dst",
        kind="van",
        warehouse_location_id=source["id"],
    )
    serialised = _material(
        client,
        headers,
        "MW19-SER-MAT",
        location_id=source["id"],
        serialised=True,
        key="mw19-ser-mat",
    )
    _receipt(
        client,
        headers,
        material_id=serialised["id"],
        location_id=source["id"],
        serial="SN-MW19-1",
        key="mw19-ser-r1",
    )
    _receipt(
        client,
        headers,
        material_id=serialised["id"],
        location_id=source["id"],
        serial="SN-MW19-2",
        key="mw19-ser-r2",
    )
    assert _availability(client, headers, serialised["id"], source["id"])["on_hand"] == 2

    missing = _transfer(
        client,
        inv_a,
        source_id=source["id"],
        destination_id=destination["id"],
        lines=[
            {
                "material_id": serialised["id"],
                "quantity": 1,
                "part_serials": [],
            }
        ],
        key="mw19-ser-missing",
    )
    assert missing.status_code == 422, missing.text

    extra = _transfer(
        client,
        inv_a,
        source_id=source["id"],
        destination_id=destination["id"],
        lines=[
            {
                "material_id": serialised["id"],
                "quantity": 1,
                "part_serials": ["SN-MW19-1", "SN-MW19-2"],
            }
        ],
        key="mw19-ser-extra",
    )
    assert extra.status_code == 422, extra.text

    duplicate = _transfer(
        client,
        inv_a,
        source_id=source["id"],
        destination_id=destination["id"],
        lines=[
            {
                "material_id": serialised["id"],
                "quantity": 2,
                "part_serials": ["SN-MW19-1", "SN-MW19-1"],
            }
        ],
        key="mw19-ser-duplicate",
    )
    assert duplicate.status_code == 422, duplicate.text

    unknown = _transfer(
        client,
        inv_a,
        source_id=source["id"],
        destination_id=destination["id"],
        lines=[
            {
                "material_id": serialised["id"],
                "quantity": 1,
                "part_serials": ["SN-UNKNOWN"],
            }
        ],
        key="mw19-ser-unknown",
    )
    assert unknown.status_code == 409, unknown.text
    assert unknown.json()["code"] == "SERIAL_NOT_AT_SOURCE"

    # Transfer one serial; then the same serial cannot be transferred again
    # (it is in transit) and the other serial is still transferable.
    one = _transfer(
        client,
        inv_a,
        source_id=source["id"],
        destination_id=destination["id"],
        lines=[
            {
                "material_id": serialised["id"],
                "quantity": 2,
                "part_serials": ["SN-MW19-1", "SN-MW19-2"],
            }
        ],
        key="mw19-ser-dispatch",
    )
    assert one.status_code == 201, one.text
    first_id = one.json()["id"]
    assert one.json()["lines"][0]["part_serials"] == ["SN-MW19-1", "SN-MW19-2"]
    assert one.json()["lines"][0]["in_transit_quantity"] == 2
    assert _availability(client, headers, serialised["id"], source["id"])["on_hand"] == 0

    in_transit_dup = _transfer(
        client,
        inv_a,
        source_id=source["id"],
        destination_id=destination["id"],
        lines=[
            {
                "material_id": serialised["id"],
                "quantity": 1,
                "part_serials": ["SN-MW19-1"],
            }
        ],
        key="mw19-ser-in-transit",
    )
    assert in_transit_dup.status_code in (409, 422), in_transit_dup.text
    assert in_transit_dup.status_code == 409, in_transit_dup.text
    assert in_transit_dup.json()["code"] in {
        "SERIAL_IN_TRANSIT",
        "SERIAL_NOT_AT_SOURCE",
        "TRANSFER_SOURCE_INSUFFICIENT",
    }

    factory = client.app.state.session_factory
    with factory() as db:
        out_rows = db.scalars(
            select(InventoryTransaction).where(
                InventoryTransaction.transfer_group_id == uuid.UUID(first_id),
                InventoryTransaction.transaction_type
                == InventoryTxnType.TRANSFER_OUT,
            )
        ).all()
        assert len(out_rows) == 2
        assert {row.part_serial for row in out_rows} == {"SN-MW19-1", "SN-MW19-2"}
        assert all(row.quantity == Decimal("-1") for row in out_rows)

    received = _receive(client, inv_b, first_id, key="mw19-ser-receive")
    assert received.status_code == 200, received.text
    assert _availability(client, headers, serialised["id"], source["id"])["on_hand"] == 0
    assert (
        _availability(client, headers, serialised["id"], destination["id"])["on_hand"]
        == 2
    )
    with factory() as db:
        in_rows = db.scalars(
            select(InventoryTransaction).where(
                InventoryTransaction.transfer_group_id == uuid.UUID(first_id),
                InventoryTransaction.transaction_type
                == InventoryTxnType.TRANSFER_IN,
            )
        ).all()
        assert len(in_rows) == 2
        assert {row.part_serial for row in in_rows} == {"SN-MW19-1", "SN-MW19-2"}
        assert inventory_service.balance_drift(db) == []


def test_location_deactivation_guard_blocks_in_transit_and_stock(
    client, headers, approved_centre, register_user
) -> None:
    users = _users(client, register_user)
    inv_a = users["inv_a"][0]
    source = _location(client, headers, "MW19-GUARD-SRC", key="mw19-guard-src")
    destination = _location(
        client,
        headers,
        "MW19-GUARD-DST",
        key="mw19-guard-dst",
        kind="van",
        warehouse_location_id=source["id"],
    )
    material = _material(
        client, headers, "MW19-GUARD-MAT", location_id=source["id"], key="mw19-guard-mat"
    )
    _opening(client, headers, material["id"], source["id"], 5, key="mw19-guard-open")

    dispatched = _transfer(
        client,
        inv_a,
        source_id=source["id"],
        destination_id=destination["id"],
        lines=[{"material_id": material["id"], "quantity": 5}],
        key="mw19-guard-dispatch",
    )
    assert dispatched.status_code == 201, dispatched.text
    transfer_id = dispatched.json()["id"]

    for location in (source, destination):
        blocked = client.patch(
            f"/v1/stock-locations/{location['id']}",
            json={"active": False},
            headers={
                **headers,
                "X-Actor-Phone": ADMIN_PHONE,
                "Idempotency-Key": f"mw19-guard-off-{location['code']}",
            },
        )
        assert blocked.status_code == 409, blocked.text
        assert blocked.json()["code"] == "LOCATION_HAS_TRANSIT"

    received = _receive(client, inv_a, transfer_id, key="mw19-guard-receive")
    assert received.status_code == 200, received.text
    # Destination now holds stock; source is empty and no longer in transit.
    blocked_dst = client.patch(
        f"/v1/stock-locations/{destination['id']}",
        json={"active": False},
        headers={
            **headers,
            "X-Actor-Phone": ADMIN_PHONE,
            "Idempotency-Key": "mw19-guard-off-dst-after",
        },
    )
    assert blocked_dst.status_code == 409, blocked_dst.text
    assert blocked_dst.json()["code"] == "LOCATION_HAS_STOCK"


def test_cancel_serialised_transfer_returns_serials_to_source(
    client, headers, approved_centre, register_user
) -> None:
    users = _users(client, register_user)
    inv_a = users["inv_a"][0]
    inv_b = users["inv_b"][0]
    source = _location(client, headers, "MW19-SCAN-SRC", key="mw19-scan-src")
    destination = _location(
        client,
        headers,
        "MW19-SCAN-DST",
        key="mw19-scan-dst",
        kind="van",
        warehouse_location_id=source["id"],
    )
    serialised = _material(
        client,
        headers,
        "MW19-SCAN-MAT",
        location_id=source["id"],
        serialised=True,
        key="mw19-scan-mat",
    )
    _receipt(
        client,
        headers,
        material_id=serialised["id"],
        location_id=source["id"],
        serial="SN-MW19-C1",
        key="mw19-scan-r1",
    )
    dispatched = _transfer(
        client,
        inv_a,
        source_id=source["id"],
        destination_id=destination["id"],
        lines=[
            {
                "material_id": serialised["id"],
                "quantity": 1,
                "part_serials": ["SN-MW19-C1"],
            }
        ],
        key="mw19-scan-dispatch",
    )
    assert dispatched.status_code == 201, dispatched.text
    transfer_id = dispatched.json()["id"]
    assert _availability(client, headers, serialised["id"], source["id"])["on_hand"] == 0
    cancelled = _cancel(
        client,
        inv_b,
        transfer_id,
        key="mw19-scan-cancel",
        reason="Loaded onto the wrong van",
    )
    assert cancelled.status_code == 200, cancelled.text
    assert _availability(client, headers, serialised["id"], source["id"])["on_hand"] == 1
    assert (
        _availability(client, headers, serialised["id"], destination["id"])["on_hand"]
        == 0
    )
    with client.app.state.session_factory() as db:
        assert inventory_service.balance_drift(db) == []


def test_migration_0034_transfer_tables_and_enum(
    tmp_path, monkeypatch
) -> None:
    db_path = tmp_path / "migration-0034.db"
    url = f"sqlite:///{db_path}"
    monkeypatch.setenv("DATABASE_URL", url)
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_DIR / "migrations"))
    config.set_main_option("prepend_sys_path", str(BACKEND_DIR))
    config.set_main_option("sqlalchemy.url", url)
    command.upgrade(config, "0033")
    engine = create_engine(url)
    try:
        assert "stock_transfers" not in inspect(engine).get_table_names()
        cols_before = {
            c["name"]
            for c in inspect(engine).get_columns("inventory_transactions")
        }
        assert "transfer_group_id" not in cols_before

        command.upgrade(config, "head")
        inspector = inspect(engine)
        tables = set(inspector.get_table_names())
        assert {"stock_transfers", "stock_transfer_lines"} <= tables
        cols = {c["name"] for c in inspector.get_columns("inventory_transactions")}
        assert {"transfer_group_id", "transfer_line_id"} <= cols
        checks = " ".join(
            str(item.get("sqltext", ""))
            for item in inspector.get_check_constraints("inventory_transactions")
        )
        assert "'transfer_out'" in checks and "'transfer_in'" in checks
        line_cols = {
            c["name"] for c in inspector.get_columns("stock_transfer_lines")
        }
        assert {
            "part_serials",
            "in_transit_quantity",
            "out_transaction_id",
            "in_transaction_id",
        } <= line_cols

        command.downgrade(config, "0033")
        inspector = inspect(engine)
        assert "stock_transfers" not in inspector.get_table_names()
        assert "stock_transfer_lines" not in inspector.get_table_names()
        cols_after = {
            c["name"]
            for c in inspector.get_columns("inventory_transactions")
        }
        assert "transfer_group_id" not in cols_after
        checks_after = " ".join(
            str(item.get("sqltext", ""))
            for item in inspector.get_check_constraints("inventory_transactions")
        )
        assert "transfer_out" not in checks_after
    finally:
        engine.dispose()


def _adjust_used_increase(
    client,
    proposer,
    approver,
    *,
    material_id: str,
    location_id: str,
    quantity: float,
    key: str,
) -> dict:
    created = client.post(
        "/v1/inventory/adjustments",
        json={
            "material_id": material_id,
            "location_id": location_id,
            "direction": "increase",
            "quantity": quantity,
            "condition": "used",
            "reason": "Used stock collected and returned to store",
        },
        headers={**proposer, "Idempotency-Key": f"{key}-propose"},
    )
    assert created.status_code == 201, created.text
    decided = client.post(
        f"/v1/inventory/transactions/{created.json()['id']}/decision",
        json={"decision": "approve", "comment": "Counted by second approver."},
        headers={**approver, "Idempotency-Key": f"{key}-approve"},
    )
    assert decided.status_code == 200, decided.text
    return decided.json()


def test_condition_bucket_overdraw_is_blocked_and_buckets_stay_non_negative(
    client, headers, approved_centre, register_user
) -> None:
    """IU-040: 30 used from 50 new + 2 used must be rejected, not corrupt."""

    users = _users(client, register_user)
    inv_a = users["inv_a"][0]
    inv_b = users["inv_b"][0]
    source = _location(client, headers, "MW19-BUCKET-STORE", key="mw19-bucket-store")
    destination = _location(
        client,
        headers,
        "MW19-BUCKET-VAN",
        key="mw19-bucket-van",
        kind="van",
        warehouse_location_id=source["id"],
    )
    material = _material(
        client,
        headers,
        "MW19-BUCKET-MAT",
        location_id=source["id"],
        key="mw19-bucket-mat",
    )
    _opening(
        client,
        headers,
        material["id"],
        source["id"],
        50,
        condition="new",
        key="mw19-bucket-open",
    )
    _adjust_used_increase(
        client,
        inv_a,
        inv_b,
        material_id=material["id"],
        location_id=source["id"],
        quantity=2,
        key="mw19-bucket-used",
    )
    before = _availability(client, headers, material["id"], source["id"])
    assert before["on_hand"] == 52
    assert before["new_quantity"] == 50
    assert before["used_collected_quantity"] == 2
    assert before["available"] == 52

    blocked = _transfer(
        client,
        inv_a,
        source_id=source["id"],
        destination_id=destination["id"],
        lines=[
            {"material_id": material["id"], "quantity": 30, "condition": "used"}
        ],
        key="mw19-bucket-overdraw",
    )
    assert blocked.status_code == 409, blocked.text
    body = blocked.json()
    assert body["code"] == "TRANSFER_SOURCE_INSUFFICIENT"
    assert "used condition" in body["detail"]
    assert "2 pcs" in body["detail"]
    assert set(body["allowed_actions"]) >= {"record_opening_stock", "reduce_quantity"}

    after = _availability(client, headers, material["id"], source["id"])
    assert after["on_hand"] == 52
    assert after["new_quantity"] == 50
    assert after["used_collected_quantity"] == 2
    factory = client.app.state.session_factory
    with factory() as db:
        assert db.scalar(select(StockTransfer)) is None
        assert (
            db.scalar(
                select(InventoryTransaction).where(
                    InventoryTransaction.transaction_type
                    == InventoryTxnType.TRANSFER_OUT
                )
            )
            is None
        )
        assert inventory_service.balance_drift(db) == []

    # Within the used bucket (2 of 2) still succeeds and leaves 0 used.
    allowed = _transfer(
        client,
        inv_a,
        source_id=source["id"],
        destination_id=destination["id"],
        lines=[
            {"material_id": material["id"], "quantity": 2, "condition": "used"}
        ],
        key="mw19-bucket-used-ok",
    )
    assert allowed.status_code == 201, allowed.text
    used_after = _availability(client, headers, material["id"], source["id"])
    assert used_after["on_hand"] == 50
    assert used_after["new_quantity"] == 50
    assert used_after["used_collected_quantity"] == 0
    with factory() as db:
        assert inventory_service.balance_drift(db) == []

    # Another used line is now blocked even though total stock is 50.
    again = _transfer(
        client,
        inv_a,
        source_id=source["id"],
        destination_id=destination["id"],
        lines=[
            {"material_id": material["id"], "quantity": 1, "condition": "used"}
        ],
        key="mw19-bucket-used-empty",
    )
    assert again.status_code == 409, again.text
    assert again.json()["code"] == "TRANSFER_SOURCE_INSUFFICIENT"


def test_new_condition_bucket_overdraw_blocked_when_other_bucket_has_stock(
    client, headers, approved_centre, register_user
) -> None:
    users = _users(client, register_user)
    inv_a = users["inv_a"][0]
    inv_b = users["inv_b"][0]
    source = _location(client, headers, "MW19-NEWB-STORE", key="mw19-newb-store")
    destination = _location(
        client,
        headers,
        "MW19-NEWB-VAN",
        key="mw19-newb-van",
        kind="van",
        warehouse_location_id=source["id"],
    )
    material = _material(
        client,
        headers,
        "MW19-NEWB-MAT",
        location_id=source["id"],
        key="mw19-newb-mat",
    )
    _opening(
        client,
        headers,
        material["id"],
        source["id"],
        3,
        condition="new",
        key="mw19-newb-open",
    )
    _adjust_used_increase(
        client,
        inv_a,
        inv_b,
        material_id=material["id"],
        location_id=source["id"],
        quantity=5,
        key="mw19-newb-used",
    )
    before = _availability(client, headers, material["id"], source["id"])
    assert before["on_hand"] == 8
    assert before["new_quantity"] == 3
    assert before["used_collected_quantity"] == 5

    blocked = _transfer(
        client,
        inv_a,
        source_id=source["id"],
        destination_id=destination["id"],
        lines=[
            {"material_id": material["id"], "quantity": 4, "condition": "new"}
        ],
        key="mw19-newb-overdraw",
    )
    assert blocked.status_code == 409, blocked.text
    body = blocked.json()
    assert body["code"] == "TRANSFER_SOURCE_INSUFFICIENT"
    assert "new condition" in body["detail"]
    assert "3 pcs" in body["detail"]

    allowed = _transfer(
        client,
        inv_a,
        source_id=source["id"],
        destination_id=destination["id"],
        lines=[
            {"material_id": material["id"], "quantity": 3, "condition": "new"}
        ],
        key="mw19-newb-ok",
    )
    assert allowed.status_code == 201, allowed.text
    after = _availability(client, headers, material["id"], source["id"])
    assert after["on_hand"] == 5
    assert after["new_quantity"] == 0
    assert after["used_collected_quantity"] == 5

def test_serial_lines_expose_complete_per_serial_out_and_in_transaction_links(
    client, headers, approved_centre, register_user
) -> None:
    """IU-022: every serial keeps its own reachable out and in/return ledger row."""

    users = _users(client, register_user)
    inv_a = users["inv_a"][0]
    inv_b = users["inv_b"][0]
    source = _location(client, headers, "IU022-SRC", key="iu022-src")
    destination = _location(
        client,
        headers,
        "IU022-DST",
        key="iu022-dst",
        kind="van",
        warehouse_location_id=source["id"],
    )
    serialised = _material(
        client,
        headers,
        "IU022-SER",
        location_id=source["id"],
        serialised=True,
        key="iu022-mat",
    )
    for index in range(1, 5):
        _receipt(
            client,
            headers,
            material_id=serialised["id"],
            location_id=source["id"],
            serial=f"SN-IU022-{index}",
            key=f"iu022-r{index}",
        )

    dispatched = _transfer(
        client,
        inv_a,
        source_id=source["id"],
        destination_id=destination["id"],
        lines=[
            {
                "material_id": serialised["id"],
                "quantity": 2,
                "part_serials": ["SN-IU022-1", "SN-IU022-2"],
            }
        ],
        key="iu022-dispatch",
    )
    assert dispatched.status_code == 201, dispatched.text
    line = dispatched.json()["lines"][0]
    assert len(line["out_transactions"]) == 2
    assert {entry["part_serial"] for entry in line["out_transactions"]} == {
        "SN-IU022-1",
        "SN-IU022-2",
    }
    assert len({entry["transaction_id"] for entry in line["out_transactions"]}) == 2
    assert line["in_transactions"] == []
    out_by_serial = {
        entry["part_serial"]: entry["transaction_id"]
        for entry in line["out_transactions"]
    }
    out_detail = client.get(
        f"/v1/inventory/transactions/{out_by_serial['SN-IU022-1']}",
        headers=inv_b,
    )
    assert out_detail.status_code == 200, out_detail.text
    assert out_detail.json()["transaction_type"] == "transfer_out"
    assert out_detail.json()["part_serial"] == "SN-IU022-1"

    received = _receive(client, inv_b, dispatched.json()["id"], key="iu022-receive")
    assert received.status_code == 200, received.text
    received_line = received.json()["lines"][0]
    assert len(received_line["in_transactions"]) == 2
    assert {entry["part_serial"] for entry in received_line["in_transactions"]} == {
        "SN-IU022-1",
        "SN-IU022-2",
    }
    in_by_serial = {
        entry["part_serial"]: entry["transaction_id"]
        for entry in received_line["in_transactions"]
    }
    in_detail = client.get(
        f"/v1/inventory/transactions/{in_by_serial['SN-IU022-2']}",
        headers=inv_a,
    )
    assert in_detail.status_code == 200, in_detail.text
    assert in_detail.json()["transaction_type"] == "transfer_in"
    assert in_detail.json()["part_serial"] == "SN-IU022-2"

    cancelled_transfer = _transfer(
        client,
        inv_a,
        source_id=source["id"],
        destination_id=destination["id"],
        lines=[
            {
                "material_id": serialised["id"],
                "quantity": 2,
                "part_serials": ["SN-IU022-3", "SN-IU022-4"],
            }
        ],
        key="iu022-dispatch-cancel",
    )
    assert cancelled_transfer.status_code == 201, cancelled_transfer.text
    cancelled = _cancel(
        client,
        inv_b,
        cancelled_transfer.json()["id"],
        key="iu022-cancel",
        reason="Loaded onto the wrong van",
    )
    assert cancelled.status_code == 200, cancelled.text
    cancelled_line = cancelled.json()["lines"][0]
    assert len(cancelled_line["out_transactions"]) == 2
    assert len(cancelled_line["in_transactions"]) == 2
    assert {entry["part_serial"] for entry in cancelled_line["in_transactions"]} == {
        "SN-IU022-3",
        "SN-IU022-4",
    }
    return_by_serial = {
        entry["part_serial"]: entry["transaction_id"]
        for entry in cancelled_line["in_transactions"]
    }
    return_detail = client.get(
        f"/v1/inventory/transactions/{return_by_serial['SN-IU022-3']}",
        headers=inv_a,
    )
    assert return_detail.status_code == 200, return_detail.text
    assert return_detail.json()["transaction_type"] == "transfer_in"
    assert return_detail.json()["part_serial"] == "SN-IU022-3"


def test_list_filters_source_destination_material_validation_and_roles(
    client, headers, approved_centre, register_user
) -> None:
    """IU-019/IU-020: list API applies source/destination/material filters,
    validates invalid status/UUID values and enforces the inventory role gate.
    """

    users = _users(client, register_user)
    inv_a = users["inv_a"][0]
    inv_b = users["inv_b"][0]
    rm_headers = users["rm"][0]
    source_a = _location(client, headers, "MW19-FILTER-SA", key="mw19-filter-sa")
    source_b = _location(client, headers, "MW19-FILTER-SB", key="mw19-filter-sb")
    dest_1 = _location(client, headers, "MW19-FILTER-D1", key="mw19-filter-d1")
    dest_2 = _location(client, headers, "MW19-FILTER-D2", key="mw19-filter-d2")
    material_a = _material(
        client, headers, "MW19-FILTER-MA", location_id=source_a["id"], key="mw19-filter-ma"
    )
    material_b = _material(
        client, headers, "MW19-FILTER-MB", location_id=source_b["id"], key="mw19-filter-mb"
    )
    _opening(
        client, headers, material_a["id"], source_a["id"], 10, key="mw19-filter-open-a"
    )
    _opening(
        client, headers, material_b["id"], source_b["id"], 10, key="mw19-filter-open-b"
    )

    t_a = _transfer(
        client,
        inv_a,
        source_id=source_a["id"],
        destination_id=dest_1["id"],
        lines=[{"material_id": material_a["id"], "quantity": 1}],
        key="mw19-filter-t-a",
    )
    assert t_a.status_code == 201, t_a.text
    t_b = _transfer(
        client,
        inv_a,
        source_id=source_b["id"],
        destination_id=dest_1["id"],
        lines=[{"material_id": material_b["id"], "quantity": 1}],
        key="mw19-filter-t-b",
    )
    assert t_b.status_code == 201, t_b.text
    t_c = _transfer(
        client,
        inv_a,
        source_id=source_a["id"],
        destination_id=dest_2["id"],
        lines=[{"material_id": material_a["id"], "quantity": 1}],
        key="mw19-filter-t-c",
    )
    assert t_c.status_code == 201, t_c.text
    id_a, id_b, id_c = t_a.json()["id"], t_b.json()["id"], t_c.json()["id"]

    def ids(params: dict[str, str]) -> set[str]:
        response = client.get(
            "/v1/inventory/transfers", params=params, headers=inv_b
        )
        assert response.status_code == 200, response.text
        return {item["id"] for item in response.json()["items"]}

    assert ids({"source_location_id": source_a["id"]}) == {id_a, id_c}
    assert ids({"source_location_id": source_b["id"]}) == {id_b}
    assert ids({"destination_location_id": dest_1["id"]}) == {id_a, id_b}
    assert ids({"destination_location_id": dest_2["id"]}) == {id_c}
    assert ids({"material_id": material_a["id"]}) == {id_a, id_c}
    assert ids({"material_id": material_b["id"]}) == {id_b}
    assert ids(
        {
            "source_location_id": source_a["id"],
            "destination_location_id": dest_1["id"],
            "material_id": material_a["id"],
            "status": "dispatched",
        }
    ) == {id_a}
    assert ids(
        {
            "source_location_id": source_b["id"],
            "destination_location_id": dest_1["id"],
            "material_id": material_a["id"],
        }
    ) == set()
    assert ids({"status": "received", "source_location_id": source_a["id"]}) == set()

    # Cursor filters stay active on the next page.
    first_page = client.get(
        "/v1/inventory/transfers",
        params={"source_location_id": source_a["id"], "limit": 1},
        headers=inv_b,
    )
    assert first_page.status_code == 200, first_page.text
    first_body = first_page.json()
    assert len(first_body["items"]) == 1
    assert first_body["next_cursor"] is not None
    second_page = client.get(
        "/v1/inventory/transfers",
        params={
            "source_location_id": source_a["id"],
            "limit": 1,
            "cursor": first_body["next_cursor"],
        },
        headers=inv_b,
    )
    assert second_page.status_code == 200, second_page.text
    second_body = second_page.json()
    assert len(second_body["items"]) == 1
    assert second_body["items"][0]["id"] != first_body["items"][0]["id"]
    assert {first_body["items"][0]["id"], second_body["items"][0]["id"]} == {
        id_a,
        id_c,
    }

    invalid_status = client.get(
        "/v1/inventory/transfers",
        params={"status": "bogus"},
        headers=inv_b,
    )
    assert invalid_status.status_code == 422, invalid_status.text
    invalid_body = invalid_status.json()
    assert invalid_body["code"] == "VALIDATION_FAILED"
    assert invalid_body["fields"][0]["field"] == "status"

    invalid_uuid = client.get(
        "/v1/inventory/transfers",
        params={"source_location_id": "not-a-uuid"},
        headers=inv_b,
    )
    assert invalid_uuid.status_code == 422, invalid_uuid.text

    invalid_cursor = client.get(
        "/v1/inventory/transfers",
        params={"cursor": "not-a-valid-cursor"},
        headers=inv_b,
    )
    assert invalid_cursor.status_code == 422, invalid_cursor.text
    assert invalid_cursor.json()["code"] == "VALIDATION_FAILED"

    forbidden = client.get("/v1/inventory/transfers", headers=rm_headers)
    assert forbidden.status_code == 403, forbidden.text
    assert forbidden.json()["code"] == "FORBIDDEN"


def test_cancelled_list_orders_by_cancelled_at_with_stable_cursor(
    client, headers, approved_centre, register_user
) -> None:
    """IU-087: status=cancelled orders by cancellation time, not creation time,
    while unfiltered/default ordering remains created_at desc; cursor paging
    follows the active sort key without duplicates.
    """

    from datetime import datetime, timezone

    users = _users(client, register_user)
    inv_a = users["inv_a"][0]
    inv_b = users["inv_b"][0]
    source = _location(client, headers, "MW19-ORD-SRC", key="mw19-ord-src")
    destination = _location(
        client,
        headers,
        "MW19-ORD-DST",
        key="mw19-ord-dst",
        kind="van",
        warehouse_location_id=source["id"],
    )
    material = _material(
        client, headers, "MW19-ORD-MAT", location_id=source["id"], key="mw19-ord-mat"
    )
    _opening(client, headers, material["id"], source["id"], 10, key="mw19-ord-open")

    older_created = _transfer(
        client,
        inv_a,
        source_id=source["id"],
        destination_id=destination["id"],
        lines=[{"material_id": material["id"], "quantity": 1}],
        key="mw19-ord-t-old",
    )
    assert older_created.status_code == 201, older_created.text
    newer_created = _transfer(
        client,
        inv_a,
        source_id=source["id"],
        destination_id=destination["id"],
        lines=[{"material_id": material["id"], "quantity": 1}],
        key="mw19-ord-t-new",
    )
    assert newer_created.status_code == 201, newer_created.text
    old_id = older_created.json()["id"]
    new_id = newer_created.json()["id"]

    factory = client.app.state.session_factory
    with factory() as db:
        old_row = db.get(StockTransfer, uuid.UUID(old_id))
        new_row = db.get(StockTransfer, uuid.UUID(new_id))
        assert old_row is not None and new_row is not None
        old_row.created_at = datetime(2026, 1, 1, 9, 0, tzinfo=timezone.utc)
        new_row.created_at = datetime(2026, 2, 1, 9, 0, tzinfo=timezone.utc)
        db.commit()

    # Cancel the newer-created transfer first, then the older-created one, so
    # the older transfer has the most recent cancellation timestamp.
    early_cancel = _cancel(
        client, inv_b, new_id, key="mw19-ord-cancel-new", reason="No longer needed"
    )
    assert early_cancel.status_code == 200, early_cancel.text
    late_cancel = _cancel(
        client, inv_b, old_id, key="mw19-ord-cancel-old", reason="Wrong van assigned"
    )
    assert late_cancel.status_code == 200, late_cancel.text
    with factory() as db:
        old_row = db.get(StockTransfer, uuid.UUID(old_id))
        new_row = db.get(StockTransfer, uuid.UUID(new_id))
        assert old_row is not None and new_row is not None
        old_row.cancelled_at = datetime(2026, 3, 2, 9, 0, tzinfo=timezone.utc)
        new_row.cancelled_at = datetime(2026, 3, 1, 9, 0, tzinfo=timezone.utc)
        db.commit()

    default_list = client.get("/v1/inventory/transfers", headers=inv_b)
    assert default_list.status_code == 200, default_list.text
    assert [item["id"] for item in default_list.json()["items"]] == [new_id, old_id]

    first_page = client.get(
        "/v1/inventory/transfers",
        params={"status": "cancelled", "limit": 1},
        headers=inv_b,
    )
    assert first_page.status_code == 200, first_page.text
    first_body = first_page.json()
    assert [item["id"] for item in first_body["items"]] == [old_id]
    assert first_body["items"][0]["cancelled_at"].startswith("2026-03-02")
    assert first_body["next_cursor"] is not None

    second_page = client.get(
        "/v1/inventory/transfers",
        params={
            "status": "cancelled",
            "limit": 1,
            "cursor": first_body["next_cursor"],
        },
        headers=inv_b,
    )
    assert second_page.status_code == 200, second_page.text
    second_body = second_page.json()
    assert [item["id"] for item in second_body["items"]] == [new_id]
    assert second_body["next_cursor"] is None
