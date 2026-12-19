# Pending functional tasks — code-grounded backlog

> **Lens:** PO + TPO + Architect · **Date:** 2026-12-13 · **Baseline:** HEAD `47cace2` · **Source:** [`brd-traceability-audit-2026-12-13.md`](brd-traceability-audit-2026-12-13.md) and the code review behind it.
> **Scope:** only the **pending BRD functional requirements** (FR/BR/UAT). Ops, NFR, data, device and provider items remain in [`pending-tasks-dec12.1.md`](pending-tasks-dec12.1.md).
> **Rule:** every task below is derived from the current code, names the exact extension point, and states the API/event contract change. Where a design choice is open it is marked **DECIDE**; do not implement it on an assumption.
> **Area codes:** **BE** = FastAPI backend, **WEB** = Next.js dashboard, **MOB** = Android field app, **CONTRACT** = OpenAPI/event contract delta, **DATA** = schema/migration.

---

# Execution status (Phase 0 — 2026-12-13)

> **Mode:** GATED · **Code changes:** none · **HEAD:** `47cace2` · **Branch:** `feat/windows-db-bootstrap`
> **Baseline:** backend **345 passed** · scripts **160 passed** · OpenAPI **85/105/145, 0/0** · dashboard **21 tests** + build · Android **58 tests** · boundaries **0 new** · PII **0 findings**.
> **Task source:** this file. The detailed acceptance/contract sections below are the task definitions; the table is the execution view.

## Status table

| ID | Task | Status | Risk | Files changed | Verification | Notes |
|---|---|---|---|---|---|---|
| T1 | FR-013 — link nameplate photo to equipment | DONE | Medium | Migration `0023`; `db/models/intake.py`; `api_schemas/masters.py`+`submissions.py`; `services/masters.py`+`submissions.py`; `docs/openapi.json`, `contracts/openapi/mst.yaml`+`doc.yaml`; Android `ServiceModels.kt`, `EquipmentDraftViewModel.kt`, `EquipmentForm.kt`, `ServiceScreens.kt`, `EquipmentFormTest.kt`; dashboard ticket page + `domain/types.ts` | 350 backend (5 new), 160 scripts, Android 59, dashboard 21+gates; OpenAPI strict 85/105/145; registry/boundaries/PII clean; migration up/down/up | Creation-time link via `nameplate_attachment_id` (recommended option). Photo shown on ticket detail; no equipment detail route exists (§4). |
| T2 | FR-009 — centre-code duplicate matching | DONE | Low | `api_schemas/centres.py`, `services/matching.py`, `tests/test_matching.py`, `docs/openapi.json`, `contracts/openapi/mst.yaml` (+ service SHAs), `architecture/api_contract_registry.json`; dashboard `domain/types.ts`+`components/MatchList.tsx`; Android `FieldModels.kt`, `CentreDraftViewModel.kt`, `CentreReviewScreen.kt`, `ApiContractTest.kt` | 353 backend (3 new), 160 scripts, Android 60, dashboard 21+gates; OpenAPI strict 85/105/145; registry/boundaries/PII clean | Exact code (trim+casefold) → score ≥0.95 with reason “exact centre code”; a conflicting code never suppresses other signals. |
| T3 | FR-015 — unknown-model review flag/queue | DONE | Medium | Migration `0024`; `db/models/{enums,master}.py`; `api/deps.py`; `api/v1/masters.py`; `api_schemas/masters.py`; `services/masters.py`; `tests/test_masters.py`; `architecture/{api_contract_registry,boundaries}.json`; `scripts/tests/test_api_contract_registry.py`; `docs/openapi.json`, `contracts/openapi/mst.yaml`; dashboard review page/action/form + nav/types/auth; Android `ServiceModels.kt`, `ServiceScreens.kt`, `ApiContractTest.kt` | 359 backend (6 new), 160 scripts, Android 61, dashboard 21+gates; OpenAPI 86/106/146; migration up/down/up; registry/boundaries/PII clean | Free-text equipment → `pending`; link/approve/reject by master-data/system (or service); queue filter + search; backfill marks existing free-text rows pending. |
| T4 | FR-021a — submission/failure notification coverage | DONE | Medium | `integrations/notifications/templates.py`; `services/submissions.py`; `services/verification.py`; `architecture/boundaries.json` (allowed edge); `tests/{test_submissions,test_verification,test_centres}.py` | 362 backend (3 new), 160 scripts; OpenAPI unchanged 86/106/146; registry/boundaries/PII/doc counts clean | `submission_received` queued for the submitting visitor (skipped on duplicate message ids); `verification_failed` queued for the ticket visitor; no code/plaintext in payloads. Push is T13. |
| T5 | FR-036a — service-type admin CRUD | DONE | Medium | `api_schemas/masters.py`; `services/masters.py`; `api/v1/masters.py`; `api/deps.py`; `tests/test_admin.py`; `docs/openapi.json`, `contracts/openapi/mst.yaml`, registry, boundaries; dashboard `admin/service-types` page+actions, `NavLinks`, `domain/types.ts`, `infrastructure/auth.ts`, `globals.css` | 369 backend (7 new), 160 scripts, dashboard 21+gates; OpenAPI 87/108/148; registry/boundaries/PII clean | Create/PATCH with code normalisation + uniqueness, audit, master-data/system gate; GET gains optional `include_inactive`; no mobile change. |
| T6 | FR-036b — model update/publish | DONE | Low | `api_schemas/masters.py`; `services/masters.py`; `api/v1/masters.py`; `tests/test_admin.py`; `docs/openapi.json`, `contracts/openapi/mst.yaml`, registry, boundaries; dashboard `admin/models` page+actions, `NavLinks` | 373 backend (4 new), 160 scripts, dashboard 21+gates; OpenAPI 88/109/149; registry/boundaries/PII clean | PATCH allow-list (name/brand/family/description/active/website_published), `product_code` immutable, audited; unblocks T11. |
| T7 | FR-036c — user/team/role administration | DONE | High | `api_schemas/iam.py`; `services/identity.py`; `api/v1/iam.py`; `api/deps.py`; `api/v1/__init__.py`; `tests/test_admin.py`; `docs/openapi.json`, `contracts/openapi/iam.yaml`, registry, boundaries; `scripts/check_pii.py` + test; dashboard `admin/users`+`admin/teams` page/actions, `NavLinks`, types, auth | 381 backend (8 new), 161 scripts, dashboard 21+gates; OpenAPI 91/115/156; registry/boundaries/PII clean | System-admin gate; no self role/status change; suspended users rejected on the next request; roles read live from the DB; teams carry manager + member count. |
| T8 | FR-030 — visit/material reports | DONE | High | `api_schemas/reports.py`; `services/reports.py`; `api/v1/reports.py`; `api/v1/__init__.py`; `tests/test_reports.py`; OpenAPI/contracts; RPT registry 1.1.0 + freeze record v1.3; boundaries; dashboard `reports` page + nav/types/auth | 388 backend (5 new), 161 scripts, dashboard 21+gates; OpenAPI 94/118/161; registry/boundaries/PII clean | Date basis = ticket/transaction `created_at`; district from centre address; rows per §7; ≤500 rows/cursor; scoped own/team vs admin/inventory; `report.viewed` audited. PostgreSQL EXPLAIN still outstanding. |
| T9 | FR-035 — visit/material CSV exports | DONE | Medium | `services/reports.py` (export path); `api/v1/exports.py`; `api/v1/__init__.py`; `tests/test_exports.py`; OpenAPI/contracts; RPT 1.2.0 + freeze v1.4; dashboard `api/exports/[kind]/route.ts` + reports buttons | 394 backend (6 new), 161 scripts, dashboard 21+gates; OpenAPI 96/120/161; registry/boundaries/PII clean | CSV default with `Content-Disposition`, JSON preview; 10,000-row cap; same filters/scoping as T8; audited `report.exported`; BFF allow-lists filters and sets private/no-store. |
| T10 | FR-011 — address links for equipment/visits | NOT STARTED | Medium | — | — | **DECIDE** Option A (FK links) vs Option B (derive via centre) before coding (§3). |
| T11 | FR-031 — catalogue projection/publication | NOT STARTED | High | — | — | R3; frozen `catalogue.published` event; D-06/ADR-007 conditions (§8). |
| T12 | FR-032 — catalogue sync/status/retry | NOT STARTED | Medium | — | — | Depends on T11; `catalogue_sync_events` is R3 (§9). |
| T13 | FR-021b — push/in-app notification delivery | NOT STARTED | High | — | — | External FCM credentials; device tokens/read model; new Android dependency (§6). |
| T14 | FR-036d — mandatory fields/templates configuration | DONE | Medium | `api_schemas/admin_config.py`; `api/v1/masters.py`; `tests/test_admin.py`; `docs/openapi.json`, `contracts/openapi/mst.yaml`, registry, boundaries; dashboard `admin/config` page + `NavLinks`, types | 383 backend (2 new), 161 scripts, dashboard 21+gates; OpenAPI 92/116/157; registry/boundaries/PII clean | **Option B:** env stays authoritative; `GET /v1/admin/config` is read-only (mandatory fields + template keys); runtime editing explicitly not enabled in this release. |

Status values: NOT STARTED · ANALYSING · AWAITING APPROVAL · IN PROGRESS · VERIFYING · DONE · BLOCKED.

### Task restatement and acceptance criteria

| ID | Restated task | Acceptance criteria (from the detailed section) | Ambiguity / PROPOSED |
|---|---|---|---|
| T1 | Link the nameplate photo to the equipment record | Equipment response exposes the photo; attachment retains submission/ticket evidence; link is audited; tests cover wrong kind/owner | **PROPOSED:** link at equipment creation via `nameplate_attachment_id`; alternative is a post-create endpoint |
| T2 | Include centre code in duplicate matching | Request accepts optional `centre_code`; exact code yields an explainable candidate; no silent merge | **PROPOSED:** exact code → score ≥0.95 and reason `"exact centre code"` |
| T3 | Flag and review unknown models | Equipment created with free text is `pending`; admin can link/approve/reject; list filter; field app shows state | **PROPOSED:** reviewer = master_data_admin/system; approval may create/link a model |
| T4 | Queue submission-received and verification-failed notices | Every new key is registered/dispatchable; rows created on the two events; no code/plaintext leak | **PROPOSED:** failure notice recipient = visitor; manager copy optional |
| T5 | Admin CRUD for service types | Create/update with code uniqueness/validation; audit; role gate; GET unchanged | **PROPOSED:** master_data_admin + system_admin may edit |
| T6 | Admin update of model publication/description | `PATCH /v1/models/{id}` updates allow-listed fields; audit; GET unchanged | **PROPOSED:** master_data_admin/system; publication also needs T11 owner decision |
| T7 | Admin create/activate/suspend users; assign roles/team/manager | Endpoints enforce system_admin; no self-escalation; audit before/after; sessions respect status | **PROPOSED:** team manager maps to approvals; role changes revoke stale tokens |
| T8 | Filtered visit/material reports | Both endpoints support the listed filters, scoping, cursor pagination and audit | **PROPOSED:** date basis = ticket `created_at`; district from centre address; row cap |
| T9 | CSV/JSON exports of the reports | Same filters/scoping as T8; CSV headers; row cap; audit; BFF proxy with private/no-store | **PROPOSED:** CSV default, JSON preview optional |
| T10 | Link address master to equipment/visits | Every equipment/ticket resolves an address; explicit override; migration/backfill; tests | **DECIDE:** Option A (nullable FKs) vs Option B (derive through centre) |
| T11 | Publish an allow-listed catalogue projection | Only approved fields exposed; unpublished/inactive excluded; version stable; event on publish | **DECIDE:** publisher role, field list, service-key vs signed export |
| T12 | Record catalogue sync runs and retry failures | Run status/count/error persisted; status endpoint; retry; event once per success | **PROPOSED:** synchronous R3 run; async jobs remain R2 |
| T13 | Push/in-app notification delivery | Device token registration; user-scoped list/read; Android FCM + deep links; dashboard centre | **DECIDE:** FCM ownership/credentials; retention of read state |
| T14 | Runtime configuration of mandatory fields/templates | Allow-listed settings are read/write and audited, or the env-only limitation is signed | **DECIDE:** new `system_settings` table vs env-only + read API |

### Baseline results (run this session, 2026-12-13)

| Check | Command | Result |
|---|---|---|
| Backend | `backend\.venv\Scripts\python.exe -m pytest tests -q` | **345 passed**, 4 pre-existing warnings, 194.40 s |
| Scripts | `... -m pytest scripts\tests -q` | **160 passed** |
| OpenAPI | `... scripts\check_openapi_contract.py --strict` | **PASS** — 85 paths / 105 ops / 145 schemas, 0/0 |
| Boundaries | `... scripts\check_architecture_boundaries.py --strict-modules` | **0 new violations**, 21 baseline exceptions |
| PII | `... scripts\check_pii.py --all` | **0 findings** |
| Doc counts | `... scripts\update_doc_counts.py --check` | exit 0 |
| Dashboard | `npm run typecheck` / `npm test` / `npm run lint` / `npm run build` | all exit 0; vitest **21 passed** |
| Android | `.\gradlew.bat :app:testDebugUnitTest --offline --rerun-tasks` | BUILD SUCCESSFUL; **58 tests**, 0 failures |

### Decisions made

| Date | Decision | Approved by |
|---|---|---|
| 2026-12-13 | Phase 0 makes no code changes; only this task file is updated with the execution view and log | — (intake rule) |
| 2026-12-13 | Task units are split where the FR is not standalone: FR-021 → T4/T13; FR-036 → T5/T6/T7/T14 | Delegated (standalone requirement) |
| 2026-12-13 | T1 link timing: creation-time `nameplate_attachment_id` (recommended option adopted; no post-create endpoint built) | Operator (“continue with T1”) |
| 2026-12-13 | T2 scoring: exact centre code → score ≥ 0.95 with reason “exact centre code”; a conflicting code adds no penalty | Delegated (PROPOSED option in §2) |
| 2026-12-13 | T3 review semantics: `link` sets `model_id`/`model_text` and approves; `approve_text` approves the printed text; `reject` stores the note; master-data/system admin or service only | Delegated (backlog §5) |
| 2026-12-13 | T4 recipients: submission receipt → the submitting visitor; verification failure → the ticket visitor (no manager copy yet) | Delegated (PROPOSED option in §6) |
| 2026-12-13 | T5 service-type codes: normalised to lower-case snake case at creation and immutable afterward; writes gated to master-data/system admin or service | Delegated (backlog §11) |
| 2026-12-13 | T6 model edits: `product_code` immutable; the publish toggle only flips `website_published` (the public projection is T11) | Delegated (backlog §11) |
| 2026-12-13 | T7 IAM: system-admin (or service) only; no self role/status change; roles apply on the next request and suspension invalidates access immediately; admin-created users default to `active` unless a status is given | Delegated (backlog §11) |
| 2026-12-13 | T14 configuration: env-only, `GET /v1/admin/config` read-only under MST; no `system_settings` table in R1.1; runtime editing deferred | Operator (“next”, following the recommendation) |
| 2026-12-13 | T8: RPT amended to contract 1.1.0 / freeze record v1.3 for operational reports; date basis `created_at`, district from centre address, ≤500 rows with cursors | Operator (explicit answer) |
| 2026-12-13 | T9: RPT 1.2.0 / freeze record v1.4 adds CSV/JSON export of the same report rows; 10,000-row cap; catalogue stays the only planned surface | Extends the approved operational-reporting scope |

### Open questions (blocking; GATED)

1. **Start point.** Approve T1 (FR-013) as the first task, or change the order? — **Answered:** T1–T7 executed in the recommended order.
2. **T1 link timing.** Link at equipment creation via `nameplate_attachment_id` (recommended), or add a post-create attachment endpoint? — **Answered:** creation-time link (T1).
3. **T10 address model.** Option A — nullable `address_id` on equipment and tickets (recommended for the literal BRD wording) — or Option B, derive the address through the centre and re-baseline the FR wording?
4. **T8 report definition.** Confirm columns, date basis (created vs completed vs approved) and whether district comes from the centre address. — **Answered:** ticket/transaction `created_at`; district from the centre address; rows per §7; ≤500 rows with cursors.
5. **T11 catalogue.** Confirm the public field allow-list, who may toggle `website_published`, and whether the website reads with a service key or a signed export. The RPT contract is frozen and `catalogue.published` is blocked until D-06/ADR-007 evidence; confirm the freeze-record/version-bump process.
6. **T14 configuration.** Runtime `system_settings` table, or env-only with a read-only admin view? Who may edit service types/users (T5/T7)? — **Answered:** env-only read-only (Option B); master-data/system admin edits service types, system admin edits users (T5/T7).
7. **T13 push.** Who owns FCM credentials, and what is the read-state retention policy?
8. **Release scope.** T11/T12 are R3; confirm they are outside the R1.1/R1.2 production commitment.

### Discovered issues

- **No backlog/code mismatch found on re-check.** Key anchors re-verified: `MatchRequest` has no `centre_code` (`api_schemas/centres.py:12-19`); `Attachment` has no `equipment_id` (`db/models/intake.py:68-80`); RPT has `implemented_operations: []`; `api/v1/masters.py` has GET-only service types (line 34) and no model PATCH; `submissions.py` has no `notifications.enqueue`; `catalogue_sync_events` is a planned table.
- **This file was a backlog only.** It had no status table, baseline, decisions or per-task log; those are added here.
- **Frozen-contract process is a gate, not a defect.** New RPT operations require the freeze record/version update; see §1.
- **T10/T14 are decision-gated.** They cannot start until Open Questions 3 and 6 are answered.
- **T1 surface gap:** the dashboard has no equipment detail route (only ticket/centre/submission detail pages exist), so the nameplate is surfaced on ticket detail. A dedicated equipment page is a separate dashboard feature, not part of FR-013.

### Per-task log

#### Phase 0 — functional backlog intake (2026-12-13)

- **Read:** `docs/sdlc/pending-functional-tasks.md` (all 530 lines as authored), the 2026-12-13 audit, `docs/sdlc/pending-tasks-dec12.1.md`, and the cited code anchors (matching, centres, attachments, masters, submissions, notifications, RPT registry/contract, dashboard API/nav, Android models/nav).
- **Commands run:** backend `pytest tests -q`; scripts `pytest scripts/tests -q`; OpenAPI strict; architecture boundaries; PII scan; doc-count check; dashboard typecheck/test/lint/build; Android `testDebugUnitTest --rerun-tasks`; git status/log.
- **Result:** baseline matches (345/160/85-105-145/21/58); no pre-existing failures in the checked gates; 14 tasks restated; 8 open questions.
- **Follow-up fix:** §13 still used FR IDs only and called FR-009/013/015 parallelisable, contradicting the T-split execution view (T1/T3 share `services/masters.py` and the equipment schemas). §13 now maps T1–T14 and marks T1/T3 sequential. Two anchors were also corrected after re-verification: `require_client` is at `deps.py:73` (role sets `17-33`), and `DELIVERY_PROVIDER_PENDING` is at `commercial.py:2248`, not 2253.
- **No code changed.** Next: wait for approval to start **T1 (FR-013)**.

#### T1 — FR-013 nameplate photo link (DONE 2026-12-13)

- **Decision:** link at creation via `nameplate_attachment_id` (the §4 recommendation). A post-create attachment endpoint is not built; it remains additive if the product later wants one.
- **Data:** `attachments.equipment_id` nullable FK to `equipment.id` (`ON DELETE SET NULL`) with an index; migration `0023` is additive and needs no backfill.
- **API/service:** `EquipmentCreate.nameplate_attachment_id?`, `EquipmentOut.nameplate_attachment_id`, `AttachmentOut.equipment_id`. `masters.create_equipment` validates that the attachment exists, is `serial_photo`, is not already linked, and belongs to the actor's submission (or the actor holds `master_data_admin`/`system_admin`); it links inside the create transaction and audits `equipment.nameplate_linked`.
- **Mobile:** `EquipmentDraft` keeps the upload's `AttachmentOut.id`; `EquipmentForm`/`EquipmentCreate` send it.
- **Dashboard:** ticket detail renders the nameplate thumbnail through the existing `/api/attachments/{id}` proxy.
- **Verification:** 5 new tests in `test_masters.py` (valid link, wrong kind, missing photo, another user's photo, second equipment); migration `0023` up/down/up + `alembic check`; OpenAPI strict 0/0; registry/generator/doc counts; boundaries (the gate caught a `masters → identity` edge, replaced with a local role query); PII clean; Android 59 tests; dashboard typecheck/lint/21 tests/build.
- **Deviation:** the dashboard has no equipment detail route, so the photo is surfaced where equipment is displayed (ticket detail). A dedicated equipment page is a separate dashboard feature, not part of this task.

#### T2 — FR-009 centre-code matching (DONE 2026-12-13)

- **Decision:** exact code (trimmed, whitespace-collapsed, casefolded) scores `max(score, 0.95)` with reason `exact centre code`; a non-matching code adds no penalty, so name/phone/PIN/address/distance still decide.
- **Backend:** `MatchRequest.centre_code` (max 60); `_code_key` normaliser; the exact-code signal in `_score_centre`; `centre_code` on every candidate. Threshold stays `Settings.match_threshold`.
- **Surfaces:** dashboard `MatchList` prints the candidate code with the reasons; Android sends `centre_code` from the existing `CentreForm.centreCode` and shows the candidate code under the address.
- **Verification:** 3 new tests in `test_matching.py` (case/space-normalised exact code across a different name and phone; unknown code adds no candidate; conflicting code keeps exact name/phone signals); full backend 353; OpenAPI strict 0/0; registry/generator/doc counts; Android 60; dashboard gates; boundaries/PII clean.

#### T3 — FR-015 unknown-model review (DONE 2026-12-13)

- **Data:** `equipment.model_review_state` (`not_required|pending|approved|rejected`, indexed), `model_review_note`, `model_reviewed_by`, `model_reviewed_at`; migration `0024` backfills existing rows with free text (and no model id) to `pending`.
- **Backend:** free-text equipment is created `pending`, catalogued equipment `not_required`; `POST /v1/equipment/{id}/model-review` supports `link` (sets the model id, text and make), `approve_text` and `reject`; audits `equipment.model_reviewed` with before/after; `GET /v1/equipment?model_review_state=` filters and rejects unknown states. Gate: master-data/system admin or service credential.
- **Dashboard:** `/equipment/review` queue with search, catalogue-model link, approve/reject and note; nav entry shown only to master-data/system admins.
- **Android:** `EquipmentOut.model_review_state`; the equipment card shows “Model pending review”.
- **Verification:** 6 new tests in `test_masters.py`; migration `0024` up/down/up + `alembic check`; OpenAPI 86/106/146 with strict 0/0; registry operation list and counts updated, boundary allow-list entries added; Android 61; dashboard gates; PII clean.

#### T4 — FR-021a notification coverage (DONE 2026-12-13)

- **Templates:** added `submission_received` and `verification_failed` to the reviewed registry, so `enqueue` accepts them and every provider advertises them (the R-06 coverage test now renders and dispatches both).
- **Enqueue:** `submissions.create` queues a receipt to the sender's registered phone after the audit (the duplicate message-id path returns early, so replays do not double-notify); `verification.verify` queues the failure notice to the ticket visitor for both `failed` and `locked` outcomes.
- **Payloads:** ids, kind/status, ticket code and attempt counts only — no one-time code, OCR text or phone is placed in the template payload.
- **Boundary:** the new `submissions → notifications` service edge is recorded in `architecture/boundaries.json` (the same sanctioned pattern used by tickets/centres).
- **Verification:** 3 new tests (submission receipt, duplicate suppression, failure notice + code-leak check); one centre test scoped from a global outbox count to its own template now that receipts exist; full backend 362; scripts 160; OpenAPI unchanged; boundaries/PII/doc counts clean.

#### T5 — FR-036a service-type admin CRUD (DONE 2026-12-13)

- **Backend:** `POST /v1/service-types` and `PATCH /v1/service-types/{id}`; codes are trimmed, lower-cased and `-`/spaces mapped to `_`, then validated against a 2–40 `[a-z0-9_]` pattern and checked case-insensitively for uniqueness (`SERVICE_TYPE_ALREADY_EXISTS`). `PATCH` changes label, active, `requires_approval` and checklist (trimmed, de-duplicated, ≤200 chars, blank lines dropped); every write is audited as `service_type.created` / `service_type.updated` with before/after. Audit records use the code registry's existing style.
- **Gate:** new `require_master_data_or_service` (master-data/system admin or service); the model-review dependency now delegates to it, so both admin surfaces share one rule.
- **Read:** `GET /v1/service-types` is unchanged by default and gains an optional `include_inactive` for the admin screen; `ServiceTypeOut` adds `active` (additive; Android ignores unknown keys).
- **Dashboard:** `/admin/service-types` lists active and inactive types with create and edit forms (label, status, approval flag, checklist), reachable from a new “Service types” nav entry for master-data/system admins; small CSS additions style selects and the checkbox row.
- **Verification:** 7 new tests in `test_admin.py` (create + normalisation, duplicate code, invalid code, role gate on create and patch, audited update, deactivate/list filter, unknown id); full backend 369; scripts 160; OpenAPI 87/108/148 with strict 0/0; registry ops/counts and boundary allow-list updated; dashboard gates; PII clean.

#### T6 — FR-036b model update/publish (DONE 2026-12-13)

- **Backend:** `PATCH /v1/models/{id}` with an allow-list (`name`, `brand`, `family`, `public_description`, `active`, `website_published`); `product_code` is not editable and an attempt returns a 422 from `extra="forbid"`. Blank brand/family/description clear to null; a blank name is rejected. Audited as `model.updated` with before/after.
- **Gate:** `require_master_data_or_service` (same rule as service types).
- **Dashboard:** `/admin/models` lists active and inactive models with edit forms (name, brand, family, public description, status, publish toggle); product code is shown read-only; new “Models” nav entry for master-data/system admins.
- **Verification:** 4 new tests in `test_admin.py` (allow-listed update + audit, product-code rejection, role gate, unknown id); full backend 373; scripts 160; OpenAPI 88/109/149 with strict 0/0; registry ops/counts and boundary allow-list updated; dashboard gates; PII clean.

#### T7 — FR-036c user, role and team administration (DONE 2026-12-13)

- **Backend:** new `iam` router — `GET /v1/users` (search), `POST /v1/users` (idempotent), `PATCH /v1/users/{id}` (name, email, employee code, status, roles, team), `GET /v1/teams`, `POST /v1/teams`, `PATCH /v1/teams/{id}` (name, manager). Roles are replaced as a set and validated against the seeded role table; team membership is one team per user; managers must be active users. Audited as `user.created`/`user.updated`/`team.created`/`team.updated` with before/after.
- **Safety:** gate is `require_system_admin_or_service`; an admin cannot change their own roles or status; suspended users are rejected on their next request because `user_from_token` re-checks status; roles are read from the DB per request, so grants/revocations apply without re-login. Admin-created users default to `active` (decision recorded).
- **Dashboard:** `/admin/users` (create, search-list, per-row edit of name/status/roles/team) and `/admin/teams` (create, rename, manager assignment, member counts); nav separates master-data links from system-admin links.
- **Guard fix:** the new contract hash contained a phone-shaped digit run and failed the PII scan. SHA-256 digests are now masked before pattern matching, with a regression test; no data allowlist was added.
- **Verification:** 8 new tests in `test_admin.py` (list, staff create + audit, duplicate phone, unknown role, update + audit, self-change refusal, suspension invalidates a token, system-admin-only gate, team create/update/validation); full backend 381 (2 extra deprecation warnings come from the pre-existing `Team.created_at` model default); scripts 161; OpenAPI 91/115/156 with strict 0/0; registry ops/counts and boundary allow-list updated; dashboard gates; PII clean.

#### T14 — FR-036d configuration surface (DONE 2026-12-13, Option B)

- **Decision:** env-only. Runtime editing of mandatory fields needs its own validation, versioning and rollback design, and the mandatory-field list is still changing with the field app; a `system_settings` table is deferred beyond R1.1. Recorded as a signed decision in this file.
- **Backend:** `GET /v1/admin/config` (system-admin or service) returns the parsed `mandatory_centre_fields`, the sorted reviewed `notification_template_keys`, `runtime_editable: false` and `source: environment`. Owning service is **MST** because no ADM service exists yet; adding one would break the registry's 9/3 service split.
- **Dashboard:** `/admin/config` shows both lists read-only with an explicit banner that changes require a deployment; system-admin-only nav entry.
- **Limitation:** the BRD acceptance asks for configuration to be "at least readable and versioned" — readable is met; versioning is the deployment configuration history, not an in-app audit trail.
- **Verification:** 2 new tests (settings echoed, master-data admin refused); full backend 383; scripts 161; OpenAPI 92/116/157 with strict 0/0; registry ops/counts and boundary allow-list updated; dashboard gates; PII clean.

#### T8 — FR-030 visit and material reports (DONE 2026-12-13)

- **Governance:** RPT was frozen "catalogue-only, no operational data"; adding reports changes that basis. With explicit approval, RPT moved to contract **1.1.0**, the freeze record to **v1.3** (amendment note included), and the catalogue-only condition was left scoped to the catalogue surface. Exports and catalogue remain planned.
- **Backend:** `app/services/reports.py` + `api/v1/reports.py`. Visits join ticket/centre/address/engineer/service type/equipment/verification; materials join transaction/material/ticket/centre/engineer. Filters per §7, tickets by `created_at` (inclusive dates), materials by transaction `created_at`; rows ≤500 with cursor pagination on `(created_at, id)`; enums validated (`VALIDATION_FAILED`).
- **Scoping:** own rows by default; reporting managers additionally see their managed tickets and team; system/master-data (and inventory for materials) see all; service callers unrestricted. Matches the ticket list scope.
- **Audit:** every call writes `report.viewed` with the filters and row count, committed before the response.
- **Dashboard:** `/reports` with Visits/Materials tabs, date/district/status and date/type/status filters, tabular rows, `Next page` cursor link; `REPORT_VIEW_ROLES` gate and nav entry.
- **Verification:** 5 new tests (row shape + audit, filters/date bounds/unknown enum, actor scoping incl. a foreign ticket, cursor pagination, materials filters); full backend 388; scripts 161; OpenAPI 94/118/161 with strict 0/0; registry ops/counts and boundary edges updated; dashboard gates; PII clean.
- **Outstanding:** PostgreSQL `EXPLAIN`/index review from §7 was not run (SQLite test environment only); recording it as an ops follow-up rather than claiming it.

#### T9 — FR-035 CSV/JSON exports (DONE 2026-12-13)

- **Governance:** exports reuse the operational-reporting scope approved for T8; RPT moved to **1.2.0** and the freeze record to **v1.4**, leaving the catalogue projection as the only planned RPT surface.
- **Backend:** export calls the same report query with `audit_view=False`, a 10,000-row cap and no cursor; CSV is built with `csv.DictWriter` (ISO datetimes, blank nulls). `report.exported` records the filters, row count and row cap and commits before the response.
- **API:** `GET /v1/exports/visits|materials` with the T8 filters plus `format=csv|json`; CSV returns `text/csv` with `Content-Disposition: attachment; filename="<kind>-<from>-<to>.csv"`, JSON returns `{items, row_count, row_cap}`.
- **Dashboard:** `/reports` gains `Download CSV` and `JSON preview` links; new BFF `api/exports/[kind]/route.ts` enforces the report role set, forwards only allow-listed filters, and sets `private, no-store` and `nosniff`.
- **Verification:** 6 new tests (CSV + audit, filter pass-through/empty, actor scoping, JSON preview, row cap via monkeypatch, materials export); full backend 394; scripts 161; OpenAPI 96/120/161 with strict 0/0; registry ops/counts updated; dashboard gates; boundaries/PII clean.

---

## 0. Pending FR inventory

| FR | Gap | Release | Gate / decision | Priority |
|---|---|---|---|---|
| FR-009 | Duplicate match has no **centre-code** signal | R1.1 | None | P1 |
| FR-011 | Address master is linked to centres only, not equipment/visits | R1.1–R1.2 | **DECIDE** link model | P2 |
| FR-013 | Nameplate photo is linked to submission/ticket, not equipment | R1.1 | **DECIDE** link timing | P1 |
| FR-015 | Unknown models are accepted but not flagged/reviewed | R1.1 | None | P1 |
| FR-021 | No submission/failure notices; no push/in-app delivery | R1.1 / R1.2 | FCM credentials for push | P1 (queue) / P2 (push) |
| FR-030 | No visit/material report endpoints or dashboard | R1.2 (S6) | Report field/definition sign-off | P2 |
| FR-031 | No catalogue projection; only `website_published` flag | R3 (S6) | D-06 conditions + ADR-007 | P3 |
| FR-032 | No catalogue sync job/status/retry | R3 (S6) | FR-031; `catalogue_sync_events` is R3 | P3 |
| FR-035 | No visit/inventory export | R1.2 (S6) | FR-030 | P2 |
| FR-036 | Admin configuration is partial (approval rules only) | R1.1–R1.2 | Admin role/scope confirmation | P2 |
| BR-08 | Catalogue privacy has no implementation | R3 | Closes with FR-031/UAT-11 | P3 |
| UAT-05 | Unknown-model review path absent | R1.1 | Closes with FR-015 | P1 |
| UAT-11 | Website privacy absent | R3 | Closes with FR-031 | P3 |

---

## 1. Contract change protocol (applies to every FR)

**API (OpenAPI)**
1. Implement the route + Pydantic schema.
2. `backend/.venv/Scripts/python.exe scripts/check_openapi_contract.py --update` — refreshes `docs/openapi.json`.
3. Update `architecture/api_contract_registry.json` (`implemented_operations`, contract metadata) for the owning service.
4. `backend/.venv/Scripts/python.exe scripts/generate_service_openapi.py --write` — regenerates `contracts/openapi/<svc>.yaml`.
5. Verify: `check_openapi_contract.py --strict`, `check_api_contract_registry.py`, `generate_service_openapi.py --check`.
6. Refresh generated test/API counts with `scripts/update_doc_counts.py --write`.
7. **Frozen contracts:** RPT and the event contracts are marked `frozen` (`architecture/api_contract_registry.json`, `contracts/events/*`). A new RPT operation must be recorded in the contract-freeze record (`docs/build-brds/delta/49_Contract_Freeze_Record_v1.0.md` / `50_Event_Contract_Freeze_Record_v1.0.md`) and the registry version bumped; do not silently regenerate a frozen file.

**Compatibility**
- Additive-first: new request fields are optional, new response fields are additive, paths are new (`/v1/reports`, `/v1/exports`, `/v1/catalogue`, `/v1/admin`).
- Android ignores unknown JSON keys (`ApiClient.kt:28-30`), so additive response fields are safe.
- Never change an existing field type/meaning; a breaking change needs a new path/version and an explicit decision.

**Roles and errors**
- Reuse `require_client` + role sets (`backend/app/api/deps.py:17-33,73`) and `AppError`/problem responses.
- Writes get an `Idempotency-Key` where the existing write routes use one.
- Every read that exposes business data or exports is audited with `audit.record` (`services/audit.py:12-33`).

**Events**
- Event schemas live in `contracts/events/*.schema.json`; the source of truth is the frozen CloudEvents document.
- `catalogue.published` already exists and is **blocked** (`contracts/events/catalogue.published.schema.json:99-104`); FR-031/032 must satisfy its freeze conditions before producing it.
- Producer payload tests follow `backend/tests/test_event_contract_payloads.py`.

**Data**
- Migrations are additive unless an explicit destructive task is approved (see P-01/`0022`).
- Every migration needs up/down/up and `alembic check` evidence.

### 1.1 Contract-delta register (all pending FRs)

| FR | Surface | Change | Compatibility |
|---|---|---|---|
| FR-009 | `POST /v1/centres/match` | Request `centre_code?`; candidate `centre_code` | Additive |
| FR-011 | `POST /v1/equipment`, `POST /v1/tickets` | Request `address_id?`; responses `address_id`, `address` | Additive — **only if Option A is chosen** |
| FR-013 | `POST /v1/equipment`; attachment/equipment schemas | Request `nameplate_attachment_id?`; `AttachmentOut.equipment_id`; `EquipmentOut.nameplate_attachment_id` | Additive |
| FR-015 | `GET /v1/equipment?model_review_state=`; `POST /v1/equipment/{id}/model-review` | New query filter/operation; `EquipmentOut.model_review_state` + review metadata | Additive |
| FR-021a | No API path | New template keys (`submission_received`, `verification_failed`) | Internal |
| FR-021b | `POST/DELETE /v1/notifications/devices`; `GET /v1/notifications`; `POST /v1/notifications/{id}/read` | New **NTF** paths/schemas | Additive |
| FR-030 | `GET /v1/reports/visits`, `GET /v1/reports/materials` | New **RPT** paths/schemas | New |
| FR-031 | `GET /v1/catalogue/models`, `GET /v1/catalogue/models/{product_code}`, `PATCH /v1/models/{id}` | New projection + model update; `catalogue.published` event | New + additive |
| FR-032 | `POST /v1/catalogue/sync`, `GET /v1/catalogue/sync-status` | New **RPT** paths + `catalogue_sync_events` | New |
| FR-035 | `GET /v1/exports/visits`, `GET /v1/exports/materials` | New **RPT** CSV/JSON paths | New |
| FR-036 | `POST/PATCH /v1/service-types`, `GET/POST/PATCH /v1/users`, `GET/POST/PATCH /v1/teams` | New **MST**/**IAM** admin operations | New + additive |
| FR-036d | `GET/PUT /v1/admin/config` (if approved) | Mandatory-field settings | **DECIDE** |

No existing path or field is removed or re-typed by any row above. The only destructive change in this area already happened under P-01 (`0022`).

---

## 2. FR-009 — Duplicate match by centre code

**Gap (verified):** `MatchRequest` has no `centre_code` (`backend/app/api_schemas/centres.py:12-19`); `_score_centre` scores name/phone/PIN/address/distance only (`backend/app/services/matching.py:98-169`). UC-09 explicitly claims centre-code scoring (`docs/brd-use-case-flow.html:1547`).

**Acceptance:** an optional extracted/entered centre code takes part in matching; an exact code is returned as a strong candidate with an explainable reason; no match can silently merge/overwrite.

### FR-009-BE
- Add `centre_code: str | None` to `MatchRequest`; normalise with the same trim/casefold rules used for location lookup (`services/inventory.py:73-75` `_clean`, `:168-174` `find_location`).
- In `_score_centre`, add an exact-code signal: exact trimmed/casefold match → score `max(score, 0.95)` and reason `"exact centre code"`; a conflicting code must not suppress other signals.
- Add `centre_code` to each candidate in `find_candidates` (`matching.py:172-202`).
- Keep the threshold from `Settings.match_threshold` (`config.py:223`).
- Tests: `backend/tests/test_matching.py` — exact code, code + different name, unknown code, case/space normalisation.

### FR-009-CONTRACT
- `POST /v1/centres/match` request: `centre_code?: string` (optional, max 60).
- Response candidate: `centre_code: string | null`.
- Additive only; OpenAPI path unchanged; owning service **MST** (`contracts/openapi/mst.yaml`).
- No event change.

### FR-009-WEB
- `dashboard/domain/types.ts:166-178` — add `centre_code` to `MatchCandidate`.
- Submission review duplicate panel: show the centre code beside name/address; no new page.
- Dashboard test: type/fixture rendering test (vitest) if the candidate panel has a component test.

### FR-009-MOB
- `android/.../data/FieldModels.kt:136-143` — add `centreCode` to `MatchRequest`.
- `MatchCandidate` (`:145-153`) — add `centreCode`; `CentreReviewScreen.kt:471-494` — display it.
- `CentreDraftViewModel` passes the extracted draft `centre_code` into the match request.
- Test: `CentreDraftViewModel`/form unit test for the request payload; `assembleDebug`.

### FR-009-DATA
- None (no schema change).

### FR-009-DONE
- Backend test + contract strict + Android unit test + dashboard build; UC-09 main step now matches the code.

---

## 3. FR-011 — Address master linked to centre/equipment/visit

**Gap (verified):** `Address` exists (`db/models/master.py:45-73`), but only `Centre.address_id` links it (`:90`). Equipment has `centre_id` only (`:235-252`); tickets have `centre_id`/`equipment_id` and GPS fields (`db/models/service.py:61-123`) but no address FK.

**DECIDE — link model:**
- **Option A (recommended):** add nullable `address_id` to `equipment` and `tickets`; default it to the centre's address on create, allow an explicit override. Explicit, queryable, matches the BRD wording.
- **Option B:** keep the address centre-owned and expose it through the centre relationship on equipment/ticket responses; no schema change. This satisfies reuse but not an independent equipment/visit link.

**Acceptance (Option A):** every equipment/visit resolves an address (explicit or centre default); the address master remains reusable; no duplicate address rows for the same centre.

### FR-011-BE
- Migration: add `equipment.address_id` and `tickets.address_id` nullable FKs to `addresses.id` (`ondelete="SET NULL"`).
- `masters.create_equipment` (`services/masters.py:152-231`) — if `address_id` omitted, set `centre.address_id`.
- `tickets.create_ticket` (`services/tickets.py:336-454`) — same default.
- Serializers: include `address_id` and a nested address (reuse the centre address shape) in `EquipmentOut`/`TicketOut`.
- Validate the address exists; reject an unknown `address_id` with a 422 field error.
- Tests: default resolution, explicit override, missing address → 422.

### FR-011-CONTRACT
- `EquipmentCreate.address_id?: UUID`; `EquipmentOut.address_id: UUID | null` + `address`.
- `TicketCreate.address_id?: UUID`; `TicketOut.address_id: UUID | null` + `address`.
- Additive; owning services **MST** and **TKT**; OpenAPI snapshot/contracts.
- No event change (equipment.created/centre events already exist).

### FR-011-WEB
- Equipment/ticket detail pages: show the resolved address; no editor in R1.1 (use the centre-address flow).
- `dashboard/domain/types.ts` — add the fields to the ticket/equipment types (equipment types are currently absent; add the type where the equipment panel is introduced).

### FR-011-MOB
- No new field in the field flow in R1.1: the backend defaults to the centre address.
- `EquipmentOut`/`TicketOut` may add `address`; Android ignores unknown keys until used.
- Regression: equipment/ticket screens still build and render.

### FR-011-DATA
- Migration `0023+`; backfill existing equipment/tickets from their centre address; no orphan rows.
- Data check: every equipment/ticket with a centre has an address after backfill.

### FR-011-DONE
- Migration up/down/up, backfill count, contract strict, backend tests, dashboard build.

---

## 4. FR-013 — Nameplate photo linked to equipment

**Gap (verified):** `Attachment` links only `submission_id`/`ticket_id` (`db/models/intake.py:68-80`); there is no `equipment_id`. The mobile nameplate flow uploads to the submission (`EquipmentDraftViewModel.kt:77-85`) and discards the returned attachment id after the warning check.

**DECIDE — link timing:** link at equipment creation via `nameplate_attachment_id` (recommended; the photo exists before the equipment row) vs a separate `POST /v1/equipment/{id}/attachments` after creation.

**Acceptance:** a serial/nameplate photo is retrievable from the equipment record and remains linked to its submission/ticket evidence; the binary stays content-addressed.

### FR-013-BE
- Migration: add `attachments.equipment_id` nullable FK to `equipment.id`.
- `EquipmentCreate` gains `nameplate_attachment_id: UUID | None`.
- `masters.create_equipment`: validate the attachment exists, has `kind=SERIAL_PHOTO`, and belongs to the same actor's submission; set `attachment.equipment_id` in the same transaction.
- `AttachmentOut` gains `equipment_id`; `EquipmentOut` gains `nameplate_attachment_id` (or `attachments` if the product prefers a list).
- Audit `equipment.nameplate_linked`.
- Tests: valid link, wrong kind, another user's attachment, missing attachment.

### FR-013-CONTRACT
- `POST /v1/equipment` body: `nameplate_attachment_id?: UUID`.
- `AttachmentOut`: `equipment_id?: UUID | null`.
- `EquipmentOut`: `nameplate_attachment_id?: UUID | null`.
- Additive; **MST** (+ shared attachment schema in **SUB**); OpenAPI/contracts.
- No event change.

### FR-013-WEB
- Equipment detail: show the nameplate photo via the existing attachment proxy (`dashboard/app/api/attachments/[id]/route.ts`).
- Ticket/equipment panels link to the attachment.

### FR-013-MOB
- `EquipmentDraft` (`EquipmentDraftViewModel.kt:16-26`) stores the uploaded `AttachmentOut.id`.
- `EquipmentForm.toRequest` (`ui/equipment/ServiceScreens.kt:34`) sends it as `nameplate_attachment_id`.
- `FieldApi.createEquipment`/`EquipmentCreate` add the field.
- Test: draft retains the id; request payload includes it.

### FR-013-DATA
- Migration `0023+`; existing serial photos remain submission-linked (nullable equipment_id); no destructive rewrite.

### FR-013-DONE
- Mobile create → API link → equipment detail shows the photo; migration/contract/backend/Android tests.

---

## 5. FR-015 — Unknown model review flag

**Gap (verified):** `create_equipment` accepts `model_text` when `model_id` is absent (`services/masters.py:177-231`) but stores no review state; there is no review queue (`grep` for `needs_review|review_flag|unknown_model` → none). UAT-05 claims “unmatched routed for review”.

**Acceptance:** an equipment created with free-text model is marked `pending`; a master-data admin can link it to a model or reject the text; the field app shows the pending state; the queue is filterable.

### FR-015-BE
- Add `equipment.model_review_state` enum/string: `not_required|pending|approved|rejected` (default `not_required`), plus `model_review_note`, `model_reviewed_by`, `model_reviewed_at`.
- Set `pending` when `model_id` is null and `model_text` is present; `not_required` when a model id is supplied.
- `GET /v1/equipment` gains `model_review_state` filter (`api/v1/masters.py:75-93` + `services/masters.py:234-...`).
- New `POST /v1/equipment/{equipment_id}/model-review` (master_data_admin/system/service): body `{decision: "link"|"approve_text"|"reject", model_id?: UUID, note?: str}`; on link, set `model_id`; audit `equipment.model_reviewed`.
- Tests: pending on manual text, link clears pending, approve/reject, role gate, list filter.

### FR-015-CONTRACT
- `EquipmentOut`: `model_review_state` + review metadata.
- `GET /v1/equipment?model_review_state=pending`.
- New operation `POST /v1/equipment/{id}/model-review`.
- Additive; **MST**; OpenAPI/contracts.

### FR-015-WEB
- New `/equipment/review` page (master_data_admin/system_admin): queue, search, link model, approve text, reject with note.
- Add to `NavLinks` for internal roles; role gate with `requireRole`.
- Show the state on ticket/equipment panels.

### FR-015-MOB
- `EquipmentOut` adds `model_review_state`; show a “Model pending review” badge on equipment detail.
- No field-user review action (manager/master-data action).
- Test: badge renders for `pending`; no behavior change for `not_required`.

### FR-015-DATA
- Migration `0023+`; existing equipment with `model_id` null and `model_text` not null → backfill `pending`; otherwise `not_required`.
- Data check: count pending rows after backfill.

### FR-015-DONE
- Queue works end-to-end; UAT-05 updated; migration/contract/tests.

---

## 6. FR-021 — Notification coverage and delivery

**Gap (verified):** `notifications.enqueue` exists (`services/notifications.py:51-82`) and ticket/centre decision notices are queued (`services/tickets.py:430-451,545-581`; `services/centres.py:855-858`), but:
- `services/submissions.py:73-157` enqueues nothing on submission creation;
- verification failures are audited/evented (`services/verification.py:431-455`) but not notified;
- dispatch requires a provider (`notifications.py:216`) and there is no push or in-app read surface.

**Scope split:**
- **FR-021a (R1.1):** enqueue coverage for submission received and verification failed; templates; tests. No contract change beyond template keys.
- **FR-021b (R1.2):** push/in-app delivery: device tokens, read state, Android FCM, dashboard notification centre. Provider/FCM credentials external.

**Acceptance (a):** every business event in the BRD list has a registered, dispatchable template and an outbox row; every enqueued key is dispatchable (R-06 guard).
**Acceptance (b):** a signed-in user can list/read their notifications; the Android app registers a push token and deep-links to the ticket/proposal.

### FR-021-BE
- Add templates `submission_received` and `verification_failed` to the registry (`integrations/notifications/templates.py`) and enqueue:
  - `services/submissions.py:create` → visitor `submission_received`.
  - `services/verification.py:verify` failure path → visitor/manager `verification_failed`.
- Do not put the code/plaintext in the payload; use the existing code-scoped outbox pattern (`notifications.py:68-79`).
- For 021b: `device_tokens` and `notification_reads` tables; `POST /v1/notifications/devices`, `DELETE /v1/notifications/devices/{id}`, `GET /v1/notifications`, `POST /v1/notifications/{id}/read`; dispatch fan-out to FCM + in-app.
- Tests: coverage test proves every template is dispatchable; submission/failure rows; device registration/read scoping.

### FR-021-CONTRACT
- 021a: no new API path; new template keys are internal; if a payload shape is exposed, keep it additive.
- 021b: new **NTF** paths/schemas: `DeviceTokenIn`, `NotificationOut`, `NotificationList`; OpenAPI/contracts; additive.
- Events: reuse `notification.requested` / `notification.delivery_result` (`contracts/events/*.schema.json`); no new event.

### FR-021-WEB
- 021a: no UI (queue only).
- 021b: notification bell/list in `Sidebar`/a `/notifications` page; unread count; mark-read action; role-scoped to the session user. BFF uses `apiGet`/`apiPost`.

### FR-021-MOB
- 021a: no mobile change (messages are queued; delivery is later).
- 021b: add FCM (dependency + `google-services.json`), token registration after login, notification permission/channel, deep links to ticket/proposal, in-app list. Tests: token registration mocked; deep-link routing unit test.

### FR-021-DATA
- 021a: none.
- 021b: migration for `device_tokens`/`notification_reads`; retention and delete-on-logout policy.

### FR-021-DONE
- 021a: coverage/dispatch tests + no plaintext code in outbox.
- 021b: device registration + push receipt + read state; external FCM credentials recorded.

---

## 7. FR-030 — Visit and material reports

**Gap (verified):** no `/v1/reports` path in `docs/openapi.json`; RPT has no implemented operations (`architecture/api_contract_registry.json` → `services.RPT.implemented_operations: []`); its contract is frozen with an empty `paths` map (`contracts/openapi/rpt.yaml`). Existing lists only filter status/centre (`services/tickets.py:457-495`) or status/ticket/material (`services/inventory.py:962-992`).

**Release:** R1.2 / S6. The async `report_jobs` table is R2 (`architecture/table_ownership.json` planned tables); R1.2 can be synchronous with a hard row cap.

**Acceptance:** managers/master-data can filter visits and materials by the BRD dimensions; field users see only their own/team rows; results are paginated and auditable; the dashboard renders them.

### FR-030-BE
- New RPT module (`backend/app/services/reports.py`) and router (`api/v1/reports.py`), registered in `main.py`.
- `GET /v1/reports/visits` filters: `date_from`, `date_to`, `district`, `centre_id`, `engineer_id`, `model_id`, `service_type_id`, `status`, `approval_state`, `limit`, `cursor`.
- `GET /v1/reports/materials` filters: `date_from`, `date_to`, `centre_id`, `engineer_id`, `material_id`, `transaction_type`, `status`, `limit`, `cursor`.
- Reuse `pagination.encode_cursor/decode_cursor` (`services/pagination.py:10-22`) and the scoping pattern from `tickets._scope`.
- Response rows: visit = ticket code/status/approval, centre + district, engineer, service type, model/equipment serial, created/completed, verification; material = ticket, material code/name, type/quantity/unit, status, centre, engineer, approved_at.
- Audit `report.viewed` with the filters and row count.
- Add/verify indexes for the filter columns; run `EXPLAIN` on PostgreSQL for the two main queries.

### FR-030-CONTRACT
- New paths **RPT**: `GET /v1/reports/visits`, `GET /v1/reports/materials`.
- New schemas `VisitReportRow`, `MaterialReportRow`, `VisitReportPage`, `MaterialReportPage`.
- Update `architecture/api_contract_registry.json` (`RPT.implemented_operations`), regenerate `contracts/openapi/rpt.yaml` and `docs/openapi.json`.
- No event; `report.generated` is the service-report event, not this report.

### FR-030-WEB
- New `/reports` page with Visits/Materials tabs, filter form, paginated table, CSV link.
- `NavLinks.tsx:6-12` — add Reports for internal roles.
- `requireRole(APPROVER_ROLES)` (materials also inventory/system).
- `dashboard/domain/types.ts` — report row/page types; `apiGet` calls.
- Test: filter serialization unit test; build/typecheck.

### FR-030-MOB
- **No mobile screen in R1.1/R1.2**: reports are a manager/web surface; field users already have My Tickets.
- If product wants a field summary later, add a read-only “My summary” using `engineer_id=self`; do not expose other engineers.

### FR-030-DATA
- No new table for R1.2 (synchronous). `report_jobs`/`export_jobs` remain R2.
- Migration only if indexes are missing.

### FR-030-DONE
- `test_reports.py` (filters, scoping, pagination, empty), OpenAPI/contract checks, dashboard build, query plans.

---

## 8. FR-031 — Catalogue projection and publication

**Gap (verified):** `EquipmentModel.website_published` exists (`db/models/master.py:232`) and is serialized (`services/masters.py:51`), but there is no catalogue endpoint and no update route for the flag (`api/v1/masters.py:42-73` has GET/POST only). BR-08/UAT-11 have no implementation.

**Gate:** D-06 conditions and ADR-007; the frozen `catalogue.published` event is currently `x-anita-status: blocked` (`contracts/events/catalogue.published.schema.json:99-104`).

**Acceptance:** only an explicit allow-list of model fields is exposed; unpublished/inactive/internal rows never appear; a website consumer can read a versioned projection; publishing emits the frozen event once conditions are met.

### FR-031-BE
- Add `GET /v1/catalogue/models` (service-key/bearer; **not** anonymous) returning:
  `product_code`, `name`, `brand`, `family`, `public_description`, `catalogue_version`.
  Exclude internal ids, timestamps, `active`, `website_published`, and all operational/PII fields.
- `GET /v1/catalogue/models/{product_code}` for one product.
- Add `PATCH /v1/models/{model_id}` (master_data_admin/system/website? — **DECIDE**) for `website_published`/`active`/`public_description`; audit.
- Compute `catalogue_version` deterministically from the published set (e.g., SHA-256 of sorted `(product_code, updated_at)`); no timestamps in the payload beyond `occurred_at`.
- Tests: private fields never exported; unpublished/inactive excluded; version stability; empty catalogue.

### FR-031-CONTRACT
- New **RPT** paths/schemas: `CatalogueProductOut`, `CatalogueList`.
- `PATCH /v1/models/{model_id}` is **MST** (additive) and is shared with FR-036.
- Event: `catalogue.published` data fields already frozen (`product_code`, `catalogue_version`, `product_count`, `published_by`, `occurred_at`); producer RPT; no new event schema.
- Update RPT contract/registry; keep the event blocked until D-06/ADR-007 evidence.

### FR-031-WEB
- New `/catalogue` page for `website_admin`/`system_admin`: model list, publish toggle, public-description edit, preview of the public projection, publish action.
- `NavLinks` — add Catalogue for those roles; `requireRole`.
- Show the catalogue version and last published time.

### FR-031-MOB
- No mobile change: the field app uses the internal `/v1/models` search, not the public catalogue.
- Regression: model search still lists active models only.

### FR-031-DATA
- No new table (models already carry the flag); if a publication audit trail is needed, use `audit_log` (no schema change).
- `catalogue_sync_events` is FR-032 (R3), not this task.

### FR-031-DONE
- UAT-11 passes; private-field negative tests; event payload test; contract/registry checks.

---

## 9. FR-032 — Catalogue sync status and retry

**Gap (verified):** `catalogue_sync_events` is a **planned R3 table** (`architecture/table_ownership.json` planned tables), with no model, route, job or event producer. The RPT contract has no catalogue paths.

**Gate:** FR-031; R3; D-06/ADR-007.

**Acceptance:** a sync run records start/end/status/count/error; the dashboard shows last success/error; a failed run can be retried; a successful run emits `catalogue.published`.

### FR-032-BE
- New `catalogue_sync_events` model + migration: id, catalogue_version, status (`running|succeeded|failed`), product_count, error, started_at, completed_at, actor_user_id, created_at.
- `POST /v1/catalogue/sync` (website_admin/system/service) creates a run, builds the projection, records the result; retry uses the last failed version.
- `GET /v1/catalogue/sync-status` returns last run + recent failures.
- Emit `catalogue.published` only on success and only when the freeze conditions are met; audit `catalogue.synced`.
- Tests: success/failure/retry, event once per success, role gate.

### FR-032-CONTRACT
- New **RPT** paths: `POST /v1/catalogue/sync`, `GET /v1/catalogue/sync-status`; `CatalogueSyncOut`.
- New table in `architecture/table_ownership.json`; migration.
- Event `catalogue.published` (frozen); update producer registry.

### FR-032-WEB
- `/catalogue/sync` panel or section on `/catalogue`: last run, status, count, error, retry button.
- `requireRole(["website_admin","system_admin"])`.

### FR-032-MOB
- No mobile change.

### FR-032-DATA
- Migration for `catalogue_sync_events`; retention policy for run history.

### FR-032-DONE
- Sync/retry evidence, event payload test, contract/registry, ownership check.

---

## 10. FR-035 — Visit and inventory exports

**Gap (verified):** no export route for visits/materials. The only CSV precedent is the commercial finance handoff (`api/v1/commercial.py:654-703`; `services/commercial.py:2495,2637`; BFF proxy `dashboard/app/api/commercial/finance-export/route.ts:14-52`).

**Dependency:** FR-030 filters/rows.

**Acceptance:** the same filtered report can be downloaded as CSV with the applied filters recorded; row limits and role scoping apply; the download is audited.

### FR-035-BE
- `GET /v1/exports/visits` and `GET /v1/exports/materials` with the FR-030 filters + `format=csv` (and optional `json` preview).
- Reuse the report query/service; stream or build CSV with a hard row cap (mirror `FINANCE_EXPORT_ROW_LIMIT = 10_000`, `services/commercial.py:2428`).
- Response: `text/csv`, `Content-Disposition: attachment; filename="visits-<from>-<to>.csv"`.
- Audit `report.exported` with filters/row count; commit before returning the file.
- Tests: CSV header/rows, filter pass-through, cap, role scoping, audit.

### FR-035-CONTRACT
- New **RPT** paths: `GET /v1/exports/visits`, `GET /v1/exports/materials`; `format=csv|json`.
- OpenAPI documents `text/csv`; RPT contract/registry.
- No event.

### FR-035-WEB
- Export buttons on `/reports` (CSV/JSON) linking to a BFF proxy.
- New `dashboard/app/api/exports/[kind]/route.ts` modeled on the finance-export proxy: check session/role, forward only allow-listed filters, stream the file, set `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`.
- Test: query allow-list unit test.

### FR-035-MOB
- No mobile change; exports are a web/manager function. If field sharing is later required, use the OS share sheet with a signed link, not a new public endpoint.

### FR-035-DATA
- No new table for R1.2; `export_jobs` remains R2.

### FR-035-DONE
- Export CSV matches the on-screen report; audit row present; role/cap tests; BFF security headers.

---

## 11. FR-036 — Admin configuration

**Gap (verified):**
- Approval rules already have CRUD (`api/v1/commercial.py:763-814`).
- Service types are **GET-only** (`api/v1/masters.py:34-40`); the model has `label/active/requires_approval/checklist` (`db/models/service.py:39-55`).
- Models are GET/POST only (`api/v1/masters.py:42-73`); no update/publish.
- Users have resolve/register/GET only (`api/v1/identity.py:23-66`); roles/teams/manager exist in the DB (`db/models/identity.py:25-116`) but are CLI/OIDC-driven (`cli.py:87-88`).
- Mandatory fields are an env setting (`config.py:225-245`; `.env.example:153`), not runtime-admin editable.
- Notification templates are a code registry (`integrations/notifications/templates.py`).

**Acceptance:** an authorised admin can configure service types, model publication/description, approval rules (already), users/roles/team-manager mapping; mandatory fields/templates are at least readable and versioned; every change is audited.

### FR-036-BE (split)
- **036a Service types:** `POST /v1/service-types`, `PATCH /v1/service-types/{id}` (master_data_admin/system/service); validate code uniqueness; audit; keep `GET`.
- **036b Models:** `PATCH /v1/models/{id}` (shared with FR-031).
- **036c Users/teams:** `GET/POST /v1/users`, `PATCH /v1/users/{id}` (`status`, `roles`, `team_id`), `GET/POST /v1/teams`, `PATCH /v1/teams/{id}` (`manager_user_id`); system_admin only; no self-escalation; audit before/after.
- **036d Mandatory fields/templates:** **DECIDE** — either a `system_settings` table (allow-listed keys, versioned, audited) or keep env + expose `GET /v1/admin/config` read-only. Templates stay code-registry unless `notification_templates` (R1.1 planned) is pulled in.

### FR-036-CONTRACT
- **MST:** service-type create/update; model update (with FR-031).
- **IAM:** user/team create/update, team manager; additive schemas.
- **ADM/CTL:** config read/write if 036d is approved.
- Update OpenAPI, registry, generated contracts, and the role matrix.

### FR-036-WEB
- `/admin/service-types` (list/create/edit), `/admin/models` (publish/description), `/admin/users` (create/activate/suspend/roles/team), `/admin/teams` (manager), `/admin/config` (mandatory fields read/edit if approved).
- `requireRole(["system_admin"])`; service types may also allow master_data_admin.
- Server actions use `apiPost`/`apiPatch` with idempotency keys.

### FR-036-MOB
- No admin UI on mobile.
- The app already reads `/v1/service-types` and `/v1/models`; after an admin change, a refresh picks it up. No client change required.
- Regression: service-type/model lists still decode with additive fields.

### FR-036-DATA
- 036a/b/c use existing tables.
- 036d `system_settings` is a **new table** if approved; otherwise no schema change and the limitation is documented.

### FR-036-DONE
- `test_admin.py` (role gates, validation, audit), OpenAPI/contracts, dashboard build, no mobile regression.

---

## 12. Cross-cutting production-completion tasks (not new FRs)

These are business-delivery gaps recorded by the audit, mapped to existing FRs and the P-list:

| Item | Why it matters | Existing FR | External / task |
|---|---|---|---|
| Owner-code delivery by SMS/push | Codes are currently returned in the app (`verification_expose_code=true`, `config.py:175`) | FR-027 | P-16 / I-01 (PD-11) |
| Contact verification switch | `contact_verification_required=false` (`config.py:170`) | FR-029/FR-021 delivery trust | P-02 |
| Brochure/thank-you delivery | Queued, no real channel | FR-029 | P-15/P-16 |
| Email quotation delivery | `DELIVERY_PROVIDER_PENDING` (`commercial.py:2248`) | FR-021 (adjacent) | P-15 |
| Commercial event publication | `commercial_events_enabled=false` (`config.py:200`) | FR-021/COM | P-06/P-14 |
| Real master data/reconciliation | No extract; barcode remediation not run | FR-006/FR-012/FR-024 | P-03/P-18/P-19 |

---

## 13. Recommended execution order

1. **T1 — FR-013** — smallest closure; links existing evidence to equipment.
2. **T2 — FR-009** — small matching/contract change; closes UC-09.
3. **T3 — FR-015** — new review state/queue; closes UAT-05.
4. **T4 — FR-021a** — submission/failure outbox coverage; no external dependency.
5. **T5 → T6 → T7 → T14 — FR-036a/b/c/d** — service-type CRUD, model update (unblocks T11), user/team/role admin, mandatory-field configuration. Sequential: shared admin/IAM/MST surfaces.
6. **T8 — FR-030** — reports backend + dashboard.
7. **T9 — FR-035** — exports (depends on T8).
8. **T10 — FR-011** — address links after the DECIDE on Option A/B; if Option A is chosen, move it ahead of T8 so report columns are not reworked twice.
9. **T11 — FR-031** — catalogue projection after D-06/ADR-007 evidence.
10. **T12 — FR-032** — catalogue sync after T11 (R3).
11. **T13 — FR-021b** — push/in-app after FCM credentials and tokens; external dependency, so last.

**T-ID mapping:** the status table above is the execution view of this order; every FR above maps to one or two standalone tasks.
**Parallelisable:** T8 backend vs dashboard; T11 backend vs website consumer.
**Do not parallelise:** T1/T3 (both touch `services/masters.py` and the equipment schemas); T11 → T12; T8 → T9; T6 → T11.

## 14. Open decisions (must be signed before coding)

1. **FR-011:** Option A (nullable address FK on equipment/tickets) or Option B (derive through centre).
2. **FR-013:** link at equipment creation via `nameplate_attachment_id` (recommended) vs a later attachment endpoint.
3. **FR-030:** exact report columns, date basis (created vs completed vs approved) and district source (centre address).
4. **FR-031:** who may toggle `website_published`; the public projection field list and whether the website consumes it with a service key or a signed export.
5. **FR-036:** runtime-editable mandatory fields via `system_settings` vs env-only; who may edit service types and users.
6. **FR-021b:** push provider (FCM) ownership/credentials; in-app retention/read model.

## 15. Definition of done for this backlog

A task is done only when:
- its backend tests, migration up/down/up and `alembic check` pass;
- `check_openapi_contract.py --strict`, `check_api_contract_registry.py`, `generate_service_openapi.py --check` pass;
- the dashboard typecheck/lint/vitest/build pass;
- Android unit tests/build pass (when touched);
- the mapped UAT scenario is executed and recorded; and
- `TASK_STATUS.md` and the generated counts are updated.
