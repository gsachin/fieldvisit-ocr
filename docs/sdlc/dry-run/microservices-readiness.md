# Microservices Readiness Snapshot (automated)

Generated 2026-12-05 from `architecture/`, `contracts/`, `deploy/`, `infra/` and source scans.

## Service inventory

| Service | Phase | Contract | Ops (registry / contract) | Security schemes | Tables |
|---|---:|---|---:|---|---:|
| IAM — Identity and access | 1 | `contracts/openapi/iam.yaml` | 5 / 5 | none | 5 |
| DOC — Documents and evidence | 1 | `contracts/openapi/doc.yaml` | 6 / 6 | none | 1 |
| NTF — Notifications | 1 | `contracts/openapi/ntf.yaml` | 0 / 0 | none | 1 |
| AUD — Audit and idempotency | 1 | `contracts/openapi/aud.yaml` | 0 / 0 | none | 2 |
| GW — API gateway | 0 | `contracts/openapi/gw.yaml` | 0 / 0 | none | 0 |
| SUB — Submissions and extraction | 2 | `contracts/openapi/sub.yaml` | 4 / 4 | none | 1 |
| MST — Master data | 2 | `contracts/openapi/mst.yaml` | 16 / 16 | none | 5 |
| TKT — Service tickets | 3 | `contracts/openapi/tkt.yaml` | 5 / 5 | none | 4 |
| INV — Inventory | 3 | `contracts/openapi/inv.yaml` | 8 / 8 | none | 2 |
| COM — Commercial | 4 | `contracts/openapi/com.yaml` | 0 / 0 | none | 0 |
| CMP — Completion and verification | 4 | `contracts/openapi/cmp.yaml` | 5 / 5 | none | 1 |
| RPT — Reporting and catalogue | 5 | `contracts/openapi/rpt.yaml` | 0 / 0 | none | 0 |

## Events by producer

| Producer | Events |
|---|---:|
| All producers | 2 |
| CMP | 3 |
| COM | 4 |
| INV | 2 |
| MST | 3 |
| NTF | 1 |
| RPT | 1 |
| SUB | 2 |
| TKT | 4 |

## Deployment facts

- Compose services: `backend, dashboard, postgres`
- Helm services: backend, dashboard; backend replicas=2; HPA enabled=False
- Terraform resources: aws_cloudwatch_log_group, aws_db_instance, aws_db_subnet_group, aws_dynamodb_table, aws_eip, aws_eks_addon, aws_eks_cluster, aws_eks_node_group, aws_flow_log, aws_iam_role, aws_iam_role_policy, aws_iam_role_policy_attachment, aws_internet_gateway, aws_kms_alias, aws_kms_key, aws_nat_gateway, aws_route_table, aws_route_table_association, aws_s3_bucket, aws_s3_bucket_lifecycle_configuration, aws_s3_bucket_ownership_controls, aws_s3_bucket_policy, aws_s3_bucket_public_access_block, aws_s3_bucket_server_side_encryption_configuration, aws_s3_bucket_versioning, aws_security_group, aws_sns_topic, aws_subnet, aws_vpc, aws_vpc_endpoint
- Kafka/MSK=False, Redis/ElastiCache=False, S3=True, RDS=True
- Allowed service edges: 23; dependency cycles: 0

## Protocol scan

| Term | Hits | Sample files |
|---|---:|---|
| `websocket` | 0 | — |
| `grpc` | 0 | — |
| `protobuf` | 0 | — |
| `webhook` | 2 | `contracts/openapi/ntf.yaml`, `deploy/observability/alertmanager-config.yaml` |
| `kafka` | 0 | — |
| `redis` | 2 | `backend/app/api/v1/tickets.py`, `backend/app/rate_limit.py` |
| `spiffe` | 0 | — |
| `mtls` | 0 | — |
| `workload_identity` | 2 | `backend/app/config.py`, `deploy/helm/anita-platform/values.yaml` |
| `outbox` | 6 | `backend/app/db/models/__init__.py`, `backend/app/db/models/control.py`, `backend/app/main.py` |

## Findings

| ID | Severity | Area | Finding | Resolution |
|---|---|---|---|---|
| DR-01 | Blocker | Deployment | The runtime is one backend deployable and one PostgreSQL database; the 12 service contracts are logical, not independently deployed. | Extract services behind the frozen contracts (strangler); give each service its own image, Helm chart, migration job, health/readiness probes, config/secrets and database schema. |
| DR-02 | Blocker | Gateway | There is no implemented API gateway; the GW contract has no paths and ingress is disabled by default. | Deploy a gateway (Kong/Envoy/NGINX/APISIX) with OIDC/JWT validation, routing, rate limits, WAF, request IDs and versioned routes. |
| DR-03 | Blocker | Service identity | Service-to-service calls have no workload identity or mTLS; the BFF uses a static service key in local mode. | Use mTLS/SPIFFE (service mesh or SPIFFE helper) plus short-lived tokens from a token broker; remove static keys from production paths. |
| DR-04 | High | Contract security | OpenAPI contracts do not declare authentication schemes, so generated clients cannot discover the security model. | Add `components.securitySchemes` (OIDC/JWT for users, OAuth2 client credentials or mTLS for services) and global `security` to every contract; enforce in contract tests. |
| DR-05 | High | Protocols | There is no realtime channel (WebSocket/SSE) for ticket, notification or dashboard updates. | Add a realtime gateway with authenticated WebSocket/SSE, Redis or Kafka fan-out, channel authorization and backpressure. |
| DR-06 | High | Protocols | There is no RPC contract (gRPC/protobuf) for low-latency synchronous service-to-service calls. | Define gRPC/protobuf contracts for internal calls where REST overhead or schema rigor matters; keep REST for external clients. |
| DR-07 | High | Protocols | There is no inbound webhook receiver with signature verification for ERP/accounting, CMS or provider callbacks. | Add a webhook edge service: HMAC signature, timestamp/replay window, idempotency key, schema validation, DLQ and audit. |
| DR-08 | Blocker | Events | Events are specified but not emitted; there is no broker, publisher or dispatcher, and 13 families are blocked on decisions. | Stand up Kafka/MSK + schema registry (ADR-005), add a transactional outbox and dispatcher per service, idempotent consumers, DLQ and replay. |
| DR-09 | High | Data | All services share one PostgreSQL database and one Alembic migration chain; ownership is documentation, not runtime isolation. | Adopt database/schema per service (ADR-007), per-service migration jobs and roles; remove cross-service joins; share data through contracts/events. |
| DR-10 | High | Storage | Evidence files are written to local disk, so the backend pod is stateful and cannot scale horizontally without shared storage. | Implement the S3 adapter with server-side encryption, versioning, signed URLs and lifecycle policy; keep pods stateless. |
| DR-11 | High | Scaling | Per-service scaling is not configured; HPA is disabled by default and there is a single backend deployment. | Define per-service scale units, HPA/KEDA policies, resource requests/limits, PDBs, node pools and load tests (vertical and horizontal). |
| DR-12 | Medium | Rate limiting | Rate limiting is in-process, so limits reset per replica and cannot protect a distributed service fleet. | Move rate limits to the gateway or a shared Redis/ElastiCache; add per-tenant and per-route quotas. |
| DR-13 | Medium | Observability | OTel hooks exist, but no collector/stack is deployed and there are no per-service RED metrics, traces or SLOs at runtime. | Deploy OTel Collector, per-service dashboards and alerts; propagate trace context through REST, gRPC, events and webhooks. |
| DR-14 | Blocker | Gate 0 | Gate 0 is NO-GO, so a production microservices rollout cannot start even if the architecture is ready. | Close the two open re-entry criteria (staging deploy/restore, re-score); a sandbox microservices PoC is allowed before that. |
| DR-15 | Medium | Contracts/CI | Only the dashboard has a consumer manifest; there are no per-service consumer-driven contract tests. | Add Pact (or schema-based) consumer contracts per service and run them in the service pipelines; publish compatibility reports. |
| DR-16 | Medium | Workflow consistency | Cross-service workflows (quotation → PO → parts release → invoice) are currently in-process transactions; no saga/compensation runtime exists. | Choose choreography (events + idempotency + compensation) or a workflow orchestrator; define compensation for stock, quotation and invoice steps. |
