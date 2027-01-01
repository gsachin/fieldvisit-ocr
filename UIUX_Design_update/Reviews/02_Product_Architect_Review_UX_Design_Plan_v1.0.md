# Product / Solution Architect Review — UX Design Plan (v2.0)

**Reviewer role:** Product / Solution Architect  
**Review date:** 2027-01-01  
**Plan reviewed:** `UIUX_Design_update/UX_Master_Plan_Flowwise_LLM_v2.0.md`  
**Inputs reviewed:** brief, v1 prompt/plan, owner review prompt/checklist,
Build5, screenshots, current `dashboard/` code (Next.js 15 App Router),
`android/` Compose code, backend API routes/schemas (read-only).

## 1. Verdict

**CONDITIONALLY APPROVED.**

The architecture guardrails in the plan are correct: visual/UX-only scope, no
new dependencies, plain CSS/Compose reuse, role-gated routes untouched,
backend/API changes behind an approval gate, server-driven sorting only where
supported, per-flow phases with verification gates, and static preview files
separated from live code.

However, the plan is **not yet safe to hand to a mid-level LLM unchanged**:
- Several "missing feature / Needs backend" entries are **already implemented**
  in the current code; the LLM must not rebuild them or request unnecessary
  API changes.
- The sorting/extensibility design, CSS implementation strategy, route/shell
  architecture, form/server-action preservation, permission-safe links, and
  Android navigation changes need more precise engineering instructions and
  contract governance.
- The LLM must have code/repo evidence access (or an attached evidence pack)
  and an explicit "verify current code first" gate (Phase 0).

## 2. Architecture findings & required corrections

### AR-01 — Stale backend/checklist state in the plan (Major, blocking)

**Evidence (current code):**
- Centre approval queue already implements search/filter/order/paging/counts:
  `dashboard/app/(app)/queue/page.tsx` uses `status`, `q`, `order`, `cursor`,
  `counts`; backend `GET /v1/change-requests` accepts `status`, `kind`,
  `centre_id`, `requester_phone`, `q`, `order` (`oldest|newest`), `limit`,
  `cursor` and returns `counts` (`backend/app/api/v1/change_requests.py:34-89`).
- Centre directory already wires `q`, `district`, `pin`, `status`, `sort`,
  `cursor`: `dashboard/app/(app)/centres/page.tsx`; backend
  `GET /v1/centres` accepts `q`, `district`, `pin`, `status`, `sort`, `limit`,
  `cursor` and returns `total_count` (`backend/app/api/v1/centres.py:93-126`),
  with allow-listed `CENTRE_SORTS` keyset paging (`services/centres.py:1081+`).
  Only **phone search** is absent (`q` filters `centre_name` only).
- Inventory movement detail already shows the **Stock impact** card (current
  on-hand, proposed change, projected after approval) from
  `/v1/inventory/availability` and `projectedStockOnHand`
  (`dashboard/app/(app)/inventory/[id]/page.tsx:91,171-217,764-860`;
  `lib/stock-movement.ts`), negative-stock warning, override confirm modal,
  and reject reason validation 10–500 chars (`components/MaterialDecisionForm.tsx`,
  `lib/material-decision.ts`, `app/(app)/inventory/[id]/actions.ts`).
- Ticket link guard on movement detail: `canOpenTicket =
  hasRole(TICKET_APPROVER_ROLES)` in `inventory/[id]/page.tsx` (no dead link
  for `inventory_user`).
- Dates already rendered in IST: `formatDateTime` uses
  `Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata" })`; UTC helpers
  `formatUtcDateTime` / `utcTimestampTitle` exist (`dashboard/lib/format.ts`).
- Centre approval `DecisionForm.tsx` already has confirmation dialogs for
  approve/return/reject/link/reject-duplicate, duplicate acknowledgement,
  comment error handling, idempotency key; `MatchList.tsx` already uses
  `scorePercent` and update-specific no-match copy.
- Ticket decision note enforced in server action for return/reject
  (`app/(app)/tickets/[id]/actions.ts`), while backend `TicketDecision.comment`
  is optional (`api_schemas/tickets.py`) — security/consistency decision.
- Related data APIs exist for centre detail links: tickets list supports
  `centre_id`, equipment list supports `centre_id`, change-requests support
  `centre_id`, audit query exists (`api/v1/tickets.py:174+`,
  `api/v1/masters.py:279+`, `api/v1/change_requests.py`, `api/v1/audit.py`).

**Required correction:** Phase 0 must produce a written **current-state
verification table** for all 41 checklist findings before any LLM design
session, and Appendix A must be updated (items already implemented =
"Already fixed/verify"; A2/A3/A4 for centre approval/centres = remove from
backend-request list; A6/A9/A13 likely remove/reclassify; A7 = frontend-only
if APIs support). The plan must tell the LLM: verify first, never rebuild
existing functionality, never request backend work already present.

### AR-02 — Sorting architecture needs a proper contract before UI promises (Major)

**Current state:** only `/centres` uses the server-driven `DataTable`
(`dashboard/components/ui/DataTable.tsx`) with GET sort form and
`sortAsc`/`sortDesc`; backend `GET /v1/centres` has allow-listed
`CENTRE_SORTS` and per-sort keyset cursors. Other list pages use bespoke
tables and lack sort/search params (tickets: status/centre_id/limit/cursor
only; inventory transactions: filters/limit/cursor only).

**Architecture requirements for any approved sorting/search work:**
1. Standardise sort contract per endpoint: query param `sort` with
   allow-listed `<column>_asc` / `<column>_desc` + endpoint default (older
   features use `order=oldest|newest` — keep existing names/backward
   compatibility rather than renaming); keyset cursor must encode the active
   sort key + stable tie-breaker (`id`) so paging across all records is
   correct; define NULL/blank ordering, case-insensitive text ordering,
   numeric/date ordering, and `total_count` semantics.
2. Backend implementation must add/verify appropriate indexes for
   high-volume ORDER BY + filter combinations; avoid offset pagination;
   timezone-safe timestamp comparisons.
3. Contract-first delivery: update OpenAPI snapshot/contracts/registry,
   route authorization matrix if affected, backend tests, then frontend.
   Run `scripts/check_openapi_contract.py --strict`,
   `check_api_contract_registry.py`, `check_contract_parity.py`,
   `generate_service_openapi.py --check`, `check_architecture_boundaries.py --strict-modules`,
   `check_pii.py --all`.
4. UI: sort affordances only on columns actually sortable server-side; do not
   present client-side sort of the loaded page as full-table sorting; preserve
   filters/search/export/cursor; reset cursor on sort change; keyboard/`aria-sort`
   behaviour matches existing `DataTable` pattern.
5. No backend/API work starts until Appendix A approvals are recorded;
   sequence endpoint family → contract → backend tests → frontend tests per
   flow.

### AR-03 — CSS/design-system implementation strategy is under-specified (Major)

The dashboard has one large `dashboard/app/globals.css` with custom tokens
(`--teal #0b5d4f`, `--sidebar #10201b`, `--bg #edf1ef`, `--radius: 2px`).
Adding a large new design system into the same file risks global selector
regressions (the checklist notes an `empty` class collision between empty
cells and empty-state styling).

**Required engineering instructions in the plan:**
- Keep design tokens in `:root` CSS variables; introduce new semantic tokens
  alongside existing ones (do not remove old vars until all pages migrated;
  avoid renaming classes used by tests unless tests are updated deliberately).
- New shared components in `dashboard/components/ui/*` (server components by
  default; client only for interactive states), with namespaced classes
  (`ui-btn`, `ui-field`, `ui-table`, etc.) or scoped wrappers; avoid global
  element/class collisions; refactor `empty` collision deliberately.
- Preserve existing DOM semantics, labels, `aria-*`, `data-testid` used by
  `components/*.test.ts` and Playwright `tests/e2e/*`; update tests only
  alongside intentional markup changes and keep behavioural assertions.
- No Tailwind/CSS-in-JS/chart/icon dependencies; no runtime CSS frameworks;
  preview HTML files remain standalone under `UIUX_Design_update/previews/`
  (not imported by app).
- Run `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`
  and relevant Playwright/axe after each flow batch; check bundle/CSS size
  impact.

### AR-04 — Route/shell/breadcrumb architecture (Major)

`app/(app)/layout.tsx` is a server component that calls `requireSession()` and
fetches pending counts for sidebar badges (`/v1/inventory/pending-summary`,
`/v1/change-requests?status=pending&limit=1`,
`/v1/equipment?model_review_state=pending&limit=1`,
`/v1/notifications/unread-count`). `PageHeader` currently only renders
title/subtitle/meta; there is no top bar/breadcrumb.

**Requirements:**
- Do not duplicate per-page data fetching in layout; keep existing pending
  count fetches and add no new blocking calls for topbar/breadcrumb data.
- Breadcrumbs must be generated from a single route→label/route→parent map
  derived from `ROUTE_ACCESS`/role-aware logic; every ancestor link must be
  openable by the current role (fixes website_admin → `/submissions` → No
  access). Server-side `requireRole` remains the authorization source; UI
  must not become the permission layer.
- Keep `skip-link`/`main#main-content` semantics, landmark roles and existing
  page `<h1>` hierarchy; avoid duplicate page titles; ensure `(app)/error.tsx`,
  `loading.tsx` stay consistent; add `dashboard/app/not-found.tsx` (branded
  404) without altering routing.
- Login page currently redirects an existing session to `/queue` (hard-coded)
  and no-access links `<Link href="/login">` without logging out; logout is a
  server action (`login/actions.ts logoutAction`). Fixing "switch account"
  requires calling logout server action (not just navigating to `/login`),
  and login redirect should use `homeRouteForRoles`; OIDC cookies/session
  handling must be preserved.

### AR-05 — Forms, server actions and state preservation (Major)

Current patterns: server actions validate and `redirect()` with `?error=`
query strings (login, ticket decision, material decision); forms use
`useActionState`/`useFormStatus` in client components (`DecisionForm`,
`MaterialDecisionForm`) or simple form actions (`TicketDecisionForm`).

**Requirements:**
- Preserve action signatures, endpoints, payloads, redirects, revalidate
  paths, idempotency keys and permission checks. Design changes may move
  client validation earlier for better UX (e.g., return/reject note inline,
  reject confirmation modal, show/hide password) **without weakening server
  validation** — server must remain authoritative.
- Login input retention: currently inputs have no `defaultValue` and error is
  a URL query; implement via client form state or `defaultValue` from
  `searchParams` without changing backend behaviour; OIDC branch must remain.
- Confirm dialogs (`<dialog>`/native or existing pattern), disabled/pending
  states, focus management, scroll-to-first-error and preservation of typed
  text on error must be specified in screen specs. Do not break forms that
  rely on hidden fields (`ticketId`, `transactionId`, `decision` values, CSRF
  not present—no new security mechanism).
- Preserve `data-testid`/labels/accessible names; update `*.test.ts` only
  intentionally.

### AR-06 — Permissions, role-safe links & security review need (Major)

- Plan's "no dead links" requirement must be implemented consistently:
  no-access page's "Sign in with another account" currently loops; login
  redirects existing sessions to `/queue`; inventory detail already guards
  ticket link via `canOpenTicket`; centre detail breadcrumb/linked records
  must check `ROUTE_ACCESS`. Prefer server-side role checks + conditional
  rendering of links; never rely on hidden CSS.
- Do not change permissions/role gates in this redesign (including A9/A10
  decisions — require security/RBAC owner approval).
- BFF identity/session notes in `CLAUDE.md` (service/workload caller scope
  issues AUD-01/AUD-02; attachment/export actor forwarding DISC-032/T-03)
  are outside UI scope; do not "fix" by UI. Flag any observed security/scope
  issue to Security lead.
- Screenshots/previews must not contain secrets, tunnel URLs or real data;
  use SAMPLE DATA; redact external sharing.

### AR-07 — Existing implementation must be preserved/leveraged (Major)

The plan should explicitly map which behaviours are **already implemented**
so LLM/developer polish rather than re-add:
- Centre approval: `DecisionForm` confirm modals + duplicate acknowledgement;
  queue search/filter/order/cursor/counts; `MatchList` percent score;
  `DecisionForm` idempotency key; `DiffTable`, `AttachmentGrid`.
- Ticket: decision note validation in action; materials panel statuses via
  `StatusPill`; panels for Visit details, completion notes, service report,
  materials, evidence, feedback, history, manager decision; status filter
  tabs; team/role scope in backend.
- Material movement: stock impact card, projected/negative stock, override
  confirm, reject reason validation, `movementTypeLabel`,
  `movementQuantitySummary`, `decisionCommentForDisplay`; inventory landing
  pending summary/ledger/stock filters (`lib/inventory-stock.ts`,
  `lib/inventory-ledger.ts`).
- Formatting: IST dates + UTC tooltip helpers; INR paise + GST% helpers;
  `statusLabel`, `stockStatusLabel`; `StatusPill` icon mapping.
- Navigation/shell: role-filtered grouped nav with pending badges
  (`Sidebar`, `NavLinks`, `domain/access.ts`); `ROLE_HOME` mappings.
Phases must be rewritten in "verify/polish/align" language where relevant.

### AR-08 — Android architecture (Major)

Current: `MainActivity.kt` NavHost with 22 routes, `core/ui` theme tokens +
Manrope, `ui/components/AnitaComponents.kt`, Material 3, `material-icons-core`,
Room DB + offline queue + `SyncWorker`, OIDC linking. The plan's bottom nav
(A16), theme/component changes and screen redesign touch navigation/theme but
must not alter ViewModels/repositories/API models/offline logic.

**Requirements:**
- Bottom navigation is a structural navigation change (nested graphs/back
  stack/deep-link preservation); needs explicit approval, navigation tests and
  preserving existing route strings used by state/sync; use Material 3
  `NavigationBar` (existing dependency) with existing destinations only.
- Shared component changes in `core/ui`/`ui/components` must preserve
  existing `MaterialTheme` colour roles and dark-theme support; avoid breaking
  Manrope typography; keep 48dp touch targets, edge-to-edge insets (`imePadding`,
  `navigationBarsPadding`, `statusBarsPadding`), scroll/keyboard behaviour.
- My tickets stuck loading: fix at UI state level (loading/error/empty/retry)
  without changing repository/network contract; ensure timeout/error surfacing.
- Verification: `.\gradlew.bat :app:assembleDebug` and JVM unit tests
  (`:app:testDebugUnitTest` or project task verified) + manual emulator checks
  for each sub-phase; no new instrumentation dependency without approval.

### AR-09 — Verification, tests & regression architecture (Major)

- Existing tests are markup-sensitive: `dashboard/components/*.test.ts` and
  `*.test.ts` page tests, Playwright `dashboard/tests/e2e/qa-*.spec.ts`,
  `login-a11y.spec.ts` (axe). Every flow phase must state which tests to run
  and update selectors only where intentional; behavioural assertions remain.
- Gates per flow: `npm run typecheck`, `npm run lint`, `npm run test`,
  `npm run build`, targeted e2e/axe; Android build/unit tests; repo checks
  (`check_openapi_contract.py --strict`, `check_api_contract_registry.py`,
  `check_architecture_boundaries.py --strict-modules`, `check_pii.py --all`,
  `check_contract_parity.py`, `update_doc_counts.py --check`,
  `generate_service_openapi.py --check`).
- Preview/sample files must live only in `UIUX_Design_update/previews/` and
  never be imported by app routes/builds; they are static design artifacts.
- Add a per-phase evidence log (files changed, commands, screenshots,
  before/after checks) and a rollback path (git commit per flow).

### AR-10 — API/contract governance for Appendix A (Major)

- Every approved backend item needs an explicit mini-spec: endpoint, query
  params/sort allow-list, response fields (additive only), cursor encoding,
  permission/role/masking rules, indexes, tests, OpenAPI snapshot/contracts
  updates and changelog. No breaking changes to existing clients/Android.
- Keep existing conventions: allow-listed sort values like centres
  (`CENTRE_SORTS`), keyset cursor per sort, `total_count`/`counts` shape;
  existing `order=oldest|newest` in change-requests retained.
- Backend items already present (AR-01) should be removed from Appendix A or
  reclassified "Verify only"; do not send LLM to design around missing data
  that actually exists. Conversely items genuinely missing (ticket list search
  / oldest sort / cursor already exists but no search/sort; centre phone
  search; any inventory search gaps; table sorting APIs; ticket note backend
  enforcement policy) remain approval-gated.
- Data masking: pricing/GST fields for non-price roles must stay masked in
  any new picker/summary; do not leak server-side info into previews.

### AR-11 — Performance/operational considerations (Minor–Major)

- Avoid adding more layout-level API calls (layout already fetches 4 summary
  endpoints per navigation; Promise.all best-effort with catches). Reuse
  existing data; keep pages `force-dynamic`; watch duplicate requests if
  adding topbar counts.
- Keep CSS lean; no new fonts/charts libraries; SSR-first; avoid large client
  bundles; use pagination rather than client-side full loads.
- Sorting/search backend work must consider indexes/query plans (AR-02);
  centre detail related links may require multiple server fetches — bound and
  handle failure gracefully.
- No new build pipeline or dependency; preview HTML static; ensure external
  LLM doesn't receive real secrets/tunnel URLs (AR-06).

### AR-12 — Plan/LLM hygiene corrections (Minor, blocking for LLM handoff)

- Fix "39 checklist items" → Appendix B actually maps **41** rows
  (5+6+10+4+6+7+1+2). Fix "Phase 1 samples" wording inside Phase 0 to
  "Phase 0 sample previews" to avoid clashing with Phase 1 sign-in.
- Ensure the LLM has repo access; if not, attach a Phase 0 **current-state
  evidence pack** (files, signatures, behaviours) and require "Unverified —
  needs human" for anything not evidenced rather than guessing.
- Add explicit instruction to LLM: "Do not trust plan Appendix A statuses as
  facts; verify current code first and update backend request list."
- Clarify preview output format (self-contained HTML/CSS only, no app build
  import, no new dependencies) and where files go; add "no secrets/tunnel
  URLs in previews/screenshots".

## 3. Architecture acceptance conditions (before moving to Phase 2 etc.)

1. Phase 0 current-state verification matrix & updated Appendix A approved
   (AR-01/AR-12).
2. Status glossary/colour matrix and terminology approved (PO decisions) and
   encoded as CSS tokens/component props (AR-03).
3. Design-system implementation plan for `globals.css`/`components/ui`
   reviewed for class collisions and test impact (AR-03/AR-04/AR-09).
4. Any backend/API item approved with mini-spec + contract update checklist
   + index/performance note (AR-02/AR-10).
5. Phase 1 fix design for no-access/logout/login redirect and session-safe
   breadcrumbs reviewed by Security/RBAC (AR-04/AR-06).
6. Android bottom-nav/navigation decision and theme plan approved (AR-08).
7. Test/verification commands and evidence log template agreed (AR-09).

## 4. Other reviewers needed (not performed in this review)

To be completed before implementation (and before relevant phase approvals):

1. **Security / RBAC & Identity lead** — auth/session redirect changes,
   no-access/logout, role caption/seeding policy, permission decisions A9/A10,
   role-safe breadcrumbs, screenshot/data privacy for LLM sharing, BFF scope
   context (AUD-01/AUD-02) — before Phase 1 & any permission-related decision.
2. **Backend/API lead (contract owner)** — every Appendix A backend item
   (ticket search/sort/paging, centre phone search, inventory gaps, sorting
   APIs), keyset cursor/contract updates, tests, indexes/masking — before any
   backend code or LLM design that promises sort/search.
3. **QA / Test lead** — regression suite/test-data plan, Playwright/axe,
   Android tests, usability-test protocol, evidence acceptance — before
   Phase 2 implementation.
4. **Accessibility specialist** — WCAG 2.2 AA review of design previews and
   component library — before Phase 0 sign-off/first implementation.
5. **Android tech lead** — Phase 9 sub-phases, bottom-nav decision, Compose
   component/theme plan, offline/OIDC/keyboard risks — before Phase 9.
6. **DevOps / Platform** — build/check gates, testing-instance sync,
   performance/CSS/SSR impact — before rollout.
7. **Business operations role owners** (reporting manager, inventory user,
   accounts, master data admin) — terminology/status colours/landing
   validation and ≥5-user usability test — before final sign-off.

**Architect sign-off:** Conditional approval; architecture can proceed to
Phase 0 design verification once AR-01/AR-12 plan updates are made, with the
conditions and reviewer list above recorded in the project approvals.
