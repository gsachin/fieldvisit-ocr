from __future__ import annotations

from typing import Any

from opentelemetry import trace
from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter
from opentelemetry.sdk.resources import Resource
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import BatchSpanProcessor
from opentelemetry.sdk.trace.sampling import ParentBased, TraceIdRatioBased


def build_resource(settings: Any) -> Resource:
    return Resource.create(
        {
            "service.name": settings.otel_service_name,
            "service.namespace": "anita",
            "service.version": settings.version,
            "deployment.environment": settings.environment,
        }
    )


def configure_telemetry(app: Any, settings: Any) -> TracerProvider | None:
    """Configure OTLP trace export when an endpoint is supplied.

    Metrics stay on the Prometheus `/metrics` endpoint; this exporter carries
    traces only. Without an endpoint the application is a no-op.
    """

    endpoint = settings.otel_exporter_otlp_endpoint
    if not endpoint:
        return None

    ratio = max(0.0, min(1.0, float(settings.otel_trace_sample_ratio)))
    provider = TracerProvider(
        resource=build_resource(settings),
        sampler=ParentBased(TraceIdRatioBased(ratio)),
    )
    provider.add_span_processor(
        BatchSpanProcessor(
            OTLPSpanExporter(
                endpoint=endpoint,
                timeout=settings.otel_timeout_seconds,
            )
        )
    )
    trace.set_tracer_provider(provider)
    app.state.tracer_provider = provider
    app.state.tracer = trace.get_tracer(settings.otel_service_name)
    return provider


def shutdown_telemetry(provider: TracerProvider | None) -> None:
    if provider is not None:
        provider.shutdown()
