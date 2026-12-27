# T3 — Company tax profile (AND-05): status, handled work and pending items

## T3 status snapshot

- **Task:** T3 — Company tax profile (AND-05)
- **Branch:** `fix/t3`
- **Base:** `manual-qa-fix` at `cbc15f0`
- **T3 implementation commit:** `6d9c28c` — `fix(commercial): editable company tax profile and seller GST state (T3)`
- **Reference document commit:** added on `fix/t3` after the implementation commit.
- **Completion plan:** `T3-completion-plan.md` — detailed plan for 100% T3 closure, verification, cleanup dependencies and operational handoff.
- **Merge state:** merged into `manual-qa-fix` on 2026-12-27 as merge commit `0f07b70c4486451a61040e490edce4a950a041de` (tree identical to `integrate/t3` `da87f71`), followed on 2026-12-28 by the cleanup merges `9dbfa70` (CLEAN-01), `7151439` (CLEAN-02), `cdf9605` (CLEAN-03) and `e49731e` (E2E nav badge); local only, not pushed.
- **Integrated verification branch:** `integrate/t3` (from `manual-qa-fix` `cbc15f0`; merges `fix/t3` in `e8a122f`, `fix/t1` in `031fe3e`; E2E spec `4636a45`). Verification evidence is in §7.
- **T3 completion status:** **DEFERRED** — all agent-verifiable gates are complete and green on `manual-qa-fix`; person UAT with real finance values is deferred to a later session (see §7 and §8).

Related task branches already completed before T3:

| Task | Branch | Commit | Notes |
|---|---|---|---|
| T0 | `fix/t0` | `cbc15f0` | Baseline; no changes needed. |
| T1 | `fix/t1` | `0997d78` | Seller-state environment defaults passed without inventing values. |
| T2 | `fix/t2` | `d880f79` | New quotations start with no line items and all lines are removable. |
| T3 | `fix/t3` | `6d9c28c` | Company tax profile and seller GST state. |

## T3 — handled (done)

### 1. Database and model

- Added single-row table `company_tax_profile` with:
  - fixed singleton UUID `00000000-0000-0000-0000-000000000001`
  - `legal_name`
  - `gstin`
  - `state_code CHAR(2) NOT NULL`
  - `address`
  - `updated_by` (nullable FK to `users`, `SET NULL`)
  - `updated_at`
- Added migration `0048_company_tax_profile.py` revising `0047`; upgrade creates the table and downgrade drops it. Existing migrations were not edited.
- Exported `CompanyTaxProfile` and `COMPANY_TAX_PROFILE_ID` from the models package.
- Registered `company_tax_profile` in `architecture/table_ownership.json` under the commercial (`COM`) service.

### 2. Admin API and validation

- Added system-admin-only endpoints:
  - `GET /v1/admin/tax-profile` — returns the saved profile or an all-null empty shape when no row exists.
  - `PUT /v1/admin/tax-profile` — validates, inserts or updates the singleton row, recalculates eligible draft quotations, writes an audit record and commits.
- Both endpoints use `require_system_admin`; non-admin callers receive `403 FORBIDDEN`.
- Validation rules:
  - `state_code` is required and must be a valid GST state code.
  - `legal_name` maximum 200 characters.
  - `address` maximum 500 characters.
  - `gstin` is optional; when present it is normalized, must be a valid 15-character GSTIN, and its first two digits must match the selected state code. Mismatch returns `422 VALIDATION_FAILED` with an inline field error on `gstin`.
- Audit entry uses entity `company_tax_profile`, action `company_tax_profile.updated`, with before/after snapshots and request id.
- Added OpenAPI schemas `TaxProfileUpdate` / `TaxProfileOut` and updated `docs/openapi.json`, all generated service contracts, the API contract registry, route authorization matrix and ownership metadata.

### 3. Seller state resolution and commercial behavior

- Seller state resolution order is:
  1. Saved tax profile state.
  2. Environment `company_state_code`.
  3. Environment GSTIN-derived state.
  4. Existing `409 COMMERCIAL_SELLER_NOT_CONFIGURED` error when none resolves.
- Updated all existing callers of `_seller_state_code` to use the resolved seller state.
- Updated the seller-not-configured problem detail to:
  - “The office has not set the company GST state. Ask your administrator.”
- Quotation PDF seller identity (legal name, GSTIN, address) now uses the tax profile first with environment values as fallback.
- Saving a valid tax profile recalculates totals and line tax fields for existing `draft` quotations when place of supply and seller state resolve; issued/accepted quotations keep their stored totals.
- Draft quotations created while no seller state is configured keep taxable-only totals and no place of supply until recalculated.

### 4. Dashboard

- Added `CompanyTaxProfile` domain type.
- Added Administration → Configuration tax profile form:
  - legal name, GSTIN, required GST state selector (all GST state codes), address
  - client-side validation and inline GSTIN/state mismatch error
  - server action in `app/(app)/admin/config/actions.ts` repeats the `system_admin` role gate
  - save result/field errors mapped inline; saved confirmation shown
  - preserved existing read-only environment config and projection health panels
- Added “GST not calculated” notice on quotation detail when a draft has no place-of-supply/seller state yet.
- Updated the dashboard quotation action’s `COMMERCIAL_SELLER_NOT_CONFIGURED` copy to the new message.

### 5. Tests added

Backend `backend/tests/test_company_tax_profile.py`:

- profile CRUD, singleton update and audit before/after snapshots
- non-admin rejection (`403 FORBIDDEN`) for GET and PUT
- GSTIN/state mismatch, invalid state and invalid GSTIN validation
- profile overrides environment for CGST+SGST and IGST cases
- environment fallback when no profile exists
- neither configured: draft has no GST, issue fails with the exact new detail, saving profile recalculates the draft and allows issue

Dashboard tests:

- `dashboard/lib/tax-profile.test.ts` — normalization, mismatch, validation, payload and error mapping.
- `dashboard/app/(app)/admin/config/actions.test.ts` — role check, API payload, local mismatch rejection, backend field errors, forbidden message.
- `dashboard/components/AdminConfigPage.test.ts` — prefilled form, empty profile, load error isolation, inline mismatch.
- `dashboard/components/CommercialDetailPage.test.ts` — no notice on issued quotation; notice on draft with no seller state.

### 6. Verification performed

| Check | Result |
|---|---|
| Backend full suite `pytest tests -q` | `638 passed, 3 skipped` |
| Dashboard `npm run typecheck` | Passed |
| Dashboard `npm run lint` | Passed |
| Dashboard targeted tests (T3) | `20 passed` |
| Dashboard full `npm run test` | `868 passed, 2 failed` (both pre-existing baseline failures) |
| `check_openapi_contract.py --strict` | Passed — 144 paths, 175 operations, 231 schemas |
| `check_api_contract_registry.py` | Passed |
| `check_route_authorization_matrix.py` | Passed — 176 routes classified |
| `check_table_ownership.py` | Passed — 51 tables owned |
| `check_contract_parity.py` | Passed |
| `generate_service_openapi.py --check` | Passed |
| `update_doc_counts.py --check` | Passed |

## T3 — pending / not handled

### A. Pre-existing PII-scan findings — separate cleanup task recommended

- **Decision:** Yes, handle under a separate cleanup task, not T3.
- **Check:** `backend/.venv/Scripts/python scripts/check_pii.py --all`
- **Result:** failed with 7 findings, all in existing test files untouched by T3:
  - `backend/tests/test_mw11_audit_history.py`: lines 433, 484
  - `backend/tests/test_mw14_audit_viewer_export.py`: lines 140, 218, 425, 553, 643
- **Observed values:** GSTIN-shaped test fixture literals reported as masked `27***Z5`.
- **Why pending:** pre-existing baseline debt outside T3 scope; changing those test fixtures is unrelated to AND-05.
- **Suggested cleanup:** replace literal GSTIN-shaped fixtures with runtime-assembled synthetic values (as done in `test_company_tax_profile.py`), then rerun `check_pii.py --all`. Do not add an allowlist for real data; if these are explicitly synthetic fixtures, ensure the scanner can distinguish them without weakening production-data protection.
- **Risk if left open:** PII guardrail remains red in CI/release checks and can mask new findings.

### B. Pre-existing dashboard architecture boundary violations — separate cleanup task recommended

- **Decision:** Yes, handle under a separate cleanup task, not T3.
- **Check:** `backend/.venv/Scripts/python scripts/check_architecture_boundaries.py --strict-modules`
- **Result:** failed with 2 pre-existing dashboard violations:
  1. `app/(app)/centres/[id]/actions.test.ts -> infrastructure/api` (layer rule: `app/` must not import `infrastructure/api`)
  2. `components/LocationCreateForm.tsx -> app/(app)/inventory/locations/actions` (component importing app action/page)
- **T3 relation:** none of these files were modified by T3. T3 added its own boundary-baseline entries for the new admin config action and tax-profile form, following the existing repository pattern; backend/android had 0 new violations and the dashboard check reports only the same 2 pre-existing violations.
- **Suggested cleanup:** move the centres action test / API access behind an allowed application-layer boundary, and decouple `LocationCreateForm` from the app action module via an allowed application/feature boundary; then remove the corresponding baseline entries and run the strict-module check.
- **Risk if left open:** the ratchet check stays red; baseline exceptions remain and future regressions could be confused with known debt.

### C. Verification not run for T3 (superseded by §7)

The items below were pending when this snapshot was written; their results on `integrate/t3`
are recorded in §7.

- **Playwright/E2E for the new tax profile admin UI** — now PASS (targeted spec 2 passed;
  full suite 41 passed / 1 pre-existing data-dependent failure).
- **Android Gradle build/tests for T3** — now PASS (Gradle build/tests and emulator issue flows
  verified; no Android source change was needed).
- **Docker/Helm deployment smoke checks** — compose pass-through PASS; Helm `helm template` and
  `helm lint` PASS (Helm v4.3.3 run from a temporary folder outside the repo).
- **Migration `0048` against PostgreSQL** — now PASS on a disposable PostgreSQL 16 container.
- **Known baseline dashboard test failures (not caused by T3):**
  - `components/EquipmentReviewPage.test.ts` — stale class expectation
  - `app/(app)/admin/models/actions.test.ts` — update action spy call expectation
  (unchanged in the verification run, see §7).

### D. Optional follow-ups (not required for T3 acceptance)

- Add a Playwright E2E covering Administration → Configuration tax profile save and the draft “GST not calculated” → recalculated flow.
- Decide whether to add server-side pagination/search or edit audit history UI for tax profile changes; currently audit is exposed through the existing audit APIs, not a dedicated profile history view.
- Confirm operational runbook: after deployment, administrator should save the real company GST profile or rely on existing environment fallback.

## T3 — assumptions recorded

- The single-row singleton is enforced in service code by always reading/updating the fixed row; the schema does not add an extra singleton constraint beyond the fixed UUID primary key and single-row service path.
- Existing issued/accepted quotations are intentionally not recalculated; only draft quotations are recalculated when the tax profile is saved.
- Environment fallback remains supported for deployments that have not saved a profile row.
- All 12 service OpenAPI contracts are restamped when the OpenAPI source hash changes; only `mst.yaml` has operation/schema content changes for T3.

## 7. T3 completion verification evidence (`integrate/t3`, 2026-12-27)

### Branch, commits and environment

- Branch: `integrate/t3`, base `manual-qa-fix` at `cbc15f0`.
- Commits on the integrated branch:
  - `6d9c28c` — T3 implementation (`fix(commercial): editable company tax profile and seller GST state (T3)`), from `fix/t3`
  - `24c426f`, `1610d57` — T3 status and completion plan documents
  - `0997d78` — T1 environment pass-through, from `fix/t1`
  - `e8a122f` — merge `fix/t3` into `integrate/t3`
  - `031fe3e` — merge `fix/t1` into `integrate/t3`
  - `4636a45` — Playwright E2E spec `dashboard/tests/e2e/qa-company-tax-profile.spec.ts`
  - `2d86f76` — runbooks, UAT checklist and verification evidence
  - `da87f71` — Helm template render verification evidence
  - `0f07b70c4486451a61040e490edce4a950a041de` — merge `integrate/t3` into `manual-qa-fix` (tree identical to `integrate/t3` `da87f71`; not pushed)
- Environment observed: Windows 11; backend venv Python 3.14.7 (spec baseline table noted Python 3.12), Node v24.19.0 (baseline table noted Node 22); Docker Compose local dev stack healthy (`anita-dev-backend-1` on `127.0.0.1:18010`, `anita-dev-dashboard-1` on `127.0.0.1:3000`, `anita-dev-postgres-1` on `127.0.0.1:55432`, Alembic revision `0048`); Android SDK with running emulator `emulator-5554` (`Medium_Phone_API_37.0`, debug app `com.anitamedical.fieldvisit.debug` built from this branch); Playwright 1.64.1 with installed Chromium; Helm v4.3.3 downloaded from `get.helm.sh` (SHA-256 checksum verified) into a temporary folder outside the repo for the render check.
- Local dev fixture resets used: deleted the synthetic `company_tax_profile` row before the no-seller-state cases (the Playwright spec requires an empty profile row and empty `COMPANY_STATE_CODE`/`COMPANY_GSTIN` in `deploy/local/.env`; container env confirmed empty). Only synthetic values were used; no real GSTIN, legal name or address was entered or committed.

### Check results

| Check | Result | Command | Evidence |
|---|---|---|---|
| Backend full suite | PASS | `cd backend; .venv/Scripts/python -m pytest tests -q --tb=short` | 638 passed, 3 skipped, 9 warnings |
| Dashboard typecheck | PASS | `cd dashboard; npm run typecheck` | exit 0 (after fixing two `unknown` body accesses in the new spec) |
| Dashboard lint | PASS | `cd dashboard; npm run lint` | exit 0 |
| Dashboard unit tests | 868 passed, 2 failed (known pre-existing) | `cd dashboard; npm run test` | Test Files 2 failed \| 112 passed (114); Tests 2 failed \| 868 passed (870); failures are `components/EquipmentReviewPage.test.ts` and `app/(app)/admin/models/actions.test.ts` |
| OpenAPI contract strict | PASS | `backend/.venv/Scripts/python scripts/check_openapi_contract.py --strict` | 144 paths, 175 operations, 231 schemas; 0 breaking/additive changes, 0 warnings |
| API contract registry | PASS | `backend/.venv/Scripts/python scripts/check_api_contract_registry.py` | 12 services (12 frozen), 168 implemented, 3 platform, 4 legacy, 175 total |
| Route authorization matrix | PASS | `backend/.venv/Scripts/python scripts/check_route_authorization_matrix.py` | 176 routes classified; 0 service-context auth bypass patterns |
| Table ownership | PASS | `backend/.venv/Scripts/python scripts/check_table_ownership.py` | 51 tables, 51 owned, 0 unowned |
| Contract parity | PASS | `backend/.venv/Scripts/python scripts/check_contract_parity.py` | Contract parity OK |
| Generated service OpenAPI | PASS | `backend/.venv/Scripts/python scripts/generate_service_openapi.py --check` | 12 files current |
| Doc counts | PASS | `backend/.venv/Scripts/python scripts/update_doc_counts.py --check` | backend_tests 641, script_tests 170, openapi 144/175/231 |
| Architecture boundaries strict-modules | FAIL (pre-existing, unchanged) | `backend/.venv/Scripts/python scripts/check_architecture_boundaries.py --strict-modules` | Backend 0 new violations; Android 0 new violations; Dashboard 2 new violations: `app/(app)/centres/[id]/actions.test.ts -> infrastructure/api`, `components/LocationCreateForm.tsx -> app/(app)/inventory/locations/actions` (CLEAN-02) |
| PII scan | FAIL (pre-existing, unchanged) | `backend/.venv/Scripts/python scripts/check_pii.py --all` | 7 findings, same lines: `test_mw11_audit_history.py` 433, 484 and `test_mw14_audit_viewer_export.py` 140, 218, 425, 553, 643 (CLEAN-01) |
| Compose GST pass-through | PASS | `cd deploy/local; docker compose --env-file .env -f docker-compose.dev.yml config` (unset, then `COMPANY_STATE_CODE=27 COMPANY_GSTIN=TESTONLYGSTIN01`) | unset: `COMPANY_GSTIN: ""`, `COMPANY_STATE_CODE: ""`; shell-set values pass through; exit 0 both runs |
| Helm render (`helm template`) | PASS | Temporary Helm v4.3.3 binary (temp folder, not in repo); `helm template anita-platform deploy/helm/anita-platform` with defaults and with `--set-string backend.companyStateCode=27 --set-string backend.companyGstin=TESTONLYGSTIN01`; `helm lint deploy/helm/anita-platform` | Both renders exit 0 with no warnings. Defaults: ConfigMap `anita-platform-backend-config` has `COMPANY_STATE_CODE: ""` and `COMPANY_GSTIN: ""`; overrides render `COMPANY_STATE_CODE: "27"` and `COMPANY_GSTIN: "TESTONLYGSTIN01"`. Both the backend Deployment and the migration Job consume the ConfigMap via `envFrom.configMapRef`. `helm lint`: 1 chart linted, 0 failed |
| PostgreSQL migration `0048` | PASS | Disposable `postgres:16-alpine` on port 55439; `alembic upgrade 0047` → `0048` → `downgrade 0047` → `upgrade head` | Single head `0048` revises `0047`; table absent at 0047; after 0048 columns `id uuid NOT NULL`, `legal_name varchar(200)`, `gstin varchar(15)`, `state_code char(2) NOT NULL`, `address text`, `updated_by uuid`, `updated_at timestamptz NOT NULL`, PK and FK `updated_by -> users.id ON DELETE SET NULL`; synthetic row inserted (count 1); downgrade dropped table; re-upgrade created empty table (count 0). Disposable container removed |
| Playwright targeted (T3 spec) | PASS | `cd dashboard; npm run test:e2e -- tests/e2e/qa-company-tax-profile.spec.ts` | 2 passed (re-run 15.6s after type fix; first run 23.3s) covering non-admin refusal (page + API 403 `FORBIDDEN`), inline GSTIN/state mismatch, “GST not calculated” notice, exact seller-state issue error, profile save/reload, draft recalculation and web issue with CGST+SGST / IGST |
| Playwright full suite | 41 passed, 1 failed (pre-existing, data-dependent) | `cd dashboard; npm run test:e2e` | 42 tests; failure `qa-centres-shell.spec.ts:183` expects every `.nav-badge` to be `N pending …` but the dev DB had `2 unread notifications` on the notifications badge. No nav/notification files changed by T1/T3; matches the prior baseline failure |
| Android Gradle build/tests | PASS | `cd android; ./gradlew testDebugUnitTest assembleDebug` | `BUILD SUCCESSFUL in 1m 41s`; 579 tasks (up-to-date from the same-branch build); `app/build/test-results/testDebugUnitTest/*.xml`: 14 files, 70 tests, 0 failures, 0 errors, 0 skipped |
| Android emulator issue flows | PASS | `adb install -r app-debug.apk` on `emulator-5554`; logged in as `field_visitor`; draft quotations created via API on Field Visitor Dev's ticket | No seller state: tapping **Issue quotation** showed exactly **The office has not set the company GST state. Ask your administrator.** and the quotation stayed Draft. After saving a synthetic profile (state `27`): intra-state draft (customer GSTIN state 27) showed **CGST + SGST ₹18.00**, IGST ₹0.00, issued as `QTN-2026-0023` (backend `status: issued`, `cgst_paise: 900`, `sgst_paise: 900`, `total_paise: 11800`); inter-state draft (state 29) showed **IGST ₹18.00**, CGST+SGST ₹0.00, issued as `QTN-2026-0022` (backend `status: issued`, `igst_paise: 1800`, `total_paise: 11800`). No Android source change was required; grep found no hardcoded seller-state error string in Android sources (backend problem `detail` is shown) |
| Runbooks and UAT checklist | DONE | Documentation update commit | Updated `docs/runbooks/runbook-dashboard-admin.md`, `runbook-dashboard-commercial.md`, `commercial.md`, `runbook-android-commercial.md`; added `T3-company-tax-profile-UAT-checklist.md` |

### Post-merge verification (`manual-qa-fix` at `0f07b70`, 2026-12-27)

Phase 2a checks were rerun on the merge commit `0f07b70c4486451a61040e490edce4a950a041de`
(tree identical to `integrate/t3` `da87f71`; `git rev-parse HEAD^{tree} integrate/t3^{tree}`
both `8ada87f6de27942269eeb4806e0a69ca90ddb0a6`).

| Check | Result | Command | Evidence |
|---|---|---|---|
| Backend full suite | PASS | `cd backend; .venv/Scripts/python -m pytest tests -q --tb=short` | `638 passed, 3 skipped, 9 warnings in 693.14s`, exit 0 |
| Dashboard typecheck | PASS | `cd dashboard; npm run typecheck` | exit 0 |
| Dashboard lint | PASS | `cd dashboard; npm run lint` | exit 0 |
| Dashboard unit tests | 868 passed, 2 failed (same known pre-existing) | `cd dashboard; npm run test` | `Test Files 2 failed | 112 passed (114)`, `Tests 2 failed | 868 passed (870)`; `EquipmentReviewPage.test.ts`, `admin/models/actions.test.ts` |
| OpenAPI contract strict | PASS | `backend/.venv/Scripts/python scripts/check_openapi_contract.py --strict` | 144 paths, 175 operations, 231 schemas; 0 breaking/additive changes, 0 warnings |
| API contract registry | PASS | `backend/.venv/Scripts/python scripts/check_api_contract_registry.py` | 12 services (12 frozen), 168 implemented, 3 platform, 4 legacy, 175 total |
| Route authorization matrix | PASS | `backend/.venv/Scripts/python scripts/check_route_authorization_matrix.py` | 176 routes classified; no service-context auth bypass patterns |
| Table ownership | PASS | `backend/.venv/Scripts/python scripts/check_table_ownership.py` | 51 tables, 51 owned, 0 unowned |
| Contract parity | PASS | `backend/.venv/Scripts/python scripts/check_contract_parity.py` | Contract parity OK |
| Generated service OpenAPI | PASS | `backend/.venv/Scripts/python scripts/generate_service_openapi.py --check` | 12 files current |
| Doc counts | PASS | `backend/.venv/Scripts/python scripts/update_doc_counts.py --check` | documentation counts match the tree |
| Architecture boundaries strict-modules | FAIL (pre-existing, unchanged) | `backend/.venv/Scripts/python scripts/check_architecture_boundaries.py --strict-modules` | Same 2 dashboard violations: `app/(app)/centres/[id]/actions.test.ts -> infrastructure/api`, `components/LocationCreateForm.tsx -> app/(app)/inventory/locations/actions`; Backend/Android 0 new |
| PII scan | FAIL (pre-existing, unchanged) | `backend/.venv/Scripts/python scripts/check_pii.py --all` | Same 7 findings in `test_mw11_audit_history.py` (433, 484) and `test_mw14_audit_viewer_export.py` (140, 218, 425, 553, 643) |

Playwright and Android were not rerun after the merge because the merged tree is byte-identical
to `integrate/t3` `da87f71`, where targeted Playwright (2 passed), full Playwright (41 passed,
1 pre-existing data-dependent failure) and Android (Gradle 70 tests pass; emulator intra/inter
issue and exact error verified) were run.

### Gap status after verification

| Gap | Status | Note |
|---|---|---|
| T3-G01 Playwright/E2E | CLOSED | Spec `4636a45`; targeted 2 passed; full suite 41 passed / 1 pre-existing data-dependent failure |
| T3-G02 Android build/tests + issue flows | CLOSED | Gradle build/tests pass; emulator flows verified (exact error, CGST+SGST, IGST); no Android source change needed |
| T3-G03 Compose/Helm with T1 | CLOSED | Compose pass-through PASS; Helm `helm template` defaults/overrides PASS and `helm lint` passes (Helm v4.3.3) |
| T3-G04 PostgreSQL migration | CLOSED | Disposable PostgreSQL 16 upgrade/downgrade/re-upgrade verified |
| T3-G05 All-checks-green release gate | CLOSED | CLEAN-01/02/03 and the E2E nav-badge cleanup merged; final checks green on `manual-qa-fix` `e49731e` (§8) |
| T3-G06 Merge | CLOSED | Merge commit `0f07b70` on `manual-qa-fix` contains T1 + T3 (`integrate/t3`); `fix/t2` (T2) remains a separate branch/commit outside T3 |
| T3-G07 Operational setup / real UAT | DEFERRED | Runbooks + UAT checklist ready; a person with real finance values must configure the target environment and confirm the UAT checklist (deferred to a later session) |
| T3-G08 Status closure | DEFERRED | Agent-side evidence complete (§7–§8); final COMPLETE wording waits on the deferred person UAT |

### Status

**T3: DEFERRED.**

Remaining work split:

- **Agent can do:** none — merge `0f07b70` and cleanup merges `9dbfa70`, `7151439`, `cdf9605`,
  `e49731e` are recorded and pushed to `origin/manual-qa-fix`, and the final verification on
  `manual-qa-fix` `e49731e` is green (§8).
- **Needs a person / environment (deferred):**
  - supply real company legal name, GSTIN, GST state and address for the target environment and
    complete `T3-company-tax-profile-UAT-checklist.md`; after confirmation the status becomes
    COMPLETE/CLOSED.
- **Out of scope:** BACKLOG-01 (optional tax-profile audit-history UI, pagination/search) — not
  required for T3 closure.

## 8. Cleanup closure and final integrated verification (`manual-qa-fix`, 2026-12-28)

### Cleanup workstreams merged

| Workstream | Branch commit | Merge commit | Summary |
|---|---|---|---|
| CLEAN-01 | `e7a97e91a0fb2a22256e3218cf84f1667dcb8902` (`fix/cleanup-pii`) | `9dbfa70b952a35c74a16a64c9ed7ac7ea32bd64c` | Replaced the seven literal GSTIN-shaped audit test fixtures with runtime-assembled `SYNTHETIC_GSTIN` constants in `test_mw11_audit_history.py` and `test_mw14_audit_viewer_export.py`; scanner unchanged; affected tests 11 passed; full backend 638 passed / 3 skipped; PII scan passes with 0 findings |
| CLEAN-02 | `e5b1136861ea8119c55cf013297bdc5260e1ccc1` (`fix/cleanup-dashboard-boundaries`) | `715143934afec35f823a23b0374b523ac17d6103` | Centres action test defines its mocked `ApiError` in `vi.hoisted` (no `@/infrastructure/api` import from `app/`); `LocationCreateForm` receives its server action as an `action` prop from the inventory locations page (same pattern as `LocationEditForm`/`ConfirmActionForm`); architecture boundary check PASS with 0 new violations (159 baseline exceptions unchanged) |
| CLEAN-03 | `cb09e4a17f83717f98f1898f28c46205dc6c199c` (`fix/cleanup-dashboard-baseline-tests`) | `cdf96059dd652cfceecb72e5e1540ab62ac0689e` | `EquipmentReviewPage.test.ts` fixtures use `created_at` relative to now so the >48h staleness cue is deterministic; model admin update test uses a valid inactive+unpublished payload and adds a lock-in test for the inactive-publication rejection; full dashboard unit suite 114 files / 871 tests pass |
| E2E nav badge | `4eac07b7981acf870605220708368cb0a0e08364` (`fix/cleanup-e2e-nav-badge`) | `e49731e54436df38d60b4c385fb49c6cf02e926b` | `qa-centres-shell.spec.ts` badge check accepts the notifications badge's structured `N unread notification(s)` accessible label in addition to the pending-count labels |

No tests were deleted, skipped or weakened; no assertions were removed. The PII scanner, boundary
rules and baseline exception counts were not modified.

### Final verification on `manual-qa-fix` at `e49731e` (2026-12-28)

The local Docker dev stack was rebuilt from `manual-qa-fix` (`anita-dev-backend-1`,
`anita-dev-dashboard-1` healthy; Alembic revision `0048`), and the local dev
`company_tax_profile` row was reset before the Playwright run (no GST env values set).

| Check | Result | Command | Evidence |
|---|---|---|---|
| Backend full suite | PASS | `cd backend; .venv/Scripts/python -m pytest tests -q --tb=short` | `638 passed, 3 skipped, 9 warnings in 1059.93s`, exit 0 |
| Dashboard typecheck | PASS | `cd dashboard; npm run typecheck` | exit 0 |
| Dashboard lint | PASS | `cd dashboard; npm run lint` | exit 0 |
| Dashboard unit tests | PASS | `cd dashboard; npm run test` | `Test Files 114 passed (114)`, `Tests 871 passed (871)` |
| Dashboard production build | PASS | `cd dashboard; npm run build` | exit 0; Next.js build completed |
| OpenAPI contract strict | PASS | `backend/.venv/Scripts/python scripts/check_openapi_contract.py --strict` | 144 paths, 175 operations, 231 schemas; 0 breaking/additive changes, 0 warnings |
| API contract registry | PASS | `backend/.venv/Scripts/python scripts/check_api_contract_registry.py` | 12 services (12 frozen), 168 implemented, 3 platform, 4 legacy, 175 total |
| Route authorization matrix | PASS | `backend/.venv/Scripts/python scripts/check_route_authorization_matrix.py` | 176 routes classified; no service-context auth bypass patterns |
| Table ownership | PASS | `backend/.venv/Scripts/python scripts/check_table_ownership.py` | Table ownership check PASSED |
| Contract parity | PASS | `backend/.venv/Scripts/python scripts/check_contract_parity.py` | Contract parity OK |
| Generated service OpenAPI | PASS | `backend/.venv/Scripts/python scripts/generate_service_openapi.py --check` | 12 files current |
| Doc counts | PASS | `backend/.venv/Scripts/python scripts/update_doc_counts.py --check` | documentation counts match the tree |
| Architecture boundaries strict-modules | PASS | `backend/.venv/Scripts/python scripts/check_architecture_boundaries.py --strict-modules` | Backend 126 modules, 0 new violations, 25 baseline; Android 69 Kotlin files, 21 Gradle modules, 0 new violations; Dashboard 310 TypeScript files, 0 new violations, 159 baseline |
| PII scan | PASS | `backend/.venv/Scripts/python scripts/check_pii.py --all` | 1632 candidate files, 0 findings |
| Playwright full suite | PASS | `cd dashboard; npm run test:e2e` | `42 passed (3.5m)`, exit 0 — includes the T3 tax-profile spec and the nav-badge check with unread notifications present. A preceding full run hit a one-off timing failure in RM-062 keyboard-only centres journey; it passed standalone (3.9s) and the immediate full rerun was 42/42 |
| Compose / Helm / Android | unchanged | previously verified in §7 | Cleanup commits touch tests and the location page only; Helm/compose and the Android tree are unchanged from the verified `integrate/t3` state |

### Status

**T3: DEFERRED.**

- **Agent-side work:** complete — all T3 gaps except person UAT are closed and the final
  verification on `manual-qa-fix` `e49731e` is green; the manual-qa-fix branch was pushed to
  `origin/manual-qa-fix` at `10475b0`. Nothing further is pending from the agent.
- **Person-only remaining step (deferred):** supply the real company legal name, GSTIN, GST state
  and address in the target environment and complete
  `T3-company-tax-profile-UAT-checklist.md`; after confirmation the status becomes
  COMPLETE/CLOSED.
- **Out of scope:** BACKLOG-01.
