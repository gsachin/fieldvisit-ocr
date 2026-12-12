> **Lens:** Architect + Backend · **Inputs:** US-003, MOD-03 TRD-04, BRD FR-053, `31-us002-stock-locations-availability.md` · **Status:** BACKEND IMPLEMENTED + TESTED — ANDROID SCANNER UI + LOAD TEST PENDING · **Date:** 2026-12-12

# US-003 — Barcode lookup (implementation record)

## What landed

| Area | Change |
|---|---|
| Canonical barcode | `normalize_barcode()`: strip, remove spaces and hyphens, uppercase. `POST /v1/materials` stores the canonical form and returns it; case/space/hyphen variants of the same scan resolve identically (TAC-2) |
| Uniqueness | Migration `0016` canonicalises existing barcodes in place, clears later duplicates (earliest `created_at`/`id` keeps the value), and creates a **partial unique index** on `materials.barcode WHERE barcode IS NOT NULL`. Model carries the same index for `create_all`. A colliding create → `409 BARCODE_DUPLICATE` (pre-check plus an `IntegrityError` race mapping) |
| Lookup API | `GET /v1/materials/by-barcode/{code}` → `200 MaterialWithAvailability`; returns the part (code, name, unit, category, part number, canonical barcode, HSN) plus the US-002 availability projection for every location and `availability_stale` |
| Unknown / inactive | Unknown → `404 BARCODE_NOT_FOUND` with `allowed_actions: ["search_materials","request_master_data"]`; inactive part returns the same code with an `inactive` field reason. No part, location or ledger row is ever created by a lookup (TAC-3) |
| Blank scan | Whitespace-only path value → `422 VALIDATION_FAILED` |
| Pricing gate (TAC-4) | `unit_price_minor` and `gst_rate_bp` are returned only to service callers or roles `reporting_manager`, `master_data_admin`, `system_admin`, `inventory_user`; field engineers receive `price_visible: false` with null price/GST but still see the part and availability |
| Contracts | +1 INV operation (80 paths / 98 operations / 137 schemas); snapshot/registry/contracts regenerated, strict PASS |

## Acceptance mapping

| AC / TAC | Evidence |
|---|---|
| AC-1 known barcode returns part + availability | `test_known_barcode_is_canonical_and_returns_availability` (variant scan, canonical result, availability on_hand) |
| AC-2 unknown barcode → 404 + actions, no rows created | `test_unknown_barcode_returns_404_with_actions_and_creates_nothing` asserts zero material/ledger rows |
| AC-3 duplicate barcode rejected | `test_duplicate_barcode_rejected` (409 `BARCODE_DUPLICATE`; DB index verified in migration check) |
| TAC-2 normalisation | Stored value asserted canonical; lookup by `890-1234 567890` resolves `8901234567890`; existing hyphenated test expectation updated |
| TAC-3 no creation on unknown | Row-count assertions in the AC-2 test |
| TAC-4 no pricing to unauthorised roles | `test_pricing_hidden_from_roles_without_pricing_access` (field visitor: null price/GST, part still visible) |
| TAC-1 p95 ≤ 1 s incl. availability | **Not yet measured** — lookup adds one indexed barcode read plus the live availability scan; load test pending |

## Verification 2026-12-12

- Backend **291 passed** (285 prior + 6 new in `tests/test_barcode_lookup.py`; one existing commercial assertion updated to the canonical contract).
- `scripts/tests` **131 passed**; OpenAPI strict **PASS** (80 paths / 98 operations / 137 schemas, 0 breaking, 0 additive).
- Migration `0016` exercised on SQLite: legacy `" 890-1234 567890 "` → `8901234567890`, later duplicate cleared to NULL, lower-case `bc-999` → `BC999`, duplicate insert rejected by the index, downgrade clean. (PostgreSQL staging proof pending.)
- Architecture boundary unchanged (same 4 pre-existing backend violations).

## Still open

- **Android scanner screen + not-found state** (DoD item) and dashboard scan/search integration — API is ready; camera/scan UI is follow-on under US-015.
- **TAC-1 load test** at the story threshold (1 s p95 including availability).
- **Update path:** materials currently have no PATCH route, so barcode changes/duplicate remediation are master-data import or DB operations; add a material update API when master-data editing lands.
- **Symbology caveat:** hyphens are always stripped as scoped; if a future symbology treats `-` as significant, the normaliser needs a per-symbology policy.
- **Migration data policy:** duplicate barcodes are cleared, not merged — the affected parts must be re-scanned/confirmed during the D-05 master-data load.

## Follow-on (2026-12-13) — closes the scanner UI, update path and load-test gaps

- **Android scanner (T10):** `BarcodeScannerScreen` (CameraX + ML Kit, manual entry fallback) feeds the lookup API and renders found/not-found/error plus an availability card; normalisation is mirrored and unit-tested. **58** Android tests + `assembleDebug` green.
- **Update path (T2/F-09):** `PATCH /v1/materials/{id}` now canonicalises and uniquely constrains barcodes (409 `BARCODE_DUPLICATE`), so remediation no longer needs SQL/import.
- **TAC-1 load test (T11):** barcode lookup p95 **2.7 s** at 50 concurrent and **38.9 s** at 1,000 users — the 1 s threshold is **breached**; decision is to materialise the availability projection (see `35-f03-load-test.md`).
- **Still unverified:** UAT-21/22 device demo and production-driver soak.
