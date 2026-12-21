# MW-08 — Minimum-level alerts with per-location thresholds

**Type:** Missing requirement · **Severity:** Medium · **Platform:** Backend read model + Dashboard Materials/Inventory · **Wave:** 3  
**Decisions:** DEC-03 · **Depends on:** MW-03 (zero-stock left join) · **Blocks:** MW-10 alert notifications (optional)  
**Screen blueprint:** S1, S3, S4 (master spec §6) · **Journeys:** J1, J2 (master spec §5)  
**Applies:** UX-02, UX-05, UX-06 (definitions master spec §2)  
**Index:** [00_Index_v1.0.md](00_Index_v1.0.md) · **Master spec:** [01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md](../01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md)

## Issue

`minimum_level` is stored/validated and shown as “Min X” on admin material cards, but no stock view computes low stock, flags alerts, or lets users filter materials needing replenishment (DB-16). A single material-level aggregate would hide an empty van/engineer kit in a field-service business; this issue evaluates thresholds **per location** with a material-level fallback, and resolves the boundary, labels, pending-incoming treatment, reorder quantity and alert dedupe rules.

## Platform

Backend: `backend/app/db/models/inventory.py` (`Material.minimum_level` check constraint), new table `material_location_minimums`, migrations, `backend/app/services/inventory.py` (`availability` 2078, `balances` 1787), schemas `AvailabilityOut`/`AvailabilityList`, optional alert/outbox integration. Dashboard: `/inventory` stock on hand, `/inventory/locations` availability, `/inventory/materials` list/detail, Material edit form (`S2`).

## Existing implementation of workflow

- `materials.minimum_level` (Numeric(12,3), nullable, ≥0 check) exists on Material; create/update schemas accept `minimum_level` ge 0; `serialize_material` returns it; admin material card displays `Min X`.
- `availability()` returns per material+location `on_hand`, `proposed` (pending outgoing magnitude), `held`, `available=max(0,on_hand-proposed-held)`, `new_quantity`, `used_collected_quantity`, `last_activity_at`; **no minimum, low-stock flag or shortfall**.
- `balances()` returns material+location on_hand/proposed; no threshold fields.
- No per-location threshold table/schema/UI; no low-stock filter/count/alert; no notification for replenishment.
- New materials with no balance row are invisible until `MW-03` left-join fix.

## Expected workflow (resolved — DEC-03)

1. **Threshold model:** add `material_location_minimums` table: `(material_id, location_id)` unique, `minimum_level Numeric(12,3) NOT NULL ≥0`, timestamps; `location_id` references active location (inactive location thresholds retained for history, excluded from active evaluation). Effective minimum for `(material, location)` = location row if present, else `materials.minimum_level` if non-null, else none. UI on S2 Material form: global **Minimum level** input (fallback for locations without override) + **Per-location minimums** expandable list (location picker/active locations, min qty, clear override); Material detail stock-by-location shows effective min and source (Global/Location override).
2. **Evaluation rule (strict boundary):**
   - `available = max(0, on_hand - pending_outgoing - held)`; pending incoming (proposed receipts/adjustments not yet approved) does **not** count as available and is shown separately as “Incoming pending: X” without changing status until approved.
   - No effective minimum (both null) → status `no_minimum_set` (label “No minimum set”), excluded from low-stock filter/alerts.
   - `available <= 0` with effective minimum > 0 → status `out_of_stock` (label “Out of stock”; shortfall = min). If effective minimum = 0 and available = 0 → `out_of_stock`? Define: no minimum set if min is 0? A minimum of 0 is a threshold; `available <= 0` → `out_of_stock`; `0 < available < 0` impossible, so at 0 it is out of stock. Fine.
   - `effective_minimum > 0` and `0 < available < effective_minimum` → status `below_minimum` (label “Below minimum”); `available == effective_minimum` is OK (`in_stock`, boundary strict `<`).
   - `effective_minimum` set and `available >= effective_minimum` → `in_stock` (label “In stock”); `effective_minimum == 0` and `available > 0` → `in_stock`.
   - `reorder_quantity = max(0, effective_minimum - available)` per location; `shortfall = reorder_quantity`.
   - Add fields to `AvailabilityOut`: `minimum_level` (effective), `minimum_source` (`material|location|none`), `stock_status`, `reorder_quantity`; `InventoryBalanceOut` optional `stock_status`/`minimum_level` for aggregate list; Material summary aggregate shows counts per status and total shortfall but per-location is authoritative.
3. **UI (S1/S3/S4):**
   - Inventory overview: summary card **“Below minimum: N”** (count of material-location pairs with `below_minimum` or `out_of_stock`) linking to filtered stock table; table rows show status pill with icon+text, `Available / Min`, `Reorder X`; filters: status (`Out of stock`, `Below minimum`, `In stock`, `No minimum set`), location, material search; pagination.
   - Materials list: stock status pill and availability summary (e.g. “2 below minimum at 1 location”) using read model; filter chip **Below minimum** / **No stock**; row action **Record stock** prefilled location if zero/below.
   - Material detail: stock-by-location table with on-hand, pending outgoing, incoming pending, held, available, effective min, status, reorder qty, Record stock action per location.
   - Accessibility: status conveyed by icon + text, not colour alone; counts accessible.
4. **Alerts/notifications (optional in this issue, coordinate with MW-10):** when a `(material, location)` transitions from not-low to low (`below_minimum`/`out_of_stock`) on approval/opening/adjustment/hold, enqueue low-stock notification to active `INVENTORY_ROLES` users (excluding actor? include all inventory roles; no submitter concept for alerts) with dedupe key `(material_id, location_id, threshold_version)`; do not repeat while still low; re-arm when status returns `in_stock`/no_minimum or threshold changes. No low-stock notification when `effective_minimum` null/0? If min 0 and out of stock, status out_of_stock but reorder 0; alert only when effective_minimum > 0. Keep alert events outbox-compatible for `MW-16` monitor.
5. **Performance:** evaluation in SQL/read query; indexes on `inventory_balances(material_id, location_id)`, `material_location_minimums(location_id, material_id)`; pagination with material/location filters; no N+1.

## Missing / deviated items

- No per-location threshold model/schema/UI; no effective minimum calculation.
- No `stock_status`/`minimum_level`/`reorder_quantity` in availability/balances responses; no low-stock count/filter/pill.
- Boundary/labels/pending-incoming/reorder/alert dedupe previously undefined.
- No alerts or dedupe/re-arm; `MW-03` prerequisite not implemented.
- No accessibility/text+icon status or tests for boundary (`<` vs `≤`).

## Validation steps

1. Material global min 5, no location overrides, opening stock 0 at Central store → row shows `out_of_stock`, “Out of stock”, min 5, reorder 5; filter/count includes it.
2. Record opening stock 5 → `available == 5 == min` → `in_stock` (“In stock”), not low (strict `<` confirmed); count decrements.
3. Consume/hold 1 → available 4 < 5 → `below_minimum`; status pill + icon/text; reorder 1; summary count increments; row action Record stock prefilled.
4. Per-location override: global min 5, van A location min 2, van B no override → available van A 0 → out_of_stock (min 2, reorder 2); van B 0 → out_of_stock (min 5, reorder 5); aggregate total may be ≥5 but each location still flagged (empty van not hidden).
5. Material with both min null/0? With no effective minimum (null) → `no_minimum_set`, excluded from low-stock filter/count; effective min 0 and available 0 → out_of_stock but reorder 0 and no alert (effective_minimum > 0 only).
6. Pending incoming: proposed opening/receipt not approved → available unchanged, “Incoming pending X” shown, status still out_of_stock/below; after approval available increases and status recalculates; pending outgoing already deducted; held reduces available.
7. Threshold change: reducing min (e.g. 5→3 with available 4) flips to in_stock and re-arms alert; increasing triggers below; audit `material.updated` includes threshold change.
8. Alert dedupe: first crossing low enqueues one notice per inventory recipient; further approvals while still low do not duplicate; recovery to in_stock then low again enqueues new notice; threshold change alters key.
9. UI filters/count/pagination agree with backend for seeded >200 rows; accessible status labels tested with axe; no colour-only status.
10. Performance: query count bounded; no N+1 across material detail/locations; response fields match schema/OpenAPI.

## Measurable acceptance & usability test

- User spots replenishment needs in ≤1 screen (Inventory summary/filter or Materials list) without spreadsheet/export; per-location empty van visible even when aggregate stock exists.
- Status labels and boundary tests automated; alerts dedupe/re-arm tested; count endpoint/aggregate consistent with rows.
- Usability: 5 inventory users identify lowest-priority replenishment location and start stock entry within 60s, ≥4/5 unaided; zero confusion between out-of-stock and below-minimum (comprehension check).

## Migration / rollout

- Create `material_location_minimums` table; existing `materials.minimum_level` becomes global fallback (no data rewrite). Optional backfill from Master Data Admin for key locations via import/UI; do not guess per-location thresholds.
- Deploy after `MW-03` and `MW-01`; low-stock alerts use notification routing from `MW-10`/outbox.
- Update schemas/OpenAPI and dashboard types; add feature flags if staged.

## Traceability

DB-16; FR-050/054; AUD-10; MP-09/WF-09; DEC-03, DEC-08 (alerts).
