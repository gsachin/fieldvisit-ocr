# Task 16 — IU-031 (workbook row 32, G04, priority P2)

## Step 1. Understand

### Source evidence
- Tracker IU-031 (`Partly fixed`, Batch 62): transfers list forwards source/destination/material filters, validates unknown status with visible alert, maps list API errors to trusted copy and preserves filters on paging. Remaining: date semantics, transfer-code search, total counts, Previous/First cursor history and page-size control.
- Latest `review_results.jsonl` IU-031 overall `Confirmed`: C1 (filters wired), C3 (invalid status message), C4 (trusted error mapping) fixed by Batch 62; C2 (date/code search) and C5 (totals/Previous/page-size) remain design/contract-gated; C6 is acceptance.
- Shared decision `d-iu-019` (decisions-needed.md lines 126-137) covers remaining transfer-list date/code/actor filters, totals, cursor history and page-size; IU-019/IU-020 Batch 99/100 recorded the same shared-root status.

### Restated problem
The transfers list recommendation is largely implemented; remaining gaps require a G04 filter/search/paging contract decision. No new policy should be invented.

### Acceptance criteria
1. Existing backend filters status/source/destination/material are exposed in the dashboard and preserved in URL/Next paging — PASS.
2. Invalid status and malformed UUID/cursor render visible validation with recovery link — PASS.
3. API errors use trusted copy; raw `?error=` is not rendered — PASS.
4. Date filtering and transfer-code search — DECISION NEEDED (`d-iu-019`).
5. Total counts, Previous/First cursor history and page-size control — DECISION NEEDED (`d-iu-019`), backend list returns `items` + `next_cursor` only (`StockTransferList`).
6. Targeted tests pass — PASS.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: existing StockTransfer columns/indexes support current filters; date/code predicates need design decision; totals can be computed without schema change. | None until decision |
| API / schemas / services | `backend/app/api/v1/inventory.py:533-557`; `backend/app/services/inventory.py:3823-3885`; `backend/app/api_schemas/inventory.py` StockTransferList | Accepts/applies status, source_location_id, destination_location_id, material_id, limit, cursor; validates status and cursor; returns items + next_cursor only; no date/code filter or total_count. | C2/C5 decision-gated |
| Web dashboard | `dashboard/app/(app)/inventory/transfers/page.tsx:39-82,113-127,205-225`; `dashboard/lib/transfers-list.ts` | Parses status/source/destination/material/cursor URL params; shows validation issues/recovery link; `transferListLoadError` trusted copy; forwards filters via `buildTransferListQuery`; preserves filters on Next; displays current-page count only. | C2/C5 decision-gated |
| Mobile | — | Not affected: Android transfer API unchanged; no contract change. | None |
| Tests / contracts / docs | `dashboard/components/TransfersPages.test.ts` (13); `dashboard/lib/transfers-list.test.ts` (5); `backend/tests/test_mw19_stock_transfers.py:1542-1686` list filter test | Targeted dashboard 18 passed; backend list filter test 1 passed. | New filter/count tests pending decision |

## Step 3. Options

1. **Keep Batch 62 implementation as PARTLY with shared decision `d-iu-019` (chosen).** No code change. Meets AC1-3,6; AC4-5 decision-gated; avoids inventing date/code/count/page-size semantics.
2. **Implement guessed date/code filters, totals or page-size now.** Need decide which transfer date field(s), timezone, search fields, count behavior and page-size choices; would change contract/UI/tests with no approved semantics. Rejected.
3. **Add client-side filtering/totals.** Untruthful for cursor-paginated data; rejected.

## Step 4. Recommend

- [x] Option 1 chosen: current filters/validation/paging are live and tested; remaining list capabilities await `d-iu-019`.
- [x] Buildable now: none remaining.
- [x] Human decision needed: existing shared `d-iu-019` (date field/semantics, transfer-code search, total counts, cursor history/page size, actor filter if wanted).
- [x] Environment limitation: authenticated browser UAT unavailable.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read IU-031 review, shared decision and current list page/service/tests.
- Failure mode 1: filters exposed in UI but dropped from query/paging — `buildTransferListQuery` and `nextHref` preserve parsed filters; tests cover paging/filters. `handled`.
- Failure mode 2: invalid status silently normalized — validation issues/recovery link handled by `parseTransferListParams`; tests cover unknown status/UUID/cursor. `handled`.
- Failure mode 3: inventing totals/count semantics while backend lacks `total_count` — no code change; kept under `d-iu-019`. `handled`.
- Permissions/scope/PII unchanged (`require_inventory`; errors sanitized). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/inventory/transfers` and `GET /v1/inventory/transfers`; no code change.
- Normal case: status=dispatched + source filter -> backend intersection, Next preserves filters.
- Edge case: `?status=bogus` -> visible alert with recovery link, not unfiltered silent results; malformed cursor -> first-page recovery.
- Unauthorized: reporting_manager denied `require_inventory` 403; no widening.
- Rollback: no code change; existing Batch 62 code preserved.

## Step 7. Implement and validate

- No code change.
- `cd dashboard && npx vitest run lib/transfers-list.test.ts components/TransfersPages.test.ts` → **2 files, 18 passed**.
- `cd backend && .venv/Scripts/python.exe -m pytest tests/test_mw19_stock_transfers.py::test_list_filters_source_destination_material_validation_and_roles -q` → **1 passed**.
- Acceptance: AC1 PASS, AC2 PASS, AC3 PASS, AC4 DECISION NEEDED, AC5 DECISION NEEDED, AC6 PASS.
- Not run: authenticated browser UAT, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only IU-031 CSV row: status stays `Partly fixed`, batch `Batch 103`, commit unchanged blank, append Batch 103 verification.
- No new decision entry: link existing `d-iu-019`.
- Append Batch 103 to `remediation-progress.md`; ledger row 16 -> PARTLY / Batch 103 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only IU-031 row changed.
- Commit docs; resume task 17, IU-049, batch 104.
