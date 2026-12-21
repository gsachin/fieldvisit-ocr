# MW-17 — Mandatory Reject/Withdraw Reasons for Material Decisions

**Type:** Implementation record + updated decision workflow · **Date:** 2026-12-20 · **Issue:** MW-17 (Gate 2)  
**Decisions:** DEC-09 (decision governance: mandatory 10–500 reject/withdraw reason, optional ≤2000 approve note, self-reject/withdraw recorded with reason)  
**Depends on:** [MW-01.2 adjustments](mw-01-2-adjustments.md) (decision API/form delivery), [MW-09 lifecycle guardrails](mw-09-lifecycle-guardrails.md) (inactive-material reject remains allowed)  
**Specs:** [MW-17 issue](../../build-brds/delta/materials-inventory-workflow/MW-17_reject_reasons_v1.0.md) · [Master spec](../../build-brds/delta/01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md) (J3, S6, §6) · [Functional workflow guide](../../build-brds/delta/materials-inventory-workflow/mw-functional-wf.md)  
**Tests:** `backend/tests/test_mw17_reject_reasons.py`, `dashboard/lib/material-decision.test.ts`, `android/app/src/test/java/com/anitamedical/fieldvisit/data/ServiceContractTest.kt`

---

## 1. Resolved rules and behaviour

| Area | Rule | Result / error |
|---|---|---|
| **Reject / withdraw reason** | `decision == "reject"` requires `comment` trimmed length **10–500**. Whitespace-only, blank, 9 chars and 501 chars are rejected before any status/balance/audit/notification mutation; the transaction stays `proposed`. | `422 REJECT_REASON_REQUIRED`, `fields[0].field = "comment"`, `allowed_actions = ["enter_reject_reason"]` |
| **Approve note** | `decision == "approve"` keeps `comment` optional. Trimmed; blank/whitespace normalises to `NULL`; trimmed length ≤ 2000 (schema cap). | `422 VALIDATION_FAILED` for > 2000 (schema); `200` otherwise |
| **Schema vs service bound** | Request schema keeps `comment.max_length = 2000` (approve cap). Reject upper bound (500) is enforced in the service so both too-short and too-long rejections return the same `REJECT_REASON_REQUIRED` field error and never write an idempotency result. | Same as above |
| **Self-reject / withdraw** | A submitter may reject/withdraw their own proposed movement with the same mandatory 10–500 reason (approval by submitter remains `409 SELF_APPROVAL_FORBIDDEN`, MW-01.2). Audit `inventory.rejected.after.self_withdrawn = true`; S6 labels the comment **Reason for withdrawal**. | `200` with `decision_comment` |
| **Persistence** | New nullable `inventory_transactions.decision_comment` column (migration `0031`, down revision `0030`) stores the trimmed approval note or reject/withdraw reason on the ledger row itself. Exposed on `MaterialTxnOut.decision_comment` (may be `null` for legacy rows). Historical decided rows keep `NULL` and are not backfilled. | `decision_comment: string \| null` |
| **Audit trail** | `inventory.rejected` / `inventory.approved` / `inventory.approved_with_override` audit `after` records `comment`, `reason`, `self_withdrawn`, decision status and before/after stock figures; `before` keeps prior status/reason/stock. | Audit log row |
| **Ticket event** | Ticket-linked movements write `ticket.material_reject` (or `ticket.material_approve`) with `comment` set to the validated decision comment. | Ticket event row |
| **Submitter notification** | `material_rejected` outbox payload carries `reason` (trimmed reject reason) plus minimal ids/status; template renders `Anita Medical: your material request was rejected: {reason}` as plain text. Approve notifications are unchanged (`reason: null`). | Outbox row |
| **Identity modes** | Validation runs in the service after `resolve_actor` + `INVENTORY_ROLES` check, so user JWT and workload/service resolved-actor callers get identical rules; a workload caller with no actor still fails closed with `401 ACTOR_REQUIRED`. | Same for all identities |
| **Idempotency** | Request schema validation runs before the route/idempotency lookup; the service validation error is raised before `idempotency.save_result`. Replaying a valid reject key returns the same `MaterialTxnOut` (`Idempotent-Replay: true`) with no duplicate audit/event/notification rows. | Replay safe |
| **Legacy display** | S6 shows the stored approval note for approved rows, the stored reason for rejected rows, and **“No reason recorded (legacy)”** when a historical rejected row has `decision_comment = null`. | Read-only UI |

## 2. Updated workflow diagrams

### 2.1 Decision validation (approve / reject / withdraw)

```mermaid
flowchart TD
    A["S6 /inventory/{id}<br/>MaterialDecisionForm"] --> B{"Submitter?"}
    B -->|No: Approve clicked| C["Optional approval note<br/>trim · blank → null · ≤2000"]
    B -->|No: Reject clicked| D["Reason for rejection<br/>trim · 10–500 required"]
    B -->|Yes: Withdraw clicked| D
    C --> E{"Valid note?"}
    E -->|No| E1["Inline field error + focus note<br/>text preserved; no request"]
    E -->|Yes| F["Server action decideMaterialAction<br/>requireRole INVENTORY_ROLES"]
    D --> G{"Valid reason?"}
    G -->|No| G1["Inline field error + focus reason<br/>text preserved; no request"]
    G -->|Yes| F
    F --> H["POST /v1/inventory/transactions/{id}/decision<br/>resolve actor + INVENTORY_ROLES"]
    H --> I{"Pydantic schema valid?<br/>comment ≤2000 · extra forbidden"}
    I -->|No| I1["422 VALIDATION_FAILED"]
    I -->|Yes| J{"decision = reject?"}
    J -->|Yes| K{"trimmed length 10–500?"}
    K -->|No| K1["422 REJECT_REASON_REQUIRED<br/>field comment; row stays proposed"]
    K -->|Yes| L["Trim reason → comment"]
    J -->|No| M{"submitted_by = reviewer?"}
    M -->|Yes| M1["409 SELF_APPROVAL_FORBIDDEN"]
    M -->|No| N["Trim note; blank → null"]
    L --> O["Apply decision atomically"]
    N --> O
```

### 2.2 Persistence, audit, ticket event and notification

```mermaid
sequenceDiagram
    autonumber
    participant U as Approver / submitter
    participant UI as S6 decision form / server action
    participant API as POST /decision
    participant ID as idempotency_keys
    participant SVC as inventory.decide_transaction
    participant DB as Database

    U->>UI: Reject + reason (10–500)
    UI->>API: decision=reject, comment, reviewer_phone, Idempotency-Key
    API->>API: resolve_actor + INVENTORY_ROLES
    API->>ID: get_replay(scope, key, body)
    alt same key + same body previously decided
        API-->>UI: 200 stored MaterialTxnOut (Idempotent-Replay: true)
    else new decision
        API->>SVC: decide_transaction(comment)
        SVC->>SVC: trim + validate 10–500 (before any mutation)
        alt invalid reason
            SVC-->>API: 422 REJECT_REASON_REQUIRED
            API-->>UI: error redirect ?error=&errorCode=REJECT_REASON_REQUIRED
            UI->>U: Field error under reason + focus; row unchanged
        else valid reason
            SVC->>DB: row.status=rejected, decision_comment=trimmed reason<br/>approved_by, approved_at; reverse proposed projection
            SVC->>DB: audit inventory.rejected<br/>after.comment/reason/self_withdrawn + stock before/after
            opt ticket-linked movement
                SVC->>DB: ticket.material_reject event, comment=reason
            end
            SVC->>DB: outbox material_rejected payload.reason=reason
            API->>ID: save_result(200, MaterialTxnOut incl. decision_comment)
            API-->>UI: 200 MaterialTxnOut
            UI->>U: Redirect /inventory?decided=reject
        end
    end
```

### 2.3 Subsequent read and legacy display (S6)

```mermaid
flowchart LR
    A["GET /v1/inventory/transactions/{id}"] --> B["MaterialTxnOut.decision_comment"]
    B --> C{"status"}
    C -->|approved + comment| D["S6 callout: Approval note"]
    C -->|approved + null| E["No extra callout"]
    C -->|rejected + submitted_by = approved_by| F["S6 callout: Reason for withdrawal"]
    C -->|rejected + other approver| G["S6 callout: Reason for rejection"]
    F --> H{"decision_comment null?"}
    G --> H
    H -->|yes: legacy row| I["No reason recorded (legacy)"]
    H -->|no| J["Render stored reason text"]
```

## 3. Implementation summary

### Backend
- `app/db/models/inventory.py` — `InventoryTransaction.decision_comment` nullable text.
- `migrations/versions/0031_inventory_decision_comment.py` — additive column with guarded
  downgrade (`drop_column` via batch alter).
- `app/api_schemas/inventory.py` — `MaterialTxnOut.decision_comment: str | None = None`.
- `app/services/inventory.py` — `serialize_transaction` returns `decision_comment`;
  `decide_transaction` stores the validated/trimmed comment on the row and continues to
  record it in audit `after.comment`, ticket event `comment` and `material_rejected`
  notification `payload.reason`. Reject validation (`422 REJECT_REASON_REQUIRED`) remains
  before any mutation; approve note optional/trimmed with schema ≤2000.
- `app/integrations/notifications/templates.py` — `material_rejected` renders the reason
  (`Anita Medical: your material request was rejected: {reason}`).
- `docs/openapi.json`, `contracts/openapi/*.yaml`, `architecture/api_contract_registry.json`
  regenerated (106 paths / 132 operations / 169 schemas; 125 implemented operations; snapshot
  SHA-256 updated).

### Dashboard
- `domain/types.ts` — `MaterialTransaction.decision_comment?: string | null`.
- `lib/material-decision.ts` + `lib/material-decision.test.ts` — added
  `decisionCommentForDisplay` (trim + `No reason recorded (legacy)` fallback) and
  `isSelfWithdrawal` (rejected with `submitted_by === approved_by`), alongside existing
  reject/approve validators, presets and error mapping.
- `components/MaterialDecisionForm.tsx` — reject/withdraw reason textarea required with
  presets, live counter, inline error (`role="alert"`), focus on error, server
  `REJECT_REASON_REQUIRED` mapped to the field error and focus, approve note optional with
  ≤2000 counter, submitter sees withdraw instead of approve; typed text preserved on
  inline validation errors.
- `app/(app)/inventory/[id]/page.tsx` — decided summary renders approval note when present,
  rejection reason (`decisionCommentForDisplay`), withdraw label for self-withdrawals, and
  suppresses the duplicate page banner when the server reject error is shown on the form.
- `app/(app)/inventory/[id]/actions.ts` — repeats `requireRole(INVENTORY_ROLES)`; validates
  reason/note before the API call and maps backend errors via `decisionErrorMapping`.

### Android
- `ServiceModels.kt` — `MaterialTxnOut.decisionComment` (`@SerialName("decision_comment")`)
  optional field so stale/new backend payloads stay wire-compatible.
- `ServiceContractTest.kt` — material JSON fixture includes `decision_comment` and asserts
  the decoded property.

## 4. Verification

- Backend: `backend/tests/test_mw17_reject_reasons.py` — **5 tests** covering:
  reject boundary values (blank/whitespace/9/10/500/501), row unchanged and no audit/outbox
  on invalid, trimmed persistence on row, `inventory.rejected` audit comment/reason,
  `material_rejected` outbox reason, idempotent replay without duplicates, approve note
  blank/trimmed/2000/2001, self-withdraw reason/audit, ticket movement reject event comment
  and template rendering (literal placeholders safe), workload resolved-actor validation and
  missing-actor `ACTOR_REQUIRED`, legacy `null` read, migration 0031 upgrade/downgrade.
  Existing `test_mw01_adjustments.py`/`test_mw03_zero_stock.py`/regressions preserved;
  `test_mw01_opening_stock.py` migration test adjusted for the non-transactional SQLite
  downgrade past 0031 (raw SQL cleanup after failed downgrade).
- Dashboard: **134 tests passed in 17 files**, `npm run typecheck`, `npm run lint`,
  `npm run build` passed.
- Android: `./gradlew :app:testDebugUnitTest` — **BUILD SUCCESSFUL**.
- Contracts/checks: OpenAPI strict (106 paths / 132 operations / 169 schemas), API contract
  registry (12 services, 125 implemented operations), service contract generation current,
  contract parity, architecture boundaries, consumer contracts, PII scan, route
  authorization matrix (133 routes), table ownership, event registry, governance/decision
  logs, master-data templates, script tests, doc counts (see final report).
- Manual usability tests (4/5 approvers reject with reason ≤30s; error comprehension) were
  **not** run in this environment.

## 5. Notes and deferred items

- **Preset wording:** S6 presets use full labels (`Wrong quantity counted`,
  `Wrong material selected`, `Duplicate entry`, `Opening stock missing`,
  `Other correction`) so every preset fills a valid ≥10-char reason; the spec shorthand
  `Other` would be below the minimum on its own. Free text and all presets remain editable.
- **History tab:** Full ledger/audit history surface is MW-11/MW-14; it will read
  `MaterialTxnOut.decision_comment` from the same API. This story exposes the decision
  summary on S6 and the legacy fallback label.
- **Reject >500 error code:** returns `REJECT_REASON_REQUIRED` (422, field `comment`) rather
  than a separate schema `VALIDATION_FAILED`, keeping short/long reject errors consistent;
  approve notes >2000 remain schema `VALIDATION_FAILED`.
- **MW-07** (delivered — see [mw-07-negative-stock-override.md](mw-07-negative-stock-override.md)):
  negative-stock override UX, separation-of-duties policy/UI tests and server
  `expected_projected` re-check; self-approval block and basic negative-block resolution
  links were already delivered in MW-01.2, and reject/withdraw reasons remain shared with
  this story.

## 6. Traceability

DB-14; FR-024/025; AUD-07/AUD-08; MP-07/WF-07; DEC-09; MW-17 validation steps 1–9.
