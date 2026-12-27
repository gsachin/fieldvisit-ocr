# Grid Design — Column Sorting and Uppercase Headers (All Web Grids)

- **Date:** 2026-12-27
- **Repository / branch:** `D:\Guruji\fieldvisit-ocr-local`, `manual-qa-fix`, HEAD `67879bf`.
- **Status:** Phase 1 (analysis) + Phase 2 (design) complete — **awaiting approval before any code change**.
- **Instruction basis:** explicit user task "Column sorting and uppercase headers for all web grids" (2026-12-27). This task is not a QA tracker bug; `docs/qa-review/remediation-status.csv`, `review_results.jsonl` and historical workbooks are not edited. Next sequential progress batch number is **Batch 162** (last recorded entry is Batch 161).
- **Source of truth:** live code at HEAD `67879bf` (dashboard, backend routes/services/models/migrations, `app/globals.css`); handoff/LLD claims were not relied on where code differs.

---

## 0. Scope, conventions and shared behaviour

### 0.1 What counts as a grid

A **grid** is any tabular data display in `dashboard/`: semantic `<table>` or div/CSS-grid "tables" (`.table` / `.table-head` / `.table-row`, `.ledger` / `.ledger-head` / `.ledger-row`, `.queue` / `.queue-head` / `.queue-row`, ARIA `role="table"`, import preview/result grids), including nested detail sub-tables, panels, report tabs and import previews.

**Excluded from column sorting** (listed for completeness in §1.3):
- Forms, editable line editors and key–value `<dl>`/`kv` panels.
- Stat/summary cards and charts.
- Card/list surfaces with no column headers: materials master cards, notification inbox cards, equipment review scan list, equipment history cards, `AuditHistory` article lists, service-type accordions, admin user/team edit panels, ticket material `<ul>`, evidence/`AttachmentGrid` gallery.
- Structural/reference tables (`DiffTable` record diff, import field guide) — proposed non-sortable; headers still uppercased. **Open question Q2.**
- Cursor pagination exists on most server lists; no `sort=` or `aria-sort` exists anywhere in dashboard code today. Only `/centres` (URL `sort` select, 5 values) and `/queue` (URL `order=oldest|newest`) have any sort control.

### 0.2 Shared sorting/header solution (one implementation)

Planned shared pieces (details in §4.1):
1. `dashboard/lib/grid-sort.ts` — pure helpers: parse/validate allow-listed sort values, toggle direction, build URL that preserves all current params and removes only the affected grid's cursor/page/trail, `aria-sort` mapping, null-last stable comparators for server-render and client-in-memory sorts.
2. `dashboard/components/ui/GridSortHeader.tsx` (link mode, usable from server and client components) and `dashboard/components/ui/GridSortHeaderButton.tsx` (`"use client"`, button mode for client-local state, e.g. projection panel). Shared `GridHeadCell` renders non-sortable headers. Every header cell (sortable and not) uses the shared `.grid-th` class.
3. `dashboard/components/ui/GridMobileSort.tsx` — compact no-JS sort control shown at the breakpoint where a grid's header row is hidden on narrow screens.
4. `app/globals.css` — shared uppercase header style (`.grid-th { text-transform: uppercase; letter-spacing: 0.04em; }`), sort-link/indicator styles, focus states, mobile-sort styles, and narrow-screen rules that keep existing card/stacked layouts intact.

Rules applied to every grid:
- **Every data column** sorts ascending and descending. Only action/link-to-open/chevron/checkbox/icon-only columns (`Open`, `Action`, `Select`, `Details` expander, blank chevron) are non-sortable. `#` line-number columns remain sortable (numeric `line_no`).
- **Visible indicator**: active column shows ▲ (ascending) or ▼ (descending); inactive sortable columns show a subtle ↕ affordance. Indicators are `aria-hidden`; the header link/button accessible name states the action/state, and **`aria-sort="ascending" | "descending" | "none"`** is set on every sortable `th`/`role="columnheader"` (omitted on non-sortable headers).
- **Uppercase via shared style only**: DOM header text and API field names are unchanged; CSS `text-transform: uppercase` on the shared class renders headers uppercase (existing `data-label` mobile card labels stay uppercase).
- **Sort by displayed value**: linked names sort by name text (never UUID); composite/derived columns map to the documented displayed primary key (§2); server/API sorts on the underlying DB columns/joins; no sort by UUID where the displayed value is a name.
- **Empty values last in both directions**: underlying null/blank/missing values sort last in ascending and descending; displayed placeholders (`—`, `No ticket`, `Unassigned`, `Unknown`) are display fallbacks, not literal sort text (unless the placeholder is the displayed primary value of a derived key, documented per column). Ties fall back to the unique row id (or unique code) in the same direction; text compare is case-insensitive.
- **URL state**: sort is in the URL. Convention: one allow-listed `sort` value per grid (`<key>_asc` / `<key>_desc`, plus legacy values where they already exist: centres `newest`/`oldest`/`name_asc`/`name_desc`/`updated`; queue retains `order=oldest|newest` compatibility). Default sort is omitted from the URL. Clicking a header toggles asc↔desc (first click = ascending unless listed otherwise). **Changing sort resets that grid's cursor/page/trail and preserves every other query param** (search, filters, tabs, view, other grids' cursors/sort). Pager links, filter forms and tabs are extended to carry the grid's sort param where missing.
- **Paginated grids sort on the server across the full filtered dataset** (backend sort parameter + sort-specific keyset cursor with stable tie-breaker; the projection panel uses its existing server offset paging and resets offset to 0). No paginated grid is ever sorted from the loaded page. Non-paginated complete lists are sorted on the server (in-page SSR over the full response); only full non-paginated client-held arrays may use client-in-memory sort (`ProjectionHealthPanel` remains server-action sorted because it is offset-paginated).
- **Role scope and masking enforced in the backend**: scope filters run before sort; role/masking checks happen on the backend for sort fields, not only in the UI. A caller cannot sort by a field they cannot see (price/cost/masked payload); masked columns sort by their **masked display representation only** (never raw hidden digits/fields). Unknown or forbidden sort values return 422 `VALIDATION_FAILED` (`field: sort`) or, for recognised-but-not-permitted price/cost sorts, 403 `SORT_FIELD_FORBIDDEN` (recommended — Q7).
- **Reference pattern**: `GET /v1/centres` (`CENTRE_SORTS`, allow-listed values, 422 on unknown sort, sort-specific keyset cursor with `id` tie-breaker, `total_count`) as described in §4.2.

---

## 1. Grid inventory

### 1.1 Operations, commercial, reports, notifications and audit

| ID | Grid / panel | Route | Source file (lines) | API endpoint(s) | Roles (page / backend) | Pagination | Current sorting | Status |
|---|---|---|---|---|---|---|---|---|
| OPS-1 | Centre directory | `/centres` | `app/(app)/centres/page.tsx:288-341`, helper `lib/centres-list.ts` | `GET /v1/centres?limit=100&status=&q&district&pin&sort&cursor` | `CENTRE_ROLES` (page); backend `CENTRE_READ_ROLES` (incl. `field_visitor`) | Cursor 100 + `total_count`; `page` label only | URL `sort` select: `newest` (default), `updated`, `name_asc`, `name_desc`, `oldest`; backend allow-list + keyset cursor | Planned — extend existing API sort + add headers/aria-sort |
| OPS-2 | Centre approvals queue | `/queue` | `app/(app)/queue/page.tsx:400-562`; helper `lib/queue.ts` | `GET /v1/change-requests?status&order&kind&q&requester_phone&centre_id&limit=50&cursor` + `/v1/change-requests/{id}` (decided banner) | `APPROVER_ROLES`; backend `require_actor`, approver scope else own | Cursor 50 + per-status `counts` | URL `order` select (oldest or newest); default `oldest` for `pending`, `newest` otherwise; backend `created_at,id` direction | Planned — extend API with allow-listed `sort` (keep `order` alias) + headers |
| OPS-3 | Service tickets | `/tickets` | `app/(app)/tickets/page.tsx:117-154` | `GET /v1/tickets?limit=100&status` (page sends only status+limit; ignores `next_cursor`/`q`/`sort`) | `TICKET_APPROVER_ROLES`; backend `require_actor` own/manager/team scope, admin all | None rendered; capped at limit ≤100 (response has unused `next_cursor`) | None; backend `created_at desc, id desc` | Planned — backend `sort` + headers; no pager today |
| OPS-4 | Commercial quotation register | `/commercial` | `app/(app)/commercial/page.tsx:351-560`; helper `lib/commercial-register.ts` | `GET /v1/commercial/register?...&limit=50&cursor`, `/v1/commercial/register/summary`, `/v1/centres?limit=200` | Page `APPROVER_ROLES`, non-`TICKET_APPROVER_ROLES` redirected to `/commercial/approvals`; backend `require_actor` ticket-visibility scope (`TICKET_APPROVER_ROLES` team scope, others own tickets) | Cursor 50; count from summary endpoint | None; backend `created_at desc, id desc` | Planned — backend `sort` + headers |
| OPS-5 | Commercial approvals — quotation lines (per inbox item) | `/commercial/approvals` | `app/(app)/commercial/approvals/page.tsx:100-223` (table 153-191) | Inbox `GET /v1/commercial/approval-inbox?limit=50&cursor`; detail `GET /v1/quotations/{id}` + `/approvals` | `APPROVER_ROLES`; backend inbox approver-role/delegation scope, detail `_ensure_view` (ticket scope or approval participant) | Inbox cursor 50; line table = complete `quotation.lines` (no pager) | None; API order `line_no` | Planned — server-render sort + uppercase headers |
| OPS-6 | Commercial approvals — purchase-order lines (per inbox item) | `/commercial/approvals` | `app/(app)/commercial/approvals/page.tsx:225-345` (table 307-341) | As OPS-5 via `GET /v1/purchase-orders/{id}` + `/approvals` | As OPS-5 | Complete `po.lines` per item | None; API order `line_no` | Planned — server-render sort + uppercase headers |
| OPS-7 | Approval chain table (quotation chain + linked PO chain, shared `ApprovalChainBlock`) | `/commercial/quotations/[id]` (two placements) | `app/(app)/commercial/quotations/[id]/page.tsx:58-127, 713-717, 928-934` | `GET /v1/quotations/{id}/approvals`, `GET /v1/purchase-orders/{id}/approvals` | `APPROVER_ROLES`; backend `_ensure_view` | Complete `chain.items` | None; API order `sequence_no, created_at` | Planned — server-render sort + uppercase headers |
| OPS-8 | Quotation detail — quotation lines | `/commercial/quotations/[id]` | `app/(app)/commercial/quotations/[id]/page.tsx:620-670` | `GET /v1/quotations/{id}` | `APPROVER_ROLES`; `_ensure_view` | Complete `quotation.lines` | None; API order `line_no` | Planned — server-render sort + uppercase headers |
| OPS-9 | Quotation detail — linked purchase-order lines | `/commercial/quotations/[id]` | `app/(app)/commercial/quotations/[id]/page.tsx:842-884` | `GET /v1/purchase-orders/{id}` | `APPROVER_ROLES`; `_ensure_view` | Complete `po.lines` | None; API order `line_no` | Planned — server-render sort + uppercase headers |
| OPS-10 | Quotation detail — delivery and send history | `/commercial/quotations/[id]` | `app/(app)/commercial/quotations/[id]/page.tsx:956-993` | `GET /v1/quotations/{id}/deliveries` | `APPROVER_ROLES`; `_ensure_view` | Complete `deliveries.items` | None; API order `created_at desc, id desc` | Planned — server-render sort (masked recipient) + uppercase headers |
| OPS-11 | Quotation detail — parts releases | `/commercial/quotations/[id]` | `app/(app)/commercial/quotations/[id]/page.tsx:1019-1060` | `GET /v1/quotations/{id}/releases` | `APPROVER_ROLES`; `_ensure_view` | Complete `releases.items` | None; API order `released_at desc, id desc` | Planned — server-render sort + uppercase headers |
| OPS-12 | Commercial outbox monitor (event-type counts) | `/commercial/finance-export` | `app/(app)/commercial/finance-export/page.tsx:334-355` | `GET /v1/commercial/outbox-report` (plus finance-export preview) | `APPROVER_ROLES`; panel `SYSTEM_ADMIN_ROLES`; API `require_finance_reader` (`APPROVER_ROLES`) | Complete `types` array | None; backend alphabetical `event_type` | Planned — server-render sort + uppercase headers |
| OPS-13 | Notifications delivery monitor (outbox) | `/notifications` | `app/(app)/notifications/page.tsx:580-661`; helper `lib/notifications.ts` | `GET /v1/notifications/outbox?outbox_status&outbox_template&outbox_from&outbox_to&limit=50&cursor` | Page `AUTHENTICATED_ROLES`, panel `SYSTEM_ADMIN_ROLES`; backend `require_system_admin` | Cursor 50 (`outbox_cursor`) | None; backend `created_at desc, id desc` | Planned — backend `sort` + headers (masked recipient rule) |
| OPS-14 | Reports — Visits tab | `/reports?tab=visits` | `app/(app)/reports/page.tsx:443-512`; helper `lib/reports.ts` | `GET /v1/reports/visits?...&limit=100&cursor`, `/v1/reports/options` | `REPORT_VIEW_ROLES` page; backend `require_actor` + `report_scope` (admin all; reporting manager own+manager+team; others own) | Cursor trail (`trail`, limit 100, `total_count`) | None; backend `created_at desc, id desc` | Planned — backend `sort` + headers; reset `trail` |
| OPS-15 | Reports — Materials tab | `/reports?tab=materials` | `app/(app)/reports/page.tsx:528-664`; helper `lib/reports.ts` | `GET /v1/reports/materials?...&limit=100&cursor` | `REPORT_VIEW_ROLES` page; backend `report_scope` (admin/inventory all; reporting manager own+team; others own) | Cursor trail limit 100, `total_count` | None; backend `created_at desc, id desc` | Planned — backend `sort` + headers; reset `trail` |
| OPS-16 | Audit events table | `/audit` | `app/(app)/audit/page.tsx:237-306`, `components/AuditViewer.tsx:69-257`; helper `lib/audit.ts` | `GET /v1/audit?...&limit&cursor` | Page `AUDIT_ROLES`; backend `require_master_data`; non-system-admin restricted to `AUDIT_MDA_ENTITIES` | Cursor 50/100/200 | None; backend `created_at desc, id desc` | Planned — backend `sort` (role-masked fields) + headers |
| OPS-17 | Record diff table (`DiffTable`, two placements: pending change request on centre detail; proposed record on queue detail) | `/centres/[id]`, `/queue/[id]` | `components/DiffTable.tsx:10-46`; used `centres/[id]/page.tsx:220`, `queue/[id]/page.tsx:412` | Client-side derived from `GET /v1/change-requests?...` / `GET /v1/change-requests/{id}` | Centre detail `CENTRE_ROLES`; queue detail `APPROVER_ROLES`; PAN masked in payload | None | Fixed schema row order | Proposed structural exclusion — uppercase headers only (Q2) |

### 1.2 Inventory module

| ID | Grid / panel | Route | Source file (lines) | API endpoint(s) | Roles (page / backend) | Pagination | Current sorting | Status |
|---|---|---|---|---|---|---|---|---|
| INV-1 | Pending material movements (approvals) | `/inventory` | `app/(app)/inventory/page.tsx:575-651` | `GET /v1/inventory/transactions?status=proposed&limit=50&cursor[&count_session_id]`, `/v1/inventory/pending-summary` | `INVENTORY_ROLES`; backend `require_inventory` | Cursor 50 (`pending_cursor`), `pending_count` from summary | None; backend `created_at desc, id desc` ("Newest first") | Planned — backend `sort` + headers (`pending_sort`) |
| INV-2 | Stock on hand | `/inventory` | `app/(app)/inventory/page.tsx:1021-1180` | `GET /v1/inventory/availability?limit=50&include_inactive=false[&location_id&view&stock_status&part&cursor]`; unassigned block `GET /v1/inventory/balances?stock_location=Unassigned&include_zero=true`; `/v1/inventory/stock-summary` | `INVENTORY_ROLES`; backend `require_actor` + field-location scope (`_field_location_scope`) | Cursor 50 (`stock_cursor`); unassigned block unpaginated, first page only | None; backend `material_code asc, location_code asc` (Python final sort) | Planned — backend `sort` + headers (`stock_sort`); unassigned block issue Q9 |
| INV-3 | Movement ledger | `/inventory` | `app/(app)/inventory/page.tsx:1372-1420` | `GET /v1/inventory/transactions?limit=50[&transaction_type&location_id&centre_id&date_from&date_to&cursor]` | `INVENTORY_ROLES`; backend `require_inventory` | Cursor 50 (`cursor`) | None; backend `created_at desc, id desc` ("Newest first") | Planned — backend `sort` + headers (`movement_sort`) |
| INV-4 | Balance projection health drift table | `/inventory` (system_admin) and `/admin/config` | `components/ProjectionHealthPanel.tsx:196-274`; rendered `inventory/page.tsx:485`, `admin/config/page.tsx:62`; action `inventory/projection-actions.ts` | `GET /v1/inventory/projection-status?limit=200[&offset]`, `GET /v1/admin/config`, `POST /v1/inventory/projection-repair` | `SYSTEM_ADMIN_ROLES` (page and action); backend `require_system_admin` | Offset 200 via server action (`next_offset`), not URL | None; backend material code/id, location code/id | Planned — backend offset-paged `sort` + client button headers (no URL paging today) |
| INV-5 | Stock by location (material detail) | `/inventory/materials/[id]` | `app/(app)/inventory/materials/[id]/page.tsx:428-504` | `GET /v1/inventory/availability?material_id={id}&limit=200&include_inactive=true&sort` | `INVENTORY_ROLES`; backend `require_actor` + field-location scope | None (limit 200, all rows) | None; backend material_code asc, location_code asc | Planned — backend `sort` + headers (`stock_sort`) |
| INV-6 | Location master | `/inventory/locations` | `app/(app)/inventory/locations/page.tsx:273-333` | `GET /v1/stock-locations?include_inactive=true&sort` | `INVENTORY_ROLES`; backend `require_actor` (any active user) | None (all locations) | None; backend `name, code`; client-side `q`/`status` filter on loaded list | Planned — backend `sort` + headers (`sort`) |
| INV-7 | Availability (by location view tabs) | `/inventory/locations` | `app/(app)/inventory/locations/page.tsx:378-423` | `GET /v1/inventory/availability?limit=200[&view&sort]` | `INVENTORY_ROLES`; backend `require_actor` + field-location scope | None (limit 200) | None; backend material_code asc, location_code asc | Planned — backend `sort` + headers (`availability_sort`) |
| INV-8 | Stock holds | `/inventory/holds` | `app/(app)/inventory/holds/page.tsx:262-328` | `GET /v1/inventory/holds[&status&material_id&location_id]` (no pagination); material names from `/v1/materials?limit=200&include_inactive=true` | `INVENTORY_ROLES`; backend `require_inventory` | None (all rows) | None; backend `created_at desc` (no id tie) | Planned — backend `sort` + headers (`sort`) |
| INV-9 | Stock transfers list | `/inventory/transfers` | `app/(app)/inventory/transfers/page.tsx:366-449`; helper `lib/transfers-list.ts` | `GET /v1/inventory/transfers?limit=50[&status&source_location_id&destination_location_id&material_id&cursor]` | `INVENTORY_ROLES`; backend `require_inventory` | Cursor 50 (`cursor`) | None; backend `cancelled_at desc,id desc` for cancelled view else `created_at desc,id desc` | Planned — backend `sort` (keep default) + headers (`sort`) |
| INV-10 | Transfer lines (detail) | `/inventory/transfers/[id]` | `app/(app)/inventory/transfers/[id]/page.tsx:309-386` | `GET /v1/inventory/transfers/{id}` | `INVENTORY_ROLES`; backend `require_inventory` | None (all `transfer.lines`) | None; API line order | Planned — server-render sort + headers (`lines_sort`) |
| INV-11 | Receipt material picker | `/inventory/receipts` | `app/(app)/inventory/receipts/page.tsx:649-679` | `GET /v1/materials?q&limit=50` / `limit=200` sliced 50; barcode lookup `/v1/materials/by-barcode/{q}` | `INVENTORY_ROLES`; backend `require_actor` | None (first 50; truncated hint) | None; backend name asc, code asc | Planned — backend `sort` + headers (`picker_sort`) |
| INV-12 | Recorded supplier receipts | `/inventory/receipts` | `app/(app)/inventory/receipts/page.tsx:862-920`; helper `lib/receipts-filters.ts` | `GET /v1/inventory/receipts?limit=50[&supplier&material_id&location_id&q&date_from&date_to_exclusive&cursor]` | `INVENTORY_ROLES`; backend `require_inventory` | Cursor trail 50 (`trail`), `total_count` | None; backend `created_at desc, id desc` ("newest first") | Planned — backend `sort` + headers (`sort`; reset `trail`) |
| INV-13 | Cycle count sessions | `/inventory/cycle-counts` | `app/(app)/inventory/cycle-counts/page.tsx:284-399`; helper `lib/cycle-counts.ts` | `GET /v1/inventory/counts?limit=50[&status&location_id&q&date_from&date_to&cursor]` | `INVENTORY_ROLES`; backend `require_inventory` | Cursor 50 (`cursor`) | None; backend `created_at desc, id desc` ("newest first") | Planned — backend `sort` + headers (`sort`) |
| INV-14 | Cycle count result table (submitted/closed/cancelled) | `/inventory/cycle-counts/[id]` | `components/CycleCountSheet.tsx:1721-1814` (client component) | `GET /v1/inventory/counts/{id}` (all `session.lines`) | `INVENTORY_ROLES`; backend `require_inventory`; page passes `canAdminClose` for system_admin | None (all lines) | None; API `line_no, id` | Planned — URL-backed `result_sort` in sheet (client sort of complete array) + headers |
| INV-15 | Material picker (new stock movement) | `/inventory/new` | `app/(app)/inventory/new/page.tsx:317-363` | `GET /v1/materials?q&limit=50&sort`, `/v1/materials/by-barcode/{q}`, `GET /v1/materials/{id}` | `INVENTORY_ROLES`; backend `require_actor` | None (first 50) | None; backend name asc, code asc | Planned — backend `sort` + headers (`sort`) |

### 1.3 Admin / import

| ID | Grid / panel | Route | Source file (lines) | API endpoint(s) | Roles (page / backend) | Pagination | Current sorting | Status |
|---|---|---|---|---|---|---|---|---|
| ADM-1 | Catalogue models | `/admin/models` | `app/(app)/admin/models/page.tsx:156-233`; helper `lib/model-admin.ts` | `GET /v1/models?limit=200&q&tab filters` (no cursor) | `MASTER_DATA_ROLES`; backend `require_actor` (any active user) | None; capped first 200 with warning | None; backend `name, product_code` | Planned — backend `sort` (before cap) + headers (`sort`) |
| ADM-2 | Import field guide | `/admin/import` (upload view) | `app/(app)/admin/import/page.tsx:193-214`; `lib/imports.ts:240-274` | Static `IMPORT_FIELD_GUIDES` (no API rows) | `MASTER_DATA_ROLES` | None | Fixed dataset guide row order | Proposed reference-table exclusion — uppercase headers only (Q2) |
| ADM-3 | Recent import batches | `/admin/import` (no `batch_id`) | `app/(app)/admin/import/page.tsx:224-309` | `GET /v1/imports?limit=20&sort` (`total_count`) | `MASTER_DATA_ROLES`; backend `require_master_data` | None; capped latest 20 of `total_count` | None; backend `created_at desc, id desc` | Planned — backend `sort` (before limit) + headers (`sort`) |
| ADM-4 | Import validation errors | `/admin/import?batch_id=...` | `app/(app)/admin/import/page.tsx:477-502` | Batch payload from `GET /v1/imports/{batch_id}` (`errors`) | `MASTER_DATA_ROLES`; backend `require_master_data` | None (all `batch.errors`) | None; backend `line asc, created_at asc` | Planned — server-render sort + headers (`errors_sort`) |
| ADM-5 | Opening stock preview | `/admin/import?batch_id=...` (opening_stock) | `app/(app)/admin/import/page.tsx:516-546` | `GET /v1/imports/{batch_id}` (`preview`) | `MASTER_DATA_ROLES` | None (all preview rows) | None; stored preview order | Planned — server-render sort + headers (`preview_sort`) |
| ADM-6 | Material import preview | `/admin/import?batch_id=...` (materials) | `app/(app)/admin/import/page.tsx:555-575` | `GET /v1/imports/{batch_id}` (`preview`) | `MASTER_DATA_ROLES` | None (all preview rows) | None; stored preview order | Planned — server-render sort + headers (`preview_sort`) |
| ADM-7 | Import result report | `/admin/import?batch_id=...` (completed) | `app/(app)/admin/import/page.tsx:653-670` | `GET /v1/imports/{batch_id}` (`result_rows`) | `MASTER_DATA_ROLES` | None (all result rows) | None; backend `line asc` | Planned — server-render sort + headers (`result_sort`) |

### 1.4 Surfaces reviewed and excluded from column sorting (proposed; see Q2/Q3)

| Surface | Route / source | Why not a sortable column grid | Headers/uppercase treatment |
|---|---|---|---|
| Materials master cards | `/inventory/materials` (`materials/page.tsx:439-655`) | Card list, no column headers; shows masked price/cost/valuation by `price_visible`/`cost_visible`; paginated cursor on `/v1/materials` | Not a grid; `/v1/materials` still receives role-gated `sort` keys (incl. price/cost) for pickers and future use |
| Notification inbox | `/notifications` (`notifications/page.tsx:272-389`) | `<ul>` cards, no columns | Not a grid |
| Equipment review queue | `/equipment/review` (`equipment/review/page.tsx:288-374`) | Scan-list cards; existing `order` select (oldest or newest) | Not a grid |
| Equipment detail / history | `/equipment/[id]` | Articles/cards, `ul` lists | Not a grid |
| `AuditHistory` panels | material/transfer/count/inventory detail pages (`AuditHistory.tsx:53-192`) | Expandable article cards; cursor-paginated `GET /v1/audit/entities/...` | Not a grid |
| Ticket detail Materials / History | `/tickets/[id]` (`material-list`, `event-list`) | `ul`/`ol` lists, no column headers | Not a grid |
| Admin users / teams | `/admin/users`, `/admin/teams` | Edit forms in panels | Not a grid |
| Admin service types | `/admin/service-types` | `<details>` accordion cards | Not a grid |
| Change-request history lists | `/centres/[id]`, `/queue/[id]` (`previous-requests` `ul`) | Plain list, no columns | Not a grid |
| Detail `dl.kv` panels (pricing/tax, summary, PO details) | various detail pages | Key–value definition lists | Not a grid |
| `AttachmentGrid` | queue/ticket/submission detail | Evidence gallery cards | Not a grid |

### 1.5 Filters, tabs and masked/PII fields recorded during analysis

All grid reads are server-rendered through `apiGet()` in server components (or client components hydrated with server data / mutating server actions such as outbox retry, projection check/repair); no grid read goes through a BFF binary proxy. Page role gates listed in §1.1–1.3 are repeated in backend route dependencies; record scope is backend-enforced.

| ID | Filters / search / tabs (URL state) | Masked / sensitive fields relevant to sorting |
|---|---|---|
| OPS-1 | `q`, `district`, `pin`, `status` (all/active/inactive/merged), `sort`, `cursor`, `page` | PAN masked in payload (not a grid column); phones raw/unmasked in grid |
| OPS-2 | `status` tabs, `kind`, `q`, `requester_phone`, `centre_id`, `order`/`sort`, `cursor` | Requester phone raw in API but not displayed in grid (masked in focus banner); PAN masked in proposed/previous values |
| OPS-3 | `status` tabs; page drops `q`/`cursor`/`sort`/`limit` despite schema | None |
| OPS-4 | `q`, `status`, `po_status`, `centre_id`, `engineer_id`, `from_date`, `to_date`, `min_value`, `max_value`, `cursor` | Amounts visible to scoped viewers; no price/cost mask in register response |
| OPS-5/6 | None on line tables; inbox `cursor` | PO `pan_masked` in PO `dl` (not grid); line amounts visible to approvers |
| OPS-7/8/9/10/11 | None; `done`/`error` banners only | Deliveries `recipient_masked` (masked stored field); PO PAN masked in `dl` not grid |
| OPS-12 | Date window `from`/`to`, `confirm_all`; no grid filter | None |
| OPS-13 | `outbox_status`, `outbox_template`, `outbox_from`, `outbox_to`, `outbox_cursor`; inbox tab `status` (unread/all/archived) separate cards | `recipient_phone_masked` (last 3 digits; raw never serialized); no payload |
| OPS-14 | `tab=visits`, `date_from`, `date_to`, `district`, `centre_id`, `engineer_id`, `model_id`, `service_type_id`, `status`, `approval_state`, `limit`, `trail`/`cursor` | None (no phone/PAN/price/cost) |
| OPS-15 | `tab=materials`, `date_from`, `date_to`, `centre_id`, `engineer_id`, `material_id`, `transaction_type`, `status`, `limit`, `trail`/`cursor` | None (no price/cost rows) |
| OPS-16 | `entity`, `entity_id`, `action`, `actor`, `reason`, `date_from`, `date_to`, `limit`, `cursor`; entity allow-list by role | `actor_phone_masked`; role-masked before/after JSON + read-time summary; sensitive keys redacted for non-system-admin; price/cost fields in payload follow role visibility |
| OPS-17 | None | `PAN (masked)` and `PAN present` rows only |
| INV-1 | Status fixed `proposed`; `count_session_id` (`count`), `pending_cursor` | None |
| INV-2 | `stock_part`, `stock_location`, `stock_status`, `stock_view`, `stock_cursor`; unassigned block conditional | None |
| INV-3 | `type`, `location`, `centre`, `from`, `to`, `cursor` | None |
| INV-4 | None | None |
| INV-5 | None (single material) | Pricing/cost panel `dl` gated by `price_visible`/`cost_visible` (not grid) |
| INV-6 | `q` (client-side across code/name/kind/linked names), `status` chips, `view` | None |
| INV-7 | `view` tabs all/new_for_replacement/used_collected; locations `q`/`status` | None |
| INV-8 | No list filters; `q` is material-picker search only | None |
| INV-9 | `status` chips/allow-list, `source_location_id`, `destination_location_id`, `material_id`, `cursor` | None |
| INV-10 | None | None |
| INV-11 | `q` search + barcode lookup; draft params preserved | Materials pricing/cost masked in API when role lacks visibility (not columns in picker) |
| INV-12 | `filter_supplier`, `filter_q`, `filter_material_id`, `filter_location_id`, `filter_from`, `filter_to`, `trail`/`cursor` | `received_cost_price_minor` masked for non-`COST_ROLES` (not a grid column) |
| INV-13 | `status`, `location_id`, `q`, `date_from`, `date_to`, `cursor` | None |
| INV-14 | No result-table filter; client search only in-progress cards | Blind count expected quantities revealed only when not blind or post-submit (table post-submit) |
| INV-15 | `q` search + barcode lookup; `kind`/`reason`/`quantity`/`part_serial` carried | Materials price/cost masked in API per role (not columns in picker) |
| ADM-1 | `q` search, `tab` All/Active/Inactive/Published, `edit` | None |
| ADM-2 | Dataset selector `dataset` | Static guide names price/cost column names only |
| ADM-3 | None | None |
| ADM-4..7 | None on sub-tables; `batch_id`/`dataset` drive batch | None |

---

## 2. Columns per grid

Legend: **Sort execution** = `API` (backend allow-listed sort parameter + keyset/offset paging over full filtered dataset), `SSR` (server component sorts the complete unpaginated response in page/component memory), `Client` (complete non-paginated client-held array, local state/button header), `None` (non-sortable). Types: `text`, `link-text`, `int`, `number`, `money` (paise rendered INR), `datetime`, `enum/status`, `bool`, `derived`, `action`.

### 2.1 Operations / commercial / reports / notifications / audit

#### OPS-1 — Centre directory (`/centres`)

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | Centre | CENTRE | `centre.centre_name` (link `/centres/{id}`) | link-text | Yes | API (`name_asc`/`name_desc` existing) | Non-null; `lower()` compare; tie `id` |
| 2 | District | DISTRICT | `centre.address.district` | text | Yes | API — new `district_asc`/`district_desc` (join Address) | null/blank → "—", always last |
| 3 | Phones | PHONES | `centre.phones.join(", ")` | text (joined list) | Yes | API — new `phones_asc`/`phones_desc` (first phone element expression) | empty list → "—", always last |
| 4 | Version | VERSION | `v{centre.version}` | int | Yes | API — new `version_asc`/`version_desc` | non-null int; tie `id` |
| 5 | Approved | APPROVED | `formatDateTime(centre.approved_at)` | datetime | Yes | API — new `approved_asc`/`approved_desc` | null/invalid → "—", last |
| 6 | Updated | UPDATED | `formatDateTime(centre.updated_at)` | datetime | Yes | API — existing `updated` = desc; new `updated_asc` | null/invalid → "—", last |
| 7 | Open | OPEN | Link "Open ›" (`aria-label="Open …"`) | action | No — open action column | None | — |

#### OPS-2 — Centre approvals queue (`/queue`)

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | Type | TYPE | `<KindBadge kind={item.kind} />` (kindLabel map) | derived enum | Yes | API — `kind_asc`/`kind_desc` (rank by displayed label map create/update/merge) | never empty |
| 2 | Centre | CENTRE | `requestCentreHeading(item)` = kind prefix + centre name (+ code); sub `requestDistrict(item)`, reason/chips | derived text | Yes | API — `centre_asc`/`centre_desc` (displayed centre name: joined `Centre.centre_name` for updates, `proposed_values.centre.centre_name` for creates; dialect JSON expression) | missing name → underlying null last (placeholder "New centre"/"Centre update" not sorted literally) |
| 3 | Requested by | REQUESTED BY | `item.requester_name ?? "Unknown requester"`; decided sub reviewer name/age | text (linked name) | Yes | API — `requester_asc`/`requester_desc` (join `User.name`, not id) | null → "Unknown requester", last |
| 4 | Age (pending) / Received (decided) | AGE / RECEIVED | pending: `relativeAge(item.created_at)` + age cue; decided: `formatDateTime(item.created_at)` | derived relative time / datetime | Yes | API — `age_asc` (created_at desc, least age/newest first) / `age_desc` (created_at asc, oldest first); legacy `order` alias (oldest or newest) kept | non-null datetime; tie `id` |
| 5 | Status | STATUS | `<StatusPill status={item.status} />` (pending/approved/returned/rejected) | enum/status | Yes | API — `status_asc`/`status_desc` (logical rank — Q1) | never empty |
| 6 | (blank) | — | `›` chevron / whole row is a link | action | No — icon-only/row affordance | None | — |

#### OPS-3 — Service tickets (`/tickets`)

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | Ticket | TICKET | `ticket.code` (row link) | link-text | Yes | API — `ticket_asc`/`ticket_desc` (code lower) | non-null; tie `id` |
| 2 | Centre / equipment | CENTRE / EQUIPMENT | `ticket.centre_name ?? "Centre"`, sub `ticket.equipment_label ?? "No equipment linked"` | derived/composite text | Yes | API — `centre_asc`/`centre_desc` (join `Centre.name`; primary displayed value centre name, then equipment label, tie `id`) | null centre → last; placeholder not literal |
| 3 | Service / visitor | SERVICE / VISITOR | `ticket.service_type_label ?? "Service"` + optional ` · visitor_name` | derived/composite text | Yes | API — `service_asc`/`service_desc` (join ServiceType label lower; primary displayed value, tie `id`) | null → last |
| 4 | Age | AGE | `relativeAge(ticket.created_at)` | derived relative time | Yes | API — `age_asc` (created_at desc = newest/least age first) / `age_desc` (created_at asc = oldest first) | non-null; tie `id` |
| 5 | Status | STATUS | `<StatusPill status={ticket.status} />` | enum/status | Yes | API — `status_asc`/`status_desc` (logical workflow rank — Q1) | never empty |
| 6 | (blank) | — | `›` chevron / row link | action | No — icon-only | None | — |

#### OPS-4 — Commercial quotation register (`/commercial`)

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | Quotation | QUOTATION | `quoteIdentifier(item)` (`number` else status fallback text), version badge, PDF pill, revision/superseded links, age/validity labels | link-text (composite) | Yes | API — `number_asc`/`number_desc` (primary displayed value quotation number lower; missing number last; tie `id`) | missing number → last |
| 2 | Centre / ticket | CENTRE / TICKET | `item.centre_name ?? "Centre"`; sub ticket code link/text, optional CRM id | derived/composite text | Yes | API — `centre_asc`/`centre_desc` (join Centre name lower; tie `id`) | null → "Centre" fallback, underlying null last |
| 3 | Value | VALUE | `Total {formatInrFromPaise(item.total_paise)}`; sub GST `tax_paise` | money (int paise) | Yes | API — `value_asc`/`value_desc` (`total_paise`) | non-null numeric; tie `id` |
| 4 | PO | PO | PO number link + `po_status` pill / "No PO yet", optional PO value and mismatch label | derived/composite status+text | Yes | API — `po_asc`/`po_desc` (primary displayed PO number lower, missing/No PO last; tie `id`) — confirm primary key Q10 | missing PO → last |
| 5 | Status | STATUS | `<StatusPill status={item.status} />` (draft/pending_approval/issued/accepted/rejected/expired) | enum/status | Yes | API — `status_asc`/`status_desc` (logical quotation lifecycle rank — Q1) | never empty |
| 6 | (sr-only Open) | OPEN | `›` link to quotation detail | action | No — icon-only/open action | None | — |

#### OPS-5 — Commercial approvals: quotation lines table (per inbox item)

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | # | # | `line.line_no` | int | Yes | SSR (`quote_lines_sort`) | non-null; tie original order |
| 2 | Description | DESCRIPTION | `line.description` | text | Yes | SSR | blank/null last |
| 3 | HSN / SAC | HSN / SAC | `line.hsn_sac ?? "—"` | text | Yes | SSR | null → "—", last |
| 4 | Qty | QTY | `formatQuantity(line.quantity)` | number (decimal) | Yes | SSR | null/non-finite → "—", last |
| 5 | Rate | RATE | `formatInrFromPaise(line.rate_paise)` | money | Yes | SSR | null → "—", last |
| 6 | Discount | DISCOUNT | `formatInrFromPaise(line.discount_paise)` | money | Yes | SSR | null → "—", last |
| 7 | GST | GST | `formatGstRate(line.gst_rate_bp)` (percent) | number (basis points) | Yes | SSR | null → "—", last |
| 8 | Taxable | TAXABLE | `formatInrFromPaise(line.line_total_paise)` | money | Yes | SSR | null → "—", last |
| 9 | Tax | TAX | `formatInrFromPaise(line.tax_paise)` | money | Yes | SSR | null → "—", last |

#### OPS-6 — Commercial approvals: purchase-order lines table (per inbox item)

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | # | # | `line.line_no` | int | Yes | SSR (`po_lines_sort`) | non-null |
| 2 | Description | DESCRIPTION | `line.description` | text | Yes | SSR | blank/null last |
| 3 | HSN / SAC | HSN / SAC | `line.hsn_sac ?? "—"` | text | Yes | SSR | null last |
| 4 | Qty | QTY | `formatQuantity(line.quantity)` | number | Yes | SSR | null last |
| 5 | Rate | RATE | `formatInrFromPaise(line.rate_paise)` | money | Yes | SSR | null last |
| 6 | GST | GST | `formatGstRate(line.gst_rate_bp)` | number | Yes | SSR | null last |
| 7 | Taxable | TAXABLE | `formatInrFromPaise(line.taxable_paise)` | money | Yes | SSR | null last |
| 8 | Tax | TAX | `formatInrFromPaise(line.tax_paise)` | money | Yes | SSR | null last |
| 9 | Total | TOTAL | `formatInrFromPaise(line.total_paise)` | money | Yes | SSR | null last |

#### OPS-7 — Approval chain table (`ApprovalChainBlock`, quotation and linked-PO chains)

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | Step | STEP | `item.sequence_no` | int | Yes | SSR (`chain_sort` for quotation chain; `po_chain_sort` for linked PO chain) | non-null |
| 2 | Approver role | APPROVER ROLE | `statusLabel(item.approver_role)` | text derived enum | Yes | SSR | never empty |
| 3 | Status | STATUS | `<StatusPill status={item.status} label={statusLabel(item.status)} />` (pending/approved/rejected/returned) | enum/status | Yes | SSR | never empty; logical order Q1 |
| 4 | Decided | DECIDED | `item.decided_at ? formatDateTime(...) : "—"` + ` · on behalf of {on_behalf_of}` | datetime | Yes | SSR | null → "—", last |
| 5 | Reason | REASON | `item.reason ?? "—"` | text | Yes | SSR | null → "—", last |

#### OPS-8 — Quotation detail: quotation lines

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | # | # | `line.line_no` | int | Yes | SSR (`lines_sort`) | non-null |
| 2 | Description | DESCRIPTION | `line.description` | text | Yes | SSR | blank/null last |
| 3 | Type | TYPE | `statusLabel(line.kind)` | derived text | Yes | SSR | never empty |
| 4 | HSN / SAC | HSN / SAC | `line.hsn_sac ?? "—"` | text | Yes | SSR | null last |
| 5 | Qty | QTY | `formatQuantity(line.quantity)` | number | Yes | SSR | null last |
| 6 | Unit | UNIT | `line.unit ?? "—"` | text | Yes | SSR | null last |
| 7 | Rate | RATE | `formatInrFromPaise(line.rate_paise)` | money | Yes | SSR | null last |
| 8 | Discount | DISCOUNT | `formatInrFromPaise(line.discount_paise)` | money | Yes | SSR | null last |
| 9 | GST | GST | `formatGstRate(line.gst_rate_bp)` | number | Yes | SSR | null last |
| 10 | Taxable | TAXABLE | `formatInrFromPaise(line.line_total_paise)` | money | Yes | SSR | null last |
| 11 | Tax | TAX | `formatInrFromPaise(line.tax_paise)` | money | Yes | SSR | null last |
| 12 | Line total | LINE TOTAL | `formatInrFromPaise(line.line_total_paise + line.tax_paise)` | money (derived) | Yes | SSR | null last |

#### OPS-9 — Quotation detail: linked purchase-order lines

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | # | # | `line.line_no` | int | Yes | SSR (`po_lines_sort`) | non-null |
| 2 | Description | DESCRIPTION | `line.description` | text | Yes | SSR | blank/null last |
| 3 | HSN / SAC | HSN / SAC | `line.hsn_sac ?? "—"` | text | Yes | SSR | null last |
| 4 | Qty | QTY | `formatQuantity(line.quantity)` | number | Yes | SSR | null last |
| 5 | Rate | RATE | `formatInrFromPaise(line.rate_paise)` | money | Yes | SSR | null last |
| 6 | Discount | DISCOUNT | `formatInrFromPaise(line.discount_paise)` | money | Yes | SSR | null last |
| 7 | GST | GST | `formatGstRate(line.gst_rate_bp)` | number | Yes | SSR | null last |
| 8 | Taxable | TAXABLE | `formatInrFromPaise(line.taxable_paise)` | money | Yes | SSR | null last |
| 9 | Tax | TAX | `formatInrFromPaise(line.tax_paise)` | money | Yes | SSR | null last |
| 10 | Total | TOTAL | `formatInrFromPaise(line.total_paise)` | money | Yes | SSR | null last |

#### OPS-10 — Quotation detail: delivery and send history

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | Sent | SENT | `formatDateTime(event.created_at)` | datetime | Yes | SSR (`deliveries_sort`) | null/invalid last |
| 2 | Channel | CHANNEL | `statusLabel(event.channel)` | text derived | Yes | SSR | null last |
| 3 | Recipient | RECIPIENT | `event.recipient_masked ?? "—"` (stored masked only) | masked text | Yes | SSR — sort on masked display only | null → "—", last; raw recipient never available |
| 4 | Status | STATUS | `<StatusPill status={event.status} label={statusLabel(event.status)} />` | enum/status | Yes | SSR | never empty |
| 5 | Attempts | ATTEMPTS | `event.attempts` | int | Yes | SSR | nullable ints last |
| 6 | Expires | EXPIRES | `event.expires_at ? formatDateTime(...) : "—"` | datetime | Yes | SSR | null last |

#### OPS-11 — Quotation detail: parts releases

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | Released | RELEASED | `formatDateTime(release.released_at)` | datetime | Yes | SSR (`releases_sort`) | null/invalid last |
| 2 | Material | MATERIAL | `release.material_id` (raw UUID displayed) | UUID text | Yes | SSR (sort by displayed UUID text) | null last |
| 3 | Qty | QTY | `formatQuantity(release.quantity)` | number | Yes | SSR | null last |
| 4 | Status | STATUS | `<StatusPill status={release.status} label={statusLabel(release.status)} />` | enum/status | Yes | SSR | never empty |
| 5 | Exception | EXCEPTION | `statusLabel(exception_type)` + optional ` · exception_reason`, else "—" | derived text | Yes | SSR (displayed string) | null → "—", last |
| 6 | Reversal | REVERSAL | `release.reversal_reason ?? "—"` | text | Yes | SSR | null last |

#### OPS-12 — Commercial outbox monitor (`/commercial/finance-export`)

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | Event type | EVENT TYPE | `entry.event_type` | text | Yes | SSR (`sort`) over complete `types` array | non-null; tie event_type |
| 2 | Pending | PENDING | `entry.pending` | int | Yes | SSR | non-null numeric |
| 3 | Published | PUBLISHED | `entry.published` | int | Yes | SSR | non-null numeric |
| 4 | Failed | FAILED | `entry.failed` | int | Yes | SSR | non-null numeric |
| 5 | Oldest pending | OLDEST PENDING | `entry.oldest_pending_at ? formatDateTime(...) : "—"` | datetime | Yes | SSR | null → "—", last |

#### OPS-13 — Notifications delivery monitor (outbox)

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | Created | CREATED | `<time dateTime={item.created_at}>{formatDateTime(item.created_at)}</time>` | datetime | Yes | API — `created_at_asc`/`created_at_desc` (default desc) | null/invalid last |
| 2 | Recipient | RECIPIENT | `outboxRecipientLabel(item)`: recipient_name + " · " + masked last-3 phone, else user-id-slice + masked phone, else "Legacy · " + masked phone | derived masked text | Yes | API — `recipient_asc`/`recipient_desc` on **masked display key only** (name / id prefix / Legacy, then masked last-3 digits, never raw phone) | missing → "Legacy …" per label; hidden prefix never used; tie `id` |
| 3 | Template / event | TEMPLATE / EVENT | `item.template_key` + sub `item.event ?? "—"` | text | Yes | API — `template_asc`/`template_desc` (template_key lower, tie `id`) | non-null; event sub nullable |
| 4 | Status | STATUS | `<StatusPill status={item.status} label={statusLabel(item.status)} />` (pending/sent/failed) | enum/status | Yes | API — `status_asc`/`status_desc` (logical order — Q1) | never empty |
| 5 | Attempts | ATTEMPTS | `item.attempts` | int | Yes | API — `attempts_asc`/`attempts_desc` | non-null |
| 6 | Next attempt | NEXT ATTEMPT | `formatDateTime(item.next_attempt_at)` | datetime | Yes | API — `next_attempt_asc`/`next_attempt_desc` | null → "—", last |
| 7 | Channel / provider | CHANNEL / PROVIDER | `item.channel ?? "—"` + optional ` · provider` | text | Yes | API — `channel_asc`/`channel_desc` (channel lower) | null → "—", last |
| 8 | Last error | LAST ERROR | `item.last_error_code ?? "—"` | text | Yes | API — `error_asc`/`error_desc` | null last |
| 9 | Sent | SENT | `formatDateTime(item.sent_at)` | datetime | Yes | API — `sent_asc`/`sent_desc` | null → "—", last |
| 10 | Action | ACTION | Retry form (`ConfirmActionForm`) for failed rows, else "—" | action | No — action column | None | — |

#### OPS-14 — Reports: Visits table

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | Ticket | TICKET | `row.ticket_code` (link `/tickets/{id}` when `canOpenTickets`) | link-text | Yes | API — `ticket_asc`/`ticket_desc` (Ticket.code lower) | null last; tie Ticket.id |
| 2 | Status | STATUS | `<StatusPill status={row.status} />` | enum/status | Yes | API — `status_asc`/`status_desc` (logical rank — Q1) | never empty |
| 3 | Centre | CENTRE | `row.centre_name ?? "—"` (+ ` · district`), link when `canOpenCentres` | link-text | Yes | API — `centre_asc`/`centre_desc` (Centre.name lower) | null → "—", last |
| 4 | Engineer | ENGINEER | `row.engineer_name ?? "—"` | text | Yes | API — `engineer_asc`/`engineer_desc` (User.name lower join) | null last |
| 5 | Service | SERVICE | `row.service_type ?? "—"` | text | Yes | API — `service_asc`/`service_desc` (ServiceType label lower) | null last |
| 6 | Equipment | EQUIPMENT | `row.model_name ?? row.equipment_serial ?? "—"`; if both `model_name · equipment_serial` | derived/composite text | Yes | API — `equipment_asc`/`equipment_desc` (coalesce model name / serial lower, tie Ticket.id) | null → "—", last |
| 7 | Created | CREATED | `<time dateTime={row.created_at}>{formatDateTime(row.created_at)}</time>` | datetime | Yes | API — `created_at_asc`/`created_at_desc` (default desc; Ticket.created_at, Ticket.id) | null/invalid last |
| 8 | Verification | VERIFICATION | `statusLabel(row.verification)` | enum/status text | Yes | API — `verification_asc`/`verification_desc` (stored verification label) | null last |

#### OPS-15 — Reports: Materials table

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | Ticket | TICKET | `row.ticket_code` when present; else `movementTypeLabel(transaction_type, quantity)`; links to ticket and/or transaction by role | derived/composite link | Yes | API — `ticket_asc`/`ticket_desc` (`coalesce(Ticket.code, movement label)` lower; ticketless rows order by derived movement label) | missing ticket → derived label, not blank |
| 2 | Material | MATERIAL | `{row.material_name} · {row.material_code}` (link `/inventory/materials/{id}` when `canOpenInventory`) | link-text | Yes | API — `material_asc`/`material_desc` (Material.name lower then code, tie txn id) | null name → code, last |
| 3 | Type | TYPE | `movementTypeLabel(row.transaction_type, row.quantity)` | derived text | Yes | API — `type_asc`/`type_desc` (transaction_type logical label rank + sign/quantity) | never empty |
| 4 | Qty | QTY | `{formatQuantity(row.quantity)} {row.unit}` | number | Yes | API — `qty_asc`/`qty_desc` (quantity numeric) | null last |
| 5 | Status | STATUS | `<StatusPill status={row.status} />` (proposed/approved/rejected) | enum/status | Yes | API — `status_asc`/`status_desc` (logical rank — Q1) | never empty |
| 6 | Cycle count | CYCLE COUNT | `row.count_code ?? count_session_id.slice(0,8)` link when role allows, else `"—"` | derived link/text | Yes | API — `count_asc`/`count_desc` (count_code lower, nulls last; tie txn id) | null → "—", last |
| 7 | Reason | REASON | `row.reason ?? "—"` | text | Yes | API — `reason_asc`/`reason_desc` (reason lower) | null → "—", last |
| 8 | Centre | CENTRE | `row.centre_name ?? "—"` link when `canOpenCentres` | link-text | Yes | API — `centre_asc`/`centre_desc` (Centre.name lower) | null last |
| 9 | Recorded by | RECORDED BY | `row.engineer_name ?? "—"` | text | Yes | API — `recorded_by_asc`/`recorded_by_desc` (User.name lower) | null last |
| 10 | Created | CREATED | `<time dateTime={row.created_at}>{formatDateTime(row.created_at)}</time>` | datetime | Yes | API — `created_at_asc`/`created_at_desc` (default desc; InventoryTransaction.created_at, id) | null/invalid last |

#### OPS-16 — Audit events table (`/audit`)

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | Time | TIME | `<time dateTime={event.created_at} title={utc title}>{formatDateTime(event.created_at)}</time>` | datetime | Yes | API — `created_at_asc`/`created_at_desc` (default desc; AuditLog.created_at, id) | null/invalid last |
| 2 | Actor | ACTOR | `auditActorLabel(event)` (actor_name else "System") + roles subline + optional masked phone | derived text | Yes | API — `actor_asc`/`actor_desc` (User.name lower/coalesce "System", join; never masked phone) | missing actor → "System" primary; tie id |
| 3 | Action | ACTION | `statusLabel(event.action)` (title raw code) | derived text | Yes | API — `action_asc`/`action_desc` (`replace(lower(action), '_', ' ')` matching label map) | non-empty |
| 4 | Entity | ENTITY | link/plain `auditEntityLabel(event.entity)` + id slice | derived label | Yes | API — `entity_asc`/`entity_desc` (CASE rank/display-label map mirroring `lib/audit.ts`; verify shared mapping) | non-empty |
| 5 | Summary | SUMMARY | `event.summary` (role-masked read-time `_audit_summary` from masked before/after) + status-change pill + optional reason | derived masked text | Yes | API — `summary_asc`/`summary_desc` on **role-masked summary** (computed via serializer; never raw payload; performance risk — Q12) | null/empty last; tie id |
| 6 | Request ID | REQUEST ID | `event.request_id` code + Copy, else "—" | text | Yes | API — `request_asc`/`request_desc` (request_id lower, nulls last, tie id) | null → "—", last |
| 7 | (sr-only Details) | DETAILS | expand row button; detail row masked before/after JSON | action/icon-only | No — icon-only expander | None | — |

#### OPS-17 — `DiffTable` (structural; `/centres/[id]`, `/queue/[id]`)

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | Field | FIELD | `row.label` (+ `changed` marker) | text | No — structural record-diff schema; row order is the record's field order (Q2) | None | — |
| 2 | Current (update only) | CURRENT | `formatValue(row.current)` | derived | No — paired with Field row (Q2) | None | `formatValue` → "—" |
| 3 | Proposed / Value | PROPOSED / VALUE | `formatValue(row.proposed)` | derived | No — paired with Field row (Q2) | None | `formatValue` → "—" |

### 2.2 Inventory grids

#### INV-1 — Pending material movements (`/inventory`)

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | Material | MATERIAL | `item.material_name ?? item.material_code ?? "Material"` + code subline (link `/inventory/{id}`), location, count code | derived/link text | Yes | API — `material_asc`/`material_desc` (join Material name/code lower) | missing → code, last |
| 2 | Ticket | TICKET | `item.ticket_code ?? "No ticket"` | text | Yes | API — `ticket_asc`/`ticket_desc` (join Ticket.code lower) | null → "No ticket", last |
| 3 | Movement | MOVEMENT | `movementQuantitySummary(item.transaction_type, item.quantity, item.unit)` | derived text | Yes | API — `movement_asc`/`movement_desc` (transaction_type label rank + quantity numeric) | never empty |
| 4 | Submitted by | SUBMITTED BY | `item.submitted_by_name ?? "Unknown"` | text | Yes | API — `submitted_by_asc`/`submitted_by_desc` (join User.name lower) | null → "Unknown", last |
| 5 | Age | AGE | `relativeAge(item.created_at)` (+ aged cue) | derived relative time | Yes | API — `age_asc` (created_at desc = newest/least age first) / `age_desc` (created_at asc = oldest first) | non-null |
| 6 | Status | STATUS | `<StatusPill status={item.status}/>` + override/no-approver sublines | enum/status | Yes | API — `status_asc`/`status_desc` (logical rank proposed→approved/rejected — Q1) | never empty |

#### INV-2 — Stock on hand (`/inventory`)

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | Material | MATERIAL | `item.material_name` link `/inventory/materials/{material_id}` + code subline + Min subline | link-text | Yes | API — `material_asc`/`material_desc` (Material.name/code lower) | null name → code, last |
| 2 | Location | LOCATION | `item.location_code` + transit sublines | text | Yes | API — `location_asc`/`location_desc` (location code coalesce "Unassigned") | null/Unassigned last (underlying null last) |
| 3 | On hand | ON HAND | `{item.on_hand} {item.unit}` | number (decimal) | Yes | API — `on_hand_asc`/`on_hand_desc` | non-null numeric |
| 4 | Available / Min | AVAILABLE / MIN | `{item.available} / {effectiveMinimum ?? "—"} {item.unit}` + minimum source / incoming pending sublines | derived numeric/text | Yes | API — `available_asc`/`available_desc` (primary displayed value `available`; tie `minimum_level/effective_minimum` numeric then material/location identity) — confirm mapping Q10 | available non-null; missing min sorts last within ties |
| 5 | Proposed | PROPOSED | `item.proposed` | number | Yes | API — `proposed_asc`/`proposed_desc` | non-null numeric |
| 6 | Held | HELD | `item.held` | number | Yes | API — `held_asc`/`held_desc` | non-null numeric |
| 7 | Reorder | REORDER | `stockReorderLabel(item.reorder_quantity)` ("—" if zero/null) | derived numeric | Yes | API — `reorder_asc`/`reorder_desc` | zero/null → "—", last |
| 8 | Status | STATUS | `<StatusPill status={effectiveStockStatus(item)} label={stockStatusLabel(...)}/>` + action link | enum/status | Yes | API — `status_asc`/`status_desc` (effectiveStockStatus = `negative_exception ? "negative_exception" : stock_status`; logical rank — Q1) | never empty |
| 9 | Last movement | LAST MOVEMENT | `formatDateTime(item.last_activity_at)` | datetime | Yes | API — `last_activity_asc`/`last_activity_desc` | null/invalid → "—", last |

Note: the appended unassigned-balance block (`/v1/inventory/balances`) uses the same 9 headers with only 8 cells (existing layout defect) and is not from the paginated availability query — see risk/Q9.

#### INV-3 — Movement ledger (`/inventory`)

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | When (IST) | WHEN (IST) | `<time dateTime={item.created_at} title={UTC}>{formatDateTime(item.created_at)}</time>` | datetime | Yes | API — `created_at_asc`/`created_at_desc` (default desc) | null/invalid last |
| 2 | Material | MATERIAL | `item.material_name ?? item.material_code ?? "Material"` + code/location subline | derived/link text | Yes | API — `material_asc`/`material_desc` (Material name/code join) | missing → code, last |
| 3 | Movement | MOVEMENT | `movementQuantitySummary(transaction_type, quantity, unit)` + condition subline | derived text | Yes | API — `movement_asc`/`movement_desc` (transaction_type label rank + quantity) | never empty |
| 4 | Ticket | TICKET | `item.ticket_code ?? "No ticket"` | text | Yes | API — `ticket_asc`/`ticket_desc` (Ticket.code lower) | null last |
| 5 | Status | STATUS | `<StatusPill status={item.status}/>` | enum/status | Yes | API — `status_asc`/`status_desc` (logical rank — Q1) | never empty |
| 6 | Submitted by | SUBMITTED BY | `item.submitted_by_name ?? "Unknown"` | text | Yes | API — `submitted_by_asc`/`submitted_by_desc` (User.name lower) | null last |

#### INV-4 — Balance projection drift table (`ProjectionHealthPanel`)

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | Material | MATERIAL | `item.material_code ?? "Unknown material"` + material UUID subline | derived text | Yes | API — `material_asc`/`material_desc` (offset-paged; reset offset 0 on sort) | missing code last |
| 2 | Location | LOCATION | `item.location_code ?? "Unassigned"` + location UUID subline | derived text | Yes | API — `location_asc`/`location_desc` | Unassigned null last |
| 3 | Projected on hand | PROJECTED ON HAND | `formatProjectionQuantity(item.balance_on_hand)` | number | Yes | API — `projected_asc`/`projected_desc` | non-finite → "—", last |
| 4 | Ledger on hand | LEDGER ON HAND | `formatProjectionQuantity(item.ledger_on_hand)` | number | Yes | API — `ledger_asc`/`ledger_desc` | non-finite → "—", last |
| 5 | Difference (ledger − projected) | DIFFERENCE (LEDGER − PROJECTED) | `formatProjectionDifference(item.difference)` | number | Yes | API — `difference_asc`/`difference_desc` | non-finite last |
| 6 | Other differing fields | OTHER DIFFERING FIELDS | `projectionOtherFields(item.fields)` joined labels | derived text | Yes | API — `other_fields_asc`/`other_fields_desc` (displayed text over full snapshot, offset paging) | none → "—", last |

#### INV-5 — Stock by location (material detail)

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | Location | LOCATION | `row.location_code` (+ " (inactive)", record-stock link) | text/link | Yes | API — `location_asc`/`location_desc` (`/v1/inventory/availability?material_id=...&sort=`) | null last |
| 2 | On hand | ON HAND | `{row.on_hand} {row.unit}` | number | Yes | API — `on_hand_asc`/`on_hand_desc` | non-null |
| 3 | Proposed | PROPOSED | `row.proposed` | number | Yes | API — `proposed_asc`/`proposed_desc` | non-null |
| 4 | Incoming pending | INCOMING PENDING | `row.incoming_pending ?? 0` | number | Yes | API — `incoming_pending_asc`/`incoming_pending_desc` | null treated 0/empty last? (Q6; proposed: zero not empty for numeric counts, 0 sorts numerically) |
| 5 | Held | HELD | `row.held` | number | Yes | API — `held_asc`/`held_desc` | non-null |
| 6 | Available | AVAILABLE | `row.available` | number | Yes | API — `available_asc`/`available_desc` | non-null |
| 7 | Min | MIN | `row.minimum_level ?? row.effective_minimum` + minimum source subline | number derived | Yes | API — `minimum_asc`/`minimum_desc` | null → "—", last |
| 8 | Reorder | REORDER | `stockReorderLabel(row.reorder_quantity)` | derived numeric | Yes | API — `reorder_asc`/`reorder_desc` | zero/null → "—", last |
| 9 | Status | STATUS | effective stock status pill + transit subtext | enum/status | Yes | API — `status_asc`/`status_desc` (logical rank — Q1) | never empty |
| 10 | Last movement | LAST MOVEMENT | `formatDateTime(row.last_activity_at)` | datetime | Yes | API — `last_activity_asc`/`last_activity_desc` | null last |

#### INV-6 — Location master (`/inventory/locations`)

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | Location | LOCATION | `location.name` + `location.code` subline | text | Yes | API — `name_asc`/`name_desc` (default asc) | non-null |
| 2 | Kind | KIND | `location.kind` | enum text | Yes | API — `kind_asc`/`kind_desc` | non-null |
| 3 | Links | LINKS | `locationLinkDisplay(location).user` (engineer name/fallback) | derived text | Yes | API — `links_asc`/`links_desc` (joined `user_name` lower, nulls last) | null → "—", last |
| 4 | Status | STATUS | `location.active ? "Active" : "Inactive"` | bool/status | Yes | API — `status_asc`/`status_desc` (active flag; logical order Q1) | non-null |
| 5 | Warehouse | WAREHOUSE | `locationLinkDisplay(location).warehouse` (`CODE · Name`) | derived text | Yes | API — `warehouse_asc`/`warehouse_desc` (warehouse code/name join) | null → "—", last |
| 6 | (blank) | — | `<details>` edit/deactivate controls | action | No — action column | None | — |

#### INV-7 — Availability by location (`/inventory/locations`)

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | Material | MATERIAL | `item.material_name` + code/status/min/reorder/incoming sublines | derived text | Yes | API — `material_asc`/`material_desc` (Material.name/code lower) | null name → code, last |
| 2 | Location | LOCATION | `item.location_code` | text | Yes | API — `location_asc`/`location_desc` | null last |
| 3 | On hand | ON HAND | `{item.on_hand} {item.unit}` | number | Yes | API — `on_hand_asc`/`on_hand_desc` | non-null |
| 4 | New | NEW | `item.new_quantity` | number | Yes | API — `new_asc`/`new_desc` | non-null |
| 5 | Used/collected | USED/COLLECTED | `item.used_collected_quantity` | number | Yes | API — `used_collected_asc`/`used_collected_desc` | non-null |
| 6 | Held | HELD | `item.held` | number | Yes | API — `held_asc`/`held_desc` | non-null |
| 7 | Available | AVAILABLE | `item.available` | number | Yes | API — `available_asc`/`available_desc` | non-null |

#### INV-8 — Stock holds (`/inventory/holds`)

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | Material | MATERIAL | `materialNames.get(hold.material_id) ?? hold.material_code ?? "Material"` + code/source subline | derived text | Yes | API — `material_asc`/`material_desc` (join Material name/code lower on backend) | missing → code, last |
| 2 | Location | LOCATION | `hold.location_code ?? hold.location_id` | derived text | Yes | API — `location_asc`/`location_desc` (join StockLocation.code lower) | null last |
| 3 | Quantity | QUANTITY | `hold.quantity` | number | Yes | API — `quantity_asc`/`quantity_desc` | non-null |
| 4 | Status | STATUS | `<StatusPill status={hold.status}/>` | enum/status | Yes | API — `status_asc`/`status_desc` (logical rank active/released/expired — Q1) | never empty |
| 5 | Lifecycle | LIFECYCLE | `Expires {expires_at}` + Created/Released sublines | derived datetime | Yes | API — `expires_asc`/`expires_desc` (primary displayed expiry; nulls last; tie id) | null → "—", last |
| 6 | Action | ACTION | Inline release form or "No action" | action | No — action column | None | — |

#### INV-9 — Stock transfers list (`/inventory/transfers`)

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | Transfer | TRANSFER | `transfer.code` link + "View transfer" | link-text | Yes | API — `code_asc`/`code_desc` (code lower unique) | non-null |
| 2 | Status | STATUS | `<StatusPill status={transfer.status}/>` (dispatched/received/cancelled) | enum/status | Yes | API — `status_asc`/`status_desc` (logical rank — Q1) | never empty |
| 3 | Route | ROUTE | `source_location_code ?? "—"` → `destination_location_code ?? "—"` + kinds | derived composite text | Yes | API — `route_asc`/`route_desc` (source code lower nulls last, then destination code, tie id; joins location aliases) | missing code last |
| 4 | Lines | LINES | `{lines.length} line(s)` + unit quantity summary | derived text | Yes | API — `lines_asc`/`lines_desc` (line count numeric via correlated subquery, tie id) | non-null |
| 5 | In transit | IN TRANSIT | `transitTotals` from `line.in_transit_quantity` (>0) else "—" | derived number | Yes | API — `in_transit_asc`/`in_transit_desc` (sum in-transit quantity; zero/null displayed "—" sorted last, tie id) | zero/null last |
| 6 | Dispatched | DISPATCHED | `formatDateTime(transfer.dispatched_at)` + dispatched_by subline | datetime | Yes | API — `dispatched_asc`/`dispatched_desc` (dispatched_at, nulls last, tie id) | null → "—", last |
| 7 | Received / cancelled | RECEIVED / CANCELLED | received_at/by else cancelled_at/by else "—" + cancel reason | derived datetime | Yes | API — `completed_asc`/`completed_desc` (`coalesce(received_at, cancelled_at)`, nulls last, tie id) | null → "—", last |

#### INV-10 — Transfer lines (detail)

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | Material | MATERIAL | `line.material_name ?? line.material_code ?? "Material"` + code/line subline | derived text | Yes | SSR (`lines_sort`) | missing → code, last |
| 2 | Qty | QTY | `{line.quantity} {line.unit}` | number | Yes | SSR | null last |
| 3 | Condition | CONDITION | `line.condition` | enum text | Yes | SSR | null last |
| 4 | Serials | SERIALS | `line.part_serials.join(", ")` or "—" | text list | Yes | SSR (displayed joined string) | empty → "—", last |
| 5 | In transit | IN TRANSIT | `line.in_transit_quantity > 0 ? … : "—"` | derived number | Yes | SSR | zero → "—", last |
| 6 | Ledger | LEDGER | `transferLineLedgerLinks(line)` serial Out/In/Return links or "—" | derived link/text | Yes | SSR (sort by displayed serial/link text) | none → "—", last |

#### INV-11 — Receipt material picker (`/inventory/receipts`, when no material selected)

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | Material | MATERIAL | `material.name` + `material.code` + ` · serialised` | text | Yes | API — `name_asc`/`name_desc` (`/v1/materials?...&sort=`, `picker_sort`) | non-null |
| 2 | Unit | UNIT | `material.unit` | text | Yes | API — `unit_asc`/`unit_desc` | null last |
| 3 | Default location | DEFAULT LOCATION | `material.default_stock_location ?? "—"` | text | Yes | API — `default_location_asc`/`default_location_desc` (location code join, nulls last) | null → "—", last |
| 4 | Select | SELECT | Link "Receive this material" | action | No — selection action column | None | — |

#### INV-12 — Recorded supplier receipts (`/inventory/receipts`)

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | When (IST) | WHEN (IST) | `formatDateTime(receipt.created_at)` | datetime | Yes | API — `created_at_asc`/`created_at_desc` (`/v1/inventory/receipts?...&sort=`, default desc) | null/invalid last |
| 2 | Supplier | SUPPLIER | `receipt.supplier_name ?? "—"` | text | Yes | API — `supplier_asc`/`supplier_desc` (supplier_name lower) | null last |
| 3 | Reference | REFERENCE | `grn_reference ? "GRN " + grn_reference : "Invoice " + (invoice_reference ?? "—")` + sub invoice/line | derived text | Yes | API — `reference_asc`/`reference_desc` (coalesce GRN reference, invoice reference lower, nulls last) | null → "—", last |
| 4 | Material | MATERIAL | `receipt.material_name ?? receipt.material_code ?? "Material"` + code | derived text | Yes | API — `material_asc`/`material_desc` (Material name/code join) | missing → code, last |
| 5 | Qty | QTY | `{receipt.quantity} {receipt.unit}` | number | Yes | API — `qty_asc`/`qty_desc` (quantity numeric) | non-null |
| 6 | Location | LOCATION | `receipt.stock_location ?? "Unassigned"` | derived text | Yes | API — `location_asc`/`location_desc` (stock_location code lower, nulls last) | null → "Unassigned", last |
| 7 | Open | OPEN | Link "View" to `/inventory/{receipt.id}` | action | No — open action column | None | — |

#### INV-13 — Cycle count sessions (`/inventory/cycle-counts`)

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | Count | COUNT | `item.code` link + scope/blind sublines + previous-count link | link-text | Yes | API — `code_asc`/`code_desc` (code lower) | non-null |
| 2 | Location | LOCATION | `item.location_code ?? "—"` + name subline | text | Yes | API — `location_asc`/`location_desc` (StockLocation.code join lower) | null → "—", last |
| 3 | Progress | PROGRESS | `countProgressLabel(item)` (derived counted/line counts) | derived text | Yes | API — `progress_asc`/`progress_desc` (counted_count / line_count numeric rank) | no lines → last |
| 4 | Variances | VARIANCES | `countListVarianceLabel(item)` + match label | derived text | Yes | API — `variances_asc`/`variances_desc` (variance_count numeric) | non-null |
| 5 | Adjustments | ADJUSTMENTS | draft/in_progress "— / Not submitted yet"; 0 "No adjustments"; else `{n} total` + status counts | derived text | Yes | API — `adjustments_asc`/`adjustments_desc` (adjustment_count numeric; empty/unsubmitted last) | unsubmitted → last |
| 6 | Status | STATUS | `<StatusPill status={mapped} label={countStatusLabel}/>` | enum/status | Yes | API — `status_asc`/`status_desc` (logical rank draft→in_progress→submitted→closed/closed_with_rejections/cancelled — Q1) | never empty |
| 7 | Created / submitted | CREATED / SUBMITTED | `formatDateTime(created_at)` + `Submitted …`/`Not submitted` | datetime | Yes | API — `created_at_asc`/`created_at_desc` (default desc) | null/invalid last |
| 8 | Action | ACTION | Link "Open" | action | No — action column | None | — |

#### INV-14 — Cycle count result table (`CycleCountSheet`, submitted/closed/cancelled)

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | Material | MATERIAL | `line.material_code ?? "—"` + `line.material_name` | derived text | Yes | Client sort of complete `session.lines` via URL `result_sort` prop | missing code last |
| 2 | Condition | CONDITION | `conditionLabel(line.condition)` | derived text | Yes | Client (`result_sort`) | null last |
| 3 | Expected | EXPECTED | `expected_quantity === null ? "—" : "{qty} {unit}"` | number | Yes | Client (`result_sort`) | null → "—", last |
| 4 | Counted | COUNTED | `counted_quantity === null ? "—" : "{qty} {unit}"` | number | Yes | Client (`result_sort`) | null → "—", last |
| 5 | Counted by | COUNTED BY | `last_counted_by_name ?? "—"` + time if counted | derived text+datetime | Yes | Client (`result_sort`) | not counted/last |
| 6 | Variance | VARIANCE | `counted_quantity === null ? "—" : formatCountVariance(variance_quantity)` | derived number | Yes | Client (`result_sort`) | null → "—", last |
| 7 | Result | RESULT | `<StatusPill status={line.status} label={lineStatusLabel(line.status)}/>` | enum/status | Yes | Client (`result_sort`) | never empty; logical rank Q1 |
| 8 | Adjustment | ADJUSTMENT | `adjustment_status` pill + "View adjustment" link when transaction id, else "—" | derived status/action | Yes — data column (sort by adjustment status; link inside cell) | Client (`result_sort`) | no adjustment → "—", last |

#### INV-15 — Material picker (`/inventory/new`, when no material selected)

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | Material | MATERIAL | `material.name` + code/part/category sublines (row link) | link-text | Yes | API — `name_asc`/`name_desc` (`/v1/materials?...&sort=`) | non-null |
| 2 | Unit | UNIT | `material.unit` | text | Yes | API — `unit_asc`/`unit_desc` | null last |
| 3 | Default location | DEFAULT LOCATION | `material.default_stock_location ?? "Not set"` | text | Yes | API — `default_location_asc`/`default_location_desc` | null → last |
| 4 | Barcode | BARCODE | `material.barcode ?? "—"` | text | Yes | API — `barcode_asc`/`barcode_desc` | null → "—", last |
| 5 | (blank) | — | "Select" styled span (inner link) | action | No — action column | None | — |

### 2.3 Admin / import grids

#### ADM-1 — Catalogue models (`/admin/models`)

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | Model | MODEL | `model.name` (title) + `model.product_code` subline | text | Yes | API — `name_asc`/`name_desc` (default `name_asc`; lower name, product_code tie) | non-null |
| 2 | Brand · Family | BRAND · FAMILY | `model.brand` fallback `"—"` + ` · family` if present | derived text | Yes | API — `brand_asc`/`brand_desc` (brand lower, family secondary, nulls last; tie product_code) | brand/family null last |
| 3 | Status | STATUS | active `StatusPill` + "Active/Inactive · Website published/Not published" subline | bool/derived | Yes | API — `status_asc`/`status_desc` (active flag then website_published) | never empty; logical order Q1 |
| 4 | Usage | USAGE | `modelUsageLabel(model.equipment_usage_count)` (`Used by N equipment record(s)`) | derived int | Yes | API — `usage_asc`/`usage_desc` (COUNT equipment, numeric) | null count treated 0 numeric |
| 5 | Action | ACTION | Edit/Close link + History link | action | No — action column | None | — |

#### ADM-2 — Import field guide (`/admin/import`, reference)

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | Column | COLUMN | `row.column` (mono) | text | No — static reference table (Q2) | None | — |
| 2 | Required | REQUIRED | `row.required` ("Required"/"Optional") | text | No — static reference table (Q2) | None | — |
| 3 | Rules | RULES | `row.rules` | text | No — static reference table (Q2) | None | — |
| 4 | Example | EXAMPLE | `row.example` (mono) | text | No — static reference table (Q2) | None | — |

#### ADM-3 — Recent import batches (`/admin/import`)

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | Batch | BATCH | `item.filename` link + dataset/mode/id-slice subline | link-text | Yes | API — `batch_asc`/`batch_desc` (`/v1/imports?limit=20&sort=`, filename lower) | non-null |
| 2 | Uploaded | UPLOADED | `formatDateTime(item.created_at)` + `by created_by_name` | datetime | Yes | API — `uploaded_asc`/`uploaded_desc` (created_at, id tie) | null/invalid last |
| 3 | Rows / errors | ROWS / ERRORS | `{row_count} rows` + ` · N error(s)` | derived int | Yes | API — `rows_asc`/`rows_desc` (row_count numeric, then error_count) | non-null |
| 4 | Status | STATUS | `<StatusPill status={item.status} label={importStatusLabel(...)}/>` | enum/status | Yes | API — `status_asc`/`status_desc` (logical import lifecycle rank — Q1) | never empty |
| 5 | (blank) | — | Open/Reopen batch link (`importBatchOpenLabel`) | action | No — action column | None | — |

#### ADM-4 — Import validation errors (`/admin/import?batch_id=...`)

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | Line | LINE | `error.line` (mono) | int | Yes | SSR (`errors_sort`) | non-null |
| 2 | Column | COLUMN | `error.column` (mono) | text | Yes | SSR | non-null |
| 3 | Code | CODE | `error.code` (mono) | text | Yes | SSR | non-null |
| 4 | Message | MESSAGE | `error.message` + `How to fix: {importErrorHelp(code)}` | text | Yes | SSR | non-null |
| 5 | Value | VALUE | `error.value ?? "—"` (mono) | text | Yes | SSR | null → "—", last |

#### ADM-5 — Opening stock preview (`/admin/import?batch_id=...`)

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | Line | LINE | `row.line` | int | Yes | SSR (`preview_sort`) | non-null |
| 2 | Material | MATERIAL | `row.material_name ?? row.material_code` + code subline | derived text | Yes | SSR | missing code last |
| 3 | Location | LOCATION | `row.location_code` | text | Yes | SSR | null last |
| 4 | Quantity | QUANTITY | `{row.quantity} {row.unit ?? ""}` | number | Yes | SSR | null last |
| 5 | Current on hand | CURRENT ON HAND | `row.current_on_hand ?? "—"` | number | Yes | SSR | null → "—", last |
| 6 | Projected on hand | PROJECTED ON HAND | `row.projected_on_hand ?? "—"` | number | Yes | SSR | null last |
| 7 | Condition | CONDITION | `row.condition ?? "—"` | text | Yes | SSR | null last |
| 8 | Reason | REASON | `row.reason ?? "—"` | text | Yes | SSR | null last |

#### ADM-6 — Material import preview (`/admin/import?batch_id=...`)

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | Line | LINE | `row.line` | int | Yes | SSR (`preview_sort`) | non-null |
| 2 | Action | ACTION | `<StatusPill status={row.action ?? "skip"}/>` | enum/status | Yes | SSR (status label/rank) | missing → "skip" |
| 3 | Material | MATERIAL | `row.material_name ?? row.material_code` + code subline | derived text | Yes | SSR | missing code last |
| 4 | Reference | REFERENCE | `row.reference ?? "—"` | text | Yes | SSR | null last |
| 5 | Changed fields | CHANGED FIELDS | `changed_fields.join(", ")` else "No changes"/"New material fields" | derived text | Yes | SSR (displayed string) | placeholder sorted last? (treat no-change rows last — Q6) |

#### ADM-7 — Import result report (`/admin/import?batch_id=...`)

| # | Current header | UPPERCASE header | Data field / rendered value | Type | Sortable | Sort execution | Empty-value handling |
|---|---|---|---|---|---|---|---|
| 1 | Line | LINE | `row.line` | int | Yes | SSR (`result_sort`) | non-null |
| 2 | Action | ACTION | `importActionLabel(row.action)` | derived text | Yes | SSR | non-null |
| 3 | Reference | REFERENCE | `row.reference` | text | Yes | SSR | null last |
| 4 | Status | STATUS | `row.status` (raw text) | text | Yes | SSR | non-null |
| 5 | Message | MESSAGE | `row.message ?? "—"` | text | Yes | SSR | null last |

---

## 3. Default sort column and direction per grid

Current default order is kept for every grid unless the user decides otherwise (Q1/status rank does not change the default order). "Omitted" means the dashboard does not send `sort` when the default is active; the backend keeps its existing default SQL order. The visible header whose indicator is active at default is noted; grids whose default is an implicit column not shown (`created_at`) show no active indicator until a user sorts.

| ID | Grid | URL sort param | Default sort column / direction (current order preserved) | Backend default key (when param omitted) | Header indicator at default | Params removed when sort changes | Params preserved when sort changes |
|---|---|---|---|---|---|---|---|
| OPS-1 | Centre directory | `sort` | `newest` (Centre created_at desc, id desc) — implicit (no Created column) | existing `newest` | none active; select shows "Newest added" (Q11) | `cursor`, `page` | `q`, `district`, `pin`, `status` |
| OPS-2 | Centre approvals queue | `sort` (legacy `order` accepted) | pending: oldest first (created_at asc, id asc); decided: newest first (created_at desc, id desc) | existing status-dependent default (`order` alias maps `oldest`/`newest`) | pending: AGE ▼ (oldest = largest age); decided: RECEIVED ▼ | `cursor` | `status`, `kind`, `q`, `requester_phone`, `centre_id` (tabs/filters carry sort) |
| OPS-3 | Service tickets | `sort` | created_at desc, id desc (newest first; Age ascending = newest/least age) | existing created_at desc | AGE ▲ | `cursor` (unused today) | `status` |
| OPS-4 | Commercial register | `sort` | Quotation created_at desc, id desc (newest first) — implicit | existing created_at desc | none active | `cursor` | `q`, `status`, `po_status`, `centre_id`, `engineer_id`, `from_date`, `to_date`, `min_value`, `max_value` |
| OPS-5 | Approvals quotation lines | `quote_lines_sort` | `#` = line_no asc | API line_no order | `#` ▲ | none | `cursor` (inbox), `decided`, `doc` |
| OPS-6 | Approvals PO lines | `po_lines_sort` | `#` = line_no asc | API line_no order | `#` ▲ | none | `cursor` (inbox), `decided`, `doc` |
| OPS-7 | Approval chain(s) | `chain_sort` / `po_chain_sort` | Step = sequence_no asc, created_at asc | API chain order | STEP ▲ | none | `done`, `error` (preserve any) |
| OPS-8 | Quotation lines (detail) | `lines_sort` | `#` = line_no asc | API line_no order | `#` ▲ | none | any current params |
| OPS-9 | Linked PO lines (detail) | `po_lines_sort` | `#` = line_no asc | API line_no order | `#` ▲ | none | any current params |
| OPS-10 | Delivery and send history | `deliveries_sort` | SENT = created_at desc, id desc | API order | SENT ▼ | none | any current params |
| OPS-11 | Parts releases | `releases_sort` | RELEASED = released_at desc, id desc | API order | RELEASED ▼ | none | any current params |
| OPS-12 | Commercial outbox monitor | `sort` | EVENT TYPE asc (alphabetical) | `outbox-report` sorted by event_type | EVENT TYPE ▲ | none | `from`, `to`, `confirm_all` |
| OPS-13 | Notifications delivery monitor | `outbox_sort` | CREATED = created_at desc, id desc | existing created_at desc | CREATED ▼ | `outbox_cursor` | `status` (tab), `outbox_status`, `outbox_template`, `outbox_from`, `outbox_to`, inbox `cursor`, `notice`, `error` |
| OPS-14 | Reports — Visits | `sort` | CREATED = Ticket.created_at desc, id desc | existing created_at desc | CREATED ▼ | `trail`, `cursor` | `tab=visits` + visits filters, `limit` |
| OPS-15 | Reports — Materials | `sort` | CREATED = InventoryTransaction.created_at desc, id desc | existing created_at desc | CREATED ▼ | `trail`, `cursor` | `tab=materials` + materials filters, `limit` |
| OPS-16 | Audit events | `sort` | TIME = AuditLog.created_at desc, id desc | existing created_at desc | TIME ▼ | `cursor` | `entity`, `entity_id`, `action`, `actor`, `reason`, `date_from`, `date_to`, `limit` |
| INV-1 | Pending movements | `pending_sort` | AGE? current backend newest first = created_at desc, id desc → Age ascending (newest/least age first) | existing created_at desc | AGE ▲ | `pending_cursor` | `count` filter, all other `/inventory` params incl. `movement_sort`, `stock_cursor` |
| INV-2 | Stock on hand | `stock_sort` | Material code asc, location code asc (backend availability order) | existing material/location code asc | MATERIAL ▲ | `stock_cursor` | `stock_location`, `stock_view`, `stock_status`, `stock_part` + other `/inventory` params |
| INV-3 | Movement ledger | `movement_sort` | WHEN (IST) = created_at desc, id desc ("Newest first") | existing created_at desc | WHEN (IST) ▼ | `cursor` | `type`, `location`, `centre`, `from`, `to` + other `/inventory` params |
| INV-4 | Projection drift table | `projection_sort` (initial/optional) | Material code asc, material id, location code, location id | existing snapshot order | MATERIAL ▲ | none (client resets offset to 0 before server action) | offset not in URL today |
| INV-5 | Stock by location (material detail) | `stock_sort` | Location code asc (single material; backend material_code then location_code) | existing order | LOCATION ▲ | none | `tab`, `history_cursor` |
| INV-6 | Location master | `sort` | Location name asc, code asc | existing name asc | LOCATION ▲ | none | `q`, `status`, `view` |
| INV-7 | Availability by location | `availability_sort` | Material code asc, location code asc | existing order | MATERIAL ▲ | none | `view`, `q`, `status` |
| INV-8 | Stock holds | `sort` | created_at desc (add id desc tie-breaker as deterministic default) — implicit; no Created column | existing created_at desc | none active | none | `q` (picker), `created`, `released` |
| INV-9 | Stock transfers | `sort` | cancelled view: cancelled_at desc, id desc; otherwise created_at desc, id desc | existing status-dependent default | cancelled view: RECEIVED / CANCELLED ▼; other views implicit (no Created column) | `cursor` | `status`, `source_location_id`, `destination_location_id`, `material_id` |
| INV-10 | Transfer lines | `lines_sort` | API line order (line_no asc) | API order | #? no `#` column; first column MATERIAL default none active unless line order mapped to line_no — display none active | none | `history_cursor` |
| INV-11 | Receipt material picker | `picker_sort` | Material name asc, code asc | existing name asc, code asc | MATERIAL ▲ | none | draft params (`supplier`, `grn`, `invoice_reference`, `invoice_date`, `grn_line_no`, `location_id`), `filter_*` params, `q` |
| INV-12 | Recorded supplier receipts | `sort` | WHEN (IST) = created_at desc, id desc ("newest first") | existing created_at desc | WHEN (IST) ▼ | `trail`, `cursor` | `filter_supplier`, `filter_q`, `filter_material_id`, `filter_location_id`, `filter_from`, `filter_to` |
| INV-13 | Cycle count sessions | `sort` | created_at desc, id desc ("newest first") — implicit | existing created_at desc | none active | `cursor` | `status`, `location_id`, `q`, `date_from`, `date_to` |
| INV-14 | Cycle count result table | `result_sort` | line_no asc, id asc | client default line order | none active (no line-no column) | none | `history_cursor`, other count-detail params |
| INV-15 | Material picker (new movement) | `sort` | Material name asc, code asc | existing name asc, code asc | MATERIAL ▲ | none | `kind`, `reason`, `quantity`, `part_serial`, `q` |
| ADM-1 | Catalogue models | `sort` | Model name asc, product_code asc | existing name asc | MODEL ▲ | none | `q`, `tab`, `edit` |
| ADM-3 | Recent import batches | `sort` | UPLOADED = created_at desc, id desc | existing created_at desc | UPLOADED ▼ | none | `dataset` |
| ADM-4 | Validation errors | `errors_sort` | Line asc (created_at asc tie) | page default `batch.errors` order | LINE ▲ | none | `batch_id`, `dataset` |
| ADM-5 | Opening stock preview | `preview_sort` | Line asc (stored preview order) | page default `batch.preview` order | LINE ▲ | none | `batch_id`, `dataset` |
| ADM-6 | Material import preview | `preview_sort` | Line asc (stored preview order) | page default `batch.preview` order | LINE ▲ | none | `batch_id`, `dataset` |
| ADM-7 | Import result report | `result_sort` | Line asc | page default `batch.result_rows` order | LINE ▲ | none | `batch_id`, `dataset` |

---

## 4. Implementation plan

### 4.1 Shared component and URL/helper layer

1. **`dashboard/lib/grid-sort.ts`** (pure, tested):
   - `type SortDir = "asc" | "desc"`; `parseGridSort(raw, allowList, fallback)`; `toggleSortHref(...)`; `buildGridSortHref(pathname, searchParams, { param, value, resetParams })` that copies every existing param except the listed reset params (so search/filters/tabs/view and other grids' cursors are preserved), then sets/removes `param` (omits when value equals default); supports hash preservation where needed.
   - `ariaSortFor(current, ascValue, descValue)` → `"ascending" | "descending" | "none"`; `nextClickDirection(current, ascValue, descValue)`.
   - `compareNullable` helpers (case-insensitive text via `localeCompare` with `sensitivity: "base"`/numeric aware where appropriate, numbers, dates, numeric strings/paisa) with **empty-last in both directions**, stable ties by original index or explicit tie key; `sortRows(rows, keyFn, dir, tieFn)` for SSR/client grids.
2. **`dashboard/components/ui/GridSortHeader.tsx`** (link mode, no client hooks so it works inside server and client components) + **`GridHeadCell`**:
   - Renders `<th scope="col" aria-sort=... className="grid-th ...">` for semantic tables or `<span role="columnheader" aria-sort=...>` for ARIA/div grids.
   - Active indicator `▲`/`▼` / inactive `↕` marked `aria-hidden="true"`; link accessible label ("Sort by {label} ascending/descending" / current state); plain text for non-sortable headers; all headers carry shared `.grid-th` uppercase class.
   - For div grids without table semantics, add `role="table"`/`role="row"`/`role="columnheader"`/`role="cell"` where missing (import error/preview/result tables, queue/tickets header rows — remove `aria-hidden="true"` from header rows; move sort controls out of row links) so `aria-sort` is valid; full-row links in queue/tickets/new-movement picker get an explicit cell/link structure only as needed to keep semantics valid (no visual change).
3. **`dashboard/components/ui/GridSortHeaderButton.tsx`** (`"use client"`): same visuals/aria-sort for client-held sorts (`ProjectionHealthPanel` server-action sort; optional fallback). It calls the shared comparator or emits `onSort`.
4. **`dashboard/components/ui/GridMobileSort.tsx`**: compact "Sort by" links/select (no JS) generated from the grid's sortable columns, rendered near the grid; CSS shows it only at the breakpoint where the head is hidden: `.queue` grids ≤1200px, `.table`/`.ledger`/model table ≤760px; semantic tables whose `thead` is visually clipped (centres/reports) show it ≤760px; horizontally scrollable tables keep visible headers (no mobile bar). Hidden inputs preserve all other params; resets the grid cursor.
5. **`app/globals.css`**: shared uppercase header rule `.grid-th` (+ `letter-spacing` consistent with existing report headers), sort affordance/indicator/focus styles, `.grid-mobile-sort` responsive rules, role/button reset. Existing narrow-screen card/stacked layouts (centres-table ≤760, reports-table ≤760, queue cards ≤1200, ledger cards ≤760, receipts/transfers single-column labels, model admin cards ≤760, import table horizontal scroll) remain unchanged. Existing uppercase `data-label` mobile labels stay.
6. **URL-state helpers to update** (so sort survives paging/filters/tabs and changes reset cursors):
   - `lib/centres-list.ts` (`centresListHref` accept new sort values; Clear resets), `lib/queue.ts` (`parseQueueFilters`/`queueReturnTo` map new `sort`, keep `order` compatibility; tabs carry sort), `lib/commercial-register.ts`, `lib/reports.ts` (`reportHref`/`parseReportSearchParams` add `sort`, sort change clears `trail`), `lib/audit.ts` (`parseAuditFilters`/`buildAuditPageHref` add `sort`), `lib/notifications.ts` (`outbox_query`/`buildNotificationsHref` add `outbox_sort`), `lib/inventory-ledger.ts`, `lib/inventory-stock.ts`, `lib/receipts-filters.ts`, `lib/receipt-query-state.ts`, `lib/transfers-list.ts`, `lib/cycle-counts.ts`, `lib/model-admin.ts`, plus page-local `inventoryHref`, `buildMaterialsHref`, `buildLocationsListHref`, `buildTransferListHref`, `buildCountsHref`, `buildReceiptsHref`, model/import helpers.
   - Existing filter forms/tabs that drop other params get hidden sort inputs where the grid keeps its sort (e.g., notification tabs/outbox form preserve `outbox_sort`; reports tab/filter/chips preserve `sort`; inventory panel filters preserve the other grids' sort params; tickets tabs preserve `sort`). Known pre-existing dropped params (tickets `q`/`cursor`, notifications `status=archived`) are not expanded except where needed to preserve sort; note in progress entry.
7. **Page integration**: parse each grid's sort param with `parseGridSort(allowList)` (invalid value falls back to default on the dashboard, backend rejects invalid 422); pass `sort` to `apiGet` only when non-default; render shared headers; for SSR grids sort the complete array (with `sortRows`) before mapping rows. Keep default query strings unchanged (default sort omitted) so existing API mocks/tests mostly stay valid.

### 4.2 Backend changes (all additive query parameters)

**Shared backend helpers (`app/services/pagination.py`)**:
- Add versioned sort cursor encoding/decoding including the sort discriminator, sort key value (normalised: ISO datetime, decimal/int, lowercased text, or null), and unique row id (or unique code pair) tie-breaker; decode rejects malformed or wrong-sort cursors with 422 `VALIDATION_FAILED` (`field: cursor`, "Use the next_cursor value from the previous page."). Existing default-sort cursor formats stay accepted for backward compatibility (legacy `created_at|id`, centres text cursor, materials pair cursor, availability pair cursor) or are upgraded only if all existing tests/callers are updated — verify.
- Add shared keyset predicate helper for nullable scalar keys: order by `key IS NULL` (so nulls last both directions), `key <or> dir`, `id <or> dir`; cursor predicate mirrors branches (non-null key branch + null-key branch) and direction. Every sort allow-list validates with `validation_error("Unknown <resource> sort.", fields=[{"field": "sort", ...}])` (HTTP 422 `VALIDATION_FAILED`) mirroring centres.
- Role-hidden sort (price/cost on materials): explicit 403 `SORT_FIELD_FORBIDDEN` with field message (recommended; Q7).

| Endpoint (route; service) | Grids served | Sort allow-list additions (default kept) | Cursor/ordering mechanics | Scope / masking enforcement |
|---|---|---|---|---|
| `GET /v1/centres` (`centres.py:list_centres`, `services/centres.py:list_centres`) | OPS-1 | Keep `newest`, `oldest`, `name_asc`, `name_desc`, `updated`. Add `district_asc/desc`, `phones_asc/desc`, `version_asc/desc`, `approved_asc/desc`, `updated_asc` | Per-sort keyset cursor + `id` tie-breaker; joins Address only when district/pin/sort district/phones? (phones is on Centre; district join when district sort/filter); phones first-element expression cross-dialect (JSON index / `json_extract` vs `->>`); existing `total_count` unchanged | `require_centre_read`; status/filters before sort; no role-hidden grid fields (phones are raw to all centre readers today; PAN not in grid) |
| `GET /v1/change-requests` (`change_requests.py:36-88`, `centres.py:list_change_requests`) | OPS-2 | Keep `order=oldest/newest` (legacy alias; default status-dependent). Add `sort`: `default`, `created_at_asc/desc`, `kind_asc/desc`, `centre_asc/desc`, `requester_asc/desc`, `status_asc/desc`; `sort` takes precedence over `order` | Sort-specific keyset cursor + `id` tie-breaker; joins Centre/User for displayed names; create-request centre name from `proposed_values` JSON (dialect expression or documented fallback); status rank via CASE; nullable keys null-last; `counts` unaffected (no sort/status) | `require_actor`; approver vs own-requester scope filter applied before sort; no phone sort key (phone not displayed); PAN masking in payload unchanged |
| `GET /v1/tickets` (`tickets.py:166-197`, `services/tickets.py:list_tickets`) | OPS-3 | Add `sort`: `default`/`created_at_desc` (current), `created_at_asc`, `age_asc` (created_at desc)/`age_desc` (created_at asc), `code_asc/desc`, `centre_asc/desc`, `service_asc/desc`, `status_asc/desc` | Sort-specific keyset cursor + `Ticket.id` tie-breaker; joins Centre, ServiceType (labels); displayed centre/service primary keys; status CASE rank; existing `status`/`centre_id` filters | `require_actor` + `_scope` (visitor/manager/team/admin) applied in SQL before sort; no masked fields |
| `GET /v1/commercial/register` (`commercial.py:662-706`, `services/commercial.py:list_commercial_register`) | OPS-4 | Add `sort`: `default`/`created_at_desc`, `created_at_asc`, `number_asc/desc`, `centre_asc/desc`, `value_asc/desc`, `po_asc/desc` (PO number primary; Q10), `status_asc/desc` | Sort-specific keyset cursor + `Quotation.id` tie; joins Centre/PO already present; coalesce number/po_number nulls last; status CASE rank; filters (`status`, `po_status`, centre, engineer, dates, value bounds, q) before sort; summary endpoint unchanged | `require_actor` + `_register_scope` (ticket visibility; master_data_admin restricted to own tickets; approvers team scope; system_admin all) applied before sort; amounts are visible to all scoped viewers (no price mask here) |
| `GET /v1/notifications/outbox` (`notifications.py:83-105`, `services/notifications.py:list_notification_outbox`) | OPS-13 | Add `sort`: `default`/`created_at_desc`, `created_at_asc`, `recipient_asc/desc`, `template_asc/desc`, `status_asc/desc`, `attempts_asc/desc`, `next_attempt_asc/desc`, `channel_asc/desc`, `error_asc/desc`, `sent_asc/desc` | Sort-specific keyset cursor + `id` tie; recipient sort uses **masked display key only** (recipient user name / id prefix / "Legacy", then last-3 digits from digits-only phone, never raw prefix; two rows equal masked key tie by id); nullable columns nulls last; filters (status/template/date range) before sort; `summary` unfiltered unchanged | `require_system_admin`; fixed response masking (`recipient_phone_masked`); sort expression must not order by raw phone or payload |
| `GET /v1/reports/visits` (`reports.py:82-127`, `services/reports.py`) | OPS-14 | Add `sort`: `default`/`created_at_desc`, `created_at_asc`, `ticket_asc/desc`, `status_asc/desc`, `centre_asc/desc`, `engineer_asc/desc`, `service_asc/desc`, `equipment_asc/desc`, `verification_asc/desc` | Sort-specific keyset cursor + `Ticket.id` tie; joins Centre/User/ServiceType/Equipment already; displayed-value keys (`coalesce` fallbacks); nulls last; `total_count`/`status_counts` before cursor/limit (unaffected by sort) | `require_actor` + `report_scope` (admin all; reporting manager own/manager/team; others own) before sort; no PII/price columns; exports keep existing fixed order (Q13) |
| `GET /v1/reports/materials` (`reports.py:130-181`, `services/reports.py`) | OPS-15 | Add `sort`: `default`/`created_at_desc`, `created_at_asc`, `ticket_asc/desc`, `material_asc/desc`, `type_asc/desc`, `qty_asc/desc`, `status_asc/desc`, `count_asc/desc`, `reason_asc/desc`, `centre_asc/desc`, `recorded_by_asc/desc` | Sort-specific keyset cursor + `InventoryTransaction.id` tie; joins Material/Ticket/Centre/User/StockCountSession; ticketless displayed movement label fallback; quantity numeric; nulls last; `total_count`/`quantity_totals` unchanged | `require_actor` + `report_scope` (admin/inventory all; reporting manager own+team submitters — MDA-251 documented exclusion preserved; others own) before sort; no price/cost fields in rows |
| `GET /v1/audit` (`audit.py:39-73`, `services/inventory.py:list_audit_events`) | OPS-16 | Add `sort`: `default`/`created_at_desc`, `created_at_asc`, `actor_asc/desc`, `action_asc/desc`, `entity_asc/desc`, `summary_asc/desc`, `request_asc/desc` | Sort-specific keyset cursor + `AuditLog.id` tie. Actor/Action/Entity/Request can be SQL expressions (User join; label maps). **Summary** is read-time role-masked (`_audit_summary` from masked before/after): compute masked summary per candidate row and sort/cursor on that displayed value (Python over filtered rows) — never sort raw payload; document performance risk/Q12 | `require_master_data`; non-system-admin entity allow-list (`AUDIT_MDA_ENTITIES`) enforced before sort (403 for disallowed entity); role masking (`pricing_visibility`, `redact_sensitive` for non-system-admin, masked actor phone) applied before/for sort key; before/after and price/cost never sortable fields |
| `GET /v1/inventory/transactions` + `GET /v1/inventory/receipts` (`inventory.py:414-480,726-770`, `inventory.py:list_transactions`) | INV-1, INV-3, INV-12 | Add `sort`: `default`/`created_at_desc`, `created_at_asc`, `material_asc/desc`, `ticket_asc/desc`, `movement_asc/desc`, `submitted_by_asc/desc`, `status_asc/desc`, `received`-specific `supplier_asc/desc`, `reference_asc/desc`, `qty_asc/desc`, `location_asc/desc`; `age_asc/desc` map to created_at desc/asc | Sort-specific keyset cursor + `InventoryTransaction.id` tie; joins User (submitter), Material, Ticket, location; displayed label/fallback keys; nulls last; `total_count` unchanged; filters (status/type/location/centre/dates/supplier/q) before sort | `require_inventory`; **cost fields excluded from sort allow-list** (`received_cost_price_minor` masked for non-cost roles and not displayed in grids — must not be sortable); no other masks |
| `GET /v1/inventory/transfers` (`inventory.py:532-553`, `inventory.py:list_transfers`) | INV-9 | Add `sort`: `default` (status-dependent cancelled/created desc), `created_at_asc/desc`, `cancelled_at_asc/desc`, `code_asc/desc`, `status_asc/desc`, `route_asc/desc`, `lines_asc/desc`, `in_transit_asc/desc`, `dispatched_asc/desc`, `completed_asc/desc` | Sort-specific keyset cursor + `StockTransfer.id` tie; joins/aliases source/destination `StockLocation`; correlated aggregate subqueries for line count and in-transit sum; `coalesce(received_at, cancelled_at)`; zero/null displayed "—" last; filters before sort | `require_inventory`; no masked fields/pricing |
| `GET /v1/inventory/availability` (`inventory.py:1076-1107`, `inventory.py:availability`) | INV-2, INV-5, INV-7 | Add `sort`: `default` (material_code, location_code asc), `material_asc/desc`, `location_asc/desc`, `on_hand_asc/desc`, `available_asc/desc`, `minimum_asc/desc`, `proposed_asc/desc`, `held_asc/desc`, `reorder_asc/desc`, `status_asc/desc`, `last_activity_asc/desc`, `incoming_pending_asc/desc`, `new_asc/desc`, `used_collected_asc/desc` | Extend availability pipeline (materialised/zero-default/minimum-override branches + Python status filter/final sort + appended incoming in-transit rows): apply sort expression per branch and sort-specific keyset cursor consistently; `stock_status` filter still server-side; next cursor encodes sort key + pair keys. High-risk refactor — dedicated tests. Default cursor unchanged | `require_actor` + `_field_location_scope` (field users restricted to engineer location; requesting other location 403) applied before sort; no price/cost fields |
| `GET /v1/materials` (`inventory.py:99-122`, `inventory.py:list_materials`) | INV-11, INV-15 (and future card-list use) | Add `sort`: `default`/`name_asc`, `name_desc`, `code_asc/desc`, `unit_asc/desc`, `default_location_asc/desc`, `barcode_asc/desc`; **role-gated** `unit_price_minor_asc/desc`, `gst_rate_bp_asc/desc` (only `visibility.price_visible`), `cost_price_minor_asc/desc` (only `visibility.cost_visible`) | Existing name/code pair cursor for default/name sorts; sort-specific cursor for other keys + unique code/id tie; display joins StockLocation for default location code; nulls last; `total_count` unchanged; filters/q before sort | `require_actor`; `pricing_visibility` from `auth.user`: price sort rejected 403 `SORT_FIELD_FORBIDDEN` when `price_visible` false; cost sort rejected 403 when `cost_visible` false (inventory_user, reporting_manager, field_visitor, website_admin); response masking unchanged |
| `GET /v1/stock-locations` (`inventory.py:969-975`, `inventory.py:list_locations`) | INV-6 | Add `sort`: `default`/`name_asc`, `name_desc`, `code_asc/desc`, `kind_asc/desc`, `links_asc/desc`, `status_asc/desc`, `warehouse_asc/desc` | Full SQL order + tie code; all rows returned (no cursor) | `require_actor` (any active user); no masking; page `INVENTORY_ROLES` |
| `GET /v1/inventory/holds` (`inventory.py:1110-1125`, `inventory.py:list_holds`) | INV-8 | Add `sort`: `default`/`created_at_desc` (+ id desc tie), `created_at_asc`, `material_asc/desc`, `location_asc/desc`, `quantity_asc/desc`, `status_asc/desc`, `expires_asc/desc` | SQL order + `id` tie; joins Material/StockLocation for displayed names/codes; nulls last; all rows (no cursor) | `require_inventory`; no masking |
| `GET /v1/inventory/counts` (`inventory.py:1325-1349`, `inventory.py:list_count_sessions`) | INV-13 | Add `sort`: `default`/`created_at_desc`, `created_at_asc`, `code_asc/desc`, `location_asc/desc`, `progress_asc/desc`, `variances_asc/desc`, `adjustments_asc/desc`, `status_asc/desc` | Sort-specific keyset cursor + `StockCountSession.id` tie; joins location; derived progress/variance/adjustment numerical keys from existing aggregate counts; status CASE rank; nulls last; filters/q/date before sort | `require_inventory`; no price/cost; response masking unchanged |
| `GET /v1/inventory/projection-status` (`inventory.py:1210-1227`, `inventory.py:projection_status`) | INV-4 | Add `sort`: `default`, `material_asc/desc`, `location_asc/desc`, `projected_asc/desc`, `ledger_asc/desc`, `difference_asc/desc`, `other_fields_asc/desc` | Existing offset paging (`limit`/`offset`) — sort applied to the full drift snapshot ordering (deterministic material/location identity tie-breaker; Python sort of snapshot rows for displayed `other_fields` text) **before** slicing offset page; `next_offset` computed from sorted list; action resets offset 0 when sort changes | `require_system_admin`; no masked fields |
| `GET /v1/models` (`masters.py:116-133`, `masters.py:list_models`) | ADM-1 | Add `sort`: `default`/`name_asc`, `name_desc`, `brand_asc/desc`, `status_asc/desc`, `usage_asc/desc` | SQL order + unique `product_code` tie; usage = equipment count via left join/group/subquery; filters `q/include_inactive/active/website_published` before sort; `limit` applied after sort (cap 200; sorting covers full filtered set before cap) | `require_actor` (any active user); page `MASTER_DATA_ROLES`; no masking |
| `GET /v1/imports` (`imports.py:81-88`, `services/imports.py:list_batches`) | ADM-3 | Add `sort`: `default`/`created_at_desc`, `created_at_asc`/`uploaded_asc/desc`, `batch_asc/desc`, `rows_asc/desc`, `status_asc/desc` | SQL order before `limit` (20); `total_count` unchanged; id tie; no cursor (limit-only) | `require_master_data`; no masking |

**No backend sort change needed** (complete, unpaginated arrays sorted SSR or client-side over full data): OPS-5/6 (approval inbox lines), OPS-7/8/9/10/11 (quotation/PO detail chains, lines, deliveries, releases), OPS-12 (`outbox-report` types), INV-10 (transfer detail lines), INV-14 (`counts/{id}` lines), ADM-4..7 (import batch embedded arrays). Approval-inbox ordering itself is not a grid (cards).

**Contract refresh** (after backend query params change; additive only): `check_openapi_contract.py --update`, review diff (expect only new `sort` query parameters/descriptions), update `architecture/api_contract_registry.json` `source.sha256` (counts only if changed), update `architecture/route_authorization_matrix.json` scope text where endpoint scope/sort semantics are documented, `generate_service_openapi.py --write` (12 service contracts), and after final tests `update_doc_counts.py --write`. Run all nine root checks in the handoff prompt, including `check_contract_parity.py`, `check_route_authorization_matrix.py`, `check_pii.py --all`, `generate_service_openapi.py --check`.

### 4.3 Database index needs

Migration **`0048_grid_sort_indexes.py`** (next after `0047_stock_count_admin_recovery.py`; reversible; create indexes only where missing; SQLite-compatible ordinary/expression indexes; Postgres supports functional indexes via SQLAlchemy `Index(..., func.lower(col))`). Existing indexes already cover addresses `district`/`pin`, centres `status`/`centre_name`/`centre_code`, change-request status/requester/centre, tickets status/centre/visitor/manager/code, inventory transaction material/status/location/centre/ticket + `(material_id, created_at)`, materials code/barcode/part_number/`(active, default_location)`, stock locations code/user/warehouse, transfers `(status, created_at)`/source/destination + code, count sessions `(status, created_at)`/`(location_id, created_at)`/code, holds status/expires/material/location/composite, audit `(entity, entity_id, created_at)`/created_at/action/actor/entity, quotations `(status, created_at)`/`(centre_id, created_at)`/status/centre/ticket, notifications outbox status/phone/event/recipient.

Proposed new indexes (align to allow-lists and filter combinations; skip expression/aggregate sorts that cannot use them):
- `centres`: `(created_at, id)`, `(updated_at, id)`, functional `(lower(centre_name), id)` (existing `ix_centres_centre_name` is case-sensitive), `(status, created_at, id)`; `addresses` district/pin exist. `approved_at`, `version` small/rare sorts can scan.
- `tickets`: `(created_at, id)`, `(status, created_at, id)`.
- `centre_change_requests`: `(created_at, id)`, `(status, created_at, id)`.
- `quotations`: `(created_at, id)` (existing composites are status/centre-led), `(total_paise, id)` optional if value sort used often; `purchase_orders` latest PO join uses existing quotation/status indexes.
- `notifications_outbox`: `(created_at, id)`, `(status, created_at, id)`.
- `audit_log`: `(created_at, id)`; entity/action/actor single indexes exist (summary sort cannot be indexed — Q12 risk).
- `inventory_transactions`: `(created_at, id)`, `(status, created_at, id)`, `(transaction_type, created_at, id)`.
- `materials`: `(name, code)` (existing default keyset sort on name/code currently has no composite index), `(active, name, code)` optional; price/cost sorts intentionally unindexed (small table / role-restricted).
- `stock_locations`: `(name, code)`.
- `inventory_holds`: `(created_at, id)`.
- `stock_transfers`: `(cancelled_at, id)`, `(created_at, id)`.
- `stock_count_sessions`: `(created_at, id)` (existing `(status, created_at)`/`(location_id, created_at)` help filtered views).
- `import_batches`: `(created_at, id)`.
- `models`: `(name, product_code)` (join `equipment.model_id` index exists for usage count; usage sort aggregation still scans equipment per model group).
- Availability/transfer aggregate/membership sorts (stock status, line count, in-transit, valuation) cannot be indexed directly; use existing FK indexes + query plan review; add covering indexes only if EXPLAIN shows need on PostgreSQL.

### 4.4 Tests

**Backend (pytest; SQLite default + targeted PostgreSQL run when local DB available via `TEST_POSTGRES_DATABASE_URL`)** — for every endpoint in §4.2:
- Both directions per sort key; default unchanged when `sort` omitted; invalid sort → 422 `VALIDATION_FAILED` field `sort`; invalid/mismatched cursor → 422 field `cursor`.
- Empty/null values last in both directions; ties broken by id/code consistently; no duplicate/missing rows across ≥3 cursor pages for each sort (ties with equal sort keys across page boundary).
- Filters/search/tab/status/date/bounds combined with sort preserved and counted (`total_count`/`counts`/summary correct).
- Role scope before sort: tickets own/manager/team/admin; change-requests approver vs own; commercial register ticket scope; reports visits/materials scope (incl. MDA-251 reporting-manager material scope and inventory all-scope); audit `AUDIT_MDA_ENTITIES` restriction and 403 disallowed entity; inventory field-location scope on availability.
- Masking/role restrictions: `/v1/materials` price/cost sorts allowed only for `price_visible`/`cost_visible` roles and rejected 403 for inventory_user/field_visitor; `/v1/inventory/transactions` & `/receipts` reject cost sort; `/v1/notifications/outbox` recipient sort orders by masked display key only (two phones sharing last 3 digits with different hidden prefix order by id/name, not raw prefix); `/v1/audit` summary sort returns role-masked ordering and never sorts raw payload/price/cost/phone; migrated sensitive keys still redacted.
- Derived/display keys: queue centre name from create/update payloads; tickets centre/service labels; commercial register number/PO fallbacks; counts progress/variance/adjustment numeric keys; transfers route/lines/in-transit/completed; availability stock status/negative_exception; projection drift other-fields; audit entity/action labels vs dashboard mapping parity.
- Index migration test: upgrade/downgrade on SQLite (`alembic upgrade head`/downgrade) and PostgreSQL if available.

**Dashboard (vitest + jsdom page/component tests)**:
- `lib/grid-sort.test.ts`: href builder preserves search/filters/tabs/view/other-grid params; removes only target cursor/page/trail; default omitted; toggle asc↔desc; aria-sort mapping; null-last comparators; stable tie; case-insensitive text; relative-age direction mapping; invalid sort fallback.
- `components/GridSortHeader.test.ts` / `GridMobileSort.test.ts`: sorted indicator/aria-sort per state, accessible names, non-sortable headers have no link/aria-sort, shared `.grid-th` class on every header, mobile control hidden-input preservation and cursor reset.
- Per page/component suites: query sent to `apiGet` including `sort` only when non-default (update exact URL expectations in existing tests); sort link hrefs preserve filters/tabs/view and reset the correct cursor; headers rendered uppercase class; each column sortable except actions; non-paginated SSR rendering order for a requested sort; client sheet `result_sort`; projection panel sort resets offset and passes sort to action; masked columns absent/non-sortable for roles; existing tests (`CentresPage`, `CentresNarrowLayout`, `CommercialRegisterPage`, `CommercialDetailPage`, `CommercialApprovalInboxPage`, `ReportsPage`, `AuditPage`, `NotificationsPage`, `InventoryLandingPage`, `ReceiptsPage`, `ReceiptsSearchPager`, `TransfersPages`, `CycleCountPages`, `CycleCountSheet`, `LocationsPage`, `MaterialsPages`, `AdminMastersPages`, `AdminImportPage`, `ReceiptsDateFilterPage`, etc.) updated for markup/URL changes; new tests for sort directions/empty/tie/filter preservation/masking per requirement.
- E2E Playwright (authenticated): centres header sorting (both directions, URL, aria-sort, filters preserved, cursor reset, mobile sort at 390/768), queue/tickets/commercial register/reports/audit/notifications outbox and inventory grids header sort journeys, uppercase computed style, narrow-screen cards still work. Local stack (backend 18010, dashboard 3000, PostgreSQL 55432) is running now; rebuild dashboard/backend images before browser runs.

### 4.5 Risks and mitigations

1. **Derived/composite displayed-value sorts** (queue centre/type, tickets composite, commercial register PO, transactions movement, reports fallbacks, counts progress/variance/adjustments, transfers aggregate route/lines/in-transit, audit summary/action/entity, projection other-fields): SQL expressions vary by dialect (SQLite vs PostgreSQL JSON, CASE labels, aggregates). Mitigation: shared documented key maps; dialect-aware SQLAlchemy expressions; Python-side sorting only for bounded full arrays (audit summary, projection snapshot); test both directions/filters on SQLite and run targeted PostgreSQL tests; place hardest endpoints later batches.
2. **Availability sort refactor**: current endpoint uses multi-branch SQL + Python status filtering/final sort + appended in-transit rows + pair cursor. A sort change can break pagination. Mitigation: dedicated design within batch, reuse sort key in all branches, comprehensive cursor tests; keep default path unchanged.
3. **Cursor correctness / backward compatibility**: new sort-specific cursors must reject stale/wrong-sort cursors, handle nullable keys/nulls-last, and avoid duplicates/omissions at ties; existing opaque cursors/tests may rely on legacy formats. Mitigation: versioned sort cursor helper; keep legacy formats for default sorts; tests across page boundaries with equal keys; contract additive only.
4. **Role/masking leakage via order**: sorting masked fields by raw underlying values (notifications phone, audit summary/payload, materials price/cost, inventory cost snapshots) could leak hidden data. Mitigation: role-aware allow-lists, masked-only sort expressions, scope filters before sort, explicit 403 for forbidden price/cost sorts, backend tests per role.
5. **Accessibility / Aria validity**: many div grids lack table roles or mark header rows `aria-hidden`; `aria-sort` must be on `th`/`role="columnheader"`; row-link grids (`queue`, `tickets`, pickers) need non-conflicting roles; indicator contrast/focus. Mitigation: shared component with role props, remove aria-hidden from sortable header rows, axe/e2e checks, preserve heading levels.
6. **Narrow screens**: headers hidden at breakpoints (queue ≤1200; table/ledger/model ≤760; clipped thead centres/reports) would make sorting unreachable on mobile. Mitigation: `GridMobileSort` at matching breakpoints; keep existing card layouts (`data-label`) intact; CSS regression/e2e widths 390/768/1440.
7. **URL-state regression**: existing helpers/forms/tabs drop params (tickets q/cursor, notifications archived status, inventory cross-panel params, reports trail). Sort changes must preserve search/filters/tabs/view and reset only target cursor; pager/filter links must carry sort. Mitigation: `grid-sort.ts` href builder tested per page; extend helpers with backward defaults; regression tests.
8. **Capped/non-paginated lists**: tickets capped 100 without pager, models capped 200, imports limit 20, holds/availability location views limited 200. Backend sorts full filtered dataset before limit, but users cannot reach rows beyond cap; sorting does not fix missing pagination (Q8). Document in UI hints unchanged.
9. **Stock on hand unassigned block**: mismatched 8 cells vs 9 headers and separate `/v1/inventory/balances` dataset; sorting mixed datasets is incoherent (Q9). Mitigation: keep unassigned block after sorted availability rows for now or treat separately; do not fake server sort across two endpoints; flag existing layout defect.
10. **Existing UI controls/tests**: `/centres` sort select and `/queue` order select overlap with headers; existing Playwright/vitest expectations reference `#centre-sort`/order select. Mitigation: decision Q11; preserve query values/order; update tests intentionally.
11. **Performance**: new sorts on unindexed/joined/aggregate columns; audit summary requires per-row masking over filtered rows; projection snapshot full sort; large import previews/result rows (up to 5000) SSR sort per request. Mitigation: indexes §4.3, bounded filters, pagination limits, measure on local PostgreSQL, document audit summary cost.
12. **Client component boundaries**: `CycleCountSheet`/`ProjectionHealthPanel` are client components; shared header component must be client-safe; avoid passing server functions; keep URL sort handling in server page for count sheet and panel state/server-action for projection; ensure refresh actions preserve result sort.
13. **Contracts/guardrails**: backend query param additions require OpenAPI snapshot/registry/route-matrix/service-contract/doc-count refresh; pre-existing script test failure (hardcoded 163) and 7 PII findings remain; dashboard baseline has 2 pre-existing failures (`EquipmentReviewPage.test.ts` and `admin/models/actions.test.ts`); architecture boundary 2 pre-existing violations. Do not attribute these to grid work.

### 4.6 Implementation order (small batches; next progress Batch 162+)

Each batch: code + targeted tests → relevant full checks → contract refresh if backend changed → progress entry + grid statuses updated (`remediation-status.csv` untouched). Suggested sequence:

1. **Batch 162 — Shared foundation + centres (OPS-1)**: `lib/grid-sort.ts`, `GridSortHeader`/`GridHeadCell`/`GridMobileSort`, shared CSS uppercase/indicator/mobile; backend `GET /v1/centres` expanded allow-list + sort-specific cursors; centres headers + URL/tests (including select decision Q11); existing centre suites/e2e updated. Establishes the pattern for every later batch.
2. **Batch 163 — Server-render detail/document grids (OPS-5..12)**: approval lines, approval chain, quotation lines, linked PO lines, deliveries (masked), releases, commercial outbox monitor; shared header applied; SSR sort helpers; uppercase headers incl. visual regression tests.
3. **Batch 164 — Reports (OPS-14/15)**: backend report sorts with scope enforcement + cursor; dashboard headers + `reportHref` sort/trail reset/filter preservation; scope/masking tests.
4. **Batch 165 — Queue & tickets (OPS-2/3)**: backend `change-requests`/`tickets` sorts (queue derived centre JSON, ticket composite joins, status ranks, legacy order alias); dashboard headers, sort-aware tabs/pager/filter forms; scope tests.
5. **Batch 166 — Commercial register (OPS-4)**: backend register sort allow-list; headers + register helpers; preserve filters/reset cursor; scope tests.
6. **Batch 167 — Notifications outbox & audit (OPS-13/16)**: backend masked-recipient sort and role-masked audit sort (incl. summary approach Q12); dashboard headers/URL; masking/scope tests.
7. **Batch 168 — Simple inventory/master lists (INV-6, INV-8, INV-11, INV-15, ADM-1, ADM-3, ADM-4..7)**: `/v1/materials` sorts with price/cost role gate, `/v1/stock-locations`, `/v1/inventory/holds`, `/v1/models`, `/v1/imports`; pickers/locations/holds/models/import recent/import preview SSR sorting; role-gating tests.
8. **Batch 169 — Inventory transactional grids (INV-1, INV-3, INV-10, INV-12, INV-13)**: `/v1/inventory/transactions` + `/receipts` + `/v1/inventory/counts` + transfer detail lines; dashboard headers + multi-grid URL params/reset; tests.
9. **Batch 170 — Transfers (INV-9)**: backend transfer sorts (route/lines/in-transit/completed aggregates) preserving status-dependent default; dashboard headers; cursor tests.
10. **Batch 171 — Availability family (INV-2, INV-5, INV-7)**: availability backend sort refactor; stock/location/material detail headers; unassigned block policy Q9; field-scope/cursor tests.
11. **Batch 172 — Client/offset grids & remaining (INV-4, INV-14, OPS-17 decision outcome)**: projection-status backend offset sort + panel buttons; count result `result_sort`; DiffTable/field-guide uppercase only per Q2; indexes migration 0048; final contract refresh; full backend/dashboard/scripts checks; Playwright/PostgreSQL verification; grid-design statuses + progress Batch 162..N entries.
    - If approval narrows scope (Q2/Q3) skip excluded items; if additional card lists approved (Q3) add a follow-up batch before 172.

---

## 5. Open questions (need decisions before/with approval)

1. **Status/type logical order (Q1).** For every status/type column, sort alphabetically or by lifecycle? Proposed lifecycle ranks:
   - Tickets: draft → submitted → pending_approval → approved → in_progress → awaiting_information → completed → rejected → cancelled.
   - Change requests: pending → returned → approved → rejected (returned before approved as correction loop; confirm).
   - Inventory transactions: proposed → approved → rejected.
   - Stock transfer: dispatched → received → cancelled.
   - Cycle count: draft → in_progress → submitted → closed → closed_with_rejections → cancelled.
   - Quotation: draft → pending_approval → issued → accepted → rejected → expired.
   - Approval chain: pending → approved → returned → rejected.
   - Notification outbox: pending → failed → sent.
   - Import batch: statuses from `ImportStatus` enum (draft/validating/validated/queued/running/completed/failed — confirm exact rank).
   - Equipment model status (active/inactive + website flag): active first then inactive? (Active first proposed.)
   - Holds: active → released → expired? Confirm exact statuses/rank.
   - Stock status: negative_exception → out_of_stock → below_minimum → in_stock → no_minimum_set? Confirm.
   - Change-request kind: New centre → Update → Merge? (displayed labels: New centre/Update/Merge; alphabetical Merge/New centre/Update vs logical create/update/merge). Confirm.
   - Materials report type: lifecycle movement enum order (opening, received, used, damaged, returned, replaced, adjustment, transfer_out, transfer_in) vs alphabetical.
2. **Structural/static tables (Q2).** Confirm `DiffTable` (record diff) and import field guide are excluded from column sorting (headers uppercased only), or whether you want them sortable despite fixed-schema/static semantics.
3. **Card lists (Q3).** Confirm materials master cards, notification inbox cards, equipment review queue, AuditHistory and other card lists stay out of column sorting. In particular, the materials card list shows role-masked **price/cost/valuation**; backend `/v1/materials` will support role-gated price/cost sorts, but should the materials page also get a sort control (select or field links) even though it has no column headers? (This is the only current surface showing price/cost.)
4. **First-click direction (Q4).** Default first click sorts ascending (▲) for all columns; dates also ascending (oldest first). Confirm, or prefer newest-first first click on date/time columns.
5. **Relative-age columns direction (Q5).** `Age`/`relativeAge` columns sort by underlying `created_at`: ascending = least age/newest first; descending = oldest first. Confirm wording/indicator semantics (aria-sort reflects displayed age order).
6. **Empty/placeholder handling (Q6).** Proposed: underlying null/blank always last in both directions; display placeholders (`—`, `Unknown`, `No ticket`, `Unassigned`, `Not set`, "No changes") are not sorted literally (so "Unassigned" rows appear last rather than under U). Confirm, or sort placeholder text literally.
7. **Masked/role-restricted sort errors (Q7).** Proposed: price/cost sort keys on `/v1/materials` are in a role-dependent allow-list; recognised but unauthorised field → 403 `SORT_FIELD_FORBIDDEN`, unknown value → 422 `VALIDATION_FAILED` field `sort`. Masked columns (notification recipient, audit summary/actor) sort only by masked display representation. Confirm.
8. **Capped lists (Q8).** Tickets (no pager, limit ≤100), models (first 200), imports recent (20), holds/availability location views (≤200/500). Backend will sort full filtered data before the cap, but users still cannot page past the cap. Confirm that adding pagination to these is out of scope for this task (separate follow-up).
9. **Stock on hand unassigned block (Q9).** The first-page unassigned rows from `/v1/inventory/balances` share the grid but have 8 cells for 9 headers and come from another endpoint. Should they (a) remain an appended block after sorted availability rows (proposed, no fake cross-endpoint sort), (b) be split into a separately labelled sub-grid with its own backend sort, or (c) also fix the existing misaligned layout in this task?
10. **Composite/derived column sort keys (Q10).** Confirm the primary displayed value chosen for composite columns: queue Centre → centre name; tickets Centre/equipment → centre name, Service/visitor → service label; commercial register Quotation → number (missing last), PO → PO number (or prefer PO status?), Centre/ticket → centre name; reports Materials Ticket → ticket code with movement label fallback; stock Available/Min → available then minimum; transfers Route → source code then destination, Received/cancelled → coalesce(received_at, cancelled_at); audit Summary → role-masked summary text.
11. **Legacy sort controls (Q11).** Keep or replace the existing `/centres` Sort select and `/queue` Order select when headers become sortable? Options: (a) remove selects and use headers only (cleaner; update e2e), (b) keep selects as quick presets while headers cover all columns (select shows an extra "Column sort" state when a header-only sort is active), (c) keep both in sync. Proposed (a) with backend/URL compatibility preserved and existing e2e updated.
12. **Audit Summary sort approach (Q12).** Summary is generated read-time from role-masked before/after. To sort by displayed summary correctly and safely, backend would compute masked summaries for all filtered candidate rows in Python (potential cost on unfiltered audit views). Acceptable, or should Summary be excluded/labeled as sorting only visible rows, or should audit sorting require a date/entity filter for summary sorts?
13. **Exports ordering (Q13).** Grid sort does not currently apply to CSV/JSON exports (fixed created_at desc). Confirm exports stay unchanged in this task.
14. **Projection panel URL state (Q14).** Projection drift is client/action offset-paged with no URL paging today. Proposed: sort state in panel (shared client header) passed to backend action, resetting offset to 0, with optional initial `projection_sort` URL param on `/inventory` and `/admin/config`; confirm this exception to URL-driven sort for offset-panelled action grids.

---

## 6. Implementation status tracker (updated in Phase 4)

All grids are **Planned — Phase 3 not started** except OPS-1 which is **Planned — extend existing sort**. Excluded/structural items remain out of sorting per Q2/Q3 unless decided otherwise. This section will be updated per grid (and the §1 status column) as each batch lands, alongside `docs/qa-review/remediation-progress.md` entries (Batch 162 onward). Phase 4 verification notes (browser, PostgreSQL, skipped grids) will be recorded here.

