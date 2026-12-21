# MW-05 — Pricing/GST exposure across every material-bearing API endpoint

**Type:** Defect · **Severity:** High · **Platform:** Backend API (all material-bearing responses) + Dashboard consumers · **Wave:** 0  
**Decisions:** DEC-07 (audit masking), DEC-02 (cost roles) · **Depends on:** MW-13 (actor resolution for service/BFF calls) · **Blocks:** MW-04 (pricing UI), MW-11/MW-14 (audit diffs)  
**Screen blueprint:** S1, S2, S3 (display rules) (master spec §6) · **Applies:** UX-03, UX-07 (definitions master spec §2)  
**Index:** [00_Index_v1.0.md](00_Index_v1.0.md) · **Master spec:** [01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md](../01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md)

## Issue

`GET /v1/materials` (`list_materials`) returns `serialize_material(row)` including `unit_price_minor` and `gst_rate_bp` to every authenticated caller, while detail/barcode endpoints mask pricing for roles outside `PRICE_ROLES`. The leak is **not limited to the list route**: any `MaterialOut`/material-bearing response (create/update/image mutation responses, availability extensions, transactions/holds/ticket lines if joined, valuation fields from `MW-04`, audit diffs in `MW-11/MW-14`) must follow one masking rule. The service/BFF bypass that causes service callers to count as price-visible is the separate Critical issue `MW-13`; this issue defines and enforces the pricing/cost matrix everywhere after actor resolution.

## Platform

Backend: `backend/app/api/v1/inventory.py` (`PRICE_ROLES` 48–53; `list_materials` 80–91; barcode lookup 94–138; create/update/image routes 140–310; availability 529; transactions 313–385; holds 556–640), `backend/app/services/inventory.py` (`serialize_material` 326, `list_materials` 353, `material_with_availability` 882–900), `backend/app/api_schemas/inventory.py`, commercial/ticket/report responses if they expose material price/GST. Dashboard consumers and `domain/types.ts`.

## Existing implementation of workflow

- `PRICE_ROLES = {reporting_manager, master_data_admin, system_admin, inventory_user}` in `inventory.py:48`.
- `lookup_material_by_barcode` computes `price_visible = auth.kind == "service"` else role check, then calls `material_with_availability(include_pricing=price_visible)`; service identity sees all pricing (`MW-13`).
- `list_materials` route has **no** role check/masking; service returns full dict including `unit_price_minor`/`gst_rate_bp`; `MaterialOut` has no `price_visible` flag.
- `create_material`/`update_material`/image PUT/DELETE return `MaterialOut` with price/GST to caller (routes gated `require_inventory_or_service`, so `inventory_user`/MDA/admin see it — but service bypass also sees it; no `price_visible` flag).
- `material_with_availability` sets `unit_price_minor=None`, `gst_rate_bp=None`, `price_visible`; `MaterialWithAvailability` has `price_visible`.
- Availability (`AvailabilityOut`), balances (`InventoryBalanceOut`), transaction (`MaterialTxnOut`), hold (`InventoryHoldOut`) do not currently include material price/GST; they will need masking if/when valuation/price fields are added. Ticket material lines (`list_ticket_materials`) return transaction fields, not price today; verify in implementation audit.
- No `cost_price_minor` exists yet (`MW-04` adds it); once added it must follow `COST_ROLES` masking.
- `reporting_manager` has price access but no Inventory UI (`MW-06`); its price view is permitted read/report contexts only.

## Expected workflow (resolved — DEC-07, DEC-02)

1. **Single masking rule:** define a shared helper `pricing_visibility(db, auth) -> {price_visible, cost_visible, roles}` used by **every** endpoint returning material pricing fields; audience:
   - `price_visible` (`unit_price_minor`, `gst_rate_bp`, `price_visible` flag): `PRICE_ROLES` = reporting_manager, master_data_admin, system_admin, inventory_user (plus future explicit price-report roles). Service/workload calls resolve actor via `MW-13`; no implicit service bypass.
   - `cost_visible` (`cost_price_minor`, valuation fields, `received_cost_price_minor`): `COST_ROLES` = master_data_admin, system_admin (per DEC-02). `reporting_manager`/`inventory_user`/field/website see null + `cost_visible=false` unless finance policy explicitly extends.
   - Field/website/other roles: `unit_price_minor=null`, `gst_rate_bp=null`, `cost_price_minor=null`, `price_visible=false`, `cost_visible=false`.
2. **Endpoint coverage audit (deliverable in this issue):** list and mask in:
   - `GET /v1/materials` list (add `price_visible`/`cost_visible` to `MaterialOut`; service function takes `pricing_visibility` or route maps fields).
   - `POST/PATCH /v1/materials` and `PUT/DELETE /v1/materials/{id}/image` `MaterialOut` responses (mask for caller; authorised writers still see pricing per role; service caller must resolve actor).
   - `GET /v1/materials/by-barcode/{code}` (replace service shortcut with helper; keep `price_visible`, add `cost_visible`).
   - `GET /v1/inventory/availability`, `/balances`, `/inventory/transactions*`, `/inventory/holds*`: ensure no price/GST/cost fields leak today; if valuation fields are added (`MW-04/MW-15`), mask with helper and test.
   - `GET /v1/tickets/{id}/materials` and ticket detail material sections: no material master price/GST unless explicitly permitted; test.
   - Commercial quotation/PO/register/finance endpoints: keep existing commercial roles; verify material master pricing isn't leaked through register to roles outside commercial/price policy; document accepted commercial audiences.
   - Reports/exports (`reports`, exports): audit material price/GST/cost columns/exports; mask or restrict by role with tests.
   - Audit endpoints (`MW-11`/`MW-14`): before/after diff values for price/GST/cost masked by same helper (DEC-07).
3. **UI pickers:** material pickers in holds, stock entry, transfers, receipts show code/name/unit/location only — never price/GST/cost; only Materials list/detail/edit (`S1`–`S3`) and permitted reports display them, gated on `price_visible`/`cost_visible`.
4. **Contract/tests:** `price_visible` and `cost_visible` flags on material-bearing schemas; backend tests for each endpoint × role matrix (field_visitor, website_admin, reporting_manager, inventory_user, master_data_admin, system_admin) × identity mode (user JWT, BFF/workload actor); OpenAPI contract update; regression test ensuring list and detail return identical null/values per role.
5. **Reporting manager visibility documented:** RM sees price/GST in permitted read/report contexts (e.g. reports/commercial read where role is authorised) but cannot open Inventory mutation screens; no dead nav link (`MW-06`).

## Missing / deviated items

- List route returns price/GST to all authenticated callers; no `price_visible` flag on `MaterialOut`.
- Barcode route uses `auth.kind == "service"` shortcut; service identity bypasses price masking (also `MW-13`).
- Create/update/image responses lack consistent masking/flags; no audit of all material-bearing endpoints/reports/ticket lines.
- No `cost_price_minor`/valuation masking rule yet (`MW-04` adds fields; this issue defines policy).
- No contract test/role matrix test for pricing exposure; reporting_manager display location not documented.
- Prior draft treated this as only a list bug; scope is widened here.

## Validation steps

1. As `field_visitor` user JWT: `GET /v1/materials`, `GET /v1/materials/by-barcode/{code}`, `GET /v1/inventory/availability`, transactions/holds/ticket lines → `unit_price_minor=null`, `gst_rate_bp=null`, `cost_price_minor=null`, `price_visible=false`, `cost_visible=false` on every material-bearing response.
2. As `website_admin` → same masked result everywhere.
3. As `reporting_manager` → price/GST visible with `price_visible=true` in permitted material/report contexts; `cost` masked (`cost_visible=false`) unless policy extended; Inventory mutation screens inaccessible (`MW-06`).
4. As `inventory_user` → price/GST visible (`price_visible=true`), cost masked; Materials list/detail show price read-only; pickers show no pricing.
5. As `master_data_admin`/`system_admin` → price/GST/cost visible with flags true; create/update/image responses consistent.
6. Through dashboard BFF/workload identity **as a field/website user** → same masked result as user JWT (requires `MW-13` actor resolution); no service-global price visibility.
7. List vs detail consistency: same caller/role returns same price/GST/cost visibility on list, barcode, create/patch/image, and availability/transaction/hold/ticket/report responses where fields exist.
8. Search pickers (holds, stock entry, receipt, transfer): inspect network/UI; no price/GST/cost rendered or serialized in picker payload.
9. Reports/exports role matrix: price columns/fields masked or forbidden for non-price roles; CSV/JSON respects masking; no hidden columns in export.
10. Audit diff endpoints (`MW-11`/`MW-14`): price/cost changes masked for non-price/non-cost roles; visible only to permitted roles.
11. OpenAPI contract test passes with `price_visible`/`cost_visible`; new automated matrix tests fail if any endpoint leaks.

## Measurable acceptance & usability test

- Zero endpoints return price/GST/cost to a role outside the defined masks (automated endpoint × role matrix test in CI).
- Non-price role UI never displays price/GST/cost on any screen/export; price/GST/cost display uses Indian formatting for permitted roles.
- Task check: `field_visitor` barcode/search journey shows no commercial data in UI/network; `reporting_manager` can find price where policy allows without dead links.

## Migration / rollout

- Add nullable `price_visible`/`cost_visible` booleans to material-bearing schemas (default false if omitted); update OpenAPI snapshot/contracts and dashboard types.
- Deploy Wave 0 with `MW-13`; tests run across BFF identity modes. Existing clients that expected price from `/v1/materials` for field roles must be updated to handle null/flags (Android barcode uses `price_visible` already).
- No DB migration for `MW-05` itself; `cost_price_minor` column arrives with `MW-04` and is masked from day one.

## Traceability

DB-15; FR-051/052; AUD-01, AUD-02, AUD-09; MP-01/MP-06; WF-01/WF-08; DEC-02, DEC-07.
