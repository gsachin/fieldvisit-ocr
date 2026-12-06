> **Lens:** Architect + TPO · **Decided by:** Architect, gated by TPO on feasibility · **Inputs:** `00-product-intent.md`, `01-brd.md`, `02-use-cases-workflows.md`, `03-data-state-analysis.md`, `05-modularization.md`, ADR-015…021 · **Engagement:** Brownfield

# Architecture & Orchestration — Anita Field Service

## 1. Overall System Architecture

```mermaid
flowchart TB
  subgraph CH[Channels]
    AND[Android field app]
    DASH[Next.js operations console]
  end
  subgraph EDGE[Edge]
    GW[API Gateway<br/>OIDC/JWT, rate limits]
    RT[Realtime Gateway<br/>WebSocket/SSE]
  end
  subgraph CORE[Core modules]
    MST[MOD-01 Master data]
    TKT[MOD-02 Service workflow]
    INV[MOD-03 Inventory]
    COM[MOD-04 Commercial]
    CMP[MOD-05 Completion/reports]
    INT[MOD-06 Integration foundation]
    ERP[MOD-07 Finance connector<br/>conditional]
  end
  subgraph DATA[Data]
    PG[(PostgreSQL per service)]
    K[(Kafka/CloudEvents)]
    S3[(S3 evidence)]
    R[(Redis)]
  end
  AND --> GW
  DASH --> GW
  AND -.-> RT
  GW --> MST
  GW --> TKT
  GW --> INV
  GW --> COM
  GW --> CMP
  MST --> PG
  TKT --> PG
  INV --> PG
  COM --> PG
  CMP --> PG
  TKT --> INT
  INV --> INT
  COM --> INT
  CMP --> INT
  INT --> K
  INT --> S3
  RT --> K
  RT --> R
  ERP --> K
  ERP --> EXT[ERP/Finance/GSP]
```

**Boundaries:** channels talk only to the gateway; each module owns its schema and exposes `/v1` + events; cross-module state moves through `MOD-06` (outbox/events), not shared tables. External finance is behind `MOD-07`; ERPNext/Tally/Zoho is never a module inside Anita.

## 2. Per-Module Component Flows

### Component Flow — MOD-01 Master Data

```mermaid
flowchart LR
  API[MST API] --> SVC[MasterDataService] --> DB[(centres/equipment/models)]
  SVC --> EVT[Outbox] --> BUS[(Kafka)]
  SVC --> AUD[Audit]
```

- **API:** validates centre/equipment/CRM IDs and change requests.
- **Service:** versioning, duplicate matching, approval application.
- **DB:** owned master tables; no ticket/stock writes.
- **Outbox/audit:** `centre.*`, `equipment.created`; before/after audit.

### Component Flow — MOD-02 Service Workflow

```mermaid
flowchart LR
  API[TKT API] --> SVC[TicketService] --> DB[(tickets/events/types)]
  SVC --> GATE[Completion gate client]
  SVC --> EVT[Outbox] --> BUS[(Kafka)]
```

- **API:** create/assign/approve/status/observations.
- **Service:** lifecycle transitions, per-type rules, assignment.
- **DB:** tickets/events/service types/approval rules.
- **Gate client:** calls CMP; no direct verification/report writes.

### Component Flow — MOD-03 Inventory

```mermaid
flowchart LR
  API[INV API] --> SVC[InventoryService] --> DB[(materials/transactions/holds)]
  SVC --> PROJ[Availability projection]
  SVC --> EVT[Outbox] --> BUS[(Kafka)]
```

- **API:** master, availability, barcode, propose/approve.
- **Service:** ledger direction, serials, holds, negative-stock override.
- **Projection:** derived/reconcilable balances.
- **Outbox:** material events.

### Component Flow — MOD-04 Commercial

```mermaid
flowchart LR
  API[COM API] --> SVC[CommercialService] --> DB[(quotations/POs/releases)]
  SVC --> GST[GST calculator]
  SVC --> PDF[PDF worker] --> S3[(S3)]
  SVC --> EVT[Outbox] --> BUS[(Kafka)]
```

- **API:** quote/issue/send/PDF/PO/approve/release/register.
- **Service:** status machines, thresholds, PO validation, release decision.
- **GST/PDF:** pure calculation; versioned template.
- **Outbox:** `quotation.*`, `po.received`, `parts.released`.

### Component Flow — MOD-05 Completion & Reports

```mermaid
flowchart LR
  API[CMP API] --> GATE[CompletionGate]
  API --> VER[VerificationService]
  API --> REP[ReportService] --> PDF[PDF worker] --> S3[(S3)]
  GATE --> DB[(tickets/materials/reports)]
  API --> EVT[Outbox] --> BUS[(Kafka)]
```

- **Gate:** pure evaluator over ticket/material/report/verification.
- **Verification:** HMAC code, attempts, expiry, reissue.
- **Report:** immutable snapshot, number/version, PDF.
- **Outbox:** `ticket.completed`, `report.generated`, `feedback.recorded`.

### Component Flow — MOD-06 Integration Foundation

```mermaid
flowchart LR
  OUT[Outbox dispatcher] --> K[(Kafka)]
  K --> CON[Consumers]
  NTF[Notification dispatcher] --> PROV[Email/SMS/WhatsApp]
  MAP[External refs/reconciliation] --> EXT[External systems]
```

- **Outbox dispatcher:** retries, DLQ, replay, idempotency.
- **Notification dispatcher:** templates, provider result, receipts.
- **Mapping/reconciliation:** external refs for any connector.

### Component Flow — MOD-07 Finance Connector (conditional)

```mermaid
flowchart LR
  API[Connector API] --> MAP[External refs]
  MAP --> ERP[ERPNext/Tally/Zoho]
  ERP --> WEBHOOK[Webhook receiver]
  WEBHOOK --> K[(Kafka)]
```

- **Only MOD-07 holds finance credentials.**
- **Idempotent create/lookup; webhook status; reconciliation.**
- **No domain service calls finance directly.**

## 3. Orchestration Strategy

**Chosen pattern:** **event-driven choreography with synchronous request/response inside a module**, plus a **saga/compensation** for quotation → PO → release → invoice.

**Why it fits:** field capture is request/response; material/quote/PO/report state changes are naturally events; the outbox gives at-least-once delivery and replay; the commercial chain crosses modules and needs explicit compensation. The team already has FastAPI/Postgres/outbox primitives; no workflow engine is needed yet.

| Pattern | Fits | Doesn't fit |
|---|---|---|
| Synchronous API orchestration | short reads/validations within a module | long commercial chain, partial failure |
| Event-driven choreography | domain state propagation, audit, replay | atomic multi-step outcomes |
| Saga (orchestrated/choreographed) | quote→PO→release→invoice compensation | simple single-module flows |
| Message queue / worker | PDF, notifications, imports, report generation | user-facing synchronous reads |
| Workflow engine | long human approvals with timers | overkill at current scale |
| Batch/ETL | imports, reconciliation, exports | real-time field capture |

```mermaid
sequenceDiagram
  participant ENG as Engineer
  participant COM as MOD-04
  participant K as Kafka/outbox
  participant INV as MOD-03
  participant NTF as MOD-06
  ENG->>COM: issue quotation + PO
  COM->>K: quotation.issued / parts.released
  K->>INV: release lines
  INV-->>K: material.decided / blocked
  K->>NTF: notification.requested
  alt INV blocked
    K->>COM: release_blocked
    COM-->>ENG: actionable next step
  else INV accepted
    K->>COM: release accepted
    COM-->>ENG: released
  end
```

Failure/compensation paths honor SM-02/SM-03 in `03-data-state-analysis.md`; no distributed transaction is assumed.

## 4. Build vs Buy

| Component | Options | Decision | Rationale |
|---|---|---|---|
| Auth/identity | existing JWT/service key / OIDC IdP | OIDC IdP + gateway validation | commodity; ADR-004/015; no password/session build-out |
| API gateway | Istio ingress / Envoy Gateway / Kong / NGINX | Istio ingress gateway | one control plane with mesh; ADR-015 |
| Event broker | MSK Serverless / MSK provisioned / SNS-SQS | MSK Serverless + Glue registry | ADR-017; managed at current scale |
| Cache/realtime | ElastiCache Redis / in-process | ElastiCache Redis | quotas/presence need shared state; ADR-018 |
| Realtime fan-out | Centrifugo / custom WS / managed | Centrifugo | proven fan-out; ADR-019 |
| Observability | managed Prom/Grafana/X-Ray / self-hosted | managed stack | small team; ADR-020 |
| Deployment | Argo CD/Rollouts / plain Helm | Argo | GitOps/canary; ADR-021 |
| PDF/report | in-house worker / vendor | in-house worker + template | content is Anita-specific; low volume |
| ERP/finance | ERPNext Accounts / Tally/Zoho / build GL | external finance connector | never build a GL; D-06 decides |

## 5. Scale & Bottleneck Analysis

| Module | Scale profile | Scale unit | Scaling trigger | Saturation limit | Bottleneck at 10× | Degradation mode |
|---|---|---|---|---|---|---|
| MOD-01 Master Data | stateless API | instance | CPU >70% for 5 min | 500 conn/instance | DB reads on centre/equipment search | read replica + cache; queue writes |
| MOD-02 Service Workflow | stateless API | instance | CPU >70% / queue depth | 500 conn/instance | ticket DB writes / approval contention | queue writes; read-only queue |
| MOD-03 Inventory | write-heavy API | instance | DB CPU >70% | 300 writes/s per DB | row contention on material/location | backpressure; reject non-critical adjustments |
| MOD-04 Commercial | PDF/CPU mixed | instance + PDF worker | CPU/PDF queue | 200 PDF/min per worker | PDF generation and GST computation | async PDF; return reference |
| MOD-05 Completion | PDF/CPU mixed | instance + worker | CPU/PDF queue | 200 PDF/min per worker | report PDF and snapshot size | async report; notify when ready |
| MOD-06 Integration | event/queue | partition/consumer | Kafka lag >1k | partition throughput | outbox/consumer lag | scale consumers; DLQ; replay |
| MOD-07 Finance Connector | external quota | instance | 429/queue | ERP/provider rate limit | external API rate limit | queue + retry; reconcile |
| GW (edge) | connection/RPS | replica | CPU/RPS | TLS/conn per replica | TLS/CPU at edge | 429 + maintenance page |
| RT (realtime) | connections | replica | connections >10k/pod | socket/fan-out | fan-out/Redis pub/sub | shed realtime; polling fallback |

**System bottleneck & SPOF:** the first end-to-end saturation is the PostgreSQL write path in MOD-02/MOD-03; the single points of failure are the gateway, the primary DB and the event broker. Degradation ladder: 1) queue writes and serve reads; 2) shed realtime to polling; 3) pause PDF/notifications; 4) reject non-critical adjustments with an actionable error. Never silently drop a governed write.

## 6. Data & Integration

- **Data:** database/schema per module; no cross-module joins; `MOD-03` owns stock, `MOD-04` owns quotes/POs, `MOD-05` owns verification/reports, `MOD-01` owns masters.
- **Sync:** REST for request/response; gRPC for internal reads (target); CloudEvents/Kafka for state; webhooks for external callbacks.
- **Consistency:** strong within a module; eventual across modules via outbox; sagas/compensation for quote→PO→release→finance (SM-02/SM-03).
- **External:** ERP/finance only through `MOD-07`; CMS/catalogue through `RPT`; providers through `NTF`.

## 7. Decision Log (ADR-lite)

| Decision | Context | Options | Rationale | Evidence |
|---|---|---|---|---|
| Istio ingress + ambient mesh | edge/mTLS/JWT | Istio / Envoy Gateway / Kong | one control plane; OSS | ADR-015/016 |
| MSK Serverless + Glue | event backbone | MSK Serverless / provisioned / SNS-SQS | managed at current volume | ADR-017 |
| Aurora logical-first | DB isolation | schema+role / cluster per service | cost/ops vs isolation | ADR-018 |
| Centrifugo | realtime | Centrifugo / custom / managed | fan-out is commodity | ADR-019 |
| Managed observability | telemetry | managed / self-hosted / SaaS | small team | ADR-020 |
| Argo CD/Rollouts | deployment | Argo / Flux / plain Helm | GitOps + canary | ADR-021 |
| External finance only | ERP/GL | build / ERPNext / Tally/Zoho | never build a GL | `06` §7.3 |
