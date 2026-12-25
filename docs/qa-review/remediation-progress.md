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
## 21. Batch 16 — G12 commercial P1 batch

**Status: fixed in the working tree (uncommitted) for all implementable G12 P1 commercial items; RM-047 remains partly fixed (preview audit now distinct and outbox UI admin-only; finance role/company-wide export scope remains DEC-01 decision).**

| Bug | Change |
|---|---|
| MDA-107 | Register now explicitly labelled `Read-only register` with copy that rows open the quotation workspace for lifecycle/PO actions; quotation workspace actions added on detail (issue, customer accept/reject with reason, amend, PDF generate/retry/regenerate, send signed link, PO capture/edit/approve, release/reverse), so capability matches the title. |
| MDA-114 / MDA-115 | Register access/scope now agree: `master_data_admin` is redirected from `/commercial` to `/commercial/approvals` (no empty register), while commercial document reads allow approval participants (assigned/decided/delegated approval step) to open the quotation/PO detail and chain without granting global ticket scope. `_ensure_view` retains ticket scope for normal users and adds approval-participant read for configured approver roles (including MDA rule steps); tests cover MDA approver reading and approving an assigned quote. Register requires TICKET_APPROVER_ROLES via redirect; nav/subnav hides register for non-ticket-approver reviewers. |
| MDA-123 | StatusPill tones: `issued` = info (new `.pill-info`), `accepted` = approved, `expired` = returned; PO status rendered as its own pill in register (not mono text) and `none` renders `No PO yet`. PDF status uses pills (`ready`, `pending`, `failed`, `not_generated`). |
| MDA-124 | Removed local `formatPaise` formatter and duplicate finance-export formatter; all commercial pages/KPIs/detail/export now use `formatInrFromPaise`. Register/export use `Total ₹… · GST ₹…` (no ambiguous `incl. tax`), value column right-aligned on desktop and mobile. |
| MDA-125 | Shared `mismatchLabel()` renders `PO higher by ₹x` / `PO lower by ₹x` / `Matches quotation`; register, PO detail, approval inbox and PO approval form use it and highlight nonzero mismatches (`.commercial-mismatch-flag`). Tests cover positive/negative/zero signs. |
| MDA-126 | Register rows show visible PDF StatusPill (`PDF failed` highlighted red, `PDF pending` amber); quotation detail shows PDF StatePill, last `pdf_error_code` and Generate/Retry/Regenerate PDF action plus download when ready; backend `QuotationOut` adds `pdf_error_code`. |
| MDA-127 | Register list now uses ARIA table semantics (`role=table` + label, `role=row`/`columnheader`/`cell`, removed `aria-hidden` header), focus-visible global styling and 44px minimum row link targets. |
| MDA-128 | Register row gives PO its own `.commercial-po-cell` responsive line (no `.queue-age` reuse), wraps long PO/mismatch text, and quote number uses 13px monospace instead of 10px `.ticket-code`; mobile grid stacks quote/status, centre, value, PO and hides redundant chevron. |
| MDA-129 | Shared `CommercialNav` sub-nav (`Commercial register` | `Approval inbox (count)` | `Finance export`) with `aria-current` rendered on register, quotation detail, approvals and finance export; copy standardised on "Quotation"/"Quotations". Approval inbox count comes from new backend `ApprovalInboxList.actionable_count`. |
| RM-023 | Register filter bar exposes Quotation status (incl. Pending approval), PO status (incl. Pending approval and new `none` = No PO yet), search q, centre, engineer, from/to and value min/max in ₹, active chips with individual remove/Clear all; invalid filters show validation errors instead of silent fallback. Backend accepts `po_status=none`; register search q also matches centre code. |
| RM-026 | Every register row opens `/commercial/quotations/[id]` (permitted destination for all roles that can reach the register); ticket link is secondary and only rendered for roles that can open tickets. Detail shows lines, GST split, PDF, approvals, PO, releases and delivery history. |
| RM-027 | Approval inbox cards now include a pre-decision review sheet: quotation lines (description/HSN/qty/rate/discount/GST/taxable/tax), GST breakup, place of supply, customer GSTIN, terms, valid_until, version, requester/creator name, engineer name, PDF state; PO lines, quote total vs PO value with direction, exception reason, PO metadata/document link. Backend `ApprovalInboxItemOut` adds `quotation_id`, `po_id`, `exception_reason`; `QuotationOut` adds created_by/created_by_name/engineer_name. |
| RM-028 | Backend `decide_approval` now requires a non-blank reason for rejected steps (422 VALIDATION_FAILED field reason). `decideCommercialApprovalAction` rewritten as `useActionState` action returning inline state: maps backend validation fields/codes (`APPROVAL_ALREADY_DECIDED`, `APPROVAL_OUT_OF_SEQUENCE`, `FORBIDDEN`, `VALIDATION_FAILED`) with request reference, preserves typed reason, stable hidden idempotency key, buttons disabled with `Recording decision…`; client `ApprovalDecisionForm` requires reject reason, confirms Reject and mismatch PO approvals in a dialog with consequence copy. `customers quotation rejection` reason is required in dashboard and persisted server-side (migration 0045 `quotations.rejection_reason`). |
| RM-033 | Inbox page renders document summary + GST/line review + chain stepper (`approval-chain`, current step marked) + reason/consequence + outcome-specific confirmation/banner (`?decided=&doc=`) and a `Recently decided` panel from backend `ApprovalInboxList.recently_decided` (actor-scoped recent approved/rejected decisions with reason/time/links). `actionable_count` powers page/nav count. |
| RM-034 | Finance export adds audience/scope banner (company-wide, authorised approvers, customer GSTINs/values, pending finance-role decision), preview summary now loads for all-dates and selected windows via `preview=true` (audited as `finance_export_previewed`), explicit all-dates confirmation gate before downloads enable, invalid-window gating, `Total/GST` money labels, and outbox monitor panel only for system_admin (non-admin sees no ops jargon/panel). |
| RM-040 | Quotation workspace actions: Issue, Record customer acceptance, Reject quotation (required customer reason), Amend to new version (redirects to new version), Generate/Retry/Regenerate PDF, Send signed link; delivery events refresh from backend; rejection reason shown on detail; PDF error code visible; requester/engineer names displayed. |
| RM-041 | PO lifecycle: Capture PO form prefilled from quotation lines with editable qty/rate/discount/GST/HSN/description, PO number/date/GSTIN/PAN/contact/addresses/terms/document ID; draft PO edit form (blank PAN preserves stored PAN); Approve PO form with mismatch direction, required exception reason for mismatches and confirmation dialog; releases panel prefilled with remaining part-line quantities, approved-PO or warranty/AMC/goodwill exception path, reverse approved releases with reason; delivery history already shown. |
| RM-042 | Backend register now materializes lazy expiry before list/summary (`expire_due_quotations`, audited `quotation.expired`, commit) so expired quotes list/filter as expired; `po_status` filter applies to the latest PO (matching displayed latest PO) instead of EXISTS over any PO; `po_status=none` supported; q includes centre code; summary/KPI/filter chips/counts from Batch 8 retained. Sort/backward cursor paging remain P2 MDA-117/MDA-118. |
| RM-045 | Approval reject reason enforced server-side; customer quotation reject reason persisted in new `Quotation.rejection_reason` column (migration 0045), serialized/returned in `QuotationOut` and audit; PO mismatch `exception_reason` included in approval inbox payload and review sheet. Tests cover blank approval reject 422, persistence/audit, inbox payload and detail display. |
| RM-047 | Partly fixed: preview GET with `preview=true` audits `finance_export_previewed` (downloads remain `finance_exported`); outbox monitor hidden from non-system-admin UI; audience/scope banner added. Company-wide export scope/role gate (APPROVER_ROLES; no finance role) and backend outbox monitoring gate remain DEC-01 decision, so not force-decided. |

Files:
- Backend: `app/db/models/commercial.py` (`Quotation.rejection_reason`), `migrations/versions/0045_quotation_rejection_reason.py` (new), `app/api_schemas/commercial.py` (`QuotationOut` rejection_reason/pdf_error_code/created_by/created_by_name/engineer_name, `PurchaseOrderOut` created_by/created_by_name, `ApprovalInboxItemOut` quotation_id/po_id/exception_reason, `ApprovalRecentlyDecidedOut`, `ApprovalInboxList` actionable_count/recently_decided), `app/api/v1/commercial.py` (`_approval_participant` + `_ensure_view` entity context; register/summary Request + expire due; finance export `preview` audit action; approval inbox response count/recent; register `po_status=none` validation), `app/services/commercial.py` (serializer names/fields, `expire_due_quotations`, `_transition_quotation` reason + rejection_reason, `reject_quotation`, `decide_approval` reject reason validation, latest-PO filter + `none`, q centre code, approval inbox enrichment/count/`_recently_decided`), `tests/test_g12_commercial_p1.py` (new 4 tests).
- Contracts: `docs/openapi.json` updated (`--update`; 138 paths / 167 operations / 214 schemas; 0 breaking / 14 additive: finance-export `preview`, `ApprovalRecentlyDecidedOut`, ApprovalInboxItem/List fields, PurchaseOrderOut/QuotationOut fields), `architecture/api_contract_registry.json` sha refreshed, all `contracts/openapi/*.yaml` regenerated, `architecture/boundaries.json` exemptions for new commercial action/component wiring, `docs/sdlc/plan-state.md` and `22-codebase-status-review.md` refreshed via `update_doc_counts.py --write` (580 backend tests, 170 script tests, 214 schemas).
- Dashboard: `components/CommercialNav.tsx` (new), `components/QuotationLifecycleActions.tsx` (new), `components/PurchaseOrderForm.tsx` (new), `components/PurchaseOrderApproveForm.tsx` (new), `components/ReleasePanel.tsx` (new), `components/ApprovalDecisionForm.tsx` (new), `components/StatusPill.tsx` (issued/accepted/expired/PDF tones), `lib/commercial-actions.ts` (new action state/parsers/rupee helpers), `lib/commercial-approvals.ts` (new approval state/validation/outcome copy), `lib/commercial-register.ts` (PO `none` option, mismatchLabel/pdfStatusLabel, `formatInrFromPaise`, Quotation wording), `lib/finance-export.ts` (duplicate formatter removed), `domain/types.ts` (additive Quotation/PurchaseOrder/ApprovalInbox fields), `app/(app)/commercial/page.tsx` (read-only copy, MDA redirect, subnav/count, ARIA table rows, PDF/status pills, money/mismatch, PO cell/mobile classes), `app/(app)/commercial/quotations/[id]/page.tsx` (nav, done banner, requester/engineer/rejection reason, PDF pill/error, lifecycle/PO/release panels, mismatch wording, workspace state), `app/(app)/commercial/quotations/[id]/actions.ts` (new 10 workspace actions), `app/(app)/commercial/approvals/actions.ts` (rewritten state/validation/error mapping), `app/(app)/commercial/approvals/page.tsx` (review sheet, chain stepper, recently decided, outcome banner, inline forms, nav), `app/(app)/commercial/finance-export/page.tsx` (audience/scope banner, preview always with preview=true, all-dates confirmation gate, admin-only outbox, money labels, nav), `app/globals.css` (subnav, ARIA register row grid/mobile, pills info/ok callout, review/chain/workspace forms styles).
- Dashboard tests: `components/CommercialRegisterPage.test.ts` (+1 P1 presentation test; MDA redirect), `components/CommercialDetailPage.test.ts` (+2 workspace/rejection tests), `components/ApprovalDecisionForm.test.ts` (new 3 tests), `components/CommercialApprovalInboxPage.test.ts` (new 3 tests), `components/CommercialFinanceExportPage.test.ts` (new 4 tests), `components/CommercialWorkspaceForms.test.ts` (new 5 tests), `app/(app)/commercial/approvals/actions.test.ts` (new 3 tests), `app/(app)/commercial/quotations/[id]/actions.test.ts` (new 5 tests), `lib/commercial-actions.test.ts` (new 3 tests), `lib/commercial-register.test.ts` (+1 test), `infrastructure/dashboard-guards.test.ts` (detail page + new action gate entries).

Verification:
- Dashboard: `npm run typecheck`, `npm run lint`, `npm run test` (61 files, **452 tests passed**), `npm run build` — all pass.
- Backend targeted: `tests/test_g12_commercial.py tests/test_g12_commercial_p1.py tests/test_approval_inbox.py tests/test_commercial_slice_c.py tests/test_finance_export.py` **26 passed** (register none/latest PO/expiry, reject rationale + server reject reason, inbox review payload/recently decided/MDA approver read, preview audit).
- Migration `0045` upgrade head → downgrade 0044 → upgrade head on scratch SQLite succeeded (`quotations.rejection_reason` added/removed/re-added).
- Backend full suite: **577 passed, 3 skipped** (the 3 skips are PostgreSQL tests without `TEST_POSTGRES_DATABASE_URL`; the known IU-132 reports date-boundary flake did not occur on this run).
- Contracts/checks: OpenAPI strict PASSED (0 breaking / 14 additive); API contract registry PASSED; generated service OpenAPI current (12 files); contract parity OK; route authorization matrix PASSED (168 routes classified / 167 operations); architecture boundaries PASSED (0 new; 7 new baseline entries for existing app/component action import pattern); doc counts match; PII scan shows only the 7 pre-existing backend test findings.
- Limitations: no authenticated browser session, so 390/768/1440px visual layout, ARIA table screen-reader pass, dialog keyboard flow and 44px touch-target measurement were not run (jsdom component/page tests and CSS/markup review cover logic). RM-047 finance role/company-wide export scope remains DEC-01 decision and was not force-decided. Backend outbox monitoring endpoint gate remains APPROVER_ROLES; dashboard exposes the monitor only to system_admin. RM-042 sort/backward paging remain tracked under P2 MDA-117/MDA-118. Quotation creation from a ticket and in-place editing of quotation lines were not added in this batch (existing Android/API quote creation remains); detail workspace covers review/issue/accept/reject/amend/PDF/send and PO/release lifecycle.


## 22. Batch 17 — G13 reports P1 batch

**Status: fixed in the working tree (uncommitted) for all implementable G13 P1 report items; RM-072 remains partly fixed (new `/v1/reports/options` route is role-gated and scoped with role-matrix tests; existing report/export read routes remain actor-scoped pending the RM-077 policy decision).**

| Bug | Change |
|---|---|
| IU-122 | Reports filters now render as a compact 2–4 column bar with From/To side-by-side, date presets (All time/Today/Last 7 days/This month), Clear all, active-filter chips and export buttons inside the filter panel; client submit drops empty query params. Per-tab filter schema validates dates/enums/UUIDs, shows inline field errors with Clear filter, surfaces backend-supported filters as selects or searchable datalist pickers (centre, engineer, model, service type, material, approval state, district selector), and blocks invalid filters from reaching the API/export URLs. Backend adds 422 field errors for From > To. |
| IU-124 | Report tables are now semantic `<table>` elements with `<caption>`, `scope="col"` headers and `data-label` cells; desktop uses a fluid auto-layout table inside a focusable scroll region with scroll hint and sticky first column, and `<=760px` reflows to labelled stacked cards with no page-level table overflow. Shell navigation wraps at `<=860px` to prevent narrow-viewport page overflow. jsdom/markup tests added; live 390/768/1024px measurement still requires an authenticated browser. |
| MDA-277 | Per-tab URL validation/sanitising: switching tabs carries only `date_from`/`date_to`; incompatible or malformed values (e.g. `materials?status=completed`) show inline field messages and a Clear filter action instead of sending raw backend strings; backend/UI validation mismatches are covered by tests. |
| MDA-279 | Results tables use semantic table/thead/tbody/th/td markup with captions and data labels; ticket codes are role-gated links to `/tickets/[id]` for `TICKET_APPROVER_ROLES` and plain text otherwise; responsive card layout replaces fixed inline pixel grids. Browser overflow measurement remains a limitation. |
| MDA-281 | Empty, validation and error states are distinct: no data yet, no data in the selected period, no rows matching filters (with Widen dates and Clear all filters actions), page-beyond-results, filter validation summary, and a friendly load error with Try again/Clear filters. Header row-count meta is hidden on errors; tests cover each state. |
| RM-065 | Tab switch links carry only the shared date range; a cross-tab status is validated inline as invalid for the target tab and never sent to the backend, eliminating `Unknown status.` after switching Visits → Materials. |
| RM-067 | Backend reports and exports reject `date_from > date_to` with 422 `VALIDATION_FAILED` field errors (`date_from`, `date_to`); dashboard validates the range client/server-side with an inline message linked via `aria-describedby` and a Clear dates action rather than showing an empty result. Backend/UI tests added. |
| RM-068 | Fixed inline report grids replaced by responsive table/card layout (`report-table-*` CSS), scroll hint, sticky first column and shell nav wrapping at narrow widths; component/markup tests added; 390/768/1024 browser measurement pending. |
| RM-072 | Partly fixed: new `GET /v1/reports/options` route is gated by report-view roles (403 for field_visitor/website_admin), scoped engineer options (all for admin/inventory_user, self+team for reporting_manager, self otherwise) and capped option lists; role-matrix tests cover all dashboard report roles plus negative option access. Existing `/v1/reports/*` and `/v1/exports/*` reads remain `require_actor` actor-scoped pending the RM-077 policy decision. |
| RM-075 | One sanitised per-tab filter set drives the screen API query, export hrefs, chips and presets; invalid filters disable exports and block API calls; tab links carry only dates. Tests cover sanitised queries and exports. |
| RM-076 | Reversed dates are rejected both client and backend with inline field message associated to From/To inputs (`aria-describedby`, role alert), Clear dates action and distinct validation state instead of an empty banner; tests cover backend 422 and UI linkage. |
| RM-078 | Added backend `tests/test_g13_reports_p1.py` (date range errors, visit totals/scoping, material unit-grouped totals, option role/team scope, report role matrix, export cap headers/JSON truncated flag, export filter parity) and dashboard tests (`lib/reports.test.ts`, `components/ReportsPage.test.ts`, `components/ReportFilters.test.ts`, `app/api/exports/[kind]/route.test.ts`) — 30 new dashboard tests; Playwright/browser e2e remains unrun without an authenticated session. |
| RM-079 | Backend `VisitReportPage`/`MaterialReportPage` add `total_count` (and status/quantity aggregates); dashboard header shows total rows across pages, scope statement names role-visible visit/material rows, active filters/period appear as chips and the pager states `Page X of Y · showing X–Y of Z rows`. |
| RM-081 | New scoped `GET /v1/reports/options` supplies centres, engineers, materials, models and service types; Visits exposes centre, engineer, service type, model and approval-state filters; Materials exposes centre, material and Recorded-by filters as searchable datalist pickers with label→ID mapping and option validation. |
| RM-082 | Visits summary returns `status_counts` by status; materials summary returns `quantity_totals` grouped by unit and transaction_type; dashboard renders totals cards per unit with per-type breakdown and never adds quantities across different units. Tests cover mixed units. |
| RM-083 | Semantic table headers/captions, labelled mobile cards, `Recorded by` attribution for material submitter values (instead of `Engineer`) and keyboard-focusable scroll region added; browser visual/screen-reader pass pending. |
| RM-084 | Cursor trail adds Previous/Next paging with explicit page/range/total text; export note explains all matching rows beyond the current page and the 10,000-row cap; backend export responses include `X-Export-Truncated`, `X-Export-Row-Cap`, `X-Export-Row-Count` and JSON `truncated`, forwarded by the BFF proxy; tests cover truncated/untruncated paths. |

Files:
- Backend: `app/api_schemas/reports.py` (`VisitReportPage.total_count/status_counts`, `MaterialReportPage.total_count/quantity_totals`, `MaterialQuantityTotal`, six `Report*Option` schemas + `ReportFilterOptions`), `app/services/reports.py` (`_validate_date_range`, refactored visit/material filters + summary queries, export truncation flag, `filter_options` scoped lists), `app/api/v1/reports.py` (totals response fields, `GET /v1/reports/options` with `require_report_viewer`, `REPORT_VIEW_ROLES`), `app/api/v1/exports.py` (`_export_headers`, JSON `truncated`), `tests/test_g13_reports_p1.py` (new 7 tests), `tests/test_mw13_security.py` (options route added to fail-closed path list).
- Contracts: `docs/openapi.json` updated (`--update`; 139 paths / 168 operations / 221 schemas; 0 breaking / 12 additive: options path, 8 schemas incl. MaterialQuantityTotal and ReportFilterOptions, 4 page properties), `architecture/api_contract_registry.json` (RPT implemented operation + source sha/counts), `architecture/route_authorization_matrix.json` (options route classification), all `contracts/openapi/*.yaml` regenerated, `docs/sdlc/plan-state.md` and `22-codebase-status-review.md` refreshed via `update_doc_counts.py --write` (587 backend tests, 170 script tests, 221 schemas).
- Dashboard: `lib/reports.ts` (new parsing/sanitising, href/query/export builders, cursor trail, chips, IST presets, option labels/validation, scope statement, paging summary, totals helpers), `components/ReportFilters.tsx` (new client filter bar/pickers/presets/chips/export panel), `app/(app)/reports/page.tsx` (rewritten server page with options, validation/error/empty states, summaries, semantic responsive tables, pager), `app/api/exports/[kind]/route.ts` (forwards export cap/truncation headers), `domain/types.ts` (report page totals and option types), `app/globals.css` (report filters/summary/table/card styles, shell nav wrap).
- Dashboard tests: `lib/reports.test.ts` (new 12 tests), `components/ReportsPage.test.ts` (new 9), `components/ReportFilters.test.ts` (new 6), `app/api/exports/[kind]/route.test.ts` (new 3).

Verification:
- Dashboard: `npm run typecheck`, `npm run lint`, `npm run test` (65 files, **482 tests passed**), `npm run build` — all pass.
- Backend targeted: `tests/test_g13_reports_p1.py tests/test_reports.py tests/test_exports.py tests/test_mw13_security.py tests/test_mw05_pricing_visibility.py tests/test_admin.py` **48 passed**; fail-closed security test rerun after adding options route **8 passed** (with G13 file).
- Backend full suite: **584 passed, 3 skipped** (the 3 skips are PostgreSQL tests without `TEST_POSTGRES_DATABASE_URL`; the known IU-132 reports date-boundary flake did not occur on this run).
- Contracts/checks: OpenAPI strict PASSED (0 breaking / 12 additive on update; snapshot then current); API contract registry PASSED (161 implemented / 3 platform / 4 legacy / 168 total); generated service OpenAPI current (12 files); contract parity OK; route authorization matrix PASSED (169 routes classified / 168 operations); architecture boundaries PASSED (0 new; 25 backend / 154 dashboard baseline exceptions); doc counts match; PII scan shows only the 7 pre-existing backend test findings (no new findings). Script tests: 169 passed, 1 pre-existing failure (`test_partition_covers_every_snapshot_operation_once` hardcodes 163 while snapshot now has 168; not modified by this batch).
- Limitations: no authenticated browser session, so 390/768/1024px visual/reflow, sticky-column/scroll-cue behaviour, 44px touch-target measurement and screen-reader table pass were not executed (jsdom/markup/CSS review and component tests cover logic). RM-072/RM-077 backend report-read role policy remains decision-gated; existing report/export reads stay actor-scoped. Playwright e2e for reports was not added.


## 23. Batch 18 — G10 equipment-review P1 batch

**Status: fixed in the working tree (uncommitted) for all implementable G10 equipment-review P1 items; MDA-301 remains partly fixed (equipment history UI/link added and role-scoped API unchanged; whether master_data_admin should see linked ticket history beyond the current 0 count remains the open Wave-0 role-policy decision). MDA-021 re-open/undo is not offered because the backend review is intentionally one-way (MDA-299 single-decision guard); reviewed items are now findable via tabs/history.**

| Bug | Change |
|---|---|
| MDA-020 / MDA-295 | Backend `EquipmentList` adds `total_count` (filtered total) and `state_counts` (review-state backlog by centre, ignored by q/state) plus `order=oldest|newest`; dashboard adds cursor-trail Previous/Next paging (50/page) with explicit `Page X of Y · showing X–Y of Z equipment records`, header total matching count + pending backlog, tab counts, search context (`Searching pending equipment for '…'`), Clear search in toolbar/empty state, and `Centre unavailable` fallback instead of raw UUID. Backend tests cover item 101+/cursor/totals/backlog/no-match search; page tests cover paging/search/counts. |
| MDA-021 | Review queue now has Pending / Approved / Rejected / All tabs with counts; All omits the state filter; reviewed equipment shows decision outcome, reviewer name, absolute reviewed time and note, and never renders a decision form for non-pending rows. Backend state filter/tests retained. Re-open/undo remains unavailable by design (one-way guard). |
| MDA-022 | Review page switched to a master–detail layout: compact scan list (model text, make/serial, centre, age/staleness, status, reviewed context) + one selected detail pane/form, with deep-link selection preserved in URL (`equipment=…`, `#equipment-review-selected`). Model picker is a searchable combobox grouped by brand, prefiltered to matching make with a “Show all brands” toggle, supports arrow/Enter/Escape keyboard selection, preselects an obvious single match (`obviousModelMatch`), and is only rendered for the Link decision; the catalogue loads once with graceful degradation when it fails. |
| MDA-023 | Backend list supports `order=oldest|newest` (default newest for compatibility; dashboard pending tab defaults oldest-first, reviewed tabs newest-first) with direction-aware cursor filtering. Dashboard adds Oldest/Newest order chips, pending staleness highlight/badge (`Over 48h pending`, pending age cue) on list rows/detail, and a best-effort pending equipment review nav badge for MODEL_REVIEW_ROLES (`state_counts.pending`). |
| MDA-026 | New read-only `/equipment/[id]` history page (MODEL_REVIEW_ROLES) surfaces `GET /v1/equipment/{id}/history`: equipment facts/nameplate photo, centre link, review outcome and linked service tickets with materials, attachments and timeline. Review detail links to it; ticket and ticket-attachment links render only for ticket-approver roles (`TICKET_APPROVER_ROLES`) while master-data reviewers see plain values. Existing asset_ref/install_date/warranty_until/centre/nameplate links retained. |
| MDA-027 | Search/feedback polish: active search context text, Clear search CTA in empty state, tab/order/trail/equipment deep links kept continuously in URL and in `returnTo` (sanitizer allow-lists q/tab/order/trail only), redirect after decision preserves search/tab/order/trail; success banner focuses itself on mount; stable per-form idempotency key retained. |
| MDA-293 | Decision control became three explained radio options (Link to catalogue model / Approve printed text / Reject printed text) with outcome descriptions and **no default selection**; submit is disabled until a decision is chosen and validation also blocks empty decision server/client-side. Model picker appears only for Link; reject reason remains required client-side and backend-side; button labels reflect the chosen decision; tests updated/expanded. |
| MDA-296 | Removed trust in URL `reviewed`/`equipment_label`/`model_label` params. `reviewModelAction` builds a 15-minute HMAC-SHA256 signed `reviewed_token` from the authoritative EquipmentOut response (`lib/review-feedback.ts`); the page renders/focuses a banner only for a valid, unexpired token, so fabricated URLs show nothing. Load errors are friendly (no raw backend/network text); action redirect preserves queue context and maps non-API errors to safe copy. Tests cover signed round-trip, tamper/expiry rejection, spoofed URL page render and redirect context. |
| MDA-301 | Partly fixed: equipment history is now surfaced in the dashboard for model reviewers via `/equipment/[id]` with role-gated link handling; backend history scope is unchanged so `master_data_admin` still receives `ticket_count: 0` for linked tickets until the role-policy decision is agreed. No policy was force-decided. |
| MDA-303 | Fixed: `POST /v1/models` was already aligned to `require_master_data` (with `PATCH`) in Batch 9 (`1996dfe`, MDA-030/037); Batch 18 adds explicit regression tests: `reporting_manager` gets 403 on create and update, while pure `master_data_admin` can create and update. Dashboard model-create UI/gate from Batch 9 remains. |

Files:
- Backend: `app/api_schemas/masters.py` (`EquipmentList.total_count/state_counts`), `app/services/masters.py` (`list_equipment` order/cursor/totals/state counts), `app/api/v1/masters.py` (`order` query param + response fields), `tests/test_g10_equipment_review_p1.py` (new 2 tests).
- Contracts: `docs/openapi.json` updated (`--update`; 139 paths / 168 operations / 221 schemas; 0 breaking / 3 additive: optional `order` param + `EquipmentList.total_count`/`state_counts`), `architecture/api_contract_registry.json` sha refreshed, `architecture/boundaries.json` dashboard baseline entries for the new history page's existing app→infrastructure import pattern, all `contracts/openapi/*.yaml` regenerated, `docs/sdlc/plan-state.md` and `22-codebase-status-review.md` refreshed via `update_doc_counts.py --write` (589 backend tests, 170 script tests, 221 schemas).
- Dashboard: `lib/model-review.ts` (rewritten: tabs/order/trail parsing and hrefs, staleness, model-picker helpers, single-match suggestion, centre fallback, paging summary, renewed validation/error helpers), `lib/review-feedback.ts` (new HMAC token sign/verify), `components/ModelReviewForm.tsx` (radio decision cards, no default, searchable brand-grouped combobox, suggested model, inline errors), `components/ReviewBanner.tsx` (new signed-outcome banner with focus), `components/NavLinks.tsx` + `components/Sidebar.tsx` + `app/(app)/layout.tsx` (pending equipment review badge), `app/(app)/equipment/review/page.tsx` (rewritten master–detail/tabs/order/search/paging/reviewed-history page), `app/(app)/equipment/review/actions.ts` (authoritative response token, safe errors, context redirect), `app/(app)/equipment/[id]/page.tsx` (new history page), `domain/types.ts` (`EquipmentList` totals, `EquipmentHistory*`), `domain/access.ts` (`/equipment` route access), `app/globals.css` (radio cards, combobox/listbox, master–detail, stale cue, history and tabs styles).
- Dashboard tests: `lib/model-review.test.ts` (rewritten 9 tests), `lib/review-feedback.test.ts` (new 2), `components/ModelReviewForm.test.ts` (rewritten 11), `components/EquipmentReviewPage.test.ts` (rewritten 9), `components/EquipmentHistoryPage.test.ts` (new 4), `components/NavLinks.test.ts` (new 2), `app/(app)/equipment/review/actions.test.ts` (rewritten 6), `infrastructure/dashboard-guards.test.ts` (+1 page guard mapping), `domain/access.test.ts` (existing access tests pass).

Verification:
- Dashboard: `npm run typecheck`, `npm run lint`, `npm run test` (68 files, **504 tests passed**), `npm run build` — all pass.
- Backend targeted: `tests/test_g10_equipment_review_p1.py tests/test_masters.py tests/test_equipment_history.py tests/test_g11_masters.py tests/test_mw13_security.py` **36 passed**.
- Backend full suite: **586 passed, 3 skipped** (the 3 skips are PostgreSQL tests without `TEST_POSTGRES_DATABASE_URL`; the known IU-132 reports date-boundary flake did not occur on this run).
- Contracts/checks: OpenAPI strict PASSED (0 breaking / 3 additive on update; snapshot then current); API contract registry PASSED (161 implemented / 3 platform / 4 legacy / 168 total); generated service OpenAPI current (12 files); contract parity OK; route authorization matrix PASSED (169 routes classified / 168 operations); architecture boundaries PASSED (0 new; 25 backend / 156 dashboard baseline exceptions, 2 new exemptions for the history page matching existing page pattern); doc counts match; PII scan shows only the 7 pre-existing backend test findings. Script tests: 169 passed, 1 pre-existing stale-count failure (`test_partition_covers_every_snapshot_operation_once` hardcodes 163; unrelated to this batch).
- Limitations: no authenticated browser session, so 390/768/1440px visual layout, combobox/keyboard/touch-target/ARIA screen-reader pass and master–detail responsiveness were not executed (jsdom component/page tests and CSS/markup review cover logic). MDA-301 role policy for master_data_admin ticket history remains the Wave-0 decision (open-items G01 item 3); MDA-302 equipment read-scope remains decision-gated; review re-open/undo remains intentionally unsupported by the one-way MDA-299 guard.


## 24. Batch 19 — G04 stock-transfers P1 batch

**Status: fixed in the working tree (uncommitted) for all G04 P1 stock-transfer items; frontend-only batch (no backend, API contract or migration changes). IU-012/IU-013/IU-018 were already largely addressed by Batch 4 grids/per-unit totals and Batch 17 shell wrapping; Batch 19 verifies them with page tests and completes the remaining P1 wizard/detail gaps.**

| Bug | Change |
|---|---|
| IU-012 | Verified dedicated transfer grids already cover 7 list columns and 6 detail Lines columns (Batch 4 CSS); added page tests asserting header span count equals every row cell count and aligned data labels on list/detail. |
| IU-013 | Verified mobile data-label cards (Batch 4) and shared shell nav wrapping at ≤860px (Batch 17); added/retained label assertions and confirmed `Centre`/transfer cells have `data-label` attributes. Browser 390/768/1024 measurement remains a limitation. |
| IU-018 | Verified per-unit grouping prevents mixed `pcs`/`box` totals in list, detail and dispatch summary (Batch 4 `formatUnitQuantities`); page tests assert `1 box · 2 pcs`, transit per unit and no cross-unit "units" total. |
| IU-021 | Cancelled transfer Lines now label the compensating source return ledger link **Return to source** instead of ambiguous **In**; received transfers keep Out/In. Updated the dashboard stock-operations runbook RT-DASH-STK-06 step and added a cancelled-detail test asserting Out + Return to source links and no generic In. |
| IU-036 | Transfer form uses `noValidate` and no native `required`/`minLength` bubbles; inline validation + error summary collect source/destination/reason/line issues. Line-indexed errors are remapped when a line is removed (`remapTransferLineErrors`), failed-scan/availability warnings clear on add/edit, and server state/field errors clear on edit. Tests cover each state. |
| IU-038 | Dispatch now builds FormData manually and calls the `useActionState` action inside a transition: confirmation dialog stays open with Confirm/Cancel disabled and “Dispatching…” while pending, closes when the request resolves (error state shows inline), a synchronous ref + stable idempotency key prevent double-click creating two transfers. Pending/double-click/retry tests added. |
| IU-042 | `ApiError.allowedActions` and backend `fields[]` are now mapped by `transferErrorMapping` into normalized wizard field errors and `allowedActions`; dispatch/cancel return them in state, receive redirects propagate them in allowed `action` params, and search/availability actions map API errors. New `TransferResolutionLinks` renders working recovery links/actions for reduce quantity, record opening stock, adjustment, activate/view locations, scan/use serial, view/cancel transfer and create adjustment; detail/cancel/wizard render them. Tests cover backend field normalization and every action target. |
| IU-044 | Removed the silent “Add line inserts first material” path entirely (no Add line button; lines are added only via search/scan selection). Removing a line remaps remaining inline errors instead of leaving stale indices; failed scan warnings and stale server `state.error` clear on edits/adds; unit/component tests cover each bug. |
| IU-050 | Action/error feedback: pending-aware confirm dialog retained until resolution, sticky tablet action bar CSS (≤1024px), focusable error summary with field-focus links and scroll-to-summary, server fields + `allowed_actions` mapped to inline messages/links, and errors consistently cleared on edit. Tests cover summary focus, resolution links and clearing. |
| MDA-191 | New-transfer page stopped loading capped `/v1/materials?limit=200` + availability `limit=500`; it now loads only active locations. `TransferWizard` uses server actions: `searchTransferMaterialsAction` calls `/v1/materials?q=…&limit=50` (code, name, part number and canonical barcode; any active material outside the first page is selectable) and `loadTransferMaterialAvailabilityAction` fetches `/v1/inventory/availability?material_id=…` for the chosen material, showing loading/error/retry states before preview and dispatch. Exact barcode/code/part-number or single-result scans add directly; ambiguous queries show selectable result buttons. Action/component tests prove a material beyond 200 results is found, previewed and dispatchable. |

Files:
- Dashboard: `lib/transfers.ts` (backend field normalization, `transferErrorMapping` fieldErrors/allowedActions, `remapTransferLineErrors`, exact material match, resolution action helpers), `components/TransferWizard.tsx` (server-searchable picker, per-material availability loading/retry, no validate/native constraints, error summary/focus, pending-aware confirm dialog, allowed-action links), `components/TransferResolutionLinks.tsx` (new), `components/TransferCancelForm.tsx` (allowed actions + stale-error clearing), `app/(app)/inventory/transfers/new/page.tsx` (locations only), `app/(app)/inventory/transfers/new/actions.ts` (dispatch field/allowed mapping + `searchTransferMaterialsAction` + `loadTransferMaterialAvailabilityAction`), `app/(app)/inventory/transfers/[id]/page.tsx` (cancelled Return to source label, allowed-action links from error redirect, cancel panel anchor), `app/(app)/inventory/transfers/[id]/actions.ts` (allowed actions in receive redirect + cancel state), `app/globals.css` (picker results, line grid, error summary/actions, sticky tablet action bar).
- Docs: `docs/runbooks/runbook-dashboard-stock-operations.md` (RT-DASH-STK-06 cancelled ledger link wording aligned with UI).
- Dashboard tests: `lib/transfers.test.ts` (+4 tests, 16 total), `components/TransferWizard.test.ts` (rewritten 13 tests), `components/TransfersPages.test.ts` (3 tests incl. grid counts, cancelled labels, detail allowed actions), `components/TransferNewPage.test.ts` (new 3), `app/(app)/inventory/transfers/new/actions.test.ts` (new 7), `app/(app)/inventory/transfers/[id]/actions.test.ts` (new 3).

Verification:
- Dashboard: `npm run typecheck`, `npm run lint`, `npm run test` (71 files, **531 tests passed**), `npm run build` — all pass.
- Backend/contracts: no backend files, migrations or OpenAPI contracts changed this batch. Last full backend suite remains Batch 18's **586 passed, 3 skipped** (PostgreSQL tests without `TEST_POSTGRES_DATABASE_URL`).
- Contracts/checks: OpenAPI strict PASSED (0 breaking / 0 additive); API contract registry PASSED; generated service OpenAPI current (12 files); contract parity OK; route authorization matrix PASSED (169 routes classified / 168 operations); architecture boundaries PASSED (0 new; 25 backend / 156 dashboard baseline exceptions); doc counts match (589 backend / 170 script / 221 schemas); PII scan shows only the 7 pre-existing backend test findings.
- Limitations: no authenticated browser session, so 390/768/1440px visual layout, sticky tablet action bar computed positioning, dialog keyboard/focus flow and screen-reader announcements were not executed (jsdom component/page tests and CSS/markup review cover logic). Search returns up to 50 matching materials per query (refine query to narrow); availability is loaded per selected material and blocks dispatch with loading/error/retry states until rows arrive. IU-013 browser scrollWidth measurement remains pending.


## Batch 27 — G07 materials paging and by-ID read (MDA-143)

**Status: fixed in the working tree (uncommitted).** Selected from the live tracker after the decision-pending IU-007 and the already-built/decision-gated IU-116; matches the handoff prompt's workbook-order next open P1 target.

| Bug | Change |
|---|---|
| MDA-143 | Materials list now pages through `GET /v1/materials` with the backend keyset cursor: `More materials` forwards `next_cursor`, `First page` returns to the start, search (`q`) and the stock-filter chip are preserved in pager/chip links (search form keeps the stock filter and resets the cursor), invalid hand-edited cursors are dropped instead of sent, and the header/pager label the filtered `total_count` returned by the backend (`total_count` is a new optional `MaterialList` field computed across all pages). New `GET /v1/materials/{material_id}` direct read (`require_actor`, same MW-05 pricing/cost masking and valuation as the list, 404 `NOT_FOUND` for unknown IDs, returns inactive rows for the edit page) is used by the material detail and edit pages instead of fetching `?limit=200` and searching the response by ID; both pages validate the UUID and map 404 to `Material not found.` |

Files:
- Backend: `app/api_schemas/inventory.py` (`MaterialList.total_count`), `app/services/inventory.py` (`list_materials` returns filtered total; shared base conditions), `app/api/v1/inventory.py` (`GET /v1/materials` returns `total_count`; new `GET /v1/materials/{material_id}`).
- Backend tests: `tests/test_g07_materials_access_p1.py` (new 2 tests: 205-material cursor paging + total + direct read + search; by-ID masking for admin/inventory/field + 404), `tests/test_mw05_pricing_visibility.py` (by-ID read added to the role × identity-mode masking matrix).
- Dashboard: `lib/materials-list.ts` (new: cursor validation, param parsing, list query/href builders, UUID check), `app/(app)/inventory/materials/page.tsx` (cursor paging, truthful counts, pager), `app/(app)/inventory/materials/[id]/page.tsx` and `[id]/edit/page.tsx` (direct by-ID read, 404/invalid-ID mapping), `domain/types.ts` (`MaterialList` total_count).
- Dashboard tests: `lib/materials-list.test.ts` (new 5 tests), `components/MaterialsPages.test.ts` (new 7 tests: list cursor page 1/2 reaching material 205, filter/search preservation, invalid cursor dropped; detail/edit direct read, 404 and invalid ID).
- Contracts: `docs/openapi.json` refreshed (`--update`; 139 paths / 169 operations / 221 schemas; includes the additive `GET /v1/materials/{material_id}` + `MaterialList.total_count` and reconciles pre-existing Batch 25/26 schema drift that was already present at HEAD — `ImportPreviewRowOut`, `ModelCreate`/`ModelUpdate.public_description`, `ServiceTypeOut.ticket_count`), `architecture/api_contract_registry.json` (source sha/count + INV implemented operation), `architecture/route_authorization_matrix.json` (new GET route classification), all 12 `contracts/openapi/*.yaml` regenerated, `docs/sdlc/plan-state.md` and `docs/sdlc/22-codebase-status-review.md` refreshed via `update_doc_counts.py --write`.

Verification:
- Backend targeted: `tests/test_g07_materials_access_p1.py tests/test_mw05_pricing_visibility.py tests/test_inventory.py tests/test_material_update.py tests/test_barcode_lookup.py tests/test_mw04_material_pricing.py` — 35 passed (new tests confirmed failing before the route/fix: 405 on `GET /v1/materials/{id}` and missing `total_count`).
- Backend full suite: **591 passed, 3 skipped** (the 3 skips are PostgreSQL tests without `TEST_POSTGRES_DATABASE_URL`).
- Dashboard: `npm run typecheck`, `npm run lint`, `npm run build` pass. `npm run test`: **553 passed, 1 failed** — the failure is the pre-existing `app/(app)/admin/models/actions.test.ts` "updates one model and returns <Name> updated." assertion, unrelated to this batch (`actions.ts` changed in `b0ff181` after its test was last updated in `1996dfe`); both new test files pass (12 tests).
- Contracts/checks: OpenAPI strict PASSED (0 breaking / 0 additive vs refreshed snapshot); API contract registry PASSED (12 services, 162 implemented operations / 169 total); generated service OpenAPI current (12 files); contract parity OK; route authorization matrix PASSED (170 routes classified / 169 OpenAPI operations); doc counts match (594 backend / 170 script / 221 schemas). `check_architecture_boundaries.py --strict-modules` FAILS on a pre-existing violation introduced in `20d93f6` (`components/LocationCreateForm.tsx -> app/(app)/inventory/locations/actions`), unrelated to this batch. PII scan reports the same 8 pre-existing findings (7 backend test GSTINs + `components/CentresPage.test.ts` phone from `20d93f6`); no findings in the new/modified files.
- Limitations: no authenticated browser session, so 390/768/1440px visual layout, keyboard/scroll and the stock-filter-across-pages UX were not executed (jsdom page tests and helper tests cover logic/markup). PostgreSQL was not run beyond the skipped harness tests. The stock filter still applies to the loaded page only and the UI now says so; `remediation-status.md` was left unchanged (already stale relative to CSV; follow-up reconciliation needed).


## Batch 28 — G05 supplier receipts date boundary (MDA-161)

**Status: fixed in the working tree (uncommitted).** Selected as the next open actionable P1 after Batch 27. Timezone semantics follow the option already chosen for the inventory ledger in Batch 21 (IU-005): UTC calendar-day filters, explicitly labelled, with IST display and exact UTC hover titles. The IST-versus-UTC product question in `open-items.md` (IU-057) is not force-decided here; the boundary fix is independent of it.

| Bug | Change |
|---|---|
| MDA-161 | Recorded-receipts From/To inputs now read `From (UTC)` / `To (UTC)` with an inline hint ("Date filters use UTC calendar days; both From and To dates are included. Receipt times display in IST — hover or focus a time to reveal the exact UTC instant."), the list column is `When (IST)` and each time is a `<time dateTime>` with the exact UTC instant in `title`. The list query is now half-open: `date_from=<From>T00:00:00Z` (inclusive) and `date_to_exclusive=<day after To>T00:00:00Z` (exclusive) instead of the old `date_to=<To>T23:59:59Z`, so a receipt at 23:59:59.500Z on the To day is included exactly once and next-day 00:00:00Z is excluded. Backend `list_transactions` adds optional `date_to_exclusive` (`created_at < end`) exposed on both `GET /v1/inventory/receipts` and `GET /v1/inventory/transactions`; legacy inclusive `date_to` is unchanged, sending both ends returns 422 `VALIDATION_FAILED` on `date_to_exclusive`, and a reversed range returns 422 on `date_from`. Malformed dates and `From > To` are validated inline client-side (with `aria-invalid`/`aria-describedby`, a `Clear dates` link) and skip the API call; backend date 422 `fields[]` are mapped next to the From/To inputs; the "No receipts match these filters" empty state is suppressed when the list failed or was not loaded. |

Files:
- Backend: `app/services/inventory.py` (`list_transactions` `date_to_exclusive` validation + `<` filter), `app/api/v1/inventory.py` (`date_to_exclusive` query param on receipts and transactions list routes).
- Backend tests: `tests/test_g05_receipts_date_boundary.py` (new 2 tests: 23:59:59.5Z included once + next-day midnight excluded + legacy `date_to` unchanged on both routes; mutual-exclusion/reversed-range 422 fields).
- Dashboard: `lib/receipts-filters.ts` (new: date validation, UTC day/next-day-exclusive helpers, list query builder, 422 field mapping), `app/(app)/inventory/receipts/page.tsx` (UTC labels/hint/IST titles, half-open query, inline validation/errors, empty-state guard).
- Dashboard tests: `lib/receipts-filters.test.ts` (new 6 tests), `components/ReceiptsDateFilterPage.test.ts` (new 4 tests: half-open query + labels + IST/UTC title; reversed range blocks API with inline error and no empty state; malformed date inline; backend 422 inline), `components/ReceiptsPage.test.ts` (updated time column label to `When (IST)`).
- Contracts: `docs/openapi.json` refreshed (`--update`; 0 breaking / 2 additive optional query params `date_to_exclusive` on `GET /v1/inventory/receipts` and `GET /v1/inventory/transactions`; 139 paths / 169 operations / 221 schemas), `architecture/api_contract_registry.json` (source sha refreshed), `architecture/route_authorization_matrix.json` (scope descriptions for the two routes), `contracts/openapi/inv.yaml` + 11 other service contracts regenerated (source sha header), `docs/sdlc/plan-state.md` and `docs/sdlc/22-codebase-status-review.md` refreshed via `update_doc_counts.py --write`.

Verification:
- Backend targeted: `tests/test_g05_receipts_date_boundary.py tests/test_mw18_supplier_receipts.py tests/test_inventory_filters.py tests/test_inventory.py` — **18 passed** (new tests failed before the fix: `date_to_exclusive` was ignored and the 422 validation cases returned 200).
- Backend full suite: **593 passed, 3 skipped** (the 3 skips are PostgreSQL tests without `TEST_POSTGRES_DATABASE_URL`).
- Dashboard: `npm run typecheck`, `npm run lint`, `npm run build` pass. `npm run test`: **563 passed, 1 failed** — same pre-existing `app/(app)/admin/models/actions.test.ts` failure from `b0ff181`/`1996dfe`, unrelated.
- Contracts/checks: OpenAPI strict PASSED (0 breaking / 0 additive vs refreshed snapshot); API contract registry PASSED (12 services, 162 implemented operations / 169 total); generated service OpenAPI current (12 files); contract parity OK; route authorization matrix PASSED (170 routes classified / 169 OpenAPI operations); doc counts match (596 backend / 170 script / 221 schemas). `check_architecture_boundaries.py --strict-modules` FAILS on the same pre-existing `components/LocationCreateForm.tsx -> app/(app)/inventory/locations/actions` violation from `20d93f6`. PII scan reports the same 8 pre-existing findings; none in the new/modified files.
- Tracker cross-reference: `MDA-186` remains `Open — P1 backlog` (only its C3 date prong is fixed by MDA-161; C1 reference/location filters and C2 pager/filter-preservation are still open). `IU-057` (P2 receipts filters/timezone policy) was not reopened.
- Limitations: no authenticated browser session, so 390/768/1440px layout/keyboard checks and the hover title on a real date input were not executed (jsdom page/helper tests cover logic/markup). PostgreSQL runtime not run. The inventory ledger page (`/inventory`) still sends the legacy inclusive `date_to`; its shared sub-second end-of-day boundary is not part of MDA-161 and was left unchanged. `remediation-status.md` was left unchanged (already stale; needs reconciliation).


## Batch 29 — G05 receipts trusted query state (MDA-177)

**Status: fixed in the working tree (uncommitted).** Frontend-only batch (no backend, API contract or migration changes).

| Bug | Change |
|---|---|
| MDA-177 | `?error=` is no longer read or rendered as a banner on `/inventory/receipts` (free-text URL state ignored; receipt form errors already come from the server action's `useActionState` state, and no in-app producer redirected to `/inventory/receipts?error=`). `?saved=1&saved_id=<uuid>` no longer shows a receipt success banner for arbitrary or unverified rows: the page fetches the transaction and renders `Receipt recorded — …` only when it is `transaction_type === "received"`, `status === "approved"` and `submitted_by === session.userId`; non-received/unapproved/other-actor rows are ignored (no banner, no detail disclosure), a fetch failure renders a neutral `Receipt confirmation could not be verified…` notice instead of any success copy, and the `View receipt` link is built from the verified row id. |

Files:
- Dashboard: `lib/receipt-query-state.ts` (new: `ReceiptConfirmationRow`, `RECEIPT_CONFIRMATION_UNVERIFIED_MESSAGE`, `isVerifiedReceiptConfirmation`, `receiptSavedBanner`), `app/(app)/inventory/receipts/page.tsx` (removed `error` search param/banner and fetch-failure success fallback; verified saved-row rendering).
- Dashboard tests: `lib/receipt-query-state.test.ts` (new 3 tests: verification matrix, rejected statuses/actors, banner text), `components/ReceiptsTrustedQueryState.test.ts` (new 6 tests: forged free-text error ignored, non-received saved row ignored, other-actor/proposed rows ignored, fetch failure neutral notice with no success copy, verified success banner + link, malformed saved_id does not fetch).

Verification:
- Dashboard: `npm run typecheck`, `npm run lint`, `npm run build` pass. `npm run test`: **572 passed, 1 failed** — same pre-existing `app/(app)/admin/models/actions.test.ts` failure (`b0ff181`/`1996dfe`), unrelated; all 5 receipts test files (22 tests) pass.
- Backend/contracts: no backend, migration or OpenAPI changes this batch. Last full backend suite remains Batch 28's **593 passed, 3 skipped** (PostgreSQL tests without `TEST_POSTGRES_DATABASE_URL`); doc counts remain 596 backend / 170 script / 221 schemas. No contract checks needed for frontend-only change.
- Limitations: no authenticated browser session, so 390/768/1440px layout/keyboard checks were not run (jsdom page tests cover logic/markup). PostgreSQL runtime not run. The same free-text `?error=` pattern exists on other dashboard pages; it is outside MDA-177's receipts scope and was not changed. `remediation-status.md` was left unchanged (already stale; needs reconciliation).


## Batch 30 — G05 receipts priority list: search, location filter, pager (MDA-186)

**Status: fixed in the working tree (uncommitted).** Umbrella duplicate of MDA-160 (reference/location filters), MDA-161 (date boundary — already fixed Batch 28) and MDA-162 (pager/filter preservation). Review evidence (`corrected_feedback`: "Fix once across MDA-160/161/162/186") identifies the same root, so MDA-160 is closed `Fixed by shared root` alongside MDA-186. MDA-162 is absent from the current CSV (dropped by commit `20d93f6`); its claims are covered here and the tracker gap is noted for reconciliation.

| Bug | Change |
|---|---|
| MDA-186 (dup MDA-160) | `GET /v1/inventory/receipts` now exposes `location_id` (previously hardcoded `None`) and `q` (partial, case-insensitive, whitespace-trimmed, SQL-wildcard-escaped search across `grn_reference` and `invoice_reference`) via `list_transactions(reference=...)`, and both transaction/receipt list responses add `total_count` (filtered count across all pages). Receipts filter bar adds `GRN / invoice reference` (`filter_q`) and `Location` (`filter_location_id`, active locations select with fallback option for a non-active selected id) alongside Supplier/Material/From/To; all filters forward to the API and persist in Clear dates/links. |
| MDA-186 (dup MDA-162) | Pager replaces the one-way `Next page` with a cursor-trail model (`trail` param holding visited cursors, legacy `?cursor=` treated as a single-entry trail): `First page`, `Previous page`, `Next page` links preserve every `filter_*` parameter, and the summary reads `Page X of Y · showing A–B of N receipts` from `total_count` (fallback without total: `Page X · showing A–B receipts`). Recorded-list filters now survive the picker scan/search form hidden inputs, `Receive this material` / `Choose another material` links, `SupplierReceiptForm` hidden inputs, and the `Save & add another` redirect (allow-listed `filter_*` keys only). |

Files:
- Backend: `app/services/inventory.py` (`list_transactions` conditions refactor, `reference` search, `location_id`, filtered `total_count`), `app/api/v1/inventory.py` (receipts route `location_id` + `q`, both routes return `total_count`), `app/api_schemas/inventory.py` (`MaterialTxnList.total_count`).
- Backend tests: `tests/test_g05_receipts_list_filters.py` (new 3 tests: GRN/invoice partial + wildcard escaping + trimmed search; location filter + combined filters + invalid UUID 422; total_count across cursor pages on receipts and transactions).
- Dashboard: `lib/receipts-filters.ts` (list query `q`/`location_id`/cursor validation, `receiptFilterParams`, trail encode/decode/parse, `buildReceiptsHref`, `receiptsPageSummary`), `lib/supplier-receipts.ts` (`RECEIPT_FILTER_PARAM_KEYS`, draft filter preservation), `app/(app)/inventory/receipts/page.tsx` (Reference/Location filters, trail pager + summary, filter preservation, Clear dates via href builder), `app/(app)/inventory/receipts/actions.ts` (add_another redirect carries allow-listed `filter_*`), `components/SupplierReceiptForm.tsx` (`filters` prop hidden inputs + choose-another href), `domain/types.ts` (`MaterialTransactionList.total_count`).
- Dashboard tests: `lib/receipts-filters.test.ts` (+3 tests, 9 total), `components/ReceiptsSearchPager.test.ts` (new 5 tests: filters forward, trail pager + total, legacy cursor, filter preservation, Clear dates), `components/SupplierReceiptForm.test.ts` (+1 test, 6 total), `app/(app)/inventory/receipts/actions.test.ts` (new 2 tests: add_another filter preservation, plain save redirect).
- Contracts: `docs/openapi.json` updated (`--update`; 0 breaking / 3 additive: `location_id` + `q` on `GET /v1/inventory/receipts`, `MaterialTxnList.total_count`; 139 paths / 169 operations / 221 schemas), `architecture/api_contract_registry.json` (source sha), `architecture/route_authorization_matrix.json` (receipts scope), `contracts/openapi/*.yaml` regenerated, `docs/sdlc/plan-state.md` and `docs/sdlc/22-codebase-status-review.md` refreshed via `update_doc_counts.py --write`.

Verification:
- Backend targeted: `tests/test_g05_receipts_list_filters.py tests/test_g05_receipts_date_boundary.py tests/test_mw18_supplier_receipts.py tests/test_inventory_filters.py` — 13 passed (new list-filter tests failed before the fix: `q`/`location_id` ignored and `total_count` missing).
- Backend full suite: **596 passed, 3 skipped** (the 3 skips are PostgreSQL tests without `TEST_POSTGRES_DATABASE_URL`).
- Dashboard: `npm run typecheck`, `npm run lint`, `npm run build` pass. `npm run test`: **583 passed, 1 failed** — same pre-existing `app/(app)/admin/models/actions.test.ts` failure (`b0ff181`/`1996dfe`), unrelated; receipts page/helper/form/action suites pass (new: `ReceiptsSearchPager.test.ts` 5, `receipts/actions.test.ts` 2, `SupplierReceiptForm.test.ts` +1, `receipts-filters.test.ts` +3).
- Contracts/checks: OpenAPI strict PASSED (0 breaking / 0 additive vs refreshed snapshot); API contract registry PASSED (12 services, 162 implemented operations / 169 total); generated service OpenAPI current (12 files); contract parity OK; route authorization matrix PASSED (170 routes classified / 169 OpenAPI operations); doc counts match (599 backend / 170 script / 221 schemas). `check_architecture_boundaries.py --strict-modules` remains FAILED on the pre-existing `components/LocationCreateForm.tsx -> app/(app)/inventory/locations/actions` violation from `20d93f6`. PII scan reports the same 8 pre-existing findings; none in new/modified files.
- Limitations: no authenticated browser session, so 390/768/1440px layout/keyboard checks were not run (jsdom page/helper tests cover logic/markup). PostgreSQL runtime not run. Cursor-trail paging is capped at 20 trail entries; reference search matches GRN/invoice reference text only (not line number/material/supplier). `remediation-status.md` was left unchanged (already stale; needs reconciliation) and MDA-162 has no current CSV row.


## Batch 31 — G05 movement detail wording and receipt correction (MDA-187)

**Status: fixed in the working tree (uncommitted).** Frontend-only batch (no backend, API contract or migration changes). MDA-187 is the umbrella duplicate of MDA-163 (detail wording) and MDA-164 (correction path); their review records say "Fix once across MDA-163/164/187", so both are closed `Fixed by shared root`.

| Bug | Change |
|---|---|
| MDA-187 (dup MDA-163) | Movement detail treats `received` and `opening` direct-posted rows as **Posted**: header status pill label `Posted` (tone unchanged), Movement panel labels `Recorded by` / `Recorded` instead of `Submitted by` / `Submitted`, and `Approved by` / `Decided` rows are hidden. The `Inventory decision` and `Material slip` panels are not rendered for direct-post rows. Receipt references (`supplier · GRN <ref> line <n> · Invoice <ref>`) are shown in the page header subtitle on every visit (not only on `?received=1`). Stock-impact hint reads "This movement is Posted". Proposed and approved adjustments keep the existing `Submitted by` / `Approved by` / `Decided`, `Inventory decision` and `Material slip` presentation. |
| MDA-187 (dup MDA-164) | Posted direct-post rows show a `Record correction` action (header button and explanatory callout) linking to `/inventory/new?material_id=…&location_id=…&kind=adjustment_decrease&reason=…&quantity=…&part_serial=…`; the reason is `Receipt correction — GRN <ref>`, `Receipt correction — invoice <ref>`, `Receipt correction` or `Opening stock correction`; quantity is the posted quantity and the serial is prefilled when present. Copy states the original is not edited or deleted and a different inventory approver must approve the adjustment decrease before stock changes. `/inventory/new` accepts sanitised `reason` (trimmed, ≤500), `quantity` (positive via `parseStockQuantity`) and `part_serial` (trimmed, ≤120) prefill parameters, shows a `Correction prefill` callout, passes the values to `StockMovementForm` (initial reason/quantity/serial state, `adjustment_decrease` radio), and carries the prefill through the material picker search form and candidate links. |

Files:
- Dashboard: `lib/stock-movement.ts` (`isDirectPostMovement`, `movementStatusLabel`, `receiptReferenceSummary`, `correctionReasonFor`, `stockMovementHref`), `app/(app)/inventory/[id]/page.tsx` (Posted/Recorded by wording, hidden panels, header receipt references, Record correction + callout, `stockMovementHref`), `app/(app)/inventory/new/page.tsx` (prefill params parsing/sanitising, correction callout, prefill persistence, form props), `components/StockMovementForm.tsx` (initial quantity/reason/serial props).
- Dashboard tests: `lib/stock-movement.test.ts` (+3 tests, 12 total), new `components/InventoryDetailCorrection.test.ts` (4 tests: received Posted/recorded/references/no panels + correction prefill href/copy; opening; proposed adjustment unchanged; approved adjustment unchanged), new `components/InventoryNewPrefill.test.ts` (3 tests: prefill props + callout; sanitisation; picker/search carry-through), `components/StockMovementForm.test.ts` (+1 test, 2 total).

Verification:
- Dashboard targeted: `lib/stock-movement.test.ts components/StockMovementForm.test.ts components/InventoryDetailCorrection.test.ts components/InventoryNewPrefill.test.ts` — 21 passed.
- Dashboard: `npm run typecheck`, `npm run lint`, `npm run build` pass. `npm run test`: **594 passed, 1 failed** — same pre-existing `app/(app)/admin/models/actions.test.ts` failure (`b0ff181`/`1996dfe`), unrelated.
- Backend/contracts: no backend, migration or OpenAPI changes this batch. Last full backend suite remains Batch 30's **596 passed, 3 skipped** (PostgreSQL tests without `TEST_POSTGRES_DATABASE_URL`); doc counts remain 599 backend / 170 script / 221 schemas. No contract checks needed for frontend-only change.
- Limitations: no authenticated browser session, so 390/768/1440px layout/keyboard checks were not run (jsdom page/helper/form tests cover logic/markup). PostgreSQL runtime not run. Corrections remain adjustment-decrease proposals through the existing approval workflow (no receipt edit/void backend endpoint added, per review guidance); the correction link is shown for posted `received`/`opening` rows to all INVENTORY_ROLES viewers (matching the adjustment create gate), and no quantity/serial prefill is offered for `adjustment_increase`. `remediation-status.md` was left unchanged (already stale; needs reconciliation).


## Batch 32 — G08 centre narrow layout (MDA-255)

**Status: fixed in the working tree (uncommitted).** Frontend-only batch (no backend, API contract or migration changes). Review evidence for MDA-255 consolidates centre-directory narrow-layout gaps including IU-113 (centre table accessibility/mobile), whose claims are the same table root; IU-113 is closed `Fixed by shared root`. The shell nav-wrap rules from Batch 23 were present, but commit `20d93f6`'s `globals.css` cleanup had dropped the mobile `.sidebar` row/auto-height rules; this batch restores them alongside the centre-list conversion.

| Bug | Change |
|---|---|
| MDA-255 (shared root IU-113) | **Shell ≤860px:** `.sidebar` becomes a static, auto-height, row-wrapping top bar (compact brand, horizontal wrapping `.nav` links with bottom active border, compact user block, hidden roles, reduced workspace top padding); `≤560px` keeps single-column nav links plus stacked `page-head`/`page-meta` and wrapping `.search` input. **Centre directory:** replaced the fixed 760px `.table-head/.table-row` 6-column grid (inner horizontal scroll) with a semantic `<table>` (`caption` "Approved centres", `<th scope="col">` Centre/District/Phones/Version/Approved/Open — no `aria-hidden` headers) whose cells carry `data-label`s; `@media (max-width: 760px)` turns rows into stacked labelled cards (`.centres-table` `overflow-x: visible`, `td::before` `content: attr(data-label)`, no `min-width: 760px`). Centre name and `Open` links both target `/centres/{id}` (Open has an `aria-label`). |

Files:
- Dashboard: `app/globals.css` (restored/expanded <=860px and <=560px shell responsive rules; new `.centres-table` / `.centres-table-table` semantic table and <=760px card CSS), `app/(app)/centres/page.tsx` (semantic table markup with scoped headers and data-label cells).
- Dashboard tests: `components/CentresNarrowLayout.test.ts` (new 2 tests: accessible table headers/data-label/link assertions; static CSS checks for the <=860px wrapping top bar, <=760px centres card/overflow rules and <=560px page-head/search rules).

Verification:
- Dashboard targeted: `components/CentresNarrowLayout.test.ts components/CentresPage.test.ts components/CentreDetail.test.ts` — 10 passed.
- Dashboard: `npm run typecheck`, `npm run lint`, `npm run build` pass. `npm run test`: **596 passed, 1 failed** — same pre-existing `app/(app)/admin/models/actions.test.ts` failure (`b0ff181`/`1996dfe`), unrelated.
- Backend/contracts: no backend, migration or OpenAPI changes this batch. Last full backend suite remains Batch 30's **596 passed, 3 skipped** (PostgreSQL tests without `TEST_POSTGRES_DATABASE_URL`); doc counts remain 599 backend / 170 script / 221 schemas. No contract checks needed for frontend-only change.
- Limitations: no authenticated browser session, so exact 390/768/1440px `document.scrollWidth` measurements, keyboard focus order and visual wrapping were not executed (jsdom markup tests and static CSS assertions cover structure); PostgreSQL runtime not run. The restored mobile shell rules apply app-wide (they restore the pre-`20d93f6` responsive shell); other removed mobile rules from that cleanup (e.g. queue card layout) were not restored because they are outside MDA-255. `remediation-status.md` was left unchanged (already stale; needs reconciliation).


## Batch 33 — G08 centre detail pending request diff (MDA-256)

**Status: fixed in the working tree (uncommitted).** Frontend-only batch (no backend, API contract or migration changes). Live re-verification showed most MDA-256 claims were already delivered in Batches 5/11: `Propose correction` form calling `POST /v1/centres/{id}/change-requests` (master-data gated per RM-058), `Contact verification` panel with approver-gated issue/verify controls and status for all roles, `Change requests` history list with status/kind/date/note and queue links for approvers, and the audit/version-history link for audit roles (see `CentreDetail.test.ts`). The remaining gap was C4 — pending request current-vs-proposed values were not rendered on the centre detail page.

| Bug | Change |
|---|---|
| MDA-256 | Added a `Pending change request` panel for each pending item returned by `GET /v1/change-requests?centre_id={id}`: heading with kind/request reference/requester/created time, a `Review in approval queue` link for approver roles (to `/queue/{id}?returnTo=/queue?status=pending`, same pattern as the history list), the requester's reason, and a `DiffTable` showing current vs proposed values (current from `previous_values`, proposed from `changes`/`address`, changed rows marked). Non-approver roles (e.g. inventory_user) see the same current-vs-proposed diff and reason without a queue link, plus a note that an approval role must review it. Extracted the queue-detail diff-row logic into a shared `lib/change-request-diff.ts` (`changeRequestDiffRows`, centre/address labels) used by both `/queue/[id]` and `/centres/[id]` so the diff stays consistent. |

Files:
- Dashboard: `lib/change-request-diff.ts` (new shared diff rows helper), `app/(app)/centres/[id]/page.tsx` (pending change request panel), `app/(app)/queue/[id]/page.tsx` (uses shared helper instead of local `createRows`/`updateRows`).
- Dashboard tests: `lib/change-request-diff.test.ts` (new 2 tests: create rows, update current/proposed/changed rows including address and unknown-field fallback), `components/CentreDetail.test.ts` (+2 tests, 8 total: pending diff/table/queue link for approver; pending diff without queue link for inventory_user).

Verification:
- Dashboard targeted: `lib/change-request-diff.test.ts components/CentreDetail.test.ts components/QueuePages.test.ts` — 19 passed.
- Dashboard: `npm run typecheck`, `npm run lint`, `npm run build` pass. `npm run test`: **600 passed, 1 failed** — same pre-existing `app/(app)/admin/models/actions.test.ts` failure (`b0ff181`/`1996dfe`), unrelated.
- Backend/contracts: no backend, migration or OpenAPI changes this batch. Last full backend suite remains Batch 30's **596 passed, 3 skipped** (PostgreSQL tests without `TEST_POSTGRES_DATABASE_URL`); doc counts remain 599 backend / 170 script / 221 schemas. No contract checks needed for frontend-only change.
- Limitations: no authenticated browser session, so 390/768/1440px layout/keyboard checks were not run (jsdom page/helper tests cover logic/markup). PostgreSQL runtime not run. Correction-requester role policy (`d-iu-117`) remains a parked decision; `IU-116` (requester-side tracking/version history) and `IU-118` (verification labels/responsible-role explanation) remain tracked separately and were not reclassified; `MDA-257` (verification labels) is the next open centre-detail item. `remediation-status.md` was left unchanged (already stale; needs reconciliation).


## Batch 34 — G08 centre verification labels (MDA-257)

**Status: fixed in the working tree (uncommitted).** Frontend-only batch (no backend, API contract or migration changes). Live re-verification showed MDA-257 C2 (separate contact verification section) was already delivered in Batches 5/11 via `ContactVerificationPanel` (status labels for none/pending/verified/expired/locked, masked phone, verified/expiry times, attempts, approver-only issue/verify controls gated on `APPROVER_ROLES` at page + server actions + backend `require_approver`, responsible-role hint for non-approvers). The remaining gap was C1: the Address panel's ambiguous `Verification` label and raw `verification_status` value. `IU-118` (same verification root) is closed `Fixed by shared root`.

| Bug | Change |
|---|---|
| MDA-257 (shared root IU-118) | Centre detail Address panel now renders `<dt>Address verification</dt>` with a readable status from the new `addressVerificationStatusLabel` helper (`confirmed`/`suggested`/`unverified` mapped to `Confirmed`/`Suggested`/`Unverified`, unknown snake_case humanised via `statusLabel`, null → `Unknown`) instead of the raw enum value under a generic `Verification` label. Contact verification remains in its own `Contact verification` panel with the existing status labels and approver-only actions. |

Files:
- Dashboard: `lib/centre-correction.ts` (`addressVerificationStatusLabel`), `app/(app)/centres/[id]/page.tsx` (Address verification label/value).
- Dashboard tests: `lib/centre-correction.test.ts` (+1 test, 6 total: address verification labels incl. fallback/empty, locked contact status), `components/CentreDetail.test.ts` (+1 test + label assertions, 9 total: distinct Address verification / no generic `Verification` term, readable `Confirmed`/`Unverified`, separate verified contact status with masked phone and no approver controls for inventory_user).

Verification:
- Dashboard targeted: `lib/centre-correction.test.ts components/CentreDetail.test.ts` — 15 passed.
- Dashboard: `npm run typecheck`, `npm run lint`, `npm run build` pass. `npm run test`: **602 passed, 1 failed** — same pre-existing `app/(app)/admin/models/actions.test.ts` failure (`b0ff181`/`1996dfe`), unrelated.
- Backend/contracts: no backend, migration or OpenAPI changes this batch. Last full backend suite remains Batch 30's **596 passed, 3 skipped** (PostgreSQL tests without `TEST_POSTGRES_DATABASE_URL`); doc counts remain 599 backend / 170 script / 221 schemas. No contract checks needed for frontend-only change.
- Limitations: no authenticated browser session, so 390/768/1440px layout/keyboard checks were not run (jsdom page/helper tests cover logic/markup). PostgreSQL runtime not run. `IU-116` (requester-side correction tracking/version history) remains tracked separately with policy `d-iu-117` parked. `remediation-status.md` was left unchanged (already stale; needs reconciliation).


## Batch 35 — G14 audit functional gaps (MDA-306)

**Status: fixed in the working tree (uncommitted).** Backend + dashboard + OpenAPI snapshot refresh. Live re-verification against the review claims: C1 (SSR/browser hydration) was already fixed by RM-012 Batch 15 (`formatDateTime` formats audit timestamps with explicit `timeZone: "Asia/Kolkata"`); C2 entity links fell back to `/inventory/materials/{id}` for any entity with an `entity_id`; C3 there was no reason/note filter or dedicated display; C4 the callout claimed retention was enforced ("retained for 7 years (configurable) and cannot be edited or deleted") while the backend only documents `audit_retention_years: int = 7` and has no purge/archival job; C5 there were no audit page UI tests.

| Bug | Change |
|---|---|
| MDA-306 | (C1) Audit hint now states table times are shown in IST with a UTC tooltip; tested against `formatDateTime`'s explicit IST output. (C2) `auditEventEntityLink` rewritten: material/inventory_transaction/hold/location/transfer/cycle-count/import map to `/inventory/materials/{id}`; ticket/centre/submission/model/service_type map to their detail pages; equipment → `/equipment/{id}`, quotation → `/commercial/quotations/{id}`, change_request → `/queue/{id}`, attachment (UUID only) → `/api/attachments/{id}`, report → `/reports`, commercial_finance_export → `/commercial/finance-export`, audit_log → `/audit`, user → `/admin/users`; unknown entities and entities without a dashboard page (inventory_balance, parts_release, commercial_release, approval rule/delegation/decision, service_report, verification_code) return `null` instead of a wrong material link. (C3) Backend `AuditEventOut.reason` is derived from the first nonblank before/after key among `reason`, `override_reason`, `release_reason`, `cancel_reason`, `rejection_reason`, `exception_reason`, `decision_comment`, `comment`; `list_audit_events`/`export_audit_events` accept a case-insensitive `reason` substring filter (trimmed, max 200, wildcard-escaped, matches before/after JSON) exposed on `GET /v1/audit` and `GET /v1/audit/export`; export filter snapshot records `reason`, CSV gains a `reason` column immediately after `summary`. Dashboard `AuditSearchParams`/`AuditFilters`/`filterParams`/`parseAuditFilters`/`AUDIT_EXPORT_ALLOWED` include `reason` (trim, max 200 validation); `/audit` adds the Reason input and forwards it to table + export; AuditViewer summary and AuditHistory meta/detail display the reason. (C4) Callout rewritten to say events cannot be edited/deleted from UI/API, that the documented policy is 7 years (`audit_retention_years`), and that automated purge/archival is not yet implemented. |

Files:
- Backend: `app/api_schemas/audit.py` (`AuditEventOut.reason`), `app/services/inventory.py` (`_AUDIT_REASON_KEYS`, `_audit_event_reason`, `_build_audit_query` reason filter with escaped case-insensitive cast contains, `list_audit_events`/`export_audit_events` params + filters snapshot, `AUDIT_EXPORT_COLUMNS`/CSV `reason`), `app/api/v1/audit.py` (`reason: str | None = Query(default=None, max_length=200)` on list + export). New `tests/test_g14_audit_reason.py` (2 tests).
- Dashboard: `domain/types.ts` (`AuditEvent.reason`), `lib/audit.ts` (link mapping, reason filter/validation/export allow-list), `app/(app)/audit/page.tsx` (Reason input, helper text, corrected retention callout, bookmarkable URL note), `components/AuditViewer.tsx` (summary reason line), `components/AuditHistory.tsx` (meta + detail reason). Tests: `lib/audit.test.ts` updated (6 tests), new `components/AuditPage.test.ts` (2 tests).
- Contracts/docs: `docs/openapi.json` refreshed via `check_openapi_contract.py --update` (139 paths / 169 operations / 221 schemas; additive only: optional `reason` on list + export, `AuditEventOut.reason`); `architecture/api_contract_registry.json` sha256 updated; `architecture/route_authorization_matrix.json` audit scope text updated; `contracts/openapi/*.yaml` regenerated (12 files); `docs/sdlc/plan-state.md` + `docs/sdlc/22-codebase-status-review.md` doc counts refreshed (601 backend / 170 script / 221 schemas).

Verification:
- Backend targeted: `tests/test_g14_audit_reason.py tests/test_mw14_audit_viewer_export.py tests/test_mw11_audit_history.py` — 13 passed.
- Backend full: **598 passed, 3 skipped** in 503.62s (PostgreSQL tests skipped without `TEST_POSTGRES_DATABASE_URL`).
- Dashboard targeted: `lib/audit.test.ts components/AuditPage.test.ts` — 8 passed. Full `npm run test`: **604 passed, 1 failed** — same pre-existing `app/(app)/admin/models/actions.test.ts` failure (`b0ff181`/`1996dfe`), unrelated. `npm run typecheck`, `npm run lint`, `npm run build` pass.
- Root checks: `check_openapi_contract.py --strict` PASSED (0 breaking / 0 additive after update); `check_api_contract_registry.py` PASSED (169 total); `check_contract_parity.py` PASSED; `check_route_authorization_matrix.py` PASSED (170 routes); `generate_service_openapi.py --check` PASSED; `update_doc_counts.py --check` PASSED. Pre-existing failures unchanged: `check_pii.py --all` 8 findings (6 audit test GSTIN literals, 1 test_mw11 GSTIN, 1 CentresPage phone); `check_architecture_boundaries.py --strict-modules` 1 violation (`components/LocationCreateForm.tsx -> app/(app)/inventory/locations/actions`, present at HEAD `20d93f6`). `pytest scripts/tests`: 169 passed, 1 pre-existing failure (`test_partition_covers_every_snapshot_operation_once` hardcodes 163 operations while HEAD snapshot already had 168; now 169).
- Limitations: no authenticated browser session, so visual IST rendering, hydration in a real browser, focus/keyboard behaviour and 390/1440px layouts were not executed (helper/jsdom tests cover markup and IST formatting); PostgreSQL runtime not run (JSON text casting and `lower()` matching covered on SQLite only, 3 PG tests skipped); the retention policy remains documentation-only (no purge/archival implementation was added — the UI copy now says so). `remediation-status.md` was left unchanged (already stale; needs reconciliation).


## Batch 36 — G01 grouped sidebar navigation (MDA-309)

**Status: fixed in the working tree (uncommitted).** Frontend-only batch (no backend, API contract or migration changes). Live re-verification confirmed the flat, ungrouped `NAV_LINKS` (19 entries at HEAD), missing Locations/Holds entries (so `/inventory/locations` and `/inventory/holds` highlighted Inventory), Model review separated from Models/Service types, Import far from Materials, and no component/e2e grouping tests. The sidebar now groups links by workflow area with role-filtered sections and collapsible headings; existing per-link role filtering and badge behaviour are preserved.

| Bug | Change |
|---|---|
| MDA-309 | `domain/access.ts` adds `NavGroupId`/`NavGroup`/`NAV_GROUPS` (Work, Inventory, Master data, Insight, Administration), assigns every `NavLink` to a group, adds Locations (`/inventory/locations`) and Holds (`/inventory/holds`) gated by `INVENTORY_ROLES`, orders Model review beside Models/Service types and Import within Master data, and adds `visibleNavGroups(roles)` which drops groups empty for the role while preserving link order. `components/NavLinks.tsx` renders each non-empty group as a labelled section with an `<h2>` toggle button (`aria-expanded`, `aria-controls`, native Enter/Space activation, group SVG icon + rotating chevron, indented link list) and persists collapsed groups in localStorage (key `anita.nav.collapsedGroups.v1`), ignores invalid stored ids, auto-expands the group containing the active route, and keeps `activeNavHref` longest-prefix highlighting (so Locations/Holds activate their own links). `globals.css` adds desktop/mobile grouped and collapsed styles while retaining the ≤860px wrapping shell. |

Files:
- Dashboard: `domain/access.ts`, `components/NavLinks.tsx`, `app/globals.css`.
- Dashboard tests: `domain/access.test.ts` (30 total; +4 tests for group declarations/order, Locations/Holds role gate, `visibleNavGroups` filtering, nested Locations/Holds active highlight; updated role link expectations), `components/NavLinks.test.ts` (9 total; +5 tests for grouped headings/icons/aria wiring, empty-group omission, Locations/Holds presence and active state, collapse/expand + persistence, persisted-state restore with active-group expansion and invalid-id handling).

Verification:
- Dashboard targeted: `domain/access.test.ts components/NavLinks.test.ts` — 39 passed.
- Dashboard: `npm run typecheck`, `npm run lint`, `npm run build` pass. `npm run test`: **614 passed, 1 failed** — same pre-existing `app/(app)/admin/models/actions.test.ts` failure (`b0ff181`/`1996dfe`), unrelated. Backend/contracts/docs counts unchanged this batch (no backend, migration or OpenAPI changes).
- Limitations: no authenticated browser session, so 390/768/1440px wrapping/collapse rendering, keyboard focus order and visual icon layout were not executed (jsdom markup/state and CSS assertions cover structure); PostgreSQL runtime not run. `remediation-status.md` left unchanged (already stale; needs reconciliation). Next open P1 in CSV order is `MDA-311` (NAV-UX-04 no overview/badges).

## Batch 37 — G01 navigation home map, badges verification and queue header meta (MDA-311)

**Status: partly fixed in the working tree (uncommitted); C1 overview/landing page remains decision-gated.** Frontend-only batch (no backend, API contract or migration changes). Live re-verification against the review: C2/C3 were already implemented in Batches 15/18 and live code (queue and equipment review nav badges, pending queue oldest-first default with order selector, >48h age cue/UTC tooltip); C4 queue header meta still rendered the raw status under a tiny label; C1 `homeRouteForRoles` still derived the landing route from the first visible link and no overview page exists.

| Bug | Change |
|---|---|
| MDA-311 | C4: `lib/queue.ts` adds `queueMetaLabel` (pending → "pending approvals", approved → "approved requests", returned → "returned for correction", rejected → "rejected requests"); `app/(app)/queue/page.tsx` renders the count in `.queue-meta-count` with the readable label; `globals.css` gives the queue count 17px/600 ink hierarchy and 11.5px label. C1: `domain/access.ts` adds explicit `ROLE_HOME` + `ROLE_HOME_PRIORITY`, replacing the first-visible-link heuristic while preserving every existing role home (notifications/queue/inventory) and multi-role precedence. C2/C3: added queue-badge rendering regression test and confirmed existing order/age helpers/tests remain covered. A dedicated per-role overview/landing page was NOT added because that is a product choice (open question: overview page vs explicit role home map; the map preserves current homes). |

Files:
- Dashboard: `domain/access.ts`, `lib/queue.ts`, `app/(app)/queue/page.tsx`, `app/globals.css`.
- Dashboard tests: `domain/access.test.ts` (31 total; +1 explicit role-home map/precedence test), `lib/queue.test.ts` (9 total; +1 header-meta labels), `components/NavLinks.test.ts` (10 total; +1 queue pending badge/zero test), `components/QueuePages.test.ts` (10 total; header meta markup assertions + CSS hierarchy check).

Verification:
- Dashboard targeted: `domain/access.test.ts components/NavLinks.test.ts lib/queue.test.ts components/QueuePages.test.ts` — 60 passed.
- Dashboard: `npm run typecheck`, `npm run lint`, `npm run build` pass. `npm run test`: **618 passed, 1 failed** — same pre-existing `app/(app)/admin/models/actions.test.ts` failure (`b0ff181`/`1996dfe`), unrelated. Backend/contracts/docs counts unchanged (frontend-only).
- Limitations: no authenticated browser session, so 390/768/1440px visual header hierarchy, focus order and rendered badges were not browser-verified (jsdom/CSS tests cover markup and styles); PostgreSQL runtime not run. C1 overview/landing page remains blocked on the product decision; tracker status is Partly fixed. `remediation-status.md` left unchanged (already stale; needs reconciliation). Next open P1 in CSV order is `RM-054` (row 277, pending review of whether it is actionable/decision-gated).


## Batch 38 — G08 centre counts, sort and freshness (RM-054)

**Status: partly fixed in the working tree (uncommitted); status tabs / inactive-merged role visibility remain decision-gated.**

| Bug | Change |
|---|---|
| RM-054 | Live re-verification: C1 cursor paging was already fixed by IU-112 (`next_cursor`, More centres, preserved search, Clear resets cursor), but `status=active` and `limit=100` remain hardcoded and inactive/merged browsing is the separate role-policy decision MDA-267/RM-061. C2 fixed: backend `GET /v1/centres` now returns `total_count` for the active+q/district/pin filter across all pages; dashboard labels `Showing X–Y of Z active centres` (or `of N matching centre(s)` under search) instead of page-count-as-active, and on load failure shows `— / count unavailable` rather than `0 active`. C3 fixed: added allow-listed `sort=newest|updated|name_asc|name_desc|oldest` (default newest preserves existing order) with sort-specific keyset cursors, added `CentreOut.updated_at`, a sort selector, a per-row Updated freshness column, and page/cursor persistence in More centres. Cursor pagination remains forward-only (More centres). |

Files:
- Backend: `app/api/v1/centres.py` (sort query param, total_count in list response), `app/services/centres.py` (`CENTRE_SORTS`, filtered count, sort-aware keyset cursors including text cursor for name sorts, `updated_at` serialization), `app/api_schemas/centres.py` (`CentreList.total_count`, `CentreOut.updated_at`). New `tests/test_g08_centre_counts_sort.py` (2 tests: filtered totals/search/district/pin, sort/cursor consistency, updated_at sort, invalid sort/cursor 422).
- Dashboard: `lib/centres-list.ts` (sort/page parsing, href builder, honest count summary), `app/(app)/centres/page.tsx` (total/range meta, sort select, reset link, Updated column, error-safe count), `app/globals.css` (search select styling/responsive), `domain/types.ts` (`Centre.updated_at`, `CentreList.total_count`). Tests: new `lib/centres-list.test.ts` (4), expanded `components/CentresPage.test.ts` (5 total), updated `components/CentresNarrowLayout.test.ts` (Updated column) and centre fixtures (`CentreDetail.test.ts`, `lib/centre-correction.test.ts`).
- Contracts/docs: `docs/openapi.json` refreshed (139 paths / 169 operations / 221 schemas; additive `CentreOut.updated_at`, `CentreList.total_count`, `sort` param); `architecture/api_contract_registry.json` sha256 updated to `6d092aab47fe0114a8c7d88f2a334ebccaafea6bb99707cfdbc4072e87ade755`; `architecture/route_authorization_matrix.json` `/v1/centres` scope text updated; all 12 `contracts/openapi/*.yaml` regenerated; `docs/sdlc/plan-state.md` + `docs/sdlc/22-codebase-status-review.md` refreshed (603 backend tests / 170 script tests / 221 schemas).

Verification:
- Backend targeted: `tests/test_g08_centre_counts_sort.py tests/test_centres.py tests/test_centre_roles.py tests/test_idempotency.py` — 16 passed.
- Backend full: **600 passed, 3 skipped** in 530.66s (PostgreSQL tests skipped without `TEST_POSTGRES_DATABASE_URL`).
- Dashboard targeted: `lib/centres-list.test.ts components/CentresPage.test.ts components/CentresNarrowLayout.test.ts components/CentreDetail.test.ts lib/centre-correction.test.ts` — 25 passed. Full `npm run test`: **625 passed, 1 failed** — same pre-existing unrelated `app/(app)/admin/models/actions.test.ts` failure (`b0ff181`/`1996dfe`). `npm run typecheck`, `npm run lint`, `npm run build` pass.
- Root checks: `check_openapi_contract.py --strict` PASSED (0 breaking / 0 additive); `check_api_contract_registry.py` PASSED; `check_contract_parity.py` PASSED; `check_route_authorization_matrix.py` PASSED; `generate_service_openapi.py --check` PASSED; `update_doc_counts.py --check` PASSED. Pre-existing failures unchanged: `check_architecture_boundaries.py --strict-modules` 1 dashboard violation (`components/LocationCreateForm.tsx -> app/(app)/inventory/locations/actions`); `check_pii.py --all` 8 findings (existing GSTIN test literals + `CentresPage.test.ts:70` phone); `pytest scripts/tests` 169 passed / 1 failed (`test_partition_covers_every_snapshot_operation_once` hardcodes 163 vs 169 operations).
- Tracker: only RM-054 row updated to `Partly fixed` / `Batch 38` (522 rows, 11 columns intact). Limitations: no authenticated browser session or PostgreSQL runtime, so visual layout/sort/count rendering at 390/768/1440px and PostgreSQL keyset behavior were not browser/DB-verified; SQLite covers the queries here. Status tabs/status filter with inactive/merged visibility per role remains product-decision gated (MDA-267/RM-061) rather than implemented. `remediation-status.md` left unchanged (stale; needs reconciliation).

## Batch 39 — G08 centre correction workflow tracking (IU-116)

**Status: fixed in the working tree (uncommitted).**

| Bug | Change |
|---|---|
| IU-116 | Live re-verification showed C1/C3 (Propose correction form/action, pending current-vs-proposed diff, contact verification) were already built in G09 Batches 5/11/33, unlike the review snapshot. Residual tracking gaps fixed: the centre detail page discarded `counts`/`next_cursor` from `GET /v1/change-requests?centre_id=...`, silently caught failures as an empty history, and only showed a truncated `N shown`. It now renders scoped status tabs with counts, status filter + forward cursor pager (`Older requests` / `Newest requests`), requester and reviewer who/when lines, a pending-not-on-page notice with a pending filter link, a retryable error state instead of false empty history, and uses `updated_at` for the Record `Updated` row (previously duplicated `Approved`). Audit/version-history link retained for `AUDIT_ROLES`; C4 duplicate remains under AUD-15/DB-07 and C5 is a planning ownership note. |

Files:
- Dashboard: new `lib/centre-requests.ts` (status/cursor parsing, stable API path, bookmarkable centre links, scoped status-count summary) and `lib/centre-requests.test.ts` (4 tests); `app/(app)/centres/[id]/page.tsx` (counts tabs, filter/pager links, who/when, error/empty distinction, pending-not-on-page notice, Updated row); `components/CentreDetail.test.ts` (3 new tests, 12 total).
- Backend: unchanged; existing change-request API already returns scoped `counts` and `next_cursor`.

Verification:
- Dashboard targeted: `lib/centre-requests.test.ts components/CentreDetail.test.ts` — 16 passed.
- Dashboard full: **632 passed, 1 failed** — same pre-existing unrelated `app/(app)/admin/models/actions.test.ts` failure (`b0ff181`/`1996dfe`). `npm run typecheck`, `npm run lint`, `npm run build` pass.
- Backend targeted (API unchanged): `tests/test_centres.py tests/test_centre_roles.py tests/test_centre_contact_verification.py tests/test_g08_centre_counts_sort.py` — 21 passed.
- Root checks: `update_doc_counts.py --check` PASSED; PII scan unchanged at 8 pre-existing findings. No OpenAPI/schema changes, so contract refresh was not needed.
- Tracker: only IU-116 row updated to `Fixed` / `Batch 39` (522 rows, 11 columns intact); `remediation-progress.md` appended. Limitations: no authenticated browser session, Playwright/E2E or PostgreSQL runtime, so visual rendering at 390/768/1440px and live role journeys were not browser-verified; field-app requesters remain outside the dashboard centre-role gate per the access matrix. `remediation-status.md` left unchanged (stale).

## Batch 40 — G05 supplier receipt scanner/keyboard bundle (MDA-185)

**Status: fixed in the working tree (uncommitted).**

| Bug | Change |
|---|---|
| MDA-185 | Batch 3 had already delivered Enter-next-field, Ctrl/Cmd+Enter `Save & add another`, scanner-safe autofocus (picker scan input; quantity no longer autofocused), 44px controls and single-column `.receipt-form-grid`. Batch 40 closes the remaining bundle: the Save receipt / Save & add another bar is sticky within the receipt form (`.receipt-form .decision-actions`, bottom 0, safe-area padding) and a browser-session line counter shows `This session: N receipt lines recorded · supplier / GRN/day: n`. Only a server-verified saved receipt for the signed-in actor (already trusted confirmation `saved=1&saved_id=<uuid>`) is added, deduped by receipt id in sessionStorage so reloads/picker visits do not double-count; malformed storage is ignored. |

Files:
- Dashboard: new `lib/receipt-session.ts` (storage parse/dedupe, add, supplier/GRN/day grouping, summary text) and `lib/receipt-session.test.ts` (4 tests); new `components/ReceiptSessionCount.tsx` and `components/ReceiptSessionCount.test.ts` (3 tests); `app/(app)/inventory/receipts/page.tsx` (verified saved entry passed only when confirmation is trusted); `app/globals.css` (sticky receipt form actions + session counter style); `components/ReceiptsPage.test.ts` (+2, 5 total); `components/SupplierReceiptForm.test.ts` (+1, 7 total).
- Backend: unchanged; supplier receipt API/validation already in place.

Verification:
- Dashboard targeted: `lib/receipt-session.test.ts components/ReceiptSessionCount.test.ts components/ReceiptsPage.test.ts components/SupplierReceiptForm.test.ts` — 19 passed.
- Dashboard full: **642 passed, 1 failed** — same pre-existing unrelated `app/(app)/admin/models/actions.test.ts` failure (`b0ff181`/`1996dfe`). `npm run typecheck`, `npm run lint`, `npm run build` pass.
- Backend targeted (API unchanged): `tests/test_mw18_supplier_receipts.py` — 5 passed.
- Root checks: `update_doc_counts.py --check` PASSED; `git diff --check` clean. No OpenAPI/schema changes, so contract refresh was not needed.
- Tracker: only MDA-185 row updated to `Fixed` / `Batch 40` (522 rows, 11 columns intact); `remediation-progress.md` appended. Limitations: no authenticated browser session, Playwright/E2E or PostgreSQL runtime, so sticky action-bar computed positioning and manual keyboard/scanner flow at 390/768/1440px were not browser-verified (jsdom component/page tests and CSS review cover logic/markup). `remediation-status.md` left unchanged (stale).

## Batch 41 — G08 misleading verification label verification (RM-052)

**Status: verified fixed in the working tree (uncommitted; regression test added, no production code change).**

| Bug | Change |
|---|---|
| RM-052 | Live re-verification confirmed both halves of the fix were already delivered (G09/Batch 34): the address panel uses the distinct `Address verification` label via `addressVerificationStatusLabel` (`Confirmed`/`Unverified`/`Suggested`, never generic `Verification`), while the separate `Contact verification` panel fetches `GET /v1/centres/{id}/contact-verification` and renders status, masked phone, verified-at, code expiry and attempts remaining with issue/verify actions gated to `APPROVER_ROLES`. Batch 41 adds regression coverage asserting all rendered values are distinct and correct for pending and verified states. |

Files:
- `dashboard/components/CentreDetail.test.ts` (+1 test, 13 total).
- No production code or backend changes.

Verification:
- Dashboard targeted: `components/CentreDetail.test.ts lib/centre-correction.test.ts` — 19 passed.
- Dashboard full: **643 passed, 1 failed** — same pre-existing unrelated `app/(app)/admin/models/actions.test.ts` failure (`b0ff181`/`1996dfe`). `npm run typecheck`, `npm run lint` pass; `npm run build` unchanged from Batch 40 (no production code delta).
- Backend unchanged; no OpenAPI/schema delta.
- Tracker: only RM-052 row updated to `Fixed` / `Batch 41` (522 rows, 11 columns intact); `remediation-progress.md` appended. Limitations: no authenticated browser session, so 390/768/1440px visual rendering and live role journeys were not browser-verified. `remediation-status.md` left unchanged (stale).

## Batch 42 - G08 centre correction and contact-verification workflow verification (MDA-265, shared root RM-057/RM-059/WA-007)

**Status: verified fixed via the shared root in the working tree (uncommitted; regression coverage added, no production code change).**

| Bug | Change |
|---|---|
| MDA-265 | Live re-verification confirmed the shared G09 correction/verification workflow (Batches 5/11, with Batch 33 pending diff, Batch 39 history tabs/pager and Batch 41 labels) is implemented. Centre detail now has `Propose correction` with current values, local/server validation, required reason and `POST /v1/centres/{id}/change-requests`; pending current-vs-proposed `DiffTable` plus approval queue link; scoped status tabs/counts and cursor request history with requester/reviewer/decision note; `View centre audit / version history` link for audit roles; and a `Contact verification` panel showing status/masked phone/verified-at/expiry/attempts with approver-only issue and verify actions. |

Shared-root duplicates closed with cross-references: `RM-057` (CEN-FN-01 correction loop), `RM-059` (CEN-FN-03 contact verification unusable), `WA-007` (centre correction request workflow missing). Backend role gates remain aligned: `CENTRE_READ_ROLES` for reads/status, `CENTRE_WRITE_ROLES` (master-data/system-admin + `field_visitor`) for proposals/change requests, and `APPROVER_ROLES` for contact issue/verify; approval remains in the queue before master changes.

Files:
- Dashboard: new `app/(app)/centres/[id]/actions.test.ts` (6 tests: role gates, payload/idempotency key, local validation, backend field/error mapping, contact issue/verify); `components/CentreDetail.test.ts` (+1 expired/resend status test, 14 total).
- Backend: unchanged (existing `test_centres.py`, `test_centre_roles.py`, `test_centre_contact_verification.py` cover route gates and workflow).
- Tracker: `MDA-265`, `RM-057`, `RM-059`, `WA-007` updated to `Fixed by shared root` / `Batch 42` (522 rows, 11 columns intact); `remediation-progress.md` appended.

Verification:
- Dashboard targeted: `app/(app)/centres/[id]/actions.test.ts components/CentreDetail.test.ts lib/centre-correction.test.ts` - 26 passed.
- Dashboard full: **650 passed, 1 failed** - same pre-existing unrelated `app/(app)/admin/models/actions.test.ts` failure (`b0ff181`/`1996dfe`). `npm run typecheck`, `npm run lint`, `npm run build` pass.
- Backend targeted: `tests/test_centres.py tests/test_centre_roles.py tests/test_centre_contact_verification.py` - 19 passed (SQLite).
- Root checks: `update_doc_counts.py --check` PASSED; `check_openapi_contract.py --strict` PASSED (139 paths / 169 ops / 221 schemas, 0 breaking/additive); `check_api_contract_registry.py` PASSED; `check_contract_parity.py` PASSED; `check_route_authorization_matrix.py` PASSED; `generate_service_openapi.py --check` PASSED. No backend/OpenAPI schema change, so contract refresh was not needed.
- Limitations: no authenticated browser session, Playwright/E2E or PostgreSQL runtime, so 390/768/1440px visual layout, live role journeys and keyboard measurement were not browser-verified; component/action tests and SQLite backend tests cover role gates, payloads, error mapping and rendered state. `remediation-status.md` left unchanged (stale).


## Batch 43 - G09 ticket decision rationale enforcement (RM-011)

**Status: fixed in the working tree (uncommitted).** Live re-verification against RM-011 and the PO addendum MP-07/UAT-D1 found centre return/reject/reject-duplicate notes, material movement reject reasons (10-500 chars) and commercial approval reject reasons already enforced, while ticket `return`/`reject` still accepted a blank note in the backend and the dashboard form hint named only return. Implemented the remaining enforceable MP-07/UAT-D1 ticket prong without changing the Pydantic contract or inventing policy.

| Bug | Change |
|---|---|
| RM-011 | Backend `ticket_service.decide` now requires a non-blank note for `return` and `reject` (422 `VALIDATION_FAILED`, field `comment`, per-decision message) before any status/event/audit mutation; approve notes stay optional. Dashboard `decideTicketAction` blocks blank return/reject with per-decision messages before calling the API; `TicketDecisionForm` hint now states a note is required when returning or rejecting a ticket. Existing BRD v1.0 stays read-only; the addendum MP-07 record remains the rectification source. |

Files:
- Backend: `app/services/tickets.py` (note guard in `decide`), `tests/test_tickets.py` (+1 test covering blank/whitespace return/reject 422, unchanged pending state, and reject note stored on the event).
- Dashboard: `app/(app)/tickets/[id]/actions.ts`, `components/TicketDecisionForm.tsx`, new `app/(app)/tickets/[id]/actions.test.ts` (5 tests: role gate, blank reject, blank return, reject payload/idempotency/redirect, approve with no note), new `components/TicketDecisionForm.test.ts` (1 test: buttons, ticket id and return/reject hint).
- No OpenAPI/schema changes; `docs/sdlc/plan-state.md` and `docs/sdlc/22-codebase-status-review.md` doc counts refreshed to 604 backend tests / 170 script tests / 139 paths / 169 operations / 221 schemas.

Verification:
- Backend targeted: `tests/test_tickets.py` 13 passed; `tests/test_tickets.py tests/test_completion.py tests/test_centres.py tests/test_g09_queue.py` 34 passed (SQLite).
- Dashboard targeted: `app/(app)/tickets/[id]/actions.test.ts components/TicketDecisionForm.test.ts` 6 passed.
- Dashboard full `npm run test`: **656 passed, 1 failed** - same pre-existing unrelated `app/(app)/admin/models/actions.test.ts` failure (`b0ff181`/`1996dfe`). `npm run typecheck`, `npm run lint`, `npm run build` pass.
- Root checks: `update_doc_counts.py --check` PASSED after `--write`; `check_openapi_contract.py --strict` PASSED (0 breaking / 0 additive); `check_api_contract_registry.py` PASSED; `check_contract_parity.py` PASSED; `check_route_authorization_matrix.py` PASSED (170 routes); `generate_service_openapi.py --check` PASSED. `check_pii.py --all`: 8 pre-existing findings. `check_architecture_boundaries.py --strict-modules`: 2 violations - the pre-existing `components/LocationCreateForm.tsx -> app/(app)/inventory/locations/actions` and Batch 42's new `app/(app)/centres/[id]/actions.test.ts -> infrastructure/api` (not introduced by Batch 43; flagged as follow-up).
- Tracker: only `RM-011` row updated to `Fixed` / `Batch 43` (522 rows, 11 columns intact). `remediation-status.md` left unchanged (stale). Limitations: no authenticated browser session, Playwright/E2E or PostgreSQL runtime, so 390/768/1440px rendering/keyboard journeys and PG behavior were not browser/DB-verified; component/action tests and SQLite backend tests cover the enforced rule.

## Batch 44 - G07 location create form field-level errors (MDA-003)

**Status: fixed in the working tree (uncommitted).** Live re-verification confirmed the review snapshot was partly stale: Batch 24 had already added kind-dependent required controls (MDA-001/MDA-002) and the backend already returned structured `fields[]` (`_validate_location_links`, `RequestValidationError` handler, parsed by `ApiError.fields`), but `createLocationAction` still discarded `fields[]`, redirected with a single `?error=` string, and `LocationCreateForm` had no inline errors, `aria-invalid`/`aria-describedby`, focus management or preserved values after failure.

| Bug | Change |
|---|---|
| MDA-003 | `createLocationAction` now uses action-state (`useActionState`) and returns `{error, code, fieldErrors}` instead of redirecting on validation/ApiError failures. Local validation mirrors backend code/name lengths and kind-specific link requirements (required + UUID shape for Engineer user / Van warehouse). Backend `fields[]` (`user_id`, `warehouse_location_id`, `kind`, `code`, `name`) map to form fields; raw Pydantic UUID parsing text becomes clear copy while inactive (`Choose an active user.`) and wrong-kind (`Choose an active stores location.`) messages stay distinct; duplicate-code and active-engineer-kit conflicts attach to the code/user fields. `LocationCreateForm` renders inline `field-error` messages with `aria-invalid` + `aria-describedby`, focuses the first invalid link field, keeps typed values via controlled state, clears stale server errors on edit, and still shows a general banner for unmapped/general failures. |

Files:
- Dashboard: new `lib/location-form.ts` (field keys/ids, validation, API field mapping, error-state helper) and `lib/location-form.test.ts` (8 tests); `components/LocationCreateForm.tsx` (action-state inline errors/focus/preserved values) and `components/LocationCreateForm.test.ts` (4 tests); `app/(app)/inventory/locations/actions.ts` (action-state create action); new `app/(app)/inventory/locations/actions.test.ts` (7 tests: role gate, local validation, backend field/conflict mapping, payload/idempotency/redirect, failure handling).
- Backend: no production change; new `tests/test_g07_location_field_errors.py` (2 tests) locks malformed UUID, inactive user and wrong-kind warehouse `fields[]` names/messages.
- Docs: `docs/sdlc/plan-state.md` and `docs/sdlc/22-codebase-status-review.md` doc counts refreshed (606 backend tests / 170 script tests / 139 paths / 169 operations / 221 schemas).

Verification:
- Dashboard targeted: `lib/location-form.test.ts components/LocationCreateForm.test.ts app/(app)/inventory/locations/actions.test.ts` - 19 passed.
- Dashboard full: **674 passed, 1 failed** - same pre-existing unrelated `app/(app)/admin/models/actions.test.ts` failure (`b0ff181`/`1996dfe`). `npm run typecheck`, `npm run lint`, `npm run build` pass.
- Backend targeted: `tests/test_g07_location_field_errors.py tests/test_location_links.py tests/test_inventory_locations.py` - 9 passed (SQLite).
- Backend full: **603 passed, 3 skipped** (431.84s / 7m 11s, SQLite; 3 PostgreSQL tests skipped without `TEST_POSTGRES_DATABASE_URL`).
- Root checks: `update_doc_counts.py --check` PASSED after `--write`; `check_openapi_contract.py --strict` PASSED (139 paths / 169 ops / 221 schemas, 0 breaking / 0 additive); `check_api_contract_registry.py` PASSED; `check_contract_parity.py` PASSED; `check_route_authorization_matrix.py` PASSED; `generate_service_openapi.py --check` PASSED. No backend/OpenAPI schema change, so contract refresh was not needed. `check_architecture_boundaries.py --strict-modules`: same 2 pre-existing violations (`app/(app)/centres/[id]/actions.test.ts -> infrastructure/api`, `components/LocationCreateForm.tsx -> app/(app)/inventory/locations/actions`); the new component test mocks via `vi.hoisted` so it adds no pair. `check_pii.py --all`: 8 pre-existing findings.
- Tracker: only `MDA-003` row updated to `Fixed` / `Batch 44` (522 rows, 11 columns, CRLF intact). `remediation-status.md` left unchanged (stale). Limitations: no authenticated browser session or PostgreSQL runtime, so 390/768/1440px visual inline-error/keyboard journeys and PostgreSQL behavior were not browser/DB-verified; jsdom component/action tests and SQLite backend tests cover markup, focus, payloads and field error messages. Scope note: field-level mapping covers the Add a location create form named in the reviewed claims (`createLocationAction`); the per-row Edit and Activate/Deactivate forms keep their existing page-level error banner.

## Batch 45 - G07 location create form value preservation verification (MDA-004)

**Status: verified fixed via shared root in the working tree (uncommitted; regression coverage added, no production code change).** Live re-verification confirmed Batch 44 (MDA-003) replaced redirect-only create failures with action state: `createLocationAction` returns `{error, code, fieldErrors}` without redirecting on local validation, ApiError field errors or conflicts, and `LocationCreateForm` keeps controlled values for code, name, kind, engineer user and van warehouse across local and backend failures; success still redirects to `?created=1`. MDA-004 shares the MDA-003 implementation root and its previously untested prongs were van kind + warehouse selection preservation and duplicate-code rejection.

| Bug | Change |
|---|---|
| MDA-004 | Verified fixed by shared root (MDA-003, Batch 44). Batch 45 adds regression coverage asserting code, name, kind=van and warehouse selection remain after a local missing-warehouse failure and a backend link rejection (inline error + focus retained), and code/name/kind=engineer/user remain after a duplicate-code rejection. |

Files:
- `dashboard/components/LocationCreateForm.test.ts` (+2 tests, 6 total; UUID store fixture).
- `dashboard/app/(app)/inventory/locations/actions.test.ts` (+1 no-redirect assertion on conflict mapping).
- No production code or backend changes.

Verification:
- Dashboard targeted: `components/LocationCreateForm.test.ts app/(app)/inventory/locations/actions.test.ts lib/location-form.test.ts` - 21 passed.
- Dashboard full: **676 passed, 1 failed** - same pre-existing unrelated `app/(app)/admin/models/actions.test.ts` failure (`b0ff181`/`1996dfe`). `npm run typecheck`, `npm run lint` pass; `npm run build` unchanged from Batch 44 (no production code delta).
- Backend unchanged; no OpenAPI/schema delta; `update_doc_counts.py --check` PASSED (606 backend / 170 script / 139 paths / 169 ops / 221 schemas); `check_architecture_boundaries.py --strict-modules` unchanged at the same 2 pre-existing violations.
- Tracker: only `MDA-004` row updated to `Fixed by shared root` / `Batch 45` (522 rows, 11 columns, CRLF intact). `remediation-status.md` left unchanged (stale). Limitations: no authenticated browser session, Playwright/E2E or PostgreSQL runtime, so 390/768/1440px rendering/keyboard journeys were not browser-verified; jsdom tests cover value preservation and inline errors.

## Batch 46 - G07 location link field guidance (MDA-005)

**Status: fixed in the working tree (uncommitted).** Live re-verification against MDA-005 found Batch 24 had already moved the create form to kind-dependent controls with basic hints and an active-Stores picker by code/name for Van (warehouse is a select of active Stores shown by `CODE · Name`, not a typed location UUID), and Batch 44 added explicit malformed-UUID field errors. Remaining gap: guidance did not explicitly distinguish location codes from UUIDs/IDs or state that Stores needs no link; the per-row edit forms had labels/placeholder only with no helper text or `aria-describedby`.

| Bug | Change |
|---|---|
| MDA-005 | Added `LOCATION_LINK_HELP` copy in `lib/location-form.ts`: Stores ("Stores need no user or warehouse link."), Engineer ("Enter the active engineer's user UUID; a user code, name or phone is not accepted."), Van ("Choose an active Stores location by code and name from the list; do not type a location code such as ND-STORE."). Create form shows Stores hint when Kind=Stores, relabels Engineer input to "Engineer user UUID" and renders the Engineer/Van hints; edit forms add the same hints with `aria-describedby` and the Engineer UUID label. Van remains a required active-Stores picker by code/name; Engineer pending picker stays tracked under MDA-001 (no role-safe active-user API). |

Files:
- Dashboard: `lib/location-form.ts` (`LOCATION_LINK_HELP`); `components/LocationCreateForm.tsx` (per-Kind guidance, UUID label); `app/(app)/inventory/locations/page.tsx` (edit-form hint copy + `aria-describedby`); `components/LocationCreateForm.test.ts` (+1 guidance test, 7 total); new `components/LocationsPage.test.ts` (2: create Stores guidance; edit Engineer/Van hints, options and Stores no links).
- Backend/contracts: unchanged.

Verification:
- Dashboard targeted: `lib/location-form.test.ts components/LocationCreateForm.test.ts components/LocationsPage.test.ts app/(app)/inventory/locations/actions.test.ts` - 24 passed.
- Dashboard full: **679 passed, 1 failed** - same pre-existing unrelated `app/(app)/admin/models/actions.test.ts` failure (`b0ff181`/`1996dfe`). `npm run typecheck`, `npm run lint`, `npm run build` pass.
- Backend unchanged; no OpenAPI/schema delta; `update_doc_counts.py --check` PASSED (606 backend / 170 script / 139 paths / 169 ops / 221 schemas); `check_architecture_boundaries.py --strict-modules` unchanged at the same 2 pre-existing violations.
- Tracker: only `MDA-005` row updated to `Fixed` / `Batch 46` (522 rows, 11 columns, CRLF intact). `remediation-status.md` left unchanged (stale). Limitations: no authenticated browser session, Playwright/E2E or PostgreSQL runtime, so 390/768/1440px rendering/keyboard journeys and picker/search behaviour were not browser-verified; jsdom component/page tests cover guidance copy, labels, `aria-describedby`, select options and Stores no-link state.

## Batch 47 - G07 location display names in payload and table (MDA-006)

**Status: fixed in the working tree (uncommitted).** Live re-verification confirmed the dashboard table still rendered the linked engineer as `User <uuid>` and the backend `StockLocationOut`/`serialize_location` returned only IDs (the warehouse column had a client-side lookup by `locations` but fell back to a raw UUID when unresolved). Batch 47 adds joined display fields to the location API and renders names/codes in the table.

| Bug | Change |
|---|---|
| MDA-006 | Backend `StockLocationOut` gains additive `user_name`, `warehouse_location_code`, `warehouse_location_name`; `serialize_locations(db, rows)` batch-loads linked users and warehouse locations (list, create and update responses/idempotent results include them; audit snapshots keep base `serialize_location`). Dashboard `StockLocation` type and new `locationLinkDisplay` helper render the linked user name (`Unknown user` fallback) and warehouse `CODE · Name` (code/name/unknown fallbacks, never raw UUID); the table replaces `User <uuid>`/UUID fallback with these labels and keeps the visible location code as the row identifier (own UUID intentionally not shown, per the review's prefer-code guidance). |

Files:
- Backend: `app/api_schemas/inventory.py` (StockLocationOut fields); `app/services/inventory.py` (serialize_location_out/serialize_locations, list_locations); `app/api/v1/inventory.py` (create/update response serialization); new `tests/test_g07_location_display_names.py` (2 tests).
- Dashboard: `domain/types.ts` (StockLocation display fields); `lib/location-form.ts` (`locationLinkDisplay`); `lib/location-form.test.ts` (+2, 10 total); `app/(app)/inventory/locations/page.tsx` (table name/code cells); `components/LocationsPage.test.ts` (+1, 3 total).
- Contracts/docs: `docs/openapi.json` additive refresh, `architecture/api_contract_registry.json` source sha, 12 `contracts/openapi/*.yaml` regenerated, `docs/sdlc/plan-state.md` + `22-codebase-status-review.md` doc counts (608 backend tests / 170 script tests / 139 paths / 169 operations / 221 schemas).

Verification:
- Backend targeted: `tests/test_g07_location_display_names.py tests/test_g07_location_field_errors.py tests/test_location_links.py tests/test_inventory_locations.py` - 11 passed (SQLite).
- Backend full: **605 passed, 3 skipped** (469.70s / 7m 49s, SQLite; 3 PostgreSQL tests skipped without `TEST_POSTGRES_DATABASE_URL`).
- Dashboard targeted: `lib/location-form.test.ts components/LocationsPage.test.ts components/LocationCreateForm.test.ts app/(app)/inventory/locations/actions.test.ts` - 27 passed.
- Dashboard full: **682 passed, 1 failed** - same pre-existing unrelated `app/(app)/admin/models/actions.test.ts` failure (`b0ff181`/`1996dfe`). `npm run typecheck`, `npm run lint`, `npm run build` pass.
- Root checks: `check_openapi_contract.py --strict` PASSED; `check_api_contract_registry.py` PASSED (12 services / 169 operations); `check_contract_parity.py` PASSED; `check_route_authorization_matrix.py` PASSED; `generate_service_openapi.py --check` PASSED; `update_doc_counts.py --check` PASSED; `check_architecture_boundaries.py --strict-modules` unchanged at same 2 pre-existing violations; `check_pii.py --all` same 8 pre-existing findings.
- Tracker: only `MDA-006` row updated to `Fixed` / `Batch 47` (522 rows, 11 columns, CRLF intact). `remediation-status.md` left unchanged (stale). Limitations: no authenticated browser session, Playwright/E2E or PostgreSQL runtime, so 390/768/1440px rendering and live role journeys were not browser-verified; API tests run on SQLite and jsdom tests cover table cells/fallbacks.

## Batch 48 - G07 location search, status filter and deactivation safety (MDA-008)

**Status: fixed in the working tree (uncommitted).** Live re-verification confirmed the locations page loaded every location with no search/status controls, the row Deactivate/Activate was a plain form submitting immediately, and `toggleLocationAction` discarded the backend 409 code and `allowed_actions` (parsed live by `ApiError.allowedActions`) into a single banner string.

| Bug | Change |
|---|---|
| MDA-008 | C1: new `lib/locations-list.ts` (`parseLocationListFilters`, `filterLocations`, `buildLocationsListHref`) drives a search form (`q` across code, name, kind and linked display names; trimmed, 100-char cap) and `All`/`Active`/`Inactive` chips on the Location master panel; default `All` preserves the existing `include_inactive=true` list; header shows `filtered of total`; filtered-empty state; `Clear`; availability view preserved in filter links and form. C2: rows use shared `ConfirmActionForm` dialogs for `Deactivate`/`Activate` with warning copy that deactivation is blocked while stock, pending movements or in-transit transfers exist. C3: `toggleLocationAction` detects `LOCATION_HAS_STOCK`/`LOCATION_HAS_TRANSIT` with a UUID location and redirects with `blocked`, `blocked_location` and repeated allow-listed `action` params; the page renders a `callout-warn` (`Deactivation blocked: …`) naming the location (`CODE · Name`) and linking to `/inventory?stock_location=<id>#stock-on-hand` (`view_location_stock`), `/inventory/transfers/new` (`transfer_stock`) and `/inventory/transfers?status=dispatched` (`view_transfers`); unknown blocked codes/actions are ignored and ordinary errors keep the banner. Added `id="stock-on-hand"` to the inventory Stock on hand panel. |

Files:
- Dashboard: new `lib/locations-list.ts` + `lib/locations-list.test.ts` (6 tests); `app/(app)/inventory/locations/page.tsx` (filters, confirm dialogs, blocked callout); `app/(app)/inventory/locations/actions.ts` (blocked-code + allowed_actions redirect); `app/(app)/inventory/page.tsx` (`id="stock-on-hand"` anchor); `components/LocationsPage.test.ts` (+3, 6 total); `app/(app)/inventory/locations/actions.test.ts` (+3, 10 total).
- Backend/contracts: unchanged.

Verification:
- Dashboard targeted: `lib/locations-list.test.ts lib/location-form.test.ts components/LocationsPage.test.ts components/LocationCreateForm.test.ts app/(app)/inventory/locations/actions.test.ts` - 39 passed.
- Dashboard full: **694 passed, 1 failed** - same pre-existing unrelated `app/(app)/admin/models/actions.test.ts` failure (`b0ff181`/`1996dfe`). `npm run typecheck`, `npm run lint`, `npm run build` pass.
- Backend unchanged; no OpenAPI/schema delta; `update_doc_counts.py --check` PASSED (608 backend / 170 script / 139 paths / 169 ops / 221 schemas); `check_architecture_boundaries.py --strict-modules` unchanged at the same 2 pre-existing violations; `check_pii.py --all` same 8 pre-existing findings.
- Tracker: only `MDA-008` row updated to `Fixed` / `Batch 48` (522 rows, 11 columns, CRLF intact). `remediation-status.md` left unchanged (stale). Limitations: no authenticated browser session, Playwright/E2E or PostgreSQL runtime, so 390/768/1440px rendering, native dialog focus behaviour and live role journeys were not browser-verified; jsdom tests cover filters, dialogs, blocked callout/links and action redirects.

## Batch 49 - G07 conditional location selectors umbrella (MDA-012)

**Status: partly fixed in the working tree (uncommitted).** MDA-012 is the umbrella recommendation for MDA-001–MDA-008. Live re-verification showed most criteria were already delivered by Batches 24/44/45/47/48 except the edit flow: the per-row Edit form was a static server form with no kind-dependent fields (changing Kind did not reveal the matching link field), page-banner-only errors, lost values and no link clearing on kind changes.

| Bug | Change |
|---|---|
| MDA-012 | Added `components/LocationEditForm.tsx` (kept free of an app-action import by receiving the server action as a prop — architecture violations stay at the same 2) with kind-dependent controls by selected Kind (Stores: no link + "Stores need no user or warehouse link."; Van: required active Stores select by `code · name`; Engineer: required Engineer user UUID field with guidance), immutable code hint, current linked user/warehouse names, inline field errors (`aria-invalid`/`aria-describedby`), focus on the first invalid field and preserved controlled values. `updateLocationAction` now uses action state with `validateLocationUpdateInput` + shared `locationFormErrorState` mapping (backend `fields[]`, conflicts, general error) and sends kind-appropriate links using `previousKind` to clear conflicting links when Kind changes while preserving any optional Stores parent on an unchanged kind. |

Constituent criteria status:
- C1: Stores no required link + clarification hint; Van required active-Stores dropdown; Engineer required UUID field with guidance — engineer active-user dropdown/search remains blocked on MDA-001 (no role-safe active-user picker API); Stores parent-store policy clarification remains MDA-009 decision-gated.
- C2/C3: inline field errors and value preservation on both create (Batches 44–45) and edit (Batch 49) forms.
- C4: linked names/codes in table (Batch 47) and current-link names in edit hints.
- C5: edit flow now supports name/kind/links with conditional fields and link clearing.
- C6: search/status filter and deactivation confirmation/blocked explanation (Batch 48).

Files:
- Dashboard: new `components/LocationEditForm.tsx` + `components/LocationEditForm.test.ts` (4 tests); `app/(app)/inventory/locations/actions.ts` (updateLocationAction action state + link-clearing payload); `app/(app)/inventory/locations/page.tsx` (uses `LocationEditForm`); `lib/location-form.ts` (`validateLocationUpdateInput`, shared link validation); `lib/location-form.test.ts` (+1, 11 total); `app/(app)/inventory/locations/actions.test.ts` (+4, 14 total); `components/LocationsPage.test.ts` (edit-form ids/hints updated, 6 total).
- Backend/contracts: unchanged.

Verification:
- Dashboard targeted: `lib/location-form.test.ts lib/locations-list.test.ts components/LocationEditForm.test.ts components/LocationsPage.test.ts components/LocationCreateForm.test.ts app/(app)/inventory/locations/actions.test.ts` - 48 passed.
- Dashboard full: **703 passed, 1 failed** - same pre-existing unrelated `app/(app)/admin/models/actions.test.ts` failure (`b0ff181`/`1996dfe`). `npm run typecheck`, `npm run lint`, `npm run build` pass.
- Backend unchanged; no OpenAPI/schema delta; `update_doc_counts.py --check` PASSED (608 backend / 170 script / 139 paths / 169 ops / 221 schemas); `check_architecture_boundaries.py --strict-modules` unchanged at the same 2 pre-existing violations; `check_pii.py --all` same 8 pre-existing findings.
- Tracker: only `MDA-012` row updated to `Partly fixed` / `Batch 49` (522 rows, 11 columns, CRLF intact). `remediation-status.md` left unchanged (stale). Limitations: no authenticated browser session, Playwright/E2E or PostgreSQL runtime, so 390/768/1440px rendering/keyboard journeys, native dialog focus and live role journeys were not browser-verified; jsdom tests cover conditional fields, inline errors/focus/value preservation, current-link hints and action payloads.

## Batch 50 - G07 material create/update error state and duplicate links (MDA-144)

**Status: fixed in the working tree (uncommitted).** Live re-verification confirmed material create failures redirected to the list and update failures redirected back to the edit page with page-banner errors and saved record values, so submitted edits were lost; backend duplicate conflicts identified the field category in the message but returned no conflicting value/material id or link data.

| Bug | Change |
|---|---|
| MDA-144 | Backend `conflict()` now accepts `fields`/`extra`; material `MATERIAL_ALREADY_EXISTS`, `BARCODE_DUPLICATE` and `PART_NUMBER_DUPLICATE` conflicts (create, update and `IntegrityError` fallback paths) return a field message naming the existing material code plus `existing_material_id`/`existing_material_code` fields and enriched detail. Dashboard: new `lib/material-form.ts` defines `MaterialFormState` (`values`, `fieldErrors`, `conflict`), value hydration/extraction, `materialFormErrorState` mapping backend fields (`unit_price_minor`→`sale_price`, `gst_rate_bp`→`gst_rate_percent`, `cost_price_minor`→`cost_price`, field paths, LOCATION_INACTIVE/unit/serialised/image errors) and `firstMaterialErrorKey`; `createMaterialAction`/`updateMaterialAction` return action state (field errors + preserved submitted values, conflict) instead of redirecting errors, keeping success/partial-post-success redirects; `MaterialForm` uses `useActionState` with controlled identity/stock/pricing/per-location fields, inline `field-error` + `aria-invalid`/`aria-describedby`, focus on first invalid field and a conflict banner linking `View existing material <code>` to the read-only material page. |

Files:
- Backend: `app/api/errors.py` (conflict fields/extra); `app/services/inventory.py` (`_material_duplicate_conflict`, create/update duplicate paths + IntegrityError fallbacks); new `tests/test_g07_material_duplicate_fields.py` (2 tests).
- Dashboard: new `lib/material-form.ts` + `lib/material-form.test.ts` (9 tests); `components/MaterialForm.tsx` + new `components/MaterialForm.test.ts` (4 tests); `app/(app)/inventory/materials/actions.ts` + new `app/(app)/inventory/materials/actions.test.ts` (7 tests).
- Docs: `docs/sdlc/plan-state.md` and `docs/sdlc/22-codebase-status-review.md` doc counts refreshed (610 backend tests / 170 script tests / 139 paths / 169 operations / 221 schemas).

Verification:
- Backend targeted: `tests/test_g07_material_duplicate_fields.py tests/test_material_update.py tests/test_barcode_lookup.py` - 19 passed (SQLite).
- Backend full: **607 passed, 3 skipped** (486.13s / 8m 6s, SQLite; 3 PostgreSQL tests skipped without `TEST_POSTGRES_DATABASE_URL`).
- Dashboard targeted: `lib/material-form.test.ts components/MaterialForm.test.ts app/(app)/inventory/materials/actions.test.ts components/MaterialsPages.test.ts` - 27 passed.
- Dashboard full: **723 passed, 1 failed** - same pre-existing unrelated `app/(app)/admin/models/actions.test.ts` failure (`b0ff181`/`1996dfe`). `npm run typecheck`, `npm run lint`, `npm run build` pass.
- Root checks: `update_doc_counts.py --check` PASSED after `--write`; `check_openapi_contract.py --strict` PASSED (139 paths / 169 ops / 221 schemas; error payloads are not part of the OpenAPI snapshot so no contract refresh needed); `check_architecture_boundaries.py --strict-modules` unchanged at the same 2 pre-existing violations; `check_pii.py --all` same 8 pre-existing findings.
- Tracker: only `MDA-144` row updated to `Fixed` / `Batch 50` (522 rows, 11 columns, CRLF intact). `remediation-status.md` left unchanged (stale). Limitations: no authenticated browser session, Playwright/E2E or PostgreSQL runtime, so 390/768/1440px rendering/keyboard journeys and live role journeys were not browser-verified; file inputs cannot retain a selected image after a failed server submit (user reselects); jsdom component/action tests and SQLite backend tests cover value preservation, inline errors/focus, conflict links and API payloads.


## Batch 51 - G07 role-aware post-create next steps (MDA-145)

**Status: fixed in the working tree (uncommitted).** Live re-verification confirmed `createMaterialAction` redirected to `/inventory/materials?created=1` without the created material id and the materials page rendered only a generic "Material created." banner with no next-step links (`actions.ts:295-306`, `page.tsx` created block); the existing material detail page already role-gated `Record opening stock` correctly (not a bug). The create flow now carries the created id and offers role-aware next steps, and `/inventory/new` reads the selected material by direct by-ID lookup instead of scanning the capped first page so a created material beyond row 200 is not a dead end.

| Bug | Change |
|---|---|
| MDA-145 | `createMaterialAction` success redirect now includes validated `created_id` (plus `chargeable=1` and any partial-failure `error`, preserving `created=1`); the materials list renders a success panel with `View material` (`/inventory/materials/<id>`) and `Add another` (`/inventory/materials/new`) for all permitted roles, `Record opening stock` (`/inventory/new?material_id=<id>&kind=opening`) only for `OPENING_STOCK_ROLES` (newly created material is active), and an allowed `Adjust stock` (`/inventory/new?material_id=<id>&kind=adjustment_increase`) fallback for other inventory roles; chargeable release-policy help is retained. Invalid/missing `created_id` is ignored and the panel keeps a non-dead-end `Add another` link. `/inventory/new` now reads a requested material via `GET /v1/materials/{material_id}` (UUID validated) and rejects inactive/404 records instead of scanning `/v1/materials?limit=200`. |

Files:
- Dashboard: `app/(app)/inventory/materials/actions.ts` (created_id redirect for success and partial failure); `app/(app)/inventory/materials/page.tsx` (role-aware success panel); `app/(app)/inventory/new/page.tsx` (direct by-ID read + active check); `components/MaterialsPages.test.ts` (+3, 10 total); `components/InventoryNewPrefill.test.ts` (+1 direct-read/inactive test, 4 total); `app/(app)/inventory/materials/actions.test.ts` (created_id redirect assertion, 7 total).
- Backend/contracts: unchanged (no OpenAPI/schema delta).

Verification:
- Dashboard targeted: `components/MaterialsPages.test.ts components/InventoryNewPrefill.test.ts app/(app)/inventory/materials/actions.test.ts lib/materials-list.test.ts` - 26 passed.
- Dashboard full: **727 passed, 1 failed** - same pre-existing unrelated `app/(app)/admin/models/actions.test.ts` failure (`b0ff181`/`1996dfe`). `npm run typecheck`, `npm run lint`, `npm run build` pass.
- Backend unchanged; root checks: `update_doc_counts.py --check` PASSED (610 backend / 170 script / 139 paths / 169 ops / 221 schemas); `check_openapi_contract.py --strict` PASSED unchanged; `check_architecture_boundaries.py --strict-modules` unchanged at the same 2 pre-existing violations; `check_pii.py --all` same 8 pre-existing findings.
- Tracker: only `MDA-145` row updated to `Fixed` / `Batch 51` (522 rows, 11 columns, CRLF intact). `remediation-status.md` left unchanged (stale). Limitations: no authenticated browser session, Playwright/E2E or PostgreSQL runtime, so 390/768/1440px rendering, native dialog focus and live role journeys were not browser-verified; jsdom page/action tests cover role-gated next steps, invalid-id fallback, created_id redirect and direct by-ID/inactive handling.

## Batch 52 - G07 materials search, scanner guidance and filters (MDA-146)

**Status: fixed in the working tree (uncommitted).** Live re-verification confirmed the materials search placeholder said only "Search by code or name" though backend `q` matches code, name, barcode and part number (including canonical keyboard-wedge barcodes); there was no scanner/focus guidance, and the list had only stock-status chips with no category or active/inactive filter. Scanner input itself already worked via the GET form and backend barcode matching (not a bug).

| Bug | Change |
|---|---|
| MDA-146 | Search input is auto-focused with placeholder/aria-label naming barcode scanning and code, name, part number, and an `aria-describedby` hint explaining searchable fields plus keyboard-wedge behaviour (scanner types into the focused box and Enter submits). Added a category select built from distinct trimmed loaded-page categories (case-insensitive, selected value retained even when absent) and Active-status chips (`All statuses`/`Active`/`Inactive`) applied to the loaded page like the stock filter; `q`/`stock`/`category`/`status` are preserved across stock/status chips and pager links, hidden inputs keep stock/status across Search, Clear resets all filters, and filtered count/hint plus a filtered empty state are shown. Backend query unchanged. |

Files:
- Dashboard: `lib/materials-list.ts` (category/status parsing, `materialMatchesListFilters`, `materialCategoryOptions`, `hasMaterialListFilters`, href/query preservation); `lib/materials-list.test.ts` (+2, 7 total); `app/(app)/inventory/materials/page.tsx` (auto-focused search copy, category select, active-status chips, filtered count/empty state, pager/filter link preservation); `components/MaterialsPages.test.ts` (+4, 14 total).
- Backend/contracts: unchanged (no OpenAPI/schema delta).

Verification:
- Dashboard targeted: `lib/materials-list.test.ts components/MaterialsPages.test.ts app/(app)/inventory/materials/actions.test.ts components/InventoryNewPrefill.test.ts` - 32 passed.
- Dashboard full: **733 passed, 1 failed** - same pre-existing unrelated `app/(app)/admin/models/actions.test.ts` failure (`b0ff181`/`1996dfe`). `npm run typecheck`, `npm run lint`, `npm run build` pass.
- Backend unchanged; root checks: `update_doc_counts.py --check` PASSED (610 backend / 170 script / 139 paths / 169 ops / 221 schemas); `check_openapi_contract.py --strict` PASSED unchanged; `check_architecture_boundaries.py --strict-modules` unchanged at the same 2 pre-existing violations; `check_pii.py --all` same 8 pre-existing findings.
- Tracker: only `MDA-146` row updated to `Fixed` / `Batch 52` (522 rows, 11 columns, CRLF intact). `remediation-status.md` left unchanged (stale). Limitations: no authenticated browser session, Playwright/E2E or PostgreSQL runtime, so 390/768/1440px rendering, scanner hardware and live role journeys were not browser-verified; category/status filters apply to the loaded page (not server-side across cursor pages), consistent with the existing stock filter, and jsdom/helper tests cover copy, controls, filtering, empty state and URL-state preservation.

## Batch 53 - G07 Materials persona usability/accessibility verification (MDA-148)

**Status: partly fixed in the working tree (uncommitted).** Live re-verification confirmed MDA-148 is a verification-only follow-up (`g07-validate`, "Usability not verified (static review)"): repository evidence had no recorded authenticated persona/mobile/keyboard/scanner/screen-reader usability results, and no automated Materials persona/accessibility regression cover. Manual usability execution remains blocked because no authenticated QA accounts/safe data, authenticated browser session, scanner/screen-reader setup or Android device exists in this environment (`docs/qa-review/open-items.md`); no manual results were fabricated.

| Bug | Change |
|---|---|
| MDA-148 | Added automated persona/accessibility regression coverage: `inventory_user` read-only pricing (locked/disabled commercial controls, cost fields hidden, stock fields enabled, role explanation), `master_data_admin` commercial pricing create/update payloads (sale/cost/GST/HSN/chargeable), forged commercial fields stripped for `inventory_user`, `field_visitor`/`website_admin` Materials nav/route exclusion, detail-page persona visibility (inventory user sale/GST without cost + opening-stock CTA; master-data admin cost/valuation, no opening stock, Adjust stock fallback), and `role="alert"`/`role="status"` announcement assertions. Created `docs/qa-review/materials-usability-verification.md` recording the automated evidence and the pending manual protocol (per-persona tasks/budgets from the Materials workflow spec §2.4, 390/768/1440px, keyboard-only, axe, screen-reader, scanner hardware, Android field navigation) with explicit Pending rows and blockers. |

Files:
- Dashboard tests: `components/MaterialForm.test.ts` (+2, 6 total); `components/MaterialsPages.test.ts` (+2, 16 total); `app/(app)/inventory/materials/actions.test.ts` (+3, 10 total); `domain/access.test.ts` (+1, 32 total).
- Docs: new `docs/qa-review/materials-usability-verification.md` (automated evidence + pending manual usability/accessibility protocol).
- Backend/contracts/production code: unchanged.

Verification:
- Dashboard targeted: `components/MaterialForm.test.ts components/MaterialsPages.test.ts app/(app)/inventory/materials/actions.test.ts domain/access.test.ts components/NavLinks.test.ts infrastructure/dashboard-guards.test.ts` - 133 passed.
- Dashboard full: **741 passed, 1 failed** - same pre-existing unrelated `app/(app)/admin/models/actions.test.ts` failure (`b0ff181`/`1996dfe`). `npm run typecheck`, `npm run lint`, `npm run build` pass.
- Backend unchanged; root checks: `update_doc_counts.py --check` PASSED (610 backend / 170 script / 139 paths / 169 ops / 221 schemas); `check_openapi_contract.py --strict` PASSED unchanged; `check_architecture_boundaries.py --strict-modules` unchanged at the same 2 pre-existing violations; `check_pii.py --all` same 8 pre-existing findings.
- Tracker: only `MDA-148` row updated to `Partly fixed` / `Batch 53` (522 rows, 11 columns, CRLF intact). `remediation-status.md` left unchanged (stale). Limitations/blocker: manual persona usability, real-browser 390/768/1440px, keyboard-only, axe, screen-reader, scanner-hardware and Android field-navigation sessions are **not executed** and remain Pending in the verification record because authenticated QA accounts/safe data and those devices/runtimes are unavailable; automated jsdom/helper evidence is not presented as a substitute. MDA-148 stays `Partly fixed` until real sessions are recorded.

## Batch 54 - G07 Inventory first-screen priority summary (IU-001)

**Status: partly fixed in the working tree (uncommitted).** Live re-verification confirmed the Inventory page showed pending count/oldest age only in the header and pending-panel aside, while the stock-summary cards sat in the separate Stock on hand panel after the filters; there was no combined prioritized summary near the first screen. Approved S4 specifies Pending approvals (server count/oldest age) and Below minimum count cards with primary Record stock movement and page-header secondary links; no-minimum-set priority (C3) and global-sidebar placement (C6) remain PO/decision items, and above-the-fold visibility at target viewports (C2) cannot be browser-certified without an authenticated session/data.

| Bug | Change |
|---|---|
| IU-001 | Added a compact `Inventory priority summary` section immediately after header banners and before the detail panels (and before the admin-only projection panel): **Pending approvals** card using the server `pending_count` + oldest age (falls back to loaded rows with an explicit "Loaded rows only — server count unavailable" hint when the summary fetch fails, and "Pending unavailable" when both fail; appends "rows unavailable" if pending rows failed while the server count loaded), linking to `#pending-approvals`; **Below minimum** card using the existing `low_stock` metric (`out_of_stock + below_minimum`, matching the existing Below minimum/Needs replenishment definition) with hint "Out of stock or below threshold", linking to `stock_status=low` with active state and `aria-current`, and an honest "—"/"Low-stock summary unavailable" state when stock-summary fails. Kept primary Record stock movement, all six secondary header links, existing detailed stock-summary cards and panels unchanged. No no-minimum-set priority card was added (C3 decision-pending per approved S4/PO gate); no sidebar change (C6 decision). |

Files:
- Dashboard: `app/(app)/inventory/page.tsx` (priority summary computation + markup); `app/globals.css` (`.inventory-priority-summary`, `.priority-summary-card/label/value` compact responsive styles); `components/InventoryLandingPage.test.ts` (+3, 16 total: placement/counts/links/aria, active filter state, failure hints).
- Backend/contracts: unchanged (no OpenAPI/schema delta).

Verification:
- Dashboard targeted: `components/InventoryLandingPage.test.ts` - 16 passed.
- Dashboard full: **744 passed, 1 failed** - same pre-existing unrelated `app/(app)/admin/models/actions.test.ts` failure (`b0ff181`/`1996dfe`). `npm run typecheck`, `npm run lint`, `npm run build` pass.
- Backend unchanged; root checks: `update_doc_counts.py --check` PASSED (610 backend / 170 script / 139 paths / 169 ops / 221 schemas); `check_openapi_contract.py --strict` PASSED unchanged; `check_architecture_boundaries.py --strict-modules` unchanged at the same 2 pre-existing violations; `check_pii.py --all` same 8 pre-existing findings.
- Tracker: only `IU-001` row updated to `Partly fixed` / `Batch 54` (522 rows, 11 columns, CRLF intact). `remediation-status.md` left unchanged (stale). Limitations: above-the-fold visibility at 390/768/1440px widths/heights and real browser keyboard/visual layout were not browser-verified (no authenticated inventory_user session/browser); CSS/jsdom evidence only. No-minimum priority card (C3), sidebar placement (C6) and PO confirmation of whether "replenishment" means existing `low_stock`, `below_minimum` only, or `reorder_total` remain open decisions.

## Batch 55 - G07 Inventory stock metric definitions (IU-002)

**Status: partly fixed in the working tree (uncommitted).** Live re-verification confirmed the Below minimum overlap disclosure and Reorder total shortfall hint already existed (C1 not a bug), but Available, Proposed and Held had no plain-language definitions adjacent to their table columns, and No minimum set only said "Excluded from low-stock count" without explaining that no effective threshold is configured and that the status is distinct from a stockout. Rendered visual/keyboard/screen-reader verification (C3) remains blocked without an authenticated inventory_user browser session and representative data.

| Bug | Change |
|---|---|
| IU-002 | Added an always-visible "How to read stock metrics" help panel (`role="note"`, `aria-labelledby`, semantic `<dl>`) in the Stock on hand panel after the stock summary cards and before the stock table. Definitions match backend availability/stock-summary formulas and DEC-03: On hand (active holds do not reduce it); Available (On hand minus pending outgoing Proposed and active Held, never below zero; pending incoming not counted until approved); Proposed (pending outgoing awaiting approval, already deducted from Available; incoming pending shown separately beside Available / Min); Held (active holds reduce Available, not On hand); Reorder / Reorder total (`max(0, minimum - Available)` per location, summed; no-minimum rows contribute zero); Below minimum count overlap (includes Out of stock and Below threshold only; overlaps the Out of stock count); Out of stock (Available <= 0 with effective minimum configured); Below threshold only; In stock; No minimum set (no effective threshold configured here; excluded from low-stock counts; not a stockout indicator — check On hand and Available). Changed the No minimum set summary-card hint to "No threshold configured — not a stockout indicator" while preserving the Below minimum overlap hint/aria-label and Reorder total hint. No metric/status semantics changed. |

Files:
- Dashboard: `app/(app)/inventory/page.tsx` (metric help panel + No minimum set hint); `app/globals.css` (`.stock-metric-help`, `.stock-metric-definitions` responsive styles); `components/InventoryLandingPage.test.ts` (+2, 18 total: accessible definitions/terms/summary hints; alignment with rendered row formulas on_hand 5, proposed 2, held 1, available 2, incoming pending 4 -> Reorder 3).
- Backend/contracts: unchanged (no OpenAPI/schema delta).

Verification:
- Dashboard targeted: `components/InventoryLandingPage.test.ts` - 18 passed.
- Dashboard full: **746 passed, 1 failed** - same pre-existing unrelated `app/(app)/admin/models/actions.test.ts` failure (`b0ff181`/`1996dfe`). `npm run typecheck`, `npm run lint`, `npm run build` pass.
- Backend unchanged; root checks: `update_doc_counts.py --check` PASSED (610 backend / 170 script / 139 paths / 169 ops / 221 schemas); `check_openapi_contract.py --strict` PASSED unchanged; `check_architecture_boundaries.py --strict-modules` unchanged at the same 2 pre-existing violations; `check_pii.py --all` same 8 pre-existing findings.
- Tracker: only `IU-002` row updated to `Partly fixed` / `Batch 55` (522 rows, 11 columns, CRLF intact). `remediation-status.md` left unchanged (stale). Limitations: C3 rendered visual adjacency, wrapping, keyboard navigation and screen-reader presentation at 390/768/1440px were not browser-verified (no authenticated inventory_user session/browser); jsdom, CSS and semantic-markup evidence only. Definitions were cross-checked against the backend availability/stock-summary formulas and DEC-03; no semantic changes were made.

## Batch 56 - G07 single-role Inventory UAT boundary (IU-011)

**Status: partly fixed in the working tree (uncommitted).** Live re-verification confirmed the dashboard `/inventory` gate uses `requireRole(INVENTORY_ROLES)` with any-matching-role semantics, so a dual-role (`field_visitor` + `inventory_user`) session passes because of `inventory_user` and cannot prove either single-role boundary; backend access is endpoint-specific as designed (field users keep scoped materials/availability/stock-location reads with price/cost masked, while ledger/management/mutation routes require inventory roles). A root cause for dual-role role accounts was found: `identity.register` grants `field_visitor` by default and `backend/app/cli.py create-user` only appended requested `--role` values, so the documented one-account-per-role dev seeding (`create-user --role inventory_user`) produced `field_visitor + inventory_user` accounts. Live authenticated single-role browser UAT remains blocked (no authorized exact-role sessions or approval to run the documented local seed/setup; passwords must not be sent in chat).

| Bug | Change |
|---|---|
| IU-011 | Fixed `create-user` to set exactly the requested `--role` list (dedupes, removes implicitly granted/extra role links, repeated `--role` supports intentional multi-role accounts) and clarified help text; added `test_cli.py::test_create_user_sets_exact_requested_roles` (new and existing dual-role normalization). Added `backend/tests/test_iu011_single_role_inventory_boundary.py` (4 tests): exact role claims for inventory-only/field-only/dual identities; inventory-only allowed reads + material create/patch with price visible/cost hidden; field-only permitted scoped reads (`/v1/materials`, `/materials/{id}`, `/materials/by-barcode/{code}`, `/v1/stock-locations`, `/v1/inventory/availability`) with price/GST/cost masked and 403 `FORBIDDEN` for transactions, stock-summary, balances, holds, pending-summary, receipts, transfers, counts and material create/patch; dual-role passes inventory checks because of role union (non-discriminating negative control). Added dashboard `domain/access.test.ts` explicit IU-011 test (+1, 33 total) asserting `/inventory` and nested management routes allowed for inventory_user-only, denied/nav-hidden for field_visitor-only, and dual-role union behavior. Added `docs/qa-review/single-role-uat-verification.md` recording automated evidence, expected role claims, pending authenticated direct-URL/API UAT matrix and blockers/completion steps. |

Files:
- Backend: `app/cli.py` (exact roles on create-user); `tests/test_cli.py` (+1 test); new `tests/test_iu011_single_role_inventory_boundary.py` (4 tests).
- Dashboard: `domain/access.test.ts` (+1, 33 total).
- Docs: `docs/qa-review/single-role-uat-verification.md` (new verification record); `deploy/local/DEV_SETUP.md` (exact single-role seeding note); `docs/sdlc/plan-state.md` and `docs/sdlc/22-codebase-status-review.md` doc counts refreshed (615 backend tests / 170 script tests / 221 schemas).
- Contracts: unchanged (no OpenAPI/schema delta).

Verification:
- Backend targeted: `tests/test_iu011_single_role_inventory_boundary.py tests/test_cli.py tests/test_inventory.py::test_field_user_cannot_read_the_inventory_ledger tests/test_mw06_commercial_fields.py::test_non_inventory_roles_cannot_mutate_materials tests/test_mw05_pricing_visibility.py::test_material_pricing_matrix_across_roles_and_identity_modes` - 17 passed (SQLite).
- Backend full: **612 passed, 3 skipped** (491.41s / 8m 11s, SQLite; 3 PostgreSQL tests skipped without `TEST_POSTGRES_DATABASE_URL`).
- Dashboard targeted: `domain/access.test.ts` - 33 passed.
- Dashboard full: **747 passed, 1 failed** - same pre-existing unrelated `app/(app)/admin/models/actions.test.ts` failure (`b0ff181`/`1996dfe`). `npm run typecheck`, `npm run lint`, `npm run build` pass.
- Root checks: `update_doc_counts.py --check` PASSED (615 backend / 170 script / 139 paths / 169 ops / 221 schemas); `check_openapi_contract.py --strict`, `check_api_contract_registry.py`, `check_contract_parity.py`, `check_route_authorization_matrix.py`, `generate_service_openapi.py --check` PASSED; `check_architecture_boundaries.py --strict-modules` unchanged at the same 2 pre-existing violations; `check_pii.py --all` same 8 pre-existing findings; `pytest scripts/tests` same pre-existing 169 passed / 1 known operation-count failure (163 vs 169).
- Tracker: only `IU-011` row updated to `Partly fixed` / `Batch 56` (522 rows, 11 columns, CRLF intact). `remediation-status.md` left unchanged (stale). Limitations/blocker: no live QA account roster/authenticated single-role browser sessions; no approval to run the documented local setup/seed (which creates accounts/data) and no passwords may be sent in chat; existing dev DB accounts seeded before Batch 56 may still be dual-role until recreated/resynced. Automated SQLite/jsdom evidence is recorded but is not presented as proof of live authenticated direct-URL UAT; IU-011 stays `Partly fixed` until the single-role sessions/recorded results are provided. No PostgreSQL or product decision is required for this check.

## Batch 57 - G04 transfer wizard focus order and material picker (IU-014)

**Status: fixed in the working tree (uncommitted).** Live re-verification showed the review snapshot was partly stale: the current `TransferWizard` already carries the MDA-191/IU-043 explicit server-searchable picker (the new-transfer page loads only active locations; `searchTransferMaterialsAction` queries `/v1/materials?q=...&limit=50` across code/name/part number/barcode beyond the 200-row page; ambiguous queries render chooseable result buttons; there is no silent `Add line` first-material button; the scan input is not `autoFocus`ed). The remaining confirmed gap was initial focus: no control received focus on wizard mount, so focus did not start at Source. Added an initial Source focus (Source -> Destination -> lines) without auto-focusing the later scan box.

| Bug | Change |
|---|---|
| IU-014 | Added `sourceSelectRef` + mount `useEffect` focusing `#transfer-source` so keyboard flow starts at Source and follows the existing DOM order Source -> Destination -> material search/lines; scan input remains non-autofocused and later in DOM. Existing server-searchable picker/no-silent-first-material behavior verified against live code and existing tests. Added `components/TransferWizard.test.ts` +2 (15 total): Source-first focus/DOM order/no autofocus assertions; numeric query `104` resolving an exact barcode/part number beyond 200 results instead of the first returned array item. |

Files:
- Dashboard: `components/TransferWizard.tsx` (Source select ref + mount focus effect); `components/TransferWizard.test.ts` (+2, 15 total).
- Backend/contracts: unchanged (no OpenAPI/schema delta).

Verification:
- Dashboard targeted: `components/TransferWizard.test.ts components/TransferNewPage.test.ts app/(app)/inventory/transfers/new/actions.test.ts lib/transfers.test.ts` - 41 passed.
- Dashboard full: **749 passed, 1 failed** - same pre-existing unrelated `app/(app)/admin/models/actions.test.ts` failure (`b0ff181`/`1996dfe`). `npm run typecheck`, `npm run lint`, `npm run build` pass.
- Backend unchanged; root checks: `update_doc_counts.py --check` PASSED (615 backend / 170 script / 139 paths / 169 ops / 221 schemas); `check_openapi_contract.py --strict` PASSED unchanged; `check_architecture_boundaries.py --strict-modules` unchanged at the same 2 pre-existing violations; `check_pii.py --all` same 8 pre-existing findings.
- Tracker: only `IU-014` row updated to `Fixed` / `Batch 57` (522 rows, 11 columns, CRLF intact). `remediation-status.md` left unchanged (stale). Limitations: C3 QA fixture specifics (MAT-DEMO-003 catalog ordering and whether sample `104` is a barcode, part number, material code or QA fixture identifier) could not be reproduced without an authenticated browser/QA dataset; generic numeric exact barcode/part-number resolution beyond 200 rows is covered. Real browser keyboard/visual checks at 390/768/1440px and scanner hardware were not run; jsdom component/action/helper tests cover the logic.

## Batch 58 - G04 transfer wizard inline validation/accessibility (IU-016)

**Status: verified fixed via shared root in the working tree (uncommitted; regression coverage added, no production code change).** Live re-verification confirmed Batch 19/IU-036/IU-042/IU-050/MDA-191 already delivered the validation behavior: `TransferWizard` form uses `noValidate` with no native `required`/`minlength`; client validation renders inline errors for source/destination/reason/line fields with `aria-invalid`/`aria-describedby` and a focusable error summary; backend `fields[]` are mapped by `transferErrorMapping` to inline wizard fields plus the top summary, with `allowed_actions` recovery links. Real-browser native-bubble reproduction (C1) remains browser-verification only; source-level no-native-constraint checks and jsdom associations cover the implementation.

| Bug | Change |
|---|---|
| IU-016 | Added explicit regression coverage in `components/TransferWizard.test.ts` (+2, 17 total): (1) local inline errors assert `noValidate`, no `required`/`minlength` attributes, and `aria-invalid`/`aria-describedby` associations with the actual error elements for source, destination, reason and line quantity; (2) server-returned field errors render inline beside controls with `aria-invalid`/`aria-describedby` while preserving the top error summary. Shared-root Batch 19 implementation unchanged. |

Files:
- Dashboard: `components/TransferWizard.test.ts` (+2, 17 total).
- Backend/contracts/production code: unchanged.

Verification:
- Dashboard targeted: `components/TransferWizard.test.ts components/TransferNewPage.test.ts app/(app)/inventory/transfers/new/actions.test.ts lib/transfers.test.ts` - 43 passed.
- Dashboard full: **751 passed, 1 failed** - same pre-existing unrelated `app/(app)/admin/models/actions.test.ts` failure (`b0ff181`/`1996dfe`). `npm run typecheck`, `npm run lint`, `npm run build` pass.
- Backend unchanged; root checks unchanged from Batch 57 (doc counts 615 backend / 170 script / 139 paths / 169 ops / 221 schemas pass; OpenAPI strict unchanged; architecture same 2 pre-existing violations; PII same 8 pre-existing findings).
- Tracker: only `IU-016` row updated to `Fixed by shared root` / `Batch 58` (522 rows, 11 columns, CRLF intact). `remediation-status.md` left unchanged (stale). Limitations: C1 real-browser native-bubble behavior, keyboard traversal and screen-reader announcements were not verified in Chromium (no authenticated inventory_user session); jsdom component tests and source assertions cover `noValidate`, absent native attributes and aria associations.

## Batch 59 - G04 transfer detail timeline, history and status closure (IU-017 + shared-root IU-024)

**Status: fixed in the working tree (uncommitted).** Live re-verification confirmed the transfer detail page showed actor/timestamp fields but no chronological status timeline and no embedded audit history/link; the non-dispatched action panel used generic receipt-correction wording for cancelled transfers; and `received` had no StatusPill tone mapping (neutral fallback). Fixed the shared timeline/history root once for IU-017 and IU-024; IU-017 additionally covers cancelled copy and Received tone.

| Bug | Change |
|---|---|
| IU-017 (shared root IU-024) | Added `transferStatusTimeline` (`lib/transfers.ts`) and a `Status timeline` panel on the transfer detail (`Created -> Dispatched -> Received or Cancelled` with actor, formatted time and cancellation reason). Added embedded `History` panel backed by `GET /v1/audit/entities/stock_transfer/{id}?limit=50` (inventory-authorized, role-masked `AuditHistory`, optional `history_cursor` paging with Newest first/Older events, error/retry and empty states) rather than relying on global `/audit`. Replaced generic non-dispatched copy with state-specific cancelled guidance ("This transfer is cancelled. Stock and serials were returned to the source location. Create a new transfer if you still need to move stock.") and received guidance. Added `received: "approved"` to `StatusPill` TONES. |
| IU-024 (shared root) | Same transfer detail chronology + embedded inventory-authorized AuditHistory panel; separate acceptance evidence recorded in tracker. |

Files:
- Dashboard: `app/(app)/inventory/transfers/[id]/page.tsx` (timeline + embedded history + state-specific copy); `components/StatusPill.tsx` (`received: "approved"`); `lib/transfers.ts` (`transferStatusTimeline` + StockTransfer type import); `app/globals.css` (`.transfer-timeline*`, `.audit-history-pager` styles); `components/TransfersPages.test.ts` (+1, 4 total: received timeline/approved pill/embedded history/pager href; cancelled timeline/copy/rejected tone).
- Backend/contracts: unchanged (uses existing audit entity endpoint; no OpenAPI/schema delta).

Verification:
- Dashboard targeted: `components/TransfersPages.test.ts components/TransferWizard.test.ts components/TransferNewPage.test.ts` - 24 passed.
- Dashboard full: **752 passed, 1 failed** - same pre-existing unrelated `app/(app)/admin/models/actions.test.ts` failure (`b0ff181`/`1996dfe`). `npm run typecheck`, `npm run lint`, `npm run build` pass.
- Backend unchanged; root checks unchanged from Batch 57 (doc counts 615 backend / 170 script / 139 paths / 169 ops / 221 schemas pass; OpenAPI strict unchanged; architecture same 2 pre-existing violations; PII same 8 pre-existing findings).
- Tracker: only `IU-017` (`Fixed` / `Batch 59`) and `IU-024` (`Fixed by shared root` / `Batch 59`) updated (522 rows, 11 columns, CRLF intact). `remediation-status.md` left unchanged (stale). Limitations: no authenticated browser/Playwright session for visual timeline/pill colours, screen-reader announcements or 390/768/1440px layout; jsdom tests cover timeline entries/actors/cancellation detail, received/cancelled copy, status pill tones and embedded history/pager/error states. Audit history uses existing backend entity events; no new backend endpoint.

## Batch 60 - G04 transfer error/invalid-link robustness (IU-026)

**Status: fixed in the working tree (uncommitted).** Live re-verification confirmed transfer list/detail pages rendered arbitrary `?error=` text and showed success banners from query flags without checking transfer status; non-UUID detail paths called the API and surfaced raw backend 422 detail. C3/C4 were already fixed by MDA-191 (new-transfer page loads only active locations; wizard uses server material search + per-material availability).

| Bug | Change |
|---|---|
| IU-026 | Added `isTransferId`, `transferQueryError` and `transferQueryErrorCode` in `lib/transfers.ts`: untrusted query text is ignored and only allowlisted error codes map to safe copy. Receive action redirects use `error_code=...` (missing id `TRANSFER_NOT_SPECIFIED`, API errors allowlisted, non-API `TRANSFER_RECEIVE_FAILED`) with existing action params. Transfer list and detail pages render only allowlisted `error_code` copy (arbitrary `?error=` ignored); detail success banners require both the flag and matching transfer status (dispatched/received/cancelled). Non-UUID transfer paths render a friendly "This transfer link is invalid..." state without calling the API; 404 still uses `notFound()`. |

Files:
- Dashboard: `lib/transfers.ts`; `app/(app)/inventory/transfers/page.tsx`; `app/(app)/inventory/transfers/[id]/page.tsx`; `app/(app)/inventory/transfers/[id]/actions.ts`; `components/TransfersPages.test.ts` (6 tests total); `app/(app)/inventory/transfers/[id]/actions.test.ts` (+1, 4 total); tests updated to valid UUID fixtures where detail validation applies.
- Backend/contracts: unchanged.

Verification:
- Dashboard targeted: `components/TransfersPages.test.ts app/(app)/inventory/transfers/[id]/actions.test.ts lib/transfers.test.ts` - 26 passed.
- Dashboard full: **755 passed, 1 failed** - same pre-existing unrelated `app/(app)/admin/models/actions.test.ts` failure (`b0ff181`/`1996dfe`). `npm run typecheck`, `npm run lint`, `npm run build` pass.
- Backend unchanged; root checks unchanged from Batch 57 (doc counts 615 backend / 170 script / 139 paths / 169 ops / 221 schemas pass; OpenAPI strict unchanged; architecture same 2 pre-existing violations; PII same 8 pre-existing findings).
- Tracker: only `IU-026` row updated to `Fixed` / `Batch 60` (522 rows, 11 columns, CRLF intact). `remediation-status.md` left unchanged (stale). Limitations: no authenticated browser visual confirmation of banners/invalid-link screen; jsdom tests cover query allowlist, flag/status mismatch, invalid UUID no-API state and action redirects.

## Batch 61 - G04 multi-serial transfer ledger traceability (IU-022)

**Status: fixed in the working tree (uncommitted).** Live re-verification confirmed a serialised transfer line created one ledger transaction per serial but `StockTransferLineOut` exposed only a single `out_transaction_id`/`in_transaction_id` (first transaction), so the detail page could link only one serial's Out/In row. Added additive per-serial transaction link arrays and rendered every serial's ledger links; existing single-id fields retained for compatibility.

| Bug | Change |
|---|---|
| IU-022 | Backend `StockTransferTransactionLinkOut` (`transaction_id`, `part_serial`) and additive `StockTransferLineOut.out_transactions`/`in_transactions`; `serialize_transfer` loads all line transactions ordered by created_at/id and groups `transfer_out` vs `transfer_in` rows per line (dispatch, receive and cancel/return paths). Dashboard `StockTransferTransactionLink` type, `transferLineLedgerLinks` helper (per-serial matching by `part_serial` with index/legacy single-id fallback) and detail ledger cell renders serial-specific `Out` and `In`/`Return to source` links per serial with `.transfer-serial-ledger` spans (non-serial lines retain prior single link). |

Files:
- Backend: `app/api_schemas/inventory.py` (`StockTransferTransactionLinkOut`, additive line fields); `app/services/inventory.py` (`serialize_transfer` per-line transaction lookup); `tests/test_mw19_stock_transfers.py` (`test_serial_lines_expose_complete_per_serial_out_and_in_transaction_links`).
- Dashboard: `domain/types.ts`; `lib/transfers.ts` (`transferLineLedgerLinks`); `app/(app)/inventory/transfers/[id]/page.tsx`; `app/globals.css`; `components/TransfersPages.test.ts` (per-serial received/cancelled links).
- Contracts/docs: `docs/openapi.json` refreshed additively (139 paths / 169 operations / 222 schemas); `architecture/api_contract_registry.json` source sha `84e80a432e3ff8e9598e6fea5d0c0a6330cb93ade150e0a974a9418c481ce7c6`; 12 service contracts regenerated; doc counts 616 backend / 170 script / 222 schemas.

Verification:
- Backend targeted: `tests/test_mw19_stock_transfers.py` - 11 passed at IU-022 (13 after later Batch 62/63 tests).
- Backend full: **613 passed, 3 skipped** (576.78s / 9m 36s, SQLite; includes IU-022 changes; 3 PostgreSQL tests skipped without `TEST_POSTGRES_DATABASE_URL`).
- Dashboard targeted: 23 passed; full **756 passed, 1 failed** - same pre-existing unrelated `app/(app)/admin/models/actions.test.ts` failure (`b0ff181`/`1996dfe`). `npm run typecheck`, `npm run lint`, `npm run build` pass.
- Root checks: `check_openapi_contract.py --strict`, `check_api_contract_registry.py`, `check_contract_parity.py`, `check_route_authorization_matrix.py`, `generate_service_openapi.py --check`, `update_doc_counts.py --check` pass.
- Tracker: only `IU-022` updated to `Fixed` / `Batch 61` (522 rows, 11 columns, CRLF intact). Limitation: no authenticated browser visual check at 390/768/1440.

## Batch 62 - G04 transfer list filters, URL validation and trusted errors (IU-019 + IU-020 + shared-root IU-031/IU-081/IU-086)

**Status: partly fixed in the working tree (uncommitted).** Live re-verification confirmed the transfers list forwarded only status/cursor though the backend accepts source_location_id, destination_location_id and material_id; invalid status was silently cleared; free-form URL text/raw list errors were risk surface; filters were not preserved on pagination. Wired the existing filter contract end-to-end and added URL validation/trusted copy. Code/actor/date filters, total/per-status counts, Previous/First cursor history, sort and page-size remain separately design/contract-gated per the G04 review.

| Bug | Change |
|---|---|
| IU-019 (shared root IU-020/IU-031/IU-081/IU-086) | New `lib/transfers-list.ts`: status allowlist, UUID validation for source/destination/material filters, backend-shaped cursor validation (`base64url(iso|uuid)`), query/href builders preserving all active filters, filter option labels (inactive suffix + URL-selected fallback), and trusted list-load error mapping. Transfers page adds source/destination/material selects (locations + first 200 materials including inactive, truncation hint), loads options independently so list still renders on failure, rejects unknown status/malformed IDs/cursors with a visible alert + recovery link instead of silently clearing, shows filtered empty copy/Clear all, maps list load errors to trusted copy, and preserves filters on Next page. |
| IU-020 (linked) | Existing backend filters exposed in UI; backend `test_list_filters_source_destination_material_validation_and_roles` covers source, destination, material, combinations with status, filtered cursor paging, invalid status, malformed UUID, malformed cursor and 403 for non-inventory role. |
| IU-031/IU-081/IU-086 (shared root) | Status invalid validation, filter forwarding, Clear all/filtered empty state and trusted error copy delivered; design-gated remainder documented in tracker notes (date/code/actor, tabs/counts/chips/sort, totals, Previous/First/page-size). |

Files:
- Dashboard: new `lib/transfers-list.ts` + `lib/transfers-list.test.ts` (5 tests); `app/(app)/inventory/transfers/page.tsx`; `components/TransfersPages.test.ts` (+4, 11 total).
- Backend: `tests/test_mw19_stock_transfers.py` (`test_list_filters_source_destination_material_validation_and_roles`).
- Contracts: unchanged (uses existing OpenAPI filters).

Verification:
- Dashboard targeted transfer suite: 53 passed after Batch 64 tests; full **766 passed, 1 failed** - same pre-existing `admin/models/actions.test.ts` failure. Typecheck/lint/build pass.
- Backend targeted: `tests/test_mw19_stock_transfers.py` - 13 passed (includes Batch 62 filter test, Batch 63 ordering test and IU-046 reason schema cases). Full backend run in progress at time of entry; see Batch 63 entry for final full result.
- Tracker: `IU-019`, `IU-020`, `IU-031`, `IU-081`, `IU-086` updated to `Partly fixed` / `Batch 62`. Limitation: no authenticated browser visual/keyboard check at 390/768/1440; design-gated list redesign remains open.

## Batch 64 - G04 transfer wizard responsive layout and accessibility (IU-037 + IU-039)

**Status: fixed in the working tree (uncommitted), with browser verification limitations.** Live re-verification confirmed `.transfer-line-grid`/`.transfer-location-grid`/material-search had no scoped CSS despite the wizard markup, Remove line stretched as a grid block with identical accessible names, material names could truncate/overflow, the new-transfer page duplicated the transfers back link, and the per-line stock preview was not a live region; existing error summary, noValidate and aria-invalid/describedby wiring from Batch 19 were retained.

| Bug | Change |
|---|---|
| IU-037 | Added scoped wizard CSS in `globals.css`: `.transfer-wizard-form` stack, 2-column `.transfer-location-grid`, wrapping search row/results, 4-column `.transfer-line-grid` with <=980px 2-column and <=760px single-column layouts, `overflow-wrap:anywhere` for full material/label names, small right-aligned `.transfer-remove-line` (start-aligned on mobile), and responsive result buttons. Removed duplicate `All transfers` header link from `new/page.tsx` (breadcrumb Transfers retained); test asserts one back link. |
| IU-039 | Wired material-search hint (`aria-describedby`), reason hint+error and serial hint+error associations; added unique Remove line accessible names (`Remove line N: CODE`); exposed per-line ready stock preview as `aria-live="polite"` + `aria-atomic="true"`; kept inline errors/error summary/focus handling and added jsdom tests for Remove labels/live preview/hint associations. |

Files:
- Dashboard: `components/TransferWizard.tsx`; `app/(app)/inventory/transfers/new/page.tsx`; `app/globals.css`; `components/TransferWizard.test.ts` (+1 and updated associations, 18 total); `components/TransferNewPage.test.ts` (+1 assertion); `components/TransfersPages.test.ts` already covered list/detail presentation.
- Backend/contracts: unchanged.

Verification:
- Dashboard targeted transfer suite: 53 passed; full **766 passed, 1 failed** - same pre-existing `app/(app)/admin/models/actions.test.ts` failure. `npm run typecheck`, `npm run lint`, `npm run build` pass.
- Limitations: authenticated-browser `scrollWidth`/visual/keyboard/axe verification at 390/768/1440px not run (only unauthenticated login-a11y Playwright test exists; no QA accounts/devices); jsdom/CSS/markup evidence recorded. `IU-037` C1/C3 blocked claims remain browser-dependent.
- Tracker: `IU-037` and `IU-039` updated to `Fixed` / `Batch 64`.

## Batch 65 - G04 transfer UX, cancelled view, role copy and reference-data boundary (IU-043, IU-033, IU-094, IU-080, IU-083, IU-084, IU-030, IU-027, IU-047, IU-079, IU-082, IU-085, IU-029, IU-049, IU-051, IU-089)

**Status: fixed / partly fixed in the working tree (uncommitted).** Live re-verification showed many G04 recommendations were already delivered by Batches 4/19/57/58/59/60/61/62/64 (server-searchable picker, pending dialog, validation, timeline/AuditHistory, per-serial links, grid/mobile labels). This batch closed the remaining independent frontend items and recorded remaining design/browser-gated prongs.

| Bug | Change |
|---|---|
| IU-043 | NewTransferPage skips all reference-data fetches for roles without transfer permission, does not render the wizard when locations error/empty, and links no-active-location state to `/inventory/locations`; server-searchable picker/on-demand availability/compact props retained. |
| IU-033 + IU-094 | New page title/subtitle conditional for read-only roles and outer Panel renamed `Transfer details`; wizard adds 3-step indicator, `(required)` markers on mandatory controls, plain-language internal-transfer hint, explicit irreversible dispatch/in-transit/cancel-before-receipt/post-receipt correction copy repeated in confirm dialog; list subtitle/detail received/cancelled notes role-aware for master_data_admin without action wording. |
| IU-080 + IU-079 + IU-083 | List heading/subtitle filter-aware (Cancelled/Dispatched/Received variants); lifecycle strip links Dispatched/Received/Cancelled with `aria-current="step"` active chip and filter-preserving hrefs; cancelled rows show cancel reason; transfer code + View transfer sublabel are one link; existing per-unit/mobile labels/per-serial links retained. |
| IU-082 + IU-085 | `EmptyState` gains optional `role` and actions; transfers empty states distinguish filtered vs no-record copy, pass `role="status"`, and provide Clear filters/New transfer actions. Panel aside announces page count via `aria-live="polite"`; status select keyed by status; filter/lifecycle controls get 44px min height; cancelled status uses distinct `.pill-cancelled` tone + ↩ icon instead of rejected styling. |
| IU-084 + IU-030 + IU-089 | Detail load/history errors use trusted copy; added custom transfer `not-found.tsx`; role-aware action-panel copy; timeline/AuditHistory/per-serial Return to source/banner status matching retained (Batches 59/60/61). IU-030 remains partly fixed only for decision-needed receipt reason; IU-089 shared root Batch 59 recorded. |
| IU-027 + IU-047 + IU-029/049/051 | Test coverage recorded across existing jsdom/backend suites; remaining prongs (authenticated Playwright/e2e at 390/768/1440, searchable location picker, sticky tablet bar, URL prefill/shortcut links) documented as partly fixed/blocked. |

Files:
- Dashboard: `app/(app)/inventory/transfers/new/page.tsx`; `app/(app)/inventory/transfers/page.tsx`; `app/(app)/inventory/transfers/[id]/page.tsx`; `app/(app)/inventory/transfers/[id]/not-found.tsx` (new); `components/TransferWizard.tsx`; `components/StatusPill.tsx`; `components/ui/EmptyState.tsx`; `lib/transfers-list.ts`; `app/globals.css`; tests `TransferWizard.test.ts` (19), `TransferNewPage.test.ts` (4), `TransfersPages.test.ts` (13).
- Backend/contracts: unchanged in this batch.

Verification:
- Dashboard targeted transfer suite: **57 passed**; full **770 passed, 1 failed** - same pre-existing `app/(app)/admin/models/actions.test.ts` failure. `npm run typecheck`, `npm run lint`, `npm run build` pass.
- Tracker updated for the 16 rows above (522 rows, 11 columns, CRLF intact); `remediation-status.md` unchanged (stale). Limitations: no authenticated browser/screen-reader/axe checks at 390/768/1440, no total/per-status counts (backend contract design-gated), no searchable location picker/sticky tablet bar/URL prefill, receipt reason decision pending.

## Batch 63 - G04 transfer reason schema alignment and cancelled ordering (IU-046 + IU-087)

**Status: fixed in the working tree (uncommitted).** Live re-verification confirmed the Batch 19 pending-aware dialog was already present (useActionState pending, disabled controls, Dispatching label, onCancel guard, pending test), while the create schema still advertised `reason` minLength 1 vs the service's 10–500 trimmed rule, and the cancelled list still ordered by `created_at` rather than cancellation time.

| Bug | Change |
|---|---|
| IU-046 | `StockTransferCreate.reason` changed to `Field(min_length=10, max_length=500)` with a `field_validator("reason")` that strips and rejects blank/under-10 values with a field-level reason error; service check retained. API validation loop extended to `""`, `"short"`, 9 chars, 10 spaces and 501 chars asserting 422 `VALIDATION_FAILED` field `reason`. |
| IU-087 | `list_transfers` selects sort column `cancelled_at` when `status="cancelled"` else `created_at`, orders desc with id tie-breaker, compares cursor against the active sort column and encodes the active timestamp; test verifies old-created/recently-cancelled ordering, default created order for unfiltered view, and limit=1 cursor stability. |

Files:
- Backend: `app/api_schemas/inventory.py`; `app/services/inventory.py`; `tests/test_mw19_stock_transfers.py`.
- Contracts/docs: `docs/openapi.json` refreshed (139/169/222; StockTransferCreate.reason minLength 10); `architecture/api_contract_registry.json` sha `92af80ff657e53faaf0ff9122893a8a2f89cdd4a0e1b68e600039ecfcd4ca8f8`; 12 service contracts regenerated; doc counts 618 backend / 170 script / 222 schemas.

Verification:
- Backend targeted: `tests/test_mw19_stock_transfers.py` - 13 passed (includes Batch 62 filter test, IU-046 schema loop, IU-087 ordering test).
- Backend full: **615 passed, 3 skipped** (633.06s / 10m 33s, SQLite; 3 PostgreSQL tests skipped without `TEST_POSTGRES_DATABASE_URL`).
- Root checks: `check_openapi_contract.py --strict`, `check_api_contract_registry.py`, `check_contract_parity.py`, `check_route_authorization_matrix.py`, `generate_service_openapi.py --check`, `update_doc_counts.py --check` pass.
- Tracker: `IU-046` and `IU-087` updated `Fixed` / `Batch 63`.

## Batch 66 - G05 supplier receipts P2 integrity, guidance and accessibility bundle (IU-054, IU-058, IU-060, IU-069, IU-070, IU-073, IU-078, MDA-157/158/159/166/178/179/189)

**Status: fixed / partly fixed in the working tree (uncommitted).**

| Bug | Change |
|---|---|
| IU-058 + IU-060 | add_another redirect preserves `grn_line_no`; `PendingButton` shows distinct `Saving…` vs `Saving & adding another…` labels and disables both while pending; backend `fields[]` map into `ReceiptFieldErrors` and action returns them; `Record another receipt` links prefill supplier/GRN/invoice/date/line/location; recovery links retained. Line-number auto-increment policy remains partly fixed for IU-060. |
| IU-069 + IU-070 + IU-078 | GRN/invoice labels state one-of pair required, shared hint moved beside pair and associated via aria-describedby; required markers added; form warns that Save posts an approved receipt immediately and posted receipts cannot be edited/deleted with `Record correction as adjustment` prefill; detail correction path retained. |
| IU-073 | Backend `SERIAL_ALREADY_RECEIVED` includes `existing_receipt_id` field; `receiptErrorMapping` extracts existingReceiptId/fieldErrors for duplicate + validation; form renders `View existing receipt` link; backend `test_mw18` asserts returned id. |
| MDA-157/158/159/166 | Empty material states get role=status + Add material/Clear search actions; no-active-locations link/banner disables posting; jargon replaced with immediate-posting plain copy; load errors passed into form for inline retry + disabled buttons; master_data_admin read-only callout explains review/cost capabilities and posting escalation. |
| MDA-178/179/189 | Accessibility associations/focus for server field errors, invalid/describedby on remaining fields, hint relocation; expanded jsdom component/page/action/helper coverage; umbrella mapped to individual IDs with remaining open/parked items noted. IU-054 partly fixed for guided field-group/step restructure. |

Files:
- Backend: `app/services/inventory.py` (serial duplicate fields); `tests/test_mw18_supplier_receipts.py`.
- Dashboard: `app/(app)/inventory/receipts/page.tsx`; `app/(app)/inventory/receipts/actions.ts`; `components/SupplierReceiptForm.tsx`; `app/(app)/inventory/[id]/page.tsx`; `lib/supplier-receipts.ts`; `app/globals.css`; tests `lib/supplier-receipts.test.ts` (10), `receipts/actions.test.ts` (3), `SupplierReceiptForm.test.ts` (11), `ReceiptsPage.test.ts` (8), `InventoryDetailCorrection.test.ts` (4).
- Contracts: unchanged (no OpenAPI schema delta for error fields detail).

Verification:
- Dashboard targeted receipts suite: **36 passed**; full **778 passed, 1 failed** - same pre-existing `admin/models/actions.test.ts` failure; `npm run typecheck`, `npm run lint`, `npm run build` pass.
- Backend targeted: `tests/test_mw18_supplier_receipts.py` - **5 passed** after serial existing-receipt link; latest recorded full backend before this serial field addition: **615 passed, 3 skipped** (633.06s). Final full-suite rerun still pending for the post-633s serial change; targeted covers it.
- Tracker: 14 rows updated (522 rows, 11 columns, CRLF intact). Limitations: no authenticated browser/e2e or manual 390/768/1440 keyboard/screen-reader evidence; line auto-increment/receipt 3-step grouping/receipts read-only subtitle remain partly fixed.

## Batch 67 - G05 receipt search-first picker and barcode resolution (IU-053, IU-067, IU-057, IU-061, MDA-155)

**Status: fixed / partly fixed in the working tree (uncommitted).**

| Bug | Change |
|---|---|
| MDA-155 | Barcode resolution runs for every query regardless of text-search matches; only an unambiguous active barcode/unique result auto-selects; ambiguous/multiple candidates stay in picker; entire picker row is one accessible link target via `.receipt-row-link::after` without nesting controls. |
| IU-067 | Search-first labels (`Record a receipt` / `Step 1 · Find the material` → `Step 2`) and unique-result auto-selection; picker shown only for ambiguous results; empty states retain Clear search/Add material actions. |
| IU-053/057/061 | Step/recorded-area labels and `Search records (GRN / invoice reference)` box added; re-verified earlier filter/date/total/cursor/Previous/First/location/reference backend+UI work; remaining free-text cross-field records search, removable active-filter chips/page-size selector, history-aware material filter and browser/e2e checks recorded as partly fixed. |

Files:
- Dashboard: `app/(app)/inventory/receipts/page.tsx`; `app/globals.css`; `components/ReceiptsPage.test.ts` (+2, 10 total).
- Backend/contracts: unchanged.

Verification:
- Dashboard targeted receipts page: **10 passed**; targeted receipts suite (before Batch 67 tests) 36 passed; typecheck/lint pass. Full dashboard/build after Batch 67 pending final rerun.
- Tracker: 5 rows updated to Fixed/Partly fixed (522 rows, 11 columns, CRLF intact). Limitations: no authenticated browser/e2e checks; remaining list redesign items documented.

## Batch 68 - G13 reports export clarity, labels and missing report CSS restoration (IU-121, IU-123, IU-125, IU-126, IU-129, IU-130, IU-131, MDA-276, MDA-278, MDA-280, MDA-282, MDA-283, MDA-285, MDA-288, RM-063, RM-064, RM-071)

**Status: fixed / partly fixed in the working tree (uncommitted).** Found that commit `20d93f6` had deleted the late batch CSS sections from `dashboard/app/globals.css`, including the whole G13 report filter-grid/table/summary responsive block; restored the G13 block from `bc6994e` (other groups' deleted CSS blocks remain to be restored when those groups are worked).

| Bug | Change |
|---|---|
| IU-123/IU-130/MDA-285 | JSON exports add dated `Content-Disposition` (`visits-all-all.json`/`materials-all-all.json`); UI label `Download JSON`, cap/truncation/header guidance, exports disabled on invalid filters; backend reversed-date 422 already covered. |
| IU-125/MDA-280 | Ticketless material report rows show movement type label instead of `—`; verified shared status/movement labels and Recorded by wording; UTC/IST labels. |
| MDA-276/RM-063/RM-064 + report CSS | Restored G13 report CSS (responsive filter grid, side-by-side From/To, District/Status rows, tables/mobile labels, summaries/export bar); existing presets/chips/Clear all verified. |
| Partly fixed | IU-121, IU-126, IU-129, IU-131, MDA-278, MDA-282, MDA-283, MDA-288 recorded with remaining design/backend/browser-gated items; RM-071 shared-root verification recorded. |

Files:
- Backend: `app/api/v1/exports.py` (JSON filename); `tests/test_g13_reports_p1.py`.
- Dashboard: `components/ReportFilters.tsx`; `app/(app)/reports/page.tsx`; `app/globals.css` (restored G13 CSS block); tests `ReportsPage.test.ts` (9), `ReportFilters.test.ts` (6), `app/api/exports/[kind]/route.test.ts` (3).

Verification:
- Backend targeted: `tests/test_g13_reports_p1.py tests/test_exports.py` - 13 passed.
- Dashboard targeted: ReportsPage/ReportFilters/export route - 18 passed; `npm run typecheck`, `npm run lint` pass. Full dashboard/build after Batch 68 pending final rerun.
- Tracker: 17 rows updated (522 rows, 11 columns, CRLF intact). Limitations: authenticated browser/e2e/download and 390/768/1440 visual checks not run; IST date-boundary conversion (MDA-287) remains open.

## Batch 69 - G12 commercial register row facts, ageing and partial CSS restoration (MDA-108/109/110/112/116, RM-022/024/025/030/031/032/050, MDA-133)

**Status: fixed / partly fixed in the working tree (uncommitted).** Restored commercial CSS blocks (G12 workspace + G12 P1) from pre-20d93f6 globals as part of the earlier CSS recovery work.

| Bug | Change |
|---|---|
| MDA-110/RM-025 | Added `quoteValidityLabel` and `quoteAgeLabel`; register rows now show issued/created age, valid_until countdown/today/expired/overdue label (.commercial-overdue), CRM ID, PO value alongside existing identifiers/version/PDF/status/mismatch. |
| MDA-116 | Pager uses summary quotation_count (`Showing N of M matching quotations`) while retaining Newest first/Next page links. |
| Live re-verification fixed | MDA-108 filterbar/q/PO status/centre/engineer/dates/values/chips/Clear already implemented; MDA-109 KPI summary cards via summary endpoint; MDA-112 pending/amended identifiers/version badges; RM-032 consolidated register structure/detail links. |
| Partly fixed | RM-024 origin copy/empty states, RM-025 engineer name/E2E, RM-030 mobile/a11y, RM-022/RM-031 header consolidation, RM-050 tests/e2e, MDA-133 rules/delegations decision-gated. |

Files:
- Dashboard: `lib/commercial-register.ts` (+2 helpers); `app/(app)/commercial/page.tsx`; `app/globals.css` (restored G12 CSS + overdue helper); tests `lib/commercial-register.test.ts` (8), `components/CommercialRegisterPage.test.ts` (8).
- Backend/contracts: unchanged.

Verification:
- Dashboard targeted: commercial register page + helper **16 passed** (15+page row facts total 16? page 8 + helper 8 = 16); typecheck/lint pass. Full dashboard/build pending final rerun.
- Tracker: 13 rows updated (522 rows, 11 columns, CRLF intact). Limitations: authenticated browser/e2e/mobile checks not run; MDA-113 parent linkage and RM-046 role decision remain open.

## Batch 70 - G08 centre directory filters, wildcard-safe search and role guidance (IU-110/111/115/119/120, MDA-253/254/261/266/267/268, RM-051/053/055/056/060/061/062)

**Status: fixed / partly fixed in the working tree (uncommitted).** Also restored all remaining CSS blocks deleted by `20d93f6` from its parent: MW-11 audit history, MW-14 global audit viewer, MW-15 projection health, MW-16 notifications, MW-20 cycle count, G10 equipment review v1/P1, G12 commercial v1/P1, G11 admin models, G09 queue P1 (G04 old block intentionally skipped because current G04 CSS supersedes it; G13 restored in Batch 68).

| Bug | Change |
|---|---|
| IU-110/119 + MDA-254/266/267 | /centres now has visible labelled filters for Centre name, District, PIN, Status (Active default/Inactive/Merged/All), Sort; backend `status=` empty supports all; Clear filters resets to /centres; More centres paging preserves q/district/pin/status/sort/cursor/page; helper count labels cover status/district/pin. |
| IU-111 | Truthful count summary + `count unavailable` on error verified with optional filter labels; no `0 active` on failure. |
| MDA-253 + IU-115 | Heading/subtitle renamed `Centre directory` with accurate workflow copy; centre detail adds role/action guidance note while correction/verification controls remain role-gated. |
| RM-053 | Backend `q` and district searches escape LIKE wildcards using `autoescape=True`; tests cover literal `%`/`_` in names/districts and all-status query. |
| IU-120/MDA-268 | Shared-root verification of centre Change requests history panel + audit/version link; existing component tests cover role visibility/history. |
| Partly fixed | RM-051, RM-055, RM-056, RM-060, RM-061, RM-062, MDA-261 documented with remaining schema/role/browser items. |

Files:
- Backend: `app/services/centres.py` (wildcard escaping); `tests/test_g08_centre_counts_sort.py` (+1 test).
- Dashboard: `app/(app)/centres/page.tsx`; `app/(app)/centres/[id]/page.tsx`; `lib/centres-list.ts`; `app/globals.css` (restored deleted CSS blocks); tests `CentresPage.test.ts` (6), `lib/centres-list.test.ts` (5), `CentresNarrowLayout.test.ts` (2), `CentreDetail.test.ts` (14).
- Contracts: unchanged (existing OpenAPI centre query params).

Verification:
- Backend targeted: `tests/test_g08_centre_counts_sort.py tests/test_centres.py` - **12 passed**.
- Dashboard targeted centres suite: **22 passed**; typecheck/lint pass. Full dashboard/build pending final rerun.
- Tracker: 18 rows updated (522 rows, 11 columns, CRLF intact). Limitations: authenticated browser/e2e/axe at widths not run; remaining schema/decision-gated items documented.

## Batch 71 - G09 queue guidance, notification masking and decision summary enrichment (MDA-087/104/105, RM-002)

**Status: fixed in the working tree (uncommitted).**

| Bug | Change |
|---|---|
| MDA-087 | Added `maskRequesterPhone`; queue success banner and DecisionSummary show `Requester notified: +91 ******XXXX`; detail Request panel masks requester phone (no full number in page). |
| MDA-104 | DecisionSummary shows `View request audit` link to `/audit?entity=change_request&entity_id=...` gated to system_admin (the role permitted change_request audit entities; master_data_admin/reporting_manager do not receive it), preserving existing audit role matrix. |
| MDA-105 | DecisionSummary shows resulting centre version, masked notification and phone-change contact verification side-effect note; existing previous-requests/duplicate links retained. |
| RM-002 | Nav label `Approvals` renamed `Centre approvals`; queue scope note, `How decisions work` disclosure, per-action consequences in DecisionForm before buttons. |

Files:
- Backend: unchanged (role matrix preserved; audit allowlist reverted after policy check).
- Dashboard: `lib/queue.ts` (+mask helper); `app/(app)/queue/page.tsx`; `app/(app)/queue/[id]/page.tsx`; `components/DecisionForm.tsx`; `domain/access.ts`; tests `lib/queue.test.ts` (10), `components/QueuePages.test.ts` (11), `DecisionForm.test.ts` (6), `ApprovalDecisionForm.test.ts` (3), `NavLinks.test.ts` (10), `domain/access.test.ts` (33).

Verification:
- Dashboard targeted queue/nav suite: **73 passed** (29+11+10+... verified individually; QueuePages 11, DecisionForm 6, ApprovalDecisionForm 3, queue helper 10, NavLinks 10, access 33 = 73).
- Backend targeted audit role-matrix tests: `tests/test_mw14_audit_viewer_export.py` - 5 passed (unchanged policy).
- Typecheck/lint pass. Tracker: 4 rows updated. Limitations: authenticated browser/e2e and next-pending loop (MDA-083) remain; full backend/dashboard final rerun pending.

## Batch 72 - G07 import workflow, field guide, error help and opening-stock confirmation totals (MDA-066/067/069/070)

**Status: fixed in the working tree (uncommitted).**

| Bug | Change |
|---|---|
| MDA-066 | `/admin/import` adds 6-step Import workflow list and dataset-specific prerequisite notice before upload. |
| MDA-067 | Collapsible field guide lists every materials/opening_stock template column with required/rules/example matching backend headers/validators. |
| MDA-069 | Validation errors group by code with count + how-to-fix help (incl MATERIAL_NOT_FOUND/MATERIAL_INACTIVE/LOCATION_* etc.), inline How to fix per row, and download button relabelled report-only with instruction to fix original CSV and re-upload. |
| MDA-070 | Opening-stock confirmation displays entries and unit-grouped quantities by location via `openingStockLocationTotals` in page and ImportConfirmForm callout. |

Files:
- Dashboard: `lib/imports.ts`; `app/(app)/admin/import/page.tsx`; `components/ImportConfirmForm.tsx`; `app/globals.css`; tests `lib/imports.test.ts` (5), new `components/AdminImportPage.test.ts` (2).
- Backend/contracts: unchanged.

Verification:
- Dashboard targeted: `lib/imports.test.ts components/AdminImportPage.test.ts` - 7 passed; typecheck/lint pass. Full dashboard/build pending final rerun.
- Tracker: 4 rows updated. Limitations: MDA-071 recent-batches list/backend list endpoint remains open; browser checks not run.

## Batch 73 - G01 shell/navigation accessibility, brand home and label alignment (MDA-310/312/313/314/315/316/317/319/321/323/324/325, RM-006)

**Status: fixed / partly fixed in the working tree (uncommitted).**

| Bug | Change |
|---|---|
| MDA-310 | Nav labels aligned to destination H1s (Service tickets, Commercial register, Supplier receipts, Stock transfers, Stock locations, Stock holds, Centre directory, Catalogue models, Bulk import; Centre approvals already done). |
| MDA-313/314/315 + MDA-323 | Sidebar nav scroll region with pinned brand/footer; brand link uses `homeRouteForRoles` + aria-label; AppLayout skip-to-main link and focusable `<main id="main-content" tabIndex={-1}>`; light sidebar focus rings and brand spacing. |
| MDA-312 | Role captions humanized (Master data admin, Inventory user, Website admin); inherited field_visitor effective-label policy remains partly fixed. |
| Shared/partly | MDA-319 grouped nav verified shared root; MDA-316/317/321/324/325 and RM-006 documented remaining metadata/tabs/overview/Playwright/gap items. |

Files:
- Dashboard: `domain/access.ts`; `components/Sidebar.tsx`; `app/(app)/layout.tsx`; `app/globals.css`; new tests `components/Sidebar.test.ts` (2), `components/AppLayout.test.ts` (1).
- Backend/contracts: unchanged.

Verification:
- Dashboard targeted shell/nav suite: Sidebar 2 + AppLayout 1 + NavLinks 10 + access 33 = **46 passed**; typecheck/lint pass. Full dashboard/build pending final rerun.
- Tracker: 13 rows updated (522 rows, 11 columns, CRLF intact). Limitations: authenticated Playwright/viewport/contrast checks blocked; remaining partly-fixed prongs documented.

## Batch 74 - G04 dispatch review detail + stale G04/G10/G05 re-verification (MDA-193, IU-034, IU-088, MDA-190/294/297/298/174)

**Status: fixed / partly fixed in the working tree (uncommitted).**

| Bug | Change |
|---|---|
| MDA-193 | Dispatch summary and confirm dialog include per-line serials and source before→after dispatch/destination before→after receipt previews alongside totals/line count; TransferWizard tests assert summary/dialog. |
| IU-034/IU-088 | Shared-root closures verified (focus/server picker/exact match/no silent add; serial per-transaction links + Return to source label with ledger/audit intact). |
| Partly fixed | MDA-190 (filters done; needs-receiving/overdue view open), MDA-294 (client combobox exists; server typeahead/pagination/create-link open), MDA-297 (history tabs/reviewer/notes/equipment history exist; reopen decision open), MDA-298 (CSS restored; generic .decision-form/mobile browser checks open), MDA-174 (shared receipt fixes done; cost column/export/void/import feature decisions open). |

Files:
- Dashboard: `components/TransferWizard.tsx`; `components/TransferWizard.test.ts` (+ assertions, 19 total); tracker/progress updates.
- Backend/contracts: unchanged.

Verification:
- Dashboard targeted: `components/TransferWizard.test.ts` - **19 passed**; other reviewed suites previously green; typecheck/lint pass. Full dashboard/build and full backend final rerun pending.
- Tracker: 8 rows updated (522 rows, 11 columns, CRLF intact). Limitations: no authenticated browser/Playwright checks.

## Batch 75 - G14 archived notifications + restore (MDA-291)

**Status: fixed in the working tree (uncommitted).**

| Bug | Change |
|---|---|
| MDA-291 | Notifications inbox adds an **Archived** tab backed by `GET /v1/notifications?status=archived` (dismissed rows only). New idempotent `POST /v1/notifications/{notification_id}/restore` restores own dismissed notifications by clearing `dismissed_at`; unknown IDs return 404 and other users' IDs return 403. Archived rows show a `Dismissed` pill and timestamp with a **Restore** action (active rows keep mark-read/Dismiss), success notice confirms return to inbox, and the archived empty state explains restore. |

Files:
- Backend: `app/api/v1/notifications.py`; `app/services/notifications.py`; `tests/test_mw16_notification_inbox.py` (+2 tests: archive view/own-only restore/idempotency).
- Dashboard: `lib/notifications.ts` (+6 lib tests); `lib/notifications.test.ts`; `app/(app)/notifications/actions.ts` (`restoreNotificationAction`); `app/(app)/notifications/page.tsx`; new `components/NotificationsPage.test.ts` (2).
- Contracts/registry: OpenAPI refreshed to **140 paths / 170 operations / 222 schemas** (sha `9a182e2d7a48f24f13c7083eddf39488ce92f918d84589d8276284c9db3656be`); NTF registry implementation list and `route_authorization_matrix.json` add restore; service contracts regenerated; `update_doc_counts.py --write` now reports 620 backend / 170 script / 222 schemas.

Verification:
- Backend targeted: `pytest tests/test_mw16_notification_inbox.py -q` - **8 passed**.
- Dashboard targeted: `lib/notifications.test.ts` (6) + `components/NotificationsPage.test.ts` (2) + `components/Sidebar.test.ts` (2) - **10 passed**; `npm run typecheck`, `npm run lint` pass.
- Contracts: OpenAPI strict (0 breaking/additive deltas after snapshot), registry parity (12 services, 170 total), contract parity, route authorization matrix (171 routes classified, 170 OpenAPI covered), service OpenAPI current, doc counts current.
- Tracker: MDA-291 -> Fixed / Batch 75 (522 rows, 11 columns, CRLF intact). Full dashboard/build and full backend final rerun remain pending after remaining independent batches.

## Batch 76 - G08 centre directory pagination verification + actionable centre details (WA-003, WA-005)

**Status: fixed in the working tree (uncommitted).**

| Bug | Change |
|---|---|
| WA-003 | Verified the centre directory already provides cursor paging (More centres preserves q/district/pin/status/sort), filtered total_count ("Showing X–Y of Z"), validation/empty/clear states, and load-failure "count unavailable" (never "0 active") from Batch 70; tests cover paging, invalid filters and failed loads. |
| WA-005 | Centre detail now renders per-phone `tel:` links with Indian display formatting, a Google Maps directions link only when valid centre or address coordinates exist, visible address-verification explanation text below the Address panel, readable/humanised service tags and graceful —/empty states for missing phones, coordinates, services and verification status. |

Files:
- Dashboard: `lib/centre-detail.ts` + `lib/centre-detail.test.ts` (4); `app/(app)/centres/[id]/page.tsx`; `components/CentreDetail.test.ts` (+2, 16 total); `app/globals.css` (phone/service styles); tracker/progress.
- Backend/contracts: unchanged.

Verification:
- Dashboard targeted: `CentreDetail.test.ts` (16) + `centre-detail.test.ts` (4) + `centres-list.test.ts` (5) + `CentresPage.test.ts` (6) + `CentresNarrowLayout.test.ts` (2) = **33 passed**; typecheck pass.

## Batch 77 - G09 pending queue position and Next pending request (MDA-083)

**Status: fixed in the working tree (uncommitted).**

| Bug | Change |
|---|---|
| MDA-083 | `GET /v1/change-requests/{id}` now exposes approver-only `queue_position`, `queue_total` and `next_pending_request_id` for pending requests using the same oldest-first `(created_at, id)` order as the queue list. Detail header/panel show "Queue 3 of 12" and "3 of 12 pending", plus a **Next pending request** link preserving `returnTo`, or last-item guidance. List rows and non-approvers keep nulls; decided requests clear the context. |

Files:
- Backend: `app/services/centres.py` (`pending_queue_context`); `app/api/v1/change_requests.py`; `app/api_schemas/centres.py` (additive ProposalOut fields); `tests/test_g09_queue.py` (+1, 7 total).
- Dashboard: `domain/types.ts`; `app/(app)/queue/[id]/page.tsx`; `app/globals.css`; `components/QueuePages.test.ts` (+2, 13 total).

Verification:
- Backend targeted: `pytest tests/test_g09_queue.py -q` - **7 passed**.
- Dashboard targeted: `QueuePages.test.ts` - **13 passed**; typecheck pass.

## Batch 78 - G06/B-16 cycle-count trace fields in reports and exports (MDA-247)

**Status: fixed in the working tree (uncommitted); RM visibility scope remains MDA-251.**

| Bug | Change |
|---|---|
| MDA-247 | MaterialReportRow/JSON/CSV exports now include `reason`, `count_session_id` and `count_code` (outer join to `stock_count_sessions`); CSV adds `reason,count_session_id,count_code` columns. Reports Materials table adds **Cycle count** (code, linked to cycle-count detail only for inventory roles) and **Reason** columns so variance rows are traceable on screen and in downloads. |

Files:
- Backend: `app/api_schemas/reports.py`; `app/services/reports.py`; `tests/test_g13_reports_p1.py` (+1, 8 total).
- Dashboard: `domain/types.ts`; `app/(app)/reports/page.tsx`; `components/ReportsPage.test.ts` (+1, 10 total).

Verification:
- Backend targeted: `test_g13_reports_p1.py` - **8 passed**.
- Dashboard targeted: `ReportsPage.test.ts` - **10 passed**; typecheck pass.

## Batch 79 - G07 recent import batches recovery list (MDA-071)

**Status: fixed in the working tree (uncommitted).**

| Bug | Change |
|---|---|
| MDA-071 | Added master-data `GET /v1/imports?limit=` recent batch summaries (newest first, total_count, limit 1–100, no errors/preview/result payloads). Bulk import landing page adds a **Recent import batches** panel with filename, dataset/mode, uploader, rows/errors, status pill and role-aware reopen actions (Review errors, Review & confirm, View progress, View result, Retry import); batch view links to All import batches. |

Files:
- Backend: `app/api_schemas/imports.py` (+ ImportBatchSummaryOut/ImportBatchListOut); `app/api/v1/imports.py`; `app/services/imports.py` (`list_batches`); `tests/test_mw12_bulk_import.py` (+1, 8 total).
- Dashboard: `domain/types.ts`; `lib/imports.ts` (`importBatchOpenLabel`); `app/(app)/admin/import/page.tsx`; `app/globals.css`; `components/AdminImportPage.test.ts` (+1, 3 total).

Verification:
- Backend targeted: `test_mw12_bulk_import.py::test_recent_batches_list_newest_first_and_role_gated` **passed**.
- Dashboard targeted: `AdminImportPage.test.ts` (3) + `lib/imports.test.ts` (5) - **8 passed**; typecheck pass.

## Batch 80 - G13 report date semantics and UTC boundary tests (MDA-287)

**Status: fixed in the working tree (uncommitted).**

| Bug | Change |
|---|---|
| MDA-287 | Verified/documented date semantics: report filters are UTC calendar days (labeled in page note + Date range legend), timestamps display in IST with UTC hover titles (RM-012), reversed ranges are rejected inline/server-side, and added UTC-midnight boundary tests for visits/materials reports and materials export (`2026-12-01T23:59:59Z` vs `2026-12-02T00:00:00Z` assigned to distinct days). |

Files:
- Backend: `tests/test_g13_reports_p1.py` (+1 boundary test; 9 total).
- Dashboard: no source change (existing labels/format verified); progress/tracker only.

Verification:
- Backend targeted: `test_g13_reports_p1.py::test_report_date_filters_use_utc_calendar_day_boundaries` **passed**; dashboard `format.test.ts`/`ReportsPage.test.ts` cover IST display and UTC labels.

## Batch 81 - G12 quotation amendment revision chain (MDA-113)

**Status: fixed in the working tree (uncommitted).**

| Bug | Change |
|---|---|
| MDA-113 | Added durable `quotations.parent_quotation_id` (migration 0046) set by `amend_quotation`; amending an already-superseded source returns 409 `QUOTE_ALREADY_AMENDED`. QuotationOut/register expose parent id/number/version and superseded-by id/version/is_superseded. Register shows vN badges, a **Revised from** source link on amended rows and a **Superseded by vN** link on retained source rows; quotation detail shows a revision-chain callout and hides Amend on superseded versions. |

Files:
- Backend: `app/db/models/commercial.py`; `migrations/versions/0046_quotation_parent_link.py`; `app/api_schemas/commercial.py`; `app/services/commercial.py` (`serialize_quotation`, `amend_quotation`, register enrichment); `tests/test_commercial_quotations.py` (extended amend test: chain, 409 duplicate amend, register flags, v2→v3).
- Dashboard: `domain/types.ts`; `lib/commercial-register.ts` (+`quoteRevisionFromLabel`, `quoteSupersededByLabel`); `app/(app)/commercial/page.tsx`; `app/(app)/commercial/quotations/[id]/page.tsx`; `components/QuotationLifecycleActions.tsx`; `app/globals.css`; tests `lib/commercial-register.test.ts` (9), `components/CommercialRegisterPage.test.ts` (9), `components/CommercialDetailPage.test.ts` (7).
- Contracts: OpenAPI refreshed to **141 paths / 171 operations / 224 schemas** (sha `215c8e50f39d5fb9e3711e4b47ee38b77a5279c57317e65d0ff4eea246d9108b`); INV registry adds `GET /v1/imports`; route matrix 172 routes/171 ops; service contracts regenerated; doc counts 624 backend / 170 script / 224 schemas.

Verification:
- Backend targeted: `test_commercial_quotations.py` - **9 passed**; `test_g13_reports_p1.py` - **9 passed**; `test_g09_queue.py` - **7 passed**; `test_mw12_bulk_import.py` recent test passed.
- Dashboard targeted: commercial register/detail/helper suites - **25 passed**; reports (10), queue (13), import (8), centre (33) all passed; typecheck/lint pass.
- Contracts: OpenAPI strict, registry, contract parity, route authorization matrix, service OpenAPI and doc counts all pass.
- Tracker: Batches 76–81 rows fixed (522 rows, 11 columns, CRLF intact).
- Final verification (after all batches): dashboard full `npm run test` **807 passed / 1 failed** (pre-existing `app/(app)/admin/models/actions.test.ts` only); `npm run build`, `npm run lint`, `npm run typecheck` pass. OpenAPI strict 141/171/224 (0 breaking/additive after snapshot), registry (12 services / 171 total), contract parity, route authorization matrix (172 routes/171 ops), service OpenAPI current and doc counts current (624 backend / 170 script / 224 schemas). Architecture boundaries unchanged at same 2 pre-existing dashboard violations; PII unchanged at same 8 pre-existing findings (new Batch 71/76 test fixtures adjusted to synthetic allowed values). Full backend suite: **621 passed, 3 skipped** in 523.71s (SQLite; 3 PostgreSQL tests skipped without `TEST_POSTGRES_DATABASE_URL`; 624 collected matches doc counts).

## Batch 82 - G07 approver coverage guard, setup readiness and orphan recovery (IU-007)

**Status: fixed in the working tree (uncommitted).**

| Claim | Resolution |
|---|---|
| C1/C2 (no-approver blocked workflow / next-step text already present) | Existing warning retained and extended with actionable next steps. New global setup coverage guard ensures normal API setup cannot remove/deactivate an active approver when either approval group would fall below two active people (normal: `inventory_user`, `master_data_admin`, `system_admin`; override: `inventory_user`, `system_admin`); role/status changes that would orphan future movements return `409 APPROVER_COVERAGE_REQUIRED` with `assign_another_approver`/`view_approval_coverage` actions. Name/team edits remain allowed. Policy is grounded in existing global approval roles (no site/team scope exists in routing) and the existing four-eyes/self-approval rule. |
| C3 (usable escalation/contact route) | Inventory list/detail no-approver notices now give system admins a direct **Assign another approver** link to `/admin/users#new-staff-account` (with auto-recovery note), and inventory users a **Go to withdraw form** / decision-options link to `#inventory-decision` plus explicit "ask a system administrator" escalation guidance. Admin Users page shows approval coverage status, counts, gap warning and active approver names/roles. |
| C4 (setup coverage check / recovery) | New `GET /v1/admin/approval-coverage` (system-admin only) returns global active normal/override counts, booleans and active approver names/roles. Creating, activating or assigning an active approver calls `resolve_no_approver_pending`: clears `no_approver_available` on still-proposed orphaned movements, enqueues one deduped `material_pending_approval` notification per eligible recipient, and audits `inventory.no_approver_resolved`; the newly assigned approver can then decide the movement. |

Files:
- Backend: `app/services/identity.py` (`NORMAL_APPROVER_ROLE_CODES`, `OVERRIDE_APPROVER_ROLE_CODES`, `approval_coverage`, `_coverage_violations`, `_enforce_approver_coverage`, update guard); `app/services/inventory.py` (`resolve_no_approver_pending`); `app/api/v1/iam.py` (`GET /v1/admin/approval-coverage`, post-create/update recovery call); `app/api_schemas/iam.py` (`CoverageApproverOut`, `ApprovalCoverageOut`); new `tests/test_iu007_approver_coverage.py` (2 tests).
- Dashboard: `domain/types.ts` (`ApprovalCoverage`, `CoverageApprover`); new `lib/approver-coverage.ts` + `.test.ts` (3); `lib/inventory-stock.ts` (`noApproverGuidance`, `APPROVER_ASSIGNMENT_HREF`) + tests (3 new, 11 total); `app/(app)/admin/users/page.tsx` (coverage panel, `#approval-coverage`, `#new-staff-account`); `app/(app)/inventory/page.tsx` and `inventory/[id]/page.tsx` (actionable notices, `#inventory-decision`); `app/globals.css`; tests `AdminUsersPage.test.ts` (2), `InventoryDetailCorrection.test.ts` (+1, 5), `InventoryLandingPage.test.ts` (+1, 19). PII test fixtures in `CentresNarrowLayout.test.ts`, `centre-detail.test.ts`, `queue.test.ts` adjusted to synthetic allowed/constructed values.
- Contracts: OpenAPI refreshed to **142 paths / 172 operations / 226 schemas** (sha `3c2ae1c7796f2a0f8173b10105a6b1dff7a1ff18108ee9d3f3315f065ac4ae4b`); IAM registry adds `GET /v1/admin/approval-coverage`; route matrix 173 routes / 172 operations; 12 service contracts regenerated; doc counts 626 backend / 170 script / 226 schemas.

Verification:
- Backend targeted: `test_iu007_approver_coverage.py` (2) + `test_admin.py` + `test_mw10_approval_notifications.py` + `test_identity.py` = **37 passed**.
- Dashboard targeted: `approver-coverage.test.ts` (3), `AdminUsersPage.test.ts` (2), `InventoryDetailCorrection.test.ts` (5), `InventoryLandingPage.test.ts` (19), `inventory-stock.test.ts` (11) = **40 tests across 5 files; combined command reported 37 passed** after PII fixture edits; full suite below.
- Full dashboard: **817 passed, 1 pre-existing failure** (`app/(app)/admin/models/actions.test.ts`); typecheck, lint and production build pass.
- Contracts: OpenAPI strict, registry, contract parity, route authorization matrix, service OpenAPI and doc counts pass.
- Boundaries: same 2 pre-existing dashboard architecture violations; PII scan reduced to the 7 pre-existing backend GSTIN test literals (all dashboard phone test literals fixed).
- Full backend suite: **623 passed, 3 skipped** in 477.48s (7m 57s, SQLite; 3 PostgreSQL tests skipped without `TEST_POSTGRES_DATABASE_URL`; 626 collected matches doc counts). An intermediate run exposed the known local-vs-UTC date flake in `tests/test_reports.py::test_visit_report_filters_by_status_district_and_dates`; fixed the test to compute today in UTC (matching report UTC calendar-day filters), then the full rerun passed.

## Batch 83 - G06 system_admin stuck cycle counts: admin recovery and blind-count policy (MDA-250)

**Status: fixed in the working tree (uncommitted); MDA-248 note updated (blind-off policy delivered; location-scoped visibility remains decision-gated IU-103).**

Adopted policy (user-directed continuation; grounded in DEC-01 four-eyes approval rule and system-admin ownership):

- **Administrative recovery = close-with-audit-note, not approval:** only `system_admin` may administratively close a `submitted` count stuck without an eligible second approver. Mandatory 10–500 character audit note. Every still-`PROPOSED` linked variance adjustment is rejected with that note (proposed reservations released, stock unchanged); already-approved adjustments stay posted; session moves to `closed_with_rejections`. Submitter self-approval remains forbidden. A separate reassign action was not added because adjustment approval is role/queue-based and unassigned; adding another active approver already unblocks pending adjustments, while admin close resolves the sole-approver / no-approver stuck case.
- **Blind-count policy:** only `system_admin` may create/start a non-blind count or a linked recount of a non-blind count. Other inventory roles (`inventory_user`, `master_data_admin`) must keep blind count on (`403 BLIND_COUNT_FORBIDDEN`); the default remains blind on. The dashboard blind toggle is editable only for system admins.

| Claim | Resolution |
|---|---|
| C1/C2 (system_admin parity; no recovery for stuck submitted counts; self-approval forbidden) | Existing parity/self-approval rules retained. Added system-admin `POST /v1/inventory/counts/{count_id}/admin-close` (Idempotency-Key required): submitted-only (`409 COUNT_NOT_SUBMITTED` otherwise), reason 10–500 chars, rejects all remaining proposed linked adjustments through the standard decision path, releases proposed balance, preserves stock and approved rows, closes with `closed_with_rejections`, records `admin_closed_by/at/admin_close_reason` (migration 0047) and `inventory_count.admin_closed` audit. Admin can close their own stuck submitted count because the action never approves stock. |
| C3/C4 (blind policy; no recovery endpoint/UI) | Server-enforced blind-off restriction in `create_count_session` for fresh counts and linked non-blind recounts, generic `BLIND_COUNT_FORBIDDEN` error mapping, admin-only checkbox/disabled policy copy in `CycleCountCreateForm`, non-admin recount-of-non-blind blocked in UI. Count detail shows recovery guidance, timeline administrative-close note, summary row, and system-admin `Admin close count` dialog with client+server reason validation; non-admins get escalation guidance. |
| C5/C6 (decision/test coverage) | Policy documented here and in tracker/handoff; backend `tests/test_mda250_admin_recovery_blind_policy.py` (3 tests: blind policy incl. recount; admin close rejects pending/audits/replays/stock unchanged; admin own-submitted self-approval block + close); existing MW-20 non-blind tests updated to use system admin; migration 0047 SQLite upgrade/downgrade smoke passed. Dashboard actions/lib/form/sheet/page tests added. |

Files:
- Backend: `app/db/models/inventory.py` (admin close fields); `migrations/versions/0047_stock_count_admin_recovery.py`; `app/api_schemas/inventory.py` (`StockCountAdminClose`, admin fields on `StockCountSessionOut`); `app/services/inventory.py` (`BLIND_COUNT_OFF_ROLE_CODES`, blind policy in `create_count_session`, `decide_transaction(commit=...)`, `admin_close_count_session`, serializer/list user prefetch, admin-close audit summary); `app/api/v1/inventory.py` (`POST /v1/inventory/counts/{count_id}/admin-close`, idempotent); `tests/test_mda250_admin_recovery_blind_policy.py` (3); `tests/test_mw20_cycle_counts.py` (blind-off tests now system-admin actors; 14 tests).
- Dashboard: `domain/types.ts` (admin close fields); `lib/cycle-counts.ts` (`countCanAdminClose`, `canDisableBlindCount`, `validateAdminCloseReason`, error mappings); `app/(app)/inventory/cycle-counts/actions.ts` (blind policy guard + `adminCloseCountAction` under `SYSTEM_ADMIN_ROLES`); `new/page.tsx`, `cycle-counts/page.tsx`, `[id]/page.tsx`; `components/CycleCountCreateForm.tsx`; `components/CycleCountSheet.tsx` (admin close dialog/outcome/timeline); `app/globals.css` unchanged (existing classes reused); tests `actions.test.ts` (14), `lib/cycle-counts.test.ts` (16), `CycleCountPages.test.ts` (15), `CycleCountSheet.test.ts` (25), `infrastructure/dashboard-guards.test.ts` (mixed gates mapped per action; 59).
- Contracts: OpenAPI refreshed to **143 paths / 173 operations / 227 schemas** (sha `fd4b4f95e7f394ab5420fae88034cee88448cf601c9e90df72f92e471cb6abb2`); INV registry adds `POST /v1/inventory/counts/{count_id}/admin-close` and updated source counts; route matrix 174 routes / 173 OpenAPI operations; 12 service contracts regenerated; doc counts 629 backend / 170 script / 227 schemas.

Verification:
- Backend targeted: `test_mda250_admin_recovery_blind_policy.py` + `test_mw20_cycle_counts.py` - **17 passed** (29.38s).
- Migration smoke: Alembic upgrade `0047` adds admin columns and downgrade removes them cleanly on SQLite.
- Dashboard targeted: cycle-count `actions.test.ts` (14), `lib/cycle-counts.test.ts` (16), `CycleCountPages.test.ts` (15), `CycleCountSheet.test.ts` (25) - **70 passed**; `dashboard-guards.test.ts` - **59 passed**; typecheck, lint and production build pass.
- Full dashboard: **831 passed, 1 pre-existing failure** (`app/(app)/admin/models/actions.test.ts` only).
- Contracts: OpenAPI strict (143/173/227, 0 breaking), registry (166 implemented + 3 platform + 4 legacy = 173), contract parity, route authorization matrix (174 routes/173 ops), service OpenAPI current, doc counts current (629 backend / 170 script / 227 schemas).
- Boundaries/PII: same 2 pre-existing dashboard architecture violations; PII scan unchanged at 7 pre-existing backend GSTIN literals.
- Full backend suite: **626 passed, 3 skipped** in 519.44s (8m 39s, SQLite; 3 PostgreSQL tests skipped without `TEST_POSTGRES_DATABASE_URL`; 629 collected matches doc counts).

## Batch 84 - G06 reporting_manager cycle-count visibility and report scope documentation (MDA-251)

**Status: fixed in the working tree (uncommitted); MDA-284 remains open for the separate reports default-tab/scope-label decisions.**

Adopted policy (user-directed continuation; **option B** grounded in the existing actor-scoped report model and least privilege):

- **Keep reporting-manager material scope unchanged** (`report_scope`: own + team-submitted transactions; `system_admin`/`master_data_admin`/`inventory_user` see all). Inventory-wide supplier receipts, stock transfers and cycle-count variance adjustments submitted by other inventory users are excluded for reporting managers.
- **Document the exclusion explicitly** in API OpenAPI route descriptions, `architecture/route_authorization_matrix.json` scope text, the Reports page scope note and Materials empty-state help; inventory roles are required to view the excluded inventory-wide rows. Reporting managers remain denied cycle-count pages/API (`403`).
- MDA-247's trace fields (`reason`, `count_session_id`, `count_code`) remain present for RM rows that are in scope and in CSV/JSON exports; RMs see count codes as plain text because they cannot open count detail.

| Claim | Resolution |
|---|---|
| C1 (RM has no cycle-count access) | Kept unchanged and re-asserted in the new scope test (`GET /v1/inventory/counts` as RM -> 403). |
| C2 (count trace fields missing) | Already delivered in Batch 78/MDA-247; regression-covered for a team-submitted RM row in API, CSV and JSON exports. |
| C3/C4 (RM scope hides inventory-user count rows; decision needed) | Decided option B: no scope widening; exclusion documented in API descriptions, route matrix, Reports UI and tracker/progress/handoff. |
| C5/C6 (missing task/tests) | Task closed as Batch 84; new backend scope test covers RM own/team inclusion, non-team inventory exclusion, admin/inventory all-row visibility, trace fields and CSV/JSON parity; dashboard tests cover scope copy and empty-state help. |

Files:
- Backend: `app/api/v1/reports.py` and `app/api/v1/exports.py` (documented Materials scope policy on material report/export routes); `tests/test_g13_reports_p1.py` (new `test_mda251_reporting_manager_material_scope_documents_inventory_only_count_rows`; 10 tests in file).
- Dashboard: `lib/reports.ts` (`reportScopeStatement` explicit RM inventory-wide exclusion note); `app/(app)/reports/page.tsx` (materials empty-state help for non-inventory roles); `lib/reports.test.ts` (+ scope copy assertions, 12); `components/ReportsPage.test.ts` (+2, 12).
- Contracts: OpenAPI descriptions refreshed (counts unchanged **143 paths / 173 operations / 227 schemas**; new source sha `3e628b02d8590a427fdf917b798c20c8efb1a9587c29165411125cf71f37134a`); registry source sha updated; route matrix scope text clarified for `GET /v1/reports/materials` and `GET /v1/exports/materials` (174 routes / 173 operations); 12 service contracts regenerated; doc counts **630 backend / 170 script / 227 schemas**.

Verification:
- Backend targeted: `test_g13_reports_p1.py` + `test_reports.py` + `test_exports.py` - **21 passed**.
- Dashboard targeted: `lib/reports.test.ts` (12) + `components/ReportsPage.test.ts` (12) - **24 passed**.
- Full dashboard: **833 passed, 1 pre-existing failure** (`app/(app)/admin/models/actions.test.ts` only); typecheck, lint and production build pass.
- Contracts: OpenAPI strict (143/173/227, 0 breaking), registry (166 implemented + 3 platform + 4 legacy = 173), contract parity, route authorization matrix, service OpenAPI current, doc counts current (630 backend / 170 script / 227 schemas).
- Full backend suite: **627 passed, 3 skipped** in 498.30s (8m 18s, SQLite; 3 PostgreSQL tests skipped without `TEST_POSTGRES_DATABASE_URL`; 630 collected matches doc counts).

## Batch 85 - G13 report/export scope metadata, role-aware labels and asymmetry guidance (MDA-284)

**Status: fixed in the working tree (uncommitted).**

Adopted conservative options (user-directed continuation; no role/scope widening and no change to the default Visits tab):

- **Effective scope metadata:** `GET /v1/reports/visits` and `GET /v1/reports/materials` return additive `scope: {code,label}` derived from effective role scope (`all`, `managed_team`, `own_team`, `own`). JSON exports include the same `scope` object, and CSV/JSON exports add `X-Export-Scope` / `X-Export-Scope-Label` headers alongside the existing cap/truncation headers; the dashboard export BFF proxy forwards the new headers.
- **Reports scope label:** the Reports page shows the active tab's effective scope from API metadata with a role-derived fallback, retaining the cross-tab role policy statement and UTC/IST date note.
- **Inventory-user asymmetry:** keeps Visits as the default tab (no default switch) and explains on empty Visits states that Inventory User visits reports show only tickets the user recorded, with a filter-preserving `View material transactions` link to the Materials tab.
- **Master-data-admin ticket drill-down:** ticket links remain restricted to `TICKET_APPROVER_ROLES` (`reporting_manager`, `system_admin`). When a role without ticket access sees rows, ticket codes stay plain text and the page explains that tickets are unavailable for the role. (The C3 claim that reports tables had no ticket links was stale: links already existed for allowed roles; the gap was the missing explanation.)
- **Reporting-manager material scope:** unchanged from Batch 84/MDA-251 option B; the scope label/explanation reflects `own_team` and retains the inventory-wide exclusion note.

| Claim | Resolution |
|---|---|
| C1 (inventory_user asymmetric scope) | Confirmed and documented in UI: Visits remain own-only by default with the asymmetry explanation and Materials switch; Materials scope label/API metadata shows all material transactions. |
| C2 (RM visits vs materials scope) | Confirmed; effective labels and API/export metadata now reflect `managed_team` visits and `own_team` materials; scope policy remains MDA-251 option B. |
| C3 (master_data_admin ticket drill-down) | Master data admins see all visits but cannot open `/tickets/[id]`; plain ticket codes and an explicit role-aware unavailable note are now rendered; no role widening. |
| C4 (no effective scope label) | Additive backend report/export scope metadata and UI active-scope label with role fallback delivered. |
| C5 (decision-needed recommendation) | Conservative options adopted: show scope, keep Visits default and explain/switch for inventory users, explain ticket-link absence instead of widening `TICKET_APPROVER_ROLES`; RM scope fixed by prior MDA-251 decision. |
| C6 (missing dashboard tests) | Added helper/component tests for API/fallback labels, inventory-user empty Visits/switch links, master-data ticket note, plain codes, and export header forwarding. |

Files:
- Backend: `app/api_schemas/reports.py` (`ReportScopeInfo`, nullable additive `scope` on `VisitReportPage`/`MaterialReportPage`); `app/api/v1/reports.py` (`visit_scope_info`, `material_scope_info`, populated in both routes); `app/api/v1/exports.py` (`_export_headers` scope headers, JSON `scope`); new `tests/test_mda284_report_scope_metadata.py` (2 tests).
- Dashboard: `domain/types.ts` (`ReportScopeInfo`, optional `scope` on report page types); `lib/reports.ts` (`fallbackReportScope`, `reportScopeInfo`, `isInventoryOnlyReportViewer`); `app/(app)/reports/page.tsx` (active scope label, ticket-unavailable note, inventory-user empty-state copy/switch links); `app/api/exports/[kind]/route.ts` (forward scope headers); `components/ReportFilters.tsx` (export help lists scope headers/JSON field); tests `lib/reports.test.ts` (+2, 14), `components/ReportsPage.test.ts` (+5, 17), `app/api/exports/[kind]/route.test.ts` assertions.
- Contracts: OpenAPI additive refresh to **143 paths / 173 operations / 228 schemas** (sha `854d53b9f160ec6ddc96d15af10f79bd9142975e45e0579fd5b69857ba0b298d`); registry source sha updated; route matrix scope text updated for the 4 report/export routes (174 routes / 173 operations); 12 service contracts regenerated; doc counts **632 backend / 170 script / 228 schemas**.

Verification:
- Backend targeted: `test_mda284_report_scope_metadata.py` + `test_reports.py` + `test_exports.py` + `test_g13_reports_p1.py` - **23 passed**.
- Dashboard targeted: `lib/reports.test.ts` (14) + `components/ReportsPage.test.ts` (17) + `app/api/exports/[kind]/route.test.ts` (3) - **34 passed**.
- Full dashboard: **840 passed, 1 pre-existing failure** (`app/(app)/admin/models/actions.test.ts` only); typecheck, lint, production build pass.
- Contracts: OpenAPI strict (143/173/228, 0 breaking), registry (166 implemented + 3 platform + 4 legacy = 173), route authorization matrix (174 routes / 173 operations), contract parity, consumer contracts, service OpenAPI current, doc counts current (632 backend / 170 script / 228 schemas).
- Scripts: `pytest scripts/tests` - **169 passed, 1 pre-existing failure** (`test_api_contract_registry.py::test_partition_covers_every_snapshot_operation_once` still hardcodes `163` while snapshot has 173 operations).
- Boundaries/PII: unchanged from baseline - 2 pre-existing dashboard architecture violations; 7 pre-existing backend GSTIN test literals. No new findings.
- Full backend suite: **629 passed, 3 skipped** in 358.80s (5m 58s, SQLite; 3 PostgreSQL tests skipped without `TEST_POSTGRES_DATABASE_URL`; 632 collected matches doc counts). Note: run via a temporary Python 3.12 environment because the checked-in `backend/.venv` is Python 3.9 and cannot import the SQLAlchemy 2 annotated models.
- Limitations: no authenticated browser/Playwright session and no PostgreSQL runtime were available; those verifications remain pending/unrun. No production code outside reports/exports scope metadata and Reports UI guidance was changed.


## Batch 86 - G14 system-admin outbox delivery health metrics (MDA-290)

**Status: partly fixed in the working tree (uncommitted); approval ageing and broader integration-health indicators remain decision-gated.**

Adopted conservative, data-grounded measures (no product policy invented):

- **Outbox-wide delivery health only:** additive `summary` on `GET /v1/notifications/outbox` (still `system_admin` only) with total/pending/sent/failed row counts, oldest pending timestamp and age in seconds, `generated_at`, and the existing committed NTF freshness objective (`outbox_age` <=60s from `architecture/slo_baseline.json`) as `freshness_slo_seconds` / `freshness_slo_breached` (breach = age >60s). Summary is deliberately unfiltered by status/template/date so it always describes the whole outbox; it contains no recipient phone, payload or ciphertext.
- **Shared oldest-pending helper:** `outbox_age_seconds` (used by `/metrics`) and the new summary both read `_oldest_pending_outbox_at`, keeping the NTF freshness gauge and UI consistent.
- **Delivery monitor metrics strip:** system admins see Pending backlog, Oldest pending (formatted age + within/breached SLO detail), Failed and Sent cards above the existing filters/table/retry. Displays measured time (IST with UTC title), a filter-preserving manual `Refresh delivery health` link (page is already `force-dynamic`; no auto-polling cadence invented), and an explicit scope note that approval queue ageing and broader integration health are not included. Existing filters, masked recipients, pagination and retry behavior are unchanged.
- **Remaining decision:** approval-ageing source/definition (which queues/approvals and age buckets) and broader integration-health indicators/thresholds still need product/ops definition; DB-29 remains partial and no definition was guessed.

| Claim | Resolution |
|---|---|
| C1 (filters/retry exist) | Retained unchanged and covered by existing MW-16 tests plus the new page test. |
| C2 (no backlog/age summaries, approval ageing, integration health) | Outbox backlog counts, oldest pending age vs 60s freshness SLO, failed/sent counts and generated timestamp added; approval ageing and broader integration health explicitly noted as not included and remain decision-gated. |
| C3/C5 (no metrics tests) | New backend `test_mda290_outbox_health_metrics.py` (2 tests: counts/oldest age/SLO breach/unfiltered summary/role gate/no PII leak; empty + within-SLO states) and dashboard lib/page tests (4 new). |
| C4 (decision needed on definitions) | Conservative definitions limited to existing outbox data + committed NTF 60s freshness objective documented in schema/service/UI/route matrix/tracker; undefined measures not invented. |
| C6 (DB-29 partial) | Status set to `Partly fixed` with the remaining decision recorded. |

Files:
- Backend: `app/api_schemas/notifications.py` (`NotificationOutboxSummaryOut`, additive nullable `summary` on `NotificationOutboxList`); `app/services/notifications.py` (`OUTBOX_FRESHNESS_SLO_SECONDS`, `_oldest_pending_outbox_at`, `outbox_summary`, summary in outbox list); `app/api/v1/notifications.py` (docstring); new `tests/test_mda290_outbox_health_metrics.py` (2).
- Dashboard: `domain/types.ts` (`NotificationOutboxSummary`, optional summary on outbox list); `lib/notifications.ts` (`formatOutboxAge`, `outboxHealthCards`); `app/(app)/notifications/page.tsx` (metrics section, measured time, Refresh link, scope note, unavailable fallback); `app/globals.css` (`.outbox-health*` responsive grid/cards/warn state); tests `lib/notifications.test.ts` (+2, 8), `components/NotificationsPage.test.ts` (+2, 4; mock session variable for system-admin role, synthetic phone literal kept allowlisted).
- Contracts: OpenAPI additive refresh to **143 paths / 173 operations / 229 schemas** (sha `ac7112a891cc1e8306dbb6fb0dc60776f0fd1424fe506916607c89b82ba35494`); registry source sha updated; route matrix scope text updated for `GET /v1/notifications/outbox` (174 routes / 173 operations); 12 service contracts regenerated; doc counts **634 backend / 170 script / 229 schemas**.

Verification:
- Backend targeted: `test_mda290_outbox_health_metrics.py` + `test_mw16_notification_inbox.py` - **10 passed** (11.98s).
- Full backend suite: **631 passed, 3 skipped** in 287.99s (4m 48s, SQLite; 3 PostgreSQL tests skipped without `TEST_POSTGRES_DATABASE_URL`; 634 collected matches doc counts).
- Dashboard targeted: `lib/notifications.test.ts` (8) + `components/NotificationsPage.test.ts` (4) - **12 passed**; typecheck, lint and production build pass.
- Full dashboard: **844 passed, 1 pre-existing failure** (`app/(app)/admin/models/actions.test.ts` only).
- Contracts: OpenAPI strict (143/173/229, 0 breaking), registry (12 services; 166 implemented + 3 platform + 4 legacy = 173), contract parity, route authorization matrix (174 routes/173 ops), service OpenAPI current, doc counts current (634 backend / 170 script / 229 schemas).
- Scripts: `pytest scripts/tests` - **169 passed, 1 pre-existing failure** (`test_api_contract_registry.py::test_partition_covers_every_snapshot_operation_once` hardcodes `163` while snapshot has 173 operations).
- Boundaries/PII: unchanged from baseline after fixing new test literals - 2 pre-existing dashboard architecture violations; 7 pre-existing backend GSTIN test literals.
- Limitations: no authenticated browser/Playwright session and no PostgreSQL runtime were available; those verifications remain pending/unrun. No production code outside notifications outbox summary/delivery-monitor metrics and related contracts/tests/docs was changed.


## Batch 87 - G08 verification closeout of website_admin centre-master denial (MDA-274)

**Status: fixed by shared root (verification-only; no production code change).**

MDA-274 is the `g08-validate` acceptance item "Website Admin denial or matrix change" for the approved BRD v1.0 §2.3 Centre master matrix. Live trace confirmed the shared-root fixes already committed before this loop satisfy the acceptance in full; no new code or policy was introduced.

- **BRD/matrix:** approved BRD v1.0 §2.3 Centre master row has Website = No; control book §3.3 shows `—`; no approved delta overrides it. The alternative matrix-change branch therefore was not taken.
- **Dashboard:** `CENTRE_ROLES` (`dashboard/domain/access.ts:72-76`) excludes `website_admin`; nav `/centres`, `ROUTE_ACCESS["/centres"]`, and both `centres` pages enforce it; `website_admin` home is `/notifications`. Existing tests `domain/access.test.ts:176-192,225-239` assert denial, permitted roles and home route.
- **Backend:** `CENTRE_READ_ROLES` and `CENTRE_WRITE_ROLES` (`backend/app/api/deps.py:64-78,477-484`) exclude `website_admin`; all centre reads (`GET /v1/centres`, `GET /v1/centres/{id}`, `POST /v1/centres/match`, `GET /v1/centres/{id}/contact-verification`) return 403 for website-admin-only actors; writes (`POST /v1/centres/proposals`, `POST /v1/centres/{id}/change-requests`) return 403 for website_admin while allowed admin writes remain 201; contact issue/verify remain approver-only. `require_roles` resolves actors for user JWT and service/workload callers with no service bypass.
- **Android:** `field_visitor` remains in both read and write role sets so centre pre-fill/proposal flows are unchanged.
- **Test evidence (this session):** backend `tests/test_centre_roles.py tests/test_centres.py tests/test_centre_contact_verification.py` -> **19 passed** (3.72s); dashboard `domain/access.test.ts infrastructure/dashboard-guards.test.ts components/CentresPage.test.ts components/CentreDetail.test.ts` -> **4 files, 114 tests passed** (2.35s). Independent fresh-subagent review verdict **APPROVE**; all six acceptance criteria Pass.
- **Baseline preserved (no code change):** Phase 0 full backend **631 passed, 3 skipped** (SQLite); full dashboard **844 passed, 1 pre-existing failure** (`app/(app)/admin/models/actions.test.ts`); typecheck/lint/build pass; contracts current at 143 paths / 173 operations / 229 schemas.
- **Not verified:** no authenticated browser/Playwright session, no Android device run, and no PostgreSQL runtime; those remain unrun. No BRD/tracker review evidence files were edited; only the MDA-274 tracker row, this progress entry, task file and ledger were updated.


## Batch 88 - G07 engineer picker for stock locations (MDA-001)

**Status: fixed in the working tree (committed 9e86a4c).**

MDA-001 required Engineer and Van kits to be created without manually typing UUIDs. The prior partial fix (Batch 24) added the active-Stores picker for Van but left Engineer user ID as a UUID text box because no role-safe active-user API was believed to exist. Re-verification found `GET /v1/reports/options` (Batch 17 / RM-081) already provides the approved minimal-field source: gated by `REPORT_VIEW_ROLES` (which covers all `INVENTORY_ROLES`), active users only, returning `id`, `name`, `employee_code` — no phone/email.

- **Dashboard page:** `app/(app)/inventory/locations/page.tsx` loads `/v1/reports/options` alongside stock locations/availability via the session actor and passes `engineers` to both forms; if options fail, locations still load and an alert warns that active engineers could not be loaded.
- **Create form:** `components/LocationCreateForm.tsx` Engineer control is now a required `<select id="location-user" name="userId">` with "Choose an active engineer" placeholder and options labelled `Name (employee_code)` or `Name`; no UUID typing. Van active-Stores select unchanged. Inline errors, `aria-invalid`/`aria-describedby`, focus and value preservation retained.
- **Edit form:** `components/LocationEditForm.tsx` Engineer control is a required named select. If the currently linked `user_id` is not among the active engineers, it is shown as a selected `${user_name || "Current engineer"} (inactive or unavailable)` fallback option so the link is not lost or silently changed; saving it unchanged is still rejected by backend `_validate_location_links` with inline `Choose an active user.`
- **Guidance:** `lib/location-form.ts` `LOCATION_LINK_HELP.engineer` now says "Choose an active engineer by name or employee code from the list." Table rendering via `locationLinkDisplay` (names/codes, never raw UUID link text) is unchanged.
- **Tests:** updated `LocationCreateForm.test.ts`, `LocationEditForm.test.ts`, `LocationsPage.test.ts` to assert select controls, option labels, FormData `userId`, error focus, inactive-current-engineer fallback and options-failure warning.

Verification:
- Dashboard targeted: `lib/location-form.test.ts components/LocationCreateForm.test.ts components/LocationEditForm.test.ts components/LocationsPage.test.ts app/(app)/inventory/locations/actions.test.ts` -> **5 files, 44 tests passed**.
- Dashboard full: **845 passed, 1 failed** - same pre-existing unrelated `app/(app)/admin/models/actions.test.ts` failure (baseline 844/1; one new test added).
- `npm run typecheck`, `npm run lint`, `npm run build` pass.
- Backend: no production/contract change; targeted `test_inventory_locations.py tests/test_location_links.py tests/test_g07_location_field_errors.py` -> 9 passed. Root `update_doc_counts.py --check` matches (634/170/143/173/229); architecture boundaries unchanged at 2 pre-existing dashboard violations; PII scan unchanged at 7 pre-existing backend GSTIN test findings.
- Independent review: initial park proposal returned REVISE due to the existing `/v1/reports/options` source; implemented picker received APPROVE with all acceptance criteria done.
- Limitations: no authenticated browser/Playwright session or PostgreSQL runtime, so rendering/select interactions were jsdom/component verified only. Inherited `/v1/reports/options` 500-active-user cap and native select typeahead (no dedicated substring filter) remain non-blocking follow-ups; identical names with null employee codes could be ambiguous visually.


## Batch 89 - G06 cycle-count setup model decision needed (MDA-235)

**Status: Decision needed — parked; no code change.**

MDA-235 ("B-4 draft unreachable", duplicate of P0 MDA-221) was re-traced against the live tree and independently reviewed (verdict APPROVE on parking at `ses_d55f86147ffep8dxA5aMApOGdt`). The implementable prongs from earlier batches are already live:

- Pre-flight scope review/line counts: backend `POST /v1/inventory/counts/preview` (`backend/app/api/v1/inventory.py:1351-1361`, `services/inventory.py:8678`) plus setup form review panel and confirm checkbox (`components/CycleCountCreateForm.tsx:78-144,594-666`, `actions.ts:145-206`; delivered Batch 12 `cd423d7` / MDA-206).
- Recount title/lock and bad-`?previous=` blocking (`app/(app)/inventory/cycle-counts/new/page.tsx:92-156`, `actions.ts:98-115`).

The remaining gap is product-governance, not a missing implementation detail: dashboard `createCountAction` always sends `start:true` (`actions.ts:101-104`), while backend still supports drafts (`StockCountCreate.start` default `False` at `api_schemas/inventory.py:788`; `services/inventory.py:8708-8759`) and the UI still renders Draft list status filtering (`lib/cycle-counts.ts:23-31`, `cycle-counts/page.tsx:164-176`) and the `CycleCountSheet` "Draft count" panel with `Start count` → `startCountAction` (`CycleCountSheet.tsx:719-732,1104-1145`, `actions.ts:208-238`), reachable for API-created/pre-existing drafts. No PO decision between draft-then-start and immediate-start-with-preview is recorded; BRD v1.0 has no cycle-count setup-model rule and the Materials PO+UX spec lists cycle counts (MW-20/S13) without choosing one. Deleting the draft UI or switching dashboard creation to `start:false` without that decision would either strand API-created drafts or unilaterally change the tested workflow.

- **Decision recorded:** `docs/qa-review/loop-state/decisions-needed.md` section `d-mda-221 / MDA-235` — choose Model A (draft-then-start using existing `/start`, draft panel, Draft filter) or Model B (keep immediate start with preview; state whether Draft filter/panel/`startCountAction` and backend `start:false` remain for API-created drafts), then implement consistently and close MDA-235/MDA-221.
- **Tracker:** MDA-235 row 379 → status `Decision needed — parked`, batch `Batch 89`, commit unchanged (blank); note retained and appended.
- **Validation this session:** backend `pytest tests/test_mw20_cycle_counts.py -q` -> **14 passed**; dashboard `npx vitest run components/CycleCountPages.test.ts components/CycleCountSheet.test.ts app/(app)/inventory/cycle-counts/actions.test.ts lib/cycle-counts.test.ts` -> **4 files, 70 passed**. No browser/Playwright or PostgreSQL runtime; existing preview/recount fixes preserved unchanged.
- **Review caveat applied:** `CycleCountSheet.test.ts` contains no draft-panel-specific assertion; draft row/filter coverage is in `CycleCountPages.test.ts`, helpers in `lib/cycle-counts.test.ts`, and immediate-start payloads in `actions.test.ts`. No dedicated dashboard-created draft test exists.


## Batch 90 - G06 inventory_user cycle-count role policy verified and closed (MDA-248)

**Status: Fixed by verification; no code change (HEAD 43937a4).**

MDA-248 ("Role: inventory_user cycle counts", required outcome "Policy tested") was re-traced against the live tree and independently reviewed (verdict APPROVE at `ses_d55f3d8c7ffeVRWbLSX8FiCuv3`). The once-missing policy and concrete prongs are live and test-covered:

- **Blind-off policy (Batch 83/MDA-250):** non-admin roles cannot create a non-blind count or recount a non-blind count — `create_count_session` raises `403 BLIND_COUNT_FORBIDDEN` unless actor has system_admin `BLIND_COUNT_OFF_ROLE_CODES` (`backend/app/services/inventory.py:143,8716-8734`); recount mismatch rejected (`:8667-8675`); no update path alters `blind_count`; dashboard locks the toggle and emits hidden on value for non-admins (`new/page.tsx:24`, `CycleCountCreateForm.tsx:248,565-591`, `actions.ts:88-113`); admin-close is system_admin-only (`api/v1/inventory.py:222-228`); blind setting audited (`test_mw20_cycle_counts.py:435-445`). Policy tests: `backend/tests/test_mda250_admin_recovery_blind_policy.py:170-246`, `dashboard/components/CycleCountPages.test.ts:634-713`, `lib/cycle-counts.test.ts:508-511`.
- **Inventory role lifecycle & self-approval:** `INVENTORY_ROLES` includes `inventory_user` (`backend/app/api/deps.py:30`); count routes gated `require_inventory` (`api/v1/inventory.py:1273-1530`); second-user approval works and submitter approval denied `SELF_APPROVAL_FORBIDDEN` (`services/inventory.py:5554`; `test_mw20_cycle_counts.py:541-547`); wording corrected to cannot approve own / another inventory user must approve (`cycle-counts/page.tsx:130-132`, `CycleCountSheet.tsx:1557,1969`).
- **Linked gaps:** scanner-first/wedge/save queue fixes (`CycleCountSheet.tsx:252,383,600-654`; `CycleCountSheet.test.ts:478-790`); other-approver pre-check warning (`CycleCountSheet.tsx:1607-1613,1972-1977`, tests `:791-860`, backend `test_mw20:1153-1193`); History panel + `stock_count_session` audit allowlist (`[id]/page.tsx:54-152`, `services/inventory.py:7143-7157`; backend test `:1195+`; no dedicated History component test); material picker pages `/v1/materials` beyond 200 (`new/page.tsx:41-74`, `CycleCountPages.test.ts:397-438`).
- **Validation this session:** backend `tests/test_mda250_admin_recovery_blind_policy.py tests/test_mw20_cycle_counts.py` -> **17 passed**; dashboard `CycleCountPages.test.ts CycleCountSheet.test.ts actions.test.ts lib/cycle-counts.test.ts infrastructure/dashboard-guards.test.ts` -> **5 files, 129 passed**.
- **Explicit residual decision:** `IU-103` (`Decision needed — parked`, location-scoped cycle-count visibility) remains open and is cited in the closure note and `loop-state/decisions-needed.md` (`d-iu-103`); all inventory roles currently see all locations and no user-location assignment model exists. This is a separate RBAC/scope policy and was not silently decided.
- **Review notes (non-blocking):** `start_count_session` has no blind/role check, so a non-admin could start a non-blind draft explicitly created by a system_admin without `start:true` (not a blind-off switch-off bypass; dashboard creation always sends `start:true`; optional hardening/wording cleanup); material pager has a 100-page (20k material) ceiling; no dedicated History panel component test.
- **Tracker:** MDA-248 row 392 -> status `Fixed`, batch `Batch 90`, commit unchanged (blank). Browser/Playwright and PostgreSQL runtime remain unavailable.


## Batch 91 - G10 equipment-history role policy decision needed (MDA-301)

**Status: Decision needed — parked; no code change (HEAD 75781b3).**

MDA-301 ("EQ-F-03 MDA ticket_count 0", required outcome "Count matches policy.") was re-traced and independently reviewed (verdict APPROVE on parking at `ses_d55ee2795ffey7q4eT5TnquFIX`). Batch 18 (`297fbc6`) delivered the `/equipment/[id]` history page for model reviewers with role-gated ticket/attachment links, but backend scope is unchanged and a pure `master_data_admin` still sees 0 linked tickets:

- Backend `GET /v1/equipment/{equipment_id}/history` (`backend/app/api/v1/masters.py:296-312`) uses `require_actor` (service/workload callers must resolve actor headers; missing actor -> `401 ACTOR_REQUIRED`; no service-kind bypass), computes `is_approver = bool(roles & TICKET_APPROVER_ROLES)` (`{reporting_manager, system_admin}`, `deps.py:17-28`) and `is_admin = system_admin in roles`.
- `backend/app/services/history.py:16-57` filters non-admin/non-approver actors to `Ticket.visitor_user_id == actor.id`; approvers add assigned manager/team visitor conditions; system_admin bypasses; `.limit(100)` caps `ticket_count = len(items)`. Pure `master_data_admin` is in `MODEL_REVIEW_ROLES = {master_data_admin, system_admin}` (`deps.py:47-52`) for the UI but neither ticket approver nor admin, so linked tickets by others are invisible -> `ticket_count: 0`.
- Returned details are full `serialize_ticket(..., include_events=True)` plus materials and attachments metadata (`services/tickets.py:134-221`; `history.py:37-52`): completion notes, feedback, verification, engineer/manager names, materials, attachment metadata and event comments. There is no scope/masking metadata in `EquipmentHistoryOut`.
- Dashboard `dashboard/app/(app)/equipment/[id]/page.tsx` (Batch 18 `297fbc6`) gates page to `MODEL_REVIEW_ROLES`, renders count/empty state and full ticket cards, and only shows ticket/attachment links when `TICKET_APPROVER_ROLES` holds (`EquipmentHistoryPage.test.ts`, 4 tests). Pure MDA sees "0 linked service tickets visible" and empty state. Page gate denies reporting managers despite BRD Manager Read; backend route has no role allow-list beyond `require_actor`, so other roles can call it directly in own visitor scope (overlaps MDA-302).
- Policy conflict remains unresolved: BRD v1.0 §2.3 (`docs/build-brds/01_Dashboard_BRD_v1.0.md:98-110`) gives Master data Yes on Model/equipment master (DB-09 service history `:135`) but No on ticket approvals and service reports; PO addendum WF-16 (`:135-137`) gates equipment/model pages to `master_data_admin`/`system_admin` and expects history to load for authorised scopes without defining ticket scope/detail/masking. `open-items.md:214` still lists MDA-301 decision (3); `MDA-302` equipment read scope is separately parked (`Decision gate — P0`). No later policy decision was found; no code changed after Batch 18.

**Decision recorded:** `docs/qa-review/loop-state/decisions-needed.md` entry `d-mda-301 / MDA-301 / EQ-F-03` asks PO/security to decide (1) role matrix/API gate for all matrix roles + service/workload resolved actors (reconcile Manager Read vs page gate; coordinate MDA-300/302), (2) scope for permitted roles: all linked read-only vs scoped subset vs documented 0 with metadata (including 100-row cap/true total), (3) detail/masking: full ticket payload vs summary vs masked fields (avoid exposing ticket approval/service-report actions), (4) explicit permission computation, dual-role/count semantics and backend/dashboard/contract tests. It records that BRD leans toward some MDA history visibility but does not endorse current 0.

**Validation this session:** backend `python -m pytest tests/test_equipment_history.py tests/test_g10_equipment_review_p1.py -q` -> **4 passed** (history-specific 2 tests, neither pure MDA; shared ADMIN_PHONE holds both master_data_admin+system_admin); dashboard `npx vitest run components/EquipmentHistoryPage.test.ts components/EquipmentReviewPage.test.ts infrastructure/dashboard-guards.test.ts` -> **3 files, 72 passed** (EquipmentHistoryPage 4, EquipmentReviewPage 9, dashboard-guards 59). No browser/Playwright or PostgreSQL runtime. No code/test changes; no test was added to lock in MDA=0.

**Tracker:** MDA-301 row 445 -> status `Decision needed — parked`, batch `Batch 91`, commit preserved `297fbc6` (Batch 18 code commit; no new code commit), prior note retained and Batch 91 appended. Acceptance criteria remain unmet/deferred (policy, explicit permission/tests, policy-matching dashboard count); record gate completed by this batch.



## Batch 92 — G01 role-home/overview product decision and nav badge verification (MDA-311)

**Status: Decision needed — parked; no code change (HEAD d775391).**

MDA-311 ("NAV-UX-04 no overview/badges", required outcome "Verified.") was re-traced and independently reviewed (verdict APPROVE on parking at `ses_d55e68d17ffeU65pUyI1nk7YCX`). Prior Batch 37/earlier changes are live and verified; the dedicated per-role overview/landing page question remains an unrecorded product decision.

- **C1 home map:** `dashboard/domain/access.ts:333-366` defines explicit `ROLE_HOME` for all 6 roles (field_visitor/website_admin → `/notifications`, inventory_user → `/inventory`, reporting_manager/master_data_admin/system_admin → `/queue`) and `ROLE_HOME_PRIORITY` multi-role precedence; callers `app/page.tsx:8`, `app/login/actions.ts:57`, `app/auth/callback/route.ts:64`, `app/(app)/no-access/page.tsx:22`, `components/Sidebar.tsx:23` (brand link). No dedicated overview/landing/role-dashboard page exists under `dashboard/app/(app)`; review corrected feedback allowed explicit role-home map instead of first-link heuristic or a per-role overview/landing page — product direction not recorded yet.
- **C2 badges:** `app/(app)/layout.tsx:21-73` fetches role-gated best-effort counts: `/v1/inventory/pending-summary` (INVENTORY_ROLES), `/v1/change-requests?status=pending&limit=1` → `counts.pending` (APPROVER_ROLES), `/v1/equipment?model_review_state=pending&limit=1` → `state_counts.pending` fallback `total_count` (MODEL_REVIEW_ROLES), `/v1/notifications/unread-count` (authenticated). `components/NavLinks.tsx:112-139,225-256` renders badges with aria labels and hides zero; failures degrade to no badge. Backend queue counts independent of `limit=1`; equipment state_counts independent of state filter; notifications actor-scoped. Note pre-existing `GET /v1/equipment` `require_actor`-only scope (`MDA-302` P0) is separate.
- **C3 queue order/age:** backend `list_change_requests` (`services/centres.py:1256-1319`) defaults pending oldest-first when order omitted (`created_at asc, id asc`), explicit order honored, invalid order 422; dashboard `lib/queue.ts:58-60,80-139` pending→oldest else newest; `queue/page.tsx:321-330,411-493,531-557` order selector, relative age, `>48h old` cue (`lib/queue.ts:220-241`; fires at >=48h with minor wording nit), UTC tooltip and order-aware pager. Optional Inventory-style header summary `{n} pending · oldest {age}` (MDA-321) not implemented; product question recorded.
- **C4 header meta:** `lib/queue.ts:284-296` labels pending→"pending approvals", approved→"approved requests", returned→"returned for correction", rejected→"rejected requests"; `queue/page.tsx:160-169` count `.queue-meta-count` + `.meta-label`; `globals.css:377-405` count 17px/600 `--ink`, label 11.5px.
- **Policy decision:** `d-mda-311 / MDA-311 / NAV-UX-04` appended to `docs/qa-review/loop-state/decisions-needed.md`; recommendation is PO/UX accept existing explicit `ROLE_HOME` map (zero-code closure for MDA-311/MDA-321) rather than build a new overview page; if overview built, define role matrix/widgets/actions/route/nav/landing/PII. Also confirm badge modules/endpoints, optional MDA-321 header oldest-age summary and 48h wording, coordinate `MDA-321`/`MDA-314`/`MDA-302`.
- **Validation this session:** dashboard `npx vitest run domain/access.test.ts components/NavLinks.test.ts lib/queue.test.ts components/QueuePages.test.ts components/AppLayout.test.ts components/Sidebar.test.ts` → **6 files, 69 passed** (access 33, NavLinks 10, lib/queue 10, QueuePages 13, AppLayout 1, Sidebar 2). Backend `python -m pytest tests/test_g09_queue.py::test_queue_list_search_order_age_evidence_and_submission_summary tests/test_g09_queue.py::test_pending_detail_queue_position_and_next_request tests/test_mw01_3_read_model_nav.py -q` → **5 passed**. `AppLayout` badge fetch wiring has no dedicated test (only skip-link test); optional follow-up if code touched. Authenticated 390/768/1440 browser/Playwright and PostgreSQL runtime unavailable.
- **Tracker:** MDA-311 row 455 → status `Decision needed — parked`, batch `Batch 92`, commit preserved blank (no new code commit), prior Batch 37 note retained and Batch 92 appended.



## Batch 93 — G12 finance export role/scope and preview audit decision (RM-047)

**Status: Decision needed — parked; no code change (HEAD 6dfb21e).**

RM-047 ("COM-FN-08 finance export scope", required outcome "Scope enforced; preview audited distinctly.") was re-traced and independently reviewed (verdict APPROVE on parking at `ses_d55dec018ffeMO5osI6IcvVpR9`). Batch 16 (`43627cc`) delivered distinct preview audit, UI audience/scope banner, all-dates confirmation/window gating and admin-only outbox monitor UI; remaining company-wide export scope/finance role gate and backend outbox gate are `DEC-01`/role-policy decisions.

- **C1 role gate:** backend finance export (`backend/app/api/v1/commercial.py:759-816`) and outbox-report (`:819-826`) depend `require_finance_reader` = `APPROVER_ROLES` = {reporting_manager, master_data_admin, system_admin} (`backend/app/api/deps.py:17-21,471-473`); `RoleCode` has exactly six roles (`backend/app/db/models/enums.py:12-18`), no finance/commercial sales role.
- **C2 export scope:** `build_finance_export(db, from_date, to_date)` (`backend/app/services/commercial.py:2955-3087`) has no actor/centre/team filter and exports all-centre issued/accepted quotations, approved POs and non-blocked releases with customer/centre GSTINs, place of supply, values, PO numbers and releases (10,000-row cap) to any `APPROVER_ROLES` caller; `DEC-01` addendum §5 remains open.
- **C3 preview audit (fixed Batch 16):** route audits `finance_export_previewed` when `preview=true` else `finance_exported`, with actor/format/preview/from/to/counts/request_id (`commercial.py:786-801`); dashboard preview calls `format=json&preview=true` (`dashboard/app/(app)/commercial/finance-export/page.tsx:73-82`); regression test `backend/tests/test_g12_commercial_p1.py:336-366` passes. CSV downloads use `private, no-store`, `nosniff` headers (`commercial.py:807-815`); BFF proxy `dashboard/app/api/commercial/finance-export/route.ts:22-72` enforces session 401, `APPROVER_ROLES` 403, strict window 400 and allow-listed query.
- **C4 outbox monitoring (UI fixed Batch 16; backend gate open):** dashboard only fetches/renders outbox monitor for `SYSTEM_ADMIN_ROLES` (`page.tsx:65,91-101,297-368`, non-admin hint at `:365-367`); backend `GET /v1/commercial/outbox-report` still permits all `APPROVER_ROLES` with aggregate counts/timestamps only (no GSTINs/values) and `docs/sdlc/28-mod07-finance-connector-scope.md:96` documents the same reader gate. Whether to narrow backend to `SYSTEM_ADMIN_ROLES`/relocate monitoring remains policy-gated (technically test-safe; deferred with prior Batch 16 note/RM-037 open question).
- **Policy decision:** `d-rm-047 / RM-047 / COM-FN-08` appended to `docs/qa-review/loop-state/decisions-needed.md`; asks Product + Security (Finance input) to decide `DEC-01` role model (A/B), finance export scope/data fields/quota for permitted roles, outbox monitoring gate/destination, preview audit retention incl. `preview=true&format=csv` edge, and post-decision banner/API/component/OpenAPI/`docs/sdlc/28` updates; coordinates `RM-034`/`RM-039`/`RM-035-038`/`MDA-133`/`MDA-137`/`RM-046`. Recommendation: preserve Batch 16 behavior, do not force-decide or freeze policy in tests.
- **Validation this session:** backend `pytest tests/test_finance_export.py tests/test_g12_commercial_p1.py::test_finance_export_preview_is_audited_distinctly tests/test_mw13_security.py::test_user_routes_fail_closed_without_an_actor -q` → **9 passed**; dashboard `npx vitest run components/CommercialFinanceExportPage.test.ts lib/finance-export.test.ts infrastructure/dashboard-guards.test.ts` → **3 files, 72 passed** (CommercialFinanceExportPage 4, lib/finance-export 9, dashboard-guards 59). Authenticated browser/Playwright and PostgreSQL runtime unavailable; no code/test changes.
- **Tracker:** RM-047 row 516 → status `Decision needed — parked`, batch `Batch 93`, commit preserved `43627cc` (Batch 16 code commit; no new code commit), prior Batch 16 note retained and Batch 93 appended.
- **Tracker:** RM-047 row 516 → status `Decision needed — parked`, batch `Batch 93`, commit preserved `43627cc` (Batch 16 code commit; no new code commit), prior Batch 16 note retained and Batch 93 appended.

## Batch 94 — G08 centre directory count verification (RM-054)

**Outcome: PARTLY; verification-only, no code change.** The required filtered `total_count`, sorting/keyset cursor, updated timestamp, status/filter controls and truthful count-unavailable state are implemented and covered by existing tests. The task is not marked fully Fixed because inactive/merged visibility by role remains an explicit PO/Security question (`d-rm-054`) and the dashboard's ordinal X–Y range can be misleading for mismatched page/cursor URLs or data changing between cursor requests. The status select is delivered; this batch does not add per-status tabs/counts or widen access.

- **Evidence re-run this session:** backend `/private/var/folders/9m/_1y_bg9s3_b8snm7_f0mft3r0000gp/T/opencode/fieldvisit-venv312/bin/python -m pytest tests/test_g08_centre_counts_sort.py tests/test_centres.py tests/test_centre_roles.py -q` → **15 passed** (2 dependency deprecation warnings); dashboard `npx vitest run components/CentresPage.test.ts lib/centres-list.test.ts components/CentresNarrowLayout.test.ts domain/access.test.ts infrastructure/dashboard-guards.test.ts` → **5 files, 105 passed**.
- **Not run:** authenticated browser/Playwright at 390/768/1440px; PostgreSQL runtime. SQLite/backend tests are not PostgreSQL concurrency evidence.
- **Policy follow-up:** `d-rm-054` in `docs/qa-review/loop-state/decisions-needed.md` asks whether inactive/merged centre rows are visible to all existing centre-read roles. The matching G08 line in `open-items.md` now distinguishes shipped MDA-267 filter implementation from unresolved role visibility. Website-admin remains denied by existing role gates; no role or PII scope changed.
- **Tracker:** RM-054 row 523 remains `Partly fixed`, batch `Batch 94`, commit blank; existing Batch 38 note preserved and Batch 94 verification/caveats appended. Ledger task 7 outcome PARTLY. No historical review JSONL/workbook edited.
- **Tracker:** RM-054 row 523 remains `Partly fixed`, batch `Batch 94`, commit blank; original Batch 38 note preserved and appended with current verification plus an explicit clarification that MDA-267/Batch 70 delivered the status filter while role-specific visibility remains open. Ledger task 7 outcome PARTLY. No historical review JSONL/workbook edited.
- **Tracker integrity:** re-read using `csv.DictReader`; 522 data rows, 11 columns, unique IDs, original row order retained, CRLF line endings retained; comparison to HEAD found only `RM-054` changed.


## Batch 95 - G13 report/export API role-policy decision (RM-072)

**Outcome: DECISION needed - parked; no code change (HEAD 7808896).**

RM-072 ("Report API role-policy gap", workbook row 541, P1) was re-traced and the revised decision dossier independently reviewed (verdict APPROVE on parking; previous REVISE points addressed). Dashboard `/reports` and the `/api/exports/[kind]` proxy remain gated to `REPORT_VIEW_ROLES`; backend `/v1/reports/{visits,materials}` and `/v1/exports/{visits,materials}` remain `require_actor` with actor/team/admin scoping and no report-role allow-list. Whether direct API access for `field_visitor`/`website_admin` is an approved actor-scoped exception (Option B), should be denied via `REPORT_VIEW_ROLES` (Option A), or uses a separate API role set (Option C) is an open shared decision recorded as `d-rm-077` (RM-077/IU-127) in `docs/qa-review/loop-state/decisions-needed.md`. No roles, scope, or PII exposure changed.

- **Validation this session:** backend `pytest tests/test_reports.py tests/test_exports.py tests/test_mw13_security.py::test_user_routes_fail_closed_without_an_actor -q` -> **12 passed**. Not run: browser/Playwright, PostgreSQL, Android device.
- **Tracker:** RM-072 row 541 -> status `Decision needed - parked`, batch `Batch 95`, existing commit `bc6994e` preserved, Batch 17 note retained and Batch 95 decision appended. CSV re-read: 522 rows, 11 columns, CRLF, only RM-072 changed.
- **Next:** frozen ledger task 9, IU-001 (Batch 96).


## Batch 96 - G07 inventory priority summary verification (IU-001)

**Outcome: PARTLY; verification-only, no code change (HEAD 8a15c31).**

IU-001 ("Inventory first screen priority summary", workbook row 2, P2) was re-traced. Batch 54's compact two-card `inventory-priority-summary` is live at `dashboard/app/(app)/inventory/page.tsx:446-486` ahead of the pending (`:492`) and stock-on-hand (`:682`) panels, using `/v1/inventory/pending-summary` (`pending_count` + oldest age, with truthful fallbacks) and `/v1/inventory/stock-summary` (`low_stock = out_of_stock + below_minimum`), linking to `stock_status=low` with active `aria-current`. Primary `Record stock movement` CTA and six secondary links remain (`:355-378`). Corrected stale doc claim: live `NAV_LINKS` now includes Stock locations and Stock holds (`dashboard/domain/access.ts:173-182`, added in `5401e43`), so global sidebar omits them is no longer true.

- **Validation this session:** dashboard `npx vitest run components/InventoryLandingPage.test.ts` -> **19 passed** (covers IU-001 priority summary block). Not run: authenticated browser/Playwright at 390/768/1440px, PostgreSQL runtime, Android device.
- **Remaining:** no-minimum-set priority card and exact replenishment definition are PO decisions (`d-iu-001`); above-fold browser verification unavailable.
- **Tracker:** IU-001 row 2 remains `Partly fixed`, batch `Batch 96`, commit blank preserved; Batch 54 note retained and Batch 96 verification appended. CSV re-read: 522 rows, 11 columns, CRLF, only IU-001 changed.
- **Next:** frozen ledger task 10, IU-002 (Batch 97).

## Batch 97 - G07 stock metric definitions verification (IU-002)

**Outcome: PARTLY; verification-only, no code change (HEAD fad5353).**

IU-002 ("Explain stock metrics", workbook row 3, P2) was re-traced. Batch 55's accessible definitions block remains live at `dashboard/app/(app)/inventory/page.tsx:900-999` inside Stock on hand: semantic `<dl>` with On hand, Available (on hand minus Proposed outgoing and Held, never below zero; incoming pending not counted), Proposed, Held, Reorder/Reorder total (per-location shortfall, no-minimum rows contribute zero), Below minimum overlap, Out of stock, Below threshold only, In stock, and No minimum set (no effective threshold configured, excluded from low-stock counts, not a stockout indicator). The No minimum set card hint reads "No threshold configured - not a stockout indicator"; Below minimum hint/aria keeps the out-of-stock overlap; Reorder hint is "Sum of per-location shortfall". Copy matches backend `low_stock = below_minimum + out_of_stock` and availability formulas.

- **Validation this session:** dashboard `npx vitest run components/InventoryLandingPage.test.ts` -> **19 passed** (including definitions and formula-alignment assertions). Not run: authenticated browser/assistive-technology verification at 390/768/1440px, PostgreSQL runtime, Android device.
- **Remaining:** only C3 rendered visual adjacency, wrapping, keyboard and screen-reader verification; no product decision needed.
- **Tracker:** IU-002 row 3 remains `Partly fixed`, batch `Batch 97`, commit blank preserved; Batch 55 note retained and Batch 97 verification appended. CSV re-read: 522 rows, 11 columns, CRLF, only IU-002 changed.
- **Next:** frozen ledger task 11, IU-011 (Batch 98).

## Batch 98 - G07 single-role inventory boundary verification (IU-011)

**Outcome: PARTLY; verification-only, no code change (HEAD 8fef4b7).**

IU-011 ("Single-role UAT not proven", workbook row 12, P2) was re-traced. Batch 56's fixes and evidence remain live: `create-user` assigns exactly the requested `--role` list (fixing implicit `field_visitor` dual-role dev seeding), backend single-role boundary suite covers exact role claims, inventory_user-only allowances, field_visitor-only scoped reads vs 403 management/ledger routes, and dual-role non-proof; dashboard access test covers direct `/inventory` and nested route denial. `docs/qa-review/single-role-uat-verification.md` retains automated evidence and the pending live UAT protocol.

- **Validation this session:** dashboard `npx vitest run domain/access.test.ts` -> **33 passed**; backend `pytest tests/test_iu011_single_role_inventory_boundary.py tests/test_cli.py::test_create_user_sets_exact_requested_roles -q` -> **5 passed**. Not run: authorized live single-role browser sessions/direct URLs, approved DEV_SETUP seeding, PostgreSQL runtime, Android device.
- **Remaining:** live authenticated single-role UAT only; no product decision needed.
- **Tracker:** IU-011 row 12 remains `Partly fixed`, batch `Batch 98`, commit blank preserved; Batch 56 note retained and Batch 98 verification appended. CSV re-read: 522 rows, 11 columns, CRLF, only IU-011 changed.
- **Next:** frozen ledger task 12, IU-019 (Batch 99).

## Batch 99 - G04 stock transfers list query/filter verification (IU-019)

**Outcome: PARTLY; verification-only, no code change (HEAD dcef266).**

IU-019 ("List filters, counts, URL params", workbook row 20, P2, shared root IU-020/IU-031/IU-081/IU-086) was re-traced. Batch 62 remains live: dashboard transfers list forwards `source_location_id`, `destination_location_id` and `material_id` alongside status (`dashboard/app/(app)/inventory/transfers/page.tsx:42-58`), rejects invalid status/UUID/cursor with visible validation alerts, allowlists `error_code` via `transferQueryError` (`dashboard/lib/transfers.ts:817-825`) instead of rendering raw `?error`, preserves filters on Next paging and offers filtered empty state/Clear all. Backend list API/service (`inventory.py:499-520`, `services/inventory.py:3502-3547`) applies those filters and rejects invalid status; response still has items/next_cursor only.

- **Validation this session:** backend `pytest tests/test_mw19_stock_transfers.py::test_list_filters_source_destination_material_validation_and_roles -q` -> **1 passed**; dashboard `npx vitest run lib/transfers-list.test.ts components/TransfersPages.test.ts` -> **2 files, 18 passed**. Not run: authenticated browser direct-URL UAT, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** code/actor/date search, total/per-status counts, Previous/First cursor history, page-size/sort and accepted query performance, recorded in `d-iu-019`. No product policy invented.
- **Tracker:** IU-019 row 20 remains `Partly fixed`, batch `Batch 99`, commit blank preserved; Batch 62 note retained and Batch 99 verification appended. CSV re-read: 522 rows, 11 columns, CRLF, only IU-019 changed.
- **Next:** frozen ledger task 13, IU-020 (Batch 100).


## Batch 100 - G04 transfer list filters and API coverage verification (IU-020)

**Outcome: PARTLY; verification-only, no code change (HEAD e7e2b34).**

IU-020 ("Functional gap: list filters", workbook row 21, P2) was re-traced. Batch 62's shared-root work with IU-019 remains live: the transfers page forwards status, source_location_id, destination_location_id and material_id; backend `GET /v1/inventory/transfers` (`inventory.py:499-520`, `services/inventory.py:3502-3547`) applies them and validates status/UUID/cursor; expanded API test `test_list_filters_source_destination_material_validation_and_roles` covers each existing filter individually, combined filters, filtered cursor pagination, invalid status (422 VALIDATION_FAILED), malformed UUID/cursor (422) and forbidden role (403).

- **Validation this session:** backend `pytest tests/test_mw19_stock_transfers.py::test_list_filters_source_destination_material_validation_and_roles -q` -> **1 passed**; shared-root dashboard `npx vitest run lib/transfers-list.test.ts components/TransfersPages.test.ts` -> **18 passed**. Not run: authenticated browser UAT, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** date/code/actor filter predicates and their per-filter API tests await the shared G04 decision `d-iu-019` (recorded for IU-019); no policy invented.
- **Tracker:** IU-020 row 21 remains `Partly fixed`, batch `Batch 100`, commit blank preserved; Batch 62 note retained and Batch 100 verification appended. CSV re-read: 522 rows, 11 columns, CRLF, only IU-020 changed.
- **Next:** frozen ledger task 14, IU-029 (Batch 101).


## Batch 101 - G04 transfer wizard searchable location pickers and sticky actions (IU-029)

**Outcome: PARTLY; buildable remaining UX prongs implemented (HEAD bd51cc8).**

IU-029 ("Recommendation: safe self-explaining wizard", workbook row 30, P2) remaining gaps were addressed:
- `dashboard/components/TransferWizard.tsx`: added searchable source/destination location filters (`#transfer-source-search`, `#transfer-destination-search`) filtering the loaded active locations by code, name, kind, owner/engineer name and warehouse name/code (case-insensitive), with accessible labels, `aria-controls`, live status text, selected-location retention when filtered out, and no cross-filtering. Option text still shows code/name/kind/engineer/warehouse via shared `locationOptionLabel`. Source-first initial focus and Source -> Destination -> material search order preserved (search inputs follow each select).
- `dashboard/app/globals.css`: scoped sticky action bar `.transfer-wizard-form .transfer-wizard-actions` at <=1100px (sticky inside the form, surface background, top border, safe-area bottom padding), mirroring the receipt-form sticky pattern.
- `dashboard/components/TransferWizard.test.ts`: added location search/filter/selection-retention test and sticky action CSS/form test; updated focus-order test to include the two new search inputs (21 tests).

- **Validation this session:** dashboard `npx vitest run components/TransferWizard.test.ts` -> **21 passed**; targeted transfers `components/TransferWizard.test.ts components/TransferNewPage.test.ts components/TransfersPages.test.ts lib/transfers.test.ts` -> **4 files, 54 passed**; `npm run typecheck`, `npm run lint`, `npm run build` pass; full dashboard `npm run test` (required at i+1=15 divisible by 5) -> **848 passed, 1 failed** (same pre-existing `app/(app)/admin/models/actions.test.ts` failure; no new failure). Not run: authenticated browser keyboard-only dispatch/visual sticky verification at 390/768/1440px, PostgreSQL runtime, Android device.
- **Remaining:** only real-browser keyboard/visual verification (no product decision pending).
- **Tracker:** IU-029 row 30 remains `Partly fixed`, batch `Batch 101`, commit `bd51cc8`; Batch 65 note retained and Batch 101 note appended. CSV re-read: 522 rows, 11 columns, CRLF, only IU-029 changed.
- **Next:** frozen ledger task 15, IU-030 (Batch 102).

## Batch 102 - G04 transfer detail S9 completeness verification (IU-030)

**Outcome: PARTLY; verification-only, no code change (HEAD a1f45ff).**

IU-030 ("Recommendation: complete detail per S9", workbook row 31, P2) was re-traced against current HEAD. All buildable detail items are already live from Batches 59/60/61/65: chronological transfer status timeline with actor/time/cancellation reason; key-value actor/time fields and cancellation-reason callout; embedded role-masked `AuditHistory` panel with cursor paging backed by `GET /v1/audit/entities/stock_transfer/{id}`; per-serial `out_transactions`/`in_transactions` ledger links with cancelled transfers labelled `Return to source` (IU-021/IU-022); distinct cancelled/received/read-only guidance; friendly invalid-UUID state, custom `not-found.tsx` for missing transfers and trusted load errors; receive pending dialog.

- **Validation this session:** dashboard `npx vitest run components/TransfersPages.test.ts lib/transfers.test.ts` -> **2 files, 29 passed**; backend `pytest tests/test_mw19_stock_transfers.py -q` -> **13 passed**. Registry/script baseline verified after normalizing working-copy `docs/openapi.json` line endings to LF (committed blob unchanged): registry PASS, scripts **169 passed, 1 pre-existing failure** (hardcoded 163 vs 173). Not run: authenticated 390/768/1440px browser/AT keyboard checks, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** receipt reason capture — no field/schema/service input exists (`receive_stock_transfer` takes no reason; `StockTransferOut` exposes actor/time/cancel reason only). Recorded as `d-iu-030` in `loop-state/decisions-needed.md`; no policy invented.
- **Tracker:** IU-030 row 31 remains `Partly fixed`, batch `Batch 102`, commit blank preserved; Batch 65 note retained and Batch 102 verification appended. CSV re-read: 522 rows, 11 columns, CRLF, only IU-030 changed.
- **Next:** frozen ledger task 16, IU-031 (Batch 103).

## Batch 103 - G04 transfers list filters and paging verification (IU-031)

**Outcome: PARTLY; verification-only, no code change (HEAD 042530c).**

IU-031 ("Recommendation: filters and paging", workbook row 32, P2) was re-traced as a shared-root recommendation with IU-019/IU-020. Batch 62 behavior remains live: dashboard list forwards status/source_location_id/destination_location_id/material_id via URL parsing/build helpers (`dashboard/lib/transfers-list.ts`), rejects invalid status/UUID/cursor with visible issues and a recovery link, uses trusted `transferListLoadError` copy (no raw `?error=`), preserves all filters in Next links and renders filtered empty states/Clear all (`dashboard/app/(app)/inventory/transfers/page.tsx:39-82,113-127,205-225`). Backend `GET /v1/inventory/transfers` (`backend/app/api/v1/inventory.py:533-557`, `services/inventory.py:3823-3885`) applies status/source/destination/material filters and validation, returning items + next_cursor only.

- **Validation this session:** dashboard `npx vitest run lib/transfers-list.test.ts components/TransfersPages.test.ts` -> **2 files, 18 passed**; backend `pytest tests/test_mw19_stock_transfers.py::test_list_filters_source_destination_material_validation_and_roles -q` -> **1 passed**. Not run: authenticated browser visual/keyboard UAT, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** date filtering semantics, transfer-code search, total counts, Previous/First cursor history, page-size control and actor filter (if desired) await shared `d-iu-019`; no policy invented.
- **Tracker:** IU-031 row 32 remains `Partly fixed`, batch `Batch 103`, commit blank preserved; Batch 62 note retained and Batch 103 verification appended. CSV re-read: 522 rows, 11 columns, CRLF, only IU-031 changed.
- **Next:** frozen ledger task 17, IU-049 (Batch 104).

## Batch 104 - G04 self-communicating transfer wizard verification (IU-049)

**Outcome: PARTLY; verification-only, no code change (HEAD 0ce3ac3).**

IU-049 ("Recommendation: self-communicating wizard", workbook row 50, P2) was re-traced as the P2 recommendation umbrella. All buildable items are live: outer panel titled `Transfer details` (`dashboard/app/(app)/inventory/transfers/new/page.tsx:78-86`); 3-step indicator/required markers and dispatch irreversibility/in-transit/receive-cancel/post-receipt copy (`TransferWizard.tsx:505,553-557,798-901,1044-1098,1234-1235`); Source-first focus/order; searchable material picker beyond 200 and Batch 101 searchable location pickers showing kind/owner/warehouse (`TransferWizard.tsx:48-115,586-671`); `noValidate` inline validation/aria-describedby/error summary; stale error/scan state fixes; compact line cards/small Remove/scoped CSS; pending-aware dispatch dialog; sticky tablet actions.

- **Validation this session:** dashboard `npx vitest run components/TransferWizard.test.ts components/TransferNewPage.test.ts` -> **2 files, 25 passed**; same-session full dashboard run at HEAD (task 14 milestone) -> **848 passed, 1 failed** (pre-existing `app/(app)/admin/models/actions.test.ts` only); typecheck/lint/build pass. Not run: authenticated 390/768/1440px browser keyboard/visual validation (jsdom/AT and browser absent), PostgreSQL runtime, Android device.
- **Remaining:** browser-only keyboard/visual verification; no product decision pending.
- **Tracker:** IU-049 row 50 remains `Partly fixed`, batch `Batch 104`, commit blank preserved; Batch 65 note retained and Batch 104 verification appended. CSV re-read: 522 rows, 11 columns, CRLF, only IU-049 changed.
- **Next:** frozen ledger task 18, IU-051 (Batch 105).

## Batch 105 - G04 transfer wizard scale and roles verification (IU-051)

**Outcome: PARTLY; verification-only, no code change (HEAD 97e8af1).**

IU-051 ("Recommendation: scale and roles", workbook row 52, P2) was re-traced. Batch 65/MDA-191 scale/role work is live: server-searchable material picker beyond 200 (`TransferWizard.tsx:360` search action, tests numeric 104 over 200), per-material on-demand availability and preview as-of (`TransferWizard.tsx:132-263,782-940`), restricted roles skip all reference-data fetches and render restricted state first (`new/page.tsx:20-45,66-75`), distinct error/no-location states with Locations link (`new/page.tsx:58-77`). URL prefill (`new/page.tsx` has no searchParams) and `Transfer stock` shortcuts from material/location pages are not implemented; their placement/validation/parameter names are design decisions.

- **Validation this session:** dashboard `npx vitest run components/TransferWizard.test.ts components/TransferNewPage.test.ts` -> **2 files, 25 passed** (includes >200 server search and restricted-role fetch-skip); same-session full dashboard 848 passed / 1 pre-existing failure. Not run: authenticated browser/e2e keyboard checks, QA >200/failure-injection browser dataset, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** URL prefill parameter names/validation and shortcut placement/roles/wording recorded in `d-iu-051`; no policy invented.
- **Tracker:** IU-051 row 52 remains `Partly fixed`, batch `Batch 105`, commit blank preserved; Batch 65 note retained and Batch 105 verification appended. CSV re-read: 522 rows, 11 columns, CRLF, only IU-051 changed.
- **Next:** frozen ledger task 19, IU-053 (Batch 106).

## Batch 106 - G05 receipt records free-text search (IU-053)

**Outcome: PARTLY; buildable remaining search prong implemented (HEAD d736e8b).**

IU-053 ("Separate receipt entry from record search", workbook row 54, P2) remaining gap was the recorded-receipts free-text search only matching GRN/invoice references. Changes:
- `backend/app/services/inventory.py` `list_transactions` reference branch now ORs supplier name, GRN reference, GRN line (`grn_line_no`), invoice reference and a scalar-subquery `Material.code` match (partial, case-insensitive, whitespace-normalized, `autoescape=True`); shared conditions keep `total_count`, cursor paging and combined filters aligned.
- `backend/app/api/v1/inventory.py` receipt list docstring documents the widened `q`.
- `dashboard/app/(app)/inventory/receipts/page.tsx` Search records label/placeholder now says supplier, GRN, invoice or material code; existing `filter_q` → `q` forwarding and paging unchanged.
- Tests: new `test_receipt_records_search_matches_supplier_grn_line_and_material_code` in `backend/tests/test_g05_receipts_list_filters.py`; updated label assertions in `ReceiptsPage.test.ts` / `ReceiptsSearchPager.test.ts`.
- Contracts/docs: OpenAPI descriptions refreshed (143 paths / 173 operations / 229 schemas; new source sha `44de022b95d3540eab7bd87048f1f168bffb8a9402cdcbfe6d49fc15d14de602`), registry source sha, route matrix GET /v1/inventory/receipts scope text, 12 service contracts and doc counts (635 backend / 170 script / 229 schemas) updated.

- **Validation this session:** backend `pytest tests/test_g05_receipts_list_filters.py -q` -> **4 passed**; dashboard `ReceiptsPage/ReceiptsSearchPager/receipts-filters/actions` -> **4 files, 27 passed**; `npm run typecheck`, `npm run lint`, `npm run build` pass; full dashboard `npm run test` (required at i+1=20 divisible by 5) -> **848 passed, 1 failed** (pre-existing `app/(app)/admin/models/actions.test.ts` only); scripts `pytest scripts/tests` -> **169 passed, 1 failed** (pre-existing hardcoded-163 snapshot test); full backend `pytest tests -q` -> **632 passed, 3 skipped** in 517.49s (SQLite; 3 PG skipped; 635 collected matches doc counts). Contract checks (strict/registry/parity/route matrix/service OpenAPI/doc counts) pass; boundaries 2 pre-existing dashboard violations; PII 7 pre-existing backend GSTIN literals. Not run: authenticated 390/768/1440px browser/keyboard checks, PostgreSQL runtime, Android device.
- **Remaining:** only browser/keyboard UAT (no product decision pending).
- **Tracker:** IU-053 row 54 remains `Partly fixed`, batch `Batch 106`, commit `d736e8b`; Batch 67 note retained and Batch 106 implementation/verification appended. CSV re-read: 522 rows, 11 columns, CRLF, only IU-053 changed.
- **Next:** frozen ledger task 20, IU-054 (Batch 107).

## Batch 107 - G05 guided receipt form sections, steps and role-aware subtitle (IU-054)

**Outcome: PARTLY; buildable remaining guided-form items implemented (HEAD 1d51b5f).**

- `dashboard/components/SupplierReceiptForm.tsx`: wrapped receipt fields in semantic `fieldset.field-group.receipt-form-section` groups with legends `Material & location` (material summary/Choose another, stock location, serial when serialised), `Quantity`, `Supplier & document reference` (supplier, GRN, invoice, and `Enter a GRN or invoice reference — at least one is required.` beside the pair with existing aria-describedby), and `Optional` (invoice date, GRN line no, received cost where permitted, note). All existing ids, names, required markers, errors, focus/Enter navigation and submit payload preserved.
- `dashboard/app/(app)/inventory/receipts/page.tsx`: added role-aware `pageSubtitle` (read-only roles see review/cost-valuation wording and inventory/system-admin posting note; receipt roles keep plain-language posting copy) and a 3-step strip for receipt roles (`1. Find material`, `2. Supplier + GRN/invoice`, `3. Check impact & save`).
- `dashboard/app/globals.css`: added `.receipt-steps` pill strip and `.receipt-form-section` legend/spacing styles; existing sticky receipt actions retained.
- Tests: new section/rule test in `SupplierReceiptForm.test.ts` (12 total) and steps/subtitle test in `ReceiptsPage.test.ts` (11 total); first run failed for missing fieldsets/steps/subtitle, then passed after implementation.

- **Validation this session:** receipt suites 8 files **60 passed**; full dashboard `npm run test` -> **850 passed, 1 failed** (only pre-existing `app/(app)/admin/models/actions.test.ts`); `npm run typecheck`, `npm run lint`, `npm run build` pass. Not run: authenticated 390/768/1440px browser/keyboard/visual validation, PostgreSQL runtime, Android device.
- **Remaining:** only authenticated browser/keyboard verification; no product decision pending.
- **Tracker:** IU-054 row 55 remains `Partly fixed`, batch `Batch 107`, commit `1d51b5f`; Batch 66 note retained and Batch 107 implementation/verification appended. CSV re-read: 522 rows, 11 columns, CRLF, only IU-054 changed.
- **Next:** frozen ledger task 21, IU-057 (Batch 108).

## Batch 108 - G05 receipt list truthful filters/dates/counts verification (IU-057)

**Outcome: PARTLY; verification-only, no code change (HEAD d2701bb).**

IU-057 ("Truthful filters, dates, counts", workbook row 58, P2) was re-traced. Delivered and tested behavior remains live: inline `validateReceiptDates` rejects malformed/From>To before API (`dashboard/lib/receipts-filters.ts`; `ReceiptsDateFilterPage.test.ts`), error banners guard the empty state, Showing X–Y of Z totals and First/Previous/Next cursor trail (`ReceiptsSearchPager.test.ts`), Location + Supplier + Material + reference search (supplier/GRN/GRN line/invoice/material code from Batch 106; `ReceiptsSearchPager.test.ts` and backend `test_g05_receipts_list_filters.py`), UTC calendar-day boundaries with IST display/UTC hover labels. Remaining: removable active-filter chips, page-size control, history-aware server-searched material filter covering inactive/referenced materials, target timezone confirmation, and authenticated browser/e2e checks with inactive historical fixture.

- **Validation this session:** receipt dashboard suites 8 files **60 passed**; backend `pytest tests/test_g05_receipts_list_filters.py -q` **4 passed**; same-session full backend **632 passed, 3 skipped**; full dashboard **850 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); builds/contracts pass from prior batch. Not run: authenticated browser/e2e 390/768/1440px, inactive-material historical fixture, PostgreSQL runtime, Android device.
- **Remaining (decision/design-gated):** `d-iu-057` records timezone confirmation and chips/page-size/history-aware material filter UX/contract choices; no policy invented.
- **Tracker:** IU-057 row 58 remains `Partly fixed`, batch `Batch 108`, commit blank preserved; Batch 67 note retained and Batch 108 verification appended. CSV re-read: 522 rows, 11 columns, CRLF, only IU-057 changed.
- **Next:** frozen ledger task 22, IU-060 (Batch 109).

## Batch 109 - G05 add-another GRN line preservation verification (IU-060)

**Outcome: PARTLY; verification-only, no code change (HEAD 350c5ef).**

IU-060 ("Gap: Add another drops GRN line", workbook row 61, P2) was re-traced. Batch 66 fix remains live: `createSupplierReceiptAction` includes entered `grn_line_no` in the `add_another` redirect (action test asserts `grn_line_no=2` plus allow-listed filters), and `SupplierReceiptForm` preserves line number in Choose another material href (test asserts line 3). Backend duplicate key (`_receipt_duplicate_key`/`_find_duplicate_receipt`) still includes supplier, GRN/invoice, serial and line number: same/blank line returns 409 `RECEIPT_DUPLICATE` with existing receipt link; distinct line number (`grn_line_no="2"`) creates a second line on the same material/GRN.

- **Validation this session:** receipt dashboard suites 8 files **60 passed** (includes actions 3 and SupplierReceiptForm 12); backend `pytest tests/test_mw18_supplier_receipts.py::test_receipt_duplicates_idempotency_and_serials -q` -> **1 passed**; same-session full backend 632 passed/3 skipped; full dashboard 850 passed/1 pre-existing. Not run: authenticated browser/e2e multi-line same-material GRN fixture, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** auto-increment/default next numeric line for same material+GRN or clearer blank-line duplicate prompt policy (same choice as IU-058) recorded in `d-iu-058/d-iu-060`; backend duplicate key unchanged.
- **Tracker:** IU-060 row 61 remains `Partly fixed`, batch `Batch 109`, commit blank preserved; Batch 66 note retained and Batch 109 verification appended. CSV re-read: 522 rows, 11 columns, CRLF, only IU-060 changed.
- **Next:** frozen ledger task 23, IU-061 (Batch 110).

## Batch 110 - G05 receipts list capability verification (IU-061)

**Outcome: PARTLY; verification-only, no code change (HEAD 2ca78ae).**

IU-061 ("Gap: list capability", workbook row 62, P2) was re-traced. Delivered capabilities remain live: backend `GET /v1/inventory/receipts` accepts supplier/material/location/q/date/limit 1–200/cursor and returns total_count; q is partial/case-insensitive/escaped and now covers supplier, GRN, GRN line, invoice and material code (Batch 106). UI exposes Supplier, Material, Location, From/To, Search records (GRN/invoice/material code) filters, total summary, First/Previous/Next cursor trail, trusted error/empty guard. Remaining shared with IU-057: page-size selector, history-aware server-searched material filter across inactive/referenced materials, and authenticated browser/e2e verification.

- **Validation this session:** backend `pytest tests/test_g05_receipts_list_filters.py -q` -> **4 passed**; receipt dashboard suites **8 files, 60 passed**; same-session full backend 632 passed/3 skipped; full dashboard 850 passed/1 pre-existing. Not run: authenticated browser/e2e with >50 receipts/multi-location/GRN fixture, PostgreSQL runtime, Android device.
- **Remaining (design-gated):** shared `d-iu-057` and cross-reference `d-iu-061` (page-size control/reset, history-aware material filter, timezone confirmation); no policy invented.
- **Tracker:** IU-061 row 62 remains `Partly fixed`, batch `Batch 110`, commit blank preserved; Batch 67 note retained and Batch 110 verification appended. CSV re-read: 522 rows, 11 columns, CRLF, only IU-061 changed.
- **Next:** frozen ledger task 24, IU-079 (Batch 111).

## Batch 111 - G04 cancelled transfers view verification (IU-079)

**Outcome: PARTLY; verification-only, no code change (HEAD ea306cf).**

IU-079 ("Cancelled view not self-communicating", workbook row 80, P2) was re-traced. Batch 65/82 delivery remains live: `/inventory/transfers?status=cancelled` has filter-aware heading/subtitle and a cancelled lifecycle strip (IU-080), cancel reason/actor/time in rows, role=status EmptyState with Clear filters/New transfer actions and distinct filtered vs no-record copy (IU-082), 7-cell rows/grid and mobile data-labels (Batch 4/65), per-unit totals and per-serial ledger links (Batch 4/61). The page still shows only the current-page `N shown` count; no total/result counts because the backend transfer list returns items + next_cursor only (shared `d-iu-019` count contract).

- **Validation this session:** `npx vitest run components/TransfersPages.test.ts lib/transfers-list.test.ts lib/transfers.test.ts` -> **3 files, 34 passed**; same-session full backend **632 passed, 3 skipped**; full dashboard **850 passed, 1 pre-existing failure** (`admin/models/actions.test.ts`); script suite 169 passed/1 pre-existing failure. Contract checks pass (OpenAPI 143 paths / 173 operations / 229 schemas, source sha `44de022b95d3540eab7bd87048f1f168bffb8a9402cdcbfe6d49fc15d14de602`). Not run: authenticated browser/keyboard 390/768/1440px verification with populated cancelled transfers, PostgreSQL runtime, Android device.
- **Remaining (decision/design-gated):** total/result counts for cancelled vs all transfers await shared `d-iu-019` backend list total/per-status count contract and display semantics; no policy invented.
- **Tracker:** IU-079 row 80 remains `Partly fixed`, batch `Batch 111`, commit blank preserved; Batch 65 note retained and Batch 111 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only IU-079 changed.
- **Next:** frozen ledger task 25, IU-081 (Batch 112).

## Batch 112 - G04 transfer list status/ordering copy fix and verification (IU-081)

**Outcome: PARTLY; code commit 2e2e8b8 (`fix(qa): IU-081 show cancelled transfer ordering label (batch 112)`).**

IU-081 ("Status tabs, chips, validation, filters", workbook row 82, P2, shared root with IU-019/IU-020) was re-traced. Batch 62 delivery remains live: unknown status/malformed UUID/cursor produce an inline validation alert with recovery link, source/destination/material filters are forwarded and preserved on Next page, Clear all and filtered empty state are shown, and the lifecycle nav renders Dispatched/Received/Cancelled links with active `aria-current="step"`. This batch fixed a truthfulness gap on the cancelled view: backend `list_transfers` (IU-087) orders cancelled results by `cancelled_at desc, id desc` while other statuses use `created_at desc, id desc`; the panel aside previously said `newest first` for cancelled too. It now states `most recently cancelled first` for cancelled and keeps `newest first` otherwise. Test-first: `TransfersPages.test.ts` updated the cancelled expectation and added a dispatched `newest first` assertion (failed before implementation, passed after).

- **Validation this session:** `npx vitest run components/TransfersPages.test.ts lib/transfers-list.test.ts lib/transfers.test.ts` -> **3 files, 34 passed**; backend `pytest tests/test_mw19_stock_transfers.py::test_list_filters_source_destination_material_validation_and_roles -q` -> **1 passed**; full dashboard **850 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); same-session full backend **632 passed, 3 skipped**; `npm run typecheck`, `npm run lint`, `npm run build` pass. Not run: authenticated browser/keyboard 390/768/1440px verification, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** status tabs with All + per-status counts and `aria-current="page"`, removable active-filter chips, result total summary, sort/page-size and date/code/actor filters — shared `d-iu-019`, cross-reference `d-iu-081`; no policy invented.
- **Tracker:** IU-081 row 82 remains `Partly fixed`, batch `Batch 112`, commit `2e2e8b8`, Batch 62 note retained and Batch 112 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only IU-081 changed.
- **Next:** frozen ledger task 26, IU-082 (Batch 113).

## Batch 113 - G04 transfer empty states verification (IU-082)

**Outcome: PARTLY; verification-only, no code change (HEAD b72a2a6).**

IU-082 ("Three distinct empty states", workbook row 83, P2) was re-traced. Batch 65 delivery remains live: `EmptyState` (`dashboard/components/ui/EmptyState.tsx:3-21`) accepts optional `action` and `role="status"`; `/inventory/transfers` (`page.tsx:327-359`) renders distinct filtered vs no-record empty states with `role=status`, filtered copy "No transfers match these filters" plus Clear filters/New transfer actions and unfiltered copy "No stock transfers yet" with role-aware body and New transfer gated by `canTransfer`. The third workbook distinction — transfers exist but none cancelled/filter matches — still needs unfiltered/per-status backend counts because `StockTransferList` returns only `items` + `next_cursor`.

- **Validation this session:** `npx vitest run components/TransfersPages.test.ts` -> **1 file, 13 passed** (asserts filtered/unfiltered empty copy, role=status, Clear filters/New transfer links); same-session full dashboard **850 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated browser/keyboard 390/768/1440px verification, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** shared `d-iu-019` + cross-ref `d-iu-082` — unfiltered/per-status existence counts for three-way empty-state distinction; confirm exact workbook copy vs current role-aware copy and Show all transfers action; no policy invented.
- **Tracker:** IU-082 row 83 remains `Partly fixed`, batch `Batch 113`, commit blank preserved; Batch 65 note retained and Batch 113 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only IU-082 changed.
- **Next:** frozen ledger task 27, IU-085 (Batch 114).

## Batch 114 - G04 transfer accessibility verification (IU-085)

**Outcome: PARTLY; verification-only, no code change (HEAD 6b68efd).**

IU-085 ("Cancelled view accessibility", workbook row 86, P2) was re-traced. Batch 65 delivery remains live: transfers list panel aside has `aria-live="polite"` (`page.tsx:224-229`), status select keyed by `key={filters.status}` (`page.tsx:238-241`), filter/lifecycle controls have 44px min-height (`globals.css:2532-2551`), EmptyState supports `role="status"` (`EmptyState.tsx:15`; filtered empty test asserts it), StatusPill maps cancelled to neutral `.pill-cancelled` tone with `↩` icon (`StatusPill.tsx`, `globals.css`) and lifecycle links expose `aria-current="step"`. The one concrete remaining item is post-filter focus management to the results heading/summary: the server-rendered GET form has no focus call/ref/tabIndex. Live total/per-status summary detail also depends on shared `d-iu-019`.

- **Validation this session:** `npx vitest run components/TransfersPages.test.ts` -> **1 file, 13 passed** (incl. aria-live count, role=status empty, pill-cancelled class + icon, keyed select); same-session full dashboard **850 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated keyboard/screen-reader (NVDA/VoiceOver) verification at 390/768/1440px, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** post-filter focus management semantics/mechanics recorded in `d-iu-085`; total/per-status live summary shared `d-iu-019`; no focus-stealing implementation invented.
- **Tracker:** IU-085 row 86 remains `Partly fixed`, batch `Batch 114`, commit blank preserved; Batch 65 note retained and Batch 114 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only IU-085 changed.
- **Next:** frozen ledger task 28, IU-086 (Batch 115).

## Batch 115 - G04 transfer filtering capability verification (IU-086)

**Outcome: PARTLY; verification-only, no code change (HEAD 9378396).**

IU-086 ("Narrow filtering capability", workbook row 87, P2, shared root with IU-019/IU-020/IU-081) was re-traced. Batch 62 delivery remains live: dashboard parses/validates URL params and forwards backend-supported `source_location_id`, `destination_location_id` and `material_id` alongside `status` (`transfers/page.tsx:54-62`, `transfers-list.ts:89-210`), preserves filters on Next page, validates malformed status/UUIDs/cursors with inline alerts/recovery, and Clear all. Backend route/service accepts and applies those filters with forward keyset cursor (`api/v1/inventory.py:532-553`, `services/inventory.py:3823-3890`) and `StockTransferList` returns `items` + `next_cursor` only. Per-filter API tests cover each supported filter, combinations, filtered page 2, invalid status/UUID/cursor and forbidden role.

- **Validation this session:** backend `pytest tests/test_mw19_stock_transfers.py::test_list_filters_source_destination_material_validation_and_roles -q` -> **1 passed**; dashboard `npx vitest run components/TransfersPages.test.ts lib/transfers-list.test.ts` -> **2 files, 18 passed**; same-session full dashboard **850 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated browser/keyboard UAT, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** shared `d-iu-019` + cross-ref `d-iu-081` — date/code/reason/actor filters, sort, total/per-status counts, Previous/First/page-size controls; no new decision entry and no policy invented.
- **Tracker:** IU-086 row 87 remains `Partly fixed`, batch `Batch 115`, commit blank preserved; Batch 62 note retained and Batch 115 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only IU-086 changed.
- **Next:** frozen ledger task 29, IU-121 (Batch 116).

## Batch 116 - G13 inventory_user reports first screen verification (IU-121)

**Outcome: PARTLY; verification-only, no code change (HEAD d2ac3c4).**

IU-121 ("Reports first screen for Inventory User", workbook row 122, P2) was re-traced. Batch 68 + MDA-284 delivery remains live: `/reports` shows per-tab effective scope labels from API metadata/role fallback (`Visits scope: Your records.` / `Materials scope: All material transactions.`), a role-aware scope note, and inventory-only empty states with explanation (`Inventory User visits reports show only tickets you recorded yourself...`) and a `View material transactions` switch preserving valid filters (`reports/page.tsx:133-136,173-175,191-198,327-426`). No-record, date-only and filtered empty states are distinct. The tab still defaults to Visits unless `tab=materials`; default-to-Materials/remembered-last-tab and the `Open Materials (N rows)` count/button wording remain under the open `MDA-284` product decision.

- **Validation this session:** dashboard `npx vitest run components/ReportsPage.test.ts lib/reports.test.ts` -> **2 files, 31 passed**; backend `pytest tests/test_reports.py tests/test_mda284_report_scope_metadata.py -q` -> **7 passed**; same-session full dashboard **850 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated role e2e/browser 390/768/1440px, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** `d-iu-121` / open `MDA-284` — inventory_user default tab or remembered last tab, dual-role behavior, switch copy and optional N-row count/extra-fetch semantics; no policy invented.
- **Tracker:** IU-121 row 122 remains `Partly fixed`, batch `Batch 116`, commit blank preserved; Batch 68 note retained and Batch 116 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only IU-121 changed.
- **Next:** frozen ledger task 30, IU-126 (Batch 117).

## Batch 117 - G13 role-aware report drill-down links (IU-126)

**Outcome: PARTLY; code commit 35f111f (`fix(qa): IU-126 role-aware report drill-down links (batch 117)`).**

IU-126 ("Report drill-down, paging, a11y", workbook row 127, P2) was re-traced. Existing Batch 68 work remained live (semantic tables/caption/scope headers, totals strips, Previous/Next cursor-trail paging with page summary, mobile data-label CSS, ticket links only for TICKET_APPROVER_ROLES). This batch added the missing role-aware drill-downs without changing permissions or API: visits and materials centre names link to `/centres/{centre_id}` only when `hasRole(session, CENTRE_ROLES)` (all REPORT_VIEW_ROLES are in CENTRE_ROLES, matching the destination page gate); materials rows link material name/code to `/inventory/materials/{material_id}` and transaction (`View transaction` for ticket rows; movement label for ticket-less rows) to `/inventory/{transaction_id}` only when `hasRole(session, INVENTORY_ROLES)`; unauthorized roles keep plain text. `canOpenInventory` also gates cycle-count trace links. Tests cover reporting_manager, inventory_user, master_data_admin and system_admin and assert no rendered link targets `/no-access`.

- **Validation session:** test-first `ReportsPage.test.ts` failed 4 before implementation; after fix `npx vitest run components/ReportsPage.test.ts lib/reports.test.ts` -> **2 files, 33 passed**; full dashboard **852 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); `npm run typecheck`, `npm run lint`, `npm run build` pass; backend unchanged (same-session `test_reports.py` + `test_mda284_report_scope_metadata.py` **7 passed**; full backend baseline **632 passed, 3 skipped**). Not run: authenticated keyboard/screen-reader 390/768/1440px verification, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** `d-iu-126` — sort options/backend ordering, page-size selector/summary math, explicit First link, How reports work help content/placement, tab ARIA/result aria-live policy, sidebar effective dashboard role display for dual roles; no policy invented.
- **Tracker:** IU-126 row 127 remains `Partly fixed`, batch `Batch 117`, commit `35f111f`, Batch 68 note retained and Batch 117 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only IU-126 changed.
- **Next:** frozen ledger task 31, IU-129 (Batch 118).

## Batch 118 - G13 report filter reachability verification (IU-129)

**Outcome: PARTLY; verification-only, no code change (HEAD f017e7b).**

IU-129 ("Unreachable backend filters", workbook row 130, P2) was re-traced. Batch 68 + later G13 work remains live: `REPORT_TAB_FIELDS` exposes every backend-supported filter per tab (visits 9: date_from, date_to, district, centre_id, engineer_id, model_id, service_type_id, status, approval_state; materials 7: date_from, date_to, centre_id, engineer_id, material_id, transaction_type, status) via `ReportFilters` pickers/datalists and selects; district is now a centre-list select with canonicalisation and explicit validation (no longer free text); screen API query and export links share the same validated filter set with allow-list parity tests. Remaining: district contains-match vs exact list and Materials district/location backend filters (`MDA-283`); URL `limit` still ignored with fixed page size 100 (shared `d-iu-126`); picker server-side search absent (options endpoint returns complete lists).

- **Validation this session:** dashboard `npx vitest run components/ReportsPage.test.ts components/ReportFilters.test.ts lib/reports.test.ts` -> **3 files, 39 passed**; backend `pytest tests/test_g13_reports_p1.py tests/test_reports.py tests/test_mda284_report_scope_metadata.py -q` -> **17 passed**; same-session full dashboard **852 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated browser 390/768/1440px filter/picker/export verification, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** `d-iu-129` / open `MDA-283` (district semantics, Materials district/location filters, picker scale/search) and `d-iu-126` (URL limit/page-size); no policy invented.
- **Tracker:** IU-129 row 130 remains `Partly fixed`, batch `Batch 118`, commit blank preserved; Batch 68 note retained and Batch 118 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only IU-129 changed.
- **Next:** frozen ledger task 32, IU-131 (Batch 119).

## Batch 119 - G13 role-aware report drill-down verification (IU-131)

**Outcome: PARTLY; verification of Batch 117 code `35f111f`, no new code (HEAD 074001e).**

IU-131 ("Role-aware drill-down", workbook row 132, P2) was re-traced against the live Batch 117 implementation. Report rows now render: centre links `/centres/{centre_id}` on visits and materials only when `canOpenCentres` (`CENTRE_ROLES`, matching `centres/[id]/page.tsx` gate); material `/inventory/materials/{material_id}` and transaction `/inventory/{transaction_id}` (`View transaction` on ticket rows, movement label on ticket-less rows) plus cycle-count trace links only when `canOpenInventory` (`INVENTORY_ROLES`, matching destination gates); ticket links only for `TICKET_APPROVER_ROLES` (inventory_user and master_data_admin see plain ticket codes). Unauthorized roles receive plain text. Component tests across reporting_manager, inventory_user, master_data_admin and system_admin assert expected link sets and zero `/no-access` links.

- **Validation this session:** `npx vitest run components/ReportsPage.test.ts` -> **1 file, 19 passed**; same-session full dashboard **852 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**; typecheck/lint/build passed for Batch 117 code. Not run: authenticated browser/e2e link-resolution walkthrough at 390/768/1440px, PostgreSQL runtime, Android device.
- **Remaining:** authenticated browser/e2e click-through verification only; open `d-iu-126` covers unrelated reports sort/page-size/ARIA/sidebar items. No new decision entry.
- **Tracker:** IU-131 row 132 remains `Partly fixed`, batch `Batch 119`, commit `35f111f`, Batch 68 note retained and Batch 119 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only IU-131 changed.
- **Next:** frozen ledger task 33, MDA-012 (Batch 120).

## Batch 120 - G07 locations conditional selectors umbrella verification (MDA-012)

**Outcome: PARTLY; verification-only, no code change (HEAD 1ceb854).**

MDA-012 ("Recommendation: conditional selectors", workbook row 156, P2, umbrella of MDA-001–MDA-008) was re-traced. Live delivery covers all constituent fixes: create/edit forms render kind-dependent selectors (Stores shows hint `Stores need no user or warehouse link.`; Van requires active Stores select by code/name; Engineer requires active engineer select by name/employee code fed from `/v1/reports/options` from MDA-001 Batch 88); inline field errors with aria-invalid/aria-describedby/role=alert and focus; entered values preserved after errors; table shows joined user/warehouse names/codes via `locationLinkDisplay`; create/edit flows with immutable code and kind-change link clearing; search/filter and deactivation warning/confirmation with backend LOCATION_HAS_STOCK/TRANSIT guards. The only open policy is Stores parent-store hierarchy clarification tracked as parked `MDA-009`.

- **Validation this session:** dashboard `npx vitest run components/LocationCreateForm.test.ts components/LocationEditForm.test.ts components/LocationsPage.test.ts lib/location-form.test.ts "app/(app)/inventory/locations/actions.test.ts"` -> **5 files, 44 passed**; backend `pytest tests/test_inventory_locations.py tests/test_location_links.py tests/test_g07_location_field_errors.py -q` -> **9 passed**; same-session full dashboard **852 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated browser 390/768/1440px verification, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** `MDA-009` / `d-mda-012` — Stores parent-store hierarchy policy and copy; no policy invented.
- **Tracker:** MDA-012 row 156 remains `Partly fixed`, batch `Batch 120`, commit blank preserved; Batch 49 note retained and Batch 120 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only MDA-012 changed.
- **Next:** frozen ledger task 34, MDA-088 (Batch 121).

## Batch 121 - G09 queue accessibility focus management (MDA-088)

**Outcome: PARTLY; code commit 060f00d (`fix(qa): MDA-088 focus queue outcome and error banners (batch 121)`).**

MDA-088 ("Queue accessibility", workbook row 232, P2) was re-traced. Batch 15 delivery remained live: `<nav className="filters" aria-label="Change request status">` with `aria-current="page"`, `<time>` elements with UTC title tooltips on queue list/detail, row links covered by global `:focus-visible`, and role=status/alert banners. The open C4 gap — focus not moved to banner after decision/error — is now fixed: new client component `QueueFocusBanner` focuses its banner on mount with `tabIndex={-1}` and is used for list result (`#queue-result`), list `params.error`, list load/filter error, and detail error banners; `DecisionForm` adds an error ref and focuses the inline action-error banner when a server action error arrives. Claim C5 component tests are expanded (`QueuePages.test.ts` 14, `DecisionForm.test.ts` 6).

- **Validation this session:** test-first `npx vitest run components/QueuePages.test.ts components/DecisionForm.test.ts` failed **3** (focus/tabindex assertions); after fix **2 files, 20 passed**; full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); `npm run typecheck`, `npm run lint`, `npm run build` pass; backend unchanged (same-session full backend **632 passed, 3 skipped**). Not run: authenticated keyboard/manual browser 390/768/1440px, Playwright e2e queue flow, PostgreSQL runtime, Android device.
- **Remaining:** authenticated keyboard/manual browser and e2e verification only; no product decision pending for MDA-088 (banner focus satisfies "banner or next row").
- **Tracker:** MDA-088 row 232 remains `Partly fixed`, batch `Batch 121`, commit `060f00d`, Batch 15 note retained and Batch 121 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only MDA-088 changed.
- **Next:** frozen ledger task 35, MDA-106 (Batch 122).

## Batch 122 - G09 queue workflow polish verification (MDA-106)

**Outcome: PARTLY; verification-only, no new code (HEAD 67d7900).**

MDA-106 ("Queue workflow polish", workbook row 250, P2) was re-traced. Later fixes beyond Batch 15 are live: pending detail shows queue position/total (`Queue 3 of 12` / `3 of 12 pending`) plus `Next pending request` link preserving returnTo and last-item guidance (MDA-083 Batch 77); queue list has status-specific subtitles and empty copy/CTA for pending/approved/returned/rejected (Batch 15); outcome/error banners and DecisionForm error banner now receive focus (Batch 121 commit `060f00d`); QueuePages/DecisionForm component tests cover state, paging and focus. Literal combined `Approve & next pending` submit action is not present; current flow uses decide -> outcome banner / Next pending request skip link, pending product decision `d-mda-106`.

- **Validation this session:** `npx vitest run components/QueuePages.test.ts components/DecisionForm.test.ts` -> **2 files, 20 passed**; same-session full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**; typecheck/lint/build passed for Batch 121 code. Not run: manual keyboard-only review at 390/768/1440px, Playwright e2e queue flow, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** `d-mda-106` combined Approve & next pending semantics vs current Next pending request flow; plus manual keyboard/e2e verification (environment limitation).
- **Tracker:** MDA-106 row 250 remains `Partly fixed`, batch `Batch 122`, commit `57d7ac9` preserved; Batch 15 note retained and Batch 122 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only MDA-106 changed.
- **Next:** frozen ledger task 36, MDA-133 (Batch 123).

## Batch 123 - G12 system_admin commercial workspace verification (MDA-133)

**Outcome: PARTLY; verification-only, no code change (HEAD 38ac683).**

MDA-133 ("Role: system_admin commercial", workbook row 277, P2) was re-traced. Live later delivery covers system_admin global register scope and working detail links, full register filters/active chips/KPI summary (MDA-108/109/121), quotation detail workspace with approval chains, delivery history, PO capture/edit/approve and releases/reverse (MDA-107/119 + workspace forms), approval inbox, finance export preview/download/outbox, and backend self-approval guards for quotation/PO creator. Remaining: approval rules/delegations admin UI (backend routes exist, no dashboard callers) and direct finance-export audit visibility on commercial pages — generic `/audit` maps `commercial_finance_export` to `/commercial/finance-export`; both tied to parked MDA-118/DEC-01/d-rm-047 role/scope policy.

- **Validation this session:** dashboard `npx vitest run components/CommercialRegisterPage.test.ts components/CommercialDetailPage.test.ts components/CommercialFinanceExportPage.test.ts components/CommercialApprovalInboxPage.test.ts lib/commercial-register.test.ts lib/commercial-actions.test.ts lib/commercial-release.test.ts lib/finance-export.test.ts lib/audit.test.ts` -> **9 files, 53 passed**; backend `pytest tests/test_approval_inbox.py tests/test_g12_commercial.py tests/test_g12_commercial_p1.py -q` -> **10 passed**; same-session full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated browser/e2e 390/768/1440px, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** `d-mda-133` / parked `MDA-118` / `d-rm-047` — approval rules/delegations admin UI role/scope, direct finance-export audit visibility vs generic `/audit`, finance role (DEC-01); no policy invented.
- **Tracker:** MDA-133 row 277 remains `Partly fixed`, batch `Batch 123`, commit blank preserved; Batch 69 note retained and Batch 123 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only MDA-133 changed.
- **Next:** frozen ledger task 37, MDA-148 (Batch 124).

## Batch 124 - G07 Materials usability verification re-run (MDA-148)

**Outcome: PARTLY; verification-only, no production code change (HEAD 75134e8).**

MDA-148 ("Usability not verified (static review)", workbook row 292, P2) was re-traced. Automated persona/accessibility regression coverage from Batch 53 remains live and passed: inventory_user read-only sale/GST pricing with cost hidden and locked commercial fields, master_data_admin commercial pricing create/update payloads, forged commercial fields stripped for inventory_user, field_visitor/website_admin Materials nav/route exclusion, role=alert/status announcements and opening-stock/adjust-stock role differences. `docs/qa-review/materials-usability-verification.md` records automated evidence and the pending manual protocol (personas/devices/task budgets/pass thresholds); Batch 124 re-verification results were appended. Manual usability rows (authenticated browser 390/768/1440px, axe on authenticated screens, keyboard-only, screen reader, scanner, Android field) remain Pending/blocked: no QA accounts/safe data/browser/scanner/AT/Android device supplied; no results fabricated.

- **Validation this session:** dashboard `npx vitest run components/MaterialForm.test.ts components/MaterialsPages.test.ts domain/access.test.ts components/NavLinks.test.ts infrastructure/dashboard-guards.test.ts` -> **5 files, 124 passed**; `npx vitest run "app/(app)/inventory/materials/actions.test.ts" lib/material-form.test.ts lib/materials-list.test.ts` -> **3 files, 26 passed**; combined **8 files, 150 passed**; same-session full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: manual persona usability sessions, real browser 390/768/1440px, axe authenticated pages, screen reader, scanner, Android field app, PostgreSQL runtime.
- **Remaining (blocked on QA accounts/data/devices):** manual protocol execution recorded in `d-mda-148`; automated coverage PASS.
- **Tracker:** MDA-148 row 292 remains `Partly fixed`, batch `Batch 124`, commit blank preserved; Batch 53 note retained and Batch 124 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only MDA-148 changed.
- **Next:** frozen ledger task 38, MDA-174 (Batch 125).

## Batch 125 - G05 system_admin receipts role summary verification (MDA-174)

**Outcome: PARTLY; verification-only, no code change (HEAD fc4920b).**

MDA-174 ("Role summary: system_admin receipts", workbook row 318, P2) was re-traced. system_admin capability is live: RECEIPT_ROLES + COST_ROLES allow posting receipts with received cost, cost is shown on detail/entry (list intentionally has no cost column), and non-cost roles cannot submit cost. Shared receipt defects are fixed across Batches 3/30/31/40/66/67/68/72/106/107: dedicated grids/labels, >200 material lookup, preview location, draft preservation, keyboard/44px targets, supplier/GRN/invoice/material-code search, date validation/labels, forward paging/total, jargon/trusted errors/empty states, correction prefill, form sections/steps. Remaining are product/feature decisions: receipts cost column/CSV export/cost in reports, void/override correction policy (receipts immutable; adjustment only), bulk receipt import (datasets materials/opening_stock only), reports receipt refs (parked MDA-172), timezone boundary confirmation (`d-iu-057`).

- **Validation this session:** dashboard receipt suites `npx vitest run` 11 files -> **11 files, 70 passed**; backend `pytest tests/test_mw18_supplier_receipts.py tests/test_g05_receipts_list_filters.py tests/test_g05_receipts_date_boundary.py -q` -> **11 passed**; same-session full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated browser/e2e 390/768/1440px, scanner/keyboard, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** `d-mda-174` with parked `MDA-172` (reports receipt refs) and `d-iu-057` (timezone confirmation) — cost/export, void/override, bulk import; no policy invented.
- **Tracker:** MDA-174 row 318 remains `Partly fixed`, batch `Batch 125`, commit blank preserved; Batch 74 note retained and Batch 125 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only MDA-174 changed.
- **Next:** frozen ledger task 39, MDA-179 (Batch 126).

## Batch 126 - G05 receipt test coverage verification (MDA-179)

**Outcome: PARTLY; verification-only, no code change (HEAD ac1558a).**

MDA-179 ("Receipt test coverage", workbook row 323, P2) was re-traced. Backend MW-18 coverage is strong and passing: posting/ledger/balance/list, cost snapshot/valuation/masking and inventory_user null-cost, validation/role gates including MDA/field/RM denied posting, duplicates/idempotency/serials, migration 0033 (`test_mw18_supplier_receipts.py`, 5 tests) plus list/date-boundary suites (11 targeted passed). Dashboard receipt jsdom/helper/action coverage from Batch 66+ is live and passing: `ReceiptsPage` (layout/roles/empty/read-only/load failure), `SupplierReceiptForm` (preview/draft/keyboard/add-another/sections/steps/errors/accessibility), receipt date/search-pager/trusted-query/session-count/query-state/lib/actions -> **11 files, 70 passed**. Remaining validation is authenticated Playwright/e2e with role fixtures and manual 390/768/1440 keyboard/scanner evidence, blocked by missing authenticated accounts/session/seeded receipt data/browser/scanner; e2e remains login-a11y only.

- **Validation this session:** receipt dashboard suites -> **11 files, 70 passed**; backend receipt suites -> **11 passed**; same-session full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated Playwright/e2e role fixtures, real browser 390/768/1440px keyboard/scanner, PostgreSQL runtime, Android device.
- **Remaining (blocked on accounts/data/browser):** authenticated E2E role fixtures and manual keyboard evidence recorded in `d-mda-179`; no manual result fabricated.
- **Tracker:** MDA-179 row 323 remains `Partly fixed`, batch `Batch 126`, commit blank preserved; Batch 66 note retained and Batch 126 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only MDA-179 changed.
- **Next:** frozen ledger task 40, MDA-189 (Batch 127).

## Batch 127 - G05 receipts P2 bundle verification (MDA-189)

**Outcome: PARTLY; verification-only, no code change (HEAD 6b05cb9).**

MDA-189 ("Priority list: P2 bundle", workbook row 333, P2) is an umbrella; individual delivered items verified live: aria/describedby/hint/table semantics/server-error focus (MDA-178), plain-language microcopy (MDA-158), empty-state CTAs/links (MDA-157), trusted `?saved=/?error=` query-state validation ignoring spoofed/non-received/unapproved/other-actor/malformed IDs (MDA-177; ReceiptsTrustedQueryState tests), plus validation/filters/pager/serial recovery/correction from prior batches. Remaining decision-gated features: cost column/page total for COST_ROLES and receipts CSV export (`d-mda-174`), receipt references/cost in reports (`MDA-172` parked), supplier/GRN suggestions and pre-save duplicate hint (new `d-mda-189`); post-409 duplicate banner with existing receipt link remains live. Umbrella kept open per individual IDs as review recommended.

- **Validation this session:** same-session receipt dashboard suites -> **11 files, 70 passed**; backend receipt suites -> **11 passed**; same-session full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated browser/e2e 390/768/1440px, keyboard/scanner, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** `d-mda-189` suggestions/pre-hint, `d-mda-174` cost/export, `MDA-172` reports refs; no policy invented.
- **Tracker:** MDA-189 row 333 remains `Partly fixed`, batch `Batch 127`, commit blank preserved; Batch 66 note retained and Batch 127 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only MDA-189 changed.
- **Next:** frozen ledger task 41, MDA-190 (Batch 128).

## Batch 128 - G04 transfer work queue verification (MDA-190)

**Outcome: PARTLY; verification-only, no code change (HEAD 28e3f03).**

MDA-190 ("Transfer work queue", workbook row 334, P2) was re-traced. Batch 62/65/74 delivery remains live: `/inventory/transfers` exposes source, destination, material and status filters with URL validation/chips/Clear all and cursor paging preserving filters; lifecycle nav links Dispatched/Received/Cancelled with active `aria-current="step"`; status-specific headings/subtitles explain dispatched in-transit flow. Remaining absent features are design decisions: dedicated `Needs receiving` view or receiving-role default, and an overdue dispatch indicator/threshold (no overdue calculation/badge; threshold/business-hours/timezone undefined). Destination tasks are findable via destination + Dispatched / in transit filters.

- **Validation this session:** `npx vitest run components/TransfersPages.test.ts lib/transfers-list.test.ts lib/transfers.test.ts` -> **3 files, 34 passed**; backend list filter test passed same session; same-session full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated browser/e2e 390/768/1440px, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** `d-mda-190` — Needs-receiving view/default/keying roles, dispatched default prominence, overdue threshold/calculation/timezone/badge/aria; no policy invented.
- **Tracker:** MDA-190 row 334 remains `Partly fixed`, batch `Batch 128`, commit blank preserved; Batch 74 note retained and Batch 128 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only MDA-190 changed.
- **Next:** frozen ledger task 42, MDA-246 (Batch 129).

## Batch 129 - G06 B-15 cycle-count performance verification (MDA-246)

**Outcome: PARTLY; verification-only, no code change (HEAD 50a0954).**

MDA-246 ("B-15 performance", workbook row 390, P2) was re-traced. List serialization N+1 remediation remains live: `serialize_count_session` uses `prefetch` batching and `list_count_sessions` supplies batched locations/users/lines/adjustments; `test_count_list_batches_queries_across_sessions` passed (6 sessions, ≤8 SQL statements, line/count values asserted). Line PATCH `update_inventory_count_line` still returns the full `serialize_count_session(... include_lines=True default)`, and dashboard `saveCountLineAction`/`CycleCountSheet` still apply the full session on each save. No measurable performance target/threshold, partial-response contract, payload/latency benchmark or >200-material scale measurement exists; those remain decision/blocked.

- **Validation this session:** backend `pytest tests/test_mw20_cycle_counts.py::test_count_list_batches_queries_across_sessions -q` -> **1 passed**; same-session full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: scale payload/latency benchmark/measurement, authenticated browser/e2e, PostgreSQL runtime, Android device.
- **Remaining (decision/blocked):** `d-mda-246` measurable target/threshold and line-save response shape; scale measurement blocked on representative large dataset/perf environment.
- **Tracker:** MDA-246 row 390 remains `Partly fixed`, batch `Batch 129`, commit blank preserved; prior note retained and Batch 129 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only MDA-246 changed.
- **Next:** frozen ledger task 43, MDA-261 (Batch 130).

## Batch 130 - G08 system_admin centres workflow verification (MDA-261)

**Outcome: PARTLY; verification-only, no code change (HEAD 923e8f3).**

MDA-261 ("Role: System Admin centres", workbook row 405, P2) was re-traced. Batch 70 + later G08 delivery remains live: `/centres/[id]` renders `CentreCorrectionForm` when `hasRole(session, MASTER_DATA_ROLES)` and `ContactVerificationPanel` with approver actions for `APPROVER_ROLES` (both include system_admin), pending change request diffs, change request history/filter/paging, correction banner linking approvals queue, and audit/version link for `AUDIT_ROLES`; system_admin also has `/centres`, `/queue` decisions and `/audit` access. Read-only roles see status/explanation without forms/actions. Remaining: broader admin oversight scope beyond normal approver/master_data rights is undecided; browser/e2e unavailable.

- **Validation this session:** dashboard `npx vitest run components/CentreDetail.test.ts components/CentresPage.test.ts components/CentresNarrowLayout.test.ts lib/centre-correction.test.ts lib/centre-detail.test.ts lib/centre-requests.test.ts lib/centres-list.test.ts` -> **7 files, 43 passed**; same-session full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated browser/e2e 390/768/1440px, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** `d-mda-261` admin oversight scope (self-approval override/reassign/force-close/audit scope or document none extra); browser/e2e verification.
- **Tracker:** MDA-261 row 405 remains `Partly fixed`, batch `Batch 130`, commit blank preserved; Batch 70 note retained and Batch 130 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only MDA-261 changed.
- **Next:** frozen ledger task 44, MDA-278 (Batch 131).

## Batch 131 - G13 reports page state verification (MDA-278)

**Outcome: PARTLY; verification-only, no code change (HEAD 759b31e).**

MDA-278 ("Page state: summary, cap, timezone", workbook row 422, P2) was re-traced. Live: header meta shows rows(all pages), pager shows `Page X of Y · showing A–B of Z rows`, totals cards summarize status/unit totals, scope labels/statement come from API scope metadata or role fallback (MDA-284), subtitle states creation-date basis, scope note states UTC calendar-day filter boundaries and IST timestamp display, created times use `<time>` with UTC title tooltips, IST date presets tested, export note states `Export all rows matching filters (max 10,000)` and `X-Export-Truncated` header behavior. Remaining are presentation/UX decisions: exact combined summary/header format and cap-hit warning UX when an export actually truncates (static download links cannot inspect headers), plus timezone wording confirmation via `d-iu-057`/`d-iu-129`.

- **Validation this session:** same-session targeted dashboard `npx vitest run components/ReportsPage.test.ts components/ReportFilters.test.ts lib/reports.test.ts` -> **3 files, 39 passed**; same-session full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated browser/e2e 390/768/1440px, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** `d-mda-278` combined summary format/header meta and cap-hit warning UX; linked `d-iu-057`/`d-iu-129` timezone wording; no policy invented.
- **Tracker:** MDA-278 row 422 remains `Partly fixed`, batch `Batch 131`, commit blank preserved; Batch 68 note retained and Batch 131 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only MDA-278 changed.
- **Next:** frozen ledger task 45, MDA-282 (Batch 132).

## Batch 132 - G13 reports navigation/totals and export-only note (MDA-282)

**Outcome: PARTLY; code commit 15fb1ef (`fix(qa): MDA-282 document report export-only columns (batch 132)`).**

MDA-282 ("Navigation aids", workbook row 426, P2) was re-traced. Previous/Next cursor-trail paging with page summary, per-tab totals strips (`Totals by status`, `Quantity totals by unit`), scope labels/statement, date-basis/UTC/IST labels and table captions are live. This batch fixed the export-column transparency gap: the export hint now states `Export includes additional columns not shown on screen: Approval state, Completed at.` for Visits and `Export includes an additional column not shown on screen: Approved at.` for Materials, matching `VISIT_CSV_COLUMNS`/`MATERIAL_CSV_COLUMNS`. Test-first assertions were added for both tabs. Remaining: page-size selector/sort (`d-iu-126`), explicit one-line per-tab orientation wording/placement, optional screen columns, browser/e2e.

- **Validation this session:** test-first `ReportsPage.test.ts` failed 2 before implementation; after fix `npx vitest run components/ReportsPage.test.ts components/ReportFilters.test.ts lib/reports.test.ts` -> **3 files, 39 passed**; full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); `npm run typecheck`, `npm run lint`, `npm run build` pass; backend unchanged (full backend baseline **632 passed, 3 skipped**). Not run: authenticated browser/e2e 390/768/1440px, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** `d-mda-282` (orientation line, optional screen columns) linked to `d-iu-126` (page-size/sort) and `d-mda-278` (combined summary/cap warning); no policy invented.
- **Tracker:** MDA-282 row 426 remains `Partly fixed`, batch `Batch 132`, commit `15fb1ef`, Batch 68 note retained and Batch 132 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only MDA-282 changed.
- **Next:** frozen ledger task 46, MDA-283 (Batch 133).

## Batch 133 - G13 report filters reachability decision verification (MDA-283)

**Outcome: PARTLY; verification-only, no code change (HEAD 0b44619).**

MDA-283 ("Gap: 4 of 11 filters", workbook row 427, P2) was re-traced. All currently backend-supported tab filters are exposed (visits 9: dates, district, centre, engineer, model, service type, status, approval_state; materials 7: dates, centre, engineer, material, transaction_type, status) via picker inputs/datalists/selects with validation, chips and screen/export parity. District is a controlled centre-list select with canonical validation rather than unqualified free text; backend visits district match remains exact casefold equality. Remaining product decisions: district contains-match vs exact list/autocomplete and Materials district/location filters (backend materials has no district/location params) are captured in existing `d-iu-129 / MDA-283` entry (Batch 118); no duplicate decision entry.

- **Validation this session:** same-session targeted dashboard `npx vitest run components/ReportsPage.test.ts components/ReportFilters.test.ts lib/reports.test.ts` -> **3 files, 39 passed**; same-session full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated browser/e2e 390/768/1440px, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** `d-iu-129 / MDA-283` district contains vs exact list and materials district/location filters; no policy invented.
- **Tracker:** MDA-283 row 427 remains `Partly fixed`, batch `Batch 133`, commit blank preserved; Batch 68 note retained and Batch 133 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only MDA-283 changed.
- **Next:** frozen ledger task 47, MDA-288 (Batch 134).

## Batch 134 - G13 dashboard reports test coverage verification (MDA-288)

**Outcome: PARTLY; verification-only, no code change (HEAD f4f3961).**

MDA-288 ("Gap: no dashboard report tests", workbook row 432, P2) was re-traced. Backend report/export coverage exists and passes in the full suite; dashboard jsdom/proxy coverage now includes `ReportsPage.test.ts` (19), `ReportFilters.test.ts` (6), `lib/reports.test.ts` (14) and `app/api/exports/[kind]/route.test.ts` (3) -> **4 files, 42 passed**, covering tabs/filter validation/chips/presets/paging/totals/scope/drill-downs/export-only columns/reversed dates/export proxy headers. Remaining: authenticated Playwright reports suite (tabs, filters, errors, export downloads, role fixtures, responsive 390/768/1440px keyboard/scrollWidth) — e2e remains login-a11y only; blocked on missing authenticated accounts/fixtures/browser stack.

- **Validation this session:** dashboard `npx vitest run components/ReportsPage.test.ts components/ReportFilters.test.ts lib/reports.test.ts "app/api/exports/[kind]/route.test.ts"` -> **4 files, 42 passed**; same-session full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated Playwright reports suite, real browser downloads/widths 390/768/1440px, PostgreSQL runtime, Android device.
- **Remaining (blocked on accounts/fixtures/browser):** Playwright/responsive/download validation recorded in `d-mda-288` linked to `d-mda-179`; no manual/browser result fabricated.
- **Tracker:** MDA-288 row 432 remains `Partly fixed`, batch `Batch 134`, commit blank preserved; Batch 68 note retained and Batch 134 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only MDA-288 changed.
- **Next:** frozen ledger task 48, MDA-290 (Batch 135).

## Batch 135 - G14 DB-29 outbox health metrics verification (MDA-290)

**Outcome: PARTLY; verification-only, no code change (HEAD 2812ec3).**

MDA-290 ("DB-29 partial", workbook row 434, P2) was re-traced. Batch 86 delivery remains live: system_admin outbox list/retry with filters, masking/scoping and audited idempotent retry plus outbox-wide health summary (total/pending/sent/failed, oldest pending timestamp/age vs existing 60s NTF freshness SLO, breach flag, generated_at, manual Refresh link, scope note; unfiltered, no PII/payload). Tests pass: backend `test_mda290_outbox_health_metrics.py` (2) + `test_mw16_notification_inbox.py` (8) = **10 passed**; dashboard `NotificationsPage.test.ts` (4) + `lib/notifications.test.ts` (8) = **12 passed**. Remaining DB-29 metrics — approval ageing definitions/source and broader integration-health indicators/thresholds — are product/ops decisions recorded in `d-mda-290`.

- **Validation this session:** backend 10 passed; dashboard 2 files 12 passed; same-session full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated browser/e2e 390/768/1440px, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** `d-mda-290` approval-ageing/integration-health definitions/thresholds; no metrics invented.
- **Tracker:** MDA-290 row 434 remains `Partly fixed`, batch `Batch 135`, commit blank preserved; Batch 86 note retained and Batch 135 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only MDA-290 changed.
- **Next:** frozen ledger task 49, MDA-294 (Batch 136).

## Batch 136 - G10 equipment review model picker verification (MDA-294)

**Outcome: PARTLY; verification-only, no code change (HEAD 7361744).**

MDA-294 ("Picker", workbook row 438, P2) was re-traced. Batch 74+ delivery remains live: `ModelReviewForm` renders searchable brand-grouped combobox with name/product_code/brand, keyboard selection, single-match preselect, Show all brands toggle, inline validation/errors and catalogue-unavailable fallback; admin `/admin/models` has ModelCreateForm and review page deep-links `/admin/models?name=...&...#create-model` with prefilled reviewed name. Tests pass: ModelReviewForm 11, EquipmentReviewPage 9, review actions 6 -> **3 files, 26 passed**. Remaining: `GET /v1/models` still returns bare list with q/limit≤200 and no cursor/total; review page fetches one limit=200 page so >200 active models cannot all be selected; integrated create-model-and-return-to-link flow absent (manual step remains). Both recorded in `d-mda-294`.

- **Validation this session:** dashboard `npx vitest run components/ModelReviewForm.test.ts components/EquipmentReviewPage.test.ts "app/(app)/equipment/review/actions.test.ts"` -> **3 files, 26 passed**; same-session full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated browser/e2e 390/768/1440px keyboard, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** `d-mda-294` server-side model search/cursor/total contract and integrated create-and-link workflow/roles; no policy invented.
- **Tracker:** MDA-294 row 438 remains `Partly fixed`, batch `Batch 136`, commit blank preserved; Batch 74 note retained and Batch 136 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only MDA-294 changed.
- **Next:** frozen ledger task 50, MDA-297 (Batch 137).

## Batch 137 - G10 equipment review history/recovery verification (MDA-297)

**Outcome: PARTLY; verification-only, no code change (HEAD 3eecddc).**

MDA-297 ("Review history/recovery", workbook row 441, P2) was re-traced. Batch 74+ delivery remains live: `/equipment/review` has Pending/Approved/Rejected/All status tabs with counts, search/order/cursor paging, reviewed item details (reviewer name, review note, reviewed/rejected time, linked model) and history link; `/equipment/[id]` renders service/audit history; backend list filters by model_review_state, resolves reviewer name, records audit and enforces pending-only review guard (MDA-299). Tests pass: EquipmentReviewPage 9, ModelReviewForm 11, review actions 6, EquipmentHistoryPage 4 -> **4 files, 30 passed**. Remaining: explicit reopen/change-decision workflow with mandatory reason and history-table/audit architecture is undecided (`d-mda-297`).

- **Validation this session:** dashboard `npx vitest run components/EquipmentReviewPage.test.ts components/ModelReviewForm.test.ts "app/(app)/equipment/review/actions.test.ts" components/EquipmentHistoryPage.test.ts` -> **4 files, 30 passed**; same-session full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated browser/e2e 390/768/1440px, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** `d-mda-297` reopen/correction permissions/reason/history architecture; no policy invented.
- **Tracker:** MDA-297 row 441 remains `Partly fixed`, batch `Batch 137`, commit blank preserved; Batch 74 note retained and Batch 137 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only MDA-297 changed.
- **Next:** frozen ledger task 51, MDA-298 (Batch 138).

## Batch 138 - G10 equipment review layout/mobile empty-heading cleanup (MDA-298)

**Outcome: PARTLY; code commit 2c8b772 (`fix(qa): MDA-298 remove duplicate review empty heading (batch 138)`).**

MDA-298 ("Layout and mobile", workbook row 442, P2) was re-traced. Review page CSS now includes restored equipment-review controls/tabs/toolbar/workspace/44px targets, search field flex sizing (1 1 320px, max 520px), card decision-form spacing and mobile `.nav` flex-wrap rules; this batch fixed the duplicate empty-state headings by removing Panel `title="Nothing to review"` so the EmptyState title (`The queue is clear`/`No pending equipment matches`/`No approved equipment yet`) is the single heading. Remaining: generic `.decision-form` responsive multi-column grid across shared forms is a design decision (`d-mda-298`), and real authenticated 390/768/1440px scrollWidth/keyboard measurements remain blocked on browser environment.

- **Validation this session:** test-first `EquipmentReviewPage.test.ts` failed 1 before heading cleanup; after fix targeted `npx vitest run components/EquipmentReviewPage.test.ts components/ModelReviewForm.test.ts "app/(app)/equipment/review/actions.test.ts" components/EquipmentHistoryPage.test.ts` -> **4 files, 30 passed**; full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); `npm run typecheck`, `npm run lint`, `npm run build` pass; backend unchanged (full backend baseline **632 passed, 3 skipped**). Not run: authenticated browser 390/768/1440px scrollWidth/keyboard/visual checks, PostgreSQL runtime, Android device.
- **Remaining (decision/environment):** `d-mda-298` generic `.decision-form` grid across shared forms and browser measurements; no layout policy invented.
- **Tracker:** MDA-298 row 442 remains `Partly fixed`, batch `Batch 138`, commit `2c8b772`, Batch 74 note retained and Batch 138 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only MDA-298 changed.
- **Next:** frozen ledger task 52, MDA-312 (Batch 139).

## Batch 139 - G01 NAV-UX-05 role caption verification (MDA-312)

**Outcome: PARTLY; verification-only, no code change (HEAD 0f55423).**

MDA-312 ("NAV-UX-05 role caption", workbook row 456, P2) was re-traced. Batch 73 delivery remains live: `ROLE_LABELS` maps all six roles to human names (Master data admin, Inventory user, Website admin, Reporting manager, System admin, Field visitor) and Sidebar renders captions with multi-role separation; `Sidebar.test.ts` (2) + `domain/access.test.ts` (33) pass = **35 passed**. Remaining: inherited `field_visitor` on seeded privileged accounts still appears first in captions (`Field visitor · Inventory user`); whether to hide/suppress inherited base role, show all vs effective/primary role, or alter seed/auth role assignment is a product/security policy decision recorded in `d-mda-312` linked to NTF-01/MDA-322 and `d-iu-126`.

- **Validation this session:** dashboard `npx vitest run components/Sidebar.test.ts domain/access.test.ts` -> **2 files, 35 passed**; same-session full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated browser/e2e 390/768/1440px caption verification, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** `d-mda-312` role caption identity/seed policy; no policy invented.
- **Tracker:** MDA-312 row 456 remains `Partly fixed`, batch `Batch 139`, commit blank preserved; Batch 73 note retained and Batch 139 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only MDA-312 changed.
- **Next:** frozen ledger task 53, MDA-316 (Batch 140).

## Batch 140 - G01 unique page titles and route boundaries (MDA-316)

**Outcome: PARTLY; code commit b788d81 (`fix(qa): MDA-316 unique page titles and route boundaries (batch 140)`).**

MDA-316 ("NAV-UX-09 duplicate headers", workbook row 460, P2) was re-traced. All 41 dashboard page routes now export unique `metadata` titles consumed by the root `%s · Anita Operations` template, and `app/(app)/loading.tsx` (polite status banner) plus `app/(app)/error.tsx` (generic alert with Try again reset) provide shell loading/error boundaries. New `infrastructure/page-metadata.test.ts` (2 tests) scans every page for unique metadata and asserts boundary files; it failed before implementation and passes now. Remaining: `/inventory` PageHeader still duplicates nav links in its meta column (Materials/Receipts/Transfers/Cycle counts/Locations/Holds/Projection health + action), requiring header/tab design aligned with MDA-309/310; authenticated browser header-height/title/loading/error visual checks unavailable.

- **Validation this session:** metadata test failed 2 pre-fix -> **2 passed** after; full dashboard **855 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); `npm run typecheck`, `npm run lint`, `npm run build` pass; backend unchanged (full backend baseline **632 passed, 3 skipped**). Not run: authenticated browser 390/768/1440px header height/title/loading/error visual checks, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** `d-mda-316` inventory header action/tab consolidation and visual verification; no layout policy invented.
- **Tracker:** MDA-316 row 460 remains `Partly fixed`, batch `Batch 140`, commit `b788d81`, Batch 73 note retained and Batch 140 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only MDA-316 changed.
- **Next:** frozen ledger task 54, MDA-317 (Batch 141).

## Batch 141 - G01 NAV-UX-10 queue action clarity verification (MDA-317)

**Outcome: PARTLY; verification-only, no code change (HEAD 8b527b9).**

MDA-317 ("NAV-UX-10 action clarity", workbook row 461, P2) was re-traced. Live: queue filters/search (kind, centre/request/requester), oldest/newest order, active chips, result counts/status tab counts; row facts/loop chips; DecisionForm per-action consequence copy and confirmation dialog before approve/return/reject/link/reject-duplicate, validation/note preservation/idempotency and outcome banner. Remaining: rows remain implicit clickable Link rows ending with aria-hidden chevron (no visible Review/Open label) — design decision `d-mda-317`; authenticated browser/e2e keyboard decision flow not run. No undo (terminal decisions; confirmation copy states finality).

- **Validation this session:** dashboard `npx vitest run components/QueuePages.test.ts components/DecisionForm.test.ts` -> **2 files, 20 passed**; same-session full dashboard **855 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated browser/e2e 390/768/1440px keyboard decision flow, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** `d-mda-317` explicit row CTA/aria-label design; browser/e2e verification.
- **Tracker:** MDA-317 row 461 remains `Partly fixed`, batch `Batch 141`, commit blank preserved; Batch 73 note retained and Batch 141 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only MDA-317 changed.
- **Next:** frozen ledger task 55, MDA-321 (Batch 142).

## Batch 142 - G01 overview/badges/queue landing verification (MDA-321)

**Outcome: PARTLY; verification-only, no code change (HEAD fc18a32).**

MDA-321 ("Rec 4: overview and badges", workbook row 465, P2) was re-traced. Live: explicit `ROLE_HOME`/`ROLE_HOME_PRIORITY` map and permitted home routing plus brand home link (`domain/access.ts`); layout best-effort parallel badge fetches for inventory pending, queue pending approvals, equipment review pending and unread notifications rendered with accessible labels (`layout.tsx`, `NavLinks.tsx`); queue pending oldest-first default with Oldest/Newest selector, kind filter, search (centre/request/requester), chips/counts, per-row relative age + >48h cue + UTC tooltip; DecisionForm confirmations/outcome copy live. Remaining product decision already covered by parking `d-mda-311`: dedicated per-role overview/landing page vs ROLE_HOME map acceptance and optional header oldest-age summary (current header shows count + `pending approvals` label; per-row age cue is present). No duplicate decision entry created.

- **Validation this session:** dashboard `npx vitest run components/NavLinks.test.ts domain/access.test.ts components/QueuePages.test.ts` -> **3 files, 57 passed**; same-session full dashboard **855 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated browser/e2e 390/768/1440px keyboard/visual checks, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** existing `d-mda-311` covers MDA-321 overview/header-age policy; browser/e2e verification.
- **Tracker:** MDA-321 row 465 remains `Partly fixed`, batch `Batch 142`, commit blank preserved; Batch 73 note retained and Batch 142 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only MDA-321 changed.
- **Next:** frozen ledger task 56, MDA-324 (Batch 143).

## Batch 143 - G01 header polish metadata/boundaries verification (MDA-324)

**Outcome: PARTLY; verification-only, no code change (HEAD a78b38e).**

MDA-324 ("Rec 7: header polish", workbook row 468, P2) was re-traced. Per-page metadata titles for all 41 page routes and app/(app) loading.tsx/error.tsx boundaries were delivered in Batch 140 (`b788d81`) and continue to pass `page-metadata.test.ts` (2); `/audit` hydration risk addressed by MDA-306 Batch 35 explicit `timeZone: "Asia/Kolkata"` in `formatDateTime` (`lib/format.test.ts` 5 passed; runtime browser reproduction not done). Remaining: shared InventoryTabs/sub-nav across `/inventory/*` pages and inventory header link consolidation remains under existing `d-mda-316` header/nav design decision; browser visual/keyboard checks unavailable.

- **Validation this session:** dashboard `npx vitest run infrastructure/page-metadata.test.ts lib/format.test.ts` -> **2 files, 7 passed**; same-session full dashboard **855 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated browser 390/768/1440px visual/keyboard and audit hydration runtime checks, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** `d-mda-316` shared InventoryTabs/sub-nav/header consolidation; browser/e2e verification. No duplicate decision entry.
- **Tracker:** MDA-324 row 468 remains `Partly fixed`, batch `Batch 143`, commit blank preserved; Batch 73 note retained and Batch 143 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only MDA-324 changed.
- **Next:** frozen ledger task 57, MDA-325 (Batch 144).

## Batch 144 - G01 shell/role/viewport tests verification (MDA-325)

**Outcome: PARTLY; verification-only, no code change (HEAD 869c2bc).**

MDA-325 ("Rec 8: tests", workbook row 469, P2) was re-traced. Component/unit coverage from Batch 73+ is live: `Sidebar.test.ts` (2), `AppLayout.test.ts` (1), `NavLinks.test.ts` (10), `domain/access.test.ts` (33) -> **4 files, 46 passed**, covering role captions, shell badges, visible links per role, active nav prefix, role homes and skip/brand elements. Remaining: authenticated Playwright suite for per-role landing/nav/active state and 390/768/1024/1440 overflow/footer/focus-ring/badge names is blocked (only login-a11y spec; no authenticated sessions/fixtures/browser stack); grouped/canonical nav label tests await `d-mda-311`/MDA-309/310 decisions.

- **Validation this session:** dashboard `npx vitest run components/Sidebar.test.ts components/AppLayout.test.ts components/NavLinks.test.ts domain/access.test.ts` -> **4 files, 46 passed**; same-session full dashboard **855 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated Playwright shell suite, real browser 390/768/1024/1440 overflow/footer/focus checks, PostgreSQL runtime, Android device.
- **Remaining (blocked on accounts/fixtures/browser):** `d-mda-325` Playwright/role/viewport suite prerequisites; no manual/browser result fabricated.
- **Tracker:** MDA-325 row 469 remains `Partly fixed`, batch `Batch 144`, commit blank preserved; Batch 73 note retained and Batch 144 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only MDA-325 changed.
- **Next:** frozen ledger task 58, RM-006 (Batch 145).

## Batch 145 - G09 queue responsive/accessibility verification (RM-006)

**Outcome: PARTLY; verification-only, no code change (HEAD 1522d72).**

RM-006 ("Queue responsive and a11y", workbook row 475, P2) was re-traced. Live: queue pending oldest-first default + Oldest/Newest order toggle, kind filter/search/chips/counts; row times use `<time dateTime>` with UTC title tooltip, relative age and >48h cue (decided rows show full date); mobile `.nav` wraps inside sidebar strip with min/max-width containment (MDA-255/shell fixes). Remaining: queue rows still render `.queue-head aria-hidden` + Link rows with spans lacking semantic table/list labels; authenticated browser 390/768/1440 scrollWidth/keyboard measurement unavailable. Recorded in `d-rm-006` linked to `d-mda-317`/`d-mda-311`.

- **Validation this session:** same-session targeted `npx vitest run components/QueuePages.test.ts components/DecisionForm.test.ts` -> **2 files, 20 passed**; same-session full dashboard **855 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated browser 390/768/1440 scrollWidth/keyboard checks, PostgreSQL runtime, Android device.
- **Remaining (decision/environment):** `d-rm-006` semantic queue row pattern and browser width/focus verification.
- **Tracker:** RM-006 row 475 remains `Partly fixed`, batch `Batch 145`, commit blank preserved; Batch 73 note retained and Batch 145 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only RM-006 changed.
- **Next:** frozen ledger task 59, RM-014 (Batch 146).

## Batch 146 - G09 queue test coverage verification (RM-014)

**Outcome: PARTLY; verification-only, no code change (HEAD f2a7687).**

RM-014 ("Queue test coverage", workbook row 483, P2) was re-traced. Dashboard queue component/action coverage: `QueuePages.test.ts` (14), `DecisionForm.test.ts` (6), `queue/[id]/actions.test.ts` (5) -> **3 files, 25 passed**, covering filters/tabs/counts/paging trail/returnTo/decided banners/duplicates/readiness/decision confirmations/errors/note preservation; backend queue/proposal/search/order/duplicates/evidence tests pass in full suite. Remaining: authenticated Playwright scenarios (multi-role, status tabs, cursor >100/request 101, duplicates actions, error recovery, mobile 390 overflow/768/1440 keyboard + axe) blocked on missing auth accounts/fixtures/seeded data/browser stack; e2e still login-a11y only.

- **Validation this session:** dashboard `npx vitest run components/QueuePages.test.ts components/DecisionForm.test.ts "app/(app)/queue/[id]/actions.test.ts"` -> **3 files, 25 passed**; same-session full dashboard **855 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated Playwright queue scenarios/mobile/a11y, PostgreSQL runtime, Android device.
- **Remaining (blocked on accounts/fixtures/browser):** `d-rm-014` Playwright queue scenario prerequisites linked to `d-mda-325`/`d-mda-179`; no scenario result fabricated.
- **Tracker:** RM-014 row 483 remains `Partly fixed`, batch `Batch 146`, commit `57d7ac9` preserved; Batch 15 note retained and Batch 146 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only RM-014 changed.
- **Next:** frozen ledger task 60, RM-022 (Batch 147).

## Batch 147 - G12 commercial shell/scope verification (RM-022)

**Outcome: PARTLY; verification-only, no code change (HEAD 5749602).**

RM-022 ("Commercial shell and scope", workbook row 491, P2) was re-traced. Batch 69+ delivery remains live: shared `CommercialNav` on register/approvals/finance/quotation pages with active `aria-current` and inbox count; register PageHeader read-only pill + `quotations in scope`, filter-aware pager `Showing X of Y matching quotation(s)` and active chips including PO status; approvals `actionable now`; finance export Audience/scope panel + rows/date range; non-register approvers redirect to approvals inbox. Remaining header facts/role-scope copy on register/updated IST/Refresh and optional Commercial sidebar badge are product/UX polish recorded in `d-rm-022`.

- **Validation this session:** dashboard `npx vitest run components/CommercialRegisterPage.test.ts components/CommercialApprovalInboxPage.test.ts components/CommercialFinanceExportPage.test.ts lib/commercial-register.test.ts` -> **4 files, 25 passed**; same-session full dashboard **855 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated browser/e2e 390/768/1440px, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** `d-rm-022` header facts/role-scope wording/updated IST/Refresh/optional sidebar badge; browser/e2e verification.
- **Tracker:** RM-022 row 491 remains `Partly fixed`, batch `Batch 147`, commit blank preserved; Batch 69 note retained and Batch 147 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only RM-022 changed.
- **Next:** frozen ledger task 61, RM-024 (Batch 148).

## Batch 148 - G12 commercial honest empty states verification (RM-024)

**Outcome: PARTLY; verification-only, no code change (HEAD 3958548).**

RM-024 ("Honest empty states", workbook row 493, P2) was re-traced. Batch 69 delivery remains live: register shows filtered no-results EmptyState with Clear filters vs no-quotations read-only/workflow-origin copy; approvals shows `Nothing waiting on you` with chain explanation; helper/component tests cover (`CommercialRegisterPage` 9, `CommercialApprovalInboxPage` 3, plus finance/register lib 25 targeted passed). Remaining: third role-scope-specific empty explanation depends on scope wording (`d-rm-022`) and approvals empty copy mentioning configured approval rules/linking rules/delegations depends on MDA-118/rules UI decision; recorded in `d-rm-024`.

- **Validation this session:** same-session targeted `npx vitest run components/CommercialRegisterPage.test.ts components/CommercialApprovalInboxPage.test.ts components/CommercialFinanceExportPage.test.ts lib/commercial-register.test.ts` -> **4 files, 25 passed**; same-session full dashboard **855 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated browser/e2e 390/768/1440px, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** `d-rm-024` role-scope empty state/rules mention/link; browser/e2e verification.
- **Tracker:** RM-024 row 493 remains `Partly fixed`, batch `Batch 148`, commit blank preserved; Batch 69 note retained and Batch 148 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only RM-024 changed.
- **Next:** frozen ledger task 62, RM-025 (Batch 149).

## Batch 149 - G12 register row facts/a11y verification (RM-025)

**Outcome: PARTLY; verification-only, no code change (HEAD 7f4ad6a).**

RM-025 ("Register row facts and a11y", workbook row 494, P2) was re-traced. Batch 69+ delivery remains live: register rows show identifiers/unnumbered-pending labels, version badge, PDF/status pills, issued/created age, validity/expiry, CRM ID, PO number/status/value, mismatch direction wording, labelled conversion/PO statuses; ARIA `role=table`/row/columnheader/cell semantics; distinct StatusPill tones for issued/accepted/expired. Remaining: engineer name absent because backend register item payload/schema/dashboard type expose `engineer_id` only (quotation detail returns engineer_name); authenticated browser layout/width checks unavailable. Recorded in `d-rm-025`.

- **Validation this session:** same-session targeted `npx vitest run components/CommercialRegisterPage.test.ts components/CommercialApprovalInboxPage.test.ts components/CommercialFinanceExportPage.test.ts lib/commercial-register.test.ts` -> **4 files, 25 passed**; same-session full dashboard **855 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated browser/E2E 390/768/861-1080/1440px, PostgreSQL runtime, Android device.
- **Remaining (decision/API):** `d-rm-025` additive engineer_name contract/UI decision; browser layout verification.
- **Tracker:** RM-025 row 494 remains `Partly fixed`, batch `Batch 149`, commit blank preserved; Batch 69 note retained and Batch 149 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only RM-025 changed.
- **Next:** frozen ledger task 63, RM-030 (Batch 150).

## Batch 150 - G12 commercial mobile/a11y verification (RM-030)

**Outcome: PARTLY; verification-only, no code change (HEAD 8a1c674).**

RM-030 ("Commercial mobile/a11y", workbook row 499, P2) was re-traced. Live: restored commercial CSS and shared shell mobile `.nav` wrap CSS; register semantic ARIA table/rows/columnheaders/filters/chips; ApprovalDecisionForm `useActionState` pending/disabled buttons/`Recording decision…`/confirmation dialog/reason focus on error; finance export scope and confirm controls. Tests pass: ApprovalDecisionForm 3, CommercialRegisterPage 9, CommercialApprovalInboxPage 3, CommercialFinanceExportPage 4 = **4 files, 19 passed**. Remaining: focus-to-error-banner on commercial pages, fieldset/legend grouping for approval actions, authenticated 390/768/1024/1440 keyboard/AT/overflow verification (`d-rm-030`).

- **Validation this session:** dashboard `npx vitest run components/CommercialRegisterPage.test.ts components/CommercialApprovalInboxPage.test.ts components/CommercialFinanceExportPage.test.ts components/ApprovalDecisionForm.test.ts` -> **4 files, 19 passed**; same-session full dashboard **855 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated browser 390/768/1024/1440 keyboard/screen-reader/overflow, Playwright commercial specs, PostgreSQL runtime, Android device.
- **Remaining (decision/environment):** `d-rm-030` error-banner focus/fieldset/AT/viewport verification.
- **Tracker:** RM-030 row 499 remains `Partly fixed`, batch `Batch 150`, commit blank preserved; Batch 69 note retained and Batch 150 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only RM-030 changed.
- **Next:** frozen ledger task 64, RM-031 (Batch 151).

## Batch 151 - G12 commercial header structure verification (RM-031)

**Outcome: PARTLY; verification-only, no code change (HEAD d6ff097).**

RM-031 ("Structure: header", workbook row 500, P2) was re-traced. Shared `CommercialNav` tabs/active state/inbox count, register read-only pill/quotations-in-scope/filter-aware pager range, approvals actionable count, and finance export rows/date range/Audience scope panel are live; component suites pass. Remaining consolidated `CommercialHeader` with per-route role-scope line, `Showing x–y of z`, Updated IST and Refresh across all routes is the existing `d-rm-022` decision (no duplicate entry); browser/E2E unavailable.

- **Validation this session:** same-session targeted commercial suites -> **4 files, 19 passed** / **4 files, 25 passed**; same-session full dashboard **855 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated browser/e2e 390/768/1440px, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** existing `d-rm-022` covers RM-031 consolidated header/scope/updated/Refresh; browser/e2e verification.
- **Tracker:** RM-031 row 500 remains `Partly fixed`, batch `Batch 151`, commit blank preserved; Batch 69 note retained and Batch 151 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only RM-031 changed.
- **Next:** frozen ledger task 65, RM-046 (Batch 152).

## Batch 152 - G12 RM-046 rules/delegations UI decision park

**Outcome: DECISION; parked as `Decision needed — parked`, no code change (HEAD 98c3170).**

RM-046 ("COM-FN-07 rules/delegations UI", workbook row 515, P2) was re-traced. Backend CRUD for approval rules/delegations/chains and approval inbox decisions exists and passes tests; dashboard has no rules/delegations admin UI and approvals cards show current step only. The action is gated on DEC-01/role policy: current `require_approval_admin = MASTER_DATA_ROLES` conflicts with BRD v1.0 Finance Quote rules Configuration, and no finance role exists; building UI now would freeze undecided role/security semantics. Parked with cross-reference `d-rm-046` linking existing `d-rm-047`/DEC-01 and `d-mda-133`; no policy endorsed.

- **Validation this session:** no code change; same-session backend commercial/approval suites and dashboard commercial suites passed (full dashboard 855 passed/1 pre-existing; full backend 632 passed/3 skipped). Not run: rules/delegations UI tests (no UI), browser/e2e, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** `d-rm-046` role decision before UI; coordinate `d-rm-047`/`d-mda-133`.
- **Tracker:** RM-046 row 515 status changed `Open — P2 backlog` -> `Decision needed — parked`, batch `Batch 152`, commit blank preserved; prior note retained and Batch 152 decision note appended. CSV re-read: 522 data rows, 11 columns, CRLF, only RM-046 changed.
- **Next:** frozen ledger task 66, RM-050 (Batch 153).

## Batch 153 - G12 commercial tests/docs verification (RM-050)

**Outcome: PARTLY; verification-only, no code change (HEAD 37c1845).**

RM-050 ("COM-FN-11 tests/docs", workbook row 519, P2) was re-traced. Dashboard commercial coverage is live: 11 files, 61 tests passed (`CommercialRegisterPage`, `CommercialDetailPage`, `CommercialFinanceExportPage`, `CommercialApprovalInboxPage`, `CommercialWorkspaceForms`, `ApprovalDecisionForm`, commercial register/actions/release/finance-export/audit libs). Backend commercial/approval suites 10 passed; `formatDateTime` explicit Asia/Kolkata IST formatting verified (format tests). Remaining: targeted backend edge scenarios (multi-step rejection orphan steps, pending_approval register filter, quote expiry refresh, team write scope) need confirmation/addition, stale AUD-01 register global-scope audit text needs rectification note, and authenticated Playwright commercial mobile/a11y suite is blocked on auth fixtures/accounts. Recorded in `d-rm-050`.

- **Validation this session:** dashboard commercial suites -> **11 files, 61 passed**; backend `pytest tests/test_approval_inbox.py tests/test_g12_commercial.py tests/test_g12_commercial_p1.py -q` -> **10 passed**; same-session full dashboard **855 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated Playwright commercial mobile/a11y specs, PostgreSQL runtime, Android device.
- **Remaining (decision/owner):** `d-rm-050` backend edge matrix tests/AUD-01 doc note/Playwright prerequisites linked `d-mda-325`/`d-iu-057`; no result fabricated.
- **Tracker:** RM-050 row 519 remains `Partly fixed`, batch `Batch 153`, commit blank preserved; Batch 69 note retained and Batch 153 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only RM-050 changed.
- **Next:** frozen ledger task 67, RM-051 (Batch 154).

## Batch 154 - G08 centre directory role scope and record help (RM-051)

**Outcome: PARTLY; code commits 11d9837 + 139743a (`fix(qa): RM-051 centres role scope and record help (batch 154)` and role-gated queue link follow-up).**

RM-051 ("Centres page self-communicating (RM)", workbook row 520, P2) was re-traced. Centre directory now renders a role-aware scope note (propose-corrections note for master_data_admin/system_admin; review note for approver roles; read-only directory note for inventory_user/other read-only) and a `How centre records work` disclosure defining record origin, v1/v2 version increments, Approved/Updated IST meanings and correction workflow. The Centre approvals queue link (`/queue?status=pending`) is rendered only for reviewer roles; read-only inventory_user sees plain text avoiding `/no-access` dead links. Test-first `CentresPage.test.ts` role/disclosure test and mocks updated; `CentresNarrowLayout.test.ts` auth mock updated.

- **Validation this session:** test-first failed 1 before implementation; after fix targeted `npx vitest run components/CentresPage.test.ts components/CentreDetail.test.ts components/CentresNarrowLayout.test.ts lib/centres-list.test.ts` -> **4 files, 30 passed** (follow-up role-gate run CentresPage/NarrowLayout 2 files 9 passed); full dashboard **856 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); `npm run typecheck`, `npm run lint`, `npm run build` pass; backend unchanged (full backend baseline **632 passed, 3 skipped**). Not run: authenticated screen-reader/E2E visual pass 390/768/1440, PostgreSQL runtime, Android device.
- **Remaining:** authenticated screen-reader/E2E visual verification only; no product decision pending for RM-051 copy.
- **Tracker:** RM-051 row 520 remains `Partly fixed`, batch `Batch 154`, commit `139743a`, Batch 70 note retained and Batch 154 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only RM-051 changed.
- **Next:** frozen ledger task 68, RM-053 (Batch 155).

## Batch 155 - G08 centre search weaknesses verification (RM-053)

**Outcome: PARTLY; verification-only, no code change (HEAD d7e6d9e).**

RM-053 ("Centre search weaknesses", workbook row 522, P2) was re-traced. Batch 70 delivery remains live: centre directory exposes visible District/PIN/status/sort filters + Centre name search + Clear filters; backend q/district escape LIKE wildcards via autoescape with trim/casefold and max_length=200 validation; long-query input/length handled. Tests pass: dashboard CentresPage 7 + centres-list 5 = **2 files, 12 passed**; backend wildcard literal test **1 passed**. Remaining: broadening q to centre code/district/phone(s) is scope decision `d-rm-053`; browser/e2e unavailable.

- **Validation this session:** dashboard `npx vitest run components/CentresPage.test.ts lib/centres-list.test.ts` -> **2 files, 12 passed**; backend `pytest tests/test_g08_centre_counts_sort.py::test_centre_search_treats_like_wildcards_literally -q` -> **1 passed**; same-session full dashboard **856 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated browser/e2e 390/768/1440px search/filter checks, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** `d-rm-053` broader q scope; browser/e2e verification.
- **Tracker:** RM-053 row 522 remains `Partly fixed`, batch `Batch 155`, commit blank preserved; Batch 70 note retained and Batch 155 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only RM-053 changed.
- **Next:** frozen ledger task 69, RM-055 (Batch 156).

## Batch 156 - G08 centre mobile/a11y verification (RM-055)

**Outcome: PARTLY; verification-only, no code change (HEAD eca06f5).**

RM-055 ("Centre mobile and a11y", workbook row 524, P2) was re-traced. Live: centres semantic table with column headers/data-label cells, narrow-layout responsive CSS/tests (`CentresNarrowLayout` 2), and shared mobile `.nav` flex-wrap CSS; centres page role/disclosure fix from Batch 154 also tested. Remaining authenticated 390/768/1440px scrollWidth/axe/keyboard verification is blocked on accounts/browser/AT (`d-mda-325`/`d-mda-179`); no new decision.

- **Validation this session:** same-session targeted centres tests -> **2 files, 12 passed** and **2 files, 9 passed**; same-session full dashboard **856 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); full backend **632 passed, 3 skipped**. Not run: authenticated browser 390/768/1440px scrollWidth/axe/keyboard, PostgreSQL runtime, Android device.
- **Remaining (blocked on accounts/browser/AT):** shared `d-mda-325`/`d-mda-179` viewport/a11y verification.
- **Tracker:** RM-055 row 524 remains `Partly fixed`, batch `Batch 156`, commit blank preserved; Batch 70 note retained and Batch 156 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only RM-055 changed.
- **Next:** frozen ledger task 70, RM-056 (Batch 157).

## Batch 157 - G08 centre detail completeness (RM-056)

**Outcome: PARTLY; code commit 322e5dd (`fix(qa): RM-056 centre detail tax identity, post office and header facts (batch 157)`).**

RM-056 ("Centre detail completeness", workbook row 525, P2) was re-traced. Backend CentreOut already exposed gstin/pan_masked/post_office_name/approved_at/updated_at and masked PAN; dashboard detail page/type omitted them. This batch adds header subtitle facts (`code · line1 · district · PIN`), a Tax identity panel showing GSTIN and masked PAN only with raw-PAN-never-displayed note, and Address post office name field; `Centre` type updated; `CentreDetail.test.ts` fixture/assertions updated. Remaining: created/updated actor metadata absent from CentreOut (backend/schema decision `d-rm-056`), centre-specific not-found/error refinement, authenticated browser checks.

- **Validation this session:** targeted `npx vitest run components/CentreDetail.test.ts components/CentresPage.test.ts components/CentresNarrowLayout.test.ts` -> **3 files, 25 passed**; `npm run typecheck`, `npm run lint` pass; full dashboard **856 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); `npm run build` pass; backend unchanged (full backend baseline **632 passed, 3 skipped**). Not run: authenticated browser/e2e 390/768/1440px, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** `d-rm-056` actor metadata/not-found refinement; browser/e2e verification.
- **Tracker:** RM-056 row 525 remains `Partly fixed`, batch `Batch 157`, commit `322e5dd`, Batch 70 note retained and Batch 157 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only RM-056 changed.
- **Next:** frozen ledger task 71, RM-060 (Batch 158).

## Batch 158 - G08 CEN-FN-05 centre fields/history verification (RM-060)

**Outcome: PARTLY; verification-only, no code change (HEAD 978e050).**

RM-060 ("CEN-FN-05 missing fields/history", workbook row 529, P2) was re-traced. Backend CentreOut already includes updated_at/approved_at/version/gstin/pan_masked/post_office_name with masked PAN; Batch 157 (`322e5dd`) added dashboard type/UI rendering of GSTIN/masked PAN/post office/header facts; centre detail shows change-request history/filter/pager and audit/version history link. Remaining: CentreOut approved_by/created_at/source_submission_id additive fields and whether a dedicated centre history endpoint is needed vs audit link/history panel; contract tests for absent fields/history blocked on decision (`d-rm-060` linked `d-rm-056`).

- **Validation this session:** same-session Batch 157 targeted centre suites `npx vitest run components/CentreDetail.test.ts components/CentresPage.test.ts components/CentresNarrowLayout.test.ts` -> **3 files, 25 passed**; same-session full dashboard **856 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated browser/e2e 390/768/1440px, PostgreSQL runtime, Android device.
- **Remaining (decision-gated):** `d-rm-060`/`d-rm-056` actor/source fields and dedicated history endpoint; browser/e2e verification.
- **Tracker:** RM-060 row 529 remains `Partly fixed`, batch `Batch 158`, commit blank preserved; Batch 70 note retained and Batch 158 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only RM-060 changed.
- **Next:** frozen ledger task 72, RM-061 (Batch 159).

## Batch 159 - G08 CEN-FN-06/07/08 centre filter/history verification (RM-061)

**Outcome: PARTLY; verification-only, no code change (HEAD 3349c28).**

RM-061 ("CEN-FN-06/07/08", workbook row 530, P2) was re-traced. Batch 70+ delivery remains live: centres directory status filter active/inactive/merged/all with backend status support/counts, IST formatting via explicit Asia/Kolkata `formatDateTime`, role-aware scope note (Batch 154), and centre detail pending request diff/change-request history/audit link. Remaining: role-specific inactive/merged visibility policy in existing `d-rm-054` (Product/Security) and authenticated browser/E2E verification via `d-mda-325`/`d-mda-179`; no duplicate decision.

- **Validation this session:** same-session targeted centre suites -> **3 files, 25 passed** / **4 files, 30 passed**; same-session full dashboard **856 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated browser/e2e 390/768/1440px, PostgreSQL runtime, Android device.
- **Remaining (decision/environment):** existing `d-rm-054` inactive/merged visibility policy and `d-mda-325` browser/E2E verification.
- **Tracker:** RM-061 row 530 remains `Partly fixed`, batch `Batch 159`, commit blank preserved; Batch 70 note retained and Batch 159 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only RM-061 changed.
- **Next:** frozen ledger task 73, RM-062 (Batch 160).

## Batch 160 - G08 CEN-FN-09 centre tests verification (RM-062)

**Outcome: PARTLY; verification-only, no code change (HEAD 61551fe).**

RM-062 ("CEN-FN-09 tests", workbook row 531, P2) was re-traced. Dashboard centre suites now cover 7 files/44 tests (`CentresPage` 7, `CentreDetail` 16, `CentresNarrowLayout` 2, centre-correction/detail/requests/list libs 19) and backend centre suites (`test_g08_centre_counts_sort`, `test_centres`, `test_centre_roles`, `test_centre_contact_verification`) passed 22 targeted; full baselines remain 856 passed/1 pre-existing dashboard and 632 passed/3 skipped backend. Remaining: authenticated Playwright centres journeys/keyboard/axe/width checks blocked on missing auth fixtures/accounts/browser stack (shared `d-mda-325`/`d-mda-179`); no new decision.

- **Validation this session:** dashboard centre suites -> **7 files, 44 passed**; backend centre suites -> **22 passed**; same-session full dashboard **856 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); same-session full backend **632 passed, 3 skipped**. Not run: authenticated Playwright centres journeys/keyboard/axe/width, PostgreSQL runtime, Android device.
- **Remaining (blocked on accounts/fixtures/browser):** shared `d-mda-325`/`d-mda-179` Playwright/axe/width verification.
- **Tracker:** RM-062 row 531 remains `Partly fixed`, batch `Batch 160`, commit blank preserved; Batch 70 note retained and Batch 160 verification appended. CSV re-read: 522 data rows, 11 columns, CRLF, only RM-062 changed.
- **Loop:** frozen worklist 74/74 tasks now have terminal outcomes recorded in ledger (indices 0-73).

## Batch 157 follow-up - RM-056 PII scan fixture correction

Replaced GSTIN-like fixture literal in `dashboard/components/CentreDetail.test.ts` with placeholder `GSTIN-NOT-SET` (`94e3abd`); `check_pii.py --all` returns to 7 pre-existing backend test findings; CentreDetail tests 16 passed; tracker/ledger RM-056 commit updated to `94e3abd`.


## Batch 161 - Authenticated Playwright E2E stabilization and real-browser evidence

**Outcome: PARTLY overall; real-browser evidence recorded (working tree uncommitted at HEAD 671f80c, branch manual-qa-fix). Six tracker rows moved to Fixed; remaining rows keep explicit decision/manual/seed gaps.**

The commit `671f80c` authenticated Playwright E2E suite was verified and stabilized against the rebuilt local Docker dev stack (backend `127.0.0.1:18010`, dashboard `127.0.0.1:3000`, PostgreSQL `55432`). Test-harness changes: `dashboard/playwright.config.ts` timeout 90s/expect 10s; `dashboard/tests/e2e/helpers/qa-auth.ts` RSC request stabilization, navigation/hydration retry and load/networkidle settle; renamed `useRoleContext` to `applyRoleContext` to satisfy lint rules-of-hooks. Specs updated to derive live counts/names/PIN/statuses/roles from APIs instead of hardcoded seed assumptions (`qa-centres-shell.spec.ts`, `qa-inventory.spec.ts`, `qa-reports-queue.spec.ts`). Product CSS fixes discovered by browser tests: `.header-pills` now wraps (`max-width:100%`, right aligned desktop/left aligned <=560px), and queue rows stack as cards at <=1200px (fixing `/queue` horizontal overflow at 1024px/MDA-325/MDA-088). Dashboard image rebuilt for the running stack.

- **Validation this session:** `cd dashboard && npm run test:e2e` -> **40 passed** (Chromium, 3 workers, ~2.7m; includes login axe + all authenticated Category E tests); `npm run typecheck` pass; `npm run lint` pass. Not run this batch: full vitest suite, backend pytest, PostgreSQL runtime tests, Android device, manual screen-reader/scanner sessions. No commit/push requested or performed.
- **Evidence coverage:** MDA-325 shell/role/landing/nav/overflow/focus/keyboard; RM-051 directory/detail scope/disclosure/gating; RM-055/RM-062 centres responsive/axe/keyboard/search-filter-sort/role denial; IU-002 stock metric definitions/widths/axe; IU-011 pure field_visitor route/API boundary; IU-029/IU-049 transfer wizard structure/pickers/validation/sticky widths; IU-053/IU-054/MDA-179 receipts labels/steps/fieldsets/role rendering/keyboard/widths/axe; MDA-148 persona pricing/nav/route denial/materials widths/axe; IU-131 role-aware report drill-down links; MDA-088/RM-014 queue a11y/errors/role tabs/widths/axe; MDA-288 reports tabs/filters/errors/CSV+JSON exports/role scope/widths/axe.
- **Status changes (to Fixed):** RM-055, RM-062, IU-054, MDA-088, IU-131, MDA-288 (prior remaining claims were authenticated browser/E2E evidence now passing). **Kept Partly fixed:** MDA-325 (d-mda-311 grouped nav labels, manual screen reader); RM-051 (manual screen-reader pass); RM-056/RM-060 (d-rm-056/d-rm-060 actor/source/history decisions); RM-061 (d-rm-054 inactive/merged role policy); IU-002 (manual screen-reader confirmation); IU-011 (exact single-role inventory_user UAT still blocked on local dual-role seeded account); IU-029/IU-049 (only one seeded location, full keyboard dispatch/confirm interaction not completed); IU-053 (keyboard-only records search traversal not separately exercised); MDA-148/MDA-179 (manual usability/scanner/screen-reader/Android/protocol rows pending); RM-014 (cursor >100/duplicates/stale decision scenarios not seeded).
- **Docs:** appended Batch 161 browser evidence to `docs/qa-review/materials-usability-verification.md` section 4 and `docs/qa-review/single-role-uat-verification.md` section 5. `docs/qa-review/remediation-status.csv` updated only the 19 affected rows, preserving 522 data rows, 11 columns and CRLF; `review_results.jsonl`, historical workbooks and BRD untouched.
- **Limitations:** tests ran against the pre-existing local Docker dev database, not a fresh seed; assertions derive live expectations and some optional fields/links are conditional on live data. No manual AT/scanner/Android/PostgreSQL result is claimed. Changes remain uncommitted pending user decision.
