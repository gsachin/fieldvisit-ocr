---
title: "Backend Microservices Build BRD"
subtitle: "Anita Field Service Platform — domain APIs, service boundaries and integrations"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Build requirements for the Anita Medical backend APIs and microservice decomposition"
keywords: "backend, APIs, microservices, service boundaries, events, data ownership"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | BUILD-02-BE |
| Document title | Backend Microservices Build BRD |
| Document version | 1.0 |
| Status | For build planning and architecture review |
| Date | 26 November 2026 |
| Source baseline | `Anita_Medical_Field_Service_BRD_v2.2.docx` (consolidated BRD) |
| Build owner | Backend lead / solution architect |
| Related | `00_Program_Index_v1.0.md`, `01_Dashboard_BRD_v1.0.md`, `03_Android_App_BRD_v1.0.md`, `04_Website_Catalogue_Portal_BRD_v1.0.md` |
| Current backend | Modular monolith: FastAPI, 22 tables, 47 `/v1` domain operations, 114 passing tests (26 Nov 2026) |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | Business Analysis / Product Owner | Initial backend and microservice build BRD derived from consolidated v2.2 |

---

# 1. Purpose and scope

This document defines the backend build: the domain APIs, the target microservice boundaries, data ownership, events, integrations, API standards and the migration path from the current monolith.

**Important:** the current backend is a **modular monolith**, not a running microservice estate. This BRD defines a target decomposition and a strangler migration. It does not claim that independent services, per-service databases or an event broker already exist.

## 1.1 In scope

- Identity and access: authentication, service keys, actor resolution, roles, teams, users, sessions.
- Document and evidence storage and retrieval.
- Submission intake, OCR/LLM extraction, correction, address enrichment, duplicate matching, voice transcription.
- Centre, address, model, equipment and identifier masters.
- Ticket types, ticket creation and lifecycle, approval rules, assignment, job status, observations, search.
- Materials, price/GST data, inventory transactions, approvals, balances, availability and reconciliation.
- Quotations, GST/PDF generation, delivery, purchase orders, parts release, register and billing (if approved).
- Customer verification, service report generation, completion gate, feedback and equipment history.
- Notification outbox, channel delivery, templates and retry.
- Reports, exports, catalogue projection and sync, decision support (candidate).
- Audit, idempotency, integration events, import.
- API gateway, BFF contract, observability and service-to-service security.

## 1.2 Out of scope

- UI implementation (Android, dashboard, website).
- Content design and marketing copy.
- Third-party provider contracts (SMS/email/WhatsApp/LLM/geocoder) — selected under open decisions.
- ERP/accounting integration until the system of record is confirmed (OQ-08).
- Billing if D-06 is not approved.

---

# 2. Architecture principles

1. **Service ownership.** Each service owns its data and exposes it through an API; no service reads another service's database.
2. **API-first.** OpenAPI is the contract; clients and other services use generated or contract-tested clients.
3. **Stable identifiers.** Customer/Centre CRM ID, Equipment CRM ID, Ticket ID and Service Report No. are distinct and immutable (§5.5 of v2.2).
4. **Explicit state machines.** Ticket, quotation, PO and material transitions are validated; invalid transitions return a conflict with allowed actions.
5. **Transactional outbox.** Domain events and notifications are written in the same transaction as the state change.
6. **Idempotency by default.** All mutating APIs accept an idempotency key; replays return the stored result.
7. **No distributed transaction.** Cross-service workflows use orchestration/saga with compensation; the business state is eventually consistent and visible.
8. **Security in depth.** Gateway authentication, service authorisation, least-privilege data access, hashed secrets/codes, audited administration.
9. **Observability.** Every request has a request ID; logs carry no PII; metrics, traces and health endpoints are mandatory.
10. **Strangler migration.** Extract services only behind stable contracts; keep the monolith working until the extracted service passes the same tests.

---

# 3. Service catalogue

| Service | Responsibility | Owns | Primary APIs | Key events | Release |
|---|---|---|---|---|---|
| **IAM** — Identity & Access | Users, roles, teams, auth, service identity, permissions | Users, roles, user-role, teams, team members, sessions | `/v1/auth/*`, `/v1/users/*` | `user.created`, `role.changed`, `session.revoked` | R1.1 |
| **DOC** — Document & Evidence | File upload, metadata, storage, retrieval, retention | Attachments, file metadata, storage references | `/v1/attachments/*`, internal upload | `document.stored`, `document.deleted` | R1.1 |
| **SUB** — Submission & Extraction | Intake, OCR/LLM, correction, address enrichment, duplicate matching, voice | Submissions, extraction results, OCR/transcript references | `/v1/submissions/*`, `/v1/address/resolve` | `submission.created`, `extraction.completed`, `submission.proposed` | R1.1 |
| **MST** — Centre & Asset Master | Address, centre, model, equipment, identifier masters, change requests | Addresses, centres, change requests, models, equipment | `/v1/centres/*`, `/v1/change-requests/*`, `/v1/models/*`, `/v1/equipment/*` | `centre.proposed`, `centre.approved`, `equipment.created` | R1.1 |
| **TKT** — Ticket | Ticket types, ticket lifecycle, approval rules, assignment, job status, observations, search | Ticket types, tickets, ticket events, approval rules, assignments | `/v1/tickets/*`, `/v1/service-types` | `ticket.created`, `ticket.approved`, `ticket.assigned`, `ticket.status_changed` | R1.1 |
| **INV** — Inventory | Part master, prices/GST, transactions, approvals, balances, availability, reconciliation | Materials, inventory transactions, stock balances | `/v1/materials`, `/v1/inventory/*` | `material.proposed`, `material.decided`, `stock.changed` | R1.2 |
| **COM** — Commercial | Quotation, GST/PDF, delivery, PO, parts release, register, billing | Quotations, quotation lines, purchase orders, PO lines, invoices if approved | `/v1/quotations/*`, `/v1/purchase-orders/*` | `quotation.issued`, `quotation.approved`, `po.received`, `parts.released` | R1.2 |
| **CMP** — Completion & Verification | Verification code, service report, completion gate, feedback, equipment history | Verification codes, service reports, completion records, feedback, history projection | `/v1/tickets/{id}/verification`, `/verify-code`, `/complete`, `/feedback`, `/v1/service-reports/*` | `verification.issued`, `verification.verified`, `report.generated`, `ticket.completed`, `feedback.recorded` | R1.1 |
| **NTF** — Notification | Outbox, templates, channel delivery, retry, customer code delivery | Notification outbox, templates, delivery attempts | Internal `/v1/notifications/*` | `notification.requested`, `notification.delivered`, `notification.failed` | R2 |
| **RPT** — Reporting & Catalogue | Reports, exports, catalogue projection, sync, decision support | Report/export jobs, catalogue publication projection, sync events | `/v1/reports/*`, `/v1/exports/*`, `/v1/catalogue/*` | `report.generated`, `catalogue.published`, `catalogue.sync_failed` | R2–R3 |
| **AUD** — Audit & Integration | Audit log, idempotency, integration events, import audit | Audit log, idempotency keys, integration events, import batches | `/v1/audit/*`, internal middleware | `audit.recorded`, `integration.failed` | R1.1 |
| **GW** — API Gateway / BFF | Routing, authentication, rate limits, request IDs, versioning, dashboard BFF contract | No domain data | Edge routes | `request.rejected`, `rate_limit.exceeded` | R1.1 |

**Service interaction rule:** synchronous calls are used for user-facing reads and validations; asynchronous events are used for side effects, notifications, projections and long-running work. A synchronous call must have a timeout, retry policy and circuit breaker.

---

# 4. Service-level requirements

Priority uses MoSCoW. **Release · current** gives the target release and whether the functionality exists in the monolith today.

## 4.1 IAM — Identity & Access

| ID | Requirement | Consolidated | Priority | Release · current |
|---|---|---|---|---|
| IAM-01 | Authenticate phone/password, issue a signed JWT with user, roles and expiry, and reject inactive or suspended users. | FR-002 | Must | R1.1 · Implemented |
| IAM-02 | Authenticate service callers with a service key/workload identity and resolve a registered active actor for BFF calls; never trust an unauthenticated actor. | FR-002, FR-037 | Must | R1.1 · Implemented |
| IAM-03 | Maintain roles, permissions, teams, team membership and manager mapping; support multiple roles per user and the union of permissions. | FR-037, FR-038 | Must | R1.1 · Partial |
| IAM-04 | Provide user administration: create, edit, deactivate, reactivate, reset password, assign roles/teams, view last sign-in; revoke sessions. | FR-038, NFR-01 | Must | R2 · Partial |
| IAM-05 | Audit identity and role changes with before/after and actor. | FR-033 | Must | R2 · Partial |
| IAM-06 | Enforce token/session policy: expiry, rotation/refresh, revocation on deactivation, encrypted storage on the client, no service key in the app. | NFR-01 | Must | R1.1 · Partial |

**APIs:** `POST /v1/auth/login`, `GET /v1/auth/me`, `POST /v1/users/resolve`, `POST /v1/users/register`, `GET /v1/users/{id}`, plus target admin APIs `/v1/users`, `/v1/roles`, `/v1/teams`, `/v1/sessions`.

**Events consumed:** none. **Published:** `user.created`, `role.changed`, `session.revoked`.

## 4.2 DOC — Document & Evidence

| ID | Requirement | Consolidated | Priority | Release · current |
|---|---|---|---|---|
| DOC-01 | Accept evidence uploads with record type, linked submission/ticket, uploader and timestamp; store the original object. | FR-003 | Must | R1 · Implemented |
| DOC-02 | Enforce MIME allow-list, size cap, content hash and duplicate detection; never trust the client filename. | FR-003 | Must | R1 · Implemented |
| DOC-03 | Serve evidence only through an authorised API; no public or guessable URL; the dashboard proxies content. | FR-003, NFR-01 | Must | R1 · Implemented |
| DOC-04 | Apply retention and deletion by evidence type, with authorisation and audit; support legal hold. | NFR-02 | Must | R2 · Planned |
| DOC-05 | Support evidence kinds: centre photo, nameplate/serial/Equipment CRM ID, material slip, completion evidence, replacement photo, service report, quotation/PO, voice note. | FR-013, FR-023, FR-062 | Must | R1.1 · Partial |

**APIs:** `POST /v1/submissions/{id}/attachments`, `GET /v1/attachments/{id}`, `GET /v1/attachments/{id}/content`, target `POST /v1/tickets/{id}/attachments`.

## 4.3 SUB — Submission & Extraction

| ID | Requirement | Consolidated | Priority | Release · current |
|---|---|---|---|---|
| SUB-01 | Create an idempotent submission with sender, client message ID, capture time, location and raw OCR text. | FR-001, FR-004 | Must | R1 · Implemented |
| SUB-02 | Apply corrections while retaining the original extracted values and status. | FR-007, FR-008 | Must | R1 · Implemented |
| SUB-03 | Run OCR/LLM extraction for centre and nameplate schemas, with one repair retry, warnings, auto-fixes and missing fields. | FR-006, FR-014 | Must | R1 · Implemented |
| SUB-04 | Enrich address fields from coordinates or PIN and mark every suggestion unverified. | FR-005, FR-040 | Must | R1.1 · Partial |
| SUB-05 | Match duplicate centres with configurable weights, explainable scores and a threshold; return candidates to the client. | FR-009 | Must | R1 · Implemented |
| SUB-06 | Transcribe voice notes, return a transcript for confirmation, and retain the audio reference per policy. | FR-041, FR-048 | Must | R1.1 · Planned |
| SUB-07 | Handle unreadable images, missing GPS, missing OCR, unknown model, provider timeout and unsupported MIME with an actionable error. | FR-034 | Must | R1.1 · Partial |

**APIs:** `POST /v1/submissions`, `GET/PATCH /v1/submissions/{id}`, `POST /v1/submissions/{id}/extract`, `POST /v1/address/resolve`, `POST /v1/centres/match`, target `POST /v1/transcriptions`.

## 4.4 MST — Centre & Asset Master

| ID | Requirement | Consolidated | Priority | Release · current |
|---|---|---|---|---|
| MST-01 | Maintain the address master with structured fields, source, verification status and coordinates. | FR-011 | Must | R1 · Implemented |
| MST-02 | Maintain the centre master with Customer/Centre CRM ID, name, owner/contact, phones, address, coordinates, services, hours, status and version. | FR-012, FR-042 | Must | R1.1 · Partial |
| MST-03 | Manage proposed centre creates/updates and approval decisions with before/after values, review, audit and notification. | FR-010, FR-020 | Must | R1 · Implemented |
| MST-04 | Maintain Equipment CRM ID on equipment and expose it with serial number and centre; import existing identifiers. | FR-013, FR-042, FR-068 | Must | R1.1 · Planned |
| MST-05 | Maintain the model master with product code, name, brand, family, public description and publication flag. | FR-016 | Must | R1.1 · Partial |
| MST-06 | Maintain equipment with make, model, serial, Equipment CRM ID, contract status/reference, software version, install date, warranty and status. | FR-013, FR-016 | Must | R1.1 · Partial |
| MST-07 | Detect duplicate equipment within a centre and support a review/merge path that does not silently overwrite history. | FR-010, FR-034 | Should | R1.1 · Planned |
| MST-08 | Import centres, addresses, models, equipment, identifiers, contract status and opening data with validation and a dry run. | FR-068 | Must | R1.2 · Planned |

**APIs:** `/v1/centres`, `/v1/centres/{id}`, `/v1/centres/{id}/change-requests`, `/v1/change-requests`, `/v1/change-requests/{id}/decision`, `/v1/models`, `/v1/equipment`, `/v1/equipment/{id}`, target `/v1/imports/*`.

## 4.5 TKT — Ticket

| ID | Requirement | Consolidated | Priority | Release · current |
|---|---|---|---|---|
| TKT-01 | Maintain configurable ticket types with equipment/centre requirements, approval flag, checklist, job-status/closure rules and verification requirement. | FR-017, FR-036 | Must | R1.1 · Partial |
| TKT-02 | Create a unique Ticket ID linked to the Customer/Centre CRM ID, optional Equipment CRM ID, type, reason, engineer, location and timestamps. | FR-018, FR-042, FR-043 | Must | R1.1 · Partial |
| TKT-03 | Enforce the ticket lifecycle, valid transitions, cancellation reasons, return-for-correction and immutable events. | FR-022 | Must | R1 · Partial |
| TKT-04 | Evaluate configurable approval rules by type, centre/contract, material value/quantity, quotation value/discount and requester role. | FR-019, FR-060 | Must | R1.2 · Partial |
| TKT-05 | Assign and reassign with a mandatory reason; notify both engineers; retain assignment history; enforce engineer scope. | FR-039 | Must | R1.1 · Planned |
| TKT-06 | Record job status (Parts Awaited, Incomplete, Under Observation, Complete), incompletion reason, follow-up date and job start/end times. | FR-047, FR-022 | Must | R1.1 · Planned |
| TKT-07 | Search/filter by Ticket ID, CRM ID, Service Report No., centre, city, machine, engineer, type, status, job status and date with cursor pagination. | FR-030, FR-049 | Must | R1.1 · Partial |
| TKT-08 | Capture observations as text, configurable checklist responses and voice/transcript references. | FR-048 | Must | R1.1 · Planned |
| TKT-09 | Provide the approval queue and decide approve/reject/return with comment, notification and audit. | FR-020, FR-021 | Must | R1 · Implemented |
| TKT-10 | Expose ticket events and equipment service history with materials, evidence, approval, completion and feedback. | FR-026, FR-033 | Must | R1 · Partial |

**APIs:** `/v1/service-types`, `/v1/tickets`, `/v1/tickets/{id}`, `/v1/tickets/{id}/status`, `/v1/tickets/{id}/decision`, target assignment and observation APIs.

## 4.6 INV — Inventory

| ID | Requirement | Consolidated | Priority | Release · current |
|---|---|---|---|---|
| INV-01 | Maintain the part master with part number, description, category, unit, sale price, currency, GST rate, HSN/SAC and active status. | FR-051 | Must | R1.2 · Partial |
| INV-02 | Store and serve a part image and barcode; resolve a barcode to one active part. | FR-052, FR-053 | Must | R1.2 · Planned |
| INV-03 | Record material transactions with ticket, part, serial number, status, quantity, unit, reason, evidence, stock location and submitter. | FR-024 | Must | R1 · Implemented |
| INV-04 | Change stock only on approval; compute approved and proposed balances; prevent duplicate movement on replay. | FR-025 | Must | R1 · Implemented |
| INV-05 | Provide availability by material, category and stock location, including New for replacement and Used/Collected views. | FR-050, FR-054 | Must | R1.2 · Partial |
| INV-06 | Support signed adjustments, returns, damage and replacement semantics; block negative stock unless an authorised override is recorded; reconcile. | FR-025 | Must | R1.2 · Partial |

**APIs:** `/v1/materials`, `/v1/inventory/transactions`, `/v1/inventory/transactions/{id}/decision`, `/v1/inventory/balances`, target `/v1/inventory/availability`, `/v1/materials/{id}/image`, `/v1/materials/by-barcode/{code}`.

## 4.7 COM — Commercial

| ID | Requirement | Consolidated | Priority | Release · current |
|---|---|---|---|---|
| COM-01 | Create a quotation from a Ticket ID with service/part lines, HSN/SAC, quantity, rate, discount, GST rate, terms and validity; assign a unique number and status. | FR-055 | Must | R1.2 · Planned |
| COM-02 | Calculate GST (CGST/SGST or IGST by place of supply), totals and amount in words server-side; generate a PDF from the approved template. | FR-058 | Must | R1.2 · Planned |
| COM-03 | Deliver the quotation by email and, if D-08 approves, WhatsApp; record channel, recipient, time and result; allow resend. | FR-056, FR-067 | Must | R1.2 · Planned |
| COM-04 | Capture a PO with mandatory number, date, value, billing/delivery address, PAN, GSTIN, contacts, lines, document and terms. | FR-057 | Must | R1.2 · Planned |
| COM-05 | Release quoted parts only against an approved quotation and recorded PO, or an authorised warranty/AMC exception; emit release events. | FR-057 | Must | R1.2 · Planned |
| COM-06 | Maintain a quotation/PO register with filters, statuses and quotation-to-PO conversion. | FR-059 | Must | R1.2 · Planned |
| COM-07 | If approved, provide tax invoices, payment status, credit notes and outstanding balances linked to quotes/POs. | FR-061 | Could | R3 · Decision |

**APIs:** target `/v1/quotations`, `/v1/quotations/{id}`, `/v1/quotations/{id}/send`, `/v1/quotations/{id}/pdf`, `/v1/purchase-orders`, `/v1/purchase-orders/{id}/release`, `/v1/commercial/register`.

## 4.8 CMP — Completion & Verification

| ID | Requirement | Consolidated | Priority | Release · current |
|---|---|---|---|---|
| CMP-01 | Issue and verify a six-digit code bound to the Ticket ID, centre, expiry and attempt limit; store only a hash; deliver to the customer, never to the engineer. | FR-027 | Must | R1.1 · Partial |
| CMP-02 | Generate a Service Report No. and PDF from the approved template with identifiers, customer/equipment, observations, parts, job status/reason, times and signatures/stamp. | FR-063 | Must | R1.1 · Planned |
| CMP-03 | Enforce the completion gate: job status Complete, notes, report, replacement photos, material approvals, manager approval and verification. | FR-028, FR-064 | Must | R1.1 · Partial |
| CMP-04 | Record feedback once after completion and enqueue the thank-you/brochure notification. | FR-029 | Must | R1 · Implemented |
| CMP-05 | Append each visit, material use, evidence, approval and completion to equipment history. | FR-026 | Must | R1 · Implemented |
| CMP-06 | Record Close Job outcomes (Complete, Incomplete, Under Observation, Parts Awaited) with reason; prevent silent closure. | FR-064, FR-047 | Must | R1.1 · Partial |

**APIs:** `/v1/tickets/{id}/verification`, `/v1/tickets/{id}/verify-code`, `/v1/tickets/{id}/complete`, `/v1/tickets/{id}/feedback`, `/v1/equipment/{id}/history`, target `/v1/service-reports/{id}`.

## 4.9 NTF — Notification

| ID | Requirement | Consolidated | Priority | Release · current |
|---|---|---|---|---|
| NTF-01 | Write notifications to a transactional outbox with recipient, template, payload, channel and status. | FR-021 | Must | R1 · Implemented |
| NTF-02 | Deliver by push, SMS, email and, if approved, WhatsApp; templates are versioned and approved. | FR-067 | Must | R2 · Planned |
| NTF-03 | Track delivery status, attempts, next attempt, provider response and retry/backoff; expose failures. | FR-067 | Must | R2 · Planned |
| NTF-04 | Deliver the customer verification code through a channel the customer can access without the engineer's device. | FR-027 | Must | R1.1 · Planned |
| NTF-05 | Audit notification requests and delivery outcomes without storing sensitive codes. | FR-033 | Should | R2 · Partial |

**APIs:** internal `/v1/notifications`, `/v1/notifications/{id}/retry`; provider webhooks for delivery status.

## 4.10 RPT — Reporting & Catalogue

| ID | Requirement | Consolidated | Priority | Release · current |
|---|---|---|---|---|
| RPT-01 | Provide filtered visit, ticket, material, quotation/PO, engineer and compliance reports with freshness and totals. | FR-030 | Must | R2 · Planned |
| RPT-02 | Export filtered reports to PDF/Excel/CSV with an audited export job. | FR-035 | Should | R2 · Planned |
| RPT-03 | Build a catalogue projection from approved publication flags only; never include operational or private fields. | FR-031 | Must | R3 · Planned |
| RPT-04 | Sync the projection to the website/CMS with last-sync status, error log and retry. | FR-032 | Should | R3 · Planned |
| RPT-05 | If defined under OQ-29, provide decision-support analytics (repeat failures, allocation, parts planning, quote conversion). | OQ-29 | Could | R3 · Decision |

**APIs:** target `/v1/reports`, `/v1/exports`, `/v1/catalogue/publications`, `/v1/catalogue/sync`.

## 4.11 AUD — Audit & Integration

| ID | Requirement | Consolidated | Priority | Release · current |
|---|---|---|---|---|
| AUD-01 | Write an immutable audit row for every governed action with actor, entity, action, before/after, reason and request ID. | FR-033 | Must | R1 · Implemented |
| AUD-02 | Provide a searchable, exportable audit query for authorised administrators. | FR-065 | Should | R2 · Partial |
| AUD-03 | Enforce idempotency on mutating APIs with request hashing, stored responses, conflict on changed body and TTL. | NFR-03 | Must | R1 · Implemented |
| AUD-04 | Record integration events, retries and dead-letter failures; provide replay and alerting. | FR-034, NFR-06 | Must | R1.1 · Planned |
| AUD-05 | Record import batches, row errors, approval and outcome. | FR-068 | Must | R1.2 · Planned |

**APIs:** target `/v1/audit`, `/v1/audit/export`, internal idempotency middleware.

## 4.12 GW — API Gateway and BFF

| ID | Requirement | Consolidated | Priority | Release · current |
|---|---|---|---|---|
| GW-01 | Publish versioned OpenAPI contracts per service; support `/v1`, deprecation policy and contract tests. | NFR-11 | Must | R1 · Partial |
| GW-02 | Authenticate every request, enforce rate limits per actor/service and reject unauthenticated or unauthorised calls. | NFR-01 | Must | R1.1 · Partial |
| GW-03 | Generate/echo request IDs; return problem+JSON with code, detail, fields, allowed actions and missing fields. | NFR-07 | Must | R1 · Implemented |
| GW-04 | Provide the dashboard BFF contract: service key and actor phone server-side; browser never holds the key. | FR-037 | Must | R1 · Implemented |
| GW-05 | Expose health, readiness, metrics and traces; alert on error rate, saturation and outbox backlog. | NFR-13 | Must | R2 · Partial |

---

# 5. Cross-service workflows

## 5.1 Centre capture and approval

| Step | Service | Action | Event |
|---|---|---|---|
| 1 | Android → GW → SUB | Create submission with message ID, OCR text, location | `submission.created` |
| 2 | Android → DOC | Upload original photo | `document.stored` |
| 3 | SUB | Extract fields; call geocoder; return warnings/missing fields | `extraction.completed` |
| 4 | Android → SUB | PATCH corrections | `submission.corrected` |
| 5 | Android → MST | Request duplicate candidates and create proposal | `centre.proposed` |
| 6 | Dashboard → MST | Approve/reject/return | `centre.approved` / `centre.rejected` |
| 7 | MST → NTF | Notify requester | `notification.requested` |

## 5.2 Ticket, materials and commercial release

| Step | Service | Action | Event |
|---|---|---|---|
| 1 | Android → TKT | Create Ticket ID linked to CRM ID/equipment | `ticket.created` |
| 2 | TKT | Evaluate approval rules; set pending/approved | `ticket.approval_required` |
| 3 | Dashboard → TKT | Approve/reject/return; assign engineer | `ticket.approved`, `ticket.assigned` |
| 4 | Android → INV | Propose material lines | `material.proposed` |
| 5 | Dashboard → INV | Approve/reject movements | `material.decided`, `stock.changed` |
| 6 | Android → COM | Create quotation; COM calculates GST and PDF | `quotation.issued` |
| 7 | COM → NTF | Email/WhatsApp quotation | `notification.requested` |
| 8 | Dashboard → COM | Capture PO; approve release | `po.received`, `parts.released` |
| 9 | COM → INV | Release stock for quoted parts | `stock.changed` |

## 5.3 Completion, report and feedback

| Step | Service | Action | Event |
|---|---|---|---|
| 1 | Android → CMP | Issue customer code; deliver to customer | `verification.issued` |
| 2 | Android → CMP | Verify code | `verification.verified` |
| 3 | Android → DOC | Upload service report/replacement photos | `document.stored` |
| 4 | CMP | Generate Service Report No. and PDF | `report.generated` |
| 5 | CMP | Run completion gate; mark completed | `ticket.completed` |
| 6 | CMP → NTF | Notify customer/manager | `notification.requested` |
| 7 | Android → CMP | Record feedback | `feedback.recorded` |
| 8 | CMP → NTF | Thank-you/brochure | `notification.requested` |

## 5.4 Catalogue publication

| Step | Service | Action | Event |
|---|---|---|---|
| 1 | Dashboard → MST | Approve model fields and publication flag | `model.published` |
| 2 | RPT | Build allow-listed projection | `catalogue.projection_built` |
| 3 | RPT → CMS | Sync; record status/errors | `catalogue.published` / `catalogue.sync_failed` |
| 4 | Website | Read only the published projection | — |

---

# 6. API standards and contracts

| Rule | Requirement |
|---|---|
| Protocol | HTTPS, JSON, UTF-8; REST resources under `/v1`. |
| Contract | OpenAPI 3.1 per service; generated clients and contract tests; no undocumented fields. |
| Auth | User JWT for app; service key/workload identity for service and BFF; actor resolved server-side. |
| Idempotency | `Idempotency-Key` on all writes; request hash; replay returns stored result; conflict on changed body. |
| Errors | `application/problem+json` with `code`, `detail`, `fields`, `allowed_actions`, `missing_fields`, `request_id`. |
| Pagination | Cursor-based `limit`/`cursor`; no unbounded lists; stable ordering. |
| Time | ISO 8601 UTC; date-only `YYYY-MM-DD`; UI displays IST. |
| Money | Minor units (paise) with currency; server recomputes totals. |
| Versioning | Additive changes in `/v1`; breaking changes in `/v2`; deprecation notice and sunset. |
| Rate limits | Per actor, service and IP; login and customer-code endpoints stricter. |
| Observability | `X-Request-ID`; structured logs without PII; metrics and traces. |
| Security | TLS 1.2+, secrets in a vault, no PII in logs, least-privilege service credentials. |

---

# 7. Data ownership and events

## 7.1 Data ownership

| Data | Owner | Consumers |
|---|---|---|
| Users, roles, teams, sessions | IAM | All services via API/claims |
| Attachments and file metadata | DOC | SUB, MST, TKT, CMP, Dashboard |
| Submissions, extraction results, transcripts | SUB | MST, TKT, Dashboard |
| Addresses, centres, change requests, models, equipment | MST | TKT, INV, COM, CMP, RPT, Dashboard |
| Ticket types, tickets, events, approvals, assignments | TKT | INV, COM, CMP, NTF, RPT, Dashboard |
| Materials, prices, transactions, balances | INV | COM, CMP, RPT, Dashboard, Android |
| Quotations, POs, releases, invoices | COM | TKT, INV, CMP, RPT, Dashboard |
| Verification, reports, feedback, history projection | CMP | TKT, NTF, RPT, Dashboard, Android |
| Outbox and delivery attempts | NTF | All producers |
| Reports, exports, catalogue projection | RPT | Dashboard, Website |
| Audit, idempotency, integration events, imports | AUD | All services, Dashboard |

No service may query another service's database. Reference data is cached only with an expiry and an invalidation event.

## 7.2 Event catalogue

| Event | Producer | Consumers | Purpose |
|---|---|---|---|
| `submission.created` | SUB | MST, AUD | Start duplicate/proposal workflow |
| `extraction.completed` | SUB | MST, Dashboard | Fields ready for review |
| `centre.proposed` | MST | NTF, Dashboard | Approval task |
| `centre.approved` | MST | TKT, NTF, RPT | Master available |
| `equipment.created` | MST | TKT, CMP, RPT | Asset available |
| `ticket.created` | TKT | NTF, RPT | Work item |
| `ticket.approved` | TKT | NTF, RPT | Work may start |
| `ticket.assigned` | TKT | NTF | Engineer notified |
| `ticket.status_changed` | TKT | NTF, RPT | Status projection |
| `material.proposed` | INV | NTF, Dashboard | Inventory approval task |
| `material.decided` | INV | TKT, NTF, RPT | Stock and ticket update |
| `quotation.issued` | COM | NTF, TKT, RPT | Customer delivery |
| `quotation.approved` | COM | NTF, RPT | Commercial approval |
| `po.received` | COM | INV, NTF, RPT | Release eligibility |
| `parts.released` | COM | INV, TKT, RPT | Stock issue |
| `report.generated` | CMP | DOC, Dashboard, RPT | Completion evidence |
| `ticket.completed` | CMP | NTF, RPT, TKT | Close and history |
| `feedback.recorded` | CMP | NTF, RPT | Thank-you/brochure |
| `notification.requested` | All | NTF | Delivery |
| `notification.delivered` / `failed` | NTF | AUD, Dashboard | Delivery status |
| `audit.recorded` | All | AUD | Immutable trail |
| `catalogue.published` | RPT | Website, Dashboard | Public catalogue update |

Events are at-least-once; consumers must be idempotent by event ID. Failed events go to a dead-letter queue with replay and alerting.

---

# 8. Non-functional requirements

| ID | Requirement | Acceptance |
|---|---|---|
| BE-NFR-01 | Each service can be deployed, scaled and rolled back independently behind the gateway. | Independent deploy test; no shared runtime state. |
| BE-NFR-02 | Each service owns its schema; no cross-service database access. | Schema review; network policy denies direct DB access. |
| BE-NFR-03 | P95 API reads ≤ 300 ms, writes ≤ 500 ms, extraction ≤ 8 s excluding provider latency, PDF ≤ 5 s. | Load test at target volume. |
| BE-NFR-04 | Outbox/event delivery is reliable; failures are visible, retryable and replayable without duplicate business effects. | Chaos test on broker/consumer failure. |
| BE-NFR-05 | Idempotency covers all writes; replay returns the stored response; a changed body conflicts. | Replay test on every write. |
| BE-NFR-06 | Service-to-service calls are authenticated, authorised and encrypted; secrets are rotated. | Security review; no static shared secret in code. |
| BE-NFR-07 | Request IDs, structured logs, metrics and traces span gateway → service → event consumer. | Trace a sampled request end-to-end. |
| BE-NFR-08 | Horizontal scale to 500 users, 2,000 tickets/month and 100,000 attachments/year. | 2× target for 1 hour. |
| BE-NFR-09 | Per-service backup/restore; RPO ≤ 15 min, RTO ≤ 4 h; quarterly restore test. | Restore drill. |
| BE-NFR-10 | API contracts are versioned and contract-tested; breaking changes require a new version. | CI contract test. |
| BE-NFR-11 | PII is minimised, encrypted at rest, retained per policy and deleted on approval; no PII in logs. | DPDP review; log scan. |
| BE-NFR-12 | CI/CD builds, tests, scans, deploys and rolls back each service. | Pipeline evidence; failed deploy rollback. |

---

# 9. Migration and build sequence

## 9.1 Current state

The monolith has 22 tables and 47 `/v1` domain operations. Identity, submissions, centres, tickets, materials, verification, completion, feedback, audit and outbox are implemented; quotations, POs, service reports, reports, catalogue, imports and notification delivery are not. The monolith remains the working system during migration.

## 9.2 Strangler sequence

| Phase | Extract / build | Exit criteria |
|---|---|---|
| **0 — Contracts** | Identifier model, job status, API standards, event schema, data ownership, gateway | Contracts approved; contract tests scaffolded |
| **1 — Platform** | IAM, DOC, AUD, NTF | Auth, files, audit and outbox run independently; monolith uses them through APIs |
| **2 — Capture** | SUB, MST | Centre capture/approval parity; duplicate matching and extraction stable |
| **3 — Service** | TKT, INV | Ticket lifecycle, assignment, materials and balances parity; no lost events |
| **4 — Commercial/completion** | COM, CMP | Quotation/PO/release and service report/completion pass UAT |
| **5 — Assurance** | RPT, catalogue | Reports, exports, catalogue projection and sync pass |

**Alternative:** a greenfield microservice build is possible but higher risk. The recommendation is the strangler path because it preserves the 114-test baseline and lets Anita continue operating during the transition. The choice is an architecture decision for the program.

## 9.3 Migration controls

- One service extracted at a time; the monolith calls the new service through its API.
- Dual-write only through the outbox, never two sources of truth.
- A feature flag routes reads/writes per service; rollback restores the monolith path.
- Reconciliation compares the monolith projection and the new service for a defined period.
- No production cutover until replay, reconciliation and rollback tests pass.

---

# 10. Acceptance and UAT

| ID | Scenario | Expected result |
|---|---|---|
| BE-UAT-01 | Authentication matrix | App JWT, dashboard BFF and service caller each get the correct scope; unauthenticated calls fail |
| BE-UAT-02 | Ticket create replay | Same idempotency key returns the same Ticket ID; changed body conflicts |
| BE-UAT-03 | Centre approval event | Approval commits master, audit and outbox atomically; notification delivered once |
| BE-UAT-04 | Material approval replay | Stock changes once; replay returns the same result |
| BE-UAT-05 | Quotation GST | Server totals and PDF match approved template; finance sign-off |
| BE-UAT-06 | PO release saga | Release blocked without approved quotation/PO; failure compensates without stock loss |
| BE-UAT-07 | Service report | Report number unique; PDF contains required fields; stored against Ticket ID |
| BE-UAT-08 | Verification | Code hashed, TTL/attempts enforced, customer delivery only, no code in logs |
| BE-UAT-09 | Notification failure | Failed delivery retries, then dead-letters and alerts; business state unchanged |
| BE-UAT-10 | Contract tests | Each service's OpenAPI matches client expectations; breaking change is rejected |
| BE-UAT-11 | Backup/restore | Service restores within RTO; events replay without duplicates |
| BE-UAT-12 | Catalogue projection | Only published allow-listed fields are exported; internal fields absent |

---

# 11. Dependencies, decisions and risks

## 11.1 Decisions

D-01 ticket types, D-02 identifiers, D-03 GST/templates, D-04 customer code, D-05 part master/prices/barcode, D-06 catalogue/billing, D-07 job status, D-08 WhatsApp. OQ-07 import, OQ-08 system of record, OQ-09 templates, OQ-12 stock semantics, OQ-18 performance, OQ-19 part data, OQ-21 billing, OQ-29 decision support, OQ-30 organisation hierarchy, OQ-31 report numbering.

## 11.2 Risks

| Risk | Control |
|---|---|
| Distributed transaction failure | Saga/compensation; outbox; reconciliation; no dual source of truth |
| Event duplication or loss | Idempotent consumers; DLQ; replay; alerting |
| Service sprawl and operational cost | Start with service-aligned modules; extract only when contract/team/scale justify |
| Data inconsistency during migration | Dual-read comparison; feature flags; rollback; no production cutover before parity |
| PII in logs or events | Payload allow-list; hashing; log scan; retention policy |
| Provider outage (SMS/email/WhatsApp/LLM/geocoder) | Timeout, retry, circuit breaker, fallback and visible failure |

---

# Appendix A — API catalogue by service

| Service | Current and target APIs |
|---|---|
| IAM | `/v1/auth/login`, `/v1/auth/me`, `/v1/users/resolve`, `/v1/users/register`, `/v1/users/{id}`; target `/v1/users`, `/v1/roles`, `/v1/teams`, `/v1/sessions` |
| DOC | `/v1/submissions/{id}/attachments`, `/v1/attachments/{id}`, `/v1/attachments/{id}/content`, `/v1/tickets/{id}/attachments` |
| SUB | `/v1/submissions`, `/v1/submissions/{id}`, `/v1/submissions/{id}/extract`, `/v1/address/resolve`, `/v1/centres/match`; target `/v1/transcriptions` |
| MST | `/v1/centres`, `/v1/centres/{id}`, `/v1/centres/{id}/change-requests`, `/v1/change-requests`, `/v1/change-requests/{id}/decision`, `/v1/models`, `/v1/equipment`, `/v1/equipment/{id}`; target `/v1/imports` |
| TKT | `/v1/service-types`, `/v1/tickets`, `/v1/tickets/{id}`, `/v1/tickets/{id}/status`, `/v1/tickets/{id}/decision`; target assignment/observation APIs |
| INV | `/v1/materials`, `/v1/inventory/transactions`, `/v1/inventory/transactions/{id}/decision`, `/v1/inventory/balances`; target availability, image and barcode lookup |
| COM | Target `/v1/quotations`, `/v1/quotations/{id}`, `/v1/quotations/{id}/send`, `/v1/quotations/{id}/pdf`, `/v1/purchase-orders`, `/v1/purchase-orders/{id}/release`, `/v1/commercial/register` |
| CMP | `/v1/tickets/{id}/verification`, `/v1/tickets/{id}/verify-code`, `/v1/tickets/{id}/complete`, `/v1/tickets/{id}/feedback`, `/v1/equipment/{id}/history`; target `/v1/service-reports/{id}` |
| NTF | Internal `/v1/notifications`, `/v1/notifications/{id}/retry`, provider delivery webhooks |
| RPT | Target `/v1/reports`, `/v1/exports`, `/v1/catalogue/publications`, `/v1/catalogue/sync` |
| AUD | Target `/v1/audit`, `/v1/audit/export`; internal idempotency middleware |
| GW | Edge routing, auth, rate limiting, request IDs; dashboard BFF contract |

# Appendix B — Build traceability

| Consolidated FRs owned by Backend | Service requirements |
|---|---|
| FR-002 | IAM-01–IAM-06 |
| FR-003 | DOC-01–DOC-05 |
| FR-005, FR-008, FR-009 | SUB-02, SUB-04, SUB-05 |
| FR-011, FR-012 | MST-01–MST-03 |
| FR-019 | TKT-04 |
| FR-021 | NTF-01–NTF-05 |
| FR-022 | TKT-03 |
| FR-025 | INV-03–INV-06 |
| FR-027 | CMP-01, NTF-04 |
| FR-032 | RPT-04 |
| FR-033 | AUD-01–AUD-05 |
| FR-034 | SUB-07, AUD-04 |
| FR-037 | IAM-03, GW-02 |
| FR-042 | MST-02, MST-04, TKT-02 |
| FR-056, FR-058 | COM-02, COM-03 |
| FR-060 | TKT-04 |
| FR-063 | CMP-02 |
| FR-067 | NTF-02, NTF-03 |
| FR-068 | MST-08, AUD-05 |

Supporting slices from FR-001, 004, 006, 007, 010, 013–018, 020, 023, 024, 026, 028, 029, 031, 035, 039, 041, 043–049, 051–055, 057, 059, 061, 062, 064–066 are covered by the relevant service requirements and cross-service workflows.

# Appendix C — Glossary

| Term | Meaning |
|---|---|
| **Service** | Independently deployable domain component that owns its data and API. |
| **Outbox** | Transactional table written with the business change; a dispatcher publishes events. |
| **Saga** | Coordinated sequence of local transactions with compensating actions. |
| **DLQ** | Dead-letter queue for events that cannot be processed. |
| **BFF** | Backend-for-frontend used by the dashboard. |
| **Ticket ID** | Primary operational identifier of a service visit. |
