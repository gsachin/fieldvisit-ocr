# Task 18 — IU-051 (workbook row 52, G04, priority P2)

## Step 1. Understand

### Source evidence
- Tracker IU-051 (`Partly fixed`, Batch 65): server-searchable material selection beyond 200 (MDA-191), per-material on-demand availability, restricted roles skipping reference fetches, distinct material/availability errors and no-active-locations link delivered. Remaining: URL prefill parameters (source/destination/material), `Transfer stock` shortcut links from material/location pages, authenticated browser/e2e keyboard checks.
- Latest `review_results.jsonl` IU-051 overall `Confirmed` (recommendation umbrella): C1-C5 delivered in Batches 19/65/MDA-191; C6 URL prefill + `Transfer stock` shortcuts remains absent; open question includes design decision on shortcut placement/prefill parameters/empty-state wording and browser checks unavailable.

### Restated problem
Scale/role capability work is delivered and tested. The remaining shortcut/prefill UX needs a product/design decision (URL parameter names, which material/location pages/roles get links, and wording/placement), and real browser keyboard checks are unavailable.

### Acceptance criteria
1. Server-searchable/paginated material picker beyond 200 exists — PASS (`TransferWizard.tsx:360` search action; `TransferWizard.test.ts` numeric 104 >200 test; MDA-191 Batch 56/65).
2. Per-material on-demand availability with compact props and as-of note exists — PASS (`TransferWizard.tsx:132-263,782-940`; Batch 65 tests).
3. Restricted roles skip all reference-data fetches and render restricted state first — PASS (`new/page.tsx:20-45,66-75`; `TransferNewPage.test.ts` 4 tests).
4. Distinct material/availability error states and dependency empty-state links work — PASS (Batch 65 `TransferWizard` / `TransferNewPage` tests).
5. URL prefill parameters (source/destination/material) and `Transfer stock` shortcut links from material/location pages — DECISION NEEDED (`d-iu-051`) and not implemented.
6. Authenticated browser/e2e keyboard checks at 390/768/1440px — NOT VERIFIED (no browser session).
7. Targeted tests pass — PASS.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: no schema change; prefill/shortcut would only use existing location/material ids. | None |
| API / schemas / services | `backend/app/api/v1/inventory.py:97-115`; `services/inventory.py:678-735`; availability routes | Existing server material search (`q`, cursor, limit≤200) and availability filters support wizard; no backend contract change needed for prefill. | None |
| Web dashboard | `dashboard/app/(app)/inventory/transfers/new/page.tsx:20-88` (no `searchParams` prefill; only locations fetched when canTransfer); `components/TransferWizard.tsx:132-263,360,586-671,782-940` (search/availability implemented; initial source/destination/material/reason empty) | Batch 65 scale/role work live; URL prefill/shortcuts absent. Material/location pages have no `Transfer stock` links (grep only transfers list `New transfer` link). | C6 design-gated + browser checks |
| Mobile | — | Not affected: Android transfer API unchanged; no contract change. | None |
| Tests / contracts / docs | `dashboard/components/TransferNewPage.test.ts` (4); `dashboard/components/TransferWizard.test.ts` (21); `dashboard/components/TransfersPages.test.ts` (13) | Targeted wizard/new-page 25 passed this session; no tests for prefill/shortcut because not implemented. | Browser/e2e and prefill tests pending decision |

## Step 3. Options

1. **Record remaining prefill/shortcut as design decision `d-iu-051`; keep PARTLY (chosen).** No code change. Preserves existing contract/UI; avoids guessing query parameter names, link placement/roles and copy. Meets AC1-4,7; AC5 decision; AC6 unavailable.
2. **Implement guessed prefill/shortcut links now.** Would require choosing query keys (`source_id`/`source_location_id`/`destination_id` etc.), allowed roles/pages (material detail vs list, location detail vs list), banner/summary wording, validation for invalid ids, and interaction with source-first focus/location lock. This is product/UX design policy; guessing risks contract/UI churn. Rejected.
3. **Implement only URL prefill read with generic names, no links.** Still needs parameter-name decision and tests; user-facing shortcut placement remains undecided. Rejected pending decision.

## Step 4. Recommend

- [x] Option 1 chosen: current scale/role work is complete; prefill/shortcut design decision recorded; browser checks unavailable.
- [x] Buildable now: none remaining without design decision.
- [x] Human decision needed: `d-iu-051` — define URL prefill parameter names/validation (`source`, `destination`, `material` or existing backend-style ids), which pages show `Transfer stock` links (material detail/list, location detail/list, stock tables), allowed roles/visibility, placement/wording, and whether invalid ids warn or ignore; then implement server component prefill + shortcut links + component tests.
- [x] Environment limitation: authenticated browser/e2e keyboard checks.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read IU-051 claims, current new-transfer page/wizard and tests.
- Failure mode 1: adding prefill by guessing could break source-first focus/location locking or accept unauthorized source/destination — no code added; decision records required validation/role questions. `handled`.
- Failure mode 2: claiming server-searchable picker missing while current picker actually searches >200 — current tests and code confirm delivered; no false defect. `handled`.
- Failure mode 3: claiming restricted roles still fetch reference data — `new/page.tsx:20-45` only fetches when `canTransfer`; `TransferNewPage.test.ts` asserts skip; handled.
- Permissions/scope/PII unchanged (no API change; no data scope widened). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/inventory/transfers/new` and wizard; future material/location shortcut links not added.
- Normal case: permitted user opens wizard, searches any active material via server picker, availability loads per material.
- Edge case: restricted master_data_admin sees restricted callout with zero reference-data requests (test verified); material search error vs empty state distinct.
- Unauthorized: page gates `INVENTORY_ROLES`; dispatch restricted `TRANSFER_ROLES`; unchanged.
- Rollback: no code change this task; prior batches preserved.

## Step 7. Implement and validate

- No code change.
- `cd dashboard && npx vitest run components/TransferWizard.test.ts components/TransferNewPage.test.ts` → **2 files, 25 passed** (includes >200 server search and restricted-role fetch-skip tests).
- Also prior same-session `TransfersPages.test.ts` + `lib/transfers.test.ts` 29 passed and full dashboard 848 passed / 1 pre-existing failure at HEAD.
- Acceptance: AC1-4 PASS, AC5 DECISION NEEDED, AC6 NOT VERIFIED, AC7 PASS.
- Not run: authenticated browser/e2e keyboard checks, QA >200/failure-injection dataset outside tests, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only IU-051 CSV row: status remains `Partly fixed`, batch `Batch 105`, commit unchanged blank, append Batch 105 verification.
- Add `d-iu-051` to `decisions-needed.md` (URL prefill/shortcut placement policy).
- Append Batch 105 to `remediation-progress.md`; ledger row 18 -> PARTLY / Batch 105 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only IU-051 row changed.
- Commit docs; resume task 19, IU-053, batch 106.
