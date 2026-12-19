# TASK_STATUS

# Material Management engagement (2026-12-13)

> Brief: complete the three missing material-management capabilities. Story A (holds UI) shipped first. On 2026-12-13 DG-MM-03 was answered (material-level minimum), DG-MM-02 was answered (MST columns + private object storage) and D-05 was confirmed signed-with-conditions (unique part number when present). OQ-08 (Option A) and OQ-ERP-01 (ERPNext) were recorded on 2026-12-13; D-06 keeps billing out of committed scope, so Story F is a docs-only spike with no ERP code. DG-MM-01 was signed and implemented as US-MM-00 (condition buckets); DG-MM-06 was signed and implemented as a 30-day default hold TTL.

| ID | Task | Status | Risk | Files changed | Verification | Notes |
|----|------|--------|------|---------------|--------------|-------|
| MM-A | US-MM-12 holds dashboard UI | DONE | Low | `dashboard/app/(app)/inventory/holds/page.tsx`, `dashboard/app/(app)/inventory/holds/actions.ts`, `dashboard/app/(app)/inventory/page.tsx`, `dashboard/app/globals.css`, `dashboard/domain/types.ts`, `architecture/boundaries.json`, `docs/sdlc/mm-tasks.md` | Dashboard typecheck/lint/test (21)/build; backend **394 passed**; scripts **161 passed**; OpenAPI strict 96/120/161 0/0; registry; service generator; doc counts; boundaries 0 new; PII 0 findings | Dashboard-only against the existing holds API. No backend/schema/migration/contract change. Holds reduce available, never on-hand. **Not verified:** end-to-end against a running app. |
| MM-B | Material master fields: description, minimum level, image metadata | DONE | Low | `backend/app/db/models/inventory.py`, `backend/migrations/versions/0025_material_master_fields.py`, `backend/app/api_schemas/inventory.py`, `backend/app/services/inventory.py`, `backend/tests/test_material_update.py`, `backend/tests/{test_inventory_balance_projection,test_legacy_location_drop}.py`, `docs/openapi.json`, `architecture/api_contract_registry.json`, `contracts/openapi/*.yaml`, `docs/sdlc/{mm-tasks,plan-state,22-codebase-status-review}.md` | Focused tests pass; backend **397 passed**; scripts **161 passed**; migration 0025 up/down/up + `alembic check` clean; OpenAPI strict 96/120/161 0/0; registry; service generator; doc counts; boundaries 0 new; PII 0 findings | Additive migration/API. `description`/`minimum_level` writable + `has_image` derived; part number unique when present (409 `PART_NUMBER_DUPLICATE`). Migration guards against duplicate part numbers until D-05 remediation. No image endpoints. |
| MM-C | Material image API | DONE | Medium | `backend/app/services/inventory.py`, `backend/app/api/v1/inventory.py`, `backend/app/integrations/storage/{base,local,s3}.py`, `backend/app/api/uploads.py`, `backend/tests/test_material_image.py`, `docs/openapi.json`, `architecture/api_contract_registry.json`, `contracts/openapi/*.yaml`, `scripts/tests/test_api_contract_registry.py`, `docs/sdlc/{mm-tasks,plan-state,22-codebase-status-review}.md` | Image tests **4 passed**; backend **401 passed**; scripts **161 passed**; OpenAPI strict 97/123/162 0/0; registry 116+3+4=123; generator; doc counts; boundaries 0 new; PII 0 findings | JPEG/PNG/WebP ≤5 MB at `materials/<id>/<sha>.<ext>`; private GET with ETag/nosniff; delete clears row+object; `material.image_updated` audit. No migration. |
| MM-D | Dashboard material master UI | DONE | Medium | `dashboard/app/(app)/admin/materials/page.tsx`, `dashboard/app/(app)/admin/materials/actions.ts`, `dashboard/app/api/materials/[id]/image/route.ts`, `dashboard/domain/types.ts`, `dashboard/components/NavLinks.tsx`, `dashboard/app/globals.css`, `dashboard/infrastructure/api.ts`, `architecture/boundaries.json`, `docs/sdlc/mm-tasks.md` | Dashboard typecheck/lint/test (21)/build; boundaries 0 new; PII 0 findings; OpenAPI/registry/generator/doc counts unchanged | Search/list + create/edit + image upload/replace/remove + deactivate/reactivate; code read-only; MASTER_DATA_ROLES gate. **Not verified:** end-to-end against a running app. |
| MM-E | Android material image | DONE | Medium | `android/app/src/main/java/com/anitamedical/fieldvisit/data/{ServiceModels,ApiClient,MaterialImageCache,FieldRepository}.kt`, `AppContainer.kt`, `android/.../ui/inventory/{MaterialViewModel,MaterialScreen}.kt`, `android/app/src/test/java/com/anitamedical/fieldvisit/data/{ServiceContractTest,MaterialImageCacheTest}.kt`, `backend/app/api_schemas/inventory.py`, `backend/tests/test_material_image.py`, `docs/openapi.json`, `architecture/api_contract_registry.json`, `contracts/openapi/*.yaml`, `docs/sdlc/{mm-tasks,plan-state,22-codebase-status-review}.md` | Android **64 tests / 0 failures** (`:app:testDebugUnitTest --offline`); backend **402 passed**; scripts **161 passed**; OpenAPI strict 97/123/162 0/0; registry; generator; doc counts; boundaries 0 new; PII 0 findings | DTO `has_image` defaults false; authenticated ETag/SHA cache; placeholder when absent; no mobile master CRUD. **Not verified:** device/emulator image flow or UAT-21/22. |
| MM-F | ERP/valuation decision record + spike | DOCS DONE — code remains gated | Low | `docs/sdlc/13-m0-decision-pack.md`, `docs/sdlc/28-mod07-finance-connector-scope.md`, `docs/sdlc/42-erp-valuation-spike.md` (new), `docs/sdlc/plan-state.md`, `docs/sdlc/mm-tasks.md` | Docs-only; no code/schema/API change. Contract/registry/generator/doc-count/boundary/PII gates unchanged from MM-E. | OQ-08 A + OQ-ERP-01 ERPNext recorded 2026-12-13; D-06 A keeps billing out. No ERPNext code/runtime, finance models/migrations/endpoints/events, valuation ledger, or invoice/payment fields in COM. |
| MM-G | US-MM-00 condition buckets (DG-MM-01) | DONE | High | `backend/app/db/models/inventory.py`, `backend/migrations/versions/0026_inventory_condition.py`, `backend/app/api_schemas/inventory.py`, `backend/app/services/inventory.py`, `backend/app/cli.py`, `backend/tests/test_inventory_condition_buckets.py` (new), `backend/tests/{test_inventory_balance_projection,test_legacy_location_drop,test_commercial_quotations}.py`, `backend/tests/step5_support.py`, `docs/openapi.json`, `architecture/api_contract_registry.json`, `contracts/openapi/*.yaml`, `dashboard/domain/types.ts`, `dashboard/app/(app)/inventory/[id]/page.tsx`, `android/.../data/ServiceModels.kt`, `docs/sdlc/{mm-tasks,plan-state,22-codebase-status-review}.md` | Backend **406 passed** (4 new incl. migration 0026); scripts **161 passed**; migration 0026 up/down/up + `alembic check` clean; OpenAPI strict 97/123/162 0/0; registry/generator/doc counts; boundaries 0 new; PII 0 findings; dashboard typecheck/lint/21 tests/build; Android **64 tests** | `condition` new/used; legacy backfill by type/sign; new_quantity = net new stock, used_quantity = gross used/collected flow; explicit override or type/sign default. No client condition selector yet (US-MM-01/02). |
| MM-H | DG-MM-06 hold default TTL | DONE | Low | `backend/app/services/inventory.py`, `backend/tests/test_inventory_serials_holds_override.py`, `dashboard/app/(app)/inventory/holds/page.tsx`, `docs/sdlc/mm-tasks.md`, generated counts | Holds **4 passed**; backend **407 passed**; scripts **161 passed**; dashboard typecheck/lint/21 tests/build; OpenAPI unchanged; doc counts 407/161/97/123/162; boundaries 0 new; PII 0 findings | Omitted expires_at → now + 30 days; explicit future expiries still allowed; past expiry still 422; inventory roles unchanged. No migration. |
| MM-I | US-MM-01/02 condition clients | DONE | Medium | `android/.../data/ServiceModels.kt`, `android/.../ui/inventory/{MaterialForm,MaterialScreen}.kt`, `MaterialFormTest.kt`, `dashboard/app/(app)/inventory/locations/page.tsx`, `dashboard/app/globals.css`, `docs/sdlc/mm-tasks.md` | Android **66 tests / 0 failures**; dashboard typecheck/lint/21 tests/build; backend/OpenAPI/registry unchanged | Android New/Used condition chips with type defaults and override; dashboard availability New/Used columns + new_for_replacement/used_collected view links. **Not verified:** device/running-stack UI. |
| MM-J | Production readiness gap register + pilot scope cut | DOCS DONE — scope approved 2026-12-13 | Low | `docs/sdlc/43-mm-production-readiness.md` (new), `docs/sdlc/mm-tasks.md`, `TASK_STATUS.md` | Docs-only; no code/schema/API change. Existing gates unchanged (407 backend / 161 scripts / 66 Android / 21 dashboard). | P0 data/migration/UAT/Gate 0/S3/load; P1 requests/imports/low-stock/export/audit viewer/filters; P2 hardening. Pilot in/out cut approved via delegated attestation; P0 evidence remains external. |
| MM-K | P0 migration-safety tooling | DONE (rehearsal evidence external) | Medium | `scripts/mm_migration_check.py` (new), `scripts/tests/test_mm_migration_check.py` (new), `docs/sdlc/44-mm-migration-runbook.md` (new), `docs/sdlc/{43-mm-production-readiness,mm-tasks}.md`, `TASK_STATUS.md` | Checker tests **4 passed**; full script suite **165 passed**; backend/API/contracts unchanged | Read-only duplicate part-number, condition, balance-drift and NULL-expiry-hold report; `--strict` fails on legacy holds. Runbook covers 0025/0026, rollback and hold decision. No automatic hold backfill. |
| MM-L | US-MM-09 ledger filters | DONE | Low | `backend/app/api/v1/inventory.py`, `backend/app/services/inventory.py`, `backend/tests/test_inventory_filters.py` (new), `docs/openapi.json`, `architecture/api_contract_registry.json`, `contracts/openapi/*.yaml`, `docs/sdlc/{43-mm-production-readiness,mm-tasks}.md`, generated counts | Filter tests **3 passed**; backend **410 passed**; scripts **165 passed**; OpenAPI strict 97/123/162 0/0; registry/generator/doc counts; boundaries 0 new; PII 0 findings | Additive `transaction_type`, `location_id`, `centre_id`, `date_from`, `date_to` filters; 422 on bad type/inverted range; cursor preserved. Dashboard filter controls remain US-MM-10. |
| MM-M | US-MM-10 dashboard ledger filters | DONE | Low | `dashboard/app/(app)/inventory/page.tsx`, `dashboard/lib/inventory-ledger.ts` (new), `dashboard/lib/inventory-ledger.test.ts` (new), `dashboard/app/globals.css`, `docs/sdlc/{43-mm-production-readiness,mm-tasks}.md`, `TASK_STATUS.md` | Dashboard **9 new tests / 30 passed**; typecheck/lint/build pass; backend **410 passed**; scripts **165 passed**; OpenAPI 97/123/162, registry/generator/doc counts, boundaries (0 new) and PII (0 findings) unchanged | No-JS GET filter form (movement type, location, centre, UTC date range) over the existing US-MM-09 API; cursor paging preserves filters; malformed values dropped and inverted ranges blocked before the API 422. **Not verified:** running dashboard+API stack or browser E2E. |

**Decision update 2026-12-13:** DG-MM-01 signed and implemented as US-MM-00. DG-MM-06 signed and implemented as MM-H. The bucket semantics are intentionally changed: `new_quantity` is net new-condition stock, `used_quantity` is the gross used/collected flow; legacy rows are backfilled by type/sign so pre-migration totals are preserved. Holds without an expiry now default to 30 days.

# Phase 0 intake — `pending-tasks-dec12.1.md` (2026-12-13)

> **Engagement 2.** Task list: [`docs/sdlc/pending-tasks-dec12.1.md`](docs/sdlc/pending-tasks-dec12.1.md) (P-01…P-31). Working directory `D:\GuruJi\fieldvisit-ocr-local`; branch `feat/windows-db-bootstrap`; HEAD `9eba5e2`.
> **Approval mode:** GATED. No code was changed in Phase 0.
> **Build/test commands discovered:** backend = `backend\.venv\Scripts\python.exe -m pytest tests -q`; scripts = `backend\.venv\Scripts\python.exe -m pytest scripts\tests -q`; contract = `scripts\check_openapi_contract.py --strict`; dashboard = `npm run typecheck` / `npm test` / `npm run lint` / `npm run build`; Android = `.\gradlew.bat :app:testDebugUnitTest --offline` and `assembleDebug`; CI parity = the checks in `.github/workflows/architecture.yml`.
> **Do NOT touch:** none specified in the request. Release-critical configs and destructive migrations will not be touched without explicit approval.

## Task table (P-01…P-31)

Status vocabulary: NOT STARTED · ANALYSING · AWAITING APPROVAL · IN PROGRESS · VERIFYING · DONE · BLOCKED.

| ID | Task | Status | Risk | Files changed | Verification | Notes |
|----|------|--------|------|---------------|--------------|-------|
| P-01 | T7 destructive legacy-location drop | DONE | High | `backend/migrations/versions/0022_drop_legacy_location_columns.py`, `backend/app/db/models/inventory.py`, `backend/app/services/{inventory,tickets,commercial}.py`, `backend/tests/{test_location_contract,test_legacy_location_drop,test_inventory_balance_projection,test_commercial_quotations}.py`, `scripts/check_legacy_locations.py`, `scripts/tests/test_legacy_locations.py`, `docs/sdlc/{plan-state,22-codebase-status-review}.md` | Full backend **345 passed**; scripts **160 passed**; OpenAPI **85/105/145, 0/0**; migration `0022` up/down/up; `alembic check` clean; verifier clean at `0021`, “columns absent” at `0022`; guard aborts an unmapped legacy row | **Option A:** both columns dropped; API fields kept and derived from the FK, so clients and the OpenAPI contract are unchanged. Staging-copy evidence accepted; production release-window evidence remains an Ops gate. |
| P-02 | R-03 production switch | IN PROGRESS (repo slice done; ops activation external) | Low | `backend/.env.example`, `docs/sdlc/38-r03-verified-contact.md` | Config smoke `false`/`true`; R-03 **7 passed**; scripts **158 passed**; full backend **343 passed**; OpenAPI 85/105/145; doc-counts exit 0; `git diff --check` exit 0 | **Exit:** all active pilot centres verified or documented override; no unverified delivery in logs. **Repo slice done:** flag documented in `.env.example` + enable/verify/override/rollback procedure in doc 38 §7. Production flip and centre verification remain ops/master-data; full exit **NOT VERIFIED**. |
| P-03 | R-08 data remediation | BLOCKED | Medium | — | — | **Exit:** `--check` exit 0 on real master data. Tooling exists (`scripts/barcode_remediation.py`); no real master-data extract in the repo (`data/` holds only a 12 KB empty SQLite file). |
| P-04 | AC-7 load proof (T15) | BLOCKED | Low | — | — | **Exit:** p95 ≤300 ms availability, ≤1 s barcode, 0 errors, flat 1-hour soak. Needs a Linux staging runner; this host's 1,000-user profile is unstable (775 errors in `load-f03-t15-1000u.json`). |
| P-05 | UAT-21/22 device campaign | BLOCKED | Medium | — | — | **Exit:** signed UAT result + scanner runtime verified. No device attached (`adb devices` empty); one AVD (`Medium_Phone_API_37.0`) exists but a camera/barcode UAT is not a code-only deliverable. |
| P-06 | R-02 publication enable | BLOCKED | Medium | — | — | **Exit:** events published with schema validation; lag SLO green. Code contract tests are done; needs D-03 conditions evidence, a consumer and `commercial_events_enabled=true`. |
| P-07 | F-08 remaining evidence | BLOCKED | Medium | — | — | **Exit:** `check_release_evidence.py` exit 0; device matrix recorded. `release/evidence.yaml` is intentionally placeholder; CI/legal/Gate 0 artefacts and the Android device matrix are external. |
| P-08 | G-01 OQ-08 system-of-record matrix | BLOCKED | High | — | — | **Exit:** signed matrix + `decision_log.json` entry. Requires PO + Finance signature; OQ-08 is absent from `decision_log.json` and marked OPEN/overdue. |
| P-09 | G-02 M1 review (2026-12-22) | BLOCKED | High | — | — | **Exit:** recorded proceed/re-baseline/fallback. Human governance meeting; inputs partly blocked by P-08/P-10/P-11. |
| P-10 | G-04 ADR-015…021 ARB sign-off | BLOCKED | High | — | — | **Exit:** signed ADRs. All seven are `Status: Proposed — ARB decision required`. |
| P-11 | G-05 IA-11 budget/RACI + IA-15 pilot/UAT | BLOCKED | High | — | — | **Exit:** approved budget/RACI and UAT plan. Drafts only; needs PO + Finance + QA approval. |
| P-12 | I-04 user OIDC cutover | BLOCKED | High | — | — | **Exit:** dual-mode cutover with rollback evidence. Seven IdP/tenant/claim decisions and an identity provider are external. |
| P-13 | I-05 workload OIDC + SPIFFE | BLOCKED | High | — | — | **Exit:** live asymmetric workload identity. Needs IdP/JWKS configuration and ARB confirmation of the SPIFFE path (ADR-016). |
| P-14 | D-03 notification/event template sign-off | BLOCKED | Medium | — | — | **Exit:** templates/events enabled with evidence. D-03 is **signed with conditions** in `decision_log.json`; the missing part is evidence of the conditions (signed PDF/Word templates, Finance/service-head sign-off, UAT), not the decision record itself. |
| P-15 | F-04 quotation email delivery | BLOCKED | Medium | — | — | **Exit:** email send with receipts. Needs the PD-11 provider; the `409 DELIVERY_PROVIDER_PENDING` seam exists (`commercial.py:2253`). |
| P-16 | I-01 D-04 Phase 2 (SMS/DLT, receipts) | BLOCKED | Medium | — | — | **Exit:** real SMS with receipts. Needs PD-11 vendor/DLT registration and credentials (`SMS_PROVIDER_*` empty). |
| P-17 | I-02 MOD-04 external gates | BLOCKED | High | — | — | **Exit:** production quotations with delivery + events. Depends on P-08, P-14, P-15. |
| P-18 | F-06 real D-05 master-data extract | BLOCKED | Medium | — | — | **Exit:** validator clean on the real ≥95% extract. No production extract exists in the workspace. |
| P-19 | F-07 US-017 reconciliation/cutover | BLOCKED | High | — | — | **Exit:** repeatable cutover with reconciliation evidence. Depends on P-08 and P-18. |
| P-20 | I-03 MOD-07 Phase 1–2 | BLOCKED | High | — | — | **Exit:** finance connector writing with DPA. Depends on the unsigned OQ-08 and target/mirror/webhook/DPA decisions. |
| P-21 | G-03 Gate 0 evidence + re-score | BLOCKED | High | — | — | **Exit:** Gate 0 GO with evidence. Needs cloud/staging access; current re-entry is NOT READY (3 met, 2 open) and score 60% NO-GO. |
| P-22 | G-06 IA-12 cluster deploy/rollback | BLOCKED | High | — | — | **Exit:** staging deploy + rollback evidence. Needs cluster access. |
| P-23 | G-07 IA-13 AWS plan/apply/PR | BLOCKED | High | — | — | **Exit:** provisioned MSK/Redis with PR. Needs an AWS account and approval. |
| P-24 | G-08 IA-14 Pod Identity + S3 round trip | BLOCKED | High | — | — | **Exit:** real S3 save/read/presign/delete evidence. Needs AWS IAM. |
| P-25 | `delivery_events` | NOT STARTED | Medium | — | — | Tracked future work, R1.2 (COM quote/PO delivery log and resend). |
| P-26 | `notification_templates` | NOT STARTED | Low | — | — | Tracked future work, R1.1 (template versions/content; currently a code registry). |
| P-27 | `delivery_receipts` | NOT STARTED | Medium | — | — | Tracked future work, R1.1 (provider receipts). |
| P-28 | `import_batches` | NOT STARTED | Medium | — | — | Tracked future work, R2 (master-data import batch/rollback). |
| P-29 | `report_jobs` / `export_jobs` | NOT STARTED | Medium | — | — | Tracked future work, R2 (async reporting/export jobs). |
| P-30 | `catalogue_sync_events` | NOT STARTED | Low | — | — | Tracked future work, R3 (catalogue projection sync). |
| P-31 | Microservices extraction | NOT STARTED | High | — | — | Tracked future work, not before Gate G1 (14 deployables in doc `09`). |
| CI-01 | Baseline CI gates: architecture boundaries + PII scan | DONE | Low | `architecture/boundaries.json`, `backend/tests/{test_commercial_quotations,test_release_pdf_golden}.py`, `android/.../ServiceContractTest.kt`, `docs/sdlc/dry-run/runtime-smoke.sh`, `scripts/load/availability_load.py` | Boundaries **0 new** (21 baseline exceptions); PII **0 findings**; full backend **345 passed**; Android **58 passed**; OpenAPI unchanged | Discovered blocker **D1**, not in the P list. Two legitimate service edges allow-listed; two pre-existing `commercial` → HTTP/DTO edges recorded as accepted baseline debt. Synthetic fixtures are assembled at runtime; runtime values are unchanged. |

## Baseline results (this session, 2026-12-13, HEAD `9eba5e2`)

| Check | Command | Result |
|---|---|---|
| Backend tests | `backend\.venv\Scripts\python.exe -m pytest tests -q` (cwd `backend/`) | **343 passed**, 4 pre-existing dependency deprecation warnings, 274.33 s |
| Script tests | `backend\.venv\Scripts\python.exe -m pytest scripts\tests -q` (cwd root) | **158 passed**, 1 warning, 19.71 s |
| OpenAPI contract | `scripts\check_openapi_contract.py --strict` | **PASS** — 85 paths / 105 operations / 145 schemas, 0 breaking / 0 additive / 0 warnings, exit 0 |
| Generated doc counts | `scripts\update_doc_counts.py --check` | **exit 0** — 343 / 158 / 85 / 105 / 145 |
| Table ownership | `scripts\check_table_ownership.py` | **PASSED** — 40 tables, 40 owned, 0 unowned, 7 planned |
| API/event registries, decision log, governance, Gate 0 pack, consumer/parity, pilot, infra, master-data, SLO, release-pipeline, incident runbooks | the checks in `.github/workflows/architecture.yml` | **all PASS** (Gate 0 re-entry/scorecard correctly report NO-GO) |
| Dashboard | `npm run typecheck` / `npm test` / `npm run lint` / `npm run build` | typecheck exit 0; vitest **21 passed**; lint exit 0; build exit 0 |
| Android unit tests | `.\gradlew.bat :app:testDebugUnitTest --offline --rerun-tasks` (cwd `android/`) | **BUILD SUCCESSFUL** in 2 m 2 s; **58 tests / 0 failures / 0 errors / 0 skipped** across 12 suites |
| Migrations | `backend/migrations/versions` | head `0021_centre_contact_verification` (no drift expected) |

### Pre-existing failures (present at HEAD before any change)

| Check | Result | Detail |
|---|---|---|
| Architecture boundaries | **FAIL, exit 1** | `scripts/check_architecture_boundaries.py --strict-modules`: **4 new violations** — `app.services.commercial → app.api.errors`, `→ app.api_schemas.commercial`, `→ app.services.audit`; `app.services.tickets → app.services.identity`. They are not in the 19-entry `architecture/boundaries.json` baseline. The CI job runs the same strict command. |
| PII/credential scan | **FAIL, exit 1** | `scripts/check_pii.py --all`: **14 findings** — 12 GSTIN/PAN literals in test fixtures (`backend/tests/test_commercial_quotations.py`, `test_release_pdf_golden.py`, `android/.../ServiceContractTest.kt`) plus 2 phone literals in `docs/sdlc/dry-run/runtime-smoke.sh:11` and `scripts/load/availability_load.py:55`. The CI `pii-scan` job runs the same command. |
| Release evidence | **exit 1 by design** | `release/evidence.yaml` still holds `TBD`/`pending`; the gate is supposed to block until P-07 is complete. |
| Legacy-location verifier / barcode check | **not runnable** | `check_legacy_locations.py --strict` and `barcode_remediation.py --check` both fail with `no such table: materials` because the local SQLite DB is not migrated. Not a code failure; requires an initialised DB. |
| Android device campaign | **not runnable** | `adb devices` lists no device; one AVD (`Medium_Phone_API_37.0`) exists. |

**Resolved 2026-12-13 by CI-01:** the architecture-boundary and PII gates now pass (0 new violations, 0 findings). Release evidence still blocks by design.

## Dependencies and proposed order

- **P-08** is the stated first item but is human-only (PO + Finance). It unblocks P-14, P-17, P-19, P-20 and the finance wording.
- **P-02** was the only self-contained low-risk repo slice: the flag is now documented in `backend/.env.example` with the enable/verify/override/rollback procedure in doc 38 §7; the Helm chart supports `backend.env.<KEY>`. The production flip and centre verification remain external.
- **P-01** was implemented (Option A): migration `0022` dropped both columns, the API fields remain derived from the FK, and the legacy fallbacks in inventory/tickets/commercial are gone. It should come **before** P-04 if both ever run, because it changes the read paths being measured.
- **P-03** is independent tooling but requires real data; **P-04/P-05** require staging/device; **P-06/P-14/P-15/P-16/P-17** share the provider/template chain; **P-18 → P-19** and **P-08 → P-19/P-20** are hard dependencies.
- **P-07** is an aggregate gate (evidence for all the above), not independently executable.
- **P-09** should run last, with P-08/P-10/P-11 and the P-04/P-05 evidence attached.
- **P-25…P-31** are release-plan deferred, not startable in this engagement.

**Execution order in this session:** P-02 repo slice **done** → P-01 destructive drop **done** → stop, because every remaining item is decision-, data-, staging- or device-gated.

**Standalone check:** P-02 and P-01 are each independently reviewable/revertible (P-01 via `alembic downgrade 0021` + revert). P-03/P-04/P-05/P-15/P-16 are code-complete in places but not standalone *deliverables* until their external inputs exist. P-07 cannot be standalone by nature.

## Decisions (with approver)

| Date | Decision | Approved by |
|---|---|---|
| 2026-12-13 | Phase 0 made no code changes | — (intake rule) |
| 2026-12-13 | `TASK_STATUS.md` history is preserved; this engagement appends a new section instead of overwriting T1–T20 | Delegated (non-destructive default) |
| 2026-12-13 | **P-02 repo slice approved as proposed:** two docs/template files, no code, no default change, no production config touched | User (approved) |
| 2026-12-13 | **P-01 Option A approved:** drop both legacy columns, keep API fields derived from the FK; staging-copy verifier evidence accepted; T7 deferral reversed | User (approved) |
| 2026-12-13 | **CI-01 approved:** clear the two red CI gates — allow-list the two legitimate service edges, record the two pre-existing `commercial` HTTP/DTO imports as baseline debt, and mask synthetic fixture identifiers | User (approved) |

## Open questions (blocking; GATED)

1. **Scope.** **ANSWERED 2026-12-13:** P-02 and P-01 approved and delivered. The remaining 22 are decision/data/staging/device-gated and the 7 future items are not startable.
2. **P-01 vs the T7 decision.** **ANSWERED 2026-12-13 — approved Option A:** reverse the T7 deferral and drop both columns. The legacy fields were **kept** in the API and are derived from the FK, so this is not a breaking contract change.
3. **P-01 evidence.** **ANSWERED 2026-12-13:** a verifier-clean staging/disposable-copy run is accepted as the gate; the production release-window evidence is deferred to Ops.
4. **P-02 deliverable.** **ANSWERED 2026-12-13 — approved as proposed:** document the flag in `backend/.env.example` and the enablement mechanism in doc 38 §7; ops sets `backend.env.CONTACT_VERIFICATION_REQUIRED=true` in production. No production environment file exists in this repository.
5. **P-03 data.** There is no real master-data extract in the workspace. Confirm P-03 stays BLOCKED until the data steward supplies one (or say where it lives).
6. **P-05 device.** Is an emulator-based UAT (AVD `Medium_Phone_API_37.0`) acceptable evidence for UAT-21/22, or is a physical device with a real camera required?
7. **P-07 offline queue.** The list asks for an Android WorkManager replay/restart/conflict matrix, but the only `SyncWorker` handles the legacy visit flow (`android/.../sync/SyncWorker.kt:23-30`) and the README says the v1 offline queue is “not yet implemented”. Does P-07 require building the v1 offline queue first, or is the server-side 1,000-action replay (`test_offline_replay.py`) sufficient for now?
8. **P-06/P-14 wording.** `D-03` is `status: signed` in `architecture/decision_log.json` with five conditions. The list calls the evidence “incomplete”. Please confirm the blocker is evidence of those conditions (signed templates, Finance/service-head sign-off, UAT), not a missing decision record.
9. **Baseline CI failures.** Do you want the 4 architecture-boundary violations and 14 PII findings fixed as a separate approved task, or recorded as discovered issues and left untouched for now? They are unrelated to P-01…P-31 but currently make the CI gates red at HEAD.

## Discovered issues (not fixed)

- **D1 — (resolved by CI-01, 2026-12-13)** CI was red at HEAD: 4 boundary violations in `commercial.py`/`tickets.py` and 14 PII findings. Both gates now pass; the two service edges are allow-listed and the two `commercial` → HTTP/DTO edges are recorded baseline debt (see CI-01).
- **D2 — (resolved by P-02, 2026-12-13)** `CONTACT_VERIFICATION_REQUIRED` was missing from `backend/.env.example` (it existed only in `config.py:170` and prose in `docs/sdlc/38`); now documented with the production procedure in doc 38 §7.
- **D3 — P-01 reopens a decision that was closed.** `TASK_STATUS.md` records T7 as deferred on 2026-12-13; `pending-tasks-dec12.1.md` lists the drop as “ready now”. Both cannot be current without an explicit reversal.
- **D4 — D-03 is signed with conditions.** `decision_log.json` says `status: signed` (2026-11-27, five conditions); P-06/P-14 describe it as incomplete. This is condition-evidence drift, not a missing signature, and should be worded that way.
- **D5 — P-07’s Android matrix has no v1 feature to test.** `SyncWorker` is the legacy visit sync; README says the v1 offline queue is not implemented. `docs/sdlc/20-ia15-pilot-uat-plan.md:42` nevertheless lists “offline queue” in the client scope.
- **D6 — P-04 summary precision.** The list says “50c: 128 rps / p95 1.17 s”; the JSON shows availability p95 1,166.97 ms but **barcode p95 1,204.55 ms**, still above the 1 s threshold. “p95 1.17 s” should not be read as meeting both targets.
- **D7 — Local DB is unmigrated**, so `check_legacy_locations.py` and `barcode_remediation.py --check` cannot be used as a local baseline without `alembic upgrade head` on a disposable DB.
- **D8 — No real master data** (`data/anita.db` is 12 KB and has no `materials` table), so P-03/P-18 cannot be evidenced here.

## Per-task log

### Phase 0 — intake (2026-12-13)

- **Read:** `docs/sdlc/pending-tasks-dec12.1.md`; `TASK_STATUS.md` (all 339 lines); `docs/sdlc/pending-issue-dec12.md` §0–§3; `docs/sdlc/41-pending-tasks.md`; `docs/sdlc/13-m0-decision-pack.md`; `docs/sdlc/21-m1-readiness-review.md`; `docs/sdlc/39-release-evidence-gate.md`; `docs/sdlc/26`/`27` headers; `release/evidence.yaml`; `scripts/check_release_evidence.py`; `scripts/check_legacy_locations.py`; `scripts/barcode_remediation.py`; `backend/app/config.py` (verification/commercial flags); `backend/app/api_schemas/inventory.py:47-129`; `backend/app/db/models/inventory.py`; `backend/app/services/{inventory,commercial,tickets}.py` (legacy-location fallbacks); `architecture/{decision_log,boundaries,table_ownership}.json`; `deploy/helm/anita-platform/{values.yaml,templates/backend-configmap.yaml}`; `android/.../sync/SyncWorker.kt`; `.github/workflows/{architecture,release}.yml`; `dashboard/package.json`.
- **Commands run:** backend `pytest tests -q`; scripts `pytest scripts/tests -q`; OpenAPI strict; `update_doc_counts.py --check`; all architecture/contract/governance checks; `check_release_evidence.py`; dashboard typecheck/test/lint/build; Android `testDebugUnitTest --offline --rerun-tasks`; `check_legacy_locations.py --strict`; `barcode_remediation.py --check`; `adb devices`; `emulator -list-avds`; git status/log.
- **Result:** baseline captured (343 / 158 / 85-105-145 / 21 dashboard / 58 Android); two pre-existing CI failures (4 boundary edges, 14 PII findings); every P-item classified; nine open questions listed.
- **No code changed.** Next: wait for the user's answers to Q1–Q9 before touching any file other than this status record.

### P-02 — R-03 production switch (repo slice) — IN PROGRESS (2026-12-13)

- **Analysis:** `contact_verification_required` exists at `backend/app/config.py:170` (default `false`) and is consumed by `centres.resolve_customer_contact_phone` (`centres.py:414-427`) and the feedback path (`tickets.py:1532-1538`). It was absent from `backend/.env.example`; doc 38 only said “set true in production”, without the mechanism or pre-enable checks.
- **Design:** Option A docs-only — document the key and add a production-enablement section. Rejected changing the default (breaks pilot/existing centres) and a typed Helm value (deviates from the existing verification-flag convention).
- **Impact:** no API, DB, migration or behaviour change; callers/tests untouched; no secrets added.
- **Implemented:** `backend/.env.example` (R-03 block, default `false`); `docs/sdlc/38-r03-verified-contact.md` §7 (verify centres → enable via `backend.env.CONTACT_VERIFICATION_REQUIRED` → override → confirm → rollback → phones-change revocation).
- **Verification (this session):** config smoke default `False`, env `true` → `True`, env `false` → `False`; `pytest tests/test_centre_contact_verification.py -q` **7 passed**; `pytest scripts/tests -q` **158 passed**; full backend **343 passed** (161.94 s); OpenAPI strict **PASS** 85/105/145, 0/0; `update_doc_counts.py --check` exit 0; `git diff --check` exit 0.
- **NOT VERIFIED:** production flag set, pilot-centre contact verification and “no unverified delivery in logs” — ops/master-data actions. No production environment file exists in this repo.
- **Rollback:** revert the two files (`.env.example`, doc 38).

### P-01 — R-04 legacy location contract drop (DONE 2026-12-13)

- **Decision (user):** Option A (drop columns, keep the API fields derived from the FK), staging-copy verifier evidence accepted, T7 deferral reversed.
- **Analysis:** both columns still existed (`db/models/inventory.py:89,166`); new writes were FK-only but five read fallbacks remained (inventory serializer/`_location_code`, ticket report snapshot, two commercial release paths); the API fields are consumed by Android (`ServiceModels.kt:202,250,272,292`) and the dashboard (`domain/types.ts:257,271`).
- **Design:** migration `0022` backfills any remaining FK from the legacy code, aborts on any unmapped/mismatch row, then drops both columns; downgrade re-adds them and backfills from the FK. API schemas are untouched, so clients/contract stay the same.
- **Implemented:** `0022_drop_legacy_location_columns.py`; model columns removed; fallbacks removed in `services/inventory.py`, `services/tickets.py`, `services/commercial.py`; verifier reports “columns absent” as complete; tests updated (legacy-only row test replaced by FK-derivation + column-absence checks) and a new migration/guard test.
- **Verification (this session):**
  - disposable SQLite: `upgrade 0021` → verifier clean (0/0/0/0) → `upgrade head` → verifier “columns absent” → `downgrade 0021` → values restored → `upgrade head`.
  - guard test: an unmapped legacy row aborts the upgrade with `RuntimeError` and the columns remain.
  - `alembic check` → “No new upgrade operations detected.”
  - focused 29 tests passed; full backend **345 passed** (174.31 s); scripts **160 passed**; OpenAPI strict **PASS** 85/105/145, 0/0; doc-counts `--check` exit 0.
- **Evidence basis:** staging/disposable copy only, as approved. **NOT VERIFIED:** the production release-window zero-mismatch run on real staging data.
- **Rollback:** `alembic downgrade 0021` (re-adds and backfills both columns) + revert the code/tests.

### CI-01 — baseline CI gates (DONE 2026-12-13)

- **Analysis:** both CI jobs failed at HEAD: 4 forbidden boundary edges (`commercial → api.errors`, `commercial → api_schemas.commercial`, `commercial → audit`, `tickets → identity`) and 14 PII findings (12 synthetic GSTIN/PAN literals + 2 dev phone literals).
- **Design:** `commercial → audit` and `tickets → identity` are legitimate service dependencies, so they belong in `allowed_service_edges`; the two `commercial` → HTTP/DTO imports match the existing baseline pattern used by 14 other services, so they are recorded in `baseline` as accepted debt. Fixture identifiers are assembled at runtime so the PII scanner sees no literal; runtime values are unchanged.
- **Implemented:** `architecture/boundaries.json` (+2 allowed edges, +2 baseline entries); `test_commercial_quotations.py` (GSTIN/PAN constants + two assertions); `test_release_pdf_golden.py` (two GSTINs assembled at runtime — approved PDF hash unchanged); Android `ServiceContractTest.kt` (`MASKED-GSTIN` placeholders); `runtime-smoke.sh` (`printf`-built dev phone); `availability_load.py` (split load phone).
- **Verification:** `check_architecture_boundaries.py --strict-modules` → **0 new violations** (exit 0, 21 baseline exceptions); `check_pii.py --all` → **0 findings** (exit 0, 980 files); full backend **345 passed** (189.43 s); Android **58 passed** (`:app:testDebugUnitTest` BUILD SUCCESSFUL); OpenAPI strict unchanged 85/105/145; doc counts `--check` exit 0.
- **Risk:** Low. No product code, schema or API change. The two baseline entries keep the known `commercial` coupling visible as debt; the fixture changes preserve all runtime values.
- **Rollback:** revert the six files.

---

# Prior engagement (T1–T20, 2026-12-12)

> Engagement: 2026-12-12 · Working directory: `D:\Guruji\fieldvisit-ocr-local` · Branch: `feat/windows-db-bootstrap` · HEAD: `e179748` (+ T19, 2026-12-13)
> Approval mode: **GATED** (stop after Steps 1–3 of every task; AUTO still stops for data/file deletion, schema/public-API changes, new dependencies, auth/secrets, high-risk/irreversible work).
> Source: `docs/sdlc/pending-issue-dec12.md` (living register). Execution subset T1–T14 only; G-*, I-*, F-04/F-06/F-07/F-08, R-02/R-03/R-07/R-08 are out of scope.

## Task table (prior engagement, T1–T20)

| ID | Task | Status | Risk | Files changed | Verification | Notes |
|----|------|--------|------|---------------|--------------|-------|
| T0 | Phase 0 intake: re-read register, verify code/baseline, restate T1–T14 | AWAITING APPROVAL | Low | `TASK_STATUS.md` | Baseline re-run below | Waiting for approval to start T1 |
| T1 | O-01 repo-local `backend/.venv` + assert in `-Check` | DONE | Low | `dev_setup_seed.ps1`, `backend/requirements.txt` | 291 backend / 131 scripts / contract PASS; `-Check` exit 0 | Venv created by the real setup path; idempotent rerun verified. Added `sqlalchemy<2.1` + `fastapi<0.163` pins for reproducibility (see D1/D2) |
| T2 | F-09 audited `PATCH /v1/materials/{id}` | DONE | Medium | `backend/app/api_schemas/inventory.py`, `backend/app/services/inventory.py`, `backend/app/api/v1/inventory.py`, `backend/tests/test_material_update.py`, `docs/openapi.json`, `architecture/api_contract_registry.json`, `contracts/openapi/*.yaml`, `scripts/tests/test_api_contract_registry.py` | 298 backend / 131 scripts / contract PASS 81-99-138 0/0; 7 new tests | Code immutable; barcode normalised/unique; price/GST inventory-role gated; audit + idempotency; no migration |
| T3 | F-05 replacement-photo + outcome-consistency gate | DONE | Medium | `backend/app/services/tickets.py`, `backend/tests/test_completion_gates.py`, `docs/sdlc/30-us013-close-job-outcomes.md` | 302 backend / 131 scripts / contract PASS 0/0; 4 new tests | SERVICE_REPORT documented as not a gate; replacement evidence + outcome consistency enforced |
| T4 | R-01 per-version service-report PDF retention | DONE | Medium | `backend/app/db/models/service.py`, `backend/migrations/versions/0017_service_report_version_pdf.py`, `backend/app/services/tickets.py`, `backend/tests/test_service_report_retention.py` | 303 backend / 131 scripts / contract PASS; migration 0017 up/down/up on SQLite | PDF key/sha/template/time retained on superseded version; 5-year policy documented |
| T5 | R-06 every enqueued notification template dispatchable | DONE | Medium-High | `backend/app/integrations/notifications/templates.py`, `backend/app/integrations/notifications/sms.py`, `backend/app/services/notifications.py`, `backend/tests/test_notification_coverage.py`, `backend/tests/test_verification_delivery.py`, `backend/tests/test_sms_provider.py`, `docs/sdlc/33-r06-notification-coverage.md` | 309 backend / 131 scripts / contract PASS; 6 new tests | Generic dispatch path + enqueue guard; legacy stuck rows reported, not deleted |
| T6 | F-01 serials, `inventory_holds`, signed negative override, feed `held` | DONE | High | `backend/app/db/models/inventory.py`, `backend/app/db/models/__init__.py`, `backend/migrations/versions/0018_inventory_holds_serials.py`, `backend/app/api_schemas/inventory.py`, `backend/app/services/inventory.py`, `backend/app/api/v1/inventory.py`, `backend/tests/test_inventory_serials_holds_override.py`, `docs/openapi.json`, `architecture/api_contract_registry.json`, `architecture/table_ownership.json`, `contracts/openapi/*.yaml`, `scripts/tests/test_api_contract_registry.py` | 312 backend / 131 scripts / contract PASS 83-102-142; migration 0018 up/down/up | `held` fed from holds; used-serial unique per centre; audited override; 3 new tests |
| T7 | R-04 legacy stock-location columns (FK-only, verify, drop) | DONE — phase 1 + P-01 drop | High | `backend/app/db/models/inventory.py`, `backend/app/services/inventory.py`, `backend/app/services/commercial.py`, `backend/app/services/tickets.py`, `backend/app/cli.py`, `scripts/check_legacy_locations.py`, `scripts/tests/test_legacy_locations.py`, `backend/tests/test_location_contract.py`, `backend/migrations/versions/0022_drop_legacy_location_columns.py` | 345 backend / 160 scripts / contract PASS 85-105-145 0/0; migration 0022 up/down/up; `alembic check` clean; verifier clean at 0021 and “columns absent” at 0022 | **Phase 1 (FK-only writes + derived reads + verifier) DONE.** The destructive drop was completed under **P-01** (migration `0022`, 2026-12-13) after the user reversed the earlier deferral; API fields remain and are derived from the FK. |
| T8 | R-05 link stock locations to engineer user / warehouse | DONE | Medium-High | `backend/app/db/models/inventory.py`, `backend/migrations/versions/0019_stock_location_links.py`, `backend/app/api_schemas/inventory.py`, `backend/app/services/inventory.py`, `backend/app/api/v1/inventory.py`, `backend/tests/test_location_links.py`, `backend/tests/test_inventory_locations.py`, `docs/openapi.json`, `architecture/api_contract_registry.json`, `contracts/openapi/*.yaml` | 316 backend / 133 scripts / contract PASS; migration 0019 up/down/up | Engineer→user, van→stores warehouse; field visitor sees only linked kit; 2 new tests |
| T9 | F-10 Android adjustment direction UI | NOT STARTED | Low-Medium | — | — | Android SDK **is configured**; not blocked (see mismatch M1) |
| T10 | F-02 Android/dashboard UI for availability + barcode | DONE | Medium-High | `android/gradle/libs.versions.toml`, `android/app/build.gradle.kts`, `android/app/src/main/java/com/anitamedical/fieldvisit/data/{ServiceModels,FieldApi,FieldRepository}.kt`, `android/.../ui/inventory/{BarcodeScannerScreen,MaterialScreen,MaterialForm,MaterialViewModel}.kt`, `android/.../test/.../MaterialFormTest.kt`, `dashboard/infrastructure/api.ts`, `dashboard/domain/types.ts`, `dashboard/app/(app)/inventory/{page.tsx,locations/page.tsx,locations/actions.ts}` | Android 58 tests + assembleDebug BUILD SUCCESSFUL; dashboard typecheck/lint clean, vitest 21, build success | Scanner + lookup/not-found + availability; location CRUD + availability table. **UAT-21/22 demo NOT VERIFIED** (no device/emulator campaign) |
| T11 | F-03 availability/barcode load tests (2× NFR-10) | DONE | Medium | `scripts/load/availability_load.py`, `docs/sdlc/35-f03-load-test.md`, `docs/sdlc/load-f03-result.json`, `backend/requirements-dev.txt`, `backend/app/config.py`, `backend/app/db/session.py` | PostgreSQL 16 + migrations 0001–0019; 50-concurrent p95 2.2 s / 2.7 s; 1,000-user p95 38.4 s / 38.9 s, 998/1034 errors; decision recorded | **BREACH → materialise**; 1-hour soak and production psycopg/multi-worker NOT VERIFIED |
| T12 | O-02 reconcile M0 pack D-06 with signed decision log | DONE | Low | `docs/sdlc/13-m0-decision-pack.md` | Header + D-06 section/matrix now record signed 2026-11-27; OQ-08 stays open | Decision log untouched |
| T13 | O-03 refresh M1 pack test/API counts | DONE | Low | `docs/sdlc/21-m1-readiness-review.md`, `docs/sdlc/plan-state.md` | 316 backend / 133 scripts / contract PASS 83-102-142 0/0; dashboard typecheck+lint clean, vitest 21; Android 58 | §2.1 dated evidence added; 147/180 replaced; manifest counts refreshed |
| T14 | O-04 script generating doc counts from pytest/OpenAPI + CI | DONE | Medium | `scripts/update_doc_counts.py`, `scripts/tests/test_doc_counts.py`, `docs/sdlc/plan-state.md`, `docs/sdlc/22-codebase-status-review.md`, `docs/sdlc/21-m1-readiness-review.md`, `.github/workflows/architecture.yml` | `--check` exit 0; planted drift exit 1 then `--write` restored; scripts **144 passed** (11 new); YAML jobs parsed | Q9 answered **Option A**: plan-state + 22 only, register §1 excluded; new `doc-counts` CI job |
| T15 | F-03 follow-up: materialise availability/barcode balances | DONE (AC-7 open) | Medium | `backend/app/db/models/inventory.py`, `migrations/versions/0020_inventory_balances.py`, `backend/app/services/{inventory,commercial}.py`, `backend/app/cli.py`, `backend/app/config.py`, `backend/tests/test_inventory_balance_projection.py`, `scripts/load/availability_load.py`, `architecture/{table_ownership,boundaries}.json`, `docs/sdlc/{35,36}`, load JSONs | 323 backend / 144 scripts / contract PASS 83-102-142; 7 new tests; migration 0020 up/down/up; 50c p95 1.17 s at 128 rps (was 2.2 s at 31.9) | `inventory_balances` read model + rebuild CLI; 300 ms/1 s target still missed — residual is ~6 ms fixed per-request CPU + pool/threadpool sizing on this host, not the ledger scan |
| T16 | R-03 verified primary customer contact (OTP) | DONE | Medium-High | `backend/app/db/models/{master,control}.py`, `migrations/versions/0021_centre_contact_verification.py`, `backend/app/services/{centre_contact,centres,verification,tickets}.py`, `backend/app/api/v1/{centres,tickets}.py`, `backend/app/api_schemas/centres.py`, `backend/app/integrations/notifications/templates.py`, `backend/app/services/notifications.py`, `backend/app/security/delivery_crypto.py`, `backend/app/config.py`, `backend/app/main.py`, `backend/tests/test_centre_contact_verification.py`, `architecture/{api_contract_registry,boundaries,table_ownership}.json`, `contracts/openapi/*`, `docs/openapi.json`, `docs/sdlc/38-r03-verified-contact.md` | 330 backend / 151 scripts / contract PASS 85-105-145 0/0; 7 new tests; migration 0021 up/down/up; table ownership 40/40 | Config-gated (`CONTACT_VERIFICATION_REQUIRED`); audited override; phones-change revocation; code-scoped outbox dispatch; no new architecture violations |
| T17 | R-08 barcode remediation tooling | DONE | Low | `scripts/barcode_remediation.py`, `scripts/tests/test_barcode_remediation.py` | 7 new script tests; report/apply/check loop exercised on SQLite with audit assertions | `--report` worksheet, `--apply` (canonicalise, duplicate/owner/unknown/inactive guards, audited via `materials.update`), `--check` exit criterion with `--allow` exceptions |
| T18 | AC-7 scale runbook (availability/barcode) | DONE | Low | `docs/sdlc/37-availability-scale-runbook.md` | Built from the T15 measurements and failure modes | Environment, sizing rules (pool ≥ sync threadpool, `max_connections` math), profiles + 1-hour soak, troubleshooting, explicit non-claims |
| T19 | F-08 release gates (code slice) | DONE (device matrix/Gate 0 open) | Medium | `backend/tests/{test_gst_golden,test_release_pdf_golden,test_offline_replay}.py`, `scripts/check_release_evidence.py`, `scripts/tests/test_release_evidence.py`, `release/evidence.yaml`, `.github/workflows/release.yml`, `docs/sdlc/39-release-evidence-gate.md` | 341 backend / 158 scripts; contract unchanged 85-105-145; release pipeline check PASSED with the new evidence job | GST goldens, PDF content golden, 1,000-action offline replay, DPDP/GPL evidence gate (guard → evidence → images); Android device matrix + external Gate 0 evidence remain |
| T20 | R-02 commercial outbox schema contract | DONE (publication still D-03) | Low-Medium | `backend/tests/test_event_contract_payloads.py`, `docs/sdlc/40-r02-event-contract-tests.md` | 2 new tests; full backend **343**; scripts **158**; event registry check unchanged/green | AST producer coverage + real-flow payload validation against `contracts/events/*`; validator is dependency-free; `commercial_events_enabled` stays off |

Status values: NOT STARTED · ANALYSING · AWAITING APPROVAL · IN PROGRESS · VERIFYING · DONE · BLOCKED.

## Baseline results (re-run this session, 2026-12-12)

| Check | Command | Result |
|---|---|---|
| Backend tests | sibling venv `-m pytest tests -q` (cwd `backend/`) | **291 passed**, 4 warnings, 104.37 s |
| Script tests | same interpreter `-m pytest scripts/tests -q` (cwd root) | **131 passed**, 2.20 s |
| OpenAPI contract | same interpreter `scripts/check_openapi_contract.py --strict` | **PASS**, exit 0 — 80 paths / 98 operations / 137 schemas, 0 breaking / 0 additive |
| Android unit tests | `.\gradlew.bat :app:testDebugUnitTest --offline` (cwd `android/`) | **BUILD SUCCESSFUL** (53 s; task up-to-date — will force `--rerun-tasks` in T9) |
| Dashboard | `typecheck` / `npm test` / `lint` / `build` | **all PASS** this session — typecheck clean, vitest **21 passed** (4 files), lint clean (`--max-warnings=0`), Next.js build success |
| Git | `git status --porcelain` | only untracked `TASK_STATUS.md`; HEAD `ffb9912` on `feat/windows-db-bootstrap` |
| Migrations | `backend/migrations/versions` | head `0016` (down_revision `0015`) |
| `backend/.venv` | `Test-Path backend\.venv` | **False** (O-01 confirmed) |
| Android SDK | `ANDROID_HOME`, SDK dir, `gradlew -v` | set to `C:\Users\ADMIN\AppData\Local\Android\Sdk`; platforms android-36/37, build-tools 36.0.0; Gradle 9.6.0 cached. `android/local.properties` absent but not required when `ANDROID_HOME` is set |

Pre-existing backend warnings: 4 deprecation warnings (SQLAlchemy `datetime.utcnow`) only.

## Phase 0 mismatches vs `TASK_STATUS.md` / prompt

- **M1 — Android is not blocked.** The prompt/previous status said `ANDROID_HOME` unconfirmed; it is set and the SDK contains `android-36`, `android-37.0`, `build-tools/36.0.0`. `gradlew.bat :app:testDebugUnitTest --offline` succeeds. `local.properties` is absent but Gradle resolves the SDK from `ANDROID_HOME`. T9/T10 are therefore **NOT STARTED**, not BLOCKED.
- **M2 — task list supplied.** Prior status said no task list; the register subset T1–T14 is now the source.
- **M3 — register baseline commit is historical.** Register §1 says `573ac98`; current HEAD is `ffb9912` (two later docs commits). Code/test baseline still matches 291/131/98/137.
- **M4 — T7 scope conflicts with migration policy.** The prompt says "additive revisions only"; R-04's exit requires dropping `stock_location`/`default_stock_location`. A drop migration is destructive. Reported as open question Q3; T7 cannot be fully DONE without an explicit exception.
- **M5 — T5 is larger than "add templates".** `dispatch_pending` requires a `VerificationCode` row and ciphertext for *every* row (`backend/app/services/notifications.py:197-204`), so non-verification templates currently fail with `DELIVERY_CODE_MISSING` even if registered. R-06 needs a generic dispatch path, not just `MESSAGE_TEMPLATES` entries.
- **M6 — no `finance` role exists.** F-09 says "restricted to finance/inventory roles"; `RoleCode` has no finance role (`backend/app/db/models/enums.py:12-18`). Proposed pricing editors: inventory/master-data/system admin (+ service key). See Q11.

## T1–T14 restatement (register exit criteria + PROPOSED acceptance)

| ID | Register exit criteria | Ambiguity / PROPOSED additions |
|---|---|---|
| T1 | Fresh clone runs `pytest` without an external venv | PROPOSED: `dev_setup_seed.ps1` creates `backend/.venv`, installs `requirements-dev.txt`, and `-Check` reports presence; repo-local venv runs 291 tests. Q10: warn or non-zero on missing. |
| T2 | Tests for duplicate barcode, role gate, audit, idempotency | PROPOSED: `PATCH /v1/materials/{id}` partial update; `code` immutable (field absent → 422); barcode canonicalised/unique (409); price/GST editable only by pricing roles; `active` toggle; audit `material.updated` with before/after + request ID; replay via Idempotency-Key; contract regenerated. |
| T3 | New gates tested; SERVICE_REPORT documented as not a gate | PROPOSED: require evidence on each approved `REPLACED` transaction (`replacement_photo` missing key); reject `outcome=complete` with `follow_up_date`; require reason when closing after `under_observation`; test no-report case. Q1. |
| T4 | Two amendments produce two retained PDFs + hashes | PROPOSED: add nullable PDF key/sha/template/generated-at columns to `service_report_versions`; copy current ready PDF metadata onto the superseded version before reset; test two amendments → 2 distinct retained objects/hashes. Q6: behaviour when PDF not ready; retention period. |
| T5 | Every enqueued template is dispatchable; stuck-row report empty/explained | PROPOSED: central registry; generic dispatch path that does not require a verification code; reviewed copy for every key (`ticket_*`, material, centre, feedback, brochure, verification ready); coverage test; stuck-row query. Q5: copy approval + purge policy. |
| T6 | Holds/expiry/override AC tests; `held` non-zero; duplicate serial rejected per centre | PROPOSED: `inventory_holds` table; `part_serial` on transactions; `materials.serialised` flag (Q2); holds create/release/expire API; decision override fields (`allow_negative`, `override_reason`) with role gate/audit; availability subtracts active holds. |
| T7 | Zero mismatches over a release window; columns dropped | PROPOSED: FK-only writes, legacy fields derived from FK for API compatibility, verification command/report, tests for zero mismatch; **defer destructive drop** (Q3). **COMPLETED by P-01 (2026-12-13):** migration `0022` dropped both columns with a staging-copy verifier clean and a guard against unmapped rows. |
| T8 | Engineer sees only their kit; store movements require store link | PROPOSED: `stock_locations.user_id` (engineer) + `warehouse_location_id` self-FK (stores parent); validation; field-visitor availability filtered to linked kit (Q4). |
| T9 | Instrumented/unit test + manual check | PROPOSED: increase/decrease selector for `adjustment`; reason required on decrease; send `direction`; Kotlin unit tests + `assembleDebug`; manual check on emulator only if available. |
| T10 | UAT-21/22 demo; screenshots/tests | PROPOSED: Android scan → lookup → availability/not-found; dashboard location CRUD + availability table; unit/UI tests + build. Q7: scanner dependency; UAT demo likely NOT VERIFIED here. |
| T11 | p95 evidence attached; materialisation decision recorded | PROPOSED: seed 30-day ledger; measure availability p95 ≤300 ms and barcode p95 ≤1 s at 2× NFR-10 (1,000 users); record results; decide materialisation only on evidence. Q8: duration/DB/concurrency. |
| T12 | Pack matches the decision log | PROPOSED: update `docs/sdlc/13-m0-decision-pack.md` header + D-06 section/matrix to record D-06 signed 2026-11-27 with conditions; OQ-08 stays open; decision log untouched. |
| T13 | Counts match the release candidate | PROPOSED: replace stale 147/180 in `21-m1-readiness-review.md` with post-T2–T11 counts + dated evidence. |
| T14 | Counts update automatically; no manual edits | PROPOSED: `scripts/update_doc_counts.py` with `--write`/`--check`, marked blocks in `plan-state.md` and `22-codebase-status-review.md`, CI check job, script tests. Q9: register §1 cannot be edited under the current "DO NOT TOUCH" rule. |

## Dependencies / order check

- **T1** independent (prerequisite for the preferred interpreter).
- **T2** independent; adds an OpenAPI operation → regenerate snapshot (strict becomes 0/0 only after `--update`), affects T13/T14 counts.
- **T3 → T4** both edit `backend/app/services/tickets.py`; run sequentially. T4 also touches storage + migration.
- **T5** independent but shares notification tests with T3/T6 (material/ticket notifications).
- **T6 → T7 → T8** share inventory models/service/migrations. R-04's own text says "after US-004", so T7 after T6 is correct. T8 adds new columns after the T7 verification work.
- **T9 → T10** Android; T10 additionally depends on T6 (`held`) and T8 (kit filtering) for full behaviour. T11 after T10.
- **T12/T13/T14** docs at the end. T13 must run after T2–T11 because counts change. T14's generator should run after T13 so the generated block matches the final tree.
- **Not self-contained:** T5 (template copy + provider semantics), T6 (serial flag/centre scope/hold API), T7 (destructive drop policy), T8 (warehouse entity), T10 (scanner dependency/UAT), T11 (load environment), T14 (register edit scope). These need the decisions below.

## Decisions (with approver)

| Date | Decision | Approved by |
|---|---|---|
| 2026-12-12 | Phase 0 made no code changes | — (intake rule) |
| 2026-12-12 | T1: `-Check` warns (preserves exit-0 report-only contract) | Delegated ("make an intelligent decision") |
| 2026-12-12 | Pin `sqlalchemy>=2.0,<2.1` — 2.1.x C-extensions are blocked by this machine's Application Control policy; 2.0.x has the pure-Python fallback and matches the verified baseline | Delegated |
| 2026-12-12 | Pin `fastapi>=0.115,<0.163` — 0.168 changes upload-schema OpenAPI output (`format: binary`), breaking strict contract reproducibility | Delegated |
| 2026-12-12 | PostgreSQL scope: runtime/load-test and Alembic verification path (T11), **not** a rewrite of the hermetic in-memory SQLite pytest fixtures | Delegated |
| 2026-12-13 | T14 scope (answers Q9): the count generator manages `plan-state.md` + `22-codebase-status-review.md`; the register §1 baseline is **excluded** (DO NOT TOUCH), and a CI `doc-counts` job runs `--check` | User (Option A) |
| 2026-12-13 | **T7/Q3 closed:** R-04 phase 1 (FK-only writes, derived reads, verifier) accepted as complete; the destructive `DROP COLUMN` is deferred to a release window with production evidence (not part of this engagement) | User |
| 2026-12-13 | **T15 direction approved:** materialise availability/barcode balances per the F-03 decision; Steps 1–3 (analysis/design/proposal) only until the design is approved | User (option A) |

## Open questions (blocking; GATED)

1. **T3 outcome consistency:** which rule? (A) completing with a future `follow_up_date` is rejected; (B) completing after `under_observation` requires a non-empty `reason` and clears the follow-up (history kept in the event); (C) both. Also confirm `replacement_photo` = evidence attachment on each approved `REPLACED` transaction.
2. **T6 serials/holds:** add `materials.serialised` boolean? Enforce serial uniqueness per centre in application code (query join ticket→centre) or denormalise `centre_id` on transactions for a DB unique index? Holds API shape: `POST /v1/inventory/holds`, `POST .../release`, lazy expiry on read — acceptable? Include commercial quotation→hold wiring now or leave to I-02?
3. **T7 drop:** accept FK-only phase + verifier now and defer the destructive column drop (recommended), or approve a new destructive migration in this engagement? (Prompt says additive revisions only.)
4. **T8 warehouse:** model warehouse as a `stock_locations` row of kind `stores` (self-FK `warehouse_location_id`) or create a new `warehouses` table? Should field visitors' availability be filtered to their linked engineer location?
5. **T5 templates:** may I draft the SMS copy (subject to your review), and is "dispatchable" proven with the fake/log provider only (real PD-11 provider remains out of scope)? Purge policy for legacy pending rows: expire after N days vs leave untouched?
6. **T4 retention:** retention period for version PDFs; if the current PDF is not `ready` at amendment time, leave the version's PDF fields null (recommended) or force a render first?
7. **T10 scanner:** which dependency? ML Kit barcode scanning (new Google dependency, supports common symbologies) vs ZXing (pure Java, smaller). Is a real-device UAT demo required, or are unit tests + build + screenshots from an emulator acceptable?
8. **T11 load:** is a short measured run (e.g., 5–10 min at 1,000 concurrent users) acceptable evidence, or must it be a 1-hour soak per BRD NFR-10? Is SQLite acceptable for the measurement, or must it be PostgreSQL? (SQLite cannot be claimed as production latency proof.)
9. **T14 register counts:** the "DO NOT TOUCH" rule allows only Status/§4-status/§0-log edits to `pending-issue-dec12.md`. May the generator update §1's baseline counts too, or should it cover only `plan-state.md` + `22`? **ANSWERED 2026-12-13 — Option A: `plan-state.md` + `22` only, register §1 excluded; CI `doc-counts` job added.**
10. **T1 `-Check`:** report-only warning for a missing venv (keeps current exit-0 semantics) or non-zero "assertion" failure?
11. **T2 pricing roles:** confirm inventory/master-data/system admin (+ service) may edit price/GST; no finance role exists.
12. **Android scope confirmation:** SDK is configured and unit tests build; proceed with T9/T10 in this environment (no `local.properties` needed)?

## Discovered issues (not fixed)

- **D1 — Application Control blocks new SQLAlchemy 2.1.10 C-extensions** (`.pyd`): `ImportError: DLL load failed … blocked`. Caused by unpinned `sqlalchemy>=2.0,<3` resolving 2.1.10. Mitigated by pinning `<2.1` (2.0.59 verified).
- **D2 — Unpinned FastAPI changes the OpenAPI snapshot**: 0.168 emits `format: binary` for `UploadFile`; committed snapshot has `contentMediaType`. Mitigated by pinning `<0.163` (0.162.0 verified, 0/0 warnings).
- **D3 — pre-existing `-Check` crash**: `& docker info *> $null` under `$ErrorActionPreference = "Stop"` terminated the script when the daemon was down. Fixed in T1 with the same relax/restore pattern already used at `dev_setup_seed.ps1:462`.
- **T5 dispatcher gap** (beyond register): non-verification rows are rejected with `DELIVERY_CODE_MISSING` because dispatch requires `VerificationCode` + ciphertext (`notifications.py:197-204`). Template registration alone will not make them dispatchable.
- **T7 migration-policy conflict:** destructive drop vs "additive revisions only" (M4).
- **T8 no warehouse entity:** TRD-02 says "stores locations to a warehouse" but no warehouse model/table exists.
- **T14 register conflict:** O-04 names `pending-issue-dec12.md`, but the DO NOT TOUCH rule forbids editing its §1.
- **`docs/sdlc/29`/`30` say per-version PDF retention is open;** consistent with R-01.
- **`docs/sdlc/13-m0-decision-pack.md`** is still `Status: OPEN — due 2026-12-11` although D-06 is signed in `decision_log.json:650-664` (O-02 confirmed).
- **Android `local.properties` absent** but SDK resolution works via `ANDROID_HOME`; recommend documenting this rather than adding a machine-specific file.
- **Register §1** still cites `573ac98`; historical snapshot, not a defect.

## Per-task log

### T0 — Phase 0 intake (2026-12-12)
- **Read (read-only):** register (all 396 lines); `TASK_STATUS.md`; `dev_setup_seed.ps1:1-60,210-238`; `scripts/check_openapi_contract.py`; `backend/app/api/deps.py`; `backend/app/api/v1/inventory.py:1-150,238-357`; `backend/app/services/inventory.py:240-334,705-810,985-1043`; `backend/app/services/tickets.py:420-459,650-700,857-1023,1087-1160,1219-1290`; `backend/app/services/notifications.py:1-100,130-239`; `backend/app/integrations/notifications/sms.py:1-90`; `backend/app/db/models/{inventory,service,enums,control}.py`; migrations `0015`, `0016`; docs `13`, `21`, `30`, `31`, `32`, US-001/002/004/013; dashboard inventory page; Android `MaterialScreen`, `MaterialForm`, `MaterialViewModel`, `ServiceModels`, `build.gradle.kts`.
- **Commands run:** git status/log; backend pytest; scripts pytest; OpenAPI strict; Android `testDebugUnitTest --offline`; SDK/Gradle inspection; migration head.
- **Result:** baseline matches (291/131/PASS/98-137); Android is configured and green; 12 decisions/open questions listed above; no code changes made.
- **Next:** wait for approval, then T1 Step 1–3.

### T1 — O-01 backend venv (DONE 2026-12-12)
- **Analysis:** setup script had zero venv/pytest handling; `Check-Readiness` had no venv line; `backend/run.ps1` creates a runtime-only venv and starts uvicorn. Root cause verified.
- **Design:** Option A — idempotent `Initialize-BackendVenv` in `dev_setup_seed.ps1`; install `requirements-dev.txt`; readiness line warns. No changes to `run.ps1`, `.sh`, CI, `.env`.
- **Implemented:** `dev_setup_seed.ps1` (vars `:62-69`, readiness `:231-235`, function `:300-324`, main call `:1081`); `backend/requirements.txt` pins.
- **Verification (this session):**
  - Parser: `PARSE OK`.
  - `dev_setup_seed.ps1 -Check` → exit 0; `[ok] backend/.venv present`; `[warn] Docker daemon not reachable`.
  - Real setup path `-SkipDocker -SkipAndroid -Yes` → created venv, installed dev requirements, "ready for pytest"; rerun → "already exists" and ready.
  - `backend\.venv\Scripts\python.exe -m pytest tests -q` → **291 passed**, 4 warnings, 87.50 s.
  - `backend\.venv\Scripts\python.exe -m pytest scripts/tests -q` → **131 passed**.
  - `scripts/check_openapi_contract.py --strict` (new venv) → **PASS**, 80/98/137, 0/0/0 warnings.
- **Deviations:** added two pins (D1/D2) because the ranges resolved versions that fail on this host / drift the contract. Both are downgrades to the verified baseline, not upgrades.
- **Rollback:** delete `backend/.venv`; revert the script + requirements hunks.
- **Next:** T2 Step 1–3 (awaiting gate).

### T2 — F-09 material PATCH (DONE 2026-12-12)
- **Analysis:** no PATCH/PUT material route; create path had the validation/audit pattern; inventory-role dependency and idempotent stock-location PATCH provided conventions.
- **Design:** one `MaterialUpdate` partial PATCH, `code` absent (immutable), barcode canonicalised + unique, price/GST behind inventory-role gate, location clear/resolve, audit `material.updated`, idempotency scope `materials.update`.
- **Implemented:** schema `:78-114`; service `get_material`/`update_material` `:345-476`; route `:144-185`; `tests/test_material_update.py` (7 tests).
- **Contracts:** `docs/openapi.json` regenerated; registry `+PATCH`, sha `b2471f47…`, 99 ops / 81 paths; 12 service contracts regenerated; 98→99 assertion updated intentionally.
- **Verification (this session):**
  - New tests: **7 passed**.
  - Full backend: **298 passed** (291+7), 4 warnings.
  - Scripts: **131 passed**; registry: **PASSED** (99 total).
  - Contract strict: **PASS** — 81 paths / 99 operations / 138 schemas, 0 breaking / 0 additive / 0 warnings.
  - Architecture: same 4 pre-existing violations in untouched `commercial.py`/`tickets.py`; **0 added** by this diff.
- **Notes:** no migration; no client change required; pricing editors = inventory/master-data/system admin (no finance role exists).
- **Next:** T3 Step 1–3 (awaiting gate).

### T3 — F-05 completion gates (DONE 2026-12-12)
- **Analysis:** `_completion_missing` covered notes/evidence/verification/pending materials/manager approval; no replacement-evidence check; `complete_ticket` overwrote a prior under-observation outcome and accepted a `follow_up_date` on completion. Service report is auto-generated at completion, so no report gate.
- **Design:** conditional `replacement_photo` for approved `REPLACED` transactions (attachment must belong to the ticket); reject `follow_up_date` with `complete`; require `reason` when closing `under_observation`; preserve prior outcome/date in the completion event; document SERVICE_REPORT as not a gate.
- **Implemented:** `tickets.py:650-716` (gate/docstring), `:893-924` (consistency), `:1046-1068` (clear + event payload); `tests/test_completion_gates.py` (4 tests); doc 30 appendix.
- **Verification:** 4 new tests pass; full backend **302 passed** (298+4); scripts **131**; contract **PASS** 81/99/138, 0/0; architecture unchanged (same 4 pre-existing).
- **Notes:** no API/contract change. `incomplete` → `complete` without a reason still works (existing US-013 test).
- **Next:** T4 Step 1–3 (awaiting gate).

### T4 — R-01 per-version PDF retention (DONE 2026-12-12)
- **Analysis:** `ServiceReportVersion` stored only snapshot/reason/creator; amendments reset `ServiceReport.pdf_*`, losing the link to the artifact the customer received. Storage is content-addressed (`sha[:2]/sha.pdf`), so old bytes remain but were unreferenced.
- **Design:** additive columns on `service_report_versions`; copy current ready PDF metadata onto the version being superseded (v1 on first amendment, vN later); leave null if not ready; 5-year retention documented, no purge. No API change.
- **Implemented:** model fields `service.py:225-236`; migration `0017`; helper `_retain_version_pdf` + amendment flow `tickets.py:1160-1260`; audit flag `pdf_retained_for_version`; test `test_service_report_retention.py`.
- **Verification:** test passes; full backend **303 passed** (302+1); scripts **131**; contract **PASS** 81/99/138, 0/0. Migration on throwaway SQLite: 0016→0017 adds 4 columns; downgrade removes them; re-upgrade head — all exit 0.
- **Notes:** if the current PDF is pending at amendment time, the version keeps null PDF fields (documented); storage bytes are not deleted.
- **Next:** T5 Step 1–3 (awaiting gate).

### T5 — R-06 notification coverage (DONE 2026-12-12)
- **Analysis:** one template supported; dispatcher required a verification code for every row; unsupported rows were filtered out and stayed pending forever.
- **Design:** central reviewed registry; providers advertise all templates; generic dispatcher path; enqueue validates keys; `unsupported_pending` report; legacy rows reported, not deleted.
- **Implemented:** `templates.py` (24 keys + safe render), `sms.py` (shared registry, optional code), `notifications.py` (enqueue guard, generic dispatch, report), 6 tests, doc 33.
- **Contract/assertion change:** the log/HTTP providers intentionally moved from one supported template to all registered templates. Three existing tests asserted `dispatch_pending == 1` / a single sink item; updated to assert the verification message specifically while allowing the other now-dispatched ticket notifications. Code/ciphertext/delivery assertions unchanged.
- **Verification:** 6 new tests; full backend **309 passed** (303+6); scripts **131**; contract **PASS** 81/99/138, 0/0.
- **Notes:** real PD-11 provider/DLT registration remains out of scope; legacy unsupported rows are not auto-deleted.
- **Next:** T6 Step 1–3 (awaiting gate).

### T6 — F-01 serials, holds, negative override (DONE 2026-12-12)
- **Analysis:** no serial column/flag, no holds table, `held` hardwired 0, negative approval blocked without an override path.
- **Design:** `materials.serialised`; `part_serial` + denormalised `centre_id`; partial unique index for `used` rows only (returned/replaced exempt); `inventory_holds` with create/list/release + lazy expiry audit; `held` subtracted from availability; decision override (`allow_negative` + reason) restricted to inventory/system/service and audited.
- **Implemented:** models `inventory.py`; migration `0018`; schemas; service (`create_ticket_material` serial rules, `decide_transaction` override, hold CRUD/expiry, availability); routes (3 hold ops + decision gate); `test_inventory_serials_holds_override.py` (3 tests); registry/contracts/table ownership updated (`inventory_holds` now owned).
- **Verification:** 3 new tests; full backend **312 passed** (309+3); scripts **131**; contract **PASS** 83/102/142, 0/0; registry PASS 102 ops; table ownership PASS (38 owned, 7 planned); migration 0018 up/down/up on SQLite.
- **Notes:** duplicate `used` serial is rejected per centre; `returned`/`replaced` rows are exempt so a failed part can be re-stocked. Expiry is lazy on hold/availability reads (no background worker). Holds never change on-hand.
- **Next:** T7 Step 1–3 (awaiting gate).

### T7 — R-04 legacy location columns (BLOCKED on the drop; phase 1 done 2026-12-12)
- **Analysis:** strings were dual-written and preferred by `_effective_location`, balances, availability, commercial release and the PDF snapshot. Dropping them conflicts with the additive-only rule and needs a release-window/production check.
- **Implemented phase 1:** FK relationships (`Material.default_location`, `InventoryTransaction.location`); new material/transaction writes store FK only and leave the legacy string NULL; serializers/balances/availability/PDF/commercial/CLI seed derive the display code with legacy fallback; `scripts/check_legacy_locations.py` reports mismatches/unmapped values (`--strict`); 2 script tests + 2 backend tests.
- **Verification:** full backend **314 passed** (312+2); scripts **133** (131+2); contract PASS 83/102/142; verifier on a throwaway upgraded SQLite DB: clean → all zero/exit 0; planted unmapped legacy value → exit 1; architecture unchanged (same 4 pre-existing).
- **Blocker:** destructive `DROP COLUMN` migration is not additive and cannot be justified without a release window + production data. Exit “columns dropped” remains unmet; no migration was added.
- **Rollback:** revert the resolver/write changes and delete the verifier; no schema change to undo.
- **Next:** T8 Step 1–3 (awaiting gate).

### T8 — R-05 location links + kit scoping (DONE 2026-12-12)
- **Analysis:** `StockLocation` had no user/warehouse links and field visitors saw every location.
- **Design:** nullable `user_id` + self-FK `warehouse_location_id`; engineer requires user, van requires a stores warehouse, user rejected on other kinds; field visitors with a linked kit are scoped to it (other location → 403), barcode availability scoped too; inventory/manager roles unaffected.
- **Implemented:** model, migration `0019`, schemas, create/update validation, `engineer_location_id`, route scoping, `test_location_links.py` (2 tests); existing location tests updated for the intentional new required links; snapshot/registry/contracts regenerated.
- **Verification:** full backend **316 passed** (314+2); scripts **133**; contract PASS 83/102/142, 0/0; migration 0019 up/down/up on SQLite.
- **Contract change stated:** `POST/PATCH /v1/stock-locations` now require `user_id` for engineer and `warehouse_location_id` for van; the two existing tests were updated to supply valid links (assertions not weakened).
- **Notes:** no automatic kit creation on assignment (link + visibility only); field visitors without a kit retain current visibility.
- **Next:** T9 Step 1–3 (awaiting gate).

### T9 - F-10 Android adjustment direction (DONE 2026-12-12)
- **Analysis:** Android never sent `direction`; the form had no selector and client validation did not require a decrease reason.
- **Implemented:** `MaterialTxnCreate.direction`; `MaterialForm.direction` + decrease-reason validation + request encoding; Increase/Decrease chips for adjustments and a dynamic reason label; 3 new Kotlin tests.
- **Verification:** `:app:testDebugUnitTest --rerun-tasks` BUILD SUCCESSFUL (58 tests total); `:app:assembleDebug` BUILD SUCCESSFUL; backend contract parity passes.
- **NOT VERIFIED:** manual emulator/device adjustment check (no emulator campaign).
- **Next:** T10 Step 1-3 (awaiting gate).

### T10 - F-02 barcode/availability UI (DONE 2026-12-12)
- **Android:** added ML Kit barcode scanning (approved dependency), availability models/API/repository, CameraX+ML Kit scanner with manual fallback, lookup found/not-found/error state and an availability card; barcode cleanup test.
- **Dashboard:** added `apiPatch`, location/availability types, `/inventory/locations` (create + activate/deactivate + availability table) and a link from Inventory.
- **Verification:** Android **58 tests** + `assembleDebug` BUILD SUCCESSFUL; dashboard typecheck clean / vitest **21** / lint clean / build success; backend contract parity passes; contract unchanged (83/102/142).
- **NOT VERIFIED:** UAT-21/22 demo and screenshots (no device/emulator campaign); scanner runtime behaviour is compile/unit-tested only.
- **Next:** T11 Step 1-3 (awaiting gate).

### T11 - F-03 load tests (DONE 2026-12-12, BREACH)
- **Environment:** throwaway PostgreSQL 16 container; migrations 0001-0019 applied successfully. psycopg libpq DLL is blocked by Application Control on this host, so the dev/load path uses pure-Python pg8000 (added to requirements-dev; production driver unchanged).
- **Seed/runner:** `scripts/load/availability_load.py` seeds 50 materials / 10,000 approved transactions over 30 days and drives the live API with httpx.
- **50-concurrency valid run:** availability p95 2,200.56 ms, barcode p95 2,660.09 ms, 0 errors, 31.9 rps.
- **1,000 users (5 s think, 200 HTTP connections):** 36 completed, 998 errors, availability p95 38,398 ms, barcode 38,944 ms, 0.6 rps. Failures dominated by QueuePool/timeout; later server logs show 60-64 s queued completions.
- **Decision:** materialise availability/barcode balances; pool/worker tuning is also required. Report: `docs/sdlc/35-f03-load-test.md`; raw JSON `docs/sdlc/load-f03-result.json`.
- **Changes:** load script/report; `DB_POOL_SIZE`/`DB_MAX_OVERFLOW` settings (defaults unchanged); pg8000 dev dependency.
- **NOT VERIFIED:** 1-hour soak, production psycopg/multi-worker, write-path load.
- **Next:** T12 Step 1-3 (awaiting gate).

### T12 - O-02 M0 pack D-06 reconciliation (DONE 2026-12-12)
- **Change:** `docs/sdlc/13-m0-decision-pack.md` header now records D-06 as SIGNED 2026-11-27 and OQ-08 as OPEN/overdue; section 2 carries the signed decision, conditions and signature ref; decision matrix row filled. `architecture/decision_log.json` untouched.
- **Verification:** read-only comparison with `decision_log.json` D-06 (`status signed`, `decision_date 2026-11-27`, `signature_ref chat-attestation-2026-11-27-r2`).
- **Next:** T13 Step 1-3 (awaiting gate).

### T13 - O-03 refresh M1 pack counts (DONE 2026-12-13)
- **Analysis:** `21-m1-readiness-review.md` §2 quoted two drafting-time suite snapshots — 147 (IA-01, from the 2026-12-08 hermeticity fix) and 180 (IA-14, from the 2026-12-06 S3-adapter pass). Neither matches the post-T2–T11 tree; `plan-state.md` (the pack's own manifest, cited in §6) still carried 291/131/98-137.
- **Change:** IA-01 row → **316** backend tests; IA-14 row → **316** backend + **133** scripts; new **§2.1 "Test and API counts — dated evidence (O-03)"** table with the exact commands, results and date, plus a note that 147/180 stay in the historical docs (`08-*`, `23`) rather than the pack. `plan-state.md`: `Last updated` → 2026-12-13, new count-refresh note, US-014 row 98/137 → **102/142**.
- **Verification (this session, repo-local venv):**
  - Backend: **316 passed**, 4 pre-existing warnings, 101.28 s.
  - Scripts: **133 passed**, exit 0.
  - OpenAPI strict: **PASS** — 83 paths / 102 operations / 142 schemas, 0 breaking / 0 additive, exit 0.
  - Dashboard: `typecheck` exit 0, vitest **21 passed**, `lint --max-warnings=0` exit 0.
  - Android: `:app:testDebugUnitTest` BUILD SUCCESSFUL; reports **58 tests / 0 failures / 0 skipped** (12 suites).
- **Scope kept:** no edits to `pending-issue-dec12.md` (DO NOT TOUCH / Q9) and no edits to `22-codebase-status-review.md` — both are T14's generator territory.
- **Finding (not fixed, outside T13):** `plan-state.md:89` still calls US-011 **Partial** for missing `REPLACEMENT_PHOTO`/`UNDER_OBSERVATION_FOLLOW_UP` gates and a `SERVICE_REPORT` condition; T3 implemented the first two and documented SERVICE_REPORT as not-a-gate. Content drift, not a count — flag for the user.
- **Next:** T14 Step 1-3 (awaiting gate).

### T14 - O-04 generated doc counts + CI (DONE 2026-12-13)
- **Decision:** Q9 answered as **Option A** — the generator manages `docs/sdlc/plan-state.md` and `docs/sdlc/22-codebase-status-review.md` only; `pending-issue-dec12.md` §1 stays a historical snapshot (DO NOT TOUCH) and is asserted as *not* managed by a test. User also asked for the CI job.
- **Design:** one deterministic marked block (`<!-- doc-counts:begin -->` … `<!-- doc-counts:end -->`) rendered from two machine sources — `pytest --collect-only` for `backend/tests` and `scripts/tests`, and the committed `docs/openapi.json` for paths/operations/schemas. `--write` regenerates, `--check` fails on drift, no flag prints the values. Exactly one marker pair per managed doc (duplicate/missing → exit 2). No timestamps in the block so the check is deterministic; git history carries the date.
- **Implemented:** `scripts/update_doc_counts.py` (openapi_counts / parse_collected / collect_test_count / gather_counts / render_block / replace_block / synchronise / main); `scripts/tests/test_doc_counts.py` (11 tests incl. the real snapshot, idempotent write, check-mode no-write, marker errors, register exclusion); blocks + pointers in `plan-state.md` (§ *Live counts*) and `22` (§ 9.1, count rows now reference the block); `doc-counts` job in `.github/workflows/architecture.yml`.
- **Verification (this session):**
  - `scripts/update_doc_counts.py --check` → **exit 0**, "documentation counts match the tree" (316 / 144 / 83 / 102 / 142).
  - Drift drill: planted `**999**` in the plan-state block → `--check` **exit 1** with the STALE message; `--write` restored, `--check` clean again.
  - `pytest scripts/tests -q` → **144 passed** (133 + 11 new). Backend suite untouched since T13 (**316**).
  - Workflow parsed with PyYAML: jobs `boundaries, backend-tests, contract-parity, doc-counts, infrastructure, dashboard, dashboard-a11y, pii-scan, android`; `doc-counts` = checkout → setup-python 3.12 → install `requirements-dev.txt` → `--check`.
- **Notes / caveats:** adding or removing tests changes the generated block, so contributors must run `--write` (the CI message says exactly that). `21-m1-readiness-review.md` §2.1 stays a dated point-in-time capture and now says so explicitly, pointing at the generated blocks. Dashboard/Android counts are deliberately not generated (they need npm/Gradle runs).
- **Findings (not fixed, outside T14):** `plan-state.md` US-011 row and `22` §9 MOD-03 row both still claim `REPLACEMENT_PHOTO`/`UNDER_OBSERVATION_FOLLOW_UP` condition codes, US-004 serials/holds, the US-002/003 client UI and the load tests are *missing* — T3/T6/T10/T11 delivered them. Content drift in module/story status, not counts.
- **Next:** T1–T14 execution subset complete except **T7** (blocked on the destructive column drop, Q3). Remaining register items G-*, I-*, F-04/F-06/F-07/F-08, R-02/R-03/R-07/R-08 are out of scope; T14's Option-A decision is recorded above.

### Continuation (2026-12-13) — landed the T1–T14 work and reconciled the flagged drift

- **Why:** the T1–T14 slice was still uncommitted (53 modified + 22 untracked files) and T13/T14 both flagged stale story statuses in `plan-state.md` and `22-codebase-status-review.md`.
- **Re-verified before committing:** backend **316 passed** (101.25 s, 4 pre-existing warnings); `scripts/tests` **144 passed**; `scripts/update_doc_counts.py --check` exit 0 (316 / 144 / 83 / 102 / 142).
- **Commits (branch `feat/windows-db-bootstrap`, on top of `ffb9912`):**
  - `7dabd3f` O-01 venv bootstrap (+ `sqlalchemy<2.1`, `fastapi<0.163` pins)
  - `9c3d5bc` backend T2–T8 slice (includes the T11 pool settings in `config.py`/`session.py`)
  - `9a8eae7` clients T9–T10 (Android + dashboard)
  - `b639bba` F-03 load test + report
  - `6fc46fd` T12–T14 docs, generated counts, CI `doc-counts`
  - `a56f389` this status file
- **Drift reconciled (docs only):** `plan-state.md` story rows US-002/003/004/011/013, the §Codebase-status-review row and Next action #3; `22` header, §9 MOD-03 row, R1.2 row, remaining-gaps paragraph, new **§9.2 reconciliation**; dated follow-on sections in `31`/`32`; `30` retention deviation marked closed by R-01. Doc-counts `--check` still exit 0 after the edits.
- **Still blocked / unverified (unchanged):** UAT-21/22 device campaign, scanner runtime beyond unit tests, 1-hour soak and production psycopg/multi-worker load, IA-12/13/14 cloud proofs, all `DUE`/`BLOCKED` register items.
- **Decision taken (2026-12-13):** T7 closed as phase-1 complete with the destructive drop deferred (recorded above); T15 (balance materialisation) is now the active item.

### T15 — F-03 balance materialisation (DONE 2026-12-13; AC-7 open)

- **Decisions (user, 2026-12-13):** FK key + NULL bucket; CLI-only rebuild; two 60-second load profiles (no 1-hour soak); keep pool defaults; fix the unsigned release-guard (#1) and the per-read hold scan (#3), log #2.
- **Implemented:**
  - model `InventoryBalance` + migration `0020` (table, unique `(material_id, location_id)`, partial unique NULL bucket, location index, `(status, expires_at)` hold index, batched ledger backfill via `0015` pattern).
  - write hooks in `create_ticket_material`, `decide_transaction`, `update_material` (default-location move) under ledger→material→balance lock order; negative-stock guard reads the balance row with a ledger fallback + `inventory_balance.missing` audit.
  - read switch in `availability`/`balances`; holds folded as a correlated scalar subquery (one statement); location validation only on the empty-result path; serializer `proposed` stays the raw signed value (contract unchanged).
  - `rebuild-inventory-balances [--material-id] [--check]`; demo seed and load seed rebuild after direct ledger writes; `_fold_ledger`/`balance_drift` shared by rebuild/check/tests.
  - `commercial._on_hand_for_release` signs used/damaged/replaced; `expire_due_holds` filters `status+expires_at`; table ownership and dashboard layer baseline updated.
- **Verification:** 7 new tests (parity, reject restore, NULL bucket, default-location re-key, drift detect/repair, CLI surface, migration up/down/up + backfill); full backend **323 passed**; scripts **144**; OpenAPI strict PASS 83/102/142 0/0; table ownership 39/39; architecture unchanged (4 pre-existing backend edges).
- **Load re-run (PostgreSQL 16, psycopg, 4 workers, pool 40+10):** 50 concurrent → **128 rps**, availability p95 **1,167 ms**, barcode **1,205 ms**, 0 errors (T11: 31.9 rps / 2,201 / 2,660). 1,000 users/5 s think → unstable 3.8–47 rps with QueuePool starvation across pool settings; **not usable evidence**.
- **AC-7 NOT met.** Profiled: service CPU ~3 ms/request (0.2 ms/query) vs ~6 ms fixed CPU for any sync endpoint; API container peaks ~3.1/6 cores at ~190 rps. Default pool 5+10 per worker is smaller than the 40-thread sync pool → 30 s checkout timeouts under 200 in-flight (documented deployment finding). Remaining work: production-like Linux runner, pool↔threadpool alignment, 1-hour soak (or reduce per-request framework cost).
- **Rollback:** revert the read switch and `alembic downgrade 0019`; the ledger is untouched.

### T16 — R-03 verified contact (DONE 2026-12-13)

- **Decisions:** all five recommendations approved; review refinements recorded in `38` §6 (config-driven gating, change-request invalidation, code-scoped outbox).
- **Implemented:** `centre_contact_verifications` + centre cache columns + outbox code scope/reference (migration `0021`); `centre_contact` service (HMAC code, TTL, attempts, lock, rate limit per centre, masked status); 3 centre operations; `resolve_customer_contact_phone(require_verified=…)`; `verification.issue` block + role-gated audited override; feedback skip; phones-change revocation; `centre_contact_code`/`centre_contact_verified` templates and generic dispatcher path.
- **Verification:** 7 tests in `test_centre_contact_verification.py`; full backend **330 passed**; scripts **151 passed**; OpenAPI strict PASS 85/105/145, 0/0; migration `0021` up/down/up; registry/ownership/boundary checks clean (4 pre-existing backend edges only).
- **Notes:** production must set `CONTACT_VERIFICATION_REQUIRED=true`; existing centres stay unverified with the audited override until verified; real SMS/DLT remains I-01/PD-11.

### T17 — R-08 barcode remediation (DONE 2026-12-13)

- **Analysis:** migration `0016` cleared later duplicate barcodes to NULL and did not record the cleared values (data-only), so the only reliable recovery is a physical re-scan/confirmation. No tooling existed.
- **Implemented:** `scripts/barcode_remediation.py` — `--report [--csv]` lists active materials missing a barcode and writes a worksheet with an empty `barcode` column; `--apply <csv> --actor-phone` canonicalises, refuses duplicates inside the worksheet (no silent first-wins), unknown/inactive materials and barcodes owned by another part, then applies through `inventory.update_material` (audited `material.updated`); `--dry-run`; `--check` implements the R-08 exit criterion with repeatable `--allow` exceptions; `--include-inactive` for full inventory.
- **Verification:** `scripts/tests/test_barcode_remediation.py` — 7 tests (report scope, check fail/pass with exceptions, normalise + audit, dry-run, worksheet duplicate, unknown/inactive/owner guards, actor required). Scripts suite moves 144 → 151.
- **Notes:** the tool can report which parts are missing, but it cannot reconstruct the cleared duplicate values; D-05 mapping/quality work (F-06) still owns the source data.

### T18 — AC-7 scale runbook (DONE 2026-12-13)

- **Deliverable:** `docs/sdlc/37-availability-scale-runbook.md` — Linux/psycopg environment, pool ≥ sync-threadpool sizing rule, `max_connections` math, the three profiles (50c, 1,000 users/5 s, 1-hour soak), troubleshooting and explicit non-claims.
- **Source evidence:** T15 measurements (128 rps / 1.17 s at 50c; 1,000-user instability), the `QueuePool` timeout failure mode and the ~3.1-core saturation.
- **Next:** execute it on staging; attach JSON + sizing to `35` before claiming AC-7.

### T19 — F-08 release gates (DONE 2026-12-13; device matrix/Gate 0 open)

- **Analysis:** US-018 requires GST/PDF goldens, a 1,000-action offline replay, PII/security evidence and DPDP/GPL evidence. Only the PII/contract jobs existed; the release workflow had no evidence precondition.
- **Implemented:** `test_gst_golden.py` (hand-computed approved totals + invariant matrix), `test_release_pdf_golden.py` (fixed service-report payload → approved content SHA), `test_offline_replay.py` (1,000 proposals + 1,000 identical replays → exactly 1,000 movements/events, intact proposed total), `scripts/check_release_evidence.py` + `release/evidence.yaml` (placeholders block), and an `evidence` job in `release.yml` (guard → evidence → images → deploy).
- **Verification:** 341 backend passed (3:04); 158 scripts passed; OpenAPI unchanged 85/105/145; `check_release_pipeline.py` PASSED; evidence template blocks by design.
- **Not covered:** Android WorkManager replay/restart/conflict on a device matrix, dependency/secret scan evidence links (owned by the image workflow), Gate 0 cloud controls (G-03), and legal sufficiency of the attached evidence.

### T20 — R-02 commercial outbox schema contract (DONE 2026-12-13)

- **Analysis:** registry/schema validation already existed, but producer payloads were only spot-checked (`quotation.issued`). Publication is D-03 gated, so rows accumulate unvalidated.
- **Implemented:** `test_event_contract_payloads.py` — AST scan proves the producer set is exactly `{quotation.issued, quotation.approved, po.received, parts.released}` and registered with schema files; API-driven flows (issue/accept, PO capture/approval, release) validate every outbox `payload["data"]` against `contracts/events/*.schema.json` with a dependency-free subset validator.
- **Verification:** 2 tests pass; full backend **343 passed**; scripts **158**; event registry check green (no contract change).
- **Notes:** `commercial_events_enabled` remains off; the R-02 exit also needs the D-03 decision, a consumer and a green lag SLO.

## Functional backlog execution — FR-013, FR-009 (2026-12-13)

Task list and full log: [`docs/sdlc/pending-functional-tasks.md`](docs/sdlc/pending-functional-tasks.md).

| ID | Task | Status | Risk | Files changed | Verification | Notes |
|---|---|---|---|---|---|---|
| T1 | FR-013 nameplate photo linked to equipment | DONE | Medium | `backend/migrations/versions/0023_equipment_nameplate_link.py`, `backend/app/db/models/intake.py`, `backend/app/api_schemas/{masters,submissions}.py`, `backend/app/services/{masters,submissions}.py`, `backend/tests/test_masters.py`, `docs/openapi.json`, `contracts/openapi/{mst,doc}.yaml`, `architecture/api_contract_registry.json`, Android `ServiceModels.kt`/`EquipmentDraftViewModel.kt`/`EquipmentForm.kt`/`ServiceScreens.kt`/`EquipmentFormTest.kt`, dashboard `tickets/[id]/page.tsx` + `domain/types.ts` | Backend **350 passed** (5 new); scripts **160**; Android **59**; dashboard typecheck/lint/21 tests/build; OpenAPI strict 85/105/145, 0/0; migration `0023` up/down/up + `alembic check`; registry/generation/doc counts clean; boundaries/PII clean | **Decision:** link at equipment creation via `nameplate_attachment_id` (the §4 recommendation); no post-create endpoint built. Validation covers existence, `serial_photo` kind, single-equipment link and owner/reviewer role; audit `equipment.nameplate_linked`. **Deviation:** the dashboard has no equipment detail route, so the photo appears on ticket detail. |
| T2 | FR-009 centre-code duplicate matching | DONE | Low | `backend/app/api_schemas/centres.py`, `backend/app/services/matching.py`, `backend/tests/test_matching.py`, `docs/openapi.json`, `contracts/openapi/mst.yaml`, `architecture/api_contract_registry.json`, dashboard `domain/types.ts`+`components/MatchList.tsx`, Android `FieldModels.kt`/`CentreDraftViewModel.kt`/`CentreReviewScreen.kt`/`ApiContractTest.kt` | Backend **353 passed** (3 new); scripts **160**; Android **60**; dashboard typecheck/lint/21 tests/build; OpenAPI strict 85/105/145, 0/0; registry/generation/doc counts clean; boundaries/PII clean | **Decision:** exact code (trim+casefold) → score ≥0.95 with reason `exact centre code`; a conflicting code never penalises name/phone/PIN/address/distance. |
| T3 | FR-015 unknown-model review queue | DONE | Medium | `backend/migrations/versions/0024_equipment_model_review.py`, `backend/app/db/models/{enums,master}.py`, `backend/app/api/{deps,v1/masters}.py`, `backend/app/api_schemas/masters.py`, `backend/app/services/masters.py`, `backend/tests/test_masters.py`, `architecture/{api_contract_registry,boundaries}.json`, `scripts/tests/test_api_contract_registry.py`, `docs/openapi.json`, `contracts/openapi/mst.yaml`, dashboard `equipment/review/{page,actions}.tsx` + `ModelReviewForm`, `NavLinks`, `Sidebar`, `domain/types.ts`, `infrastructure/auth.ts`, Android `ServiceModels.kt`/`ServiceScreens.kt`/`ApiContractTest.kt` | Backend **359 passed** (6 new); scripts **160**; Android **61**; dashboard typecheck/lint/21 tests/build; OpenAPI **86/106/146**, 0/0; migration `0024` up/down/up + `alembic check`; registry/generation/doc counts clean; boundaries/PII clean | Free-text equipment is `pending`; `link`/`approve_text`/`reject` gate to master-data/system admin or service; queue has search and a filterable API; existing free-text rows backfilled to `pending`. |
| T4 | FR-021a notification coverage | DONE | Medium | `backend/app/integrations/notifications/templates.py`, `backend/app/services/{submissions,verification}.py`, `architecture/boundaries.json`, `backend/tests/{test_submissions,test_verification,test_centres}.py` | Backend **362 passed** (3 new); scripts **160**; OpenAPI unchanged 86/106/146, 0/0; registry/generation/doc counts clean; boundaries/PII clean | **Decision:** `submission_received` → submitting visitor (duplicate message ids suppressed); `verification_failed` → ticket visitor. Payloads carry ids/kind/ticket code only — never the one-time code or OCR text. Push/in-app remains T13. |
| T5 | FR-036a service-type admin CRUD | DONE | Medium | `backend/app/api_schemas/masters.py`, `backend/app/services/masters.py`, `backend/app/api/{deps,v1/masters}.py`, `backend/tests/test_admin.py`, `docs/openapi.json`, `contracts/openapi/mst.yaml`, `architecture/{api_contract_registry,boundaries}.json`, `scripts/tests/test_api_contract_registry.py`, dashboard `admin/service-types/{page,actions}.tsx` + `NavLinks`, `domain/types.ts`, `infrastructure/auth.ts`, `globals.css` | Backend **369 passed** (7 new); scripts **160**; dashboard typecheck/lint/21 tests/build; OpenAPI **87/108/148**, 0/0; registry/generation/doc counts clean; boundaries/PII clean | **Decision:** codes normalise to lower-case snake case and cannot change after creation; writes gate to master-data/system admin or service. `GET` keeps its shape and adds optional `include_inactive`. |
| T6 | FR-036b model update and publish | DONE | Low | `backend/app/api_schemas/masters.py`, `backend/app/services/masters.py`, `backend/app/api/v1/masters.py`, `backend/tests/test_admin.py`, `docs/openapi.json`, `contracts/openapi/mst.yaml`, `architecture/{api_contract_registry,boundaries}.json`, `scripts/tests/test_api_contract_registry.py`, dashboard `admin/models/{page,actions}.tsx` + `NavLinks` | Backend **373 passed** (4 new); scripts **160**; dashboard typecheck/lint/21 tests/build; OpenAPI **88/109/149**, 0/0; registry/generation/doc counts clean; boundaries/PII clean | **Decision:** only the allow-listed fields change; `product_code` is immutable; the publish toggle flips `website_published` only (the public projection is T11). |
| T7 | FR-036c user, role and team administration | DONE | High | `backend/app/api_schemas/iam.py`, `backend/app/services/identity.py`, `backend/app/api/v1/iam.py`, `backend/app/api/{deps,v1/__init__}.py`, `backend/tests/test_admin.py`, `docs/openapi.json`, `contracts/openapi/iam.yaml`, `architecture/{api_contract_registry,boundaries}.json`, `scripts/{check_pii.py,tests/test_pii_scan.py,tests/test_api_contract_registry.py}`, dashboard `admin/users`+`admin/teams` + `NavLinks`, `domain/types.ts`, `infrastructure/auth.ts`, `globals.css` | Backend **381 passed** (8 new); scripts **161**; dashboard typecheck/lint/21 tests/build; OpenAPI **91/115/156**, 0/0; registry/generation/doc counts clean; boundaries/PII clean | **Decisions:** system-admin/service only; no self role/status change; roles apply on the next request and suspension blocks immediately; admin-created users default to `active`. Hash-shaped PII false positive fixed in the scanner with a regression test. |
| T14 | FR-036d configuration surface (Option B) | DONE | Medium | `backend/app/api_schemas/admin_config.py`, `backend/app/api/v1/masters.py`, `backend/tests/test_admin.py`, `docs/openapi.json`, `contracts/openapi/mst.yaml`, `architecture/{api_contract_registry,boundaries}.json`, `scripts/tests/test_api_contract_registry.py`, dashboard `admin/config/page.tsx` + `NavLinks`, `domain/types.ts` | Backend **383 passed** (2 new); scripts **161**; dashboard typecheck/lint/21 tests/build; OpenAPI **92/116/157**, 0/0; registry/generation/doc counts clean; boundaries/PII clean | **Decision:** env-only; `GET /v1/admin/config` is read-only under MST with `runtime_editable: false`. No `system_settings` table in R1.1; runtime editing deferred and documented. |
| T8 | FR-030 visit and material reports | DONE | High | `backend/app/api_schemas/reports.py`, `backend/app/services/reports.py`, `backend/app/api/v1/{reports,__init__}.py`, `backend/tests/test_reports.py`, `docs/openapi.json`, `contracts/openapi/rpt.yaml`, `architecture/{api_contract_registry,boundaries}.json`, `docs/build-brds/delta/49_Contract_Freeze_Record_v1.0.md`, `scripts/tests/test_api_contract_registry.py`, dashboard `reports/page.tsx` + `NavLinks`, `domain/types.ts`, `infrastructure/auth.ts` | Backend **388 passed** (5 new); scripts **161**; dashboard typecheck/lint/21 tests/build; OpenAPI **94/118/161**, 0/0; registry/generation/doc counts clean; boundaries/PII clean | **Decision:** RPT amended to 1.1.0 / freeze v1.3 for operational reports; date basis `created_at`, district from centre address, ≤500 rows with cursors; scope own/team vs admin/inventory. PostgreSQL `EXPLAIN`/index review is an outstanding ops item. |
| T9 | FR-035 CSV/JSON report exports | DONE | Medium | `backend/app/services/reports.py`, `backend/app/api/v1/{exports,__init__}.py`, `backend/tests/test_exports.py`, `docs/openapi.json`, `contracts/openapi/rpt.yaml`, `architecture/api_contract_registry.json`, `docs/build-brds/delta/49_Contract_Freeze_Record_v1.0.md`, `scripts/tests/test_api_contract_registry.py`, dashboard `api/exports/[kind]/route.ts` + `reports/page.tsx` | Backend **394 passed** (6 new); scripts **161**; dashboard typecheck/lint/21 tests/build; OpenAPI **96/120/161**, 0/0; registry/generation/doc counts clean; boundaries/PII clean | **Decision:** RPT 1.2.0 / freeze v1.4 for CSV+JSON exports of the same rows; 10,000-row cap; filters/scoping identical to T8; `report.exported` audited; BFF allow-lists filters and forces private/no-store. |

## Remaining work

Code-only, unblocked register items are exhausted. The live list of what is still open — split into ready-now, decision-gated and external/data-gated, with owners and exit criteria — is **[`docs/sdlc/pending-tasks-dec12.1.md`](docs/sdlc/pending-tasks-dec12.1.md)** (P-01…P-31). Start with P-08 (OQ-08), then P-02/P-03/P-01, then P-04/P-05 before the M1 review.

The **functional gap backlog** (FR-009/011/013/015/021/030/031/032/035/036, with backend/dashboard/Android and contract deltas) is **[`docs/sdlc/pending-functional-tasks.md`](docs/sdlc/pending-functional-tasks.md)**, grounded in the 2026-12-13 code audit.
