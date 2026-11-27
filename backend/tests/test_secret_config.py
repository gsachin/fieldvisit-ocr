from __future__ import annotations

from pydantic import ValidationError

from app.config import Settings
from app.security.secrets import DevelopmentSecretProvider, HmacKeyring


def test_development_settings_allow_pilot_fallback():
    settings = Settings(environment="development")
    assert settings.secrets_provider == "dev"
    assert settings.bff_identity_mode == "service_key"


def test_production_rejects_static_service_key():
    try:
        Settings(environment="production")
    except ValidationError as exc:
        assert "Static service key" in str(exc)
    else:
        raise AssertionError("Production static service key was accepted")


def test_production_requires_managed_provider_and_workload_identity():
    try:
        Settings(
            environment="production",
            service_api_key="non-static-service-key",
            jwt_secret="non-static-jwt-secret-at-least-32",
            hmac_active_secret="non-static-hmac-secret-at-least-32",
            bff_identity_mode="service_key",
        )
    except ValidationError as exc:
        assert "workload_identity" in str(exc)
    else:
        raise AssertionError("Production static identity mode was accepted")


def test_production_accepts_managed_contract_configuration():
    settings = Settings(
        environment="production",
        service_api_key="non-static-service-key",
        jwt_secret="non-static-jwt-secret-at-least-32",
        hmac_active_secret="non-static-hmac-secret-at-least-32",
        bff_identity_mode="workload_identity",
        secrets_provider="managed",
        secrets_configuration_uri="managed://anita/production",
        hmac_active_key_id="hmac-prod-v2",
    )
    assert settings.secrets_configuration_uri == "managed://anita/production"


def test_hmac_rotation_accepts_active_and_previous_keys_only():
    provider = DevelopmentSecretProvider({
        "hmac/hmac-v1": "old-secret",
        "hmac/hmac-v2": "new-secret",
    })
    keyring = HmacKeyring(provider, "hmac-v2", ("hmac-v1",))

    assert keyring.secret_for("hmac-v1") == "old-secret"
    assert keyring.secret_for("hmac-v2") == "new-secret"
    try:
        keyring.secret_for("hmac-v0")
    except RuntimeError:
        pass
    else:
        raise AssertionError("Key outside rotation window was accepted")
