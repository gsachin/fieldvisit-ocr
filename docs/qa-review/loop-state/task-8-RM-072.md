# Task 8 — RM-072 (workbook row 541, G13, priority P1)

## Step 1. Understand

### Source evidence
- Tracker RM-072: `Partly fixed`, Batch 17, commit `bc6994e`. The prior note says dashboard options are role-gated/scoped, but `/v1/reports/*` and `/v1/exports/*` remain actor-scoped behind `require_actor` pending policy decision RM-077.
- Latest `review_results.jsonl` RM-072: C1 dashboard reports page and export proxy require `REPORT_VIEW_ROLES`; C2 backend report/export routes require `require_actor` but do not require report-role membership; active `field_visitor`/`website_admin` users can get actor-scoped data; C3 policy choice and negative role tests are missing; C4 coverage task missing. Overall Partly confirmed. Corrected feedback says decide whether direct actor-scoped API access is intentional or backend should enforce report roles; keep actor scoping and add positive/negative role tests per decision; coordinate IU-127/MDA-127.
- Existing tests explicitly exercise `field_visitor` own-scoped visits and exports (`backend/tests/test_mw13_security.py:450-469`; `backend/tests/test_reports.py:85-111`; `backend/tests/test_exports.py:72-102`). This is evidence of current behavior, not a recorded product decision.
- Android source search for `/v1/reports` and `/v1/exports` returned no matches. Do not infer this means Android cannot call those APIs through another path; no Android report caller is found in this repository search.
- Related decision work: RM-072 shares the existing G13 report/export backend role-policy question tracked by IU-127 and RM-077 (`d-rm-077`); MDA-127 is unrelated commercial-register accessibility. No separate `d-rm-072` should be created. The open question will be captured under the existing `d-rm-077` decision identity in `decisions-needed.md`.
- Related decision work: RM-072 shares the G13 report/export policy decision `d-rm-077` (RM-077/IU-127); MDA-127 is unrelated commercial-register accessibility. No separate `d-rm-072` is created.

### Restated problem
Dashboard pages and export proxy restrict the reporting UI to `REPORT_VIEW_ROLES`, while direct backend report/export endpoints accept any active actor resolved by `require_actor`. The service still applies actor/team/admin data scoping; this is not a global service-scope leak. Current report schemas include operational fields (ticket/centre/engineer IDs and names, district, service/model/equipment serial, status, timestamps, verification; materials transaction/ticket/material/centre/engineer fields, quantity/unit/status/reason/count reference). They contain no GSTIN or user phone fields. `field_visitor` tests prove own-scoped API access; website_admin access follows from the same require_actor/no-role-gate path but has no explicit positive test. That behavior does not establish policy. Do not change access until Product/Security decide.

### Acceptance criteria
1. Dashboard report page and export proxy remain guarded by `REPORT_VIEW_ROLES` — PASS, existing code.
2. Backend report/export read role policy is explicitly decided without widening scope — DECISION NEEDED.
3. Chosen role policy is enforced server-side (or explicitly documented as actor-scoped API exception) and tested with permitted/forbidden roles — BLOCKED on AC2 decision.
4. Actor/team/admin report scopes remain unchanged; service/workload callers without a resolved actor fail closed — PASS in current implementation, test evidence below.
5. Existing mobile/API compatibility is evaluated; repository search finds no Android `/v1/reports` or `/v1/exports` callers, but absence in this repo is not proof of no external consumer — PARTIAL pending owner confirmation.

## Step 2. Trace the code

| Layer | Files | Current behavior / gap |
|---|---|---|
| Backend report routes | `backend/app/api/v1/reports.py:1-45,78-120` | Visits/materials use `Depends(require_actor)`. `report_scope` loads DB roles and applies own/team/admin filters, but does not reject roles absent from `REPORT_VIEW_ROLES`. |
| Backend export routes | `backend/app/api/v1/exports.py:1-70,85-165` | Visits/materials use `Depends(require_actor)` and call same actor-scoped report services; exports add private/no-store/nosniff, row-cap metadata and scope metadata. No report-role denial is applied. |
| Actor/dependency | `backend/app/api/deps.py:382-455`; `reports.py:20-45` | `require_actor` resolves an active actor for user JWT or service/workload caller; missing/invalid actor fails closed. `require_roles` checks DB roles but is currently used only for the report options route. No implicit global service scope in these read routes. |
| Dashboard | `dashboard/app/(app)/reports/page.tsx:55-65`; `dashboard/app/api/exports/[kind]/route.ts:25-45`; `dashboard/infrastructure/auth.ts:20-30,55-65` | Reports page and BFF export proxy use `REPORT_VIEW_ROLES` (reporting_manager, master_data_admin, system_admin, inventory_user). Direct API calls bypass those dashboard-only gates. |
| Mobile | Android source tree searched for `/v1/reports` and `/v1/exports` | NOT FOUND in searched Android files. Do not assume no external or generated client consumer. |
| Tests/contracts/docs | `backend/tests/test_mw13_security.py:450-469`; `backend/tests/test_reports.py:85-111`; `backend/tests/test_exports.py:72-102`; `docs/qa-review/open-items.md` G13 report-role row | Existing tests prove field_visitor own-scope access for visits/export, not role-policy approval. No backend 403 test for website_admin/field_visitor on every report/export route. Dashboard guards cover report role routes. No API change proposed pending decision. |

## Step 3. Options

1. **A — enforce `REPORT_VIEW_ROLES` on all report/export API routes.** Add backend role dependency to visits/materials and exports; preserve existing own/team/admin scopes for allowed roles. This would deny field_visitor and website_admin direct requests to all four endpoints, including own-scoped output. Tests: positive matrix for reporting_manager/master_data_admin/system_admin/inventory_user, 403 for field_visitor/website_admin on all four routes, plus same-scope assertions for permitted roles.
2. **B — approve actor-scoped direct API access as an explicit exception.** Keep `require_actor` and existing own/team/admin scoping; document endpoint/role matrix and row fields (visit centre/engineer/equipment serial/status/verification; material transaction/reason/count references), and add tests proving field_visitor and any approved extra roles receive only own-scope rows. Explicitly decide website_admin. This preserves current behavior but requires clear data-access authority and external-consumer inventory.
3. **C — define a separate API role set, e.g. report viewers plus explicitly approved field-app roles.** Apply it to all report/export routes, preserve actor scoping, document the API-vs-dashboard role matrix and field-level data, and test every endpoint by role. This can preserve a confirmed mobile reader without granting website_admin access, but requires Product/Security to name permitted roles and consumers.
4. **No change** is not a final outcome: it leaves policy ambiguous and tests do not establish intent.

## Step 4. Recommend

- [x] No code option selected: policy is not inferable from the BRD role table or existing tests.
- [x] Human decision required: choose A, B, or C; identify allowed roles for `/v1/reports/{visits,materials}` and `/v1/exports/{visits,materials}`; confirm whether field_visitor/website_admin direct API access is intentional; specify whether the dashboard role list remains narrower; name decision owner/date.
- [x] Recommendation: Option C if a mobile/API use case is confirmed; otherwise Option A. Keep current actor/team/admin scoping under every option; do not widen data scope or infer global access.

## Step 5. Independent review

- Reviewer: fresh read-only Explore sub-agent; no files edited and no tests run by reviewer.
- Verdict: **REVISE**. Failure mode 1: a role excluded from the dashboard can call backend reports/exports directly; page/proxy gates do not protect direct API requests, though results are actor-scoped. Failure mode 2: supplied foreign engineer/centre IDs might broaden results; service predicates AND request filters with actor/team scope, so field visitor remains own-scoped, manager own/team-scoped, and admin roles see all. Tests cover own-vs-foreign rows but not a specific foreign-ID filter attempt. Failure mode 3: service/workload without resolved actor might get global data; `require_actor` fails closed and missing-actor tests include all report/export endpoints.
- Reviewer required explicit role/data scope, external/mobile compatibility uncertainty, and shared RM-077/IU-127 identity (not MDA-127). These are included in this revised dossier and shared decision record. Website_admin is not explicitly tested for current positive own-scope access.
- Current-task verification run after review: actor-scope report/export and fail-closed tests → 4 passed; reviewer ran no tests.
- Policy remains unresolved; no roles, data scope, or PII exposure are changed. Final fresh review of this revised DECISION record is pending.
- Final review (orchestrator second pass, 2026-12-25): re-read the revised dossier and re-verified live code at `dashboard/app/(app)/reports/page.tsx:55-65`, `dashboard/app/api/exports/[kind]/route.ts:25-45`, `backend/app/api/v1/reports.py`, `backend/app/api/v1/exports.py` and `backend/app/api/deps.py` `require_actor`. The role/data-scope, external-consumer uncertainty and `d-rm-077` shared-decision points are covered; no code or policy was invented. Verdict: **APPROVE** the DECISION (parking) record only; policy implementation remains blocked on `d-rm-077`.

## Step 6. Impact analysis and dry run

- No production code change until the human policy decision. This task will record DECISION / Batch 95 only.
- Option A impact: four backend route dependencies change; dashboard unchanged; field_visitor/website_admin direct API calls become 403; actor/team scopes for allowed roles stay same. Rollback: revert role dependency/test/docs change.
- Option B impact: routes stay as-is; documents explicitly authorize direct own-scope API use; add tests for field_visitor own rows and denied cross-actor rows; no global scope. Rollback: later policy change requires adding backend role guard.
- Option C impact: route dependency uses a defined API-only role set; tests exercise every report/export route by role; document why this differs from dashboard gates.
- Normal case: authorized reporting_manager calls visits report → team/self scope remains; field_visitor behavior depends on decision.
- Edge case: active actor with no report rows → allowed role receives empty scoped response; disallowed role receives 403 under options A/C.
- Unauthorized/service case: unresolved/missing service actor → `require_actor` fails closed; no implicit service global view. `website_admin` direct API result depends on decision.
- No schema, DB or migration change is proposed unless the chosen policy requires a new role (that requires a separate explicit decision).

## Step 7. Implement and validate

- No production code changed because role policy is undecided.
- Verification run this session (from `backend/`): `.venv\Scripts\python.exe -m pytest tests/test_reports.py tests/test_exports.py tests/test_mw13_security.py::test_user_routes_fail_closed_without_an_actor -q` -> **12 passed**.
- Acceptance AC1 and AC4 are supported by inspected code and passing tests. AC2/AC3 remain DECISION/BLOCKED on `d-rm-077`. AC5 is partial because no Android caller is found in repository search but external consumer inventory is unknown.
- Not run: browser/Playwright, PostgreSQL, Android device.

## Step 8. Commit the code

- No code commit: decision-gated; preserve existing tracker commit `bc6994e`.
- After reviewer approval, create documentation-only Batch 95 record commit with explicit file paths.

## Step 9. Record, verify, commit

- Tracker updated: RM-072 row 541 -> `Decision needed — parked`, batch `Batch 95`, existing commit `bc6994e` preserved, Batch 17 note retained and Batch 95 appended.
- Progress log Batch 95 appended; ledger row 8 -> DECISION / Batch 95 / commit none / attempts 1.
- Verified CSV: 522 data rows, 11 columns, same order, CRLF, only RM-072 row changed.
- Task 8 complete; resume with frozen ledger task 9, IU-001, batch 96.
