# Task 53 — MDA-316 (workbook row 460, G01, priority P2)

## Step 1. Understand

### Source evidence
- Tracker MDA-316 (`Partly fixed`, Batch 73): page heading metadata template exists and nav alignment reduces mismatch; replacing duplicated `/inventory` header links with concise actions/shared tabs and per-page metadata exports remains open plus browser checks.
- Latest `review_results.jsonl` MDA-316 overall `Confirmed`:
  - C1 `/inventory` header meta stacked 7-8 nav links + Record stock movement button vertically, duplicating 4 nav links (Materials/Receipts/Transfers/Cycle counts) and adding Locations/Holds/Projection health/pending anchor.
  - C2 every route browser title `Anita Operations` because root layout default/template exists but no page exports metadata/generateMetadata.
  - C3 no `loading.tsx` or `error.tsx` under `app/(app)`.
  - C4 `/audit` hydration #418 already tracked MDA-306.
  - C5 `Unique titles` acceptance unmet; priority note.
- Live before this batch: root `app/layout.tsx` metadata default `Anita Operations` + template `%s · Anita Operations`; zero page metadata exports; no app shell loading/error boundaries; inventory PageHeader still lists duplicate links.

### Restated problem
Per-page browser titles and app-shell route boundaries were missing: every route displayed `Anita Operations` and had no loading/error UI. This batch adds unique `metadata` exports to all 41 page routes plus `app/(app)/loading.tsx` and `error.tsx`, with a filesystem regression test. The `/inventory` duplicated header-link layout remains to be redesigned with shell/nav grouping decisions (MDA-309/310) and browser height verification.

### Acceptance criteria
1. `/inventory` header duplicate links replaced with concise actions/shared tabs — DECISION NEEDED (`d-mda-316`; header still shows Material/Receipts/Transfers/Cycle counts/Locations/Holds/Projection health links; redesign tied to shell/nav grouping MDA-309/MDA-310).
2. Every page route exports unique browser title using root template — PASS this batch `b788d81`: metadata title added to all 41 `page.tsx` routes (Home, Inventory, Centre approvals, Reports, etc., unique values; template renders `Title · Anita Operations`); regression test asserts every page exports title and all titles unique.
3. `loading.tsx` and `error.tsx` exist under `app/(app)` — PASS this batch `b788d81`: loading status banner and client error boundary with Try again reset; regression test asserts files exist; build passes.
4. `/audit` #418 risk — tracked MDA-306 (not part of this batch).
5. Tests/typecheck/lint/build pass — PASS (metadata test 2 passed; full dashboard 855 passed/1 pre-existing; typecheck/lint/build pass); browser visual checks NOT VERIFIED.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: metadata/route boundary UI only; no schema/API change. | None |
| API / schemas / services | — | Not affected. | None |
| Web dashboard | `dashboard/app/layout.tsx` metadata template; all 41 `app/**/page.tsx` now export `metadata = { title: "..." }`; new `dashboard/app/(app)/loading.tsx` status banner, `app/(app)/error.tsx` client error boundary with reset; `inventory/page.tsx:350-390` PageHeader meta still lists duplicate links | Unique titles and shell loading/error boundaries live; inventory header still has duplicated nav links/actions. | Inventory header action/tabs redesign decision; browser header height/visual check |
| Mobile | — | Android unaffected. | None |
| Tests / contracts / docs | New `dashboard/infrastructure/page-metadata.test.ts` (2 tests scanning all pages for unique metadata and loading/error files); full dashboard 855 passed/1 pre-existing; full backend 632/3 skipped | Targeted metadata tests pass after implementation (pre-fix both failed); build/typecheck/lint pass. | Browser/visual checks unavailable |

## Step 3. Options

1. **Add unique page metadata + app-shell loading/error boundaries now; park inventory header link consolidation in `d-mda-316` (chosen).** Clear LLD requirement, mechanical safe changes, regression-tested.
2. **Redesign `/inventory` header now.** Requires deciding which links move to shared tabs/nav group (MDA-309/MDA-310), primary actions vs pending anchor, responsive layout and visual review across roles; product/UX decision needed.
3. **Use dynamic `generateMetadata` titles per detail id.** Static route titles are unique per route and sufficient for browser titles; dynamic detail names could be added later if desired but requires API lookups/fallbacks.
4. **Do nothing.** Leaves every route titled `Anita Operations` and no loading/error boundaries; rejected because buildable.

## Step 4. Recommend

- [x] Option 1 chosen: unique titles and loading/error boundaries delivered/tested; inventory header link consolidation remains design decision.
- [x] Buildable now: metadata + boundaries done this batch; no other buildable item without header/nav design.
- [x] Human decision needed: `d-mda-316` — inventory PageHeader action/tab layout (which links remain vs move to nav/tabs, primary button/pending anchor placement, role visibility) and header-height visual verification.
- [x] Environment limitation: authenticated browser 390/768/1440px header height/title visual verification not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read MDA-316 verdict, root layout template, inventory header, page files; wrote regression test before implementation (both tests failed: titles size mismatch and missing boundaries).
- Failure mode 1: duplicate titles/colliding titles — test asserts unique non-empty title for every page file and count matches; 41 unique titles passed.
- Failure mode 2: metadata inserted inside imports/comments breaking build — typecheck/lint/build pass; metadata test and full suite pass.
- Failure mode 3: error boundary logs/exposes raw error — component renders generic copy and Try again button, ignores error details; loading is polite status; handled.
- Permissions/scope/PII unchanged (no API/role changes; titles generic no data). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: all dashboard routes' browser title, loading transitions and error boundary; backend unchanged.
- Normal case: each route shows `<Route title> · Anita Operations`; navigation shows polite loading banner while segment loads; thrown route error shows generic alert + Try again reset.
- Edge case: root page/login/no-access titles unique; dynamic detail routes have static generic titles (Centre detail, Ticket detail, etc.) rather than entity names; acceptable pending dynamic title decision.
- Unauthorized: route guards unchanged.
- Rollback: revert `b788d81` (page metadata additions/loading/error/test); no data/migration impact.

## Step 7. Implement and validate

- Test-first: created `dashboard/infrastructure/page-metadata.test.ts`; ran `npx vitest run infrastructure/page-metadata.test.ts` -> **2 failed** before implementation.
- Added `metadata` title exports to all 41 page routes; added `app/(app)/loading.tsx` and `error.tsx`.
- Re-ran metadata test -> **2 passed**.
- Full dashboard -> **855 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only). `npm run typecheck`, `npm run lint`, `npm run build` pass.
- Backend unchanged; same-session full backend baseline **632 passed, 3 skipped**.
- Acceptance: AC1 DECISION, AC2 PASS, AC3 PASS, AC4 tracked MDA-306, AC5 PASS tests/build / browser NOT VERIFIED.
- Not run: authenticated browser 390/768/1440px header height/title/loading/error visual checks, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- Code commit `b788d81`: `fix(qa): MDA-316 unique page titles and route boundaries (batch 140)` — 44 files (41 page metadata exports, `loading.tsx`, `error.tsx`, `page-metadata.test.ts`).

## Step 9. Record, verify, commit

- Update only MDA-316 CSV row: status remains `Partly fixed`, batch `Batch 140`, commit `b788d81`, append Batch 140 verification.
- Append `d-mda-316` decision entry to decisions-needed.md.
- Append Batch 140 to remediation-progress.md; ledger row 53 -> PARTLY / Batch 140 / commit `b788d81` / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only MDA-316 row changed.
- Commit docs; resume task 54, MDA-317, batch 141.
