> **Lens:** PO + BA + TPO + Architect · **Decided by:** TPO (testability), QA (evidence), PO (accepted gaps) · **Inputs:** `04-coverage-gap-analysis.md`, `05-modularization.md`, `09-microservices-architecture.md`, `15-r1.2-backlog.md`, `stories/US-001…US-018`, existing BRD/HLD/LLD · **Engagement:** Brownfield · **Date:** 2026-12-05

# Coverage Verification — Stage 10 / Stage 11

## 1. Capability coverage (19 rows)

| # | Requested Capability | Addressed In | Owning Lens |
|---|---|---|---|
| 1 | Product Owner lens | `00-product-intent.md` | PO |
| 2 | Business Analysis lens | `04-coverage-gap-analysis.md` | BA |
| 3 | TPO lens | `10-delivery-plan.md` | TPO |
| 4 | Architect lens | `09-microservices-architecture.md` | Architect |
| 5 | Intent description | `00-product-intent.md` | PO |
| 6 | Detailed BRD + Discovery Matrix (13 dimensions) | `01-brd.md`, `04-coverage-gap-analysis.md` | BA |
| 7 | Use cases & workflows + scenario coverage | `02-use-cases-workflows.md` | BA |
| 8 | Data & state analysis (inventory, gaps, lifecycles) | `03-data-state-analysis.md`, `modules/MOD-03-inventory.md`, `modules/MOD-05-completion-reports.md` | BA + TPO |
| 9 | Scalability & capacity analysis | `03-data-state-analysis.md`, `06-architecture.md`, `18-ia13-msk-redis-sizing.md` | Architect |
| 10 | Coverage & gap analysis with iteration loop | `04-coverage-gap-analysis.md` | BA + TPO + PO |
| 11 | Evidence register & classification | `01-brd.md`, `06-erpnext-feasibility-impact.md` | BA |
| 12 | Work modularization | `05-modularization.md` | TPO + Architect |
| 13 | Module architecture flow charts | `modules/MOD-03-inventory.md`, `modules/MOD-04-commercial.md`, `modules/MOD-05-completion-reports.md` | Architect |
| 14 | Overall architecture + orchestration | `06-architecture.md`, `09-microservices-architecture.md` | Architect + TPO |
| 15 | Module BRD and TRD | `modules/MOD-03-inventory.md`, `modules/MOD-04-commercial.md`, `modules/MOD-05-completion-reports.md` | BA / TPO + Architect |
| 16 | User stories with HLD/LLD, self-contained | `stories/US-001-part-master-commercial-fields.md`, `stories/US-018-quality-security-release-gates.md` | PO + Architect |
| 17 | Test & validation mapping (story → tests) | `08-coverage-verification.md`, `15-r1.2-backlog.md` | all |
| 18 | Existing/partial codebase context awareness | `07-brownfield-reconciliation.md`, `08-microservices-dry-run-report.md` | TPO + Architect |
| 19 | Semantic scorecard | `08-coverage-verification.md` | all |

## 2. Story → test mapping

Status meanings: **Implemented** = automated test exists and passes; **Defined** = LLD test scenarios are written but the story is not implemented (M1-gated); **Partial** = some existing coverage, R1.2-specific tests still pending.

| Story | Test focus | Test layers | UAT | Status |
|---|---|---|---|---|
| US-001 | Part validation, unique constraints, effective dates, audit | unit, API integration, migration | UAT-21 | Defined |
| US-002 | Availability projection, ledger reconciliation, location filter | unit, API integration, load (p95 300 ms) | UAT-21 | Defined |
| US-003 | Barcode normalisation, not-found, duplicate, 1 s lookup | unit, API integration, load | UAT-22 | Defined |
| US-004 | Direction matrix, serials, negative/override, hold expiry, replay | unit, integration, concurrency, replay | UAT-08 | Defined |
| US-005 | GST intra/inter/mismatch/HSN, totals, numbering, Draft edit | unit golden, API integration, contract | UAT-23 | Defined |
| US-006 | PDF golden, delivery log, resend, worker failure | PDF snapshot, integration, failure injection | UAT-23 | Defined |
| US-007 | Status transitions, filters, role scope, pagination | API integration, role tests, load | UAT-23 | Defined |
| US-008 | Threshold/sequence/delegation, rule CRUD, audit | unit, API integration, audit | UAT-23 | Defined |
| US-009 | PO fields, PAN/GSTIN, duplicate, mismatch, expired | unit, API integration, document upload | UAT-24 | Defined |
| US-010 | Release approvals/exception/insufficient/replay, event | integration, event contract, compensation | UAT-24 | Defined |
| US-011 | Every gate condition, ready, override, audit | unit evaluator, API integration | UAT-25 | Defined |
| US-012 | Report number, PDF fields, versioning, retry | PDF golden, API integration, concurrency | UAT-25 | Defined |
| US-013 | Code matrix, outcomes, close replay, amendment | unit, API integration, security (no raw code) | UAT-09/10/26 | Defined |
| US-014 | Contract/security/event/consumer checks | registry/contract CI | UAT-23/24/25 | Implemented |
| US-015 | Dashboard role/browser; Android offline replay/conflict | browser smoke, device test, contract parity | UAT-21/22/23/29 | Defined |
| US-016 | Dry-run errors, no partial commit, opening adjustment, resume | unit, integration, load (10k) | UAT-21 | Defined |
| US-017 | Divergence report, rollback drill, no dual write | integration, drill | UAT-21/23 | Defined |
| US-018 | GST/PDF golden, negative/offline replay, PII, DPDP/GPL | CI suites, security/PII scan, load | Pilot gate | Partial |

**Existing automated evidence:** backend **180 tests pass**; API/event contract checks pass; Helm/Terraform/service-template checks pass. R1.2 story tests are **defined but not implemented**; the M1 decision gates implementation.

## 3. Test execution plan

| Layer | Command / tool | When | Current evidence |
|---|---|---|---|
| Backend unit/integration | `pytest -q` in `backend/` | Every PR | 180 passed |
| Contract/security | registry/snapshot/consumer/parity checks | Every PR | PASS |
| GST/PDF golden | story-specific suite | US-005/006/012 | Defined |
| Inventory ledger/replay | story-specific suite | US-002/004/010 | Defined |
| Android offline/device | device matrix + replay harness | US-015 | Defined |
| Dashboard role/browser | Playwright/browser smoke | US-007/015 | Existing smoke; R1.2 pages defined |
| Load/chaos | 2× NFR-10 for 1 hour | US-002/004/010/018 | Not run |
| Security/PII | PII scan, secret scan, role/audit tests | US-013/018 | PII scan PASS; R1.2 cases defined |
| UAT | `20-ia15-pilot-uat-plan.md` | Pilot | Draft |

## 4. Planning Gates

| Gate | Name | Status | Evidence |
|---|---|---|---|
| G1 | Context understood | PASS | `00-product-intent.md` Stage 0 block |
| G2 | Requirements discovered | PASS | `01-brd.md` — Discovery Matrix 13/13; BRD-01…13 |
| G3 | Use cases discovered | PASS | `02-use-cases-workflows.md` — 10 UCs × 14/14 scenarios; 4 WFs |
| G4 | Data/state analysis completed | PASS | `03-data-state-analysis.md` — DAT-01…18, DG-01…10, SM-01…03 |
| G5 | Coverage analysis completed | PASS | `04-coverage-gap-analysis.md` |
| G6 | Gaps resolved/accepted | PASS | `04` GAP-01…15 with decisions |
| G7 | Architecture traceable | PASS | `06-architecture.md` — per-module flows, orchestration, scale; `09` target detail |
| G8 | Stories traceable | PASS | `stories/US-001…018` cite MOD/TRD/BRD |
| G9 | Tests traceable | PASS | 18/18 stories have LLD test scenarios; story→test matrix in §2 |
| G10 | Final semantic validation PASS | PASS | Validator **744 passed, 0 failed**; scorecard PASS |

## 5. Semantic Scorecard

| Category | Covered / Total | % |
|---|---|---:|
| Requirements coverage | 13/13 BRD requirements | 100% |
| Use-case coverage | 10/10 UCs with 14/14 scenario rows | 100% |
| Workflow coverage | 4/4 WFs with failure drill + partial matrix | 100% |
| Actor coverage | 8/8 actors | 100% |
| Data coverage | 18/18 DAT; 10/10 DG decisions | 100% |
| Failure coverage | 3/3 SM with failure/recovery transitions | 100% |
| Scale coverage | 9/9 module scale rows with bottleneck/degradation | 100% |
| Story coverage | 18/18 stories trace to MOD/TRD/BRD | 100% |
| Test coverage (story→test mapping) | 18/18 stories mapped | 100% |
| Traceability | 744/744 validator checks | 100% |

**Overall:** PASS — the 11-stage planning tree is complete and traceable.

**Delivery note (outside plan quality):** R1.2 implementation and test execution are **M1-gated** (0/18 story suites implemented); Gate 0, M1, IA-12 cluster proof, IA-13 AWS plan/apply and IA-14 staging apply/real-S3 round trip remain delivery blockers. A plan PASS is not a production-readiness claim.

## 6. Delivery blockers (not plan-quality gaps)

| Blocker | Why it blocks delivery | Resolution |
|---|---|---|
| R1.2 tests not implemented | Test execution 0/18 | Implement stories after M1; run the matrix in §2 |
| Gate 0/M1 pending | Production/pilot blocked | Close `14-gate0-evidence-runbook.md` and `21-m1-readiness-review.md` |
| IA-12 cluster proof pending | Service template not deployed/rolled back in a cluster | Execute after Gate 0 staging access |
| IA-13 AWS plan/apply pending | Event/cache not provisioned | Run plan/apply after budget/AWS access |
| IA-14 staging apply/round trip pending | Adapter not proven against real S3; Pod Identity IaC not applied | Apply staging; run upload→read→signed URL→delete and attach evidence |

## 7. Verification commands and results

| Check | Result |
|---|---|
| Artifact validator | **744 passed, 0 failed** |
| Backend tests | **180 passed** |
| Contract/security checks | PASS — 12 services, 22 event families |
| Helm lint (platform/template/edge) | PASS |
| Terraform fmt/validate | PASS |
| Service-template tests | 7 passed |
| PII/secret scan | PASS |
| Story files | 18/18 present, each with Gherkin/HLD/LLD/traceability |
| Planning tree | `01`–`08` + modules + stories complete; `09`/ADR/plan artifacts consistent |

## 8. Stage 11 disposition

**Plan quality: PASS.** The 11-stage planning tree is complete, traceable and structurally valid (744/744 checks). The R1.2 plan is story-complete and test-mapped; all 19 capabilities are addressed in real files.

**Delivery readiness: NOT PRODUCTION-READY.** Implementation/test execution, Gate 0, M1 and IA-12/13/14 proofs remain open. DR-20 is resolved (ADR-013 sets 5 attempts; artifacts aligned). The plan PASS does not authorize production, pilot or a microservices cutover; those remain gated by `21-m1-readiness-review.md` and Gate 0.
