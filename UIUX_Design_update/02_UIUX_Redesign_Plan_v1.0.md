# UI/UX Redesign Plan — Anita Medical Field Service (Web + Android)

Version 1.0 — planning only. No live application code is changed by this
document. Related files in this folder: `01_UIUX_Redesign_Prompt_v1.0.md`
(tailored prompt), `Build5.docx` (status colour-code requests), screenshots
(current visual defects observed).

---

## 1. Goal

Deliver a mature, stakeholder-ready visual and usability redesign of:

- **Web operations console** — `dashboard/` (Next.js 15.5 App Router, React 19,
  TypeScript, custom CSS in `dashboard/app/globals.css`, Instrument Sans +
  IBM Plex Mono, inline SVG icons, no Tailwind/chart/icon library).
- **Android field app** — `android/` (Kotlin, Jetpack Compose Material 3,
  Navigation Compose, multi-module `:app` + `:core:*` + `:feature:*`, Manrope
  font, `material-icons-core`).

Constraint: **visual/usability changes only**. All functionality, API calls,
DB/business logic, validations, routes, permissions, field names and event
handlers stay unchanged. Table sorting is the only new feature and any backend
API change requires approval first.

---

## 2. As-built snapshot (facts from code)

### 2.1 Web dashboard

- **Shell:** `dashboard/app/(app)/layout.tsx` + `Sidebar.tsx` (brand mark `A` +
  "Anita Medical / Operations console", grouped role-filtered nav links via
  `domain/access.ts` NAV_GROUPS `Work / Inventory / Master data / Insight /
  Administration`, notification badge refresher, user + sign out). No global
  top bar or breadcrumbs yet; each page uses `PageHeader`.
- **Styling:** one large custom CSS file `dashboard/app/globals.css` with
  tokens (`--teal #0b5d4f`, `--sidebar #10201b`, `--bg #edf1ef`, status
  soft/line pairs, `--radius: 2px`, font vars). No component styling framework.
- **Shared UI (`components/ui`):** `Brand`, `DataTable` (server-driven GET
  sort headers, only wired on `/centres`), `EmptyState`, `PageHeader`, `Panel`.
- **Domain components:** `StatusPill` (status → tone map + icon/text for
  accessibility), `KindBadge`, `DiffTable`, `ConfirmActionForm`, forms for
  materials, quotations, transfers (wizard), receipts, cycle counts, models,
  service types, catalogue services, decisions, locations, tax profile,
  imports, audit, reports, notifications, admin users/teams/config.
- **Pages:** 43 `page.tsx` routes including `/login`, `/no-access` and the
  role-redirect root; see §3 inventory. Some pages exist beyond the earlier
  CLAUDE.md baseline (`/admin/import`, `/audit`, `/commercial/quotations/*`,
  `/equipment/[id]`, `/inventory/*` pages).
- **Sorting today:** `DataTable.tsx` supports `sortAsc`/`sortDesc` and URL
  `sort` param. Only `dashboard/app/(app)/centres/page.tsx` passes sort config
  and only backend `GET /v1/centres` accepts `sort` (allow-listed values in
  `services/centres.py`: `newest|oldest`, `name_asc|name_desc`,
  `district_asc|district_desc`, `phones_asc|phones_desc`,
  `version_asc|version_desc`, `approved_asc|approved_desc`, `updated|updated_asc`
  with per-sort keyset cursors). No other list endpoint has a sort parameter.
- **States:** `(app)/loading.tsx`, `(app)/error.tsx`, `EmptyState` exist.
- **Observed issues in folder screenshots:** service-types list row text
  overlapping/truncated (`Breakdown32`, cramped badges/links), single-column
  long form, floating chat overlay obscuring content (external/assistant
  overlay — not part of app code).

### 2.2 Android field app

- **Theme:** `core/ui/theme/Color.kt` (Pine `#0B4F45`, PineDeep, Teal, Mint,
  Paper `#F6F8F4`, Ink, Line, Amber/Green/Red + dark tokens),
  `Theme.kt` (Material3 light/dark schemes, shapes 8–28dp),
  `Type.kt` (Manrope, full Material typography scale).
- **Shared components:** `ui/components/AnitaComponents.kt` (`AnitaCard`,
  `BrandMark`, `SecondaryButton`, `SectionLabel`, etc.); Material 3
  Scaffold/TopAppBar/IconButton patterns across screens.
- **Navigation:** `MainActivity.kt` NavHost with 22 routes (`home`, `capture`,
  `centre-review`, `proposals*`, `settings`, `service-centres*`,
  `equipment-review`, `nameplate-capture`, `new-ticket`, `tickets`,
  `ticket/*`, `quotation*`, `purchase-order*`). Home currently uses action
  cards/top-bar actions, not a bottom navigation bar.
- **Screens:** `ui/auth`, `ui/home`, `ui/capture`, `ui/centre`,
  `ui/proposals`, `ui/settings`, `ui/service`, `ui/equipment`, `ui/inventory`,
  `ui/completion`, `ui/report`, `ui/commercial`, `ui/components`.
- **Constraints:** offline queue/SyncWorker, OIDC login linking, endpoint
  settings allow-list validation, Material icons core only.

### 2.3 Stakeholder inputs already in this folder

- `Build5.docx` requests consistent **status colour codes** for: service
  ticket statuses, centre approval statuses (Pending / Approved / Returned /
  Rejected), commercial register quotation statuses, notifications, service
  types (Active / Non-Active), stock-on-hand status, cycle-count status and
  location master status.
- Two screenshots show current service-type screen layout problems to fix
  during the redesign.

---

## 3. Screen inventory (redesign backlog)

### 3.1 Web — `/login`, `/no-access`; `(app)` shell

| Group | Routes |
|---|---|
| Work | `/queue`, `/queue/[id]`, `/tickets`, `/tickets/[id]`, `/commercial`, `/commercial/approvals`, `/commercial/quotations/new`, `/commercial/quotations/[id]`, `/commercial/finance-export` |
| Inventory | `/inventory`, `/inventory/materials`, `/inventory/materials/new`, `/inventory/materials/[id]`, `/inventory/materials/[id]/edit`, `/inventory/receipts`, `/inventory/transfers`, `/inventory/transfers/new`, `/inventory/transfers/[id]`, `/inventory/cycle-counts`, `/inventory/cycle-counts/new`, `/inventory/cycle-counts/[id]`, `/inventory/locations`, `/inventory/holds`, `/inventory/new` |
| Master data | `/centres`, `/centres/[id]`, `/submissions/[id]`, `/equipment/review`, `/equipment/[id]`, `/admin/models`, `/admin/service-types`, `/admin/services`, `/admin/import` |
| Insight | `/reports`, `/audit`, `/notifications` |
| Admin | `/admin/users`, `/admin/teams`, `/admin/config` |

### 3.2 Android — routes in `MainActivity.kt`

Auth/login, Home (`home`), Capture (`capture`), Centre review
(`centre-review`), Proposals (`proposals`, detail, edit/resubmit), Settings
(`settings`), Service centres (`service-centres`, `service-centre/{id}`,
`equipment-review/{id}`, `nameplate-capture/{id}`, `new-ticket`, `tickets`,
`ticket/{id}`, completion, material, service report, ticket quotations),
Commercial (quotations list/form/detail, purchase order form/detail), plus
Barcode scanner, Service report PDF pages, shared components/theme.

---

## 4. Design-system proposal (aligned with existing brand)

Keep the existing pine/teal brand; do **not** switch to `#1F4E79`.

| Token | Proposal |
|---|---|
| Primary | Web: `#0B5D4F` (`--teal`) / Android: `#0B4F45` (Pine) — decide one shared value or keep per-platform equivalents; hover `#094D42`, soft `#DCECE7` |
| Neutrals | Canvas `#EDF1EF`/`#F6F8F4`, surface `#FFFFFF`, soft `#F4F7F5`, ink `#0F1A17`/`#10231F`, muted `#5B6B66`, border `#D5DFDA`/`#DCE4DF` |
| Status (text + icon always) | Green: approved/in-stock/completed; Amber: pending/pending_approval/below-minimum/awaiting; Red: rejected/failed/out-of-stock/variance; Neutral: draft/inactive/not-counted; Info: issued/inventory_verified (keep existing tone mapping in `StatusPill.tsx` and extend consistently per `Build5.docx`) |
| Spacing | 8px grid (4px half-step for dense table cells) |
| Radius | Web 6–8px controls/cards (current `--radius: 2px` becomes token change); Android 8–12dp (reduce current 14–28dp for cards/modals) |
| Borders/shadows | 1px `--line`; shadow only for sticky topbar/modals/dropdowns (very light) |
| Typography | Web: Instrument Sans (400/500/600) + IBM Plex Mono (codes/amounts); Android: Manrope (existing); consistent scale |
| Icons | Web: existing inline SVG set, unified stroke/size (16–18px); Android: existing `material-icons-core` 20–24dp; no new icon dependency |

### Component library target

- **Web (`components/ui`):** Button (primary/secondary/danger/disabled/icon),
  Input/Textarea/Select/DateInput, Field (label/required/help/error),
  Card/Panel, Table/DataTable (sortable headers), StatusBadge (wrap
  `StatusPill`), Modal/ConfirmDialog, Toast, PageHeader + Breadcrumbs, TopBar,
  Tabs, EmptyState, Skeleton/Loading.
- **Android (`core/ui` + `ui/components`):** keep/refine `AnitaCard`,
  `BrandMark`, `SecondaryButton`, `SectionLabel`; add/reuse consistent
  PrimaryButton, StatusBadge, FormField, Dropdown, DatePicker wrapper,
  ConfirmDialog, Snackbar/toast, BottomNavigationBar, ListRow/Card, Empty/
  Loading/Error states. No business logic in shared components.

---

## 5. Table sorting — gap analysis and approval gate

### 5.1 Current state

- Existing mechanism: server-driven `DataTable` GET sort (`sort` URL param),
  only `/centres` wired and only `GET /v1/centres` accepts `sort`
  (allow-listed values + keyset cursor per sort; changing sort resets
  cursor/page).
- All other list tables load cursor/paginated data from backend endpoints
  without a `sort` parameter — sorting every data column across **all records**
  therefore needs **backend/API changes** (FastAPI query params, allow-listed
  sort maps, SQL order-by + matching keyset cursor, tests, OpenAPI/contract
  regeneration).

### 5.2 Proposed approach (requires explicit approval before any backend work)

1. Standardize sort value format like existing centres pattern (`<column>_asc`
   / `<column>_desc`, plus endpoint-specific defaults).
2. Add allow-listed `sort` query param + keyset cursor support to list
   endpoints used by redesign tables, e.g. (verify exact routes/OAS shapes
   before implementation):
   - `/v1/tickets`, `/v1/change-requests` (approval queue),
     `/v1/commercial/register`, `/v1/commercial/approval-inbox`,
     `/v1/inventory/transactions`, `/v1/materials`,
     `/v1/inventory/...` receipts/transfers/cycle-counts/holds/locations,
     `/v1/equipment`, `/v1/centres/{id}/...` lists, `/v1/users`, `/v1/teams`,
     `/v1/models`, `/v1/service-types`, `/v1/service-catalogue`,
     `/v1/audit`, `/v1/notifications`, approval-rules/delegations, etc.
3. Keep filters/search/export/cursor working; export endpoints keep their
   existing contract (or accept the same sort only if approved).
4. Update OpenAPI snapshot/contracts/registry and backend tests; UI wires
   `sortAsc`/`sortDesc` per column.
5. **Android:** sort option on list screens uses backend `sort` param when
   available (after approval); otherwise a documented local sort is shown only
   as a UI convenience with explicit note — not presented as full-dataset sort.

**Gate:** Phase 1 samples may **show** the sortable header design with visible
arrows. Phase 2 table sorting for endpoints lacking sort is **blocked until
approval** of the backend change list. `/centres` can be restyled and its
existing sorting retained without backend change.

---

## 6. Phase 1 — samples only (no live code changes)

Create preview files in `UIUX_Design_update/previews/` (to be created in
Phase 1; self-contained HTML/CSS mockups preferred, using the real colours/
fonts and clearly labelled "SAMPLE DATA — not real records"). No route, menu
or dependency changes; no edits under `dashboard/` or `android/`.

| # | Sample | Real screen / source | Must show |
|---|---|---|---|
| 1 | Web Admin Dashboard | Preview-only operations overview using existing data surfaces (queue counts, ticket list, commercial approvals inbox, inventory pending/stock summary, notifications unread) | Sidebar + topbar, page title + breadcrumbs, summary cards, charts only from existing data, recent activity/list excerpts, loading/empty/error variants noted |
| 2 | Web list with table + actions | `/tickets` (or `/inventory/materials`) — use real columns/statuses/actions from `Tickets` page / `Material` list | Search/filters/pagination/export preserved, sticky header, sort arrows on every data column, numeric right-aligned, date/currency formats, status badges, row icon actions + tooltips, confirm-before-destructive visual, empty/loading/error states |
| 3 | Web add/edit form with errors | `/inventory/materials/new` (`MaterialForm`) or `/admin/service-types` form (`ServiceTypeCreateForm`/`EditForm`) | Labels above fields, required markers, sections, 2-column desktop + 1-column mobile, inline sample errors (real validation messages), Save/Cancel same place, matches screenshot issue fix |
| 4 | Mobile home / list / form | `FieldHomeScreen`, `TicketsScreen`/`ProposalsScreen`, `CentreForm`/`NewTicketScreen` | Bottom-nav concept using existing destinations only, 48dp touch targets, safe areas, keyboard-safe form, list cards/rows with sort option, status badges, loading/empty/error states |

**Phase 1 exit:** deliver preview files + changed-file list (only new preview
files) + open questions, then **STOP for approval**. Do not edit live code.

---

## 7. Phase 2 — approved rollout (screen by screen)

Apply in small verified batches; after each screen list files changed and
confirm every button/form/table/API call/permission gate still works.

### 7.1 Web order (suggested)

1. Foundation: tokens/typography/spacing/radius in `globals.css`, shared
   `components/ui` primitives (Button, Input/Field, Badge, Card, Modal,
   Toast, TopBar/Breadcrumbs, DataTable sort-header styling) — no route/
   permission changes; verify shell + login screens.
2. Auth/shell: `/login`, `/no-access`, sidebar/topbar/breadcrumbs/error/loading.
3. Work: `/queue`, `/queue/[id]`, `/tickets`, `/tickets/[id]`.
4. Commercial: `/commercial`, `/commercial/approvals`,
   `/commercial/quotations/new`, `/commercial/quotations/[id]`,
   `/commercial/finance-export`.
5. Inventory: `/inventory`, `/inventory/materials*` (list/new/detail/edit),
   `/inventory/receipts`, `/inventory/transfers*`, `/inventory/cycle-counts*`,
   `/inventory/locations`, `/inventory/holds`, `/inventory/new`.
6. Master data: `/centres`, `/centres/[id]`, `/submissions/[id]`,
   `/equipment/review`, `/equipment/[id]`, `/admin/models`,
   `/admin/service-types`, `/admin/services`, `/admin/import`.
7. Insight/admin: `/reports`, `/audit`, `/notifications`, `/admin/users`,
   `/admin/teams`, `/admin/config`.

### 7.2 Android order (suggested)

1. Theme/tokens (`core/ui/theme/*`) + shared components; Login/Home.
2. Centre capture flow (`CaptureScreen`, `CentreReviewScreen`, `CentreForm`,
   proposals list/detail/resubmit).
3. Service flow (`ServiceCentreSearchScreen`/`ServiceCentreScreen`,
   `EquipmentForm`/`EquipmentReviewScreen`, `NewTicketScreen`, `TicketsScreen`,
   `TicketDetailScreen`, completion, material, service report).
4. Commercial screens (quotations list/form/detail, purchase orders).
5. Settings, barcode scanner, PDF pages, notifications/history; bottom-navigation
   wiring **only after approval**.

Backend sorting changes (if approved) happen before/alongside the affected
web table screens, one endpoint group at a time, with contracts/tests updated.

---

## 8. Verification & quality gates

**Per screen / batch:**

- Web: `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`,
  targeted Playwright e2e (`dashboard/tests/e2e/*`, including existing
  `login-a11y.spec.ts` axe checks) and smoke scripts where applicable.
  Manually verify search/filters/pagination/export/sort, server actions,
  role guards (`requireRole`), error/loading/empty states and keyboard focus.
- Android: `.\gradlew.bat :app:assembleDebug` and project unit tests
  (`.\gradlew.bat test` / `:app:testDebugUnitTest`); manual checks on emulator
  for touch targets ≥48dp, safe areas, keyboard, orientation/small screens,
  offline/sync unaffected.
- Repo checks (must stay unchanged/green): `scripts/check_openapi_contract.py --strict`,
  `check_api_contract_registry.py`, `check_architecture_boundaries.py --strict-modules`,
  `check_pii.py --all`, `check_contract_parity.py`, `update_doc_counts.py --check`,
  `generate_service_openapi.py --check`.
- Confirm no changes in backend/, migrations, contracts/, permissions, API
  payloads or field names.
- Optional visual review in the testing instance: `sync_to_testing.ps1 -Rebuild`
  (testing stack + tunnels are already configured).

---

## 9. Risks & mitigations

| Risk | Mitigation |
|---|---|
| CSS class changes break server-action pages/tests | Keep DOM semantics, `data-testid`, labels and aria text; run unit + e2e + axe tests each batch |
| Sorting requirement pushes hidden backend changes | Approval gate §5; `/centres` existing sort untouched; explicit API change list first |
| New visual deps (icons/charts/fonts/Tailwind) | Reuse existing inline SVG / Material Icons / Instrument Sans+Manrope; any dependency requires approval |
| Adding dashboard route/menu or bottom nav changes navigation | Preview-only concepts; existing routes/role-filtered nav untouched until approved |
| Long multi-step forms/wizards break | Visual-only adjustments; no field/handler/validation renames; component-level tests already cover forms |
| Android regressions (offline/edge-to-edge/OIDC) | Theme/components first, screen-by-screen, unit tests + emulator checks |
| Stale dev/testing drift | UI changes in dev repo; sync to testing after each approved batch |

---

## 10. Decisions needed before Phase 2

1. **Approve tailored prompt & plan** (this file + `01_UIUX_Redesign_Prompt_v1.0.md`).
2. **Table sorting backend work:** approve adding allow-listed `sort` query
   params + keyset cursors to list endpoints (list to be finalized per screen),
   or limit sorting to `/centres` for now and defer others.
3. **New dependencies:** approve none by default; explicitly approve if
   Lucide icons on web, chart library, or any new Android icon/font dependency
   is wanted.
4. **Dashboard route/menu:** is the Admin Dashboard sample only a concept
   (no route/menu) or should a new home dashboard route be added later
   (requires plan approval and role-gate design)?
5. **Mobile bottom navigation:** approve adding bottom-nav for existing
   destinations (in addition to/in place of home cards).
6. **Brand/token changes:** confirm keeping pine/teal (`#0B5D4F` / `#0B4F45`)
   and existing fonts; confirm radius/spacing token changes.
7. **Status colour matrix:** confirm mapping in `Build5.docx` (use green/amber/
   red/neutral + icon/text as per `StatusPill` conventions).
8. **Sample delivery format:** confirm self-contained HTML previews under
   `UIUX_Design_update/previews/` are acceptable for Phase 1 (web + mobile
   mockups), or request TSX/Compose preview snippets instead.
