# Task 32 — IU-131 (workbook row 132, G13, priority P2)

## Step 1. Understand

### Source evidence
- Tracker IU-131 (`Partly fixed`, Batch 68): role-aware drill-down verified: ticket links render only for TICKET_APPROVER_ROLES, inventory_user sees plain ticket codes and all material scope, page gates align with REPORT_VIEW_ROLES; remaining authenticated e2e/no-access walkthrough verification.
- Latest `review_results.jsonl` IU-131 overall `Confirmed`:
  - C1 inventory users can open movement `/inventory/{transaction_id}`, material `/inventory/materials/{id}` and centre `/centres/{id}` detail pages, but report rows had no links.
  - C2 ticket detail correctly denied to inventory_user and master_data_admin (`TICKET_APPROVER_ROLES` = reporting_manager, system_admin).
  - C3 role-aware links using same role constants as page gates, verified so every rendered link resolves without `/no-access`, were not implemented (duplicate of IU-126 C1/C2).
  - C4 `Every link resolves` is acceptance criterion only.
- Related: task 30 IU-126 implemented the role-aware drill-down links in Batch 117 (`35f111f`), including material/transaction/centre links and no-`/no-access` tests. This task verifies IU-131 against that live implementation.

### Restated problem
Report rows previously had no drill-down links for inventory users despite destination pages being accessible. Batch 117 added role-aware links for material/transaction/centre/ticket using the exact role constants that gate destination pages, with plain-text fallbacks for unauthorized roles. Remaining verification is an authenticated browser/e2e no-access walkthrough, unavailable here.

### Acceptance criteria
1. Inventory_user sees drill-down links on report rows: material `/inventory/materials/{material_id}` and transaction `/inventory/{transaction_id}` for materials rows; centre `/centres/{centre_id}` on both tabs — PASS (Batch 117 `35f111f`; `reports/page.tsx:546-653`; tests in `ReportsPage.test.ts`).
2. Ticket detail remains denied to inventory_user/master_data_admin; ticket links render only for TICKET_APPROVER_ROLES and other roles see plain ticket code — PASS (existing gate `tickets/[id]/page.tsx:91`; tests assert plain ticket text and zero `/tickets/` links for inventory_user/master_data_admin).
3. Links use same role constants as destination page gates: `CENTRE_ROLES` for centres, `INVENTORY_ROLES` for inventory/material/transaction/cycle-count, `TICKET_APPROVER_ROLES` for tickets — PASS (`reports/page.tsx:59-62,476-486,546-653`; destination gates checked).
4. Every rendered link resolves without `/no-access` across REPORT_VIEW_ROLES — PASS in component tests (reporting_manager, inventory_user, master_data_admin, system_admin; both tabs assert zero `/no-access` links and expected link presence/absence); authenticated browser/e2e walkthrough NOT VERIFIED (environment limitation).
5. Targeted tests pass — PASS.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: UI link rendering only; no schema/data change. | None |
| API / schemas / services | `backend/app/api/v1/reports.py:80-175`; report row schemas expose ticket_id, centre_id, transaction_id, material_id | API returns IDs/names used to build links; unchanged. | None |
| Web dashboard | `dashboard/app/(app)/reports/page.tsx:9-15,59-62,470-490,544-662`; destination page gates `centres/[id]/page.tsx:59` (CENTRE_ROLES), `inventory/[id]/page.tsx:66` (INVENTORY_ROLES), `inventory/materials/[id]/page.tsx:61` (INVENTORY_ROLES), `tickets/[id]/page.tsx:91` (TICKET_APPROVER_ROLES); `domain/access.ts:7-76` | `canOpenTickets`, `canOpenInventory`, `canOpenCentres` computed from shared role constants; visits: centre link + ticket link when allowed; materials: ticket link only for approvers else plain + `View transaction` link for inventory roles; non-ticket movement label links to transaction; material name/code links to material detail; centre links on both tabs; cycle-count trace links gated by INVENTORY_ROLES. Unauthorized roles keep plain text. | Authenticated browser/e2e click-through not run |
| Mobile | — | Not affected: dashboard reports web; Android unaffected. | None |
| Tests / contracts / docs | `dashboard/components/ReportsPage.test.ts` (19 tests) with `CENTRE_ROLES` mock and new assertions for reporting_manager, inventory_user, master_data_admin, system_admin; `lib/reports.test.ts` (14) | Targeted this session: `npx vitest run components/ReportsPage.test.ts` -> **19 passed**. Full dashboard **852 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped** (no code change). | Browser/e2e walkthrough unavailable |

## Step 3. Options

1. **Verify Batch 117 role-aware links against IU-131 and record PARTLY pending authenticated e2e walkthrough (chosen).** No new code; implementation/tests already delivered under task 30/IU-126 commit `35f111f`.
2. **Re-implement or refactor into a shared link helper now.** Current page computes three role booleans from shared constants; tests cover the matrix. A refactor would be churn without an additional defect; rejected.
3. **Show tooltips or hide cells for unauthorized roles.** Current plain-text fallback matches original C1 ("otherwise plain text/tooltip") and existing ticket link behaviour; tooltip/hide is unnecessary design change; rejected.
4. **Add Playwright authenticated link-resolution spec.** Playwright harness currently limited to login/a11y; full authenticated role fixture stack unavailable in this environment; note as environment follow-up.

## Step 4. Recommend

- [x] Option 1 chosen: every rendered link uses the destination gate constant and no component-rendered link targets `/no-access`; Batch 117 fix covers IU-126 and IU-131.
- [x] Buildable now: none remaining (code delivered); browser walkthrough unavailable.
- [x] Human decision needed: none blocking; open `d-iu-126` covers unrelated reports sort/page-size/ARIA/sidebar items.
- [x] Environment limitation: authenticated browser/e2e no-access click-through at 390/768/1440px across roles not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read IU-131 verdict, Batch 117 implementation diff, destination page gates and role constants/tests.
- Failure mode 1: link dead-ends for a report role — centre links use `CENTRE_ROLES` (contains all REPORT_VIEW_ROLES), inventory/material/transaction/cycle-count links use `INVENTORY_ROLES`, tickets use `TICKET_APPROVER_ROLES`; destination gates verified to match; tests assert zero `/no-access` links for all four report roles; handled.
- Failure mode 2: `master_data_admin` receives ticket link it cannot open — `canOpenTickets` false for master_data_admin; test asserts ticket plain text and no `/tickets/` link; handled.
- Failure mode 3: `reporting_manager` receives inventory detail link it cannot open — `canOpenInventory` false for reporting_manager; existing materials test asserts zero `/inventory/` links; handled.
- Permissions/scope/PII unchanged (no new code; page gate REPORT_VIEW_ROLES; links follow existing gates; no data fields added). Verdict: **APPROVE** for PARTLY pending e2e walkthrough.

## Step 6. Impact analysis and dry run

- Callers/consumers: report visitors on `/reports` visits/materials tabs; backend unchanged.
- Normal inventory_user: clicks material → `/inventory/materials/{id}` (200), movement label/`View transaction` → `/inventory/{transaction_id}` (200), centre → `/centres/{id}` (200); tickets shown plain with note.
- Normal reporting_manager: ticket/centre links resolve; no inventory links. master_data_admin/system_admin: expected union per role constants.
- Edge case: invalid/missing IDs from API? Row fields UUID strings used directly; null centre falls back plain; no additional fetches.
- Unauthorized: `REPORT_VIEW_ROLES` page gate unchanged; no new endpoints; tenant/scope unchanged.
- Rollback: if needed revert commit `35f111f` (page + tests); no data impact.

## Step 7. Implement and validate

- No new code this task (code committed in Batch 117 `35f111f`).
- Ran `cd dashboard && npx vitest run components/ReportsPage.test.ts` -> **1 file, 19 passed** (covers role-aware link matrix and no `/no-access` assertions).
- Same-session full suites: full dashboard **852 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**; typecheck/lint/build pass from task 30 code.
- Acceptance: AC1 PASS, AC2 PASS, AC3 PASS, AC4 PASS in component tests / NOT VERIFIED browser,e2e, AC5 PASS.
- Not run: authenticated browser/e2e link resolution walkthrough at 390/768/1440px, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No new code commit: verified Batch 117 code commit `35f111f`; tracker commit field records `35f111f` with note that code was delivered in Batch 117.

## Step 9. Record, verify, commit

- Update only IU-131 CSV row: status remains `Partly fixed`, batch `Batch 119`, commit `35f111f`, append Batch 119 verification.
- No new decision entry: existing `d-iu-126` covers remaining reports items; fallback plain text was already specified by claim C1.
- Append Batch 119 to remediation-progress.md; ledger row 32 -> PARTLY / Batch 119 / commit `35f111f` / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only IU-131 row changed.
- Commit docs; resume task 33, MDA-012, batch 120.
