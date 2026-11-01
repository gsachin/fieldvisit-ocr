from __future__ import annotations

from tests.conftest import ADMIN_PHONE, FIELD_PHONE


def test_service_key_is_required(client):
    response = client.post("/v1/users/resolve", json={"phone": FIELD_PHONE})
    assert response.status_code == 401
    assert response.json()["code"] == "UNAUTHORIZED"


def test_resolve_unregistered_phone(client, headers):
    response = client.post(
        "/v1/users/resolve",
        json={"phone": FIELD_PHONE},
        headers=headers,
    )
    assert response.status_code == 200
    body = response.json()
    assert body["registered"] is False
    assert body["allowed_actions"] == ["register"]


def test_register_and_resolve(client, headers, register_user):
    user = register_user()
    assert user["registered"] is True
    assert user["user"]["status"] == "active"
    assert user["user"]["roles"] == ["field_visitor"]

    response = client.post(
        "/v1/users/resolve",
        json={"phone": FIELD_PHONE},
        headers=headers,
    )
    assert response.status_code == 200
    body = response.json()
    assert body["registered"] is True
    assert body["user"]["id"] == user["user"]["id"]
    assert "create_submission" in body["allowed_actions"]


def test_register_replay_and_conflict(client, headers):
    body = {"phone": ADMIN_PHONE, "name": "Meera Joshi"}
    first = client.post(
        "/v1/users/register",
        json=body,
        headers={**headers, "Idempotency-Key": "register-admin"},
    )
    assert first.status_code == 201

    replay = client.post(
        "/v1/users/register",
        json=body,
        headers={**headers, "Idempotency-Key": "register-admin"},
    )
    assert replay.status_code == 201
    assert replay.headers["Idempotent-Replay"] == "true"
    assert replay.json()["user"]["id"] == first.json()["user"]["id"]

    conflict = client.post(
        "/v1/users/register",
        json={"phone": ADMIN_PHONE, "name": "Someone Else"},
        headers={**headers, "Idempotency-Key": "register-admin"},
    )
    assert conflict.status_code == 409
    assert conflict.json()["code"] == "IDEMPOTENCY_CONFLICT"


def test_register_requires_idempotency_key(client, headers):
    response = client.post(
        "/v1/users/register",
        json={"phone": FIELD_PHONE, "name": "Rahul Sharma"},
        headers=headers,
    )
    assert response.status_code == 400
    assert response.json()["code"] == "IDEMPOTENCY_KEY_REQUIRED"


def test_get_user(client, headers, register_user):
    user = register_user()
    response = client.get(f"/v1/users/{user['user']['id']}", headers=headers)
    assert response.status_code == 200
    assert response.json()["phone"] == FIELD_PHONE
