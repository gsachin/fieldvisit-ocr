# MW-07 — Negative-Stock Override UX, Separation of Duties & Exception Policy

**Type:** Implementation record + updated S6 decision and negative-stock workflow · **Date:** 2026-12-20 · **Issue:** MW-07 (Gate 2)  
**Decisions:** DEC-01 (signed ledger/direct stock paths), DEC-09 (override reason 10–500, self-approval forbidden, self-withdraw allowed), DEC-08 (override notification recipients)  
**Depends on:** [MW-01.2 adjustments](mw-01-2-adjustments.md) (S6 stock impact/decision form, self-approval block, negative block), [MW-03 zero stock](mw-03-zero-stock-read-model.md), [MW-17 reject reasons](mw-17-reject-reasons.md)  
**Specs:** [MW-07 issue](../../build-brds/delta/materials-inventory-workflow/MW-07_negative_stock_override_dashboard_v1.0.md) · [Master spec](../../build-brds/delta/01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md) (J3, S6, §7) · [Functional workflow guide](../../build-brds/delta/materials-inventory-workflow/mw-functional-wf.md)  
**Tests:** `backend/tests/test_mw07_negative_override.py`, `dashboard/lib/material-decision.test.ts`, `dashboard/lib/inventory-stock.test.ts`, `dashboard/lib/format.test.ts`, `dashboard/domain/access.test.ts`, `android/app/src/test/java/com/anitamedical/fieldvisit/data/ServiceContractTest.kt`

---

## 1. Resolved rules and behaviour

| Area | Rule | Result / error |
|---|---|---|
| **Stock impact before action (S6)** | Server-loaded availability card already shows location, current on-hand, proposed, held, available, this movement, **projected after approval**, as-of time and Refresh figures. The page passes the server projection as `expected_projected` and the form sends it on approve; the client never computes the authoritative projection. | Read-only card + hidden snapshot |
| **Override role gate** | Override is available only to resolved-actor roles in `OVERRIDE_ROLES` (`inventory_user`, `system_admin`) and never to the submitter. Non-override roles (`master_data_admin`, field, other) never see override controls; a crafted `allow_negative=true` request returns `403 FORBIDDEN` with plain role copy. Service/workload callers must resolve an active actor (MW-13), so there is no implicit service override. | UI role-gated; server `403 FORBIDDEN` |
| **Override section (S6)** | Rendered only when the server projection is negative, the caller is override-authorised and is not the submitter: checkbox **“I approve taking stock below zero”**, expandable mandatory override reason textarea 10–500 chars with live counter, helper copy (“This will be audited, visible in history, and notified to inventory/system admins. Clear the negative balance with a receipt/adjustment before period close.”), inline confirmation summary, and a native `<dialog>` final confirmation (focus-trapped, Cancel restores focus). | `200` when confirmed |
| **Override reason validation** | `allow_negative=true` requires a trimmed `override_reason` of **10–500** characters. Schema validates the request (`422 VALIDATION_FAILED`, field `override_reason`); the service re-checks bounds before approval as defence in depth. `override_reason` is trimmed before storage/audit/notification. | `422 VALIDATION_FAILED` field `override_reason` |
| **Approve without override** | Approving a negative-projected movement without `allow_negative` (or with blank/whitespace override fields) is blocked before any mutation. Error includes projected figure/on-hand/movement and `allowed_actions: [record_opening_stock, adjust_quantity, override_negative_stock]`; S6 shows resolution links (Record opening stock for opening roles, Add stock by adjustment, Reject/withdraw with reason). | `409 NEGATIVE_STOCK_BLOCKED` |
| **Server re-check / stale preview** | `MaterialTxnDecision.expected_projected` is optional. On approve, under the transaction-row → material-row locks, the server recomputes `on_hand + signed movement`; a mismatch with the supplied snapshot raises `409 STOCK_CHANGED` with `fields[expected_projected]` carrying the new projection and `allowed_actions: [refresh_preview]`. The stale check runs before the negative/override branch, so a stale negative page cannot bypass refresh with an override. Reject ignores the snapshot. | `409 STOCK_CHANGED` |
| **Separation of duties** | Approval by `row.submitted_by == reviewer.id` is rejected for every movement type/role/identity, including override requests and workload-resolved actors (`409 SELF_APPROVAL_FORBIDDEN`). S6 hides Approve/override for the submitter and offers Withdraw/Reject with the mandatory reason; audit records `self_withdrawn: true`. | `409 SELF_APPROVAL_FORBIDDEN` / `200` withdraw |
| **Audit/ticket event** | Successful override writes audit `inventory.approved_with_override` with actor, trimmed `override_reason`, `projected_before` (negative projection), status and stock before/after. Ticket-linked movements also record `ticket.material_approve` payload `override: true` + `override_reason`. Normal approvals keep `inventory.approved`. | Audit + ticket event |
| **Override notification (DEC-08)** | On override approval, one `material_negative_override` outbox row is queued per active user holding an `OVERRIDE_ROLES` code (`inventory_user`/`system_admin`), excluding the acting approver and the submitter. Suspended users and non-override roles get nothing. Submitter still gets `material_approved`. Payload is minimal (`transaction_id`, `ticket_id`, `material_code`, `quantity`, `unit`, `location`, `reason`); template renders plain text. Same-key idempotent replay creates no duplicates. | Outbox rows |
| **Negative-balance exception policy** | Negative on-hand is allowed only through the audited override. `InventoryBalanceOut` and `AvailabilityOut` expose `negative_exception: bool` (`on_hand < 0`); Inventory, Material detail and Locations render **“Negative stock — exception”** status (S6 also shows an exception banner). Creating a hold against a negative balance is rejected with `409 NEGATIVE_STOCK_HOLD_BLOCKED` (no hold row). A later approved positive receipt/adjustment offsets the negative arithmetically; there is no automatic clearing. | Flag + `409 NEGATIVE_STOCK_HOLD_BLOCKED` |
| **Feedback** | Success redirect to `/inventory?decided=approve&override=1&override_by=<name>` renders **“Approved with negative-stock override by <name>.”**; normal decisions keep “Material movement approved/rejected.” Errors map `NEGATIVE_STOCK_BLOCKED`, `STOCK_CHANGED`, `SELF_APPROVAL_FORBIDDEN`, `INVENTORY_TXN_ALREADY_DECIDED`, `MATERIAL_INACTIVE`, `FORBIDDEN` (override-specific copy), validation/session codes with recovery links. Decision buttons and the dialog confirm are pending-disabled; `Idempotency-Key` remains per submission. | Banner + recovery links |
| **Inactive material** | Approval remains blocked with `409 MATERIAL_INACTIVE`; reject/withdraw with a valid reason remains allowed (MW-09/MW-17). | `409 MATERIAL_INACTIVE` |

## 2. Updated workflow diagrams

### 2.1 S6 decision flow with negative-stock branch

```mermaid
flowchart TD
    A["S6 /inventory/{id}<br/>server availability + expected_projected"] --> B{"Proposed?"}
    B -->|No| Z["Decision summary"]
    B -->|Yes| C{"Submitter?"}
    C -->|Yes| D["Approve/override hidden<br/>Withdraw movement + reason 10–500"]
    C -->|No| E{"Projected on-hand < 0?"}
    E -->|No| F["Approval note optional ≤2000<br/>Approve movement"]
    E -->|Yes| G{"Caller in OVERRIDE_ROLES?"}
    G -->|No| H["No override controls<br/>Resolution links:<br/>Record opening stock · Add stock by adjustment · Reject"]
    G -->|Yes| I["Override section:<br/>checkbox + reason 10–500 + helper + summary"]
    I --> J{"Checkbox checked?"}
    J -->|No| K["Approve movement → server re-check<br/>expected_projected → NEGATIVE_STOCK_BLOCKED"]
    J -->|Yes| L{"Reason trimmed 10–500?"}
    L -->|No| M["Inline field error + focus reason<br/>no request; text preserved"]
    L -->|Yes| N["Approve movement opens<br/>native confirmation dialog"]
    N -->|Cancel / Esc| I
    N -->|Confirm override approval| O["<form> submits allow_negative=on<br/>+ override_reason + expected_projected"]
    F --> P["Server decision"]
    O --> P
    D --> Q["POST decision=reject + reason"]
    H --> R["Approve → server NEGATIVE_STOCK_BLOCKED<br/>or Reject with reason"]
```

### 2.2 Server decision, re-check, persistence and notifications

```mermaid
sequenceDiagram
    autonumber
    participant U as Approver (UI)
    participant API as POST /decision
    participant ID as idempotency_keys
    participant SVC as inventory.decide_transaction
    participant DB as Database
    participant NTF as notifications_outbox

    U->>API: decision=approve, allow_negative, override_reason,<br/>comment, expected_projected, reviewer_phone, Idempotency-Key
    API->>API: Pydantic schema<br/>comment ≤2000 · override_reason 10–500 if allow_negative
    alt schema invalid
        API-->>U: 422 VALIDATION_FAILED (field comment/override_reason)
    else schema valid
        API->>API: resolve_actor + INVENTORY_ROLES
        alt allow_negative and actor not in OVERRIDE_ROLES
            API-->>U: 403 FORBIDDEN (negative-stock override role copy)
        else allowed
            API->>ID: get_replay(key, body)
            alt replay
                API-->>U: 200 stored result (Idempotent-Replay: true)
            else new decision
                API->>SVC: decide_transaction(...)
                SVC->>DB: lock transaction FOR UPDATE; check proposed
                SVC->>SVC: reject reason 10–500 / self-approval check / note ≤2000
                SVC->>DB: lock material FOR UPDATE; inactive check
                SVC->>DB: compute on_hand + signed movement
                alt expected_projected mismatch
                    SVC-->>API: 409 STOCK_CHANGED + updated projected figure
                    API-->>U: error banner + Refresh figures link
                else projected < 0 and no valid override
                    SVC-->>API: 409 NEGATIVE_STOCK_BLOCKED + resolution actions
                    API-->>U: error banner + Record opening stock / Add stock by adjustment / Reject
                else projected < 0 and valid override
                    SVC->>DB: status=approved, balance delta (negative on_hand)<br/>audit inventory.approved_with_override<br/>projected_before + override_reason + actor
                    SVC->>DB: ticket event payload override=true (if ticket)
                    SVC->>NTF: material_approved → submitter
                    SVC->>NTF: material_negative_override → active OVERRIDE_ROLES<br/>excluding actor and submitter
                    API->>ID: save_result(200)
                    API-->>U: 200 MaterialTxnOut
                    U->>U: redirect /inventory?decided=approve&override=1&override_by=Name
                else projected >= 0
                    SVC->>DB: status=approved/rejected, balance delta, audit,<br/>ticket event, submitter outbox
                    API-->>U: 200 MaterialTxnOut
                end
            end
        end
    end
```

### 2.3 Negative-stock exception lifecycle

```mermaid
flowchart LR
    A["Stock on hand 5"] --> B["Proposed decrease 7<br/>projected −2"]
    B --> C{"Approver role & reason"}
    C -->|non-override| D["409 NEGATIVE_STOCK_BLOCKED<br/>no balance change"]
    C -->|override + 10–500 reason + confirm| E["Approved<br/>on_hand −2, available 0<br/>negative_exception=true"]
    E --> F["Inventory / Material / Locations:<br/>Negative stock — exception"]
    E --> G["POST /inventory/holds<br/>409 NEGATIVE_STOCK_HOLD_BLOCKED"]
    E --> H["Audit inventory.approved_with_override<br/>+ override notifications"]
    E --> I["Later approved receipt/adjustment +4"]
    I --> J["on_hand +2<br/>negative_exception=false"]
    J --> K["Holds allowed again"]
```

## 3. Implementation summary

### Backend
- `app/api_schemas/inventory.py`:
  - `MaterialTxnDecision`: `override_reason` validated trimmed 10–500 when
    `allow_negative=true` (field error `override_reason`, `422
    VALIDATION_FAILED`); new optional `expected_projected` snapshot field;
  - `InventoryBalanceOut` and `AvailabilityOut`: additive
    `negative_exception: bool = false`.
- `app/services/inventory.py`:
  - `decide_transaction`: optional `expected_projected` re-check under the
    existing transaction → material locks (`409 STOCK_CHANGED`); trimmed
    override reason service guard; clearer `NEGATIVE_STOCK_BLOCKED` figures;
    override ticket event payload; `inventory.approved_with_override` audit
    (trimmed reason/projected_before/actor); active `OVERRIDE_ROLES`
    notification fan-out via `_override_notification_recipients` excluding
    actor and submitter;
  - `create_hold`: explicit `409 NEGATIVE_STOCK_HOLD_BLOCKED` when on-hand < 0;
  - `balances`/`availability`: populate `negative_exception`.
- `app/api/v1/inventory.py`: passes `expected_projected`; override-role
  denial copy changed to the plain role message.
- `app/integrations/notifications/templates.py`: reviewed template
  `material_negative_override`.
- `docs/openapi.json`, `contracts/openapi/*.yaml`,
  `architecture/api_contract_registry.json` regenerated (106 paths / 132
  operations / 169 schemas; 125 implemented operations; snapshot SHA-256
  updated).

### Dashboard
- `domain/access.ts` + `infrastructure/auth.ts`: `OVERRIDE_ROLES`
  (`inventory_user`, `system_admin`) exported and aligned with backend.
- `domain/types.ts`: `negative_exception?: boolean` on availability/balance rows.
- `lib/material-decision.ts`: `OVERRIDE_REASON_MIN/MAX`, helper copy,
  `validateOverrideReason`, `STOCK_CHANGED` mapping, backend message pass-through
  for `NEGATIVE_STOCK_BLOCKED`, override-specific `FORBIDDEN` copy and
  Pydantic `Value error,` prefix cleanup for `VALIDATION_FAILED`; tests updated.
- `lib/format.ts`, `lib/inventory-stock.ts`, `components/StatusPill.tsx`:
  `negative_exception` label **“Negative stock — exception”** and
  `effectiveStockStatus` helper; tests updated.
- `components/MaterialDecisionForm.tsx`: override section (checkbox, required
  reason with counter, helper, inline confirmation summary, native `<dialog>`
  confirmation with pending-disabled confirm), inline validation/focus,
  hidden `expected_projected`, submitter withdraw-only; preserves MW-17 flow.
- `app/(app)/inventory/[id]/page.tsx`: passes projection snapshot/stock context
  and override role; S6 warning copy branches on override authority; negative
  exception banner; `STOCK_CHANGED` refresh link; `NEGATIVE_STOCK_BLOCKED`
  resolution links retained.
- `app/(app)/inventory/[id]/actions.ts`: parses and validates override fields
  and expected projection; sends `allow_negative` / `override_reason` /
  `expected_projected`; redirects with override success context.
- `app/(app)/inventory/page.tsx`: override success banner naming the approver;
  stock tables show the negative exception status.
- `app/(app)/inventory/materials/[id]/page.tsx`,
  `app/(app)/inventory/locations/page.tsx`: render negative exception status.
- `app/(app)/inventory/holds/actions.ts`: maps `NEGATIVE_STOCK_HOLD_BLOCKED`
  to plain copy.
- `app/globals.css`: `.override-section` styles.

### Android
- `AvailabilityOut.negativeException` (`@SerialName("negative_exception")`,
  default `false`) for wire compatibility; `ServiceContractTest` fixture covers
  new payload and legacy default.

## 4. Verification

- Backend: `backend/tests/test_mw07_negative_override.py` — **6 tests**
  covering override role gate/non-override `403`, reason missing/blank/9/10/500/501
  schema errors with no mutation, missing workload actor `401`, workload actor
  override success and trimmed audit, self-approval blocked for inventory/system
  users and workload identities, self-withdraw allowed, override notification
  recipients (active override roles excluding actor/submitter; suspended and
  non-override roles excluded), template rendering, audit
  `inventory.approved_with_override` actor/reason/projected_before, negative
  exception flags in availability/balances, hold blocked on negative balance
  and allowed after clearing adjustment (no auto-clear), `expected_projected`
  stale `409 STOCK_CHANGED` (normal and override paths), replay / already
  decided, reject ignoring stale snapshot, ticket override event payload.
  Existing negative-stock, override, MW-13, MW-17 and condition suites remain
  green; full backend suite: **475 passed**.
- Dashboard: **137 tests passed in 17 files**, `npm run typecheck`,
  `npm run lint`, `npm run build` passed.
- Android: `./gradlew :app:testDebugUnitTest` — **BUILD SUCCESSFUL**.
- Contracts/checks: OpenAPI strict (106 paths / 132 operations / 169 schemas,
  3 additive fields), API contract registry (12 services, 125 implemented
  operations), service contracts current (12 files), contract parity,
  architecture boundaries, PII scan, route authorization matrix (133 routes),
  table ownership, event registry, consumer contracts, decision/governance
  logs, master-data templates, script tests, doc counts (see final report).
- Manual usability/timing sessions (J3 approve ≤60s/override ≤90s; ≥4/5 unaided)
  and browser E2E of the override dialog were **not** run in this environment.

## 5. Notes and deferred items

- **Release/billable context (S6):** delivered in MW-02 — see
  [mw-02-billable-release-gate.md](mw-02-billable-release-gate.md). S6 now shows
  ticket billing mode, material chargeability, release requirement/status and
  role-gated ticket/commercial links; non-billable movements show “No customer
  release required”.
- **History/report views:** MW-11/MW-14 will render
  `inventory.approved_with_override` audit rows, ticket event `override` fields
  and the negative exception in history/global audit export. The live ledger,
  balances, availability and Inventory/Material/Locations screens already carry
  the exception flag and audit record.
- **Notification routing model:** DEC-08 recipient selection is implemented now
  as per-active-user phone outbox rows with one row per recipient and no
  duplicate on idempotent replay; per-user `recipient_user_id`/dedupe columns
  and reminder/escalation jobs remain MW-10/MW-16.
- **Hold approval:** the system has hold creation/release only (no separate
  hold-approval endpoint); creation is blocked on negative on-hand.
- **Historical regression guards:** defect #3 (lock + balance guard) and #20
  (concurrent decision) remain covered by existing lock/decision tests and the
  new stale-projection/replay assertions.
- **Self-approval UI:** deliverable already existed from MW-01.2/MW-17; MW-07
  adds workload-actor/workload-role and override interaction tests.

## 6. Traceability

DB-14; FR-024/025; AUD-07/AUD-08; MP-07/MP-08; WF-07/WF-08; DEC-01, DEC-08,
DEC-09; defect #3/#20 regression guards; MW-07 validation steps 1–11.
