> **Lens:** Architect + TPO · **Decided by:** Architect (topology, protocols, security), TPO (sequencing, feasibility), PO (scope) · **Inputs:** `06-erpnext-feasibility-impact.md`, `08-microservices-dry-run-report.md`, `docs/sdlc/dry-run/microservices-readiness.json`, BRD v2.2, ADR-001…ADR-014, frozen contracts/events · **Engagement:** Brownfield · **Date:** 2026-12-05

# Microservices Target Architecture — Modular, Independently Deployable, Secure

## 1. Decision

**Target:** a microservices architecture on Kubernetes (EKS), with one bounded-context service per deployable, database-per-service, contract-first interfaces and asynchronous state propagation.

**Migration source:** the current FastAPI monolith. This is a **strangler migration**, not a rewrite. The frozen `/v1` contracts, 22 event families and documented table ownership are the seams; the monolith remains the fallback until each service is extracted and proven.

**Why microservices:** the 2026-12-05 directive requires complete modularity, independent deployment, vertical and horizontal scaling, and explicit protocol contracts. The existing service boundaries already match that intent; what is missing is the platform (gateway, identity, broker, per-service data, observability) and the extraction work. At 500 users and 2,000 tickets/month, microservices are **not required by scale** — they are a strategic and organizational choice. That trade-off is stated openly in §12.

**ERPNext re-validation:** unchanged. ERPNext modules cannot be replayed as standalone modules; ERPNext is an **external system** behind the `ERP-CONN` service if finance integration is funded. It is never a module inside an Anita service.

## 2. Design principles

| Principle | Rule |
|---|---|
| Bounded context | One service owns one business capability and its data; no service reads another service's tables |
| Database per service | Private schema/database, private migrations, no cross-service joins; data moves through contracts/events |
| Contract-first | OpenAPI 3.1 for REST, protobuf for gRPC, CloudEvents/JSON Schema for events, HMAC-specified webhooks |
| Async by default | Cross-service state changes are events; synchronous calls only for request/response reads and validations |
| Stateless compute | No local disk state; evidence in S3; sessions in tokens; cache in Redis |
| Idempotent by construction | Idempotency keys on writes; consumers keyed by `(consumer, event.id)`; retries safe |
| Secure by default | Zero trust: OIDC at the edge, mTLS/SPIFFE inside, least-privilege scopes, secrets from KMS |
| Observable | Every request has a trace ID; RED metrics and SLOs per service; audit events for governed actions |
| Independently deployable | Own image, chart, config, secrets, migration, health probes, runbook and rollback |
| Versioned | `/v1` additive; breaking change creates `/v2`; event schema compatibility is backward-transitive |
| Anti-distributed-monolith | No shared database, no synchronous call chains longer than one hop, no shared deploy unit |

## 3. Target topology

```mermaid
flowchart TB
  subgraph Edge["Edge"]
    WAF["WAF + CDN"]
    GW["API Gateway<br/>OIDC, scopes, rate limit, routing"]
    RT["Realtime Gateway<br/>WebSocket / SSE"]
  end
  subgraph Core["Domain services — one deployable each"]
    IAM["IAM"]
    MST["MST"]
    TKT["TKT"]
    INV["INV"]
    COM["COM"]
    CMP["CMP"]
    SUB["SUB"]
    DOC["DOC"]
    NTF["NTF"]
    AUD["AUD"]
    RPT["RPT"]
    ERP["ERP-CONN"]
  end
  subgraph Data["Data plane"]
    PG[("PostgreSQL<br/>one database/schema per service")]
    KAFKA[("Kafka / MSK<br/>CloudEvents + schema registry")]
    REDIS[("Redis<br/>cache, quotas, realtime presence")]
    S3[("S3<br/>evidence, PDFs, exports")]
  end
  AND["Android app"] --> WAF
  DASH["Operations console"] --> WAF
  WAF --> GW
  GW --> IAM
  GW --> MST
  GW --> TKT
  GW --> INV
  GW --> COM
  GW --> CMP
  GW --> SUB
  GW --> DOC
  GW --> NTF
  GW --> AUD
  GW --> RPT
  GW --> ERP
  AND -. "WSS / SSE" .-> RT
  RT --> KAFKA
  RT --> REDIS
  IAM --> PG
  MST --> PG
  TKT --> PG
  INV --> PG
  COM --> PG
  CMP --> PG
  SUB --> PG
  DOC --> PG
  NTF --> PG
  AUD --> PG
  RPT --> PG
  ERP --> PG
  IAM --> KAFKA
  MST --> KAFKA
  TKT --> KAFKA
  INV --> KAFKA
  COM --> KAFKA
  CMP --> KAFKA
  SUB --> KAFKA
  NTF --> KAFKA
  AUD --> KAFKA
  RPT --> KAFKA
  ERP --> KAFKA
  DOC --> S3
  RPT --> S3
  ERP --> EXT["ERPNext / Tally / Zoho / GSP"]
```

**Traffic rule:** all external traffic enters through `GW` (or `RT` for realtime). Services are cluster-internal, reachable only through Kubernetes Services and NetworkPolicies. There is no direct browser/Android-to-service path.

## 4. Service catalog

| Service | Bounded responsibility | External API | Internal API | Events produced | Events consumed | Data owned | Scale unit |
|---|---|---|---|---|---|---|---|
| **GW** | Edge auth, routing, rate limits, versioning, WAF integration | HTTPS REST, WebSocket upgrade | — | — | — | none | Requests/sec, connections |
| **RT** | Realtime fan-out (WebSocket/SSE) | WSS/SSE | — | — | all domain topics | none (Redis presence) | Connections, messages/sec |
| **IAM** | Users, roles, teams, sessions, token exchange | REST `/v1/auth`, `/v1/users` | gRPC `IdentityService` | — | — | users, roles, user_roles, teams, team_members | Requests/sec |
| **DOC** | Evidence metadata, S3 object lifecycle, retention | REST `/v1/attachments` | gRPC `DocumentService` | — | `report.generated` | attachments | Requests/sec, bytes |
| **NTF** | Templates, outbox, provider delivery, receipts | REST admin | gRPC `NotificationService` | `notification.delivery_result` | `notification.requested` | notifications_outbox, templates | Queue lag |
| **AUD** | Immutable audit, idempotency keys, DLQ view | REST `/v1/audit` | gRPC `AuditService` | — | `audit.recorded`, `notification.delivery_result` | audit_log, idempotency_keys | Kafka partitions |
| **SUB** | OCR/LLM extraction, submissions | REST `/v1/submissions` | gRPC `ExtractionService` | `submission.created`, `extraction.completed` | — | submissions | Queue depth, provider quota |
| **MST** | Centres, addresses, models, equipment, change requests | REST `/v1/centres`, `/v1/masters` | gRPC `MasterDataService` | `centre.proposed`, `centre.approved`, `equipment.created` | `submission.created`, `extraction.completed` | centres, addresses, models, equipment, centre_change_requests | Requests/sec |
| **TKT** | Tickets, types, approval, assignment, observations, schedules | REST `/v1/tickets` | gRPC `TicketService` | `ticket.created`, `ticket.approved`, `ticket.assigned`, `ticket.status_changed` | `centre.approved`, `equipment.created`, `material.decided`, `parts.released`, `quotation.issued`, `ticket.completed` | tickets, ticket_events, service_types, approval_rules | Requests/sec |
| **INV** | Materials, locations, ledger, holds, availability | REST `/v1/inventory`, `/v1/materials` | gRPC `InventoryService` | `material.proposed`, `material.decided` | `po.received`, `parts.released` | materials, inventory_transactions, inventory_holds | Requests/sec, DB writes |
| **COM** | Quotations, customer POs, releases, register | REST `/v1/quotations`, `/v1/purchase-orders` | gRPC `CommercialService` | `quotation.issued`, `quotation.approved`, `po.received`, `parts.released` | — | quotations, quotation_lines, purchase_orders, po_lines, delivery_events | Requests/sec, PDF jobs |
| **CMP** | Verification, service reports, feedback, history | REST `/v1/service-reports`, ticket close | gRPC `CompletionService` | `report.generated`, `ticket.completed`, `feedback.recorded` | `equipment.created` | verification_codes, service_reports | Requests/sec, PDF jobs |
| **RPT** | Read models, reports, exports, catalogue sync | REST `/v1/reports`, `/v1/catalogue` | — | `catalogue.published` | most domain events | read models, report_jobs, export_jobs, catalogue_sync_events | Kafka lag, job queue |
| **ERP-CONN** | External ERP/finance/GSP mapping, idempotent sync, webhooks | REST admin, inbound webhook | gRPC `ErpConnectorService` | invoice/payment/sync events | `quotation.*`, `po.*`, `parts.released`, `ticket.completed` | external_refs, sync_checkpoints, reconciliation | External API quota |

**Service count:** 12 domain/edge services from the contract registry + `RT` + `ERP-CONN` = 14 deployables, plus per-service worker deployments. `GW` and `RT` are edge/platform services; `ERP-CONN` is conditional on D-06/OQ-08.

## 5. Communication protocols and contracts

### 5.1 Protocol selection matrix

| Interaction | Protocol | Contract | Why |
|---|---|---|---|
| Android/dashboard → platform | HTTPS REST/JSON | OpenAPI 3.1, OIDC scopes | Universal, offline-friendly request/response, generated clients |
| Realtime push to Android/dashboard | WebSocket (fallback SSE) | AsyncAPI-style channel contract | Server-initiated ticket/notification updates without polling |
| Service → service synchronous | gRPC/protobuf over mTLS | `.proto` files, versioned package | Low latency, strict schema, deadlines, streaming where needed |
| Service → service asynchronous | CloudEvents 1.0 over Kafka/MSK | JSON Schema, schema registry | Decoupling, replay, load leveling, audit trail |
| Inbound third-party callback | HTTPS webhook | OpenAPI + HMAC-SHA256 signature, timestamp, event ID | ERP/GSP/provider callbacks with replay protection |
| Outbound third-party callback | HTTPS webhook | Same | CMS, finance, notification providers |
| ERPNext integration | REST `/api/resource`, whitelisted RPC, webhooks, Frappe hooks in a thin app | OpenAPI-like mapper + Frappe hooks | ERPNext exposes REST; hooks attach to DocType events |
| Human/ops hooks | Service lifecycle hooks (startup/shutdown), CI/CD hooks | Helm hooks, Kubernetes probes | Outbox drain, migration gating, safe shutdown |
| Service discovery | Kubernetes DNS + Service objects | Helm chart labels/selectors | No extra registry unless multi-cluster |

**Port/protocol map (defaults; all internal ports are cluster-only):**

| Plane | Port | TLS | Auth |
|---|---:|---|---|
| Edge REST | 443 | yes | OIDC JWT + scopes |
| Realtime WSS/SSE | 443 | yes | short-lived ticket |
| Internal gRPC | 8443 | mTLS | SPIFFE/JWT-SVID |
| Kafka/MSK | 9093 | yes | IAM/SASL or mTLS |
| PostgreSQL | 5432 | yes | IAM auth/per-service role |
| Redis | 6379 | yes | AUTH/ACL |
| S3 | 443 | yes | IAM/IRSA |
| OTLP | 4317 (gRPC), 4318 (HTTP) | yes | collector token/mTLS |
| ERPNext/Tally/Zoho | 443 | yes | API token/OAuth |

**No GraphQL** — the clients are Android and a server-rendered dashboard; the REST contracts are already frozen and generated. Adding GraphQL would create a second contract surface without a consumer need.

### 5.2 REST contract rules

- OpenAPI **3.1**, `/v1` additive; breaking change creates `/v2` with deprecation and sunset headers.
- Every contract declares `components.securitySchemes`:
  - `oidc`: authorization code + PKCE for dashboard; JWT bearer for Android.
  - `serviceMtls`: mutual TLS for internal callers.
  - `clientCredentials`: OAuth2 client credentials for non-mesh service callers.
- Every operation declares required scopes and error responses (401/403/409/422/429/503).
- Every write accepts `Idempotency-Key`; replay returns the stored response with `Idempotent-Replay: true`.
- Pagination is cursor-based; money is integer paise; timestamps are ISO 8601 UTC; trace ID is `X-Request-ID`.
- Consumer-driven contract tests (Pact or schema tests) run in each service pipeline; the committed snapshot is the breaking-change evidence.

### 5.3 Event contract rules

- CloudEvents 1.0 envelope; type names from the frozen registry; `source` is the service; `subject` is the aggregate ID.
- At-least-once delivery; consumers idempotent by `(consumer, event.id)`; ordering by aggregate key; no cross-key ordering.
- Schema compatibility: backward-transitive; a breaking payload change creates `.v2` with dual publish.
- Transactional outbox per service; dispatcher with retries, exponential backoff, DLQ and replay (7 days).
- PII rule: no verification code, token, full contact data or signature in any event.
- 13 blocked families must be unblocked by D-01/D-02/D-03/D-04/D-06/D-07 before they are emitted; a blocked family is not a reason to bypass the registry.
- `ERP-CONN` invoice, payment and sync events are **new families** not present in the current 22; they must be added to the registry with schemas, producers and consumers before emission. Do not reuse a domain event name for a finance concept.

### 5.4 Realtime contract

- Client authenticates at `GW`, obtains a short-lived (60 s) realtime ticket, then connects to `RT` over WSS.
- Channels are authorized: `user:{id}`, `role:{role}`, `ticket:{id}`, `centre:{id}`; the ticket encodes the allowed channels.
- `RT` consumes Kafka topics; no service pushes directly to a socket.
- Resume from `Last-Event-ID`; replay window 5 minutes; slow consumers are disconnected with a backpressure signal.
- Redis stores presence and connection counts; `RT` is horizontally scalable without sticky sessions because Kafka consumer groups rebalance.

### 5.5 Webhook contract

- Inbound: `POST /v1/webhooks/{provider}` at `GW` → `ERP-CONN`/`NTF`.
- Headers: `X-Signature: sha256=<hmac>`, `X-Timestamp`, `X-Event-Id`; reject >5 minutes skew, replayed event IDs and unknown providers.
- Validate schema, persist the raw event, process idempotently, return `202`; failures go to DLQ with operator alert.
- Outbound: sign with a per-consumer secret, retry with backoff for 24 hours, expose delivery status.

### 5.6 Hooks and extension points

| Hook type | Where | Contract / control |
|---|---|---|
| ERPNext/Frappe DocType hooks | Thin custom app inside `ERP-CONN` | `doc_events` (`before_insert`, `on_submit`, `on_cancel`), `scheduler_events`, `override_whitelisted_methods`; no core patches |
| Service lifecycle hooks | Every service | Startup readiness, graceful shutdown, outbox drain before exit, migration gate |
| Deployment hooks | Helm | Pre-install/pre-upgrade migration Job, post-install smoke test, rollback hook |
| CI/CD hooks | Every pipeline | Contract/schema compatibility, security scan, image sign, deploy gate |
| Webhook subscriptions | `ERP-CONN`, `NTF` | Signed inbound/outbound webhooks; no arbitrary code execution from a payload |
| Provider adapters | `NTF`, `SUB`, `DOC` | SMTP/SMS/WhatsApp provider REST, OpenAI-compatible LLM REST, S3 API, OTLP export |

**Other standard protocols in use:** HTTPS/REST for providers, S3 API for object storage, SMTP for email, OTLP for telemetry, OIDC for identity, and Kubernetes DNS/Service for discovery. No custom binary protocol is introduced.

### 5.7 Critical flow

```mermaid
sequenceDiagram
  autonumber
  actor ENG as Field engineer
  participant APP as Android
  participant GW as API Gateway
  participant COM as COM service
  participant INV as INV service
  participant K as Kafka
  participant NTF as NTF service
  participant RT as Realtime service
  ENG->>APP: Create quotation at site
  APP->>GW: POST /v1/quotations (JWT + Idempotency-Key)
  GW->>GW: Validate JWT, scope com:write, rate limit
  GW->>COM: gRPC CreateQuotation (deadline 300 ms)
  COM->>COM: Validate ticket, GST, totals in paise
  COM->>COM: Persist quotation + outbox event atomically
  COM-->>GW: Quotation number
  GW-->>APP: 201 + Location
  COM->>K: quotation.issued
  K->>NTF: notification.requested
  K->>RT: quotation.issued
  RT-->>APP: WSS event quotation.issued
  Note over COM,K: Outbox + idempotent consumer; no dual write
```

## 6. Security architecture

| Layer | Control |
|---|---|
| Edge | WAF, TLS 1.2+, DDoS protection, request size limits, IP/geo policy, bot protection |
| User auth | OIDC authorization code + PKCE (dashboard); OIDC/JWT bearer (Android); short-lived access tokens; refresh rotation; device binding where supported |
| Service auth | SPIFFE/SPIRE identities or service-mesh mTLS; short-lived JWT-SVIDs; no static shared keys in production (ADR-004) |
| Authorization | OAuth2 scopes per service + role-based policy; deny by default; actor and service identity propagated in headers/claims |
| Gateway | JWT signature/issuer/audience validation, scope enforcement, rate limits, routing, request IDs, schema validation |
| Service mesh | mTLS everywhere, retries, timeouts, circuit breaking, traffic split, authorization policy |
| Secrets | AWS Secrets Manager + External Secrets Operator; KMS encryption; rotation; no secrets in env/images/repo |
| Webhooks | HMAC-SHA256, timestamp skew, replay cache, idempotency, allowlist where possible |
| Data | Classification, field-level encryption for sensitive fields, PII minimization, retention/deletion, DPDP notice |
| Audit | Every governed action emits `audit.recorded` with actor, service, before/after, request ID; immutable store |
| Supply chain | Signed images (cosign), SBOM, vulnerability scan, admission policy, pinned base images |
| Rate limits | Gateway per IP/user/route; Redis token bucket; per-tenant quotas; 429 with Retry-After |
| Multi-tenancy | ADR-001 single tenant now; `tenant_id` is a future ADR, not a silent field |

**Transport security**

| Transport | Authentication | Encryption | Authorization |
|---|---|---|---|
| HTTPS REST | OIDC JWT / service token | TLS 1.2+ | Gateway scopes + service policy |
| WSS/SSE | Short-lived realtime ticket | TLS 1.2+ | Channel ACL (`user/role/ticket/centre`) |
| gRPC | mTLS/SPIFFE or JWT-SVID | TLS 1.3/mTLS | Per-method scope + service identity |
| Kafka/MSK | IAM/SASL or mTLS | TLS | Per-topic ACL per service |
| Webhooks | HMAC-SHA256 + timestamp | TLS 1.2+ | Provider secret + replay cache |
| S3 | IAM role / IRSA | SSE-KMS in transit and at rest | Bucket policy + presigned URL scope |
| PostgreSQL | IAM auth or per-service role | TLS | Schema/database grants only |
| Redis | AUTH/ACL | TLS | Per-service key prefixes |
| OTLP | Collector token/mTLS | TLS | Collector endpoint policy |
| ERPNext/Frappe | API key + secret or OAuth | TLS | Least-privilege role; private network/allowlist |

**Scope map:** `iam:read`, `iam:admin`, `mst:read`, `mst:write`, `tkt:read`, `tkt:write`, `tkt:approve`, `inv:read`, `inv:write`, `inv:approve`, `com:read`, `com:write`, `com:approve`, `cmp:verify`, `cmp:complete`, `rpt:read`, `realtime:subscribe`, `erp:sync`. Service clients receive only the scopes their contract requires.

## 7. Data architecture

### 7.1 Ownership

- **Database/schema per service.** No shared tables, no cross-service joins, no shared DB credentials.
- Each service has its own migration job and schema version table; migrations are expand/contract and backward-compatible during rollout.
- `MST` owns centres/equipment; `TKT` owns tickets; `INV` owns stock; `COM` owns quotations/POs; `CMP` owns verification/reports; `DOC` owns attachment metadata; `NTF` owns delivery; `AUD` owns audit/idempotency; `SUB` owns submissions; `IAM` owns identity.
- `RPT` owns read models only; it never writes a source-of-truth table.
- `ERP-CONN` owns mapping/checkpoint tables only; it never owns a financial ledger.

### 7.2 Consistency

| Workflow | Consistency | Mechanism |
|---|---|---|
| Ticket approval | Strong within TKT | Local transaction + outbox |
| Material approval | Strong within INV | Row-level lock/serializable per material + ledger append |
| Quotation → PO → parts release | Saga across COM/INV | Choreography: `quotation.approved` → `po.received` → `parts.released`; compensation on rejection |
| Invoice request → finance | Eventual | Outbox → ERP-CONN → external idempotent create → status event |
| Audit | Eventual | `audit.recorded` stream; AUD deduplicates by event ID |
| Reports | Eventual | RPT consumes events into read models; freshness SLO |

- Every write carries an idempotency key; every event consumer stores processed IDs; every external call has an `external_ref`.
- Compensation examples: release rollback creates a reversing stock movement, never deletes the original; a rejected PO releases held stock; a failed invoice marks the booking for reconciliation, not silent retry.
- No distributed transaction (2PC). A saga/orchestrator (Temporal or a lightweight workflow table) is introduced only for the quotation/PO/invoice chain if choreography becomes unreadable.

### 7.3 Data migration

1. Add the new service schema and dual-write through the outbox while the monolith remains authoritative.
2. Backfill from the monolith with a deterministic, resumable job; compare row counts and checksums.
3. Shadow-read the new service; compare responses.
4. Cut reads, then writes, behind a feature flag; keep the monolith read-only for the domain.
5. Reconcile daily for 7 days; delete the old path only after two clean reconciliation cycles.

### 7.4 ERP/finance boundary

If D-06/OQ-08 selects an external ERP or finance system:

- **Only `ERP-CONN` talks to it.** No domain service holds ERP credentials or calls ERPNext/Tally/Zoho directly.
- **Outbound:** REST `/api/resource`, whitelisted RPC or the finance vendor's REST API; a thin Frappe custom app provides idempotent upsert/lookup and DocType hooks (`doc_events`, `scheduler_events`).
- **Inbound:** signed webhooks for invoice/payment status; `ERP-CONN` writes `external_refs` and emits status events.
- **Ownership:** the §7.3 matrix applies; ERP owns invoices/payments/GL, Anita owns operational masters, tickets, stock ledger and quotations/POs. No dual-write, no shared tables.
- **Failure:** ERP downtime never blocks parts release; requests queue in the outbox and reconcile.

## 8. Scaling model — horizontal and vertical

| Service | Scale unit | Min/Max replicas | Horizontal trigger | Vertical lever | Bottleneck at 10× | Degradation mode |
|---|---|---:|---|---|---|---|
| GW | RPS / connections | 3–20 | CPU > 65%, RPS | Larger nodes, TLS offload | TLS/CPU, connection churn | 429 + static maintenance page |
| RT | Connections | 3–30 | Connections > 10k/pod | More memory, Redis cluster | Fan-out, Redis pub/sub | Shed realtime, fall back to polling |
| IAM | RPS | 2–10 | CPU > 70% | DB class, cache | DB reads, token issuance | Cache tokens, queue admin writes |
| DOC | RPS / bytes | 2–12 | CPU/S3 latency | S3 transfer, node IO | S3 throttling, large uploads | Queue uploads, presigned direct-to-S3 |
| NTF | Queue lag | 2–20 | Kafka lag > 1k | Provider throughput | SMS/email provider rate | Queue-and-notify, backoff |
| AUD | Partitions | 2–12 | Lag/partitions | DB write class | Append-only DB writes | Batch writes, drop non-critical fields? (never audit) |
| SUB | Queue depth | 2–20 | Lag, provider quota | CPU/GPU, provider tier | OCR/LLM latency | Queue extraction, serve last extraction |
| MST | RPS | 2–10 | CPU > 70% | Read replica, cache | DB reads | Read replica + cache |
| TKT | RPS | 3–15 | CPU > 70%, queue | DB class | DB writes | Queue writes, read-only mode |
| INV | RPS / DB writes | 3–15 | DB CPU > 70% | DB class, partition by material | Row contention, DB writes | Backpressure, reject non-critical adjustments |
| COM | RPS / PDF jobs | 2–12 | CPU, PDF queue | PDF worker pool | PDF generation | Async PDF, return reference |
| CMP | RPS / PDF jobs | 2–12 | CPU, PDF queue | PDF worker pool | Report generation | Async report, notify when ready |
| RPT | Job/event lag | 2–20 | Lag, job queue | Read replica, columnar store | Heavy queries | Serve stale read model, defer exports |
| ERP-CONN | External quota | 2–8 | Queue, 429s | External tier | ERPNext/Tally rate limits | Queue + retry, reconciliation |

**System-level scaling rules**

- **Horizontal:** HPA on CPU/RPS for stateless services; KEDA on Kafka lag/queue depth for NTF/AUD/SUB/RPT/ERP-CONN; custom metrics for WebSocket connections on RT. Pods are stateless; no sticky sessions.
- **Vertical:** per-service resource requests/limits, node pools (general, memory-heavy for RPT, CPU-heavy for SUB/PDF), DB instance class, Kafka partition count, Redis node type. Vertical scaling is bounded by the next bottleneck, so pair it with read replicas/partitioning.
- **Database:** PgBouncer per service; read replicas for MST/RPT; partition `inventory_transactions` and `audit_log` by time; archive to S3.
- **Kafka:** topic partitions sized to consumer parallelism; ordering key preserves per-aggregate order; DLQ per consumer.
- **Vertical boundaries:** pod CPU/memory requests and limits; Python worker count per pod (`WEB_CONCURRENCY`); node instance families (general, compute-heavy for SUB/PDF, memory-heavy for RPT); DB instance class, storage IOPS and read replicas; Kafka broker size/partitions/tiered storage; Redis node type/cluster mode. Vertical scaling is bounded by the next bottleneck, so always pair it with horizontal capacity and load tests.
- **Load tests:** 2× NFR-10 for 1 hour; per-service SLOs; chaos tests for broker/DB/provider failure.

## 9. Deployment model — standalone deployable checklist

Every service must ship as an independent unit. A service is **not** standalone-deployable until all of these exist:

| # | Requirement | Evidence |
|---|---|---|
| 1 | Container image, immutable digest, signed | CI image pipeline |
| 2 | Helm chart + per-environment values | `deploy/helm/<service>` |
| 3 | Own config + secrets, no shared `.env` | External Secrets + KMS |
| 4 | Own database/schema + migration Job | Alembic per service |
| 5 | `/health`, `/ready`, `/metrics` with probes | Kubernetes manifests |
| 6 | OpenAPI 3.1 with security schemes | committed contract |
| 7 | Event schemas + consumer manifests | registry + CI |
| 8 | SLO, alert rules, dashboard | observability pack |
| 9 | Runbook + rollback procedure | ops runbook |
| 10 | Contract tests + load test | CI evidence |
| 11 | NetworkPolicy, ServiceAccount, PDB, HPA/KEDA | Helm templates |
| 12 | One-command deploy and rollback | Argo CD/Rollouts or Helm |

**Repository layout (target):**

| Path | Contents |
|---|---|
| `services/<service>/app/` | Service code, no imports from another service's package |
| `services/<service>/migrations/` | Private schema migrations |
| `services/<service>/tests/` | Unit, contract and integration tests |
| `services/<service>/Dockerfile` | Reproducible image, non-root, pinned base |
| `contracts/openapi/<service>.yaml` | REST contract + security schemes |
| `contracts/proto/<service>.proto` | gRPC contract, versioned package |
| `contracts/events/<event>.schema.json` | CloudEvents payload schema |
| `deploy/helm/<service>/` | Standalone chart + values per environment |
| `runbooks/<service>.md` | SLO, alerts, rollback, on-call |

**Umbrella chart:** an environment chart deploys all services with pinned versions; each service also deploys alone for its own pipeline. Canary/blue-green for stateless services; expand/contract for DB migrations; feature flags for cutover.

**Environments:** dev, test, staging, prod; India `ap-south-1`, backup `ap-south-2`; no production data outside prod; two-person apply for staging/prod.

## 10. Observability and SLOs

| Signal | Standard |
|---|---|
| Tracing | OTel SDK per service; W3C `traceparent` across REST, gRPC, Kafka headers and webhooks; collector → Tempo/Jaeger |
| Metrics | RED (rate, errors, duration) per route; USE per pod; Kafka lag; outbox age; DLQ depth; DB pool saturation |
| Logs | Structured JSON, request/trace IDs, no PII; Loki |
| Audit | `audit.recorded` events; immutable store; 8-year retention |
| SLOs | Gateway p95 < 50 ms; IAM p95 < 100 ms; MST/TKT/INV p95 < 200 ms; COM/CMP p95 < 300 ms; event propagation p95 < 2 s; notification delivery < 5 min; availability 99.5% (NFR-06) |
| Alerts | SLO burn rate, outbox age, DLQ > 0, consumer lag, 5xx rate, DB saturation, certificate expiry |

## 11. Failure modes and degradation

| Failure | Detection | Behavior | Recovery |
|---|---|---|---|
| Gateway down | Health/5xx | WAF serves static 503; no data loss | Rollback/scale gateway |
| Service down | Readiness/5xx | Gateway circuit-breaks; callers use cached/read fallback where defined | Restart/rollback; outbox replays |
| Database down | Connection errors | Service returns 503; no partial writes | Failover; restore; replay outbox |
| Kafka lag | Consumer lag alert | Scale consumers; backpressure producers | KEDA scale; replay DLQ |
| Duplicate event | Event ID check | Consumer ignores duplicate; audit logs it | No action |
| ERP/finance down | Timeout/5xx | ERP-CONN queues; parts release unaffected; operator alert | Retry/reconcile |
| Redis down | Connection errors | Rate limits fail closed at gateway; RT degrades to polling | Failover; reconnect |
| Region failure | Health/route | DNS/DR to `ap-south-2`; RPO ≤ 15 min, RTO ≤ 4 h | DR runbook |
| Poison event | DLQ | Parked with payload hash; alert | Inspect, fix, replay |

## 12. Migration plan — strangler, not big bang

| Phase | Scope | Duration (indicative) | Exit criteria |
|---|---|---:|---|
| **0 — Platform foundation** | Gateway, OIDC, SPIFFE/mesh, Kafka/MSK + schema registry, Redis, S3 adapter, per-service DB pattern, service template, observability, CI/CD, contract security schemes | 10–14 weeks | A sample service deploys alone with mTLS, JWT scopes, outbox, SLO, rollback; Gate 0 staging/restore **closed** |
| **1 — Leaf services** | AUD, DOC, NTF (low coupling) | 6–8 weeks | Each service owns its tables; monolith calls it through the gateway; events flow; no dual-write |
| **2 — Identity and intake** | IAM (with facade), SUB, MST | 8–12 weeks | Auth and masters served by services; monolith uses service contracts; data reconciled |
| **3 — Core workflow** | TKT, INV, COM, CMP | 12–16 weeks | Ticket, stock, quotation/PO/release, verification/report flows run as services; saga verified |
| **4 — Read and external** | RPT, ERP-CONN (if D-06) | 6–10 weeks | Read models fresh; finance integration idempotent; catalogue sync |
| **Total** | 14 deployables | **9–15 months, 2–3 teams** | Production cutover per service; monolith reduced to a facade/retired |

**Sequencing rationale:** leaf services first to prove the platform without blocking business flows; IAM early because every service depends on it; core workflow later because it carries the transactional risk; RPT/ERP last because they are consumers of the stable domain events.

**Parallel business delivery:** R1.2 (`INV` commercial fields, `COM` quotations/PO, `CMP` report) can ship on the monolith/contract boundary while Phase 0 runs. Do not block revenue features on the full migration. Extract `INV`/`COM`/`CMP` after R1.2 stabilizes.

**Kill switch:** gateway routes can point a domain back to the monolith; the monolith remains deployable until two clean reconciliation cycles after the last service cutover.

## 13. Findings resolution matrix

| Finding | Resolution | Phase | Exit evidence |
|---|---|---|---|
| DR-01 monolith deployment | Per-service image/chart/migration/probes; strangler extraction | 0–4 | Each service deploys alone; rollback proven |
| DR-02 no gateway | Kong/Envoy/NGINX/APISIX with OIDC, scopes, rate limits, WAF | 0 | Gateway routes all external traffic; auth tests pass |
| DR-03 no service identity | SPIFFE/SPIRE or mesh mTLS + short-lived tokens | 0 | mTLS enforced; static keys absent in prod |
| DR-04 no contract security | Add `securitySchemes`/`security` to all 12 contracts | 0 | Contract CI validates security metadata |
| DR-05 no realtime | RT with WSS/SSE, Kafka fan-out, channel auth | 1 | Ticket update push < 2 s; reconnect/resume tested |
| DR-06 no RPC | gRPC/protobuf for internal calls; deadlines/retries | 1–2 | gRPC contract tests; p95 within SLO |
| DR-07 no webhook edge | HMAC/timestamp/replay/idempotency webhook receiver | 1/4 | Signed webhook E2E; replay rejected |
| DR-08 no event runtime | Kafka/MSK, outbox, dispatcher, DLQ, schema registry | 0–1 | Event replay test; DLQ alert; 0 lost events |
| DR-09 shared database | DB/schema per service, per-service migrations/roles | 1–4 | No cross-service DB grants/joins |
| DR-10 local disk | S3 adapter, signed URLs, lifecycle | 0 | Evidence survives pod restart; stateless pods |
| DR-11 no scaling policy | HPA/KEDA per service, PDB, node pools | 0–1 | 2× load test for 1 h |
| DR-12 in-process limits | Redis/ElastiCache or gateway quotas | 0 | Distributed limit test across replicas |
| DR-13 no observability stack | OTel collector, Prometheus/Grafana/Tempo/Loki | 0 | Per-service RED + trace + SLO alerts |
| DR-14 Gate 0 NO-GO | Staging deploy + managed-cloud restore + re-score | 0 | Gate 0 GO |
| DR-15 no consumer contracts | Pact/schema tests per service | 0–1 | Compatibility report per release |
| DR-16 no saga runtime | Choreography + compensation; orchestrator if needed | 3 | Quotation/PO/release/invoice failure drills |
| DR-17 test env drift | Hermetic test settings; `.env` isolation | Immediate | Tests pass with/without `.env` |
| DR-18 Windows path bug | `.as_posix()` in registry checks; Windows CI smoke | Immediate | Checks pass on Windows and Linux |

## 14. Cost, risk and honest trade-off

**Indicative effort:** platform foundation 10–14 weeks; extraction 2–4 weeks per service × 14, parallelized across 2–3 teams; **9–15 months** to full target. Ongoing platform engineering 1–2 FTE, plus per-service on-call. This is materially more than the 20–30 person-weeks for the R1.2 slice on the monolith.

**Why it may still be right:** independent deployability, blast-radius isolation, per-service scaling, protocol contracts and organizational autonomy. **Why it may be wrong:** at 500 users/2,000 tickets per month, the monolith plus modular boundaries already meets the scale; microservices add network partitions, distributed consistency and operational load. The directive is a strategic choice, not a capacity requirement. If the platform team cannot be funded, a modular monolith remains the lower-risk path; the architecture below is the target, not a Big Bang mandate.

**Top risks**

| Risk | Mitigation |
|---|---|
| Distributed monolith (services still coupled) | Enforce DB-per-service, no shared tables, async-first; architecture tests |
| Data inconsistency | Outbox, idempotency, sagas, reconciliation, no 2PC |
| Operational overload | Platform team, service template, SRE, progressive delivery |
| Latency regression | gRPC internal, caching, read replicas, SLOs |
| Security surface growth | Zero trust, mTLS, scopes, WAF, supply-chain controls |
| Migration fatigue | Strangler, leaf-first, kill switch, parallel R1.2 delivery |
| Gate 0 remains NO-GO | Close staging/restore before production; sandbox only |

## 15. Re-validation conclusion

1. **ERPNext:** the decision stands — do not replay ERPNext modules; do not replatform. If finance is funded (D-06), integrate it through `ERP-CONN` as an external service, with REST/webhooks, idempotent mapping and reconciliation. Microservices make this boundary cleaner, not broader.
2. **Microservices:** technically feasible and contract-ready, but **not production-ready**. The dry run found 16 architecture findings (5 blockers) and Gate 0 is NO-GO. The correct move is a platform foundation + strangler extraction, not a big-bang rewrite.
3. **Business delivery:** R1.2 remains the priority; ship it on the current contract boundary while the platform foundation is built. Extract `INV`/`COM`/`CMP` after R1.2 stabilizes.
4. **Go/No-Go:** **NO-GO for production microservices** until DR-01/02/03/08/14 are closed and Gate 0 is GO; **CONDITIONAL GO for a sandbox PoC** after the platform template, gateway, identity and event bus are in place.

## Appendix A — Per-service standalone checklist (repeat per service)

| Area | Required artifact |
|---|---|
| API | OpenAPI 3.1 with security schemes, examples, error catalogue |
| Internal API | `.proto` with versioned package, deadlines, retry policy |
| Events | CloudEvents schema, producer/consumer manifest, ordering key, idempotency |
| Data | Schema, migration job, backup/restore, retention, no shared grants |
| Runtime | Image digest, Helm chart, probes, PDB, HPA/KEDA, NetworkPolicy |
| Security | ServiceAccount, scopes, secrets refs, mTLS identity, audit events |
| Observability | RED metrics, trace propagation, dashboard, SLO, alerts |
| Operations | Runbook, rollback, load test, chaos test, on-call owner |
| Contracts | Consumer tests, compatibility report, deprecation policy |
| Docs | Service README, ownership, data classification, decision log |

## Appendix B — Contract examples

**REST (OpenAPI 3.1, excerpt):**

```yaml
paths:
  /v1/quotations:
    post:
      security:
        - oidc: [com:write]
      parameters:
        - name: Idempotency-Key
          in: header
          required: true
          schema: { type: string, maxLength: 120 }
      requestBody:
        required: true
        content:
          application/json:
            schema: { $ref: '#/components/schemas/CreateQuotation' }
      responses:
        '201': { description: Created }
        '401': { description: Unauthenticated }
        '403': { description: Forbidden }
        '409': { description: Idempotency conflict }
        '422': { description: Validation error }
        '429': { description: Rate limited }
components:
  securitySchemes:
    oidc:
      type: oauth2
      flows:
        authorizationCode:
          authorizationUrl: https://idp.example/authorize
          tokenUrl: https://idp.example/token
          scopes:
            com:write: Create and issue quotations
```

**gRPC (protobuf, excerpt):**

```proto
syntax = "proto3";
package anita.tkt.v1;

service TicketService {
  rpc GetTicket(GetTicketRequest) returns (Ticket);
  rpc ApproveTicket(ApproveTicketRequest) returns (Ticket);
}

message GetTicketRequest { string ticket_id = 1; }
message ApproveTicketRequest { string ticket_id = 1; string actor_id = 2; string reason = 3; }
```

**CloudEvent (excerpt):**

```json
{
  "specversion": "1.0",
  "id": "018f6b2c-6b1a-7c3e-9a0f-2f4a1c8d9e10",
  "type": "quotation.issued",
  "source": "anita/com",
  "subject": "quotation/018f6b2c-...",
  "time": "2026-12-05T09:15:00Z",
  "datacontenttype": "application/json",
  "data": {
    "quotation_id": "018f6b2c-...",
    "ticket_id": "018f6b2c-...",
    "centre_id": "018f6b2c-...",
    "total_paise": 1250000,
    "currency": "INR",
    "status": "issued"
  }
}
```

**WebSocket (subscribe, excerpt):**

```json
{
  "op": "subscribe",
  "channels": ["ticket:018f6b2c-...", "user:018f6b2c-..."],
  "ticket": "<short-lived-realtime-ticket>"
}
```

**Inbound webhook (headers):**

```
POST /v1/webhooks/finance HTTP/1.1
Host: api.example
Content-Type: application/json
X-Event-Id: evt_018f6b2c
X-Timestamp: 2026-12-05T09:15:00Z
X-Signature: sha256=<hex hmac of timestamp + raw body>
```

## Appendix C — Protocol/security acceptance checklist

- [ ] Every external route is behind the gateway; no direct service ingress.
- [ ] Every service-to-service call is mTLS/SPIFFE authenticated and authorized by scope.
- [ ] Every OpenAPI contract declares security schemes and required scopes.
- [ ] Every write is idempotent; every consumer deduplicates by event ID.
- [ ] Every event is in the registry, schema-compatible and trace-correlated.
- [ ] Every webhook is HMAC-signed, timestamp-checked and replay-protected.
- [ ] Every service has health/readiness/metrics and an SLO.
- [ ] Every service deploys and rolls back alone.
- [ ] No static shared secret exists in a production path.
- [ ] No cross-service database access exists.
- [ ] Every migration is expand/contract and reversible.
- [ ] Every service has a runbook and an owner.
