"""G11 models and service types: role gate, filters/usage count and idempotency."""
from __future__ import annotations

from sqlalchemy import select

from app.db.models import User
from app.services import auth as auth_service
from tests.conftest import ADMIN_PHONE, DASHBOARD_PASSWORD


def _login_with_role(client, register_user, phone: str, name: str, role: str, key: str):
    register_user(phone=phone, name=name, key=key)
    factory = client.app.state.session_factory
    with factory() as db:
        user = db.scalar(select(User).where(User.phone == phone))
        assert user is not None
        auth_service.set_password(db, user, DASHBOARD_PASSWORD)
        if role:
            auth_service.ensure_role(db, user, role)
    login = client.post(
        "/v1/auth/login", json={"phone": phone, "password": DASHBOARD_PASSWORD}
    )
    assert login.status_code == 200, login.text
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


def test_model_create_requires_master_data_role(
    client, headers, approved_centre, register_user
):
    manager_headers = _login_with_role(
        client,
        register_user,
        "+919700000911",
        "Reporting Manager",
        "reporting_manager",
        "g11-manager",
    )
    denied = client.post(
        "/v1/models",
        json={"product_code": "G11-NO-MGR", "name": "Manager blocked"},
        headers=manager_headers,
    )
    assert denied.status_code == 403, denied.text
    assert denied.json()["code"] == "FORBIDDEN"

    master_headers = _login_with_role(
        client,
        register_user,
        "+919700000912",
        "Master Admin",
        "master_data_admin",
        "g11-master",
    )
    allowed = client.post(
        "/v1/models",
        json={"product_code": "G11-MASTER-OK", "name": "Master allowed"},
        headers=master_headers,
    )
    assert allowed.status_code == 201, allowed.text


def test_model_filters_and_equipment_usage_count(
    client, headers, approved_centre
):
    admin = {**headers, "X-Actor-Phone": ADMIN_PHONE}
    active_pub = client.post(
        "/v1/models",
        json={
            "product_code": "G11-ACTIVE-PUB",
            "name": "Active published",
            "website_published": True,
        },
        headers=admin,
    )
    assert active_pub.status_code == 201, active_pub.text
    inactive = client.post(
        "/v1/models",
        json={
            "product_code": "G11-INACTIVE",
            "name": "Inactive model",
            "active": False,
        },
        headers=admin,
    )
    assert inactive.status_code == 201, inactive.text

    equipment = client.post(
        "/v1/equipment",
        json={
            "centre_id": approved_centre["id"],
            "model_id": active_pub.json()["id"],
            "serial_number": "G11-SN-1",
        },
        headers={**admin, "Idempotency-Key": "g11-eq-1"},
    )
    assert equipment.status_code == 201, equipment.text

    inactive_list = client.get(
        "/v1/models",
        params={"include_inactive": "true", "active": "false"},
        headers=admin,
    )
    assert inactive_list.status_code == 200, inactive_list.text
    assert [item["product_code"] for item in inactive_list.json()] == [
        "G11-INACTIVE"
    ]

    published_list = client.get(
        "/v1/models",
        params={"include_inactive": "true", "website_published": "true"},
        headers=admin,
    )
    assert published_list.status_code == 200, published_list.text
    published_codes = {item["product_code"] for item in published_list.json()}
    assert "G11-ACTIVE-PUB" in published_codes
    assert "G11-INACTIVE" not in published_codes

    all_list = client.get(
        "/v1/models",
        params={"include_inactive": "true", "q": "G11"},
        headers=admin,
    )
    assert all_list.status_code == 200, all_list.text
    usage = {item["product_code"]: item["equipment_usage_count"] for item in all_list.json()}
    assert usage["G11-ACTIVE-PUB"] == 1
    assert usage["G11-INACTIVE"] == 0


def test_service_type_create_idempotency_key_replays_once(
    client, headers, approved_centre
):
    admin = {**headers, "X-Actor-Phone": ADMIN_PHONE}
    body = {
        "code": "g11_idempotent",
        "label": "Idempotent visit",
        "requires_approval": False,
        "checklist": ["Check one"],
    }
    first = client.post(
        "/v1/service-types",
        json=body,
        headers={**admin, "Idempotency-Key": "g11-st-idem-1"},
    )
    assert first.status_code == 201, first.text
    second = client.post(
        "/v1/service-types",
        json=body,
        headers={**admin, "Idempotency-Key": "g11-st-idem-1"},
    )
    assert second.status_code == 201, second.text
    assert second.headers.get("Idempotent-Replay") == "true"
    assert second.json()["id"] == first.json()["id"]

    listing = client.get(
        "/v1/service-types",
        params={"include_inactive": "true"},
        headers=admin,
    )
    matches = [
        item for item in listing.json() if item["code"] == "g11_idempotent"
    ]
    assert len(matches) == 1
