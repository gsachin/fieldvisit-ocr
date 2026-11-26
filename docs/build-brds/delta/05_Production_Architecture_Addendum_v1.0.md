---
title: "Production Architecture Addendum"
subtitle: "Microservices, clean architecture and modular design for the Anita Field Service platform"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Production-grade architecture standards for backend, Android and dashboard"
keywords: "production architecture, microservices, clean architecture, modular architecture, SLO, security"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-05-ARCH |
| Document title | Production Architecture Addendum |
| Document version | 1.0 |
| Status | For architecture review and build sign-off |
| Date | 26 November 2026 |
| Source | BRD v2.2, build BRDs 00–04, delta HLD/LLD 00–04 |
| Applies to | Backend services, Android app, Dashboard, Website/Catalogue |
| Related | `00_Delta_Index_v1.0.md`, `02_Backend_Delta_HLD_v1.0.md`, `02_Backend_Delta_LLD_v1.0.md`, `03_Android_Delta_HLD_v1.0.md`, `01_Dashboard_Delta_HLD_v1.0.md`, `06_Production_Readiness_Control_Book_v1.0.md` |

## Purpose

The delta HLD/LLD pack defines **what changes** to close the implementation gaps. This addendum defines **how the result must be engineered to production standard**:

1. a production-grade microservice architecture for the backend;
2. clean architecture and modularization rules for the Android app and dashboard;
3. module, dependency and ownership rules for the HLD/LLD.

Where this addendum conflicts with a delta document on architecture, **this addendum governs**; on business scope, the BRD v2.2 governs.

---

# 1. Assessment of the current delta pack

| Concern | Covered in delta HLD/LLD | Gap closed here |
|---|---|---|
| Service boundaries and data ownership | Yes, high level | Service-level production characteristics, data store, scaling and failure modes |
| Events, outbox, sagas | Yes, conceptual | Broker choice criteria, schema registry, inbox/idempotency, DLQ/replay, ordering |
| API contracts | Yes, endpoint deltas | API lifecycle, contract tests, versioning, SDK/publication |
| Resilience | Limited | Timeouts, retries/jitter, circuit breakers, bulkheads, backpressure, graceful degradation |
| Security | Partial (auth, roles) | OIDC/JWT, mTLS/workload identity, secrets, network policy, OWASP, supply chain, PII/DPDP |
| Observability and SLOs | Partial (request ID, health) | OpenTelemetry, RED/USE, SLO/error budget, alerting, runbooks |
| Deployment and recovery | Limited | Containers/orchestration, GitOps, progressive delivery, expand/contract migration, DR |
| Android architecture | Features/flows | Clean layers, module graph, dependency rule, state/DI/testing, offline-first |
| Dashboard architecture | Pages/actions | Feature modules, domain/application/infrastructure layers, validation, server actions, testing |
| Modularity in HLD/LLD | Component-level | Code/build module maps, dependency rules, contracts, ownership, traceability |

**Conclusion:** the delta pack is a solid functional/technical delta, but production grade requires the standards below before build starts.

---

# 2. Backend production microservice architecture

## 2.1 Principles

1. **Bounded context = service.** A service owns one business capability and its data.
2. **Database per service.** No shared tables, no cross-service joins, no shared transaction.
3. **API-first, contract-tested.** OpenAPI and event schemas are versioned contracts.
4. **Async by default for side effects.** User-facing reads/commands are synchronous; notifications, projections and long-running work are events.
5. **Idempotency everywhere.** Every write and every event consumer is idempotent.
6. **No distributed transaction.** Sagas/compensation with reconciliation.
7. **Least privilege.** Service identity, scoped tokens, network policy, audited access.
8. **Observable by default.** Every request/event has a correlation ID, trace, metric and structured log without PII.
9. **Progressive delivery.** Blue-green/canary, feature flags, rollback, expand/contract migrations.
10. **Run what you own.** Each service has an owner, SLO, dashboard, alert and runbook.

## 2.2 Production topology

```text
Internet / field devices
        │
   WAF / CDN / DDoS protection
        │
   API Gateway  ── authN, rate limits, quotas, request IDs, version routing
        │
   ┌────┴─────────────────────────────────────────────────────────────┐
   │ IAM  DOC  SUB  MST  TKT  INV  COM  CMP  NTF  RPT  AUD            │
   │  │    │    │    │    │    │    │    │    │    │    │              │
   │  └────┴────┴────┴────┴────┴────┴────┴────┴────┴────┘              │
   │            service mesh / mTLS · network policy                   │
   └────┬───────────────┬──────────────────┬───────────────────────────┘
        │               │                  │
   Event bus       Per-service DB      Object storage
   (Kafka/SNS+SQS) (PostgreSQL)        (attachments/reports)
        │               │                  │
   Schema registry  Read models       KMS / virus scan / lifecycle
        │
   OpenTelemetry → metrics / logs / traces → dashboards / alerts / on-call
        │
   Vault/KMS · CI/CD · GitOps · policy-as-code · SBOM · image scanning
```

The exact vendor (Kafka vs SNS/SQS, Kubernetes vs ECS, Vault vs cloud KMS) is a platform decision; the architectural rules do not change.

## 2.3 Service ownership and production profile

| Service | Data store | Scaling profile | Critical dependencies | Failure mode to design for |
|---|---|---|---|---|
| IAM | PostgreSQL | Read-heavy; high availability | KMS, identity provider | Login unavailable; token validation degraded |
| DOC | Object storage + metadata DB | Throughput/volume | Object storage, KMS, virus scan | Upload backlog; attachment retrieval failure |
| SUB | PostgreSQL + queue | Burst on field capture | OCR/LLM, geocoder | Provider timeout; extraction backlog |
| MST | PostgreSQL | Read-heavy | Search index (optional) | Master data stale; duplicate conflict |
| TKT | PostgreSQL | Write/read balanced | IAM, MST, NTF | Approval backlog; event lag |
| INV | PostgreSQL | Write-heavy on movements | TKT, COM | Stock divergence; duplicate movement |
| COM | PostgreSQL + object storage | Burst at quote/PO | INV, NTF, PDF service | PDF/delivery failure; release blocked |
| CMP | PostgreSQL + object storage | Burst at completion | DOC, NTF, TKT | Report generation failure; code delivery failure |
| NTF | PostgreSQL + queue | High fan-out | SMS/email/WhatsApp/push providers | Provider outage; retry storm |
| RPT | Read replica / warehouse | Analytical | All services via events | Stale projection; slow report |
| AUD | Append-only store | Write-heavy | All services | Audit loss; query latency |
| GW | Stateless | Horizontal | IAM, routing | Rate-limit misconfiguration; gateway outage |

## 2.4 Communication

| Interaction | Rule |
|---|---|
| Query/command from client | Synchronous REST through gateway; timeout, retry only for safe/idempotent calls |
| Service-to-service query | Synchronous with timeout and circuit breaker; cache only with explicit TTL |
| State change side effect | Async event from transactional outbox |
| Long-running work | Queue/worker; return accepted + status |
| Cross-service business transaction | Saga with compensation and reconciliation |
| Event delivery | At-least-once; idempotent consumer keyed by event ID; ordering key per aggregate |
| Failure | DLQ, replay, alert; never silently drop |

## 2.5 Data architecture

- One schema/database per service; migrations owned by the service.
- Expand/contract migrations: add nullable → backfill → dual-read/write if needed → switch → remove; no destructive change in one release.
- Reference data is read via API or cached with TTL and invalidation events.
- Reporting uses a read model built from events; it does not query service databases.
- Money in minor units; UTC timestamps; IDs immutable; PII classified and encrypted.
- Retention/deletion per data class; legal hold; audited deletion.
- Backup per service; restore tested quarterly; RPO/RTO in the service SLO.

## 2.6 Security

| Area | Requirement |
|---|---|
| User auth | OIDC/JWT, short-lived access token, refresh/revocation, MFA for admin where available |
| Service auth | Workload identity/mTLS; no static shared secret in code; rotate credentials |
| Authorisation | Role + relationship scope enforced in the service, not only gateway/route |
| Secrets | Vault/KMS; no secrets in env files, images or logs; rotation |
| Network | Private subnets, security groups, network policy, egress allow-list |
| API | Rate limits, quotas, payload limits, schema validation, idempotency, CORS allow-list |
| Data | TLS 1.2+, encryption at rest, field-level encryption for sensitive data, PII minimisation |
| Supply chain | Pinned dependencies, SBOM, image scan, signed artefacts, least-privilege CI |
| Audit | Every admin/governed action with actor, before/after, reason, request ID |
| Privacy | DPDP notice/consent, retention, deletion, no PII in logs/traces/events |

## 2.7 Resilience

- Timeouts on every network call; retries only with jitter and a budget.
- Circuit breakers around OCR/LLM, geocoder, SMS/email/WhatsApp, object storage.
- Bulkheads per dependency; queue-based backpressure.
- Graceful degradation: last-good catalogue, queue capture, read-only mode where safe.
- Health/readiness separate; no traffic before dependencies are ready.
- Chaos tests: provider outage, broker lag, DB failover, duplicate event, partial saga.
- No retry storm; DLQ and operator replay.

## 2.8 Observability and SLOs

| Signal | Standard |
|---|---|
| Traces | OpenTelemetry across gateway → service → DB → event consumer |
| Metrics | RED (rate, errors, duration) for APIs; USE (utilisation, saturation, errors) for resources; queue lag, outbox age, DLQ depth |
| Logs | Structured JSON, correlation/request ID, no PII; retention policy |
| Dashboards | Per service and per journey (capture→ticket→completion) |
| SLOs | API availability, P95 latency, extraction success, notification delivery, sync freshness |
| Alerts | Symptom-based, linked to runbook; error budget burn |
| Runbooks | Per service: dashboards, dependencies, rollback, replay, escalation |

Proposed SLOs: API availability 99.5% business hours; P95 reads ≤ 300 ms; writes ≤ 500 ms; extraction ≤ 8 s excluding model; notification delivery ≥ 99% within 5 minutes; outbox age < 1 minute.

## 2.9 Deployment and recovery

- Containers; Kubernetes/ECS with autoscaling; one deployable per service.
- GitOps/pipeline: build → test → scan → sign → deploy; environment promotion.
- Blue-green or canary for risky services; feature flags for behaviour.
- Rollback plan per release; database migration rollback/forward-fix.
- DR: multi-AZ; backup/restore; RPO ≤ 15 min, RTO ≤ 4 h; tested quarterly.
- Environment parity: dev/test/staging/prod; seeded reference data; no production data in lower environments.

## 2.10 API lifecycle

- OpenAPI per service; generated clients; contract tests in CI.
- `/v1` additive changes; breaking changes in `/v2`; deprecation notice and sunset header.
- Consumer-driven contracts for Dashboard/Android critical endpoints.
- Error envelope: problem+JSON with code/detail/fields/allowed_actions/request_id.
- Pagination, filtering, idempotency and rate limits documented per endpoint.

## 2.11 Production readiness checklist

- [ ] Service owner, SLO, dashboard and runbook exist.
- [ ] Database per service, migrations reviewed, backup/restore tested.
- [ ] AuthN/AuthZ, secrets, network policy, rate limits and audit verified.
- [ ] Timeouts/retries/circuit breakers/DLQ/replay tested.
- [ ] Traces/metrics/logs with correlation IDs and PII redaction.
- [ ] Load test at 2× target; capacity/autoscaling validated.
- [ ] Blue-green/canary and rollback rehearsed.
- [ ] Contract tests pass; API docs published.
- [ ] DR drill and on-call escalation defined.
- [ ] Data retention/deletion and DPDP controls approved.

---

# 3. Android clean architecture and modularization

## 3.1 Module graph

```text
:app                    DI, nav host, app shell only
 ├─ :core:ui            Compose design system, theme, components
 ├─ :core:domain        pure Kotlin entities, use cases, repository interfaces
 ├─ :core:data          shared repository implementations, mappers, sync coordinator
 ├─ :core:network       Retrofit/OkHttp, DTOs, interceptors
 ├─ :core:database      encrypted Room entities/DAOs, offline queue, migrations
 ├─ :core:security      encrypted storage, token/session policy, pinning
 ├─ :core:capture       CameraX, ML Kit OCR/barcode, location
 ├─ :core:session       session state, refresh, invalidation
 ├─ :core:navigation    type-safe routes, deep links
 ├─ :core:notifications FCM, in-app notifications
 ├─ :core:testing       fakes, fixtures, test rules
 ├─ :feature:auth
 ├─ :feature:centre
 ├─ :feature:equipment
 ├─ :feature:ticket
 ├─ :feature:material
 ├─ :feature:quote
 ├─ :feature:completion
 └─ :feature:settings
```

Phase 0: extract `:core:domain` as a pure `kotlin("jvm")` module, then network/database/security/ui, then the shared capabilities and features. The baseline is one flat `:app` module; do not start feature work before the extraction and allowed-edge Gradle check exist.

## 3.2 Dependency rule

```text
presentation (Compose screen + ViewModel)
        │ depends on
        ▼
domain (entities + use cases + repository interfaces)
        ▲ implements
        │
data (repository impl + remote/local data sources + mappers)
```

- `:core:domain` has no Android, Retrofit, Room, Compose or Play Services dependency.
- Repository interfaces live in `:core:domain`; shared implementations live in `:core:data`. A feature's `data/` folder is only for feature-private data sources, not a duplicate shared repository.
- ViewModels depend on use cases, never on Retrofit/DAO directly.
- Features depend on core modules; **no feature-to-feature dependency** — type-safe navigation contracts or shared domain types only.
- `:app` wires DI (Hilt) and the nav host; it does not own feature routes.
- The release endpoint is fixed in `BuildConfig`; a debug-only Settings override is allowed. Certificate pinning is enforced with backup pins and rotation.

## 3.3 Package standard per feature

```text
feature/ticket/
  ui/            TicketScreen, TicketViewModel, UiState, UiEvent
  domain/        feature-specific use cases and models
  data/          feature-private data sources only (no shared repository impl)
  di/            feature module
```

Shared entities and repository interfaces live in `core/domain`; shared implementations in `core/data`; feature-specific use cases stay with the feature. Navigation is contributed as type-safe routes from `core/navigation`; feature screens do not add routes to `MainActivity`.

## 3.4 State and errors

- One immutable `UiState` per screen; `StateFlow` exposure; one-off events via `Channel`/`SharedFlow`.
- Sealed error model: network, auth, validation, conflict, server, unknown; map API problem+JSON to domain errors.
- No business logic in composables; no direct API calls from UI.
- Loading/empty/error/offline states are explicit and testable.

## 3.5 Offline-first

- Room is the local source of truth for drafts/queue; UI observes local state; the DB is encrypted.
- `PendingAction` has `dependsOn`, `clientId`, `idempotencyKey`, state, attempts and last error; ticket create → observation/material/attachment is a dependency graph with a server-ID barrier.
- WorkManager drains actions in order, unique per user, with a `clientId → serverId` map and 5xx-after-commit reconciliation.
- Attachments upload separately with progress/retry; original retained until acknowledged.
- Conflict policy: server state wins only with user confirmation; never silently overwrite.
- Queue survives process death; bounded cache; clear on user switch. A 401 expiry preserves the same user's queue and prompts re-login; sign-out with pending work warns or blocks; it must not wipe unsynced work.
- Retry 1 m, 5 m, 30 m, 2 h, 6 h, then a dead-letter UI with manual retry/export.

## 3.6 Security

- Token in Keystore/EncryptedSharedPreferences; no token/phone/OCR/code in logs.
- 401 returns to login but preserves the same user's queue; user switch wipes local data.
- Release endpoint fixed in `BuildConfig`; debug-only override; enforced certificate pinning with backup pins.
- Encrypted Room; `FLAG_SECURE` on code/report screens; `allowBackup=false`; audio is opt-in and retention-bound.
- No service key in the app; base URL validated; screenshots restricted on sensitive screens.

## 3.7 Testing strategy

| Level | Scope |
|---|---|
| Unit | Use cases, validators, mappers, state reducers |
| Repository | Fake remote/local sources; conflict/idempotency |
| UI | Compose screen tests for states/actions |
| Integration | Room + WorkManager + fake API; process death |
| Contract | DTO/schema parity with backend OpenAPI |
| Device | Camera/OCR/location/barcode on supported devices |

## 3.8 Modular checklist

- [ ] Domain module has no Android/framework dependency.
- [ ] No feature imports another feature's UI/data.
- [ ] Every repository has an interface and a fake.
- [ ] Every screen has state/error/offline tests.
- [ ] Offline queue has restart/replay/conflict tests.
- [ ] Security storage and 401 path verified.
- [ ] Module graph has no cycles; allowed edges enforced by a Gradle/Konsist test; build time has a budget.
- [ ] Domain purity, no feature-to-feature import and immutable ViewModel state are CI-enforced.
- [ ] Endpoint/pinning, encrypted Room, 401 queue preservation and offline action-graph tests pass.
- [ ] R8, baseline profile, lint/detekt, instrumentation, contract and Macrobenchmark gates run in CI.
- [ ] Crash/ANR/sync metrics, PII scrubbing and a min-version release policy are defined.

## 3.9 Production controls

The normative controls are in the [Production Readiness Control Book](06_Production_Readiness_Control_Book_v1.0.md) §7: Phase 0 module migration, allowed-edge table, endpoint/session policy, offline action graph, cache policy, state/error model, Hilt/DI, fitness functions, test/CI gates, observability, release/versioning, device/OCR matrix, accessibility and traceability. This section summarizes; the control book governs.

---

# 4. Dashboard clean architecture and modularization

## 4.1 Folder and module structure

```text
app/                         Next.js routes/layouts (presentation entry)
features/
  approvals/                 components, thin action adapters, hooks, schemas
  centres/
  tickets/
  inventory/
  commercial/
  reports/
  audit/
  admin/
  catalogue/
domain/                      types, policies, validation rules
application/                 use cases and server actions (orchestration)
infrastructure/              API client, session/auth, repositories, BFF adapters
components/ui/               design system (buttons, table, form, dialog)
lib/                         shared utilities (format, errors, pagination)
```

## 4.2 Dependency rule

```text
app/features UI ──► application (server actions/use cases) ──► domain
                                                        ▲
                                                        │ implements
                                              infrastructure (API/auth)
```

- Components do not call `fetch` or the API client directly.
- Server actions are thin adapters (in `application/` or exported by a feature) that validate input (Zod), call a use case, map errors and revalidate. Business logic stays in `application/`.
- Features depend on `application`, `domain` and `ui`; they do not import `infrastructure` directly. The composition root wires infrastructure into use cases.
- Domain types/rules have no React/Next dependency.
- Infrastructure implements repository/BFF ports; one API client with auth/error handling.
- Shared UI components contain no business logic.
- Enforce with `eslint-plugin-boundaries`/`dependency-cruiser`; no `lib/api`/`fetch` outside `application`/`infrastructure`.

## 4.3 Server actions and validation

- Every action: auth/role check → schema validation → use case → API call with idempotency key → error mapping → revalidate.
- No PII in URLs/logs; no service key in the browser.
- Use URL search params for list filters; server-side pagination.
- Cache/revalidate intentionally; never mix cached sensitive data across users.

## 4.4 Feature boundaries

| Feature | Owns | May depend on |
|---|---|---|
| approvals | Centre/ticket/quote/material queue shell and decisions | application, domain, ui |
| centres | Centre master/correction/duplicates | application, domain, ui |
| tickets | Queue/detail/assignment/job status/report view | application, domain, ui |
| inventory | Part master, movements, availability, variance | application, domain, ui |
| commercial | Quotes, POs, release, register detail/actions | application, domain, ui |
| reports | Report catalogue, filters, exports | application, domain, ui |
| audit | Audit query/export | application, domain, ui |
| admin | Users, roles, config, import | application, domain, ui |
| catalogue | Publication flags/preview/sync | application, domain, ui |

No feature imports another feature's internal components; shared UI/domain types live in the shared layers.

## 4.5 Testing

- Unit: domain rules, validators, money/GST calculations.
- Integration: server actions against a mocked API; role/session cases.
- E2E: Playwright for approval, quote/PO, completion, admin, catalogue.
- Contract: API schema parity with backend OpenAPI.
- Accessibility/performance checks in CI.

## 4.6 Clean architecture checklist

- [ ] No fetch/API call in a component.
- [ ] Each server action validates input and checks role.
- [ ] Domain has no React/Next dependency.
- [ ] Shared UI has no business logic.
- [ ] Lists use server pagination/search.
- [ ] Errors map to a consistent user message and request ID.
- [ ] Feature modules do not import each other's internals.
- [ ] Tests cover role, validation and error paths.
- [ ] Layer boundaries are CI-enforced; no `fetch`/API import outside application/infrastructure.
- [ ] Session/CSRF, action-level record scope, Zod validation and problem+JSON mapping are tested.
- [ ] URL/pagination, caching/revalidation, error boundaries and PII-free URLs are tested.
- [ ] axe/Lighthouse budgets, security headers, upload validation and download audit pass.
- [ ] Concurrency precondition (`expected_version`/If-Match) and idempotency key per intent are tested.

## 4.7 Production controls

The normative controls are in the [Production Readiness Control Book](06_Production_Readiness_Control_Book_v1.0.md) §8: layer/ownership matrix, CI boundary checks, session/BFF, error/validation, URL/pagination, caching, accessibility, performance, testing, headers/uploads, concurrency and commercial rules. This section summarizes; the control book governs.

---

# 5. Modular architecture in HLD and LLD

## 5.1 Module map

| Surface | Build modules | Dependency direction |
|---|---|---|
| Backend | Service → domain/application/adapters; shared kernel libraries for contract types only | Gateway → services; service → its domain; adapters depend on domain |
| Android | `:app`, `:core:*`, `:feature:*` | app → features/core; features → core; no feature → feature |
| Dashboard | `app/`, `features/*`, `domain/`, `application/`, `infrastructure/`, `components/ui` | UI/features → application → domain ← infrastructure |
| Website | `app/`, `components/`, `lib/` | pages/components → lib/domain; no operational API client |

## 5.2 Dependency rules

1. Dependencies point inward: UI → application → domain; infrastructure implements domain interfaces.
2. No cyclic dependencies; no feature-to-feature imports; shared code moves to a core/shared module.
3. Contracts are explicit: API schemas, event schemas, repository interfaces, DTO boundaries.
4. Domain models do not depend on transport/database frameworks.
5. A module owns its data and migrations; no cross-module database access.
6. Shared kernel is minimal — identifiers, error types, money/time primitives — not a dumping ground.

## 5.3 Ownership and build units

| Unit | Owner | Build/verification |
|---|---|---|
| Backend service | Service owner | Independent pipeline, contract tests, SLO |
| Android feature module | Android feature owner | Module unit/UI tests, app integration |
| Dashboard feature | Dashboard owner | Unit/integration/E2E |
| Shared UI/domain | Platform owner | Versioned, reviewed, no business-specific logic |

## 5.4 HLD/LLD traceability

Each HLD component maps to a build module; each LLD line item maps to a module and test. The delta docs must be updated with a module column/table so a build team can see:

`Requirement → HLD component → LLD module/file → test → owner`.

## 5.5 Required HLD/LLD updates

| Document | Add |
|---|---|
| Backend HLD | Production topology, service data store/scaling/failure table, resilience/observability/SLO section |
| Backend LLD | Per-service package/module layout (domain/application/adapters), contract/event schemas, migration/test matrix |
| Android HLD | Module graph, layer/dependency rule, DI/state/offline/testing strategy |
| Android LLD | Feature package layout, repository/use-case interfaces, queue/DAO design, test matrix |
| Dashboard HLD | Feature module map, layer/dependency rule, BFF/action/validation strategy |
| Dashboard LLD | Folder/package layout, server action/use case/repository per screen, test matrix |
| Website HLD/LLD | Page/component/lib structure, projection client, CMS boundary |

Each HLD/LLD now carries an **Appendix — Modular architecture** with its applicable module map and dependency rule; this addendum remains the normative production standard and the detailed platform guidance.

## 5.6 Architecture review gates

- **HLD gate:** boundaries, data ownership, contracts, topology, NFR/SLO, security, deployment.
- **LLD gate:** module graph, dependency rule, interfaces, schema/migration, error model, tests.
- **Production gate:** the [Production Readiness Control Book](06_Production_Readiness_Control_Book_v1.0.md) scorecard §9.3 and Definition of Done §10.
- **Clean architecture gate:** checklists in §3.8 and §4.6, enforced by CI fitness functions in the control book §10.

---

# 6. Closure plan

1. Add the module maps and dependency rules above to the build HLD/LLD documents (or reference this addendum).
2. Make the production readiness checklist a release gate for R1.1 and R1.2.
3. Review service boundaries with the backend team; confirm broker, database and deployment choices.
4. Review the Android module graph and dashboard feature boundaries with the respective leads.
5. Add contract tests to CI before the first service extraction.
6. Re-run architecture review before each release; update this addendum with decisions.
7. Adopt the [Production Readiness Control Book](06_Production_Readiness_Control_Book_v1.0.md) decisions, numbers, SLOs, threat model and release gates; no surface is production-ready without its evidence.

**Status:** the functional delta is complete; this addendum and the control book are the production/architecture baseline. The build should not start a surface until its HLD/LLD includes the module map, dependency rule and production checklist evidence, and the control book has an owner/evidence for each applicable control.
