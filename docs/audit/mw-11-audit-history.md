# MW-11 — Audit Read API and Material/Movement History (MVP)

**Type:** Implementation record + updated audit-history workflow · **Date:** 2026-12-20 · **Issue:** MW-11 (Gate 3)  
**Decisions:** DEC-07 (audit scope, masking, immutability, retention, pagination), DEC-02/MW-05 (PRICE_ROLES/COST_ROLES masking)  
**Depends on:** [MW-05 pricing masking](mw-05-pricing-masking.md), [MW-13 security](mw-13-ux-revalidation.md), [MW-10 approval notifications](mw-10-approval-notifications.md)  
**Specs:** [MW-11 issue](../../build-brds/delta/materials-inventory-workflow/MW-11_audit_read_api_history_tab_v1.0.md) · [Master spec](../../build-brds/delta/01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md) (S3/S6, DEC-07) · [Functional workflow guide](../../build-brds/delta/materials-inventory-workflow/mw-functional-wf.md)  
**Tests:** `backend/tests/test_mw11_audit_history.py`, `dashboard/lib/audit.test.ts`

---

## 1. Resolved rules and behaviour

| Area | Rule | Result |
|---|---|---|
| **Audit read API** | New read-only router: `GET /v1/audit` and `GET /v1/audit/entities/{entity}/{entity_id}`. Response `{items: AuditEventOut[], next_cursor}` with `id`, `created_at`, `entity`, `entity_id`, `action`, `actor_user_id`, `actor_name`, `actor_phone_masked`, `actor_roles`, `before`, `after`, `request_id`, `summary`, `price_visible`, `cost_visible`. No write methods exist. | Read-only |
| **Roles / entity policy** | `require_inventory` (MW-13 resolved actor) → `INVENTORY_ROLES` only. `reporting_manager`, `field_visitor`, `website_admin` → `403 FORBIDDEN`; workload/service caller without actor → `401 ACTOR_REQUIRED`; workload with actor matches the same user's JWT result. `system_admin` may read all audit entities; `master_data_admin`/`inventory_user` are restricted to `material`, `inventory_transaction`, `inventory_balance`, `inventory_hold`, `stock_location`, `stock_transfer`, `import_batch` (other entities → `403`). | Role gate + entity allow-list |
| **Masking (DEC-07/MW-05)** | Recursive masking over `before`/`after`, including nested transaction snapshots: when `PRICE_ROLES` lacks price visibility, `unit_price_minor`/`gst_rate_bp` become `null`; when `COST_ROLES` lacks cost visibility, `cost_price_minor`, `received_cost_price_minor`, `valuation_minor`, `stock_value_minor` become `null`; `price_visible`/`cost_visible` emitted per event. `inventory_user` sees sale price/GST, never cost/valuation. Non-system-admin readers also have sensitive keys removed (`pan`, `gstin`, phones, email, code ciphertext, password hash). | Masked read |
| **Summaries** | Human-readable `summary` generated at read time from the masked before/after values (no rewrite/backfill of audit rows): material create/update/deactivate/reactivate with field diffs (`sale price ₹123.45 → ₹150.00`), image upload/remove, threshold change, movement proposed/opened/received/approved/rejected/override (reason, projected_before, override_reason), holds, transfers, locations, imports. Masked values are omitted/`—`, never rendered in copy; raw action codes are not used as the summary. | Safe copy |
| **Material entity history** | `/v1/audit/entities/material/{id}` includes material master rows plus related `inventory_transaction` (by transaction material), `inventory_hold`, `inventory_balance` and `stock_transfer` audit rows, ordered newest first. Generic `/v1/audit?entity=material&entity_id=…` remains exact-entity. | Related history |
| **Movement history** | `/v1/audit/entities/inventory_transaction/{id}` returns proposal + decision + override rows with actor/time/status transition/comment/reason; enrichment from the transaction supplies material code/quantity/location context for summary copy. Rejected movement shows the MW-17 reason; override shows `projected_before` and `override_reason`; pending notification/no-approver audits remain visible. | Timeline |
| **Filters / pagination** | Filters: `entity`, `entity_id`, `action` (exact or namespace prefix; trailing `*` wildcard), `actor_user_id`, `actor_phone`, `date_from`/`date_to` (UTC), `cursor`, `limit` (default 50, max 200). Invalid cursor, UUID, or inverted date range → `422`. Stable order `(created_at DESC, id DESC)` with keyset cursor via existing pagination helper. | `{items,next_cursor}` |
| **Immutability / retention** | Audit log stays append-only; no PUT/PATCH/DELETE endpoints; audit reads write no audit rows (no recursive audit). Retention is documented/configured as `AUDIT_RETENTION_YEARS=7` (purge job out of scope). Historical audit rows are not rewritten; summaries are generated on read. | Append-only |
| **Write coverage** | Verified existing writes without adding duplicate actions: material image PUT/DELETE (`material.image_updated` with operation upload/delete), deactivate/reactivate + default-location change (`material.updated`), location create/update (`stock_location.created/updated`), import validate/complete/fail (`import.validated/completed/failed` + row-level `material.created` with `request_id=import:{batch_id}`). All visible through the read API. | Covered |
| **Dashboard S3 Material history** | Material detail gains **Overview | History** tabs (`?tab=history`). History lists chronological role-masked events with actor name/roles/masked phone, local time with UTC tooltip, summary, status-transition pill, expandable before/after JSON, copyable request ID, links to movement/material/ticket, cursor “Older events” pagination, empty “No history yet” and alert error/retry. Read-only; no movement creation added. | UI |
| **Dashboard S6 Movement history** | Movement detail adds a **History** panel with proposal/decision/override timeline, expandable before/after, links to Material history, and cursor pagination; page still gates `INVENTORY_ROLES`. | UI |
| **Accessibility** | Native `<button>` row toggles with `aria-expanded`/`aria-controls`; panels hidden when collapsed; timestamps in `<time datetime>` with UTC `title`; error banners `role="alert"`, empty/copy status announced; links and copy button keyboard operable. | UI |

## 2. Updated workflow diagrams

### 2.1 Role-gated masked audit read

```mermaid
flowchart TD
    A["GET /v1/audit or /v1/audit/entities/{entity}/{id}"] --> B["require_inventory (MW-13 resolved actor)"]
    B -->|missing actor| B1["401 ACTOR_REQUIRED"]
    B -->|reporting_manager / field / website| B2["403 FORBIDDEN"]
    B -->|inventory_user / master_data_admin / system_admin| C["Apply entity policy<br/>admin: all entities<br/>others: inventory/stock/import entities"]
    C -->|disallowed entity| C1["403 FORBIDDEN"]
    C --> D["Build keyset query<br/>entity / entity_id / action / actor / UTC dates<br/>ORDER BY created_at DESC, id DESC"]
    D --> E["Decode cursor + limit <= 200"]
    E --> F["Load page + actor names/roles<br/>+ transaction/material context for summaries"]
    F --> G["Recursive MW-05 masking:<br/>price/GST per PRICE_ROLES, cost/valuation per COST_ROLES<br/>+ strip sensitive keys for non-system-admin"]
    G --> H["Generate summary from masked before/after"]
    H --> I["Return {items, next_cursor} + price_visible/cost_visible"]
    I --> J["No audit row written (read-only, no recursion)"]
```

### 2.2 Material/movement history data flow in the dashboard

```mermaid
sequenceDiagram
    autonumber
    participant U as Inventory role user
    participant P as Material/Movement detail page
    participant API as /v1/audit/entities/{entity}/{id}
    participant SVC as inventory audit read service
    participant DB as audit_log + inventory tables

    U->>P: Open Material detail → History tab (?tab=history)
    P->>API: GET /v1/audit/entities/material/{id}?limit=50&cursor=...
    API->>SVC: require_inventory resolved actor
    SVC->>DB: Query material audit rows + related transaction/hold/balance/transfer rows
    SVC->>SVC: Mask before/after + generate summaries for caller role
    API-->>P: AuditEventList (masked)
    P-->>U: Expandable history rows, links to /inventory/{txn}, ticket, material; Older events cursor

    U->>P: Open Movement detail
    P->>API: GET /v1/audit/entities/inventory_transaction/{id}?limit=50
    API-->>P: Proposal + decision/override timeline (masked)
    P-->>U: History panel + link to Material history (?tab=history)
    Note over P,API: Read-only calls; no audit rows are created by viewing history.
```

## 3. Implementation summary

### Backend
- `app/db/models/control.py` — `AuditLog` read indexes: composite
  `(entity, entity_id, created_at)`, `action`, `actor_user_id`.
- `migrations/versions/0037_audit_read_indexes.py` — creates/drops read
  indexes; no data rewrite.
- `app/api_schemas/audit.py` — `AuditEventOut`, `AuditEventList`.
- `app/api/v1/audit.py` + `app/api/v1/__init__.py` — `GET /v1/audit`,
  `GET /v1/audit/entities/{entity}/{entity_id}` behind resolved-actor
  `require_inventory`.
- `app/services/inventory.py` — recursive MW-05 masking + sensitive-key
  redaction, masked human-readable summaries, phone masking/actor role
  batch lookup, entity/role policy, action exact/prefix filtering, actor/date
  filters, keyset cursor pagination, related material history query.
- `app/config.py`, `backend/.env.example` — `AUDIT_RETENTION_YEARS=7`.
- `docs/openapi.json`, `contracts/openapi/*.yaml`,
  `architecture/api_contract_registry.json` (117 paths / 145 operations / 183
  schemas; 138 implemented operations), route authorization matrix (146
  routes), registry partition test updated to 145.

### Dashboard
- `domain/types.ts` — `AuditEvent`, `AuditEventList`.
- `lib/audit.ts` + tests — entity/ticket links, actor label/roles, UTC
  tooltip, payload formatting, history query helper.
- `components/AuditHistory.tsx` — accessible expandable event rows with
  before/after snapshots, copyable request ID, status transition pill, local
  time + UTC tooltip, entity/ticket links, empty state.
- `app/(app)/inventory/materials/[id]/page.tsx` — Overview/History tabs,
  server-side fetch of material history with cursor pagination/error/empty
  states (page gate stays `INVENTORY_ROLES`).
- `app/(app)/inventory/[id]/page.tsx` — read-only History panel with
  proposal/decision/override timeline, Material history link, cursor
  pagination/error/empty states.
- `app/globals.css` — panel tabs and audit history styles.

### Android
- No Android changes required for MW-11 (dashboard-only history UI per spec;
  Android material proposal receipt was delivered in MW-10).

## 4. Traceability and validation evidence

| Spec validation step | Evidence |
|---|---|
| 1. MDA create/edit/deactivate material → History shows actor/time/before/after including price/GST/chargeable/cost/min/location/active | `test_material_history_role_masking_and_coverage` (material.created/updated snapshots, deactivated/reactivated summaries, image, request ID, actor/role/phone mask) |
| 2. Inventory user sees price/GST per PRICE_ROLES, cost masked/restricted, no cost in summary, sensitive keys stripped | Same test (inventory_user `cost_price_minor`/nested `received_cost_price_minor` null; cost digits absent from JSON/summaries; nested receipt snapshot masked) + `test_sensitive_keys_and_future_price_masking` |
| 3. Reporting manager/field/website audit API/history denied; no data | Same test: 403 for `/v1/audit` and entity history; workload no actor 401; workload actor equals JWT output |
| 4. Movement approve/reject/override History shows proposal/decision actor/time/comment/reason/projected_before/override_reason; material history includes related transactions; links work | `test_movement_reject_override_and_related_material_history`; dashboard `AuditHistory` entity links + material/movement cross-links |
| 5. Rejected movement shows MW-17 reason to authorised viewers | Same test (`inventory.rejected` after.comment/reason + summary) |
| 6. `/v1/audit` filters entity/entity_id/action/actor/date, cursor default 50/max 200, invalid cursor/UUID/range 422, ordering `(created_at DESC, id DESC)` | `test_audit_filters_pagination_ordering_immutability_and_no_recursion` (65-row pagination, combined filters, wildcard/prefix/exact action, invalid inputs) |
| 7. BFF/workload actor parity and fail-closed | `test_material_history_role_masking_and_coverage` workload MDA/inv equality + missing actor 401 |
| 8. Immutability: no write endpoints, read creates no audit rows, retention documented | Same pagination test (PUT/PATCH/DELETE/POST 405; row count unchanged; `audit_retention_years == 7`; config/env + audit doc) |
| 9. Coverage: image PUT/DELETE, deactivate/reactivate, default-location change, location update, import completed visible in history | `test_material_history_role_masking_and_coverage`; `test_import_events_visible_in_audit_history` (import.validated/completed + row-level material.created request_id); no missing audit writes required |
| 10. Accessibility keyboard/aria-expanded/local time + UTC tooltip/empty/error states | `AuditHistory` native button aria-expanded/aria-controls, `<time datetime title="UTC: …">`, role=alert/status; helper tests; browser axe/E2E not run |

DB-24; FR-033/065; AUD-17/AUD-18; MP-13; WF-17/WF-18; DEC-07.

## 5. Verification

- Backend: `backend/tests/test_mw11_audit_history.py` — **6 tests** covering
  role/masking/coverage history, sensitive-key/future-price masking, movement
  reject/override/related material history, filters/pagination/ordering/
  immutability/no-recursion, import event history, migration 0037
  upgrade/downgrade. Full backend suite: **513 passed** under `TZ=UTC` (two
  pre-existing date-window tests fail only when local date differs from
  backend UTC date).
- Dashboard: **171 tests passed in 22 files**, `npm run typecheck`,
  `npm run lint`, `npm run build` passed.
- Android: not changed for MW-11 (previous MW-10 `:app:testDebugUnitTest`
  build successful).
- Scripts/contracts: script tests **170 passed**; OpenAPI strict (117 paths /
  145 operations / 183 schemas), API contract registry (12 services, 138
  implemented operations), service contracts current, contract parity,
  architecture boundaries, PII scan, route authorization matrix (146 routes),
  table ownership (46 tables), consumer contracts, doc counts.

## 6. Notes and deferred items

- **Global `/audit` viewer + CSV export** remain **MW-14** (per spec); this
  issue delivers the read API and Material/Movement history tabs only.
  Projection drift/repair remains **MW-15**.
- **Historical missing audit rows** cannot be reconstructed; no backfill is
  performed. Summaries are generated at read time; existing audit action names
  are preserved.
- **Entity policy:** non-admin audit readers see only inventory/material/stock
  entities; `system_admin` has full audit read (all entities) without the
  global viewer UI. Sensitive keys are stripped for non-system-admin readers;
  cost/valuation masking follows `COST_ROLES` for all roles.
- **Retention:** `AUDIT_RETENTION_YEARS=7` is documented/configured; purge job
  is out of scope for MW-11.
- **Browser axe/E2E** were not run in this environment; automated backend
  masking/pagination tests and dashboard helper tests passed, and the history
  UI uses native interactive controls.
