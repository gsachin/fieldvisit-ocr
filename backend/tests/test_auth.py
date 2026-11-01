from __future__ import annotations

from sqlalchemy import select

from app.db.models import User, UserStatus
from tests.conftest import DASHBOARD_PASSWORD, FIELD_PHONE


def test_login_returns_token_and_roles(client, dashboard_user, login):
    response = login()
    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["access_token"]
    assert body["expires_in"] > 0
    assert body["user"]["phone"] == FIELD_PHONE
    assert "field_visitor" in body["user"]["roles"]
    assert "master_data_admin" in body["user"]["roles"]


def test_login_rejects_wrong_password(client, dashboard_user, login):
    response = login(password="wrong-password")
    assert response.status_code == 401
    assert response.json()["code"] == "INVALID_CREDENTIALS"


def test_login_rejects_unknown_phone(client, login):
    response = login(phone="+919999999999")
    assert response.status_code == 401
    assert response.json()["code"] == "INVALID_CREDENTIALS"


def test_login_requires_service_key(client, dashboard_user):
    response = client.post(
        "/v1/auth/login",
        json={"phone": FIELD_PHONE, "password": DASHBOARD_PASSWORD},
    )
    assert response.status_code == 401
    assert response.json()["code"] == "UNAUTHORIZED"


def test_login_rejects_inactive_user(client, dashboard_user, login):
    factory = client.app.state.session_factory
    with factory() as db:
        user = db.scalar(select(User).where(User.phone == FIELD_PHONE))
        assert user is not None
        user.status = UserStatus.SUSPENDED
        db.commit()

    response = login()
    assert response.status_code == 401
    assert response.json()["code"] == "INVALID_CREDENTIALS"


def test_me_returns_the_session_user(client, headers, dashboard_user, login):
    token = login().json()["access_token"]
    response = client.get(
        "/v1/auth/me",
        headers={**headers, "Authorization": f"Bearer {token}"},
    )
    assert response.status_code == 200
    assert response.json()["phone"] == FIELD_PHONE


def test_me_rejects_an_invalid_token(client, headers):
    response = client.get(
        "/v1/auth/me",
        headers={**headers, "Authorization": "Bearer not-a-token"},
    )
    assert response.status_code == 401
    assert response.json()["code"] == "SESSION_INVALID"


def test_password_minimum_length(client, dashboard_user):
    from app.services.auth import hash_password

    try:
        hash_password("short")
    except ValueError as exc:
        assert "10 characters" in str(exc)
    else:
        raise AssertionError("Short password should be rejected.")
