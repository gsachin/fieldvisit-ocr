> **Lens:** PO + TPO · **Decided by:** PO (scope/budget), TPO (readiness), Architect (ADRs), Business owner (funding) · **Inputs:** `10-delivery-plan.md`, `11-immediate-next-actions.md`, `13-m0-decision-pack.md`, `14-gate0-evidence-runbook.md`, `16-team-budget-raci.md`, `20-ia15-pilot-uat-plan.md`, `plan-state.md` · **M1 date:** **2026-12-22** · **Status:** READY FOR REVIEW — OQ-08/OQ-ERP-01 recorded 2026-12-13; Gate 0, ADRs, budget and pilot plan still open

# M1 Readiness Review — Proceed / Re-baseline / Fallback

## 1. Purpose

M1 is the gate between planning and the 2027-01-04 start. It answers four questions:

1. Are the M0 business decisions signed (OQ-08, D-06, OQ-ERP-01)?
2. Is Gate 0 GO, or is production still blocked?
3. Are the platform ADRs, team, budget, RACI and pilot plan approved?
4. Do we **proceed**, **re-baseline** or **fall back** to the modular monolith for R1.2?

**M1 is not a production-release gate.** Even with M1 GO, production microservices and the pilot remain gated by Gate 0 and the open IA-12/13/14 proofs.

## 2. Immediate-action status

| IA | Status | Evidence | Remaining human/infra action |
|---|---|---|---|
| IA-01 test hermeticity | **Done** | `conftest.py`; **316** backend tests pass without `.env` (2026-12-13, see §2.1) | None |
| IA-02 Windows path bug | **Done** | `.as_posix()` validators; checks pass Windows/Linux | None |
| IA-03 OQ-08 SoR | **Done 2026-12-13** | `13-m0-decision-pack.md` §1/§4 — Option A signed | None; ERP scope still bounded by D-06 |
| IA-04 D-06 billing | **Done 2026-11-27** | `architecture/decision_log.json` D-06 | None; billing stays out |
| IA-05 OQ-ERP-01 estate | **Answered 2026-12-13** | `13-m0-decision-pack.md` §3 — ERPNext | Version/modules/API/auth/sandbox/hosting/GSP inputs |
| IA-06 Gate 0 evidence | **Runbook ready** | `14-gate0-evidence-runbook.md` | Cloud execution + re-score |
| IA-07 platform ADRs | **Proposed** | `docs/sdlc/adr/` ADR-015…021 | ARB sign-off |
| IA-08 OpenAPI security | **Done** | 12/12 contracts, snapshot/registry, tests | None |
| IA-09 module docs | **Done** | `modules/MOD-03…05`, TRD-01…28 | M1 approval |
| IA-10 R1.2 backlog | **Done** | `15-r1.2-backlog.md`, 18 stories | M1 approval |
| IA-11 team/budget/RACI | **Draft** | `16-team-budget-raci.md` | Business owner + Finance signature |
| IA-12 service template/gateway | **Local PASS** | `17-ia12-service-template-spike.md`; Helm/validator/tests | Cluster deploy + rollback |
| IA-13 MSK/Redis IaC | **Sizing/IaC ready** | `18-ia13-msk-redis-sizing.md`; terraform validate | AWS plan/apply + PR |
| IA-14 S3 adapter | **Implemented/tested; IAM IaC ready** | `19-ia14-s3-storage-adapter.md`; suite-wide **316** backend + **133** script tests (2026-12-13, see §2.1); `terraform validate` PASS | Apply Pod Identity + real S3 round trip |
| IA-15 pilot/UAT plan | **Draft** | `20-ia15-pilot-uat-plan.md` | PO/QA/Finance/Security approval |

### 2.1 Test and API counts — dated evidence (O-03)

Measured on this tree on **2026-12-13** (HEAD `ffb9912` + working-tree slices T2–T12), repo-local `backend/.venv`:

| Check | Command | Result |
|---|---|---|
| Backend suite | `backend\.venv\Scripts\python.exe -m pytest tests -q` (cwd `backend/`) | **316 passed**, 4 pre-existing SQLAlchemy `utcnow` deprecation warnings, 101 s |
| Script suite | `backend\.venv\Scripts\python.exe -m pytest scripts/tests -q` (cwd root) | **133 passed**, 2.8 s |
| OpenAPI contract | `backend\.venv\Scripts\python.exe scripts/check_openapi_contract.py --strict` | **PASS** — 83 paths / 102 operations / 142 schemas, 0 breaking / 0 additive, exit 0 |
| Dashboard | `npm run typecheck` / `npm test` / `npm run lint` | typecheck + lint clean; vitest **21 passed** |
| Android | `gradlew.bat :app:testDebugUnitTest` | **58 tests**, BUILD SUCCESSFUL |

Superseded figures previously cited in this table (**147**, **180**) were drafting-time snapshots of the same suite (`08-microservices-dry-run-report.md`, `08-coverage-verification.md`, `23-defect-register.md`); they are left in those historical documents, not this pack. `plan-state.md` carries the same refreshed counts as the pack manifest.

These figures are a **point-in-time capture** for T13. The maintained counts are generated: see `plan-state.md` § *Live counts* and `22-codebase-status-review.md` § 9.1, refreshed by `scripts/update_doc_counts.py --write` and verified in CI (`--check`). The script-suite number here predates T14's generator tests, which is why the generated block is larger.

## 3. Decisions required at M1

| Decision | Owner | Evidence needed | If not decided |
|---|---|---|---|
| **OQ-08** system of record | PO + Finance | **Signed 2026-12-13 — Option A** (`13-m0-decision-pack.md` §4) | ERP scope remains bounded by D-06 |
| **D-06** billing/catalogue funding | Business owner + Finance | **Signed 2026-11-27 — Option A; billing out** (`architecture/decision_log.json`) | ERP-CONN deferred while billing is out |
| **OQ-ERP-01** finance estate | Anita IT/Finance | **Answered 2026-12-13 — ERPNext**; remaining questionnaire inputs for ERP-CONN | Target known; no code until billing is funded |
| **ADR-015…021** | ARB | Signed/conditional ADRs | Platform foundation cannot start |
| **Team/budget/RACI** | Business owner | Signed `16-team-budget-raci.md` | No funding gate → fallback |
| **Pilot/UAT plan** | PO/QA/Finance/Security | Signed `20-ia15-pilot-uat-plan.md` | Pilot not scheduled |
| **M1 outcome** | PO + TPO | This pack + Gate 0 | No 2027-01-04 start |

## 4. Gate 0 status and M1 outcomes

Current: **60% — NO-GO**; re-entry **NOT READY** (3 met, 2 open). The open critical item is staging deploy + managed-cloud restore; the re-score follows.

| M1 outcome | Conditions | Consequence |
|---|---|---|
| **GO** | All M0 decisions signed, Gate 0 GO, ADRs approved, budget/team signed, pilot plan approved | 2027-01-04 platform foundation + R1.2 Sprint 0 start |
| **CONDITIONAL GO** | Decisions/ADRs signed but Gate 0 still open | Sandbox platform spike + R1.2 build may start; production/pilot remain blocked |
| **RE-BASELINE** | A decision, budget or Gate 0 evidence slips | New dates; no production commitment; retain the evidence |
| **FALLBACK** | Budget/team not approved or platform not viable | R1.2 continues on the modular monolith; extraction deferred; ERPNext verdict unchanged |

**Recommendation:** aim for **CONDITIONAL GO** unless Gate 0 closes by 2026-12-22. Conditional GO keeps R1.2 moving without pretending production is ready.

## 5. Open blockers

| ID | Blocker | Owner | Due | Impact |
|---|---|---|---|---|
| B-01 | ~~OQ-08/D-06/OQ-ERP-01 unsigned~~ — **resolved 2026-12-13** (OQ-08 A; OQ-ERP-01 ERPNext; D-06 A signed 2026-11-27) | PO/Finance/IT | 2026-12-13 | No M0 blocker; billing remains out of committed scope |
| B-02 | Gate 0 staging/restore/re-score open | SRE/TPO | 2026-12-18 → 12-22 | Production/pilot blocked |
| B-03 | ADRs not ARB-approved | Architect | 2026-12-18 | Platform foundation blocked |
| B-04 | Team/budget/RACI not signed | Business owner | 2026-12-18 | No start; fallback |
| B-05 | Pilot/UAT plan not approved | PO/QA/Finance | 2026-12-18 | Pilot cannot be scheduled |
| B-06 | IA-12 cluster deploy/rollback | Platform/SRE | after Gate 0 | Service template unproven in cluster |
| B-07 | IA-13 AWS plan/apply/PR | SRE/Architect | after AWS access | Event/cache not provisioned |
| B-08 | IA-14 Pod Identity apply + real S3 round trip | Backend/SRE | after staging | IAM IaC ready; adapter not production-proven |

## 6. Evidence index

| Area | Artifact |
|---|---|
| Intent/decisions | `00-product-intent.md`, `13-m0-decision-pack.md` |
| Coverage/gaps | `04-coverage-gap-analysis.md` |
| Modules | `05-modularization.md`, `modules/MOD-03…05` |
| ERPNext | `06-erpnext-feasibility-impact.md` |
| Reconciliation | `07-brownfield-reconciliation.md` |
| Dry run | `08-microservices-dry-run-report.md`, `docs/sdlc/dry-run/` |
| Target architecture | `09-microservices-architecture.md` |
| Delivery plan/WBS | `10-delivery-plan.md`, `12-work-breakdown.csv` |
| Gate 0/runbook | `14-gate0-evidence-runbook.md`, `architecture/gate0_*.json` |
| ADRs | `docs/sdlc/adr/` |
| R1.2 backlog | `15-r1.2-backlog.md` |
| Team/budget/RACI | `16-team-budget-raci.md` |
| IA-12/13/14/15 | `17-…`, `18-…`, `19-…`, `20-…` |
| Manifest | `plan-state.md` |

## 7. M1 agenda (120 minutes)

| Time | Item | Owner | Output |
|---:|---|---|---|
| 0–10 | Status and evidence index | TPO | Confirm pack |
| 10–30 | OQ-08/D-06/OQ-ERP-01 | PO/Finance/IT | Confirm recorded decisions; billing remains out |
| 30–50 | Gate 0 evidence and re-score | SRE/TPO | GO / NO-GO with remediation |
| 50–70 | ADRs 015–021 | Architect/ARB | Approved/conditional |
| 70–90 | Team, budget, RACI | Business owner/Finance | Signed or fallback |
| 90–105 | Pilot/UAT plan | QA/PO | Approved or dated revision |
| 105–120 | M1 outcome | PO/TPO | Proceed / conditional / re-baseline / fallback |

## 8. M1 decision record (to be completed)

| Item | Decision | Owner | Date | Conditions |
|---|---|---|---|---|
| OQ-08 | Option A — Anita operational SoR; external finance SoR | PO + Finance | 2026-12-13 | Delegated attestation `chat-attestation-2026-12-13-mm` |
| D-06 | Option A — catalogue only; billing out of committed scope | Business owner + Finance | 2026-11-27 | See `architecture/decision_log.json` |
| OQ-ERP-01 | ERPNext | Anita IT/Finance | 2026-12-13 | Remaining questionnaire inputs for ERP-CONN |
| ADR-015…021 | | | | |
| Team/budget/RACI | | | | |
| Pilot/UAT plan | | | | |
| **M1 outcome** | ☐ GO ☐ CONDITIONAL GO ☐ RE-BASELINE ☐ FALLBACK | | | |

## 9. After M1

- **GO / CONDITIONAL:** start 2027-01-04 platform foundation and R1.2 Sprint 0; expand `15-r1.2-backlog.md` into Stage 9 `US-xxx` story files; close IA-12/13/14 proofs as staging access arrives.
- **RE-BASELINE:** update `10-delivery-plan.md` dates and re-issue this pack.
- **FALLBACK:** keep R1.2 on the modular monolith; defer extraction; retain the microservices/ERPNext evidence for a later decision.
