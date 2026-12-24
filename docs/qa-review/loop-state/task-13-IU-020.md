# Task 13 — IU-020 (workbook row 21, G04, priority P2)

## Step 1. Understand

### Source evidence
- Tracker IU-020: `Partly fixed`, Batch 62. Note: linked to IU-019 shared root; existing backend status/source/destination/material filters exposed in dashboard transfers form; API coverage added for source, destination, material, combined filters, filtered cursor pagination, invalid status, malformed UUID, malformed cursor and forbidden role 403. Date/code/actor predicates remain design-gated.
- Latest `review_results.jsonl` IU-020: overall `Confirmed`.
  - C1 backend supports source/destination/material while dashboard exposed only status: Confirmed (fixed Batch 62).
  - C2 backend lacks date/code/actor filters: Confirmed (decision-gated).
  - C3 existing tests covered only status+material, no source/destination tests: Confirmed (fixed Batch 62 by expanded test).
  - C4 API tests for each new filter: validation criterion.
- Related: IU-019 (`d-iu-019`) holds the shared design decision for code/actor/date search, counts and paging.

### Restated problem
Dashboard did not expose already-supported transfer filters, and API tests did not exercise every existing filter. Batch 62 fixed both for existing filters and added validation/role coverage. New date/code/actor API predicates remain intentionally absent pending G04 design/PO decision (shared with IU-019).

### Acceptance criteria
1. Existing backend filters status/source_location_id/destination_location_id/material_id are exposed in dashboard transfers form — PASS.
2. UI forwards these filters together and preserves them across Next cursor paging — PASS.
3. Backend API tests exercise each existing filter individually, combined filters, filtered cursor pagination, invalid status, malformed UUID, malformed cursor and forbidden role — PASS.
4. New date/code/actor filter predicates and their API tests — DECISION NEEDED (`d-iu-019`).
5. Targeted tests pass — PASS.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: existing transfer columns support current filters; new date/code/actor predicates need no migration until decided. | None |
| API / schemas / services | `backend/app/api/v1/inventory.py:499-520`; `backend/app/services/inventory.py:3502-3547` | Accepts/applies status, source_location_id, destination_location_id, material_id, limit, cursor; validates status/UUID/cursor. | No code/actor/date predicates (decision) |
| Web dashboard | `dashboard/app/(app)/inventory/transfers/page.tsx:42-58,244-300` | Status/source/destination/material selectors + forwarding; preserves on Next. | No code/actor/date inputs (decision) |
| Mobile | — | Not affected: dashboard/API list only; Android caller search not re-run, no API contract change this batch. | None |
| Tests / contracts / docs | `backend/tests/test_mw19_stock_transfers.py:1542-1686` `test_list_filters_source_destination_material_validation_and_roles`; `dashboard/lib/transfers-list.test.ts` (5); `dashboard/components/TransfersPages.test.ts` (13); `dashboard/lib/transfers.ts:817-825` | Test asserts each filter, combinations, filtered cursor page 2, invalid status/UUID/cursor 422, forbidden 403. | New filter tests blocked on decision |

## Step 3. Options

1. **Accept Batch 62 as PARTLY using shared decision `d-iu-019` (recommended).** No code change. Meets AC1-3,5; AC4 decision-gated.
2. **Add date/code/actor predicates now.** Requires deciding which fields/semantics (e.g., code contains vs exact; actor created_by/dispatched_by/received_by; date field and timezone), API schema/OpenAPI and index/query choices. Inventing these would be product/contract policy; rejected.
3. **Add UI-only date/code/actor inputs filtered client-side.** Would be untruthful for paginated data and not real search; rejected.

## Step 4. Recommend

- [x] Option 1 chosen: all currently supported filters and the requested per-filter API tests are live; new predicates await the shared G04 decision.
- [x] Buildable now: none remaining.
- [x] Human decision needed: `d-iu-019` (code/actor/date semantics and whether in scope; coordinate IU-019 counts/paging).
- [x] Environment limitation: authenticated browser UAT not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned for verification-only record).
- Failure mode 1: UI filter forwarded but dropped from query — `transfers/page.tsx:42-58` reads each param into query; dashboard tests cover. `handled`.
- Failure mode 2: filtered cursor pagination could drop filter — test queries page 2 with `source_location_id` and asserts result set; `handled`.
- Failure mode 3: adding tests claiming "each new filter" when absent — task explicitly keeps date/code/actor as decision-gated; no false Fixed. `handled`.
- Permissions unchanged (`require_inventory`; 403 test preserved). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/inventory/transfers` page and `GET /v1/inventory/transfers`; no change this batch.
- Normal case: source filter -> rows from that source; destination/material combined -> intersection.
- Edge case: source+destination+material with no match -> empty set; invalid UUID -> 422; page 2 preserves source filter.
- Unauthorized: reporting_manager 403 FORBIDDEN; no widening.
- Rollback: documentation-only validation; Batch 62 code preserved.

## Step 7. Implement and validate

- No code change.
- Ran backend `.venv\Scripts\python.exe -m pytest tests/test_mw19_stock_transfers.py::test_list_filters_source_destination_material_validation_and_roles -q` -> **1 passed** (asserts source/destination/material individually + combined + filtered cursor page 2 + invalid status/UUID/cursor 422 + forbidden 403).
- Earlier same-session dashboard verification for the shared root: `npx vitest run lib/transfers-list.test.ts components/TransfersPages.test.ts` -> **18 passed**.
- Acceptance: AC1 PASS, AC2 PASS, AC3 PASS, AC4 DECISION NEEDED, AC5 PASS.
- Not run: authenticated browser UAT, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only. Batch 62 code unchanged; tracker commit left blank.

## Step 9. Record, verify, commit

- Update only IU-020 CSV row: status stays `Partly fixed`, batch `Batch 100`, commit unchanged blank, append Batch 100 verification.
- No new decision entry: link existing `d-iu-019` shared decision.
- Append Batch 100 to remediation-progress.md; ledger row 13 -> PARTLY / Batch 100 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only IU-020 row changed.
- Commit docs; resume task 14, IU-029, batch 101.
