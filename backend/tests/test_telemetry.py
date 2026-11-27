from __future__ import annotations

from types import SimpleNamespace

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.pool import StaticPool

from app.config import Settings
from app.main import create_app
from app.telemetry import build_resource, configure_telemetry
from tests.conftest import FakeCentreLLM, SERVICE_KEY


def test_telemetry_is_disabled_without_an_endpoint() -> None:
    app = SimpleNamespace(state=SimpleNamespace())

    provider = configure_telemetry(app, Settings(otel_exporter_otlp_endpoint=None))

    assert provider is None
    assert not hasattr(app.state, "tracer")


def test_resource_carries_service_and_environment() -> None:
    settings = Settings(
        otel_service_name="anita-backend-test",
        environment="test",
        version="0.1.0",
    )

    resource = build_resource(settings)

    assert resource.attributes["service.name"] == "anita-backend-test"
    assert resource.attributes["service.namespace"] == "anita"
    assert resource.attributes["deployment.environment"] == "test"
    assert resource.attributes["service.version"] == "0.1.0"


def test_provider_is_configured_when_the_endpoint_is_set() -> None:
    app = SimpleNamespace(state=SimpleNamespace())
    settings = Settings(
        otel_exporter_otlp_endpoint="http://127.0.0.1:4318",
        otel_service_name="anita-backend-test",
        otel_trace_sample_ratio=0.1,
    )

    provider = configure_telemetry(app, settings)

    assert provider is not None
    assert app.state.tracer is not None
    provider.shutdown()


def test_traced_request_keeps_the_trace_contract() -> None:
    settings = Settings(
        database_url="sqlite://",
        auto_create_tables=True,
        service_api_key=SERVICE_KEY,
        warmup_on_start=False,
        otel_exporter_otlp_endpoint="http://127.0.0.1:4318",
        otel_timeout_seconds=0.05,
    )
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    app = create_app(settings=settings, llm=FakeCentreLLM(), engine=engine)
    trace_id = "a" * 32

    with TestClient(app) as client:
        response = client.get(
            "/health",
            headers={"traceparent": f"00-{trace_id}-{'b' * 16}-01"},
        )

    engine.dispose()
    assert response.status_code == 200
    assert response.headers["X-Trace-ID"] == trace_id
