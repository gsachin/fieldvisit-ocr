# QA remediation progress — Wave 1A / Batch 1

**Prepared:** 2026-12-24
**Branch:** `manual-qa-fix` (working tree; changes are **not committed**)
**Source plan:** [`remediation-plan.md`](./remediation-plan.md) §3.1 (Wave 1A)

Scope of this batch: the 10 Wave 1A P0 items (RM-018, RM-019, RM-021, IU-040,
IU-048, MDA-299, RM-044, RM-029, MDA-263, MDA-269). The review-only restriction
was lifted for implementation at the user's direction. No historical review
records (`review_results.jsonl`, workbook copy) were edited.

## 1. Status

| Bug | Status | Summary |
|---|---|---|
| RM-018 | Fixed | `locked_change_request_stmt` defers the joined `centre` relationship and locks only `centre_change_requests` (`populate_existing` refresh). SQL-compile regression test added. PostgreSQL runtime test added (skips without a PG URL). |
| RM-019 | Harness added | `backend/tests/test_centres_postgres.py` runs against `TEST_POSTGRES_DATABASE_URL` (disposable schema per test); CI `backend-tests` job now starts `postgres:16-alpine` and sets the variable. |
| RM-021 | Post-fix assertions added | PostgreSQL tests assert single centre/address/audit rows + notification, replay idempotency, blank return note 422, return/reject paths, concurrent one-success/one-409. Runtime execution still needs a PostgreSQL run (see §4). |
| IU-040 | Fixed (backend) | `create_stock_transfer` validates requested quantity per `(material, condition)` bucket under the existing locks and rejects with `TRANSFER_SOURCE_INSUFFICIENT` (condition-specific message); `_apply_balance_delta` refuses to drive a transfer condition bucket negative. Tests added for the 50 new + 2 used scenario and the new-bucket case. |
| IU-048 | Backend prong fixed; UI prong deferred | Backend condition-bucket enforcement is the shared root (IU-040). Transfer-wizard preview/bucket figures/blocking state/allowed-action UI remain Wave 2 per the plan (§4.2). |
| MDA-299 | Fixed | Equipment row lock, pending-state guard (`409 EQUIPMENT_REVIEW_ALREADY_DECIDED`), reject note required server-side and in the dashboard action/form, `Idempotency-Key` claim/replay with same-key/different-body conflict. Tests added. |
| RM-044 | Fixed | Rejection cancels sibling pending steps; reissue cancels leftover pending rows from older batches; inbox/decide only accept the latest batch while the entity is `pending_approval`; cancellation audited. Multi-step + stale-row tests added. |
| RM-029 | Fixed | Strict shared date-window validation (`financeExportWindowError` / throwing `buildFinanceExportQuery`); page disables downloads and shows scope/audience; proxy returns 400 without calling the backend; tests updated. |
| MDA-263 | Fixed | Dashboard `CENTRE_ROLES` excludes `website_admin` (nav/route/pages/submissions unchanged); backend `CENTRE_READ_ROLES` gates centre list/detail/match/contact-verification GET (website admin denied, field app/approvers/inventory retained). Tests added. |
| MDA-269 | Fixed (duplicate) | Same change as MDA-263; closed together. |

## 2. Files changed

Backend:
- `backend/app/services/centres.py` — RM-018 scoped lock (`locked_change_request_stmt`).
- `backend/app/services/inventory.py` — IU-040 per-condition validation + bucket floor (and `stock_state_at_location(..., include_conditions=True)`).
- `backend/app/services/masters.py`, `backend/app/api/v1/masters.py` — MDA-299 lock/state guard/reject note/idempotency.
- `backend/app/services/commercial.py` — RM-044 cancellation/latest-batch/entity-status guards.
- `backend/app/api/deps.py`, `backend/app/api/v1/centres.py` — MDA-263/269 `CENTRE_READ_ROLES` / `require_centre_read`.
- Tests: `backend/tests/test_centres_postgres.py` (new), `backend/tests/test_centre_roles.py` (new), `backend/tests/test_mw19_stock_transfers.py` (+2 condition-bucket tests), `backend/tests/test_masters.py` (+4 review tests and idempotency keys on existing review calls), `backend/tests/test_commercial_slice_c.py` (+2 multi-step/stale-batch tests).

Dashboard:
- `dashboard/lib/finance-export.ts`, `dashboard/lib/finance-export.test.ts`, `dashboard/app/(app)/commercial/finance-export/page.tsx`, `dashboard/app/api/commercial/finance-export/route.ts` — RM-029.
- `dashboard/domain/access.ts`, `dashboard/domain/access.test.ts`, `dashboard/infrastructure/auth.ts`, `dashboard/infrastructure/dashboard-guards.test.ts`, `dashboard/app/(app)/centres/page.tsx`, `dashboard/app/(app)/centres/[id]/page.tsx` — MDA-263/269 `CENTRE_ROLES`.
- `dashboard/app/(app)/equipment/review/actions.ts`, `dashboard/components/ModelReviewForm.tsx` — MDA-299 dashboard reject-note validation and idempotency key.

CI:
- `.github/workflows/architecture.yml` — backend-tests job PostgreSQL service + `TEST_POSTGRES_DATABASE_URL` (RM-019).

## 3. Test evidence

Targeted runs (local, Windows, backend `.venv` / dashboard Node):
- `pytest tests/test_centres_postgres.py tests/test_centres.py tests/test_medium_low_defects.py -q` → passed; PG tests skipped (no URL).
- `pytest tests/test_mw19_stock_transfers.py -q` → 10 passed (includes new IU-040 tests).
- `pytest tests/test_masters.py -q` → 21 passed.
- `pytest tests/test_commercial_slice_c.py tests/test_approval_inbox.py tests/test_commercial_quotations.py -q` → 22 passed.
- `pytest tests/test_centre_roles.py tests/test_centres.py tests/test_centre_contact_verification.py tests/test_matching.py -q` → 24 passed.
- Dashboard: `npm run typecheck`, `npm run lint`, `npm run test` (206 passed), `npm run build` → passed; `npx vitest run lib/finance-export.test.ts` → 9 passed.
- Root checks: OpenAPI contract PASSED, architecture boundaries PASSED, route authorization matrix PASSED (164 routes), generated service OpenAPI current, contract parity OK.
- Pre-existing failures unchanged: `check_api_contract_registry.py` (`source.sha256` vs `docs/openapi.json`, recorded in the review baseline); `check_pii.py --all` reports 7 pre-existing GSTIN findings in `test_mw11_audit_history.py` / `test_mw14_audit_viewer_export.py` (none in changed files).

Full backend suite: see §5 (recorded on completion).

## 4. Environment-limited items (not claimed as runtime-verified)

- **PostgreSQL (RM-018/RM-019/RM-021):** no local PostgreSQL server or running Docker
  daemon was available, so the PostgreSQL integration tests were **skipped**
  locally. The SQL-compile regression test runs and passes on every backend test
  run. Run the PostgreSQL tests with:
  `TEST_POSTGRES_DATABASE_URL=postgresql+psycopg://<user>:<pass>@<host>:5432/<testdb>`
  (each test creates and drops its own schema; do not point at production). The
  CI backend-tests job now provisions `postgres:16-alpine` for this.
- **IU-040 data audit:** QA/prod databases were not available; the read-only
  check for existing negative `used_quantity` rows and the PostgreSQL
  concurrency verification remain to be run against a real database.
- **IU-048 UI:** preview always rendered/missing-row 0, New/Used bucket figures,
  blocking shortfall, `allowed_actions` links and per-line totals are Wave 2
  work (§4.2 of the plan), not done in this batch.
- **RM-029 extras not done:** date presets/side-by-side layout, all-dates export
  confirmation, and moving/relabelling the Commercial outbox admin panel were
  listed in the plan's fix description but are UX follow-ups; the P0 acceptance
  (invalid/reversed/half-invalid windows export nothing) is implemented and tested.
- **MDA-263 no-BRD-delta confirmation:** implemented per approved BRD v1.0 §2.3
  and control book §3.3 (Website: no centre master; catalogue publication only).
  No BRD delta granting website_admin centre access was found. Centre creation
  routes (proposals/change-requests) remain ungated per pending decision
  `d-iu-117`; website_admin still has no centre read access.

## 5. Full backend suite

Command: `backend/.venv/Scripts/python.exe -m pytest -q` (from `backend/`; started
after all backend application changes, before the two final IU-040 test cases
were appended to `test_mw19_stock_transfers.py`, which were then run separately
— 10 passed).

Result: **1 failed, 546 passed, 3 skipped** in 424.81s (3 skipped = the
PostgreSQL tests without `TEST_POSTGRES_DATABASE_URL`).

- Failure: `tests/test_reports.py::test_visit_report_filters_by_status_district_and_dates`
  (`date_to=yesterday` returned the visit just created). This is an
  environment/time-of-day flake unrelated to Wave 1A: the test computes
  `date.today()` in local time (IST, 2026-12-24 01:xx) while the reports
  service filters by UTC day boundaries (visit created 2026-12-23 ~19:45 UTC);
  the UTC-vs-local report date boundary is the existing IU-132 finding. No file
  changed in this batch touches reports, tickets or time handling. The 547
  collected tests include the 9 new/expanded tests added in this batch
  (`test_centres_postgres` 1 pass + 3 skip, `test_centre_roles` 2,
  `test_masters` +4, `test_commercial_slice_c` +2).
- Note: `pytest`'s non-zero exit was masked by the output pipe in the
  background runner; the summary line above is the authoritative result.

## 6. Batch 2 — Wave 1C: cycle-count silent edit loss (MDA-211, MDA-220, MDA-234)

**Status: fixed in the working tree (uncommitted).** Implemented **option (b)**
from the plan/review: a per-line FIFO save queue instead of the single-line
lock; the withdrawn Enter-then-blur duplicate-PATCH claim was not "fixed" and
a regression test now guards one PATCH per change.

| Bug | Change |
|---|---|
| MDA-211 | `CycleCountSheet` accepts edits for any line while another line saves, coalesces per-line values and PATCHes each settled change once. Per-line states: `queued` ("Unsaved — saving next…"), `saving` ("Saving…"), `saved` ("Saved <time>" on the line), `failed` ("Not saved — retry" pill + text + Retry button), `invalid` ("Not saved — check quantity" with the parse message). Typed-but-not-yet-blurred values show "Unsaved — leave the field or press Enter to save". Global toolbar shows Saving/queued/Unsaved changes/All changes saved only when nothing is unsaved. Submit is blocked while any line is queued/saving/failed/invalid or dirty, and guarded in the handler. |
| MDA-220 | Same shared queue/state implementation. Failure keeps the typed value and line pill "Not saved — retry"; saved time is per line and cleared when the line is edited; Retry re-queues the line. |
| MDA-234 | Duplicate root closed with MDA-211/MDA-220; race/one-PATCH guard tests added. |

Files:
- `dashboard/components/CycleCountSheet.tsx` — per-line save queue, per-line state UI, submit guard, retry.
- `dashboard/lib/cycle-counts.ts` — pure helpers `lineServerValue`, `lineHasUnsavedChanges`, `countHasUnsavedLines` and save-state types.
- `dashboard/app/globals.css` — `.count-line-failed` border.
- `dashboard/vitest.config.ts` — `@/` alias + automatic JSX + `components/**/*.test.ts` include (first component tests in the dashboard).
- `dashboard/lib/cycle-counts.test.ts` — helper tests (9 total in file).
- `dashboard/components/CycleCountSheet.test.ts` (new) — jsdom component tests with mocked server actions:
  1. slow save on line A + edit/blur line B → B is queued (not dropped), A response does not overwrite B's typed value, both PATCHed once, submit enabled after both save;
  2. server failure → "Not saved — retry" pill/text, typed value kept, submit blocked, Retry performs a second PATCH and recovers;
  3. invalid input → no PATCH, typed value kept, line parse error shown, submit blocked; correcting value saves;
  4. Enter then blur → exactly one PATCH (guard for the withdrawn duplicate-PATCH claim).

Verification:
- `npm run typecheck`, `npm run lint`, `npm run test` (26 files, 213 tests passed), `npm run build` — all pass.
- Not performed: authenticated-browser visual/keyboard checks at 390/768/1440px (no authenticated browser session available; Playwright suite remains login-a11y only). The component uses existing responsive CSS; `.count-line-failed` only changes border colour.

## 7. Batch 3 — Wave 2 G05 supplier receipts group (11 P0)

**Status: fixed in the working tree (uncommitted).** Batch 3 from the plan's
execution order (the decision-gated Wave 1B items RM-039/RM-048/MDA-302 remain
on hold pending DEC-01 / equipment read-scope decisions).

| Bugs | Change |
|---|---|
| IU-055, IU-059, MDA-151, MDA-182 | `resolveReceiptStockPreview` previews the **selected location only**: no fallback to `default_location_id` or `availability[0]`; a location without a projection row shows `on hand 0 → projected on hand <quantity>`; preview shows `As of <page-render time>`. Component regression tests cover the wrong-location scenario and the no-row 0→qty case. |
| MDA-150, MDA-181 | Selecting a material beyond the first 200 now pages the active catalogue with the backend keyset cursor (`/v1/materials?limit=200&cursor=…`, up to 100 pages) instead of failing lookup. Picker shows a count/truncation hint; search-result truncation hint; the receipts Material filter shows a hint when the first 200 are truncated. No backend contract change (no `GET /materials/{id}` existed). |
| MDA-152, MDA-183 | `Choose another material` link is built from live form state (`receiptPickerHref`) so supplier/GRN/invoice/date/line/location survive the picker round-trip; picker search/material links carry the same draft params. Tested in component + page tests. |
| MDA-153 | Quantity no longer `autoFocus` (picker scan input keeps focus for wedge scanning); Enter in a field moves to the next control (last field focuses Save receipt); Ctrl/Cmd+Enter submits `Save & add another`; `.receipt-form-grid` is single-column; receipt form inputs/selects/buttons and picker/receipt buttons get 44px minimum height; keyboard hint added. |
| MDA-149, MDA-180 | Dedicated `.receipt-picker` (4-col) and `.receipts-ledger` (7-col, horizontal overflow at mid widths) grids; `data-label` on every picker and receipt cell; mobile (≤760px) rows stack with visible labels via `::before`; picker "Receive this material" button no longer squeezed in a 110px column. |

Files:
- `dashboard/components/SupplierReceiptForm.tsx`
- `dashboard/app/(app)/inventory/receipts/page.tsx`
- `dashboard/lib/supplier-receipts.ts`
- `dashboard/app/globals.css`
- Tests: `dashboard/lib/supplier-receipts.test.ts` (+4 tests), `dashboard/components/SupplierReceiptForm.test.ts` (new, 5 tests), `dashboard/components/ReceiptsPage.test.ts` (new, 3 tests).

Verification:
- `npm run typecheck`, `npm run lint`, `npm run test` (28 files, **227 tests passed**), `npm run build` — all pass.
- Not performed: authenticated-browser visual checks at 390/768/1440px (no authenticated session). Layout/markup is covered by the page test (classes, cell data labels, hints) and CSS review; pixel/scroll widths unmeasured.
- Out of this batch: save & add another still drops `grn_line_no` / detail re-record params (IU-058/IU-060, G05 P2); receipt list location filter/search/total/page-size (IU-061); cost/Location picker kind (IU-068); etc.

## 8. Batch 4 — Wave 2 G04 stock transfers group (6 P0)

**Status: fixed in the working tree (uncommitted).**

| Bugs | Change |
|---|---|
| IU-015, IU-023, IU-041, MDA-192 | New pure `resolveTransferLinePreview` + `resolveTransferMaterialShortfalls` mirror the backend's total-available and per-condition-bucket rules. The wizard always renders a source/destination preview for the selected locations (including missing rows as on-hand 0, "no stock record"); the projected after-dispatch figure is no longer clamped; a typed warning shows `Only X available … — Short by N` (material total or selected condition bucket); Dispatch is disabled while any line is short/blocked (and `handleSubmit` re-checks); preview shows `Stock preview as of <page-render time>`. |
| IU-035 | Preview is condition-aware (`new_quantity` vs `used_collected_quantity` capped by total `available`), missing rows treated as 0; destination shows on-hand and selected-condition stock before/after receipt; dispatch summary lists every line (code/name/qty/unit/condition) with totals by unit. Backend condition-bucket enforcement was landed in Batch 1 (IU-040); QA-104 dataset remains unavailable (fixture claim stays Blocked). |
| IU-028 | List and Lines tables use dedicated `.transfers-ledger` (7-col) and `.transfer-lines-ledger` (6-col) grids with `data-label` on every cell and stacked mobile labels (≤760px, overflow handling at mid widths). Mixed-unit sums replaced with `formatUnitQuantities` per-unit breakdowns in the list Lines/In transit cells, detail subtitle, in-transit pill and Lines panel aside; zero in-transit renders `—`. 390px shell `scrollWidth` measurement remains Blocked pending an authenticated browser session. |

Files:
- `dashboard/lib/transfers.ts` — preview helpers, per-material total shortfall, per-unit totals (`groupQuantitiesByUnit`, `formatUnitQuantities`, `formatTransferQuantity`).
- `dashboard/components/TransferWizard.tsx` — preview UI, shortfall/disabled dispatch, as-of text, expanded summary.
- `dashboard/app/(app)/inventory/transfers/new/page.tsx` — passes `previewAsOf`.
- `dashboard/app/(app)/inventory/transfers/page.tsx`, `dashboard/app/(app)/inventory/transfers/[id]/page.tsx` — grids, labels, mixed-unit breakdowns, data-label cells.
- `dashboard/app/globals.css` — transfer grids/mobile labels/preview/summary styles.
- Tests: `dashboard/lib/transfers.test.ts` (+7 tests, 12 total), `dashboard/components/TransferWizard.test.ts` (new, 4 tests), `dashboard/components/TransfersPages.test.ts` (new, 2 tests).

Verification:
- `npm run typecheck`, `npm run lint`, `npm run test` (30 files, **240 tests passed**), `npm run build` — all pass.
- Not performed: authenticated-browser visual/keyboard checks and 390/768/1440px `scrollWidth` measurements (no authenticated session); QA-104 mixed-condition dataset still unavailable. 390px shell overflow stays Blocked per the review.

## 9. Batch 5 — Wave 2 G09 centre queue / duplicates / readiness / correction (12 P0)

**Status: fixed in the working tree (uncommitted).**

| Bugs | Change |
|---|---|
| MDA-073 | `GET /v1/change-requests` now returns scoped `counts` per status (approver: all; non-approver: own requests, respecting kind/centre/requester filters). Queue header shows the real status total and tabs read `Pending (N) · Approved (N) · Returned (N) · Rejected (N)`. |
| MDA-074 | Queue pages at 50 with the backend cursor: `Load older` preserves status, `Newest first` resets, URL carries cursor, aside shows `N shown of total`; 101st+ request reachable. |
| MDA-075 | Validated `returnTo` (`/queue` status/cursor only, same-app) is threaded through row links, detail crumb/back, retry link and decision redirects (`#queue-result`); untrusted values fall back to status-only. |
| MDA-076 | Decision redirect carries `decided` + `request`; queue fetches the request and renders a named banner (centre name + outcome) with `Open centre record` / `Open request` links and `Back to pending (N left)`. |
| MDA-077 | `DecisionForm` moved to `useActionState` with a controlled reviewer note (preserved on error), inline validation errors, final-decision confirmation dialogs for Return/Reject/Link/Reject-as-duplicate, and a stable hidden `Idempotency-Key` per mounted form (reused on retry). |
| MDA-100 | Reject (and reject-as-duplicate) now require a non-blank note server-side; centre decision notifications enqueue `recipient_user_id`/`recipient_phone`/`event`/`dedupe_key` with curated titles/summaries so they appear in the requester `/notifications` inbox; outcome banner + Back to pending count; stable idempotency key. Tests cover inbox title/summary. |
| MDA-078, MDA-090, MDA-097 | `GET /v1/change-requests/{id}` includes server-side `readiness` for pending requests: mandatory fields, tax IDs, centre-code availability, centre version/stale check, duplicate matches (amber) plus blockers. Queue detail renders an **Approval readiness** checklist; Approve is disabled on red blockers (with an explanatory banner and Return guidance); stale version callout shown. |
| MDA-096 | Added `duplicate_of_centre_id` column (migration `0041`) + `duplicate_candidate_id`/`duplicate_of_centre_id` in `ProposalOut`. Decision API accepts `link_duplicate` / `reject_duplicate` with `duplicate_centre_id` (no new centre created; link resolution recorded; audited; requester notified). Plain Approve is gated with `409 DUPLICATE_MATCH_UNACKNOWLEDGED` when matches/flagged duplicate exist unless `duplicate_acknowledged=true` (audited). UI exposes stored flagged duplicate, candidate select, Link to this centre, Reject as duplicate, and an explicit acknowledgement checkbox before Approve. Merge remains unsupported (deferred decision). |
| MDA-098 | Centre detail now has a **Propose correction** form (current vs proposed hints, only changed centre/address fields sent, required validation, inline errors, preserved values on failure, idempotent POST to `/v1/centres/{id}/change-requests`, lands in the same queue) and a **Contact verification** panel (status/masked phone/expiry/attempts; issue + verify forms only for approval roles; status-only for others). |
| MDA-099 | Queue detail adds **Previous requests for this centre** (`GET /v1/change-requests?centre_id=`), current vs prepared centre version, stale warning, last approved change, and audit/version-history link (`/audit?entity=centre&entity_id=`) for audit roles. Centre detail Record panel adds version/last approved/history link and a Change requests panel. |

Files:
- Backend: `app/db/models/master.py`, `migrations/versions/0041_centre_change_request_duplicate_of.py`, `app/api_schemas/centres.py`, `app/services/centres.py`, `app/services/notifications.py`, `app/api/v1/change_requests.py`, `tests/test_g09_queue.py` (new, 4 tests).
- Contracts: `docs/openapi.json` updated via `check_openapi_contract.py --update`, `architecture/api_contract_registry.json` sha/counts refreshed (fixes the prior sha mismatch), all `contracts/openapi/*.yaml` regenerated, `docs/sdlc/plan-state.md` and `22-codebase-status-review.md` doc counts refreshed.
- Dashboard: `lib/queue.ts` (+ tests), `lib/centre-correction.ts` (+ tests), `app/(app)/queue/page.tsx`, `app/(app)/queue/[id]/page.tsx`, `app/(app)/queue/[id]/actions.ts`, `components/DecisionForm.tsx`, `app/(app)/centres/[id]/page.tsx`, `app/(app)/centres/[id]/actions.ts` (new), `components/CentreCorrectionForm.tsx` (new), `components/ContactVerificationPanel.tsx` (new), `domain/types.ts`.
- Tests: `components/DecisionForm.test.ts` (4), `components/QueuePages.test.ts` (5), `components/CentreDetail.test.ts` (5), `lib/queue.test.ts` (4), `lib/centre-correction.test.ts` (5).

Verification:
- Dashboard: `npm run typecheck`, `npm run lint`, `npm run test` (35 files, **263 tests passed**), `npm run build` — all pass.
- Backend targeted: `pytest tests/test_g09_queue.py tests/test_centres.py tests/test_mw10_approval_notifications.py tests/test_mw16_notification_inbox.py tests/test_centre_contact_verification.py -q` → **35 passed**.
- Contracts: OpenAPI strict PASSED; API contract registry PASSED; generated service OpenAPI current (12 files); route authorization matrix PASSED; doc counts match the tree.
- Full backend suite: recorded in §10 after completion.
- Limitations: merge-kind duplicate resolution remains unsupported (explicitly deferred in the plan); `d-iu-117` submitter-role policy for correction requests is still undecided (centre form/action use `CENTRE_ROLES`; backend POST retains existing actor resolution); migration `0041` was added but not applied to any live DB in this environment; browser visual/keyboard checks not run.

## 10. Full backend suite after Batch 5 (G09)

Command: `backend/.venv/Scripts/python.exe -m pytest -q` (from `backend/`, after
all G09 backend changes).

Result: **1 failed, 552 passed, 3 skipped** in 423.00s.

- The 3 skipped are the PostgreSQL integration tests without
  `TEST_POSTGRES_DATABASE_URL`.
- The single failure is the same pre-existing time-of-day flake reported in
  §5: `tests/test_reports.py::test_visit_report_filters_by_status_district_and_dates`
  (`date_to=yesterday` mixes local `date.today()` with UTC report day
  boundaries — IU-132; unrelated to G09 and reproduces in isolation).
- `python -m pytest scripts/tests -q` (from repo root): **170 passed** (the
  prior `source.sha256` registry failure is resolved by the snapshot/registry
  refresh).
- `alembic upgrade head` on a scratch SQLite database reached revision `0041`
  cleanly (migration adds `duplicate_of_centre_id`).
