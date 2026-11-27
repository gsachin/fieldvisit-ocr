---
title: "Phase 0 Code Completeness Audit"
subtitle: "Anita Field Service Platform — task-level DOD, code evidence and production-intent gaps"
author: "Engineering Audit / QA"
date: "Version 1.0 · 27 November 2026"
subject: "Code-level audit of P0-01–P0-30 against the Phase 0 definition of done"
keywords: "DOD, audit, Gate 0, code evidence, production readiness, Phase 0"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-45-AUDIT |
| Document version | 1.0 |
| Status | **Audit complete — 28 of 31 Phase 0 rows Done, 3 open; Gate 0 remains NO-GO** |
| Date | 27 November 2026 |
| Owner | Engineering Audit / QA |
| Scope | P0-01–P0-30 task-level DOD versus actual code, tests, checkers, builds and runtime paths |
| Evidence commit | `1d3e7f0` (clean working tree) |
| Related | Doc 11 (Phase 0 plan), Doc 42 (Gate 0 review), Doc 43 (governance), Doc 44 (pilot plan) |
| Method | Run every suite and checker; inspect implementation and runtime behaviour; do not accept tracker status as evidence |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 27 Nov 2026 | Engineering Audit / QA | First code completeness audit after P0-30 |

---

# 1. Outcome

The audit answers one question: **which Phase 0 tasks are complete as intended, and which are only complete on paper or at a narrower scope?**

```text
Doc 11 task scope (DOD)
  -> tracker claim
  -> artifact exists?
  -> executable/tested?
  -> integrated and wired?
  -> runtime evidence?
```

| Measure | Result |
|---|---:|
| W5 Phase 0 rows | 31 |
| Done in the tracker | **28** |
| In progress | 2 (P0-02, P0-03) |
| Todo | 1 (P0-01) |
| Done and code-verified at task scope | **14** |
| Done only as design, spike, scaffold or baseline | **14** |
| Open or blocking | **3 tasks plus Gate 0** |
| Gate 0 score | **60% — NO-GO** (thresholds 90% GO, 75% conditional) |
| Backend tests | 147 passed |
| Script/harness tests | 80 passed |
| Android tests | 42 passed (10 suites) |
| Dashboard | Lint/typecheck/build pass; 6 Vitest + 1 axe |
| PII scan | 641 candidate files, 0 findings |

**Verdict:** no Phase 0 task is falsely marked Done against its written task scope, but “Done” frequently means design, spike, scaffold or baseline. It does not mean production capability. Fourteen Done rows are in that category, and Gate 0 remains blocked by unsigned decisions, an incomplete contract freeze and the absence of staging/managed-cloud evidence.

---

# 2. Method and evidence

## 2.1 Basis

1. The DOD is taken from the Phase 0 plan in [Doc 11](11_Phase_0_Plan_and_Estimates_v1.0.md).
2. The tracker claim is taken from [Doc 07](07_Delivery_WIP_Tracker_v1.0.md), but is treated only as a hypothesis.
3. Each task was checked for an artifact, an executable/tested path and integration. A document alone was accepted only for tasks whose scope is explicitly a document, design, matrix, baseline or plan.
4. Every committed checker was run. Suites and builds were run on a clean tree at `1d3e7f0`.

## 2.2 Verification run

| Check | Command | Result |
|---|---|---:|
| Backend | `backend/.venv/bin/python -m pytest -q` | **147 passed** |
| Harness | `python -m pytest scripts/tests -q` | **80 passed** |
| Android | `./gradlew testDebugUnitTest` | **42 passed**, rc 0 |
| Dashboard | `npm run lint`, `typecheck`, `test`, `build` | all pass |
| Dashboard a11y | `npm run test:e2e` | **1 axe test passed** |
| Boundaries | `check_architecture_boundaries.py --strict-modules` | pass, 0 new violations |
| Ownership | `check_table_ownership.py` | pass, 22 tables + 13 planned |
| Templates | `check_master_data_templates.py` | pass, 6 datasets |
| Release | `check_release_pipeline.py` | pass |
| SLO | `check_slo_baseline.py` | pass |
| OpenAPI | `check_openapi_contract.py --strict` | pass |
| Consumers | `check_consumer_contracts.py` | pass |
| Parity | `check_contract_parity.py` | pass |
| Runbooks | `check_incident_runbooks.py` | pass |
| Gate 0 | `check_gate0_scorecard.py` | 60% — NO-GO |
| Governance | `check_governance_register.py` | pass, 149/9/10 |
| Pilot | `check_pilot_plan.py` | pass, plan only |
| Infrastructure | `check_infrastructure_baseline.py` | pass |
| Backup evidence | `run_backup_restore_drill.py --check-report` | pass |
| PII | `check_pii.py --all` | 641 files / 0 findings |
| Helm | `helm lint`, `helm template` | pass, 10 objects |
| Prometheus | `promtool check rules` | 16 rules valid |
| Alertmanager | `amtool check-config` | valid |
| Terraform | `fmt -check`, dev `validate` | pass |
| Images | local `docker image ls` | backend and dashboard images exist |

## 2.3 What this audit does not prove

- It is a point-in-time audit at `1d3e7f0`; later commits can change the result.
- Passing tests prove the tested paths, not production load, cloud behaviour or human process.
- A checker can only validate its manifest and the files it reads; it is not an independent runtime test.
- No cloud account, staging deploy, managed restore or live alert path existed to test (DISC-049/051/053/055/056).

---

# 3. Task-level results

## 3.1 Complete and code-verified at task scope

| Task | Verified evidence |
|---|---|
| P0-05 CI boundary checks | Checker exits 0 across backend, Android and dashboard; 3 tests; CI job runs it |
| P0-06 Contract harness | OpenAPI snapshot 46 paths / 56 operations; dashboard consumer manifest; parity check; tests |
| P0-07A Observability | Request ID, redacted JSON logs, `/metrics`, trace context; tests |
| P0-07B OTel/dashboards/SLO alerts | 13 SLIs, 19 latency + 2 freshness objectives, 16 rules, Grafana and Alertmanager assets; tests. Not applied |
| P0-09 Android secure session | AES-GCM Keystore cipher, 401 clear, endpoint allow-list, certificate pinner; Android tests |
| P0-13 Dashboard validation | ESLint/tsc clean, 6 Vitest, 1 axe, production build |
| P0-17 PII scan | 641 files / 0 findings; pre-commit hook and CI |
| P0-19 Verification control | 5 attempts, ticket/actor/IP limits, HMAC key ID and rotation window, audit; tests. Delivery receipt is R1.1 |
| P0-20 Ownership matrix | 22 owned tables + 13 planned; checker; migration rehearsal. 0002 is forward-only |
| P0-21 Master-data templates | 6 datasets / 67 columns; validator; 5 tests; CI |
| P0-22 Import dry run | 18,050 rows; 205 rejected / 210 errors; 0 unexplained; clean run 0 rejects |
| P0-25 SLO baseline | 12 services / 13 SLOs / 21 objectives; 9 recording + 7 alert rules; promtool and amtool pass. Not applied |
| P0-26 Backup and restore | Local PITR RTO 0.918 s, RPO 0.099 s, A=10/B=0, checksum match, object-version restore; evidence CI-checked |
| P0-29 Governance register | 149 backlog rows, 9 RACI workstreams, 10 owned risks; checker and tests |

## 3.2 Done, but only as design, spike, scaffold or baseline

| Task | What “Done” actually means |
|---|---|
| P0-04 Service boundary map | Document-only boundary map; enforcement is P0-05 |
| P0-08 Android scaffold | 21 Gradle modules exist, but 57 Kotlin files remain in `:app`; `:core:*` and `:feature:*` modules are mostly empty. Scaffold only |
| P0-10 Offline action graph | Pure-Kotlin queue/tests; not wired into the app (the app’s WorkManager sync is the legacy visit flow) |
| P0-11 Dashboard layers | `domain/` and `infrastructure/` exist; `features/` and `application/` contain 0 TS files; UI remains in `app/` and `components/`. Ratchet only |
| P0-12 Session and BFF spec | Cookie session and roles work; static `X-Service-Key`, no workload identity, no `ALLOWED_ORIGINS`/anti-CSRF token, idle constant unused |
| P0-14 Threat model | 25-threat register; document only |
| P0-15 DPIA/DPDP | 14 processing activities and 14 privacy risks; DPO/legal sign-off pending |
| P0-16 AV/CDR | Real ClamAV client and CDR integrated; no ClamAV/scanning service in Helm or Terraform; no quarantine retention/backfill |
| P0-18 Secrets/KMS | Guards and HMAC rotation work; `ManagedSecretProvider.get_secret()` always raises “adapter is not installed” |
| P0-23 Infrastructure as code | 4 environments and 54 Terraform resources; never applied; state buckets remain `CHANGE-ME` |
| P0-24 CI/CD | 4 workflows, 2 images, SBOM/Trivy/cosign, migration Job and rollback action; deploy gated off; no live deploy/rollback |
| P0-27 Incident/DR runbooks | 12 service runbooks + DR runbook, severity and communications manifest; no named on-call rota or incident bridge |
| P0-28 Gate 0 review | Review complete; output is NO-GO; governance evidence was recorded before P0-29/P0-30 and needs re-scoring at re-entry |
| P0-30 Pilot plan | 10 engineers, 5 devices, 200 tickets, 9 exit metrics; status `planned-not-executed` |

## 3.3 Open or blocking

| Task | State | Consequence |
|---|---|---|
| P0-01 Sign ADRs/decision log | Todo | 0 of 8 business decisions and 0 of 14 production ADRs signed |
| P0-02 API contract registry | In progress | OpenAPI snapshot exists, but service registry and contract freeze do not |
| P0-03 Event schema registry | In progress | 22-event CSV exists, but no event schema registry or enforcement |
| Gate 0 | NO-GO at 60% | R1.1 feature build must not start until re-entry is green |

---

# 4. Gate 0 status

The scorecard scores 60% across seven areas with four open critical items:

| Critical item | Status | Reason |
|---|---|---|
| PD-SIGNOFF | Open | PD-01–PD-14 are unsigned |
| BUSINESS-SIGNOFF | Open | D-01, D-02, D-04 and D-07 are unsigned |
| STAGING-DEPLOY | Open | No live staging deployment or managed-cloud restore evidence |
| CONTRACT-FREEZE | Open | P0-02/P0-03 remain in progress |

**Post-review update (27 November 2026):** P0-29 and P0-30 were completed after the Gate 0 review. Their evidence is now in Docs 43 and 44, and the governance evidence string in `architecture/gate0_scorecard.json` records that fact. The point-in-time score of 60% and the NO-GO decision are retained; the scorecard is not retroactively re-scored. Re-entry condition 3 (P0-29/P0-30 completed) is satisfied; conditions 1, 2 and 4 remain open, and condition 5 (score ≥90%) must be assessed at the re-entry review.

---

# 5. Code-level production gaps

| # | Gap | Evidence in code | Impact | Next step |
|---|---|---|---|---|
| 1 | Managed secret adapter is a stub | Production guard passes with `secrets_provider=managed`, then `build_hmac_keyring(...).secret_for()` raises `RuntimeError: Managed secret provider adapter is not installed` | Owner-code issue/verify cannot run in production | Install the vendor adapter after PD-08 |
| 2 | Notification outbox has no dispatcher | `notifications.py` only enqueues; no code writes `NotificationStatus.SENT` or `sent_at` | No SMS/push delivery and no delivery receipt | Build the NTF sender/worker |
| 3 | No malware scanner deployment | Production guard requires `CLAMAV_HOST`, but no ClamAV/scanning service exists in `deploy/` or `infra/` | Production uploads fail closed or run without a scanner | Deploy a scanner or managed scanning service |
| 4 | Rate limits are per process | `rate_limit.py` uses an in-memory sliding window; docstring says Redis is required for replicas | Effective limits multiply with workers/replicas (DISC-042) | Move counters to Redis |
| 5 | Dashboard identity and CSRF gaps | `api.ts` sends a static `X-Service-Key`; no `ALLOWED_ORIGINS`; `SESSION_IDLE_SECONDS` is defined but unused | Spec target is workload identity, explicit CSRF and idle timeout | Implement in R1.1 |
| 6 | Cloud operations are not live | `DEPLOY_ENABLED` gates all deploys; Terraform is unapplied; alerts are not applied; managed restore and on-call bridge are unproven | No end-to-end deploy, alert delivery or managed recovery | Activate staging and close DISC-049/051/053/055/056/057 |
| 7 | Migration 0002 is forward-only | `downgrade()` drops `hmac_key_id`, invalidating codes issued after 0002 | Routine rollback can break active verification | Treat 0002 as forward-only; restore/reissue instead (DISC-045) |
| 8 | Modularity is scaffold-only | 57 Kotlin files remain in `:app`; dashboard `features/` and `application/` have 0 TS files | Feature/core migration is not adopted | Migrate incrementally under the ratchet |

---

# 6. Product surface pending

The backend exposes 22 tables and 56 OpenAPI operations. It covers centres, equipment, tickets, inventory, verification, completion and feedback. The following product areas are absent from code, not merely undocumented:

| Area | Code finding | Release |
|---|---|---|
| Identifiers and job status | No CRM ID fields; no Parts Awaited, Incomplete or Under Observation statuses; no assignment field | R1.1, blocked by D-02/D-07 |
| Commercial | No quotation, purchase order, GST or release/register code | R1.2 |
| Service report | No service-report number, generation or PDF path | R1.1, blocked by D-03 |
| Reports and exports | No `/v1/reports`, `/v1/exports` or catalogue routes | R2/R3 |
| Admin and catalogue UI | No admin pages or catalogue publication UI | R2/R3 |
| Notification delivery | No push/SMS sender; outbox never leaves `PENDING` | R1.1 |
| Offline queue | Pure-Kotlin spike only; not integrated with app sync | R1.1 |
| Real import | Synthetic dry run only; no real client extract or opening-stock commit path (DISC-047/048) | R1.2 |

---

# 7. Reading “Done” correctly

The tracker’s Done column is accurate at task scope, not at production scope:

- **28 Done** is a truthful count of Phase 0 task deliverables.
- **14 of 28** are design, spike, scaffold or baseline deliverables by their own task wording.
- **14** have an executable path that was exercised in this audit.
- **0** tasks were found to be falsely marked Done against the scope written in Doc 11.
- **Gate 0 still fails** because the missing items are external decisions, contract freeze and live staging/managed-cloud evidence, not because a task check is missing.

The practical rule is: treat “Done” as “the named artifact exists and passes its own check”; require Doc 45 or the task’s Status line before claiming production capability.

---

# 8. Re-entry and next actions

| # | Action | Owner | Dependency |
|---|---|---|---|
| 1 | Sign PD-01–PD-14 and D-01/D-02/D-04/D-07 | PO / Architect / Security | Client decision record |
| 2 | Complete P0-02/P0-03: service registry, event schema registry and contract freeze | Backend lead / Architect | Signed decisions |
| 3 | Obtain client accounts, state bucket, DNS/certs and OIDC roles | SRE | DISC-049 |
| 4 | Deploy staging; run managed RDS/S3 restore and rollback | SRE / DBA | Actions 1–3 |
| 5 | Apply alerts, collector and on-call rota; prove one page path | SRE | Staging |
| 6 | Re-run the Gate 0 scorecard with refreshed evidence | PO / Architect | Actions 1–5 |
| 7 | Start R1.1 only after Gate 0 re-entry is green | Delivery Lead | Action 6 |

---

# 9. Verification

The audit run is reproducible from a clean checkout at `1d3e7f0`:

```bash
cd backend && .venv/bin/python -m pytest -q
cd .. && backend/.venv/bin/python -m pytest scripts/tests -q
cd android && ./gradlew testDebugUnitTest --console=plain
cd ../dashboard && npm run lint && npm run typecheck && npm test && npm run build && npm run test:e2e
cd .. && for c in check_table_ownership check_master_data_templates check_release_pipeline \
  check_slo_baseline check_openapi_contract check_consumer_contracts check_contract_parity \
  check_incident_runbooks check_gate0_scorecard check_governance_register check_pilot_plan \
  check_infrastructure_baseline; do python3 scripts/$c.py; done
python3 scripts/run_backup_restore_drill.py --check-report docs/build-brds/delta/dr/backup_restore_drill_v1.0.json
python3 scripts/check_pii.py --all
helm lint deploy/helm/anita-platform
helm template anita deploy/helm/anita-platform --namespace anita > /tmp/anita-rendered.yaml
docker run --rm --entrypoint promtool -v "$PWD/deploy/observability:/rules:ro" \
  prom/prometheus:v2.55.0 check rules /rules/prometheus-rules.yaml
docker run --rm --entrypoint amtool -v "$PWD/deploy/observability:/config:ro" \
  prom/alertmanager:v0.27.0 check-config /config/alertmanager-config.yaml
```

Results: 147 backend, 80 harness, 42 Android, 6 Vitest + 1 axe, all policy checks pass, PII 641/0, 16 Prometheus rules, valid Alertmanager config, 10 Helm objects. Gate 0 scorecard: 60% — NO-GO.

---

# 10. Limitations and residual risk

1. The audit is point-in-time; it must be repeated after Gate 0 remediation.
2. Task DOD is taken from Doc 11’s wording. A stricter production-intent DOD would lower the “complete” count further.
3. Tests and checkers exercise repository code and manifests, not cloud IAM, managed databases, scanners or alert delivery.
4. No client data, real extract or production credentials were used.
5. The Gate 0 scorecard is retained as a point-in-time record; its governance evidence is annotated, not re-scored.

**Status:** Doc 45 records an honest task-level picture: Phase 0’s engineering controls are largely built and tested; the production-intent DOD is not met, and Gate 0 remains NO-GO until the external decisions, contract freeze and staging/managed-cloud evidence close.
