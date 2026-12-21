# MW-03 — Zero-Stock Visibility via Left-Join Read Model

**Type:** Implementation record + updated read-model workflow · **Date:** 2026-12-20 · **Issue:** MW-03 (Gate 1)  
**Blocks:** MW-08 (low-stock alerts), MW-01 UI zero-stock visibility  
**Tests:** `backend/tests/test_mw03_zero_stock.py`

---

## 1. Resolved read-model behaviour (read-side only, no writes)

- Creating a material still writes **no** `inventory_balances` row.
- `GET /v1/inventory/availability` reads existing balance rows **plus** a read-side zero row for
  `(active material, active default location)` when no balance row exists for that pair.
  - Zero rows: `on_hand=0, proposed=0, held=0, available=0, new_quantity=0, used_collected_quantity=0`,
    `last_activity_at=null`.
  - Materials with no default location get **no** NULL-location availability row; they appear in the
    balances/stock-on-hand summary as `Unassigned` ("No default location" with Set default location link).
  - `view=new_for_replacement|used_collected` excludes zero rows.
  - `include_inactive=false` (default) excludes inactive materials and their balances; `include_inactive=true`
    includes them for admin history.
  - Keyset `cursor` + `limit` (≤500) returns bounded pages with `next_cursor`.
- `GET /v1/inventory/balances` adds `include_zero=true` (default) and `include_inactive=false`:
  - existing balance rows (including legacy NULL-location `Unassigned` bucket),
  - zero row at active default location when missing,
  - `Unassigned` zero summary for no-default-location materials with no balance rows at all,
  - `include_zero=false` returns only materialised balances.
- No material × all-locations cartesian product is generated.
- `GET /v1/materials` adds keyset cursor pagination (`next_cursor`) ordered by `(name, code)`.

## 2. Stock status / effective minimum (MW-03 → MW-08 foundation)

Each availability row carries `effective_minimum` (currently `materials.minimum_level`, the global fallback;
per-location overrides arrive with MW-08) and `stock_status`:

| Condition | `stock_status` |
|---|---|
| `available <= 0` (including zero stock with no threshold — “No stock recorded”) | `out_of_stock` |
| `available > 0`, no effective minimum | `no_minimum_set` |
| `effective_minimum > 0` and `0 < available < effective_minimum` (strict `<`) | `below_minimum` |
| `available >= effective_minimum` (or minimum = 0 with stock > 0) | `in_stock` |

Pending incoming is not counted in `available`; pending outgoing reduces `available`; active holds reduce
`available` without changing `on_hand`.

## 3. Honest failure field

`availability_stale` / `stale` were always `false` and misleading. MW-03 removes them from
`AvailabilityOut`/`AvailabilityList`/`MaterialWithAvailability`, OpenAPI, dashboard types and Android models.
`projection_status` is intentionally **not** emitted until MW-15 supplies a real drift check.

## 4. Updated workflow

### 4.1 Zero-stock visibility flow

```mermaid
flowchart TD
    A[Create material POST /v1/materials] --> B[Write Material + audit only<br/>NO inventory_balances row]
    B --> C{GET /v1/inventory/availability}
    C --> D{existing InventoryBalance row?}
    D -->|Yes| E[Return balance row + buckets<br/>compute status/effective minimum]
    D -->|No| F{active material with active default location?}
    F -->|Yes| G[Read-side zero row at default location<br/>on_hand/proposed/held/available = 0]
    F -->|No, no default location| H[Omitted from availability<br/>shown in balances as Unassigned]
    G --> I[Merge with materialised rows<br/>sort + keyset cursor page]
    E --> I
    I --> J[Response: effective_minimum, stock_status, next_cursor<br/>no stale/projection_status fields]
    H --> K[GET /v1/inventory/balances include_zero=true<br/>Unassigned zero summary row]
    J --> L[Dashboard Inventory / Locations / Material detail<br/>zero stock visible + No stock recorded]
    K --> L
```

### 4.2 Availability row decision

```mermaid
flowchart LR
    A[Request filters:<br/>material_id / part / category / location_id / view / cursor] --> B{Materialised balance rows<br/>matching filters}
    B --> C[Include active filter unless include_inactive]
    C --> D{view is None?}
    D -->|No: new_for_replacement / used_collected| E[View filters on new/used quantity<br/>zero rows excluded]
    D -->|Yes| F[Zero candidates:<br/>Material JOIN active default StockLocation<br/>NOT EXISTS balance at that pair]
    F --> G[Apply material filters + cursor]
    E --> H[Merge both sources<br/>sort by material_code, location_code]
    G --> H
    H --> I[limit+1 -> items[:limit] + next_cursor]
```

### 4.3 Status evaluation sequence

```mermaid
sequenceDiagram
    autonumber
    participant C as Client / Barcode
    participant API as GET /v1/inventory/availability
    participant DB as Database
    participant UI as Dashboard

    C->>API: availability?material_id=M
    API->>DB: balances join Material/StockLocation + held subquery
    API->>DB: zero candidates for active default location (NOT EXISTS balance)
    DB-->>API: balance rows + zero candidates
    API->>API: available = max(0, on_hand - proposed - held)
    API->>API: effective_minimum = material.minimum_level
    API->>API: stock_status = out_of_stock | below_minimum | in_stock | no_minimum_set
    API-->>C: items [+ next_cursor], no stale field
    C-->>UI: Materials list / Material detail / Locations
    UI->>UI: status text/pill; zero row shows No stock recorded<br/>no default => Unassigned + Set default location

    Note over C,DB: First approved movement writes one balance row;<br/>the next read replaces the zero row (no duplicate).
```

## 5. Implementation summary

### Backend
- `services/inventory.py`:
  - `availability(...)`: left-join read model, zero rows at active default location, status/effective minimum,
    `include_inactive`, keyset cursor, no `stale`.
  - `balances(...)`: `include_zero` + `include_inactive`, default-location and Unassigned zero rows,
    no zero-row persistence.
  - `list_materials(...)`: keyset cursor `(name, code)` returning `(items, next_cursor)`.
  - `_stock_status(...)` helper shared by availability rows.
  - `material_with_availability`: removes `availability_stale`.
- `api_schemas/inventory.py`:
  - `AvailabilityOut.effective_minimum`, `AvailabilityOut.stock_status`;
  - `AvailabilityList.next_cursor`; removes `stale`;
  - `MaterialWithAvailability` removes `availability_stale`;
  - `MaterialList.next_cursor`.
- `api/v1/inventory.py`: cursor/include params on materials/availability/balances.
- `db/models/inventory.py` + migration `0027`: index
  `ix_materials_active_default_location(active, default_location_id)`; existing unique
  `inventory_balances(material_id, location_id)` covers balance lookups.

### Dashboard
- `domain/types.ts`: availability fields/status + `next_cursor`; `MaterialList.next_cursor`.
- `lib/format.ts`: `stockStatusLabel`.
- `/inventory` Stock on hand shows zero rows, “No stock recorded”, and `Unassigned` →
  “No default location” + **Set default location** link; empty state explains opening stock.
- `/inventory/materials` cards show stock summary/status from the read model (`No stock recorded`,
  `No default location` + Set default location, or available/on-hand summary).
- `/inventory/materials/[id]` shows **Stock by location** (on hand/proposed/held/available/min/status/last
  movement), zero stock text and a visible **Record opening stock** control (wired to S5 in MW-01.1).
- `/inventory/locations` availability rows show status and effective minimum.

### Android
- `AvailabilityOut` adds `effective_minimum`, `stock_status`; `AvailabilityList` replaces `stale` with
  `next_cursor`; `MaterialWithAvailability` removes `availability_stale`.

### Contracts
- `docs/openapi.json`, `contracts/openapi/inv.yaml`, service contracts and
  `architecture/api_contract_registry.json` checksum updated for the additive fields and the intentional
  removal of `stale`/`availability_stale`.

## 6. Verification

- `backend/tests/test_mw03_zero_stock.py` — **8 tests**: zero row read-side/no DB write, unassigned summary,
  first movement replaces zero row, default-location move preserves explicit stock, inactive filtering,
  status boundaries (including min 0/null/pending/hold), view filters/location validation, cursor
  pagination/no cartesian, removed stale fields.
- Full backend: **435 passed**.
- Dashboard: **96 tests** after format helper tests (see final run), `typecheck`, `lint`, `build` pass.
- OpenAPI strict, API contract registry, service contracts, doc counts, route authorization matrix pass.

## 7. Deferred to later Gate 1 items

- MW-01.1 delivered the S5 opening-stock form wired from the zero-stock CTA (see
  `docs/audit/mw-01-1-opening-stock.md`); MW-01.2 delivered adjustments (propose →
  second-person approval) in the same form and the S6 stock impact card (see
  `docs/audit/mw-01-2-adjustments.md`).
- MW-04: sale price / chargeable / cost fields (MW-05 masking already in place).
- MW-08: per-location minimum overrides (`minimum_source`, `reorder_quantity`, alerts/filter chips).
- MW-15: honest `projection_status` sourced from drift check.
