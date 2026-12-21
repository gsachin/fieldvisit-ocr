# MW-15 — Projection Drift Status and Admin-Only Repair

**Type:** Implementation record + updated projection health workflow · **Date:** 2026-12-20 · **Issue:** MW-15 (Gate 4)  
**Decisions:** DEC-07 (projection drift status, reasoned audited repair, no silent auto-heal), DEC-05 / MW-09 (location-aware projection), MW-13 (resolved actor), MW-11/MW-14 (audit history and global viewer)  
**Depends on:** [MW-03 zero-stock availability](mw-03-zero-stock-read-model.md), [MW-11 audit history](mw-11-audit-history.md), [MW-13 security](mw-13-ux-revalidation.md), [MW-14 global audit viewer](mw-14-global-audit-viewer.md)  
**Specs:** [MW-15 issue](../../build-brds/delta/materials-inventory-workflow/MW-15_projection_drift_status_v1.0.md) · [Master spec](../../build-brds/delta/01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md) (S4/S12, DEC-07) · [Functional workflow guide](../../build-brds/delta/materials-inventory-workflow/mw-functional-wf.md)  
**Tests:** `backend/tests/test_mw15_projection_drift.py`, `dashboard/lib/projection-health.test.ts`

---

## 1. Resolved rules and behaviour

| Area | Rule | Result |
|---|---|---|
| **Drift check API** | `GET /v1/inventory/projection-status` is `system_admin` only (resolved actor via `require_system_admin`/MW-13). Optional `material_id`/`location_id` filters; `limit` 1–1000 (default 200) and `offset` paginate drift items with `next_offset`. Compares `inventory_balances` (`on_hand`, `proposed_signed`, `new_quantity`, `used_quantity`) against ledger-derived totals (`inventory_transactions` approved + proposed). Returns `checked_at`, `in_sync`, `projection_status` (`in_sync`/`stale`), `checked_materials`, `checked_pairs`, `drift_count`, `drift_version` (hash of full drift state) and `items` with balance vs ledger values plus per-field `fields` diffs and `difference` (`ledger_on_hand − balance_on_hand`). Read-only for business data; records last-check metadata only. | Bounded, read-only check |
| **Drift item shape** | Each item carries `material_id`, `material_code`, `location_id`, `location_code` (or `Unassigned`), `balance_on_hand`, `ledger_on_hand`, `balance_proposed`, `ledger_proposed`, `balance_new_quantity`, `ledger_new_quantity`, `balance_used_quantity`, `ledger_used_quantity`, `difference`, and `fields: [{field, balance, ledger, difference}]`. Missing balance rows with ledger stock are reported as zero projected vs ledger (repair recreates them). Condition-bucket-only drift is reported even when `on_hand` matches. | Accurate diffs |
| **Honest availability status** | `InventoryProjectionCheck` (`0038`) records scope metadata: `scope_key` (`global`, `material:{id}`, `location:{id}`, `material_location:{m}:{l}`), `checked_at`, `in_sync`, `drift_count`, `checked_materials`, `drift_version`. Availability responses expose top-level `projection_status` and `projection_checked_at` chosen from the newest applicable check within **24h TTL** (specific scope wins ties; expired/no check → `unknown`, never false `in_sync`). Barcode/`MaterialWithAvailability` responses carry the same fields. `availability_stale` remains removed. | Honest status |
| **Repair API** | `POST /v1/inventory/projection-repair` is `system_admin` only. Body: optional `material_id`, `location_id`, `expected_drift_version`, required `reason` (trimmed 10–500 chars, server validated). Under material/balance row locks, snapshots before drift, checks `expected_drift_version` → `409 DRIFT_CHANGED` (no change) when stale, then calls `recompute_balances` for the scope in one transaction (`commit=False`); verifies post-repair drift is empty and writes per-affected-material audit `inventory.projection_repaired` with actor, reason, scope, before differences, after `ledger_changed: false`, corrected count, and `request_id`. Failure verification rolls back (`409 PROJECTION_REPAIR_FAILED`). No drift → `409 NO_DRIFT_DETECTED` with no audit repair event. Ledger rows/quantities are never modified. | Reasoned, preconditioned, audited repair |
| **Repair result / UI copy** | Returns `repaired`, `checked_at`, `scope`, `reason`, `before_drift_count`, `after_drift_count: 0`, `corrected_balances`, `recomputed_balances`, `ledger_changed: false`, `before`, `after: []`, `drift_version_after`. UI success states “Projection repaired — ledger unchanged; N balances corrected.” and displays the recorded reason. | Explicit ledger-unchanged messaging |
| **Audit visibility** | Repair events use entity `inventory_balance`, `entity_id` = material id, action `inventory.projection_repaired`; MW-11 material history shows the event with summary “Projection repaired — ledger unchanged; N balance(s) corrected … · reason: …”; MW-14 `/v1/audit` can filter by the action. | Visible in history/audit |
| **Dashboard panel** | System-admin-only `ProjectionHealthPanel` renders on `/inventory` and `/admin/config`; non-admin roles never see the panel/buttons and direct API calls still return 403. Status card shows **In sync** / **Drift detected: N items** / **Not checked**, last-checked time and a **Run check** button. Drift table shows material/location, projected vs ledger on hand, signed difference and other differing fields (with bounded next-page pagination). **Repair** opens a native `<dialog>` confirmation with scope, 10–500 char reason input, consequence copy (“Only projected balances are rebuilt from the immutable ledger; ledger movements are not changed. This action is audited.”), pending-disabled buttons and client+server validation. No Repair button when in sync or before a fresh check yields `drift_version`; checks never auto-repair. | S4/S12 admin panel |
| **Server action gates** | Every mutation server action repeats `requireRole(SYSTEM_ADMIN_ROLES)` and calls `apiGet`/`apiPost` with the session actor; backend re-resolves the actor and enforces the role. `DRIFT_CHANGED`/`NO_DRIFT_DETECTED` refresh the panel via a fresh check; `VALIDATION_FAILED`/`FORBIDDEN`/`ACTOR_REQUIRED` map to honest messages. | Defence in depth |
| **CLI / ops** | Existing `python -m app.cli rebuild-inventory-balances [--material-id …] [--check]` remains the ops fallback; `--check` now records last-check metadata and prints drift items/difference with exit 1 when drift exists. No automatic repair scheduler; repair is explicit and audited. | CLI preserved |
| **Accessibility** | Panel keyboard operable with native buttons/forms; native `<dialog>` modal traps/restores focus; `StatusPill` adds icon+text (`✓ In sync`, `▲ Drift detected`, `– Not checked`); success/error banners use `role="status"`/`role="alert"`; polite live region announces check/repair results; status heading receives focus after dialog close on repair/refusal. | Accessible feedback |

## 2. Updated workflow diagrams

### 2.1 Projection check and honest availability status

```mermaid
flowchart TD
    A["System admin opens /inventory or /admin/config"] --> B{"requireRole(SYSTEM_ADMIN_ROLES)"}
    B -->|non-admin| X["Panel not rendered; API 403 FORBIDDEN"]
    B -->|system_admin| C["Panel initial status from availability metadata<br/>(within 24h TTL, else unknown)"]
    C --> D["Admin clicks Run check"]
    D --> E["Server action repeats requireRole(SYSTEM_ADMIN_ROLES)<br/>GET /v1/inventory/projection-status?limit=200"]
    E --> F{"require_system_admin resolved actor (MW-13)"}
    F -->|missing actor| F1["401 ACTOR_REQUIRED"]
    F -->|non-admin| F2["403 FORBIDDEN"]
    F -->|system_admin| G["Fold ledger approved/proposed rows;<br/>compare on_hand/proposed/new/used per material-location"]
    G --> H["Record InventoryProjectionCheck metadata<br/>scope_key, checked_at, in_sync, drift_count, drift_version"]
    H --> I{"drift_count == 0?"}
    I -->|Yes| J["in_sync=true · UI: In sync + last checked<br/>No Repair button"]
    I -->|No| K["in_sync=false · UI: Drift detected: N items<br/>Drift table with balance vs ledger differences"]
    J --> L["Availability/scan returns projection_status from newest<br/>applicable check within 24h TTL (else unknown)"]
    K --> L
```

### 2.2 Reasoned repair and audit sequence

```mermaid
sequenceDiagram
    autonumber
    participant U as System admin (browser)
    participant P as ProjectionHealthPanel + server action
    participant API as /v1/inventory/projection-repair
    participant SVC as inventory service
    participant DB as inventory_balances + audit_log

    U->>P: Click Repair (only when drift table + drift_version present)
    P-->>U: Native dialog: scope, consequences, reason 10–500
    U->>P: Enter reason and Confirm repair
    P->>P: Client validate trimmed reason 10–500; pending disables button
    P->>API: POST {reason, expected_drift_version, material_id?, location_id?}
    API->>SVC: require_system_admin resolved actor + request_id
    SVC->>SVC: Validate reason 10–500; lock material/balance scope
    SVC->>DB: Snapshot before drift
    alt no drift
        SVC-->>P: 409 NO_DRIFT_DETECTED (no audit repair, no write)
        P->>P: Refresh check; show In sync; explain no repair needed
    else drift changed since check
        SVC-->>P: 409 DRIFT_CHANGED (no write)
        P->>P: Refresh check; show current drift table + refresh message
    else drift matches expected version
        SVC->>DB: recompute_balances(scope, commit=False) — projection rows only
        SVC->>SVC: Verify after drift empty (else rollback PROJECTION_REPAIR_FAILED)
        SVC->>DB: Insert audit inventory.projection_repaired<br/>(actor, reason, scope, before diffs, after, request_id)
        SVC->>DB: Update projection check metadata in_sync=true
        SVC->>DB: Commit one transaction; ledger untouched
        SVC-->>P: 200 before/after summary, ledger_changed=false, corrected_balances
        P-->>U: "Projection repaired — ledger unchanged; N balances corrected."
    end
```

### 2.3 Projection status selection (24h TTL)

```mermaid
stateDiagram-v2
    [*] --> unknown: no check row / older than 24h
    unknown --> in_sync: check finds no drift
    unknown --> stale: check finds drift
    in_sync --> stale: later check finds drift
    stale --> in_sync: later check clean or scoped repair
    in_sync --> unknown: 24h TTL expires
    stale --> unknown: 24h TTL expires
    stale --> stale: drift changes / DRIFT_CHANGED
```

## 3. Implementation summary

### Backend
- `app/db/models/inventory.py` + `__init__.py` — `InventoryProjectionCheck`
  metadata table (`scope_key` unique, optional material/location, `checked_at`,
  `in_sync`, `drift_count`, `checked_materials`, `drift_version`).
- `migrations/versions/0038_projection_checks.py` — adds
  `inventory_projection_checks` with unique scope key + index; reversible
  downgrade; `architecture/table_ownership.json` updated (47 tables).
- `app/services/inventory.py` — `recompute_balances(location_id=...)`,
  `PROJECTION_STATUS_TTL_HOURS = 24`, `_projection_scope_key`,
  `_projection_drift_snapshot` (grouped per-pair diffs + drift hash),
  `_record_projection_check`, `_projection_status_for` (newest relevant check
  within TTL, specific vs global tie priority), `projection_status`,
  `repair_projection` (reason validation, scope existence, row locks,
  before/after snapshots, `DRIFT_CHANGED` / `NO_DRIFT_DETECTED` /
  `PROJECTION_REPAIR_FAILED`, per-material audit, rollback), availability
  projection fields on availability and `MaterialWithAvailability`,
  `_audit_summary` case for `inventory.projection_repaired`.
- `app/api_schemas/inventory.py` — `ProjectionDriftFieldOut`,
  `ProjectionDriftItemOut`, `ProjectionStatusOut`, `ProjectionRepairRequest`,
  `ProjectionRepairScopeOut`, `ProjectionRepairOut`;
  `AvailabilityList`/`MaterialWithAvailability` projection fields.
- `app/api/v1/inventory.py` — `GET /v1/inventory/projection-status` and
  `POST /v1/inventory/projection-repair` with `require_system_admin` and
  request id forwarding.
- `app/cli.py` — `rebuild-inventory-balances --check` uses
  `projection_status`, records metadata and prints drift details with exit 1.
- `docs/openapi.json`, `contracts/openapi/*.yaml`,
  `architecture/api_contract_registry.json` (120 paths / 148 operations / 189
  schemas; 141 implemented operations), route matrix (149 routes; both new
  routes `require_roles` `system_admin`), registry partition test updated to
  148.

### Dashboard
- `domain/types.ts` — `ProjectionDriftField`, `ProjectionDriftItem`,
  `ProjectionStatus`, `ProjectionRepair*`; availability projection metadata.
- `lib/projection-health.ts` + tests — reason validation (10–500), status
  labels/titles/descriptions, quantity/difference/field summaries, API→panel
  mapping, live announcements, error mapping (`DRIFT_CHANGED`,
  `NO_DRIFT_DETECTED`, `VALIDATION_FAILED`, `FORBIDDEN`, `ACTOR_REQUIRED`,
  `PROJECTION_REPAIR_FAILED`), consequence copy.
- `app/(app)/inventory/projection-actions.ts` — `"use server"` action with
  `requireRole(SYSTEM_ADMIN_ROLES)`, check/repair intents, offset pagination,
  refresh-on-refusal, revalidation of inventory/config/audit paths.
- `components/ProjectionHealthPanel.tsx` — system-admin status card, Run check,
  drift table with next-page control, Repair modal dialog with reason and
  consequence copy, pending-disabled buttons, live status/error feedback and
  focus handling.
- `app/(app)/inventory/page.tsx` — renders panel only when
  `hasRole(session, SYSTEM_ADMIN_ROLES)` with metadata from the existing
  availability response; header anchor link for system admin only.
- `app/(app)/admin/config/page.tsx` — renders the panel for system admin with
  read-only availability metadata (never auto-checks on load).
- `components/StatusPill.tsx` — icon+text tones for `in_sync`/`stale`/
  `unknown`.
- `app/globals.css` — projection panel/status/table/dialog responsive styles.
- `infrastructure/dashboard-guards.test.ts` — action role-gate mapping for
  `projection-actions.ts` (`SYSTEM_ADMIN_ROLES`).
- `architecture/boundaries.json` — dashboard baseline updated to 123
  exceptions (new action infrastructure imports + component action import).

### Android
- No Android changes required for MW-15 (admin-only backend/dashboard feature;
  existing availability wire models remain compatible with additive top-level
  fields).

## 4. Traceability and validation evidence

| Spec validation step | Evidence |
|---|---|
| 1. System admin runs check on in-sync dataset → `in_sync=true`, `drift_count=0`, `checked_at` set; UI In sync/last checked, no Repair | `test_projection_status_unknown_then_in_sync_and_ttl` (initial unknown → check in sync, metadata row, UI title/label/description helper tests); panel renders In sync and `canRepair=false` when items empty |
| 2. Balance-row-only drift → check returns item with balance vs ledger difference; `projection_status=stale`; UI shows count/table | `test_drift_detection_diff_shape_filters_and_pagination`, `test_projection_status_handles_missing_balance_and_bucket_only_drift`; helper diff tests; panel drift table |
| 3. Non-admin (`master_data_admin`, `inventory_user`, field) → no panel; status/repair API 403 | `test_repair_role_gates_reason_precondition_success_audit_and_history` (403 status + repair for MDA/inventory/field, workload parity); panel rendered only inside `canManageProjection` system-admin branch; server action `requireRole(SYSTEM_ADMIN_ROLES)` |
| 4. Repair blank/short reason → 422; valid reason + confirm → balances rebuilt in one transaction, ledger unchanged, before/after diff, audit event with reason/diffs; subsequent check in sync; history/audit visible | `test_repair_role_gates_reason_precondition_success_audit_and_history` (blank/short/long 422, ledger rows snapshot unchanged, balance corrected, audit fields, MW-11 material history + MW-14 `/v1/audit`, recheck in sync) |
| 5. Drift changes between check/repair → `DRIFT_CHANGED` 409, UI refreshes, no silent repair; concurrent repairs serialize → second `NO_DRIFT_DETECTED` | `test_repair_role_gates_reason_precondition_success_audit_and_history` (stale expected version → 409 no write/no audit; second repair → 409 NO_DRIFT_DETECTED no extra audit); repair locks material/balance rows; action refreshes status on refusal |
| 6. No-drift repair → 409 `NO_DRIFT_DETECTED`, no audit repair event, no data change | Same test second-repair assertions; service checks before snapshot first and raises conflict without writes/audit |
| 7. Audit persistence injection → transaction rolls back, no partial balance update | `test_location_scope_repair_and_rollback_on_audit_failure` (audit.record raises; balance stays drifted 60, no audit row, metadata not marked in sync, `ledger_changed=false`) |
| 8. BFF/workload actor resolution: system_admin via dashboard can check/repair; service caller without actor denied | `test_repair_role_gates_...` (workload system_admin check 200; workload inventory 403; missing actor status + repair 401 ACTOR_REQUIRED); dashboard action uses `session.phone` and backend resolved actor |
| 9. Large dataset check bounded/paginated; last check time displayed; no N+1 | `limit` 1–1000 validation + `offset`/`next_offset` in `test_drift_detection_diff_shape_filters_and_pagination` (limit=1 pages); panel shows last checked and next drift page; snapshot batches material/location lookups; global fold reuses CLI path (background job deferred below) |
| 10. Accessibility: keyboard operable, dialog traps/restores focus, result/diff announced | Native buttons/forms/dialog (`showModal` focus + close restore), `StatusPill` icon+text, `role="status"` success + `role="alert"` errors, sr-only polite live region announcing check/repair, heading focus after dialog closes; helper tests for announcements/copy |

DB-16/DB-24; FR-050/FR-065; AUD-18; MP-13; WF-17/WF-18; DEC-07; DEC-05 migration check.

## 5. Verification

- Backend: `backend/tests/test_mw15_projection_drift.py` — **6 tests**
  covering unknown→in-sync/TTL expiry, drift shape/filters/pagination (incl.
  missing balance + condition-bucket drift), role/workload gates + reason +
  precondition + repair audit/history + no-drift, location-scope repair +
  rollback injection, migration 0038 upgrade/downgrade. Full backend suite:
  **524 passed** under `TZ=UTC` (two pre-existing local-vs-UTC date-window
  tests require UTC; `test_mw03_zero_stock.py` assertions updated for honest
  `projection_status` metadata fields).
- Dashboard: **182 tests passed in 23 files**, `npm run typecheck`,
  `npm run lint`, `npm run build` passed.
- Android: not changed for MW-15.
- Scripts/contracts: script tests **170 passed**; OpenAPI strict (120 paths /
  148 operations / 189 schemas), API contract registry (12 services, 141
  implemented operations, 148 total), service contracts current, contract
  parity, architecture boundaries (124 backend modules / 123 dashboard
  baseline exceptions, 0 new), PII scan (0 findings), route authorization
  matrix (149 routes), table ownership (47 tables), consumer contracts, doc
  counts.

## 6. Notes and deferred items

- **Global check scale:** `projection_status` reuses the existing ledger
  fold (`_fold_ledger` / CLI semantics) and returns paginated diff items with
  a bounded response (`limit` default 200, max 1000). A background full-scan
  job for very large ledgers was not added; the CLI remains the fallback and
  last-check metadata is stored per scope. This is deferred as an ops-scale
  optimization, not a correctness gap for the pilot dataset.
- **Repair scope UI:** the admin panel's Repair action repairs the entire
  checked global scope (with `expected_drift_version`); the API supports
  scoped `material_id`/`location_id` repair (used by tests/integrations) but
  no per-row repair button was added to keep the confirmation dialog and
  audit story simple.
- **Concurrency:** row locks (`SELECT … FOR UPDATE` on material and balance
  rows) serialize repairs on PostgreSQL; SQLite test runs are sequential. A
  concurrent second repair sees no drift and returns `NO_DRIFT_DETECTED`.
- **No auto-heal / no scheduler:** checks never rewrite balances; repair is
  manual and audited with a required reason and expected drift version.
- **Not bundled:** no movement creation UI (MW-01/18/19), no global audit
  viewer/export work (MW-14), no history tabs (MW-11), and no Android changes.
- **Browser axe/E2E** were not run in this environment; accessibility uses
  native controls/table/dialog semantics, icon+text status pills and ARIA live
  regions.
