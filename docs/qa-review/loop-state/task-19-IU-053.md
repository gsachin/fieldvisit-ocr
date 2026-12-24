# Task 19 — IU-053 (workbook row 54, G05, priority P2)

## Step 1. Understand

### Source evidence
- Tracker IU-053 (`Partly fixed`, Batch 67): entry/records separation, `Record a receipt` / `Step 1 · Find the material` and form Step 2, unique/barcode auto-select, picker only for ambiguous/multiple hits, `Recorded receipts` with `Search records` box implemented. Remaining: free-text records search across supplier/GRN line/material code (backend `q` only GRN/invoice), authenticated browser/keyboard checks at 390/768/1440.
- Latest `review_results.jsonl` IU-053 `Partly confirmed`: C2/C3/C4 fixed Batch 67; C5 recorded search only GRN/invoice; open question says no PO decision needed for search UX, backend API changes must follow contract process; browser checks unavailable.

### Restated problem
Recorded-receipts free-text search (`filter_q` → API `q`) currently matches only GRN and invoice reference. Extend it to supplier name, GRN line and material code while retaining partial/case-insensitive matching, wildcard escaping, existing filters, total_count and cursor paging; update the visible label/placeholder and add regression tests.

### Acceptance criteria
1. Receipt entry vs recorded receipts separation/labels, exact/unique auto-select, ambiguous-only picker and Quantity focus remain unchanged — PASS (Batch 67 existing tests).
2. Backend receipt list `q` matches supplier name, GRN reference, GRN line (`grn_line_no`), invoice reference and material code (partial, case-insensitive, whitespace-normalized, SQL wildcard escaped) — PASS (new test + implementation).
3. Existing filters (`supplier`, `location_id`, etc.), combined filters, `total_count` and cursor pagination continue to apply with the extended q — PASS.
4. Dashboard Records search label/placeholder name the widened fields and still forwards `filter_q` → API `q` — PASS.
5. Contract snapshot/registry/service contracts/doc counts stay consistent — PASS.
6. Authenticated browser/keyboard checks at 390/768/1440px — NOT VERIFIED (no browser session).

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: existing `inventory_transactions` columns `supplier_name`, `grn_reference`, `grn_line_no`, `invoice_reference` and material FK support search; no schema change. | None |
| API / schemas / services | `backend/app/api/v1/inventory.py:727-773` (`GET /v1/inventory/receipts`, `q` → `reference`); `backend/app/services/inventory.py:4195-4305` (`list_transactions` reference branch) | `q` matched only `grn_reference`/`invoice_reference`; now extended to supplier_name, grn_reference, grn_line_no, invoice_reference and Material.code subquery (case-insensitive/escaped); `total_count`/cursor unchanged. | None after fix |
| Web dashboard | `dashboard/app/(app)/inventory/receipts/page.tsx:705-718` (Search records label/placeholder); `receipts/page.tsx` uses `filter_q` and helper pagination (unchanged) | Label/placeholder previously said GRN/invoice reference only; now says supplier, GRN, invoice or material code. | Browser/AT validation |
| Mobile | — | Not affected: Android has no supplier-receipt search consumer found; API shape unchanged (`items`, `next_cursor`, `total_count`). | None |
| Tests / contracts / docs | `backend/tests/test_g05_receipts_list_filters.py` (new supplier/GRN-line/material-code search test, 4 tests total); `dashboard/components/ReceiptsPage.test.ts`, `ReceiptsSearchPager.test.ts` updated; OpenAPI 143/173/229; registry/route matrix/12 service contracts/doc counts 635 backend / 170 script / 229 schemas | Targeted backend 4 passed; dashboard 27 passed; contract checks pass. | Full backend result pending |

## Step 3. Options

1. **Extend existing `q` reference branch with OR conditions across supplier/GRN/GRN line/invoice/material code subquery (chosen).** Minimal, additive, reuses whitespace normalization/autoescape/conditions/total_count/cursor; no schema/API shape change; preserves all existing q behavior and tests. Meets AC1-5.
2. **Add a separate `search` API parameter and UI field.** Duplicates existing records search box and contract surface; not needed because `q` is documented reference search and action already forwards `filter_q`; rejected.
3. **Client-side filtering of loaded page.** Untruthful across cursor pages/total_count; rejected.
4. **Do nothing/document limitation.** The requested cross-field search is buildable now; rejected.

## Step 4. Recommend

- [x] Option 1 chosen: extend backend `q` OR branches + Material.code subquery; update label/placeholder and tests.
- [x] Buildable now: all code/search fields; grounded in existing receipt model and `list_transactions` contract.
- [x] Human decision needed: none (review open question confirms no PO decision needed for search UX); backend API change handled via additive description/contract refresh.
- [x] Environment limitation: authenticated browser/AT keyboard checks at 390/768/1440.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read IU-053 requirements, current list_transactions/query tests and dashboard search tests.
- Failure mode 1: `q` matching material code via join could duplicate rows — used scalar subquery `InventoryTransaction.material_id.in_(select(Material.id)...)`, no join/multiplication; total_count uses same conditions; handled.
- Failure mode 2: SQL wildcard injection (`%`, `_`) or case sensitivity — `autoescape=True` + `func.lower`/casefold retained on every field; existing `%` wildcard test still passes in 4-test suite; handled.
- Failure mode 3: combining q with supplier/location filter or pagination could diverge — `conditions` list shared by count and page query; new test includes q + supplier + location combined; handled.
- Failure mode 4: contract drift — route docstring updated, OpenAPI snapshot/registry/service contracts/route matrix/doc counts refreshed and checks pass; handled.
- Permissions/scope/PII unchanged (`require_inventory`; no new fields exposed in response beyond existing receipt data; free-text search only filters). Verdict: **APPROVE**.

## Step 6. Impact analysis and dry run

- Callers/consumers: `GET /v1/inventory/receipts` only passes `reference=q`; `/inventory/transactions` passes `reference=None`; dashboard receipts page forwards `filter_q` to `q`. Webhook/mobile none.
- Normal case: `q=northmed` returns receipt with supplier NorthMed; `q=line-77` matches GRN line; `q=iu053-beta` matches material code; `q=GRN-IU053` matches two receipts.
- Edge case: no match returns empty + total_count 0; `%` remains escaped (existing test); blank/whitespace q trimmed/no filter; combined `q + supplier + location` narrows correctly.
- Unauthorized: `require_inventory` 403 unchanged; no data scope widening (same receipt rows as before, only filter predicate).
- Rollback: revert `backend/app/services/inventory.py` reference branch + docstring/label/tests/contracts; no migration.

## Step 7. Implement and validate

- Test first: added `test_receipt_records_search_matches_supplier_grn_line_and_material_code`; ran and confirmed failure before implementation (no `northmed` match).
- Implemented: extended `list_transactions` reference OR conditions (`supplier_name`, `grn_reference`, `grn_line_no`, `invoice_reference`, `Material.code` subquery); route docstring updated; dashboard label/placeholder updated; test expectations updated.
- Validation:
  - `cd backend && .venv/Scripts/python.exe -m pytest tests/test_g05_receipts_list_filters.py -q` → **4 passed**.
  - `cd dashboard && npx vitest run components/ReceiptsPage.test.ts components/ReceiptsSearchPager.test.ts lib/receipts-filters.test.ts app/(app)/inventory/receipts/actions.test.ts` → **4 files, 27 passed**.
  - `dashboard`: `npm run typecheck`, `npm run lint`, `npm run build` → pass.
  - Full dashboard `npm run test` → **848 passed, 1 failed** (`app/(app)/admin/models/actions.test.ts` pre-existing).
  - Scripts `pytest scripts/tests` → **169 passed, 1 failed** (pre-existing hardcoded-163 vs 173).
  - Contracts: OpenAPI strict 143/173/229, registry PASS, parity PASS, route matrix PASS (174/173), service OpenAPI current, doc counts 635 backend / 170 script / 229 schemas.
  - Boundaries: 2 pre-existing dashboard violations; PII: 7 pre-existing backend GSTIN test literals.
  - Full backend suite: **632 passed, 3 skipped** in 517.49s (8m 37s, SQLite; 3 PostgreSQL tests skipped without `TEST_POSTGRES_DATABASE_URL`; 635 collected matches doc counts).
- Acceptance: AC1 PASS, AC2 PASS, AC3 PASS, AC4 PASS, AC5 PASS, AC6 NOT VERIFIED (no authenticated browser).

## Step 8. Commit the code

- Commit 1 `d736e8b`: `fix(qa): IU-053 receipt records free-text search (batch 106)` — backend service/route/tests, dashboard receipts label/tests, OpenAPI snapshot, registry/route matrix, 12 service contracts and doc counts staged by explicit path.

## Step 9. Record, verify, commit

- Update only IU-053 CSV row: status remains `Partly fixed`, batch `Batch 106`, commit = Commit 1 SHA, append Batch 106 implementation/verification note preserving Batch 67 note.
- No new decision entry (no product policy pending; browser limitation recorded).
- Append Batch 106 to `remediation-progress.md`; ledger row 19 -> PARTLY / Batch 106 / commit SHA / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only IU-053 row changed.
- Commit docs; resume task 20, IU-054, batch 107.
