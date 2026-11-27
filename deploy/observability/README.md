# SLO and alert baseline

This folder holds the Prometheus rules generated from the reviewed SLO policy in
[`architecture/slo_baseline.json`](../../architecture/slo_baseline.json). The
policy is documented in [Doc 38](../../docs/build-brds/delta/38_SLO_and_Alert_Baseline_v1.0.md).

**Status:** rules validated with `promtool`; not deployed. The SLI exporter,
Grafana dashboards, Alertmanager routes and runbook server are P0-07B/P0-27.

## Files

| File | Purpose |
|---|---|
| `prometheus-rules.yaml` | Recording rules and P0-25 burn/latency/freshness alerts |
| `README.md` | Metric contract, validation and deployment note |

## Metric contract

Services and the future OTel exporter must expose:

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
```

The CI contract-parity job runs the policy check; the infrastructure job runs
`promtool`.

## Deploy (P0-07B)

1. Install the OTel exporter and expose the metric contract.
2. Wrap this rules file in a Prometheus Operator `PrometheusRule` in the
   monitoring namespace.
3. Configure Alertmanager routes: `severity=page` to on-call, `severity=ticket`
   to the service queue.
4. Publish the runbook URLs referenced by the alerts.

The current backend `/metrics` endpoint exposes method/path/status counters but
not the service/SLI/result labels or histogram buckets, so these rules must not
be enabled before the P0-07B exporter is live.
