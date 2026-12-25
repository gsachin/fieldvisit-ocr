# Task 72 — RM-061 (workbook row 530, G08, priority P2)

## Step 1. Understand

### Source evidence
- Tracker RM-061 (`Partly fixed`, Batch 70): status filter (active/inactive/merged/all), role/scope notes and detail change-request history panel now delivered; remaining role-policy details for inactive/merged visibility and full e2e coverage; browser pending.
- Latest `review_results.jsonl` RM-061 overall `Confirmed`:
  - C1 inactive/merged centres unreachable: directory hardcoded `status=active` and had no status filter (now status select active/inactive/merged/all delivered Batch 70; backend supports status filter).
  - C2 timestamps UTC not IST (now `formatDateTime` explicit Asia/Kolkata; UTC title helpers; format tests pass).
  - C3 reporting manager scope undocumented (now centres directory role/scope note delivered Batch 154 `139743a`; detail has role/action note).
  - C4 no link from centre to pending change requests/history (centre detail now fetches/renders change-request history/pending diffs and audit link; delivered Batch 70/earlier).
  - C5 `Each verified` unmet; consolidator note; overlaps MDA-267/RM-051/RM-056.
- Existing loop decision: `d-rm-054` (inactive/merged centre visibility by role; open) and `d-mda-325`/`d-mda-179` browser/E2E prerequisites.

### Restated problem
Status filter (active/inactive/merged/all), IST timestamps, role/scope explanation and centre change-request history panel are live/tested. Remaining: product/security decision on role-specific visibility of inactive/merged records (`d-rm-054`) and authenticated browser/E2E verification; no code change task.

### Acceptance criteria
1. Inactive/merged centres reachable via status filter (active/inactive/merged/all) — PASS (Batch 70; `centres/page.tsx` status select, backend status filter; CentresPage tests/backend counts-sort tests); role-specific visibility policy — DECISION (`d-rm-054`, open).
2. Timestamps IST — PASS (`formatDateTime` explicit Asia/Kolkata; format tests 5 passed); UTC title helpers.
3. Reporting Manager role/scope documentation — PASS (centres directory role-aware scope note Batch 154; detail role/action note).
4. Centre detail pending/change-request history panel + audit link — PASS (`centres/[id]` renders pending request diff, change requests list/filter/pager, audit/version link; CentreDetail 16 tests).
5. Tests — PASS (centres suites 25/30 passed; full dashboard 856 passed/1 pre-existing; full backend 632 passed/3 skipped); authenticated browser/e2e NOT VERIFIED.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: UI/role-policy verification; no schema/API change. | None |
| API / schemas / services | `backend/app/api/v1/centres.py` list supports status active/inactive/merged; tests `test_g08_centre_counts_sort.py` | Backend supports status filter/counts/sort; role visibility policy open. | Role-specific inactive/merged visibility decision `d-rm-054` |
| Web dashboard | `dashboard/app/(app)/centres/page.tsx` status select/role scope note/filters; `centres/[id]/page.tsx` notes/history/audit/pending diffs; `lib/format.ts` IST; tests CentresPage/CentreDetail/CentresNarrowLayout | Status filter, role/scope notes, IST labels, centre history/pending request panel and audit link live. | Browser/E2E verification; role policy decision |
| Mobile | — | Android unaffected. | None |
| Tests / contracts / docs | `CentresPage.test.ts` (7), `CentreDetail.test.ts` (16), `CentresNarrowLayout.test.ts` (2), centre lib tests | Targeted sessions: **3 files, 25 passed** / **4 files, 30 passed**; full dashboard 856 passed/1 pre-existing; full backend 632 passed/3 skipped (no code change). | Browser/e2e unavailable; role-policy tests blocked |

## Step 3. Options

1. **Accept delivered status filter/IST/scope/history as PARTLY; keep role visibility policy under `d-rm-054` and browser E2E under `d-mda-325` (chosen).** No code change.
2. **Restrict inactive/merged records by role now.** Requires Product/Security decision on which roles see inactive/merged records and backend/dashboard enforcement/tests; `d-rm-054` open. Rejected without decision.
3. **Hide inactive/merged behind admin-only gate now.** Same unresolved policy; rejected.
4. **Add authenticated Playwright centres scenarios now.** Requires auth fixtures/accounts/browser stack (`d-mda-325`/`d-mda-179`); blocked.

## Step 4. Recommend

- [x] Option 1 chosen: status filter/IST/role-scope/history verified; role-specific inactive/merged visibility awaits `d-rm-054`; browser E2E blocked on environment.
- [x] Buildable now: none remaining without policy/auth environment.
- [x] Human decision needed: `d-rm-054` — allowed role/scope for inactive and merged centre records (shared existing decision); browser/E2E verification via `d-mda-325`.
- [x] Environment limitation: authenticated browser/e2e 390/768/1440px, PostgreSQL runtime, Android device not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read RM-061 verdict, centres list/detail, status filter/lib/format/tests and `d-rm-054`.
- Failure mode 1: claiming role visibility policy resolved — explicitly open `d-rm-054`; handled.
- Failure mode 2: status filter/IST/scope/history not actually live — verified code/tests and Batch 154 fixes; handled.
- Failure mode 3: duplicate decision — links existing `d-rm-054`/`d-mda-325`; no duplicate; handled.
- Permissions/scope/PII unchanged (no code change). Verdict: **APPROVE** for PARTLY.

## Step 6: Impact analysis and dry run

- Callers/consumers: `/centres` status filter/search/list; `/centres/[id]` history/pending requests/audit; no code change.
- Normal case: manager searches centres, switches Active/Inactive/Merged/All, opens centre to see pending request diffs/history/audit link; timestamps IST.
- Edge case: inactive/merged visibility per role remains policy open; read-only roles see role-scope note.
- Unauthorized: CENTRE_ROLES gate unchanged.
- Rollback: no code change.

## Step 7: Implement and validate

- No code change.
- Same-session targeted centre suites -> **3 files, 25 passed** / **4 files, 30 passed**; same-session full dashboard **856 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**.
- Acceptance: AC1 PASS filter / DECISION visibility policy, AC2 PASS, AC3 PASS, AC4 PASS, AC5 PASS tests / browser NOT VERIFIED.
- Not run: authenticated browser/e2e 390/768/1440px, PostgreSQL runtime, Android device.

## Step 8: Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9: Record, verify, commit

- Update only RM-061 CSV row: status remains `Partly fixed`, batch `Batch 159`, commit unchanged blank, append Batch 159 verification.
- No new decision entry: existing `d-rm-054` and `d-mda-325` cover remaining policy/environment.
- Append Batch 159 to remediation-progress.md; ledger row 72 -> PARTLY / Batch 159 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only RM-061 row changed.
- Commit docs; resume task 73, RM-062, batch 160.
