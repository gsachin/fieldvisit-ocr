# Task 26 — IU-082 (workbook row 83, G04, priority P2)

## Step 1. Understand

### Source evidence
- Tracker IU-082 (`Partly fixed`, Batch 65): `EmptyState` extended with optional `role=status` and `action`; transfers empty states now distinguish filtered vs no-record views with Clear filters/New transfer actions and role-aware copy, with keyboard-focusable links. Third distinction (transfers exist but none match cancelled/current filters) requires unfiltered/per-status backend counts (design-gated); browser verification not run.
- Latest `review_results.jsonl` IU-082 overall `Confirmed`:
  - C1 `EmptyState` only title/body and no actions (fixed Batch 65).
  - C2 no-transfers-at-all should show workbook copy `No stock transfers have been dispatched yet. Transfers cancelled before receipt will appear here.` with New transfer / Show all transfers actions (Batch 65 provides distinct no-record copy and New transfer action for transfer-authorised roles; exact copy/Show all decision noted below).
  - C3 transfers-exist-but-none-cancelled should show `No cancelled transfers yet. Nothing has been returned to source.` with Show all transfers action (cannot distinguish without unfiltered/per-status counts).
  - C4 filters-exclude-everything should show `No cancelled transfers match these filters.` with Clear filters action (filtered empty state exists with Clear filters/New transfer; cancellation-specific copy awaits same state distinction).
  - C5 acceptance criterion only.

### Restated problem
`EmptyState` now supports actions/status role and the transfers list distinguishes filtered-empty from no-record-empty with actions. Fully distinguishing all three workbook conditions — especially "transfers exist but none cancelled" from "filters exclude everything" — requires knowing whether any transfers/cancelled transfers exist independent of the current filter, which the list API (`items`, `next_cursor`) does not return.

### Acceptance criteria
1. `EmptyState` accepts optional actions and `role=status` — PASS (Batch 65; `EmptyState.tsx:3-21`).
2. No-record empty state shows its own copy, role-aware body and New transfer action for transfer-authorised roles, no Clear filters when unfiltered — PASS (current delivered state; exact acceptance copy/Show all wording decision below).
3. Filtered empty state shows its own copy and Clear filters + New transfer actions (role permitting) — PASS (`TransfersPages.test.ts:483-492`).
4. Distinguish "transfers exist but none cancelled" from "filters exclude everything"/"no transfers at all" and show each distinct workbook text/action — DECISION NEEDED (backend unfiltered/per-status counts, shared `d-iu-019`, cross-ref `d-iu-082`).
5. Targeted tests pass — PASS.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: state distinction needs count queries only; no schema change. | None |
| API / schemas / services | `backend/app/api/v1/inventory.py:532-553`; `backend/app/services/inventory.py:3823-3890`; `backend/app/api_schemas/inventory.py:324-326` | List returns `items` + `next_cursor` only; filters status/source/destination/material/cursor. No total count or per-status counts/unfiltered existence signal. | Count/existence contract decision |
| Web dashboard | `dashboard/components/ui/EmptyState.tsx:3-21`; `dashboard/app/(app)/inventory/transfers/page.tsx:327-359` | EmptyState renders title, body, optional action and role=status; transfers page branches on `hasFilters` and `canTransfer`: filtered -> "No transfers match these filters" + Clear filters/New transfer; unfiltered -> "No stock transfers yet" + role-aware body + New transfer if canTransfer. | Third state and cancellation-specific empty wording/Show all action await decision |
| Mobile | — | Not affected: dashboard web list only; no API contract change. | None |
| Tests / contracts / docs | `dashboard/components/TransfersPages.test.ts` (13 tests, incl. empty-state assertions lines 483-492, 724, 760); `dashboard/components/ui/EmptyState.tsx` | Targeted this session: `npx vitest run components/TransfersPages.test.ts` -> **13 passed**. Full dashboard 850 passed/1 pre-existing; full backend 632 passed/3 skipped (no code change this task). | Third-state test blocked on count/existence contract |

## Step 3. Options

1. **Accept Batch 65 as PARTLY and record the remaining third-state/copy decision under shared `d-iu-019` with cross-ref `d-iu-082` (chosen).** No code change; meets AC1-3,5; AC4 decision-gated.
2. **Add unfiltered/per-status counts to `StockTransferList` and branch three empty states now.** Requires total/per-status count contract, count query cost/index review and wording/action decisions already parked in `d-iu-019`/`d-iu-081`; inventing contract rejected.
3. **Probe the list API from the dashboard with extra unfiltered/cancelled limit=1 requests to infer existence.** Adds extra backend requests, duplicates list-query logic, and still needs product agreement on state definitions/performance/copy; rejected without decision.

## Step 4. Recommend

- [x] Option 1 chosen: two buildable distinct empty states with actions/role=status are live and tested; third state needs backend existence/counts decision.
- [x] Buildable now: none remaining without count/existence contract and exact copy confirmation.
- [x] Human decision needed: shared `d-iu-019` + cross-ref `d-iu-082` — unfiltered/per-status existence counts for three-way empty-state distinction; confirm exact workbook copy vs current role-aware copy and whether Show all transfers appears alongside New transfer.
- [x] Environment limitation: authenticated 390/768/1440px keyboard/browser verification not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read IU-082 verdict, EmptyState component, transfers page empty branch and tests.
- Failure mode 1: filtered empty state mislabelled as "no transfers yet" — branch keys on `hasFilters`; tests assert filtered title/actions and unfiltered title (`TransfersPages.test.ts:483-492,724,760`); handled.
- Failure mode 2: read-only role sees transfer-creation action — empty state New transfer link gated by `canTransfer`; filtered Clear filters still available; handled.
- Failure mode 3: claiming three distinct states when third requires counts — explicitly kept DECISION under `d-iu-019`/`d-iu-082`; no probe/fake state added; handled.
- Permissions/scope/PII unchanged (no code change; `require_inventory`). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/inventory/transfers` empty rendering for filtered/unfiltered queries; no API change.
- Normal case: no records and no filters -> "No stock transfers yet" with role-aware body; transfer roles see New transfer in empty state.
- Edge case: filters set, zero rows -> "No transfers match these filters" with Clear filters and (if canTransfer) New transfer inside `role=status` container.
- Unauthorized/read-only: page gate `require_inventory` unchanged; read-only roles do not see New transfer.
- Rollback: no code change; Batch 65 code preserved.

## Step 7. Implement and validate

- No code change.
- Ran `cd dashboard && npx vitest run components/TransfersPages.test.ts` -> **1 file, 13 passed**.
- Same-session full suites (no code change since task 25): full dashboard **850 passed, 1 failed** (pre-existing `admin/models/actions.test.ts`); full backend **632 passed, 3 skipped**; typecheck/lint/build pass from task 25.
- Acceptance: AC1 PASS, AC2 PASS (copy confirmation decision noted), AC3 PASS, AC4 DECISION NEEDED, AC5 PASS.
- Not run: authenticated browser/keyboard 390/768/1440px verification, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only IU-082 CSV row: status remains `Partly fixed`, batch `Batch 113`, commit unchanged blank, append Batch 113 verification.
- Append cross-reference `d-iu-082` to decisions-needed.md linking shared `d-iu-019`/`d-iu-081`.
- Append Batch 113 to remediation-progress.md; ledger row 26 -> PARTLY / Batch 113 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only IU-082 row changed.
- Commit docs; resume task 27, IU-085, batch 114.
