# SLO and alert baseline

This folder holds the Prometheus rules generated from the reviewed SLO policy in
[`architecture/slo_baseline.json`](../../architecture/slo_baseline.json). The
policy is documented in [Doc 38](../../docs/build-brds/delta/38_SLO_and_Alert_Baseline_v1.0.md).

**Status:** SLI metrics, OTLP trace export, PrometheusRule, Grafana dashboard
and Alertmanager config are implemented and validated; they are **not applied**
to a live cluster. Runbooks, on-call and the alert bridge remain P0-27.

## Files

| File | Purpose |
|---|---|
| `prometheus-rules.yaml` | Recording rules and P0-25 burn/latency/freshness alerts |
| `prometheus-rule.yaml` | Prometheus Operator `PrometheusRule` wrapper for the rules |
| `grafana-dashboard.json` | Grafana dashboard: burn rate, latency, freshness, request rate and targets |
| `grafana-dashboard.yaml` | ConfigMap with the `grafana_dashboard: "1"` discovery label |
| `alertmanager-config.yaml` | Page/ticket routes, receivers and page-to-ticket inhibition |
| `README.md` | Metric contract, validation and deployment note |

## Metric contract

The backend `/metrics` exporter exposes these series; future services must
implement the same contract:

| Metric | Type | Labels | Meaning |
|---|---|---|---|
| `anita_sli_requests_total` | counter | `service`, `sli`, `result` | Total requests; `result=success|failure` |
| `anita_sli_duration_seconds_bucket` | histogram | `service`, `sli`, `le` | Latency distribution |
| `anita_sli_freshness_seconds` | gauge | `service`, `sli` | Age of the oldest pending item |
| `anita_slo_target_ratio` | gauge | `service`, `sli` | SLO target (for example `0.995`) |
| `anita_slo_latency_target_seconds` | gauge | `service`, `sli` | Latency objective |
| `anita_slo_freshness_target_seconds` | gauge | `service`, `sli` | Freshness objective |

Do not add customer, ticket, phone, user, email or free-text labels. Cardinality
is bounded to service/SLI only.

## Validate

```bash
python3 scripts/check_slo_baseline.py
docker run --rm --entrypoint promtool -v "$PWD/deploy/observability:/rules:ro" \
  prom/prometheus:v2.55.0 check rules /rules/prometheus-rules.yaml
docker run --rm --entrypoint amtool -v "$PWD/deploy/observability:/config:ro" \
  prom/alertmanager:v0.27.0 check-config /config/alertmanager-config.yaml
```

The CI contract-parity job runs the policy check; the infrastructure job runs
`promtool` and `amtool`.

## Apply

1. Set `OTEL_EXPORTER_OTLP_ENDPOINT` to the collector and confirm trace export.
2. Apply `prometheus-rule.yaml` with the Prometheus Operator.
3. Apply `grafana-dashboard.yaml`; the Grafana sidecar discovers it.
4. Store `alertmanager-config.yaml` as the Alertmanager secret and route the
   placeholder webhooks to the approved on-call bridge.
5. Publish the runbook URLs referenced by the alerts.

The backend now exports the SLI counter/histogram, freshness and target gauges
from `/metrics`; NTF outbox age is computed at scrape time. RPT catalogue
freshness has no emitter until the reporting projection exists.
