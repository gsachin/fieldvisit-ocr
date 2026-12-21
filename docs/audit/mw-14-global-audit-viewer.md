# MW-14 — Global `/audit` Viewer with Safe CSV Export

**Type:** Implementation record + updated global audit workflow · **Date:** 2026-12-20 · **Issue:** MW-14 (Gate 4)  
**Decisions:** DEC-07 (audit scope, masking, append-only, retention, CSV formula safety), DEC-02/MW-05 (PRICE_ROLES/COST_ROLES masking), DEC-06 (CSV injection escaping)  
**Depends on:** [MW-11 audit read API/history](mw-11-audit-history.md), [MW-05 pricing masking](mw-05-pricing-masking.md), [MW-13 security](mw-13-ux-revalidation.md)  
**Specs:** [MW-14 issue](../../build-brds/delta/materials-inventory-workflow/MW-14_global_audit_viewer_v1.0.md) · [Master spec](../../build-brds/delta/01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md) (S12, DEC-07) · [Functional workflow guide](../../build-brds/delta/materials-inventory-workflow/mw-functional-wf.md)  
**Tests:** `backend/tests/test_mw14_audit_viewer_export.py`, `dashboard/lib/audit.test.ts`

---

## 1. Resolved rules and behaviour

| Area | Rule | Result |
|---|---|---|
| **Route & role gate** | `/audit` page (`requireRole(AUDIT_ROLES)`), `GET /v1/audit`, and `GET /v1/audit/export` allow only `master_data_admin` and `system_admin` (resolved actor via MW-13). `inventory_user`, `reporting_manager`, `field_visitor`, `website_admin` are redirected `/no-access` on the page and get `403 FORBIDDEN` from API/export/proxy. MW-11 `GET /v1/audit/entities/{entity}/{entity_id}` remains `INVENTORY_ROLES` for material/movement history tabs. | `MASTER_DATA_ROLES` global gate |
| **Entity scope** | `system_admin`: all audit entities. `master_data_admin`: material/inventory/stock/import/master-data entities (`material`, `inventory_transaction`, `inventory_balance`, `inventory_hold`, `stock_location`, `stock_transfer`, `import_batch`, `centre`, `model`, `service_type`, `equipment`) plus `audit_log` export events; users/tickets/other security entities are hidden from listings and explicit disallowed entity filters return `403`. | Role-scoped |
| **Filters** | Bookmarkable GET `/audit` and `/v1/audit` filters: `entity`, `entity_id` (UUID), `action` (exact or dot-namespace prefix; trailing `*` wildcard), `actor` (user UUID, phone or case-insensitive name substring), plus existing `actor_user_id`/`actor_phone`; `date_from`/`date_to` date inputs are interpreted as UTC day boundaries (`00:00:00Z`–`23:59:59.999999Z`); `limit` 50/100/200; cursor pagination preserved with next/previous/newest links; reset clears filters. Invalid cursor/UUID/date/range values return `422` with plain messages (UI validates before calling API). | Filtered & bookmarkable |
| **Table / detail** | Accessible table columns: **Time** (local display + UTC `<time title>` tooltip), **Actor** (name, roles, masked phone), **Action** (human label + raw code in detail), **Entity** (label + id with role-routed link to material/movement/ticket/centre/submission/models/service-types/equipment/users/audit), **Summary**, **Request ID** (copy button), **Details** toggle (`aria-expanded`/`aria-controls`). Expanded row shows masked Before/After JSON with copy buttons (long payloads scroll) and status-transition pill; no edit/delete actions. | Read-only table |
| **Masking** | Viewer and export reuse the MW-05 `pricing_visibility` rule recursively over before/after snapshots: price/GST null without `PRICE_ROLES`; cost/valuation (`cost_price_minor`, `received_cost_price_minor`, `valuation_minor`, `stock_value_minor`) null without `COST_ROLES`; `price_visible`/`cost_visible` flags returned per event. Sensitive keys (`pan`, `gstin`, phones, email, code ciphertext, password hash) are removed for non-system-admin readers (fixed to use the viewer's roles, not the event actor's). Summaries are generated from masked values; no hidden value appears in labels, summary, copy or CSV. | Role-masked everywhere |
| **CSV export** | `GET /v1/audit/export` (and BFF `/api/audit/export`) accepts the same filters/scope/masking as the viewer, without cursor/limit. Columns: `time_iso, actor_name, actor_role, action, entity, entity_id, summary, request_id, before_masked, after_masked` (JSON strings). UTF-8 CSV, all fields quoted, control characters stripped, and any cell beginning with `=`, `+`, `-`, `@`, tab, CR or LF (after trim) prefixed with `'`. Maximum **10,000** rows: exceeding returns `422 AUDIT_EXPORT_TOO_LARGE` with “Narrow the date range or add filters” guidance (no silent truncation). Headers: `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="audit-YYYYMMDDTHHMMSSZ.csv"`, `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`. | Safe bounded CSV |
| **Export audit** | Each successful export writes `audit.exported` on entity `audit_log` with actor, filter snapshot (actor phone masked), row count/limit, format — never before/after payloads or sensitive values. The event is visible in the viewer for system admin/MDA. Export does not mutate business data. | Audit trail |
| **Immutability / retention** | Audit log remains append-only: no PUT/PATCH/DELETE routes or UI controls. UI states retention note: append-only, 7-year retention (`AUDIT_RETENTION_YEARS=7`, configurable; purge job out of scope). Stable order `(created_at DESC, id DESC)`. | Read-only |
| **Performance** | Uses MW-11 read indexes (`(entity, entity_id, created_at)`, `action`, `actor_user_id`, `created_at`); page serialization batch-loads actor users/roles and transaction/material context (no per-row N+1); export query is bounded at 10,001 candidates. | Indexed/batched |
| **Navigation** | Added `AUDIT_ROLES` constant; sidebar **Audit** link and `/audit` route access only for `master_data_admin`/`system_admin` (hidden for inventory/reporting/field/website). Proxy checks the same role gate, allow-lists filters, forwards actor, sets private/no-store/nosniff headers, and surfaces backend errors (e.g. too-large) to the export button. | Role-filtered nav |

## 2. Updated workflow diagrams

### 2.1 Global audit viewer and export flow

```mermaid
flowchart TD
    U["Admin / MDA opens /audit or /v1/audit"] --> G{"requireRole / require_master_data<br/>(MW-13 resolved actor)"}
    G -->|system_admin| ALL["All audit entities"]
    G -->|master_data_admin| SUB["Permitted entities:<br/>material / inventory / stock / import /<br/>centre / model / service_type / equipment / audit_log"]
    G -->|inventory_user, reporting_manager, field, website| DENY["403 FORBIDDEN / redirect /no-access"]
    ALL --> F["Apply entity/entity_id/action(prefix)/actor/UTC dates<br/>cursor + limit 50/100/200"]
    SUB --> F
    F --> M["Recursive MW-05 masking + sensitive-key redaction<br/>(viewer role, not event actor)"]
    M --> V["Viewer table: local time + UTC tooltip, actor/role,<br/>action, entity link, summary, request_id, expandable before/after"]
    V --> X["Export filtered CSV via /api/audit/export proxy"]
    X --> XR{"Proxy role gate + allow-listed filters<br/>+ actor forwarding"}
    XR -->|allowed| E["GET /v1/audit/export"]
    E --> R{"More than 10,000 rows?"}
    R -->|Yes| R1["422 AUDIT_EXPORT_TOO_LARGE<br/>narrow date range / add filters"]
    R -->|No| C["Serialize masked rows → quote-all CSV<br/>strip controls; prefix ' for = + - @ tab CR LF"]
    C --> A["Write audit.exported (filters, row count; no payload)"]
    A --> H["Private, no-store, nosniff attachment CSV"]
```

### 2.2 Export security and audit sequence

```mermaid
sequenceDiagram
    autonumber
    participant U as System admin / MDA (browser)
    participant P as /audit page + AuditExportButton
    participant B as BFF /api/audit/export
    participant API as /v1/audit/export
    participant SVC as inventory audit export service
    participant DB as audit_log + business tables

    U->>P: Apply filters (bookmarkable URL) and click Export
    P->>B: GET /api/audit/export?entity=…&action=…&actor=…&date_from=…&date_to=…
    B->>B: Session + AUDIT_ROLES gate; allow-list filters
    B->>API: Forward filtered query + actor headers (MW-13)
    API->>SVC: require_master_data resolved actor
    SVC->>DB: Same scoped/masked query as viewer, LIMIT 10001
    alt > 10,000 rows
        SVC-->>API: 422 AUDIT_EXPORT_TOO_LARGE
        API-->>P: Plain error message surfaced in button alert
    else bounded
        SVC->>SVC: Mask before/after for viewer role + generate safe summary
        SVC->>SVC: Build quote-all CSV; strip controls; prefix ' on formula-leading cells
        SVC->>DB: Insert audit.exported (filters, row_count, no sensitive payload)
        API-->>B: text/csv; charset=utf-8 attachment + private/no-store/nosniff
        B-->>P: Streamed CSV (same private headers)
        P-->>U: Download + "Export downloaded." status
    end
```

## 3. Implementation summary

### Backend
- `app/api/v1/audit.py` — global `GET /v1/audit` and `GET /v1/audit/export`
  behind `require_master_data` with `actor` filter; `GET /v1/audit/entities/...`
  remains `require_inventory`; export returns quote-all CSV response with
  private/no-store/nosniff headers and safe filename.
- `app/services/inventory.py` — `AUDIT_MDA_ENTITIES`, `AUDIT_EXPORT_ROW_LIMIT`
  (10,000), shared `_build_audit_query` / `_serialize_audit_rows`,
  actor term matching (UUID/phone/name), `audit_events_to_csv`,
  `export_audit_events`, viewer-role sensitive redaction fix,
  `audit.exported` audit record.
- `docs/openapi.json`, `contracts/openapi/*.yaml`,
  `architecture/api_contract_registry.json` (118 paths / 146 operations / 183
  schemas; 139 implemented operations), route matrix (147 routes; global
  `/v1/audit` and export gated to master_data_admin/system_admin), registry
  partition test updated to 146.

### Dashboard
- `domain/access.ts` + `infrastructure/auth.ts` — `AUDIT_ROLES`; Audit nav
  link and `/audit` route access; access tests updated.
- `domain/types.ts` — existing `AuditEvent`/`AuditEventList` reused.
- `lib/audit.ts` + tests — entity labels/links, bookmarkable filter parsing
  (UUID/date/range/cursor validation, UTC day boundaries), page/API/export
  query builders, BFF export allow-list, entity/ticket links.
- `components/AuditViewer.tsx` — accessible audit table with expandable
  masked before/after JSON, request-ID + JSON copy buttons, status transition
  pills, local time + UTC tooltip, entity links.
- `components/AuditExportButton.tsx` — idempotent GET download button with
  pending/disabled state, download confirmation and error alert (e.g.
  too-large guidance).
- `app/(app)/audit/page.tsx` — `AUDIT_ROLES` page, bookmarkable filter form
  (entity/entity_id/action/actor/dates/limit), reset, retention note, empty/
  error states, cursor next/prev preserving filters, same-filter export.
- `app/api/audit/export/route.ts` — BFF proxy with role gate, filter
  allow-list, actor forwarding, private/no-store/nosniff headers.
- `app/globals.css` — audit table/toolbar/detail styles.
- `architecture/boundaries.json` — dashboard baseline entries for the new
  audit page's API/auth infrastructure imports (120 baseline exceptions).

### Android
- No Android changes required for MW-14 (dashboard audit viewer/export only).

## 4. Traceability and validation evidence

| Spec validation step | Evidence |
|---|---|
| 1. System admin `/audit` sees all entities; filters/pagination/reset/bookmarks work | Backend `test_global_audit_role_matrix_entity_scope_and_masking` (all entities visible) and `test_global_audit_actor_filter_dates_and_pagination`; dashboard filter/page/query helpers + `/audit` page |
| 2. MDA sees permitted entities only; price/GST/cost visible per roles; users/security hidden/denied | Same role test (MDA entity set, 403 on user/ticket, sensitive keys stripped, cost/price present) |
| 3. Inventory/reporting/field/website denied page/API/export; nav absent; no direct URL leak | Backend 403 assertions for `/v1/audit` + `/v1/audit/export`; dashboard `AUDIT_ROLES` nav/route tests; proxy role gate |
| 4. Masking in before/after/summary/export; no hidden cost leak | `test_global_audit_role_matrix_entity_scope_and_masking`, `test_audit_export_csv_...`, `test_audit_csv_helpers_mask_future_role_and_neutralise_cells`; MW-11 mask tests |
| 5. Export filters match viewer; masked values; headers; formula escaping (`= + - @ tab CR LF`); control chars stripped; >10k rejected clearly | `test_audit_export_csv_headers_formula_escaping_masking_and_audit`, `test_audit_export_bounds_invalid_filters_and_no_write_methods`, `test_audit_csv_helpers_...` |
| 6. Export writes `audit.exported` (actor/filter/count, no payload), visible in audit; no business mutation | Export test asserts audit.exported row/after filters/row_count, no sensitive payload, Material count unchanged, viewer visibility |
| 7. Append-only; no edit/delete; retention note | No PUT/PATCH/DELETE routes (405 tests); UI has no edit/delete controls and shows 7-year retention note; `audit_retention_years == 7` |
| 8. Stable cursor pagination with simultaneous inserts; invalid cursor/filter 422; UTC boundaries | Backend pagination test (ordering/cursor), invalid cursor/UUID/range 422; helper date boundary tests (`T00:00:00Z`/`T23:59:59.999999Z`) |
| 9. Entity links route to detail where accessible; inaccessible denied appropriately | `AuditViewer` entity/ticket links + helper tests; page matrix tests (`/audit` access); existing page guards deny wrong roles |
| 10. BFF/workload actor resolution; proxy forwards actor; no global scope | Backend workload MDA/sys parity + missing actor 401/403 inventory; proxy uses `fetchBinaryFile(path, session.phone)`; dashboard access/proxy helpers |
| 11. Accessibility/keyboard; filters/table/diff expandable with aria-expanded; empty/error/download feedback | Native form controls/table, Details button `aria-expanded`/`aria-controls`, hidden detail row, copy/status live regions, role=alert error banners, export pending/disabled + confirmation/error status |

DB-24; FR-033/065; AUD-17/AUD-18; MP-13; WF-17/WF-18; DEC-07.

## 5. Verification

- Backend: `backend/tests/test_mw14_audit_viewer_export.py` — **5 tests**
  covering role matrix/entity scope/masking/workload parity, actor/date/
  pagination filters, CSV export headers/formula escaping/masking/audit.exported,
  export bounds/invalid filters/no write methods, masked CSV helpers.
  Full backend suite: **518 passed** under `TZ=UTC` (two pre-existing
  date-window tests fail only when local date differs from backend UTC date).
- Dashboard: **176 tests passed in 22 files**, `npm run typecheck`,
  `npm run lint`, `npm run build` passed.
- Android: not changed for MW-14.
- Scripts/contracts: script tests **170 passed**; OpenAPI strict (118 paths /
  146 operations / 183 schemas), API contract registry (12 services, 139
  implemented operations), service contracts current, contract parity,
  architecture boundaries (120 dashboard baseline exceptions), PII scan, route
  authorization matrix (147 routes), table ownership (46 tables), consumer
  contracts, doc counts.

## 6. Notes and deferred items

- **Tightened global gate:** MW-14 restricts global `GET /v1/audit` and
  `GET /v1/audit/export` to `MASTER_DATA_ROLES`; MW-11
  `GET /v1/audit/entities/{entity}/{entity_id}` stays available to
  `INVENTORY_ROLES` for material/movement history tabs. The MW-11 test was
  updated accordingly.
- **Export masking:** only `master_data_admin`/`system_admin` can export in
  this policy; both hold `PRICE_ROLES`, and only `COST_ROLES` holders see
  cost. The same masking serializer/CSV builder is unit-tested with a
  price/cost-hidden visibility for future role changes so values stay masked
  and summaries/CSV never leak.
- **MDA master-data entity set:** includes `centre`, `model`, `service_type`,
  `equipment` and `audit_log` export events in addition to inventory/stock/
  import entities; tickets, users, submissions, verification and
  commercial entities require `system_admin`.
- **No PDF/Excel export, no MFA, no external compliance retention export**:
  CSV only with 10,000-row bound; purge job remains out of scope; drift status
  and repair remain **MW-15**.
- **Browser axe/E2E** were not run in this environment; accessibility is
  implemented with native controls/table semantics, `aria-expanded`/
  `aria-controls`, live status/alert regions and UTC tooltips.
