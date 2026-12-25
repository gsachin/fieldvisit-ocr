# Task 30 — IU-126 (workbook row 127, G13, priority P2)

## Step 1. Understand

### Source evidence
- Tracker IU-126 (`Partly fixed`, Batch 68): role-aware ticket drill-down links, semantic tables/caption/scope, totals strip, Previous/Next cursor paging and mobile-labelled CSS (restored) exist; remaining sort options, page-size control and deeper drill-down/help plus authenticated 390/768/1440 keyboard/a11y verification.
- Latest `review_results.jsonl` IU-126 overall `Confirmed`:
  - C1 report rows plain text, no role-aware drill-down links: Materials → `/inventory/{transaction_id}` and `/inventory/materials/{material_id}` for INVENTORY_ROLES; Centre → `/centres/{id}` for INTERNAL_ROLES/CENTRE_ROLES; Ticket only for TICKET_APPROVER_ROLES otherwise plain text.
  - C2 destination gates: `/inventory/[id]` and `/inventory/materials/[id]` require INVENTORY_ROLES; `/centres/[id]` requires CENTRE_ROLES; `/tickets/[id]` requires TICKET_APPROVER_ROLES, so unauthorized links would dead-end at `/no-access`.
  - C3 only forward Next; no First/Previous with history, page-size, sorting, totals (now delivered in part) or `How reports work` help.
  - C4 div/span grid without table semantics (now delivered), tabs link/aria-current rather than tab ARIA, no aria-live announcements, mobile cards (now delivered).
  - C5 sidebar role chip lists raw session roles joined rather than effective dashboard role.
  - C6 `No link lands on /no-access` acceptance criterion.
- Live since Batch 68/85: semantic `<table>`/caption/`th scope=col`, role-gated ticket links, centre `CENTRE_ROLES`; totals strips; Previous/Next cursor-trail paging with page summary; mobile data-label CSS; global focus-visible; table region labels.

### Restated problem
Ticket links, tables, totals and cursor paging were delivered, but report rows still lacked the remaining role-aware drill-downs to materials/transactions and centres. Those destinations are already guarded by existing role sets, so safe links can be rendered only for roles that can open them. Remaining sort/page-size/help/ARIA-tab/aria-live/sidebar-effective-role items need product/design decisions.

### Acceptance criteria
1. Role-aware drill-down links: ticket links only for TICKET_APPROVER_ROLES; centre links only for CENTRE_ROLES; material `/inventory/materials/{material_id}` and transaction `/inventory/{transaction_id}` links only for INVENTORY_ROLES — PASS this batch (`35f111f`; non-authorized roles keep plain text; tests for reporting_manager, inventory_user, master_data_admin, system_admin).
2. Destination role gates match rendered links — PASS: `/centres/[id]` uses `CENTRE_ROLES` (`page.tsx:59`), `/inventory/[id]` and `/inventory/materials/[id]` use `INVENTORY_ROLES` (`page.tsx:66`, `:61`), `/tickets/[id]` uses `TICKET_APPROVER_ROLES`; all REPORT_VIEW_ROLES are included in CENTRE_ROLES.
3. Previous/Next cursor-trail paging, page summary, totals and scope labels — PASS (existing); explicit First link, sort options, page-size selector and `How reports work` help — DECISION NEEDED (`d-iu-126`).
4. Semantic tables/caption/scope headers, mobile labels, focus-visible — PASS (existing); tabs are navigation links with `aria-current="page"` and no result `aria-live` region — DECISION NEEDED (whether full tab ARIA/aria-live is required for full-page navigation; `d-iu-126`).
5. Sidebar shows effective dashboard role instead of raw session roles — DECISION NEEDED (`d-iu-126`; effective-role hierarchy/dual-role display belongs to shared shell decisions, not guessed here).
6. No rendered drill-down link lands on `/no-access` — PASS (tests assert zero `/no-access` links across all report-view roles on both tabs).
7. Targeted tests, typecheck, lint, build pass — PASS.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: UI link rendering only; no schema change. | None |
| API / schemas / services | `backend/app/api/v1/reports.py:80-175`; `services/reports.py`; `api_schemas/reports.py` (row types expose ticket/centre/material/transaction IDs) | Reports return IDs/names already used by dashboard; fixed created_at desc ordering; `limit` 1-500 parameter exists with default 100; no sort param. | Sort/page-size contract and help copy not defined |
| Web dashboard | `dashboard/app/(app)/reports/page.tsx:9-15,59-62,476-486,546-653`; `dashboard/components/Sidebar.tsx:23-44`; `dashboard/domain/access.ts:7-90` | Visits: centre name links to `/centres/{centre_id}` when `canOpenCentres` (CENTRE_ROLES); ticket links only for TICKET_APPROVER_ROLES. Materials: first cell links transaction `/inventory/{transaction_id}` when `canOpenInventory` (INVENTORY_ROLES; ticket rows get `View transaction` secondary link; non-ticket movement label becomes transaction link); material cell links `/inventory/materials/{material_id}`; centre links `/centres/{centre_id}`; unauthorized roles get plain text. Existing cycle-count trace links also gated by INVENTORY_ROLES. Sidebar still renders `session.roles.map(roleLabel).join(" · ")`. | Sort/page-size/First/help; tab ARIA/aria-live policy; sidebar effective-role model |
| Mobile | — | Not affected: report page responsive CSS already has data-label cards; Android unaffected. | None |
| Tests / contracts / docs | `dashboard/components/ReportsPage.test.ts` (19 tests), `dashboard/lib/reports.test.ts` (14); backend `tests/test_reports.py`, `test_mda284_report_scope_metadata.py` (7 passed, unchanged) | Targeted this session: dashboard **2 files, 33 passed**; full dashboard **852 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); typecheck/lint/build pass. Full backend unchanged **632 passed, 3 skipped**. | Tests for sort/page-size/help/ARIA-tabs/sidebar effective role blocked on decisions |

## Step 3. Options

1. **Implement role-aware material/transaction/centre drill-downs now under existing role gates; park sort/page-size/help/ARIA/sidebar-role in `d-iu-126` (chosen).** Test-first; no API/permission change; satisfies C1/C2/C6.
2. **Implement sort, page-size, First links, How reports work help, ARIA tab roles/aria-live, and sidebar effective-role display now.** Requires backend sort contract, page-size options/default/reset and page-summary constant changes, help copy content/placement, client tab keyboard/ARIA design for full-page navigation, and effective-role hierarchy/dual-role wording rules; rejected without product/UX decision.
3. **Keep only ticket links from Batch 68.** Leaves material/centre drill-down and C1/C6 incomplete despite buildable safe links; rejected.

## Step 4. Recommend

- [x] Option 1 chosen: safe role-aware drill-down links implemented and tested; no link targets a gate the current role cannot pass.
- [x] Buildable now: role-aware material/transaction/centre links (done this batch).
- [x] Human decision needed (`d-iu-126`): sort options/back-end ordering, page-size control and summary math, explicit First link, `How reports work` help content/placement, tab ARIA vs navigation-link pattern and result `aria-live`, sidebar effective-role display model/dual-role wording.
- [x] Environment limitation: authenticated 390/768/1440px keyboard/screen-reader verification not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read IU-126 verdict, report row markup/role gates, destination page gates, Sidebar and tests.
- Failure mode 1: drill-down link dead-ends at `/no-access` — destination gates are `CENTRE_ROLES` for centres, `INVENTORY_ROLES` for inventory transaction/material, `TICKET_APPROVER_ROLES` for tickets; page uses exactly those constants; tests assert zero `/no-access` links for reporting_manager, inventory_user, master_data_admin and system_admin; handled.
- Failure mode 2: moving plain text into links breaks row readability — unauthorized roles still render plain ticket codes/material names/centres; authorized roles keep identical visible text inside links; tests assert plain ticket text for inventory_user/master_data_admin and link text; handled.
- Failure mode 3: cycle-count links or transaction links leak for non-inventory roles — `canOpenInventory` gates material/transaction/cycle-count links; reporting_manager test asserts no `/inventory/` links and existing MDA-247 non-inventory assertion still passes; handled.
- Permissions/scope/PII unchanged (`REPORT_VIEW_ROLES` page gate; dest roles narrower; no new data fields; no API change). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/reports` visits/materials tables; backend unchanged.
- Normal reporting_manager: ticket + centre links, no inventory material/transaction links (matches CENTRE_ROLES/TICKET_APPROVER roles).
- Normal inventory_user: centre, material and transaction links; tickets plain text with ticket note; no `/no-access` targets.
- Normal master_data_admin: centre + inventory links; tickets plain. system_admin: all links.
- Edge case: null `centre_id`/`centre_name` renders plain `—`/name without link; ticket-less material rows link movement label to transaction; ticket rows show ticket text plus `View transaction`.
- Unauthorized: page gate `REPORT_VIEW_ROLES` unchanged; no new backend endpoints.
- Rollback: revert commit `35f111f` (page + tests); no data/migration impact.

## Step 7. Implement and validate

- Test-first: added `CENTRE_ROLES` auth mock, centre-link assertion for reporting_manager, inventory_user centre/material/transaction link test, master_data_admin/system_admin role test, and `/no-access` assertions in `ReportsPage.test.ts`.
- Ran `npx vitest run components/ReportsPage.test.ts` before implementation -> **4 failed, 15 passed** (expected missing links).
- Implemented in `dashboard/app/(app)/reports/page.tsx`: imported `CENTRE_ROLES`, added `canOpenInventory`/`canOpenCentres`, rendered role-gated centre links on both tables, material/transaction links for inventory roles, retained plain text for unauthorized roles; reused `canOpenInventory` for cycle-count trace.
- Ran `npx vitest run components/ReportsPage.test.ts lib/reports.test.ts` -> **2 files, 33 passed**.
- Full dashboard -> **852 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only). `npm run typecheck`, `npm run lint`, `npm run build` pass.
- Backend unchanged; same-session `test_reports.py` + `test_mda284_report_scope_metadata.py` **7 passed**; full backend baseline **632 passed, 3 skipped**.
- Acceptance: AC1 PASS, AC2 PASS, AC3 PARTIAL/DECISION (paging/totals pass; sort/page-size/First/help decision), AC4 PARTIAL/DECISION, AC5 DECISION, AC6 PASS, AC7 PASS.
- Not run: authenticated keyboard/screen-reader browser verification 390/768/1440px, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- Code commit `35f111f`: `fix(qa): IU-126 role-aware report drill-down links (batch 117)` — 2 files (`reports/page.tsx`, `ReportsPage.test.ts`).

## Step 9. Record, verify, commit

- Update only IU-126 CSV row: status remains `Partly fixed`, batch `Batch 117`, commit `35f111f`, append Batch 117 verification.
- Append `d-iu-126` decision cross-reference to decisions-needed.md.
- Append Batch 117 to remediation-progress.md; ledger row 30 -> PARTLY / Batch 117 / commit `35f111f` / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only IU-126 row changed.
- Commit docs; resume task 31, IU-129, batch 118.
