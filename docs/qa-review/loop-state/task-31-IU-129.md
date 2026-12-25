# Task 31 — IU-129 (workbook row 130, G13, priority P2)

## Step 1. Understand

### Source evidence
- Tracker IU-129 (`Partly fixed`, Batch 68): report filter form exposes all tab-supported backend filters (visits 9/material 7) with centre/engineer/model/service/material pickers and shared export construction; remaining product decisions on district contains/picker semantics and whether materials needs district/location filters (MDA-283) plus browser tests.
- Latest `review_results.jsonl` IU-129 overall `Confirmed`:
  - C1 backend supports centre_id/engineer_id/material_id/approval_state/model_id/service_type_id/limit, UI previously exposed only 4 filters/tab (now fixed Batch 68).
  - C2 district was exact-match free text with no selector/autocomplete (now select from centre list with canonical validation).
  - C3 materials had no district/centre/material/location filters; backend materials lacks district/location filter though supports centre/engineer/material (centre/engineer/material now exposed; district/location remains backend/product gap).
  - C4 `limit` query param in URL ignored by UI; page fixed at 100 (`REPORT_PAGE_SIZE`).
  - C5 screen and export rows match acceptance criterion (shared filter construction + tests).
- Related decisions: open `MDA-283` (district contains-match vs list and Materials district filter) and `d-iu-126` (reports page-size/sort/help).

### Restated problem
The dashboard now exposes every filter the backend currently supports on each tab (visits 9, materials 7) with searchable picker inputs/datalists, district select, validation and shared screen/export query construction. Remaining gaps are product/contract decisions: district semantics and whether Materials should add district/location backend filters (MDA-283), and whether URL `limit`/page-size should be honored/exposed (shared `d-iu-126`). Backend lacks district/location filter on materials; no server-side picker search endpoint exists (options come from `/v1/reports/options`).

### Acceptance criteria
1. Existing tab-supported backend filters exposed in dashboard form: visits date_from/date_to/district/centre_id/engineer_id/model_id/service_type_id/status/approval_state; materials date_from/date_to/centre_id/engineer_id/material_id/transaction_type/status — PASS (`REPORT_TAB_FIELDS` in `lib/reports.ts:82-103`; `ReportFilters.tsx`; `ReportFilters.test.ts` + `ReportsPage.test.ts`).
2. District selector replaced free text with exact list validation/canonicalisation — PASS (`districtOptionsFromCentres`, `canonicalDistrict`, `validateReportFilterOptions`; district select in `ReportFilters.tsx:403`; tests `lib/reports.test.ts` + `ReportsPage.test.ts`).
3. Materials district/location filters and district contains-match/search semantics — DECISION NEEDED (`MDA-283`; cross-ref `d-iu-129`; current exact list match and no materials district/location backend params).
4. URL `limit` honored/exposed as page-size control — DECISION NEEDED (`d-iu-126`; cross-ref `d-iu-129`; current fixed `REPORT_PAGE_SIZE=100`, `params.limit` ignored, API limit 1-500 exists).
5. Screen API query and export links constructed from identical filters; export allow-list accepts same keys — PASS (existing tests assert parity; no code change).
6. Targeted tests pass — PASS.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: reads/UI filters only; no schema change. | None |
| API / schemas / services | `backend/app/api/v1/reports.py:80-175`; `services/reports.py` visit/material filter clauses; `backend/app/api/v1/exports.py`; `backend/app/api/v1/reports.py:185+` options endpoint | Visits supports 9 filters + limit/cursor; materials supports 7 + limit/cursor; district exact casefold match; materials lacks district/location filter; limit 1-500 default 100; options endpoint supplies centres/engineers/materials/models/service types (role-gated/scoped; tested). | Materials district/location predicate, district contains semantics, picker server search if needed (`MDA-283`) |
| Web dashboard | `dashboard/lib/reports.ts:82-117,203-260,317-360,392-480`; `dashboard/components/ReportFilters.tsx:40-115,265-330,342-520`; `dashboard/app/(app)/reports/page.tsx:55-130` | Exposes all current tab fields with picker inputs/datalists + hidden values, district/status/approval selects, chips, validation; `reportApiQuery` forwards allow-listed fields + fixed `limit=100`; `params.limit` unread; export links use same valid filters. | Page-size/URL limit control; any materials district/location filter UI after backend contract |
| Mobile | — | Not affected: dashboard reports web; no API change. | None |
| Tests / contracts / docs | `dashboard/components/ReportsPage.test.ts` (19), `ReportFilters.test.ts` (6), `lib/reports.test.ts` (14); backend `tests/test_g13_reports_p1.py`, `test_reports.py`, `test_mda284_report_scope_metadata.py` | Targeted this session: dashboard **3 files, 39 passed**; backend **17 passed**. Full dashboard 852 passed/1 pre-existing; full backend 632 passed/3 skipped (no code change). | Tests for undecided district/location/limit policy blocked on decision |

## Step 3. Options

1. **Accept Batch 68 filter reachability + later picker/district fixes as PARTLY; park district/materials filters in `d-iu-129` / MDA-283 and limit/page-size in `d-iu-126` (chosen).** No code change; meets AC1,2,5,6; AC3,4 decision-gated.
2. **Add Materials district/location filters and district contains-match now.** Requires backend query predicates/joins, API query params + OpenAPI/docs, export allow-list/query parity, exact vs contains index/case/canonical semantics and UI filters; product decision MDA-283 needed.
3. **Honor arbitrary URL `limit` and expose page-size now.** Requires validated range/allowed values, page-summary math/trail reset, default and export semantics; overlaps `d-iu-126` page-size decision; rejected without decision.
4. **Server-side search endpoints for pickers now.** Current options endpoint returns complete lists; adding search endpoints requires scale evidence/API contract; not required until product/dataset size decision.

## Step 4. Recommend

- [x] Option 1 chosen: all currently supported backend filters are reachable, with district selector and parity tests; remaining items await product/API decisions.
- [x] Buildable now: none remaining without contract/product choices.
- [x] Human decision needed: `d-iu-129`/MDA-283 (district exact list vs contains/autocomplete; Materials district/location filters and backend params; picker server search if options grow), and `d-iu-126` (URL limit/page-size selector/default/reset/summary math).
- [x] Environment limitation: authenticated browser 390/768/1440px filter/picker/export verification not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read IU-129 verdict, `REPORT_TAB_FIELDS`, `ReportFilters`, validation/query/export helpers and tests.
- Failure mode 1: UI filter exposed but not forwarded to API/export — `REPORT_TAB_FIELDS` drives `parseReportSearchParams`, `reportApiQuery`, `reportExportHref` and `reportActiveFilterChips`; tests assert API/export query parity (`lib/reports.test.ts:134-145`); handled.
- Failure mode 2: unknown district silently forwarded/dropped — district options canonicalised and validated against centre list when options load; visible error `District is not in the centre list...`; handled.
- Failure mode 3: claiming materials district/location/limit delivered — explicitly kept DECISION under `d-iu-129`/`d-iu-126`; no fake filters/client-side limit; handled.
- Permissions/scope/PII unchanged (page gate `REPORT_VIEW_ROLES`; options endpoint role-gated/scoped tests pass; no API change). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/reports` filters/options/exports; backend unchanged.
- Normal case: visits shows 9 fields incl pickers + district/status/approval; materials shows 7 fields incl centre/engineer/material pickers; filter submit builds identical screen/export query.
- Edge case: invalid UUID/status/district/approval shows inline field error and no API/export call; unknown district message lists constraint.
- Unauthorized: no API/gate change; options role-gated/scoped.
- Rollback: no code change; existing Batch 68+ behavior preserved.

## Step 7. Implement and validate

- No code change.
- Ran dashboard `npx vitest run components/ReportsPage.test.ts components/ReportFilters.test.ts lib/reports.test.ts` -> **3 files, 39 passed**.
- Ran backend `.venv\Scripts\python.exe -m pytest tests/test_g13_reports_p1.py tests/test_reports.py tests/test_mda284_report_scope_metadata.py -q` -> **17 passed**.
- Same-session full suites: full dashboard **852 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**.
- Acceptance: AC1 PASS, AC2 PASS, AC3 DECISION NEEDED, AC4 DECISION NEEDED, AC5 PASS, AC6 PASS.
- Not run: authenticated browser 390/768/1440px filter/picker/export verification, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only IU-129 CSV row: status remains `Partly fixed`, batch `Batch 118`, commit unchanged blank, append Batch 118 verification.
- Append `d-iu-129 / MDA-283` cross-reference decision entry to decisions-needed.md linking `d-iu-126` for page-size/limit.
- Append Batch 118 to remediation-progress.md; ledger row 31 -> PARTLY / Batch 118 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only IU-129 row changed.
- Commit docs; resume task 32, IU-131, batch 119.
