> **Lens:** Architect + Security · **Inputs:** ADR-004/PD-04 (signed, condition), ADR-015, `23-defect-register.md` #36, `security/workload.py` interim HS256 verifier · **Engagement:** Brownfield · **Status:** IMPLEMENTED + TESTED — IdP TENANT / SPIFFE MESH REMAIN EXTERNAL · **Date:** 2026-12-06

# OIDC/JWKS Workload Identity (ADR-004 step, ex-#36 residual)

## What changed

Production BFF workload authentication no longer depends on a shared HS256 secret symmetric between dashboard and backend.

| Area | Change |
|---|---|
| Backend verifier | New `JwksWorkloadIdentityVerifier` in `app/security/workload.py`: RS256/ES256 only, `kid`-addressed keys from the configured JWKS document, cached (`WORKLOAD_JWKS_CACHE_SECONDS`, default 300s) with one refetch on unknown `kid` for provider rotation, fail-closed on fetch/parse errors. Same issuer/audience/subject pinning and ≤15-minute lifetime cap as the HS256 verifier (shared `_lifetime_ok`). No network at startup — first verification fetches lazily |
| Mode selection | `build_workload_identity`: `WORKLOAD_JWKS_URL` set → JWKS verifier; otherwise the existing HS256 verifier (dev/pilot only). `bff_identity_mode=service_key` unchanged (no workload verifier) |
| Production guard | Production now **requires** `WORKLOAD_JWKS_URL` (HTTPS outside localhost) and rejects HS256-only configurations at startup; the shared secret becomes optional (still length/static-checked if supplied). HS256 remains available in dev/pilot |
| Dashboard BFF | `infrastructure/api.ts`: when `WORKLOAD_OIDC_TOKEN_URL` is set, the BFF obtains client-credentials tokens from the IdP (Basic client auth, audience param, cache until expiry capped at 5 min) instead of self-minting HS256. Unset → previous HS256 self-mint path (dev/pilot) |
| Config surface | Backend `.env.example`: `WORKLOAD_JWKS_URL`, `WORKLOAD_JWKS_CACHE_SECONDS`. Dashboard `.env.example`: `WORKLOAD_OIDC_TOKEN_URL/CLIENT_ID/CLIENT_SECRET/AUDIENCE`. No API contract change (transport auth only; OpenAPI unchanged at 83 operations) |

## Verification — 2026-12-06

- Backend **246 passed** (242 prior + 4 new: RS256 accept + HS256/unknown-kid/wrong-issuer/over-long-lifetime rejections against a real generated RSA key, rotation refetch on unknown kid, JWKS-token BFF authentication end-to-end, production JWKS-required/HTTPS guards incl. secret-optional case).
- Scripts **131 passed**; OpenAPI strict PASS 0/0 unchanged; backend boundary unchanged (same 4 pre-existing violations); dashboard boundary PASS.
- Dashboard: production build PASS, vitest 9 passed, lint clean (OIDC minting path compiles; no live IdP in this environment).

## Deployment requirements (external)

1. **IdP tenant/client:** register the dashboard BFF as a client-credentials client; set its access-token lifetime to **≤ 15 minutes** (backend cap) and audience to the configured API audience.
2. **Backend env:** `BFF_IDENTITY_MODE=workload_identity`, `WORKLOAD_JWKS_URL=<IdP JWKS endpoint>`, `WORKLOAD_IDENTITY_ISSUER/AUDIENCE/SUBJECT` matching issued tokens.
3. **Dashboard env:** `WORKLOAD_OIDC_TOKEN_URL`, `WORKLOAD_OIDC_CLIENT_ID/SECRET`, `WORKLOAD_OIDC_AUDIENCE`.
4. Rotate by publishing new keys at the JWKS endpoint — unknown-kid refetch picks them up without restart (within cache TTL worst case).

## Still open

- **SPIFFE/mTLS mesh (ADR-004 Option A / PD-04 conditions):** gateway-level mTLS with SPIFFE identities remains the platform target once the ADR-006 orchestration (Kubernetes/service mesh) decision lands; JWKS here is the signed-JWT step (Option C hardened to asymmetric OIDC), not the mesh.
- **User OIDC (ADR-003):** dashboard/Android *user* sessions still use the in-house JWT issuer; migrating user auth to the IdP (MFA, refresh rotation, revocation) is separate R1.1 work (IAM-06/AND-01).
- **IdP selection/procurement** (PD-11-adjacent): tenant, DPA and token-lifetime configuration are IT/legal actions; no identity provider is live-configured in this repo.
