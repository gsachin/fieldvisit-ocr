---
title: "Delivery Backlog"
subtitle: "Anita Field Service Platform — 149 build line items, owners, estimates and release gates"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Executable delivery backlog for the Anita Medical build BRDs"
keywords: "delivery backlog, estimates, release gates, field service, traceability"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-10-BL |
| Document version | 1.0 |
| Status | For delivery review and sizing |
| Date | 26 November 2026 |
| Source | Delta LLDs 01–04; build BRDs 00–04; BRD v2.2 |
| Baseline commit | `24a74bc` — delta and control-book pack |
| Owner | Product Owner / Delivery Lead |
| Change control | New scope enters BRD v2.2 first; this backlog cannot add requirements |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | Business Analysis / Product Owner | Initial 149-item backlog with owners, estimates, releases and gates |

---

# 1. Purpose and rules

This is the single delivery backlog for the four build surfaces. It converts every build line item into an executable row:

**Requirement → current state → release → module → owner → estimate → gate/test → execution status.**

Rules:

1. **One row per build line item.** The 149 IDs are the same IDs used in the delta LLDs. No ID is renamed or merged.
2. **Current state is frozen.** `I/P/W/M/D` are the review classifications from the delta pack. They do not change because work starts.
3. **Execution status is separate.** `Retained`, `Todo` and `Blocked` describe the build action, not the current state.
4. **No partial item is “done” until its residual is closed** and the gate/test evidence is linked.
5. **Implemented items are retained, not rebuilt.** They still need regression and contract checks; zero estimate does not mean zero test effort.
6. **Decision-gated items are blocked, not estimated as committed scope.** The blocker is named in the status column.
7. **No new scope.** A new requirement enters BRD v2.2 and the affected build BRD before it appears here.

## 1.1 Status definitions

| Field | Value | Meaning |
|---|---|---|
| Current | **I** | Implemented; behaviour meets the build requirement |
| Current | **P** | Partial; a working path exists but a field, branch, surface or control is missing |
| Current | **W** | Wrong; behaviour contradicts the requirement and must be corrected |
| Current | **M** | Missing; no working path |
| Current | **D** | Decision; cannot be designed until a business decision is made |
| Execution | **Retained** | Implemented baseline retained; regression only |
| Execution | **Todo** | Ready for sprint planning; may depend on Phase 0 or another row |
| Execution | **Blocked (reason)** | Cannot start or finish until the named decision is signed |
| Execution | **Done** | Work complete with linked test and gate evidence (not yet used) |

## 1.2 Estimate basis

| Size | Person-days | Typical use |
|---|---:|---|
| S | 2 | Field, label, small UI or contract change |
| M | 4 | Page/endpoint/screen with tests |
| L | 8 | Cross-layer feature or migration |
| XL | 14 | New domain module, offline queue, commercial engine or portal |

The estimate covers development, unit/contract tests and code review. It excludes:

- programme management, business analysis, design and UAT coordination;
- security/privacy review, penetration testing and remediation;
- cloud infrastructure, licences and provider onboarding;
- contingency and decision delay;
- client data cleansing and UAT participant time.

Add **30–35% programme overhead** for a funded plan. Estimates are **±50%** until D-01, D-02, D-03, D-04, D-05, D-07 and PD-03/04/05/10/11 are signed. The [Estimate Review](14_Estimate_Review_v1.0.md) narrows the reviewed development estimate to 638 days and recommends **965 P50 / 1,110 P80** for delivery. These are planning ranges, not commitments.

---

# 2. Summary

## 2.1 Current-state status by surface

| Surface | Line items | Implemented | Partial | Wrong | Missing | Decision |
|---|---:|---:|---:|---:|---:|---:|
| Dashboard | 30 | 8 | 10 | 2 | 9 | 1 |
| Backend | 75 | 16 | 25 | 7 | 25 | 2 |
| Android | 30 | 4 | 17 | 2 | 7 | 0 |
| Website | 14 | 0 | 0 | 0 | 13 | 1 |
| **Total** | **149** | **28** | **52** | **11** | **54** | **4** |

## 2.2 Release allocation

| Release | Items | Estimate (person-days) | Share | Gate |
|---|---:|---:|---:|---|
| Retained | 28 | 0 | — | Regression only |
| R1.1 | 52 | 254 | 42% | Gate A — process parity |
| R1.2 | 25 | 124 | 21% | Gate B — inventory and commercial |
| R2 | 24 | 112 | 19% | Gate C — assurance and administration |
| R3 | 16 | 52 | 9% | Gate D — catalogue (optional) |
| Decision | 4 | 56 | 9% | Decision gate — not committed |
| **Total** | **149** | **598** | **100%** | |

**Committed build (R1.1–R2):** 101 items, **490 baseline person-days**; **530 reviewed development days** (Doc 14). **Optional (R3 + decision):** 20 items, **108 person-days**. The optional estimate is not funded by this backlog.

**Reviewed estimate (Doc 14):** 638 development days after 16 line-item adjustments (+40): R1.1 274, R1.2 138, R2 118, R3 52, Decision 56. A 12% delivery reserve gives 715 delivery days; 35% programme overhead gives **965 P50 / 1,110 P80**. The T-shirt rows in §4 remain the baseline; Doc 14 is the funding estimate.

## 2.3 Execution status

| Execution | Items | Meaning |
|---|---:|---|
| Retained | 28 | Implemented baseline; regression only |
| Todo | 58 | Ready for planning; Phase 0 or another row may still gate start |
| Blocked | 63 | Awaiting a named business or production decision |
| Done | 0 | No build work has started |

**Blocked is not failure.** It is the correct state for 63 items whose design would otherwise encode an unapproved identifier, template, status label, code-delivery or provider choice.

## 2.4 Owner load (person-days, indicative)

| Owner role | Estimate (person-days) |
|---|---:|
| Backend | 258 |
| Frontend | 144 |
| Android | 80 |
| Backend lead | 50 |
| Android lead | 42 |
| Frontend lead | 20 |
| SRE | 4 |
| **Total** | **598** |

The load is not a staffing plan. It shows where the estimate concentrates; Phase 0 and the release plan must smooth it across the team.

**Reviewed owner load (Doc 14):** Backend 276, Frontend 150, Android 80, Backend lead 60, Android lead 48, Frontend lead 20, SRE 4 — **638 total**. The 35% programme overhead is additional and is not assigned to a line item.

---

# 3. Release gates

| Gate | Release | Mandatory evidence |
|---|---|---|
| **Gate 0** | Phase 0 | ADRs signed; contracts and event schemas agreed; threat model/DPIA approved; module boundaries CI-enforced; SoR/migration matrix tested; environments, CI/CD and observability live; Phase 0 scorecard green |
| **Gate A** | R1.1 — Process parity | UAT-13–20 and UAT-25–28 pass; no open Wrong item in R1.1 scope; identifier, customer-code and service-report controls pass security test; 10-device pilot with zero data loss and service-report compliance ≥98% |
| **Gate B** | R1.2 — Inventory and commercial | UAT-21–24 pass; GST output signed by finance; part master ≥95% complete; pilot stock variance <3%; quotation/PO register reconciles to the ledger |
| **Gate C** | R2 — Assurance and administration | Reports/exports, audit viewer, user/config admin and notification delivery pass UAT; DPDP retention/deletion test passes; DR exercise passes; 30-day SLO evidence |
| **Gate D** | R3 — Catalogue (optional) | Catalogue privacy test passes; D-06 funding signed; billing reconciliation signed if approved; SEO, accessibility and performance budgets met |

A release is not “done” when code merges. It is done when the gate evidence is linked in the WIP tracker and accepted by the Product Owner.

---

# 4. Line-item backlog

## 4.1 Dashboard (30 items)

| ID | Item / delta | Current | Release | Module | Owner | Est | Gate / test | Execution |
|---|---|---|---|---|---|---|---|---|
| DB-01 | Login, session restore and role guard | I | Retained | app/login; lib/auth | Frontend | — | Login/role regression | Retained |
| DB-02 | Role-filtered navigation and permitted modules | W | R1.1 | shell/nav | Frontend lead | S | Role matrix + direct-URL test | Todo |
| DB-03 | Centre approval queue and detail | I | Retained | approvals/queue | Frontend | — | Queue UAT | Retained |
| DB-04 | Submission review with OCR and evidence | I | Retained | approvals/submissions | Frontend | — | Submission UAT | Retained |
| DB-05 | Duplicate candidates and reasons | I | Retained | approvals | Frontend | — | Duplicate UAT | Retained |
| DB-06 | Centre search and detail | I | Retained | centres | Frontend | — | Centre UAT | Retained |
| DB-07 | Centre correction request form | P | R2 | centres/correction | Frontend | M | Correction UAT | Todo |
| DB-08 | Model master list and form | P | R1.2 | inventory/models | Frontend | M | Model CRUD test | Todo |
| DB-09 | Equipment tab and history page | P | R1.2 | centres/[id]/equipment | Frontend | M | Equipment UAT | Blocked (D-02) |
| DB-10 | Ticket search, filters and cursor pagination | W | R1.1 | tickets | Frontend lead | M | Search/pagination UAT | Todo |
| DB-11 | Ticket detail and approval actions | I | Retained | tickets/[id] | Frontend | — | Ticket UAT | Retained |
| DB-12 | Assignment selector and reason dialog | M | R1.1 | tickets/[id]/assignment | Frontend | M | Assignment UAT | Todo |
| DB-13 | Job-status panel and dates | M | R1.1 | tickets/[id]/job | Frontend | M | Job-status UAT | Blocked (D-07) |
| DB-14 | Inventory proposed queue and balances | I | Retained | inventory | Frontend | — | Inventory UAT | Retained |
| DB-15 | Part master with price, GST, HSN, media, barcode | M | R1.2 | inventory/materials | Frontend | L | Part-master UAT | Blocked (D-05) |
| DB-16 | Availability, variance and stock-value view | P | R1.2 | inventory/availability | Frontend | M | Availability UAT | Todo |
| DB-17 | Quotation list, detail, GST and approval | M | R1.2 | quotes | Frontend | L | Quote UAT | Blocked (D-03) |
| DB-18 | PO capture, document and release screens | M | R1.2 | purchase-orders | Frontend | L | PO UAT | Blocked (D-03) |
| DB-19 | Quotation/PO register with export | M | R2 | quotes/register | Frontend | M | Register UAT | Todo |
| DB-20 | Service-report panel, PDF and photos | P | R1.1 | tickets/[id]/report | Frontend | M | Report UAT | Blocked (D-03) |
| DB-21 | Completion-readiness panel and missing items | P | R1.1 | tickets/[id]/completion | Frontend | S | Completion UAT | Blocked (D-03, D-07) |
| DB-22 | Feedback display | I | Retained | tickets/[id] | Frontend | — | Feedback regression | Retained |
| DB-23 | Reports catalogue, filters and download | M | R2 | reports | Frontend | L | Report UAT | Todo |
| DB-24 | Audit viewer with before/after and export | P | R2 | audit | Frontend | M | Audit UAT | Todo |
| DB-25 | User administration and session revoke | P | R2 | admin/users | Frontend | M | User-admin UAT | Todo |
| DB-26 | Configuration sections for types, rules, templates | P | R2 | admin/config | Frontend | L | Config UAT | Todo |
| DB-27 | Import upload, dry run and error rows | M | R2 | admin/import | Frontend | M | Import UAT | Todo |
| DB-28 | Catalogue preview and sync monitor | M | R3 | catalogue | Frontend | S | Catalogue UAT | Blocked (D-06) |
| DB-29 | Notification outbox and delivery monitor | P | R2 | notifications | Frontend | M | Notification UAT | Todo |
| DB-30 | Billing views and finance role gates | D | Decision | billing | Frontend | XL | Billing UAT | Blocked (D-06) |

## 4.2 Backend microservices (75 items)

### IAM — Identity and Access

| ID | Item / delta | Current | Release | Module | Owner | Est | Gate / test | Execution |
|---|---|---|---|---|---|---|---|---|
| IAM-01 | Password login, JWT claims and inactive check | I | Retained | IAM | Backend | — | Auth regression | Retained |
| IAM-02 | mTLS/SPIFFE workload identity and actor token | P | R1.1 | IAM; GW | Backend lead | L | Identity/security test | Blocked (PD-04) |
| IAM-03 | Role/permission map, teams and scope | P | R1.1 | IAM | Backend | M | Role-matrix test | Todo |
| IAM-04 | User, role, team and session APIs | P | R2 | IAM | Backend | M | User-admin API test | Todo |
| IAM-05 | Audit for user, role and team changes | P | R2 | IAM; AUD | Backend | S | Audit test | Todo |
| IAM-06 | Refresh, rotation and revocation | P | R1.1 | IAM | Backend | M | Session test | Todo |

### DOC — Documents and evidence

| ID | Item / delta | Current | Release | Module | Owner | Est | Gate / test | Execution |
|---|---|---|---|---|---|---|---|---|
| DOC-01 | Attachment upload and metadata | I | Retained | DOC | Backend | — | Upload regression | Retained |
| DOC-02 | MIME allow-list, size limit and dedupe | I | Retained | DOC | Backend | — | MIME/dedupe test | Retained |
| DOC-03 | Authenticated metadata and content routes | I | Retained | DOC | Backend | — | Auth proxy test | Retained |
| DOC-04 | Retention, legal hold and deletion workflow | M | R2 | DOC | Backend | L | DPDP retention test | Blocked (PD-12) |
| DOC-05 | Evidence kinds and ticket/equipment links | P | R1.1 | DOC | Backend | M | Evidence UAT | Todo |

### SUB — Submission and extraction

| ID | Item / delta | Current | Release | Module | Owner | Est | Gate / test | Execution |
|---|---|---|---|---|---|---|---|---|
| SUB-01 | Submission create with message ID and location | I | Retained | SUB | Backend | — | Submission regression | Retained |
| SUB-02 | Correction PATCH retaining extraction | I | Retained | SUB | Backend | — | Correction regression | Retained |
| SUB-03 | Production OCR provider and confidence warnings | P | R1.1 | SUB | Backend | M | OCR failure test | Blocked (PD-11) |
| SUB-04 | Address resolve, PIN/locality and centre prefill | P | R2 | SUB | Backend | M | Address UAT | Blocked (PD-11) |
| SUB-05 | Weighted duplicate matching | I | Retained | SUB | Backend | — | Duplicate test | Retained |
| SUB-06 | Voice transcription endpoint and consent | M | R2 | SUB | Backend | L | Voice UAT | Blocked (PD-11) |
| SUB-07 | Extraction error taxonomy and next actions | P | R1.1 | SUB | Backend | S | Error-contract test | Todo |

### MST — Master data

| ID | Item / delta | Current | Release | Module | Owner | Est | Gate / test | Execution |
|---|---|---|---|---|---|---|---|---|
| MST-01 | Address master, PIN check and verification | I | Retained | MST | Backend | — | Address regression | Retained |
| MST-02 | Centre CRM ID, uniqueness and backfill | P | R1.1 | MST | Backend | L | Identifier/migration test | Blocked (D-02) |
| MST-03 | Centre change requests, decisions and audit | I | Retained | MST | Backend | — | Change-request regression | Retained |
| MST-04 | Equipment CRM ID and backfill | M | R1.1 | MST | Backend | M | Identifier/migration test | Blocked (D-02) |
| MST-05 | Model CRUD, validation and publication flag | P | R1.2 | MST | Backend | M | Model API test | Todo |
| MST-06 | Contract status, contract ref and software version | P | R1.2 | MST | Backend | S | Equipment API test | Todo |
| MST-07 | Equipment duplicate check and merge | M | R2 | MST | Backend | M | Merge test | Todo |
| MST-08 | Master-data import with dry run and commit | M | R1.2 | MST | Backend | L | Import test | Todo |

### TKT — Tickets

| ID | Item / delta | Current | Release | Module | Owner | Est | Gate / test | Execution |
|---|---|---|---|---|---|---|---|---|
| TKT-01 | Ticket-type catalogue and type rules | W | R1.1 | TKT | Backend lead | M | Type-catalogue test | Blocked (D-01) |
| TKT-02 | Ticket ID, CRM IDs and report-number model | W | R1.1 | TKT | Backend lead | XL | Identifier/migration test | Blocked (D-02) |
| TKT-03 | Job-status sub-state, times and cancel reason | P | R1.1 | TKT | Backend | M | Transition test | Blocked (D-07) |
| TKT-04 | Approval rules for material, quote and role | P | R1.2 | TKT | Backend | M | Approval-matrix test | Todo |
| TKT-05 | Assignment and reassignment with history | M | R1.1 | TKT | Backend | M | Assignment test | Todo |
| TKT-06 | Job status, parts request and ageing | M | R1.1 | TKT | Backend | M | Job-status test | Blocked (D-07) |
| TKT-07 | List search, filters, cursor and stable sort | P | R1.1 | TKT | Backend | M | Search-contract test | Todo |
| TKT-08 | Observations with checklist and transcript ref | M | R1.1 | TKT | Backend | M | Observation test | Todo |
| TKT-09 | Approval queue and decisions | I | Retained | TKT | Backend | — | Approval regression | Retained |
| TKT-10 | Report, verification, quote and PO history events | P | R1.2 | TKT | Backend | S | History test | Todo |

### INV — Inventory

| ID | Item / delta | Current | Release | Module | Owner | Est | Gate / test | Execution |
|---|---|---|---|---|---|---|---|---|
| INV-01 | Part master fields, price, GST, HSN and category | P | R1.2 | INV | Backend | M | Part-master test | Blocked (D-05) |
| INV-02 | Part image and barcode lookup | M | R1.2 | INV | Backend | M | Barcode test | Blocked (D-05) |
| INV-03 | Material line with serial and price snapshot | I | Retained | INV | Backend | — | Material regression | Retained |
| INV-04 | Proposed/approved ledger and computed balances | I | Retained | INV | Backend | — | Ledger regression | Retained |
| INV-05 | Availability, min-level and variance queries | P | R1.2 | INV | Backend | M | Availability test | Todo |
| INV-06 | Signed adjustment and negative-stock guard | W | R1.2 | INV | Backend | M | Ledger/negative test | Todo |

### COM — Commercial

| ID | Item / delta | Current | Release | Module | Owner | Est | Gate / test | Execution |
|---|---|---|---|---|---|---|---|---|
| COM-01 | Quotation tables, lines, status and API | M | R1.2 | COM | Backend | L | Quote API test | Blocked (D-03) |
| COM-02 | GST split, amount in words, PDF template | M | R1.2 | COM | Backend | L | GST/PDF test | Blocked (D-03) |
| COM-03 | Email/WhatsApp delivery log and resend | M | R1.2 | COM | Backend | M | Delivery test | Blocked (D-03, D-08) |
| COM-04 | PO tables, mandatory fields and document | M | R1.2 | COM | Backend | L | PO API test | Blocked (D-03) |
| COM-05 | Release linking quote, PO and material | M | R1.2 | COM | Backend | M | Release test | Todo |
| COM-06 | Quotation/PO register, conversion and ageing | M | R2 | COM | Backend | M | Register test | Todo |
| COM-07 | Invoices, payments and credit notes | D | Decision | COM | Backend | XL | Billing test | Blocked (D-06) |

### CMP — Completion and service report

| ID | Item / delta | Current | Release | Module | Owner | Est | Gate / test | Execution |
|---|---|---|---|---|---|---|---|---|
| CMP-01 | Customer-held code, hashed, no engineer display | W | R1.1 | CMP; NTF | Backend lead | L | Code/security test | Blocked (D-04) |
| CMP-02 | Service report, number, template, PDF and photos | M | R1.1 | CMP; DOC | Backend lead | L | Report test | Blocked (D-03) |
| CMP-03 | Completion gate with job status and report | W | R1.1 | CMP | Backend | M | Gate test | Blocked (D-03, D-07) |
| CMP-04 | Feedback after completion and brochure | I | Retained | CMP | Backend | — | Feedback regression | Retained |
| CMP-05 | Equipment history by ticket/material/event | I | Retained | CMP | Backend | — | History regression | Retained |
| CMP-06 | Close Job outcome and reason | P | R1.1 | CMP | Backend | S | Outcome test | Blocked (D-07) |

### NTF — Notifications

| ID | Item / delta | Current | Release | Module | Owner | Est | Gate / test | Execution |
|---|---|---|---|---|---|---|---|---|
| NTF-01 | Outbox dispatcher with template rendering | P | R1.1 | NTF | Backend | L | Dispatch test | Todo |
| NTF-02 | SMS, email, WhatsApp and push adapters | M | R1.1 | NTF | Backend | L | Channel test | Blocked (PD-11, D-08) |
| NTF-03 | Attempts, backoff, DLQ and delivery status | M | R1.1 | NTF | Backend | M | Retry/DLQ test | Todo |
| NTF-04 | Customer code delivery and no code in payload | M | R1.1 | NTF | Backend | M | Code-delivery test | Blocked (D-04) |
| NTF-05 | Audit notification request and outcome | P | R2 | NTF; AUD | Backend | S | Notification audit test | Todo |

### RPT — Reporting and catalogue

| ID | Item / delta | Current | Release | Module | Owner | Est | Gate / test | Execution |
|---|---|---|---|---|---|---|---|---|
| RPT-01 | Report catalogue, queries, filters and freshness | M | R2 | RPT | Backend | L | Report API test | Todo |
| RPT-02 | Export jobs, formats, download and audit | M | R2 | RPT | Backend | M | Export test | Todo |
| RPT-03 | Allow-listed catalogue projection | M | R3 | RPT | Backend | M | Privacy projection test | Blocked (D-06) |
| RPT-04 | Catalogue sync, last-sync, errors and retry | M | R3 | RPT | Backend | M | Sync test | Blocked (D-06) |
| RPT-05 | Decision-support analytics | D | Decision | RPT | Backend | XL | Decision-support test | Blocked (OQ-29) |

### AUD — Audit and events

| ID | Item / delta | Current | Release | Module | Owner | Est | Gate / test | Execution |
|---|---|---|---|---|---|---|---|---|
| AUD-01 | Audit log on governed actions | I | Retained | AUD | Backend | — | Audit coverage test | Retained |
| AUD-02 | Audit query, filters and export | P | R2 | AUD | Backend | M | Audit query test | Todo |
| AUD-03 | Actor-scoped idempotency and conflict | W | R1.1 | AUD; GW | Backend | M | Replay/collision test | Todo |
| AUD-04 | Integration events, DLQ, replay and alerting | M | R1.1 | AUD | Backend | L | Event/DLQ test | Todo |
| AUD-05 | Import batch and row audit | M | R2 | AUD | Backend | S | Import audit test | Todo |

### GW — Gateway and platform

| ID | Item / delta | Current | Release | Module | Owner | Est | Gate / test | Execution |
|---|---|---|---|---|---|---|---|---|
| GW-01 | Per-service OpenAPI and contract tests | P | R1.1 | GW | Backend lead | M | Contract test | Todo |
| GW-02 | Rate limits, 429 and protected docs | W | R1.1 | GW | Backend | M | Rate-limit test | Todo |
| GW-03 | Request IDs and problem+JSON | I | Retained | GW | Backend | — | Error-contract regression | Retained |
| GW-04 | BFF workload identity and actor scope | P | R1.1 | GW; IAM | Backend lead | M | BFF identity test | Blocked (PD-04) |
| GW-05 | Metrics, traces, alerts and dashboards | P | R1.1 | GW | SRE | M | Observability/SLO test | Todo |

## 4.3 Android app (30 items)

| ID | Item / delta | Current | Release | Module | Owner | Est | Gate / test | Execution |
|---|---|---|---|---|---|---|---|---|
| AND-01 | Encrypted session, refresh and 401 policy | P | R1.1 | :core:security; :core:session | Android lead | M | Session/401 test | Todo |
| AND-02 | Role-aware home with assignment and sync status | P | R1.1 | :feature:home | Android | S | Home role test | Todo |
| AND-03 | Camera/gallery capture, OCR and extract | I | Retained | :feature:capture | Android | — | Capture UAT | Retained |
| AND-04 | Centre review, warnings and PATCH | I | Retained | :feature:centre | Android | — | Review UAT | Retained |
| AND-05 | Address prefill from centre and PIN/locality | P | R2 | :feature:centre | Android | S | Address UAT | Todo |
| AND-06 | Speech-to-text with transcript review | M | R2 | :feature:observation | Android | L | Voice UAT | Blocked (PD-11) |
| AND-07 | Link-to-existing and update proposal | P | R1.1 | :feature:centre | Android | M | Duplicate UAT | Todo |
| AND-08 | Proposal detail and update entry | P | R1.1 | :feature:centre | Android | S | Proposal UAT | Todo |
| AND-09 | Equipment CRM ID, contract/SW and evidence link | P | R1.1 | :feature:equipment | Android | M | Equipment UAT | Blocked (D-02) |
| AND-10 | Model search, manual entry and equipment save | I | Retained | :feature:equipment | Android | — | Equipment regression | Retained |
| AND-11 | Creation paths by CRM, follow-up, city and type | P | R1.1 | :feature:ticket | Android lead | L | Creation UAT | Blocked (D-01, D-02) |
| AND-12 | Ticket-type catalogue and specialised forms | P | R1.1 | :feature:ticket | Android | M | Type UAT | Blocked (D-01) |
| AND-13 | Ticket search, filters and cursor pagination | P | R1.1 | :feature:ticket | Android | M | Search UAT | Todo |
| AND-14 | Job-status panel, reasons and dates | M | R1.1 | :feature:ticket | Android | M | Job UAT | Blocked (D-07) |
| AND-15 | Observation text, checklist and voice transcript | P | R1.1 | :feature:observation | Android lead | L | Observation UAT | Todo |
| AND-16 | Availability, price/GST and part media | P | R1.2 | :feature:material | Android | M | Material UAT | Blocked (D-05) |
| AND-17 | Serial number, stock location and price snapshot | P | R1.2 | :feature:material | Android | S | Material UAT | Todo |
| AND-18 | Quotation lines, GST, submit and status | M | R1.2 | :feature:quote | Android | L | Quote UAT | Blocked (D-03) |
| AND-19 | PO/delivery status and resend | M | R1.2 | :feature:quote | Android | S | PO UAT | Todo |
| AND-20 | Service report capture, number and download | P | R1.1 | :feature:completion | Android lead | L | Report UAT | Blocked (D-03) |
| AND-21 | Customer code entry only, no display | W | R1.1 | :feature:completion | Android | M | Code/security UAT | Blocked (D-04) |
| AND-22 | Close Job outcome, reason and missing items | P | R1.1 | :feature:completion | Android | S | Completion UAT | Blocked (D-07) |
| AND-23 | Feedback rating and comment | I | Retained | :feature:feedback | Android | — | Feedback regression | Retained |
| AND-24 | Equipment history screen | P | R2 | :feature:history | Android | M | History UAT | Todo |
| AND-25 | FCM push, deep links and in-app list | M | R2 | :core:notifications | Android | M | Notification UAT | Blocked (PD-11) |
| AND-26 | Offline action graph, queue and conflict UI | M | R1.1 | :core:database; :core:data | Android lead | XL | Offline UAT | Todo |
| AND-27 | Encrypted token store and 401 clearing | W | R1.1 | :core:security | Android | M | Security test | Todo |
| AND-28 | Role/team scope and cache isolation | P | R1.1 | :core:session | Android | M | Role UAT | Todo |
| AND-29 | Barcode scan, lookup and fallback | M | R1.2 | :feature:material | Android | M | Barcode UAT | Blocked (D-05) |
| AND-30 | Evidence kinds, upload retry and cleanup | P | R1.1 | :core:capture; :core:data | Android | M | Attachment UAT | Todo |

## 4.4 Website / Catalogue (14 items)

| ID | Item / delta | Current | Release | Module | Owner | Est | Gate / test | Execution |
|---|---|---|---|---|---|---|---|---|
| WEB-01 | Catalogue landing and featured models | M | R3 | web/catalogue | Frontend | M | Route test | Blocked (D-06) |
| WEB-02 | Catalogue search and filters | M | R3 | web/catalogue | Frontend | M | Search test | Blocked (D-06) |
| WEB-03 | Product detail from approved projection | M | R3 | web/catalogue | Frontend | M | Product test | Blocked (D-06) |
| WEB-04 | Enquiry CTA with consent and spam control | M | R3 | web/catalogue | Frontend | M | Enquiry test | Blocked (D-06) |
| WEB-05 | Approved-projection only; no private fields | M | R3 | web/catalogue | Frontend | S | Privacy projection test | Blocked (D-06) |
| WEB-06 | Publish/webhook/scheduled sync | M | R3 | web/sync | Backend | M | Sync test | Blocked (D-06) |
| WEB-07 | Sync status and error handling | M | R3 | web/sync | Frontend | S | Failure test | Blocked (D-06) |
| WEB-08 | SEO metadata, canonical and sitemap | M | R3 | web/catalogue | Frontend | S | SEO audit | Blocked (D-06) |
| WEB-09 | WCAG 2.1 AA accessibility | M | R3 | web/catalogue | Frontend | M | Accessibility audit | Blocked (D-06) |
| WEB-10 | Responsive 360–1920 and performance budgets | M | R3 | web/catalogue | Frontend | M | Performance test | Blocked (D-06) |
| WEB-11 | 404, empty, unavailable and error states | M | R3 | web/catalogue | Frontend | M | UX state test | Blocked (D-06) |
| WEB-12 | Consent-aware minimal analytics | M | R3 | web/catalogue | Frontend | S | Privacy review | Blocked (D-06) |
| WEB-13 | CMS versus headless/static rendering decision | D | Decision | web/platform | Frontend lead | XL | CMS decision | Blocked (D-06, OQ-13) |
| WEB-14 | No operational data; security headers | M | R3 | web/platform | Frontend | S | Privacy/security scan | Blocked (D-06) |

---

# 5. Critical path and dependencies

| Dependency | Blocks | Why |
|---|---|---|
| **D-01** ticket-type catalogue | TKT-01, AND-11, AND-12, DB-26 content | The wrong seed cannot be migrated safely without the confirmed types and PMS/AMC mapping |
| **D-02** identifier hierarchy and formats | TKT-02, MST-02, MST-04, AND-09/11, DB-09, CMP-02 | Changes schema, APIs, screens, documents and migration |
| **D-03** GST quotation, PO and service-report templates | CMP-02/03, COM-01/02/03/04, DB-17/18/20/21, AND-18/20 | Prevents building a legacy or non-compliant document format |
| **D-04** customer code generation and delivery | CMP-01, NTF-04, AND-21 | Determines who holds the code and which channel delivers it |
| **D-05** part master, prices, barcode and image | INV-01/02, DB-15, AND-16/29 | Prevents importing an incomplete or incorrect catalogue |
| **D-07** job-status and incompletion labels | TKT-03/06, CMP-03/06, DB-13/21, AND-14/22 | Status labels appear in the app, report and gate |
| **PD-03/PD-04** identity and workload identity | IAM-02, GW-04, AND-01/27, DB-01 | Production session and service identity |
| **PD-11** providers | SUB-03/04/06, NTF-02, AND-06/25 | OCR, geocoder, SMS, email, WhatsApp and push |
| **PD-12** retention | DOC-04 | DPDP retention, legal hold and deletion |
| **D-06 / OQ-29** optional scope | R3 and all decision items | Catalogue, billing and decision support are not funded |

**Critical path to R1.1:** Gate 0 → D-01/D-02/D-04/D-07 signed → identifier and job-status contracts → backend migrations → Android/dashboard identifier and code flows → service-report template (D-03) → UAT-13–20 and 25–28 → Gate A.

**Data migration is on the critical path.** Centre CRM IDs, Equipment CRM IDs, ticket mapping and service-report numbering must be rehearsed against a production-like extract before any uniqueness constraint is enforced.

---

# 6. Update protocol

1. The **WIP tracker (Doc 07)** is the task board; this document is the line-item board. A workstream can be “in progress” while its line items remain `Todo`.
2. Update a row only after a merge or an approved test result. Put the evidence link in the WIP tracker; do not paste customer data into the backlog.
3. An item becomes `Done` only when its gate/test passes and the Product Owner accepts the residual closure.
4. A discovered item gets a `DISC-###` ID in Doc 07. If it changes build scope, it enters BRD v2.2/build BRD first, then gets a row here; do not silently expand an existing row.
5. Blocked items move to `Todo` only when the named decision is signed and recorded in the ADR/decision register.
6. Re-estimate after Gate 0 and at each release gate. Keep the original estimate for variance reporting.

---

# 7. Assumptions and exclusions

- Client subject-matter experts are available for D-01–D-08 and UAT within the release window.
- Existing CRM extracts, item master, price list and open tickets are provided before R1.1 migration.
- The pilot is 10 engineers for at least two weeks and at least 200 tickets.
- The mobile app remains Android-only; iOS is out of scope.
- WhatsApp inbound intake remains withdrawn; outbound delivery is subject to D-08.
- Website/catalogue, billing and decision support are R3 and unfunded until D-06/OQ-29.
- Estimates exclude programme overhead, vendor licences, penetration testing, cloud consumption and client data cleansing.
- The 28 retained items still require regression coverage in every release; their zero estimate is not a zero test cost.

# Appendix A — Coverage check

| Surface | Build BRD items | Backlog rows | Covered |
|---|---:|---:|---|
| Dashboard | 30 | 30 | Yes |
| Backend | 75 | 75 | Yes |
| Android | 30 | 30 | Yes |
| Website | 14 | 14 | Yes |
| **Total** | **149** | **149** | **Yes** |

The ID set is identical to the delta LLD registers; no item is dropped, merged or duplicated.
