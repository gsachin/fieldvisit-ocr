from __future__ import annotations

from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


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

    # --- Field service platform (steps 1-2) ---
    database_url: str = "sqlite:///./data/anita.db"
    auto_create_tables: bool = True
    service_api_key: str = "dev-service-key-change-me"
    require_service_auth: bool = True
    auto_activate_registration: bool = True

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
    verification_ttl_minutes: int = 15
    verification_max_attempts: int = 3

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
