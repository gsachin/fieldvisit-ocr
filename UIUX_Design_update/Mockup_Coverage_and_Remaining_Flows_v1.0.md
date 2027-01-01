# Mockup coverage & remaining flows — analysis and recommended backlog

**Document:** `Mockup_Coverage_and_Remaining_Flows_v1.0.md`  
**Version:** 1.0 · **Date:** 2027-01-01  
**Purpose:** Show what the current clickable mockups cover, identify which application screens/flows are still not explained, and recommend the next mockups/previews/flows to create for stakeholder and development-team understanding.

### Sources analysed

| Source | Used for |
|---|---|
| `UIUX_Design_update/previews/mockups/` (baseline analysis: 9 flows, 112 steps; now 17 flows, 190 steps + 3 preview libraries · 19 frames) | Current mockup coverage |
| `UIUX_Design_update/previews/mockups/index.html`, `README.md` | Gallery and existing flow descriptions |
| `UIUX_Design_update/UxDesigner brief/screenshots/web/` (40 screenshots) | As-built web screens |
| `UIUX_Design_update/UxDesigner brief/screenshots/mobile/` (16 screenshots) | As-built Android screens |
| `UIUX_Design_update/01_UIUX_Redesign_Prompt_v1.0.md` | Route and screen inventory |
| `UIUX_Design_update/02_UIUX_Redesign_Plan_v1.0.md` | Screen inventory, suggested rollout order |
| `UIUX_Design_update/UxDesigner brief/UX_Design_Brief_Anita_Field_Service_v1.0.md` | Personas, journeys, screen list, Phase 1 sample deliverables |
| `UIUX_Design_update/UX_Master_Plan_Flowwise_LLM_v2.1.md` | Phases, decisions A1–A24, mobile route facts |
| Live codebase route check (`dashboard/app/**/page.tsx`, `android/.../MainActivity.kt`) | Confirmed 41 dashboard pages and 23 Android routes + Login; verified code facts where older docs disagreed (see §8) |

---

> **Status update (2027-01-01, second update):** P0 flows created first — Flow 10 (8), Flow 11 (11), Flow 13 (12). Now **P0/P1 and P1 items are also created**: Flow 09 extended to **20 steps** (returned proposal detail + Edit &amp; resubmit; barcode scanner + replacement photo attached), **Flow 12** Stock transfers &amp; cycle count setup (8), **Flow 14** Android offline, sync &amp; recovery (8), **Flow 15** Commercial lifecycle &amp; exceptions (10), **Flow 16** Reports, audit, notifications &amp; import results (9), **Preview A** Operations overview CONCEPT (3, no app route) and **Preview B** System states, feedback &amp; dark theme (6).
>
> **Status update (2027-01-01, third update — P2 delivered):** **Flow 17** User &amp; catalogue administration forms (11 steps: Users new staff account/edit/errors, Teams, Service types create/edit, Services, Catalogue models, role access matrix, approval summary) and **Preview C** Design system &amp; component specimen (10 frames: colour tokens + Android dark map, type/spacing/layout, all 34 status pills, controls &amp; validation, feedback &amp; pending, data display &amp; dialog, web shell, Android `.m-*` kit, accessibility do/don't &amp; sign-off) are created.
>
> **Current mockup library:** 17 flows · 190 steps + 3 preview libraries · 19 frames = 209 frames in gallery. Each has `feedback.md`. **Every recommended flow (10–17) and preview (A–C) is now built; only optional polish remains.** Route/screenshot matrices below remain the original baseline analysis; rows targeting Flows 10–17 and Previews A–C are now delivered.
>
> **Status update (2027-01-02 — UI clean-up: tooltips & fewer clicks):** explanatory/helper text was collapsed into **ⓘ info tooltips** (hover, keyboard focus or tap; `U.tip` in `_shared/ui.js`, styles `.tip` / `.tip.tip-m` / `.field-count` in `_shared/mockup.css`, behaviour `initTooltips` in `_shared/mockup.js`) across all 17 flows and the three previews. Moved into tooltips: form helper text and constraints, panel notes, policy/“how it works” callouts, guidance info banners (web and Android), stock-impact explanations and Android field hints. Kept visible: values, amounts, counts/captions, dates/versions/sync state, statuses, errors, warnings, outcome banners, A24 pending-approval blocks and confirmation data. Click reductions: Flow 01 row **Approve** is one click with a result banner and **Next pending** link (detail outcomes also add **Next pending →**); Flows 04, 06, 07 outcome/bulk-result banners add **Next pending** links; Flow 05 contact verification auto-submits on the 6th digit (Verify click removed); Flows 08 and 16 Reports add one-click date-range presets and Notifications adds **Mark all read**. Safety confirmations (reject, override, dispatch, receive, cancel, reverse, bulk) are unchanged. Step counts and routes are unchanged (17 flows · 190 steps + 3 previews · 19 frames). Preview B shows the pattern; Preview C documents the `.tip` component.

## 1. Executive summary

The original 9 flows (112 steps) already explained the **main happy paths** for every persona; P0 Flows 10, 11 and 13 have since been created (see status below). The baseline covered: sign-in/shell, centre approval, centre directory, service tickets, materials approval, inventory operations, commercial, master data/admin/insight and the Android field app.

What is still missing is **depth on supporting screens and alternate states**:

- Material **detail, edit and stock-by-location history** (Flow 02 only shows list and new form).
- **Equipment capture → model review → equipment history** loop between Android and web (nameplate capture, equipment review, equipment history, catalogue model create/edit).
- Android **service-centre detail, equipment selection, proposal detail/resubmit, quotation form/edit, purchase-order form/detail, barcode scanner**.
- Android **offline/sync/recovery** states (queued, syncing, sync failed, retry, conflict).
- Web **commercial alternate states** (quotation pending chain, accept/reject, amend, export/outbox failures).
- Web **reports Materials tab, audit depth, notification delivery monitor, bulk-import success result**, plus create/edit forms for users/models/service types/services.
- A **system states & feedback library** (loading, empty, error, session expired, permission, offline, dark theme) as a cross-cutting preview.
- The brief's original Phase 1 deliverable **Operations overview dashboard concept** (no new app route; concept only).

Recommended new mockups are listed as **Flows 10–16**, **Preview libraries A–C**, and **small extensions to existing flows** in §5–§7. Priority P0 items should be built next.

---

## 2. Current mockup coverage

| Flow | Steps | Persona | What it already explains |
|---|---|---|---|
| 01 Materials approval | 15 | Priya (Inventory user) | Pending movement queue; single + bulk approve/reject; movement detail; stock impact; negative-stock override; approval summary |
| 02 Inventory operations | 16 | Priya | Stock overview; materials list; new material form (incl. sale price/GST); supplier receipt + posted; transfers list/new/dispatch; cycle counts list/blind sheet/submit; holds; locations; stock movement/adjustment |
| 03 Sign in, access & shell | 10 | Arjun (Reporting manager) + role views | Login + error; role landing; role-filtered shells; no-access; switch account; 404; breadcrumbs |
| 04 Centre approval | 12 | Arjun | Queue + single/bulk approve/return/reject; duplicate comparison; detail; approve/return outcomes; submission evidence; approval status card |
| 05 Centre directory | 7 | Meera (Master data admin) | Directory filters; contact-first detail; contact verification; propose correction (with after-submit status); related records |
| 06 Service tickets | 11 | Arjun | Ticket queue + bulk decisions; detail with approval status; materials completion gate; return validation/confirm; completed visit + service report |
| 07 Commercial | 11 | Kavita (Accounts user) + Neha (System admin on release) | Approval inbox + bulk; register; new quotation; quotation detail; PO mismatch exception; parts release; finance export |
| 08 Master data, admin & insight | 12 | Meera (also reporting/ system-admin views) | Service types list/add; services list/add; models list + review queue; bulk import dry-run errors; users list; teams/create; read-only config; reports Visits; audit; notifications inbox |
| 09 Android field app | 18 | Rohan (Field engineer) | Login; home + bottom-nav concept (A16 pending); capture + OCR stages; review form; submitted status; proposals list; service search + new ticket; my tickets + loading/error states; ticket detail + material gate; add material; error reasons; complete visit; service report; quotations list/detail pair; settings |

**Reference screenshot coverage**

- Web (40): **31 fully represented**, **6 partial** (quotation detail pending view, finance-export manager variant, cycle-count new setup, bulk-import success vs error, reports Materials tab, models create/edit forms), **3 not represented** (`inventory-04-material-detail`, `inventory-05-material-edit`, `master-05-equipment-history`).
- Mobile (16): **13 fully represented**, **2 partial** (`mobile-34-replacement-photo-attached` — photo preview exists in Add material, attached-in-completion state not shown; `mobile-30-quotation-detail` — shown inside a paired list/detail screen rather than its own step), **1 not represented** (`mobile-24-quotation-form`).

---

## 3. Web route coverage matrix (41 pages confirmed in code)

Legend: ✅ covered in a mockup · ◐ partially covered · ❌ no mockup yet.

| Group | Route | Status | Where / recommended target |
|---|---|---|---|
| Auth/shell | `/login` | ✅ | Flow 03 |
| Auth/shell | `/no-access` | ✅ | Flow 03 |
| Auth/shell | `(app)` layout — sidebar/topbar/breadcrumbs | ✅ | Flow 03 |
| Auth/shell | `(app)/loading.tsx`, `(app)/error.tsx` | ❌ | Preview B (system states) |
| Work | `/queue` | ✅ | Flow 04 |
| Work | `/queue/[id]` | ✅ | Flow 04 |
| Work | `/tickets` | ✅ | Flow 06 |
| Work | `/tickets/[id]` | ✅ | Flow 06 |
| Commercial | `/commercial` | ✅ | Flow 07 |
| Commercial | `/commercial/approvals` | ✅ | Flow 07 |
| Commercial | `/commercial/quotations/new` | ✅ | Flow 07 |
| Commercial | `/commercial/quotations/[id]` | ◐ | Flow 07 shows issued/completed chain; pending chain, accepted/rejected, amend, send-link states → **Flow 15** |
| Commercial | `/commercial/finance-export` | ◐ | Flow 07 accounts export; manager/system-admin outbox monitor depth → **Flow 15 / Flow 16** |
| Inventory | `/inventory` | ✅ | Flow 02 (landing/stock overview) |
| Inventory | `/inventory/[id]` (movement detail) | ✅ | Flow 01 |
| Inventory | `/inventory/materials` | ✅ | Flow 02 |
| Inventory | `/inventory/materials/new` | ✅ | Flow 02 |
| Inventory | `/inventory/materials/[id]` | ❌ | **Flow 10** (material detail: stock by location, pricing, movements, image) |
| Inventory | `/inventory/materials/[id]/edit` | ❌ | **Flow 10** (edit + history/safety notes) |
| Inventory | `/inventory/receipts` | ✅ | Flow 02 |
| Inventory | `/inventory/transfers` | ✅ | Flow 02 |
| Inventory | `/inventory/transfers/new` | ✅ | Flow 02 |
| Inventory | `/inventory/transfers/[id]` | ❌ | **Flow 12** (dispatch/receive/cancel detail states) |
| Inventory | `/inventory/cycle-counts` | ✅ | Flow 02 |
| Inventory | `/inventory/cycle-counts/new` | ❌ | **Flow 12** (count setup: scope/location/category/blind rules) |
| Inventory | `/inventory/cycle-counts/[id]` | ✅ | Flow 02 (blind sheet + submit) |
| Inventory | `/inventory/locations` | ✅ | Flow 02 |
| Inventory | `/inventory/holds` | ✅ | Flow 02 |
| Inventory | `/inventory/new` | ✅ | Flow 02 |
| Master data | `/centres` | ✅ | Flow 05 |
| Master data | `/centres/[id]` | ✅ | Flow 05 |
| Master data | `/submissions/[id]` | ✅ | Flow 04 |
| Master data | `/equipment/review` | ◐ | Flow 08 queue; link/create/individual review detail → **Flow 11** |
| Master data | `/equipment/[id]` | ❌ | **Flow 11** (equipment detail & history timeline; splits if wrong model linked) |
| Master data | `/admin/models` | ◐ | Flow 08 catalogue list; create/edit forms exist in code (`ModelCreateForm`, `ModelEditForm`) but not shown → **Flow 11 / extend Flow 08** |
| Master data | `/admin/service-types` | ◐ | Flow 08 list + add form; edit form state not shown → extend Flow 08 (optional) |
| Master data | `/admin/services` | ◐ | Flow 08 list + add form; edit form state not shown → extend Flow 08 (optional) |
| Master data | `/admin/import` | ◐ | Flow 08 dry-run error; confirm & success result not shown → **Flow 16 / extend Flow 08** |
| Insight | `/reports` | ◐ | Flow 08 Visits tab; Materials tab content/export result/empty state not shown → **Flow 16** |
| Insight | `/audit` | ◐ | Flow 08 table; filters/entity drill-down/export result states not shown → **Flow 16** |
| Insight | `/notifications` | ◐ | Flow 08 inbox; Delivery monitor/outbox retry states not shown → **Flow 16** |
| Admin | `/admin/users` | ◐ | Flow 08 list; Add/Edit user form not shown → extend Flow 08 (optional) |
| Admin | `/admin/teams` | ✅ | Flow 08 (list + create form; edit/manage members state optional) |
| Admin | `/admin/config` | ✅ | Flow 08 |

---

## 4. Android route coverage matrix (23 routes + Login confirmed in `MainActivity.kt`)

Legend same as §3.

| Route | Screen | Status | Where / recommended target |
|---|---|---|---|
| (outside NavHost) | Login | ✅ | Flow 09 step 2 |
| `home` | FieldHomeScreen | ✅ (bottom-nav concept pending A16) | Flow 09 step 3 |
| `capture` | Capture / camera + OCR | ✅ | Flow 09 step 4 |
| `centre-review` | Centre form review/submit | ✅ | Flow 09 step 5 |
| `proposals` | Proposals list | ✅ | Flow 09 step 7 |
| `proposal/{proposalId}` | Proposal detail | ❌ | **Extend Flow 09** or fold into Flow 11/14 — returned note, status, photos |
| `proposal/{proposalId}/edit` | Edit & resubmit | ❌ | **Extend Flow 09** — resubmit loop (web return ↔ Android resubmit) |
| `settings` | Server/account settings | ✅ | Flow 09 step 17 |
| `service-centres` | Approved centre search | ✅ | Flow 09 step 8 (left phone) |
| `service-centre/{centreId}` | Centre detail + equipment list | ❌ | **Flow 11** (centre info, list of equipment, add equipment) |
| `nameplate-capture/{centreId}` | Equipment nameplate capture | ❌ | **Flow 11** (camera + OCR stages for equipment) |
| `equipment-review/{centreId}` | Equipment review/confirm | ❌ | **Flow 11** (new equipment form + existing model match/review) |
| `new-ticket/{centreId}/{equipmentId}` | New service ticket | ✅ | Flow 09 step 8 (right phone) |
| `tickets` | My tickets / ticket queue | ✅ | Flow 09 steps 9–10 |
| `ticket/{ticketId}` | Ticket detail | ✅ | Flow 09 step 11 |
| `ticket/{ticketId}/material` | Add material + barcode scanner entry | ◐ | Flow 09 step 12; full-screen **barcode scanner** state not shown |
| `ticket/{ticketId}/complete` | Complete visit | ◐ | Flow 09 step 14; replacement-photo-attached state (mobile-34) not shown |
| `ticket/{ticketId}/service-report` | Service report | ✅ | Flow 09 step 15 |
| `ticket/{ticketId}/quotations` | Ticket quotations list | ✅ | Flow 09 step 16 (left phone) |
| `ticket/{ticketId}/quotations/new` | New quotation form | ❌ | **Flow 13** (matches `mobile-24-quotation-form`) |
| `quotation/{quotationId}` | Quotation detail | ✅ | Flow 09 step 16 (right phone) |
| `quotation/{quotationId}/edit` | Edit quotation | ❌ | **Flow 13** |
| `quotation/{quotationId}/purchase-order/new` | Create/edit PO against quotation | ❌ | **Flow 13** |
| `purchase-order/{poId}` | Purchase order detail | ❌ | **Flow 13** |

**Cross-cutting Android gaps:** offline queue/sync/retry/conflict states (only a text note in Flow 09 step 6), dark theme (theme tokens exist in code; mockups show light only), notifications/history (listed in brief as nice-to-have; **no route exists in `MainActivity.kt`** — do not mock as current feature).

---

## 5. Recommended new flows

Ordered by priority. Each flow uses the existing player structure (`index.html`, `flow.js`, `feedback.md`) and SAMPLE DATA only.

### Flow 10 — Material master lifecycle: list → detail → edit (web) · **Priority P0** · ✅ **Created** (`flow-10-material-master/`, 8 steps)

- **Why:** Stock quantities, availability, sale price, GST and quotation line pricing all come from the material master. Flow 02 shows the list and Add material form only; the detail and edit screens are where users verify stock by location, movements, image, pricing and active history.
- **Persona:** Priya Nair (Inventory user) / Meera Iyer (Master data admin where permitted).
- **Routes/screens:** `/inventory/materials`, `/inventory/materials/[id]`, `/inventory/materials/[id]/edit`, `/inventory/materials/new` (already covered but shown as entry).
- **Suggested steps (8–10):** cover → materials list with filters (covered entry) → open material detail (X-Ray Tube Fuse 5A: identity, code, part no., category, unit, sale price incl. GST/HSN, cost, minimum level, image, active status) → stock across locations (`On hand / Held / Available / Proposed / Reorder`) → recent movements ledger with links to Flow 01 movement detail → Edit material form (prefilled, changed-field visibility, why stock fields are not directly editable) → save confirmation + history → approval summary. Include the “price change affects new quotation lines, not existing quotations” note.
- **Reference screenshots:** `web/inventory-02-materials-list.png`, `inventory-03-material-new.png`, `inventory-04-material-detail.png`, `inventory-05-material-edit.png`.
- **Related gaps:** MaterialForm now includes sale price/GST (code verified); keep the existing admin material flow rather than inventing fields. Stock adjustment still goes through Flow 02 / Flow 01.

### Flow 11 — Equipment capture → model review → equipment history (Android → Web) · **Priority P0** · ✅ **Created** (`flow-11-equipment-lifecycle/`, 11 steps)

- **Why:** This is the core equipment accuracy loop. Field engineers capture a nameplate, review equipment, and link new equipment to an existing model or create one; web admins review model matches and view equipment history. Choosing the wrong model splits equipment history and reports.
- **Personas:** Rohan Mehta (Field engineer, Android) → Meera Iyer (Master data admin, web).
- **Routes/screens:** Android `service-centre/{centreId}` (centre detail + equipment list), `nameplate-capture/{centreId}`, `equipment-review/{centreId}` (+ equipment form); Web `/equipment/review`, `/equipment/[id]`, `/admin/models` (create/edit model forms).
- **Suggested steps (12–14):** cover → Android centre detail with equipment list → add new equipment/nameplate capture with guidance → OCR stages → equipment review form (model match suggestion, serial, condition, photos) → equipment created/pending review → web model review queue with link to existing / create new / reject → link-to-model comparison (avoid wrong model) → equipment detail & history timeline (`/equipment/[id]`) showing visits, service reports and model link → create/edit catalogue model form → approval summary.
- **Reference screenshots:** `web/master-04-model-review.png`, `master-05-equipment-history.png`, `master-01-models-system-admin.png`; mobile `mobile-14-service-centre-search.png` (search already covered; detail not). No mobile screenshots exist yet for nameplate/review — mark screens as design proposals verified against routes/ViewModel names.
- **Notes:** Mockup currently says model create UI is limited; code verification shows `ModelCreateForm`/`ModelEditForm` exist on `/admin/models` and `ModelReviewQueue` actions exist — mockups should reflect the real forms and verify field lists against code before drawing.

### Flow 12 — Stock transfers & cycle counts end-to-end (web) · **Priority P1** · ✅ **Created**

- **Why:** Flow 02 already introduces the list, new transfer wizard and blind count. Missing are the **transfer detail lifecycle** and **cycle-count setup**, which explain how stock moves between warehouses/vans/engineer kits and how a count session starts.
- **Persona:** Priya Nair (Inventory user) / warehouse user.
- **Routes/screens:** `/inventory/transfers/[id]` (draft → dispatched → received; cancel rules), `/inventory/cycle-counts/new` (scope/location/category selection, blind rules, start session), plus links back to Flow 02 count sheet and Flow 01 proposed adjustments.
- **Suggested steps (7–9):** cover → transfers list (entry) → transfer detail (route, lines, status) → dispatch confirmation and what changes in transit → receive confirmation (destination stock increases, source remains deducted) → cancel/exception state with reason → cycle-count setup (`/new`: location, scope, blind mode) → start session and hand off to blind count (Flow 02) → approval summary.
- **Reference screenshots:** `web/inventory-10-transfers.png`, `inventory-11-transfer-new.png`; no screenshots for transfer detail/cycle-count-new — verify fields/actions from routes before drawing.
- **Interaction with existing flows:** keep Flow 02 as the overview; avoid duplicating its new-transfer wizard steps.

### Flow 13 — Android quotations & purchase orders on site · **Priority P0/P1** · ✅ **Created** (`flow-13-android-quotations/`, 12 steps)

- **Why:** Quotations and POs raised on-site are part of the field commercial loop and `mobile-24-quotation-form` is currently the only mobile screenshot not represented in any mockup. Flow 09 shows list/detail pair only.
- **Persona:** Rohan Mehta (Field engineer) / manager with commercial permission.
- **Routes/screens:** `ticket/{ticketId}/quotations` (entry), `ticket/{ticketId}/quotations/new`, `quotation/{quotationId}` (detail), `quotation/{quotationId}/edit`, `quotation/{quotationId}/purchase-order/new`, `purchase-order/{poId}`.
- **Suggested steps (10–12):** cover → quotations list → New quotation form (ticket/context, service line from Services catalogue, material line, quantities/rates/discount/GST, server-calculated totals, notes) → validation error example (missing line/field; clear reason) → save draft confirmation + pending/approval status → quotation detail (lines, totals, role-masked prices, PDF/actions) → edit draft → add purchase order against quotation (customer PO reference, value, attachment/photo, mismatch warning) → PO detail (linked quotation, values, approval status) → approval summary.
- **Reference screenshots:** `mobile/mobile-24-quotation-form.png`, `mobile/mobile-30-quotation-detail.png`; plus web Flow 07 for server pricing/masking rules.
- **Notes:** Preserve existing role masking (`QuotationFormRoleTest`, `ServiceRolesTest`), server pricing and PO approval rules; no client-side totals.

### Flow 14 — Android offline, sync & recovery journey · **Priority P1** · ✅ **Created**

- **Why:** Field engineers work with weak/no network. Flow 09 mentions offline drafts and queued state in a note, but the reliability model (Room drafts, SyncWorker, attachment uploads, retry/conflict) is not visually explained. This is critical for support and for stakeholders understanding what “saved on device” means.
- **Persona:** Rohan Mehta (Field engineer).
- **Screens/states (no new routes):** queued centre proposal / ticket / material movement; sync in progress; sync success (queued → submitted/synced); sync failure with reason + Retry; partial photo upload failure; conflict/already-decided on sync; session expired while offline; draft edit/discard rules; refresh-failure with existing list preserved.
- **Suggested steps (8–10):** cover → device offline banner/home → create proposal offline (saved locally, queued badge) → sync starts when online (progress) → synced success → pending approval status after sync → sync failure card (why + retry / keep working) → upload partial failure → already-decided/changed conflict message with refresh → approval summary.
- **References:** Flow 09 steps 6, 10, 13; brief journey A; plan Phase 9 offline constraints. No reference screenshots; derive state labels from code (`VisitDraftViewModel`, `SyncWorker`, Room) and label as design proposal.
- **Notes:** Must keep “Queued on this device” visually distinct from “Submitted/synced”; never claim submitted before server accepts; no new dependencies (A19).

### Flow 15 — Commercial document lifecycle & exceptions (web) · **Priority P1** · ✅ **Created**

- **Why:** Flow 07 covers the main approval → register → quotation → mismatch → release → export path, but not all lifecycle states users see: pending quotation with approval chain in progress (`commercial-03-quotation-detail-pending.png`), accepted/rejected customer response, amend to new version, sent signed link, PO approved vs draft, reverse release confirmation, finance export/outbox error handling.
- **Persona:** Kavita Rao (Accounts user), Neha Kulkarni (System admin), manager/accounts approver views.
- **Routes/screens:** `/commercial/quotations/[id]` pending/accepted/rejected/amended states; `/commercial/quotations/[id]` actions (send signed link, record acceptance/rejection, amend); `/commercial/approvals` chain in-progress; `/commercial/finance-export` outbox monitor/failed delivery retry (System admin); release reverse confirmation.
- **Suggested steps (9–11):** cover → quotation detail pending approval (chain step current holder, waiting time, next step) → approval inbox/chain progression → issued + send signed link outcome → customer accepted vs rejected (reason visible) → amend to new version (old version retained, new draft) → PO approved state + parts release → reverse release confirmation (compensating record, stock effect explained) → finance export with outbox failure/retry (admin) → approval summary.
- **Reference screenshots:** `web/commercial-03-quotation-detail-pending.png`, `commercial-09-quotation-detail-accounts.png`, `commercial-06-finance-export-manager.png`, `commercial-10-finance-export-accounts.png`.
- **Notes:** No new quote/PO creation features beyond what exists; keep A24 pending-status rule and D1 status labels.

### Flow 16 — Insight & data operations deep dive (web) · **Priority P1/P2** · ✅ **Created**

- **Why:** Flow 08 covers each page once in a compact way; reporting, audit, notifications and bulk import have important tabs, exports, limits and failure/success states that admins and managers rely on.
- **Personas:** Arjun Deshmukh (Reporting manager), Neha Kulkarni (System admin), Meera Iyer (Master data admin).
- **Routes/screens:** `/reports` Visits + **Materials** tabs, filters, CSV/JSON export, row cap/empty/error states; `/audit` filters, entity drill-down, role-masked events, CSV export; `/notifications` inbox + **Delivery monitor / outbox retry** for System admin; `/admin/import` success path (confirm enabled after clean dry-run → confirm → result created records + row failures).
- **Suggested steps (9–11):** cover → Reports Visits tab → Reports Materials tab (transaction_type/status filters, columns, export) → export result/limits & error handling → Audit filters + entity history detail → Notifications delivery monitor with failed notification retry → Bulk import success path (clean dry-run → confirm import → result with created records + row-level failures) → approval summary.
- **Reference screenshots:** `web/reports-01-visits.png`, `reports-02-materials.png`, `master-07-audit-system-admin.png`, `notifications-01-inbox-manager.png`, `master-06-bulk-import.png`.
- **Notes:** Export is CSV/JSON only (no PDF/Excel); backend caps 500 report rows / 10,000 export rows; audit is read-only/role-masked.

### Flow 17 — User & catalogue administration forms (web) · **Priority P2** · ✅ **Created** (`flow-17-user-catalogue-admin/`, 11 steps)

- **Created scope:** approval coverage panel + new staff account form; saved outcome and edit card (status, team, roles); duplicate/coverage/own-account errors; Teams create/edit with active-user manager list and members-assigned-on-Users note; Service types create (code preview, checklist editor, approval toggle) and edit (locked code, validation error, exact messages); Services (SAC/HSN, standard charge, GST validation, saved message); Catalogue models (permanent code, inactive/published rule, duplicate code); role access matrix and No access page; approval summary with six Product Owner confirmations.
- **Why:** Flow 08 shows lists and some add forms; remaining create/edit states for users, service types, services and teams manage members could be a short flow for System admin / Master data admin.
- **Routes:** `/admin/users` (add/edit user, roles, active/deactivate), `/admin/service-types` (edit, approval required/not required, checklist), `/admin/services` (edit, SAC/HSN, standard charge, GST), `/admin/teams` (edit team/manage members), `/admin/models` (create/edit model — could also live in Flow 11).
- **Suggested steps:** 6–8 covering one representative create/edit form per page, validation error, save success and role restrictions.
- **Reference screenshots:** `web/admin-01-users.png`, `admin-02-teams.png`, `master-01-models-system-admin.png`, `master-02-service-types.png`, `master-03-services.png`.

---

## 6. Recommended preview libraries (cross-cutting, not persona flows)

These use the same player skin but are pattern/state libraries rather than numbered journeys.

### Preview A — Operations overview dashboard concept · **Priority P1** (Brief Phase 1 deliverable) · ✅ **Created** (`preview-a-operations-overview/`, 3 steps, CONCEPT only)

- **Why:** The original UX brief asked for a “Web Admin Dashboard — operations overview concept using only data the app already has” and explicitly said **do not add a route/menu in the app**. No current mockup shows a combined overview.
- **Content:** Role-specific overview concepts using existing data: pending centre approvals, ticket approvals, commercial approvals inbox, inventory pending/stock summary/low-stock and unresolved no-approver movements, unread notifications; quick links to existing pages only.
- **Rules:** Mark clearly “CONCEPT — no route in the app”; do not imply a new dashboard page will ship; no new API/data; reuse existing counts/permissions; show both Reporting manager and Inventory user/System admin variants if useful.
- **Reference:** brief §8 Phase 1 item 1; Flow 03 role landing/role views.

### Preview B — System states & feedback pattern library (web + Android) · **Priority P0/P1** · ✅ **Created** (`preview-b-system-states/`, 6 steps, includes dark theme)

- **Why:** Recent reviewer feedback (A24) set the standard for pending status and errors. A single reference library makes the rules visible to stakeholders and developers across every screen.
- **Content:**
  - Web + Android loading states (initial, slow-network hint, refresh-with-existing-data)
  - Empty states (no records yet, filters match nothing, first-use guidance)
  - Error states (offline, server timeout/unreachable, session expired, permission denied, validation summary + inline, conflict/already decided, 500-safe fallback)
  - Pending-approval status block examples (default + warn + no-approver available + named approver vs role queue)
  - Android offline queued vs synced badge; upload failure with Retry / Keep working
  - Dark theme companion for Android key screens (login, home, ticket detail, error state, settings) using token map
  - Accessibility notes (live regions, focus, contrast, 48dp)
- **References:** `Dev_Handoff/01_Dev_Instructions_Pending_Approval_Visibility_and_Error_Messaging_v1.0.md`; Flow 09 steps 10/13; Flow 03 login/no-access/404.

### Preview C — Design-system & component specimen · **Priority P2** · ✅ **Created** (`preview-c-design-system/`, 10 frames)

- **Created scope:** cover; colour tokens + semantic tones + Android light → dark map; type scale, spacing, radii, elevation and layout patterns; all 34 status pills, tags, steppers, badges and unread marker; buttons, inputs, selection controls and validation states; banners, callouts, three pending-box variants, toast specimen (specimen only) and delivery rules; panels, compact table, stat/list cards, timeline and confirm dialog; web navigation shell & page anatomy; Android `.m-*` component kit; accessibility rules, six do/don't pairs, hand-off notes and sign-off.
- **Why:** Brief Phase 2 lists design-system handoff (colour/status tokens, typography, spacing, components, accessibility notes). Useful for developers once flows are approved.
- **Content:** Buttons, inputs/selects/textarea/error, status pills (all statuses D1/D2), tables, cards, panels, modals, banners/callouts, pending-status block, toast/snackbar, navigation shell, mobile `.m-*` components, light/dark tokens, do/don't examples.
- **Reference:** `_shared/mockup.css`, `_shared/ui.js`, plan §Design system.

---

## 7. Recommended extensions to existing flows (smaller than new flows)

| Flow | Add steps / states | Why | Priority |
|---|---|---|---|
| **Flow 02 Inventory** | Transfer detail `/inventory/transfers/[id]` (dispatch/receive/cancel), cycle-count setup `/new`; optional material detail link | Completes document lifecycles without a new flow; Flow 12 can be built if stakeholders want a dedicated walkthrough | P1 |
| **Flow 03 Sign in & shell** | `(app)/loading.tsx` shell loading; `(app)/error.tsx` safe error page; session-expired return to login | Explains system-level states not tied to a list | P1 |
| **Flow 07 Commercial** | Pending quotation detail with chain in progress; accepted/rejected/amended states; release reverse confirm; finance export outbox retry | Covers `commercial-03` pending screenshot and D1 lifecycle states | P1 (or Flow 15) |
| **Flow 08 Master data/admin/insight** | Service type edit form; service edit form; users add/edit form; teams manage members; reports Materials tab; notifications Delivery monitor/outbox; bulk import confirm + success result; model create/edit forms | Extends already-built screens to complete admin tasks; avoids another long flow | P1/P2 |
| **Flow 09 Android** | Proposal detail `proposal/{id}` + edit/resubmit `proposal/{id}/edit`; completion state with replacement photo attached (`mobile-34`); barcode scanner full-screen; service-centre detail/equipment list link (also Flow 11); Android dark theme sample | Closes visible route gaps in the main field journey; proposal resubmit loop connects web Return to Android | P0/P1 |
| **Flow 01 Materials** | Optional: submitted-movement view / notification to submitter after decision | Currently Flow 01 is approver-side; submitter feedback lives in Flow 02/09 notes | P2 |

---

## 8. Explicitly not current features / verify before mocking

| Item | Fact | Recommendation |
|---|---|---|
| Android Notifications / History screens | Listed in the UX brief as nice-to-have; **no `composables` route in `MainActivity.kt`** | Do not present as existing feature. Only add if product approves a route/scope; otherwise mark “future / not implemented”. |
| Android bottom navigation | A16 pending PO/Android Tech Lead decision; concept only in Flow 09 | Keep concept-only; do not add new screens relying on it. |
| Android list sorting | A17 deferred; tickets load limit=50 with no sort/search params | Do not fake sort in Flow 13/14; show existing order. |
| Web model create/edit UI | Older `CLAUDE.md` note said models lack create UI, but live code has `/admin/models` with `ModelCreateForm` and `ModelEditForm` and `ModelReviewQueue` | Verify actual fields/actions and show them in Flow 11 / Flow 08 extension; update any stale mockup copy that says create UI does not exist. |
| Material sale price field | Live `MaterialForm` has sale price + GST/HSN fields; Flow 02 already shows them | Include in Flow 10 detail/edit; no new field invention. |
| Web dashboard overview page | No `/dashboard` route exists; brief says concept only, no new route/menu | Build as Preview A clearly labelled CONCEPT. |
| Web search/sort gaps (A1–A3, A14), finance role, PDF/Excel reports | Documented product gaps, not design omissions | Keep marked as gaps in mockups; no backlog mockups until product approves. |

---

## 9. Recommended sequence & effort guide

| Order | Mockup | Type | Priority | Suggested steps |
|---|---|---|---|---|
| 1 | Flow 10 — Material master lifecycle | New web flow | P0 | 8–10 |
| 2 | Flow 11 — Equipment capture → model review → history | New cross-platform flow | P0 | 12–14 |
| 3 | Flow 13 — Android quotations & purchase orders | New Android flow | P0/P1 | 10–12 |
| 4 | Flow 09 extensions — proposal detail/resubmit, photo attached, barcode scanner | Extend existing flow | P0/P1 | +4–5 |
| 5 | Preview B — System states & feedback + dark theme | Preview library | P0/P1 | 10–12 pattern frames (not steps) |
| 6 | Flow 12 — Transfers & cycle counts end-to-end | New web flow (or extend Flow 02) | P1 | 7–9 |
| 7 | Flow 14 — Android offline sync & recovery | New Android flow | P1 | 8–10 |
| 8 | Flow 15 — Commercial lifecycle & exceptions | New web flow | P1 | 9–11 |
| 9 | Preview A — Operations overview dashboard concept | Concept preview | P1 | 1–2 screens |
| 10 | Flow 16 — Reports, audit, notifications & import results | New web flow | P1/P2 | 9–11 |
| 11 | Flow 17 — User & catalogue admin forms / Flow 08 extensions · ✅ Created (11 steps) | Extend Flow 08 | P2 | +5–7 |
| 12 | Preview C — Design system specimen · ✅ Created (10 frames) | Preview library | P2 | Component sections |

> **All 12 items in this sequence are now created.** Flows 10 (8), 11 (11), 12 (8), 13 (12), 14 (8), 15 (10), 16 (9), 17 (11); Flow 09 extended to 20 steps; Preview A (3), Preview B (6), Preview C (10). Total: 17 flows · 190 steps + 3 preview libraries · 19 frames = 209 frames.

**Suggested rationale for P0:**
- Flow 10 explains where stock/pricing truth comes from (feeds Flow 01, 02, 07, 09).
- Flow 11 explains equipment accuracy, the model review queue and equipment history — the reason model review stays individual.
- Flow 13 closes the only mobile reference screenshot with no mockup (`mobile-24-quotation-form`) and completes the field commercial loop.
- Preview B turns the A24 error/pending standard into one visible reference for stakeholders and developers.
- Flow 09 extensions close the visible “Edit & resubmit” dead end and the `mobile-34` attached-photo state.

---

## 10. How to add a new flow (short reminder)

1. Copy an existing flow folder (`flow-0N-name/`) — keep `_shared/` shared; update `index.html` title only.
2. Write `flow.js` with `window.ANITA_FLOW = { title, persona, steps: [...] }`; every step needs `screen`; titles plain text (`&` not `&amp;`); sample data only; no external requests.
3. Mark concepts/proposals clearly; reuse `U.pendingBox` and `.m-where` patterns for any approval/pending status; follow `Dev_Handoff/01_Dev_Instructions_...` error standard for error screens.
4. Add `feedback.md` (decisions table, verdict, comments), a gallery card in `index.html`, and update `README.md` counts.
5. Run `node --check` on `flow.js` and render-test all steps (no JS errors, no `undefined`, no overflow, deep links/arrows/print pass) before sharing.

---

## 11. Source screenshot index (uncovered / partial items)

| Screenshot | Current coverage | Recommended target |
|---|---|---|
| `web/inventory-04-material-detail.png` | Not in mockups | Flow 10 |
| `web/inventory-05-material-edit.png` | Not in mockups | Flow 10 |
| `web/master-05-equipment-history.png` | Not in mockups | Flow 11 |
| `web/commercial-03-quotation-detail-pending.png` | Partial (Flow 07 detail shows issued chain) | Flow 15 / Flow 07 extension |
| `web/commercial-06-finance-export-manager.png` | Partial (accounts export shown) | Flow 15 / Flow 16 |
| `web/inventory-14-cycle-count-new.png` | Partial (list/blind sheet shown) | Flow 12 / Flow 02 extension |
| `web/reports-02-materials.png` | Partial (tab visible, materials table not shown) | Flow 16 / Flow 08 extension |
| `web/master-01-models-system-admin.png` | Partial (list + review shown, create/edit forms not) | Flow 11 / Flow 08 extension |
| `web/master-06-bulk-import.png` | Partial (dry-run error shown, success path not) | Flow 16 / Flow 08 extension |
| `mobile/mobile-24-quotation-form.png` | Not in mockups | Flow 13 |
| `mobile/mobile-34-replacement-photo-attached.png` | Partial (photo preview in Add material; completion attached state not) | Flow 09 extension |
| `mobile/mobile-30-quotation-detail.png` | Shown inside paired screen | Flow 13 (dedicated phone) |
| Other mobile routes with no screenshot (service-centre detail, nameplate capture, equipment review, proposal detail/edit, quotation edit, PO form/detail) | Not in mockups | Flow 11, Flow 13, Flow 09 extension |

---

*Prepared from the mockup library and reference documents listed above. No live application code changed.*
