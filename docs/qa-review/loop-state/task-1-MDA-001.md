# Task 1 — MDA-001 (workbook row 145, G07, priority P1)

## Step 1. Understand

### Source evidence
- CSV row 145: `MDA-001, 145, G07, P1, Confirmed, None (no locations task), Locations require manual UUIDs`, prior status `Partly fixed`, batch `Batch 24`, note: "Kind-aware location form added; engineer user remains UUID entry because no role-safe active-user picker API is available. Warehouse uses a named active Stores picker."
- `docs/qa-review/review_results.jsonl` MDA-001:
  - C1 (Confirmed): location form originally used plain text Engineer user ID / Warehouse location ID inputs with no picker/search.
  - C2 (Confirmed): location table did not show names — rendered raw user/warehouse UUIDs.
  - C3 (Confirmed): cannot reliably create linked Van or Engineer from this screen because required link UUIDs are not discoverable.
  - C4 (Not a bug): "Van and Engineer created without typing IDs" is the acceptance outcome.
  - Open questions: picker data sources/API access for users and active store locations; whether table should display own ID; required fields per Kind.
- Related progress: Batch 24 added kind-dependent form controls (Engineer UUID input, Van active-Stores picker by `CODE · Name`); Batch 44 (MDA-003) added inline field errors/focus/value preservation; Batch 46 (MDA-005) added guidance; Batch 47 (MDA-006) added joined `user_name`/warehouse code/name display so the table no longer shows raw link UUIDs.

### Restated problem
Creating an Engineer kit location on `/inventory/locations` still requires typing the engineer's raw user UUID. Van kits now use a named active-Stores picker and the table shows friendly names, but the Engineer flow's picker remains unimplemented because no role-safe active-user lookup API exists for the inventory roles that can manage stock locations.

### Acceptance criteria (testable)
1. On `/inventory/locations`, an Engineer kit can be created by selecting/searching an active engineer user by name/employee code — no raw UUID typing; a Van can still be created via the named active-Stores picker.
2. The location table shows linked user/warehouse names (or readable fallbacks), not raw UUIDs.
3. The active-user lookup is role-safe: only approved roles can list eligible users, and returned fields expose no PII beyond the approved minimum (phone currently appears in `UserAdminOut`).
4. Backend link validation (active user, engineer kit uniqueness, wrong-kind) and inline/action error handling remain intact; labels/hints remain accessible.
5. Tests cover both pickers and the role restrictions; browser/e2e verification where environment permits.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | `backend/app/db/models` `User`, `UserStatus`, `StockLocation`, `UserRole`; migration `0019_stock_location_links.py`; MDA-013 duplicate-kit policy in `services/inventory.py:447-464`. | Active users and roles are persisted; stock locations link `user_id`/`warehouse_location_id`. | None for UX; no schema change needed unless a lookup index/view is added later. |
| API / schemas / services | `backend/app/api/v1/iam.py:26-33` `GET /v1/users` gated `require_system_admin`; `services/identity.py:502-516` `list_users_admin` searches name/phone/employee_code and returns `UserAdminOut` (`api_schemas/iam.py:16-26`, includes `phone`, `email`, `roles`, `team`). `backend/app/api/v1/reports.py:29-38,184-198` `GET /v1/reports/options` gated `require_report_viewer` (`REPORT_VIEW_ROLES` includes all `INVENTORY_ROLES`), active-only `ReportEngineerOption` (`api_schemas/reports.py:92-95`: `id`, `name`, `employee_code`); `services/reports.py:667-709` returns all active users for admins/inventory users. `backend/app/api/v1/inventory.py:968-1007` stock-locations list/create gated `require_inventory`; `services/inventory.py:419-469` `_validate_location_links` validates active user, wrong-kind, duplicate engineer kit. | `/v1/users` is admin-only and PII-rich, but `/v1/reports/options` already provides the approved minimal-field active-user list to inventory roles. | Gap was wiring that source into `/inventory/locations` and replacing UUID text inputs. |
| Web dashboard | `dashboard/app/(app)/inventory/locations/page.tsx:56` gate `INVENTORY_ROLES`; loads `/v1/stock-locations?include_inactive=true` and `/v1/inventory/availability` only (no user fetch); Engineer field in `components/LocationCreateForm.tsx:218-246` and `components/LocationEditForm.tsx:252-290` is a required UUID-pattern input with `LOCATION_LINK_HELP.engineer`; Van select uses active `stores` options (`LocationCreateForm.tsx:248-281`); table renders `locationLinkDisplay` (`page.tsx:262-264`, `lib/location-form.ts:117-139`). | Van can be created without typing IDs; Engineer still needs a UUID; table displays names/codes. | **Gap:** Engineer picker/search component fed by a role-safe user source. |
| Mobile | `android/` uses its own capture flows; backend `field_visitor` rules unchanged. | Not affected by dashboard picker. | None. |
| Tests / contracts / docs | Pre-fix `backend/tests/test_inventory_locations.py`, `test_location_links.py`, `test_g07_location_field_errors.py` (this session 9 passed); dashboard `LocationCreateForm.test.ts`, `LocationsPage.test.ts`, `LocationEditForm.test.ts`, `lib/location-form.test.ts`, `locations/actions.test.ts` (pre-fix this session 42 passed); route matrix `/v1/users` roles `['system_admin']`, `/v1/reports/options` roles `REPORT_VIEW_ROLES`, `/v1/stock-locations` roles `INVENTORY_ROLES`; `backend/tests/test_g13_reports_p1.py:208-303` asserts options role scope. | Existing tests covered kind-aware controls, validation/errors, display labels and role gates, but asserted UUID text input for Engineer. | Picker + options-failure/inactive-user tests added; no backend/API change or contract refresh needed. |

### Evidence commands run this session
- Backend: `python -m pytest tests/test_inventory_locations.py tests/test_location_links.py tests/test_g07_location_field_errors.py -q` → **9 passed** (3.66s).
- Dashboard: `npx vitest run components/LocationCreateForm.test.ts components/LocationsPage.test.ts components/LocationEditForm.test.ts lib/location-form.test.ts app/(app)/inventory/locations/actions.test.ts` → **5 files, 42 tests passed** (2.69s).
- Baseline from Phase 0 remains applicable (no tree changes for task yet): backend full 631 passed / 3 skipped; dashboard full 844 passed / 1 pre-existing failure.

## Step 3. Options

1. **Option A — park decision, no code change.** Assumed no role-safe active-user source exists. Rejected during review: `GET /v1/reports/options` already provides an approved minimal-field active-user list to all `INVENTORY_ROLES`; parking would leave the P1 outcome unmet.
2. **Option B — reuse existing `GET /v1/reports/options` active engineers (chosen).** The route is gated by `REPORT_VIEW_ROLES` (`reporting_manager`, `master_data_admin`, `system_admin`, `inventory_user`), resolves the actor from DB, filters to active users, and returns only `id`, `name`, `employee_code`. All `INVENTORY_ROLES` members (`inventory_user`, `master_data_admin`, `system_admin`) are covered and receive all active users. The locations page fetches options alongside locations/availability and feeds native required Engineer selects in create and edit forms. Pros: no new API/role/PII policy, no backend/contract changes, consistent with Batch 17/RM-081 minimal-field design; fails closed with a visible warning if options cannot load. Cons: inherited 500-option cap and no dedicated substring search beyond native select typeahead; identical names without employee codes could be hard to distinguish (backend still validates).
3. **Option C — add a new dedicated active-user picker endpoint.** Would add API/schema/route-matrix/contract/OpenAPI changes for the same data already exposed by `/v1/reports/options`; more surface than necessary.
4. **Option D — restrict Engineer-kit management to `system_admin`.** Would break `inventory_user`/`master_data_admin` location management capability and require policy approval; not needed.

## Step 4. Recommend

- [x] One option chosen: **Option B — consume `GET /v1/reports/options` in `/inventory/locations`, replace Engineer UUID text inputs with required named selects in create and edit forms**.
- [x] Listed **buildable now**: all changes are dashboard production code/tests only; backend validation and gates unchanged.
- [x] Listed **needs a human decision**: none blocking; inherited 500-option cap and future filterable-picker UX noted as non-blocking follow-up. Browser/Playwright and PostgreSQL runtime remain unavailable.

## Step 5. Independent review

1. First independent reviewer (`ses_d5602d30affeMhBGHTgIcLohPf`) reviewed the initial Option A park recommendation and returned **REVISE**, identifying `GET /v1/reports/options` as an existing role-safe minimal-field active-user source and flagging both create and edit Engineer UUID inputs as still unmet. Plan revised to Option B.
2. Second independent reviewer (`ses_d55fd5d8effeeC10e12XEoA6qg`) reviewed the implemented Option B change and returned **APPROVE**.
   - Failure modes checked as **handled**: role scoping for all three inventory roles (`services/reports.py:21-24,695-709`; dashboard `INVENTORY_ROLES` subset of `REPORT_VIEW_ROLES`); options-fetch failure keeps locations usable with alert banner (`page.tsx:97-108,188-192`, `LocationsPage.test.ts:209-216`); inactive/unavailable current engineer remains a selected fallback option (`LocationEditForm.tsx:82-86,279-292`, `LocationEditForm.test.ts:269-285`); select IDs/names/FormData/focus/inline errors preserved (`LocationCreateForm.tsx:118-123,227-249`; `LocationEditForm.tsx:149-155,265-293`); table cells still use `locationLinkDisplay` and no phone/email/PII reaches the page (`page.tsx:103-105,287,289`; `domain/types.ts:410-414`).
   - All five acceptance criteria **DONE**; edge cases and backward compatibility checked. Residual non-blocking notes: `REPORT_OPTIONS_LIMIT = 500` (inherited; documented limitation above normal scale), native select name-prefix typeahead rather than a dedicated substring filter, and identical names with null employee codes can be visually indistinguishable.
   - Correction to earlier draft evidence: `lib/location-form.test.ts` and `locations/actions.test.ts` were run (11 and 14 tests) but not modified by this task.

## Step 6. Impact analysis and dry run

- Callers/consumers of changed props: `LocationCreateForm` and `LocationEditForm` each have a single caller (`dashboard/app/(app)/inventory/locations/page.tsx`), updated to pass `engineers`.
- API/DB/contracts: none changed. `/v1/reports/options` is read-only, active-user filtered, gated `require_report_viewer`/`REPORT_VIEW_ROLES`, returns `id/name/employee_code`; page extracts only `engineers`. No PII/phone/email added. Android and backend validation unchanged.
- Security: page/actions remain `requireRole(INVENTORY_ROLES)`; all inventory roles receive all active engineers via `show_all_engineers` (`is_admin` or `inventory_user`). Service/workload callers still resolve actors; fetch failure catches to a warning rather than widening scope.
- Dry run:
  - Normal create Engineer: select kind Engineer -> choose `Field User (EMP-01)` -> submit FormData `userId=<id>`; create action validates UUID shape and POSTs `user_id`; 201 redirect.
  - Normal create Van: unchanged active Stores select.
  - Edit Engineer: current active user selected by value; inactive/unavailable current user shown as `${name} (inactive or unavailable)` and remains selected; backend still rejects saving an inactive link with inline `Choose an active user.`
  - Options fetch failure: locations/availability still render, warning alert appears, Stores/Van remain usable; Engineer select only placeholder (fail closed).
  - Table: names/codes shown; raw UUIDs remain only as option/control values, not visible link text.
- Migrations: none. Rollback: revert dashboard commit; backend untouched.

## Step 7. Implement and validate

Files changed (dashboard only):
- `dashboard/app/(app)/inventory/locations/page.tsx`: fetch `/v1/reports/options`, extract `engineers`, warning fallback, pass to create/edit forms.
- `dashboard/components/LocationCreateForm.tsx`: required active-engineer `<select name="userId">` with named/employee-code labels; no UUID text entry.
- `dashboard/components/LocationEditForm.tsx`: required active-engineer select plus inactive/unavailable current-link fallback option.
- `dashboard/lib/location-form.ts`: Engineer guidance updated to choose an active engineer by name/employee code.
- Tests: `LocationCreateForm.test.ts`, `LocationEditForm.test.ts`, `LocationsPage.test.ts` updated/expanded (active engineer pickers, FormData userId, error focus, inactive fallback, options-failure warning).

Validation:
- Targeted dashboard: `npx vitest run components/LocationCreateForm.test.ts components/LocationsPage.test.ts components/LocationEditForm.test.ts lib/location-form.test.ts app/(app)/inventory/locations/actions.test.ts` → **5 files, 44 tests passed**.
- Full dashboard: `npm run test` → **845 passed, 1 failed** (pre-existing unrelated `app/(app)/admin/models/actions.test.ts`, same as Phase 0 baseline 844/1; +1 new test).
- `npm run typecheck`, `npm run lint`, `npm run build` → pass.
- Backend targeted earlier: `test_inventory_locations.py`, `test_location_links.py`, `test_g07_location_field_errors.py` → 9 passed; backend unchanged after that.
- Root checks: `update_doc_counts.py --check` matches (634/170/143/173/229); `check_architecture_boundaries.py --strict-modules` unchanged 2 pre-existing dashboard violations; `check_pii.py --all` unchanged 7 pre-existing backend GSTIN findings.
- Acceptance criteria: 1 PASS (Engineer and Van named selects, no UUID typing); 2 PASS (table names/codes, readable fallbacks); 3 PASS (`/v1/reports/options` role-gated, active-only, `id/name/employee_code`); 4 PASS (backend validation/errors/a11y/focus retained); 5 PASS targeted/full tests (browser/e2e and PostgreSQL unavailable).

## Step 8. Commit the code

- Commit 1: `9e86a4c` — `fix(qa): MDA-001 replace location UUID entry with active engineer picker (batch 88)` (7 dashboard paths, explicit staging).
- Tracker `commit` field updated with `9e86a4c`.

## Step 9. Record, verify, commit

- Tracker row `MDA-001` (row 145): status `Fixed`, batch `Batch 88`, commit `9e86a4c`, note appended preserving prior note.
- Progress log: Batch 88 entry appended.
- Ledger row 1 updated to `FIXED`, batch 88, commit `9e86a4c`, attempts 1.
- CSV validation: 522 rows × 11 columns, original order, CRLF, only intended row changed.
- Commit 2: `docs(qa): record MDA-001 batch 88` (docs-only closeout; tracker, progress, ledger, task file).
