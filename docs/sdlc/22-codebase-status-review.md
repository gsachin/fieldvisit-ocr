> **Lens:** TPO + Architect · **Decided by:** TPO (delivery status), Architect (boundary status) · **Inputs:** live `backend/`, `dashboard/`, `android/`, `contracts/`, `migrations/` · **Method:** route enumeration from `docs/openapi.json` (56 operations), router→service→model→migration trace, dashboard/Android call-site trace, `pytest` execution · **Date:** 2026-12-05
>
> **Status: HISTORICAL SNAPSHOT (2026-12-05).** Sections 2–8 describe the tree at that date. Read **§9 (2026-12-12 addendum, reconciled 2026-12-13 in §9.2)** for the current module/API/story status — MOD-04, US-012/013, D-04, OIDC, MOD-07 Phase 0 and the inventory/completion block have since landed.

# Codebase Status Review — Modules, APIs and Pending Work

## 1. Review method and status legend

- Enumerated all 56 OpenAPI operations from `docs/openapi.json` and traced each to its router, service and tests.
- Read every backend router (`api/v1/*.py`), the domain services, SQLAlchemy models and the two Alembic migrations.
- Traced dashboard call sites (`dashboard/infrastructure/api.ts`, `dashboard/app/**`) and Android endpoints (`data/FieldApi.kt`, `data/ServiceModels.kt`, `ui/completion/*`).
- Ran `pytest` (180 passed) and the contract checks (API registry PASS, OpenAPI contract PASS).
- **Status:** **Implemented** = works end-to-end with code/tests; **Partial** = real code exists but a plan/R1.2 requirement is missing; **Missing** = no model, migration, route or service; **Placeholder** = code path exists but is a dev-only provider/default.

## 2. Module status summary

| Module | Status | Implemented now | Pending vs plan | Code evidence |
|---|---|---|---|---|
| MOD-01 Master data (MST) | **Partial** | Centre matching/proposals/change requests, model/equipment create-read-history, address resolve, service-type read | No centre/equipment/model update-delete APIs; service-type and approval-rule CRUD absent; centre GSTIN and equipment CRM ID absent; geocoder default `null` | `api/v1/centres.py`, `change_requests.py`, `masters.py`, `addresses.py`; `db/models/master.py:74-173`; `config.py:107` |
| MOD-02 Service workflow (TKT) | **Partial** | Ticket create/list/get, status transitions, manager decision, attachments, material proposal, feedback | No assignment API/assignee field; no PMS/AMC schedule table or API; service-type/approval-rule CRUD absent; no CloudEvents publication | `api/v1/tickets.py`; `services/tickets.py:36-53,265-382,508-569`; `db/models/service.py:59-108` |
| MOD-03 Inventory (INV) | **Partial** | Material master create/list, signed ledger, propose/approve/reject, balance projection | No price/GST/HSN/barcode/serial fields; no stock-location master; no holds/reservations; **negative stock is allowed** on approval; no material update | `api/v1/inventory.py`; `services/inventory.py:320-448`; `db/models/inventory.py:35-79`; `tests/test_inventory.py:66-81` |
| MOD-04 Commercial (COM) | **Missing** | — | No quotation, quotation-line, PO, PO-line, release or commercial-register model/table/route; chargeable parts are not gated by quotation/PO (BR-14) | `db/models/__init__.py:3-37`; `migrations/versions/0001_initial.py:24-405`; `api/v1/__init__.py:25-33`; repo-wide `quotation\|purchase_order\|release` search = 0 hits |
| MOD-05 Verification & reports (CMP) | **Partial** | HMAC-hashed code, 15-min TTL, 5 attempts, lock/reissue, per-ticket/actor/IP limits, completion gate, feedback, equipment history | **Code is returned to the engineer** and “show to owner”, not customer-delivered (ADR-013/D-04); no service-report model/PDF/report number/version/amendment; completion gate does not require a report/signature | `api/v1/tickets.py:417-474`; `services/verification.py:63-160`; `services/tickets.py:572-622`; no `service_reports` table in migration |
| MOD-06 Integration foundation (NTF/AUD) | **Partial** | Audit rows, idempotency keys, notification outbox rows, outbox-age SLO | No dispatcher/templates/delivery result; no `outbox_events`/CloudEvents producer (22 event schemas exist but nothing publishes); no `external_refs`; no audit read/admin API | `services/notifications.py:13-37`; `services/audit.py:1-30`; `contracts/events/` (23 files); no producer match in `backend/app` |
| MOD-07 Finance connector | **Missing** | — | No ERP/Tally/Zoho adapter, mapping table or reconciliation code; conditional on D-06 | `backend/app/integrations/` contains only geocoding, OCR and storage |

## 3. API status by module

### 3.1 MOD-01 — Master data (16 operations)

| API | Status | Evidence | Pending / note |
|---|---|---|---|
| POST `/v1/centres/match` | Implemented | `api/v1/centres.py:28`; `services/matching.py`; `tests/test_matching.py` | — |
| POST `/v1/centres/proposals` | Implemented | `api/v1/centres.py:40`; `services/centres.py`; `tests/test_centres.py` | — |
| GET `/v1/centres` | Implemented | `api/v1/centres.py:77` | — |
| GET `/v1/centres/{centre_id}` | Implemented | `api/v1/centres.py:108` | — |
| POST `/v1/centres/{centre_id}/change-requests` | Implemented | `api/v1/centres.py:114` | — |
| GET `/v1/change-requests` | Implemented | `api/v1/change_requests.py:35` | — |
| GET `/v1/change-requests/{request_id}` | Implemented | `api/v1/change_requests.py:75` | — |
| POST `/v1/change-requests/{request_id}/decision` | Implemented | `api/v1/change_requests.py:92` | — |
| GET `/v1/service-types` | Partial | `api/v1/masters.py:26`; `db/models/service.py:37-56` | Read-only; no create/update/deactivate API |
| GET `/v1/models` | Partial | `api/v1/masters.py:34` | Read-only list |
| POST `/v1/models` | Partial | `api/v1/masters.py:50` | Create only; no update/deactivate |
| GET `/v1/equipment` | Implemented | `api/v1/masters.py:67` | — |
| POST `/v1/equipment` | Implemented | `api/v1/masters.py:86` | — |
| GET `/v1/equipment/{equipment_id}` | Implemented | `api/v1/masters.py:123` | — |
| GET `/v1/equipment/{equipment_id}/history` | Implemented | `api/v1/masters.py:133`; `services/history.py`; `tests/test_equipment_history.py` | — |
| POST `/v1/address/resolve` | Implemented / Placeholder provider | `api/v1/addresses.py:11`; `integrations/geocoding/factory.py` | Default `GEOCODER_PROVIDER=null`; Nominatim exists but is not the default (`config.py:107`) |

### 3.2 MOD-02 — Service workflow (9 operations; verification/close counted under MOD-05)

| API | Status | Evidence | Pending / note |
|---|---|---|---|
| POST `/v1/tickets` | Implemented | `api/v1/tickets.py:115`; `services/tickets.py:265-382`; `tests/test_tickets.py:42-120` | Approval routing works |
| GET `/v1/tickets` | Implemented | `api/v1/tickets.py:152`; `services/tickets.py:385-416` | Role-scoped list |
| GET `/v1/tickets/{ticket_id}` | Implemented | `api/v1/tickets.py:182` | — |
| PATCH `/v1/tickets/{ticket_id}/status` | Implemented | `api/v1/tickets.py:199`; `services/tickets.py:36-53,419-505` | Completion is deliberately blocked here |
| POST `/v1/tickets/{ticket_id}/decision` | Implemented | `api/v1/tickets.py:245`; `services/tickets.py:508-569` | — |
| GET `/v1/tickets/{ticket_id}/attachments` | Implemented | `api/v1/tickets.py:286` | — |
| POST `/v1/tickets/{ticket_id}/attachments` | Implemented | `api/v1/tickets.py:302`; `services/submissions.py` | Evidence pipeline + storage |
| GET `/v1/tickets/{ticket_id}/materials` | Implemented | `api/v1/tickets.py:365` | — |
| POST `/v1/tickets/{ticket_id}/materials` | Implemented, commercial guard missing | `api/v1/tickets.py:376`; `services/inventory.py:155-264` | No quotation/PO/exception check (BR-14) |
| **Assignment API** | **Missing** | No assign route; `db/models/service.py:59-108` has no assignee | Needed for dispatch/assignment scope |
| **PMS/AMC schedule API** | **Missing** | No `maintenance_schedules` table in `0001_initial.py`; no route | Planned in MOD-02 |
| **Service-type/approval-rule CRUD** | **Missing** | `api/v1/masters.py:26` is read-only; `ApprovalRule` model exists (`db/models/control.py:32-42`) but no route | Rules can only be seeded/edited in DB |

### 3.3 MOD-03 — Inventory (6 operations)

| API | Status | Evidence | Pending / note |
|---|---|---|---|
| GET `/v1/materials` | Partial | `api/v1/inventory.py:33`; `services/inventory.py:56-77` | No price/GST/HSN/barcode in output (`api_schemas/inventory.py:12-18`) |
| POST `/v1/materials` | Partial | `api/v1/inventory.py:47`; `services/inventory.py:80-117` | Fields limited to code/name/unit/active/location (`api_schemas/inventory.py:21-28`) |
| GET `/v1/inventory/transactions` | Implemented | `api/v1/inventory.py:84` | — |
| GET `/v1/inventory/transactions/{transaction_id}` | Implemented | `api/v1/inventory.py:118` | — |
| POST `/v1/inventory/transactions/{transaction_id}/decision` | Partial | `api/v1/inventory.py:131`; `services/inventory.py:320-386` | Approves without a balance/negative-stock check; no override record |
| GET `/v1/inventory/balances` | Partial | `api/v1/inventory.py:179`; `services/inventory.py:389-448` | Projection only; no holds; includes proposed but allows negative on-hand |
| **Material update/barcode lookup** | **Missing** | No route in `api/v1/inventory.py` | Required by US-001/US-003 |
| **Holds/serials/location master** | **Missing** | No model/table in `db/models/inventory.py` or migration | Required by US-002/US-004 |

### 3.4 MOD-04 — Commercial (0 operations)

| Planned API | Status | Evidence | Pending / note |
|---|---|---|---|
| Quotation create/issue/PDF/register | **Missing** | No router include (`api/v1/__init__.py:25-33`), no model (`db/models/__init__.py`), no table (`0001_initial.py`) | US-005/006/007 |
| Customer PO capture/validation | **Missing** | Same; repo-wide search for `purchase_order`/`customer_po` = 0 hits | US-009 |
| PO approval and parts release | **Missing** | Same; no release model/table/route | US-010 |
| Commercial approval thresholds | **Missing** | Only ticket `ApprovalRule` exists; no commercial rules | US-008 |

### 3.5 MOD-05 — Verification, completion and reports (5 operations)

| API | Status | Evidence | Pending / note |
|---|---|---|---|
| GET `/v1/tickets/{ticket_id}/verification` | Implemented | `api/v1/tickets.py:417`; `services/verification.py:32-56` | Status only |
| POST `/v1/tickets/{ticket_id}/verification` | Partial | `api/v1/tickets.py:428`; `services/verification.py:63-160` | Returns `code` and `delivery: "show_to_owner"` to the caller (`tickets.py:446-452`); notification goes to the engineer (`verification.py:147-157`) — violates ADR-013 |
| POST `/v1/tickets/{ticket_id}/verify-code` | Implemented | `api/v1/tickets.py:455`; `services/verification.py:163-311` | HMAC, expiry, lock, reissue, rate limits; tests pass |
| POST `/v1/tickets/{ticket_id}/complete` | Partial | `api/v1/tickets.py:477`; `services/tickets.py:572-622` | Gate checks notes, evidence, verification, material approvals, manager approval; **no service report/signature check** (BR-18) |
| POST `/v1/tickets/{ticket_id}/feedback` | Implemented | `api/v1/tickets.py:518`; `services/tickets.py:700-759`; `tests/test_completion.py:117-161` | — |
| **Service report generate/read/PDF/amend** | **Partial** | `service_reports` model + migration 0003; number and immutable snapshot generated at completion; no PDF/download/amend endpoint | US-012; BR-18/BR-26 |

### 3.6 MOD-06 — Integration foundation (no public APIs)

| Capability | Status | Evidence | Pending / note |
|---|---|---|---|
| Audit write | Implemented | `services/audit.py:1-30`; called from ticket/centre/inventory/verification services | — |
| Audit read/admin API | **Missing** | No audit router in `api/v1/__init__.py`; no read endpoint | Needed for operations/compliance |
| Idempotency keys | Implemented | `api/idempotency.py`; `idempotency_keys` table (`0001_initial.py:47`) | — |
| Notification enqueue | Implemented | `services/notifications.py:28-37`; `notifications_outbox` table (`0001_initial.py:90`) | — |
| Notification dispatch/templates/result | **Missing** | `services/notifications.py` has only enqueue + age; no worker/provider | NTF delivery not operational |
| CloudEvents/outbox publisher | **Missing** | 22 event schemas under `contracts/events/`; no producer, no `outbox_events` table, no broker client | MOD-06 target not met |
| External refs/reconciliation | **Missing** | No `external_refs` model/table | Needed for MOD-07 |

### 3.7 Platform, identity and document services

| API | Status | Evidence | Pending / note |
|---|---|---|---|
| POST `/v1/auth/login` | Partial | `api/v1/auth.py:15`; `services/auth.py:59-86` | HS256 JWT + password; no OIDC/IdP |
| GET `/v1/auth/me` | Partial | `api/v1/auth.py:48` | Same |
| POST `/v1/users/resolve` | Implemented | `api/v1/identity.py:23`; `services/identity.py` | Service-only |
| POST `/v1/users/register` | Implemented | `api/v1/identity.py:28` | Service-only |
| GET `/v1/users/{user_id}` | Implemented | `api/v1/identity.py:65` | Service-only |
| Role/team/session management | **Missing** | No routes; `Role`/`Team` models exist (`db/models/identity.py:43-96`) but are seeded/administered outside the API | IAM target incomplete |
| POST `/v1/submissions` | Implemented | `api/v1/submissions.py:62`; `services/submissions.py` | — |
| GET/PATCH `/v1/submissions/{id}` | Implemented | `api/v1/submissions.py:110,121` | — |
| GET/POST `/v1/submissions/{id}/attachments` | Implemented | `api/v1/submissions.py:163,175` | — |
| POST `/v1/submissions/{id}/extract` | Implemented | `api/v1/submissions.py:228`; `services/extraction.py` | OCR default `passthrough`; production provider pending (`config.py:103`) |
| GET `/v1/attachments/{id}` | Implemented | `api/v1/submissions.py:275` | — |
| GET `/v1/attachments/{id}/content` | Implemented | `api/v1/submissions.py:288`; `storage.read` | Backend proxy; no signed-URL download endpoint |
| GET `/health`, `/ready`, `/metrics` | Implemented | `main.py:334,346,365` | — |
| GET `/v1/config` | Implemented | `main.py:378` | Bearer-only legacy path |
| POST `/v1/extract`, GET/POST/DELETE `/v1/visits` | Implemented (legacy pilot) | `main.py:392-449` | Legacy V0 surface; not the target /v1 domain API |

## 4. Client surfaces

| Surface | Status | Evidence | Pending |
|---|---|---|---|
| Dashboard: login, centres, queue, tickets, inventory, submissions, attachments | Implemented | `dashboard/app/**`; `dashboard/infrastructure/api.ts`; Playwright login test | No quotation/PO/report/register pages (dashboard route tree has none) |
| Dashboard BFF identity | Partial | `dashboard/infrastructure/api.ts:1-66` | Defaults to shared `X-Service-Key`; workload identity is a flag, not the default |
| Android: capture, review, tickets, materials, completion, verification | Implemented for R1 flows | `data/FieldApi.kt:15-176`; `ui/**` | No commercial/report screens; code is shown on the engineer device (`CompletionViewModel.kt:69-71`, `CompletionScreen.kt:210`) |
| Android offline queue/replay | Partial | `sync/SyncWorker.kt`, `db/VisitDao.kt` | R1.2 conflict/replay cases not implemented; device matrix not run |
| Realtime (WebSocket/SSE) | **Missing** | No route/client code | Target RT service |
| Gateway / service mesh | **Missing runtime** | No gateway deployable; `deploy/helm/istio-edge` is a spike chart | Target GW |

## 5. R1.2 story status against the code

| Story | Status | Codebase evidence |
|---|---|---|
| US-001 Part master commercial fields | **Missing** | `db/models/inventory.py:35-43` has no price/GST/HSN; `api_schemas/inventory.py:12-28` |
| US-002 Stock locations and availability | **Partial** | Free-text location and balance projection (`services/inventory.py:389-448`); no location master, no holds |
| US-003 Barcode lookup | **Missing** | No barcode field (material model) or lookup route |
| US-004 Ledger controls, serials, holds, negative override | **Partial** | Direction matrix works (`services/inventory.py:36-42`); serials/holds/negative block missing; `tests/test_inventory.py:66-81` asserts negative on-hand |
| US-005 Quotation creation + GST | **Missing** | No quotation/GST model, table or route |
| US-006 Quotation PDF + delivery log | **Missing** | No PDF/delivery-log code for quotations |
| US-007 Quotation status + register | **Missing** | No quotation register |
| US-008 Configurable approval workflow | **Partial** | Ticket `ApprovalRule` evaluation (`services/tickets.py:73-93`) but no CRUD/API; no commercial thresholds |
| US-009 Customer PO capture | **Missing** | No PO model/table/route |
| US-010 PO approval + parts release | **Missing** | No release model/table/route |
| US-011 Completion gate with outstanding items | **Partial** | Gate implemented (`services/tickets.py:572-622`); missing report/signature condition |
| US-012 Service report PDF + numbering | **Partial** | `service_reports` model/migration, `SR-YYYY-XXXXXXXX` number and immutable snapshot now generated on completion; PDF rendering/download still missing |
| US-013 Close Job, outcomes, verification delivery | **Partial** | Close/verification exists; delivery is engineer-mediated (`tickets.py:446-452`, `verification.py:147-157`) |
| US-014 Contract, event and security updates | **Implemented (contracts)** | 12 contracts + 22 event schemas; registry/OpenAPI checks PASS | 
| US-015 Dashboard and Android surfaces | **Partial** | Current R1 pages/screens exist; R1.2 commercial/report surfaces absent |
| US-016 Import dry-run | **Missing** | No import/dry-run command or batch model; CLI seed is demo data only |
| US-017 Reconciliation and cutover | **Missing** | No divergence/dual-write/rollback code |
| US-018 Quality, security and release gates | **Partial** | 180 tests, contract checks, PII/secret scan PASS; report goldens, offline replay, load/chaos not run |

## 6. Pending findings (actual code, not plan gaps)

| # | Finding | Severity | Evidence | Required action |
|---|---|---|---|---|
| 1 | Commercial module absent; chargeable parts are not gated by quotation/PO (BR-14) | **Blocker for R1.2** | No quotation/PO/release table/model/route (`0001_initial.py`; `db/models/__init__.py`; `api/v1/__init__.py`) | Build MOD-04 before quoting/release UAT |
| 2 | Negative stock is allowed on transaction approval (BR-15) | **High** | `services/inventory.py:320-345` approves without a balance check; `tests/test_inventory.py:66-81` asserts `on_hand == -2` | Add availability check + authorised override + audit; update test |
| 3 | Completion gate does not require a service report or customer signature (BR-18) | **High** | `services/tickets.py:572-622` checks notes, evidence, verification, materials, manager only; no `service_reports` table | Build US-011/012 report requirement |
| 4 | Verification code is delivered to the engineer, not the customer (ADR-013/D-04) | **High** | `tickets.py:446-452` returns `code`; `verification.py:147-157` notifies the actor; Android shows “show this code” (`CompletionScreen.kt:210`) | Customer-channel delivery (SMS/WhatsApp), remove code from API/UI |
| 5 | Part master lacks price, GST, HSN and barcode (DG-01/DG-02) | **Blocker for quotation GST** | `db/models/inventory.py:35-43`; `api_schemas/inventory.py:12-28` | Add fields + migration + validation |
| 6 | No event publisher/outbox; only notification rows | **High for microservices** | 22 event schemas exist; no `outbox_events` table or producer (`services/notifications.py` only enqueues) | Add outbox table + dispatcher + CloudEvents envelope |
| 7 | Audit is write-only; no audit/notification admin API | Medium | `services/audit.py`; no router in `api/v1/__init__.py` | Add read/admin endpoints and retention |
| 8 | No assignment or PMS/AMC schedule implementation | Medium | No assignee field in `db/models/service.py`; no `maintenance_schedules` table | Add assignment + schedule APIs |
| 9 | Auth is shared service key + HS256 JWT; no OIDC/mTLS/workload identity runtime | Medium (production) | `api/deps.py:38-78`; `services/auth.py:75-99`; dashboard defaults to `X-Service-Key` (`api.ts:1-66`) | Gateway/OIDC migration (ADR-004/015) |
| 10 | OCR/geocoder defaults are placeholders | Medium (pilot quality) | `config.py:103-108` (`passthrough`, `null`) | Configure Paddle/Nominatim; add provider contract tests |
| 11 | S3 adapter exists but storage defaults to local and is not proven against S3 | Low/pending infra | `config.py:111`; `integrations/storage/s3.py`; IA-14 staging round trip open | Apply Pod Identity + staging round trip |
| 12 | No gateway, realtime, report or finance deployables | Architectural (target) | `api/v1/__init__.py`; no WS/SSE route; no RPT/ERP code | Follow `09-microservices-architecture.md` extraction phases |

## 7. Verification evidence

| Check | Result |
|---|---|
| OpenAPI operations enumerated | **56** (46 paths) |
| Backend tests | **180 passed** |
| Contract registry | **PASS** — 12 services, 56 operations |
| OpenAPI contract | **PASS** — 0 breaking, 0 additive |
| Domain modules with real models/tables | 6 of 7 (MOD-04 absent; MOD-07 conditional/absent) |
| R1.2 stories with production code | US-012 report record and US-014 contracts; the remaining 16 are Partial/Missing |

## 8. Disposition

The **R1.1 field-service spine is real code**, not documentation: master data, ticket lifecycle, material proposal/approval, evidence upload, verification, completion and feedback all have routes, services, models, migrations and passing tests. The **R1.2 commercial/report scope is largely not implemented**: MOD-04 is absent, MOD-05 lacks service reports, and MOD-03 lacks the commercial/stock-control fields and rules. The **microservices target is not implemented at runtime**: one FastAPI monolith, one database, no gateway/realtime/event publisher/finance connector.

This review does not change the 11-stage plan's **PASS** disposition; it changes the **delivery status**: the R1.2 build had not started as of 2026-12-05, and the completion/verification/inventory gaps above were implementation blockers independent of the M1 decision. *(Historical — superseded by §9, which records that most of this scope has since landed.)*

## 9. Addendum — 2026-12-12 (supersedes §2–§7 status)

Verified on the current tree: backend suite, `scripts/tests`, OpenAPI strict PASS (0 breaking, 0 additive), dashboard production build/vitest and Android `testDebugUnitTest`/`assembleDebug` are all green. The authoritative test/API counts are generated in §9.1 — do not copy them into prose.

### 9.1 Live counts (generated)

<!-- doc-counts:begin -->
| Metric | Live value | Source |
|---|---|---|
| Backend tests | **574** | `pytest backend/tests` |
| Script tests | **170** | `pytest scripts/tests` |
| OpenAPI paths | **138** | `docs/openapi.json` |
| OpenAPI operations | **167** | `docs/openapi.json` |
| OpenAPI schemas | **212** | `docs/openapi.json` |

_Generated by `scripts/update_doc_counts.py`; do not hand-edit._
<!-- doc-counts:end -->

Regenerate with `python scripts/update_doc_counts.py --write`; CI runs `--check` and fails on drift (O-04).

| Module | 12-05 status | Current status | What changed |
|---|---|---|---|
| MOD-01 Master data | Partial | **Implemented (wider)** | Centre GSTIN/PAN, material commercial fields, approval-rule admin CRUD |
| MOD-02 Service workflow | Partial | **Implemented** | Job outcomes, completion gate hardening, approval inbox queue |
| MOD-03 Inventory | Partial | **Implemented** | Price/HSN/GST/part/barcode + signed adjustments + location-aware negative-stock guard + **stock-location master/availability (US-002)** + **canonical barcode lookup (US-003)** + **serials/holds/signed negative override (US-004)** + audited `PATCH /v1/materials/{id}` + location→user/warehouse links + **materialised `inventory_balances` (T15)**; Android scan/availability and dashboard location screens delivered; load **improved 4×** but the 300 ms p95 target is still unmet in this harness |
| MOD-04 Commercial | Missing | **Implemented (Slices A+B+C)** | Quotations/GST, PDF, send log, register, PO capture/approval, configurable approvals, releases, outbox events (publication gated), approval inbox |
| MOD-05 Verification & reports | Partial | **Implemented** | Customer-code delivery (D-04 Phases 0–1), service-report record/PDF/versioning/amendment/signed copy, US-013 outcomes |
| MOD-06 Integration foundation | Partial | **Implemented (core)** | Dispatcher with providers/backoff/purge, commercial outbox, finance export/outbox report; event publication still decision-gated |
| MOD-07 Finance connector | Missing | **Phase 0 implemented** | Finance handoff export (JSON/CSV), `external_refs`, outbox report, dashboard page; Phases 1–2 gated on OQ-08/D-06 |

| Area | 12-05 | Current |
|---|---|---|
| OpenAPI operations | 56 | **live value in §9.1** |
| Backend tests | 180 | **live value in §9.1** |
| Defect register | 38 open | **38 fixed + 10 cleanup residuals fixed** (`23` §6–§8) |
| R1.2 stories with production code | US-012 record, US-014 contracts | **US-001, 002–004, 005–010, 012–015** (US-002/003/004 backend + client UI); US-006 partial (email provider); US-011 gates done (`REPLACEMENT_PHOTO` + outcome consistency; `SERVICE_REPORT` deliberately not a gate); US-016 partial; US-017 blocked (OQ-08/D-05) |

Remaining gaps are therefore **not** the ones in §2–§8: they are the availability scale-out the F-03 load test proved necessary (materialise balances + pool/worker tuning), the gated integrations (PD-11 SMS/email, D-03 templates, OQ-08, IdP tenant), unverified device/UAT campaigns, and external proofs (Gate 0, IA-12/13/14 cloud evidence, 1-hour soak on production drivers).

### 9.2 Status reconciliation (2026-12-13)

The 2026-12-12–13 slice closed the code-only inventory/completion block; the rows above and in `plan-state.md` were reconciled to it. Delivered here: material PATCH (F-09), completion gates (F-05), per-version PDF retention (R-01), notification coverage (R-06), serials/holds/override (F-01), legacy-location FK phase with verifier (R-04, drop still deferred), location links + kit scoping (R-05), Android adjustment direction (F-10), Android/dashboard barcode+availability (F-02), the F-03 load test and the T15 balance materialisation (4× throughput, 128 rps / p95 1.17 s at 50 concurrency), R-08 barcode remediation tooling and R-03 verified centre contact (config-gated OTP with audited override). Not verified: UAT-21/22 device demo, scanner runtime beyond unit tests, the **300 ms/1 s p95 targets** (needs a production-like runner), 1-hour soak, production psycopg/multi-worker, real SMS/DLT and the destructive column drop (T7/Q3).
