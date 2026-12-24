# Task 12 — IU-019 (workbook row 20, G04, priority P2)

## Step 1. Understand

### Source evidence
- Tracker IU-019: `Partly fixed`, Batch 62, covering shared root IU-020/IU-031/IU-081/IU-086. Note says transfers list forwards backend-supported `source_location_id`, `destination_location_id`, `material_id` filters alongside status; invalid status/malformed UUID filters/malformed cursors render visible validation alerts with recovery link; load errors use trusted copy; `error_code` remains allowlisted (no raw `?error=`); all filters preserved on Next page; filtered empty state and Clear all added. Remaining design-gated: code/actor/date filters, total/per-status counts, Previous/First cursor history, page-size/sort.
- Latest `review_results.jsonl` IU-019: overall `Confirmed`, C1 (only status filter; backend accepts source/destination/material), C2 (no code/actor/date search), C3 (no total count), C4 (next-only pagination), C5 (`?status=bogus` silently normalized), C6 (`?error=` displayed verbatim) confirmed; C7 acceptance conditions only.
- Batch 62 addressed C1, C5, C6 and partial filtering/validation; current task verifies and parks remaining list-contract/product decisions.

### Restated problem
The stock transfers list originally exposed only status, silently dropped malformed URL values, reflected arbitrary `?error` text, and lacked totals/previous paging/code-actor-date search. Batch 62 implemented the buildable UI/backend-supported filters and safe query handling; the rest requires API contract/product decisions.

### Acceptance criteria
1. Page forwards existing backend source/destination/material filters alongside status — PASS.
2. Invalid status/malformed UUID/cursor shows visible validation alert with recovery link; raw `?error` text is not rendered and `error_code` is allowlisted — PASS.
3. Filter state preserved when paging; filtered empty state/Clear all — PASS.
4. Code/actor/date search, total/per-status counts, Previous/First cursor history, page-size/sort — DECISION NEEDED (not implemented).
5. Targeted API/UI tests pass — PASS.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: no schema change requested for list filters yet; code/actor/date may require query changes after decision. | None until decision |
| API / schemas / services | `backend/app/api/v1/inventory.py:499-520`; `backend/app/services/inventory.py:3502-3547`; `backend/app/api_schemas/inventory.py:292-295` | Accepts status/source/destination/material/limit/cursor, rejects invalid status; response has items/next_cursor only. | No code/actor/date filters, total, previous cursor |
| Web dashboard | `dashboard/app/(app)/inventory/transfers/page.tsx:42-58,226-340`; `dashboard/lib/transfers.ts:817-825` | Forwards source/destination/material, validates query, allowlists error_code, preserves filters on Next. | No code/actor/date, totals, previous; no page-size/sort |
| Mobile | — | Not affected: dashboard-only list page; API contract unchanged this batch. | None |
| Tests / contracts / docs | `backend/tests/test_mw19_stock_transfers.py::test_list_filters_source_destination_material_validation_and_roles`; `dashboard/lib/transfers-list.test.ts` (5); `dashboard/components/TransfersPages.test.ts` (13); decision `d-iu-019` | Targeted run: backend 1 passed; dashboard 18 passed. | Contract/product decisions pending |

## Step 3. Options

1. **Accept Batch 62 as PARTLY and document remaining contract/product decisions in `d-iu-019` (recommended).** No code change. Meets AC1-3,5; AC4 decision.
2. **Implement code/actor/date filters + totals + previous cursor now.** Requires API contract additions (`total_count`, previous/back cursor strategy or cursor stack, response/query fields), index/performance choices, dashboard layout, and product confirmation of which fields are searchable; inventing scope/contract rejected.
3. **Implement only previous-cursor client stack using existing cursor?** API emits only forward cursors; no reverse cursor or offset is defined, so server/contract work is needed; rejected without decision.

## Step 4. Recommend

- [x] Option 1 chosen: Batch 62 delivered all currently specified/backed filters and safe URL handling; remaining list capabilities need design/PO decision.
- [x] Buildable now: none remaining without contract/policy.
- [x] Human decision needed (`d-iu-019`): which filters (code, actor, date range fields), total-count semantics, previous/first cursor strategy (reverse cursor vs cursor-stack vs offset), page-size/sort options, and accepted query performance.
- [x] Environment limitation: authenticated inventory_user browser UAT at 390/768/1440px not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned for this verification-only record).
- Failure mode 1: `?error=` arbitrary text could still render — page reads only `error_code` via `transferQueryError` allowlist (`transfers.ts:817-825`); raw `error` param not rendered; tests cover. `handled`.
- Failure mode 2: invalid status silently cleared — page/lib validate and render alert with recovery link; backend independently rejects invalid status. `handled`.
- Failure mode 3: filters lost on pagination — page preserves filters in Next link; tests cover. `handled`.
- Permissions/scope/PII unchanged (list remains `require_inventory`). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/inventory/transfers` dashboard page and `GET /v1/inventory/transfers`; no contract change this batch.
- Normal case: filter by source location -> matching rows; Next page preserves source filter.
- Edge case: `?status=bogus` -> validation alert + recovery link, empty-state not "No stock transfers yet"; malformed UUID/cursor -> alert.
- Unauthorized: field_visitor denied `require_inventory` list route as before; no scope change.
- Rollback: documentation-only validation; Batch 62 code preserved.

## Step 7. Implement and validate

- No code change.
- Ran backend `.venv\Scripts\python.exe -m pytest tests/test_mw19_stock_transfers.py::test_list_filters_source_destination_material_validation_and_roles -q` -> **1 passed**.
- Ran dashboard `npx vitest run lib/transfers-list.test.ts components/TransfersPages.test.ts` -> **2 files, 18 passed**.
- Acceptance: AC1 PASS, AC2 PASS, AC3 PASS, AC4 DECISION NEEDED, AC5 PASS.
- Not run: authenticated browser direct-URL UAT, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only. Batch 62 code unchanged; tracker commit left blank.

## Step 9. Record, verify, commit

- Update only IU-019 CSV row: status stays `Partly fixed`, batch `Batch 99`, commit unchanged blank, append Batch 99 verification.
- Append `d-iu-019` to decisions-needed.md covering remaining list filters/counts/previous paging contract.
- Append Batch 99 to remediation-progress.md; ledger row 12 -> PARTLY / Batch 99 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only IU-019 row changed.
- Commit docs; resume task 13, IU-020, batch 100.
