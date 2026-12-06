> **Lens:** PO (scope/value) · TPO (acceptance) · Architect + Security (identity design) · **Inputs:** ADR-003/PD-03 (signed, condition), ADR-015 (proposed), `26-oidc-jwks-workload-identity.md` (workload JWKS landed), `backend/app/services/auth.py`, `backend/app/api/deps.py`, dashboard `app/login` + `infrastructure/session-policy.ts`, Android `SettingsRepository`/`ApiClient` · **Engagement:** Brownfield · **Status:** PHASES 0–2 IMPLEMENTED + TESTED — EXTERNAL CUTOVER GATES PENDING (see §10–§12) · **Date:** 2026-12-06

# User OIDC Migration Scope (ADR-003)

## 1. Decision on record

**ADR-003 / PD-03 (signed, condition):** managed OIDC identity provider; RS256/ES256 access tokens; **15-minute access token, 8-hour refresh token**; MFA for administrators; backend stays a resource server. Guardrails: short access lifetime, refresh rotation, revocation on deactivate, no token in logs, admin MFA, break-glass emergency admin process, **BFF token exchange with an opaque actor claim, Android refresh/rotation + 401 policy, no client-supplied actor identity**.

PD-03 condition still to specify (this scope does): *"Specify BFF token exchange, opaque actor claim and Android refresh/revocation; no client-supplied actor identity."*

**Explicitly not this scope:** workload/service identity (landed in `26-oidc-jwks-workload-identity.md`), the Istio gateway (ADR-015, still Proposed/ARB), SPIFFE mesh.

## 2. Current state (evidence, 2026-12-06)

Baseline: `tests/test_auth.py` + `tests/test_workload_identity.py` **17 passed**.

| Area | Today |
|---|---|
| Issuer | Backend is its own issuer: HS256 JWT (`jwt_secret`, iss `anita-field-service`, **8-hour TTL**, payload `sub`=user UUID, `phone`, `name`, `roles`) via `POST /v1/auth/login` (phone+password, argon2, rate-limited 10/min). No refresh tokens, no revocation list — deactivation works because every request re-checks `users.status == ACTIVE` in `user_from_token` |
| Dashboard session | Login proxies credentials to the backend and stores the **backend access token verbatim** as the `anita_session` cookie (8h absolute). Dashboard verifies that cookie with the **same shared `JWT_SECRET`** as the backend (`infrastructure/auth.ts`) — a dashboard compromise can forge backend user tokens. No tokens issued by dashboard itself, but the shared secret is the coupling |
| Android | Phone+password login → single 8h bearer token stored **encrypted at rest** (Keystore-backed `SessionCipher` in DataStore — good). No refresh: `401` interceptor clears the session and forces re-login (painful mid-visit; queued offline actions survive in the sync queue but the user must re-authenticate) |
| Actor trust | `resolve_actor`: user tokens are checked against `X-Actor-Phone/X-Actor-Id` headers when present (mismatch → 403). Service/workload callers **supply the actor by header** (`X-Actor-Phone`/`X-Actor-Id`, or body phone) and the backend trusts it because the caller is authenticated as a workload — precisely the "client-supplied actor identity" ADR-003/PD-03 conditions prohibit as the end state |
| Provisioning | Users are created by ops via service-key-only `POST /v1/users/register` (phone identity, optional employee_code/email, status starts `pending_verification`; `AUTO_ACTIVATE_REGISTRATION=true` pilot convenience activates immediately). Roles live in `user_roles` seeded from `RoleCode`; passwords are local argon2 hashes |
| MFA / recovery | None: single-factor password everywhere, including `system_admin`. No password-reset flow in code (ops resets via DB/CLI seed paths) |

## 3. Gaps vs ADR-003 guardrails

1. **Issuer undesirability:** in-house HS256 issuer shared with the dashboard (symmetric secret in two deployables); no `kid`/rotation story for user tokens; 8h tokens with no refresh means either long-lived credentials or mid-shift re-login.
2. **No MFA** for admins (or anyone); password policy is length-only (≥10).
3. **Client-supplied actor identity** on the workload/service path (header-trusted), and the dashboard forwards the *user's phone* as `X-Actor-Id` — the exact pattern PD-03 conditions call out to replace with token exchange + opaque actor claim.
4. **No refresh/revocation semantics:** logout is client-side only (cookie delete / token discard); a stolen Android token is valid for 8h regardless of password change (password changes don't exist in-product today).
5. **Identity = phone number** as the sole login identifier and linking key — IdP identities are subject/email-based; phone availability as a claim varies by provider.

## 4. Phased scope

### Phase 0 — Backend resource-server mode (buildable now, no IdP tenant needed)

Goal: the backend can verify IdP-issued user tokens and link them to local users, with the in-house issuer untouched by default — the same shape as the workload JWKS landing.

1. **User-token JWKS verification:** new `UserOidcVerifier` beside `auth.py` (reuse the workload JWKS key-fetch/cache machinery by extracting a shared `JwksKeyCache`): RS256/ES256 only, `kid` rotation refetch, issuer/audience from config (`USER_OIDC_ISSUER`, `USER_OIDC_AUDIENCE`, `USER_OIDC_JWKS_URL`, cache seconds), required claims `exp/iat/iss/aud/sub`. **No 15-minute lifetime cap here** — user access-token lifetime is the IdP policy (ADR-003 target 15 min once clients refresh; the verifier must not reject longer pilot tokens during transition). Mode switch `USER_AUTH_MODE=inhouse|oidc` (default `inhouse`): `user_from_token` branches — inhouse path byte-identical to today; oidc path verifies via JWKS and resolves the local user (below). Both modes may run during pilot cutover per-environment, not per-request.
2. **Identity linking:** migration adds `users.external_provider` + `users.external_subject` (unique together, both nullable). Resolution order in oidc mode: `(provider, sub)` → else verified **phone claim** match (normalised; only when the IdP asserts phone as verified) binds the subject to the existing phone-keyed user → else **deny** (`401 SESSION_INVALID`, no auto-provisioning in Phase 0: provisioning stays ops-driven so a rogue IdP-side signup can never mint a local account silently). Subject↔phone conflicts (subject bound to user A, phone claim of user B) deny + audit, never rebind silently.
3. **Roles:** local `user_roles` remain authoritative in Phase 0 (IdP group/role claims ignored except audit-logged count). Claim-based role mapping is a Phase 2 decision (§6) — silently trusting IdP role claims before the mapping is agreed would be a privilege-escalation path.
4. **Actor headers:** in oidc mode, a *user* token rejects mismatched `X-Actor-*` headers exactly as today; header-supplied actor identity remains only on the workload/service path (target state in Phase 2).
5. **Login endpoint:** in oidc mode `POST /v1/auth/login` returns `409 USER_OIDC_REQUIRED` (clients must use the IdP flow) — password auth cannot mint tokens the verifier would reject anyway. `/v1/auth/me` works in both modes (resolves via the same branch).
6. **Production guard (last in validator, preserving error precedence):** `USER_AUTH_MODE=oidc` requires issuer/audience/JWKS URL (HTTPS outside localhost); inhouse mode in production remains allowed **only until Phase 2 cutover** is declared — flipping this guard is the cutover act, not Phase 0.

Tests: generated-RSA JWKS user token accepted end-to-end (`/v1/auth/me`, tickets list as that user), HS256 token rejected in oidc mode, unknown subject denied, phone-claim linking binds once then subject path, subject/phone conflict denied, inactive local user denied even with valid IdP token.

### Phase 1 — Clients (dashboard + Android)

1. **Dashboard:** Authorization Code + PKCE against the IdP (BFF confidential client): login button redirects to IdP; callback exchanges code (client secret server-side), stores IdP access token in the existing httpOnly session cookie, and derives the dashboard session from verified claims (no shared `JWT_SECRET` with the backend anymore — dashboard session signing becomes its own BFF secret or the IdP token itself with JWKS verification via `jose` `createRemoteJWKSet`). Session absolute/idle policy in `session-policy.ts` unchanged. **Token exchange (PD-03 condition):** when calling the backend as workload, the BFF exchanges the user token via the IdP token-exchange grant (RFC 8693) or presents workload JWT **plus** the user token, so backend `resolve_actor` can derive the actor from a verified claim instead of `X-Actor-Id` phone headers. Concrete mechanism (§6 decision) must be specified with the chosen IdP; the backend acceptance criteria are: actor derived from verified claims only, any residual `X-Actor-*` header treated as untrusted hint and cross-checked, mismatch → 403.
2. **Android:** Authorization Code + PKCE (public client, custom-tab/re-direct), access token (15-min) + **rotating refresh token** stored via the existing encrypted `SessionCipher` DataStore path; OkHttp `Authenticator` performs refresh-once on 401 and retries the request (replacing today's clear-session interceptor for refreshable failures; hard failure → clear + login). Queued offline actions keep their current semantics but must not execute against an expired-session assumption — sync resumes after refresh. Token/API logging stays at BASIC-off-in-release levels.
3. **Backend `/v1/auth/me`** remains the identity/sharepoint for both clients (returns local user + roles).

### Phase 2 — Cutover

1. Production guard flips: `USER_AUTH_MODE=oidc` required; in-house password login disabled in prod (`/v1/auth/login` 409 as in Phase 0), `JWT_SECRET` no longer needed by dashboard (rotation/removal), break-glass admin: a documented local emergency account procedure (seeded admin via CLI, audited, MFA-exempt by exception with expiry) per ADR-003 guardrail.
2. Role mapping decision implemented (IdP groups/claims → `RoleCode` sync-on-login vs local-only), admin MFA enforced by IdP policy (evidence: IdP policy export, not code).
3. `X-Actor-*` header trust removed for user tokens entirely; workload path actor derivation via token exchange claim (or documented interim cross-check retained with a dated exception).
4. User migration runbook: pre-link existing users by verified phone/subject list (ops tool/CSV import into `external_subject`), pilot cohort (dashboard first, then Android), rollback = flip `USER_AUTH_MODE=inhouse` (passwords still present until Phase 2 cleanup removes them).

## 5. Data model (proposed, migration 0010)

`users` + `external_provider String(60)`, `external_subject String(255)`, unique `(external_provider, external_subject)` where both non-null (partial unique index; SQLite/PG both support partial indexes — verify in implementation tests). No password-hash changes in Phase 0/1; removing local passwords is a Phase 2 cleanup after cutover evidence.

## 6. Open decisions (owner · needed by)

| # | Decision | Owner | Needed by |
|---|---|---|---|
| 1 | IdP selection (managed provider vs self-hosted Keycloak — ADR-003 Option A vs B), tenant, India-region/DPA posture (ADR-002) | Anita IT / legal | Phase 1 |
| 2 | Claim schema: phone claim availability/trust, email claim, roles/groups claim name + mapping to `RoleCode` | Architect + Security (+ IT) | Phase 0 linking rules, Phase 2 mapping |
| 3 | JIT provisioning: deny-by-default (proposed) vs auto-create on first login | PO + Security | Phase 0 |
| 4 | Access-token lifetime enforcement at verifier (none in Phase 0 → 15-min target in Phase 2) and refresh-token lifetime/rotation reuse policy (ADR-003 says 8h refresh — confirm sliding vs absolute) | Architect + IT | Phase 1 |
| 5 | BFF token-exchange mechanism (RFC 8693 vs presenting user+workload tokens) and opaque actor claim name | Architect | Phase 1 (PD-03 condition) |
| 6 | Break-glass admin procedure + MFA policy evidence | IT/Security | Phase 2 |
| 7 | Dashboard session model post-OIDC (own BFF signing secret vs IdP token in cookie) | Architect | Phase 1 |

## 7. Acceptance criteria (mapped to ADR-003 guardrails)

| Guardrail | Evidence |
|---|---|
| RS256/ES256 signed access tokens; backend as resource server | JWKS verification tests (alg/kid/iss/aud/lifetime), HS256 rejected in oidc mode |
| Revocation on deactivate | Inactive local user denied with valid IdP token (per-request status check retained) |
| No client-supplied actor identity | User-token requests with mismatched/absent actor headers resolve solely from verified claims; workload header trust documented as interim until Phase 2 token exchange |
| Refresh rotation + 401 policy (Android) | Refresh-once-then-retry behaviour tests; hard failure clears session; queued actions unaffected |
| Admin MFA | IdP policy evidence (external) + break-glass runbook reference |
| Short access lifetime | IdP client config 15-min access / 8-h refresh (external evidence); verifier requires `exp` always |

## 8. Out of scope

Workload JWKS (landed, `26-oidc-jwks-workload-identity.md`) · gateway Istio JWT enforcement (ADR-015) · SPIFFE/mTLS (ADR-004 mesh) · social/passwordless login · password-reset product flows (IdP-owned in oidc mode) · self-hosted Keycloak operations (if Option B chosen, it's an IT deployment, not app code).

## 9. Risks

- **Account-linking collisions:** phone-claim linking is the migration crux — a wrong link silently merges identities. Mitigate: verified-claim-only linking, deny-on-conflict, audited binds, ops-confirmed pre-linking for pilot cohort.
- **Claim drift:** IdP claim names/shapes change per tenant config; isolate claim extraction behind one config-driven mapping function with contract tests against captured (synthetic) IdP payloads.
- **Field connectivity:** 15-minute access tokens + refresh require periodic connectivity; offline-first queues must tolerate refresh failure without losing work (sync pauses, data persists) — Android behaviour is Phase 1 acceptance, not an afterthought.
- **Dashboard session breakage:** replacing the shared-secret cookie verification touches every dashboard route's auth; keep the in-house mode flag so rollback is a config flip during pilot.
- **Dual-mode complexity:** two issuers during transition doubles auth test surface; time-box dual mode to the pilot window, then remove in-house verification in Phase 2 cleanup.

## 10. Phase 0 implementation record — 2026-12-06

Implemented §4 Phase 0 items 1–6 (backend only; clients are Phase 1):

| Area | Change |
|---|---|
| Verification | `security/user_oidc.py`: `UserOidcVerifier` (RS256/ES256, `kid` cache via the shared `JwksKeyCache` extracted from `workload.py`, rotation refetch, required `exp/iat/iss/aud/sub`, **no lifetime cap** in this phase). Built at startup into `app.state.user_oidc`; threaded through `deps.require_client`/`resolve_actor` and `/v1/auth/me` |
| Mode switch | `USER_AUTH_MODE=inhouse\|oidc` (default inhouse, path byte-identical). In oidc mode `POST /v1/auth/login` → `409 USER_OIDC_REQUIRED` |
| Linking | Migration `0010`: `users.external_provider/subject` + partial unique index. `identity.user_from_oidc_claims`: subject match → verified-phone-claim bind (claim name configurable; `phone_number_verified` required unless `USER_OIDC_TRUST_PHONE_CLAIM=true`) → deny. Subject/phone conflicts deny + audit (`user.oidc_link_conflict`); binds audit `user.oidc_linked`. No auto-provisioning. Local roles remain authoritative; inactive local users denied even with valid IdP tokens |
| Config guard | Production + oidc mode requires issuer/audience/JWKS URL (HTTPS outside localhost), checked last in the validator to preserve earlier guards' precedence; inhouse mode remains prod-legal until the Phase 2 cutover flip |

**Verification 2026-12-06:** backend **252 passed** (246 prior + 6 new in `tests/test_user_oidc.py`: verified-phone linking + subject-only reuse, unverified-phone deny→trust-flag allow, unknown-subject/expired/HS256 denials, subject↔phone conflict deny, password-login 409 in oidc mode, inhouse default unchanged); migration chain via `test_cli` in-suite; `scripts/tests` **131 passed**; OpenAPI unchanged (83 ops, strict PASS — transport auth only); boundary back to the same 4 pre-existing violations (linking lives in `identity.py`, whose audit edge already exists).

**Still open:** Phase 1 clients (dashboard PKCE BFF + token exchange, Android PKCE + refresh rotation) and Phase 2 cutover (prod oidc-required guard flip, role-claim mapping, break-glass, header-trust removal) — all gated on the §6 IdP/claim decisions.

## 11. Phase 1 implementation record — 2026-12-06

Implemented §4 Phase 1 items 1–3 (both clients), with the PD-03 token-exchange condition specified as **present-both with verified-claim derivation** (RFC 8693 exchange deferred until the chosen IdP's support is confirmed — see deviations).

| Area | Change |
|---|---|
| Backend present-both | `resolve_actor`: workload-authenticated callers may present the end user's IdP token in `X-User-Token`; when present (oidc mode) the actor is derived from verified claims via `auth.user_from_oidc_token`, actor headers are cross-checked only (mismatch → 403, shared `_ensure_actor_matches`), and an invalid presented token **fails closed with 401** — no header-trust fallback. In-house mode ignores the header (legacy dashboard unaffected) |
| Dashboard BFF | Auth Code + PKCE (S256) confidential-client flow: `infrastructure/oidc.ts` (discovery-cached authorize/token endpoints, code exchange with Basic client auth, ID-token verification via `createRemoteJWKSet` incl. nonce, local-user resolution via backend `/v1/auth/me`); login page shows the IdP button when configured (password form only when not); callback route mints a **dashboard-signed** session cookie (`DASHBOARD_SESSION_SECRET`, fallback `JWT_SECRET` for dev continuity; issuer `anita-dashboard` accepted alongside the backend issuer in `getSession`) and stores the raw IdP access token in a second httpOnly cookie (`anita_idp_token`, expiry = token/session cap) that `api.ts` forwards as `X-User-Token` on workload calls. Logout clears both cookies. Existing absolute/idle session policy unchanged |
| Android | BuildConfig OIDC endpoints/client/redirect/audience (gradle properties, `USER_OIDC_ENABLED`); `OidcClient` (PKCE pair, authorize URL, blocking exchange/refresh, rotation-safe `refreshIfStale` under `TokenStore.refreshLock` — concurrent 401s reuse the winner's token instead of double-spending the rotated refresh token); encrypted refresh-token + transient verifier/state storage in `SettingsRepository` (existing `SessionCipher` path); OkHttp `RefreshAuthenticator` (refresh-once + retry, hard failure clears session — legacy behaviour preserved); LoginViewModel preparatory redirect handling via `AppContainer.oidcRedirects` SharedFlow fed by MainActivity deep links (`anita://auth/callback`, singleTop + VIEW/BROWSABLE filter); login screen IdP button when enabled. Password login remains fully functional when OIDC is disabled at build time |

**Verification 2026-12-06:** backend **253 passed** (252 prior + present-both test: valid user token derives actor, garbage user token fails closed despite valid workload+actor headers, mismatched actor header 403) · scripts **131 passed** · OpenAPI unchanged (83 ops) · backend boundary unchanged (same 4 pre-existing) · dashboard boundary PASS (5 new baselined app→infrastructure edges for the OIDC pages/routes, following the existing pattern for every page) · dashboard vitest **15 passed** (PKCE RFC 7636 vector, authorize-URL params via stubbed discovery, code-exchange request shape + Basic auth via stubbed fetch, session mint/verify roundtrip), production build PASS, lint clean · Android `:app:testDebugUnitTest` BUILD SUCCESSFUL (PKCE vector, pair derivation, rotation-safe refresh reuse, fail-closed without refresh token).

**Deviations / still open:** RFC 8693 token exchange is **not** implemented — present-both (workload JWT + `X-User-Token`) with verified-claim derivation is the interim mechanism and satisfies "no client-supplied actor identity" for user tokens; revisit when the IdP is chosen. Dashboard OIDC is inert until `USER_OIDC_*` env is set (no tenant in this repo); Android OIDC is inert until the `ANITA_OIDC_*` build properties are set. Phase 2 (prod oidc-required flip, role-claim mapping, break-glass, header-trust removal, IdP tenant/MFA evidence) remains gated on the §6 decisions.

## 12. Phase 2 implementation record — 2026-12-06

Implemented the buildable Phase 2 remainder (§4 Phase 2 items 1–2 code-side; item 3's header-trust removal stays gated on RFC 8693/IdP choice, item 4 is ops):

| Area | Change |
|---|---|
| Prod cutover guard | Production now **requires** `USER_AUTH_MODE=oidc` (inhouse password auth rejected at startup, dev/pilot only), checked last in the validator to preserve earlier guards' precedence. Existing prod test constructions carry the full OIDC config; new guard test covers the inhouse rejection |
| Role-claim mapping | `USER_OIDC_ROLE_MAPPING` (JSON `{idp_value: [app_roles]}`, validated in production: object shape + known role codes) + `USER_OIDC_ROLES_CLAIM` (default `roles`). Sync is **universe-scoped**: roles named anywhere in the mapping are reconciled to the IdP assertion on each resolved login (add missing, remove no-longer-asserted); locally granted roles outside the mapping are never touched. Changes audit `user.oidc_roles_synced`. Empty mapping = Phase 0 behaviour (local-authoritative) |
| Break-glass | Migration `0011` (`users.is_break_glass`) + `BREAK_GLASS_ENABLED` (default false). CLI `break-glass-admin --phone ... [--password] [--disable]` creates/activates a flagged system-admin (password hashed, never printed) or revokes it (flag off + password cleared), audited. While enabled, flagged accounts — and only flagged accounts — may password-login in oidc mode (audited `user.break_glass_login`, uniform 409 otherwise: no account oracle); their in-house tokens are accepted by `user_from_token` only for flagged+active accounts and only while enabled |

**Verification 2026-12-06:** backend **256 passed** (253 prior + role-sync universe behaviour, break-glass login/token acceptance incl. disabled-flag rejection, CLI create/disable lifecycle, prod inhouse-rejection guard); `scripts/tests` **131 passed**; OpenAPI unchanged (83 ops); backend boundary unchanged (same 4 pre-existing — linking/role-sync live in `identity.py` on its existing audit edge); dashboard boundary PASS.

**Still external (unchanged):** IdP tenant selection/provisioning with ≤15-min access tokens and admin-MFA policy evidence (IT/legal), RFC 8693 token exchange replacing present-both (then workload-path `X-Actor-*` header trust can be removed), pilot-cohort pre-linking runbook, and break-glass operational ownership (who may enable it, dual control, expiry).
