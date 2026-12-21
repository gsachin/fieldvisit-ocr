# MW-01.1 — Opening Stock API + S5 UI

**Type:** Implementation record + updated stock-entry workflow · **Date:** 2026-12-20 · **Issue:** MW-01.1 (Gate 1)  
**Decisions:** DEC-01 (direct-post opening), DEC-02 (field rights), DEC-04 (movement taxonomy), DEC-10 (UX/test standard)  
**Extends to:** [MW-01.2 adjustments](mw-01-2-adjustments.md) — the S5 route/form now records opening stock **or** adjustment (increase/decrease) via a shared stock-movement form; the opening-stock endpoint and direct-post rules below are unchanged.  
**Tests:** `backend/tests/test_mw01_opening_stock.py`; dashboard S5 validation is now in `dashboard/lib/stock-movement.test.ts` (formerly `opening-stock.test.ts`)

---

## 1. Resolved opening-stock behaviour

- New ledger type `opening` (`InventoryTxnType.OPENING`) added by migration `0029`; existing
  `inventory_txn_type` check constraint is replaced and downgrade is guarded while opening rows exist.
- Direct-post by `inventory_user` or `system_admin` (`OPENING_STOCK_ROLES`); a `master_data_admin`
  needs one of those roles as well (DEC-01). Other roles get `403 FORBIDDEN`; service/workload callers
  still resolve the acting user (MW-13) and cannot bypass the role check.
- Endpoint `POST /v1/inventory/opening-stock` (`201 MaterialTxnOut`):
  - `material_id` (active material), `location_id` (active stock location), `quantity > 0` (≤ 1,000,000),
    `condition` (`new` default | `used`), `reason` 10–500 trimmed chars, optional `part_serial`
    (required for serialised materials — single-line opening, MW-01.4), optional
    `received_cost_price_minor` (COST_ROLES only), optional preview snapshot
    `expected_on_hand` / `expected_proposed` / `expected_held`.
  - **Once per material/location:** blocked with `409 OPENING_STOCK_ALREADY_POSTED` when any approved
    ledger movement already exists at that location (including a prior opening). Another location for
    the same material is still eligible.
  - **Stale preview:** when expected figures are supplied and differ from the locked current
    on-hand/proposed/held figures, blocked with `409 STOCK_CHANGED` (field messages carry the current
    values) and nothing is posted.
  - **Atomic post:** material row locked; approved `opening` row inserted and `inventory_balances`
    updated (`on_hand`, `new_quantity`/`used_quantity`, `last_activity_at`) in the same transaction.
    Opening is an increase only, so it cannot create a negative balance.
  - **Idempotency:** `Idempotency-Key` required; replay returns the stored `201` result with
    `Idempotent-Replay: true` and writes no second row/balance change.
  - **Audit:** `inventory.opening` records actor, reason, `transaction_type: opening`, optional
    `received_cost_price_minor`, before stock figures and `balance_after`.
- `MaterialTxnCreate` (ticket path) now accepts only `used|damaged|returned|replaced|adjustment`;
  opening cannot be proposed through a ticket.
- `GET /v1/materials?q=` searches code, name, barcode (formatted or canonical) and part number, and
  filters active materials by default for the S5 picker/scanner.

## 2. Updated workflow diagrams

### 2.1 S5 opening-stock end-to-end flow

```mermaid
flowchart TD
    A["Entry points:<br/>Inventory Record stock movement<br/>Materials Record stock<br/>Material detail Record opening stock / zero-stock CTA"] --> B["GET /inventory/new?material_id=&location_id="]
    B --> C{requireRole INVENTORY_ROLES}
    C -->|no| Z[/no-access/]
    C -->|yes| D{hasRole OPENING_STOCK_ROLES?}
    D -->|no| R[Role explanation panel<br/>no form]
    D -->|yes| E["Material search/scan<br/>active only (code/name/barcode/part)"]
    E --> F[Select material]
    F --> G["OpeningStockForm<br/>location · quantity · condition · reason presets/text<br/>serial (if serialised) · optional cost (COST_ROLES)"]
    G --> H["Impact preview from availability snapshot<br/>on hand / proposed / held / available → projected<br/>as of time · Refresh preview"]
    H --> I["Submit → validateOpeningStock"]
    I -->|errors| J["Inline field errors, focus first invalid<br/>no request sent"]
    J --> G
    I -->|valid| K["createOpeningStockAction<br/>requireRole OPENING_STOCK_ROLES"]
    K --> L["POST /v1/inventory/opening-stock<br/>Idempotency-Key + expected snapshot"]
    L --> M{201?}
    M -->|409 STOCK_CHANGED| N["Error banner · router.refresh()<br/>updated preview, entered values kept"]
    N --> I
    M -->|409 OPENING_STOCK_ALREADY_POSTED| O["Banner + View material stock link"]
    M -->|other error| P[Plain-language error banner]
    M -->|201| Q["Redirect /inventory/{id}?opened=1"]
    Q --> S["Result panel: Opening stock recorded — qty unit at location<br/>new balance summary · View in inventory · Record another · View material"]
```

### 2.2 Backend posting decision

```mermaid
flowchart TD
    A["POST /v1/inventory/opening-stock<br/>require_opening_stock (resolved actor)"] --> B{roles include inventory_user or system_admin?}
    B -->|no| C[403 FORBIDDEN]
    B -->|yes| D{received_cost_price_minor supplied by non-COST_ROLES?}
    D -->|yes| E[403 COMMERCIAL_FIELD_FORBIDDEN]
    D -->|no| F["Idempotency-Key claim/get_replay<br/>scope inventory.opening_stock"]
    F -->|replay| G[Return saved 201 response]
    F -->|new| H[Lock Material row FOR UPDATE]
    H --> I{Material active? Location exists and active?}
    I -->|no| J[422 validation / LOCATION_INACTIVE]
    I -->|yes| K{Serialised material without part_serial?}
    K -->|yes| L[422 part_serial]
    K -->|no| M["Compute current on_hand/proposed/held/available<br/>at location"]
    M --> N{expected snapshot supplied and equals current?}
    N -->|mismatch| O[409 STOCK_CHANGED<br/>current figures in field messages]
    N -->|match or omitted| P{Any approved ledger movement for material at location?}
    P -->|yes| Q[409 OPENING_STOCK_ALREADY_POSTED]
    P -->|no| R["Insert APPROVED opening row<br/>+ apply balance delta in same tx"]
    R --> S["Audit inventory.opening<br/>before + after + balance_after"]
    S --> T[Commit + save idempotent result 201]
```

### 2.3 Opening stock sequence

```mermaid
sequenceDiagram
    autonumber
    participant U as Inventory user / System admin
    participant UI as OpeningStockForm (client)
    participant A as createOpeningStockAction
    participant API as POST /v1/inventory/opening-stock
    participant DB as Database

    U->>UI: Choose material + location, enter qty/reason
    UI->>UI: Preview from availability snapshot (as of time)
    U->>UI: Submit
    UI->>UI: validateOpeningStock (qty, reason 10–500, serial, cost)
    alt inline validation fails
        UI-->>U: Field errors; no request
    else valid
        UI->>A: FormData (+ stable idempotencyKey + expected figures)
        A->>A: requireRole(OPENING_STOCK_ROLES); re-validate
        A->>API: POST opening-stock + Idempotency-Key
        API->>DB: replay check -> lock material -> stale check -> eligibility check
        alt stale
            API-->>A: 409 STOCK_CHANGED (+ current figures)
            A-->>UI: state.code = STOCK_CHANGED
            UI->>UI: router.refresh() -> new availability snapshot, inputs kept
        else already posted
            API-->>A: 409 OPENING_STOCK_ALREADY_POSTED
            A-->>UI: error banner + View material stock link
        else accepted
            API->>DB: opening ledger row + balance delta + audit
            API-->>A: 201 MaterialTxnOut (approved, opening)
            A->>A: revalidatePath inventory/material/location
            A-->>UI: redirect /inventory/{id}?opened=1
            UI->>U: Success panel + new balance + next links
        end
    end
```

### 2.4 Opening eligibility state

```mermaid
stateDiagram-v2
    [*] --> Eligible: no approved movement for material at location
    Eligible --> OpeningPosted: POST opening-stock (direct post)
    OpeningPosted --> Blocked: repeat opening → OPENING_STOCK_ALREADY_POSTED
    Eligible --> Blocked: approved non-opening movement at location
    Blocked --> [*]
    note right of Blocked
      Use adjustment (MW-01.2) or
      supplier receipt (MW-18)
    end note
```

## 3. Implementation summary

### Backend
- `db/models/enums.py` — `InventoryTxnType.OPENING`; migration `0029_inventory_txn_opening_type.py`
  updates the enum check constraint and guards downgrade while opening rows exist.
- `api/deps.py` — `OPENING_STOCK_ROLES = {inventory_user, system_admin}` and
  `require_opening_stock` dependency (actor-aware, MW-13).
- `api_schemas/inventory.py` — `OpeningStockCreate` (reason ≥ 10 trimmed chars, positive quantity,
  condition, optional serial/cost/expected snapshot); `MaterialTxnCreate.transaction_type` narrowed to
  ticket movement types so `opening` cannot be submitted through tickets.
- `services/inventory.py` — `stock_state_at_location` (balance/ledger fallback + active holds),
  `create_opening_stock` (lock, stale check, once-per-location guard, direct-post row + balance delta +
  audit); `COMMERCIAL_FIELDS` includes `received_cost_price_minor` so only `COST_ROLES` may set the
  cost snapshot; material list search includes barcode/part number and canonical barcode match.
- `api/v1/inventory.py` — `POST /v1/inventory/opening-stock` with idempotent replay and plain error
  contracts (`STOCK_CHANGED`, `OPENING_STOCK_ALREADY_POSTED`); transaction-type filter message lists
  `opening`.
- `architecture/route_authorization_matrix.json` — new route classified (`require_roles`:
  `inventory_user`, `system_admin`); `architecture/api_contract_registry.json` assigns the operation to
  INV; OpenAPI/service contracts regenerated.

### Dashboard
- `domain/access.ts` / `infrastructure/auth.ts` — `OPENING_STOCK_ROLES`.
- `lib/stock-movement.ts` (originally `lib/opening-stock.ts`) — exact quantity/reason/serial/cost
  validation and action state types; extended in MW-01.2 with adjustment validation/helpers.
- `app/(app)/inventory/new/page.tsx` — S5 route: active material search/scan (barcode fallback),
  selected-material summary, active location list, availability snapshot loaded server-side;
  now open to `INVENTORY_ROLES` with opening option role-gated (MW-01.2).
- `components/StockMovementForm.tsx` (originally `components/OpeningStockForm.tsx`) — client
  form; opening stock path keeps the grouped fields, condition, single serial for serialised
  parts, COST_ROLES-only cost snapshot field, reason preset chips + 10–500 char counter,
  impact preview (`on hand / proposed / held / available → projected`), “as of” time with
  **Refresh preview** (`router.refresh()`), stale-preview refresh, disabled submit while
  pending, stable idempotency key per form mount. MW-01.2 adds the movement-kind selector
  and adjustment increase/decrease path.
- `app/(app)/inventory/new/actions.ts` — `createOpeningStockAction` repeats
  `requireRole(OPENING_STOCK_ROLES)`, omits cost for non-COST roles, forwards expected
  figures, maps errors to plain language; MW-01.2 adds `createAdjustmentAction`
  (`requireRole(INVENTORY_ROLES)`).
- Entry points: **Record stock movement** on `/inventory`, **Record stock** row action on Materials
  list (active materials), **Record opening stock** header/zero-stock CTA on Material detail (active).
- Result panel on `/inventory/[id]?opened=1`: “Opening stock recorded — qty unit at location”, new
  balance summary from availability, links View in inventory / Record another / View material.
- Ledger filter and Reports materials filter include `opening`; transaction detail shows
  human-readable movement labels. `/inventory/new` page/action guard added to dashboard guard tests.

## 4. Verification

- Backend: `tests/test_mw01_opening_stock.py` — **6 tests**: direct-post balance/audit/ledger/replay;
  role + inactive/material/location/reason/quantity/serial validation; stale preview +
  prior-movement guard; COST_ROLES cost snapshot/valuation; ticket endpoint rejection; migration 0029
  enum + downgrade guard. Full suite: **446 passed**.
- Dashboard: **114 tests passed** (13 files, including 5 opening-stock helper tests and guard-map
  coverage for `/inventory/new`), `typecheck`, `lint`, `build` passed.
- Contracts/repo: OpenAPI strict (98 paths / 124 operations / 162 schemas), API contract registry
  (117 implemented operations), service contracts, contract parity, architecture boundaries, PII
  scan, route authorization matrix (125 routes), script tests (170), doc counts.
- Manual tablet/scanner/task usability test (≤90s median / ≤8 interactions, ≥4/5 unaided) was **not
  run** in this environment.

## 5. Deferred / next stories

- **MW-01.2** (delivered — see [mw-01-2-adjustments.md](mw-01-2-adjustments.md)): adjustment
  increase/decrease via the same S5 form; proposed status, second-person approval,
  self-approval block, reject reasons, stock-impact card on S6.
- **MW-01.3** (delivered — see [mw-01-3-read-model-navigation.md](mw-01-3-read-model-navigation.md)):
  pending-summary link/badge and read-model/navigation completion (accessibility of zero rows
  and paginated stock list).
- **MW-01.4**: evidence/slip upload and multi-line serialised opening entries.
- **MW-02**: commercial release gate applies only to billable `used`/`replaced` ticket consumption;
  opening stock never requires a release and is already outside the ticket gate.
