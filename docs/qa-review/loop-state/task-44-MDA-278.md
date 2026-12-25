# Task 44 — MDA-278 (workbook row 422, G13, priority P2)

## Step 1. Understand

### Source evidence
- Tracker MDA-278 (`Partly fixed`, Batch 68): page shows pager summary (`Page X of Y · showing A–B of Z`), totals counts, scope statement, UTC/IST labels, cap/export note and truncation headers; remaining exact combined summary format/header meta, scope derived from backend report_scope display and browser checks.
- Live since: API scope metadata/fallback labels (`Visits scope: ...` / `Materials scope: ...`), role-aware scope statement and drill-down links (Batch 85 / our Batch 117 `35f111f`); `ReportFilters` date presets in IST; `reportPageSummary` tests.
- Latest `review_results.jsonl` MDA-278 overall `Confirmed`:
  - C1 header showed only `N rows` instead of combined summary `Showing 1-3 of 3 - All time - Scope: All centres/Your team/Your records`.
  - C2 export actions lacked cap `Export all rows matching filters (max 10,000)` and cap-hit warning.
  - C3 date basis explained but no timezone beside dates.
  - C4 acceptance `Accurate` unmet (summary/cap/timezone missing; basis partial).
  - C5 no dashboard component/e2e tests for summary/cap/TZ.
  - C6 priority/TODO grouping note.

### Restated problem
Reports page now shows `rows (all pages)` header meta, pager `Page X of Y · showing A–B of Z rows`, scope labels from backend metadata/fallback, `Dates filter by UTC calendar day; timestamps are shown in IST` note, UTC title tooltips, export cap note (`Export all rows matching filters (max 10,000)`) and header documentation (`X-Export-Truncated`). Remaining judgment calls are exact combined summary/header format/placement (single combined line vs current separated meta/pager/scope note), cap-hit warning mechanism/UX after download (static export links cannot show per-download truncation without extra UX/backend contract), and timezone wording/policy confirmation (UTC boundaries + IST display via `d-iu-057`/`d-iu-129`); browser/e2e unavailable.

### Acceptance criteria
1. Summary shows row/page ranges, totals, date/range context and effective scope — PASS in separated form (header `rows (all pages)`, pager `Page X of Y · showing A–B of Z rows`, scope note/labels, date presets/chips/All time); exact combined format/header meta — DECISION NEEDED (`d-mda-278`).
2. Export cap text and truncation information — PASS text (`Export all rows matching filters (max 10,000)`; `X-Export-Truncated` header note and JSON row_cap metadata); cap-hit warning UX when actual export truncates — DECISION NEEDED (`d-mda-278`, overlaps IU-130).
3. Date basis and timezone labels — PASS: subtitle states creation-date basis; scope note states UTC calendar-day filtering and IST display; UTC title tooltips; IST date presets tested; final timezone wording/policy confirmation linked `d-iu-057`/`d-iu-129`.
4. Scope derived from backend `report_scope` metadata with role fallback — PASS (MDA-284; `reportScopeInfo`/`fallbackReportScope`; scope metadata tests across RM/MDA/inventory).
5. Dashboard tests for summary/cap/TZ/scope — PASS (ReportsPage 19, ReportFilters 6, reports lib 14; targeted 3 files 39 passed); authenticated browser/e2e NOT VERIFIED.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: page presentation/decision; no schema change. | None |
| API / schemas / services | Reports/export routes return `total_count`, status_counts/quantity_totals, `scope` metadata; export cap 10,000 (`services/reports.py` EXPORT_ROW_LIMIT) and response headers/row_cap; no persisted "cap hit" UI event | Backend returns counts/scope and truncation headers/row_cap; static link downloads cannot report per-download truncation into page state without UX decision. | Cap-hit warning contract/UX; any combined summary backend fields if chosen |
| Web dashboard | `dashboard/app/(app)/reports/page.tsx:133-155,171-198,267-325,429-440,612-628`; `components/ReportFilters.tsx` export bar/cap note; `lib/reports.ts` (`reportPageSummary`, `reportScopeInfo`, `fallbackReportScope`, `reportScopeStatement`, date presets/reportDatePresets) | Header meta rows(all pages); pager summary; totals cards; scope labels/note; UTC/IST labels and UTC time title; export cap note + X-Export-Truncated explanation; date presets in IST. | Exact combined summary/header meta format; cap-hit warning visibility after truncated export |
| Mobile | — | Android unaffected. | None |
| Tests / contracts / docs | `dashboard/components/ReportsPage.test.ts` (19), `ReportFilters.test.ts` (6), `lib/reports.test.ts` (14) | Targeted this session: dashboard **3 files, 39 passed**; full dashboard 853 passed/1 pre-existing; full backend 632 passed/3 skipped (no code change). | Browser/e2e absent; cap-hit UX tests blocked on decision |

## Step 3. Options

1. **Accept separated summary/scope/TZ/cap note as PARTLY; record exact summary format and cap-hit warning UX in `d-mda-278` (chosen).** No code change.
2. **Replace header/pager with exact combined summary `Showing X–Y of Z · All time · Scope: ...` now.** Presentation/wording decision; current separate elements already communicate rows/range/scope/date presets and combined format may be lengthy on mobile; product/UX decision needed.
3. **Implement cap-hit warning UX now.** Static `Download CSV/JSON` links cannot know truncation after response; options include JS fetch/download to inspect `X-Export-Truncated`, a post-export banner via URL/event/API, backend preflight count check vs cap on page load, or JSON preview warning; requires UX/API contract decision. Rejected without decision.
4. **Change timezone boundaries from UTC to IST now.** Backend date filters use UTC calendar-day boundaries; changing policy affects API/report/export semantics and tests; confirm via `d-iu-057`/`d-iu-129`. Rejected without decision.

## Step 4. Recommend

- [x] Option 1 chosen: summary/pager counts/totals/scope/TZ/cap text are live and tested; remaining exact-format/cap-warning choices need product decision.
- [x] Buildable now: none remaining without format/UX decisions.
- [x] Human decision needed: `d-mda-278` — exact combined summary format/placement (or accept separated header meta+pager+scope note), cap-hit warning mechanism/UX after truncated export (JS fetch, preflight, URL/banner, preview), and confirm UTC-boundary/IST-display wording via `d-iu-057`/`d-iu-129`.
- [x] Environment limitation: authenticated browser/e2e 390/768/1440px verification not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read MDA-278 verdict, reports page/header/pager/export note/scope helpers and tests.
- Failure mode 1: claiming exact combined summary/cap warning delivered — explicitly DECISION; separated elements verified; handled.
- Failure mode 2: tests not actually covering summary/cap/TZ/scope — ReportsPage/ReportFilters/reports lib tests assert `rows (all pages)`, `Page 1 of 1 · showing 1–1 of 1 rows`, UTC/IST labels, `X-Export-Truncated`, cap text and scope labels; 39 passed; handled.
- Failure mode 3: timezone wording overclaims boundary policy — note says UTC calendar-day filtering + IST display, linked to open `d-iu-057`/`d-iu-129` confirmation; handled.
- Permissions/scope/PII unchanged (no code change; scope metadata/role gates unchanged). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/reports` header/pager/export note/scope note/date columns; no code change.
- Normal case: header shows total rows(all pages); pager shows page range/total; scope note/labels reflect API metadata/fallback; created timestamps display IST with UTC title; export note explains cap/truncation headers.
- Edge case: zero rows -> `0 rows` pager summary/empty states; beyond-page -> prior-page/clear actions; invalid filters disable exports/error; totals cards grouped by unit/status.
- Unauthorized: report page gate unchanged; scope metadata role-scoped.
- Rollback: no code change.

## Step 7: Implement and validate

- No code change.
- Same-session targeted dashboard `npx vitest run components/ReportsPage.test.ts components/ReportFilters.test.ts lib/reports.test.ts` -> **3 files, 39 passed**.
- Same-session full suites: full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**.
- Acceptance: AC1 PASS separated / DECISION combined format, AC2 PASS cap text / DECISION truncation warning UX, AC3 PASS / policy confirmation linked, AC4 PASS scope metadata, AC5 tests PASS / browser NOT VERIFIED.
- Not run: authenticated browser/e2e 390/768/1440px, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only MDA-278 CSV row: status remains `Partly fixed`, batch `Batch 131`, commit unchanged blank, append Batch 131 verification.
- Append `d-mda-278` decision entry to decisions-needed.md linking `d-iu-057`, `d-iu-129`.
- Append Batch 131 to remediation-progress.md; ledger row 44 -> PARTLY / Batch 131 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only MDA-278 row changed.
- Commit docs; resume task 45, MDA-282, batch 132.
