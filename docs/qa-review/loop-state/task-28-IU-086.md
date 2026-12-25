# Task 28 — IU-086 (workbook row 87, G04, priority P2)

## Step 1. Understand

### Source evidence
- Tracker IU-086 (`Partly fixed`, Batch 62, shared root with IU-019/IU-020): UI now forwards backend-supported source/destination/material filters, validates status/IDs/cursor, maps list errors to trusted copy, preserves filters on paging and adds API tests for every existing supported filter plus invalid/forbidden cases. Remaining contract/design work: date/actor/code/reason/sort/total/per-status counts and Previous/First/page-size controls. Targeted frontend 53 passed; backend test_mw19 13 passed.
- Latest `review_results.jsonl` IU-086 overall `Confirmed`:
  - C1 UI sent only status/limit/cursor, not source/destination/material (fixed Batch 62).
  - C2 backend already supports source/destination/material (positive observation; verified).
  - C3 both backend and UI lack date, code/reason search, actor, sort, total and per-status counts (decision-gated).
  - C4 UI has no Previous/First/page-size controls, fixed `limit=50` (decision-gated).
  - C5 API test coverage narrow (Batch 62 expanded for existing filters + invalid/forbidden; new-filter tests blocked on C3).
  - C6 acceptance criterion only.
- Overlaps task 12 IU-019, task 13 IU-020, task 25 IU-081, task 26 IU-082; shared decision `d-iu-019` (+ `d-iu-081` cross-ref).

### Restated problem
Dashboard previously exposed only a narrow subset of transfer filtering despite backend support for source/destination/material. Batch 62 closed that gap, added validation and expanded API tests. The remaining wider filter/date/actor/code/sort/counts/Previous-First/page-size capabilities require the shared G04 list contract decision; they are not buildable without inventing API parameters and query semantics.

### Acceptance criteria
1. UI forwards backend-supported `source_location_id`, `destination_location_id`, `material_id` alongside status — PASS (`transfers/page.tsx:54-62,230-320`; `transfers-list.ts:89-210`; `TransfersPages.test.ts:603-675`).
2. Backend already supports/applies those filters — PASS (`api/v1/inventory.py:532-553`; `services/inventory.py:3823-3870`).
3. Backend/UI date, code/reason search, actor, sort, total and per-status counts — DECISION NEEDED (shared `d-iu-019`; presentation specifics `d-iu-081`).
4. UI Previous/First/page-size controls — DECISION NEEDED (shared `d-iu-019` questions 3-4; backend has forward keyset cursor only).
5. API tests cover each existing filter, combination, filtered cursor paging, invalid status/UUID/cursor and forbidden role — PASS (`test_mw19_stock_transfers.py::test_list_filters_source_destination_material_validation_and_roles`, 1 passed).
6. Targeted tests pass — PASS.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: existing transfer columns support current filters; new predicates need no migration until decided. | None until decision |
| API / schemas / services | `backend/app/api/v1/inventory.py:532-553`; `backend/app/services/inventory.py:3823-3890`; `backend/app/api_schemas/inventory.py:324-326` | Accepts/applies status, source_location_id, destination_location_id, material_id, limit 1-200 and forward cursor; rejects invalid status/UUID/cursor; response `items` + `next_cursor` only; cancelled view sorts cancelled_at desc, others created_at desc, id desc. | No date/code/reason/actor/sort/total/per-status counts or reverse/first cursor (shared `d-iu-019`) |
| Web dashboard | `dashboard/app/(app)/inventory/transfers/page.tsx:54-62,142-150,205-228,230-320,446-456`; `dashboard/lib/transfers-list.ts:89-210` | Forwards status/source/destination/material, validates params/cursor with inline alerts, preserves filters on Next, Clear all, filtered empty state; shows current-page count and truthful ordering label; fixed limit 50. | No date/search/actor/sort controls, counts, Previous/First/page-size (shared `d-iu-019`/`d-iu-081`) |
| Mobile | — | Not affected: dashboard web list; no API contract change. | None |
| Tests / contracts / docs | `backend/tests/test_mw19_stock_transfers.py::test_list_filters_source_destination_material_validation_and_roles`; `dashboard/lib/transfers-list.test.ts` (5), `dashboard/components/TransfersPages.test.ts` (13); `dashboard/lib/transfers.test.ts` (16) | Targeted this session: backend **1 passed**; dashboard **2 files, 18 passed**. Full dashboard 850 passed/1 pre-existing; full backend 632 passed/3 skipped (no code change). | Tests for undecided filters/counts/paging cannot exist until contract decided |

## Step 3. Options

1. **Accept Batch 62 as PARTLY using shared `d-iu-019` / cross-ref `d-iu-081` (chosen).** No code change. Meets AC1,2,5,6; AC3,4 decision-gated.
2. **Add date/code/reason/actor/search/sort/counts/Previous-First/page-size now.** Requires deciding searchable fields and matching semantics (exact vs partial, timezone, which actor/timestamp), response `total_count`/per-status counts and count query cost/indexes, reverse cursor vs cursor stack vs offset, page-size/sort URL contract, dashboard controls and tests; inventing scope rejected.
3. **UI-only client-side filtering/sorting/counts over the current page.** Untruthful for paginated data; rejected.

## Step 4. Recommend

- [x] Option 1 chosen: all currently supported filters and requested per-filter API tests are live and verified; wider capabilities await the shared G04 decision.
- [x] Buildable now: none remaining without contract/product decision.
- [x] Human decision needed: shared `d-iu-019` (date/code/reason/actor semantics, total/per-status counts contract and cost, Previous/First paging strategy, page-size/sort options; coordinate `d-iu-081` tabs/chips/summary presentation).
- [x] Environment limitation: authenticated 390/768/1440px browser/keyboard verification not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read IU-086 verdict, page/helper/backend list implementation and tests.
- Failure mode 1: UI exposes filter but drops it from request — `buildTransferListQuery` sets all four; `TransfersPages.test.ts:626-636` asserts exact backend query and Next href preservation; handled.
- Failure mode 2: backend rejects/ignores valid supported filter — test exercises each filter individually and combined, filtered page 2, invalid status/UUID/cursor 422 and forbidden 403; passed; handled.
- Failure mode 3: claiming new filters/counts/Previous exist — explicitly kept DECISION under `d-iu-019`; no fake UI/client-side counts; handled.
- Permissions unchanged (`require_inventory`; forbidden 403 test). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/inventory/transfers` and `GET /v1/inventory/transfers`; no change this batch.
- Normal case: status/source/destination/material individually/combined filter rows and page 2 preserves them; Clear all resets; Next carries cursor + filters.
- Edge case: invalid UUID/status/cursor -> inline alert with recovery link, zero rows -> filtered empty state; unknown status not forwarded.
- Unauthorized: non-inventory roles forbidden on list; no scope widening.
- Rollback: no code change; Batch 62 code preserved.

## Step 7. Implement and validate

- No code change.
- Ran backend `.venv\Scripts\python.exe -m pytest tests/test_mw19_stock_transfers.py::test_list_filters_source_destination_material_validation_and_roles -q` -> **1 passed**.
- Ran dashboard `npx vitest run components/TransfersPages.test.ts lib/transfers-list.test.ts` -> **2 files, 18 passed**.
- Same-session full suites: full dashboard **850 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**.
- Acceptance: AC1 PASS, AC2 PASS, AC3 DECISION NEEDED, AC4 DECISION NEEDED, AC5 PASS, AC6 PASS.
- Not run: authenticated browser/keyboard UAT, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only IU-086 CSV row: status remains `Partly fixed`, batch `Batch 115`, commit unchanged blank, append Batch 115 verification.
- No new decision entry: shared `d-iu-019` and cross-ref `d-iu-081` already cover remaining filters/counts/Previous/First/page-size/sort.
- Append Batch 115 to remediation-progress.md; ledger row 28 -> PARTLY / Batch 115 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only IU-086 row changed.
- Commit docs; resume task 29, IU-121, batch 116.
