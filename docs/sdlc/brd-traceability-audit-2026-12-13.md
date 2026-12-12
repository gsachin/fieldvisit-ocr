# BRD traceability — code-grounded audit (2026-12-13)

> **Lens:** TPO + QA · **Artifacts audited:** [`docs/brd-traceability.md`](../brd-traceability.md) (v1.0, 216 lines) and [`docs/brd-use-case-flow.html`](../brd-use-case-flow.html) (52 use cases). **Method:** every cited test, endpoint, table and claim was checked against the current tree (HEAD `9eba5e2`); key service functions were read. **Code changed by this audit:** none.
> **Baseline:** backend **343 passed** (2026-12-13), collected from `backend/tests`; OpenAPI **85 paths / 105 operations / 145 schemas**; 40 owned tables.

## 0. How to read this

| Verdict | Meaning |
|---|---|
| **IMPLEMENTED** | The claimed route/service/table exists and the cited test exists in the collected suite and passes. |
| **PARTIAL** | A real code path exists, but one material part of the BRD claim is missing or narrower. |
| **NOT IMPLEMENTED** | No route/service/table/test exists for the claim. |
| **DOC MISMATCH** | The code exists but a stated number/mechanism/state is wrong. |

All code paths below are relative to `backend/app/` unless they start with `backend/`, `docs/`, `dashboard/` or `android/`.

Two context facts first:

- **These artifacts are historical.** `docs/brd-traceability.md` was last committed 2026-11-26 (`132c18b`); `docs/brd-use-case-flow.html` on 2026-11-01 (`d12933c`). The HTML says “Build state reflects the local implementation on 1 November 2026” (`brd-use-case-flow.html:1133`). They predate the December work (T1–T20, P-02) and do not describe R-03 contact verification, F-01 serials/holds, F-03 balances/availability, MOD-04 commercial, F-08 release gates or R-08 barcode remediation.
- **The traceability file already warns about S6.** `brd-traceability.md:3-8` says it is superseded by BRD v2.2 and that its S6 rows map to tests that are not present. That warning is accurate (see FR-030…FR-036 below).

Verdict counts: **FR 26 implemented / 6 partial / 4 not implemented**; **NFR 6 implemented / 2 partial-or-breached / 1 not implemented**; **UAT 10 verified / 1 partial / 1 not implemented**; **use-case state labels 51/52 accurate** (UC-03 is the only mislabelled state; UC-09’s main step overclaims a centre-code signal and UC-35’s text has a wrong attempt count).

## 1. Functional requirements

All cited tests below exist in the collected 343-test suite and passed on 2026-12-13 unless marked otherwise. Test files live under `backend/tests/`.

| FR | Claim (abbreviated) | Code evidence | Verdict |
|---|---|---|---|
| FR-001 | Receive image/text, sender, message id, timestamp, workflow | `POST /v1/submissions`; `services/submissions.py:73-157` (`message_id`, `sender_phone`, `captured_at`, `kind`); `test_submissions.py::test_create_submission_stores_location` | **IMPLEMENTED** |
| FR-002 | Map phone to authorised user / controlled registration | `POST /v1/users/resolve|register` (`api/v1/identity.py:23-63`); `services/identity.py:111-187`; `POST /v1/auth/login` (`api/v1/auth.py:15`); `test_identity.py` | **IMPLEMENTED** (role assignment caveat under UC-03) |
| FR-003 | Store original image/secure reference with metadata | `services/submissions.py:226-...` (`add_attachment`: size, MIME, SHA-256, storage); `POST /v1/submissions/{id}/attachments`; `test_submissions.py::test_attachment_upload_and_content` | **IMPLEMENTED** |
| FR-004 | GPS + timestamp from metadata/share | `services/submissions.py:117-122`; `Submission` fields `db/models/intake.py:56-60`; same FR-001 test | **IMPLEMENTED** |
| FR-005 | Suggest district/locality/post office/PIN; mark unverified | `services/addresses.py:22-31`; `integrations/geocoding/base.py:8-20` (`verification_status="suggested"`); `POST /v1/address/resolve`; `test_addresses.py` | **IMPLEMENTED** |
| FR-006 | Extract owner, phone, name, services, hours, visit date, address | `services/extraction.py:303` (`extract`); `extraction/centre_schema.py:20-51`; `test_centre_extraction.py` | **IMPLEMENTED** |
| FR-007 | Present extracted fields; allow correction | `services/submissions.py:160` (`patch`); `PATCH /v1/submissions/{id}`; `test_submissions.py::test_patch_correction` | **IMPLEMENTED** |
| FR-008 | Keep extracted submissions separate from approved master | `services/centres.py:296-355` creates a `CentreChangeRequest`; `test_centres.py::test_proposal_does_not_create_centre` | **IMPLEMENTED** |
| FR-009 | Duplicate candidates by name, phone, address, PIN, coordinates, **centre code** | `services/matching.py:98-169` scores name/phone/PIN/address/distance only; `MatchRequest` (`api_schemas/centres.py:12`) has **no `centre_code`** | **PARTIAL** — centre-code signal missing |
| FR-010 | Show existing details; retain prior values/decisions | `services/centres.py:473-504` stores `previous_values` + `centre_version`; `decide` `:651`; `test_centres.py::test_update_requires_approval_and_increments_version` | **IMPLEMENTED** |
| FR-011 | Address master linked to **centre/equipment/visit** | `Address` (`db/models/master.py:45`); only `Centre.address_id` (`:90`); no `address_id` in `db/models/service.py` (grep, no matches) | **PARTIAL** — only centres link an address |
| FR-012 | Unique centre with all listed fields + audit | `Centre` (`db/models/master.py:76-124`); `GET /v1/centres`; `test_centres.py::test_approval_creates_master_audit_and_outbox` | **IMPLEMENTED** |
| FR-013 | Nameplate/serial photo against **ticket and equipment** | `Attachment` links only `submission_id`/`ticket_id` (`db/models/intake.py:68-80`); `SERIAL_PHOTO` (`enums.py:42`); `test_nameplate_extraction.py` | **PARTIAL** — no equipment FK on the attachment |
| FR-014 | Extract serial, make, model; ask to confirm | `services/extraction.py:240` (`extract_nameplate`); `nameplate_schema.py`; `test_nameplate_extraction.py::test_nameplate_extraction_returns_equipment_fields` | **IMPLEMENTED** |
| FR-015 | Searchable models + manual entry; **flag unknown models** | `services/masters.py:55-78` search; `:152-231` accepts `model_text`; no review/flag field (grep for `needs_review|review_flag|unknown_model` → none) | **PARTIAL** — no unknown-model review flag |
| FR-016 | Model master fields | `services/masters.py:81-123`; `db/models/master.py` (`product_code`, `name`, `brand`, `family`, `active`, `website_published`); `test_masters.py::test_model_is_created_and_searchable` | **IMPLEMENTED** |
| FR-017 | AMC/preventive/ad-hoc/breakdown/configurable | `GET /v1/service-types`; `services/masters.py:26`; `backend/app/db/session.py:58-61` seeds; `test_masters.py::test_service_types_are_listed` | **IMPLEMENTED** |
| FR-018 | Unique ticket linked to centre/equipment/visitor/service/location/timestamps | `services/tickets.py:336-454`; `db/models/service.py`; `test_tickets.py::test_approval_service_type_creates_a_pending_ticket` | **IMPLEMENTED** (photos are added later as ticket attachments) |
| FR-019 | Configurable approval rules (service/material/quantity/value) | `services/tickets.py:102` (`requires_approval`); `ApprovalRule` (`db/models/control.py:34-51`, condition + threshold); `test_tickets.py` approval tests | **IMPLEMENTED** |
| FR-020 | Approval queue with details/photos/history; approve/reject/return | `GET /v1/change-requests`, `POST /v1/change-requests/{id}/decision`; `services/centres.py:507,651`; dashboard `queue` pages; `test_centres.py::test_queue_lists_pending_requests` | **IMPLEMENTED** |
| FR-021 | Notify visitor/manager: submission, decisions, correction, completion, failures | `notifications.enqueue` (`services/notifications.py:51`); ticket notifications `services/tickets.py:430-451,545-581`; **no submission-created notification** (grep in `submissions.py`: none); dispatch requires a provider (`notifications.py:216`) | **PARTIAL** — queued ticket/centre notices only; no submission/push |
| FR-022 | Nine ticket statuses + transitions | `TicketStatus` (`db/models/enums.py:81-90`); `services/tickets.py:498-584`; `test_tickets.py` transition tests | **IMPLEMENTED** |
| FR-023 | Material slip/evidence linked to the ticket | `MATERIAL_SLIP` (`db/models/enums.py:42`); `create_ticket_material` evidence check `services/inventory.py:796-810`; `test_inventory.py::test_material_evidence_is_linked_to_the_ticket` | **IMPLEMENTED** |
| FR-024 | Item, quantity, unit, type, reason, evidence, user | `services/inventory.py:708-...`; `POST /v1/tickets/{id}/materials`; `test_inventory.py::test_material_transaction_changes_stock_only_after_approval` | **IMPLEMENTED** |
| FR-025 | Traceable stock; change only under approval | `services/inventory.py:1254-...` (`proposed → approved/rejected`, balance delta); `:1422` balances; same test | **IMPLEMENTED** |
| FR-026 | Equipment history: purpose, summary, materials, attachments, approval, completion | `services/history.py:16-57`; `GET /v1/equipment/{id}/history`; `test_equipment_history.py` | **IMPLEMENTED** |
| FR-027 | Owner code, expiry, attempt limits, outcome log | `services/verification.py:85` (`issue`), `:313` (`verify`); HMAC only (`:35`); tests `test_verification.py` | **IMPLEMENTED** (attempts = 5, see OQ-11) |
| FR-028 | Block completion on missing fields/evidence/approvals; explain | `services/tickets.py:661-732` (`_completion_missing`), `:904` (`complete_ticket`); `test_completion.py` | **IMPLEMENTED** |
| FR-029 | Feedback, close, thank-you + brochure | `services/tickets.py:1483-1557`; `POST /v1/tickets/{id}/feedback`; `test_completion.py::test_feedback_is_recorded_after_completion` | **IMPLEMENTED** |
| FR-030 | Filter visits/materials by date, district, centre, engineer, model, service, status | No `/v1/reports` path in `docs/openapi.json`; no `test_reports.py` in the collected suite; dashboard has no reports page | **NOT IMPLEMENTED** |
| FR-031 | Publish only approved catalogue fields; never internal | `website_published` flag exists (`db/models/master.py:232`, `services/masters.py:51,108`); no export/projection endpoint; no `test_catalogue.py` | **NOT IMPLEMENTED** |
| FR-032 | Catalogue sync with status/error/retry | `catalogue_sync_events` is a **planned** table (`architecture/table_ownership.json` `planned_tables`), not a model; no sync job | **NOT IMPLEMENTED** |
| FR-033 | Audit creation, edits, decisions, movements, code attempts | `services/audit.py:12-33`; used by submissions/centres/tickets/inventory/verification; `test_centres.py::test_approval_creates_master_audit_and_outbox` | **IMPLEMENTED** |
| FR-034 | Unreadable image, missing GPS, unknown model, duplicates, outages | `services/extraction.py:49-127` (422/503/504/502); warnings `:139-155`; `test_centre_extraction.py::test_extract_without_text_returns_422` | **IMPLEMENTED** (no formal “review queue” object) |
| FR-035 | Export filtered visit/inventory reports | No export route; only `GET /v1/commercial/finance-export` (finance handoff); no `test_reports.py::test_export` | **NOT IMPLEMENTED** |
| FR-036 | Configure service types, mandatory fields, approval rules, user-manager mapping, templates | Approval-rule CRUD exists (`api/v1/commercial.py:763-814`); service types are **read-only** (`api/v1/masters.py:34`); roles/manager via CLI (`cli.py:87-88`) or OIDC; templates are a code registry; no `test_admin.py` | **PARTIAL** |

## 2. Non-functional requirements

| NFR | Claim | Evidence | Verdict |
|---|---|---|---|
| NFR-01 | RBAC, least privilege, secure storage/transport, secrets, audit | Role sets in `api/deps.py:18-32`; password/JWT in `services/auth.py`; attachment auth on ticket/submission routes; `audit.record`; auth/role tests | **IMPLEMENTED** |
| NFR-02 | Privacy notice, retention, access, deletion for photos/GPS/contacts | `backend/app` contains **no** retention/deletion/erase path (grep for `retention|erase|deletion|delete_attachment` → none); no retention config key | **NOT IMPLEMENTED** (DPDP evidence remains external) |
| NFR-03 | Idempotent processing; retries do not duplicate | `Idempotency-Key` replay helpers on write routes; duplicate `message_id` returns the existing submission (`services/submissions.py:86-96`); `test_idempotency.py` | **IMPLEMENTED** |
| NFR-04 | P95 reads ≤300 ms, writes ≤500 ms, extraction ≤8 s | `docs/sdlc/load-f03-t15-50c.json`: availability p95 **1,166.97 ms**, barcode **1,204.55 ms** at 50c; 1,000-user run has **775 errors** (`load-f03-t15-1000u.json`) | **BREACHED** on the recorded evidence |
| NFR-05 | Concise prompts, correction/back paths, no re-entry | `missing_fields`/`allowed_actions` errors; `PATCH /v1/submissions`; completion `allowed_actions`; API tests | **IMPLEMENTED** |
| NFR-06 | Backup/restore, retry queues, alerts, ownership | `scripts/run_backup_restore_drill.py`; outbox retry `notifications.py:216-300` (`MAX_DELIVERY_ATTEMPTS=3`); `/health`, `/ready` (`main.py:483-496`); CI check | **IMPLEMENTED** |
| NFR-07 | Retain before/after for edits/approvals/movements/codes | `AuditLog.before/after` (`services/audit.py:23-32`); `ticket_events`; verification audits (`verification.py:407-455`) | **IMPLEMENTED** |
| NFR-08 | Validate required fields, PIN, identifiers, units, duplicates | Pydantic schemas + service validators (e.g. unit match `inventory.py:784-794`, serial uniqueness `masters.py:191-204`); validation tests | **IMPLEMENTED** |
| NFR-09 | Image formats, languages, browsers, devices | Upload allow-list `services/submissions.py:276-282`; OCR languages `config.py:204`; Android 58 unit tests. **No browser/device matrix evidence in this audit** | **PARTIAL** |

## 3. UAT scenarios

| UAT | Claim | Evidence | Verdict |
|---|---|---|---|
| UAT-01 | Centre photo → extract → correct → proposed | FR-001/006/007/008 tests | **VERIFIED** |
| UAT-02 | No GPS; ask/allow manual; invent nothing | `test_submissions.py::test_submission_without_location_is_allowed`; create allows `location=None` | **VERIFIED** |
| UAT-03 | Address enrichment, suggested status, correctable | `test_addresses.py`; `base.py:20` | **VERIFIED** |
| UAT-04 | Duplicate; proposed update pending; approved value unchanged | `test_matching.py`; `test_update_requires_approval_and_increments_version` | **VERIFIED** |
| UAT-05 | Unknown model; manual entry; **unmatched routed for review** | `test_masters.py::test_equipment_requires_a_model`; no review flag (FR-015) | **PARTIAL** |
| UAT-06 | Service purpose + timestamp on a unique ticket | `test_tickets.py` approval tests | **VERIFIED** |
| UAT-07 | Manager queue; decision/notifications logged | `test_centres.py::test_queue_lists_pending_requests`; ticket decision tests; notifications queued | **VERIFIED** (delivery not exercised) |
| UAT-08 | Material slip/quantities; ledger only per rules | `test_inventory.py`; `decide_transaction` | **VERIFIED** |
| UAT-09 | Invalid/expired code; failed attempt logged; retry | `test_verification.py::test_expired_code_is_rejected_and_can_be_reissued`, `::test_failed_attempt_limit_locks_the_code` | **VERIFIED** |
| UAT-10 | Required fields/evidence/approvals/code; close; notify | `test_completion.py::test_completion_succeeds_with_evidence_and_owner_code` | **VERIFIED** |
| UAT-11 | Website privacy; approved catalogue only | No catalogue export/endpoint; no `test_catalogue.py` | **NOT IMPLEMENTED** |
| UAT-12 | Repeated webhook creates no duplicate ticket/stock | `test_idempotency.py::test_decision_replay_does_not_create_a_second_centre` | **VERIFIED** |

## 4. Use-case state labels (52)

Evidence abbreviations: **R** = route, **S** = service function, **T** = test, **X** = negative search. All “Live” rows below were confirmed by a route/service path and/or a passing test except where marked.

| UC | State | Verdict | Evidence |
|---|---|---|---|
| UC-01 | Live | Accurate | `POST /v1/auth/login` (`api/v1/auth.py:15`); Android `ApiClient/SettingsRepository`; `test_auth.py` |
| UC-02 | Live | Accurate | `requireRole` (`dashboard/infrastructure/auth.ts:69`) used by queue/tickets/centres/inventory pages; dashboard session tests |
| UC-03 | Live | **DOC MISMATCH → should be Partial** | Registration adds only `field_visitor` (`identity.py:167-172`); no role/team/manager assignment API; CLI only (`cli.py:87-88`); UC-50 itself is Partial |
| UC-04 | Live | Accurate | `ensure_can_view`/`ensure_can_update` (`tickets.py:230-261`); ownership tests |
| UC-05 | Live | Accurate | `submissions.create` + `add_attachment`; `POST /v1/submissions`; tests |
| UC-06 | Live | Accurate | `extraction.extract` (`:303`); `PATCH /v1/submissions`; tests |
| UC-07 | Live | Accurate | `submissions.create`/`patch`; manual-entry tests |
| UC-08 | Live | Accurate | `POST /v1/address/resolve`; location fields; tests |
| UC-09 | Live | **DOC MISMATCH** | Main step says “scores … centre code” (`flow:1547`), but `MatchRequest`/`_score_centre` have no centre-code signal (FR-009); other signals work |
| UC-10 | Live | Accurate | `centres.create_proposal` (`:296`); test |
| UC-11 | Live | Accurate | `centres.create_update_request` (`:442`); test |
| UC-12 | Live | Accurate | `centres.decide` (`:651`); test |
| UC-13 | Live | Accurate | `centres.decide` reject/return; test |
| UC-14 | Live | Accurate | `centres.list_centres` (`:369`); `GET /v1/centres` |
| UC-15 | Partial | Accurate | Only address resolve; no address CRUD |
| UC-16 | Live | Accurate | `SERIAL_PHOTO` attachment + nameplate extraction; tests |
| UC-17 | Live | Accurate | `extract_nameplate` (`:240`); test |
| UC-18 | Live | Accurate | `list_models`/`create_model` (`masters.py:55,81`); test |
| UC-19 | Live | Accurate | `create_equipment` (`masters.py:152`); test |
| UC-20 | Partial | Accurate | Create/list models only; no update/deactivate/publish |
| UC-21 | Live | Accurate | `create_ticket` (`tickets.py:336`); test |
| UC-22 | Live | Accurate | `list_service_types`; seeded types; test |
| UC-23 | Live | Accurate | `requires_approval` (`tickets.py:102`); `ApprovalRule` model; tests |
| UC-24 | Live | Accurate | `GET /v1/change-requests`, `GET /v1/tickets`; dashboard queue |
| UC-25/26/27 | Live | Accurate | `tickets.decide` (`:587`) approve/reject/return; tests |
| UC-28 | Live | Accurate | `tickets.update_status` (`:498`) → `in_progress`; tests |
| UC-29 | Live | Accurate | `update_status` allows `cancelled` (`:537`); transition map `:49-64` |
| UC-30 | Live | Accurate | `create_ticket_material` (`inventory.py:708`); test |
| UC-31/32 | Live | Accurate | `decide_transaction` (`inventory.py:1254`) approve/reject; test |
| UC-33 | Live | Accurate | `balances` (`:1422`), `availability` (`:1709`); `rebuild-inventory-balances` parity check |
| UC-34 | Live | Accurate | Material validation, serial/hold/negative override paths; tests |
| UC-35 | Partial | Accurate label, **wrong text** | `issue` (`verification.py:85`) is real; but “three attempts” (`flow:2095`) is wrong — code defaults to **5** (`config.py:159`, `test_verification.py:27`) |
| UC-36 | Live | Accurate | `verify` (`:313`); tests |
| UC-37 | Live | Accurate | `COMPLETION_EVIDENCE` attachment; completion tests |
| UC-38 | Live | Accurate | `complete_ticket` (`:904`); test |
| UC-39 | Live | Accurate | `_completion_missing` (`:661`); tests |
| UC-40 | Live | Accurate | `add_feedback` (`:1483`); test |
| UC-41 | Live | Accurate | `equipment_history` (`history.py:16`); test |
| UC-42 | Planned | Accurate | No report endpoints; `test_reports.py` absent |
| UC-43 | Planned | Accurate | No visit/inventory export; only commercial finance export |
| UC-44 | Partial | Accurate | Audit is write-only; no audit read API/UI (`/v1/audit` absent) |
| UC-45 | Partial | Accurate | Outbox + dispatcher exist; no push/SMS provider configured, no alert wiring |
| UC-46 | Live | Accurate | Idempotency helpers; `test_idempotency.py` |
| UC-47 | Planned | Accurate | `website_published` flag only; no catalogue export |
| UC-48 | Planned | Accurate | `catalogue_sync_events` is planned, not modelled |
| UC-49 | Planned | Accurate | No admin configuration UI; approval-rule API only |
| UC-50 | Partial | Accurate | Registration + CLI/OIDC; no user/role admin API |
| UC-51 | Planned | Accurate | No retention/deletion implementation |
| UC-52 | Partial | Accurate | Error paths/idempotency exist; no unified outage/recovery UI |

## 5. Roles, entities, rules, integrations, open questions

- **Roles (6/6 exist):** `RoleCode` (`db/models/enums.py:12-18`) has field_visitor, reporting_manager, master_data_admin, inventory_user, website_admin, system_admin. **R-05 website_admin has no catalogue/publish path**; it is only listed as a non-field role for inventory scoping (`api/v1/inventory.py:65`) and in the OpenAPI role note (`main.py:203`).
- **Entities (11/11 exist):** all DM tables are in `architecture/table_ownership.json` (`submissions`, `centres`, `centre_change_requests`, `audit_log`, `addresses`, `equipment`, `models`, `tickets`, `attachments`, `ticket_events`, `approval_rules`, `materials`, `inventory_transactions`, `verification_codes`).
- **Business rules:** BR-01/02/03/04/05/06/07/09 are implemented by warnings/`auto_fixes` (`extraction.py:139-155`), attachments/extraction, change requests/version, address status, FKs, proposed→approved ledger, hashed verification, and received/captured/location timestamps. **BR-08 is not implemented** because there is no catalogue projection.
- **Integrations:** IN-02 OCR and IN-03 geocoding are implemented; IN-04 website is not; IN-05 ERP is not planned; **IN-06 is stale** — it says “Email/SMS/identity not used”, but an SMS adapter exists (`config.py:181-187`, `integrations/notifications/sms.py`) and user OIDC exists (`auth.py:103`); email remains the `DELIVERY_PROVIDER_PENDING` seam (`commercial.py:2253`).
- **OQ-11 is wrong:** the doc says “15 min, 3 attempts” (`brd-traceability.md:198`); the code uses **15 min and 5 attempts** (`config.py:158-159`, `verification.py:175`). The HTML repeats “three attempts” (`flow:2095`).

## 6. Prioritised mismatches

| # | Severity | Finding | Evidence |
|---|---|---|---|
| 1 | High | Reports/exports/catalogue/admin (FR-030…032, 035; UAT-11) are **not implemented**; only the S6 scaffolding/flags exist. The traceability file says so in its header but the phase summary and HTML “Coverage: FR-001–FR-036” can read as delivered. | No `/v1/reports`; `test_reports.py`/`test_catalogue.py`/`test_admin.py` absent; `catalogue_sync_events` planned |
| 2 | High | NFR-02 privacy retention/deletion is described as a code artifact but has **no implementation** | grep `retention|erase|deletion|delete_attachment` in `backend/app` → none |
| 3 | High | NFR-04 response targets are **breached** on the recorded load evidence | `load-f03-t15-50c.json` p95 1,166.97/1,204.55 ms; `load-f03-t15-1000u.json` 775 errors |
| 4 | Medium | FR-009/UC-09 claim **centre-code** duplicate matching; code has no centre-code input or score | `MatchRequest` (`api_schemas/centres.py:12`); `matching.py:98-169` |
| 5 | Medium | FR-011 says address master links to centre/**equipment/visit**; only `Centre.address_id` exists | `db/models/master.py:90`; no `address_id` in `db/models/service.py` |
| 6 | Medium | FR-013 says nameplate photo is stored **against equipment**; attachments link only submission/ticket | `db/models/intake.py:68-80` |
| 7 | Medium | FR-015/UAT-05 say unknown models are **routed for review**; no review flag exists | `masters.py:177-231`; grep for review flags → none |
| 8 | Medium | FR-021 says notify on **submission** and **failures**; only ticket/centre decision notices are enqueued | `submissions.py` has no `enqueue`; `tickets.py:430-451,545-581` |
| 9 | Medium | UC-03 is **Live**, but role/team/manager assignment is CLI/OIDC-only; UC-50 correctly says Partial | `identity.py:167-172`; `cli.py:87-88` |
| 10 | Low | OQ-11/UC-35 say **3 attempts**; code/tests use **5** | `config.py:159`; `verification.py:175`; `test_verification.py:27` |
| 11 | Low | IN-06 says SMS/identity are “not used”; both now exist | `sms.py`; `auth.py:103` |
| 12 | Low | FR-036 mixes configurable approval rules (implemented) with read-only service types and CLI-only user mapping | `api/v1/commercial.py:763`; `api/v1/masters.py:34`; `cli.py:87` |

## 7. What cannot be verified from code

- Device/emulator UAT (UAT-21/22 scanner, screenshots) — `adb devices` empty; one AVD exists.
- Browser/accessibility matrix, real OCR/geocoding/SMS provider behaviour, and production load/soak — environment-dependent.
- Legal/DPDP/GPL sufficiency — `release/evidence.yaml` still holds placeholders.
- Production enablement of `CONTACT_VERIFICATION_REQUIRED` (P-02) — Ops action.

## 8. Commands used

```
backend\.venv\Scripts\python.exe -m pytest backend\tests --collect-only -q   # 343 collected
backend\.venv\Scripts\python.exe -m pytest tests -q                          # 343 passed
backend\.venv\Scripts\python.exe scripts\check_openapi_contract.py --strict  # 85/105/145, 0/0
backend\.venv\Scripts\python.exe scripts\check_table_ownership.py           # 40 owned
# automated cross-check of every traceability test citation against the collected IDs
# and every UC endpoint against docs/openapi.json
```
