# Flow 03 — Sign in, access & app shell — Delivery Plan

Status: **APPROVED** (user approved 2027-01-01; decisions Q1–Q5 = recommended options A)

- Flow: Flow 03 — Sign in, access & app shell (`flow-03`)
- Tracker: `UIUX_Design_update/Dev_Handoff/02_Flow_Screen_Subscreen_Analysis_Tracker.csv` (via `tracker.py`)
- Open rows: **5** (rows 10, 11, 12, 13, 14) — matches tracker `open 5`
- Already completed rows (do not reopen): 2–9, 15–28 (login page/card/errors, role shell comparison, grouped sidebar, nav visibility, no-access, switch account, 404, breadcrumb map + role-safe parents)
- Mockups: `UIUX_Design_update/previews/mockups/flow-03-sign-in-access-shell/flow.js`, `index.html`, `feedback.md`; shared shell in `_shared/ui.js` and `_shared/mockup.css`

## 1. Open rows (5 rows = tracker `open 5`)

### Row 10 — Role landing > Top bar and breadcrumbs
- Mockup: `flow-03-sign-in-access-shell/flow.js` step `landing` (`roleLandingScreen`, `U.webApp` → `_shared/ui.js` `topbar()`, `sidebar()`); step `breadcrumbs` (`breadcrumbScreen`).
- Files to change:
  - `dashboard/app/(app)/layout.tsx` (render shared `Topbar` inside `.shell` / app column, pass session + unreadCount; keep existing best-effort fetches)
  - new `dashboard/components/Topbar.tsx` (client: `usePathname`, role-safe breadcrumb from shared map, notification bell link with unread count, user menu with name/roles + Sign out form)
  - new `dashboard/components/Topbar.test.ts`
  - `dashboard/domain/breadcrumbs.ts` (+ test) — add pure pathname→trail helper for the shared route map
  - `dashboard/components/Sidebar.tsx` (+ `Sidebar.test.ts` if sign-out moves to topbar per decision Q1)
  - `dashboard/app/(app)/queue/page.tsx` (remove duplicate in-page `<Breadcrumbs route="/queue" roles={session.roles} includeHome />` once topbar renders it)
  - `dashboard/app/globals.css` (`.topbar`, `.topbar-right`, bell/user menu, responsive stacking at ≤860/560)
  - `dashboard/components/AppLayout.test.ts` (topbar present in shell; no new API calls)
- DB change: none.
- API change: none — reuse session cookie claims and existing `unreadSummary` from layout; no new blocking calls.
- UI change: shared top bar on every `(app)` page. Left: role-safe breadcrumb (Home / Current page) from `BREADCRUMB_ROUTES`; parent links only when `canAccessPath` permits (else plain text). Right: bell link → `/notifications` with unread dot/count/aria-label, user menu showing session name + human role labels + Sign out. Accessible: `<header>`, `<nav aria-label="Breadcrumb">`, button/menu semantics, keyboard operable.
- Tests: `domain/breadcrumbs.test.ts` pathname helper + role safety; `components/Topbar.test.ts` (crumb rendered for `/queue`, accessible parent link vs plain text, bell label/count, user menu content, sign-out form posts `logoutAction`); `AppLayout.test.ts`; run existing `NavLinks`, `QueuePages`, `Breadcrumbs` tests.
- Done when: `npm run test`, `npm run typecheck`, `npm run lint`, `npm run build` all exit 0 via `tracker.py run`; Docker dashboard rebuilt/recreated; Playwright axe on `/queue` (and one other role page) at 375/768/1440 px passes with no serious/critical violations; screenshots compared with mockup and differences listed.

### Row 11 — Role landing > Role-filtered sidebar
- Mockup: `flow-03-sign-in-access-shell/flow.js` step `role-views` (`roleViewsScreen`), `_shared/ui.js` `visibleNavGroups` / `DEFAULT_BADGES`.
- Files inspected: `dashboard/components/Sidebar.tsx`, `dashboard/components/NavLinks.tsx`, `dashboard/domain/access.ts`, `dashboard/domain/access.test.ts`, `dashboard/components/NavLinks.test.ts`.
- Expected finding: **no functional change required** — grouped collapsible sidebar, per-link icons, role-filtered `NAV_LINKS`/`ROUTE_ACCESS`, and `/reports` restricted to `REPORT_VIEW_ROLES` already exist in the working tree (analysis note about `/reports` on `AUTHENTICATED_ROLES` is stale; verified in `access.ts`). Per-link icons already present.
- DB change: none. API change: none.
- UI change: verification only; no dead links across roles (covered by `access.test.ts`).
- Tests: existing `domain/access.test.ts`, `components/NavLinks.test.ts`, `components/Sidebar.test.ts`.
- Done when: those tests pass via `tracker.py run`; live role-check smoke (accounts/inventory/manager nav) matches mockup; no code diff needed.

### Row 12 — Role landing > Pending badges
- Mockup: `flow-03-sign-in-access-shell/flow.js` `roleLandingScreen` badges (`queue: 2, tickets: 1, notifications: "dot"`), `_shared/ui.js` `DEFAULT_BADGES`.
- Files: `dashboard/app/(app)/layout.tsx`, `dashboard/components/NavLinks.tsx`, `dashboard/components/NavLinks.test.ts`, `dashboard/lib/inventory-stock.ts`, `dashboard/lib/notifications.ts`; backend references: `backend/app/api/v1/tickets.py` (`list_tickets`; `TicketList` in `backend/app/api_schemas/tickets.py` has no counts), `backend/app/api/v1/commercial.py` (`GET /v1/commercial/approval-inbox` returns `actionable_count`, `COMMERCIAL_ROLES`).
- DB change: none. API change: none under recommended option (see Q2).
- UI change: keep existing four role-gated best-effort badges (inventory, centre approvals queue, model review, notifications); errors → hidden; zero hidden; existing aria-labels kept.
- Tests: existing `NavLinks.test.ts` badge cases (`/inventory`, `/queue`, `/equipment/review`, `/notifications`); add assertion that tickets/commercial links render without badges if decision Q2 = A.
- Done when: badge tests pass; layout still issues only the four existing role-gated calls; no zero badges visible; live `/queue` screenshots match approved badge set.

### Row 13 — Role landing > Page header
- Mockup: `flow-03-sign-in-access-shell/flow.js` `roleLandingScreen` (`U.pageHead("Centre approvals", ..., Request queue guide button)` + tabs/counts).
- Files: `dashboard/app/(app)/queue/page.tsx` (`PageHeader`, subtitle, meta count, status tabs, `<details className="inline-help queue-help">`), `dashboard/components/ui/PageHeader.tsx`, `dashboard/components/QueuePages.test.ts`.
- DB change: none. API change: none (`GET /v1/change-requests` `ChangeRequestList {items, next_cursor, counts}`).
- UI change: keep truthful `PageHeader` + status counts + accessible inline help. Decision Q4: keep `<details>` summary "How decisions work" (recommended) or relabel to "Request queue guide".
- Tests: existing `components/QueuePages.test.ts` (asserts header, counts, help text).
- Done when: `QueuePages.test.ts` passes; live `/queue` header/subtitle/counts/help verified at 375/768/1440 px; copy does not promise unavailable actions.

### Row 14 — Role landing > Priority cards and waiting list
- Mockup: `flow-03-sign-in-access-shell/flow.js` `roleLandingScreen` `.priority-grid` (Pending approvals + oldest waiting + possible duplicate; Returned awaiting new submission + waiting list panel).
- Files: `dashboard/app/(app)/queue/page.tsx` (counts from existing `GET /v1/change-requests` response; existing queue rows already render the waiting list), `dashboard/app/globals.css` (`.priority-grid`, `.priority-card` or reuse existing `.priority-summary-card` inventory pattern), `dashboard/components/QueuePages.test.ts`; backend reference `backend/app/api/v1/change_requests.py` / `backend/app/services/centres.py` (no aggregate oldest-waiting / duplicate-count field).
- DB change: none. API change: none under recommended option (see Q3).
- UI change: two count cards using existing `counts.pending` and `counts.returned` (no extra API call): Pending approvals (`counts.pending`) and Returned awaiting new submission (`counts.returned`, hint "Field team must submit a fresh request"). Omit oldest-waiting age and possible-duplicate count (not returned by API) — pending Q3 approval. Waiting list remains the existing queue list/table.
- Tests: extend `QueuePages.test.ts` for card titles/counts and zero/hidden states; existing queue rows tests unchanged.
- Done when: `QueuePages.test.ts` passes; live `/queue` renders cards + waiting list at 375/768/1440 px; axe clean; approved mockup differences documented.

## 2. HLD summary

- Components: `(app)/layout.tsx` stays a server component; renders `Sidebar` (existing server sidebar with client `NavLinks`) and new `Topbar` client component; breadcrumbs come from the single static route map in `domain/breadcrumbs.ts`; `/queue` page keeps `PageHeader` and adds count summary cards plus existing list.
- Data flow: session roles/name read from signed `anita_session` JWT in layout; layout already performs four role-gated best-effort GETs (`/v1/inventory/pending-summary`, `/v1/change-requests?status=pending&limit=1`, `/v1/equipment?model_review_state=pending&limit=1`, `/v1/notifications/unread-count`); no new blocking layout calls. `/queue` continues one scoped `GET /v1/change-requests` call supplying `counts` + items.
- Roles/security: presentation only — `requireRole` on pages and backend RBAC remain authoritative. Breadcrumb parents only become links when `canAccessPath(roles, parent)` is true; otherwise plain text. Topbar bell/badge shows only the user's own unread count (all authenticated roles). Topbar user menu displays session claims only.
- No new routes, no new dependencies, no schema/API changes (unless Q2/Q3 option B chosen).

## 3. LLD details

- `dashboard/domain/breadcrumbs.ts`: add exported pure helper e.g. `breadcrumbTrailForPathname(pathname: string, roles: string[], options?: { includeHome?: boolean }): BreadcrumbItem[]` resolving exact static routes in `BREADCRUMB_ROUTES` (ignore dynamic `[id]` patterns; return `[]` for unknown/dynamic routes so detail pages keep their entity-specific `<Breadcrumbs>`); reuse `breadcrumbTrail` + `safeBreadcrumbHref`.
- `dashboard/components/Topbar.tsx` (`"use client"`): props `{ roles: string[]; name: string; unreadCount?: number | null }`; renders `<header className="topbar">` with `<nav className="crumb" aria-label="Breadcrumb">` (only when trail non-empty), bell `<Link href="/notifications">` with `formatUnreadBadge`/`unreadBadgeLabel`, `<details className="topbar-user">` summary = initials + name, panel = name, role labels, form `action={logoutAction}` submit "Sign out". No fetch.
- `dashboard/app/(app)/layout.tsx`: wrap `<Sidebar … />` + `<div className="app-column"><Topbar roles={session.roles} name={session.name} unreadCount={unreadCount} /><main …>{children}</main></div>` (CSS grid shell updated; keep skip link first, keep all existing props/fetches).
- `dashboard/components/Sidebar.tsx`: per Q1, either keep sign-out (Option B) or keep identity block without duplicate sign-out form (Option A recommended).
- `dashboard/app/(app)/queue/page.tsx`: remove in-page landing `<Breadcrumbs>` duplicate; add two `priority-summary-card`-style cards above toolbar using `counts.pending ?? 0` and `counts.returned ?? 0` (shown only on status-independent landing? render always with counts map, hidden/label zero honestly); keep `PageHeader`, help `<details>`, filters, list.
- `dashboard/app/globals.css`: add topbar styles matching mockup tokens (`--surface`, `--line`, `--muted`, 44px height, sticky optional), `.app-column`, user menu, priority cards using existing `.priority-summary-card` conventions; responsive rules at ≤860/560 px.
- Migrations: none. API fields/errors: none.

## 4. Baseline (recorded 2027-01-01, before changes)

- Git branch: `commercial-quotation-workflow-delta`; working tree has existing uncommitted Flow 03 work (rows 2–9, 16–28) — left untouched.
- Docker: `anita-dev-dashboard-1` (127.0.0.1:3000, healthy), `anita-dev-backend-1` (127.0.0.1:18010, healthy), `anita-dev-postgres-1` (internal 5432). Local `lsof`: 3000 and 18010 owned by Docker; 5432 by local postgres.
- Dashboard checks: `npm run typecheck` → exit 0; `npm run lint` → exit 0; `npm run test` → 130 files / 983 tests passed, exit 0; `npm run build` → exit 0. No baseline failures.
- Android not in scope for this flow (web dashboard flow).

## 5. Questions / conflicts / decisions (two options each)

**Q1 — Where does Sign out live in the shell?** (mockup sidebar shows user + Sign out; row 10 asks for a topbar user menu with name/role + sign-out, "keep Sidebar sign-out or ensure one accessible sign-out")
- Option A (recommended): Topbar user menu becomes the single Sign out; Sidebar keeps read-only identity (name + roles). Update `Sidebar.test.ts` and add `Topbar.test.ts` sign-out assertion. One accessible sign-out everywhere, matches mockup topbar + avoids duplicate forms.
- Option B: Keep Sidebar Sign out as-is and topbar user menu shows name/role + a second Sign out. Zero existing test churn, but two "Sign out" buttons in the DOM on every page.

**Q2 — Add tickets / commercial approvals sidebar badges?** (mockup shows them; no ticket count API; approval-inbox would be a 5th layout call)
- Option A (recommended): Keep the four existing role-gated badges only; defer tickets/commercial badges (documented gap). No backend/API change, honours "no new blocking API calls".
- Option B: Add badges via backend delta (`TicketList` count field or count endpoint + OpenAPI/tests) and extra approval-inbox layout fetch, or a client-side post-render fetch. Touches Flow 06/07 APIs and increases per-page API load.

**Q3 — Priority cards on `/queue` when oldest-waiting and duplicate metrics are unavailable?** (mockup cards show counts + oldest waiting + possible duplicates; API only returns per-status counts)
- Option A (recommended): Render the two cards from existing `counts.pending` / `counts.returned` with truthful hints, omit oldest-waiting age and duplicate count; keep existing waiting list. No extra call/API change; approved mockup difference = two missing metrics.
- Option B: Add backend aggregate fields (`oldest_waiting_at`, `possible_duplicate_count`, or summary endpoint) to `ChangeRequestList` with API tests/openapi updates, then render full mockup cards. Larger backend change beyond Flow 03 UI scope.
- Option C: Defer cards entirely (mark row verified as design/QA reference only, since Flow 04 queue landing already exists).

**Q4 — Queue header help control wording?**
- Option A (recommended): Keep `<details>` summary "How decisions work" (accessible disclosure, existing test), mockup's "Request queue guide" button is represented by this details control.
- Option B: Relabel summary to "Request queue guide" (and update `QueuePages.test.ts`) for literal copy parity; still a details disclosure, not a new route/button.

**Q5 — Topbar breadcrumb vs existing page-level Breadcrumbs on detail routes?**
- Option A (recommended): Topbar renders the shared breadcrumb for exact static routes (e.g. `/queue` → Home / Centre approvals) and renders none on dynamic detail routes where the page's own `<Breadcrumbs>` already renders entity-specific trails; remove the now-duplicate `<Breadcrumbs>` from `queue/page.tsx`. No change to detail pages from other flows.
- Option B: Topbar renders generic pattern trails on every route and all page-level `<Breadcrumbs>` are removed; simpler DOM single source but loses entity-specific detail labels and edits 9+ pages from other flows.

## 6. Approval

Reply with approval (and any decision changes for Q1–Q5). After approval, `APPROVED` will be written to this file and rows 10–14 executed in order via `tracker.py`.
