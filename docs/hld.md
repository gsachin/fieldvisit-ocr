# Anita Field Service Platform — High-Level Design

| | |
|---|---|
| Version | 1.0 |
| Date | 1 November 2026 |
| Status | Steps 1–5 implemented; reports/catalogue next |
| Sources | `Anita_Medical_BRD.pdf` Android edition v1.0 (22 Oct 2026), `docs/brd-reuse-assessment.html` |
| Related | [`lld.md`](lld.md), [`brd-traceability.md`](brd-traceability.md) |

## 1. Purpose

Build the backend APIs, the field Android app and the internal web dashboard for the Anita Medical
Systems field service platform described in the BRD. The PDF edition (22 October 2026) is the
source of truth: field users capture and review work in the native Android app, and the app calls
this backend. The WhatsApp edition is an alternate draft, not the selected channel.

The design covers the full BRD. Steps 1–4 are implemented; the remaining phases are defined in §13.

## 2. Scope

### In scope

- Android app sign-in and identity resolution by phone number.
- Submission intake from the app, attachment storage, on-device OCR and LLM extraction.
- Address enrichment, centre matching and duplicate detection.
- Proposed versus approved centre master with change requests and version history.
- Equipment, model and service-type master data.
- Ticket lifecycle, manager approval, notifications.
- Material line items, inventory ledger and reconciliation.
- Owner/centre verification code, completion validation, visit feedback.
- Internal dashboard for managers, master-data, inventory and administrators.
- Audit trail, reports, exports, configuration and public-catalogue publication.

### Out of scope

- WhatsApp account management, message templates, webhook receipt and conversation state.
- Android store distribution, device management and mobile device management (MDM).
- Automated medical-device control or remote diagnosis.
- ERP/CRM/inventory integration until the system of record is confirmed.
- Billing, payments, contract creation, warranty adjudication.
- Public display of internal visits, owner codes, private contacts or stock movements.

## 3. Design principles

1. **Approved data is never overwritten by extraction.** Every master change is a proposal with
   before/after values, a reviewer and a decision.
2. **The API is the product contract.** The Android app and dashboard are clients. Responses are
   explicit about missing fields and allowed next actions.
3. **Stateless API.** The app owns capture and review state; the backend validates each request and
   returns what is missing. Every write carries an idempotency key and an authenticated actor.
4. **Reuse the extraction core.** The existing OpenAI-compatible client, prompt versioning and
   validation primitives carry over. The customer-card schemas do not.
5. **Explicit state machines.** Ticket and change-request transitions are validated; invalid
   transitions return `409`.
6. **Everything auditable.** Creation, edits, decisions, stock movements and code attempts write
   an audit row in the same transaction.
7. **PII stays out of logs.** No phone numbers, OCR text or attachment contents in application
   logs. Request IDs only.
8. **The public catalogue is a projection.** It is built from approved publication flags, never
   from operational tables.

## 4. System context

```
Field visitor ── Android app ──► FastAPI domain API ──► PostgreSQL
   (CameraX, ML Kit, Room,           │     │      │
    WorkManager, user JWT)           │     │      └──► LLM (OpenAI-compatible)
                                     │     └─────────► OCR provider (server fallback)
                                     └───────────────► Geocoder
                                            ▲
                                            │ service key (dashboard BFF)
                                 ┌─────────────────────┐
                                 │  Web dashboard      │
                                 └─────────────────────┘
                                            │ approved catalogue
                                            ▼
                                   Website / CMS
```

Actors: field visitor, reporting manager, master-data administrator, inventory/store user,
website/content administrator, system administrator, public website visitor.

## 5. Architecture overview

| Layer | Responsibility |
|---|---|
| Channel | Native Android app. Owns camera capture, on-device OCR, review, local drafts and sync. |
| API | FastAPI `/v1`. Authentication, idempotency, validation, pagination, problem+JSON errors. |
| Domain services | Identity, submission, extraction, address, matching, centre master, equipment, tickets, approvals, inventory, verification, feedback, catalogue, audit. |
| Integrations | OCR provider, OpenAI-compatible LLM, geocoder, attachment storage, notification outbox, website/CMS sync. |
| Persistence | PostgreSQL 16. SQLAlchemy 2 models, Alembic migrations. |
| Surfaces | Android field app, internal web dashboard (Next.js), public website catalogue. |

The API process is a single deployable unit. OCR, geocoding and LLM are provider interfaces so the
pilot can run locally and production can swap vendors without touching domain code.

## 6. Components

| ID | Component | Responsibility | BRD |
|---|---|---|---|
| C-01 | API gateway | Service-key auth for the dashboard, user JWT for the app, actor resolution, request ID, rate limits, idempotency, error envelope | NFR-01, NFR-03 |
| C-02 | Identity | Phone resolution, controlled registration, roles and teams | FR-002, §4 |
| C-03 | Submission | Raw intake record, corrections, status, links to attachments and extraction | FR-001, FR-003, FR-007, FR-008 |
| C-04 | Extraction | Prompt + JSON schema per document type, one repair retry, warnings and auto-fixes | FR-006, FR-014 |
| C-05 | OCR | On-device ML Kit OCR in the app, with a server-side provider as fallback | FR-006, FR-014 |
| C-06 | Address | Reverse geocoding, field suggestions, verification status | FR-004, FR-005, FR-011 |
| C-07 | Matching | Normalization and weighted candidate scoring for duplicate centres | FR-009 |
| C-08 | Centre master | Approved centres, address links, services, hours, status | FR-012 |
| C-09 | Change requests | Proposed create/update/merge, previous and proposed values, decision history | FR-008, FR-010 |
| C-10 | Equipment and models | Installed base, serial numbers, model lookup, manual entry | FR-013–FR-016 |
| C-11 | Tickets | Service purpose, lifecycle, assignment, equipment history | FR-017, FR-018, FR-022, FR-026 |
| C-12 | Approvals | Rule evaluation, manager queue, approve/reject/return | FR-019–FR-021 |
| C-13 | Inventory | Material line items, transactions, balances, reconciliation | FR-023–FR-025 |
| C-14 | Verification | Owner/centre code hash, expiry, attempt limits, completion gate | FR-027, FR-028 |
| C-15 | Notifications | Transactional outbox for push/in-app delivery | FR-021, FR-029 |
| C-16 | Audit | Before/after values for every governed change | FR-033, NFR-07 |
| C-17 | Dashboard | Queues, master data, tickets, inventory, reports, configuration | FR-020, FR-030, FR-035, FR-036 |
| C-18 | Catalogue | Publication flags and controlled sync to the website | FR-031, FR-032 |

## 7. Key flows

### 7.1 Centre capture

1. The field visitor photographs the signboard in the Android app; ML Kit runs OCR on-device.
2. The app creates a submission with a client-generated message ID, sender phone, location and OCR
   text: `POST /v1/submissions`.
3. The app uploads the original image: `POST /v1/submissions/{id}/attachments`.
4. `POST /v1/submissions/{id}/extract` runs LLM extraction with the centre schema; if OCR text is
   missing or below the confidence floor, the server OCR provider is used as a fallback.
5. The response returns fields, warnings, auto-fixes and `missing_fields`.
6. The app presents the fields for correction. `PATCH /v1/submissions/{id}` stores the changes.
7. `POST /v1/address/resolve` enriches district, locality, post office and PIN from GPS.
8. `POST /v1/centres/match` returns duplicates with scores and reasons.
9. `POST /v1/centres/proposals` creates a pending change request (`kind=create` or `update`).
10. A manager decides in the dashboard. Approval creates or updates the approved master and emits a
    notification; the app shows the status on its proposal screen.

### 7.2 Equipment and service ticket

1. The app captures the nameplate photo and creates an `equipment` submission.
2. Extraction returns serial, make and model. Unmatched models are flagged.
3. The visitor selects a service type from `GET /v1/service-types`.
4. `POST /v1/tickets` creates a ticket linked to centre, equipment, visitor and service type.
5. Approval rules decide whether the ticket enters `pending_approval`; the manager decides.
6. Status changes append `ticket_events`; the app receives a push or in-app notification.

### 7.3 Materials and completion

1. Slip photos are stored as attachments.
2. Material line items are posted to the ticket with type, quantity, unit and evidence.
3. Stock changes only when a transaction is approved, under the configured rules.
4. Before completion, mandatory fields, evidence and approvals are validated.
5. The owner/centre code is verified against the active ticket, with expiry and attempt limits.
6. Completion appends equipment history and emits a feedback request.
7. Feedback closes the ticket and queues the brochure message.

### 7.4 Catalogue publication

1. A website administrator marks approved model fields publishable.
2. A sync job exports only approved, publishable fields with last-sync status and error logging.
3. Internal visits, private phones, owner codes and inventory never enter the export.

## 8. Data architecture

Three tiers:

- **Raw** — `submissions` and `attachments`. Immutable evidence plus extracted values.
- **Proposed** — `centre_change_requests` (and later model/equipment change requests). Never read
  by operational workflows as if approved.
- **Approved** — `centres`, `addresses`, `equipment`, `models`, `tickets`, inventory. Written only
  through a decision or a completed workflow.

Every approved row carries `approved_at` and `approved_by`. Updates increment `version` and write
the prior values into the change request and `audit_log`. IDs are UUIDs. Money is stored in minor
units; quantities use `numeric(12,3)`.

The full table design is in [`lld.md`](lld.md) §3.

## 9. API architecture

- Base path `/v1`; OpenAPI at `/openapi.json`.
- Authentication: user JWT for the Android app; `X-Service-Key` for the dashboard BFF. The app
  never holds the service key. Service clients may pass `X-Actor-Phone`; app requests resolve the
  actor from the token.
- Every mutating request requires `Idempotency-Key`. Replays with the same body return the stored
  response; a different body returns `409 IDEMPOTENCY_CONFLICT`.
- Errors use `application/problem+json` with `code`, `detail`, `fields`, `allowed_actions` and
  `request_id`.
- Lists use `limit` (default 50, max 200) and an opaque `cursor`. Responses return
  `items` and `next_cursor`.
- All timestamps are ISO 8601 UTC. Date-only fields use `YYYY-MM-DD`.
- Rate limits apply per service key and per actor phone.

The endpoint catalogue and payloads are in [`lld.md`](lld.md) §5–§7.

## 10. Dashboard architecture

A Next.js application served separately from the API. The backend issues a JWT with role claims at
`POST /v1/auth/login`; the console stores it in an HTTP-only cookie and calls the API through a BFF
that adds the service key and actor phone. Implemented in `dashboard/` with role gates, an
attachment proxy and a browser smoke test.

Screens by role:

| Role | Screens |
|---|---|
| Reporting manager | Approval queue, ticket detail, team dashboard |
| Master-data admin | Centre proposals, duplicates, centre/address master, model master |
| Inventory user | Material approvals, stock ledger, reconciliation |
| Website admin | Catalogue publication and sync status |
| System admin | Users, roles, service types, approval rules, audit, retention |
| Field visitor | No dashboard access; Android app only |

## 11. Security and privacy

- RBAC with six roles and least privilege. Role checks in the service layer, not only the route.
- Service key is a secret held only by the dashboard BFF; rotate per environment. The Android app
  holds a user JWT, stored in Android Keystore/EncryptedSharedPreferences in production.
- Passwords use Argon2id. Verification codes are stored as hashes, never plaintext.
- TLS everywhere. Database and attachment storage encrypted at rest in production.
- Attachment access is authorised; no public or guessable URLs. Content-addressed storage keys.
- PII minimisation: logs contain request ID, route, status and latency only.
- DPDP: purpose notice, retention schedule, access and deletion workflow. Attachment retention is
  configurable per evidence type.
- Audit rows retain before/after values for the agreed retention period.
- Rate limits and payload size limits defend the API; uploads are MIME-checked and size-capped.

## 12. Non-functional design

| NFR | Design response |
|---|---|
| Security | User JWT for the app, service key for the dashboard, RBAC, Argon2id, hashed codes, encrypted transport, audit |
| Privacy | Data minimisation, retention config, no PII logs, authorised attachments |
| Reliability | Idempotency keys, unique message ID, transactional outbox, retry with backoff |
| Performance | P95 targets: reads ≤ 300 ms, writes ≤ 500 ms, extraction ≤ 8 s excluding model latency |
| Usability | API returns missing fields and next actions; the app renders prompts and correction paths |
| Recovery | Nightly database backup, attachment backup, outbox replay, migration rollback |
| Auditability | `audit_log` and `ticket_events` with actor, timestamp and before/after |
| Data quality | Field validators, PIN format, phone normalisation, duplicate scoring |
| Compatibility | UTF-8, JPEG/PNG/WebP/PDF uploads, English + Devanagari OCR, responsive dashboard |

## 13. Delivery phases

### Step 1 — Foundation (this milestone)

- Target package layout; legacy card endpoints frozen.
- SQLAlchemy models and initial Alembic migration for identity, intake, masters, service,
  inventory, control.
- Database session management, settings, test fixtures.
- Existing 20 backend tests remain green.

### Step 2 — Centre capture API (this milestone)

- `users/resolve`, `users/register`.
- `submissions` create/read/patch, attachment upload.
- Centre extraction (prompt, schema, validation) with warnings and missing fields.
- `address/resolve` provider interface.
- `centres/match` with explainable scores.
- Centre proposals and change requests, listing and decision.
- Tests for idempotency, matching, approval and master creation.

### Step 3 — Dashboard v1 (implemented 1 November 2026)

Next.js console with HTTP-only JWT sessions, role gates, centre approval queue, proposal detail
with current-versus-proposed values, evidence preview, duplicate candidates, submission review and
approved centre search. Argon2id passwords, a `create-user` CLI and a browser smoke test.

### Step 3.5 — Android field client (implemented 1 November 2026)

Native app moved to the v1 API: user sign-in, centre submission with on-device OCR, attachment
upload, extraction/review, duplicate lookup, proposal submission, proposal status and sign-out.
CameraX, ML Kit and the design system are reused; the service key is gone. The legacy Room/
WorkManager queue is not yet wired to the v1 flow; offline queue and push are the next client
increments. Equipment, tickets, materials and verification follow the backend phases.

### Step 4 — Equipment, tickets, approvals (backend implemented 1 November 2026)

Model master create/search, equipment registration with serial duplicate detection, service types,
nameplate extraction (`nameplate-v1`), ticket creation with approval-rule evaluation, manager
approve/reject/return, transition validation, ticket events, audit and notification outbox. A
returned ticket must be resubmitted for approval before work starts. Completion now goes through
the step-5 gate: notes, evidence, material approvals and owner-code verification are required.

The Android equipment/nameplate and ticket screens are implemented in app 0.8.0 (centre search,
equipment list, nameplate capture/review, model lookup, ticket create, ticket history and
approve/reject/return). The dashboard ticket queue, ticket detail and approve/reject/return are
implemented and covered by the browser smoke test.

### Step 5 — Materials, completion, feedback (implemented 1 November 2026)

Material master and ticket material line items, a proposed/approved inventory ledger with signed
balances, inventory approval, ticket-scoped material and completion evidence, HMAC-hashed owner
codes with expiry and attempt limits, the completion gate, feedback with a brochure/thanks outbox
entry, and equipment history. The Android app adds start-visit, materials, completion and feedback;
the dashboard adds the inventory queue and shows materials, evidence and feedback on ticket detail.

### Step 6 — Reports, catalogue, configuration

Filtered reports, exports, publication flags, catalogue sync, admin configuration.

## 14. Risks and open decisions

| Risk / decision | Impact | Current position |
|---|---|---|
| OCR provider and language coverage | Extraction quality, review load | PaddleOCR interface; provider chosen before production |
| Geocoder licensing | Address quality, cost | Interface; Nominatim for development only |
| Serial-number uniqueness | Duplicate equipment records | Not enforced; flagged for master-data review until confirmed |
| Device photo quality / offline capture | Poor evidence or lost work | On-device OCR, retake prompts, Room/WorkManager queue, server OCR fallback |
| Service key in the app | Fleet-wide secret exposure | App uses a user JWT; the service key stays server-side |
| App distribution and updates | Field devices on old builds | Private Play/MDM, version check, forced update path |
| One number, multiple roles | RBAC and queues | Resolve returns all roles; approval rules tolerate multiple |
| Inventory system of record | Ledger vs ERP | Build ledger locally; integration out of scope |
| Retention policy | DPDP compliance | Configurable; policy required before pilot |
| Legacy card endpoints | Dead code | Frozen; removed after the centre slice is verified |

## 15. Traceability

Every BRD objective, role, functional requirement, non-functional requirement, data entity,
business rule and UAT scenario is mapped to an HLD component, an LLD artifact and a test in
[`brd-traceability.md`](brd-traceability.md). Implementation is not complete until the mapped
test or evidence exists.
