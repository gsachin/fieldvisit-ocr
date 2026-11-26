---
title: "Backend Microservices Delta HLD"
subtitle: "Anita Field Service Platform — monolith to service-aligned delta architecture"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Delta high-level design for the Anita Medical backend and microservices"
keywords: "backend, microservices, delta HLD, events, saga, service boundaries"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-02-HLD |
| Document version | 1.0 |
| Status | For architecture and build review |
| Date | 26 November 2026 |
| Source BRD | `02_Backend_Microservices_BRD_v1.0.md` |
| Code baseline | FastAPI modular monolith, 22 tables, 47 `/v1` domain operations, 114 tests |
| Related | `02_Backend_Delta_LLD_v1.0.md`, `01_Dashboard_Delta_HLD_v1.0.md`, `03_Android_Delta_HLD_v1.0.md` |

---

# 1. Current state

The backend is a working modular monolith:

```text
Android JWT ─┐
Dashboard BFF ─┼─► FastAPI /v1 ─► SQLAlchemy ─► one database (SQLite dev, PostgreSQL target)
Legacy token ─┘        │
                       ├─ OCR/LLM extraction
                       ├─ geocoder interface
                       ├─ attachment storage
                       └─ notification outbox (write-only)
```

Current modules and status:

| Module | Implemented | Partial / wrong |
|---|---|---|
| Identity/auth | Login/JWT, service key, actor, roles, registration | User admin over HTTP, password reset/revocation, rate limits |
| Intake/extraction | Submission, attachments, OCR/LLM, correction, duplicates | Voice, provider defaults, full exception coverage |
| Centre master | Address/centre, change requests, decisions, audit | Centre CRM ID, correction/merge, model/equipment CRM fields |
| Tickets | Creation, lifecycle, approval queue, events | Ticket ID model, ticket types, assignment, job status, observations, search |
| Inventory | Material lines, proposed/approved ledger, balances | Price/GST/HSN, image/barcode, availability, signed adjustment, negative guard |
| Commercial | None | Quotations, GST/PDF, delivery, PO, release, register, billing |
| Completion | Code, notes/evidence gate, feedback, history | Customer-held code, service report/number, replacement photos, job status |
| Notifications | Outbox rows | Dispatcher, channels, retry, delivery status, customer-code delivery |
| Reporting/catalogue | Model flags only | Reports, exports, projection, sync, decision support |
| Audit/idempotency | Audit, idempotency, request IDs | Audit query/export, actor-scoped keys, integration DLQ |
| Administration | Seed/config | User admin, ticket-type/rule/template APIs, import |

The monolith is the system of record; the target microservice architecture is a **decomposition**, not a rewrite.

---

# 2. Target delta architecture

```text
                         ┌────────────── API Gateway / BFF ──────────────┐
Android ──JWT───────────►│ auth, rate limits, request IDs, versioning    │
Dashboard ──service key──►│                                               │
                         └───────┬───────────┬───────────┬───────────────┘
                                 │           │           │
                               IAM         DOC         SUB
                                 │           │           │
                               MST ─────── TKT ─────── INV
                                 │           │           │
                               CMP ─────── COM ─────── NTF
                                 │           │           │
                               RPT ─────── AUD ─────── event bus/outbox
```

| Service | Delta from monolith |
|---|---|
| **IAM** | Extract login, actors, roles, teams; add user admin, reset/revoke, token policy |
| **DOC** | Extract attachment storage/retrieval; add retention/deletion, evidence types, role checks |
| **SUB** | Extract submissions/extraction; add voice, address prefill, exception coverage |
| **MST** | Extract centre/address/model/equipment; add CRM IDs, contract/SW, correction/merge, import |
| **TKT** | Extract tickets; add Ticket ID model, full ticket types, assignment, job status, observations, search |
| **INV** | Extract materials/ledger; add price/GST/HSN, image/barcode, availability, signed adjustment, negative guard |
| **COM** | New service: quotation, GST/PDF, delivery, PO, release, register, billing |
| **CMP** | Extract verification/completion; add customer-held code, service report/number, replacement photos, job status gate |
| **NTF** | Extract outbox; add dispatcher, channels, templates, retry, delivery status, code delivery |
| **RPT** | New service: reports, exports, catalogue projection/sync, decision support |
| **AUD** | Extract audit/idempotency/integration; add query/export, actor-scoped keys, DLQ/replay |
| **GW** | New gateway/BFF contract: auth, rate limits, versioning, request IDs, observability |

## 2.1 Current versus target responsibilities

| Capability | Current | Target |
|---|---|---|
| Auth | Monolith route deps + JWT | IAM service; gateway validates; service authorisation |
| Identifiers | Internal UUID + `TKT-` code | IAM/MST/TKT/CMP own Customer/Equipment/Ticket/Report IDs |
| Approval rules | Service-type flag + unused rule table | TKT rule engine with material/quote thresholds |
| Stock | Computed balances in one DB | INV owns ledger; COM releases; events update projections |
| Notifications | Outbox write only | NTF dispatches and records delivery |
| Audit | One audit table | AUD owns immutable audit and query API |
| Catalogue | Model flags | RPT projection and sync |
| Deployment | One process | Independently deployable services behind gateway |

---

# 3. Wrong/partial architecture findings

| Finding | Current evidence | Delta |
|---|---|---|
| **Ticket identity is wrong** | `tickets.code` is `TKT-{year}-{8 hex}`; no CRM/Equipment/Report IDs (`tickets.py:60-61`) | Add identifier fields and generation rules; migrate display and documents |
| **Ticket-type seed is wrong** | `ServiceType.seed_rows()` returns AMC/preventive/ad-hoc/breakdown/BD/other (`service.py:47-56`) | Replace with the confirmed catalogue (Breakdown, PMS, New Installation, Sales, Survey, etc.); migrate existing rows |
| **Completion gate is incomplete** | `_completion_missing` checks notes, one evidence photo, code, material approvals, manager approval (`tickets.py:581-622`) | Add job status, service report, replacement photos, report number |
| **Customer code is engineer-issued** | Issue response returns `code` with `delivery="show_to_owner"` (`api/v1/tickets.py`, `verification.py`) | Move delivery to NTF/customer channel; never return the code to the engineer |
| **Inventory adjustment is one-way** | `NEGATIVE_TYPES` excludes adjustment; `_signed` adds adjustment (`inventory.py:36-42,389-390`) | Signed adjustment; direction + reason; negative-stock guard |
| **Approval rules are too narrow** | `requires_approval` only checks service type/JSON service-type rule (`tickets.py:73-93`) | Evaluate material value/quantity and quote value/discount; approver roles |
| **Idempotency is not actor-scoped** | Key is `(scope, key)` only (`idempotency.py:47`) | Include actor/service identity; conflict on cross-actor reuse |
| **Business endpoints are not rate-limited** | Only login and legacy extraction have limits | Gateway per-actor/service limits |
| **Docs are public** | FastAPI `/docs`, `/redoc`, `/openapi.json` unauthenticated | Disable/protect in production |
| **Outbox is write-only** | `notifications.enqueue` only (`notifications.py:10-19`) | Dispatcher, channels, retry, status |
| **Service-key decisions do not recheck reviewer role** | Ticket/inventory decision service does not re-read role for service callers | Enforce reviewer role in service layer |
| **No retention/deletion** | No attachment/submission/user deletion workflow | DOC/AUD retention job; DPDP workflow |

---

# 4. Data architecture delta

## 4.1 Ownership

- One database/schema per service; no cross-service joins.
- Reference data is read via API or cached with expiry and invalidation.
- Cross-service business effects use events and sagas, not distributed transactions.

## 4.2 Schema delta (summary)

| Service | New/changed data |
|---|---|
| IAM | sessions, password reset/revocation, team/manager, role change audit |
| DOC | retention class, legal hold, evidence kind, deletion audit |
| SUB | transcript/audio reference, provider confidence, extraction version, address source |
| MST | `centres.crm_id`, `equipment.crm_id`, `contract_status`, `contract_ref`, `software_version`, merge/change history |
| TKT | `ticket_id`, `assigned_engineer_id`, `job_status`, `incompletion_reason`, follow-up/observation dates, start/end times, observations |
| INV | material price/currency/GST/HSN/image/barcode, part serial, signed adjustment, location, negative-stock guard |
| COM | quotations/lines, POs/lines, delivery log, release links, invoices (if approved) |
| CMP | service report/report number/template version, replacement photos, signature/stamp flags, close outcome |
| NTF | channel, template version, attempts, next attempt, provider response, delivery status |
| RPT | report/export jobs, catalogue projection, sync events |
| AUD | actor-scoped idempotency, integration event/DLQ, import batch |
| GW | no domain data; rate-limit policy, request metadata |

## 4.3 Event catalogue

Key events: `submission.created`, `extraction.completed`, `centre.proposed`, `centre.approved`, `equipment.created`, `ticket.created`, `ticket.approved`, `ticket.assigned`, `material.proposed`, `material.decided`, `quotation.issued`, `quotation.approved`, `po.received`, `parts.released`, `report.generated`, `ticket.completed`, `feedback.recorded`, `notification.requested`, `notification.delivered`, `audit.recorded`, `catalogue.published`.

## 4.4 Sagas

- **Centre**: SUB → MST → NTF; compensation is a rejected proposal.
- **Ticket/materials**: TKT → INV → COM; a failed quotation leaves the material line proposed.
- **Completion**: CMP → DOC → NTF; a failed report generation leaves the ticket in progress.
- **Catalogue**: MST → RPT → website; a failed sync keeps the last good projection.

---

# 5. NFR delta

| Area | Delta |
|---|---|
| Independent deployability | Service pipelines, versioned contracts, rollback |
| Data consistency | Outbox, idempotent consumers, saga/compensation, reconciliation |
| Security | Gateway auth, service identity, least privilege, protected docs, rate limits |
| Performance | P95 targets; async long-running work; pagination |
| Observability | Request IDs, metrics, traces, health, DLQ alerts |
| Recovery | Per-service backup/restore, replay, RPO/RTO |
| Contracts | OpenAPI per service, contract tests, deprecation |
| Privacy | PII minimisation, encrypted storage, retention/deletion, no PII logs |

---

# 6. Migration sequence

| Phase | Delta | Exit |
|---|---|---|
| 0 | Contracts, identifiers, job status, event schema, gateway | Approved contracts |
| 1 | IAM, DOC, NTF, AUD | Auth/files/notifications/audit run independently |
| 2 | SUB, MST | Centre capture/approval parity |
| 3 | TKT, INV | Ticket/material parity |
| 4 | COM, CMP | Quote/PO and service report/completion pass UAT |
| 5 | RPT/catalogue | Reports and catalogue pass |

**Strangler:** one service at a time; feature flags; dual-read reconciliation; no big-bang rewrite. The 114-test baseline remains the regression gate.

---

# 7. No-delta areas

Retain the working monolith paths until extraction:

- Submission, extraction, correction, duplicate matching.
- Centre change requests/approvals, audit and outbox writes.
- Equipment/model registration and nameplate extraction.
- Ticket creation/lifecycle/decisions and events.
- Material lines, ledger and balances.
- Completion notes/evidence/code gate pieces, feedback and history.

They are reused as the extraction baseline; do not rewrite them merely to fit a diagram.

---

# 8. Risks and decisions

| Risk/decision | Control |
|---|---|
| D-02 identifier hierarchy | Data dictionary, migration, contract tests |
| D-03 GST/templates | Finance sign-off before COM |
| D-07 job status | Label/config decision before CMP/TKT |
| Distributed failure | Saga, outbox, DLQ, reconciliation |
| Service sprawl | Extract only behind stable contracts; keep modules |
| Data migration | Dual-read compare, rollback, no production cutover before parity |
| PII/retention | DPDP review, encryption, deletion workflow |

# Appendix — Modular architecture

Production standard: [Production Architecture Addendum](05_Production_Architecture_Addendum_v1.0.md) §2 and §5.

| Module / layer | Responsibility | Rule |
|---|---|---|
| Gateway / BFF | Edge auth, rate limits, versioning, request IDs | No domain data |
| Service API/adapters | Transport, validation, auth | Call application; no business rules |
| Application/use cases | Orchestrate domain and ports | No framework types in domain |
| Domain | Entities, rules, state machines | No DB/HTTP framework |
| Infrastructure | DB/queue/provider adapters | Implement domain ports |
| Shared kernel | IDs, errors, money/time | Minimal; no business-specific logic |
| Per-service database | Data ownership | No cross-service access |

Production contracts: the [Production Readiness Control Book](06_Production_Readiness_Control_Book_v1.0.md) §6–§9 governs event schemas, SoR/rollback, sagas, outbox/inbox/DLQ, resilience, SLOs, capacity, DR, progressive delivery, contract tests and ownership.
