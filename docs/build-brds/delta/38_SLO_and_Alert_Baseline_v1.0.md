---
title: "SLO and Alert Baseline"
subtitle: "Anita Field Service Platform — per-service SLIs, error budgets, burn alerts and freshness"
author: "SRE / QA"
date: "Version 1.0 · 26 November 2026"
subject: "P0-25 SLO policy and Prometheus alert baseline"
keywords: "SLO, SLI, error budget, burn rate, Prometheus, Alertmanager, freshness, observability"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-38-SLO |
| Document version | 1.0 |
| Status | **Implemented — policy, Prometheus rules and checker; exporter/dashboards pending P0-07B** |
| Date | 26 November 2026 |
| Owner | SRE / QA |
| Scope | 12 services, 13 SLOs, 21 latency/freshness objectives, burn alerts and error-budget policy |
| Manifest | `architecture/slo_baseline.json` |
| Rules | `deploy/observability/prometheus-rules.yaml` |
| Checker | `scripts/check_slo_baseline.py` |
| Related | Doc 20, Doc 36, Doc 37, Control Book §6.5/§6.11, ADR-009 |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | SRE / QA | 28-day SLO policy, metric contract, burn/freshness rules and checker |

---

# 1. Outcome

P0-25 defines a measurable reliability contract for every deployable:

```text
service SLI -> 28-day SLO -> error budget -> burn-rate alerts
            -> latency/freshness objectives -> dashboard + runbook owner
```

| Result | Value |
|---|---:|
| Services | **12** |
| SLOs (success/availability) | **13** |
| Latency/freshness objectives | **21** |
| Recording rules | **9** |
| Alert rules | **7** |
| Window | 28 days, 24×7, UTC |
| Checker tests | **6** |

**Verification:** `python3 scripts/check_slo_baseline.py` passes; `promtool check rules` validates **16 rules**; the harness suite reports **53 passing tests**. The rules are **not deployed** because the SLI exporter, Alertmanager and runbook server are P0-07B/P0-27 work.

---

# 2. Scope and non-goals

| In scope | Not in scope |
|---|---|
| Per-service SLI/SLO targets and budgets | Implementing the SLI exporter or OTel collector |
| Burn-rate, latency and freshness alerts | Grafana dashboards and Alertmanager routes |
| Metric contract and cardinality rules | Synthetic probes, RUM or load testing |
| Error-budget release policy | On-call rota and runbook content |
| Policy checker and CI validation | Enabling rules against a live cluster |

The current backend `/metrics` endpoint exposes method/path/status counters but not the service/SLI/result labels or histogram buckets needed by these rules. **Do not deploy the rules before P0-07B** or they will page on missing data.

---

# 3. SLO summary

| Service | SLO | Target | 28-day budget | Latency / freshness objectives | Owner |
|---|---|---:|---:|---|---|
| IAM | `login_success` | 99.9% | 40.3 min | login ≤300 ms, validate ≤50 ms | IAM / Security |
| GW | `edge_availability` | 99.9% | 40.3 min | overhead ≤20 ms | Platform |
| SUB | `submit_success` | 99.5% | 201.6 min | submit ≤500 ms | Backend / Extraction |
| SUB | `extraction_success` | 98% | 806.4 min | extraction ≤8 s | Backend / Extraction |
| DOC | `upload_success` | 99.5% | 201.6 min | upload ≤5 s, retrieval ≤1 s | Document / Security |
| MST | `read_success` | 99.5% | 201.6 min | read ≤300 ms | Master data / Backend |
| TKT | `request_success` | 99.5% | 201.6 min | read ≤300 ms, write ≤500 ms | Backend / Service ops |
| INV | `movement_success` | 99.5% | 201.6 min | balance ≤300 ms, write ≤500 ms | Inventory / Backend |
| COM | `quote_success` | 99.5% | 201.6 min | quote ≤800 ms, PDF ≤5 s | Finance / Backend |
| CMP | `completion_success` | 99.5% | 201.6 min | verify ≤300 ms, report ≤10 s | Service ops / Backend |
| NTF | `delivery_success` | 99% | 403.2 min | outbox age ≤60 s | Platform / Notifications |
| RPT | `report_success` | 99% | 403.2 min | report ≤30 s, catalogue sync ≤5 min | Reporting / Backend |
| AUD | `audit_success` | 99.9% | 40.3 min | write ≤100 ms, query ≤1 s | Security / Audit |

Budgets use the 28-day 24×7 window from Control Book §6.5. A 99.9% target spends 40.3 minutes; 99.5% spends 201.6 minutes; 99% spends 403.2 minutes; 98% spends 806.4 minutes.

Every service has a dashboard name (`anita-<service>`) and a runbook path (`docs/runbooks/<service>.md`). The runbook files and dashboards are created in P0-27/P0-07B; the policy already requires the owner to exist.

---

# 4. Error budget and burn alerts

| Alert | Condition | For | Severity | Route |
|---|---|---:|---|---|
| `AnitaaSloPageFastBurn` | 1-hour burn rate >14.4× budget | 2 min | page | On-call |
| `AnitaaSloPageSlowBurn` | 6-hour burn rate >6× budget | 15 min | page | On-call |
| `AnitaaSloTicketBurn` | 3-day burn rate >1× budget | 1 h | ticket | Service queue |
| `AnitaaSloLatencyP95` | P95 > latency target | 10 min | ticket | Service queue |
| `AnitaaSloFreshness` | freshness > target | 5 min | ticket | Service queue |
| `AnitaaSloNoData` | no SLI request counter | 15 min | page | On-call |
| `AnitaaSloTargetMissing` | no SLO target gauge | 15 min | page | On-call |

**Policy:** an exhausted 28-day budget freezes non-critical releases until the budget recovers. Exceptions require CAB approval and a recorded risk acceptance. The weekly ARB reviews budget burn, recurring alerts and alert noise.

The burn-rate recording rules are generic: `anita:sli_burn_rate:rate1h/6h/3d` divide the measured error ratio by `1 - anita_slo_target_ratio`. New services only need to export the metric contract; they do not need bespoke alert rules.

---

# 5. Metric contract

| Metric | Type | Labels | Meaning |
|---|---|---|---|
| `anita_sli_requests_total` | counter | `service`, `sli`, `result` | Requests; `result=success|failure` |
| `anita_sli_duration_seconds_bucket` | histogram | `service`, `sli`, `le` | Latency distribution |
| `anita_sli_freshness_seconds` | gauge | `service`, `sli` | Age of the oldest pending item |
| `anita_slo_target_ratio` | gauge | `service`, `sli` | SLO target, for example `0.995` |
| `anita_slo_latency_target_seconds` | gauge | `service`, `sli` | Latency objective |
| `anita_slo_freshness_target_seconds` | gauge | `service`, `sli` | Freshness objective |

**Cardinality rule:** label values are limited to service and SLI names. No customer, ticket, phone, user, email, centre, equipment or free-text labels. Percentiles use histogram buckets, not averages.

Current backend metrics (`anita_http_requests_total`, duration summary) do not satisfy this contract; P0-07B adds the SLI exporter and target gauges.

---

# 6. Dashboards and runbooks

| Item | Baseline |
|---|---|
| Dashboard per service | `anita-iam`, `anita-gateway`, `anita-sub`, `anita-document`, `anita-master-data`, `anita-ticket`, `anita-inventory`, `anita-commercial`, `anita-completion`, `anita-notification`, `anita-reporting`, `anita-audit` |
| Panels | SLO target, remaining budget, burn rate (1h/6h/3d), P95 latency, freshness, traffic/errors |
| Runbook path | `docs/runbooks/<service>.md` |
| Alert annotation | `runbook_url` uses the service name in lower case |
| Ownership | Named owner per service in the manifest |

Dashboards and runbook files are **not yet created**. The policy checker validates that every service declares them; P0-07B/P0-27 create the artifacts.

---

# 7. Verification evidence

| Check | Result |
|---|---|
| SLO policy checker | PASSED |
| SLO policy tests | 6 passed |
| Harness suite | 53 passed |
| Prometheus rules | `promtool`: SUCCESS, 16 rules |
| Recording rules | 9 |
| Alert rules | 7 |
| Backend tests | 138 passed |
| PII scan | 593 files / 0 findings |
| Live rule deployment | **Not performed** |

Reproduce:

```bash
python3 scripts/check_slo_baseline.py
docker run --rm --entrypoint promtool -v "$PWD/deploy/observability:/rules:ro" \
  prom/prometheus:v2.55.0 check rules /rules/prometheus-rules.yaml
```

---

# 8. Limitations and residual risks

| # | Limitation | Impact | Owner / next step |
|---|---|---|---|
| 1 | No service/SLI/result labels or histogram buckets in current metrics | Per-service SLOs cannot be evaluated today | P0-07B exporter; DISC-052 |
| 2 | Rules are not deployed and Alertmanager has no routes | No page/ticket delivery | P0-07B; DISC-053 |
| 3 | Dashboards and runbook files do not exist | Alerts point to future URLs | P0-07B/P0-27 |
| 4 | No on-call rota or escalation policy | Page severity has no delivery target | P0-27 |
| 5 | No synthetic probes or client RUM | Edge and client journeys are partly unmeasured | P0-07B follow-up |
| 6 | No load/performance baseline | SLO targets are policy, not capacity-proven | DISC-015 / P0-30 |
| 7 | Freshness sources for NTF/RPT are not emitted | Freshness alerts would be silent | P0-07B |
| 8 | 3-day burn requires ≥3 days of metric retention | New deployments have no long-window alert until retention fills | P0-07B deployment note |

---

# 9. Next actions

| # | Action | Owner | Target |
|---|---|---|---|
| 1 | Implement the OTel exporter and SLI/target metrics | SRE / Backend | P0-07B |
| 2 | Deploy the PrometheusRule, Grafana dashboards and Alertmanager routes | SRE | P0-07B |
| 3 | Create runbooks and the on-call rota | SRE / Security | P0-27 |
| 4 | Run synthetic probes for gateway and login journeys | SRE / QA | P0-07B follow-up |
| 5 | Add load/soak evidence against 2× peak | QA / SRE | P0-30 |
| 6 | Add SLO evidence to the Gate 0 scorecard | PO / QA | P0-28 |

**Status:** P0-25 is complete as an SLO and alert baseline. It does not deploy an exporter, dashboard, Alertmanager route or runbook.
