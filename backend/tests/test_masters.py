from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import delete, select

from app.db.models import Attachment, AuditLog, Role, User, UserRole
from tests.conftest import ADMIN_PHONE, FIELD_PHONE
from tests.image_fixtures import image_bytes

OTHER_PHONE = "+919812300099"
WEBSITE_PHONE = "+919812300091"
INVENTORY_PHONE = "+919812300092"
MANAGER_PHONE = "+919812300093"


def _set_only_role(client, phone: str, role_code: str) -> None:
    with client.app.state.session_factory() as db:
        user = db.scalar(select(User).where(User.phone == phone))
        role = db.scalar(select(Role).where(Role.code == role_code))
        assert user is not None and role is not None
        db.execute(delete(UserRole).where(UserRole.user_id == user.id))
        db.add(UserRole(user_id=user.id, role_id=role.id))
        db.commit()


def _service_type(client, headers, code: str) -> dict[str, Any]:
    response = client.get("/v1/service-types", headers=headers)
    assert response.status_code == 200, response.text
    return next(item for item in response.json() if item["code"] == code)


def _create_model(
    client,
    headers,
    *,
    code: str = "ANITA-CT-64",
    name: str = "Anita CT 64",
) -> dict[str, Any]:
    response = client.post(
        "/v1/models",
        json={
            "product_code": code,
            "name": name,
            "brand": "Anita",
            "family": "CT",
            "public_description": "64-slice CT scanner",
            "website_published": True,
        },
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE},
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_service_types_are_listed(client, headers, approved_centre):
    response = client.get("/v1/service-types", headers=headers)
    assert response.status_code == 200, response.text
    codes = {item["code"]: item for item in response.json()}
    assert {"amc", "breakdown", "business_development"} <= set(codes)
    assert codes["amc"]["requires_approval"] is True
    assert codes["business_development"]["requires_approval"] is False


def test_model_is_created_and_searchable(client, headers, approved_centre):
    created = _create_model(client, headers)
    assert created["product_code"] == "ANITA-CT-64"
    assert created["website_published"] is True

    response = client.get("/v1/models", params={"q": "Anita CT"}, headers=headers)
    assert response.status_code == 200, response.text
    assert [item["id"] for item in response.json()] == [created["id"]]

    missing = client.get("/v1/models", params={"q": "Siemens"}, headers=headers)
    assert missing.status_code == 200
    assert missing.json() == []


def test_duplicate_model_code_is_rejected(client, headers, approved_centre):
    _create_model(client, headers)
    response = client.post(
        "/v1/models",
        json={"product_code": "anita-ct-64", "name": "Duplicate"},
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE},
    )
    assert response.status_code == 409, response.text
    assert response.json()["code"] == "MODEL_ALREADY_EXISTS"


def test_equipment_is_created_against_a_centre_and_model(
    client, headers, approved_centre
):
    model = _create_model(client, headers)
    response = client.post(
        "/v1/equipment",
        json={
            "centre_id": approved_centre["id"],
            "make": "Anita",
            "model_id": model["id"],
            "serial_number": "AMS-2024-778812",
            "install_date": "2024-04-12",
        },
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE, "Idempotency-Key": "eq-1"},
    )
    assert response.status_code == 201, response.text
    equipment = response.json()
    assert equipment["model_id"] == model["id"]
    assert equipment["model_name"] == "Anita CT 64"
    assert equipment["model_text"] == "Anita CT 64"
    assert equipment["serial_number"] == "AMS-2024-778812"
    assert equipment["status"] == "active"
    # MDA-292: review card context from the API.
    assert equipment["centre_name"] == approved_centre["centre_name"]
    assert equipment["created_by"] is not None
    assert equipment["created_by_name"] == "Meera Joshi"

    listing = client.get(
        "/v1/equipment",
        params={"centre_id": approved_centre["id"]},
        headers=headers,
    )
    assert listing.status_code == 200, listing.text
    assert [item["id"] for item in listing.json()["items"]] == [equipment["id"]]


def test_duplicate_serial_at_the_same_centre_is_rejected(
    client, headers, approved_centre
):
    model = _create_model(client, headers)
    body = {
        "centre_id": approved_centre["id"],
        "model_id": model["id"],
        "serial_number": "AMS-2024-778812",
    }
    first = client.post(
        "/v1/equipment",
        json=body,
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE, "Idempotency-Key": "eq-a"},
    )
    assert first.status_code == 201, first.text

    second = client.post(
        "/v1/equipment",
        json=body,
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE, "Idempotency-Key": "eq-b"},
    )
    assert second.status_code == 409, second.text
    assert second.json()["code"] == "EQUIPMENT_ALREADY_EXISTS"


def test_equipment_requires_a_model(client, headers, approved_centre):
    response = client.post(
        "/v1/equipment",
        json={"centre_id": approved_centre["id"], "serial_number": "AMS-1"},
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE, "Idempotency-Key": "eq-1"},
    )
    assert response.status_code == 422, response.text
    assert response.json()["code"] == "VALIDATION_FAILED"


def _upload_photo(
    client,
    headers,
    submission_id: str,
    *,
    kind: str = "serial_photo",
    key: str = "att-1",
) -> dict[str, Any]:
    response = client.post(
        f"/v1/submissions/{submission_id}/attachments",
        data={"kind": kind},
        files={"file": ("nameplate.jpg", image_bytes("JPEG"), "image/jpeg")},
        headers={**headers, "X-Actor-Phone": FIELD_PHONE, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _save_equipment(
    client,
    headers,
    *,
    centre_id: str,
    model_id: str,
    serial: str = "AMS-1",
    attachment_id: str | None = None,
    key: str = "eq-nameplate",
    actor: str = ADMIN_PHONE,
):
    body: dict[str, Any] = {
        "centre_id": centre_id,
        "model_id": model_id,
        "serial_number": serial,
    }
    if attachment_id is not None:
        body["nameplate_attachment_id"] = attachment_id
    return client.post(
        "/v1/equipment",
        json=body,
        headers={**headers, "X-Actor-Phone": actor, "Idempotency-Key": key},
    )


def test_equipment_links_the_nameplate_photo(
    client, headers, approved_centre, make_submission
):
    submission = make_submission(message_id="wamid-nameplate", key="sub-nameplate")
    attachment = _upload_photo(client, headers, submission["id"], key="att-nameplate")
    assert attachment["equipment_id"] is None

    model = _create_model(client, headers)
    response = _save_equipment(
        client,
        headers,
        centre_id=approved_centre["id"],
        model_id=model["id"],
        attachment_id=attachment["id"],
    )
    assert response.status_code == 201, response.text
    equipment = response.json()
    assert equipment["nameplate_attachment_id"] == attachment["id"]

    fetched = client.get(f"/v1/equipment/{equipment['id']}", headers=headers)
    assert fetched.status_code == 200, fetched.text
    assert fetched.json()["nameplate_attachment_id"] == attachment["id"]

    linked = client.get(f"/v1/attachments/{attachment['id']}", headers=headers)
    assert linked.status_code == 200, linked.text
    assert linked.json()["equipment_id"] == equipment["id"]
    # The submission evidence link is kept.
    assert linked.json()["submission_id"] == submission["id"]

    factory = client.app.state.session_factory
    with factory() as db:
        audits = db.scalars(select(AuditLog)).all()
    link_audits = [row for row in audits if row.action == "equipment.nameplate_linked"]
    assert len(link_audits) == 1
    assert str(link_audits[0].entity_id) == equipment["id"]
    assert link_audits[0].after == {"attachment_id": attachment["id"]}


def test_nameplate_link_rejects_a_non_serial_photo(
    client, headers, approved_centre, make_submission
):
    submission = make_submission(message_id="wamid-kind", key="sub-kind")
    attachment = _upload_photo(
        client,
        headers,
        submission["id"],
        kind="centre_photo",
        key="att-kind",
    )
    model = _create_model(client, headers)
    response = _save_equipment(
        client,
        headers,
        centre_id=approved_centre["id"],
        model_id=model["id"],
        attachment_id=attachment["id"],
    )
    assert response.status_code == 422, response.text
    body = response.json()
    assert body["code"] == "VALIDATION_FAILED"
    assert [item["field"] for item in body["fields"]] == ["nameplate_attachment_id"]


def test_nameplate_link_rejects_a_missing_photo(client, headers, approved_centre):
    model = _create_model(client, headers)
    response = _save_equipment(
        client,
        headers,
        centre_id=approved_centre["id"],
        model_id=model["id"],
        attachment_id=str(uuid.uuid4()),
    )
    assert response.status_code == 422, response.text
    assert response.json()["code"] == "VALIDATION_FAILED"


def test_nameplate_link_rejects_another_users_photo(
    client, headers, approved_centre, make_submission, register_user
):
    submission = make_submission(message_id="wamid-owner", key="sub-owner")
    attachment = _upload_photo(client, headers, submission["id"], key="att-owner")
    register_user(phone=OTHER_PHONE, name="Other Tech", key="reg-other")
    model = _create_model(client, headers)
    response = _save_equipment(
        client,
        headers,
        centre_id=approved_centre["id"],
        model_id=model["id"],
        attachment_id=attachment["id"],
        actor=OTHER_PHONE,
    )
    assert response.status_code == 403, response.text
    assert response.json()["code"] == "FORBIDDEN"


def test_nameplate_photo_cannot_link_to_two_equipment_records(
    client, headers, approved_centre, make_submission
):
    submission = make_submission(message_id="wamid-twice", key="sub-twice")
    attachment = _upload_photo(client, headers, submission["id"], key="att-twice")
    model = _create_model(client, headers)
    first = _save_equipment(
        client,
        headers,
        centre_id=approved_centre["id"],
        model_id=model["id"],
        serial="AMS-1",
        attachment_id=attachment["id"],
        key="eq-first",
    )
    assert first.status_code == 201, first.text

    second = _save_equipment(
        client,
        headers,
        centre_id=approved_centre["id"],
        model_id=model["id"],
        serial="AMS-2",
        attachment_id=attachment["id"],
        key="eq-second",
    )
    assert second.status_code == 409, second.text
    assert second.json()["code"] == "NAMEPLATE_ALREADY_LINKED"


def _save_free_text_equipment(
    client,
    headers,
    *,
    centre_id: str,
    serial: str,
    model_text: str = "ANITA UNKNOWN 500",
    key: str,
):
    return client.post(
        "/v1/equipment",
        json={
            "centre_id": centre_id,
            "make": "Anita",
            "model_text": model_text,
            "serial_number": serial,
        },
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE, "Idempotency-Key": key},
    )


def test_free_text_model_is_flagged_pending(client, headers, approved_centre):
    response = _save_free_text_equipment(
        client,
        headers,
        centre_id=approved_centre["id"],
        serial="AMS-FT-1",
        key="eq-ft-1",
    )
    assert response.status_code == 201, response.text
    equipment = response.json()
    assert equipment["model_id"] is None
    assert equipment["model_review_state"] == "pending"
    assert equipment["model_reviewed_at"] is None
    assert equipment["model_reviewed_by"] is None
    assert equipment["created_by"] is not None
    assert equipment["created_by_name"] == "Meera Joshi"
    assert equipment["centre_name"] == approved_centre["centre_name"]


def test_catalogued_model_needs_no_review(client, headers, approved_centre):
    model = _create_model(client, headers)
    response = _save_equipment(
        client,
        headers,
        centre_id=approved_centre["id"],
        model_id=model["id"],
        key="eq-catalogue",
    )
    assert response.status_code == 201, response.text
    assert response.json()["model_review_state"] == "not_required"


def test_review_links_free_text_to_a_catalogue_model(client, headers, approved_centre):
    created = _save_free_text_equipment(
        client,
        headers,
        centre_id=approved_centre["id"],
        serial="AMS-FT-2",
        key="eq-ft-2",
    )
    assert created.status_code == 201, created.text
    model = _create_model(client, headers)

    response = client.post(
        f"/v1/equipment/{created.json()['id']}/model-review",
        json={
            "decision": "link",
            "model_id": model["id"],
            "note": "Matched on the nameplate photo.",
        },
        headers={
            **headers,
            "X-Actor-Phone": ADMIN_PHONE,
            "Idempotency-Key": "eq-ft-2-review",
        },
    )
    assert response.status_code == 200, response.text
    equipment = response.json()
    assert equipment["model_id"] == model["id"]
    assert equipment["model_text"] == "Anita CT 64"
    assert equipment["model_review_state"] == "approved"
    assert equipment["model_review_note"] == "Matched on the nameplate photo."
    assert equipment["model_reviewed_by"] is not None
    assert equipment["model_reviewed_by_name"] == "Meera Joshi"
    assert equipment["model_reviewed_at"] is not None

    factory = client.app.state.session_factory
    with factory() as db:
        audits = db.scalars(select(AuditLog)).all()
    reviews = [row for row in audits if row.action == "equipment.model_reviewed"]
    assert len(reviews) == 1
    assert reviews[0].before["model_review_state"] == "pending"
    assert reviews[0].after["model_review_state"] == "approved"


def test_review_can_approve_or_reject_the_free_text(client, headers, approved_centre):
    approved_row = _save_free_text_equipment(
        client,
        headers,
        centre_id=approved_centre["id"],
        serial="AMS-FT-3",
        key="eq-ft-3",
    ).json()
    approved = client.post(
        f"/v1/equipment/{approved_row['id']}/model-review",
        json={"decision": "approve_text"},
        headers={
            **headers,
            "X-Actor-Phone": ADMIN_PHONE,
            "Idempotency-Key": "eq-ft-3-review",
        },
    )
    assert approved.status_code == 200, approved.text
    assert approved.json()["model_review_state"] == "approved"
    assert approved.json()["model_id"] is None

    rejected_row = _save_free_text_equipment(
        client,
        headers,
        centre_id=approved_centre["id"],
        serial="AMS-FT-4",
        key="eq-ft-4",
    ).json()
    rejected = client.post(
        f"/v1/equipment/{rejected_row['id']}/model-review",
        json={"decision": "reject", "note": "Not an Anita model."},
        headers={
            **headers,
            "X-Actor-Phone": ADMIN_PHONE,
            "Idempotency-Key": "eq-ft-4-review",
        },
    )
    assert rejected.status_code == 200, rejected.text
    assert rejected.json()["model_review_state"] == "rejected"
    assert rejected.json()["model_review_note"] == "Not an Anita model."


def test_second_model_review_returns_conflict_without_overwrite(
    client, headers, approved_centre
):
    created = _save_free_text_equipment(
        client,
        headers,
        centre_id=approved_centre["id"],
        serial="AMS-FT-7",
        key="eq-ft-7",
    ).json()
    first = client.post(
        f"/v1/equipment/{created['id']}/model-review",
        json={"decision": "approve_text", "note": "Nameplate checked."},
        headers={
            **headers,
            "X-Actor-Phone": ADMIN_PHONE,
            "Idempotency-Key": "eq-ft-7-review-1",
        },
    )
    assert first.status_code == 200, first.text
    reviewed_at = first.json()["model_reviewed_at"]
    reviewed_by = first.json()["model_reviewed_by"]

    second = client.post(
        f"/v1/equipment/{created['id']}/model-review",
        json={"decision": "reject", "note": "Trying to overwrite."},
        headers={
            **headers,
            "X-Actor-Phone": ADMIN_PHONE,
            "Idempotency-Key": "eq-ft-7-review-2",
        },
    )
    assert second.status_code == 409, second.text
    assert second.json()["code"] == "EQUIPMENT_REVIEW_ALREADY_DECIDED"

    current = client.get(f"/v1/equipment/{created['id']}", headers=headers)
    assert current.status_code == 200, current.text
    body = current.json()
    assert body["model_review_state"] == "approved"
    assert body["model_review_note"] == "Nameplate checked."
    assert body["model_reviewed_by"] == reviewed_by
    assert body["model_reviewed_at"] == reviewed_at

    factory = client.app.state.session_factory
    with factory() as db:
        reviews = [
            row
            for row in db.scalars(select(AuditLog)).all()
            if row.action == "equipment.model_reviewed"
            and str(row.entity_id) == created["id"]
        ]
    assert len(reviews) == 1


def test_model_review_reject_requires_a_note(client, headers, approved_centre):
    created = _save_free_text_equipment(
        client,
        headers,
        centre_id=approved_centre["id"],
        serial="AMS-FT-8",
        key="eq-ft-8",
    ).json()
    for index, note in enumerate((None, "   ")):
        response = client.post(
            f"/v1/equipment/{created['id']}/model-review",
            json={"decision": "reject", "note": note},
            headers={
                **headers,
                "X-Actor-Phone": ADMIN_PHONE,
                "Idempotency-Key": f"eq-ft-8-blank-{index}",
            },
        )
        assert response.status_code == 422, response.text
        assert response.json()["code"] == "VALIDATION_FAILED"

    pending = client.get(f"/v1/equipment/{created['id']}", headers=headers).json()
    assert pending["model_review_state"] == "pending"
    assert pending["model_reviewed_by"] is None
    assert pending["model_reviewed_at"] is None


def test_model_review_idempotent_replay_and_conflict(
    client, headers, approved_centre
):
    created = _save_free_text_equipment(
        client,
        headers,
        centre_id=approved_centre["id"],
        serial="AMS-FT-9",
        key="eq-ft-9",
    ).json()
    json_body = {"decision": "approve_text", "note": "Looks right."}
    request_headers = {
        **headers,
        "X-Actor-Phone": ADMIN_PHONE,
        "Idempotency-Key": "eq-ft-9-review",
    }
    first = client.post(
        f"/v1/equipment/{created['id']}/model-review",
        json=json_body,
        headers=request_headers,
    )
    assert first.status_code == 200, first.text

    replay = client.post(
        f"/v1/equipment/{created['id']}/model-review",
        json=json_body,
        headers=request_headers,
    )
    assert replay.status_code == 200, replay.text
    assert replay.headers.get("Idempotent-Replay") == "true"
    assert replay.json()["model_review_state"] == "approved"

    conflict = client.post(
        f"/v1/equipment/{created['id']}/model-review",
        json={"decision": "reject", "note": "Different body."},
        headers=request_headers,
    )
    assert conflict.status_code == 409, conflict.text
    assert conflict.json()["code"] == "IDEMPOTENCY_CONFLICT"

    factory = client.app.state.session_factory
    with factory() as db:
        reviews = [
            row
            for row in db.scalars(select(AuditLog)).all()
            if row.action == "equipment.model_reviewed"
            and str(row.entity_id) == created["id"]
        ]
    assert len(reviews) == 1


def test_catalogued_model_review_is_rejected_as_already_decided(
    client, headers, approved_centre
):
    model = _create_model(client, headers)
    created = _save_equipment(
        client,
        headers,
        centre_id=approved_centre["id"],
        model_id=model["id"],
        key="eq-ft-10",
    )
    assert created.status_code == 201, created.text
    assert created.json()["model_review_state"] == "not_required"
    response = client.post(
        f"/v1/equipment/{created.json()['id']}/model-review",
        json={"decision": "approve_text"},
        headers={
            **headers,
            "X-Actor-Phone": ADMIN_PHONE,
            "Idempotency-Key": "eq-ft-10-review",
        },
    )
    assert response.status_code == 409, response.text
    assert response.json()["code"] == "EQUIPMENT_REVIEW_ALREADY_DECIDED"


def test_review_requires_a_master_data_role(
    client, headers, approved_centre, mobile_token
):
    created = _save_free_text_equipment(
        client,
        headers,
        centre_id=approved_centre["id"],
        serial="AMS-FT-5",
        key="eq-ft-5",
    ).json()
    response = client.post(
        f"/v1/equipment/{created['id']}/model-review",
        json={"decision": "approve_text"},
        headers={"Authorization": f"Bearer {mobile_token}"},
    )
    assert response.status_code == 403, response.text
    assert response.json()["code"] == "FORBIDDEN"


def test_equipment_list_filters_by_review_state(client, headers, approved_centre):
    pending = _save_free_text_equipment(
        client,
        headers,
        centre_id=approved_centre["id"],
        serial="AMS-FT-6",
        key="eq-ft-6",
    ).json()
    model = _create_model(client, headers)
    _save_equipment(
        client,
        headers,
        centre_id=approved_centre["id"],
        model_id=model["id"],
        key="eq-filter-catalogue",
    )

    response = client.get(
        "/v1/equipment",
        params={"model_review_state": "pending"},
        headers=headers,
    )
    assert response.status_code == 200, response.text
    assert [item["id"] for item in response.json()["items"]] == [pending["id"]]

    invalid = client.get(
        "/v1/equipment",
        params={"model_review_state": "unknown"},
        headers=headers,
    )
    assert invalid.status_code == 422, invalid.text
    assert invalid.json()["code"] == "VALIDATION_FAILED"


def test_model_reviewer_can_read_equipment_only_nameplate_attachment(
    client, headers, approved_centre, make_submission
):
    """MDA-016: nameplate access must not depend on submission/ticket scope."""
    submission = make_submission(message_id="wamid-eq-only", key="sub-eq-only")
    attachment = _upload_photo(client, headers, submission["id"], key="att-eq-only")
    model = _create_model(client, headers)
    saved = _save_equipment(
        client,
        headers,
        centre_id=approved_centre["id"],
        model_id=model["id"],
        attachment_id=attachment["id"],
        key="eq-only-att",
    )
    assert saved.status_code == 201, saved.text
    equipment = saved.json()

    # Detach the submission link to simulate a standalone equipment upload.
    factory = client.app.state.session_factory
    with factory() as db:
        row = db.get(Attachment, uuid.UUID(attachment["id"]))
        assert row is not None
        row.submission_id = None
        db.commit()

    fetched = client.get(
        f"/v1/attachments/{attachment['id']}",
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE},
    )
    assert fetched.status_code == 200, fetched.text
    assert fetched.json()["equipment_id"] == equipment["id"]
    content = client.get(
        f"/v1/attachments/{attachment['id']}/content",
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE},
    )
    assert content.status_code == 200, content.text
    assert content.headers["content-type"].startswith("image/")


def test_equipment_nameplate_access_is_limited_to_permitted_roles(
    client, headers, approved_centre, make_submission, register_user
):
    """MDA-300 / EQ-F-02: nameplate photos are not readable by every
    INTERNAL_ROLES actor through the linked submission."""
    submission = make_submission(message_id="wamid-guard", key="sub-guard")
    attachment = _upload_photo(client, headers, submission["id"], key="att-guard")
    model = _create_model(client, headers)
    saved = _save_equipment(
        client,
        headers,
        centre_id=approved_centre["id"],
        model_id=model["id"],
        attachment_id=attachment["id"],
        key="eq-guard",
    )
    assert saved.status_code == 201, saved.text

    for phone, role, key in (
        (WEBSITE_PHONE, "website_admin", "guard-web"),
        (INVENTORY_PHONE, "inventory_user", "guard-inv"),
        (MANAGER_PHONE, "reporting_manager", "guard-mgr"),
    ):
        register_user(phone=phone, name=f"Guard {role}", key=key)
        _set_only_role(client, phone, role)
        actor = {**headers, "X-Actor-Phone": phone}
        listed = client.get(f"/v1/attachments/{attachment['id']}", headers=actor)
        assert listed.status_code == 403, (role, listed.text)
        assert listed.json()["code"] == "FORBIDDEN"
        content = client.get(
            f"/v1/attachments/{attachment['id']}/content", headers=actor
        )
        assert content.status_code == 403, (role, content.text)

    # The submitting field user (owner) and model reviewers may read it.
    owner_headers = {**headers, "X-Actor-Phone": FIELD_PHONE}
    owner = client.get(f"/v1/attachments/{attachment['id']}", headers=owner_headers)
    assert owner.status_code == 200, owner.text
    owner_content = client.get(
        f"/v1/attachments/{attachment['id']}/content", headers=owner_headers
    )
    assert owner_content.status_code == 200, owner_content.text
    reviewer_headers = {**headers, "X-Actor-Phone": ADMIN_PHONE}
    reviewer = client.get(f"/v1/attachments/{attachment['id']}", headers=reviewer_headers)
    assert reviewer.status_code == 200, reviewer.text

    # Also enforce the guard when the attachment has no submission/ticket link.
    with client.app.state.session_factory() as db:
        row = db.get(Attachment, uuid.UUID(attachment["id"]))
        assert row is not None
        row.submission_id = None
        db.commit()
    for phone in (WEBSITE_PHONE, INVENTORY_PHONE, MANAGER_PHONE):
        actor = {**headers, "X-Actor-Phone": phone}
        fetched = client.get(f"/v1/attachments/{attachment['id']}", headers=actor)
        assert fetched.status_code == 403, (phone, fetched.text)
    reviewer_after = client.get(
        f"/v1/attachments/{attachment['id']}", headers=reviewer_headers
    )
    assert reviewer_after.status_code == 200, reviewer_after.text
