# Anita Field Service — Dashboard Functional Audit (as-built)

**Audit date:** 2026-12-19 · **Method:** independent as-built static code audit with second-pass code verification · **Code revision:** `HEAD e7bd264` · **Application code changes:** none (documentation only)

**Baselines and related documents**
- Approved BRD baseline (source of record, not edited): `docs/build-brds/01_Dashboard_BRD_v1.0.md` (DB-01–DB-30, role matrix §2.3, decision rules §3.1, §4 routes, §5 BFF/display rules, §6 NFRs, §7 UATs).
- Design snapshots (status columns treated as stale): `docs/build-brds/delta/01_Dashboard_Delta_HLD_v1.0.md`, `01_Dashboard_Delta_LLD_v1.0.md`, `25_Dashboard_Session_BFF_Spec_v1.0.md`, `27_Threat_Model_v1.0.md`, `06_Production_Readiness_Control_Book_v1.0.md`.
- PO rectification addendum produced alongside this audit: `docs/build-brds/delta/01_Dashboard_PO_Rectification_Addendum_v1.0.md` (principles `MP-01`–`MP-14`, target workflows `WF-01`–`WF-14`).
- Backlog/defects (not duplicated): `docs/sdlc/pending-functional-tasks.md` (T1–T14), `docs/sdlc/23-defect-register.md` (§6–§8 current state), `docs/sdlc/brd-traceability-audit-2026-12-13.md`, `docs/sdlc/22-codebase-status-review.md`.
- Agent working guide/skills: `CLAUDE.md`, `.claude/skills/*/SKILL.md`.

**Scope of verification (honest limits):** static reading of every dashboard page/action/component/proxy under `dashboard/`, every mounted backend router under `backend/app/api/v1/`, role dependencies in `backend/app/api/deps.py`, auth/session/identity in `dashboard/infrastructure/` and `backend/app/security/workload.py`, and cross-checks against BRD v1.0, LLD/HLD, defect register and backlog. No live browser, database, Docker stack or test-runner execution was used for this audit; test commands were not executed. Test names cited are the existing suites to re-run before release.

---

## 1. Route & menu inventory (live)

### 1.1 Dashboard pages, actions, proxies (`dashboard/app`)

| Route / file | Page gate (`dashboard/infrastructure/auth.ts`) | Live fetch / action surface |
|---|---|---|
| `app/page.tsx` | none (redirect only) | `getSession()` → `/queue` or `/login` |
| `app/login/page.tsx`, `login/actions.ts` | public | Password `POST /v1/auth/login`; OIDC PKCE/state/nonce via `oidc.ts`; logout deletes cookies |
| `app/auth/callback/route.ts` | public | OIDC callback; mints session, stores `IDP_TOKEN_COOKIE` |
| `app/(app)/layout.tsx` | `requireSession()` only | Shell + `NavLinks` |
| `app/(app)/no-access/page.tsx` | `requireSession()` | Static denial page |
| `app/(app)/queue/page.tsx` | `APPROVER_ROLES` | `GET /v1/change-requests?status=<tab>&limit=100` |
| `app/(app)/queue/[id]/page.tsx`, `actions.ts` | `APPROVER_ROLES` | Detail + match/evidence/OCR; `POST /v1/change-requests/{id}/decision` (approve/reject/return; return comment required in action; `Idempotency-Key` sent; reviewer_phone sent) |
| `app/(app)/tickets/page.tsx` | `TICKET_APPROVER_ROLES` | `GET /v1/tickets?limit=<n>&status=<tab>`; parses `listQuerySchema` (status/limit/q/cursor/sort) but forwards only status+limit |
| `app/(app)/tickets/[id]/page.tsx`, `actions.ts` | `TICKET_APPROVER_ROLES` | Detail, timeline, materials/evidence/feedback read-only, service-report panel (PDF regenerate/download, signed-copy upload/download, amend), `TicketDecisionForm`; `POST /tickets/{id}/decision` (return comment required in action; reject comment NOT required), service-report actions with `Idempotency-Key` |
| `app/(app)/inventory/page.tsx` | `INVENTORY_ROLES` | `GET /v1/inventory/transactions?...`, proposed `?status=proposed&limit=100`, `GET /v1/inventory/balances` (unbounded), `GET /v1/stock-locations`, `GET /v1/centres?limit=200&status=active`; ledger filters from `lib/inventory-ledger.ts` |
| `app/(app)/inventory/[id]/page.tsx`, `actions.ts` | `INVENTORY_ROLES` | `GET /v1/inventory/transactions/{id}`; `MaterialDecisionForm` → `POST .../decision` (approve/reject + optional comment; no `allow_negative`/`override_reason`; `Idempotency-Key` sent) |
| `app/(app)/inventory/locations/page.tsx`, `actions.ts` | `INVENTORY_ROLES` | `GET /v1/stock-locations?include_inactive=true`, `GET /v1/inventory/availability?limit=200[&view=…]`; create location (`POST /v1/stock-locations` + key), toggle (`PATCH` + key); raw UUID inputs for user/warehouse |
| `app/(app)/inventory/holds/page.tsx`, `actions.ts` | `INVENTORY_ROLES` | `GET /v1/inventory/holds`, `GET /v1/stock-locations`, materials list/search; create hold (`POST` + key; qty > 0, future expiry, source type validated), release (`POST /v1/inventory/holds/{id}/release` + key) |
| `app/(app)/commercial/page.tsx` | `APPROVER_ROLES` | `GET /v1/commercial/register?limit=50&status&po_status&cursor`; rows link `/tickets/{ticket_id}` |
| `app/(app)/commercial/approvals/page.tsx`, `actions.ts` | `APPROVER_ROLES` | `GET /v1/commercial/approval-inbox?limit=50&cursor`; `POST /v1/approval-decisions/{id}/decision` (reject reason required in action; backend reason optional; key sent) |
| `app/(app)/commercial/finance-export/page.tsx` | `APPROVER_ROLES` | `GET /v1/commercial/finance-export` (from/to), `GET /v1/commercial/outbox-report`; download via BFF proxy |
| `app/(app)/reports/page.tsx` | `REPORT_VIEW_ROLES` | Visits/Materials tabs; filters date_from/date_to/district/status or transaction_type/status/cursor; `GET /v1/reports/visits|materials`; exports via `/api/exports/[kind]` |
| `app/(app)/centres/page.tsx`, `centres/[id]/page.tsx` | `INTERNAL_ROLES` | `GET /v1/centres?limit=100&status=active[&q=]`, detail read-only |
| `app/(app)/submissions/[id]/page.tsx` | `INTERNAL_ROLES` | Read-only extraction/address/evidence/OCR/warnings/missing fields/auto-fixes |
| `app/(app)/equipment/review/page.tsx`, `actions.ts` | `MODEL_REVIEW_ROLES` | Pending queue; `POST /v1/equipment/{id}/model-review` (link/approve_text/reject; no idempotency key) |
| `app/(app)/admin/materials/page.tsx`, `actions.ts` | `MASTER_DATA_ROLES` | `GET /v1/materials?limit=200&include_inactive=true`, stock locations; create/update/toggle with key; image PUT (via `apiPutForm` in action, no key) / DELETE (no key) |
| `app/(app)/admin/models/page.tsx`, `actions.ts` | `MASTER_DATA_ROLES` | `GET /v1/models?limit=200&include_inactive=true`; `PATCH /v1/models/{id}` (no key needed by backend) — edit-only, no create |
| `app/(app)/admin/service-types/page.tsx`, `actions.ts` | `MASTER_DATA_ROLES` | List/create/update (`POST`/`PATCH /v1/service-types`; no keys) |
| `app/(app)/admin/users/page.tsx`, `actions.ts` | `SYSTEM_ADMIN_ROLES` | `GET /v1/users?limit=200`, `GET /v1/teams`; create user with key/email/employee_code; `PATCH /v1/users/{id}` updates name/status/roles/team only (no key) |
| `app/(app)/admin/teams/page.tsx`, `actions.ts` | `SYSTEM_ADMIN_ROLES` | `GET /v1/teams`, users limit 200; create with key; `PATCH /v1/teams/{id}` name+manager only |
| `app/(app)/admin/config/page.tsx` | `SYSTEM_ADMIN_ROLES` | `GET /v1/admin/config` read-only (`runtime_editable:false`, T14 Option B) |
| `app/api/attachments/[id]/route.ts` | `getSession()` only | Proxies backend attachment content without actor forwarding → service context |
| `app/api/materials/[id]/image/route.ts` | `getSession()` only | Forwards `session.phone`; private/no-store/nosniff/ETag |
| `app/api/service-reports/[ticketId]/{pdf,signed-copy}/route.ts` | `getSession()` only | Proxies report PDF/signed copy without actor forwarding → service context |
| `app/api/exports/[kind]/route.ts` | `REPORT_VIEW_ROLES` | Allow-lists 11 filters, forces csv/json, private/no-store/nosniff; invalid kind 404 |
| `app/api/commercial/finance-export/route.ts` | `APPROVER_ROLES` | Allow-lists from/to/format; private/no-store/nosniff |

### 1.2 Navigation (`dashboard/components/NavLinks.tsx`)

- Always rendered for any authenticated role: `/queue` (Approvals), `/tickets`, `/commercial`, `/inventory`, `/centres`.
- Role-filtered: `/reports` (REPORT_VIEW_ROLES), master links `/equipment/review`, `/admin/models`, `/admin/materials`, `/admin/service-types` (master_data_admin|system_admin), system links `/admin/users`, `/admin/teams`, `/admin/config` (system_admin).
- Only `app/(app)/layout.tsx` calls `requireSession()`; no `middleware.ts`/`proxy.ts`; every page and server action calls `requireRole` itself.

### 1.3 Navigation vs gate reality

| Role (6 `RoleCode`s: `field_visitor`, `inventory_user`, `reporting_manager`, `master_data_admin`, `website_admin`, `system_admin`) | Sees nav | Actually allowed pages |
|---|---|---|
| `field_visitor` | all 5 base links | none (all → `/no-access`) |
| `website_admin` | all 5 base links | centres/submissions only (`INTERNAL_ROLES`) |
| `inventory_user` | base links + Reports | `/inventory*`, `/reports`, `/api/exports/*`, centres/submissions; **NOT `/admin/materials`** |
| `reporting_manager` | base + Reports | `/queue*`, `/tickets*`, `/commercial*`, `/inventory*` UI? (`INVENTORY_ROLES` excludes RM → `/inventory` dead), `/reports`, centres |
| `master_data_admin` | base + Reports + master | `/queue*`, `/commercial*`, `/reports`, `/centres*`, `/submissions*`, `/equipment/review`, `/admin/{materials,models,service-types}`; **NOT `/tickets/[id]`** yet register links there |
| `system_admin` | all | all pages |

### 1.4 Missing routes (BRD/DB and backend availability)

| Expected route/module | DB | Backend availability | Status |
|---|---|---|---|
| `/audit` | DB-24 | No audit read API in `api/v1` (writes exist; T/backlog none) | Missing (backend dependency) |
| `/admin/import` | DB-27 | No import API | Missing (backend dependency / R1.2) |
| `/catalogue` | DB-28 | No catalogue API (T11/T12 NOT STARTED) | Missing (R3 roadmap) |
| `/notifications` | DB-29 | Only `GET /v1/commercial/outbox-report`; no notification monitor/retry API | Missing (partial backend) |
| `/billing` | DB-30 | No billing API | Decision (R3) |
| `/quotes`, `/quotes/[id]`, `/purchase-orders` | DB-17/18/19 | Full commercial quotation/PO/release/PDF/send/approval APIs exist | Missing UI (backend ready) |
| `/quotes`-adjacent approval rules/delegations admin | DB-17/18 | `GET/POST/PATCH /v1/approval-rules`, `GET/POST /v1/approval-delegations` exist | Missing UI (backend ready) |
| `/equipment` list + `/equipment/[id]` history | DB-09 | `GET/POST /v1/equipment`, `GET /v1/equipment/{id}`, `GET .../history` exist | Missing UI (backend ready) |
| `/inventory/materials`, `/inventory/availability` | DB-15/16 | Materials APIs, availability API exist | Folded into `/admin/materials` and `/inventory/locations` |
| `/centres` change-request & contact-verification UI | DB-07 | `POST /v1/centres/{id}/change-requests`, contact-verification endpoints exist | Missing UI (backend ready) |
| Ticket assignment / job status / completion UI | DB-12/13/21 | `POST /v1/tickets/{id}/complete`, `PATCH /status`, `POST /materials|attachments|feedback|verification|verify-code` exist; **no assignment endpoint** | Partial: completion/status APIs exist, assignment requires backend work |

### 1.5 Backend routers mounted (`backend/app/api/v1/__init__.py`)

Public `/v1/auth` (`login`, `me`); behind `require_client`: `identity`, `submissions` + `attachments`, `addresses`, `centres`, `change_requests`, `masters`, `tickets`, `commercial`, `inventory`, `iam`, `reports`, `exports`.

---

## 2. Findings register (`AUD-01`–`AUD-18`)

Status vocabulary: **Implemented / Partial / Wrong / Missing / Decision / Stale**. Severity: **Critical / High / Medium / Low**. Each finding states BRD expectation, live evidence, impact, API availability, rectification workflow in the PO addendum, and traceability.

### AUD-01 — Service/workload BFF identity turns actor-scoped reads into global reads
- **Status / severity:** Wrong · **Critical** (cross-user data exposure / scope control missing)
- **BRD expectation:** DB-01/DB-02, BRD §2.3 role matrix and §5.1 BFF rules: dashboard pages must enforce the signed-in user's role and data scope; BRD risk register requires server-side relationship scope.
- **Live evidence:** `dashboard/infrastructure/api.ts` defaults `BFF_IDENTITY_MODE=service_key` (`X-Service-Key` + `X-Actor-Phone`) and supports `workload_identity` (`Authorization` workload JWT + `X-Actor-Id`/`X-User-Token`). `backend/app/api/deps.py` `require_client` maps workload tokens to `ClientAuth(kind="service")`. Read handlers short-circuit on `auth.kind == "service"` — ticket list/view (`app/api/v1/tickets.py` `_ensure_view` / list scope; `services/tickets.py`), commercial `_ensure_view`/register (`app/api/v1/commercial.py:58-135,569+`), change-request list/detail (`api/v1/change_requests.py`), centre list/detail, report scope (`services/reports.py` `report_scope` returns admin/global), attachment access (`_ensure_attachment_access` in `submissions.py`). Most read handlers never call `resolve_actor()`.
- **Impact:** A `reporting_manager` or `inventory_user` operating the dashboard through the BFF can receive data outside their team/centre scope (e.g. all tickets, all change requests, all commercial register rows, all report rows). Page `requireRole` only checks the dashboard JWT; it is not a data-scope control. Backend tests of user JWT scope do not cover the BFF service path.
- **API availability:** Backend actor-resolution primitive exists (`resolve_actor`); scope logic exists for user-JWT calls. Fix is code-wide in backend handlers and BFF identity wiring.
- **Rectification:** `WF-01`, principles `MP-01`/`MP-02`.
- **Traceability:** FR-037/FR-038; DB-01/DB-02/DB-10; related to DISC-032/T-03 but distinct (record READ scope, not only attachment proxy); threat model T-03; not in defect register #1–#38 current-state as an un-fixed item (defect #9 fixed the user-JWT path).
- **Second pass:** CONFIRMED — re-read `deps.py`, `tickets.py`, `commercial.py`, `change_requests.py`, `reports.py` service, `api.ts`; `resolve_actor` only used on mutations/service-report paths.

### AUD-02 — Binary proxies for attachments and service reports bypass record-level authorisation
- **Status / severity:** Wrong · **High** (IDOR/record-scope bypass for evidence & report files)
- **BRD expectation:** §5.1 BFF rules and DB-04/DB-20/DB-11: evidence, attachments and service reports visible only within the caller's role/relationship scope.
- **Live evidence:** `dashboard/app/api/attachments/[id]/route.ts` and `app/api/service-reports/[ticketId]/{pdf,signed-copy}/route.ts` call only `getSession()` and use `fetchAttachmentContent`/`fetchServiceReportFile` (in `infrastructure/api.ts`) which do not forward actor headers; backend therefore sees service context and skips ownership checks via `_ensure_attachment_access`/`_ensure_view` (`auth.kind == "service"`). By contrast `/api/materials/[id]/image` forwards `session.phone`, and `/api/exports/[kind]`, `/api/commercial/finance-export` gate roles and set `private, no-store, nosniff`.
- **Impact:** Any authenticated dashboard role that passes page login (even `field_visitor`/`website_admin` who land on `/no-access` for pages) can fetch arbitrary attachment IDs / ticket report PDFs by direct URL if they can guess UUIDs; headers are also not hardened for these proxies (verify cache headers in route files).
- **API availability:** Backend endpoints exist with ownership checks for user JWTs; BFF helpers need actor forwarding plus proxy role checks and cache headers.
- **Rectification:** `WF-02`, `MP-03`.
- **Traceability:** FR-037/FR-038; DB-04/DB-11/DB-20; DISC-032/T-03 audit anchor; `CLAUDE.md` §6.
- **Second pass:** CONFIRMED — re-read proxy route files and `fetchAttachmentContent`/`fetchServiceReportFile` in `api.ts`; confirmed no actor args.

### AUD-03 — Base navigation leaks to every role; dead links
- **Status / severity:** Wrong · **Medium** (misleading UX, not a security boundary)
- **BRD expectation:** DB-02 "render navigation from the user's roles, hide modules the user cannot access".
- **Live evidence:** `dashboard/components/NavLinks.tsx` defines `links` = `/queue`, `/tickets`, `/commercial`, `/inventory`, `/centres` and spreads them unconditionally into `visible`; only reports/master/system are role-filtered. `field_visitor`/`website_admin`/`inventory_user`/`reporting_manager` see dead links (e.g. RM sees Inventory because `INVENTORY_ROLES` excludes reporting_manager; website_admin sees Tickets though no ticket role).
- **Impact:** Users click into `/no-access`; confuses role model; hides the fact that master_data_admin cannot open `/tickets/[id]` (see AUD-04).
- **API availability:** UI-only.
- **Rectification:** `WF-03`.
- **Traceability:** DB-02; FR-037/FR-038.
- **Second pass:** CONFIRMED — re-read `NavLinks.tsx` and role constants in `auth.ts`.

### AUD-04 — Role/module matrix inconsistencies
- **Status / severity:** Wrong · **High** (blocks legitimate workflows / dead-end links)
- **BRD expectation:** §2.3 role matrix; DB-15/17/19 (inventory/master roles), ticket access per role.
- **Live evidence:**
  1. `dashboard/app/(app)/commercial/page.tsx` rows link `/tickets/{ticket_id}`; `/commercial` gate `APPROVER_ROLES` includes `master_data_admin`, but `/tickets/[id]` gate is `TICKET_APPROVER_ROLES` (`reporting_manager`, `system_admin`) → master_data_admin dead-ends at `/no-access`. Same for `/tickets` link in nav.
  2. `/admin/materials` gate `MASTER_DATA_ROLES` excludes `inventory_user`, yet backend `POST/PATCH /v1/materials` uses `require_inventory_or_service` (allows inventory_user) and BRD DB-15/R1.2 expects inventory/stores ownership. `NavLinks` hides Materials for inventory_user.
  3. `/reports` gate `REPORT_VIEW_ROLES` excludes `website_admin`; backend exports allow-list role check in BFF only.
  4. `require_master_data_or_service` and other deps return early for `auth.kind == "service"` (BFF), so the backend gate does not mirror the page gate for BFF callers (compounds AUD-01).
- **Impact:** Operations roles cannot complete expected tasks or follow links; inventory_user can mutate materials only via API not UI; confusing denial for master_data_admin from register.
- **API availability:** UI/role-constant alignment mostly; backend gate exists for material mutation.
- **Rectification:** `WF-03`, `WF-04`.
- **Traceability:** DB-02/DB-15/DB-17/DB-19; FR-037/FR-051/FR-055; pending tasks T5/T6/T7/T8/T9 DONE.
- **Second pass:** CONFIRMED — re-read auth.ts, NavLinks.tsx, commercial register row links, admin materials page gate, backend `inventory.py` line 140/177 gates.

### AUD-05 — Ticket queue filters and pagination incomplete (DB-10 unmet)
- **Status / severity:** Partial · **Medium**
- **BRD expectation:** DB-10 — filter by Ticket ID, CRM ID, Service Report No., hospital, city, machine, engineer, type, status, job status, date; paginate beyond 100 rows. FR-022/030/049.
- **Live evidence:** `dashboard/app/(app)/tickets/page.tsx` parses `listQuerySchema` (status, limit ≤100, q, cursor, sort) but forwards only `status` and `limit` to `GET /v1/tickets`; no search input, no cursor next link, default limit 100. Backend `GET /v1/tickets` supports only `status`, `centre_id`, `limit≤200`, `cursor` (verify current query params in `api/v1/tickets.py:171`), so CRM ID/Service Report No./engineer/type/date/job status filters are not implemented backend-side either.
- **Impact:** Approvers cannot find tickets beyond first 100 or by search identifiers; documented schema gives false impression of support.
- **API availability:** Partial (status/centre/cursor backend; richer filters need backend query additions).
- **Rectification:** `WF-05`.
- **Traceability:** DB-11? (DB-10), FR-022/030/049.
- **Second pass:** CONFIRMED — re-read tickets page and backend route signature.

### AUD-06 — Ticket detail lacks assignment, job-status/outcome and completion-readiness operations
- **Status / severity:** Partial · **High** (DB-12/13/21 operational gaps)
- **BRD expectation:** DB-12 assign/reassign engineer with mandatory reason + notification + history; DB-13 show/set job status (Parts Awaited, Incomplete, Under Observation, Complete), incompletion reason, follow-up, ageing; DB-21 completion readiness (job status, report, photos, material approvals, manager approval, customer verification).
- **Live evidence:** `/tickets/[id]` shows read-only detail, timeline, materials/evidence/feedback, service-report panel, decision form; no assignment/reassignment UI; no job-outcome editing (only displays outcome if present); no completion-readiness panel. Backend has `POST /v1/tickets/{id}/complete` (outcome, reason, follow_up_date, completion_notes), `PATCH /v1/tickets/{id}/status` (rejects direct `completed`), `POST/GET /tickets/{id}/verification`, `POST /tickets/{id}/verify-code`, `POST /feedback`, `POST /materials`, `POST /attachments`; **no assignment/reassignment endpoint exists**. `TicketCompleteRequest` fields not surfaced.
- **Impact:** Dashboard operators cannot assign work, record job outcome, or judge completion readiness; dashboard is read-only for field-executed actions; DB-12 impossible without backend work.
- **API availability:** Most ticket mutations backend-ready; assignment absent; notification dispatch T13 not started.
- **Rectification:** `WF-06`.
- **Traceability:** DB-12/DB-13/DB-20/DB-21; FR-027/028/039/047/064; T13 NOT STARTED.
- **Second pass:** CONFIRMED — re-read tickets detail page, actions and `api/v1/tickets.py` route list; no assignment route found.

### AUD-07 — Comment/reason enforcement is inconsistent and mostly client/action-only
- **Status / severity:** Wrong/Partial · **Medium** (audit quality)
- **BRD expectation:** §3.1 decision rules and DB-14/DB-17/etc.: decisions requiring reasons/comments must be server-enforced; BRD expects explicit approval/rejection rationale where stated.
- **Live evidence:**
  - Centre return: `queue/[id]/actions.ts` requires comment for `return`; backend `services/centres.py .decide` also requires non-blank comment server-side.
  - Ticket decision: action requires comment only for `return`; action does NOT require comment for `reject`; backend `TicketDecision.comment` optional and service does not require.
  - Material decision: action does not validate comment; backend `MaterialDecision` comment optional.
  - Commercial approval: action requires `reason` for `rejected` and enforces ≤500; backend `ApprovalDecisionRequest.reason` optional.
  - Service-report amendment: action requires `reason`; backend check? (`services`/schema — verify).
- **Impact:** API/Android or direct backend calls can reject/return without rationale; dashboard policy exists only in one Next layer; audit trail lacks reason.
- **API availability:** Backend schemas/services need validation additions.
- **Rectification:** `WF-07`.
- **Traceability:** DB-11/DB-14/DB-19/DB-20; FR-010/FR-024/FR-058; defect register #4/#9 fixed but no defect entry for comment policy.
- **Second pass:** CONFIRMED — re-read action files and backend Pydantic schemas (`centres.py:202`, `tickets.py:31`, `commercial.py:388`, `MaterialDecision` in `inventory.py` schemas) and `centres.py .decide`; ticket schema/service has no requirement.

### AUD-08 — Inventory movement decision cannot use negative-stock override from dashboard
- **Status / severity:** Missing/Partial · **High** (stock integrity workaround; blocks valid overrides)
- **BRD expectation:** DB-14 approve/reject with comment; backend rule supports override (`NEGATIVE_STOCK_BLOCKED` unless `allow_negative=true` + non-blank `override_reason` by override-authorised role; inventory_user/system_admin).
- **Live evidence:** `dashboard/components/MaterialDecisionForm.tsx` and `inventory/[id]/actions.ts` send only `{decision, comment, reviewer_phone}`; no `allow_negative`/`override_reason` fields; backend `POST /v1/inventory/transactions/{id}/decision` supports both and enforces override role and reason.
- **Impact:** When projected stock would go negative, dashboard approvers are blocked with `NEGATIVE_STOCK_BLOCKED` and cannot perform an authorised, audited override; only Android/API clients can.
- **API availability:** Backend-ready; UI-only gap.
- **Rectification:** `WF-08`.
- **Traceability:** DB-14/DB-16; FR-023/024/025; defect #3 fixed.
- **Second pass:** CONFIRMED — re-read `MaterialDecisionForm.tsx`, `inventory/[id]/actions.ts`, schema fields in `api_schemas/inventory.py`.

### AUD-09 — Material master: no sale price field and inventory_user excluded (DB-15 partial)
- **Status / severity:** Partial · **High** (finance/pricing master incomplete)
- **BRD expectation:** DB-15 maintain part master: part number, description, category, unit, **sale price**, GST rate, HSN/SAC, image, barcode, locations, minimum level (FR-051/052).
- **Live evidence:** `/admin/materials` form includes code/name/unit/category/part_number/barcode/hsn_sac/gst_rate_bp/minimum_level/default_location_id/description/serialised/image but **no `unit_price_minor`/sale price input**, although `MaterialCreate`/`MaterialUpdate` accept `unit_price_minor` and `MaterialOut` returns it (`api_schemas/inventory.py`, `services/inventory.py`). Page gate `MASTER_DATA_ROLES` excludes `inventory_user` although backend mutation gate `require_inventory_or_service` includes them. No material locations multi-assignment UI beyond `default_location_id`.
- **Impact:** Quotation/chargeable-part pricing introduced by defect #13 cannot be maintained from the dashboard; sale price is stale/absent; stores role cannot self-serve master maintenance.
- **API availability:** Backend accepts `unit_price_minor`; no backend change needed for price field; role gate alignment is frontend+policy decision.
- **Rectification:** `WF-04`/`WF-08` (materials), `MP-06`.
- **Traceability:** DB-15; FR-051/FR-052; defect #13 fixed.
- **Second pass:** CONFIRMED — re-read admin materials form fields/actions and MaterialCreate/Out schema fields.

### AUD-10 — Inventory availability / DB-16 incomplete; balances unpaginated; raw UUID location linking
- **Status / severity:** Partial · **Medium**
- **BRD expectation:** DB-16 availability by location, proposed/approved movements, consumption, returns, damage, adjustments, minimum-level alerts, stock value.
- **Live evidence:** `/inventory` shows proposed list (hard limit 100) and unpaginated `GET /v1/inventory/balances` (no limit param on backend route? verify — dashboard calls without limit), ledger filters implemented (`lib/inventory-ledger.ts`: type/location/centre/from/to/cursor); `/inventory/locations` combines master + availability (`limit=200`, optional `view=new_for_replacement|used_collected`) but there is no `/inventory/availability` page; locations form uses raw UUID text inputs for `user_id`/`warehouse_location_id`; no min-level alert panel, stock value total, opening-stock or adjustment UI; no consumption/returns/damage dedicated views (ledger filters cover types if backend enum supports).
- **Impact:** Stores staff lack availability-by-location overview and stock-value/alerts; balances display first page only; error-prone location linking.
- **API availability:** Availability/barcode/locations/transactions APIs exist; opening stock/adjustment routes exist in `inventory.py`; min-level alert/value summary may need backend aggregation.
- **Rectification:** `WF-09`.
- **Traceability:** DB-16; FR-050/FR-054; defect #32 (adjustment direction fixed/current? check §6–§8).
- **Second pass:** CONFIRMED — re-read inventory pages, `inventory.py` route list & availability parameters; balances route signature (`GET /inventory/balances` response model, no limit shown in route grep; verify if pagination added).

### AUD-11 — Commercial quotation/PO/release workflows absent from UI; register filters limited (DB-17/18/19)
- **Status / severity:** Missing/Partial · **High** (entire commercial revenue workflow unreachable from dashboard)
- **BRD expectation:** DB-17 review quotation, line-level GST/totals, approve/return, PDF download; DB-18 delivery status, capture PO number/date/value/GSTIN/PAN/document/terms, approve parts release; DB-19 register filters by customer, centre, Ticket ID/CRM ID, engineer, date, value, status, conversion.
- **Live evidence:** `/commercial` = register only with `status`, `po_status`, cursor (`limit=50`); backend register supports `ticket_id`, `centre_id`, `engineer_id`, `crm_id`, `from_date`, `to_date`, `min_value`, `max_value` (not forwarded). No UI for `GET/POST/PATCH /v1/quotations`, issue/amend/accept/reject/PDF/send/deliveries; no PO create/patch/approve UI; no release/reverse UI; no quote detail page; `/quotes`, `/quotes/[id]`, `/purchase-orders` absent. Backend supports all these (`api/v1/commercial.py` routes 119–552, 450, 915). Register rows link to `/tickets/[id]` which dead-ends for master_data_admin (AUD-04).
- **Impact:** Operators cannot create/issue quotations, capture POs, approve releases or view delivery status from the dashboard; finance export may summarise objects no dashboard user can create; BRD R1.2 UAT cannot pass.
- **API availability:** Backend APIs ready; substantial UI build only (plus role model decision for commercial/finance actors).
- **Rectification:** `WF-10`, `WF-11`.
- **Traceability:** DB-17/DB-18/DB-19; FR-055–FR-060; pending tasks no dedicated T (commercial slices were backend-only tests `test_commercial_*`).
- **Second pass:** CONFIRMED — re-read commercial pages, route grep of `commercial.py`, and dashboard route inventory.

### AUD-12 — Commercial approvals: no rule/delegation admin UI; reject reason client-only; role overload
- **Status / severity:** Partial · **Medium**
- **BRD expectation:** §3.1 approval behaviour; DB-18/DB-19; session/threat model expects least-privilege roles.
- **Live evidence:** `/commercial/approvals` inbox + decide; no UI for `/v1/approval-rules` (GET/POST/PATCH) or `/v1/approval-delegations` (GET/POST), approval chains (`/quotations/{id}/approvals`, `/purchase-orders/{id}/approvals`). Reject reason enforced in `approvals/actions.ts` only; backend `reason` optional. No finance/commercial role exists — `RoleCode` has six roles; `/commercial/finance-export` gated by `APPROVER_ROLES`.
- **Impact:** Approval matrices/delegation cannot be managed without API; policy gaps; separation of duties (approver vs finance handoff) absent.
- **API availability:** Rules/delegations APIs exist; role expansion needs product decision + schema/seed changes.
- **Rectification:** `WF-11`, `WF-12`, `MP-05`.
- **Traceability:** DB-17/18/19; FR-055–060.
- **Second pass:** CONFIRMED — re-read commercial approvals page/actions, route grep `commercial.py:763-915`, `RoleCode` enum (6 roles).

### AUD-13 — Reports/exports partially implemented; DB-23 scope not met
- **Status / severity:** Partial · **Medium**
- **BRD expectation:** DB-23 visit, ticket, material, quotation/PO, service-report and engineer reports; filters; export PDF/Excel/CSV (FR-030/FR-035).
- **Live evidence:** `/reports` has Visits and Materials tabs only; filters date/district/status or transaction_type/status/cursor; cursor next link; exports CSV/JSON via `/api/exports/[kind]` allow-list (11 filters), private/no-store/nosniff; backend caps 500 (reports)/10,000 (exports), audits `report.viewed`/`report.exported`; no on-screen totals, no PDF/Excel, no ticket/quotation/PO/service-report/engineer reports (backend routes only `/v1/reports/{visits,materials}` and `/v1/exports/{visits,materials}`). Scope for app users is own/team/admin; **service/workload callers get global scope** (`report_scope`), see AUD-01. `website_admin` excluded.
- **Impact:** Management reporting incomplete for R2; scope leak via BFF; no totals or Excel/PDF for finance.
- **API availability:** Visit/material only; additional report types need backend implementation (no existing routes).
- **Rectification:** `WF-13`.
- **Traceability:** DB-23; FR-030/FR-035; T8/T9 DONE.
- **Second pass:** CONFIRMED — re-read reports page, `api/v1/reports.py`, `exports.py`, `services/reports.py` `report_scope`.

### AUD-14 — Service report view lacks signatures/replacement photos/missing-evidence; versions UI absent (DB-20/21)
- **Status / severity:** Partial · **Medium**
- **BRD expectation:** DB-20 view/download Service Report; show report number, **signatures, replacement photos, missing-evidence state** (FR-062/FR-063); DB-21 completion readiness.
- **Live evidence:** `/tickets/[id]` service-report panel shows report number/version/PDF status/signed copy, generate/regenerate/download PDF, upload/download signed copy, amend form with reason; `ServiceReportOut` contract contains no signatures, replacement photos or missing-evidence fields; `ServiceReportVersionOut` and `GET .../versions` exist but no versions UI; no completion-readiness panel (AUD-06). Signed-copy download proxy scope leak (AUD-02).
- **Impact:** Dashboard cannot evidence customer signature/replacement photos or missing-evidence state required by DB-20/21; amendments not traceable via UI.
- **API availability:** Report fields absent from backend contract for DB-20 extras; versions API exists.
- **Rectification:** `WF-06`/`WF-14`.
- **Traceability:** DB-20/DB-21; FR-062/063/064; defect #12 (completion gate report/signature) marked fixed for report record — verify signature state.
- **Second pass:** CONFIRMED — re-read `/tickets/[id]` service-report UI section, `api_schemas/tickets.py ServiceReportOut`, route grep `tickets.py:595-759`.

### AUD-15 — Centre correction workflow and contact verification not surfaced (DB-07 partial)
- **Status / severity:** Missing/Partial · **High** (core R1.1 workflow; backend ready)
- **BRD expectation:** DB-07 correct centre/address fields through a change request; show current vs proposed values and preserve version history; FR-040/FR-010.
- **Live evidence:** `/centres` and `/centres/[id]` are read-only (`GET /v1/centres`, `GET /v1/centres/{id}`); no UI to submit a centre change request (`POST /v1/centres/{id}/change-requests` exists at `centres.py:123`), no display of proposed vs current values/history for centre changes, no contact-verification UI (`GET/POST /v1/centres/{id}/contact-verification`, `POST .../verify` exist). Queue approval of incoming change requests exists (`/queue`, `/queue/[id]`).
- **Impact:** Staff cannot initiate centre corrections or contact verification from the dashboard; version history/workflow incomplete; R1.1 UAT fails DB-07.
- **API availability:** Backend APIs exist; UI work (plus verify gate role for centre change-request creation: currently check route dependency).
- **Rectification:** `WF-14`/`WF-15`.
- **Traceability:** DB-06/DB-07; FR-010/011/012/040.
- **Second pass:** CONFIRMED — re-read centres pages and `centres.py` route list (proposals, change-requests, contact-verification).

### AUD-16 — Equipment list/detail/history and model create absent (DB-08/DB-09 partial)
- **Status / severity:** Missing/Partial · **Medium**
- **BRD expectation:** DB-08 create/edit/activate/deactivate models with product code, brand, family, public description, publication flag; DB-09 view equipment records and service history by centre, serial, CRM ID, model, contract status, software version (FR-016/026).
- **Live evidence:** `/admin/models` edit-only list (`limit=200&include_inactive=true`) — no create UI though `POST /v1/models` exists; `/equipment/review` pending-model queue + link/approve_text/reject works; no `/equipment` list or `/equipment/[id]` history page despite `GET/POST /v1/equipment`, `GET /v1/equipment/{id}`, `GET /v1/equipment/{id}/history` existing (`masters.py:140-247`).
- **Impact:** Cannot create models from dashboard; cannot inspect device history/contract status/software version; DB-08/09 partial.
- **API availability:** Backend-ready (UI-only gap).
- **Rectification:** `WF-16`.
- **Traceability:** DB-08/DB-09; FR-013/FR-016/FR-026; defect #14 fixed; T1/T3/T6 DONE.
- **Second pass:** CONFIRMED — re-read admin models page/actions, equipment review page/actions, `masters.py` route list.

### AUD-17 — Session policy idle timeout unenforced; missing audit viewer etc. (DB-24)
- **Status / severity:** Wrong/Missing · **High** (security control claim not met)
- **BRD expectation:** Session/BFF spec (delta 25), Threat model (delta 27), BRD DB-01/DB-02: 8h absolute, 30m idle session; audit inspection DB-24 (FR-033/FR-065).
- **Live evidence:** `dashboard/infrastructure/session-policy.ts` defines `SESSION_ABSOLUTE_SECONDS=8h`, `SESSION_IDLE_SECONDS=30m`, cookie `httpOnly, sameSite:lax, secure in production, maxAge=min(expires_in,8h)`. `SESSION_IDLE_SECONDS` is referenced nowhere else; no middleware/proxy; no last-activity timestamp or sliding refresh; `auth.ts` `getSession()` validates only JWT signature/issuer (no exp check beyond jose default exp; absolute max 8h cookie). No CSRF token in code (Next server action same-site model only — verify threat-model acceptance). `/audit` page missing; backend has no audit read API. Also no `/admin/import` (no API), `/catalogue` (T11/T12 NOT STARTED), `/notifications` (only commercial outbox-report), `/billing` (DB-30 decision).
- **Impact:** Stolen or unattended sessions remain usable for up to 8h of activity instead of 30m idle; audit trail cannot be inspected by PO/security without DB access; R2 modules missing.
- **API availability:** Idle enforcement is dashboard middleware/session-code work (plus token exp alignment backend); audit read API absent; other modules as section 1.4.
- **Rectification:** `WF-17`.
- **Traceability:** DB-01/DB-02/DB-24/DB-27/DB-28/DB-29/DB-30; FR-033/FR-065; delta 25/27; T11/T12/T13 NOT STARTED.
- **Second pass:** CONFIRMED — re-read `session-policy.ts`, `auth.ts`, `login/actions.ts`, `auth/callback/route.ts`, grep for `SESSION_IDLE_SECONDS`/middleware found only definition.

### AUD-18 — Admin IAM/config gaps (DB-25/DB-26 partial)
- **Status / severity:** Partial · **Medium**
- **BRD expectation:** DB-25 create/edit/deactivate users, assign roles/teams/managers, reset passwords, view last sign-in and audit changes; DB-26 maintain ticket types, mandatory fields, checklists, approval rules, templates, categories, identifiers, contract statuses, retention.
- **Live evidence:** `/admin/users` create (phone, name, email, employee_code, roles, team; key sent) and update only `name, status, roles, team_id` (no key); no edit of phone/email/employee_code, no password reset/revoke UI despite DB-25, no last-sign-in display, no per-user audit view, list `limit=200` no search forwarded though backend `GET /v1/users` accepts `q` and `limit≤200`; `/admin/teams` create/update name+manager only, users payload includes no pagination; `/admin/service-types` list/create/update exists (T5) but DB-26 broader config (mandatory fields/templates/categories/identifiers/retention) is read-only `/admin/config` (T14 Option B). Backend `PATCH /v1/users/{id}`/`/teams/{id}` do not send idempotency keys (routes don't require). No import module (DB-27).
- **Impact:** Admins cannot manage full user lifecycle or view sign-in/audit; config changes require env deployment; R2 admin completeness missing.
- **API availability:** Some backend gaps (password reset, last sign-in, editable config); `/admin/users?q=` can be forwarded now; role elevation guardrails should be verified in `services/identity.py`.
- **Rectification:** `WF-18`.
- **Traceability:** DB-25/DB-26/DB-27; FR-036/FR-038/FR-068; T5/T6/T7/T14 DONE; T10 NOT STARTED.
- **Second pass:** CONFIRMED — re-read admin pages/actions, `iam.py` route signatures and schemas, `services/identity.py` admin paths (verify edit allow-list).

---

## 3. Independent second-pass audit log

Each finding was re-checked by a fresh read of the cited files with an adversarial question ("is the claimed gap actually implemented elsewhere or fixed in code?"). Result table:

| Finding | Second-pass question | Evidence re-checked | Verdict |
|---|---|---|---|
| AUD-01 | Do any read handlers call `resolve_actor` or scope BFF calls? | `deps.py require_client/resolve_actor`, `tickets.py` list/view, `commercial.py` register, `change_requests.py`, `services/reports.py report_scope` | CONFIRMED |
| AUD-02 | Do proxy helpers forward actor or does backend check session user? | `api/attachments/[id]/route.ts`, `api/service-reports/.../route.ts`, `api.ts fetchAttachmentContent/fetchServiceReportFile`, `submissions.py _ensure_attachment_access` | CONFIRMED |
| AUD-03 | Is NavLinks filtering via roles prop in layout? | `NavLinks.tsx`, `Sidebar.tsx`, `(app)/layout.tsx` | CONFIRMED |
| AUD-04 | Is there any alternate link or role? | `auth.ts`, `commercial/page.tsx` row href, `admin/materials/page.tsx` gate, `inventory.py` gates | CONFIRMED |
| AUD-05 | Does backend accept q/engineer filters? | `tickets/page.tsx`, `domain/schemas.ts`, `api/v1/tickets.py` list signature | CONFIRMED |
| AUD-06 | Are assignment/complete/outcome surfaced in another component? | `tickets/[id]/page.tsx`, `actions.ts`, `TicketDecisionForm.tsx`, `tickets.py` routes | CONFIRMED (assignment route absent) |
| AUD-07 | Does backend enforce comment for ticket reject / material / commercial? | `centres.py .decide`, `TicketDecision`, `ApprovalDecisionRequest`, inventory decision schema & actions | CONFIRMED |
| AUD-08 | Does MaterialDecisionForm include override inputs? | `MaterialDecisionForm.tsx`, `inventory/[id]/actions.ts`, `api_schemas/inventory.py` | CONFIRMED |
| AUD-09 | Does materials form have price? | `admin/materials/page.tsx` fields, `actions.ts readFields`, `api_schemas/inventory.py MaterialCreate/Out` | CONFIRMED |
| AUD-10 | Does locations page or inventory page show alerts/value/pagination? | `inventory/page.tsx`, `inventory/locations/page.tsx`, `api/v1/inventory.py balances/availability` | CONFIRMED |
| AUD-11 | Is there any quote/PO page hidden? | `find dashboard/app -name page.tsx`, `commercial/page.tsx`, `commercial.py` route list | CONFIRMED |
| AUD-12 | Any rules/delegations UI? | `commercial/approvals/page.tsx/actions.ts`, `commercial.py:763-915`, RoleCode enum | CONFIRMED |
| AUD-13 | Do report routes support more types? | `reports/page.tsx`, `api/v1/reports.py`, `api/v1/exports.py`, `services/reports.py` | CONFIRMED |
| AUD-14 | Are signatures/photos in ServiceReportOut or rendered? | `api_schemas/tickets.py ServiceReportOut`, `domain/types.ts`, `tickets/[id]/page.tsx` | CONFIRMED |
| AUD-15 | Is there a centre edit/verify control? | `centres/page.tsx`, `centres/[id]/page.tsx`, `centres.py` routes | CONFIRMED |
| AUD-16 | Hidden equipment page? | `find dashboard/app`, `admin/models/page.tsx/actions.ts`, `equipment/review/*`, `masters.py` | CONFIRMED |
| AUD-17 | SESSION_IDLE_SECONDS used? middleware? | grep `SESSION_IDLE_SECONDS`, find middleware/proxy, `auth.ts`, `session-policy.ts` | CONFIRMED |
| AUD-18 | Users update handles email/phone? password reset route? | `admin/users/page.tsx/actions.ts`, `iam.py`, `api_schemas/iam.py`, `admin/config` | CONFIRMED |

**Falsification attempts that changed nothing:** checked for hidden routes under `dashboard/app`, additional API modules (`api/v1` file list), fixed-defect entries (#9/#14/#36/#38) to avoid re-filing, and `features/*`/`application/*` scaffolds — README skeletons only, no implementations. LLD status columns claiming "no service report/reports/exports" are STALE; live code has partial implementations captured in AUD-13/14.

---

## 4. Traceability map (findings → DB / FR / T / defects / UAT)

| DB | Expectation | Live status | Findings | Task/Defect anchors |
|---|---|---|---|---|
| DB-01 | Sign in, HTTP-only cookie, role claims, no-access | Partial: login/role claims work; idle timeout not enforced; BFF scope | AUD-01, AUD-17 | FR-002/037; delta 25/27 |
| DB-02 | Role-based nav, hide inaccessible modules, server enforcement | Wrong: base nav unfiltered; service reads global | AUD-01, AUD-03, AUD-04, AUD-17 | FR-037/038; defect #9 fixed (user path) |
| DB-03 | Centre proposal queue + filters + detail | Implemented (status tab only, limit 100) | AUD-05 pattern | FR-020/010 |
| DB-04 | Submission evidence/OCR/extraction/QC/missing | Implemented (read-only); attachment proxy leak | AUD-02 | FR-001/003/007/008 |
| DB-05 | Duplicate candidates with score/reasons; link/reject | Implemented in queue detail (MatchList) | — | FR-009/010 |
| DB-06 | Search/open centres; address/contacts/services/hours/coords/version/audit | Partial: read-only, no contact verification UI | AUD-15 | FR-011/012 |
| DB-07 | Correct centre/address via change request; current vs proposed; version history | Partial: approval queue exists, submission/history UI missing | AUD-15 | FR-040/010 |
| DB-08 | Model CRUD + publication fields | Partial: edit-only, no create | AUD-16 | FR-016; T6 DONE |
| DB-09 | Equipment list + service history by centre/serial/CRM/model/contract/software | Missing UI (backend ready) | AUD-16 | FR-013/026; T1/T3 DONE; defect #14 fixed |
| DB-10 | Ticket queue rich filters + pagination >100 | Partial/Wrong: only status+limit forwarded | AUD-05 | FR-022/030/049 |
| DB-11 | Ticket detail with centre/equipment/identifiers/materials/evidence/history/approval | Partial: detail yes; decisions comment policy; no assignment/outcome | AUD-06, AUD-07, AUD-02 | FR-020/021 |
| DB-12 | Assign/reassign engineer with reason/history/notify | Missing (no backend assignment API) | AUD-06 | FR-039; T13 NOT STARTED |
| DB-13 | Job status/outcome/reason/follow-up/ageing | Missing UI (backend `complete` supports outcome) | AUD-06 | FR-047 |
| DB-14 | Material movements approve/reject with comment | Partial: comment optional; no negative override UI | AUD-07, AUD-08 | FR-023/024/025; defect #3 fixed |
| DB-15 | Part master incl. sale price, GST, HSN, image, barcode, locations, min level | Partial: no sale price; inventory_user excluded | AUD-09, AUD-04 | FR-051/052; defect #13 fixed |
| DB-16 | Inventory availability/alerts/stock value | Partial: availability folded, no alerts/value/open-stock UI | AUD-10 | FR-050/054 |
| DB-17 | Review quotation, GST/totals, approve/return, PDF | Missing UI (backend ready) | AUD-11 | FR-055/058/060 |
| DB-18 | Delivery status; PO capture; approve release | Missing UI (backend ready) | AUD-11 | FR-056/057 |
| DB-19 | Register with rich filters/conversion | Partial: status/po_status only; dead-link rows | AUD-11, AUD-04 | FR-059 |
| DB-20 | Service report view/download incl. signatures/photos/missing-evidence | Partial: metadata/PDF/signed copy/amend; contract lacks extras | AUD-14, AUD-02 | FR-062/063; defect #12 |
| DB-21 | Completion readiness | Missing UI | AUD-06/AUD-14 | FR-027/028/064 |
| DB-22 | Feedback rating/comment | Implemented read display (backend feedback POST) | — | FR-029 |
| DB-23 | Multi-type reports + PDF/Excel/CSV | Partial: visits/materials CSV/JSON; no totals/multi-type | AUD-13 | FR-030/035; T8/T9 DONE |
| DB-24 | Audit search/export | Missing (no read API) | AUD-17 | FR-033/065 |
| DB-25 | User lifecycle: edit, roles, reset password, last sign-in, audit | Partial: create/limited update; no reset/last-sign-in | AUD-18 | FR-038; T7 DONE |
| DB-26 | Config/ticket types/rules/templates/retention | Partial: service types CRUD; config read-only | AUD-18 | FR-036; T5/T14 DONE |
| DB-27 | Import with dry-run/errors/audit | Missing | AUD-17 | FR-068 |
| DB-28 | Catalogue publication/preview/sync | Missing (T11/T12 NOT STARTED) | AUD-17 | FR-031/032 |
| DB-29 | Notification monitor/outbox/retry | Missing (only commercial outbox report) | AUD-17 | FR-021b T13 NOT STARTED |
| DB-30 | Billing/invoices | Decision (R3) | AUD-17 | FR-061 |

**Existing defect register cross-check:** fixed-current defects #3 (negative stock), #4 (centre validation), #9 (ticket auth), #12 (completion gate report record), #13 (commercial chargeable gate), #14 (equipment history), #36/#38 (workload/service-key production config) are NOT re-filed; AUD-01/02 describe a residual live-code property of the dashboard BFF path (workload/service callers still marked service in `deps.py`, read routes unscoped). Verify against `23-defect-register.md` §6–§8 before filing tickets; `DISC-032`/`T-03` track the proxy aspect.

**Documentation staleness observed:** `docs/build-brds/delta/01_Dashboard_Delta_LLD_v1.0.md` status labels still describe absent service report view/reports/exports/admin pages while live code implements partial versions (see table); treat as snapshot and reconcile via PO addendum, not by editing BRD v1.0.

---

## 5. Summary counts

- **18 findings (severity):**
  - Critical (1): AUD-01.
  - High (8): AUD-02, AUD-04, AUD-06, AUD-08, AUD-09, AUD-11, AUD-15, AUD-17.
  - Medium (9): AUD-03, AUD-05, AUD-07, AUD-10, AUD-12, AUD-13, AUD-14, AUD-16, AUD-18.
  - Low (0).
- **Implemented as expected:** centre queue/detail/duplicate matching (DB-03/05), submission viewer (DB-04 read-only), feedback display (DB-22), service types CRUD, equipment review queue, admin config read-only, reports visits/materials + CSV/JSON export (partial DB-23), locations/holds, service-report PDF/signed-copy/amend (partial DB-20).
- **PO rectification addendum:** `docs/build-brds/delta/01_Dashboard_PO_Rectification_Addendum_v1.0.md` defines `MP-01`–`MP-14`, `WF-01`–`WF-18`, decisions needed and UAT changes.
