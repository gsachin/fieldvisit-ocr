# Task 63 — RM-030 (workbook row 499, G12, priority P2)

## Step 1. Understand

### Source evidence
- Tracker RM-030 (`Partly fixed`, Batch 69): restored commercial CSS blocks (responsive filterbar/register rows) and verified commercial pages use shared shell; mobile 390px overflow/keyboard/a11y E2E remains blocked (no authenticated browser); approval decision focus/pending states unchanged.
- Latest `review_results.jsonl` RM-030 overall `Confirmed`:
  - C1 at 390px all commercial routes inherit shared shell overflow from non-wrapping six-link `.nav` (mobile `.nav` now wraps in CSS; browser width unmeasured).
  - C2 no focus-to-error-banner behaviour on register/approvals/finance error banners (role=alert divs; no tabIndex/focus management).
  - C3 approval decision actions lack fieldset/legend semantics.
  - C4 pending/disabled states missing on approvals buttons/export/filter controls (ApprovalDecisionForm now uses useActionState pending, disabled buttons and `Recording decision…`; dialog; reason focus on error).
  - C5 accessible row/filter names incomplete (register now ARIA table/row/columnheader/cell + labelled filters/chips/statuses; approvals cards/links naming/browser a11y unverified).
  - C6 `390/768/1024/1440 verified` unmet; no commercial viewport Playwright tests; consolidator note.
- Live: commercial CSS restored; shared shell mobile `.nav` wraps; ApprovalDecisionForm pending/disabled/Recording decision/dialog/reason focus exists; register semantic table rows/filters/chips; finance export scope/confirmation controls; tests `ApprovalDecisionForm` (3), `CommercialRegisterPage` (9), `CommercialApprovalInboxPage` (3), `CommercialFinanceExportPage` (4) pass (19 targeted).

### Restated problem
Much of commercial mobile/a11y polish is delivered: shell wrap CSS, semantic register table/filters, pending/disabled decision buttons with `Recording decision…`, confirmation dialog, reason focus on inline error, status pill tones/labels. Remaining: focus movement to commercial error banners after redirect/error renders, fieldset/legend grouping for decision actions, pending handling on download/filter controls if required, authenticated 390/768/1024/1440 keyboard/screen-reader/overflow verification.

### Acceptance criteria
1. Commercial mobile 390 overflow — static shell `.nav` flex-wrap/min-width rules live; authenticated 390/768/1024/1440 scrollWidth measurement NOT VERIFIED/BLOCKED.
2. Focus-to-error-banner on register/approvals/finance error banners — PARTIAL/DECISION: banners have role=alert but no tabIndex/focus management; ApprovalDecisionForm focuses reason on local/server error; `d-rm-030`.
3. Fieldset/legend semantics for approval decision actions — PARTIAL/DECISION: actions use labelled form/fields/confirm dialog but no fieldset/legend grouping; `d-rm-030`.
4. Pending/disabled states — PASS for ApprovalDecisionForm (`pending`, disabled, `Recording decision…` in buttons/dialog; tests); export/filter pending states optional/unchanged.
5. Accessible row/filter/action names — PASS for register ARIA table/rows/columnheaders/filters/chips; approvals/finance details require AT/browser verification.
6. Component/browser validation — component tests PASS (4 files, 19 passed); authenticated Playwright/viewport/a11y NOT VERIFIED.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: UI/a11y verification; no schema/API change. | None |
| API / schemas / services | — | Not affected. | None |
| Web dashboard | `dashboard/app/globals.css` commercial CSS blocks + mobile shell `.nav` wrap; `commercial/page.tsx:350-405` ARIA table rows/filters/chips; `commercial/approvals/page.tsx` cards/status filters; `commercial/finance-export/page.tsx` scope/confirm controls; `components/ApprovalDecisionForm.tsx:28-209` pending/disabled/Recording decision/dialog/reason focus; error banners role=alert without focus | Layout CSS, semantic register, pending decision states, labels live; error banners lack focus-to-banner; no fieldset/legend; browser viewport/AT not verified. | Focus-banner/fieldset/AT/viewport decisions and verification (`d-rm-030`) |
| Mobile | — | Android unaffected; web responsive CSS only. | Browser 390 measurement unavailable |
| Tests / contracts / docs | `ApprovalDecisionForm.test.ts` (3), `CommercialRegisterPage.test.ts` (9), `CommercialApprovalInboxPage.test.ts` (3), `CommercialFinanceExportPage.test.ts` (4) | Targeted this session: **4 files, 19 passed**; full dashboard 855 passed/1 pre-existing; full backend 632 passed/3 skipped (no code change). | Focus-banner/fieldset/AT tests blocked on decision/browser; viewport E2E unavailable |

## Step 3. Options

1. **Accept delivered mobile/a11y polish as PARTLY; record error-banner focus/fieldset/AT/viewport items in `d-rm-030` (chosen).** No code change.
2. **Implement commercial error-banner focus now.** Reuse focused banner pattern (`tabIndex=-1`, client focus on mount) across register/approvals/finance error banners; requires wiring client components and deciding focus on initial load vs after redirect/error; could be built but markup/component decision.
3. **Wrap decision actions in fieldset/legend now.** Adds semantic grouping around Approve/Reject step actions/reason fields; requires markup/CSS layout review and tests.
4. **Add optional pending states for downloads/filters.** Link downloads/filters are GET navigations; pending state not straightforward without client JS; design decision.
5. **Add authenticated Playwright commercial viewport/a11y specs now.** Blocked on auth fixtures/accounts/browser stack (`d-mda-325`/`d-mda-179`).

## Step 4. Recommend

- [x] Option 1 chosen: shell wrap CSS, semantic register, decision pending/disabled states and labels verified; error-banner focus/fieldset/AT/browser viewport remain decisions/blocked.
- [x] Buildable now: error-banner focus/fieldset possible but require markup/client decision; no change without approval.
- [x] Human decision needed: `d-rm-030` — focus-to-error-banner behavior (initial load vs action redirect), fieldset/legend grouping wording/placement for approval forms, optional pending states, and viewport/AT verification ownership.
- [x] Environment limitation: authenticated browser 390/768/1024/1440 keyboard/screen-reader/overflow checks, PostgreSQL runtime, Android device not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read RM-030 verdict, commercial CSS/pages, ApprovalDecisionForm and tests.
- Failure mode 1: claiming error-banner focus/fieldset delivered — explicitly PARTIAL/DECISION; handled.
- Failure mode 2: pending states missing — verified ApprovalDecisionForm pending/disabled/Recording decision and dialog tests; handled.
- Failure mode 3: claiming viewport validation — explicitly BLOCKED; no measurement fabricated; handled.
- Permissions/scope/PII unchanged (no code change; APPROVER_ROLES gates). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/commercial`, `/commercial/approvals`, `/commercial/finance-export`, ApprovalDecisionForm; no change this task.
- Normal case: commercial pages share shell/subnav; register semantic table rows/filters; decision actions pending/disabled with dialog; error role=alert announced (without forced focus).
- Edge case: mobile nav wraps statically; real browser overflow/keyboard remains unverified.
- Unauthorized: gates unchanged.
- Rollback: no code change.

## Step 7: Implement and validate

- No code change.
- Ran dashboard `npx vitest run components/CommercialRegisterPage.test.ts components/CommercialApprovalInboxPage.test.ts components/CommercialFinanceExportPage.test.ts components/ApprovalDecisionForm.test.ts` -> **4 files, 19 passed**.
- Same-session full suites: full dashboard **855 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**.
- Acceptance: AC1 static CSS PASS / browser NOT VERIFIED, AC2 PARTIAL/DECISION, AC3 PARTIAL/DECISION, AC4 PASS, AC5 PASS register / AT not verified, AC6 tests PASS / browser NOT VERIFIED.
- Not run: authenticated browser 390/768/1024/1440 keyboard/screen-reader/overflow, Playwright commercial specs, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only RM-030 CSV row: status remains `Partly fixed`, batch `Batch 150`, commit unchanged blank, append Batch 150 verification.
- Append `d-rm-030` decision entry to decisions-needed.md.
- Append Batch 150 to remediation-progress.md; ledger row 63 -> PARTLY / Batch 150 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only RM-030 row changed.
- Commit docs; resume task 64, RM-031, batch 151.
