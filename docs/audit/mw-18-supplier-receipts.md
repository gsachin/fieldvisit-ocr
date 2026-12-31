# MW-18 — Supplier Receipts / GRN with Distinct `received` Movement Type

**Type:** Implementation record + updated supplier receipt workflow · **Date:** 2026-12-20 · **Issue:** MW-18 (Gate 2)  
**Decisions:** DEC-01 (direct-post supplier receipts by inventory_user/system_admin), DEC-04 (movement taxonomy; receipts never need customer release), DEC-05 (active material/location guards)  
**Depends on:** [MW-01.1 opening stock](mw-01-1-opening-stock.md), [MW-04 pricing/valuation](mw-04-material-pricing.md), [MW-02 billable release gate](mw-02-billable-release-gate.md)  
**Specs:** [MW-18 issue](../../build-brds/delta/materials-inventory-workflow/MW-18_supplier_receipts_grn_v1.0.md) · [Master spec](../../build-brds/delta/01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md) (J2, S10, §4/§7) · [Functional workflow guide](../../build-brds/delta/materials-inventory-workflow/mw-functional-wf.md)  
**Tests:** `backend/tests/test_mw18_supplier_receipts.py`, `dashboard/lib/supplier-receipts.test.ts`, `android/app/src/test/java/com/anitamedical/fieldvisit/data/ServiceContractTest.kt`

---

## 1. Resolved rules and behaviour

| Area | Rule | Result / error |
|---|---|---|
| **Distinct movement type** | New `InventoryTxnType.RECEIVED = "received"` (enum migration `0033`). Supplier receipts direct-post an approved ledger row with `ticket_id = NULL`, `centre_id = NULL`, condition `new`, positive quantity, no customer release lookup or ticket context. | `201 MaterialTxnOut` (`transaction_type: "received"`) |
| **Direct-post roles** | `POST /v1/inventory/receipts` uses resolved-actor gate `RECEIPT_ROLES = {inventory_user, system_admin}` (MW-13, no implicit service bypass; missing workload actor `401 ACTOR_REQUIRED`). `GET /v1/inventory/receipts` list is readable by `INVENTORY_ROLES`; field/reporting-manager callers get `403`. | `403 FORBIDDEN` / `401 ACTOR_REQUIRED` |
| **Required references** | `supplier_name` required trimmed (≤120); at least one of `grn_reference` / `invoice_reference` required trimmed (≤80). Blank/whitespace-only returns field validation. `invoice_date` optional date, `grn_line_no` optional (≤40), `reason` optional note (≤500), `part_serial` required for serialised materials; serialised receipts must have `quantity = 1` (one serial per receipt line in MVP; receive each serial as its own receipt). | `422 VALIDATION_FAILED` field `supplier_name` / `grn_reference` / `quantity` / `part_serial` / … |
| **Active master data** | Material must exist and be active (inactive → `422` field `material_id`); location must exist and be active (`422 LOCATION_INACTIVE`); unit always taken from the material master; `condition` is `new` only (`used` rejected by schema). | `422` |
| **Duplicate protection** | Same normalised `supplier_name + (grn_reference or invoice_reference) + material_id + part_serial + grn_line_no` among non-rejected `received` rows → `409 RECEIPT_DUPLICATE` with `allowed_actions: [view_existing_receipt]` and `fields.existing_receipt_id` for the UI link. Check runs under the material row lock; route `Idempotency-Key` replays the original result for the same key without duplicate rows/audit/balance. A distinct `grn_line_no` allows another line on the same GRN. | `409 RECEIPT_DUPLICATE` |
| **Serial protection** | Serialised material requires `part_serial`; a serial already present on a non-rejected `received` row (different supplier/GRN) returns `409 SERIAL_ALREADY_RECEIVED`. Same supplier/GRN/serial returns `RECEIPT_DUPLICATE` first. | `409` |
| **Cost snapshot / valuation** | `received_cost_price_minor` (paise) is accepted only from `COST_ROLES` (`master_data_admin`/`system_admin`); other roles sending a non-null cost get `403 COMMERCIAL_FIELD_FORBIDDEN`; explicit null/inclusion-free posts proceed with `null` snapshot for non-cost roles. Cost roles leaving cost blank snapshot the material `cost_price_minor` (or `null` if unset). Ledger/list/detail responses expose the cost only to `COST_ROLES` (masked `null` otherwise); valuation uses the latest snapshot at the location with standard-cost fallback. | `201` / `403` |
| **Stock ledger/balance** | Direct-post adds `approved = quantity`, `condition = new`: balance `on_hand` and `new_quantity` increase, `proposed_signed` unchanged. Audit `inventory.received` records actor, supplier/GRN/invoice/date/line, serial, quantity, location, cost snapshot and stock before/after (`balance_after`). No customer release check. Opening stock at the location is blocked after a receipt (`OPENING_STOCK_ALREADY_POSTED`). | `201` + audit |
| **Read models/reports** | `MaterialTxnOut` adds `supplier_name`, `grn_reference`, `invoice_reference`, `invoice_date`, `grn_line_no`, `received_cost_price_minor` (masked). `GET /v1/inventory/receipts` is paginated/filterable by supplier/material/date; `GET /v1/inventory/transactions?transaction_type=received` and material report filters accept `received`, distinct from `returned`/`opening`/`adjustment`. Dashboard labels show **Supplier receipt** vs **Field return**. | Distinct labels |
| **Dashboard S10** | `/inventory/receipts` (gate `INVENTORY_ROLES` for read; record controls/action require `RECEIPT_ROLES`): scanner/search material picker (barcode lookup auto-selects active material), active location picker, supplier/GRN/invoice/date/line/serial/note/cost fields (cost visible only `COST_ROLES`), stock impact preview (current → projected), inline validation, server error mapping (`RECEIPT_DUPLICATE` link to existing receipt, serial/role/validation copy), **Save receipt** and **Save & add another** (preserves supplier/GRN/invoice/location, clears material/qty; search input and quantity autofocus for rapid entry), paginated receipt list with supplier/material/date filters, success banner with new balance. S6 shows receipt facts, cost for authorized roles, and a “Supplier receipt recorded” banner with balance and links. | UI |
| **Navigation** | Nav **Receipts** link and route access entry for `INVENTORY_ROLES`; Inventory header link to receipts. | Role-filtered nav |

## 2. Updated workflow diagrams

### 2.1 Direct-post supplier receipt (S10 → ledger/balance/audit)

```mermaid
flowchart TD
    A["/inventory/receipts (INVENTORY_ROLES)<br/>canRecord = RECEIPT_ROLES"] --> B["Scan/search material<br/>(active only; barcode auto-select)"]
    B --> C["Supplier receipt form:<br/>active location, qty, supplier, GRN/invoice,<br/>date/line/serial/note, cost (COST_ROLES only)"]
    C --> D{"Client validation:<br/>supplier + GRN/invoice, qty > 0,<br/>serial if serialised, serialised qty = 1, cost paise?"}
    D -->|No| D1["Inline field errors + focus<br/>no request"]
    D -->|Yes| E["createSupplierReceiptAction<br/>requireRole(RECEIPT_ROLES)"]
    E --> F["POST /v1/inventory/receipts<br/>require_receipt resolved actor + Idempotency-Key"]
    F --> G{"Schema valid?<br/>condition=new, qty>0,<br/>lengths/date/cost>=0"}
    G -->|No| G1["422 VALIDATION_FAILED"]
    G -->|Yes| H{"Replay same idempotency key?"}
    H -->|Yes| H1["201 stored result<br/>Idempotent-Replay: true"]
    H -->|No| I["Lock material row; active material +<br/>active location checks; serialised qty = 1; serial required?"]
    I --> J{"Duplicate supplier+ref+material+<br/>serial+line among non-rejected received?"}
    J -->|Yes| J1["409 RECEIPT_DUPLICATE<br/>existing_receipt_id field"]
    J -->|No| K{"Serial already received<br/>(other supplier/ref)?"}
    K -->|Yes| K1["409 SERIAL_ALREADY_RECEIVED"]
    K -->|No| L["Cost snapshot: explicit (COST_ROLES) or<br/>material standard cost (COST_ROLES blank) or null"]
    L --> M["Insert APPROVED received row<br/>+ apply_balance_delta approved qty / new_quantity<br/>+ audit inventory.received"]
    M --> N["201 MaterialTxnOut<br/>redirect S6 ?received=1 or<br/>Save & add another back to S10"]
```

### 2.2 Duplicate / idempotency and serial protection

```mermaid
sequenceDiagram
    autonumber
    participant U as Stores user
    participant UI as SupplierReceiptForm
    participant API as POST /v1/inventory/receipts
    participant ID as idempotency_keys
    participant DB as Database

    U->>UI: Scan material, enter supplier/GRN/qty, Save & add another
    UI->>API: payload + Idempotency-Key K1
    API->>ID: get_replay("inventory.supplier_receipt", K1, body)
    alt K1 replay
        API-->>UI: 201 original MaterialTxnOut (Idempotent-Replay)
    else new key
        API->>DB: lock material row
        API->>DB: duplicate identity check (supplier/ref/material/serial/line)
        alt duplicate
            API-->>UI: 409 RECEIPT_DUPLICATE + existing_receipt_id
            UI->>U: Error banner + View existing receipt link
        else not duplicate
            API->>DB: check received serial duplicate
            alt duplicate serial
                API-->>UI: 409 SERIAL_ALREADY_RECEIVED
            else ok
                API->>DB: approved received row + balance delta + audit
                API->>ID: save_result(201, result)
                API-->>UI: 201
                UI->>U: Redirect S10?saved=1&saved_id=... (supplier/GRN/location kept)
            end
        end
    end
```

### 2.3 Received vs returned/opening/adjustment in the ledger

```mermaid
flowchart LR
    R["received<br/>supplier purchase/GRN"] --> R1["Direct-post APPROVED<br/>new_quantity + on_hand<br/>supplier/GRN/invoice fields"]
    F["returned<br/>field/van return"] --> F1["Proposed → inventory approval<br/>ticket/engineer context"]
    O["opening<br/>first load"] --> O1["Direct-post once<br/>blocks after receipt"]
    A["adjustment"] --> A1["Proposed → second approver<br/>correction/valuation"]
    R1 --> L["Ledger / report / list<br/>label: Supplier receipt"]
    F1 --> L2["label: Field return"]
    O1 --> L3["label: Opening stock"]
    A1 --> L4["label: Adjustment"]
```

## 3. Implementation summary

### Backend
- `app/db/models/enums.py` — `InventoryTxnType.RECEIVED`.
- `app/db/models/inventory.py` — `supplier_name`, `grn_reference`,
  `invoice_reference`, `invoice_date`, `grn_line_no` columns and
  `ix_inventory_txn_supplier_grn` / `ix_inventory_txn_material_created`
  indexes; existing `received_cost_price_minor` used as cost snapshot.
- `migrations/versions/0033_supplier_receipts_grn.py` — enum check update
  (adds `received`), nullable reference columns/indexes, guarded downgrade
  (blocked while received rows exist; restores old enum values).
- `app/api/deps.py` — `RECEIPT_ROLES` + `require_receipt`.
- `app/api_schemas/inventory.py` — `SupplierReceiptCreate`; `MaterialTxnOut`
  additive receipt fields.
- `app/services/inventory.py` — `create_supplier_receipt` (validation,
  duplicate/serial guards under material lock, cost snapshot role rules,
  balance delta, `inventory.received` audit), `serialize_transaction`
  `include_cost` masking + receipt fields, `list_transactions` supplier filter
  and include-cost, `list_ticket_materials` include-cost.
- `app/api/v1/inventory.py` — `POST /v1/inventory/receipts`
  (`require_receipt`, commercial-field guard, idempotency
  `inventory.supplier_receipt`), `GET /v1/inventory/receipts`
  (`require_inventory`, filters supplier/material/date, cursor); cost masking
  applied to opening/adjustment/list/detail/decision responses.
- `app/api/v1/tickets.py` — cost masking on ticket material list/add responses.
- `docs/openapi.json`, `contracts/openapi/*.yaml`,
  `architecture/api_contract_registry.json` (108 paths / 135 operations / 171
  schemas; 128 implemented operations), route matrix (+2 routes, 136 total).

### Dashboard
- `domain/access.ts` + `infrastructure/auth.ts` — `RECEIPT_ROLES`, Receipts nav
  link + `/inventory/receipts` route access (INVENTORY_ROLES); access tests.
- `domain/types.ts` — `MaterialTransaction` receipt fields.
- `lib/supplier-receipts.ts` + tests — receipt validation, error mapping
  (`RECEIPT_DUPLICATE` existing receipt id, serial/role/validation copy).
- `lib/stock-movement.ts`, `lib/inventory-ledger.ts`, `app/(app)/inventory/page.tsx`,
  `app/(app)/reports/page.tsx` — `received` label **Supplier receipt**,
  **Field return** label for returned, ledger/report filters and display.
- `components/SupplierReceiptForm.tsx` — controlled S10 form with inline
  validation/focus, active material/location, supplier/GRN/invoice/date/line,
  serial for serialised material, cost role field, note, stock-impact preview,
  pending-disabled Save / Save & add another, duplicate link, persistent
  idempotency key per form.
- `app/(app)/inventory/receipts/page.tsx` + `actions.ts` — S10 scanner/search
  material picker, read-only list for non-receipt inventory roles, paginated
  filtered receipt list, saved receipt balance banner, create action repeating
  `requireRole(RECEIPT_ROLES)`.
- `app/(app)/inventory/[id]/page.tsx` — S6 receipt banner with new balance,
  receipt facts and cost display (masked by API for non-cost roles).
- `infrastructure/dashboard-guards.test.ts` — receipts page/action guard
  coverage; `architecture/boundaries.json` dashboard baseline updated.

### Android
- `MaterialTxnOut` additive `supplierName`, `grnReference`,
  `invoiceReference`, `invoiceDate`, `grnLineNo`,
  `receivedCostPriceMinor` with safe defaults; contract test fixture updated.

## 4. Verification

- Backend: `backend/tests/test_mw18_supplier_receipts.py` — **5 tests**
  covering direct-post receipt balance/new_quantity/ledger/list/audit/no
  customer release, opening blocked after receipt, cost role gate + explicit/
  standard-cost snapshot + valuation masking, validation (supplier/ref/qty/
  condition/cost/invoice-only/inactive material/location), role gates incl.
  workload actor and missing actor, duplicate receipt + idempotent replay +
  distinct GRN line + invoice duplicate, serialised serial required/duplicate
  conflict, migration 0033 upgrade/downgrade. Full backend suite:
  **485 passed**.
- Dashboard: **148 tests passed in 19 files**, `npm run typecheck`,
  `npm run lint`, `npm run build` passed.
- Android: `./gradlew :app:testDebugUnitTest` — **BUILD SUCCESSFUL**.
- Contracts/checks: OpenAPI strict (108 paths / 135 operations / 171 schemas),
  API contract registry (12 services, 128 implemented operations), service
  contracts current, contract parity, architecture boundaries, PII scan, route
  authorization matrix (136 routes), table ownership, consumer contracts,
  event registry, decision/governance logs, master-data templates, script
  tests (170, registry partition updated to 135), doc counts,
  `git diff --check`.
- Manual scanner/tablet usability tests (≤90s first line / ≤30s add-another,
  keyboard-only flow, axe) and browser E2E were **not** run in this
  environment.

## 5. Notes and deferred items

- **Serialised receipts (MVP):** one serial per receipt line; multi-serial
  bulk entry remains post-MVP (repeat receipt with distinct serial/line or use
  future import/cycle workflows). Duplicate serial guard is service-level
  under the material row lock; existing serialised stock rules still apply.
- **Duplicate protection:** duplicate identity is enforced in the service
  under the material row lock (plus idempotency replay); a DB partial unique
  index for nullable serial/line combinations is not added in this migration
  because SQL NULL distinctness/expression indexes differ across SQLite and
  PostgreSQL test paths. The migration adds lookup indexes.
- **Received used stock:** condition `new` only; used/refurbished supplier
  stock remains an adjustment with reason until a future policy extension.
- **No receipt-specific SMS template:** direct-post receipt records audit +
  ticket/ledger visibility only; no customer-facing notification is specified.
- **Reports/ledger distinction:** `received` is a first-class enum/filter value
  in backend reports/exports and dashboard ledger/reports; historical
  `returned` rows remain unchanged.
- **Transfers (`MW-19`):** delivered in [mw-19-stock-transfers.md](mw-19-stock-transfers.md)
  (paired `transfer_out`/`transfer_in`, in-transit availability, receive/cancel).
  Cycle counts (`MW-20`) remains the next Gate 4 story.

## 6. Traceability

DB-14/DB-15/DB-16; FR-023/050; AUD-10; MP-09/WF-09; DEC-01, DEC-04; defect #13
gate corrected by MW-02; MW-18 validation steps 1–11.
