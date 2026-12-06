# ADR-016 — Service Identity and Service Mesh

- **Status:** Proposed — ARB decision required
- **Date:** 2026-12-05
- **Owners:** Architect, Security, Platform/SRE
- **Related:** ADR-004 (workload identity), ADR-015 (gateway); `09-microservices-architecture.md` §6; `08-microservices-dry-run-report.md` DR-03

## Context

The current backend accepts a user JWT or a static `X-Service-Key`; there is no service-to-service identity, no mTLS, and no per-service authorization. ADR-004 requires workload identity and no static shared key in production. The microservices target has 14 deployables that must authenticate each other and enforce least privilege.

## Options

| Option | Pros | Cons |
|---|---|---|
| **Istio ambient mesh** | SPIFFE identities, automatic mTLS, L4/L7 authorization, retries, telemetry; same control plane as the gateway; no sidecar per pod | Istio learning/upgrade curve; ambient mode validation; ztunnel/waypoint ops |
| Istio sidecar mesh | Mature, rich policy | Sidecar resource overhead and injection complexity |
| Linkerd | Simple, fast mTLS, low overhead | Weaker L7 authorization/rate policy; separate control plane |
| Cilium service mesh | eBPF, mTLS via SPIFFE, network policy | Team/eBPF expertise; feature maturity varies |
| App-level mTLS/JWT | No mesh dependency | Every service implements identity, rotation and policy; error-prone; not recommended |

## Decision

Use **Istio ambient mesh** for east-west traffic:
- Workloads receive **SPIFFE identities**; mTLS is automatic between meshed pods.
- **AuthorizationPolicy** is deny-by-default, allow-listed per service and method.
- **Waypoint proxies** handle L7 policy where needed (e.g., tenant/role checks).
- Service-to-service tokens are short-lived **JWT-SVIDs** or Istio-issued identities; no static shared keys in production.
- The dashboard BFF uses workload identity (already the Helm target); local `service_key` mode is dev/pilot only.
- Egress to ERPNext/Tally/Zoho/GSP goes through an egress gateway with TLS and allow-listed destinations.

If ambient mode fails the staging gate, fall back to **Istio sidecar** for the same policy model; do not fall back to app-level shared secrets.

## Rationale

Identity must be infrastructure-issued and rotated, not copied into config. Istio ambient gives SPIFFE/mTLS with less per-pod overhead than sidecars and shares the gateway control plane. Deny-by-default authorization is the only defensible default for 14 services.

## Consequences

- **Positive:** automatic mTLS, workload identity, L4/L7 policy, retries/telemetry, one control plane with the gateway.
- **Negative:** Istio expertise and upgrades; waypoint placement; debugging encrypted traffic requires mesh tooling.
- **Security:** no static service key in production; SPIFFE trust domain documented; egress allow-list; audit of denied calls.
- **Operations:** mesh health is a platform SLO; upgrade cadence paired with gateway.

## Rollout

1. Install Istio ambient in staging; enroll one non-critical service (AUD).
2. Verify SPIFFE IDs and mTLS; add deny-by-default policy.
3. Enroll DOC/NTF, then MST/TKT/INV/COM/CMP; keep monolith egress explicit.
4. Add waypoint L7 policy for ticket/commercial routes.
5. Remove `X-Service-Key` from production paths; keep dev fallback only.

## Acceptance

- [ ] Every service has a SPIFFE identity and mTLS is enforced.
- [ ] Deny-by-default policy; only declared service-to-service calls succeed.
- [ ] No static shared secret in a production path (ADR-004).
- [ ] Egress to ERP/GSP is allow-listed and TLS-verified.
- [ ] Mesh upgrade/rollback runbook tested; trace context preserved.
