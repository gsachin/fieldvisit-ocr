# MW-01.3 — Read Model + Navigation Completion

**Type:** Implementation record + updated read-model/navigation workflow · **Date:** 2026-12-20 · **Issue:** MW-01.3 (Gate 1)  
**Decisions:** DEC-01/DEC-04 (movement taxonomy), DEC-08 (server-count pending badge — endpoint/badge slice delivered here; routing/SLA remain MW-10), DEC-10 (UX)  
**Depends on:** [MW-03 zero-stock read model](mw-03-zero-stock-read-model.md), [MW-01.1 opening stock](mw-01-1-opening-stock.md), [MW-01.2 adjustments](mw-01-2-adjustments.md)  
**Specs:** [MW-01 issue](../../build-brds/delta/materials-inventory-workflow/MW-01_opening_stock_receipt_adjustment_workflow_v1.0.md) · [Master spec](../../build-brds/delta/01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md) (S4/S6, J2/J6) · [MW-03](../../build-brds/delta/materials-inventory-workflow/MW-03_zero_stock_visibility_new_material_v1.0.md) · [MW-10](../../build-brds/delta/materials-inventory-workflow/MW-10_approval_notifications_dashboard_signal_v1.0.md) · [Functional workflow guide](../../build-brds/delta/materials-inventory-workflow/mw-functional-wf.md)  
**Tests:** `backend/tests/test_mw01_3_read_model_nav.py`, `dashboard/lib/inventory-stock.test.ts`, `dashboard/lib/stock-movement.test.ts`

---

## 1. Resolved behaviour

- **Zero-stock read model continuity:** a newly created active material with an active default
  location is visible as a zero row from `GET /v1/inventory/availability` and
  `GET /v1/inventory/balances` without writing `inventory_balances`. The first opening stock
  (direct-post) or proposed adjustment replaces the read-side zero row with the single
  materialised row for that `(material, location)`; no duplicate row is produced and
  availability/balances agree before and after approval.
- **Unassigned materials:** active materials without a default location keep the
  `balances`-only “No default location” summary (Set default location link) and are not given
  a NULL-location availability row.
- **Server-counted pending summary:** `GET /v1/inventory/pending-summary` returns
  `{pending_count, oldest_age_minutes}` counted in SQL over `PROPOSED` inventory transactions
  (never capped by the list page size). Gate: `INVENTORY_ROLES` via MW-13 resolved actor; a
  missing actor fails closed (`401 ACTOR_REQUIRED`), non-inventory roles get `403 FORBIDDEN`.
- **Dashboard navigation/summary:**
  - Inventory header shows the server count and oldest age as a link to the pending panel
    (`#pending-approvals`), plus Materials / Locations / Holds links and the primary
    **Record stock movement** action.
  - Sidebar **Inventory** shows a count badge (`99+` cap) for inventory roles only, fetched
    server-side in the app layout; failures hide the badge without breaking the page.
  - Pending approvals table uses cursor pagination (`pending_cursor`, 50 per page), flags
    rows older than 24h, and renders signed movements with direction
    (“Adjustment decrease 2 pcs”, “Opening stock 10 pcs”).
- **Stock on hand (S4):** `/inventory` renders the availability read model with zero-stock
  rows, status pills (including “No stock recorded” for read-side zero rows),
  location/view filters (`stock_location`, `stock_view` allow-list), cursor pagination
  (`stock_cursor`, 50 per page), zero-row entry actions (Record opening stock for opening
  roles / Adjust stock otherwise), and separate “No default location” rows from balances.
- **Ledger/list updates:** ledger movement cells/options distinguish `opening` and signed
  `adjustment` directions; ticket material rows use the same movement labels; cursor paging
  preserves the active filters across panels.
- **Pricing/GST/cost:** the new `pending-summary` response carries no pricing fields; all
  existing MW-05 masking rules remain in effect.

## 2. Updated workflow diagrams

### 2.1 Zero-stock read model before and after the first movement

```mermaid
flowchart TD
    A["Create active material<br/>(default_location_id set)"] --> B["No inventory_balances row written"]
    B --> C["GET /v1/inventory/availability"]
    B --> D["GET /v1/inventory/balances"]
    C --> E["Read-side zero row at active default location<br/>on_hand 0 · proposed 0 · held 0 · available 0<br/>stock_status out_of_stock"]
    D --> F["Zero row at default location OR<br/>Unassigned summary when no default location"]
    E --> G{"First movement"}
    F --> G
    G -->|Opening stock direct-post| H["Approved opening row + single balance row<br/>on_hand 10 · no duplicate availability row"]
    G -->|Adjustment proposed| I["PROPOSED adjustment row + proposed_signed delta<br/>same single balance row · on_hand unchanged"]
    I --> J["Approve by different INVENTORY_ROLES user<br/>same single row: on_hand 8 · proposed 0"]
    H --> K["Inventory stock table reads availability<br/>one row per material + location"]
    J --> K
    K --> L["Unassigned materials with no default location<br/>shown from balances with Set default location link"]
```

### 2.2 Pending summary, header link and sidebar badge

```mermaid
sequenceDiagram
    autonumber
    participant S as Signed-in inventory user
    participant L as App layout / Sidebar
    participant P as /inventory page
    participant API as INV API
    participant DB as Database

    S->>L: Navigate to any dashboard page
    L->>L: requireSession() + hasRole(INVENTORY_ROLES)?
    alt inventory role
        L->>API: GET /v1/inventory/pending-summary (actor phone)
        API->>API: require_inventory (MW-13 resolved actor)
        API->>DB: count/oldest PROPOSED inventory_transactions (SQL)
        DB-->>API: pending_count, oldest created_at
        API-->>L: {pending_count, oldest_age_minutes}
        L-->>S: Sidebar Inventory badge (99+ cap)
    else non-inventory role or summary error
        L-->>S: No badge; navigation still renders
    end

    S->>P: Open /inventory (or click pending link)
    P->>API: pending-summary + proposed transactions (limit 50, cursor)
    P-->>S: Header “N pending · oldest Xh → #pending-approvals”<br/>Paginated pending table + age highlight (>24h)
    S->>P: Click a pending row
    P->>S: /inventory/{id} S6 stock impact + decision
```

### 2.3 Inventory stock-on-hand read model controls

```mermaid
flowchart LR
    A["/inventory?stock_location=&stock_view=&stock_cursor="] --> B["parseStockFilters<br/>allow-list UUID, view=all|new_for_replacement|used_collected, cursor"]
    B --> C["GET /v1/inventory/availability?limit=50&include_inactive=false"]
    C --> D{"view selected?"}
    D -->|All stock| E["Materialised rows + read-side zero rows<br/>(active default locations)"]
    D -->|new_for_replacement / used_collected| F["View-filtered balance rows<br/>zero rows excluded"]
    E --> G["Render stock table:<br/>material · location · on hand · proposed · held · available · status pill · last movement"]
    F --> G
    G --> H["Zero row status pill “No stock recorded”<br/>action → S5 prefill opening/adjustment"]
    G --> I["Cursor pager: More stock rows / First page<br/>preserves location/view filters"]
    G --> J["First page (no filters/cursor):<br/>No default location rows from balances + Set default location"]
```

## 3. Implementation summary

### Backend
- `app/api_schemas/inventory.py` — `PendingSummaryOut` (`pending_count`,
  `oldest_age_minutes`).
- `app/services/inventory.py` — `pending_summary(db)`: SQL `count` + oldest
  `created_at` over `PROPOSED` rows, age rounded to one decimal minute, `null` age when the
  queue is empty.
- `app/api/v1/inventory.py` — `GET /v1/inventory/pending-summary` behind
  `require_inventory` (INVENTORY_ROLES, actor-aware).
- `architecture/route_authorization_matrix.json`, `architecture/api_contract_registry.json`,
  `docs/openapi.json`, `contracts/openapi/*.yaml` — new route classified/registered
  (OpenAPI 100 paths / 126 operations / 164 schemas; 119 implemented operations,
  127 classified routes).

### Dashboard
- `domain/types.ts` — `PendingSummary`.
- `lib/inventory-stock.ts` — `parseStockFilters` (UUID/view/cursor allow-list, `limit=50`,
  `include_inactive=false`), stock view label, `pendingSummaryAgeLabel`,
  `formatPendingBadge`, `isPendingAged`; unit tests in `lib/inventory-stock.test.ts`.
- `lib/stock-movement.ts` — `movementQuantitySummary` for readable signed movement labels.
- `components/ui/Panel.tsx` — optional `id` prop for the pending anchor.
- `components/StatusPill.tsx` — stock-status tones and optional label override.
- `components/NavLinks.tsx`, `components/Sidebar.tsx`, `app/(app)/layout.tsx` — Inventory nav
  badge from server pending summary for inventory roles (best-effort, hidden on failure or
  non-inventory roles); `architecture/boundaries.json` baseline entry for the layout API
  import.
- `app/(app)/inventory/page.tsx` — server pending summary link/count/oldest age, Materials
  link, pending panel anchor + cursor pagination + >24h age highlight, availability-based
  stock table with status pills, location/view filters, cursor pagination, zero-row actions
  and balances-backed “No default location” rows, readable movement labels in pending/ledger
  tables and ledger filter labels; per-panel error states with Retry.
- `app/(app)/tickets/[id]/page.tsx` — ticket material rows use the shared movement label
  helper.

## 4. Coordination with later stories

- **MW-10** (Wave 3): this story delivers the minimal `pending-summary` endpoint, Inventory
  header link/count and nav badge (the predecessor notes expected the pending-summary
  link/badge here). MW-10 still owns approver recipient routing, submission receipts,
  reminder after 4 business hours, escalation after 24 hours, dedupe keys, override-only
  routing and outbox changes.
- **MW-08** (Wave 3): per-location minimums, below-minimum count/reorder quantity, filters and
  alerts remain MW-08; the availability read model already supplies `effective_minimum` and
  `stock_status` used by the stock table.
- **MW-11/MW-14** (Wave 3/4): audit history/viewer; **MW-15** drift status; **MW-09** lifecycle
  guards delivered next — see [mw-09-lifecycle-guardrails.md](mw-09-lifecycle-guardrails.md).
- **MW-01.4**: evidence/serial expansion deferred.

## 5. Verification

- Backend: `backend/tests/test_mw01_3_read_model_nav.py` — **3 tests** covering pending
  summary count/oldest-age reporting and role/workload gates; true count above 100 with
  bounded cursor paging; zero-stock visibility before/after opening stock and adjustment
  proposal/approval with a single availability/balance row and no duplicates. Full backend
  suite: **453 passed**.
- Dashboard: **124 tests passed in 15 files** (including new inventory-stock helper tests and
  movement label assertion); `typecheck`, `lint`, `build` passed.
- Contracts/checks: OpenAPI strict (100 paths / 126 operations / 164 schemas), API contract
  registry (119 implemented operations), service contracts, contract parity, architecture
  boundaries, PII scan, route authorization matrix (127 routes), script tests (170), doc
  counts.
- Manual/tablet usability and live >100-row UI seeding were **not** run in this environment.
