# Task 60 — RM-022 (workbook row 491, G12, priority P2)

## Step 1. Understand

### Source evidence
- Tracker RM-022 (`Partly fixed`, Batch 69): shared `CommercialNav` present on register/approvals/finance/quote pages with active state and inbox count; register header shows read-only pill and scoped quotation count; remaining labelled header facts/role scope/updated IST/Refresh/Commercial sidebar badge optional and browser verification.
- Latest `review_results.jsonl` RM-022 overall `Confirmed`:
  - C1 commercial routes lacked shared tabs (Quotations & POs/Approval inbox (N)/Finance export) with active state/pending count (now delivered `CommercialNav.tsx`; register redirects non-register approvers to approvals inbox).
  - C2 header meta bare unlabelled values; needed facts `Showing 1-50 of 37 · Filter · Scope · Updated IST` (labels/scope count/pager/chips now partial).
  - C3 live bug `?po_status=approved` header meta used quote status only/items.length ignoring PO status (header no longer displays quote-only status; pager/chips reflect active filters/PO status).
  - C4 `across your scope` undefined in UI; backend scope RM own+managed+team / system_admin all / master_data_admin own; register no role-scope explanation (finance export has Audience and scope panel).
  - C5 no pending badge on Approval inbox tab / Commercial sidebar link (tab/inbox count in `CommercialNav` delivered; commercial sidebar badge not present).
  - C6 `Meta reflects all active filters` acceptance unmet; consolidator priority note.
- Live: `CommercialNav` shared tabs with `aria-current` active state and inbox count; register PageHeader read-only pill + `quotations in scope`; register pager `Showing X of Y matching quotation(s)`; active filter chips include PO status; KPI summary; approvals PageHeader `actionable now`; finance export rows/date range + Audience and scope panel; tests `CommercialRegisterPage` (9), `CommercialApprovalInboxPage` (3), `CommercialFinanceExportPage` (4), `lib/commercial-register` (9) pass.

### Restated problem
Shared commercial navigation, inbox count, filter-aware pager/chips/KPIs and finance export scope panel are live/tested. Remaining polish from RM-022: fuller labelled header facts (total range/active filter summary/role scope/updated IST/Refresh), register role-scope explanation, optional Commercial sidebar pending badge, and authenticated browser verification — product/UX choices per tracker note.

### Acceptance criteria
1. Shared commercial tabs (Register / Approval inbox (N) / Finance export) with active state and pending count — PASS (`CommercialNav.tsx`; pages register/approvals/finance/quotation detail; register redirect for non-TICKET_APPROVER roles; tests).
2. Header meta reflects all active filters — PARTIAL: register header read-only pill + `quotations in scope`, pager `Showing X of Y matching quotation(s)`, active chips incl. PO status, KPI summary; approvals `actionable now`; finance rows/date range + Audience/scope panel. Missing role-scope text on register, active filter summary/updated IST/Refresh in header meta — DECISION/UX polish (`d-rm-022`).
3. `?po_status` meta bug — PASS: header no longer shows quote-only status; Pager/chips include PO status filter and tests cover; no misleading quote-status meta.
4. `across your scope`/role scope text — PARTIAL/DECISION: finance export explains company-wide scope; register shows count in scope but no per-role scope explanation (`d-rm-022`).
5. Commercial sidebar pending badge — DECISION optional (`d-rm-022`; approval inbox tab count already shown).
6. Component tests — PASS (4 files, 25 passed); authenticated browser/e2e NOT VERIFIED.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: UI/scope-copy polish; no schema/API change. | None |
| API / schemas / services | Commercial register/summary/inbox endpoints with scope; finance export; role scope is RM own+assigned-manager+team, system_admin all, master_data_admin own tickets only | Backend scope behavior unchanged; frontend shows counts/read-only pill. | Scope explanation wording/per-role display decision; optional header refresh timestamp |
| Web dashboard | `dashboard/components/CommercialNav.tsx:1-44`; `commercial/page.tsx:72-158,180-345,527-557`; `commercial/approvals/page.tsx:397-440`; `commercial/finance-export/page.tsx:66-146,146-205`; `components/NavLinks.tsx` (no commercial badge) | Shared subnav/active/count live; register header count/chips/pager; approvals actionable count; finance scope panel; no register role-scope sentence, updated IST/Refresh, or sidebar commercial badge. | Header facts/role scope/updated/Refresh/sidebar badge optional polish (`d-rm-022`); browser checks |
| Mobile | — | Android unaffected. | None |
| Tests / contracts / docs | `CommercialRegisterPage.test.ts` (9), `CommercialApprovalInboxPage.test.ts` (3), `CommercialFinanceExportPage.test.ts` (4), `lib/commercial-register.test.ts` (9) | Targeted this session: **4 files, 25 passed**; full dashboard 855 passed/1 pre-existing; full backend 632 passed/3 skipped (no code change). | Polish tests blocked on decision; browser/e2e unavailable |

## Step 3. Options

1. **Accept shared nav/pager/chips/scope panel as PARTLY; record header facts/role-scope/updated/Refresh/sidebar badge options in `d-rm-022` (chosen).** No code change.
2. **Add labelled meta facts/role scope/updated IST/Refresh now.** Requires defining exact header copy/per-role scope wording (RM team vs assigned vs MDA own vs admin all), placement (header vs info note), timestamp source/refresh behavior and whether to add commercial sidebar badge; UI/UX decision needed.
3. **Add commercial sidebar badge now.** Requires badge source endpoint/role visibility/layout (`NavLinks` badges pattern) and whether approval inbox count already on subnav suffices; decision.
4. **Ignore remaining polish.** Leaves C2/C4/C5 partial; could be accepted if tracker note marks optional; decision required.

## Step 4. Recommend

- [x] Option 1 chosen: shared subnav/count, filter-aware pager/chips/KPIs and finance scope panel verified; remaining optional header/scope/sidebar polish awaits `d-rm-022` decision.
- [x] Buildable now: none remaining without copy/placement/badge decision.
- [x] Human decision needed: `d-rm-022` — exact header meta facts/role scope text (RM/MDA/system_admin), updated IST/Refresh control, optional Commercial sidebar pending badge; browser verification.
- [x] Environment limitation: authenticated browser/e2e 390/768/1440px verification not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read RM-022 verdict, CommercialNav, register/approvals/finance headers/pagers/scope panels and tests.
- Failure mode 1: claiming full labelled meta/role scope delivered — explicitly PARTIAL/DECISION; no invented wording; handled.
- Failure mode 2: po_status meta bug still present — header no longer renders quote-only status; pager/chips reflect active filters/PO status; tests pass; handled.
- Failure mode 3: finance scope panel missing — verified Audience and scope panel + tests; handled.
- Permissions/scope/PII unchanged (no code change; APPROVER_ROLES/TICKET_APPROVER redirects preserved). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/commercial`, `/commercial/approvals`, `/commercial/finance-export`, quote detail nav; no code change.
- Normal RM register: CommercialNav active register + inbox count; header read-only pill + quotations in scope; filters/chips/PO status; pager Showing X of Y; KPI cards; quote rows link detail.
- Edge case: non-register approver redirected `/commercial/approvals`; finance export scope panel explains company-wide/all-dates confirmation; empty/filter states actionable.
- Unauthorized: APPROVER_ROLES page gates unchanged.
- Rollback: no code change.

## Step 7: Implement and validate

- No code change.
- Ran dashboard `npx vitest run components/CommercialRegisterPage.test.ts components/CommercialApprovalInboxPage.test.ts components/CommercialFinanceExportPage.test.ts lib/commercial-register.test.ts` -> **4 files, 25 passed**.
- Same-session full suites: full dashboard **855 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**.
- Acceptance: AC1 PASS, AC2 PARTIAL/DECISION, AC3 PASS, AC4 PARTIAL/DECISION, AC5 DECISION, AC6 PASS tests / browser NOT VERIFIED.
- Not run: authenticated browser/e2e 390/768/1440px, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only RM-022 CSV row: status remains `Partly fixed`, batch `Batch 147`, commit unchanged blank, append Batch 147 verification.
- Append `d-rm-022` decision entry to decisions-needed.md.
- Append Batch 147 to remediation-progress.md; ledger row 60 -> PARTLY / Batch 147 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only RM-022 row changed.
- Commit docs; resume task 61, RM-024, batch 148.
