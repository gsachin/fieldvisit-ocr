# Task 38 — MDA-174 (workbook row 318, G05, priority P2)

## Step 1. Understand

### Source evidence
- Tracker MDA-174 (`Partly fixed`, Batch 74): system_admin receipt role summary re-verified with shared receipt defects largely fixed across Batches 3/30/31/40/66/67/68/72 (layout/search/dates/preview/draft/keyboard/cutoff/copy/correction/empty states/accessibility); cost column/CSV export/void override/bulk receipt import remain open product/feature decisions.
- Latest `review_results.jsonl` MDA-174 overall `Confirmed`:
  - C1 system_admin can post receipts, enter received cost and view cost (holds RECEIPT_ROLES + COST_ROLES).
  - C2 same shared receipts defects apply to system_admin: grid/picker/>200/preview/draft/keyboard, missing reference/location search, date boundary, pager, jargon, load-failure handling, correction, reports receipt refs.
  - C3 no way to void/override a wrong receipt beyond adjustment; receipts immutable.
  - C4 no receipts cost column or receipts CSV export; report/exports lack receipt references/cost.
  - C5 no bulk receipt import (import datasets materials/opening_stock only).
  - C6 required outcome `Verified` / validation evidence incomplete.
- Live remediation: shared receipt defects fixed across Batches 3/30/31/40/66/67/68/72/106/107 (dedicated grids, >200 material search, preview location, draft preservation, keyboard/44px, supplier/GRN/invoice references and search, date boundary UTC/IST labels, pager/total, jargon removal, trusted error/empty states, correction path/prefill, empty states, accessibility); this loop's Batch 106/107 added supplier/GRN-line/invoice/material-code search and guided receipt form sections/steps. Still open: reports receipt references under parked `MDA-172`; receipt timezone day-boundary policy `d-iu-057`; cost column/CSV export/void override/bulk import decisions (`d-mda-174`).

### Restated problem
System_admin role capabilities (post receipt, enter received cost, view cost/detail/list) and the bulk of shared receipt usability/accessibility fixes are live and tested. Remaining gaps are product/feature scopes with no approved contract: cost/valuation column and receipts CSV export, void/override or admin correction workflow beyond an adjustment movement, bulk receipt import dataset, reports receipt references (`MDA-172` parked), and the receipt date-boundary/timezone confirmation (`d-iu-057`).

### Acceptance criteria
1. system_admin can post receipts, enter received cost and view received cost on entry/detail (RECEIPT_ROLES + COST_ROLES; non-cost roles cannot enter cost) — PASS (backend/dashboard code; receipt tests).
2. Shared receipt defects fixed for system_admin: layout/labels, >200 material search, preview location, draft preservation, keyboard/44px, reference/location & supplier/GRN/invoice/material code search, date boundary validation/labels, forward pagination/total, jargon/trusted errors/empty states, correction prefill, accessibility — PASS for delivered items (receipt tests); reports receipt references/parking — DECISION NEEDED (`MDA-172` parked); timezone policy confirmation — DECISION NEEDED (`d-iu-057`).
3. Void/override wrong receipt beyond adjustment — DECISION NEEDED (`d-mda-174`; receipts are immutable applied received transactions; adjustment requires different approver).
4. Receipts cost column / CSV export / cost in reports — DECISION NEEDED (`d-mda-174`; list has no cost column; exports proxy only visits/materials; `MATERIAL_CSV_COLUMNS` lacks receipt refs/cost).
5. Bulk receipt import — DECISION NEEDED (`d-mda-174`; import datasets only materials/opening_stock).
6. Targeted tests and full suites pass — PASS (targeted dashboard 11 files 70 passed; backend receipt tests 11 passed); browser/e2e manual verification NOT VERIFIED.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | InventoryTransaction received rows status `approved`, immutable; adjustments separate transaction | Receipts direct-posted; no void/reversal endpoint/field. | Void/override/correction workflow needs product/data decision (additive reversal record or adjustment process only) |
| API / schemas / services | `backend/app/api/v1/inventory.py` receipts list/create, `require_receipt`, cost field role checks, list/detail cost visibility; `services/inventory.py` `cost_snapshot`, receipt search/date filters, duplicate key; exports only visits/materials; reports material rows (MDA-172 parked) | system_admin in RECEIPT_ROLES/COST_ROLES; cost accepted for COST_ROLES; list/detail APIs include cost for cost-visible roles; q search covers supplier/GRN/GRN line/invoice/material code; receipts not in exports or imports datasets; report material rows lack receipt refs/cost. | Cost/export contract, void/reversal API, bulk import parsing/template, report receipt fields policy |
| Web dashboard | `dashboard/app/(app)/inventory/receipts/page.tsx` (role-aware copy, steps, filters, total/pager, trusted guard, no cost column/export); `components/SupplierReceiptForm.tsx` (sections, GRN/invoice rule, cost field for COST_ROLES, draft/add-another preservation); `dashboard/lib/imports.ts` (`ImportDataset = materials | opening_stock`); `dashboard/app/api/exports/[kind]` only visits/materials | Receipts list/detail entry and shared fixes live; list has no cost column/export; no void/override action; no bulk import dataset. | Cost column/export UI, void/override UI, bulk import UI after decisions |
| Mobile | — | Android unaffected; field receipts workflow unchanged. | None |
| Tests / contracts / docs | Dashboard receipt suites 11 files / 70 passed (`ReceiptsPage`, `ReceiptsDateFilterPage`, `ReceiptsSearchPager`, `ReceiptsTrustedQueryState`, `ReceiptSessionCount`, `SupplierReceiptForm`, receipt lib tests, `receipts/actions`); backend `test_mw18_supplier_receipts.py`, `test_g05_receipts_list_filters.py`, `test_g05_receipts_date_boundary.py` | Targeted this session: dashboard **11 files, 70 passed**; backend **11 passed**. Full dashboard 853 passed/1 pre-existing; full backend 632 passed/3 skipped (no code change). | Tests for undecided export/cost/void/import/reports refs blocked; browser/e2e unavailable |

## Step 3. Options

1. **Accept role summary/shared fixes as PARTLY; record remaining feature/contract decisions in `d-mda-174` linking `MDA-172` and `d-iu-057` (chosen).** No code change.
2. **Implement cost column/CSV export now.** Requires deciding visible roles/fields (cost valuation vs sale/GST), masking/format, export endpoint/proxy allow-list/headers/audit, truncation and report parity; product/security policy needed. Rejected without decision.
3. **Implement void/override or admin correction workflow now.** Receipts are immutable direct-posted approved transactions; requires data model for reversal/correction linkage, separation-of-duties/self-approval policy, audit/stock impact and tests; not specified. Rejected without decision.
4. **Implement bulk receipt import dataset now.** Requires template format, validation (GRN/invoice/serial/cost/location), duplicate/idempotency semantics, error report, import permissions and backend service/tests; product decision needed. Rejected without decision.
5. **Add receipt refs/cost to reports/CSV now.** Reports receipt references are parked under `MDA-172`; requires report schema/CSV columns/scope decisions; rejected until decided.

## Step 4. Recommend

- [x] Option 1 chosen: system_admin role capabilities and delivered shared receipt fixes verified; remaining gaps are product/feature decisions recorded in `d-mda-174` with links to `MDA-172`, `d-iu-057`, `d-iu-058/d-iu-060`.
- [x] Buildable now: none remaining without product/contract decisions.
- [x] Human decision needed: `d-mda-174` — cost/valuation column & receipts CSV export fields/roles; void/override vs adjustment-only correction policy; bulk receipt import need/template/validation; receipt reports refs via `MDA-172`; timezone boundary confirmation via `d-iu-057`.
- [x] Environment limitation: authenticated browser/e2e 390/768/1440px, scanner/keyboard, PostgreSQL runtime not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read MDA-174 verdict, receipts page/form/lib/import datasets/backend receipt service/export proxy and tests.
- Failure mode 1: system_admin cost/role capability misstated — RECEIPT_ROLES/COST_ROLES verified; cost field visible/editable for COST_ROLES on form and rendered on detail; list intentionally has no cost column (recorded as decision); handled.
- Failure mode 2: shared receipt defects claimed fixed without evidence — targeted 11 dashboard files 70 tests and 11 backend tests pass; all cited defects have earlier Batch rows; reports refs/timezone kept open; handled.
- Failure mode 3: unilaterally adding cost export/void/import — explicitly kept DECISION; no code change; handled.
- Permissions/scope/PII unchanged (no code change; RECEIPT_ROLES/COST_ROLES gates intact; no cost leak to non-cost roles). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/inventory/receipts`, `/inventory/new` receipt flow, `/inventory/[id]` receipt detail, exports/imports/reports; no change this task.
- Normal system_admin: post receipt with cost, see cost on detail/entry, search/paginate receipts, preserve draft/add-another line; dashboard copy explains system_admin-only post+cost combo.
- Edge case: non-cost role cannot submit cost; duplicate receipt returns RECEIPT_DUPLICATE with existing link; invalid dates/status/error code handled with trusted copy.
- Unauthorized: receipts page INVENTORY_ROLES; post requires RECEIPT_ROLES; cost fields COST_ROLES; unchanged.
- Rollback: no code change; existing batches preserved.

## Step 7. Implement and validate

- No code change.
- Ran dashboard receipt suites `npx vitest run` 11 files (`ReceiptsPage`, `ReceiptsDateFilterPage`, `ReceiptsSearchPager`, `ReceiptsTrustedQueryState`, `ReceiptSessionCount`, `SupplierReceiptForm`, receipt lib tests, `receipts/actions`) -> **11 files, 70 passed**.
- Ran backend `.venv\Scripts\python.exe -m pytest tests/test_mw18_supplier_receipts.py tests/test_g05_receipts_list_filters.py tests/test_g05_receipts_date_boundary.py -q` -> **11 passed**.
- Same-session full suites: full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**.
- Acceptance: AC1 PASS, AC2 PASS delivered / DECISION reports refs+timezone, AC3 DECISION, AC4 DECISION, AC5 DECISION, AC6 PASS tests / browser NOT VERIFIED.
- Not run: authenticated browser/e2e 390/768/1440px, scanner/keyboard, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only MDA-174 CSV row: status remains `Partly fixed`, batch `Batch 125`, commit unchanged blank, append Batch 125 verification.
- Append `d-mda-174` decision entry to decisions-needed.md linking `MDA-172`, `d-iu-057`, `d-iu-058/d-iu-060`.
- Append Batch 125 to remediation-progress.md; ledger row 38 -> PARTLY / Batch 125 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only MDA-174 row changed.
- Commit docs; resume task 39, MDA-179, batch 126.
