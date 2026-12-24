# Task 22 — IU-060 (workbook row 61, G05, priority P2)

## Step 1. Understand

### Source evidence
- Tracker IU-060 (`Partly fixed`, Batch 66): `add_another` now preserves `grn_line_no` in redirect/URL/prefill; action test asserts `grn_line_no=2`; line hint explains optional/line usage. Remaining: automatic increment/default next line for same material+GRN when prior line had no line number / clearer duplicate prompt policy open (backend duplicate key unchanged), plus browser/e2e reproduction.
- Latest `review_results.jsonl` IU-060 `Confirmed`: C1 dropped `grn_line_no` on add-another (fixed Batch 66); C2 backend duplicate key includes material/supplier/GRN-or-invoice/serial/line; same/blank line rejected `RECEIPT_DUPLICATE`, distinct line accepted; C3 blank/reset line flow can collide; open question says product choice same as IU-058 (preserve same line vs auto-increment vs clear) is unresolved; no new PO decision.

### Restated problem
The dropped line-number defect is fixed by preserving entered `grn_line_no` through Save & add another, redirect, URL and prefill; backend duplicate-key behavior remains by design. Auto-increment/default-next-line or duplicate-prompt policy requires a PO decision and browser/e2e reproduction unavailable.

### Acceptance criteria
1. `add_another` redirect preserves `grn_line_no` and filters; UI Choose another material preserves line number — PASS (Batch 66 action/form tests).
2. Backend duplicate key includes line number; same/blank line returns `RECEIPT_DUPLICATE` with existing receipt; distinct line number allows same-material multi-line GRN — PASS (`test_receipt_duplicates_idempotency_and_serials`).
3. Automatic next-line default/increment when prior line number blank and clearer duplicate-prompt policy — DECISION NEEDED (`d-iu-058/d-iu-060`).
4. Authenticated browser/e2e multi-line reproduction — NOT VERIFIED (no browser/QA fixture).
5. Targeted tests pass — PASS.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: duplicate key computed from existing received transaction columns; no schema change. | None |
| API / schemas / services | `backend/app/services/inventory.py` duplicate key/finder (`_receipt_duplicate_key`, `_find_duplicate_receipt`); `backend/tests/test_mw18_supplier_receipts.py:609-700` | Duplicate key includes normalized supplier, GRN or invoice, serial, line number; blank/same line blocked, distinct line accepted. | No auto-numbering/next-line server policy (decision) |
| Web dashboard | `dashboard/app/(app)/inventory/receipts/actions.ts` add_another redirect; `dashboard/components/SupplierReceiptForm.tsx` prefill/line hint; `dashboard/app/(app)/inventory/receipts/page.tsx` reads `grn_line_no`; tests `actions.test.ts:72-104`, `SupplierReceiptForm.test.ts:245-263` | Entered `grn_line_no` is preserved through redirect, URL, prefill and Choose another material; blank stays blank; no automatic increment or duplicate-prompt change. | Auto-increment/default/duplicate prompt policy decision; browser e2e |
| Mobile | — | Not affected: Android has no receipt add-another flow in this scope; API unchanged. | None |
| Tests / contracts / docs | Dashboard receipt suites 8 files 60 passed (incl actions 3 + SupplierReceiptForm 12); backend duplicate test 1 passed; full backend 632 passed/3 skipped; full dashboard 850 passed/1 pre-existing | Existing preservation and duplicate-key tests pass; no new contract change. | Browser/e2e fixture absent |

## Step 3. Options

1. **Keep preservation as PARTLY and record unresolved line-policy in `d-iu-058/d-iu-060` (chosen).** No code change. Fixes dropped-line defect; avoids guessing next-line/duplicate-prompt policy; meets AC1-2,5; AC3 decision; AC4 unavailable.
2. **Auto-increment next numeric line number on Save & add another.** Product choice with edge cases (blank first line, non-numeric line labels like A/1A, multiple suppliers/GRNs, existing line numbers, preserving vs clearing after material change, collision with existing duplicate); requires PO/UX decision and backend/UI tests. Rejected without decision.
3. **Require line number when GRN exists / prompt before save.** Changes validation UX and duplicate flow; needs PO decision and affects single-line GRN users; rejected pending decision.
4. **Change backend duplicate key to ignore line number.** Would allow false duplicates and violate reviewed design; rejected.

## Step 4. Recommend

- [x] Option 1 chosen: preserve-line fix verified; remaining automatic next-line/default and duplicate-prompt policy documented as decision.
- [x] Buildable now: none remaining without PO choice.
- [x] Human decision needed: same as IU-058 — choose preserve same line (current), auto-increment next numeric line for same supplier+GRN+material, or clear line on add-another with clearer duplicate prompt; define non-numeric/blank handling and whether backend stays unchanged. Suggestion: preserve entered line (current) and require explicit line entry for additional lines, with clearer duplicate hint pointing to GRN line no.; avoid hidden auto-numbering.
- [x] Environment limitation: authenticated browser/e2e multi-line same-material GRN fixture.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read IU-060 claims, current action/form/tests and backend duplicate test.
- Failure mode 1: claiming auto-increment delivered while code only preserves entered string — task clearly states preserve only; AC3 marked DECISION; handled.
- Failure mode 2: changing duplicate key would break reviewed policy — no backend change; existing test asserts same/blank blocked and distinct line allowed; handled.
- Failure mode 3: add_another redirect loses filters/line number — action test asserts `grn_line_no=2` plus filters; form test asserts line 3 in Choose another href; handled.
- Permissions/scope/PII unchanged (no code change; receipt roles unchanged). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/inventory/receipts` action redirect and form prefill; `POST /v1/inventory/receipts` duplicate key; no code change.
- Normal case: save line 1 of GRN; add another; URL/prefill keep GRN and line number; operator enters line 2 -> distinct key accepted.
- Edge case: two lines both blank line number -> second gets `RECEIPT_DUPLICATE` with existing receipt link; remains by design pending policy.
- Unauthorized: receipt posting still `RECEIPT_ROLES` + backend gate; no widening.
- Rollback: no code change; Batch 66 code retained.

## Step 7. Implement and validate

- No code change.
- Same-session receipt dashboard suites (including actions and SupplierReceiptForm) **8 files, 60 passed**; specific backend `pytest tests/test_mw18_supplier_receipts.py::test_receipt_duplicates_idempotency_and_serials -q` -> **1 passed**.
- Same-session full backend 632 passed/3 skipped; full dashboard 850 passed/1 pre-existing; builds/contracts pass from prior batch.
- Acceptance: AC1 PASS, AC2 PASS, AC3 DECISION NEEDED, AC4 NOT VERIFIED, AC5 PASS.
- Not run: authenticated browser/e2e multi-line fixture, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only IU-060 CSV row: status remains `Partly fixed`, batch `Batch 109`, commit unchanged blank, append Batch 109 verification.
- Add `d-iu-058/d-iu-060` to `decisions-needed.md` (add-another line-number policy).
- Append Batch 109 to `remediation-progress.md`; ledger row 22 -> PARTLY / Batch 109 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only IU-060 row changed.
- Commit docs; resume task 23, IU-061, batch 110.
