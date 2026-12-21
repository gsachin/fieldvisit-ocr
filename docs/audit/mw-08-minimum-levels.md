# MW-08 — Minimum-Level Alerts with Per-Location Thresholds

**Type:** Implementation record + updated stock-threshold workflow · **Date:** 2026-12-20 · **Issue:** MW-08 (Gate 3)  
**Decisions:** DEC-03 (effective minimum, strict boundary, pending-incoming treatment, reorder quantity), DEC-08 (alert routing/dedupe — optional alert delivery deferred to MW-10/MW-16)  
**Depends on:** [MW-03 zero-stock read model](mw-03-zero-stock-read-model.md), [MW-01.3 read model/navigation](mw-01-3-read-model-navigation.md), [MW-07 negative-stock override](mw-07-negative-stock-override.md)  
**Specs:** [MW-08 issue](../../build-brds/delta/materials-inventory-workflow/MW-08_minimum_level_alerts_v1.0.md) · [Master spec](../../build-brds/delta/01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md) (S1/S3/S4, J1/J2) · [Functional workflow guide](../../build-brds/delta/materials-inventory-workflow/mw-functional-wf.md)  
**Tests:** `backend/tests/test_mw08_minimum_levels.py`, `dashboard/lib/inventory-stock.test.ts`, `dashboard/lib/material-minimums.test.ts`, `android/app/src/test/java/com/anitamedical/fieldvisit/data/ServiceContractTest.kt`

---

## 1. Resolved rules and behaviour

| Area | Rule | Result / error |
|---|---|---|
| **Threshold model** | New `material_location_minimums` table: unique `(material_id, location_id)`, `minimum_level Numeric(12,3) NOT NULL >= 0`, timestamps; FK to `materials` (CASCADE) and `stock_locations`; index `(location_id, material_id)`. `materials.minimum_level` remains the global fallback; migration `0035` creates/drops the table and indexes. | Schema `0035` |
| **Effective minimum** | For a `(material, location)`: active location override if present, else material global `minimum_level` if non-null, else none. Overrides for inactive locations are retained in `material_location_minimums` (visible in the override list with `location_active=false`) but excluded from active evaluation. Setting a new/changed non-null threshold on an inactive location → `422 LOCATION_INACTIVE`; clearing an existing inactive override (`null`) is allowed. | `minimum_source = location | material | none` |
| **Evaluation boundary** | `available = max(0, on_hand - pending_outgoing - held)`. No effective minimum → `no_minimum_set` (excluded from low-stock filters/counts). Effective minimum set and `available <= 0` → `out_of_stock`. Effective minimum > 0 and `0 < available < minimum` → `below_minimum` (strict `<`; `available == minimum` is `in_stock`). Otherwise → `in_stock`. Minimum `0` with `available == 0` → `out_of_stock` with `reorder_quantity = 0`. | `stock_status` |
| **Reorder / incoming** | `reorder_quantity = max(0, effective_minimum - available)` per location. Pending incoming (proposed receipts/adjustments not yet approved) does **not** count toward available; it is returned separately as `incoming_pending` (“Incoming pending: X”) and added to available only after approval recalculates the projection. Pending outgoing reduces available; holds reduce available but not on-hand. | `AvailabilityOut` |
| **Read model fields** | `AvailabilityOut` adds `minimum_level` (effective), `minimum_source`, `reorder_quantity`, `incoming_pending` alongside existing `effective_minimum` / `stock_status`. `InventoryBalanceOut` (`GET /v1/inventory/balances`) adds optional `minimum_level`, `minimum_source`, `stock_status`, `reorder_quantity`. | API additive fields |
| **Filter and aggregate** | `GET /v1/inventory/availability` accepts `stock_status` allow-list `out_of_stock | below_minimum | in_stock | no_minimum_set | low` (`low` = `out_of_stock` or `below_minimum`); invalid → `422`. Read-side zero rows are added for active default locations and active `(material, location)` override pairs. `GET /v1/inventory/stock-summary` returns `below_minimum`, `out_of_stock`, `low_stock` (`below_minimum + out_of_stock`), `in_stock`, `no_minimum_set`, `reorder_total`, consistent with the availability rows for the same `material_id`/`location_id`/`part`/`category` filters. | Filters + summary |
| **Per-location override API** | `GET /v1/materials/{material_id}/location-minimums` lists overrides with location code/name/kind/active and threshold; `PUT /v1/materials/{material_id}/location-minimums/{location_id}` sets a threshold (`>=0`, `<=1,000,000`, finite) or clears it with `minimum_level: null`. No-op updates do not write audit rows; real changes audit `material.location_minimum_changed` on entity `material` with before/after `{location_id, location_code, minimum_level}`. Global material `minimum_level` edits still audit `material.updated` with before/after threshold. | `200` / `404` / `422` |
| **Roles** | Both override routes and stock summary require resolved-actor `INVENTORY_ROLES = {inventory_user, master_data_admin, system_admin}` (MW-13); missing workload actor `401 ACTOR_REQUIRED`; reporting-manager/field callers `403`. | `403` / `401` |
| **Dashboard S1 (Inventory overview)** | Summary cards: **Below minimum** = `low_stock` (out + below, linking to `stock_status=low`), **Out of stock**, **Below threshold only**, **In stock**, **No minimum set**, **Reorder total**. Stock table filters: material search (`part`), location, status (`Needs replenishment`/all four statuses), stock view; pagination preserved. Rows show status pill with icon + text, `Available / Min`, `Incoming pending`, `Reorder X`, and **Record stock** links for low/zero rows prefilled to material/location. | UI |
| **Dashboard S3 (Materials list)** | Material cards show per-material stock status pill + availability headline (e.g. “2 below minimum at 1 location · Available …”), filter chips **Below minimum** / **No stock**, and **Record stock** prefilled to the first low/zero location (falling back to default). `no_minimum_set` rows are excluded from low counts. | UI |
| **Dashboard S4 (Material detail + S2 form)** | Stock-by-location table shows on-hand, proposed, incoming pending, held, available, effective min with source (Global minimum / Location override), reorder qty, status icon+text, transit, and per-location **Record stock**. Material form keeps the global **Minimum level** fallback and adds an expandable **Per-location minimums** list for active locations plus retained inactive overrides; unchanged thresholds are not resent (so inactive retained overrides do not trip `LOCATION_INACTIVE`), blank clears an existing override, invalid values fail before save. Create/update actions repeat `requireRole(INVENTORY_ROLES)`; partial failures report “Material created/saved, but …” without hiding saved state. | UI |
| **Accessibility** | Stock status pills render an icon (`✕`/`▲`/`✓`/`–`/`!`, `aria-hidden`) plus text label, never colour alone; summary card link carries an accessible “Below minimum: N material-location pairs” label. | UI |
| **Alerts (optional)** | Low-stock notification enqueue/dedupe/re-arm is **not** implemented in this issue; it is deferred to MW-10/MW-16 notification routing/outbox work per the spec’s optional clause. | Deferred |

## 2. Updated workflow diagrams

### 2.1 Effective threshold and status evaluation (DEC-03)

```mermaid
flowchart TD
    A["Availability row for (material, location)"] --> B{"Active material_location_minimums<br/>row for pair?"}
    B -->|Yes| C["effective_minimum = override<br/>minimum_source = location"]
    B -->|No| D{"materials.minimum_level<br/>is non-null?"}
    D -->|Yes| E["effective_minimum = global<br/>minimum_source = material"]
    D -->|No| F["effective_minimum = none<br/>minimum_source = none<br/>stock_status = no_minimum_set<br/>excluded from low counts/filters"]
    C --> G["available = max(0, on_hand - pending_outgoing - held)<br/>incoming_pending = proposed incoming (not in available)"]
    E --> G
    G --> H{"available <= 0?"}
    H -->|Yes| I["stock_status = out_of_stock<br/>reorder = max(0, min - 0)"]
    H -->|No| J{"minimum > 0 and available < minimum?"}
    J -->|Yes| K["stock_status = below_minimum (strict <)<br/>reorder = minimum - available"]
    J -->|No| L["stock_status = in_stock<br/>reorder = 0<br/>(available == minimum is in_stock)"]
    I --> M{"Filter stock_status?"}
    K --> M
    L --> M
    F --> M
    M -->|"low"| N["out_of_stock + below_minimum"]
    M -->|"single status"| O["Exact status rows only"]
    I --> P["stock-summary counts + reorder_total"]
    K --> P
    L --> P
    F --> P
```

### 2.2 Threshold configuration and stock read flow

```mermaid
sequenceDiagram
    autonumber
    participant U as Inventory user (INVENTORY_ROLES)
    participant D as Dashboard Material form / Inventory pages
    participant API as /v1/materials/{id}/location-minimums + /v1/inventory/*
    participant SVC as inventory service
    participant DB as Database

    U->>D: Edit Material → Per-location minimums (blank clears)
    D->>API: GET /v1/materials/{id}/location-minimums
    API-->>D: existing overrides (including inactive history)
    D->>D: parse values; diff against existing (skip unchanged)
    D->>API: PATCH /v1/materials/{id} (global minimum if changed)
    API->>SVC: update material + audit material.updated
    loop changed overrides only
        D->>API: PUT /v1/materials/{id}/location-minimums/{location_id} {minimum_level}
        API->>SVC: require INVENTORY_ROLES resolved actor
        SVC->>DB: validate; upsert/delete override; audit material.location_minimum_changed
        API-->>D: MaterialLocationMinimumOut
    end
    D-->>U: redirect success / partial-failure banner

    U->>D: Open Inventory overview / Materials list / Material detail
    D->>API: GET /v1/inventory/availability?stock_status=low&part=...&location_id=...
    API->>SVC: availability (effective minimum map loaded once; zero rows + overrides)
    SVC-->>API: rows with minimum_level, minimum_source, stock_status, reorder_quantity, incoming_pending
    D->>API: GET /v1/inventory/stock-summary?location_id=...&part=...
    API-->>D: counts + reorder_total consistent with rows
    D-->>U: summary cards, filtered stock table, status pills, Record stock links
```

## 3. Implementation summary

### Backend
- `app/db/models/inventory.py` — `MaterialLocationMinimum` model,
  unique/check constraints + index; exported from `app/db/models/__init__.py`.
- `migrations/versions/0035_location_minimums.py` — create/drop
  `material_location_minimums` table and indexes.
- `app/api_schemas/inventory.py` — `InventoryBalanceOut` threshold fields;
  `AvailabilityOut.minimum_level/minimum_source/reorder_quantity/incoming_pending`;
  `MaterialLocationMinimumUpdate/Out/List`; `StockSummaryOut`.
- `app/services/inventory.py` — `_stock_status` DEC-03 boundary rules,
  `_location_minimum_map`/`_effective_minimum`, status filter and read-side
  override rows in `availability`, threshold fields in `balances`,
  `list_location_minimums`, `set_location_minimum` (audit + inactive rules),
  `stock_summary`.
- `app/api/v1/inventory.py` — `GET /v1/materials/{material_id}/location-minimums`,
  `PUT /v1/materials/{material_id}/location-minimums/{location_id}`,
  `GET /v1/inventory/stock-summary`, `stock_status` query param on
  `GET /v1/inventory/availability`.
- Existing MW-03 expectations updated for DEC-03 no-minimum rule (null
  threshold zero row is `no_minimum_set`, not `out_of_stock`).
- `docs/openapi.json`, `contracts/openapi/*.yaml`,
  `architecture/api_contract_registry.json` (115 paths / 143 operations / 181
  schemas; 136 implemented operations), route matrix (144 routes), table
  ownership (46 tables, 1 new INV table), registry test partition updated to
  143.

### Dashboard
- `domain/types.ts` — availability/balance threshold fields;
  `MaterialLocationMinimum`, `MaterialLocationMinimumList`, `StockSummary`.
- `infrastructure/api.ts` — `apiPut` JSON helper for the override PUT.
- `lib/inventory-stock.ts` + tests — status filter allow-list (`low`, four
  statuses), material search (`part`), minimum source/reorder labels,
  per-material stock summary/headline, materials-list chips and replenishment
  location prefill.
- `lib/material-minimums.ts` + tests — per-location input parsing/validation,
  diff against existing overrides, target list (active + retained inactive).
- `components/MaterialForm.tsx`, `app/(app)/inventory/materials/actions.ts`,
  `app/(app)/inventory/materials/new/page.tsx`,
  `app/(app)/inventory/materials/[id]/edit/page.tsx` — expandable per-location
  minimums; edit page loads existing overrides; create/update actions parse,
  diff, apply PUTs after save, revalidate paths, report partial failures.
- `components/StatusPill.tsx` + `app/globals.css` — icon + text stock status
  pills, repeated `requireRole`; summary cards, per-location form list,
  material stock table grid.
- `app/(app)/inventory/page.tsx` — stock summary cards, material/status
  filters, `Available / Min`, incoming pending, reorder, status labels and
  Record stock links; `stock_status`/`stock_part` preserved across ledger
  filters.
- `app/(app)/inventory/materials/page.tsx` — status pills, availability
  headlines, Below minimum/No stock chips, prefilled Record stock.
- `app/(app)/inventory/materials/[id]/page.tsx` — ten-column stock-by-location
  table with effective min/source, incoming pending, reorder, status pill,
  per-location Record stock; header actions target replenishment location.
- `app/(app)/inventory/locations/page.tsx` — availability rows show minimum
  source, reorder and incoming pending.

### Android
- `AvailabilityOut.minimumLevel/minimumSource/reorderQuantity/incomingPending`
  additive wire fields with safe defaults; contract test fixture updated.

## 4. Traceability and validation evidence

| Spec validation step | Evidence |
|---|---|
| 1. Global min 5, zero stock → out_of_stock, reorder 5, included in count/filter | `test_mw08_minimum_levels.py::test_global_minimum_boundaries_reorder_pending_incoming_and_holds`; dashboard summary/filter helpers |
| 2. Opening 5, `available == min` → in_stock (strict `<`) | same test; `_stock_status` boundary |
| 3. Hold 1 → available 4, below_minimum, reorder 1 | same test |
| 4. Global 5, van A override 2, van B fallback 5, both zero → each flagged with own min/reorder | `test_per_location_overrides_effective_minimum_and_no_minimum_rules` |
| 5. Null min → no_minimum_set excluded from low; min 0 at zero → out_of_stock reorder 0 | same test + `test_stock_status_filter_summary_and_balances_fields` |
| 6. Pending incoming separate; approval recalculates; outgoing/held reduce available | global min test (proposed increase → approve, pending outgoing) |
| 7. Threshold change flips status; audit includes before/after | `test_threshold_change_recomputes_status_and_audits_global_minimum`; override audit test; MaterialForm diff helper tests |
| 8. Alert dedupe/re-arm | **Deferred** to MW-10/MW-16 (optional in MW-08; no low-stock notification rows enqueued yet) |
| 9. UI filters/count/pagination agree; accessible status labels | Backend summary/filter consistency + dashboard helper/component tests; full seeded >200-row browser/axe run not executed here |
| 10. Performance/schema parity | Effective-min maps loaded once in `availability`/balances (no per-row query); OpenAPI strict + route matrix + boundaries pass |

DB-16; FR-050/054; AUD-10; MP-09/WF-09; DEC-03, DEC-08 (alerts deferred).

## 5. Verification

- Backend: `backend/tests/test_mw08_minimum_levels.py` — **6 tests** covering
  global boundary/reorder/pending incoming/outgoing/hold, per-location
  effective minimum/fallback/clear/audit/no-minimum/min-zero, override
  validation/roles/inactive history/workload actor, status filter/summary/
  balances fields, threshold change audit, migration 0035 upgrade/downgrade.
  Full backend suite: **499 passed** under `TZ=UTC` (the two pre-existing
  date-window report/export tests fail when the local calendar date differs
  from the backend UTC date, e.g. PST after 16:00; unrelated to MW-08).
- Dashboard: **168 tests passed in 21 files**, `npm run typecheck`,
  `npm run lint`, `npm run build` passed.
- Android: `./gradlew :app:testDebugUnitTest` — **BUILD SUCCESSFUL**.
- Scripts/contracts: script tests **170 passed**; OpenAPI strict (115 paths /
  143 operations / 181 schemas), API contract registry (12 services, 136
  implemented operations), service contracts current, contract parity,
  architecture boundaries, PII scan, route authorization matrix (144 routes),
  table ownership (46 tables), consumer contracts, doc counts.

## 6. Notes and deferred items

- **Low-stock alert notifications** (outbox rows, recipient routing, dedupe
  `(material_id, location_id, threshold_version)`, re-arm on recovery):
  deferred to MW-10 (approval routing) / MW-16 (notification centre). The
  status evaluation and threshold-version audit foundation is in place; no
  notification is currently sent on crossing low.
- **No global zero sweep:** availability read-side rows are generated for
  active default locations and active override pairs, not every
  material × location cartesian product. Clearing an override on an unstocked
  location removes its zero row until stock exists (then global fallback
  applies).
- **Negative exception precedence:** dashboard `effectiveStockStatus` still
  renders audited negative stock as `negative_exception`; summary counts use
  backend `stock_status` and therefore count negative rows in
  `out_of_stock`/low where applicable.
- **Axe/browser E2E** and a large seeded >200-row UI pagination run were not
  executed in this environment; automated backend tests validate filter/summary
  consistency and dashboard unit tests validate helper/filter logic.
