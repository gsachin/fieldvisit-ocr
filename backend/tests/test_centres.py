from __future__ import annotations

from sqlalchemy import select

from app.db.models import AuditLog, NotificationOutbox
from tests.conftest import ADMIN_PHONE, FIELD_PHONE


def test_proposal_does_not_create_centre(
    client,
    headers,
    register_user,
    make_submission,
    extract_submission,
    make_proposal,
):
    register_user()
    submission = make_submission()
    extract_submission(submission["id"])
    proposal = make_proposal(submission["id"])

    assert proposal["status"] == "pending"
    assert proposal["kind"] == "create"
    assert client.get("/v1/centres", headers=headers).json()["items"] == []


def test_approval_creates_master_audit_and_outbox(
    client,
    headers,
    register_user,
    grant_role,
    make_submission,
    extract_submission,
    make_proposal,
    decide_request,
):
    register_user(phone=FIELD_PHONE, key="reg-field")
    register_user(phone=ADMIN_PHONE, name="Meera Joshi", key="reg-admin")
    grant_role(ADMIN_PHONE, "master_data_admin")

    submission = make_submission()
    extract_submission(submission["id"])
    proposal = make_proposal(submission["id"])
    result = decide_request(proposal["id"])

    centre_id = result["centre_id"]
    assert centre_id is not None
    assert result["request"]["status"] == "approved"

    centre = client.get(f"/v1/centres/{centre_id}", headers=headers).json()
    assert centre["centre_name"] == "Shree Diagnostics"
    assert centre["version"] == 1
    assert centre["address"]["pin"] == "411001"
    assert centre["address"]["verification_status"] == "confirmed"

    factory = client.app.state.session_factory
    with factory() as db:
        audits = db.scalars(select(AuditLog)).all()
        outbox = db.scalars(select(NotificationOutbox)).all()

    actions = {row.action for row in audits}
    assert "change_request.created" in actions
    assert "centre.created" in actions
    assert "change_request.approved" in actions
    assert len(outbox) == 1
    assert outbox[0].template_key == "centre_proposal_approved"


def test_update_requires_approval_and_increments_version(
    client,
    headers,
    approved_centre,
    decide_request,
):
    centre = approved_centre
    response = client.post(
        f"/v1/centres/{centre['id']}/change-requests",
        json={
            "requested_by_phone": FIELD_PHONE,
            "changes": {"centre_name": "Shree Diagnostics & Imaging"},
            "reason": "Centre expanded.",
        },
        headers={**headers, "Idempotency-Key": "update-1"},
    )
    assert response.status_code == 201, response.text
    change_request = response.json()
    assert change_request["status"] == "pending"
    assert (
        change_request["previous_values"]["centre"]["centre_name"]
        == "Shree Diagnostics"
    )

    unchanged = client.get(f"/v1/centres/{centre['id']}", headers=headers).json()
    assert unchanged["centre_name"] == "Shree Diagnostics"
    assert unchanged["version"] == 1

    decide_request(change_request["id"], key="decision-update")

    updated = client.get(f"/v1/centres/{centre['id']}", headers=headers).json()
    assert updated["centre_name"] == "Shree Diagnostics & Imaging"
    assert updated["version"] == 2


def test_non_reviewer_cannot_decide(
    client,
    headers,
    approved_centre,
):
    request_response = client.post(
        f"/v1/centres/{approved_centre['id']}/change-requests",
        json={
            "requested_by_phone": FIELD_PHONE,
            "changes": {"working_hours": "10 AM to 6 PM"},
        },
        headers={**headers, "Idempotency-Key": "update-nonreviewer"},
    )
    assert request_response.status_code == 201

    response = client.post(
        f"/v1/change-requests/{request_response.json()['id']}/decision",
        json={
            "decision": "approve",
            "reviewer_phone": FIELD_PHONE,
        },
        headers={**headers, "Idempotency-Key": "decision-nonreviewer"},
    )
    assert response.status_code == 403
    assert response.json()["code"] == "FORBIDDEN"


def test_mandatory_fields_missing(
    client,
    headers,
    register_user,
    make_submission,
    extract_submission,
):
    register_user()
    submission = make_submission(key="sub-mandatory")
    extract_submission(submission["id"])

    response = client.post(
        "/v1/centres/proposals",
        json={
            "submission_id": submission["id"],
            "requested_by_phone": FIELD_PHONE,
            "centre": {
                "centre_name": "Shree Diagnostics",
                "phones": ["+919876543210"],
            },
            "address": {
                "line1": "12 MG Road",
                "district": "Pune",
                "pin": None,
            },
        },
        headers={**headers, "Idempotency-Key": "proposal-mandatory"},
    )
    assert response.status_code == 422
    body = response.json()
    assert body["code"] == "MANDATORY_FIELDS_MISSING"
    assert {field["field"] for field in body["fields"]} == {"address.pin"}


def test_queue_lists_pending_requests(
    client,
    headers,
    register_user,
    make_submission,
    extract_submission,
    make_proposal,
):
    register_user()
    submission = make_submission(key="sub-queue")
    extract_submission(submission["id"])
    make_proposal(submission["id"], key="proposal-queue")

    pending = client.get("/v1/change-requests", headers=headers).json()
    assert len(pending["items"]) == 1
    assert pending["items"][0]["status"] == "pending"

    approved = client.get(
        "/v1/change-requests?status=approved", headers=headers
    ).json()
    assert approved["items"] == []
