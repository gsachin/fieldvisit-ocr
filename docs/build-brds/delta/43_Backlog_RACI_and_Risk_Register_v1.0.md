---
title: "Backlog, RACI and Risk Register"
subtitle: "Anita Field Service Platform — ownership, governance and top delivery risks"
author: "Product Owner / Delivery Lead"
date: "Version 1.0 · 27 November 2026"
subject: "P0-29 governance refresh"
keywords: "backlog, RACI, risk register, owner, review cadence, Gate 0"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-43-GOV |
| Document version | 1.0 |
| Status | Implemented — 149-row backlog, nine-workstream RACI and ten owned risks registered |
| Date | 27 November 2026 |
| Owner | Product Owner / Delivery Lead |
| Register | `architecture/governance_register.json` |
| Checker | `scripts/check_governance_register.py` |
| Backlog source | `docs/build-brds/delta/import/backlog_import_v1.0.csv` |
| Related | Doc 10, Doc 11, Doc 42; threat/DPIA risk registers |

# 1. Outcome

P0-29 makes the delivery backlog, RACI and risk register executable:

```text
149 backlog rows -> owner/status/release/gate
             -> RACI workstream -> accountable role
             -> top 10 risk -> treatment -> review cadence
```

The register does not add scope or change execution status. Blocked items remain blocked until their named decision or dependency closes.

# 2. Backlog governance

The authoritative 149-row backlog remains in `backlog_import_v1.0.csv`. P0-29 verifies:

- exactly 149 rows;
- a non-empty owner field on every row;
- execution statuses normalized to Retained, Todo, Blocked or Done;
- release, gate/test and blocker fields remain unchanged;
- no issue row silently creates a new requirement.

The imported owner values are delivery-role names. The RACI assigns accountable roles above the backlog; individual names are intentionally not invented without the client roster.

# 3. RACI

| Workstream | Responsible | Accountable | Consulted | Informed |
|---|---|---|---|---|
| Decisions and scope | Product Owner | Product Owner | Architect, Security, Client | SRE, QA |
| API and event contracts | Backend lead | Architect | Security, QA | SRE, Client |
| Backend boundaries | Backend lead, QA | Architect | Security, SRE | Product Owner, Client |
| Android foundations | Android lead, QA | Android lead | Security, Architect | Product Owner, Client |
| Dashboard foundations | Frontend lead, QA | Frontend lead | Security, Architect | Product Owner, Client |
| Threat model/DPIA | Security | Security | Architect, Legal, QA | Product Owner, Client |
| Data migration | Data lead, Backend lead, QA | Architect | Security | Product Owner, Client |
| Environments/CI/CD | SRE, DevOps | SRE | Security, Architect, QA | Product Owner, Client |
| Gate 0 | Architect, Security, SRE, QA | Product Owner | Client | Delivery Lead |

# 4. Top-risk register

| ID | Risk | Rating | Owner | Treatment | Review |
|---|---|---|---|---|---|
| RISK-01 | Production and business decisions unsigned | Critical | Product Owner | Escalate; obtain dated owners; keep Gate 0 NO-GO | Weekly |
| RISK-02 | API/event contracts not frozen | Critical | Architect / Backend | Close P0-02/P0-03; enforce breaking/consumer checks | Weekly |
| RISK-03 | Live staging and managed-cloud restore unproven | Critical | SRE | Obtain accounts/infrastructure; run staging restore | Weekly |
| RISK-04 | Real client extract unavailable | High | Data lead / Client | Request redacted extract; rerun reconciliation | Weekly |
| RISK-05 | Customer-code self-verification remains unsafe | High | Service head / Security | Sign D-04 and implement customer-held delivery | Weekly |
| RISK-06 | Legal/provider/privacy closure remains open | High | Security / Legal | Close DPO/legal and provider residency/DPA evidence | Weekly |
| RISK-07 | Live on-call bridge/rota unavailable | High | SRE / Security | Name responders and tabletop exercise | Weekly |
| RISK-08 | Scope creep bypasses change control | High | Product Owner | BRD/build-BRD/backlog/discovery sequence | Weekly |
| RISK-09 | Key-person concentration | Medium | Delivery Lead | Pair, document handoffs and deputies | Weekly |
| RISK-10 | Pilot UAT/device readiness undefined | Medium | QA / Android lead | Complete P0-30 after P0-29 | Weekly |

# 5. Risk treatment rules

- Every risk has one accountable owner and one or more dated treatments.
- Critical/high risks are reported at weekly Architecture Review Board.
- A risk cannot be closed by “accepted” unless the acceptance names an approver and expiry/review date.
- Threat/DPIA risks remain linked to their source registers; P0-29 does not duplicate or downgrade them.
- A new discovery enters §6 of Doc 07 and then BRD/build-BRD/backlog change control.

# 6. Review and escalation

| Event | Timing | Output |
|---|---|---|
| Weekly ARB | Weekly | Risk movement, decisions, blockers and action owners |
| Gate re-entry | On evidence closure | Re-run Doc 42 scorecard and no critical blockers |
| P0-30 | After P0-29 | Pilot device, UAT and exit-metric plan |
| External decision delay | Weekly until closure | Escalate to client executive/ARB |

# 7. Verification

P0-29 evidence includes:

- 149 backlog rows checked;
- zero missing owner fields;
- nine RACI workstreams;
- ten top risks with owner, treatment and weekly review;
- five checker tests;
- CI validation integrated through the contract-parity job.

**Status:** P0-29 is complete as the backlog/RACI/risk register refresh. P0-30 is the remaining internal P0 task and must not begin until P0-29 evidence is recorded in the WIP tracker.
