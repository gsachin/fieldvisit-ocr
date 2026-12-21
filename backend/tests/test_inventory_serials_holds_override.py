"""F-01 / US-004: serials, holds and the audited negative-stock override."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import select

from app.db.models import AuditLog, InventoryHold, User
from app.services import auth as auth_service
from tests.conftest import (
    ADMIN_PHONE,
    DASHBOARD_PASSWORD,
    MOBILE_PHONE,
)
from tests.step5_support import (
    approve_material,
    in_progress_ticket,
)

MASTER_PHONE = "+919700009998"


def _login_headers(client, phone: str) -> dict[str, str]:
    response = client.post(
        "/v1/auth/login",
        json={"phone": phone, "password": DASHBOARD_PASSWORD},
    )
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def _inventory_headers(client, mobile_user, grant_role) -> dict[str, str]:
    grant_role(MOBILE_PHONE, "inventory_user")
    return _login_headers(client, MOBILE_PHONE)


def _master_headers(client, register_user, grant_role) -> dict[str, str]:
    register_user(phone=MASTER_PHONE, name="Master Data", key="reg-master-serials")
    factory = client.app.state.session_factory
    with factory() as db:
        user = db.scalar(select(User).where(User.phone == MASTER_PHONE))
        assert user is not None
        auth_service.set_password(db, user, DASHBOARD_PASSWORD)
    grant_role(MASTER_PHONE, "master_data_admin")
    return _login_headers(client, MASTER_PHONE)


def _create_material(
    client,
    auth,
    *,
    code: str,
    key: str,
    serialised: bool = False,
    location_id: str | None = None,
) -> dict[str, Any]:
    body: dict[str, Any] = {
        "code": code,
        "name": code,
        "unit": "pcs",
        "serialised": serialised,
    }
    if location_id is not None:
        body["default_location_id"] = location_id
    response = client.post(
        "/v1/materials",
        json=body,
        headers={**auth, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _create_location(client, auth, *, code: str, key: str) -> dict[str, Any]:
    response = client.post(
        "/v1/stock-locations",
        json={"code": code, "name": code, "kind": "stores"},
        headers={**auth, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _add_txn(
    client,
    mobile_headers,
    ticket_id: str,
    material_id: str,
    *,
    key: str,
    transaction_type: str = "used",
    quantity: float = 1,
    part_serial: str | None = None,
    location_id: str | None = None,
):
    body: dict[str, Any] = {
        "material_id": material_id,
        "transaction_type": transaction_type,
        "quantity": quantity,
        "reason": "Serial/hold test movement",
    }
    if part_serial is not None:
        body["part_serial"] = part_serial
    if location_id is not None:
        body["location_id"] = location_id
    return client.post(
        f"/v1/tickets/{ticket_id}/materials",
        json=body,
        headers={**mobile_headers, "Idempotency-Key": key},
    )


def _decide(
    client,
    auth,
    transaction_id: str,
    *,
    key: str,
    allow_negative: bool = False,
    reason: str | None = None,
):
    body: dict[str, Any] = {
        "decision": "approve",
        "comment": "Checked.",
        "allow_negative": allow_negative,
    }
    if reason is not None:
        body["override_reason"] = reason
    return client.post(
        f"/v1/inventory/transactions/{transaction_id}/decision",
        json=body,
        headers={**auth, "Idempotency-Key": key},
    )


def _availability(client, mobile_headers, material_id: str, location_id: str) -> dict:
    response = client.get(
        "/v1/inventory/availability",
        params={"material_id": material_id, "location_id": location_id},
        headers=mobile_headers,
    )
    assert response.status_code == 200, response.text
    items = response.json()["items"]
    return next(item for item in items if item["material_id"] == material_id)


def test_serial_required_and_unique_per_centre(
    client, headers, approved_centre, mobile_headers, mobile_user, grant_role
):
    auth = _inventory_headers(client, mobile_user, grant_role)
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="serial-ticket"
    )
    material = _create_material(
        client, auth, code="SERIAL-1", key="serial-master", serialised=True
    )

    receipt = _add_txn(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        key="serial-receipt",
        transaction_type="returned",
        quantity=2,
        part_serial="SN-STOCK-1",
    )
    assert receipt.status_code == 201, receipt.text
    approve_material(client, headers, receipt.json()["id"], key="serial-receipt-ok")

    missing = _add_txn(
        client, mobile_headers, ticket["id"], material["id"], key="serial-missing"
    )
    assert missing.status_code == 422, missing.text
    assert missing.json()["fields"][0]["field"] == "part_serial"

    used = _add_txn(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        key="serial-used-1",
        part_serial="SN-1",
    )
    assert used.status_code == 201, used.text

    duplicate = _add_txn(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        key="serial-used-2",
        part_serial="SN-1",
    )
    assert duplicate.status_code == 409, duplicate.text
    assert duplicate.json()["code"] == "SERIAL_ALREADY_USED"

    returned = _add_txn(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        key="serial-return-1",
        transaction_type="returned",
        part_serial="SN-1",
    )
    assert returned.status_code == 201, returned.text


def test_holds_reserve_expire_and_release(
    client, headers, approved_centre, mobile_headers, mobile_user, grant_role
):
    auth = _inventory_headers(client, mobile_user, grant_role)
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="hold-ticket"
    )
    location = _create_location(client, auth, code="HOLD-L1", key="hold-location")
    material = _create_material(
        client,
        auth,
        code="HOLD-M1",
        key="hold-master",
        location_id=location["id"],
    )
    receipt = _add_txn(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        key="hold-receipt",
        transaction_type="returned",
        quantity=10,
        location_id=location["id"],
    )
    assert receipt.status_code == 201, receipt.text
    approve_material(client, headers, receipt.json()["id"], key="hold-receipt-ok")

    before = _availability(client, mobile_headers, material["id"], location["id"])
    assert before["on_hand"] == 10
    assert before["held"] == 0
    assert before["available"] == 10

    hold = client.post(
        "/v1/inventory/holds",
        json={
            "material_id": material["id"],
            "location_id": location["id"],
            "quantity": 4,
            "source_type": "quotation",
            "source_id": "Q-1",
            "expires_at": (datetime.now(timezone.utc) + timedelta(hours=1)).isoformat(),
        },
        headers={**auth, "Idempotency-Key": "hold-create-1"},
    )
    assert hold.status_code == 201, hold.text
    reserved = _availability(client, mobile_headers, material["id"], location["id"])
    assert reserved["held"] == 4
    assert reserved["available"] == 6

    too_large = client.post(
        "/v1/inventory/holds",
        json={
            "material_id": material["id"],
            "location_id": location["id"],
            "quantity": 7,
        },
        headers={**auth, "Idempotency-Key": "hold-create-2"},
    )
    assert too_large.status_code == 409, too_large.text
    assert too_large.json()["code"] == "HOLD_EXCEEDS_AVAILABLE"

    released = client.post(
        f"/v1/inventory/holds/{hold.json()['id']}/release",
        json={"reason": "Quotation cancelled."},
        headers={**auth, "Idempotency-Key": "hold-release-1"},
    )
    assert released.status_code == 200, released.text
    assert released.json()["status"] == "released"
    after_release = _availability(
        client, mobile_headers, material["id"], location["id"]
    )
    assert after_release["held"] == 0
    assert after_release["available"] == 10

    expiring = client.post(
        "/v1/inventory/holds",
        json={
            "material_id": material["id"],
            "location_id": location["id"],
            "quantity": 2,
            "expires_at": (datetime.now(timezone.utc) + timedelta(minutes=5)).isoformat(),
        },
        headers={**auth, "Idempotency-Key": "hold-create-3"},
    )
    assert expiring.status_code == 201, expiring.text
    factory = client.app.state.session_factory
    with factory() as db:
        row = db.get(InventoryHold, uuid.UUID(expiring.json()["id"]))
        assert row is not None
        row.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
        db.commit()

    expired_view = _availability(
        client, mobile_headers, material["id"], location["id"]
    )
    assert expired_view["held"] == 0
    with factory() as db:
        row = db.get(InventoryHold, uuid.UUID(expiring.json()["id"]))
        assert row is not None and row.status == "expired"
        assert db.scalar(
            select(AuditLog).where(
                AuditLog.action == "inventory_hold.expired",
                AuditLog.entity_id == row.id,
            )
        ) is not None


def test_hold_defaults_to_30_day_ttl(
    client, headers, approved_centre, mobile_headers, mobile_user, grant_role
):
    auth = _inventory_headers(client, mobile_user, grant_role)
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="ttl-ticket"
    )
    location = _create_location(client, auth, code="TTL-L1", key="ttl-location")
    material = _create_material(
        client, auth, code="TTL-M1", key="ttl-master", location_id=location["id"]
    )
    receipt = _add_txn(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        key="ttl-receipt",
        transaction_type="returned",
        quantity=5,
        location_id=location["id"],
    )
    assert receipt.status_code == 201, receipt.text
    approve_material(client, headers, receipt.json()["id"], key="ttl-receipt-ok")

    def _utc(value: str) -> datetime:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        return parsed if parsed.tzinfo is not None else parsed.replace(
            tzinfo=timezone.utc
        )

    before = datetime.now(timezone.utc)
    defaulted = client.post(
        "/v1/inventory/holds",
        json={
            "material_id": material["id"],
            "location_id": location["id"],
            "quantity": 1,
        },
        headers={**auth, "Idempotency-Key": "ttl-hold-default"},
    )
    assert defaulted.status_code == 201, defaulted.text
    expires = _utc(defaulted.json()["expires_at"])
    assert timedelta(days=29, hours=23) <= expires - before <= timedelta(
        days=30, minutes=5
    )

    explicit_until = before + timedelta(days=2)
    explicit = client.post(
        "/v1/inventory/holds",
        json={
            "material_id": material["id"],
            "location_id": location["id"],
            "quantity": 1,
            "expires_at": explicit_until.isoformat(),
        },
        headers={**auth, "Idempotency-Key": "ttl-hold-explicit"},
    )
    assert explicit.status_code == 201, explicit.text
    explicit_expires = _utc(explicit.json()["expires_at"])
    assert explicit_expires - before <= timedelta(days=2, minutes=1)


def test_negative_stock_override_is_role_gated_and_audited(
    client,
    headers,
    approved_centre,
    mobile_headers,
    mobile_user,
    grant_role,
    register_user,
):
    auth = _inventory_headers(client, mobile_user, grant_role)
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="override-ticket"
    )
    material = _create_material(
        client, auth, code="OVERRIDE-1", key="override-master"
    )
    receipt = _add_txn(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        key="override-receipt",
        transaction_type="returned",
        quantity=1,
    )
    assert receipt.status_code == 201, receipt.text
    approve_material(client, headers, receipt.json()["id"], key="override-receipt-ok")

    used = _add_txn(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        key="override-used",
        quantity=2,
    )
    assert used.status_code == 201, used.text

    # Self-approval is forbidden (DEC-09): the proposal was submitted by the
    # mobile user, so the decision is made by the admin actor.
    blocked = _decide(
        client, headers, used.json()["id"], key="override-blocked"
    )
    assert blocked.status_code == 409, blocked.text
    assert blocked.json()["code"] == "NEGATIVE_STOCK_BLOCKED"

    approved = _decide(
        client,
        headers,
        used.json()["id"],
        key="override-approved",
        allow_negative=True,
        reason="Customer escalation; opening stock under reconciliation.",
    )
    assert approved.status_code == 200, approved.text
    assert approved.json()["status"] == "approved"

    factory = client.app.state.session_factory
    with factory() as db:
        audit = db.scalar(
            select(AuditLog).where(
                AuditLog.action == "inventory.approved_with_override",
                AuditLog.entity_id == uuid.UUID(used.json()["id"]),
            )
        )
        assert audit is not None
        assert "escalation" in audit.after["override_reason"]
        assert audit.request_id

    master_auth = _master_headers(client, register_user, grant_role)
    second = _add_txn(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        key="override-used-2",
    )
    assert second.status_code == 201, second.text
    denied = _decide(
        client,
        master_auth,
        second.json()["id"],
        key="override-master-denied",
        allow_negative=True,
        reason="Trying without the inventory role.",
    )
    assert denied.status_code == 403, denied.text
    assert denied.json()["code"] == "FORBIDDEN"
