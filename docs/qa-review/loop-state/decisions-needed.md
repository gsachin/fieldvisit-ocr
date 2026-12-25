# Decisions needed

Open product/ops/security decisions discovered during the 74-task loop. Do not guess policy.

## d-rm-054 / RM-054 — Inactive and merged centre visibility by role

- **Status:** OPEN — no permission change is made by RM-054 Batch 94. The directory status filter is implemented, but the allowed role/scope for inactive and merged centre records is not conclusively resolved by the existing tracker notes.
- **Owner:** Product + Security.
- **Question:** For users already allowed to read the centre directory, should `inactive` and `merged` records be visible to all those roles (`reporting_manager`, `master_data_admin`, `system_admin`, `inventory_user`; plus field-app `field_visitor` API scope), or should some roles be restricted to active records only?
- **Options:** (A) keep current shared `require_centre_read`/`CENTRE_ROLES` behavior for all statuses; (B) restrict inactive/merged statuses by role and enforce the same rule in API and dashboard; (C) expose only inactive but not merged, with explicit policy and API/UI tests.
- **Suggestion:** retain the current gate unless Product/Security approves a narrower matrix. Do not infer this decision from MDA-267's implementation status or broaden any read scope without an explicit decision.
- **Evidence/context:** `MDA-267` tracker row is Fixed for delivery of the status filter (Batch 70); `RM-061` remains Partly fixed with role-policy/browser caveats; `docs/qa-review/open-items.md` G08 decision notes require reconciliation. RM-054's filtered-total code itself does not change authorization.

## d-rm-077 / RM-077 / IU-127 / RM-072 — Direct report/export API role policy

- **Status:** OPEN — shared G13 decision. RM-072 is the current frozen-loop task; IU-127/RM-077 are related tracker identities. No code change is made pending policy.
- **Owner:** Product + Security (and mobile/API consumer owner if any).
- **Current behavior:** dashboard reports page and export proxy require `REPORT_VIEW_ROLES`; backend `/v1/reports/{visits,materials}` and `/v1/exports/{visits,materials}` require a resolved active actor and apply own/team/admin data scoping, but do not reject actor roles outside `REPORT_VIEW_ROLES`. Existing tests exercise `field_visitor` own-scoped visits/export. No Android source call to these endpoints was found by repository search; external clients remain unknown.
- **Question:** Which roles may call these backend endpoints directly, distinct from dashboard visibility? Decide `field_visitor` and `website_admin` explicitly; decide whether any role has a direct API-only exception. Keep actor/team/admin scoping in all choices.
- **Options:** (A) require backend `REPORT_VIEW_ROLES` on all report/export reads (field_visitor and website_admin receive 403); (B) retain actor-scoped direct API access for named roles, document endpoint/role/data-field scope and audit behavior; (C) define a distinct least-privilege API role set, e.g. dashboard report roles plus explicitly approved field-app roles.
- **Data considerations:** visit reports include ticket/centre/engineer IDs and names, district, service/model/equipment serial, status, timestamps and verification; material reports include transaction/ticket/material/centre/engineer data, quantities, status, reason and count references. Current report schemas do not expose GSTIN or user phone fields. Admin roles currently have broader scopes by implementation; policy approval must be explicit.
- **Recommendation:** do not change gates until Product/Security decide. Prefer C only if a real API/mobile consumer is confirmed; otherwise A is the least-privilege default. Regardless, preserve `require_actor` fail-closed behavior and actor/team/admin scoping; do not add service-global scope.
- **Verification after decision:** role matrix tests on each of the four endpoints; positive scope tests for allowed roles; 403 tests for denied roles; external/mobile consumer check; OpenAPI/route-matrix update if route gates change. Existing test failure in policy acceptance is distinct from current own-scope tests passing.


## d-mda-221 / MDA-235 — Cycle-count setup model (draft-then-start vs immediate-start)

- **Status:** OPEN — blocks MDA-235 (Batch 89 parked as `Decision needed — parked`) and duplicate P0 `MDA-221` (CSV `Decision gate — P0`).
- **Priority:** P1 (MDA-235) / P0 duplicate deadline on MDA-221; G06 build lifecycle, `g06-build-lifecycle`.
- **Owner:** PO/UX product owner.
- **Current live behaviour (verified this session):** Dashboard `createCountAction` always sends `start: true` (`dashboard/app/(app)/inventory/cycle-counts/actions.ts:101-104`) and redirects to the started count; the setup form already shows a server-computed pre-flight review/line counts (`CycleCountCreateForm.tsx:594-666`, backend `POST /v1/inventory/counts/preview`, `api/v1/inventory.py:1351-1361`) and recount title/lock/bad-`?previous=` blocking are delivered. Backend still supports draft creation (`StockCountCreate.start` defaults `False`, `api_schemas/inventory.py:788`; `create_count_session` creates `status="draft"` unless `payload.start`, `services/inventory.py:8708-8759`) and `/counts/{id}/start`. Draft UI remains for API-created/existing drafts: list `Draft` status filter (`lib/cycle-counts.ts:23-31`, `cycle-counts/page.tsx:164-176`), `CycleCountSheet.tsx:1104-1145` Draft count panel + `Start count` → `startCountAction` (`actions.ts:208-238`).
- **Question to decide:** Pick ONE setup model, record it, and make dashboard/API/UI consistent:
  - **Model A — draft-then-start:** dashboard setup creates a draft (`start:false`), shows review/preview, and the user clicks `Start count` (existing `/counts/{id}/start`, draft panel and Draft status filter); update copy/tests accordingly, including how retry/idempotency behaves across the two steps.
  - **Model B — immediate-start with preview:** keep the review/preview on the setup screen and submit `start:true` as today; decide the fate of the `Draft` status filter, `CycleCountSheet` draft panel/`Start count`, and `startCountAction` — either keep them explicitly for API-created/pre-existing drafts or remove them. If removed, decide whether the backend draft creation path (`start:false`) also remains for API callers or is retired/deprecated.
- **Constraints / facts to preserve:** `INVENTORY_ROLES` gate (`inventory_user`, `master_data_admin`, `system_admin`); preview is read-only and returns only location/scope/material_count/line_count (no expected quantities or variance values, so blind count secrecy is preserved); non-admin blind-off is blocked (`BLIND_COUNT_FORBIDDEN`); recount locks location/scope/blind server-side; Android has no cycle-count API consumer. No schema/API decision should be guessed.
- **Recommendation:** PO picks Model A or Model B and explicitly states whether API-created drafts remain supported; implement the chosen model in one follow-up batch (dashboard flow/tests; backend only if API draft path changes), then close MDA-235, MDA-221 and preview duplicate MDA-206 review notes. Until then keep status `Decision needed — parked`; do not mark `Resolved per decision`.
- **Evidence:** `docs/qa-review/loop-state/task-2-MDA-235.md`; targeted this session: backend `tests/test_mw20_cycle_counts.py` 14 passed; dashboard `CycleCountPages/Sheet/actions/lib-cycle-counts` 70 passed. No browser/Playwright or PostgreSQL runtime available.


## d-iu-103 / IU-103 — Cycle-count location-scoped visibility (pre-existing parked decision referenced by MDA-248)

- **Status:** OPEN / already parked in tracker (`IU-103` = `Decision needed — parked`); not newly discovered by the loop, retained here because closing MDA-248 as `Fixed` explicitly leaves this scope question unresolved.
- **Owner:** PO/security/product (coordinate with inventory/transfer/receipt visibility decisions IU-065, IU-093, IU-095).
- **Current live behaviour:** all `INVENTORY_ROLES` (`inventory_user`, `master_data_admin`, `system_admin`) can list/view/operate cycle counts for all locations; `list_count_sessions` and `get_count_session` (`backend/app/services/inventory.py:9535,9541`) apply no actor/location restriction; dashboard pages/actions require `INVENTORY_ROLES` only. No general user-location assignment/authority model exists (engineer/van links are not an inventory assignment model).
- **Question to decide:** (a) keep global cross-location count access for all inventory roles and document it in MW-20/role matrix, (b) restrict count list/detail/create/start/submit/cancel to locations assigned to the user (requires defining the assignment source/authority), or (c) apply different scoping for read-only roles/approvers. Record options, impact, decider and date; add server-side enforcement + role/scope tests if restrictions are chosen.
- **Recommendation:** do not guess; keep IU-103 parked until PO/security records a decision. Do not reopen MDA-248 for this separate RBAC/scope policy.
- **Evidence:** tracker row IU-103 and `docs/qa-review/review_results.jsonl` IU-103 (prior review); `docs/qa-review/loop-state/task-3-MDA-248.md`. No code change.


## d-mda-301 / MDA-301 / EQ-F-03 — Equipment history scope and role matrix for GET /v1/equipment/{id}/history

- **Status:** OPEN — blocks MDA-301 (Batch 91 parked as `Decision needed — parked`); coordinate with separate P0 `MDA-302` equipment read-scope (`Decision gate — P0`), `MDA-300` attachment access, and ticket/commercial role policy. No policy is endorsed by parking; current `ticket_count 0` for `master_data_admin` is not approved policy.
- **Priority:** P1, G10 `g10-build-security`, required outcome "Count matches policy."
- **Owner:** PO/security (with architecture/product); record decider and date in this entry.
- **Current live behaviour (verified this session at HEAD `75781b3`):**
  - Backend `GET /v1/equipment/{equipment_id}/history` (`backend/app/api/v1/masters.py:296-312`) depends only on `require_actor` (any active actor; service/workload callers must present `X-Actor-Id`/`X-Actor-Phone`/`X-User-Token` and fail closed `401 ACTOR_REQUIRED` when unresolved — `deps.py:382-406`; no service-kind bypass). Route computes `is_approver = bool(roles & TICKET_APPROVER_ROLES)` where `TICKET_APPROVER_ROLES = {reporting_manager, system_admin}` (`deps.py:17-28`) and `is_admin = system_admin in roles`, then calls `history_service.equipment_history` with actor and `team_user_ids`.
  - `backend/app/services/history.py:16-57` selects tickets with `Ticket.equipment_id == equipment.id`, limit 100. If actor present and not admin, conditions start with `Ticket.visitor_user_id == actor.id`; `manager_user_id == actor.id` and team visitor ids are appended only when `is_approver`. Pure `master_data_admin` is neither ticket approver nor system admin (`MODEL_REVIEW_ROLES = MASTER_DATA_ROLES = {master_data_admin, system_admin}`, `deps.py:47-52`), so it gets only own-visited tickets -> `ticket_count: 0` for equipment with tickets linked to others (cap 100; `ticket_count = len(items)`).
  - Each visible item currently includes `serialize_ticket(..., include_events=True)` (`services/tickets.py:134-221`: code, status/approval, manager/engineer names, completion notes, job outcome/reason, verification status, customer feedback rating/text, location, events) plus `materials` and `attachments` metadata (`services/history.py:37-52`). `EquipmentHistoryOut` (`api_schemas/masters.py:133-136`) has `equipment`, `tickets`, `ticket_count` only — no scope/masking metadata.
  - Dashboard `/equipment/[id]` (`dashboard/app/(app)/equipment/[id]/page.tsx:28-48,201-345`) was added in Batch 18 `297fbc6`: page gate `requireRole(MODEL_REVIEW_ROLES)`, calls history with `session.phone`, renders count/empty state and full ticket cards; ticket/attachment links are shown only when `canOpenTickets = hasRole(session, TICKET_APPROVER_ROLES)`. Pure MDA therefore sees equipment facts, `0 linked service tickets visible`, empty history and no links. Reporting managers cannot open the page (page gate excludes them) though BRD matrix gives Manager Read on Model/equipment master; that tension also needs reconciliation. `website_admin`, `inventory_user`, and field visitors are blocked from the page but can still call the backend route directly (`require_actor` only), receiving equipment facts and full tickets in their own visitor scope where applicable (overlaps MDA-302).
  - Tests at HEAD `75781b3`: backend `tests/test_equipment_history.py` (2 tests) covers full admin/service history and field visitor 0 vs shared ADMIN_PHONE (which holds both `master_data_admin` and `system_admin`) 1; no pure-MDA/role-matrix history test exists. Dashboard `EquipmentHistoryPage.test.ts` (4 tests) covers admin links, pure MDA text/no links, empty state and 404. Targeted run: backend 4 passed (2 history + 2 G10 review/list), dashboard 3 files 72 passed.
- **Policy source tension (BRD v1.0 / PO addendum):** `docs/build-brds/01_Dashboard_BRD_v1.0.md:98-110` matrix gives Model/equipment master: Manager Read, Master data Yes, Inventory Read, Finance No, Website No, System admin Yes; ticket approvals/assignment: Master data No; service reports/completion: Master data No. DB-09 (`:135`) requires viewing equipment records and service history by centre/serial/Equipment CRM ID/model (R1.1 Partial). PO addendum WF-16 (`docs/build-brds/delta/01_Dashboard_PO_Rectification_Addendum_v1.0.md:135-137`) gates equipment/model pages to `master_data_admin`/`system_admin` and acceptance expects history to load for authorised scopes (defect #14 regression) but does not define ticket-level scope, detail fields or masking. `docs/qa-review/open-items.md:214` still lists this decision (3) as open; `docs/qa-review/review_results.jsonl` C3 is `Decision needed`. BRD leans toward *some* MDA equipment-history visibility (not current 0), but does not settle whether detailed ticket/service content can be shown.
- **Question to decide (record all four):**
  1. **Role matrix and API gate** for history/list/detail: allowed roles and scope for `system_admin`, `master_data_admin`, `reporting_manager`, `inventory_user`, `website_admin`, `field_visitor` (Android/none), plus service/workload callers acting as resolved actors; reconcile BRD Manager Read vs page gate `MODEL_REVIEW_ROLES`; decide whether `/v1/equipment/{id}/history` gets an explicit role allow-list/dependency and coordinate `MDA-302`/`MDA-300`.
  2. **Scope for permitted roles** (especially `master_data_admin`): (a) all linked tickets read-only across linked equipment subject to equipment read scope; (b) defined subset (e.g. centre/team/assignment/own/status); or (c) documented exclusion/0 with explanatory scope metadata and BRD role-matrix alignment. If "all", decide whether `ticket_count` is true total or capped visible count (current query limits 100).
  3. **Detail level and masking** for `master_data_admin` / other non-approver readers: full current ticket payload (completion notes, feedback, verification, materials, attachment metadata, events, engineer/customer identifiers) vs service-summary projection vs masked fields. Must not expose ticket approval or service-report actions restricted by role matrix; decide whether attachment links/metadata are visible and align with attachment access policy.
  4. **Implementation contract and tests:** use an explicit equipment-history permission/role computation (not indirect `TICKET_APPROVER_ROLES`); define dual-role user union behavior (e.g. MDA+field_visitor, MDA+manager, MDA+system_admin) and `ticket_count` semantics; add backend tests for allowed/denied roles, counts, masking and missing-actor fail-closed; update dashboard copy/links/tests if MDA count changes; update OpenAPI/docs if scope metadata is added. Record decider/date and close MDA-301 only after policy + tests.
- **Recommendation:** do not guess policy. Keep MDA-301 `Decision needed — parked`; PO/security records decisions 1–4 above, then implement explicit permission/masking/tests in a follow-up batch. Do not add tests that freeze current `master_data_admin = 0` while undecided. Refresh/close duplicate gate notes once decided.
- **Evidence:** `docs/qa-review/loop-state/task-4-MDA-301.md`; review verdict APPROVE on parking at `ses_d55ee2795ffey7q4eT5TnquFIX`; targeted backend 4 passed / dashboard 72 passed this session; no browser/Playwright/PostgreSQL runtime.



## d-mda-311 / MDA-311 / NAV-UX-04 — Per-role overview/landing page vs explicit role-home map, badge coverage and queue age summary

- **Status:** OPEN — blocks MDA-311 (Batch 92 parked as `Decision needed — parked`); coordinate duplicate `MDA-321` (row 465, `Partly fixed` Batch 73) and `MDA-314` in same open-items cluster. Parking endorses no product direction; existing explicit `ROLE_HOME` map, badges, queue oldest-first/age cue and header meta are live.
- **Priority:** P1, G01 `g01-build-shell`, required outcome "Verified."
- **Owner:** PO/UX (with product/design); record decider and date in this entry.
- **Current live behaviour (verified this session at HEAD `d775391`):**
  - **C1 home/landing:** `dashboard/domain/access.ts:333-366` replaces the first-visible-`NAV_LINKS` heuristic with explicit `ROLE_HOME` map for all 6 roles (field_visitor/website_admin → `/notifications`; inventory_user → `/inventory`; reporting_manager/master_data_admin/system_admin → `/queue`) and deterministic `ROLE_HOME_PRIORITY` for multi-role precedence; unknown/empty → `/no-access`. Callers: `dashboard/app/page.tsx:8`, `app/login/actions.ts:57`, `app/auth/callback/route.ts:64`, `app/(app)/no-access/page.tsx:22`, `components/Sidebar.tsx:23` (brand link home). No dedicated overview/landing/role-dashboard page exists under `dashboard/app/(app)`; Batch 37 note and `agent-handoff-prompt.md:61` flag overview/landing page as product decision.
  - **C2 badges:** `app/(app)/layout.tsx:21-73` best-effort parallel `apiGet`: `/v1/inventory/pending-summary` (INVENTORY_ROLES), `/v1/change-requests?status=pending&limit=1` → `counts.pending` (APPROVER_ROLES), `/v1/equipment?model_review_state=pending&limit=1` → `state_counts.pending` fallback `total_count` (MODEL_REVIEW_ROLES), `/v1/notifications/unread-count` (authenticated). `components/NavLinks.tsx:112-139,225-256` renders badges with aria labels (`${n} pending centre approvals`, `${n} pending equipment reviews`, `${n} pending inventory movements`, unread label) and hides zero via `formatPendingBadge`/`formatUnreadBadge`; failures degrade to null/no badge. Backend queue `counts` (`api/v1/change_requests.py:37-80`, `services/centres.py:1322-1347`) is independent of `limit=1`; equipment `state_counts`/`total_count` (`masters.py:634-765`); notifications count actor-scoped (`notifications.py:59-69`). Caveat: `GET /v1/equipment` (`masters.py:167-200`) still uses `require_actor` only with no `MODEL_REVIEW_ROLES` allow-list/record scope — pre-existing `MDA-302` P0 decision gate, not introduced by badge fetch.
  - **C3 queue order/age:** backend `list_change_requests` (`services/centres.py:1256-1319`) sets `oldest_first` when `order == "oldest"` or (`order is None` and `status == "pending"`), orders `(created_at asc, id asc)` with matching keyset cursor; explicit `order=newest` and other statuses remain desc; invalid `order` 422 (`api/v1/change_requests.py:37-80`). Dashboard `lib/queue.ts:58-60,80-139` defaults pending→oldest else newest; `app/(app)/queue/page.tsx:321-330` Order selector, `:411-493` relative age + `>48h old` pending cue (`lib/queue.ts:220-241`) + UTC tooltip, `:531-557` order-aware pager (`Next page` vs `Load older`). Minor nuance: `queueAgeCue` fires at `hours >= 48` while copy says strictly `>48h`; deployment header has no `{n} pending · oldest {age}` summary (per-row cue only) — MDA-321 asks for that optional summary.
  - **C4 header meta:** `lib/queue.ts:284-296` `queueMetaLabel` maps pending→"pending approvals", approved→"approved requests", returned→"returned for correction", rejected→"rejected requests"; `queue/page.tsx:160-169` renders `.queue-meta-count` + `.meta-label`; `app/globals.css:377-405` gives count `--ink` 17px/600 and `.page-meta .queue-meta-count + .meta-label` 11.5px.
  - **Tests this session:** dashboard `access.test.ts` (33), `NavLinks.test.ts` (10), `lib/queue.test.ts` (10), `QueuePages.test.ts` (13), `AppLayout.test.ts` (1), `Sidebar.test.ts` (2) → **69 passed**; backend `test_g09_queue.py` order/age test + pending-position test + `test_mw01_3_read_model_nav.py` → **5 passed**. `AppLayout` badge endpoint/role-gating/null-degradation wiring has no dedicated test (`AppLayout.test.ts` only skip-link/focusable main; optional follow-up only if code touched). Authenticated 390/768/1440 browser/keyboard and PostgreSQL runtime unavailable.
- **Question to decide (record all four; decider/date):**
  1. **Landing/overview direction (C1):** recommended default — **accept the existing explicit `ROLE_HOME` map/priority as the product answer** and close MDA-311/MDA-321 with no code (all 6 roles map to permitted homes; multi-role precedence matches prior first-visible order; empty/unknown → `/no-access`). Alternative — build a dedicated per-role overview/landing page: define which roles see it, permitted metrics/widgets/actions per role, route/nav placement, whether it replaces or complements existing role homes/brand link, landing redirect behavior for root/login/callback/no-access, data/PII scope aligned with BRD role matrix (coordinate `MDA-302` equipment scope), and component/e2e tests.
  2. **Badge coverage/semantics (C2):** confirm the four current badge-bearing modules/endpoints above or specify any additional actionable modules (e.g. service tickets pending approval, commercial approvals inbox) with endpoints, role gates and count semantics; note optional `AppLayout` fetch-gating test and `MDA-302` API-gate alignment.
  3. **Queue ordering/age (C3):** accept current pending oldest-first default + Newest/Oldest selector + per-row relative age + `>48h` cue + UTC tooltip (other statuses newest-first), or require MDA-321's Inventory-style header summary `{n} pending · oldest {age}`; if touching UI, confirm threshold wording (`48h+ old` or adjust comparison at exactly 48h).
  4. **Coordination/verification:** reconcile duplicate `MDA-321` (row 465) and `MDA-314` notes once decided; authenticated browser/keyboard visual verification at 390/768/1440 remains unrun and is a release caveat.
- **Recommendation:** do not build a new overview page or new badge modules without decision. PO/UX records acceptance of the explicit role-home map and current badges/queue behavior (or specifies an overview page/header summary/etc.); on acceptance, close MDA-311 and MDA-321 as Fixed with no code change. If an overview/summary or extra badges are specified, implement in a follow-up batch with explicit role/data/PII scope and tests, then close. Do not invent product scope while parked.
- **Evidence:** `docs/qa-review/loop-state/task-5-MDA-311.md`; review verdict APPROVE on parking at `ses_d55e68d17ffeU65pUyI1nk7YCX`; targeted dashboard 69 passed / backend 5 passed this session; no browser/Playwright/PostgreSQL runtime.


## d-rm-047 / RM-047 / COM-FN-08 — Finance export role/scope and outbox monitoring gate

- **Status:** OPEN — blocks RM-047 (Batch 93 parked as `Decision needed — parked`); coordinate `DEC-01`, `RM-034`, `RM-039`, `RM-035`/`RM-036`/`RM-038`, `MDA-133`/`MDA-137`, `RM-046`. Parking endorses no role/scope policy.
- **Priority:** P1, G12 `g12-build-export`; required outcome "Scope enforced; preview audited distinctly."
- **Owner:** Product + Security (with Finance input on consumer/bulk GSTIN/PII export controls); record decider and date in this entry.
- **Current live behaviour (verified this session at HEAD `6dfb21e`):**
  - Backend `GET /v1/commercial/finance-export` (`backend/app/api/v1/commercial.py:759-816`) is gated by `require_finance_reader` (`backend/app/api/deps.py:471-473`) = `APPROVER_ROLES` = {`reporting_manager`, `master_data_admin`, `system_admin`} (`deps.py:17-21`); `SYSTEM_ADMIN_ROLES` = {`system_admin`} (`deps.py:54`). `RoleCode` has exactly six roles (`backend/app/db/models/enums.py:12-18`) — no finance/commercial sales role exists.
  - Route validates `format in {json,csv}` and inverted windows 422; `build_finance_export(db, from_date, to_date)` (`backend/app/services/commercial.py:2955-3087`) applies no actor/centre/team filter, exports all-centre issued/accepted quotations, approved POs, non-blocked releases with customer/centre GSTINs, place of supply, values, PO numbers and releases, capped at 10,000 rows.
  - Audit action is distinct: `finance_export_previewed` when `preview=true`, `finance_exported` otherwise, with actor/format/preview/from/to/counts/request_id (`commercial.py:786-801`); CSV response has `private, no-store`, `nosniff` headers (`:807-815`). This preview-distinct audit was delivered in Batch 16 `43627cc` and is regression-tested (`backend/tests/test_g12_commercial_p1.py:336-366`; `test_finance_export.py`).
  - Backend `GET /v1/commercial/outbox-report` (`commercial.py:819-826`) also uses `require_finance_reader` (`APPROVER_ROLES`); payload is aggregate per-type counts and oldest timestamps, no GSTINs/values. `docs/sdlc/28-mod07-finance-connector-scope.md:96` documents outbox-report using the "same reader gate".
  - Dashboard `/commercial/finance-export` (`dashboard/app/(app)/commercial/finance-export/page.tsx`) gates `requireRole(APPROVER_ROLES)` (`:57`), fetches preview with `format=json&preview=true` (`:73-82`), shows audience/scope banner noting company-wide export and pending dedicated finance role (`:144-159`), gates downloads on explicit all-dates confirmation/window validation (`:161-244`), and renders/fetches outbox monitor only when `hasRole(session, SYSTEM_ADMIN_ROLES)` (`:65,91-101,297-368`). BFF proxy `dashboard/app/api/commercial/finance-export/route.ts:22-72` checks session 401, `APPROVER_ROLES` 403, strict window 400, allow-listed query, forwards session phone, returns private/no-store/nosniff.
  - Live tests this session: backend targeted **9 passed**; dashboard targeted **3 files, 72 passed**. Authenticated browser/Playwright and PostgreSQL runtime unavailable/unverified.
- **Questions to decide (record all; include decider/date):**
  1. **DEC-01 role model (Option A vs B):** add finance (and commercial sales) role(s) to `RoleCode`/seed/matrix with own gates for quote/PO/release/finance export (Option A, addendum recommends least privilege) or keep `APPROVER_ROLES` overloaded (Option B). Define which roles may preview/download finance export and read outbox monitoring; coordinate `RM-039`/`RM-048`, `RM-035`/`RM-036`/`RM-038`, `MDA-133`/`MDA-137`, `RM-046`.
  2. **Finance export scope per permitted role:** explicitly accept company-wide all-centre export for `APPROVER_ROLES` (document accepted GSTIN/PII exposure + controls), or define own/team/centre/window restrictions and the scope authority source; define allowed data fields (customer GSTINs, place of supply, values, POs, releases) per role; decide whether bulk GSTIN/PII exports need quota, approval, dual-control or extra audit monitoring.
  3. **Outbox monitoring gate/destination:** accept current dashboard system_admin-only UI while backend API stays `APPROVER_ROLES`, or narrow backend `GET /v1/commercial/outbox-report` to `SYSTEM_ADMIN_ROLES` (technically test-safe; existing outbox tests only assert field 403/admin 200) and update `docs/sdlc/28-mod07-finance-connector-scope.md:96`/API tests; decide whether monitoring stays on `/commercial/finance-export` or moves to admin/ops surface, and whether RM/MDA need API read.
  4. **Preview audit policy:** confirm retaining distinct `finance_export_previewed` action (live Batch 16, actor/format/preview/from/to/counts/request_id) vs not auditing preview or alternate naming/schema; note `preview=true&format=csv` currently audits `finance_export_previewed` and returns CSV — confirm whether preview is JSON-only or any format.
  5. **Post-decision delivery/verification:** implement role/scope server-side + BFF/page gates, update dashboard scope banner (`RM-034`), add backend API tests for role/scope gates and audit actions, update component tests, refresh OpenAPI/docs and `docs/sdlc/28` if gate/roles change; authenticated browser/Playwright and PostgreSQL verification where required.
- **Recommendation:** do not force-decide `DEC-01`/scope. Preserve current Batch 16 behaviour and parked state until Product + Security (with Finance input) records decisions 1–4 with decider/date in this entry or a linked `DEC-01` record; then implement enforcement, banner/tests in a follow-up batch. If PO accepts current company-wide `APPROVER_ROLES` access, still explicitly decide the backend outbox gate and document accepted risk/controls (window gating, confirmation, distinct preview/export audit) before closing RM-047; do not add tests freezing undecided role/scope policy.
- **Evidence:** `docs/qa-review/loop-state/task-6-RM-047.md`; review verdict APPROVE on parking at `ses_d55dec018ffeMO5osI6IcvVpR9`; backend targeted 9 passed / dashboard 3 files 72 passed this session; no browser/Playwright/PostgreSQL runtime.


## d-iu-001 / IU-001 - Inventory priority summary: no-minimum card and replenishment definition

- **Status:** OPEN - IU-001 remains `Partly fixed` after Batch 96 verification. Existing Batch 54 two-card summary (Pending approvals + Below minimum) is live and passes 19 targeted tests.
- **Priority:** P2, G07 `g07-build-inventory`; required outcome "Priority summary should be visible above the fold and self-explanatory."
- **Owner:** PO/UX (with inventory); record decider and date.
- **Questions to decide:**
  1. Should a `No minimum set` count appear in the compact `/inventory` priority summary, or stay only in the detailed Stock on hand cards? Approved S4 names only Pending approvals and Below minimum.
  2. Confirm the replenishment / Below minimum metric definition: current live value is `low_stock = out_of_stock + below_minimum` from `/v1/inventory/stock-summary`, linking to `?stock_status=low`. Define whether no-minimum rows must be excluded/explained further (MW-08/DEC-03 related).
  3. Confirm priority order and maximum card count if more cards are added.
- **Recommendation:** keep the current two cards (matches approved S4) and close the no-minimum question by recording that no-minimum counts stay in detailed stock summary only; schedule authenticated browser above-fold verification at 390/768/1440px separately.
- **Evidence:** `docs/qa-review/loop-state/task-9-IU-001.md`; dashboard targeted 19 passed; no code change.

## d-iu-019 / IU-019 (shared root IU-020, IU-031, IU-081, IU-086) - Stock transfers list remaining filters, counts and previous paging

- **Status:** OPEN - IU-019 remains `Partly fixed` after Batch 99 verification. Batch 62 delivered source/destination/material filters, visible validation for invalid status/UUID/cursor, allowlisted `error_code` (no raw `?error`), filter-preserving Next paging, filtered empty state and Clear all.
- **Priority:** P2, G04 `g04-build-records`; required outcome "Truthful, working filters, totals and paging."
- **Owner:** PO/UX with Backend; record decider and date.
- **Questions to decide:**
  1. Which additional search filters are in scope: transfer code, actor (created/dispatched/received/cancelled by), and date range (which timestamps, inclusive/exclusive, timezone handling)?
  2. Total count and per-status counts: add `total_count` to `StockTransferList` (possibly per-status counts), with accepted query cost/indexes; decide cursor paging semantics (total matching filters, not just page).
  3. Previous/First paging: reverse cursor, cursor stack in URL, or offset? Must keep deep-linkable filter/cursor URLs truthful.
  4. Optional page-size/sort controls and whether any of these alter mobile/external API consumers.
- **Recommendation:** keep Batch 62 current surface truthful; implement only after PO/Backend agree the minimal filter set and counts/paging contract in the API schema/OpenAPI and tests.
- **Evidence:** `docs/qa-review/loop-state/task-12-IU-019.md`; backend targeted 1 passed; dashboard targeted 18 passed; no code change.

## d-iu-030 / IU-030 — Transfer receipt reason capture policy

- **Status:** OPEN — blocks the final buildable prong of IU-030 (Batch 102 keeps `Partly fixed`); no receipt reason field or API input exists.
- **Owner:** Product/domain owner (warehouse/transfer operations), with backend + dashboard leads for implementation if approved.
- **Question:** Should receiving a dispatched stock transfer capture a reason/note? Current model has cancellation reason only (`StockTransfer.cancel_reason`); `receive_stock_transfer` takes no reason and `StockTransferOut` exposes created/dispatched/received/cancelled actor/times plus cancellation reason (verified in `backend/app/services/inventory.py:3893-3910,4037-4055`, `backend/app/api_schemas/inventory.py:259-320`; transfer detail renders those fields). Decide whether absence is acceptable and documented, or whether a receipt note/reason is required.
- **Options:** (A) no receipt reason — document that only cancellation requires a reason (suggested default; matches current schema and avoids migration; acceptance notes receipt reason as not modelled); (B) optional receipt note (define field/length/masking/audit/export and migration + receive UI/API); (C) mandatory receipt reason 10–500 chars (same contract work plus validation/error mapping and tests; coordinate with cancelled reason policy).
- **Data considerations:** migration would be additive nullable field if B/C; existing received rows would have no historical reason; audit payloads/CSV/report exposure must be decided; do not expose extra PII.
- **Recommendation:** keep current behavior (A) unless operations has a concrete need for exception/damage/discrepancy notes on receipt; if B/C is chosen, implement migration + schema/service/OpenAPI + receive action/dialog inline validation and tests in a follow-up batch. Authenticated 390/768/1440px browser/AT verification remains unavailable regardless.
- **Evidence:** `docs/qa-review/loop-state/task-15-IU-030.md`; targeted re-verification this session: dashboard `TransfersPages.test.ts` + `lib/transfers.test.ts` 29 passed; backend `test_mw19_stock_transfers.py` 13 passed; script suite 169 passed / 1 pre-existing hardcoded-163 failure after LF normalization of `docs/openapi.json`.

## d-iu-051 / IU-051 — Transfer URL prefill parameters and Transfer stock shortcut placement

- **Status:** OPEN — remaining buildable prong of IU-051 after Batch 65 scale/role work; Batch 105 keeps `Partly fixed`. No code change.
- **Owner:** Product/UX with inventory lead (dashboard placement/wording and role visibility).
- **Current behaviour (verified):** `/inventory/transfers/new` accepts no `searchParams` and renders `TransferWizard` with empty source/destination/material/reason; material/location pages have no `Transfer stock` links (only transfers list has `New transfer`). Wizard already supports server material search beyond 200 and location search pickers; `TRANSFER_ROLES` gate applies.
- **Question:** Define URL prefill and shortcut contract: which query parameter names/format (`source_location_id`/`destination_location_id`/`material_id` matching API naming vs short `source`/`destination`/`material`), validation for malformed/inactive ids, whether invalid ids show a visible warning or are ignored; which pages show `Transfer stock` links (material detail/list, location detail/list, stock/balance rows, ticket material rows?) and under which roles/conditions; and exact link wording/placement.
- **Options:** (A) no shortcuts/prefill — leave wizard entry only from Transfers list and document; (B) read-only prefill params on `/inventory/transfers/new` using existing API field names + links from material and location detail pages only for transfer-authorized roles (suggested default for scope control); (C) broader shortcuts across lists/stock rows/tickets plus prefill (requires placement/wording review and more tests).
- **Recommendation:** if shortcuts are wanted, choose B with API-style parameter names (`source_location_id`, `destination_location_id`, `material_id`), invalid/inactive ids ignored with a non-blocking notice, links only on detail pages for `TRANSFER_ROLES`; otherwise choose A. Do not invent parameter names/placement without decision. Real browser/e2e 390/768/1440px keyboard checks remain unavailable regardless.
- **Evidence:** `docs/qa-review/loop-state/task-18-IU-051.md`; current code checked `dashboard/app/(app)/inventory/transfers/new/page.tsx:20-88`, `dashboard/components/TransferWizard.tsx:132-263,360,586-671`; targeted this session `TransferWizard`/`TransferNewPage` 25 passed; full dashboard 848 passed / 1 pre-existing failure.

## d-iu-057 / IU-057 — Receipt list chips, page-size, history-aware material filter and timezone confirmation

- **Status:** OPEN — remaining UX/contract choices for IU-057; Batch 108 keeps `Partly fixed`. Delivered/tested: inline date validation, error-vs-empty guard, Showing X–Y of Z + First/Previous/Next cursor trail, location/reference search (supplier/GRN/line/invoice/material code Batch 106), UTC boundary labels + IST display/UTC hover.
- **Owner:** Product/UX + deployment owner (timezone) with inventory lead.
- **Questions:** (1) Confirm target timezone: current contract is UTC calendar-day filter boundaries with IST display + UTC hover titles (`ReceiptsDateFilterPage`/`receipts-filters` tests); is that the final deployment policy or should filters move to IST boundaries? (2) Page-size control options/default (suggest 25/50/100/200, default 50) and whether changing page size resets cursor trail. (3) Removable active-filter chips wording/behaviour and Clear-all placement. (4) History-aware material filter: include inactive/deactivated materials referenced by receipts (suggest server-searched filter over `include_inactive=true` with fallback option for selected inactive id) while keeping receipt-creation material picker active-only; confirm API/UI contract.
- **Options:** (A) keep current UI/contracts and document limitations; (B) implement suggested chips + page-size + include-inactive/server-searched material filter after timezone confirmation; (C) broader redesign.
- **Recommendation:** confirm UTC filter boundaries + IST display policy (A for timezone), then B for chips/page-size/history material filter preserving creation picker active-only; add backend/component tests and authenticated 390/768/1440 keyboard checks. Do not change timezone semantics or broaden inactive material creation scope without decision.
- **Evidence:** `docs/qa-review/loop-state/task-21-IU-057.md`; targeted this session receipt dashboard suites 8 files 60 passed; backend `test_g05_receipts_list_filters.py` 4 passed; full backend 632 passed/3 skipped; full dashboard 850 passed/1 pre-existing.

## d-iu-058 / d-iu-060 — Save & add another GRN line-number policy

- **Status:** OPEN — shared product decision for IU-058/IU-060; dropped-line defect fixed Batch 66 (Entered `grn_line_no` preserved through redirect/URL/prefill), backend duplicate key unchanged; Batch 109 keeps IU-060 `Partly fixed`.
- **Owner:** Product/UX + inventory operations (receipt data-entry policy).
- **Current behavior:** `createSupplierReceiptAction` carries `grn_line_no` into add-another redirect; `SupplierReceiptForm` prefills it and preserves in Choose another material; backend duplicate key includes normalized supplier, GRN/invoice reference, serial and line number, so same/blank line returns 409 `RECEIPT_DUPLICATE` with existing receipt link while distinct line numbers allow multiple lines. Line input is optional with hint `Preserved by Save & add another`.
- **Question:** On `Save & add another` for the same supplier/GRN/material, should line number be preserved as-is (current), auto-incremented to next numeric line, or cleared with a clearer duplicate prompt? Define blank/non-numeric line handling and whether the backend duplicate key stays as reviewed (same material/supplier/GRN/serial/line blocked).
- **Options:** (A) preserve entered line only (current) and improve duplicate prompt to point at GRN line no./existing receipt (suggested least-surprise; no backend change); (B) auto-increment numeric line for same supplier+GRN+material (define blank->1/2? non-numeric behavior, multi-GRN/supplier switch, and tests); (C) clear line and block/guide blank-line second receipt with explicit prompt.
- **Recommendation:** choose A unless operations requires automatic numbering; keep backend duplicate key as designed and add browser/e2e multi-line fixture validation. Authenticated browser checks unavailable regardless.
- **Evidence:** `docs/qa-review/loop-state/task-22-IU-060.md`; targeted this session receipt dashboard suites 8 files 60 passed; backend `test_receipt_duplicates_idempotency_and_serials` 1 passed; full backend 632 passed/3 skipped; full dashboard 850 passed/1 pre-existing.

## d-iu-061 (shared with d-iu-057) — Receipt list page-size and history-aware material filter

- **Status:** OPEN — IU-061 remains `Partly fixed` after Batch 110 verification; the same remaining UX/contract choices are captured in `d-iu-057` above (page-size options/reset, removable chips, history-aware server-searched material filter including inactive/referenced materials, timezone confirmation).
- **Evidence:** `docs/qa-review/loop-state/task-23-IU-061.md`; backend `test_g05_receipts_list_filters.py` 4 passed; receipt suites 8 files 60 passed.

## d-iu-081 (shared with d-iu-019) — Transfer status tabs, active-filter chips, result summary and sort/page-size

- **Status:** OPEN - IU-081 remains `Partly fixed` after Batch 112. The counts/tabs/summary/sort items are the same list-contract decision family as `d-iu-019` (IU-019/IU-020/IU-031/IU-086); this entry records the IU-081 presentation specifics without duplicating the shared decision.
- **Owner:** PO/UX with Backend/inventory; record decider and date in `d-iu-019` or this entry.
- **Delivered/verified (Batch 62 + Batch 112):** inline validation alert for unknown status/malformed UUID/cursor with recovery link; source/destination/material filters forwarded and preserved on Next page; Clear all; filtered empty state; lifecycle links Dispatched/Received/Cancelled with active `aria-current="step"`; cancelled list aside fixed to state `most recently cancelled first` matching backend `cancelled_at desc` ordering (other status views stay `newest first` matching `created_at desc`).
- **Questions to decide (fold into `d-iu-019`):**
  1. Status tabs: should an `All` tab be added alongside the lifecycle links, and should tabs show per-status counts (`All (N) · Dispatched (N) · Received (N) · Cancelled (N)`) with `aria-current="page"` instead of `step`? Depends on `StockTransferList` total/per-status count contract and count query cost.
  2. Result summary: decide total matching filters (server total_count) vs per-page-only copy; confirm wording for cancelled (`most recently cancelled first`) vs other statuses (`newest first`), and whether filter combination changes ordering.
  3. Removable active-filter chips (`Status: Cancelled ×`, source/destination/material chips, Clear all placement) and mobile layout/wording.
  4. Sort/page-size controls: whether sort override or page-size selector is in scope; if so define allowed values, defaults, URL params and cursor-reset behavior.
  5. Backend support for date/code/actor filters referenced by C4 remains under `d-iu-019` question 1.
- **Options:** (A) accept current lifecycle links + selects + Clear all + per-page count and keep counts/chips/sort undecided (current truth-safe state); (B) implement tabs/counts/chips/summary/sort after `d-iu-019` contract is agreed (recommended if PO wants the fuller acceptance wording); (C) client-side counts from current page (rejected - untruthful across cursor pages).
- **Recommendation:** resolve via `d-iu-019`; if counts are added, return `total_count` and per-status counts in the list response with accepted query cost, then implement tabs/chips/summary/sort and component tests. Do not fake totals client-side. Authenticated 390/768/1440px browser/keyboard verification remains unavailable regardless.
- **Evidence:** `docs/qa-review/loop-state/task-25-IU-081.md`; code commit `2e2e8b8`; targeted dashboard 3 files 34 passed; backend `test_list_filters_source_destination_material_validation_and_roles` 1 passed; full dashboard 850 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-iu-082 (shared with d-iu-019 / d-iu-081) — Three-way transfer empty-state distinction and copy

- **Status:** OPEN - IU-082 remains `Partly fixed` after Batch 113. `EmptyState` action/role support and filtered vs no-record empty states with Clear filters/New transfer actions are live; fully distinguishing workbook conditions needs unfiltered/per-status counts.
- **Owner:** PO/UX with Backend/inventory; record decider and date in `d-iu-019` or this entry.
- **Question:** Should the transfers list distinguish (a) no transfers at all, (b) transfers exist but none cancelled, and (c) filters exclude every transfer using backend unfiltered/per-status existence counts? And should empty-state copy match the exact workbook strings (`No stock transfers have been dispatched yet. Transfers cancelled before receipt will appear here.`, `No cancelled transfers yet. Nothing has been returned to source.`, `No cancelled transfers match these filters.`) rather than current role-aware Batch 65 copy (`No stock transfers yet` / `No transfers match these filters`)? Should `Show all transfers` appear alongside `New transfer` in the unfiltered empty state?
- **Options:** (A) keep current two-state role-aware copy/actions and document that third state is not distinguishable without counts (current truth-safe state); (B) after `d-iu-019` count contract, return `total_count`/per-status counts and render three distinct workbook empty states with actions; (C) dashboard extra limit=1 probes (rejected - duplicates list logic/extra requests).
- **Recommendation:** decide counts in `d-iu-019` first; keep current two-state copy until then, and explicitly accept or update exact wording when counts exist. Authenticated 390/768/1440px browser/keyboard verification remains unavailable regardless.
- **Evidence:** `docs/qa-review/loop-state/task-26-IU-082.md`; targeted `TransfersPages.test.ts` 13 passed; full dashboard 850 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-iu-085 — Post-filter focus management on transfers list

- **Status:** OPEN - IU-085 remains `Partly fixed` after Batch 114. Batch 65 delivered aria-live polite result count, role=status EmptyState, key={status} select, 44px filter/lifecycle targets, neutral `.pill-cancelled` tone + icon, and active lifecycle links. Remaining concrete accessibility item is moving focus to results heading/summary after filter submit; live total/per-status summary wording depends on `d-iu-019`.
- **Owner:** UX/accessibility with dashboard lead; record decider and date.
- **Question:** When and how should focus move after filtering? Current `/inventory/transfers` is a server-rendered GET form with no client focus handling; options include a client focus component triggered only on filter submit (e.g., marker query param or form submit handler) vs focusing on any filtered URL navigation/deep link, which target (results heading vs panel summary/live region), `tabIndex={-1}` markup, and behavior for invalid-filter alerts vs empty results. Also decide whether the live result summary should include total/per-status counts (shared `d-iu-019`).
- **Options:** (A) document current state (aria-live aside announces count; no forced focus) until accessibility design decision (current truth-safe state); (B) implement submit-only focus to results heading/summary with client helper + component tests and browser/AT verification; (C) focus on initial filtered loads (rejected - disruptive for deep links/refresh without design).
- **Recommendation:** keep aria-live announcements now; if forced focus is required, choose B with explicit submit-only semantics, a keyboard-focusable results heading (`tabIndex=-1`), no focus steal on direct deep links, and verify with authenticated NVDA/VoiceOver at 390/768/1440px. Resolve counts via `d-iu-019`.
- **Evidence:** `docs/qa-review/loop-state/task-27-IU-085.md`; targeted `TransfersPages.test.ts` 13 passed; full dashboard 850 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-iu-121 / MDA-284 — Inventory User Reports default tab and switch count

- **Status:** OPEN - IU-121 remains `Partly fixed` after Batch 116; default-tab and Open Materials (N rows) count/button remain product/UX decisions under open `MDA-284`. Delivered/tested: per-tab scope labels (`Visits scope: ...` / `Materials scope: ...`), role-aware scope note and inventory-only empty explanation with `View material transactions` switch preserving valid filters.
- **Owner:** PO/UX with G13 reports lead; record decider and date.
- **Questions to decide:**
  1. `/reports` without `tab`: should pure `inventory_user` default to Materials (role-based), remember the last selected tab (cookie/localStorage/ui preference), or keep Visits default with the current explanation/switch? Define behavior for dual roles (e.g., inventory_user + reporting_manager) and export/direct links.
  2. If remembered tab is chosen, define persistence scope/expiry/privacy and fallback when invalid.
  3. Switch/empty action wording: keep `View material transactions` or use `Open Materials (N rows)`; if a count is shown, decide what N represents (all material rows? same date range? same non-tab filters?), whether an extra API request on visits empty is acceptable, and unavailable/loading behavior.
  4. Confirm workbook labels (`All stock movements` vs `Your own visits only`) vs live API-derived labels (`All material transactions` / `Your records`) and whether to align wording.
- **Options:** (A) keep current Visits default + explanation/switch wording, no extra request (current truth-safe state); (B) implement role-based Materials default or remembered tab per decision plus switch copy/count semantics; (C) broader reports first-screen redesign.
- **Recommendation:** choose A unless product explicitly wants a changed default; if B, implement default-tab/remembered behavior and switch label/count with component tests, and verify pure inventory_user + dual roles in authenticated browser at 390/768/1440px. Do not guess persistence/storage or extra-fetch policy.
- **Evidence:** `docs/qa-review/loop-state/task-29-IU-121.md`; targeted dashboard 2 files 31 passed; backend report scope tests 7 passed; full dashboard 850 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-iu-126 — Reports sort, page-size, help, tab ARIA/aria-live and sidebar effective role

- **Status:** OPEN - IU-126 remains `Partly fixed` after Batch 117. Role-aware drill-down links are now live (centre links for CENTRE_ROLES; material/transaction links for INVENTORY_ROLES; ticket links for TICKET_APPROVER_ROLES; plain text otherwise; no `/no-access` targets), plus existing semantic tables/caption, totals, Previous/Next cursor trail and mobile labels.
- **Owner:** PO/UX + Dashboard/Backend leads (sidebar effective role shared with G01 shell/nav decisions); record decider and date.
- **Questions to decide:**
  1. Sort options: backend reports order fixed `created_at desc, id desc` with no sort param; decide whether sortable columns (e.g., Created/Status) are in scope, allowed values/default/cursor-reset semantics and API contract.
  2. Page-size control: backend accepts `limit` 1-500; current dashboard fixes `REPORT_PAGE_SIZE = 100` and page-summary math. Decide options/default and whether changing size resets cursor trail; or explicitly keep fixed 100.
  3. Explicit `First` link: current Previous steps back through cursor trail to first page; decide whether a direct First action or page tokens are required.
  4. `How reports work` help disclosure: decide content, placement and role/scope wording (avoid duplicating scope note/table hints).
  5. Tabs/ARIA: tabs are navigation links with `aria-current="page"` (full page navigation); decide whether full tablist/tab ARIA and keyboard model are required, and whether a result `aria-live` region is needed given server reloads.
  6. Sidebar role chip: currently lists all `session.roles` labels joined (`Field visitor · Inventory` for dual roles); decide effective dashboard role/primary-role hierarchy, dual-role display wording and whether to keep showing all roles.
- **Options:** (A) keep current navigation-link/role-chip/summary behaviour and document accepted limits (current truth-safe state); (B) implement selected items after decisions with backend sort contract/API tests where needed, page-size controls/summary tests, help disclosure tests, ARIA/focus updates and sidebar role-label tests; (C) broader reports/shell redesign.
- **Recommendation:** keep Batch 117 links and existing paging; decide each item explicitly before changing API/ordering or sidebar identity display. Verify authenticated 390/768/1440px keyboard/screen-reader checks when browser tooling is available.
- **Evidence:** `docs/qa-review/loop-state/task-30-IU-126.md`; code commit `35f111f`; targeted dashboard 2 files 33 passed; full dashboard 852 passed/1 pre-existing; backend report scope tests 7 passed; full backend 632 passed/3 skipped.

## d-iu-129 / MDA-283 - Reports district semantics, Materials district/location filters and URL limit

- **Status:** OPEN - IU-129 remains `Partly fixed` after Batch 118. All currently backend-supported tab filters are exposed (visits 9 / materials 7) with pickers, district selector/canonical validation and screen/export parity tests. Remaining items need product/API decisions.
- **Owner:** PO/UX with G13 reports/dashboard and backend leads; record decider and date.
- **Questions to decide:**
  1. District matching: backend visits filter is exact casefold equality and dashboard now renders a district select built from the centre list with canonical validation. Confirm exact list selection as final semantics or decide contains/autocomplete search (with backend index/case rules and tests).
  2. Materials district/location filters: backend materials accepts centre_id/engineer_id/material_id/transaction_type/status but no district or location_id. Decide whether Materials needs district and/or stock-location filters; if yes define backend joins/params, export allow-list parity, UI controls and tests. Otherwise record accepted limitation.
  3. Picker option scale/search: options come from `/v1/reports/options` complete lists. Decide whether server-side search endpoints are required when centres/engineers/materials/models grow, or document current limits.
  4. URL `limit`/page-size: `?limit=N` is currently ignored; dashboard uses fixed `REPORT_PAGE_SIZE=100`, backend accepts limit 1-500. Fold into `d-iu-126` page-size decision: honor validated URL limit/selector or keep fixed 100 and document.
- **Options:** (A) keep current exact district select, current materials filters, complete options lists and fixed 100 page size (current truth-safe state); (B) implement chosen district contains semantics, materials district/location backend+UI filters, server picker search and/or page-size control with API/component tests and export parity; (C) broader filter redesign.
- **Recommendation:** choose A unless product requires district search/contains or location-level material reporting; resolve page size with `d-iu-126`. Any backend filter addition must update OpenAPI, route/export allow-lists, screen/export parity tests and authenticated browser checks.
- **Evidence:** `docs/qa-review/loop-state/task-31-IU-129.md`; targeted dashboard 3 files 39 passed; backend G13/reports tests 17 passed; full dashboard 852 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-mda-012 / MDA-009 — Stores parent-store hierarchy policy and copy

- **Status:** OPEN - MDA-012 remains `Partly fixed` after Batch 120 verification; all other umbrella items (conditional selectors including active-engineer picker, inline errors/value preservation, names/codes, edit flow, search/filter, deactivation warnings) are live. The only remaining policy is the already-parked `MDA-009` Stores parent-store clarification.
- **Owner:** PO/Security with G07 inventory lead; record decider and date.
- **Question:** May a `stores` stock location have a parent Stores location? Decide single-level hierarchy vs multi-level hierarchy vs prohibited (current model/UI shows no link fields and hint only `Stores need no user or warehouse link.`). If allowed, define parent field/API/schema/cycle prevention/migration, validation, UI selector/copy and backend/dashboard tests. If prohibited, document that decision in UI hint/docs and close MDA-009.
- **Options:** (A) prohibit parent-store links and keep current hint (less schema change); (B) allow single-level parent store with validation/UI selector/tests; (C) allow hierarchy with cycle checks/migration/tests.
- **Recommendation:** product decision required; do not infer hierarchy from the hint. Keep current no-link UI until decided; any option chosen should update `LOCATION_LINK_HELP.stores`, tests and docs.
- **Evidence:** `docs/qa-review/loop-state/task-33-MDA-012.md`; tracker MDA-009 `Decision needed — parked`; open-items G07; targeted dashboard 5 files 44 passed; backend 9 passed; full dashboard 852 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-mda-106 — Combined "Approve & next pending" action vs current Next pending request flow

- **Status:** OPEN - MDA-106 remains `Partly fixed` after Batch 122. Live: queue position/total, status-specific empty states/subtitles, focused outcome/error banners, and `Next pending request` link on pending detail (MDA-083 Batch 77).
- **Owner:** PO/UX with G09 queue/approval leads; record decider and date.
- **Question:** Is a literal single-click `Approve & next pending` submit action required, or is the current flow acceptable (decide Approve/Return/Reject -> focused outcome banner with Back to pending/Open request, plus `Next pending request` skip link on detail page preserving returnTo)? If a combined action is wanted, define whether it applies only to approve (and only when readiness not blocked), how reviewer note/duplicate acknowledgement are handled, how next pending is selected after commit (oldest-first, filters/status context, wrap or last-item behavior), returnTo/error recovery when no next exists, and API/component tests.
- **Options:** (A) keep current decide-then-outcome + Next pending request link/skip (truth-safe); (B) implement literal Approve & next pending with defined semantics/tests; (C) broader queue keyboard shortcuts/batch mode.
- **Recommendation:** keep A unless reviewers explicitly need one-click batch approval; if B, implement with explicit semantics and authenticated keyboard check at 390/768/1440px. Manual keyboard/e2e verification is unavailable in this environment regardless.
- **Evidence:** `docs/qa-review/loop-state/task-35-MDA-106.md`; targeted QueuePages/DecisionForm 20 passed; full dashboard 853 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-mda-133 / MDA-118 (coordinated with d-rm-047 / DEC-01) - Commercial approval rules/delegations admin UI and finance-export audit visibility

- **Status:** OPEN - MDA-133 remains `Partly fixed` after Batch 123. Live: system_admin global register scope/full filters/KPIs, quotation detail workspace with approval chains/delivery/PO/release panels, self-approval backend guards; generic `/audit` records `commercial_finance_export` and maps it to `/commercial/finance-export`.
- **Owner:** PO/Security with G12 commercial lead; record decider and date; coordinate parked `MDA-118`, `RM-046`, `d-rm-047` (DEC-01 role model).
- **Questions to decide:**
  1. Build approval rules admin UI (list/create/edit/activate rules) and delegations admin UI (create/list/revoke) inside `/commercial`? Which roles manage them (system_admin only vs master_data_admin vs new commercial admin/finance role), validation/audit fields, and copy/tests? Backend GET/POST/PATCH `/v1/commercial/approval-rules` and POST/GET `/v1/commercial/approval-delegations` exist.
  2. Add direct finance-export audit visibility on commercial pages (link/filtered `/audit?entity=commercial_finance_export` view/summary) or accept generic `/audit` mapping as sufficient? Define which roles may view export history and window/actor filters (ties to DEC-01/finance role).
  3. Confirm whether any quote creation/PO creation entry point is required in the dashboard or existing detail workspace lifecycle/PO capture is sufficient (MDA-107/119 scope).
- **Options:** (A) keep current workspace + generic `/audit` link mapping, document rules/delegations admin as API-only until role model decided; (B) implement selected admin/audit UI after DEC-01/role decision with API/component tests and browser verification; (C) broader commercial console redesign.
- **Recommendation:** resolve DEC-01/scope in `MDA-118`/`d-rm-047` first; then implement chosen admin/audit surfaces and verify with authenticated browser. Do not create rules/delegations edit UI or change finance export gates before policy decision.
- **Evidence:** `docs/qa-review/loop-state/task-36-MDA-133.md`; targeted dashboard 9 files 53 passed; backend approval/commercial tests 10 passed; full dashboard 853 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-mda-148 — Materials persona usability and accessibility manual verification prerequisites

- **Status:** OPEN / blocked on environment - MDA-148 remains `Partly fixed` after Batch 124. Automated persona/accessibility regression cover is recorded and passing (8 files, 150 passed); manual protocol rows remain Pending.
- **Owner:** QA lead/PO with G07 inventory/materials stakeholders; record owner/date when sessions run.
- **Needs:** authenticated QA accounts per role (`inventory_user`, master_data_admin, system_admin, field_visitor, website_admin`), sanitized representative Materials dataset (materials/locations/stock/movements with safe non-production data), real browsers at 390/768/1440px, keyboard-only run, axe on authenticated Materials screens, screen reader (NVDA/JAWS/VoiceOver), keyboard-wedge scanner/tablet and Android field device/runtime.
- **Protocol:** `docs/qa-review/materials-usability-verification.md` section 2 (participants/devices, task-time/interaction budgets, pass thresholds, pending matrix). Do not mark rows passed without observer/date/device/task time/interactions/errors/confidence/SUS/evidence; file defects for failures and update tracker only with real evidence.
- **Options:** (A) execute protocol as documented once accounts/devices supplied; (B) revise budgets/scripts/product criteria before execution; (C) automated checks only (rejected for closing MDA-148 because C1-C3 require recorded manual/usability results).
- **Recommendation:** schedule QA usability sessions with the documented protocol and prerequisites; keep Partly fixed until results are recorded. No manual result is fabricated here.
- **Evidence:** `docs/qa-review/loop-state/task-37-MDA-148.md`; `docs/qa-review/materials-usability-verification.md` (Batch 124 re-verification); targeted dashboard 8 files 150 passed; full dashboard 853 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-mda-174 — Receipt cost column/export, void/override policy, bulk receipt import and receipt reporting refs

- **Status:** OPEN - MDA-174 remains `Partly fixed` after Batch 125. system_admin RECEIPT_ROLES/COST_ROLES posting+cost entry/detail and shared receipt usability/accessibility fixes are live and tested. Remaining product/feature scopes are undecided.
- **Owner:** PO/Security with G05 receipts/inventory lead; coordinate parked `MDA-172`, `d-iu-057` (receipt timezone boundary), `d-iu-058/d-iu-060` (GRN line policy).
- **Questions to decide:**
  1. Cost column and CSV export: should the receipts list show received cost/valuation for COST_ROLES (system_admin/master_data_admin?), and should receipts have a CSV/JSON export with cost/valuation columns? Define visible fields, masking, headers/audit/truncation, export proxy allow-list and screen/export parity. Confirm reports material rows' receipt references/cost policy with parked `MDA-172`.
  2. Void/override/correction: receipts are immutable direct-posted approved transactions; correction today is an adjustment movement by a different approver. Decide whether to add a receipt reversal/void workflow (reason, audit, stock effect, separation of duties/self-approval, whether system_admin can override) or document adjustment-only policy as final.
  3. Bulk receipt import: import datasets currently `materials` and `opening_stock` only. Decide whether bulk receipt import is needed; if yes define template columns (supplier/GRN/invoice/line/material/location/qty/serials/cost/date), validation/duplicate/idempotency semantics, error reporting, permissions and limits.
  4. Timezone day policy: confirm UTC calendar-day boundaries with IST display for receipt date filters (`d-iu-057`).
- **Options:** (A) keep current capabilities (cost on entry/detail for COST_ROLES, adjustment-only correction, no receipt export/import) and document limitations; (B) implement selected cost/export/void/import items after contract/policy decisions with API/component tests; (C) broader receipts console redesign.
- **Recommendation:** decide each scope explicitly; any cost/export/reversal/import change needs field-level role/masking, audit and stock-integrity review plus tests. Keep current immutable receipt behaviour until policy decided.
- **Evidence:** `docs/qa-review/loop-state/task-38-MDA-174.md`; targeted dashboard 11 files 70 passed; backend receipt tests 11 passed; full dashboard 853 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-mda-179 — Authenticated Playwright/e2e receipt role fixtures and manual keyboard evidence prerequisites

- **Status:** OPEN / blocked on environment - MDA-179 remains `Partly fixed` after Batch 126. Backend MW-18 coverage (11 targeted tests) and dashboard receipt jsdom/helper/action suites (11 files, 70 passed) are recorded and passing.
- **Owner:** QA lead with G05 receipts/inventory engineering; record owner/date when specs/sessions run.
- **Needs:** authenticated role fixtures/sessions (`inventory_user`, `master_data_admin`, `system_admin`, `reporting_manager`), sanitized seeded receipt/GRN dataset, browser/Playwright authenticated fixture stack (currently e2e only login-a11y), scanner/keyboard setup and manual 390/768/1440px evidence.
- **Scope to add when available:** Playwright e2e for receipts table/picker grids, role rendering/banners/cost fields (inventory_user cost hidden, system_admin cost visible), keyboard/scanner Enter-next/Ctrl+Enter flow, duplicate/load-failure/query-state spoofing, empty states, pager/date filters; manual keyboard/scanner results recorded without fabrication.
- **Options:** (A) add authenticated E2E role fixtures and manual evidence once accounts/data/browser available (recommended); (B) revise test stack/coverage targets; (C) treat jsdom/backend coverage as sufficient to close (rejected - C3 explicitly requires component/e2e validation and manual keyboard evidence).
- **Recommendation:** keep Partly fixed; add E2E specs and record manual evidence when environment/accounts exist. No test skipped/weakened.
- **Evidence:** `docs/qa-review/loop-state/task-39-MDA-179.md`; dashboard receipt suites 11 files 70 passed; backend receipt tests 11 passed; full dashboard 853 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-mda-189 — Receipt supplier/GRN suggestions and pre-save duplicate hint

- **Status:** OPEN - MDA-189 remains `Partly fixed` after Batch 127. Delivered bundle items (aria/table/server-error focus, plain copy, empty-state CTAs, trusted `?saved=/?error=` validation, validation/filters/pager/serial recovery/correction) verified. Remaining feature decisions: cost column/total/CSV export (`d-mda-174`), reports receipt refs (`MDA-172`), and supplier/GRN suggestions + pre-save duplicate hint (this entry).
- **Owner:** PO/UX with G05 receipts/inventory engineering; record decider and date.
- **Questions:** Should supplier and GRN/invoice inputs show suggestions (datalist/autocomplete) sourced from what (recent receipts? distinct suppliers/GRNs in scope, location restrictions, role/PII limits)? Should a pre-save duplicate check run before submit (requires read endpoint/lookup contract, latency/debounce, which key fields supplier+GRN/invoice+serial+line, behavior when duplicate found vs warn/block)? Or keep post-409 duplicate banner with existing receipt link and document no pre-hint?
- **Options:** (A) keep current post-409 banner/link and no suggestions (truth-safe); (B) add scoped suggestion source + pre-save lookup API/component with privacy/latency decisions and tests; (C) broader receipt autocomplete redesign.
- **Recommendation:** keep A unless data-entry volume justifies suggestions; if B, define source/scope/privacy and backend lookup contract first, add tests and verify browser. Resolve cost/export via `d-mda-174` and reports refs via `MDA-172`.
- **Evidence:** `docs/qa-review/loop-state/task-40-MDA-189.md`; targeted receipt suites 11 files 70 passed; backend 11 passed; full dashboard 853 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-mda-190 — Transfer Needs-receiving work view, dispatched prominence and overdue threshold

- **Status:** OPEN - MDA-190 remains `Partly fixed` after Batch 128. Source/destination/material/status quick filters, URL state/chips/preserved paging and lifecycle Dispatched/Received/Cancelled links are live and tested; Needs-receiving view/default and overdue indicator are undecided.
- **Owner:** PO/UX with G04 transfers/inventory operations; record decider and date.
- **Questions to decide:**
  1. Overdue threshold: define when a dispatched transfer is overdue (e.g. >24h/48h after dispatched_at), whether business hours/weekends/holidays are excluded and timezone basis (UTC vs IST); whether computed client-side from dispatched_at or returned as API field; overdue badge/indicator text/icon/aria and sort priority.
  2. Needs-receiving view: dedicated tab/view vs default destination filter for receiving roles (which roles: inventory_user/system_admin; how destination is chosen—user's location? multi-select?); whether destination teams need assigned-location scoping (separate visibility decision IU-103 etc).
  3. Dispatched prominence: keep All statuses default vs role-based dispatched default/pinned work-queue section; confirm effect on header counts/chips/paging and existing links.
  4. Tests: component/e2e coverage for overdue/needs-receiving/default behaviors once defined.
- **Options:** (A) keep current filters/lifecycle navigation and all-status default (truth-safe); (B) implement chosen Needs-receiving view/default, overdue threshold/badge/aria and role prominence with API/component tests; (C) broader transfer queue redesign.
- **Recommendation:** choose A until threshold/view/role semantics are decided; if B, define timezone/business calendar and location scoping first, then implement/test and verify in authenticated browser. Coordinate counts/sort decisions `d-iu-019`/`d-iu-081`.
- **Evidence:** `docs/qa-review/loop-state/task-41-MDA-190.md`; targeted dashboard 3 files 34 passed; backend list filter test 1 passed; full dashboard 853 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-mda-246 — Cycle-count line-save response shape and measurable B-15 performance target

- **Status:** OPEN - MDA-246 remains `Partly fixed` after Batch 129. List serialization N+1 fixed with batched prefetch and query-count test (`test_count_list_batches_queries_across_sessions`, 6 sessions ≤8 statements passed). Line PATCH still returns full session; no payload/latency target or scale measurement.
- **Owner:** PO/Architecture with G06 cycle-count/inventory engineering; record decider and date.
- **Questions to decide:**
  1. Performance target: define measurable limits (e.g., max lines per count/all-scope count, max line-PATCH response KB, latency budget p95, list page query cap/page size) and measurement environment/method.
  2. Response shape: keep full session on line PATCH (simple optimistic UI) or return only changed line + updated session counters/revision/version and adapt `CycleCountSheet` state reconciliation/stale-version handling? Define conflict/error behavior and API/OpenAPI/schema impact.
  3. If full session retained: decide whether client performance optimization/benchmark tests are required and what payload is accepted at target scale.
  4. Measurement dataset/perf environment ownership to satisfy `Payload measured`.
- **Options:** (A) keep current full-session response and list batching, document accepted payload until target defined; (B) implement partial line response + counters/version with reconciliation/tests after decision; (C) retain full response but add explicit target/benchmark tests once environment available.
- **Recommendation:** pick target and response shape explicitly before changing PATCH contract or client state; add payload/latency/query-count tests and measure in representative >200-material count environment. No threshold guessed.
- **Evidence:** `docs/qa-review/loop-state/task-42-MDA-246.md`; query-count test 1 passed; full dashboard 853 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-mda-261 — System Admin centre "admin-level oversight where needed" scope

- **Status:** OPEN - MDA-261 remains `Partly fixed` after Batch 130. Shared audited correction/contact-verification workflow, approvals queue and audit link are live for system_admin via MASTER_DATA_ROLES/APPROVER_ROLES/AUDIT_ROLES and component-tested. Broader oversight policy beyond normal approver/master-data rights is undecided.
- **Owner:** PO/Security with G08 centre steering; record decider and date; coordinate `MDA-250` admin recovery (cycle counts), `d-mda-301` equipment history scope, `d-rm-054` centre visibility, `d-mda-174` receipt correction.
- **Questions to decide:** what does "admin-level oversight where needed" include beyond existing rights? e.g. self-approval override/exception for centre change requests (with audit/dual-control), reassign/force-close/cancel requests, cross-entity audit/stock_count_session visibility from centre pages, bulk corrections, emergency edit/merge of centre records. Or confirm system_admin has no extra centre workflow beyond shared approver/master-data rights and document that.
- **Options:** (A) keep shared role-based workflow and document no extra system_admin exception/oversight (current truth-safe state); (B) define and implement explicit admin oversight permissions with audit/dual-control, backend/UI gates and tests; (C) broader centre governance design.
- **Recommendation:** keep A unless compliance/operations requires override/reassign/emergency paths; any B needs explicit policy, audit trail rules, role matrix/tests and authenticated browser verification.
- **Evidence:** `docs/qa-review/loop-state/task-43-MDA-261.md`; targeted centre dashboard suites 7 files 43 passed; full dashboard 853 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-mda-278 — Reports combined summary format and export cap-hit warning UX

- **Status:** OPEN - MDA-278 remains `Partly fixed` after Batch 131. Header rows(all pages), pager Page X of Y · showing A–B of Z, scope labels, UTC/IST labels and export cap/truncation header text are live and tested. Remaining presentation/UX decisions.
- **Owner:** PO/UX with G13 reports lead; record decider and date; coordinate `d-iu-057` (timezone boundary), `d-iu-129` (filters/limit), IU-130 (export cap/truncation visibility).
- **Questions to decide:** (1) Exact combined summary format/placement: keep separated header meta (`rows (all pages)`), pager summary, scope note and date presets, or replace with one combined line `Showing X–Y of Z · All time · Scope: ...` (confirm wording/mobile layout and whether date range preset/filter label belongs in header). (2) Cap-hit warning UX when an export truncates at 10,000 rows: static download links cannot read `X-Export-Truncated`; choose JS fetch/download inspection and banner, pre-export count/preflight warning, URL/event marker, JSON preview warning, or document headers as sufficient. (3) Confirm UTC calendar-day filter boundaries with IST display/wording (`d-iu-057`/`d-iu-129`).
- **Options:** (A) keep current separated summary/scope/TZ/cap note; document header-based truncation and IST/UTC policy (current truth-safe state); (B) implement combined summary and/or cap-hit warning UX after decision with API/component tests; (C) broader reports summary redesign.
- **Recommendation:** decide format and cap warning mechanism before changing UI/download flow; any change needs component tests, no-store export behavior preserved, and browser verification.
- **Evidence:** `docs/qa-review/loop-state/task-44-MDA-278.md`; targeted reports suites 3 files 39 passed; full dashboard 853 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-mda-282 (linked to d-iu-126 and d-mda-278) — Reports page-size/sort, orientation line and export-only screen columns

- **Status:** OPEN - MDA-282 remains `Partly fixed` after Batch 132. Delivered/verified: Previous/Next cursor trail paging, totals strips (status/unit), scope labels/date-basis labels, export-only columns note (`Approval state, Completed at` Visits; `Approved at` Materials) added in `15fb1ef`. Remaining: page-size selector/sort (`d-iu-126`), explicit one-line per-tab orientation wording/placement, optional screen columns for export-only fields, summary/cap wording (`d-mda-278`).
- **Owner:** PO/UX with G13 reports lead; record decider/date.
- **Questions:** (1) Page-size selector/sort controls: resolve with `d-iu-126` (backend fixed ordering created_at desc, fixed UI page size 100). (2) Explicit one-line per-tab orientation: confirm wording/placement (e.g. `Visits lists ticket/visit rows; Materials lists material transactions`, date basis + scope) or accept existing scope note/labels/captions; include role-aware scope phrase. (3) Should export-only columns (approval_state/completed_at or approved_at) be displayed on screen or is the export-only note sufficient? (4) Confirm any compact totals refinements after user feedback.
- **Options:** (A) keep current scope note/captions/export-only note and previous/next paging (truth-safe); (B) add chosen orientation line and/or screen columns and page-size/sort after decisions with component tests; (C) broader reports navigation redesign.
- **Recommendation:** keep A until wording/layout and sort/page-size contract decided; any new controls need component tests and browser keyboard verification. Coordinate with `d-iu-126`, `d-mda-278`.
- **Evidence:** `docs/qa-review/loop-state/task-45-MDA-282.md`; code commit `15fb1ef`; targeted dashboard 3 files 39 passed; full dashboard 853 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-mda-288 — Authenticated Playwright reports/download/width validation prerequisites

- **Status:** OPEN / blocked on environment - MDA-288 remains `Partly fixed` after Batch 134. Backend report/export suites and dashboard jsdom/proxy report tests (42 targeted) pass.
- **Owner:** QA lead with G13 reports engineering; record owner/date when specs/sessions run.
- **Needs:** authenticated role fixtures/accounts for `reporting_manager`, `master_data_admin`, `system_admin`, `inventory_user` (and denied roles), seeded/safe report data (visits/materials/exports with >100 rows/truncation cases if feasible), authenticated Playwright fixture stack/browser; no-seed policy constraints confirmed for implementation test fixtures.
- **Scope to add:** reports tabs/filter carry/validation, reversed dates, empty vs error states, export CSV/JSON download content/headers/Content-Disposition, role scope labels/ticket links/default tab, 390/768/1440px keyboard traversal and scrollWidth overflow assertions.
- **Options:** (A) add authenticated Playwright reports suite + real-browser checks once fixtures/accounts/browser available (recommended); (B) revise E2E fixture strategy; (C) treat jsdom/proxy/backend tests as sufficient (rejected - C4 explicitly requires Playwright/responsive validation).
- **Recommendation:** keep Partly fixed; coordinate fixture/auth setup with `d-mda-179` and G13 validation; no tests skipped/weakened.
- **Evidence:** `docs/qa-review/loop-state/task-47-MDA-288.md`; targeted dashboard 4 files 42 passed; full dashboard 853 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-mda-290 — DB-29 approval-ageing and integration-health metric definitions

- **Status:** OPEN - MDA-290 remains `Partly fixed` after Batch 135. Outbox delivery health summary (total/pending/sent/failed, oldest pending age vs 60s NTF freshness SLO, breach flag, generated_at, refresh, scope note) and retry/filter flow verified/tested. Approval ageing and broader integration-health indicators undefined.
- **Owner:** PO/Ops with G14 notifications/integration lead; record decider/date.
- **Questions:** (1) Approval ageing: which pending items (material transactions, centre change requests, cycle-count adjustments, commercial approvals?) and which timestamp/source, age buckets, thresholds, role scope and UI placement? (2) Integration health: which indicators (outbox last errors/channels, failed imports, external provider status, retry success trend), thresholds/SLOs, refresh cadence, data sources and PII constraints? (3) Should metrics be outbox-unfiltered (current) or respond to filters; polling vs manual refresh?
- **Options:** (A) keep delivered outbox health summary and leave DB-29 partial pending definitions (truth-safe); (B) implement defined approval-ageing and integration-health metrics/panels after decision with backend aggregate/UI/component tests; (C) broader ops health dashboard.
- **Recommendation:** define measures/thresholds/sources explicitly before adding panels or API fields; keep summary aggregate/PII-free. Verify browser/PostgreSQL when available.
- **Evidence:** `docs/qa-review/loop-state/task-48-MDA-290.md`; backend 10 passed; dashboard 12 passed; full dashboard 853 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-mda-294 — Equipment review model server-side search/pagination and integrated Create model and link

- **Status:** OPEN - MDA-294 remains `Partly fixed` after Batch 136. Searchable brand-grouped keyboard combobox and admin ModelCreateForm with prefilled name deep link are live/tested. Server-side typeahead/cursor pagination beyond limit=200 and integrated create-and-link workflow remain decisions.
- **Owner:** PO/Architecture with G10 equipment review/model admin leads; record decider/date; coordinate MDA-022 overlap.
- **Questions:** (1) Model search/pagination: `GET /v1/models` returns bare list with q/limit≤200 and no cursor/total; decide keep UI limit warning/loading strategy or change API to paginated response/cursor or add dedicated search endpoint (compatibility with existing callers: admin models page, location pickers, report options?). Define ordering/total/active filtering and combobox async/keyboard behavior. (2) Create model and link: current review link opens `/admin/models?name=...#create-model` prefilled; decide whether to build integrated flow (create model then auto-return/link reviewed equipment, who can do it—MODEL_REVIEW_ROLES vs MASTER_DATA_ROLES, atomic vs two-step, idempotency/audit, equipment context prefill) or accept current deep link + manual link.
- **Options:** (A) keep current combobox/limit behavior and prefilled deep link, document limits (current truth-safe state); (B) implement chosen server search/cursor contract and/or integrated create-and-link workflow after decision with API/component tests; (C) broader model picker/admin workflow redesign.
- **Recommendation:** decide API compatibility/ordering and workflow/role ownership before implementation; avoid breaking current callers; add tests including >200 models/search/create-and-link when decisions made.
- **Evidence:** `docs/qa-review/loop-state/task-49-MDA-294.md`; targeted review suites 3 files 26 passed; full dashboard 853 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-mda-297 — Equipment review reopen/change-decision workflow and history architecture

- **Status:** OPEN - MDA-297 remains `Partly fixed` after Batch 137. Pending/Approved/Rejected/All review tabs with counts/reviewer/note/dates/model details, equipment service/audit history page and pending-only review guard are live/tested. Reopen/correction workflow undecided.
- **Owner:** PO/Architecture with G10 equipment review lead; record decider/date; coordinate AUD-16/DB-09 history page and MDA-299 pending guard.
- **Questions:** Should an approved/rejected model review be reopenable or correctable? If yes: which roles (MODEL_REVIEW_ROLES?), mandatory reason, whether reviewed decision history uses immutable rows (migration) or current-row update + audit event, allowed state transitions, concurrency/idempotency, effect on linked model/equipment notes and existing audit `equipment.model_reviewed`; UI (button/dialog/inline errors) and tests. If no: document finality/exception process and close.
- **Options:** (A) keep decisions final (pending-only guard from MDA-299) and document correction outside system (current truth-safe state); (B) add reopen/correct workflow with reason/audit/history table after decision + tests; (C) broader review history redesign.
- **Recommendation:** keep finality unless operations requires correction path; if B define immutable history model and permissions/reason first; no guard weakening without audit.
- **Evidence:** `docs/qa-review/loop-state/task-50-MDA-297.md`; targeted review/history 4 files 30 passed; full dashboard 853 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-mda-298 — Generic decision-form responsive grid and authenticated viewport verification

- **Status:** OPEN / partly environment - MDA-298 remains `Partly fixed` after Batch 138. Duplicate empty-state heading removed (`2c8b772`); review search/tab/toolbar styles, mobile `.nav` wrap and equipment-review card decision-form styles verified statically.
- **Owner:** UX/design with G01 shell/G10 review leads; record decider/date.
- **Questions:** (1) Should shared `.decision-form` (used by TicketDecisionForm, MaterialDecisionForm, ModelReviewForm, DecisionForm, TransferWizard) get a generic responsive grid (2-3 columns desktop, stacked mobile) or stay stacked? Define breakpoints, field spans, error/banner placement and visual review across forms. (2) Real-viewport verification ownership: measure authenticated 390/768/1440px scrollWidth/keyboard traversal for review page and shell nav; file defects if overflow remains.
- **Options:** (A) keep current per-card styles and stacked decision forms, verify via browser when available; (B) add generic `.decision-form` responsive grid after design review with visual/keyboard tests; (C) broader shell/form layout redesign.
- **Recommendation:** don't apply global grid without design review of all affected forms; keep duplicate-heading fix and verify mobile widths with authenticated browser when available.
- **Evidence:** `docs/qa-review/loop-state/task-51-MDA-298.md`; code commit `2c8b772`; targeted review suites 4 files 30 passed; full dashboard 853 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-mda-312 — Role caption identity policy for inherited field_visitor and multi-role accounts

- **Status:** OPEN - MDA-312 remains `Partly fixed` after Batch 139. Human ROLE_LABELS (Master data admin, Inventory user, Website admin, Reporting manager, System admin, Field visitor) and Sidebar caption tests are live; inherited field_visitor/effective-role caption policy undecided.
- **Owner:** Product/Security with G01 shell lead; record decider/date; coordinate NTF-01/MDA-322 (inbox/role identity) and `d-iu-126` sidebar effective role.
- **Questions:** Should seeded privileged accounts keep inheriting field_visitor? Should captions show all roles, hide inherited field_visitor when operational roles exist, or show a primary/effective role? Define ordering, wording/tooltip, pure-field_visitor behavior, whether seed/CLI/auth role creation changes, and tests. Coordinate NTF-01 inbox policy conflict.
- **Options:** (A) keep current human labels listing all session roles (truthful current state); (B) suppress inherited field_visitor in caption only; (C) stop assigning implicit field_visitor to privileged accounts / change seeding+session policy; (D) primary/effective-role caption model.
- **Recommendation:** decide with security/NTF-01; if display-only suppression chosen, keep underlying roles/permissions unchanged and test; if seed/auth behavior changes, audit all role gates and seed scripts. Verify visual caption at 390/1440 when browser available.
- **Evidence:** `docs/qa-review/loop-state/task-52-MDA-312.md`; targeted Sidebar/access 2 files 35 passed; full dashboard 853 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-mda-316 — Inventory page header action/tab consolidation

- **Status:** OPEN - MDA-316 remains `Partly fixed` after Batch 140. Unique per-page titles (41 routes) and app-shell loading/error boundaries delivered/tested (`b788d81`); `/inventory` PageHeader still stacks Materials/Receipts/Transfers/Cycle counts/Locations/Holds/Projection health links + Record stock movement button, duplicating nav links.
- **Owner:** UX with G01 shell lead; record decider/date; coordinate MDA-309/MDA-310 nav grouping and `d-iu-126`/`d-mda-312` shell items.
- **Question:** Decide inventory header layout: which links remain in header (primary Record stock movement button, pending anchor?), which move into grouped nav/shared inventory sub-tabs/overflow menu, role visibility for Projection health/system_admin, responsive stacking/mobile behavior and visual header-height check at 390/768/1440.
- **Options:** (A) keep current header links pending shell nav grouping (truth-safe); (B) consolidate into concise actions + shared inventory tabs/secondary nav after design; (C) broader nav reorg per MDA-309/MDA-310.
- **Recommendation:** align with planned nav grouping decisions rather than ad-hoc removal; implement after design with component/visual checks.
- **Evidence:** `docs/qa-review/loop-state/task-53-MDA-316.md`; code commit `b788d81`; metadata test 2 passed; full dashboard 855 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-mda-317 — Queue explicit row Review/Open CTA design

- **Status:** OPEN - MDA-317 remains `Partly fixed` after Batch 141. Queue filters/search/order/counts and DecisionForm confirmation/outcome explanations are live/tested; row affordance remains an implicit clickable link with decorative chevron.
- **Owner:** UX with G09 queue lead; record decider/date; coordinate `d-mda-106` (combined pending action) and `d-mda-088` (focus).
- **Question:** Should each queue row render a visible `Review`/`Open` action label/button column (layout/mobile changes, nested interactive elements avoidance), an sr-only/aria-label enhancement on the existing row link, or keep the chevron/title convention? Define mobile 390px and keyboard presentation.
- **Options:** (A) keep current clickable row link + chevron (truthful; accessible name includes title/facts); (B) add sr-only/aria-label `Review request for <centre>` on row link (low risk); (C) add visible Review CTA column/button with responsive layout after design; (D) broader queue row redesign.
- **Recommendation:** choose B or C per design; if visible CTA, avoid nested links and verify 390/768/1440 keyboard; no undo workflow unless product approves (terminal decisions confirmed).
- **Evidence:** `docs/qa-review/loop-state/task-54-MDA-317.md`; targeted QueuePages/DecisionForm 20 passed; full dashboard 855 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-mda-325 — Authenticated Playwright shell/role/viewport suite prerequisites

- **Status:** OPEN / blocked on environment - MDA-325 remains `Partly fixed` after Batch 144. Component shell coverage (Sidebar/AppLayout/NavLinks/access) passes 46 targeted tests; Playwright remains login-a11y only.
- **Owner:** QA lead with G01 shell engineering; record owner/date when suite added.
- **Needs:** authenticated storageState/fixtures/accounts for all 6 roles, safe data, Playwright projects for 390/768/1024/1440 viewports; coordinate `d-mda-179`/`d-mda-288` E2E prerequisites and `d-mda-311` grouped nav decision.
- **Scope to add:** per-role landing/link set/aria-current active state, overflow scrollWidth at 390/1024, Sign out/footer visibility at 768 height, brand home destination, skip link/focus ring contrast, badge accessible names, loading/error boundaries.
- **Options:** (A) add authenticated Playwright shell suite/real-browser checks when environment/accounts available (recommended); (B) revise test fixture/viewport strategy; (C) treat jsdom shell tests as sufficient (rejected - C1/C2 explicitly require Playwright/responsive verification).
- **Recommendation:** keep Partly fixed; add suite and update access tests for grouped labels when nav grouping decided. No tests weakened/skipped.
- **Evidence:** `docs/qa-review/loop-state/task-57-MDA-325.md`; targeted shell tests 4 files 46 passed; full dashboard 855 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-rm-006 — Queue semantic row/table pattern and authenticated viewport verification

- **Status:** OPEN / partly environment - RM-006 remains `Partly fixed` after Batch 145. Oldest-first/order/kind/search, `<time dateTime>`/UTC titles/age cue and mobile `.nav` wrap CSS are live; rows still use `aria-hidden` queue-head and Link+spans without semantic table/list labels.
- **Owner:** UX/Accessibility with G09 queue lead; record decider/date; coordinate `d-mda-317` row CTA and `d-mda-311` shell.
- **Question:** Which semantic pattern should queue rows use: `role="table"`/column headers/row headers with responsive card CSS, `ul/li` list with labelled Link/aria-label summarizing kind/centre/district/requester/age/status, or keep current clickable rows with visible labels? Define mobile 390/768/1440 layout and keyboard/screen-reader expectations; measure scrollWidth/auth browser.
- **Options:** (A) keep current rows/labels pending decision; (B) implement table semantics with responsive cards; (C) implement `<ul>` list semantics + aria-label/sr-only labels/CTA. Recommend B or C after design; verify browser widths.
- **Evidence:** `docs/qa-review/loop-state/task-58-RM-006.md`; targeted queue tests 20 passed; full dashboard 855 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-rm-014 — Authenticated Playwright queue scenario prerequisites

- **Status:** OPEN / blocked on environment - RM-014 remains `Partly fixed` after Batch 146. Component/action queue tests and backend queue suites pass; authenticated Playwright queue scenarios missing (e2e only login-a11y).
- **Owner:** QA lead with G09 queue engineering; record owner/date when suite added; coordinate `d-mda-325`/`d-mda-179`/`d-mda-288`.
- **Needs:** authenticated role fixtures/accounts (reporting_manager/master_data_admin/system_admin/non-approver), seeded >100 change requests and duplicates fixture, safe data/browser stack.
- **Scope to add:** per-role access/denial, tabs/decided copy, cursor >100/request 101 reachable, duplicates panel/actions, decision errors (over-length note/missing fields/stale/blank reject policy), mobile 390 overflow/order/768/1440 keyboard + axe.
- **Options:** (A) add authenticated Playwright queue suite when env/accounts/data available (recommended); (B) revise fixture strategy; (C) treat jsdom/backend tests as sufficient (rejected - C3/C4 require UI-level Playwright/mobile/a11y scenarios).
- **Recommendation:** keep Partly fixed; add suite/fixtures; no scenarios fabricated.
- **Evidence:** `docs/qa-review/loop-state/task-59-RM-014.md`; targeted queue 3 files 25 passed; full dashboard 855 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-rm-022 — Commercial header facts, register role-scope copy and sidebar badge options

- **Status:** OPEN - RM-022 remains `Partly fixed` after Batch 147. Shared CommercialNav tabs/active/inbox count, filter-aware pager/chips/PO-status, KPI summary and finance Audience/scope panel are live/tested. Remaining optional polish undecided.
- **Owner:** PO/UX with G12 commercial lead; record decider/date.
- **Questions:** (1) Header meta: add labelled facts (total/range, active filter summary, role scope, updated IST timestamp, Refresh control) or accept current read-only pill + quotations-in-scope + pager/chips/KPI cards? Define per-role scope wording for reporting_manager (own + managed + team), master_data_admin (own tickets in scope), system_admin (all centres); (2) optional Commercial sidebar pending badge vs existing Approval inbox tab count; (3) refresh timestamp source/behavior if added; (4) any other shell polish.
- **Options:** (A) keep current nav/count/pager/scope-panel behavior and document accepted scope wording (truth-safe); (B) implement chosen extra header facts/role-scope text/Refresh/sidebar badge with component tests; (C) broader commercial shell redesign.
- **Recommendation:** decide wording/placement before adding copy; avoid duplicating scope definitions between finance export and register; verify 390/768/1440 with authenticated browser.
- **Evidence:** `docs/qa-review/loop-state/task-60-RM-022.md`; targeted commercial shell suites 4 files 25 passed; full dashboard 855 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-rm-024 — Commercial role-scope empty state and approval-rules copy/link

- **Status:** OPEN - RM-024 remains `Partly fixed` after Batch 148. Register filtered no-results/Clear filters vs truthful read-only no-quotations copy and approvals chain explanation are live/tested; third role-scope-specific empty state and approval-rules mention/link undecided.
- **Owner:** PO/UX with G12 commercial lead; record decider/date; coordinate `d-rm-022` (scope wording), `d-mda-133`/MDA-118/`d-rm-047` (rules UI/role policy).
- **Questions:** (1) Should register show a third empty-state explanation distinguishing no records in your role scope vs no records at all, and if so how determined (scope metadata/counts?) and exact wording per role? (2) Should approval inbox empty copy state steps depend on configured approval rules and link to rules/delegations once UI exists (currently no rules UI)? (3) Confirm origin/read-only copy wording for commercial/field workflow.
- **Options:** (A) keep current filtered/no-record copy and chain explanation (truth-safe); (B) add role-scope empty state and rules mention/link after scope/rules decisions with tests; (C) broader commercial empty-state rewrite.
- **Recommendation:** coordinate scope wording with `d-rm-022` and rules UI decision MDA-118; avoid dead links; verify browser when available.
- **Evidence:** `docs/qa-review/loop-state/task-61-RM-024.md`; targeted commercial suites 4 files 25 passed; full dashboard 855 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-rm-025 — Commercial register engineer_name additive payload and browser layout verification

- **Status:** OPEN - RM-025 remains `Partly fixed` after Batch 149. Register row facts/status labels/pill tones/ARIA table semantics verified/tested. Engineer name absent because register item payload/type exposes engineer_id only; browser widths not verified.
- **Owner:** PO/Backend/API with G12 commercial lead; record decider/date.
- **Question:** Approve additive `engineer_name` on `GET /v1/commercial/register` items (resolved via batched user lookup like quotation detail), dashboard type + row rendering/tests, OpenAPI/registry/route-matrix/doc-count refresh? Or document that engineer appears only on quotation detail/PDF?
- **Options:** (A) keep register showing engineer_id internally/not displayed, engineer name on detail only (current); (B) add additive engineer_name backend+UI with tests/OpenAPI refresh; (C) broader register row redesign.
- **Recommendation:** choose B if ops need engineer at register glance; scope contract refresh accordingly; verify 390/768/861-1080/1440 layouts in authenticated browser.
- **Evidence:** `docs/qa-review/loop-state/task-62-RM-025.md`; targeted commercial suites 4 files 25 passed; full dashboard 855 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-rm-030 — Commercial error-banner focus, decision fieldsets and viewport/AT verification

- **Status:** OPEN - RM-030 remains `Partly fixed` after Batch 150. Commercial CSS/shell wrap, semantic register rows/filters, ApprovalDecisionForm pending/disabled/Recording decision/dialog/reason focus verified/tested. Error-banner focus, fieldset/legend grouping, browser/AT viewport checks remain.
- **Owner:** UX/Accessibility with G12 commercial lead; record decider/date; coordinate `d-mda-325`/`d-mda-179` E2E prerequisites.
- **Questions:** (1) Should register/approvals/finance error banners receive focus on mount (including initial load vs redirect/error) via a focused banner pattern; (2) Should approval decision actions wrap in fieldset/legend (`Approve step`/`Reject step` or decision group) with helper text; (3) Do download/filter controls need pending states; (4) own/manage authenticated 390/768/1024/1440 keyboard/AT/overflow verification.
- **Options:** (A) keep role=alert banners without forced focus, current form markup, link-based downloads (truth-safe); (B) implement focused error banners and fieldset/legend after markup review with tests; (C) broader commercial a11y redesign.
- **Recommendation:** implement B for error focus/fieldset if AT testing confirms need, preserving accessible names/pending states; verify with authenticated browser/screen reader.
- **Evidence:** `docs/qa-review/loop-state/task-63-RM-030.md`; targeted commercial a11y suites 4 files 19 passed; full dashboard 855 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-rm-046 (shared with d-rm-047/DEC-01 and d-mda-133) — Approval rules/delegations/chain role decision before UI

- **Status:** OPEN — RM-046 parked `Decision needed — parked` after Batch 152. Backend approval rules/delegations/chain APIs exist and pass tests; rule admin gate `require_approval_admin = MASTER_DATA_ROLES` conflicts with BRD v1.0 matrix (Quote rules Configuration = Finance; Master data config = model/centre only); no dashboard rules/delegations admin UI.
- **Owner:** PO/Security with G12 commercial lead; record decider/date; coordinate `d-rm-047`/DEC-01 and `d-mda-133`.
- **Question:** Decide roles that may view/manage approval rules and delegations, view approval chains, and whether to add finance/commercial role(s) to RoleCode/seed/matrix (Option A vs B in `d-rm-047`). Define backend gate changes, audit, UI pages/navigation, role tests and whether RM can view rules/chains; then implement UI and tests (RM-046 acceptance `Role decision then UI`).
- **Options:** (A) keep `MASTER_DATA_ROLES` gate and document exception to BRD Finance matrix (not recommended without security acceptance); (B) add finance/commercial role or explicit role allow-list matching BRD and build rules/delegations/chain views; (C) broader commercial role model redesign.
- **Recommendation:** resolve DEC-01 role model first; do not build rules/delegations UI against undecided gate; then implement API/UI/tests and verify browser.
- **Evidence:** `docs/qa-review/loop-state/task-65-RM-046.md`; backend commercial/approval tests and dashboard commercial suites passing; no code change.

## d-rm-050 — Commercial backend edge-matrix tests, AUD-01 note and Playwright prerequisites

- **Status:** OPEN - RM-050 remains `Partly fixed` after Batch 153. Dashboard commercial tests (11 files/61) and backend commercial suites (10) pass; formatDateTime explicit IST. Remaining backend edge scenarios, stale audit note, authenticated Playwright commercial suite.
- **Owner:** Backend/QA commercial + docs owner; record owner/date; coordinate `d-mda-325`/`d-mda-179` and `d-iu-057`.
- **Questions/actions:** (1) Confirm/add backend tests for multi-step rejection orphan steps, pending_approval register status filter, quote expiry refresh in register list, and team write scope (`ensure_can_update`); (2) add rectification note/update for stale AUD-01 text claiming commercial register global scope (current register uses require_actor + actor scope) without rewriting historical audit snapshot; (3) coordinate authenticated commercial Playwright/mobile/a11y suite and viewport checks.
- **Options:** (A) add tests/note/suite in follow-up once owners confirm scenarios (recommended); (B) treat current suites sufficient (rejected for listed edge scenarios/browser evidence); (C) broader commercial validation redesign.
- **Recommendation:** implement missing targeted backend tests and audit addendum, then add authenticated Playwright suite; keep Partly fixed until done.
- **Evidence:** `docs/qa-review/loop-state/task-66-RM-050.md`; dashboard commercial suites 11 files 61 passed; backend commercial tests 10 passed; full dashboard 855 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-rm-053 — Broaden centre directory q beyond centre name

- **Status:** OPEN - RM-053 remains `Partly fixed` after Batch 155. Wildcard escaping, maxLength/validation, District/PIN/status/sort filters and Clear control are live/tested; q remains name-only.
- **Owner:** PO/UX with G08 centre directory lead; record decider/date.
- **Question:** Should directory `q` also match centre code, district, PIN and phone number(s)? Define field semantics/normalization (phone digits/format, code case), escaping/index/performance, result ordering, UI hint copy and API/component tests, or confirm name-only q + separate District/PIN filters as final.
- **Options:** (A) keep name-only q + dedicated District/PIN filters (truthful current state); (B) broaden q fields after decision with normalized/escaped search and tests; (C) broader centre search redesign.
- **Recommendation:** keep A unless users expect code/phone search; if B implement backend escaped predicates/tests and update search hint/copy, verify browser.
- **Evidence:** `docs/qa-review/loop-state/task-68-RM-053.md`; dashboard centres tests 2 files 12 passed; backend literal wildcard test 1 passed; full dashboard 856 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-rm-056 — CentreOut actor metadata and centre-specific not-found/error refinement

- **Status:** OPEN - RM-056 remains `Partly fixed` after Batch 157. Centre detail displays header code/district/PIN, GSTIN/masked PAN (raw PAN never shown), post office name, version/approved/updated IST, coordinates, change-request history and audit link. Created/updated actor metadata and centre-specific not-found/error refinement remain.
- **Owner:** PO/Backend with G08 centres lead; record decider/date.
- **Questions/actions:** (1) Decide whether to add additive created_by/updated_by actor fields (plus timestamps if absent in UI) to CentreOut/CentreOut schema with batched user name resolution, role visibility, OpenAPI/registry/doc-count refresh and dashboard types/tests, or keep actor trail on `/audit`; (2) decide centre-specific not-found/error copy/component vs app-shell loading/error boundaries already delivered Batch 140; (3) authenticated browser verification.
- **Options:** (A) keep current fields + audit link (truth-safe current); (B) add additive actor metadata backend/UI with tests/OpenAPI refresh; (C) broader record metadata redesign.
- **Recommendation:** choose B only if operators need created/updated-by at glance; keep PAN masking invariant; add centre not-found if UX requires; verify browser.
- **Evidence:** `docs/qa-review/loop-state/task-70-RM-056.md`; code commit `322e5dd`; targeted centre suites 3 files 25 passed; full dashboard 856 passed/1 pre-existing; full backend 632 passed/3 skipped.

## d-rm-060 (shared with d-rm-056) — CentreOut actor/source fields and dedicated centre history endpoint

- **Status:** OPEN - RM-060 remains `Partly fixed` after Batch 158. CentreOut exposes updated_at/approved_at/version/gstin/pan_masked/post_office_name; dashboard renders them (Batch 157); change-request history and audit/version link live. Missing approved_by/created_at/source_submission_id and dedicated `/centres/{id}/history` endpoint.
- **Owner:** PO/Backend with G08 centres lead; record decider/date; coordinate `d-rm-056`.
- **Questions:** (1) Add additive approved_by (id/name policy), created_at, source_submission_id to CentreOut/serializer with role/masking rules, OpenAPI/registry/doc-count refresh, type/UI/tests? (2) Is a dedicated centre history endpoint required, or do existing audit link/entity view + change-request history satisfy history needs? Define event payload/permissions if added.
- **Options:** (A) keep current fields + audit link/history panel; (B) add additive fields and/or history endpoint after contract/visibility decision with tests; (C) broader record metadata/history redesign.
- **Recommendation:** choose B only with confirmed actor/source visibility policy and audit scope; verify browser; avoid exposing submission internals/raw PAN.
- **Evidence:** `docs/qa-review/loop-state/task-71-RM-060.md`; Batch 157 centre suites 3 files 25 passed; full dashboard 856 passed/1 pre-existing; full backend 632 passed/3 skipped.
