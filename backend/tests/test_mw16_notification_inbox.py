"""MW-16 / DEC-08: per-user notification inbox + admin delivery monitor.

Covers:

* inbox isolation by resolved actor (only recipient_user_id = actor.id; legacy
  phone-only rows hidden), all authenticated roles can read their own rows,
  service/workload without actor fails closed;
* unread count accuracy; mark read / mark all read / soft dismiss idempotency,
  persistence across requests, cross-user 403/404, no row deletion;
* entity links only where the actor has access (transaction/material links for
  inventory roles; ticket links only for permitted ticket viewers; submitter
  receipt gets no dead links); current status shown for decided items;
* rejection reason visibility limited to submitter/permitted roles; override
  notices and acknowledgement history;
* payload sanitization (no codes/secrets/phones/internal ids), code templates
  excluded from inbox, XSS-shaped values remain inert data;
* cursor pagination and unread counts over >100 notifications; idempotent
  proposal retry creates no duplicate inbox rows; invalid filters 422;
* system-admin outbox monitor: filters status/template/date, masked phone and
  no payload/ciphertext leaks, role gates, retry failed row audited/idempotent
  and not allowed on sent rows;
* T13 simulation: delivery failure keeps the inbox item and read state is
  independent of outbox status;
* migration 0039 upgrade/downgrade.
"""

from __future__ import annotations

import uuid
from datetime import date, datetime, timedelta, timezone

from alembic import command
from alembic.config import Config
from sqlalchemy import create_engine, inspect, select

from app.db.models import (
    AuditLog,
    InventoryTransaction,
    NotificationInboxState,
    NotificationOutbox,
    User,
)
from app.db.models.enums import NotificationStatus
from app.integrations.notifications.templates import CODE_TEMPLATES, MESSAGE_TEMPLATES
from app.services.notifications import dispatch_pending
from tests.conftest import ADMIN_PHONE, MOBILE_PHONE
from tests.step5_support import add_material, in_progress_ticket
from tests.test_mw13_security import (
    _install_workload,
    _register_and_login,
    _workload_headers,
)

INV1_PHONE = "+919700000501"
INV2_PHONE = "+919700000502"
MDA_PHONE = "+919700000503"
SYS_PHONE = "+919700000504"
WEB_PHONE = "+919700000505"
MANAGER_PHONE = "+919700000506"
BACKEND_DIR = __import__("pathlib").Path(__file__).resolve().parents[1]


def _users(client, register_user):
    out = {}
    for key, phone, roles in (
        ("inv1", INV1_PHONE, ("inventory_user",)),
        ("inv2", INV2_PHONE, ("inventory_user",)),
        ("mda", MDA_PHONE, ("master_data_admin",)),
        ("sys", SYS_PHONE, ("system_admin",)),
        ("website", WEB_PHONE, ("website_admin",)),
        ("manager", MANAGER_PHONE, ("reporting_manager",)),
    ):
        headers, user_id = _register_and_login(
            client,
            register_user,
            phone,
            name=f"MW16 {key}",
            roles=roles,
            key=f"mw16-{key}",
        )
        out[key] = (headers, user_id)
    return out


def _user_id(client, phone: str) -> str:
    factory = client.app.state.session_factory
    with factory() as db:
        user = db.scalar(select(User).where(User.phone == phone))
        assert user is not None, phone
        return str(user.id)


def _seed_material(client, headers, code: str, *, key: str):
    location_response = client.post(
        "/v1/stock-locations",
        json={"code": f"{code}-LOC", "name": f"{code} store", "kind": "stores"},
        headers={**headers, "Idempotency-Key": f"{key}-loc"},
    )
    assert location_response.status_code == 201, location_response.text
    location = location_response.json()
    material_response = client.post(
        "/v1/materials",
        json={
            "code": code,
            "name": f"{code} part",
            "unit": "pcs",
            "default_location_id": location["id"],
        },
        headers={**headers, "Idempotency-Key": f"{key}-mat"},
    )
    assert material_response.status_code == 201, material_response.text
    return location, material_response.json()


def _proposal(
    client,
    headers,
    approved_centre,
    mobile_headers,
    *,
    code: str,
    key: str,
    transaction_type: str = "returned",
    quantity: float = 2,
):
    location, material = _seed_material(client, headers, code, key=key)
    ticket = in_progress_ticket(
        client,
        headers,
        approved_centre["id"],
        mobile_headers,
        key=key,
    )
    response = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        transaction_type=transaction_type,
        quantity=quantity,
        key=f"{key}-material",
    )
    assert response.status_code == 201, response.text
    return ticket, location, material, response.json()


def _insert_outbox(
    client,
    *,
    recipient_user_id: str | None = None,
    phone: str | None = None,
    template_key: str = "material_pending_approval",
    event: str | None = None,
    payload: dict | None = None,
    status: NotificationStatus = NotificationStatus.PENDING,
    created_at: datetime | None = None,
    attempts: int = 0,
    last_error_code: str | None = None,
    channel: str | None = None,
    provider: str | None = None,
    next_attempt_at: datetime | None = None,
    sent_at: datetime | None = None,
    dedupe_key: str | None = None,
) -> str:
    factory = client.app.state.session_factory
    with factory() as db:
        row = NotificationOutbox(
            recipient_user_id=uuid.UUID(recipient_user_id)
            if recipient_user_id
            else None,
            phone=phone,
            recipient_phone=phone,
            template_key=template_key,
            event=event or template_key,
            payload=payload or {},
            status=status,
            attempts=attempts,
            last_error_code=last_error_code,
            channel=channel,
            provider=provider,
            next_attempt_at=next_attempt_at,
            sent_at=sent_at,
            dedupe_key=dedupe_key,
            created_at=created_at or datetime.now(timezone.utc),
        )
        db.add(row)
        db.commit()
        db.refresh(row)
        return str(row.id)


def _list(client, headers, **params):
    return client.get("/v1/notifications", params=params, headers=headers)


def _inbox_item(client, headers, notification_id: str) -> dict:
    response = _list(client, headers, status="all", include_dismissed=True)
    assert response.status_code == 200, response.text
    for item in response.json()["items"]:
        if item["id"] == notification_id:
            return item
    raise AssertionError(f"notification {notification_id} not in inbox")


def test_inbox_isolation_mark_read_dismiss_and_links(
    client, headers, approved_centre, mobile_headers, register_user
) -> None:
    _install_workload(client)
    users = _users(client, register_user)
    inv1 = users["inv1"][0]
    website = users["website"][0]
    submitter_id = _user_id(client, MOBILE_PHONE)

    ticket, location, material, txn = _proposal(
        client,
        headers,
        approved_centre,
        mobile_headers,
        code="MW16-ISO",
        key="mw16-iso",
    )
    txn_id = txn["id"]

    # Idempotent proposal retry creates no duplicate receipts/inbox rows.
    replay = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        transaction_type="returned",
        quantity=2,
        key="mw16-iso-material",
    )
    assert replay.status_code == 201 and replay.json()["id"] == txn_id
    with client.app.state.session_factory() as db:
        assert (
            len(
                db.scalars(
                    select(NotificationOutbox).where(
                        NotificationOutbox.dedupe_key.like(f"%:{txn_id}:%"),
                        NotificationOutbox.recipient_user_id
                        == uuid.UUID(submitter_id),
                    )
                ).all()
            )
            == 1
        )

    # Approver inbox (unread) has the approval request only; submitter has
    # the acknowledgement only; unrelated user sees nothing.
    inv1_count = client.get("/v1/notifications/unread-count", headers=inv1)
    assert inv1_count.status_code == 200, inv1_count.text
    assert inv1_count.json()["unread_count"] == 1
    assert inv1_count.json()["count"] == 1
    inv1_list = _list(client, inv1, status="unread")
    assert inv1_list.status_code == 200, inv1_list.text
    inv1_body = inv1_list.json()
    assert inv1_body["unread_count"] == 1
    assert len(inv1_body["items"]) == 1
    inv1_item = inv1_body["items"][0]
    assert inv1_item["template_key"] == "material_pending_approval"
    assert inv1_item["event"] == "material_pending_approval"
    assert inv1_item["unread"] is True
    assert inv1_item["read_at"] is None
    assert inv1_item["dismissed_at"] is None
    assert "MW16-ISO" in inv1_item["summary"]
    assert "needs approval" in inv1_item["title"].lower() or "approval" in inv1_item["title"].lower()
    assert inv1_item["current_status"] == "proposed"
    assert inv1_item["transaction_id"] == txn_id
    assert inv1_item["material_id"] == material["id"]
    # Approvers lack ticket-page roles, so no ticket link/ID leaks.
    assert inv1_item["ticket_id"] is None
    assert "ticket_id" not in inv1_item["payload"]
    link_by_entity = {link["entity"]: link for link in inv1_item["entity_links"]}
    assert set(link_by_entity) == {"transaction", "material"}
    assert link_by_entity["transaction"]["href"] == f"/inventory/{txn_id}"
    assert link_by_entity["material"]["href"] == f"/inventory/materials/{material['id']}"
    assert inv1_item["payload"]["material_code"] == "MW16-ISO"
    assert inv1_item["payload"]["transaction_id"] == txn_id

    submitter_list = _list(client, mobile_headers, status="unread")
    assert submitter_list.status_code == 200, submitter_list.text
    submitter_body = submitter_list.json()
    assert submitter_body["unread_count"] == 1
    receipt = submitter_body["items"][0]
    assert receipt["template_key"] == "material_proposal_submitted"
    assert "submitted for approval" in receipt["summary"]
    assert receipt["current_status"] == "proposed"
    # Field submitter cannot open dashboard inventory/ticket pages: links and
    # raw entity identifiers are stripped from the payload.
    assert receipt["entity_links"] == []
    assert receipt["transaction_id"] is None
    assert receipt["ticket_id"] is None
    assert receipt["material_id"] is None
    assert "transaction_id" not in receipt["payload"]
    assert "ticket_id" not in receipt["payload"]
    assert receipt["payload"]["material_code"] == "MW16-ISO"

    unrelated = _list(client, website, status="all")
    assert unrelated.status_code == 200
    assert unrelated.json()["items"] == []
    assert client.get("/v1/notifications/unread-count", headers=website).json()["unread_count"] == 0

    # Per-user state: cross-user mutations fail; unknown/foreign ids do not leak.
    foreign_read = client.post(
        f"/v1/notifications/{receipt['id']}/read", headers=inv1
    )
    assert foreign_read.status_code == 403, foreign_read.text
    assert foreign_read.json()["code"] == "FORBIDDEN"
    own_foreign = client.post(
        f"/v1/notifications/{inv1_item['id']}/dismiss", headers=mobile_headers
    )
    assert own_foreign.status_code == 403, own_foreign.text
    missing = client.post(
        f"/v1/notifications/{uuid.uuid4()}/read", headers=inv1
    )
    assert missing.status_code == 404, missing.text

    # Mark read is idempotent; state persists and unread count decrements.
    marked = client.post(
        f"/v1/notifications/{inv1_item['id']}/read", headers=inv1
    )
    assert marked.status_code == 200, marked.text
    marked_body = marked.json()
    assert marked_body["read_at"] is not None
    assert marked_body["unread"] is False
    assert client.get("/v1/notifications/unread-count", headers=inv1).json()["unread_count"] == 0
    marked_again = client.post(
        f"/v1/notifications/{inv1_item['id']}/read", headers=inv1
    )
    assert marked_again.status_code == 200
    assert marked_again.json()["read_at"] == marked_body["read_at"]
    assert _list(client, inv1, status="unread").json()["items"] == []
    all_after_read = _list(client, inv1, status="all").json()
    assert [item["id"] for item in all_after_read["items"]] == [inv1_item["id"]]
    assert all_after_read["items"][0]["read_at"] == marked_body["read_at"]

    # Dismiss is soft/archived and idempotent; row remains in DB but leaves
    # active tabs and unread count.
    dismissed = client.post(
        f"/v1/notifications/{receipt['id']}/dismiss", headers=mobile_headers
    )
    assert dismissed.status_code == 200, dismissed.text
    dismissed_body = dismissed.json()
    assert dismissed_body["dismissed_at"] is not None
    assert dismissed_body["unread"] is False
    assert client.get("/v1/notifications/unread-count", headers=mobile_headers).json()["unread_count"] == 0
    assert _list(client, mobile_headers, status="all").json()["items"] == []
    dismissed_again = client.post(
        f"/v1/notifications/{receipt['id']}/dismiss", headers=mobile_headers
    )
    assert dismissed_again.status_code == 200
    assert dismissed_again.json()["dismissed_at"] == dismissed_body["dismissed_at"]
    archived = _list(
        client, mobile_headers, status="all", include_dismissed=True
    ).json()
    assert [item["id"] for item in archived["items"]] == [receipt["id"]]
    assert archived["items"][0]["dismissed_at"] == dismissed_body["dismissed_at"]
    with client.app.state.session_factory() as db:
        row = db.get(NotificationOutbox, uuid.UUID(receipt["id"]))
        assert row is not None
        state = db.scalar(
            select(NotificationInboxState).where(
                NotificationInboxState.notification_id == uuid.UUID(receipt["id"])
            )
        )
        assert state is not None and state.dismissed_at is not None

    # Mark all read idempotent: second proposal creates new unread rows.
    _, _, _, _ = _proposal(
        client,
        headers,
        approved_centre,
        mobile_headers,
        code="MW16-ISO2",
        key="mw16-iso2",
    )
    assert client.get("/v1/notifications/unread-count", headers=inv1).json()["unread_count"] >= 1
    read_all = client.post("/v1/notifications/read-all", headers=inv1)
    assert read_all.status_code == 200, read_all.text
    read_all_body = read_all.json()
    assert read_all_body["marked_read"] >= 1
    assert read_all_body["unread_count"] == 0
    assert client.get("/v1/notifications/unread-count", headers=inv1).json()["unread_count"] == 0
    second_read_all = client.post("/v1/notifications/read-all", headers=inv1)
    assert second_read_all.status_code == 200
    assert second_read_all.json()["marked_read"] == 0
    assert second_read_all.json()["unread_count"] == 0

    # Workload actor parity (MW-13): actor sees own rows; missing actor 401.
    _install_workload(client)
    workload = client.get(
        "/v1/notifications/unread-count",
        headers=_workload_headers(INV1_PHONE),
    )
    assert workload.status_code == 200, workload.text
    missing_actor = client.get("/v1/notifications", headers=_workload_headers())
    assert missing_actor.status_code == 401, missing_actor.text
    assert missing_actor.json()["code"] == "ACTOR_REQUIRED"
    missing_count = client.get(
        "/v1/notifications/unread-count", headers=_workload_headers()
    )
    assert missing_count.status_code == 401


def test_decision_acknowledgement_current_status_and_reason_visibility(
    client, headers, approved_centre, mobile_headers, register_user
) -> None:
    users = _users(client, register_user)
    inv1 = users["inv1"][0]
    inv2 = users["inv2"][0]
    website = users["website"][0]
    submitter_id = _user_id(client, MOBILE_PHONE)

    ticket, _, material, txn = _proposal(
        client,
        headers,
        approved_centre,
        mobile_headers,
        code="MW16-DEC",
        key="mw16-dec",
    )
    txn_id = txn["id"]
    pending = _list(client, inv1, status="unread").json()["items"][0]
    assert pending["template_key"] == "material_pending_approval"

    reason = "Counted stock mismatch at the centre store"
    decision = client.post(
        f"/v1/inventory/transactions/{txn_id}/decision",
        json={"decision": "reject", "comment": reason, "allow_negative": False},
        headers={**inv1, "Idempotency-Key": "mw16-dec-reject"},
    )
    assert decision.status_code == 200, decision.text

    # Submitter sees receipt + rejection acknowledgement with reason/status.
    submitter_items = _list(client, mobile_headers, status="all").json()["items"]
    by_template = {item["template_key"]: item for item in submitter_items}
    assert "material_proposal_submitted" in by_template
    assert "material_rejected" in by_template
    rejected = by_template["material_rejected"]
    assert rejected["current_status"] == "rejected"
    assert rejected["title"] == "Material request rejected"
    assert reason in rejected["summary"]
    assert rejected["payload"]["reason"] == reason
    assert "Current status: rejected" in rejected["summary"]
    assert by_template["material_proposal_submitted"]["current_status"] == "rejected"

    # Approver's earlier pending row now shows current status and valid link.
    inv1_items = _list(client, inv1, status="all").json()["items"]
    still_there = next(item for item in inv1_items if item["id"] == pending["id"])
    assert still_there["current_status"] == "rejected"
    assert "Current status: rejected" in still_there["summary"]
    assert still_there["transaction_id"] == txn_id
    assert any(
        link["href"] == f"/inventory/{txn_id}"
        for link in still_there["entity_links"]
    )

    # Non-submitter without inventory permission never sees a rejection reason,
    # even if a row addressed to them carries the material_rejected template.
    leaked_row_id = _insert_outbox(
        client,
        recipient_user_id=users["website"][1],
        phone=WEB_PHONE,
        template_key="material_rejected",
        event="material_rejected",
        payload={
            "transaction_id": txn_id,
            "material_code": "MW16-DEC",
            "quantity": 2,
            "unit": "pcs",
            "reason": "Private decision reason",
        },
        dedupe_key="mw16-website-rejected",
    )
    website_item = _inbox_item(client, website, leaked_row_id)
    assert "reason" not in website_item["payload"]
    assert "Private decision reason" not in website_item["summary"]
    assert website_item["transaction_id"] is None
    assert website_item["entity_links"] == []

    # Override notice reaches override recipients with reason and approved status.
    override_txn = _proposal(
        client,
        headers,
        approved_centre,
        mobile_headers,
        code="MW16-OVR",
        key="mw16-ovr",
        transaction_type="used",
        quantity=1,
    )[3]
    assert override_txn["override_required"] is True
    override_reason = "Emergency replacement approved by inventory controller"
    approve = client.post(
        f"/v1/inventory/transactions/{override_txn['id']}/decision",
        json={
            "decision": "approve",
            "comment": "Override approved",
            "allow_negative": True,
            "override_reason": override_reason,
        },
        headers={**inv1, "Idempotency-Key": "mw16-ovr-approve"},
    )
    assert approve.status_code == 200, approve.text
    inv2_items = _list(client, inv2, status="all").json()["items"]
    override_item = next(
        item
        for item in inv2_items
        if item["template_key"] == "material_negative_override"
    )
    assert override_item["current_status"] == "approved"
    assert override_reason in override_item["summary"]
    assert override_item["payload"]["reason"] == override_reason
    assert override_item["transaction_id"] == override_txn["id"]
    assert "Current status: approved" in override_item["summary"]
    # Submitter (field role) still receives only their own receipt.
    submitter_override = _list(client, mobile_headers, status="all").json()["items"]
    assert any(
        item["template_key"] == "material_approved" for item in submitter_override
    )
    assert not any(
        item["template_key"] == "material_negative_override"
        for item in submitter_override
    )


def test_inbox_payload_sanitization_excludes_codes_and_secrets(
    client, headers, approved_centre, mobile_headers, register_user
) -> None:
    users = _users(client, register_user)
    inv1 = users["inv1"][0]
    inv1_id = users["inv1"][1]
    _, _, material, txn = _proposal(
        client,
        headers,
        approved_centre,
        mobile_headers,
        code="MW16-SAN",
        key="mw16-san",
    )
    txn_id = txn["id"]
    row_id = _insert_outbox(
        client,
        recipient_user_id=inv1_id,
        phone=INV1_PHONE,
        template_key="material_pending_approval",
        event="material_pending_approval",
        payload={
            "transaction_id": txn_id,
            "material_code": "<script>alert('xss')</script>",
            "quantity": 2,
            "unit": "pcs",
            "note": "visible-safe-field",
            "code": "999999",
            "verification_code": "888888",
            "code_ciphertext": "ciphertext-value",
            "code_key_id": "key-id-value",
            "password": "hunter2-secret",
            "otp": "777777",
            "phone": INV1_PHONE,
            "nested": {
                "secret": "nested-secret-value",
                "token": "token-value",
                "ok": "nested-visible",
            },
        },
        dedupe_key="mw16-sanitize",
    )
    item = _inbox_item(client, inv1, row_id)
    payload = item["payload"]
    assert payload["note"] == "visible-safe-field"
    assert payload["nested"] == {"ok": "nested-visible"}
    # XSS-shaped data is returned as inert data, not injected HTML.
    assert payload["material_code"] == "<script>alert('xss')</script>"
    serialized = str(item)
    for secret in (
        "999999",
        "888888",
        "ciphertext-value",
        "key-id-value",
        "hunter2-secret",
        "777777",
        "nested-secret-value",
        "token-value",
        INV1_PHONE,
    ):
        assert secret not in serialized
    # Entity ids permitted for this inventory role remain usable.
    assert payload["transaction_id"] == txn_id
    assert item["material_id"] == material["id"]

    # Verification-code templates never enter an inbox, even if addressed to a
    # user, and cannot be mutated via inbox endpoints.
    code_row_id = _insert_outbox(
        client,
        recipient_user_id=inv1_id,
        phone=INV1_PHONE,
        template_key="verification_code_customer",
        payload={"ticket_code": "T-1", "code": "123456", "expires_at": "soon"},
        dedupe_key="mw16-code-row",
    )
    code_list = _list(client, inv1, status="all").json()
    assert code_row_id not in [entry["id"] for entry in code_list["items"]]
    assert "123456" not in str(code_list)
    read_code = client.post(
        f"/v1/notifications/{code_row_id}/read", headers=inv1
    )
    assert read_code.status_code == 404
    dismiss_code = client.post(
        f"/v1/notifications/{code_row_id}/dismiss", headers=inv1
    )
    assert dismiss_code.status_code == 404

    # Legacy phone-only rows (no recipient_user_id) are never shown to users.
    legacy_id = _insert_outbox(
        client,
        recipient_user_id=None,
        phone=INV1_PHONE,
        template_key="material_pending_approval",
        payload={"material_code": "LEGACY"},
        dedupe_key="mw16-legacy-row",
    )
    assert legacy_id not in [
        entry["id"]
        for entry in _list(
            client, inv1, status="all", include_dismissed=True
        ).json()["items"]
    ]


def test_pagination_over_100_and_unread_count_accuracy(
    client, headers, register_user
) -> None:
    users = _users(client, register_user)
    inv1 = users["inv1"][0]
    inv1_id = users["inv1"][1]
    inv2_id = users["inv2"][1]
    base = datetime.now(timezone.utc) - timedelta(hours=1)
    expected_ids: list[str] = []
    for index in range(125):
        row_id = _insert_outbox(
            client,
            recipient_user_id=inv1_id,
            phone=INV1_PHONE,
            template_key="material_pending_approval",
            payload={"material_code": f"PAGE-{index}", "quantity": 1, "unit": "pcs"},
            created_at=base + timedelta(seconds=index),
            dedupe_key=f"mw16-page-inv1-{index}",
        )
        expected_ids.append(row_id)
    for index in range(5):
        _insert_outbox(
            client,
            recipient_user_id=inv2_id,
            phone=INV2_PHONE,
            template_key="material_pending_approval",
            payload={"material_code": f"OTHER-{index}"},
            created_at=base + timedelta(seconds=index),
            dedupe_key=f"mw16-page-inv2-{index}",
        )

    collected: list[str] = []
    cursor = None
    pages = 0
    while True:
        params: dict[str, object] = {"status": "unread", "limit": 50}
        if cursor:
            params["cursor"] = cursor
        response = _list(client, inv1, **params)
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["unread_count"] == 125
        collected.extend(item["id"] for item in body["items"])
        pages += 1
        cursor = body["next_cursor"]
        if not cursor:
            break
    assert pages == 3
    assert len(collected) == 125
    assert len(set(collected)) == 125
    assert set(collected) == set(expected_ids)
    # Newest first ordering.
    assert collected[0] == expected_ids[-1]

    # Read/dismiss changes update counts and pagination filters accurately.
    first_id = expected_ids[-1]
    assert client.post(f"/v1/notifications/{first_id}/read", headers=inv1).status_code == 200
    assert client.get("/v1/notifications/unread-count", headers=inv1).json()["unread_count"] == 124
    second_id = expected_ids[-2]
    assert client.post(f"/v1/notifications/{second_id}/dismiss", headers=inv1).status_code == 200
    assert client.get("/v1/notifications/unread-count", headers=inv1).json()["unread_count"] == 123
    assert _list(client, inv1, status="unread", limit=10).json()["unread_count"] == 123
    # Other user's count is unaffected and isolated.
    assert client.get("/v1/notifications/unread-count", headers=users["inv2"][0]).json()["unread_count"] == 5

    # Invalid query values fail with 422.
    assert _list(client, inv1, status="bogus").status_code == 422
    assert _list(client, inv1, limit=201).status_code == 422
    assert _list(client, inv1, cursor="not-a-cursor").status_code == 422


def test_outbox_monitor_filters_masking_retry_audit_and_role_gates(
    client, headers, approved_centre, mobile_headers, register_user
) -> None:
    _install_workload(client)
    users = _users(client, register_user)
    inv1 = users["inv1"][0]
    mda = users["mda"][0]
    sys = users["sys"][0]
    sys_id = users["sys"][1]
    inv1_id = users["inv1"][1]
    inv2_id = users["inv2"][1]

    ticket, _, material, txn = _proposal(
        client,
        headers,
        approved_centre,
        mobile_headers,
        code="MW16-MON",
        key="mw16-mon",
    )
    txn_id = txn["id"]
    factory = client.app.state.session_factory
    with factory() as db:
        failed = db.scalar(
            select(NotificationOutbox).where(
                NotificationOutbox.dedupe_key
                == f"material_pending_approval:{txn_id}:{inv1_id}",
            )
        )
        sent = db.scalar(
            select(NotificationOutbox).where(
                NotificationOutbox.dedupe_key
                == f"material_pending_approval:{txn_id}:{inv2_id}",
            )
        )
        assert failed is not None and sent is not None
        failed.status = NotificationStatus.FAILED
        failed.attempts = 1
        failed.last_error_code = "PROVIDER_ERROR"
        failed.channel = "push"
        failed.provider = "fcm"
        failed.next_attempt_at = datetime.now(timezone.utc) + timedelta(minutes=5)
        failed_id = str(failed.id)
        sent.status = NotificationStatus.SENT
        sent.attempts = 1
        sent.sent_at = datetime.now(timezone.utc)
        sent.channel = "push"
        sent.provider = "fcm"
        sent_id = str(sent.id)
        db.commit()

    # Role gates: non-admin denied on monitor + retry; missing actor 401.
    for denied_headers in (inv1, mda, mobile_headers):
        assert client.get("/v1/notifications/outbox", headers=denied_headers).status_code == 403
        assert (
            client.post(
                f"/v1/notifications/outbox/{failed_id}/retry",
                headers=denied_headers,
            ).status_code
            == 403
        )
    assert client.get("/v1/notifications/outbox", headers=_workload_headers()).status_code == 401
    assert (
        client.post(
            f"/v1/notifications/outbox/{failed_id}/retry",
            headers=_workload_headers(),
        ).status_code
        == 401
    )

    listed = client.get("/v1/notifications/outbox", headers=sys)
    assert listed.status_code == 200, listed.text
    body = listed.json()
    assert len(body["items"]) >= 6
    item = next(entry for entry in body["items"] if entry["id"] == failed_id)
    assert item["status"] == "failed"
    assert item["attempts"] == 1
    assert item["last_error_code"] == "PROVIDER_ERROR"
    assert item["channel"] == "push"
    assert item["provider"] == "fcm"
    assert item["next_attempt_at"] is not None
    assert item["recipient_phone_masked"] == "***501"
    assert item["recipient_user_id"] == inv1_id
    assert item["template_key"] == "material_pending_approval"
    # No raw phone, payload or ciphertext leaks in monitor responses.
    raw_text = listed.text
    assert INV1_PHONE not in raw_text
    assert INV1_PHONE.lstrip("+") not in raw_text
    assert INV2_PHONE not in raw_text
    assert "payload" not in item
    assert "code_ciphertext" not in item
    assert "dedupe_key" not in item

    failed_only = client.get(
        "/v1/notifications/outbox", params={"status": "failed"}, headers=sys
    )
    assert failed_only.status_code == 200, failed_only.text
    assert [entry["id"] for entry in failed_only.json()["items"]] == [failed_id]

    by_template = client.get(
        "/v1/notifications/outbox",
        params={"template": "material_proposal_submitted"},
        headers=sys,
    )
    assert by_template.status_code == 200, by_template.text
    assert all(
        entry["template_key"] == "material_proposal_submitted"
        for entry in by_template.json()["items"]
    )
    assert by_template.json()["items"]
    by_template_key = client.get(
        "/v1/notifications/outbox",
        params={"template_key": "material_pending_approval"},
        headers=sys,
    )
    assert by_template_key.status_code == 200
    assert all(
        entry["template_key"] == "material_pending_approval"
        for entry in by_template_key.json()["items"]
    )

    today = datetime.now(timezone.utc).date().isoformat()
    tomorrow = (date.today() + timedelta(days=2)).isoformat()
    dated = client.get(
        "/v1/notifications/outbox",
        params={"date_from": today, "date_to": today},
        headers=sys,
    )
    assert dated.status_code == 200, dated.text
    assert failed_id in [entry["id"] for entry in dated.json()["items"]]
    future = client.get(
        "/v1/notifications/outbox",
        params={"date_from": tomorrow},
        headers=sys,
    )
    assert future.status_code == 200
    assert future.json()["items"] == []
    for params in (
        {"status": "bogus"},
        {"date_from": "not-a-date"},
        {"date_from": "2026-12-21", "date_to": "2026-12-20"},
    ):
        bad = client.get(
            "/v1/notifications/outbox", params=params, headers=sys
        )
        assert bad.status_code == 422, (params, bad.text)

    paged = client.get(
        "/v1/notifications/outbox", params={"limit": 2}, headers=sys
    )
    assert paged.status_code == 200
    assert len(paged.json()["items"]) == 2
    next_cursor = paged.json()["next_cursor"]
    assert next_cursor
    page2 = client.get(
        "/v1/notifications/outbox",
        params={"limit": 2, "cursor": next_cursor},
        headers=sys,
    )
    assert page2.status_code == 200
    assert page2.json()["items"][0]["id"] not in {
        entry["id"] for entry in paged.json()["items"]
    }

    # Retry failed row: pending, attempts reset, audited, idempotent.
    retried = client.post(
        f"/v1/notifications/outbox/{failed_id}/retry", headers=sys
    )
    assert retried.status_code == 200, retried.text
    retried_body = retried.json()
    assert retried_body["id"] == failed_id
    assert retried_body["status"] == "pending"
    assert retried_body["attempts"] == 0
    assert retried_body["last_error_code"] is None
    assert retried_body["next_attempt_at"] is None
    assert retried_body["sent_at"] is None
    with factory() as db:
        audits = db.scalars(
            select(AuditLog).where(
                AuditLog.action == "notification.outbox_retried",
                AuditLog.entity_id == uuid.UUID(failed_id),
            )
        ).all()
        assert len(audits) == 1
        audit_row = audits[0]
        assert audit_row.entity == "notification_outbox"
        assert str(audit_row.actor_user_id) == sys_id
        assert audit_row.request_id
        assert audit_row.before["status"] == "failed"
        assert audit_row.before["last_error_code"] == "PROVIDER_ERROR"
        assert audit_row.after["status"] == "pending"
        assert audit_row.after["attempts"] == 0
        # No payload/phone secrets in retry audit records.
        assert INV1_PHONE not in str(audit_row.before)
        assert INV1_PHONE not in str(audit_row.after)
    retried_again = client.post(
        f"/v1/notifications/outbox/{failed_id}/retry", headers=sys
    )
    assert retried_again.status_code == 200
    assert retried_again.json()["status"] == "pending"
    with factory() as db:
        assert (
            len(
                db.scalars(
                    select(AuditLog).where(
                        AuditLog.action == "notification.outbox_retried",
                        AuditLog.entity_id == uuid.UUID(failed_id),
                    )
                ).all()
            )
            == 1
        )

    # Sent rows are not retryable; unknown id 404.
    sent_retry = client.post(
        f"/v1/notifications/outbox/{sent_id}/retry", headers=sys
    )
    assert sent_retry.status_code == 409, sent_retry.text
    assert sent_retry.json()["code"] == "NOT_RETRYABLE"
    missing_retry = client.post(
        f"/v1/notifications/outbox/{uuid.uuid4()}/retry", headers=sys
    )
    assert missing_retry.status_code == 404

    # Workload actor parity for system_admin on retry.
    with factory() as db:
        second_failed = db.scalar(
            select(NotificationOutbox).where(
                NotificationOutbox.dedupe_key
                == f"material_proposal_submitted:{txn_id}:{_user_id(client, MOBILE_PHONE)}",
            )
        )
        assert second_failed is not None
        second_failed.status = NotificationStatus.FAILED
        second_failed.attempts = 2
        second_failed.last_error_code = "NO_RECIPIENT_PHONE"
        second_failed_id = str(second_failed.id)
        db.commit()
    workload_retry = client.post(
        f"/v1/notifications/outbox/{second_failed_id}/retry",
        headers=_workload_headers(SYS_PHONE),
    )
    assert workload_retry.status_code == 200, workload_retry.text
    assert workload_retry.json()["status"] == "pending"
    with factory() as db:
        audit_row = db.scalar(
            select(AuditLog).where(
                AuditLog.action == "notification.outbox_retried",
                AuditLog.entity_id == uuid.UUID(second_failed_id),
            )
        )
        assert audit_row is not None
        assert str(audit_row.actor_user_id) == sys_id


class _FailingProvider:
    name = "failing-push"
    supported_templates = set(MESSAGE_TEMPLATES)

    def send(self, *, phone, template_key, payload, code):  # type: ignore[no-untyped-def]
        raise RuntimeError("push provider unavailable")


def test_t13_delivery_failure_keeps_inbox_item_and_read_state_independent(
    client, headers, approved_centre, mobile_headers, register_user
) -> None:
    users = _users(client, register_user)
    inv1 = users["inv1"][0]
    inv1_id = users["inv1"][1]
    _, _, _, txn = _proposal(
        client,
        headers,
        approved_centre,
        mobile_headers,
        code="MW16-PUSH",
        key="mw16-push",
    )
    txn_id = txn["id"]
    factory = client.app.state.session_factory
    with factory() as db:
        row = db.scalar(
            select(NotificationOutbox).where(
                NotificationOutbox.dedupe_key
                == f"material_pending_approval:{txn_id}:{inv1_id}",
                NotificationOutbox.template_key == "material_pending_approval",
            )
        )
        assert row is not None
        row_id = str(row.id)
        # Second admin notification row still pending, but only delivery fails.
        settings = client.app.state.settings
        provider = _FailingProvider()
        now = datetime.now(timezone.utc)
        for attempt in range(1, 4):
            dispatch_pending(db, provider, settings, now=now + timedelta(minutes=10 * attempt))
            db.refresh(row)
        assert row.status == NotificationStatus.FAILED
        assert row.attempts == 3
        assert row.last_error_code == "PROVIDER_ERROR"
        txn_row = db.get(InventoryTransaction, uuid.UUID(txn_id))
        assert txn_row is not None and txn_row.status.value == "proposed"

    # Failed delivery does not erase the inbox item; in-app read state works
    # independently of outbox delivery status.
    items = _list(client, inv1, status="unread").json()
    assert items["unread_count"] >= 1
    item = next(entry for entry in items["items"] if entry["id"] == row_id)
    assert item["template_key"] == "material_pending_approval"
    marked = client.post(f"/v1/notifications/{row_id}/read", headers=inv1)
    assert marked.status_code == 200, marked.text
    assert marked.json()["unread"] is False
    with factory() as db:
        row = db.get(NotificationOutbox, uuid.UUID(row_id))
        assert row is not None and row.status.value == "failed"
        state = db.scalar(
            select(NotificationInboxState).where(
                NotificationInboxState.notification_id == uuid.UUID(row_id)
            )
        )
        assert state is not None and state.read_at is not None


def test_migration_0039_notification_inbox_states(tmp_path, monkeypatch) -> None:
    db_path = tmp_path / "migration-0039.db"
    url = f"sqlite:///{db_path}"
    monkeypatch.setenv("DATABASE_URL", url)
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(BACKEND_DIR / "migrations"))
    config.set_main_option("prepend_sys_path", str(BACKEND_DIR))
    config.set_main_option("sqlalchemy.url", url)
    command.upgrade(config, "0038")
    engine = create_engine(url)
    try:
        assert "notification_inbox_states" not in inspect(engine).get_table_names()
        command.upgrade(config, "head")
        inspector = inspect(engine)
        assert "notification_inbox_states" in inspector.get_table_names()
        columns = {
            col["name"]
            for col in inspector.get_columns("notification_inbox_states")
        }
        assert {
            "id",
            "notification_id",
            "user_id",
            "read_at",
            "dismissed_at",
            "created_at",
            "updated_at",
        } <= columns
        uniques = inspector.get_unique_constraints("notification_inbox_states")
        assert any(
            set(unique["column_names"]) == {"notification_id", "user_id"}
            for unique in uniques
        )
        indexes = {
            index["name"]
            for index in inspector.get_indexes("notification_inbox_states")
        }
        assert {
            "ix_notification_inbox_states_notification_id",
            "ix_notification_inbox_states_user_id",
            "ix_notification_inbox_states_user_state",
        } <= indexes
        command.downgrade(config, "0038")
        assert "notification_inbox_states" not in inspect(engine).get_table_names()
    finally:
        engine.dispose()


def test_restore_dismissed_notification_own_only_idempotent_and_archived_view(
    client, headers, register_user
) -> None:
    users = _users(client, register_user)
    inv1 = users["inv1"][0]
    inv2 = users["inv2"][0]
    inv1_id = _user_id(client, INV1_PHONE)
    notification_id = _insert_outbox(
        client,
        recipient_user_id=inv1_id,
        phone=INV1_PHONE,
        payload={"title": "Restore test", "summary": "Restore test summary"},
    )

    # Dismiss moves the row out of the active list into archived without deleting it.
    dismissed = client.post(
        f"/v1/notifications/{notification_id}/dismiss", headers=inv1
    )
    assert dismissed.status_code == 200, dismissed.text
    assert dismissed.json()["dismissed_at"] is not None
    active = _list(client, inv1, status="all")
    assert notification_id not in [item["id"] for item in active.json()["items"]]
    archived = _list(client, inv1, status="archived")
    assert archived.status_code == 200, archived.text
    archived_items = [item["id"] for item in archived.json()["items"]]
    assert archived_items == [notification_id]
    assert client.get("/v1/notifications/unread-count", headers=inv1).json()[
        "unread_count"
    ] == 0

    # Cross-user restore is forbidden and leaves the state unchanged.
    other = client.post(
        f"/v1/notifications/{notification_id}/restore", headers=inv2
    )
    assert other.status_code == 403, other.text
    assert other.json()["code"] == "FORBIDDEN"

    restored = client.post(
        f"/v1/notifications/{notification_id}/restore", headers=inv1
    )
    assert restored.status_code == 200, restored.text
    assert restored.json()["dismissed_at"] is None
    assert restored.json()["unread"] is True
    # Restore is idempotent and puts the row back in active/unread.
    again = client.post(
        f"/v1/notifications/{notification_id}/restore", headers=inv1
    )
    assert again.status_code == 200, again.text
    assert _list(client, inv1, status="archived").json()["items"] == []
    active_after = _list(client, inv1, status="all").json()["items"]
    assert [item["id"] for item in active_after] == [notification_id]
    assert client.get("/v1/notifications/unread-count", headers=inv1).json()[
        "unread_count"
    ] == 1


def test_inbox_list_renders_generic_message_templates_and_count_matches(
    client, register_user
) -> None:
    """WEB-05: ticket/other generic templates must render in the inbox list.

    Regression: the inbox summary path called render_template without importing
    it, so a Reporting Manager holding a ticket-approval notification got a 500
    from /v1/notifications while /unread-count still returned the unread count.
    """
    users = _users(client, register_user)
    manager_headers, manager_id = users["manager"]
    generic_templates = sorted(set(MESSAGE_TEMPLATES) - CODE_TEMPLATES)
    for template_key in generic_templates:
        _insert_outbox(
            client,
            recipient_user_id=manager_id,
            phone=MANAGER_PHONE,
            template_key=template_key,
            payload={
                "ticket_code": "TKT-WEB05",
                "material_code": "MAT-WEB05",
                "quantity": 1,
                "unit": "pcs",
            },
        )

    listed = _list(client, manager_headers, status="unread")
    assert listed.status_code == 200, listed.text
    body = listed.json()
    assert body["unread_count"] == len(generic_templates)
    assert len(body["items"]) == len(generic_templates)
    count = client.get("/v1/notifications/unread-count", headers=manager_headers)
    assert count.status_code == 200, count.text
    assert count.json()["unread_count"] == body["unread_count"]
    by_template = {item["template_key"]: item for item in body["items"]}
    ticket_item = by_template["ticket_approval_required"]
    assert "TKT-WEB05" in ticket_item["summary"]
    assert "waiting for manager approval" in ticket_item["summary"]
    assert ticket_item["unread"] is True
