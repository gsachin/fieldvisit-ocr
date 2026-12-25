# Task 51 — MDA-298 (workbook row 442, G10, priority P2)

## Step 1. Understand

### Source evidence
- Tracker MDA-298 (`Partly fixed`, Batch 74): G10 review CSS restored from pre-20d93f6 globals plus equipment-review-card decision-form styles and search/tab controls; remaining generic `.decision-form` responsive grid, duplicate empty-state heading cleanup and authenticated 390/768/1440 scrollWidth/keyboard verification.
- Latest `review_results.jsonl` MDA-298 overall `Partly confirmed`:
  - C1 `.decision-form` no CSS rule; fields stack full-width vertically.
  - C2 review queue search input ~216px with truncated placeholder (no `.search`/width styling).
  - C3 empty-state headings duplicated: Panel title `Nothing to review` plus EmptyState title `The queue is clear`/`No pending equipment matches`.
  - C4 at 390px page reported ~1146px because shell nav overflows (static CSS non-wrapping mobile nav; runtime width blocked without browser).
  - C5 `390px passes` unmet; no component/e2e/manual viewport tests.
  - C6 priority/shell overlap note.
- Live: review toolbar `.equipment-review-toolbar .field` uses `flex: 1 1 320px; max-width: 520px` with queue-toolbar wrapping; `.equipment-review-tabs a` 44px; review workspace responsive grid; mobile shell `.nav` now `flex-wrap: wrap` in globals; equipment-review-card decision-form styling exists; empty heading duplicate still present until fixed this batch.

### Restated problem
Review layout/mobile issues largely addressed in CSS (search width/placeholder, tab/toolbar wrapping, mobile nav wrap, equipment-review card styles), and duplicate empty-state heading removed this batch. Remaining: decide whether generic `.decision-form` should get a responsive multi-column grid across all forms (models/reports/other decision forms) and real authenticated 390/768/1440 scrollWidth/keyboard measurement remains blocked without browser.

### Acceptance criteria
1. Review `.decision-form` styling — PARTIAL: `.equipment-review-card .decision-form` margin/padding styles live; generic responsive multi-column `.decision-form` grid absent (fields stack) — DECISION NEEDED (`d-mda-298`; shared across forms).
2. Review queue search readable/responsive — PASS CSS: `.equipment-review-toolbar .field` flex 1 1 320px max 520px with wrapping queue-toolbar; placeholder/label/clear search tests pass; exact browser width NOT VERIFIED.
3. Empty-state duplicate heading removed — PASS this batch `2c8b772`: removed Panel `title="Nothing to review"` so EmptyState title (`The queue is clear`/`No pending equipment matches`/`No approved equipment yet`) is sole heading; test asserts no `.panel-title` in empty state.
4. Mobile shell overflow — static CSS now wraps `.nav` at <=860px (`globals.css` mobile rules); real 390px scrollWidth measurement NOT VERIFIED/BLOCKED (no authenticated browser).
5. Component tests — PASS (EquipmentReviewPage 9, ModelReviewForm 11, review actions 6, EquipmentHistoryPage 4 -> targeted 4 files 30 passed); viewport/e2e tests NOT VERIFIED.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: CSS/markup cleanup only; no schema/API change. | None |
| API / schemas / services | — | Not affected. | None |
| Web dashboard | `dashboard/app/(app)/equipment/review/page.tsx:262-283` (empty Panel no title + EmptyState); `dashboard/app/globals.css`: equipment review controls/tabs/toolbar/workspace ~4975-5320, equipment-review-card .decision-form ~4222, mobile `.nav` flex-wrap ~1712/3059, overflow rules; `dashboard/components/ModelReviewForm.tsx` | Search/tab/toolbar/workpace responsive CSS, 44px targets, card decision-form spacing, mobile nav wrapping and single empty-state heading live. | Generic `.decision-form` grid across other forms decision; real browser width/keyboard measurements |
| Mobile | — | Android unaffected; dashboard responsive web only. | Real browser measurement unavailable |
| Tests / contracts / docs | `dashboard/components/EquipmentReviewPage.test.ts` (9), `ModelReviewForm.test.ts` (11), `equipment/review/actions.test.ts` (6), `EquipmentHistoryPage.test.ts` (4) | Targeted this session: **4 files, 30 passed** (pre-fix heading assertion failed then passed). Full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); typecheck/lint/build pass. Backend unchanged 632/3 skipped. | Viewport/e2e tests blocked on browser environment |

## Step 3. Options

1. **Remove duplicate empty-state heading now; keep generic decision-form layout decision and browser measurements parked in `d-mda-298` (chosen).** Test-first minimal markup fix; no API/permission change.
2. **Add generic `.decision-form` responsive multi-column grid now.** Shared by TicketDecisionForm/MaterialDecisionForm/ModelReviewForm/DecisionForm/TransferWizard; could alter layouts/borders across many flows and needs visual/design approval; decision needed.
3. **Check CSS via jsdom/static tests only.** Cannot verify real scrollWidth/visual layout at 390/768/1440; browser verification required.
4. **Mark fixed statically.** Disallowed because exact 390px width/keyboard not measured; rejected.

## Step 4. Recommend

- [x] Option 1 chosen: duplicate heading fixed; review search/toolbar CSS verified statically; generic decision-form grid + browser measurements await decision/environment.
- [x] Buildable now: duplicate heading cleanup done; no other safe generic layout change without design.
- [x] Human decision needed: `d-mda-298` generic `.decision-form` responsive grid scope/breakpoints across shared forms; verify mobile shell `.nav` wrap visually.
- [x] Environment limitation: authenticated browser 390/768/1440px scrollWidth/keyboard measurement unavailable.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read MDA-298 verdict, review page empty section, CSS rules and tests.
- Failure mode 1: removing Panel title breaks empty panel styling/accessibility — Panel renders section/panel-body without heading, EmptyState provides single clear heading + action; test asserts no `.panel-title` and title text present; handled.
- Failure mode 2: claiming mobile 390px passes without measurement — static CSS wrap verified but browser width explicitly NOT VERIFIED/BLOCKED; handled.
- Failure mode 3: generic decision-form grid needed but omitted falsely marked done — kept PARTIAL/DECISION; handled.
- Permissions/scope/PII unchanged (markup-only; role gates unchanged). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/equipment/review` empty states only; no API change.
- Normal empty pending tab: shows single EmptyState heading `The queue is clear` with body/actions; filtered no-match shows `No pending equipment matches` + Clear search; reviewed tabs status-specific copy + View pending queue.
- Edge case: panel no heading but same container; no visual duplicate text; works for all tabs.
- Unauthorized: page gate MODEL_REVIEW_ROLES unchanged.
- Rollback: revert `2c8b772` (page + test assertion); no data impact.

## Step 7. Implement and validate

- Test-first: added `expect(container.querySelector(".panel-title")).toBeNull()` to EquipmentReviewPage empty-state test; ran `npx vitest run components/EquipmentReviewPage.test.ts` -> **1 failed, 8 passed**.
- Removed `title="Nothing to review"` from empty Panel in review page.
- Ran targeted `npx vitest run components/EquipmentReviewPage.test.ts components/ModelReviewForm.test.ts "app/(app)/equipment/review/actions.test.ts" components/EquipmentHistoryPage.test.ts` -> **4 files, 30 passed**.
- Full dashboard -> **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only). `npm run typecheck`, `npm run lint`, `npm run build` pass.
- Backend unchanged; same-session full backend baseline **632 passed, 3 skipped**.
- Acceptance: AC1 PARTIAL/DECISION, AC2 PASS CSS / browser NOT VERIFIED, AC3 PASS, AC4 static CSS fix / browser NOT VERIFIED, AC5 PASS tests / viewport NOT VERIFIED.
- Not run: authenticated browser 390/768/1440px scrollWidth/keyboard/visual checks, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- Code commit `2c8b772`: `fix(qa): MDA-298 remove duplicate review empty heading (batch 138)` — 2 files (`equipment/review/page.tsx`, `EquipmentReviewPage.test.ts`).

## Step 9. Record, verify, commit

- Update only MDA-298 CSV row: status remains `Partly fixed`, batch `Batch 138`, commit `2c8b772`, append Batch 138 verification.
- Append `d-mda-298` decision entry to decisions-needed.md.
- Append Batch 138 to remediation-progress.md; ledger row 51 -> PARTLY / Batch 138 / commit `2c8b772` / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only MDA-298 row changed.
- Commit docs; resume task 52, MDA-312, batch 139.
