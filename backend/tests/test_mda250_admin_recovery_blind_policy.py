"""G06/MDA-250: system_admin cycle-count recovery and blind-count policy.

Selected policy (documented in Batch 83):

* Only ``system_admin`` may create/start a non-blind count or a linked recount
  of a non-blind count. Other inventory roles must keep blind count on.
* A ``system_admin`` may administratively close a submitted count stuck without
  an eligible second approver, with a mandatory 10–500 character audit note.
  Remaining proposed adjustments are rejected with that note (stock unchanged,
  proposed reservations released), already-approved adjustments stay posted,
  and self-approval remains forbidden.
"""

from __future__ import annotations

import uuid

from sqlalchemy import select

from app.db.models import AuditLog, InventoryBalance, InventoryTransaction
from app.db.models.enums import InventoryTxnStatus
from tests.test_mw13_security import _register_and_login

INV1_PHONE = "+919700000751"
INV2_PHONE = "+919700000752"
MDA_PHONE = "+919700000753"
SYS_PHONE = "+919700000754"
WEB_PHONE = "+919700000755"


def _users(client, register_user):
    out = {}
    for key, phone, roles in (
        ("inv1", INV1_PHONE, ("inventory_user",)),
        ("inv2", INV2_PHONE, ("inventory_user",)),
        ("mda", MDA_PHONE, ("master_data_admin",)),
        ("sys", SYS_PHONE, ("system_admin",)),
        ("website", WEB_PHONE, ("website_admin",)),
    ):
        headers, user_id = _register_and_login(
            client,
            register_user,
            phone,
            name=f"MDA250 {key}",
            roles=roles,
            key=f"mda250-{key}",
        )
        out[key] = (headers, user_id)
    return out


def _location(client, headers, code: str, *, key: str):
    response = client.post(
        "/v1/stock-locations",
        json={"code": code, "name": f"{code} store", "kind": "stores"},
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _material(
    client,
    headers,
    code: str,
    *,
    location_id: str,
    key: str,
):
    response = client.post(
        "/v1/materials",
        json={
            "code": code,
            "name": f"{code} part",
            "unit": "pcs",
            "default_location_id": location_id,
        },
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _opening(
    client,
    headers,
    material_id: str,
    location_id: str,
    qty: float,
    *,
    key: str,
):
    response = client.post(
        "/v1/inventory/opening-stock",
        json={
            "material_id": material_id,
            "location_id": location_id,
            "quantity": qty,
            "condition": "new",
            "reason": "Opening stock for MDA-250 fixture",
        },
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _create_count(client, headers, payload: dict):
    return client.post(
        "/v1/inventory/counts",
        json=payload,
        headers={**headers, "Idempotency-Key": f"mda250-count-{uuid.uuid4()}"},
    )


def _start(client, headers, count_id: str):
    return client.post(f"/v1/inventory/counts/{count_id}/start", headers=headers)


def _patch_line(client, headers, count_id: str, line_id: str, body: dict):
    return client.patch(
        f"/v1/inventory/counts/{count_id}/lines/{line_id}",
        json=body,
        headers=headers,
    )


def _submit(client, headers, count_id: str):
    return client.post(
        f"/v1/inventory/counts/{count_id}/submit", headers=headers
    )


def _line(session: dict, code: str, condition: str) -> dict:
    return next(
        line
        for line in session["lines"]
        if line["material_code"] == code and line["condition"] == condition
    )


def _admin_close(client, headers, count_id: str, reason: str, *, key: str):
    return client.post(
        f"/v1/inventory/counts/{count_id}/admin-close",
        json={"reason": reason},
        headers={**headers, "Idempotency-Key": key},
    )


def _balance(client, material_id: str, location_id: str) -> InventoryBalance | None:
    with client.app.state.session_factory() as db:
        return db.scalar(
            select(InventoryBalance).where(
                InventoryBalance.material_id == uuid.UUID(material_id),
                InventoryBalance.location_id == uuid.UUID(location_id),
            )
        )


def _audit_actions(client, entity_id: str) -> list[str]:
    with client.app.state.session_factory() as db:
        rows = db.scalars(
            select(AuditLog)
            .where(AuditLog.entity_id == uuid.UUID(entity_id))
            .order_by(AuditLog.created_at, AuditLog.id)
        ).all()
        return [row.action for row in rows]


def test_mda250_blind_count_off_is_system_admin_only(
    client, headers, register_user
) -> None:
    users = _users(client, register_user)
    inv1, inv2 = users["inv1"][0], users["inv2"][0]
    mda, sys = users["mda"][0], users["sys"][0]
    location = _location(client, inv1, "MDA250-BLIND-LOC", key="mda250-blind-loc")
    material = _material(
        client,
        inv1,
        "MDA250-BLIND-A",
        location_id=location["id"],
        key="mda250-blind-mat",
    )
    payload = {
        "location_id": location["id"],
        "scope": {"type": "materials", "material_ids": [material["id"]]},
        "blind_count": False,
    }

    for denied_headers in (inv1, inv2, mda):
        denied = _create_count(client, denied_headers, payload)
        assert denied.status_code == 403, denied.text
        body = denied.json()
        assert body["code"] == "BLIND_COUNT_FORBIDDEN"
        assert body["fields"][0]["field"] == "blind_count"
        assert "use_blind_count" in body["allowed_actions"]

    # Default blind count remains available to every inventory role.
    default_blind = _create_count(
        client,
        inv1,
        {
            "location_id": location["id"],
            "scope": {"type": "materials", "material_ids": [material["id"]]},
        },
    )
    assert default_blind.status_code == 201, default_blind.text
    assert default_blind.json()["blind_count"] is True

    # System admin may create and start a non-blind count.
    open_count = _create_count(client, sys, {**payload, "start": True})
    assert open_count.status_code == 201, open_count.text
    open_body = open_count.json()
    assert open_body["blind_count"] is False
    assert open_body["status"] == "in_progress"
    open_line = _line(open_body, "MDA250-BLIND-A", "new")
    assert open_line["expected_quantity"] == 0

    # Non-admins cannot run a linked recount of a non-blind count either.
    non_admin_recount = _create_count(
        client,
        inv1,
        {"previous_count_id": open_body["id"], "start": True},
    )
    assert non_admin_recount.status_code == 403, non_admin_recount.text
    assert non_admin_recount.json()["code"] == "BLIND_COUNT_FORBIDDEN"

    admin_recount = _create_count(
        client,
        sys,
        {"previous_count_id": open_body["id"], "start": True},
    )
    assert admin_recount.status_code == 201, admin_recount.text
    assert admin_recount.json()["blind_count"] is False

    # Non-admin recount of an ordinary blind count stays allowed and blind.
    blind_recount = _create_count(
        client,
        inv1,
        {
            "previous_count_id": default_blind.json()["id"],
            "start": True,
        },
    )
    assert blind_recount.status_code == 201, blind_recount.text
    assert blind_recount.json()["blind_count"] is True

    denied_role = _create_count(client, users["website"][0], payload)
    assert denied_role.status_code == 403, denied_role.text
    assert denied_role.json()["code"] == "FORBIDDEN"


def test_mda250_admin_close_rejects_pending_adjustments_without_stock_change(
    client, headers, register_user
) -> None:
    users = _users(client, register_user)
    inv1, inv2 = users["inv1"][0], users["inv2"][0]
    sys, sys_id = users["sys"][0], users["sys"][1]
    location = _location(client, inv1, "MDA250-CLOSE-LOC", key="mda250-close-loc")
    material = _material(
        client,
        inv1,
        "MDA250-CLOSE-A",
        location_id=location["id"],
        key="mda250-close-mat",
    )
    _opening(
        client,
        inv1,
        material["id"],
        location["id"],
        5,
        key="mda250-close-open",
    )
    created = _create_count(
        client,
        inv1,
        {
            "location_id": location["id"],
            "scope": {"type": "materials", "material_ids": [material["id"]]},
            "start": True,
        },
    )
    assert created.status_code == 201, created.text
    session = created.json()
    line = _line(session, "MDA250-CLOSE-A", "new")
    patched = _patch_line(
        client, inv1, session["id"], line["id"], {"counted_quantity": 3}
    )
    assert patched.status_code == 200, patched.text
    submitted = _submit(client, inv1, session["id"])
    assert submitted.status_code == 200, submitted.text
    submitted_body = submitted.json()
    assert submitted_body["status"] == "submitted"
    assert submitted_body["pending_adjustment_count"] == 1
    adjustment_id = submitted_body["lines"][0]["adjustment_transaction_id"]
    assert adjustment_id

    before_balance = _balance(client, material["id"], location["id"])
    assert before_balance is not None
    assert float(before_balance.on_hand) == 5.0
    assert float(before_balance.proposed_signed) == -2.0

    # Non-admin roles cannot use administrative recovery.
    for denied_headers in (inv1, inv2, users["mda"][0]):
        denied = _admin_close(
            client,
            denied_headers,
            session["id"],
            "Administrative reason long enough",
            key=f"mda250-denied-{uuid.uuid4()}",
        )
        assert denied.status_code == 403, denied.text

    # Missing header is rejected as before, and short/null reasons fail schema.
    missing_key = client.post(
        f"/v1/inventory/counts/{session['id']}/admin-close",
        json={"reason": "Administrative reason long enough"},
        headers=sys,
    )
    assert missing_key.status_code == 400, missing_key.text
    assert missing_key.json()["code"] == "IDEMPOTENCY_KEY_REQUIRED"
    short = _admin_close(
        client,
        sys,
        session["id"],
        "too short",
        key="mda250-short-reason",
    )
    assert short.status_code == 422, short.text

    reason = "Submitter is the only active inventory approver; closing stuck count"
    closed = _admin_close(
        client,
        sys,
        session["id"],
        reason,
        key="mda250-close-key",
    )
    assert closed.status_code == 200, closed.text
    body = closed.json()
    assert body["status"] == "closed_with_rejections"
    assert body["pending_adjustment_count"] == 0
    assert body["rejected_adjustment_count"] == 1
    assert body["approved_adjustment_count"] == 0
    assert body["admin_close_reason"] == reason
    assert body["admin_closed_by"] == sys_id
    assert body["admin_closed_by_name"] == "MDA250 sys"
    assert body["admin_closed_at"] is not None
    assert body["closed_by"] == sys_id
    assert body["closed_at"] is not None
    assert body["lines"][0]["adjustment_status"] == "rejected"

    after_balance = _balance(client, material["id"], location["id"])
    assert after_balance is not None
    assert float(after_balance.on_hand) == 5.0
    assert float(after_balance.proposed_signed) == 0.0
    with client.app.state.session_factory() as db:
        adjustment = db.get(InventoryTransaction, uuid.UUID(adjustment_id))
        assert adjustment is not None
        assert adjustment.status == InventoryTxnStatus.REJECTED
        assert adjustment.decision_comment == reason

    actions = _audit_actions(client, session["id"])
    assert "inventory_count.admin_closed" in actions
    assert "inventory_count.closed" in actions
    assert "inventory_count.variance_proposed" in actions

    # Replay with the same key returns the same serialized session.
    replay = _admin_close(
        client,
        sys,
        session["id"],
        reason,
        key="mda250-close-key",
    )
    assert replay.status_code == 200, replay.text
    assert replay.json()["admin_close_reason"] == reason
    # A fresh attempt against the now-closed count is rejected cleanly.
    second = _admin_close(
        client,
        sys,
        session["id"],
        reason,
        key="mda250-close-key-2",
    )
    assert second.status_code == 409, second.text
    assert second.json()["code"] == "COUNT_NOT_SUBMITTED"

    # Already-closed-with-rejections detail exposes the recovery fields.
    detail = client.get(
        f"/v1/inventory/counts/{session['id']}", headers=inv1
    )
    assert detail.status_code == 200, detail.text
    assert detail.json()["admin_close_reason"] == reason


def test_mda250_admin_can_close_own_submitted_count_after_self_approval_block(
    client, headers, register_user
) -> None:
    users = _users(client, register_user)
    inv1 = users["inv1"][0]
    sys, sys_id = users["sys"][0], users["sys"][1]
    location = _location(client, inv1, "MDA250-OWN-LOC", key="mda250-own-loc")
    material = _material(
        client,
        inv1,
        "MDA250-OWN-A",
        location_id=location["id"],
        key="mda250-own-mat",
    )
    _opening(
        client, inv1, material["id"], location["id"], 4, key="mda250-own-open"
    )
    created = _create_count(
        client,
        sys,
        {
            "location_id": location["id"],
            "scope": {"type": "materials", "material_ids": [material["id"]]},
            "start": True,
        },
    )
    assert created.status_code == 201, created.text
    session = created.json()
    line = _line(session, "MDA250-OWN-A", "new")
    assert (
        _patch_line(client, sys, session["id"], line["id"], {"counted_quantity": 3})
        .status_code
        == 200
    )
    submitted = _submit(client, sys, session["id"])
    assert submitted.status_code == 200, submitted.text
    adjustment_id = submitted.json()["lines"][0]["adjustment_transaction_id"]
    assert adjustment_id

    self_approve = client.post(
        f"/v1/inventory/transactions/{adjustment_id}/decision",
        json={"decision": "approve"},
        headers={**sys, "Idempotency-Key": "mda250-self-approve"},
    )
    assert self_approve.status_code == 409, self_approve.text
    assert self_approve.json()["code"] == "SELF_APPROVAL_FORBIDDEN"

    reason = "Sole system admin submitted this count; no second approver available"
    closed = _admin_close(
        client,
        sys,
        session["id"],
        reason,
        key="mda250-own-close",
    )
    assert closed.status_code == 200, closed.text
    body = closed.json()
    assert body["status"] == "closed_with_rejections"
    assert body["submitted_by"] == sys_id
    assert body["admin_closed_by"] == sys_id
    assert body["rejected_adjustment_count"] == 1
    assert body["pending_adjustment_count"] == 0

    balance = _balance(client, material["id"], location["id"])
    assert balance is not None
    assert float(balance.on_hand) == 4.0
    assert float(balance.proposed_signed) == 0.0
