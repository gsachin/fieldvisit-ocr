# Task 66 — RM-050 (workbook row 519, G12, priority P2)

## Step 1. Understand

### Source evidence
- Tracker RM-050 (`Partly fixed`, Batch 69): commercial register/approvals/finance/quote component/action tests expanded in prior batches and Batch 69 adds validity/age/page-fact tests (CommercialRegisterPage 8, commercial-register helper 8); authenticated Playwright/mobile/a11y and remaining backend matrix tests not run.
- Latest `review_results.jsonl` RM-050 overall `Confirmed`:
  - C1 no dashboard commercial component/page/action tests (now 11 commercial test files/61 tests in targeted suite; Playwright still login-a11y).
  - C2 backend commercial tests missing listed scenarios: multi-step rejection orphan steps, pending_approval register status filter, quote expiry refresh in register list, team write scope (`ensure_can_update`).
  - C3 UTC vs IST timestamp labelling open in commercial pages (shared RM-012/QUE-FN-08): `formatDateTime` had no timeZone (now explicit `Asia/Kolkata`, format tests pass; policy confirmation `d-iu-057`).
  - C4 older AUD-01 audit text lists commercial register among global-scope service reads; stale at HEAD since register uses `require_actor` + actor scope; AUD-11/AUD-12 remain accurate; docs update needed.
  - C5 `Scenarios covered` unmet; consolidator note.

### Restated problem
Dashboard commercial coverage expanded and passes (11 files, 61 tests), IST timestamp formatting fixed with explicit Asia/Kolkata, and backend commercial suites pass; remaining validation: confirm/add targeted backend tests for the listed edge scenarios (multi-step rejection orphan steps, pending_approval register filter, quote expiry refresh, team write scope), update stale AUD-01 register-global-scope text in audit/traceability docs, and add authenticated Playwright commercial mobile/a11y scenarios (blocked on auth fixtures/accounts).

### Acceptance criteria
1. Dashboard commercial component/action/helper tests — PASS (11 files, 61 passed: Register/Detail/FinanceExport/ApprovalInbox/WorkspaceForms/ApprovalDecisionForm + commercial-register/actions/release/finance-export/audit).
2. Backend targeted commercial edge scenarios — PARTIAL/OPEN: backend commercial/approval suites pass (10 targeted); explicit coverage of multi-step rejection orphan steps, pending_approval register status filter, quote expiry refresh and team write scope needs targeted confirmation/tests (`d-rm-050`).
3. UTC/IST timestamp labels — PASS code: `formatDateTime` explicit `timeZone: "Asia/Kolkata"` (format tests 5 passed; UTC title helper); final timezone wording/boundary confirmation linked `d-iu-057`/`d-iu-129`.
4. Stale AUD-01 audit text (register global scope) update — DECISION/DOC owner (`d-rm-050`; current live scope `require_actor` + actor scope; do not silently rewrite historical audit; add rectification note).
5. Authenticated Playwright commercial mobile/a11y scenarios — NOT VERIFIED/BLOCKED (`d-mda-325`/`d-mda-179`).
6. Component/backend tests run — PASS targeted; browser/e2e NOT VERIFIED.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: tests/docs verification; no schema/API change. | None |
| API / schemas / services | Backend commercial register scope (`require_actor` + is_approver/is_admin ownership), approvals/rules/finance APIs; tests `test_approval_inbox.py`, `test_g12_commercial.py`, `test_g12_commercial_p1.py` | Backend suites pass 10 targeted/full 632; scope behavior actor-scoped; specific matrix edge tests need confirmation. | Targeted matrix tests/audit doc wording follow-up |
| Web dashboard | `dashboard/components/Commercial*test.ts` (Register 9, Detail 7, Finance 4, Inbox 3, WorkspaceForms 5, ApprovalDecisionForm 3), `lib/commercial-*.test.ts` (register 9, actions 3, release 3), `lib/finance-export.test.ts` (9), `lib/audit.test.ts` (6); `formatDateTime` explicit Asia/Kolkata | Commercial dashboard suites pass; IST formatting pinned; Playwright only login-a11y. | Confirmed edge backend tests, audit doc note, authenticated browser/a11y suite |
| Mobile | — | Android unaffected. | None |
| Tests / contracts / docs | See above; full dashboard 855 passed/1 pre-existing; full backend 632 passed/3 skipped | Targeted this session: dashboard **11 files, 61 passed**; backend **10 passed**. | Playwright blocked; audit wording/doc update and edge tests follow-up |

## Step 3. Options

1. **Accept expanded commercial tests/IST formatting as PARTLY; record edge matrix tests/AUD-01 doc wording and Playwright prerequisites in `d-rm-050` (chosen).** No code change.
2. **Add the four backend matrix tests now.** Requires reading existing coverage and writing new tests for multi-step rejection orphan steps, pending_approval status filter, quote expiry refresh list behavior and team write scope; buildable test-only follow-up (could be added once scenarios clarified, not guessed).
3. **Update AUD-01 text now.** Audit docs are point-in-time; per CLAUDE conventions record deltas in audit addenda/traceability rather than rewrite; assign doc owner/decision.
4. **Add authenticated commercial Playwright suite now.** Blocked on auth fixtures/accounts/data/browser (`d-mda-325`/`d-mda-179`).

## Step 4. Recommend

- [x] Option 1 chosen: dashboard commercial test coverage and IST formatting verified; remaining backend matrix edge tests/AUD-01 doc wording and Playwright scenarios recorded.
- [x] Buildable now: targeted backend matrix tests could be added in follow-up with clear scenario definitions; no policy changes needed.
- [x] Human/owner action: `d-rm-050` — confirm/add four backend matrix scenarios; update/annotate stale AUD-01 commercial register global-scope text in audit/traceability docs; coordinate authenticated Playwright commercial suite.
- [x] Environment limitation: authenticated browser/e2e 390/768/1440px a11y/mobile checks, PostgreSQL runtime, Android device not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read RM-050 verdict, commercial test inventory/runs, `formatDateTime`, backend routes/tests and audit discrepancy.
- Failure mode 1: claiming backend edge matrix covered without evidence — marked PARTIAL/OPEN rather than assumed; handled.
- Failure mode 2: claiming Playwright/mobile coverage — blocked/explicitly not verified; handled.
- Failure mode 3: claiming AUD-01 text updated — historical audit untouched; recorded decision/owner action; handled.
- Permissions/scope/PII unchanged (no code change). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: QA tests/docs; no production code/API change.
- Normal case: commercial dashboard tests pass 61; backend commercial suites pass 10; timestamps formatted IST with UTC titles.
- Edge case: multi-step rejection/orphan steps, pending_approval filter, expiry refresh, team write scope need targeted assertions; audit doc stale text noted.
- Unauthorized: no permission changes.
- Rollback: no code change.

## Step 7: Implement and validate

- No code change.
- Ran dashboard commercial suites `npx vitest run` 11 files -> **11 files, 61 passed**.
- Ran backend `pytest tests/test_approval_inbox.py tests/test_g12_commercial.py tests/test_g12_commercial_p1.py -q` -> **10 passed**.
- Same-session full suites: full dashboard **855 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**.
- Acceptance: AC1 PASS, AC2 PARTIAL/OPEN, AC3 PASS code / policy confirmation linked, AC4 DECISION/doc, AC5 NOT VERIFIED/BLOCKED, AC6 PASS tests / browser NOT VERIFIED.
- Not run: authenticated Playwright commercial mobile/a11y specs, PostgreSQL runtime, Android device.

## Step 8: Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only RM-050 CSV row: status remains `Partly fixed`, batch `Batch 153`, commit unchanged blank, append Batch 153 verification.
- Append `d-rm-050` decision entry to decisions-needed.md linking `d-mda-325`/`d-mda-179`/`d-iu-057`.
- Append Batch 153 to remediation-progress.md; ledger row 66 -> PARTLY / Batch 153 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only RM-050 row changed.
- Commit docs; resume task 67, RM-051, batch 154.
