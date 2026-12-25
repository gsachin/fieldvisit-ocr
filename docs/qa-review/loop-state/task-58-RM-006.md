# Task 58 — RM-006 (workbook row 475, G09, priority P2)

## Step 1. Understand

### Source evidence
- Tracker RM-006 (`Partly fixed`, Batch 73): G09 queue CSS block restored from pre-20d93f6 globals and shell responsive/focus improvements applied; queue rows already include `<time dateTime>/title`, relative age/age cue and status/kind/requester facts; converting div rows to semantic table/list, sort toggle verification (oldest-first exists) and authenticated 390/768/1440 keyboard overflow checks remain.
- Latest `review_results.jsonl` RM-006 overall `Confirmed`:
  - C1 at 390px reporting manager six nav links overflowed horizontally (mobile `.nav` now wraps inside sidebar strip via CSS).
  - C2 queue rows are anchor links with `aria-hidden` column headers and no semantic row/table labels.
  - C3 queue ages relative-only without absolute date/time text or hover title (now `<time dateTime title={utcTimestampTitle}>` with relative age + >48h cue; decided rows display full date).
  - C4 no sort/oldest-first option (now pending oldest-first default + Oldest/Newest toggle).
  - C5 `No scroll at 390px` acceptance unmet; browser measurement blocked.
- Related decisions: `d-mda-316` inventory/header consolidation, `d-mda-317` row CTA, `d-mda-311` overview/landing, MDA-308/315/318 shell a11y.

### Restated problem
Queue sort/oldest-first, time elements/UTC titles/age cue and mobile `.nav` wrapping are live; queue rows still use non-semantic link+span layout with `aria-hidden` column header and no per-row labelled accessible name/semantic table/list. Real 390px scrollWidth/keyboard measurement unavailable; converting rows to semantic table/list and labelled row links needs markup/a11y pattern decision/implementation.

### Acceptance criteria
1. No horizontal scroll at 390px shell/queue — static CSS: mobile `.nav` flex-wrap + min-width/max-width guards live; authenticated browser 390/768/1440 scrollWidth measurement NOT VERIFIED/BLOCKED.
2. Queue semantic table/list and accessible row labels — PARTIAL/DECISION: rows remain Link.queue-row with spans and `aria-hidden` `.queue-head`; open semantic pattern (`role=table` + row headers vs `ul/li` list cards vs aria-label per row) needs markup/a11y design (`d-rm-006`).
3. Queue ages use `<time dateTime>` with hover/UTC title and relative age/cue; decided rows show absolute date — PASS.
4. Queue oldest-first default for pending, Oldest/Newest toggle, kind filter/search — PASS.
5. Component tests — PASS (QueuePages 14, DecisionForm 6 -> targeted 20 passed earlier; same-session full 855/1); browser/e2e NOT VERIFIED.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: markup/a11y verification; no schema/API change. | None |
| API / schemas / services | Change-request list order/kind/q/counts support | Queue filters/sort work; backend unchanged. | None |
| Web dashboard | `dashboard/app/(app)/queue/page.tsx:256-390` tabs/search/kind/order/chips; `:400` `.queue-head aria-hidden`; `:419-504` row Link/spans/`time`; `globals.css` mobile `.nav` wrap rules (~mobile media blocks) | Filters/sort/time semantics/mobile wrap live; rows lack semantic table/list labels/accessible per-row name. | Semantic row/list pattern decision `d-rm-006`; browser 390 scrollWidth/keyboard checks |
| Mobile | — | Android unaffected. | Real browser measurement unavailable |
| Tests / contracts / docs | `QueuePages.test.ts` (14), `DecisionForm.test.ts` (6) | Targeted same-session **2 files, 20 passed**; full dashboard 855 passed/1 pre-existing; full backend 632 passed/3 skipped (no code change). | Semantic row tests blocked on decision; browser/e2e unavailable |

## Step 3. Options

1. **Accept sort/time/mobile-wrap fixes as PARTLY; record semantic queue row/list pattern in `d-rm-006` (chosen).** No code change.
2. **Convert queue rows to semantic table now.** Requires grid/table responsive design (390px cards), column header semantics, row link names, CSS changes across G09 queue and accessibility/browser verification; design decision.
3. **Use `role=list`/`listitem` + labelled Link aria-label summarizing fields.** Lower-risk semantics but changes screen-reader reading and needs design/content decisions on label wording; coordinate `d-mda-317` row CTA.
4. **Ignore semantic issue.** Leaves C2/acceptance incomplete; rejected if product expects table/list semantics.

## Step 4. Recommend

- [x] Option 1 chosen: oldest-first/order/kind/search/time titles/age cue/mobile nav wrap verified; semantic row pattern awaits `d-rm-006` decision/implementation.
- [x] Buildable now: none remaining without a11y/markup pattern decision.
- [x] Human decision needed: `d-rm-006` — semantic queue pattern (role=table + row headers vs description list vs aria-label on row Link), explicit CTA coordination `d-mda-317`, and authenticated 390/768/1440 scrollWidth/keyboard verification.
- [x] Environment limitation: authenticated browser 390/768/1440 width/focus checks, PostgreSQL runtime, Android device not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read RM-006 verdict, queue page rows/header/time markup, mobile nav CSS and tests.
- Failure mode 1: claiming no scroll at 390 measured — only static CSS verified; explicitly NOT VERIFIED/BLOCKED; handled.
- Failure mode 2: claiming semantic table delivered — queue-head still aria-hidden/div rows; marked PARTIAL/DECISION; handled.
- Failure mode 3: time/sort not actually present — verified `<time dateTime title>`/relative age/cue and oldest-first order toggle/filter tests; handled.
- Permissions/scope/PII unchanged (no code change; APPROVER_ROLES queue gate). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/queue` list markup/mobile layout; no code change.
- Normal case: pending queue oldest-first with age cue; toggle newest/oldest and filters; mobile nav wraps rather than single row overflow.
- Edge case: screen reader hears concatenated row spans but column labels aria-hidden; semantic fix pending decision.
- Unauthorized: queue gate unchanged.
- Rollback: no code change.

## Step 7: Implement and validate

- No code change.
- Same-session targeted `npx vitest run components/QueuePages.test.ts components/DecisionForm.test.ts` -> **2 files, 20 passed** (after Batch 140 metadata; no queue logic change).
- Same-session full suites: full dashboard **855 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**.
- Acceptance: AC1 static CSS PASS / browser NOT VERIFIED, AC2 PARTIAL/DECISION, AC3 PASS, AC4 PASS, AC5 PASS tests / browser NOT VERIFIED.
- Not run: authenticated browser 390/768/1440 scrollWidth/keyboard checks, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only RM-006 CSV row: status remains `Partly fixed`, batch `Batch 145`, commit unchanged blank, append Batch 145 verification.
- Append `d-rm-006` decision entry to decisions-needed.md.
- Append Batch 145 to remediation-progress.md; ledger row 58 -> PARTLY / Batch 145 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only RM-006 row changed.
- Commit docs; resume task 59, RM-014, batch 146.
