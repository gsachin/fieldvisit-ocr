---
title: "OTel Exporter, Dashboards and SLO Alerts"
subtitle: "Anita Field Service Platform — SLI metrics, OTLP traces, Grafana and Alertmanager"
author: "SRE / Backend"
date: "Version 1.0 · 26 November 2026"
subject: "P0-07B implementation of the P0-25 SLO baseline"
keywords: "OpenTelemetry, OTLP, SLI, SLO, Prometheus, Grafana, Alertmanager, burn rate"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-39-OTEL |
| Document version | 1.0 |
| Status | **Implemented — exporter, rules, dashboard and routes validated; not applied to a cluster** |
| Date | 26 November 2026 |
| Owner | SRE / Backend |
| Scope | SLI metrics, OTLP trace export, PrometheusRule, Grafana dashboard and Alertmanager routes |
| Code | `backend/app/slo.py`, `backend/app/telemetry.py`, `backend/app/observability.py`, `backend/app/main.py` |
| Deployment assets | `deploy/observability/` |
| Related | Doc 20, Doc 25, Doc 38, Doc 36/37, ADR-009 |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | SRE / Backend | SLI exporter, OTLP tracing, dashboard, alert rules and Alertmanager routes |

---

# 1. Outcome

P0-07B makes the P0-25 reliability policy executable:

```text
HTTP request -> route mapping -> SLI success counter + latency histogram
             -> Prometheus rule -> burn/latency/freshness alert
             -> Alertmanager page/ticket route -> Grafana dashboard
OTLP/HTTP -> collector -> trace backend
```

| Result | Value |
|---|---:|
| Services in policy | 12 |
| SLOs | 13 |
| Latency/freshness objectives | 21 |
| Backend tests | **147** |
| Harness tests | **56** |
| Prometheus rules | 16 (9 recordings + 7 alerts) |
| Grafana panels | 6 |
| Alertmanager receivers | 2 (on-call, service-queue) |

**Verification:** the SLO checker passes; `promtool` validates 16 rules; `amtool` validates the Alertmanager config; the backend image builds and a live container exposes the target gauges and NTF freshness gauge. **No rule, dashboard, route or collector is applied** because the cluster/accounts are not available.

---

# 2. Scope and non-goals

| In scope | Not in scope |
|---|---|
| SLI counter, histogram, freshness and target gauges | Per-service extraction (metrics are monolith-routed today) |
| OTLP/HTTP trace export configuration | Deploying a collector or vendor backend |
| PrometheusRule, Grafana dashboard and Alertmanager config | Applying them to a live cluster |
| Route-to-service/SLI mapping and tests | Synthetic probes, RUM, load/soak |
| Alert delivery policy | Runbooks, on-call rota and incident process (P0-27) |

The backend remains a monolith in Phase 0. SLI labels identify the **logical service owner** of the route; extraction to independent services does not require a metric-contract change.

---

# 3. SLI metrics

`backend/app/slo.py` defines the policy and route map; `SliMetrics` renders the contract.

| Metric | Source |
|---|---|
| `anita_sli_requests_total{service,sli,result}` | Every mapped HTTP request; `result=failure` only for 5xx |
| `anita_sli_duration_seconds_bucket{service,sli,le}` | Mapped request duration; cumulative buckets |
| `anita_sli_freshness_seconds{service,sli}` | NTF pending-outbox age computed at scrape |
| `anita_slo_target_ratio{service,sli}` | Static policy |
| `anita_slo_latency_target_seconds{service,sli}` | Static policy |
| `anita_slo_freshness_target_seconds{service,sli}` | Static policy |

## 3.1 Route mapping

| Surface | Service | Success SLI | Latency objective |
|---|---|---|---|
| `/v1/auth/login` | IAM | `login_success` | `login_latency` |
| `/v1/auth/me`, `/v1/users*` | IAM | `login_success` | `validate_latency` (reads) |
| `/v1/submissions` POST, `/v1/submissions/{id}` | SUB | `submit_success` | `submit_latency` |
| `/v1/submissions/{id}/extract`, `/v1/extract` | SUB | `extraction_success` | `extraction_latency` |
| Attachment uploads | DOC | `upload_success` | `upload_latency` |
| Attachment reads | DOC | — | `retrieval_latency` |
| `/v1/tickets*` | TKT | `request_success` | `read_latency` / `write_latency` |
| Ticket materials, `/v1/materials*`, `/v1/inventory*` | INV | `movement_success` | `balance_read_latency` / `movement_write_latency` |
| Verification, verify-code, complete, feedback | CMP | `completion_success` | `code_verify_latency` / `report_latency` |
| Centres, change requests, models, equipment, service types, address resolve | MST | `read_success` | `read_latency` (reads) |

COM, RPT, AUD, NTF and GW have target gauges in the policy but no current public routes; their request SLIs start emitting when those services or routes are built. NTF has a freshness gauge today; RPT catalogue freshness has no emitter yet (DISC-054).

FastAPI 0.162 exposes router-relative route templates, so the SLI mapping uses the raw URL path with bounded regexes; generic request metrics keep the route template to avoid high cardinality.

---

# 4. OTel trace export

`backend/app/telemetry.py` configures an OTLP/HTTP trace exporter when an endpoint is present.

| Setting | Default | Purpose |
|---|---|---|
| `OTEL_EXPORTER_OTLP_ENDPOINT` | empty | Empty disables tracing; otherwise OTLP/HTTP endpoint |
| `OTEL_SERVICE_NAME` | `anita-backend` | Resource service name |
| `OTEL_TRACE_SAMPLE_RATIO` | `1.0` | Parent-based trace-id ratio sampler |
| `OTEL_TIMEOUT_SECONDS` | `5` | Exporter timeout |

The middleware starts an `http.request` span with method, URL path, route and status; incoming `traceparent` is extracted so trace IDs match the request log contract. The provider flushes on shutdown. Without an endpoint the application makes no tracing calls.

**Not deployed:** no collector or vendor backend exists; trace export is a no-op until `OTEL_EXPORTER_OTLP_ENDPOINT` is supplied (DISC-055).

---

# 5. Dashboard and alerts

| Asset | Detail |
|---|---|
| `prometheus-rules.yaml` | Recording rules and 7 alerts |
| `prometheus-rule.yaml` | Prometheus Operator wrapper; groups match the rules file |
| `grafana-dashboard.json` | 6 panels: 1h burn, 6h/3d burn, P95 vs target, freshness vs target, request rate, target/error ratio |
| `grafana-dashboard.yaml` | ConfigMap with `grafana_dashboard: "1"` |
| `alertmanager-config.yaml` | Page route to `on-call`, ticket route to `service-queue`, page→ticket inhibition |

Alertmanager webhooks point to `alertmanager-bridge.anita.local` placeholders. P0-27 replaces them with the approved on-call bridge and runbook URLs.

---

# 6. Apply order

```text
1. Deploy collector and set OTEL_EXPORTER_OTLP_ENDPOINT
2. Apply prometheus-rule.yaml (Prometheus Operator)
3. Apply grafana-dashboard.yaml (Grafana sidecar)
4. Install alertmanager-config.yaml as the Alertmanager secret
5. Route the webhook placeholders and publish runbooks
```

The release pipeline (Doc 37) can deliver these through the observability namespace once P0-24 is activated. This document does **not** apply them.

---

# 7. Verification evidence

| Check | Result |
|---|---|
| Backend tests | **147 passed** (5 SLI + 4 telemetry tests added) |
| Harness tests | **56 passed** (9 SLO tests) |
| SLO policy checker | PASSED |
| Prometheus rules | `promtool`: SUCCESS, 16 rules |
| Alertmanager config | `amtool`: 1 inhibit rule, 2 receivers |
| Dashboard/ConfigMap parity | PASSED |
| Backend image | built with OTel dependencies |
| Live container `/metrics` | target and freshness gauges present |
| PII scan | 603 files / 0 findings |
| Cluster apply | **Not performed** |

---

# 8. Limitations and residual risks

| # | Limitation | Impact | Owner / next step |
|---|---|---|---|
| 1 | No OTLP collector or trace backend | Traces are not visible until configured | SRE; DISC-055 |
| 2 | Rules/dashboard/Alertmanager not applied | No page/ticket delivery | P0-24 activation |
| 3 | RPT catalogue freshness has no emitter | That objective is silent | RPT projection; DISC-054 |
| 4 | COM/RPT/AUD/GW/NTF have no request routes yet | Their success SLIs have target gauges but no traffic | Respective releases |
| 5 | Runbooks/on-call not created | Alert routes point to future URLs | P0-27 |
| 6 | Alert bridge URLs are placeholders | Pages would not reach a real responder | P0-27 |
| 7 | No synthetic probes or client RUM | Edge/client journeys partly unmeasured | P0-07B follow-up |
| 8 | Exporter failure is logged, not retried indefinitely | A collector outage loses in-flight spans | Collector HA; P0-25 review |
| 9 | No load/soak evidence | Targets are policy, not capacity-proven | P0-30 |

---

# 9. Next actions

| # | Action | Owner | Target |
|---|---|---|---|
| 1 | Deploy the collector and set the OTLP endpoint | SRE | Environment activation |
| 2 | Apply the PrometheusRule, dashboard ConfigMap and Alertmanager secret | SRE | Environment activation |
| 3 | Replace webhook placeholders and publish runbooks | SRE / Security | P0-27 |
| 4 | Add RPT catalogue freshness emitter | Reporting / Backend | RPT build |
| 5 | Add synthetic probes for gateway/login/submit journeys | SRE / QA | P0-07B follow-up |
| 6 | Run a backup/restore drill | SRE / DBA | P0-26 |
| 7 | Add SLO evidence to the Gate 0 scorecard | PO / QA | P0-28 |

**Status:** P0-07B is complete as code, rules, dashboard and routing configuration. It is not deployed; the collector, cluster and alert bridge remain environment dependencies.
