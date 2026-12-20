# Dashboard PO Rectification Addendum v1.0

**Document owner:** Independent Product Owner (TPO) · **Date:** 2026-12-19 · **Status:** PO target rules — for product sign-off; does not alter approved BRD v1.0 · **Review basis:** live-code audit `docs/audit/dashboard-functional-audit.md` (`AUD-01`–`AUD-18`, `HEAD e7bd264`)

**Relationship to approved baseline:** `docs/build-brds/01_Dashboard_BRD_v1.0.md` (DB-01–DB-30, role matrix §2.3, decision rules §3.1, routes §4, BFF/display rules §5, NFR §6, UAT §7) remains the approved source of record and is **not edited**. This addendum records where live behaviour is misleading/unintended, rectifies the intended target workflow, and states acceptance/UAT changes. Where this addendum conflicts with BRD wording, treat the BRD as baseline intent and this addendum as the PO clarification to be approved through change control (`docs/build-brds/delta/48_Decision_Log_and_ADR_Signoff_v1.0.md`).

---

## 1. Purpose and method

The dashboard is not merely "partially built": several controls it appears to show are not enforced where the user would reasonably assume, and several workflows are presented as complete in navigation/design snapshots while live code lacks the action. As independent PO, this addendum:

1. names the misleading/unintended behaviour plainly;
2. states the rectified commercial/operations rule (`MP-*`);
3. specifies target workflows (`WF-01`–`WF-18`);
4. separates security/data-integrity blockers from scope completion and roadmap items;
5. records decisions only the business/architecture owner can make (`DEC-*`);
6. extends UAT with negative/cross-role/cross-scope cases.

Evidence is live code at `HEAD e7bd264`; LLD/HLD status labels are stale snapshots. No application code is changed by this addendum.

---

## 2. PO rectification principles (`MP-01`–`MP-14`)

| ID | Principle / rectified rule | Source finding |
|---|---|---|
| MP-01 | **No dashboard read may widen data scope beyond the signed-in user.** The BFF/workload caller is transport identity, not a super-user. Every read route must resolve the end-user actor (`resolve_actor` equivalent) and apply own/team/assigned-manager/role scope exactly as for a user JWT. Service context is valid only for explicitly trusted system jobs, never for an interactive dashboard user. | AUD-01 |
| MP-02 | **Role checks and record-scope checks are separate controls.** A page `requireRole` proves the user may open a module; it does not prove they may see a given ticket/centre/submission/attachment/report row. Both must hold server-side on every request. | AUD-01, AUD-02 |
| MP-03 | **Binary/file proxies inherit the same authorisation as their parent record.** Attachments, material images, service-report PDFs and signed copies must gate role and record scope, forward the actor, and send `private, no-store, nosniff`. A URL is not a capability. | AUD-02 |
| MP-04 | **Navigation is truthful.** A menu link is rendered only if the signed-in user's roles can actually use the module's read route; a role that can open a list must be able to open its row targets, or rows must not link there. Hiding a link is still not a security control. | AUD-03, AUD-04 |
| MP-05 | **Least-privilege role model is explicit.** One role must not silently combine commercial approval, finance handoff, inventory and master-data duties unless the BRD role matrix says so. Where separation of duties is required (e.g. finance handoff, PO approval vs release), a dedicated role/authority is a product decision (`DEC-01`), not a UI default. | AUD-04, AUD-12 |
| MP-06 | **Master data must be financially complete before it is usable for billing/quotation.** A material master without maintainable sale price (`unit_price_minor`) and GST/HSN is incomplete for quoting; stores/authorised inventory actors who operate the master must not be locked out by a narrower screen gate than the backend permits. | AUD-09 |
| MP-07 | **Rationale is required where the decision rejects or reverses work.** Return/reject decisions for centres, tickets, material movements and commercial approvals require a non-blank reason **server-side** (and in the dashboard action); approve comments remain optional unless BRD/DB says otherwise. | AUD-07 |
| MP-08 | **Stock integrity override is explicit, reasoned and authorised.** Negative projected stock is blocked by default; an override is allowed only with `allow_negative=true`, non-blank `override_reason`, an override-authorised role, and an audit record. Dashboard must expose the same control as the API/Android path, not hide it. | AUD-08 |
| MP-09 | **Scope completeness beats menu breadth.** Do not advertise or list a module as present (or show rows) when its primary workflow actions exist only in API/Android. Shipping a commercial register that cannot create/issue a quote, or a ticket page that cannot complete/assign, misleads users. | AUD-05, AUD-06, AUD-11, AUD-12 |
| MP-10 | **Reports and exports are role-scoped; totals/filters are product requirements, not decoration.** Service callers must not receive global report rows. New report types and PDF/Excel wait for backend endpoints; UI must not display false totals/empty actions. | AUD-13 |
| MP-11 | **Service-report evidence must match DB-20.** "View/download Service Report" includes report number/version, PDF state, signed-copy state, signatures, replacement photos and missing-evidence state — or the BRD/contract change must explicitly defer the missing fields as a recorded decision (`DEC-02`). Version history is visible to appropriate roles. | AUD-14 |
| MP-12 | **Correction and verification loops are available where the master data is used.** Centres/addresses must be correctable through an auditable change request with current-vs-proposed and version history; contact verification must be operable in the dashboard when the backend supports it. | AUD-15 |
| MP-13 | **Session and audit claims must be enforced or removed.** The stated 30-minute idle timeout and 8-hour absolute session must be enforced (sliding activity/idle expiry on the dashboard and aligned token lifetime), and the audit trail must be inspectable with actor/time/action/entity/before-after/reason/request ID. Documentation must not claim a control that code does not enforce. | AUD-17 |
| MP-14 | **Out-of-scope/roadmap items are labelled, not faked.** Catalogue (DB-28), billing (DB-30), import (DB-27), push notifications (DB-29/T13) and audit viewer (DB-24) are either delivered with backend support or explicitly shown as roadmap/decision in the product plan; no dead menu items. | AUD-17, AUD-18 |

---

## 3. Misleading / unintended behaviour register

| ID | Misleading / unintended behaviour (user sees) | Live evidence | Why it is unintended | PO rule / rectification | Finding |
|---|---|---|---|---|---|
| MB-01 | Any dashboard role appears to see only "their" tickets/register/reports, but through the BFF/service path the backend returns global rows. | `api.ts` service/workload; `deps.py` `kind=="service"`; read handlers unscoped | Users believe module/role gates protect other teams' records; they do not. | MP-01/02, WF-01 | AUD-01 |
| MB-02 | An attachment/service-report download link works for anyone who has a UUID and a logged-in cookie. | proxies only `getSession()`, helpers omit actor | URL possession is treated as authorisation; ownership checks are skipped in service context. | MP-02/03, WF-02 | AUD-02 |
| MB-03 | Field-only/website/admin roles see Tickets, Inventory, Commercial, Approvals, Centres in the menu and get thrown to `/no-access`. | `NavLinks.tsx` base links unconditional | Navigation promises access it does not grant. | MP-04, WF-03 | AUD-03 |
| MB-04 | `master_data_admin` clicks a commercial register row's ticket link and lands on `/no-access`; `reporting_manager` sees Inventory though ticket/inventory sets mismatch. | `/commercial` row link to `/tickets/[id]`, `TICKET_APPROVER_ROLES` excludes MDA; `INVENTORY_ROLES` excludes RM | Cross-module workflow is broken at the first click. | MP-04/05, WF-03/04 | AUD-04 |
| MB-05 | `inventory_user` cannot open Materials master in the dashboard although the API lets them maintain materials; the nav hides it. | `/admin/materials` gate `MASTER_DATA_ROLES` vs backend `require_inventory_or_service` | Role appears more restricted than backend policy/BRD R1.2 intent. | MP-06, WF-04 | AUD-04, AUD-09 |
| MB-06 | Part master form shows GST/HSN/unit/barcode etc. but **no sale price**, so quotes/chargeable-part gate cannot be fed from dashboard. | `admin/materials` fields omit `unit_price_minor`; schema has it | Master appears complete but financially unusable. | MP-06, WF-08 | AUD-09 |
| MB-07 | Ticket queue shows status tabs only; search/cursor schema exists but is not forwarded; beyond 100 rows tickets disappear. | `tickets/page.tsx` forwards only status+limit; `listQuerySchema` has q/cursor/sort; backend lacks extra filters | Dashboard suggests a searchable queue; users cannot find by Ticket ID/CRM/report/engineer/date. | MP-09, WF-05 | AUD-05 |
| MB-08 | Ticket detail offers Approve/Return/Reject; a reject can be submitted with no note; return note enforced only in UI/action; no assignment/outcome/readiness control visible though backend supports some. | `TicketDecisionForm.tsx`, `tickets/[id]/actions.ts`, `TicketDecision.comment` optional; no assignment route | Audit trail can lack rationale; operators assume lifecycle is complete when field-only. | MP-07/09, WF-06/07 | AUD-06, AUD-07 |
| MB-09 | Material movement screen lets approver approve/reject but gives no override fields; when stock would go negative it dead-ends on `NEGATIVE_STOCK_BLOCKED` with no explained path. | `MaterialDecisionForm.tsx` vs backend `allow_negative`/`override_reason` | Valid audited override impossible from dashboard; error looks like a system fault. | MP-08, WF-08 | AUD-08 |
| MB-10 | Approvals inbox requires a reason to reject in the UI, but the API accepts rejection with no reason; approval rules/delegations exist only in API. | `approvals/actions.ts` checks `rejected && !reason`; backend schema optional; no rules/delegations page | Policy exists in one layer only; admins cannot configure chain. | MP-07, WF-11/12 | AUD-12 |
| MB-11 | Commercial register advertises "quotations, customer POs and conversion across your scope" but there is no quote/PO/release creation, detail, issue, accept, PDF or send workflow; only register/inbox/export. | `commercial/page.tsx` copy + row links; backend has full routes | Users expect a commercial workspace; it is read-only slice. | MP-09, WF-10/11 | AUD-11 |
| MB-12 | Reports/Exports label "Visits and material usage" with CSV/JSON exports; no totals; other report families absent; service caller sees all rows. | `reports/page.tsx`, `reports.py`, `exports.py`, `report_scope` | "Export" looks like finance/management pack; scope is misleading. | MP-10, WF-13 | AUD-13 |
| MB-13 | Service Report panel shows number/PDF/amend but no customer signature, replacement photos or missing-evidence state expected by DB-20. | `ServiceReportOut` contract; ticket detail panel | "Report complete" appearance without DB-20 evidence fields. | MP-11, WF-14 | AUD-14 |
| MB-14 | Centres pages are read-only with no correction/contact-verification action; queue can approve change requests fields users cannot raise in dashboard. | `centres/[id]/page.tsx`, `centres.py` has change-request/contact endpoints | Master-data correction loop half-wired. | MP-12, WF-15 | AUD-15 |
| MB-15 | Session cookie and policy claim 8h/30m idle; idle is never enforced; there is no audit viewer to inspect decisions. | `session-policy.ts` constant unused; no middleware; no `/audit` | Security/compliance claims exceed implementation. | MP-13/14, WF-17 | AUD-17 |
| MB-16 | Equipment review queue exists and models can be edited; equipment list/history/contract view and model create are missing though APIs exist. Admin config read-only with no import/notification/audit/catalogue/billing. | route inventory vs `masters.py`; `admin/config` read-only | Partial admin surface suggests full master-data capability. | MP-14, WF-16/18 | AUD-16, AUD-18 |

---

## 4. Rectified target workflows (`WF-01`–`WF-18`)

Each workflow states actor, entry, target behaviour and mandatory controls. Backend availability is labelled **READY** (API exists), **PARTIAL** (some endpoints/filters missing), **NEEDED** (must be built), or **DECISION** (blocked on business choice).

### WF-01 — Scoped dashboard reads under BFF identity (AUD-01) — *backend NEEDED across read routes; policy mandatory*
- **Actors:** every dashboard role.
- **Target:** Dashboard BFF forwards the actor identity (workload JWT + actor/user token or equivalent). Every read route resolves the actor from trusted identity and applies the same scope as a user JWT: `field_visitor`/engineer own records; `reporting_manager` team + assigned-manager tickets; `inventory_user` inventory/order scope; `master_data_admin` master-data/centre scope; `system_admin` allowed admin/all per role matrix. Service context may bypass scope only for non-interactive system jobs with no dashboard actor.
- **Controls:** server-side on each list/detail/report route; cross-team negative tests; no reliance on page `requireRole`.
- **Acceptance:** RM cannot fetch another team's ticket by ID; inventory_user cannot read all tickets/centres via BFF; reports return scoped rows; audit logs identify real actor.

### WF-02 — Hardened binary proxies (AUD-02) — *dashboard + backend READY*
- **Actors:** all roles with record access.
- **Target:** `/api/attachments/[id]`, `/api/service-reports/[ticketId]/{pdf,signed-copy}`, `/api/materials/[id]/image`, `/api/exports/[kind]`, `/api/commercial/finance-export` enforce role + record scope, forward actor, return `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`, validate UUID/kind, and preserve upstream 403/404 without leaking existence.
- **Acceptance:** direct URL with wrong role/other team returns 403/404; unauthenticated redirects/401; headers present on all files; e2e test cross-user.

### WF-03 — Role-truthful navigation and order-links (AUD-03, AUD-04) — *dashboard READY*
- **Target:** `NavLinks` filters every link by the same role constant as its page. Commercial register row ticket link renders only if the user can open `/tickets/[id]`; otherwise row shows ticket code read-only. No role sees a link that ends in `/no-access`. `field_visitor`/`website_admin` see only what their roles permit (or a clear no-operations-role landing).
- **Acceptance:** per-role nav snapshot tests for all six roles; no dead links in smoke/e2e.

### WF-04 — Align role gates with backend policy (AUD-04, AUD-09) — *DECISION DEC-03 then dashboard READY*
- **Target:** Decide whether `inventory_user` maintains material master (recommended per BRD DB-15/R1.2 and backend `require_inventory_or_service`): if yes, `/admin/materials` (or `/inventory/materials`) accepts `INVENTORY_ROLES`; master_data_admin also. Confirm ticket view for `master_data_admin` (recommended: allow read-only ticket view if commercial register links there, or remove ticket role from register expectations) and document in BRD role matrix addendum.
- **Acceptance:** role matrix tests per role × route; backend and dashboard constants reviewed together.

### WF-05 — Ticket queue search/filter/pagination (DB-10; AUD-05) — *backend PARTIAL + dashboard READY*
- **Target:** Forward `q`/filters and `cursor`; backend supports search by Ticket ID/code, CRM ID, Service Report No., centre/hospital, city/district, engineer, service type, status, job status/outcome, date range and cursor beyond 100 (limit ≤200). UI keeps filters in preserved query strings.
- **Acceptance:** >100 tickets paginate; each filter returns expected subset; no dropped query params in links.

### WF-06 — Ticket lifecycle operations (DB-11/12/13/21; AUD-06) — *backend PARTIAL/NEEDED*
- **Target:** Ticket detail gains: assignment/reassignment to engineer with mandatory reason + history + notification (needs new backend endpoint + notification T13 or in-app queue), completion outcome/reason/follow-up editing (backend `POST /complete` READY), status transitions surfaced with legal-move rules, completion-readiness panel (job status, service report state, evidence/photos, material approval, manager approval, customer verification). Field-app remains primary capture; dashboard provides oversight/correction within role scope.
- **Acceptance:** assign/reassign writes history and notifies; illegal status moves rejected; completion readiness reflects real states; cross-team access denied.

### WF-07 — Decision rationale enforcement (AUD-07) — *backend READY (validation change) + dashboard*
- **Target:** Server-side require non-blank comment/reason for ticket `return`/`reject`, material movement `reject`, commercial approval `rejected`, service-report amend reason (already action-side), while approval/approve stays optional-comment. Align dashboard messages to backend codes.
- **Acceptance:** API direct calls with blank reason return 422/400 code; dashboard shows inline error; audit row stores reason.

### WF-08 — Material master price + negative-stock override UI (DB-14/15; AUD-08/09) — *backend READY*
- **Target:** Material create/edit form includes sale price (`unit_price_minor`, rupee entry converted to paise), validation aligned to backend schema; displays price to authorised roles only. Movement decision form shows override controls only for override-authorised roles/txns that need them: `allow_negative` checkbox + required `override_reason`; informative error explaining blocked stock and override path; audit stores reason/actor.
- **Acceptance:** price round-trips INR/paise correctly with GST; negative projected stock blocked without override; authorised override succeeds with reason and audit; non-authorised cannot override.

### WF-09 — Inventory availability/overview completeness (DB-16; AUD-10) — *backend PARTIAL + dashboard READY*
- **Target:** Dedicated/prominent availability view by location (including `new_for_replacement`/`used_collected` views), paginated balances or summary totals, minimum-level alerts, stock value, consumption/returns/damage/adjustment views from ledger filters, location create/edit with searchable user/warehouse pickers instead of raw UUID entry; opening-stock/adjustment entry exposed if backend routes support role/audit.
- **Acceptance:** all location/type filters work with pagination; balances beyond first page reachable; alerts show low stock; location linking by name works.

### WF-10 — Quotation workspace (DB-17; AUD-11) — *backend READY; UI build*
- **Target:** From a ticket/centre or `/quotes`: create draft quotation, edit lines, see line-level GST/totals, issue, amend (new revision), accept/reject, download PDF, send via outbox; status transitions per backend; permissioned by role matrix/finance decision (`DEC-01`).
- **Acceptance:** end-to-end quote on a ticket with GST totals; PDF download via authenticated proxy; amended quote creates new revision; wrong role denied; audit trail recorded.

### WF-11 — Customer PO, delivery status and parts release (DB-18/19; AUD-11/12) — *backend READY; UI build*
- **Target:** Capture PO number/date/value/GSTIN/PAN/document/terms, approve PO, view delivery status, approve parts release and reverse release where permitted; register rows link to quote/PO detail (not only ticket); register filters by ticket/centre/engineer/CRM/date/value/status/conversion with cursor.
- **Acceptance:** PO approval gates release per rule; objectionable transitions denied; register filters all functional; CSV/finance handoff reflects released docs.

### WF-12 — Approval rules and delegations admin (DB-17/18; AUD-12) — *backend READY; UI + DEC-01*
- **Target:** Admin UI to list/create/update approval rules (approver role, thresholds/conditions per backend schema) and create/list delegations; inbox shows chain/step and decided-by/on-behalf-of; finance/commercial approval separation per `DEC-01`. Reject reason server-enforced (WF-07).
- **Acceptance:** rule created governs a test quote/PO chain; delegation allows temporary approval with on-behalf audit; no system_admin-only lockout if ops role owns config per decision.

### WF-13 — Reports completion (DB-23; AUD-13) — *backend NEEDED for new report types*
- **Target:** Role-scoped visit/material reports with on-screen totals and CSV/JSON export (existing), then backend-driven ticket, quotation/PO, service-report and engineer reports with filters and PDF/Excel only when backend endpoints exist. No global scope via BFF (WF-01). State clearly which tab/report exists; no false export for absent types.
- **Acceptance:** each report type returns scoped rows/counts; export matches on-screen; totals match; service caller cannot widen scope.

### WF-14 — Service report evidence completeness (DB-20/21; AUD-14) — *backend contract NEEDED/changed; DEC-02*
- **Target:** Define with PO whether DB-20 requires customer signatures, replacement photos and missing-evidence state in `ServiceReportOut`; if yes, add backend fields + UI display (and completion gating per BRD/defect #12); surface versions list; signed-copy and PDF download behind WF-02 authorisation.
- **Acceptance:** report shows signature state/replacement photos/missing evidence per `DEC-02`; amendment produces version visible in UI; signed copy upload/download authorised; missing evidence blocks completion where BRD requires.

### WF-15 — Centre correction loop (DB-07; AUD-15) — *backend READY; UI build*
- **Target:** From `/centres/[id]`, authorised role submits a change request (current vs proposed fields, mandatory validation), views history/version and contact verification status, triggers verification where permitted; change requests flow to `/queue` and appear with current-vs-proposed diff. Gate roles aligned between page and backend route.
- **Acceptance:** correction round-trip creates change request visible in queue; version history preserved; contact verification visible; unauthorised role denied.

### WF-16 — Equipment & model management (DB-08/09; AUD-16) — *backend READY*
- **Target:** Model create UI (`POST /v1/models`) with product code/brand/family/public description/publication flag; equipment list/search by centre, serial, CRM ID, model with detail + service history + contract status/software version via existing APIs; review queue retained for unknown models. Role gates per BRD (`master_data_admin`/`system_admin`).
- **Acceptance:** create model appears in review/equipment flows; equipment history loads for authorised scopes (defect #14 regression check); unauthorised denied.

### WF-17 — Session enforcement + audit viewer (DB-01/02/24; AUD-17) — *dashboard + backend NEEDED*
- **Target:** Enforce 30-minute idle timeout (last-activity tracking/sliding cookie refresh with absolute 8h cap; reject expired/revoked session with redirect to login) and document/verify CSRF approach for server actions. Provide `/audit` search/export backed by a new audit read API (actor/time/action/entity/before-after/reason/request id) for authorised roles; add tests.
- **Acceptance:** idle session expires at 30m and cannot access pages; active session refresh works up to 8h; audit rows filterable/exportable; revoked/suspended user rejected.

### WF-18 — Admin lifecycle, config, and roadmap labelling (DB-25/26/27/28/29; AUD-18) — *mixed READY/NEEDED/DECISION*
- **Target:** Users admin edits allowed fields (phone/email/employee_code per backend allow-list), password reset/revoke (backend needed), last sign-in display, search (`q`) + pagination; role-elevation guard verified; teams search; configuration surface states T14 Option B (read-only env) or adds audited runtime edit if business approves (`DEC-04`); import/catalogue/notifications/billing shown as roadmap/decision, with backend work scheduled per T11/T12/T13 and new tasks (do not fake UI). `/notifications` initially can surface commercial outbox report only if labelled.
- **Acceptance:** user lifecycle operations audited; no self-escalation; read-only config clearly labelled; roadmap items absent from menu until delivered.

---

## 5. Decisions needed (`DEC-01`–`DEC-06`)

| ID | Decision | Options / recommendation | Owner | Affected |
|---|---|---|---|---|
| DEC-01 | Finance/commercial role separation | A) Add finance role (and commercial sales role) to `RoleCode` with own gates for quote/PO/release/finance export; B) keep `APPROVER_ROLES` overloaded. **Recommend A** for least privilege (MP-05); requires role enum/seed/matrix update. | Product + Security | WF-10/11/12, DB-17/18/19 |
| DEC-02 | Service report evidence scope | A) Implement DB-20 fully (signatures, replacement photos, missing-evidence) in `ServiceReportOut` + template + completion gates; B) formally defer specific fields via BRD addendum with compensating control. **Recommend A for R1.1 UAT** where customer signature is required by defect #12. | Product + Field Ops | WF-14, DB-20/21 |
| DEC-03 | Material master ownership | A) `inventory_user` + `master_data_admin` maintain material master (align backend + BRD DB-15); B) restrict to master_data_admin and remove backend inventory_user write? **Recommend A** matching existing backend gate. Also decide whether `master_data_admin` can read tickets (needed for commercial register links) or register links should target a commercial detail page instead. | Product | WF-03/04/08 |
| DEC-04 | Configuration editability | Keep T14 Option B (read-only env, redeploy to change) or build audited runtime edits for allow-listed settings. **Recommend keep B for now** with clear UI label; schedule broader DB-26 config in R2. | Product + Ops | WF-18, DB-26 |
| DEC-05 | Assignment & notifications | Approve backend assignment endpoint + reason/history, and sequence push/in-app delivery with T13 (FCM credentials). Without T13, assignment still records history and dashboard/in-app visibility. | Product + Engineering | WF-06, DB-12 |
| DEC-06 | Roadmap sequencing for R2/R3 modules | Confirm backlog order for audit viewer (DB-24), import (DB-27, R1.2), notifications (DB-29), catalogue (DB-28 R3), billing (DB-30 decision). **Recommend:** security blockers (WF-01/02/07/17) first → complete backend-ready high-value workflows (WF-03/04/05/08/10/11/15/16) → reports/audit/admin (WF-13/14/18) → R3. | Steering/PO | All |

---

## 6. Acceptance / UAT updates (extends BRD §7)

All BRD UAT steps remain; add these mandatory cases. Every item is testable with role, record, and negative path.

### 6.1 Cross-role / scope UAT (release blocker)
1. **UAT-S1:** For each role (`field_visitor`, `inventory_user`, `reporting_manager`, `master_data_admin`, `website_admin`, `system_admin`), open every menu item shown. Every shown page renders or an explicit role-appropriate landing; no shown link leads to `/no-access` (MP-04).
2. **UAT-S2:** `reporting_manager` (team A) requests ticket/attachment/service-report of team B by direct ID and via UI: denied 403/404; list omits it. Repeat with dashboard BFF in both `workload_identity` and `service_key` (pilot) modes (AUD-01/02; MP-01/02/03).
3. **UAT-S3:** `inventory_user` cannot see non-inventory modules beyond permitted centres; if DEC-03=A, can maintain materials and price; if B, API also denies writes. `master_data_admin` clicking commercial register row reaches a permitted destination (not `/no-access`).
4. **UAT-S4:** Download proxies (`/api/attachments/{id}`, `/api/service-reports/{ticketId}/pdf`, `/signed-copy`, `/api/materials/{id}/image`, `/api/exports/{kind}`, `/api/commercial/finance-export`) with wrong role/other-team ID/expired session: denied; responses include `private, no-store`, `nosniff`.
5. **UAT-S5:** Suspended/deactivated user session is rejected on next request; idle for >30 min requires re-login; active session cannot exceed 8h absolute; logout clears session (MP-13, WF-17).

### 6.2 Decision/audit rationale UAT
6. **UAT-D1:** Direct API attempts to (a) return centre request blank, (b) return/reject ticket blank, (c) reject material movement blank, (d) reject commercial approval blank, (e) amend service report blank: all rejected server-side with clear validation error; dashboard shows same; audit rows carry reason (MP-07).
7. **UAT-D2:** Material movement causing negative projected stock: blocked without override; override with reason by authorised role (inventory_user/system_admin) succeeds, applies balance, writes audit; non-authorised override denied (MP-08).

### 6.3 Workflow completeness UAT (by DB)
8. **UAT-DB10:** Ticket queue with >100 rows paginates; search by Ticket ID/CRM/Service Report No./hospital/city/engineer/type/status/job status/date returns correct rows; filters survive pagination.
9. **UAT-DB12/13/21:** Assign and reassign tickets with mandatory reason; history shows both engineers and reasons; job status/outcome/reason/follow-up shown; completion readiness panel reflects report/photos/material approval/manager approval/customer verification state; illegal transitions blocked.
10. **UAT-DB15/16:** Create/edit material with sale price + GST/HSN/barcode/image/min level/location; price visible only to authorised roles; availability views/filters incl. new/used views, min-level alert, stock value, paginated balances. Note ru/store UAT for R1.2.
11. **UAT-DB17/18/19:** Quote from ticket with line GST/totals → issue → PDF → send; accept/reject/amend; PO capture and approve; release/reverse; register filter by all fields and navigate to quote/PO detail.
12. **UAT-DB20:** Service report shows required evidence per DEC-02, version history, signed copy; amend requires reason; regenerate produces new PDF version.
13. **UAT-DB07:** Centre change request round-trip (current vs proposed) reaches queue and shows diff/version; contact verification visible; role gates hold.
14. **UAT-DB08/09:** Create model with publication fields; equipment list/detail/history/contract/software by centre/serial/CRM/model; review queue approval reflected.
15. **UAT-DB23:** Each available report tab exports CSV/JSON matching on-screen rows/totals; service caller cannot see global scope; absent report types not offered.
16. **UAT-DB24/25/26/27:** Audit search/export works for authorised admin; user lifecycle (edit allowed fields, reset/suspend, last sign-in) audited; config read-only labelled or audited if DEC-04 changes; import/catalogue/notifications/billing only visible if delivered or marked roadmap.

### 6.4 Non-functional
17. **UAT-N1:** Error states surface backend error codes distinctly and never show success before commit; idempotent retries on create/decision/upload do not duplicate ledger/audit rows (existing idempotency tests extended to new UI actions).
18. **UAT-N2:** Accessibility (axe) passes for modified pages and forms; mobile/responsive table overflow for new register/report views.

---

## 7. Traceability addendum summary

| Workflow | Audit findings | DB | FR | T / defects | Decision |
|---|---|---|---|---|---|
| WF-01 | AUD-01 | DB-01/02 | FR-037/038 | — | — |
| WF-02 | AUD-02 | DB-04/11/20 | FR-037 | DISC-032/T-03 | — |
| WF-03 | AUD-03/04 | DB-02 | FR-037 | — | — |
| WF-04 | AUD-04/09 | DB-02/15 | FR-037/051 | — | DEC-03 |
| WF-05 | AUD-05 | DB-10 | FR-022/030/049 | — | — |
| WF-06 | AUD-06 | DB-11/12/13/21 | FR-027/039/047/064 | T13 NOT STARTED | DEC-05 |
| WF-07 | AUD-07 | DB-11/14/17/20 | FR-010/024/058 | — | — |
| WF-08 | AUD-08/09 | DB-14/15 | FR-023/024/051/052 | defect #3/#13 fixed | DEC-03 |
| WF-09 | AUD-10 | DB-16 | FR-050/054 | defect #32 check | — |
| WF-10 | AUD-11 | DB-17 | FR-055/058/060 | — | DEC-01 |
| WF-11 | AUD-11/12 | DB-18/19 | FR-056/057/059 | — | DEC-01 |
| WF-12 | AUD-12 | DB-17/18 | FR-058/059 | — | DEC-01 |
| WF-13 | AUD-13 | DB-23 | FR-030/035 | T8/T9 DONE | — |
| WF-14 | AUD-14 | DB-20/21 | FR-062/063/064 | defect #12 | DEC-02 |
| WF-15 | AUD-15 | DB-06/07 | FR-010/011/012/040 | — | — |
| WF-16 | AUD-16 | DB-08/09 | FR-013/016/026 | T1/T3/T6 DONE | — |
| WF-17 | AUD-17 | DB-01/02/24 | FR-033/037/065 | delta 25/27 | — |
| WF-18 | AUD-18 | DB-25/26/27/28/29/30 | FR-031/032/036/038/061/068 | T11/T12/T13 NOT STARTED | DEC-04/06 |

---

## 8. Release recommendation (PO position)

- **Do not declare dashboard functional/R1.1-complete** while AUD-01, AUD-02, AUD-07, AUD-17 (idle timeout) remain: they are security/data-integrity blockers even though pages render.
- **Release-blocking fixes (before any pilot expansion):** WF-01, WF-02, WF-03, WF-07, WF-17 session enforcement.
- **High-value scope completion where backend is ready:** WF-04, WF-05, WF-08, WF-10, WF-11, WF-15, WF-16.
- **Backend/decision dependent:** WF-06 (assignment), WF-12 (rules/delegations + role decision), WF-13 (new report types), WF-14 (DEC-02), WF-18 (lifecycle/config/roadmap).
- **Roadmap/decision (R3):** catalogue DB-28/T11–T12, billing DB-30, push notifications DB-29/T13, import DB-27 once resourced, audit DB-24 via WF-17.

No application code was changed by this addendum; implementation follows change control using the existing defect/task registers and `CLAUDE.md` working guide.
