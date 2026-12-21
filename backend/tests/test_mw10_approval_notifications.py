"""MW-10 / DEC-08: approval notification routing, pending summary and SLA jobs.

Covers:

* proposal notifications route to active INVENTORY_ROLES excluding submitter
  (never material_pending_approval to submitter; submitter gets a receipt);
* override-required proposals route only to active OVERRIDE_ROLES excluding
  submitter; master_data_admin is excluded from override requests but receives
  normal requests;
* fallback to active system_admin when no other eligible approver exists;
* no-other-approver case sets no_approver_available + audit, and surfaces in
  pending-summary;
* pending-summary exact counts (including override/no-approver counts), role
  gates and actor fail-closed (including >100 existing coverage);
* reminder (4 business hours) and escalation (24 business hours) jobs with
  Asia/Kolkata Mon–Fri 09:00–18:00 business calendar, dedupe, idempotent rerun;
* decision notifications to submitter with recipient/dedupe fields, idempotent
  decision retry, override notice recipient fields, no approver spam and
  dispatch skipping stale approval rows after decision;
* phone-less recipient records failed outbox row + audit without blocking the
  proposal or pending badge;
* migration 0036 upgrade/downgrade + business-hours arithmetic.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from decimal import Decimal

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, select

from app.db.models import (
    AuditLog,
    InventoryTransaction,
    Material,
    NotificationOutbox,
    Role,
    StockLocation,
    Ticket,
    User,
    UserRole,
)
from app.db.models.enums import (
    InventoryTxnStatus,
    NotificationStatus,
    UserStatus,
)
from app.integrations.notifications.templates import render_template
from app.services import inventory as inventory_service
from app.services.inventory import business_hours_between
from app.services.notifications import LogNotificationProvider, dispatch_pending
from tests.conftest import ADMIN_PHONE, MOBILE_PHONE
from tests.step5_support import add_material, in_progress_ticket
from tests.test_mw13_security import (
    _install_workload,
    _register_and_login,
    _workload_headers,
)

INV1_PHONE = "+919700000490"
INV2_PHONE = "+919700000491"
MDA_PHONE = "+919700000492"
SYS1_PHONE = "+919700000493"
SYS2_PHONE = "+919700000494"
SOLE_ADMIN_PHONE = "+919700000495"
WEB_PHONE = "+919700000496"
BACKEND_DIR = __import__("pathlib").Path(__file__).resolve().parents[1]


def _users(client, register_user):
    users = {}
    for key, phone, roles in (
        ("inv1", INV1_PHONE, ("inventory_user",)),
        ("inv2", INV2_PHONE, ("inventory_user",)),
        ("mda", MDA_PHONE, ("master_data_admin",)),
        ("sys1", SYS1_PHONE, ("system_admin",)),
        ("sys2", SYS2_PHONE, ("system_admin",)),
    ):
        headers, user_id = _register_and_login(
            client,
            register_user,
            phone,
            name=f"MW10 {key}",
            roles=roles,
            key=f"mw10-{key}",
        )
        users[key] = (headers, user_id)
    return users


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
    key: str,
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


def _opening(client, headers, material_id: str, location_id: str, qty: float, *, key: str):
    response = client.post(
        "/v1/inventory/opening-stock",
        json={
            "material_id": material_id,
            "location_id": location_id,
            "quantity": qty,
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
    qty: float,
    key: str,
):
    response = client.post(
        "/v1/inventory/adjustments",
        json={
            "material_id": material_id,
            "location_id": location_id,
            "direction": direction,
            "quantity": qty,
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
):
    body: dict[str, object] = {
        "decision": decision,
        "allow_negative": allow_negative,
    }
    if comment is not None:
        body["comment"] = comment
    if override_reason is not None:
        body["override_reason"] = override_reason
    return client.post(
        f"/v1/inventory/transactions/{transaction_id}/decision",
        json=body,
        headers={**headers, "Idempotency-Key": key},
    )


def _outbox_for(db, transaction_id: str, event: str | None = None):
    rows = db.scalars(
        select(NotificationOutbox).where(
            NotificationOutbox.dedupe_key.like(f"%:{transaction_id}:%")
        )
    ).all()
    return [row for row in rows if event is None or row.event == event]


def _user_id(client, phone: str) -> str:
    factory = client.app.state.session_factory
    with factory() as db:
        user = db.scalar(select(User).where(User.phone == phone))
        assert user is not None
        return str(user.id)


def _user_id_by_phone(client, phone: str) -> uuid.UUID:
    return uuid.UUID(_user_id(client, phone))


def test_normal_proposal_routes_to_inventory_roles_and_receipt_to_submitter(
    client, headers, approved_centre, mobile_headers, register_user
) -> None:
    users = _users(client, register_user)
    admin_id = _user_id_by_phone(client, ADMIN_PHONE)
    submitter_id = _user_id_by_phone(client, MOBILE_PHONE)
    location = _location(client, headers, "MW10-NORM-LOC", key="mw10-norm-loc")
    material = _material(
        client, headers, "MW10-NORM-MAT", location_id=location["id"], key="mw10-norm-mat"
    )
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="mw10-normal"
    )
    response = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        transaction_type="returned",
        quantity=2,
        key="mw10-normal-mat",
    )
    assert response.status_code == 201, response.text
    body = response.json()
    txn_id = body["id"]
    assert body["override_required"] is False
    assert body["no_approver_available"] is False

    factory = client.app.state.session_factory
    with factory() as db:
        approval_rows = db.scalars(
            select(NotificationOutbox).where(
                NotificationOutbox.event == "material_pending_approval"
            )
        ).all()
        assert len(approval_rows) == 6
        expected_ids = {
            uuid.UUID(users[key][1])
            for key in ("inv1", "inv2", "mda", "sys1", "sys2")
        } | {admin_id}
        assert {row.recipient_user_id for row in approval_rows} == expected_ids
        assert submitter_id not in {row.recipient_user_id for row in approval_rows}
        assert all(row.phone and row.recipient_phone == row.phone for row in approval_rows)
        assert all(row.template_key == "material_pending_approval" for row in approval_rows)
        assert all(
            row.dedupe_key
            == f"material_pending_approval:{txn_id}:{row.recipient_user_id}"
            for row in approval_rows
        )
        assert all(row.payload["transaction_id"] == txn_id for row in approval_rows)
        assert all(row.payload["override_required"] is False for row in approval_rows)
        for row in approval_rows:
            rendered = render_template(row.template_key, row.payload, None)
            assert "MW10-NORM-MAT" in rendered
            assert ticket["code"] in rendered
            assert "needs approval" in rendered

        receipts = db.scalars(
            select(NotificationOutbox).where(
                NotificationOutbox.event == "material_proposal_submitted"
            )
        ).all()
        assert len(receipts) == 1
        receipt = receipts[0]
        assert receipt.recipient_user_id == submitter_id
        assert receipt.phone == MOBILE_PHONE
        assert receipt.template_key == "material_proposal_submitted"
        assert receipt.payload["transaction_id"] == txn_id
        rendered = render_template(receipt.template_key, receipt.payload, None)
        assert "submitted for approval" in rendered
        assert "MW10-NORM-MAT" in rendered
        # Submitter never receives the approver request template.
        assert db.scalar(
            select(NotificationOutbox).where(
                NotificationOutbox.recipient_user_id == submitter_id,
                NotificationOutbox.template_key == "material_pending_approval",
            )
        ) is None

    # Idempotent retry with the same key creates no duplicate rows.
    replay = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        transaction_type="returned",
        quantity=2,
        key="mw10-normal-mat",
    )
    assert replay.status_code == 201, replay.text
    assert replay.json()["id"] == txn_id
    with factory() as db:
        assert len(
            db.scalars(
                select(NotificationOutbox).where(
                    NotificationOutbox.dedupe_key.like(f"%:{txn_id}:%")
                )
            ).all()
        ) == 7


def test_no_other_approver_sets_flag_audits_and_surfaces_in_summary(
    client, headers, approved_centre, register_user
) -> None:
    # approved_centre gives the shared admin system_admin+master_data_admin.
    location = _location(client, headers, "MW10-SOLE-LOC", key="mw10-sole-loc")
    material = _material(
        client, headers, "MW10-SOLE-MAT", location_id=location["id"], key="mw10-sole-mat"
    )
    sole_headers, sole_id = _register_and_login(
        client,
        register_user,
        SOLE_ADMIN_PHONE,
        name="MW10 Sole Admin",
        roles=("system_admin",),
        key="mw10-sole",
    )
    factory = client.app.state.session_factory
    with factory() as db:
        admin = db.scalar(select(User).where(User.phone == ADMIN_PHONE))
        assert admin is not None
        admin.status = UserStatus.SUSPENDED
        db.commit()

    ticket = in_progress_ticket(
        client,
        sole_headers,
        approved_centre["id"],
        sole_headers,
        key="mw10-sole-ticket",
    )
    response = add_material(
        client,
        sole_headers,
        ticket["id"],
        material["id"],
        transaction_type="returned",
        quantity=1,
        key="mw10-sole-material",
    )
    assert response.status_code == 201, response.text
    body = response.json()
    txn_id = body["id"]
    assert body["no_approver_available"] is True
    assert body["override_required"] is False

    with factory() as db:
        assert (
            db.scalars(
                select(NotificationOutbox).where(
                    NotificationOutbox.event == "material_pending_approval"
                )
            ).all()
            == []
        )
        receipt = db.scalar(
            select(NotificationOutbox).where(
                NotificationOutbox.event == "material_proposal_submitted"
            )
        )
        assert receipt is not None
        assert receipt.recipient_user_id == uuid.UUID(sole_id)
        audit = db.scalar(
            select(AuditLog).where(
                AuditLog.action == "inventory.pending_no_approver",
                AuditLog.entity_id == uuid.UUID(txn_id),
            )
        )
        assert audit is not None
        assert "No other approver available" in audit.after["message"]
        assert audit.after["override_required"] is False

    summary = client.get("/v1/inventory/pending-summary", headers=sole_headers)
    assert summary.status_code == 200, summary.text
    assert summary.json() == {
        "pending_count": 1,
        "oldest_age_minutes": summary.json()["oldest_age_minutes"],
        "override_pending_count": 0,
        "no_approver_pending_count": 1,
    }
    # Other inventory roles still see the count even though no approver notice
    # could be created for this particular admin-only submitter.
    assert summary.json()["pending_count"] == 1


def test_override_required_routes_only_to_override_roles_and_normal_to_inventory(
    client, headers, approved_centre, mobile_headers, register_user
) -> None:
    _install_workload(client)
    users = _users(client, register_user)
    web_headers, _ = _register_and_login(
        client,
        register_user,
        WEB_PHONE,
        name="MW10 Web",
        roles=("website_admin",),
        key="mw10-web",
    )
    admin_id = _user_id_by_phone(client, ADMIN_PHONE)
    location = _location(client, headers, "MW10-OVR-LOC", key="mw10-ovr-loc")
    override_material = _material(
        client, headers, "MW10-OVR-MAT", location_id=location["id"], key="mw10-ovr-mat"
    )
    normal_material = _material(
        client, headers, "MW10-NORM2-MAT", location_id=location["id"], key="mw10-norm2-mat"
    )
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="mw10-ovr-ticket"
    )
    override_response = add_material(
        client,
        mobile_headers,
        ticket["id"],
        override_material["id"],
        transaction_type="used",
        quantity=1,
        key="mw10-ovr-used",
    )
    assert override_response.status_code == 201, override_response.text
    override_txn = override_response.json()
    assert override_txn["override_required"] is True
    assert override_txn["no_approver_available"] is False

    normal_response = add_material(
        client,
        mobile_headers,
        ticket["id"],
        normal_material["id"],
        transaction_type="returned",
        quantity=1,
        key="mw10-ovr-normal",
    )
    assert normal_response.status_code == 201, normal_response.text
    normal_txn = normal_response.json()
    assert normal_txn["override_required"] is False

    factory = client.app.state.session_factory
    with factory() as db:
        override_rows = _outbox_for(db, override_txn["id"], "material_pending_approval")
        override_ids = {row.recipient_user_id for row in override_rows}
        expected_override = {
            uuid.UUID(users[key][1]) for key in ("inv1", "inv2", "sys1", "sys2")
        } | {admin_id}
        assert override_ids == expected_override
        assert uuid.UUID(users["mda"][1]) not in override_ids
        assert all(row.phone != MDA_PHONE for row in override_rows)
        assert all(row.payload["override_required"] is True for row in override_rows)

        normal_rows = _outbox_for(db, normal_txn["id"], "material_pending_approval")
        normal_ids = {row.recipient_user_id for row in normal_rows}
        expected_normal = {
            uuid.UUID(users[key][1])
            for key in ("inv1", "inv2", "mda", "sys1", "sys2")
        } | {admin_id}
        assert normal_ids == expected_normal
        assert MDA_PHONE in {row.phone for row in normal_rows}
        assert all(row.payload["override_required"] is False for row in normal_rows)

    inv1 = users["inv1"][0]
    summary = client.get("/v1/inventory/pending-summary", headers=inv1)
    assert summary.status_code == 200, summary.text
    body = summary.json()
    assert body["pending_count"] == 2
    assert body["override_pending_count"] == 1
    assert body["no_approver_pending_count"] == 0

    # Role negative: field/website forbidden; master_data_admin allowed;
    # workload without actor rejected (MW-13).
    assert client.get("/v1/inventory/pending-summary", headers=mobile_headers).status_code == 403
    assert client.get("/v1/inventory/pending-summary", headers=web_headers).status_code == 403
    assert client.get("/v1/inventory/pending-summary", headers=users["mda"][0]).status_code == 200
    missing = client.get(
        "/v1/inventory/pending-summary", headers=_workload_headers()
    )
    assert missing.status_code == 401
    assert missing.json()["code"] == "ACTOR_REQUIRED"


def test_reminder_escalation_business_hours_dedupe_and_decision_cancellation(
    client, headers, approved_centre, register_user
) -> None:
    users = _users(client, register_user)
    inv1 = users["inv1"][0]
    inv2 = users["inv2"][0]
    settings = client.app.state.settings
    settings.org_timezone = "Asia/Kolkata"
    settings.inventory_business_day_start = 9
    settings.inventory_business_day_end = 18
    settings.inventory_business_days = "mon,tue,wed,thu,fri"
    settings.inventory_approval_reminder_hours = 4
    settings.inventory_approval_escalation_hours = 24
    location = _location(client, inv1, "MW10-SLA-LOC", key="mw10-sla-loc")
    material = _material(
        client, inv1, "MW10-SLA-MAT", location_id=location["id"], key="mw10-sla-mat"
    )
    _opening(client, inv1, material["id"], location["id"], 5, key="mw10-sla-open")
    proposal = _adjustment(
        client,
        inv1,
        material["id"],
        location["id"],
        direction="decrease",
        qty=1,
        key="mw10-sla-adj",
    )
    txn_id = proposal["id"]
    assert proposal["override_required"] is False
    created_at = datetime(2026, 12, 21, 3, 30, tzinfo=timezone.utc)  # Mon 09:00 IST
    factory = client.app.state.session_factory
    with factory() as db:
        txn = db.get(InventoryTransaction, uuid.UUID(txn_id))
        assert txn is not None
        txn.created_at = created_at
        db.commit()

    def run_job(now: datetime):
        with factory() as db:
            return inventory_service.process_inventory_approval_reminders(
                db, now=now, settings=settings
            )

    # 3h59m elapsed: nothing due.
    assert run_job(datetime(2026, 12, 21, 7, 29, tzinfo=timezone.utc)) == {
        "reminders_enqueued": 0,
        "escalations_enqueued": 0,
    }
    # 4h elapsed: one reminder per active INVENTORY_ROLES excluding submitter.
    first = run_job(datetime(2026, 12, 21, 7, 30, tzinfo=timezone.utc))
    assert first == {"reminders_enqueued": 5, "escalations_enqueued": 0}
    # Repeated run at the same/later time does not duplicate.
    assert run_job(datetime(2026, 12, 21, 7, 31, tzinfo=timezone.utc)) == {
        "reminders_enqueued": 0,
        "escalations_enqueued": 0,
    }
    admin_id = _user_id_by_phone(client, ADMIN_PHONE)
    submitter_id = uuid.UUID(users["inv1"][1])
    with factory() as db:
        reminders = _outbox_for(db, txn_id, "material_approval_reminder")
        expected_reminder_ids = {
            uuid.UUID(users[key][1])
            for key in ("inv2", "mda", "sys1", "sys2")
        } | {admin_id}
        assert {row.recipient_user_id for row in reminders} == expected_reminder_ids
        assert submitter_id not in {row.recipient_user_id for row in reminders}
        assert all(row.template_key == "material_approval_reminder" for row in reminders)
        assert all(
            row.dedupe_key
            == f"material_approval_reminder:{txn_id}:{row.recipient_user_id}"
            for row in reminders
        )
        rendered = render_template(
            reminders[0].template_key, reminders[0].payload, None
        )
        assert "reminder" in rendered.lower()
        assert "MW10-SLA-MAT" in rendered

    # Tue 09:00 IST = 9 business hours (Mon 9 + 0): no escalation yet, no dup.
    assert run_job(datetime(2026, 12, 22, 3, 30, tzinfo=timezone.utc)) == {
        "reminders_enqueued": 0,
        "escalations_enqueued": 0,
    }
    # Wed 14:59 IST = 23h59m business hours: still not escalated.
    assert run_job(datetime(2026, 12, 23, 9, 29, tzinfo=timezone.utc)) == {
        "reminders_enqueued": 0,
        "escalations_enqueued": 0,
    }
    # Wed 15:00 IST = 24 business hours: escalation to active system admins.
    escalated = run_job(datetime(2026, 12, 23, 9, 30, tzinfo=timezone.utc))
    assert escalated == {"reminders_enqueued": 0, "escalations_enqueued": 3}
    assert run_job(datetime(2026, 12, 23, 9, 31, tzinfo=timezone.utc)) == {
        "reminders_enqueued": 0,
        "escalations_enqueued": 0,
    }
    with factory() as db:
        escalations = _outbox_for(db, txn_id, "material_approval_escalation")
        expected_escalation_ids = {
            uuid.UUID(users[key][1]) for key in ("sys1", "sys2")
        } | {admin_id}
        assert {row.recipient_user_id for row in escalations} == expected_escalation_ids
        assert all(row.template_key == "material_approval_escalation" for row in escalations)
        assert all(row.payload["hours"] == 24.0 for row in escalations)
        assert all(row.payload["override_required"] is False for row in escalations)
        assert MDA_PHONE not in {row.phone for row in escalations}

    # Decision cancels pending approval/reminder/escalation rows and stops job.
    approved = _decide(client, inv2, txn_id, key="mw10-sla-approve")
    assert approved.status_code == 200, approved.text
    with factory() as db:
        gated = [
            row
            for row in _outbox_for(db, txn_id)
            if row.event
            in {
                "material_pending_approval",
                "material_approval_reminder",
                "material_approval_escalation",
            }
        ]
        assert gated
        assert all(row.status == NotificationStatus.FAILED for row in gated)
        assert all(row.last_error_code == "TRANSACTION_DECIDED" for row in gated)
        approved_rows = _outbox_for(db, txn_id, "material_approved")
        assert len(approved_rows) == 1
        assert approved_rows[0].recipient_user_id == submitter_id
    assert run_job(datetime(2026, 12, 24, 9, 30, tzinfo=timezone.utc)) == {
        "reminders_enqueued": 0,
        "escalations_enqueued": 0,
    }

    # Dispatcher also skips a stale gated row if it somehow remains pending.
    with factory() as db:
        stale = _outbox_for(db, txn_id, "material_approval_reminder")[0]
        stale.status = NotificationStatus.PENDING
        stale.last_error_code = None
        stale_id = stale.id
        db.commit()
        sink: list[dict] = []
        dispatch_pending(db, LogNotificationProvider(sink), settings)
        db.refresh(stale)
        assert stale.status == NotificationStatus.FAILED
        assert stale.last_error_code == "TRANSACTION_NOT_PENDING"
        assert all(
            not (
                message["template_key"] == "material_approval_reminder"
                and message["payload"].get("transaction_id") == txn_id
            )
            for message in sink
        )
        assert stale_id is not None


def test_decision_notifications_recipient_fields_dedupe_and_idempotent_retry(
    client, approved_centre, register_user
) -> None:
    users = _users(client, register_user)
    inv1, inv1_id = users["inv1"]
    inv2 = users["inv2"][0]
    location = _location(client, inv1, "MW10-DEC-LOC", key="mw10-dec-loc")
    material = _material(
        client, inv1, "MW10-DEC-MAT", location_id=location["id"], key="mw10-dec-mat"
    )
    _opening(client, inv1, material["id"], location["id"], 5, key="mw10-dec-open")
    approve_txn = _adjustment(
        client,
        inv1,
        material["id"],
        location["id"],
        direction="decrease",
        qty=1,
        key="mw10-dec-approve",
    )
    reject_txn = _adjustment(
        client,
        inv1,
        material["id"],
        location["id"],
        direction="increase",
        qty=1,
        key="mw10-dec-reject",
    )
    ok = _decide(client, inv2, approve_txn["id"], key="mw10-dec-ok", comment="Checked.")
    assert ok.status_code == 200, ok.text
    retry = _decide(
        client, inv2, approve_txn["id"], key="mw10-dec-ok", comment="Checked."
    )
    assert retry.status_code == 200, retry.text
    rejected = _decide(
        client,
        inv2,
        reject_txn["id"],
        key="mw10-dec-reject",
        decision="reject",
        comment="Wrong adjustment quantity counted",
    )
    assert rejected.status_code == 200, rejected.text

    factory = client.app.state.session_factory
    with factory() as db:
        approved_rows = _outbox_for(db, approve_txn["id"], "material_approved")
        assert len(approved_rows) == 1
        row = approved_rows[0]
        assert row.recipient_user_id == uuid.UUID(inv1_id)
        assert row.phone == INV1_PHONE
        assert row.template_key == "material_approved"
        assert row.dedupe_key == f"material_approved:{approve_txn['id']}:{inv1_id}"
        assert row.payload["transaction_id"] == approve_txn["id"]
        assert row.payload["material_code"] == "MW10-DEC-MAT"
        assert row.payload["quantity"] == 1.0
        assert row.payload["unit"] == "pcs"
        assert "approval" not in (row.payload.get("reason") or "").lower()

        rejected_rows = _outbox_for(db, reject_txn["id"], "material_rejected")
        assert len(rejected_rows) == 1
        rej = rejected_rows[0]
        assert rej.recipient_user_id == uuid.UUID(inv1_id)
        assert rej.payload["reason"] == "Wrong adjustment quantity counted"
        assert rej.dedupe_key == f"material_rejected:{reject_txn['id']}:{inv1_id}"
        rendered = render_template(rej.template_key, rej.payload, None)
        assert "Wrong adjustment quantity counted" in rendered


def test_override_approval_notice_fields_and_recipients(
    client, approved_centre, register_user
) -> None:
    users = _users(client, register_user)
    inv1, inv1_id = users["inv1"]
    inv2, inv2_id = users["inv2"]
    admin_id = _user_id_by_phone(client, ADMIN_PHONE)
    location = _location(client, inv1, "MW10-OVRD-LOC", key="mw10-ovrd-loc")
    material = _material(
        client, inv1, "MW10-OVRD-MAT", location_id=location["id"], key="mw10-ovrd-mat"
    )
    proposal = _adjustment(
        client,
        inv1,
        material["id"],
        location["id"],
        direction="decrease",
        qty=2,
        key="mw10-ovrd-adj",
    )
    assert proposal["override_required"] is True
    approved = _decide(
        client,
        inv2,
        proposal["id"],
        key="mw10-ovrd-ok",
        allow_negative=True,
        override_reason="Emergency field repair confirmed by manager",
    )
    assert approved.status_code == 200, approved.text
    factory = client.app.state.session_factory
    with factory() as db:
        override_rows = _outbox_for(
            db, proposal["id"], "material_negative_override"
        )
        expected = {
            uuid.UUID(users[key][1]) for key in ("sys1", "sys2")
        } | {admin_id}
        assert {row.recipient_user_id for row in override_rows} == expected
        assert uuid.UUID(inv1_id) not in {row.recipient_user_id for row in override_rows}
        assert uuid.UUID(inv2_id) not in {row.recipient_user_id for row in override_rows}
        assert all(
            row.dedupe_key
            == f"material_negative_override:{proposal['id']}:{row.recipient_user_id}"
            for row in override_rows
        )
        assert all(row.payload["material_code"] == "MW10-OVRD-MAT" for row in override_rows)
        # Submitter still gets exactly one decision notice.
        assert len(_outbox_for(db, proposal["id"], "material_approved")) == 1
        gated = [
            row
            for row in _outbox_for(db, proposal["id"])
            if row.event
            in {"material_pending_approval", "material_approval_reminder"}
        ]
        assert all(row.status == NotificationStatus.FAILED for row in gated)


def test_phoneless_recipient_skips_phone_channel_with_failed_row_and_audit(
    client, headers, approved_centre, mobile_headers, register_user
) -> None:
    _install_workload(client)
    # Add a second eligible approver with phone so recipients are non-empty.
    inv_headers, inv_id = _register_and_login(
        client,
        register_user,
        INV1_PHONE,
        name="MW10 Phone Inv",
        roles=("inventory_user",),
        key="mw10-phone-inv",
    )
    factory = client.app.state.session_factory
    with factory() as db:
        role = db.scalar(select(Role).where(Role.code == "inventory_user"))
        assert role is not None
        phoneless = User(
            phone="",
            name="MW10 No Phone",
            status=UserStatus.ACTIVE,
        )
        db.add(phoneless)
        db.flush()
        db.add(UserRole(user_id=phoneless.id, role_id=role.id))
        phoneless_id = phoneless.id
        db.commit()

    location = _location(client, headers, "MW10-NOPH-LOC", key="mw10-noph-loc")
    material = _material(
        client, headers, "MW10-NOPH-MAT", location_id=location["id"], key="mw10-noph-mat"
    )
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="mw10-noph-ticket"
    )
    response = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        transaction_type="returned",
        quantity=1,
        key="mw10-noph-mat",
    )
    assert response.status_code == 201, response.text
    txn_id = response.json()["id"]
    with factory() as db:
        skipped = db.scalar(
            select(NotificationOutbox).where(
                NotificationOutbox.event == "material_pending_approval",
                NotificationOutbox.recipient_user_id == phoneless_id,
            )
        )
        assert skipped is not None
        assert skipped.phone is None
        assert skipped.recipient_phone is None
        assert skipped.status == NotificationStatus.FAILED
        assert skipped.last_error_code == "NO_RECIPIENT_PHONE"
        assert skipped.dedupe_key == (
            f"material_pending_approval:{txn_id}:{phoneless_id}"
        )
        audit = db.scalar(
            select(AuditLog).where(
                AuditLog.action == "inventory.notification_skipped_no_phone",
                AuditLog.entity_id == uuid.UUID(txn_id),
            )
        )
        assert audit is not None
        assert audit.after["recipient_user_id"] == str(phoneless_id)
        # Phone-capable approver still gets a normal pending row.
        capable = db.scalar(
            select(NotificationOutbox).where(
                NotificationOutbox.event == "material_pending_approval",
                NotificationOutbox.recipient_user_id == uuid.UUID(inv_id),
            )
        )
        assert capable is not None
        assert capable.status == NotificationStatus.PENDING

    summary = client.get("/v1/inventory/pending-summary", headers=inv_headers)
    assert summary.status_code == 200, summary.text
    assert summary.json()["pending_count"] == 1

    # Dispatcher does not crash on the phone-less failed row and does not send
    # the pending request to a missing destination.
    settings = client.app.state.settings
    with factory() as db:
        sink: list[dict] = []
        dispatch_pending(db, LogNotificationProvider(sink), settings)
        assert all(message["phone"] for message in sink)
        pending_sent = [
            message
            for message in sink
            if message["template_key"] == "material_pending_approval"
            and message["payload"].get("transaction_id") == txn_id
        ]
        # Only phone-capable approvers receive the request; the phone-less
        # recipient row stayed failed and was not sent.
        assert {message["phone"] for message in pending_sent} == {
            INV1_PHONE,
            ADMIN_PHONE,
        }
        assert "" not in {message["phone"] for message in sink}


def test_business_hours_calendar_and_migration_0036(tmp_path, monkeypatch) -> None:
    # 09:00 -> 13:00 IST Monday = 4 business hours.
    assert business_hours_between(
        datetime(2026, 12, 21, 3, 30, tzinfo=timezone.utc),
        datetime(2026, 12, 21, 7, 30, tzinfo=timezone.utc),
    ) == pytest.approx(4.0)
    # Overnight Mon 17:00 -> Tue 10:00 IST = 1h + 1h = 2h.
    assert business_hours_between(
        datetime(2026, 12, 21, 11, 30, tzinfo=timezone.utc),
        datetime(2026, 12, 22, 4, 30, tzinfo=timezone.utc),
    ) == pytest.approx(2.0)
    # Weekend Fri 17:00 -> Mon 10:00 IST = 1h + 1h = 2h.
    assert business_hours_between(
        datetime(2026, 12, 25, 11, 30, tzinfo=timezone.utc),
        datetime(2026, 12, 28, 4, 30, tzinfo=timezone.utc),
    ) == pytest.approx(2.0)
    # Weekend only = 0.
    assert business_hours_between(
        datetime(2026, 12, 26, 4, 0, tzinfo=timezone.utc),
        datetime(2026, 12, 27, 12, 0, tzinfo=timezone.utc),
    ) == 0.0

    db_path = tmp_path / "migration-0036.db"
    url = f"sqlite:///{db_path}"
    monkeypatch.setenv("DATABASE_URL", url)
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_DIR / "migrations"))
    config.set_main_option("prepend_sys_path", str(BACKEND_DIR))
    config.set_main_option("sqlalchemy.url", url)
    command.upgrade(config, "0035")
    engine = create_engine(url)
    try:
        with engine.begin() as conn:
            conn.execute(
                __import__("sqlalchemy").text(
                    "INSERT INTO notifications_outbox "
                    "(id, phone, template_key, payload, status, attempts, created_at, code_scope) "
                    "VALUES (:id, :phone, 'material_pending_approval', '{}', 'pending', 0, "
                    "'2026-01-01 00:00:00', 'ticket_verification')"
                ),
                {"id": uuid.uuid4().hex, "phone": "+919700000001"},
            )
        inspector = inspect(engine)
        columns_before = {
            col["name"]: col for col in inspector.get_columns("notifications_outbox")
        }
        assert columns_before["phone"]["nullable"] is False
        assert "recipient_user_id" not in columns_before
        command.upgrade(config, "head")
        inspector = inspect(engine)
        columns = {
            col["name"]: col for col in inspector.get_columns("notifications_outbox")
        }
        assert columns["phone"]["nullable"] is True
        assert {"event", "recipient_user_id", "recipient_phone", "dedupe_key"} <= set(columns)
        uniques = inspector.get_unique_constraints("notifications_outbox")
        assert any(
            "dedupe_key" in unique["column_names"] for unique in uniques
        )
        indexes = {index["name"] for index in inspector.get_indexes("notifications_outbox")}
        assert "ix_notifications_outbox_event" in indexes
        assert "ix_notifications_outbox_recipient_user_id" in indexes
        txn_columns = {
            col["name"]: col
            for col in inspector.get_columns("inventory_transactions")
        }
        assert "override_required" in txn_columns
        assert "no_approver_available" in txn_columns
        assert txn_columns["override_required"]["nullable"] is False
        with engine.connect() as conn:
            legacy_phone = conn.execute(
                __import__("sqlalchemy").text(
                    "SELECT phone FROM notifications_outbox LIMIT 1"
                )
            ).scalar_one()
            assert legacy_phone == "+919700000001"
        command.downgrade(config, "0035")
        inspector = inspect(engine)
        columns_after = {
            col["name"]: col for col in inspector.get_columns("notifications_outbox")
        }
        assert columns_after["phone"]["nullable"] is False
        assert "recipient_user_id" not in columns_after
        assert "override_required" not in {
            col["name"] for col in inspector.get_columns("inventory_transactions")
        }
    finally:
        engine.dispose()
