"""IU-007: approver coverage guard, recovery and escalation route data.

Verifies the selected operational policy grounded in existing global approval
roles and the four-eyes rule: at least two active normal approvers
(inventory_user, master_data_admin, system_admin) and two active override
approvers (inventory_user, system_admin) must remain; removing/deactivating an
approver below either minimum is rejected; assigning another active approver
recovers existing orphaned proposals and enqueues approval notifications.
"""

from __future__ import annotations

import uuid

from sqlalchemy import select

from app.db.models import AuditLog, NotificationOutbox, User, UserStatus
from tests.conftest import ADMIN_PHONE
from tests.step5_support import add_material, in_progress_ticket
from tests.test_mw13_security import _register_and_login

SECOND_PHONE = "+919700000702"
THIRD_PHONE = "+919700000703"
SOLE_PHONE = "+919700000704"
RECOVERY_PHONE = "+919700000705"


def _create_user(client, headers, phone: str, name: str, roles: list[str], key: str):
    response = client.post(
        "/v1/users",
        json={
            "phone": phone,
            "name": name,
            "status": "active",
            "roles": roles,
        },
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _coverage(client, headers):
    response = client.get("/v1/admin/approval-coverage", headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


def test_coverage_endpoint_guard_and_role_decisions(
    client, headers, approved_centre, mobile_headers
) -> None:
    # approved_centre seeds the shared admin with master_data_admin +
    # system_admin: one active person covering both groups.
    initial = _coverage(client, headers)
    assert initial["minimum_required"] == 2
    assert initial["normal_approver_count"] == 1
    assert initial["override_approver_count"] == 1
    assert initial["normal_covered"] is False
    assert initial["override_covered"] is False
    assert initial["needs_attention"] is True
    assert len(initial["active_approvers"]) == 1
    assert {"master_data_admin", "system_admin"} <= set(
        initial["active_approvers"][0]["roles"]
    )

    denied = client.get(
        "/v1/admin/approval-coverage", headers=mobile_headers
    )
    assert denied.status_code == 403, denied.text
    assert denied.json()["code"] == "FORBIDDEN"

    second = _create_user(
        client,
        headers,
        SECOND_PHONE,
        "Second Inventory Approver",
        ["inventory_user"],
        "iu007-second-create",
    )
    second_id = second["id"]
    covered = _coverage(client, headers)
    assert covered["normal_approver_count"] == 2
    assert covered["override_approver_count"] == 2
    assert covered["normal_covered"] is True
    assert covered["override_covered"] is True
    assert covered["needs_attention"] is False
    assert {row["name"] for row in covered["active_approvers"]} >= {
        "Second Inventory Approver"
    }

    # The second approver is currently required: suspending them would leave
    # the shared admin as the sole normal/override approver.
    for payload, expected_field in (
        ({"status": "suspended"}, "status"),
        ({"roles": ["reporting_manager"]}, "roles"),
    ):
        blocked = client.patch(
            f"/v1/users/{second_id}",
            json=payload,
            headers=headers,
        )
        assert blocked.status_code == 409, blocked.text
        body = blocked.json()
        assert body["code"] == "APPROVER_COVERAGE_REQUIRED"
        assert body["fields"][0]["field"] == expected_field
        assert "assign_another_approver" in body["allowed_actions"]
        assert "view_approval_coverage" in body["allowed_actions"]

    still_active = client.get("/v1/users", headers=headers).json()
    assert next(u for u in still_active if u["id"] == second_id)["status"] == "active"

    # Non-coverage edits still work for the same active approver.
    renamed = client.patch(
        f"/v1/users/{second_id}",
        json={"name": "Second Inventory Approver Renamed"},
        headers=headers,
    )
    assert renamed.status_code == 200, renamed.text

    # A third active approver allows suspending one while keeping two.
    _create_user(
        client,
        headers,
        THIRD_PHONE,
        "Third Inventory Approver",
        ["inventory_user"],
        "iu007-third-create",
    )
    allowed = client.patch(
        f"/v1/users/{second_id}",
        json={"status": "suspended"},
        headers=headers,
    )
    assert allowed.status_code == 200, allowed.text
    after = _coverage(client, headers)
    assert after["normal_approver_count"] == 2
    assert after["override_approver_count"] == 2
    assert after["needs_attention"] is False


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


def test_assigning_another_approver_recovers_orphaned_movement(
    client, headers, approved_centre, register_user
) -> None:
    location = _location(client, headers, "IU007-LOC", key="iu007-loc")
    material = _material(
        client,
        headers,
        "IU007-MAT",
        location["id"],
        key="iu007-mat",
    )
    sole_headers, sole_id = _register_and_login(
        client,
        register_user,
        SOLE_PHONE,
        name="IU007 Sole Admin",
        roles=("system_admin",),
        key="iu007-sole",
    )
    factory = client.app.state.session_factory
    with factory() as db:
        shared_admin = db.scalar(select(User).where(User.phone == ADMIN_PHONE))
        assert shared_admin is not None
        shared_admin.status = UserStatus.SUSPENDED
        db.commit()

    ticket = in_progress_ticket(
        client,
        sole_headers,
        approved_centre["id"],
        sole_headers,
        key="iu007-ticket",
    )
    added = add_material(
        client,
        sole_headers,
        ticket["id"],
        material["id"],
        transaction_type="returned",
        quantity=1,
        key="iu007-material",
    )
    assert added.status_code == 201, added.text
    txn_id = added.json()["id"]
    assert added.json()["no_approver_available"] is True

    orphaned_coverage = _coverage(client, sole_headers)
    assert orphaned_coverage["normal_approver_count"] == 1
    assert orphaned_coverage["override_approver_count"] == 1
    assert orphaned_coverage["needs_attention"] is True

    # System admin creates another active inventory approver; this both
    # restores coverage and recovers the already-orphaned proposal.
    recovery_user = _create_user(
        client,
        sole_headers,
        RECOVERY_PHONE,
        "Recovered Approver",
        ["inventory_user"],
        "iu007-recovery-create",
    )
    recovery_id = recovery_user["id"]

    recovered_coverage = _coverage(client, sole_headers)
    assert recovered_coverage["normal_approver_count"] == 2
    assert recovered_coverage["override_approver_count"] == 2
    assert recovered_coverage["needs_attention"] is False

    detail = client.get(
        f"/v1/inventory/transactions/{txn_id}", headers=sole_headers
    )
    assert detail.status_code == 200, detail.text
    assert detail.json()["no_approver_available"] is False

    with factory() as db:
        outbox = db.scalars(
            select(NotificationOutbox).where(
                NotificationOutbox.event == "material_pending_approval",
                NotificationOutbox.dedupe_key
                == f"material_pending_approval:{txn_id}:{recovery_id}",
            )
        ).all()
        assert len(outbox) == 1
        assert str(outbox[0].recipient_user_id) == recovery_id
        resolved = db.scalar(
            select(AuditLog).where(
                AuditLog.action == "inventory.no_approver_resolved",
                AuditLog.entity_id == uuid.UUID(txn_id),
            )
        )
        assert resolved is not None
        assert resolved.after["recipient_user_ids"] == [recovery_id]

    # The newly eligible approver can now decide the recovered movement.
    decided = client.post(
        f"/v1/inventory/transactions/{txn_id}/decision",
        json={
            "decision": "approve",
            "comment": "Recovered after second approver assignment.",
            "reviewer_phone": RECOVERY_PHONE,
        },
        headers={
            **headers,
            "X-Actor-Phone": RECOVERY_PHONE,
            "Idempotency-Key": "iu007-recovery-approve",
        },
    )
    assert decided.status_code == 200, decided.text
    assert decided.json()["status"] == "approved"
