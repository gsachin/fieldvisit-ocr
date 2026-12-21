# MW-04 — Material Pricing, Chargeability & Cost/Valuation

**Type:** Implementation record + updated workflow · **Date:** 2026-12-20 · **Issue:** MW-04 (Gate 1)  
**Decisions:** DEC-02 (field rights), DEC-05 (guards context), DEC-10 (formatting) · **Depends on:** MW-05 masking, MW-06 route/role gate  
**Tests:** `backend/tests/test_mw04_material_pricing.py`, `dashboard/lib/material-pricing.test.ts`

---

## 1. Resolved pricing model

- `chargeable: boolean` (non-null, default `false`) is explicit. It is never inferred from price at
  read time; legacy rows are backfilled once by migration `0028` (`unit_price_minor > 0` → `true`).
- `unit_price_minor: integer ≥ 0` (sale price, paise, max `100_000_000` = ₹10,00,000.00).
  - `chargeable=true` requires `unit_price_minor > 0`.
  - `chargeable=false` requires `unit_price_minor = 0`.
  - The pair is validated on create and on the **effective** values of a partial PATCH; a PATCH
    changing only one side is rejected with `422 VALIDATION_FAILED` and field message
    “Enter a sale price above ₹0 or untick Chargeable part.” / “Sale price must be ₹0 for a
    non-chargeable part.” A DB check constraint enforces the same invariant.
- `cost_price_minor: integer ≥ 0 | null` is the optional standard cost in paise. `null` means
  “Not set” (never ₹0 for display). Only `COST_ROLES` (`master_data_admin`, `system_admin`) can
  see or edit it; a PATCH with `cost_price_minor: null` clears it.
- `gst_rate_bp: integer 0–10000 | null` remains stored in basis points; the dashboard accepts/display
  GST as a percentage (up to 2 decimals, e.g. `18` → `1800`, `18.5` → `1850`) and never shows raw bp.
- `hsn_sac` remains a commercial field restricted to the same editors.
- `inventory_transactions.received_cost_price_minor` (nullable, migration `0028`) stores the
  receipt/opening cost snapshot at a location; MW-18/MW-01 will capture it on their entry forms.
- **Valuation:** effective cost at a location is the latest approved transaction
  `received_cost_price_minor` for that location, falling back to `material.cost_price_minor`.
  `stock_value_minor = Σ(on_hand × effective_cost)` across balance rows, rounded half-up to whole
  paise. If any location carrying stock has no effective cost (or no cost is set anywhere), the
  result is `null` (“Valuation unavailable — set cost price”), never `0`. Only `COST_ROLES`
  receive non-null valuation/cost values; everyone else gets `null` and `cost_visible=false`.

## 2. Field rights and visibility matrix (DEC-02 / MW-05)

| Field | `master_data_admin` / `system_admin` (`COST_ROLES`) | `inventory_user` | `reporting_manager` | `field_visitor` / `website_admin` |
|---|---|---|---|---|
| Sale price (`unit_price_minor`), GST (`gst_rate_bp`), `price_visible` | View + edit | View read-only (`price_visible=true`) | View where permitted read/report contexts | Masked `null`, `price_visible=false` |
| `chargeable` | View + edit | View read-only | View | View (non-financial badge) |
| `cost_price_minor`, `stock_value_minor`, `cost_visible` | View + edit (`cost_visible=true`) | Masked `null`, `cost_visible=false` | Masked `null`, `cost_visible=false` | Masked `null`, `cost_visible=false` |
| `hsn_sac` | View + edit | View read-only | View | View |
| Stock fields (`name`, `unit`, `category`, part/barcode, `minimum_level`, `default_location_id`, `serialised`, image) | Edit | Edit | Denied (route 403) | Denied (route 403) |

Backend guard: any create/PATCH payload containing a field in `COMMERCIAL_FIELDS`
(`unit_price_minor`, `gst_rate_bp`, `hsn_sac`, `cost_price_minor`, `chargeable`) from a caller whose
resolved actor roles lack `COST_ROLES` → `403 COMMERCIAL_FIELD_FORBIDDEN` with a field list per
restricted field. `inventory_user` responses still mask cost/valuation.

## 3. Updated workflow diagrams

### 3.1 S2 Materials form validation & mutation flow

```mermaid
flowchart TD
    A[Open /inventory/materials/new or id/edit] --> B{requireRole INVENTORY_ROLES}
    B -->|denied| Z[/no-access/]
    B -->|allowed| C{hasRole MASTER_DATA_ROLES?}
    C -->|No: inventory_user| D[Pricing & tax section disabled with lock hint<br/>cost price input not rendered]
    D --> E[Client skips commercial validation<br/>action omits all commercial fields]
    E --> F[POST/PATCH stock fields only<br/>existing commercial values preserved]

    C -->|Yes| G[Chargeable checkbox · Sale price ₹ · Cost price ₹ · GST % · HSN/SAC]
    G --> H[Submit: validateMaterialPricing exact integer parsing]
    H -->|field errors| I[Inline field errors<br/>no request sent]
    I --> G
    H -->|valid| J[Action maps to paise/bp:<br/>unit_price_minor, cost_price_minor, gst_rate_bp, hsn_sac, chargeable]
    J --> K[POST /v1/materials or PATCH /v1/materials/id]
    K --> L[ensure_commercial_fields_allowed actor fields_set]
    L -->|inventory_user forged field| M[403 COMMERCIAL_FIELD_FORBIDDEN<br/>plain-language error banner]
    L -->|allowed| N[_validate_chargeable_price on effective pair]
    N -->|mismatch| O[422 VALIDATION_FAILED<br/>field-specific message]
    N -->|valid| P[Persist + audit material.created/updated<br/>before/after includes chargeable price cost GST]
    P --> Q[Response masked per actor:<br/>price_visible / cost_visible / stock_value_minor]
    Q --> R[Redirect to /inventory/materials?created=1[&chargeable=1] or ?updated=1]
```

### 3.2 Chargeable ↔ sale-price state machine

```mermaid
stateDiagram-v2
    [*] --> NonChargeable: chargeable=false, unit_price_minor=0
    NonChargeable --> Chargeable: PATCH chargeable=true AND unit_price_minor>0
    Chargeable --> NonChargeable: PATCH chargeable=false AND unit_price_minor=0
    NonChargeable --> Rejected: price>0 / chargeable=true with price=0
    Chargeable --> Rejected: price=0 / chargeable=false while price>0
    Rejected --> NonChargeable: correct both fields consistently
    Rejected --> Chargeable: correct both fields consistently
    note right of Rejected
      422 VALIDATION_FAILED, no row mutation
      DB check constraint ck_materials_chargeable_price
    end note
```

### 3.3 Role-aware read response flow

```mermaid
flowchart LR
    A[Resolved actor MW-13<br/>user JWT / service actor / workload actor] --> B[Load roles from DB]
    B --> C{roles intersect COST_ROLES?}
    C -->|Yes: master_data_admin / system_admin| D[price_visible=true<br/>cost_visible=true<br/>sale price + GST + chargeable + cost + stock_value_minor]
    C -->|No| E{roles intersect PRICE_ROLES?}
    E -->|Yes: inventory_user / reporting_manager| F[price_visible=true cost_visible=false<br/>sale price + GST + chargeable; cost and valuation null]
    E -->|No: field_visitor / website_admin| G[price_visible=false cost_visible=false<br/>price/GST/cost/valuation null; chargeable badge visible]
```

### 3.4 Stock valuation sequence (COST_ROLES only)

```mermaid
sequenceDiagram
    autonumber
    participant U as Master-data / system admin UI
    participant API as GET /v1/materials or by-barcode
    participant S as inventory service
    participant DB as Database

    U->>API: List / barcode request (resolved actor)
    API->>S: pricing_visibility(actor)
    S->>DB: roles for actor
    DB-->>S: price_visible / cost_visible
    alt cost_visible=false
        API-->>U: cost_price_minor=null, stock_value_minor=null
    else cost_visible=true
        API->>S: stock_valuations(db, materials)
        S->>DB: latest approved received_cost_price_minor per (material, location)
        S->>DB: on_hand per (material, location)
        loop each material with stock
            S->>S: effective = latest snapshot(location) ?? material.cost_price_minor
            alt effective missing for a stocked location
                S->>S: valuation = null ("Valuation unavailable — set cost price")
            else effective present
                S->>S: total += on_hand × effective; round half-up to paise
            end
        end
        S-->>API: stock_value_minor map
        API-->>U: MaterialOut / MaterialWithAvailability with cost and valuation
    end
```

## 4. UI changes (S1–S3)

- **S1 `/inventory/materials`**: cards show chargeable/non-chargeable pill, sale price + GST when
  `price_visible`, and cost price/valuation only when `cost_visible` (missing cost shows
  “Cost not set · Valuation unavailable — set cost price”). Creating a chargeable part redirects with
  `?created=1&chargeable=1`, showing “Material created. Chargeable part — customer-billable
  consumption will require an approved release.” with an expandable release-policy help panel.
- **S2 `/inventory/materials/new` and `[id]/edit`**: grouped Identity / Pricing & tax / Stock rules /
  Description & image sections. Pricing & tax has Chargeable checkbox + policy hint, Sale price (₹)
  with placeholder `0.00`, Cost price (₹) rendered only for `COST_ROLES` (placeholder `Not set` with
  “Used for stock valuation reports; not shown on customer documents.”), GST rate (%) and HSN/SAC.
  `inventory_user` sees pricing/GST/HSN disabled with lock hint; cost is absent. Edit mode shows the
  snapshot note: “Existing quotations and transactions keep their captured prices.”
  `lib/material-pricing.ts` performs exact integer parsing and inline validation (no silent rounding;
  `1,23,456.78` accepted; 3 decimals/negative/non-numeric/over-max rejected inline before any request).
- **S3 `/inventory/materials/[id]`**: header shows Chargeable/Non-chargeable pill; Pricing & tax shows
  chargeable, sale price, GST, HSN/SAC and, only when `cost_visible`, Cost price (`Not set` when null)
  and Stock valuation (`Valuation unavailable — set cost price` when null). Formatting uses
  `Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" })` (`₹1,23,456.78`) and GST as a
  percentage (`18%`), never raw paise/basis points.
- **Actions**: every action still repeats `requireRole(INVENTORY_ROLES)`; commercial fields are only
  parsed/sent when `hasRole(MASTER_DATA_ROLES)` and cost only when `hasRole(COST_ROLES)`. Backend
  validation errors map to plain language (`VALIDATION_FAILED` first field message,
  `COMMERCIAL_FIELD_FORBIDDEN` wording).

## 5. Backend details

- `db/models/inventory.py`: `Material.chargeable` (non-null, default false, server default 0),
  `Material.cost_price_minor` (nullable), `InventoryTransaction.received_cost_price_minor` (nullable);
  check constraints `ck_materials_chargeable_price`, `ck_materials_cost_price_non_negative`,
  `ck_inventory_txn_received_cost_non_negative`.
- Migration `0028_material_pricing_cost.py`: adds the columns, backfills
  `chargeable = (unit_price_minor > 0)`, adds the constraints; downgrade drops them in reverse.
- `api_schemas/inventory.py`: `MaterialOut` adds `chargeable`, `cost_price_minor`,
  `stock_value_minor`; `MaterialCreate` adds `chargeable`, `cost_price_minor`; `MaterialUpdate` adds
  `chargeable` (not null) and `cost_price_minor` (null clears); `MaterialWithAvailability` adds the
  same output fields.
- `services/inventory.py`: `_validate_chargeable_price`, `mask_material_pricing` cost masks,
  `stock_valuations` batch valuation, `material_response`; create/update enforce the effective pair
  before mutation; ticket material commercial gate now keys on `material.chargeable` (MW-02 will add
  billable-to-customer and movement-type rules); `serialize_material` retains raw cost/chargeable in
  audit snapshots.
- `api/v1/inventory.py`: material create/update/image responses use `material_response`.
- `MaterialOut` cost/valuation masking follows MW-05 across list, barcode, create, patch and image
  responses and all identity modes (user JWT, service-key actor, workload actor).

## 6. Contracts, Android and tests

- Regenerated `docs/openapi.json`, `contracts/openapi/*.yaml` and updated
  `architecture/api_contract_registry.json` source checksum.
- Android `MaterialOut`/`MaterialWithAvailability` decode `chargeable`, `cost_price_minor`,
  `stock_value_minor` (plus price/GST on barcode result) with safe defaults; `ServiceContractTest`
  covers the new fields.
- Backend `tests/test_mw04_material_pricing.py`: exact pricing round-trip/list/barcode/audit;
  chargeable/price coupling on create + partial PATCH; cost/commercial field rights across JWT,
  service-key and workload modes; cost/valuation masking across roles; valuation from material cost
  and latest received-cost snapshot; unavailable valuation when cost missing; migration 0028
  backfill/downgrade.
- Dashboard: `lib/material-pricing.test.ts` (11 tests: exact paise/GST parsing, round-trip input
  formatting, chargeable validation, inline errors, cost omit), `lib/format.test.ts` (Indian
  grouping `₹1,23,456.78`, `18%`), `lib/format.ts` helper hardening.
- Existing tests updated to pass consistent `chargeable` with priced materials; migration 0026 seed
  updated to insert the 0025 schema with raw SQL because the ORM now carries 0028 columns.

## 7. Verification

- Backend: full suite **440 passed** (including `tests/test_mw04_material_pricing.py` — 5 tests —
  and updated MW-05/MW-06/material/inventory/migration suites).
- Dashboard: **107 tests passed** (12 files), `npm run typecheck`, `npm run lint`, `npm run build`
  passed.
- Android: `./gradlew :app:testDebugUnitTest` passed.
- Repo checks: OpenAPI strict (97 paths / 123 operations / 162 schemas), API contract registry,
  service contracts, contract parity, architecture boundaries, PII scan, route authorization matrix
  (124 routes), script tests **170 passed**, doc counts.
- Manual usability/task test (MDA creates chargeable material with all pricing fields ≤120s / ≤12
  interactions, ≥4/5 unaided) was **not run** in this environment; the form groups the fields and
  provides inline errors to support that test.

## 8. Deferred / follow-through

- MW-01.1 opening stock now accepts optional `received_cost_price_minor` from `COST_ROLES`
  (`system_admin` poster form / API) and stores it on the approved opening ledger row for valuation.
- MW-18 supplier receipts will capture `received_cost_price_minor` on the receipt entry form using the
  same transaction column and valuation consumption.
- MW-02 will extend the commercial gate beyond `chargeable` to customer-billable ticket context and
  movement-type rules (`used`/`replaced` only).
- MW-11/MW-14 audit viewers will mask `cost_price_minor`/`chargeable` diffs using the same
  `COST_ROLES`/`PRICE_ROLES` helper; the raw audit snapshot deliberately retains values for that
  read-side masking.
