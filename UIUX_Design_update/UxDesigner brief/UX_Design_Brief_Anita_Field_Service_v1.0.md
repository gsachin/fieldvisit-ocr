# UX Design Brief — Anita Medical Field Service (Web + Android)

**Prepared by:** Product / TPO  
**Date:** 2027-01-01  
**Version:** 1.0  
**Audience:** UX/UI Designer (external or internal)  
**Companion documents:** `../01_UIUX_Redesign_Prompt_v1.0.md` (design prompt),
`../02_UIUX_Redesign_Plan_v1.0.md` (implementation plan), screenshots and
attachments in this folder.

---

## About the app

- **Name:** Anita Medical Field Service — internal **web Operations Console**
  (Next.js dashboard) + **Android Field Visit app** ("Anita Field Visit").
- **Type:** **Both** — a desktop web dashboard for office/internal operations
  and an Android mobile app for field engineers. There is no customer-facing
  website/app yet (website/catalogue projection is planned, not built).
- **Purpose (short):** Field engineers capture centre visits, unknown
  equipment/models, material usage and visit evidence on Android. The backend
  validates/extracts submissions, and the web operations console drives centre
  approvals, service tickets, commercial quotations, inventory, master data,
  reports and audit. The redesign should make these daily internal tasks
  faster, clearer and presentable to stakeholders.
- **Target users (7 roles):**
  - `field_visitor` — field engineer/service technician using the Android app.
  - `reporting_manager` — approves centre proposals/changes and service
    tickets; uses web and Android.
  - `master_data_admin` — maintains centres, models, service types,
    catalogue services, bulk import, equipment review.
  - `inventory_user` — maintains materials, supplier receipts, stock
    transfers, cycle counts, stock locations and holds.
  - `accounts` — approves quotations and handles the commercial register /
    finance export.
  - `system_admin` — manages users, teams, configuration, audit; can access
    all operational areas.
  - `website_admin` — limited internal role (notifications).
- **Age group and tech comfort (ASSUMPTION — not verified):** field engineers
  are likely 22–45, comfortable with smartphones but often working on-site with
  one hand, gloves, poor network; office users are 25–50, comfortable with
  desktop business software. Design for low-friction, quick, error-resistant
  use.
- **Main features (must remain functionally unchanged):**
  1. Field visit capture — centre photos/OCR, centre review form, proposals and
     resubmission, equipment/nameplate capture, material usage, replacement
     evidence.
  2. Service tickets — create, approve/reject/return, add materials, complete
     visit with outcome, customer verification code, service report (PDF,
     signed copy, amendments).
  3. Commercial workflow — quotations (create/edit/submit/verify stock/issue/
     accept/reject/amend), purchase orders, part releases/reversals, approval
     inbox, commercial register, finance export/outbox.
  4. Inventory — materials master, supplier receipts, stock transfers, cycle
     counts, stock locations, stock holds, ledger/balances/availability.
  5. Centre approvals & master data — centre queue, centres directory/detail,
     models, service types, catalogue services ("Services"), model review,
     bulk import.
  6. Reports, audit and notifications — visits/materials reports with filters
     and CSV/JSON exports, audit viewer/export, notification inbox/outbox.
  7. Administration — users, teams, configuration, read-only environment
     config.
- **Business goal (ASSUMPTION — to confirm):** reduce time and errors on daily
  field/operations tasks, improve clarity of approvals and statuses, increase
  adoption of the Android app by field engineers, and provide a
  stakeholder-ready, professional product experience for demos and rollout.
- **Similar apps liked/disliked:** **not provided** (assumption: no fixed
  reference list). Recommended discussion topic — the designer can reference
  mature field-service/ERP tools (e.g., job/visit management, inventory,
  approval queues) for patterns, but must follow this brief's rules.
- **Branding:** Existing Anita Medical pine/teal identity — **keep it**:
  - Web primary teal `#0B5D4F`, sidebar `#10201B`, page background `#EDF1EF`,
    ink `#0F1A17`, status green/amber/red/neutral as currently used.
  - Android primary Pine `#0B4F45`, PineDeep `#06302A`, Teal `#0F766E`, Paper
    `#F6F8F4`, Ink `#10231F`.
  - Logo: current simple text mark **"A"** + "Anita Medical / Operations
    console". Do not invent a new logo unless agreed.
  - Tone: calm, precise, trustworthy, healthcare-operations professional.
- **Timeline and budget:** **not provided.** Assumed approach: Phase 1 sample
  screens for approval → Phase 2 screen-by-screen implementation.

> **Assumptions are marked as ASSUMPTION wherever information was not
> provided. Please confirm them in the kick-off discussion; do not treat them
> as fixed facts.**

---

## 0. Scope guardrails (important for this product)

- This is a **visual and usability redesign only**. Do not change or remove
  existing functionality, API calls, database, business logic, validations,
  routes, permissions, field names or event handlers.
- **Table sorting is the only new feature to design.** The web app already has
  server-driven sorting on one table (`/centres`); other tables need backend
  sort support (allow-listed `sort` parameter + cursor handling) before
  full-table sorting can work. The designer can **show** sortable headers with
  arrows in samples; backend changes require written approval first.
- Do not add fake data, new menu items/routes or new dependencies
  (e.g., icon/chart/font libraries) without asking.
- Phase 1 = **samples only as separate preview files**; no changes to live
  code. Phase 2 starts only after approval, one screen at a time.

---

## 1. Project overview and objectives

### 1.1 What we have today

The product is functionally rich and already used end-to-end (Android capture →
web approvals → tickets → commercial quote/PO/release → inventory → service
report). The current UI works but looks like an internal engineering build in
places:

- Inconsistent visual hierarchy between screens; sidebar navigation exists but
  there is no global top bar/breadcrumbs; forms are often long single-column
  layouts with plain helper text.
- Dense rows in some lists overlap/cramp text (see current-issue screenshots
  below).
- Status colours are inconsistent across entities; the business has requested
  a defined status colour scheme for tickets, centre approvals, quotations,
  notifications, service types, stock, cycle counts and locations
  (`attachments/Build5-status-colour-requests.docx`).
- Sorting exists only on the Centres directory; users want sortable columns on
  other tables.
- Mobile screens have usability problems: long keyboard-covered forms, small
  touch targets in places, a stuck "My tickets" loading spinner (current issue
  screenshot), no bottom navigation for main sections.

### 1.2 Current-issue screenshots (evidence)

| Issue seen today | Screenshot |
|---|---|
| Service types list: overlapping/cramped text and badges, confusing row layout | `screenshots/current-issues/service-types-overlap-1.png` |
| Service types list: overlapping values ("Breakdown32"), long single-column create form | `screenshots/current-issues/service-types-overlap-2.png` |
| Teams screen: very wide form fields, weak visual hierarchy, large empty areas | `screenshots/current-issues/web-teams-page-state.png` |
| Mobile Settings: keyboard covers part of content when editing server URL | `screenshots/current-issues/mobile-settings-url-keyboard.png` |
| Mobile My tickets: indefinite loading spinner with no timeout/error/empty state | `screenshots/current-issues/mobile-my-tickets-loading.png` |

![Service types list overlap 1](screenshots/current-issues/service-types-overlap-1.png)
![Service types list overlap 2](screenshots/current-issues/service-types-overlap-2.png)
![Web teams page](screenshots/current-issues/web-teams-page-state.png)
![Mobile settings keyboard](screenshots/current-issues/mobile-settings-url-keyboard.png)
![Mobile my tickets loading](screenshots/current-issues/mobile-my-tickets-loading.png)

### 1.3 Objectives

1. Create a **single, consistent design system** shared by web and Android
   (colour, typography, spacing, radius, icons, components, status badges).
2. Make the main tasks **quick and obvious**: approve a centre request or
   ticket, raise a field ticket, add materials, approve a quotation, record
   stock/receipts/transfers/cycle counts, find a centre/material/master record.
3. Establish clear **page structure**: left sidebar, top bar, page title and
   breadcrumbs; summary cards and charts only from data the app already has.
4. Deliver **sortable, scannable tables** (visual design; backend approval
   gate where needed), good **forms** with inline validation and consistent
   actions, and **mobile-friendly** layouts (bottom navigation, 48dp targets,
   keyboard/safe-area handling, card/list views).
5. Make statuses **instantly readable** (colour + icon + text) using the
   business status colour requests.
6. Provide complete **loading, empty and error states** everywhere.
7. Produce **stakeholder-ready high-fidelity screens and a clickable
   prototype** without breaking any existing behaviour.

### 1.4 Out of scope

- New business features, API changes, database changes, permission model
  changes, new roles, new routes/menu items, new dependencies, customer-facing
  UI, website/catalogue projection. Any such need discovered during design must
  be raised as an open question, not silently included.

---

## 2. User personas and pain points

> Personas are role-based (derived from the 7 application roles). Names and
> demographics are illustrative; validate with real users if possible.

### Persona 1 — Ravi, Field Engineer / Technician (`field_visitor`)

- **Context (ASSUMPTION):** 22–45, uses the Android app on-site; moderate
  smartphone comfort; may work one-handed, outdoors, with gloves and variable
  network. Sometimes offline actions are queued.
- **Goals:** raise a centre/visit quickly, capture photos/OCR, create a service
  ticket, add materials used (scan barcode where possible), complete the visit
  with outcome, generate/share the service report, attach replacement photos.
- **Pain points today:** long forms with keyboard hiding fields; small touch
  targets; unclear status/progress; stuck loading spinner (My tickets);
  difficulty knowing what is required vs optional; server URL setup errors.

### Persona 2 — Meera, Reporting Manager (`reporting_manager`)

- **Context (ASSUMPTION):** 30–50, desktop/web mainly + Android approver
  actions; reviews centre proposals/change requests and service tickets.
- **Goals:** quickly scan pending items, review diffs/evidence, approve,
  return with reason or reject; monitor team tickets; approve ticket lifecycle
  actions; view service reports.
- **Pain points:** dense lists; priority/pending not obvious; statuses not
  colour-consistent; too much reading to understand what changed.

### Persona 3 — Suresh, Master Data Administrator (`master_data_admin`)

- **Context (ASSUMPTION):** 25–45, heavy desktop user managing master data.
- **Goals:** maintain centres, models, service types, catalogue services,
  equipment review, bulk import.
- **Pain points:** overlapping list text (Service types), wide empty forms,
  inconsistent layouts across admin screens, no breadcrumbs.

### Persona 4 — Kavita, Inventory User (`inventory_user`)

- **Context (ASSUMPTION):** 25–45, stock/store operations; desktop web.
- **Goals:** create/edit materials, record receipts, transfers, cycle counts,
  holds, opening stock/adjustments; understand stock status quickly.
- **Pain points:** many similar list screens with different layouts; wizard
  steps unclear; stock status colours/labels inconsistent; audit of movement
  history hard to scan.

### Persona 5 — Anil, Accounts User (`accounts`)

- **Context (ASSUMPTION):** 28–50, finance/commercial approvals; desktop web.
- **Goals:** review commercial approval inbox, approve/reject quotations with
  full pricing context; view commercial register; export finance data.
- **Pain points:** money values hard to scan; approval context spread out;
  statuses of quotation lifecycle unclear.

### Persona 6 — Neha, System Administrator (`system_admin`)

- **Context (ASSUMPTION):** 25–45, broad access; manages users/teams/config
  and audit.
- **Goals:** create/edit users and teams, assign roles, view configuration,
  review audit history.
- **Pain points:** raw form layouts (Teams screenshot); large empty panels;
  weak feedback and hierarchy.

### Persona 7 — Website Admin (`website_admin`)

- **Context:** limited internal role; mainly notifications/inbox (Android/Web).
- **Pain points:** minimal functionality but should still feel part of the
  same polished product.

*(Customers are not direct users of a UI; customers receive SMS verification
codes — no customer-facing screen is in scope.)*

---

## 3. Key user journeys (step by step)

> Screenshots are from the existing user manual and current system; they show
> the **current** look/flow so the designer understands structure and field
> names. They are reference, not the target visual quality.

### Journey A — Field engineer: capture centre → ticket → completion → report (Android)

1. **Login** — phone + password (or OIDC). → `mobile/mobile-01-login.png`
2. **Home** — greeting, quick actions: New capture, Proposals, Service visit
   (centres), Tickets, Settings. → `mobile/mobile-03-home.png`
3. **Settings** — set/verify Server URL, Test connection, Save, reset to
   default. → `mobile/mobile-04-settings.png` (and current-issue keyboard shot)
4. **Capture centre** — camera/gallery photo or manual entry; OCR processing
   stage; review. → `mobile/mobile-06-capture-centre.png`
5. **Centre review form** — real fields from centre draft (name, owner,
   phones, address in sections, etc.) with validation; submit. →
   `mobile/mobile-08-centre-review-form.png`
6. **Proposals list** — submitted centre proposals and statuses; open detail
   or resubmit if returned. → `mobile/mobile-12-proposals-list.png`
7. **Service visit** — search centre → centre detail → equipment list/new
   equipment (nameplate capture) → **New ticket** form (service type, notes,
   etc.). → `mobile/mobile-14-service-centre-search.png`,
   `mobile/mobile-16-new-ticket.png`
8. **Tickets list / My tickets** — tickets raised, statuses, refresh. (See
   current stuck-loading issue.) → `mobile/mobile-26-my-tickets.png`
9. **Ticket detail** — status, actions, equipment, materials used,
   attachments/evidence, quotations linked, service report. →
   `mobile/mobile-18-ticket-detail.png`
10. **Add material** — pick/search material, quantity, condition, serials,
    replacement photo requirement. → `mobile/mobile-20-add-material.png`
11. **Complete visit** — outcome (complete / incomplete / under_observation /
    parts_awaited), notes, follow-up date; verification code step if required.
    → `mobile/mobile-27-complete-visit.png`
12. **Service report** — view/generate PDF, signed copy, share. →
    `mobile/mobile-32-service-report.png`
13. **Replacement evidence** — attach/replace replacement photo for replaced
    parts. → `mobile/mobile-34-replacement-photo-attached.png`

![Mobile login](screenshots/mobile/mobile-01-login.png)
![Mobile home](screenshots/mobile/mobile-03-home.png)
![Mobile centre review form](screenshots/mobile/mobile-08-centre-review-form.png)
![Mobile ticket detail](screenshots/mobile/mobile-18-ticket-detail.png)
![Mobile complete visit](screenshots/mobile/mobile-27-complete-visit.png)

### Journey B — Reporting manager: centre approval & ticket approval (Web)

1. **Login** → role home lands on **Centre approvals queue**.
2. **Queue list** — pending centre proposals/change requests; open item.
3. **Request detail** — compare proposed changes/diffs, attachments/evidence;
   decision form: approve / return (comment required) / reject.
4. **Service tickets list** — filters/search; open ticket.
5. **Ticket detail** — review summary, materials, evidence, service report;
   approve/reject/return; complete actions as permitted.
6. **Notifications** — unread counts and inbox updates.

Reference: `web/common-01-login-page.png`, `web/role-07-system-admin-home-queue.png`,
`web/work-01-queue-list.png`, `web/work-05-centre-detail.png`,
`web/ticket-01-list.png`, `web/ticket-02-detail-pending-approval.png`.

![Web login](screenshots/web/common-01-login-page.png)
![Web queue](screenshots/web/work-01-queue-list.png)
![Web tickets list](screenshots/web/ticket-01-list.png)
![Web ticket detail](screenshots/web/ticket-02-detail-pending-approval.png)

### Journey C — Accounts user: commercial approval & finance export (Web)

1. **Login** → lands on **Commercial approvals** inbox.
2. Review pending quotation approval cards/rows; open **quotation detail**
   (lines with server-applied standard charge/GST from the Services
   catalogue, totals, contingency, linked context files).
3. Decide **approve / reject** (with reason where required).
4. **Commercial register** — filter by status/PO status; open quotation/PO.
5. **Finance export / outbox report** — review/export handoff data.

Reference: `web/commercial-07-accounts-approvals.png`,
`web/commercial-01-register.png`, `web/commercial-02-new-quotation.png`.

![Accounts approvals](screenshots/web/commercial-07-accounts-approvals.png)
![Commercial register](screenshots/web/commercial-01-register.png)
![New quotation](screenshots/web/commercial-02-new-quotation.png)

### Journey D — Inventory user: materials & stock operations (Web)

1. **Login** → **Inventory dashboard** (summary cards/status from existing
   data).
2. **Materials list** → open material / **New material** form (fields include
   code, name, description, category, unit, part number, pricing/cost, image).
3. **Supplier receipts** — record receipt with serial handling where required.
4. **Stock transfers** — wizard: choose source/destination, items, dispatch,
   receive (with confirm dialog).
5. **Cycle counts** — create count session, blind sheet, enter counted
   quantities, submit variance.
6. **Stock holds / Stock locations** — create/release holds; manage locations.
7. **Movement detail** — ledger details, evidence/attachments.

Reference: `web/inventory-01-dashboard.png`,
`web/inventory-02-materials-list.png`, `web/inventory-03-material-new.png`,
`web/inventory-11-transfer-new.png`.

![Inventory dashboard](screenshots/web/inventory-01-dashboard.png)
![Materials list](screenshots/web/inventory-02-materials-list.png)
![New material](screenshots/web/inventory-03-material-new.png)

### Journey E — Master data admin: service catalogue, service types, centres, import (Web)

1. **Service types** (`/admin/service-types`) — create/edit visit purposes
   (label, requires_approval, checklist) with search/filters. Fix current
   overlapping row layout.
2. **Services** (`/admin/services`, the billable Service Catalogue) —
   create/edit priced services: code (immutable), name, description, SAC/HSN,
   standard charge (₹), GST rate (%), active.
3. **Centre directory** (`/centres`) — search/filter/sort centres; open detail.
4. **Catalogue models, Model review, Bulk import** — maintain models and
   process imports with status/error feedback.

Reference: `web/master-02-service-types.png`, `web/master-03-services.png`,
`web/work-04-centres-directory.png`, `web/work-05-centre-detail.png`.

![Service types](screenshots/web/master-02-service-types.png)
![Services](screenshots/web/master-03-services.png)
![Centres directory](screenshots/web/work-04-centres-directory.png)

### Journey F — System admin: users, teams, configuration, reports/audit (Web)

1. **Users** — list, create/edit, assign roles, activate/deactivate.
2. **Teams** — create/edit teams and manager (fix wide/empty layout).
3. **Configuration** — read-only environment-backed config.
4. **Reports** — Visits/Materials tabs with filters; export CSV/JSON.
5. **Audit** — filter events, view entity history, export.

Reference: `web/admin-01-users.png`, `web/admin-02-teams.png`,
`web/reports-01-visits.png`.

![Users](screenshots/web/admin-01-users.png)
![Reports](screenshots/web/reports-01-visits.png)

---

## 4. Screen list — purpose and main elements

### 4.1 Web (dashboard)

**Global shell (all logged-in pages):** left sidebar (grouped role-filtered
navigation: Work, Inventory, Master data, Insight, Administration), brand,
notification badge, user name/roles and Sign out. **Target:** add top bar with
page title + breadcrumbs, consistent page header, content max-width,
loading/error/empty states. Do not add new menu items.

| Route | Purpose | Main elements (from current code) | Reference screenshot |
|---|---|---|---|
| `/login` | Sign in (password or OIDC) | Phone/password fields, submit, error feedback, brand | `web/common-01-login-page.png` |
| `/no-access` | Role not allowed | Message + return action | — |
| `/queue` | Centre approval queue | Filters/tabs, list/queue rows, pending counts, open item | `web/work-01-queue-list.png` |
| `/queue/[id]` | Review centre proposal/change request | Diff of changes (`DiffTable`), attachment/evidence, decision form (approve/return/reject), comments | `web/work-05-centre-detail.png` |
| `/tickets` | Service tickets list | Filters/search, ticket rows (code, centre, engineer, service type, status, dates), pagination; target sortable headers (API approval needed) | `web/ticket-01-list.png` |
| `/tickets/[id]` | Ticket detail & actions | Status badge, summary, equipment, materials, attachments, verification, service report panel/actions, decision/complete controls | `web/ticket-02-detail-pending-approval.png` |
| `/commercial` | Commercial register | Filters (status, PO status), quotation/PO rows, cursor pagination | `web/commercial-01-register.png` |
| `/commercial/approvals` | Commercial approval inbox | Pending approvals, filters, decision links | `web/commercial-07-accounts-approvals.png` |
| `/commercial/quotations/new` | Create quotation | Customer/centre/ticket selection, lines (service catalogue picker/material/free-text), pricing, contingency, description, context attachments | `web/commercial-02-new-quotation.png` |
| `/commercial/quotations/[id]` | Quotation detail/lifecycle | Line table, totals, status timeline, issue/accept/reject/amend/PDF/send/release panels | `web/commercial-03-quotation-detail-pending.png`, `web/commercial-09-quotation-detail-accounts.png` |
| `/commercial/finance-export` | Finance handoff/outbox | Filters, export/outbox report, status | `web/commercial-06-finance-export-manager.png`, `web/commercial-10-finance-export-accounts.png` |
| `/inventory` | Inventory landing | Summary cards/links to inventory areas | `web/inventory-01-dashboard.png` |
| `/inventory/materials` | Materials list | Filters/search, material rows, stock status; target sortable headers (API approval) | `web/inventory-02-materials-list.png` |
| `/inventory/materials/new` | Add material | MaterialForm: code/name/description/category/unit/part number/pricing/cost/min level/location/image etc., validation errors | `web/inventory-03-material-new.png` |
| `/inventory/materials/[id]` | Material detail | Details, stock/availability, movements, edit action | `web/inventory-04-material-detail.png` |
| `/inventory/materials/[id]/edit` | Edit material | MaterialForm with existing values | `web/inventory-05-material-edit.png` |
| `/inventory/receipts` | Supplier receipts | Filters, receipt list, new receipt action | `web/inventory-09-receipts.png` |
| `/inventory/transfers` | Stock transfers | Filters, list, new transfer | `web/inventory-10-transfers.png` |
| `/inventory/transfers/new` | New transfer wizard | Step-by-step source/destination/items/confirm | `web/inventory-11-transfer-new.png` |
| `/inventory/transfers/[id]` | Transfer detail | Lines, statuses, dispatch/receive/cancel actions | — |
| `/inventory/cycle-counts` | Cycle counts | List, statuses, new count | `web/inventory-13-cycle-counts.png` |
| `/inventory/cycle-counts/new` | Create cycle count | Session setup | `web/inventory-14-cycle-count-new.png` |
| `/inventory/cycle-counts/[id]` | Count sheet | Blind sheet, counted/variance states, submit/close | — |
| `/inventory/locations` | Stock locations | Location list, create/edit | `web/inventory-06-stock-locations.png` |
| `/inventory/holds` | Stock holds | Hold list, create/release | `web/inventory-12-holds.png` |
| `/inventory/new` | Record stock movement/adjustment | StockMovementForm | `web/inventory-07-record-stock.png` |
| `/centres` | Centre directory | Search/filter/sort headers (existing), rows | `web/work-04-centres-directory.png` |
| `/centres/[id]` | Centre detail | Details, history/versions, edit/correction actions | `web/work-05-centre-detail.png` |
| `/submissions/[id]` | Submission detail | OCR/extracted fields, status, audit | — |
| `/equipment/review` | Model review queue | Pending equipment/model cards/actions | `web/master-04-model-review.png` |
| `/equipment/[id]` | Equipment detail/history | Details + history timeline | `web/master-05-equipment-history.png` |
| `/admin/models` | Catalogue models | Create/edit model forms + list | `web/master-01-models-system-admin.png` |
| `/admin/service-types` | Service types (ticket purpose) | Create/edit form, search/filters (status, approval), rows with status badges, checklist | `web/master-02-service-types.png` |
| `/admin/services` | **Services** = billable Service Catalogue | Create/edit form (SAC/HSN, standard charge ₹, GST %), search/filters, rows with active status & History | `web/master-03-services.png` |
| `/admin/import` | Bulk import | Upload/template, dry-run, confirm, status poller | `web/master-06-bulk-import.png` |
| `/reports` | Reports | Visits/Materials tabs, filters, table, export CSV/JSON | `web/reports-01-visits.png`, `web/reports-02-materials.png` |
| `/audit` | Audit viewer | Filters, event list, entity history, export | `web/master-07-audit-system-admin.png` |
| `/notifications` | Notification inbox | List, read/dismiss/restore, outbox (admin) | `web/notifications-01-inbox-manager.png` |
| `/admin/users` | Users | List, create/edit user, roles, status | `web/admin-01-users.png` |
| `/admin/teams` | Teams | Team create/edit form, members | `web/admin-02-teams.png` |
| `/admin/config` | Configuration (read-only env) | Mandatory fields, notification template keys, source | `web/admin-03-configuration.png` |

### 4.2 Android (mobile)

Main routes defined in `MainActivity.kt`; all use Material 3 Compose, Manrope
font, existing theme. **Target:** bottom navigation for main existing
destinations (Home, Tickets/Proposals, Notifications/Settings — exact grouping
to be agreed), 48dp touch targets, card/list rows, sort option on lists,
keyboard-safe forms, safe areas, consistent states.

| Screen / route | Purpose | Main elements | Reference screenshot |
|---|---|---|---|
| Login | Sign in to field app | Phone/password, server config entry point, errors | `mobile/mobile-01-login.png` |
| Home (`home`) | Landing with primary actions | Greeting, brand, action cards (New capture, Proposals, Service visit, Tickets, Settings) | `mobile/mobile-03-home.png` |
| Settings (`settings`) | Server connection & account | Server URL, Test connection, Save, reset, status, model/prompt info, sign out | `mobile/mobile-04-settings.png` |
| Capture (`capture`) | Capture centre photo/OCR | Camera/gallery/manual, processing stage, preview | `mobile/mobile-06-capture-centre.png` |
| Centre review (`centre-review`) | Review/extracted fields | `CentreForm` sections, validation, submit | `mobile/mobile-08-centre-review-form.png` |
| Proposals list/detail/edit | Track submitted centres | List with status badges, detail, resubmit form | `mobile/mobile-12-proposals-list.png` |
| Service centre search/detail | Choose centre for visit | Search/list, centre info, equipment list, new equipment | `mobile/mobile-14-service-centre-search.png` |
| New ticket (`new-ticket/...`) | Raise service ticket | Service type picker, summary/notes, validation | `mobile/mobile-16-new-ticket.png` |
| Tickets / My tickets | List tickets | Status/date rows, refresh, empty/error/loading states | `mobile/mobile-26-my-tickets.png` |
| Ticket detail (`ticket/{id}`) | Visit workspace | Status, actions, equipment, materials, attachments, quotations, service report | `mobile/mobile-18-ticket-detail.png` |
| Add material (`ticket/{id}/material`) | Record used material | Material search/barcode, qty, condition, serials, replacement photo | `mobile/mobile-20-add-material.png` |
| Complete visit (`ticket/{id}/complete`) | Record outcome & close | Outcome choice, notes, reason/follow-up, verification | `mobile/mobile-27-complete-visit.png` |
| Service report (`ticket/{id}/service-report`) | View/download report | Report status, PDF actions, share/view | `mobile/mobile-32-service-report.png` |
| Ticket quotations / Quotation form / detail | Quote services/parts on-site | Line items (service catalogue/material), totals, submit/edit | `mobile/mobile-24-quotation-form.png`, `mobile/mobile-30-quotation-detail.png` |
| Purchase order form/detail | PO view/create on-site | Fields, approvals/status | — |
| Equipment form / nameplate capture / equipment review | Add/review equipment | Form fields, photo capture, validation | — |
| Barcode scanner | Scan material barcode | Camera scanner UI, lookup feedback | — |
| Notifications / History | Updates & past visits | List, states | — |

---

## 5. Features: must-have vs nice-to-have (UX scope only)

### Must-have (required for the redesign)

- **Consistent design system** for web and Android: colours, typography,
  spacing, radius, borders, shadows, icons, buttons (primary/secondary/
  danger/disabled), inputs, selects, date pickers, tables, cards, status
  badges, modals/confirm, toast messages.
- **Web shell:** existing sidebar refined; add top bar, page title and
  breadcrumbs on every page; consistent page header actions.
- **Tables:** sticky header, left-aligned text / right-aligned numbers,
  consistent dates and ₹ currency, status badges, row icon actions with
  tooltips, confirm before destructive actions, visible sort arrows on data
  columns (**backend sort implementation needs approval**), loading/empty/
  error states; keep existing search, filters, pagination/cursor and export.
- **Forms:** labels above fields, required markers, logical sections,
  two-column desktop / one-column mobile, clear inline errors, Save and Cancel
  in consistent positions; preserve all existing fields and validation rules.
- **Status colour scheme** per `Build5` request: service tickets, centre
  approvals (Pending/Approved/Returned/Rejected), commercial quotation
  statuses, notifications, service types (Active/Inactive), stock on hand,
  cycle counts, location master — always **colour + icon/text**, never colour
  alone.
- **Admin Dashboard sample:** summary cards/charts only from data the app
  already has (preview concept; adding a new route/menu needs approval).
- **Android:** bottom navigation for main existing sections (approval needed
  before wiring), 48dp touch targets, correct keyboard/safe-area handling,
  small-screen layouts, list data as cards/rows with sort option, consistent
  loading/empty/error states (fix stuck spinner pattern).
- **Accessibility:** visible focus, keyboard navigation, labelled controls,
  WCAG AA contrast, error announcements, screen-reader-friendly icon buttons.

### Nice-to-have (only if approved; no new backend features)

- Extra summary cards/charts derived from existing list/summary endpoints
  (e.g., pending approvals by type, stock health distribution).
- Denser/comfortable table density toggle (visual).
- Web dark mode (Android already supports dark theme) — needs token work.
- Polished print/PDF visual templates for service report/quotation (if PDF
  rendering changes are approved; not a UI-only change by default).
- Subtle onboarding hints / empty-state illustrations (no decorative filler).
- Mobile sort/filter UI refinements and pull-to-refresh visuals.

### Explicitly out of scope (needs separate approval)

New API endpoints or changed API contracts, backend sorting (except existing
`/centres`), database/business rule changes, new roles/permissions, new menu
items/routes, new dependencies (icon/chart/font libraries), website/customer
portal, offline logic changes.

---

## 6. Visual style direction

- **Brand:** keep existing pine/teal; do **not** switch to generic blue
  (`#1F4E79` is not our brand).

| Token | Web | Android |
|---|---|---|
| Primary | `#0B5D4F` (hover `#094D42`, soft `#DCECE7`) | Pine `#0B4F45` / PineDeep `#06302A` / Teal `#0F766E` |
| Surface/canvas | `#FFFFFF` on `#EDF1EF` (soft `#F4F7F5`) | `#FFFFFF` on Paper `#F6F8F4` (variant `#EDF2EE`) |
| Ink/muted | `#0F1A17` / `#5B6B66` | `#10231F` / `#5C6B66` |
| Border | `#D5DFDA` strong `#B9C7C1` | `#DCE4DF` soft `#E8EEE9` |
| Sidebar | `#10201B` with light text | — |
| Status | Existing green/amber/red soft+line pairs (`#1C6B45`/`#8A5200`/`#9B2F2F` & softs) | Existing Green/Amber/Red + softs |
| Radius | 6–8px (currently sharp 2px `--radius`) | 8–12dp for cards/inputs (reduce 14–28dp where over-rounded) |
| Spacing | 8px grid (4px half-step in dense tables) | 8dp grid |
| Shadows | Very light, only top bar/modals/dropdowns/sticky headers | Elevation for top bar, dialogs, snackbar only |
| Type | Instrument Sans (400/500/600) + IBM Plex Mono for codes/amounts | Manrope (current weights) |

- **Icons:** one consistent style/size — web: existing inline SVG outline
  style at 16–18px; Android: existing `material-icons-core` at 20–24dp. No
  emoji as icons. Adding Lucide/other icon packs requires approval.
- **Status colour mapping** (from `Build5`): define an explicit matrix of
  status → tone (green success, amber warning/pending, red error/rejected,
  neutral inactive/draft, info informational) + icon + label. Examples:
  - Service tickets: Pending for Approval (amber), Approved (green), In
    Progress (blue/info or amber — confirm), Completed (green), Rejected
    (red).
  - Centre approvals: Pending (amber), Approved (green), Returned (amber/
    red?), Rejected (red). *(Confirm exact shades against the document.)*
  - Quotation statuses, notifications, service type Active/Inactive, stock on
    hand (in stock/below minimum/out of stock/negative), cycle counts
    (match/variance/not counted), location master statuses.
- **Overall style:** mature, calm enterprise/healthcare operations product;
  clean tables, clear hierarchy, restrained colour. Avoid: purple-blue
  gradients, glassmorphism, glow effects, emojis, oversized headings, very
  rounded cards, decorative filler, too many colours.
- **Specific fixes expected from current screenshots:** no overlapping or
  truncated text in list rows; badges/links wrap cleanly; forms constrained to
  readable width with logical grouping (not full-width single fields across a
  wide screen); mobile content scrolls above keyboard with safe areas; every
  loading state has timeout/error/empty/retry.

---

## 7. Usability and accessibility requirements

- **WCAG 2.1 AA mindset:** text contrast ≥ 4.5:1 (large text ≥ 3:1), visible
  focus rings on all controls, keyboard-only operation for web, logical focus
  order, skip/landmark semantics.
- **Statuses:** never colour alone — combine colour + icon + text label
  (existing `StatusPill` convention).
- **Forms:** programmatic label association (`label for` / Compose semantics),
  required markers, inline error text linked to the field, error summary/
  toast where useful; no loss of entered values; clear saving/disabled states.
- **Tables:** semantic `<table>` with header cells, `aria-sort` on sorted
  columns, captions; sticky header; numeric columns right-aligned; readable
  row action tooltips/aria-labels; confirm destructive actions.
- **Mobile:** touch targets ≥ 48dp, safe-area insets (edge-to-edge enabled),
  keyboard/IME padding, one-handed primary actions, readable at 360dp width,
  supports font scaling without clipping, no colour-only cues.
- **States:** consistent loading (skeleton/spinner with timeout), empty
  (helpful message, no fake data), error (actionable message + retry) for
  every list/detail/form; especially fix My tickets indefinite loading.
- **Content:** keep existing field labels/screen text/status names faithful;
  where labels like "Services" vs "Service types" are confusing, add clarifying
  helper text if it fits the existing copy (no renaming of API fields/events).
- **Responsive web:** primary target desktop 1280px+ with graceful behaviour
  at tablet/mobile widths for web pages; forms two columns desktop → one column
  narrow.
- **Performance perception:** avoid layout shift, keep existing server
  behaviour; no heavy decorative assets.

---

## 8. Deliverables expected from the designer

### Phase 1 — Samples only (no live code changes)

Create separate preview files (self-contained HTML/CSS mockups preferred;
`UIUX_Design_update/previews/` in the repo) using real screen content, real
column/field names and clearly labelled "SAMPLE DATA — not real records":

1. **Web Admin Dashboard** — operations overview concept using only data the
   app already has (pending centre approvals, pending ticket approvals,
   commercial approvals inbox, inventory pending/stock summary, notifications).
   Do not add a route/menu in the app.
2. **Web list screen with data table + action buttons** — e.g. Service tickets
   (`/tickets`) or Materials (`/inventory/materials`): search/filters,
   pagination, export, sticky header, sortable column arrows, status badges,
   row actions, empty/loading/error states.
3. **Web add/edit form including errors** — e.g. Materials form or Service
   types form: real field names, required markers, sections, 2-column desktop,
   realistic inline validation errors (marked SAMPLE).
4. **Mobile home, list and form screens** — phone-viewport previews for
   `FieldHomeScreen` (with bottom-nav proposal using only existing
   destinations), `TicketsScreen`/`ProposalsScreen` as cards with sort, and a
   real form (`CentreForm`/`NewTicketScreen`) with keyboard-safe layout and
   48dp targets.

Plus a short **written rationale** and list of files created. **Stop for
approval after Phase 1.**

### Phase 2 — After approval, per-screen delivery

- Wireframes (low-fidelity, optional if high-fidelity is clear), **high-fidelity
  screens** for web (desktop + responsive notes) and Android (360dp baseline +
  small/large), **clickable prototype** of key journeys (login → queue/ticket
  decision; mobile home → capture → ticket → complete → report; inventory
  material/transfer; commercial approval), and a **design system** deliverable:
  - Colour/status tokens, typography scale, spacing/radius/shadow tokens.
  - Component library: buttons, inputs/fields, select, date picker, table
    (sortable headers, sticky header, row actions), cards, badges/status pills,
    modal/confirm dialog, toast/snackbar, navigation (sidebar/topbar/
    breadcrumbs; Android bottom nav/top bar), empty/loading/error states.
  - Usage guidelines (do/don't) and accessibility notes.
- Annotated screen specs/redlines (states, spacing, interactions, error/
  loading/empty states, responsive rules, Android dp/sp, focus/IME behaviour).
- Handoff package (design source file link or exported assets/HTML previews).
- Change impact list per screen; confirm no functionality/API/permission
  changes.

---

## 9. Measures of success

- **Stakeholder approval** of Phase 1 samples and final high-fidelity designs.
- **Consistency:** all web screens and Android screens use the same tokens,
  components, status mapping, spacing and typography; checklist review passes.
- **Task speed & clarity (assumption: measure via quick usability test/feedback
  rather than analytics):** users can find and complete main tasks faster —
  e.g., approve a centre request, review/approve a ticket, raise a ticket on
  mobile, add material, find/update a service type or catalogue service,
  record a stock receipt/transfer/cycle count, review a quotation.
- **Error reduction:** fewer form validation errors and mis-clicks; clear
  error/empty/loading states on all screens (including fixing stuck loading in
  My tickets).
- **Accessibility:** automated axe checks and manual keyboard/touch-target/
  contrast checks pass; status never conveyed by colour alone.
- **No regressions:** all existing web checks pass (`npm run typecheck`,
  `npm run lint`, `npm run test`, `npm run build`, targeted Playwright/e2e and
  axe), Android build + unit tests pass (`gradlew :app:assembleDebug` and unit
  tests), backend/contracts/boundary checks unchanged; every existing button,
  form, table, API call, route and permission gate still works.
- **Visual quality:** screens look consistent, calm, modern and
  stakeholder-ready; no overlap/truncation or keyboard-obscured content issues
  seen in current screenshots.
- **Adoption/feedback (longer term):** fewer UI bug reports, higher Android
  usage, faster approval turnaround — baseline to be captured after rollout.

---

## 10. Open questions to discuss with the designer

1. **Timeline & budget** — delivery dates for Phase 1 samples and Phase 2
   phases? Is this a fixed-scope or iterative engagement?
2. **Reference products** — any apps/sites the team likes or dislikes? (Not
   provided in brief.)
3. **Logo/brand assets** — do we have an official logo/typography/brand
   guideline, or should the current "A" mark + pine/teal palette be retained?
4. **Brand token decision** — keep web `#0B5D4F` and Android `#0B4F45` as
   per-platform equivalents or unify to one value?
5. **Status colour matrix** — confirm exact status→colour mapping in
   `attachments/Build5-status-colour-requests.docx` (especially in-progress,
   returned, notification states).
6. **Admin Dashboard** — is the summary dashboard a preview concept only, or
   do we want to add a new route/home page later (requires approval and
   role-gating)?
7. **Table sorting backend work** — approve adding `sort` query parameters to
   list endpoints (which ones first), or limit sorting to `/centres` for now?
8. **Dependencies** — are we allowed to add any library (e.g. Lucide icons,
   chart library) or must everything reuse existing inline SVG / Material
   icons / current fonts?
9. **Mobile bottom navigation** — approve replacing/augmenting home cards with
   bottom navigation for existing destinations; which 4–5 destinations?
10. **Dark mode** — Android has dark theme tokens; should web also support dark
    mode or stay light-only?
11. **Supported devices/browsers** — minimum Android version/device sizes
    (minSdk 26 currently), desktop screen sizes, browser support (Chrome/Edge/
    Safari)?
12. **Language/localisation** — English only for now? Any Hindi/regional
    language requirement?
13. **Reference data for designs** — can we use the labels/examples from the
    testing database / user manual screenshots, with clearly marked sample
    rows?
14. **Service report / quotation PDF styling** — is PDF/print template design
    in scope (requires code change, separate approval) or web/app screens only?
15. **Success metrics** — does the team have analytics/feedback data for
    before/after comparison, or should we rely on user feedback and task tests?
16. **Approval workflow for designs** — who signs off Phase 1 samples and each
    Phase 2 screen batch?

---

## Attachments & reference material in this folder

- `screenshots/current-issues/` — screenshots of current problems (service
  types overlap, teams page, mobile settings keyboard, mobile My tickets
  loading).
- `screenshots/web/` — 20 reference screenshots from the existing user manual
  (login, queue, tickets, commercial, inventory, master data, admin, reports,
  notifications).
- `screenshots/mobile/` — 14 reference screenshots of the Android app
  (login, home, settings, capture, centre form, proposals, service centre, new
  ticket, ticket detail, add material, my tickets, complete visit, service
  report, replacement evidence).
- `attachments/Build5-status-colour-requests.docx` — stakeholder request for
  status colour coding across entities.
- `../01_UIUX_Redesign_Prompt_v1.0.md` and `../02_UIUX_Redesign_Plan_v1.0.md`
  — full design prompt and implementation plan (screen inventory, design
  tokens, sorting gap analysis, rollout and verification gates).

**Please create a clean, consistent and user-friendly design that makes the
main tasks quick and easy to complete.**
