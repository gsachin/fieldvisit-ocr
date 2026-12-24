# Task 20 — IU-054 (workbook row 55, G05, priority P2)

## Step 1. Understand

### Source evidence
- Tracker IU-054 (`Partly fixed`, Batch 66): plain-language posting copy, required markers, reference-pair hint/labels, save/irreversibility warning, correction path, empty-state CTAs and prerequisite failure handling delivered. Remaining: 3-step strip, explicit field-group sections (Material & location / Quantity / Supplier & document reference / Optional), read-only page subtitle tailoring, browser/e2e keyboard validation at widths.
- Latest `review_results.jsonl` IU-054 `Confirmed`: corrected feedback requires 3-step strip, grouped form sections, plain-language copy (already Batch 66), reference rule beside pair (already Batch 66), save/correction copy (already Batch 66), read-only subtitle tailoring; browser checks unavailable; no PO decision needed.

### Restated problem
Guided receipt flow copy/required markers are mostly delivered; the form still renders one flat grid and the page subtitle is identical for read-only roles. Add the 3-step strip and four labelled form sections, keep all existing field ids/error/aria wiring and reference rule, and tailor subtitle for read-only roles.

### Acceptance criteria
1. Receipt page renders 3-step strip for receipt roles: `1. Find material`, `2. Supplier + GRN/invoice`, `3. Check impact & save`; hidden for read-only roles — PASS (new `receipt-steps` list + test).
2. Receipt form groups fields under fieldsets with legends `Material & location`, `Quantity`, `Supplier & document reference`, `Optional`, preserving all field ids, labels, required markers, errors and reference hint beside GRN/invoice — PASS (new fieldsets + test).
3. Page subtitle is tailored for read-only roles (`master_data_admin`/reporting manager): does not tell them to record a receipt; mentions review/cost visibility and that inventory user/system admin posts — PASS (new `pageSubtitle` + test).
4. Existing plain-language posting/correction copy, preview, validation/error mapping, keyboard Enter flow and sticky actions remain intact — PASS (existing receipt suites).
5. Typecheck/lint/build pass; no new full-suite failures — PASS.
6. Authenticated browser/keyboard/visual validation at 390/768/1440px — NOT VERIFIED (no browser session).

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: frontend presentation/grouping only; no data/schema change. | None |
| API / schemas / services | — | Not affected: form field names and submit payload unchanged; `SupplierReceiptForm` still posts same fields/intent. | None |
| Web dashboard | `dashboard/app/(app)/inventory/receipts/page.tsx:436-451,503-520`; `dashboard/components/SupplierReceiptForm.tsx:346-640`; `dashboard/app/globals.css:2401-2432` | Page now computes role-aware `pageSubtitle` and renders 3-step `receipt-steps` strip for `canRecord`; form fields wrapped in four `fieldset.field-group.receipt-form-section` groups (`Material & location` includes location + serial; `Quantity`; `Supplier & document reference` includes supplier/GRN/invoice + ref hint; `Optional` includes invoice date, GRN line no, cost, note); reference hint remains beside GRN/invoice; all IDs/aria/error wiring preserved. | Browser/AT visual keyboard check |
| Mobile | — | Not affected: Android untouched; responsive CSS selectors reused. | None |
| Tests / contracts / docs | `dashboard/components/SupplierReceiptForm.test.ts` (12 tests incl. new section/rule test); `dashboard/components/ReceiptsPage.test.ts` (11 incl. new steps/subtitle test); receipt suites 8 files 60 passed; full dashboard 850 passed/1 pre-existing | Dashboard tests updated and passing; no contract/API changes. | Browser/e2e unavailable |

## Step 3. Options

1. **Add semantic fieldsets/legends + page 3-step strip + role-aware subtitle (chosen).** Minimal frontend-only change; preserves existing ids/field order semantics mostly, error focus/Enter navigation uses form.elements and still works; uses native fieldset/legend a11y. Meets AC1-5.
2. **Rewrite receipt form into a multi-step wizard with separate pages/steps.** Larger UX/state redesign; would hide fields behind navigation and change keyboard/payload flow; not justified by requirement (strip + grouped form) and risks existing tests/workflow. Rejected.
3. **CSS-only visual grouping/div headings without fieldsets.** Less semantic; screen readers miss grouping; fieldset/legend is standard and low risk. Rejected.
4. **No change/document limitation.** Grouping and subtitle are buildable now; rejected.

## Step 4. Recommend

- [x] Option 1 chosen: semantic grouped form + 3-step strip + role-aware subtitle with tests.
- [x] Buildable now: all remaining guided-form items grounded in existing copy/form patterns (mirrors transfer wizard steps/fieldsets).
- [x] Human decision needed: none (no product policy pending; review says rule already enforced).
- [x] Environment limitation: authenticated 390/768/1440px browser/keyboard visual verification.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read IU-054 requirements, form/page source and existing receipt tests.
- Failure mode 1: grouping could break Enter-key focus order or error focus — `handleFormKeyDown` uses `form.elements` order and `RECEIPT_FIELD_IDS` remain; Enter test (supplier→GRN) and all validation tests in 12-test suite pass; handled.
- Failure mode 2: moving serial/note into groups could drop hidden/serial fields or break serialised payload — serial block retained under Material & location with same id/name/required/aria; note retains `name="reason"`; existing serial/note tests pass; handled.
- Failure mode 3: hiding 3-step strip for read-only roles but subtitle still says record — role-aware `pageSubtitle` + conditional steps tested for reporting_manager vs inventory_user; handled.
- Failure mode 4: reference rule visually separated from GRN/invoice pair — hint remains inside Supplier & document reference fieldset and both inputs `aria-describedby` include receipt-ref-hint; new test asserts; handled.
- Permissions/scope/PII unchanged (server action/backend gates untouched; no new data). Verdict: **APPROVE**.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/inventory/receipts` server page + `SupplierReceiptForm`; no API/BFF contract change.
- Normal case: receipt role sees 3-step strip; selects material; form shows four grouped fieldsets; supplier/GRN/invoice group includes pair rule; save works with pending/sticky actions.
- Edge case: read-only reporting_manager sees tailored subtitle and no step strip; serialised material shows Part serial under Material & location; canViewCost false hides cost input with existing hint; missing GRN+invoice error still focuses GRN and links hint/error.
- Unauthorized: `createSupplierReceiptAction`/backend gates unchanged; read-only roles get no form; no scope widening.
- Rollback: revert commit `1d51b5f` (five dashboard files); no migration/contract rollback.

## Step 7. Implement and validate

- Test first: added `SupplierReceiptForm` fieldset/rule test and `ReceiptsPage` steps/subtitle test; ran and confirmed both fail before implementation (`[]` fieldsets; old subtitle).
- Implemented fieldset restructuring in `SupplierReceiptForm.tsx`; 3-step strip + role-aware `pageSubtitle` in `receipts/page.tsx`; `.receipt-steps` / `.receipt-form-section` CSS in `globals.css`.
- Validation:
  - `npx vitest run` receipt suites (SupplierReceiptForm, ReceiptsPage, ReceiptsSearchPager, ReceiptsDateFilterPage, ReceiptsTrustedQueryState, lib/receipts-filters, lib/supplier-receipts, receipts actions) → **8 files, 60 passed**.
  - `npm run typecheck`, `npm run lint`, `npm run build` → pass.
  - Full dashboard `npm run test` → **850 passed, 1 failed** (`app/(app)/admin/models/actions.test.ts` pre-existing only; no new failure).
- Acceptance: AC1 PASS, AC2 PASS, AC3 PASS, AC4 PASS, AC5 PASS, AC6 NOT VERIFIED (no browser).
- Not run: authenticated browser/keyboard/visual 390/768/1440px, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- Commit 1 `1d51b5f`: `fix(qa): IU-054 guided receipt form sections and steps (batch 107)` — `dashboard/components/SupplierReceiptForm.tsx`, `dashboard/components/SupplierReceiptForm.test.ts`, `dashboard/app/(app)/inventory/receipts/page.tsx`, `dashboard/app/globals.css`, `dashboard/components/ReceiptsPage.test.ts`.

## Step 9. Record, verify, commit

- Update only IU-054 CSV row: status remains `Partly fixed`, batch `Batch 107`, commit `1d51b5f`, append Batch 107 verification; retain Batch 66 note.
- No new decision entry (no product decision pending; browser limitation recorded).
- Append Batch 107 to `remediation-progress.md`; ledger row 20 -> PARTLY / Batch 107 / commit `1d51b5f` / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only IU-054 row changed.
- Commit docs; resume task 21, IU-057, batch 108.
