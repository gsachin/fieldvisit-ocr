# MW-19 — Stock transfers between stores, vans and engineers

**Type:** Missing requirement · **Severity:** High · **Platform:** Backend inventory ledger/transfers + Dashboard Transfers UI · **Wave:** 2  
**Decisions:** DEC-04 (paired `transfer_out`/`transfer_in`), DEC-01 (roles) · **Depends on:** MW-01 (enums/stock-entry framework), stock locations/balances · **Blocks:** field-service replenishment between Central store, vans and engineer kits  
**Screen blueprint:** S9 (master spec §6) · **Journeys:** stock movement journey (extends J2) · **Applies:** UX-01, UX-04, UX-05 (definitions master spec §2)  
**Index:** [00_Index_v1.0.md](00_Index_v1.0.md) · **Master spec:** [01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md](../01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md)

## Issue

Locations are `stores`, `van` and `engineer` (engineer kit linked to a user; vans may link to a warehouse), but nobody can move stock between them. Transfers are core for a field-service business: replenishing vans/engineer kits, returning spare stock to stores, and rebalancing between stores. The prior pack had no transfer workflow. This issue adds **transfers** with a paired ledger representation, in-transit state, dispatch/receive steps, serialised tracking, cancellation and audit.

## Platform

Backend: `backend/app/db/models/enums.py` (add `TRANSFER_OUT = "transfer_out"`, `TRANSFER_IN = "transfer_in"`; UI kind `transfer`), migrations/models (`stock_transfers` + lines or transfer group fields on transactions), `backend/app/services/inventory.py` (new transfer service using balance apply helpers), `backend/app/api/v1/inventory.py` new `/v1/inventory/transfers` routes, schemas, audit/notifications optional. Dashboard: new `/inventory/transfers` page + wizard (`S9`), actions, nav link under Inventory; availability/locations display in-transit.

## Existing implementation of workflow

- `StockLocation` kinds `stores|van|engineer` with `user_id`/`warehouse_location_id`; `InventoryTxnType` lacks transfer types; `InventoryTransaction` has single `location_id`, no destination/in-transit/group fields.
- Movement creation only ticket-scoped; no standalone movement or transfer UI/API; `/inventory` shows balances/availability/proposed but no transfer/in-transit view.
- `_apply_balance_delta` updates per `(material_id, location_id)` on_hand/proposed/condition buckets; negative stock protected; holds reserve available only.
- `create_hold`/availability per location; locations can be inactive (`MW-09` guards deactivation with stock/holds/pending).
- No transfer report/audit constant; dashboard nav lacks Transfers link.

## Expected workflow (resolved — DEC-04)

**Domain model**
- Transfer business object (`stock_transfers`): id/code, `transfer_group_id`, source_location_id, destination_location_id, status (`dispatched`, `received`, `cancelled`; draft optional saved draft), created_by/at, dispatched_by/at, received_by/at, cancelled_by/at, reason/note (required 10–500 chars), lines: material_id, quantity (>0), unit, condition (new/used), part_serials[] for serialised, `transfer_out_transaction_id`, `transfer_in_transaction_id`.
- **Ledger representation:** dispatch creates approved `transfer_out` transaction at source (quantity negative) and records line `in_transit_quantity` (not at source available/on-hand, not yet at destination on-hand/available). Receive creates approved `transfer_in` transaction at destination (quantity positive) and clears in-transit. Paired rows share `transfer_group_id`/transfer line id. Reports distinguish `transfer_out`/`transfer_in`; transfers never require customer commercial release; no ticket required.
- **Balances:** dispatch reduces source `on_hand` and condition bucket (`new`/`used`) and availability; in-transit is tracked separately (per transfer/line, visible in Transfers list, destination “Incoming in transit” on availability/material detail); receive increases destination `on_hand`/condition bucket and availability. Holds at source reserve available; dispatch checks `available` (`on_hand - proposed - held`) at source at time of dispatch under row lock; insufficient → `409 TRANSFER_SOURCE_INSUFFICIENT` with available figure + link to opening/adjustment.
- **Destination validation:** source and destination distinct, both active locations (`LOCATION_INACTIVE` for inactive; choose active only); destination cannot be null; no self-transfer; no duplicate material+condition lines within transfer (merge/reject with clear error); serialised material requires one serial per unit, unique at source/not already in transit; serialised lines transfer serials atomically.
- **Two-step dispatch → receive:** create form can save/confirm dispatch immediately (MVP: wizard collects source/destination/lines/reason then **Dispatch transfer**); dispatch status `dispatched`; destination inventory role opens transfer and **Receive transfer** (confirmation shows expected lines/quantities/serials; verify scan or checkbox confirm; partial receive out of scope MVP—receive all or none; discrepancy/cancel path).
- **Cancel before receipt:** allowed at `dispatched` if not received; cancellation creates compensating approved `transfer_in` back at source (or reverses `transfer_out`? For ledger integrity use compensating `transfer_in` at source with same group/audit `transfer.cancelled` and reason, or reverse status? Better: record `transfer_in` back to source with audit `transfer.cancelled`, condition preserved, serials returned; transfer status `cancelled`), restores source on_hand/availability, no destination change; requires reason; cannot cancel after received. After receipt, corrections use adjustment/transfer back with audit.
- **Permissions/SoD:** dispatch/receive allowed users holding `inventory_user` or `system_admin` (resolved actor via MW-13; destination engineer doesn't need dashboard role for MVP; engineer kit receipt by inventory role; `master_data_admin` is not a stock-posting role unless the user also holds `inventory_user`/`system_admin`). Same user may dispatch and receive, but both actors/timestamps audited; if different, both recorded. No self-approval restriction because dispatch/receive are operational steps, not proposal approval; optional config for four-eyes not required MVP. Notifications optional: destination warehouse/role heads? MVP dashboard badge/list; can enqueue `transfer_dispatched`/`transfer_received` to destination-related inventory users (reuse MW-10 outbox) — optional; no new notification centre.
- **Other guards:** inactive/qlocked material rules (`MW-09`): transfer allowed for active materials only; unit/serialised guards unaffected. Transfers of negative stock impossible (source available check). Holds remain at source; if stock is held, available check accounts for held. Ledger idempotency: create/dispatch/receive/cancel each requires `Idempotency-Key`, double-submit disabled, replay returns same result; concurrent dispatch/source movements serialize on balance/material locks.
- **UI (`S9`):**
  - `/inventory/transfers` list: status filter (dispatched/in-transit, received, cancelled), source→destination, line count/qty, created/dispatched/received times, actor names, pagination; primary **New transfer**.
  - Wizard: 1) source location picker (active; default material location context), destination picker (searchable active; shows kind/user/warehouse); 2) lines: scanner-first material picker + qty + condition + serials; add line; projected effect card per line (source available → after dispatch; destination on-hand → after receipt) and total; reason 10–500 chars; **Dispatch transfer** with confirmation summary; success panel with transfer link and “Receive transfer” action if user at destination.
  - Transfer detail: header/status timeline (dispatched/received/cancelled), lines, in-transit marker, **Receive** button (confirmation with expected quantities/serials; mismatch note directs to cancel/adjust), **Cancel** button before receipt (mandatory reason + consequence confirmation), audit/history link (MW-11).
  - Availability/Material detail: show in-transit in/out per material/location; transfers visible in ledger filters with distinct labels.
  - Scanner/keyboard/tablet accessibility per master spec §1/§2.4.

## Missing / deviated items

- No transfer types/model/ledger fields or APIs; no destination/in-transit state.
- No `/inventory/transfers` UI/wizard/detail/receive/cancel.
- No source availability/held check or serial transfer tracking; no transfer idempotency/locking.
- No distinction in ledger/reporting/availability for in-transit stock.
- Prior pack omitted transfers entirely; now explicit.

## Validation steps

1. Create transfer Central store → Van A, material MAT-X qty 5, reason ≥10 → dispatch → source on_hand decreases 5→0/available decreases; in-transit 5 visible; destination on_hand unchanged until receive; transfer status dispatched; audit `transfer.dispatched`.
2. As inventory user at destination, receive → destination on_hand/new +5; in-transit cleared; status received; audit `transfer.received` with receiving actor/time; balances/availability reconcile; `rebuild-inventory-balances --check` passes.
3. Source available check: on_hand 5, proposed 2, held 1 → available 2; transfer qty 3 → `409 TRANSFER_SOURCE_INSUFFICIENT` showing available 2 and resolution links; no ledger rows/status change.
4. Insufficient/negative/held case with holds: ensure held not transferable; available computed correctly.
5. Validation: same source/destination → 422; inactive source/destination crafted request → 422 `LOCATION_INACTIVE`; qty 0/negative → 422; blank/short reason (<10) → 422/UI error.
6. Cancel before receipt: dispatch transfer, cancel with reason → compensating `transfer_in` at source restores on-hand/condition/serials; status cancelled; destination no change; cannot receive cancelled transfer; audit. Cancel after receipt → 409 `TRANSFER_ALREADY_RECEIVED`; correction requires transfer/adjustment.
7. Serialised transfer: duplicate/missing/extra serials rejected; dispatch tracks serials in-transit; receive validates same serials; serial availability/source state correct; no serial double-count.
8. Idempotency/double-submit: retry dispatch/receive/cancel same key returns same result; concurrent dispatch of two transfers against same stock: one succeeds, second blocked/serialized; concurrent receive/cancel: one wins, other already-received/cancelled.
9. Partial receive not supported in MVP: receive all lines atomically; failure injection rolls back transfer_in/status change; no partial receipt.
10. UI/scanner/keyboard: tablet + scanner add lines without mouse; source/destination pickers exclude inactive; projected effect card correct; confirmation dialogs accessible (focus trap/restore); receive/cancel buttons only when status allows; role negative hides page/API 403.
11. Ledger/reports: `transfer_out`/`transfer_in` distinct from receipts/returns/adjustments; in-transit visible per location/material; location deactivation guard (`MW-09`) blocks with in-transit/current stock.

## Measurable acceptance & usability test

- Transfer Central→van dispatch + receive completed from UI in ≤120s/≤10 interactions after first use, ≥4/5 Stores controllers unaided; scanner-only line entry works.
- In-transit stock is visible and never double-counted at source and destination; source available never goes negative; serialised items traceable.
- Automated tests: availability/balance updates dispatch/receive/cancel, locks/concurrency, idempotency, validation, serials, audit, role gates.

## Migration / rollout

- Add `transfer_out`/`transfer_in` enum values, `stock_transfers` + `stock_transfer_lines` tables and `transfer_group_id`/`transfer_line_id` links on transactions (or equivalent), indices; no rewrite of existing rows.
- Existing stock locations (stores/vans/engineers) work as source/destination; no new location kinds needed. In-transit quantity derived from dispatched-not-received transfer lines (or explicit bucket) — document query used.
- Deploy Wave 2 after MW-01/locations; nav link under Inventory (`MW-06` role map); update schemas/OpenAPI/dashboard types; ledger filters include transfer labels.

## Traceability

DB-14/DB-15/DB-16; FR-023/050; AUD-10; MP-09/WF-09; DEC-04, DEC-01; stock location model `docs/build-brds/delta` existing design.
