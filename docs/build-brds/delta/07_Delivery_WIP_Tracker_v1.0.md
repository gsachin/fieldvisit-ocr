---
title: "Delivery WIP Tracker"
subtitle: "Anita Field Service Platform — living execution status, todos and discoveries"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Work-in-progress control for the Anita Medical build programme"
keywords: "WIP, delivery tracker, status, decisions, risks, field service"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-07-WIP |
| Document version | 1.0 |
| Status | **Living document — update every working day** |
| Date | 26 November 2026 |
| Baseline commit | `24a74bc` — delta and control-book pack |
| Owner | Product Owner / Delivery Lead |
| Update cadence | Daily during build; weekly at the Architecture Review Board |
| Source of truth | This document for workstream tasks; Doc 10 for the 149 line items |

## Version history

| Version | Date | Change |
|---|---|---|
| 1.0 | 26 Nov 2026 | Created; baseline committed; ADR, decision, backlog and Phase 0 artifacts added; 36 discoveries registered; task count expanded to 108 after technical, security, estimate, kickoff, observability, module-scaffold, secure-session, offline-spike, dashboard-layer, BFF and parked follow-up work |

---

# 1. How to use this tracker

1. **Every todo lives here.** A task is either `Done`, `Todo`, `Blocked`, `Ongoing`, `In progress` or `Parked`. Parked tasks are external blockers, listed at the end of this document and excluded from the active WIP count.
2. **One owner per task.** The owner is a role, not a committee. The Product Owner is accountable for the release.
3. **Done needs evidence.** A task is `Done` only when the evidence column names the document, commit, test or signed decision.
4. **Blocked is explicit.** The blocker is named in the status. A blocked task is not “in progress” and is not counted as delivery progress.
5. **WIP limit: three in-progress tasks per workstream.** Exceeding it is a signal to finish or stop starting.
6. **Discoveries are first-class.** A new item gets a `DISC-###` ID. If it changes scope, it enters BRD v2.2/build BRD first; it does not silently expand a line item.
7. **The 149 line items are not duplicated here.** Their execution status lives in [Doc 10 — Delivery Backlog](10_Delivery_Backlog_v1.0.md) §4; this tracker rolls them up and controls the workstreams.

## 1.1 Status model

| Status | Meaning |
|---|---|
| **Done** | Complete; evidence linked |
| **Todo** | Ready for planning; dependencies may still gate start |
| **In progress** | Actively being worked; WIP limit applies |
| **Blocked (reason)** | Cannot start or finish until the named decision or dependency is resolved |
| **Ongoing** | Standing governance activity; reviewed weekly, never “finished” |
| **Parked (external)** | Waiting on a client, legal or stakeholder action; listed in §9, not counted in the active WIP |
| **Parked (follow-up)** | Deferred internal work with a named trigger; listed in §10, not counted in the active WIP |

---

# 2. Snapshot

| Measure | Value |
|---|---|
| Baseline commit | `24a74bc` |
| Current HEAD | Local Docker dev stack committed locally — no push |
| Working tree | Clean after the local dev stack commit |
| Last completed | P0-01 — ADR sign-off and decision log |
| Next task | Staging deploy and managed restore; then re-score and re-run Gate 0 |
| Last verification | 27 Nov 2026 at P0-30: 10 engineers; 5 devices; 200 tickets; 9 exit metrics; 5 pilot-plan tests pass; pilot execution remains pending |
| Code audit | Doc 45 at `1d3e7f0`: 28/31 Phase 0 rows Done, 14 code-verified, 14 design/spike/scaffold/baseline, 3 open; Gate 0 NO-GO |
| Contract baseline | P0-02: 12 service contracts, 56/56 operations partitioned; 12 frozen; 12 tests |
| Event baseline | P0-03: 22 event families, 23 CloudEvents type names, 23 schemas; 22 frozen; 15 tests |
| Re-entry pack | Doc 51: 3 met, 0 partial, 2 open; NOT READY, NO-GO; blocker staging |
| Local dev stack | Doc 52: Docker Desktop PostgreSQL 16 + backend + dashboard; 3/3 healthy; 3 centres, 3 tickets, 5 inventory movements, 2 pending queues; API + browser smoke pass |
| Decision log | P0-01: 14/14 ADRs + 8/8 business decisions signed; D-06 catalogue-only (R2 attestation); PD/BUSINESS-SIGNOFF closed; 12 tests |
| Planning artifacts | Docs 07–52 created; DOCX present for Docs 00–52; index and README links current |
| Build work started | **Sprint 0 design/contract work started; no feature code** |
| Business decisions signed | **8 of 8** (all conditional; D-06 catalogue-only) |
| Production decisions signed | **14 of 14** (PD-01–PD-14, conditional) |
| Phase 0 gate | **NO-GO — point-in-time 60%; one critical blocker open (staging)** |
| WBS tasks | **108** |
| Done / In progress / Ongoing / Blocked / Todo / Parked | **55 / 0 / 3 / 18 / 18 / 14** |
| Delivery line items | **149** — 28 retained, 58 todo, 63 blocked |
| Estimate | **598 baseline / 638 reviewed dev-days**; **490 baseline / 530 reviewed committed** (R1.1–R2), **108 optional**; **965 P50 / 1,110 P80** programme |

**Handoff:** P0-30 evidence is complete in Doc 44. P0-01 is complete in Doc 48: all 14 production ADRs and all eight business decisions are conditionally accepted; D-06 was re-decided as catalogue-only, with billing excluded under ADR-014. PD-SIGNOFF and BUSINESS-SIGNOFF are closed. P0-02 and P0-03 are complete in Docs 49 and 50: all 12 service contracts and all 22 event families are frozen. Doc 52 records a working Docker Desktop stack (PostgreSQL 16, backend, dashboard) with API and browser smoke passing; it is local evidence, not staging. The Gate 0 re-entry pack is Doc 51 and `architecture/gate0_reentry.json`: **NOT READY** (3 met, 0 partial, 2 open; decision NO-GO). The remaining blocker is staging plus managed restore; no re-entry score exists yet. P0-28 is NO-GO at its point-in-time 60%. Do not start R1.1 feature work until Gate 0 re-entry is green.

**Read this correctly:** the planning baseline and all 30 Phase 0 tasks now have a recorded execution state, with P0-30 evidenced as a pilot plan rather than a pilot run. Feature code remains bounded to Sprint 0 spikes and controls. Gate 0 remains NO-GO until the external decisions and staging evidence close. Nine external blockers are parked at §9 and five follow-ups at §10 so they do not mask Sprint 0 progress.

---

# 3. Workstream board

## 3.1 Workstream summary

| Workstream | Tasks | Done | In progress | Ongoing | Blocked | Todo | Parked |
|---|---:|---:|---:|---:|---:|---:|---:|
| **W0** — Baseline, WIP and pack | 7 | 6 | 0 | 0 | 0 | 0 | 1 |
| **W1** — Production decisions (PD-01–PD-14) | 7 | 3 | 0 | 0 | 0 | 0 | 4 |
| **W2** — Business decisions (D-01–D-08) | 7 | 5 | 0 | 0 | 0 | 0 | 2 |
| **W3** — Delivery backlog and sizing | 6 | 6 | 0 | 0 | 0 | 0 | 0 |
| **W4** — Phase 0 planning | 6 | 4 | 0 | 0 | 0 | 0 | 2 |
| **W5** — Phase 0 execution (P0) | 31 | 31 | 0 | 0 | 0 | 0 | 0 |
| **W6** — R1.1 process parity | 11 | 0 | 0 | 0 | 6 | 5 | 0 |
| **W7** — R1.2 inventory and commercial | 7 | 0 | 0 | 0 | 4 | 3 | 0 |
| **W8** — R2 assurance and administration | 9 | 0 | 0 | 0 | 4 | 5 | 0 |
| **W9** — R3 catalogue and optional | 5 | 0 | 0 | 0 | 4 | 1 | 0 |
| **W10** — Governance and readiness | 7 | 0 | 0 | 3 | 0 | 4 | 0 |
| **W11** — Parked follow-ups (see §10) | 5 | 0 | 0 | 0 | 0 | 0 | 5 |
| **Total** | **108** | **52** | **2** | **3** | **18** | **19** | **14** |

## 3.2 W0 — Baseline, WIP and pack

| ID | Todo | Owner | Depends on | Status | Evidence / next action |
|---|---|---|---|---|---|
| W0-01 | Create the living WIP tracker | PO / Delivery Lead | — | Done | This document |
| W0-02 | Validate 149 line-item counts and ID coverage | PO | W0-01 | Done | 28 I / 52 P / 11 W / 54 M / 4 D; IDs match LLDs |
| W0-03 | Commit the delta and control-book baseline | PO | W0-02 | Done | Commit 24a74bc |
| W0-04 | Build DOCX for planning pack 07–12 | PO | W0-01 | Done | DOCX built; footer/TOC/A4 validated |
| W0-05 | Tag the reviewed baseline | PO / DevOps | W0-03 | Done | Annotated tag `brd-delta-v1.0` at `026ba23`; local only, no push |
| W0-06 | Update README and delta index links | PO | W0-04 | Done | Linked from root README, build-BRD README, delta README and Doc 00 |

## 3.3 W1 — Production decisions (PD-01–PD-14)

| ID | Todo | Owner | Depends on | Status | Evidence / next action |
|---|---|---|---|---|---|
| W1-01 | Draft ADR pack for PD-01–PD-14 | Architect / PO | W0-03 | Done | Doc 08 — 14 proposed ADRs |
| W1-02 | Technical review of ADRs | Architect / tech leads | W1-01 | Done | Doc 12 — conditional pass; 2 amendments, 7 conditions, 5 consistent |
| W1-03A | Security review of ADRs | Security | W1-01 | Done | Doc 13 — 14 findings; 5 high, 7 medium, 2 low |

## 3.4 W2 — Business decisions (D-01–D-08)

| ID | Todo | Owner | Depends on | Status | Evidence / next action |
|---|---|---|---|---|---|
| W2-01 | D-01 ticket-type decision brief | PO | W0-03 | Done | Doc 09 §2 |
| W2-02 | D-02 identifier decision brief | PO | W0-03 | Done | Doc 09 §3 |
| W2-03 | D-03 template decision brief | PO | W0-03 | Done | Doc 09 §4 |
| W2-04 | D-04 customer-code delivery brief | PO | W0-03 | Done | Doc 09 §5 |
| W2-05 | D-07 job-status decision brief | PO | W0-03 | Done | Doc 09 §6 |

## 3.5 W3 — Delivery backlog and sizing

| ID | Todo | Owner | Depends on | Status | Evidence / next action |
|---|---|---|---|---|---|
| W3-01 | Extract 149 line items from the delta LLDs | PO | W0-01 | Done | Doc 10 |
| W3-02 | Assign release, module, owner, estimate and gate | PO / tech leads | W3-01 | Done | Doc 10 §4 |
| W3-03 | Validate totals, dependencies and coverage | PO | W3-02 | Done | 149 rows; 598 dev-days; 28/52/11/54/4 |
| W3-04 | Tech-lead review of estimates | Tech leads | W3-02 | Done | Doc 14 — 16 items +40 days; 638 dev; 965 P50 / 1,110 P80 |
| W3-05 | Import the backlog into the issue tracker | Delivery Lead | W3-04 | Done | 149-row `backlog_import_v1.0.csv`; 30-row `phase0_import_v1.0.csv` |
| W3-06 | Baseline sprint 0 scope | PO / tech leads | W3-04 | Done | Sprint 0 = Phase 0; 30 tasks / 160 days; Doc 15 §5 |

## 3.6 W4 — Phase 0 planning

| ID | Todo | Owner | Depends on | Status | Evidence / next action |
|---|---|---|---|---|---|
| W4-01 | Phase 0 WBS and estimates | Architect / PO | W3-03 | Done | Doc 11 |
| W4-02 | Phase 0 exit criteria and RACI | PO | W4-01 | Done | Doc 11 §4–§5 |
| W4-03 | Team topology and resource plan | Delivery Lead | W4-01 | Done | Doc 11 §3 |
| W4-04A | Prepare Phase 0 kickoff pack | Delivery Lead | W4-01 | Done | Doc 16 — agenda, roles, board, decisions, checklist |

## 3.7 W5 — Phase 0 execution (P0)

| ID | Todo | Owner | Depends on | Status | Evidence / next action |
|---|---|---|---|---|---|
| P0-01 | Sign ADRs and open the decision log | Architect / PO | W1-05 | Done | Doc 48; 14/14 ADRs conditionally signed by Anita business owner (chat attestation 27 Nov); PD-SIGNOFF closed; 0/8 business decisions; 12 tests |
| P0-02 | API contract baseline and registry | Backend lead | P0-01 | Done | Doc 46; 12 service contracts; 56/56 operations partitioned; registry checker + 10 tests; signed freeze pending decisions |
| P0-03 | Event catalogue and schema registry | Backend | P0-02 | Done | Doc 47; 22 families / 23 CloudEvents types; 23 schemas; registry checker + 12 tests; signed freeze pending decisions |
| P0-04 | Service boundary and module map | Architect | P0-02 | Done | Doc 17 §2–§3; 9 first-cut + 3 later |
| P0-05 | CI module-boundary checks | DevOps | P0-04 | Done | Doc 18; checker, baseline, 3 tests and GitHub Actions |
| P0-06 | Contract test harness | QA / Backend | P0-02 | Done | Doc 19; OpenAPI snapshot, consumer manifest, Android parity, 11 tests |
| P0-07A | Observability baseline | SRE | P0-04 | Done | Doc 20; request ID, JSON logs, `/metrics`, trace context |
| P0-07B | OTel exporter, dashboards and SLO alerts | SRE | P0-07A, P0-23, P0-25 | Done | Doc 39; SLI metrics + OTLP exporter; 6-panel Grafana; PrometheusRule + Alertmanager; live metrics verified; 147 backend / 80 harness |
| P0-08 | Android module scaffold | Android lead | P0-04 | Done | Doc 21; 21 modules, theme moved, strict rules, app build + 42 tests (feature migration pending) |
| P0-09 | Android secure session, endpoint and pinning | Android / Security | P0-08 | Done | Doc 22; Keystore cipher, 401 clear, allow-list, pinning hook, 42 Android tests |
| P0-10 | Android offline action-graph spike | Android lead | P0-08 | Done | Doc 23; pure-Kotlin graph, retry, pause, conflict; 7 tests |
| P0-11 | Dashboard layer boundaries | Frontend lead | P0-04 | Done | Doc 24; domain/infrastructure/ui moved; 34-edge ratchet; Next build passes |
| P0-12 | Dashboard session and BFF spec | Frontend / Security | P0-11 | Done | Doc 25; cookie policy, BFF identity mode, proxy headers |
| P0-13 | Dashboard validation and test baseline | Frontend / QA | P0-11 | Done | Doc 26; Zod, Vitest, Playwright axe, ESLint; CI gates |
| P0-14 | Threat model | Security | P0-02 | Done | Doc 27; 25 threats (1 critical, 16 high), register CSV |
| P0-15 | DPIA and DPDP assessment | Security / Legal | P0-14 | Done | Doc 28; 14 processing activities, 14 privacy risks; DPO sign-off pending |
| P0-16 | AV/CDR pipeline design and spike | Security / Backend | P0-14 | Done | Doc 29; scan, image/PDF CDR, audit; 127 backend tests |
| P0-17 | PII log and repository scan | Security / DevOps | P0-14 | Done | Doc 30; scanner over 475 files / 0 findings; pre-commit + CI; 4 scanner tests |
| P0-18 | Secrets and KMS design | Security / SRE | P0-14 | Done | Doc 31; commit `5e2e04f`; provider contract; production guard; migration 0002; HMAC key ID/rotation; 11 focused tests; 133 backend tests pass |
| P0-19 | Verification-code control design | Security / Backend | P0-14 | Done | Doc 32; five-attempt policy; ticket/actor/IP rate limits; audit key ID; unknown-key cutover test; 147 backend tests |
| P0-20 | System-of-record and migration matrix | Architect / Data | P0-02 | Done | Doc 33; `architecture/table_ownership.json`; 22/22 owned; 13 planned; checker + 5 tests; 0001→0002→base→head rehearsal; Alembic no drift |
| P0-21 | Master-data templates | Data / BA | P0-20 | Done | Doc 34; 6 datasets / 14 synthetic rows; field manifest; validator + 5 tests; CI; gates D-02/D-05/R1.2/INV-06 |
| P0-22 | Import dry run on production-like data | Data / Backend | P0-21 | Done | Doc 35; 18,050 rows; 205 intentional rejects/210 errors; 0 unexplained; clean 0 rejects; staging/rollback removed; harness + 5 tests |
| P0-23 | Infrastructure as code and environments | SRE | P0-04 | Done | Doc 36; 4 envs; 5 modules + bootstrap; manifest/checker + 6 tests; Terraform fmt/validate; CI infrastructure job; no cloud apply |
| P0-24 | CI/CD pipeline and gates | SRE | P0-23 | Done | Doc 37; 4 workflows; 2 images built; SBOM/Trivy/cosign; Helm/OIDC deploy; migration hook; rollback; Android CI; policy checker + 6 tests |
| P0-25 | SLO and alert baseline | SRE | P0-07 | Done | Doc 38; 12 services / 13 SLOs / 21 objectives; 9 recordings + 7 alerts; promtool 16 rules; checker + 6 tests |
| P0-26 | Backup and restore test | SRE / DBA | P0-23 | Done | Doc 40; local PG16 PITR (RTO 0.918 s, RPO 0.099 s); A=10/B=0; checksum match; object version restore; cleanup; evidence + 4 tests |
| P0-27 | Incident and DR runbooks | SRE / Security | P0-26 | Done | Doc 41; incident manifest; 11 service + 1 DR runbook; SEV1–4; escalation, restore, failback and evidence; 5 checker tests; next P0-28 |
| P0-28 | Phase 0 gate review | PO / Architect | All P0 | Done | Doc 42; 60% NO-GO scorecard; four critical blockers: unsigned decisions/contracts/staging; evidence linked |
| P0-29 | Backlog, RACI and risk register in the tracker | PO | W3-05 | Done | Doc 43; 149-row ownership check; 9 RACI workstreams; 10 owned risks; 5 checker tests |
| P0-30 | Pilot plan and device matrix | QA / Android | P0-08 | Done | Doc 44; 10 engineers; 5 devices; 200 tickets; 9 exit metrics; 5 checker tests; pilot execution pending |

## 3.8 W6 — R1.1 process parity

| ID | Todo | Owner | Depends on | Status | Evidence / next action |
|---|---|---|---|---|---|
| R11-01 | Identifier model and migration | Backend lead / Data | D-02 | Blocked (D-02) | TKT-02, MST-02, MST-04, CMP-02 |
| R11-02 | Ticket types and creation paths | Backend / Android | D-01 | Blocked (D-01) | TKT-01, AND-11, AND-12 |
| R11-03 | Assignment and job status | Backend / Frontend / Android | D-07 | Blocked (D-07) | TKT-03/05/06, DB-12/13, AND-14 |
| R11-04 | Observations | Backend / Android | P0-02 | Todo | TKT-08, AND-15 |
| R11-05 | Service report and completion gate | Backend / Android / Frontend | D-03, D-07 | Blocked (D-03, D-07) | CMP-02/03, DB-20/21, AND-20/22 |
| R11-06 | Customer code delivery | Backend / Android / Security | D-04 | Blocked (D-04) | CMP-01, NTF-04, AND-21 |
| R11-07 | Offline queue | Android / Backend | P0-10 | Todo | AND-26 |
| R11-08 | Session and service identity | Backend / Android / Security | PD-03, PD-04 | Blocked (PD-03, PD-04) | IAM-02/06, GW-04, AND-01/27 |
| R11-09 | Contracts, events and observability | Backend / SRE | P0-02/03/07 | Todo | GW-01/05, AUD-04 |
| R11-10 | Dashboard shell and lists | Frontend | P0-11 | Todo | DB-02/10 |
| R11-11 | R1.1 UAT, pilot and gate | QA / PO | R11-01…R11-10 | Todo | Gate A evidence |

## 3.9 W7 — R1.2 inventory and commercial

| ID | Todo | Owner | Depends on | Status | Evidence / next action |
|---|---|---|---|---|---|
| R12-01 | Part master, pricing, media and barcode | Backend / Frontend / Android | D-05 | Blocked (D-05) | INV-01/02, DB-15, AND-16/29 |
| R12-02 | Availability and signed adjustments | Backend / Frontend | P0-20 | Todo | INV-05/06, DB-16 |
| R12-03 | Quotation and GST | Backend / Frontend / Android | D-03 | Blocked (D-03) | COM-01/02, DB-17, AND-18 |
| R12-04 | PO, release and register | Backend / Frontend / Android | D-03 | Blocked (D-03) | COM-04/05/06, DB-18/19, AND-19 |
| R12-05 | Approval rules | Backend / Frontend | P0-02 | Todo | TKT-04 |
| R12-06 | Equipment master, contract, software and import | Backend / Frontend / Android | D-02, D-05 | Blocked (D-02, D-05) | MST-05/06/08, DB-08/09, AND-09 |
| R12-07 | R1.2 UAT and gate | QA / PO | R12-01…R12-06 | Todo | Gate B evidence |

## 3.10 W8 — R2 assurance and administration

| ID | Todo | Owner | Depends on | Status | Evidence / next action |
|---|---|---|---|---|---|
| R2-01 | Reports and exports | Backend / Frontend | P0-02 | Todo | RPT-01/02, DB-23 |
| R2-02 | Audit viewer and export | Backend / Frontend | P0-02 | Todo | AUD-02/05, DB-24 |
| R2-03 | Users, roles and configuration | Backend / Frontend | P0-02 | Todo | IAM-03/04/05, DB-25/26 |
| R2-04 | Import UI | Frontend / Backend | MST-08 | Todo | DB-27 |
| R2-05 | Notifications and push | Backend / Android | PD-11 | Blocked (PD-11) | NTF-02/03/05, DB-29, AND-25 |
| R2-06 | Retention and DPDP | Backend / Security | PD-12 | Blocked (PD-12) | DOC-04 |
| R2-07 | Voice and address | Backend / Android | PD-11 | Blocked (PD-11) | SUB-04/06, AND-05/06 |
| R2-08 | Equipment history and merge | Backend / Android / Frontend | D-02 | Blocked (D-02) | MST-07, DB-09, AND-24 |
| R2-09 | R2 UAT and gate | QA / PO | R2-01…R2-08 | Todo | Gate C evidence |

## 3.11 W9 — R3 catalogue and optional

| ID | Todo | Owner | Depends on | Status | Evidence / next action |
|---|---|---|---|---|---|
| R3-01 | Catalogue portal | Frontend / Backend | D-06 | Blocked (D-06) | WEB-01…WEB-12, WEB-14 |
| R3-02 | Billing | Backend / Frontend | D-06, PD-14 | Blocked (D-06, PD-14) | DB-30, COM-07 |
| R3-03 | Decision support | Backend / Frontend | OQ-29 | Blocked (OQ-29) | RPT-05 |
| R3-04 | CMS decision | Frontend / PO | D-06, OQ-13 | Blocked (D-06, OQ-13) | WEB-13 |
| R3-05 | R3 gate | QA / PO | R3-01…R3-04 | Todo | Gate D evidence |

## 3.12 W10 — Governance and readiness

| ID | Todo | Owner | Depends on | Status | Evidence / next action |
|---|---|---|---|---|---|
| G-01 | Weekly Architecture Review Board | Architect | — | Ongoing | Decisions, contracts, risks, dependencies |
| G-02 | Security and privacy gate | Security | — | Todo | Per release; threat/DPIA evidence |
| G-03 | Release gate scorecard | PO / QA | — | Todo | Gate 0/A/B/C/D evidence |
| G-04 | Risk and dependency review | Delivery Lead | — | Ongoing | Top 10 risks; decision ageing |
| G-05 | Pilot plan and readiness | QA / PO | P0-30 | Todo | 10 devices; 200 tickets; exit metrics |
| G-06 | Change control | PO | — | Ongoing | BRD first, then build BRD, then backlog |
| G-07 | Production readiness review | PO / SRE / Security | G-03 | Todo | Go/no-go; control-book scorecard |

---

# 4. Line-item rollup

The authoritative row-level status is [Doc 10 — Delivery Backlog](10_Delivery_Backlog_v1.0.md) §4. This rollup is updated from it.

| Surface | Items | Retained | R1.1 | R1.2 | R2 | R3 | Decision | Todo | Blocked |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Dashboard | 30 | 8 | 6 | 6 | 8 | 1 | 1 | 13 | 9 |
| Backend | 75 | 16 | 29 | 14 | 12 | 2 | 2 | 31 | 28 |
| Android | 30 | 4 | 17 | 5 | 4 | 0 | 0 | 14 | 12 |
| Website | 14 | 0 | 0 | 0 | 0 | 13 | 1 | 0 | 14 |
| **Total** | **149** | **28** | **52** | **25** | **24** | **16** | **4** | **58** | **63** |

## 4.1 Planning artifact status

| Artifact | Status | Evidence |
|---|---|---|
| Doc 07 — WIP Tracker | Done | This document |
| Doc 08 — Production Decision ADR Pack | Done | `08_Production_Decision_ADR_Pack_v1.0.md` |
| Doc 09 — Business Decision Briefs | Done | `09_Business_Decision_Briefs_v1.0.md` |
| Doc 10 — Delivery Backlog | Done | `10_Delivery_Backlog_v1.0.md`; 149 rows |
| Doc 11 — Phase 0 Plan | Done | `11_Phase_0_Plan_and_Estimates_v1.0.md` |
| Doc 12 — ADR Technical Review | Done | `12_ADR_Technical_Review_v1.0.md`; 2 amendments, 7 conditions |
| Doc 13 — ADR Security and Legal Review | Done — legal pending | `13_ADR_Security_Legal_Review_v1.0.md`; 14 security findings, 10 legal issues |
| Doc 14 — Estimate Review | Done | `14_Estimate_Review_v1.0.md`; 638 dev-days; 965 P50 / 1,110 P80 |
| Doc 15 — Backlog Import and Sprint 0 | Done | `15_Backlog_Import_and_Sprint0_v1.0.md`; two CSVs, 149 + 30 rows |
| Doc 16 — Phase 0 Kickoff Pack | Done | `16_Phase0_Kickoff_Pack_v1.0.md`; kickoff ready, meeting pending |
| Doc 17 — Contract and Boundary Baseline | Done — P0-02/03 in progress | `17_Phase0_Contract_and_Boundary_Baseline_v1.0.md`; 9+3 services, 22 events |
| Doc 18 — CI Boundary Checks | Done | `18_CI_Boundary_Checks_v1.0.md`; checker + CI workflow |
| Doc 19 — Contract Test Harness | Done | `19_Contract_Test_Harness_v1.0.md`; OpenAPI snapshot + consumer manifest |
| Doc 20 — Observability Baseline | Done | `20_Observability_Baseline_v1.0.md`; metrics/logs/trace baseline |
| Doc 21 — Android Module Scaffold | Done | `21_Android_Module_Scaffold_v1.0.md`; 21 modules, theme migrated |
| Doc 22 — Android Secure Session | Done | `22_Android_Secure_Session_v1.0.md`; Keystore, 401, allow-list, pinning |
| Doc 23 — Android Offline Action Graph | Done | `23_Android_Offline_Action_Graph_v1.0.md`; 7 tests |
| Doc 24 — Dashboard Layer Boundaries | Done | `24_Dashboard_Layer_Boundaries_v1.0.md`; Next build; 35-edge ratchet |
| Doc 25 — Dashboard Session and BFF Spec | Done | `25_Dashboard_Session_BFF_Spec_v1.0.md`; session policy + BFF mode |
| Doc 26 — Dashboard Validation and Test Baseline | Done | `26_Dashboard_Validation_Test_Baseline_v1.0.md`; 6 Vitest + 1 axe |
| Doc 27 — Threat Model | Done | `27_Threat_Model_v1.0.md`; 25 threats + CSV register |
| Doc 28 — DPIA and DPDP Assessment | Done | `28_DPIA_and_DPDP_Assessment_v1.0.md`; 14 processing + 14 risks |
| Doc 29 — AV/CDR Evidence Pipeline | Done | `29_AV_CDR_Pipeline_v1.0.md`; scan + image/PDF CDR |
| Doc 30 — PII Scan and Redaction Controls | Done | `30_PII_Scan_and_Redaction_Controls_v1.0.md`; scanner, pre-commit and CI; 486 files / 0 findings |
| Doc 31 — Secrets and KMS Design | Done | `31_Secrets_and_KMS_Design_v1.0.md`; provider contract, production guard, HMAC key ID migration |
| Doc 32 — Verification-Code Control Design | Done | `32_Verification_Code_Control_Design_v1.0.md`; attempts, rate limits, audit key ID, cutover and delivery target |
| Doc 33 — System-of-Record and Migration Matrix | Done | `33_System_of_Record_and_Migration_Matrix_v1.0.md`; 22-table manifest, checker, extraction phases and rollback evidence |
| Doc 34 — Master-Data Templates and Import Spec | Done | `34_Master_Data_Templates_and_Import_Spec_v1.0.md`; 6 datasets, field manifest, validator and decision gates |
| Doc 35 — Import Dry-Run Report | Done | `35_Import_Dry_Run_Report_v1.0.md`; 18,050-row production-like run, reconciliation, timing and rollback |
| Doc 36 — Infrastructure as Code and Environments | Done | `36_Infrastructure_as_Code_and_Environments_v1.0.md`; 4 environments, Terraform modules, policy checker and CI validation |
| Doc 37 — CI/CD Pipeline and Gates | Done | `37_CICD_Pipeline_and_Gates_v1.0.md`; image SBOM/scan/sign, Helm/OIDC deploy, migration hook, rollback and Android CI |
| Doc 38 — SLO and Alert Baseline | Done | `38_SLO_and_Alert_Baseline_v1.0.md`; 12 services, error budgets, Prometheus rules and checker |
| Doc 39 — OTel Exporter, Dashboards and SLO Alerts | Done | `39_OTel_Exporter_Dashboards_and_SLO_Alerts_v1.0.md`; SLI metrics, OTLP traces, Grafana, PrometheusRule and Alertmanager |
| Doc 40 — Backup and Restore Test | Done | `40_Backup_and_Restore_Test_v1.0.md`; local PITR, object version restore, evidence and timings |
| Doc 41 — Incident and DR runbooks | Done | `41_Incident_and_DR_Runbooks_v1.0.md`; incident manifest; 11 service + 1 DR runbook; SEV1–4, escalation, restore, failback, comms/evidence; 5 checker tests |
| DOCX builds 00–40 | Done | DOCX present for Docs 00–40; footer/TOC/A4 pattern per W0-04 |
| README and index links | Done | W0-06; four entry points linked |

---

# 5. Decision queue

## 5.1 Business decisions

| ID | Decision | Owner | Gate | Status | Blocks |
|---|---|---|---|---|---|
| D-01 | Ticket-type catalogue and PMS/AMC mapping | Service head | R1.1 | Open | TKT-01, AND-11, AND-12 |
| D-02 | Identifier hierarchy, formats, uniqueness and display | Service head / IT | R1.1 | **Open — blocking** | TKT-02, MST-02, MST-04, DB-09, AND-09/11, CMP-02 |
| D-03 | GST quotation, PO and service-report templates | Finance / service head | R1.1–R1.2 | **Open — blocking** | CMP-02/03, COM-01–04, DB-17/18/20/21, AND-18/20 |
| D-04 | Customer-held code generation and delivery | Service operations | R1.1 | Open | CMP-01, NTF-04, AND-21 |
| D-05 | Part master, prices, barcode and image source | Stores / finance | R1.2 | Open | INV-01/02, DB-15, AND-16/29 |
| D-06 | Website catalogue and billing funding | Business owner | R3 | Open | All R3 and billing items |
| D-07 | Job-status and incompletion labels | Service head | R1.1 | Open | TKT-03/06, CMP-03/06, DB-13/21, AND-14/22 |
| D-08 | WhatsApp outbound delivery and consent | Business owner / IT | R1.2 | Open | COM-03, NTF-02 |

## 5.2 Production decisions

All 14 are **Proposed** in [Doc 08](08_Production_Decision_ADR_Pack_v1.0.md). None is signed.

| ID | Decision | Owner | Needed by |
|---|---|---|---|
| PD-01 | Tenancy model | Business owner / architect | Before R1.1 |
| PD-02 | Data residency | Anita IT / legal | Before R1.1 |
| PD-03 | Identity provider | Anita IT | R1.1 |
| PD-04 | Service identity | Architect / IT | R1.1 |
| PD-05 | Event platform | Architect | R1.1 |
| PD-06 | Orchestration | Anita IT | R1.1 |
| PD-07 | Data stores | Architect | R1.1 |
| PD-08 | Secrets | Security / IT | R1.1 |
| PD-09 | Observability | IT / SRE | R1.1 |
| PD-10 | Service count | Architect / delivery | R1.1 |
| PD-11 | Providers | Anita IT / legal | R1.1–R1.2 |
| PD-12 | Retention | Legal / service head | Before pilot |
| PD-13 | Verification policy | Service head / security | R1.1 |
| PD-14 | Billing | Business owner | R3 |

---

# 6. Discovery register

These are items found during planning or code review that were not explicit line items. They are recorded here so they cannot be lost.

| ID | Discovery | Impact | Action | Status |
|---|---|---|---|---|
| DISC-001 | Control book requires AV/CDR, but DOC-02 only enforced MIME allow-list and size. | Uploaded evidence could carry malware. | P0-16 pipeline now scans and disinfects new uploads | Closed |
| DISC-002 | Static service key is documented as a pilot fallback but nothing prevents it in production. | Service impersonation if promoted. | P0-18 Doc 31; production startup guard, workload identity mode and test | Closed |
| DISC-003 | Legacy Android card/visit screens and Room/WorkManager path are compiled but unreachable. | Tester confusion and dead-code risk. | Remove after v1 queue parity; R11-11 checklist | Captured |
| DISC-004 | INV-03 is Implemented but needs part serial and price snapshot for the commercial flow. | Quote/PO lines lack traceable price basis. | R12-01 extension; keep original status | Captured |
| DISC-005 | CMP-05 is Implemented but needs report/quote/PO links in equipment history. | History is incomplete for commercial traceability. | R12-04 extension | Captured |
| DISC-006 | Service-report reissue/version behaviour has no explicit test. | Duplicate or lost report numbers. | CMP-02 test: same number, new version | Captured |
| DISC-007 | D-01 also blocks R1.1 and was missing from the initial freeze list. | Ticket types cannot be built or migrated. | Added to Doc 09 and W2; client sign-off | Closed |
| DISC-008 | 598 dev-days excludes programme overhead and vendor costs. | Understated funding ask. | Backlog §1.2 adds 30–35% overhead | Closed |
| DISC-009 | Identifier migration rehearsal and rollback are not separately estimated. | Uniqueness enforcement could fail on production data. | P0-20/P0-22; R11-01 migration test | Captured |
| DISC-010 | Old ticket-type seeds need an explicit mapping to the D-01 catalogue. | Historical tickets could be mislabelled. | R11-02 migration map and snapshot | Captured |
| DISC-011 | Dashboard has no ESLint, Zod, Vitest or Playwright baseline. | Regressions and unsafe input handling. | P0-13 baseline | Closed |
| DISC-012 | PII redaction is manual; no automated repository or log scan. | Customer data could enter git or logs. | P0-17 scanner, pre-commit hook and CI job now enforce the common patterns | Closed |
| DISC-013 | Notification templates could leak phone/address or the code. | Privacy and verification bypass. | NTF-04 test: no code/PII in payload/log | Captured |
| DISC-014 | Tenant isolation is not tested because the deployment is single-tenant. | A future shared model would be unsafe. | P0-14/P0-15 guardrail; PD-01 decision | Captured |
| DISC-015 | No load or performance baseline for lists, OCR or report generation. | SLOs cannot be validated. | P0-25 load baseline | Captured |
| DISC-016 | Android device matrix and camera/OCR quality are undefined. | Pilot failure on low-end devices. | P0-30 Doc 44 now defines 5 profiles and an execution gate; hardware execution remains external | Closed |
| DISC-017 | Backup and restore are not tested. | DR claim is unproven. | P0-26 restore exercise | Captured |
| DISC-018 | No authoritative service-report template or clean PDF/Word source. | Cannot build a compliant report. | D-03/OQ-09 decision | Blocked (D-03) |
| DISC-019 | Customer-code delivery channel is undecided. | Engineer could still self-verify. | D-04 decision; NTF-04 | Blocked (D-04) |
| DISC-020 | Website CMS versus headless/static rendering is undecided. | R3 cannot be estimated. | D-06/OQ-13 | Blocked (D-06) |
| DISC-021 | Approval rules evaluate ticket type only. | Material/quote thresholds are uncontrolled. | TKT-04 | Closed |
| DISC-022 | No per-service OpenAPI or contract tests. | Independent services would drift. | GW-01/P0-02/P0-06 | Closed |
| DISC-023 | Notification outbox is write-only; no dispatcher. | No customer or engineer notification. | NTF-01–NTF-04 | Closed |
| DISC-024 | Dashboard lists cap at 100 rows and ignore cursor. | Operational views are incomplete. | DB-10 | Closed |
| DISC-025 | Nameplate evidence is stored on the submission, not the equipment. | Equipment history cannot retrieve it. | DOC-05/MST-06/AND-09 | Closed |
| DISC-026 | No push/FCM channel exists. | Approvals and parts waits are invisible. | AND-25 | Closed |
| DISC-027 | Estimate review found 16 items under-scoped by 40 days; a 12% delivery reserve and 35% programme overhead were absent. | Funding, capacity and release dates would be understated. | Doc 14; W3-04; reviewed 638 dev / 965 P50 / 1,110 P80 | Closed |
| DISC-028 | Android was a single `:app` module; module-level boundaries could not be enforced. | A package-level pass could hide module coupling. | P0-08 scaffold; 21 modules and strict rules | Closed |
| DISC-029 | Feature screens still live in `:app`; the `:feature:*` modules are scaffolds. | A green module check does not mean the app is modularised. | Migrate session/auth first, then one feature slice per sprint | Captured |
| DISC-030 | Production certificate pins and the approved host list are deployment inputs; no pins are stored in the repository. | A release could ship unpinned if the gate is bypassed. | Release gate: `ANITA_CERT_PIN_HOST`, `ANITA_CERT_PIN_SHA256`; Doc 22 §5 | Captured |
| DISC-031 | Dashboard routes/actions still import infrastructure directly; feature pages remain in `app/`. | A green layer check does not mean the dashboard is cleanly layered. | P0-11 follow-up: application use cases and feature migration; burn down 35 baseline edges | Captured |
| DISC-032 | Dashboard BFF still defaults to the static service key and lacks idle timeout, revocation, CSRF token and record-level attachment authorization. | The pilot posture could be mistaken for production. | P0-12 follow-up; IAM/GW-04; R1.1 | Captured |
| DISC-033 | Axe covers only the login page; component/role-flow tests are still missing, and ESLint 8 dev tooling has advisories. | A green baseline could be mistaken for full UI coverage. | P0-13 follow-up: RTL/MSW, role Playwright flows, ESLint 9 | Captured |
| DISC-034 | Threat model records 25 threats: 1 critical, 16 high, 8 medium; 24 open. | The critical T-01 self-verification path remains until R1.1. | Doc 27 register; Gate 0/R1.1 treatments | Captured |
| DISC-035 | DPIA records 14 processing activities and 14 privacy risks (8 high); DPO/legal sign-off, notices and DPAs are pending. | A completed assessment could be mistaken for legal approval. | Doc 28; legal/DPO sign-off before pilot | Captured |
| DISC-036 | Existing attachments are not scanned or status-tagged; only new uploads pass the AV/CDR pipeline. | Legacy evidence could still carry malware or active content. | R1.1 backfill/quarantine; add scan_status and original evidence vault | Captured |
| DISC-037 | The root README still reported 114 backend and 30 Android tests while the actual suites are 133 and 35; the WIP snapshot also carried the pre-P0-18 127-test baseline. | Stale evidence can misstate gate coverage. | README verified counts and this tracker refreshed at `5e2e04f` | Closed |
| DISC-038 | Migration 0002 stamps `dev-hmac-v1` on legacy verification rows whose hashes were created with the former JWT-secret scheme; an unexpired pre-migration code cannot verify under the HMAC key ring and consumes an attempt. | A short cutover window can produce failed verifications and support questions. | P0-19 documents the cutover and adds a rollover/reissue test; the 15-minute TTL bounds exposure | Closed |
| DISC-039 | Android unit tests and the Android app build are not wired into CI; only the boundary checker inspects Android. | Android regressions rely on local evidence and can merge unseen. | P0-24 adds an Android job running unit tests and debug assemble | Closed |
| DISC-040 | The verification attempt limit defaults to 3 in `config.py`, the model and the API schema, while the Control Book §5 and ADR-013 specify 5 attempts. | The validation and lockout policy would not match the approved design. | P0-19 reconciles the default and updates the verification tests | Closed |
| DISC-041 | Doc 31 §8 states that audit records the HMAC key ID, but the verification issue/verify audit payloads do not include `hmac_key_id`. | Key-rotation forensics cannot map an audit event to the key used. | P0-19 adds the non-secret key ID to verification audit metadata and tests it | Closed |
| DISC-042 | Verification rate limits are in-memory and per process; a multi-worker or multi-replica deployment multiplies the effective limits, and the IP window uses the direct client address rather than a trusted-proxy value. | A production deployment could allow more attempts than the design states or mis-key the IP window. | Move counters to Redis or enforce at the API gateway and define trusted-proxy handling in P0-23/P0-24 | Captured |
| DISC-043 | `tickets.feedback_rating` and `feedback_text` are CMP business data stored in the TKT-owned table. | Feedback ownership is ambiguous at the CMP extraction boundary. | Define the CMP write contract or move the fields before CMP extraction | Captured |
| DISC-044 | The Control Book names an `inventory_balances` table, but no such table exists. | The ledger and a table would become competing sources of truth. | Doc 33 records the ledger as SoR and balances as derived; no dual write | Closed |
| DISC-045 | Migration 0002 downgrade drops `hmac_key_id`, which breaks any active verification code issued after 0002. | A routine rollback could silently invalidate verification. | Treat 0002 as forward-only after issue; restore or reissue instead | Captured |
| DISC-046 | `notifications_outbox` is written directly by several domains while NTF is the target owner. | NTF extraction would inherit hidden cross-domain writers. | Choose a notification API/inbox or per-producer outbox before NTF extraction | Captured |
| DISC-047 | Opening stock has no ledger representation: `inventory_transactions` has no opening type or batch, and INV-06 signed adjustments are not built. | The template validates but opening balances cannot be committed through the product path. | Add an approved opening/signed-increase batch under INV-06 before P0-22 commit; template-only until then | Captured |
| DISC-048 | P0-22 used a synthetic production-like extract because the real client extract is unavailable; the product import path (MST-08/AUD-05) and opening-stock commit (INV-06) were not exercised. | Real-data quality, transactional commit and rollback remain unproven. | Obtain the client extract and rerun; build MST-08/INV-06 before Gate 0 closure | Captured |
| DISC-049 | No client AWS accounts, DNS, VPN, certificates or Terraform state buckets exist, and PD-02/06/07/09/11 are unsigned. | The validated IaC baseline cannot be planned or applied; P0-24/P0-26 have no live environment. | Obtain accounts, state buckets, admin CIDR and decision sign-off; run a dev plan/apply before Gate 0 | Captured |
| DISC-050 | The backend container failed to import because `pypdf` was installed only in the local virtual environment, not `requirements.txt`. | The image would have crashed before serving traffic. | Added `pypdf>=6,<7`; rebuilt image imports 14 routes | Closed |
| DISC-051 | Deploy, migration and rollback jobs are dormant until `DEPLOY_ENABLED`, AWS OIDC roles, an EKS cluster, namespace secrets, environment protection, a GHCR pull secret, canary and signature admission exist. | No end-to-end deployment or rollback has run. | Activate environments; run a dev deploy/rollback rehearsal; add canary/admission before production | Captured |
| DISC-052 | Current `/metrics` exposes method/path/status counters and a duration summary, with no service/SLI/result labels or histogram buckets. | The per-service SLOs and burn alerts cannot be evaluated today. | P0-07B adds SLI counters/histograms, freshness and target gauges; verified in a live container | Closed |
| DISC-053 | The SLO rules, dashboard and Alertmanager assets exist after P0-07B but are not applied; runbook files and an on-call rota do not exist. | Page/ticket alerts have no live delivery path or response procedure. | Apply via P0-24 activation; P0-27 creates runbooks and on-call | Captured |
| DISC-054 | RPT catalogue-sync freshness has a target gauge but no emitter until the reporting projection exists. | That freshness objective is silent. | Add the emitter with the RPT build | Captured |
| DISC-055 | No OTLP collector or trace backend is deployed; the backend exporter is a no-op until `OTEL_EXPORTER_OTLP_ENDPOINT` is set. Alert webhook URLs are placeholders. | Traces and pages do not leave the cluster. | Deploy collector and alert bridge; complete P0-24 activation | Captured |
| DISC-056 | The P0-26 drill used local Docker PostgreSQL and filesystem object versions, not managed RDS PITR, S3 versioning/object lock or cross-region replication. | Managed-cloud RPO/RTO, encryption custody and provider restore remain unproven. | Run the same drill against staging RDS/S3 after accounts exist; add AWS Backup/PITR and cross-region evidence | Captured |
| DISC-057 | SLO alerts have runbook URLs and a response manifest, but no named live on-call rota or managed-cloud incident bridge. | Pages cannot be guaranteed to reach the approved responder until activation. | P0-27 runbooks/manifest define procedure; activate named rota and bridge before production | Captured |
| DISC-058 | `backend/requirements.txt` omitted a PostgreSQL driver, so SQLAlchemy could not open `postgresql+psycopg://`; the Postgres deployment path would fail at startup. | Production/staging Postgres could not run; only SQLite had been exercised. | Added `psycopg[binary]>=3.2,<4`; local Docker stack applied 0001→0002 and seeded the admin | Closed |

**Discovery summary:** 58 items — 24 closed (planning included), 31 captured into Phase 0/release work, 3 blocked on a decision. A closed discovery does not mean hardware execution or legal approval is complete; it means P0-30 planning is represented.

---

# 7. Next actions

| # | Action | Owner | Target | Depends |
|---|---|---|---|---|
| 1 | Freeze IAM/GW/AUD contract skeleton and BFF token exchange | Backend / Frontend lead | Sprint 0 W1 | P0-02/P0-04/P0-12 |
| 2 | Draft OpenAPI per first-cut service | Backend | Sprint 0 W2 | P0-02 |
| 3 | Draft event schemas and registry entries | Backend / SRE | Sprint 0 W2 | P0-03 |
| 4 | Expand consumer manifests to write operations | QA / Backend | Sprint 0 W2 | P0-06 follow-up |
| 5 | Deploy the OTLP collector, SLO dashboards and alert routes | SRE | Environment activation | P0-07B/P0-24 |
| 6 | Wire offline queue into Room/WorkManager | Android lead | R1.1 | P0-10 follow-up |
| 7 | Migrate dashboard page data/actions into application use cases | Frontend lead | R1.1 | P0-11 follow-up |
| 8 | Obtain DPO/legal sign-off on DPIA, notices and DPA templates | Legal / DPO | Before pilot | P0-15 |
| 9 | Complete SoR/migration matrix | Architect / Data | Sprint 0 W2 | P0-20 |
| 10 | Unpark external blockers only when the §9 trigger is met | PO | Weekly ARB | §9 |
| 11 | Expand Playwright role/flow and component tests | Frontend / QA | R1.1 | P0-13 follow-up |
| 12 | Close critical Gate 0 decisions/staging evidence, re-run scorecard and prepare R1.1 sprint after green Gate 0 | PO / Architect / SRE | External + Gate re-entry | P0-28 re-entry |

**External blockers are parked in §9.** They are not active WIP and do not consume a WIP slot.

---

# 8. Update log

| Date | Version | Update | By |
|---|---|---|---|
| 26 Nov 2026 | 1.0 | Tracker created; baseline commit `24a74bc`; Docs 07–11 added; 99 tasks and 26 discoveries registered; 15 tasks done | PO |
| 26 Nov 2026 | 1.0 | Post-build update: DOCX 07–11 built and linked; W0-04/W0-06 done; snapshot 17 done / 61 todo | PO |
| 26 Nov 2026 | 1.0 | W0-05 local tag `brd-delta-v1.0`; W1-02 technical review Doc 12; W0-07 added; snapshot 19 done / 60 todo | PO |
| 26 Nov 2026 | 1.0 | W1-03A security review Doc 13; W1-03B legal review open; snapshot 20 done / 60 todo | PO |
| 26 Nov 2026 | 1.0 | W3-04 estimate review Doc 14; 638 dev-days; 965 P50 / 1,110 P80; snapshot 21 done / 59 todo | PO |
| 26 Nov 2026 | 1.0 | W3-05/W3-06 import CSVs and Sprint 0 baseline; W3 complete; snapshot 23 done / 57 todo | PO |
| 26 Nov 2026 | 1.0 | W4-04A kickoff pack Doc 16; W4-04 split; snapshot 24 done / 57 todo | PO |
| 26 Nov 2026 | 1.0 | External blockers parked in §9; P0-04 done; P0-02/P0-03 in progress; snapshot 25 done / 45 todo / 9 parked | PO |
| 26 Nov 2026 | 1.0 | P0-05 CI boundary checks done; snapshot 26 done / 44 todo / 9 parked | PO |
| 26 Nov 2026 | 1.0 | P0-06 contract harness done; snapshot 27 done / 43 todo / 9 parked | PO |
| 26 Nov 2026 | 1.0 | P0-07A observability baseline Doc 20; P0-07 split; snapshot 28 done / 43 todo / 9 parked | PO |
| 26 Nov 2026 | 1.0 | P0-08 Android module scaffold Doc 21; 21 modules; snapshot 29 done / 42 todo / 9 parked | PO |
| 26 Nov 2026 | 1.0 | P0-09 secure session Doc 22; 31 app + 4 security tests; snapshot 30 done / 41 todo / 9 parked | PO |
| 26 Nov 2026 | 1.0 | P0-10 offline action graph Doc 23; 7 tests; follow-ups parked in §10; snapshot 31 done / 40 todo / 14 parked | PO |
| 26 Nov 2026 | 1.0 | P0-11 dashboard layers Doc 24; Next build; 35-edge ratchet; snapshot 32 done / 39 todo / 14 parked | PO |
| 26 Nov 2026 | 1.0 | P0-12 dashboard session/BFF Doc 25; Next build; snapshot 33 done / 38 todo / 14 parked | PO |
| 26 Nov 2026 | 1.0 | P0-13 dashboard validation/test baseline Doc 26; snapshot 34 done / 37 todo / 14 parked | PO |
| 26 Nov 2026 | 1.0 | P0-14 threat model Doc 27; 25 threats; snapshot 35 done / 36 todo / 14 parked | PO |
| 26 Nov 2026 | 1.0 | P0-15 DPIA/DPDP Doc 28; 14 processing + 14 risks; snapshot 36 done / 35 todo / 14 parked | PO |
| 26 Nov 2026 | 1.0 | P0-16 AV/CDR pipeline Doc 29; 127 backend tests; snapshot 37 done / 34 todo / 14 parked | PO |
| 26 Nov 2026 | 1.0 | P0-17 PII/credential scan Doc 30; 475 files / 0 findings; pre-commit + CI; snapshot 38 done / 33 todo / 14 parked | PO |
| 26 Nov 2026 | 1.0 | P0-18 secrets and KMS design Doc 31; production guard; HMAC key ID/rotation; 11 focused tests; DISC-002 closed; next task P0-19 | PO |
| 26 Nov 2026 | 1.0 | Status refresh at `10ac899`; working tree clean; last verification recorded; next task P0-18 | PO |
| 26 Nov 2026 | 1.0 | P0-18 committed locally; Doc 31, production guard, migration 0002 and 133 backend tests verified; no push | PO |
| 26 Nov 2026 | 1.0 | Verification refresh at `5e2e04f`: 133 backend, 20 harness, 6 dashboard + 1 axe, 35 Android tests; PII 486/0; boundaries, contracts and builds pass; artifact table completed; DISC-037 closed, DISC-038–DISC-041 captured; next P0-19 | PO |
| 26 Nov 2026 | 1.0 | P0-19 verification-code control design Doc 32; five-attempt policy; ticket/actor/IP limits; audit key ID; unknown-key cutover test; 138 backend tests; DISC-038/040/041 closed, DISC-042 captured; next P0-20 | PO |
| 26 Nov 2026 | 1.0 | P0-20 system-of-record and migration matrix Doc 33; 22/22 tables owned; 13 planned; ownership checker + 5 tests in CI; 0001→0002→base→head rehearsal; DISC-043/045/046 captured, DISC-044 closed; next P0-21 | PO |
| 26 Nov 2026 | 1.0 | P0-21 master-data templates Doc 34; 6 datasets/14 synthetic rows; field manifest + validator + 5 tests in CI; gates D-02/D-05/R1.2/INV-06; DISC-047 captured; next P0-22 | PO |
| 26 Nov 2026 | 1.0 | P0-22 production-like dry run Doc 35; 18,050 rows; 205 intentional rejects/210 errors; 0 unexplained; clean run 0 rejects; staging/rollback removed; harness + 5 tests; DISC-048 captured; next P0-23 | PO |
| 26 Nov 2026 | 1.0 | P0-23 infrastructure baseline Doc 36; 4 envs / 5 modules + bootstrap; manifest checker + 6 tests; Terraform fmt/validate; CI infrastructure job; no apply; DISC-049 captured; next P0-24 | PO |
| 26 Nov 2026 | 1.0 | P0-24 CI/CD pipeline Doc 37; 4 workflows; 2 images built; SBOM/Trivy/cosign; Helm/OIDC deploy; migration hook; rollback; Android CI; policy + 6 tests; DISC-039/050 closed, DISC-051 captured; next P0-25 | PO |
| 26 Nov 2026 | 1.0 | P0-25 SLO and alert baseline Doc 38; 12 services / 13 SLOs / 21 objectives; 9 recordings + 7 alerts; promtool 16 rules; checker + 6 tests; DISC-052/053 captured; next P0-07B | PO |
| 26 Nov 2026 | 1.0 | P0-07B OTel/dashboards/alerts Doc 39; SLI metrics + OTLP exporter; 6-panel Grafana; PrometheusRule + Alertmanager; live metrics verified; 147 backend / 56 harness; DISC-052 closed, DISC-054/055 captured; next P0-26 | PO |
| 26 Nov 2026 | 1.0 | P0-26 backup/restore drill Doc 40; PG16 PITR RTO 0.918 s / RPO 0.099 s; A=10/B=0; checksum match; object version restore; cleanup; 60 harness tests; DISC-056 captured; next P0-27 | PO |
| 27 Nov 2026 | 1.0 | P0-30 committed locally; Doc 44, 10 engineers, 5 devices, 200 tickets, 9 exit metrics and 5 tests; pilot execution external; next Gate 0 re-entry | PO |
| 27 Nov 2026 | 1.0 | Doc 45 code completeness audit at `1d3e7f0`; 28/31 Phase 0 rows Done; 14 code-verified and 14 design/spike/scaffold/baseline; Gate 0 NO-GO; stale test counts refreshed; next Gate 0 re-entry | PO |
| 27 Nov 2026 | 1.0 | P0-02 API contract baseline Doc 46; 12 service contracts; 56/56 operations partitioned (49 service, 3 platform, 4 legacy); registry + generator + 10 tests in CI; signed freeze pending decisions; next P0-03 | PO |
| 27 Nov 2026 | 1.0 | P0-03 event contract baseline Doc 47; 22 families / 23 CloudEvents types; 23 JSON Schemas; registry + generator + 12 tests in CI; 9 draft / 13 blocked; signed freeze pending decisions; next Gate 0 re-entry | PO |
| 27 Nov 2026 | 1.0 | P0-01 decision log opened Doc 48; 14 ADRs + 8 business decisions tracked; 0/14 dispositioned; 0/8 signed; checker + 12 tests; signatures external; next P0-01 signatures | PO |
| 27 Nov 2026 | 1.0 | P0-01 signed Doc 48; 14/14 ADRs conditionally accepted by Anita business owner (chat attestation); PD-SIGNOFF closed; 0/8 business decisions; next Gate 0 re-entry | PO |
| 27 Nov 2026 | 1.0 | P0-01 business sign-off Doc 48; D-01/D-02/D-04/D-07 conditionally accepted (chat attestation); BUSINESS-SIGNOFF closed; D-03/D-05/D-06/D-08 open; next contract freeze/staging | PO |
| 27 Nov 2026 | 1.0 | P0-02 partial freeze Doc 49; IAM/DOC/AUD/GW/SUB/MST/TKT frozen (7/12); NTF/INV/COM/CMP/RPT blocked by D-03/D-05/D-06/D-08; events not frozen; next remaining decisions/event freeze/staging | PO |
| 27 Nov 2026 | 1.0 | D-03/D-05/D-08 signed; D-06 deferred to R2; INV/COM/CMP/NTF frozen (11/12); RPT deferred; events not frozen; next R2 D-06/event freeze/staging | PO |
| 27 Nov 2026 | 1.0 | P0-03 event freeze Doc 50; 21/22 families frozen; catalogue.published deferred by D-06; event checker + 15 tests; next R2 D-06/staging | PO |
| 27 Nov 2026 | 1.0 | Gate 0 re-entry pack Doc 51 + `architecture/gate0_reentry.json`; 2 met, 1 partial, 2 open; NOT READY/NO-GO; blocker D-06/R2 + staging; 12 tests | PO |
| 27 Nov 2026 | 1.0 | D-06 re-decided catalogue-only (R2 attestation); 8/8 business decisions; RPT and catalogue.published frozen (12/12 API, 22/22 events); re-entry 3 met/0 partial/2 open; blocker staging | PO |
| 27 Nov 2026 | 1.0 | Local Docker stack Doc 52; PostgreSQL 16 migrations/admin seed; backend + dashboard healthy; API and browser smoke pass; psycopg driver fix DISC-058; next staging | PO |
| 27 Nov 2026 | 1.0 | Local demo seed `seed-demo`; 3 centres/2 equipment/3 tickets/3 materials/5 inventory movements/2 pending queues; idempotent and `--reset` verified; API/browser readback pass | PO |

## 8.1 Update protocol

1. Update the task status and evidence in §3.
2. Update the line-item status in Doc 10 §4.
3. Add any new discovery to §6 with a `DISC-###` ID.
4. Update §2 snapshot counts and §8 log.
5. At the weekly ARB, review blocked items by age and decision owner; anything blocked more than 10 working days escalates to the Product Owner.

## 8.2 WIP rules

- No task moves to `In progress` without a named owner and a testable output.
- No line item moves to `Done` without gate/test evidence; “code merged” is not done.
- No release gate is passed with an open Wrong item in its scope.
- No production decision is implied by a document recommendation; only the named owner can sign it.
- A `Parked (external)` or `Parked (follow-up)` task is not counted in the active WIP and does not consume a WIP slot.

---

# 9. Parked external blockers

These tasks are waiting on a client, legal or stakeholder action. They are removed from the active workstream board so Sprint 0 can proceed. They are not cancelled; they reactivate when the trigger is met.

| ID | Task | Owner | External dependency | Parked since | Reactivation trigger |
|---|---|---|---|---|---|
| W0-07 | Circulate the reviewed baseline to stakeholders | PO | Stakeholder availability | 26 Nov 2026 | Distribution list and channel confirmed |
| W1-03B | Legal review of ADRs | Legal / DPO | Client counsel | 26 Nov 2026 | Legal decisions in Doc 13 §4 signed |
| W1-04 | Run the production decision workshop | PO | W1-03B | 26 Nov 2026 | Legal review complete; decision owners available |
| W1-05 | Sign the ADRs | Decision owners | W1-04 | 26 Nov 2026 | Workshop held; decisions recorded |
| W1-06 | Update control book and addendum | Architect | W1-05 | 26 Nov 2026 | ADRs signed |
| W2-06 | Client sign-off on D-01, D-02, D-03, D-04, D-07 | Service head / finance | Client decision owners | 26 Nov 2026 | Signed decision record |
| W2-07 | BRD v2.3 change set after sign-off | PO | W2-06 | 26 Nov 2026 | A decision changes v2.2 wording |
| W4-04B | Run Phase 0 kickoff | Delivery Lead | Client/squad date | 26 Nov 2026 | Date and attendee list confirmed |
| W4-05 | Confirm client SMEs and UAT calendar | PO | Client | 26 Nov 2026 | Named SMEs and dates confirmed |

**Parked external count:** 9. **Active WIP:** 94 tasks — 48 Done, 2 In progress, 3 Ongoing, 18 Blocked, 22 Todo. The 9 external tasks remain in the total of 108 and are reviewed at the weekly ARB by ageing and owner.

---

# 10. Parked follow-ups

These are internal items deliberately deferred from Sprint 0. They are not external blockers and they are not counted in the active WIP. Each has a release trigger.

| ID | Follow-up | Owner | Trigger | Status |
|---|---|---|---|---|
| PARK-01 | Production certificate pins and approved host list | Security / DevOps | Release candidate; `ANITA_CERT_PIN_*` and `ANITA_ALLOWED_API_HOSTS` supplied | Parked (follow-up) |
| PARK-02 | Token refresh/rotation and server-side revocation | IAM / Android | IAM-06 / R1.1 identity work | Parked (follow-up) |
| PARK-03 | Room encryption, `FLAG_SECURE`, screenshot policy | Android / Security | R1.1 Android hardening | Parked (follow-up) |
| PARK-04 | Offline queue Room/WorkManager adapter and UI | Android lead | R1.1 offline implementation | Parked (follow-up) |
| PARK-05 | Instrumented Keystore/WorkManager tests | QA / Android | Device/emulator CI available | Parked (follow-up) |

**Parked follow-up count:** 5. **Total parked:** 14 (9 external + 5 follow-ups).
