from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import select

from app.db.models import AuditLog
from tests.conftest import ADMIN_PHONE, FIELD_PHONE, MOBILE_PHONE


def _create(client, headers, **overrides: Any):
    body: dict[str, Any] = {
        "code": "install",
        "label": "Installation",
        "requires_approval": True,
        "checklist": ["Check power", "Check network"],
    }
    body.update(overrides)
    return client.post(
        "/v1/service-types",
        json=body,
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE},
    )


def test_service_type_is_created_and_normalised(client, headers, approved_centre):
    response = _create(
        client,
        headers,
        code="  Field-Install  ",
        label="  Field install  ",
    )
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["code"] == "field_install"
    assert body["label"] == "Field install"
    assert body["active"] is True
    assert body["requires_approval"] is True
    assert body["checklist"] == ["Check power", "Check network"]


def test_duplicate_service_code_is_rejected(client, headers, approved_centre):
    first = _create(client, headers, code="install")
    assert first.status_code == 201, first.text

    second = _create(client, headers, code="INSTALL", label="Duplicate")
    assert second.status_code == 409, second.text
    assert second.json()["code"] == "SERVICE_TYPE_ALREADY_EXISTS"


def test_invalid_service_code_is_rejected(client, headers, approved_centre):
    response = _create(client, headers, code="!!")
    assert response.status_code == 422, response.text
    body = response.json()
    assert body["code"] == "VALIDATION_FAILED"
    assert [item["field"] for item in body["fields"]] == ["code"]


def test_service_type_write_requires_a_master_data_role(
    client, headers, approved_centre, mobile_token
):
    headers_user = {"Authorization": f"Bearer {mobile_token}"}
    created = client.post(
        "/v1/service-types",
        json={"code": "mobile_blocked", "label": "Blocked"},
        headers=headers_user,
    )
    assert created.status_code == 403, created.text
    assert created.json()["code"] == "FORBIDDEN"

    existing = _create(client, headers, code="editable").json()
    patched = client.patch(
        f"/v1/service-types/{existing['id']}",
        json={"label": "Blocked change"},
        headers=headers_user,
    )
    assert patched.status_code == 403, patched.text


def test_service_type_update_is_audited(client, headers, approved_centre):
    created = _create(
        client,
        headers,
        code="calibration",
        label="Calibration",
    ).json()

    response = client.patch(
        f"/v1/service-types/{created['id']}",
        json={
            "label": "Calibration visit",
            "requires_approval": False,
            "checklist": ["Zero the scale"],
        },
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["label"] == "Calibration visit"
    assert body["requires_approval"] is False
    assert body["checklist"] == ["Zero the scale"]

    factory = client.app.state.session_factory
    with factory() as db:
        audits = db.scalars(
            select(AuditLog).where(AuditLog.action == "service_type.updated")
        ).all()
    assert len(audits) == 1
    assert audits[0].before["label"] == "Calibration"
    assert audits[0].after["label"] == "Calibration visit"


def test_deactivated_service_type_leaves_the_default_list(
    client, headers, approved_centre
):
    created = _create(client, headers, code="temp_visit", label="Temporary visit").json()

    patched = client.patch(
        f"/v1/service-types/{created['id']}",
        json={"active": False},
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE},
    )
    assert patched.status_code == 200, patched.text
    assert patched.json()["active"] is False

    listing = client.get("/v1/service-types", headers=headers)
    assert created["id"] not in {item["id"] for item in listing.json()}

    full = client.get(
        "/v1/service-types",
        params={"include_inactive": "true"},
        headers=headers,
    )
    assert full.status_code == 200, full.text
    row = next(item for item in full.json() if item["id"] == created["id"])
    assert row["active"] is False


def test_unknown_service_type_returns_not_found(client, headers, approved_centre):
    response = client.patch(
        f"/v1/service-types/{uuid.uuid4()}",
        json={"label": "Missing"},
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE},
    )
    assert response.status_code == 404, response.text
    assert response.json()["code"] == "NOT_FOUND"


def _create_model(client, headers, code: str = "ANITA-CT-64"):
    response = client.post(
        "/v1/models",
        json={
            "product_code": code,
            "name": "Anita CT 64",
            "brand": "Anita",
            "family": "CT",
            "public_description": "64-slice CT scanner",
        },
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE},
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_model_update_changes_allow_listed_fields(client, headers, approved_centre):
    created = _create_model(client, headers)
    response = client.patch(
        f"/v1/models/{created['id']}",
        json={
            "name": "Anita CT 64 Prime",
            "brand": "Anita Medical",
            "family": "CT",
            "public_description": "64-slice scanner with the Prime console.",
            "website_published": True,
        },
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["product_code"] == "ANITA-CT-64"
    assert body["name"] == "Anita CT 64 Prime"
    assert body["brand"] == "Anita Medical"
    assert body["website_published"] is True

    factory = client.app.state.session_factory
    with factory() as db:
        audits = db.scalars(
            select(AuditLog).where(AuditLog.action == "model.updated")
        ).all()
    assert len(audits) == 1
    assert audits[0].before["name"] == "Anita CT 64"
    assert audits[0].after["name"] == "Anita CT 64 Prime"


def test_model_product_code_is_not_editable(client, headers, approved_centre):
    created = _create_model(client, headers)
    response = client.patch(
        f"/v1/models/{created['id']}",
        json={"product_code": "NEW-CODE"},
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE},
    )
    assert response.status_code == 422, response.text
    assert response.json()["code"] == "VALIDATION_FAILED"


def test_model_update_requires_a_master_data_role(
    client, headers, approved_centre, mobile_token
):
    created = _create_model(client, headers)
    response = client.patch(
        f"/v1/models/{created['id']}",
        json={"website_published": True},
        headers={"Authorization": f"Bearer {mobile_token}"},
    )
    assert response.status_code == 403, response.text
    assert response.json()["code"] == "FORBIDDEN"


def test_unknown_model_returns_not_found(client, headers, approved_centre):
    response = client.patch(
        f"/v1/models/{uuid.uuid4()}",
        json={"name": "Missing"},
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE},
    )
    assert response.status_code == 404, response.text
    assert response.json()["code"] == "NOT_FOUND"


def _admin_headers(headers, phone: str = ADMIN_PHONE, key: str | None = None):
    payload = {**headers, "X-Actor-Phone": phone}
    if key is not None:
        payload["Idempotency-Key"] = key
    return payload


def _list_users(client, headers, q: str | None = None):
    response = client.get(
        "/v1/users",
        params={"q": q} if q else None,
        headers=headers,
    )
    assert response.status_code == 200, response.text
    return response.json()


def _create_team(client, headers, *, name: str = "Pune field team", manager: str | None = None, key: str):
    response = client.post(
        "/v1/teams",
        json={"name": name, "manager_user_id": manager},
        headers=_admin_headers(headers, key=key),
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_user_admin_lists_users(client, headers, approved_centre):
    users = _list_users(client, headers)
    phones = {user["phone"] for user in users}
    assert {FIELD_PHONE, ADMIN_PHONE} <= phones
    admin = next(user for user in users if user["phone"] == ADMIN_PHONE)
    assert "master_data_admin" in admin["roles"]


def test_user_admin_creates_a_staff_user_with_roles_and_team(
    client, headers, approved_centre
):
    team = _create_team(client, headers, manager=None, key="team-create-user")

    response = client.post(
        "/v1/users",
        json={
            "phone": "+919812300111",
            "name": "  Nisha Rao  ",
            "email": "nisha.rao@example.com",
            "employee_code": "EMP-101",
            "roles": ["reporting_manager", "inventory_user"],
            "team_id": team["id"],
        },
        headers=_admin_headers(headers, key="user-create-1"),
    )
    assert response.status_code == 201, response.text
    user = response.json()
    assert user["name"] == "Nisha Rao"
    assert user["status"] == "active"
    assert set(user["roles"]) == {"reporting_manager", "inventory_user"}
    assert user["team"]["id"] == team["id"]

    factory = client.app.state.session_factory
    with factory() as db:
        audits = db.scalars(
            select(AuditLog).where(AuditLog.action == "user.created")
        ).all()
    assert len(audits) == 1
    assert audits[0].after["employee_code"] == "EMP-101"

    duplicate = client.post(
        "/v1/users",
        json={"phone": "+919812300111", "name": "Duplicate"},
        headers=_admin_headers(headers, key="user-create-dup"),
    )
    assert duplicate.status_code == 409, duplicate.text
    assert duplicate.json()["code"] == "USER_ALREADY_REGISTERED"


def test_user_admin_rejects_unknown_roles(client, headers, approved_centre):
    response = client.post(
        "/v1/users",
        json={
            "phone": "+919812300222",
            "name": "Bad Role",
            "roles": ["not_a_role"],
        },
        headers=_admin_headers(headers, key="user-bad-role"),
    )
    assert response.status_code == 422, response.text
    assert response.json()["code"] == "VALIDATION_FAILED"


def test_user_admin_updates_status_roles_and_team(client, headers, approved_centre):
    created = client.post(
        "/v1/users",
        json={"phone": "+919812300333", "name": "Ravi Kulkarni"},
        headers=_admin_headers(headers, key="user-update-create"),
    ).json()
    team = _create_team(client, headers, manager=None, key="team-update")

    response = client.patch(
        f"/v1/users/{created['id']}",
        json={
            "status": "suspended",
            "roles": ["reporting_manager"],
            "team_id": team["id"],
        },
        headers=_admin_headers(headers),
    )
    assert response.status_code == 200, response.text
    user = response.json()
    assert user["status"] == "suspended"
    assert user["roles"] == ["reporting_manager"]
    assert user["team"]["id"] == team["id"]

    factory = client.app.state.session_factory
    with factory() as db:
        audits = db.scalars(
            select(AuditLog).where(AuditLog.action == "user.updated")
        ).all()
    assert len(audits) == 1
    assert audits[0].before["status"] == "active"
    assert audits[0].after["status"] == "suspended"


def test_user_admin_cannot_change_own_roles_or_status(client, headers, approved_centre):
    admin = next(
        user for user in _list_users(client, headers) if user["phone"] == ADMIN_PHONE
    )
    response = client.patch(
        f"/v1/users/{admin['id']}",
        json={"roles": ["system_admin"], "status": "suspended"},
        headers=_admin_headers(headers),
    )
    assert response.status_code == 403, response.text
    assert response.json()["code"] == "FORBIDDEN"


def test_suspended_user_token_is_rejected(client, headers, mobile_token, approved_centre):
    mobile = next(
        user for user in _list_users(client, headers) if user["phone"] == MOBILE_PHONE
    )
    suspended = client.patch(
        f"/v1/users/{mobile['id']}",
        json={"status": "suspended"},
        headers=_admin_headers(headers),
    )
    assert suspended.status_code == 200, suspended.text

    blocked = client.get(
        "/v1/tickets", headers={"Authorization": f"Bearer {mobile_token}"}
    )
    assert blocked.status_code == 401, blocked.text


def test_user_admin_is_system_admin_only(client, dashboard_user, login):
    session = login()
    token = session.json()["access_token"]
    response = client.get(
        "/v1/users", headers={"Authorization": f"Bearer {token}"}
    )
    assert response.status_code == 403, response.text
    assert response.json()["code"] == "FORBIDDEN"


def test_team_admin_create_update_and_validation(client, headers, approved_centre):
    manager = next(
        user for user in _list_users(client, headers) if user["phone"] == ADMIN_PHONE
    )
    team = _create_team(client, headers, name="Mumbai field team", manager=manager["id"], key="team-1")
    assert team["manager_user_id"] == manager["id"]
    assert team["manager_name"] == "Meera Joshi"

    renamed = client.patch(
        f"/v1/teams/{team['id']}",
        json={"name": "Mumbai service team", "manager_user_id": None},
        headers=_admin_headers(headers),
    )
    assert renamed.status_code == 200, renamed.text
    assert renamed.json()["name"] == "Mumbai service team"
    assert renamed.json()["manager_user_id"] is None

    bad_manager = client.patch(
        f"/v1/teams/{team['id']}",
        json={"manager_user_id": str(uuid.uuid4())},
        headers=_admin_headers(headers),
    )
    assert bad_manager.status_code == 422, bad_manager.text
    assert bad_manager.json()["code"] == "VALIDATION_FAILED"

    listed = client.get("/v1/teams", headers=headers)
    assert listed.status_code == 200, listed.text
    assert {row["id"] for row in listed.json()} == {team["id"]}


def test_admin_config_exposes_environment_settings(client, headers, approved_centre):
    response = client.get("/v1/admin/config", headers=headers)
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["runtime_editable"] is False
    assert body["source"] == "environment"
    assert set(body["mandatory_centre_fields"]) == {
        "centre_name",
        "phones",
        "address.line1",
        "address.pin",
        "address.district",
    }
    assert {"submission_received", "verification_failed"} <= set(
        body["notification_template_keys"]
    )


def test_admin_config_requires_system_admin(client, dashboard_user, login):
    session = login()
    token = session.json()["access_token"]
    response = client.get(
        "/v1/admin/config", headers={"Authorization": f"Bearer {token}"}
    )
    assert response.status_code == 403, response.text
    assert response.json()["code"] == "FORBIDDEN"
