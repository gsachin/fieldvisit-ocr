# Task 25 — IU-081 (workbook row 82, G04, priority P2)

## Step 1. Understand

### Source evidence
- Tracker IU-081 (`Partly fixed`, Batch 62, shared root with IU-019/IU-020): unknown status now produces a visible inline validation alert instead of silent clearing, backend-supported source/destination/material filters are exposed, Clear all and filtered empty copy added. Remaining design/contract-gated: status tabs/chips, per-status counts, active-filter summary chips, sort and backend count contract. Targeted frontend 53 passed; backend test_mw19 13 passed.
- Latest `review_results.jsonl` IU-081 overall `Confirmed`:
  - C1 status tabs with per-status counts (`All (12) · Dispatched (4) · Received (6) · Cancelled (2)`) and active `aria-current="page"`; currently select only, no counts.
  - C2 active-filter chips (`Status: Cancelled ×`, Clear all) and result summary (`Showing 1–2 of 2 cancelled transfers · most recently cancelled first`); currently only Clear link and `N shown · newest first`.
  - C3 unknown status inline error with `Show all transfers`, never `No stock transfers yet` (fixed Batch 62).
  - C4 route/material/date filters; existing source/destination/material exposed Batch 62; date/actor/code/sort require backend additions (shared `d-iu-019`).
  - C5 `Unknown status shows inline error` is acceptance criterion, not separate defect.
- Backend `list_transfers` (IU-087) orders cancelled view by `cancelled_at desc, id desc` and other status views by `created_at desc, id desc`; dashboard aside still said `newest first` for cancelled too, not matching the cancelled sort key.

### Restated problem
Batch 62 fixed validation, existing filters, Clear all, filtered empty state and lifecycle status links. Remaining counts/status tabs/removable chips/result total/sort require backend/product contract decisions (`d-iu-019`), except the cancelled-view ordering label, which was misleading because the cancelled list is ordered by cancellation time rather than creation time.

### Acceptance criteria
1. Unknown status shows inline filter error with `Show all transfers`, never `No stock transfers yet` — PASS (Batch 62; `TransfersPages.test.ts` validation test).
2. Existing backend source/destination/material filters forwarded, preserved on Next page, Clear all and filtered empty copy — PASS (Batch 62/99/100 tests).
3. Status navigation links with active state — PARTIAL: lifecycle nav renders Dispatched/Received/Cancelled links with active `aria-current="step"`; `All` tab, per-status counts and tab-style `aria-current="page"` await backend count contract (`d-iu-019`, cross-ref `d-iu-081`).
4. Active-filter chips and result summary with total — PARTIAL: Clear all, active selects and per-page `N shown` exist; removable chips and total summary await `d-iu-019`; cancelled ordering label now truthfully says `most recently cancelled first` (this batch).
5. Date/code/actor filters and sort/page-size controls — DECISION NEEDED (`d-iu-019`).
6. Targeted tests, typecheck, lint and build pass — PASS.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: list count/sort additions would be query-only; no schema change this batch. | None |
| API / schemas / services | `backend/app/api/v1/inventory.py:532-553`; `backend/app/services/inventory.py:3823-3890`; `backend/app/api_schemas/inventory.py:324-326` | Accepts status, source_location_id, destination_location_id, material_id, limit, cursor; response has `items`, `next_cursor` only. Cancelled view sorts `cancelled_at desc, id desc`; others `created_at desc, id desc`. Rejects unknown status with validation error. | No total/per-status counts, code/actor/date predicates, reverse cursor or sort override (shared `d-iu-019`) |
| Web dashboard | `dashboard/app/(app)/inventory/transfers/page.tsx:54-60,205-228,230-320,322-359`; `dashboard/lib/transfers-list.ts:89-210` | Parses/validates URL filters and cursor, renders inline alert + recovery link, lifecycle links with active state, status/source/destination/material selects, Clear all, filtered empty state; panel aside now shows `most recently cancelled first` for cancelled and `newest first` otherwise. | Status counts/All tab, removable active-filter chips, total summary, sort/page-size controls (`d-iu-019`) |
| Mobile | — | Not affected: dashboard web list only; no API contract change. | None |
| Tests / contracts / docs | `dashboard/components/TransfersPages.test.ts` (13), `dashboard/lib/transfers-list.test.ts` (5), `dashboard/lib/transfers.test.ts` (16); backend `tests/test_mw19_stock_transfers.py::test_list_filters_source_destination_material_validation_and_roles` | Targeted this session: dashboard 3 files **34 passed**; backend **1 passed**. Full dashboard 850 passed/1 pre-existing; full backend 632 passed/3 skipped. | Decision items remain untested until contract is decided |

## Step 3. Options

1. **Fix the truthful cancelled ordering label now; keep remaining counts/tabs/chips/sort for shared decision `d-iu-019` (chosen).** Small UI copy fix with test-first coverage; no API/permission change.
2. **Implement status tabs/counts, removable chips, total summary and sort now.** Requires `StockTransferList.total_count`/per-status counts contract, count query cost/index review, tab/chip wording and ordering/aria decisions, sort/page-size contract; overlaps unresolved `d-iu-019` (IU-019/IU-020/IU-031). Rejected without decision.
3. **Compute counts/result total from current page items client-side.** Untruthful across cursor pages; rejected.

## Step 4. Recommend

- [x] Option 1 chosen: Batch 62 validation/filter delivery confirmed; cancelled ordering label aligned with backend sort key; remaining display/count/sort items await `d-iu-019` and cross-reference `d-iu-081`.
- [x] Buildable now: cancelled-view truthful ordering label (`most recently cancelled first`); done this batch. No further buildable item without count/sort contract.
- [x] Human decision needed: extend shared `d-iu-019` with `d-iu-081` specifics — status tab `All` + per-status counts and `aria-current` semantics, removable active-filter chips wording, result summary total/order wording, sort/page-size controls (recorded as cross-reference).
- [x] Environment limitation: authenticated 390/768/1440px browser/keyboard verification not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read IU-081 verdict, transfers page/list helpers/tests, backend ordering and response schema.
- Failure mode 1: copy claims wrong order for cancelled view — backend `list_transfers` uses `cancelled_at` when `status == "cancelled"` (`services/inventory.py:3843-3851`); page aside now says `most recently cancelled first` only for cancelled and `newest first` otherwise. Tests assert both (`TransfersPages.test.ts:458-460,655-657`); handled.
- Failure mode 2: test change weakens coverage — existing assertion strengthened to new truthful label and new assertion added for dispatched `newest first`; no test deleted/skipped; handled.
- Failure mode 3: faking total/counts — explicitly kept DECISION under `d-iu-019`; no fake counts added; handled.
- Permissions/scope/PII unchanged (`require_inventory`; no role/tenant widening; no PII rendered). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/inventory/transfers` panel aside (all filters/statuses); no API contract change.
- Normal cancelled case: heading/subtitle/lifecycle active link, rows sorted by `cancelled_at desc`, aside `N shown · cancelled · most recently cancelled first`.
- Normal other case: dispatched/received/unfiltered aside remains `... · newest first` matching `created_at desc`.
- Edge case: unknown status/malformed UUID/cursor -> inline alert and recovery link; filtered empty state unchanged; no fake total.
- Unauthorized/read-only: `require_inventory` page gate unchanged; read-only roles still see view-only copy.
- Rollback: revert one-line JSX condition and test assertions (`2e2e8b8`); no data/migration impact.

## Step 7. Implement and validate

- Test-first: updated cancelled aside expectation and added dispatched aside assertion in `TransfersPages.test.ts`; ran `npx vitest run components/TransfersPages.test.ts` -> **1 failed, 12 passed** (expected failure showing old `newest first`).
- Implemented cancelled ordering label in `dashboard/app/(app)/inventory/transfers/page.tsx` panel aside.
- `npx vitest run components/TransfersPages.test.ts lib/transfers-list.test.ts lib/transfers.test.ts` -> **3 files, 34 passed**.
- Backend `pytest tests/test_mw19_stock_transfers.py::test_list_filters_source_destination_material_validation_and_roles -q` -> **1 passed**.
- Full dashboard after change: **850 passed, 1 failed** (same pre-existing `app/(app)/admin/models/actions.test.ts` failure only). Typecheck, lint, production build pass.
- Same-session full backend baseline (no backend change): **632 passed, 3 skipped**.
- Acceptance: AC1 PASS, AC2 PASS, AC3 PARTIAL/DECISION, AC4 PARTIAL (ordering label fixed; chips/total DECISION), AC5 DECISION, AC6 PASS.
- Not run: authenticated browser/keyboard UAT 390/768/1440px, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- Code commit `2e2e8b8`: `fix(qa): IU-081 show cancelled transfer ordering label (batch 112)` — 2 files (transfers page, TransfersPages test).

## Step 9. Record, verify, commit

- Update only IU-081 CSV row: status remains `Partly fixed`, batch `Batch 112`, commit `2e2e8b8` (from blank), append Batch 112 verification.
- Append cross-reference `d-iu-081` to decisions-needed.md linking shared `d-iu-019` and stating status tabs/chips/summary/sort specifics.
- Append Batch 112 to remediation-progress.md; ledger row 25 -> PARTLY / Batch 112 / commit `2e2e8b8` / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only IU-081 row changed.
- Commit docs; resume task 26, IU-082, batch 113.
