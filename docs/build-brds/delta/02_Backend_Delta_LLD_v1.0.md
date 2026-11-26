---
title: "Backend Microservices Delta LLD"
subtitle: "Anita Field Service Platform — line-item delta design for backend APIs and services"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Delta low-level design for the Anita Medical backend and microservices"
keywords: "backend, delta LLD, APIs, schema, events, idempotency, migration"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-02-LLD |
| Document version | 1.0 |
| Status | For build review |
| Date | 26 November 2026 |
| Source BRD | `02_Backend_Microservices_BRD_v1.0.md` |
| Code baseline | `backend/app/`, 22 tables, 47 `/v1` operations, 114 tests |
| Related | `02_Backend_Delta_HLD_v1.0.md`, `00_Delta_Index_v1.0.md` |

---

# 1. Scope and status summary

This LLD reviews all 75 backend build line items (IAM, DOC, SUB, MST, TKT, INV, COM, CMP, NTF, RPT, AUD, GW) against the current monolith. It designs only the delta.

**Status summary:** 16 Implemented, 25 Partial, 7 Wrong, 25 Missing, 2 Decision. IAM-02 and GW-04 were reclassified from Implemented to Partial because the current static service key is a pilot mechanism, not the production workload-identity target.

The current monolith is the extraction baseline. The target service name is shown in each section; an Implemented item means the behaviour exists in the monolith, not that it is already a separate deployable service.

---

# 2. Wrong fixes — design first

## 2.1 Identifier model (TKT-02, MST-02, MST-04, CMP-02)

**Current:** `tickets.code = TKT-{year}-{8 hex}`; no Customer/Centre CRM ID, Equipment CRM ID or Service Report No.
**Delta:**
- `centres.crm_id` unique nullable (import existing; backfill before enforcing).
- `equipment.crm_id` unique nullable; `equipment.contract_status`, `contract_ref`, `software_version`.
- `tickets.ticket_id` unique, generated per D-02; keep UUID as the internal key. Migration map old `code` → `ticket_id` for open tickets; never reuse.
- `service_reports.report_number` unique, issued at completion; reissue keeps number and adds version.
- API responses expose `ticket_id`, `centre_crm_id`, `equipment_crm_id`, `service_report_no`; remove `code` from user-facing payloads or mark it internal-only.
- Search accepts all four identifiers and returns which matched.
- UI/labels: Ticket ID primary; CRM IDs alongside; no label reuse.

## 2.2 Ticket types (TKT-01)

**Current:** seeds AMC, preventive, ad-hoc, breakdown, business development, other (`app/db/models/service.py:47-56`).
**Delta:**
- Seed the confirmed catalogue (D-01): Breakdown, PMS, AMC, New Installation, Sales, Survey, Ad-hoc, Business development, Other.
- Extend `service_types` with `requires_centre`, `requires_equipment`, `requires_customer_code`, `job_status_policy`, `quotation_policy`, `po_policy`, `checklist_json`, `active`.
- Migration: map existing types to the new catalogue; retain historical tickets by storing the type code snapshot on the ticket.
- Admin API for type CRUD (FR-036).

## 2.3 Completion gate (CMP-03)

**Current:** `_completion_missing` checks completion notes, one completion evidence photo, owner verification, no proposed materials, manager approval (`app/services/tickets.py:581-622`).
**Delta:** require:
1. job status `Complete`;
2. completion notes;
3. generated/uploaded service report with `report_number`;
4. replacement photos (separate evidence kind);
5. all material movements decided;
6. manager approval where required;
7. verified customer code;
8. quotation/PO release where chargeable.
Return a stable `missing_fields` list and allowed actions. Do not allow a background job to complete a ticket.

## 2.4 Customer code delivery (CMP-01, NTF-04)

**Current:** `POST /v1/tickets/{id}/verification` returns the code with `delivery="show_to_owner"`; the app displays it.
**Delta:**
- Remove `code` from the engineer/API issue response.
- Issue writes a hashed code + a notification request to NTF; NTF delivers to the customer contact via SMS/WhatsApp/email (D-04).
- Verification endpoint accepts only the code; responses expose status/attempts/expiry, never the code.
- Reissue invalidates the previous code, resets attempts and audits.
- Tests: no code in logs/outbox payload/engineer API; customer channel receives it.

## 2.5 Inventory adjustment (INV-06)

**Current:** `NEGATIVE_TYPES = {used, damaged, replaced}`; adjustment is always positive (`app/services/inventory.py:36-42,389-390`); no negative-stock guard.
**Delta:**
- Add `direction` (`increase`/`decrease`) for adjustment; sign = − for used/damaged/replaced/decrease, + for returned/increase.
- Mandatory reason for adjustment; approval required.
- Compute balances including proposed; reject/block a movement that would make on-hand negative unless an authorised override with reason is recorded.
- Add a reconciliation view/report and opening-balance import.

## 2.6 Approval rules (TKT-04)

**Current:** `requires_approval` checks service type flag or a service-type JSON rule; `approver_role` is stored but unused (`app/services/tickets.py:73-93`).
**Delta:**
- Rule schema: ticket type, centre/contract, material category/value/quantity, quotation value/discount, requester role.
- Evaluate at ticket create and at material/quotation release; persist the matched rule and approver.
- Enforce approver role in the service layer for service-key calls (not only route dependency).
- Sequential/multi-level approval where configured; delegation; audit.

## 2.7 Idempotency and rate limits (AUD-03, GW-02)

**Current:** key scope `(scope, key)` only (`app/api/idempotency.py:47`); no rate limits on business endpoints.
**Delta:**
- Key identity includes actor/service identity; cross-actor reuse returns conflict.
- TTL cleanup job; metrics for replay/conflict.
- Gateway rate limits per actor, service and IP; login/code stricter; return 429 with retry-after.
- Protect `/docs`, `/redoc`, `/openapi.json` in production.

## 2.8 Notification dispatch (NTF-01–NTF-04)

**Current:** `notifications.enqueue` only; status never advances.
**Delta:** dispatcher worker reads pending/outbox, renders template, calls channel, records attempts/next attempt/provider response; exponential backoff; DLQ; replay; no code in payload.

---

# 3. IAM — Identity & Access

| ID | Current evidence | Status | Delta design and verification |
|---|---|---|---|
| IAM-01 | `auth.login`, JWT claims, inactive check | Implemented | No delta; add regression for expiry/roles |
| IAM-02 | Service key + `resolve_actor`; BFF actor phone (pilot) | Partial | Target mTLS/SPIFFE workload identity, short-lived service token and opaque actor ID; static service key is dev/pilot fallback only; role recheck in service layer |
| IAM-03 | Roles, user_roles, teams/team_members; no team API | Partial | Add role/permission map and team CRUD; enforce manager/team scope; tests for multi-role union |
| IAM-04 | CLI create-user; no HTTP admin/reset/revoke | Partial | Add `/v1/users`, `/v1/roles`, `/v1/teams`, `/v1/sessions`; password reset; revoke on deactivate; audit |
| IAM-05 | Role changes not fully audited; audit table exists | Partial | Write audit before/after for user/role/team changes; add query |
| IAM-06 | JWT expiry exists; no refresh/revocation; client plaintext | Partial | Add refresh/rotation/revocation; align Android encrypted storage; 401 policy |

# 4. DOC — Document & Evidence

| ID | Current evidence | Status | Delta design and verification |
|---|---|---|---|
| DOC-01 | Submission attachment upload + metadata | Implemented | No delta; add ticket-level evidence kinds |
| DOC-02 | MIME allow-list, 10 MiB, SHA-256 dedupe | Implemented | No delta; add virus/scan policy if required |
| DOC-03 | Authenticated metadata/content routes | Implemented | No delta; add dashboard role check on proxy |
| DOC-04 | No retention/deletion | Missing | Add retention class, legal hold, deletion request/approval/job, audit; DPDP test |
| DOC-05 | Centre/nameplate/material/completion kinds partly linked | Partial | Add equipment-CRM-ID, replacement-photo, service-report, quote/PO kinds; link to ticket/equipment |

# 5. SUB — Submission & Extraction

| ID | Current evidence | Status | Delta design and verification |
|---|---|---|---|
| SUB-01 | `POST /v1/submissions` with message ID/location | Implemented | No delta; retain idempotency |
| SUB-02 | PATCH correction retains extraction | Implemented | No delta |
| SUB-03 | Centre/nameplate prompts + LLM; OCR passthrough default | Partial | Keep schema; require configured OCR provider for production; confidence/warnings; test unreadable image |
| SUB-04 | `/v1/address/resolve`; geocoder null default | Partial | Add centre prefill, PIN/locality mapping, provider config; mark unverified |
| SUB-05 | Weighted duplicate matching, threshold 0.55 | Implemented | No delta; test name/phone/PIN/coords |
| SUB-06 | No voice/transcription | Missing | Add transcription endpoint/provider, transcript object, consent/retention; Android integration |
| SUB-07 | Extraction errors 422/502; not all exceptions | Partial | Add provider timeout, unsupported MIME, no-OCR, low-confidence, partial extraction responses with next actions |

# 6. MST — Centre & Asset Master

| ID | Current evidence | Status | Delta design and verification |
|---|---|---|---|
| MST-01 | Address master, PIN check, verification status | Implemented | No delta |
| MST-02 | Centre master with name/phones/address/hours/version; no CRM ID | Partial | Add `crm_id`; enforce unique/immutable; import/backfill; API/UI display |
| MST-03 | Change requests, decisions, audit/outbox | Implemented | No delta; add pagination/search |
| MST-04 | No Equipment CRM ID | Missing | Add `equipment.crm_id`, import from sticker/legacy, expose in API/report; test uniqueness |
| MST-05 | Model master API; no dashboard edit | Partial | Add CRUD, publication flag, validation; contract with Dashboard |
| MST-06 | Equipment model/serial/asset/install/warranty; no contract/SW/CRM | Partial | Add contract status/ref, software version, Equipment CRM ID; nameplate evidence link |
| MST-07 | No equipment duplicate/merge | Missing | Add duplicate check/merge with history; no silent overwrite |
| MST-08 | No import | Missing | Add import batch/dry run/error/commit; centres, addresses, equipment, models, materials, opening stock, open tickets |

# 7. TKT — Ticket

| ID | Current evidence | Status | Delta design and verification |
|---|---|---|---|
| TKT-01 | Six seeded service types; fixed flags | **Wrong** | Replace catalogue; extend type config; migration; admin API |
| TKT-02 | `tickets.code` TKT; centre/equipment optional; no CRM/equipment IDs | **Wrong** | Add Ticket ID/CRM/Equipment ID model; generation; search; migration |
| TKT-03 | Lifecycle transitions and events | Partial | Keep; add job-status sub-state, start/end times, cancel reason, conflict response |
| TKT-04 | Service-type approval only; unused approver role | Partial | Extend rules to material/quote/role; enforce reviewer role; tests |
| TKT-05 | No assignment | Missing | Add assigned engineer, assign/reassign API, reason, notification, history, scope |
| TKT-06 | No job status/parts request | Missing | Add job_status/reason/follow-up/observation dates; API/UI; ageing |
| TKT-07 | List filters status/centre only; no cursor | Partial | Add q/CRM/Ticket/Report/date/engineer/type/job status, cursor, stable sort |
| TKT-08 | No observations | Missing | Add observation table/API (text, checklist, transcript/audio ref, author, time) |
| TKT-09 | Approval queue/decisions approve/reject/return | Implemented | No delta; add assignment/priority columns |
| TKT-10 | Ticket events; equipment history combines tickets/materials | Partial | Add report/verification/quote/PO events; equipment history by Ticket ID/Report No. |

# 8. INV — Inventory

| ID | Current evidence | Status | Delta design and verification |
|---|---|---|---|
| INV-01 | Material code/name/unit/location | Partial | Add part number, description, category, price, currency, GST, HSN/SAC, image, barcode, min level |
| INV-02 | No image/barcode | Missing | Add image attachment reference + barcode lookup endpoint |
| INV-03 | Material line with qty/type/reason/evidence | Implemented | Add part serial number, price snapshot; keep proposed status |
| INV-04 | Proposed/approved ledger + computed balances | Implemented | Keep; add materialized balance/reconciliation if scale requires |
| INV-05 | Balances by material/location; no availability view | Partial | Add availability by category/location, New for replacement / Used-Collected, min alerts |
| INV-06 | Adjustment positive-only; no negative guard | **Wrong** | Signed adjustment, direction/reason, negative-stock block/override, variance report |

# 9. COM — Commercial

| ID | Current evidence | Status | Delta design and verification |
|---|---|---|---|
| COM-01 | No quotation tables/APIs | Missing | `quotations`, `quotation_lines`; number/status/lines/GST; API/PDF hook |
| COM-02 | No GST/PDF | Missing | Server GST calculation (CGST/SGST/IGST by place of supply), amount in words, PDF template; tests |
| COM-03 | No delivery | Missing | Email provider; optional WhatsApp (D-08); delivery log/resend; templates |
| COM-04 | No PO | Missing | `purchase_orders`, `po_lines`; mandatory number/PAN/GSTIN/contacts/document; API |
| COM-05 | No release | Missing | Release links quotation/PO/material; stock issue event; exception path |
| COM-06 | No register | Missing | Register query/export with conversion/ageing |
| COM-07 | No billing | Decision | Design only after D-06; invoice/payment/credit notes if approved |

# 10. CMP — Completion & Verification

| ID | Current evidence | Status | Delta design and verification |
|---|---|---|---|
| CMP-01 | Six-digit HMAC code; issue returns code; app displays | **Wrong** | Remove code from engineer response; deliver via NTF; one active code, 15-min TTL, 5 attempts then lock, per-ticket/IP limits, verified recipient, manager reissue, delivery receipt, no code in logs/audit; fraud tests |
| CMP-02 | No service report/number | Missing | `service_reports` with report_number, template version, PDF, signatures/stamp, replacement photos; API |
| CMP-03 | Gate notes/evidence/code/material/manager | **Wrong** | Add job status, report, replacement photos, report number; missing_fields; tests |
| CMP-04 | Feedback once after completion; brochure outbox | Implemented | No delta; verify no duplicate/feedback after completion |
| CMP-05 | Equipment history via tickets/materials/events | Implemented | No delta; add report/quote/PO links |
| CMP-06 | Complete endpoint sets completed; no job outcome | Partial | Add close outcome (Complete/Incomplete/Under Observation/Parts Awaited) and reason; audit |

# 11. NTF — Notification

| ID | Current evidence | Status | Delta design and verification |
|---|---|---|---|
| NTF-01 | `notifications_outbox` rows only; no dispatcher | Partial | Add dispatcher/templates; retain outbox table; status transitions |
| NTF-02 | No push/SMS/email/WhatsApp channels | Missing | Add channel adapters, templates, consent; D-08 for WhatsApp |
| NTF-03 | No attempts/next/sent tracking | Missing | Add attempts, next_attempt_at, provider_response, sent_at, failure reason; retry/backoff/DLQ |
| NTF-04 | Code delivery in-app | Missing | Deliver code to customer via approved channel; no code in persisted payload/log/audit; provider delivery request may carry the code over the approved channel |
| NTF-05 | Audit partial | Partial | Audit request/delivery outcome (no sensitive content) |

# 12. RPT — Reporting & Catalogue

| ID | Current evidence | Status | Delta design and verification |
|---|---|---|---|
| RPT-01 | No report APIs | Missing | Report catalogue/queries/filters; freshness; role scope |
| RPT-02 | No exports | Missing | Export jobs, formats, download, audit |
| RPT-03 | Model `website_published`/description only | Missing | Allow-list projection; no operational/private fields; privacy test |
| RPT-04 | No sync | Missing | CMS/projection sync, last-sync, errors, retry |
| RPT-05 | No decision support | Decision | Define under OQ-29; R3 only |

# 13. AUD — Audit & Integration

| ID | Current evidence | Status | Delta design and verification |
|---|---|---|---|
| AUD-01 | `audit_log` write on governed actions | Implemented | No delta; verify coverage |
| AUD-02 | No audit query/export | Partial | Add `/v1/audit` filters/export, role gate, immutable read |
| AUD-03 | Idempotency `(scope, key)` only | **Wrong** | Add actor/service to key identity; conflict on cross-actor reuse; TTL; tests |
| AUD-04 | No integration event/DLQ/replay | Missing | Add integration events, DLQ, replay, alerting |
| AUD-05 | No import audit | Missing | Add import batch/row errors/commit audit |

# 14. GW — Gateway & BFF

| ID | Current evidence | Status | Delta design and verification |
|---|---|---|---|
| GW-01 | One OpenAPI; versioned `/v1`; no per-service contracts | Partial | Per-service OpenAPI, contract tests, deprecation/sunset |
| GW-02 | Auth exists; no business rate limits; docs public | **Wrong** | Gateway rate limits per actor/service/IP; protect docs; 429/retry-after |
| GW-03 | Request IDs/problem+JSON | Implemented | No delta; standardise missing fields/allowed actions |
| GW-04 | Dashboard BFF service key + actor (pilot) | Partial | Replace with workload identity/token exchange and opaque actor ID; service key is dev/pilot fallback; action/record scope + role recheck |
| GW-05 | Health/ready; limited metrics/traces | Partial | Add metrics/traces/alerting/outbox-DLQ dashboards |

---

# 15. Schema delta

| Table/entity | Change | Migration |
|---|---|---|
| `centres` | `crm_id` unique, not null after backfill | Import/backfill; create unique index concurrently |
| `equipment` | `crm_id`, `contract_status`, `contract_ref`, `software_version` | Import/backfill; nullable first |
| `tickets` | `ticket_id`, `assigned_engineer_id`, `job_status`, `incompletion_reason`, `follow_up_date`, `observation_until`, `started_at`, `ended_at` | Add columns; map old `code`; backfill ticket_id; keep old code as legacy reference |
| `ticket_observations` | New: ticket, text, checklist JSON, transcript, audio attachment, author, time | New table |
| `service_types` | New flags/checklist/policy columns | Seed/update; map old codes |
| `materials` | `part_number`, `description`, `category`, `sale_price_minor`, `currency`, `gst_rate`, `hsn_sac`, `image_attachment_id`, `barcode`, `min_level` | Import/backfill; unique part/barcode |
| `inventory_transactions` | `part_serial_no`, `direction`, `quotation_line_id`, `purchase_order_line_id` | New columns; backfill direction from type |
| `quotations`, `quotation_lines`, `purchase_orders`, `po_lines`, `delivery_events` | New | New tables; unique numbers |
| `service_reports` | New: report_number, ticket, template_version, file, signatures, replacement photos, version | New table; unique report number |
| `verification_codes` | `delivery_channel`, `sent_to`, `issued_by` | New columns; no code plaintext |
| `notifications_outbox` | `channel`, `template_version`, `attempts`, `next_attempt_at`, `provider_response`, `sent_at`, `failure_reason` | Add columns; existing rows stay pending |
| `report_jobs`, `export_jobs`, `catalogue_sync_events` | New | New tables |
| `idempotency_keys` | Add actor/service identity to uniqueness/hash | Backfill unknown actor as `legacy`; new keys actor-scoped |
| `import_batches`, `import_rows` | New | New tables |

---

# 16. API delta

| Service | New/changed endpoints |
|---|---|
| IAM | `/v1/users`, `/v1/roles`, `/v1/teams`, `/v1/sessions`, password reset/revoke |
| DOC | `POST /v1/tickets/{id}/attachments`, retention/delete endpoints |
| SUB | `/v1/transcriptions`, provider health |
| MST | Centre correction/merge, equipment CRM/contract fields, `/v1/imports` |
| TKT | Assignment, job status, observations, search/filter, ticket types admin |
| INV | Material CRUD/image/barcode lookup, availability, variance |
| COM | `/v1/quotations`, `/send`, `/pdf`, `/v1/purchase-orders`, `/release`, `/commercial/register` |
| CMP | `/v1/service-reports/{id}`, close outcome, customer code delivery status |
| NTF | Internal notification dispatch/retry; provider webhooks |
| RPT | `/v1/reports`, `/v1/exports`, `/v1/catalogue/*` |
| AUD | `/v1/audit`, `/v1/audit/export`; integration event/DLQ admin |
| GW | Rate-limit policy; protected docs; per-service OpenAPI |

---

# 17. Event/saga delta

- Add event schema/versioning, producer/consumer contracts, event ID and correlation ID.
- Outbox dispatcher with retry/DLQ; idempotent consumers keyed by event ID.
- Sagas: centre approval, ticket/material/quote/PO, completion/report, catalogue sync.
- Reconciliation jobs compare service projections (ticket status, stock, quote release) and alert on divergence.
- No event carries a customer verification code or unnecessary PII.

---

# 18. Test delta

| Test | Covers |
|---|---|
| Identifier migration and uniqueness | TKT-02, MST-02/04, CMP-02 |
| Ticket-type migration | TKT-01 |
| Completion gate negative/positive | CMP-03 |
| Code not returned to engineer/logs | CMP-01, NTF-04 |
| Signed adjustment/negative stock | INV-06 |
| Approval rules material/quote | TKT-04 |
| Idempotency actor scope/replay | AUD-03 |
| Rate limits/docs protection | GW-02 |
| Outbox dispatch/retry/DLQ | NTF-01–04 |
| Quotation GST/PDF/PO/release | COM-01–06 |
| Service report fields/number | CMP-02 |
| Catalogue privacy | RPT-03 |
| Audit query | AUD-02 |
| Import dry run/commit | MST-08, AUD-05 |
| Contract tests | All services |

---

# 19. No-delta register

IAM-01, DOC-01–03, SUB-01, SUB-02, SUB-05, MST-01, MST-03, TKT-09, INV-03, INV-04, CMP-04, CMP-05, AUD-01, GW-03 are implemented. Retain them; add regression/contract tests and only the hooks required by the delta. Any regression in these paths blocks the service extraction.

**Not in the no-delta register:** IAM-02 and GW-04 are **Partial**. The static service key and actor-phone pattern are pilot mechanisms only; production requires workload identity/token exchange under ADR-004. Do not treat them as implemented when planning the extraction.

# 20. Risks

- Identifier migration is irreversible if old `TKT-` codes are reused; keep a mapping and never recycle.
- Per-service databases require reconciliation; do not cut over without dual-read parity.
- GST/PDF and service-report templates need finance/legal sign-off before build.
- The outbox dispatcher can duplicate notifications if consumers are not idempotent; every channel send needs a dedupe key.
- Rate limits and docs protection can break internal tooling; coordinate with dashboard/Android.

# Appendix — Production contracts

The normative production contracts are in the [Production Readiness Control Book](06_Production_Readiness_Control_Book_v1.0.md) §6–§9:

- CloudEvents envelope and 22-event producer/consumer matrix; schema registry and compatibility gates.
- System-of-record matrix per migration phase; CDC/write-freeze, parity ≤0.1% for 7 days, rollback rule.
- Saga instances, deadlines, inventory holds, outbox/inbox/DLQ DDL, retry and idempotency rules.
- Resilience parameters, per-service SLOs/error budgets, capacity, DR tiering, progressive delivery and contract-test matrix.
- Service ownership RACI, runbooks, cost controls, audit immutability and chaos pass criteria.

This LLD’s §2 wrong-fix design and §15–§17 schema/API/event deltas are implemented under those contracts.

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

Each service section in §3–§14 maps to domain, application and adapter modules; schema/API/event changes in §15–§17 stay inside the owning service.
