# Task 17 — IU-049 (workbook row 50, G04, priority P2)

## Step 1. Understand

### Source evidence
- Tracker IU-049 (`Partly fixed`, Batch 65): consolidated wizard package largely delivered — outer panel renamed `Transfer details`, 3-step indicator/required markers, dispatch irreversibility/receive-cancel copy, Source→Destination→scan focus, server-searchable material picker beyond 200, inline validation/aria summary, error remapping/stale state fixes, compact line cards with full material name/small Remove/scoped CSS, pending confirm dialog. Remaining recorded at Batch 65: searchable location picker and authenticated 390/768/1440 keyboard/e2e verification.
- Latest `review_results.jsonl` IU-049 overall `Confirmed` (recommendation umbrella overlapping IU-029/IU-033/IU-034/IU-036/IU-037/IU-039/IU-044). All buildable claims are addressed by prior batches; searchable location pickers are now delivered in Batch 101/IU-029. No PO decision needed; browser keyboard/visual validation remains unavailable.

### Restated problem
The self-communicating transfer wizard recommendation is fully implemented in code/testable form; the only remaining acceptance check is real authenticated browser keyboard/visual verification at 390/768/1440px, which is unavailable in this environment.

### Acceptance criteria
1. Outer panel is titled `Transfer details` (not `Transfer lines`) — PASS (`new/page.tsx:78-86`).
2. 3-step indicator and visible `(required)` markers plus dispatch irreversibility / in-transit / receive-cancel / post-receipt guidance — PASS (`TransferWizard.tsx:505,553-557,798-901,1044-1098,1234-1235`).
3. Source-first focus/order; no scan autofocus; Source→Destination→material-search DOM order — PASS (Batch 57 + Batch 101; `TransferWizard.test.ts` focus-order test).
4. Searchable material picker (code/name/part/barcode, server search >200) and searchable location pickers showing kind/owner/warehouse, no silent Add line — PASS (`TransferWizard.tsx:48-115,586-671`; `TransferWizard.test.ts` search/location tests; `TransferNewPage.test.ts`).
5. `noValidate`, consistent inline errors with `aria-describedby`/`aria-invalid`, error summary and mapped server/action errors — PASS (`TransferWizard.tsx:505,571-578,634-640,824,853,901,1058`; existing validation tests).
6. Stale error/scan-state fixes (stable line-key error remap, clear scan error, clear stale server error on edit) — PASS (existing Batch 36/44 tests).
7. Compact line cards/full material name/small Remove/scoped CSS — PASS (`globals.css:2340-2378`; `TransferWizard.test.ts`).
8. Pending-aware dispatch confirm dialog — PASS (`TransferWizard.tsx:1150-1253`; tests).
9. Authenticated browser keyboard/visual validation at 390/768/1440px — NOT VERIFIED (no browser session).
10. Targeted tests pass — PASS.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: UI-only wizard UX; no schema/API change. | None |
| API / schemas / services | `backend/app/api/v1/inventory.py` / `services/inventory.py` dispatch contract unchanged | Existing dispatch endpoint and server validation consumed by wizard; backend tests unaffected. | None |
| Web dashboard | `dashboard/app/(app)/inventory/transfers/new/page.tsx:78-86`; `dashboard/components/TransferWizard.tsx:48-115,505,553-671,798-901,1044-1253`; `dashboard/app/globals.css:2340-2378` | Panel title, steps/required markers/copy, Source-first focus, searchable material/location pickers, inline/aria errors, stale-state fixes, compact lines, pending dialog, sticky actions all present. | Browser-only keyboard/visual verification |
| Mobile | — | Not affected: Android untouched; no contract change. | None |
| Tests / contracts / docs | `dashboard/components/TransferWizard.test.ts` (21); `dashboard/components/TransferNewPage.test.ts` (4); `dashboard/components/TransfersPages.test.ts` (13); `dashboard/lib/transfers.test.ts` (16) | Targeted wizard/new-page 25 passed this session; prior session same task full dashboard 848/1 pre-existing. | Real authenticated browser/e2e unavailable |

## Step 3. Options

1. **Re-verify delivered package and keep IU-049 PARTLY for browser-only validation (chosen).** No code change. All buildable items are implemented and tested; remaining UI validation needs an authenticated browser session, which is not available. Meets buildable criteria; browser criterion explicitly not verified.
2. **Implement further wizard UI changes without a validated gap.** No confirmed missing source behavior remains; adding speculative design would risk regressions and duplicate Batch 65/101. Rejected.
3. **Claim FIXED based on jsdom only.** Rejected: acceptance requires keyboard-only visual validation at 390/768/1440px; claiming browser evidence would violate evidence rules.

## Step 4. Recommend

- [x] Option 1 chosen: delivered package verified; keep `Partly fixed` with browser limitation documented.
- [x] Buildable now: none remaining.
- [x] Human decision needed: none (no product policy pending).
- [x] Environment limitation: authenticated browser keyboard/visual verification at 390/768/1440px.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read IU-049 claims, current wizard/new-page source and tests.
- Failure mode 1: searchable location picker was listed as outstanding but could still be absent — Batch 101 implemented inputs/options/status and tests pass; handled.
- Failure mode 2: search inputs could displace Source initial focus or break Source→Destination→material order — focus-order test asserts exact DOM/focus order including both new search inputs; handled.
- Failure mode 3: noValidate/aria-describedby or stale-state regression — current source includes attributes and prior validation tests pass within 21-test suite; handled.
- Failure mode 4: overclaiming browser validation — explicitly recorded NOT VERIFIED; handled.
- Permissions/scope/PII unchanged (dashboard page gate `INVENTORY_ROLES`/`TRANSFER_ROLES`; no API change). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/inventory/transfers/new` page and `TransferWizard`; no code change this task.
- Normal case: user tabs Source → source search → Destination → destination search → material search, selects line, enters reason, dispatch dialog shows pending-aware confirmation.
- Edge case: location search excludes selected location -> selected option preserved; no-match status honest; line errors remap after remove; stale server error clears on edit.
- Unauthorized: page redirects/blocks roles outside permitted sets (Batch 65 `TransferNewPage` test); no widening.
- Rollback: no code change; prior batches preserved.

## Step 7. Implement and validate

- No code change.
- `cd dashboard && npx vitest run components/TransferWizard.test.ts components/TransferNewPage.test.ts` → **2 files, 25 passed**.
- This session's task-14 full dashboard run at HEAD includes these changes: **848 passed, 1 failed** (`app/(app)/admin/models/actions.test.ts` pre-existing only); typecheck/lint/build passed. No new failures.
- Acceptance: AC1-8 PASS, AC9 NOT VERIFIED (authenticated browser/AT), AC10 PASS.
- Not run: authenticated browser keyboard/visual 390/768/1440px, native bubble reproduction, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; Batch 101 production code unchanged; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only IU-049 CSV row: status remains `Partly fixed`, batch `Batch 104`, commit unchanged blank, append Batch 104 verification.
- No new decision entry (no product decision pending; browser limitation recorded).
- Append Batch 104 to `remediation-progress.md`; ledger row 17 -> PARTLY / Batch 104 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only IU-049 row changed.
- Commit docs; resume task 18, IU-051, batch 105.
