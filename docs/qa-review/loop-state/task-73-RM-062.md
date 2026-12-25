# Task 73 — RM-062 (workbook row 531, G08, priority P2)

## Step 1. Understand

### Source evidence
- Tracker RM-062 (`Partly fixed`, Batch 70): dashboard CentresPage/CentresNarrowLayout/CentreDetail (22 tests) and backend `test_g08_centre_counts_sort`/`test_centres` (12 targeted passed) cover filters/wildcards/sort/counts/history/roles; authenticated Playwright/axe/width tests remain blocked.
- Latest `review_results.jsonl` RM-062 overall `Confirmed`:
  - C1 no Playwright coverage for `/centres` (only `login-a11y.spec.ts` on `/login`; no centres list/detail/search/layout/a11y e2e).
  - C2 backend tests lacked GET `/v1/centres` list filters/cursor/pagination/counts (now `test_g08_centre_counts_sort.py` covers filters/sort/counts/wildcards; targeted backend suites pass).
  - C3 backend tests lacked negative role-gate cases for change-request creation/contact verification/website_admin centre access (now `test_centres.py`, `test_centre_roles.py`, `test_centre_contact_verification.py` suites pass 22 targeted).
  - C4 `Covered` acceptance unmet; consolidator note.
- Live: dashboard centre suites expanded through Batch 154/157 to 7 files 44 tests (CentresPage 7 incl. role/disclosure, CentreDetail 16 incl. tax identity/header, CentresNarrowLayout 2, centre lib tests 19); backend centre/counts-sort/roles/contact-verification suites 22 targeted passed; authenticated Playwright/axe/width blocked on accounts/fixtures/browser.

### Restated problem
Dashboard centre component/helper tests and backend centre filter/role/contact tests are comprehensive and passing. Remaining validation is authenticated Playwright centres journeys (search/filter/empty/detail/status/error, keyboard 390/768/1440, axe/a11y) plus mobile responsive measurements, blocked on missing auth fixtures/accounts/browser stack (`d-mda-325`/`d-mda-179`).

### Acceptance criteria
1. Dashboard centre tests — PASS (7 files, 44 passed: CentresPage, CentreDetail, CentresNarrowLayout, centre-correction/detail/requests/list libs).
2. Backend centre filter/cursor/counts/wildcard/sort tests — PASS (`test_g08_centre_counts_sort.py` etc in targeted 22 passed; full backend 632 passed/3 skipped).
3. Backend role-matrix tests (change-request/contact-verification/centre role gates) — PASS in `test_centres.py`/`test_centre_roles.py`/`test_centre_contact_verification.py` suites (22 targeted passed); specific unlisted negative matrices should be confirmed when extending tests.
4. Authenticated Playwright centres journeys/keyboard/axe/width — NOT VERIFIED/BLOCKED (`d-mda-325`/`d-mda-179`; e2e only login-a11y).
5. Acceptance `Covered` — PARTIAL: component/backend coverage strong; authenticated browser/e2e pending environment.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: test coverage/verification; no schema/API change. | None |
| API / schemas / services | `backend/tests/test_g08_centre_counts_sort.py` (filters/counts/sort/wildcards), `test_centres.py`, `test_centre_roles.py`, `test_centre_contact_verification.py`; centre APIs | Backend centre suites pass 22 targeted and full suite 632. | Specific new negative role/detail matrices if required; authenticated E2E |
| Web dashboard | `components/CentresPage.test.ts` (7), `CentreDetail.test.ts` (16), `CentresNarrowLayout.test.ts` (2), `lib/centre-correction.test.ts` (6), `centre-detail.test.ts` (4), `centre-requests.test.ts` (4), `centres-list.test.ts` (5); `tests/e2e/login-a11y.spec.ts` only | Centre jsdom/helper coverage 44 targeted passed; Playwright centres specs/viewports/axe absent. | Authenticated Playwright centres journeys/keyboard/390-768-1440/axe blocked |
| Mobile | — | Android unaffected. | None |
| Tests / contracts / docs | See above; full dashboard 856 passed/1 pre-existing; full backend 632 passed/3 skipped | Verified this session (no code change). | Browser/e2e blocked on auth fixtures/accounts/browser |

## Step 3. Options

1. **Accept component/backend centre coverage as PARTLY; record Playwright centres/axe/width prerequisites via shared `d-mda-325`/`d-mda-179` (chosen).** No code change/new decision.
2. **Add authenticated Playwright centres journeys now.** Requires auth fixtures/accounts/safe data/browser stack/axe dependency; unavailable; blocked, not rejected.
3. **Add more jsdom/backend tests now.** Current 44 dashboard + 22 backend targeted tests cover filters/wildcards/sort/counts/history/roles/contact; no concrete uncovered unit behaviour unless new negative matrix scenarios specified.
4. **Mark Fixed from jsdom/backend coverage.** Overclaims authenticated Playwright/axe/width acceptance; rejected.

## Step 4. Recommend

- [x] Option 1 chosen: component/backend centre coverage verified; authenticated E2E/axe/width remains environment-blocked.
- [x] Buildable now: none remaining without authenticated browser/fixture environment.
- [x] QA action needed: shared `d-mda-325`/`d-mda-179` auth fixtures + Playwright centres journeys (search/filter/empty/detail/status/error, keyboard 390/768/1440, axe) and width measurements; confirm any extra backend negative role-matrix cases when fixtures exist.
- [x] Environment limitation: authenticated Playwright/browser, axe, width measurement, PostgreSQL runtime, Android device unavailable.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read RM-062 verdict, centre test inventory/runs, e2e directory and tracker note.
- Failure mode 1: claiming Playwright centres coverage exists — only login-a11y; explicitly BLOCKED; handled.
- Failure mode 2: test counts misstated — ran 7 dashboard files 44 passed and 4 backend files 22 passed; handled.
- Failure mode 3: unlisted backend negative role matrices overclaimed — only suite pass stated with caveat; handled.
- Permissions/scope/PII unchanged (no code change). Verdict: **APPROVE** for PARTLY.

## Step 6: Impact analysis and dry run

- Callers/consumers: QA validation evidence only; no production code/API change.
- Normal case: centre dashboard suites pass 44; backend centre suites pass 22; full baselines unchanged except pre-existing unrelated failure.
- Edge case: future Playwright fixtures should cover status filters/empty/detail/history/corrections/contact verification/role denial, keyboard 390/768/1440 and axe.
- Unauthorized/PII: no accounts/secrets/test data added.
- Rollback: no code change.

## Step 7: Implement and validate

- No code change.
- Ran dashboard `npx vitest run components/CentresPage.test.ts components/CentreDetail.test.ts components/CentresNarrowLayout.test.ts lib/centre-correction.test.ts lib/centre-detail.test.ts lib/centre-requests.test.ts lib/centres-list.test.ts` -> **7 files, 44 passed**.
- Ran backend `pytest tests/test_g08_centre_counts_sort.py tests/test_centres.py tests/test_centre_roles.py tests/test_centre_contact_verification.py -q` -> **22 passed**.
- Same-session full suites: full dashboard **856 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**.
- Acceptance: AC1 PASS, AC2 PASS, AC3 PASS suites / extra matrices caveat, AC4 NOT VERIFIED/BLOCKED, AC5 PARTIAL.
- Not run: authenticated Playwright centres journeys/keyboard/axe/width, PostgreSQL runtime, Android device.

## Step 8: Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only RM-062 CSV row: status remains `Partly fixed`, batch `Batch 160`, commit unchanged blank, append Batch 160 verification.
- No new decision entry: shared E2E prerequisites `d-mda-325`/`d-mda-179` cover blocked Playwright/axe/width verification.
- Append Batch 160 to remediation-progress.md; ledger row 73 -> PARTLY / Batch 160 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only RM-062 row changed.
- Commit docs; loop worklist complete (74/74 tasks recorded); report final summary.
