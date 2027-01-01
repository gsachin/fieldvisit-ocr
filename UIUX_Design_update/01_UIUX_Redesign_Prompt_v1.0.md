# UI/UX Redesign Prompt — Anita Medical Field Service (v1.0)

You are a senior product designer and front-end developer. Redesign the UI/UX
of the existing **Anita Medical Field Service** web operations console and
Android field app so they look professional enough to present to stakeholders.
This is a **visual and usability redesign only**.

---

## APP DETAILS

- **Purpose:** Anita Medical field-service platform. Field engineers use the
  Android app to capture centre visits, unknown equipment/models, material
  usage and visit evidence; the FastAPI backend extracts/validates submissions;
  the Next.js dashboard is the internal operations console for centre
  approvals, service tickets and completion, commercial quotations / purchase
  orders / part releases / approvals / finance export, inventory (materials,
  supplier receipts, stock transfers, cycle counts, stock locations, holds),
  centres & master data, reports, audit, notifications and admin
  (users, teams, configuration). Website/catalogue projection is planned and
  not implemented.
- **Users / roles (7):** `system_admin`, `reporting_manager`,
  `master_data_admin`, `inventory_user`, `website_admin`, `accounts`,
  `field_visitor` (Android field engineer). Role visibility is enforced
  server-side (`requireRole` / `require_client`); never rely on hidden UI as a
  permission control.
- **Web tech stack:** Next.js 15.5 App Router, React 19, TypeScript, server
  components + Next server actions + BFF route handlers (`dashboard/app/api`),
  `jose`, `zod`, custom global CSS (`dashboard/app/globals.css`; **no Tailwind,
  no chart library, no icon library — inline SVG icons**), `next/font/google`
  (Instrument Sans + IBM Plex Mono), vitest + Playwright. Pages live under
  `dashboard/app/(app)`; shared UI primitives under `dashboard/components/ui`
  (`Brand`, `DataTable`, `EmptyState`, `PageHeader`, `Panel`).
- **Android tech stack:** Native Kotlin + Jetpack Compose (Material 3,
  Compose BOM 2025.06.01), Navigation Compose, edge-to-edge, multi-module
  (`:app`, `:core:*`, `:feature:*`), Room offline DB + sync worker, Manrope
  font (`core/ui/src/main/res/font/manrope.ttf`), `material-icons-core`
  available. Routes are defined in `MainActivity.kt` (`NavHost`).
- **Brand colour / logo:** Keep the existing Anita Medical pine/teal identity:
  - Web tokens: primary teal `#0B5D4F`, sidebar `#10201B`, page background
    `#EDF1EF`, surface `#FFFFFF`, ink `#0F1A17`, status green/amber/red as
    currently defined in `globals.css`.
  - Android tokens: Pine `#0B4F45`, PineDeep `#06302A`, Teal `#0F766E`,
    Paper `#F6F8F4`, Ink `#10231F`, Line `#DCE4DF`, existing Amber/Green/Red.
  - Logo: current text brand mark `A` + "Anita Medical / Operations console"
    (`components/ui/Brand.tsx`, Android `BrandMark`). Refine spacing/typography
    only; do not invent a new logo unless approved.
  - **Do NOT use `#1F4E79`** from the generic template; it is not our brand.

---

## STRICT RULES (application-specific)

- Visual and usability redesign only. Do **not** change or remove any existing
  functionality, API calls, database schema/migrations, business logic,
  validations, route URLs, query parameters, permissions/role gates, field
  names, form names, event handlers, server actions, or BFF route handlers.
- **Web specifics to preserve:** server-component data loading, server
  actions, `dashboard/app/api/**` proxies, `requireSession`/`requireRole`
  gates, `dashboard/domain/**` types/zod schemas, query params for
  search/filter/cursor/sort/export, existing `data-testid`/accessible
  names used by tests, `contracts/openapi/**` and `architecture/**` contracts.
- **Android specifics to preserve:** ViewModels/state, repositories, API
  models/endpoints, navigation route strings in `MainActivity.kt`, Room
  database + offline queue + `SyncWorker`, OIDC/endpoint settings, existing
  validation messages and tests.
- **Backend (FastAPI/SQLAlchemy/Alembic) is out of scope.** No backend, schema
  or contract changes without written approval.
- **The only new feature is table sorting.**
  - Web already has a server-driven sort pattern: `components/ui/DataTable.tsx`
    renders sortable headers as GET forms sending an allow-listed `sort` value
    (existing examples on `/centres`: `name_asc|name_desc`,
    `district_asc|district_desc`, `version_asc|version_desc`,
    `approved_asc|approved_desc`, `updated|updated_asc`, `newest|oldest`).
    Backend `GET /v1/centres` supports allow-listed sorts with per-sort keyset
    cursors. Only `/centres` is currently wired end-to-end.
  - Sorting on every data column **across all records (not only the current
    page)** needs backend support on the other list endpoints (allow-listed
    `sort` query param + keyset cursor per sort, preserving filters/export).
    If a screen needs that, list the required API changes and **STOP and wait
    for approval**. Never present client-side sorting of one loaded page as
    full-table sorting.
  - Android: show list data as cards/rows with a sort option. If correct
    sorting across all records needs an API parameter, propose it and wait for
    approval; do not sort only the loaded subset and label it as full sort.
- **No fake data** beyond clearly labelled sample data inside preview files
  ("SAMPLE DATA — not real records"). Use real screens, real column names and
  real field labels from the codebase.
- **No new menu items, routes or destinations** without asking. Navigation
  groups (`Work`, `Inventory`, `Master data`, `Insight`, `Administration`)
  and role-filtered links in `dashboard/domain/access.ts` stay as they are.
- **No new dependencies** without asking (examples: `lucide-react`, chart
  libraries, Tailwind, extra Material icon packs, new fonts). Reuse existing
  inline SVG icons on web (extend the same style) and existing
  `material-icons-core` on Android.
- **Charts/summary cards only from data the app already returns** (e.g.,
  queue/approval counts, ticket lists, inventory pending/stock summaries,
  notifications unread counts, reports/exports). If a chart needs a new
  aggregation endpoint, propose it and wait.
- **Status colours (from `UIUX_Design_update/Build5.docx`):** apply a
  consistent green/amber/red/neutral mapping for service-ticket statuses,
  centre-approval statuses (`Pending/Approved/Returned/Rejected`), commercial
  quotation statuses, notification states, service-type Active/Inactive,
  stock-on-hand states, cycle-count statuses and location master status.
  Status must always be conveyed by text/icon as well as colour (existing
  `StatusPill` uses icon + text; keep that accessibility rule).

---

## SCREENS FOUND IN THE CODEBASE (verify before building)

### Web dashboard (`dashboard/app`)

- Auth/shell: `/login`, `/no-access`, `/` (role redirect via
  `homeRouteForRoles`), `(app)/layout.tsx` (sidebar with grouped role-filtered
  navigation, brand, notifications badge, user box, sign out),
  `(app)/loading.tsx`, `(app)/error.tsx`.
- Work: `/queue` (centre approvals list), `/queue/[id]` (review/decision),
  `/tickets` (service tickets list), `/tickets/[id]` (ticket detail,
  completion, attachments, materials, service report actions),
  `/commercial` (commercial register), `/commercial/approvals`,
  `/commercial/quotations/new`, `/commercial/quotations/[id]`,
  `/commercial/finance-export`.
- Inventory: `/inventory` (landing), `/inventory/materials` (list),
  `/inventory/materials/new`, `/inventory/materials/[id]`,
  `/inventory/materials/[id]/edit`, `/inventory/receipts`,
  `/inventory/transfers`, `/inventory/transfers/new`,
  `/inventory/transfers/[id]`, `/inventory/cycle-counts`,
  `/inventory/cycle-counts/new`, `/inventory/cycle-counts/[id]`,
  `/inventory/locations`, `/inventory/holds`, `/inventory/new` (stock
  movement form).
- Master data: `/centres`, `/centres/[id]`, `/submissions/[id]`,
  `/equipment/review`, `/equipment/[id]`, `/admin/models`,
  `/admin/service-types`, `/admin/services`, `/admin/import`.
- Insight/admin: `/reports`, `/audit`, `/notifications`, `/admin/users`,
  `/admin/teams`, `/admin/config`.

Existing forms/components to use as real references: `MaterialForm`,
`QuotationForm`, `StockMovementForm`, `SupplierReceiptForm`, `TransferWizard`,
`CycleCountSheet`, `ModelCreateForm`/`ModelEditForm`,
`ServiceTypeCreateForm`/`ServiceTypeEditForm`,
`ServiceCatalogueCreateForm`/`ServiceCatalogueEditForm`,
`TicketDecisionForm`, `DecisionForm`, `MaterialDecisionForm`,
`CompanyTaxProfileForm`, `LocationCreateForm`/`LocationEditForm`,
`StatusPill`, `KindBadge`, `DiffTable`, `ConfirmActionForm`,
`AttachmentGrid`, `PageHeader`, `EmptyState`, `Panel`, `DataTable`.

### Android app (`android/app/src/main/java/com/anitamedical/fieldvisit/ui`)

Navigation routes in `MainActivity.kt`: `home`, `capture`, `centre-review`,
`proposals`, `proposal/{proposalId}`, `proposal/{proposalId}/edit`,
`settings`, `service-centres`, `service-centre/{centreId}`,
`equipment-review/{centreId}`, `nameplate-capture/{centreId}`,
`new-ticket/{centreId}/{equipmentId}`, `tickets`, `ticket/{ticketId}`,
`ticket/{ticketId}/complete`, `ticket/{ticketId}/material`,
`ticket/{ticketId}/service-report`, `ticket/{ticketId}/quotations`,
`ticket/{ticketId}/quotations/new`, `quotation/{quotationId}`,
`quotation/{quotationId}/edit`,
`quotation/{quotationId}/purchase-order/new`, `purchase-order/{poId}`.

Screens: `LoginScreen`, `FieldHomeScreen`, `CaptureScreen`,
`CentreReviewScreen` + `CentreForm`, `ProposalsScreen` +
`ProposalDetailScreen`/`ProposalDetailContent` + resubmit screens,
`SettingsScreen`, service (`ServiceCentreSearchScreen`, `ServiceCentreScreen`,
`EquipmentReviewScreen`, `NewTicketScreen`, `TicketsScreen`,
`TicketDetailScreen`), `EquipmentForm`, `MaterialScreen`/`MaterialForm` +
`BarcodeScannerScreen`, `CompletionScreen`, `ServiceReportScreen`/`PdfPages`,
commercial (`TicketQuotationsScreen`, `QuotationFormScreen`,
`QuotationDetailScreen`, `PurchaseOrderFormScreen`, `PurchaseOrderDetailScreen`).
Shared components: `ui/components/AnitaComponents.kt` (`AnitaCard`,
`BrandMark`, `SecondaryButton`, `SectionLabel`, etc.) + Material 3.

---

## DESIGN SYSTEM (same for web and mobile)

- Keep the existing brand: one primary pine/teal (`#0B5D4F` web / `#0B4F45`
  Android or a single approved unified value), neutral greys, and
  green/amber/red **only** for status.
- One type system: keep existing fonts to avoid new dependencies — web
  Instrument Sans + IBM Plex Mono for codes/numbers; Android Manrope. Define a
  consistent scale (e.g., page title 24, section title 18, body 14-15, meta
  12-13).
- 8px spacing grid (web px / Android dp), 6–8px corner radius for cards,
  inputs and buttons (Android 8–12dp), thin 1px borders, very light shadows.
- One icon style/size set: web keep/extend existing inline SVG icons (16–18px
  stroke style); Android use existing `material-icons-core` at 20–24dp. Same
  colour rules (muted default, primary/brand when active).
- Reusable components: buttons (primary, secondary, danger, disabled), inputs,
  dropdowns/selects, date pickers, tables, cards, status badges, modals/confirm
  dialogs, toast messages. Consolidate into existing `components/ui` (web) and
  `core/ui`/`ui/components` (Android); no business logic inside them.
- Follow the style direction: mature business product designed by an
  experienced team. Avoid purple-blue gradients, glassmorphism, glowing
  effects, emojis as icons, oversized headings, very rounded cards, too many
  colours and decorative filler.

### Admin dashboard and tables (web)

- Left sidebar (existing, grouped, role-filtered), **add top bar with page
  title + breadcrumbs**, summary cards and charts only from existing data.
- All data tables sortable on every data column with a visible sort arrow;
  numbers and dates sort correctly; sorting covers all records (see sorting
  rule above — backend changes need approval).
- Keep existing search, filters, pagination/cursors and export working.
- Sticky table header, text left-aligned, numbers right-aligned, consistent
  date/currency formats (reuse existing formatters), status badges
  (`StatusPill`).
- Row actions as consistent icon buttons with tooltips; confirm before
  delete/destructive actions (reuse `ConfirmActionForm` pattern).
- Loading, empty and error states (`loading.tsx`, `error.tsx`, `EmptyState`).

### Forms (web and Android)

- Labels above fields, logical sections, required fields clearly marked.
- Two columns on desktop, one on mobile; clear inline errors next to fields
  using existing server-action validation messages; Save and Cancel in the
  same place on every form.
- Preserve multi-step flows (e.g., `TransferWizard`, `QuotationForm`,
  `CycleCountSheet`) exactly; visual polish only unless approved.

### Mobile (Android)

- Bottom navigation for main existing sections (e.g., Home, Tickets/Proposals,
  Notifications/Settings — only existing destinations; no new menu items;
  navigation change itself needs approval before wiring).
- Touch targets at least 48dp; pass `imePadding`/keyboard handling, safe areas
  (edge-to-edge is enabled) and test on small screens.
- Show table/list data as cards or list rows, with a sort option.
- Keep Material 3 + existing Manrope/theme tokens (refined consistently with
  web tokens), no emoji icons, no decorative filler.

---

## PHASE 1: SAMPLES ONLY

First study the existing code and confirm the screen list above. Then create
these samples as **separate preview files under
`UIUX_Design_update/previews/`** (self-contained HTML/CSS mockups are
preferred; do not touch live app code, do not wire routes, do not add
dependencies, do not commit to navigation):

1. **Web: Admin Dashboard** — preview-only concept for the internal operations
   overview using only data the app already has (pending centre approvals,
   pending ticket approvals, commercial approval inbox, inventory pending/stock
   summary, notifications unread). Do not add a new route or menu item.
2. **Web: one list screen with a data table and action buttons** — e.g.
   **Service tickets** (`/tickets`) or **Materials** (`/inventory/materials`),
   using real columns/status/actions from the existing page/component, with
   sortable header arrows, sticky header, filters/search/pagination visuals.
3. **Web: one add/edit form including error messages** — e.g. Materials
   add/edit (`MaterialForm`) or Service Types (`ServiceTypeCreateForm`/
   `ServiceTypeEditForm`), with real field labels, required markers, sections,
   two-column desktop layout and realistic inline validation error states
   (clearly marked as SAMPLE).
4. **Mobile: home, list and form screens** — previews at a typical phone
   viewport using real Android screen content/field names:
   - Home: `FieldHomeScreen` concept (with bottom-nav proposal using only
     existing destinations),
   - List: `TicketsScreen` or `ProposalsScreen` as cards/list rows with sort,
   - Form: `CentreForm`/`NewTicketScreen`/`EquipmentForm` style form with
     labels, errors, keyboard-safe layout and 48dp touch targets.

Use real screens and field names with clearly labelled sample data
("SAMPLE DATA — not real records"). Then **STOP and wait for approval**.

---

## PHASE 2: ONLY AFTER APPROVAL

- Apply the approved design one screen at a time (web and Android batches as
  listed in the approved plan).
- After each screen, list the files changed and verify that every button,
  form, table, API call, permission gate and test works as before.
- Run the relevant checks after each batch: web `npm run typecheck`,
  `npm run lint`, `npm run test`, `npm run build` (+ targeted Playwright e2e /
  axe checks); Android `.\gradlew.bat :app:assembleDebug` and unit tests; repo
  contract/boundary checks must stay green (no backend/contract changes).
- Do not merge screens together without approval; report deviations and wait.
