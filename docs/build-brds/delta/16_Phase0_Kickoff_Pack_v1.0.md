---
title: "Phase 0 Kickoff Pack"
subtitle: "Anita Field Service Platform — squad, scope, decisions and Sprint 0 start"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Kickoff agenda, roles, Sprint 0 board, ceremonies and decision escalation"
keywords: "Phase 0, kickoff, Sprint 0, RACI, Gate 0, field service"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-16-P0K |
| Document version | 1.0 |
| Status | **Ready to run — meeting date and attendee names to be confirmed** |
| Date | 26 November 2026 |
| Owner | Delivery Lead / Product Owner |
| Scope | Phase 0 / Sprint 0 only; no feature build |
| Related | [Phase 0 Plan](11_Phase_0_Plan_and_Estimates_v1.0.md), [Import Pack](15_Backlog_Import_and_Sprint0_v1.0.md), [WIP Tracker](07_Delivery_WIP_Tracker_v1.0.md) |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | Business Analysis / Product Owner | Kickoff agenda, roles, Sprint 0 board, ceremonies, decisions and checklist |

---

# 1. Purpose

The kickoff aligns the squad on **how Phase 0 will run**. It is not a feature-planning session. The outcome is a confirmed squad, a baselined Sprint 0 board, named decision owners and a clear escalation path for the blockers that stop R1.1.

## 1.1 Non-goals

- No ticket, completion, quotation, inventory or dashboard feature design.
- No change to the 149-item backlog or the reviewed estimate.
- No production data migration.
- No vendor selection beyond the ADR decision owners.
- No promise of a release date before D-01/D-02/D-04/D-07 and the critical ADRs are signed.

---

# 2. Kickoff outcomes

The kickoff is successful only if these are produced:

1. Named squad and deputies for every role.
2. Confirmed Sprint 0 board (30 tasks, 160 days, four weeks).
3. Confirmed decision calendar for D-01–D-08 and PD-01–PD-14.
4. Gate 0 evidence owners for each criterion.
5. Agreed ceremonies, communication channel and escalation path.
6. Top 10 risks with owners and review cadence.
7. Confirmation that no feature work starts before Gate 0.

---

# 3. Attendees and roles

| Role | Responsibility in Phase 0 | Name | Attends |
|---|---|---|---|
| Product Owner / BA | Scope, decisions, backlog, Gate 0 |  | Yes |
| Architect / Tech Lead | Boundaries, contracts, SoR, gate |  | Yes |
| Backend lead | API/event contracts, contract tests |  | Yes |
| Backend engineer ×2 | Contracts, import, security spikes |  | Yes |
| Android lead | Module scaffold, session, offline spike |  | Yes |
| Frontend lead | Dashboard boundaries, BFF, tests |  | Yes |
| SRE / DevOps | IaC, CI/CD, observability, backup |  | Yes |
| QA automation | Contract tests, test baseline, pilot plan |  | Yes |
| Security engineer | Threat model, DPIA, AV/CDR, secrets |  | Yes |
| Client service head | D-01, D-02, D-04, D-07 |  | Decision sessions |
| Client finance | D-03 templates; GST |  | Decision session |
| Client IT / legal | PD-02/03/04/06/11/12; DPDP |  | Decision sessions |

**Quorum:** Product Owner, Architect, Security, SRE and at least one client decision owner.

---

# 4. Pre-read

Attendees read before the session:

- [WIP Tracker](07_Delivery_WIP_Tracker_v1.0.md) — status and blockers.
- [ADR Pack](08_Production_Decision_ADR_Pack_v1.0.md) and [Technical Review](12_ADR_Technical_Review_v1.0.md).
- [Business Decision Briefs](09_Business_Decision_Briefs_v1.0.md).
- [Security and Legal Review](13_ADR_Security_Legal_Review_v1.0.md).
- [Delivery Backlog](10_Delivery_Backlog_v1.0.md) and [Estimate Review](14_Estimate_Review_v1.0.md).
- [Phase 0 Plan](11_Phase_0_Plan_and_Estimates_v1.0.md) and [Import/Sprint 0](15_Backlog_Import_and_Sprint0_v1.0.md).

---

# 5. Agenda — 90 minutes

| # | Time | Topic | Output |
|---:|---:|---|---|
| 1 | 5 min | Purpose and non-goals | Shared understanding |
| 2 | 10 min | Phase 0 scope and Gate 0 | Agreed exit criteria |
| 3 | 15 min | Contract order and module boundaries | Confirmed producer/consumer order |
| 4 | 15 min | Sprint 0 board and weekly load | Board accepted |
| 5 | 10 min | Roles, RACI and ceremonies | Named owners |
| 6 | 15 min | Decisions and blockers | Decision calendar |
| 7 | 10 min | Security/legal conditions | Gate 0 evidence owners |
| 8 | 5 min | Risks and communication | Top 10 risks and channel |
| 9 | 5 min | Actions and close | Actions with dates |

---

# 6. Sprint 0 board

Sprint 0 is **Phase 0**: four weeks, 8 FTE, 160 person-days, 30 tasks. The full board is in the [Phase 0 CSV](import/phase0_import_v1.0.csv). The weekly load is:

| Week | Tasks | Days | Focus | Exit |
|---|---:|---:|---|---|
| W1 | 7 | 38 | ADR sign-off, API/event drafts, service boundary, threat model, IaC start, RACI/risk, pilot plan | ADRs dispositioned; draft contracts; threat model v0.1 |
| W2 | 7 | 41 | Event catalogue, CI boundaries, contract tests, Android scaffold, dashboard boundaries, DPIA, SoR | Boundary checks; contract harness; DPIA draft; data templates |
| W3 | 7 | 40 | Observability, Android session/offline, dashboard session/tests, AV/CDR, secrets, PII scan | Spikes; dry-run prep; dashboards; restore test |
| W4 | 9 | 41 | Verification, import dry run, CI/CD, SLOs, backup/restore, runbooks, Gate 0 review | Gate 0 evidence pack; go/no-go |

## 6.1 Day-1 start set

| Task | Owner | Days | Depends | Day-1 action |
|---|---|---:|---|---|
| P0-01 ADR sign-off and decision log | Architect / PO | 6 | W1-05 | Book decision owners; open log |
| P0-02 API contract baseline | Backend lead | 8 | P0-01 | List first-cut service endpoints |
| P0-04 Service boundary and module map | Architect | 5 | P0-02 | Draft 9-deployable map |
| P0-14 Threat model | Security | 6 | P0-02 | Draft trust boundaries |
| P0-23 IaC and environments | SRE | 8 | P0-04 | Request accounts/region; draft IaC |
| P0-29 Backlog, RACI and risk register | PO | 2 | W3-05 | Import CSVs; open risk register |
| P0-30 Pilot plan and device matrix | QA / Android | 3 | P0-08 | Draft 10-device matrix |

## 6.2 Sprint 0 rules

- WIP limit: three in-progress tasks per workstream.
- No task starts without an owner and a testable output.
- No feature code, customer data or unredacted evidence.
- Blocked items are not “in progress”; the blocker is named in the board.
- A task that becomes feature work is removed from Sprint 0 and returned to its release.

---

# 7. Ceremonies and communication

| Ceremony | When | Owner | Output |
|---|---|---|---|
| Daily stand-up | 09:30, 15 min | Delivery Lead | Blockers, WIP check |
| Architecture Review Board | Weekly, 60 min | Architect | Decisions, contracts, risks |
| Security/privacy review | Weekly, 45 min | Security | Threat/DPIA/evidence status |
| Sprint 0 review | End of week 4 | PO / Architect | Gate 0 evidence pack |
| Decision log update | Daily | PO | Decision status and ageing |
| Risk review | Weekly | Delivery Lead | Top 10 risks and actions |

**Channel:** one project channel for decisions and one for build alerts. No customer data, credentials or unredacted evidence in chat.

---

# 8. Decisions and blockers

| Decision | Owner | Needed by | If not signed |
|---|---|---|---|
| D-01 ticket types | Service head | Before R1.1 build | TKT-01/AND-11/12 stay blocked |
| D-02 identifiers | Service head / IT | Before R1.1 build | TKT-02/MST-02/04 stay blocked |
| D-03 templates | Finance / service | Before R1.1 report | CMP-02/COM-01–04 stay blocked |
| D-04 customer code | Service operations | Before R1.1 completion | CMP-01/NTF-04/AND-21 stay blocked |
| D-07 job status | Service head | Before R1.1 completion | TKT-03/06/CMP-03 stay blocked |
| PD-03 identity | Anita IT | R1.1 | IAM/session work stays blocked |
| PD-04 service identity | Architect / IT | R1.1 | IAM-02/GW-04 stay blocked |
| PD-05 events | Architect | R1.1 | Event contract stays draft |
| PD-11 providers | IT / legal | R1.1–R1.2 | NTF-02/SUB-03 stay blocked |
| PD-12 retention | Legal / service | Before pilot | DOC-04 stays blocked |

**Escalation:** a decision older than 10 working days goes to the Product Owner and client sponsor with a written impact and a default recommendation.

---

# 9. Kickoff checklist

- [ ] Meeting date, location/link and attendees confirmed.
- [ ] Pre-read circulated 48 hours before.
- [ ] Squad names and deputies recorded.
- [ ] Sprint 0 board imported from `phase0_import_v1.0.csv`.
- [ ] Decision owners and dates confirmed.
- [ ] Gate 0 evidence owners confirmed.
- [ ] Production-like data extract requested.
- [ ] Cloud accounts, India region and environments requested.
- [ ] Security review and DPIA dates booked.
- [ ] UAT calendar and client SMEs requested.
- [ ] Risk register opened.
- [ ] Communication channel and on-call route confirmed.

---

# 10. Attendance and decision record

| Role | Name | Present | Actions accepted |
|---|---|---|---|
| Product Owner |  |  |  |
| Architect |  |  |  |
| Backend lead |  |  |  |
| Android lead |  |  |  |
| Frontend lead |  |  |  |
| SRE |  |  |  |
| QA |  |  |  |
| Security |  |  |  |
| Client service head |  |  |  |
| Client finance |  |  |  |
| Client IT/legal |  |  |  |

**Kickoff exit criteria:** all roles named, Sprint 0 board accepted, decision calendar signed, Gate 0 evidence owners named, top 10 risks recorded, and no feature work started.

---

# 11. WIP update

| Task | Status | Evidence |
|---|---|---|
| W4-04A Prepare Phase 0 kickoff pack | **Done** | This document |
| W4-04B Run Phase 0 kickoff | **Todo** | Needs date, attendees and squad confirmation |
| W4-05 Confirm client SMEs and UAT calendar | Todo | Client action |

The kickoff pack is ready. The kickoff itself is not marked done because no meeting has taken place and no attendee list has been confirmed.
