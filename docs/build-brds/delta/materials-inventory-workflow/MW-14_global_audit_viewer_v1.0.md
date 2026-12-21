# MW-14 — Global `/audit` viewer with safe CSV export

**Type:** Missing requirement · **Severity:** Medium · **Platform:** Backend audit read API (filters/export) + Dashboard `/audit` · **Wave:** 4  
**Decisions:** DEC-07 · **Depends on:** MW-11 (audit read API), MW-05 (masking), MW-13 (actor resolution) · **Blocks:** —  
**Screen blueprint:** S12 (master spec §6) · **Applies:** UX-02, UX-07 (definitions master spec §2)  
**Index:** [00_Index_v1.0.md](00_Index_v1.0.md) · **Master spec:** [01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md](../01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md)

## Issue

Split from old MW-11. The dashboard has no global audit viewer (`/audit`) and no way to filter/search audit events across entities or export evidence for compliance. `MW-11` delivers the audit read API and per-entity history tabs; this issue adds the **global `/audit` page** (filters, pagination, detail) and **safe CSV export**. It must not re-create the pricing/cost leak (`MW-05`) or CSV formula-injection risk. Movement creation duplication from the old MW-11 is removed (belongs to MW-01).

## Platform

Backend: audit read API from `MW-11` (`GET /v1/audit`, extend filters/export endpoint `GET /v1/audit/export`), masking helper `MW-05`, CSV serialization with injection escaping, role gates. Dashboard: new page `app/(app)/audit/page.tsx`, filters/form, table, export link/proxy, `domain/types.ts`.

## Existing implementation of workflow

- `audit_log` rows exist and are written by services; `MW-11` adds the read API/history tabs; currently no `/audit` page, no global filters or CSV export.
- Audit before/after payloads can include material `unit_price_minor`, `gst_rate_bp`, future `cost_price_minor` and valuation fields; without masking, global viewer/export would leak price/cost to roles that `MW-05` hides it from.
- Existing export proxies (`/api/exports/[kind]`, `/api/commercial/finance-export`) set private/no-store/nosniff; this export must do the same and escape spreadsheet formula injection.
- No pagination/retention contract for audit reads before MW-11; no repair/drift UI (separate `MW-15`).

## Expected workflow (resolved — DEC-07)

1. **Route & role gate:** `/audit` page + server actions/API gate:
   - `system_admin`: view all audit entities and export.
   - `master_data_admin`: view/export material, inventory/stock, import and master-data entities (filter scoped to permitted entity set); not users/security unless policy extends.
   - `inventory_user`, `reporting_manager`, `field_visitor`, `website_admin`: no `/audit` page/API (`403 FORBIDDEN` / redirect `/no-access`); operational history remains via `MW-11` tabs where permitted.
2. **Filters (GET form, bookmarkable query params):** `entity`, `entity_id`, `action` (contains/prefix), `actor` (user id/name/phone where permitted), `date_from`/`date_to` (date inputs interpreted UTC, shown in local time with UTC tooltip), free-text? keep structured; `limit` 50/100/200; cursor pagination (`next_cursor`) with next/prev preserving filters. Reset/clear filters. URL state preserved for sharing/bookmarking.
3. **Table/detail:** columns: time (local + UTC tooltip), actor (name, role), action (human label), entity + entity id (link to material/movement/ticket where routed), summary, request_id, expandable before/after diff. Long payloads truncated with expand/copy; JSON view for admins. Masking rules:
   - Apply `MW-05` `price_visible`/`cost_visible` helper to before/after **and** summary strings for the signed-in role: price/GST hidden for non-price roles, cost/valuation hidden for non-`COST_ROLES`; masked values replaced with `null`/“Restricted” consistently; no hidden leakage via diff labels, export or copy.
   - Role scoping on audit rows as in MW-11; service actor resolution via MW-13.
4. **CSV export (`GET /v1/audit/export` + proxy):** same filters and role scope/masking as viewer; columns time_iso, actor_name, actor_role, action, entity, entity_id, summary, request_id, before_masked, after_masked (JSON string); UTF-8 with BOM optional; streamed bounded (max 10,000 rows or require narrower date range if exceeded with clear message; no silent truncation). **Formula-injection escaping:** any cell starting with `=`, `+`, `-`, `@`, tab, CR/LF (after trim) prefixed with `'`; quote all fields per CSV; strip control chars; test malicious names/descriptions like `=cmd|' /C calc'!A0` and `+SUM(...)` exported inert. Response headers `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment`, `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`. Export action audited? Record `audit.exported` with actor/filter/row count (avoid logging sensitive payload).
5. **Retention/immutability:** audit rows append-only; no edit/delete UI/API; retention 7 years configurable (DEC-07); pagination stable order `(created_at DESC, id DESC)`; no update endpoints; UI states retention note.
6. **Performance:** indexes from MW-11; filters use indexed columns; export query bounded; page load no N+1 for actor names (join/cache).
7. **UI:** `/audit` link/nav only for permitted roles (MW-06 nav rule); empty state “No audit events match these filters”; error states plain language; loading state; accessible table/diff; export button disabled while pending with idempotent GET (no mutation).

## Missing / deviated items

- No menu entry/page/route for global audit; only per-entity history in MW-11.
- No cross-entity filters, cursor UI, or expandable before/after.
- Before/after/summary price/cost masking rule not enforced on global view/export.
- No safe CSV export (formula injection escaping, headers, row bound, audit of export).
- No retention/pagination/immutability statement in UI; no role scope for MDA vs system admin.
- Old MW-11 global viewer/export/drift/movement creation bundle split; drift moved to MW-15.

## Validation steps

1. As `system_admin`, open `/audit`: events across materials/movements/holds/imports/tickets/centres display; filters entity/entity_id/action/actor/date work; pagination next/prev keeps filters; reset works.
2. As `master_data_admin`: Only permitted entity set/actions visible; material inventory diffs show price/GST (per PRICE_ROLES) and cost (per COST_ROLES); users/security audit hidden/denied.
3. As `inventory_user`/`reporting_manager`/`field_visitor`/`website_admin`: `/audit` redirects/403; API/export 403; nav link absent; no data leaked via direct URL.
4. Masking: as a role without price/cost access (e.g. inventory_user for cost; reporting_manager for cost; craft request with role lacking price if policy) before/after/summary/export show masked values only; `price_visible`/`cost_visible` flags consistent; no cost in summary copy.
5. Export with filters → CSV row count/filters match viewer, masked values for role, headers private/no-store/nosniff, filename safe; malicious values `=1+1`, `+cmd`, `-2`, `@SUM(1,2)` are escaped with leading `'` when opened in spreadsheet; JSON fields quoted; control chars stripped; large export >10,000 rows/too-wide date range rejected with clear guidance (no silent truncation).
6. Export performed writes `audit.exported` event (actor/filter/count, no sensitive payload) visible in audit; export does not mutate business data.
7. Append-only: no edit/delete route/buttons; audit rows cannot be changed from UI/API; retention note visible.
8. Cursor pagination stable with simultaneous inserts; invalid cursor/filter 422 with clear message; date UTC boundaries correct (local display tooltip).
9. Links from entity/entity_id to material/movement/ticket detail work where user has access; links to inaccessible entity show denied appropriately.
10. BFF/workload identity resolves actor (`MW-13`); no global scope; audit export via dashboard proxy forwards actor.
11. Accessibility/keyboard: filters operable, table readable, diff expandable with aria-expanded, error/empty announced; export download feedback.

## Measurable acceptance & usability test

- Admin can answer “who changed price/GST/min or approved an override in the last 30 days?” in ≤2 filters + ≤1 export; compliance export is safe and complete for filtered set.
- Task usability: 5 admin/MDA users find a specific override event and export filtered CSV unaided ≥4/5 within 90s.
- Automated tests: role matrix, masking in before/after/summary/export, CSV formula escaping, cursor filters, bounded export, headers, audit.exported.

## Migration / rollout

- Depends on MW-11 read API + MW-05 masking + MW-13 actor; deploy Wave 4.
- Add indexes/export endpoint/OpenAPI; no data migration for audit rows; retention config documented.
- Update dashboard nav map (`MW-06`) for `/audit` permissions; ensure export proxy sets security headers like existing exports.

## Traceability

DB-24; FR-033/065; AUD-17/AUD-18; MP-13; WF-17/WF-18; DEC-07.
