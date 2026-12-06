# ADR-015 — API Gateway and Edge Security

- **Status:** Proposed — ARB decision required
- **Date:** 2026-12-05
- **Owners:** Architect, Platform/SRE
- **Related:** ADR-004 (service identity), ADR-006 (orchestration), ADR-014 (billing scope); `09-microservices-architecture.md` §5–§6; IA-08

## Context

All external traffic (Android, dashboard, website, webhooks) must enter through one edge that authenticates users, enforces scopes/roles, rate-limits, routes to services and emits audit/trace context. Today the monolith exposes `/v1` directly; the `GW` contract exists but has no paths, and ingress is disabled by default. The target architecture requires a gateway that works with EKS, Gateway API, OIDC and mTLS.

## Options

| Option | Pros | Cons |
|---|---|---|
| **Istio ingress gateway (Gateway API)** | One control plane with the service mesh; Envoy-based; JWT `RequestAuthentication`, `AuthorizationPolicy`, mTLS, retries, telemetry; Gateway API standard | Istio operational learning curve; ambient mode needs validation on EKS |
| Envoy Gateway (Gateway API) | Lightweight, OSS, JWT authn, rate limiting, Gateway API | Separate control plane from the mesh; another component to operate |
| Kong Gateway OSS | Strong plugin ecosystem, rate limiting, JWT | Advanced OIDC plugins often enterprise; extra datastore/ops |
| NGINX Ingress | Already in the repo as an option | Weak native JWT/OIDC policy; limited service-mesh integration |
| AWS API Gateway + WAF | Managed, WAF, JWT authorizer, no cluster ops | Per-request cost, AWS lock-in, separate from east-west routing |

## Decision

Use the **Istio ingress gateway (Gateway API)** as the north-south edge, fronted by **AWS WAF**, with **ALB/NLB** for TLS termination. The gateway enforces:
- OIDC/JWT validation (`RequestAuthentication`) and role/scope authorization (`AuthorizationPolicy`).
- Route-level rate limits (local + Redis-backed for distributed limits).
- Request IDs and W3C `traceparent` propagation.
- Deny-by-default policy; only declared routes are exposed.
- Webhooks routed to `ERP-CONN`/`NTF` with HMAC verification at the service, not at the gateway.

If Istio ambient is rejected at the ADR review, the fallback is **Envoy Gateway** with the same policy model; do not fall back to NGINX Ingress for authenticated microservices.

## Contract security (IA-08)

The OpenAPI snapshot and all 12 service contracts now declare:
- `bearerAuth`: HTTP bearer JWT (user session or legacy pilot token).
- `serviceKey`: `X-Service-Key` dashboard BFF credential (local/pilot only).
- Global `security`: either scheme; public `/health`, `/ready`, `/v1/auth/login` override to `[]`; `/v1/auth/me` is bearer-only.
- `x-anita-security-notes`: current roles and the target OIDC/scopes model.

When the gateway lands, the contracts add an `oidc` OAuth2 scheme with authorization-code + PKCE (dashboard), JWT bearer (Android) and client-credentials/mTLS (services); the `serviceKey` scheme is removed from production paths per ADR-004.

## Rationale

One control plane for north-south and east-west policy reduces drift between ingress auth and service auth. Istio's Envoy data plane gives JWT, mTLS, retries and telemetry with the same primitives the mesh uses. AWS WAF covers L7 threats before the cluster.

## Consequences

- **Positive:** one policy model, mTLS/JWT integration, Gateway API portability, trace/audit at the edge.
- **Negative:** Istio upgrade discipline; ambient-mode validation; gateway becomes a critical path and needs HA/PDB.
- **Security:** no static key in production; JWT issuer/audience validation; deny-by-default; WAF managed rules.
- **Operations:** gateway SLO (p95 < 50 ms), 3–20 replicas, canary upgrades.

## Rollout

1. Provision WAF + ALB/NLB + Istio ingress in staging.
2. Mirror `/v1` traffic to the gateway; keep the monolith route as fallback.
3. Enable JWT validation and scope policy per route; measure 401/403.
4. Cut Android/dashboard to the gateway; remove direct ingress.
5. Add the `oidc` scheme to contracts when the IdP is live.

## Acceptance

- [ ] All external routes resolve only through the gateway.
- [ ] Public routes return no auth challenge; protected routes return 401 without a token.
- [ ] JWT issuer/audience/expiry enforced; role/scope denial returns 403.
- [ ] Rate limits hold across replicas.
- [ ] `traceparent` and `X-Request-ID` propagate to services.
- [ ] Gateway p95 < 50 ms at 2× NFR-10; PDB and canary rollback proven.
