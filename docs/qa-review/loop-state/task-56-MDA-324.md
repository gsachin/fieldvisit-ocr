# Task 56 — MDA-324 (workbook row 468, G01, priority P2)

## Step 1. Understand

### Source evidence
- Tracker MDA-324 (`Partly fixed`, Batch 73): nav grouping/alignment and shell polish done; shared InventoryTabs/SubNav across inventory pages and per-page metadata titles remain open; browser checks pending.
- Latest `review_results.jsonl` MDA-324 overall `Confirmed`:
  - C1 no shared Inventory sub-nav/tab layout across `/inventory/*` pages; `/inventory` stacks links+button in header meta and other pages use ad hoc links.
  - C2 per-page `metadata.title` absent (root template only).
  - C3 no `loading.tsx`/`error.tsx` under `app/(app)`.
  - C4 `/audit` hydration #418 risk from `formatDateTime` client formatting without explicit timeZone (MDA-306).
  - C5 `Pass` acceptance unmet; consolidator priority note.
- Live since: Batch 140 (`b788d81`, task 53) added unique metadata exports to all 41 page routes and app-shell `loading.tsx`/`error.tsx` boundaries with regression test; MDA-306 Batch 35 fixed `formatDateTime` to explicit `timeZone: "Asia/Kolkata"` (format tests); inventory shared sub-nav/header consolidation remains open under `d-mda-316` (task 53 decision) and `d-mda-311`.

### Restated problem
Per-page browser titles, route loading/error boundaries and IST-explicit timestamp formatting are delivered/tested. The remaining recommendation item is a shared InventoryTabs/SubNav component simplifying `/inventory` header links across inventory sub-pages, which overlaps the inventory header consolidation decision `d-mda-316`; design/tab grouping depends on shell nav decisions, and browser visual/keyboard checks remain unavailable.

### Acceptance criteria
1. Shared InventoryTabs/SubNav across `/inventory/*` pages replacing stacked header links — DECISION NEEDED/OPEN under `d-mda-316` (no shared component/layout yet; header still lists sub-page links; coordinate MDA-309/310/316).
2. Per-page `metadata.title` for every route — PASS (Batch 140 `b788d81`; 41 unique titles consumed by root template; `page-metadata.test.ts` 2 passed).
3. `loading.tsx` and `error.tsx` under `app/(app)` — PASS (Batch 140 `b788d81`; regression test 2 passed; build passes).
4. `/audit` hydration #418 risk — ADDRESSED in MDA-306 Batch 35: `formatDateTime` pins `timeZone: "Asia/Kolkata"`; `lib/format.test.ts` 5 passed; runtime browser reproduction not run.
5. Tests/build — PASS (targeted metadata+format 2 files 7 passed; full dashboard 855 passed/1 pre-existing; typecheck/lint/build passed in Batch 140); browser visual/keyboard NOT VERIFIED.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: shell/UI verification; no schema/API change. | None |
| API / schemas / services | — | Not affected. | None |
| Web dashboard | `dashboard/app/layout.tsx` template; all `app/**/page.tsx` metadata exports (Batch 140); `app/(app)/loading.tsx`, `error.tsx`; `dashboard/lib/format.ts` `formatDateTime` with `timeZone: "Asia/Kolkata"`; inventory pages still have ad hoc header links (`inventory/page.tsx` PageHeader meta links, other inventory pages local links/back buttons) | Titles, boundaries, IST formatting live; no shared InventoryTabs component/layout. | Shared inventory tabs/header consolidation design (`d-mda-316`); browser checks |
| Mobile | — | Android unaffected. | None |
| Tests / contracts / docs | `infrastructure/page-metadata.test.ts` (2), `lib/format.test.ts` (5) | Targeted this session: **2 files, 7 passed**; full dashboard 855 passed/1 pre-existing; full backend 632 passed/3 skipped (no code change). | Inventory subnav tests blocked on design; browser/e2e unavailable |

## Step 3. Options

1. **Accept metadata/boundaries/IST fixes as delivered and keep shared inventory sub-nav open under `d-mda-316` (chosen).** No code change/new decision.
2. **Implement shared InventoryTabs/layout now.** Requires choosing tabs vs grouped nav vs dropdown, placement relative to PageHeader, role visibility (all inventory pages require INVENTORY_ROLES), mobile overflow behavior, removal of header links and visual/keyboard review; design decision `d-mda-316`. Rejected without decision.
3. **Add tabs only on `/inventory` overview linking to subpages.** Partially addresses discoverability but leaves ad hoc links elsewhere and duplicates nav; not shared sub-nav; no design decision.
4. **Add dynamic detail titles.** Already unique static titles; optional enhancement, not required.

## Step 4. Recommend

- [x] Option 1 chosen: titles, route boundaries and audit timestamp formatting verified; shared inventory sub-nav awaits `d-mda-316` header/nav design.
- [x] Buildable now: none remaining without tab/header design decision.
- [x] Human decision needed: `d-mda-316` (existing) — shared InventoryTabs/SubNav structure/placement and inventory header link consolidation; coordinate `d-mda-311`/MDA-309/310.
- [x] Environment limitation: authenticated browser 390/768/1440px visual/keyboard/hydration runtime verification not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read MDA-324 verdict, metadata files, format helper, inventory headers and tests.
- Failure mode 1: claiming shared InventoryTabs delivered — absent; explicitly OPEN/DECISION linked to `d-mda-316`; handled.
- Failure mode 2: metadata/boundaries missing — confirmed files/export test and build from Batch 140; targeted tests pass; handled.
- Failure mode 3: audit hydration risk still open — `formatDateTime` now explicit Asia/Kolkata; format tests pass; runtime browser reproduction caveat noted; handled.
- Permissions/scope/PII unchanged (no code change). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: all routes' browser title/loading/error boundaries; audit timestamp rendering; inventory sub-page navigation; no change this task.
- Normal case: each route shows unique title; loading/error boundaries render; audit times use fixed IST on server/client reducing #418 mismatch.
- Edge case: inventory navigation still relies on header/sub-page inline links; mobile tab design pending.
- Unauthorized: role gates unchanged.
- Rollback: no code change.

## Step 7: Implement and validate

- No code change (metadata/boundaries delivered Batch 140; verification only).
- Ran dashboard `npx vitest run infrastructure/page-metadata.test.ts lib/format.test.ts` -> **2 files, 7 passed**.
- Same-session full suites: full dashboard **855 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**.
- Acceptance: AC1 DECISION/OPEN, AC2 PASS, AC3 PASS, AC4 ADDRESSED tests / runtime not reproduced, AC5 tests PASS / browser NOT VERIFIED.
- Not run: authenticated browser 390/768/1440px visual/keyboard and audit hydration runtime checks, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No new code commit: metadata/boundaries already committed in Batch 140 `b788d81`; tracker commit field left unchanged (blank) for this verification.

## Step 9. Record, verify, commit

- Update only MDA-324 CSV row: status remains `Partly fixed`, batch `Batch 143`, commit unchanged blank, append Batch 143 verification.
- No new decision entry: `d-mda-316` covers shared inventory header/tabs; metadata/boundaries delivered Batch 140.
- Append Batch 143 to remediation-progress.md; ledger row 56 -> PARTLY / Batch 143 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only MDA-324 row changed.
- Commit docs; resume task 57, MDA-325, batch 144.
