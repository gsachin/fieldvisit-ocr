---
name: security-rbac-identity
description: Use when auditing or changing role sets, route guards, session cookie policy, BFF identity/service key/workload tokens, actor resolution, record-level scope, attachment/export authorisation and threat-model controls in Anita Field Service.
---

# Security, RBAC & Identity

Use this before changing any role gate, auth dependency, BFF identity, session policy or binary proxy. Sources: `backend/app/api/deps.py`, `backend/app/security/workload.py`, `backend/app/api/v1/auth.py`, `dashboard/infrastructure/{auth.ts,api.ts,oidc.ts,session-policy.ts}`, `docs/build-brds/delta/25_Dashboard_Session_BFF_Spec_v1.0.md`, `27_Threat_Model_v1.0.md`, `06_Production_Readiness_Control_Book_v1.0.md`.

## 1. Role sets (must stay aligned)

Dashboard `dashboard/infrastructure/auth.ts`:
- `APPROVER_ROLES` = reporting_manager, master_data_admin, system_admin → `/queue`, `/queue/[id]`, `/commercial*`
- `TICKET_APPROVER_ROLES` = reporting_manager, system_admin → `/tickets`, `/tickets/[id]`, service report actions
- `INVENTORY_ROLES` = inventory_user, master_data_admin, system_admin → `/inventory*`
- `MASTER_DATA_ROLES` = `MODEL_REVIEW_ROLES` = master_data_admin, system_admin → `/admin/{materials,models,service-types}`, `/equipment/review`
- `SYSTEM_ADMIN_ROLES` = system_admin → `/admin/{users,teams,config}`
- `REPORT_VIEW_ROLES` = reporting_manager, master_data_admin, system_admin, inventory_user → `/reports`, `/api/exports/[kind]`
- `INTERNAL_ROLES` = all approver/ticket roles + inventory_user, website_admin → `/centres`, `/centres/[id]`, `/submissions/[id]`

Backend `backend/app/api/deps.py` equivalents:
- `require_approver_or_service` (`APPROVER_ROLES`)
- `require_inventory_or_service` (`INVENTORY_ROLES`)
- `require_master_data_or_service` (`MASTER_DATA_ROLES`; `require_model_reviewer_or_service` alias)
- `require_system_admin_or_service` (`system_admin`)
- Ticket routes use `TICKET_APPROVER_ROLES` inline / service bypass.
- `require_client`: accepts service key when `service_key_auth_enabled`, a user JWT, or a verified workload JWT.

Known mismatch: `/admin/materials` gate excludes `inventory_user` whereas backend material mutations use `require_inventory_or_service`. `NavLinks.tsx` renders base links `/queue`, `/tickets`, `/commercial`, `/inventory`, `/centres` for every authenticated role (dead links for field_visitor/website_admin/inventory_user; not a security control).

## 2. BFF identity & actor model

- `dashboard/infrastructure/api.ts`: `BFF_IDENTITY_MODE` defaults to `service_key` (`X-Service-Key` + `X-Actor-Phone`). `workload_identity` sends 5-min HS256 workload JWT or OIDC client-credentials token as `Authorization`, plus `X-Actor-Id`; in OIDC mode forwards `X-User-Token` from `IDP_TOKEN_COOKIE` when present.
- `backend/app/security/workload.py` verifies workload tokens (check implementation for key/issuer/audience/TTL).
- `deps.resolve_actor(request, db, phone=None)`: user JWT path validates body/header phone/actor agreement and active status; workload path resolves `X-User-Token`/`X-Actor-Id`/`X-Actor-Phone`.
- **Critical consequence (audit AUD-01/AUD-02)**: workload/service callers are `ClientAuth(kind="service")`. Read handlers that short-circuit on `auth.kind == "service"` (ticket `_ensure_view`/list, commercial `_ensure_view`/register, change-request list/detail, centre/service material lists, reports/exports `report_scope`, attachment access) return unscoped/global data when reached through the dashboard BFF. Page `requireRole` is not a record-scope control.
- Fix direction: resolve actor on every read from forwarded actor headers (or stop treating workload tokens as service), and enforce per-record relationship checks (own/team/assigned manager; centre/address scoping for field roles).

## 3. Session/CSRF/threat controls

- `auth.ts`: `anita_session` HTTP-only JWT verified with `jose.jwtVerify` against `DASHBOARD_SESSION_SECRET ?? JWT_SECRET`, issuer `JWT_ISSUER ?? "anita-field-service"` or `DASHBOARD_SESSION_ISSUER ?? "anita-dashboard"`. `requireSession()` redirects `/login`; `requireRole()` redirects `/no-access`.
- `session-policy.ts`: `SESSION_ABSOLUTE_SECONDS = 8h`, `SESSION_IDLE_SECONDS = 30m`; **idle timeout is defined but not enforced anywhere**; no `middleware.ts`/`proxy.ts`; check `session-policy.test.ts` scope.
- Login flow `app/login/actions.ts` + `app/auth/callback/route.ts` (OIDC PKCE/state/nonce; token stored in `IDP_TOKEN_COOKIE`). Verify cookie flags (secure/httpOnly/sameSite) in code before claims.
- CSRF: state-changing server actions rely on Next action semantics + same-site cookies; verify threat model expectations. There is no explicit CSRF token in current code.
- Binary proxies:
  - `/api/attachments/[id]`, `/api/service-reports/[ticketId]/{pdf,signed-copy}`: check only `getSession()`; `fetchAttachmentContent`/`fetchServiceReportFile` omit actor forwarding → backend service context bypasses record scope (DISC-032 / T-03 / AUD-02).
  - `/api/materials/[id]/image`: checks session, forwards phone, sets private/no-store/nosniff/ETag.
  - `/api/exports/[kind]`: checks `REPORT_VIEW_ROLES`, allow-lists 11 filters, forces csv/json, private/no-store/nosniff.
  - `/api/commercial/finance-export`: checks `APPROVER_ROLES`, allow-lists from/to/format, private/no-store/nosniff.
- Production guard: `bff_identity_mode=service_key` refused by production settings guard (see delta 31 Secrets/KMS); pilot may still use it.

## 4. Audit/RBAC checklist

1. Enumerate every dashboard page gate and every server action `requireRole`; diff against backend deps and BRD role matrix §2.3.
2. For every `apiGet`/server action, check whether the backend handler calls `resolve_actor` or checks `auth.kind == "service"`. Flag any read that is not actor-scoped.
3. Check every proxy route's auth, role gate, actor forwarding, cache headers (`private, no-store`, `nosniff`) and response status mapping.
4. Check role constants for missing roles (`RoleCode` has 6 roles; no finance role; `website_admin` exists only in INTERNAL_ROLES; check `UserRole` enum in backend).
5. Check negative paths: direct URL as wrong role, suspended/disabled user, expired token (absolute), idle session, cross-team ticket, other engineer's submission/attachment.
6. Check audit logging coverage: who performed action (`actor_user_id`), request id, before/after. `/audit` UI and audit read API are missing (DB-24).
7. Do not file duplicates of defect register #9/#36/#38/DISC-032/T-03; verify whether each is fixed in current code before restating. See `23-defect-register.md` §6–§8.

## 5. Checks

Backend from `backend/`: `pytest -q tests/test_auth.py tests/test_identity.py tests/test_mobile_auth.py tests/test_workload_identity.py tests/test_admin.py tests/test_secret_config.py tests/test_secret_redaction.py tests/test_exports.py`.

Dashboard from `dashboard/`: `npm run typecheck`, `npm run lint`, `npm run test` (includes `infrastructure/oidc.test.ts` and `session-policy.test.ts`), `npm run build`.

Root: `python3 scripts/check_pii.py --all`, `python3 scripts/check_architecture_boundaries.py --strict-modules`.
