> **Last updated:** 2026-12-12 · **Engagement:** Brownfield — FastAPI/PostgreSQL backend, Next.js dashboard, Kotlin/Compose Android app; existing BRD v2.2 and frozen contract baseline
>
> **Re-baseline note (2026-12-12):** implementation advanced past the plan baseline: defect register fully fixed (§6–§8), MOD-04 commercial Slices A+B+C, US-012/013 (+Android), D-04 Phases 0–1, workload + user OIDC code, MOD-07 Phase 0, US-002 stock locations/availability and US-003 barcode lookup. 98 OpenAPI operations. Backend **291 tests** and `scripts/tests` **131** pass on this tree; OpenAPI strict PASS (0/0). Remaining work is decision/evidence-gated or unbuilt inventory stories (see §R1.2 implementation status and Next action).

# Plan State — Anita Field Service (full 11-stage plan)

## Scope note

This is now a **complete 11-stage brownfield plan**, built from the approved BRD v2.2, HLD/LLD and delta pack, plus the ERPNext feasibility study and microservices target. Stages 1–4 were backfilled as bridge artifacts (`01`–`03`) rather than duplicating the baseline; Stages 5–11 are complete. The plan is **PASS** (validator 744/0); delivery remains M1/Gate 0-gated. Implementation has advanced substantially past the 12/5 baseline (see the re-baseline note and §R1.2 implementation status), while microservices extraction remains not started (G1 gate).

## Stage status

| Stage | Status | Evidence |
|---|---|---|
| 0 Engagement | done | Stage 0 block in `00-product-intent.md` |
| 1 Intent | done | `00-product-intent.md` — personas, metrics, MVP, AS-01…06 |
| 2 Requirements | done | `01-brd.md` — Discovery Matrix 13/13, BRD-01…13, Evidence Register |
| 3 Use cases | done | `02-use-cases-workflows.md` — UC-01…10 (14/14 scenarios), WF-01…04 |
| 4 Data & state | done | `03-data-state-analysis.md` — DAT-01…18, DG-01…10, SM-01…03 |
| 5 Coverage & gap | done (scoped) | `04-coverage-gap-analysis.md` — 15 gaps, 8 contradictions, STATUS: COMPLETE |
| 6 Modularization | done (scoped) | `05-modularization.md` — MOD-01…MOD-07 |
| 7 Architecture | done | `06-architecture.md` — overall/per-module flows, orchestration, build-vs-buy, scale; `09` target detail |
| 7b Reconciliation | done | `07-brownfield-reconciliation.md` — REC-01…REC-13 |
| 8 Module docs | done (scoped) | `modules/MOD-03-inventory.md`, `modules/MOD-04-commercial.md`, `modules/MOD-05-completion-reports.md` — TRD-01…TRD-28 |
| 9 Stories | done | `stories/US-001…US-018` — 18 self-contained stories with Gherkin, HLD, LLD and traceability |
| 10 Test mapping | done (scoped) | `08-coverage-verification.md` — 19-row capability table, 18-story→test matrix, G1–G10 |
| 11 Final verification | done — PASS (plan) | `08-coverage-verification.md` — Overall PASS; validator 744/0; delivery M1-gated |

## Microservices re-validation addendum

| Item | Status | Evidence |
|---|---|---|
| Executed dry run | done | `08-microservices-dry-run-report.md`; `docs/sdlc/dry-run/` scripts, logs and sanitized runtime summary |
| Microservices target architecture | done | `09-microservices-architecture.md` — 14 deployables, protocols, security, scaling, migration |
| Re-validation outcome | ERPNext verdict unchanged; microservices production **NO-GO** until DR-01/02/03/08/14 close and Gate 0 is GO; sandbox PoC **CONDITIONAL GO** | `08` §5–6, `09` §15 |

## Delivery plan addendum

| Item | Status | Evidence |
|---|---|---|
| Delivery plan (milestones, workstreams, RACI, risks, gates) | done | `10-delivery-plan.md` |
| Immediate next actions (next 30 days) | in-progress | `11-immediate-next-actions.md` — IA-01/02/07/08/09/10/14 implemented; IA-13 IaC-ready; IA-03/04/05/06/11/12/15 open |
| Work breakdown (43 work packages) | done | `12-work-breakdown.csv` — WP-01…WP-43 |
| M0 decision pack (OQ-08 / D-06 / OQ-ERP-01) | draft for signature | `13-m0-decision-pack.md` |
| Gate 0 evidence runbook | ready; cloud execution pending | `14-gate0-evidence-runbook.md` |
| Platform ADRs (ADR-015…ADR-021) | proposed — ARB sign-off pending | `docs/sdlc/adr/` + `decision-log-addendum.json` |
| OpenAPI security schemes (IA-08) | done | 12/12 service contracts; snapshot/registry hash updated; tests and contract gates pass |
| R1.2 module docs (IA-09) | done | `modules/MOD-03…MOD-05` — BRD/TRD halves, TRD-01…TRD-28 |
| R1.2 backlog (IA-10) | done | `15-r1.2-backlog.md` — 18 stories, Gherkin ACs, estimates, dependencies, traceability |
| Team/budget/RACI pack (IA-11) | draft for signature | `16-team-budget-raci.md` — 10.4 FTE model, capacity, budget, RACI, on-call |
| Service-template + gateway spike (IA-12) | local PASS; cluster deploy/rollback pending | `services/_template`, `deploy/helm/_template`, `deploy/helm/istio-edge`, `17-ia12-service-template-spike.md`, `scripts/validate_service_template.py` |
| MSK/Redis sizing + IaC (IA-13) | sizing/IaC ready; AWS plan/apply/PR pending | `18-ia13-msk-redis-sizing.md`; `infra/terraform/modules/data`, `modules/stack`; `terraform fmt/validate` PASS |
| S3 storage adapter (IA-14) | implemented/tested; Pod Identity IAM IaC ready; real S3 round trip pending | `19-ia14-s3-storage-adapter.md`; `backend/app/integrations/storage/s3.py`; `infra/terraform/modules/data` Pod Identity; `tests/test_storage_s3.py`; `terraform validate` PASS (4 envs) |
| Pilot/UAT plan (IA-15) | draft for approval | `20-ia15-pilot-uat-plan.md` — cohort/device matrix, UAT mapping, schedule, exit metrics, stop rules |
| M1 readiness review | ready for 2026-12-22 | `21-m1-readiness-review.md` — IA status, decisions, blockers, evidence index, agenda, decision record |
| Codebase status review | **snapshot 2026-12-05; addendum 2026-12-12** | `22-codebase-status-review.md` — §1–§8 are the 56-API baseline; **§9 addendum** is current (93 ops; MOD-04/CMP/D-04/OIDC/MOD-07 landed; US-002/003/004 still unbuilt; microservices not extracted) |
| Defect register | **done — 2026-12-12**; all 38 defects + 10 cleanup residuals fixed | `23-defect-register.md` §6–§8; review suite **281 backend tests** |
| D-04 customer-code delivery | **Phases 0–1 done; Phase 2 blocked on PD-11** | `24-d04-customer-code-delivery-scope.md` §9–§10 |
| MOD-04 commercial (full) | **Slices A+B+C done; external gates pending** | `25-mod04-commercial-scope.md` §9–§11; `tests/test_commercial_*`, `test_approval_inbox.py` |
| Workload OIDC/JWKS (ADR-004 step) | **done** (SPIFFE mesh remains future) | `26-oidc-jwks-workload-identity.md` |
| User OIDC (ADR-003) | **Phases 0–2 code done; cutover gates pending** | `27-user-oidc-scope.md` §10–§12; `tests/test_user_oidc.py` |
| MOD-07 finance connector | **Phase 0 done; Phases 1–2 decision-gated** | `28-mod07-finance-connector-scope.md` §9–§10 |
| US-012 service-report PDF | **done** (+Android viewer/signed copy) | `29-us012-service-report-pdf.md`; `tests/test_service_report_pdf.py` |
| US-013 close-job outcomes | **done** (+Android outcome picker) | `30-us013-close-job-outcomes.md`; `tests/test_close_job_outcomes.py` |
| US-002 stock locations & availability | **backend done; client UI + load test open** | `31-us002-stock-locations-availability.md`; migration `0015`; `tests/test_inventory_locations.py` |
| US-003 barcode lookup | **backend done; Android scanner + load test open** | `32-us003-barcode-lookup.md`; migration `0016`; `tests/test_barcode_lookup.py` |
| **Pending-issues living log** | **active — 2026-12-12; false-positive checked** | `pending-issue-dec12.md` — 35 items (8 governance, 10 feature, 5 integration, 8 residual, 4 ops), each with evidence/impact/analysis/solution/exit; 32 confirmed, F-05/F-08 refined, R-06 reclassified (notification coverage gap); log + sequence |
| Stage 9 `US-xxx` story files | done | `stories/US-001…US-018` — 18 self-contained stories; backlog mapping in `15-r1.2-backlog.md` §2.1 |
| Stage 10 test mapping | done | `08-coverage-verification.md` — 19 capabilities, story→test matrix, gates |
| Stage 11 final verification | done — PASS (plan) | `08-coverage-verification.md` — validator 744/0; Overall PASS; delivery blockers listed |
| Local-only fork | done | `D:\Guruji\fieldvisit-ocr-local`; no remotes; all work copied |

## R1.2 implementation status (2026-12-12)

Status is code-level on this tree; "DONE" does not imply external sign-off or production proof.

| Story | Status | Note |
|---|---|---|
| US-001 Part-master commercial fields | **Done** | price/HSN/GST/part/barcode on `materials` (MOD-04 migration) |
| US-002 Stock locations and availability | **Backend done; UI open** | `stock_locations` master + availability API (`31`); Android/dashboard surface and TAC-1 load test remain |
| US-003 Barcode lookup | **Backend done; UI open** | canonical unique barcode + lookup API (`32`); Android scanner/not-found screen and TAC-1 load test remain |
| US-004 Ledger controls (serials, holds, override) | **Open** | no serial fields, `inventory_holds`, or signed override |
| US-005 Quotation creation and GST | **Done** | Slice A; `test_commercial_quotations.py` |
| US-006 Quotation PDF and delivery | **Partial** | PDF + signed link done; email channel `409 DELIVERY_PROVIDER_PENDING` until PD-11 |
| US-007 Quotation status and register | **Done** | register filters/scope/pagination; dashboard `/commercial` |
| US-008 Approval workflow and thresholds | **Done** | Slice C rules/chain + approval inbox |
| US-009 Customer PO capture | **Done** | validation + document attachment |
| US-010 PO approval and parts release | **Done** | per-line releases, cumulative enforcement, inventory guard |
| US-011 Completion gate outstanding | **Partial** | gate has notes/evidence/verification/materials/manager; missing `SERVICE_REPORT`/`REPLACEMENT_PHOTO`/`UNDER_OBSERVATION_FOLLOW_UP` condition codes |
| US-012 Service-report PDF and numbering | **Done** | renderer, lifecycle, download, signed copy, Android viewer |
| US-013 Close job and verification | **Done** | outcomes + manager amendment; per-version PDF retention open |
| US-014 Contract, event and security | **Done (contracts)** | 98 ops, 137 schemas; commercial/ticket event publication still gated |
| US-015 Dashboard and Android surfaces | **Done (delivered scope)** | commercial, approvals, finance export, report/outcome screens |
| US-016 Import dry-run | **Partial** | tooling/validator done; real D-05 extract absent |
| US-017 Reconciliation and cutover | **Blocked** | needs OQ-08 + D-05 data |
| US-018 Quality and security release gates | **Partial** | suites/contracts green; Gate 0 evidence + staging proofs pending |

## ID registry

AS-01…06 · BRD-01…13 · UC-01…10 · WF-01…04 · DAT-01…18 · DG-01…10 · SM-01…03 · CV-01…08 · MOD-01…07 · TRD-01…28 · US-001…18 · REC-01…13

Local study labels outside the skill's allocation space — `GAP-01`…`GAP-15` (gap decisions), `ERP-01`…`ERP-13` (ERPNext module assessments), `CHG-01`…`CHG-16` (change register), `RISK-01`…`RISK-12` and `OQ-ERP-01`…`OQ-ERP-08` — are defined in `04-coverage-gap-analysis.md` and `06-erpnext-feasibility-impact.md`. They are intentionally not listed as skill IDs because they are study-local families, not the BRD/UC/MOD/story spine.

## Next action

1. **Sign OQ-08 (overdue — due 2026-12-11).** It gates MOD-04 finance wording, MOD-07 Phase-1 writes and US-016/017 data cutover. Then close IA-03/04/05 and record the M0 pack as signed.
2. **Run the M1 review (2026-12-22)** from `21-m1-readiness-review.md`: OQ-08/D-06/OQ-ERP-01, Gate 0 re-score, ARB sign-off for ADR-015…021, IA-11 budget/RACI, IA-15 pilot/UAT, then record **proceed / re-baseline / fallback**.
3. **Finish the inventory block:** build US-004 serials/holds/override, then wire US-002/US-003 into Android (availability + barcode scanner/not-found) and dashboard. Measure US-002/US-003 p95 against their thresholds before deciding whether to materialise balances.
4. **External proofs after staging/Gate 0 access:** IA-12 cluster deploy/rollback, IA-13 AWS plan/apply/PR, IA-14 Pod Identity + real S3 round trip.
5. **Integration cutovers (people-gated):** D-04 Phase 2 (PD-11 vendor/DLT, receipt webhook, dashboard manager-issue + #16 flip, UAT-26); MOD-04 D-03 template + finance sign-off + PD-11 email; OIDC IdP tenant/claim/JIT/exchange decisions; SPIFFE/mTLS remains ADR-004 Option A.
6. Do not start service extraction before G1; the 11-stage plan itself remains PASS (validator 744/0).
