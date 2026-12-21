# MW-05 — Pricing/GST/Cost Masking Across Material-Bearing APIs

**Type:** Implementation record + updated fix workflow · **Date:** 2026-12-20 · **Issue:** MW-05 (Gate 0)  
**Decisions:** DEC-02 (commercial field rights), DEC-07 (audit masking) · **Depends on:** MW-13 actor resolution  
**Companion:** [MW-13 UX revalidation](mw-13-ux-revalidation.md) · **Tests:** `backend/tests/test_mw05_pricing_visibility.py`  
**Sign-off:** Gate 0 Security Lead sign-off recorded 2026-12-20 (see [`architecture/route_authorization_matrix.json`](../../../architecture/route_authorization_matrix.json)).

---

## 1. Resolved policy (single rule)

| Flag / field | `PRICE_ROLES` (reporting_manager, master_data_admin, system_admin, inventory_user) | `COST_ROLES` (master_data_admin, system_admin) | All other roles (field_visitor, website_admin) |
|---|---|---|---|
| `unit_price_minor` (sale price) | value | value | `null` |
| `gst_rate_bp` (GST) | value | value | `null` |
| `cost_price_minor` / valuation keys (when present) | `null` | value | `null` |
| `price_visible` | `true` | `true` | `false` |
| `cost_visible` | `false` | `true` | `false` |
| `hsn_sac`, identity, stock fields | visible | visible | visible |

- Implemented once in `app/services/inventory.py`: `PRICE_ROLES`, `COST_ROLES`, `PricingVisibility`,
  `pricing_visibility(db, actor)`, `mask_material_pricing(data, visibility)` and
  `serialize_material(row, visibility=...)`.
- `serialize_material(row)` without `visibility` remains the **raw** serializer for audit snapshots and
  internal callers; every API response passes `visibility=...`.
- Service/workload callers use the MW-13 resolved actor — no implicit service price visibility.
- Cost keys are masked generically when present so MW-04 can add `cost_price_minor` without changing the rule.

## 2. Updated masking workflow

```mermaid
flowchart TD
    A[Material-bearing API response] --> B[pricing_visibility(db, actor)]
    B --> C{roles ∩ PRICE_ROLES?}
    B --> D{roles ∩ COST_ROLES?}
    C -->|Yes| E[price_visible = true<br/>keep unit_price_minor + gst_rate_bp]
    C -->|No| F[price_visible = false<br/>unit_price_minor = null<br/>gst_rate_bp = null]
    D -->|Yes| G[cost_visible = true<br/>cost/valuation keys kept if present]
    D -->|No| H[cost_visible = false<br/>cost/valuation keys nulled if present]
    E --> I[mask_material_pricing payload]
    F --> I
    G --> I
    H --> I
    I --> J[Response schema MaterialOut / MaterialWithAvailability<br/>includes price_visible + cost_visible]
    J --> K[Dashboard / Android render only when flag true]
```

### Sequence — same rule for every material endpoint

```mermaid
sequenceDiagram
    autonumber
    participant C as Client (Dashboard BFF / Android)
    participant API as FastAPI route
    participant S as inventory service
    participant DB as Database

    C->>API: GET /v1/materials (or barcode / create / patch / image)
    API->>API: require_actor or require_inventory (MW-13)
    API->>S: pricing_visibility(db, actor)
    S->>DB: load actor role codes
    S-->>API: PricingVisibility(price_visible, cost_visible)
    alt list / barcode / create / update / image
        API->>S: list_materials / material_with_availability / serialize_material(..., visibility)
        S->>S: mask_material_pricing(payload, visibility)
        S-->>API: masked payload + flags
        API-->>C: 200 MaterialOut / MaterialWithAvailability (+ nulls & flags)
    end
```

## 3. Endpoint coverage audit

| Endpoint / response | Response type | MW-05 handling |
|---|---|---|
| `GET /v1/materials` | `MaterialOut[]` | Masked via `pricing_visibility` + `list_materials(visibility=...)`; flags included |
| `GET /v1/materials/by-barcode/{code}` | `MaterialWithAvailability` | Replaced service shortcut; uses shared helper; adds `cost_visible` |
| `POST /v1/materials` | `MaterialOut` | Masked for resolved writer; flags included |
| `PATCH /v1/materials/{id}` | `MaterialOut` | Masked for resolved writer; flags included |
| `PUT /v1/materials/{id}/image` | `MaterialOut` | Masked for resolved writer; flags included |
| `DELETE /v1/materials/{id}/image` | 204 | No body |
| `GET /v1/materials/{id}/image` | image bytes | No pricing fields |
| `GET /v1/inventory/availability` | `AvailabilityOut[]` | No price/GST/cost fields; regression-tested |
| `GET /v1/inventory/balances` | `InventoryBalanceOut[]` | No price/GST/cost fields; regression-tested |
| `GET /v1/inventory/transactions`, `/{id}` | `MaterialTxnOut` | No price/GST/cost fields; regression-tested |
| `GET/POST /v1/inventory/holds`, release | `InventoryHoldOut` | No price/GST/cost fields; regression-tested |
| `GET/POST /v1/tickets/{id}/materials` | `MaterialTxnOut` | No material master price/GST/cost; regression-tested |
| `GET /v1/reports/materials`, `GET /v1/exports/materials` (JSON/CSV) | report rows | No price/GST/cost columns; regression-tested |
| `GET /v1/commercial/register` | `CommercialRegisterItemOut` | Commercial document totals only; no material master pricing fields; accepted commercial audiences remain ticket-scoped (owner/team/admin) |
| Quotations / POs / finance export | commercial documents | Existing commercial role policy retained; material master pricing not embedded; accepted audiences documented here (commercial/approver roles + owner-scoped register) |
| Audit read endpoints (MW-11/MW-14) | not built yet | Must reuse `mask_material_pricing`; stored audit snapshots keep raw values (`test_mw05_pricing_visibility.py`) |

## 4. Consumer / UX updates

- **Backend schemas**: `MaterialOut.unit_price_minor` is nullable (`int | None`), adds `price_visible` and
  `cost_visible`; `MaterialWithAvailability` adds `cost_visible`.
- **Contracts**: `docs/openapi.json` and `contracts/openapi/inv.yaml` (plus generated service headers)
  regenerated; `architecture/api_contract_registry.json` source checksum updated.
- **Dashboard types**: `MaterialMaster` has nullable `unit_price_minor`, `price_visible`, `cost_visible`;
  `MaterialSummary` carries optional flags. Dashboard pickers (`/inventory/holds`) render identity only.
- **Android**: `MaterialOut` has nullable `unitPriceMinor` + `priceVisible`/`costVisible`;
  `MaterialWithAvailability` adds `costVisible`; quotation material picker shows code/name only and
  prefills rate only when `priceVisible` is true.
- **UI rule for MW-04/MW-06**: render sale price/GST only when `price_visible`, cost/valuation only when
  `cost_visible`; never show raw paise/bp to end users.

## 5. Role × visibility matrix

| Role | Sale price `price_visible` | GST | Cost/valuation `cost_visible` |
|---|---|---|---|
| `field_visitor` | `false` (null) | `false` (null) | `false` (null) |
| `website_admin` | `false` (null) | `false` (null) | `false` (null) |
| `reporting_manager` | `true` | `true` | `false` (null) |
| `inventory_user` | `true` | `true` | `false` (null) |
| `master_data_admin` | `true` | `true` | `true` |
| `system_admin` | `true` | `true` | `true` |

`inventory_user` reads price/GST in permitted contexts; commercial field **edit** restriction
(`COMMERCIAL_FIELD_FORBIDDEN`) is delivered with MW-04 per DEC-02.

## 6. Verification

- `backend/tests/test_mw05_pricing_visibility.py` — role × identity-mode matrix, mutation responses,
  non-material payload leak checks, audit raw-value retention: **3 passed**.
- Full backend: **423 passed**. Dashboard: **38 tests**, typecheck/lint/build pass. Android unit tests pass.
- Contract checks: OpenAPI strict pass, service contracts current, API contract registry pass, doc counts check pass.
- Architecture boundaries pass, PII scan pass, route authorization matrix pass.
