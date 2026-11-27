from __future__ import annotations

from tests.conftest import FIELD_PHONE, SERVICE_KEY
from tests.image_fixtures import image_bytes


def test_create_submission_stores_location(client, headers, register_user):
    register_user()
    response = client.post(
        "/v1/submissions",
        json={
            "message_id": "wamid-1",
            "sender_phone": FIELD_PHONE,
            "kind": "centre",
            "ocr_text": "SHREE DIAGNOSTICS",
            "location": {
                "latitude": 18.5204,
                "longitude": 73.8567,
                "accuracy": 12.5,
                "shared_at": "2026-11-01T09:15:00Z",
            },
        },
        headers={**headers, "Idempotency-Key": "sub-1"},
    )
    assert response.status_code == 201
    body = response.json()
    assert body["status"] == "received"
    assert body["user_id"] is not None
    assert body["location"]["latitude"] == 18.5204
    assert body["location"]["longitude"] == 73.8567


def test_submission_without_location_is_allowed(client, headers, register_user):
    register_user()
    response = client.post(
        "/v1/submissions",
        json={
            "message_id": "wamid-no-location",
            "sender_phone": FIELD_PHONE,
            "kind": "centre",
            "ocr_text": "SHREE DIAGNOSTICS",
        },
        headers={**headers, "Idempotency-Key": "sub-no-location"},
    )
    assert response.status_code == 201
    assert response.json()["location"] is None


def test_duplicate_message_id_returns_existing(client, headers, register_user):
    register_user()
    payload = {
        "message_id": "wamid-dup",
        "sender_phone": FIELD_PHONE,
        "kind": "centre",
        "ocr_text": "SHREE DIAGNOSTICS",
    }
    first = client.post(
        "/v1/submissions",
        json=payload,
        headers={**headers, "Idempotency-Key": "sub-a"},
    )
    assert first.status_code == 201

    second = client.post(
        "/v1/submissions",
        json=payload,
        headers={**headers, "Idempotency-Key": "sub-b"},
    )
    assert second.status_code == 200
    assert second.json()["id"] == first.json()["id"]


def test_idempotent_replay_and_conflict(client, headers, register_user):
    register_user()
    payload = {
        "message_id": "wamid-replay",
        "sender_phone": FIELD_PHONE,
        "kind": "centre",
        "ocr_text": "SHREE DIAGNOSTICS",
    }
    first = client.post(
        "/v1/submissions",
        json=payload,
        headers={**headers, "Idempotency-Key": "sub-replay"},
    )
    assert first.status_code == 201

    replay = client.post(
        "/v1/submissions",
        json=payload,
        headers={**headers, "Idempotency-Key": "sub-replay"},
    )
    assert replay.status_code == 201
    assert replay.headers["Idempotent-Replay"] == "true"
    assert replay.json()["id"] == first.json()["id"]

    conflict = client.post(
        "/v1/submissions",
        json={**payload, "message_id": "wamid-other"},
        headers={**headers, "Idempotency-Key": "sub-replay"},
    )
    assert conflict.status_code == 409
    assert conflict.json()["code"] == "IDEMPOTENCY_CONFLICT"


def test_patch_correction(client, headers, register_user):
    register_user()
    created = client.post(
        "/v1/submissions",
        json={
            "message_id": "wamid-patch",
            "sender_phone": FIELD_PHONE,
            "kind": "centre",
            "ocr_text": "SHREE DIAGNOSTICS",
        },
        headers={**headers, "Idempotency-Key": "sub-patch"},
    ).json()

    response = client.patch(
        f"/v1/submissions/{created['id']}",
        json={"data": {"centre_name": "Shree Diagnostics & Imaging"}},
        headers={
            **headers,
            "X-Actor-Phone": FIELD_PHONE,
            "Idempotency-Key": "patch-1",
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "corrected"
    assert body["extraction"]["centre_name"] == "Shree Diagnostics & Imaging"


def test_attachment_upload_and_content(client, headers, register_user):
    register_user()
    created = client.post(
        "/v1/submissions",
        json={
            "message_id": "wamid-attachment",
            "sender_phone": FIELD_PHONE,
            "kind": "centre",
            "ocr_text": "SHREE DIAGNOSTICS",
        },
        headers={**headers, "Idempotency-Key": "sub-attachment"},
    ).json()

    content = image_bytes("JPEG")
    response = client.post(
        f"/v1/submissions/{created['id']}/attachments",
        data={"kind": "centre_photo"},
        files={"file": ("shop.jpg", content, "image/jpeg")},
        headers={
            **headers,
            "X-Actor-Phone": FIELD_PHONE,
            "Idempotency-Key": "attachment-1",
        },
    )
    assert response.status_code == 201, response.text
    attachment = response.json()
    assert attachment["mime"] == "image/jpeg"
    assert attachment["size_bytes"] > 0

    fetched = client.get(
        f"/v1/attachments/{attachment['id']}/content",
        headers=headers,
    )
    assert fetched.status_code == 200
    assert fetched.content.startswith(b"\xff\xd8")
    assert len(fetched.content) > 0

    listed = client.get(
        f"/v1/submissions/{created['id']}/attachments",
        headers=headers,
    )
    assert listed.status_code == 200
    assert [item["id"] for item in listed.json()] == [attachment["id"]]


def test_unregistered_sender_is_rejected(client, headers):
    response = client.post(
        "/v1/submissions",
        json={
            "message_id": "wamid-unregistered",
            "sender_phone": "+919999999999",
            "kind": "centre",
            "ocr_text": "TEST",
        },
        headers={**headers, "Idempotency-Key": "sub-unregistered"},
    )
    assert response.status_code == 409
    assert response.json()["code"] == "USER_NOT_REGISTERED"


def test_patch_requires_actor(client, headers, register_user):
    register_user()
    created = client.post(
        "/v1/submissions",
        json={
            "message_id": "wamid-actor",
            "sender_phone": FIELD_PHONE,
            "kind": "centre",
            "ocr_text": "TEST",
        },
        headers={**headers, "Idempotency-Key": "sub-actor"},
    ).json()

    response = client.patch(
        f"/v1/submissions/{created['id']}",
        json={"data": {"centre_name": "New"}},
        headers={**headers, "Idempotency-Key": "patch-actor"},
    )
    assert response.status_code == 401
    assert response.json()["code"] == "ACTOR_REQUIRED"


def test_service_key_required_for_submissions(client):
    response = client.post(
        "/v1/submissions",
        json={
            "message_id": "wamid-no-key",
            "sender_phone": FIELD_PHONE,
            "kind": "centre",
        },
    )
    assert response.status_code == 401
    assert response.json()["code"] == "UNAUTHORIZED"
