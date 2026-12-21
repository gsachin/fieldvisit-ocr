"""ADR-003 Phase 0: OIDC user-token verification + identity linking."""
from __future__ import annotations

import base64
import uuid
from datetime import datetime, timedelta, timezone

import jwt
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from sqlalchemy import select

from app.db.models import User
from app.security.user_oidc import UserOidcVerifier
from tests.conftest import FIELD_PHONE

ISSUER = "https://idp.example.com"
AUDIENCE = "anita-api"
JWKS_URL = "https://idp.example.com/.well-known/jwks.json"


def _rsa_jwk(kid: str):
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


def _oidc_mode(client, jwk: dict, *, trust_phone: bool = False):
    settings = client.app.state.settings
    settings.user_auth_mode = "oidc"
    settings.user_oidc_issuer = ISSUER
    settings.user_oidc_audience = AUDIENCE
    settings.user_oidc_jwks_url = JWKS_URL
    settings.user_oidc_trust_phone_claim = trust_phone
    client.app.state.user_oidc = UserOidcVerifier(
        JWKS_URL, ISSUER, AUDIENCE, fetcher=lambda url: {"keys": [jwk]}
    )


def _token(pem: bytes, kid: str = "kid-1", *, expires_minutes: int = 10, **extra) -> str:
    now = datetime.now(timezone.utc)
    claims = {
        "sub": "idp-subject-1",
        "iss": ISSUER,
        "aud": AUDIENCE,
        "iat": now,
        "exp": now + timedelta(minutes=expires_minutes),
    }
    claims.update(extra)
    return jwt.encode(claims, pem, algorithm="RS256", headers={"kid": kid})


def _me(client, token: str):
    return client.get("/v1/auth/me", headers={"Authorization": f"Bearer {token}"})


def _field_user(client) -> User:
    factory = client.app.state.session_factory
    with factory() as db:
        return db.scalar(select(User).where(User.phone == FIELD_PHONE))


def test_oidc_verified_phone_claim_links_subject(client, headers, approved_centre):
    jwk, pem = _rsa_jwk("kid-1")
    _oidc_mode(client, jwk)
    token = _token(
        pem, phone_number=FIELD_PHONE, phone_number_verified=True
    )
    response = _me(client, token)
    assert response.status_code == 200, response.text
    assert response.json()["phone"] == FIELD_PHONE

    user = _field_user(client)
    assert user.external_provider == "oidc"
    assert user.external_subject == "idp-subject-1"

    # Subject-only token (no phone claim) now resolves via the link.
    again = _me(client, _token(pem))
    assert again.status_code == 200, again.text


def test_oidc_unverified_phone_denied_until_trusted(client, headers, approved_centre):
    jwk, pem = _rsa_jwk("kid-1")
    _oidc_mode(client, jwk)
    token = _token(pem, sub="idp-subject-2", phone_number=FIELD_PHONE)

    denied = _me(client, token)
    assert denied.status_code == 401, denied.text
    assert _field_user(client).external_subject is None

    client.app.state.settings.user_oidc_trust_phone_claim = True
    allowed = _me(client, token)
    assert allowed.status_code == 200, allowed.text
    assert _field_user(client).external_subject == "idp-subject-2"


def test_oidc_unknown_subject_and_forgeries_denied(client, headers, approved_centre):
    jwk, pem = _rsa_jwk("kid-1")
    _oidc_mode(client, jwk)

    unknown = _me(client, _token(pem, sub="nobody"))
    assert unknown.status_code == 401, unknown.text

    expired = _me(client, _token(pem, phone_number=FIELD_PHONE, phone_number_verified=True, expires_minutes=-5))
    assert expired.status_code == 401, expired.text

    # In-house HS256 token (the pre-OIDC credential) is rejected in oidc mode.
    now = datetime.now(timezone.utc)
    hs256 = jwt.encode(
        {
            "sub": str(_field_user(client).id),
            "iss": "anita-field-service",
            "iat": now,
            "exp": now + timedelta(minutes=5),
        },
        "dev-jwt-secret-change-me-32-bytes-min",
        algorithm="HS256",
    )
    assert _me(client, hs256).status_code == 401

    # Nothing got linked by any of the rejected attempts.
    assert _field_user(client).external_subject is None


def test_oidc_subject_phone_conflict_denied(client, headers, approved_centre):
    from tests.conftest import ADMIN_PHONE

    jwk, pem = _rsa_jwk("kid-1")
    _oidc_mode(client, jwk)
    linked = _me(client, _token(pem, phone_number=FIELD_PHONE, phone_number_verified=True))
    assert linked.status_code == 200, linked.text

    conflict = _me(
        client,
        _token(pem, phone_number=ADMIN_PHONE, phone_number_verified=True),
    )
    assert conflict.status_code == 401, conflict.text


def test_password_login_disabled_in_oidc_mode(client, headers, approved_centre):
    jwk, pem = _rsa_jwk("kid-1")
    _oidc_mode(client, jwk)
    response = client.post(
        "/v1/auth/login",
        json={"phone": FIELD_PHONE, "password": "correct-horse-battery"},
    )
    assert response.status_code == 409, response.text
    assert response.json()["code"] == "USER_OIDC_REQUIRED"


def test_present_both_workload_plus_oidc_token_derives_actor(
    client, headers, approved_centre, grant_role
):
    """Phase 1 present-both: workload Authorization + X-User-Token."""
    from app.security.workload import WorkloadIdentityVerifier

    grant_role(FIELD_PHONE, "inventory_user")

    jwk, pem = _rsa_jwk("kid-1")
    _oidc_mode(client, jwk)
    secret = "managed-workload-secret-at-least-32"
    client.app.state.workload_identity = WorkloadIdentityVerifier(
        secret, "anita-bff", "anita-api"
    )
    now = datetime.now(timezone.utc)
    workload = jwt.encode(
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
    user_token = _token(pem, phone_number=FIELD_PHONE, phone_number_verified=True)

    created = client.post(
        "/v1/materials",
        json={"code": "OIDC-BFF-01", "name": "BFF material", "unit": "pcs"},
        headers={
            "Authorization": f"Bearer {workload}",
            "X-User-Token": user_token,
            "X-Actor-Id": FIELD_PHONE,
            "Idempotency-Key": "oidc-present-both",
        },
    )
    assert created.status_code == 201, created.text
    assert created.json()["code"] == "OIDC-BFF-01"

    # Invalid presented user token fails closed (no header-trust fallback).
    refused = client.post(
        "/v1/materials",
        json={"code": "OIDC-BFF-02", "name": "Bad token material", "unit": "pcs"},
        headers={
            "Authorization": f"Bearer {workload}",
            "X-User-Token": "not-a-real-token",
            "X-Actor-Id": FIELD_PHONE,
            "Idempotency-Key": "oidc-present-bad",
        },
    )
    assert refused.status_code == 401, refused.text

    # Actor header disagreeing with the verified user token is refused.
    from tests.conftest import ADMIN_PHONE

    mismatch = client.post(
        "/v1/materials",
        json={"code": "OIDC-BFF-03", "name": "Mismatch material", "unit": "pcs"},
        headers={
            "Authorization": f"Bearer {workload}",
            "X-User-Token": user_token,
            "X-Actor-Id": ADMIN_PHONE,
            "Idempotency-Key": "oidc-present-mismatch",
        },
    )
    assert mismatch.status_code == 403, mismatch.text


def test_oidc_role_mapping_syncs_universe_only(client, headers, approved_centre):
    jwk, pem = _rsa_jwk("kid-1")
    _oidc_mode(client, jwk)
    settings = client.app.state.settings
    settings.user_oidc_role_mapping = (
        '{"anita-managers": ["reporting_manager"], "anita-admins": ["system_admin"]}'
    )

    # First login links by verified phone and applies the manager role.
    first = _me(
        client,
        _token(
            pem,
            phone_number=FIELD_PHONE,
            phone_number_verified=True,
            roles=["anita-managers"],
        ),
    )
    assert first.status_code == 200, first.text
    factory = client.app.state.session_factory
    with factory() as db:
        from app.services import identity as identity_service

        user = _field_user(client)
        roles = set(identity_service.role_codes(db, user.id))
    assert "reporting_manager" in roles
    assert "field_visitor" in roles  # outside the mapping universe: untouched

    # IdP no longer asserts the manager group: universe role removed,
    # locally-granted field_visitor still untouched.
    second = _me(client, _token(pem, roles=[]))
    assert second.status_code == 200, second.text
    with factory() as db:
        from app.services import identity as identity_service

        roles = set(identity_service.role_codes(db, user.id))
    assert "reporting_manager" not in roles
    assert "field_visitor" in roles


def test_break_glass_login_and_token_fallback(client, headers, mobile_user):
    jwk, pem = _rsa_jwk("kid-1")
    _oidc_mode(client, jwk)
    factory = client.app.state.session_factory
    with factory() as db:
        from app.db.models import User

        user = db.scalar(select(User).where(User.phone == "+919700000001"))
        user.is_break_glass = True
        db.commit()

    blocked = client.post(
        "/v1/auth/login",
        json={"phone": "+919700000001", "password": "correct-horse-battery"},
    )
    assert blocked.status_code == 409, blocked.text

    client.app.state.settings.break_glass_enabled = True
    login = client.post(
        "/v1/auth/login",
        json={"phone": "+919700000001", "password": "correct-horse-battery"},
    )
    assert login.status_code == 200, login.text
    token = login.json()["access_token"]
    me = _me(client, token)
    assert me.status_code == 200, me.text

    client.app.state.settings.break_glass_enabled = False
    assert _me(client, token).status_code == 401


def test_inhouse_mode_is_default_and_unchanged(client, headers, mobile_headers, mobile_user):
    # No oidc configuration: the existing mobile token flow still works.
    assert client.app.state.settings.user_auth_mode == "inhouse"
    me = client.get("/v1/auth/me", headers=mobile_headers)
    assert me.status_code == 200, me.text
    assert me.json()["phone"].endswith("0001")
