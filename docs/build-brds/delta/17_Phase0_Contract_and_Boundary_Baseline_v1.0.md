---
title: "Phase 0 Contract and Boundary Baseline"
subtitle: "Anita Field Service Platform — service ownership, API surfaces, events and contract order"
author: "Business Analysis / Product Owner"
date: "Version 1.5 · 27 November 2026"
subject: "Sprint 0 contract baseline for the first-cut services and client projects"
keywords: "Sprint 0, contracts, service boundaries, events, OpenAPI, microservices"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-17-P0C |
| Document version | 1.5 |
| Status | **Baseline complete — signed freeze at Gate 0** |
| Date | 27 November 2026 |
| Scope | 9 first-cut deployables + 3 later services; Android, Dashboard and Website consumers |
| Owner | Architect / Backend lead |
| Related | [Control Book](06_Production_Readiness_Control_Book_v1.0.md), [Architecture Addendum](05_Production_Architecture_Addendum_v1.0.md), [Technical Review](12_ADR_Technical_Review_v1.0.md), [Backend LLD](02_Backend_Delta_LLD_v1.0.md), [API Contract Registry](46_API_Contract_Registry_v1.0.md), [Event Contract Registry](47_Event_Contract_Registry_v1.0.md) |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | Business Analysis / Product Owner | Service boundary, API surface, event catalogue, contract rules and freeze order |
| 1.1 | 27 Nov 2026 | Architect / Backend lead | P0-02 API registry and 12 per-service OpenAPI contracts; operation partition and freeze blockers |
| 1.2 | 27 Nov 2026 | Backend / Architect | P0-03 event registry and 23 CloudEvents JSON Schemas; 22 families; ordering and PII checks |
| 1.3 | 27 Nov 2026 | Architect / Backend lead | Freeze 7 of 12 service contracts; record five decision blockers |
| 1.4 | 27 Nov 2026 | Architect / Backend lead | Freeze INV/COM/CMP/NTF; RPT deferred by D-06; 11/12 frozen |
| 1.5 | 27 Nov 2026 | Architect / Backend lead | Freeze RPT after D-06 catalogue-only re-decision; 12/12 API and 22/22 events frozen |

---

# 1. Outcome

Sprint 0 has a working contract baseline:

- **9 first-cut deployables:** IAM, DOC, MST, TKT, INV, CMP, NTF, AUD, GW.
- **3 later deployables:** SUB, COM, RPT — functional ownership starts now; deployment extraction follows.
- **22 event types** with producer/consumer pairs and ordering keys.
- **API surfaces** for each service, drawn from the Backend LLD; no new endpoint is invented here.
- **Per-service OpenAPI contracts** generated from the committed backend snapshot; the registry partitions all 56 snapshot operations exactly once.
- **Contract rules** for auth, errors, pagination, idempotency, versioning, events, money, IDs and attachments.
- **Freeze order** so Android and Dashboard build against producers, not guesses.

| Task | Status | Evidence |
|---|---|---|
| P0-04 Service boundary and module map | **Done** | §2–§3 |
| P0-02 API contract baseline and registry | **Done** | §3–§5; [Doc 46](46_API_Contract_Registry_v1.0.md); 12 service contracts; 12 frozen |
| P0-03 Event catalogue and schema registry | **Done** | §4; [Doc 47](47_Event_Contract_Registry_v1.0.md); 22 families; 22 frozen |

**Machine-readable copies:** [service_contract_matrix_v1.0.csv](contracts/service_contract_matrix_v1.0.csv) (12 services) and [event_contract_matrix_v1.0.csv](contracts/event_contract_matrix_v1.0.csv) (22 events). The API registry is [`architecture/api_contract_registry.json`](../../../architecture/api_contract_registry.json), with per-service contracts under [`contracts/openapi/`](../../../contracts/openapi/). The event registry is [`architecture/event_contract_registry.json`](../../../architecture/event_contract_registry.json), with CloudEvents JSON Schemas under [`contracts/events/`](../../../contracts/events/).

---

# 2. Service boundary map

| Service | Phase | Owns | Critical dependencies | Clients |
|---|---:|---|---|---|
| **IAM** | 1 | Users, roles, teams, sessions, refresh/revocation | Identity provider, KMS | All |
| **DOC** | 1 | Attachment metadata, evidence objects, retention hooks | Object storage, AV/CDR, KMS | Android, Dashboard |
| **NTF** | 1 | Outbox, templates, provider delivery, receipts | SMS/email/WhatsApp/push providers | All producers |
| **AUD** | 1 | Audit log, idempotency keys, import batches | Append-only store, event stream | Dashboard, all services |
| **GW** | 0/platform | Edge auth, rate limits, routing, versioning, request IDs | IAM, services | Android, Dashboard, Website |
| **SUB** | 2 | Submissions, extraction, OCR/LLM calls, transcripts | OCR/LLM, geocoder | Android |
| **MST** | 2 | Centres, addresses, models, equipment, CRM IDs | Search index (optional) | All |
| **TKT** | 3 | Tickets, ticket types, approval rules, assignment, observations | IAM, MST, NTF | Android, Dashboard |
| **INV** | 3 | Materials, transactions, balances, availability | TKT, COM | Android, Dashboard |
| **COM** | 4 | Quotations, lines, POs, releases, register | INV, TKT, NTF, PDF | Android, Dashboard |
| **CMP** | 4 | Verification codes, service reports, feedback | DOC, NTF, TKT, PDF | Android, Dashboard |
| **RPT** | 5 | Reports, exports, catalogue projection | All via events | Dashboard, Website |

**Rule:** the phase is the **extraction** order, not the ownership order. A service owns its data from the first release in which it is used, even while it runs inside the monolith.

## 2.1 Dependency rule

```text
Android / Dashboard / Website
              │
              ▼
        API Gateway (GW)
              │
   ┌──────────┼──────────┐
   ▼          ▼          ▼
 IAM        MST/TKT     INV/COM/CMP
   │          │          │
   └──── events / APIs ──┘
              │
              ▼
        NTF / AUD / RPT
```

- Clients call the gateway, never a service database.
- A service reads another service through an API or an event, never a cross-service join.
- A state change writes its outbox in the same transaction; the dispatcher publishes after commit.
- Consumers are idempotent by `(consumer, event.id)`.

---

# 3. Service API surface

This is the **contract surface**, not a full OpenAPI document. Endpoint names come from the Backend LLD §16.

| Service | API surface | Notes |
|---|---|---|
| IAM | `/v1/auth/*`, `/v1/users`, `/v1/roles`, `/v1/teams`, `/v1/sessions` | Login, refresh, revoke, user/role/team administration |
| DOC | `/v1/attachments`, `/v1/tickets/{id}/attachments`, retention/delete | Metadata/content split; signed URL or proxy |
| SUB | `/v1/submissions`, `/v1/transcriptions`, provider health | Android capture; provider timeout/error taxonomy |
| MST | `/v1/centres`, `/v1/address/resolve`, `/v1/models`, `/v1/equipment`, `/v1/imports` | CRM IDs, contract/SW fields, duplicate/merge, import |
| TKT | `/v1/tickets`, `/v1/tickets/{id}/assignment`, `/job-status`, `/observations`, `/v1/ticket-types` | Search, cursor, approval, job status, observations |
| INV | `/v1/materials`, `/v1/materials/by-barcode/{code}`, `/v1/availability`, `/v1/inventory`, `/v1/inventory/variance` | Signed adjustments, price snapshot, negative-stock guard |
| COM | `/v1/quotations`, `/v1/quotations/{id}/send`, `/pdf`, `/v1/purchase-orders`, `/v1/releases`, `/v1/commercial/register` | GST/PDF, delivery, PO, release, register |
| CMP | `/v1/tickets/{id}/verification`, `/v1/service-reports`, `/v1/tickets/{id}/close` | Code status/verify only; report number/version |
| NTF | Internal dispatch/retry; provider webhooks | Not a public client API |
| RPT | `/v1/reports`, `/v1/exports`, `/v1/catalogue/*` | Read model; allow-list projection |
| AUD | `/v1/audit`, `/v1/audit/export`, `/v1/events/dlq` | Immutable read; replay/DLQ admin |
| GW | Rate-limit policy, protected docs, per-service OpenAPI | No domain data |

## 3.1 Consumer alignment

| Consumer | Services | Can start now | Blocked until |
|---|---|---|---|
| Android | IAM, SUB, MST, TKT, INV, COM, CMP, NTF, DOC | IAM session contract, gateway error contract, secure storage | D-01/D-02/D-03/D-04/D-05/D-07 for field flows |
| Dashboard | IAM, MST, TKT, INV, COM, CMP, RPT, AUD, DOC | Login/session, role shell, BFF token exchange, list contract | D-02/D-03/D-05/D-07 for IDs, quotes, reports |
| Website | RPT projection only | None in Sprint 0 | D-06 and R3 |
| Services | All | IAM/GW/AUD contract skeleton | ADR-003/004/008/009/010 and provider decisions |

**Rule:** a consumer does not invent a field. If a field is missing, raise a contract change against the producer and the LLD.

---

# 4. Event catalogue

All events use CloudEvents 1.0. The producer owns the schema; the consumer owns its inbox. No event contains a verification code, token, full customer contact data or signature. The machine-readable registry and generated schemas are documented in [Doc 47](47_Event_Contract_Registry_v1.0.md).

| Event | Producer | Consumers | Ordering key | Producer phase | Status |
|---|---|---|---|---:|---|
| `submission.created` | SUB | MST, AUD | submission_id | 2 | Draft |
| `extraction.completed` | SUB | MST, Dashboard | submission_id | 2 | Draft |
| `centre.proposed` | MST | NTF, Dashboard | centre_id | 2 | Blocked (D-02) |
| `centre.approved` | MST | TKT, NTF, RPT | centre_id | 2 | Blocked (D-02) |
| `equipment.created` | MST | TKT, CMP, RPT | equipment_id | 2 | Blocked (D-02) |
| `ticket.created` | TKT | NTF, RPT | ticket_id | 3 | Blocked (D-01/D-02) |
| `ticket.approved` | TKT | NTF, RPT | ticket_id | 3 | Blocked (D-01) |
| `ticket.assigned` | TKT | NTF | ticket_id | 3 | Draft |
| `ticket.status_changed` | TKT | NTF, RPT | ticket_id | 3 | Blocked (D-07) |
| `material.proposed` | INV | NTF, Dashboard | ticket_id | 3 | Draft |
| `material.decided` | INV | TKT, NTF, RPT | ticket_id | 3 | Draft |
| `quotation.issued` | COM | NTF, TKT, RPT | ticket_id | 4 | Blocked (D-03) |
| `quotation.approved` | COM | NTF, RPT | ticket_id | 4 | Blocked (D-03) |
| `po.received` | COM | INV, NTF, RPT | ticket_id | 4 | Blocked (D-03) |
| `parts.released` | COM | INV, TKT, RPT | ticket_id | 4 | Blocked (D-03) |
| `report.generated` | CMP | DOC, Dashboard, RPT | ticket_id | 4 | Blocked (D-03) |
| `ticket.completed` | CMP | NTF, RPT, TKT | ticket_id | 4 | Blocked (D-03/D-04/D-07) |
| `feedback.recorded` | CMP | NTF, RPT | ticket_id | 4 | Draft |
| `notification.requested` | All producers | NTF | notification_id | 1 | Draft |
| `notification.delivered` / `failed` | NTF | AUD, Dashboard | notification_id | 1 | Draft |
| `audit.recorded` | All | AUD | audit_id | 1 | Draft |
| `catalogue.published` | RPT | Website, Dashboard | product_code | 5 | Blocked (D-06) |

**Event rules:** partition by aggregate ID; at-least-once; consumer inbox retention 30 days; replay ≥7 days; breaking change creates `.v2` with dual publish; schema registry enforces compatibility; no PII beyond the minimum.

---

# 5. Contract rules

| Rule | Standard |
|---|---|
| User auth | OIDC JWT RS256/ES256; 15-min access, 8-h refresh; admin MFA; revoke on role change |
| Service auth | mTLS/SPIFFE; short-lived service token; no static key in production |
| Authorisation | Role + record scope enforced in the service; gateway check is not enough |
| Error | problem+JSON: `code`, `detail`, `fields`, `allowed_actions`, `request_id` |
| Pagination | Cursor, stable sort, explicit limit; no hard-coded 100-row cap |
| Idempotency | `Idempotency-Key` scoped by actor + operation; TTL; replay returns the original result |
| Versioning | `/v1` additive; breaking change `/v2` with deprecation/sunset |
| Events | CloudEvents 1.0; schema registry; producer owns schema; consumer idempotent |
| IDs | `centre_crm_id`, `equipment_crm_id`, `ticket_id`, `service_report_no`; immutable |
| Money | Minor units; GST server-side; price snapshot on line |
| Time | UTC ISO 8601; display timezone in client |
| Attachments | Metadata + content routes; signed URL ≤5 min or authenticated proxy; AV/CDR |
| Audit | Every governed action; actor, request ID, before/after, reason |
| Rate limits | Gateway per actor/service/IP; stricter for login/code/export |
| Data | One database per service; no cross-service credentials or joins |

---

# 6. Contract freeze order

| Order | Contract set | Can freeze when | Current status |
|---:|---|---|---|
| 1 | IAM/session, gateway/error, audit/idempotency | ADR-003/004/008/009/010 signed | **Frozen** (IAM/GW/AUD) |
| 2 | Master data + identifiers | D-02 signed | **Frozen** (MST) |
| 3 | Ticket + job status | D-01/D-02/D-07 signed | **Frozen** (TKT) |
| 4 | Inventory + commercial | D-03/D-05 signed | **Frozen** (INV/COM) |
| 5 | Completion + notification | D-03/D-04/D-07/PD-11/D-08 signed | **Frozen** (CMP/NTF) |
| 6 | Reporting + catalogue | D-06 re-decided at R2 | **Frozen** — catalogue only; billing excluded |
| — | DOC retention/evidence; SUB submissions | PD-12 / PD-11 signed | **Frozen** (DOC/SUB) |

## 6.1 What Sprint 0 can finish without client decisions

- Service boundary and ownership map (P0-04) — **done**.
- API surface catalogue and registry (P0-02) — **done; all 12 service contracts frozen**.
- Event catalogue and schema registry (P0-03) — **done as an unsigned baseline**.
- Threat model (P0-14) — can start from the trust boundaries.
- SoR/migration matrix (P0-20) — can map tables to owners.
- Master-data templates (P0-21) — can define columns.
- CI boundary checks (P0-05), contract harness (P0-06), Android/Dashboard scaffolds (P0-08/P0-11) — can start from this baseline.

## 6.2 What must wait

- Identifier fields and migration — D-02.
- Ticket types and job status — D-01/D-07.
- GST/PDF/service report — D-03.
- Code delivery — D-04.
- Part master/barcode — D-05.
- Provider adapters — PD-11.
- Retention/deletion — PD-12.
- Catalogue — D-06.

---

# 7. Open decisions and assumptions

| Item | Assumption / decision |
|---|---|
| First-cut services | 9 deployables; SUB/COM/RPT later |
| System of record | Monolith until each extraction gate; one SoR per table |
| API style | REST/JSON through gateway; OpenAPI per service |
| Event platform | Kafka with schema registry (ADR-005 proposed) |
| Identity | Managed OIDC + workload identity (ADR-003/004 proposed) |
| Identifier formats | D-02 open; fields are reserved but format not frozen |
| Job status | D-07 open; enum values are provisional |
| Templates | D-03 open; PDF generation not frozen |
| Providers | PD-11 open; adapters remain pluggable |
| Website | R3; RPT projection only |

**No endpoint or event in this document creates new business scope.** They are the contract surface for the existing build items.

---

# 8. Verification and next tasks

| Check | Evidence | Status |
|---|---|---|
| 9 first-cut deployables and 3 later services mapped | §2 + service CSV | Done |
| Each service has owned data and API surface | §3 + service CSV | Done |
| 22 event types with producer/consumer/order key | §4 + event CSV | Done |
| Contract rules published | §5 | Done |
| Freeze order matches Doc 12 | §6 | Done |
| OpenAPI files per service | `contracts/openapi/*.yaml` (12 files) + registry checker | Done — P0-02 |
| Event schema registry entries | `contracts/events/*.schema.json` (23 files) + registry checker | Done — P0-03 |
| CI boundary checks | Architecture tests | Pending P0-05 |
| Contract test harness | Pact/OpenAPI fixtures | Pending P0-06 |
| Android/Dashboard scaffolds | Module graph and layer tests | Pending P0-08/P0-11 |

**Next Sprint 0 tasks:** P0-05 CI module-boundary checks, P0-06 contract test harness, P0-08 Android module scaffold, P0-11 Dashboard layer boundaries, P0-14 threat model, P0-20 SoR matrix.

---

# 9. WIP update

| Task | Status | Evidence |
|---|---|---|
| P0-02 API contract baseline | **Done** | §3–§5; Doc 46; 12 contracts frozen |
| P0-03 Event catalogue | **Done** | §4; Doc 47; 22 families; 22 frozen |
| P0-04 Service boundary and module map | **Done** | §2–§3 |

Sprint 0 has started. The external blockers are parked in WIP §9; they do not block the internal contract/boundary work.
