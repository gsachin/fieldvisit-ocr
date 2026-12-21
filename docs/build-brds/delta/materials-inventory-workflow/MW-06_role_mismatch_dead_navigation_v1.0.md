# MW-06 — Role mismatch, truthful navigation and canonical Materials route

**Type:** Defect · **Severity:** High · **Platform:** Dashboard (auth constants, nav, routes/actions) + Backend gates · **Wave:** 0  
**Decisions:** DEC-02 · **Depends on:** MW-13 (service bypass removed) · **Blocks:** MW-01 (inventory_user access), MW-04 (field permissions)  
**Screen blueprint:** S1, S2, S3 (master spec §6) · **Applies:** UX-02, UX-03, UX-07 (definitions master spec §2)  
**Index:** [00_Index_v1.0.md](00_Index_v1.0.md) · **Master spec:** [01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md](../01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md)

## Issue

Backend material create/update allows `inventory_user`, `master_data_admin`, `system_admin` (`require_inventory_or_service`), but dashboard `/admin/materials` page/actions allow only `master_data_admin`, `system_admin` (`MASTER_DATA_ROLES`); `inventory_user` cannot maintain materials in UI despite backend permission/DB-15 intent. Navigation renders base links (`/queue`, `/tickets`, `/commercial`, `/inventory`, `/centres`) for every authenticated role, causing dead `/no-access` links for roles lacking module access. The service/BFF role-check bypass — the most serious part of the old MW-06 — is split into Critical issue **`MW-13`** and must land first. The route is now decided: canonical `/inventory/materials`, with `/admin/materials` redirecting.

## Platform

Dashboard: `dashboard/infrastructure/auth.ts` (`INVENTORY_ROLES`, `MASTER_DATA_ROLES`, `APPROVER_ROLES`, `REPORT_VIEW_ROLES`), `dashboard/components/NavLinks.tsx`, `app/(app)/admin/materials/{page.tsx,actions.ts}` and new route `app/(app)/inventory/materials/*`, `domain/types.ts`. Backend: `backend/app/api/deps.py` role gates, `backend/app/api/v1/inventory.py` material/commercial field checks (`MW-04`).

## Existing implementation of workflow

- `INVENTORY_ROLES = [inventory_user, master_data_admin, system_admin]`; `MASTER_DATA_ROLES = [master_data_admin, system_admin]`.
- `/admin/materials` page + create/update/toggle/image actions use `requireRole(MASTER_DATA_ROLES)`; nav master links render only for MDA/system admin.
- Backend material routes use `require_inventory_or_service`; service/workload callers return early from deps (`deps.py:129-165`; full bypass in `MW-13`).
- `NavLinks.tsx` renders base links `/queue`, `/tickets`, `/commercial`, `/inventory`, `/centres` for every session; reporting_manager/field_visitor/website_admin see links that redirect `/no-access`.
- No field-level restriction for commercial price fields (currently inventory_user could API-PATCH price once allowed; DEC-02 resolves).
- Prior draft left route undecided and included an access-request path; route is fixed and access-request path removed from scope (no new workflow in this issue).

## Expected workflow (resolved — DEC-02)

1. **Route:** canonical **`/inventory/materials`** (list), `/inventory/materials/new`, `/inventory/materials/[id]`, `/inventory/materials/[id]/edit` (or drawer). Add 308 redirect `/admin/materials` → `/inventory/materials` (preserve query string); update nav, breadcrumbs, links, revalidate paths and tests. Dashboard components continue using `/api/...` proxies where needed; server actions move with route.
2. **Role gates consistent:** Materials pages/actions gate `INVENTORY_ROLES` (inventory_user, master_data_admin, system_admin). Backend stays `require_inventory_or_service` (resolved actor via MW-13). Field-level commercial permissions per DEC-02/MW-04:
   - `inventory_user`: edit stock fields; commercial fields read-only/disabled; crafted mutation returns `COMMERCIAL_FIELD_FORBIDDEN`.
   - `master_data_admin`/`system_admin`: edit all fields (subject to MW-09 guards).
3. **Truthful navigation (`NavLinks`):**
   - Render each link only when the role can open its target (route → allowed roles map shared with page guards).
   - Recommended link matrix: `/queue` APPROVER_ROLES; `/tickets` TICKET_APPROVER_ROLES; `/commercial` APPROVER_ROLES; `/inventory` INVENTORY_ROLES; `/inventory/materials` INVENTORY_ROLES; `/centres` INTERNAL_ROLES; `/reports` REPORT_VIEW_ROLES; admin links per SYSTEM_ADMIN/MASTER_DATA; `/audit` per MW-14 role; `/admin/import` MDA/system admin.
   - `reporting_manager`: sees `/reports` (and read-only report links) but not `/inventory`/`/commercial` mutation screens; price visibility documented in `MW-05` while RM has no dead links. If commercial register read is permitted for RM per existing APPROVER_ROLES, keep that link and ensure read-only page renders; otherwise hide.
   - `field_visitor`/`website_admin`: only links their allowed pages render; no `/queue`, `/inventory`, `/centres` dead ends unless a permitted read page exists. Direct URL attempts still redirect `/no-access` with clear message and support contact (“Ask an administrator to grant the required role”), not a workflow/approval-request feature.
4. **No-role explanation:** `/no-access` names required role(s) and current role, with safe link to the user’s permitted home; does not expose data or offer self-service role request.
5. **Tests:** per-role route matrix tests (page render vs redirect) and nav snapshot tests; link targets asserted to not land on `/no-access` for the same role; action-level guards tested with forged role/form requests.

## Missing / deviated items

- Materials page/actions deny `inventory_user` while backend allows; route naming inconsistent with inventory ownership.
- Base nav links unconditional; dead links for multiple roles; reporting_manager pricing visibility not mapped to allowed UI.
- No field-level commercial restriction for inventory_user; no shared route→role map between nav and guards.
- No redirect from legacy `/admin/materials`; references/links/tests use old path.
- Service/BFF bypass is explicitly **out of scope here** — tracked in `MW-13` (must merge first).

## Validation steps

1. Role × route matrix test for six roles × `/inventory/materials`, `/inventory/materials/new`, `/inventory`, `/inventory/locations`, `/inventory/holds`, `/queue`, `/tickets`, `/commercial`, `/centres`, `/reports`, `/audit`, `/admin/import`: allowed roles render; others redirect `/no-access`.
2. Nav snapshot per role (desktop + mobile): no link lands on `/no-access`; links match allowed pages; `inventory_user` sees Inventory + Materials; reporting_manager sees permitted read/report links only.
3. `inventory_user` logs in → opens `/inventory/materials` → creates/toggles/edits stock fields via UI; saved; audit identifies actor.
4. `inventory_user` form shows commercial fields read-only; crafted PATCH/POST with price/GST/cost/chargeable/HSN → 403 `COMMERCIAL_FIELD_FORBIDDEN`; stock-field PATCH succeeds.
5. `master_data_admin`/`system_admin` create/edit all fields; `/admin/users` still denies MDA.
6. Visit `/admin/materials?q=MAT` → 308 redirect to `/inventory/materials?q=MAT`; deep links `/admin/materials/[id]` redirect equivalent.
7. Direct URL `/inventory/materials` as reporting_manager/field_visitor → `/no-access` with required-role message; no flash of data; action endpoints reject forged requests.
8. BFF/service identity path with user actor headers (`MW-13`) enforces same role matrix; service calls without actor rejected.
9. Accessibility: nav keyboard operability, focus order, `/no-access` message announced; axe clean.

## Measurable acceptance & usability test

- Zero dead navigation links for any role in automated nav test; every permitted role has same capability in UI as API matrix.
- `inventory_user` can create/edit a material in UI in ≤120s without help (≥4/5 usability participants); commercial fields clearly read-only with explanation.
- Task check: new user of each role reaches their primary page in ≤2 clicks from login and sees no `/no-access`.

## Migration / rollout

- Move page/action files to `/inventory/materials`; add redirect from `/admin/materials`; update links, tests, `CLAUDE.md`/docs references (docs only allow new route).
- Deploy after `MW-13` backend actor resolution; update nav map and role constants together; run dashboard typecheck/lint/tests and backend matrix tests.
- No data migration; existing bookmarks redirect.

## Traceability

DB-02, DB-15; FR-037/051; AUD-01/AUD-04; MP-01/MP-04/MP-06; WF-01/WF-03/WF-04; DEC-02.
