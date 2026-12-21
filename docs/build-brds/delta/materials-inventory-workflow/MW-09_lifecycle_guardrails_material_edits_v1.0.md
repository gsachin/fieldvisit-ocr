# MW-09 — Lifecycle guardrails for material edits and deactivation

**Type:** Defect · **Severity:** Medium · **Platform:** Backend service/DB transactions + Dashboard edit/deactivate UX · **Wave:** 1 (before go-live import/scale)  
**Decisions:** DEC-05 (all policies resolved) · **Depends on:** DEC-05 (closed) · **Blocks:** clean scale of MW-01/MW-12; prevents ledger/unit corruption  
**Screen blueprint:** S2, S3, S6 (master spec §6) · **Journeys:** J4 (master spec §5)  
**Applies:** UX-03, UX-04, UX-08 (definitions master spec §2)  
**Index:** [00_Index_v1.0.md](00_Index_v1.0.md) · **Master spec:** [01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md](../01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md)

## Issue

`PATCH /v1/materials/{id}` allows deactivating a material with open proposed transactions/holds/on-hand stock, changing `unit` or `serialised` after stock exists, and API `default_stock_location` free text silently auto-creates stock locations (`ensure_location`). Dashboard offers Deactivate/Reactivate immediately with no impact summary or guard, edit form has no consequence copy, and `decide_transaction` can approve movements for an inactive material. This issue turns the previously draft policy into fixed, transactional guardrails and a legacy migration plan.

## Platform

Backend: `backend/app/services/inventory.py` (`update_material` 508, `ensure_location` 307, `update?` default location recompute/`recompute_balances` 1507, `decide_transaction` 1588), `backend/app/api/v1/inventory.py` (`PATCH /materials/{id}`), models/migrations, error codes. Dashboard: `/inventory/materials` edit form (`S2`), material detail (`S3`) deactivate dialog, inventory action handlers.

## Existing implementation of workflow

- `update_material` sets `active`, `unit`, `serialised`, default location freely (duplicate code/barcode/part number + active location validations only); changing default location triggers `recompute_balances(commit=False)` for rows falling back to default.
- `PATCH /v1/materials/{id}` `MaterialUpdate` accepts `default_location_id` **or** legacy `default_stock_location` string; service `ensure_location` can auto-create a location for free-text input. Dashboard uses active-location dropdown via `default_location_id`.
- `create_hold` rejects inactive material/location, but existing holds/proposed transactions remain when material later deactivated; `decide_transaction` does not check `material.active` (`services/inventory.py` 1588+ only checks status and locks).
- Dashboard material cards render Deactivate/Reactivate immediately (no confirmation/impact); `<details> Edit material` form has no stock summary or consequence copy; image remove also no confirmation.
- Historical inactive materials may have stock/holds/pending (migration §9 master spec).

## Expected workflow (resolved — DEC-05)

**Guards (enforced server-side in `update_material`/decision, same DB transaction with material row lock; no TOCTOU between check and write):**
1. **Unit immutable once any stock/ledger exists:** if material has any `inventory_transactions` row (any status except rejected? define any approved or proposed transaction counts; rejected-only history could still confuse reports—use any non-rejected ledger row OR any balance row) → reject `unit` change `409 MATERIAL_UNIT_LOCKED`. **No `system_admin` override**; unit conversion belongs to a separate migration/new material. Changing unit is allowed only before any stock/ledger/hold/pending exists.
2. **Serialised flag locked once stock/pending/holds exist:** allow `serialised` change only when no approved/proposed ledger rows, no balance rows with non-zero/proposed, and no active holds → else `409 MATERIAL_SERIALISED_LOCKED`. No admin override in MVP (consistent with DEC-05; if future override needed, requires explicit reason + audit + no stock). Note prior draft allowed admin override; removed.
3. **Deactivation blocked with stock/open items:** `PATCH {active:false}` rejected when on-hand ≠ 0 at any location, or any active hold exists, or any proposed transaction exists:
   - `MATERIAL_HAS_STOCK` with blocking list (`location`, `on_hand`, link to inventory/material);
   - `MATERIAL_HAS_HOLDS` with holds links;
   - `MATERIAL_HAS_PENDING_TXNS` with movement links.
   Deactivate allowed only when stock zero, no active holds, no proposed transactions; history preserved; reactivation allowed (subject to same guards; reactivating inactive-with-legacy-stock returns blocking list until resolved). Deactivation confirmation dialog lists consequences: hidden from active pickers/barcode (“inactive”), history preserved, reactivation possible, pending items count (should be zero).
4. **Default location change allowed with consequence copy:** “Only movements without an explicit location move to the new default; existing located stock stays.” Same-transaction `recompute_balances` (existing behavior); recompute only fallback rows; success audit. If no stock history, simple update. Changing default location does not move existing balances; UI explains.
5. **Free-text default location deprecated:** `MaterialUpdate`/`MaterialCreate` reject `default_stock_location` or ignore/convert? DEC-05: require `default_location_id`; remove auto-create path. Crafted free-text request → `422 LOCATION_ID_REQUIRED` (“Choose a stock location from the list. Free-text locations are no longer accepted.”); if both sent 422 as today. Backend legacy field may remain read-only in `MaterialOut.default_stock_location` (derived code) but never writable. Update OpenAPI deprecation.
6. **Inactive material decisions:** `decide_transaction` on approve checks `material.active`; if inactive → `409 MATERIAL_INACTIVE` (“This material is inactive and cannot be approved for new stock movements. Reject the movement or reactivate the material.”). Reject/withdraw remains allowed (with `MW-17` mandatory reason). This closes legacy/race gap where deactivation check was bypassed or items existed pre-migration.
7. **Concurrency/transaction:** lock material row (`SELECT ... FOR UPDATE`) before guard checks and hold during update; lock order consistent with `decide_transaction` (transaction → material row; update_material material row then dependent queries); all guard checks + write + audit in one transaction; `recompute_balances(commit=False)` same transaction. Failed guard rolls back cleanly.
8. **UI:** Material edit/detail header shows stock summary (on-hand total, pending proposals, active holds, last movement). Edit form disables unit/serialised fields when locked with inline explanation (not hidden) and tooltip/help; keeps server authoritative. Deactivate opens confirmation dialog summarizing consequences and blocking items; if blocked, dialog/list shows blocking items with links; no silent failure. Image remove uses confirmation (`UX-08`). Error banners map codes with recovery links.
9. **Audit:** `material.updated` before/after includes `active`, `unit`, `serialised`, `default_location_id`; deactivate/reactivate clear action; guard blocks logged? No write on block; optional audit `material.update_blocked` not required.

## Missing / deviated items

- No guards for unit/serialised/deactivation/open items in `update_material`.
- `decide_transaction` can approve movements for inactive material; no `MATERIAL_INACTIVE`.
- No transactional row lock around guard checks; race can slip a proposal/hold between check and write.
- API free-text `default_stock_location` auto-creates locations via `ensure_location`.
- No stock impact/blocking summary or confirmation dialogs in edit/deactivate/image UI.
- Prior draft had open wording and admin unit override; resolved here (block unit always; serialised no admin override in MVP).
- Migration for legacy inactive-with-stock/unit mismatches not defined previously (now master spec §9).

## Validation steps

1. Material with proposed transaction → Deactivate attempt blocked `MATERIAL_HAS_PENDING_TXNS`; list shows blocking movement link; reject/resolve then deactivate succeeds.
2. Material with active hold → deactivate blocked `MATERIAL_HAS_HOLDS` with hold link; release hold → deactivate succeeds (if stock zero).
3. Material with approved stock > 0 → deactivate blocked `MATERIAL_HAS_STOCK` naming location/on-hand; reduce stock to 0 via adjustment/receipt/transfer then deactivate succeeds; reactivate works.
4. Material with stock/ledger → PATCH `unit` (any role incl. system_admin/service actor) returns `MATERIAL_UNIT_LOCKED`; no change; UI field disabled with explanation. Material with no history → unit change succeeds.
5. Material with stock/ledger/holds/pending → PATCH `serialised` returns `MATERIAL_SERIALISED_LOCKED`; no change. Material with no history → toggle succeeds.
6. Default location change with explicit stock in old and new locations: warning copy shown; existing located stock stays; fallback/unassigned rows re-key; balances consistent; `rebuild-inventory-balances --check` passes.
7. Crafted PATCH with `default_stock_location:"New Free Store"` → 422 `LOCATION_ID_REQUIRED`; no stock location auto-created; DB count unchanged. Valid `default_location_id` succeeds.
8. Inactive material with legacy proposed movement: approve → `409 MATERIAL_INACTIVE` (audit/status unchanged); reject with mandatory reason succeeds; reactivate material (if stock zero/no holds/pending) then approve possible.
9. Concurrency: hold/proposal created concurrently with deactivate/unit change → lock serializes; one succeeds, other blocked with guard error; no inconsistent state (test with two sessions/threads).
10. UI accessibility: disabled fields explained/labelled; deactivate confirmation dialog traps/restores focus; blocking list keyboard accessible; success/error role=status/alert.
11. Migration runbook: legacy report counts; grandfathered inactive-with-stock read-only; resolve stock/holds/pending before reactivation; no auto-writes.

## Measurable acceptance & usability test

- No destructive/irreversible state change without consequence summary; every block names blocking item and next action; no hidden stock side effects.
- Automated tests for all guards, role matrix, lock/concurrency, free-text rejection, inactive decision; `rebuild-inventory-balances --check` green after default-location changes.
- Usability (master spec §2.4): deactivate empty material with confirmation ≤45s; blocked deactivation explanation understood by ≥4/5 users (find blocking link unaided).

## Migration / rollout

- Enforce guards at deploy; no legacy exception for unit/serialised (any existing unit/serialised mismatch reported read-only in pre-migration report for manual data correction before enabling stock). Legacy inactive-with-stock/holds/pending grandfathered: cannot reactivate or approve until resolved; reject allowed; run report and ops runbook before wave.
- Deprecate `default_stock_location` write path after verifying Android/clients use `default_location_id`; keep response field for compatibility until clients updated.
- Pre/post migration run `rebuild-inventory-balances --check`; add audit/operation log for backfill.

## Traceability

DB-15, DB-16; FR-051; AUD-09, AUD-10; MP-08; WF-08/WF-09; DEC-05.
