# Task 29 — IU-121 (workbook row 122, G13, priority P2)

## Step 1. Understand

### Source evidence
- Tracker IU-121 (`Partly fixed`, Batch 68): reports scope note already states visits you recorded vs all material transactions for inventory_user; empty states explain no data vs filter-excluded; default tab remains Visits and inventory-specific first-screen/default-tab policy is decision-gated under MDA-284; browser/role e2e pending.
- Latest `review_results.jsonl` IU-121 overall `Confirmed`:
  - C1 inventory_user opening `/reports` with no `tab` lands on Visits; no default-to-Materials or remembered-last-tab behavior.
  - C2 own-scope limitation never explained; generic subtitle and empty banner `No rows match these filters.` even with no filters.
  - C3 no per-tab effective scope labels (`All stock movements` vs `Your own visits only`) and no scope-aware empty state with explanation and `Open Materials (21 rows)` button.
  - C4 `Pure inventory user sees explanation` is acceptance criterion only.
- Live Batch 85/MDA-284 improvements now also present: API scope metadata/fallback labels (`Visits scope: ...` / `Materials scope: ...`), role-aware inventory-only empty states and explanation, and `View material transactions` action preserving valid filters.

### Restated problem
Batch 68 + MDA-284 explained the inventory_user scope asymmetry and gave inventory-only empty states a Materials switch. Two product/design choices remain parked under MDA-284: whether `/reports` without `tab` should default inventory_user to Materials (role-based default) or remember the last tab, and whether the switch/empty action should display a materials row count (`Open Materials (N rows)`) requiring another request/definition. Neither should be invented without product decision.

### Acceptance criteria
1. `/reports` no-tab default for inventory_user (Materials default or remembered last tab) — DECISION NEEDED (`MDA-284`; cross-ref `d-iu-121`; current default Visits is deliberate pending decision).
2. Own-scope limitation explained: role-aware scope note/labels and distinct no-record vs filtered empty states (no generic filtered message for inventory_user with no filters) — PASS (`reports/page.tsx:133-136,173-175,191-198,327-426`; `ReportsPage.test.ts:714-789`).
3. Per-tab effective scope labels — PASS: live `Visits scope: Your records.` / `Materials scope: All material transactions.` from API scope metadata/fallback (`reportScopeInfo`/`fallbackReportScope` in `lib/reports.ts`); workbook label wording differs but effective scope is explicit.
4. Scope-aware inventory_user empty copy and Materials switch — PASS (explanation body `Inventory User visits reports show only tickets you recorded yourself...`, titles `No visits recorded by you ...`, action `View material transactions` preserving valid filters); `Open Materials (N rows)` count/button exact wording — DECISION NEEDED (`d-iu-121`, extra fetch/count semantics).
5. Targeted tests pass — PASS.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: read-only reports/UI; no schema change. | None |
| API / schemas / services | `backend/app/api/v1/reports.py` (`_ADMIN_ROLES`, materials `can_see_all`); `backend/app/services/reports.py` visit own-scope and material inventory-wide scope; scope metadata returned (Batch 85); `backend/tests/test_reports.py`, `test_mda284_report_scope_metadata.py` | Visits: inventory_user sees own tickets; Materials: inventory_user sees all material transactions; endpoints return scope metadata/counts. | No API change needed for explanation; N-row count for switch would need extra request/semantics decision |
| Web dashboard | `dashboard/app/(app)/reports/page.tsx:56-61,133-137,173-175,191-198,211-224,327-426`; `dashboard/lib/reports.ts` (`parseReportSearchParams`, `reportTab`, `isInventoryOnlyReportViewer`, `reportScopeInfo`, `reportScopeStatement`, `reportHref`, `reportTabHref`) | Tab defaults to Visits unless `tab=materials`; scope note and active scope code/label shown; role-aware subtitle/empty copy; inventory-only visit empties show explanation and `View material transactions` link preserving valid filters; filtered vs no-record vs no-data empty states distinct. | Default tab/remembered tab and exact `Open Materials (N rows)` count/button wording await product decision |
| Mobile | — | Not affected: dashboard reports web; API behavior unchanged. | None |
| Tests / contracts / docs | `dashboard/components/ReportsPage.test.ts` (17), `dashboard/lib/reports.test.ts` (14); backend `tests/test_reports.py` + `test_mda284_report_scope_metadata.py` | Targeted this session: dashboard **2 files, 31 passed**; backend **7 passed**. Full dashboard 850 passed/1 pre-existing; full backend 632 passed/3 skipped (no code change). | Default-tab/remembered-tab tests and rollup count blocked on decision |

## Step 3. Options

1. **Accept Batch 68 + MDA-284 explanation as PARTLY; record default-tab/action-count policy in `d-iu-121` / MDA-284 (chosen).** No code change; meets AC2-5; AC1/button-count decision-gated.
2. **Default inventory_user to Materials when `tab` absent now.** Changes first-screen routing for all inventory-only users; conflicts with alternative "remember last tab" (needs storage/ui preference) and any expectation of Visits-first; product decision required.
3. **Remember last tab via cookie/localStorage.** Needs persistence design, role/dual-role behavior, export/tab link interactions and privacy/session semantics; not specified.
4. **Fetch materials count for `Open Materials (N rows)`.** Requires deciding when/what count represents with filters/date range, whether an extra API request per visits empty render is acceptable, and button wording; decision required.

## Step 4. Recommend

- [x] Option 1 chosen: scope explanation and role-aware empty states are delivered and tested; default-tab and N-rows count/button decisions wait on Product/UX (MDA-284).
- [x] Buildable now: none remaining without product choice (default tab vs remembered tab vs Visits-first; action label/count semantics).
- [x] Human decision needed: `d-iu-121` (shared with open `MDA-284`) — default tab policy for inventory_user/dual roles, remembered-tab storage choice, exact switch wording and whether `Open Materials (N rows)` count is fetched/displayed and what N means under filters/dates.
- [x] Environment limitation: authenticated role e2e/browser verification 390/768/1440px for pure inventory_user and dual roles not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read IU-121 verdict, reports page/helpers, backend scope code/tests and MDA-284 tracker/open-items notes.
- Failure mode 1: pure inventory_user lands on Visits and sees generic `No rows match these filters.` with no filters — `inventoryOnlyVisits` branches select `No visits recorded by you` + explanation + Materials switch, and generic filtered title only when `hasNonDateFilters`; tests `ReportsPage.test.ts:714-755` assert; handled.
- Failure mode 2: scope asymmetry invisible — active scope note renders `Visits scope: ...` / `Materials scope: ...` from API metadata or role fallback, plus `reportScopeStatement`; tests 640-789 assert; handled.
- Failure mode 3: unilaterally changing default tab to Materials or adding extra count fetch — explicitly deferred to `d-iu-121`/MDA-284; no code change; handled.
- Permissions/scope unchanged (`REPORT_VIEW_ROLES` page; backend scope tests passed). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/reports` dashboard for all report-view roles, backend `/v1/reports/{visits,materials}`; no code/API change.
- Normal inventory_user visits empty: scope note `Visits scope: Your records.`, role-aware empty title/body, `View material transactions` preserving filters; materials tab shows all-materials scope label.
- Edge case: filtered empty vs date-only empty vs no-data empty distinct; invalid dates show inline error, not empty message.
- Unauthorized: `REPORT_VIEW_ROLES` page gate unchanged; backend actor scoping tests pass.
- Rollback: no code change; existing Batch 68/85 behaviour preserved.

## Step 7. Implement and validate

- No code change.
- Ran dashboard `npx vitest run components/ReportsPage.test.ts lib/reports.test.ts` -> **2 files, 31 passed**.
- Ran backend `.venv\Scripts\python.exe -m pytest tests/test_reports.py tests/test_mda284_report_scope_metadata.py -q` -> **7 passed**.
- Same-session full suites: full dashboard **850 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**.
- Acceptance: AC1 DECISION NEEDED, AC2 PASS, AC3 PASS, AC4 PASS (exact count/button decision noted), AC5 PASS.
- Not run: authenticated role e2e/browser verification 390/768/1440px, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only IU-121 CSV row: status remains `Partly fixed`, batch `Batch 116`, commit unchanged blank, append Batch 116 verification.
- Append `d-iu-121 / MDA-284` cross-reference decision entry to decisions-needed.md.
- Append Batch 116 to remediation-progress.md; ledger row 29 -> PARTLY / Batch 116 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only IU-121 row changed.
- Commit docs; resume task 30, IU-126, batch 117.
