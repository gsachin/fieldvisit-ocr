from __future__ import annotations

from datetime import datetime, timedelta, timezone

import jwt

from app.security.workload import JwksWorkloadIdentityVerifier, WorkloadIdentityVerifier
from tests.conftest import ADMIN_PHONE, FIELD_PHONE
from tests.step5_support import service_type


def _workload_token(secret: str) -> str:
    now = datetime.now(timezone.utc)
    return jwt.encode(
        {
            "sub": "dashboard-bff",
            "iss": "anita-bff",
            "aud": "anita-api",
            "iat": now,
            "exp": now + timedelta(minutes=5),
        },
        secret,
        algorithm="HS256",
    )


def test_workload_token_authenticates_bff_and_actor(
    client, register_user, grant_role
):
    register_user()
    register_user(phone=ADMIN_PHONE, name="Meera Joshi", key="reg-workload-admin")
    grant_role(ADMIN_PHONE, "master_data_admin")
    secret = "managed-workload-secret-at-least-32"
    client.app.state.workload_identity = WorkloadIdentityVerifier(
        secret, "anita-bff", "anita-api"
    )
    token = _workload_token(secret)

    # A workload token with no actor fails closed on user-serving routes.
    denied = client.get(
        "/v1/tickets",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert denied.status_code == 401, denied.text
    assert denied.json()["code"] == "ACTOR_REQUIRED"

    # With an actor header the workload caller sees that user's scoped rows.
    listed = client.get(
        "/v1/tickets",
        headers={
            "Authorization": f"Bearer {token}",
            "X-Actor-Id": FIELD_PHONE,
        },
    )
    assert listed.status_code == 200, listed.text

    # Role checks use the resolved actor's DB roles, not the workload token.
    forbidden = client.post(
        "/v1/materials",
        json={"code": "BFF-WORKLOAD-01", "name": "Workload material", "unit": "pcs"},
        headers={
            "Authorization": f"Bearer {token}",
            "X-Actor-Id": FIELD_PHONE,
            "Idempotency-Key": "workload-material-field",
        },
    )
    assert forbidden.status_code == 403, forbidden.text
    assert forbidden.json()["code"] == "FORBIDDEN"

    created = client.post(
        "/v1/materials",
        json={"code": "BFF-WORKLOAD-01", "name": "Workload material", "unit": "pcs"},
        headers={
            "Authorization": f"Bearer {token}",
            "X-Actor-Id": ADMIN_PHONE,
            "Idempotency-Key": "workload-material",
        },
    )
    assert created.status_code == 201, created.text


def _token_with(secret, *, sub="dashboard-bff", lifetime_minutes=5):
    now = datetime.now(timezone.utc)
    return jwt.encode(
        {
            "sub": sub,
            "iss": "anita-bff",
            "aud": "anita-api",
            "iat": now,
            "exp": now + timedelta(minutes=lifetime_minutes),
        },
        secret,
        algorithm="HS256",
    )


def test_workload_verifier_rejects_long_lived_and_wrong_subject():
    # Cleanup (ex-#36): correctly-signed tokens still fail when they claim a
    # lifetime beyond the short-lived bootstrap window or a different subject.
    secret = "managed-workload-secret-at-least-32"
    verifier = WorkloadIdentityVerifier(secret, "anita-bff", "anita-api")

    assert verifier.verify(_token_with(secret)) is not None
    assert verifier.verify(_token_with(secret, lifetime_minutes=60)) is None
    assert verifier.verify(_token_with(secret, lifetime_minutes=24 * 365)) is None
    assert verifier.verify(_token_with(secret, sub="some-other-service")) is None


def test_user_jwt_actor_id_header_compared_as_uuid_or_phone(
    client, headers, mobile_user, mobile_headers, approved_centre
):
    # Cleanup (ex-#36): X-Actor-Id carrying a UUID must compare against the
    # user id (not be phone-normalized); a phone value still compares as phone.
    # Ticket creation exercises resolve_actor's signed-in-user branch.
    login = client.post(
        "/v1/auth/login",
        json={"phone": "+919700000001", "password": "correct-horse-battery"},
        headers=headers,
    )
    assert login.status_code == 200, login.text
    user_id = login.json()["user"]["id"]
    bd = service_type(client, headers, "business_development")

    def _create(actor_header, *, key):
        return client.post(
            "/v1/tickets",
            json={
                "centre_id": approved_centre["id"],
                "service_type_id": bd["id"],
                "visitor_phone": "+919700000001",
            },
            headers={
                **mobile_headers,
                "X-Actor-Id": actor_header,
                "Idempotency-Key": key,
            },
        )

    own_uuid = _create(user_id, key="actor-id-own-uuid")
    assert own_uuid.status_code == 201, own_uuid.text

    other_uuid = _create(
        "00000000-0000-0000-0000-000000000001", key="actor-id-other-uuid"
    )
    assert other_uuid.status_code == 403, other_uuid.text

    own_phone = _create("+919700000001", key="actor-id-own-phone")
    assert own_phone.status_code == 201, own_phone.text


def _rsa_jwk(kid: str):
    import base64

    from cryptography.hazmat.primitives import serialization
    from cryptography.hazmat.primitives.asymmetric import rsa

    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    numbers = private_key.public_key().public_numbers()

    def _b64u(value: int) -> str:
        raw = value.to_bytes((value.bit_length() + 7) // 8, "big")
        return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")

    jwk = {
        "kty": "RSA",
        "kid": kid,
        "use": "sig",
        "alg": "RS256",
        "n": _b64u(numbers.n),
        "e": _b64u(numbers.e),
    }
    pem = private_key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    )
    return jwk, pem


def _rs256_token(pem: bytes, kid: str, *, iss="anita-bff", lifetime_minutes=5) -> str:
    now = datetime.now(timezone.utc)
    return jwt.encode(
        {
            "sub": "dashboard-bff",
            "iss": iss,
            "aud": "anita-api",
            "iat": now,
            "exp": now + timedelta(minutes=lifetime_minutes),
        },
        pem,
        algorithm="RS256",
        headers={"kid": kid},
    )


def test_jwks_verifier_accepts_rs256_and_rejects_forgeries():
    jwk, pem = _rsa_jwk("kid-1")
    calls = {"count": 0}

    def fetcher(url):
        calls["count"] += 1
        return {"keys": [jwk]}

    verifier = JwksWorkloadIdentityVerifier(
        "https://idp.example.com/.well-known/jwks.json",
        "anita-bff",
        "anita-api",
        fetcher=fetcher,
    )
    assert verifier.verify(_rs256_token(pem, "kid-1")) is not None
    # HS256 tokens are not accepted in JWKS mode.
    assert verifier.verify(_workload_token("managed-workload-secret-at-least-32")) is None
    # Unknown kid.
    assert verifier.verify(_rs256_token(pem, "kid-unknown")) is None
    # Wrong issuer.
    assert verifier.verify(_rs256_token(pem, "kid-1", iss="evil-idp")) is None
    # Over-long lifetime still rejected.
    assert verifier.verify(_rs256_token(pem, "kid-1", lifetime_minutes=60)) is None


def test_jwks_verifier_refetches_on_unknown_kid_rotation():
    jwk1, pem1 = _rsa_jwk("kid-1")
    jwk2, pem2 = _rsa_jwk("kid-2")
    documents = [{"keys": [jwk1]}, {"keys": [jwk1, jwk2]}]
    calls = {"count": 0}

    def fetcher(url):
        calls["count"] += 1
        return documents[min(calls["count"] - 1, len(documents) - 1)]

    verifier = JwksWorkloadIdentityVerifier(
        "https://idp.example.com/jwks.json", "anita-bff", "anita-api", fetcher=fetcher
    )
    assert verifier.verify(_rs256_token(pem1, "kid-1")) is not None
    assert verifier.verify(_rs256_token(pem2, "kid-2")) is not None
    assert calls["count"] >= 2


def test_jwks_token_authenticates_bff(client, register_user):
    register_user()
    jwk, pem = _rsa_jwk("kid-1")
    client.app.state.workload_identity = JwksWorkloadIdentityVerifier(
        "https://idp.example.com/jwks.json",
        "anita-bff",
        "anita-api",
        fetcher=lambda url: {"keys": [jwk]},
    )
    token = _rs256_token(pem, "kid-1")
    denied = client.get("/v1/tickets", headers={"Authorization": f"Bearer {token}"})
    assert denied.status_code == 401, denied.text
    assert denied.json()["code"] == "ACTOR_REQUIRED"
    listed = client.get(
        "/v1/tickets",
        headers={
            "Authorization": f"Bearer {token}",
            "X-Actor-Id": FIELD_PHONE,
        },
    )
    assert listed.status_code == 200, listed.text


def test_legacy_routes_not_mounted_when_disabled():
    # Cleanup (ex-#37): disabled legacy surface is absent from the router
    # itself, not merely 404'd by middleware.
    from app.config import Settings
    from app.main import create_app

    disabled = create_app(settings=Settings(environment="development", legacy_routes_enabled=False))
    paths = {getattr(route, "path", None) for route in disabled.router.routes}
    assert "/v1/config" not in paths
    assert "/v1/visits" not in paths
    assert "/health" in paths

    enabled = create_app(settings=Settings(environment="development", legacy_routes_enabled=True))
    enabled_paths = {getattr(route, "path", None) for route in enabled.router.routes}
    assert "/v1/config" in enabled_paths


def test_service_key_is_rejected_when_disabled(client, headers):
    client.app.state.settings.service_key_auth_enabled = False
    response = client.get("/v1/tickets", headers=headers)
    assert response.status_code == 401, response.text
    assert response.json()["code"] == "UNAUTHORIZED"


def test_legacy_routes_are_hidden_when_disabled(client):
    client.app.state.settings.legacy_routes_enabled = False
    response = client.get(
        "/v1/visits",
        headers={"Authorization": "Bearer dev-token-change-me"},
    )
    assert response.status_code == 404, response.text
    assert response.json()["code"] == "NOT_FOUND"
