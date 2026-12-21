# MW-01 — Stock entry workflow: opening stock + adjustments (MVP)

**Type:** Missing requirement · **Severity:** High · **Platform:** Backend API + Dashboard · **Wave:** 1  
**Decisions:** DEC-01, DEC-04 · **Depends on:** DEC-01/DEC-04 (closed) · **Blocks:** MW-02, MW-07, MW-12, MW-18, MW-19, MW-20  
**Screen blueprint:** S4, S5, S6 (master spec §6) · **Journeys:** J2, J3 (master spec §5)  
**Applies:** UX-01, UX-04, UX-06 (definitions master spec §2)  
**Index:** [00_Index_v1.0.md](00_Index_v1.0.md) · **Master spec:** [01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md](../01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md)

## Issue

A material master can be created/updated but stock cannot be initialised or adjusted from the dashboard. Backend errors advertise `record_opening_stock`, but no endpoint or screen exists; transactions can only be created through a ticket (`POST /v1/tickets/{id}/materials`). Stores/admin staff cannot open a material’s stock, correct a count, or load go-live opening stock from the UI. Supplier receipts, transfers and cycle counts are separate issues (`MW-18`, `MW-19`, `MW-20`); this issue is the MVP stock-entry path: **opening stock and adjustment**.

## Platform

Backend: `backend/app/db/models/enums.py` (`InventoryTxnType`), `backend/app/services/inventory.py`, `backend/app/api/v1/inventory.py`, schemas `backend/app/api_schemas/inventory.py`. Dashboard: `/inventory` page, new `/inventory/new` and `/inventory/[id]` actions, `components/`.

## Existing implementation of workflow

- `InventoryTxnType` currently has `used`, `damaged`, `returned`, `replaced`, `adjustment` — no `opening` or `received`; there is no standalone `POST /v1/inventory/transactions` or opening-stock route.
- `create_ticket_material` (`services/inventory.py:995`) creates `PROPOSED` movements only in ticket context; positive `adjustment` is possible only via a ticket and currently still hits the chargeable release gate (`MW-02`).
- `/inventory` shows pending approvals, ledger filters and read-only stock on hand; links only to `/inventory/locations` and `/inventory/holds`. No movement form, no movement-type picker, no entry CTA.
- `NEGATIVE_STOCK_BLOCKED` / `HOLD_EXCEEDS_AVAILABLE` list `record_opening_stock` in `allowed_actions`, but nothing implements it.
- Mutations use claim-first idempotency (`Idempotency-Key`) on existing inventory routes; no stock-entry form exists to exercise it.

## Expected workflow (resolved — DEC-01, DEC-04)

**Movement types in this MVP**
- `opening` (new enum): increase only, condition new/used, material + active location. Allowed **only when the material has no approved non-opening ledger movement at that location** (`OPENING_STOCK_ALREADY_POSTED`); thereafter use receipt/adjustment.
- `adjustment` (existing): increase or decrease, mandatory reason for decrease (10–500 chars), proposed and approved by a **different** user holding any `INVENTORY_ROLES` role (`inventory_user`, `master_data_admin`, `system_admin`; four-eyes; `SELF_APPROVAL_FORBIDDEN`). No direct-post of adjustments.
- `returned` remains field/van return only; supplier receipts use `received` (`MW-18`); transfers use `transfer_out`/`transfer_in` (`MW-19`).

**Entry points (S4/S5)**
1. Inventory primary button **“Record stock movement”**.
2. Materials list row action **“Record stock”** (prefills material).
3. Material detail action **“Adjust stock”** / zero-stock CTA **“Record opening stock”** (`MW-03`).

**Form (single progressive page, tablet/desktop; scanner-first material picker)**
- **Material:** search/scan active material (code/name/barcode/part number); inactive excluded; prefilled when launched from a material.
- **Movement kind:** plain-language choices — **Opening stock** or **Adjustment — increase / decrease**; helper text explains opening is only for first stock, adjustment needs second-person approval.
- **Location:** active `stores`/`van`/`engineer` picker (code · name · kind; default preselected; “Manage locations” link). No free-text location.
- **Quantity + unit:** positive number; unit shown from material; max bound validated.
- **Reason:** preset chips + free text; required 10–500 chars for opening and all adjustments (decreases mandatory; increases also require reason to keep audit clear).
- **Impact preview card (UX-04):** current on-hand, proposed, held, available at selected location → projected on-hand; label “as of <time>” with Refresh; warning when projected negative with link to adjust quantity / opening stock (not override here).
- **Submit:** disabled while pending; idempotency key generated per form session; retries reuse key. Opening posts directly (`inventory_user`/`system_admin`); adjustment creates a proposed movement and routes to another approver (approver cannot be submitter).
- **Result:** opening → success panel “Opening stock recorded — <qty> <unit> at <location>”; new balance summary; links **View in inventory**, **Record another**. Adjustment → “Adjustment submitted for approval” with link to movement; submitter sees pending status.

**Deferred to separate issues/stories (not in MVP):** supplier/GRN receipts (`MW-18`), transfers (`MW-19`), cycle counts (`MW-20`), evidence/slip attachment, bulk serial entry, in-transit buckets.

## Stories / MVP slice

| Story | Scope | Done when |
|---|---|---|
| **MW-01.1 Opening stock API + UI** | New `opening` enum/migration, service posting direct with reason/audit/idempotency, S5 form and entry points, projected preview, result panel. | Go-live opening stock can be recorded from UI once per material/location with audit; replay returns same result; no negative balance possible. |
| **MW-01.2 Adjustments propose → second-person approve** | `adjustment` increase/decrease via same form; proposed status; decision screen (`S6`) shows stock impact; self-approval blocked; reason mandatory 10–500; audit before/after. | Two different inventory users can propose and decide; decrease above stock blocked with clear resolution; no direct-post path. |
| **MW-01.3 Read model + navigation** | Left-join zero-stock rows from `MW-03`, pending summary link, list/ledger updates. | Stock visible before and after first movement; no duplicate rows. |
| **MW-01.4 Post-MVP attachments/serials** | Evidence/slip upload, serialised multi-line entry on opening/adjustment. | Deferred until after Wave 1; serialised materials can still be opened via single-line serial field if required (decide in backlog with Inventory Lead). |

## Missing / deviated items

- No `opening` enum, migration, service path or standalone inventory transaction endpoint outside tickets.
- No dashboard stock-entry form, type picker, location picker, impact preview or empty-state CTA.
- No direct-post opening-stock policy or four-eyes adjustment enforcement; no self-approval block.
- No idempotency/double-submit or stale-preview re-check on stock entry.
- No `OPENING_STOCK_ALREADY_POSTED` guard; no `STOCK_CHANGED` error contract.
- Movement type and direction not exposed in dashboard; `inventory_user` cannot reach Materials/Create in UI (`MW-06`) and BFF scope is unsafe until `MW-13`.

## Validation steps

1. As `inventory_user`, open `/inventory` → **Record stock movement**; confirm active materials only, active locations only, Opening stock/Adjustment options and helper text.
2. Select a new material with zero stock, Opening stock, active location, qty 10, reason ≥10 chars → preview shows 0 → 10 → submit → success panel; Stock on hand/availability shows 10; audit records `opening` with actor/reason; repeat with same idempotency key returns same result, no duplicate.
3. Repeat opening for same material/location → blocked `OPENING_STOCK_ALREADY_POSTED` with link to Adjustment/Supplier receipt (as available).
4. Adjustment decrease qty 2 on stock 10 → proposed; submitter cannot approve own (`SELF_APPROVAL_FORBIDDEN`); second user holding an `INVENTORY_ROLES` role opens `S6`, sees projected 8, approves with optional note → on-hand 8; audit records both actors/reason.
5. Adjustment decrease qty 20 on stock 8 → proposed then approval blocked `NEGATIVE_STOCK_BLOCKED` with resolution links; no balance change unless authorised override `MW-07` used.
6. Blank/short reason (<10 chars) or >500 chars → inline validation, no request; crafted API returns 422.
7. Inactive material/location in crafted request → 422; UI pickers exclude them.
8. Stale preview: open form, change stock elsewhere, submit → `STOCK_CHANGED` with updated figures and re-confirm; no movement posted from stale preview.
9. Double-click submit → one movement only; button disabled while pending.
10. Role negative: `reporting_manager`/`field_visitor` do not see button; direct URL redirects `/no-access`; API 403.
11. On tablet + Bluetooth scanner: scan barcode selects material without mouse; keyboard-only completes opening stock and adjustment; axe/keyboard check clean.

## Measurable acceptance & usability test

- Opening stock task: median ≤90s, ≤8 interactions after first use; ≥4/5 Stores controllers succeed unaided.
- Adjustment submit + second-person approval: no self-approval; stale/negative/duplicate guards show named recovery action.
- Ledger/report distinguishes `opening` and `adjustment`; totals reconcile with `rebuild-inventory-balances --check`.
- Usability protocol per master spec §2.4; zero critical errors (wrong type/location/self-approval).

## Migration / rollout

- Add enum values `opening` and (with MW-18) `received`; no rewrite of existing rows. Existing `adjustment` rows keep semantics; existing `returned` remains field return.
- Before rollout, run migration report (master spec §9): materials with existing approved non-opening ledger are not opening-eligible; zero-stock materials are eligible.
- Roll out behind role-gated UI; `inventory_user` access requires `MW-06`; BFF actor resolution requires `MW-13`.
- No direct DB/CLI stock entry as a supported operating procedure after go-live; opening-stock import path is `MW-12`.

## Traceability

DB-14, DB-15, DB-16, DB-21; FR-023/024/050/054; AUD-08/AUD-10; MP-07/MP-08/MP-09; WF-07/WF-08/WF-09; DEC-01, DEC-04; `AUD-01`/`AUD-02` for identity path; defect #7/#20 idempotency/concurrency regression guards.
