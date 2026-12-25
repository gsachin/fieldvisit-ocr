# Task 40 — MDA-189 (workbook row 333, G05, priority P2)

## Step 1. Understand

### Source evidence
- Tracker MDA-189 (`Partly fixed`, Batch 66): umbrella tracked through individual IDs: plain-language microcopy (MDA-158), empty-state CTAs (MDA-157), load-failure handling (MDA-159), aria/hint/error-focus fixes (MDA-178), serial recovery link (IU-073) and correction path (IU-070/078) delivered Batch 66; prior batches delivered date/filters/validation (MDA-161/162/163/164/177). Remaining open/parked items in this umbrella (cost column/total/export, supplier/GRN suggestions, pre-save duplicate hint, MDA-172 decision) stay mapped to their own IDs; no attempt to close the umbrella wholesale.
- Latest `review_results.jsonl` MDA-189 overall `Partly confirmed`:
  - C1 cost column/total for COST_ROLES absent on receipts.
  - C2 receipts CSV export absent.
  - C3 supplier/GRN suggestions and pre-save duplicate hint absent.
  - C4 aria fixes absent/partial (describedby wiring, GRN hint association, table semantics, server-error focus) — delivered MDA-178 Batch 66.
  - C5 plain-language microcopy absent — delivered MDA-158 Batch 66.
  - C6 empty-state CTAs absent — delivered MDA-157 Batch 66.
  - C7 `?saved=/?error=` query-state validation/ignore-spoofed absent — delivered MDA-177 Batch 29/66 (trusted query state tests).
  - C8 required outcome `Each verified` / validation unmet; review says bundle should be split across tracked IDs.

### Restated problem
MDA-189 is an umbrella P2 bundle; most individual items are delivered and verified under their own IDs: aria fixes/table semantics/server-error focus, plain-language copy, empty-state CTAs/links, trusted `?saved=/?error=` query handling, load-failure and validation/filter/pager work, serial recovery link, correction path. Remaining items are feature/contract decisions tracked elsewhere/recorded now: cost column/page total/CSV export (MDA-174/d-mda-174), reports receipt references (MDA-172 parked), supplier/GRN suggestions and pre-save duplicate hint (new `d-mda-189`).

### Acceptance criteria
1. Cost column/page total for COST_ROLES and receipts CSV export — DECISION NEEDED (`MDA-174`/`d-mda-174`; list has no cost column/export; backend cost visible on detail/entry for COST_ROLES).
2. Supplier/GRN suggestions and pre-save duplicate hint — DECISION NEEDED (`d-mda-189`; inputs have no datalist suggestions or pre-409 duplicate lookup; post-409 duplicate banner with existing receipt link is live).
3. Aria fixes: describedby wiring, GRN hint association, table semantics, server-error focus — PASS (MDA-178 Batch 66; receipts trusted/form/page tests).
4. Plain-language microcopy (replace jargon) — PASS (MDA-158 Batch 66; receipts tests assert copy and absence of jargon).
5. Empty-state CTAs (active materials/locations links) — PASS (MDA-157 Batch 66; ReceiptsPage/SupplierReceiptForm tests).
6. `?saved=`/`?error=` validation/ignore spoofed — PASS (MDA-177 Batch 29/66; ReceiptsTrustedQueryState tests: ignores free-text error, non-received/unapproved/other-actor rows, malformed saved_id; verified banner only for actor's approved received row).
7. Targeted/full tests pass — PASS; browser/e2e/manual keyboard NOT VERIFIED.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: verification-only; no schema/API change. | None |
| API / schemas / services | `backend/app/api/v1/inventory.py` receipts list/create; receipt detail/list cost visibility; duplicate key/409 existing receipt; no receipts export/import endpoint; reports material rows (MDA-172 parked) | Cost returned on detail/list to COST_ROLES; duplicate 409 returns existing receipt link; no receipts CSV export backend; report receipt refs parked. | Cost list column/export contract (`d-mda-174`), reports refs (`MDA-172`), suggestion/pre-hint API/source if chosen (`d-mda-189`) |
| Web dashboard | `dashboard/app/(app)/inventory/receipts/page.tsx:20-21,386-432,467-484` (trusted saved/error query state, banners, session count); `dashboard/components/SupplierReceiptForm.tsx` (sections/steps, hints, aria, suggestions absent, duplicate banner); `lib/supplier-receipts.ts`, `lib/receipt-query-state.ts` | Trusted query-state verification, plain copy, empty-state CTAs, aria/describedby/focus and correction links live; list lacks cost column/export; supplier/GRN inputs lack suggestions/pre-save duplicate hint. | Cost/export UI, supplier/GRN suggestions + pre-save duplicate hint after decisions |
| Mobile | — | Android unaffected. | None |
| Tests / contracts / docs | `ReceiptsTrustedQueryState.test.ts` (6), `ReceiptsPage.test.ts` (11), `SupplierReceiptForm.test.ts` (12), other receipt suites; backend `test_mw18_supplier_receipts.py`, `test_g05_receipts_list_filters.py`, `test_g05_receipts_date_boundary.py` | Same-session targeted this task: dashboard receipt suites **11 files, 70 passed**; backend receipt suites **11 passed**. Full dashboard 853 passed/1 pre-existing; full backend 632 passed/3 skipped (no code change). | Tests for undecided cost/export/suggestions/pre-hint blocked; browser/e2e unavailable |

## Step 3. Options

1. **Verify delivered bundle items as PARTLY and keep umbrella open per-ID; record supplier/GRN suggestions + pre-save duplicate hint under `d-mda-189`, link cost/export to `d-mda-174` and reports refs to `MDA-172` (chosen).** No code change.
2. **Implement cost column/total/export now.** Requires deciding cost valuation vs sale/GST visibility, masking/format, export proxy/fields/audit/truncation and role policy; tracked `d-mda-174`; rejected without decision.
3. **Implement supplier/GRN suggestions and pre-save duplicate hint now.** Requires deciding suggestion source/scope (recent receipts? distinct suppliers/GRNs from history? scoped by location/role), lookup API (new endpoint vs existing receipts list q), debounce/privacy and pre-save semantics; product/API decision required; rejected without decision.
4. **Close umbrella wholesale.** Review explicitly says do not treat as one ticket; remaining features/decisions still open; rejected.

## Step 4. Recommend

- [x] Option 1 chosen: delivered umbrella items verified; remaining items remain individually tracked with explicit decision links `d-mda-174`, `MDA-172`, `d-mda-189`.
- [x] Buildable now: none remaining without product/API decisions.
- [x] Human decision needed: `d-mda-189` supplier/GRN suggestions source/lookup and pre-save duplicate hint behavior; `d-mda-174` cost column/total/CSV export; `MDA-172` receipt refs/cost in reports.
- [x] Environment limitation: authenticated browser/e2e 390/768/1440px, keyboard/scanner, PostgreSQL runtime not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read MDA-189 verdict, tracker bundle mapping, receipts page/form/query-state lib, related fixed IDs and tests.
- Failure mode 1: claiming bundle fully fixed despite remaining cost/export/suggestions — explicitly PARTLY; remaining items listed with decisions; handled.
- Failure mode 2: delivered items (query-state spoofing/aria/copy/CTAs) not actually live — confirmed by code and ReceiptsTrustedQueryState/ReceiptsPage/SupplierReceiptForm tests passing; handled.
- Failure mode 3: duplicate decision entries — links existing d-mda-174/MDA-172 and adds only new suggestion/pre-hint decision `d-mda-189`; handled.
- Permissions/scope/PII unchanged (no code change; receipt role/cost gates unchanged). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/inventory/receipts` list/form/detail; no code/API change this task.
- Normal case: trusted saved banner verified only for actor's approved received row; spoofed error/saved ignored; empty states link to create material/location; aria/describedby/focus and plain copy live.
- Edge case: malformed saved_id not fetched; non-received/unapproved/other-actor rows ignored; duplicate 409 still shows existing receipt link; no pre-save lookup yet.
- Unauthorized: receipt posting/role gates unchanged; no new data exposure.
- Rollback: no code change; earlier batches preserved.

## Step 7. Implement and validate

- No code change.
- Same-session targeted: receipt dashboard suites **11 files, 70 passed**; backend receipt suites **11 passed**.
- Same-session full suites: full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**.
- Acceptance: AC1 DECISION, AC2 DECISION, AC3 PASS, AC4 PASS, AC5 PASS, AC6 PASS, AC7 PASS tests / browser NOT VERIFIED.
- Not run: authenticated browser/e2e 390/768/1440px, keyboard/scanner, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only MDA-189 CSV row: status remains `Partly fixed`, batch `Batch 127`, commit unchanged blank, append Batch 127 verification.
- Append `d-mda-189` decision entry to decisions-needed.md linking `d-mda-174` and `MDA-172`.
- Append Batch 127 to remediation-progress.md; ledger row 40 -> PARTLY / Batch 127 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only MDA-189 row changed.
- Commit docs; resume task 41, MDA-190, batch 128.
