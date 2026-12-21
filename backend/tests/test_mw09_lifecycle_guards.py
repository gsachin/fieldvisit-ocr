"""MW-09: lifecycle guardrails for material edits and deactivation.

Covers DEC-05:

* ``unit`` immutable once any non-rejected ledger or balance row exists
  (``MATERIAL_UNIT_LOCKED``), no admin override;
* ``serialised`` locked while stock/ledger/holds/pending exist
  (``MATERIAL_SERIALISED_LOCKED``);
* deactivation/reactivation blocked with on-hand stock, active holds or
  pending movements (``MATERIAL_HAS_STOCK`` / ``MATERIAL_HAS_HOLDS`` /
  ``MATERIAL_HAS_PENDING_TXNS``) with blocking item details;
* legacy free-text default locations rejected (``LOCATION_ID_REQUIRED``) with
  no stock-location auto-create;
* inactive material approvals blocked (``MATERIAL_INACTIVE``) while reject
  remains allowed;
* failed PATCH attempts leave the material unchanged.
"""

from __future__ import annotations

import uuid
from sqlalchemy import select

from app.db.models import Material, StockLocation
from tests.conftest import ADMIN_PHONE
from tests.test_mw13_security import (
    _register_and_login,
    _service_headers,
)

INVENTORY_PHONE = "+919700000420"
APPROVER_PHONE = "+919700000421"
SYSTEM_PHONE = "+919700000422"


def _headers():
    return _service_headers(ADMIN_PHONE)


def _location(client, code: str, *, key: str):
    response = client.post(
        "/v1/stock-locations",
        json={"code": code, "name": code, "kind": "stores"},
        headers={**_headers(), "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _material(
    client,
    code: str,
    *,
    key: str,
    location_id: str | None = None,
    serialised: bool = False,
):
    body: dict[str, object] = {"code": code, "name": code, "unit": "pcs"}
    if location_id is not None:
        body["default_location_id"] = location_id
    if serialised:
        body["serialised"] = True
    response = client.post(
        "/v1/materials",
        json=body,
        headers={**_headers(), "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _users(client, register_user):
    inventory_jwt, inventory_id = _register_and_login(
        client,
        register_user,
        INVENTORY_PHONE,
        name="MW09 Inventory",
        roles=("inventory_user",),
        key="mw09-inventory",
    )
    approver_jwt, approver_id = _register_and_login(
        client,
        register_user,
        APPROVER_PHONE,
        name="MW09 Approver",
        roles=("master_data_admin",),
        key="mw09-approver",
    )
    system_jwt, system_id = _register_and_login(
        client,
        register_user,
        SYSTEM_PHONE,
        name="MW09 System",
        roles=("system_admin",),
        key="mw09-system",
    )
    return {
        "inventory": (inventory_jwt, inventory_id),
        "approver": (approver_jwt, approver_id),
        "system": (system_jwt, system_id),
    }


def _opening(client, headers, material_id: str, location_id: str, *, key: str, quantity: float = 5):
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


def _adjust(
    client,
    headers,
    material_id: str,
    location_id: str,
    *,
    key: str,
    direction: str = "decrease",
    quantity: float = 1,
    reason: str = "Physical count correction confirmed by store",
):
    response = client.post(
        "/v1/inventory/adjustments",
        json={
            "material_id": material_id,
            "location_id": location_id,
            "direction": direction,
            "quantity": quantity,
            "reason": reason,
        },
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _decide(
    client,
    headers,
    transaction_id: str,
    *,
    key: str,
    decision: str = "approve",
    comment: str | None = None,
):
    body: dict[str, object] = {"decision": decision}
    if comment is not None:
        body["comment"] = comment
    response = client.post(
        f"/v1/inventory/transactions/{transaction_id}/decision",
        json=body,
        headers={**headers, "Idempotency-Key": key},
    )
    return response


def _patch_material(client, material_id: str, body: dict, *, key: str):
    return client.patch(
        f"/v1/materials/{material_id}",
        json=body,
        headers={**_headers(), "Idempotency-Key": key},
    )


def test_unit_and_serialised_locks(client, approved_centre, register_user) -> None:
    users = _users(client, register_user)
    inventory_jwt, _ = users["inventory"]
    system_jwt, _ = users["system"]
    location = _location(client, "MW09-LOCK-LOC", key="mw09-lock-loc")

    # No history: unit and serialised can be changed freely.
    free = _material(
        client, "MW09-FREE", key="mw09-free", location_id=location["id"]
    )
    unit_change = _patch_material(client, free["id"], {"unit": "box"}, key="mw09-unit-free")
    assert unit_change.status_code == 200, unit_change.text
    assert unit_change.json()["unit"] == "box"
    serial_change = _patch_material(
        client, free["id"], {"serialised": True}, key="mw09-serial-free"
    )
    assert serial_change.status_code == 200, serial_change.text
    assert serial_change.json()["serialised"] is True

    # A proposed transaction locks unit (non-rejected ledger row).
    proposed_material = _material(
        client,
        "MW09-UNIT-PROPOSED",
        key="mw09-unit-prop",
        location_id=location["id"],
    )
    _adjust(
        client,
        inventory_jwt,
        proposed_material["id"],
        location["id"],
        key="mw09-unit-prop-adj",
        direction="increase",
        quantity=1,
    )
    blocked_unit = _patch_material(
        client,
        proposed_material["id"],
        {"unit": "box", "name": "Should not change"},
        key="mw09-unit-prop-patch",
    )
    assert blocked_unit.status_code == 409, blocked_unit.text
    assert blocked_unit.json()["code"] == "MATERIAL_UNIT_LOCKED"
    rejected_name = _patch_material(
        client,
        proposed_material["id"],
        {"name": "Renamed without unit"},
        key="mw09-unit-prop-name",
    )
    assert rejected_name.status_code == 200, rejected_name.text
    assert rejected_name.json()["unit"] == "pcs"
    assert rejected_name.json()["name"] == "Renamed without unit"

    # No admin/service override for unit: system_admin JWT is also blocked.
    blocked_admin = client.patch(
        f"/v1/materials/{proposed_material['id']}",
        json={"unit": "box"},
        headers={**system_jwt, "Idempotency-Key": "mw09-unit-admin"},
    )
    assert blocked_admin.status_code == 409, blocked_admin.text
    assert blocked_admin.json()["code"] == "MATERIAL_UNIT_LOCKED"

    # Proposed adjustment also locks serial tracking before any stock exists.
    blocked_serial_pending = _patch_material(
        client,
        proposed_material["id"],
        {"serialised": True},
        key="mw09-serial-pending",
    )
    assert blocked_serial_pending.status_code == 409, blocked_serial_pending.text
    assert blocked_serial_pending.json()["code"] == "MATERIAL_SERIALISED_LOCKED"

    # Approved stock locks both unit and serialised.
    stocked = _material(
        client, "MW09-STOCKED", key="mw09-stocked", location_id=location["id"]
    )
    _opening(client, inventory_jwt, stocked["id"], location["id"], key="mw09-stocked-open")
    for label, body, code in (
        ("unit", {"unit": "box"}, "MATERIAL_UNIT_LOCKED"),
        ("serialised", {"serialised": True}, "MATERIAL_SERIALISED_LOCKED"),
    ):
        blocked = _patch_material(
            client, stocked["id"], body, key=f"mw09-stocked-{label}"
        )
        assert blocked.status_code == 409, (label, blocked.text)
        assert blocked.json()["code"] == code

    listed = client.get(
        "/v1/materials",
        params={"q": "MW09-STOCKED", "include_inactive": "true"},
        headers=_headers(),
    )
    assert listed.status_code == 200, listed.text
    row = listed.json()["items"][0]
    assert row["unit"] == "pcs"
    assert row["serialised"] is False


def test_deactivation_blocked_by_stock_holds_and_pending(
    client, approved_centre, register_user
) -> None:
    users = _users(client, register_user)
    inventory_jwt, _ = users["inventory"]
    approver_jwt, _ = users["approver"]
    location = _location(client, "MW09-DEACT-LOC", key="mw09-deact-loc")

    # 1) On-hand stock blocks; failed PATCH leaves other fields unchanged.
    stocked = _material(
        client, "MW09-DEACT-STOCK", key="mw09-deact-stock", location_id=location["id"]
    )
    _opening(
        client,
        inventory_jwt,
        stocked["id"],
        location["id"],
        key="mw09-deact-open",
        quantity=5,
    )
    blocked_stock = _patch_material(
        client,
        stocked["id"],
        {"active": False, "name": "Do not persist"},
        key="mw09-deact-stock-patch",
    )
    assert blocked_stock.status_code == 409, blocked_stock.text
    body = blocked_stock.json()
    assert body["code"] == "MATERIAL_HAS_STOCK"
    assert any("MW09-DEACT-LOC" in field["message"] for field in body["fields"])
    assert any("5" in field["message"] for field in body["fields"])
    fetched = client.get(
        "/v1/materials",
        params={"q": "MW09-DEACT-STOCK", "include_inactive": "true"},
        headers=_headers(),
    ).json()["items"][0]
    assert fetched["active"] is True
    assert fetched["name"] == "MW09-DEACT-STOCK"

    # Resolve stock to zero (propose + second-person approve), deactivate and
    # reactivate succeed once empty.
    decrease = _adjust(
        client,
        inventory_jwt,
        stocked["id"],
        location["id"],
        key="mw09-deact-down",
        quantity=5,
    )
    approved = _decide(
        client, approver_jwt, decrease["id"], key="mw09-deact-down-approve"
    )
    assert approved.status_code == 200, approved.text
    deactivated = _patch_material(
        client, stocked["id"], {"active": False}, key="mw09-deact-ok"
    )
    assert deactivated.status_code == 200, deactivated.text
    assert deactivated.json()["active"] is False
    reactivated = _patch_material(
        client, stocked["id"], {"active": True}, key="mw09-reactivate-ok"
    )
    assert reactivated.status_code == 200, reactivated.text
    assert reactivated.json()["active"] is True

    # 2) Active hold blocks when on-hand is zero.
    held = _material(
        client, "MW09-DEACT-HOLD", key="mw09-deact-hold", location_id=location["id"]
    )
    _opening(
        client,
        inventory_jwt,
        held["id"],
        location["id"],
        key="mw09-hold-open",
        quantity=2,
    )
    hold = client.post(
        "/v1/inventory/holds",
        json={
            "material_id": held["id"],
            "location_id": location["id"],
            "quantity": 2,
            "source_type": "manual",
        },
        headers={**_headers(), "Idempotency-Key": "mw09-hold-create"},
    )
    assert hold.status_code == 201, hold.text
    zero_down = _adjust(
        client,
        inventory_jwt,
        held["id"],
        location["id"],
        key="mw09-hold-down",
        quantity=2,
    )
    zero_approved = _decide(
        client, approver_jwt, zero_down["id"], key="mw09-hold-down-approve"
    )
    assert zero_approved.status_code == 200, zero_approved.text
    blocked_hold = _patch_material(
        client, held["id"], {"active": False}, key="mw09-deact-hold-patch"
    )
    assert blocked_hold.status_code == 409, blocked_hold.text
    assert blocked_hold.json()["code"] == "MATERIAL_HAS_HOLDS"
    assert any(hold.json()["id"] in field["message"] for field in blocked_hold.json()["fields"])

    released = client.post(
        f"/v1/inventory/holds/{hold.json()['id']}/release",
        json={"reason": "No longer needed for the visit."},
        headers={**_headers(), "Idempotency-Key": "mw09-hold-release"},
    )
    assert released.status_code == 200, released.text
    deactivated_hold = _patch_material(
        client, held["id"], {"active": False}, key="mw09-deact-hold-ok"
    )
    assert deactivated_hold.status_code == 200, deactivated_hold.text

    # 3) Pending movements block.
    pending = _material(
        client, "MW09-DEACT-PEND", key="mw09-deact-pend", location_id=location["id"]
    )
    proposal = _adjust(
        client,
        inventory_jwt,
        pending["id"],
        location["id"],
        key="mw09-pend-adj",
        direction="increase",
        quantity=1,
    )
    blocked_pending = _patch_material(
        client, pending["id"], {"active": False}, key="mw09-deact-pend-patch"
    )
    assert blocked_pending.status_code == 409, blocked_pending.text
    assert blocked_pending.json()["code"] == "MATERIAL_HAS_PENDING_TXNS"
    assert any(
        proposal["id"] in field["message"]
        for field in blocked_pending.json()["fields"]
    )
    rejected = _decide(
        client,
        approver_jwt,
        proposal["id"],
        key="mw09-pend-reject",
        decision="reject",
        comment="Entry error; reject before deactivating.",
    )
    assert rejected.status_code == 200, rejected.text
    deactivated_pending = _patch_material(
        client, pending["id"], {"active": False}, key="mw09-deact-pend-ok"
    )
    assert deactivated_pending.status_code == 200, deactivated_pending.text


def test_inactive_material_approval_blocked_reject_and_reactivate_allowed(
    client, approved_centre, register_user
) -> None:
    users = _users(client, register_user)
    inventory_jwt, _ = users["inventory"]
    approver_jwt, _ = users["approver"]
    location = _location(client, "MW09-INACT-LOC", key="mw09-inact-loc")
    material = _material(
        client, "MW09-INACT-MAT", key="mw09-inact-mat", location_id=location["id"]
    )
    proposal = _adjust(
        client,
        inventory_jwt,
        material["id"],
        location["id"],
        key="mw09-inact-adj",
        direction="increase",
        quantity=1,
    )

    # Simulate a legacy/racing state: the material became inactive while the
    # proposal was pending (the new guards prevent this through the API).
    with client.app.state.session_factory() as db:
        row = db.get(Material, uuid.UUID(material["id"]))
        assert row is not None
        row.active = False
        db.commit()

    blocked = _decide(client, approver_jwt, proposal["id"], key="mw09-inact-approve")
    assert blocked.status_code == 409, blocked.text
    assert blocked.json()["code"] == "MATERIAL_INACTIVE"
    assert set(blocked.json()["allowed_actions"]) == {
        "reactivate_material",
        "reject_movement",
    }

    # Reject/withdraw remains allowed with the mandatory reason.
    rejected = _decide(
        client,
        approver_jwt,
        proposal["id"],
        key="mw09-inact-reject",
        decision="reject",
        comment="Material is inactive; reject the proposal.",
    )
    assert rejected.status_code == 200, rejected.text
    assert rejected.json()["status"] == "rejected"

    # Empty inactive material can be reactivated, then new movements work.
    reactivated = _patch_material(
        client, material["id"], {"active": True}, key="mw09-inact-reactivate"
    )
    assert reactivated.status_code == 200, reactivated.text
    assert reactivated.json()["active"] is True
    fresh = _adjust(
        client,
        inventory_jwt,
        material["id"],
        location["id"],
        key="mw09-inact-adj-2",
        direction="increase",
        quantity=1,
    )
    approved = _decide(
        client, approver_jwt, fresh["id"], key="mw09-inact-approve-2"
    )
    assert approved.status_code == 200, approved.text
    assert approved.json()["status"] == "approved"


def test_free_text_default_location_rejected_without_auto_create(
    client, approved_centre
) -> None:
    created = client.post(
        "/v1/materials",
        json={
            "code": "MW09-FREE-LOC",
            "name": "Free location",
            "unit": "pcs",
            "default_stock_location": "FREE-OLD-STORE",
        },
        headers={**_headers(), "Idempotency-Key": "mw09-free-loc-create"},
    )
    assert created.status_code == 422, created.text
    assert created.json()["code"] == "LOCATION_ID_REQUIRED"

    locations = client.get(
        "/v1/stock-locations?include_inactive=true", headers=_headers()
    )
    assert locations.status_code == 200, locations.text
    assert not any(
        item["code"] == "FREE-OLD-STORE" for item in locations.json()["items"]
    )

    # Both default_location_id and default_stock_location is rejected.
    location = _location(client, "MW09-REAL-LOC", key="mw09-real-loc")
    both = client.post(
        "/v1/materials",
        json={
            "code": "MW09-BOTH-LOC",
            "name": "Both locations",
            "unit": "pcs",
            "default_location_id": location["id"],
            "default_stock_location": "FREE-OLD-STORE",
        },
        headers={**_headers(), "Idempotency-Key": "mw09-both-loc"},
    )
    assert both.status_code == 422, both.text
    assert both.json()["code"] == "LOCATION_ID_REQUIRED"
    with client.app.state.session_factory() as db:
        assert (
            db.scalar(select(Material).where(Material.code == "MW09-BOTH-LOC"))
            is None
        )
    with client.app.state.session_factory() as db:
        assert (
            db.scalar(
                select(StockLocation).where(
                    StockLocation.code == "FREE-OLD-STORE"
                )
            )
            is None
        )

    # Valid default_location_id still works and legacy update is rejected.
    valid = client.post(
        "/v1/materials",
        json={
            "code": "MW09-VALID-LOC",
            "name": "Valid location",
            "unit": "pcs",
            "default_location_id": location["id"],
        },
        headers={**_headers(), "Idempotency-Key": "mw09-valid-loc"},
    )
    assert valid.status_code == 201, valid.text
    assert valid.json()["default_stock_location"] == "MW09-REAL-LOC"

    legacy_patch = _patch_material(
        client,
        valid.json()["id"],
        {"default_stock_location": "FREE-NEW-STORE"},
        key="mw09-legacy-patch",
    )
    assert legacy_patch.status_code == 422, legacy_patch.text
    assert legacy_patch.json()["code"] == "LOCATION_ID_REQUIRED"
    with client.app.state.session_factory() as db:
        assert (
            db.scalar(
                select(StockLocation).where(StockLocation.code == "FREE-NEW-STORE")
            )
            is None
        )
