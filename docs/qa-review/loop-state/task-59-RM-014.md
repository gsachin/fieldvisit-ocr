# Task 59 — RM-014 (workbook row 483, G09, priority P2)

## Step 1. Understand

### Source evidence
- Tracker RM-014 (`Partly fixed`, Batch 15, commit `57d7ac9`): added backend search/order/age/evidence/supersedes tests and dashboard queue/decision/action/helper tests covering filters, empty states, returned loop and error mapping; Playwright multi-role/cursor/mobile/a11y scenarios remain open.
- Latest `review_results.jsonl` RM-014 overall `Confirmed`:
  - C1 queue UI coverage was only happy-path smoke scripts + backend `test_centres.py`.
  - C2 no Playwright queue role/status tab/cursor >100/duplicates/error/mobile/a11y specs (only `login-a11y.spec.ts`); smoke scripts are standalone.
  - C3 backend tests cover queue/proposal API; UI-level scenarios (roles/nav, tabs/decided copy, >100 cursor, duplicate actions, error recovery, mobile order/a11y) not covered.
  - C4 `Scenarios covered` acceptance unmet; consolidator priority note.
- Live: dashboard jsdom/component/action suites cover queue page filters/tabs/counts/paging trail/returnTo/decided copy/duplicates warning/readiness/error recovery (`QueuePages.test.ts` 14), `DecisionForm.test.ts` (6 incl confirmation/error/note preservation/idempotency), `queue/[id]/actions.test.ts` (5) and `lib/queue` tests; backend queue/proposal/duplicate tests pass in full suite. Playwright authenticated queue suite remains absent/blocked.

### Restated problem
Component/unit/action/backend coverage for queue filters, tabs, returnTo/cursor links, duplicates panel, decision validation/errors, empty states and role checks is in place and passing. Authenticated Playwright scenarios with >100 requests, multiple roles, duplicate fixtures, error states, mobile/overflow/keyboard/a11y remain blocked on missing auth fixtures/accounts/seeded data/browser stack.

### Acceptance criteria
1. Dashboard queue component/action/helper tests — PASS (`QueuePages` 14, `DecisionForm` 6, `queue/[id]/actions` 5 -> targeted **3 files, 25 passed**; plus existing helper tests and smoke scripts).
2. Backend queue/proposal/search/order/duplicates/evidence tests — PASS (in full backend suite 632 passed/3 skipped; targeted backend queue tests ran in earlier sessions).
3. Playwright authenticated multi-role/status tab/cursor >100/duplicates/error/mobile/a11y scenarios — NOT VERIFIED/BLOCKED (only login-a11y; no authenticated fixtures/accounts/seeded >100 queue data/browser).
4. `Scenarios covered` — PARTIAL: component/backend scenarios PASS; Playwright browser scenarios pending environment (`d-rm-014`).

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: test coverage/verification only; no schema/API change. | None |
| API / schemas / services | Backend change-request search/order/age/evidence/supersedes/decision tests; full backend suite | Backend scenarios covered and passing. | None |
| Web dashboard | `components/QueuePages.test.ts` (14), `DecisionForm.test.ts` (6), `app/(app)/queue/[id]/actions.test.ts` (5), queue helpers; smoke scripts | jsdom/action coverage for tabs/counts/paging trail/returnTo/decided banners/duplicates/readiness/errors/note preservation; Playwright only login-a11y. | Authenticated Playwright queue scenarios/mobile/a11y |
| Mobile | — | Android unaffected. | Real viewport/keyboard browser checks unavailable |
| Tests / contracts / docs | 3 files 25 passed targeted; full dashboard 855 passed/1 pre-existing; full backend 632 passed/3 skipped | Verified this session (no code change). | Playwright blocked on auth fixtures/accounts/data |

## Step 3. Options

1. **Accept component/backend queue coverage as PARTLY; record Playwright queue scenarios prerequisites in `d-rm-014` linking `d-mda-325`/`d-mda-179` (chosen).** No code change.
2. **Add authenticated Playwright queue spec now.** Requires auth fixtures for reporting_manager/master_data_admin/system_admin/non-approver, >100 request + duplicate fixtures, safe data, browser stack; unavailable; blocked, not rejected.
3. **Add more jsdom tests now.** Existing 25-test queue/action suite plus helper tests covers main scenarios; no concrete uncovered jsdom behaviour identified.
4. **Mark Fixed from jsdom/backend coverage alone.** Overclaims Playwright/mobile/a11y validation in C4; rejected.

## Step 4. Recommend

- [x] Option 1 chosen: jsdom/action/backend queue coverage verified; authenticated Playwright queue suite blocked.
- [x] Buildable now: none remaining in this environment.
- [x] QA action needed: `d-rm-014` — authenticated queue Playwright fixtures/accounts/seeded >100/duplicates data and browser stack; add role/tab/cursor >100/duplicates/error/mobile 390 overflow/768/1440 keyboard/axe scenarios.
- [x] Environment limitation: authenticated Playwright/browser, PostgreSQL runtime, Android device unavailable.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read RM-014 verdict, queue test files/runs and e2e inventory.
- Failure mode 1: claiming Playwright queue coverage exists — only login-a11y; explicitly BLOCKED; handled.
- Failure mode 2: tests stale/missing — ran 3 queue files 25 passed; full dashboard/backend baselines stable; handled.
- Failure mode 3: smoke scripts treated as test-runner specs — noted standalone; not counted as Playwright assertions; handled.
- Permissions/scope/PII unchanged (no code change). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: QA validation evidence only; no production code/API change.
- Normal case: queue component/action and backend suites pass; full baselines unchanged except pre-existing unrelated failure.
- Edge case: future Playwright fixtures should cover role access/denial, tab copy, cursor >100 (request 101 reachable), duplicates warning/link actions, decision errors/stale/over-length/missing fields, mobile order/overflow/keyboard/axe.
- Unauthorized/PII: no accounts/secrets/test data added.
- Rollback: no code change.

## Step 7: Implement and validate

- No code change.
- Ran dashboard `npx vitest run components/QueuePages.test.ts components/DecisionForm.test.ts "app/(app)/queue/[id]/actions.test.ts"` -> **3 files, 25 passed**.
- Same-session full suites: full dashboard **855 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**.
- Acceptance: AC1 PASS, AC2 PASS, AC3 NOT VERIFIED/BLOCKED, AC4 PARTIAL.
- Not run: authenticated Playwright queue scenarios and mobile/a11y viewport checks, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; tracker commit field unchanged (`57d7ac9` Batch 15 preserved).

## Step 9. Record, verify, commit

- Update only RM-014 CSV row: status remains `Partly fixed`, batch `Batch 146`, commit `57d7ac9` preserved, append Batch 146 verification.
- Append `d-rm-014` blocked E2E prerequisites entry to decisions-needed.md linking `d-mda-325`/`d-mda-179`.
- Append Batch 146 to remediation-progress.md; ledger row 59 -> PARTLY / Batch 146 / commit `57d7ac9` / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only RM-014 row changed.
- Commit docs; resume task 60, RM-022, batch 147.
