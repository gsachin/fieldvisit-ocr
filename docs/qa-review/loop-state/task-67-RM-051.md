# Task 67 — RM-051 (workbook row 520, G08, priority P2)

## Step 1. Understand

### Source evidence
- Tracker RM-051 (`Partly fixed`, Batch 70): centres page has accurate `Centre directory` heading/subtitle, labelled filters/status select, Clear filters, role/action scope note on detail and existing correction/history/verification UI; `How centre records work` disclosure and full screen-reader/E2E pass remain.
- Latest `review_results.jsonl` RM-051 overall `Confirmed`:
  - C1 centres page had no role/scope line (read-only for RM, who may edit, data scope).
  - C2 no `How centre records work` disclosure explaining corrections via Centre approvals/proposal workflow and no `/queue` link.
  - C3 `Approved` and `v1` undefined (title `Approved centres`, column Approved, row `v{version}`).
  - C4 `Text present` acceptance unmet; consolidator P2.
- Live before this batch: directory already had correct heading, role-safe subtitle, labelled search/status/sort filters, semantic table, empty states, detail correction/history/verification UI.

### Restated problem
The centre directory did not explain role permissions, correction workflow, version/approval meanings or where corrections are reviewed. This batch adds a role-aware scope note and `How centre records work` disclosure defining v1/v2/Approved/correction flow with a reviewer-role-gated link to Centre approvals queue (read-only roles see plain text, avoiding `/no-access` dead links). Full authenticated screen-reader/E2E visual pass remains unavailable.

### Acceptance criteria
1. Role/scope line on centres directory — PASS this batch `11d9837`/`139743a`: master_data_admin/system_admin see `You can open a centre and propose corrections.`; reporting_manager/approver roles see `Review change requests in the Centre approvals queue.`; inventory_user/read-only sees `Read-only centre directory for your role.` plus approved-record explanation; test covers reporting_manager, inventory_user, master_data_admin.
2. `How centre records work` disclosure and queue link — PASS: disclosure defines record origin, corrections/approval/version, Approved/Updated; `/queue?status=pending` link rendered only when `canReviewRequests` (approver roles); read-only inventory_user sees plain text with no dead queue link.
3. Define `v1/v2` version and `Approved` column (IST) — PASS: disclosure states approved corrections increment version `(v1, v2, …)` and Approved shows when current version approved (IST), Updated latest change.
4. Component tests/typecheck/lint/build — PASS (CentresPage 7, CentreDetail 16, CentresNarrowLayout 2, centres-list 5 -> targeted 4 files 30 passed; full dashboard 856 passed/1 pre-existing; typecheck/lint/build pass); full screen-reader/E2E pass NOT VERIFIED.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: UI copy/disclosure only; no schema/API change. | None |
| API / schemas / services | — | Not affected. | None |
| Web dashboard | `dashboard/app/(app)/centres/page.tsx:6-11,38-46,117-180` (role-aware note + disclosure + role-gated queue link); `components/CentresPage.test.ts` updated auth mock + role/disclosure/link tests; `CentresNarrowLayout.test.ts` auth mock exports | Directory shows role scope note, records/version/approval help disclosure and reviewer-only queue link; permissions/behavior unchanged. | Authenticated screen-reader/E2E visual pass unavailable |
| Mobile | — | Android unaffected. | None |
| Tests / contracts / docs | `CentresPage.test.ts` (7), `CentreDetail.test.ts` (16), `CentresNarrowLayout.test.ts` (2), `lib/centres-list.test.ts` (5), `lib/centre-correction.test.ts`, `centre-detail`, `centre-requests` | Targeted this session: **4 files, 30 passed** (pre-fix new test failed); full dashboard **856 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); typecheck/lint/build pass. Backend unchanged 632/3 skipped. | Screen-reader/E2E unavailable |

## Step 3. Options

1. **Add role-aware scope note + records disclosure now (chosen).** Test-first copy/help UI using existing role constants; no API/permission change; satisfies text/definition/queue-link criteria.
2. **Link queue unconditionally for all roles.** Dead link for inventory_user/read-only roles (queue requires APPROVER_ROLES); rejected and fixed via `canReviewRequests` gate.
3. **Link directly to correction form from disclosure.** Detail correction form is role-gated and needs selected centre; copy points to Propose correction on centre detail; no dead link.
4. **Document only / park.** Acceptance explicitly requires text present and buildable; implemented.

## Step 4. Recommend

- [x] Option 1 chosen: role scope + records disclosure delivered; remaining only authenticated screen-reader/E2E visual verification.
- [x] Buildable now: done this batch; no other buildable item.
- [x] Human decision needed: none blocking for RM-051 copy; browser/AT verification remains environment limitation.
- [x] Environment limitation: authenticated browser/AT 390/768/1440 screen-reader/E2E pass not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read RM-051 verdict, centres directory page/mocks/tests.
- Failure mode 1: role copy wrong for inventory_user/read-only — role booleans from MASTER_DATA_ROLES/APPROVER_ROLES; read-only branch says read-only directory + open centre; tests cover manager, inventory_user, master_data_admin; handled.
- Failure mode 2: queue link dead-ends for non-approver — link gated by `canReviewRequests`; inventory_user test asserts no `/queue?status=pending` link; handled.
- Failure mode 3: disclosure definitions inaccurate — version increment and Approved IST wording match approved-record behavior and `formatDateTime` IST; handled.
- Permissions/scope/PII unchanged (copy/help only; page gate CENTRE_ROLES unchanged). Verdict: **APPROVE** for PARTLY pending AT/E2E.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/centres` directory header/help content; no API change.
- Normal master_data_admin/system_admin: sees propose-corrections role note and disclosure with queue link; reporting_manager sees review note + queue link; read-only inventory_user sees read-only note + explanation and plain queue text (no link).
- Edge case: filters/table/empty states unchanged; disclosure collapsed by default.
- Unauthorized: page gate unchanged; no new links to restricted pages for non-permitted roles.
- Rollback: revert commits `11d9837`/`139743a`; no data/migration impact.

## Step 7: Implement and validate

- Test-first: updated `CentresPage.test.ts` auth mock/role copy test; ran `npx vitest run components/CentresPage.test.ts` -> **1 failed, 6 passed** before implementation.
- Implemented role-aware scope note + disclosure + role-gated queue link in `centres/page.tsx`; updated `CentresNarrowLayout.test.ts` auth mock exports.
- Ran targeted `npx vitest run components/CentresPage.test.ts components/CentreDetail.test.ts components/CentresNarrowLayout.test.ts lib/centres-list.test.ts` -> **4 files, 30 passed**; follow-up role-gate test run CentresPage/NarrowLayout **2 files, 9 passed**.
- Full dashboard -> **856 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only). `npm run typecheck`, `npm run lint`, `npm run build` pass.
- Backend unchanged; same-session full backend baseline **632 passed, 3 skipped**.
- Acceptance: AC1 PASS, AC2 PASS, AC3 PASS, AC4 tests/build PASS / screen-reader,E2E NOT VERIFIED.
- Not run: authenticated browser/AT 390/768/1440 screen-reader/E2E visual pass, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- Code commits: `11d9837` `fix(qa): RM-051 centres role scope and record help (batch 154)` + `139743a` `fix(qa): RM-051 gate approvals queue link to reviewer roles (batch 154)` — 3 files (`centres/page.tsx`, `CentresPage.test.ts`, `CentresNarrowLayout.test.ts`).

## Step 9. Record, verify, commit

- Update only RM-051 CSV row: status remains `Partly fixed`, batch `Batch 154`, commit `139743a` (latest), append Batch 154 verification.
- No new decision entry: remaining is environment AT/E2E verification only; copy/link delivered.
- Append Batch 154 to remediation-progress.md; ledger row 67 -> PARTLY / Batch 154 / commit `139743a` / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only RM-051 row changed.
- Commit docs; resume task 68, RM-053, batch 155.
