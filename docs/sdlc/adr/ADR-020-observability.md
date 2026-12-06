# ADR-020 — Observability and SLO Telemetry

- **Status:** Proposed — ARB decision required
- **Date:** 2026-12-05
- **Owners:** Architect, SRE, Security
- **Related:** ADR-009 (observability), ADR-002 (data residency); `09-microservices-architecture.md` §10; `08-microservices-dry-run-report.md` DR-13

## Context

The backend has OTel hooks, a `/metrics` endpoint, tracing code and a no-op exporter; the Helm chart does not deploy a collector or dashboards. The microservices target needs per-service RED metrics, distributed traces across REST/gRPC/Kafka/webhooks, structured logs, SLOs and alerting.

## Options

| Option | Pros | Cons |
|---|---|---|
| **OTel Collector + Amazon Managed Prometheus + Amazon Managed Grafana + AWS X-Ray + CloudWatch Logs** | Managed, India region, low ops, existing AWS estate; OTel vendor-neutral | Cost at volume; X-Ray trace model differs from Tempo/Jaeger; CloudWatch query cost |
| Self-hosted Prometheus + Grafana + Tempo + Loki | Full control, familiar Grafana JSON; no per-query cost | Operates 4 stateful systems; storage/HA/upgrade burden |
| Datadog/New Relic | Best-in-class UX | Cost, DPA/data-residency review, vendor lock-in |
| CloudWatch only (no OTel) | Simple | Weak trace correlation; AWS lock-in; less portable |

## Decision

Use **OpenTelemetry Collector** as the single ingestion layer, exporting to:
- **Amazon Managed Service for Prometheus** for metrics.
- **Amazon Managed Grafana** for dashboards and SLO views (import the existing Grafana JSON).
- **AWS X-Ray** for traces (OTLP → X-Ray exporter in the collector).
- **Amazon CloudWatch Logs** for structured JSON logs.

The existing Tempo/Loki references in `09-microservices-architecture.md` §10 are illustrative; this ADR selects the managed AWS equivalents. If trace querying on X-Ray proves insufficient, add **Tempo** behind the same collector without changing services.

## Telemetry standard

- W3C `traceparent` propagated through REST, gRPC, Kafka headers and webhooks; `X-Request-ID` mirrored.
- Per-service RED metrics; USE metrics per pod; Kafka lag, outbox age, DLQ depth, DB pool saturation.
- Structured JSON logs with request/trace IDs; no PII; 90-day application-log retention.
- Audit events remain in `AUD` (8-year retention), not in logs.
- SLOs: gateway p95 < 50 ms; IAM p95 < 100 ms; MST/TKT/INV p95 < 200 ms; COM/CMP p95 < 300 ms; event propagation p95 < 2 s; notification delivery < 5 min; availability 99.5%.

## Rationale

Managed Prometheus/Grafana/X-Ray removes the operational burden of running four stateful observability systems at a scale that does not justify it. OTel keeps the instrumentation portable, so a later move to Tempo/Loki or another backend does not require code changes.

## Consequences

- **Positive:** low ops, managed HA/storage, existing dashboards reusable, vendor-neutral instrumentation.
- **Negative:** AWS cost/query charges; X-Ray trace UX; CloudWatch retention/cost tuning.
- **Security:** no PII in telemetry; collector endpoint auth; logs encrypted; access via SSO.
- **Operations:** collector HA; per-service dashboards; burn-rate alerts; runbook links in alerts.

## Rollout

1. Deploy OTel Collector + Managed Prometheus/Grafana in staging.
2. Instrument one service (AUD) with RED + trace + log correlation.
3. Add dashboards/SLOs per service; wire alerts to the incident channel.
4. Roll out to all services; remove no-op exporters.
5. Load test and tune sampling/cardinality.

## Acceptance

- [ ] Every service emits RED metrics, traces and correlated logs.
- [ ] Trace context survives REST → gRPC → Kafka → webhook.
- [ ] SLO dashboards and burn-rate alerts exist per service.
- [ ] No PII in logs/traces; retention configured.
- [ ] Collector/gateway failure has a documented degradation mode.
