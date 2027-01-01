# Clickable UX mockups — Operations Console & Android field app

Static, offline, clickable mockups for stakeholder approval. **Design mockups only** —
no live app code, API, database, permissions or validation rules are changed.
All names, centres, tickets, materials and numbers are **SAMPLE DATA**.

## Open

- **Easiest:** double-click `index.html` in this folder — opens in any modern browser,
  no install, no internet, no build.
- **Local server (optional):** from this `mockups/` folder run
  `python -m http.server 8090`, then open <http://localhost:8090>.
- **Share remotely:** zip the whole `mockups/` folder (keep `_shared/` with the flow
  folders), or use **Print / Save PDF** inside each flow.

## Flows available (17 flows · 190 steps + 3 preview libraries · 19 frames)

| Flow | File | Steps | Main persona |
|---|---|---|---|
| Flow 01 — Materials: review & approve material movements | `flow-01-materials-approval/index.html` | 15 | Priya Nair — Inventory user |
| Flow 02 — Inventory: stock overview & operations | `flow-02-inventory-operations/index.html` | 16 | Priya Nair — Inventory user |
| Flow 03 — Sign in, access & app shell | `flow-03-sign-in-access-shell/index.html` | 10 | Arjun Deshmukh — Reporting manager |
| Flow 04 — Centre approval: proposals queue & decisions | `flow-04-centre-approval/index.html` | 12 | Arjun Deshmukh — Reporting manager |
| Flow 05 — Centre directory: find, verify & propose correction | `flow-05-centre-directory/index.html` | 7 | Meera Iyer — Master data admin |
| Flow 06 — Service tickets: queue, detail & completion | `flow-06-service-tickets/index.html` | 11 | Arjun Deshmukh — Reporting manager |
| Flow 07 — Commercial: approvals, register, quotations & PO | `flow-07-commercial/index.html` | 11 | Kavita Rao — Accounts user (release step: Neha Kulkarni — System admin) |
| Flow 08 — Master data, admin & insight | `flow-08-master-data-admin-insight/index.html` | 12 | Meera Iyer — Master data admin |
| Flow 09 — Android field app | `flow-09-android-field-app/index.html` | 20 | Rohan Mehta — Field engineer |
| Flow 10 — Material master lifecycle | `flow-10-material-master/index.html` | 8 | Priya Nair — Inventory user |
| Flow 11 — Equipment capture, model review & history | `flow-11-equipment-lifecycle/index.html` | 11 | Rohan Mehta (Android) → Meera Iyer (web) |
| Flow 12 — Stock transfers & cycle count setup | `flow-12-transfers-cycle-counts/index.html` | 8 | Priya Nair — Inventory user |
| Flow 13 — Android quotations & purchase orders | `flow-13-android-quotations/index.html` | 12 | Rohan Mehta — Field engineer |
| Flow 14 — Android offline, sync & recovery | `flow-14-android-offline-sync/index.html` | 8 | Rohan Mehta — Field engineer |
| Flow 15 — Commercial lifecycle & exceptions | `flow-15-commercial-lifecycle/index.html` | 10 | Kavita Rao — Accounts user (outbox: Neha — System admin) |
| Flow 16 — Reports, audit, notifications & import results | `flow-16-insight-data-operations/index.html` | 9 | Arjun Deshmukh (Reporting manager), Neha Kulkarni (System admin), Meera Iyer (Master data admin) |
| Flow 17 — User & catalogue administration forms | `flow-17-user-catalogue-admin/index.html` | 11 | Neha Kulkarni (System admin), Meera Iyer (Master data admin) |
| Preview A — Operations overview concept | `preview-a-operations-overview/index.html` | 3 | Neha Kulkarni — System admin · CONCEPT no app route |
| Preview B — System states, feedback & dark theme | `preview-b-system-states/index.html` | 6 | Pattern library (web + Android + dark theme) |
| Preview C — Design system & component specimen | `preview-c-design-system/index.html` | 10 | Component specimen (tokens, controls, states, web shell, Android kit, accessibility) |

Each flow has a `feedback.md` for recording approval or changes.

## Stakeholder feedback applied across flows

Flow 01 reviewers asked to **select one or more items from the queue and approve or
reject them individually or in bulk**. The same pattern has been applied to every
approval queue:

- **Flow 01 Materials** — checkboxes, bulk Approve / Reject, row quick actions, override rows excluded from bulk approve.
- **Flow 04 Centre approval** — bulk Approve / Return / Reject, row actions, shared required note for bulk return/reject, duplicate proposals (CR-1003) excluded from bulk approve and opened for side-by-side comparison.
- **Flow 06 Service tickets** — bulk Approve / Return / Reject, row actions, shared return/reject note, Returned/Rejected tabs.
- **Flow 07 Commercial approvals** — bulk Approve / Reject on inbox cards, row actions, PO value-mismatch steps excluded from bulk approve and opened for the required exception reason.

**P0 coverage flows added (from `Mockup_Coverage_and_Remaining_Flows_v1.0.md`):**

- **Flow 10 Material master lifecycle** — Materials list → material detail (stock summary, stock by location, pricing & tax, rules, image) → history tab → edit form → validation error → saved outcome with quotation price impact.
- **Flow 11 Equipment capture → model review → history** — Android service centre detail, nameplate capture, equipment review, Model pending review status; web model review queue, three real review decisions, outcome, equipment history and catalogue model create/edit.
- **Flow 13 Android quotations & purchase orders** — ticket quotation list, new draft (quantity-only lines, office note/files), validation error, draft-saved office handoff, issued quotation actions, reject reason error, accepted state, capture customer PO, PO saved mismatch and waiting-with-Accounts status.

**P0/P1 &amp; P1 additions created:**

- **Flow 09 extended to 20 steps** — returned proposal detail + Edit &amp; resubmit form; barcode scanner + Complete visit with replacement photo attached/owner verified.
- **Flow 12 Stock transfers & cycle count setup** — transfer detail, receive confirmation/outcome, cancel with required reason/return to source, new cycle count setup.
- **Flow 14 Android offline, sync & recovery** — offline home, local draft, Pending sync queue, Syncing, Sync complete, sync failure states, edit pending visit.
- **Flow 15 Commercial lifecycle & exceptions** — pending quotation detail, issued/sent, accepted/rejected, amend version, PO approved/release, reverse release, finance export + commercial outbox monitor.
- **Flow 16 Reports, audit, notifications & import results** — Visits/Materials reports, export limits/failure, audit trail, notifications delivery monitor retry, import confirm + result.
- **Preview A Operations overview concept** — CONCEPT only, existing data, no route/menu/API added.
- **Preview B System states, feedback & dark theme** — web/Android pending & error patterns, page states, queued vs synced, dark theme companion and A24 usage rules.

**P2 additions created (coverage backlog now complete except optional polish):**

- **Flow 17 User & catalogue administration forms** — Users (new staff account form, Approval coverage, edit card, duplicate/coverage/own-account errors), Teams (create/edit, active-user manager list, members assigned on Users), Service types (normalised code preview, checklist editor, manager-approval toggle, edit locks code), Services (SAC/HSN, standard charge, GST validation), Catalogue models (permanent code, inactive/published rule), role access matrix and exact server messages.
- **Preview C Design system & component specimen** — colour tokens and Android light → dark map, type scale/spacing/radii/elevation/layout patterns, all 34 status pills, buttons/inputs/validation, banners/callouts/pending blocks/toast specimen, panels/tables/cards/timeline/dialog, web shell anatomy, Android `.m-*` kit, accessibility do/don't and sign-off.

**Second reviewer note — where is it pending & why did it fail:** after submitting anything for approval, the user should see where it went (stage, role or named approver, waiting time, next step, who to contact if urgent); errors should say what happened, why, and what to do next. Applied in:

- **Flow 09 Android** — new *Submitted status* step (proposal submitted → Waiting with Reporting manager · Arjun Deshmukh · Step 1 of 1 → next steps), pending status on My proposals / My tickets / ticket detail / Add material, and new *Error reasons* step (validation, upload failure, no approver, session expired, possible duplicate).
- **Web** — pending-status cards on Flow 02 cycle-count submit and stock movement, Flow 04 request detail and submission view, Flow 05 propose correction, Flow 06 ticket detail and materials gate, Flow 07 new quotation and PO approval; concrete failure reasons in partial-failure callouts.
- **UX decision (A24)** — final UX rules: every pending surface shows stage, waiting time, holder (named approver + role when the system knows one, otherwise the role queue), next step and contact guidance; every error shows What happened → Why → What to do. Named approver/contact display is an enhancement where data is available and privacy-safe; the role queue wording is a complete fallback. See `Dev_Handoff/01_Dev_Instructions_Pending_Approval_Visibility_and_Error_Messaging_v1.0.md` for the development instruction.

Common safety rules across all four queues: only eligible rows are selected; confirmation
dialogs list the selected items; bulk return/reject needs one shared required note;
results are shown per item; failed items stay pending with a reason and Retry; approved
items are not reversed. Delivery approach (server-action loop over existing single
decision endpoint vs new backend bulk endpoint) is tracked as **A20–A23** in the plan
register — not implemented until approved.

## How the player works

- **Next → / ← Back**, clickable step chips, keyboard **← / →** arrows.
- Each step shows the screen inside a browser frame (or phone frame for Flow 09) and a
  plain-language guide on the right: *What you see / What you do here / What happens next
  / Why it matters*, plus *What changes vs today* and *For stakeholder approval* where
  relevant.
- The app viewport inside the browser frame scrolls for long pages; phone screens scroll
  inside the phone frame.
- **Print / Save PDF** prints every step with its explanation (A4 landscape).
- Deep link to a step with `#step-3` (for example `flow-01-materials-approval/index.html#step-3`).
- Personas are shown as a chip at the top of each flow (Priya, Arjun, Meera, Kavita, Neha,
  Rohan). Dummy story is shared across web flows (Sunrise Diagnostic Centre, TKT-2027-0042,
  MAT-XR-001, CENTRAL-STORE, KIT-ROHAN); Flow 09 uses Rohan's field-visit sample data.

## Folder structure

```text
previews/mockups/
  index.html                      Gallery / landing page (17 flows + 3 previews)
  _shared/
    mockup.css                    Player chrome + web app + Android phone design tokens/components + print
    mockup.js                     Flow player (steps, rail, explain panel, print-all, keys)
    ui.js                         Role-driven shell/sidebar/topbar, personas, pills, icons, sample data
  flow-01-materials-approval/     index.html · flow.js · feedback.md
  flow-02-inventory-operations/   index.html · flow.js · feedback.md
  flow-03-sign-in-access-shell/   index.html · flow.js · feedback.md
  flow-04-centre-approval/        index.html · flow.js · feedback.md
  flow-05-centre-directory/       index.html · flow.js · feedback.md
  flow-06-service-tickets/        index.html · flow.js · feedback.md
  flow-07-commercial/             index.html · flow.js · feedback.md
  flow-08-master-data-admin-insight/ index.html · flow.js · feedback.md
  flow-09-android-field-app/      index.html · flow.js · feedback.md
  flow-10-material-master/        index.html · flow.js · feedback.md
  flow-11-equipment-lifecycle/    index.html · flow.js · feedback.md
  flow-12-transfers-cycle-counts/ index.html · flow.js · feedback.md
  flow-13-android-quotations/     index.html · flow.js · feedback.md
  flow-14-android-offline-sync/   index.html · flow.js · feedback.md
  flow-15-commercial-lifecycle/   index.html · flow.js · feedback.md
  flow-16-insight-data-operations/ index.html · flow.js · feedback.md
  preview-a-operations-overview/  index.html · flow.js · feedback.md   (CONCEPT — no app route)
  preview-b-system-states/        index.html · flow.js · feedback.md   (pattern library + dark theme)
  flow-17-user-catalogue-admin/   index.html · flow.js · feedback.md
  preview-c-design-system/        index.html · flow.js · feedback.md   (component specimen)
```

> Flow numbering follows `Mockup_Coverage_and_Remaining_Flows_v1.0.md`: P0 flows (10, 11, 13), P0/P1 additions (Flow 09 extensions to 20 steps, Preview B), P1 flows (12, 14, 15, 16, Preview A) and P2 items (Flow 17 admin forms, Preview C design-system specimen) are created. Every flow in the coverage backlog is now built; only optional polish remains.

## Adding the next flow (low-token pattern)

1. Create `flow-17-<name>/index.html` as a copy of an existing flow's `index.html`
   (change the title only).
2. Create `flow-17-<name>/flow.js` setting `window.ANITA_FLOW = { title, persona,
   steps: [ { shortTitle, title, route, chapter, persona, screen, see, do, next, why,
   changed?, ask?, tech?, scrollTo? } ] }`.
   - Build web screens with `MockUI.webApp({ role, persona, active, crumb, body })`,
     `MockUI.pageHead`, `MockUI.panel`, `MockUI.statusPill`, `MockUI.btn`, `MockUI.kv`,
     `MockUI.icon`, `MockUI.timeline`, `MockUI.slipSvg`, `MockUI.modal`.
   - Phone screens use the `.phone-stage` / `.phone` / `.phone-pair` / `.m-*` classes in
     `mockup.css`.
   - Optional `scrollTo` is a CSS selector inside the screen (for example a decision
     panel or error field) that the preview scrolls to when the step opens.
   - Every step must set `screen:`; `title` is plain text (use `&` not `&amp;`).
3. Add a card to `index.html` and a `feedback.md`.
4. Reuse the same sample story and wording from
   `UX_Master_Plan_Flowwise_LLM_v2.1.md`; do not add new dependencies, fonts, CDNs,
   real data, tunnel URLs or credentials.

## Rules

- No external network requests, fonts, scripts or images; everything is local
  HTML/CSS/JS/SVG.
- Mockup content follows `UX_Master_Plan_Flowwise_LLM_v2.1.md` (visual/UX only;
  existing features are polished, not rebuilt). Pending Product Owner decisions
  (status colour names D1, terminology D2, queue bulk decisions A20–A23, Android bottom
  nav A16); A24 is decided and handed to development. are shown as proposals on the final approval step of each flow.
- No implementation starts until the Product Owner and stakeholders approve a flow.
