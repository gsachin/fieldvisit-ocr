"""Regression tests for the medium/low defect pass (register §7).

Covers #5 duplicate centre_code, #6 upload size streaming, #8 orphan
compensation, #10 evidence after terminal ticket, #15 feedback recipient,
#21 duplicate employee_code, #23 production docs, #24 shared_at, #25 audit
request_id width, #29 stale centre update, #30 OCR bound, #31 filename and
accuracy bounds, #32 signed adjustments. Race locks (#19/#20) are DB-level
on PostgreSQL like #18; the sequential double-decide paths are asserted.
"""

from __future__ import annotations

import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from datetime import datetime, timedelta, timezone

from app.api import idempotency
from app.config import Settings
from app.db.models import AuditLog, IdempotencyKey, NotificationOutbox, User
from app.main import create_app
from app.services import audit
from tests.conftest import ADMIN_PHONE, FIELD_PHONE, MOBILE_PHONE
from tests.image_fixtures import image_bytes
from tests.step5_support import (
    approve_material,
    complete_ticket,
    create_material,
    in_progress_ticket,
    issue_and_verify_code,
    seed_stock,
    service_type,
    upload_ticket_evidence,
)

CENTRE_WITH_CODE = {
    "centre_name": "Shree Diagnostics",
    "owner_name": "Dr. A. Kulkarni",
    "contact_name": None,
    "phones": ["+919876543210"],
    "services": ["CT scan", "X-ray"],
    "working_hours": "9 AM to 8 PM",
    "centre_code": "DUP-001",
}


def _decide(client, headers, request_id: str, *, key: str):
    return client.post(
        f"/v1/change-requests/{request_id}/decision",
        json={
            "decision": "approve",
            "comment": "Verified.",
            "reviewer_phone": ADMIN_PHONE,
        },
        headers={**headers, "Idempotency-Key": key},
    )


def test_duplicate_centre_code_returns_409_not_500(
    client,
    headers,
    register_user,
    grant_role,
    make_submission,
    extract_submission,
    make_proposal,
):
    register_user(phone=FIELD_PHONE, key="dup-reg-field")
    register_user(phone=ADMIN_PHONE, name="Meera Joshi", key="dup-reg-admin")
    grant_role(ADMIN_PHONE, "master_data_admin")

    first_sub = make_submission(message_id="dup-sub-1", key="dup-sub-1")
    extract_submission(first_sub["id"])
    first = make_proposal(
        first_sub["id"], centre=dict(CENTRE_WITH_CODE), key="dup-prop-1"
    )
    assert _decide(client, headers, first["id"], key="dup-decide-1").status_code == 200

    second_sub = make_submission(message_id="dup-sub-2", key="dup-sub-2")
    extract_submission(second_sub["id"], key="dup-extract-2")
    second_centre = dict(CENTRE_WITH_CODE, centre_code="dup-001")
    second = make_proposal(
        second_sub["id"], centre=second_centre, key="dup-prop-2"
    )
    blocked = _decide(client, headers, second["id"], key="dup-decide-2")
    assert blocked.status_code == 409, blocked.text
    assert blocked.json()["code"] == "CENTRE_CODE_EXISTS"

    pending = client.get(f"/v1/change-requests/{second['id']}", headers=headers)
    assert pending.status_code == 200, pending.text
    assert pending.json()["status"] == "pending"


def test_stale_centre_update_is_rejected_after_later_approval(
    client, headers, approved_centre, decide_request
):
    centre_id = approved_centre["id"]

    def _update(changes, *, key):
        response = client.post(
            f"/v1/centres/{centre_id}/change-requests",
            json={
                "requested_by_phone": FIELD_PHONE,
                "changes": changes,
                "reason": "Correction.",
            },
            headers={**headers, "X-Actor-Phone": FIELD_PHONE, "Idempotency-Key": key},
        )
        assert response.status_code == 201, response.text
        return response.json()

    first = _update({"centre_name": "Renamed Centre"}, key="stale-a")
    second = _update({"working_hours": "8 AM to 9 PM"}, key="stale-b")
    assert second["previous_values"]["centre_version"] == 1

    decide_request(first["id"], key="stale-decide-a")

    # Double-decide of the same request stays a conflict (#19 sequential path).
    again = _decide(client, headers, first["id"], key="stale-decide-a2")
    assert again.status_code == 409, again.text
    assert again.json()["code"] == "INVALID_STATE_TRANSITION"

    stale = _decide(client, headers, second["id"], key="stale-decide-b")
    assert stale.status_code == 409, stale.text
    assert stale.json()["code"] == "STALE_CHANGE_REQUEST"

    centre = client.get(f"/v1/centres/{centre_id}", headers=headers).json()
    assert centre["version"] == 2
    assert centre["centre_name"] == "Renamed Centre"
    assert centre["working_hours"] != "8 AM to 9 PM"


def test_duplicate_employee_code_returns_409(client, headers):
    first = client.post(
        "/v1/users/register",
        json={"phone": ADMIN_PHONE, "name": "Meera Joshi", "employee_code": "EMP-1"},
        headers={**headers, "Idempotency-Key": "emp-first"},
    )
    assert first.status_code == 201, first.text

    duplicate = client.post(
        "/v1/users/register",
        json={"phone": FIELD_PHONE, "name": "Rahul Sharma", "employee_code": "EMP-1"},
        headers={**headers, "Idempotency-Key": "emp-duplicate"},
    )
    assert duplicate.status_code == 409, duplicate.text
    assert duplicate.json()["code"] == "EMPLOYEE_CODE_EXISTS"


def _completed_ticket(client, headers, approved_centre, mobile_headers, *, key):
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key=key
    )
    upload_ticket_evidence(
        client,
        mobile_headers,
        ticket["id"],
        kind="completion_evidence",
        key=f"{key}-evidence",
    )
    issue_and_verify_code(client, mobile_headers, ticket["id"])
    completed = complete_ticket(
        client, mobile_headers, ticket["id"], key=f"{key}-complete"
    )
    assert completed.status_code == 200, completed.text
    return ticket


def test_evidence_upload_after_completion_is_rejected(
    client, headers, approved_centre, mobile_headers
):
    ticket = _completed_ticket(
        client, headers, approved_centre, mobile_headers, key="closed"
    )
    response = client.post(
        f"/v1/tickets/{ticket['id']}/attachments",
        data={"kind": "other"},
        files={"file": ("late.png", b"\x89PNG\r\n\x1a\nlate", "image/png")},
        headers={**mobile_headers, "Idempotency-Key": "closed-late-evidence"},
    )
    assert response.status_code == 409, response.text
    assert response.json()["code"] == "TICKET_EVIDENCE_CLOSED"


def test_feedback_goes_to_customer_contact_not_engineer(
    client, headers, approved_centre, mobile_headers
):
    ticket = _completed_ticket(
        client, headers, approved_centre, mobile_headers, key="fb"
    )
    feedback = client.post(
        f"/v1/tickets/{ticket['id']}/feedback",
        json={"rating": 5, "text": "Good service."},
        headers={**mobile_headers, "Idempotency-Key": "fb-feedback"},
    )
    assert feedback.status_code == 200, feedback.text

    factory = client.app.state.session_factory
    with factory() as db:
        rows = [
            row
            for row in db.scalars(select(NotificationOutbox)).all()
            if row.template_key in {"feedback_thanks", "brochure"}
            and row.payload.get("ticket_id") == ticket["id"]
        ]
    assert {row.template_key for row in rows} == {"feedback_thanks", "brochure"}
    # Centre phones in the fixture are +919876543210; the engineer is MOBILE_PHONE.
    assert all(row.phone == FIELD_PHONE for row in rows)
    assert all(row.phone != MOBILE_PHONE for row in rows)


def test_ticket_location_shared_at_is_stored_and_returned(
    client, headers, approved_centre, mobile_headers
):
    bd = service_type(client, headers, "business_development")
    response = client.post(
        "/v1/tickets",
        json={
            "centre_id": approved_centre["id"],
            "service_type_id": bd["id"],
            "summary": "Location check",
            "location": {
                "latitude": 18.5204,
                "longitude": 73.8567,
                "accuracy": 12.5,
                "shared_at": "2026-11-01T09:15:00Z",
            },
        },
        headers={**mobile_headers, "Idempotency-Key": "loc-ticket"},
    )
    assert response.status_code == 201, response.text
    assert response.json()["location"]["shared_at"].startswith("2026-11-01T09:15:00")


def test_decrease_adjustment_moves_stock_down_and_needs_reason(
    client, headers, approved_centre, mobile_headers
):
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="adj"
    )
    material = create_material(client, headers, code="ADJ-01", key="adj-material")
    seed_stock(
        client,
        headers,
        mobile_headers,
        ticket["id"],
        material["id"],
        quantity=5,
        key="adj-stock",
    )

    def _adjust(body, *, key):
        return client.post(
            f"/v1/tickets/{ticket['id']}/materials",
            json=body,
            headers={**mobile_headers, "Idempotency-Key": key},
        )

    no_reason = _adjust(
        {
            "material_id": material["id"],
            "transaction_type": "adjustment",
            "direction": "decrease",
            "quantity": 1,
        },
        key="adj-no-reason",
    )
    assert no_reason.status_code == 422, no_reason.text

    wrong_type = _adjust(
        {
            "material_id": material["id"],
            "transaction_type": "used",
            "direction": "decrease",
            "quantity": 1,
            "reason": "counted",
        },
        key="adj-wrong-type",
    )
    assert wrong_type.status_code == 422, wrong_type.text

    decrease = _adjust(
        {
            "material_id": material["id"],
            "transaction_type": "adjustment",
            "direction": "decrease",
            "quantity": 2,
            "reason": "Two units damaged in transit, confirmed by count.",
        },
        key="adj-decrease",
    )
    assert decrease.status_code == 201, decrease.text
    assert decrease.json()["quantity"] == -2
    approve_material(
        client, headers, decrease.json()["id"], key="adj-decrease-approve"
    )

    # Second decision of the same transaction stays a conflict (#20 path).
    again = client.post(
        f"/v1/inventory/transactions/{decrease.json()['id']}/decision",
        json={
            "decision": "approve",
            "comment": "Again.",
            "reviewer_phone": ADMIN_PHONE,
        },
        headers={**headers, "Idempotency-Key": "adj-again"},
    )
    assert again.status_code == 409, again.text
    assert again.json()["code"] == "INVENTORY_TXN_ALREADY_DECIDED"

    balances = client.get(
        "/v1/inventory/balances", params={"material_id": material["id"]}, headers=headers
    )
    assert balances.status_code == 200, balances.text
    assert balances.json()["items"][0]["on_hand"] == 3

    overdraw = _adjust(
        {
            "material_id": material["id"],
            "transaction_type": "adjustment",
            "direction": "decrease",
            "quantity": 99,
            "reason": "Recount correction.",
        },
        key="adj-overdraw",
    )
    assert overdraw.status_code == 201, overdraw.text
    blocked = client.post(
        f"/v1/inventory/transactions/{overdraw.json()['id']}/decision",
        json={
            "decision": "approve",
            "comment": "Would go negative.",
            "reviewer_phone": ADMIN_PHONE,
        },
        headers={**headers, "Idempotency-Key": "adj-overdraw-approve"},
    )
    assert blocked.status_code == 409, blocked.text
    assert blocked.json()["code"] == "NEGATIVE_STOCK_BLOCKED"


def test_oversized_upload_is_rejected_while_streaming(
    client, headers, register_user, make_submission
):
    register_user()
    submission = make_submission()
    client.app.state.settings.ocr_max_bytes = 1024

    response = client.post(
        f"/v1/submissions/{submission['id']}/attachments",
        data={"kind": "centre_photo"},
        files={
            "file": (
                "big.png",
                b"\x89PNG\r\n\x1a\n" + b"x" * 4096,
                "image/png",
            )
        },
        headers={
            **headers,
            "X-Actor-Phone": FIELD_PHONE,
            "Idempotency-Key": "big-upload",
        },
    )
    assert response.status_code == 413, response.text
    assert response.json()["code"] == "ATTACHMENT_TOO_LARGE"


def test_long_filename_is_rejected(client, headers, register_user, make_submission):
    register_user()
    submission = make_submission(message_id="long-fn-sub", key="long-fn-sub")
    response = client.post(
        f"/v1/submissions/{submission['id']}/attachments",
        data={"kind": "centre_photo"},
        files={"file": ("a" * 300 + ".png", b"\x89PNG\r\n\x1a\nx", "image/png")},
        headers={
            **headers,
            "X-Actor-Phone": FIELD_PHONE,
            "Idempotency-Key": "long-filename",
        },
    )
    assert response.status_code == 422, response.text
    fields = {item["field"] for item in response.json()["fields"]}
    assert "filename" in fields


def _submission_with(client, headers, body, *, key):
    return client.post(
        "/v1/submissions",
        json=body,
        headers={**headers, "Idempotency-Key": key},
    )


def test_ocr_text_and_accuracy_bounds(client, headers):
    base = {
        "message_id": "bound-1",
        "sender_phone": FIELD_PHONE,
        "kind": "centre",
    }
    long_ocr = _submission_with(
        client,
        headers,
        {**base, "ocr_text": "x" * 8001},
        key="bound-ocr",
    )
    assert long_ocr.status_code == 422, long_ocr.text

    bad_accuracy = _submission_with(
        client,
        headers,
        {
            **base,
            "message_id": "bound-2",
            "location": {
                "latitude": 18.5204,
                "longitude": 73.8567,
                "accuracy": 1_000_000_000,
            },
        },
        key="bound-accuracy",
    )
    assert bad_accuracy.status_code == 422, bad_accuracy.text


def test_failed_attachment_write_deletes_stored_object(
    client, headers, register_user, make_submission, monkeypatch
):
    register_user()
    submission = make_submission(message_id="orphan-sub", key="orphan-sub")

    deleted: list[str] = []
    storage = client.app.state.storage
    monkeypatch.setattr(storage, "delete", lambda key: deleted.append(key))

    def _boom(*args, **kwargs):
        raise RuntimeError("audit unavailable")

    monkeypatch.setattr("app.services.submissions.audit.record", _boom)

    with pytest.raises(RuntimeError):
        client.post(
            f"/v1/submissions/{submission['id']}/attachments",
            data={"kind": "centre_photo"},
            files={"file": ("shop.png", image_bytes("PNG"), "image/png")},
            headers={
                **headers,
                "X-Actor-Phone": FIELD_PHONE,
                "Idempotency-Key": "orphan-upload",
            },
        )
    assert deleted, "stored object was not compensated"


def test_audit_request_id_fits_128_characters(client):
    assert AuditLog.__table__.c.request_id.type.length == 128
    request_id = "r" * 128
    factory = client.app.state.session_factory
    with factory() as db:
        audit.record(
            db,
            entity="ticket",
            entity_id=uuid.uuid4(),
            action="ticket.test",
            actor_user_id=None,
            request_id=request_id,
        )
        db.commit()
        row = db.scalar(
            select(AuditLog).where(AuditLog.request_id == request_id)
        )
    assert row is not None
    assert len(row.request_id) == 128


def _insert_processing_claim(client, *, key, body, age):
    factory = client.app.state.session_factory
    now = datetime.now(timezone.utc)
    with factory() as db:
        db.add(
            IdempotencyKey(
                scope="users.register",
                key=key,
                request_hash=idempotency.payload_hash(body),
                response_status=0,
                response_body={},
                created_at=now - age,
                expires_at=now + timedelta(hours=72),
            )
        )
        db.commit()


def test_inflight_claim_blocks_duplicate_after_crash(client, headers):
    body = {"phone": FIELD_PHONE, "name": "Rahul Sharma", "employee_code": None}
    _insert_processing_claim(client, key="crash-key", body=body, age=timedelta(0))

    response = client.post(
        "/v1/users/register",
        json=body,
        headers={**headers, "Idempotency-Key": "crash-key"},
    )
    assert response.status_code == 409, response.text
    assert response.json()["code"] == "IDEMPOTENCY_IN_PROGRESS"

    factory = client.app.state.session_factory
    with factory() as db:
        assert db.scalar(select(User).where(User.phone == FIELD_PHONE)) is None


def test_failed_operation_abandons_claim_so_retry_can_correct(client, headers):
    first = client.post(
        "/v1/users/register",
        json={"phone": ADMIN_PHONE, "name": "Meera Joshi", "employee_code": "EMP-X"},
        headers={**headers, "Idempotency-Key": "claim-first"},
    )
    assert first.status_code == 201, first.text

    failed = client.post(
        "/v1/users/register",
        json={"phone": FIELD_PHONE, "name": "Rahul Sharma", "employee_code": "EMP-X"},
        headers={**headers, "Idempotency-Key": "claim-retry"},
    )
    assert failed.status_code == 409, failed.text
    assert failed.json()["code"] == "EMPLOYEE_CODE_EXISTS"

    corrected = client.post(
        "/v1/users/register",
        json={"phone": FIELD_PHONE, "name": "Rahul Sharma", "employee_code": None},
        headers={**headers, "Idempotency-Key": "claim-retry"},
    )
    assert corrected.status_code == 201, corrected.text


def test_stale_processing_claim_is_recovered(client, headers):
    body = {"phone": FIELD_PHONE, "name": "Rahul Sharma", "employee_code": None}
    _insert_processing_claim(
        client, key="stale-key", body=body, age=timedelta(minutes=11)
    )
    response = client.post(
        "/v1/users/register",
        json=body,
        headers={**headers, "Idempotency-Key": "stale-key"},
    )
    assert response.status_code == 201, response.text


def test_production_app_hides_docs_and_openapi():
    settings = Settings(
        environment="production",
        service_api_key="non-static-service-key-at-least-32",
        jwt_secret="non-static-jwt-secret-at-least-32",
        hmac_active_secret="non-static-hmac-secret-at-least-32",
        bff_identity_mode="workload_identity",
        secrets_provider="managed",
        secrets_configuration_uri="managed://anita/production",
        hmac_active_key_id="hmac-prod-v2",
        api_tokens="non-static-pilot-token",
        verification_issue_requires_manager=True,
        verification_expose_code=False,
        verification_delivery_channel="sms",
        sms_provider_url="https://sms-gateway.example.com/send",
        sms_provider_api_key="test-sms-gateway-key-32chars-xx",
        verification_delivery_secret="non-static-delivery-secret-32chars",
        storage_backend="s3",
        s3_bucket="anita-prod-evidence", s3_kms_key_id="12345678-1234-1234-1234-123456789012",
        database_url="postgresql+psycopg://anita:secret@db.example/anita",
        service_key_auth_enabled=False,
        legacy_routes_enabled=False,
        workload_identity_secret="managed-workload-secret-at-least-32",
        workload_jwks_url="https://idp.example.com/.well-known/jwks.json",
        user_auth_mode="oidc",
        user_oidc_issuer="https://idp.example.com",
        user_oidc_audience="anita-api",
        user_oidc_jwks_url="https://idp.example.com/.well-known/jwks.json",
        clamav_host="clamav.internal",
    )
    prod_client = TestClient(create_app(settings=settings), raise_server_exceptions=False)
    for path in ("/docs", "/redoc", "/openapi.json"):
        assert prod_client.get(path).status_code == 404, path
