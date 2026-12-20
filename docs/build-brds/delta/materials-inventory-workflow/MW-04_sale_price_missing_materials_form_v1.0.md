# MW-04 — Material pricing, chargeability and cost/valuation fields in Materials form

**Type:** Missing requirement · **Severity:** High · **Platform:** Backend schema/model + Dashboard Materials form · **Wave:** 1  
**Decisions:** DEC-02, DEC-05 (guards), DEC-10 (formatting) · **Depends on:** MW-05 (masking), DEC-02 · **Blocks:** MW-02 (chargeable flag), pricing/valuation completeness  
**Screen blueprint:** S1, S2, S3 (master spec §6) · **Journeys:** J1, J4 (master spec §5)  
**Applies:** UX-03, UX-05, UX-07 (definitions master spec §2)  
**Index:** [00_Index_v1.0.md](00_Index_v1.0.md) · **Master spec:** [01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md](../01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md)

## Issue

Backend `MaterialCreate`/`MaterialUpdate`/`MaterialOut` accept `unit_price_minor` and `gst_rate_bp`, but `/admin/materials` form/actions omit `unit_price_minor`; users cannot set or edit sale price from the dashboard. Pricing is ambiguous because price `0` is used to mean non-chargeable, and there is no cost or valuation price, so stock cannot be valued. This issue adds **explicit chargeable flag**, **sale price**, **cost price / valuation basis** and **Indian currency/GST input/display**, with field-level role permissions (DEC-02).

## Platform

Backend: `backend/app/db/models/inventory.py` (`Material`), migrations, `backend/app/api_schemas/inventory.py` (`MaterialCreate` 68–87, `MaterialUpdate` 93–128, `MaterialOut` 47–66, `MaterialWithAvailability` 275–300), `backend/app/services/inventory.py` (`serialize_material` 326, create/update 377–600), `backend/app/api/v1/inventory.py`. Dashboard: `dashboard/app/(app)/admin/materials/page.tsx` → target `/inventory/materials`, `actions.ts`, `domain/types.ts`, formatting helper.

## Existing implementation of workflow

- Form fields: code, name, unit, category, part_number, barcode, hsn_sac, `gst_rate_bp` (raw basis points with hint “1800 = 18%”), minimum_level, default_location_id, description, serialised, image. No `unit_price_minor`, no `chargeable`, no `cost_price_minor`; no price shown on material cards.
- `readFields`/`updateMaterialAction` build payload without `unit_price_minor`; API-set prices are preserved but invisible/unchangeable from UI.
- Backend `Material` has `unit_price_minor` non-null default 0 and nullable `gst_rate_bp`; no `chargeable`/`cost_price_minor` columns; `serialize_material` always emits price/GST; `material_with_availability` masks price/GST for roles outside `PRICE_ROLES` and returns `price_visible`.
- No stock valuation field or endpoint; receipts/adjustments store `unit` snapshot only (no cost snapshot).
- `inventory_user` currently blocked from Materials UI (`MW-06`); DEC-02 resolves access and commercial-field restrictions.

## Expected workflow (resolved — DEC-02, DEC-10)

**Material pricing model**
- `chargeable: boolean` (new, non-null default false): explicit whether part can be billed to customer. No inference from price at read time.
- `unit_price_minor: integer ≥0` (existing): sale price in paise; **validation:** `chargeable=true` requires `unit_price_minor > 0`; `chargeable=false` requires `unit_price_minor = 0`. No ambiguous “price 0 = free/unset”; help text explains: “Chargeable parts need a sale price above ₹0. Non-chargeable parts have ₹0 sale price.”
- `cost_price_minor: integer ≥0 | null` (new): standard cost in paise for stock valuation; null = not set (display “Not set”, never ₹0). Cost is optional for material creation (can be added while stock exists; does not alter ledger quantities). Restricted to `COST_ROLES` = `master_data_admin`, `system_admin` (not `inventory_user`, not field/RM unless finance policy extends).
- `gst_rate_bp: integer 0–10000 | null` existing; UI input as GST % with up to 2 decimals, stored basis points; `hsn_sac` existing.
- **Valuation basis (MVP):** material `cost_price_minor` is current standard cost; receipts (`MW-18`) and opening stock (`MW-01.4` post-MVP or immediately if transaction field added in Wave 1 migration) capture `received_cost_price_minor` snapshot where provided. Stock value display = `sum(on_hand × effective_cost)` where effective cost is latest receipt/opening cost snapshot at that location, falling back to material `cost_price_minor`; show valuation only to `COST_ROLES` on Material detail/Inventory summary. No GL/accounting postings in scope. If cost missing, show “Valuation unavailable — set cost price” rather than ₹0.
- **Field permissions:** `master_data_admin`/`system_admin` edit all pricing/commercial fields; `inventory_user` sees sale price/GST read-only (per `PRICE_ROLES`) and never sees cost; backend rejects commercial field mutation from `inventory_user` (403 `COMMERCIAL_FIELD_FORBIDDEN`, field-specific). Stock fields remain editable by all three roles per DEC-02.

**UI (S2 form section “Pricing & tax”)**
1. **Chargeable part** checkbox with hint “Chargeable parts are billed to customers and need a sale price and customer release for billable consumption on tickets.”
2. **Sale price (₹)** input, decimal up to 2 places, placeholder `0.00`, hint; disabled/read-only for `inventory_user` with lock icon + “Only master data/system admins can edit commercial pricing.”
3. **Cost price (₹)** input shown only to `COST_ROLES`, optional “Not set” placeholder; hint “Used for stock valuation reports; not shown on customer documents.”
4. **GST rate (%)** input (e.g. `18`, stored `1800`), HSN/SAC input.
5. Display formatting: `Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" })` → `₹1,23,456.78`; GST `18%`; never show raw paise/bp to end users. Inputs accept Indian/international digit entry; parse decimal carefully (no float rounding).
6. Inline validation: chargeable true + price 0/blank → field error “Enter a sale price above ₹0 or untick Chargeable part”; non-chargeable + price >0 → error “Sale price must be ₹0 for a non-chargeable part”; negative/3 decimals/non-numeric → field error; > `100_000_000` paise max; cost negative/invalid; GST outside 0–100% or >2 decimals.
7. On create with `chargeable=true`, success panel notes “Chargeable part — customer-billable consumption will require an approved release” with policy help link (does not restate changeable commercial rules inline).
8. On edit with stock: changing price/chargeable updates master only, existing ledger/quotes unaffected (snapshot rules); show note “Existing quotations/transactions keep their captured prices.”
9. Material cards/detail show sale price + GST (role-aware, `price_visible`), chargeable badge (“Chargeable”/“Non-chargeable”); cost/valuation only `COST_ROLES`.

## Missing / deviated items

- No sale price input/display, no chargeable flag, no cost/valuation price; GST shown in raw basis points only.
- Price 0 semantics ambiguous; no validation coupling price and chargeability.
- No role-specific commercial field restriction (`inventory_user` could API-mutate price today).
- No Indian digit grouping/currency formatting helper.
- No valuation snapshot or cost visibility policy; no tests for exact paise round-trip or role restrictions.
- Price/GST leak via list API (`MW-05`) must be fixed first so UI can rely on masking.

## Validation steps

1. As `master_data_admin`, create material with chargeable=true, sale price `1234.56`, cost `800.00`, GST `18` → payload sends `unit_price_minor=123456`, `cost_price_minor=80000`, `gst_rate_bp=1800`, `chargeable=true`; list/detail displays `₹1,234.56`, `₹800.00`, `18%`.
2. Create chargeable=true with blank/0 price → inline error; no request/save.
3. Create chargeable=false with price >0 → inline error; with price blank/0 succeeds.
4. Create non-chargeable with price 0 → displays `₹0.00` and “Non-chargeable”; cost null displays “Not set”, valuation shows unavailable not ₹0.
5. Enter `1234.567` / `-5` / `abc` / GST `100.01` / `18.001` → inline errors, no request, no silent rounding.
6. Edit price to 0 after unticking chargeable → saved 0; edit chargeable true + price `150` → persisted; API GET round-trip exact; audit `material.updated` includes before/after.
7. As `inventory_user`: open form → stock fields editable, sale price/GST read-only, cost hidden; crafted PATCH with `unit_price_minor`/`cost_price_minor`/`chargeable`/`gst_rate_bp`/`hsn_sac` → 403/`COMMERCIAL_FIELD_FORBIDDEN`; stock field PATCH succeeds.
8. As `field_visitor`/`website_admin`: no price/cost/GST visible in list/detail/barcode; API masked (`MW-05`).
9. Display test: `12345678` paise → `₹1,23,456.78` (en-IN grouping), `18%`, no raw `1800` displayed.
10. Valuation (if S3 shows): material cost 800, stock 3 → value `₹2,400.00` only to `COST_ROLES`; cost null → “Valuation unavailable”; received cost snapshot overrides material cost at that location.
11. Scanner/keyboard usability: MDA creates chargeable material with price/GST/cost in ≤120s, ≤12 interactions, ≥4/5 succeed.

## Measurable acceptance & usability test

- Authorised user can maintain complete pricing/chargeability/cost without API knowledge; `inventory_user` can maintain stock fields but sees pricing read-only and cost hidden.
- Task-based test per master spec §2.4: create material with all pricing fields ≤120s median, ≥4/5 unaided, zero critical errors (wrong chargeable/price mismatch).
- Formatting tests assert Indian grouping and exact paise round-trip; audit before/after includes pricing changes for permitted editors only.

## Migration / rollout

- Add columns `chargeable` (non-null default false) and `cost_price_minor` (nullable) via migration.
- Backfill report + migration: `unit_price_minor > 0` → `chargeable=true` (MDA reviews list); `unit_price_minor = 0` → `chargeable=false`; remove ambiguous “0 = non-chargeable” logic. `cost_price_minor` stays null until data owner sets; valuation reports label unavailable.
- Backfill `received_cost_price_minor` nullable on transactions (used by MW-18/MW-01.4 valuation).
- Update `MaterialCreate/Update/Out`, `MaterialWithAvailability`, OpenAPI contract and dashboard types; add `COMMERCIAL_FIELD_FORBIDDEN` error.
- Deploy after `MW-05` masking and with `MW-06` role/route change; verify `MW-02` chargeable flag consumption in Wave 2.

## Traceability

DB-15; FR-051/052; AUD-09; MP-06; WF-08; defect #13 (chargeable gate); DEC-02, DEC-10.
