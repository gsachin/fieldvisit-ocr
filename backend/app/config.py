from __future__ import annotations

from typing import Literal

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


_PRODUCTION_ENVIRONMENTS = {"production", "prod"}
_STATIC_SERVICE_KEY = "dev-service-key-change-me"
_STATIC_JWT_SECRET = "dev-jwt-secret-change-me-32-bytes-min"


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
    auto_create_tables: bool = True
    service_api_key: str = "dev-service-key-change-me"
    require_service_auth: bool = True
    auto_activate_registration: bool = True

    # Production secrets are obtained by a managed adapter; these names are
    # references, never secret values. The local fallback remains test/dev only.
    secrets_provider: Literal["dev", "managed"] = "dev"
    secrets_configuration_uri: str | None = None
    bff_identity_mode: Literal["service_key", "workload_identity"] = "service_key"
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

    ocr_provider: str = "passthrough"
    ocr_max_bytes: int = 10_485_760
    ocr_languages: str = "en,hi,mr"

    geocoder_provider: str = "null"
    geocoder_user_agent: str = "anita-field-service"

    attachment_dir: str = "data/attachments"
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
        if self.environment.lower() not in _PRODUCTION_ENVIRONMENTS:
            return self

        if self.service_api_key == _STATIC_SERVICE_KEY:
            raise ValueError("Static service key is forbidden in production.")
        if self.jwt_secret == _STATIC_JWT_SECRET:
            raise ValueError("Static JWT secret is forbidden in production.")
        if self.bff_identity_mode != "workload_identity":
            raise ValueError("Production dashboard identity must use workload_identity.")
        if self.secrets_provider != "managed":
            raise ValueError("Managed KMS/secret-provider configuration is required in production.")
        if not self.secrets_configuration_uri:
            raise ValueError("Managed secret configuration URI is required in production.")
        if not self.hmac_active_key_id:
            raise ValueError("HMAC active key ID is required in production.")
        if self.hmac_active_secret == "dev-hmac-secret-change-me-32-bytes-min":
            raise ValueError("Static HMAC secret is forbidden in production.")
        return self

    @property
    def hmac_previous_key_id_set(self) -> tuple[str, ...]:
        return tuple(
            value.strip()
            for value in self.hmac_previous_key_ids.split(",")
            if value.strip()
        )
