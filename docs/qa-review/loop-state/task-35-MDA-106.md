# Task 35 — MDA-106 (workbook row 250, G09, priority P2)

## Step 1. Understand

### Source evidence
- Tracker MDA-106 (`Partly fixed`, Batch 15, commit `57d7ac9`): tab-specific subtitles and empty states delivered Batch 15; queue position (3 of 12), Approve & next pending and keyboard focus management remain open (note is stale for later batches).
- Latest `review_results.jsonl` MDA-106 overall `Confirmed`:
  - C1 queue position not shown on queue detail.
  - C2 `Approve & next pending` not offered.
  - C3 keyboard focus management after decision/error absent (same as MDA-088 C4).
  - C4 tab-specific empty states absent; one generic empty state.
  - C5 `Keyboard only review works` acceptance not demonstrated.
  - C6 manual keyboard check 390/768/1440px and rerun QA evidence absent; no queue component/e2e tests.
- Live later fixes: MDA-083 Batch 77 added `queue_position`, `queue_total`, `next_pending_request_id` and "Queue 3 of 12"/"3 of 12 pending" + `Next pending request` action (last-item guidance, returnTo preserved); MDA-082 Batch 15 delivered per-status subtitles/empty copy + View pending CTA; task 34 Batch 121 commit `060f00d` added focused queue outcome/error banners and DecisionForm error banner focus; QueuePages/DecisionForm component tests now cover markup, paging, empty states and focus.

### Restated problem
Most workflow polish items are live: queue position/total, next-pending navigation, status-specific subtitles/empty states and banner focus management. The literal combined `Approve & next pending` single-click action is not present; the current flow requires deciding (redirect to outcome banner) then navigating, or using the `Next pending request` link on the detail page (skip current, labelled sr-only "skip deciding this one"). Adding combined batch semantics needs product/UX decisions (note handling, order, wrap/last item, returnTo). Manual keyboard verification at 390/768/1440px remains unavailable.

### Acceptance criteria
1. Queue position (`3 of 12`) shown on detail/panel aside and last-item guidance — PASS (Batch 77; `QueuePages.test.ts:378-451`).
2. Next-pending workflow — PARTIAL: `Next pending request` link/action on pending detail preserves returnTo and shows last-item guidance; combined one-click `Approve & next pending` submit action absent — DECISION NEEDED (`d-mda-106`).
3. Keyboard focus management after decision/error — PASS (Batch 121 `060f00d`: focused outcome/error banners and DecisionForm error banner; tests assert activeElement).
4. Tab-specific subtitles and empty states with CTA — PASS (Batch 15 `57d7ac9`; `emptyCopy` pending/approved/returned/rejected with distinct titles/bodies and View pending CTA).
5. `Keyboard only review works` and manual keyboard check 390/768/1440px — PARTIAL: component tests cover focus/state rendering; authenticated manual keyboard/e2e scenario NOT VERIFIED (environment limitation).
6. Targeted tests pass — PASS.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: dashboard queue UI; position/total computed backend-side in existing API; no schema change. | None |
| API / schemas / services | Change request detail (`queue_position`, `queue_total`, `next_pending_request_id`; MDA-083 backend test_g09_queue); decision endpoint unchanged | Backend returns pending position/total and next pending id for approver; decision action continues to redirect outcome context. | Combined approve-and-redirect-to-next requires contract/semantics if chosen |
| Web dashboard | `dashboard/app/(app)/queue/page.tsx:130-157,360-405` (subtitles, `emptyCopy`, error banner focus); `dashboard/app/(app)/queue/[id]/page.tsx:323-330,525-568` (pending position/aside, Next pending request link, last-item copy); `dashboard/components/DecisionForm.tsx` (decision buttons, focused error banner); `dashboard/components/QueueFocusBanner.tsx` (focused banners) | Status-specific subtitles/empty states + View pending CTA; detail shows Queue N of M and Next pending request link with returnTo; focus moves to outcome/error banners after decision/error; decision buttons are Approve/Return/Reject (no combined approve+next). | Combined Approve & next pending action semantics; manual keyboard/e2e verification |
| Mobile | — | Not affected: dashboard queue pages; Android unaffected. | None |
| Tests / contracts / docs | `dashboard/components/QueuePages.test.ts` (14), `DecisionForm.test.ts` (6); backend queue tests unchanged | Targeted this session: `npx vitest run components/QueuePages.test.ts components/DecisionForm.test.ts` -> **2 files, 20 passed**. Full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped** (no code change). | Combined-action tests blocked on decision; manual keyboard/e2e unavailable |

## Step 3. Options

1. **Accept delivered workflow polish as PARTLY; record combined Approve & next pending decision `d-mda-106` (chosen).** No new code; C1/C3/C4 live; C2 partial via Next pending request action; manual keyboard/e2e unavailable.
2. **Implement combined `Approve & next pending` now.** Requires deciding whether the button appears only for approve+readiness-clean, whether reviewer note is optional/per-request, how next pending is found after commit, ordering/returnTo/filters preservation, last-item/wrap behavior and failure recovery; open_questions in tracker confirm semantics undecided. Rejected without product decision.
3. **Focus next row after decision instead of banner.** Banner focus already delivered and tested (task 34); switching to next row requires DOM ordering/returnTo logic and adds no acceptance value; not needed.
4. **Add Playwright e2e queue keyboard spec.** Existing Playwright scope login/a11y and no authenticated queue fixture/stack in this environment; note as environment follow-up.

## Step 4. Recommend

- [x] Option 1 chosen: three of four polish items delivered with component tests; combined approve-and-next action awaits `d-mda-106`; manual keyboard check unavailable.
- [x] Buildable now: none remaining without combined-action semantics and authenticated browser environment.
- [x] Human decision needed: `d-mda-106` — whether to add literal `Approve & next pending` button vs keep current decide -> outcome banner/Next pending request link; define skip/next semantics, note handling, returnTo preservation, last-item behavior and tests if added.
- [x] Environment limitation: manual keyboard-only review 390/768/1440px and Playwright e2e not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read MDA-106 verdict, queue list/detail pages, DecisionForm, QueueFocusBanner and tests.
- Failure mode 1: claiming combined Approve & next pending exists when only Next pending request link exists — explicitly marked PARTIAL/DECISION; link text/sr-only label (`skip deciding this one`) and redirect flow verified in code; handled.
- Failure mode 2: focus management regression from task 34 — QueuePages/DecisionForm tests assert activeElement on result/error banners and pass (20 tests); handled.
- Failure mode 3: tab empty states generic — `emptyCopy` branches pending/approved/returned/rejected with distinct copy and View pending CTA; handled.
- Permissions/scope/PII unchanged (no code change; APPROVER_ROLES gate; applicant masking intact; no API change). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/queue` list and `/queue/[id]` detail reviewer workflow; no code/API change this task.
- Normal pending detail: shows Queue position and Next pending request link (returnTo preserved); last item shows guidance instead of link.
- Normal decision: Approve/Return/Reject -> outcome banner focused on redirect; DecisionForm/server error -> focused error banner and preserved note.
- Edge case: returning to pending tab shows status-specific empty copy/CTA when queue clear; invalid filters show focused error banner with Reset.
- Unauthorized: page/actions APPROVER_ROLES unchanged.
- Rollback: no code change; Batch 15/77/121 code preserved.

## Step 7. Implement and validate

- No new code this task (focus code committed in Batch 121 `060f00d`; position/next-pending in Batch 77; empty states in Batch 15 `57d7ac9`).
- Ran `cd dashboard && npx vitest run components/QueuePages.test.ts components/DecisionForm.test.ts` -> **2 files, 20 passed**.
- Same-session full suites: full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**; typecheck/lint/build pass from Batch 121.
- Acceptance: AC1 PASS, AC2 PARTIAL/DECISION, AC3 PASS, AC4 PASS, AC5 PARTIAL/NOT VERIFIED manual, AC6 PASS.
- Not run: manual keyboard-only review at 390/768/1440px, Playwright e2e queue flow, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No new code commit this task; related code commits preserved (`57d7ac9` Batch 15 empty states, Batch 77 MDA-083 position/next-pending, `060f00d` Batch 121 focus). Tracker existing commit field `57d7ac9` retained and note explains later commits.

## Step 9. Record, verify, commit

- Update only MDA-106 CSV row: status remains `Partly fixed`, batch `Batch 122`, commit `57d7ac9` preserved, append Batch 122 verification.
- Append `d-mda-106` decision entry to decisions-needed.md.
- Append Batch 122 to remediation-progress.md; ledger row 35 -> PARTLY / Batch 122 / commit `57d7ac9` / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only MDA-106 row changed.
- Commit docs; resume task 36, MDA-133, batch 123.
