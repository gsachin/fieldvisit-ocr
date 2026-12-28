# T15 — Deduct stock on material issue (WEB-03): design note

**Status:** APPROVED — all recommendations Q1–Q11 approved on 2026-12-28; implementation
follows this note.
**Date:** 2026-12-28 · **Branch:** `fix/t15` (cut from `manual-qa-fix` @ `6411585`, T14 merged)
**Task:** `anita-bugfix.md` — "### T15. Deduct stock on material issue (WEB-03). After T14"
**Decisions consumed:** D3 (inventory verification only checks stock; no reservation or deduction),
D4 (whole-quotation customer acceptance), D7 (roles: `inventory_user` releases stock;
`system_admin` administers), and the "T15 stock deduction" facts recorded in
`blocked-decisions-brief.md` (§ D1–D8, T15 note). No decision ID blocks T15; it follows T14,
which is merged on `manual-qa-fix` at `6411585`.
**Approver(s):** inventory (ledger/stock/returns/reversal rules) · product owner (release and
return policy) · finance/architecture (ledger movement vocabulary and contracts).

---

## 1. What this note must settle

The work order requires this session to state and get approval for how stock is affected when
material is physically issued, and to prove that issue, use, return and reversal never count
a unit twice:

1. **List every place that calculates stock or counts consumption against a release** (§2.3).
2. **Define the target ledger and release model** for "physical issue deducts stock once, in
   the same database transaction as the release" (§3–§4).
3. **Show, with worked quantities**, the net effect of issue, use, return, reversal and a
   repeated request, and why the trap ("posting an ordinary `used` movement at issue time
   would count against the release and can block the engineer's later usage entry") is
   avoided (§5).
4. **Define behaviour for legacy/in-flight releases** and the migration/contract/test plan
   (§6–§8), including the existing tests whose expectations must deliberately change (§9).
5. **Call out the decisions a person must confirm** before implementation (§10).

Out of scope: T14 lifecycle and verification semantics (landed on `manual-qa-fix`); T15 does
not add reservation/holds, change D3's point-in-time verification, add new quotation states,
or alter the frozen `parts.released` event contract. No new endpoint is strictly required:
the existing `POST /v1/releases` becomes the physical-issue posting point required by the
specification's API table.

---

## 2. Current state (as-built, verified on `6411585`)

### 2.1 Models and persisted facts

- **`PartsRelease`** (`backend/app/db/models/commercial.py:342-389`): per quotation-line release
  row with `quotation_id`, `purchase_order_id`, `quotation_line_id`, `ticket_id`,
  `material_id`, `quantity`, `status` (`approved` | `blocked` | `reversed`), exception fields,
  `reversal_of_id`/`reversal_reason`, `released_by`, `released_at`. There is **no inventory
  transaction link, no stock-posted marker and no location/condition field**.
- **`CommercialRelease`** (`backend/app/db/models/commercial.py:53-83`): legacy ticket-level
  quotation/PO reference gate (`commercial_releases`), one per ticket; no line, material or
  quantity; no stock effect.
- **`InventoryTransaction`** (`backend/app/db/models/inventory.py:314-470`): append-only-style
  movement ledger with `transaction_type` (enum: `used`, `damaged`, `returned`, `replaced`,
  `adjustment`, `opening`, `received`, `transfer_out`, `transfer_in` —
  `backend/app/db/models/enums.py:118-131`), `condition` (`new` | `used`), signed/unsigned
  `quantity` (check constraint `inventory.py:317-321` allows negative quantity only for
  `adjustment`/`transfer_out`), `status` (`proposed` | `approved` | `rejected`),
  `parts_release_id` (`inventory.py:436-439`, FK `parts_releases.id`, nullable — comment says
  "the approved parts release this consumption draws on (negative-signed quantities only;
  legacy-gate transactions stay NULL)"), `original_transaction_id` (`inventory.py:441-445`),
  location/ticket/centre/serial/transfer/count fields.
- **`InventoryBalance`** (`inventory.py:641-710`): materialised per-(material, location)
  projection with `on_hand`, `new_quantity`, `used_quantity`, `proposed_signed`,
  `last_activity_at`; derived from the ledger and maintained in the same transaction as
  ledger changes (the ledger remains the source of truth).
- **`InventoryHold`** (`inventory.py:752-790`): active unexpired holds reduce `available`, never
  `on_hand`.

### 2.2 Release, reversal, consumption and stock paths

**Parts release (`POST /v1/releases`)**

- Route `backend/app/api/v1/commercial.py:581-604`: `require_parts_release`
  (`inventory_user`, `system_admin` — T14 Q6), Idempotency-Key required through `_replay` /
  `_save_replay` (claim-first, `backend/app/api/idempotency.py:35-50,93-160`), scope
  `"releases.create"`. Request schema `ReleaseCreate` / `ReleaseLineIn`
  (`backend/app/api_schemas/commercial.py:284-298`: quotation, optional PO or exception,
  lines `{line_no, quantity}`; **no location, condition, serial or transaction reference**).
- Service `create_parts_releases` (`backend/app/services/commercial.py:2448-2630`):
  1. locks the quotation row (`:2455-2458`), refreshes expiry, requires `accepted`
     (`:2466-2471`), approved PO or non-blank exception (`:2473-2496`);
  2. validates part lines against quotation lines (`:2498-2519`);
  3. **quote cap**: `_released_net_qty` (`:2422-2446`) sums approved `PartsRelease.quantity`
     per quotation line minus reversal rows (`status="reversed"` with `reversal_of_id`);
     refuses `RELEASE_EXCEEDS_QUOTE` (`:2521-2530`);
  4. **availability**: `_on_hand_for_release` (`:2389-2420`) sums approved
     `InventoryTransaction` rows at the material's default location code, subtracting
     `used`/`damaged`/`replaced` and adding everything else; insufficient lines persist
     `PartsRelease(status="blocked")` rows and raise `RELEASE_BLOCKED` (`:2532-2571`);
  5. persists approved `PartsRelease` rows (`:2573-2590`), emits outbox `parts.released`
     (`:2591-2600`) and `ticket.parts_released` (`:2601-2615`), audits
     `commercial.parts_released` (`:2617-2628`), commits (`:2629`).
  - **It writes no `InventoryTransaction` and never changes `InventoryBalance`** — the WEB-03
    bug. Stock only falls later when a consumption movement is proposed and approved.
- `verify_stock` (`backend/app/services/commercial.py:1740-1830`) — T14 point-in-time check —
  calls `_on_hand_for_release` at `:1792` for each material line and records a snapshot; it
  writes no ledger/balance row (BR-14).
- `GET /v1/quotations/{quotation_id}/releases` (`api/v1/commercial.py:1105-1119`),
  `serialize_parts_release` / `list_parts_releases` (`services/commercial.py:2344-2375`) and
  finance export `build_finance_export` (`:3441-3567`) only read `PartsRelease` rows (finance
  export includes approved and reversal rows; reversals net off via `reversal_of_id`).
- Dashboard `ReleasePanel` (`dashboard/components/ReleasePanel.tsx`) posts/reverses releases;
  its copy still says reversal "does not edit inventory stock movements" and that release
  requires a ticket-approver role (stale after T14's gate and after T15). Quotation detail
  computes remaining-to-release from approved releases minus reversal rows
  (`dashboard/app/(app)/commercial/quotations/[id]/page.tsx:403-419`), without consumption or
  returns.

**Reversal (`POST /v1/releases/{release_id}/reverse`)**

- Route `api/v1/commercial.py:1121-1142`, `require_parts_release`, idempotent replay scope
  `"releases.reverse"`.
- Service `reverse_parts_release` (`services/commercial.py:2633-2710`): locks the original
  release, requires `approved` and not already reversed, inserts a compensating
  `PartsRelease(status="reversed", reversal_of_id=original.id, quantity=original.quantity)`,
  `ticket.release_reversed` event, audit `commercial.release_reversed`, commits. **No stock or
  consumption adjustment**; its docstring explicitly says consumed stock is untouched and is
  corrected through inventory adjustments.
- Reversing reduces `_released_net_qty` by the full release quantity, so the quantity can be
  re-released. There is no check for linked consumption or returns at reversal time.

**Consumption and release gate on ticket material movements**

- Route `POST /v1/tickets/{ticket_id}/materials` (`api/v1/tickets.py:456-492`, payload
  `MaterialTxnCreate` at `api_schemas/inventory.py:169-195`, response `MaterialTxnOut`
  `:530-576`) calls `inventory_service.create_ticket_material`
  (`services/inventory.py:2604-2968`), proposes a movement (status `proposed`) and records a
  `proposed_signed` balance delta at `:2912-2937`; the stock deduction happens only when a
  different inventory approver approves it through
  `POST /v1/inventory/transactions/{transaction_id}/decision`
  (`api/v1/inventory.py:904-965`) → `decide_transaction` (`services/inventory.py:5512-5848`).
- `_movement_requires_customer_release` (`services/inventory.py:2562-2579`): only chargeable
  `used`/`replaced` movements on `customer_billable` tickets need a customer release;
  returned, damaged, adjustments, opening, receipts, transfers never do. It is also exposed
  as `release_required` in `serialize_transaction` (`:1956`).
- `_consumed_qty_for_release` (`:2581-2602`): sums `InventoryTransaction.quantity` where
  `parts_release_id == release_id`, same ticket/material, `transaction_type in
  {used, replaced}`, `status != rejected` — i.e. **proposed and approved consumption both
  count**, rejected does not; **returned/damaged/adjustment/issue rows are not counted**.
- `create_ticket_material` release coverage (`:2665-2735`): candidates = approved releases for
  ticket + material ordered oldest first; for each, `remaining = release.quantity −
  sum(reversed rows pointing at it) − consumed`; the first with `remaining >= requested` is
  linked (`parts_release_id=covering_release.id`, `:2891-2899`). If none matches, a legacy
  approved `CommercialRelease` for the ticket grandfathers the movement with
  `parts_release_id=NULL` and **no quantity cap** (`:2707-2725`). No release → `409
  COMMERCIAL_RELEASE_REQUIRED`.
- Returned movements (`:2752-2810`): `returned` never needs a release. `original_transaction_id`
  must be a non-rejected `used`/`replaced` movement for the same ticket/material; it inherits
  that movement's `parts_release_id`. A direct `parts_release_id` must be a release of the
  same ticket/material with status `approved` or `reversed`; conflicts raise 422.
  **Returns are accepted without any bound relative to the released quantity** (existing test
  returns quantity 2 against a release of quantity 1, `test_mw02_billable_release_gate.py`
  `:489-630`), and returns do not reduce the release's remaining consumption quantity.
- `decide_transaction` (`:5512-5848`) re-checks proposal status, four-eyes (`submitter !=
  approver`, reject reason 10–500 chars), material active, current `on_hand` from the balance
  projection (fallback `_on_hand` ledger), `projected = on_hand + _signed(row)`, optional
  stale-preview `expected_projected`, and negative-stock block/override
  (`:5655-5685`); on approve it applies `_apply_balance_delta(approved=_signed(row),
  proposed=-_signed(row), condition=row.condition)` (`:5699-5728`). It does **not** re-check
  release remaining at approval; consumption capacity is committed at proposal creation.

**Legacy route** `POST /v1/tickets/{ticket_id}/commercial-release` →
`commercial_service.create_release` (`services/commercial.py:91-140`) records a ticket-level
`CommercialRelease` only; it never touches stock and is used solely by the grandfather gate
above.

### 2.3 Every place that calculates stock or counts consumption against a release

This is the complete inventory requested by the work order, at `6411585`. "Stock effect" means
how the calculation treats a ledger row's quantity (`_signed`, below). Functions marked
"reporting only" do not compute stock/consumption but serialise or export the affected rows.

| # | Place (file:line) | What it calculates / does | Release interaction | T15 impact |
|---|---|---|---|---|
| 1 | `services/commercial.py:2378-2386` `_effective_location_code` | Resolves location code: explicit FK location else material default FK else `"Unassigned"` | Used by `_on_hand_for_release` | Must resolve the issue/reversal location the same way as inventory |
| 2 | `services/commercial.py:2389-2420` `_on_hand_for_release` | Sums **approved** ledger rows at a location code; hard-coded sign set `{used, damaged, replaced}` subtracts, **all other types add**; used by `verify_stock` (`:1792`) and `create_parts_releases` (`:2540`) | Availability check for release and T14 verification snapshot | Must become type-aware for new issue/reversal values and ignore prepaid/zero-stock consumption rows; current hard-coded set would treat a new `issued` type as a stock **increase** |
| 3 | `services/commercial.py:2422-2446` `_released_net_qty` | Approved release quantity per quotation line minus `reversed` rows (full original quantity) | Quote cap pass 1 (`:2523-2530`) | Needs the T15 net-released rule: active releases count `Q − R_unused`, reversed releases keep consumed `U` on the quote |
| 4 | `services/commercial.py:2448-2630` `create_parts_releases` | Quote cap + availability check; writes approved/blocked `PartsRelease` rows, outbox/audit/ticket event; **no ledger/balance write** | Physical issue endpoint | Adds atomic issue ledger row + balance projection write; blocked path must still write no stock |
| 5 | `services/commercial.py:1740-1830` `verify_stock` | Point-in-time per-material snapshot via #2; no side effects | Reads current stock for verification | Automatically sees prior release deductions once #2 is updated; must remain side-effect free |
| 6 | `services/commercial.py:2633-2710` `reverse_parts_release` | Compensating `reversed` release row only; no stock/consumption check | Reversal | Must restore unconsumed issued stock once (new computed movement) and handle legacy releases |
| 7 | `services/commercial.py:2344-2375`, `:3441-3567` release serialisers / finance export; `dashboard/app/(app)/commercial/quotations/[id]/page.tsx:403-419`; `components/ReleasePanel.tsx` | Reporting/UI of releases, reversals, remaining-to-release; no stock calculation except UI remaining = quoted − approved releases | Read surfaces | Additive serialiser fields if approved; update stale reversal/role hints and UI remaining if needed |
| 8 | `services/commercial.py:53-140` (`CommercialRelease` / `get_release` / `create_release`) | Legacy ticket-level gate only; no quantity or stock effect | Grandfather fallback in #11 | Unchanged; continues to grant consumption without stock deduction cap (legacy only) |
| 9 | `services/inventory.py:82-86` `NEGATIVE_TYPES`; `:5852-5878` `_resolve_condition`; `:5881-5882` `_signed` | Stock sign model: `_signed = -quantity` for `used`/`damaged`/`replaced`, else `+quantity`; default condition derives from type/sign (used/damaged/replaced → `used`; returned/positive adjustment → `new`) | Every stock calculation below uses these | New stock-out/stock-in types and the prepaid-consumption rule must be encoded here centrally (or in one shared helper) |
| 10 | `services/inventory.py:2562-2579` `_movement_requires_customer_release` | Which ticket movements need a release (chargeable used/replaced on customer-billable tickets) | Drives release coverage and `serialize_transaction.release_required` (`:1956`) | Reused for T15; consumption of released stock is still these types |
| 11 | `services/inventory.py:2581-2602` `_consumed_qty_for_release`; `:2665-2735` release coverage loop in `create_ticket_material` | Sums non-rejected `used`/`replaced` linked to a release (`proposed` + `approved`); `remaining = Q − reversed − consumed`; picks covering release or legacy gate | **The release consumption counter** | Must remain the single consumption counter and must **exclude** the T15 issue ledger row (different type) and count prepaid usage rows (same types, raw `quantity`) |
| 12 | `services/inventory.py:2752-2810` returned-movement linkage in `create_ticket_material` | Validates original used/replaced movement or direct release link; inherits release; no quantity bound; returns never consume | Return handling | Add bound (linked returns ≤ issued/remaining rules), inherit issue location/condition, reject returns against reversed releases |
| 13 | `services/inventory.py:2878-2968` proposed movement write; `:1915-1984` `serialize_transaction`; `:3245-3263` `list_ticket_materials` | Creates `proposed` row, sets `parts_release_id`, records balance `proposed_signed` delta; serializer derives `release_required`/`parts_release_id` | Consumption proposal | Mark rows whose stock was already deducted at issue; expose additive field if approved; skip proposed stock delta for them |
| 14 | `services/inventory.py:4377-4410` `_effective_location`, `_on_hand`, `_resolved_location_id`, `_location_code` | Location resolution + legacy approved-ledger on-hand sum using `_signed` (used when balance row is absent, by holds, and by `decide_transaction` fallback) | Indirectly sees all ledger rows | Must honour new types/flag via `_signed`/shared rules |
| 15 | `services/inventory.py:4424-4510` `_get_balance` / `_apply_balance_delta` | Maintains projection: `on_hand += approved`; condition buckets (`new_quantity` net signed for new; `used_quantity` gross absolute for used except `signed_condition=True` for transfers); `proposed_signed += proposed`; called at `:2387` (opening), `:2525` (adjustment), `:2927` (ticket movement), `:3205` (receipt), `:3797`/`:4006`/`:4160` (transfers), `:5707`/`:5717` (decision), `:9278` (cycle count) | Single writer of stock balances | Issue/reversal must go through this exact helper in the same transaction; prepaid consumption rows must produce zero delta; bucket handling for new types must match `_fold_ledger` |
| 16 | `services/inventory.py:4512-4675` `_fold_ledger`, `recompute_balances`, `balance_drift`; `:4689-5178` projection drift check/repair | Rebuilds/compares projection from approved+proposed ledger using `_signed` and condition rules; called by material default-location change (`:1660`), drift checks and `repair_projection` (`:5098`) | Must reproduce on_hand/buckets exactly | Add new types to the transfer-style directional bucket branch and zero-stock prepaid rows; else drift check fails after T15 |
| 17 | `services/inventory.py:2153-2210` `stock_state_at_location`; `:2137-2151` `_stock_snapshot_for_row` | Current on_hand (balance or ledger), `proposed=max(0,-proposed_signed)`, active unexpired holds, `available=max(0,on_hand-proposed-held)`, optional condition buckets | Shared read model used by opening/adjustment/receipt/transfer/cycle-count/imports preview/audit | Works automatically once projection/`_fold_ledger`/`_signed` honour T15 rows; confirm `available` semantics for release check decision (§10 Q4) |
| 18 | `services/inventory.py:5512-5848` `decide_transaction` | Proposal approval/rejection: four-eyes, material active, on-hand/projected/negative check with override, `_apply_balance_delta` once; no release-capacity re-check | Approval of proposed consumption | Prepaid consumption rows must not alter balance or trigger negative override; legacy consumption still deducts once |
| 19 | `services/inventory.py:2212-2428` `create_opening_stock`; `:2430-2560` `create_adjustment`; `:3035-3243` `create_supplier_receipt` | Direct-post opening/receipt (`APPROVED`, balance delta, audit, duplicate checks) and proposed adjustment (`proposed_signed`) | Supply-side stock entries; no release | No behaviour change; must still reconcile through #15/#16 (including missing-balance repair when release seeds stock) |
| 20 | `services/inventory.py:3300-3317` `_serial_state_at_location`; `:3475-3821` `create_stock_transfer`; `:3893-4035` `receive_stock_transfer`; `:4037-4190` `cancel_stock_transfer` | Serial state sum of approved rows; transfer availability + condition-bucket checks (`:3652-3681`); paired transfer_out/in balance deltas | Location transfers of stock; no release | New types must be handled if serialised issue/serials are in scope (§10 Q9); transfer condition logic is the existing template for directional bucket handling |
| 21 | `services/inventory.py:8150-8190` `_approved_condition_totals`; `:9040-9131` `_stale_count_details`; `:9134-9300` `submit_count_session` | Cycle count expected quantities per condition (approved ledger `_signed`); stale-movement scan after snapshot; variance adjustment proposals (`_apply_balance_delta(proposed)` at `:9278`) | Counts stock; no release | Must treat new issue/reversal types directionally and ignore prepaid zero-stock rows; otherwise count expectations drift |
| 22 | `services/inventory.py:991-1009` `_active_holds_for_material`; `:6490-6500` `_proposed_at`; `:6503-6524` `_held_at`; `:6453-6488` `expire_due_holds`; `:6526-6645` `create_hold`; `:6649-6700` `release_hold` | Hold availability: `create_hold` uses `_on_hand` (`:6575`) and `available = on_hand − _proposed_at − _held_at`; `_proposed_at` sums **raw** proposed `quantity` with `location_id == location_id` (not signed/mapped) | Holds can affect whether stock is available; release check currently ignores holds | `_proposed_at` must not count prepaid rows as proposed stock-out (they have zero stock effect); consider using projection `proposed_signed`; decide whether release/verify should net holds (§10 Q4) |
| 23 | `services/inventory.py:6250-6426` `balances`; `:6745-7190` `availability`; `:6209-6248` `stock_summary`; `:6692-6710` `_stock_status`; `:1886-1913` `material_with_availability`; `:866-951` `stock_valuations` | Read models: on_hand/new/used_bucket/proposed/held/available, low-stock counts, min-level/reorder, stock valuation from balance `on_hand` × cost snapshot | Supply/consumption visibility | Must reflect issued stock and prepaid consumption correctly; no code change beyond shared sign/projection rules |
| 24 | `services/inventory.py:1012-1050` `_unit_is_locked`; `:1064-1110` `_guard_material_activation_change`; `:1660` default-location recompute; `:5885-5944` `pending_summary` | Unit lock/activation guard use ledger/balance rows and `InventoryBalance.on_hand`; default-location move rebuilds projection; pending count is status-only | Guards that observe stock | New rows participate naturally; ensure zero-stock prepaid rows do not block activation as if stock existed (`pending_summary` counts proposed consumption — confirm) |
| 25 | `services/imports.py:1173-1184` | Opening-stock import preview reads `inventory_service.stock_state_at_location(...)["on_hand"]` | Read-only stock use | Follows `stock_state_at_location` automatically |
| 26 | `services/reports.py:288-468` `material_report` (visitor/material reports/exports) | Lists ledger rows, filters by transaction type/status, groups raw `quantity` sums by `transaction_type`; **no on-hand or release-consumption calculation** | Reporting of movements | New types appear in reports/exports; add allow-list labels if exposed in dashboard; do not treat prepaid usage as a second stock movement in totals |
| 27 | `tests/test_commercial_quotations.py:90-108` `_seed_stock_db` (used by many tests) | Inserts an approved `returned` ledger row **without updating `InventoryBalance`** | Test seeding for release/consumption tests | Must be changed to seed through opening stock or rebuild the projection, otherwise release posting that updates the projection will create drift |

### 2.4 Existing gaps T15 must close (live-code facts)

1. **No stock deduction at release** (`create_parts_releases` writes only `PartsRelease`); stock
   falls only when a later `used`/`replaced` movement is approved. WEB-03 expects the physical
   issue to deduct stock once, in the same transaction as the release.
2. **Release availability duplicates ledger maths** (`_on_hand_for_release` hard-codes three
   negative types and its own location resolution) and ignores holds/proposed quantities; it
   would treat a new negative type incorrectly unless updated with the ledger rule.
3. **Double-deduction risk**: if `POST /v1/releases` posted an ordinary `used` movement with
   `parts_release_id=release`, `_consumed_qty_for_release` would count that full quantity as
   consumption, leaving `remaining = 0`, so the engineer's later usage entry would be blocked
   with `COMMERCIAL_RELEASE_REQUIRED`; and a later `used` approval would deduct stock again
   (`_signed` is negative). That is the trap named in the work order.
4. **Consumption is committed at proposal, not approval** (`_consumed_qty_for_release` counts
   `status != rejected`); `decide_transaction` never re-checks release capacity.
5. **Reversal is blind to consumption/returns** and changes no stock; once release deducts
   stock, reversing after partial use would over-restore unless computed against consumed and
   returned/restored quantities.
6. **Returns are unbounded** and never reduce release capacity/quote cap (existing test returns
   two units against a one-unit release); once issue deducts stock, over-returning would add
   stock twice for one issued unit.
7. **Serialised materials**: `ReleaseCreate` has no serial fields, while the ledger requires
   serials for serialised movements (see §10 Q9).
8. **Missing balance projection**: if an approved ledger row exists without an
   `InventoryBalance` row (legacy data or test helper #27), `_apply_balance_delta` creates a
   zero balance and adds only the new delta, losing historical on-hand. T15's issue posting
   must either use a reconciled/rebuilt balance or refuse until repaired.

---

## 3. Target rules and invariants

### 3.1 Vocabulary

- **Physical issue / release** — approval of a `PartsRelease` via `POST /v1/releases`. From
  T15, this is the single stock-deduction event for material issued to the engineer.
- **Consumption (use)** — a `used` or `replaced` ticket movement linked to a release
  (`parts_release_id`), recording actual consumption of issued material. It counts against
  the release's quantity but, when the release already deducted stock, performs **no second
  stock deduction**.
- **Return** — a `returned` ticket movement linked to the issue/release: stock is added back
  at approval. Split into:
  - **unused return** — returned material goes back to `new` stock (`condition="new"`);
    reduces the release's unused outstanding quantity and the quotation line's net released
    quantity (so it can be re-released within the accepted quote quantity);
  - **used/collected return** — a previously consumed part returned to `used` stock
    (`condition="used"`); adds stock once, does not restore release/quote capacity (it is one
    of the consumed units, `R_used ≤ U`).
- **Reversal** — `POST /v1/releases/{release_id}/reverse` inserts the existing compensating
  `PartsRelease(status="reversed", reversal_of_id=...)` row **and** restores unconsumed,
  unreturned issued stock once.
- **Legacy release** — an approved `PartsRelease` created before T15
  (`stock_posted_at IS NULL`), which never posted an issue ledger row; its behaviour stays on
  the old path (§6).

### 3.2 Invariants

1. **Deduct once, atomically**: an approved `PartsRelease` with quantity `Q` creates exactly one
   approved stock-out ledger movement for `Q` at the release location/condition and updates the
   balance projection in the **same database transaction**. Failure before commit rolls back
   the release, ledger row, balance and outbox/audit; the blocked path (`RELEASE_BLOCKED`)
   persists its `blocked` release row as today but writes no stock movement and changes no
   balance.
2. **Issue is not consumption**: the T15 issue ledger movement is a dedicated stock-out type
   and is **not** counted by `_consumed_qty_for_release`; it must not consume release capacity
   or be treated as an engineer's `used` entry. This closes the trap.
3. **Consumption does not deduct twice**: `used`/`replaced` movements linked to a stock-posted
   release are recorded with zero stock effect (stock was already deducted at issue). They
   still count against the release quantity and remain visible in ticket/report/audit history.
   Rejected consumption releases its capacity without changing stock.
4. **Release capacity**: for a stock-posted, non-reversed release `r` with quantity `Q`:
   `U_r` = sum of non-rejected `used`/`replaced` quantities linked to `r` (proposed + approved);
   `R_unused_r` = sum of non-rejected linked `returned` quantities with `condition="new"`
   (proposed + approved);
   **remaining consumable capacity = `max(0, Q − U_r − R_unused_r)`**.
   A new `used`/`replaced` proposal must fit an approved, non-reversed release's remaining
   capacity; when none fits, legacy `CommercialRelease` remains the only fallback.
5. **Return bound and stock**: total linked returns (both conditions) on a stock-posted release
   cannot exceed `Q`; `R_used` requires corresponding approved/committed consumption
   (`R_used ≤ U_r`); a return cannot reference a reversed release; approval of a linked return
   adds `R` stock once at the issue location/condition (no second deduction, no release
   consumption count). Returns on legacy releases keep existing authority rules unless the
   approver chooses otherwise (§10 Q5).
6. **Reversal restoration**: reversal is refused while any non-rejected **proposed**
   consumption or return is linked to the release (`409 RELEASE_HAS_PENDING_MOVEMENTS`) so
   that an eventual approval cannot land on a reversed release. After approval/rejection
   decisions, reversal restores
   **`restore = max(0, Q − U_approved − R_unused_approved)`** once (no movement row if
   `restore = 0`) at the original issue location/condition, leaves approved consumption and
   returns untouched, and writes the compensating `reversed` release row. Legacy releases
   restore zero stock.
7. **Quote cap**: `_released_net_qty` per quotation line becomes the sum over approved
   releases of:
   - non-reversed stock-posted release: `Q − R_unused` (unused returns free quote capacity);
   - reversed stock-posted release: `U_approved` (consumed units remain supplied; reversal
     cannot free capacity for already-consumed stock);
   - legacy release: existing `Q` minus full reversal rows (unchanged).
   New releases must keep this total `≤ quotation_line.quantity` (`RELEASE_EXCEEDS_QUOTE`).
8. **Idempotency / repeated request**: the existing `Idempotency-Key` claim/replay on
   `POST /v1/releases` and `/reverse` is the dedupe contract: retrying the same key/body
   returns the stored response and creates no new release, issue row or balance delta.
   Partial releases with distinct keys remain legitimate distinct physical issues and are
   bounded by quote capacity and stock. Concurrency is serialised by locking the quotation
   row and material/balance rows in a fixed order before checks; a second request re-reads
   the first's committed state.
9. **All stock readers agree**: every calculation in §2.3 that reads the ledger, balance
   projection, condition buckets, holds, reports or valuation must agree on the new movement
   types and the zero-stock consumption flag. `balance_drift` must remain empty after every
   T15 scenario.
10. **No backfill**: existing releases, numbers, statuses and totals are untouched. Existing
    issued `used`/`replaced` rows keep their current stock effect; existing releases without
    an issue row are legacy (§6).

### 3.3 Ledger accounting summary (per stock-posted release `r`)

| Event | Ledger movement | Stock effect on on-hand | Release accounting |
|---|---|---|---|
| Issue `Q` | new stock-out type (approved, direct post), `parts_release_id=r` | `−Q` | `U=0, R=0`, remaining `Q` |
| Use `U` linked | existing `used`/`replaced`, consumed-only flag | `0` | `U += U`, remaining `Q−U−R_unused` |
| Unused return `R_u` linked | existing `returned` (+), linked issue/release | `+R_u` at approval | `R_unused += R_u`, quote net released decreases by `R_u` |
| Used return `R_s` linked | existing `returned` (+) `condition=used` | `+R_s` at approval | does not free capacity/quote; still bounded by total returns ≤ `Q` |
| Reversal (no pending movements) | compensating `reversed` release row + new stock-in type for `restore = max(0, Q−U−R_unused)` if > 0 | `+restore` | release reversed; quote contribution `U` (consumed stays counted) |
| Legacy release `Q` | no issue row; usage deducts at approval as today; reversal no stock change | unchanged | unchanged |

---

## 4. Proposed implementation model

> Names in this section are proposals for approval (see §10 Q1/Q2/Q3). No code or migration is
> written in this session.

### 4.1 Ledger vocabulary and persistence

1. **New `InventoryTxnType` values** (extend `app/db/models/enums.py:118-131` and the DB check
   constraint using the existing pattern in migrations `0029_inventory_txn_opening_type.py`
   and `0034_stock_transfers.py`):
   - `issued` — stock-out for a physical parts release. Stored with positive `quantity`
     (like `used`); include in stock-out set (`NEGATIVE_TYPES` or a renamed `STOCK_OUT_TYPES`)
     so `_signed` returns `−quantity`. Default condition `new`; uses directional signed
     condition-bucket handling (same as transfers) so issuing reduces the selected bucket and
     reversing increases it.
   - `issue_reversed` — stock-in restoring the unconsumed/unreturned portion of a reversed
     release. Positive `quantity`, positive `_signed`, appended linked to
     `parts_release_id` and `original_transaction_id = issued_row.id` (or release id); only
     created when `restore > 0`. It is a compensating row; the original issue row is never
     mutated.
2. **`inventory_transactions.stock_prepaid BOOLEAN NOT NULL DEFAULT false`** (name for
   approval; could be `stock_deducted_at_issue`): set `true` on `used`/`replaced` rows linked
   to a stock-posted release (their stock was deducted by `issued`). `_signed(row)` returns
   `0` for prepaid rows, so every reader that uses `_signed` automatically excludes them from
   on-hand, projection, buckets, serial state, cycle-count expectations and proposal deltas.
   Raw `quantity` is preserved for consumption capacity, reports and audit. Updates required
   outside `_signed`: `_on_hand_for_release` (skip prepaid rows), `_proposed_at` (use
   `proposed_signed` or skip prepaid rows), `_fold_ledger`/`_apply_balance_delta` bucket
   handling for `issued`/`issue_reversed` (directional, like transfers), and the
   consumption counter keeps counting raw quantities.
3. **`parts_releases.stock_posted_at`** nullable timestamp: set in the release transaction
   for new approved releases that have an `issued` row; `NULL` for blocked/reversed rows and
   for all pre-T15 releases. This is the legacy discriminator for consumption/return/reversal
   math. A partial unique index on `inventory_transactions(parts_release_id)` where
   `transaction_type = 'issued'` gives a database-level "one issue deduction per release"
   invariant (SQLite and PostgreSQL partial indexes are already used elsewhere, e.g.
   `ux_inventory_used_serial_centre`).
4. **Migration `0053_material_issue_stock_deduction.py`** after `0052_quotation_lifecycle_t14.py`:
   add `stock_prepaid`, `stock_posted_at`, swap `inventory_txn_type` check to include the two
   new values, create the partial unique index; **no data backfill**; downgrade refuses while
   any `issued`/`issue_reversed` rows or `stock_posted_at IS NOT NULL` exist (same guarded
   pattern as `0029`), otherwise drops columns/index and restores the old check; verify
   up/down/up on SQLite and `alembic check`; table ownership unchanged (same tables).
   If the approver prefers fewer enum values, the alternatives in §10 Q1 are recorded.

### 4.2 Service and transaction orchestration

**Architecture boundary decision (needed before coding):** `commercial` must not call the
`inventory` service today (`architecture/boundaries.json` `allowed_service_edges` has no
`commercial -> inventory` edge; `create_parts_releases` deliberately mirrors stock logic).
Two acceptable implementations are:

- **Option A (recommended — single inventory writer):** add one reviewed edge
  `commercial -> inventory` to `allowed_service_edges` and expose a public inventory
  function (e.g. `inventory_service.post_release_issue(db, release, *, actor, ...)`) that
  owns the ledger row, balance projection update, audit and stock checks; it runs on the
  caller's session without committing, and `create_parts_releases` commits release + issue +
  balance together in one transaction (same for reversal restoration). This keeps inventory
  tables owned by the inventory service and puts all stock maths in one place.
- **Option B (no new service edge):** extract the ledger sign/condition/balance-posting
  primitives into a shared lower-level module (e.g. `app/stock_ledger.py`) imported by both
  `inventory.py` and `commercial.py`, preserving existing service boundaries. This also lets
  `_on_hand_for_release` stop duplicating `_on_hand` sign logic.

Both options must preserve the same lock order used by `decide_transaction`: transaction row
→ material row → balance row; release service additionally locks the quotation row first
(existing) and then material rows in sorted id order before balance updates, so concurrent
releases/consumptions cannot deadlock or double-post.

**`create_parts_releases` changes**

- Keep route, role gate (`require_parts_release`) and `Idempotency-Key` requirement. Under
  the quotation lock, validate quote cap with the new `_released_net_qty` rule and availability
  under material/balance row locks (`stock_state_at_location`-equivalent on-hand; see §10 Q4
  for whether to net holds/proposed). Insufficient stock keeps the existing blocked-row
  persistence and `RELEASE_BLOCKED` with no issue/balance change; no negative override is
  introduced for release in this task.
- For each line, create the approved `PartsRelease`, then create one approved `issued`
  transaction (`ticket_id`, `centre_id` from quotation/ticket, `location_id` =
  material default location (or selectable per §10 Q5), condition per §10 Q3, `unit` =
  material unit, `parts_release_id = release.id`, `reason` naming the release/quotation,
  `submitted_by = approved_by = actor`, `approved_at = now`, `received_cost` not applicable,
  serial handling per §10 Q9), set `stock_posted_at = now`, apply the balance delta once,
  and write audit (`commercial.parts_released` extended with issue transaction id/line
  snapshot or separate `inventory.issued` audit — additive audit payload only). Keep the
  existing `parts.released` outbox payload **unchanged** (frozen schema with
  `additionalProperties: false`, `contracts/events/parts.released.schema.json`) and the ticket
  event.
- If the material's balance row is missing while approved ledger rows exist, rebuild the
  projection for that material in-transaction (`recompute_balances(..., commit=False)`, as
  `update_material` does at `inventory.py:1660`) before applying the issue delta; otherwise
  drift results. Existing `_seed_stock_db` test helper must seed via opening stock or rebuild
  balance.

**`create_ticket_material` changes**

- Keep `_movement_requires_customer_release` and the proposal + four-eyes approval flow.
- When a covering release is found and its `stock_posted_at` is not null:
  - set `stock_prepaid = true` on the `used`/`replaced` proposed row; stock proposed delta
    is zero; approval changes status/audit/consumption capacity only (no balance delta, no
    negative override).
  - remaining capacity uses the T15 formula (counts proposed + approved non-rejected
    `used`/`replaced` and `returned` `new` rows).
- When the covering release is legacy (`stock_posted_at IS NULL`): keep current behaviour
  (`stock_prepaid=false`; approval deducts once; capacity old formula).
- When the legacy `CommercialRelease` fallback applies: unchanged (`parts_release_id=NULL`,
  `stock_prepaid=false`, approval deducts once; no quantity cap, as today).
- Returns: linking is validated only to a stock-posted, non-reversed release (or legacy
  approved release for legacy consumption returns); inherit the issue transaction's location
  and condition (reject conflicting explicit values with 422 or force server values — choose
  in §10 Q5); enforce total linked returns ≤ `Q`, `R_used ≤ U`, and no returns on reversed
  releases; stock remains a normal approved `returned` row adding stock once. Standalone
  returns without an issue/release reference are unchanged (not release accounting).

**`reverse_parts_release` changes**

- Lock release row; keep status checks and idempotent replay. If any non-rejected **proposed**
  `used`/`replaced`/`returned` row is linked to the release, raise
  `409 RELEASE_HAS_PENDING_MOVEMENTS` with allowed actions to decide/withdraw the movement
  first (prevents approving a consumption later against a reversed release).
- Compute `U_approved`, `R_unused_approved` from approved linked rows; `restore = max(0,
  Q − U_approved − R_unused_approved)`; for legacy release (`stock_posted_at IS NULL`)
  `restore = 0`.
- Create the existing compensating `reversed` `PartsRelease` row (quantity `Q`, `reversal_of_id`,
  reason), plus one approved `issue_reversed` ledger row for `restore` when `> 0` (same issue
  location/condition, `parts_release_id=original.id`, `original_transaction_id=issue row id`,
  `submitted_by=approved_by=actor`), update balance only for that restoration, audit
  `commercial.release_reversed` extended with `restored_quantity`/transaction id and a
  stock audit, optional ticket event, commit atomically. Already-reversed / non-approved
  releases keep the existing 409 codes; replay with the same Idempotency-Key returns stored
  response and restores nothing further.

**`decide_transaction` / read-model changes**

- No signature change. For `stock_prepaid` rows `_signed=0`, so projected on-hand unchanged,
  no negative-stock override path; status approval still applies four-eyes, notifications,
  ticket events and audit (audit should state `stock_prepaid: true`/no stock delta).
- Update `_signed`/`_resolve_condition`/`_fold_ledger`/`_apply_balance_delta`/`_on_hand`/
  `_on_hand_for_release`/`_proposed_at`/`_approved_condition_totals` and every reader in
  §2.3 to the same rule; `balance_drift` must be empty in tests after issue/use/return/reverse.
- `serialize_transaction` (`MaterialTxnOut`) additively exposes `stock_prepaid` if approved;
  `serialize_parts_release` (`PartsReleaseOut`) additively exposes `stock_posted_at` and/or
  `issue_transaction_id` if approved; `release_required` remains as today. Contract updates in
  the same change (OpenAPI snapshot, API contract registry sha, `com.yaml`/`inv.yaml`,
  route-authorisation matrix scope text for `/v1/releases` and `/reverse`, doc counts). No
  new routes/endpoints; role gates unchanged (inventory_user/system_admin for release and
  reversal; ticket update scope + inventory approval roles for consumption as today).
- Dashboard: update `ReleasePanel` copy (reversal now restores stock; release gate role text
  should match T14 `inventory_user`/`system_admin`), map new conflict codes
  (`RELEASE_HAS_PENDING_MOVEMENTS` and any return-bound error) in
  `commercial/quotations/[id]/actions.ts`; optional additive display of `stock_posted_at`/
  issue transaction in the release table; update related dashboard tests. Android has no
  release UI (`createReleases` repository wrapper only), so no Android flow change is
  expected; additive response fields are ignored by `ignoreUnknownKeys`.

---

## 5. Worked quantities — proof that no unit is counted twice

All examples use a material with `default_location = Central store`, initial new-condition
ledger stock **10** (e.g. opening stock +10), accepted quotation line quantity **5** (quote
cap 5), release condition `new`. `U` = linked consumed `used`/`replaced`; `R_unused`/`R_used`
= linked returns with conditions `new`/`used`; "remaining" = `max(0, Q − U − R_unused)`.

### 5.1 Scenario A — full path: issue 5, use 2, return unused 1, use 2, reverse

| Step | Ledger row (type, qty, existing/new flag) | Stock effect | on_hand | new_quantity | Release accounting | Quote net released (`_released_net_qty`) |
|---|---|---|---|---|---|---|
| Start | opening `+10` new | +10 | 10 | 10 | none | 0 |
| 1. Issue release `r` Q=5 | `issued 5` (new stock-out type, `parts_release_id=r`, `stock_posted_at=now`) | **−5** | 5 | 5 | U=0, R=0, remaining 5 | 5 |
| 2. Engineer records/approves `used 2` linked to `r` | `used 2` with `stock_prepaid=true` | **0** | 5 | 5 | U=2, R=0, remaining 3 | 5 |
| 3. Unused return `returned 1` linked to `r`, condition `new`, approved | `returned 1` (`stock_prepaid=false`) | **+1** | 6 | 6 | U=2, R_unused=1, remaining 2 | 4 (`5−1`) |
| 4. Engineer records/approves `used 2` linked to `r` | `used 2` prepaid | **0** | 6 | 6 | U=4, R=1, remaining 0 | 4 |
| 5. Reversal of `r` (no pending movements) | compensating `reversed` release row; `restore = 5−4−1 = 0`, no stock row | **0** | 6 | 6 | release reversed; U=4 consumed stays; R=1 returned stays | 4 (consumed U=4 remains counted) |

Checks: final stock 6 = initial 10 − 4 actually consumed (`4 used`; 1 returned unit is back in
stock). The issue was deducted once at step 1; use steps changed stock 0 twice; the return
added the returned unit once; reversal restored 0 because every non-returned unit was
consumed. No unit is counted twice. Quote cap: 4 consumed/released against quote 5 leaves
capacity 1 for a new release; the returned unit can be re-released once for that 1 without
exceeding the accepted quantity 5.

### 5.2 Scenario B — reversal with partial usage

| Step | Action | Stock effect | on_hand | Release accounting |
|---|---|---|---|---|
| Start | stock 10 | — | 10 | — |
| 1 | Issue `r` Q=5 | −5 | 5 | U=0, R=0, remaining 5 |
| 2 | `used 2` approved linked | 0 | 5 | U=2, remaining 3 |
| 3 | unused `returned 1` approved linked | +1 | 6 | U=2, R_unused=1, remaining 2 |
| 4 | Reverse `r` | `restore = 5−2−1 = 2` via `issue_reversed 2` (+2) | 8 | reversed; quote net released = U=2 |
| 5 | Re-release within quote: new release `r2` Q=3 (quote remaining 5−2=3) | −3 via `issued 3` | 5 | net released = 2 consumed + 3 = 5 ≤ quote 5 |

Final stock 5 = initial 10 − 2 consumed − 3 currently issued on `r2`. The 1 returned unit and
2 restored units went back to stock at steps 3–4 and were not deducted again until a new
release; reversing after no consumption instead restores 5 (`Q−0−0`) and stock returns to 10
(one restore only; reversing again is `409 RELEASE_ALREADY_REVERSED`).

### 5.3 Scenario C — the trap: ordinary `used` at issue vs T15

Stock 10, quote 5. Wrong implementation: issue `Q=3` as an ordinary `used 3` row with
`parts_release_id=r`. Then `_consumed_qty_for_release(r) = 3`, `remaining = 3−3 = 0`; the
engineer's later `used 1` proposal fails with `COMMERCIAL_RELEASE_REQUIRED` (blocked usage
entry), and if it were allowed its approval would subtract another 1 (on_hand 7→6; double
deduction).

T15 implementation: issue `Q=3` as `issued 3` (not counted by `_consumed_qty_for_release`;
stock 10→7, remaining 3). Engineer's `used 1` → accepted, `parts_release_id=r`,
`stock_prepaid=true`; remaining 2; approval leaves stock at 7 (consumption 1 recorded). Second
`used 2` → accepted/approved, stock 7, remaining 0. A third `used 1` → blocked with
`COMMERCIAL_RELEASE_REQUIRED` only because the release's 3 units are actually fully consumed,
not because the issue counted as consumption. Any `used` summary/report still shows the
consumption quantities; only stock effect is zero.

### 5.4 Scenario D — repeated request and idempotency

| Request | Result | on_hand | Release rows / issued rows |
|---|---|---|---|
| `POST /v1/releases` Q=5, key `K1` | 201 release `r1` | 10 → 5 | 1 release + 1 `issued 5` |
| Retry identical body/key `K1` | 201 replay of stored response | 5 (unchanged) | still 1 + 1 |
| Retry body Q=5 with new key `K2` (quote line 5 already fully released, no returns) | `409 RELEASE_EXCEEDS_QUOTE` | 5 (unchanged) | no new rows |
| Partial: quote 5, release 3 key `K3`, then release 2 key `K4` | both 201 (distinct physical issues) | 10→7→5 | two releases, two `issued` rows (3+2) |
| Retry key `K4` | replay stored `r2` | 5 | no new rows |

Concurrency: two `POST /v1/releases` with different keys for the same quotation serialise on
the quotation row lock; the second re-evaluates quote cap and balance under locks. Same key
concurrently: the idempotency claim returns `409 IDEMPOTENCY_IN_PROGRESS` to the second
caller, then replay after completion — one issue row and one deduction.

### 5.5 Scenario E — legacy release after deploy (no backfill)

`r_legacy` existed before T15 (`stock_posted_at=NULL`), Q=1, stock 10 seeded (pre-T15 no
issue row): engineer's `used 1` linked to `r_legacy` is created with `stock_prepaid=false`;
approval deducts stock once (10→9) as today; `reverse_parts_release(r_legacy)` writes the
`reversed` release row with `restore=0` and no ledger row (stock remains 9 because the used
consumption already reduced it); a new release on the same quotation after reversal follows
the T15 path and deducts once. No historical quantity is rewritten or double-deducted.

### 5.6 Condition-bucket check (new parts issued, returned, reversed)

With `condition="new"` for the issue, scenario A leaves `new_quantity=6`, `used_quantity`
untouched by the zero-stock consumption rows; `_fold_ledger` and `_apply_balance_delta`
treat `issued`/`issue_reversed` directionally (like transfers) so `new_quantity` decreases by
5 on issue, increases by 1 on the unused return and by 2 on the reversal restoration. If the
approver selects per-line condition `used`, the same directional rule adjusts
`used_quantity`; the condition rule is confirmed in §10 Q3.

---

## 6. Quotations/releases already in flight (cut-over rules)

| Existing state at deploy | Treatment |
|---|---|
| Approved `PartsRelease` without an issue ledger row (all pre-T15 releases) | `stock_posted_at = NULL`; **no backfill deduction**. Consumption linked to it keeps today's behaviour (`stock_prepaid=false`, approval deducts once); reversal restores no stock; returns follow legacy rules. Operators can correct historical stock through an inventory adjustment/opening if desired, with audit. |
| Approved `PartsRelease` with existing linked `used`/`replaced` rows | Rows remain `stock_prepaid=false`; approved rows already deducted stock once; proposed rows deduct once on approval (legacy path). They remain linked to the release and consume capacity under the legacy formula (`Q − reversed − consumed`). |
| `blocked` `PartsRelease` rows | Keep status/reason; no stock effect (same as today). |
| `reversed` `PartsRelease` rows | Keep status/reason; no ledger row; no change. |
| `pending_approval` quotation / verification snapshot | Unchanged; T14 snapshot rows keep their recorded values; future verification/release checks see current stock. |
| Existing ledger rows (`used`, `returned`, etc.) | Untouched; `stock_prepaid` defaults `false`; `_fold_ledger`/`recompute_balances` must reproduce existing balances exactly after migration (`balance_drift` empty on legacy-shaped data). |
| New releases after migration | `stock_posted_at` set in the same transaction as the `issued` row; all T15 rules apply. |
| Partial releases on the same quotation line | Legacy and new releases may coexist; net released/remaining rules apply per row with legacy rows using existing formula, new rows using §3.2. Migration does not rewrite any row. |

Migration downgrade: refuses while any `issued`/`issue_reversed` rows or `stock_posted_at`
values exist (operator must reverse/clean with audit first), otherwise restores previous
schema; no existing table or data rewrite in either direction.

---

## 7. API, contract, dashboard and test plan

### 7.1 API / contract delta (additive-first; same change per spec rule 4)

- No new route required; `POST /v1/releases` semantics tighten to atomic release + issue
  deduction (same request/response shape, role gate `require_parts_release`, Idempotency-Key
  required); `POST /v1/releases/{id}/reverse` restores unconsumed issued stock and may return
  `409 RELEASE_HAS_PENDING_MOVEMENTS`; `POST /v1/tickets/{id}/materials` return schema gains
  `stock_prepaid` (if approved); `PartsReleaseOut` gains `stock_posted_at` /
  `issue_transaction_id` (if approved); new error codes added to OpenAPI/description where
  relevant (`RELEASE_HAS_PENDING_MOVEMENTS`, `RETURN_EXCEEDS_RELEASE`/similar if a return is
  refused — final code names in implementation PR).
- Update `docs/openapi.json` (snapshot), `architecture/api_contract_registry.json` (sha/counts
  if fields/errors alter descriptions; operation count unchanged unless an optional field is
  added — counts change only in schema count), `contracts/openapi/com.yaml` and `inv.yaml`
  via `generate_service_openapi.py --write`, `architecture/route_authorization_matrix.json`
  scope text for `/v1/releases`, `/v1/releases/{release_id}/reverse` (roles unchanged),
  `scripts/tests/test_api_contract_registry.py` lock only if snapshot operation count
  changes, and `update_doc_counts.py --write` in the implementation PR.
- `parts.released` event schema stays frozen/unchanged (additionalProperties false); emit
  existing payload only. Internal audit rows may include additively the issue transaction
  id/quantity; no PII.

### 7.2 Migration plan

- `0053_material_issue_stock_deduction.py` after `0052_quotation_lifecycle_t14.py`: add
  `inventory_transactions.stock_prepaid` boolean not null default false,
  `parts_releases.stock_posted_at` timestamp nullable, extend `inventory_txn_type` check
  constraint for the new enum values (copy 0034 pattern), create partial unique index on
  `inventory_transactions(parts_release_id) WHERE transaction_type='issued'`; no backfill;
  downgrade guarded by existing new-type rows/stock_posted_at rows; verify upgrade/downgrade/
  upgrade on SQLite and `alembic check`; migration test with synthetic legacy releases and
  ledger rows (statuses/totals preserved).

### 7.3 Tests to add (implementation PR)

New `backend/tests/test_t15_stock_deduction.py` (plus migration test in the same or separate
file):

1. **Issue**: stock 10, quote qty 5, accepted + approved PO; release Q=2 → 201; on_hand 8,
   `new_quantity` reduced, one approved `issued` row with release link, balance projection
   and audit/outbox event present; response replay with same Idempotency-Key returns stored
   release with no second row/stock change; distinct-key retry beyond quote fails
   `RELEASE_EXCEEDS_QUOTE` with no stock change; insufficient stock blocked path persists one
   blocked release with no ledger/balance change and raises `RELEASE_BLOCKED`; service-only
   quote has no release path.
2. **Use**: after issue, `used`/`replaced` proposal linked to release has `stock_prepaid=true`,
   does not change on_hand/balance proposed (or approved), decrements release remaining;
   approval keeps on_hand unchanged, records consumption; rejecting proposed usage restores
   capacity without stock change; exceeding remaining returns `COMMERCIAL_RELEASE_REQUIRED`;
   a proposed usage after issue is **not** blocked by the issue row (trap scenario §5.3);
   `balance_drift == []` after each step.
3. **Return**: unused return linked to issue/release approved adds stock once at issue
   location/condition, reduces remaining and quote net released; return beyond total issued
   Q or without corresponding issue rejected; used return adds stock to used bucket, requires
   `R_used <= U`, does not free quote capacity; return against reversed release rejected;
   standalone return unaffected; `balance_drift == []`.
4. **Reversal**: reverse with no use restores Q; after approved use restores Q−U; after
   approved unused return restores Q−U−R_unused; after used return restores without
   double-counting; reverse with a pending proposed consumption/return returns 409
   `RELEASE_HAS_PENDING_MOVEMENTS` and changes no stock; reject/withdraw then reverse restores
   correctly; double reverse 409 `RELEASE_ALREADY_REVERSED`; re-release within quote cap and
   stock deductions; legacy release reverse restores zero stock.
5. **Worked scenario full assertions** for §5.1/§5.2/§5.3/§5.4 with on_hand, bucket,
   release remaining, quote net and ledger rows; repeated request (same key) only one issue
   row/deduction; concurrent/idempotency claim behaviour (two-process/SQLite sequential
   equivalent already used by tests).
6. **Consistency**: `recompute_balances` and `balance_drift` after all scenarios; direct
   opening/receipt/adjustment/transfer/cycle-count flows unchanged; valuation/availability
   reflect issued stock; reports include new movement types without counting prepaid usage
   as a stock movement.
7. **Migration 0053**: upgrade from 0052 with legacy release/ledger/consumption rows,
   verify new columns defaults, enum constraint accepts new values, old data preserved;
   downgrade guard on new rows; downgrade+upgrade on legacy-only DB; `alembic check`.
8. **Roles**: release/reverse refused for field_visitor/reporting_manager/master_data_admin/
   accounts (already T14 gate; re-assert after change); inventory_user/system_admin allowed;
   consumption proposal still requires ticket update scope; approval still four-eyes
   (submitter cannot approve) for prepaid consumption; refused-user tests for any new error
   paths (returns/reversal) keep server enforcement.

### 7.4 Dashboard / Android / docs in the implementation PR

- Dashboard: `ReleasePanel` copy (reversal restores unconsumed stock; gate text matches
  `inventory_user`/`system_admin`), error mappings in
  `commercial/quotations/[id]/actions.ts` (`RELEASE_HAS_PENDING_MOVEMENTS`,
  return-bound errors), optional release table fields (`stock_posted_at`/issue id) and
  tests (`ReleasePanel`/`CommercialDetailPage`/actions tests); no new page required for T15
  itself (the G2 `inventory/issues` page remains a separate scope item if product wants a
  dedicated release queue).
- Android: no release creation/reversal screen exists; additive response fields are ignored
  by `Json { ignoreUnknownKeys = true }`; no label/action change needed for T15 (T15 tests are
  backend; keep `testDebugUnitTest` green).
- Docs: update `docs/runbooks/commercial.md` with T15 release/reversal/stock behaviour and
  migration 0053 rollback; status/evidence doc `T15-stock-deduction-status.md` after
  implementation with baseline results; no changes to approved BRD v1.0.

---

## 8. Implementation sequence (small PRs off `fix/t15`)

1. **PR 1 — backend ledger/migration/services + contracts:** migration 0053, enum/flag
   model, stock-posting primitives/architecture edge (§10 Q1/Q2 decided), release issue
   posting, prepaid consumption handling, return bounds/rules, reversal restoration,
   read-model updates, OpenAPI/service contracts/registry/route matrix/doc counts,
   new T15 tests + deliberate updates to §9 tests.
2. **PR 2 — dashboard:** `ReleasePanel` copy/error mapping/optional fields + dashboard tests,
   boundary baseline entries if new files add edges.
3. **PR 3 — docs/evidence:** runbook update, `T15-stock-deduction-status.md` with real test
   command summaries (backend full suite, scripts, dashboard unit, Android unit/build,
   contracts/boundaries/PII/doc counts), mark this note approved/signed. No Android code
   change expected.

**Done when** (work order): a person with inventory knowledge has approved this note, and
tests cover issue, use, return, reversal and a repeated request with the worked quantities
above, including proof that no hold/ledger reservation is created at verification (T14
unchanged) and that stock is deducted exactly once at release.

---

## 9. Existing tests whose expectations will change deliberately

The work order requires these to be updated to the new approved behaviour, not deleted or
weakened; no test outside this list should be weakened (if one fails and contradicts this
note, stop and report):

| Test (file:location) | Old expectation | New expectation / reason |
|---|---|---|
| `backend/tests/test_mw02_billable_release_gate.py:489-630` `test_parts_release_consumption_linkage_and_return_reference` | Release Q=1 leaves stock unchanged; `used 1` consumes release; two returns (original + direct) both succeed despite Q=1; reversal after proposed `used` succeeds | Release deducts Q=1 once; linked `used` has `stock_prepaid=true` and does not deduct; returns are bounded (one return for Q=1; second refused; used/new condition rules); reversal while proposed consumption exists → 409 (or after approval restores only unconsumed); assert on_hand/balance at each step; add repeated-key replay |
| `backend/tests/test_commercial_slice_c.py:376-490` `test_release_blocked_record_reversal_and_txn_linkage` | Release Q=2 writes no ledger; `used 1` proposed; reverse succeeds with no stock effect; re-release succeeds | Release deducts Q=2 (stock 10→8, ledger `issued` row); proposed `used` stops reversal until decided (409) or is rejected/withdrawn then reverse restores Q−U; assert stock balance/ledger after reverse and re-release (deducts again for the new release; no double count) |
| `backend/tests/test_commercial_quotations.py:386-540` `test_parts_release_gates_chargeable_material` / `test_release_blocked_on_insufficient_stock_and_exception_path` + `_seed_stock_db` helper `:90-108` | `_seed_stock_db` inserts approved ledger row only (balance stale); release leaves stock unchanged | Seed helper via opening-stock path or rebuild balance so release/posted rows reconcile; assert on_hand after successful release; blocked persistence path unchanged (no stock row) |
| `backend/tests/test_g12_commercial.py:216-240` release listing | Release creates no stock movement (asserts only release rows) | Assertion on release rows retained; add/confirm stock deduction/issue row if the test checks stock; same helper seed fix |
| `backend/tests/test_finance_export.py:42-105` `_finance_ready` | Prepared with one release; no stock assertions | Seed/balance remains consistent; finance release rows/status unchanged (no new finance fields required); update only if helper/seed or stock check requires |
| `backend/tests/test_event_contract_payloads.py:185-198` `parts.released` payload | Release works with stock seeded via helper | Event schema unchanged (do not add fields); seeded stock must reconcile; payload validation still passes |
| Dashboard `components/ReleasePanel` / `commercial/quotations/[id]` tests | Reversal hint says it does not edit stock; gate hint says ticket-approver role | Update copy/expectations to T15 reversal restoration and T14 gate; add error-code mapping tests |
| `test_inventory_condition_buckets.py`, `test_inventory_balance_projection.py`, `test_mw15_projection_drift.py` (if affected) | No issue/reversal types existed | Existing tests should remain green; add new-type/bucket/drift cases; any change must preserve existing assertions |

No test is removed, skipped or loosened; `test_mw02` and `test_commercial_slice_c` assertions
that encoded unbounded returns or reversal-with-pending are deliberately replaced with the
stronger T15 invariants and stock assertions.

---

## 10. Open questions for the approver

Each question has a recommendation (the implementation PR will follow the approved choice;
none is coded yet).

1. **Ledger vocabulary (§4.1):** approve two new movement types (`issued` stock-out,
   `issue_reversed` stock-in) plus `stock_prepaid` boolean on `inventory_transactions` and
   `stock_posted_at` on `parts_releases`? Alternatives: one new `issued` type with signed
   quantities (needs check-constraint and sign convention changes; less explicit in reports)
   or encoding consumption-only via a new type instead of a flag (changes existing
   `used`/`replaced` reporting semantics). — **Recommended: two types + `stock_prepaid` +
   `stock_posted_at`.**
2. **Architecture edge (§4.2):** approve adding `commercial -> inventory` to
   `allowed_service_edges` with one public inventory stock-posting function (Option A), or
   extracting a shared low-level stock-ledger module (Option B)? — **Recommended: Option A**
   (single owner of inventory writes; explicit reviewed edge in the same PR).
3. **Release condition and location:** keep the current material default location (no new
   request fields; post at `material.default_location_id`, `"Unassigned"` if none), and which
   condition should `issued` use? — **Recommended:** keep default-location/current check;
   `condition="new"` for issued stock in T15 v1 (or add optional per-line `condition` to
   `ReleaseLineIn` if inventory wants used stock issuable — additive API field).
   Confirm whether release may post to `"Unassigned"` or should refuse materials without an
   active default location.
4. **Availability definition for release:** keep `_on_hand_for_release`'s approved on-hand
   (ignores proposed/holds, as today) or use `available = on_hand − proposed − held` from the
   projection? — **Recommended:** keep approved on-hand for T15 scope (smallest change;
   `verify_stock` and release stay aligned) and record the holds/proposed gap as a follow-up,
   unless inventory requires held stock protection now.
5. **Return policy:** approve the unused (`new`) vs used/collected (`used`) return split in
   §3.2 I5–I6 (unused returns restore quote/release capacity; used returns add stock without
   restoring capacity; total returns ≤ Q; `R_used ≤ U`; linked returns only on approved
   non-reversed releases; inherit issue location/condition) or a simpler rule (all linked
   returns consume capacity and never free quote capacity)? — **Recommended:** condition
   split as specified.
6. **Reversal while movements pending:** refuse reversal while any non-rejected proposed
   consumption/return is linked (`409 RELEASE_HAS_PENDING_MOVEMENTS`) vs allow and compute
   restoration against proposed rows? — **Recommended: refuse until pending movements are
   decided/withdrawn**, so a later approval cannot apply to a reversed release; approval of
   already-approved consumption/returns is allowed before reversal and restoration uses
   approved quantities only.
7. **Legacy releases:** no backfill deduction for pre-T15 approved releases, preserve old
   consumption/reversal behaviour (`stock_posted_at IS NULL`), or backfill issue rows for
   eligible legacy releases? — **Recommended: no backfill** (safer; documented limitation;
   operator adjustments if stock must be corrected). Confirm whether legacy linked returns
   should also be bounded going forward.
8. **Damaged material on issued stock:** `damaged` currently never requires a release and
   deducts stock on approval; if an engineer records `damaged` for material already issued
   under a release, it would deduct a second time. Options: leave out of T15 scope (unchanged;
   document follow-up), or allow/link `damaged` to an issued release and make it prepaid too.
   — **Recommended:** document as a separate follow-up unless inventory wants it in T15; the
   work order's required proofs are issue/use/return/reversal. If included, apply the same
   `stock_prepaid` flag when the movement explicitly references an issued release/issue.
9. **Serialised materials at release:** `PartsRelease`/`ReleaseLineIn` carry no serials and
   the ledger requires a serial for serialised movements. Options: (a) add optional
   `part_serials` list to `ReleaseLineIn` (one `issued` row per serial for serialised items),
   (b) block release for serialised materials with an explicit error until serial capture is
   implemented, or (c) allow one non-serial issue row (breaks `_serial_state_at_location`
   expectations). — **Recommended: (a) add optional serial list / per-unit rows for
   serialised lines** (additive schema), otherwise (b) block; do not silently bypass serial
   tracking.
10. **Role/approval for the issue posting:** approve direct-post `APPROVED` `issued` row by
    `require_parts_release` (`inventory_user`/`system_admin`) in the same request/transaction
    as the release (matching the spec API table and receipt/opening direct-post pattern; no
    second approver), while consumption proposals keep the existing two-person
    `decide_transaction` approval? — **Recommended: yes**; no new role constants.
11. **Dashboard scope for T15:** copy/error mappings/optional fields only, or also add a
    dedicated `inventory/issues` queue page from the G2 target screens? — **Recommended:**
    copy/error/optional fields in T15 PR 2; the new queue page is a separate UI scope decision
    (not required by the T15 work order).

---

## 11. Approval checklist

- [x] §2.3 complete inventory of stock/consumption-for-release calculations accepted
- [x] §3 target rules and invariants I1–I10 accepted (issue once atomically, consumption zero
      stock effect, release capacity, return rules, reversal restoration, quote cap, legacy)
- [x] §4 ledger vocabulary (`issued`, `issue_reversed`, `stock_prepaid`, `stock_posted_at`)
      and migration 0053 plan accepted (§10 Q1)
- [x] §4.2 architecture edge decision accepted (§10 Q2 — commercial -> inventory edge)
- [x] §5 worked quantities accepted as the correctness proof (issue/use/return/reversal/
      repeated request)
- [x] §6 in-flight/legacy handling accepted (no backfill; legacy paths preserved)
- [x] §7–§8 API/contract/migration/test plan and §9 deliberate existing-test updates accepted
- [x] §10 Q3–Q11 decisions recorded (all recommendations approved)
- [x] Person with inventory knowledge sign-off recorded (handoff checklist for T15)

**Approver / date:** User approval of all Q1–Q11 recommendations — 2026-12-28
**Inventory (§3–§6):** Approved (all recommendations) — 2026-12-28
**Product owner (§10 Q3–Q11):** Approved (all recommendations) — 2026-12-28
