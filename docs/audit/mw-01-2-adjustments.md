# MW-01.2 — Adjustments Propose → Second-Person Approve

**Type:** Implementation record + updated stock-entry/decision workflow · **Date:** 2026-12-20 · **Issue:** MW-01.2 (Gate 1)  
**Decisions:** DEC-01 (adjustments always propose → approve by a different `INVENTORY_ROLES` user), DEC-04 (movement taxonomy), DEC-09 (decision governance)  
**Companion:** [MW-01.1 opening stock](mw-01-1-opening-stock.md) · [MW-07 negative-stock override spec](../../build-brds/delta/materials-inventory-workflow/MW-07_negative_stock_override_dashboard_v1.0.md)  
**Specs:** [MW-01 issue](../../build-brds/delta/materials-inventory-workflow/MW-01_opening_stock_receipt_adjustment_workflow_v1.0.md) · [Master spec](../../build-brds/delta/01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md) (S5/S6, J2/J3, §7) · [Functional workflow guide](../../build-brds/delta/materials-inventory-workflow/mw-functional-wf.md)  
**Tests:** `backend/tests/test_mw01_adjustments.py`, `dashboard/lib/stock-movement.test.ts`, `dashboard/lib/material-decision.test.ts`

---

## 1. Resolved behaviour

- **No direct-post for adjustments.** `POST /v1/inventory/adjustments` always creates a
  `PROPOSED` `adjustment` ledger row (`201 MaterialTxnOut`). Any actor holding an
  `INVENTORY_ROLES` role (`inventory_user`, `master_data_admin`, `system_admin`) may propose;
  opening-stock roles are unchanged (`inventory_user`, `system_admin` direct-post only via
  `POST /v1/inventory/opening-stock`).
- **Direction & condition.** `direction` is `increase` or `decrease`; magnitude is positive
  and stored signed (`+qty` increase, `-qty` decrease). `condition` is explicit `new`/`used`
  or derived (increase → `new`, decrease → `used`).
- **Validation.** Active material and active location (inactive/unknown → `422`,
  `LOCATION_INACTIVE` for inactive location); quantity `> 0` and `≤ 1,000,000`; reason
  required 10–500 trimmed characters for **both** directions; optional `part_serial`
  (adjustments may be bulk movements without a serial).
- **Stale preview.** Optional `expected_on_hand` / `expected_proposed` / `expected_held`
  snapshot compare against the locked current figures; mismatch → `409 STOCK_CHANGED` and no
  row/balance write.
- **Projection while proposed.** The proposal writes `inventory_balances.proposed_signed`
  only (via the same transaction as the ledger row); `on_hand` and condition buckets are
  unchanged until approval. The availability read model exposes pending outgoing as
  `proposed` and reduces `available`; pending increases are shown by the move's signed
  delta and projected figure until approved.
- **Idempotency.** `Idempotency-Key` required (scope `inventory.adjustment.propose`);
  replay returns the stored `201` response with `Idempotent-Replay: true` and writes no
  second row/balance change.
- **Audit.** Proposal audit `inventory.proposed` records actor, reason, direction,
  `transaction_type: adjustment`, `status: proposed`, before stock state, after-proposal
  stock state and `projected_on_hand`.
- **Decision governance (DEC-09).**
  - A different `INVENTORY_ROLES` user must approve; self-approval → `409
    SELF_APPROVAL_FORBIDDEN` with `allowed_actions: [withdraw_reject, request_another_approver]`
    (applies to all material decisions, including `system_admin` submitters).
  - Approve note optional, trimmed, ≤2000 characters.
  - Reject/withdraw reason mandatory 10–500 trimmed characters → otherwise `422
    REJECT_REASON_REQUIRED` with field `comment`; the submitter may withdraw/reject their own
    proposal with a reason (`self_withdrawn: true` in audit).
  - Approval that would take on-hand negative is blocked with `409 NEGATIVE_STOCK_BLOCKED`
    and `allowed_actions: [record_opening_stock, adjust_quantity, override_negative_stock]`;
    no automatic negative balance and no balance change. Override controls remain MW-07.
  - Decision audit `inventory.approved` / `inventory.rejected` /
    `inventory.approved_with_override` records actor, reason, comment and stock before/after.
  - Rejection notification payload includes the reason; the `material_rejected` template
    renders it.

## 2. Updated workflow diagrams

### 2.1 S5/S6 propose → second-person approve flow

```mermaid
flowchart TD
    A["Entry points:<br/>Inventory → Record stock movement<br/>Materials → Record stock<br/>Material detail → Adjust stock / Record opening stock"] --> B["GET /inventory/new?material_id=&location_id=&kind="]
    B --> C{requireRole INVENTORY_ROLES}
    C -->|no| Z[/no-access/]
    C -->|yes| D["StockMovementForm<br/>Movement kind: Opening stock · Adjustment — increase · Adjustment — decrease"]
    D --> E{"kind"}
    E -->|Opening stock| F{"hasRole OPENING_STOCK_ROLES?"}
    F -->|no| F1["Option disabled with role explanation<br/>form defaults to adjustment"]
    F -->|yes| G1["createOpeningStockAction<br/>requireRole OPENING_STOCK_ROLES"]
    G1 --> H1["POST /v1/inventory/opening-stock<br/>direct-post, once per material/location"]
    H1 --> I1["Redirect /inventory/{id}?opened=1<br/>Opening stock recorded panel"]

    E -->|Adjustment increase/decrease| G2["createAdjustmentAction<br/>requireRole INVENTORY_ROLES"]
    G2 --> H2["POST /v1/inventory/adjustments<br/>Idempotency-Key + expected snapshot"]
    H2 -->|409 STOCK_CHANGED| H3["Refresh preview, keep values, re-confirm"]
    H3 --> H2
    H2 -->|201 proposed| I2["Redirect /inventory/{id}?submitted=1<br/>Adjustment submitted for approval"]

    I2 --> J["S6 /inventory/{id}<br/>requireRole INVENTORY_ROLES"]
    J --> K["Stock impact card (server figures)<br/>on hand · proposed · held · available · movement · projected"]
    K --> L{"Submitter?"}
    L -->|yes: same user| M["Approve hidden; explanation<br/>Withdraw / reject with reason 10–500"]
    L -->|no: different INVENTORY_ROLES user| N["Approve optional note ≤2000<br/>or reject with reason 10–500"]
    N --> O["POST /inventory/transactions/{id}/decision<br/>Idempotency-Key"]
    M --> O
    O -->|SELF_APPROVAL_FORBIDDEN| P["Error banner + withdraw path<br/>second approver required"]
    O -->|NEGATIVE_STOCK_BLOCKED| Q["Error banner + links:<br/>Record opening stock · Add stock by adjustment · Reject"]
    O -->|REJECT_REASON_REQUIRED| R["Reason field error; transaction untouched"]
    O -->|approved| S["Balance updated atomically<br/>on_hand ± qty; proposed cleared<br/>audit inventory.approved"]
    O -->|rejected/withdrawn| T["Balance proposed cleared; on_hand unchanged<br/>audit inventory.rejected + reason"]
```

### 2.2 Four-eyes / self-approval rules

```mermaid
flowchart TD
    A["Proposed material movement<br/>(adjustment or ticket consumption)"] --> B{"Decision"}
    B -->|reject / withdraw| C{"Reason trimmed length 10–500?"}
    C -->|no| C1["422 REJECT_REASON_REQUIRED<br/>status stays proposed"]
    C -->|yes| C2["Allowed for submitter or any INVENTORY_ROLES actor<br/>status rejected; audit comment/reason/stock"]
    B -->|approve| D{"reviewer.id == submitted_by?"}
    D -->|yes| E["409 SELF_APPROVAL_FORBIDDEN<br/>allowed_actions: withdraw_reject, request_another_approver<br/>no stock change"]
    D -->|no| F{"approval note ≤2000?"}
    F -->|no| F1["422 VALIDATION_FAILED (comment)"]
    F -->|yes| G["Approval proceeds: negative check under row locks<br/>NEGATIVE_STOCK_BLOCKED unless override (MW-07)"]
    G --> H["Audit inventory.approved<br/>actor, reason, comment, stock before/after"]
    E --> I["Submitter sees explanation on S6<br/>Withdraw movement form with mandatory reason"]
```

### 2.3 Stock impact: on-hand vs pending proposal

```mermaid
sequenceDiagram
    autonumber
    participant U as Inventory user (proposer)
    participant A as Different approver
    participant UI as S5 form / S6 detail
    participant API as INV API
    participant DB as Database

    U->>UI: Choose material, location, Adjustment decrease 2, reason (10–500)
    UI->>UI: Preview: on_hand 10, proposed 0, held 0, available 10 → projected 8
    U->>UI: Submit (Idempotency-Key + expected snapshot)
    UI->>API: POST /v1/inventory/adjustments
    API->>DB: Lock material; compare expected figures; insert PROPOSED -2
    API->>DB: proposed_signed -= 2 (on_hand unchanged)
    API-->>UI: 201 adjustment proposed (quantity -2)
    UI->>U: “Adjustment submitted for approval”
    Note over UI,DB: S6 availability: on_hand 10, proposed 2, available 8, projected after approval 8

    A->>UI: Open S6, review stock impact card, Approve
    UI->>API: POST decision (Idempotency-Key)
    API->>DB: Lock txn + material; self-approval check; projected = on_hand + signed
    alt projected < 0 and no override
        API-->>UI: 409 NEGATIVE_STOCK_BLOCKED (no balance change)
    else projected >= 0 or approved override
        API->>DB: status approved; on_hand -= 2; proposed_signed += 2; audit before/after
        API-->>UI: 200 approved (on_hand 8, proposed 0, available 8)
    end
```

### 2.4 Adjustment vs opening posting state

```mermaid
stateDiagram-v2
    [*] --> ProposalForm: /inventory/new
    ProposalForm --> OpeningPosted: Opening stock (inventory_user/system_admin)<br/>direct-post once per material/location
    ProposalForm --> Proposed: Adjustment increase/decrease<br/>any INVENTORY_ROLES
    OpeningPosted --> [*]
    Proposed --> Withdrawn: Submitter reject with reason (10–500)
    Proposed --> Rejected: Different approver reject with reason (10–500)
    Proposed --> BlockedNegative: Approve would take on_hand < 0
    BlockedNegative --> Proposed: No balance change; resolve stock or reject
    Proposed --> Approved: Different INVENTORY_ROLES approver approves
    Approved --> [*]
    Rejected --> [*]
    Withdrawn --> [*]
    note right of Proposed
      Proposed rows change only proposed_signed.
      on_hand and condition buckets update only on approve.
    end note
```

## 3. Error mapping (S5 / S6)

| Context | Backend code | Dashboard behaviour |
|---|---|---|
| S5 adjustment | `VALIDATION_FAILED` | First field message; inline validation blocks invalid input before request |
| S5 adjustment | `STOCK_CHANGED` | Banner + `router.refresh()` of preview; entered values kept; link to reload form |
| S5 adjustment | `LOCATION_INACTIVE` / `UNKNOWN` | Plain-language banner; location picker link to Manage locations |
| S5 opening | `OPENING_STOCK_ALREADY_POSTED` | Existing banner + View material stock link (unchanged) |
| S6 decision | `SELF_APPROVAL_FORBIDDEN` | Plain explanation + submitter withdraw/reject path with mandatory reason |
| S6 decision | `REJECT_REASON_REQUIRED` | Field-level reason error; no status change |
| S6 decision | `NEGATIVE_STOCK_BLOCKED` | Banner + Record opening stock (opening roles) / Add stock by adjustment / reject hint |
| S6 decision | `INVENTORY_TXN_ALREADY_DECIDED` | “Already decided” banner + Refresh link |
| S6 decision | `FORBIDDEN` / session codes | Plain role/session message |
| S6 form (client) | — | Reject/withdraw reason 10–500 validated inline with presets + counter; approve note ≤2000 |

## 4. Implementation summary

### Backend
- `app/api_schemas/inventory.py` — `AdjustmentCreate` (material, location, direction,
  quantity, optional condition/serial, reason 10–500, optional expected snapshot).
- `app/services/inventory.py`:
  - `create_adjustment` (locked material, active checks, signed quantity, derived/explicit
    condition, stale snapshot `STOCK_CHANGED`, `PROPOSED` row + `proposed_signed` delta,
    `inventory.proposed` audit with before/after stock and `projected_on_hand`);
  - `decide_transaction`: mandatory reject/withdraw reason 10–500 (`REJECT_REASON_REQUIRED`),
    self-approval block (`SELF_APPROVAL_FORBIDDEN`), optional approve note ≤2000, before/after
    stock snapshots in `inventory.approved` / `inventory.rejected` /
    `inventory.approved_with_override` audits, `self_withdrawn` flag, reject reason in
    notification payload;
  - shared helpers `_locked_active_material`, `_active_stock_location`,
    `_check_expected_stock_state`, `_stock_snapshot_for_row`.
- `app/api/v1/inventory.py` — `POST /v1/inventory/adjustments` with `require_inventory`
  (resolved actor, MW-13), `Idempotency-Key` claim-and-replay scope
  `inventory.adjustment.propose`, `201 MaterialTxnOut`.
- `app/integrations/notifications/templates.py` — `material_rejected` renders `{reason}`.
- `architecture/route_authorization_matrix.json` — new route classified with
  `INVENTORY_ROLES`; decision route scope updated for self-approval/reject reason.
- `architecture/api_contract_registry.json`, `docs/openapi.json`, `contracts/openapi/*.yaml`
  regenerated (OpenAPI 99 paths / 125 operations / 163 schemas; 118 implemented operations,
  126 classified routes).

### Dashboard
- `lib/stock-movement.ts` (renamed/extended from `lib/opening-stock.ts`) — opening and
  adjustment validation, movement kind helpers, signed quantity and projected on-hand.
- `lib/material-decision.ts` — reject/withdraw reason validation, approve note validation and
  backend error → plain message/error-code mapping.
- `components/StockMovementForm.tsx` (replaces `OpeningStockForm.tsx`) — S5 shared form:
  movement kind radios (`Opening stock`, `Adjustment — increase`, `Adjustment — decrease`),
  active material/location, quantity, condition (defaults by direction), serial, opening-only
  cost field for `COST_ROLES`, reason presets/counter for both directions, impact preview
  (on hand / proposed / held / available / movement / projected), refresh, volatile
  idempotency key per mount, error banners and recovery links, pending-disabled submit.
- `app/(app)/inventory/new/page.tsx` + `actions.ts` — all `INVENTORY_ROLES` roles reach S5;
  opening option disabled with explanation for non-opening roles; `createOpeningStockAction`
  repeats `requireRole(OPENING_STOCK_ROLES)` (unchanged endpoint), `createAdjustmentAction`
  repeats `requireRole(INVENTORY_ROLES)`; both forward expected snapshot and map errors;
  result redirects (`?opened=1` / `?submitted=1`).
- `app/(app)/inventory/[id]/page.tsx` + `actions.ts` — S6 stock impact card (server-loaded
  availability: location, on hand, proposed, held, available, movement, projected after
  approval, as-of time, Refresh figures; negative warning with Record opening stock /
  Add stock by adjustment links), submitted-for-approval panel, submitter vs second-approver
  decision states, error mapping with recovery links; `decideMaterialAction` repeats
  `requireRole(INVENTORY_ROLES)` and validates reason/note before calling the decision API.
- `components/MaterialDecisionForm.tsx` — optional approval note (non-submitters), mandatory
  reject/withdraw reason with presets/counter/inline validation, approve hidden for
  submitter, pending-disabled buttons.
- Entry points updated to `INVENTORY_ROLES`: Inventory primary **Record stock movement**,
  Materials row **Record stock**, Material detail **Adjust stock** + **Record opening stock**
  for opening roles.
- `infrastructure/dashboard-guards.test.ts` — per-action guard assertions for the shared S5
  action file; `architecture/boundaries.json` component baseline updated to
  `components/StockMovementForm.tsx`.

## 5. Coordination with later stories

- **MW-07** (delivered — see [mw-07-negative-stock-override.md](mw-07-negative-stock-override.md)):
  negative-stock override checkbox/reason/confirmation, `OVERRIDE_ROLES` UI gate,
  server `expected_projected` re-check (`STOCK_CHANGED`), negative exception flags
  (`negative_exception`), hold blocking on negative on-hand and override recipient
  notifications were completed in MW-07 on top of the self-approval block/four-eyes
  enforcement and resolution links delivered here.
- **MW-17** (delivered — see [mw-17-reject-reasons.md](mw-17-reject-reasons.md)):
  mandatory reject/withdraw reason (server + UI + audit/notification payload/template) was
  delivered here as required by DEC-09; MW-17 completion adds persisted
  `decision_comment` (migration 0031) on `MaterialTxnOut`, S6 approval-note/rejection-reason
  display with legacy fallback, withdraw labelling, Android contract field and dedicated
  boundary/persistence/replay tests.
- **MW-10** (Wave 3): adjustment proposal notifications/routing, pending badge and reminder
  are not added here; proposal currently writes no outbox row.
- **MW-11/MW-14** (Wave 3/4): history/audit read surfaces must mask pricing and render
  `inventory.proposed` / `inventory.approved` / `inventory.rejected` before/after stock.
- **MW-01.3** (delivered — see [mw-01-3-read-model-navigation.md](mw-01-3-read-model-navigation.md)):
  read-model/navigation completion (pending summary endpoint/link/nav badge, paginated stock
  on hand from availability, readable adjustment/opening ledger labels).
- **MW-01.4**: opening/adjustment evidence attachments and multi-line serial entry deferred.

## 6. Verification

- Backend: `backend/tests/test_mw01_adjustments.py` — **4 tests** covering propose/approve
  increase & decrease with balance/audit/idempotency/condition buckets; role matrix
  (all `INVENTORY_ROLES` propose, non-inventory denied 403, inactive/unknown validation,
  reason/quantity/direction/condition, stale preview); decision governance (self-approval
  for inventory_user and system_admin, second-person approval, reject reason boundaries,
  self-withdraw, negative block without change, audit before/after, notification reason,
  approve note limits); ticket movement regression with distinct approver/reject reason.
  Existing `test_mw01_opening_stock.py` preserved; unrelated suites updated only for the new
  self-approval and 10-char reject-reason rules. Full backend suite: **450 passed**.
- Dashboard: **121 tests passed in 14 files** (including stock-movement and material-decision
  suites and 39 guard assertions), `npm run typecheck`, `npm run lint`, `npm run build`
  passed.
- Contracts/checks: OpenAPI strict (99 paths / 125 operations / 163 schemas), API contract
  registry (118 implemented operations), service contracts current, contract parity,
  architecture boundaries, PII scan, route authorization matrix (126 routes), script tests,
  doc counts.
- Manual tablet/scanner/task usability tests from MW-01 (≤90s opening, second-person
  adjustment, negative/blocked recovery) were **not** run in this environment.
