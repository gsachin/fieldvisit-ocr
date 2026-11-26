---
title: "Anita Field Service Platform — Build BRD Pack"
subtitle: "Program index, surface allocation and cross-surface contracts"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Build-level split of the consolidated Anita Medical field service BRD v2.2"
keywords: "build BRD, program index, Android, dashboard, microservices, website catalogue"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document title | Anita Field Service Platform — Build BRD Pack: Program Index |
| Document version | 1.0 |
| Status | For build planning and estimation |
| Date | 26 November 2026 |
| Client | Anita Medical Systems Pvt. Ltd. |
| Prepared by | Business Analysis / Product Owner |
| Source baseline | `Anita_Medical_Field_Service_BRD_v2.2.docx` and `.md` (consolidated BRD, 26 November 2026) |
| Build documents | 01 Dashboard, 02 Backend Microservices, 03 Android App, 04 Website/Catalogue Portal |
| Related | `hld.md`, `lld.md`, `openapi.json`, `brd-traceability.md`, `docs/archive/brd/` |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | Business Analysis / Product Owner | Initial build-level split of consolidated BRD v2.2 into four surface BRDs plus this program index |

## Purpose

The consolidated BRD v2.2 defines **what** the platform must do. This pack defines **who builds which part**:

1. **Dashboard BRD** — the internal operations console.
2. **Backend Microservices BRD** — domain APIs, service boundaries, data ownership and integrations.
3. **Android App BRD** — the field engineer's mobile application.
4. **Website/Catalogue Portal BRD** — the public product catalogue (R3, subject to decision).

This index is the control document for the pack. It records the surface split, the release map, the cross-surface contracts and the full requirement allocation. **It adds no business scope.** If a build gap or new requirement is discovered, it is raised against the consolidated v2.2 first, then propagated to the affected build BRD.

---

# 1. Document set

| Document | Primary users | Build scope | Main releases |
|---|---|---|---|
| **00 Program Index** (this) | Business owner, delivery lead, architects, QA lead | Allocation, contracts, sequencing, traceability | All |
| **01 Dashboard BRD** | Reporting managers, master-data admins, inventory users, finance, website admins, system admins | Approvals, master data, inventory, quotations/POs, reports, audit, administration, catalogue publication | R1.1–R3 |
| **02 Backend Microservices BRD** | Backend engineers, integration engineers, SRE, security | Domain services, APIs, data ownership, events, integrations, migration | R1.1–R3 |
| **03 Android App BRD** | Field service engineers, field supervisors | Capture, ticket execution, materials, quotation at site, completion, offline | R1.1–R2 |
| **04 Website/Catalogue Portal BRD** | Public visitors, marketing/website owner | Approved catalogue display, search, product detail, enquiry | R3 |

The split is by **surface and build team**, not by business domain. The consolidated BRD remains the single business source; the build BRDs are delivery contracts.

---

# 2. System context

```text
   Android field app ───────────────┐
                                    │
   Operations dashboard ────────────┼──► API gateway / BFF ──► Domain services
                                    │          │                    │
   Website catalogue (R3) ──────────┘          │                    ├── PostgreSQL per service
                                               │                    ├── Object storage
                                               │                    └── Event bus / outbox
                                               │
                              External: SMS, email, WhatsApp, OCR/LLM,
                              geocoder, push, website CMS
```

## 2.1 Surface responsibilities

| Surface | Owns | Does not own |
|---|---|---|
| **Android app** | Field capture, on-device OCR, review, ticket execution, materials, quotation at site, completion evidence, customer code entry, feedback, offline queue | Master-data approval, inventory approval, financial approval, reporting, configuration |
| **Dashboard** | Approvals, master data, assignment, inventory decisions, quotation/PO approval and release, reports, audit, users, configuration, catalogue publication | Field capture, on-device OCR, offline field queue |
| **Backend services** | Domain rules, APIs, data ownership, identifiers, approvals, ledger, document storage, notifications, audit, integrations | User interface |
| **Website/Catalogue** | Public display of approved catalogue fields, search and enquiry | Operational data, customer records, service history, inventory, pricing unless approved |

## 2.2 Other portals — assessment

| Portal | Decision | Reason |
|---|---|---|
| **Website / Catalogue Portal** | **Build in R3**, subject to D-06 and OQ-13 | FR-031/FR-032 require approved catalogue publication. It is a public marketing surface, not an operations console. |
| **Customer / Owner Verification Portal** | **Do not build now** | The customer receives a six-digit code by SMS/WhatsApp/phone and has no login (BR-21). A separate portal would add identity, consent and support cost without solving a current requirement. Revisit only if self-service report download is funded. |
| **Dealer / Partner Portal** | **Out of scope** | No requirement in v2.2. Dealer access, pricing and stock sharing need a separate business case. |
| **Admin / Configuration Console** | **Part of Dashboard** | FR-036/FR-038 are dashboard modules; a separate admin portal would fragment role and audit controls. |
| **Billing / Finance Portal** | **Part of Dashboard, if approved** | FR-061 is a decision (D-06); if approved, it is a dashboard module with finance role gates. |

---

# 3. Release map

| Release | Surfaces | Build outcomes | Gate |
|---|---|---|---|
| **R1.1 — Process parity** | Android, Dashboard, Backend | Identifier model, ticket types, creation paths, PMS, Survey, Installation, job status, assignment, observations, service report, customer-held code, address/voice, role visibility | UAT-13–UAT-20, UAT-25–UAT-28 pass; pilot-ready on 10 devices |
| **R1.2 — Inventory and commercial** | Android, Dashboard, Backend | Part master with price/GST/image/barcode, availability, quotation/PO/email/WhatsApp, configurable approvals, inventory dashboard | UAT-21–UAT-24 pass; GST and templates signed off |
| **R2 — Assurance and administration** | Dashboard, Backend, Android | Reports, exports, audit viewer, notification delivery, offline queue, user/admin configuration | UAT-29/UAT-30 pass; NFR-04/06 measured; retention live |
| **R3 — Optional** | Website, Backend, Dashboard | Catalogue publication/sync, billing, decision-support analytics | Catalogue privacy test; D-06 and OQ-29 decided |

**Cross-surface rule:** a release is not accepted if a Must requirement on any surface in that release is open.

---

# 4. Cross-surface contracts

These contracts must be agreed before parallel build starts. They are owned by the Backend Microservices BRD and consumed by the clients.

| Contract | Owner | Consumers | Rule |
|---|---|---|---|
| **Identifier model** | Backend (Identity/Master/Ticket) | Android, Dashboard, Website | Customer/Centre CRM ID, Equipment CRM ID, Ticket ID/Job ID and Service Report No. are distinct. Ticket ID is the primary operational identifier; CRM IDs display alongside it; no label is reused. D-02 confirms formats. |
| **Job status** | Backend (Ticket) | Android, Dashboard | Parts Awaited (app: Parts Request), Incomplete, Under Observation, Complete; incompletion reasons as §6.4 of v2.2. D-07 confirms labels. |
| **Ticket lifecycle** | Backend (Ticket) | Android, Dashboard | Draft → Submitted → Pending approval → Approved → In progress → Awaiting information → Completed; Rejected and Cancelled terminal; return-for-correction sets approval state `returned`. |
| **Authentication** | Backend (IAM) | Android, Dashboard | Android uses a user JWT; dashboard uses an HTTP-only session cookie plus a server-side BFF service key; service-to-service calls use workload identity/service credentials, never a user token. |
| **API contract** | Backend (Gateway) | All | OpenAPI per service, `/v1`, problem+JSON errors, `Idempotency-Key` on writes, cursor pagination, request IDs, UTC timestamps. |
| **Evidence and documents** | Backend (Document) | Android, Dashboard | Original evidence immutable; MIME/size checks; authorised retrieval; retention and deletion per NFR-02. |
| **Customer code** | Backend (Completion + Notification) | Android, customer | Six digits, hashed, TTL and attempt limits, delivered to the customer, never displayed to the engineer before entry. |
| **Service report** | Backend (Completion) | Android, Dashboard | Generated from the ticket, numbered, stored as a PDF, signatures/stamp captured, downloadable from the dashboard. |
| **Events** | Backend | All | Transactional outbox; at-least-once delivery; idempotent consumers; dead-letter queue and replay. |
| **Audit** | Backend (Audit) | Dashboard | Every governed action writes actor, time, before/after, reason and request ID. |
| **Data ownership** | Backend | All | No shared database across services; reference data is read through APIs or events. |

---

# 5. Requirement allocation

Every consolidated functional requirement (FR-001–FR-068) has exactly one **primary surface** and zero or more **supporting surfaces**. The primary surface owns the user-facing build and the acceptance test for that requirement; supporting surfaces provide the views, actions or contracts they need.

| Primary surface | Consolidated FRs | Count |
|---|---|---:|
| Android app | FR-001, 004, 006, 007, 010, 013, 014, 015, 017, 018, 023, 024, 028, 029, 040, 041, 043, 044, 045, 046, 047, 048, 050, 052, 053, 055, 062, 064, 066 | 29 |
| Backend | FR-002, 003, 005, 008, 009, 011, 012, 019, 021, 022, 025, 027, 032, 033, 034, 037, 042, 056, 058, 060, 063, 067, 068 | 23 |
| Dashboard | FR-016, 020, 026, 030, 035, 036, 038, 039, 049, 051, 054, 057, 059, 061, 065 | 15 |
| Website | FR-031 | 1 |
| **Total** | **FR-001–FR-068** | **68** |

The full matrix is in Appendix A. The build BRDs repeat their own slice and trace every build requirement back to the consolidated FR.

---

# 6. Build sequencing and dependencies

## 6.1 Critical path

1. **Contracts and identity** — identifier model, job status, API standards, authentication and data ownership.
2. **Master data** — centre, address, model, equipment and Ticket type.
3. **Field transaction** — ticket creation, assignment, observations, materials.
4. **Commercial** — quotation, GST, PO and release.
5. **Completion** — service report, verification, feedback and history.
6. **Assurance** — reports, audit, notifications, offline and administration.
7. **Catalogue** — publication projection and public site.

## 6.2 Parallel workstreams

| Workstream | Depends on | Can start when |
|---|---|---|
| Backend identity, document and audit services | Contract sign-off | Immediately |
| Android shell, auth and capture | IAM API contract | Identity contract frozen |
| Dashboard shell and queues | IAM/BFF contract | Identity contract frozen |
| Centre/master services and screens | Identifier and master contracts | §4 signed off |
| Ticket and field execution | Master data APIs | Centre/equipment APIs available |
| Inventory and commercial | Ticket and material contracts | Ticket lifecycle stable |
| Completion and service report | Ticket, document and notification contracts | Ticket in-progress flow stable |
| Reports and administration | Event/audit contracts | R1.1 data model stable |
| Website catalogue | Catalogue projection and CMS decision | R3 decision |

## 6.3 Build sequencing rule

The current backend is a **modular monolith** with service-aligned modules and 47 `/v1` operations. The target microservice boundaries in the Backend BRD are a decomposition, not a claim that independent services already exist. The recommended path is a strangler migration: keep the working monolith until each service has a stable contract, then extract the service behind the gateway. This avoids a big-bang rewrite and preserves the 114-test baseline.

---

# 7. Program decisions and open questions

| ID | Decision | Affects | Blocks |
|---|---|---|---|
| D-01 | Ticket-type catalogue and PMS/AMC mapping | Android, Dashboard, Backend | R1.1 |
| D-02 | Identifier hierarchy and formats | All surfaces | R1.1 — blocking |
| D-03 | GST quotation, PO and service-report templates | Android, Dashboard, Backend | R1.1–R1.2 |
| D-04 | Customer-held code generation and delivery | Android, Backend | R1.1 |
| D-05 | Part master, prices, barcode and image source | Dashboard, Android, Backend | R1.2 |
| D-06 | Catalogue and billing funding | Website, Dashboard, Backend | R3 |
| D-07 | Job-status and incompletion-reason labels | Android, Dashboard, Backend | R1.1 |
| D-08 | WhatsApp outbound delivery | Backend, Dashboard | R1.2 |
| OQ-29 | Decision-support definition | Backend, Dashboard | R3 candidate |
| OQ-30 | Organisation/customer-group hierarchy | Backend, Dashboard | R1.1 |
| OQ-31 | Service Report numbering | Backend, Android, Dashboard | R1.1 |

No build BRD may silently resolve a decision. If a build needs an answer before the business decision is made, the build BRD records an assumption and marks the dependency.

---

# 8. Change control and traceability

1. **Baseline:** consolidated BRD v2.2 is the business source of truth.
2. **Derived documents:** this pack is version 1.0, derived from v2.2. It does not change v2.2 scope.
3. **Change path:** new or changed business requirement → v2.2 change request → approval → update the affected build BRD(s) and this index.
4. **Build IDs:** each build BRD uses its own prefix (`DB-`, `API-`/service prefix, `AND-`, `WEB-`). Every row carries the consolidated `FR-xxx` mapping.
5. **Acceptance:** build acceptance is by surface UAT plus the consolidated UAT scenarios referenced in each BRD.
6. **Archive:** historical BRDs are in `docs/archive/brd/`; build BRDs are versioned in `docs/build-brds/`.

---

# Appendix A — Full requirement allocation matrix

| FR | Capability | Primary surface | Supporting surfaces |
|---|---|---|---|
| FR-001 | Centre intake and evidence | Android | Backend, Dashboard |
| FR-002 | Identity, roles and access | Backend | Android, Dashboard |
| FR-003 | Evidence storage and retrieval | Backend | Android, Dashboard |
| FR-004 | GPS, timestamp and location | Android | Backend |
| FR-005 | Address enrichment | Backend | Android, Dashboard |
| FR-006 | OCR and field extraction | Android | Backend |
| FR-007 | Review and correction | Android | Backend, Dashboard |
| FR-008 | Proposed versus approved data | Backend | Android, Dashboard |
| FR-009 | Duplicate detection | Backend | Android, Dashboard |
| FR-010 | Centre update and version history | Android | Dashboard, Backend |
| FR-011 | Address master | Backend | Dashboard |
| FR-012 | Centre master | Backend | Android, Dashboard |
| FR-013 | Nameplate and equipment evidence | Android | Backend, Dashboard |
| FR-014 | Equipment extraction and confirmation | Android | Backend |
| FR-015 | Model search and manual entry | Android | Backend |
| FR-016 | Model master administration | Dashboard | Backend |
| FR-017 | Ticket-type catalogue | Android | Dashboard, Backend |
| FR-018 | Ticket creation and Ticket ID | Android | Backend |
| FR-019 | Approval rules | Backend | Dashboard |
| FR-020 | Approval queue and decisions | Dashboard | Android, Backend |
| FR-021 | Notifications and events | Backend | Android, Dashboard |
| FR-022 | Ticket lifecycle and statuses | Backend | Android, Dashboard |
| FR-023 | Material evidence | Android | Backend, Dashboard |
| FR-024 | Material line items | Android | Backend, Dashboard |
| FR-025 | Inventory ledger and balances | Backend | Dashboard, Android |
| FR-026 | Equipment service history | Dashboard | Android, Backend |
| FR-027 | Customer verification code | Backend | Android, Dashboard |
| FR-028 | Completion gate | Android | Backend, Dashboard |
| FR-029 | Feedback and brochure | Android | Backend, Dashboard |
| FR-030 | Reports, filters and exports | Dashboard | Backend |
| FR-031 | Website catalogue display | Website | Backend, Dashboard |
| FR-032 | Catalogue sync and status | Backend | Dashboard, Website |
| FR-033 | Audit trail | Backend | Dashboard |
| FR-034 | Exception handling | Backend | Android, Dashboard |
| FR-035 | Report exports | Dashboard | Backend |
| FR-036 | Configuration and templates | Dashboard | Backend |
| FR-037 | Role-based visibility | Backend | Android, Dashboard, Website |
| FR-038 | User, role and team administration | Dashboard | Backend |
| FR-039 | Engineer assignment and reassignment | Dashboard | Android, Backend |
| FR-040 | Address prefill and dashboard correction | Android | Backend, Dashboard |
| FR-041 | Voice input | Android | Backend |
| FR-042 | Identifier model | Backend | Android, Dashboard, Website |
| FR-043 | Creation paths by CRM ID, Ticket ID and city | Android | Backend, Dashboard |
| FR-044 | PMS without equipment | Android | Backend |
| FR-045 | Survey workflow | Android | Dashboard, Backend |
| FR-046 | New Installation workflow | Android | Dashboard, Backend |
| FR-047 | Job status and parts request | Android | Dashboard, Backend |
| FR-048 | Observations, checklist and voice | Android | Backend, Dashboard |
| FR-049 | Ticket search and filters | Dashboard | Android, Backend |
| FR-050 | Material availability lists | Android | Dashboard, Backend |
| FR-051 | Part master, price, GST and HSN | Dashboard | Backend, Android |
| FR-052 | Part image display | Android | Backend |
| FR-053 | Barcode scanning | Android | Backend |
| FR-054 | Inventory dashboard | Dashboard | Backend |
| FR-055 | Quotation creation | Android | Dashboard, Backend |
| FR-056 | Quotation delivery | Backend | Dashboard, Android |
| FR-057 | PO capture and parts release | Dashboard | Backend, Android |
| FR-058 | Quotation PDF and GST | Backend | Dashboard, Android |
| FR-059 | Quotation and PO register | Dashboard | Backend |
| FR-060 | Configurable approval workflow | Backend | Dashboard |
| FR-061 | Billing module | Dashboard | Backend |
| FR-062 | Service report upload | Android | Backend, Dashboard |
| FR-063 | Service report generation and numbering | Backend | Android, Dashboard |
| FR-064 | Close Job and replacement photos | Android | Backend, Dashboard |
| FR-065 | Audit viewer | Dashboard | Backend |
| FR-066 | Offline queue and sync | Android | Backend |
| FR-067 | Notification delivery | Backend | Android, Dashboard |
| FR-068 | Bulk import and data quality | Backend | Dashboard |

# Appendix B — Build document map

| Prefix | Document | Owner | Primary acceptance |
|---|---|---|---|
| 00 | Program Index | Business Analysis / delivery lead | Allocation and contracts approved |
| 01 | Dashboard BRD | Dashboard product owner | Dashboard UAT and role tests |
| 02 | Backend Microservices BRD | Backend lead / architect | API contract, integration and replay tests |
| 03 | Android App BRD | Mobile lead | Field UAT and offline tests |
| 04 | Website/Catalogue Portal BRD | Website owner | Catalogue privacy and publication tests |

# Appendix C — Glossary and references

| Term | Meaning |
|---|---|
| **CRM ID** | Customer/Centre identifier; not the visit identifier. |
| **Equipment CRM ID** | Asset identifier on the equipment sticker. |
| **Ticket ID / Job ID** | Primary operational identifier of one service visit or complaint. |
| **Service Report No.** | Document number of the completed service report. |
| **BFF** | Backend-for-frontend used by the dashboard. |
| **Outbox** | Transactional event table that guarantees a notification or domain event is not lost. |
| **Strangler migration** | Extracting services incrementally from the working monolith behind stable contracts. |

References: consolidated BRD v2.2 (`docs/Anita_Medical_Field_Service_BRD_v2.2.docx`), HLD, LLD, OpenAPI snapshot, `docs/archive/brd/`.
