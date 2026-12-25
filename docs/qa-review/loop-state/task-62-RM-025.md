# Task 62 — RM-025 (workbook row 494, G12, priority P2)

## Step 1. Understand

### Source evidence
- Tracker RM-025 (`Partly fixed`, Batch 69): row facts added/verified — pending/amended identifiers, vN badge, issued/created age, valid_until expiry/overdue, CRM ID, PO number/status/value, mismatch direction wording, conversion/PO status tones and ARIA table cells; remaining engineer name (register payload exposes engineer_id only) and authenticated browser/E2E verification.
- Latest `review_results.jsonl` RM-025 overall `Confirmed`:
  - C1 null number shown `Draft` even when pending approval (now `Unnumbered — pending approval`/identifier labels delivered).
  - C2 rows omitted decision facts API returns: valid_until/expiry ageing, issued_at, version, engineer, CRM ID, PO value, mismatch direction wording (all now rendered except engineer name; payload still engineer_id only).
  - C3 PO/PDF status raw lowercase `no PO` (now labelled conversion/PO/PDF statuses delivered).
  - C4 status pills lacked tones for issued/accepted/expired (StatusPill tones now distinct).
  - C5 accessibility/layout: aria-hidden queue-head/row link concatenated labels; grid overflow 861-1080 (ARIA table/row/columnheader/cell semantics now delivered; browser widths unverified).
  - C6 `Facts match API` acceptance unmet; consolidator note.
- Live: register list uses `role="table"`/`row`/`columnheader`/`cell`, row links with quote identifiers, version badge, PDF/status pills, validity/expiry/issued/age, CRM ID, PO number/status/value, mismatch direction wording and semantic cells; backend register serializer exposes `engineer_id` only (no `engineer_name` in `CommercialRegisterItem` type/schema).

### Restated problem
Register row facts and ARIA semantics are now comprehensive; the only remaining factual gap is engineer display name because the register list payload/schema exposes only `engineer_id` (quotation detail already returns `engineer_name`). Adding `engineer_name` to the register item contract requires additive backend schema/serializer + OpenAPI refresh + dashboard type/rendering/tests and decision/scope; browser/E2E visual/width verification unavailable.

### Acceptance criteria
1. Unnumbered pending approval identifier wording — PASS (Batch 69; `quoteIdentifier` tests in CommercialRegisterPage).
2. Row facts (validity/expiry/age, issued, version, CRM ID, PO number/status/value, mismatch direction, conversion labels, status/PDF labels) — PASS except engineer name — PARTIAL/DECISION (`d-rm-025`: register item payload/schema lacks `engineer_name`; only `engineer_id` exposed).
3. Conversion/PO/PDF statuses labelled honestly — PASS.
4. Status pill tones distinct for issued/accepted/expired — PASS (`StatusPill`/tests).
5. ARIA table semantics and responsive layout — ARIA table/row/header/cell PASS; real browser 390/768/861-1080/1440 overflow/width verification NOT VERIFIED.
6. Component tests — PASS (CommercialRegisterPage 9 + other commercial suites 4 files 25 passed this session); browser/e2e NOT VERIFIED.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: register response field additive; no schema/migration needed (engineer relation exists). | None |
| API / schemas / services | `backend/app/api_schemas/commercial.py` QuotationOut has engineer_name but register item schema (around 294-320) exposes `engineer_id` only; `services/commercial.py` register serializer (~2840-2860) returns crm_id/engineer_id etc; quotation detail serializer uses `_user_name_map`/engineer name | Register list lacks engineer_name; backend could add additive field | Decision/contract addition `engineer_name` + serializer/tests/OpenAPI/doc counts refresh |
| Web dashboard | `dashboard/app/(app)/commercial/page.tsx:350-405+` ARIA table/rows/identifier/version/status/CRM/validity/mismatch/PO facts; `dashboard/domain/types.ts` CommercialRegisterItem lacks engineer_name; `components/StatusPill.tsx` tones | Row facts/ARIA semantics live; engineer name not displayed because not in payload/type. | Add engineer_name rendering after API contract decision; browser layout checks |
| Mobile | — | Android unaffected. | None |
| Tests / contracts / docs | `CommercialRegisterPage.test.ts` (9), other commercial suite tests | Targeted session **4 files, 25 passed** (commercial shell/register suites); full dashboard 855 passed/1 pre-existing; full backend 632 passed/3 skipped (no code change). | Engineer-name API/UI tests blocked on decision; browser/e2e unavailable |

## Step 3. Options

1. **Accept delivered row facts/ARIA semantics as PARTLY; record engineer_name payload addition and browser checks in `d-rm-025` (chosen).** No code change.
2. **Add `engineer_name` to register response now.** Additive API/schema field, serializer lookup (batch user names for register rows), backend tests/OpenAPI refresh/registry SHA/doc counts, dashboard type/render/test; moderate contract work but clearly buildable via contract decision; previous loop tasks did additive schema changes (MDA-250/251) but this task is verification; can be follow-up if approved. Not policy-sensitive; but OpenAPI/doc-count chain makes scope notable.
3. **Display engineer UUID/truncated ID in row.** Exposes technical ID and poor UX; rejected.
4. **Add other missing register fields beyond engineer_name.** Not indicated by review/tracker; no.

## Step 4. Recommend

- [x] Option 1 chosen: row facts/ARIA semantics verified; engineer name requires additive register API field decision and contract refresh; browser checks unavailable.
- [x] Buildable now: none remaining without contract-change scope decision (additive `engineer_name` + OpenAPI/doc refresh).
- [x] Human/API decision: `d-rm-025` — approve additive `engineer_name` on register list items and UI rendering/tests (with OpenAPI/registry/doc-count refresh), or document register showing engineer on detail page only; verify browser widths when available.
- [x] Environment limitation: authenticated browser/E2E 390/768/861-1080/1440px layout/width verification not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read RM-025 verdict, register row markup/type, backend register serializer/schema and tests.
- Failure mode 1: claiming engineer name shown — absent from register payload/type; explicitly PARTIAL/DECISION; handled.
- Failure mode 2: row facts/ARIA missing — verified rendered facts and role=table/row/columnheader/cell in register page; tests pass; handled.
- Failure mode 3: status pill tones not distinct — StatusPill maps issued/accepted/expired tones; existing tests/rendering; handled.
- Permissions/scope/PII unchanged (no code change; register scope/role gates unchanged). Verdict: **APPROVE** for PARTLY.

## Step 6: Impact analysis and dry run

- Callers/consumers: `/commercial` register rows; no code change.
- Normal case: rows show identifier/version/PDF/status/value/PO/mismatch/validity/CRM facts with ARIA table cells; detail page shows engineer name via QuotationOut.
- Edge case: unnumbered pending shows unnumbered pending label; expired/overdue validity labels; null PO shows No PO yet.
- Unauthorized: TICKET_APPROVER/approver gates unchanged.
- Rollback: no code change.

## Step 7: Implement and validate

- No code change.
- Same-session targeted `npx vitest run components/CommercialRegisterPage.test.ts components/CommercialApprovalInboxPage.test.ts components/CommercialFinanceExportPage.test.ts lib/commercial-register.test.ts` -> **4 files, 25 passed**.
- Same-session full suites: full dashboard **855 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**.
- Acceptance: AC1 PASS, AC2 PARTIAL/DECISION engineer name, AC3 PASS, AC4 PASS, AC5 ARIA PASS / browser NOT VERIFIED, AC6 PASS tests / browser NOT VERIFIED.
- Not run: authenticated browser/E2E 390/768/861-1080/1440px, PostgreSQL runtime, Android device.

## Step 8: Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9: Record, verify, commit

- Update only RM-025 CSV row: status remains `Partly fixed`, batch `Batch 149`, commit unchanged blank, append Batch 149 verification.
- Append `d-rm-025` decision entry to decisions-needed.md.
- Append Batch 149 to remediation-progress.md; ledger row 62 -> PARTLY / Batch 149 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only RM-025 row changed.
- Commit docs; resume task 63, RM-030, batch 150.
