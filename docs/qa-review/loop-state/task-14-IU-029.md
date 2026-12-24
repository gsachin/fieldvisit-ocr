# Task 14 — IU-029 (workbook row 30, G04, priority P2)

## Step 1. Understand

### Source evidence
- Tracker IU-029 (`Partly fixed`, Batch 65): earlier batches delivered the shared wizard guidance: 3-step indicator, required markers, Source-first focus/order, no scan autofocus, server-searchable material picker beyond 200, no silent Add line, noValidate inline validation with `aria-describedby`/error summary, pending-aware confirm dialog, irreversibility/receive-cancel copy, scoped CSS and location option labels showing kind/owner/warehouse. Remaining documented gaps: searchable location picker, sticky tablet action bar, and authenticated 390/768/1440 keyboard verification.
- Latest `review_results.jsonl` IU-029 confirms C1–C8 findings and C9 acceptance (`Keyboard-only dispatch is possible in documented order`). Recommendation items (4) searchable material picker, (6) noValidate/aria-describedby were already delivered; (5) searchable location pickers with kind/owner/warehouse and (7) sticky tablet actions remained open.

### Restated problem
The transfer wizard location selectors were native non-searchable `<select>` lists, forcing long option scans, and the Dispatch/Cancel action row was not sticky on long tablet forms. Implement searchable filtering for both location selectors while keeping existing labels/selection/error wiring, and make the action row sticky within the form on tablet/compact widths. Real browser keyboard/visual verification remains an environment limitation.

### Acceptance criteria
1. Source and destination location selectors have adjacent search inputs filtering options by code, name, kind, owner name and warehouse code/name (case-insensitive), with accessible labels/status and no cross-filtering — PASS.
2. A selected location remains selectable even when a subsequent search excludes it; no-match state reports honestly; search state and selection stay independent — PASS.
3. Source-first initial focus and Source/Destination-before-material-search order remain (search inputs follow their selects in DOM order) — PASS.
4. Location option text continues to show kind, engineer/owner and warehouse names (no regression) — PASS.
5. Dispatch/Cancel action bar is sticky inside the wizard form at tablet/compact widths (<=1100px) with background/border/safe-area padding — PASS (CSS + component class).
6. Tests, typecheck, lint, build pass; full dashboard suite has no new failures — PASS.
7. Keyboard-only dispatch in a real authenticated browser at 390/768/1440px — NOT VERIFIED (no browser session).

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: UI-only filtering of already-fetched active locations; no schema/API change. | None |
| API / schemas / services | `dashboard/app/(app)/inventory/transfers/new/page.tsx` passes active locations list (unchanged) | No backend change needed. | None |
| Web dashboard | `dashboard/components/TransferWizard.tsx` location fields; `dashboard/app/globals.css:2359` transfer styles; actions `.transfer-wizard-actions` | Implemented search inputs (`#transfer-source-search`, `#transfer-destination-search`) after each select, helper functions `locationOptionLabel`, `locationMatchesSearch`, `locationPickerOptions`, `locationSearchStatus`; sticky CSS rule at max-width 1100px. | Real browser keyboard/visual verification |
| Mobile | — | Not affected: Android not touched; web responsive CSS only. | None |
| Tests / contracts / docs | `dashboard/components/TransferWizard.test.ts` (21 tests; added location filter test + sticky CSS/form test; updated focus-order test for new search controls) | Targeted 4 files **54 passed**; full dashboard **848 passed / 1 pre-existing failure**. | Browser UAT pending |

## Step 3. Options

1. **Filter inputs paired with each native select, plus scoped sticky CSS (chosen).** Minimal change; preserves native form semantics, existing ids/error wiring, screen-reader/label behaviour; filters in memory over fetched active locations; keeps selected value. Risk: large location lists require typing; no server search needed for active locations list.
2. **Replace selects with custom combobox/popover components.** Larger rewrite with focus/ARIA risks; would break existing select ids/tests and server-form behaviour; unnecessary for filtering a loaded list. Rejected.
3. **Do nothing / documentation only.** Leaves confirmed C5/C8 gaps; rejected.

## Step 4. Recommend

- [x] Option 1 chosen: buildable now, grounded in existing wizard/location data and CSS patterns (mirrors sticky receipt actions).
- [x] Buildable now: implement searchable location filters and sticky action bar with tests.
- [x] Needs human decision: none (remaining is browser verification only).
- [x] Environment limitation: authenticated browser keyboard/visual verification at 390/768/1440px.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read requirements, trace and diff.
- Failure mode 1: filtering could drop the currently selected location causing silent value reset — `locationPickerOptions` prepends selected location when not matching query; test covers select `loc-dst` + no-match query retaining value `loc-dst`. `handled`.
- Failure mode 2: adding search inputs could break source-first focus or push material search ahead of selectors — search inputs placed after each select; initial focus effect still targets `#transfer-source`; focus-order test asserts source -> source search -> destination -> destination search -> material search. `handled`.
- Failure mode 3: sticky element could float over content or fail safe-area — sticky scope is limited to `.transfer-wizard-form .transfer-wizard-actions` at <=1100px with surface background/border and inside-form placement, matching existing receipt sticky pattern. `handled` (CSS evidence; visual browser unverified as recorded).
- Failure mode 4: search matching original label bug (query "engineer Asha") — search matches actual data fields (owner name, warehouse names/codes, kind, code, name); test uses owner name/warehouse/name/code queries. `handled`.
- Permissions/scope/PII unchanged. Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `TransferWizard` used by `/inventory/transfers/new`; no API/contract/DB consumers. CSS affects only transfer wizard actions.
- Normal case: type "asha" in destination search -> only LOC-DST (engineer Asha Rao) remains; choose it; dispatch works.
- Edge case: no matches while a selection exists -> selected option retained plus "No locations match … Selected location kept."; clearing search restores all options.
- Unauthorized: page role gates unchanged; no widening.
- Rollback: revert `TransferWizard.tsx`, `TransferWizard.test.ts`, `globals.css` commit `bd51cc8`.

## Step 7. Implement and validate

- Test first: added location-filter and sticky-action tests; ran `npx vitest run components/TransferWizard.test.ts` and confirmed failure before implementation (missing inputs/CSS).
- Implementation: helper functions + two location search states/inputs/status; sticky CSS rule.
- Validation:
  - `npx vitest run components/TransferWizard.test.ts` -> **21 passed**.
  - `npx vitest run components/TransferWizard.test.ts components/TransferNewPage.test.ts components/TransfersPages.test.ts lib/transfers.test.ts` -> **4 files, 54 passed**.
  - `npm run typecheck`, `npm run lint`, `npm run build` -> pass.
  - Full dashboard `npm run test` -> **848 passed, 1 failed** (`app/(app)/admin/models/actions.test.ts::updates one model and returns <Name> updated.`, the pre-existing baseline failure; no new failure). Required full run on i+1=15 divisible by 5.
- Acceptance: AC1 PASS, AC2 PASS, AC3 PASS, AC4 PASS, AC5 PASS (CSS/jsdom), AC6 PASS, AC7 NOT VERIFIED (authenticated browser/keyboard 390/768/1440px not run).

## Step 8. Commit the code

- Commit 1 `bd51cc8`: `fix(qa): IU-029 searchable location pickers and sticky transfer actions (batch 101)` — `dashboard/components/TransferWizard.tsx`, `dashboard/components/TransferWizard.test.ts`, `dashboard/app/globals.css`.

## Step 9. Record, verify, commit

- Update only IU-029 CSV row: status `Partly fixed`, batch `Batch 101`, commit `bd51cc8`, append Batch 101 implementation/verification and remaining browser limitation to existing note.
- No new decision entry (no product policy pending).
- Append Batch 101 to `remediation-progress.md`; ledger row 14 -> PARTLY / Batch 101 / commit `bd51cc8` / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only IU-029 row changed.
- Commit docs; resume task 15, IU-030, batch 102.
