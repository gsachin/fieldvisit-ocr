from __future__ import annotations

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Service-template configuration.

    Every service gets its own env prefix (TEMPLATE_) and its own secrets; no
    shared .env is loaded in the cluster.
    """

    model_config = SettingsConfigDict(env_prefix="TEMPLATE_", extra="ignore")

    service_name: str = "anita-service-template"
    version: str = "0.1.0"
    environment: str = "development"
    database_url: str = "sqlite:///./data/template.db"
    service_api_key: str = "dev-service-key-change-me"
    jwt_secret: str = "dev-jwt-secret-change-me-32-bytes-min"
    jwt_issuer: str = "anita-template"
    outbox_batch_size: int = 100
    otel_exporter_otlp_endpoint: str | None = None
