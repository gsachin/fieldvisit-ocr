from __future__ import annotations

from sqlalchemy import select

from app.db.models import NotificationOutbox, Submission, User
from app.db.models.enums import SubmissionKind
from tests.conftest import ADMIN_PHONE, FIELD_PHONE, SERVICE_KEY
from tests.image_fixtures import image_bytes


def _service_only(headers):
    return {k: v for k, v in headers.items() if k != "X-Actor-Phone"}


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
        headers={**headers, "X-Actor-Phone": FIELD_PHONE, "Idempotency-Key": "sub-1"},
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
        headers={**headers, "X-Actor-Phone": FIELD_PHONE, "Idempotency-Key": "sub-no-location"},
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
        headers={**headers, "X-Actor-Phone": FIELD_PHONE, "Idempotency-Key": "sub-a"},
    )
    assert first.status_code == 201

    second = client.post(
        "/v1/submissions",
        json=payload,
        headers={**headers, "X-Actor-Phone": FIELD_PHONE, "Idempotency-Key": "sub-b"},
    )
    assert second.status_code == 200
    assert second.json()["id"] == first.json()["id"]


def test_duplicate_message_id_from_another_sender_is_rejected(
    client, headers, register_user
):
    register_user(phone=FIELD_PHONE, key="reg-sender-a")
    first = client.post(
        "/v1/submissions",
        json={
            "message_id": "wamid-shared",
            "sender_phone": FIELD_PHONE,
            "kind": "centre",
            "ocr_text": "SHREE DIAGNOSTICS",
        },
        headers={**headers, "X-Actor-Phone": FIELD_PHONE, "Idempotency-Key": "sub-shared-a"},
    )
    assert first.status_code == 201, first.text

    other_phone = "+919800000009"
    register_user(phone=other_phone, name="Other User", key="reg-sender-b")
    second = client.post(
        "/v1/submissions",
        json={
            "message_id": "wamid-shared",
            "sender_phone": other_phone,
            "kind": "centre",
            "ocr_text": "OTHER CLINIC",
        },
        headers={**headers, "X-Actor-Phone": other_phone, "Idempotency-Key": "sub-shared-b"},
    )
    assert second.status_code == 409, second.text
    assert second.json()["code"] == "MESSAGE_ID_CONFLICT"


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
        headers={**headers, "X-Actor-Phone": FIELD_PHONE, "Idempotency-Key": "sub-replay"},
    )
    assert first.status_code == 201

    replay = client.post(
        "/v1/submissions",
        json=payload,
        headers={**headers, "X-Actor-Phone": FIELD_PHONE, "Idempotency-Key": "sub-replay"},
    )
    assert replay.status_code == 201
    assert replay.headers["Idempotent-Replay"] == "true"
    assert replay.json()["id"] == first.json()["id"]

    conflict = client.post(
        "/v1/submissions",
        json={**payload, "message_id": "wamid-other"},
        headers={**headers, "X-Actor-Phone": FIELD_PHONE, "Idempotency-Key": "sub-replay"},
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
        headers={**headers, "X-Actor-Phone": FIELD_PHONE, "Idempotency-Key": "sub-patch"},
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
        headers={**headers, "X-Actor-Phone": FIELD_PHONE, "Idempotency-Key": "sub-attachment"},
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
        headers={**headers, "X-Actor-Phone": FIELD_PHONE},
    )
    assert fetched.status_code == 200
    assert fetched.content.startswith(b"\xff\xd8")
    assert len(fetched.content) > 0

    listed = client.get(
        f"/v1/submissions/{created['id']}/attachments",
        headers={**headers, "X-Actor-Phone": FIELD_PHONE},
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
        headers={**_service_only(headers), "Idempotency-Key": "sub-unregistered"},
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
        headers={**headers, "X-Actor-Phone": FIELD_PHONE, "Idempotency-Key": "sub-actor"},
    ).json()

    response = client.patch(
        f"/v1/submissions/{created['id']}",
        json={"data": {"centre_name": "New"}},
        headers={**_service_only(headers), "Idempotency-Key": "patch-actor"},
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


def _insert_competitor(client, *, message_id, sender_phone):
    """Insert a submission from a rival transaction mid-request (race sim)."""

    factory = client.app.state.session_factory
    with factory() as db:
        user = db.scalar(select(User).where(User.phone == sender_phone))
        row = Submission(
            message_id=message_id,
            sender_phone=sender_phone,
            user_id=user.id,
            kind=SubmissionKind.CENTRE,
            raw_ocr="competitor-row",
        )
        db.add(row)
        db.commit()
        db.refresh(row)
        return str(row.id)


def _race_hook(client, *, message_id, competitor_phone, inserted: list[str]):
    from app.services import identity as identity_service

    original = identity_service.get_user_by_phone

    def hooked(db, phone):
        if not inserted:
            inserted.append(
                _insert_competitor(
                    client, message_id=message_id, sender_phone=competitor_phone
                )
            )
        return original(db, phone)

    return hooked


def test_concurrent_duplicate_insert_maps_to_conflict(
    client, headers, register_user, monkeypatch
):
    # Cleanup (ex-#2): a rival sender inserts the same message_id between
    # the existence check and flush; the loser must get a clean 409, not 500.
    register_user(phone=FIELD_PHONE, key="race-reg-a")
    register_user(phone=ADMIN_PHONE, name="Second User", key="race-reg-b")
    inserted: list[str] = []
    monkeypatch.setattr(
        "app.services.submissions.identity.get_user_by_phone",
        _race_hook(
            client,
            message_id="wamid-race-x",
            competitor_phone=ADMIN_PHONE,
            inserted=inserted,
        ),
    )

    response = client.post(
        "/v1/submissions",
        json={
            "message_id": "wamid-race-x",
            "sender_phone": FIELD_PHONE,
            "kind": "centre",
            "ocr_text": "mine",
        },
        headers={**headers, "X-Actor-Phone": FIELD_PHONE, "Idempotency-Key": "race-x-1"},
    )
    assert inserted, "competitor row was not inserted during the request"
    assert response.status_code == 409, response.text
    assert response.json()["code"] == "MESSAGE_ID_CONFLICT"


def test_concurrent_duplicate_insert_same_sender_returns_winner(
    client, headers, register_user, monkeypatch
):
    # Same-sender concurrent duplicate is a benign retry race: return the
    # winning row with 200 instead of erroring.
    register_user(phone=FIELD_PHONE, key="race-reg-a2")
    inserted: list[str] = []
    monkeypatch.setattr(
        "app.services.submissions.identity.get_user_by_phone",
        _race_hook(
            client,
            message_id="wamid-race-y",
            competitor_phone=FIELD_PHONE,
            inserted=inserted,
        ),
    )

    response = client.post(
        "/v1/submissions",
        json={
            "message_id": "wamid-race-y",
            "sender_phone": FIELD_PHONE,
            "kind": "centre",
            "ocr_text": "mine",
        },
        headers={**headers, "X-Actor-Phone": FIELD_PHONE, "Idempotency-Key": "race-y-1"},
    )
    assert response.status_code == 200, response.text
    assert response.json()["id"] == inserted[0]


def test_submission_creation_queues_a_received_notice(client, headers, register_user):
    register_user()
    response = client.post(
        "/v1/submissions",
        json={
            "message_id": "wamid-notice",
            "sender_phone": FIELD_PHONE,
            "kind": "centre",
            "ocr_text": "SHREE DIAGNOSTICS",
        },
        headers={**headers, "X-Actor-Phone": FIELD_PHONE, "Idempotency-Key": "sub-notice"},
    )
    assert response.status_code == 201, response.text

    factory = client.app.state.session_factory
    with factory() as db:
        rows = db.scalars(
            select(NotificationOutbox).where(
                NotificationOutbox.template_key == "submission_received"
            )
        ).all()
    assert len(rows) == 1
    assert rows[0].phone == FIELD_PHONE
    assert rows[0].payload["kind"] == "centre"
    assert rows[0].payload["submission_id"] == response.json()["id"]


def test_duplicate_submission_does_not_queue_a_second_notice(
    client, headers, register_user
):
    register_user()
    body = {
        "message_id": "wamid-notice-dup",
        "sender_phone": FIELD_PHONE,
        "kind": "centre",
        "ocr_text": "SHREE DIAGNOSTICS",
    }
    first = client.post(
        "/v1/submissions",
        json=body,
        headers={**headers, "X-Actor-Phone": FIELD_PHONE, "Idempotency-Key": "sub-notice-1"},
    )
    assert first.status_code == 201, first.text
    second = client.post(
        "/v1/submissions",
        json=body,
        headers={**headers, "X-Actor-Phone": FIELD_PHONE, "Idempotency-Key": "sub-notice-2"},
    )
    assert second.status_code == 200, second.text

    factory = client.app.state.session_factory
    with factory() as db:
        rows = db.scalars(
            select(NotificationOutbox).where(
                NotificationOutbox.template_key == "submission_received"
            )
        ).all()
    assert len(rows) == 1
