# Task 24 — IU-079 (workbook row 80, G04, priority P2)

## Step 1. Understand

### Source evidence
- Tracker IU-079 (`Partly fixed`, Batch 65): cancelled view now has filter-aware heading/subtitle and lifecycle strip (IU-080), cancel reason in rows, EmptyState role=status with Clear filters/New transfer actions and clearer filtered/no-record copy (IU-082), per-unit totals/mobile labels from Batch 4 and per-serial ledger links from Batch 61. Remaining design-gated: total/result counts for cancelled vs all transfers require backend count contract (IU-081/d-iu-019); browser 390px verification pending.
- Latest `review_results.jsonl` IU-079 `Partly confirmed`: corrected feedback confirms generic subtitle/filter context existed but cancelled-view explanation, list cancel reason, total count, empty-state CTA, 7-cell/5-track grid and mobile labels were gaps; Batches 59/61/65 addressed explanation/copy/reason/lifecycle/empty action/grid/mobile labels; totals remain on shared G04 list contract decision `d-iu-019`; browser unavailable.

### Restated problem
Cancelled transfer list self-explanation and layout issues are delivered and tested; remaining total/result counts need the shared backend count/filter contract decision, and real 390/768/1440px browser validation is unavailable.

### Acceptance criteria
1. Cancelled view has filter-aware heading/subtitle explaining what cancelled means, lifecycle strip and cancel reason/actor/time in rows — PASS (Batch 65; `TransfersPages.test.ts` cancelled tests).
2. Empty state has role=status and Clear filters/New transfer actions, distinct filtered vs no-record copy — PASS (Batch 65/82; `TransfersPages.test.ts`).
3. 7-cell rows/grid and mobile labels work — PASS (Batch 4/65 CSS/data-label tests).
4. Per-unit totals and per-serial ledger links/Return to source labels — PASS (Batch 4/61; tests).
5. Total/result counts for cancelled vs all transfers — DECISION NEEDED (`d-iu-019` shared backend list contract).
6. Authenticated 390/768/1440px browser visual verification — NOT VERIFIED (no browser).
7. Targeted tests pass — PASS.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: total counts would require count query only, no schema change; no code change this batch. | None |
| API / schemas / services | `backend/app/api/v1/inventory.py:533-557`; `services/inventory.py:3823-3885`; `api_schemas/inventory.py` StockTransferList | List accepts filters/limit/cursor; returns items+next_cursor only; no total_count/per-status counts. | Shared d-iu-019 count contract |
| Web dashboard | `dashboard/app/(app)/inventory/transfers/page.tsx:91-135,205-225,330-460`; `dashboard/components/ui/EmptyState.tsx`; `globals.css` transfer grid/mobile rules | Filter-aware cancelled heading/subtitle, lifecycle strip, cancel reason, role=status empty state with actions, per-unit totals/mobile labels and per-serial links live; shows current-page `N shown` only. | Total counts decision; browser validation |
| Mobile | — | Not affected: web responsive CSS labels only; Android unaffected. | None |
| Tests / contracts / docs | `dashboard/components/TransfersPages.test.ts` (13), `dashboard/lib/transfers-list.test.ts` (5), `dashboard/lib/transfers.test.ts` (16) = 34 passed; full dashboard 850 passed/1 pre-existing; backend list tests 4 passed / full 632 passed/3 skipped | Existing tests cover cancelled copy/reason/empty actions/grid labels/ledger links. | Browser visual check; totals decision |

## Step 3. Options

1. **Keep Batch 65 work as PARTLY with shared decision `d-iu-019` (chosen).** No code change. Meets AC1-4,7; AC5 decision-gated; AC6 unavailable.
2. **Add cancelled/total counts by guessing backend count semantics.** Needs decide total_count vs per-status counts, cancelled ordering (cancelled_at vs created_at), filter interaction and response schema; same as IU-019/IU-020/IU-031 unresolved decision. Rejected.
3. **Client-side fake totals from current page.** Untruthful for paginated data; rejected.

## Step 4. Recommend

- [x] Option 1 chosen: delivered cancelled-view explanation/layout/links verified; remaining total counts await shared `d-iu-019`; browser unavailable.
- [x] Buildable now: none remaining without count contract decision.
- [x] Human decision needed: existing shared `d-iu-019` (adds backend transfer list total/per-status count contract and UI display semantics; cancelled ordering contract already uses cancelled_at from IU-087).
- [x] Environment limitation: authenticated 390/768/1440px browser visual verification with populated cancelled transfers.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read IU-079 claims, current list page/CSS/tests and shared decision.
- Failure mode 1: claiming total counts live while API returns only items/next_cursor — explicitly kept DECISION under `d-iu-019`; handled.
- Failure mode 2: cancelled explanation/copy regression after generic ledger changes — `TransfersPages.test.ts:411-460` asserts filter-aware cancelled heading/lifecycle/copy and cancel reason; passed in 13-test suite; handled.
- Failure mode 3: mobile labels hidden by CSS — Batch 4/65 `data-label` and mobile CSS retained; component tests assert labels; browser visual remains unverified (recorded); handled.
- Permissions/scope/PII unchanged (no code change; transfer list `require_inventory`). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/inventory/transfers?status=cancelled` and `GET /v1/inventory/transfers`; no code change.
- Normal case: cancelled filter shows heading/subtitle, lifecycle strip, rows with cancel reason/actor/time, per-unit totals and mobile labels.
- Edge case: filtered-empty cancelled view shows role=status empty state with Clear filters/New transfer actions; no fake totals; no match does not show request error.
- Unauthorized: `require_inventory` unchanged; read-only roles get view-only copy; no widening.
- Rollback: no code change; Batch 65 commits preserved.

## Step 7. Implement and validate

- No code change.
- `cd dashboard && npx vitest run components/TransfersPages.test.ts lib/transfers-list.test.ts lib/transfers.test.ts` -> **3 files, 34 passed**.
- Milestone full suites (i+1=25, re-run this task): full dashboard **850 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); script suite **169 passed, 1 failed** (pre-existing hardcoded-163 snapshot test); full backend **632 passed, 3 skipped** (518.30s). Contract checks pass (OpenAPI 143/173/229).
- Acceptance: AC1 PASS, AC2 PASS, AC3 PASS, AC4 PASS, AC5 DECISION NEEDED, AC6 NOT VERIFIED, AC7 PASS.
- Not run: authenticated browser/keyboard 390/768/1440px with populated cancelled transfers, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only IU-079 CSV row: status remains `Partly fixed`, batch `Batch 111`, commit unchanged blank, append Batch 111 verification.
- No new decision entry: link existing `d-iu-019`.
- Append Batch 111 to `remediation-progress.md`; ledger row 24 -> PARTLY / Batch 111 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only IU-079 row changed.
- Commit docs; resume task 25, IU-081, batch 112.
