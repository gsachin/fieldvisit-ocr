# Task 64 — RM-031 (workbook row 500, G12, priority P2)

## Step 1. Understand

### Source evidence
- Tracker RM-031 (`Partly fixed`, Batch 69): shared CommercialNav/tabs and register quotation count exist; consolidated CommercialHeader with full `Showing x–y of z`/updated IST/Refresh across all commercial pages remains open; browser tests pending.
- Latest `review_results.jsonl` RM-031 overall `Confirmed`:
  - C1 no shared header tabs/counts on all three commercial routes; ad hoc links only (shared `CommercialNav` with active state/inbox count now delivered Batch 69+).
  - C2 no scope/role line on routes; generic subtitles only (finance export has Audience/scope panel; register count scope partial; approvals no scope line).
  - C3 no `Showing x–y of z` range/total fact (register pager now `Showing X of Y matching quotation(s)` with summary total; approvals actionable count; finance rows/date range but no page range).
  - C4 no Updated time/Refresh control on any route (still absent).
  - C5 `Present on all three routes` acceptance unmet; consolidator note; overlaps RM-022.
- Existing loop decision `d-rm-022` (task 60 Batch 147) records header facts/role-scope/updated IST/Refresh options; no duplicate decision needed.

### Restated problem
Shared commercial subnavigation and partial header facts/pagers/scope panel are live; a single consolidated `CommercialHeader` on all three routes with per-route scope line, consistent `Showing x–y of z` total range, Updated IST timestamp and Refresh control is not implemented and overlaps the header-facts decision `d-rm-022`. Browser verification unavailable.

### Acceptance criteria
1. Shared commercial tabs/counts on all routes — PASS (`CommercialNav` rendered on register/approvals/finance/quotation detail; active `aria-current`, inbox count; tests).
2. Scope/role line on all three routes — PARTIAL: finance export Audience/scope panel and register `quotations in scope`/read-only pill; no explicit per-role scope line across all routes — DECISION (`d-rm-022`/`d-rm-031`).
3. `Showing x–y of z` range/total fact — PARTIAL: register pager says `Showing X of Y matching quotation(s)` with summary total; approvals/finance show counts/date range but not full page-range format; consolidated range format DECISION (`d-rm-022`/`d-rm-031`).
4. Updated IST time + Refresh control on all routes — DECISION NEEDED (`d-rm-022`/`d-rm-031`; absent).
5. Component tests — PASS (commercial suites 4 files 25 passed earlier session/19 approval form included); browser/e2e NOT VERIFIED.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: UI/header polish; no schema/API change. | None |
| API / schemas / services | Commercial register/summary/inbox/finance endpoints provide counts/scope; no page-range helper/last-updated metadata endpoint | Backend supports counts/scope; frontend renders partial meta. | Updated timestamp/refresh semantics and consolidated range/scope policy (`d-rm-022`) |
| Web dashboard | `components/CommercialNav.tsx:1-44`; `commercial/page.tsx:144-158,527-557`; `commercial/approvals/page.tsx:427-440`; `commercial/finance-export/page.tsx:126-146,146-205` | Shared subnav+active+inbox count; register read-only pill/quotations in scope/pager range; approvals actionable count; finance rows/date range/Audience scope panel; no consolidated CommercialHeader, updated IST/Refresh or per-route role scope line. | Consolidated header/range/scope/updated/Refresh decision (`d-rm-022`/`d-rm-031`); browser checks |
| Mobile | — | Android unaffected. | None |
| Tests / contracts / docs | `CommercialRegisterPage.test.ts` (9), `CommercialApprovalInboxPage.test.ts` (3), `CommercialFinanceExportPage.test.ts` (4), `ApprovalDecisionForm.test.ts` (3), `lib/commercial-register.test.ts` (9) | Targeted sessions: **4 files, 19 passed** / **4 files, 25 passed**; full dashboard 855 passed/1 pre-existing; full backend 632 passed/3 skipped (no code change). | Consolidated header tests blocked on decision; browser/e2e unavailable |

## Step 3. Options

1. **Accept shared nav/ad hoc facts as PARTLY; rely on existing `d-rm-022` for consolidated header/range/scope/updated/Refresh (chosen).** No code change/new decision.
2. **Build shared `CommercialHeader` component now.** Requires product/UX decision on exact facts, per-role scope wording, updated timestamp source/refresh behavior, whether to replace existing header meta/pagers, and layout across 3 routes; `d-rm-022`. Rejected without decision.
3. **Add Updated/Refresh only now.** Requires defining timestamp source (server/render time vs data max updated), refresh navigation semantics and accessible control; decision.
4. **Leave current per-page meta.** Could be accepted if PO decides current facts sufficient; recorded under `d-rm-022`.

## Step 4. Recommend

- [x] Option 1 chosen: shared CommercialNav/counts and partial meta/scope facts verified; consolidated header awaits `d-rm-022` decision.
- [x] Buildable now: none remaining without consolidated header/copy/refresh decision.
- [x] Human decision needed: `d-rm-022` (also covers RM-031) — consolidated header facts/per-route scope line/`Showing x–y of z` format/Updated IST/Refresh; browser checks.
- [x] Environment limitation: authenticated browser/e2e 390/768/1440px verification not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read RM-031 verdict, CommercialNav, commercial page headers/scope/pagers and existing d-rm-022 decision.
- Failure mode 1: claiming consolidated header present — explicitly PARTIAL/DECISION; handled.
- Failure mode 2: duplicating d-rm-022 decision — linked existing entry, no duplicate; handled.
- Failure mode 3: shared nav/count missing — verified CommercialNav rendered on all routes with active/inbox count and tests; handled.
- Permissions/scope/PII unchanged (no code change). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/commercial`, `/commercial/approvals`, `/commercial/finance-export`; no change this task.
- Normal case: routes show shared subnav with active state and approval inbox count; register shows read-only pill/quotations in scope/pager range; finance export shows rows/date range/scope panel; approvals shows actionable count.
- Edge case: non-register approver redirects approvals; no updated/Refresh control until decided.
- Unauthorized: gates unchanged.
- Rollback: no code change.

## Step 7: Implement and validate

- No code change; no new decision entry (`d-rm-022` covers RM-031).
- Same-session targeted commercial suites -> **4 files, 19 passed** (with ApprovalDecisionForm) / **4 files, 25 passed**; full dashboard **855 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**.
- Acceptance: AC1 PASS, AC2 PARTIAL/DECISION, AC3 PARTIAL/DECISION, AC4 DECISION, AC5 PASS tests / browser NOT VERIFIED.
- Not run: authenticated browser/e2e 390/768/1440px, PostgreSQL runtime, Android device.

## Step 8: Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only RM-031 CSV row: status remains `Partly fixed`, batch `Batch 151`, commit unchanged blank, append Batch 151 verification.
- No new decision entry: `d-rm-022` covers RM-031 consolidated header/scope/updated/Refresh items.
- Append Batch 151 to remediation-progress.md; ledger row 64 -> PARTLY / Batch 151 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only RM-031 row changed.
- Commit docs; resume task 65, RM-046, batch 152.
