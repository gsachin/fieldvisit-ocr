# UX Screen Update — Master Plan (Flow-wise, LLM-Ready) v2.0

> **Superseded by `UX_Master_Plan_Flowwise_LLM_v2.1.md`** (UX Designer response to the PO, Product Architect and Android Tech Lead reviews, 2027-01-01). Kept for review history.

**Folder:** `D:\Guruji\fieldvisit-ocr-local\UIUX_Design_update`  
**Prepared:** 2027-01-01  
**Supersedes:** `UxDesigner brief/UX_Screen_Update_Plan_Phasewise_v1.0.md`  
**Use this document by giving it to a mid-level LLM (or a developer) one phase at a time.**  
**Status:** Planning/design instructions only. No live application code has been
changed by creating this plan.

---

## 0. How to use this document (read first)

This is an **operator playbook**. Each phase below contains:

1. A **goal** and exact scope (one user flow at a time).
2. A **copy-paste prompt** for the LLM.
3. A **flow diagram** (Mermaid) showing the journey.
4. **Screen-by-screen instructions**: which real source files to read, what to
   redesign, required states, accessibility/responsive rules and which items
   need backend approval.
5. **Deliverables and exit gate**: exact files to produce and when to stop.

### 0.1 Rules for the LLM (must follow on every task)

- **Stay in the given phase/flow.** Do not redesign other flows or jump ahead
  unless explicitly instructed.
- **Act as a senior UX/UI designer** with 10+ years in B2B healthcare and
  field-service operations. Think in user tasks, clarity, safety and
  consistency — not decoration.
- **Design only.** Do not edit `dashboard/`, `android/`, `backend/`,
  migrations, contracts or configuration. Write only **new preview/spec
  files** under `UIUX_Design_update/previews/<phase>-<flow>/` (and update
  your own phase notes). Implementation happens later, flow by flow, by the
  developer/user.
- **Ground everything in the real app.** Read the listed source files and
  reference screenshots before designing. Use real route names, field labels,
  button labels, statuses and data shapes. Never invent fields, screens,
  buttons, menu items, API calls or business rules.
- **Verify before you fix.** The owner checklist (`ux-review-checklist.md`)
  was written against an older commit (`4fbebff`). For every checklist item
  in your phase, first check the current code and state whether it is
  **Open**, **Already fixed** or **Needs backend**, with evidence
  (file/line or screenshot).
- **No functional changes:** no API, DB, validation, permission, route,
  query-param, event-handler or field-name changes. Label anything needing
  backend as **Needs backend** and add it to the Backend Register
  (Appendix A) — do not design a fake frontend workaround that pretends the
  feature exists.
- **No new dependencies** (no Tailwind, Lucide, chart libraries, new fonts or
  Material icon packs) unless explicitly approved. Use plain CSS + existing
  inline SVG style on web; existing Material 3 + Manrope +
  `material-icons-core` on Android.
- **No new routes, menu items or fake data.** Sample rows in previews must be
  clearly labelled **"SAMPLE DATA — not real records"** and use realistic
  field values from the screens.
- **Sorting rule:** table sort arrows can be shown only for columns where
  sorting actually works across all records. Today only `/centres` has
  server-driven sort (`DataTable.tsx` + `GET /v1/centres` allow-list). Any
  other list sorting is **Needs backend** (allow-listed `sort` param + cursor
  handling) and must wait for approval.
- **Brand:** keep existing Anita Medical pine/teal identity (web `#0B5D4F`,
  Android Pine `#0B4F45`, paper/surface greys; fonts Instrument Sans + IBM Plex
  Mono on web, Manrope on Android). Do not use `#1F4E79`. Avoid purple-blue
  gradients, glassmorphism, glow effects, emoji icons, oversized headings,
  very rounded cards, too many colours and decorative filler.
- **Status accessibility:** status is always **colour + icon + text**, never
  colour alone.
- **Ask/assume explicitly:** if information is missing, state an
  **ASSUMPTION**; do not present guesses as facts.

### 0.2 Copy-paste system prompt for the LLM

```text
You are a senior UX/UI designer (10+ years, B2B healthcare/field-service
operations) working on the Anita Medical Field Service web Operations Console
and Android field app. You only work on ONE flow/phase per task, given below.
First read the referenced source files and screenshots; verify current code
behaviour before proposing changes. Produce pragmatic, buildable design
outputs (plain CSS/Next.js for web, Jetpack Compose Material 3 for Android).

Hard rules:
- Visual/usability redesign only. Do not change functionality, API calls, DB,
  business logic, validations, routes, permissions, field names or handlers.
- Do not edit live app code. Write only preview/spec files under
  UIUX_Design_update/previews/<phase>-<flow>/.
- No new dependencies, routes, menu items or fake data; label SAMPLE DATA.
- Sorting beyond the existing /centres sort is "Needs backend" — flag and wait.
- Statuses always colour + icon + text. WCAG 2.2 AA. Test 1440x900, 1366x768
  and ~900px wide web; Android 360dp, ≥48dp targets, safe areas/keyboard.
- Use the canonical terminology/status list in this plan.
- If information is missing, state "ASSUMPTION:" instead of inventing facts.
- End every reply with: files created, checklist items resolved/verified,
  backend items added, open questions, and a self-review score using the
  rubric in section 7. Then STOP and wait for approval.
```

### 0.3 Output contract (what the LLM must deliver per phase)

Save for each phase under
`UIUX_Design_update/previews/<phase-number>-<flow-slug>/`:

| File | Content |
|---|---|
| `00_flow_summary.md` | Goal, screens, journey diagram (Mermaid), roles involved, assumptions, verified checklist items with status |
| `01_screen_specs.md` | For every screen: route/component path, purpose, layout blocks/wireframe, components used, labels/copy, all states (loading/empty/error/success), responsive rules, accessibility notes, data/actions unchanged, backend blockers |
| `02_preview_<screen>.html` (when visual preview requested) | Self-contained HTML/CSS mockups using real tokens/fields with SAMPLE DATA clearly labelled; clickable states for key interactions where useful |
| `03_findings_table.md` | ID \| Severity (Blocker/Major/Minor/Cosmetic) \| Role \| Issue observed \| Recommendation \| Frontend/Backend \| Effort S/M/L |
| `04_backend_requests.md` | New/updated items for Appendix A with why + affected screens |
| `05_self_review.md` | Rubric score (section 7) + what was checked + open questions |

In the chat reply, summarise the same and list created files. **Do not modify
live code and do not proceed to the next phase until the user approves.**

### 0.4 Reference file map (paths relative to repo root `D:\Guruji\fieldvisit-ocr-local`)

- Product brief/personas/journeys/screens: `UIUX_Design_update/UxDesigner brief/UX_Design_Brief_Anita_Field_Service_v1.0.md`
- Design rules & earlier plan: `UIUX_Design_update/01_UIUX_Redesign_Prompt_v1.0.md`, `UIUX_Design_update/02_UIUX_Redesign_Plan_v1.0.md`
- Owner review prompt pack: `UIUX_Design_update/UxDesigner brief/sachin_prompt/ux-review-prompt.md`
- Owner checklist (answer key; historical): `UIUX_Design_update/UxDesigner brief/sachin_prompt/ux-review-checklist.md`
- Screenshots: `UIUX_Design_update/UxDesigner brief/screenshots/{current-issues,web,mobile}/` (also `UIUX_Design_update/screenshot/` and root PNGs)
- Status colour request: `UIUX_Design_update/UxDesigner brief/attachments/Build5-status-colour-requests.docx`
- Web code: `dashboard/app/(app)/**/page.tsx`, `dashboard/components/**`, `dashboard/components/ui/**`, `dashboard/app/globals.css`, `dashboard/app/layout.tsx`, `dashboard/app/login/**`, `dashboard/domain/access.ts`, `dashboard/lib/format.ts`, `dashboard/app/api/**`
- Android code: `android/app/src/main/java/com/anitamedical/fieldvisit/MainActivity.kt`, `ui/**`, `core/ui/src/main/java/.../theme/*`, `ui/components/AnitaComponents.kt`
- Backend read-only reference (do not modify): `backend/app/api/v1/*.py`, `backend/app/api_schemas/*.py`, `backend/app/db/models/*.py`
- Verification commands (only when implementing, not design): web `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`, `npm run test:e2e`; Android `.\gradlew.bat :app:assembleDebug` + unit tests; repo checks in `scripts/`.

---

## 1. Unbiased review of the existing folder documents (why v2.0 changed)

I re-read `README.md`, `01_UIUX_Redesign_Prompt_v1.0.md`,
`02_UIUX_Redesign_Plan_v1.0.md`, `UX_Design_Brief_Anita_Field_Service_v1.0.md`,
`UX_Screen_Update_Plan_Phasewise_v1.0.md`, both `sachin_prompt` files,
`Build5.docx` and all screenshots. Findings and fixes:

| # | Issue found (unbiased) | Impact | Resolution in v2.0 |
|---|---|---|---|
| 1 | `ux-review-checklist.md` describes defects at old commit `4fbebff`; current code has since changed (e.g., `ROLE_HOME` maps roles to `/inventory`, `/notifications`, `/commercial/approvals`; `NAV_LINKS` are role-filtered/grouped; `/centres` already has server sort; CLI `create-user` strips extra roles). | An LLM could "fix" already-fixed things or report false problems. | Every phase starts with **Verify before fix**; checklist items carry status Open/Fixed/Backend; Phase 0 audits current branch first. |
| 2 | Role table conflict: old review prompt says `field_visitor` = mobile only/none, `website_admin` = centres/submissions, `accounts` = unknown; current `domain/access.ts` gives `field_visitor`/`website_admin` `/notifications`, `accounts` `/commercial/approvals` and commercial pages. | Navigation/landing design could be based on wrong role map. | Canonical role table in §2 plus "verify against `domain/access.ts`" instruction; accounts role now documented (commercial approvals/register/export). |
| 3 | Review prompt pack says "Android field app is out of scope", while the brief and this plan include Android. | Unclear whether mobile is part of the work. | Android is an explicit **separate track** (Phase 9) with its own sub-phases; web review prompts feed web phases only. |
| 4 | `Build5.docx` lists status groups (service tickets, centre approvals, quotations, notifications, service types, stock, cycle counts, locations) but **no colour values** are stored in the file (plain text only). | Status colour matrix cannot be claimed as business-approved fact. | §2.3 gives a proposed matrix derived from existing `StatusPill.tsx` tones + semantics, marked **PROPOSED — confirm with PO**; statuses always include icon/text. |
| 5 | v1 plan had no flow diagrams though implementation is flow-wise. | Hard to see hand-offs (manager ↔ inventory, mobile ↔ web) and phase boundaries. | Every phase now includes a Mermaid flow diagram; §3 gives master map. |
| 6 | v1 plan was written for a strong designer; mixed analysis with instruction and lacked a deterministic output contract, per-screen "read these files", and scoring rubric. | A mid-level LLM could produce vague or invented designs. | §0 gives system prompt, output contract, reference map; each phase has copy-paste prompt, source files, design steps, states/responsive/a11y and acceptance criteria; §7 self-review rubric. |
| 7 | Some old-review findings were not mapped to phases/screens in earlier docs, and backend-needed items were scattered in prose. | Missed items / hidden API dependencies. | Appendix B maps all 39 checklist items to phases; Appendix A consolidates backend/API/product-decision approvals. |
| 8 | Old review (Prompt 0–6) covers only 5 web areas (navigation, login, centre approval, centre directory, tickets, materials/stock). It omits commercial, inventory operations (receipts/transfers/cycle counts/holds/locations), master-data admin pages, reports/audit/notifications and all Android screens. | An LLM relying only on the review prompt would ignore most of the product. | Phases 6–9 add these flows using the brief + code; priority stays with core review flows. |
| 9 | Unsupported assumptions existed in the brief (user age/tech comfort, business goal, reference apps, timeline/budget, IST timezone). | Could be quoted as fact. | §2.4 lists facts vs assumptions; timezone display rule marked "default proposal — confirm". |
| 10 | Screenshot references in v1 plan were text-only; the brief has images but a standalone LLM prompt might not view them. | Designer may miss current visual defects. | Each screen section names the exact screenshot path(s); §8 has screenshot index; previews must reference them. |
| 11 | v1 plan included both "no new routes/menu items" and "summary dashboard sample"; without clarifying, LLM might add a dashboard route. | Risk of scope creep. | Repeated guardrail: Admin Dashboard sample is **preview-only concept**; adding any route/menu requires written approval (Appendix A A15). |
| 12 | Old review prompt asks for plain CSS/Next.js and WCAG 2.2 AA but no explicit "verify current code first" or output format. | Inconsistent depth of LLM output. | Enforced in §0 system prompt + output contract + rubric. |

### 1.1 Assumptions that still need confirmation (do not treat as fact)

- User age/tech comfort and business goal in the brief — assumed.
- Timezone display: assume **Asia/Kolkata (IST)**; confirm with PO/tech.
- Status colour mapping — proposed in §2.3; confirm with PO/Build5 author.
- Whether role landings/nav/pagination/sorting items are fixed on current branch — verify in Phase 0.
- Whether backend already supports phone search, material search, before/after stock, centre visit/equipment links, decided-movement history — verify in code; if not, Appendix A.
- Whether adding an overview dashboard route or Android bottom navigation is allowed — not approved yet.
- Whether self-registration accounts should carry `field_visitor` implicitly (role caption finding P1-5).
- Timeline/budget and reference products — not provided.

---

## 2. Application context (compact facts for the LLM)

### 2.1 Product and stack

- **Anita Medical Field Service**: field engineers use an Android app to capture
  centres, equipment/models, material usage, visit evidence and to work service
  visits; the FastAPI backend validates/extracts; the Next.js **Operations
  Console** (internal dashboard) approves and manages centres, tickets,
  inventory, commercial quotations/PO/releases, master data and reports.
- **Web:** Next.js 15.5 App Router, React 19, TypeScript, server components +
  Next server actions + BFF routes, plain CSS (`dashboard/app/globals.css`),
  Instrument Sans + IBM Plex Mono via `next/font`, inline SVG icons, no
  Tailwind/chart/icon library. Roles enforced server-side (`requireRole`).
- **Android:** Kotlin, Jetpack Compose Material 3, Navigation Compose,
  Manrope font, existing `material-icons-core`, multi-module `:app` + `:core:*`
  + `:feature:*`, Room offline DB + `SyncWorker`, OIDC/endpoint settings.
- **Users:** 7 roles — `system_admin`, `reporting_manager`,
  `master_data_admin`, `inventory_user`, `accounts`, `website_admin`,
  `field_visitor` (field mobile). Office users: laptop, daily use, minimal
  training. Field users: mobile, often one-handed/outdoors.
- **Primary business rules:**
  - Centre capture → centre approval (approve/return/reject) → centre master.
  - Service ticket raised → manager approval where required (some service types
    need no approval) → visit work + materials → inventory approves/rejects
    each material movement (stock changes on approval) → owner verification +
    evidence → completed → feedback + service report.
  - **A ticket cannot be completed while any of its materials is still pending
    inventory.**
  - Quotations: Services come from the `service_catalogue` master (server
    pricing/GST/SAC); materials from `materials`; approval rules/accounts role;
    issue/accept/reject/amend; PO approve; releases/reverse; finance export.

### 2.2 Master workflow diagram

```mermaid
flowchart TD
  subgraph Field["Field engineer (Android)"]
    C1["Capture centre / update"] --> C2["Submission saved"]
    T1["Raise service ticket<br/>choose Service Type"] --> T2["Ticket saved"]
    M1["Record material used<br/>+ slip / replacement photo"]
  end
  C2 --> Q["Centre approval queue - web"]
  Q -->|Approve| CM["Centre master / directory"]
  Q -->|Return for correction| RF["Returned - field engineer edits"]
  Q -->|Reject| RJ["Rejected"]
  RF --> C1
  T2 --> TA{"Manager approval required?"}
  TA -->|Yes - pending_approval| MG["Manager: approve / return / reject"]
  TA -->|No| AP["Approved / visit work"]
  MG -->|Approve| AP
  MG -->|Return| RF2["Returned - engineer corrects"] --> T2
  MG -->|Reject| RJ
  AP --> M1
  M1 --> INV["Inventory: approve / reject material movement"]
  INV -->|Approve| STK["Stock updated; movement posted"]
  INV -->|Reject| MR["Rejected - correct material entry"] --> M1
  STK --> VER["Owner verification + notes + evidence"]
  VER --> GATE{"Any material still<br/>pending inventory?"}
  GATE -->|Yes| WAIT["Completion blocked - show pending materials"]
  WAIT --> INV
  GATE -->|No| DONE["Complete visit + outcome + feedback"]
  DONE --> SR["Service report PDF / signed copy / amend"]
  DONE --> COM["Commercial: quotations / PO / releases"]
  CM --> COM
  COM --> FIN["Finance export / outbox"]
```

### 2.3 Canonical terminology, statuses and colour proposal

**Use one term everywhere (menu, title, breadcrumb, status):**

| Concept | Canonical label | Avoid |
|---|---|---|
| Centre approval queue | **Centre approvals** | "Approvals" alone |
| Centre request states | **Pending**, **Approved**, **Returned**, **Rejected** | "Awaiting Information" for a returned ticket, "Proposed" overload |
| Service visits | **Service tickets** (route `/tickets`; Android "My tickets") | mixing "visits" and "tickets" in one screen |
| Ticket lifecycle display | **Pending approval**, **Approved**, **In progress**, **Returned**, **Rejected**, **Completed**, **Cancelled** (translate backend `approval_state`/`status` into this) | raw enum values, duplicate status columns |
| `service_types` page | **Service types** (ticket / visit purpose; approval + checklist; no price) | calling it Services |
| `service_catalogue` page | **Services** (billable Service Catalogue: SAC/HSN, standard charge, GST; used on quotations) | calling it Service types |
| Material movement type | **Used**, **Received**, etc. (title case labels via existing mapping) | raw lowercase enum (`used`) |
| Dates | consistent date + time with explicit zone, proposed `01 Jan 2027, 10:30 IST` (assumption to confirm) | server-clock times without zone |

**Status colour matrix — PROPOSED, confirm with PO/Build5** (always show
colour + icon + text; never colour only):

| Status family | Proposed tone | Examples |
|---|---|---|
| Success / done | Green (`StatusPill` approved tone) | Approved, Completed, Active, In stock, Match, Sent, Accepted |
| Waiting / attention | Amber (`pending` tone) | Pending, Pending approval, Below minimum, Awaiting, Dispatched |
| Error / negative | Red (`rejected` tone) | Rejected, Failed, Out of stock, Variance, Negative exception, Returned? (confirm: returned = amber or red) |
| Neutral / draft | Grey (`neutral` tone) | Draft, Not counted, No minimum set, Inactive/Non-active |
| Informational | Blue/info (`info` tone) | Issued, Inventory verified, In progress? (confirm) |

Also required by `Build5`: statuses for service tickets (Pending for
Approval/Approved/In Progress/Completed), centre approvals
(Pending/Approved/Returned/Rejected), commercial register quotations,
notifications, service types (Active/Non-Active), stock on hand, cycle
counts, location master. **Confirm exact tone mapping in Phase 0; do not
invent new colours.**

### 2.4 Web screen inventory (routes to design)

- Shell/auth: `/login`, `/no-access`, 404 (`not-found`), `(app)/layout.tsx`
  (sidebar, top bar/breadcrumbs), `(app)/loading.tsx`, `(app)/error.tsx`.
- Work: `/queue`, `/queue/[id]`, `/tickets`, `/tickets/[id]`,
  `/commercial`, `/commercial/approvals`, `/commercial/quotations/new`,
  `/commercial/quotations/[id]`, `/commercial/finance-export`.
- Inventory: `/inventory`, `/inventory/[id]`, `/inventory/new`,
  `/inventory/materials` (+ `/new`, `/[id]`, `/[id]/edit`),
  `/inventory/receipts`, `/inventory/transfers` (+ `/new`, `/[id]`),
  `/inventory/cycle-counts` (+ `/new`, `/[id]`), `/inventory/locations`,
  `/inventory/holds`.
- Master data: `/centres`, `/centres/[id]`, `/submissions/[id]`,
  `/equipment/review`, `/equipment/[id]`, `/admin/models`,
  `/admin/service-types`, `/admin/services`, `/admin/import`.
- Insight/Admin: `/reports`, `/audit`, `/notifications`, `/admin/users`,
  `/admin/teams`, `/admin/config`.

Full route/purpose/screenshot table: `UX_Design_Brief_Anita_Field_Service_v1.0.md` §4.1.

### 2.5 Android screen inventory (routes in `MainActivity.kt`)

Login, `home`, `capture`, `centre-review`, `proposals` +
`proposal/{proposalId}` (+ `/edit`), `settings`, `service-centres`,
`service-centre/{centreId}`, `equipment-review/{centreId}`,
`nameplate-capture/{centreId}`, `new-ticket/{centreId}/{equipmentId}`,
`tickets` (My tickets), `ticket/{ticketId}` (+ `/complete`, `/material`,
`/service-report`, `/quotations`, `/quotations/new`),
`quotation/{quotationId}` (+ `/edit`,
`/purchase-order/new`), `purchase-order/{poId}`.

Full purpose/screenshots: `UX_Design_Brief_Anita_Field_Service_v1.0.md` §4.2.

---

## 3. Master phase map and flow-wise sequence

```mermaid
flowchart LR
  P0["Phase 0<br/>Verify checklist +<br/>design system +<br/>samples"] --> G0{"PO approval"}
  G0 --> P1["Phase 1<br/>Sign in, access<br/>& app shell"]
  P1 --> G1{"Approval"}
  G1 --> P2["Phase 2<br/>Centre approval flow"]
  P2 --> G2{"Approval"}
  G2 --> P3["Phase 3<br/>Centre directory flow"]
  P3 --> G3{"Approval"}
  G3 --> P4["Phase 4<br/>Service tickets flow"]
  P4 --> G4{"Approval"}
  G4 --> P5["Phase 5<br/>Materials & stock<br/>approval flow"]
  P5 --> G5{"Approval"}
  G5 --> P6["Phase 6<br/>Inventory operations<br/>sub-flows one at a time"]
  P6 --> G6{"Approval"}
  G6 --> P7["Phase 7<br/>Commercial flow"]
  P7 --> G7{"Approval"}
  G7 --> P8["Phase 8<br/>Master data, admin,<br/>insight flows"]
  P8 --> G8{"Approval"}
  G8 --> P9["Phase 9<br/>Android field flows<br/>9A-9E one at a time"]
  P9 --> G9{"Approval"}
  G9 --> P10["Phase 10<br/>Synthesis, usability test,<br/>a11y audit, rollout"]
```

| Phase | Flow (one per LLM session) | Platform | Main screens | Backend approvals needed? | Output folder |
|---|---|---|---|---|---|
| 0 | Verify + design system + samples | Web + Android tokens | All (templates/components/previews only) | No | `previews/phase-00-foundation/` |
| 1 | Sign in, access, shell | Web | `/login`, `/no-access`, 404, shell/nav, role landings | A5 phone normalization, A10 role caption, A12 forgot password | `previews/phase-01-access/` |
| 2 | Centre approval | Web | `/queue`, `/queue/[id]`, `/submissions/[id]` | A2/A3/A4 queue search/sort/paging | `previews/phase-02-centre-approval/` |
| 3 | Centre directory | Web | `/centres`, `/centres/[id]` | A1 phone search, A7 related links, A3/A4 | `previews/phase-03-centre-directory/` |
| 4 | Service tickets | Web | `/tickets`, `/tickets/[id]` | A2/A3/A4, A9 ticket link permission | `previews/phase-04-service-tickets/` |
| 5 | Materials & stock approval | Web | `/inventory`, `/inventory/[id]` | A2/A6/A8/A9 | `previews/phase-05-material-approval/` |
| 6 | Inventory operations (one sub-flow at a time: 6A materials, 6B receipts, 6C transfers, 6D cycle counts, 6E holds/locations/stock movement) | Web | Materials, receipts, transfers, cycle counts, holds, locations, `/inventory/new` | A14 sorting (optional per table) | `previews/phase-06-inventory-ops/` |
| 7 | Commercial | Web | Register, approvals, quotation new/detail, finance export | A14 sorting; verify existing APIs | `previews/phase-07-commercial/` |
| 8 | Master data, admin, insight (one sub-flow at a time: 8A service types & services, 8B models/equipment/import, 8C users/teams/config, 8D reports/audit/notifications) | Web | `/admin/*`, `/equipment/*`, `/reports`, `/audit`, `/notifications` | A14 sorting; A10 role display | `previews/phase-08-master-admin/` |
| 9 | Android field flows (9A shell/login/settings/home, 9B capture/centre/proposals, 9C service visit/ticket/material/completion/report, 9D commercial, 9E other) | Android | Android routes (§2.5) | Only if API sorting/fields approved | `previews/phase-09-android/` |
| 10 | Synthesis, testing, rollout | Both | All approved flows | — | `previews/phase-10-validation/` |

**Flow-wise implementation rule:** finish one phase (design → approval →
implementation if requested → verification) before starting the next. Quick
wins for a flow can ship with that flow, not earlier unless trivial CSS fixes
are approved separately.

---

## 4. Phase-by-phase LLM runbooks

### Phase 0 — Baseline verification, design system & Phase 1 samples

**Goal:** eliminate uncertainty about current behaviour; freeze visual system
and terminology; produce approved sample screens before any live change.

**Copy-paste prompt:**
```text
Phase 0. Act as the senior UX/UI designer defined in the master plan.
1) Verify the owner checklist items against the current code (do not assume
   the old commit report is still true). For each item in Appendix B give:
   Open / Already fixed (evidence file:line or current UI) / Needs backend.
   Pay special attention to role landings (ROLE_HOME/NAV_LINKS), centres sort,
   and CLI/registration role captions.
2) Consolidate the design system tokens (web CSS variables + Android theme):
   colours, typography scale, spacing (8px grid), radius (6-8px web / 8-12dp
   Android), borders/shadows, icon sizes, status colour matrix (proposed;
   confirm with PO), component list and states.
3) Define the canonical terminology table and week-level page header pattern.
4) Produce wireframes (text/HTML/low-fi) for every screen with Blocker/Major
   findings: /queue + /queue/[id] + /submissions/[id], /tickets + /tickets/[id],
   /inventory + /inventory/[id], /login, /no-access, 404, /centres + detail,
   /admin/service-types, /admin/teams.
5) Produce the four Phase 1 sample preview files (self-contained HTML/CSS,
   SAMPLE DATA labelled): (a) Web Admin Dashboard concept (preview only, no
   route/menu), (b) Web tickets or materials list table with actions,
   (c) Web material/service form with inline errors, (d) Mobile home/list/form
   mockups (home with bottom-nav concept using existing destinations only).
6) Draft the usability test plan (>=5 users) and record current baseline tasks.
Deliver per the output contract. Do not edit live code. Stop for approval.
```

**Phase 0 flow (how an LLM session should work):**

```mermaid
flowchart TD
  I["Inputs: brief, checklist, screenshots, code"] --> V["Verify checklist items<br/>Open / Fixed / Backend"]
  V --> T["Freeze tokens, components,<br/>glossary, status matrix"]
  T --> W["Wireframes for Blocker/Major screens"]
  W --> S["Phase 1 sample previews<br/>web dashboard, list, form, mobile"]
  S --> R["Self-review rubric"]
  R --> A{"PO approval"}
  A -->|changes| W
  A -->|approved| H["Handoff to Phase 1 implementation"]
```

**Exit gate:** checklist verification report saved; tokens/components/status
matrix/terminology signed off; 4 samples approved; backend register decisions
recorded.

---

### Phase 1 — Sign in, access & app shell (web)

**Goal:** a new user understands what the product is, signs in confidently,
recovers from errors, switches accounts, and always knows where they are.

**Copy-paste prompt:**
```text
Phase 1 - Sign in, access and app shell. Design ONLY these screens:
/login, /no-access, app 404, the logged-in shell (sidebar + topbar +
breadcrumbs), and the existing role landing pages (/queue, /inventory,
/commercial/approvals, /notifications). Read dashboard/app/login/**, 
dashboard/app/(app)/layout.tsx, components/Sidebar.tsx, components/NavLinks.tsx,
components/ui/Brand.tsx, components/ui/PageHeader.tsx, dashboard/domain/access.ts,
dashboard/app/globals.css and the screenshots listed below. Verify current
ROLE_HOME and NAV_LINKS before designing. Apply the findings from checklist
Prompt 1 & 2 (Appendix B) that are still open. Do not add new routes/menu
items or a dashboard page. Deliver per output contract and stop.
```

**Flow diagram:**

```mermaid
flowchart TD
  S["User opens dashboard"] --> Q1{"Session valid?"}
  Q1 -->|No| L["Login page"]
  Q1 -->|Yes| H["Role landing page"]
  L --> F["Enter phone + password"]
  F --> V{"Valid?"}
  V -->|No| E["Inline error; keep phone;<br/>show/hide password"] --> L
  V -->|Yes| R{"Role has allowed pages?"}
  R -->|Yes| H
  R -->|No| N["No access page"]
  L --> U["Unknown URL / expired link"]
  U --> NF["Branded 404 page"]
  NF --> H
  N --> SW["Sign out / switch account"] --> L
  H --> SO["Sign out from user menu"] --> L
```

**Screens & instruction table**

| Screen/route | Files/screenshots to read | What to redesign (how) | Required states / responsive / a11y | Frontend/Backend |
|---|---|---|---|---|
| `/login` | `dashboard/app/login/page.tsx`, `actions.ts`, `globals.css`, `components/ui/Brand.tsx`, `screenshots/web/common-01-login-page.png` | Two-panel layout: brand/product story (what the console covers: centre approvals, service tickets, inventory, commercial work) + sign-in card. Keep existing fields/handlers; keep phone value after failed login; show/hide password toggle; helper example for both `+91…` and `+44…`; inline error; loading/disabled state; support hint "Contact your administrator" instead of fake reset flow. | Error/loading/disabled/focus; 1366 & 900px stack to single column; keyboard accessible; contrast AA. | FE (S) except phone normalization A5 (BE) and reset flow A12 (decision). |
| `/no-access` | `dashboard/app/(app)/no-access/page.tsx`, `login/actions.ts`, `domain/access.ts` | Explain which roles the account has and what each can open; working **Sign out / switch account** (real logout then `/login`); secondary action to allowed home only if exists; no dead sidebar links. | Card layout; readable role labels (A10 verify); no redirect loop. | FE (S) |
| 404 (`not-found`) | `dashboard/app` (check `not-found.tsx`), `layout.tsx`, `globals.css` | Branded not-found page with clear message, link to role home and sign in; same shell/typography as app. | Error state; responsive. | FE (S) |
| Shell/sidebar/topbar/breadcrumbs | `dashboard/app/(app)/layout.tsx`, `components/Sidebar.tsx`, `components/NavLinks.tsx`, `components/ui/PageHeader.tsx`, `domain/access.ts`, `globals.css` | Refine sidebar (existing grouped role-filtered links; active indicator; pending badges); add global **top bar with page title + breadcrumbs** (only links to routes the current role may open; never to No access); user menu with Sign out; consistent focus/hover; collapse behaviour ≤1100px. | Keyboard nav, aria-current, focus ring; 1440/1366/900px; long role/name truncation. | FE (M) |
| Role landing pages | Existing pages `/queue`, `/inventory`, `/commercial/approvals`, `/notifications`; `ROLE_HOME` in `domain/access.ts` | Do not add new route. Give each landing page a purpose subtitle, pending-work summary from existing data, primary next action and consistent labels. Document role→landing matrix after verifying current code. | Empty/loading/error states; labels consistent. | FE (S–M) |

**Checklist coverage:** P1-1…P1-5 (verify), P2-1…P2-6.  
**Deliverables:** outputs per §0.3 (previews for login, no-access, 404, shell
states, role landings).

---

### Phase 2 — Centre approval flow (web)

**Goal:** a manager can identify what to review (oldest, updates, likely
duplicates), compare values/evidence, and decide safely with confirmation.

**Copy-paste prompt:**
```text
Phase 2 - Centre approval flow. Design ONLY /queue, /queue/[id] and
/submissions/[id] for reporting_manager (and other approver roles as the code
allows). Read dashboard/app/(app)/queue/**, (app)/queue/[id]/**, 
(app)/submissions/[id]/**, components/DecisionForm.tsx, DiffTable.tsx,
MatchList.tsx, AttachmentGrid.tsx, StatusPill.tsx, ConfirmActionForm.tsx,
components/ui/DataTable.tsx, lib/format.ts and screenshots/work-01-queue-list.png,
work-05-centre-detail.png, ticket-02 detail if relevant, and backend routes
(api/v1/change_requests.py, centres.py, api_schemas) read-only to know data
available. Apply open checklist Prompt 3 findings. Layout must keep decision
actions visible at 1440x900 and usable at ~900px. Flag search/oldest-sort/
paging needing backend. No functional changes. Deliver per output contract.
```

**Flow diagram:**

```mermaid
flowchart TD
  Q["Centre approvals /queue<br/>summary + pending filter"] --> O["Open request /queue/id"]
  O --> K{"Request kind?"}
  K -->|Update existing centre| D["What changes: recorded vs proposed"]
  K -->|New centre| N["Proposed centre fields"]
  D --> DUP["Possible duplicates / similar centres<br/>plain-language reason + side-by-side"]
  N --> DUP
  DUP --> EV["Submission link if exists + evidence photos"]
  EV --> DEC{"Decision"}
  DEC -->|Approve| CA["Confirmation dialog - irreversible"] --> OKA["Success banner + link to centre/queue"]
  DEC -->|Return for correction| RT["Required comment validated inline"] --> CR["Confirm return"] --> OKR["Success + link"]
  DEC -->|Reject| RJ["Confirmation dialog"] --> OKJ["Success banner + link"]
  EV --> SUB["Open /submissions/id evidence view"] --> O
```

**Screens & instruction table**

| Screen | Files/screenshots | Findings → how to update | Type/Effort | Acceptance |
|---|---|---|---|---|
| `/queue` | `queue/page.tsx`, `components/ui/EmptyState.tsx`, `PageHeader`, `Panel`, `StatusPill`, `lib/format.ts`; screenshots `work-01-queue-list.png`, `role-07-system-admin-home-queue.png` | Summary strip (counts by status from existing data); sort/filter/search bar; rows show centre, kind badge (New/Update), district/PIN, requester, submitted date/time (IST) + age ("Oldest — 3 days"), duplicate warning, status badge; pagination/result count; **oldest-first/text search/paging = Needs backend where not supported** (Appendix A2/A3/A4); responsive stacked cards at ≤900px; loading/empty/error. | FE M (+BE) | Scan order/age/type clear; filter tabs work; no fake sort; accessible labels. |
| `/queue/[id]` decision | `queue/[id]/page.tsx`, `DecisionForm.tsx`, `DiffTable.tsx`, `MatchList.tsx`, `AttachmentGrid.tsx`, `ConfirmActionForm.tsx`; screenshots `work-02-queue-change-create.png`, `work-03-queue-change-update.png`, `work-05-centre-detail.png` | Two-column desktop: main evidence column (Summary → What changes diff for updates / proposed fields for new → Duplicate comparison side-by-side with plain reason e.g. "Same name and phone as existing centre" instead of "name token overlap 1.00" → Evidence/attachments → submission link only when exists) + **sticky decision panel** right (Approve / Return / Reject) visible at 1440×900; ≤900px panel stacks under summary so actions reachable. **Confirmations** for Approve/Reject; Return comment required validated inline before submit, input preserved; fix "This looks like a new centre" copy on update requests; fix empty-cell alignment/CSS `empty` class collision (use right-aligned em-dash, same row height); success banner names request/centre + link to record/queue. | FE L | Actions visible without scrolling past duplicates at 1440×900; safe confirmation; correct update copy; human-readable duplicate reason; no broken row lines; loading/error states. |
| `/submissions/[id]` | `submissions/[id]/page.tsx`, `AttachmentGrid.tsx`, `DiffTable` maybe; screenshot references in brief | Evidence-first review layout: summary header (status, centre, requested by, date), extracted fields in grouped key–value sections (no duplication of decision page content), evidence attachments grid with labels/thumbs, audit trail; **role-safe breadcrumb** (crumb only to pages current role can open — website_admin must not get No access); back to decision preserves context; empty/error. | FE M | No repeated wall of fields; evidence easy to inspect; breadcrumb never dead-ends; responsive. |

**Checklist coverage:** P3-1…P3-10 (plus quick wins).  
**Exit:** previews + specs + confirmation/compare components; backend items
logged.

---

### Phase 3 — Centre directory flow (web)

**Copy-paste prompt:**
```text
Phase 3 - Centre directory flow. Design ONLY /centres and /centres/[id] for
website_admin, reporting_manager, master_data_admin and system_admin (verify
ROUTE_ACCESS). Read (app)/centres/page.tsx, (app)/centres/[id]/page.tsx,
components/ui/DataTable.tsx, CentreCorrectionForm.tsx, ContactVerificationPanel.tsx,
lib/format.ts, screenshots/work-04-centres-directory.png, work-04-centres-directory-master-data.png,
work-05-centre-detail.png, work-06-centre-detail-second.png and backend centres
API read-only. Apply checklist Prompt 4. District/PIN filters and paging are
already backend-supported per checklist note (verify); phone search and any
missing related-history links are Needs backend. Deliver per output contract.
```

**Flow diagram:**

```mermaid
flowchart TD
  D["Centre directory /centres"] --> S["Search name/code + District + PIN + Status"]
  S --> L["Filtered list with sort headers & paging"]
  L --> R["Open centre /centres/id"]
  R --> H["Header: name, code, verification/status badge"]
  H --> C["Contact first - phones, contact person"]
  C --> A["Address + map link"]
  A --> O["Working hours & services"]
  O --> I["Record info: Version/Approved/Verification in plain language + helper"]
  I --> REL["Related: Visits, Equipment, Change history<br/>only links role can open"]
```

**Screens & instruction table**

| Screen | Files/screenshots | Findings → how to update | Type/Effort | Acceptance |
|---|---|---|---|---|
| `/centres` | `centres/page.tsx`, `ui/DataTable.tsx`, `ui/EmptyState.tsx`, `PageHeader`, `Panel`, `lib/format.ts`; screenshot `work-04-centres-directory.png` | Filter bar: search (name/code; phone search Needs backend A1), District select, PIN input, Status; result count; server sort headers (already supported on `/centres`: name/district/phones/version/approved/updated — keep, style arrows + active state); cursor paging across all records (verify); columns aligned text left/numbers right, dates consistent, status badges; row opens detail; ≤900px card rows; loading/empty/error. | FE M (+BE phone search) | Filters/sort/paging work; phone search after approval; no regression on existing sort. |
| `/centres/[id]` | `centres/[id]/page.tsx`, `CentreCorrectionForm.tsx`, `ContactVerificationPanel.tsx`, `DiffTable.tsx`, `AttachmentGrid.tsx`; screenshots `work-05-centre-detail.png`, `work-06-centre-detail-second.png` | Reorder: Contact before Address; map link for coords/address (external maps URL opening new tab; no new dependency); explain Version ("Updated 3 times; latest …"), Approved ("Approved on … by …"), Verification status ("Address verification: Confirmed — how/when") with helper tooltips; related records tabs/links to Visits (`/v1/tickets?centre_id=` if API supports — verify), Equipment, Change history (`change-requests` if available); mark **Needs backend A7** if endpoints/filters missing; do not render links role cannot open (website_admin breadcrumbs safe). | FE M (+BE if A7) | User can say whom to call, where, hours, services; record freshness understandable; related links present where API supports; responsive. |

---

### Phase 4 — Service tickets / visits flow (web)

**Copy-paste prompt:**
```text
Phase 4 - Service tickets flow. Design ONLY /tickets and /tickets/[id] for
reporting_manager and ticket approver roles as permitted; respect role gates for
other roles (inventory_user must not get dead links). Read (app)/tickets/**,
ticket components (TicketDecisionForm.tsx, AttachmentGrid.tsx, StatusPill.tsx,
PendingSubmitButton.tsx, ConfirmActionForm.tsx), lib/format.ts, domain/types.ts,
backend routes read-only (tickets.py, inventory material txn fields), screenshots
ticket-01-list.png, ticket-01-list-manager-scope.png, ticket-02-detail-pending-approval.png,
ticket-03-detail-in-progress.png, ticket-04-detail-completed.png. Apply open
checklist Prompt 5 findings. Show the workflow stage/next actor and the
materials-pending gate clearly. Flag search/oldest sort/paging as Needs backend.
Deliver per output contract.
```

**Flow diagram:**

```mermaid
flowchart TD
  TL["Tickets list /tickets"] --> F["Status tabs: All, Pending approval, Approved,<br/>In progress, Returned, Rejected, Completed"]
  F --> FD["Open ticket /tickets/id"]
  FD --> H["Header: code, centre link, engineer,<br/>service type, status pills"]
  H --> ST["Stepper: Raised > Manager approval ><br/>Visit in progress > Materials approved ><br/>Owner verification > Completed"]
  ST --> NA["Next action callout"]
  NA --> MGR{"Manager decision?"}
  MGR -->|Approve| WORK["Visit in progress"]
  MGR -->|Return - required note| RET["Returned -> back to engineer"] --> TL
  MGR -->|Reject - confirm| REJ["Rejected"]
  WORK --> MAT["Materials section rows link to material/movement detail<br/>when role allowed"]
  MAT --> GATE{"Any material pending inventory?"}
  GATE -->|Yes| BLOCK["Show completion blocked + pending material list"] --> MAT
  GATE -->|No| VER["Verification, evidence, notes, feedback"]
  VER --> COMPLETE["Complete visit + outcome"]
  COMPLETE --> REPORT["Service report actions"]
```

**Screens & instruction table**

| Screen | Files/screenshots | Findings → how to update | Type/Effort | Acceptance |
|---|---|---|---|---|
| `/tickets` | `tickets/page.tsx`, `StatusPill.tsx`, `ui/EmptyState.tsx`, `lib/format.ts`; screenshots `ticket-01-list.png`, `ticket-01-list-manager-scope.png` | Canonical status labels/colours (Pending approval, Approved, In progress, Returned, Rejected, Completed, Cancelled); filter tabs include Returned + Rejected; search box; sort/oldest-first/paging flags (A2/A3/A4); columns: code, centre, engineer, service type, status, submitted/approved dates; row click; responsive cards ≤900px; empty/loading/error. | FE M (+BE) | Returned/Rejected filter; one consistent label per state; manager finds pending visits quickly. |
| `/tickets/[id]` | `tickets/[id]/page.tsx` + components; screenshots `ticket-02`, `ticket-03`, `ticket-04` | Sticky header; workflow stepper mapping `approval_state`, `status`, material approvals, verification; "Next action: …" callout; blocked completion message when material pending; two-column layout (main sections: Overview/notes, Equipment, Materials, Evidence/attachments, Verification, Service report, Feedback/history + sticky action panel: Approve/Return/Reject/Complete as permitted with confirmation modals and inline required note); materials rows are links where role allowed (inventory_user currently No access → hide/plain text or permission decision A9); coordinates with external **Open in Maps** link and readable text; single column ≤900px; loading/error. | FE L (+Decision A9) | Stage/next actor/evidence/feedback easy to find; reject safe + confirmed; materials linked where allowed; map link; gate message shown; responsive. |

---

### Phase 5 — Materials & stock approval flow (web)

**Copy-paste prompt:**
```text
Phase 5 - Materials & stock approval flow. Design ONLY /inventory (landing)
and /inventory/[id] movement detail/decision from inventory_user's point of
view (and system_admin comparison). Read (app)/inventory/page.tsx,
(app)/inventory/[id]/page.tsx, inventory components (MaterialDecisionForm.tsx,
DecisionForm.tsx, StatusPill.tsx, ConfirmActionForm.tsx, AttachmentGrid.tsx,
ProjectionHealthPanel.tsx), lib/inventory-stock.ts, lib/format.ts, backend
inventory.py/material txn schemas read-only, screenshots inventory-01-dashboard.png,
inventory-08-movement-detail.png (if available), Testing_doc_manual screenshots
for movement/adjustment/hold errors. Apply open checklist Prompt 6 findings.
Before/after stock shown only from data the app can return; flag as Needs
backend if not derivable (A6). Deliver per output contract.
```

**Flow diagram:**

```mermaid
flowchart TD
  L["Inventory landing /inventory<br/>Pending approvals + Stock overview"] --> M["Open movement /inventory/id"]
  M --> C["Evidence: slip photo side-by-side with entered item/qty"]
  C --> P["Stock preview: current on-hand, proposed change labelled,<br/>projected after approval - warning if negative/below min"]
  P --> D{"Decision"}
  D -->|Approve - confirm if negative/override| A["Stock updates; success banner with movement ID + link"]
  D -->|Reject - required note + confirm| R["Rejected; success banner + link"]
  A --> H["Decided movements history / transactions list"]
  R --> H
  C --> T["Ticket reference: link only if role allowed;<br/>inventory_user currently blocked -> plain text"]
```

**Screens & instruction table**

| Screen | Files/screenshots | Findings → how to update | Type/Effort | Acceptance |
|---|---|---|---|---|
| `/inventory` | `inventory/page.tsx`, `StatusPill.tsx`, `ProjectionHealthPanel.tsx`, `lib/inventory-stock.ts`; screenshot `inventory-01-dashboard.png`, `Testing_doc_manual/inventory_screenshots/02-inventory-dashboard.png` | Clearly separate **Pending approvals** (movements awaiting decision; count + age + open first) from **Stock overview** (existing dashboard/availability data; low-stock/out-of-stock badges using status matrix); proposed stock values shown labelled (e.g., "Used −3 nos (proposed)") instead of bare `-3`; search field (material search Needs backend A2 if unsupported); keep links to materials/receipts/transfers/cycle counts/holds/locations; loading/empty/error; responsive. | FE M (+BE search) | Pending vs stock clear; proposed numbers understandable; low-stock visible; no dead links. |
| `/inventory/[id]` | `inventory/[id]/page.tsx`, `MaterialDecisionForm.tsx`, `DecisionForm.tsx`, `AttachmentGrid.tsx`, `StatusPill.tsx`; screenshots in `Testing_doc_manual/inventory_screenshots/` (adjustment submitted/approved/rejected, hold error) | Two-column layout: evidence (slip photo, zoom/thumbnails) + entered movement fields; right sticky decision panel with **Stock preview** block (current on-hand, change labelled by movement type, projected after approval; negative/override warning if applicable; if API cannot provide → Needs backend A6); Approve confirmation (extra confirm for negative/override), Reject requires comment + confirmation (inline validation, text preserved); movement type labels title-cased ("Used", "Received"); ticket link only for allowed roles (A9 decision; currently show plain reference for inventory_user); after decision show success summary/confirmation with ID + link to history/decided movements (verify existing transactions list for history A8); responsive ≤900px; loading/error. | FE L (+BE A6/A8) | Slip vs entry comparable; stock after approval visible; reject safe; labels readable; success feedback links; history findable; responsive. |

---

### Phase 6 — Inventory operations flows (web, sub-flow one at a time)

Run each sub-flow separately with the same prompt skeleton, replacing the
screen list. Do not bundle sub-flows.

```mermaid
flowchart LR
  subgraph SG6A["6A Materials master"]
    A1["Material list"] --> A2["New / Edit form"]
    A2 --> A3["Detail + stock"]
  end
  subgraph SG6B["6B Receipts"]
    B1["Receipts list"] --> B2["New receipt form<br/>supplier + lines + serials"]
    B2 --> B3["Submit -> stock updated / errors inline"]
  end
  subgraph SG6C["6C Transfers"]
    C1["Choose source/destination"] --> C2["Add items/qty"] --> C3["Dispatch"] --> C4["Receive -> closed"]
  end
  subgraph SG6D["6D Cycle counts"]
    D1["Create session"] --> D2["Blind count sheet"] --> D3["Submit variance summary"] --> D4["Closed"]
  end
  subgraph SG6E["6E Holds / Locations / Stock movement"]
    E1["Create/release hold"] --> E1b["Insufficient stock error inline"]
    E2["Location create/edit active/inactive"]
    E3["Stock movement form sections + errors"]
  end
```

**Sub-flow prompt template:**
```text
Phase 6<sub-letter> - Inventory operations: <sub-flow name>. Design ONLY these
screens: <routes>. Read the page/component files and screenshots listed below,
plus components/ui primitives and lib/format.ts. Apply the common form/table
standards from Phase 0: labels above fields, required markers, sections,
2-column desktop / 1-column <=900px, inline errors, Save/Cancel consistent,
status badges per matrix, confirm destructive actions, loading/empty/error.
Preserve every field, validation and action. Flag any sorting/search needing
backend. Deliver per output contract and stop.
```

| Sub-flow | Screens | Specific updates |
|---|---|---|
| 6A Materials master | `/inventory/materials`, `/new`, `/[id]`, `/[id]/edit` | Table: filters/search/status, numbers/₹ right-aligned, stock status badges (existing availability data), row actions, sort arrows only if backend supports (A14); MaterialForm sections (Basic details, Category/unit/part number, Pricing & tax/cost, Stock/minimum/location, Image) with inline errors and preview; preserve existing fields. |
| 6B Supplier receipts | `/inventory/receipts` | Filter bar/status/date; receipt form sections (supplier/reference, material lines, quantity/serials when serialised) with inline errors (see manual screenshots 17/25 serial qty errors); success state with link. |
| 6C Stock transfers | `/inventory/transfers`, `/new`, `/[id]` | `TransferWizard`: visible step progress, clear source/destination, item rows validation, confirmation summary dialog before dispatch; detail shows status timeline and dispatch/receive/cancel confirmations. |
| 6D Cycle counts | `/inventory/cycle-counts`, `/new`, `/[id]` | Status badges per matrix; blind sheet readable with counted/variance indicators (colour+icon+text); submit confirmation summarises variance; admin close/cancel confirmations; empty/loading/error. |
| 6E Holds, locations, stock movement | `/inventory/holds`, `/inventory/locations`, `/inventory/new` | Hold release confirmation + insufficient stock error placement inline; location active/inactive badge; stock movement form sections, inline errors, consistent actions. |

---

### Phase 7 — Commercial flow (web)

**Copy-paste prompt:**
```text
Phase 7 - Commercial flow. Design ONLY /commercial (register),
/commercial/approvals, /commercial/quotations/new, /commercial/quotations/[id]
and /commercial/finance-export. Read those pages, QuotationForm.tsx,
QuotationPickerField.tsx, QuotationLifecycleActions.tsx, ReleasePanel.tsx,
PurchaseOrderForm.tsx, PurchaseOrderApproveForm.tsx, ApprovalDecisionForm.tsx,
StatusPill.tsx, CommercialNav.tsx, lib/format.ts, domain/types.ts, screenshots
commercial-01..10 in screenshots/web, and backend commercial read-only.
Preserve pricing/GST/masking/roles exactly. Deliver per output contract.
```

**Flow diagram:**

```mermaid
flowchart TD
  QN["New quotation form"] --> QD["Quotation draft"]
  QD --> SUB["Submitted for approval"]
  SUB --> INBOX["Commercial approvals inbox"]
  INBOX -->|Approve| CA["commercial_approved"]
  INBOX -->|Reject with reason| RJ["rejected"]
  CA --> STK["Inventory verification of stock"]
  STK -->|Issue| ISS["issued"]
  ISS -->|Send to customer| SENT["Delivery events"]
  ISS -->|Accept| ACC["accepted"]
  ISS -->|Reject| CUST_REJ["rejected"]
  ISS -->|Amend -> new version| QD
  ISS --> PO["Purchase order"]
  PO --> APR["PO approve"]
  APR --> REL["Part releases / reverse"]
  REL --> FIN["Finance export / outbox report"]
```

**Screen updates:** consistent status badges+timeline; quotation form
sections (Customer/centre/ticket; Line items table with Service from
**Services** catalogue vs Part from Materials, right-aligned ₹/GST/totals;
sticky totals panel; context description/attachments; terms); register
filters + sort flags (A14) + row links; approvals inbox cards/rows with
confirm + required reason; quotation detail lifecycle action groups with
confirmations for irreversible/release/reverse; finance export/outbox states
and badges. All frontend; preserve existing pricing/masking/role gates.

---

### Phase 8 — Master data, admin & insight flows (web, sub-flows 8A–8D)

Run sub-flows separately.

```mermaid
flowchart TD
  subgraph SG8A["8A Master catalogue"]
    S1["Service types admin"] --> S2["Services / service catalogue admin"]
  end
  subgraph SG8B["8B Models & equipment"]
    M1["Catalogue models"] --> M2["Model review queue"]
    M2 --> M3["Equipment history"]
    M4["Bulk import: upload -> dry run -> confirm -> result"]
  end
  subgraph SG8C["8C Administration"]
    U1["Users"] --> U2["Teams"] --> U3["Configuration read-only"]
  end
  subgraph SG8D["8D Insight"]
    R1["Reports Visits/Materials + exports"] --> A1["Audit viewer/export"]
    N1["Notification inbox/outbox"]
  end
```

**Key screen-specific fixes:**
- `/admin/service-types`: fix overlapping/cramped rows shown in
  `screenshots/current-issues/service-types-overlap-1.png` and `-2.png` —
  stable column grid (code, label, Active, requires-approval, checklist,
  actions), wrapping, no truncation, consistent badges; sectioned create/edit
  form.
- `/admin/services` (Service Catalogue): clarify title/subtitle vs Service
  types; table columns code, name, SAC/HSN, standard charge ₹, GST %, active,
  history; sectioned form with inline validation for code/name/charge/GST/SAC.
- `/admin/teams`: fix `screenshots/current-issues/web-teams-page-state.png` —
  constrained form width, team cards/rows with member count and edit actions,
  manager select clear.
- Other admin/report/audit/notification screens: apply common header, table,
  form, status badges, loading/empty/error, filters/export states; no new
  calculations/API.

---

### Phase 9 — Android field app flows

Run 9A–9E separately. Prompt skeleton: "Phase 9<letter> — Android <flow>. Design
ONLY <screens>. Read MainActivity.kt routes, ViewModels and screens listed
below, `core/ui/theme/*`, `ui/components/AnitaComponents.kt`, and screenshots
`screenshots/mobile/*`. Use Material 3 + Manrope + existing Material icons;
48dp touch targets; edge-to-edge safe areas; keyboard/IME handling; preserve
ViewModels/API/offline/sync/navigation logic. Deliver per output contract."

```mermaid
flowchart TD
  L["Login"] --> S["Settings: Server URL + Test connection"]
  S --> H["Home"]
  H --> CAP["Capture centre / OCR"]
  CAP --> CR["Centre review form"] --> SUB["Submit proposal"]
  SUB --> PROP["Proposals list / detail / resubmit"]
  H --> SC["Service centre search"] --> CD["Service centre / equipment"]
  CD --> NT["New ticket: Service Type + notes"]
  NT --> ML["My tickets / Tickets list"]
  ML --> TD["Ticket detail"]
  TD --> AM["Add material + replacement photo"]
  TD --> TC["Ticket quotations / Quotation / PO forms"]
  TD --> CV["Complete visit: outcome + notes"]
  CV --> SR["Service report PDF / share"]
  TD --> NL["Notifications / history"]
```

| Sub-phase | Screens | Required updates |
|---|---|---|
| 9A Foundation + entry | `core/ui/theme/*`, `ui/components/AnitaComponents.kt`, `LoginScreen`, `SettingsScreen`, `FieldHomeScreen` | Refine tokens/components consistent with web; Login validation/show password/errors; Settings keyboard-safe (`imePadding`), clear connection status badge (icon+text), **fix `screenshots/current-issues/mobile-settings-url-keyboard.png`**; Home: bottom-navigation concept for existing destinations only (approval A16), ≥48dp targets, primary action clarity. |
| 9B Centre capture | `CaptureScreen`, `CentreReviewScreen`, `CentreForm`, `ProposalsScreen`, `ProposalDetailScreen`, resubmit screens | Clear OCR stages/retry/error; form sections, labels above, inline errors, keyboard padding, sticky save/cancel, scroll to first error; proposals cards with status badges + sort option + empty/loading/error. |
| 9C Service visit/tickets | `ServiceCentreSearchScreen`, `ServiceCentreScreen`, `EquipmentForm`, `EquipmentReviewScreen`, `NewTicketScreen`, `TicketsScreen`, `TicketDetailScreen`, material screen/form + barcode, `CompletionScreen`, `ServiceReportScreen`/`PdfPages`, replacement evidence card | **Fix stuck loading in My tickets (`screenshots/current-issues/mobile-my-tickets-loading.png`)** → loading timeout + error + empty + Retry; ticket cards with status badges, sort; New ticket service-type picker clarity (Service types only), required fields; Ticket detail summary/status/next action, sections; material add qty/condition/serials validation, replacement photo requirement clear; completion outcome cards + notes/follow-up; service report status/actions; replacement evidence card clear attach/replace/remove. |
| 9D Commercial (Android) | `TicketQuotationsScreen`, `QuotationFormScreen`, `QuotationDetailScreen`, `PurchaseOrderFormScreen`, `PurchaseOrderDetailScreen` | Status badges, line item readability, money fields masked/right-aligned, totals summary, confirm dialogs, loading/empty/error; preserve role masking/server pricing. |
| 9E Other mobile | Login OIDC path, Settings account/sign-out, notifications/history, barcode scanner | Consistent states/feedback; permissions/error visuals only. |

---

### Phase 10 — Synthesis, usability testing, accessibility audit & rollout

**Prompt (mirrors review Prompt 7):**
```text
Phase 10 - Synthesis. Using the approved findings/designs for all completed
phases, produce:
1) Top 10 problems ranked by user impact with effort (S/M/L).
2) Quick wins (<1 day) listed separately from larger redesigns.
3) Final sitemap + menu and landing page per role (existing routes; no new
   menu routes without approval).
4) Redesigned flows and wireframes for the three core jobs: approve a centre,
   approve a visit, approve a material movement - showing manager<->inventory
   hand-off and the materials-pending completion gate.
5) Short style guide: typography, spacing, colour, status words/colours,
   buttons, tables, states, wording, date/currency conventions.
6) Usability test plan with >=5 real users: tasks, success rate, time on task,
   ease-of-use score - before (baseline captured in Phase 0) vs after.
Also run accessibility audit checklist (axe, keyboard, contrast, focus,
labels, status not colour-only) and regression gate list (web typecheck/lint/
test/build + targeted Playwright/axe; Android assembleDebug + unit tests;
repo checks). Do not implement code; deliver per output contract.
```

```mermaid
flowchart LR
  D["Approved phase designs"] --> B["Implement in dev<br/>flow by flow"]
  B --> T["Web: typecheck/lint/test/build/e2e/axe<br/>Android: assembleDebug + unit tests"]
  T --> V["Visual QA 1440/1366/900 + 360dp<br/>screenshots before/after"]
  V --> S["Optional sync testing: sync_to_testing.ps1 -Rebuild"]
  S --> U["Usability test >=5 users<br/>baseline vs after"]
  U --> F["Feedback fixes"]
  F --> G{"Sign-off"}
  G -->|no| B
  G -->|yes| R["Release / next phase"]
```

**Measures of success (confirm baseline in Phase 0):** stakeholder approval,
consistency score against design-system checklist, task success/time/ease on
core tasks (approve centre, approve ticket, decide material, find centre,
raise ticket, record receipt/transfer/cycle count), accessibility pass, no
regression in tests/contracts/permissions, fewer UI bugs.

---

## 5. Backend / API / product-decision register (requires approval)

Mark statuses as you decide: `Proposed / Approved / Rejected / Verify`.

| ID | Need | Screens | Type | Source | Status |
|---|---|---|---|---|---|
| A1 | Phone search for centres (name/code search exists; phone needs backend; district/PIN filters + paging already backend-supported per checklist note — verify) | `/centres` | Backend | Review "For developer", P4-1 | Proposed |
| A2 | Text search in queues (centre approvals, tickets, materials) | `/queue`, `/tickets`, `/inventory` | Backend | Review "For developer", P3-2, P5-4, P6-7 | Proposed |
| A3 | Oldest-first sorting / allow-listed `sort` params for queues/tickets/material lists | `/queue`, `/tickets`, `/inventory` | Backend | Review "For developer", P3-1, P5-4 | Proposed |
| A4 | Confirm paging/cursor support for lists capped at 100; wire frontend where backend supports | Multiple lists | Verify / FE or BE | P3-1, P4-2, P5-4 | Verify |
| A5 | Phone normalization: UK number without `+44`; 10/11-digit heuristic for India | `/login`, users | Backend (guidance FE first) | P2-3 | Proposed |
| A6 | Before/after stock preview on movement detail (check derivability; likely needs read-only projection field or existing balances) | `/inventory/[id]` | Backend or FE compute | P6-1 | Verify |
| A7 | Visits / equipment / change-history links on centre detail (verify existing endpoints/filters) | `/centres/[id]` | Verify / Backend if gaps | P4-3 | Verify |
| A8 | Decided material movements history/list/filter (verify transactions list supports status/history or add) | `/inventory` | Verify / Backend | P6-3 | Verify |
| A9 | `inventory_user` opening ticket from material movement lands No access — keep link hidden/plain or grant permission (authorization decision) | Ticket links from material detail | Decision (+BE) | P6-5 | Decision |
| A10 | Accounts created by registration/CLI show implicit `field_visitor` under name (verify Batch 56 effect; seeding/auth default policy) | User caption, users admin | Decision / Backend | P1-5 | Verify |
| A11 | Accounts role sitemap/pages finalisation | Commercial flow | Verify with PO | Prompt 0 | Verify |
| A12 | Forgot-password flow (none today) — help copy only or add reset feature | `/login` | Decision / Backend | P2-5 | Decision |
| A13 | Timezone display confirmation (default Asia/Kolkata; verify backend timestamps timezone-aware) | All screens | Decision / FE likely | Across-app finding | Proposed |
| A14 | Sorting for all remaining tables (allow-listed `sort` + keyset cursor per sort), phase wise | Tickets, commercial, inventory lists, masters, users, teams, audit, notifications | Backend approval gate | Brief sorting rule | Proposed |
| A15 | Admin Dashboard route/menu + pending overview (only if PO approves new route; otherwise enrich existing role landings) | Home/landings | Decision | Brief / Prompt 1 | Decision |
| A16 | Android bottom navigation approval (existing destinations only) | Android shell | Decision | Brief | Decision |

---

## 6. Checklist mapping (all 39 items → phase; fill Verify result in Phase 0)

| ID | Checklist finding (from owner answer key) | Phase | Verify result (Fixed/Open/Needs BE) |
|---|---|---|---|
| P1-1 | field_visitor, inventory_user, website_admin land on No access | 0 verify / 1 | |
| P1-2 | All four menu links show to every role; no overview page or pending count | 0 verify / 1 | |
| P1-3 | Role/page access matches role table | 0 verify / 1 | |
| P1-4 | Waiting work labels Pending/Pending Approval/Proposed; menu "Approvals" vs "Centre approvals" | 0 glossary / 1,2,4 | |
| P1-5 | Accounts created by registration/CLI show "Field visitor" under name | 0 verify / 1 / A10 | |
| P2-1 | "Sign in with another account" on No access returns to No access; only sidebar Sign out works | 1 | |
| P2-2 | Wrong password clears phone number | 1 | |
| P2-3 | UK number without +44 fails; 10/11-digit numbers treated Indian | 1 guidance / A5 | |
| P2-4 | Missing page shows bare 404 | 1 | |
| P2-5 | Headline covers centres only; example +91; no show-password or forgot-password help | 1 / A12 | |
| P2-6 | No access tells inventory/website users to ask for other roles | 1 | |
| P3-1 | Newest requests first; oldest at bottom and drop after 100 | 0 verify / 2 / A3,A4 | |
| P3-2 | No search, sort or paging in centre approvals | 2 / A2,A3,A4 | |
| P3-3 | At 1440×900 Approve on screen but Possible duplicates below fold; at 900px Approve far down | 2 | |
| P3-4 | Approve/Reject act at once; return note checked only after submit | 2 | |
| P3-5 | Update request says "This looks like a new centre" under Possible duplicates | 2 | |
| P3-6 | Update request has no submission link and no evidence in test data | 2 | |
| P3-7 | Likely duplicate offers only Approve/Return/Reject; reasons read "name token overlap 1.00" | 2 | |
| P3-8 | Empty values centred, break table row lines (`empty` CSS collision) | 2 | |
| P3-9 | Success banner names no request and links to no record | 2 | |
| P3-10 | Submission page repeats fields/evidence; breadcrumb sends website_admin to No access | 2 | |
| P4-1 | Search matches name only; phone, district and PIN return nothing | 3 / A1 | |
| P4-2 | No filters, sorting or paging; 100 limit | 0 verify (sort exists?)/3 | |
| P4-3 | No visits, equipment or change history linked; only link back to list | 3 / A7 | |
| P4-4 | Address before contact; internal ID, version, "confirmed" unexplained | 3 | |
| P5-1 | Returned visit shows "Awaiting Information" while approval state says "Returned" | 0 glossary / 4 | |
| P5-2 | No Returned or Rejected filter; only under All | 4 | |
| P5-3 | Reject needs no note or confirmation | 4 | |
| P5-4 | No search; newest first; 100 limit | 4 / A2,A3,A4 | |
| P5-5 | Materials on a visit are not links | 4 / A9 | |
| P5-6 | One long column; coordinates with no map link | 4 | |
| P6-1 | Movement page shows no before and after stock | 5 / A6 | |
| P6-2 | "Proposed" in stock table is bare signed number such as -3 | 5 | |
| P6-3 | A decided movement leaves the page; no history list | 5 / A8 | |
| P6-4 | Reject needs no note or confirmation | 5 | |
| P6-5 | Ticket link sends inventory_user to No access | 5 / A9 | |
| P6-6 | Movement type shows lowercase "used" | 5 | |
| P6-7 | No search or low-stock signal | 5 / A2 | |
| Across | Dates set no time zone → server clock, no zone | 0 decision / all phases / A13 | |
| Dev-1 | Backend supports district & PIN filters for centres and paging for lists → frontend work only | 3 | |
| Dev-2 | Phone search, text search in queues and oldest-first sorting need backend changes | A1–A3 | |

---

## 7. LLM self-review rubric (score before delivering; 1–5 each)

| Criterion | What good looks like |
|---|---|
| Grounding in real code | Every screen uses real route/fields/labels/actions read from source; no invented features or fields |
| Checklist handling | Every relevant checklist item marked verified (Fixed/Open/Needs BE) with evidence |
| Flow clarity | Mermaid flow diagram matches the step-by-step screens/tasks; roles/hand-offs clear |
| Visual system adherence | Uses approved pine/teal tokens, fonts, spacing, radius, icons, components; no prohibited styles/dependencies |
| States completeness | Loading, empty, error, success, disabled/read-only, confirmation states specified for every screen |
| Action safety | Irreversible/destructive actions have confirmation; required notes validated inline; action position reachable (1440/1366/900) |
| Accessibility | WCAG 2.2 AA: contrast, focus, keyboard, labels, status colour+icon+text, 48dp mobile |
| Responsiveness | 1440×900, 1366×768, ~900px web; 360dp, keyboard/safe areas Android |
| Wording & data formatting | Canonical terminology, plain-language labels, IST date/time + zone, ₹/number alignment, no raw enums/internal jargon |
| Feasibility & backend honesty | Plain CSS/Compose buildable; backend-required items clearly flagged (Appendix A), no fake client-side workaround |
| Deliverable completeness | All §0.3 files created and referenced; findings table, backend requests, open questions included |
| Scope discipline | No live code edits, no new routes/menu/dependencies/fake data; one flow only |

**Threshold:** average ≥4 and no score of 1; if any criterion <4, revise before
delivering. Include scores and notes in `05_self_review.md`.

---

## 8. Screenshot index

- **Current issues:** `UxDesigner brief/screenshots/current-issues/`
  `service-types-overlap-1.png`, `service-types-overlap-2.png`,
  `web-teams-page-state.png`, `mobile-settings-url-keyboard.png`,
  `mobile-my-tickets-loading.png`
- **Web references:** `UxDesigner brief/screenshots/web/` — login, queue,
  centre detail, tickets list/detail, commercial register/new quotation/
  approvals/detail/finance export, inventory dashboard/materials/new/detail/
  edit/receipts/transfers/transfer-new/locations/record-stock/holds/cycle
  counts, master models/service-types/services/model-review/equipment-history/
  import/audit, reports visits/materials, notifications, admin users/teams/config.
- **Mobile references:** `UxDesigner brief/screenshots/mobile/` — login, home,
  settings, capture, centre review, proposals, service centre search, new
  ticket, ticket detail, add material, my tickets, complete visit, service
  report, replacement photo, quotation form/detail.

---

## 9. Definition of Done (per screen implementation, after design approval)

- [ ] Design matches approved tokens/components/wireframe; all copy follows glossary.
- [ ] Checklist findings for screen verified fixed or closed with evidence.
- [ ] Existing buttons/forms/tables/links/API calls/routes/permissions/validations unchanged and verified (manual + tests).
- [ ] Loading, empty, error, success, disabled states present.
- [ ] Keyboard/focus/labels/contrast/status-not-colour-only verified.
- [ ] 1440×900, 1366×768, ~900px (web) and 360dp/keyboard/safe areas/48dp (Android) verified.
- [ ] Dates/timezone, ₹, numbers, statuses consistent with §2.3.
- [ ] No new dependencies/routes/menu/fake data; backend changes only if approved.
- [ ] Web checks pass: `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`, targeted Playwright/e2e + axe; Android build + unit tests pass; repo contract checks unchanged.
- [ ] Before/after screenshots + changed-files list + phase log recorded.
