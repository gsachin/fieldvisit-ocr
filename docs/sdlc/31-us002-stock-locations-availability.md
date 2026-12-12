> **Lens:** Architect + Backend · **Inputs:** US-002, MOD-03 TRD-02/TRD-03, BRD FR-025/FR-050, `23-defect-register.md` #3/#20 · **Status:** BACKEND IMPLEMENTED + TESTED — CLIENT UI FOLLOW-ON · **Date:** 2026-12-12

# US-002 — Stock locations and availability (implementation record)

## What landed

| Area | Change |
|---|---|
| Location master | `stock_locations` (id, code unique, name, kind `stores`/`van`/`engineer`, active, timestamps). Code uniqueness is enforced case-insensitively; there is no delete path — deactivation is the only removal (TAC-3) and ledger rows keep their reference |
| Ledger link | `inventory_transactions.location_id` FK (SET NULL) added alongside the retained `stock_location` text; writes mirror the master code into the legacy column (expand/contract) |
| Material master | `materials.default_location_id` FK plus `materials.category`; `POST /v1/materials` resolves an existing location or creates a `stores` row for a supplied `default_stock_location`. Inactive defaults are rejected (`LOCATION_INACTIVE`) |
| Migration `0015` | Creates the master, adds the two FKs and `category`, then backfills one location per distinct legacy `stock_location`/`default_stock_location` value (UUIDv5, deterministic) and links every historical row before indexes are used. Downgrade drops the FKs/columns/table; the legacy strings are never destroyed |
| API — master | `GET /v1/stock-locations` (any authenticated client, `include_inactive`), `POST /v1/stock-locations` and `PATCH /v1/stock-locations/{id}` (inventory/master/system roles or service), both idempotent and audited (`stock_location.created/updated`); duplicate code → `409 LOCATION_ALREADY_EXISTS` |
| API — availability | `GET /v1/inventory/availability` with `material_id`, `part` (part number/code/barcode), `category`, `location_id`, `view=new_for_replacement\|used_collected`, `limit`. Returns on_hand, proposed (pending outgoing magnitude), held, available, new/used buckets, location metadata and `stale` |
| Movement rules | Explicit `location_id`/`stock_location` must resolve to the master (`422 LOCATION_UNKNOWN`); inactive locations cannot receive a new movement (`422 LOCATION_INACTIVE`); absence still falls back to the material default/legacy display text so unassigned historical flows keep working |
| Projection | Derived on every request from approved + proposed ledger rows (no materialised balance yet, so `stale` is always false); `available = max(0, on_hand − proposed − held)`; `held` is 0 until US-004 adds `inventory_holds` |
| Contracts | +4 INV operations (79 paths / 97 operations / 136 schemas); snapshot, registry SHA and the 12 service contracts regenerated; strict PASS 0/0. `stock_locations` registered to INV in `table_ownership.json` |

## Acceptance mapping

| AC / TAC | Evidence |
|---|---|
| AC-1 on_hand/proposed/available (10/2/8) | `test_availability_math_and_views` asserts exactly 10/2/8, including the view filters |
| AC-2 used/collected separated | Approved consumption splits into `used_collected_quantity` while additions stay in `new_quantity` |
| AC-3 projection reconciles to ledger | Same test compares availability `on_hand` with `/v1/inventory/balances` for the location |
| AC-4 inactive location cannot receive movement | `test_inactive_and_unknown_locations_are_rejected` (deactivate → 422; reactivate → 201) |
| TAC-2 derived/rebuildable | Live projection over the append-only ledger; no balance writes |
| TAC-3 deactivation is the only removal | No delete route; ledger FKs retained (`SET NULL` only if a row were ever hard-deleted) |
| TAC-4 never negative available | `available` floored at 0 server-side |
| TAC-1 p95 ≤ 300 ms | **Not yet measured** — projection is a live scan like `balances`; load test remains open (see below) |

## Verification 2026-12-12

- Backend **285 passed** (281 prior + 4 new in `tests/test_inventory_locations.py`).
- `scripts/tests` **131 passed**; OpenAPI strict **PASS** (79 paths / 97 operations / 136 schemas, 0 breaking, 0 additive).
- Migration `0015` exercised on a throwaway SQLite DB: upgrade 0014 → seed legacy rows → upgrade head created two locations and linked material/transaction → downgrade 0014 removed the new columns. (PostgreSQL applies the same batch operations; staging proof pending.)
- Architecture boundary unchanged (same 4 pre-existing backend violations; dashboard 0 new).

## Still open

- **Client surfaces:** Android material list and dashboard inventory page do not yet show availability or manage locations (API/contracts are ready). Follow-on under US-015.
- **Load test (TAC-1):** measure availability p95 at 2× NFR-10; materialise a balance row only if the measured p95 breaches 300 ms (MOD-03 §TRD-03).
- **Holds:** `held` is hard-wired to 0 until US-004 introduces `inventory_holds` and expiry.
- **Legacy strings:** the `stock_location`/`default_stock_location` columns stay during contract; drop them only after a backfill verification window.
- **Engineer/van linkage:** `kind` exists but locations are not yet linked to a user/warehouse (TRD-02 follow-on when assignment lands).

## Follow-on (2026-12-13) — closes the client UI and load-test gaps

- **Client surfaces (T10):** Android renders availability on the material screen with a barcode scanner (ML Kit + manual fallback) and a not-found state; the dashboard gains `/inventory/locations` (create, engineer→user / van→warehouse links, activate/deactivate, availability table). Android **58 tests** + `assembleDebug` green; dashboard typecheck/lint clean, vitest **21**, build green.
- **Hold/remove gaps:** `held` is now fed by `inventory_holds` (US-004/T6), and legacy string columns are FK-derived with a verifier (R-04 phase 1, T7); the destructive drop remains deferred.
- **TAC-1 load test (T11):** measured on PostgreSQL 16 — p95 **2.2 s** at 50 concurrent and **38.4 s** at 1,000 users, so the threshold is **breached**. Decision recorded: materialise availability/barcode balances plus pool/worker tuning. See `35-f03-load-test.md`.
- **Still unverified:** UAT-21/22 device campaign and a 1-hour soak on production drivers.
