# Task 43 — MDA-261 (workbook row 405, G08, priority P2)

## Step 1. Understand

### Source evidence
- Tracker MDA-261 (`Partly fixed`, Batch 70): system_admin retains correction proposal and verification panels via MASTER_DATA_ROLES/APPROVER_ROLES; broader admin oversight authority policy remains decision-needed; browser tests pending.
- Latest `review_results.jsonl` MDA-261 overall `Partly confirmed`:
  - C1 System Admin can view centres and access approvals (queue and decisions).
  - C2 centre page was read-only for System Admin with no visible correction or contact-verification workflow.
  - C3 recommendation `Add the same audited request workflow, with admin-level oversight where needed` unimplemented; acceptance `Verified` unmet.
  - C4 admin-level oversight scope (`where needed` — extra override/audit capabilities beyond normal approver rights) requires product decision (`Admin oversight scope`).
  - C5 no dashboard component/e2e tests for correction/verification workflows; backend APIs tested separately (centre pages/tests now delivered).
  - C6 priority/TODO grouping note only.
- Live: `/centres/[id]` renders `CentreCorrectionForm` when `hasRole(session, MASTER_DATA_ROLES)` (includes system_admin), `ContactVerificationPanel` with `canApprove=hasRole(APPROVER_ROLES)` (includes system_admin), pending request diff, change-request history/counts/filtering, audit link when `AUDIT_ROLES` (includes system_admin); directory/details role gates unchanged. `CentreDetail.test.ts` (16 tests) covers correction form/verification/version/history/role hiding/stale/error/duplicate; dashboard targeted suites 43 passed.

### Restated problem
System_admin already has the same audited centre correction/contact-verification workflow as master_data_admin/approver roles through shared role constants and can use approvals/audit/centre detail. What remains is a product decision on whether "admin-level oversight where needed" means extra capabilities beyond existing approver/master_data rights (e.g. self-approval override, reassigning/closing requests, cross-entity audit/stock_count visibility) and authenticated browser/e2e validation.

### Acceptance criteria
1. system_admin can view centres and access approvals queue/decisions/audit — PASS (APPROVER_ROLES/INTERNAL_ROLES/AUDIT_ROLES gates; tests).
2. system_admin can propose corrections and use contact verification workflow on centre detail — PASS (`centres/[id]/page.tsx:118-120,156-163,286-297,348-355`; `CentreDetail.test.ts` covers approver/master-data/system-admin roles and non-approver hiding; 7 files, 43 passed).
3. Audited request workflow with current-vs-proposed, history, version and audit link for system_admin — PASS (pending request panel, change requests list/filter, audit href `/audit?entity=centre&entity_id=...`, correction banner link to approvals queue).
4. Admin-level oversight beyond existing approver/master_data rights (`where needed`) — DECISION NEEDED (`d-mda-261`; decide self-approval/override/reassign/force-close/audit scope and document).
5. Dashboard component tests for correction/verification workflows — PASS (16 CentreDetail tests + centre libs/pages 43 passed); authenticated e2e/browser 390/768/1440px NOT VERIFIED.
6. Targeted tests pass — PASS; backend unchanged baseline 632/3 skipped.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: verification/decision only; no schema/API change. | Oversight features (override/reassign/close) would need contract/audit design if chosen |
| API / schemas / services | change-request create/decision APIs (APPROVER_ROLES), contact-verification endpoints; centre detail/audit endpoints; backend tests `test_centres.py`, `test_centre_contact_verification.py` | Backend APIs support correction proposals, decisions, contact verification and audit; system_admin in APPROVER_ROLES/MASTER_DATA_ROLES/AUDIT_ROLES; no separate admin override endpoint/policy. | Broader official admin oversight policy undecided |
| Web dashboard | `dashboard/app/(app)/centres/[id]/page.tsx:118-120,156-163,177-297,348-355,401-407,414-575`; `components/CentreCorrectionForm.tsx`; `components/ContactVerificationPanel.tsx`; `lib/centre-correction.ts`; `lib/centre-requests.ts` | system_admin sees correction proposal form, pending request diff, verification panel actions, change request history/filters/paging, audit/version link, correction success banner; read-only roles see status/explanation without forms/actions. | Authenticated browser/e2e across roles/viewports; admin oversight scope decision |
| Mobile | — | Android unaffected; centre proposals from field app unchanged. | None |
| Tests / contracts / docs | `CentreDetail.test.ts` (16), `CentresPage.test.ts` (6), `CentresNarrowLayout.test.ts` (2), `lib/centre-correction.test.ts` (6), `centre-detail` (4), `centre-requests` (4), `centres-list` (5) | Targeted this session: dashboard **7 files, 43 passed**. Full dashboard 853 passed/1 pre-existing; full backend 632 passed/3 skipped (no code change). | Browser/e2e unavailable; admin oversight tests blocked on policy |

## Step 3. Options

1. **Verify existing shared workflow as PARTLY; record admin oversight policy in `d-mda-261` (chosen).** No code change.
2. **Define/implement broader admin oversight now (self-approval override, reassign/force-close, stock_count audit etc).** Requires PO/security policy for "where needed", audit/dual-control rules, API contract and UI/tests; explicitly undecided in tracker/open-items; rejected without decision.
3. **Give system_admin a separate workflow/role set now.** Duplicates existing APPROVER_ROLES/MASTER_DATA_ROLES paths and risks self-approval/privilege issues; not needed without policy.
4. **Add Playwright authenticated centre workflow specs.** Requires authenticated fixtures/accounts/safe data/browser stack unavailable; blocked.

## Step 4. Recommend

- [x] Option 1 chosen: system_admin correction/verification/approval/audit workflow is live via shared role constants and tested; broader oversight decision parked.
- [x] Buildable now: none remaining without oversight policy and browser environment.
- [x] Human decision needed: `d-mda-261` — define "admin-level oversight where needed": self-approval exception/override, reassign/close/cancel permissions, cross-entity audit/stock_count visibility, dual-control/audit requirements; coordinate with `MDA-250` admin recovery and `d-mda-301`/`d-rm-054`.
- [x] Environment limitation: authenticated browser/e2e 390/768/1440px across system_admin/master_data_admin/reporting_manager, PostgreSQL runtime, Android device not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read MDA-261 verdict, centre detail page, forms/panels, role constants and CentreDetail tests.
- Failure mode 1: system_admin cannot propose corrections/verify contacts — `canCorrect` MASTER_DATA_ROLES, `canVerify` APPROVER_ROLES both include system_admin; page renders forms/panels; tests cover roles; handled.
- Failure mode 2: unauthorized roles see correction/verify actions — read-only roles hide form and verification actions, copy explains; CentreDetail role tests pass; handled.
- Failure mode 3: claiming broader admin oversight delivered — explicitly DECISION under `d-mda-261`; no self-approval override added; handled.
- Permissions/scope/PII unchanged (no code change; role sets unchanged; phone masking/verification flows preserved). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/centres`, `/centres/[id]`, `/queue` approvals, `/audit`; no change this task.
- Normal system_admin: opens centre detail -> Propose correction form, Contact verification panel actions, pending diffs, change-request history, audit link; decision flows remain in approvals queue.
- Edge case: read-only roles see status/explanation only; correction validation/stale/error preserves values; verification expired/pending states show appropriate action.
- Unauthorized: role gates unchanged; no new endpoints/fields.
- Rollback: no code change.

## Step 7. Implement and validate

- No code change.
- Ran dashboard `npx vitest run components/CentreDetail.test.ts components/CentresPage.test.ts components/CentresNarrowLayout.test.ts lib/centre-correction.test.ts lib/centre-detail.test.ts lib/centre-requests.test.ts lib/centres-list.test.ts` -> **7 files, 43 passed**.
- Same-session full suites: full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**.
- Acceptance: AC1 PASS, AC2 PASS, AC3 PASS, AC4 DECISION, AC5 component PASS / browser,e2e NOT VERIFIED, AC6 PASS.
- Not run: authenticated browser/e2e 390/768/1440px, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only MDA-261 CSV row: status remains `Partly fixed`, batch `Batch 130`, commit unchanged blank, append Batch 130 verification.
- Append `d-mda-261` decision entry to decisions-needed.md.
- Append Batch 130 to remediation-progress.md; ledger row 43 -> PARTLY / Batch 130 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only MDA-261 row changed.
- Commit docs; resume task 44, MDA-278, batch 131.
