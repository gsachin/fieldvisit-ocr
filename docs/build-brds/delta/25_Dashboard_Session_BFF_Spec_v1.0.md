---
title: "Dashboard Session and BFF Specification"
subtitle: "Anita Field Service Platform — cookie session, CSRF, workload identity and attachment proxy"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Dashboard session and backend-for-frontend production specification"
keywords: "dashboard, session, BFF, workload identity, CSRF, cookie, security"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-25-DSB |
| Document version | 1.0 |
| Status | **Spec and baseline implemented — IdP/token exchange/revocation pending** |
| Date | 26 November 2026 |
| Owner | Frontend lead / Security |
| Scope | Dashboard cookie session, BFF identity, CSRF, attachment proxy and revocation |
| Artifacts | `infrastructure/session-policy.ts`, `infrastructure/auth.ts`, `infrastructure/api.ts`, attachment route |
| Related | [Dashboard Layer Boundaries](24_Dashboard_Layer_Boundaries_v1.0.md), [WIP Tracker](07_Delivery_WIP_Tracker_v1.0.md) |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | Business Analysis / Product Owner | Cookie policy helper, BFF identity mode, attachment headers and session spec |

---

# 1. Outcome

P0-12 is specified and partly implemented:

- session cookie policy is centralised in `infrastructure/session-policy.ts`;
- login uses the helper, caps `maxAge` at the 8-hour absolute limit, and keeps `HttpOnly`, `SameSite=Lax`, `Secure` in production and `Path=/`;
- the BFF has an explicit `BFF_IDENTITY_MODE` switch:
  - `service_key` — current dev/pilot fallback;
  - `workload_identity` — sends a short-lived workload token and opaque `X-Actor-Id`, never a static key;
- attachment proxy responses are `private, no-store` with `nosniff`;
- the remaining IdP, token exchange, CSRF-token, idle-timeout and revocation work is named, not hidden.

**Build:** Next.js production build passes.  
**Boundary check:** 40 TypeScript files, 0 new violations, 35 baseline exceptions.

---

# 2. Session policy

| Control | Current implementation | Target |
|---|---|---|
| Cookie name | `SESSION_COOKIE`, default `anita_session` | Env-defined |
| HttpOnly | Yes | Yes |
| SameSite | `Lax` | Lax or Strict if flows permit |
| Secure | `NODE_ENV=production` | Always in production |
| Path | `/` | `/` |
| Absolute lifetime | 8 hours, capped from `expires_in` | 8 hours |
| Idle timeout | **Not enforced** | 30 minutes |
| Refresh | Backend JWT only | Refresh rotation / token exchange |
| Revocation | Cookie delete on logout | Token version/revocation ≤60 s |
| Role change | New login | Invalidate existing session |

The login action uses `sessionCookieOptions()` so cookie flags and the absolute cap cannot drift between routes.

**Idle timeout** requires a server-side last-seen check or a second `anita_seen` cookie. It is deliberately not faked with a shorter JWT expiry, which would log out active users.

---

# 3. BFF identity

## 3.1 Current dev/pilot mode

```text
BFF_IDENTITY_MODE=service_key
SERVICE_API_KEY=<pilot key>
X-Service-Key: <pilot key>
X-Actor-Phone: <signed-in user phone>
```

This is a pilot fallback. The static key is shared and the actor claim is a phone number, so it is not the production target.

## 3.2 Target workload identity

```text
BFF_IDENTITY_MODE=workload_identity
WORKLOAD_IDENTITY_TOKEN=<short-lived exchanged token>
Authorization: Bearer <token>
X-Actor-Id: <opaque actor id>
```

- The BFF authenticates to the gateway with its workload identity (mTLS/SPIFFE in the platform).
- The token is short-lived and audience-scoped; it is never sent to the browser.
- The actor is an opaque ID, not a phone number.
- The backend must accept the workload token and `X-Actor-Id`; that is IAM-02/GW-04 work.
- Production must not use `service_key`; the release gate records the identity mode and rejects the static key.

The mode switch is implemented; the actual IdP/token exchange is pending.

---

# 4. CSRF and origin policy

- Next.js server actions perform an Origin/Host check. The app relies on that for the current form actions.
- The target adds an explicit `ALLOWED_ORIGINS` allow-list and, for any non-server-action mutation route, an anti-CSRF token (double-submit or synchroniser token).
- `returnTo` is internal-only; no open redirect.
- Cookies are `SameSite=Lax`; a stricter `Strict` is acceptable if login redirects still work.
- GET routes must not mutate state.

**Current gap:** no explicit `ALLOWED_ORIGINS` helper or anti-CSRF token for future API routes. Tracked as a P0-12 follow-up.

---

# 5. Attachment proxy

The route:

1. reads the session cookie and rejects unauthenticated requests;
2. proxies the upstream attachment;
3. returns `private, no-store` and `X-Content-Type-Options: nosniff`;
4. never exposes the object-storage URL or service key to the browser.

**Remaining:** per-record authorisation. The proxy currently checks only that a session exists; it must check role and that the attachment belongs to a ticket/centre the user may see. That needs an authorization call to the API or an ACL claim. This is a P0-12/R1.1 condition.

---

# 6. Revocation and logout

| Event | Current | Target |
|---|---|---|
| Logout | Delete cookie | Delete cookie + revoke token/version |
| Password change | Not handled | Revoke all sessions |
| Role change/deactivate | New login required | Revoke ≤60 s |
| Stolen cookie | Valid until expiry | Token version check / revocation |

The target is a token version or session record checked by the BFF/gateway. The current stateless JWT cannot be revoked before expiry.

---

# 7. Environment contract

| Variable | Required | Purpose |
|---|---|---|
| `JWT_SECRET` | Yes | Verify dashboard session JWT |
| `JWT_ISSUER` | Yes (default provided) | Token issuer check |
| `SESSION_COOKIE` | Optional | Cookie name |
| `BFF_IDENTITY_MODE` | Yes in production | `workload_identity`; `service_key` only dev/pilot |
| `WORKLOAD_IDENTITY_TOKEN` | When workload mode | Short-lived BFF token |
| `API_BASE_URL` | Yes | Backend origin |
| `SERVICE_API_KEY` | Dev/pilot only | Static fallback; forbidden in production target |
| `ALLOWED_ORIGINS` | Target | CSRF origin allow-list |

---

# 8. What remains

- OIDC/IdP integration and BFF token exchange.
- Backend acceptance of workload identity and opaque actor ID.
- Idle timeout and token version/revocation.
- CSRF token/origin allow-list for non-server-action routes.
- Record-level attachment authorization.
- Admin MFA and quarterly access review.
- Session/role tests in Playwright/Vitest.

---

# 9. Verification

```bash
cd dashboard
npm run build
```

```text
✓ Compiled successfully
✓ Generating static pages (7/7)
```

```bash
python3 scripts/check_architecture_boundaries.py --scope dashboard
```

```text
Dashboard: 40 TypeScript files, 0 new violations, 35 baseline exceptions
PASSED
```

The build confirms the session-policy helper, login action and BFF identity branch compile.

---

# 10. WIP update

| Task | Status | Evidence |
|---|---|---|
| P0-12 Dashboard session and BFF spec | **Done** | This spec + session-policy helper + BFF identity mode + proxy headers |

P0-12 is complete as a spec and baseline. IdP integration, revocation, idle timeout and record-level attachment authorization are named follow-ups.
