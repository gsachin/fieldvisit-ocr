"""MW-01.3: read-model + navigation completion.

Covers the read-side contract used by the Inventory overview/navigation:

* ``GET /v1/inventory/pending-summary`` returns an SQL-counted pending total and
  oldest age for ``INVENTORY_ROLES`` (actor-aware, no service bypass), not
  capped by a list page limit;
* zero-stock rows are visible before the first movement and the first
  opening/adjustment replaces the read-side zero row without duplicates;
* availability and balances agree on the single material/location row after
  opening stock, an adjustment proposal and approval.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import select

from app.db.models import InventoryBalance, InventoryTransaction, Material
from app.db.models.enums import InventoryTxnStatus, InventoryTxnType
from tests.conftest import ADMIN_PHONE, FIELD_PHONE
from tests.test_mw13_security import (
    _install_workload,
    _login_existing,
    _register_and_login,
    _service_headers,
    _workload_headers,
)

INVENTORY_PHONE = "+919700000410"
APPROVER_PHONE = "+919700000411"
SYSTEM_PHONE = "+919700000412"
MASTER_ONLY_PHONE = "+919700000413"
MANAGER_PHONE = "+919700000414"


def _location(client, code: str, *, key: str):
    response = client.post(
        "/v1/stock-locations",
        json={"code": code, "name": code, "kind": "stores"},
        headers={**_service_headers(ADMIN_PHONE), "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _material(
    client,
    code: str,
    *,
    key: str,
    location_id: str | None = None,
    minimum_level: float | None = None,
):
    body: dict[str, object] = {"code": code, "name": code, "unit": "pcs"}
    if location_id is not None:
        body["default_location_id"] = location_id
    if minimum_level is not None:
        body["minimum_level"] = minimum_level
    response = client.post(
        "/v1/materials",
        json=body,
        headers={**_service_headers(ADMIN_PHONE), "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _users(client, register_user):
    inventory_jwt, inventory_id = _register_and_login(
        client,
        register_user,
        INVENTORY_PHONE,
        name="MW013 Inventory",
        roles=("inventory_user",),
        key="mw013-inventory",
    )
    approver_jwt, approver_id = _register_and_login(
        client,
        register_user,
        APPROVER_PHONE,
        name="MW013 Approver",
        roles=("master_data_admin",),
        key="mw013-approver",
    )
    system_jwt, system_id = _register_and_login(
        client,
        register_user,
        SYSTEM_PHONE,
        name="MW013 System",
        roles=("system_admin",),
        key="mw013-system",
    )
    master_only_jwt, _ = _register_and_login(
        client,
        register_user,
        MASTER_ONLY_PHONE,
        name="MW013 Master Only",
        roles=("master_data_admin",),
        key="mw013-master-only",
    )
    manager_jwt, _ = _register_and_login(
        client,
        register_user,
        MANAGER_PHONE,
        name="MW013 Manager",
        roles=("reporting_manager",),
        key="mw013-manager",
    )
    field_jwt = _login_existing(client, FIELD_PHONE)
    return {
        "inventory": (inventory_jwt, inventory_id),
        "approver": (approver_jwt, approver_id),
        "system": (system_jwt, system_id),
        "master_only": (master_only_jwt, None),
        "manager": (manager_jwt, None),
        "field": (field_jwt, None),
    }


def _opening(client, headers, material_id: str, location_id: str, *, key: str, quantity: float = 10):
    response = client.post(
        "/v1/inventory/opening-stock",
        json={
            "material_id": material_id,
            "location_id": location_id,
            "quantity": quantity,
            "condition": "new",
            "reason": "Opening stock at go-live",
        },
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _adjust(client, headers, material_id: str, location_id: str, *, key: str):
    response = client.post(
        "/v1/inventory/adjustments",
        json={
            "material_id": material_id,
            "location_id": location_id,
            "direction": "decrease",
            "quantity": 2,
            "reason": "Physical count correction confirmed by store",
        },
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _availability(client, headers, material_id: str, location_id: str):
    response = client.get(
        "/v1/inventory/availability",
        params={"material_id": material_id, "location_id": location_id},
        headers=headers,
    )
    assert response.status_code == 200, response.text
    return response.json()["items"]


def _balances(client, headers, material_id: str):
    response = client.get(
        "/v1/inventory/balances",
        params={"material_id": material_id},
        headers=headers,
    )
    assert response.status_code == 200, response.text
    return response.json()["items"]


def _balance_row_count(client, material_id: str) -> int:
    with client.app.state.session_factory() as db:
        rows = db.scalars(
            select(InventoryBalance).where(
                InventoryBalance.material_id == uuid.UUID(material_id)
            )
        ).all()
        return len(rows)


def test_pending_summary_counts_proposals_with_oldest_age_and_role_gate(
    client, approved_centre, register_user
) -> None:
    _install_workload(client)
    users = _users(client, register_user)
    inventory_jwt, _ = users["inventory"]
    approver_jwt, _ = users["approver"]
    system_jwt, _ = users["system"]
    master_only_jwt, _ = users["master_only"]
    manager_jwt, _ = users["manager"]
    field_jwt, _ = users["field"]
    location = _location(client, "MW013-PS-LOC", key="mw013-ps-loc")
    material = _material(
        client,
        "MW013-PS-MAT",
        key="mw013-ps-mat",
        location_id=location["id"],
    )

    empty = client.get("/v1/inventory/pending-summary", headers=inventory_jwt)
    assert empty.status_code == 200, empty.text
    assert empty.json() == {
        "pending_count": 0,
        "oldest_age_minutes": None,
        "override_pending_count": 0,
        "no_approver_pending_count": 0,
    }

    _opening(client, inventory_jwt, material["id"], location["id"], key="mw013-ps-open")
    first = _adjust(
        client, inventory_jwt, material["id"], location["id"], key="mw013-ps-adj-1"
    )
    _adjust(client, inventory_jwt, material["id"], location["id"], key="mw013-ps-adj-2")
    _adjust(client, approver_jwt, material["id"], location["id"], key="mw013-ps-adj-3")

    # Age the first proposal by 90 minutes to verify the oldest-age figure.
    aged_at = datetime.now(timezone.utc) - timedelta(minutes=90)
    with client.app.state.session_factory() as db:
        row = db.get(InventoryTransaction, uuid.UUID(first["id"]))
        assert row is not None
        row.created_at = aged_at
        db.commit()

    summary = client.get("/v1/inventory/pending-summary", headers=inventory_jwt)
    assert summary.status_code == 200, summary.text
    body = summary.json()
    assert body["pending_count"] == 3
    assert body["oldest_age_minutes"] is not None
    assert 89 <= body["oldest_age_minutes"] <= 91

    for headers in (approver_jwt, system_jwt, master_only_jwt):
        allowed = client.get("/v1/inventory/pending-summary", headers=headers)
        assert allowed.status_code == 200, allowed.text
        assert allowed.json()["pending_count"] == 3

    for headers in (manager_jwt, field_jwt):
        denied = client.get("/v1/inventory/pending-summary", headers=headers)
        assert denied.status_code == 403, denied.text
        assert denied.json()["code"] == "FORBIDDEN"

    missing_actor = client.get(
        "/v1/inventory/pending-summary", headers=_workload_headers()
    )
    assert missing_actor.status_code == 401, missing_actor.text
    assert missing_actor.json()["code"] == "ACTOR_REQUIRED"

    workload_ok = client.get(
        "/v1/inventory/pending-summary",
        headers=_workload_headers(INVENTORY_PHONE),
    )
    assert workload_ok.status_code == 200, workload_ok.text
    assert workload_ok.json()["pending_count"] == 3

    # Deciding one proposal drops the count; approved/rejected rows are never
    # included in the summary.
    decided = client.post(
        f"/v1/inventory/transactions/{first['id']}/decision",
        json={"decision": "approve", "reviewer_phone": APPROVER_PHONE},
        headers={**approver_jwt, "Idempotency-Key": "mw013-ps-approve"},
    )
    assert decided.status_code == 200, decided.text
    after = client.get("/v1/inventory/pending-summary", headers=inventory_jwt)
    assert after.status_code == 200, after.text
    assert after.json()["pending_count"] == 2


def test_pending_summary_returns_true_count_above_100(
    client, approved_centre, register_user
) -> None:
    inventory_jwt, inventory_id = _register_and_login(
        client,
        register_user,
        INVENTORY_PHONE,
        name="MW013 Bulk Inventory",
        roles=("inventory_user",),
        key="mw013-bulk-inventory",
    )
    location = _location(client, "MW013-BULK-LOC", key="mw013-bulk-loc")
    material = _material(
        client,
        "MW013-BULK-MAT",
        key="mw013-bulk-mat",
        location_id=location["id"],
    )
    material_uuid = uuid.UUID(material["id"])
    location_uuid = uuid.UUID(location["id"])
    user_uuid = uuid.UUID(inventory_id)

    with client.app.state.session_factory() as db:
        # 105 pending rows, plus one approved row that must not be counted.
        for index in range(105):
            db.add(
                InventoryTransaction(
                    material_id=material_uuid,
                    ticket_id=None,
                    centre_id=None,
                    transaction_type=InventoryTxnType.ADJUSTMENT,
                    condition="new",
                    quantity=Decimal("1"),
                    unit="pcs",
                    reason=f"Bulk pending proposal {index:03d}",
                    status=InventoryTxnStatus.PROPOSED,
                    submitted_by=user_uuid,
                    location_id=location_uuid,
                )
            )
        db.add(
            InventoryTransaction(
                material_id=material_uuid,
                ticket_id=None,
                centre_id=None,
                transaction_type=InventoryTxnType.ADJUSTMENT,
                condition="new",
                quantity=Decimal("1"),
                unit="pcs",
                reason="Approved historical adjustment",
                status=InventoryTxnStatus.APPROVED,
                submitted_by=user_uuid,
                approved_by=user_uuid,
                approved_at=datetime.now(timezone.utc),
                location_id=location_uuid,
            )
        )
        db.commit()

    summary = client.get("/v1/inventory/pending-summary", headers=inventory_jwt)
    assert summary.status_code == 200, summary.text
    body = summary.json()
    assert body["pending_count"] == 105
    assert body["oldest_age_minutes"] is not None

    # The first page is bounded at 50 while the summary reports the true total.
    page1 = client.get(
        "/v1/inventory/transactions",
        params={"status": "proposed", "limit": 50},
        headers=inventory_jwt,
    )
    assert page1.status_code == 200, page1.text
    assert len(page1.json()["items"]) == 50
    assert page1.json()["next_cursor"]

    seen = {item["id"] for item in page1.json()["items"]}
    cursor = page1.json()["next_cursor"]
    while cursor:
        page = client.get(
            "/v1/inventory/transactions",
            params={"status": "proposed", "limit": 50, "cursor": cursor},
            headers=inventory_jwt,
        )
        assert page.status_code == 200, page.text
        seen.update(item["id"] for item in page.json()["items"])
        cursor = page.json()["next_cursor"]
    assert len(seen) == 105


def test_zero_stock_replaced_by_opening_and_adjustment_without_duplicates(
    client, approved_centre, register_user
) -> None:
    users = _users(client, register_user)
    inventory_jwt, _ = users["inventory"]
    approver_jwt, _ = users["approver"]
    location = _location(client, "MW013-RM-LOC", key="mw013-rm-loc")
    material = _material(
        client,
        "MW013-RM-MAT",
        key="mw013-rm-mat",
        location_id=location["id"],
        minimum_level=5,
    )

    # Before any movement: one read-side zero row at the active default
    # location and no persisted balance row.
    before_avail = _availability(client, inventory_jwt, material["id"], location["id"])
    before_bal = _balances(client, inventory_jwt, material["id"])
    assert len(before_avail) == 1
    assert before_avail[0]["on_hand"] == 0
    assert before_avail[0]["stock_status"] == "out_of_stock"
    assert len(before_bal) == 1
    assert before_bal[0]["stock_location"] == "MW013-RM-LOC"
    assert before_bal[0]["on_hand"] == 0
    assert _balance_row_count(client, material["id"]) == 0

    # Opening stock replaces the zero row (still exactly one row).
    _opening(
        client,
        inventory_jwt,
        material["id"],
        location["id"],
        key="mw013-rm-open",
        quantity=10,
    )
    after_open_avail = _availability(
        client, inventory_jwt, material["id"], location["id"]
    )
    after_open_bal = _balances(client, inventory_jwt, material["id"])
    assert len(after_open_avail) == 1
    assert after_open_avail[0]["on_hand"] == 10
    assert after_open_avail[0]["stock_status"] == "in_stock"
    assert len(after_open_bal) == 1
    assert after_open_bal[0]["stock_location"] == "MW013-RM-LOC"
    assert after_open_bal[0]["on_hand"] == 10
    assert _balance_row_count(client, material["id"]) == 1

    # A proposed adjustment keeps one row and shows pending figures.
    adjustment = _adjust(
        client, inventory_jwt, material["id"], location["id"], key="mw013-rm-adj"
    )
    proposed_avail = _availability(
        client, inventory_jwt, material["id"], location["id"]
    )
    proposed_bal = _balances(client, inventory_jwt, material["id"])
    assert len(proposed_avail) == 1
    assert proposed_avail[0]["on_hand"] == 10
    assert proposed_avail[0]["proposed"] == 2
    assert proposed_avail[0]["available"] == 8
    assert len(proposed_bal) == 1
    assert proposed_bal[0]["on_hand"] == 10
    assert proposed_bal[0]["proposed"] == -2
    assert _balance_row_count(client, material["id"]) == 1

    # Approval updates the same single row (no duplicate rows created).
    decided = client.post(
        f"/v1/inventory/transactions/{adjustment['id']}/decision",
        json={"decision": "approve", "reviewer_phone": APPROVER_PHONE},
        headers={**approver_jwt, "Idempotency-Key": "mw013-rm-approve"},
    )
    assert decided.status_code == 200, decided.text
    approved_avail = _availability(
        client, inventory_jwt, material["id"], location["id"]
    )
    approved_bal = _balances(client, inventory_jwt, material["id"])
    assert len(approved_avail) == 1
    assert approved_avail[0]["on_hand"] == 8
    assert approved_avail[0]["proposed"] == 0
    assert approved_avail[0]["available"] == 8
    assert approved_avail[0]["stock_status"] == "in_stock"
    assert len(approved_bal) == 1
    assert approved_bal[0]["stock_location"] == "MW013-RM-LOC"
    assert approved_bal[0]["on_hand"] == 8
    assert _balance_row_count(client, material["id"]) == 1
    with client.app.state.session_factory() as db:
        assert db.get(Material, uuid.UUID(material["id"])) is not None
