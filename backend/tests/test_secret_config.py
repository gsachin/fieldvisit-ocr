from __future__ import annotations

import json

from pydantic import ValidationError

from app.config import Settings
from app.security.secrets import (
    DevelopmentSecretProvider,
    HmacKeyring,
    ManagedSecretProvider,
)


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
            service_api_key="non-static-service-key-at-least-32",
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
        service_api_key="non-static-service-key-at-least-32",
        jwt_secret="non-static-jwt-secret-at-least-32",
        hmac_active_secret="non-static-hmac-secret-at-least-32",
        bff_identity_mode="workload_identity",
        secrets_provider="managed",
        secrets_configuration_uri="managed://anita/production",
        hmac_active_key_id="hmac-prod-v2",
        api_tokens="non-static-pilot-token",
        verification_issue_requires_manager=True,
        verification_expose_code=False,
        verification_delivery_channel="sms",
        sms_provider_url="https://sms-gateway.example.com/send",
        sms_provider_api_key="test-sms-gateway-key-32chars-xx",
        verification_delivery_secret="non-static-delivery-secret-32chars",
        storage_backend="s3",
        s3_bucket="anita-prod-evidence", s3_kms_key_id="12345678-1234-1234-1234-123456789012",
        database_url="postgresql+psycopg://anita:secret@db.example/anita",
        service_key_auth_enabled=False,
        legacy_routes_enabled=False,
        workload_identity_secret="managed-workload-secret-at-least-32",
        workload_jwks_url="https://idp.example.com/.well-known/jwks.json",
        user_auth_mode="oidc",
        user_oidc_issuer="https://idp.example.com",
        user_oidc_audience="anita-api",
        user_oidc_jwks_url="https://idp.example.com/.well-known/jwks.json",
    )
    assert settings.secrets_configuration_uri == "managed://anita/production"


def test_production_rejects_static_pilot_token():
    try:
        Settings(
            environment="production",
            service_api_key="non-static-service-key-at-least-32",
            jwt_secret="non-static-jwt-secret-at-least-32",
            hmac_active_secret="non-static-hmac-secret-at-least-32",
            bff_identity_mode="workload_identity",
            secrets_provider="managed",
            secrets_configuration_uri="managed://anita/production",
            hmac_active_key_id="hmac-prod-v2",
            verification_issue_requires_manager=True,
        )
    except ValidationError as exc:
        assert "Static pilot token" in str(exc)
    else:
        raise AssertionError("Production static pilot token was accepted")


def test_production_rejects_static_token_inside_a_token_list():
    try:
        Settings(
            environment="production",
            service_api_key="non-static-service-key-at-least-32",
            jwt_secret="non-static-jwt-secret-at-least-32",
            hmac_active_secret="non-static-hmac-secret-at-least-32",
            bff_identity_mode="workload_identity",
            secrets_provider="managed",
            secrets_configuration_uri="managed://anita/production",
            hmac_active_key_id="hmac-prod-v2",
            api_tokens="real-pilot-token,dev-token-change-me",
            verification_issue_requires_manager=True,
            verification_expose_code=False,
        verification_delivery_channel="sms",
        sms_provider_url="https://sms-gateway.example.com/send",
        sms_provider_api_key="test-sms-gateway-key-32chars-xx",
        verification_delivery_secret="non-static-delivery-secret-32chars",
        )
    except ValidationError as exc:
        assert "Static pilot token" in str(exc)
    else:
        raise AssertionError("Production token list containing the static token was accepted")


def test_production_rejects_disabled_service_auth():
    try:
        Settings(
            environment="production",
            service_api_key="non-static-service-key-at-least-32",
            jwt_secret="non-static-jwt-secret-at-least-32",
            hmac_active_secret="non-static-hmac-secret-at-least-32",
            bff_identity_mode="workload_identity",
            secrets_provider="managed",
            secrets_configuration_uri="managed://anita/production",
            hmac_active_key_id="hmac-prod-v2",
            api_tokens="non-static-pilot-token",
            verification_issue_requires_manager=True,
            require_service_auth=False,
        )
    except ValidationError as exc:
        assert "REQUIRE_SERVICE_AUTH" in str(exc)
    else:
        raise AssertionError("Production service-auth bypass was accepted")


def test_production_rejects_sqlite_database():
    try:
        Settings(
            environment="production",
            service_api_key="non-static-service-key-at-least-32",
            jwt_secret="non-static-jwt-secret-at-least-32",
            hmac_active_secret="non-static-hmac-secret-at-least-32",
            bff_identity_mode="workload_identity",
            secrets_provider="managed",
            secrets_configuration_uri="managed://anita/production",
            hmac_active_key_id="hmac-prod-v2",
            api_tokens="non-static-pilot-token",
            verification_issue_requires_manager=True,
            verification_expose_code=False,
        verification_delivery_channel="sms",
        sms_provider_url="https://sms-gateway.example.com/send",
        sms_provider_api_key="test-sms-gateway-key-32chars-xx",
        verification_delivery_secret="non-static-delivery-secret-32chars",
            storage_backend="s3",
            s3_bucket="anita-prod-evidence", s3_kms_key_id="12345678-1234-1234-1234-123456789012",
        )
    except ValidationError as exc:
        assert "PostgreSQL" in str(exc)
    else:
        raise AssertionError("Production SQLite database was accepted")


def test_production_rejects_local_evidence_storage():
    try:
        Settings(
            environment="production",
            service_api_key="non-static-service-key-at-least-32",
            jwt_secret="non-static-jwt-secret-at-least-32",
            hmac_active_secret="non-static-hmac-secret-at-least-32",
            bff_identity_mode="workload_identity",
            secrets_provider="managed",
            secrets_configuration_uri="managed://anita/production",
            hmac_active_key_id="hmac-prod-v2",
            api_tokens="non-static-pilot-token",
            verification_issue_requires_manager=True,
            verification_expose_code=False,
        verification_delivery_channel="sms",
        sms_provider_url="https://sms-gateway.example.com/send",
        sms_provider_api_key="test-sms-gateway-key-32chars-xx",
        verification_delivery_secret="non-static-delivery-secret-32chars",
        )
    except ValidationError as exc:
        assert "STORAGE_BACKEND=s3" in str(exc)
    else:
        raise AssertionError("Production local evidence storage was accepted")


def test_production_rejects_disabled_malware_scanning():
    try:
        Settings(
            environment="production",
            service_api_key="non-static-service-key-at-least-32",
            jwt_secret="non-static-jwt-secret-at-least-32",
            hmac_active_secret="non-static-hmac-secret-at-least-32",
            bff_identity_mode="workload_identity",
            secrets_provider="managed",
            secrets_configuration_uri="managed://anita/production",
            hmac_active_key_id="hmac-prod-v2",
            api_tokens="non-static-pilot-token",
            verification_issue_requires_manager=True,
            verification_expose_code=False,
        verification_delivery_channel="sms",
        sms_provider_url="https://sms-gateway.example.com/send",
        sms_provider_api_key="test-sms-gateway-key-32chars-xx",
        verification_delivery_secret="non-static-delivery-secret-32chars",
            av_required=False,
        )
    except ValidationError as exc:
        assert "AV_REQUIRED" in str(exc)
    else:
        raise AssertionError("Production malware-scanning disable was accepted")


def test_production_rejects_exposed_verification_code():
    try:
        Settings(
            environment="production",
            service_api_key="non-static-service-key-at-least-32",
            jwt_secret="non-static-jwt-secret-at-least-32",
            hmac_active_secret="non-static-hmac-secret-at-least-32",
            bff_identity_mode="workload_identity",
            secrets_provider="managed",
            secrets_configuration_uri="managed://anita/production",
            hmac_active_key_id="hmac-prod-v2",
            api_tokens="non-static-pilot-token",
            verification_issue_requires_manager=True,
        )
    except ValidationError as exc:
        assert "VERIFICATION_EXPOSE_CODE" in str(exc)
    else:
        raise AssertionError("Production exposed verification code was accepted")


def test_production_rejects_field_user_code_issue():
    try:
        Settings(
            environment="production",
            service_api_key="non-static-service-key-at-least-32",
            jwt_secret="non-static-jwt-secret-at-least-32",
            hmac_active_secret="non-static-hmac-secret-at-least-32",
            bff_identity_mode="workload_identity",
            secrets_provider="managed",
            secrets_configuration_uri="managed://anita/production",
            hmac_active_key_id="hmac-prod-v2",
            api_tokens="non-static-pilot-token",
        )
    except ValidationError as exc:
        assert "VERIFICATION_ISSUE_REQUIRES_MANAGER" in str(exc)
    else:
        raise AssertionError("Production field-user code issue was accepted")


def test_managed_provider_reads_a_json_secret_bundle():
    class FakeClient:
        def get_secret_value(self, *, SecretId: str):
            assert SecretId == "arn:aws:secretsmanager:ap-south-1:123:secret:anita"
            return {
                "SecretString": json.dumps(
                    {"hmac/hmac-prod-v2": "managed-secret", "other": "value"}
                )
            }

    provider = ManagedSecretProvider(
        "arn:aws:secretsmanager:ap-south-1:123:secret:anita",
        client=FakeClient(),
    )
    assert provider.get_secret("hmac/hmac-prod-v2") == "managed-secret"


def test_environment_is_normalized_and_whitespace_variants_are_production():
    # Cleanup (ex-#26): a stray space/case variant must not bypass the
    # production validator - the value is canonicalised at ingestion.
    valid_prod = dict(
        service_api_key="non-static-service-key-at-least-32",
        jwt_secret="non-static-jwt-secret-at-least-32",
        hmac_active_secret="non-static-hmac-secret-at-least-32",
        bff_identity_mode="workload_identity",
        secrets_provider="managed",
        secrets_configuration_uri="managed://anita/production",
        hmac_active_key_id="hmac-prod-v2",
        api_tokens="non-static-pilot-token",
        verification_issue_requires_manager=True,
        verification_expose_code=False,
        verification_delivery_channel="sms",
        sms_provider_url="https://sms-gateway.example.com/send",
        sms_provider_api_key="test-sms-gateway-key-32chars-xx",
        verification_delivery_secret="non-static-delivery-secret-32chars",
        storage_backend="s3",
        s3_bucket="anita-prod-evidence", s3_kms_key_id="12345678-1234-1234-1234-123456789012",
        database_url="postgresql+psycopg://anita:secret@db.example/anita",
        service_key_auth_enabled=False,
        legacy_routes_enabled=False,
        workload_identity_secret="managed-workload-secret-at-least-32",
        workload_jwks_url="https://idp.example.com/.well-known/jwks.json",
        user_auth_mode="oidc",
        user_oidc_issuer="https://idp.example.com",
        user_oidc_audience="anita-api",
        user_oidc_jwks_url="https://idp.example.com/.well-known/jwks.json",
    )
    assert Settings(environment="  Production ", **valid_prod).environment == "production"
    assert Settings(environment="PROD", **valid_prod).environment == "prod"
    assert Settings(environment=" development ").environment == "development"

    try:
        Settings(environment="production ")
    except ValidationError as exc:
        assert "Static service key" in str(exc)
    else:
        raise AssertionError("Whitespace production environment bypassed guards")


def _prod_kwargs(**overrides):
    kwargs = dict(
        service_api_key="non-static-service-key-at-least-32",
        jwt_secret="non-static-jwt-secret-at-least-32",
        hmac_active_secret="non-static-hmac-secret-at-least-32",
        bff_identity_mode="workload_identity",
        secrets_provider="managed",
        secrets_configuration_uri="managed://anita/production",
        hmac_active_key_id="hmac-prod-v2",
        api_tokens="non-static-pilot-token",
        verification_issue_requires_manager=True,
        verification_expose_code=False,
        verification_delivery_channel="sms",
        sms_provider_url="https://sms-gateway.example.com/send",
        sms_provider_api_key="test-sms-gateway-key-32chars-xx",
        verification_delivery_secret="non-static-delivery-secret-32chars",
        storage_backend="s3",
        s3_bucket="anita-prod-evidence", s3_kms_key_id="12345678-1234-1234-1234-123456789012",
        database_url="postgresql+psycopg://anita:secret@db.example/anita",
        service_key_auth_enabled=False,
        legacy_routes_enabled=False,
        workload_identity_secret="managed-workload-secret-at-least-32",
        workload_jwks_url="https://idp.example.com/.well-known/jwks.json",
        user_auth_mode="oidc",
        user_oidc_issuer="https://idp.example.com",
        user_oidc_audience="anita-api",
        user_oidc_jwks_url="https://idp.example.com/.well-known/jwks.json",
    )
    kwargs.update(overrides)
    return kwargs


def test_production_rejects_short_secrets():
    # Cleanup (ex-#28): a 3-char HS256 secret is offline-brute-forceable from
    # one captured token; production secrets need a length floor.
    for field, label in (
        ("jwt_secret", "JWT"),
        ("service_api_key", "service API key"),
        ("hmac_active_secret", "HMAC"),
        ("verification_delivery_secret", "Verification delivery"),
        ("workload_identity_secret", "Workload-identity"),
    ):
        try:
            Settings(environment="production", **_prod_kwargs(**{field: "abc"}))
        except ValidationError as exc:
            assert "at least 32 characters" in str(exc), (field, str(exc))
            assert label in str(exc), (field, str(exc))
        else:
            raise AssertionError(f"short {field} was accepted in production")

    # Exactly 32 characters is accepted.
    Settings(
        environment="production",
        **_prod_kwargs(jwt_secret="j" * 32, workload_identity_secret="w" * 32),
    )


def test_production_requires_jwks_for_workload_identity():
    # OIDC migration (ex-#36): production no longer accepts the HS256 shared
    # secret alone; a JWKS URL is required (secret becomes optional).
    try:
        Settings(environment="production", **_prod_kwargs(workload_jwks_url=None))
    except ValidationError as exc:
        assert "WORKLOAD_JWKS_URL" in str(exc)
    else:
        raise AssertionError("production accepted HS256-only workload identity")

    # With a JWKS URL configured the shared secret may be omitted entirely.
    Settings(
        environment="production",
        **_prod_kwargs(workload_identity_secret=None),
    )

    # ADR-003 Phase 2 cutover: inhouse password auth is dev/pilot only.
    try:
        Settings(environment="production", **_prod_kwargs(user_auth_mode="inhouse"))
    except ValidationError as exc:
        assert "USER_AUTH_MODE=oidc" in str(exc)
    else:
        raise AssertionError("production accepted inhouse user auth")

    # Plain-HTTP JWKS endpoints are rejected outside localhost.
    try:
        Settings(
            environment="production",
            **_prod_kwargs(workload_jwks_url="http://idp.example.com/jwks.json"),
        )
    except ValidationError as exc:
        assert "HTTPS" in str(exc)
    else:
        raise AssertionError("production accepted http JWKS URL")


def test_production_requires_sms_gateway_when_channel_sms():
    # D-04 Phase 1: sms channel in production must name a gateway + key.
    for overrides, needle in (
        ({"sms_provider_url": None}, "SMS_PROVIDER_URL is required"),
        ({"sms_provider_api_key": ""}, "SMS_PROVIDER_API_KEY is required"),
        (
            {"sms_provider_url": "http://sms.example.com/send"},
            "SMS_PROVIDER_URL must use HTTPS",
        ),
    ):
        try:
            Settings(environment="production", **_prod_kwargs(**overrides))
        except ValidationError as exc:
            assert needle in str(exc), (overrides, str(exc))
        else:
            raise AssertionError(f"production accepted sms overrides {overrides}")


def test_production_rejects_whitespace_only_uri_and_bucket():
    for overrides in (
        {"secrets_configuration_uri": "   "},
        {"s3_bucket": "   "},
        {"workload_identity_secret": "   "},
    ):
        try:
            Settings(environment="production", **_prod_kwargs(**overrides))
        except ValidationError:
            continue
        raise AssertionError(f"whitespace-only value accepted: {overrides}")


def test_production_rejects_missing_kms_key():
    # Cleanup (ex-#34): without a KMS key the S3 adapter requests no SSE.
    for missing in (None, "", "   "):
        try:
            Settings(
                environment="production",
                **_prod_kwargs(s3_kms_key_id=missing),
            )
        except ValidationError as exc:
            assert "S3_KMS_KEY_ID is required" in str(exc)
        else:
            raise AssertionError(f"kms key {missing!r} accepted in production")


def test_managed_secret_region_and_startup_probe(monkeypatch):
    # Cleanup (ex-#27): the Secrets Manager client must be region-pinned from
    # settings, and the startup probe must fail when configured keys are
    # absent from the bundle.
    import sys
    import types

    from app.security.secrets import probe_managed_secrets

    captured = {}

    class _FakeSM:
        def get_secret_value(self, SecretId):
            return {"SecretString": '{"hmac/k1": "v1"}'}

    fake_boto3 = types.ModuleType("boto3")

    def _client(service, region_name=None):
        captured["service"] = service
        captured["region_name"] = region_name
        return _FakeSM()

    fake_boto3.client = _client
    monkeypatch.setitem(sys.modules, "boto3", fake_boto3)

    stub = types.SimpleNamespace(
        secrets_provider="managed",
        secrets_configuration_uri="arn:aws:secretsmanager:eu-west-1:1:secret:x",
        s3_region="eu-west-1",
        hmac_active_key_id="k1",
        hmac_previous_secrets="",
        hmac_previous_key_id_set=("k0",),
    )
    try:
        probe_managed_secrets(stub)
    except RuntimeError:
        pass
    else:
        raise AssertionError("probe accepted bundle missing previous key k0")
    assert captured == {"service": "secretsmanager", "region_name": "eu-west-1"}

    stub.hmac_previous_key_id_set = ()
    probe_managed_secrets(stub)  # active key present: probe passes


def test_production_rejects_case_variant_static_secrets():
    # Cleanup (ex-#22/#28): blocklists are case-insensitive - an upper-case
    # spelling of a published default is still a guessable secret.
    try:
        Settings(
            environment="production",
            **_prod_kwargs(jwt_secret="DEV-JWT-SECRET-CHANGE-ME-32-BYTES-MIN"),
        )
    except ValidationError as exc:
        assert "Static JWT secret" in str(exc)
    else:
        raise AssertionError("upper-case static JWT secret accepted")

    try:
        Settings(
            environment="production",
            **_prod_kwargs(api_tokens="DEV-TOKEN-CHANGE-ME"),
        )
    except ValidationError as exc:
        assert "Static pilot token" in str(exc)
    else:
        raise AssertionError("upper-case static pilot token accepted")


def test_production_database_url_dialect_parsing():
    # Cleanup (ex-#35): dialect-based check accepts valid spellings and
    # rejects everything else, instead of a raw string-prefix match.
    Settings(
        environment="production",
        **_prod_kwargs(database_url="postgres://u:p@db.example/anita"),
    )
    Settings(
        environment="production",
        **_prod_kwargs(database_url="PostgreSQL://u:p@db.example/anita"),
    )
    for bad in ("postgresql+sqlite:///./x.db", "mysql://u:p@db.example/anita", "not-a-url"):
        try:
            Settings(environment="production", **_prod_kwargs(database_url=bad))
        except ValidationError as exc:
            assert "must use PostgreSQL" in str(exc), bad
        else:
            raise AssertionError(f"non-postgresql DATABASE_URL accepted: {bad}")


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
