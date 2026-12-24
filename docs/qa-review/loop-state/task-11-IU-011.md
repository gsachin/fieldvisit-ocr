# Task 11 — IU-011 (workbook row 12, G07, priority P2)

## Step 1. Understand

### Source evidence
- Tracker IU-011: `Partly fixed`, Batch 56. Note: `create-user` now sets exactly the requested `--role` list (fixing implicit `field_visitor` causing dual-role dev seed accounts); backend single-role boundary suite (4 tests) and dashboard explicit IU-011 access test added; `docs/qa-review/single-role-uat-verification.md` records automated evidence and pending live UAT protocol.
- Latest `review_results.jsonl` IU-011: overall `Partly confirmed`.
  - C1 reported QA account had both roles: Blocked (no roster/session).
  - C2 dual-role pass cannot prove single-role boundaries: Confirmed.
  - C3 dashboard/backend implement role-specific boundaries (endpoint-specific): As designed.
- Remaining gap: live authenticated single-role UAT (`inventory_user`-only and `field_visitor`-only direct URLs and API matrix) has not run; no approval to seed isolated stack, passwords must not be requested.

### Restated problem
A dual-role test account cannot prove `inventory_user`-only allowance and `field_visitor`-only denial. Batch 56 fixed the role-seeding root cause and added automated single-role boundary evidence. Live single-role browser/API UAT remains pending environment/authorization.

### Acceptance criteria
1. Exact-role account seeding no longer attaches implicit `field_visitor`; repeated `--role` supports intentional multi-role — PASS.
2. Automated evidence: `inventory_user`-only allowed inventory routes and masked cost / visible price; `field_visitor`-only denied `/inventory` and inventory management/ledger endpoints while permitted scoped reads are masked — PASS.
3. Dual-role pass is explicitly documented as non-proof — PASS (test and doc).
4. Live authenticated single-role UAT recorded for `inventory_user`-only and `field_visitor`-only direct URLs/API matrix — NOT VERIFIED (no authorized sessions/seeding approval).
5. Regression tests pass — PASS.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | `backend/app/cli.py` create-user role assignment | Batch 56 sets exact requested roles. | None |
| API / schemas / services | `backend/app/api/deps.py` role sets; `backend/app/api/v1/inventory.py` endpoint-specific `require_actor` vs `require_inventory`; `backend/tests/test_iu011_single_role_inventory_boundary.py` (4 tests); `backend/tests/test_cli.py` exact-role test | Endpoint-specific boundaries and automated tests present. | Live single-role account/session UAT |
| Web dashboard | `dashboard/infrastructure/auth.ts` `session.roles.some`; `dashboard/app/(app)/inventory/page.tsx:93` `requireRole(INVENTORY_ROLES)`; `dashboard/domain/access.test.ts` IU-011 test | Direct `/inventory` and nested routes allowed only for inventory roles; dual-role documented. | Live authenticated browser UAT |
| Mobile | — | Not affected: no mobile change; role sets live backend. | None |
| Tests / contracts / docs | `docs/qa-review/single-role-uat-verification.md`; targeted tests | Verification record exists with evidence table and pending live UAT protocol. | Live UAT rows pending |

## Step 3. Options

1. **Accept Batch 56 as PARTLY and record pending live single-role UAT (recommended).** No code change. Meets AC1-3,5; AC4 environment/authorization. Risk: none.
2. **Run local seed and browser UAT now.** Requires explicit approval because it migrates/seeds a database and creates accounts; no approval credentials/passwords available. Rejected for now.
3. **Treat dual-role test as sufficient.** Rejected: C2 confirmed; does not prove boundaries.

## Step 4. Recommend

- [x] Option 1 chosen: automated boundary evidence and seed fix live; live single-role UAT remains pending authorized sessions.
- [x] Buildable now: none remaining.
- [x] Human/environment need: authorized single-role sessions or approval to run documented DEV_SETUP seed on an isolated stack (no passwords in chat).
- [x] Product decision: none (role matrix already defined).

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned for this verification-only record).
- Failure mode 1: explicit-role CLI could break intentional multi-role accounts — repeated `--role` supported and test covers; `handled`.
- Failure mode 2: `field_visitor` might be denied reads that approved matrix permits — boundary suite asserts permitted scoped reads (masked) and 403 only on management/ledger routes; `handled`.
- Failure mode 3: documenting PARTLY could be mistaken for live UAT proof — doc and CSV note explicitly state live UAT pending/not run; `handled`.
- Permissions/scope/PII unchanged (no widening). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: CLI `create-user` (role assignment), backend role dependencies, dashboard access gates. No API contract/DB/mobile change in this batch.
- Normal case: `create-user --role inventory_user` yields exactly `inventory_user`; `/inventory` direct URL allowed; field-only direct URL denied while scoped reads allowed.
- Edge case: repeated `--role` creates intentional multi-role; dual-role passes inventory gate (documented as non-proof).
- Unauthorized: missing/invalid actor fail closed as before.
- Rollback: documentation-only validation; Batch 56 code preserved.

## Step 7. Implement and validate

- No code change.
- Ran dashboard `npx vitest run domain/access.test.ts` -> **33 passed** (includes IU-011 single-role test).
- Ran backend `.venv\Scripts\python.exe -m pytest tests/test_iu011_single_role_inventory_boundary.py tests/test_cli.py::test_create_user_sets_exact_requested_roles -q` -> **5 passed**.
- Acceptance: AC1 PASS, AC2 PASS, AC3 PASS, AC4 NOT VERIFIED (live UAT not run), AC5 PASS.
- Not run: authorized live single-role browser sessions/direct URLs, DEV_SETUP seeding, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only. Batch 56 code unchanged; tracker commit left blank.

## Step 9. Record, verify, commit

- Update only IU-011 CSV row: status stays `Partly fixed`, batch `Batch 98`, commit unchanged blank, append Batch 98 verification.
- No new decision entry (no product policy; live UAT blocker only).
- Append Batch 98 to `remediation-progress.md`; ledger row 11 -> PARTLY / Batch 98 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only IU-011 row changed.
- Commit docs; resume task 12, IU-019, batch 99.
