# MW-19 — Stock Transfers Between Stores, Vans and Engineer Kits

**Type:** Implementation record + updated transfer workflow · **Date:** 2026-12-20 · **Issue:** MW-19 (Gate 2)  
**Decisions:** DEC-01 (stock-posting roles; direct dispatch/receive operational steps), DEC-04 (paired `transfer_out`/`transfer_in`; transfers never need customer release), DEC-05 (active material/location guards)  
**Depends on:** [MW-01.1 opening stock](mw-01-1-opening-stock.md), [MW-18 supplier receipts](mw-18-supplier-receipts.md), [MW-07 negative-stock override](mw-07-negative-stock-override.md), stock location master/balances  
**Specs:** [MW-19 issue](../../build-brds/delta/materials-inventory-workflow/MW-19_stock_transfers_v1.0.md) · [Master spec](../../build-brds/delta/01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md) (J2, S9, §4/§7) · [Functional workflow guide](../../build-brds/delta/materials-inventory-workflow/mw-functional-wf.md)  
**Tests:** `backend/tests/test_mw19_stock_transfers.py`, `dashboard/lib/transfers.test.ts`, `android/app/src/test/java/com/anitamedical/fieldvisit/data/ServiceContractTest.kt`

---

## 1. Resolved rules and behaviour

| Area | Rule | Result / error |
|---|---|---|
| **Domain model** | New `stock_transfers` (code `TRF-YYYY-XXXXXXXX`, source/destination FKs, status `dispatched | received | cancelled`, reason, cancel_reason, created/dispatched/received/cancelled actor+time) and `stock_transfer_lines` (line_no, material, quantity, unit, condition new/used, `part_serials` JSON, `in_transit_quantity`, `out_transaction_id`, `in_transaction_id`). Ledger rows link via `inventory_transactions.transfer_group_id` (transfer id) and `transfer_line_id`; migration `0034` adds tables/columns/FKs/enum values `transfer_out` + `transfer_in` and extends the signed-quantity check so `transfer_out` may be stored negative. | Schema `0034` |
| **Ledger representation** | Dispatch creates approved `transfer_out` rows at the source: one negative row for a non-serialised line (`-quantity`), or one negative `-1` row per serial for a serialised line; all share `transfer_group_id`/`transfer_line_id`. Line `in_transit_quantity` starts at quantity. Receive creates approved `transfer_in` rows at the destination (positive quantity / `+1` per serial), clears line `in_transit_quantity`, and records `in_transaction_id`. Cancel before receipt creates compensating approved `transfer_in` rows back at the source (condition and serials preserved), clears in-transit, and records `in_transaction_id`. | Ledger rows |
| **Balances / availability** | Dispatch reduces source `on_hand` and condition bucket (`new_quantity` or used bucket) and availability; receive/cancel return increases destination/source `on_hand` and condition bucket. Transfer balance updates use directional condition handling (`signed_condition=True`) so used-condition transfers decrease/increase the used bucket consistently with ledger recompute; `balance_drift` remains empty. Holds remain at source and are included in available. Availability rows expose `incoming_in_transit` / `outgoing_in_transit` (sum of dispatched line `in_transit_quantity`); destinations with only incoming transit get a read-side row. | Availability fields |
| **Source availability check** | Under sorted material row locks + balance row locks, each source material’s total requested quantity is checked against `available = on_hand − proposed − held` at dispatch. Insufficient → `409 TRANSFER_SOURCE_INSUFFICIENT` with the available figure and `allowed_actions: [reduce_quantity, record_opening_stock, adjust_stock]`; no transfer/ledger/balance change. Concurrent dispatches serialize on the material row. | `409 TRANSFER_SOURCE_INSUFFICIENT` |
| **Validation** | Source/destination required, active (`422 LOCATION_INACTIVE` for inactive; 422 field for unknown), distinct (`422` field `destination_location_id`); reason trimmed 10–500; at least one line; active materials only; quantity >0; condition new/used; no duplicate `(material, condition)` line; non-serialised lines cannot carry serials. Serialised lines require a whole-number quantity and exactly one unique serial per unit; each serial must be currently at the source (source serial net >0) and not already in transit (`409 SERIAL_NOT_AT_SOURCE` / `SERIAL_IN_TRANSIT`). | `422` / `409` |
| **Receive / cancel transitions** | Receive is all-lines atomically (no partial receive) and allowed only at `dispatched`; receive after receive → `409 TRANSFER_ALREADY_RECEIVED`; receive after cancel → `409 TRANSFER_ALREADY_CANCELLED`; destination must be active. Cancel requires a non-blank reason (≤500) and is allowed only at `dispatched`; cancel after receive → `409 TRANSFER_ALREADY_RECEIVED`; cancel after cancel → `409 TRANSFER_ALREADY_CANCELLED`. Same or different stock-posting user may dispatch/receive/cancel; all actors/times audited (no four-eyes requirement for operational dispatch/receive). | `200` / `409` |
| **Roles** | Dispatch/receive/cancel require resolved-actor `TRANSFER_ROLES = {inventory_user, system_admin}` (missing workload actor `401 ACTOR_REQUIRED`); list/detail readable by `INVENTORY_ROLES`; reporting-manager/field callers get `403`. | `403` / `401` |
| **Idempotency / audit** | Dispatch, receive and cancel routes require `Idempotency-Key` (scopes `inventory.transfer.dispatch|receive|cancel`); same-key replay returns the stored result (`Idempotent-Replay: true`) without duplicate rows/audits/balances. Audit actions `transfer.dispatched`, `transfer.received`, `transfer.cancelled` on entity `stock_transfer` record actor, status and serialized transfer lines/actors; cancel audit includes `cancel_reason`. | Audit rows |
| **Location deactivation guard** | Deactivating a location with any dispatched transfer line in transit (source or destination) → `409 LOCATION_HAS_TRANSIT`; with on-hand or proposed balance → `409 LOCATION_HAS_STOCK`. Transfer never requires a customer release and has no ticket/centre context. | `409` |
| **Dashboard S9** | `/inventory/transfers` list (gate `INVENTORY_ROLES`, read-only for non-posting roles): status filter, source→destination, line count/qty, in-transit total, dispatched/received/cancelled actors/times, pagination, primary **New transfer**. `/inventory/transfers/new`: source/destination active pickers, scanner/keyboard barcode-or-code line add (qty/condition/serials), per-line source available → after dispatch and destination on-hand → after receipt preview, duplicate/serial validation, reason counter, dispatch summary + native confirmation dialog. `/inventory/transfers/[id]`: status pill, full actor timeline, line table with serials/in-transit/ledger links, **Receive transfer** native confirmation (all lines atomically), **Cancel transfer** with mandatory reason + consequence confirmation, terminal-state guidance. In-transit quantities shown on Inventory, Material detail, Locations availability and S6 stock impact; ledger/report filters and labels include **Transfer out** / **Transfer in**; S6 movement facts link to the transfer. | UI |
| **Navigation** | Nav **Transfers** link and route access for `INVENTORY_ROLES`; Inventory header link. | Role-filtered nav |

## 2. Updated workflow diagrams

### 2.1 Transfer lifecycle (dispatch → receive / cancel)

```mermaid
flowchart TD
    A["/inventory/transfers/new<br/>TRANSFER_ROLES"] --> B["Choose active source + destination<br/>(distinct; kinds stores/van/engineer)"]
    B --> C["Add lines: scan barcode/code or pick material,<br/>qty, condition new/used, serials if serialised"]
    C --> D{"Client validation:<br/>reason 10–500, qty>0, duplicate lines,<br/>one unique serial per unit?"}
    D -->|No| D1["Inline field errors + focus; no request"]
    D -->|Yes| E["Review dispatch summary dialog → confirm"]
    E --> F["POST /v1/inventory/transfers<br/>require_transfer + Idempotency-Key"]
    F --> G{"Server validation:<br/>active/distinct locations, active material,<br/>duplicate lines, serials at source?"}
    G -->|No| G1["422 VALIDATION_FAILED / 409 serial conflict"]
    G -->|Yes| H{"Source available >= requested<br/>per material (on_hand - proposed - held)?"}
    H -->|No| H1["409 TRANSFER_SOURCE_INSUFFICIENT<br/>available figure + resolution actions"]
    H -->|Yes| I{"Replay same key?"}
    I -->|Yes| I1["201 stored StockTransferOut"]
    I -->|No| J["Create transfer status=dispatched<br/>+ transfer_out approved rows at source<br/>+ reduce source on_hand/condition bucket<br/>+ line.in_transit_quantity=qty<br/>+ audit transfer.dispatched"]
    J --> K{"Before receipt?"}
    K -->|Receive all lines| L["POST .../receive<br/>require_transfer + Idempotency-Key"]
    L --> M["Lock transfer; status must be dispatched<br/>+ transfer_in rows at destination<br/>+ increase destination on_hand/bucket<br/>+ clear in-transit + audit transfer.received"]
    K -->|Cancel with reason| N["POST .../cancel<br/>require_transfer + Idempotency-Key"]
    N --> O["Lock transfer; status dispatched<br/>+ compensating transfer_in at source<br/>(condition + serials preserved)<br/>+ restore source stock + audit transfer.cancelled"]
    M --> P["status=received (terminal)"]
    O --> Q["status=cancelled (terminal)"]
```

### 2.2 Dispatch/receive/cancel sequence with locking & idempotency

```mermaid
sequenceDiagram
    autonumber
    participant U as Stores user (inventory_user/system_admin)
    participant API as /v1/inventory/transfers*
    participant ID as idempotency_keys
    participant SVC as inventory transfer service
    participant DB as Database

    U->>API: POST /transfers (lines, reason, key K1)
    API->>API: require_transfer (resolved actor)
    API->>ID: get_replay("inventory.transfer.dispatch", K1, body)
    alt replay K1
        API-->>U: 201 stored transfer (Idempotent-Replay)
    else new
        SVC->>DB: lock materials sorted FOR UPDATE
        SVC->>DB: lock source balances; check available >= requested
        SVC->>DB: check serials at source / not in transit
        SVC->>DB: insert transfer + lines + transfer_out rows<br/>balance delta source + audit transfer.dispatched
        API->>ID: save_result(201)
        API-->>U: 201 dispatched
    end

    U->>API: POST /transfers/{id}/receive (key K2)
    API->>ID: get_replay("inventory.transfer.receive", K2, {transfer_id})
    alt status != dispatched
        API-->>U: 409 TRANSFER_ALREADY_RECEIVED / CANCELLED
    else dispatched
        SVC->>DB: lock transfer; lock materials; insert transfer_in at destination<br/>clear in-transit; mark received; audit transfer.received
        API-->>U: 200 received
    end

    U->>API: POST /transfers/{id}/cancel {reason} (key K3)
    alt already received
        API-->>U: 409 TRANSFER_ALREADY_RECEIVED
    else dispatched
        SVC->>DB: lock transfer; insert compensating transfer_in at source<br/>restore source stock/serials; mark cancelled; audit transfer.cancelled
        API-->>U: 200 cancelled
    end
    Note over API,DB: Concurrent receive/cancel serialize on the transfer row lock; one wins, the other gets terminal conflict.
```

### 2.3 In-transit accounting and availability

```mermaid
flowchart LR
    S["Source: on_hand 10"] --> D["Dispatch transfer qty 5<br/>transfer_out approved -5 at source"]
    D --> S2["Source: on_hand 5, outgoing_in_transit 5<br/>available reduced"]
    D --> T["Transfer line in_transit_quantity 5<br/>ledger rows negative at source"]
    T --> R{"Destination action"}
    R -->|Receive| I["transfer_in +5 at destination<br/>destination on_hand +5, new/used bucket increased<br/>in_transit_quantity 0, incoming_in_transit 0"]
    R -->|Cancel with reason| C["compensating transfer_in +5 at source<br/>source on_hand restored, serials restored<br/>in_transit_quantity 0, status cancelled"]
    T --> V["Availability: destination incoming_in_transit 5<br/>source outgoing_in_transit 5 (read-side row if destination has no balance)"]
```

## 3. Implementation summary

### Backend
- `app/db/models/enums.py` — `InventoryTxnType.TRANSFER_OUT`,
  `TRANSFER_IN`.
- `app/db/models/inventory.py` — `StockTransfer`, `StockTransferLine`,
  `InventoryTransaction.transfer_group_id` / `transfer_line_id`, updated
  signed-quantity check constraint for negative `transfer_out`.
- `migrations/versions/0034_stock_transfers.py` — tables/indexes, ledger links,
  enum/check updates, guarded downgrade while transfers exist.
- `app/api/deps.py` — `TRANSFER_ROLES` + `require_transfer`.
- `app/api_schemas/inventory.py` — `TransferLineCreate`,
  `StockTransferCreate`, `StockTransferCancelRequest`,
  `StockTransferLineOut`, `StockTransferOut`, `StockTransferList`;
  `AvailabilityOut.incoming_in_transit/outgoing_in_transit`;
  `MaterialTxnOut.transfer_group_id/transfer_line_id`.
- `app/services/inventory.py` — transfer create/dispatch, list/get,
  receive, cancel (`create_stock_transfer`, `receive_stock_transfer`,
  `cancel_stock_transfer`, `serialize_transfer`), source availability/serial
  checks under locks, directional used-condition transfer balance updates
  (`_apply_balance_delta(signed_condition=True)` + `_fold_ledger` transfer
  handling), availability transit fields/read-side rows, location deactivation
  guards.
- `app/api/v1/inventory.py` — `POST/GET /v1/inventory/transfers`,
  `GET /v1/inventory/transfers/{transfer_id}`,
  `POST .../receive`, `POST .../cancel` with idempotency scopes and role gates.
- `docs/openapi.json`, `contracts/openapi/*.yaml`,
  `architecture/api_contract_registry.json` (112 paths / 140 operations / 177
  schemas; 133 implemented operations), route matrix (141 routes), table
  ownership (45 tables, 2 new INV tables).

### Dashboard
- `domain/access.ts` + `infrastructure/auth.ts` — `TRANSFER_ROLES`, Transfers
  nav + route access (INVENTORY_ROLES); access tests.
- `domain/types.ts` — `StockTransfer` / `StockTransferLine` / list types;
  availability transit fields; transaction transfer links.
- `lib/transfers.ts` + tests — draft validation, serial parsing, cancel reason
  validation, error mapping.
- `lib/stock-movement.ts`, `lib/inventory-ledger.ts`,
  `app/(app)/inventory/page.tsx`, `app/(app)/reports/page.tsx` — transfer
  movement labels **Transfer out** / **Transfer in**, ledger/report filters.
- `app/(app)/inventory/transfers/page.tsx` — paginated/list with status filter
  and role-aware New transfer.
- `app/(app)/inventory/transfers/new/page.tsx` + `actions.ts` +
  `components/TransferWizard.tsx` — active source/destination pickers, barcode/
  code scan-to-add lines, per-line qty/condition/serials, projected stock
  effects, reason counter, confirmation dialog, dispatch action.
- `app/(app)/inventory/transfers/[id]/page.tsx` + `actions.ts` +
  `components/TransferCancelForm.tsx` — detail timeline/lines/ledger links,
  receive confirmation (all lines), cancel form with reason + consequence
  dialog, success/error banners.
- `app/(app)/inventory/[id]/page.tsx`, material detail, locations, inventory
  page — in-transit display and transfer link; `StatusPill` dispatched tone.
- `infrastructure/dashboard-guards.test.ts` — page/action guard mappings;
  `architecture/boundaries.json` dashboard baseline updated (118 baseline
  exceptions).

### Android
- `AvailabilityOut.incomingInTransit/outgoingInTransit` and
  `MaterialTxnOut.transferGroupId/transferLineId` additive wire fields with
  safe defaults; contract test fixtures updated.

## 4. Verification

- Backend: `backend/tests/test_mw19_stock_transfers.py` — **8 tests**
  covering dispatch/receive source+dest balances, condition buckets,
  availability in/out transit, ledger rows/links, audit, idempotent replay,
  terminal conflicts; source available with proposed hold/outgoing
  (`TRANSFER_SOURCE_INSUFFICIENT` and allowed quantity), used-condition
  transfer bucket/drift; validation/role gates/workload actor; cancel
  restoring source/compensating transfer_in/terminal conflicts/replay;
  serialised dispatch/receive/cancel, missing/extra/duplicate/unknown/in-transit
  serials; location deactivation guard; migration 0034 upgrade/downgrade.
  Full backend suite: **493 passed**.
- Dashboard: **160 tests passed in 20 files**, `npm run typecheck`,
  `npm run lint`, `npm run build` passed.
- Android: `./gradlew :app:testDebugUnitTest` — **BUILD SUCCESSFUL**.
- Contracts/checks: OpenAPI strict (112 paths / 140 operations / 177 schemas),
  API contract registry (12 services, 133 implemented operations), service
  contracts current, contract parity, architecture boundaries, PII scan, route
  authorization matrix (141 routes), table ownership (45 tables), consumer
  contracts, event registry, decision/governance logs, master-data templates,
  script tests (170, registry partition updated to 140), doc counts,
  `git diff --check`.
- Manual scanner/tablet usability tests, browser E2E and full
  `rebuild-inventory-balances --check` CLI run (service drift checked in tests)
  were **not** run in this environment beyond the automated suite.

## 5. Notes and deferred items

- **Draft transfers:** out of MVP scope here; the wizard validates and
  dispatches in one step. Partial receipt is not supported (all lines
  atomically), per spec.
- **Notifications:** optional `transfer_dispatched`/`transfer_received` outbox
  copy was not added; dashboard list/detail exposes status and actors, and
  audit/timeline records both sides. Notification routing/badge continues in
  MW-10/MW-16.
- **Serialised ledger representation:** one ledger row per serial (`quantity
  ±1`, `part_serial` stored) sharing the line id; line `out_transaction_id` /
  `in_transaction_id` point at the first paired row and serials are also on
  the transfer line. Non-serialised lines use one row with signed quantity.
- **Condition bucket semantics:** transfer rows handle used-condition stock
  directionally (unlike gross used/collected flow rows for ticket consumption)
  and `_fold_ledger` mirrors this, keeping `balance_drift` clean.
- **No four-eyes requirement:** dispatch and receive are operational steps; the
  same stock-posting user may do both, with both actors/timestamps recorded.
- **Location deactivation:** blocked with `LOCATION_HAS_TRANSIT` (dispatched
  in-transit lines) or `LOCATION_HAS_STOCK` (on-hand/proposed balance).

## 6. Traceability

DB-14/DB-15/DB-16; FR-023/050; AUD-10; MP-09/WF-09; DEC-01, DEC-04; MW-19
validation steps 1–11.
