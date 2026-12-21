"""MW-01.2: adjustments propose -> second-person approve.

Covers the DEC-01/DEC-09/MASTER-SPEC rules:

* adjustments (increase/decrease) always create PROPOSED transactions;
* any ``INVENTORY_ROLES`` actor may propose; opening-stock roles alone cannot
  bypass second-person approval;
* reason 10–500 chars required for both directions; active material/location;
* proposed rows affect pending figures/audit without touching on-hand until
  approval; stale preview -> ``STOCK_CHANGED``; idempotent replay;
* decision governance: submitter cannot approve own proposal
  (``SELF_APPROVAL_FORBIDDEN``), optional approval note, mandatory reject /
  self-withdraw reason 10–500 (``REJECT_REASON_REQUIRED``);
* negative balance blocked on approval with resolution actions;
* propose and decide audits record actor, reason, before/after stock figures.
"""

from __future__ import annotations

import uuid
from decimal import Decimal

from sqlalchemy import func, select

from app.db.models import AuditLog, InventoryBalance, InventoryTransaction, NotificationOutbox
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

INVENTORY_PHONE = "+919700000405"
APPROVER_PHONE = "+919700000406"
SYSTEM_PHONE = "+919700000407"
MASTER_ONLY_PHONE = "+919700000408"
MANAGER_PHONE = "+919700000409"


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


def _material(client, code: str, *, key: str, location_id: str | None = None):
    body: dict[str, object] = {"code": code, "name": code, "unit": "pcs"}
    if location_id is not None:
        body["default_location_id"] = location_id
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


def _adjust(
    client,
    headers,
    material_id: str,
    location_id: str,
    *,
    key: str,
    direction: str = "decrease",
    quantity: float = 2,
    reason: str = "Physical count correction confirmed by store",
    **extra,
):
    body: dict[str, object] = {
        "material_id": material_id,
        "location_id": location_id,
        "direction": direction,
        "quantity": quantity,
        "reason": reason,
    }
    body.update(extra)
    return client.post(
        "/v1/inventory/adjustments",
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
        row for row in response.json()["items"] if row["location_id"] == location_id
    )


def _decide(
    client,
    headers,
    transaction_id: str,
    *,
    key: str,
    decision: str = "approve",
    comment: str | None = None,
    reviewer_phone: str | None = None,
):
    body: dict[str, object] = {"decision": decision}
    if comment is not None:
        body["comment"] = comment
    if reviewer_phone is not None:
        body["reviewer_phone"] = reviewer_phone
    return client.post(
        f"/v1/inventory/transactions/{transaction_id}/decision",
        json=body,
        headers={**headers, "Idempotency-Key": key},
    )


def _users(client, register_user):
    inventory_jwt, inventory_id = _register_and_login(
        client,
        register_user,
        INVENTORY_PHONE,
        name="MW01 Adjust Inventory",
        roles=("inventory_user",),
        key="mw01adj-inventory",
    )
    approver_jwt, approver_id = _register_and_login(
        client,
        register_user,
        APPROVER_PHONE,
        name="MW01 Adjust Approver",
        roles=("master_data_admin",),
        key="mw01adj-approver",
    )
    system_jwt, system_id = _register_and_login(
        client,
        register_user,
        SYSTEM_PHONE,
        name="MW01 Adjust System",
        roles=("system_admin",),
        key="mw01adj-system",
    )
    master_only_jwt, _ = _register_and_login(
        client,
        register_user,
        MASTER_ONLY_PHONE,
        name="MW01 Adjust Master Only",
        roles=("master_data_admin",),
        key="mw01adj-master-only",
    )
    manager_jwt, _ = _register_and_login(
        client,
        register_user,
        MANAGER_PHONE,
        name="MW01 Adjust Manager",
        roles=("reporting_manager",),
        key="mw01adj-manager",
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


def test_adjustment_propose_and_approve_flow_updates_balance_and_audit(
    client, approved_centre, register_user
) -> None:
    users = _users(client, register_user)
    inventory_jwt, inventory_id = users["inventory"]
    approver_jwt, approver_id = users["approver"]
    location = _location(client, "MW01ADJ-LOC", key="mw01adj-loc")
    material = _material(
        client, "MW01ADJ-MAT", key="mw01adj-mat", location_id=location["id"]
    )
    _opening(client, inventory_jwt, material["id"], location["id"], key="mw01adj-open")

    # Decrease: proposed immediately, on_hand untouched until approval.
    body = {
        "material_id": material["id"],
        "location_id": location["id"],
        "direction": "decrease",
        "quantity": 2,
        "reason": "Physical count correction confirmed by store",
        "expected_on_hand": 10,
        "expected_proposed": 0,
        "expected_held": 0,
    }
    proposed = client.post(
        "/v1/inventory/adjustments",
        json=body,
        headers={**inventory_jwt, "Idempotency-Key": "mw01adj-decrease"},
    )
    assert proposed.status_code == 201, proposed.text
    row = proposed.json()
    assert row["transaction_type"] == "adjustment"
    assert row["status"] == "proposed"
    assert row["quantity"] == -2.0
    assert row["condition"] == "used"
    assert row["reason"] == "Physical count correction confirmed by store"
    assert row["submitted_by"] == inventory_id
    assert row["approved_by"] is None
    assert row["approved_at"] is None
    assert row["ticket_id"] is None
    assert row["stock_location"] == "MW01ADJ-LOC"

    pending = _availability(client, inventory_jwt, material["id"], location["id"])
    assert pending["on_hand"] == 10
    assert pending["proposed"] == 2
    assert pending["available"] == 8

    factory = client.app.state.session_factory
    with factory() as db:
        propose_audit = db.scalar(
            select(AuditLog).where(
                AuditLog.entity_id == uuid.UUID(row["id"]),
                AuditLog.action == "inventory.proposed",
            )
        )
        assert propose_audit is not None
        assert str(propose_audit.actor_user_id) == inventory_id
        assert propose_audit.before["on_hand"] == 10
        assert propose_audit.after["reason"] == body["reason"]
        assert propose_audit.after["direction"] == "decrease"
        assert propose_audit.after["transaction_type"] == "adjustment"
        assert propose_audit.after["status"] == "proposed"
        assert propose_audit.after["projected_on_hand"] == 8.0
        assert propose_audit.after["stock_after_proposal"]["proposed"] == 2.0
        balance = db.scalar(
            select(InventoryBalance).where(
                InventoryBalance.material_id == uuid.UUID(material["id"])
            )
        )
        assert balance is not None
        assert Decimal(balance.on_hand) == Decimal("10")
        assert Decimal(balance.proposed_signed) == Decimal("-2")

    # Idempotent replay returns the same response and writes no second row.
    replay = client.post(
        "/v1/inventory/adjustments",
        json=body,
        headers={**inventory_jwt, "Idempotency-Key": "mw01adj-decrease"},
    )
    assert replay.status_code == 201, replay.text
    assert replay.json() == row
    assert replay.headers.get("Idempotent-Replay") == "true"
    with factory() as db:
        assert (
            db.scalar(
                select(func.count())
                .select_from(InventoryTransaction)
                .where(InventoryTransaction.transaction_type == InventoryTxnType.ADJUSTMENT)
            )
            == 1
        )

    # Second person (master_data_admin with an inventory role) approves.
    decided = _decide(
        client,
        approver_jwt,
        row["id"],
        key="mw01adj-approve",
        comment="Checked against the stock sheet.",
    )
    assert decided.status_code == 200, decided.text
    decided_row = decided.json()
    assert decided_row["status"] == "approved"
    assert decided_row["approved_by"] == approver_id
    assert decided_row["approved_at"] is not None

    final = _availability(client, inventory_jwt, material["id"], location["id"])
    assert final["on_hand"] == 8
    assert final["proposed"] == 0
    assert final["available"] == 8
    assert final["used_collected_quantity"] == 2

    with factory() as db:
        decide_audit = db.scalar(
            select(AuditLog).where(
                AuditLog.entity_id == uuid.UUID(row["id"]),
                AuditLog.action == "inventory.approved",
            )
        )
        assert decide_audit is not None
        assert str(decide_audit.actor_user_id) == approver_id
        assert decide_audit.before["status"] == "proposed"
        assert decide_audit.before["reason"] == body["reason"]
        assert decide_audit.before["stock"]["on_hand"] == 10.0
        assert decide_audit.before["stock"]["proposed"] == 2.0
        assert decide_audit.after["comment"] == "Checked against the stock sheet."
        assert decide_audit.after["reason"] == body["reason"]
        assert decide_audit.after["stock"]["on_hand"] == 8.0
        assert decide_audit.after["stock"]["proposed"] == 0.0

    # Increase with explicit condition and optional approval note omitted.
    increase = _adjust(
        client,
        inventory_jwt,
        material["id"],
        location["id"],
        key="mw01adj-increase",
        direction="increase",
        quantity=5,
        condition="new",
        expected_on_hand=8,
        expected_proposed=0,
        expected_held=0,
    )
    assert increase.status_code == 201, increase.text
    increased = increase.json()
    assert increased["quantity"] == 5.0
    assert increased["condition"] == "new"
    assert increased["status"] == "proposed"
    pending_inc = _availability(client, inventory_jwt, material["id"], location["id"])
    assert pending_inc["on_hand"] == 8
    assert pending_inc["proposed"] == 0
    assert pending_inc["available"] == 8
    approved_inc = _decide(
        client, approver_jwt, increased["id"], key="mw01adj-approve-inc"
    )
    assert approved_inc.status_code == 200, approved_inc.text
    assert approved_inc.json()["status"] == "approved"
    final_inc = _availability(client, inventory_jwt, material["id"], location["id"])
    assert final_inc["on_hand"] == 13
    assert final_inc["proposed"] == 0
    assert final_inc["new_quantity"] == 15
    assert final_inc["used_collected_quantity"] == 2

    ledger = client.get(
        "/v1/inventory/transactions",
        params={"transaction_type": "adjustment"},
        headers=inventory_jwt,
    )
    assert ledger.status_code == 200, ledger.text
    assert {item["id"] for item in ledger.json()["items"]} == {
        row["id"],
        increased["id"],
    }


def test_adjustment_roles_validation_and_stale_preview(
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

    location = _location(client, "MW01ADJ-ROLE-LOC", key="mw01adj-role-loc")
    inactive_location = _location(
        client, "MW01ADJ-INACTIVE-LOC", key="mw01adj-inactive-loc", active=False
    )
    material = _material(
        client, "MW01ADJ-ROLE-MAT", key="mw01adj-role-mat", location_id=location["id"]
    )
    inactive_material = _material(
        client, "MW01ADJ-INACTIVE-MAT", key="mw01adj-inactive-mat"
    )
    deactivated = client.patch(
        f"/v1/materials/{inactive_material['id']}",
        json={"active": False},
        headers={
            **_service_headers(ADMIN_PHONE),
            "Idempotency-Key": "mw01adj-deactivate",
        },
    )
    assert deactivated.status_code == 200, deactivated.text

    # Any INVENTORY_ROLES role may propose; all produce PROPOSED rows.
    for label, headers, key in (
        ("inventory", inventory_jwt, "mw01adj-role-inv"),
        ("approver", approver_jwt, "mw01adj-role-mda"),
        ("system", system_jwt, "mw01adj-role-sys"),
        ("master_data_admin_only", master_only_jwt, "mw01adj-role-mda-only"),
    ):
        response = _adjust(
            client,
            headers,
            material["id"],
            location["id"],
            key=key,
            direction="increase",
            quantity=1,
        )
        assert response.status_code == 201, (label, response.text)
        assert response.json()["status"] == "proposed"

    # Workload/service transport resolves the actor and keeps the same gate.
    workload = _adjust(
        client,
        _workload_headers(APPROVER_PHONE),
        material["id"],
        location["id"],
        key="mw01adj-role-workload",
        direction="increase",
        quantity=1,
    )
    assert workload.status_code == 201, workload.text

    for label, headers in (
        ("reporting_manager", manager_jwt),
        ("field_visitor", field_jwt),
    ):
        denied = _adjust(
            client,
            headers,
            material["id"],
            location["id"],
            key=f"mw01adj-denied-{label}",
        )
        assert denied.status_code == 403, (label, denied.text)
        assert denied.json()["code"] == "FORBIDDEN"

    missing_actor = client.post(
        "/v1/inventory/adjustments",
        json={
            "material_id": material["id"],
            "location_id": location["id"],
            "direction": "increase",
            "quantity": 1,
            "reason": "Physical count correction confirmed by store",
        },
        headers={
            **_workload_headers(),
            "Idempotency-Key": "mw01adj-missing-actor",
        },
    )
    assert missing_actor.status_code == 401, missing_actor.text
    assert missing_actor.json()["code"] == "ACTOR_REQUIRED"

    fresh = _material(
        client, "MW01ADJ-VALID-MAT", key="mw01adj-valid-mat"
    )

    # Inactive material/location and unknown location are rejected.
    inactive_mat = _adjust(
        client,
        inventory_jwt,
        inactive_material["id"],
        location["id"],
        key="mw01adj-inactive-mat",
    )
    assert inactive_mat.status_code == 422, inactive_mat.text
    assert inactive_mat.json()["fields"][0]["field"] == "material_id"

    inactive_loc = _adjust(
        client,
        inventory_jwt,
        fresh["id"],
        inactive_location["id"],
        key="mw01adj-inactive-loc",
    )
    assert inactive_loc.status_code == 422, inactive_loc.text
    assert inactive_loc.json()["code"] == "LOCATION_INACTIVE"

    unknown_loc = _adjust(
        client,
        inventory_jwt,
        fresh["id"],
        str(uuid.uuid4()),
        key="mw01adj-unknown-loc",
    )
    assert unknown_loc.status_code == 422, unknown_loc.text
    assert unknown_loc.json()["fields"][0]["field"] == "location_id"

    # Reason (both directions), quantity, direction and condition validation.
    for index, extra in enumerate(
        (
            {"reason": "short"},
            {"reason": "          "},
            {"reason": "x" * 501},
            {"quantity": 0},
            {"quantity": -1},
            {"direction": "sideways"},
            {"condition": "damaged"},
        )
    ):
        invalid = _adjust(
            client,
            inventory_jwt,
            fresh["id"],
            location["id"],
            key=f"mw01adj-invalid-{index}",
            **extra,
        )
        assert invalid.status_code == 422, (extra, invalid.text)

    # Reason is also mandatory for an increase.
    increase_no_reason = client.post(
        "/v1/inventory/adjustments",
        json={
            "material_id": fresh["id"],
            "location_id": location["id"],
            "direction": "increase",
            "quantity": 1,
        },
        headers={**inventory_jwt, "Idempotency-Key": "mw01adj-inc-no-reason"},
    )
    assert increase_no_reason.status_code == 422, increase_no_reason.text

    # Stale preview -> STOCK_CHANGED, no movement written.
    stale = _adjust(
        client,
        inventory_jwt,
        fresh["id"],
        location["id"],
        key="mw01adj-stale",
        expected_on_hand=7,
        expected_proposed=0,
        expected_held=0,
    )
    assert stale.status_code == 409, stale.text
    assert stale.json()["code"] == "STOCK_CHANGED"
    assert any(
        field["field"] == "expected_on_hand" for field in stale.json()["fields"]
    )
    with client.app.state.session_factory() as db:
        assert (
            db.scalar(
                select(func.count())
                .select_from(InventoryTransaction)
                .where(InventoryTransaction.material_id == uuid.UUID(fresh["id"]))
            )
            == 0
        )

    fresh_post = _adjust(
        client,
        inventory_jwt,
        fresh["id"],
        location["id"],
        key="mw01adj-stale-ok",
        expected_on_hand=0,
        expected_proposed=0,
        expected_held=0,
    )
    assert fresh_post.status_code == 201, fresh_post.text


def test_adjustment_decision_governance_self_approval_reject_and_negative(
    client, approved_centre, register_user
) -> None:
    users = _users(client, register_user)
    inventory_jwt, inventory_id = users["inventory"]
    approver_jwt, approver_id = users["approver"]
    system_jwt, system_id = users["system"]
    manager_jwt, _ = users["manager"]

    location = _location(client, "MW01ADJ-DEC-LOC", key="mw01adj-dec-loc")
    material = _material(
        client, "MW01ADJ-DEC-MAT", key="mw01adj-dec-mat", location_id=location["id"]
    )
    _opening(
        client,
        inventory_jwt,
        material["id"],
        location["id"],
        key="mw01adj-dec-open",
        quantity=8,
    )

    decrease = _adjust(
        client,
        inventory_jwt,
        material["id"],
        location["id"],
        key="mw01adj-dec-decrease",
        quantity=2,
    )
    assert decrease.status_code == 201, decrease.text
    txn_id = decrease.json()["id"]

    # Submitter cannot approve own proposal (including inventory_user).
    own = _decide(
        client,
        inventory_jwt,
        txn_id,
        key="mw01adj-self-approve",
        comment="Trying to approve own proposal.",
    )
    assert own.status_code == 409, own.text
    assert own.json()["code"] == "SELF_APPROVAL_FORBIDDEN"
    assert set(own.json()["allowed_actions"]) == {
        "withdraw_reject",
        "request_another_approver",
    }
    still = _availability(client, inventory_jwt, material["id"], location["id"])
    assert still["on_hand"] == 8
    assert still["proposed"] == 2

    # Non-inventory role cannot decide at all.
    denied_role = _decide(
        client, manager_jwt, txn_id, key="mw01adj-manager-decide"
    )
    assert denied_role.status_code == 403, denied_role.text

    # Second person holding any INVENTORY_ROLES role approves.
    approved = _decide(
        client, approver_jwt, txn_id, key="mw01adj-second-approve"
    )
    assert approved.status_code == 200, approved.text
    assert approved.json()["status"] == "approved"
    assert approved.json()["approved_by"] == approver_id
    after = _availability(client, inventory_jwt, material["id"], location["id"])
    assert after["on_hand"] == 6
    assert after["proposed"] == 0

    # A system_admin submitter also cannot approve their own proposal.
    system_proposal = _adjust(
        client,
        system_jwt,
        material["id"],
        location["id"],
        key="mw01adj-sys-proposal",
        direction="increase",
        quantity=2,
    )
    assert system_proposal.status_code == 201, system_proposal.text
    sys_id = system_proposal.json()["id"]
    assert system_proposal.json()["submitted_by"] == system_id
    blocked_self = _decide(
        client,
        system_jwt,
        sys_id,
        key="mw01adj-sys-self-approve",
        comment="Self approval attempt.",
    )
    assert blocked_self.status_code == 409, blocked_self.text
    assert blocked_self.json()["code"] == "SELF_APPROVAL_FORBIDDEN"

    # Reject reason is mandatory server-side: blank/short/long -> 422.
    for index, reason in enumerate(("", "   ", "short", "x" * 501)):
        rejected_bad = _decide(
            client,
            approver_jwt,
            sys_id,
            key=f"mw01adj-reject-bad-{index}",
            decision="reject",
            comment=reason,
        )
        assert rejected_bad.status_code == 422, (reason, rejected_bad.text)
        assert rejected_bad.json()["code"] == "REJECT_REASON_REQUIRED"
        assert rejected_bad.json()["fields"][0]["field"] == "comment"

    # Submit-rejection/withdraw of own proposal is allowed with a reason.
    withdrawn = _decide(
        client,
        system_jwt,
        sys_id,
        key="mw01adj-self-withdraw",
        decision="reject",
        comment="Entered the wrong quantity; withdrawing to re-enter.",
    )
    assert withdrawn.status_code == 200, withdrawn.text
    assert withdrawn.json()["status"] == "rejected"
    with client.app.state.session_factory() as db:
        audit = db.scalar(
            select(AuditLog).where(
                AuditLog.entity_id == uuid.UUID(sys_id),
                AuditLog.action == "inventory.rejected",
            )
        )
        assert audit is not None
        assert str(audit.actor_user_id) == system_id
        assert audit.after["self_withdrawn"] is True
        assert "wrong quantity" in audit.after["comment"]
        assert audit.after["reason"] == (
            "Physical count correction confirmed by store"
        )
        assert audit.after["stock"]["on_hand"] == 6.0

    # Rejected increase restores the proposed figure (no retry/auto-post).
    restored = _availability(client, inventory_jwt, material["id"], location["id"])
    assert restored["on_hand"] == 6
    assert restored["proposed"] == 0

    # Decrease above stock: approval blocked NEGATIVE_STOCK_BLOCKED, no change.
    overdraw = _adjust(
        client,
        inventory_jwt,
        material["id"],
        location["id"],
        key="mw01adj-overdraw",
        quantity=20,
    )
    assert overdraw.status_code == 201, overdraw.text
    overdraw_id = overdraw.json()["id"]
    blocked = _decide(
        client, approver_jwt, overdraw_id, key="mw01adj-overdraw-approve"
    )
    assert blocked.status_code == 409, blocked.text
    assert blocked.json()["code"] == "NEGATIVE_STOCK_BLOCKED"
    assert "record_opening_stock" in blocked.json()["allowed_actions"]
    unchanged = _availability(client, inventory_jwt, material["id"], location["id"])
    assert unchanged["on_hand"] == 6
    assert unchanged["proposed"] == 20

    # Reject with a valid reason restores proposed and audits reason + stock.
    rejected = _decide(
        client,
        approver_jwt,
        overdraw_id,
        key="mw01adj-overdraw-reject",
        decision="reject",
        comment="Quantity exceeds the physical count; resubmit after recount.",
    )
    assert rejected.status_code == 200, rejected.text
    assert rejected.json()["status"] == "rejected"
    recovered = _availability(client, inventory_jwt, material["id"], location["id"])
    assert recovered["on_hand"] == 6
    assert recovered["proposed"] == 0

    with client.app.state.session_factory() as db:
        reject_audit = db.scalar(
            select(AuditLog).where(
                AuditLog.entity_id == uuid.UUID(overdraw_id),
                AuditLog.action == "inventory.rejected",
            )
        )
        assert reject_audit is not None
        assert str(reject_audit.actor_user_id) == approver_id
        assert reject_audit.before["stock"]["on_hand"] == 6.0
        assert reject_audit.before["stock"]["proposed"] == 20.0
        assert reject_audit.after["comment"] == (
            "Quantity exceeds the physical count; resubmit after recount."
        )
        assert reject_audit.after["stock"]["on_hand"] == 6.0
        assert reject_audit.after["stock"]["proposed"] == 0.0
        outbox = db.scalar(
            select(NotificationOutbox)
            .where(NotificationOutbox.template_key == "material_rejected")
            .order_by(NotificationOutbox.created_at.desc())
        )
        assert outbox is not None
        assert "physical count" in outbox.payload["reason"]

    # Approval note longer than 2000 is rejected by the schema; blank note ok.
    long_note = _adjust(
        client,
        inventory_jwt,
        material["id"],
        location["id"],
        key="mw01adj-long-note",
        direction="increase",
        quantity=1,
    )
    assert long_note.status_code == 201, long_note.text
    too_long = _decide(
        client,
        approver_jwt,
        long_note.json()["id"],
        key="mw01adj-long-note-approve",
        comment="x" * 2001,
    )
    assert too_long.status_code == 422, too_long.text
    blank_note = _decide(
        client,
        approver_jwt,
        long_note.json()["id"],
        key="mw01adj-blank-note-approve",
        comment="   ",
    )
    assert blank_note.status_code == 200, blank_note.text
    assert blank_note.json()["status"] == "approved"


def test_material_decisions_still_work_for_ticket_flow_with_distinct_approver(
    client, headers, approved_centre, mobile_headers, register_user
) -> None:
    """Regression: ticket proposals keep working and self-approval is blocked."""

    inventory_jwt, _ = _register_and_login(
        client,
        register_user,
        INVENTORY_PHONE,
        name="MW01 Adjust Ticket Inventory",
        roles=("inventory_user",),
        key="mw01adj-ticket-inventory",
    )
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="mw01adj-ticket"
    )
    material = _material(
        client, "MW01ADJ-TICKET-MAT", key="mw01adj-ticket-mat"
    )
    seed_stock(
        client,
        headers,
        mobile_headers,
        ticket["id"],
        material["id"],
        quantity=4,
        key="mw01adj-ticket-stock",
    )
    response = client.post(
        f"/v1/tickets/{ticket['id']}/materials",
        json={
            "material_id": material["id"],
            "transaction_type": "damaged",
            "quantity": 1,
            "reason": "Damaged in transit during visit",
        },
        headers={**mobile_headers, "Idempotency-Key": "mw01adj-ticket-damaged"},
    )
    assert response.status_code == 201, response.text
    txn_id = response.json()["id"]

    # The mobile submitter is denied self-approval if they try through a
    # role-bearing credential; the inventory user approves as second person.
    self_attempt = _decide(
        client,
        mobile_headers,
        txn_id,
        key="mw01adj-ticket-self",
        reviewer_phone="+919700000001",
    )
    assert self_attempt.status_code == 403, self_attempt.text

    approved = _decide(
        client,
        inventory_jwt,
        txn_id,
        key="mw01adj-ticket-approve",
    )
    assert approved.status_code == 200, approved.text
    assert approved.json()["status"] == "approved"

    # Reject reason remains mandatory for ticket movements too.
    second = client.post(
        f"/v1/tickets/{ticket['id']}/materials",
        json={
            "material_id": material["id"],
            "transaction_type": "used",
            "quantity": 1,
            "reason": "Used during the visit",
        },
        headers={**mobile_headers, "Idempotency-Key": "mw01adj-ticket-used"},
    )
    assert second.status_code == 201, second.text
    bad_reject = _decide(
        client,
        inventory_jwt,
        second.json()["id"],
        key="mw01adj-ticket-bad-reject",
        decision="reject",
        comment="No",
    )
    assert bad_reject.status_code == 422, bad_reject.text
    assert bad_reject.json()["code"] == "REJECT_REASON_REQUIRED"
