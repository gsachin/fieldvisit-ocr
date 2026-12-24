# Task 21 — IU-057 (workbook row 58, G05, priority P2)

## Step 1. Understand

### Source evidence
- Tracker IU-057 (`Partly fixed`, Batch 67): Batches 28/30/67 delivered client/inline UTC date validation, error-or-empty guard, `Showing X–Y of Z` totals, Previous/First cursor trail, Location + reference search and UTC/IST labels; remaining recorded: removable active-filter chips, page-size control, history-aware server-searched material filter across inactive/referenced materials, authenticated browser/e2e tests at widths.
- Latest `review_results.jsonl` IU-057 `Confirmed`: C1/C2/C3/C4/C6 largely delivered by Batches 28/30/67; C5 static material select still active-only; corrected feedback lists chips, page-size, history-aware material search and timezone confirmation; open question notes browser/QA dataset blocked and target timezone (IST vs UTC) needs product/deployment confirmation (IU-005).

### Restated problem
Receipt list truthfulness (date validation, error-vs-empty guard, counts/pager, location/reference search, UTC labels) is live and tested. Remaining items involve UX/filter contract choices (removable chips, page-size options/control, server-searched history-aware material filter covering inactive/referenced materials) and confirming target timezone policy; browser validation is unavailable.

### Acceptance criteria
1. Inline validation rejects malformed dates and From>To before API calls — PASS (Batch 28 `validateReceiptDates`; receipt suites).
2. Error banner and `No receipts match these filters` never render together — PASS (existing `!receiptsError` guard + tests).
3. `Showing X–Y of Z`, Previous/First cursor trail and truthful totals work — PASS (existing pager tests).
4. Location filter and free-text reference search (supplier/GRN/line/invoice/material code) exist UI/API — PASS (Batches 30/106; new backend search test 4 passed).
5. UTC date boundaries + IST display/UTC hover labels declared — PASS; confirms current contract, but target deployment timezone remains product decision (`d-iu-057`/IU-005).
6. Removable active-filter chips, page-size control and history-aware server-searched material filter covering inactive/referenced materials — DECISION/DESIGN NEEDED (`d-iu-057`).
7. Authenticated browser/e2e checks at 390/768/1440px with inactive historical receipt fixture — NOT VERIFIED (no browser/QA dataset).

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: receipt rows reference materials including inactive; search/filter uses existing columns/FKs; no migration needed. | None |
| API / schemas / services | `backend/app/api/v1/inventory.py:727-773`; `services/inventory.py:4195-4305,4330-4380`; `api_schemas/inventory.py` MaterialTxnList/Receipt schemas | Receipt list accepts supplier/material/location/q/date/limit/cursor; q covers supplier, GRN, GRN line, invoice, material code (Batch 106); returns items, next_cursor, total_count; limit 1–200. | No dedicated history material option/search contract; page-size URL/contract design open |
| Web dashboard | `dashboard/app/(app)/inventory/receipts/page.tsx:90-150,233-256,373-382,700-780,900-950`; `dashboard/lib/receipts-filters.ts` | Date validation/errors, guard, pager/trail/totals, location/reference filters, UTC labels live; material filter select built from active `/v1/materials?limit=200` catalog; no chips/page-size control. | C5/history filter, chips/page-size design + browser checks |
| Mobile | — | Not affected: Android receipt list consumer not present; API shape unchanged. | None |
| Tests / contracts / docs | `dashboard/components/ReceiptsSearchPager.test.ts` (5), `ReceiptsDateFilterPage.test.ts` (4), `ReceiptsTrustedQueryState.test.ts` (6), `SupplierReceiptForm.test.ts` (12), `ReceiptsPage.test.ts` (11), `lib/receipts-filters.test.ts` (9), `lib/supplier-receipts.test.ts` (10), receipt actions (3) = 60 passed; backend `test_g05_receipts_list_filters.py` 4 passed; `test_mw18` included in full backend 632 passed/3 skipped | Existing suites cover delivered truthful-list pieces; no tests for undecided chips/page-size/history filter. | Browser/e2e and decided UI tests pending |

## Step 3. Options

1. **Keep delivered truthful-list work as PARTLY and record remaining UX/contract decisions in `d-iu-057` (chosen).** No code change. Preserves current API/UI; avoids guessing chip behaviour, page-size options/cursor-trail semantics, history material search UI/API contract, or target timezone. Meets AC1-5; AC6 decision; AC7 unavailable.
2. **Add chips/page-size/history-aware filter now by guess.** Needs choices: chip removal URL semantics, page sizes (25/50/100/200), whether changing page size resets trail/cursor, material filter source (include inactive referenced materials via `include_inactive=true` vs new `/v1/materials?referenced...` endpoint vs server search box), and timezone target (UTC vs IST display/filter policy). Risk of contract/UX churn and test assumptions. Rejected.
3. **Client-side only material filter chips.** Doesn't cover inactive/referenced materials across pages and cannot be truthful for totals; rejected.

## Step 4. Recommend

- [x] Option 1 chosen: delivered date/error/count/pager/location/reference/UTC work verified; remaining UX/timezone items documented in `d-iu-057`.
- [x] Buildable now: none remaining without a design/product choice.
- [x] Human decision needed: `d-iu-057` — (a) target timezone policy confirm UTC boundaries + IST display (current) vs switch to IST boundaries; (b) page-size control options/default and cursor-trail reset (suggest 25/50/100/200, default 50, change resets trail); (c) removable chip wording/behaviour and Clear all; (d) history material filter: include inactive materials referenced by receipts via `include_inactive=true` + server search how? (suggest server-searched material filter with inactive included and selected fallback option).
- [x] Environment limitation: authenticated browser/e2e at 390/768/1440 with inactive historical receipt fixture.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read IU-057 claims, current page/helper/tests.
- Failure mode 1: adding naive include_inactive select could expose inactive materials for new receipt entry — intended only for recorded filter; must keep receipt creation picker active-only; decision records separation. `handled` (no code change).
- Failure mode 2: page-size change without resetting cursor trail could send invalid cursor with different limit — decision records reset semantics; no code added. `handled`.
- Failure mode 3: timezone wording already UTC boundaries/IST display; claiming IST boundaries would be false — task records current contract and open IU-005 confirmation. `handled`.
- Failure mode 4: test suite prior passed; no regressions from Batch 106 search extension (4 backend tests, 60 receipt suite tests). `handled`.
- Permissions/scope/PII unchanged (no code change; receipt filter remains INVENTORY_ROLES; material search not broadened). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/inventory/receipts` and `GET /v1/inventory/receipts`; no code change this task.
- Normal case: `filter_from > filter_to` shows inline error and no API request; API error shows banner without empty state; `Showing 1–50 of N` with First/Previous/Next trail; reference search matches supplier/GRN/line/invoice/material code.
- Edge case: historical receipt for inactive material currently not selectable in Material filter (remains gated by d-iu-057); date UTC boundary uses next-day exclusive; empty filtered result only when no error.
- Unauthorized: `require_inventory` unchanged; read-only roles see records without posting; no widening.
- Rollback: no code change; prior batches preserved.

## Step 7. Implement and validate

- No code change.
- Targeted receipt dashboard suites re-run at HEAD: **8 files, 60 passed** (includes date filter, trusted query state, search pager, form, page, helper and action tests).
- Backend `test_g05_receipts_list_filters.py` re-run at HEAD: **4 passed** (includes Batch 106 supplier/GRN-line/material-code search). Same-session full backend 632 passed/3 skipped; full dashboard 850 passed/1 pre-existing failure.
- Acceptance: AC1 PASS, AC2 PASS, AC3 PASS, AC4 PASS, AC5 PASS, AC6 DECISION NEEDED, AC7 NOT VERIFIED.
- Not run: authenticated browser/e2e 390/768/1440px with inactive-material historical fixture, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only IU-057 CSV row: status remains `Partly fixed`, batch `Batch 108`, commit unchanged blank, append Batch 108 verification.
- Add `d-iu-057` to `decisions-needed.md` (timezone confirmation, chips/page-size, history-aware material filter).
- Append Batch 108 to `remediation-progress.md`; ledger row 21 -> PARTLY / Batch 108 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only IU-057 row changed.
- Commit docs; resume task 22, IU-060, batch 109.
