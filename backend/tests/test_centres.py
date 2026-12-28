from __future__ import annotations

import uuid

from sqlalchemy import select

from app.db.models import Address, AuditLog, NotificationOutbox
from tests.conftest import ADMIN_PHONE, FIELD_PHONE


def test_legacy_client_post_office_name_only_writes_post_office(
    client,
    headers,
    register_user,
    grant_role,
    make_submission,
    extract_submission,
    decide_request,
):
    """T7/WEB-01: old clients sending only post_office_name still work."""
    register_user(phone=FIELD_PHONE, key="t7-reg-field")
    register_user(phone=ADMIN_PHONE, name="Meera Joshi", key="t7-reg-admin")
    grant_role(ADMIN_PHONE, "master_data_admin")
    submission = make_submission(key="t7-legacy-sub")
    extract_submission(submission["id"])

    response = client.post(
        "/v1/centres/proposals",
        json={
            "submission_id": submission["id"],
            "requested_by_phone": FIELD_PHONE,
            "centre": {
                "centre_name": "Legacy Post Office Clinic",
                "phones": ["+919876543210"],
                "services": ["X-ray"],
            },
            "address": {
                "line1": "1 Legacy Road",
                "district": "Pune",
                "pin": "411001",
                "post_office_name": "Legacy Post Office",
            },
        },
        headers={
            **headers,
            "X-Actor-Phone": FIELD_PHONE,
            "Idempotency-Key": "t7-legacy-create",
        },
    )
    assert response.status_code == 201, response.text
    proposed = response.json()["proposed_values"]["address"]
    assert proposed["post_office"] == "Legacy Post Office"
    # The legacy field stays accepted and visible in the API.
    assert proposed["post_office_name"] == "Legacy Post Office"

    result = decide_request(response.json()["id"], key="t7-legacy-create-decide")
    centre_id = result["centre_id"]
    centre = client.get(f"/v1/centres/{centre_id}", headers=headers).json()
    assert centre["address"]["post_office"] == "Legacy Post Office"

    update = client.post(
        f"/v1/centres/{centre_id}/change-requests",
        json={
            "requested_by_phone": FIELD_PHONE,
            "changes": {},
            "address": {"post_office_name": "Legacy Updated Office"},
        },
        headers={
            **headers,
            "X-Actor-Phone": FIELD_PHONE,
            "Idempotency-Key": "t7-legacy-update",
        },
    )
    assert update.status_code == 201, update.text
    update_address = update.json()["proposed_values"]["address"]
    assert update_address["post_office"] == "Legacy Updated Office"
    assert update_address["post_office_name"] == "Legacy Updated Office"

    decide_request(update.json()["id"], key="t7-legacy-update-decide")
    updated = client.get(f"/v1/centres/{centre_id}", headers=headers).json()
    assert updated["address"]["post_office"] == "Legacy Updated Office"


def test_centre_read_falls_back_to_post_office_name(
    client, headers, approved_centre
):
    """T7/WEB-01: reads prefer post_office and fall back to post_office_name."""
    centre_id = approved_centre["id"]
    address_id = approved_centre["address"]["id"]
    with client.app.state.session_factory() as db:
        address = db.get(Address, uuid.UUID(address_id))
        assert address is not None
        address.post_office = None
        address.post_office_name = "Legacy Only Office"
        db.commit()

    centre = client.get(f"/v1/centres/{centre_id}", headers=headers).json()
    assert centre["address"]["post_office"] == "Legacy Only Office"
    assert centre["address"]["post_office_name"] == "Legacy Only Office"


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
    assert client.get("/v1/centres", headers={**headers, "X-Actor-Phone": FIELD_PHONE}).json()["items"] == []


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
    proposal_rows = [
        row for row in outbox if row.template_key == "centre_proposal_approved"
    ]
    assert len(proposal_rows) == 1
    # Submission creation now also queues its own receipt notice (FR-021a).
    assert "submission_received" in {row.template_key for row in outbox}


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
        headers={**headers, "X-Actor-Phone": FIELD_PHONE, "Idempotency-Key": "update-1"},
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


def test_update_rejects_blank_or_mistyped_required_fields(
    client, headers, approved_centre
):
    blank = client.post(
        f"/v1/centres/{approved_centre['id']}/change-requests",
        json={
            "requested_by_phone": FIELD_PHONE,
            "changes": {"centre_name": "   "},
        },
        headers={**headers, "X-Actor-Phone": FIELD_PHONE, "Idempotency-Key": "update-blank"},
    )
    assert blank.status_code == 422, blank.text
    assert blank.json()["code"] == "VALIDATION_FAILED"

    mistyped = client.post(
        f"/v1/centres/{approved_centre['id']}/change-requests",
        json={
            "requested_by_phone": FIELD_PHONE,
            "changes": {"phones": "not-a-list"},
        },
        headers={**headers, "X-Actor-Phone": FIELD_PHONE, "Idempotency-Key": "update-mistyped"},
    )
    assert mistyped.status_code == 422, mistyped.text
    assert mistyped.json()["code"] == "VALIDATION_FAILED"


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
        headers={**headers, "X-Actor-Phone": FIELD_PHONE, "Idempotency-Key": "update-nonreviewer"},
    )
    assert request_response.status_code == 201

    response = client.post(
        f"/v1/change-requests/{request_response.json()['id']}/decision",
        json={
            "decision": "approve",
            "reviewer_phone": FIELD_PHONE,
        },
        headers={**headers, "X-Actor-Phone": FIELD_PHONE, "Idempotency-Key": "decision-nonreviewer"},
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
        headers={**headers, "X-Actor-Phone": FIELD_PHONE, "Idempotency-Key": "proposal-mandatory"},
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

    pending = client.get("/v1/change-requests", headers={**headers, "X-Actor-Phone": FIELD_PHONE}).json()
    assert len(pending["items"]) == 1
    assert pending["items"][0]["status"] == "pending"

    approved = client.get(
        "/v1/change-requests?status=approved", headers={**headers, "X-Actor-Phone": FIELD_PHONE}
    ).json()
    assert approved["items"] == []


def test_partial_address_update_preserves_omitted_fields(
    client, headers, approved_centre, decide_request
):
    # Cleanup (ex-#4): an address update naming only `pin` changed must not
    # null line1/locality/state/post_office that were not sent.
    centre_id = approved_centre["id"]
    before = client.get(f"/v1/centres/{centre_id}", headers=headers).json()["address"]

    created = client.post(
        f"/v1/centres/{centre_id}/change-requests",
        json={
            "requested_by_phone": FIELD_PHONE,
            "changes": {},
            "address": {"pin": "411002"},
        },
        headers={**headers, "X-Actor-Phone": FIELD_PHONE, "Idempotency-Key": "partial-address-1"},
    )
    assert created.status_code == 201, created.text
    assert created.json()["proposed_values"]["address"] == {"pin": "411002"}

    decide_request(created.json()["id"], key="partial-address-decide")
    after = client.get(f"/v1/centres/{centre_id}", headers=headers).json()["address"]
    assert after["pin"] == "411002"
    assert after["line1"] == before["line1"]
    assert after["locality"] == before["locality"]
    assert after["state"] == before["state"]
    assert after["post_office"] == before["post_office"]
    assert after["district"] == before["district"]


def test_explicit_null_clears_optional_but_not_mandatory_address_field(
    client, headers, approved_centre, decide_request
):
    centre_id = approved_centre["id"]

    cleared = client.post(
        f"/v1/centres/{centre_id}/change-requests",
        json={
            "requested_by_phone": FIELD_PHONE,
            "changes": {},
            "address": {"locality": None},
        },
        headers={**headers, "X-Actor-Phone": FIELD_PHONE, "Idempotency-Key": "partial-address-clear"},
    )
    assert cleared.status_code == 201, cleared.text
    decide_request(cleared.json()["id"], key="partial-address-clear-decide")
    after = client.get(f"/v1/centres/{centre_id}", headers=headers).json()["address"]
    assert after["locality"] is None
    assert after["district"] == "Pune"

    blanked_mandatory = client.post(
        f"/v1/centres/{centre_id}/change-requests",
        json={
            "requested_by_phone": FIELD_PHONE,
            "changes": {},
            "address": {"pin": None},
        },
        headers={**headers, "X-Actor-Phone": FIELD_PHONE, "Idempotency-Key": "partial-address-blank-pin"},
    )
    assert blanked_mandatory.status_code == 422, blanked_mandatory.text
    assert blanked_mandatory.json()["code"] == "MANDATORY_FIELDS_MISSING"
