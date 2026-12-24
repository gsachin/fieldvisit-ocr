# Task 23 — IU-061 (workbook row 62, G05, priority P2)

## Step 1. Understand

### Source evidence
- Tracker IU-061 (`Partly fixed`, Batch 67): backend receipts list accepts `location_id`, `q` reference search, limit 1–200 and returns `total_count`; UI exposes location/reference/material/supplier/date filters, total summary and cursor paging; remaining: UI page-size selector, history-aware material filter, browser/e2e evidence.
- Latest `review_results.jsonl` IU-061 `Confirmed`: C1 location_id route gap, C2 reference search, C3 total/page size, C4 UI filters were addressed by Batches 30/67 (and Batch 106 widened q to supplier/GRN line/material code); remaining design choices for page-size and history material filter are shared with IU-057 (`d-iu-057`); browser/e2e unavailable.

### Restated problem
Backend and UI receipt-list capability is delivered and tested; remaining page-size control and history-aware material filter are the same UX/contract choices tracked in `d-iu-057`, with browser validation unavailable.

### Acceptance criteria
1. Backend receipts list accepts location_id and q reference search with escaping/limit 1–200 and returns total_count — PASS (route/service; 4 backend tests incl combined filters and wildcard escape).
2. UI exposes location, reference, material, supplier and date filters, total summary and First/Previous/Next cursor paging — PASS (existing receipt page/helper tests).
3. Page-size selector and history-aware material filter covering inactive/referenced materials — DECISION NEEDED (`d-iu-057`/`d-iu-061`).
4. Authenticated browser/e2e verification of list behavior with >50 receipts/multi-location/GRN fixtures — NOT VERIFIED (no browser/QA dataset).
5. Targeted tests pass — PASS.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: existing transaction fields/FKs support filters/search/total; no migration. | None |
| API / schemas / services | `backend/app/api/v1/inventory.py:727-773`; `services/inventory.py:4195-4350`; `api_schemas/inventory.py` MaterialTxnList | Receipts list accepts supplier/material/location/q/date/limit 1–200/cursor, applies filters and returns items/next_cursor/total_count; q covers supplier, GRN, GRN line, invoice, material code (Batch 106). | No history material filter contract; page-size URL design open |
| Web dashboard | `dashboard/app/(app)/inventory/receipts/page.tsx:90-150,233-256,373-382,700-780,900-950`; `dashboard/lib/receipts-filters.ts` | UI exposes all current filters, totals, trail paging and error/empty guard; page size fixed 50; material select active-only 200 catalog. | Page-size selector/history material filter decision + browser e2e |
| Mobile | — | Not affected: no Android receipt-list consumer in scope; API shape unchanged. | None |
| Tests / contracts / docs | `backend/tests/test_g05_receipts_list_filters.py` (4 tests); receipt dashboard suites 8 files 60 passed; full backend 632/3 skipped; full dashboard 850/1 pre-existing | Existing tests cover location/reference/total/cursor/combined filters and UI list; no tests for undecided page-size/history filter. | Browser/e2e fixture absent |

## Step 3. Options

1. **Keep delivered list capability as PARTLY with shared decision `d-iu-057` (chosen).** No code change. Avoids guessing page-size options/cursor-trail semantics and history-aware material filter UI/API; meets AC1-2,5; AC3 decision; AC4 unavailable.
2. **Add page-size/history filter now by guess.** Needs choices on page sizes/reset behavior and whether inactive materials come from `include_inactive=true` vs new search contract; risks duplicate/conflicting work with IU-057; rejected pending decision.
3. **Client-side page slicing or active-only material extend.** Untruthful across cursor pages/doesn't cover inactive historical materials; rejected.

## Step 4. Recommend

- [x] Option 1 chosen: backend/UI delivered filters/totals/paging verified; remaining items tracked in shared `d-iu-057` (and referenced for IU-061).
- [x] Buildable now: none remaining without UX/contract decision.
- [x] Human decision needed: shared `d-iu-057` page-size options/default/reset and history-aware material filter contract (keep creation picker active-only).
- [x] Environment limitation: authenticated browser/e2e with >50 receipts/multi-location/GRN dataset.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read IU-061 review, current route/service/page and tests.
- Failure mode 1: claiming history-aware material filter exists when material select remains active-only 200 catalog — explicitly recorded as remaining under `d-iu-057`; handled.
- Failure mode 2: reference search wildcard/case issues — backend test `%` wildcard returns empty and supplier/GRN-line/material-code searches pass; handled.
- Failure mode 3: page-size/cursor mismatch if guessed — no code added; decision records reset semantics; handled.
- Permissions/scope/PII unchanged (`require_inventory`; no new data/contract); handled. Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/inventory/receipts` UI and `GET /v1/inventory/receipts`; no code change this task.
- Normal case: filter by location + q=GRN fragment; total_count and cursor traversal show matching receipts.
- Edge case: q=`%` escaped returns none; combined filters narrow; page >1 uses trail cursor; error banner suppresses false empty state.
- Unauthorized: `require_inventory` 403 unchanged; read-only roles see list only; no widening.
- Rollback: no code change; Batches 28/30/67/106 preserved.

## Step 7. Implement and validate

- No code change.
- Same-session backend `pytest tests/test_g05_receipts_list_filters.py -q` -> **4 passed**.
- Same-session receipt dashboard suites **8 files, 60 passed** (includes ReceiptsSearchPager, ReceiptsDateFilterPage, ReceiptsPage, filters helpers).
- Same-session full backend 632 passed/3 skipped; full dashboard 850 passed/1 pre-existing; contract checks pass.
- Acceptance: AC1 PASS, AC2 PASS, AC3 DECISION NEEDED, AC4 NOT VERIFIED, AC5 PASS.
- Not run: authenticated browser/e2e >50/multi-location fixture, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only IU-061 CSV row: status remains `Partly fixed`, batch `Batch 110`, commit unchanged blank, append Batch 110 verification.
- No new decision entry required: link shared `d-iu-057` and note applies to IU-061 (add cross-reference line in decisions log).
- Append Batch 110 to `remediation-progress.md`; ledger row 23 -> PARTLY / Batch 110 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only IU-061 row changed.
- Commit docs; resume task 24, IU-079, batch 111.
