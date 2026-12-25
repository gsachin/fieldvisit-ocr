# Task 69 — RM-055 (workbook row 524, G08, priority P2)

## Step 1. Understand

### Source evidence
- Tracker RM-055 (`Partly fixed`, Batch 70): existing centres semantic table/data-label mobile CSS and narrow shell tests verified (`CentresNarrowLayout` 2 tests); restored report/commercial CSS shell; authenticated 390px/axe/keyboard browser verification remains blocked.
- Latest `review_results.jsonl` RM-055 overall `Confirmed`:
  - C1 at 390px centres page 514px wide due shared nav-shell overflow from non-wrapping `.nav` row (mobile `.nav` now wraps in CSS; runtime width unmeasured).
  - C2 centres table not fluid on mobile: `.table-head`/`.table-row` min-width 760px fixed grid inside ~474px wrapper with internal horizontal scroll (now semantic responsive table/cards CSS + CentresNarrowLayout tests).
  - C3 accessibility: table header row aria-hidden and rows single Link concatenating values without table semantics/labels (now semantic `<table>`/`th scope=col`/data-label cells/no aria-hidden headings delivered).
  - C4 `No overflow at 390px` unmet; consolidator note.
- Live: centres directory uses semantic table with column headers and labelled cells, data-label mobile stacked-card CSS (`CentresNarrowLayout.test.ts` 2 tests), 44px/scroll hints; shell mobile `.nav` flex-wrap rules; authenticated browser/axe/keyboard checks unavailable.

### Restated problem
Centre directory semantic table, mobile data-label layout and shell nav wrapping CSS are delivered/tested; real authenticated 390/768/1440px measurements, axe scan and keyboard traversal remain blocked on missing authenticated browser/accounts/AT. No product/design decision remains for RM-055 beyond environment verification (shared E2E prerequisites tracked `d-mda-325`).

### Acceptance criteria
1. No horizontal overflow at 390px shell/centres — static CSS shell `.nav` wraps + centres semantic table responsive data-label rules live; authenticated browser 390 scrollWidth measurement NOT VERIFIED/BLOCKED.
2. Centres table fluid on mobile — PASS CSS/component: semantic table with data-label cells/card layout and narrow-layout test; real widths NOT VERIFIED.
3. Accessibility semantics — PASS: real `<table>`/`<th scope=col>` headers and labelled cells (no aria-hidden header row), 44px controls/links; axe/keyboard runtime NOT VERIFIED.
4. Browser/axe/keyboard verification — NOT VERIFIED/BLOCKED (`d-mda-325`/`d-mda-179`).

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: UI/a11y verification; no schema/API change. | None |
| API / schemas / services | — | Not affected. | None |
| Web dashboard | `dashboard/app/(app)/centres/page.tsx` semantic table headers/cells; `dashboard/app/globals.css` mobile `.nav` wrap and centres responsive/data-label rules; `components/CentresNarrowLayout.test.ts` (2), `CentresPage.test.ts` (7) | Semantic accessible table/mobile card CSS and shell wrap live; no runtime measurements. | Authenticated 390/768/1440 scrollWidth/axe/keyboard checks |
| Mobile | — | Android unaffected. | None |
| Tests / contracts / docs | `CentresNarrowLayout.test.ts` (2), `CentresPage.test.ts` (7), `CentresPage.test.ts` role/disclosure tests | Targeted this session: CentresPage/centres-list **2 files, 12 passed**; CentresNarrowLayout/CentresPage **2 files, 9 passed** after disclosure/link fix; full dashboard **856 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped** (no code change). | Browser/axe/keyboard blocked |

## Step 3. Options

1. **Accept semantic table/mobile CSS/narrow-layout tests as PARTLY; record browser/axe/keyboard verification blocked under `d-mda-325` (chosen).** No code change/new decision.
2. **Add authenticated Playwright centres viewport/axe/keyboard spec now.** Requires auth fixtures/accounts/browser stack and axe dependency; blocked, not rejected.
3. **Add more jsdom height/width tests now.** jsdom cannot compute real layout/scrollWidth/axe; no reliable substitute.
4. **Mark Fixed from CSS/tests alone.** Overclaims `No overflow at 390px` runtime acceptance; rejected.

## Step 4. Recommend

- [x] Option 1 chosen: semantic table/mobile CSS/narrow tests verified; authenticated viewport/axe/keyboard checks remain environment-blocked.
- [x] Buildable now: none remaining without authenticated browser/AT environment.
- [x] QA action needed: `d-mda-325`/`d-mda-179` authenticated fixtures plus 390/768/1440 centres scrollWidth/axe/keyboard verification; no new decision entry.
- [x] Environment limitation: authenticated browser 390/768/1440px, axe, keyboard traversal, PostgreSQL runtime, Android device not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read RM-055 verdict, centres page table markup, CentresNarrowLayout tests and shell CSS.
- Failure mode 1: claiming 390px measured — explicitly NOT VERIFIED/BLOCKED; handled.
- Failure mode 2: screen-reader semantics still missing — verified semantic table headers/cells/data-labels and test; handled.
- Failure mode 3: duplicate decision — shared E2E prerequisites tracked `d-mda-325`/`d-mda-179`; no new entry; handled.
- Permissions/scope/PII unchanged (no code change). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/centres` responsive/accessibility behaviour; no code change.
- Normal case: semantic table headers announce columns; data-label CSS stacks cards on narrow screens; shell nav wraps.
- Edge case: real browser scrollWidth/axe/keyboard not measured; no false claim.
- Unauthorized: role gate unchanged.
- Rollback: no code change.

## Step 7: Implement and validate

- No code change.
- Same-session targeted centres tests: **CentresPage + centres-list 2 files, 12 passed**; **CentresNarrowLayout + CentresPage 2 files, 9 passed**; full dashboard **856 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**.
- Acceptance: AC1 static CSS PASS / browser NOT VERIFIED, AC2 CSS/tests PASS / runtime NOT VERIFIED, AC3 PASS semantics / axe,keyboard NOT VERIFIED, AC4 NOT VERIFIED/BLOCKED.
- Not run: authenticated browser 390/768/1440px scrollWidth/axe/keyboard checks, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only RM-055 CSV row: status remains `Partly fixed`, batch `Batch 156`, commit unchanged blank, append Batch 156 verification.
- No new decision entry: shared E2E prerequisites `d-mda-325`/`d-mda-179`.
- Append Batch 156 to remediation-progress.md; ledger row 69 -> PARTLY / Batch 156 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only RM-055 row changed.
- Commit docs; resume task 70, RM-056, batch 157.
