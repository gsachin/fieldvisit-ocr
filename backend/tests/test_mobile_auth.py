from __future__ import annotations

from tests.conftest import (
    DASHBOARD_PASSWORD,
    FIELD_PHONE,
    MOBILE_PHONE,
    OCR_TEXT,
)

CENTRE = {
    "centre_name": "Shree Diagnostics",
    "owner_name": "Dr. A. Kulkarni",
    "phones": ["+919700000001"],
    "services": ["CT scan", "X-ray"],
    "working_hours": "9 AM to 8 PM",
}

ADDRESS = {
    "line1": "12 MG Road",
    "locality": "Shivajinagar",
    "district": "Pune",
    "state": "Maharashtra",
    "pin": "411001",
}


def _create(client, headers, message_id: str, sender: str = MOBILE_PHONE):
    return client.post(
        "/v1/submissions",
        json={
            "message_id": message_id,
            "sender_phone": sender,
            "kind": "centre",
            "ocr_text": OCR_TEXT,
        },
        headers={**headers, "Idempotency-Key": f"key-{message_id}"},
    )


def test_mobile_login_is_public(client, mobile_user):
    response = client.post(
        "/v1/auth/login",
        json={"phone": MOBILE_PHONE, "password": DASHBOARD_PASSWORD},
    )
    assert response.status_code == 200
    assert response.json()["user"]["phone"] == MOBILE_PHONE


def test_mobile_token_creates_and_reads_own_submission(client, mobile_headers):
    created = _create(client, mobile_headers, "mobile-1")
    assert created.status_code == 201, created.text
    submission_id = created.json()["id"]

    fetched = client.get(
        f"/v1/submissions/{submission_id}",
        headers=mobile_headers,
    )
    assert fetched.status_code == 200
    assert fetched.json()["sender_phone"] == MOBILE_PHONE


def test_mobile_token_cannot_spoof_the_sender(client, mobile_headers):
    response = _create(
        client,
        mobile_headers,
        "mobile-spoof",
        sender=FIELD_PHONE,
    )
    assert response.status_code == 403
    assert response.json()["code"] == "FORBIDDEN"


def test_mobile_token_cannot_manage_users(client, mobile_headers):
    response = client.post(
        "/v1/users/register",
        json={"phone": "+919700000099", "name": "Injected User"},
        headers={**mobile_headers, "Idempotency-Key": "mobile-register"},
    )
    assert response.status_code == 403
    assert response.json()["code"] == "FORBIDDEN"


def _create_proposal(client, headers, message_id: str = "mobile-proposal"):
    created = _create(client, headers, message_id)
    assert created.status_code == 201, created.text
    submission_id = created.json()["id"]

    extracted = client.post(
        f"/v1/submissions/{submission_id}/extract",
        json={"document_type": "centre_card"},
        headers={**headers, "Idempotency-Key": f"extract-{message_id}"},
    )
    assert extracted.status_code == 200, extracted.text

    proposal = client.post(
        "/v1/centres/proposals",
        json={
            "submission_id": submission_id,
            "centre": CENTRE,
            "address": ADDRESS,
            "location": {"latitude": 18.5204, "longitude": 73.8567},
        },
        headers={**headers, "Idempotency-Key": f"proposal-{message_id}"},
    )
    assert proposal.status_code == 201, proposal.text
    return proposal.json()


def test_mobile_field_user_cannot_decide(client, mobile_headers):
    proposal = _create_proposal(client, mobile_headers, "mobile-decision")

    decision = client.post(
        f"/v1/change-requests/{proposal['id']}/decision",
        json={
            "decision": "approve",
            "comment": "Self-approval attempt.",
            "reviewer_phone": MOBILE_PHONE,
        },
        headers={**mobile_headers, "Idempotency-Key": "mobile-decision"},
    )
    assert decision.status_code == 403
    assert decision.json()["code"] == "FORBIDDEN"


def test_mobile_field_user_sees_only_own_requests(client, mobile_headers):
    proposal = _create_proposal(client, mobile_headers, "mobile-list")

    response = client.get(
        "/v1/change-requests?status=pending",
        headers=mobile_headers,
    )
    assert response.status_code == 200
    items = response.json()["items"]
    assert any(item["id"] == proposal["id"] for item in items)
    assert all(item["requester_phone"] == MOBILE_PHONE for item in items)

    detail = client.get(
        f"/v1/change-requests/{proposal['id']}",
        headers=mobile_headers,
    )
    assert detail.status_code == 200
    assert detail.json()["requester_phone"] == MOBILE_PHONE


def test_mobile_field_user_sees_approved_request(
    client,
    mobile_headers,
    dashboard_user,
    decide_request,
):
    proposal = _create_proposal(client, mobile_headers, "mobile-approved")
    decide_request(
        proposal["id"],
        reviewer_phone=FIELD_PHONE,
        key="approve-mobile",
    )

    response = client.get(
        f"/v1/change-requests?requester_phone={MOBILE_PHONE}",
        headers=mobile_headers,
    )
    assert response.status_code == 200
    items = response.json()["items"]
    approved = [item for item in items if item["id"] == proposal["id"]]
    assert approved
    assert approved[0]["status"] == "approved"


def test_mobile_field_user_cannot_read_another_request(
    client,
    headers,
    mobile_headers,
    register_user,
    make_submission,
    extract_submission,
    make_proposal,
):
    register_user()
    submission = make_submission(message_id="other-sub", key="other-sub")
    extract_submission(submission["id"])
    other = make_proposal(submission["id"], key="other-proposal")

    response = client.get(
        f"/v1/change-requests/{other['id']}",
        headers=mobile_headers,
    )
    assert response.status_code == 403
    assert response.json()["code"] == "FORBIDDEN"


def test_mobile_token_cannot_read_another_users_submission(
    client,
    headers,
    mobile_headers,
    register_user,
    make_submission,
):
    register_user()
    other = make_submission(message_id="service-sub-1", key="service-sub-1")
    response = client.get(
        f"/v1/submissions/{other['id']}",
        headers=mobile_headers,
    )
    assert response.status_code == 403
    assert response.json()["code"] == "FORBIDDEN"


def test_service_key_still_works_for_operations(client, headers, register_user):
    from tests.conftest import ADMIN_PHONE

    register_user(phone=ADMIN_PHONE, name="Meera Joshi", key="reg-mobile-admin")
    response = client.get("/v1/change-requests?status=pending", headers=headers)
    assert response.status_code == 200

    no_actor = {k: v for k, v in headers.items() if k != "X-Actor-Phone"}
    refused = client.get("/v1/change-requests?status=pending", headers=no_actor)
    assert refused.status_code == 401, refused.text
    assert refused.json()["code"] == "ACTOR_REQUIRED"
