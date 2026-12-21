# MW-09 — Lifecycle Guardrails for Material Edits & Deactivation

**Type:** Implementation record + updated edit/deactivation workflow · **Date:** 2026-12-20 · **Issue:** MW-09 (Gate 1)  
**Decisions:** DEC-05 (unit/serialised/deactivation/default-location/inactive guards), DEC-02 (field rights), DEC-09 (decision governance)  
**Depends on:** [MW-04 pricing](mw-04-material-pricing.md), [MW-01.3 read model](mw-01-3-read-model-navigation.md)  
**Specs:** [MW-09 issue](../../build-brds/delta/materials-inventory-workflow/MW-09_lifecycle_guardrails_material_edits_v1.0.md) · [Master spec](../../build-brds/delta/01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md) (J4, S2/S3/S6, §7) · [Functional workflow guide](../../build-brds/delta/materials-inventory-workflow/mw-functional-wf.md)  
**Tests:** `backend/tests/test_mw09_lifecycle_guards.py`, `dashboard/lib/material-lifecycle.test.ts`

---

## 1. Resolved guardrails (DEC-05)

| Guard | Rule | Error / status |
|---|---|---|
| **Unit immutable** | Unit change rejected when any non-rejected ledger row (`approved`/`proposed`) **or** any persisted `inventory_balances` row exists for the material. No `system_admin`/service override. Allowed only before any stock/ledger history. | `409 MATERIAL_UNIT_LOCKED` |
| **Serialised flag locked** | `serialised` change rejected while any `approved`/`proposed` ledger row exists, any balance row has non-zero on-hand/proposed, or any active (unexpired) hold exists. | `409 MATERIAL_SERIALISED_LOCKED` |
| **Deactivation / reactivation blocked** | Changing `active` is rejected when on-hand ≠ 0 at any location (`MATERIAL_HAS_STOCK`), active unexpired holds exist (`MATERIAL_HAS_HOLDS`), or `PROPOSED` movements exist (`MATERIAL_HAS_PENDING_TXNS`). Blocking items are returned in `fields` with location/quantity/id details and `allowed_actions`; order stock → holds → pending. Empty materials deactivate/reactivate freely; history is preserved. | `409` with listed fields |
| **Default location change** | Allowed with the consequence note “Only movements without an explicit location move to the new default; existing located stock stays.” Existing in-transaction `recompute_balances(commit=False)` re-keys only fallback rows; explicit-location stock stays. Audit `material.updated` before/after includes `default_location_id`. | `200` |
| **Free-text default location deprecated** | `default_stock_location` is no longer writable on create/update; non-empty values return `422 LOCATION_ID_REQUIRED` and never auto-create a `StockLocation`. Both `default_location_id` and `default_stock_location` supplied is rejected. `MaterialOut.default_stock_location` remains the derived read-only display code; OpenAPI marks the input property `deprecated: true`. | `422 LOCATION_ID_REQUIRED` |
| **Inactive material approvals** | `decide_transaction` blocks approval for an inactive material (legacy/racing state) with `allowed_actions: [reactivate_material, reject_movement]` and leaves status/audit unchanged. Reject/withdraw remains allowed with the mandatory 10–500 char reason from MW-01.2. New proposals/opening/adjustments already reject inactive materials. | `409 MATERIAL_INACTIVE` |
| **Transactionality / locks** | Guards run in `update_material` under the existing material row lock (`SELECT … FOR UPDATE`) before any mutation; guard failures roll back cleanly and leave the material unchanged. Lock order matches `decide_transaction` (transaction row → material row). | — |

## 2. Updated workflow diagrams

### 2.1 Material edit guard decision (S2)

```mermaid
flowchart TD
    A["PATCH /v1/materials/{id}<br/>require_inventory resolved actor"] --> B["Lock Material row FOR UPDATE"]
    B --> C{"default_stock_location non-empty?"}
    C -->|yes| C1["422 LOCATION_ID_REQUIRED<br/>no location auto-created"]
    C -->|no| D{"unit changed?"}
    D -->|yes| E{"Non-rejected ledger row OR<br/>materialised balance row exists?"}
    E -->|yes| E1["409 MATERIAL_UNIT_LOCKED<br/>no admin/service override"]
    E -->|no| F{"serialised changed?"}
    D -->|no| F
    F -->|yes| G{"Approved/proposed ledger, non-zero/proposed balance<br/>or active hold exists?"}
    G -->|yes| G1["409 MATERIAL_SERIALISED_LOCKED"]
    G -->|no| H{"active toggled?"}
    F -->|no| H
    H -->|yes| I{"Deactivation blockers?<br/>on-hand ≠ 0 · active holds · proposed txns"}
    I -->|stock| I1["409 MATERIAL_HAS_STOCK<br/>blocking locations + quantities"]
    I -->|holds| I2["409 MATERIAL_HAS_HOLDS<br/>blocking holds"]
    I -->|pending| I3["409 MATERIAL_HAS_PENDING_TXNS<br/>blocking movement ids"]
    I -->|none| J["Apply changes in same transaction<br/>default move → recompute_balances(commit=False)<br/>audit material.updated"]
    H -->|no| J
    J --> K["200 MaterialOut"]
```

### 2.2 Deactivate / reactivate confirmation and blockers (S1/S3)

```mermaid
flowchart TD
    A["Material list or detail<br/>Deactivate / Reactivate button"] --> B["Open confirmation dialog<br/>(native modal, focus returns on close)"]
    B --> C["Show consequences:<br/>hidden from pickers/barcode, history preserved, reactivation possible"]
    C --> D{"Known blockers?"}
    D -->|Stock| D1["List qty on hand per location<br/>link to material stock"]
    D -->|Active holds| D2["List active holds<br/>link to Holds"]
    D -->|Pending movements| D3["List proposed movements<br/>link to S6 decision"]
    D1 --> E["Confirm disabled: resolve items first"]
    D2 --> E
    D3 --> E
    D -->|None| F["Confirm → toggleMaterialActiveAction<br/>requireRole INVENTORY_ROLES"]
    E --> G["Backend still authoritative:<br/>409 blocker fields mapped to banner"]
    F --> G
    G -->|allowed| H["active toggled + audit material.updated"]
```

### 2.3 Inactive material decision path (S6)

```mermaid
sequenceDiagram
    autonumber
    participant U as Inventory approver
    participant UI as S6 /inventory/{id}
    participant API as POST /decision
    participant DB as Database

    U->>UI: Approve a proposed movement
    UI->>API: decision=approve (Idempotency-Key)
    API->>DB: Lock transaction row, then material row
    alt material.active = false
        API-->>UI: 409 MATERIAL_INACTIVE<br/>allowed_actions: reactivate_material, reject_movement
        UI->>U: Error banner + Open material link; Reject remains available
    else material active
        API->>DB: self-approval / negative checks → apply balance + audit
        API-->>UI: 200 approved
    end

    U->>UI: Reject/withdraw with reason 10–500
    UI->>API: decision=reject + reason
    API->>DB: Reject allowed even when inactive; audit reason
    API-->>UI: 200 rejected
    U->>UI: Reactivate material (after stock/holds/pending are clear)
    UI->>API: PATCH active=true
    API-->>UI: 200 active → new movements can be proposed
```

### 2.4 Default location move and free-text rejection

```mermaid
flowchart LR
    A["Material edit default location select<br/>active locations only"] --> B["Consequence note:<br/>only movements without explicit location move;<br/>existing located stock stays"]
    B --> C["PATCH default_location_id"]
    C --> D{"Inactive/unknown location?"}
    D -->|yes| D1["422 LOCATION_INACTIVE"]
    D -->|no| E["Update default_location_id<br/>audit material.updated"]
    E --> F["If changed: recompute_balances(commit=False)<br/>fallback rows re-key; explicit rows stay"]
    G["Legacy default_stock_location write"] --> H["422 LOCATION_ID_REQUIRED<br/>no auto-created location"]
```

## 3. Implementation summary

### Backend
- `app/services/inventory.py`:
  - guard helpers `_unit_is_locked`, `_serial_tracking_is_locked`,
    `_active_holds_for_material`, `_guard_material_activation_change`,
    `_raise_location_id_required`;
  - `update_material` runs all guards under the existing `for_update` material row lock before
    mutating; removal of `ensure_location` auto-create; `default_location_id: null` clears the
    default; non-empty legacy `default_stock_location` returns `422 LOCATION_ID_REQUIRED`;
  - `decide_transaction` blocks approval for inactive material (`409 MATERIAL_INACTIVE`) after
    the material lock; reject/withdraw path unchanged.
- `app/api_schemas/inventory.py` — `default_stock_location` input fields marked
  `deprecated: true` in OpenAPI (read-only derived `MaterialOut.default_stock_location` kept).
- `docs/openapi.json`, `contracts/openapi/*.yaml`, `architecture/api_contract_registry.json`
  regenerated for the deprecation metadata (counts unchanged: 100 paths / 126 operations /
  164 schemas; 119 implemented operations).

### Dashboard
- `lib/material-lifecycle.ts` — pure lifecycle helpers: unit/serialised locks, deactivation
  blockers (stock → holds → pending) and stock summary (`onHandTotal`, `pendingCount`,
  `activeHoldCount`, `lastMovementAt`); tests in `lib/material-lifecycle.test.ts`.
- `components/ConfirmActionForm.tsx` — native `<dialog>` confirmation wrapper for server
  action forms (focus handling/restore; pending-disabled submit; blocking-item links;
  disabled confirm while blockers remain). Styled in `app/globals.css`.
- `components/MaterialForm.tsx` — edit locks: unit field disabled with hidden unchanged value
  and inline explanation; serialised checkbox disabled with hidden unchanged value and
  explanation; default-location consequence note in edit mode.
- `app/(app)/inventory/materials/actions.ts` — plain-language mapping for
  `LOCATION_ID_REQUIRED`, `MATERIAL_UNIT_LOCKED`, `MATERIAL_SERIALISED_LOCKED`,
  `MATERIAL_HAS_STOCK`/`HOLDS`/`PENDING_TXNS`, `MATERIAL_INACTIVE`; update failures return to
  the edit page with an error banner; `serialised` accepts the locked hidden value.
- `app/(app)/inventory/materials/page.tsx` — stock summary, blockers from availability +
  active holds + proposed movements; Deactivate/Reactivate and Remove image use confirmation
  dialogs with blocking-item links and disabled confirm when blocked.
- `app/(app)/inventory/materials/[id]/page.tsx` — stock summary strip (on-hand total, pending
  proposals, active holds, last movement), inactive warning banner (“Inactive — not
  selectable for new stock movements”), confirmation dialogs for status change and image
  removal with blocking-item links.
- `app/(app)/inventory/materials/[id]/edit/page.tsx` — loads transactions/balances/holds,
  shows stock summary, passes unit/serialised lock flags, shows error/lifecycle warnings.
- `lib/material-decision.ts` + `app/(app)/inventory/[id]/page.tsx` — maps
  `MATERIAL_INACTIVE` to plain copy and an “Open material” link on the S6 decision error
  banner (reject remains available).

## 4. Coordination with later stories

- **MW-12** (bulk import) reuses the same lifecycle guards and `default_location_id`
  requirement; `default_stock_location` free text is no longer accepted anywhere. Delivered —
  see [mw-12-bulk-import.md](mw-12-bulk-import.md).
- **MW-07** override controls on S6 remain separate; inactive-material blocking happens before
  negative-stock/override evaluation.
- **MW-08** per-location minimums and alerts remain separate; the stock summary/availability
  read model already provides `minimum_level`/status.
- **MW-11/MW-14** audit read viewers must render `material.updated` before/after for
  unit/serialised/default-location/active changes.
- Guard-blocked PATCH attempts write no row and no audit event (as specified); existing
  historical inactive-with-stock rows remain readable and are blocked from reactivation until
  resolved.

## 5. Verification

- Backend: `backend/tests/test_mw09_lifecycle_guards.py` — **4 tests**: unit/serialised locks
  (free change vs proposed/approved stock vs system_admin no override); deactivation blocked
  by stock/hold/pending with field details and failed-PATCH immutability, then allowed after
  resolution; inactive material approval block, reject and reactivate; free-text default
  location rejection with no auto-created locations and legacy update rejection. Existing
  tests updated for the new contract (`test_location_contract.py` legacy rejection,
  `test_material_update.py` and `test_commercial_quotations.py` use `default_location_id`;
  `test_mw03_zero_stock.py` models a legacy inactive-with-stock row directly because API
  deactivation is now blocked while stock exists). Full backend suite: **457 passed**.
- Dashboard: **127 tests passed in 16 files** (new lifecycle helper tests + decision mapping);
  `typecheck`, `lint`, `build` passed.
- Contracts/checks: OpenAPI strict (100 paths / 126 operations / 164 schemas), API contract
  registry (119 implemented operations), service contracts current, contract parity,
  architecture boundaries, PII scan, route authorization matrix (127 routes), script tests
  (170), doc counts.
- Manual/tablet usability and two-session concurrency (PostgreSQL row-lock) tests were **not**
  run in this environment; SQLite exercises the sequential guard paths.
