from __future__ import annotations

from datetime import datetime, timedelta, timezone

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.pool import StaticPool

from app.config import Settings
from app.main import create_app


@pytest.fixture
def service():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    settings = Settings(
        database_url="sqlite://",
        service_api_key="test-service-key",
        jwt_secret="test-jwt-secret-32-bytes-minimum",
        jwt_issuer="test-issuer",
    )
    app = create_app(settings=settings, engine=engine)
    with TestClient(app) as client:
        yield client, app, settings


def _token(settings: Settings) -> str:
    return jwt.encode(
        {
            "sub": "user-1",
            "iss": settings.jwt_issuer,
            "exp": datetime.now(timezone.utc) + timedelta(minutes=5),
        },
        settings.jwt_secret,
        algorithm="HS256",
    )


def test_health_ready_and_metrics(service):
    client, _, _ = service
    assert client.get("/health").status_code == 200
    assert client.get("/ready").status_code == 200
    assert client.get("/metrics").status_code == 200


def test_openapi_declares_security_and_public_overrides(service):
    client, _, _ = service
    schema = client.get("/openapi.json").json()
    assert set(schema["components"]["securitySchemes"]) == {"bearerAuth", "serviceKey"}
    assert schema["paths"]["/health"]["get"]["security"] == []
    assert schema["paths"]["/ready"]["get"]["security"] == []
    assert schema["paths"]["/internal/outbox/dispatch"]["post"]["security"] == [{"serviceKey": []}]


def test_requires_auth(service):
    client, _, _ = service
    assert client.post("/v1/example", json={"message": "hello"}).status_code == 401


def test_service_key_and_idempotency(service):
    client, app, _ = service
    headers = {"X-Service-Key": "test-service-key", "Idempotency-Key": "key-1"}
    first = client.post("/v1/example", json={"message": "hello"}, headers=headers)
    second = client.post("/v1/example", json={"message": "hello"}, headers=headers)
    assert first.status_code == 201
    assert second.status_code == 201
    assert first.json()["id"] == second.json()["id"]


def test_user_jwt(service):
    client, _, settings = service
    headers = {"Authorization": f"Bearer {_token(settings)}"}
    response = client.post("/v1/example", json={"message": "from jwt"}, headers=headers)
    assert response.status_code == 201
    event_id = response.json()["id"]
    fetched = client.get(f"/v1/example/{event_id}", headers=headers)
    assert fetched.status_code == 200
    assert fetched.json()["status"] == "pending"


def test_outbox_dispatch_is_idempotent(service):
    client, app, _ = service
    headers = {"X-Service-Key": "test-service-key"}
    created = client.post("/v1/example", json={"message": "dispatch me"}, headers=headers)
    assert created.status_code == 201
    first = client.post("/internal/outbox/dispatch", headers=headers)
    second = client.post("/internal/outbox/dispatch", headers=headers)
    assert first.json()["sent"] == 1
    assert second.json()["sent"] == 0
    assert len(app.state.published) == 1


def test_invalid_payload(service):
    client, _, _ = service
    response = client.post(
        "/v1/example",
        json={"message": ""},
        headers={"X-Service-Key": "test-service-key"},
    )
    assert response.status_code == 422
