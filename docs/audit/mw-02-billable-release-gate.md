# MW-02 — Commercial-Release Gate Keyed on Billable Ticket Consumption

**Type:** Implementation record + updated release-gate workflow · **Date:** 2026-12-20 · **Issue:** MW-02 (Gate 2)  
**Decisions:** DEC-04 (billable-only release gate; movement taxonomy), DEC-01 (signed ledger/returns), MW-04 dependency (`chargeable`)  
**Depends on:** [MW-04 pricing](mw-04-material-pricing.md) (`chargeable`/sale-price pair), [MW-01.2 adjustments](mw-01-2-adjustments.md), [MW-01.1 opening stock](mw-01-1-opening-stock.md)  
**Specs:** [MW-02 issue](../../build-brds/delta/materials-inventory-workflow/MW-02_priced_material_release_gate_receipts_v1.0.md) · [Master spec](../../build-brds/delta/01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md) (J3, S5/S6, §7) · [Functional workflow guide](../../build-brds/delta/materials-inventory-workflow/mw-functional-wf.md)  
**Tests:** `backend/tests/test_mw02_billable_release_gate.py`, `dashboard/lib/commercial-release.test.ts`, `android/app/src/test/java/com/anitamedical/fieldvisit/data/ServiceContractTest.kt`

---

## 1. Resolved rules and behaviour

| Area | Rule | Result / error |
|---|---|---|
| **Chargeable + billable gate** | A ticket movement requires a customer parts release **only** when `transaction_type` is `used` or `replaced` **and** the material has `chargeable = true` **and** the ticket `billing_mode = customer_billable`. The server derives this from the ticket/material; callers cannot set `billable_to_customer` (schema `extra="forbid"` rejects it). | `409 COMMERCIAL_RELEASE_REQUIRED` |
| **Non-billable movements** | `damaged`, `adjustment` (increase/decrease), `returned`, `opening`, and future `received`/`transfer_out`/`transfer_in` never require a customer release, regardless of material price/chargeability or billing mode. Direct MW-01 opening stock and adjustments continue to bypass the commercial gate. | `201` proposed/direct-post |
| **Release coverage** | For billable consumption the service accepts an approved `PartsRelease` for ticket + material whose **remaining quantity ≥ requested quantity**, where remaining = approved quantity − reversed quantity − non-rejected consumption already linked to that release (`used`/`replaced`). The legacy approved `CommercialRelease` remains accepted as a ticket-level grandfather. | `200`/`201` with `parts_release_id` |
| **Precise error** | Missing/exhausted/reversed release on billable consumption returns `409 COMMERCIAL_RELEASE_REQUIRED` naming material + ticket and `allowed_actions: ["record_commercial_release", "change_billing_mode"]`. Non-billable paths never return this code. Missing billing context on a consumption request returns `409 BILLABLE_CONTEXT_REQUIRED` with `change_billing_mode`. | `409` codes above |
| **Ticket billing mode** | New `tickets.billing_mode` (`customer_billable` default for existing/new tickets; `warranty | contract | internal`). Editable only by ticket approver roles (`reporting_manager`, `system_admin`) through `PATCH /v1/tickets/{ticket_id}/billing-mode` (idempotent, `Idempotency-Key`). Each change writes ticket event `ticket.billing_mode_changed` (`from`/`to`) and audit `ticket.billing_mode_changed` before/after; same-key replay writes no duplicate. | `200 TicketOut` |
| **Returns linkage** | `returned` accepts optional `original_transaction_id` (same ticket/material, non-rejected `used`/`replaced`) and/or `parts_release_id` (approved/reversed `PartsRelease` for ticket + material). The return inherits the original issue's release when present, records the reference on the ledger row (`original_transaction_id`, `parts_release_id`) and creates no new charge. Returns with no reference remain allowed (e.g. unused van stock). References on non-returned movements are rejected. | `201` linked / `422 VALIDATION_FAILED` invalid reference |
| **API output context** | `MaterialTxnOut` adds `original_transaction_id`, `material_chargeable`, `ticket_billing_mode`, `release_required` (server-derived); `TicketOut` adds `billing_mode`. All additive. | OpenAPI additive |
| **Dashboard transparency (S5/S6)** | S5 hints: opening stock and adjustments never need a customer release. S6 movement detail shows a **Commercial release** panel for ticket-linked movements: billing mode, material chargeable status, release requirement explanation, release status (`Parts release linked` / `No parts release linked` / `Not required`), original issue short id when linked, and role-gated links to the ticket/commercial register (no dead links for roles that cannot open them). No commercial error or misleading release requirement is shown for damaged/returned/adjustment movements. | Info panel only; backend authoritative |
| **Ticket detail UI** | Ticket detail displays the billing mode and lets ticket approvers change it in place (`updateTicketBillingModeAction` repeats `requireRole(TICKET_APPROVER_ROLES)`); success/error banners and ticket history event label added. | `requireRole` + API gate |
| **Return semantics/ledger** | Return adds positive stock on approval; release consumption counts only `used`/`replaced` non-rejected rows, so returns do not silently restore release quantity. | — |

## 2. Updated workflow diagrams

### 2.1 Release-gate decision (ticket material proposal)

```mermaid
flowchart TD
    A["POST /v1/tickets/{id}/materials"] --> B{"Only returned may carry<br/>original_transaction_id / parts_release_id?"}
    B -->|non-returned with ref| B1["422 VALIDATION_FAILED<br/>server derives release for consumption"]
    B -->|ok| C["Load active material + ticket"]
    C --> D{"used or replaced?"}
    D -->|No: damaged / adjustment / returned| N["No customer release gate<br/>returned validates optional original/release link"]
    D -->|Yes| E{"ticket.billing_mode blank?"}
    E -->|yes| E1["409 BILLABLE_CONTEXT_REQUIRED"]
    E -->|no| F{"material.chargeable AND<br/>billing_mode = customer_billable?"}
    F -->|No: non-chargeable or<br/>warranty/contract/internal| N
    F -->|Yes| G["Find approved PartsRelease for ticket+material<br/>remaining = qty - reversed - consumed"]
    G --> H{"remaining >= requested?"}
    H -->|Yes| I["Link parts_release_id<br/>proceed as PROPOSED (used/replaced)"]
    H -->|No| J{"Legacy approved<br/>CommercialRelease exists?"}
    J -->|Yes| K["Proceed as PROPOSED<br/>(legacy grandfather, no parts_release_id)"]
    J -->|No| L["409 COMMERCIAL_RELEASE_REQUIRED<br/>allowed_actions: record_commercial_release, change_billing_mode"]
    N --> O["Continue normal validation<br/>unit, serial, location, condition, balance"]
    I --> O
    K --> O
```

### 2.2 Ticket billing mode edit (role-gated + audited)

```mermaid
sequenceDiagram
    autonumber
    participant U as Reporting manager / system admin
    participant UI as /tickets/[id] billing form
    participant API as PATCH /v1/tickets/{id}/billing-mode
    participant SVC as tickets.update_billing_mode
    participant DB as Database

    U->>UI: Select billing mode + Update
    UI->>UI: updateTicketBillingModeAction requireRole(TICKET_APPROVER_ROLES)
    UI->>API: {billing_mode} + Idempotency-Key
    API->>API: require_ticket_approver (resolved actor roles)
    alt field user / non-approver
        API-->>UI: 403 FORBIDDEN
    else approver with valid mode
        API->>DB: get_replay(scope, key, body)
        alt replay
            API-->>UI: 200 stored TicketOut + Idempotent-Replay: true
        else new request
            API->>SVC: update_billing_mode(ticket, mode, actor)
            SVC->>DB: lock ticket; compare old/new
            alt changed
                SVC->>DB: ticket.billing_mode = new
                SVC->>DB: TicketEvent ticket.billing_mode_changed {from,to}
                SVC->>DB: audit ticket.billing_mode_changed before/after
            else unchanged
                SVC->>SVC: no-op (no duplicate audit)
            end
            API->>DB: save idempotency result
            API-->>UI: 200 TicketOut (billing_mode + events)
            UI->>U: Redirect ?updated=billing + success banner
        end
    end
```

### 2.3 Release consumption, return linkage and reversal lifecycle

```mermaid
flowchart LR
    A["Quote accepted + PO approved"] --> B["PartsRelease approved qty 2"]
    B --> C["Used qty 1 proposed<br/>parts_release_id linked"]
    C --> D["Consumed = 1<br/>remaining = 2 - 0 - 1 = 1"]
    D --> E["Another used qty 1<br/>remaining 1 >= 1 → allowed"]
    E --> F["Another used qty 1<br/>remaining 0 → 409 COMMERCIAL_RELEASE_REQUIRED"]
    C --> G["Returned qty 1 with<br/>original_transaction_id = used txn"]
    G --> H["201, original_transaction_id +<br/>parts_release_id copied; no new charge;<br/>release_required=false"]
    D --> I["Reverse release qty 2"]
    I --> J["remaining = 2 - 2 - consumed<br/>→ new used blocked"]
    K["Non-billable movement:<br/>damaged / adjustment / returned / opening"] --> L["No release lookup, never 409"]
```

## 3. Implementation summary

### Backend
- Model/migration:
  - `Ticket.billing_mode` (`String(30)`, default/server default
    `customer_billable`) and `InventoryTransaction.original_transaction_id`
    nullable self-FK (`ondelete SET NULL`);
  - migration `0032_ticket_billing_mode_return_link.py` (revision `0032`,
    down `0031`), upgrade/downgrade verified.
- `app/db/models/enums.py` — `TICKET_BILLING_MODES` and
  `DEFAULT_TICKET_BILLING_MODE`.
- `app/api_schemas/tickets.py` — `TicketBillingModeUpdate`
  (`customer_billable|warranty|contract|internal`), `TicketOut.billing_mode`.
- `app/api_schemas/inventory.py` — `MaterialTxnCreate.original_transaction_id`
  / `parts_release_id` (returned-only), `MaterialTxnOut` additive
  `original_transaction_id`, `material_chargeable`, `ticket_billing_mode`,
  `release_required`.
- `app/services/tickets.py` — default billing mode on create, serialization,
  `update_billing_mode` (ticket lock, event, audit, no-op on unchanged).
- `app/api/v1/tickets.py` — `PATCH /v1/tickets/{ticket_id}/billing-mode` with
  `require_ticket_approver` (resolved actor), idempotency scope
  `tickets.billing_mode`, `TicketOut` response.
- `app/services/inventory.py` — billable-only `create_ticket_material` gate
  (`_movement_requires_customer_release`), `_consumed_qty_for_release`
  net-of-consumption/reversals release selection, legacy grandfather,
  returned reference validation/linkage, non-returned reference rejection,
  `BILLABLE_CONTEXT_REQUIRED`, serialized commercial context fields.
- `docs/openapi.json`, `contracts/openapi/*.yaml`,
  `architecture/api_contract_registry.json` (107 paths / 133 operations /
  170 schemas; 126 implemented operations), route authorization matrix
  (+1 route, 134 total).

### Dashboard
- `domain/types.ts` — `Ticket.billing_mode`, `MaterialTransaction` release
  context/original link fields.
- `lib/commercial-release.ts` + tests — `BILLING_MODE_OPTIONS`,
  `billingModeLabel`, `isBillingMode`, `commercialReleaseInfo`.
- `app/(app)/inventory/[id]/page.tsx` — S6 Commercial release panel with
  requirement/status/original issue and role-gated links.
- `components/StockMovementForm.tsx` — adjustment hint confirms no customer
  release is required.
- `app/(app)/tickets/[id]/page.tsx` + `actions.ts` — billing mode display,
  approver-only update form (`requireRole(TICKET_APPROVER_ROLES)`), success
  banner and history event label for `ticket.billing_mode_changed`.
- Reused existing form/panel styles for the ticket billing form and S6
  commercial-release panel (no new CSS required).

### Android
- `TicketOut.billingMode` (`billing_mode`, default `customer_billable`);
  `MaterialTxnOut` additive `partsReleaseId`, `originalTransactionId`,
  `materialChargeable`, `ticketBillingMode`, `releaseRequired` with safe
  defaults; contract test fixtures updated.

## 4. Verification

- Backend: `backend/tests/test_mw02_billable_release_gate.py` — **5 tests**
  covering: opening stock and returned/damaged/adjustment movements succeed
  without release; used/replaced billable consumption blocked with exact
  `allowed_actions`; non-chargeable material allowed; crafted
  `billable_to_customer` rejected; billing mode role gate, invalid mode,
  idempotent replay, audit/ticket event (including warranty/contract/internal
  consumption and `BILLABLE_CONTEXT_REQUIRED`); full quote/PO/parts-release
  consumption exhaustion, original/release return linkage, invalid return
  references, reverse-release blocking; legacy `CommercialRelease`
  grandfather; migration 0032 upgrade/downgrade. Full backend suite:
  **480 passed**.
- Dashboard: **140 tests passed in 18 files**, `npm run typecheck`,
  `npm run lint`, `npm run build` passed.
- Android: `./gradlew :app:testDebugUnitTest` — **BUILD SUCCESSFUL**.
- Contracts/checks: OpenAPI strict (107 paths / 133 operations / 170 schemas,
  9 additive changes), registry (12 services, 126 implemented operations),
  service contracts current, contract parity, architecture boundaries, PII
  scan, route authorization matrix (134 routes), table ownership, consumer
  contracts, event registry, decision/governance logs, master-data templates,
  script tests (170, registry partition updated to 133 operations), doc
  counts, `git diff --check`.
- Manual scanner/mobile usability tests for damaged/returned and billable
  `used` error comprehension were **not** run in this environment.

## 5. Notes and deferred items

- **S6 release workflow link:** no standalone parts-release UI exists yet; the
  panel links to the ticket (for ticket approvers) and the commercial register
  (for approver roles), and tells roles without either to ask a reporting
  manager/system admin. Quotation/PO/release creation UI remains the broader
  commercial UI gap tracked outside MW-02.
- **Returns optional reference:** returns remain allowed without a reference
  when no original issue exists (e.g. unused van stock), matching the spec.
  When supplied, `original_transaction_id` / `parts_release_id` are validated
  and linked; they are not auto-guessed.
- **`received` / `transfer_out` / `transfer_in`:** `received` is delivered in
  [MW-18 supplier receipts](mw-18-supplier-receipts.md) and is non-gated by
  construction (the gate checks only `used`/`replaced`); transfer types arrive
  with MW-19 and are equally non-gated.
- **Commercial audit/report UI:** the billing-mode audit and gate decisions
  are available via the existing audit trail/OpenAPI; full audit viewer remains
  MW-11/MW-14.

## 6. Traceability

DB-14, DB-17, DB-18; FR-023/055/057; defect #13 (scope corrected); AUD-11;
MP-07/WF-08/WF-10/WF-11; DEC-04; MW-02 validation steps 1–11.
