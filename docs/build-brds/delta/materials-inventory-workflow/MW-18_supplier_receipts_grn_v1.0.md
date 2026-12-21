# MW-18 — Supplier receipts / GRN with distinct `received` movement type

**Type:** Missing requirement · **Severity:** High · **Platform:** Backend inventory ledger + Dashboard Receipts/GRN UI · **Wave:** 2  
**Decisions:** DEC-04, DEC-01 (direct-post policy), DEC-05 (guards) · **Depends on:** MW-01 (movement framework/enums), DEC-04 · **Blocks:** cost/valuation feeding via receipts; stock replenishment workflow  
**Screen blueprint:** S10 (master spec §6) · **Journeys:** J2 extends to receipt · **Applies:** UX-01, UX-04, UX-05 (definitions master spec §2)  
**Index:** [00_Index_v1.0.md](00_Index_v1.0.md) · **Master spec:** [01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md](../01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md)

## Issue

The old MW-01/02 draft mapped “Receipt / Return” to `returned`, mixing supplier receipts with field/van returns. A supplier receipt (GRN) is not a field return: conflating them corrupts the ledger and reports on returns/purchases, and there is no supplier receipt workflow at all. Stores staff cannot record purchased stock received from a supplier/warehouse without using a ticket or an adjustment. This issue adds a distinct **`received` movement type** and a scanner/keyboard-friendly supplier receipt UI, independent of customer commercial releases.

## Platform

Backend: `backend/app/db/models/enums.py` (`InventoryTxnType` — add `RECEIVED = "received"`), migration, `backend/app/db/models/inventory.py` (`InventoryTransaction` new fields for supplier/GRN references/cost snapshot), `backend/app/services/inventory.py`, `backend/app/api/v1/inventory.py` new receipt endpoint(s) (or unified movement endpoint with type `received`), schemas, audit/notifications. Dashboard: new `/inventory/receipts` page/form (`S10`), actions, nav link.

## Existing implementation of workflow

- `InventoryTxnType` = `used`, `damaged`, `returned`, `replaced`, `adjustment`; no `received`/`opening`/`transfer`.
- Transaction creation only `POST /v1/tickets/{ticket_id}/materials` in ticket context; `returned` is used for field/van returns (positive quantity; derived condition new); no standalone receipt/GRN route/UI.
- `InventoryTransaction` fields: material_id, ticket_id, centre_id, transaction_type, condition, quantity, unit, reason, part_serial, evidence_attachment_id, status, submitted_by, location_id, etc.; no supplier/GRN/invoice/received_cost fields.
- `create_ticket_material` gates priced materials on commercial release (`MW-02`), which must never apply to supplier receipts.
- Material cost/valuation added in `MW-04` (`cost_price_minor`); receipts capture cost snapshot for valuation.
- Dashboard `/inventory` has no receipt entry; only pending approvals/ledger/locations/holds.

## Expected workflow (resolved — DEC-04, DEC-01)

**Movement semantics**
- `received` ledger type: increase only; condition `new` (used stock received only via explicit `used` condition with reason? Default new; allow `used` only with mandatory reason “received used stock” in post-MVP? MVP condition new only; used/refurbished receipts can use adjustment with reason until extended); no ticket/centre required; direct-post by `inventory_user`/`system_admin`; no customer quotation/PO release.
- Distinct from `returned` (field/van return, ticket/engineer context, proposed→approved) and `adjustment` (count/valuation correction propose→approve). Reports/ledger labels distinguish `Opening stock`, `Supplier receipt`, `Field return`, `Adjustment`, `Transfer`, consumption.

**Data capture (new fields on transaction)**
- `supplier_name` (required, ≤120), `grn_reference` (required unless `invoice_reference` provided; ≤80), `invoice_reference` (optional ≤80), `invoice_date` (optional), `received_cost_price_minor` (optional ≥0 paise; default material `cost_price_minor` snapshot if blank? Store explicit snapshot: if blank use current material cost if set else null; display cost only to `COST_ROLES`), `received_at`/created_at, `location_id` (required active location), `quantity > 0`, `unit` from material, `reason`/note optional ≤500 (or required? DEC-04 says reason/reference required; supplier+GRN/invoice satisfies reference; add optional note 0–500), `part_serial` for serialised (one line per serial; MVP single serial per line/row), optional evidence attachment not in MVP (post-MVP).
- **Duplicate protection:** same `supplier_name + grn_reference + material_id + part_serial (if any)` already approved/proposed → `409 RECEIPT_DUPLICATE` unless user changes reference line (`grn_line_no` optional; MVP treat duplicate as conflict, user can add invoice/GRN line suffix); define exact unique index/check in implementation; prevent accidental double posting in addition to idempotency.

**Posting**
- `open` S10 form; scanner-first material picker; location picker (active only, default preselected); supplier/GRN/invoice fields; qty/unit; condition new; cost optional (visible only COST_ROLES); projected stock preview; submit direct-post (idempotent `Idempotency-Key`, button disabled while pending; `STOCK_CHANGED` handling not needed for direct increase except preview refresh); on success: balance on_hand/new_quantity increases, proposed unaffected, opening not affected, audit `inventory.received` with actor/supplier/GRN/qty/location/cost snapshot (masked in audit responses for non-cost roles), stock ledger shows received.
- **Opening vs received:** if material has no stock history, stores may use Opening stock (first load) or Supplier receipt (purchase); both allowed unless `DEC-01` opening rule only blocks second opening; received always allowed. Opening-stock import eligibility unaffected by received? DEC-06 opening allowed only no approved non-opening movement; after received, opening blocked. UI suggests Opening stock when zero history, Supplier receipt for replenishment/GRN.

**UI (`S10` Receipts)**
- `/inventory/receipts` list (paginated/filter supplier/date/material) + **New receipt** form; optional quick “Receive stock” entry on Inventory/Locations link.
- Rapid entry for stores controller: scanner scans material → adds line/selects material, focus quantity, Enter moves to next field; “Save & add another” keeps supplier/GRN/location values for next line; line summary count; keyboard-only flow. For tablet sticky Save/Add another; 44px targets.
- Cost field shown only to `COST_ROLES`; for other roles receipt posts without cost snapshot (backend uses null/material cost? Do not expose cost; server may snapshot material cost internally without displaying). Explain: valuation uses material standard cost unless cost role enters receipt cost.
- Error states: inactive material/location, unknown material, duplicate reference, invalid qty/cost; mapped plain language; role negative hides page/action and API 403.
- No customer release UI/messages.

## Missing / deviated items

- No `received` enum/type, fields, service, endpoint or UI; “receipt” would otherwise be mis-mapped to `returned`.
- No supplier/GRN/invoice reference or cost snapshot capture; no duplicate receipt protection.
- No scanner/keyboard rapid receipt flow or `S10` screen/list.
- No distinction in ledger/reporting between supplier receipts and field returns.
- Old MW-01 bundled receipt mapping incorrectly; now separate and corrected.

## Validation steps

1. `inventory_user` opens `/inventory/receipts` → New receipt; scanner scans material barcode → material selected; active locations picker; supplier/GRN required validation.
2. Submit receipt supplier “MedSupply”, GRN “GRN-001”, material MAT-X, location Central, qty 10, condition new → direct-post; balance on_hand 10/new 10; ledger type `received`; audit `inventory.received` actor/reference; no ticket/commercial release required even for chargeable/priced material.
3. Blank supplier or blank GRN+invoice → inline/server validation 422; qty 0/negative/invalid cost → errors; inactive material/location crafted request 422.
4. Duplicate same supplier+GRN+material (and serial if applicable) → `409 RECEIPT_DUPLICATE` with link to existing receipt; idempotent replay same key returns original result/no duplicate; concurrent double-submit one receipt.
5. Serialised material receipt: each serial captured/validated; duplicate serial receipt conflict; ledger records serials; no multi-serial bulk UI in MVP (one line per serial or repeat; document limitation).
6. Cost role (`master_data_admin`/`system_admin`) enters received cost ₹500 → snapshot `received_cost_price_minor=50000`; `inventory_user` form hides cost; receipt still posts (snapshot null; material cost fallback for valuation display only). Valuation report/Material detail shows cost only to `COST_ROLES`.
7. Reports/ledger distinguish `received` vs `returned` vs `opening` vs `adjustment`; existing returned rows unchanged; filter by type works.
8. “Save & add another” keeps supplier/GRN/location and clears material/qty; scanner-first repeat entry works; keyboard-only full receipt; tablet 44px targets/axe.
9. Role negative: reporting_manager/field/website cannot access receipts page/API; direct URL redirect/403; service caller actor resolution enforced (`MW-13`).
10. Inactive material/location: picker excludes; approving/editing later guards apply (`MW-09`); receipt doesn't require customer release.
11. `rebuild-inventory-balances --check` passes after receipts; balance projections include new_quantity correctly.

## Measurable acceptance & usability test

- Stores controller can receive a supplier GRN from scan to save in ≤90s (first line) and ≤30s per additional scanned line via “Save & add another”; ≥4/5 unaided on tablet+scanner; zero critical errors (wrong supplier/GRN/qty).
- Ledger/report explicitly separates supplier receipts from field returns; no customer release prompts for receipts.
- Automated tests: validations, duplicate/idempotency, enum/fields migration, audit, role gates, reporting type distinction.

## Migration / rollout

- Add `received` enum value (with `opening` from MW-01); add nullable transaction columns `supplier_name`, `grn_reference`, `invoice_reference`, `invoice_date`, `received_cost_price_minor`, optional `grn_line_no`; backfill existing rows null; no rewrite of existing `returned`/`adjustment`.
- Add indexes (`supplier_name, grn_reference`, material/date) and duplicate guard; update schemas/OpenAPI/dashboard types/nav (`INVENTORY_ROLES`).
- Deploy Wave 2 after MW-01 framework; coordinate with MW-04 cost fields and MW-09 guards.

## Traceability

DB-14/DB-15/DB-16; FR-023/050; AUD-10 (movement creation gap); MP-09/WF-09; DEC-01, DEC-04; defect #13 gate corrected by MW-02.
