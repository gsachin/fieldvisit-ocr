> **Lens:** Architect + TPO · **Decided by:** Architecture Review Board (PO, Architect, Security, Anita IT) · **Inputs:** `10-delivery-plan.md` IA-07/IA-08, `09-microservices-architecture.md`, `08-microservices-dry-run-report.md` · **Status:** PROPOSED — not signed · **Date:** 2026-12-05

# Platform ADR Pack — ADR-015…ADR-021

These seven ADRs operationalize the microservices target. They are **proposals for the Architecture Review Board**, not signed decisions. The P0-01 decision log (`architecture/decision_log.json`) remains 14/14 production ADRs and 8/8 business decisions; adding these now would change that summary, so they live here until the ARB signs them.

| ADR | Title | Decision | Status |
|---|---|---|---|
| [ADR-015](ADR-015-api-gateway-and-edge-security.md) | API gateway and edge security | Istio ingress gateway (Gateway API) + AWS WAF; JWT/OIDC, scopes, rate limits; OpenAPI security schemes (IA-08) | Proposed |
| [ADR-016](ADR-016-service-identity-and-mesh.md) | Service identity and mesh | Istio ambient mesh; SPIFFE/mTLS; deny-by-default AuthorizationPolicy; no static keys | Proposed |
| [ADR-017](ADR-017-event-backbone-and-schema-registry.md) | Event backbone and schema registry | Amazon MSK Serverless + AWS Glue Schema Registry; CloudEvents; outbox/DLQ/replay | Proposed |
| [ADR-018](ADR-018-database-per-service.md) | Database per service | Aurora PostgreSQL, schema + role per service first; physical split on measured triggers | Proposed |
| [ADR-019](ADR-019-realtime-channel.md) | Realtime channel | Centrifugo (OSS) behind the gateway; JWT channels, Kafka fan-out, SSE fallback | Proposed |
| [ADR-020](ADR-020-observability.md) | Observability | OTel Collector → Managed Prometheus, Managed Grafana, X-Ray, CloudWatch Logs | Proposed |
| [ADR-021](ADR-021-deployment-and-cicd.md) | Deployment and CI/CD | EKS + Helm + Argo CD + Argo Rollouts; signed images, canary, per-service charts | Proposed |

## Decision process

1. **ARB review:** PO, Architect, Security lead, Anita IT representative (same quorum as P0-01).
2. **Sign-off:** record outcome, owner, date, conditions and evidence reference.
3. **Record:** add the signed entries to `architecture/decision_log.json` as a separate `platform_decisions` section (or a new log) and update the checker summary; do not overwrite the 14/14 P0-01 summary.
4. **Supersession:** a later change creates a new ADR; it does not edit an accepted ADR silently.

## Traceability

| ADR | Dry-run finding | Architecture section | Plan item |
|---|---|---|---|
| ADR-015 | DR-02, DR-04 | 09 §5–§6 | IA-07, IA-08 |
| ADR-016 | DR-03, DR-07 | 09 §6 | IA-07 |
| ADR-017 | DR-08 | 09 §5.3, §7 | IA-07 |
| ADR-018 | DR-09 | 09 §7 | IA-07 |
| ADR-019 | DR-05 | 09 §5.4 | IA-07 |
| ADR-020 | DR-13 | 09 §10 | IA-07 |
| ADR-021 | DR-01, DR-11, DR-15 | 09 §9, §12 | IA-07 |

## Open conditions

- Confirm Istio ambient support on the target EKS version and the team's operating model; fallback is Istio sidecar or Envoy Gateway + Linkerd.
- Confirm MSK Serverless availability/quotas in `ap-south-1`; fallback is MSK provisioned.
- Confirm the Aurora logical-first split triggers with Finance/DBA; physical split is not optional forever.
- Confirm X-Ray is sufficient for trace analysis; fallback is Tempo behind the OTel Collector.
- Confirm Argo CD/Rollouts ownership and the production change record.
