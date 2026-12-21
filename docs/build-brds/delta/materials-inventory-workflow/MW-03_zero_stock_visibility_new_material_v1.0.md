# MW-03 — Zero-stock visibility via left-join read model

**Type:** Defect · **Severity:** High · **Platform:** Backend projection queries + Dashboard Inventory/Materials · **Wave:** 1  
**Decisions:** — (fixed design: read-side left join) · **Depends on:** — · **Blocks:** MW-08, MW-01 UI visibility  
**Screen blueprint:** S1, S3, S4 (master spec §6) · **Journeys:** J1, J2 (master spec §5)  
**Applies:** UX-01, UX-06 (definitions master spec §2)  
**Index:** [00_Index_v1.0.md](00_Index_v1.0.md) · **Master spec:** [01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md](../01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md)

## Issue

Creating a material writes only `materials`; no balance row is created. `/v1/inventory/balances` and `/v1/inventory/availability` query `inventory_balances`, so a new active material is invisible in stock views until its first transaction. Users see the material in master data but no stock line and no prompt to initialise it. **Design decision:** this spec uses the read-side left join only — no zero rows are written.

## Platform

Backend: `backend/app/services/inventory.py` (`create_material` 377–487, `_apply_balance_delta`, `balances` 1787, `availability` 2078), `backend/app/api/v1/inventory.py` (`/inventory/balances`, `/inventory/availability`), schemas `AvailabilityOut`/`InventoryBalanceOut`. Dashboard: `/inventory` stock on hand, `/inventory/locations` availability, Materials list/detail (`/inventory/materials`).

## Existing implementation of workflow

- `create_material` inserts Material + audit; no `InventoryBalance` row.
- `_apply_balance_delta` creates an `InventoryBalance` lazily on first proposed/approved transaction.
- `balances()`/`availability()` join `InventoryBalance` → `Material`; only rows with balance records return; `available = max(0, on_hand - proposed - held)` (`services/inventory.py` ~2190).
- `material_with_availability` calls `availability(material_id=...)` and returns empty availability for a new material; `availability_stale` is always `false` (schema `AvailabilityList.stale`, `MaterialWithAvailability.availability_stale`).
- `/inventory` shows “No approved stock movements yet” with no explanation that new materials need opening stock; Materials admin cards show Min level but no stock status.
- `availability` response has no minimum level, low-stock or stock-status fields (`MW-08` depends on this read model).

## Expected workflow (resolved — left join only)

1. **Read-side zero rows (no writes):**
   - `GET /v1/inventory/availability`: for the requested scope (material filter/location filter/pagination), left-join active materials to `inventory_balances` and active stock locations; return a zero row (`on_hand=0, proposed=0, held=0, available=0, new_quantity=0, used_collected_quantity=0`) when no balance row exists.
   - Default scope: for each active material, show its default location zero row if it has one; materials with no default location are **not** given a NULL location row or unique-constraint risk — they appear in Materials/Stock-on-hand as `Unassigned` summary with a “Set default location” link, and in availability only when a location filter/material-location query applies? Simpler contract: availability returns zero row for `(material, default_location_id)` only when `default_location_id` is non-null; otherwise the Inventory stock list shows a separate **“No default location”** group with zero stock and Set default location action (no NULL location row).
   - `GET /v1/inventory/balances`: optional `include_zero=true` (default true for dashboard) left-joins active materials; aggregate stock-on-hand list shows materials with zero balances at their default location or “Unassigned” with no location row.
   - Material detail (`S3`) shows stock summary `0` with **“Record opening stock”** CTA even when availability array would be empty.
2. **No zero-row writes:** do not create `inventory_balances` at material create; avoid drift, default-location re-key side effects and NULL unique constraints. Existing lazy-create on first transaction remains.
3. **Status fields:** add `stock_status` (`out_of_stock | below_minimum | in_stock | no_minimum_set`) and `effective_minimum` on availability rows (`MW-08`); `on_hand=0` with no threshold shows `out_of_stock` and “No stock recorded” in Materials list.
4. **Honest drift field:** do not return `availability_stale=false` unconditionally. Remove the always-false flag from availability/barcode responses and replace with `projection_status: "in_sync" | "stale" | "unknown"` sourced from the drift check (`MW-15`); until `MW-15` ships, omit the field entirely rather than lie. Barcode lookup `availability_stale` is removed/deprecated with contract note.
5. **Performance:** keyed/paginated queries (`limit` max 200; cursor for Materials/availability list); index `inventory_balances(material_id, location_id)` and `materials(active, default_location_id)`; avoid material × all locations cartesian for the default overview — query balances and left-join only for materials in the page. Material detail may list all active locations for one material. Document query plan in implementation PR.
6. **Empty states:** Inventory empty state: “No stock recorded yet for these materials. Record opening stock to make stock available.” Each zero row has **Record opening stock** action prefilled (`S5`).

## Missing / deviated items

- No left-join/zero representation in balances/availability/material detail; materials absent from stock views until first transaction.
- No stock summary/status on Materials list or Material detail; no zero-state CTA.
- `availability_stale` is always `false` and misleading; no projection status surfaced.
- No pagination/material-scope design for left-join queries; no performance coverage.
- `MW-08` cannot evaluate low stock for a material with no balance row until this read model exists.

## Validation steps

1. Create active material with default location and no transactions → `GET /v1/inventory/availability?material_id=<id>` returns a zero row for default location (not empty); Inventory Stock on hand shows material at 0; Material detail shows 0 stock + **Record opening stock** CTA.
2. Create active material without default location → Materials/Stock list shows `Unassigned`/“No default location” group with 0 stock and **Set default location** link; no NULL location row or constraint error.
3. Record opening stock 10 (MW-01) → same row updates to 10; no duplicate availability rows; balances/availability agree; projected recompute check passes.
4. Set default location on previously unassigned material → row appears at new default with 0; existing explicit-location stock unaffected.
5. Deactivate material → still visible in admin history with Inactive pill; excluded from default active stock/availability unless `include_inactive=true`.
6. Response field check: no `availability_stale=false`; `projection_status` only when MW-15 delivers; contract/OpenAPI updated and tests assert absence/status.
7. Pagination/performance: seed e.g. 500 materials + locations; availability page limit 50 returns bounded result in acceptable time; no cartesian explosion; keyset/cursor works.
8. Barcode lookup for zero-stock material returns availability zero row/default or empty with clear UI message (no misleading stale flag).

## Measurable acceptance & usability test

- New material is never blank in stock views: zero stock visible in ≤1 screen; primary CTA visible; ≤3 clicks to opening-stock form.
- Material with no transactions appears in Inventory list within pagination bounds; search finds it by code/name/barcode.
- Usability: 5 inventory users locate a newly created material and start opening stock unaided ≥4/5; time ≤60s.
- Automated tests: left-join zero row, unassigned group, no duplicate after first movement, pagination bounds, stale field removal.

## Migration / rollout

- No data migration needed (read-side change). Remove/stop emitting `availability_stale` from API contract; update Android/dashboard clients in same release; barcode lookup behavior documented.
- Verify existing materials with balances still join correctly and existing lazy balance rows are untouched.
- Run performance check on local seeded dataset; deploy before `MW-08` and `MW-01` UI CTA work.

## Traceability

DB-15, DB-16; FR-050/051/054; AUD-10; MP-09/WF-09; DEC-03 (low-stock dependency).
