# Task 34 — MDA-088 (workbook row 232, G09, priority P2)

## Step 1. Understand

### Source evidence
- Tracker MDA-088 (`Partly fixed`, Batch 15, commit `57d7ac9`): Queue adds status nav aria-label `Change request status`, `<time dateTime>` with UTC title tooltips, row heading text and global focus-visible styling; moving focus to the outcome banner/next row after a decision remains open.
- Latest `review_results.jsonl` MDA-088 overall `Confirmed`:
  - C1 status filter not a named nav landmark `aria-label="Change request status"` (fixed Batch 15).
  - C2 row links lack focus-visible styling — `Not a bug` (global `:focus-visible` rule already applies).
  - C3 ages plain text rather than `<time dateTime>` with title (fixed Batch 15 list + detail header).
  - C4 banners have role=status/alert but focus not moved to banner/next row after a decision (open; delivered this batch).
  - C5 validation requires component/e2e tests and manual keyboard checks at 390/768/1440px; no queue component/e2e/a11y test existed (component tests now exist: QueuePages/DecisionForm; e2e/manual browser unavailable).
- Existing queue component tests (`QueuePages.test.ts` 13 before, `DecisionForm.test.ts` 6) cover page markup/error preservation; this batch adds focus assertions and a list error-banner focus test.

### Restated problem
Queue list already uses `<nav aria-label="Change request status">`, `<time>` elements with UTC title tooltips, row links with global focus-visible styling and role=status/alert banners, but after a decision redirect (or error render) focus remained on the body/old control rather than moving to the outcome/error banner. DecisionForm also showed server action errors without moving focus. This batch adds a client focus-on-mount banner component for queue list/detail banners and focuses the DecisionForm error banner when an action error arrives.

### Acceptance criteria
1. Status filter rendered as named nav landmark `aria-label="Change request status"` with `aria-current="page"` — PASS (existing; `QueuePages.test.ts:570`).
2. Row links have visible focus styling (global `:focus-visible`) — PASS (`Not a bug`; existing CSS).
3. Ages rendered as `<time dateTime>` with UTC title tooltips on list and detail — PASS (existing; `QueuePages.test.ts:532-533` asserts title).
4. Focus moves to outcome/error banner after decision/error: queue list result banner, list error banner, list params error banner, detail error banner, and DecisionForm action error banner are programmatically focusable (`tabIndex=-1`) and receive focus on mount/update — PASS this batch (`060f00d`; tests assert `document.activeElement`).
5. Component/e2e tests and manual keyboard check at 390/768/1440px — component tests PASS; authenticated browser/e2e/manual keyboard NOT VERIFIED (environment limitation).

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: dashboard focus management only; no schema/API change. | None |
| API / schemas / services | — | Not affected: decideAction redirect/action-state flow unchanged; `queueDecisionRedirect` continues to `?decided=`/`?error=` context. | None |
| Web dashboard | `dashboard/components/QueueFocusBanner.tsx` (new client component, focus on mount, tabIndex=-1, role/tone/id); `dashboard/app/(app)/queue/page.tsx` (result banner, params.error banner, load/filter error banner wrapped); `dashboard/app/(app)/queue/[id]/page.tsx` (detail error banner wrapped); `dashboard/components/DecisionForm.tsx` (`errorRef` focus in `state.error` effect, tabIndex=-1 on state error banner) | Outcome/error banners keep same classes/roles/ids/text/links and gain programmatic focus; DecisionForm error banner focuses when action returns error; section warnings/toolbars unchanged. | Authenticated browser/e2e/manual keyboard verification not run |
| Mobile | — | Not affected: dashboard queue pages; Android unaffected. | None |
| Tests / contracts / docs | `dashboard/components/QueuePages.test.ts` (now 14 tests; asserts result banner tabIndex/focus and new error-banner focus test); `dashboard/components/DecisionForm.test.ts` (6 tests; asserts error banner tabIndex/focus) | Targeted this session: `npx vitest run components/QueuePages.test.ts components/DecisionForm.test.ts` -> **2 files, 20 passed** (pre-fix 3 failed). Full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); typecheck/lint/build pass. Backend unchanged **632 passed, 3 skipped**. | Browser/e2e/manual keyboard unavailable |

## Step 3. Options

1. **Focus banner on mount (chosen implementation).** Add `QueueFocusBanner` client component mirroring existing `ReviewBanner` pattern; wrap queue result/error banners and focus DecisionForm action error banner. Meets claim "banner (or next row)" without next-row lookup complexity. Pros: minimal, no API/permission change, predictable announcement; Cons: cannot move focus to "next pending row" alternative.
2. **Focus next pending row after decision.** Requires knowing next row id after redirect/filter context, row refs/DOM lookup, handling empty last page/returned context; more complex and not needed when banner already includes `Back to pending`/context links.
3. **Server-rendered `autoFocus` attribute only.** Browser-dependent/unreliable for div banners and harder to test; rejected.
4. **Do nothing (Batch 15 parked).** Leaves C4 explicit accessibility gap; rejected because buildable/testable now.

## Step 4. Recommend

- [x] Option 1 chosen: outcome/error banners are focused on mount/update with programmatic tab stops; all previous Batch 15 fixes + new component tests confirmed.
- [x] Buildable now: queue banner/DecisionForm focus done this batch.
- [x] Human decision needed: none blocking for MDA-088 (banner focus satisfies "banner or next row"); future enhancement could choose next-row focus but not required.
- [x] Environment limitation: authenticated keyboard/manual browser verification at 390/768/1440px and Playwright e2e not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read MDA-088 verdict, queue list/detail pages, DecisionForm, CSS and tests.
- Failure mode 1: wrapped banner loses existing id/class/role/text/links — `QueueFocusBanner` renders same `banner banner-ok/error` class, passed id `queue-result`, role `status`/`alert`; existing QueuePages tests asserting banner id/class/text/links pass unchanged; handled.
- Failure mode 2: focus stolen on normal page load — component renders/mounts only when outcome/error state exists; default queue page has no banner; handled.
- Failure mode 3: DecisionForm error focus not visible/keyboard reachable — `tabIndex={-1}` + `errorRef.current?.focus()` on `state.error` effect; test asserts activeElement and tabindex; handled.
- Failure mode 4: multiple banners on one page — rare simultaneous result+error; both are valid focus targets and last mount wins; no crash; acceptable.
- Permissions/scope/PII unchanged (page gates APPROVER_ROLES unchanged; no API/data fields; existing phone masking intact). Verdict: **APPROVE** for PARTLY pending browser/e2e.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/queue` list page and `/queue/[id]` detail error banner; `DecisionForm` client component used on queue detail. No API/backend change.
- Normal decision success: redirect `?decided=...&request=...` renders `#queue-result`; on mount keyboard focus lands on banner; Tab moves through `Open centre record`/`Open request`/`Back to pending`.
- Normal decision validation/API error: DecisionForm shows error banner and moves focus to it; typed note/idempotency key preserved as before.
- List load/filter error and detail params error: error banner receives focus; Reset filters/Retry links keyboard reachable.
- Read-only/unauthorized: page/action role gates unchanged; unauthorized roles never reach queue.
- Rollback: revert commit `060f00d` (new component + page/DecisionForm/tests); no data/migration impact.

## Step 7. Implement and validate

- Test-first: updated `QueuePages.test.ts` (result banner tabIndex/focus + new error banner focus test) and `DecisionForm.test.ts` (error banner tabIndex/focus); ran `npx vitest run components/QueuePages.test.ts components/DecisionForm.test.ts` -> **3 failed, 17 passed** before implementation.
- Implemented `QueueFocusBanner.tsx`; wrapped queue list result/error/params-error banners and detail error banner; added DecisionForm `errorRef` focus + tabIndex.
- Re-ran targeted -> **2 files, 20 passed**.
- Full dashboard -> **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only). `npm run typecheck`, `npm run lint`, `npm run build` pass.
- Backend unchanged; same-session full backend baseline **632 passed, 3 skipped**.
- Acceptance: AC1 PASS, AC2 PASS, AC3 PASS, AC4 PASS, AC5 component PASS / browser,e2e,manual NOT VERIFIED.
- Not run: authenticated keyboard/manual browser 390/768/1440px, Playwright e2e queue flow, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- Code commit `060f00d`: `fix(qa): MDA-088 focus queue outcome and error banners (batch 121)` — 6 files (`QueueFocusBanner.tsx`, queue/page.tsx, queue/[id]/page.tsx, DecisionForm.tsx, QueuePages.test.ts, DecisionForm.test.ts).

## Step 9. Record, verify, commit

- Update only MDA-088 CSV row: status remains `Partly fixed`, batch `Batch 121`, commit `060f00d`, append Batch 121 verification.
- No new decision entry: banner-focus option selected within existing claim; remaining browser/e2e verification only.
- Append Batch 121 to remediation-progress.md; ledger row 34 -> PARTLY / Batch 121 / commit `060f00d` / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only MDA-088 row changed.
- Commit docs; resume task 35, MDA-106, batch 122.
