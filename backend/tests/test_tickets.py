from __future__ import annotations

from typing import Any

from sqlalchemy import select

from tests.conftest import ADMIN_PHONE, DASHBOARD_PASSWORD, FIELD_PHONE, MOBILE_PHONE
from app.db.models import Address, Centre, NotificationOutbox, Team, TeamMember, User
from app.services import auth as auth_service


def _service_type(client, headers, code: str) -> dict[str, Any]:
    response = client.get("/v1/service-types", headers=headers)
    assert response.status_code == 200, response.text
    return next(item for item in response.json() if item["code"] == code)


def _create_ticket(
    client,
    headers,
    centre_id: str,
    service_type_id: str,
    *,
    key: str,
    summary: str = "Annual maintenance visit",
    equipment_id: str | None = None,
) -> dict[str, Any]:
    body: dict[str, Any] = {
        "centre_id": centre_id,
        "service_type_id": service_type_id,
        "summary": summary,
    }
    if equipment_id is not None:
        body["equipment_id"] = equipment_id
    response = client.post(
        "/v1/tickets",
        json=body,
        headers={**headers, "Idempotency-Key": key},
    )
    return response


def test_approval_service_type_creates_a_pending_ticket(
    client, headers, approved_centre, mobile_headers
):
    amc = _service_type(client, headers, "amc")
    response = _create_ticket(
        client,
        mobile_headers,
        approved_centre["id"],
        amc["id"],
        key="ticket-1",
    )
    assert response.status_code == 201, response.text
    ticket = response.json()
    assert ticket["code"].startswith("TKT-")
    assert ticket["status"] == "pending_approval"
    assert ticket["approval_state"] == "pending"
    assert ticket["service_type_code"] == "amc"
    assert ticket["events"][0]["event_type"] == "ticket.created"


def test_business_development_ticket_is_approved_immediately(
    client, headers, approved_centre, mobile_headers
):
    bd = _service_type(client, headers, "business_development")
    response = _create_ticket(
        client,
        mobile_headers,
        approved_centre["id"],
        bd["id"],
        key="ticket-bd",
    )
    assert response.status_code == 201, response.text
    ticket = response.json()
    assert ticket["status"] == "approved"
    assert ticket["approval_state"] == "not_required"
    assert ticket["approved_at"] is not None


def test_ticket_notifications_are_queued(
    client, headers, approved_centre, mobile_headers
):
    factory = client.app.state.session_factory
    with factory() as db:
        mobile = db.scalar(select(User).where(User.phone == MOBILE_PHONE))
        admin = db.scalar(select(User).where(User.phone == ADMIN_PHONE))
        assert mobile is not None and admin is not None
        team = Team(name="Pune service team", manager_user_id=admin.id)
        db.add(team)
        db.flush()
        db.add(TeamMember(team_id=team.id, user_id=mobile.id))
        db.commit()

    amc = _service_type(client, headers, "amc")
    created = _create_ticket(
        client,
        mobile_headers,
        approved_centre["id"],
        amc["id"],
        key="ticket-notify",
    )
    assert created.status_code == 201, created.text
    assert created.json()["manager_user_id"] is not None

    with factory() as db:
        templates = {
            row.template_key
            for row in db.scalars(select(NotificationOutbox)).all()
            if row.payload.get("ticket_id") == created.json()["id"]
        }
    assert {"ticket_pending_approval", "ticket_approval_required"} <= templates

    approved = client.post(
        f"/v1/tickets/{created.json()['id']}/decision",
        json={"decision": "approve", "reviewer_phone": ADMIN_PHONE},
        headers={**headers, "Idempotency-Key": "ticket-notify-decision"},
    )
    assert approved.status_code == 200, approved.text
    with factory() as db:
        templates = {
            row.template_key
            for row in db.scalars(select(NotificationOutbox)).all()
            if row.payload.get("ticket_id") == created.json()["id"]
        }
    assert "ticket_approved" in templates


def test_manager_approves_and_field_user_starts_the_ticket(
    client, headers, approved_centre, mobile_headers
):
    amc = _service_type(client, headers, "amc")
    created = _create_ticket(
        client,
        mobile_headers,
        approved_centre["id"],
        amc["id"],
        key="ticket-lifecycle",
    )
    assert created.status_code == 201, created.text
    ticket_id = created.json()["id"]

    decision = client.post(
        f"/v1/tickets/{ticket_id}/decision",
        json={"decision": "approve", "comment": "Approved for the AMC visit."},
        headers={
            **headers,
            "X-Actor-Phone": ADMIN_PHONE,
            "Idempotency-Key": "ticket-decision-1",
        },
    )
    assert decision.status_code == 200, decision.text
    approved = decision.json()
    assert approved["status"] == "approved"
    assert approved["approval_state"] == "approved"
    assert any(event["event_type"] == "ticket.approve" for event in approved["events"])

    started = client.patch(
        f"/v1/tickets/{ticket_id}/status",
        json={"status": "in_progress", "note": "Reached the centre."},
        headers={**mobile_headers, "Idempotency-Key": "ticket-start"},
    )
    assert started.status_code == 200, started.text
    assert started.json()["status"] == "in_progress"
    assert started.json()["started_at"] is not None

    completed = client.patch(
        f"/v1/tickets/{ticket_id}/status",
        json={"status": "completed", "note": "Service completed."},
        headers={**mobile_headers, "Idempotency-Key": "ticket-complete"},
    )
    assert completed.status_code == 409, completed.text
    assert completed.json()["code"] == "COMPLETION_ENDPOINT_REQUIRED"


def _set_password(client, phone: str, password: str = DASHBOARD_PASSWORD) -> None:
    factory = client.app.state.session_factory
    with factory() as db:
        user = db.scalar(select(User).where(User.phone == phone))
        assert user is not None
        auth_service.set_password(db, user, password)


def test_master_data_admin_cannot_decide_ticket(
    client, headers, approved_centre, mobile_headers, grant_role
):
    grant_role(FIELD_PHONE, "master_data_admin")
    _set_password(client, FIELD_PHONE)
    login = client.post(
        "/v1/auth/login",
        json={"phone": FIELD_PHONE, "password": DASHBOARD_PASSWORD},
    )
    assert login.status_code == 200, login.text
    token = login.json()["access_token"]

    amc = _service_type(client, headers, "amc")
    created = _create_ticket(
        client,
        mobile_headers,
        approved_centre["id"],
        amc["id"],
        key="ticket-master-admin",
    )
    assert created.status_code == 201, created.text

    response = client.post(
        f"/v1/tickets/{created.json()['id']}/decision",
        json={"decision": "approve", "comment": "Not a ticket approver."},
        headers={
            "Authorization": f"Bearer {token}",
            "Idempotency-Key": "decision-master-admin",
        },
    )
    assert response.status_code == 403, response.text
    assert response.json()["code"] == "FORBIDDEN"


def test_only_assigned_manager_can_decide(
    client, headers, approved_centre, mobile_headers, register_user, grant_role
):
    manager_b_phone = "+919811111111"
    register_user(phone=manager_b_phone, name="Other Manager", key="reg-manager-b")
    grant_role(FIELD_PHONE, "reporting_manager")
    grant_role(manager_b_phone, "reporting_manager")
    _set_password(client, FIELD_PHONE)
    _set_password(client, manager_b_phone)

    factory = client.app.state.session_factory
    with factory() as db:
        field_user = db.scalar(select(User).where(User.phone == FIELD_PHONE))
        mobile_user = db.scalar(select(User).where(User.phone == MOBILE_PHONE))
        assert field_user is not None and mobile_user is not None
        team = Team(name="Manager A team", manager_user_id=field_user.id)
        db.add(team)
        db.flush()
        db.add(TeamMember(team_id=team.id, user_id=mobile_user.id))
        db.commit()

    amc = _service_type(client, headers, "amc")
    created = _create_ticket(
        client,
        mobile_headers,
        approved_centre["id"],
        amc["id"],
        key="ticket-scope",
    )
    assert created.status_code == 201, created.text
    ticket_id = created.json()["id"]
    assert created.json()["manager_user_id"] == str(field_user.id)

    manager_b = client.post(
        "/v1/auth/login",
        json={"phone": manager_b_phone, "password": DASHBOARD_PASSWORD},
    ).json()["access_token"]
    denied = client.post(
        f"/v1/tickets/{ticket_id}/decision",
        json={"decision": "approve", "comment": "Wrong manager."},
        headers={
            "Authorization": f"Bearer {manager_b}",
            "Idempotency-Key": "decision-other-manager",
        },
    )
    assert denied.status_code == 403, denied.text
    assert denied.json()["code"] == "FORBIDDEN"

    manager_a = client.post(
        "/v1/auth/login",
        json={"phone": FIELD_PHONE, "password": DASHBOARD_PASSWORD},
    ).json()["access_token"]
    allowed = client.post(
        f"/v1/tickets/{ticket_id}/decision",
        json={"decision": "approve", "comment": "Assigned manager."},
        headers={
            "Authorization": f"Bearer {manager_a}",
            "Idempotency-Key": "decision-assigned-manager",
        },
    )
    assert allowed.status_code == 200, allowed.text
    assert allowed.json()["status"] == "approved"


def test_field_user_cannot_approve(client, headers, approved_centre, mobile_headers):
    amc = _service_type(client, headers, "amc")
    created = _create_ticket(
        client,
        mobile_headers,
        approved_centre["id"],
        amc["id"],
        key="ticket-no-approve",
    )
    assert created.status_code == 201, created.text

    response = client.post(
        f"/v1/tickets/{created.json()['id']}/decision",
        json={"decision": "approve"},
        headers={**mobile_headers, "Idempotency-Key": "ticket-no-approve-2"},
    )
    assert response.status_code == 403, response.text
    assert response.json()["code"] == "FORBIDDEN"


def test_returned_ticket_can_be_corrected_and_resubmitted(
    client, headers, approved_centre, mobile_headers
):
    amc = _service_type(client, headers, "amc")
    created = _create_ticket(
        client,
        mobile_headers,
        approved_centre["id"],
        amc["id"],
        key="ticket-return",
    )
    ticket_id = created.json()["id"]

    returned = client.post(
        f"/v1/tickets/{ticket_id}/decision",
        json={
            "decision": "return",
            "comment": "Add the equipment serial number.",
            "reviewer_phone": ADMIN_PHONE,
        },
        headers={**headers, "Idempotency-Key": "ticket-return-decision"},
    )
    assert returned.status_code == 200, returned.text
    assert returned.json()["status"] == "awaiting_information"
    assert returned.json()["approval_state"] == "returned"

    resubmitted = client.patch(
        f"/v1/tickets/{ticket_id}/status",
        json={"status": "pending_approval", "note": "Serial number added."},
        headers={**mobile_headers, "Idempotency-Key": "ticket-resubmit"},
    )
    assert resubmitted.status_code == 200, resubmitted.text
    assert resubmitted.json()["status"] == "pending_approval"
    assert resubmitted.json()["approval_state"] == "pending"
    assert resubmitted.json()["approved_at"] is None

    approved = client.post(
        f"/v1/tickets/{ticket_id}/decision",
        json={"decision": "approve", "reviewer_phone": ADMIN_PHONE},
        headers={**headers, "Idempotency-Key": "ticket-return-approve"},
    )
    assert approved.status_code == 200, approved.text
    assert approved.json()["status"] == "approved"
    assert approved.json()["approval_state"] == "approved"


def test_return_and_reject_require_a_non_blank_note(
    client, headers, approved_centre, mobile_headers
):
    amc = _service_type(client, headers, "amc")
    created = _create_ticket(
        client,
        mobile_headers,
        approved_centre["id"],
        amc["id"],
        key="ticket-reason-required",
    )
    assert created.status_code == 201, created.text
    ticket_id = created.json()["id"]

    for decision, payload in (
        ("reject", {"comment": None}),
        ("reject", {"comment": ""}),
        ("reject", {"comment": "   "}),
        ("return", {"comment": None}),
        ("return", {"comment": "   "}),
    ):
        body = {"decision": decision, "reviewer_phone": ADMIN_PHONE, **payload}
        blocked = client.post(
            f"/v1/tickets/{ticket_id}/decision",
            json=body,
            headers={
                **headers,
                "Idempotency-Key": f"ticket-reason-{decision}-{len(str(payload))}",
            },
        )
        assert blocked.status_code == 422, blocked.text
        error = blocked.json()
        assert error["code"] == "VALIDATION_FAILED"
        assert [item["field"] for item in error["fields"]] == ["comment"]

    detail = client.get(f"/v1/tickets/{ticket_id}", headers=headers)
    assert detail.status_code == 200, detail.text
    assert detail.json()["status"] == "pending_approval"
    assert [event["event_type"] for event in detail.json()["events"]] == [
        "ticket.created"
    ]

    rejected = client.post(
        f"/v1/tickets/{ticket_id}/decision",
        json={
            "decision": "reject",
            "comment": "Duplicate request for this centre.",
            "reviewer_phone": ADMIN_PHONE,
        },
        headers={**headers, "Idempotency-Key": "ticket-reason-reject-ok"},
    )
    assert rejected.status_code == 200, rejected.text
    assert rejected.json()["status"] == "rejected"
    reject_event = next(
        event
        for event in rejected.json()["events"]
        if event["event_type"] == "ticket.reject"
    )
    assert reject_event["comment"] == "Duplicate request for this centre."


def test_invalid_transition_is_rejected(client, headers, approved_centre, mobile_headers):
    bd = _service_type(client, headers, "business_development")
    created = _create_ticket(
        client,
        mobile_headers,
        approved_centre["id"],
        bd["id"],
        key="ticket-transition",
    )
    ticket_id = created.json()["id"]

    first = client.patch(
        f"/v1/tickets/{ticket_id}/status",
        json={"status": "in_progress"},
        headers={**mobile_headers, "Idempotency-Key": "ticket-t1"},
    )
    assert first.status_code == 200, first.text

    invalid = client.patch(
        f"/v1/tickets/{ticket_id}/status",
        json={"status": "approved"},
        headers={**mobile_headers, "Idempotency-Key": "ticket-t2"},
    )
    assert invalid.status_code == 409, invalid.text
    assert invalid.json()["code"] == "INVALID_TICKET_TRANSITION"


def test_field_user_lists_only_their_own_tickets(
    client, headers, approved_centre, mobile_headers
):
    bd = _service_type(client, headers, "business_development")
    own = _create_ticket(
        client,
        mobile_headers,
        approved_centre["id"],
        bd["id"],
        key="ticket-own",
    )
    assert own.status_code == 201, own.text

    other = _create_ticket(
        client,
        {**headers, "X-Actor-Phone": FIELD_PHONE},
        approved_centre["id"],
        bd["id"],
        key="ticket-other",
        summary="Another visitor's ticket",
    )
    assert other.status_code == 201, other.text

    # The service caller created the second ticket for FIELD_PHONE.
    assert other.json()["visitor_user_id"] != own.json()["visitor_user_id"]

    listing = client.get("/v1/tickets", headers=mobile_headers)
    assert listing.status_code == 200, listing.text
    ids = {item["id"] for item in listing.json()["items"]}
    assert own.json()["id"] in ids
    assert other.json()["id"] not in ids

    # An approver sees every ticket.
    service_listing = client.get("/v1/tickets", headers=headers)
    assert service_listing.status_code == 200, service_listing.text
    service_ids = {item["id"] for item in service_listing.json()["items"]}
    assert {own.json()["id"], other.json()["id"]} <= service_ids


def test_ticket_links_to_equipment_at_the_centre(
    client, headers, approved_centre, mobile_headers
):
    model = client.post(
        "/v1/models",
        json={"product_code": "ANITA-MRI-1", "name": "Anita MRI 1"},
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE},
    )
    assert model.status_code == 201, model.text

    equipment = client.post(
        "/v1/equipment",
        json={
            "centre_id": approved_centre["id"],
            "model_id": model.json()["id"],
            "serial_number": "MRI-778812",
        },
        headers={
            **headers,
            "X-Actor-Phone": ADMIN_PHONE,
            "Idempotency-Key": "ticket-equipment",
        },
    )
    assert equipment.status_code == 201, equipment.text

    amc = _service_type(client, headers, "amc")
    created = _create_ticket(
        client,
        mobile_headers,
        approved_centre["id"],
        amc["id"],
        key="ticket-with-equipment",
        equipment_id=equipment.json()["id"],
    )
    assert created.status_code == 201, created.text
    assert created.json()["equipment_id"] == equipment.json()["id"]
    assert created.json()["centre_name"] == approved_centre["centre_name"]
    assert created.json()["equipment_label"] == "MRI-778812"

    detail = client.get(
        f"/v1/tickets/{created.json()['id']}",
        headers=mobile_headers,
    )
    assert detail.status_code == 200, detail.text
    assert detail.json()["events"][0]["event_type"] == "ticket.created"


def test_equipment_from_another_centre_is_rejected(
    client, headers, approved_centre, mobile_headers
):
    # A ticket may only point at equipment recorded at the same centre.
    model = client.post(
        "/v1/models",
        json={"product_code": "ANITA-XR-1", "name": "Anita XR 1"},
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE},
    )
    equipment = client.post(
        "/v1/equipment",
        json={
            "centre_id": approved_centre["id"],
            "model_id": model.json()["id"],
            "serial_number": "XR-1",
        },
        headers={
            **headers,
            "X-Actor-Phone": ADMIN_PHONE,
            "Idempotency-Key": "ticket-eq-xr",
        },
    )
    assert equipment.status_code == 201, equipment.text

    factory = client.app.state.session_factory
    with factory() as db:
        address = Address(
            line1="5 Station Road",
            district="Pune",
            state="Maharashtra",
            pin="411001",
        )
        db.add(address)
        db.flush()
        second = Centre(
            centre_name="Second Centre",
            phones=[],
            services=["X-ray"],
            address_id=address.id,
        )
        db.add(second)
        db.commit()
        second_centre_id = str(second.id)

    amc = _service_type(client, headers, "amc")
    response = _create_ticket(
        client,
        mobile_headers,
        second_centre_id,
        amc["id"],
        key="ticket-wrong-centre",
        equipment_id=equipment.json()["id"],
    )
    assert response.status_code == 422, response.text
    assert response.json()["code"] == "VALIDATION_FAILED"
    assert "different centre" in response.json()["detail"]
