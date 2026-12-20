# Materials → Inventory Workflow — PO + UX Master Specification v1.1

**Owner:** Independent Product Owner + UX · **Date:** 2026-12-20 · **Status:** Engineering sign-off ready — shared specification for the per-issue pack  
**Code basis:** verified against repository `HEAD e7bd264` (static review; no application code changed)  
**Issue index / register / decisions / dependency map:** [`materials-inventory-workflow/00_Index_v1.0.md`](materials-inventory-workflow/00_Index_v1.0.md)  
**Per-issue documents:** one standalone document for each `MW-01`–`MW-20` under `materials-inventory-workflow/` (see index).

**Scope:** the end-to-end workflow from adding/updating a material master to that material being usable, stocked, transferred, valued, visible, governed and auditable in inventory. Every routine action must be completable from the dashboard UI by an authorised user with no API/CLI/DB workaround. Backend changes exist only to support that UI.

**Document map**
- This master spec: personas/devices, UX principles and usability test standard, role matrix, movement taxonomy, target journeys, screen blueprint, error/microcopy standard, consolidated UAT, migration plan and rollout.
- Issue index: severity/type rubric, issue register, resolved decisions `DEC-01`–`DEC-10`, dependency map and implementation waves.
- Issue documents: issue, platform, existing implementation, resolved expected workflow, stories/MVP slice, gaps, validation steps, measurable acceptance/usability test, migration and traceability.

**Related documents**
- Approved BRD v1.0 (unchanged): `docs/build-brds/01_Dashboard_BRD_v1.0.md` (DB-14/15/16/21/24/27, role matrix §2.3, §3.1, §5 display/BFF rules)
- Live audit: `docs/audit/dashboard-functional-audit.md` (`AUD-01`, `AUD-02`, `AUD-04`, `AUD-07`, `AUD-08`, `AUD-09`, `AUD-10`, `AUD-17`, `AUD-18`)
- PO rectification addendum: `docs/build-brds/delta/01_Dashboard_PO_Rectification_Addendum_v1.0.md`
- Interactive Materials exercises: `docs/audit/materials-menu-workflow-exercises.md`
- Domain skills: `.claude/skills/inventory-materials/SKILL.md`, `.claude/skills/dashboard-nextjs-bff/SKILL.md`, `.claude/skills/tpo-product-delivery/SKILL.md`

---

## 1. Personas, devices and input modes

| Persona | Role(s) | Primary device / input | Job to be done | Design implications |
|---|---|---|---|---|
| **Priya — Stores controller** | `inventory_user` | Tablet (landscape, 10–11") with Bluetooth barcode scanner + keyboard wedge; desktop for month-end | Receive stock, record opening stock, adjust counts, approve movements, transfer to vans/engineers | Scanner-first barcode field always focused on stock screens; scan adds line with qty 1 and selects material; keyboard-first tab order; large touch targets ≥44px; no hover-only controls; quick "Record another" and batch line entry. |
| **Ravi — Inventory manager** | `inventory_user` / `system_admin` | Desktop 1366px+; keyboard-heavy | Review pending approvals, override negative stock with reason, chase stale approvals, manage holds/transfers | Dense but readable tables; keyboard shortcuts for approve/reject with confirmation; server-count pending badge; projected-stock card before decision; audit visibility. |
| **Meera — Master data admin** | `master_data_admin` | Desktop | Maintain material master, pricing/GST/chargeability, cost, minimum levels, default locations, bulk import | Grouped forms with inline validation; Indian currency/GST formatting; explicit chargeable/cost fields; dry-run import preview; role-aware price editing. |
| **Arjun — Field engineer** | `field_visitor` | Android app + occasional mobile dashboard | Scan part by barcode, propose used/replaced/returned/damaged on ticket, see own kit availability without price | Scan-first barcode lookup; no commercial price/GST; own-location availability; clear error if inactive/not available; proposal receipt confirmation. |
| **Kavita — Reporting manager** | `reporting_manager` | Desktop | Read stock/pricing reports and exports; no stock mutation | Price visible where role permits (`PRICE_ROLES`), read-only inventory/report views; no write buttons; no dead nav links to mutation-only screens. |
| **Admin — System/admin** | `system_admin` | Desktop | Configure users/locations, resolve exceptions, audit, drift repair, escalation | Full admin controls with consequence confirmations; audit and drift tools; no silent overrides of stock integrity. |

**Device / input requirements**
- **Scanner-first:** barcode input accepts keyboard-wedge scans without a mouse; scan into material picker focuses result, announces match/error via `role="status"`/`role="alert"`, and allows rapid repeated scanning for multi-line entry.
- **Keyboard-first:** all stock/decision/import forms are fully keyboard operable with visible focus; Enter submits/confirms only when safe; Escape cancels dialogs.
- **Touch/tablet:** minimum 44×44px targets; sticky primary action on forms; tables scroll horizontally without page overflow; no information conveyed by hover or colour alone (icon + text).
- **Desktop dense:** tables support pagination/load-more, keyboard row focus, column alignment and sticky headers; currency uses Indian digit grouping (`en-IN`, e.g. `₹1,23,456.78`).
- **Mobile web:** read-only stock/pending views usable on 375px width; stock entry optimised for tablet/desktop, not phone.

---

## 2. UX principles (`UX-01`–`UX-08`) and measurable acceptance

### 2.1 Principles (shared definitions — issue docs list only the ones that apply)

| ID | Principle | What it means in this workflow |
|---|---|---|
| UX-01 | **One obvious next step** | After saving, the UI states what happened and offers the next relevant action (“Record opening stock”, “View in inventory”, “Add another”). No dead-end success banners. |
| UX-02 | **Never show a control that cannot work** | Menus, buttons and links render only for roles/states where the action succeeds; disabled controls explain why. |
| UX-03 | **Plain language first, code second** | Errors explain what is wrong, why, and the fix; backend codes map to actionable messages with field/link highlighted. |
| UX-04 | **Show state before asking for action** | Decision/detail screens show current stock, pending quantity, holds, last movement and projected result before confirmation. |
| UX-05 | **Guide data entry; don’t test memory** | Searchable pickers for material/location/user/warehouse; money/GST formatted for humans while stored in paise/basis points; inline hints and examples; scanner support. |
| UX-06 | **Self-explanatory empty and blocked states** | Empty stock shows a zero line with a “Record opening stock” action, never an invisible material. Blocked actions name the prerequisite and link to it. |
| UX-07 | **Role-aware, scoped views** | Each role sees only actions/data its matrix allows; record scope enforced server-side as well as hidden in UI. |
| UX-08 | **Confirm irreversible/consequential actions** | Approvals, overrides, deactivations, unit/serialised changes and image removal use a confirmation summary of consequences; feedback announced accessibly (`role="status"`/`role="alert"`). |

### 2.2 Shared interaction rules

- **Idempotency and double-submit:** every mutating form/action generates a client idempotency key (UUID) per form session; submit button disables while request is in flight; retries reuse the same key; success/error clears only on completion. Backend claim-first idempotency protects replays (existing defect #7/#20 pattern). Applies to stock entry, decisions, holds, locations, material save and import confirm.
- **Stale preview protection:** projected-stock preview is labelled “as of <time>” with a Refresh action; server re-computes stock/locks under row lock on submit. If stock changed since preview, server returns `STOCK_CHANGED` with new figures and UI requires re-confirm; never post against stale numbers.
- **Formatting:** store paise (`unit_price_minor`, `cost_price_minor`) and basis points (`gst_rate_bp`); display INR with Indian grouping via `Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" })`; display GST as percentage (e.g. `18%`); inputs accept decimal ₹ and %, convert without silent rounding and show exact value after save.
- **Required-field and error summary:** field-level inline error + top summary alert; focus first invalid field; preserve entered data; no success banner unless transaction committed.
- **Pagination:** all inventory/audit lists paginate (cursor or page size 50/100/200) and expose total/count where a count endpoint exists; never silently cap at 100/200.
- **Accessibility:** WCAG 2.1 AA target; labels programmatically associated; status not by colour alone; dialogs trap focus and restore it; table headers scoped.

### 2.3 Outcomes that must not be subjective

Replace “seamless”/“self-explanatory” with these observable criteria:
- A first-time authorised user can complete the primary task without assistance (no API/CLI/DB, no help desk call).
- The UI always names the next action and the reason an action is blocked.
- Every error includes what happened, why, and a clickable recovery action.
- The user can see the consequence of a consequential action before confirming.

### 2.4 Task-based usability test protocol

Run with 5 participants per persona group (Stores controller, Inventory manager, Master data admin; field engineer for barcode lookup) on the target device/input (tablet + scanner where applicable):
- **Pass thresholds:** ≥4/5 complete each primary task without moderator help; zero critical errors (wrong movement type posted, wrong location, self-approval, price leak to unauthorised role); median time and clicks within budgets below; post-task confidence ≥4/5; System Usability Scale ≥80.
- **Core task budgets (median):**
  - Create material with price/GST/chargeable/cost/min level/default location → ≤120s, ≤12 interactions.
  - Record opening stock for a material from Inventory (scanner or search) → ≤90s, ≤8 interactions after first use.
  - Find and approve a pending movement with stock-impact review → ≤60s, ≤6 interactions.
  - Override negative stock with reason → ≤90s, ≤8 interactions, including confirmation.
  - Edit material price as authorised role → ≤45s, ≤6 interactions; same task as `inventory_user` shows read-only price and explains why.
  - Transfer stock between two locations (dispatch + receive) → ≤120s, ≤10 interactions.
- **Accessibility check:** keyboard-only run of stock entry and decision tasks; axe clean on changed screens; screen-reader announcement of success/error banners.

---

## 3. Target role & permission matrix

`INVENTORY_ROLES` = `inventory_user`, `master_data_admin`, `system_admin`. `PRICE_ROLES` = `reporting_manager`, `master_data_admin`, `system_admin`, `inventory_user`. `OVERRIDE_ROLES` = `inventory_user`, `system_admin`. `MASTER_DATA_ROLES` = `master_data_admin`, `system_admin`.

| Capability | inventory_user | master_data_admin | system_admin | reporting_manager | field_visitor / website_admin |
|---|---|---|---|---|---|
| View Materials menu & list (`/inventory/materials`) | Yes | Yes | Yes | No (hidden) | No (hidden) |
| Create/edit stock fields (name, category, part/barcode, min levels, default location, serialised, image) | Yes | Yes | Yes | No | No |
| Edit commercial fields (sale price, cost price, chargeable, GST, HSN/SAC) | **Read-only** (DEC-02) | Yes | Yes | No | No |
| View material price/GST/cost | Yes (price/GST per `PRICE_ROLES`; cost per policy below) | Yes | Yes | Price/GST yes (read-only reports) | **No** (masked everywhere incl. list API) |
| View `cost_price_minor` / valuation | No (cost restricted to master_data/system admin; recommend `COST_ROLES`) | Yes | Yes | No (unless finance policy extends) | No |
| View materials & availability (field use) | Yes | Yes | Yes | Yes (read-only) | Yes (own engineer location only, no price/cost) |
| Create stock location / toggle active | Yes | Yes | Yes | No | No |
| Record opening stock (direct-post, reason required) | Yes | No (unless also inventory role) | Yes | No | No |
| Propose adjustment; approve/ reject adjustment (second person) | Yes; cannot approve own | Yes; cannot approve own | Yes; cannot approve own | No | No |
| Record supplier receipt/GRN (`received`) | Yes | No (unless inventory role) | Yes | No | No |
| Dispatch/receive transfer (`transfer`) | Yes | No (unless inventory role) | Yes | No | No |
| Propose ticket consumption (`used`/`replaced`/`returned`/`damaged`) | Ticket-permitted actors | n/a | n/a | n/a | Field engineer/visitor within own ticket scope |
| Approve/reject material movement | Yes | Yes | Yes | No | No |
| Negative-stock override (reason 10–500 chars) | Yes | No | Yes | No | No |
| Self-approve own proposal | **No** (`SELF_APPROVAL_FORBIDDEN`) | **No** | **No** | n/a | n/a |
| Create/release hold | Yes | Yes | Yes | No | No |
| Deactivate material (with guards) | Yes | Yes | Yes | No | No |
| View audit/history | Own permitted entity history (if matrix) | Materials/stock history | Full `/audit` | Read reports only | No |
| Drift check / repair | View status? No | No | Yes (repair admin-only) | No | No |
| Bulk import | No | Yes (business approver) | Yes | No | No |

**Role rectification rules**
- Backend `require_inventory_or_service` and dashboard page/action gates must agree; `inventory_user` can access Materials (`DEC-02`).
- Field-level permission enforcement: `inventory_user` cannot mutate commercial fields via crafted request (backend rejects restricted field changes for non-`MASTER_DATA_ROLES`).
- Service/workload callers must not bypass role/record scope for interactive users (`MW-13`, `WF-01`).
- `reporting_manager` has price visibility per `PRICE_ROLES` but no Inventory mutation UI; price is seen only in permitted read/report contexts (`MW-05`). This deliberate split is documented so RM is not shown dead links.
- Cost/valuation price (`cost_price_minor`) is restricted to `master_data_admin`/`system_admin` (`COST_ROLES`); no `reporting_manager`/field/`inventory_user` display.

---

## 4. Movement taxonomy and posting rules (DEC-01 / DEC-04)

| UI movement | Ledger type(s) | Direction / condition | Context / reference | Customer billable release gate? | Posting / approval rule (MVP) |
|---|---|---|---|---|---|
| **Opening stock** | `opening` (new enum) | Increase; condition new/used | Material + location; allowed only when no approved non-opening ledger movement for that material/location | **Never** | Direct-post by `inventory_user`/`system_admin`; reason 10–500 chars mandatory; audit. |
| **Supplier receipt / GRN** | `received` (new enum) | Increase; new (used only if explicit policy extends) | Required `supplier_name` + (`grn_reference` or `invoice_reference`); optional invoice date/cost snapshot | **Never** | Direct-post by `inventory_user`/`system_admin`; reference required; audit (`MW-18`). |
| **Field / van return** | `returned` (existing) | Increase; new/used | Ticket/centre or engineer location; for priced part link original release/issue transaction when present | **Never** | Proposed by field actor → approved by inventory role. |
| **Consumption — used** | `used` (existing) | Decrease; used | Ticket/centre; serial required for serialised | **Yes, only if** `chargeable` and `billable_to_customer` and ticket context; requires approved `PartsRelease`/legacy release covering ticket+material | Field proposes → inventory role approves; negative projection override rules apply (`MW-07`). |
| **Replacement** | `replaced` (existing) | Decrease; used (may pair with used) | Ticket/centre | **Yes, only if** chargeable + billable_to_customer + ticket context | As `used`. |
| **Damaged** | `damaged` (existing) | Decrease; used | Ticket/centre or stock location | **Never** (store loss, not customer charge) | Field/inventory proposes → inventory role approves; override if negative. |
| **Adjustment** | `adjustment` (existing) | Increase or decrease; derived condition or explicit | Stock location; cycle count or correction | **Never** | Always propose → second-person approve (`DEC-01`); reason mandatory (decrease 10–500 chars; increase recommended/required for count variance); audit. |
| **Transfer** | `transfer_out` + `transfer_in` (new enum pair; UI kind `transfer`) | Paired: source decrease, destination increase; condition preserved | Source/destination active locations; `transfer_group_id`; in-transit between dispatch and receive | **Never** | Dispatch/receive by `inventory_user`/`system_admin`; same person may dispatch/receive with confirmation, audit records both; cancellation before receipt returns to source; serialised tracked (`MW-19`). |

**Ledger integrity rules**
- No movement can silently change its type between proposal and approval; ticket-consumption transactions carry ticket/centre context.
- Existing `returned` rows remain valid as field returns; new `opening`/`received`/`transfer` types are separate enum values and reports must distinguish them.
- Positive adjustments and receipts are distinct: an adjustment corrects count/valuation; a receipt records purchased/received stock from a supplier.
- Returns/receipts/transfers never require a customer quotation/PO release; only billable ticket consumption does.
- Negative `on_hand` is only allowed through audited override (`MW-07`); holds cannot exceed `available`; negative balances are flagged and must be cleared by receipt/adjustment before period close.
- `available = max(0, on_hand - pending_outgoing - held)`; pending incoming does not count as available; holds reserve available only.

---

## 5. Target end-to-end journeys (UI-first)

### J1 — Create a material and make it stock-ready
1. Materials list (`/inventory/materials`) → primary **“Add material”** opens guided form (`S2`).
2. Sections: **Identity** (code, name, unit, category, part/barcode with duplicate hints); **Pricing & tax** (chargeable checkbox, sale price ₹, cost price ₹ [commercial roles only], GST %, HSN/SAC; read-only/disabled for `inventory_user` commercial fields); **Stock rules** (minimum level + optional per-location minimums, serialised, default location picker with Manage locations link); **Description & image** (preview, replace/remove confirmation).
3. Inline validation on blur/submit; duplicate code/barcode/part number errors attach to field with link to conflicting material; price/GST converted to paise/bp with exact display; Indian digit grouping.
4. Save → success panel: **“Material created”** with summary and next-step actions: **“Record opening stock”** (primary), **“View in inventory”**, **“Add another”**.
5. If no default location, non-blocking callout: “No default location — stock movements will be Unassigned unless you set one” with **Set default location**.
6. Material appears immediately in list with stock summary (“No stock recorded”) and in Inventory availability as a zero-stock line via read-side left join (`S1`, `S4`).

### J2 — Record opening stock / adjustment (no ticket required)
1. Entry points: Inventory primary **“Record stock movement”**; Materials row **“Record stock”**; Material detail **“Adjust stock”**; empty-stock CTA **“Record opening stock”** (`S5`).
2. **MVP (MW-01):** step 1 choose material (searchable or scanner; inactive excluded), movement kind **Opening stock** or **Adjustment increase/decrease**; for opening stock location picker (active only; default preselected; Manage locations link); quantity with material unit; condition if applicable; reason 10–500 chars with presets; impact preview card showing current on-hand/proposed/held/available → projected on-hand; submit.
3. **Adjustment** posts as proposed and routes to a second approver; success banner says “Adjustment submitted for approval” with link to movement. **Opening stock** posts immediately with confirmation summary and audit; success banner shows new balance and links View in inventory / Record another.
4. **Deferred stories:** supplier receipts/GRN (`MW-18`), transfers (`MW-19`), cycle counts (`MW-20`), evidence/slip attachment and serial bulk entry (post-MVP in MW-01 stories 4–5).
5. Double-submit/idempotency as §2.2; stale preview triggers `STOCK_CHANGED` re-confirm.

### J3 — Field consumption → inventory approval (with override path)
1. Field/engineer adds material on ticket → status **Proposed** (movement type used/replaced/damaged/returned); inventory approvers see pending badge (server count) and notification routed to approver set (`MW-10`).
2. Approver opens movement detail (`S6`): material, location, quantity, condition, ticket/centre, evidence, current stock and **projected after approval**; if customer-billable chargeable consumption and no release, the proposal is blocked earlier with clear link (MW-02); approve optional note, reject mandatory reason (10–500 chars, MW-17); cannot approve own proposal (self-approval forbidden; self-reject allowed as withdrawal with reason).
3. If projected stock would be negative: clear warning showing deficit; authorised roles see **Override negative stock** checkbox + mandatory reason 10–500 chars + confirmation; non-authorised roles see resolution links (**Record opening stock**, **Reduce quantity**, **Reject with reason**). Server re-checks projection under lock on submit.
4. On approve, balances/availability update atomically; submitter gets approved/rejected notice; audit records actor, reason, before/after, projected_before when override.

### J4 — Edit or deactivate a material safely
1. Materials list → **Edit** opens guided form with immutable code and stock summary header (on-hand total, pending proposals, active holds, last movement).
2. Default location change shows consequence note: “Only movements without an explicit location move to the new default; existing located stock stays.” Save recomputes projection in same transaction.
3. Guards (`MW-09`, DEC-05): unit change blocked once any stock/ledger exists (`MATERIAL_UNIT_LOCKED`); serialised blocked while stock/ledger/holds/pending exist; deactivate blocked while on-hand ≠ 0 / active holds / proposed transactions, with blocking list + links; deactivate empty material shows confirmation of consequences (hidden from pickers/barcode, history preserved, reactivation possible).
4. Save shows success with audit reference; inactive material shows “Inactive — not selectable for new movements”; approvals for inactive material blocked (`MATERIAL_INACTIVE`) while reject remains allowed.

### J5 — Bulk materials + opening-stock import (Wave 1/golive, MW-12)
1. `/admin/import` (master_data_admin/system_admin): choose dataset (**Materials & prices**, **Opening stock**), download CSV template, choose mode (`create_only`/`upsert` for materials), upload UTF-8 CSV ≤5 MB/5,000 rows.
2. Dry-run validates every row (required fields, duplicates, price/GST bounds, location existence, chargeable/cost rules, opening-stock eligibility) and shows row-level errors with line numbers + downloadable error CSV; confirm disabled when any error exists because apply is **all-or-nothing**.
3. Confirm → synchronous transaction for ≤1,000 rows; async job with status endpoint/polling for larger files; result report shows counts and links to Materials/Inventory; audit `import.completed`; batch idempotency replays previous result on retry.
4. Opening stock creates direct-post `opening` movements with reason “Opening stock import”; rejected if material has approved non-opening ledger movement or pending transactions (`OPENING_STOCK_ALREADY_POSTED`). No automatic undo; reversal via adjustment/transfer with audit.

### J6 — Approver notification and pending work
1. On proposal, backend enqueues per-recipient notifications for active decision-role users excluding submitter; override-required proposals route only to `OVERRIDE_ROLES` excluding submitter; fallback active `system_admin` excluding submitter.
2. Dashboard nav **Inventory** shows pending count badge from `GET /v1/inventory/pending-summary` for authorised roles; `/inventory` header shows count and oldest age.
3. Reminder after 4 business hours; escalation to `system_admin` after 24 hours; dedupe per `(transaction_id, recipient_user_id, event)`. Submitter gets submission receipt/toast, not an approval request. Full inbox/read-state/delivery monitor is deferred to `MW-16`.

---

## 6. Screen blueprint (`S1`–`S13`)

| Screen | Route | Purpose / key elements |
|---|---|---|
| **S1 Materials list** | `/inventory/materials` (308 redirect from `/admin/materials`) | Gate `INVENTORY_ROLES`. Header: active/total count, **Add material**, link Inventory, low-stock/no-stock filter chips (MW-08). Search code/name/barcode/part number (scanner supported). Filters status/category. Table/cards: thumbnail, name, code, part number, category, sale price ₹ & GST% (if `price_visible`; cost only `COST_ROLES`), stock summary per location (on-hand/available, status pill Out of stock/Below minimum/In stock; “No stock recorded” zero line), min level, active pill. Row actions Edit, Record stock, Deactivate/Reactivate (guard-confirmation), image menu. Pagination beyond 200 with server search. |
| **S2 Material create/edit** | `/inventory/materials/new`, `/inventory/materials/[id]/edit` | Grouped sections Identity / Pricing & tax (chargeable checkbox, sale price ₹, cost ₹ [restricted], GST %, HSN/SAC; commercial fields read-only for `inventory_user`) / Stock rules (min level, per-location minimums, serialised, default location picker + Manage locations link) / Description & image (preview, replace/remove confirm). Inline validation, duplicate links, stock summary on edit, immutable code; success panel with next steps. |
| **S3 Material detail** | `/inventory/materials/[id]` | Identity, pricing/cost (role-aware), stock-by-location table (on_hand/proposed/held/available/status/min), open pending movements/holds with links, recent ledger, **History** tab (`MW-11`), primary actions **Record stock**, **Edit**, **Deactivate** (guarded). |
| **S4 Inventory overview** | `/inventory` | Gate `INVENTORY_ROLES`. Header links Locations, Holds, Transfers, Receipts (when shipped). Cards: Pending approvals (server count/oldest age), Below minimum count. Primary **Record stock movement**. Pending approvals table (paginated, row age highlight). Stock on hand/availability table with zero-stock rows via left join, status pills, location/type filters, pagination. Ledger filters (type incl. new types, location, centre, date range, cursor preserved). |
| **S5 Stock movement form** | `/inventory/new` | Material search/scan picker (active only), movement type options (Opening stock, Adjustment increase/decrease in MVP; supplier receipt/transfer/more in later waves), location picker (active only, default preselected, Manage locations link), quantity + unit, condition, serials (when serialised, post-MVP), reason presets + 10–500 chars, evidence upload post-MVP, **Impact preview** (current → projected, as-of time/refresh), release requirement info where relevant, submit disabled while pending, idempotency key. Success vs submitted-for-approval panels with next actions. |
| **S6 Movement detail & decision** | `/inventory/[id]` | Movement facts, ticket/centre link, evidence preview, submitter/time/status. **Stock impact card** (on_hand/proposed/held/available/projected; red warning if negative; server re-check). Decision form: Approve (optional note ≤2000), Reject (mandatory reason 10–500), **Override negative stock** section for `OVERRIDE_ROLES` only when negative (checkbox + reason 10–500 + confirmation + notify recipient), resolution links for others. Self-approval blocked with explanation. Accessible success/error banners; refresh on `STOCK_CHANGED`/already decided. |
| **S7 Locations** | `/inventory/locations` | Location master list + availability view filters (`new_for_replacement`, `used_collected`), create/edit with searchable user/warehouse pickers (not raw UUIDs), kind/active, pagination; empty state explaining locations are needed before stock entry. |
| **S8 Holds** | `/inventory/holds` | Holds list with status/expiry; create hold form (material/location pickers, quantity, source type, expiry hint/default); validation messages; release with optional reason; link to material stock. |
| **S9 Transfers** | `/inventory/transfers` (new, MW-19) | Transfer list with status (draft/dispatched/received/cancelled), source/destination, in-transit qty; new transfer wizard source → destination → lines (scanner/keyboard) → dispatch; receive confirmation at destination; cancel before receipt; audit link. |
| **S10 Receipts / GRN** | `/inventory/receipts` (new, MW-18) | Supplier receipt list and entry form: material picker, qty, location, supplier/GRN/invoice reference, cost snapshot optional, reason, submit direct-post; success with balance and “Record another” for rapid entry. |
| **S11 Notifications** | `/notifications` (deferred MW-16); nav badge live via MW-10 | Approver pending list/inbox with age, link to movement; per-user read/dismiss; submitter acknowledgements; outbox failure monitor. Until delivered, badge + `/inventory` pending table are the live signal. |
| **S12 Audit & history / import** | `/audit` (MW-14); `/admin/import` (MW-12) | Audit: filters actor/entity/action/date/entity_id, cursor pagination, human-readable before/after (price/cost masked per role), safe CSV export; role-gated. Import: dataset picker, template download, dry-run preview/errors, all-or-nothing confirm, job status, result report; role-gated `master_data_admin`/`system_admin`. |
| **S13 Cycle counts** | `/inventory/cycle-counts` (MW-20, roadmap) | Count session list and scanner-first count sheet: location/scope picker, blind count default, counted/uncounted lines, autosave, variance review, submit creates proposed adjustments for second-person approval; closed sessions immutable; role-gated `INVENTORY_ROLES`. |

**Wireframe notes:** each form uses a single-column on tablet/mobile and two-column grouped sections on desktop; sticky action bar on desktop forms; tables collapse to summary cards below 768px; diagrams/ASCII wireframes live with the screen blueprint in Figma/design link when available (not yet produced; acceptance is behavioural per §2.4).

---

## 7. Error & microcopy standard

| Backend code | Target UI message | Recovery action |
|---|---|---|
| `MATERIAL_ALREADY_EXISTS` | “Code MAT-EX-001 is already used by **X-ray fuse**. Codes must be unique.” | Link to existing material; keep form data. |
| `BARCODE_DUPLICATE` | “This barcode is already assigned to **X-ray fuse (MAT-DEMO-001)**.” | Link to material; clear barcode field. |
| `PART_NUMBER_DUPLICATE` | “Part number PN-001 is already used by **X-ray fuse**.” | Link; edit field. |
| `LOCATION_INACTIVE` | “**Central store** is inactive. Choose an active location or reactivate it.” | Location picker + Manage locations link. |
| `LOCATION_ID_REQUIRED` | “Choose a stock location from the list. Free-text locations are no longer accepted.” | Location picker; Manage locations. |
| `MATERIAL_UNIT_LOCKED` | “Unit cannot change because stock or ledger history exists for this material. Create a new material if the unit is different.” | Cancel; help link. |
| `MATERIAL_SERIALISED_LOCKED` | “Serial tracking cannot change while stock, holds or pending movements exist.” | Resolve items then retry. |
| `MATERIAL_HAS_STOCK` / `MATERIAL_HAS_HOLDS` / `MATERIAL_HAS_PENDING_TXNS` | “Cannot deactivate: **2 pcs on hand at Central store** / **1 active hold** / **1 pending movement**. Resolve these first.” | Links to blocking items. |
| `MATERIAL_INACTIVE` | “This material is inactive and cannot be approved for new stock movements. Reject the movement or reactivate the material.” | Reactivate link; Reject with reason. |
| `NEGATIVE_STOCK_BLOCKED` | “Approving would take **X-ray fuse** to **−2 pcs** at **Central store** (on hand 3, movement −5). Record opening stock, reduce quantity, or override with a reason.” | Record opening stock / Adjust quantity / Override (role-gated). |
| `COMMERCIAL_RELEASE_REQUIRED` | “**X-ray fuse** is chargeable (₹150). Customer-billable consumption needs an approved quotation/PO release for this ticket. Receipts, returns, damaged stock, adjustments and transfers don’t.” | Link to quotation/parts release or change movement context. |
| `HOLD_EXCEEDS_AVAILABLE` | “Only **3 pcs** of **X-ray fuse** are available at **Central store** (on hand 5, proposed 2, held 0). Reduce the hold quantity or record opening stock.” | Adjust qty / Record opening stock. |
| `INVENTORY_TXN_ALREADY_DECIDED` | “This movement was already **approved** by **Name** at **time**. Refresh to see the latest state.” | Refresh link. |
| `SELF_APPROVAL_FORBIDDEN` | “You submitted this movement, so a different inventory approver must approve it. You can withdraw it with a reason.” | Withdraw/Reject; request another approver. |
| `REJECT_REASON_REQUIRED` | “Add a reason for rejecting (10–500 characters) so the submitter and audit record know why.” | Focus reason field. |
| `STOCK_CHANGED` | “Stock changed since this preview was shown. Review the updated figures before submitting.” | Refresh impact preview and re-confirm. |
| `OPENING_STOCK_ALREADY_POSTED` | “Opening stock can only be recorded before the first stock movement. Use Adjustment or Supplier receipt for **X-ray fuse**.” | Open Adjustment/Receipt form. |
| `TRANSFER_SOURCE_INSUFFICIENT` | “Only **3 pcs** available at **Central store**. Reduce transfer quantity or record opening stock.” | Adjust quantity. |
| `FORBIDDEN` (role) | “Your role (**X**) can’t approve negative-stock overrides. Ask an **inventory controller** or **system admin**.” | Request role; hide control for non-role. |
| `MATERIAL_IMAGE_TOO_LARGE` / type | “Image must be JPEG, PNG or WebP and 5 MB or smaller (yours is 6.2 MB).” | Replace file hint. |
| Import row error e.g. `IMPORT_ROW_INVALID` | “Row 14: GST must be 0–100%; price must be ≥ 0; location ‘West Store’ not found.” | Download error CSV; fix; re-upload. |

All validation errors: field-level inline + summary alert; focus first invalid field; preserve entered data; never show success banner unless committed.

---

## 8. Consolidated validation / UAT matrix

| Area | Test | Role(s) | Expected result |
|---|---|---|---|
| Access | Role × route matrix for Materials/Inventory/Locations/Holds/Transfers/Receipts/Audit/Import | all 6 roles | Only permitted routes/actions visible; no dead nav links; API matches UI; route redirects `/admin/materials` → `/inventory/materials`. |
| Access | Service/BFF authorization for materials/tickets/commercial/reports/exports/downloads | all roles via BFF/workload | Actor resolved from headers/token; denied where user lacks role; record scope preserved; no service-global leak. |
| Access | Field-level pricing edits: `inventory_user` PATCH price/GST/cost | inventory_user vs master_data_admin | inventory_user read-only (403/field stripped); MDA/admin succeeds; audit records. |
| Pricing | Price/GST/cost visibility across list/detail/barcode/availability/transactions/holds/ticket lines/quotes/audit | field, website, inventory, MDA, RM, admin | Masked for non-price roles everywhere; visible for price roles; cost only `COST_ROLES`; `price_visible` consistent. |
| Master create/update | Full material with chargeable flag, sale price ₹1234.56, cost ₹800, GST 18%, min level 5, per-location minimum, default location, image | inventory_user (stock fields only), MDA/admin | Saved; payload uses paise/bp; display uses Indian grouping `₹1,234.56`, `18%`; success next-step panel. |
| Master validation | Duplicate code/barcode/part; invalid price/GST/min; non-numeric/3 decimals; chargeable=false with price? | authorised | Field-level plain-language errors; no partial create; no success banner; chargeable flag explicit, price 0 allowed only when not chargeable or explicitly free with reason? (see MW-04). |
| Lifetime guards | Unit change with stock; serialised with stock; deactivate with stock/hold/pending; inactive approval; default location change; free-text location | all relevant roles + crafted API | Blocked with named blocking items and links; no ledger/unit mismatch; inactive approval returns `MATERIAL_INACTIVE`, reject allowed; default-location recompute correct; free-text rejected. |
| Zero stock | New active material with no transactions | inventory roles | Left-join zero row in availability/Inventory/Detail with **Record opening stock** CTA; no duplicate rows after first movement; pagination/index performance acceptable. |
| Stock entry | Opening stock direct-post; opening blocked after first movement; adjustment propose→second-person approve; reason validation; idempotency/double-submit; stale preview | inventory_user, system_admin, MDA (adjustment approval) | Opening posts once with reason+audit; adjustments require different approver; replay same key returns same result; stale preview re-confirms; balances/availability update atomically. |
| Release gate | Priced/chargeable material receipts, returns, damaged, adjustment, transfer vs billable used/replaced | field/inventory | Non-billable movements succeed without release; billable consumption requires covered release; returns link original release when present; damaged/shrinkage never gated. |
| Supplier receipt/GRN | Direct-post received movement with reference; rapid scanner entry | inventory roles | `received` ledger type distinct from `returned`; balance updates; audit; reports distinguish receipts vs returns. |
| Transfers | Dispatch source → in-transit → receive destination; cancel before receipt; insufficient source; serialised item | inventory roles | Source reduced at dispatch, destination increased only on receive; in-transit visible; cancel restores; insufficient blocked; audit both steps. |
| Decision | Approve optional note; reject mandatory reason 10–500; self-approval blocked; self-reject/withdraw allowed; override role gating; projected negative warning; recheck on submit; negative balance policy | inventory_user, MDA, system_admin, other roles | Reject reason server-enforced; self-approval forbidden; override only `OVERRIDE_ROLES`; blocked state offers resolution; concurrent change re-checks; audit includes override reason/projected_before; notifications correct. |
| Low stock | Per-location min with fallback; boundary `<`; out of stock; null min; pending incoming; reorder qty; alert dedupe/re-arm; filters/count; accessibility | inventory roles | Status labels correct per DEC-03; threshold crossing flips status; alert once per threshold cycle; text+icon not colour only. |
| Notifications | Proposal → recipients exclude submitter; override proposal routes override roles; badge count endpoint; reminder 4h/escalation 24h; dedupe; submitter receipt | field, inventory roles, admin | Recipients correct; badge count accurate beyond 100 items; notifications dedupe; escalation/fallback works; submitter not asked to approve own proposal. |
| Bulk import | Materials create/upsert dry-run/errors; opening stock eligibility; all-or-nothing rollback; idempotent replay; async status; CSV injection safety | MDA/admin | Errors show row/line and downloadable CSV; any error blocks apply (no partial); valid import atomic; opening stock only before other movements; replay returns same result. |
| Audit | Material/movement history; global `/audit` filters/export; price/cost masking; append-only; retention; CSV formula escaping; drift status/repair | admin, MDA, RM, others | History explainable in ≤2 clicks; unauthorised denied; masked values for non-price roles; export escapes formulas and sets headers; repair admin-only with audit. |
| UX/A11y | Task-based usability test (5 participants/persona group), keyboard-only, scanner-only, axe, tablet/desktop/mobile overflow | all personas | Meets §2.4 thresholds; errors announced; no critical usability errors; formatting en-IN consistent. |

---

## 9. Migration and rollout plan (existing data)

1. **Pre-migration inventory report (read-only script, no writes):**
   - Count materials active with `default_location_id IS NULL` / legacy `default_stock_location` text only.
   - Count materials with `unit_price_minor > 0` / `gst_rate_bp` and no `chargeable` flag; list for data owner to set `chargeable` explicitly.
   - Count active materials with approved stock but missing `default_location_id`; count pending proposals/holds by material.
   - Count materials already inactive with on-hand stock or proposed transactions (legacy violations).
   - Count materials with `minimum_level` set (for per-location threshold backfill decision).
2. **Backfill defaults:**
   - Legacy `default_stock_location` free-text values matched to existing `stock_locations` by code/name (case-insensitive) → set `default_location_id`; unmatched strings reported to Master Data Admin, no auto-create locations.
   - Materials with no default location remain allowed; read model shows `Unassigned` zero line; UI prompts Set default location. No zero rows are written.
   - Chargeability backfill: materials with `unit_price_minor > 0` → `chargeable = true` default (owner reviews report); materials with price 0 → `chargeable = false` unless owner marks otherwise. New `cost_price_minor` nullable/default null; UI treats null as “not set” (not ₹0) and valuation reports exclude until set.
3. **Lifecycle guard rollout (MW-09):**
   - Guards activate with a dated migration; pre-existing violations are grandfathered read-only but cannot worsen: inactive-with-stock cannot be reactivated until stock/holds/pending are resolved; unit/serialised changes are blocked immediately (no legacy exception).
   - Existing pending proposals remain decidable by another approver; if material is legacy inactive, approve is blocked (`MATERIAL_INACTIVE`) and reject with mandatory reason remains allowed; ops runbook lists these for resolution before period close.
   - Default-location change recomputes projection once per change; run `rebuild-inventory-balances --check` before and after migration.
4. **Opening stock & import:**
   - Existing materials with no ledger movements are eligible for opening stock (manual MW-01 or import MW-12); materials with any approved non-opening movement are not eligible (`OPENING_STOCK_ALREADY_POSTED`)—use adjustment/receipt.
   - Go-live data load plan: if >50 materials or >100 opening-stock rows, MW-12 must run before go-live with Delivery Manager owner; dry-run/error fixing/confirm/audit.
5. **Movement enum migration:**
   - Add enum values `opening`, `received`, `transfer_out`, `transfer_in` without rewriting existing `returned` rows; reports/labels classify old `returned` as field return. Transfers add `transfer_group_id`/status fields via migration; existing ledger untouched.
6. **Rollback/repair:** no destructive data rewrite; drift check compares `inventory_balances` to ledger after migration; repair only via rebuild CLI/admin tool with audit. No automatic undo for imports.

---

## 10. Wave plan and links

Implementation waves, dependency map, severity/type rubric, issue register and all resolved decisions (`DEC-01`–`DEC-10`) are in [`materials-inventory-workflow/00_Index_v1.0.md`](materials-inventory-workflow/00_Index_v1.0.md). Each `MW-*` document is the build contract for its issue; where this master spec and an issue document differ on a shared rule, the resolved decision in the index and this master spec govern, and the issue document must be updated before build.
