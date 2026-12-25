# Task 37 — MDA-148 (workbook row 292, G07, priority P2)

## Step 1. Understand

### Source evidence
- Tracker MDA-148 (`Partly fixed`, Batch 53): automated persona/accessibility regression coverage and a recorded verification protocol added; manual usability sessions remain blocked. Dashboard tests explicitly cover inventory_user read-only pricing (commercial controls locked/disabled, cost hidden, stock fields enabled, role hint), master_data_admin commercial pricing create/update payloads (sale/cost/GST/HSN/chargeable), forged commercial fields stripped for inventory_user, field_visitor/website_admin Materials nav/route exclusion, detail persona checks, and role=alert/status announcements. `docs/qa-review/materials-usability-verification.md` records automated evidence and pending manual protocol (per-persona tasks/budgets, 390/768/1440px, keyboard-only, axe, screen-reader, scanner hardware, Android field navigation) explicitly Pending because no authenticated QA accounts/safe data, browser session, scanner/AT or Android device are available.
- Latest `review_results.jsonl` MDA-148 overall `Confirmed`:
  - C1 usability not established: no authenticated/mobile/keyboard/scanner/screen-reader test results recorded for Materials.
  - C2 persona checks (inventory_user understands read-only pricing; master_data_admin completes pricing changes; field_visitor not exposed to inaccessible master-data navigation) not verified/recorded.
  - C3 required outcome `Results recorded` unmet.
  - C4 automated usability/accessibility regression cover absent (delivered Batch 53, verified this batch).
- Overlaps G07 tasks; `docs/qa-review/materials-usability-verification.md` is the recorded protocol/evidence file.

### Restated problem
Automated regression cover for the three Materials personas and accessibility announcements exists and passes, and a documented manual usability/a11y protocol is recorded. The manual task-based usability sessions, scanner/screen-reader/axe-on-authenticated-pages/Android/real-browser checks cannot be executed here because no authenticated QA accounts, safe dataset, browser session, scanner, AT or Android device are available. No manual results are fabricated.

### Acceptance criteria
1. Authenticated/mobile/keyboard/scanner/screen-reader usability results recorded — NOT VERIFIED: manual sessions remain Pending/blocked; automated evidence only.
2. Persona checks: inventory_user read-only pricing comprehension; master_data_admin pricing-change completion; field_visitor/website_admin nav/route exclusion — automated regression checks PASS (150 targeted tests); manual task-time/comprehension evidence NOT VERIFIED.
3. Required outcome `Results recorded` — PARTIAL: automated evidence + repeatable protocol recorded in `docs/qa-review/materials-usability-verification.md` (updated Batch 124 re-verification); manual session results pending.
4. Automated usability/accessibility regression cover for these personas — PASS (`MaterialForm`, `MaterialsPages`, `inventory/materials/actions`, `domain/access`, `NavLinks`, `dashboard-guards`, `lib/material-form`, `lib/materials-list`; 8 files, 150 passed).
5. Automated full dashboard/typecheck/lint/build regression — PASS (full dashboard **853 passed, 1 failed** pre-existing `admin/models/actions.test.ts` only; prior typecheck/lint/build pass unchanged since no production code change).

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: usability verification/automation only; no schema change. | None |
| API / schemas / services | — | Not affected: no API change; persona flows already implemented/tested by backend material tests. | None |
| Web dashboard | `dashboard/components/MaterialForm.tsx`; `dashboard/components/MaterialsPages` behavior in `dashboard/app/(app)/inventory/materials/**`; `dashboard/app/(app)/admin/materials/**`; `dashboard/domain/access.ts`; `dashboard/components/NavLinks.tsx`; `dashboard/infrastructure/dashboard-guards.test.ts` | Automated persona/accessibility tests cover inventory_user read-only sale/GST with cost hidden and locked commercial fields, master_data_admin commercial pricing create/update payloads, forged fields stripped for inventory_user, nav/route exclusion for field_visitor/website_admin, keyboard shortcut/hints, error/status roles and opening-stock/adjust-stock role differences. | Manual usability/AT/browser/Android sessions still unavailable |
| Mobile | `android/` field workflow | Not changed; field engineer barcode/Android navigation usability requires device/runtime not available. | Manual Android verification pending |
| Tests / contracts / docs | `docs/qa-review/materials-usability-verification.md` (record + Batch 124 re-verification appended); dashboard tests 8 files / 150 passed | Targeted this session: 150 passed; full dashboard 853 passed/1 pre-existing; full backend 632 passed/3 skipped (unchanged). | Manual protocol rows remain Pending until QA accounts/safe data/devices available |

## Step 3. Options

1. **Keep Partly fixed; re-verify automated evidence and update the usability verification record with Batch 124 results; manual sessions remain blocked (chosen).** No production code change; no fabricated manual results.
2. **Run/record manual persona usability sessions now.** Requires authenticated QA accounts per role, sanitized representative Materials data, real browser/scanner/screen-reader/Android devices and observers; none supplied in this environment. Blocked, not rejected.
3. **Add Playwright authenticated persona suite now.** Harness only covers unauthenticated login a11y; authenticated role sessions/safe data/fixtures are missing; would not replace manual task-based usability anyway. Blocked.
4. **Mark Fixed based on automated evidence alone.** Would overclaim manual usability/scanner/AT results required by C1-C3; rejected.

## Step 4. Recommend

- [x] Option 1 chosen: automated persona/accessibility regression cover and protocol/record are solid; manual usability remains pending and explicitly not claimed.
- [x] Buildable now: automated re-verification and record update (done this batch); no further buildable work without QA accounts/data/devices.
- [x] Human/QA owner action needed (`d-mda-148`): supply authenticated QA accounts per role, safe non-production Materials dataset, browser/scanner/screen-reader/Android setups; execute and record protocol rows; file defects for failures.
- [x] Environment limitation: authenticated browser 390/768/1440px, axe on authenticated screens, scanner, screen reader, Android device, PostgreSQL runtime.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read MDA-148 verdict, usability verification record, persona tests and access/guard tests.
- Failure mode 1: claiming manual usability passed without evidence — record keeps all row results Pending and task explicitly marks AC1/AC2 manual NOT VERIFIED; handled.
- Failure mode 2: automated coverage claimed but tests stale/missing — ran 8 files directly: 150 passed; counts/paths match record; handled.
- Failure mode 3: record drift from current batch/test counts — appended Batch 124 re-verification section with exact commands/results; handled.
- Permissions/scope/PII unchanged (no production code change; role guard tests pass). Verdict: **APPROVE** for PARTLY pending manual sessions.

## Step 6. Impact analysis and dry run

- Callers/consumers: QA/verification process and docs record; no application code/API changes.
- Normal case: automated tests re-run pass; record lists protocol, budgets, devices, pending matrix and blockers.
- Edge case: future QA session should update matrix rows only with observer/date/device/task time/interactions/errors/evidence; then update tracker status.
- Unauthorized/PII: no new data; QA accounts/safe data not present; no secrets requested/stored.
- Rollback: docs-only verification record append; no production impact.

## Step 7. Implement and validate

- No production code change; appended Batch 124 re-verification section to `docs/qa-review/materials-usability-verification.md`.
- Ran dashboard `npx vitest run components/MaterialForm.test.ts components/MaterialsPages.test.ts domain/access.test.ts components/NavLinks.test.ts infrastructure/dashboard-guards.test.ts` -> **5 files, 124 passed**.
- Ran dashboard `npx vitest run "app/(app)/inventory/materials/actions.test.ts" lib/material-form.test.ts lib/materials-list.test.ts` -> **3 files, 26 passed**.
- Combined targeted **8 files, 150 passed**.
- Same-session full suites: full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**; typecheck/lint/build passed with no code change since Batch 121.
- Acceptance: AC1 NOT VERIFIED manual (automated evidence recorded), AC2 automated PASS / manual NOT VERIFIED, AC3 PARTIAL, AC4 PASS, AC5 PASS.
- Not run: manual persona usability sessions, real browser 390/768/1440px, axe authenticated pages, screen reader, scanner hardware, Android field app, PostgreSQL runtime.

## Step 8. Commit the code

- No production code commit: verification/record-only plus usability record documentation; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only MDA-148 CSV row: status remains `Partly fixed`, batch `Batch 124`, commit unchanged blank, append Batch 124 verification.
- Append `d-mda-148` decision/blocker entry to decisions-needed.md (manual usability execution prerequisites/owner).
- Append Batch 124 to remediation-progress.md; ledger row 37 -> PARTLY / Batch 124 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only MDA-148 row changed.
- Commit docs; resume task 38, MDA-174, batch 125.
