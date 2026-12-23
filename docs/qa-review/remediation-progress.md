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

## 11. Batch 6 — Wave 2 G06 cycle-count scanner and recovery UX (7 P0)

**Status: fixed in the working tree (uncommitted).** MDA-221 (draft/preview
model + recount lock) remains Decision needed and was not implemented.

| Bugs | Change |
|---|---|
| MDA-210, MDA-217, MDA-232 | Scanner-first count sheet: `#count-scan-input` autofocuses whenever an in-progress sheet mounts or starts; `.count-sheet-toolbar` is sticky (`position: sticky; top: 0; z-index: 20`, max-height 72dvh with scroll) and responsive down to 390px (stacked 44px actions). Enter in a quantity saves and returns focus to the scan bar (`Alt+Enter` keeps next-line keyboard entry); the scan bar hint documents this. `handleScan` opens a unique exact barcode/part/code match, keeps the filter and shows `N count lines match “…” — choose a line below or scan the exact barcode` for ambiguous multi-matches instead of silently jumping to `matches[0]`, and no-match still shows the existing error. Quantity inputs reject non-numeric keys and detect keyboard-wedge bursts (6+ keys within 45ms per gap) typed while a quantity has focus, restore the field's previous value, redirect the accumulated characters into the scan bar and suppress the blur save. |
| MDA-218 | Condition is now a prominent pill badge inside the line `<h3>` heading (`New` teal / `Used / collected` amber) and removed from muted meta text; unit remains on the label and meta. |
| MDA-219 | Each line row adds persistent inline help (`Counted zero = checked, found none (records 0; any difference from expected creates a variance adjustment on submit). Not counted = skipped (excluded from submit).`) linked by `aria-describedby` to the input and both action buttons, plus button `title` tooltips. Status pill label now includes the user's counted value where present (`Counted · 0`, `Match · 10`, `Variance · 7`, blind-safe — expected/variance are never added); local saving/queued/failed labels unchanged. |
| MDA-222 | Backend: `AppError` supports a structured `extra` problem extension; `COUNT_STOCK_CHANGED` now returns `stale` with snapshot time, stale lines (code/name, condition, unit, snapshot vs current expected, counted flag/quantity) and supporting movements (id/type/material/condition/signed qty/timestamps), keeping legacy `fields`. Added read-only `GET /v1/inventory/counts/{count_id}/refresh-preview` (`StockCountRefreshPreviewOut`) for `INVENTORY_ROLES`; refresh response adds `cleared_line_ids` and `cleared_counted_line_count` (additive fields on `StockCountSessionOut`). Dashboard: toolbar shows `Snapshot captured <time>` and a `Refresh snapshot` button; preview opens a confirmation dialog listing the N counted lines that will be cleared before refresh. Structured stale errors render changed-line cards with `Jump to line` anchors/highlighting, friendly movement rows linking to `/inventory/{id}`, and a `Refresh & recount N line(s)` CTA; raw field bullets are hidden when structured details exist. After refresh, cleared counted lines get a `Recount needed` pill/amber edge until the next saved change, with a summary notice. |
| MDA-233 | Cycle-count list Variances cell uses `countListMatchLabel`: blind draft/in-progress rows show `Hidden (blind)` + `Matches hidden until submit` instead of `0 match`; submitted/closed rows and blind-off rows show the real match count. Backend tests assert `match_count == 0` while a blind session is in progress (including after a counted line PATCH) and the real count after submit. |

Files:
- Backend: `app/api/errors.py` (optional `extra` extension), `app/api_schemas/inventory.py` (`StockCountStaleLineOut`, `StockCountStaleMovementOut`, `StockCountRefreshPreviewOut`, additive `StockCountSessionOut.cleared_*` fields), `app/services/inventory.py` (`_stale_count_details` enriched, `_stale_payload`, `preview_count_refresh`, refresh returns cleared ids), `app/api/v1/inventory.py` (refresh-preview GET; refresh payload + route schema), `tests/test_mw20_cycle_counts.py` (blind match_count + stale structured/preview/cleared assertions).
- Contracts: `docs/openapi.json` updated (`--update`; 135 paths / 164 operations / 210 schemas, additive only), `architecture/api_contract_registry.json` sha/counts/operation refreshed, all `contracts/openapi/*.yaml` regenerated, `architecture/route_authorization_matrix.json` classifies the new GET route, `docs/sdlc/plan-state.md` and `22-codebase-status-review.md` refreshed via `update_doc_counts.py --write`.
- Dashboard: `components/CycleCountSheet.tsx`, `lib/cycle-counts.ts`, `app/(app)/inventory/cycle-counts/actions.ts` (`previewRefreshCountAction`, stale details in `failure`), `app/(app)/inventory/cycle-counts/page.tsx` (blind match label), `domain/types.ts` (`cleared_line_ids`, `cleared_counted_line_count`), `infrastructure/api.ts` (`ApiError.extra` preserves problem extensions), `app/globals.css` (sticky toolbar, condition badges, help text, stale cards, recount/highlight styles, ≤820px stack/44px actions), `vitest.config.ts` (`app/**/*.test.ts` include).
- Tests: `components/CycleCountSheet.test.ts` (+7 G06 tests including the 40-line scanner-only loop; 11 total), `components/CycleCountPages.test.ts` (new, blind list rows), `app/(app)/inventory/cycle-counts/actions.test.ts` (new, stale extension + preview action), `infrastructure/api.test.ts` (+1 extension test), `lib/cycle-counts.test.ts` (+4 helper tests; 13 total). Also replaced the GSTIN/PAN-shaped literals in `lib/centre-correction.test.ts` (from Batch 5) with clearly synthetic placeholders so `check_pii.py --all` returns to the 7 pre-existing backend test findings only.

Verification:
- Dashboard: `npm run typecheck`, `npm run lint`, `npm run test` (37 files, **278 tests passed**), `npm run build` — all pass.
- Backend targeted: `pytest tests/test_mw20_cycle_counts.py -q` → **6 passed**.
- Contracts/checks: OpenAPI strict PASSED (0 breaking, 6 additive); API contract registry PASSED; generated service OpenAPI current; contract parity OK; route authorization matrix PASSED (165 routes); architecture boundaries PASSED; doc counts match.
- Full backend suite: **1 failed, 552 passed, 3 skipped** — same pre-existing IU-132 timezone flake in `test_reports.py::test_visit_report_filters_by_status_district_and_dates`; the 3 skips are PostgreSQL tests without `TEST_POSTGRES_DATABASE_URL`.
- Limitations: no authenticated browser session, so visual/keyboard/scroll checks at 390/768/1440px were not run (markup/CSS and jsdom focus/wedge tests cover the logic). Wedge detection is a heuristic (≥6 printable keys with each inter-key gap ≤45ms) and ignores non-numeric keys in quantity inputs. `Recount needed` is in-session (from refresh `cleared_line_ids`/preview) and clears on the next saved line change; it does not survive a full page reload, and no schema migration was added for it. `MDA-221` stays on the decision backlog.

## 12. Batch 7 — Wave 2 G10 equipment model review UX (5 P0)

**Status: fixed in the working tree (uncommitted).**

| Bugs | Change |
|---|---|
| MDA-016 | Review cards now show the nameplate photo from `EquipmentOut.nameplate_attachment_id` as a thumbnail/link to `/api/attachments/{id}` (opens full size in a new tab, accessible alt), or an explicit `No nameplate photo` state. Backend `_ensure_attachment_access` now allows `MODEL_REVIEW_ROLES` (and the equipment creator) to read an equipment-linked attachment even when it has no submission/ticket scope. |
| MDA-017 | Review queue keeps `q` + validated `cursor` context (`parseReviewQueueParams`/`sanitizeReviewReturnTo`/`buildReviewSuccessRedirect`), adds cursor paging (`Load older`/`Newest first`) and redirects after a decision back to the same queue URL with `#review-queue`; the success banner names the decided equipment (`equipment_label`) and linked catalogue model (`model_label`). Errors stay inline so position is not lost. Undo is not offered because the backend review is one-way (second decision returns `409 EQUIPMENT_REVIEW_ALREADY_DECIDED`). |
| MDA-018 | `ModelReviewForm` now uses `useActionState`; client validation blocks Link without a model and Reject without a note before submit. Server/API errors return state (`fieldErrors` mapped from backend `model_id`/`note`/`decision`) and render beside the affected field, preserving decision, selected model and note values; general errors clear when editing. A stable per-form `Idempotency-Key` is reused on retry. |
| MDA-019 | Decision options and inline consequence copy state outcomes: Link replaces printed text with the selected catalogue model and approves; Approve printed text keeps free text with no catalogue link; Reject flags the text and requires a reason. The catalogue model picker is disabled (and not submitted) outside Link; Reject opens a confirmation dialog naming the equipment and reason before `Confirm rejection`. Submit labels match the chosen outcome. |
| MDA-292 | Cards add nameplate photo/no-photo state, asset reference, status, install date, warranty until, printed and linked catalogue model details (code · name), centre as a link to `/centres/{id}` using API `centre_name` (no 200-centre cap), created-by, absolute created date-time plus relative age, and reviewed-by/at/note when present. Backend `EquipmentOut` adds additive `centre_name`, `created_by`, `created_by_name`, `model_reviewed_by_name`; migration `0042` adds nullable `equipment.created_by` (FK users SET NULL) and backfills from the earliest `equipment.created` audit row. |

Files:
- Backend: `app/db/models/master.py`, `migrations/versions/0042_equipment_created_by.py` (new), `app/api_schemas/masters.py`, `app/services/masters.py`, `app/api/v1/submissions.py`, `tests/test_masters.py` (context assertions + equipment-only nameplate access test).
- Contracts: `docs/openapi.json` updated (`--update`; 0 breaking / 4 additive properties), `architecture/api_contract_registry.json` sha refreshed, all `contracts/openapi/*.yaml` regenerated, `docs/sdlc/plan-state.md` and `22-codebase-status-review.md` refreshed.
- Dashboard: `lib/model-review.ts` (new), `app/(app)/equipment/review/page.tsx`, `app/(app)/equipment/review/actions.ts`, `components/ModelReviewForm.tsx`, `domain/types.ts`, `app/globals.css` (card grid/nameplate/no-photo, ≤820px stack).
- Tests: `lib/model-review.test.ts` (new, 6), `components/ModelReviewForm.test.ts` (new, 7), `components/EquipmentReviewPage.test.ts` (new, 4), `app/(app)/equipment/review/actions.test.ts` (new, 5).

Verification:
- Dashboard: `npm run typecheck`, `npm run lint`, `npm run test` (41 files, **300 tests passed**), `npm run build` — all pass.
- Backend targeted: `pytest tests/test_masters.py tests/test_submissions.py -q` → **36 passed**; full suite **1 failed, 553 passed, 3 skipped** — same pre-existing IU-132 timezone flake in `test_reports.py::test_visit_report_filters_by_status_district_and_dates`; skips are PostgreSQL tests without `TEST_POSTGRES_DATABASE_URL`.
- Migration `0042` upgrade → downgrade to `0041` → upgrade on scratch SQLite succeeded; `alembic upgrade head` reaches `0042`.
- Contracts/checks: OpenAPI strict PASSED; API contract registry PASSED; generated service OpenAPI current (12 files); contract parity OK; route authorization matrix PASSED; architecture boundaries PASSED; doc counts match. PII scan shows only the 7 pre-existing backend test findings.
- Limitations: no authenticated browser session, so visual/keyboard checks at 390/768/1440px were not run (markup/CSS and jsdom form/card tests cover logic). Undo of a model review is not implemented (backend has no reverse action). Date-time rendering uses the existing shared `formatDateTime` helper; IST display remains tracked under RM-012. Equipment read-scope policy remains the separate MDA-302 decision gate.

## 13. Batch 8 — Wave 2 G12 commercial workspace (4 P0)

**Status: fixed in the working tree (uncommitted).**

| Bugs | Change |
|---|---|
| MDA-119 | Register rows now open `/commercial/quotations/{id}` (quote identifier + chevron link) instead of `/tickets/{ticket_id}`; the ticket link is secondary and only rendered when the signed-in role can open tickets (`TICKET_APPROVER_ROLES`). New quotation detail page shows quotation summary, lines, GST split/total breakdown, PDF status + download link via new BFF proxy `/api/commercial/quotations/[id]/pdf` (checks `APPROVER_ROLES`, forwards actor, private/no-store/nosniff), quotation approval chain, linked PO (resolved via register ticket lookup + `GET /v1/purchase-orders/{id}`) with PO lines/mismatch/exception/approval chain, delivery/send history and parts releases from new `GET /v1/quotations/{id}/releases` (ticket view scope). PO cell links to `#purchase-order`. |
| MDA-120 | Register replaces the two status chip strips with a compact GET filter bar: search `q` (new backend register search over quote number, ticket code, centre name, CRM id and PO number), quote status (now accepts `pending_approval`), PO status (now accepts `pending_approval`), centre select (first 200 centres + selected-ID fallback), engineer UUID, From/To dates, Min/Max value in rupees (converted to paise for the API). URL-persisted state, applied-filter chips each removing one filter and resetting cursor, Clear all/Clear filters, validation errors (bad dates/order/UUID/amounts/cursor) that block the fetch, and Next/Newest-first pagination preserving every filter. |
| MDA-121 | Added scoped KPI/ageing summary API `GET /v1/commercial/register/summary` (`CommercialRegisterSummaryOut`) sharing the register's role/filter scope (paging excluded): quotation count, accepted count/value, latest-PO approved count/value, accepted-with-approved-PO count, converted basis points (accepted with approved latest PO ÷ accepted; null when no accepted quotes), mismatch count/total, expiring-in-7-days count and `as_of_date`. Register shows a five-card KPI row (Accepted ₹, PO approved ₹, Converted %, Mismatches, Expiring in 7 days) with explicit definitions; summary failure degrades without hiding register rows. Subtitle now states conversion for the current filtered scope. |
| MDA-122 | Status-aware quote identifier (`Pending approval · no number yet`, `Amended draft · no number yet`, `Draft · no number yet`, or issued number), visible version badge `v{version}`, and two distinct empty states: filtered no-results with a `Clear filters` CTA vs truly empty `No quotations yet`. |

Files:
- Backend: `app/api_schemas/commercial.py` (`CommercialRegisterSummaryOut`), `app/services/commercial.py` (shared `_commercial_register_stmt` with `q` search, `summarize_commercial_register`, `list_parts_releases`), `app/api/v1/commercial.py` (`q` param, `/commercial/register/summary`, `/quotations/{quotation_id}/releases`, pending_approval status filters), `tests/test_g12_commercial.py` (new, 2 tests covering q search, scoped KPI/mismatch/expiry, summary status filter, other-user empty scope and releases list).
- Contracts: `docs/openapi.json` updated (`--update`; 0 breaking / 4 additive: 2 paths + optional `q` + summary schema; 137 paths / 166 operations / 211 schemas), `architecture/api_contract_registry.json` sha/counts/operations refreshed, all `contracts/openapi/*.yaml` regenerated, `architecture/route_authorization_matrix.json` classifies both new GET routes (167 routes), `architecture/boundaries.json` baseline adds the new detail page's api/auth edges, `docs/sdlc/plan-state.md` and `22-codebase-status-review.md` refreshed.
- Dashboard: `lib/commercial-register.ts` (new: filter parsing/query/href, chips, quote identifiers/version, KPI card formatting), `app/(app)/commercial/page.tsx`, `app/(app)/commercial/quotations/[id]/page.tsx` (new), `app/api/commercial/quotations/[id]/pdf/route.ts` (new), `components/ui/EmptyState.tsx` (optional action slot), `domain/types.ts` (register summary, quotation/PO/approval/delivery/release types), `app/globals.css` (KPI row, compact filter bar, chips, version badge, detail tables, mobile stacking).
- Tests: `lib/commercial-register.test.ts` (new, 6), `components/CommercialRegisterPage.test.ts` (new, 6), `components/CommercialDetailPage.test.ts` (new, 4), `app/api/commercial/quotations/[id]/pdf/route.test.ts` (new, 3).

Verification:
- Dashboard: `npm run typecheck`, `npm run lint`, `npm run test` (45 files, **319 tests passed**), `npm run build` — all pass.
- Backend targeted: `tests/test_g12_commercial.py` **2 passed**; `tests/test_commercial_slice_b.py test_commercial_slice_c.py test_commercial_quotations.py` **23 passed**; full suite **1 failed, 555 passed, 3 skipped** — same pre-existing IU-132 timezone flake in `test_reports.py::test_visit_report_filters_by_status_district_and_dates`; skips are PostgreSQL tests without `TEST_POSTGRES_DATABASE_URL`.
- Contracts/checks: OpenAPI strict PASSED; API contract registry PASSED; generated service OpenAPI current (12 files); contract parity OK; route authorization matrix PASSED (167 routes); architecture boundaries PASSED; doc counts match. PII scan checked after edits (only the 7 pre-existing backend test findings).
- Limitations: no authenticated browser session, so visual/keyboard checks at 390/768/1440px were not run (page/CSS and jsdom tests cover logic/markup). Engineer filter is a UUID input because the dashboard approver roles have no user-list API (only system_admin can list users). Register/detail remain read-only (no quote/PO create/edit/issue/accept/release UI — separate G12 backlog items). Register detail resolves only the latest linked PO via the register lookup. KPI conversion is defined as accepted quotations with an approved latest PO over accepted quotations in the filtered scope; expiry uses UTC `as_of_date` and quotes with `valid_until` within today..today+7 inclusive.

## 14. Batch 9 — Wave 2 G11 models and service types (10 P0)

**Status: fixed in the working tree (uncommitted).**

| Bugs | Change |
|---|---|
| MDA-037 | Added Create model panel at top of `/admin/models` using existing `POST /v1/models` (product code, name, brand, family, public description, active, published) with client/action validation and inline state. `/equipment/review` cards without a catalogue link now deep-link to `/admin/models?name=<typed model text>#create-model`, prefilling the create form name. Backend `POST /v1/models` role gate aligned from `require_approver` (incl. reporting_manager) to `require_master_data`; negative/positive role tests added. |
| MDA-038 | Create and edit model forms show verified inline consequences: Product code permanent identifier (appears as Name · Code in pickers, cannot be edited later); Brand used as equipment Make only when Make is blank (existing Make kept); Inactive hides from equipment entry and the model-review link picker while existing equipment stays linked; Publish saves the flag/description for the website catalogue while the public catalogue is not live yet. |
| MDA-039 | Model edit/create forms are client `useActionState` forms: inline `Saved`/created banner names the model (`Anita XRay 500 updated.` / `created.`), inline field errors from validation/API (`MODEL_ALREADY_EXISTS` → Product code), typed values/position preserved on error, and no full-page redirect/wipe; dirty indicator shown. |
| MDA-040 | `/admin/models` is URL-driven: search box (`q`) and All / Active / Inactive / Published tabs persist in the URL and preserve each other; backend `GET /v1/models` adds additive `active` and `website_published` query filters; list requests limit=200 and shows `Showing the first 200 models — refine…` when capped; filtered vs truly empty states with Clear filters. |
| MDA-041 | Model `Status` Active→Inactive opens a confirmation dialog (`Deactivate <Name>?`) showing the hide-from-pickers consequence and `Used by N equipment records` (additive `ModelOut.equipment_usage_count` via batched count); `Keep active`/Escape leaves the record active and resets the picker; only `Deactivate model` PATCHes `active=false`. |
| MDA-053 | Service-type create/update forms return inline saved state in the same panel and name the record (`Calibration updated.` / `Calibration created.`); saved banner receives focus (no redirect/top jump); panel ids `service-type-<id>` remain in place. |
| MDA-054 | Service-type forms preserve typed values and render inline field errors (duplicate code `SERVICE_TYPE_ALREADY_EXISTS` → Code field, checklist errors → Checklist, label errors inline) instead of `?error=` redirects. Buttons disable with `Creating…`/`Saving…` while pending; create sends a stable per-form Idempotency-Key and backend `POST /v1/service-types` supports optional claim/replay (`Idempotent-Replay`), so double submits are safe. |
| MDA-055 | Replaced checklist textarea with a row editor: per-item inputs, Add item, Remove, Move up/down, Enter inserts a row after the current one, live `N items · max 50` counter and per-row `n/200` count, per-row errors for >200 chars and duplicates shown before submit (submit blocked), blank rows documented as ignored, and live `Engineers will see: ☐ …` preview. |
| MDA-056 | Service-type copy now matches backend: Code explains permanent use in tickets/reports and lower-case space/hyphen→underscore normalisation, with label-based code suggestion, live `Will be saved as <normalised>` preview and client pattern check; Requires manager approval explains On = Pending approval/Off = Approved unless an active approval rule applies, plus effective-result and `An approval rule may still require approval` hint; Status explains Inactive hides from the field app visit-purpose picker while existing tickets keep their service type; Label hint added. |
| MDA-057 | Active→Inactive service-type change opens a confirmation dialog with the picker/legacy-ticket consequence; `Keep active` leaves it active and resets the picker, `Deactivate service type` saves. Each panel is an independent `useActionState` client form with dirty indicator and `beforeunload` warning; saving one panel returns inline state without page reload, so unsaved edits in another panel stay intact. |

Files:
- Backend: `app/api_schemas/masters.py` (`ModelOut.equipment_usage_count`), `app/services/masters.py` (`_model_usage_counts`, usage in `serialize_model`, `active`/`website_published` list filters), `app/api/v1/masters.py` (POST `/models` `require_master_data`, GET `/models` additive filters, optional Idempotency-Key replay on POST `/service-types`), `tests/test_g11_masters.py` (new, 3 tests: model-role gate, filters/usage count; service-type idempotent replay).
- Contracts: `docs/openapi.json` updated (`--update`; 0 breaking / 3 additive: GET `/models` `active` + `website_published` params and `ModelOut.equipment_usage_count`; counts unchanged 137/166/211), `architecture/api_contract_registry.json` sha refreshed, all `contracts/openapi/*.yaml` regenerated, `architecture/route_authorization_matrix.json` POST `/models` roles/scope updated, `architecture/boundaries.json` baseline adds the four new admin form → app action edges, doc counts refreshed.
- Dashboard: `lib/model-admin.ts` (+ tests), `lib/service-types-admin.ts` (+ tests), `app/(app)/admin/models/{page,actions}.ts`, `app/(app)/admin/service-types/{page,actions}.ts`, `components/{ModelCreateForm,ModelEditForm,ChecklistEditor,ServiceTypeCreateForm,ServiceTypeEditForm}.tsx`, `app/(app)/equipment/review/page.tsx` (deep link to create model with prefilled name), `domain/types.ts` (`Model.equipment_usage_count`), `app/globals.css` (checklist editor/rows/counter/preview/dirty/tab styles).
- Tests: `lib/model-admin.test.ts` (new, 4), `lib/service-types-admin.test.ts` (new, 6), `components/ModelAdminForms.test.ts` (new, 7), `components/ServiceTypeAdminForms.test.ts` (new, 8), `components/AdminMastersPages.test.ts` (new, 5), `app/(app)/admin/models/actions.test.ts` (new, 5), `app/(app)/admin/service-types/actions.test.ts` (new, 6).

Verification:
- Dashboard: `npm run typecheck`, `npm run lint`, `npm run test` (52 files, **360 tests passed**), `npm run build` — all pass.
- Backend targeted: `tests/test_g11_masters.py` **3 passed**; `tests/test_masters.py tests/test_admin.py tests/test_mw13_security.py` **49 passed**; related subset with `test_mw14_audit_viewer_export.py` **57 passed**.
- Full backend suite: **2 failed, 557 passed, 3 skipped** — (1) the known pre-existing IU-132 timezone flake `test_reports.py::test_visit_report_filters_by_status_district_and_dates`; (2) `test_mw14_audit_viewer_export.py::test_audit_csv_helpers_mask_future_role_and_neutralise_cells`, which passes in isolation and in the related subset (order/parallel-sensitive flake in untouched audit export code; no G11 file touches audit). 3 skips are PostgreSQL tests without `TEST_POSTGRES_DATABASE_URL`.
- Contracts/checks: OpenAPI strict PASSED; API contract registry PASSED; generated service OpenAPI current (12 files); contract parity OK; route authorization matrix PASSED (167 routes); architecture boundaries PASSED; doc counts match; PII scan checked after edits (only the 7 pre-existing backend test findings).
- Limitations: no authenticated browser session, so 390/768/1440px visual/keyboard checks were not run (component/page tests and CSS cover markup/logic). Model creation is a top panel rather than a drawer; deep link prefill supplies the typed name only (code/brand/family chosen by the admin). `/admin/models` remains capped at 200 rows with an explicit warning rather than adding a breaking response pagination shape to `GET /v1/models`. Service-type create idempotency is optional so existing callers without the header still work. Dirty `beforeunload` warning is per panel (multiple dirty panels install equivalent handlers).

## 15. Batch 10 — Wave 2 G07 inventory landing failure states (1 P0)

**Status: fixed in the working tree (uncommitted).** This completes every non-decision QA P0; the remaining five P0s are decision-gated (`MDA-184`, `MDA-221`, `MDA-302`, `RM-039`, `RM-048`), plus the P1/P2/P3 backlog and parked decisions.

| Bug | Change |
|---|---|
| IU-003 | `/inventory` now tracks each fetch independently and never converts a failed fetch into a successful-looking empty state: pending rows failure shows an error/retry banner in the pending panel and suppresses `No material movements waiting`; pending-summary failure shows an error/retry banner (and no false total count in the header/pager); stock availability failure shows an error/retry banner and hides the stock table, `No stock recorded yet` empty state, stock-entry links and the header `Record stock movement` CTA; low-stock summary failure hides summary cards with an error/retry banner while the successfully loaded table still renders; unassigned-balance failure shows an error/retry banner and suppresses the empty state/entry CTAs (loaded stock rows still render alongside the warning); ledger failure shows an error/retry banner and suppresses both ledger empty states (`No ledger movements yet` / `No movements match these filters`); location and centre filter-option fetches are now separate `Promise.allSettled` calls with explicit warning/retry banners instead of a swallowed combined `catch`. Header pending count falls back to loaded-row count or `Pending unavailable` rather than claiming a false total, and panel asides show unavailable/incomplete state instead of zero counts. Normal all-success empty states and entry actions are unchanged. |

Files:
- Dashboard: `app/(app)/inventory/page.tsx` (independent locations/centres lookup results, per-section error/retry banners, suppression of failed-section empty states/entry actions, header/panel/pager copy).
- Tests: `components/InventoryLandingPage.test.ts` (new, 10 jsdom tests injecting failures for pending rows, pending summary, stock availability, low-stock summary, unassigned balances, ledger, locations and centres, plus normal-empty and partial stock-row cases).

Verification:
- Dashboard: `npm run typecheck`, `npm run lint`, `npm run test` (53 files, **370 tests passed**), `npm run build` — all pass.
- Backend unchanged (no backend file touched); last full backend result remains Batch 9's **2 failed, 557 passed, 3 skipped** (IU-132 date-boundary flake plus the order-sensitive `test_mw14_audit_viewer_export` helper test that passes in isolation and related subsets).
- Contracts/checks: OpenAPI strict PASSED; API contract registry PASSED; route authorization matrix PASSED; architecture boundaries PASSED; doc counts match. PII scan unchanged (only the 7 pre-existing backend test findings).
- Limitations: no authenticated browser session, so 390/768/1440px visual/keyboard checks were not run (jsdom failure-injection tests and CSS review cover the logic/markup). `IU-004` (material/status ledger filters + chips) remains Decision needed and was not implemented. `stockFilters.error` messaging and other G07 P1–P3 UX/board items remain backlog.
## 16. Batch 11 — P1 security/integrity batch (13 P1 IDs reviewed)

**Status: fixed in the working tree (uncommitted) for the implementable items; four policy items remain open/partly fixed.**

| Bug | Change |
|---|---|
| MDA-013 | Backend now rejects a second active Engineer kit for the same user with `409 ENGINEER_KIT_ALREADY_EXISTS` (`_validate_location_links` checks active duplicate user, excluding the current row; runs on create and on update when kind/user re-links or an inactive kit is reactivated; inactive historical kits remain valid). Model declares the partial unique index `ux_stock_locations_active_engineer_user` (`kind='engineer' AND active AND user_id IS NOT NULL`); migration `0043_unique_active_engineer_kit.py` pre-checks duplicate active data with a clear failure message, then creates the SQLite/PostgreSQL partial index with reversible downgrade. Service also maps race-time IntegrityError to the same conflict code. Tests: duplicate active rejected, inactive history allowed, deactivate + replacement allowed, reactivation/relink conflicts. |
| MDA-300 | Restructured `_ensure_attachment_access` in `submissions.py`: equipment-linked evidence (nameplate photos) no longer falls through to the broad `INTERNAL_ROLES` submission-visibility branch. Allowed: `MODEL_REVIEW_ROLES` (`master_data_admin`/`system_admin`), the equipment creator, the linked submission owner, a linked-ticket visitor or manager/team ticket approver, and inventory-evidence reference only when actually referenced. `website_admin`, `inventory_user` (unreferenced) and unrelated `reporting_manager` are denied `403 FORBIDDEN` on both metadata and content, including equipment-only attachments (no submission/ticket link). Owner and reviewer access preserved; tests cover all paths. |
| RM-058 | Backend `CENTRE_WRITE_ROLES = MASTER_DATA_ROLES \| {FIELD_VISITOR}` (`require_centre_write`) now gates `POST /v1/centres/proposals` and `POST /v1/centres/{id}/change-requests` before payload handling: `master_data_admin`/`system_admin` and Android `field_visitor` allowed; `website_admin`, `inventory_user`, `reporting_manager` get `403 FORBIDDEN`. Dashboard centre correction form and `proposeCorrectionAction` now require `MASTER_DATA_ROLES` and hide the form for read-only inventory/manager roles. Centre read routes already used `CENTRE_READ_ROLES` (Batch 1/5). Route authorization matrix centre entries updated. Note: open-items `d-iu-117` policy confirmation remains recorded for broader dashboard submitter roles; this implementation follows the approved BRD v1.0 matrix plus existing Android field-app capture tests. |
| MDA-207 | `/inventory/cycle-counts/new?previous=<bad>` now blocks the setup form entirely (title `Recount unavailable`, error/retry links, no `Start count`/`Start recount` button). A valid previous count titles the page `Recount of CNT-…` and locks location, scope, category/material and blind controls (`disabled`, locked hints, callout). `createCountAction` sends only `previous_count_id`, `note`, `start` for linked recounts; backend `create_count_session` tracks caller-provided fields pre-normalisation and rejects mismatched location/scope/blind with `409 RECOUNT_LOCKED`, while copying previous location/scope/blind when omitted (fixing a latent fields-set bug where the validator marked scope/note as supplied). Tests: page block/lock, action payload, backend lock matrix. |
| MDA-239 | Cycle-count detail page now fetches `GET /v1/audit/entities/stock_count_session/{id}` and renders a `History` panel with `AuditHistory` + cursor paging alongside the sheet. Backend adds `stock_count_session` to `AUDIT_INVENTORY_ENTITIES` (so inventory_user/master_data_admin can read count history; `website_admin` still denied by `require_inventory`) and human-readable audit summaries for started/variance/submitted/closed/cancelled. Result summary now shows scope, blind mode, created by/at, started, snapshot and previous-count link; result table adds a `Counted by` column with counter name/time. Tests: backend history endpoint + actions; component metadata/counted-by test. |
| MDA-240 | Dashboard `MaterialTransaction` type now carries `count_session_id`, `count_line_id`, `count_code`; `/inventory/[id]` displays a `Cycle count` link back to `/inventory/cycle-counts/{session_id}`. Backend `GET /v1/inventory/transactions` adds optional `count_session_id` filter; `/inventory` accepts validated `?count=<uuid>` (`parseCountSessionFilter`), forwards `count_session_id` to pending rows, shows a filtered banner with count code and `Clear cycle-count filter`, labels rows with `Cycle count CNT-…`, and preserves the filter in hrefs. Count result `Open pending approvals for this count` now links to the filtered pending list. Tests: backend filter, landing filter/clear/invalid UUID, component link. |
| MDA-241 | Backend `StockCountSessionOut` adds additive `other_approver_available` (computed from `_approval_notification_recipients` excluding the acting user, normal inventory approvers with system-admin fallback); all count routes pass the resolved actor and list sessions compute it once. Dashboard `StockCountSheet` shows a warning in the submit dialog and in the submitted result when `other_approver_available === false` (no other active inventory approver/system admin), without blocking submission. Tests: backend sole-inventory-user false then second user true; component dialog + result warnings. |
| MDA-111 | Already fixed in Batch 8 (`pending_approval` added to quotation/PO register filter sets and dashboard chips). Added explicit backend test that `GET /v1/commercial/register?status=pending_approval` and `po_status=pending_approval` return 200 without 422; marked Fixed by shared root (Batch 8). |
| MDA-259 | Correction form, contact-verification panel, history/version display built in Batch 5; role gates now aligned in Batch 11 (dashboard correction form master-data only, backend `require_centre_write`/`require_centre_read`). Existing `CentreDetail` component tests and backend API tests cover the flow; marked Fixed by shared root (Batch 5 + Batch 11). |
| MDA-248 | Partly fixed: scanner/save defects (Batches 2/6), count audit history (`stock_count_session` allowlist + History panel), approver pre-check and round-trip traceability delivered; blind-count role policy (who may uncheck blind, MW-20 configurable-by-lead), location-scoped count visibility (`d-iu-103`) and uncounted-line/variance dialog bundle remain product decisions/backlog. |
| IU-007 | Open/decision-pending: existing no-approver warning already names the required role; contact name/link and escalation recipient when the sole admin is the submitter depend on DEC-08 / second-approver assignment policy; no code change beyond count pre-submit warning (MDA-241). |
| RM-072 | Open/decision-pending: backend reports/exports remain `require_actor` + role-scoped data (`report_scope`); whether field_visitor/website_admin direct own-scope API access is an approved Android exception or must be blocked by `REPORT_VIEW_ROLES` is tracked in open-items G13 report/export policy; no code change without that decision. |
| RM-047 | Open/decision-pending: finance export/outbox remains `APPROVER_ROLES` with global build scope, shared `finance_exported` audit for preview/CSV and outbox monitoring on the finance-export page; distinct preview audit action, actor-scoped export and role/outbox relocation require DEC-01 / finance-role decision. Batch 1 window validation (RM-029) remains in place. |

Files:
- Backend: `app/api/deps.py` (`CENTRE_WRITE_ROLES`, `require_centre_write`), `app/api/v1/centres.py` (centre write gates), `app/api/v1/submissions.py` (equipment attachment guard), `app/api/v1/inventory.py` (count filter, actor-aware count serialization, `stock_count_session` routes), `app/api_schemas/inventory.py` (`StockCountSessionOut.other_approver_available`, `StockCountCreate._provided_fields`/`provided_fields`), `app/db/models/inventory.py` (partial unique index on `StockLocation`), `app/services/inventory.py` (duplicate engineer kit guard, `AUDIT_INVENTORY_ENTITIES` + count audit summaries, `list_transactions` count filter, `_other_approver_available`, locked recount + pre-normalisation fields, `_same_count_scope`), `migrations/versions/0043_unique_active_engineer_kit.py` (new).
- Backend tests: `test_location_links.py` (MDA-013), `test_masters.py` (MDA-300), `test_centre_roles.py` (RM-058), `test_commercial_slice_b.py` (MDA-111), `test_mw20_cycle_counts.py` (MDA-207/239/240/241).
- Contracts: `docs/openapi.json` updated (`--update`; 137 paths / 166 operations / 211 schemas; 0 breaking / 2 additive: `GET /v1/inventory/transactions` optional `count_session_id` and `StockCountSessionOut.other_approver_available`), `architecture/api_contract_registry.json` sha refreshed, all `contracts/openapi/*.yaml` regenerated (`contracts/openapi/inv.yaml` diff), `architecture/route_authorization_matrix.json` centre entries updated, `docs/sdlc/plan-state.md` and `22-codebase-status-review.md` refreshed via `update_doc_counts.py --write`.
- Dashboard: `app/(app)/centres/[id]/page.tsx` + `actions.ts` (correction master-data gate), `app/(app)/inventory/cycle-counts/new/page.tsx` (block/lock/title), `components/CycleCountCreateForm.tsx` (disabled locked controls/copy/Start recount), `app/(app)/inventory/cycle-counts/actions.ts` (recount payload lock), `app/(app)/inventory/cycle-counts/[id]/page.tsx` (History panel/pager), `components/CycleCountSheet.tsx` (metadata, counted-by, approver warning, filtered pending link), `app/(app)/inventory/page.tsx` (count filter/banner/row label), `app/(app)/inventory/[id]/page.tsx` (cycle-count link), `domain/types.ts`, `lib/cycle-counts.ts` (`parseCountSessionFilter`).
- Dashboard tests: `components/CycleCountPages.test.ts`, `components/CycleCountSheet.test.ts`, `components/InventoryLandingPage.test.ts`, `components/CentreDetail.test.ts`, `app/(app)/inventory/cycle-counts/actions.test.ts`.

Verification:
- Dashboard: `npm run typecheck`, `npm run lint`, `npm run test` (53 files, **379 tests passed**), `npm run build` — all pass.
- Backend targeted: new/touched tests (`test_location_links.py`, `test_centre_roles.py`, `test_masters.py`, `test_commercial_slice_b.py`, `test_mw20_cycle_counts.py`, `test_inventory_locations.py`, `test_centres.py`, `test_mobile_auth.py`) pass; full suite **1 failed, 565 passed, 3 skipped** — same pre-existing IU-132 date-boundary timezone flake in `test_reports.py::test_visit_report_filters_by_status_district_and_dates`; 3 skips are PostgreSQL tests without `TEST_POSTGRES_DATABASE_URL`.
- Migration `0043` upgrade head → downgrade 0042 → upgrade head on scratch SQLite succeeded (`alembic upgrade head` reaches `0043`).
- Contracts/checks: OpenAPI strict PASSED; API contract registry PASSED; generated service OpenAPI current (12 files); contract parity OK; route authorization matrix PASSED (167 routes); architecture boundaries PASSED; doc counts match. PII scan shows only the 7 pre-existing backend test findings.
- Limitations: no authenticated browser session, so 390/768/1440px visual/keyboard checks were not run (jsdom component/page tests and CSS/markup review cover logic). PostgreSQL runtime execution for the new partial unique index/lock semantics is pending `TEST_POSTGRES_DATABASE_URL` (SQLite harness plus migration SQL cover local checks). Policy items IU-007/MDA-248/RM-072/RM-047 remain as noted above and were not force-decided.
## 17. Batch 12 — G06 cycle-count lifecycle batch

**Status: fixed in the working tree (uncommitted) for all implementable G06 lifecycle items; MDA-235 and MDA-248 remain partly fixed pending setup-model/role decisions; MDA-221, MDA-249, MDA-252 and IU-103 remain decision gates.**

| Bug | Change |
|---|---|
| IU-101 / IU-106 | New counts no longer preselect `locations[0]`: the location select starts at `Choose a location`, Start is disabled with a visible/`aria-describedby` reason (`Choose a stock location.`), and the counter must explicitly choose location and scope (category no longer defaults to first category). Added a **Review before start / recount** panel showing final location, scope, counting mode and server pre-flight line count (`N materials · M lines (New + Used/collected)`), plus a required confirmation checkbox before Start enables. Recounts remain locked and still require review confirmation. Tests cover no-preselection, disabled reason, review confirmation and locked recount controls. |
| MDA-206 / MDA-226 | Backend `POST /v1/inventory/counts/preview` (`StockCountPreviewOut`, additive) resolves the same location/scope/recount lock as creation and computes `material_count`/`line_count` (2 lines per material per condition) without creating a session; dashboard `previewCountSetupAction` wires it into the setup form with loading/error/Retry states. Setup copy explains scope inclusion (assigned or stocked at the location), 2 lines per material, and "One location per count". Materials scope adds selected-material chips with Remove buttons, `Select all visible`/`Clear selection`, and Enter in the search box adds an exact barcode/part/code match. No-locations guidance links to `/inventory/locations`; failed material fetch shows an in-picker error + Retry instead of `No active materials match`. |
| MDA-237 / IU-108 | New-count setup pages through `/v1/materials` cursor pages (200/page, up to 100 pages) instead of stopping at the first 200 rows, so material 201+ is selectable; categories and picker search cover all active materials. Test simulates 201 active materials across two cursor pages and selects MAT-201. |
| MDA-223 / MDA-242 / MDA-203 / IU-108 | List page adds count-code `q` and created-date `date_from`/`date_to` filters (validated in `parseCountListFilters`; malformed location IDs now produce a friendly validation error and no API call; invalid dates/range/overlong search rejected); backend `GET /v1/inventory/counts` adds `q` (case-insensitive code contains) and date filters with range validation. Filtered-empty state now says `No cycle counts match these filters` with Clear filters + New count CTAs (unfiltered empty keeps `No cycle counts yet` + New count); location lookup failure shows a warning/retry banner while counts stay visible; list pager preserves all filters. |
| MDA-202 / MDA-223 / MDA-205 | List page adds a `How cycle counts work` glossary explaining variance adjustment, another-inventory-user approval, blind vs visible expected (with row-label legend) and the adjustments column; draft/in-progress rows show `— / Not submitted yet` instead of zero adjustment counts; submitted/closed rows with zero adjustments show `No adjustments / Submitted count · no variances`. Mobile CSS keeps the count identifier column sticky while horizontally scrolling. |
| MDA-224 / MDA-212 | Submit dialog now lists uncounted lines (`Uncounted lines excluded (N)` with code, name, condition), shows a non-blind variance summary (`N line(s) differ · +X increase · -Y decrease`), uses the blind copy `revealed after submission on this screen`, and links both the toolbar Submit button and dialog confirm button to their descriptive text via `aria-describedby`. Approver-availability warning from Batch 11 remains. |
| MDA-225 / MDA-214 / MDA-245 | Result view distinguishes zero-variance auto-close (`Count closed automatically — no variances found.`) from all-approved close (`Count closed — N variance adjustment(s) approved by another inventory user (A approved, R rejected).`), shows approved/rejected counts for closed-with-rejections, states `another inventory user must approve` while submitted, adds a `Count timeline` (created by/at, counting started, snapshot, submitted, closed/cancelled + adjustment decision summary), and adds a `Refresh status` link to refetch the detail page. Earlier Batch 11 metadata/scope/previous/counted-by, audit History panel, `stock_count_session` allowlist, filtered pending link and tests are retained. |
| MDA-230 | Cancel dialog close button is now `Keep count open`; cancel reason and error are cleared when the dialog closes via the button, Escape/close event, or successful cancel, so reopening never shows stale text. Draft count sessions get the same neutral wording. |
| MDA-231 | Copy table applied: blind label is `Hide system stock from the counter (blind count) — expected quantities and variances are revealed after submit`; line actions are `Found 0` / `Skip line` with matching helper text; submitted/result copy uses `another inventory user must approve`; refresh notice is `Snapshot updated — N counted line(s) changed; recount: CODE (Condition), …`; auto-close copy is `Count closed automatically — no variances found.` |
| MDA-236 / IU-105 / IU-109 / MDA-215 / MDA-216 | Closed as fixed by shared root: recount lock/title/backend override rejection (Batch 11 / MDA-207); blind list match suppression + reveal text (Batch 6); counted-by/time columns in result report (Batch 11 / MDA-239); count metadata/timeline (Batch 11 + Batch 12); count audit panel, allowlist and now `/audit` entity picker/link for `stock_count_session` (Batch 11 + Batch 12). |
| MDA-235 | Partly fixed: setup preview/line count delivered; draft-vs-immediate-start model and dead draft UI/filter remain decision-gated under MDA-221/d-mda-221. |
| MDA-248 | Partly fixed remains: scanner/save, audit history, approver pre-check and traceability are delivered; blind-count role policy, location-scoped visibility and admin reassignment/recovery remain decisions. |

Files:
- Backend: `app/api_schemas/inventory.py` (`StockCountPreviewOut`), `app/services/inventory.py` (`_resolve_count_setup` shared by create/preview, `preview_count_scope`, `list_count_sessions` q/date filters, timeline/closed data uses existing serialization), `app/api/v1/inventory.py` (`POST /inventory/counts/preview`, GET `/inventory/counts` q/date_from/date_to), `tests/test_mw20_cycle_counts.py` (preview/scope/recount lock + list search/date filter tests).
- Contracts: `docs/openapi.json` updated (`--update`; 138 paths / 167 operations / 212 schemas; additive preview path, `StockCountPreviewOut`, optional `q`/`date_from`/`date_to`), `architecture/api_contract_registry.json` sha/counts + INV operation assignment, all `contracts/openapi/*.yaml` regenerated, `architecture/route_authorization_matrix.json` preview route + list filter scope, `docs/sdlc/plan-state.md` and `22-codebase-status-review.md` refreshed via `update_doc_counts.py --write`.
- Dashboard: `app/(app)/inventory/cycle-counts/new/page.tsx` (paginated active materials, retry links, error prop), `components/CycleCountCreateForm.tsx` (explicit location/category, preview review panel + confirm gate, picker chips/select-all/clear/Enter exact match, error/CTA/disabled reasons, copy), `app/(app)/inventory/cycle-counts/actions.ts` (`previewCountSetupAction`), `app/(app)/inventory/cycle-counts/page.tsx` (glossary, q/date filters, location validation error, filtered empty CTA, adjustment cell, copy), `components/CycleCountSheet.tsx` (dialog uncounted/variance/aria, timeline, outcome copy, refresh link, cancel reset, labels), `lib/cycle-counts.ts` (`parseCountListFilters` q/date/location validation, `countListHasFilters`, preview result type), `domain/types.ts` (`StockCountPreview`), `lib/audit.ts` (stock_count_session entity/link), `app/globals.css` (glossary/review/chips/dialog lists/timeline/sticky count column).
- Dashboard tests: `app/(app)/inventory/cycle-counts/actions.test.ts` (+4 preview action tests), `components/CycleCountPages.test.ts` (setup review/preselect/201 materials/barcode Enter/picker error/no locations; glossary/filtered empty/adjustments/filters/location error), `components/CycleCountSheet.test.ts` (dialog uncounted/variance/blind wording, closed auto-close vs approved, timeline/refresh, cancel reset/Keep count open, labels, snapshot notice), `lib/cycle-counts.test.ts` (filter validation/hrefs), `lib/audit.test.ts` (count audit link).

Verification:
- Dashboard: `npm run typecheck`, `npm run lint`, `npm run test` (53 files, **398 tests passed**), `npm run build` — all pass after the final audit-picker and submit-hint edits.
- Backend targeted: `tests/test_mw20_cycle_counts.py tests/test_mw10_approval_notifications.py tests/test_mw01_3_read_model_nav.py` **22 passed**; new preview/list filter tests pass.
- Backend full suite: **1 failed, 567 passed, 3 skipped** — the failure is the known pre-existing IU-132 date-boundary timezone flake in `tests/test_reports.py::test_visit_report_filters_by_status_district_and_dates`; the 3 skips are PostgreSQL tests without `TEST_POSTGRES_DATABASE_URL`.
- Contracts/checks: OpenAPI strict PASSED (0 breaking / 5 additive); API contract registry PASSED (12 frozen services, 160 implemented, 167 total); generated service OpenAPI current (12 files); contract parity OK; route authorization matrix PASSED (168 routes classified / 167 operations); architecture boundaries PASSED; doc counts match; PII scan shows only the 7 pre-existing backend test findings.
- Limitations: no authenticated browser session, so 390/768/1440px visual/keyboard checks were not run (jsdom component/page tests and CSS/markup review cover logic). `MDA-221` (setup draft vs immediate-start model) and `MDA-235`/`MDA-248`/`MDA-249`/`MDA-252`/`IU-103` decisions were not force-decided. Server preview is a POST pre-flight endpoint (not persisted, no idempotency key needed); material loading pages all active materials up to 100 cursor pages.
## 18. Batch 13 — G06 cycle-count save and validation batch

**Status: fixed in the working tree (uncommitted) for validation and idempotent creation; MDA-246 partly fixed (list N+1 batching delivered; partial-save response remains decision-gated).**

| Bug | Change |
|---|---|
| MDA-227 / MDA-244 | Client `parseCountedInput` now uses strict decimal parsing instead of `Number()` coercion: exponent (`1e3`), hex (`0x10`), malformed strings and >3-decimal values (`1.23456`) are rejected with clear error messages before any PATCH; comma-grouped digits (`1,000`) normalize, blank remains not-counted, `0` remains counted-zero, and the 1,000,000 ceiling is retained. Backend `StockCountLineUpdate` validates counted quantities to at most 3 decimal places (rejects 1.23456 with 422 VALIDATION_FAILED instead of silently quantizing to 1.235); values up to 3 decimals save exactly. Tests cover client parser, component invalid-entry flow (no PATCH) and backend accept/reject/precision preservation. |
| MDA-243 | Backend `POST /v1/inventory/counts` now requires `Idempotency-Key` and uses the shared claim/replay flow (`inventory.counts.create`): same key + same body replays the original session with `201` and `Idempotent-Replay: true`; same key + different body returns `409 IDEMPOTENCY_CONFLICT`; missing key returns `400 IDEMPOTENCY_KEY_REQUIRED`. Dashboard creates a stable per-mount key via `crypto.randomUUID()` (with fallback), submits it as hidden `idempotencyKey`, and `createCountAction` forwards it to `apiPost`; oversized keys fail locally. Backend test helper supplies unique keys per call; new tests cover missing/replay/conflict/one-session and dashboard tests cover key forwarding/fallback/oversize. |
| MDA-246 | Non-breaking list performance improvement: `list_count_sessions` now prefetches locations, session users, linked adjustments and all session lines in batched queries and passes a `prefetch` context to `serialize_count_session`, eliminating the per-row N+1 query family and the duplicate per-row line query (also removed for standalone list serialization). New backend test attaches a SQLAlchemy query listener and asserts 6 sessions serialize with ≤8 queries while preserving line_count/counted_line_count/match_count. Per-save full-session response (`PATCH .../lines/{id}` returns all lines) and the partial-response contract/performance target remain decision-gated (MDA-246 C6/C4). |

Files:
- Backend: `app/api_schemas/inventory.py` (`StockCountLineUpdate` 3-decimal validator), `app/api/v1/inventory.py` (idempotent count creation route), `app/services/inventory.py` (`serialize_count_session` prefetch context, `list_count_sessions` batched locations/users/adjustments/lines, removed duplicate list line query), `tests/test_mw20_cycle_counts.py` (idempotency, 3-decimal validation, batched query count; helper key handling).
- Contracts: route authorization matrix POST `/v1/inventory/counts` and PATCH line scope updated (Idempotency-Key required; max 3 decimals); OpenAPI snapshot unchanged (header/idempotency not part of schema); API contract registry and service contracts remain current; `docs/sdlc/plan-state.md` / `22-codebase-status-review.md` refreshed via `update_doc_counts.py --write` (574 backend tests).
- Dashboard: `lib/cycle-counts.ts` (strict `parseCountedInput`), `components/CycleCountCreateForm.tsx` (stable hidden idempotency key), `app/(app)/inventory/cycle-counts/actions.ts` (`createCountAction` forwards/generates key and validates length).
- Tests: `lib/cycle-counts.test.ts` (strict parser cases), `components/CycleCountSheet.test.ts` (invalid component input cases incl. >3 decimals/1e3 no PATCH), `app/(app)/inventory/cycle-counts/actions.test.ts` (key forwarding/fallback/oversize), `components/CycleCountPages.test.ts` (hidden key stable across state changes).

Verification:
- Dashboard: `npm run typecheck`, `npm run lint`, `npm run test` (53 files, **399 tests passed**), `npm run build` — all pass.
- Backend targeted: `tests/test_mw20_cycle_counts.py tests/test_mw13_security.py` **20 passed**; new validation/idempotency/batching tests pass.
- Backend full suite: **1 failed, 570 passed, 3 skipped** — the failure is the known pre-existing IU-132 date-boundary timezone flake in `tests/test_reports.py::test_visit_report_filters_by_status_district_and_dates`; the 3 skips are PostgreSQL tests without `TEST_POSTGRES_DATABASE_URL`.
- Contracts/checks: OpenAPI strict PASSED (unchanged 138 paths / 167 operations / 212 schemas); API contract registry PASSED; route authorization matrix PASSED (168 routes); architecture boundaries PASSED; doc counts match; PII scan only the 7 pre-existing backend test findings.
- Limitations: no authenticated browser session (visual/keyboard checks not run). Partial save response / per-keystroke payload reduction and measurable performance target remain decision-gated under MDA-246 C6; full-session response on line save is unchanged by design until that contract decision.
## 19. Batch 14 — G06 cycle-count scan layout and accessibility batch

**Status: fixed in the working tree (uncommitted); G06 cycle-count save/lifecycle/scan QA items are now closed except decision-gated and report/role items.**

| Bug | Change |
|---|---|
| IU-107 | In-progress count lines are now grouped under one `.count-material-group` wrapper per material with a group header showing `CODE · Name`, the New / Used-collected conditions and line count; inner `.count-line-group` holds the existing line cards, whose headings keep the prominent condition badge only (material title is no longer repeated on every line). The sticky toolbar with progress/search/actions delivered in Batch 6 remains. Tests: two-material grouping with New+Used under one material and single-line group; existing 40-line scanner loop passes. |
| MDA-228 | Touch targets raised to the DEC-10 44px standard in the count workflow: `.count-qty-input` min-height is 44px at all widths (was 40px above 820px), and scoped `.cycle-count-form .btn`, `.cycle-count-sheet .btn`, `.count-dialog .btn` and `.count-material-option` rules set `min-height: 44px` (includes Found 0/Skip line, Retry, toolbar/refresh/submit/cancel, dialog and picker controls; chip Remove inherits the form `.btn` rule). Existing flex-wrap CSS for 360px remains; visual wrap measurement at 360/390/768/1440px still requires an authenticated browser and is recorded as a limitation. |
| MDA-229 | Each line card now contains a polite live region (`role="status" aria-live="polite" data-count-line-live="{line.id}"`) announcing per-line state changes: saving, unsaved/queued, saved completion, not-saved retry/invalid failure and current counted/status label. Cancel dialog textarea now sets `aria-describedby="count-cancel-error"` whenever validation fails and the error banner carries `id="count-cancel-error"` (cleared on edit); progress `aria-live="polite"` remains. Tests: per-line live region saving→saved announcement and cancel error description linkage/clear. |

Files:
- Dashboard: `components/CycleCountSheet.tsx` (visibleLineGroups grouping render, per-line sr-only live region, cancel error id/aria-describedby), `app/globals.css` (44px qty input, scoped .btn/.count-material-option touch targets, material-group/inner-list styles).
- Tests: `components/CycleCountSheet.test.ts` (+3 tests: material grouping, per-line save live region, cancel error aria-describedby/clear; 22 tests total).
- Backend/contracts unchanged this batch; `docs/sdlc` counts remain 574 backend tests.

Verification:
- Dashboard: `npm run typecheck`, `npm run lint`, `npm run test` (53 files, **402 tests passed**), `npm run build` — all pass.
- Backend: no backend files changed; last full suite result remains Batch 13's **1 failed, 570 passed, 3 skipped** (known pre-existing IU-132 date-boundary timezone flake; 3 PostgreSQL skips without `TEST_POSTGRES_DATABASE_URL`).
- Contracts/checks: OpenAPI strict PASSED; API contract registry PASSED; route authorization matrix PASSED; architecture boundaries PASSED; doc counts match; PII scan unchanged (only the 7 pre-existing backend test findings).
- Limitations: no authenticated browser session, so 360/390/768/1440px visual layout, 44px computed heights and clean-wrap measurement were not run (CSS rules and jsdom grouping/ARIA tests cover the implementation). Remaining G06 items are decision-gated (`MDA-221`, `MDA-247` reports visibility/columns, `MDA-248`, `MDA-249`, `MDA-250`, `MDA-251`, `MDA-252`, `IU-103`).
## 20. Batch 15 — G09 queue P1 batch

**Status: fixed in the working tree (uncommitted) for all implementable G09 P1 queue gaps; RM-011 remains partly fixed (centre reject/return notes enforced; MP-07 cross-module ticket/material policy remains decision/documentation backlog); MDA-088/RM-014/MDA-106 partly fixed.**

| Bug | Change |
|---|---|
| MDA-079 | Queue rows now expose decision facts: changed-field labels (`Phones`, `Address line 1`, `GSTIN`, etc.), reason snippet, evidence count (always shown), and returned-loop chip. Decided tabs relabel the age column to `Received`, show `Decided by <name> · <relative age>`, return/decision note snippets, and absolute IST received time with UTC tooltip. Backend `ProposalOut` adds `evidence_count` and safe non-PII `submission_summary` (id/message_id/kind/status/received_at/attachment_count), batched in list serialization. |
| MDA-080 | Backend `GET /v1/change-requests` accepts `order=oldest|newest` (422 on invalid) with default oldest-first for pending and newest-first otherwise; cursor comparison follows sort direction. Dashboard pending queue defaults to oldest first, labels pager actions `Next page` (oldest) / `Load older` (newest) with `Oldest first`/`Newest first` reset, adds order selector, `>48h old` cue/`.queue-age-old` emphasis and `<time title="UTC: ...">` absolute tooltip. |
| MDA-081 / MDA-102 | Backend list/count accept `q` (max 200) searching centre name/code (proposed/previous/changes), district/locality, requester name/phone and request ID via JSON-path/parameterized-like queries; requester phone filter uses a subquery. Backend adds `age_hours` (UTC-now based, rounded 2dp), `evidence_count`, `submission_summary`, batched prefetch for list serialization. Dashboard exposes Search, Type (`create|update`), Requester phone, Centre ID and Order filters with validation errors, status-preserving tabs, active filter chips with individual clear + `Clear all`, and filtered empty-state `Clear filters` CTA. |
| MDA-082 / RM-003 | Status-specific page subtitles and empty states: pending `Queue is clear — you're all caught up`, approved `No approved requests yet`, returned `Nothing returned for correction`, rejected `No rejected requests yet`; decided tabs no longer say "waiting for a decision" or carry new-proposal copy; decided tabs offer `View pending queue`. |
| MDA-103 / MDA-085 | Added `CentreChangeRequest.supersedes_request_id` (nullable self-FK, index, migration `0044`, ON DELETE SET NULL) and `ProposalCreate`/`UpdateRequestCreate.supersedes_request_id`. Service validates explicit links (exists, RETURNED, same requester, same kind, same centre for updates) and infers a clear returned request link (latest returned update for same centre/requester; create matching centre name); returns `supersedes_request_id` and latest `superseded_by_request_id` in list/detail (batched list prefetch). Returned rows label `Awaiting corrected resubmission` vs `New proposal received`; resubmissions label `Resubmission of returned request`; related links (`View resubmitted proposal`/`View returned request`) appear on rows; return note shown inline. |
| MDA-091 | Closed by existing Batch 5 centre-detail correction form + contact-verification panel/history (MDA-098/099) and Batch 11 write-role gates (RM-058); component tests re-verified in full dashboard suite. |
| MDA-092 / MDA-101 / MDA-084 | Pending centre-approvals badge added to the sidebar nav link for `APPROVER_ROLES` using best-effort scoped `/v1/change-requests?status=pending&limit=1` counts (aria label `${n} pending centre approvals`), completing cursor paging/counts/nav badge volume management. |
| MDA-095 | Returned/resubmitted pairing now closes the G7 link bullet (MDA-103); reject/return/reject-duplicate note requirement, requester inbox `recipient_user_id` notifications, decision outcome banner centre link and idempotency key delivered Batch 5 and re-verified. |
| RM-001 / RM-009 | List/detail headings use `Update: <Centre> (<CODE>)` and `New centre: <Centre> (<CODE>)`; detail shows district, `Open centre record` link, Centre code, GSTIN/PAN (masked)/PAN present readable labels with Yes/No booleans, and update MatchList copy `No other close matches in the approved master for this update.` (never "new centre"). Readiness mandatory-field checks and stale-version alert remain before Approve; centre-detail tests cover tax labels. |
| RM-004 | Narrow-viewport CSS (`max-width:1080px`) turns `.queue-case-grid` into a single column ordered Proposed → Submission → Evidence → Possible duplicates → Readiness → Decision → Previous requests → Request, with sticky `.queue-panel-decision .decision-actions`; Approve now opens a confirmation dialog (`Approve this request?` / `Confirm approval`) with consequence copy; Reject/duplicate confirmations retained; reviewer note label/hint marks required fields + `maxLength=2000`; Approve confirmation only blocks when `approveDisabled`. |
| RM-005 / RM-020 | `ApiError` preserves backend body `request_id` or `X-Request-ID` header and `allowed_actions`. `decideAction` validates note length/required fields locally, maps backend `fields` into `fieldErrors` (last path segment), and maps codes (`STALE_CHANGE_REQUEST`, `MANDATORY_FIELDS_MISSING`, `VALIDATION_FAILED`, `DUPLICATE_MATCH_UNACKNOWLEDGED`, `FORBIDDEN`, `INVALID_STATE_TRANSITION`) to safe messages that always state the decision was not saved and request remains pending; unknown/network errors never echo transport/DB details. DecisionForm renders `Reference: <id>`, other-field error list (e.g. `pin: This field is required.`), recovery link `Open current centre record` for stale/centre-code errors, keeps the reviewer note on failure, and shows contextual named outcome banner with Open centre/Open request links from Batch 5. |
| RM-008 / RM-010 | Duplicate resolution link/reject/acknowledgement flow verified via backend duplicate test + DecisionForm test + new `decideAction` action test; queue scale gaps closed by limit=50 cursor pager, kind/search/requester/centre filters, sort/order, freshness cue and scoped counts. |
| RM-012 | `formatDateTime` now formats all dashboard timestamps in `Asia/Kolkata` (IST) irrespective of host/browser timezone; new `formatUtcDateTime`/`utcTimestampTitle` helpers expose absolute UTC instants on `title`; tests cover `2026-12-01T21:19:00Z` → `2 Dec 2026` + `2:49 am` rollover and UTC title. |
| RM-003 / MDA-093 / MDA-094 / MDA-086 | Status-aware tabs/subtitles/empty states (RM-003), filters/search/order/aging (MDA-093), prior-requests/version context already delivered by Batch 5 (MDA-094, duplicate of MDA-099, marked fixed by shared root), and stable per-form hidden idempotency key (MDA-086, Batch 5) verified and reflected in status. MDA-088/RM-014/MDA-106 marked partly fixed (status nav aria-label `Change request status`, `<time>` tooltips and unit/component/action tests added; focus move after decision, Playwright multi-role scenarios and queue position/Approve-next remain open). Params/order/oldest-first and q filter tests added to `tests/test_g09_queue.py`; dashboard queue/decision/format/api/queue helper tests added. |

Files:
- Backend: `app/db/models/master.py` (`supersedes_request_id`), `migrations/versions/0044_change_request_supersedes.py` (new), `app/api_schemas/centres.py` (`ProposalCreate`/`UpdateRequestCreate.supersedes_request_id`, `SubmissionSummaryOut`, `ProposalOut` additive fields), `app/api/v1/change_requests.py` (`q`/`order` params validation), `app/services/centres.py` (serializer age/evidence/submission summary/supersedes, `_resolve_supersedes_request`, `_json_text`, scoped `q` filter + requester subquery, `_change_request_prefetch`, oldest/newest cursor list + count q), `tests/test_g09_queue.py` (search/order/age/evidence/summary + returned resubmission link tests).
- Contracts: `docs/openapi.json` updated (`--update`; 138 paths / 167 operations / 213 schemas; 0 breaking / 10 additive: `q`/`order` params, `SubmissionSummaryOut`, ProposalOut/ProposalCreate/UpdateRequestCreate fields), `architecture/api_contract_registry.json` sha refreshed, all `contracts/openapi/*.yaml` regenerated, `docs/sdlc/plan-state.md` and `22-codebase-status-review.md` refreshed via `update_doc_counts.py --write` (576 backend tests, 170 script tests, 213 schemas).
- Dashboard: `lib/format.ts` (`formatDateTime` IST, `formatUtcDateTime`, `utcTimestampTitle`, `requestCentreCode`, `requestCentreHeading`), `lib/queue.ts` (kind/order filters, `parseQueueFilters`, `queueFilterHref`, `queueActiveFilterChips`, `changeRequestFieldChips`, `queueAgeHours`/`queueAgeCue`, `returnedLoopLabel`, extended returnTo validation, decision state requestId/allowedActions), `infrastructure/api.ts` (`ApiError.requestId`/`allowedActions`), `domain/types.ts` (ChangeRequest additive fields, CentreValues tax fields), `app/(app)/layout.tsx` + `components/Sidebar.tsx` + `components/NavLinks.tsx` (queue pending badge), `app/(app)/queue/page.tsx` (filters/chips/sort/rows/empty states/pager/loop links), `app/(app)/queue/[id]/page.tsx` (heading/centre link/district/tax labels/panel classes/MatchList kind), `app/(app)/queue/[id]/actions.ts` (note length, error field/request id/recovery mapping), `components/DecisionForm.tsx` (Approve confirmation, field errors, request reference, recovery link, maxLength/required hints), `components/MatchList.tsx` (update empty copy), `app/globals.css` (filter/chip/row/related/comment/age/error/recovery styles + <=1080px evidence-first ordering/sticky actions).
- Dashboard tests: `components/QueuePages.test.ts` (+4 queue list/detail scenarios), `components/DecisionForm.test.ts` (+2 recovery/reference/constraints), `lib/queue.test.ts` (+4 filter/chip/age/loop/returnTo tests), `lib/format.test.ts` (IST rollover/UTC title/headings), `infrastructure/api.test.ts` (requestId/allowedActions), `app/(app)/queue/[id]/actions.test.ts` (new; 5 action mapping/validation/idempotency/redirect tests).

Verification:
- Dashboard: `npm run typecheck`, `npm run lint`, `npm run test` (54 files, **420 tests passed**), `npm run build` — all pass.
- Backend targeted: `tests/test_g09_queue.py tests/test_centres.py tests/test_mobile_auth.py` **25 passed** (including new search/order/age/evidence/submission summary + returned-loop supersedes tests).
- Migration `0044` upgrade head → downgrade 0043 → upgrade head on scratch SQLite succeeded (column/index/FK present, removed on downgrade, re-added on upgrade).
- Backend full suite: **1 failed, 572 passed, 3 skipped** — the failure is the known pre-existing IU-132 date-boundary timezone flake in `tests/test_reports.py::test_visit_report_filters_by_status_district_and_dates`; the 3 skips are PostgreSQL tests without `TEST_POSTGRES_DATABASE_URL`.
- Contracts/checks: OpenAPI strict PASSED (0 breaking / 10 additive); API contract registry PASSED; generated service OpenAPI current (12 files); contract parity OK; route authorization matrix PASSED (168 routes classified / 167 operations); architecture boundaries PASSED; doc counts match; PII scan shows only the 7 pre-existing backend test findings (new test tax IDs replaced with non-GSTIN placeholder). Script tests: 169 passed, 1 pre-existing failure (`scripts/tests/test_api_contract_registry.py::test_partition_covers_every_snapshot_operation_once` hardcodes 163 snapshot operations while the snapshot already had 167 at HEAD before this batch; not modified by this batch).
- Limitations: no authenticated browser session, so 390/768/1440px visual layout, computed 44px/adjoining ordering and keyboard focus movement were not run (jsdom component/page tests and CSS review cover implementation; RM-004 narrow-screen ordering/sticky actions need visual confirmation). MDA-102 FR-020 ageing report export remains conditional and was not added; MDA-088 focus move after decision, RM-014 Playwright queue scenarios and MDA-106 queue position/Approve-next remain open/partly fixed.
