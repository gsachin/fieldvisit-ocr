---
title: "Phase 0 Plan and Estimates"
subtitle: "Anita Field Service Platform — four-week foundation before R1.1"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Phase 0 work breakdown, team, estimates, exit criteria and handoff"
keywords: "Phase 0, foundation, architecture, contracts, security, estimates, field service"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-11-P0 |
| Document version | 1.0 |
| Status | For delivery approval |
| Date | 26 November 2026 |
| Duration | 4 weeks / 20 working days |
| Team | 8 FTE / 160 person-days |
| Owner | Architect / Delivery Lead |
| Gate | Gate 0 — foundation |
| Related | [WIP Tracker](07_Delivery_WIP_Tracker_v1.0.md), [ADR Pack](08_Production_Decision_ADR_Pack_v1.0.md), [Delivery Backlog](10_Delivery_Backlog_v1.0.md) |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | Business Analysis / Product Owner | Initial Phase 0 WBS, estimates, RACI, gate and handoff |

---

# 1. Purpose

Phase 0 makes the build **safe to start**. It does not build field-service features. It resolves the decisions, contracts, architecture boundaries, security controls, data migration and delivery pipeline that every R1.1 line item depends on.

## 1.1 Objectives

1. Sign the production and business decisions that block design.
2. Freeze API and event contracts for the first-cut services.
3. Prove the module boundaries in backend, Android and dashboard with CI checks.
4. Approve the threat model, DPIA and evidence-security controls.
5. Prove the identifier and master-data migration on production-like data.
6. Stand up environments, CI/CD, observability, backup and incident runbooks.
7. Turn the 149-item backlog into an executable sprint 0 and release plan.

## 1.2 Non-goals

- No ticket, completion, quotation, inventory or dashboard feature build.
- No microservice extraction beyond scaffolding and boundary tests.
- No production data migration.
- No pilot or UAT execution.
- No website/catalogue or billing work.
- No new requirements; scope enters BRD v2.2 first.

**Rule:** if a Phase 0 task starts building a feature, stop and move it to the relevant release.

---

# 2. Duration, team and estimate

## 2.1 Team topology

| Role | FTE | Phase 0 focus |
|---|---:|---|
| Architect / Tech Lead | 1.0 | Boundaries, contracts, SoR, gate |
| Backend engineers | 2.0 | API/event contracts, contract tests, import and security spikes |
| Android engineer | 1.0 | Module scaffold, secure session, offline spike |
| Frontend engineer | 1.0 | Layer boundaries, BFF/session, validation/test baseline |
| DevOps / SRE | 1.0 | IaC, CI/CD, observability, backup/restore, runbooks |
| QA automation | 0.75 | Contract tests, test baseline, pilot plan |
| Security engineer | 0.5 | Threat model, DPIA, AV/CDR, secrets, code controls |
| Business analyst / Product Owner | 0.75 | Decisions, backlog, RACI, UAT calendar |
| **Total** | **8.0** | **160 person-days over 4 weeks** |

Design is covered by the frontend engineer and Product Owner in Phase 0; a full-time designer joins for R1.1.

## 2.2 Estimate

| Measure | Value |
|---|---:|
| Calendar duration | 4 weeks |
| Available person-days | 160 |
| Planned person-days | 160 |
| Contingency | Included in task estimates, not added again |
| Confidence | ±30% until ADRs and D-01/D-02/D-04/D-07 are signed |

Phase 0 is about **33% of the 490 committed build days**. That is deliberate: the foundation prevents rework in identifier, security, events, migration and release automation, where defects are most expensive.

---

# 3. Work breakdown and estimates

| ID | Task | Output / evidence | Owner | Days | Depends on |
|---|---|---|---:|---:|---|
| P0-01 | ADR sign-off and decision log | 14 ADRs dispositioned; decision register | Architect / PO | 6 | W1-05 |
| P0-02 | API contract baseline and registry | OpenAPI per first-cut service; lint/diff in CI | Backend lead | 8 | P0-01 |
| P0-03 | Event catalogue and schema registry | 22-event matrix; CloudEvents envelope; compatibility policy | Backend | 6 | P0-02 |
| P0-04 | Service boundary and module map | 9-deployable cut; data ownership; dependency rules | Architect | 5 | P0-02 |
| P0-05 | CI module-boundary checks | Backend, Android and dashboard boundary tests | DevOps | 5 | P0-04 |
| P0-06 | Contract test harness | Consumer-driven tests; fail on breaking change | QA / Backend | 6 | P0-02 |
| P0-07 | Observability baseline | OTel traces/metrics/logs; dashboards; request ID | SRE | 5 | P0-04 |
| P0-08 | Android module scaffold | `:app`, `:core:*`, `:feature:*`; allowed edges | Android lead | 8 | P0-04 |
| P0-09 | Android secure session, endpoint and pinning | Encrypted store; 401 policy; certificate pins | Android / Security | 6 | P0-08 |
| P0-10 | Android offline action-graph spike | Queue, dependency graph, replay, conflict demo | Android lead | 8 | P0-08 |
| P0-11 | Dashboard layer boundaries | Features → application/domain/ui; composition root | Frontend lead | 4 | P0-04 |
| P0-12 | Dashboard session and BFF spec | Workload identity; cookie/session; CSRF; actor scope | Frontend / Security | 5 | P0-11 |
| P0-13 | Dashboard validation and test baseline | ESLint, Zod, Vitest, Playwright, axe in CI | Frontend / QA | 6 | P0-11 |
| P0-14 | Threat model | STRIDE; trust boundaries; abuse cases; risk register | Security | 6 | P0-02 |
| P0-15 | DPIA and DPDP assessment | Purpose, minimisation, retention, DSR, subprocessors | Security / Legal | 6 | P0-14 |
| P0-16 | AV/CDR pipeline design and spike | Quarantine, scan, clean, reject, audit | Security / Backend | 6 | P0-14 |
| P0-17 | PII log and repository scan | Pre-commit and CI checks; no customer data | Security / DevOps | 3 | P0-14 |
| P0-18 | Secrets and KMS design | Rotation; HMAC key ID; production static-key guard | Security / SRE | 4 | P0-14 |
| P0-19 | Verification-code control design | Hash, TTL, attempts, rate limits, audit, delivery receipt | Security / Backend | 4 | P0-14 |
| P0-20 | System-of-record and migration matrix | Every table owned; rollback per migration step | Architect / Data | 6 | P0-02 |
| P0-21 | Master-data templates | Centres, equipment, materials, prices, opening stock | Data / BA | 6 | P0-20 |
| P0-22 | Import dry run on production-like data | Error report; reconciliation; timing; rollback | Data / Backend | 6 | P0-21 |
| P0-23 | Infrastructure as code and environments | Dev, test, staging, prod; India region | SRE | 8 | P0-04 |
| P0-24 | CI/CD pipeline and gates | Build, test, scan, sign, deploy, rollback | SRE | 8 | P0-23 |
| P0-25 | SLO and alert baseline | Per-service SLI/SLO; error-budget alerts | SRE | 4 | P0-07 |
| P0-26 | Backup and restore test | PITR; object storage; evidence; timing | SRE / DBA | 4 | P0-23 |
| P0-27 | Incident and DR runbooks | Severity, escalation, failover, comms | SRE / Security | 4 | P0-26 |
| P0-28 | Phase 0 gate review | Scorecard, evidence pack, go/no-go | PO / Architect | 2 | All P0 |
| P0-29 | Backlog, RACI and risk register | One owner per risk; review cadence | PO | 2 | W3-05 |
| P0-30 | Pilot plan and device matrix | 10 engineers; devices; exit metrics | QA / Android | 3 | P0-08 |
| **Total** | | | | **160** | |

## 3.1 Four-week schedule

| Week | Focus | Exit evidence |
|---|---|---|
| **Week 1** | Decisions, contracts, boundaries, threat model start, environments start | ADRs dispositioned; API/event drafts; boundary map; threat model v0.1 |
| **Week 2** | Module scaffolds, contract tests, DPIA, AV/CDR, SoR matrix, master-data templates | CI boundary checks; contract harness; DPIA draft; data templates |
| **Week 3** | Offline spike, dashboard baseline, import dry run, IaC, CI/CD, observability | Dry-run reconciliation; pipeline; dashboards; restore test |
| **Week 4** | SLOs, runbooks, pilot plan, scorecard, gate review | Gate 0 evidence pack; go/no-go |

## 3.2 Critical path inside Phase 0

**P0-01 → P0-02 → P0-04 → P0-05/P0-08/P0-11 → P0-09/P0-10/P0-13 → P0-28.**

Security work (P0-14 → P0-15/P0-16/P0-18/P0-19) runs in parallel but must finish before Gate 0. Data work (P0-20 → P0-21 → P0-22) is the second critical path; a late extract delays R1.1.

---

# 4. RACI

| Workstream | Product Owner | Architect | Security | SRE | QA | Client |
|---|---|---|---|---|---|---|
| Decisions and scope | **A/R** | C | C | I | I | **A** for D-01–D-08 |
| API/event contracts | C | **A** | C | I | R | I |
| Backend boundaries | I | **A** | C | C | R | I |
| Android foundations | I | A | C | I | R | I |
| Dashboard foundations | I | A | C | I | R | I |
| Threat model/DPIA | C | C | **A/R** | I | C | **A** for policy |
| Data migration | C | **A** | C | R | R | **A** for data |
| Environments/CI/CD | I | C | C | **A/R** | C | I |
| Gate 0 | **A** | **R** | R | R | R | C |

**R** = responsible, **A** = accountable, **C** = consulted, **I** = informed.

---

# 5. Gate 0 exit criteria

Gate 0 passes only when all ten criteria are met. A red critical item blocks R1.1.

| # | Criterion | Evidence | Threshold |
|---:|---|---|---|
| 1 | Production decisions dispositioned | ADR sign-off record | PD-01–PD-14; no critical item deferred without owner/date |
| 2 | Business decisions signed | Doc 09 sign-off | D-01, D-02, D-04, D-07 signed; D-03 signed or dated |
| 3 | API and event contracts frozen | Registry, CI diff, contract tests | 9 service contracts; 22 events; breaking-change gate |
| 4 | Module boundaries enforced | CI architecture tests | Zero violations; build fails on a forbidden edge |
| 5 | Security/privacy controls approved | Threat model, DPIA, AV/CDR design, PII scan, secrets design | No open critical/high risk without treatment |
| 6 | Migration plan proven | SoR matrix, templates, dry-run report | Reconciliation ≤0.5%; rollback tested |
| 7 | Environments and delivery ready | IaC, CI/CD, observability, backup/restore | Staging deploy and restore successful |
| 8 | Client foundations demonstrated | Android session/offline demo; dashboard shell/test baseline | Demo accepted; no feature scope |
| 9 | Backlog and governance ready | Issue tracker, RACI, risk register, pilot plan | 149 items imported; one owner per risk |
| 10 | Gate scorecard | Signed go/no-go | ≥90%; no red critical |

## 5.1 Gate 0 scorecard

| Area | Weight | Evidence | Pass condition |
|---|---:|---|---|
| Decisions | 15% | ADR and Doc 09 sign-off | All critical decisions signed |
| Contracts | 15% | OpenAPI, event registry, contract tests | Frozen and tested |
| Architecture | 15% | Boundary map, CI checks | Zero violations |
| Security/privacy | 20% | Threat model, DPIA, AV/CDR, secrets, code controls | Approved; no open critical |
| Data | 10% | SoR, templates, dry run | Reconciled; rollback proven |
| Delivery | 15% | IaC, CI/CD, observability, backup | Staging and restore pass |
| Governance | 10% | Backlog, RACI, risk, pilot plan | Complete |

**Go/no-go:** ≥90% and no red critical = go. 75–89% = conditional go with a dated remediation owner. Below 75% or any red critical = no-go.

---

# 6. Phase 0 risks

| Risk | Likelihood | Impact | Mitigation | Owner |
|---|---|---|---|---|
| Decision delay blocks design | High | High | Decision deadlines; escalate at ARB; start only unblocked tasks | PO |
| Production-like data unavailable | Medium | High | Request extract in week 1; use anonymised sample; dry-run early | Data |
| Environment/procurement delay | Medium | High | Start IaC and provider requests in week 1; use a temporary sandbox | SRE |
| Security review bottleneck | Medium | High | Threat model in week 1; book security review dates; parallel DPIA | Security |
| Scope creep into feature build | High | Medium | Non-goals; change control; Gate 0 review | PO |
| Key-person dependency | Medium | Medium | Pair on contracts, Android scaffold and IaC | Architect |
| Provider onboarding late | Medium | Medium | Start DPA/residency review in week 1; keep adapters pluggable | IT |
| Estimate optimism | Medium | Medium | Re-estimate at week 2; protect contingency | Delivery Lead |

---

# 7. Handoff to R1.1

R1.1 starts only after Gate 0. The handoff pack contains:

1. Signed ADRs and business decisions.
2. Frozen API/event contracts and contract-test harness.
3. Module map and CI boundary checks.
4. Threat model, DPIA, AV/CDR, secrets and verification-code designs.
5. SoR/migration matrix, master-data templates and dry-run report.
6. Environments, CI/CD, observability, backup and incident runbooks.
7. Imported 149-item backlog with owners and release gates.
8. Pilot plan, device matrix and UAT calendar.

**First R1.1 sprint:** identifier model and migration (R11-01), ticket types and creation paths (R11-02), assignment/job status (R11-03), observations (R11-04), session/service identity (R11-08), and offline queue (R11-07) — only where the decision is signed.

---

# 8. Cost and assumptions

- Phase 0 is **160 person-days** plus cloud sandbox, provider sandbox and tooling costs.
- Rates are not stated in this document; the vendor supplies a blended rate.
- Client effort is additional: decision owners, data extract, UAT calendar and SME reviews.
- The estimate assumes the client provides a production-like data extract by week 1 and decision owners attend the workshop by week 2.
- Phase 0 does not include penetration testing, load testing at production scale, or procurement lead time.
- A second Phase 0 cycle is not planned; if Gate 0 is not met, the remediation is scoped separately and R1.1 slips by the same duration.

---

# 9. Definition of Done for Phase 0

- All 30 tasks are `Done` with evidence in the WIP tracker.
- Gate 0 scorecard is signed.
- The WIP tracker snapshot is updated.
- The R1.1 sprint 0 is baselined with named owners.
- No feature code, customer data or unredacted evidence is in the repository.
- The next review date and remediation owners are recorded.
