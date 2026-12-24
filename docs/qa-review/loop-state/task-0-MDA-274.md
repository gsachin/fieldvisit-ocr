# Task 0 — MDA-274 (workbook row 418, G08, priority V)

## Step 1. Understand

### Source evidence
- CSV row 418: `MDA-274, ..., Acceptance: Website Admin denial or matrix change`, prior status `Partly fixed`, note: "website_admin removed from centre nav/page/reads (Batch 1); write-route role policy still open."
- `docs/qa-review/review_results.jsonl` MDA-274 (Confirmed, duplicate of `MDA-263`/`MDA-269`):
  - C1: dashboard `INTERNAL_ROLES`/nav/page gates included `website_admin`, home route `/centres`, and backend reads/writes allowed active website_admin.
  - C2: approved BRD v1.0 §2.3 states Website = No for Centre master; control book §3.3 shows `—`; no approved delta grants access.
  - C3: acceptance "Pass." unmet; no denial role tests.
  - C4: verification-only `[V]` item, TODO `g08-validate`, duplicate root `MDA-263`/`MDA-269`.
- Related history: Batch 1 (`f148af9`) fixed `MDA-263`/`MDA-269` (dashboard `CENTRE_ROLES`, backend `CENTRE_READ_ROLES`); Batch 11 added `RM-058` write-role alignment (`CENTRE_WRITE_ROLES`, `require_centre_write`). Related IDs: `MDA-263`, `MDA-269`, `RM-058`, `MDA-275`, `G08`, `g08-validate`.

### Restated problem
Verification item checking that the approved BRD v1.0 §2.3 Centre master matrix is enforced for `website_admin` (denied) or, alternatively, that the role matrix was formally changed. At review time neither held. The live tree now denies `website_admin` in dashboard navigation/pages and all backend centre read/write routes while preserving allowed roles and Android `field_visitor` flows.

### Acceptance criteria (testable)
1. Approved BRD v1.0 §2.3 Centre master row is `Website = No` and no approved delta/addendum changes `website_admin` centre access.
2. Dashboard `website_admin` has no `/centres` nav link, cannot access `/centres` or `/centres/{id}` (`CENTRE_ROLES` excludes it), and its home route is not `/centres`; permitted roles retain centre access.
3. Backend centre read routes `GET /v1/centres`, `GET /v1/centres/{id}`, `POST /v1/centres/match`, `GET /v1/centres/{id}/contact-verification` return `403 FORBIDDEN` for an active `website_admin`-only actor.
4. Backend centre write routes `POST /v1/centres/proposals` and `POST /v1/centres/{id}/change-requests` return `403 FORBIDDEN` for active `website_admin` (and other disallowed roles); allowed write roles and approver-only contact verification issue/verify retain intended behaviour.
5. Role tests exist and pass for website_admin denial and permitted roles, and Android `field_visitor` centre read/proposal flows remain available.
6. No roles, data scope, PII exposure or approved BRD are changed by this task.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | `backend/app/db/models` role/user-role models (existing); no role schema changes. | Roles are persisted via `Role`/`UserRole`; test helper `test_centre_roles.py:27-37` exercises a website_admin-only account. | None — no migration required for enforcement. |
| API / schemas / services | `backend/app/api/deps.py:64-78` (`CENTRE_READ_ROLES`, `CENTRE_WRITE_ROLES`); `backend/app/api/deps.py:477-484` (`require_centre_read`, `require_centre_write`); `backend/app/api/v1/centres.py:38-43,55-60,93-96,127-131,137-143,252-259` (read/write gates); `centres.py:196-249` (`require_approver` for contact issue/verify). | `require_roles` resolves actor and reads DB roles (`deps.py:415-444`); `website_admin` is absent from both centre role sets, so all centre routes return 403 for website_admin-only actors. Permitted roles include field_visitor reads/writes and master-data/system-admin writes. | None. |
| Web dashboard | `dashboard/domain/access.ts:72-76,186-190,267` (`CENTRE_ROLES` excludes website_admin; nav and route access use it); `dashboard/app/(app)/centres/page.tsx:36` and `centres/[id]/page.tsx:59` (`requireRole(CENTRE_ROLES)`); `centres/[id]/page.tsx:120` and `actions.ts:48,145,177` gate correction/approver actions; `dashboard/domain/access.test.ts:176-192,225-239` asserts denial, allowed roles and `/notifications` home. | website_admin sees no centres nav link, is redirected by page guard, and cannot use correction/approver actions; allowed roles still open pages. | None. |
| Mobile | `android/` unchanged; backend `CENTRE_READ_ROLES`/`CENTRE_WRITE_ROLES` include `field_visitor`; `backend/tests/test_centre_roles.py:69-95` covers `FIELD_PHONE` reads and `test_mw20`/existing centre proposal tests cover app writes. | Android field app reads/proposes centres as field_visitor; dashboard website_admin denial does not break Android pre-fill. | None. |
| Tests / contracts / docs | `backend/tests/test_centre_roles.py:40-178` (read denial, permitted roles, write denial/allowed); `dashboard/domain/access.test.ts:176-192,225-270`; `dashboard/infrastructure/dashboard-guards.test.ts:69-70`; `architecture/route_authorization_matrix.json:185-281` centre route roles/scopes updated for MDA-263/MDA-269/RM-058. | Existing regression tests assert the accepted role matrix; route matrix reflects the gates; BRD v1.0 §2.3 remains unchanged. | No implementation gap; only no new task-specific test is added because existing tests directly cover the criteria. |

## Step 3. Options

1. **Option A — verify and close as fixed by shared root (recommended).** No production code change. Re-run `test_centre_roles.py`, dashboard `domain/access.test.ts` and `dashboard-guards.test.ts`; record the shared-root evidence and update tracker/progress. Files touched: task file, tracker, progress, ledger only. Pros: matches approved BRD, minimal risk, existing backend/dashboard regression tests cover all criteria. Cons: no fresh browser/e2e run (environment unavailable). Meets AC 1–6.
2. **Option B — formally change the matrix to grant website_admin centre access.** Requires an approved BRD/delta/addendum and PO decision; would require role changes, tests and docs. Pros: none for current approved baseline. Cons: contradicts approved BRD v1.0 §2.3/control book, introduces access without approval; not buildable safely now. Meets none of the current acceptance criteria; decision-gated.
3. **Option C — add a dedicated Playwright/e2e website_admin denial test.** Test-only change would require authenticated browser fixtures and reliable environment; current unit/domain/backend tests already cover denial. Pros: extra end-to-end confidence. Cons: no browser/account environment available to run it honestly; adds test without a behavior gap. Partially meets AC 5; not necessary for AC 1–4/6. Could be future verification backlog.

## Step 4. Recommend

- [x] One option chosen: **Option A — verify and close as fixed by shared root** (`MDA-263`/`MDA-269` Batch 1 + `RM-058` Batch 11; no code change).
- [x] Listed **buildable now**: targeted test verification and tracker/progress closure; all acceptance criteria already satisfied in live code.
- [x] Listed **needs a human decision**: only the alternative Option B if PO wanted to overturn approved BRD v1.0 §2.3 and grant website_admin centre access (not requested; no decision needed for Option A). Browser e2e/manual verification unavailable in this environment.

## Step 5. Independent review

Fresh sub-agent reviewer `ses_d5606c27fffeaKOYov83SJ7wpI` was given only the issue text, acceptance criteria, trace and recommendation. Verdict: **APPROVE**.

- **Failure mode 1 — dual-role union (`website_admin` + `field_visitor`)**: `ensure_roles` intersects DB roles with the required set, so union semantics apply; BRD v1.0 §2.3 states multiple roles receive the union. `test_centre_roles.py:27-37` strips the registration-default `field_visitor` to test website-admin-only. **handled** (provisioning caveat: website-admin-only accounts must remain free of `field_visitor`, as tests do).
- **Failure mode 2 — service/BFF/workload bypass**: `require_centre_read`/`require_centre_write` use `require_roles` → `require_actor` → `resolve_actor`; there is no `auth.kind == "service"` bypass (`deps.py:409-484`). Missing actor returns 401 `ACTOR_REQUIRED`; resolving website_admin returns 403; actor/body-phone mismatch rejects. **handled**.
- **Failure mode 3 — hidden nav only**: pages independently call `requireRole(CENTRE_ROLES)` (`centres/page.tsx:36`, `centres/[id]/page.tsx:59`); correction/verification actions gate `MASTER_DATA_ROLES`/`APPROVER_ROLES` (`actions.ts:48,145,177`); backend gates all routes. **handled**.
- **Failure mode 4 — alternate centre-bearing endpoints**: `GET /v1/change-requests` narrows non-approvers to own requester phone; decisions enforce `APPROVER_ROLES`; submissions visibility remains intentionally unchanged; no alternate centre-master path found. **handled**.
- **Failure mode 5 — malformed payload for disallowed role**: route dependencies resolve before body validation, so disallowed role gets 403; no write occurs. **handled**.
- Reviewer marked acceptance criteria 1–6 **Pass**; edge cases (empty roles, service/BFF missing actor, dual-role, Android field_visitor, admin) and backward compatibility checked; no simpler option than Option A. Reviewer could not execute backend pytest in its sandbox (Python/SQLAlchemy environment), so backend pass was confirmed by static inspection and by this task's own targeted run: **19 passed** (`test_centre_roles.py`, `test_centres.py`, `test_centre_contact_verification.py`).

## Step 6. Impact analysis and dry run

- Callers/consumers of changed (existing) symbols verified: `CENTRE_ROLES` consumed by `dashboard/domain/access.ts` nav/route config and centre pages; `CENTRE_READ_ROLES`/`CENTRE_WRITE_ROLES` consumed by `require_centre_read`/`require_centre_write` in `centres.py`; route matrix entries for all centre routes. No code changes for this task.
- DB/migrations: none; no schema or data change. Contracts: OpenAPI/routes unchanged. Mobile: `field_visitor` retained in backend read/write role sets, Android flows unaffected. Performance: none. Security: website_admin denied on reads/writes per BRD; allowed roles and approver-only verification retained. Rollback: not applicable (no code change; prior shared-root commits would be reverted separately only if policy changed).
- Dry run:
  - Normal: `master_data_admin`/`system_admin` write change request → 201 (tested `test_centre_roles.py:167-178`); permitted roles read/match → 200 (tested `:69-95`); inventory_user/manager read-only pages remain accessible.
  - Edge: service/BFF actor missing → 401 fail closed; actor resolves to `website_admin` → 403; dual-role union allowed by BRD; website_admin dashboard home → `/notifications` (tested `access.test.ts:225-239`).
  - Unauthorized: website_admin-only actor GET `/v1/centres`, GET `/v1/centres/{id}`, POST `/v1/centres/match`, GET contact-verification, POST proposals, POST change-requests → 403 `FORBIDDEN` (tested `test_centre_roles.py:40-66,98-178`); dashboard nav/path/detail denied (`access.test.ts:176-192`).
- Exact files/tests affected: none in production. Documentation/state only: task file, `docs/qa-review/remediation-status.csv`, `docs/qa-review/remediation-progress.md`, ledger.
- Migrations upgrade/downgrade: none.

## Step 7. Implement and validate

- Already-fixed verification path per Step 2: no new failing test needed because shared-root implementation exists and regression tests directly assert it.
- Test runs:
  - Backend: `pytest tests/test_centre_roles.py tests/test_centres.py tests/test_centre_contact_verification.py -q` → **19 passed** (3.72s).
  - Dashboard: `npx vitest run domain/access.test.ts infrastructure/dashboard-guards.test.ts components/CentresPage.test.ts components/CentreDetail.test.ts` → **4 files passed, 114 tests passed**.
- Production code/typecheck/lint/build: no files touched; Phase 0 baseline in this session recorded dashboard typecheck/lint/build pass, backend full `631 passed, 3 skipped`, dashboard full `844 passed, 1 pre-existing failure`.
- Acceptance criteria:
  1. PASS — BRD v1.0 §2.3 Centre master Website = No; no delta override found; control book §3.3 Website `—`.
  2. PASS — `CENTRE_ROLES` excludes website_admin; nav/route/pages use it; home `/notifications`; dashboard access tests pass.
  3. PASS — backend read routes return 403 for website_admin-only actor (`test_centre_roles.py:40-66`; 19-test run).
  4. PASS — write routes 403 for website_admin and disallowed roles, allowed admin write 201; contact issue/verify require_approver (`centres.py:196-249`, tests passed).
  5. PASS — `test_centre_roles.py` and dashboard access/guard tests pass; Android field_visitor retained in read/write role sets and tested.
  6. PASS — no role/scope/PII/BRD changes in this task; shared-root changes were already committed before loop.

## Step 8. Commit the code

- No code change for this task, so **Commit 1 skipped** (per Step 8). Shared-root commits already present: `f148af9` (Batch 1, MDA-263/MDA-269 read alignment) and `0dd250c` (Batch 11, RM-058 write alignment).
- CSV commit value remains unchanged/blank.

## Step 9. Record, verify, commit

- Tracker row `MDA-274` (row 418): status `Fixed`, batch `87`, commit blank, note appended preserving existing note.
- Progress log: Batch 87 entry appended.
- Ledger row 0 updated to `FIXED`, batch 87, attempts 1.
- CSV validation: 522 rows × 11 columns, original order, CRLF, only intended row changed.
- Commit 2: `docs(qa): record MDA-274 batch 87` (docs-only closeout).
