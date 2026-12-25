# Task 46 — MDA-283 (workbook row 427, G13, priority P2)

## Step 1. Understand

### Source evidence
- Tracker MDA-283 (`Partly fixed`, Batch 68): filter pickers and presets are surfaced and validated; district matching semantics/material-district filter remain Decision-needed (PO) as noted in review; browser tests pending.
- Latest `review_results.jsonl` MDA-283 overall `Partly confirmed`:
  - C1 Reports UI exposed only subset of supported filters: visits missing centre_id, engineer_id, model_id, service_type_id, approval_state; materials missing material_id (now delivered Batch 68/later picker work).
  - C2 district filtering exact-match `func.lower(Address.district) == district.strip().casefold()` so Mumbai misses Mumbai Suburban; UI free-text without exactness indication (now district is selector from centre list with canonical validation; backend still exact-match).
  - C3 Materials report has no district filter in UI/backend/export (visits only) — still absent.
  - C4 whether district should be contains-match or district list (and screen/export alignment) requires decision; neither option implemented (district list now implemented in UI; backend exact-match retained; contains-match adoption undecided).
  - C5 no dashboard component/e2e tests for filters/district matching; backend tests exact district only (dashboard tests now exist; browser/e2e absent).
  - C6 priority grouping note.
- Existing loop decision: `d-iu-129 / MDA-283` (task 31 Batch 118) records district contains vs exact list, Materials district/location backend filters, picker scale/server search; linked here.

### Restated problem
All currently supported backend filters are now reachable in the dashboard (visits 9 / materials 7) through validated pickers/selects, and the district field is a controlled center-list selector instead of free text. The remaining policy choices are whether district should become contains-match search (e.g. Mumbai finds Mumbai Suburban) instead of exact list selection, and whether Materials should gain district (and/or location) filters with backend route/service/export predicate additions; both remain under `d-iu-129`/MDA-283.

### Acceptance criteria
1. Supported backend filters surfaced in UI: visits date_from/date_to/district/centre_id/engineer_id/model_id/service_type_id/status/approval_state; materials date_from/date_to/centre_id/engineer_id/material_id/transaction_type/status — PASS (`REPORT_TAB_FIELDS`, `ReportFilters`, `ReportsPage`/`ReportFilters` tests).
2. District UI no longer free-text unqualified: controlled district select built from centre list with canonicalisation and validation; backend remains exact casefold equality — PASS for selector/validation; contains-match semantics — DECISION NEEDED (`d-iu-129`).
3. Materials district filter / district or location backend support — DECISION NEEDED (`d-iu-129`; currently materials supports centre/engineer/material/transaction/status only; district absent from UI/route/service/export).
4. Component/backend tests for exposed filters/validation — PASS (dashboard targeted 3 files 39 passed; backend `test_reports.py` exact district tests pass in full suite); contains-match/materials-district tests blocked on decision; browser/e2e NOT VERIFIED.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: filter predicates only; no schema change unless chosen filters need joins/indexes. | None until decision |
| API / schemas / services | `backend/app/api/v1/reports.py:80-175`; `backend/app/api/v1/exports.py`; `backend/app/services/reports.py` visit/material filters; `tests/test_reports.py` exact district assertions | Visits supports 9 filters incl district exact casefold; materials supports 7 filters (no district/location); exports mirror same params. District seed list comes from centre options in `/v1/reports/options` (validated/canonicalised in dashboard). | Contains-match vs list decision; materials district/location predicates if chosen (`d-iu-129`) |
| Web dashboard | `dashboard/lib/reports.ts:82-117,203-260,392-480`; `dashboard/components/ReportFilters.tsx`; `dashboard/app/(app)/reports/page.tsx:73-100` | Exposes all current filters via picker inputs/datalists/selects, chips, presets, validation; district select from centre list with canonical validation; free-text exact match unqualified removed. | Materials district/location controls and any contains-match search/autocomplete after decision |
| Mobile | — | Android unaffected. | None |
| Tests / contracts / docs | `dashboard/components/ReportsPage.test.ts` (19), `ReportFilters.test.ts` (6), `lib/reports.test.ts` (14); backend `test_reports.py` | Targeted this session (same code): dashboard **3 files, 39 passed**; full dashboard 853 passed/1 pre-existing; full backend 632 passed/3 skipped (no code change). | Contains-match/materials-district tests blocked; browser/e2e unavailable |

## Step 3. Options

1. **Accept filter surface + district selector as PARTLY; keep contains-match/materials-district under existing `d-iu-129` / MDA-283 (chosen).** No code change.
2. **Implement contains-match district search now.** Requires switching backend exact equality to contains/ilike semantics (case/trim/autoescape/index/performance), deciding UI search input + suggestions or keep list, export parity, and tests; product decision `d-iu-129`. Rejected without decision.
3. **Add Materials district/location filters now.** Requires product choice and backend/material_report joins/params/exports/OpenAPI/UI/tests; `d-iu-129`. Rejected without decision.
4. **Replace district select with free-text autocomplete.** Conflicts with validated list approach; no decision. Rejected.

## Step 4. Recommend

- [x] Option 1 chosen: missing filter controls and district selector delivered; remaining district semantics/materials district decision remains with `d-iu-129` (MDA-283).
- [x] Buildable now: none remaining without product/API decisions.
- [x] Human decision needed: `d-iu-129` — exact list selection vs contains-match/autocomplete for district; Materials district/location backend+UI filters and screen/export parity; picker server search if options grow.
- [x] Environment limitation: authenticated browser/e2e 390/768/1440px keyboard verification not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read MDA-283 verdict, `REPORT_TAB_FIELDS`/`ReportFilters`/validation helpers, backend report signatures/filters and tests.
- Failure mode 1: UI filter exposed but not forwarded to screen/export — shared `REPORT_TAB_FIELDS` drives validation, API query, export href and chips; tests assert parity; handled.
- Failure mode 2: district free-text exactness still misleading — district now select from centre list with canonical validation; unknown district error; backend exact match consistent with list; handled.
- Failure mode 3: claiming Mumbai-finds-Mumbai-Suburban contains-match delivered — explicitly DECISION; no backend change; handled.
- Permissions/scope/PII unchanged (no code change; REPORT_VIEW_ROLES/options scoping tests pass). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/reports` filters/options/exports; no code change.
- Normal case: visits exposes 9 filters incl district select and approval_state; materials exposes 7 incl centre/engineer/material; screen/export queries share filters.
- Edge case: unknown district/UUID/status/approval_state shows inline field error, blocks API/export; district canonicalised to option label.
- Unauthorized: role gates/scoped options unchanged.
- Rollback: no code change.

## Step 7. Implement and validate

- No code change.
- Same-session targeted dashboard `npx vitest run components/ReportsPage.test.ts components/ReportFilters.test.ts lib/reports.test.ts` -> **3 files, 39 passed** (after Batch 132 export-note code; no filter code change since).
- Same-session full suites: full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**.
- Acceptance: AC1 PASS, AC2 PASS selector / contains-match DECISION, AC3 DECISION, AC4 PASS dashboard tests/full backend; browser NOT VERIFIED.
- Not run: authenticated browser/e2e 390/768/1440px, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only MDA-283 CSV row: status remains `Partly fixed`, batch `Batch 133`, commit unchanged blank, append Batch 133 verification.
- No new decision entry: existing `d-iu-129 / MDA-283` already covers district semantics and Materials district/location filters.
- Append Batch 133 to remediation-progress.md; ledger row 46 -> PARTLY / Batch 133 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only MDA-283 row changed.
- Commit docs; resume task 47, MDA-288, batch 134.
