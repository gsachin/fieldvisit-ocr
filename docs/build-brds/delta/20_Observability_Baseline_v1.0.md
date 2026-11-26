---
title: "Observability Baseline"
subtitle: "Anita Field Service Platform — request IDs, structured logs, metrics and trace context"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Observability baseline for the backend and the path to OTel dashboards"
keywords: "observability, metrics, logs, request ID, traceparent, SLO, field service"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-20-OBS |
| Document version | 1.0 |
| Status | **Baseline implemented — OTel exporter/dashboards pending** |
| Date | 26 November 2026 |
| Owner | SRE / Backend lead |
| Scope | Backend request context, structured logs, Prometheus metrics and trace context |
| Artifacts | `backend/app/observability.py`, `/metrics`, `X-Request-ID`, `X-Trace-ID` |
| Related | [CI Boundary Checks](18_CI_Boundary_Checks_v1.0.md), [Contract Test Harness](19_Contract_Test_Harness_v1.0.md), [WIP Tracker](07_Delivery_WIP_Tracker_v1.0.md) |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | Business Analysis / Product Owner | Request ID validation, structured logging, metrics registry and trace context |

---

# 1. Outcome

The backend now has a production-grade **observability baseline**:

- request IDs validated and echoed on every response;
- W3C `traceparent` accepted and trace ID echoed;
- structured JSON logs available with `LOG_FORMAT=json`;
- Prometheus-compatible `/metrics` with bounded labels;
- `/metrics` excluded from the public OpenAPI contract;
- tests for request ID, trace context and metrics.

| Check | Result |
|---|---|
| Request ID generated/preserved | PASS |
| Invalid request ID replaced | PASS |
| `traceparent` echoed as `X-Trace-ID` | PASS |
| `/metrics` exposes request counters and duration | PASS |
| `/metrics` absent from OpenAPI | PASS |
| Backend suite | **120 passed** |

---

# 2. Metrics

`GET /metrics` returns Prometheus text format. It is **internal-only** and must be restricted at the gateway/network; it is not part of the public API schema.

| Metric | Type | Labels | Use |
|---|---|---|---|
| `anita_http_requests_total` | counter | method, route, status | Traffic and error rates |
| `anita_http_request_duration_seconds_sum` | summary sum | method, route | Latency average and p95 source |
| `anita_http_request_duration_seconds_count` | summary count | method, route | Request volume |
| `anita_http_errors_total` | counter | status | 5xx alarm |
| `anita_http_inflight_requests` | gauge | — | Saturation |
| `anita_process_uptime_seconds` | gauge | — | Restart detection |

**Cardinality rule:** the `path` label uses the FastAPI route template, not the raw URL. A 404 uses `path="unmatched"`. Do not add customer, ticket or phone labels.

## 2.1 Alert starting points

These are baseline prompts; final thresholds are set in P0-25/SLO review.

- 5xx ratio above 2% for 5 minutes.
- p95 read latency above 500 ms for 10 minutes.
- p95 extraction latency above the configured provider budget for 10 minutes.
- `anita_http_inflight_requests` at the worker limit for 5 minutes.
- `/ready` failing for two consecutive checks.
- Process uptime reset without a deploy.

---

# 3. Logs

The default text format is retained for local development. Set `LOG_FORMAT=json` for structured logs:

```json
{"ts":"2026-11-26T10:00:00+00:00","level":"INFO","logger":"anita.api","message":"request.completed ...","event":"request.completed","request_id":"...","trace_id":"...","method":"GET","path":"/health","status":200,"duration_ms":3}
```

Rules:

- no request/response body, token, verification code, phone, address or signature in logs;
- `request_id` and `trace_id` are the correlation keys;
- application logs 90 days; security/audit logs 180 days (Control Book PD-12);
- log shipping and retention are environment work (P0-23/P0-25).

---

# 4. Trace context

- Incoming `traceparent` is validated as W3C format (`00-<32 hex>-<16 hex>-<2 hex>`).
- A non-zero trace ID is stored on `request.state.trace_id`, logged and returned as `X-Trace-ID`.
- The backend does **not** yet export spans to an OTel collector. The SDK/exporter and dashboard wiring are **P0-07B**, after the environment and observability backend are selected (P0-23/PD-09).
- Android/dashboard trace propagation is P0-07B; the request ID contract is already available.

---

# 5. What is deliberately not in this baseline

- No OTel SDK/exporter, collector or vendor backend.
- No Grafana/alert-manager dashboards.
- No database pool, outbox/DLQ or provider metrics yet.
- No client-side RUM or Android trace export.
- No metric labels for customer, ticket, phone or free-text route.

These are P0-07B, not hidden work.

---

# 6. Verification

```bash
cd backend
.venv/bin/python -m pytest tests/test_observability.py -q
.venv/bin/python -m pytest -q
```

Expected:

```text
6 passed
120 passed
```

The OpenAPI snapshot remains unchanged because `/metrics` is `include_in_schema=False`; contract checks still pass.

---

# 7. WIP split

| Task | Status | Evidence |
|---|---|---|
| P0-07A Observability baseline | **Done** | This document; 6 tests |
| P0-07B OTel exporter, dashboards and SLO alerts | **Todo** | Depends P0-23/P0-25 |

The split keeps the implemented baseline separate from the environment-dependent exporter and dashboard work.
