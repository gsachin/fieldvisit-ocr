---
name: inventory-materials
description: Use when working on or auditing materials, pricing (unit_price_minor/GST), stock locations, holds, inventory ledger transactions, balances, availability/barcode, and negative-stock override in the Anita Field Service backend and dashboard.
---

# Inventory & Materials

Covers materials master data, stock locations, holds, the movement ledger, balance/availability projection, barcode lookup and the negative-stock override. Frontend lives under `dashboard/app/(app)/inventory*` and `dashboard/app/(app)/admin/materials`; backend in `backend/app/api/v1/inventory.py`, `backend/app/services/inventory.py`, schemas in `backend/app/api_schemas/inventory.py` and models in `backend/app/db/models/inventory.py`.

## 1. Backend route map

| Route | Purpose | Gate |
|---|---|---|
| `GET /v1/materials` | List materials (`q`, include_inactive, limit 200) | `require_client`; price visibility filtered by role (`_field_location_scope` / `price_visible` in `inventory.py`) |
| `GET /v1/materials/{id}` | Single material with availability | `require_client` |
| `POST /v1/materials` | Create material (`unit_price_minor`, `gst_rate_bp`, etc.) | `require_inventory_or_service` |
| `PATCH /v1/materials/{id}` | Update material | `require_inventory_or_service` |
| `GET/PUT/DELETE /v1/materials/{id}/image` | Material image | `require_client` / `require_inventory_or_service` |
| `GET /v1/inventory/transactions` | Ledger (filters: status, type, location, centre, from/to, cursor) | `require_client` |
| `GET /v1/inventory/transactions/{id}` | Transaction detail | `require_client` |
| `POST /v1/inventory/transactions/{id}/decision` | Approve/reject; body has `allow_negative` + `override_reason` + comment | decision route in `inventory.py` (role-gated; view line ~372/385) |
| `GET/POST/PATCH /v1/stock-locations` | Location master (`kind`: stores/van/engineer, user_id, warehouse_location_id, active) | `require_client` / `require_inventory_or_service` |
| `GET /v1/inventory/availability` | Availability projection (`limit`, `location_id`, `view` = `new_for_replacement`/`used_collected`) | `require_client` |
| `GET/POST /v1/inventory/holds` | List/create holds | `require_inventory_or_service` for create |
| `POST /v1/inventory/holds/{id}/release` | Release a hold | `require_inventory_or_service` |
| `GET /v1/inventory/balances` | Aggregate balances | `require_client` |
| `GET /v1/inventory/barcode/{code}` (lookup) | Barcode lookup | `require_client` |
| Opening stock / stock adjustment | In `inventory.py` (see route list around `inventory/transactions`/opening/opening-balance) | `require_inventory_or_service` |

Verify exact decorator names/lines in `backend/app/api/v1/inventory.py` before citing.

## 2. Domain invariants

- **Quantities**: movement approval applies signed quantity to `on_hand` and condition buckets in the same transaction as status transition; ledger never mutated in place. Holds reduce `available` but not `on_hand`.
- **Negative projected stock**: blocked by `NEGATIVE_STOCK_BLOCKED`. Override requires BOTH `allow_negative=true` AND a non-blank `override_reason`, AND an override-authorised role (`inventory_user` or `system_admin`; service callers are allowed). Check the exact override role helper in `deps.py`/`inventory.py`.
- **Money**: `unit_price_minor` stored in paise; `gst_rate_bp` in basis points. Backend accepts and returns `unit_price_minor` on material create/update and `MaterialOut`; some field-scoped roles may not see price.
- **Holds**: require material, location, positive quantity, future expiry, source type; release transitions hold and frees available stock.
- **Condition buckets**: new/used/refurbished-style buckets tracked on materials/transactions; verify enums in `app/db/models/enums.py` (`InventoryTxnType`, condition enums) rather than guessing.
- **Idempotency**: create material, material update (per route), image PUT/DELETE, location create/PATCH, hold create/release, transaction decisions — check which call `idempotency.idempotency_key(request)` before assuming `Idempotency-Key` is required. Summary of verified facts at 2026-12-19: material create/update/toggle actions send keys; material image PUT/DELETE in dashboard omit keys because backend image routes do not require `Idempotency-Key`.
- **Audit**: material create/update and stock decisions record audit rows; transaction events include before/after quantities.

## 3. Dashboard surfaces (live)

| Route | Gate | What exists | Known gaps |
|---|---|---|---|
| `/inventory` | `INVENTORY_ROLES` | Pending proposed transactions (`limit=100`), balances (`/v1/inventory/balances` unpaginated), ledger filters (type/location/centre/from/to/cursor via `lib/inventory-ledger.ts`), link to `/inventory/[id]`, `/inventory/locations`, `/inventory/holds` | No pagination for balances; no direct stock-adjust/opening-stock creation UI |
| `/inventory/[id]` | `INVENTORY_ROLES` | Transaction detail + evidence + `MaterialDecisionForm` (approve/reject + comment) | **No `allow_negative`/`override_reason` fields**; backend supports them. Reject comment not required server-side |
| `/inventory/locations` | `INVENTORY_ROLES` | Location master (`include_inactive=true`) combined with availability (`limit=200`, optional `view`); create/toggle locations (raw UUID inputs for user/warehouse) | No dedicated `/inventory/availability` page despite BRD DB route; UUID typing UX |
| `/inventory/holds` | `INVENTORY_ROLES` | List holds, create hold form (validates qty/future expiry/source type; active materials/locations), release action | Contains materials lookup via `/v1/materials?limit=200` / search |
| `/admin/materials` | `MASTER_DATA_ROLES` | Material create/edit/toggle, image upload/delete | **Excludes `inventory_user`** despite backend `require_inventory_or_service` allowing inventory_user and BRD DB-15 expectation; **no `unit_price_minor`/sale-price field** on form though backend accepts/returns it |

Check `dashboard/domain/types.ts` for `Material`/`MaterialOut` shape and `dashboard/app/(app)/admin/materials/actions.ts` + `components/MaterialDecisionForm.tsx` before changing.

## 4. Product/audit checklist

1. Role matrix: who can see price (`unit_price_minor`)? Who can create/edit material? Does UI gate match backend gate and BRD role matrix (inventory_user)?
2. Negative stock path: does UI expose override with reason + role? If not, how does an inventory_user complete a legitimate correction without API?
3. Approval audit: does the reject/approve action require a comment where the business rule demands one? (Backend does not require reject comment for materials.)
4. Location master: can users create van/engineer locations linked to a user/warehouse? Are inactive records toggleable and visible?
5. Holds: expiry handling, release permission, over-reservation prevented?
6. Availability view: is `view=new_for_replacement|used_collected` filter reachable from dashboard? (Only folded into locations page currently.)
7. Stock integrity: opening stock, adjustments, variance, condition buckets — are these wirable to existing APIs or missing backend?
8. Money/GST: check `gst_rate_bp` validation and display formatting in `lib/format.ts`.

## 5. Tests

Backend: `backend/tests/test_inventory.py`, `test_inventory_locations.py`, `test_inventory_balances*`, `test_inventory_condition_buckets.py`, `test_inventory_filters.py`, `test_inventory_serials_holds_override.py`, `test_material_update.py`, `test_material_image.py`, `test_location_contract.py`, `test_barcode_lookup.py`. Run from `backend/`: `pytest -q tests/test_inventory.py tests/test_inventory_serials_holds_override.py`.

Dashboard: `dashboard/lib/inventory-ledger.test.ts` plus `npm run typecheck`/`lint`/`test` from `dashboard/`.

Contract: run `python3 scripts/check_openapi_contract.py --strict` and `python3 scripts/check_api_contract_registry.py` from repo root after any schema change; review `contracts/openapi/inv.yaml` (verify file name in `contracts/openapi/`).
