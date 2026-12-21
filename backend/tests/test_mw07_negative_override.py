"""MW-07: negative-stock override UX, separation of duties and exception policy.

Covers DEC-01/DEC-09:

* override role gate (user, workload and missing-actor paths);
* override reason trimmed 10–500 chars (schema + service), no mutation on 422;
* self-approval blocked for all identities; self-withdraw stays allowed;
* server re-check under lock with optional expected_projected -> STOCK_CHANGED;
* audit inventory.approved_with_override, ticket event payload, override
  notification recipients (active OVERRIDE_ROLES excluding actor and submitter);
* negative exception flag in availability/balances, holds blocked on negative
  on-hand, and clearing by a later positive adjustment (no auto-clear).
"""

from __future__ import annotations

import uuid

from sqlalchemy import select

from app.db.models import (
    AuditLog,
    InventoryHold,
    NotificationOutbox,
    TicketEvent,
    User,
)
from app.db.models.enums import UserStatus
from app.integrations.notifications.templates import render_template
from tests.conftest import ADMIN_PHONE
from tests.step5_support import add_material, in_progress_ticket
from tests.test_mw13_security import (
    _install_workload,
    _register_and_login,
    _workload_headers,
)

INV_A_PHONE = "+919700000450"
INV_B_PHONE = "+919700000451"
INV_SUSPENDED_PHONE = "+919700000452"
SYS_A_PHONE = "+919700000453"
SYS_B_PHONE = "+919700000454"
MDA_PHONE = "+919700000455"


def _users(client, register_user):
    users = {}
    for key, phone, roles in (
        ("inv_a", INV_A_PHONE, ("inventory_user",)),
        ("inv_b", INV_B_PHONE, ("inventory_user",)),
        ("inv_suspended", INV_SUSPENDED_PHONE, ("inventory_user",)),
        ("sys_a", SYS_A_PHONE, ("system_admin",)),
        ("sys_b", SYS_B_PHONE, ("system_admin",)),
        ("mda", MDA_PHONE, ("master_data_admin",)),
    ):
        headers, user_id = _register_and_login(
            client,
            register_user,
            phone,
            name=f"MW07 {key}",
            roles=roles,
            key=f"mw07-{key}",
        )
        users[key] = (headers, user_id)
    factory = client.app.state.session_factory
    with factory() as db:
        suspended = db.get(User, uuid.UUID(users["inv_suspended"][1]))
        assert suspended is not None
        suspended.status = UserStatus.SUSPENDED
        db.commit()
    return users


def _location(client, headers, code: str, *, key: str):
    response = client.post(
        "/v1/stock-locations",
        json={"code": code, "name": code, "kind": "stores"},
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _material(client, headers, code: str, location_id: str, *, key: str):
    response = client.post(
        "/v1/materials",
        json={
            "code": code,
            "name": code,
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
    quantity: float,
    *,
    key: str,
):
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


def _adjustment(
    client,
    headers,
    material_id: str,
    location_id: str,
    *,
    direction: str,
    quantity: float,
    key: str,
):
    response = client.post(
        "/v1/inventory/adjustments",
        json={
            "material_id": material_id,
            "location_id": location_id,
            "direction": direction,
            "quantity": quantity,
            "reason": "Physical count correction confirmed by store",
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
    allow_negative: bool = False,
    override_reason: str | None = None,
    expected_projected: float | None = None,
    include_override_reason: bool = True,
):
    body: dict[str, object] = {
        "decision": decision,
        "allow_negative": allow_negative,
    }
    if comment is not None:
        body["comment"] = comment
    if include_override_reason and override_reason is not None:
        body["override_reason"] = override_reason
    if expected_projected is not None:
        body["expected_projected"] = expected_projected
    return client.post(
        f"/v1/inventory/transactions/{transaction_id}/decision",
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


def _balance(client, headers, material_id: str) -> dict:
    response = client.get(
        "/v1/inventory/balances",
        params={"material_id": material_id, "include_zero": "true"},
        headers=headers,
    )
    assert response.status_code == 200, response.text
    return response.json()["items"][0]


def _seed_stock(client, users, *, code: str, quantity: float, suffix: str):
    inv_a = users["inv_a"][0]
    location = _location(client, inv_a, f"{code}-LOC", key=f"mw07-{suffix}-loc")
    material = _material(
        client,
        inv_a,
        code,
        location["id"],
        key=f"mw07-{suffix}-mat",
    )
    _opening(
        client,
        inv_a,
        material["id"],
        location["id"],
        quantity,
        key=f"mw07-{suffix}-open",
    )
    return location, material


def test_override_reason_bounds_role_gate_and_no_mutation(
    client, register_user
) -> None:
    _install_workload(client)
    users = _users(client, register_user)
    inv_a = users["inv_a"][0]
    inv_b, inv_b_id = users["inv_b"]
    mda = users["mda"][0]
    location, material = _seed_stock(
        client, users, code="MW07-BOUND", quantity=4, suffix="bound"
    )
    proposal = _adjustment(
        client,
        inv_a,
        material["id"],
        location["id"],
        direction="decrease",
        quantity=6,
        key="mw07-bound-adj",
    )
    txn_id = proposal["id"]

    # master_data_admin is an inventory role but not an OVERRIDE_ROLE.
    denied = _decide(
        client,
        mda,
        txn_id,
        key="mw07-bound-mda",
        allow_negative=True,
        override_reason="Emergency correction request",
    )
    assert denied.status_code == 403, denied.text
    assert denied.json()["code"] == "FORBIDDEN"
    assert "negative-stock overrides" in denied.json()["detail"]

    # Missing, blank, short and long override reasons are rejected by schema.
    cases = (
        (None, False),
        ("", True),
        ("   ", True),
        ("123456789", True),
        ("x" * 501, True),
    )
    for index, (reason, include) in enumerate(cases):
        bad = _decide(
            client,
            inv_b,
            txn_id,
            key=f"mw07-bound-bad-{index}",
            allow_negative=True,
            override_reason=reason,
            include_override_reason=include,
        )
        assert bad.status_code == 422, (reason, bad.text)
        body = bad.json()
        assert body["code"] == "VALIDATION_FAILED"
        assert any(
            field["field"] == "override_reason" for field in body["fields"]
        ), body

    # Workload caller without actor fails closed.
    missing_actor = _decide(
        client,
        _workload_headers(),
        txn_id,
        key="mw07-bound-noactor",
        allow_negative=True,
        override_reason="Emergency correction request",
    )
    assert missing_actor.status_code == 401, missing_actor.text
    assert missing_actor.json()["code"] == "ACTOR_REQUIRED"

    # Invalid attempts changed nothing.
    unchanged = client.get(
        f"/v1/inventory/transactions/{txn_id}", headers=inv_a
    )
    assert unchanged.status_code == 200, unchanged.text
    assert unchanged.json()["status"] == "proposed"
    assert _availability(client, inv_a, material["id"], location["id"])[
        "on_hand"
    ] == 4
    with client.app.state.session_factory() as db:
        assert (
            db.scalar(
                select(AuditLog).where(
                    AuditLog.action == "inventory.approved_with_override"
                )
            )
            is None
        )
        assert (
            db.scalar(
                select(NotificationOutbox).where(
                    NotificationOutbox.template_key
                    == "material_negative_override"
                )
            )
            is None
        )

    # 10-char trimmed reason succeeds through the workload actor.
    approved = _decide(
        client,
        _workload_headers(INV_B_PHONE),
        txn_id,
        key="mw07-bound-workload-ok",
        comment="Approved under escalation.",
        allow_negative=True,
        override_reason="  1234567890  ",
    )
    assert approved.status_code == 200, approved.text
    assert approved.json()["status"] == "approved"
    with client.app.state.session_factory() as db:
        audit = db.scalar(
            select(AuditLog).where(
                AuditLog.action == "inventory.approved_with_override",
                AuditLog.entity_id == uuid.UUID(txn_id),
            )
        )
        assert audit is not None
        assert audit.actor_user_id == uuid.UUID(inv_b_id)
        assert audit.after["override_reason"] == "1234567890"
        assert audit.after["projected_before"] == -2.0

    # 500-char override reason is accepted and stored trimmed.
    location2, material2 = _seed_stock(
        client, users, code="MW07-LONG", quantity=2, suffix="long"
    )
    proposal2 = _adjustment(
        client,
        inv_a,
        material2["id"],
        location2["id"],
        direction="decrease",
        quantity=4,
        key="mw07-long-adj",
    )
    long_reason = "r" * 500
    approved2 = _decide(
        client,
        inv_b,
        proposal2["id"],
        key="mw07-long-ok",
        allow_negative=True,
        override_reason=long_reason,
    )
    assert approved2.status_code == 200, approved2.text
    with client.app.state.session_factory() as db:
        audit2 = db.scalar(
            select(AuditLog).where(
                AuditLog.action == "inventory.approved_with_override",
                AuditLog.entity_id == uuid.UUID(proposal2["id"]),
            )
        )
        assert audit2 is not None
        assert audit2.after["override_reason"] == long_reason


def test_override_policy_audit_notifications_exception_holds_and_clearing(
    client, register_user
) -> None:
    users = _users(client, register_user)
    inv_a, inv_a_id = users["inv_a"]
    inv_b, inv_b_id = users["inv_b"]
    sys_a = users["sys_a"][0]
    sys_b = users["sys_b"][0]
    location, material = _seed_stock(
        client, users, code="MW07-POL", quantity=5, suffix="pol"
    )
    proposal = _adjustment(
        client,
        inv_a,
        material["id"],
        location["id"],
        direction="decrease",
        quantity=7,
        key="mw07-pol-adj",
    )
    txn_id = proposal["id"]
    reason = "  Emergency escalation approved  "
    approved = _decide(
        client,
        inv_b,
        txn_id,
        key="mw07-pol-approve",
        comment="Escalation checked.",
        allow_negative=True,
        override_reason=reason,
    )
    assert approved.status_code == 200, approved.text
    assert approved.json()["status"] == "approved"

    avail = _availability(client, inv_a, material["id"], location["id"])
    assert avail["on_hand"] == -2
    assert avail["negative_exception"] is True
    balance = _balance(client, inv_a, material["id"])
    assert balance["on_hand"] == -2
    assert balance["negative_exception"] is True

    with client.app.state.session_factory() as db:
        audit = db.scalar(
            select(AuditLog).where(
                AuditLog.action == "inventory.approved_with_override",
                AuditLog.entity_id == uuid.UUID(txn_id),
            )
        )
        assert audit is not None
        assert audit.actor_user_id == uuid.UUID(inv_b_id)
        assert audit.after["override_reason"] == "Emergency escalation approved"
        assert audit.after["projected_before"] == -2.0
        assert audit.after["status"] == "approved"
        assert (
            db.scalar(
                select(AuditLog).where(
                    AuditLog.action == "inventory.approved",
                    AuditLog.entity_id == uuid.UUID(txn_id),
                )
            )
            is None
        )

        override_rows = db.scalars(
            select(NotificationOutbox).where(
                NotificationOutbox.template_key == "material_negative_override"
            )
        ).all()
        # Active OVERRIDE_ROLES users excluding the acting approver (inv_b) and
        # submitter (inv_a); suspended override user and master_data_admin get
        # nothing.
        assert {row.phone for row in override_rows} == {
            SYS_A_PHONE,
            SYS_B_PHONE,
        }
        assert all(row.phone not in {INV_A_PHONE, INV_B_PHONE} for row in override_rows)
        assert all(
            row.phone != MDA_PHONE and row.phone != INV_SUSPENDED_PHONE
            for row in override_rows
        )
        for row in override_rows:
            assert row.payload["reason"] == "Emergency escalation approved"
            assert row.payload["material_code"] == "MW07-POL"
            assert row.payload["location"] == "MW07-POL-LOC"
            rendered = render_template(
                "material_negative_override", row.payload, None
            )
            assert "MW07-POL" in rendered
            assert "Emergency escalation approved" in rendered
        submitter_rows = db.scalars(
            select(NotificationOutbox).where(
                NotificationOutbox.template_key == "material_approved"
            )
        ).all()
        assert {row.phone for row in submitter_rows} == {INV_A_PHONE}

    # Holds cannot be created against a negative balance.
    hold = client.post(
        "/v1/inventory/holds",
        json={
            "material_id": material["id"],
            "location_id": location["id"],
            "quantity": 1,
            "source_type": "manual",
        },
        headers={**inv_b, "Idempotency-Key": "mw07-pol-hold"},
    )
    assert hold.status_code == 409, hold.text
    assert hold.json()["code"] == "NEGATIVE_STOCK_HOLD_BLOCKED"
    with client.app.state.session_factory() as db:
        assert (
            db.scalar(
                select(InventoryHold).where(
                    InventoryHold.material_id == uuid.UUID(material["id"])
                )
            )
            is None
        )

    # A later approved receipt/adjustment offsets the negative; no auto-clear.
    increase = _adjustment(
        client,
        inv_a,
        material["id"],
        location["id"],
        direction="increase",
        quantity=4,
        key="mw07-pol-increase",
    )
    cleared = _decide(
        client,
        inv_b,
        increase["id"],
        key="mw07-pol-clear",
        comment="Counted and cleared.",
        expected_projected=2,
    )
    assert cleared.status_code == 200, cleared.text
    avail_after = _availability(client, inv_a, material["id"], location["id"])
    assert avail_after["on_hand"] == 2
    assert avail_after["negative_exception"] is False
    assert _balance(client, inv_a, material["id"])["negative_exception"] is False

    allowed_hold = client.post(
        "/v1/inventory/holds",
        json={
            "material_id": material["id"],
            "location_id": location["id"],
            "quantity": 1,
            "source_type": "manual",
        },
        headers={**inv_b, "Idempotency-Key": "mw07-pol-hold-ok"},
    )
    assert allowed_hold.status_code == 201, allowed_hold.text


def test_expected_projected_recheck_and_double_submit(client, register_user) -> None:
    users = _users(client, register_user)
    inv_a = users["inv_a"][0]
    inv_b = users["inv_b"][0]
    location, material = _seed_stock(
        client, users, code="MW07-STALE", quantity=5, suffix="stale"
    )
    decrease = _adjustment(
        client,
        inv_a,
        material["id"],
        location["id"],
        direction="decrease",
        quantity=3,
        key="mw07-stale-dec",
    )
    increase = _adjustment(
        client,
        inv_a,
        material["id"],
        location["id"],
        direction="increase",
        quantity=10,
        key="mw07-stale-inc",
    )
    # Receipt approved after the page-load snapshot (expected_projected=2).
    first = _decide(
        client,
        inv_b,
        increase["id"],
        key="mw07-stale-inc-ok",
        expected_projected=15,
    )
    assert first.status_code == 200, first.text

    stale = _decide(
        client,
        inv_b,
        decrease["id"],
        key="mw07-stale-dec-stale",
        expected_projected=2,
    )
    assert stale.status_code == 409, stale.text
    body = stale.json()
    assert body["code"] == "STOCK_CHANGED"
    assert any(field["field"] == "expected_projected" for field in body["fields"])
    assert "12" in body["fields"][0]["message"]
    still = client.get(
        f"/v1/inventory/transactions/{decrease['id']}", headers=inv_a
    )
    assert still.status_code == 200, still.text
    assert still.json()["status"] == "proposed"
    assert _availability(client, inv_a, material["id"], location["id"])[
        "on_hand"
    ] == 15

    refreshed = _decide(
        client,
        inv_b,
        decrease["id"],
        key="mw07-stale-dec-ok",
        expected_projected=12,
    )
    assert refreshed.status_code == 200, refreshed.text
    assert refreshed.json()["status"] == "approved"
    assert _availability(client, inv_a, material["id"], location["id"])[
        "on_hand"
    ] == 12

    # Replay returns the same result; a new request sees already-decided.
    replay = _decide(
        client,
        inv_b,
        decrease["id"],
        key="mw07-stale-dec-ok",
        expected_projected=12,
    )
    assert replay.status_code == 200, replay.text
    assert replay.headers.get("Idempotent-Replay") == "true"
    already = _decide(
        client,
        inv_b,
        decrease["id"],
        key="mw07-stale-dec-second",
        expected_projected=12,
    )
    assert already.status_code == 409, already.text
    assert already.json()["code"] == "INVENTORY_TXN_ALREADY_DECIDED"

    # Reject ignores stale expected_projected and does not change stock.
    rejected_proposal = _adjustment(
        client,
        inv_a,
        material["id"],
        location["id"],
        direction="decrease",
        quantity=20,
        key="mw07-stale-reject-adj",
    )
    rejected = _decide(
        client,
        inv_b,
        rejected_proposal["id"],
        key="mw07-stale-reject",
        decision="reject",
        comment="Quantity is wrong for this count.",
        expected_projected=999,
    )
    assert rejected.status_code == 200, rejected.text
    assert rejected.json()["status"] == "rejected"
    assert _availability(client, inv_a, material["id"], location["id"])[
        "on_hand"
    ] == 12


def test_stale_projection_blocks_override_until_refresh(
    client, register_user
) -> None:
    users = _users(client, register_user)
    inv_a = users["inv_a"][0]
    inv_b = users["inv_b"][0]
    location, material = _seed_stock(
        client, users, code="MW07-STOV", quantity=1, suffix="stov"
    )
    negative = _adjustment(
        client,
        inv_a,
        material["id"],
        location["id"],
        direction="decrease",
        quantity=6,
        key="mw07-stov-dec",
    )
    increase = _adjustment(
        client,
        inv_a,
        material["id"],
        location["id"],
        direction="increase",
        quantity=10,
        key="mw07-stov-inc",
    )
    assert (
        _decide(
            client,
            inv_b,
            increase["id"],
            key="mw07-stov-inc-ok",
            expected_projected=11,
        ).status_code
        == 200
    )
    stale_override = _decide(
        client,
        inv_b,
        negative["id"],
        key="mw07-stov-stale",
        allow_negative=True,
        override_reason="Emergency issue approved by controller",
        expected_projected=-5,
    )
    assert stale_override.status_code == 409, stale_override.text
    assert stale_override.json()["code"] == "STOCK_CHANGED"
    assert _availability(client, inv_a, material["id"], location["id"])[
        "on_hand"
    ] == 11

    refreshed = _decide(
        client,
        inv_b,
        negative["id"],
        key="mw07-stov-ok",
        expected_projected=5,
    )
    assert refreshed.status_code == 200, refreshed.text
    assert refreshed.json()["status"] == "approved"
    assert _availability(client, inv_a, material["id"], location["id"])[
        "on_hand"
    ] == 5


def test_self_approval_blocked_for_user_and_workload_actors(
    client, register_user
) -> None:
    _install_workload(client)
    users = _users(client, register_user)
    inv_a = users["inv_a"][0]
    sys_a = users["sys_a"][0]
    location, material = _seed_stock(
        client, users, code="MW07-SELF", quantity=3, suffix="self"
    )
    proposal = _adjustment(
        client,
        inv_a,
        material["id"],
        location["id"],
        direction="decrease",
        quantity=1,
        key="mw07-self-inv-adj",
    )
    for key, headers in (
        ("user", inv_a),
        ("workload", _workload_headers(INV_A_PHONE)),
    ):
        own = _decide(
            client,
            headers,
            proposal["id"],
            key=f"mw07-self-inv-{key}",
            allow_negative=True,
            override_reason="Emergency issue approved by controller",
        )
        assert own.status_code == 409, (key, own.text)
        assert own.json()["code"] == "SELF_APPROVAL_FORBIDDEN"

    sys_proposal = _adjustment(
        client,
        sys_a,
        material["id"],
        location["id"],
        direction="decrease",
        quantity=1,
        key="mw07-self-sys-adj",
    )
    own_sys = _decide(
        client,
        _workload_headers(SYS_A_PHONE),
        sys_proposal["id"],
        key="mw07-self-sys-approve",
        expected_projected=2,
    )
    assert own_sys.status_code == 409, own_sys.text
    assert own_sys.json()["code"] == "SELF_APPROVAL_FORBIDDEN"

    withdraw = _decide(
        client,
        inv_a,
        proposal["id"],
        key="mw07-self-withdraw",
        decision="reject",
        comment="Withdrawing to correct the quantity.",
    )
    assert withdraw.status_code == 200, withdraw.text
    assert withdraw.json()["status"] == "rejected"
    with client.app.state.session_factory() as db:
        audit = db.scalar(
            select(AuditLog).where(
                AuditLog.action == "inventory.rejected",
                AuditLog.entity_id == uuid.UUID(proposal["id"]),
            )
        )
        assert audit is not None
        assert audit.after["self_withdrawn"] is True


def test_ticket_override_event_and_notifications(
    client, approved_centre, register_user, headers, mobile_headers
) -> None:
    users = _users(client, register_user)
    inv_a = users["inv_a"][0]
    inv_b = users["inv_b"][0]
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="mw07-tkt"
    )
    material = _material(
        client,
        inv_a,
        "MW07-TKT-MAT",
        _location(client, inv_a, "MW07-TKT-LOC", key="mw07-tkt-loc")["id"],
        key="mw07-tkt-mat",
    )
    proposed = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        transaction_type="used",
        quantity=2,
        key="mw07-tkt-used",
    )
    assert proposed.status_code == 201, proposed.text
    approved = _decide(
        client,
        inv_b,
        proposed.json()["id"],
        key="mw07-tkt-ok",
        allow_negative=True,
        override_reason="Emergency field repair confirmed by manager",
    )
    assert approved.status_code == 200, approved.text
    with client.app.state.session_factory() as db:
        event = db.scalar(
            select(TicketEvent).where(
                TicketEvent.ticket_id == uuid.UUID(ticket["id"]),
                TicketEvent.event_type == "ticket.material_approve",
            )
        )
        assert event is not None
        assert event.payload["override"] is True
        assert event.payload["override_reason"] == (
            "Emergency field repair confirmed by manager"
        )
        override_rows = db.scalars(
            select(NotificationOutbox).where(
                NotificationOutbox.template_key == "material_negative_override"
            )
        ).all()
        # Active override users except the actor (inv_b) and the ticket
        # submitter: inv_a, sys_a, sys_b and the approved_centre admin
        # (system_admin).
        assert {row.phone for row in override_rows} == {
            INV_A_PHONE,
            SYS_A_PHONE,
            SYS_B_PHONE,
            ADMIN_PHONE,
        }
        assert all(row.payload["ticket_id"] == ticket["id"] for row in override_rows)
