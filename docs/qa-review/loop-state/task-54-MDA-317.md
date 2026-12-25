# Task 54 — MDA-317 (workbook row 461, G01, priority P2)

## Step 1. Understand

### Source evidence
- Tracker MDA-317 (`Partly fixed`, Batch 73): queue kind/requester/centre search, oldest-first order, result counts, row facts and per-action consequence copy (Batch 71) delivered; explicit Review CTA per row and full browser verification remain.
- Latest `review_results.jsonl` MDA-317 overall `Confirmed`:
  - C1 queue originally had no kind filter/search/sort; only status tabs (now kind filter, search q/requester/centre, order oldest/newest, active chips, result counts delivered).
  - C2 row navigation implicit: Link row + aria-hidden chevron `›` with no explicit `Review`/`Open` action label.
  - C3 DecisionForm buttons submitted immediately without outcome explanation, confirmation or undo (now per-action confirmation dialog/outcome copy, note required validation, preserved note/idempotency, final-decision copy delivered).
  - C4 `Verified` acceptance unmet; QA priority/TODO note.
- Live: queue page toolbar has kind filter, search input (centre/code/district/requester/request ID), order chips (oldest/newest), active filter chips/clear, result counts, scoped status tabs counts, row facts/loop chips/decided summary; row link still ends with decorative chevron only (no visible Review/Open text inside row); DecisionForm has CONFIRM_COPY per decision with consequences, modal confirmation before submit, inline validation/error and audit/returnTo behavior; QueuePages/DecisionForm tests cover.

### Restated problem
Queue filters/search/order/counts and decision-form safety/outcome explanations/confirmations are live/tested. Remaining: explicit per-row Review/Open CTA affordance (row remains fully clickable link with chevron; adding visible label or screen-reader action changes layout/a11y pattern) and authenticated browser/e2e verification 390/768/1440px keyboard.

### Acceptance criteria
1. Queue kind filter, search (requester/centre/status etc), oldest-first order and result counts — PASS (service/page; QueuePages tests).
2. Explicit Review/Open CTA per row — PARTIAL/DECISION: row Link contains centre heading, facts, status, age and aria-hidden chevron; no visible Review/Open action label. Decide visible CTA column/button vs sr-only/aria-label enhancement + layout/mobile impact (`d-mda-317`).
3. Decision form outcome explanations, confirmation for final/destructive decisions, validation and preserved note/no undo clarity — PASS (DecisionForm 6 tests; CONFIRM_COPY, dialog, per-action consequences, finality copy, error preservation/idempotency; QueuePages outcome banner).
4. Component tests — PASS (QueuePages 14, DecisionForm 6 -> targeted 2 files 20 passed); authenticated browser/e2e keyboard verification NOT VERIFIED.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: UI/affordance decision; no schema/API change. | None |
| API / schemas / services | Change-request list supports status/kind/q/requester/centre/order/cursor; decision endpoint works | Queue page exposes backend filters and decision action; backend unchanged. | None for filters/decision safety; row CTA is UI-only |
| Web dashboard | `dashboard/app/(app)/queue/page.tsx:252-390` toolbar tabs/search/kind/order/chips/counts; `queue/page.tsx:419-504` row Link with KindBadge/title/facts/requester/age/status/chevron; `components/DecisionForm.tsx` CONFIRM_COPY/confirmation dialog/outcome copy/error handling; `lib/queue.ts` filters/returnTo helpers | Filters/search/order/counts and confirmation/outcome copy live; row remains implicit clickable link + chevron; no undo (decisions terminal, confirmation copy says final). | Explicit row CTA design; browser/e2e verification |
| Mobile | — | Android unaffected. | None |
| Tests / contracts / docs | `QueuePages.test.ts` (14), `DecisionForm.test.ts` (6) | Targeted this session: **2 files, 20 passed**. Full dashboard 855 passed/1 pre-existing (after Batch 140 metadata test addition); full backend 632 passed/3 skipped (no code change). | Row-CTA tests/browser blocked on decision/environment |

## Step 3. Options

1. **Accept filters/search/confirmations as PARTLY; record explicit row CTA design in `d-mda-317` (chosen).** No code change.
2. **Add visible `Review` CTA column/button in each row now.** Changes row grid/columns, mobile stacking and link target semantics (nested Link vs separate action; single clickable row pattern); requires design/markup decision and visual/keyboard check; rejected without decision.
3. **Add screen-reader-only `Review request` text/aria-label only.** Low-risk accessibility improvement but doesn't satisfy visible CTA expectation; design decision whether enough. Could be follow-up after decision.
4. **Add undo for terminal decisions.** Backend approvals are terminal/rejected transitions; undo not supported and would conflict with audit/requester notifications; requires product/workflow decision (confirmation/finality copy currently protects); rejected.

## Step 4. Recommend

- [x] Option 1 chosen: queue filters/search/order/counts and decision confirmation/outcome clarity verified; row CTA design and browser validation pending.
- [x] Buildable now: none remaining without row-action design choice.
- [x] Human decision needed: `d-mda-317` — explicit row action affordance (visible Review button/link column vs sr-only text/aria-label on existing row Link vs chevron enhancement), mobile layout, and confirm whether browser/QA severity should be raised given terminal decisions; coordinate `d-mda-106`/`d-mda-088`.
- [x] Environment limitation: authenticated browser/e2e 390/768/1440px keyboard decision flow not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read MDA-317 verdict, queue page rows/toolbar, DecisionForm confirmation/outcome copy and tests.
- Failure mode 1: claiming explicit row CTA delivered — row still ends with aria-hidden chevron only; explicitly PARTIAL/DECISION; handled.
- Failure mode 2: decision still immediate without confirm/outcome explanation — DecisionForm tests assert confirmation copy/dialog for approve/return/reject/link/reject_duplicate and outcome copy; handled.
- Failure mode 3: no-undo unaddressed — confirmation copy states finality; terminal backend state; documented; handled.
- Permissions/scope/PII unchanged (no code change; APPROVER_ROLES gate). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/queue` list rows/filters and `/queue/[id]` DecisionForm; no change this task.
- Normal case: filter kind/search/order -> rows update with counts/chips; open row -> detail with decision form; choose Approve/Reject/Return -> confirmation dialog with consequence copy -> Confirm -> outcome banner.
- Edge case: validation errors keep note/idempotency key; duplicate warning requires acknowledgement; stale decision returns mapped error/recovery.
- Unauthorized: queue/actions APPROVER_ROLES unchanged.
- Rollback: no code change.

## Step 7. Implement and validate

- No code change.
- Ran dashboard `npx vitest run components/QueuePages.test.ts components/DecisionForm.test.ts` -> **2 files, 20 passed**.
- Same-session full suites: full dashboard **855 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**.
- Acceptance: AC1 PASS, AC2 PARTIAL/DECISION, AC3 PASS, AC4 tests PASS / browser NOT VERIFIED.
- Not run: authenticated browser/e2e 390/768/1440px keyboard decision flow, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only MDA-317 CSV row: status remains `Partly fixed`, batch `Batch 141`, commit unchanged blank, append Batch 141 verification.
- Append `d-mda-317` decision entry to decisions-needed.md.
- Append Batch 141 to remediation-progress.md; ledger row 54 -> PARTLY / Batch 141 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only MDA-317 row changed.
- Commit docs; resume task 55, MDA-321, batch 142.
