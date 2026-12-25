# Task 41 — MDA-190 (workbook row 334, G04, priority P2)

## Step 1. Understand

### Source evidence
- Tracker MDA-190 (`Partly fixed`, Batch 74): transfer list quick filters for source/destination/material/status now wired with URL state/chips/preserved paging (Batch 62) and Dispatched/Received/Cancelled lifecycle/status options exist; dedicated Needs-receiving destination work view and overdue dispatch indicator/threshold remain open design/UX decisions.
- Latest `review_results.jsonl` MDA-190 overall `Confirmed`:
  - C1 backend transfer list supports source/destination/material filters, but original page exposed only status — fixed Batch 62.
  - C2 no source/destination/material quick filters, no `Needs receiving` view and no overdue indicator — quick filters now live; Needs receiving/overdue remain absent.
  - C3 `Dispatched / in transit` status option exists but was not prominent/default for work queue — lifecycle nav/heading/subtitle now surface it; default still all statuses.
  - C4 required outcome `Destination tasks findable`; validation (API/component/e2e/rerun) absent — component/API filter tests exist; needs-receiving/overdue and browser/e2e absent.
- Related decisions: `d-iu-019`/`d-iu-081`/`d-iu-085`/`d-iu-126` cover list counts/tabs/sort/page-size; this task adds work-queue overdue/Needs-receiving design decision `d-mda-190`.

### Restated problem
Transfer list now exposes source/destination/material/status quick filters with URL state/chips/preserved cursor paging and lifecycle status links (Dispatched/Received/Cancelled), so destination teams can filter to a destination and dispatched status. Remaining action-queue features are product/UX decisions: a dedicated Needs-receiving view or destination-work default for receiving roles, and an overdue dispatch indicator whose threshold/calculation/business-hours/timezone policy is undefined.

### Acceptance criteria
1. Quick filters source/destination/material/status wired to URL and preserved on paging — PASS (Batch 62; `transfers/page.tsx:230-320`, `lib/transfers-list.ts`; `TransfersPages.test.ts`, `transfers-list.test.ts`).
2. Source/destination/material quick filters present — PASS; dedicated Needs-receiving view and overdue dispatch indicator — DECISION NEEDED (`d-mda-190`; threshold/timezone/business hours and view/default semantics undefined).
3. `Dispatched / in transit` status prominent — PARTIAL: lifecycle nav includes Dispatched / in transit link and dispatched heading/subtitle; default remains all statuses and no receiving-role work-queue default (decision `d-mda-190`).
4. `Destination tasks findable` — PASS for destination+status/material filters; test coverage PASS for delivered filters/paging/chips/lifecycle; browser/e2e NOT VERIFIED; needs-receiving/overdue tests blocked on decision.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: overdue flag could be computed from `dispatched_at` without schema, or stored/query flag if decided; no schema change this task. | Overdue threshold/business calendar policy undefined |
| API / schemas / services | `backend/app/api/v1/inventory.py:532-553`; `services/inventory.py:3823-3890`; `api_schemas/inventory.py:324-326` | Accepts/applies status, source_location_id, destination_location_id, material_id, limit, cursor; response items + next_cursor; cancelled view sorted cancelled_at desc, others created_at desc. | No needs_receiving filter/overdue field/threshold API contract |
| Web dashboard | `dashboard/app/(app)/inventory/transfers/page.tsx:54-62,142-150,205-228,230-320,371-445`; `lib/transfers-list.ts:11-15,89-210` | Lifecycle nav Dispatched/Received/Cancelled, status/source/destination/material filters with validation/chips/Clear all, list rows show dispatched/transit/received times; no overdue badge/indicator, no Needs receiving view or receiving-role default. | Needs receiving view/default and overdue indicator after design decision |
| Mobile | — | Android transfer flows unaffected; web list only. | None |
| Tests / contracts / docs | `dashboard/components/TransfersPages.test.ts` (13), `lib/transfers-list.test.ts` (5), `lib/transfers.test.ts` (16); backend `test_mw19_stock_transfers.py::test_list_filters_source_destination_material_validation_and_roles` | Targeted this session: dashboard **3 files, 34 passed**; backend list filter test **1 passed** (same session). Full dashboard 853 passed/1 pre-existing; full backend 632 passed/3 skipped (no code change). | Tests for needs-receiving/overdue blocked; browser/e2e unavailable |

## Step 3: Options

1. **Accept quick-filter/lifecycle delivery as PARTLY; record Needs-receiving/overdue/default prominence decisions in `d-mda-190` (chosen).** No code change.
2. **Implement overdue indicator/Needs-receiving view now.** Requires deciding overdue threshold (e.g. >N hours/days), business-hours/weekend exclusion, timezone, whether computed client-side from `dispatched_at` or returned by API, roles/locations scope for Needs receiving (destination = receiving role's location?), whether it is a separate tab/view or default filter for receiving roles, and tests; not specified. Rejected without decision.
3. **Default status to dispatched for inventory roles now.** Changes landing view for all inventory users (including source-side dispatchers) and conflicts with "All statuses" overview; needs product/role decision. Rejected without decision.
4. **Add more status filter duplication.** Current status select + lifecycle nav already cover statuses; no gap.

## Step 4. Recommend

- [x] Option 1 chosen: quick filters and lifecycle links are live with URL state/paging; remaining work-queue features are design decisions.
- [x] Buildable now: none remaining without threshold/view/role decisions.
- [x] Human decision needed: `d-mda-190` — overdue threshold/calculation (hours/days, business hours, timezone), overdue visual indicator/aria, Needs-receiving view vs default destination filter for receiving roles, role/location scoping, preservation with existing filters/paging, and tests.
- [x] Environment limitation: authenticated browser/e2e 390/768/1440px verification not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read MDA-190 verdict, tracker note, transfers page/list helper/backend route and tests.
- Failure mode 1: claiming Needs-receiving/overdue delivered — grep confirms absent; explicitly DECISION; handled.
- Failure mode 2: quick filters not actually forwarded/preserved — tests assert query/href preservation and validation; 34 targeted tests pass; handled.
- Failure mode 3: lifecycle status not accessible/prominent — nav `aria-label="Transfer lifecycle"` with active `aria-current="step"` and headings/subtitles per status; tests cover; default prominence kept decision; handled.
- Permissions/scope/PII unchanged (no code change; `require_inventory`). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/inventory/transfers` list filters/navigation; no API change.
- Normal case: choose destination location + Dispatched / in transit -> filtered dispatched rows; Next page preserves filters; lifecycle links switch status and preserve filters/source.
- Edge case: invalid UUID/status/cursor -> inline validation alert/recovery; filtered empty state with Clear filters; cancelled view ordering label truthful.
- Unauthorized/read-only: page INVENTORY_ROLES; read-only roles see view-only copy; no transfer creation action without TRANSFER_ROLES.
- Rollback: no code change; existing code preserved.

## Step 7. Implement and validate

- No code change.
- Ran dashboard `npx vitest run components/TransfersPages.test.ts lib/transfers-list.test.ts lib/transfers.test.ts` -> **3 files, 34 passed**.
- Backend list filter test passed same session (`test_list_filters_source_destination_material_validation_and_roles` 1 passed); full backend baseline **632 passed, 3 skipped**; full dashboard baseline **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only).
- Acceptance: AC1 PASS, AC2 PARTIAL (filters PASS / needs-receiving+overdue DECISION), AC3 PARTIAL/DECISION, AC4 PASS delivered / browser NOT VERIFIED / undecided items blocked.
- Not run: authenticated browser/e2e 390/768/1440px, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only MDA-190 CSV row: status remains `Partly fixed`, batch `Batch 128`, commit unchanged blank, append Batch 128 verification.
- Append `d-mda-190` decision entry to decisions-needed.md.
- Append Batch 128 to remediation-progress.md; ledger row 41 -> PARTLY / Batch 128 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only MDA-190 row changed.
- Commit docs; resume task 42, MDA-246, batch 129.
