# Task 65 — RM-046 (workbook row 515, G12, priority P2)

## Step 1. Understand

### Source evidence
- Tracker RM-046 (`Open — P2 backlog`): confirmed/partly confirmed; not started in current remediation waves.
- Latest `review_results.jsonl` RM-046 overall `Partly confirmed`:
  - C1 backend CRUD exists for approval rules (`GET/POST/PATCH /v1/approval-rules`), delegations (`POST/GET /v1/approval-delegations`) and chains (`GET /v1/quotations/{id}/approvals`, `/v1/purchase-orders/{id}/approvals`) plus approval inbox/decision endpoints.
  - C2 rule administration gate is `MASTER_DATA_ROLES` (`require_approval_admin`: master_data_admin, system_admin) while BRD v1.0 role matrix assigns quote rules Configuration to Finance and master data Configuration to model/centre only; DEC-01 finance/commercial role separation required (no finance role exists).
  - C3 no dashboard UI for rules/delegations/chain: no approval-rules/delegations pages; approvals cards show current step only, no chain endpoint used.
  - C4 acceptance `Role decision then UI` unmet (DEC-01 pending; UI absent); consolidator P2; TODO g12-build-workspace; overlaps `d-rm-047`/`d-mda-133`/MDA-118.
- Existing loop decisions: `d-rm-047 / RM-047` (DEC-01 role model/finance scope; locked, links `MDA-133`/`RM-046`), `d-mda-133` (rules/delegations admin UI/finance audit visibility).

### Restated problem
Backend approval rules/delegations/chain APIs and current step display on quote detail exist, but RM-046 explicitly requires a role decision before UI: who administers approval rules/delegations and who may view chains (current backend gate MASTER_DATA_ROLES vs BRD Finance Configuration; DEC-01 undecided). Without that policy/role model, building rules/delegations admin UI would freeze undecided access/audit policy; therefore parked as decision-needed, no code.

### Acceptance criteria
1. Backend CRUD and chain APIs exist and tests pass — PASS (backend routes/tests; full backend 632 passed/3 skipped).
2. Rule administration gate vs BRD/DEC-01 role separation resolved — DECISION NEEDED (`d-rm-046` linking `d-rm-047`/DEC-01 and `d-mda-133`; current `require_approval_admin = MASTER_DATA_ROLES` conflicts with BRD Finance Configuration).
3. Dashboard rules/delegations admin UI and chain visibility for RM/roles — DECISION/OPEN pending role decision (no pages/callers; approvals cards current step only).
4. Acceptance `Role decision then UI` — DECISION NEEDED; no UI built before policy decision.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | Approval rules/delegations tables and endpoints exist | Backend stores rules/delegations and computes chains; no schema change this task. | Role policy/new finance role if DEC-01 Option A |
| API / schemas / services | `backend/app/api/v1/commercial.py:725-816,855-868` approval rules/delegations/chain routes; `deps.py` `require_approval_admin = MASTER_DATA_ROLES`; services approval decision/rules | Backend CRUD/chain APIs live; admin gate master_data_admin/system_admin; rules write conflicts with BRD Finance role expectation; no finance role in RoleCode. | Role decision DEC-01 and UI gate/testing follow-up |
| Web dashboard | `dashboard/app/(app)/commercial/**` register/approvals/finance/quotation detail; approval cards show current step; no rules/delegations pages or chain callers | No dashboard UI for rules/delegations admin; quote detail shows approval chain (manual/PO chain on quotation detail delivered under MDA-119? yes approval chains shown there) but RM cannot manage rules/delegations; inbox shows current step. | Rules/delegations admin UI, role model/gate, tests, links |
| Mobile | — | Android unaffected. | None |
| Tests / contracts / docs | Backend approval/commercial tests pass in full suite; dashboard commercial suites 4 files 19/25 passed same session | No rules/delegations UI tests exist because no UI; no policy tests for BRD Finance gate. | Tests after role decision/implementation |

## Step 3. Options

1. **Park as DECISION (chosen): resolve role model DEC-01/DEC-02 before building rules/delegations UI.** No code change; links existing decisions, no policy endorsed.
2. **Build rules/delegations admin UI gated `MASTER_DATA_ROLES` now.** Freezes current gate that conflicts with BRD v1.0 Finance Configuration; would need rework if DEC-01 adds finance/commercial roles; rejected without decision.
3. **Add finance/commercial role and gates now.** Requires RoleCode/model/seed/matrix/API/dashboard/BFF/tests/docs changes and security approval; DEC-01 undecided; rejected.
4. **Add read-only rules/chain page for RM only now.** Still requires deciding visibility/role matrix and whether RM may see delegations/rule config; part of same role decision; rejected.

## Step 4. Recommend

- [x] Option 1 chosen: DECISION needed on DEC-01 role model and rule/delegation administration/view permissions before UI.
- [x] Buildable now: none remaining without role/security decision (backend APIs already exist).
- [x] Human decision needed: `d-rm-046` (shared `d-rm-047`/DEC-01, `d-mda-133`) — role(s) administering approval rules/delegations, chain/rules visibility for RM/master_data/system_admin, whether new finance/commercial role(s) added, backend gate changes/audit and UI/tests plan.
- [x] Environment limitation: browser/PostgreSQL runtime not run (not the blocker).

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read RM-046 verdict, existing `d-rm-047`/`d-mda-133` decisions, route tree and backend gates.
- Failure mode 1: building UI on conflicting gate — avoided by parking decision; handled.
- Failure mode 2: duplicate decision entries — cross-references existing `d-rm-047`/`d-mda-133` and records only RM-046-specific role-before-UI gate; handled.
- Failure mode 3: claiming backend missing/ready wrongly — backend CRUD/chain routes exist; dashboard UI absent; accurately recorded; handled.
- Permissions/scope/PII unchanged (no code change). Verdict: **APPROVE** for DECISION/parked.

## Step 6. Impact analysis and dry run

- Callers/consumers: commercial approval rules/delegations APIs and dashboard commercial routes; no change this task.
- Normal case: backend APIs support rules/delegations/chain; admin gate currently master_data_admin/system_admin; dashboard has no rules/delegations pages; approvals cards current step only.
- Edge case: any new UI must match chosen role matrix and audit; no dead links before decision.
- Unauthorized: existing gates unchanged.
- Rollback: no code change.

## Step 7: Implement and validate

- No code change.
- Same-session backend approval/commercial tests passed (full backend 632 passed/3 skipped); same-session dashboard commercial suites **4 files, 19 passed** / **4 files, 25 passed**.
- Acceptance: AC1 PASS backend, AC2 DECISION, AC3 DECISION/OPEN, AC4 DECISION.
- Not run: rules/delegations UI tests (no UI), authenticated browser/e2e, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: DECISION/parked; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only RM-046 CSV row: status changes `Open — P2 backlog` -> `Decision needed — parked`, batch `Batch 152`, commit blank preserved, append Batch 152 decision note.
- Append `d-rm-046` cross-reference decision entry to decisions-needed.md linking `d-rm-047`/DEC-01 and `d-mda-133`.
- Append Batch 152 to remediation-progress.md; ledger row 65 -> DECISION / Batch 152 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only RM-046 row changed.
- Commit docs; resume task 66, RM-050, batch 153.
