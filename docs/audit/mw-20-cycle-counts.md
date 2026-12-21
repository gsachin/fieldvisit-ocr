# MW-20 — Cycle Counts with Variance Adjustments

**Type:** Implementation record + updated stock-count workflow · **Date:** 2026-12-20 · **Issue:** MW-20 (Gate 4)  
**Decisions:** DEC-01 (adjustments propose → second-person approve; no direct posting/self-approval), DEC-04 (movement taxonomy), DEC-07 (audit trail)  
**Depends on:** [MW-01.2 adjustments](mw-01-2-adjustments.md), [MW-03 zero-stock read model](mw-03-zero-stock-read-model.md), [MW-13 security](mw-13-ux-revalidation.md), [MW-15 projection health](mw-15-projection-drift.md)  
**Specs:** [MW-20 issue](../../build-brds/delta/materials-inventory-workflow/MW-20_cycle_counts_v1.0.md) · [Master spec](../../build-brds/delta/01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md) (S5/S13, DEC-01, DEC-04) · [Functional workflow guide](../../build-brds/delta/materials-inventory-workflow/mw-functional-wf.md)  
**Tests:** `backend/tests/test_mw20_cycle_counts.py`, `dashboard/lib/cycle-counts.test.ts`

---

## 1. Resolved rules and behaviour

| Area | Rule | Result |
|---|---|---|
| **Count session model** | Migration `0040` adds `stock_count_sessions` (unique `code` `CNT-YYYY-XXXXXXXX`, one active `location_id`, scope `all`/`category`/`materials`, `blind_count` default true, `status`, `note`, lifecycle actors/times, `previous_count_id` recount link, `snapshot_at`) and `stock_count_lines` (one row per session + material + condition `new`/`used`, expected/counted/variance quantities, linked adjustment id, counted-by/at). `inventory_transactions` gains nullable `count_session_id`/`count_line_id` links. No existing rows are rewritten. | Schema `0040` |
| **Lifecycle** | `draft` → `in_progress` via `POST /{id}/start` (idempotent when already in progress); `in_progress` → `submitted` when variance adjustments are proposed, else immediately `closed` for zero-variance/uncounted-only submits; `submitted` → `closed` when all linked adjustments are approved, or `closed_with_rejections` when any is rejected. `draft`/`in_progress` → `cancelled` with a non-blank reason (≤500 chars); submitted/closed sessions are immutable. | Enforced lifecycle |
| **Scope & snapshot** | Start requires an active location. `all` includes active materials defaulted at the location plus any active material with a balance or approved ledger history at that location; `category` filters case-insensitive category; `materials` validates explicit active material ids. Inactive materials/locations are excluded (explicit inactive material/unknown location returns 422). Lines are created for both `new` and `used` conditions so found stock can be counted even from zero expected stock. Expected quantity per `(material, condition)` is the signed sum of approved ledger movements resolved to that location and condition (new/used sum equals total on-hand). `snapshot_at` records the snapshot instant. | Deterministic snapshot |
| **Blind count & autosave** | `blind_count=true` (default) returns `expected_quantity`, `expected_on_hand` and `variance_quantity` as `null` and hides variance/match counts while draft/in-progress; after submit/close the report reveals expected/counted/variance. `blind_count=false` shows expected and live variance during counting; the setting is recorded in `inventory_count.started` audit. `PATCH /{id}/lines/{line_id}` autosaves `counted_quantity >= 0` (0 = “Counted zero”) or clears a line to uncounted (`counted: false`/`counted_quantity: null`); updates are idempotent and only allowed while `in_progress`. | Blind-safe & resume-safe |
| **Variance calculation** | On submit each counted line computes `variance = counted_quantity − expected_quantity` per condition (stored on the line); uncounted lines remain “Not counted” and are excluded; zero variance is “Match” with no adjustment. Positive variance creates a proposed `adjustment` increase (+variance), negative variance a proposed `adjustment` decrease (−abs variance), preserving the counted condition. The adjustment reason is `Cycle count <code> variance`; rows carry `count_session_id`/`count_line_id` and are grouped by session. | Per-condition variance |
| **No direct posting / second-person approval** | Count submit never changes `on_hand`; it writes only PROPOSED adjustment rows and applies proposed balance deltas/notifications. Approval uses the standard MW-01 decision endpoint (S6); the count submitter is forbidden from approving (`409 SELF_APPROVAL_FORBIDDEN`), and a different `INVENTORY_ROLES` user must approve or reject each variance. Rejected variances leave stock unchanged and are retained in the count report. Negative-stock override rules (`OVERRIDE_ROLES`) remain unchanged if a decrease would go below zero. | DEC-01 four-eyes |
| **Stale snapshot protection** | At submit, current approved-ledger expected quantities are compared with line snapshots. Any mismatch returns `409 COUNT_STOCK_CHANGED` with stale line and movement details (movement id/type/material/condition/quantity) and no adjustment/status writes. `POST /{id}/refresh` re-snapshots expected for the lines, updates changed expected values, clears counted quantities for affected lines so they must be re-counted, preserves unaffected counted lines and advances `snapshot_at`. | No silent stale adjustment |
| **Reports / audit** | Detail returns expected vs counted vs variance, status (`not_counted`/`counted`/`match`/`variance`), linked adjustment id/status, actors/times, note, snapshot time, previous-count link and summary counts. Audit actions: `inventory_count.started` (includes `blind_count`, scope, line count), `inventory_count.submitted`, `inventory_count.variance_proposed` per adjustment, `inventory_count.closed` (zero-variance or final decision, approved/rejected counts) and `inventory_count.cancelled`; standard `inventory.proposed` and adjustment decision audits are also written. | Full trail |
| **Roles / actor resolution** | All `/v1/inventory/counts*` routes require resolved `INVENTORY_ROLES` (`inventory_user`, `master_data_admin`, `system_admin`) via MW-13; field/reporting/website get 403; service/workload caller without actor gets 401 `ACTOR_REQUIRED`; workload actor parity matches user JWT. | Inventory gate |
| **Dashboard S13** | `/inventory/cycle-counts` list (status/location filters, progress, variance/adjustment counts, pagination), `/inventory/cycle-counts/new` setup (active location, scope all/category/searchable multi-select materials, blind toggle, note) and `/inventory/cycle-counts/[id]` count sheet: sticky progress `X/Y counted`, barcode/search focus, per-line numeric inputs with Enter-to-save-and-advance, Counted zero / Not counted / autosave indicator, blind notice, submit confirmation dialog, stale-warning Refresh action, cancel dialog with reason, result report with linked adjustments and recount link. Nav **Cycle counts** link and links from Inventory/Locations. | S13 workflow |
| **Immutability / recount** | Closed/closed_with_rejections/cancelled/submitted sessions reject line edits/submit/cancel/start with conflicts; recount creates a new draft session (`previous_count_id`) copying location/scope/blind defaults from the previous session and never mutates it. | Traceable recount |

## 2. Updated workflow diagrams

### 2.1 Count session lifecycle

```mermaid
stateDiagram-v2
    [*] --> draft: POST /inventory/counts (scope/location/blind)
    draft --> in_progress: POST /{id}/start (snapshot expected per condition)
    draft --> cancelled: POST /{id}/cancel + reason
    in_progress --> in_progress: PATCH line autosave (counted/zero/uncounted)
    in_progress --> in_progress: POST /{id}/refresh (expected changed → clear affected counts)
    in_progress --> in_progress: submit blocked (409 COUNT_STOCK_CHANGED)
    in_progress --> cancelled: POST /{id}/cancel + reason
    in_progress --> submitted: submit with ≥1 variance → proposed adjustments
    in_progress --> closed: submit with zero variances (no adjustments)
    submitted --> closed: all linked adjustments approved
    submitted --> closed_with_rejections: all decided, ≥1 rejected
    closed --> [*]: immutable (recount creates new linked draft)
    closed_with_rejections --> [*]: immutable
    cancelled --> [*]: immutable
```

### 2.2 Snapshot, blind count sheet and variance submission

```mermaid
sequenceDiagram
    autonumber
    participant U as Inventory user (browser / scanner)
    participant P as /inventory/cycle-counts + server actions
    participant API as /v1/inventory/counts*
    participant SVC as inventory count service
    participant DB as stock_count_* + inventory ledger/balances

    U->>P: Choose location/scope/blind and Start count
    P->>API: POST /counts {scope, blind_count, start:true}
    API->>SVC: require_inventory resolved actor (MW-13)
    SVC->>DB: Create session draft; snapshot signed approved qty per (material, condition) at location
    SVC->>DB: Build new/used lines; status in_progress; audit inventory_count.started
    SVC-->>P: Session detail (blind: expected/variance null)
    loop Scan/search and enter quantities
        U->>P: Scan barcode / type qty / Counted zero / Enter
        P->>API: PATCH /counts/{id}/lines/{line_id}
        SVC->>DB: Save counted_quantity (or clear) while in_progress
        SVC-->>P: Updated progress; autosave indicator
    end
    U->>P: Submit count → confirm dialog
    P->>API: POST /counts/{id}/submit
    SVC->>DB: Compare current approved ledger vs line snapshots
    alt expected changed
        SVC-->>P: 409 COUNT_STOCK_CHANGED + stale lines/movements (no writes)
        P->>API: POST /counts/{id}/refresh → clear affected counts
        P-->>U: Re-count affected lines
    else snapshot matches
        SVC->>DB: variance = counted - expected per condition
        SVC->>DB: Create proposed adjustment per non-zero variance<br/>(+increase/-decrease, reason has count code, links)
        SVC->>DB: Proposed balance delta + notifications + audit variance_proposed
        SVC-->>P: submitted (or closed if zero variances)
    end
```

### 2.3 Second-person decision and count close

```mermaid
sequenceDiagram
    autonumber
    participant S as Count submitter (inventory user)
    participant A as Different inventory approver (S6)
    participant DEC as POST /inventory/transactions/{id}/decision
    participant SVC as inventory service
    participant DB as inventory_transactions + stock_count_sessions

    A->>S: 409 SELF_APPROVAL_FORBIDDEN
    DEC->>SVC: approve/reject variance adjustment
    SVC->>DB: Lock transaction + material; check four-eyes (row.submitted_by != reviewer)
    alt approve
        SVC->>DB: Apply signed on_hand/condition bucket + clear proposed delta; audit inventory.approved
    else reject
        SVC->>DB: Clear proposed delta only; stock unchanged; audit inventory.rejected (reason)
    end
    SVC->>DB: If every linked adjustment decided → session closed or closed_with_rejections
    SVC->>DB: Audit inventory_count.closed (approved/rejected counts, actor/time)
    SVC-->>A: Decision response; count detail shows linked status
```

## 3. Implementation summary

### Backend
- `app/db/models/inventory.py` + `__init__.py` — `StockCountSession`,
  `StockCountLine`, `InventoryTransaction.count_session_id/count_line_id`.
- `migrations/versions/0040_stock_count_sessions.py` — creates both tables,
  indexes/constraints and nullable transaction links; reversible downgrade;
  table ownership updated to 50 tables.
- `app/services/inventory.py` — count session create/start/detail/list,
  per-condition signed-ledger snapshot (`_approved_condition_totals`), scope
  material resolution, blind masking serializer, line autosave,
  refresh/stale detection (`COUNT_STOCK_CHANGED`), submit variance generation
  (proposed adjustments with count links, reasons, notifications, proposed
  balance deltas, audit events), cancel, recount link and
  `_sync_count_session_after_decision` hook in `decide_transaction`.
- `app/api_schemas/inventory.py` — count create/scope/update/cancel/session/
  line/list schemas; additive count provenance fields on `MaterialTxnOut`.
- `app/api/v1/inventory.py` — 8 `/v1/inventory/counts*` routes behind
  `require_inventory` (resolved actor).
- `docs/openapi.json`, `contracts/openapi/*.yaml`,
  `architecture/api_contract_registry.json` (134 paths / 163 operations / 204
  schemas; 156 implemented operations), route matrix (164 routes), registry
  partition test updated to 163.

### Dashboard
- `domain/access.ts` / `domain/access.test.ts` — Cycle counts nav link and
  `/inventory/cycle-counts` route access for `INVENTORY_ROLES`.
- `domain/types.ts` — count scope/line/session/list types.
- `lib/cycle-counts.ts` + tests — status/condition/line labels, quantity and
  variance formatting, progress/lifecycle helpers, blind variance visibility,
  counted-input and cancel-reason validation, search/barcode matching, API
  error mapping (`COUNT_STOCK_CHANGED`, `NO_COUNTED_LINES`,
  `SELF_APPROVAL_FORBIDDEN`, etc.), list filter/query helpers.
- `app/(app)/inventory/cycle-counts/actions.ts` — server actions repeating
  `requireRole(INVENTORY_ROLES)` for create/start/save/submit/refresh/cancel.
- `app/(app)/inventory/cycle-counts/page.tsx`, `new/page.tsx`, `[id]/page.tsx`
  — list, setup and count sheet/report pages.
- `components/CycleCountCreateForm.tsx` — location/scope/material picker with
  searchable active materials, blind toggle, note, recount prefill.
- `components/CycleCountSheet.tsx` — scanner/search focus, autosave on
  blur/Enter with next-line advance, Counted zero/Not counted, progress,
  submit confirmation dialog, stale refresh banner/action, cancel dialog,
  result report with expected/counted/variance and adjustment links, recount
  link.
- `components/StatusPill.tsx` — count line status tones/icons; Inventory and
  Locations header links; responsive CSS.
- `infrastructure/dashboard-guards.test.ts` — cycle count pages and actions
  mapped to `INVENTORY_ROLES`.
- `architecture/boundaries.json` — dashboard baseline updated to 137
  exceptions.

### Android
- No Android changes required for MW-20 (dashboard/backend cycle count
  workflow; existing ledger adjustment APIs remain compatible).

## 4. Traceability and validation evidence

| Spec validation step | Evidence |
|---|---|
| 1. Create session for store all materials blind=true; start lists active materials/conditions with no expected visible; scanner focuses line, enter count, Enter advances | `test_blind_count_lifecycle_autosave_resume_and_zero_variance_close` (start lines, blind null expected/variance, inactive excluded); `CycleCountSheet` scan/focus/keyboard handlers |
| 2. Autosave/resume; uncounted remains Not counted; Counted zero explicit | Same test (PATCH idempotent, uncounted/clear, counted zero, resume detail); client autosave on blur/Enter and Counted zero button |
| 3. Submit +2/-1 creates two proposed adjustments (increase/decrease), reason contains count code, session submitted/awaiting, stock unchanged | `test_variance_adjustments_self_approval_close_and_recount` (signed quantities, proposed status, links/reason, on_hand unchanged/proposed delta); serializer exposes count reference |
| 4. Submitter cannot approve (SELF_APPROVAL_FORBIDDEN); another inventory user approves → stock updates; closes when all decided; rejected leaves stock and closed_with_rejections | Same test (self-approval 409; approve A updates stock; reject B leaves stock; final `closed_with_rejections`, audit closed) |
| 5. Zero-variance count: no adjustments; submit/close; Match lines; audit clean | `test_blind_count_lifecycle_autosave_resume_and_zero_variance_close` (status closed, zero adjustments, match lines, started/submitted/closed audits) |
| 6. Stale expected movement → COUNT_STOCK_CHANGED lists movement/material; blocked until refresh/recount; no adjustment | `test_stale_count_stock_changed_refresh_and_recount_line` (receipt after snapshot, stale 409 fields include material/movement, no writes, refresh clears affected count, recount succeeds) |
| 7. Blind off shows expected/variance; toggle audited | `test_blind_count_lifecycle_autosave_resume_and_zero_variance_close` blind=false section (expected/live variance visible; started audit `blind_count:false`) |
| 8. Recount linked to previous; previous closed immutable | `test_variance_adjustments_self_approval_close_and_recount` (previous_count_id, copied scope/blind, previous unchanged; closed mutations 409) |
| 9. Cancel before submit requires reason; draft/in-progress cancel; no adjustments; audit | `test_cancel_recount_category_roles_workload_and_inactive_scope` (blank reason 422, draft + in-progress cancel, cancelled status/reason/audit, no adjustment; submitted 409 COUNT_NOT_CANCELLABLE) |
| 10. Role gates (field/reporting/website denied; MDA/inventory/system allowed; workload actor; inactive location/material excluded) | Same test (403/200/401 parity, inactive location 422, inactive excluded, explicit inactive 422) |
| 11. Scanner/keyboard/tablet usability: 20-line count, touch target, accessible progress/announcements | `CycleCountSheet` numeric inputs (`inputMode=decimal`, 40–44px touch heights), Enter save/next focus, scan focus, `aria-live` progress, native dialogs, pending-disabled buttons; responsive CSS |
| 12. Ledger/audit: adjustments appear as adjustment with count reference; count + adjustment audits; rebuild check passes | `test_per_condition_variance_and_projection_consistency` (new decrease/used increase, approvals, `balance_drift == []`, `projection_status in_sync`); variance/submitted/closed audit assertions |

DB-14/DB-16; FR-023/050; AUD-10; MP-09/WF-09; DEC-01, DEC-04.

## 5. Verification

- Backend: `backend/tests/test_mw20_cycle_counts.py` — **6 tests** covering
  blind count lifecycle/autosave/zero-variance close, variance adjustments +
  self-approval block + approve/reject close + recount, stale snapshot +
  refresh, per-condition variance + projection consistency, cancel/roles/
  workload/category/inactive scope, migration 0040 up/down. Targeted
  inventory/count/projection regressions green. Full backend suite: **537
  passed** under `TZ=UTC` (two pre-existing local-vs-UTC date-window tests
  require UTC).
- Dashboard: **202 tests passed in 25 files**, `npm run typecheck`,
  `npm run lint`, `npm run build` passed.
- Android: not changed for MW-20.
- Scripts/contracts: script tests **170 passed**; OpenAPI strict (134 paths /
  163 operations / 204 schemas), API contract registry (12 services, 156
  implemented operations, 163 total), service contracts current, contract
  parity, architecture boundaries (126 backend modules / 25 baseline
  exceptions / 137 dashboard baseline exceptions, 0 new), PII scan (0
  findings), route authorization matrix (164 routes), table ownership (50
  tables), consumer contracts, doc counts.

## 6. Notes and deferred items

- **MVP scope:** single active location per session; no multi-location
  sessions, ABC/weighted cycle schedules, automated blind re-count workflow,
  write-off approvals, count-based financial postings or count CSV export
  (safe CSV helper deferred to a later export slice if requested).
- **Condition expectation:** expected quantity per `(material, condition)` is
  the signed approved-ledger total for that condition at the location;
  `new + used` equals total on-hand. Lines exist for both conditions for each
  scoped material so zero-expected found stock can be counted.
- **Count lines vs materials:** the count sheet lists one line per material +
  condition (new/used) to keep per-condition variance math explicit; the UI
  groups them visually by material header/meta.
- **Cancel reason length:** non-blank up to 500 characters (the spec requires
  a reason without a minimum length); adjustment rejection still requires the
  standard 10–500 character reason.
- **Stale refresh:** refresh updates expected and clears counted quantities
  for affected lines; unaffected counted lines remain. Uncounted lines are
  excluded from submit, so re-counting refreshed lines is the operator’s
  explicit action before submission.
- **No Android changes:** field app stock capture remains via tickets; cycle
  counts are a stores/inventory dashboard workflow.
- **Browser axe/E2E/smoke** were not run in this environment; accessibility
  uses native forms/dialogs/table semantics, `aria-live` progress, explicit
  labels/status text and pending-disabled controls.
