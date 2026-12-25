# Task 57 — MDA-325 (workbook row 469, G01, priority P2)

## Step 1. Understand

### Source evidence
- Tracker MDA-325 (`Partly fixed`, Batch 73): added `Sidebar.test` (2) and `AppLayout.test` (1) plus existing NavLinks/access (43) coverage for labels/brand home/skip link/role captions; authenticated Playwright suite per role/viewport remains blocked (no authenticated session).
- Latest `review_results.jsonl` MDA-325 overall `Confirmed`:
  - C1 Playwright has no per-role landing/link set/active nav coverage; only `login-a11y.spec.ts` unauthenticated axe test.
  - C2 no Playwright 390/1024 overflow, footer at 768 height, brand home, skip link/focus ring/badge names coverage; config single Desktop Chrome no auth/storageState.
  - C3 `access.test.ts` covers visible links/active/home but locks flat list/order and lacks labels/groups until grouped nav implemented.
  - C4 `Pass` acceptance unmet; consolidator priority note.
- Live: component/jsdom coverage exists: `Sidebar.test.ts` (2 roles/captions), `AppLayout.test.ts` (1 layout/badges/shell), `NavLinks.test.ts` (10 links/badges), `domain/access.test.ts` (33 role links/active/home) -> targeted **4 files, 46 passed**; Playwright still login-a11y only.

### Restated problem
Shell component/unit coverage is in place, but authenticated Playwright across every role and viewport (390/768/1024/1440), overflow/footer measurements, real focus-ring contrast, skip-link and badge accessible names cannot be run because no authenticated sessions/storageState/fixtures/browser stack exist. Grouped/canonical nav labels depend on `d-mda-311`/MDA-309/310 decisions.

### Acceptance criteria
1. Playwright per-role landing/link set/active nav — NOT VERIFIED/BLOCKED (only login-a11y spec; no authenticated fixture).
2. Playwright overflow/footer/brand home/skip link/focus ring/badge names at 390/1024/768 — NOT VERIFIED/BLOCKED; component tests cover captions/brand/skip/badge labels at DOM level; real layout/focus contrast not measured.
3. `access.test.ts` role links/active/home — PASS (33 tests); grouped/canonical nav label assertions await nav grouping decision (`d-mda-311`, MDA-309/310).
4. Component tests for Sidebar/AppLayout/NavLinks/access — PASS (4 files, 46 passed; pre-existing tests from Batch 73+); authenticated e2e NOT VERIFIED.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: test coverage/verification only; no schema/API change. | None |
| API / schemas / services | — | Not affected. | None |
| Web dashboard | `dashboard/components/Sidebar.test.ts` (2), `AppLayout.test.ts` (1), `NavLinks.test.ts` (10), `domain/access.test.ts` (33); `tests/e2e/login-a11y.spec.ts` only | jsdom/unit tests cover role captions, layout shell badges, visible nav links per role, active prefix, role homes and skip link/brand elements; Playwright lacks authenticated shell specs/viewports. | Authenticated Playwright per-role/viewport overflow/footer/focus/a11y coverage; grouped nav label tests after decision |
| Mobile | — | Android unaffected. | None |
| Tests / contracts / docs | 4 files 46 passed; full dashboard 855 passed/1 pre-existing; full backend 632 passed/3 skipped (no code change) | Verified this session. | E2E blocked on auth fixtures/browser |

## Step 3. Options

1. **Accept component/unit shell coverage as PARTLY; record authenticated Playwright prerequisites in `d-mda-325` linking `d-mda-179`/`d-mda-288` (chosen).** No code change.
2. **Add authenticated Playwright shell specs now.** Requires authenticated role storageState/fixtures (6 roles), seeded accounts/safe data, browser/stack, multiple viewports and accessibility checks; unavailable here; blocked, not rejected.
3. **Add more jsdom shell tests now.** Existing 46-test shell suite covers role links/home/captions/badges/skip/brand at component level; real overflow/focus-ring contrast needs browser.
4. **Mark Fixed from jsdom coverage.** Overclaims Playwright/viewport acceptance; rejected.

## Step 4. Recommend

- [x] Option 1 chosen: shell unit/component tests verified; authenticated Playwright coverage remains blocked.
- [x] Buildable now: none remaining in this environment.
- [x] QA action needed: `d-mda-325` — supply authenticated role fixtures/accounts/safe data and browser/Playwright project; add per-role landing/link/active, 390/768/1024/1440 overflow/footer, brand/skip/focus contrast/badge accessible name tests; update `access.test` labels/groups when nav grouping decided (`d-mda-311`).
- [x] Environment limitation: authenticated Playwright/browser, focus contrast measurement, PostgreSQL runtime, Android device unavailable.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read MDA-325 verdict, shell tests inventory, e2e directory and access tests.
- Failure mode 1: claiming Playwright shell coverage exists — only login-a11y; explicitly BLOCKED; handled.
- Failure mode 2: missing component coverage — ran Sidebar/AppLayout/NavLinks/access: 46 passed; handled.
- Failure mode 3: grouped nav labels claimed tested — not implemented (pending `d-mda-311`/MDA-309/310); noted; handled.
- Permissions/scope/PII unchanged (no code change). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: QA test coverage only; no production code/API change.
- Normal case: shell unit/component suites pass; full dashboard baseline only pre-existing unrelated failure.
- Edge case: future Playwright specs should test each of 6 roles landing/nav, aria-current, footer/sign out at 768 height, 390/1024 overflow, skip link/focus ring, badge accessible names.
- Unauthorized/PII: no accounts/secrets added.
- Rollback: no code change.

## Step 7: Implement and validate

- No code change.
- Ran dashboard `npx vitest run components/Sidebar.test.ts components/AppLayout.test.ts components/NavLinks.test.ts domain/access.test.ts` -> **4 files, 46 passed**.
- Same-session full suites: full dashboard **855 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**.
- Acceptance: AC1 NOT VERIFIED/BLOCKED, AC2 component PASS / browser NOT VERIFIED/BLOCKED, AC3 PASS / grouped labels decision, AC4 PASS component / e2e NOT VERIFIED.
- Not run: authenticated Playwright shell suite, real browser 390/768/1024/1440 overflow/footer/focus checks, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only MDA-325 CSV row: status remains `Partly fixed`, batch `Batch 144`, commit unchanged blank, append Batch 144 verification.
- Append `d-mda-325` blocked E2E prerequisites entry to decisions-needed.md linking `d-mda-179`/`d-mda-288`.
- Append Batch 144 to remediation-progress.md; ledger row 57 -> PARTLY / Batch 144 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only MDA-325 row changed.
- Commit docs; resume task 58, RM-006, batch 145.
