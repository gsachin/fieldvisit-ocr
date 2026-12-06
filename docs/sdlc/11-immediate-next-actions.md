> **Lens:** PO + TPO · **Decided by:** PO (priority), TPO (sequencing) · **Inputs:** `10-delivery-plan.md`, `08-microservices-dry-run-report.md`, `09-microservices-architecture.md`, `plan-state.md` · **Engagement:** Brownfield · **Date:** 2026-12-05

# Immediate Next Actions — Next 30 Days

**Rule:** these are the only actions that matter until **M1 (2026-12-22)**. Do not start R1.2 build or service extraction before IA-01…IA-11 are done. If a decision slips, escalate the same day; do not guess.

## 1. Next 5 working days — 2026-12-07 → 2026-12-11

| Done | ID | Action | Owner | Due | Output / acceptance |
|---|---|---|---|---|---|
| [x] | IA-01 | Fix `DR-17` test environment drift | Backend lead | 2026-12-08 | **Done 2026-12-05** — `conftest.py` pins attempts/rate limit; `pytest -q` 180 passed. **Policy value resolved:** signed ADR-013 sets 5 attempts; BR-19/README/LLD/OpenAPI/contracts aligned (`DR-20` closed) |
| [x] | IA-02 | Fix `DR-18` Windows path bug | Platform/Backend | 2026-12-09 | **Done 2026-12-05** — `.as_posix()` in both validators; API/event checks pass on Windows and Linux |
| [ ] | IA-03 | Close **OQ-08** SoR | PO + Finance | 2026-12-11 | Draft matrix in `13-m0-decision-pack.md`; signature still required |
| [ ] | IA-04 | Close **D-06** billing/catalogue funding | Business owner + Finance | 2026-12-11 | Options in `13-m0-decision-pack.md`; signature still required |
| [ ] | IA-05 | Inventory existing ERP/finance estate (**OQ-ERP-01**) | Anita IT/Finance | 2026-12-11 | Questionnaire in `13-m0-decision-pack.md` §3; answers still required |
| [ ] | IA-06 | Book Gate 0 staging deploy + restore drill | SRE + TPO | Book 2026-12-11 | Runbook in `14-gate0-evidence-runbook.md`; cloud execution still required |
| [x] | IA-15 | Draft pilot/UAT plan | QA/PO | 2026-12-11 (draft) | **Drafted 2026-12-05** — `20-ia15-pilot-uat-plan.md`: scope, cohort/device matrix, UAT mapping, schedule, exit metrics, stop rules, approval |

**Status 2026-12-05:** IA-01, IA-02, IA-07, IA-08, IA-09, IA-10 and IA-14 are complete or implemented and verified; IA-14 now also has Pod Identity IAM IaC; IA-13 is sizing/IaC-ready; IA-11 is a draft approval pack; IA-12 is a locally validated spike; IA-15 is a drafted pilot/UAT plan. IA-03/04/05 are drafted for signature in `13-m0-decision-pack.md`; IA-06 is runbook-ready in `14-gate0-evidence-runbook.md`. Signatures, ARB approval, AWS plan/apply, cluster deploy/rollback, real-S3 round trip, pilot approval and cloud execution remain open.

**Daily stand-up (15 min):** IA-03/04/05 decision status, Gate 0 booking, IA-07/08 progress, blockers. TPO owns the log.

## 2. Week of 2026-12-14 → 2026-12-18

| Done | ID | Action | Owner | Due | Output / acceptance |
|---|---|---|---|---|---|
| [ ] | IA-06 | Gate 0 staging + managed-cloud restore evidence | SRE | 2026-12-18 | Staging URL, deploy log, restore report, RPO/RTO evidence |
| [x] | IA-07 | Write platform ADRs | Architect | 2026-12-18 | **Drafted 2026-12-05** — `docs/sdlc/adr/` ADR-015…ADR-021; ARB sign-off pending |
| [x] | IA-08 | Add OpenAPI security schemes to 12 contracts | Architect/Backend | 2026-12-18 | **Done 2026-12-05** — 12/12 contracts declare bearerAuth/serviceKey + global security; snapshot/registry updated; contract CI green |
| [x] | IA-09 | Write `MOD-03` / `MOD-04` / `MOD-05` module docs | BA/TPO | 2026-12-18 | **Done 2026-12-05** — BRD/TRD halves, TRD-01…28, APIs/data/NFRs/acceptance |
| [x] | IA-10 | Create R1.2 backlog with Gherkin ACs | PO/TPO | 2026-12-18 | **Done 2026-12-05** — 18 story cards, estimates, dependencies, traceability in `15-r1.2-backlog.md` |
| [ ] | IA-11 | Approve team, budget and RACI | Business owner | 2026-12-18 | Draft approval pack in `16-team-budget-raci.md`; names/budget/signatures still required |
| [ ] | IA-13 | Size Kafka/MSK + Redis and open IaC PR | SRE/Architect | 2026-12-18 | Sizing/cost/IaC in `18-ia13-msk-redis-sizing.md`; `terraform fmt/validate` PASS. AWS plan/apply and PR still pending (local fork has no remote) |
| [ ] | IA-15 | Approve pilot/UAT plan | QA/PO | 2026-12-18 | Draft in `20-ia15-pilot-uat-plan.md`; PO/QA/Finance signatures still required |

## 3. Week of 2026-12-21 → 2026-12-23 (then holiday freeze)

| Done | ID | Action | Owner | Due | Output / acceptance |
|---|---|---|---|---|---|
| [ ] | IA-06 | Gate 0 re-score | TPO + SRE | 2026-12-22 | Updated `gate0_scorecard.json` / re-entry pack; GO or NO-GO with remediation owner/date |
| [ ] | — | M1 review | PO + TPO + Architect | 2026-12-22 | M1 decision: proceed, re-baseline or fall back |
| [ ] | — | Holiday handover | TPO | 2026-12-23 | One-page status; risks; Jan 4 kickoff agenda |
| [ ] | — | Freeze non-critical changes | TPO | 2026-12-23 | No production changes 12-24 → 01-01 |

## 4. January kickoff — 2027-01-04 → 2027-01-15

| Done | ID | Action | Owner | Due | Output / acceptance |
|---|---|---|---|---|---|
| [ ] | IA-12 | Gateway + service-template spike | Platform | 2027-01-15 | **Local spike PASS** — `17-ia12-service-template-spike.md`: app/outbox/tests, 13-resource Helm chart, 5-resource Istio edge chart, validator/CI. Cluster deploy + rollback still pending |
| [ ] | IA-14 | S3 storage adapter | Backend | 2027-01-15 | **Implemented/tested; IAM IaC ready** — `19-ia14-s3-storage-adapter.md`: adapter, signed URLs, local fallback, 7 tests, 180 total; EKS Pod Identity role/policy/association + add-on in Terraform, `validate` PASS. Real S3 round trip after staging apply pending |
| [ ] | — | R1.2 Sprint 0 | Backend/Android/Dashboard | 2027-01-15 | Schema/API/UI/test design; contract drafts; test data |
| [ ] | — | Platform Phase 0 kickoff | Architect/Platform | 2027-01-15 | Backlog, squads, environments, on-call |
| [ ] | — | Weekly steering starts | PO/TPO | 2027-01-15 | Status pack; risk log; decision queue |

## 5. What is blocked until M1

| Blocked item | Blocked by |
|---|---|
| R1.2 build | IA-03 (SoR), IA-04 (billing), IA-10 (backlog) |
| Service template build | IA-07 (ADRs), IA-11 (team/budget) |
| Kafka/MSK/Redis provisioning | IA-07, IA-13, budget |
| Production microservices cutover | Gate 0 GO (IA-06) and DR-01/02/03/08/14 |
| ERP/finance connector | OQ-08, D-06, OQ-ERP-01 |
| Pilot | IA-15, R1.2 UAT, Gate 0 |

## 6. Escalation and decision rules

| Trigger | Action | Owner | Deadline |
|---|---|---|---|
| IA-03/04 not closed by 2026-12-11 | Escalate to business owner; hold R1.2 build start | PO | 2026-12-11 |
| IA-06 staging not booked by 2026-12-11 | Escalate to Anita IT/cloud owner; platform start may slip | TPO | 2026-12-11 |
| IA-06 evidence not ready by 2026-12-18 | Re-baseline M1; no production commitment | TPO | 2026-12-18 |
| IA-11 budget/team not approved by 2026-12-18 | Fall back to modular monolith for R1.2; defer extraction | Business owner | 2026-12-22 |
| Any blocker unresolved >3 working days | Add to steering; stop dependent work | TPO | Same week |

## 7. Definition of done for the immediate phase

- [ ] `pytest -q` is green with and without a local `.env`.
- [ ] API and event registry checks pass on Windows and Linux.
- [ ] OQ-08, D-06 and OQ-ERP-01 have signed/recorded decisions.
- [ ] Gate 0 has staging + restore evidence and a re-score.
- [ ] Platform ADRs and contract security are approved.
- [ ] MOD-03/04/05 and the R1.2 backlog are ready for Sprint 0.
- [ ] Team, budget and RACI are signed.
- [ ] M1 review records **proceed**, **re-baseline**, or **fallback**.
