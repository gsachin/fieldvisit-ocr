# UX Screen Update — Master Plan (Flow-wise, LLM-Ready) v2.1

**Folder:** `D:\Guruji\fieldvisit-ocr-local\UIUX_Design_update`  
**Prepared:** 2027-01-01  
**Updated:** 2027-01-01 (v2.1 — UX Designer response to PO, Product Architect and Android Tech Lead reviews)  
**Supersedes:** `UX_Master_Plan_Flowwise_LLM_v2.0.md` (reviewed draft) and `UxDesigner brief/UX_Screen_Update_Plan_Phasewise_v1.0.md`  
**Review dispositions & feedback:** `Reviews/04_UX_Designer_Response_to_Reviews_v1.0.md`  
**Use this document by giving it to a mid-level LLM (or a developer) one phase at a time.**  
**Status:** Planning/design instructions only. No live application code has been
changed by creating this plan. Phase 0 design work may start after the PO
confirms the review decisions listed in the UX Designer response; **no
implementation starts until each phase's preview is approved.**

### What changed in v2.1 (quick summary)

- Integrated all accepted points from `Reviews/01_Product_Owner_Review_UX_Design_Plan_v1.0.md`, `Reviews/02_Product_Architect_Review_UX_Design_Plan_v1.0.md` and `Reviews/03_Android_Tech_Lead_Review_UX_Design_Plan_v1.0.md`.
- Added **current-state truth** (prefilled Appendix B, corrected Appendix A,
  §2.6 "already implemented — preserve/verify only") so the LLM does not
  rebuild existing features or request backend work that exists.
- Added **§4.0 cross-phase engineering guardrails** (CSS/tokens, shell &
  breadcrumbs, forms/server actions, permissions, sorting contract,
  verification, performance, privacy).
- Fixed plan hygiene: 41 checklist items (not 39), "Phase 0 sample previews"
  naming, owners column in Appendix A, exact file/composable mapping.
- Rewrote **Phase 9 (Android)** from the Android Tech Lead review: 23 routes,
  no non-existent notifications/history, A16 bottom-nav gate, shared
  keyboard/IME pattern, My tickets state contract, token/component decisions,
  exact files, legacy screens out of scope, verification commands.
- Added measurable success measures, documentation update pack (Phase 10),
  data-privacy rule (no real data/secrets/tunnel URLs in previews/external
  sharing), and register items A17–A19.
- Points not accommodated (with reasons and owner actions) are recorded in
  `Reviews/04_UX_Designer_Response_to_Reviews_v1.0.md`.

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
  buttons, menu items, API calls or business rules. Cite the source file/line
  or screenshot for every claim about current behaviour.
- **Verify before you fix.** The owner checklist (`ux-review-checklist.md`)
  was written against an older commit (`4fbebff`). Appendix B in this plan is
  **prefilled** with code-verified evidence from the three reviews, but you
  must still confirm it against current code and state **Open**,
  **Already fixed** or **Needs backend**, with evidence.
- **If it already exists, only visually align/polish it.** Never rebuild an
  existing feature, never re-add something already implemented, and never
  claim something is missing without checking §2.6 and current code.
- **Evidence or "Unverified — needs human".** If you cannot read the relevant
  file/screenshot (for example no repo access), mark the item
  **"Unverified — needs human"**; do not guess or invent. All design claims
  must be traceable to the evidence pack or repo.
- **Data privacy:** never use production data, real customer/centre records,
  credentials, tokens or tunnel URLs in previews, screenshots or prompts to an
  external LLM/designer. Use **SAMPLE DATA** only and a neutral example URL
  (e.g., `https://api.example.com`). Redact/retake screenshots that contain
  tunnel URLs or internal real data before external sharing.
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
  sorting actually works across all records, server-side. Today `/centres`
  has server-driven sort (`DataTable.tsx` + `GET /v1/centres` allow-list) and
  `/queue` already supports `order=oldest|newest`, `q`, `cursor` and counts.
  Any other list sorting is **Needs backend** (Appendix A14: allow-listed
  `sort` param + keyset cursor + contract update) and must wait for approval.
  Never present client-side sorting of the loaded page as full-table sorting.
  On Android, lists are cards with no sort/search API: **no sort option on
  Android lists unless A17 is explicitly approved**.
- **Brand:** keep existing Anita Medical pine/teal identity (web `#0B5D4F`,
  Android Pine `#0B4F45`, paper/surface greys; fonts Instrument Sans + IBM Plex
  Mono on web, Manrope on Android). Do not use `#1F4E79`. Avoid purple-blue
  gradients, glassmorphism, glow effects, emoji icons, oversized headings,
  very rounded cards, too many colours and decorative filler. **Android
  exception (Phase 9A):** cards/HeroCard become flat or subtly tinted with a
  12dp corner radius component-locally; existing Material 3 field/button/
  dialog/sheet shapes from `AnitaTheme` stay until a separate full-app audit
  (do not rewrite global `AnitaShapes` in 9A).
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
The end user is the priority: field engineers working outdoors/one-handed and
office users doing daily approvals. Clarity, task completion, safety and
accessibility beat decoration.

Hard rules:
- Visual/usability redesign only. Do not change functionality, API calls, DB,
  business logic, validations, routes, permissions, field names or handlers.
- Do not edit live app code. Write only preview/spec files under
  UIUX_Design_update/previews/<phase>-<flow>/.
- No new dependencies, routes, menu items or fake data; label SAMPLE DATA.
  No credentials, tokens, tunnel URLs or real customer/centre records in
  previews or screenshots; use neutral example URLs.
- Verify before designing: already-implemented items are verify/polish only;
  never rebuild or claim missing. If you cannot verify, write
  "Unverified - needs human" instead of guessing.
- Sorting beyond existing server-supported sorting (/centres sort, /queue
  oldest/newest) is "Needs backend" - flag and wait. Never present
  client-side sorting of a loaded page as full-table sorting. No sort on
  Android lists unless A17 is approved.
- Statuses always colour + icon + text. WCAG 2.2 AA. Test 1440x900, 1366x768
  and ~900px wide web; Android 360dp, >=48dp targets, safe areas/keyboard,
  light and dark theme.
- Use the canonical terminology/status list in this plan (proposed pending PO
  decisions D1/D2; keep current labels until approved).
- If information is missing, state "ASSUMPTION:" instead of inventing facts.
- End every reply with: files created, checklist items resolved/verified with
  evidence, backend items added, open questions, and a self-review score using
  the rubric in section 7. Then STOP and wait for approval.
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

Output rules:

- Preview HTML files are **self-contained static artifacts** (plain HTML/CSS/SVG)
  and must never be imported by app routes/builds or add runtime dependencies.
- Every checklist status and current-behaviour claim cites evidence
  (file:line or screenshot); use `Unverified — needs human` when not verifiable.
- No real data, secrets or tunnel URLs in any output; label `SAMPLE DATA — not
  real records`.
- If repo access is unavailable, work only from the supplied Phase 0 evidence
  pack and list every item that still needs human verification.

In the chat reply, summarise the same and list created files. **Do not modify
live code and do not proceed to the next phase until the user approves.**

### 0.4 Reference file map (paths relative to repo root `D:\Guruji\fieldvisit-ocr-local`)

- Product brief/personas/journeys/screens: `UIUX_Design_update/UxDesigner brief/UX_Design_Brief_Anita_Field_Service_v1.0.md`
- Design rules & earlier plan: `UIUX_Design_update/01_UIUX_Redesign_Prompt_v1.0.md`, `UIUX_Design_update/02_UIUX_Redesign_Plan_v1.0.md`
- Owner review prompt pack: `UIUX_Design_update/UxDesigner brief/sachin_prompt/ux-review-prompt.md`
- Owner checklist (answer key; historical): `UIUX_Design_update/UxDesigner brief/sachin_prompt/ux-review-checklist.md`
- Screenshots: `UIUX_Design_update/UxDesigner brief/screenshots/{current-issues,web,mobile}/` (also `UIUX_Design_update/screenshot/` and root PNGs)
- Status colour request: `UIUX_Design_update/UxDesigner brief/attachments/Build5-status-colour-requests.docx`
- Reviews and dispositions: `UIUX_Design_update/Reviews/01_Product_Owner_Review_UX_Design_Plan_v1.0.md`, `02_Product_Architect_Review_UX_Design_Plan_v1.0.md`, `03_Android_Tech_Lead_Review_UX_Design_Plan_v1.0.md`, `04_UX_Designer_Response_to_Reviews_v1.0.md`
- Web code: `dashboard/app/(app)/**/page.tsx`, `dashboard/components/**`, `dashboard/components/ui/**`, `dashboard/app/globals.css`, `dashboard/app/layout.tsx`, `dashboard/app/login/**`, `dashboard/domain/access.ts`, `dashboard/lib/format.ts`, `dashboard/app/api/**`
- Android code: `android/app/src/main/java/com/anitamedical/fieldvisit/MainActivity.kt`, `ui/**` (`ui/auth/LoginScreen.kt`, `ui/settings/SettingsScreen.kt`, `ui/home/FieldHomeScreen.kt`, `ui/service/ServiceScreens.kt` + `ServiceViewModel.kt`, `ui/components/AnitaComponents.kt`, `ui/inventory/*`, `ui/completion/*`, `ui/commercial/*`, `ui/proposals/*`, `ui/report/*`), `data/ApiClient.kt`, `data/FieldApi.kt`, `data/FieldRepository.kt`, `sync/SyncWorker.kt`, `db/*`, `core/ui/src/main/java/.../theme/*`
- Backend read-only reference (do not modify): `backend/app/api/v1/*.py`, `backend/app/api_schemas/*.py`, `backend/app/db/models/*.py`
- Verification commands (only when implementing, not design): web — from `dashboard/`: `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`, `npm run test:e2e`; Android — from `android/`: `.\gradlew.bat :app:assembleDebug`, `.\gradlew.bat :app:testDebugUnitTest` (Android lead confirms exact task name; repo has 20 JVM tests, no instrumentation tests); repo checks in `scripts/` (`check_openapi_contract.py --strict`, `check_api_contract_registry.py`, `check_architecture_boundaries.py --strict-modules`, `check_pii.py --all`, `check_contract_parity.py`, `update_doc_counts.py --check`, `generate_service_openapi.py --check`).

---

## 1. Unbiased review of the existing folder documents (why v2.0 changed) and v2.1 review integration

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
| 7 | Some old-review findings were not mapped to phases/screens in earlier docs, and backend-needed items were scattered in prose. | Missed items / hidden API dependencies. | Appendix B maps all **41** checklist rows to phases (count corrected in v2.1); Appendix A consolidates backend/API/product-decision approvals. |
| 8 | Old review (Prompt 0–6) covers only 5 web areas (navigation, login, centre approval, centre directory, tickets, materials/stock). It omits commercial, inventory operations (receipts/transfers/cycle counts/holds/locations), master-data admin pages, reports/audit/notifications and all Android screens. | An LLM relying only on the review prompt would ignore most of the product. | Phases 6–9 add these flows using the brief + code; priority stays with core review flows. |
| 9 | Unsupported assumptions existed in the brief (user age/tech comfort, business goal, reference apps, timeline/budget, IST timezone). | Could be quoted as fact. | §2.4 lists facts vs assumptions; timezone display rule marked "default proposal — confirm". |
| 10 | Screenshot references in v1 plan were text-only; the brief has images but a standalone LLM prompt might not view them. | Designer may miss current visual defects. | Each screen section names the exact screenshot path(s); §8 has screenshot index; previews must reference them. |
| 11 | v1 plan included both "no new routes/menu items" and "summary dashboard sample"; without clarifying, LLM might add a dashboard route. | Risk of scope creep. | Repeated guardrail: Admin Dashboard sample is **preview-only concept**; adding any route/menu requires written approval (Appendix A A15). |
| 12 | Old review prompt asks for plain CSS/Next.js and WCAG 2.2 AA but no explicit "verify current code first" or output format. | Inconsistent depth of LLM output. | Enforced in §0 system prompt + output contract + rubric. |

### 1.1 Review integration in v2.1 (UX Designer disposition summary)

v2.1 is the UX Designer response to the three independent reviews in `Reviews/`:

| Review | Reviewer | Verdict | How v2.1 handles it |
|---|---|---|---|
| `01_Product_Owner_Review_UX_Design_Plan_v1.0.md` | Product Owner | Conditionally approved | All 8 PO comments accepted/partially accepted in the plan; PO decisions D1–D12 remain PO-owned and are listed as Phase 0/1 gates; measurable acceptance, documentation pack and 41-row verification added. |
| `02_Product_Architect_Review_UX_Design_Plan_v1.0.md` | Product/Solution Architect | Conditionally approved | AR-01…AR-12 accepted into §2.6, §4.0, §6, §9 and phase tables; engineering ownership boundaries (CSS mechanics, backend contracts, test task names) recorded in the response. AR-08 route count corrected (23, not 22). |
| `03_Android_Tech_Lead_Review_UX_Design_Plan_v1.0.md` | Android Tech Lead | Conditionally approved | AT-01…AT-12 accepted into §2.5 and Phase 9 rewrite; two boundaries kept (global shape-token rewrite not in 9A; slow-load timeout value owned by Android dev) with reasons in the response. |

Point-by-point dispositions, reasons for anything not accommodated and the
actions required from PO/Architect/Android lead/other reviewers are in
`Reviews/04_UX_Designer_Response_to_Reviews_v1.0.md`.

### 1.2 Assumptions that still need confirmation (do not treat as fact)

- User age/tech comfort and business goal in the brief — assumed.
- Timezone display: code already formats in **Asia/Kolkata (IST)** via `formatDateTime` + UTC tooltip helpers (`lib/format.ts`) — verify consistent usage/zone label (A13 reclassified as already implemented/verify).
- Status colour mapping — proposed in §2.3; **PO decision D1**; especially confirm whether `Returned` = amber (UX recommendation: action needed by engineer, not a failure) and `In progress` = info/primary.
- Canonical terminology — proposed in §2.3; **PO decision D2**; keep current labels until approved.
- Whether backend already supports phone search, material search, before/after stock, centre visit/equipment links, decided-movement history — most are now code-verified in §2.6 and Appendix A (A6/A9/A13 already implemented; A7 frontend-only pending verify; A8 verify; A1/A2/A3 remain genuine gaps); confirm remaining items in Phase 0.
- Whether adding an overview dashboard route is allowed — **PO decision D7/A15**; recommendation: no new route in this version.
- Whether Android bottom navigation is allowed — **PO + Android Tech Lead decision D8/A16**; existing destinations only, preview first, structural implementation separate.
- Whether self-registration accounts should carry `field_visitor` implicitly (P1-5) — **PO + Security/RBAC decision D5/A10**; not a UX decision.
- Timeline/budget/reference products — **not provided; PO/project management to supply** (not a UX design input).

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

**Use one term everywhere (menu, title, breadcrumb, status).** The table below
is the UX recommendation; **PO decision D2** confirms it before Phase 1/2
design approval. Until then, keep current code labels and mark proposed copy
as "pending PO D2" in previews.

| Concept | Canonical label | Avoid |
|---|---|---|
| Centre approval queue | **Centre approvals** | "Approvals" alone |
| Centre request states | **Pending**, **Approved**, **Returned**, **Rejected** | "Awaiting Information" for a returned ticket, "Proposed" overload |
| Service visits | **Service tickets** (route `/tickets`; Android "My tickets") | mixing "visits" and "tickets" in one screen |
| Ticket lifecycle display | **Pending approval**, **Approved**, **In progress**, **Returned**, **Rejected**, **Completed**, **Cancelled** (translate backend `approval_state`/`status` into this) | raw enum values, duplicate status columns |
| `service_types` page | **Service types** (ticket / visit purpose; approval + checklist; no price) | calling it Services |
| `service_catalogue` page | **Services** (billable Service Catalogue: SAC/HSN, standard charge, GST; used on quotations) | calling it Service types |
| Material movement type | **Used**, **Received**, etc. (title case labels via existing mapping) | raw lowercase enum (`used`) |
| Dates | consistent date + time with explicit zone: `01 Jan 2027, 10:30 IST` (already implemented in code via `formatDateTime`, `Asia/Kolkata`; verify consistency/zone label, A13) | server-clock times without zone |

**Status colour matrix — PROPOSED, PO decision D1 + Build5 author confirm**
(always show colour + icon + text; never colour only):

| Status family | Proposed tone | Examples |
|---|---|---|
| Success / done | Green (`StatusPill` approved tone) | Approved, Completed, Active, In stock, Match, Sent, Accepted |
| Waiting / attention | Amber (`pending` tone) | Pending, Pending approval, Below minimum, Awaiting, Dispatched, **Returned (UX recommendation: amber — action needed by engineer, not a failure)** |
| Error / negative | Red (`rejected` tone) | Rejected, Failed, Out of stock, Variance, Negative exception |
| Neutral / draft | Grey (`neutral` tone) | Draft, Not counted, No minimum set, Inactive/Non-active |
| Informational | Blue/info (`info` tone) | Issued, Inventory verified, **In progress (UX recommendation: info/primary, confirm D1)** |

UX feedback to PO for D1: `Returned` means the engineer must correct and
resubmit — it is recoverable and action-oriented, so amber with a "returned"
icon reads better than red (red implies terminal failure like `Rejected`).
`In progress` is a healthy active state and should not look like a warning or
error. Confirm both explicitly in D1.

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

### 2.5 Android screen inventory (routes in `MainActivity.kt` — current code)

The Android app has **23 `composable(...)` routes** in `MainActivity.kt`
(lines 148–457):

`home`, `capture`, `centre-review`, `proposals`,
`proposal/{proposalId}`, `proposal/{proposalId}/edit`, `settings`,
`service-centres`, `service-centre/{centreId}`,
`equipment-review/{centreId}`, `nameplate-capture/{centreId}`,
`new-ticket/{centreId}/{equipmentId}`, `tickets` (title "My tickets" for field
users, "Ticket queue" for approvers), `ticket/{ticketId}`,
`ticket/{ticketId}/quotations`, `ticket/{ticketId}/quotations/new`,
`quotation/{quotationId}`, `quotation/{quotationId}/edit`,
`quotation/{quotationId}/purchase-order/new`, `purchase-order/{poId}`,
`ticket/{ticketId}/service-report`, `ticket/{ticketId}/material`,
`ticket/{ticketId}/complete`.

- **Login and Loading are an auth gate outside the NavHost**
  (`MainActivity.kt:95-112`); login is not a route.
- `startDestination = "home"`; there is **no bottom navigation** today.
- Barcode scanning (`ui/inventory/BarcodeScannerScreen.kt`) is embedded inside
  `MaterialScreen` (`MaterialScreen.kt:104`), not a route.
- There are **no notifications or history screens/routes** on Android.
  `:feature:notifications`, `:feature:history`, `:core:navigation` and
  `:core:notifications` are empty module scaffolds (single-line
  `AndroidManifest.xml` each); live screens are in `:app`, theme in `:core:ui`.
  Do not design, reference as existing, or add notifications/history (out of
  scope, Appendix A18).
- Legacy unrouted files `ui/home/HomeScreen.kt`, `ui/review/ReviewScreen.kt`,
  `ui/detail/VisitDetailScreen.kt`, `ui/edit/EditVisitScreen.kt` are **not
  referenced** by the live app — out of scope; do not edit or delete them
  (separate Android cleanup decision).
- Exact sub-phase file/composable mapping is in Phase 9.

Full purpose/screenshots: `UX_Design_Brief_Anita_Field_Service_v1.0.md` §4.2.
(If the brief or an older review says "22 routes", this section is the
authoritative v2.1 count: 23.)

### 2.6 Already implemented — preserve, verify, polish only (do not rebuild)

Code-verified in the current branch by the PO/Architect reviews and spot
checks for v2.1. Phase 0 still confirms each with evidence; the LLM must treat
these as **existing features to polish**, never as missing.

| Area | Already in current code (evidence) | LLM action |
|---|---|---|
| Centre approvals queue search/filter/order/paging/counts | `dashboard/app/(app)/queue/page.tsx` uses `status`, `q`, `order`, `cursor`, `counts`; backend `GET /v1/change-requests` accepts `q`, `order=oldest|newest`, `cursor` and returns `counts` (`backend/app/api/v1/change_requests.py`) | Verify and style; **no backend request for queue** |
| Centre directory filters/sort/paging | `dashboard/app/(app)/centres/page.tsx` wires `q`, `district`, `pin`, `status`, `sort`, `cursor`; backend `GET /v1/centres` supports allow-listed `CENTRE_SORTS` + `total_count` (`backend/app/api/v1/centres.py`, `services/centres.py`) | Verify and polish; only **phone search** is a backend gap (A1) |
| Centre decision confirmations / duplicate ack / idempotency | `DecisionForm.tsx` has confirmation dialogs for approve/return/reject/link/reject-duplicate, duplicate acknowledgement, comment error handling, idempotency key | Verify/polish; do not rebuild |
| Duplicate score + update-specific empty copy | `MatchList.tsx` uses `scorePercent` and update-specific no-match copy | Verify; check human-readable reasons / side-by-side compare (flag raw reason text if backend still returns tokens) |
| Ticket decision note validation (client action) | `dashboard/app/(app)/tickets/[id]/actions.ts` requires note for return/reject; backend `TicketDecision.comment` is optional (`api_schemas/tickets.py`) | Verify/polish; add reject confirmation modal; backend enforcement is a PO/Backend/Security decision, not UX |
| Ticket status filter tabs | `tickets/page.tsx` has `FILTERS` (Pending approval, Approved, In progress, Completed, All) via `?status=` — **Returned/Rejected tabs missing** | Add tabs using existing backend status filter (verify frontend query schema allows returned/rejected) |
| Inventory movement stock impact / before-after / negative warning / override confirm | `dashboard/app/(app)/inventory/[id]/page.tsx` shows Stock impact card (current on-hand, proposed change, projected via `projectedStockOnHand`); override confirmation dialog in `MaterialDecisionForm.tsx` | Verify/polish; **A6 already implemented** |
| Material movement reject reason validation | `lib/material-decision.ts` (reject/withdraw reason 10–500, override reason 10–500), `MaterialDecisionForm.tsx`, `inventory/[id]/actions.ts` | Verify/polish; add explicit reject confirmation modal (A6/A9 not needed) |
| Ticket link guard on movement detail | `canOpenTicket = hasRole(session, TICKET_APPROVER_ROLES)` in `inventory/[id]/page.tsx`; link guarded lines ~645-728 | Verify no other dead link; **A9 already fixed** |
| IST dates + UTC tooltips; INR/GST helpers; status labels | `dashboard/lib/format.ts` (`formatDateTime` with `timeZone: "Asia/Kolkata"`, `formatUtcDateTime`, `utcTimestampTitle`, `formatInrFromPaise`, `formatGstPercent`, `statusLabel`, `stockStatusLabel`) | Verify consistency; **A13 already implemented** |
| Role-filtered sidebar + pending badges + ROLE_HOME | `Sidebar.tsx`, `NavLinks.tsx`, `dashboard/domain/access.ts`, `(app)/layout.tsx` pending-count fetches | Preserve; no new blocking layout API calls |
| Ticket detail panels/status/materials panel | `tickets/[id]/page.tsx` + components (visit details, completion notes, service report, materials, evidence, feedback, history, manager decision) | Verify/polish layout/readability; do not rebuild |
| Android existing features | 23 routes, `AnitaTheme` light/dark, `AnitaComponents.kt`, Room/`SyncWorker`, OIDC, replacement-evidence UI in `CompletionScreen`/`MaterialScreen`, `EndpointValidator` | Verify/polish only; see Phase 9 guardrails |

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
| 0 | Verify + design system + Phase 0 sample previews | Web + Android tokens | All (templates/components/previews only) | No — PO decisions D1 (status colours), D2 (glossary) signed off at exit | `previews/phase-00-foundation/` |
| 1 | Sign in, access, shell | Web | `/login`, `/no-access`, 404, shell/nav, role landings | A5 phone normalization, A10/D5 role caption, A12/D3 forgot password; **auth redirect/logout fix needs Security/RBAC review before implementation** | `previews/phase-01-access/` |
| 2 | Centre approval | Web | `/queue`, `/queue/[id]`, `/submissions/[id]` | **None for queue** — search/filter/order/cursor/counts already exist (verify only); flag only human-readable duplicate reasons if backend returns raw tokens | `previews/phase-02-centre-approval/` |
| 3 | Centre directory | Web | `/centres`, `/centres/[id]` | A1 phone search (only backend gap); A7 related links = FE-only pending verify (APIs exist) | `previews/phase-03-centre-directory/` |
| 4 | Service tickets | Web | `/tickets`, `/tickets/[id]` | A2/A3 ticket search/sort/paging (approval); ticket note backend enforcement = PO/Backend/Security decision; A9 already fixed (verify) | `previews/phase-04-service-tickets/` |
| 5 | Materials & stock approval | Web | `/inventory`, `/inventory/[id]` | A8 verify decided-movement history; A6/A9 already implemented (verify/polish only); A2 search gap if needed | `previews/phase-05-material-approval/` |
| 6 | Inventory operations (one sub-flow at a time: 6A materials, 6B receipts, 6C transfers, 6D cycle counts, 6E holds/locations/stock movement) | Web | Materials, receipts, transfers, cycle counts, holds, locations, `/inventory/new` | A14 sorting (optional per table, only after approval) | `previews/phase-06-inventory-ops/` |
| 7 | Commercial | Web | Register, approvals, quotation new/detail, finance export | A14 sorting (approval); verify existing APIs; no client-side pricing | `previews/phase-07-commercial/` |
| 8 | Master data, admin, insight (one sub-flow at a time: 8A service types & services, 8B models/equipment/import, 8C users/teams/config, 8D reports/audit/notifications) | Web | `/admin/*`, `/equipment/*`, `/reports`, `/audit`, `/notifications` | A14 sorting (approval); A10 role display | `previews/phase-08-master-admin/` |
| 9 | Android field flows (9A foundation/entry, 9B capture/centre/proposals, 9C service visit/tickets, 9D commercial, 9E trimmed other) | Android | 23 Android routes + login gate (§2.5) | A16 bottom nav (decision); A17 Android sorting (deferred); A18 notifications/history (out of scope); A19 new deps (not approved) | `previews/phase-09-android/` |
| 10 | Synthesis, usability test, docs pack, rollout | Both | All approved flows | — | `previews/phase-10-validation/` |

**Flow-wise implementation rule:** finish one phase (design → approval →
implementation if requested → verification) before starting the next. Quick
wins for a flow can ship with that flow, not earlier unless trivial CSS fixes
are approved separately.

**Priority and ownership (PO decision D11):** recommended rollout order is
**Phase 0 → 1 → 2 → 3 → 4 → 5** (core review flows) first, then **6 → 9** as
capacity allows, with Phase 10 before rollout. UX/design effort per phase is
sized in the screen tables; **timeline, budget, team capacity and phase
sign-off owner are PO/project-management inputs and are not defined by the UX
designer** — the plan does not invent dates.

---

## 4. Phase-by-phase LLM runbooks

### 4.0 Cross-phase engineering guardrails (implementation after design approval)

These rules come from the Product Architect review (AR-02…AR-06, AR-09…AR-11)
and are accepted for **implementation phases**, not for the design-phase LLM
(who still writes only static previews/specs). The UX designer owns the visual
tokens, copy and interaction specs; the developer/architect owns the
implementation mechanics below.

**Design system & CSS (web):**
- Keep design tokens in `:root` CSS variables; add new semantic tokens
  alongside existing ones; do not remove old variables until all pages using
  them are migrated.
- New shared components belong in `dashboard/components/ui/*` (server
  components by default; client components only for interactive states);
  isolate new classes with a namespace or scoped wrapper to avoid global
  collisions. Resolve the existing `empty` class collision (empty table cells
  vs empty-state styling) deliberately.
- Preserve existing DOM semantics, labels, `aria-*` and `data-testid` used by
  `components/*.test.ts` and Playwright `tests/e2e/*`; update tests only
  alongside intentional markup changes and keep behavioural assertions.
- No Tailwind/CSS-in-JS/chart/icon dependencies; no runtime CSS frameworks;
  preview HTML remains standalone under `UIUX_Design_update/previews/` and is
  never imported by app code. Watch CSS bundle size; SSR-first.

**Shell, routes & breadcrumbs (web):**
- Do not add new per-page data fetches to `(app)/layout.tsx`; keep existing
  pending-count fetches and add no blocking API calls for topbar/breadcrumbs.
- Breadcrumbs come from a single route→label/parent map derived from
  `ROUTE_ACCESS`/role-aware logic. Every linked ancestor must be openable by
  the current role; when an ancestor route is **not** accessible to the
  current role, show it as plain text (non-link) so the user keeps position
  context without hitting "No access". Fixes `website_admin` →
  `/submissions` → No access.
- Server-side `requireRole` remains the authorization source; UI is never the
  permission layer.
- Keep skip-link/main-content semantics, landmark roles and existing page
  `<h1>` hierarchy; avoid duplicate page titles; keep `(app)/error.tsx` and
  `loading.tsx` consistent. Add `dashboard/app/not-found.tsx` (branded 404)
  without altering routing.

**Forms, server actions & state preservation (web):**
- Preserve action signatures, endpoints, payloads, redirects, `revalidate`
  paths, idempotency keys and permission checks. Client validation may move
  earlier for UX (inline return/reject note, reject confirmation modal,
  show/hide password) **without weakening server validation** — server stays
  authoritative.
- Login input retention: implement via client form state or `defaultValue`
  from `searchParams` without changing backend behaviour; preserve the OIDC
  branch.
- Confirm dialogs (native `<dialog>` or existing pattern), disabled/pending
  states, focus management, scroll-to-first-error and preservation of typed
  text on error must be specified in every screen spec. Do not break forms
  relying on hidden fields (`ticketId`, `transactionId`, `decision` values).
- Preserve `data-testid`/labels/accessible names; update `*.test.ts` only
  intentionally.

**Permissions, role-safe links & security (web + Android):**
- No dead links: guard with server-side role checks + conditional rendering
  (never rely on hidden CSS). Show a plain-text reference where useful.
- Permission/role gates are not changed by this redesign. A9/A10 permission
  decisions require Security/RBAC + PO approval. BFF identity/session notes in
  `CLAUDE.md` (AUD-01/AUD-02, DISC-032/T-03) are outside UI scope — flag
  observed issues to the Security lead; do not "fix" them in UI.
- Phase 1 auth-related fixes (no-access switch-account logout, login
  redirect to `homeRouteForRoles`, 404) require **Security/RBAC review before
  implementation**; preserve OIDC cookies/session handling.
- No production data, credentials, tokens or tunnel URLs in previews,
  external prompts or screenshots; SAMPLE DATA only.

**Backend / sorting contract (only for approved Appendix A items):**
- Standardise on an allow-listed `sort` query param (`<column>_asc`/`_desc`)
  per endpoint, keeping existing names/backward compatibility (`order=oldest|newest`
  in change-requests, `CENTRE_SORTS` in centres). Keyset cursor encodes the
  active sort key + stable tie-breaker (`id`); define NULL/blank ordering,
  case-insensitive text ordering, numeric/date ordering and `total_count`
  semantics. Reset cursor when sort/filter changes.
- Add/verify indexes for high-volume ORDER BY + filter combinations; avoid
  offset pagination; timezone-safe timestamp comparisons.
- Contract-first: OpenAPI snapshot/contracts/registry, route authorization
  matrix if affected, backend tests, then frontend. Each approved item needs
  a mini-spec from the Backend lead (endpoint, params, response additive only,
  cursor, permission/masking, indexes, tests, contract updates, changelog).
- UI shows sort affordances only on columns sortable server-side; never fake
  full-table sort from the loaded page; keyboard/`aria-sort` follows existing
  `DataTable` pattern.

**Verification, evidence & performance:**
- Per flow, run the relevant checks (web `npm run typecheck`, `lint`, `test`,
  `build`, targeted e2e/axe; Android commands in Phase 9; repo contract
  checks in §0.4). Add a per-phase evidence log: files changed, commands,
  screenshots, before/after checks; commit per flow (developer workflow).
- Bound related-record fetches on centre detail; handle failures gracefully;
  use paging, not full client-side loads; keep API calls unchanged.

**Android (summary — full rules in Phase 9):** preserve ViewModels,
repositories, API models, Room DB, `SyncWorker`, DataStore, OCR/CameraX/
location/barcode, OIDC/EndpointValidator, manifest and Gradle; shared
`AnitaComponents`/`core/ui` changes keep MaterialTheme colour roles, dark
theme, Manrope and ≥48dp targets; shared keyboard-safe/inset pattern (no new
dependencies); 23 existing routes only; legacy unrouted screens out of scope;
no migration into empty `feature:*` modules; 20 JVM unit tests only — no new
test/instrumentation dependencies without approval (A19).

### Phase 0 — Baseline verification, design system & Phase 0 sample previews

**Goal:** eliminate uncertainty about current behaviour; freeze visual system
and terminology; produce approved sample screens before any live change.

**Copy-paste prompt:**
```text
Phase 0. Act as the senior UX/UI designer defined in the master plan.
1) Verify ALL 41 checklist rows in Appendix B against the current code and the
   prefilled review state (do not trust prefilled statuses as final facts and
   do not assume the old commit report is still true). For each item give:
   Open / Already fixed / Needs backend / Decision, with evidence (file:line
   or current UI screenshot). Where evidence cannot be obtained, write
   "Unverified - needs human". Pay special attention to:
   - already implemented items in section 2.6: mark "Already fixed - polish
     only; do not rebuild";
   - /queue search/filter/order/cursor/counts and /centres filters/sort/
     cursor already existing in current code;
   - stock impact card, reject reason validation and ticket-link guard on
     inventory movement detail;
   - IST date formatting in lib/format.ts;
   - role landings (ROLE_HOME/NAV_LINKS), and the no-access/login/logout loop
     (P2-1) which is still open.
2) Consolidate the design system tokens (web CSS variables + Android theme):
   colours, typography scale, spacing (8px grid), radius (4-8px web; 8-12dp
   cards on Android per the component-local token map - see Phase 9A; do not
   rewrite global AnitaShapes without audit), borders/shadows, icon sizes,
   status colour matrix (PROPOSED - PO decision D1), component list and
   states. Include an Android code-verified token map (light + dark) noting
   current values (Pine #0B4F45, AnitaShapes 8/10/14/20/28dp, HeroCard
   gradient + 24dp radius, StatusPill dot+text) and the Phase 9A decisions.
3) Define the canonical terminology table (PROPOSED - PO decision D2) and the
   page header pattern.
4) Produce wireframes (text/HTML/low-fi) for every screen with Blocker/Major
   findings: /queue + /queue/[id] + /submissions/[id], /tickets + /tickets/[id],
   /inventory + /inventory/[id], /login, /no-access, 404, /centres + detail,
   /admin/service-types, /admin/teams. Mark items already implemented in the
   current code as "polish/verify", not "rebuild".
5) Produce the four "Phase 0 sample previews" (self-contained HTML/CSS, SAMPLE
   DATA labelled, no secrets/tunnel URLs): (a) Web Admin Dashboard concept
   (preview only, no new route/menu), (b) Web tickets or materials list table
   with actions, (c) Web material/service form with inline errors, (d) Mobile
   home/list/form mockups: include the current home without bottom navigation,
   plus a separately labelled "bottom-nav concept - pending A16 approval"
   variant using existing destinations only (Home, Tickets, Proposals,
   Settings). Do not imply A16 is approved.
6) Draft the usability test plan (>=5 real users: tasks, success rate, time on
   task, ease score) and the baseline scoring sheet. Real-user baseline
   sessions require participants scheduled and consented by the PO; if not yet
   scheduled, record the baseline protocol and mark "waiting for PO scheduling".
7) Confirm privacy compliance: no production data, credentials, tunnel URLs or
   real records in previews/screenshots; SAMPLE DATA only.
Deliver per the output contract. Do not edit live code. Stop for approval.
```

**Phase 0 flow (how an LLM session should work):**

```mermaid
flowchart TD
  I["Inputs: brief, checklist, reviews, screenshots, code / evidence pack"] --> V["Verify all 41 checklist rows<br/>Open / Fixed / Backend / Decision"]
  V --> T["Freeze tokens, components,<br/>glossary, status matrix (PO D1/D2)"]
  T --> W["Wireframes for Blocker/Major screens"]
  W --> S["Phase 0 sample previews<br/>web dashboard, list, form, mobile"]
  S --> R["Self-review rubric"]
  R --> A{"PO approval"}
  A -->|changes| W
  A -->|approved| H["Handoff to Phase 1 design"]
```

**Exit gate:** all 41 checklist rows verified with evidence (Appendix B
updated); tokens/components/status matrix/terminology signed off by PO
(D1/D2); 4 Phase 0 sample previews approved; backend register decisions
recorded; privacy check confirmed (no secrets/tunnel URLs/real data); evidence
pack available for the LLM or repo access confirmed.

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
dashboard/app/(app)/layout.tsx, dashboard/app/(app)/no-access/page.tsx,
components/Sidebar.tsx, components/NavLinks.tsx, components/ui/Brand.tsx,
components/ui/PageHeader.tsx, dashboard/domain/access.ts,
dashboard/app/globals.css and the screenshots listed below. Verify current
ROLE_HOME and NAV_LINKS before designing - they are already role-filtered with
pending badges in layout; do not rebuild existing nav/landings, only
verify/polish. Known open items to design:
- /no-access "Sign in with another account" currently links to /login while an
  existing session is redirected to /queue (loop): design a working switch
  account that calls the logout server action then /login; login redirect for
  an existing session should use homeRouteForRoles (currently hard-coded
  /queue). Session/auth redirect changes require Security/RBAC review before
  implementation.
- /login: retain phone number after wrong password (client state/defaultValue
  from searchParams), show/hide password (local UI only), generic product
  headline covering centre approvals + service tickets + inventory +
  commercial (not centre-only), example for +91/+44, forgot-password help copy
  only ("Contact your administrator") unless D3/A12 approves a reset feature;
  preserve OIDC branch and existing server-action validation.
- 404: add branded not-found.tsx without changing routing.
- Shell: top bar + breadcrumbs from a single route->label/parent map derived
  from ROUTE_ACCESS; link only routes the current role can open, and render an
  inaccessible ancestor as plain text (not a dead link); no new blocking
  layout API calls; keep skip-link/main#main-content/landmarks/h1 and existing
  pending-count badges.
Apply the findings from checklist Prompt 1 & 2 (Appendix B) that are still
open. Do not add new routes/menu items or a dashboard page. Deliver per output
contract and stop.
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
| `/login` | `dashboard/app/login/page.tsx`, `actions.ts`, `globals.css`, `components/ui/Brand.tsx`, `screenshots/web/common-01-login-page.png` | Two-panel layout: brand/product story covering the whole console (centre approvals, service tickets, inventory, commercial work — not centre-only) + sign-in card. Keep existing fields/handlers/validation; **retain phone value after failed login** (client state or `defaultValue` from `searchParams` — currently missing); **show/hide password** toggle (local UI only); helper example for both `+91…` and `+44…`; inline error; loading/disabled state; support hint "Contact your administrator" instead of a fake reset flow; preserve OIDC branch. Existing-session redirect should use `homeRouteForRoles` (not hard-coded `/queue`) — needs Security/RBAC review before implementation. | Error/loading/disabled/focus; 1366 & 900px stack to single column; keyboard accessible; contrast AA; typed text preserved on error. | FE (S) except phone normalization A5 (BE/guidance) and reset flow A12/D3 (decision). |
| `/no-access` | `dashboard/app/(app)/no-access/page.tsx`, `login/actions.ts`, `domain/access.ts` | Explain which roles the account has and what each can open; working **Sign out / switch account** that actually calls the logout server action then redirects to `/login` (current `<Link href="/login">` loops for an existing session — P2-1); secondary "Go to your workspace" only when `permittedHome` exists; no dead sidebar links; role labels per D5/A10. | Card layout; readable role labels; no redirect loop. | FE (S) + Security/RBAC review before implementation. |
| 404 (`not-found`) | `dashboard/app` (**no `not-found.tsx` today** — add), `layout.tsx`, `globals.css` | Branded `not-found.tsx` with clear message, link to role home (if signed in) and sign in; same shell/typography as app; no routing change. | Error state; responsive. | FE (S) |
| Shell/sidebar/topbar/breadcrumbs | `dashboard/app/(app)/layout.tsx`, `components/Sidebar.tsx`, `components/NavLinks.tsx`, `components/ui/PageHeader.tsx`, `domain/access.ts`, `globals.css` | Keep existing grouped role-filtered sidebar links, active indicator and pending badges (already implemented — verify/polish). Add global **top bar with page title + breadcrumbs** from a single route→label/parent map derived from `ROUTE_ACCESS`; link only routes the current role may open; render an inaccessible ancestor as plain text, never a No-access link; user menu with Sign out; consistent focus/hover; collapse ≤1100px; **do not add new blocking layout API calls** — derive breadcrumb/title data from the route map, keep existing pending-count fetches; keep skip-link, `main#main-content`, landmarks and `<h1>`. | Keyboard nav, `aria-current`, focus ring; 1440/1366/900px; long role/name truncation; no extra layout fetches. | FE (M) |
| Role landing pages | Existing pages `/queue`, `/inventory`, `/commercial/approvals`, `/notifications`; `ROLE_HOME` in `domain/access.ts` | Do not add a new route. Give each landing page a purpose subtitle, pending-work summary from **existing** data, primary next action and consistent labels. Document role→landing matrix after verifying current code. | Empty/loading/error states; labels consistent; no new API calls. | FE (S–M) |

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
available. IMPORTANT: the queue already implements search q, status/kind
filters, order=oldest|newest, cursor paging and counts - verify these and
design polish/layout around them; do NOT request backend search/sort/paging
for /queue and do not rebuild it. DecisionForm.tsx already has confirmation
dialogs for approve/return/reject/link-duplicate/reject-duplicate, duplicate
acknowledgement, comment error handling and idempotency - verify/polish, do
not rebuild. MatchList.tsx already shows percent score and update-specific
empty copy. Apply open checklist Prompt 3 findings. Layout must keep decision
actions visible at 1440x900 and usable at ~900px. Flag only genuine gaps
(e.g., backend duplicate reason text still raw tokens -> human-readable
reasons; side-by-side duplicate comparison). No functional changes. Deliver
per output contract.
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
| `/queue` | `queue/page.tsx`, `components/ui/EmptyState.tsx`, `PageHeader`, `Panel`, `StatusPill`, `lib/format.ts`; screenshots `work-01-queue-list.png`, `role-07-system-admin-home-queue.png` | **Already implemented (verify/polish only):** status/kind filters, search `q`, `order=oldest|newest`, cursor paging and status `counts` via `GET /v1/change-requests`. Polish the visual layer: summary strip from existing `counts`; filter/search/order bar with clear active state; rows show centre, kind badge (New/Update), district/PIN, requester, submitted date/time (IST) + age ("Oldest — 3 days"), duplicate warning, status badge; pagination/result count; **oldest-first/text search/paging are not backend gaps here**; responsive stacked cards at ≤900px; loading/empty/error. | FE M | Scan order/age/type clear; existing filter/search/order/paging preserved and visibly working; no fake sort; accessible labels; no backend request. |
| `/queue/[id]` decision | `queue/[id]/page.tsx`, `DecisionForm.tsx`, `DiffTable.tsx`, `MatchList.tsx`, `AttachmentGrid.tsx`, `ConfirmActionForm.tsx`; screenshots `work-02-queue-change-create.png`, `work-03-queue-change-update.png`, `work-05-centre-detail.png` | Two-column desktop: main evidence column (Summary → What changes diff for updates / proposed fields for new → Duplicate comparison side-by-side with plain reason e.g. "Same name and phone as existing centre" instead of "name token overlap 1.00" → Evidence/attachments → submission link only when exists) + **sticky decision panel** right (Approve / Return / Reject) visible at 1440×900; ≤900px panel stacks under summary so actions reachable. **Confirmations for Approve/Return/Reject and duplicate acknowledgement already exist in `DecisionForm.tsx` — verify/polish copy, focus management and visibility; do not rebuild or remove.** Return comment already validated (server action remains authoritative); make required-note validation inline and preserve typed text on error. Fix "This looks like a new centre" copy on update requests if still shown (MatchList has update-specific empty copy — verify); fix empty-cell alignment/CSS `empty` class collision deliberately (right-aligned em-dash, same row height); success banner names request/centre + link to record/queue. Flag raw backend duplicate-reason tokens as a backend copy gap only if they still appear. | FE L | Actions visible without scrolling past duplicates at 1440×900; existing safe confirmations preserved; correct update copy; human-readable duplicate reason; no broken row lines; loading/error states. |
| `/submissions/[id]` | `submissions/[id]/page.tsx`, `AttachmentGrid.tsx`, `DiffTable` maybe; screenshot references in brief | Evidence-first review layout: summary header (status, centre, requested by, date), extracted fields in grouped key–value sections (no duplication of decision page content), evidence attachments grid with labels/thumbs, audit trail; **role-safe breadcrumb** from the shared route map — link only pages the current role can open; if an ancestor is inaccessible (e.g., `website_admin` → submissions parent), render it as plain text, never a No-access link; back to decision preserves context; empty/error. | FE M | No repeated wall of fields; evidence easy to inspect; breadcrumb never dead-ends; responsive. |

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
API read-only. Apply checklist Prompt 4. IMPORTANT: /centres already wires q,
district, pin, status, sort and cursor; backend GET /v1/centres supports q
(name only), district, pin, status, allow-listed CENTRE_SORTS and total_count.
Verify and polish; do NOT ask for backend district/PIN/sort/paging - only
phone search is a genuine backend gap (Appendix A1). Related records on
/centres/[id] (visits, equipment, change history) have existing APIs with
centre_id filters (tickets?centre_id=, equipment?centre_id=,
change-requests?centre_id=, audit) - so A7 is frontend-only if role gates
allow; verify before designing and render plain text instead of links the
role cannot open. Keep existing server sort DataTable behaviour
(keyboard/aria-sort, reset cursor on sort change). Deliver per output
contract.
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
| `/centres` | `centres/page.tsx`, `ui/DataTable.tsx`, `ui/EmptyState.tsx`, `PageHeader`, `Panel`, `lib/format.ts`; screenshot `work-04-centres-directory.png` | **Already implemented:** search `q` (name/code), District select, PIN input, Status; server sort headers (name/district/phones/version/approved/updated) via `DataTable`; cursor paging + `total_count`. Verify/polish visuals and alignment, keep existing server sort (arrows/active state, `aria-sort`, keyboard, cursor reset on sort change); phone search is the only backend gap (A1 — show as Needs backend, do not promise); columns text left/numbers right, dates consistent, status badges (pending D1); row opens detail; ≤900px card rows; loading/empty/error. | FE M (+BE phone search A1) | Existing filters/sort/paging work and look clear; phone search only after approval; no regression on existing sort. |
| `/centres/[id]` | `centres/[id]/page.tsx`, `CentreCorrectionForm.tsx`, `ContactVerificationPanel.tsx`, `DiffTable.tsx`, `AttachmentGrid.tsx`; screenshots `work-05-centre-detail.png`, `work-06-centre-detail-second.png` | Reorder: Contact before Address; map link for coords/address (external maps URL opening new tab; plain link, no new dependency); explain Version ("Updated 3 times; latest …"), Approved ("Approved on … by …"), Verification status ("Address verification: Confirmed — how/when") with helper tooltips; related records tabs/links to Visits (`/v1/tickets?centre_id=`), Equipment (`/v1/equipment?centre_id=`), Change history (`/v1/change-requests?centre_id=`) and audit — **APIs exist, so A7 is frontend-only pending role-gate verification**; do not fetch unbounded data (bounded summaries/links; failures degrade gracefully); never render a link the current role cannot open (plain text reference otherwise; website_admin breadcrumbs safe). | FE M (A7 verify only) | User can say whom to call, where, hours, services; record freshness understandable; role-safe related links where APIs support; responsive; no unbounded extra fetches. |

---

### Phase 4 — Service tickets flow (web)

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
materials-pending gate clearly. Verify current code first:
- /tickets already has status filter tabs (Pending approval, Approved,
  In progress, Completed, All) via ?status=, but Returned and Rejected tabs
  are missing - add them using the existing backend status filter (verify the
  frontend query schema allows returned/rejected; expanding the FE schema is
  frontend-only, not a new backend API).
- /tickets has no search/sort/paging params (backend GET /v1/tickets exposes
  only status, centre_id, limit, cursor) - search/oldest-first/sort are Needs
  backend A2/A3/A4; do not fake them.
- Ticket detail already includes panels for visit details, completion notes,
  service report, materials, evidence, feedback, history and manager decision,
  plus status pills, and the ticket decision server action already validates a
  note for return/reject - verify/polish, do not rebuild.
- A reject confirmation modal is missing in the client - design it (note
  remains required inline; server action remains authoritative). Backend
  TicketDecision.comment is optional - enforcing it server-side is a PO/
  Backend/Security decision, flag it, do not assume it is done.
- Material rows are links only where the role can open the ticket; for
  inventory_user show plain text/reference (A9 already fixed on movement
  detail - verify here too).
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
| `/tickets` | `tickets/page.tsx`, `StatusPill.tsx`, `ui/EmptyState.tsx`, `lib/format.ts`; screenshots `ticket-01-list.png`, `ticket-01-list-manager-scope.png` | Verify/polish existing status filter tabs; **add missing Returned + Rejected tabs** using existing `?status=` (confirm FE schema allows the values; no new backend endpoint); canonical status labels/colours pending PO D1; search box + oldest-first/sort/paging are **Needs backend A2/A3/A4** (do not fake or promise); columns: code, centre, engineer, service type, status, submitted/approved dates; row click; responsive cards ≤900px; empty/loading/error. | FE M (+BE search/sort A2/A3/A4) | Returned/Rejected filter works; one consistent label per state; manager finds pending visits quickly; no fake sort/search. |
| `/tickets/[id]` | `tickets/[id]/page.tsx` + components; screenshots `ticket-02`, `ticket-03`, `ticket-04` | Keep existing panels (visit details, completion notes, service report, materials, evidence, feedback, history, manager decision) and polish layout/readability. Sticky header; workflow stepper mapping `approval_state`, `status`, material approvals, verification; "Next action: …" callout; blocked completion message when any material is pending inventory; two-column layout (main sections + sticky action panel: Approve/Return/Reject/Complete as permitted); **existing inline required note for return/reject (server action) preserved; add reject confirmation modal** (do not weaken server validation; preserve typed comment on error); materials rows are links only where role allowed — inventory_user gets plain text/reference (A9 verify); coordinates with external **Open in Maps** link and readable text; single column ≤900px; loading/error. Flag to PO/Backend/Security that backend `TicketDecision.comment` is optional (server-side enforcement not assumed). | FE L (Decision: backend note enforcement) | Stage/next actor/evidence/feedback easy to find; reject safe + confirmed; materials linked only where allowed; map link; gate message shown; responsive. |

---

### Phase 5 — Materials & stock approval flow (web)

**Copy-paste prompt:**
```text
Phase 5 - Materials & stock approval flow. Design ONLY /inventory (landing)
and /inventory/[id] movement detail/decision from inventory_user's point of
view (and system_admin comparison). Read (app)/inventory/page.tsx,
(app)/inventory/[id]/page.tsx, inventory components (MaterialDecisionForm.tsx,
DecisionForm.tsx, StatusPill.tsx, ConfirmActionForm.tsx, AttachmentGrid.tsx,
ProjectionHealthPanel.tsx), lib/inventory-stock.ts, lib/material-decision.ts,
lib/format.ts, backend inventory.py/material txn schemas read-only, screenshots
inventory-01-dashboard.png, inventory-08-movement-detail.png (if available),
Testing_doc_manual screenshots for movement/adjustment/hold errors. Apply open
checklist Prompt 6 findings. IMPORTANT - already implemented in current code
(verify/polish, do NOT rebuild or request backend):
- /inventory/[id] already shows the Stock impact card (current on-hand,
  proposed change, projected after approval from /v1/inventory/availability +
  projectedStockOnHand), negative-stock warning and override confirmation
  dialog; A6 is resolved (flag only a real gap if found).
- Reject reason validation 10-500 chars already exists in lib/material-decision.ts,
  MaterialDecisionForm.tsx and the server action; movement type labels
  (movementTypeLabel) and decision comment display helpers exist.
- Ticket link on movement detail is already guarded by canOpenTicket =
  hasRole(TICKET_APPROVER_ROLES); inventory_user sees plain text - A9 resolved
  (verify no remaining dead links).
Remaining UX work: reject confirmation modal (currently validation exists but
no explicit confirm dialog), layout/copy readability of stock preview and
proposed numbers, pending vs stock overview split on /inventory, movement
history entry (verify A8), status badges per matrix (pending PO D1).
**Stakeholder mockup feedback (Flow 01 v1.1):** pending queue must support
selecting one or more rows and approving/rejecting individually or in bulk as
needed (row quick actions + bulk action bar + confirmations + per-item
results/partial-failure handling; override-needed/self-submitted rows cannot
be bulk-approved and open individually; bulk reject uses one required shared
reason 10–500 or individual reject for different reasons). This needs A20
approval before implementation — either a Next server action looping the
existing single decision endpoint per item with unique idempotency keys and
per-item results (no backend API change) or a new backend bulk endpoint.
Deliver per output contract.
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
| `/inventory` | `inventory/page.tsx`, `StatusPill.tsx`, `ProjectionHealthPanel.tsx`, `lib/inventory-stock.ts`; screenshot `inventory-01-dashboard.png`, `Testing_doc_manual/inventory_screenshots/02-inventory-dashboard.png` | Verify/polish existing pending summary, ledger and stock filters. Clearly separate **Pending approvals** (movements awaiting decision; count + age + open first) from **Stock overview** (existing dashboard/availability data; low-stock/out-of-stock badges using status matrix pending D1); show proposed stock values labelled (e.g., "Used −3 nos (proposed)") instead of bare `-3` where still bare; search field only if backend supports it (material/search gap = Needs backend A2, flag not fake); keep existing links to materials/receipts/transfers/cycle counts/holds/locations; loading/empty/error; responsive. | FE M (+BE search A2 if approved) | Pending vs stock clear; proposed numbers understandable; low-stock visible; no dead links. |
| `/inventory/[id]` | `inventory/[id]/page.tsx`, `MaterialDecisionForm.tsx`, `DecisionForm.tsx`, `AttachmentGrid.tsx`, `StatusPill.tsx`, `lib/stock-movement.ts`, `lib/material-decision.ts`; screenshots in `Testing_doc_manual/inventory_screenshots/` (adjustment submitted/approved/rejected, hold error) | **Stock impact card, negative warning, override confirm dialog, reject 10–500-char validation, movement type labels and role-safe ticket link already exist — verify and polish, do not rebuild (A6/A9 resolved).** Two-column layout: evidence (slip photo, zoom/thumbnails) + entered movement fields; right sticky decision panel with existing Stock preview block (current on-hand, change labelled by movement type, projected after approval; negative/override warning); Approve confirmation (extra confirm for negative/override — exists); **add explicit confirmation dialog for Reject** (note required 10–500 inline validated, typed text preserved, server action remains authoritative); movement type labels title-cased ("Used", "Received"); ticket link only for allowed roles (inventory_user plain reference); after decision show success summary/confirmation with ID + link to history/decided movements (verify existing transactions list for history A8); responsive ≤900px; loading/error. | FE L (A8 verify only) | Slip vs entry comparable; stock after approval visible; reject safe + confirmed; labels readable; success feedback links; history findable; responsive; no backend request for A6/A9. |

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
status badges per matrix (pending PO D1), confirm destructive actions,
loading/empty/error. Preserve every field, validation, server action, payload,
redirect, idempotency key and permission check. Verify current code first and
mark already-existing UI as polish only. Flag any sorting/search as Needs
backend (A14) - never present client-side sorting of the loaded page as
full-table sort; show sort affordances only where the backend supports them
and only after approval. Follow the §4.0 engineering guardrails. Deliver per
output contract and stop.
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

**Screen updates:** consistent status badges+timeline (status names/colours
pending PO D1); quotation form sections (Customer/centre/ticket; Line items
table with Service from **Services** catalogue vs Part from Materials,
right-aligned ₹/GST/totals; sticky totals panel; context description/
attachments; terms); register filters + sort flags (A14 only after approval;
no fake sort) + row links; approvals inbox cards/rows with existing
confirmations + required reason; quotation detail lifecycle action groups with
existing confirmations for irreversible/release/reverse (do not add/remove
confirmations or change handlers); finance export/outbox states and badges.
All frontend; preserve existing pricing/GST/masking/role gates and server
actions; never compute totals/tax client-side or unmask fields in previews.
Apply §4.0 guardrails and verify current code first (polish only where
already implemented).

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

**Key screen-specific fixes (verify current code first; polish only where
already implemented; no new routes/APIs; status names/colours pending PO D1;
sorting only after A14 approval):**
- `/admin/service-types`: fix overlapping/cramped rows shown in
  `screenshots/current-issues/service-types-overlap-1.png` and `-2.png` —
  stable column grid (code, label, Active, requires-approval, checklist,
  actions), wrapping, no truncation, consistent badges; sectioned create/edit
  form; preserve existing fields/validation/handlers.
- `/admin/services` (Service Catalogue): clarify title/subtitle vs Service
  types; table columns code, name, SAC/HSN, standard charge ₹, GST %, active,
  history; sectioned form with inline validation for code/name/charge/GST/SAC;
  preserve existing server validation and role gates.
- `/admin/teams`: fix `screenshots/current-issues/web-teams-page-state.png` —
  constrained form width, team cards/rows with member count and edit actions,
  manager select clear; preserve fields/actions.
- Other admin/report/audit/notification screens: apply common header, table,
  form, status badges, loading/empty/error, filters/export states; no new
  calculations/API; resolve any `empty` class collision deliberately (§4.0).

---

### Phase 9 — Android field app flows (rewritten from Android Tech Lead review)

**Android guardrails — read before every 9x task (code-verified):**

- **Live code layout:** screens are in `:app` (`app/src/main/java/com/anitamedical/fieldvisit/ui/**`), theme is in `:core:ui` (`core/ui/src/main/java/com/anitamedical/fieldvisit/core/ui/theme/{Color,Theme,Type}.kt`). All `:feature:*` modules, `:core:navigation` and `:core:notifications` are empty scaffolds (single-line `AndroidManifest.xml`). **Do not move screens into `feature:*` modules and do not change `settings.gradle.kts` or any `build.gradle.kts`.**
- **Navigation:** `MainActivity.kt` has **23 `composable` routes** (§2.5); Login/Loading are an auth gate outside the `NavHost` (`MainActivity.kt:95-112`); `startDestination = "home"`; no bottom bar today; every screen has its own `Scaffold`+`AnitaTopBar(onBack)`. **Do not add, rename or reorder routes.**
- **Do NOT change runtime logic:** ViewModels (`MainActivity.kt` Activity-scoped: `draftViewModel`, `equipmentDraftViewModel`, `serviceViewModel`, `materialViewModel`, `completionViewModel`, `serviceReportViewModel`, `commercialViewModel`), repositories/API interfaces & models (`data/ApiClient.kt`, `data/FieldApi.kt`, `data/FieldRepository.kt`), Room DB (`db/*`), `SyncWorker`/WorkManager, DataStore settings/token storage, OCR/ML Kit pipelines (Latin + Devanagari), CameraX preview/permission flow, location capture, barcode logic (`ui/inventory/BarcodeScannerScreen.kt`), PDF rendering (`ui/report/PdfPages.kt`), OIDC (`onNewIntent` + `anita://auth/callback`), `EndpointValidator`/cert pinning, manifest permissions/network security config (`usesCleartextTraffic=false`, `windowSoftInputMode="adjustResize"`), existing route strings (unless A16 is approved).
- **Components/theme:** Material 3 + Manrope + icons available in `material-icons-core` only. **No `material-icons-extended`, no new dependencies** (A19). Preserve light + dark theme (`AnitaTheme`, `LocalAnitaColors`, `values-night`); no hardcoded colour literals in screens. Keep `BrandMark` ("AM").
- **Existing features to polish only — do not rebuild:** replacement-evidence UI (`CompletionScreen.kt:89-384`, `CompletionViewModel.kt:76-80,131-162`, `MaterialScreen.kt:492-524`, `MaterialForm.kt:26-59`); `EndpointValidator` + server URL rules in `SettingsScreen.kt`; role-based titles/subtitles in `TicketsScreen` (`ServiceScreens.kt:672-677`: approver "Ticket queue" vs field user "My tickets"); `StatusPill`/`AnitaCard`/`AnitaTextField`/`PrimaryButton`/`EmptyState` etc. in `AnitaComponents.kt`.
- **Legacy unrouted screens out of scope:** `ui/home/HomeScreen.kt`, `ui/review/ReviewScreen.kt`, `ui/detail/VisitDetailScreen.kt`, `ui/edit/EditVisitScreen.kt` are not referenced by the live app. Do not edit or delete them (cleanup is a separate Android lead decision).
- **No notifications/history:** no routes/screens exist (A18 out of scope). Do not design or create them.
- **Verification (implementation phase only; design phase writes previews):** from `android/` run `.\gradlew.bat :app:assembleDebug` and `.\gradlew.bat :app:testDebugUnitTest` (Android lead confirms exact task name). There are 20 JVM unit tests under `app/src/test`; there is **no `androidTest`** and no Compose UI/instrumentation tests. Adding test/Compose/instrumentation dependencies requires approval (A19). Manual emulator evidence is required per sub-phase (see below).

**Prompt skeleton (copy-paste, replace `<letter>`, `<flow>`, files):**
```text
Phase 9<letter> — Android <flow>. Act as the senior UX/UI designer defined in
the plan. Design ONLY the screens/files listed for this sub-phase. Read
MainActivity.kt routes, the exact ViewModel/data files and composables listed,
core/ui/src/main/java/com/anitamedical/fieldvisit/core/ui/theme/*,
ui/components/AnitaComponents.kt, and screenshots in screenshots/mobile/*
(plus screenshots/current-issues/ where referenced). Verify current code first
and mark already-existing UI "polish only". Use Material 3 + Manrope + icons
available in material-icons-core only; phone width 360dp; >=48dp touch
targets; edge-to-edge safe areas; shared keyboard/IME-safe form pattern;
light + dark theme; preserve ViewModels/API/offline/sync/navigation/OCR/OIDC
logic exactly as listed in the Phase 9 guardrails. No new dependencies,
routes, screens, sort options or fake data; SAMPLE DATA only and no tunnel
URLs/real records. Deliver per output contract and STOP for approval.
```

**Phase 9 flow diagram (corrected to real navigation):**

```mermaid
flowchart TD
  L["Login: server URL card + phone/password or OIDC<br/>(outside NavHost auth gate)"] --> H["Home (FieldHomeScreen)"]
  H --> SET["Settings: Signed in, Server URL + Test connection, Sign out"]
  H --> CAP["Capture centre / OCR"] --> CR["Centre review form"] --> SUB["Submit proposal"] --> PROP["Proposals list / detail / resubmit"]
  H --> SC["Service centre search"] --> CD["Service centre / Equipment review / Nameplate capture"] --> NT["New ticket: Service type + notes"] --> ML["My tickets / Ticket queue"]
  H --> ML
  ML --> TD["Ticket detail"]
  TD --> AM["Add material + slip/replacement photo<br/>(barcode scanner embedded in MaterialScreen)"]
  TD --> TC["Ticket quotations / Quotation / PO forms"]
  TD --> CV["Complete visit: outcome + notes + replacement photo"] --> SR["Service report PDF / share"]
```

**Sub-phase table (exact files/composables; run one sub-phase per LLM session):**

| Sub-phase | Exact files / composables | Required updates & acceptance |
|---|---|---|
| **9A Foundation + entry** | `core/ui/src/main/java/com/anitamedical/fieldvisit/core/ui/theme/{Color,Theme,Type}.kt`; `ui/components/AnitaComponents.kt`; `ui/auth/LoginScreen.kt` (`LoginScreen`); `ui/settings/SettingsScreen.kt` (`SettingsScreen`); `ui/home/FieldHomeScreen.kt` (`FieldHomeScreen`) | **Token map + component decisions (resolve the plan-vs-code conflict explicitly):** keep Pine/Paper palette + existing light/dark schemes, Manrope typography and `BrandMark`; **cards/HeroCard get a calm branded surface with 12dp corner radius — restyle `HeroCard` from gradient/24dp to flat or subtle tinted surface, component-local; do NOT rewrite global `AnitaShapes` in 9A (Material 3 field/button/dialog/sheet shapes stay as existing — documented exception until a separate full-app audit)**; avoid `displayLarge` 42sp in field forms; define spacing/icon sizes and tone→container/foreground pairs for light+dark with AA contrast. **`StatusPill`:** add optional leading icon + keep text + colour, using icons available in `material-icons-core` (verify compile; if a glyph is unavailable use an available core glyph/text — no new icon dependency); never colour-only; allow wrap/ellipsis handling at font scale ≥1.3x. **Shared keyboard-safe form pattern** in `AnitaComponents.kt` (e.g. `imePadding()` + vertical scroll + `bringIntoViewRequester` on focused field/first error; avoid double nav-bar insets with `Scaffold` padding; keep `adjustResize`/edge-to-edge; no new dependencies) — apply to Login/Settings and roll out to all forms in 9B–9D. **Login:** show/hide password (local UI state only; ≥48dp accessible label "Show password"/"Hide password"), retain typed phone on error (if LoginViewModel resets it, flag to Android dev — do not change state logic in design), inline error via existing state, preserve OIDC branch + `EndpointValidator` host allow-list/HTTPS-only/no path/query/trailing slash; headline terminology per PO D2. **Settings:** fix `screenshots/current-issues/mobile-settings-url-keyboard.png`; connection badge icon+text+colour for Testing/Connected/Check failed/Not tested; keep server URL supporting text, host warning, Test connection, Save, Reset to build default, Signed in roles, Sign out (current direct sign-out behaviour stays unless confirmation is approved; no secrets/tokens displayed); role display labels follow PO D2 canonical names (`roleLabel` display map only, e.g. "Master data admin"/"Inventory user" — Android team updates after D2). **Home:** primary action clarity, ≥48dp targets, visual hierarchy; bottom navigation is **A16-gated**: show only a static preview labelled "Concept — pending A16 approval" using existing destinations only (`home`, `tickets`, `proposals`, `settings`), with role-aware tickets label; if A16 is not approved, 9A designs without bottom nav. **Acceptance:** light+dark 360dp previews; keyboard-open screenshots for Login/Settings; contrast AA; no new deps; existing unit tests untouched. |
| **9B Centre capture** | `ui/capture/CaptureScreen.kt` (`CaptureScreen`); `ui/capture/VisitDraftViewModel.kt` (read-only state mapping); `ui/centre/CentreReviewScreen.kt`; `ui/centre/CentreForm.kt`; `ui/proposals/ProposalsScreen.kt`; `ui/proposals/ProposalDetailScreen.kt`; `ui/proposals/ProposalResubmit.kt` (helpers); `ui/proposals/ProposalUpdateResubmitScreen.kt` | Clear OCR stages/retry/error — map only to states that exist in `VisitDraftViewModel`/`CaptureScreen`; if a desired state has no backing state, flag to Android dev instead of inventing it. Form sections, labels above, inline errors from existing validators (do not change validation rules/copy asserted by tests), shared keyboard-safe pattern, sticky save/cancel that never covers fields with IME, scroll/focus first error using existing error state. Proposals cards keep existing status/tone helpers (`ProposalResubmit.kt:12-30`) and empty/loading/error/retry states; **no sort option on Android proposals unless A17 is approved** (`FieldApi.myRequests` has only `limit`/`requester_phone`). Preserve offline/draft Room + `SyncWorker` + CameraX/OCR behaviour and `CaptureScreen` manual status/nav-bar insets (verify camera preview alignment in light/dark/cutout/gesture nav). **Acceptance:** 360dp light/dark + keyboard-open previews; OCR stage/error states mapped to real state. |
| **9C Service visit / tickets** | `ui/service/ServiceScreens.kt` (`ServiceCentreSearchScreen` 64, `ServiceCentreScreen` 174, `EquipmentReviewScreen` 324, `NewTicketScreen` 501, `TicketsScreen` 658, `TicketDetailScreen` 773); `ui/service/ServiceViewModel.kt` (read-only state mapping); `ui/equipment/EquipmentForm.kt`; `ui/inventory/MaterialScreen.kt`, `MaterialForm.kt`, `BarcodeScannerScreen.kt` (embedded at `MaterialScreen.kt:104`); `ui/completion/CompletionScreen.kt`, `CompletionViewModel.kt`; `ui/report/ServiceReportScreen.kt`, `PdfPages.kt`; `data/FieldApi.kt` / `FieldRepository.kt` (read-only) | **My tickets stuck loading (`screenshots/current-issues/mobile-my-tickets-loading.png`) — state contract:** (1) initial loading with a short label ("Loading tickets…"); (2) slow-network feedback after a threshold confirmed by Android dev ("Taking longer than expected…" + Retry/Refresh — do not hardcode a timeout value in copy/design); (3) error using existing `error.userMessage()` + Retry; (4) empty (`No tickets yet` + guidance + Refresh); (5) refreshing with existing list → keep list + inline `WarningBanner` on failure; (6) offline uses existing error messaging (tickets are API-only, no Room cache — do not invent one). **Root-cause note:** current `ServiceViewModel.loadTickets()` resets state on success/failure only; `TicketsScreen` shows a bare spinner while `loading && items.isEmpty()`; OkHttp timeouts are connect 10s/read 60s/write 30s (`ApiClient.kt:58-60`); `LaunchedEffect(Unit)` reloads on each entry; previews alone do not fix a hung call — implementation must verify loading resets on timeout/cancellation/error, and changing reload/timeout behaviour requires Android lead approval. Preserve role titles/subtitles (`ServiceScreens.kt:672-677`, `showVisitor`). Ticket cards: status badges, empty/loading/error; **no sort unless A17 approved** (`FieldApi.tickets()` sends only `limit=50`). New ticket: Service types only (`FieldApi` `/v1/service-types`), required fields clarity, terminology per PO D2. Ticket detail: summary/status/next action/sections. Material form: qty/condition/serials validation, replacement photo requirement unchanged (`MaterialForm.kt:26-59`), evidence attach/clear existing. Completion: outcome cards, notes/follow-up, missing-fields gate + replacement photo requirement (`CompletionViewModel.replacementEvidenceRequired`) unchanged. Service report: status/actions preserved (`ServiceReportScreen`/`PdfPages`). Replacement-evidence card is existing code to polish — no logic/API changes. **Acceptance:** state matrix previews incl. error/empty/retry; 360dp light/dark + keyboard-open; role titles preserved. |
| **9D Commercial (Android)** | `ui/commercial/QuotationsScreens.kt` (`TicketQuotationsScreen` 133, `QuotationDetailScreen` 241); `ui/commercial/QuotationFormScreen.kt` (81); `ui/commercial/PurchaseOrderScreens.kt` (`PurchaseOrderFormScreen` 52, `PurchaseOrderDetailScreen` 236); `ui/commercial/CommercialForms.kt`; `ui/commercial/CommercialViewModel.kt` | Status badges, line-item readability, money fields masked/right-aligned as display only (no client-side totals/tax; server pricing authoritative), totals summary from server data, existing confirmation behaviours preserved (do not add/remove confirmations or change handlers), loading/empty/error states, role masking preserved (`QuotationFormRoleTest`, `ServiceRolesTest`, `QuotationMoneyDisplayTest` stay green), shared keyboard-safe pattern on quotation/PO forms, 360dp + dark previews. Flag any missing API data as Needs backend; never unmask fields in previews. |
| **9E Other mobile (trimmed)** | `ui/auth/LoginScreen.kt`/`LoginViewModel.kt` OIDC return path (read-only), `ui/inventory/BarcodeScannerScreen.kt` (embedded), permission-denied states in `CaptureScreen`/location, `ui/report/PdfPages.kt`/`ServiceReportScreen.kt` share/PDF shell | Redefine strictly as: OIDC browser return/error presentation (preserve `onNewIntent` + `anita://auth/callback` flow), barcode scanner UI shell inside MaterialScreen, camera/location permission-denied visuals, PDF/share UI shell. **No notifications/history (A18); no Login/Settings redesign (already 9A); no barcode route (it is in-screen).** If no real screens remain, fold these items into 9A/9C and drop 9E. |

**Android verification & acceptance (per implemented sub-phase):**

- Commands from `android/`: `.\gradlew.bat :app:assembleDebug` and
  `.\gradlew.bat :app:testDebugUnitTest` (Android lead confirms exact task
  name). Keep the 20 JVM tests green; do not add Compose/instrumentation test
  dependencies without approval (A19).
- Manual emulator checklist (screenshots in phase evidence): 360dp light +
  dark; font scale ≥1.3x; soft keyboard open on every changed form (focused
  field + actions reachable); gesture + 3-button nav insets; landscape on
  Login/Settings/forms; network error/timeout/retry on Tickets; process
  death/back stack if navigation touched; OIDC deep-link return if Login/OIDC
  touched; camera preview if capture/camera touched.
- No live code changes during design phases; previews only under
  `UIUX_Design_update/previews/phase-09-android/`.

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
   buttons, tables, states, wording, date/currency conventions; include the
   Android token map (light+dark, component-local radii, StatusPill icon+text,
   shared keyboard-safe form pattern) from Phase 0/9A.
6) Usability test plan with >=5 real users (PO schedules/consents participants;
   UX supplies tasks, script and scoring sheet): task success rate, time on
   task, ease-of-use score - baseline recorded in Phase 0 vs after. Report
   actual results and gaps; do not claim statistical proof from a small sample.
7) Documentation change pack: list every User Manual / SOP / Testing manual
   page and screenshot affected by changed labels, layout, navigation, status
   names or Android behaviour, with proposed updated copy/screenshots
   (UX prepares the content; PO/ops owns publishing, training and release
   communication).
Also run accessibility audit checklist (axe zero critical/serious + manual
keyboard/screen-reader/contrast/focus checks, status not colour-only, 48dp on
Android) and regression gate list (web typecheck/lint/test/build + targeted
Playwright/axe; Android assembleDebug + unit tests; repo checks listed in
section 0.4). Include the per-phase evidence log. Do not implement code;
deliver per output contract.
```

```mermaid
flowchart LR
  D["Approved phase designs"] --> B["Implement in dev<br/>flow by flow"]
  B --> T["Web: typecheck/lint/test/build/e2e/axe<br/>Android: assembleDebug + unit tests"]
  T --> V["Visual QA 1440/1366/900 + 360dp<br/>screenshots before/after"]
  V --> S["Optional sync testing: sync_to_testing.ps1 -Rebuild"]
  S --> D["Docs pack: User Manual/SOP/Testing<br/>screenshots + release notes"]
  D --> U["Usability test >=5 users (PO-scheduled)<br/>baseline vs after"]
  U --> F["Feedback fixes"]
  F --> G{"Sign-off"}
  G -->|no| B
  G -->|yes| R["Release / next phase"]
```

**Measures of success (measurable acceptance; baseline protocol in Phase 0):**

- **Phase gates:** no Blocker/Major findings left unresolved before moving to
  the next phase; PO approves design previews, then implementation.
- **Usability (formative, ≥5 real users per core task where PO can schedule
  them):** target ≥4/5 task success per core task (approve a centre, approve a
  service ticket, decide a material movement, find a centre, raise a ticket,
  complete a visit / record receipt-transfer-cycle count), time-on-task and
  ease-of-use score improved vs Phase 0 baseline. UX supplies tasks/script/
  scoring; **PO owns participant recruitment, final target thresholds and
  go/no-go interpretation**; report actual results honestly, not assumed
  improvements.
- **Consistency:** design-system checklist score ≥ agreed threshold; all
  statuses colour+icon+text, glossary applied, IST dates + ₹ formatting.
- **Accessibility:** axe zero critical/serious; manual keyboard path, focus
  order, labels, contrast AA, 48dp Android targets; light + dark theme parity.
- **No functional regression:** existing web unit tests/Playwright/axe pass
  (updated only where markup selectors intentionally change); Android
  `:app:assembleDebug` + JVM unit tests pass; backend/contracts untouched
  unless approved; existing role permissions intact; no new routes/menu/deps
  without approval.
- **Documentation & handover:** User Manual/SOP/Testing docs/screenshots
  updated for changed screens and terminology; release note/support handover
  note ready; per-phase evidence logs complete.
- **Outcome:** fewer UI bugs and fewer support questions; validated by PO
  sign-off rather than by the UX designer alone.

---

## 5. Backend / API / product-decision register (requires approval)

**Status values (v2.1):** `Proposed` (needs approval) · `Verify` (confirm
existing behaviour/gap) · `Decision` (PO/owner decision) · `Already implemented
— verify/polish` · `Already fixed — verify` · `Out of scope` · `Deferred`.
Code-verified facts from the three reviews and spot checks are reflected below
— but **Phase 0 must still confirm every item against current code**; do not
treat statuses as final approvals.

| ID | Need | Screens | Type | Source | Owner | Status (v2.1) |
|---|---|---|---|---|---|---|
| A1 | Phone search for centres: `GET /v1/centres` `q` filters centre name only; district/PIN/status/sort/cursor + `total_count` already exist | `/centres` | Backend (additive) | P4-1 | Backend lead + PO | **Proposed** — only genuine centre-directory backend gap |
| A2 | Text search gaps: `/queue` already supports `q` (do not request); remaining gaps = tickets list and inventory/material lists lack search params | `/tickets`, `/inventory`, `/inventory/materials` etc. | Backend approval gate | P3-2, P5-4, P6-7 | Backend lead + PO | **Proposed** (queue part already implemented) |
| A3 | Sorting gaps: `/queue` already supports `order=oldest|newest`; `/centres` has allow-listed sort; tickets/inventory/material lists lack server sort params | `/tickets`, `/inventory` etc. | Backend approval gate | P3-1, P5-4 | Backend lead + PO | **Proposed** (queue/centres part already implemented) |
| A4 | Confirm paging/cursor for remaining lists capped at 100; queue and centres already cursor-capable (`counts` / `total_count`) | Multiple lists | Verify / FE or BE | P3-1, P4-2, P5-4 | Backend lead + FE | **Verify** |
| A5 | Phone normalization: UK number without `+44`; 10/11-digit heuristic for India; interim: clear format hint on login | `/login`, users | Backend (guidance FE first) | P2-3 | PO + Backend lead | **Proposed** |
| A6 | Before/after stock preview on movement detail | `/inventory/[id]` | Already implemented: Stock impact card (current on-hand, proposed change, projected via `/v1/inventory/availability` + `projectedStockOnHand`), negative warning, override confirm (`inventory/[id]/page.tsx`, `MaterialDecisionForm.tsx`) | P6-1 | UX/FE verify | **Already implemented — verify/polish only** (no backend request) |
| A7 | Visits / equipment / change-history links on centre detail | `/centres/[id]` | Frontend-only pending role-gate verification; APIs exist (`/v1/tickets?centre_id=`, `/v1/equipment?centre_id=`, `/v1/change-requests?centre_id=`, audit) | P4-3 | FE + UX verify | **Verify (FE-only; backend only if a real gap is proven)** |
| A8 | Decided material movements history/list/filter | `/inventory` | Verify existing transactions list supports status/history | P6-3 | Backend lead + FE | **Verify** |
| A9 | `inventory_user` ticket link on movement detail | Movement detail | Already fixed: `canOpenTicket = hasRole(TICKET_APPROVER_ROLES)` guards the link; inventory_user sees plain reference. Any permission policy change = PO + Security/RBAC decision, not UX | P6-5 | PO + Security (if policy change) | **Already fixed — verify; no permission change in redesign** |
| A10 | Accounts created by registration/CLI show implicit `field_visitor` under name | User caption/users admin | Decision + identity policy | P1-5 / PO D5 | PO + Security/RBAC | **Decision / Verify** |
| A11 | Accounts role sitemap/pages finalisation | Commercial flow | Verify with PO | Prompt 0 / D6 | PO | **Verify** |
| A12 | Forgot-password flow (none today) — help copy only or add reset feature | `/login` | Decision / Backend if approved | P2-5 / D3 | PO | **Decision** — UX recommends help copy "Contact your administrator"; real reset = new feature/backlog |
| A13 | Timezone display | All screens | Already implemented in code: `formatDateTime` uses `Asia/Kolkata` + `formatUtcDateTime`/`utcTimestampTitle` (`lib/format.ts`) | Across-app / D-timezone | UX/FE verify | **Already implemented — verify consistency/zone label** |
| A14 | Sorting for remaining tables: allow-listed `sort` (`<column>_asc`/`_desc`), keyset cursor + stable tie-breaker, back-compat with existing `order`/`CENTRE_SORTS`, contract/OpenAPI/indexes; each approved item needs a Backend mini-spec (§4.0) | Tickets, commercial, inventory lists, masters, users, teams, audit, notifications | Backend approval gate | Brief sorting rule / PO D10 | Backend lead + Architect + PO | **Proposed** — UI shows sort arrows only after backend ships |
| A15 | Admin Dashboard route/menu + pending overview | Home/landings | Decision | Brief / Prompt 1 / PO D7 | PO | **Decision** — UX recommends no new route this version; enrich existing role landings with existing data |
| A16 | Android bottom navigation approval (existing destinations only: Home, Tickets, Proposals, Settings) | Android shell | Decision (PO + Android Tech Lead); preview first; structural implementation as separate task | Brief / AT-02 / PO D8 | PO + Android Tech Lead | **Decision** — A16-gated concept only |
| A17 | Android list sorting (tickets, proposals, others) | Phase 9 lists | Decision/Deferred — Android APIs send only `limit`/`requester_phone`; no sort/search; client-side sort of the loaded page is misleading | AT-09 | PO + Android Tech Lead | **Deferred** unless explicitly approved |
| A18 | Android notifications/history screens | — | Out of scope — no routes/screens exist; `:feature:notifications`/`:feature:history` are empty scaffolds; would be a new feature, not a redesign | AT-01 / AT-09 | PO | **Out of scope** |
| A19 | New icon/UI/test dependencies (e.g., `material-icons-extended`, Compose UI test libraries) | Web + Android | Policy: use `material-icons-core`/existing drawables/text and existing test stack; any new dependency requires explicit PO + tech lead approval | AT-05 / AT-10 | Android/Tech lead + PO | **Not approved by default — Decision required** |
| A20 | Queue single + bulk decisions: multi-select pending material movements, per-row quick Approve/Reject, bulk Approve/Reject with confirmation, shared required reject reason (10–500), per-item results and partial-failure handling; override-needed/self-submitted rows not bulk-approvable | `/inventory` pending queue; `/inventory/[id]` rules unchanged | Decision + implementation. Current backend has only `POST /v1/inventory/transactions/{transaction_id}/decision` (idempotent, per-item stock re-check). Option 1: Next server action loops that endpoint per selected item with unique idempotency keys and returns per-item results (no backend API change, partial success expected). Option 2: new backend bulk-decision endpoint returning per-item results (cleaner contract; Backend lead/OpenAPI/tests). | Stakeholder mockup feedback on Flow 01 (2027-01-01) | PO + Backend lead + Product Architect | **Proposed / Decision needed** — UX mockup updated; no implementation before approval |
| A21 | Centre approval queue single + bulk decisions: row checkboxes, row quick Approve/Return/Reject, bulk Approve/Return/Reject with confirmation, one shared required note for bulk return/reject, per-item results and partial-failure handling; possible-duplicate rows (CR-1003 pattern) are never bulk-approved and open for individual side-by-side comparison | `/queue`, `/queue/[id]`, `/submissions/[id]` | Decision + implementation. Current backend has only `POST /v1/change-requests/{request_id}/decision` (single, with return-note rule). Option 1: Next server action loops that endpoint per selected proposal with per-item results (no backend API change, partial success expected). Option 2: new backend bulk-decision endpoint returning per-item results (Backend lead/OpenAPI/tests). | Stakeholder mockup feedback on Flow 01 applied to Flow 04 (2027-01-01) | PO + Backend lead + Product Architect | **Proposed / Decision needed** — UX mockup updated; no implementation before approval |
| A22 | Service ticket queue single + bulk decisions: row checkboxes, row quick Approve/Return/Reject, bulk Approve/Return/Reject with confirmation, one shared required note for bulk return/reject, per-item results and partial-failure handling; Returned/Rejected tabs; backend reject-comment enforcement decision surfaced | `/tickets`, `/tickets/[id]` | Decision + implementation. Current backend has only `POST /v1/tickets/{ticket_id}/decision` (single; reject comment not enforced server-side). Option 1: Next server action loops that endpoint per selected ticket with per-item results and keeps existing error codes (no backend API change; partial success expected). Option 2: new backend bulk-decision endpoint returning per-item results plus optional server-side reject/return note rule. | Stakeholder mockup feedback on Flow 01 applied to Flow 06 (2027-01-01) | PO + Backend lead + Product Architect | **Proposed / Decision needed** — UX mockup updated; no implementation before approval |
| A23 | Commercial approval inbox single + bulk decisions: checkboxes, row quick Approve/Reject, bulk Approve selected / Reject selected with confirmation, shared required rejection note, per-item results and partial-failure handling; PO value-mismatch steps are excluded from bulk approve and open individually for the exception reason | `/commercial/approvals`, `/commercial/quotations/[id]#purchase-order` | Decision + implementation. Current backend has only `POST /v1/commercial/approval-decisions/{decision_id}/decision` (single, chain-order and exception rules). Option 1: Next server action loops that endpoint per selected decision with per-item results (no backend API change; partial success and chain refresh expected). Option 2: new backend bulk-decision endpoint returning per-item results. | Stakeholder mockup feedback on Flow 01 applied to Flow 07 (2027-01-01) | PO + Backend lead + Product Architect | **Proposed / Decision needed** — UX mockup updated; no implementation before approval |
| A24 | Pending approval visibility & error explanations: after submitting any approval request, show where it went and where it is pending (stage/step, waiting time, holder = named approver + role when known otherwise role queue, what happens next, who to contact if urgent); no-approver-available state surfaced; errors state what happened → why → what to do next | Web: Flow 02 submit confirmations, Flow 04 detail/submission, Flow 05 propose correction, Flow 06 ticket detail/materials gate, Flow 07 new quotation/PO chain; Android: Flow 09 submitted status (step 6), proposals/tickets/material pending, error reasons (step 13). Existing business rules/validation unchanged | **UX decided (2027-01-01):** never show bare Pending; standard pending-status block always shows stage, waiting time, holder, next step and contact guidance; holder is named approver + role when the system knows one, otherwise role queue (role-queue fallback is complete UX, no blocker); no-approver state is an explicit blocked card with system-admin action; every error uses What happened → Why → What to do, preserves input/drafts, Retry only when safe, no raw codes/stack traces. Implementation instruction document issued: `Dev_Handoff/01_Dev_Instructions_Pending_Approval_Visibility_and_Error_Messaging_v1.0.md`. Dev team owns data delivery (TicketOut manager display name, pending approver exposure where allowed/privacy-safe, movement refs, error-code mapping), API contract if needed and the development plan. | Reviewer mockup feedback (2027-01-01) on Flow 09 + web flows | UX/PO decision taken; Dev team (Backend + Dashboard + Android) to plan and deliver | **Decided (UX) — instruction issued; dev team to produce development plan** |

---

## 6. Checklist mapping (all 41 rows → phase; v2.1 prefilled from review evidence — Phase 0 confirms & evidences)

**41 rows** (5 + 6 + 10 + 4 + 6 + 7 + 1 + 2). The "Verified state (v2.1)"
column is prefilled from the PO/Architect/Android reviews and spot checks on
the current branch; **Phase 0 must still confirm each row with file:line or
screenshot evidence** and update this table. Nothing here is a design waiver:
already-fixed items are verify/polish only.

| ID | Checklist finding (from owner answer key) | Phase | Verified state (v2.1 review evidence — Phase 0 confirms) | Owner |
|---|---|---|---|---|
| P1-1 | field_visitor, inventory_user, website_admin land on No access | 0 verify / 1 | Partially fixed — `ROLE_HOME` maps roles; verify each role landing with evidence | FE + PO |
| P1-2 | All four menu links show to every role; no overview page or pending count | 0 verify / 1 | Partially fixed — nav grouped/role-filtered; layout fetches pending counts for badges; overview/new route = D7/A15 | FE + PO |
| P1-3 | Role/page access matches role table | 0 verify / 1 | Verify — role matrix vs `domain/access.ts`; no gap proven | PO + FE |
| P1-4 | Waiting work labels Pending/Pending Approval/Proposed; menu "Approvals" vs "Centre approvals" | 0 glossary / 1,2,4 | Open — terminology conflicts; glossary pending PO D2 | PO |
| P1-5 | Accounts created by registration/CLI show "Field visitor" under name | 0 verify / 1 / A10 | Open/Decision — implicit `field_visitor` policy A10/D5 | PO + Security/RBAC |
| P2-1 | "Sign in with another account" on No access returns to No access; only sidebar Sign out works | 1 | **Open** — no-access links `/login`; login redirects existing session to `/queue`; fix via logout server action + `homeRouteForRoles` (needs Security/RBAC review) | FE + Security |
| P2-2 | Wrong password clears phone number | 1 | **Open** — inputs have no `defaultValue`; implement client retention | FE |
| P2-3 | UK number without +44 fails; 10/11-digit numbers treated Indian | 1 guidance / A5 | Partially — clear format hint now; heuristic needs A5 approval | PO + Backend |
| P2-4 | Missing page shows bare 404 | 1 | **Open** — no `dashboard/app/not-found.tsx` | FE |
| P2-5 | Headline covers centres only; example +91; no show-password or forgot-password help | 1 / A12 | **Open** — centre-only headline, +91 placeholder, no toggle; help copy replaces fake reset (D3/A12) | FE + PO |
| P2-6 | No access tells inventory/website users to ask for other roles | 1 | Open — copy update on `/no-access` | FE |
| P3-1 | Newest requests first; oldest at bottom and drop after 100 | 0 verify / 2 / A3,A4 | **Already fixed** — `/queue` supports `order=oldest|newest`, `cursor`, `counts`; verify/polish | FE verify |
| P3-2 | No search, sort or paging in centre approvals | 2 / A2,A3,A4 | **Already fixed** — `/queue` supports `q`, status/kind filters, `order`, `cursor`, `counts`; verify/polish; **no backend request** | FE verify |
| P3-3 | At 1440×900 Approve on screen but Possible duplicates below fold; at 900px Approve far down | 2 | Open — layout/visibility fix | UX design |
| P3-4 | Approve/Reject act at once; return note checked only after submit | 2 | **Already fixed** — `DecisionForm.tsx` confirmation dialogs + duplicate ack + idempotency; return note validated (server action); verify/polish, make note inline | FE verify |
| P3-5 | Update request says "This looks like a new centre" under Possible duplicates | 2 | Partially fixed/Verify — `MatchList.tsx` update-specific no-match copy exists; verify current UI and duplicate reason wording | FE verify |
| P3-6 | Update request has no submission link and no evidence in test data | 2 | Verify — depends on submission link/evidence availability in data; show link/evidence only when present | FE verify |
| P3-7 | Likely duplicate offers only Approve/Return/Reject; reasons read "name token overlap 1.00" | 2 | Partially fixed — `MatchList` shows `scorePercent`; backend `reasons` may still contain raw tokens → verify; add side-by-side compare + plain reason (flag backend copy gap if raw) | FE + Backend verify |
| P3-8 | Empty values centred, break table row lines (`empty` CSS collision) | 2 | Open — fix empty-cell alignment / `empty` class collision deliberately (§4.0) | FE |
| P3-9 | Success banner names no request and links to no record | 2 | Verify/Open — polish success banner naming + record/queue links; preserve redirect behaviour | FE |
| P3-10 | Submission page repeats fields/evidence; breadcrumb sends website_admin to No access | 2 | Partially fixed — role-safe breadcrumb via shared route map (plain label if ancestor inaccessible); submissions layout duplicate content open | FE |
| P4-1 | Search matches name only; phone, district and PIN return nothing | 3 / A1 | Partially fixed — `q` (name only), district, PIN, status, sort, cursor exist; **phone search = A1 backend** | FE + Backend |
| P4-2 | No filters, sorting or paging; 100 limit | 0 verify (sort exists?)/3 | **Already fixed (FE)** — `centres/page.tsx` wires q, district, pin, status, sort, cursor; server `CENTRE_SORTS` + `total_count`; verify/polish | FE verify |
| P4-3 | No visits, equipment or change history linked; only link back to list | 3 / A7 | **FE-only pending verify** — APIs exist (`tickets?centre_id=`, `equipment?centre_id=`, `change-requests?centre_id=`, audit); add role-safe related links; bounded fetches | FE + UX |
| P4-4 | Address before contact; internal ID, version, "confirmed" unexplained | 3 | Open — reorder Contact first; explain Version/Approved/Verification in plain language | UX design |
| P5-1 | Returned visit shows "Awaiting Information" while approval state says "Returned" | 0 glossary / 4 | Open — canonical status display mapping pending PO D2 | UX + PO |
| P5-2 | No Returned or Rejected filter; only under All | 4 | Open — `tickets/page.tsx` `FILTERS` has only Pending approval/Approved/In progress/Completed/All; add Returned/Rejected via existing `?status=` (verify FE query schema; no new backend endpoint) | FE |
| P5-3 | Reject needs no note or confirmation | 4 | Partially fixed — ticket return/reject note validated in dashboard action (`tickets/[id]/actions.ts`); reject confirmation modal missing → add; backend `TicketDecision.comment` optional is a PO/Backend/Security decision | FE + PO/Backend |
| P5-4 | No search; newest first; 100 limit | 4 / A2,A3,A4 | Open/Needs backend — `/tickets` has no search/sort params; search/sort/oldest-first A2/A3/A4 | Backend + PO |
| P5-5 | Materials on a visit are not links | 4 / A9 | Open — make rows links only where role can open ticket; plain text for roles without access (A9 guard already fixed on movement detail — verify here too) | FE |
| P5-6 | One long column; coordinates with no map link | 4 | Open — layout + external Open in Maps link (no dependency) | UX/FE |
| P6-1 | Movement page shows no before and after stock | 5 / A6 | **Already implemented** — Stock impact card (current/proposed/projected from `/v1/inventory/availability` + `projectedStockOnHand`), negative warning, override confirm; **A6 resolved**, verify/polish | FE verify |
| P6-2 | "Proposed" in stock table is bare signed number such as -3 | 5 | Partially — detail stock impact is labelled; landing stock table may still show bare signed numbers → label proposed changes; verify | FE |
| P6-3 | A decided movement leaves the page; no history list | 5 / A8 | Verify — existing transactions/ledger list; confirm status/history support (A8) and link after decision | FE + Backend verify |
| P6-4 | Reject needs no note or confirmation | 5 | Partially fixed — reject/withdraw reason 10–500 validated (`lib/material-decision.ts`, `MaterialDecisionForm.tsx`, `actions.ts`); override confirm dialog exists; **explicit reject confirmation modal missing** → add; keep server validation | FE |
| P6-5 | Ticket link sends inventory_user to No access | 5 / A9 | **Already fixed** — `canOpenTicket = hasRole(session, TICKET_APPROVER_ROLES)` guards link; verify no other dead ticket link | FE verify |
| P6-6 | Movement type shows lowercase "used" | 5 | Verify/Already fixed — `movementTypeLabel` mapping exists; verify lowercase no longer shown; polish labels | FE verify |
| P6-7 | No search or low-stock signal | 5 / A2 | Partially — stock dashboard/availability + low-stock badges exist on landing; verify/polish; search gap = A2 backend | FE + Backend |
| Across | Dates set no time zone → server clock, no zone | 0 decision / all phases / A13 | **Already implemented** — `formatDateTime` uses `Asia/Kolkata`; `formatUtcDateTime`/`utcTimestampTitle` exist (`lib/format.ts`); verify consistent usage/zone label | FE verify |
| Dev-1 | Backend supports district & PIN filters for centres and paging for lists → frontend work only | 3 | **Already fixed** — backend supports it and `centres/page.tsx` already wires it; verify/polish only | FE verify |
| Dev-2 | Phone search, text search in queues and oldest-first sorting need backend changes | A1–A3 | Partially fixed — queue search/oldest-first already backend; remaining: phone search (A1), tickets/inventory search (A2), tickets/inventory sort (A3) | Backend + PO |

---

## 7. LLM self-review rubric (score before delivering; 1–5 each)

| Criterion | What good looks like |
|---|---|
| Grounding in real code | Every screen uses real route/fields/labels/actions read from source; no invented features or fields |
| Existing-implementation respect | Items already implemented (§2.6, Appendix B) are treated as verify/polish; nothing is rebuilt, re-added or claimed missing |
| Evidence & honesty | Every checklist status and behaviour claim cites file:line/screenshot; unverifiable items marked "Unverified — needs human"; no guessing |
| Data safety | No production/real records, credentials, tokens or tunnel URLs in previews/screenshots; SAMPLE DATA labelled; dev/test only |
| Checklist handling | Every relevant checklist item marked verified (Fixed/Open/Needs BE/Decision) with evidence |
| Flow clarity | Mermaid flow diagram matches the step-by-step screens/tasks; roles/hand-offs clear |
| Visual system adherence | Uses approved pine/teal tokens, fonts, spacing, radius, icons, components; no prohibited styles/dependencies |
| States completeness | Loading, empty, error, success, disabled/read-only, confirmation states specified for every screen |
| Action safety | Irreversible/destructive actions have confirmation; required notes validated inline; action position reachable (1440/1366/900) |
| Accessibility | WCAG 2.2 AA: contrast light + dark, focus, keyboard, labels, status colour+icon+text (icon from existing set), 48dp mobile, font-scale wrap/no truncation |
| Responsiveness | 1440×900, 1366×768, ~900px web; 360dp, keyboard/IME safe areas, gesture + 3-button nav, light + dark theme, landscape Android |
| Wording & data formatting | Canonical terminology, plain-language labels, IST date/time + zone, ₹/number alignment, no raw enums/internal jargon |
| Feasibility & backend honesty | Plain CSS/Compose buildable; backend-required items clearly flagged (Appendix A), no fake client-side workaround |
| Deliverable completeness | All §0.3 files created and referenced; findings table, backend requests, open questions included |
| Scope discipline | No live code edits, no new routes/menu/dependencies/fake data; one flow only |

**Threshold:** average ≥4 and no score of 1; if any criterion <4, revise before
delivering. Include scores and notes in `05_self_review.md`.

---

## 8. Screenshot index

**Sharing rule:** before sending screenshots to an external LLM/designer,
retake or redact any screenshot containing a tunnel URL (for example
`current-issues/mobile-settings-url-keyboard.png` shows a `trycloudflare.com`
URL), internal credentials or real customer/centre records. Use a neutral
example URL and SAMPLE DATA for previews.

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

- [ ] Design matches approved tokens/components/wireframe; all copy follows glossary (PO-approved D2) and status matrix (PO-approved D1).
- [ ] Checklist findings for screen verified with evidence; already-fixed items polished only, nothing rebuilt; any unverifiable item marked "Unverified — needs human".
- [ ] Existing buttons/forms/tables/links/API calls/server actions/payloads/redirects/idempotency/routes/permissions/validations unchanged and verified (manual + tests); server remains authoritative.
- [ ] Loading, empty, error, success, disabled/read-only and slow-network states present as applicable (Android My tickets state matrix in Phase 9C).
- [ ] Keyboard/focus/labels/contrast AA (light + dark)/status-not-colour-only (icon+text) verified; Android shared keyboard-safe pattern applied; ≥48dp targets; font scale ≥1.3x no truncation.
- [ ] 1440×900, 1366×768, ~900px (web) and 360dp/keyboard-safe/gesture+3-button nav/light+dark/landscape (Android) verified.
- [ ] Dates/timezone (IST), ₹, numbers, statuses consistent with §2.3.
- [ ] No new dependencies/routes/menu/fake data; backend changes only if approved; no secrets/tunnel URLs/real records in artifacts; previews standalone and not imported by app.
- [ ] Phase 1 auth-related changes (no-access logout/switch account, login redirect, 404) reviewed by Security/RBAC before implementation; any backend item has a Backend mini-spec + PO approval (§4.0).
- [ ] Web checks pass (from `dashboard/`): `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`, targeted Playwright/e2e + axe; existing `data-testid`/behavioural assertions preserved or intentionally updated with tests.
- [ ] Android checks pass (from `android/`): `.\gradlew.bat :app:assembleDebug` and `.\gradlew.bat :app:testDebugUnitTest` (Android lead confirms task name); 20 JVM unit tests green; manual emulator evidence (360dp light/dark, keyboard-open, nav modes, network error/retry, OIDC/camera if touched); no new test/instrumentation dependencies without approval.
- [ ] Repo contract checks unchanged/passing (`scripts/check_openapi_contract.py --strict`, `check_api_contract_registry.py`, `check_architecture_boundaries.py --strict-modules`, `check_pii.py --all`, `check_contract_parity.py`, `update_doc_counts.py --check`, `generate_service_openapi.py --check`).
- [ ] Before/after screenshots + changed-files list + phase evidence log + docs update pack (Phase 10) recorded; no blocking Blocker/Major findings remain.
