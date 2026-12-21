"""MW-17: mandatory reject/withdraw reasons and decision-comment persistence.

Covers DEC-09: reject/withdraw 10–500 chars (422 REJECT_REASON_REQUIRED),
approve note optional ≤2000, trimmed decision_comment persisted on the ledger
row, audit/ticket event/notification reason, template rendering, workload
resolved-actor enforcement and idempotent replay.
"""

from __future__ import annotations

import uuid
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, select

from app.db.models import (
    AuditLog,
    InventoryTransaction,
    Material,
    NotificationOutbox,
    TicketEvent,
)
from app.integrations.notifications.templates import render_template
from tests.step5_support import add_material, in_progress_ticket
from tests.test_mw13_security import (
    _install_workload,
    _register_and_login,
    _workload_headers,
)

INVENTORY_PHONE = "+919700000440"
APPROVER_PHONE = "+919700000441"
SYSTEM_PHONE = "+919700000442"


def _location(client, headers, code: str, *, key: str):
    response = client.post(
        "/v1/stock-locations",
        json={"code": code, "name": code, "kind": "stores"},
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _material(
    client, headers, code: str, *, key: str, location_id: str | None = None
):
    body: dict[str, object] = {"code": code, "name": code, "unit": "pcs"}
    if location_id:
        body["default_location_id"] = location_id
    response = client.post(
        "/v1/materials",
        json=body,
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _users(client, register_user):
    inventory_jwt, inventory_id = _register_and_login(
        client,
        register_user,
        INVENTORY_PHONE,
        name="MW17 Inventory",
        roles=("inventory_user",),
        key="mw17-inventory",
    )
    approver_jwt, approver_id = _register_and_login(
        client,
        register_user,
        APPROVER_PHONE,
        name="MW17 Approver",
        roles=("master_data_admin",),
        key="mw17-approver",
    )
    system_jwt, system_id = _register_and_login(
        client,
        register_user,
        SYSTEM_PHONE,
        name="MW17 System",
        roles=("system_admin",),
        key="mw17-system",
    )
    return {
        "inventory": (inventory_jwt, inventory_id),
        "approver": (approver_jwt, approver_id),
        "system": (system_jwt, system_id),
    }


def _opening(client, headers, material_id: str, location_id: str, *, key: str):
    response = client.post(
        "/v1/inventory/opening-stock",
        json={
            "material_id": material_id,
            "location_id": location_id,
            "quantity": 10,
            "condition": "new",
            "reason": "Opening stock at go-live",
        },
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _proposal(client, headers, material_id: str, location_id: str, *, key: str):
    response = client.post(
        "/v1/inventory/adjustments",
        json={
            "material_id": material_id,
            "location_id": location_id,
            "direction": "decrease",
            "quantity": 1,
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
    decision: str = "reject",
    comment: str | None = None,
):
    body: dict[str, object] = {"decision": decision}
    if comment is not None:
        body["comment"] = comment
    return client.post(
        f"/v1/inventory/transactions/{transaction_id}/decision",
        json=body,
        headers={**headers, "Idempotency-Key": key},
    )


def test_reject_reason_boundaries_persistence_audit_and_notification(
    client, approved_centre, register_user
) -> None:
    users = _users(client, register_user)
    inventory_jwt, _ = users["inventory"]
    approver_jwt, approver_id = users["approver"]
    system_jwt, _ = users["system"]
    location = _location(client, inventory_jwt, "MW17-LOC", key="mw17-loc")
    material = _material(
        client,
        inventory_jwt,
        "MW17-MAT",
        key="mw17-mat",
        location_id=location["id"],
    )
    _opening(client, inventory_jwt, material["id"], location["id"], key="mw17-open")

    proposal = _proposal(
        client, inventory_jwt, material["id"], location["id"], key="mw17-adj-1"
    )
    txn_id = proposal["id"]

    # Blank, whitespace, too short and too long reject reasons are rejected.
    for index, comment in enumerate((None, "", "   ", "123456789", "x" * 501)):
        bad = _decide(
            client,
            approver_jwt,
            txn_id,
            key=f"mw17-bad-{index}",
            comment=comment,
        )
        assert bad.status_code == 422, (comment, bad.text)
        body = bad.json()
        assert body["code"] == "REJECT_REASON_REQUIRED"
        assert body["fields"][0]["field"] == "comment"
        assert body["allowed_actions"] == ["enter_reject_reason"]

    unchanged = client.get(
        f"/v1/inventory/transactions/{txn_id}", headers=inventory_jwt
    )
    assert unchanged.status_code == 200, unchanged.text
    assert unchanged.json()["status"] == "proposed"
    assert unchanged.json()["decision_comment"] is None
    with client.app.state.session_factory() as db:
        assert (
            db.scalar(
                select(AuditLog).where(AuditLog.action == "inventory.rejected")
            )
            is None
        )
        assert (
            db.scalar(
                select(NotificationOutbox).where(
                    NotificationOutbox.template_key == "material_rejected"
                )
            )
            is None
        )

    # Valid reason is trimmed, persisted, audited and sent in the notification.
    rejected = _decide(
        client,
        approver_jwt,
        txn_id,
        key="mw17-reject-ok",
        comment="  Wrong quantity counted  ",
    )
    assert rejected.status_code == 200, rejected.text
    body = rejected.json()
    assert body["status"] == "rejected"
    assert body["decision_comment"] == "Wrong quantity counted"

    with client.app.state.session_factory() as db:
        row = db.get(InventoryTransaction, uuid.UUID(txn_id))
        assert row is not None
        assert row.decision_comment == "Wrong quantity counted"
        assert str(row.approved_by) == approver_id
        audit = db.scalar(
            select(AuditLog).where(
                AuditLog.entity_id == uuid.UUID(txn_id),
                AuditLog.action == "inventory.rejected",
            )
        )
        assert audit is not None
        assert audit.after["comment"] == "Wrong quantity counted"
        assert audit.after["reason"] == "Physical count correction confirmed by store"
        outbox = db.scalar(
            select(NotificationOutbox).where(
                NotificationOutbox.template_key == "material_rejected"
            )
        )
        assert outbox is not None
        assert outbox.payload["reason"] == "Wrong quantity counted"
        assert outbox.payload["transaction_id"] == txn_id

    # Idempotent replay returns the same rejected result without duplicates.
    replay = _decide(
        client,
        approver_jwt,
        txn_id,
        key="mw17-reject-ok",
        comment="  Wrong quantity counted  ",
    )
    assert replay.status_code == 200, replay.text
    assert replay.headers.get("Idempotent-Replay") == "true"
    assert replay.json()["decision_comment"] == "Wrong quantity counted"
    with client.app.state.session_factory() as db:
        assert (
            len(
                db.scalars(
                    select(AuditLog).where(AuditLog.action == "inventory.rejected")
                ).all()
            )
            == 1
        )
        assert (
            len(
                db.scalars(
                    select(NotificationOutbox).where(
                        NotificationOutbox.template_key == "material_rejected"
                    )
                ).all()
            )
            == 1
        )

    # 10 and 500 char boundary reasons are accepted and persisted.
    for index, reason in enumerate(("1234567890", "r" * 500)):
        proposal_i = _proposal(
            client,
            inventory_jwt,
            material["id"],
            location["id"],
            key=f"mw17-adj-bound-{index}",
        )
        decided = _decide(
            client,
            system_jwt,
            proposal_i["id"],
            key=f"mw17-reject-bound-{index}",
            comment=reason,
        )
        assert decided.status_code == 200, decided.text
        assert decided.json()["decision_comment"] == reason

    # Submitter self-withdraw uses the same mandatory reason and persists it.
    own = _proposal(
        client, inventory_jwt, material["id"], location["id"], key="mw17-adj-own"
    )
    own_bad = _decide(
        client, inventory_jwt, own["id"], key="mw17-own-bad", comment="short"
    )
    assert own_bad.status_code == 422, own_bad.text
    own_ok = _decide(
        client,
        inventory_jwt,
        own["id"],
        key="mw17-own-ok",
        comment="Entered the wrong quantity; withdrawing to re-enter.",
    )
    assert own_ok.status_code == 200, own_ok.text
    assert own_ok.json()["decision_comment"] == (
        "Entered the wrong quantity; withdrawing to re-enter."
    )
    with client.app.state.session_factory() as db:
        audit = db.scalar(
            select(AuditLog).where(
                AuditLog.entity_id == uuid.UUID(own["id"]),
                AuditLog.action == "inventory.rejected",
            )
        )
        assert audit is not None
        assert audit.after["self_withdrawn"] is True


def test_approve_note_optional_trimmed_and_bounded(
    client, approved_centre, register_user
) -> None:
    users = _users(client, register_user)
    inventory_jwt, _ = users["inventory"]
    approver_jwt, _ = users["approver"]
    location = _location(client, inventory_jwt, "MW17-APP-LOC", key="mw17-app-loc")
    material = _material(
        client,
        inventory_jwt,
        "MW17-APP-MAT",
        key="mw17-app-mat",
        location_id=location["id"],
    )
    _opening(client, inventory_jwt, material["id"], location["id"], key="mw17-app-open")

    blank = _proposal(
        client, inventory_jwt, material["id"], location["id"], key="mw17-app-1"
    )
    blank_ok = _decide(
        client, approver_jwt, blank["id"], key="mw17-app-1-ok", decision="approve"
    )
    assert blank_ok.status_code == 200, blank_ok.text
    assert blank_ok.json()["decision_comment"] is None

    trimmed = _proposal(
        client, inventory_jwt, material["id"], location["id"], key="mw17-app-2"
    )
    trimmed_ok = _decide(
        client,
        approver_jwt,
        trimmed["id"],
        key="mw17-app-2-ok",
        decision="approve",
        comment="  Checked against the stock sheet.  ",
    )
    assert trimmed_ok.status_code == 200, trimmed_ok.text
    assert trimmed_ok.json()["decision_comment"] == "Checked against the stock sheet."

    long_ok = _proposal(
        client, inventory_jwt, material["id"], location["id"], key="mw17-app-3"
    )
    max_note = "n" * 2000
    long_decision = _decide(
        client,
        approver_jwt,
        long_ok["id"],
        key="mw17-app-3-ok",
        decision="approve",
        comment=max_note,
    )
    assert long_decision.status_code == 200, long_decision.text
    assert long_decision.json()["decision_comment"] == max_note

    too_long = _proposal(
        client, inventory_jwt, material["id"], location["id"], key="mw17-app-4"
    )
    too_long_resp = _decide(
        client,
        approver_jwt,
        too_long["id"],
        key="mw17-app-4-ok",
        decision="approve",
        comment="n" * 2001,
    )
    assert too_long_resp.status_code == 422, too_long_resp.text
    assert too_long_resp.json()["code"] == "VALIDATION_FAILED"


def test_ticket_material_reject_reason_event_and_template(
    client, approved_centre, register_user, headers, mobile_headers
) -> None:
    users = _users(client, register_user)
    inventory_jwt, _ = users["inventory"]
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="mw17-ticket"
    )
    material = _material(client, inventory_jwt, "MW17-TKT-MAT", key="mw17-tkt-mat")
    proposed = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        transaction_type="damaged",
        quantity=1,
        key="mw17-tkt-damaged",
    )
    assert proposed.status_code == 201, proposed.text
    txn_id = proposed.json()["id"]

    bad = _decide(
        client,
        inventory_jwt,
        txn_id,
        key="mw17-tkt-bad",
        comment="   ",
    )
    assert bad.status_code == 422, bad.text
    assert bad.json()["code"] == "REJECT_REASON_REQUIRED"

    rejected = _decide(
        client,
        inventory_jwt,
        txn_id,
        key="mw17-tkt-ok",
        comment="Damage was not confirmed during the visit.",
    )
    assert rejected.status_code == 200, rejected.text
    assert rejected.json()["decision_comment"] == (
        "Damage was not confirmed during the visit."
    )
    with client.app.state.session_factory() as db:
        event = db.scalar(
            select(TicketEvent).where(
                TicketEvent.ticket_id == uuid.UUID(ticket["id"]),
                TicketEvent.event_type == "ticket.material_reject",
            )
        )
        assert event is not None
        assert event.comment == "Damage was not confirmed during the visit."
        outbox = db.scalar(
            select(NotificationOutbox)
            .where(NotificationOutbox.template_key == "material_rejected")
            .order_by(NotificationOutbox.created_at.desc())
        )
        assert outbox is not None
        assert outbox.payload["reason"] == (
            "Damage was not confirmed during the visit."
        )

    rendered = render_template(
        "material_rejected",
        {"reason": "Damage was not confirmed during the visit."},
        None,
    )
    assert rendered == (
        "Anita Medical: your material request was rejected: "
        "Damage was not confirmed during the visit."
    )
    literal = render_template("material_rejected", {"reason": "{not_a_placeholder}"}, None)
    assert "{not_a_placeholder}" in literal


def test_workload_actor_same_reject_validation_and_legacy_null(
    client, approved_centre, register_user
) -> None:
    _install_workload(client)
    users = _users(client, register_user)
    inventory_jwt, _ = users["inventory"]
    location = _location(client, inventory_jwt, "MW17-WL-LOC", key="mw17-wl-loc")
    material = _material(
        client,
        inventory_jwt,
        "MW17-WL-MAT",
        key="mw17-wl-mat",
        location_id=location["id"],
    )
    _opening(client, inventory_jwt, material["id"], location["id"], key="mw17-wl-open")
    proposal = _proposal(
        client, inventory_jwt, material["id"], location["id"], key="mw17-wl-adj"
    )
    txn_id = proposal["id"]

    missing_actor = client.post(
        f"/v1/inventory/transactions/{txn_id}/decision",
        json={"decision": "reject", "comment": "Valid reject reason text."},
        headers={**_workload_headers(), "Idempotency-Key": "mw17-wl-noactor"},
    )
    assert missing_actor.status_code == 401, missing_actor.text

    workload_bad = _decide(
        client,
        _workload_headers(APPROVER_PHONE),
        txn_id,
        key="mw17-wl-bad",
        comment="short",
    )
    assert workload_bad.status_code == 422, workload_bad.text
    assert workload_bad.json()["code"] == "REJECT_REASON_REQUIRED"

    workload_ok = _decide(
        client,
        _workload_headers(APPROVER_PHONE),
        txn_id,
        key="mw17-wl-ok",
        comment="Rejected through workload actor.",
    )
    assert workload_ok.status_code == 200, workload_ok.text
    assert workload_ok.json()["decision_comment"] == (
        "Rejected through workload actor."
    )

    # Historical rejected rows keep decision_comment NULL (legacy display).
    with client.app.state.session_factory() as db:
        row = db.get(InventoryTransaction, uuid.UUID(txn_id))
        assert row is not None
        row.decision_comment = None
        db.commit()
    legacy = client.get(
        f"/v1/inventory/transactions/{txn_id}", headers=inventory_jwt
    )
    assert legacy.status_code == 200, legacy.text
    assert legacy.json()["decision_comment"] is None
    assert legacy.json()["status"] == "rejected"


BACKEND_DIR = Path(__file__).resolve().parents[1]


def test_migration_0031_adds_and_drops_decision_comment(
    tmp_path, monkeypatch
) -> None:
    db_path = tmp_path / "migration-0031.db"
    url = f"sqlite:///{db_path}"
    monkeypatch.setenv("DATABASE_URL", url)
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_DIR / "migrations"))
    config.set_main_option("prepend_sys_path", str(BACKEND_DIR))
    config.set_main_option("sqlalchemy.url", url)
    command.upgrade(config, "0030")
    engine = create_engine(url)
    try:
        before = {
            column["name"]
            for column in inspect(engine).get_columns("inventory_transactions")
        }
        assert "decision_comment" not in before

        command.upgrade(config, "head")
        after = {
            column["name"]: column
            for column in inspect(engine).get_columns("inventory_transactions")
        }
        assert "decision_comment" in after
        assert after["decision_comment"]["nullable"] is True

        command.downgrade(config, "0030")
        downgraded = {
            column["name"]
            for column in inspect(engine).get_columns("inventory_transactions")
        }
        assert "decision_comment" not in downgraded
    finally:
        engine.dispose()
