from __future__ import annotations

from typing import Any, Literal

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url
from sqlalchemy.exc import ArgumentError


_PRODUCTION_ENVIRONMENTS = {"production", "prod"}


def is_production_environment(value: str) -> bool:
    """Canonical production check shared by every production guard.

    Whitespace/case variants (``" Production "``) still count as production:
    a stray space in an env var must never silently disable hardening.
    """

    return isinstance(value, str) and value.strip().lower() in _PRODUCTION_ENVIRONMENTS


def _is_static_secret(value: str, static: str) -> bool:
    """Case/whitespace-insensitive match against a known static default.

    A case-variant of a published default (``DEV-TOKEN-CHANGE-ME``) is still
    a guessable Pattern-obvious secret even though it is a distinct literal
    credential - blocklists must not be exact-match only (cleanup ex-#22).
    """

    return value.strip().casefold() == static.casefold()
_STATIC_SERVICE_KEY = "dev-service-key-change-me"
_STATIC_JWT_SECRET = "dev-jwt-secret-change-me-32-bytes-min"
_STATIC_API_TOKEN = "dev-token-change-me"
_STATIC_WORKLOAD_SECRET = "dev-workload-secret-change-me"


class Settings(BaseSettings):
    """Runtime configuration, read from environment variables or a .env file."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    app_name: str = "Anita Extraction API"
    version: str = "0.1.0"
    environment: str = "development"
    host: str = "127.0.0.1"
    port: int = 8010

    # Comma-separated pilot tokens. Replace with Firebase ID-token verification
    # before opening the API to a wider fleet.
    api_tokens: str = "dev-token-change-me"
    require_auth: bool = True

    # Any OpenAI-compatible endpoint works: Ollama (/v1), llama.cpp server,
    # vLLM, LM Studio, MLX, or a hosted provider.
    llm_base_url: str = "http://127.0.0.1:11434/v1"
    llm_model: str = "qwen2.5:1.5b-instruct"
    llm_api_key: str = "ollama"
    llm_timeout_s: float = 45.0
    llm_max_tokens: int = 512
    llm_temperature: float = 0.0
    structured_mode: Literal["json_schema", "json_object", "none"] = "json_schema"
    vllm_guided_json: bool = False
    warmup_on_start: bool = True

    max_input_chars: int = 8000
    max_concurrent: int = 2
    rate_limit_per_minute: int = 30

    prompt_version: str = "extract-v8"
    data_dir: str = "data"
    log_level: str = "INFO"

    # OTLP trace export. Empty endpoint keeps tracing disabled.
    otel_exporter_otlp_endpoint: str | None = None
    otel_service_name: str = "anita-backend"
    otel_trace_sample_ratio: float = 1.0
    otel_timeout_seconds: float = 5.0

    # --- Field service platform (steps 1-2) ---
    database_url: str = "sqlite:///./data/anita.db"
    # PostgreSQL pool sizing (defaults preserve the historical 5+10). Raise
    # these for load tests or higher-concurrency deployments. Keep the total
    # (pool + overflow) x workers below the server's max_connections; the
    # sync-endpoint threadpool is 40 per worker, so a small pool starves
    # checkouts under load (F-03 finding).
    db_pool_size: int = 5
    db_max_overflow: int = 10
    auto_create_tables: bool = True
    service_api_key: str = "dev-service-key-change-me"
    require_service_auth: bool = True
    auto_activate_registration: bool = True

    # Production secrets are obtained by a managed adapter; these names are
    # references, never secret values. The local fallback remains test/dev only.
    secrets_provider: Literal["dev", "managed"] = "dev"
    secrets_configuration_uri: str | None = None
    bff_identity_mode: Literal["service_key", "workload_identity"] = "service_key"
    service_key_auth_enabled: bool = True
    legacy_routes_enabled: bool = True
    workload_identity_secret: str | None = None
    # OIDC/JWKS workload verification (ADR-004 step): when set, BFF tokens
    # are verified against the provider JWKS (RS256/ES256) and no shared
    # secret is involved. Required in production; HS256 above is dev/pilot.
    workload_jwks_url: str | None = None
    workload_jwks_cache_seconds: int = 300
    workload_identity_issuer: str = "anita-bff"
    workload_identity_audience: str = "anita-api"
    workload_identity_subject: str = "dashboard-bff"
    hmac_active_key_id: str = "dev-hmac-v1"
    hmac_previous_key_ids: str = ""
    hmac_active_secret: str = "dev-hmac-secret-change-me-32-bytes-min"
    hmac_previous_secrets: str = ""

    # Optional first-run administrator. `python -m app.cli init-db` and run.ps1
    # create this account only when the phone is set and the user is missing.
    # Keep the password in .env or the service environment, never in the repo.
    seed_admin_phone: str | None = None
    seed_admin_name: str = "Administrator"
    seed_admin_password: str | None = None
    seed_admin_roles: str = "system_admin"

    # Dashboard sessions. The dashboard BFF verifies the same token with the
    # same secret; rotate both together.
    jwt_secret: str = "dev-jwt-secret-change-me-32-bytes-min"
    jwt_issuer: str = "anita-field-service"
    jwt_ttl_minutes: int = 480
    # User OIDC (ADR-003 Phase 0): "inhouse" keeps the password/JWT issuer
    # above; "oidc" verifies IdP-issued user tokens via JWKS and disables
    # password login. Local roles stay authoritative in this phase.
    user_auth_mode: Literal["inhouse", "oidc"] = "inhouse"
    user_oidc_issuer: str | None = None
    user_oidc_audience: str | None = None
    user_oidc_jwks_url: str | None = None
    user_oidc_jwks_cache_seconds: int = 300
    user_oidc_provider: str = "oidc"
    user_oidc_phone_claim: str = "phone_number"
    user_oidc_trust_phone_claim: bool = False
    # ADR-003 Phase 2 role mapping: JSON object {idp_role_or_group: [app_roles]}
    # applied to the configured claim; empty = local roles stay authoritative.
    user_oidc_roles_claim: str = "roles"
    user_oidc_role_mapping: str = ""
    # Break-glass emergency admin (ADR-003 guardrail): when true, accounts
    # flagged is_break_glass may still password-login in oidc mode. Off by
    # default; enabling is an explicit operational decision.
    break_glass_enabled: bool = False
    login_rate_limit_per_minute: int = 10

    # Owner/centre verification at completion. The code is stored only as an
    # HMAC and is returned once to the signed-in field user to show to the owner.
    # Attempts, TTL and rate limits follow Control Book §5 and ADR-013.
    verification_ttl_minutes: int = 15
    verification_max_attempts: int = 5
    verification_rate_limit_per_ticket: int = 5
    verification_rate_limit_window_minutes: int = 15
    verification_ip_limit_per_hour: int = 20
    verification_actor_limit_per_hour: int = 10
    # The pilot lets the assigned engineer issue the code. Production must
    # restrict issue/reissue to a manager or the service desk (Control Book §5).
    verification_issue_requires_manager: bool = False
    # R-03: customer delivery requires a verified primary contact. The pilot
    # leaves this false so existing centres keep working; production should
    # set CONTACT_VERIFICATION_REQUIRED=true (audited override still allowed).
    contact_verification_required: bool = False
    contact_verification_rate_limit_per_centre: int = 5
    contact_verification_rate_limit_window_minutes: int = 15
    # Pilot response returns the code once so the engineer can show it to the
    # owner. Production must deliver it out-of-band and never return it.
    verification_expose_code: bool = True
    # Customer-code delivery (D-04 Phase 0): "none" leaves customer-mode
    # outbox rows queued, "log" is the local/staging fake provider, "sms" is
    # the Phase 1 provider slot. Production requires a real channel.
    verification_delivery_channel: Literal["none", "log", "sms"] = "none"
    # D-04 Phase 1 generic SMS gateway (PD-11 vendor behind this contract).
    sms_provider_url: str | None = None
    sms_provider_api_key: str | None = None
    sms_sender_id: str = ""
    sms_provider_timeout_seconds: int = 10
    verification_delivery_key_id: str = "dev-delivery-v1"
    verification_delivery_previous_secrets: str = ""
    verification_delivery_secret: str = "dev-delivery-secret-change-me-32-bytes-min"

    # MOD-04 seller (Anita) tax identity for quotation GST place-of-supply.
    # Empty in dev/test; finance supplies the real values per environment.
    company_gstin: str | None = None
    company_state_code: str | None = None
    company_legal_name: str = ""
    company_address: str = ""
    # PO-total vs quotation-total tolerance for mismatch exceptions (paise).
    commercial_po_tolerance_minor: int = 0
    # Slice C event publication gate: outbox rows are always recorded, but
    # the dispatcher publishes only when this is true (enable only once the
    # D-03 freeze conditions are evidenced; families stay blocked until then).
    commercial_events_enabled: bool = False

    # MW-10 / DEC-08: approval reminder/escalation SLA in organisation
    # business hours (Mon–Fri 09:00–18:00 org timezone by default).
    org_timezone: str = "Asia/Kolkata"
    inventory_business_day_start: int = 9
    inventory_business_day_end: int = 18
    inventory_business_days: str = "mon,tue,wed,thu,fri"
    inventory_approval_reminder_hours: int = 4
    inventory_approval_escalation_hours: int = 24
    # MW-11 / DEC-07: audit log retention (documented; purge job out of scope).
    audit_retention_years: int = 7

    ocr_provider: str = "passthrough"
    ocr_max_bytes: int = 10_485_760
    ocr_languages: str = "en,hi,mr"

    geocoder_provider: str = "null"
    geocoder_user_agent: str = "anita-field-service"

    attachment_dir: str = "data/attachments"
    storage_backend: Literal["local", "s3"] = "local"
    s3_bucket: str | None = None
    s3_region: str = "ap-south-1"
    s3_prefix: str = "evidence"
    s3_kms_key_id: str | None = None
    s3_endpoint_url: str | None = None
    s3_force_path_style: bool = False
    s3_presign_expires_seconds: int = 300
    clamav_host: str | None = None
    clamav_port: int = 3310
    av_required: bool = True
    cdr_max_pixels: int = 40_000_000
    idempotency_ttl_hours: int = 72
    match_threshold: float = 0.55
    match_limit: int = 5
    mandatory_centre_fields: str = (
        "centre_name,phones,address.line1,address.pin,address.district"
    )

    @field_validator("environment", mode="before")
    @classmethod
    def _normalize_environment(cls, value: Any) -> Any:
        if isinstance(value, str):
            return value.strip().lower()
        return value

    @property
    def token_set(self) -> set[str]:
        return {token.strip() for token in self.api_tokens.split(",") if token.strip()}

    @property
    def mandatory_centre_field_set(self) -> set[str]:
        return {
            field.strip()
            for field in self.mandatory_centre_fields.split(",")
            if field.strip()
        }

    @model_validator(mode="after")
    def validate_production_secrets(self) -> "Settings":
        if not is_production_environment(self.environment):
            return self

        if _is_static_secret(self.service_api_key, _STATIC_SERVICE_KEY):
            raise ValueError("Static service key is forbidden in production.")
        if _is_static_secret(self.jwt_secret, _STATIC_JWT_SECRET):
            raise ValueError("Static JWT secret is forbidden in production.")
        if self.bff_identity_mode != "workload_identity":
            raise ValueError("Production dashboard identity must use workload_identity.")
        if self.secrets_provider != "managed":
            raise ValueError("Managed KMS/secret-provider configuration is required in production.")
        if not self.secrets_configuration_uri.strip():
            raise ValueError("Managed secret configuration URI is required in production.")
        if not self.hmac_active_key_id:
            raise ValueError("HMAC active key ID is required in production.")
        if _is_static_secret(
            self.hmac_active_secret, "dev-hmac-secret-change-me-32-bytes-min"
        ):
            raise ValueError("Static HMAC secret is forbidden in production.")
        if not self.require_auth:
            raise ValueError("REQUIRE_AUTH must be true in production.")
        if not self.require_service_auth:
            raise ValueError("REQUIRE_SERVICE_AUTH must be true in production.")
        if any(_is_static_secret(token, _STATIC_API_TOKEN) for token in self.token_set):
            raise ValueError("Static pilot token is forbidden in production.")
        if not self.token_set:
            raise ValueError("At least one pilot token is required in production.")
        # Cleanup (ex-#28): non-empty is not enough - short HS256/signing
        # secrets are offline-brute-forceable from a single captured token.
        for _label, _secret in (
            ("JWT", self.jwt_secret),
            ("service API key", self.service_api_key),
            ("HMAC", self.hmac_active_secret),
            ("Verification delivery", self.verification_delivery_secret),
        ):
            if len(_secret.strip()) < 32:
                raise ValueError(
                    f"{_label} secret must be at least 32 characters in production."
                )
        if not self.verification_issue_requires_manager:
            raise ValueError(
                "VERIFICATION_ISSUE_REQUIRES_MANAGER must be true in production."
            )
        if self.verification_expose_code:
            raise ValueError("VERIFICATION_EXPOSE_CODE must be false in production.")
        if not self.av_required:
            raise ValueError("AV_REQUIRED must be true in production.")
        if self.storage_backend != "s3":
            raise ValueError("Production evidence storage must use STORAGE_BACKEND=s3.")
        if not self.s3_bucket or not self.s3_bucket.strip():
            raise ValueError("S3_BUCKET is required in production.")
        # Parse the URL and check the resolved dialect instead of a string
        # prefix: valid spellings (postgres:// alias, upper-case scheme,
        # +driver suffixes) are accepted, everything else fails closed.
        # SQLAlchemy's dialect registry is case-sensitive and has no
        # "postgres" alias entry, so normalize the scheme ourselves first.
        try:
            url = make_url(self.database_url)
            base_driver = url.drivername.lower().split("+", 1)[0]
            if base_driver == "postgres":
                base_driver = "postgresql"
            if base_driver != "postgresql":
                raise ValueError("Production database_url must use PostgreSQL.")
            normalized_driver = url.drivername.lower().replace(
                url.drivername.lower().split("+", 1)[0], base_driver, 1
            )
            url._replace(drivername=normalized_driver).get_dialect()
        except ArgumentError:
            raise ValueError("Production database_url must use PostgreSQL.") from None
        if self.service_key_auth_enabled:
            raise ValueError("Service-key auth must be disabled in production.")
        if self.legacy_routes_enabled:
            raise ValueError("Legacy routes must be disabled in production.")
        # ADR-004 step: production workload identity is OIDC/JWKS. The HS256
        # shared-secret verifier remains for dev/pilot only.
        _jwks_url = (self.workload_jwks_url or "").strip()
        if _jwks_url:
            from urllib.parse import urlparse as _urlparse

            _parsed = _urlparse(_jwks_url)
            if _parsed.scheme != "https" and _parsed.hostname not in {"localhost", "127.0.0.1", "::1"}:
                raise ValueError("Workload JWKS URL must use HTTPS in production.")
            if self.workload_identity_secret is not None:
                if not self.workload_identity_secret.strip() or _is_static_secret(
                    self.workload_identity_secret, _STATIC_WORKLOAD_SECRET
                ):
                    raise ValueError(
                        "A managed workload-identity secret is required in production."
                    )
                if len(self.workload_identity_secret.strip()) < 32:
                    raise ValueError(
                        "Workload-identity secret must be at least 32 characters in production."
                    )
        else:
            raise ValueError(
                "Production workload identity requires WORKLOAD_JWKS_URL (OIDC/JWKS); "
                "the HS256 shared-secret verifier is dev/pilot only."
            )
        if (
            not self.workload_identity_issuer.strip()
            or not self.workload_identity_audience.strip()
            or not self.workload_identity_subject.strip()
        ):
            raise ValueError(
                "Workload identity issuer, audience and subject are required in production."
            )
        # Cleanup (ex-#34): evidence must be encrypted with a customer-managed
        # KMS key; without one the storage adapter requests no SSE at all and
        # encryption silently depends on bucket defaults.
        if not self.s3_kms_key_id or not self.s3_kms_key_id.strip():
            raise ValueError("S3_KMS_KEY_ID is required in production.")
        # D-04 (last, to preserve earlier guards' error precedence): customer
        # mode without a delivery channel issues codes nobody can receive.
        # Fail at startup instead of at the first completion.
        if not self.verification_delivery_key_id.strip():
            raise ValueError("Verification delivery key ID is required in production.")
        if _is_static_secret(
            self.verification_delivery_secret,
            "dev-delivery-secret-change-me-32-bytes-min",
        ):
            raise ValueError("Static verification delivery secret is forbidden in production.")
        if self.verification_delivery_channel == "none":
            raise ValueError(
                "VERIFICATION_DELIVERY_CHANNEL must be configured in production."
            )
        if self.verification_delivery_channel == "log":
            raise ValueError(
                "VERIFICATION_DELIVERY_CHANNEL=log is a local/staging fake and is forbidden in production."
            )
        if self.verification_delivery_channel == "sms":
            if not (self.sms_provider_url or "").strip():
                raise ValueError(
                    "SMS_PROVIDER_URL is required in production when VERIFICATION_DELIVERY_CHANNEL=sms."
                )
            if not (self.sms_provider_api_key or "").strip():
                raise ValueError(
                    "SMS_PROVIDER_API_KEY is required in production when VERIFICATION_DELIVERY_CHANNEL=sms."
                )
            from urllib.parse import urlparse as _sms_urlparse

            _parsed_sms = _sms_urlparse(self.sms_provider_url.strip())
            if _parsed_sms.scheme != "https" and _parsed_sms.hostname not in {
                "localhost",
                "127.0.0.1",
                "::1",
            }:
                raise ValueError("SMS_PROVIDER_URL must use HTTPS in production.")
        # ADR-003 Phase 2 cutover (last, preserves earlier guards' precedence):
        # production user auth must be OIDC; inhouse password login is
        # dev/pilot only. Break-glass remains the documented exception path.
        if self.user_auth_mode != "oidc":
            raise ValueError(
                "Production user authentication requires USER_AUTH_MODE=oidc "
                "(ADR-003 cutover); inhouse password login is dev/pilot only."
            )
        if self.user_oidc_role_mapping.strip():
            import json as _json

            from app.db.models.enums import RoleCode as _RoleCode

            try:
                _mapping = _json.loads(self.user_oidc_role_mapping)
            except ValueError:
                raise ValueError(
                    "USER_OIDC_ROLE_MAPPING must be a JSON object in production."
                ) from None
            if not isinstance(_mapping, dict):
                raise ValueError(
                    "USER_OIDC_ROLE_MAPPING must be a JSON object in production."
                )
            _known = {r.value for r in _RoleCode}
            for _mapped in _mapping.values():
                _values = [_mapped] if isinstance(_mapped, str) else _mapped
                if not isinstance(_values, list) or any(
                    not isinstance(v, str) or v not in _known for v in _values
                ):
                    raise ValueError(
                        "USER_OIDC_ROLE_MAPPING values must be lists of known app role codes."
                    )
        if self.user_auth_mode == "oidc":
            if (
                not (self.user_oidc_issuer or "").strip()
                or not (self.user_oidc_audience or "").strip()
                or not (self.user_oidc_jwks_url or "").strip()
            ):
                raise ValueError(
                    "USER_OIDC_ISSUER, USER_OIDC_AUDIENCE and USER_OIDC_JWKS_URL are "
                    "required in production when USER_AUTH_MODE=oidc."
                )
            from urllib.parse import urlparse as _user_urlparse

            _parsed_user = _user_urlparse(self.user_oidc_jwks_url.strip())
            if _parsed_user.scheme != "https" and _parsed_user.hostname not in {
                "localhost",
                "127.0.0.1",
                "::1",
            }:
                raise ValueError("User OIDC JWKS URL must use HTTPS in production.")
        return self

    @property
    def hmac_previous_key_id_set(self) -> tuple[str, ...]:
        return tuple(
            value.strip()
            for value in self.hmac_previous_key_ids.split(",")
            if value.strip()
        )
