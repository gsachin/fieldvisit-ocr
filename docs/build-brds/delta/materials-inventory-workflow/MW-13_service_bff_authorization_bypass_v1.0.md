# MW-13 — Service/BFF authorization bypass across all routes

**Type:** Defect · **Severity:** Critical · **Platform:** Backend auth dependencies + read/mutation routes across all modules; Dashboard BFF identity + binary proxies · **Wave:** 0  
**Decisions:** — (security invariant; mandatory before other role fixes) · **Depends on:** — · **Blocks:** MW-05, MW-06, and every route relying on role/record scope  
**Screen blueprint:** all data screens (scoped results only) (master spec §6) · **Applies:** UX-03, UX-07 (definitions master spec §2)  
**Index:** [00_Index_v1.0.md](00_Index_v1.0.md) · **Master spec:** [01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md](../01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md)

## Issue

**Most serious finding in the pack — split from old MW-05/MW-06.** Backend role dependencies (`require_approver_or_service`, `require_inventory_or_service`, `require_master_data_or_service`, `require_system_admin_or_service`) return immediately when `auth.kind == "service"`. The dashboard BFF defaults to `service_key` identity (`X-Service-Key` + `X-Actor-Phone`) or `workload_identity` (workload JWT + actor headers), so interactive dashboard requests authenticate as **service**. Read routes that branch on `auth.kind == "service"` — tickets, commercial register, centre change requests, reports/exports, file downloads — then receive unrestricted/global scope because most read handlers never call `resolve_actor()`. Result: authenticated dashboard users can read and potentially mutate data outside their role/record scope across **every module**, not just Materials. This is a Critical cross-cutting authorization defect and a security sign-off blocker.

## Platform

Backend:
- `backend/app/api/deps.py` (`require_client` accepts service key/workload token → `ClientAuth(kind="service")`; `require_*_or_service` early-return at ~129–165; `resolve_actor()` used on writes only).
- Read routes/handlers across `backend/app/api/v1/{tickets,commercial,centres,change_requests,reports,exports,submissions,attachments,masters,iam}.py` and file/download endpoints that branch on `auth.kind == "service"` or skip actor scope.
- `resolve_actor`/scope helpers (`identity`, `tickets`, `commercial`, `reports`, `attachments`).

Dashboard:
- `dashboard/infrastructure/api.ts` (`BFF_IDENTITY_MODE` default `service_key`; workload mode sends 5-minute JWT/`X-Actor-Id`/`X-User-Token`; service-key path sends `X-Actor-Phone`).
- BFF proxies: `/api/attachments/[id]`, `/api/materials/[id]/image`, `/api/service-reports/...` check only `getSession()`; attachment/service-report fetchers omit actor forwarding, leaving backend in service context (`fetchAttachmentContent`/`fetchServiceReportFile`).
- `/api/exports/[kind]` checks `REPORT_VIEW_ROLES`; `/api/commercial/finance-export` checks `APPROVER_ROLES`; only exports/finance proxy set private/no-store/nosniff.

## Existing implementation of workflow

- `require_client` accepts valid service key (when enabled), app-user JWT, or verified workload token; verified workload/service callers are represented as `ClientAuth(kind="service")`; actor resolution happens later only for writes through `resolve_actor()` from `X-Actor-Id`/`X-Actor-Phone` or `X-User-Token`.
- `require_*_or_service` dependencies return `auth` immediately when `auth.kind == "service"` — bypassing role membership, user active status and scope checks.
- Workload token verification yields `kind="service"`; BFF `service_key` default sends `X-Actor-Phone` but read handlers often ignore it; `workload_identity` sends actor headers but read handlers must resolve them to enforce scope.
- Audit findings `AUD-01` (global scope for service/workload reads), `AUD-02` (BFF proxies omit actor forwarding/record scope); DISC-032/T-03 tracked file scope bypass.
- Some write routes resolve actor and check roles (`resolve_actor`, override role check in `decide_inventory_transaction` still treats `auth.kind == "service"` as override-authorised), so even mutations can be authorised as service when BFF path reaches them.
- No per-route sender-constraint/scope claim model; BFF service key is a shared secret able to call all routes with headers.

## Expected workflow (resolved security invariant)

1. **Separate transport identity from user authorization:** service/workload identity proves the caller is a trusted first-party client, but **must not** by itself grant user role or global record scope. For every route serving an interactive user, backend resolves the effective actor from `X-Actor-Id`/`X-Actor-Phone` or `X-User-Token` (verified against active DB user), rejects if missing/invalid/inactive (`ACTOR_REQUIRED` 401/403), loads roles from DB on every request, and enforces the same role + record-scope rules as a user JWT.
2. **No implicit service branch in role/scope checks:** replace `require_*_or_service` with actor-aware dependencies (e.g. `require_roles(...)` that resolves actor for service/workload callers and checks roles) used by all routes. Read handlers call scope helpers (`ticket_scope`, centre/commercial/report/attachment scope) using resolved actor; remove `if auth.kind == "service": global` branches. Machine-only endpoints (health, internal workers, auth) use explicit dedicated `require_service_only()` + narrow path allow-list + scoped service token claims (`scope=...`), never the shared dashboard service key with user-impersonation semantics.
3. **BFF identity hardening:** make `workload_identity` the default/required mode for dashboard (short-lived signed workload JWT with audience/issuer + actor headers; service key fallback only for local dev with explicit config warning). BFF server actions/proxies forward actor identity (`X-Actor-Id`/`X-Actor-Phone`/`X-User-Token`) on **every** backend call including attachments, material images, service-report files, exports, finance export, commercial download; store session token server-side only; verify session user active on each request where feasible. Proxies check role + record scope via backend (backend authoritative), not `getSession()` alone; set private/no-store/nosniff on all binary/export responses.
4. **File/export routes:** attachments, material images, service-report PDFs/signed copies, exports and finance downloads resolve actor, pass scope/role checks to backend, enforce record-level authorization (ticket/centre/report RLS-like checks), never trust object id alone; audit download where policy requires; reject service caller without actor.
5. **Mutation safety:** all writes (`POST/PATCH/PUT/DELETE`) resolve actor and roles regardless of identity kind; override-authorised check uses resolved actor roles, never `auth.kind == "service"`; service-only operations require explicit scope claim and are audited as service system actions with actor if supplied.
6. **Inventory of routes:** produce/attach a route-by-route matrix (route, method, intended audience: user/public/service-only, required roles/scopes, record scope) and cover with tests; fix any route discovered using service branch outside allow-list. Security spec 25/27 and `CLAUDE.md` constraints are authoritative.
7. **UI effect:** lists/proxies return only the signed-in user’s permitted data; no new UI screens required, but BFF failures must show clear error state (not empty global list). Pending counts, reports, attachments and inventory views become accurate per role.

## Stories / MVP slice

| Story | Scope | Done when |
|---|---|---|
| **MW-13.1 Actor-aware auth foundation** | New dependency helpers resolve actor for service/workload/user; `ACTOR_REQUIRED`; scope helpers accept actor; unit tests. | Any route using helpers gets same role/scope result for user JWT or BFF/workload. |
| **MW-13.2 Apply to all read routes** | Tickets, commercial register/quotations/PO, centres/change requests, masters, reports, exports, submissions, inventory/pending, audit endpoints. | Service/workload caller without actor denied; with actor sees only scoped rows; no `kind=="service"` global branch except explicit machine allow-list. |
| **MW-13.3 BFF + proxies actor forwarding** | `api.ts` default workload identity; forward actor headers on all fetches; fix attachments/material-image/service-report/exports/finance proxies; cache headers. | No proxy fetches backend without actor; record-level auth tested; session user inactive denied. |
| **MW-13.4 Route matrix + security regression suite** | Route/audience/role/scope inventory; CI tests covering each module × role × identity mode; threat-model sign-off. | Matrix checked in; tests fail on any service-context bypass; security lead sign-off (Wave 0). |

## Missing / deviated items

- `require_*_or_service` early return for `kind="service"` across all modules; read handlers never resolve actor; `kind=="service"` grants global scope in tickets/commercial/change requests/reports/exports/files.
- Dashboard default BFF `service_key` with shared secret; workflow identity sends actor headers but backend ignores them on reads; proxies omit actor forwarding.
- `decide_inventory_transaction` treats service caller as override-authorised.
- No route/audience/scope matrix or security regression tests; no fail-closed actor requirement.
- Prior pack buried this across MW-05/MW-06; now tracked as its own Critical issue with Wave 0 priority.

## Validation steps

1. Route/audience matrix review: every route classified user/scoped, public/auth, or service-only; no user-serving route uses service-only bypass; allow-list reviewed by Security Lead.
2. With user JWT for each role (`field_visitor`, `website_admin`, `reporting_manager`, `inventory_user`, `master_data_admin`, `system_admin`): call tickets list/detail/decisions, commercial register/quotes/PO/releases, centres/change requests, reports/exports, attachments/service-report/PDF/material image downloads, inventory/pending/audit. Record row sets; compare through dashboard BFF/workload identity using same session. **Results must be identical for the same user** (role + record scope).
3. Service/workload call with **no** actor headers to any user-serving route → `401/403 ACTOR_REQUIRED` (fail closed); with invalid/inactive actor → denied; with actor lacking role → 403 same as user JWT.
4. Field engineer via dashboard BFF requests another team’s ticket/centre/attachment/report → 403/404 per existing scope policy (no global data); same for reporting_manager without permission and inventory roles outside scope.
5. BFF default config check: `workload_identity` active in deployed env; service-key mode only local dev with explicit warning; session cookie contains no backend service secret; actor headers forwarded on every BFF fetch (inspect logs/tests).
6. Mutation check: service/workload caller as `master_data_admin` attempts negative override or material PATCH price → actor role enforced (override only `OVERRIDE_ROLES`, price edit only `MASTER_DATA_ADMIN`); service-only allow-listed endpoint still works with scoped service token.
7. Download proxies: attachment, material image, service-report PDF/signed copy, export/finance download → actor forwarded; unauthorised record denied; response headers private/no-store/nosniff; audit where required.
8. Concurrency/idempotency unaffected: existing defect #7/#20 tests pass; audit actor is resolved user, not service.
9. Automated security regression suite covers each module × identity mode; CI gate blocks merge on failure.

## Measurable acceptance & usability test

- Zero routes allow service/workload identity to bypass role or record scope; route matrix 100% classified and tested; security sign-off recorded before Wave 1.
- Same user sees identical scoped data via user JWT and dashboard BFF; no global row-set inflation or missing attachments.
- UI error states clear when actor/session invalid (redirect login/no-access); no silent empty/global fallback.
- Performance overhead of actor resolution (DB role read) acceptable; roles may be cached per request only.

## Migration / rollout

- **Wave 0 blocker.** Implement actor-aware dependencies and route audit; update BFF env/config and proxies; no production rollout until tests and Security Lead sign-off. Local dev compose may keep service key but must send actor headers and pass same tests.
- Existing machine/integration callers of backend APIs must be issued scoped service tokens/allow-listed endpoints; document migration. No silent compatibility mode that keeps global scope.
- Update audit docs/defect register cross-reference: this is the standalone record for `AUD-01`/`AUD-02` (and DISC-032/T-03 file scope) in the Materials pack; avoids duplicate defect filing elsewhere.

## Traceability

Security/Session BFF spec 25, Threat Model 27, `CLAUDE.md` §4; AUD-01, AUD-02; DISC-032/T-03; DB-01/02/03 (identity/role/scope), FR-001/002/003/004; MP-01/MP-02/MP-04; WF-01/WF-02; DEC-02/DEC-07 depend on this.
