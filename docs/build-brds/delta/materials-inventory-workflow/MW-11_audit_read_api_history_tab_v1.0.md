# MW-11 — Audit read API and material/movement history tab (MVP)

**Type:** Missing requirement · **Severity:** Medium · **Platform:** Backend read API + Dashboard material/movement detail · **Wave:** 3  
**Decisions:** DEC-07 · **Depends on:** MW-05 (price/cost masking), MW-13 (actor resolution) · **Blocks:** MW-14 (global viewer), MW-15 (drift status)  
**Screen blueprint:** S3, S6 (master spec §6) · **Applies:** UX-01, UX-07, UX-08 (definitions master spec §2)  
**Index:** [00_Index_v1.0.md](00_Index_v1.0.md) · **Master spec:** [01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md](../01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md)

## Issue

Dashboard can only review/approve movements proposed elsewhere and there is **no audit read API** and **no history view** for material master or movement changes. Users cannot inspect who changed material price/GST/cost/min level, deactivated a part, or overrode negative stock from the UI. This issue is the **MVP split** of old MW-11: audit read API + history tab on Material detail and Movement detail. It does **not** duplicate stock-movement creation (that is `MW-01`); global `/audit` viewer + export is `MW-14`; projection drift status/repair is `MW-15`.

## Platform

Backend: audit storage `backend/app/db/models/control.py` (`AuditLog` 161+), existing `audit.record` calls across services, new read router (`GET /v1/audit*`) + schemas/services, role helper, masking helper per `MW-05`. Dashboard: Material detail `S3` History tab; Movement detail `S6` audit/decision history; `domain/types.ts`, API client/server components.

## Existing implementation of workflow

- Audit rows are written for `material.created`, `material.updated` (before/after), `inventory.proposed`, `inventory.approved`, `inventory.rejected`, `inventory.approved_with_override` (override_reason, projected_before), `inventory_hold.created`, image changes, `inventory_balance.missing`, etc., into `audit_log` with actor_user_id, entity, entity_id, action, before/after JSON, request_id, created_at.
- **No** `GET /v1/audit*` route exists in `backend/app/api/v1/`; no dashboard `/audit` page; ticket detail shows ticket events but material master/movement pages have no history section/links.
- Audit before/after JSON can contain `unit_price_minor`, `gst_rate_bp`, future `cost_price_minor`, locations, etc. — currently returned nowhere; when exposed must mask per `MW-05`/DEC-07.
- `MW-13` service bypass must be fixed so audit reads resolve actor/role properly.

## Expected workflow (resolved — DEC-07)

**Backend API (MVP)**
1. `GET /v1/audit` with filters: `entity` (e.g. `material`, `inventory_transaction`, `inventory_balance`, `inventory_hold`), `entity_id` (UUID), `action` (prefix/exact), `actor_user_id`/`actor_phone`, `date_from`/`date_to` (UTC), `cursor`, `limit` (default 50, max 200). Response `{items: AuditEventOut[], next_cursor}` with `id, created_at, entity, entity_id, action, actor_user_id, actor_name?, actor_phone_masked?, before, after, request_id, summary` where human-readable summary generated from action/fields (no raw codes only).
2. `GET /v1/audit/entities/{entity}/{entity_id}` convenience or same endpoint with fixed entity/id for history tab; role-gated.
3. **Role/masking policy (DEC-07):**
   - `system_admin`: full audit read for permitted entities; before/after includes price/GST/cost; CSV export only in `MW-14`.
   - `master_data_admin`: material master + stock/inventory audit read (history for materials/movements/holds/imports); price/GST visible per `PRICE_ROLES`; cost visible per `COST_ROLES` (MDA sees); no audit of unrelated security/users unless policy allows.
   - `inventory_user`: material/stock audit read for operational history? Define: history tab on Materials/Movements is visible to roles with page access (`INVENTORY_ROLES`) and shows fields permitted to that role: price/GST visible per `PRICE_ROLES`, cost masked (`COST_ROLES`), other sensitive payload fields removed.
   - `reporting_manager`: no raw audit API access (reports only) unless explicitly granted; field/website: no audit access (`403 FORBIDDEN`).
   - Service/workload callers must resolve actor (`MW-13`); no implicit global audit scope.
4. **Masking:** apply shared `pricing_visibility` helper (`MW-05`) to `before`/`after` diffs (including nested keys and material snapshots inside transaction payloads); replace masked values with `null` or `"restricted"` consistent with schemas, and emit `price_visible`/`cost_visible` flags. Never leak cost/price through summary strings (“price changed to ₹…” must use masked value or “price changed (restricted)”).
5. **Immutability/retention:** audit log remains append-only; no update/delete endpoints; retention 7 years configurable (document; purge job out of scope if not present but no UI delete); cursor pagination stable ordered by `(created_at DESC, id DESC)`; audit reads themselves should not write new audit rows (avoid recursive).
6. **Audit writes coverage check:** verify material image PUT/DELETE and deactivate/reactivate, location changes and import events write audit (add missing writes in implementation); existing audit action names preserved; new action(s) documented.

**UI (MVP)**
7. **Material detail (`S3`) → History tab:** chronological human-readable events for that material: created, updated (field diff with before → after; price/GST/cost masked by role), deactivated/reactivated, image changed, opening stock/import, movements approved/rejected/override, holds. Each row: time (local display, UTC source), actor name/role, action summary, expandable before/after, request id copyable. Pagination/load more. Link to related movement/ticket when entity is transaction/ticket. Empty state “No history yet”.
8. **Movement detail (`S6`) → History/audit section:** proposal + decision + override audit timeline showing actor, time, status transition, comment/reason, projected_before/override_reason; if rejected, reason shown; links to material history/ticket.
9. **No movement creation in this issue:** History tabs are read-only; movement creation/entry belongs to `MW-01`/`MW-18`/`MW-19`. No `/audit` global page in this issue (that is `MW-14`).

## Missing / deviated items

- No audit read API/route/schemas/tests; audit log exists but inaccessible from dashboard/UI.
- No history tab on Material detail/Movement detail; no human-readable summaries; no links to related entities.
- No masking rules for audit before/after or summary strings (would re-create price/cost leak from `MW-05`).
- Missing audit writes for some actions (verify image/deactivate/location/import).
- Prior draft bundled global viewer, CSV export, drift status and movement creation; split/removed — this doc is API + history only.

## Validation steps

1. Create/edit/deactivate material as `master_data_admin` → Material History tab shows entries with actor, timestamp, before/after values including price/GST/chargeable/cost/min/location/active; expand row shows correct values.
2. As `inventory_user` view same material history → price/GST visible per `PRICE_ROLES`, cost masked/restricted; summary copy does not reveal cost; other sensitive payload keys stripped.
3. As `reporting_manager`/`field_visitor`/`website_admin` call audit API / open history tab → 403 or page denied; no data in network.
4. Movement approve/reject/override → Movement History section shows proposal, decision actor/time, comment/reason, projected_before/override_reason; Material History shows related transaction events; links work both ways.
5. Rejected movement shows reason (`MW-17`) to authorised viewers; notifications not affected.
6. Filters on `/v1/audit`: entity, entity_id, action, actor, date range, cursor pagination (default 50/max 200) return correct stable results; invalid cursor/UUID 422; ordering `(created_at DESC, id DESC)`.
7. BFF/workload identity with user actor: same role/masking results; no actor → rejected (`MW-13`); service caller cannot read global audit.
8. Immutability: no PUT/PATCH/DELETE audit endpoints; audit read does not create audit rows; retention config documented; history cannot be edited from UI.
9. Coverage: image PUT/DELETE, deactivate/reactivate, default-location change, import completed (when available) each produce audit row visible in history.
10. Accessibility: history table keyboard navigable, expandable rows aria-expanded, timestamps readable (local timezone shown with UTC tooltip), empty/error states announced.

## Measurable acceptance & usability test

- Any material/stock change is explainable from its detail page in ≤2 clicks; history is human-readable and role-masked.
- Task test: given “who changed the sale price and when?”, authorised MDA/admin finds actor/time/before-after in ≤2 clicks and ≤30s, ≥4/5 unaided; inventory_user cannot see cost in same task (zero critical leak).
- Automated tests: role × masking matrix on before/after/summary; pagination; no recursion; coverage of writes.

## Migration / rollout

- No data migration for audit table; add read indexes if missing (`audit_log(entity, entity_id, created_at DESC)`, `action`, `actor_user_id`, `created_at`).
- Backfill human-readable summary is generated at read time from action/payload; no rewrite of historical audit rows. Historical missing audit writes cannot be recreated; note in rollout.
- Deploy after `MW-05` masking and `MW-13` actor resolution; update OpenAPI/schemas/dashboard types; tests for masking.

## Traceability

DB-24; FR-033/065; AUD-17/AUD-18; MP-13; WF-17/WF-18; DEC-07.
