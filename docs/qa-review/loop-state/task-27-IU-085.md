# Task 27 — IU-085 (workbook row 86, G04, priority P2)

## Step 1. Understand

### Source evidence
- Tracker IU-085 (`Partly fixed`, Batch 65): added `aria-live="polite"` result count on list panel aside, `role="status"` EmptyState, `key={status}` on status select, 44px min-height targets for transfer filter controls/lifecycle chips, distinct cancelled pill tone (`.pill-cancelled` neutral) + ↩ icon via StatusPill, and lifecycle/filter links; tests assert aria-live/empty role/icon. Remaining: focus management to results heading after filter submit and total/per-status counts are design/backend-gated; screen-reader/browser verification pending.
- Latest `review_results.jsonl` IU-085 overall `Partly confirmed`:
  - C1 `aria-live` result count (fixed Batch 65).
  - C2 move focus to heading/summary after filtering (still missing; GET form server page, no client focus code).
  - C3 empty state `role="status"` (fixed Batch 65).
  - C4 controls >=44px touch targets (fixed Batch 65).
  - C5 cancelled conveyed by icon + text and distinct from failed/rejected (fixed Batch 65: `.pill-cancelled` neutral + ↩ icon).
  - C6 `key={status}` on status select to prevent stale display after Clear (fixed Batch 65).
  - C7 keyboard/screen-reader pass acceptance criterion (manual/browser verification unavailable).

### Restated problem
Batch 65 delivered five of six concrete accessibility defects. The remaining concrete item is post-filter focus management; total/per-status live result detail depends on the shared backend count contract (`d-iu-019`). Real keyboard/screen-reader verification at 390/768/1440px cannot be run in this environment.

### Acceptance criteria
1. `aria-live="polite"` result count on list panel aside — PASS (`transfers/page.tsx:224-229`; `TransfersPages.test.ts:458-460,655-657`).
2. Post-filter focus moved to results heading/summary — DECISION NEEDED (new cross-ref `d-iu-085`; server-rendered GET form has no focus handling and choice of submit-only vs deep-link focus mechanics/authored heading target is a UX/design decision).
3. Empty state exposes `role="status"` — PASS (`EmptyState.tsx:15`, `TransfersPages.test.ts:483-489`).
4. Filter/lifecycle controls meet >=44px touch targets — PASS (`globals.css:2532-2551`; `.transfer-lifecycle .chip` and `.transfers-filters select/.btn` min-height 44px).
5. Cancelled status conveyed by icon + text and distinct from failed/rejected — PASS (`.pill-cancelled` neutral tone in `globals.css`, `STATUS_ICONS.cancelled = "↩"` in `StatusPill.tsx`; `TransfersPages.test.ts:407-408` asserts class and icon).
6. `key={filters.status}` on status select prevents stale display after Clear — PASS (`transfers/page.tsx:238-241`).
7. Manual keyboard/screen-reader pass at 390/768/1440px — NOT VERIFIED (no authenticated browser/AT runtime available).

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: accessibility-only UI; no schema change. | None |
| API / schemas / services | `backend/app/api/v1/inventory.py:532-553`; `backend/app/api_schemas/inventory.py:324-326` | List returns `items` + `next_cursor`; no total/per-status counts for a richer live result summary. | Shared count contract `d-iu-019` |
| Web dashboard | `dashboard/app/(app)/inventory/transfers/page.tsx:205-219,221-228,230-250,327-359`; `dashboard/components/ui/EmptyState.tsx:3-21`; `dashboard/components/StatusPill.tsx:3-30,50-78`; `dashboard/app/globals.css:2532-2551`, `.pill-cancelled` | Lifecycle links with `aria-current="step"`, panel aside `aria-live="polite"`, `key={filters.status}` select, 44px controls, role=status empty state, cancelled neutral pill + icon all live. No focus call/ref/tabIndex on results heading or summary. | Post-filter focus management design/implementation |
| Mobile | — | Not affected: dashboard responsive web; Android unaffected. | None |
| Tests / contracts / docs | `dashboard/components/TransfersPages.test.ts` (13 tests; asserts aria-live, role=status, pill-cancelled + icon, 44px rules via CSS not asserted) | Targeted this session: `npx vitest run components/TransfersPages.test.ts` -> **13 passed**. Full dashboard 850 passed/1 pre-existing; full backend 632 passed/3 skipped (no code change). | Focus test and AT/manual verification pending decision/environment |

## Step 3. Options

1. **Accept Batch 65 accessibility fixes as PARTLY; record post-filter focus decision in `d-iu-085` and link counts to `d-iu-019` (chosen).** No code change; meets AC1,3,4,5,6.
2. **Implement post-filter focus now by adding a client focus component.** Requires choosing submit-only detection vs focusing on every filtered URL load/deep link, target heading/summary markup/id and `tabIndex=-1`, preserving focus on validation/error states, and component/browser tests; not specified and potentially disruptive for screen-reader users on deep links. Design decision needed.
3. **Auto-focus heading only when filters are present via `autoFocus`/tabIndex on server render.** Would also steal focus on initial deep links/refresh and is not "after filtering"; rejected without design.
4. **Fake additional live counts client-side from current page.** Untruthful across cursor pages; rejected.

## Step 4. Recommend

- [x] Option 1 chosen: all concrete Batch 65 items verified in code/tests; focus management awaits UX/design decision `d-iu-085`; live result total tied to shared `d-iu-019`.
- [x] Buildable now: none remaining without focus/design and count/backend decisions.
- [x] Human decision needed: `d-iu-085` — how/when to move focus after filter submit (submit-only marker vs route navigation effect, target heading/summary, behavior on initial load/errors), and shared `d-iu-019` total/per-status live summary semantics.
- [x] Environment limitation: authenticated keyboard/screen-reader browser verification at 390/768/1440px.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read IU-085 verdict, transfers page, EmptyState, StatusPill, CSS and tests.
- Failure mode 1: cancelled pill still red/rejected-like — `TONES.cancelled = "cancelled"` and `.pill-cancelled` neutral surface/muted color distinct from `.pill-rejected`; icon `↩` rendered aria-hidden with text label `Cancelled`; tests assert class/icon; handled.
- Failure mode 2: stale select value after Clear — `key={filters.status}` remounts select; verified line 241; handled.
- Failure mode 3: claiming focus management or AT pass without implementation/browser — explicitly kept DECISION/NOT VERIFIED; no false claim; handled.
- Permissions/scope/PII unchanged (no code change; `require_inventory`). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/inventory/transfers` list accessibility behaviour; no API/contract change.
- Normal case: screen reader announces polite result count changes; lifecycle active link has aria-current; cancelled row shows neutral pill with ↩ and text; Clear remounts status select.
- Edge case: filtered empty state exposes role=status with actions; keyboard targets 44px; invalid filter alert role=alert.
- Unauthorized/read-only: `require_inventory` unchanged; read-only controls remain read-only.
- Rollback: no code change; Batch 65 code preserved.

## Step 7. Implement and validate

- No code change.
- Ran `cd dashboard && npx vitest run components/TransfersPages.test.ts` -> **1 file, 13 passed**.
- Same-session full suites: full dashboard **850 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**; typecheck/lint/build pass from task 25.
- Acceptance: AC1 PASS, AC2 DECISION NEEDED, AC3 PASS, AC4 PASS, AC5 PASS, AC6 PASS, AC7 NOT VERIFIED.
- Not run: authenticated keyboard/screen-reader browser verification 390/768/1440px (NVDA/VoiceOver), PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only IU-085 CSV row: status remains `Partly fixed`, batch `Batch 114`, commit unchanged blank, append Batch 114 verification.
- Append cross-reference `d-iu-085` to decisions-needed.md linking `d-iu-019`.
- Append Batch 114 to remediation-progress.md; ledger row 27 -> PARTLY / Batch 114 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only IU-085 row changed.
- Commit docs; resume task 28, IU-086, batch 115.
