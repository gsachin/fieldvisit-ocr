---
title: "Production Readiness Control Book"
subtitle: "Anita Field Service Platform — enforceable production controls for backend, Android, dashboard and website"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Production-grade controls, decisions, SLOs, security and release gates"
keywords: "production readiness, SLO, threat model, DPDP, microservices, clean architecture, release gate"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-06-CONTROL |
| Document title | Production Readiness Control Book |
| Document version | 1.0 |
| Status | For architecture, security and release sign-off |
| Date | 26 November 2026 |
| Source | BRD v2.2; build BRDs 00–04; delta HLD/LLD 00–05; four specialist production reviews |
| Applies to | Backend services, Android app, Dashboard, Website/Catalogue |
| Precedence | For production controls, this book governs over the delta HLD/LLD and the principles addendum. Business scope remains BRD v2.2. |

## Purpose

The delta pack and architecture addendum name the right categories. This control book makes them **enforceable**: decisions, numbers, owners, evidence and release gates.

It covers:
1. Production decisions that must be made before build.
2. Threat model and security controls.
3. Identity, access and secrets.
4. Data protection/DPDP and evidence security.
5. Verification-code controls.
6. Backend contracts, data, SLOs, resilience, DR and delivery.
7. Android production controls.
8. Dashboard production controls.
9. CI/CD, vulnerability, incident, backup and release gates.
10. Definition of Done and architecture fitness functions.

**Rule:** no surface may call itself production ready, and no release may ship, unless the applicable controls in this book have evidence. Each control has an owner and a gate.

---

# 1. Production decision register

These are decisions, not recommendations. Until a row is decided, the dependent build is blocked.

| ID | Decision | Recommended position | Owner | Gate |
|---|---|---|---|---|
| PD-01 | Tenancy model | Single-tenant per deployment for Anita; design `tenant_id` only if a shared SaaS model is funded | Business owner / architect | Before R1.1 |
| PD-02 | Data residency | Primary and backup data in an India region; no offshore processing without a DPIA and DPA | Anita IT / legal | Before R1.1 |
| PD-03 | Identity provider | Managed OIDC provider; access JWT RS256/ES256; 15-min access, 8-h refresh; admin MFA | Anita IT | R1.1 |
| PD-04 | Service identity | mTLS/SPIFFE workload identity; short-lived service tokens; no static shared service key in production | Architect / IT | R1.1 |
| PD-05 | Event platform | Kafka (ordering/replay) or SNS/SQS (managed simplicity) against the required-capability table §7.1; schema registry mandatory | Architect | R1.1 |
| PD-06 | Orchestration | Kubernetes or managed container service; one deployable per service; GitOps | Anita IT | R1.1 |
| PD-07 | Data stores | PostgreSQL per service; object storage for evidence/reports; Redis only with a measured need | Architect | R1.1 |
| PD-08 | Secrets | Cloud KMS/Vault; rotation; HMAC key ID and rotation for verification codes | Security / IT | R1.1 |
| PD-09 | Observability | OpenTelemetry traces/metrics/logs; managed backend; 90-day hot logs, 180-day security logs | IT / SRE | R1.1 |
| PD-10 | Service count | First cut: IAM, DOC, MST, TKT, INV, CMP, NTF, AUD, GW. Add SUB, COM, RPT when contracts justify independent cadence | Architect / delivery | R1.1 |
| PD-11 | Providers | OCR/LLM, geocoder, SMS, email, WhatsApp, push: DPA, residency, SLA, failover, exit plan | Anita IT / legal | R1.1–R1.2 |
| PD-12 | Retention | Audit 8 y; tickets/reports 8 y; evidence 7 y; transcripts 90 d; audio 30 d; GPS 1 y; app logs 90 d; security logs 180 d | Legal / service head | Before pilot |
| PD-13 | Verification policy | 6 digits, 15-min TTL, 5 attempts, one active code, manager reissue, per-ticket/IP limits | Service head / security | R1.1 |
| PD-14 | Billing | Deferred unless D-06 funds it | Business owner | R3 |

---

# 2. Threat model and trust boundaries

## 2.1 Trust boundaries

```text
Phone/Keystore ── TLS ──► WAF/CDN ──► API Gateway ──► Services ──► DB/Object storage
     │                                      │              │
     │                                      │              ├─ OCR/LLM provider (India region)
     │                                      │              ├─ Geocoder
     │                                      │              └─ SMS/WhatsApp/email/push
     │                                      │
Browser/Dashboard ── TLS ──► Next.js BFF ──► Gateway (workload identity)
Website ── TLS ──► CDN/CMS ──► read-only catalogue projection
```

Each arrow is a trust boundary requiring authentication, authorisation, input validation, logging and rate limiting.

## 2.2 STRIDE summary

| Surface | Spoofing | Tampering | Repudiation | Information disclosure | Denial of service | Elevation of privilege |
|---|---|---|---|---|---|---|
| Android | Stolen token, rooted device, fake endpoint | Offline queue tamper, local DB edit | No client-side audit | PII in Room/logs/screenshots | Sync retry storm, large uploads | Role cache manipulation |
| Dashboard | Session theft, CSRF, open redirect | Forged form/action, IDOR | Missing decision audit | Cross-record data, PII in URLs/exports | List/export abuse | Role/nav bypass |
| Backend/API | Token forgery, service-key replay | Event tampering, idempotency replay | Missing actor/audit | IDOR attachments/reports, PII in logs | Rate exhaustion, expensive extraction | Service-to-service impersonation |
| Website | CMS account takeover | Unpublished content injection | No public audit needed | Internal data in projection/index | Scraping/abuse | CMS admin escalation |

## 2.3 Threat register (minimum)

| ID | Threat | Surface | Control | Test |
|---|---|---|---|---|
| T-01 | Engineer self-verifies visit | Backend/Android | Customer-held code, no code to engineer, verified recipient | Fraud test; code not in API/logs |
| T-02 | Code brute force | Backend | 5 attempts, lock, 15-min TTL, per-ticket/IP limits, alert | Attempt/lock/rate test |
| T-03 | IDOR on attachment/report | Backend/Dashboard | Per-object authorisation, signed URL ≤5 min or proxy, download audit | Cross-record access test |
| T-04 | Offline queue tampering | Android | Encrypted Room, integrity checks, server validation | Tamper/replay test |
| T-05 | Service-key replay | Backend | Workload identity, audience, short TTL, idempotency actor scope | Replay/cross-audience test |
| T-06 | Malware upload | Backend/DOC | AV/CDR, quarantine, re-encode, PDF sanitise | Malware corpus test |
| T-07 | CSV/formula injection | Dashboard import/export | Escape cells, allow-list columns, DLP | Formula injection test |
| T-08 | LLM prompt injection/PII leakage | Backend/SUB | No PII in prompts, redaction, provider DPA, output validation | Redaction/prompt test |
| T-09 | Catalogue leaks internal data | Backend/Website | Allow-list projection, privacy scan | Projection/index scan |
| T-10 | Admin config abuse | Dashboard | Four-eyes for retention/approval rules, versioned config, rollback | Change/rollback test |

---

# 3. Identity, access and secrets

## 3.1 User authentication

| Rule | Value |
|---|---|
| Token | OIDC JWT, RS256/ES256; no HS256 in production |
| Claims | `sub`, `aud`, `iss`, `exp`, `iat`, `jti`, `roles`, `tenant_id` (if used) |
| Access TTL | 15 minutes |
| Refresh TTL | 8 hours; rotate on use; revoke on password/role change |
| Clock skew | 60 seconds |
| JWKS | Cached ≤10 minutes; key rotation without downtime |
| Admin | MFA required for system/admin/finance roles |
| Session revocation | Effective ≤60 seconds at gateway/BFF |

## 3.2 Service identity

- mTLS/SPIFFE workload identity between services; no static shared service key in production.
- The dashboard BFF uses its workload identity and a short-lived token exchange (RFC 8693 or equivalent), not a permanent service key.
- The Android app uses a user JWT only; never a service credential.
- Service-to-service calls carry caller identity, audience and request ID; the callee authorises the caller.

## 3.3 RBAC/ABAC matrix

| Resource | Engineer | Manager | Master data | Inventory | Finance | Website | System admin |
|---|---|---|---|---|---|---|---|
| Own/assigned ticket | CRUD (field) | Read team | Read | Read | Read | — | Read |
| Other team ticket | — | Read/approve | — | — | — | — | Read |
| Centre master | Read/propose | Read | CRUD/approve | Read | — | — | Read |
| Model/equipment | Read/propose | Read | CRUD | Read | — | — | Read |
| Material master | Read | Read | Read | CRUD | Read | — | Read |
| Inventory movement | Propose | Read | Read | Approve | Read | — | Read |
| Quotation | Create | Approve | — | Read | Approve | — | Read |
| PO/release | Read | Read | — | Release stock | Approve | — | Read |
| Service report | Create/read own | Read team | — | — | — | — | Read |
| Reports/exports | Own | Team | Master | Stock | Finance | Catalogue | All |
| Users/roles | — | — | — | — | — | — | CRUD |
| Config | — | Approval rules | Centre/model | Material | Quote rules | Catalogue | CRUD |
| Catalogue | — | — | — | — | — | Publish | All |

Record scope is enforced in the service layer, not only the UI. A quarterly access review is mandatory; leavers are deactivated within one business day.

## 3.4 Dashboard session

- Cookie: `Secure`, `HttpOnly`, `SameSite=Lax` (or Strict if flows permit), host-only, absolute 8 h and idle 30 min.
- CSRF: server-action origin check plus anti-CSRF token for non-GET; `allowedOrigins` allow-list.
- `returnTo` validated against an internal allow-list; no open redirect.
- Page `requireRole` is not enough: every server action checks role **and** record scope.
- Attachment proxy checks session **and** record/role.
- No data flash before role redirect.

## 3.5 Secrets

- KMS/Vault with rotation; no secrets in env files, images, logs or repo.
- Verification-code HMAC uses a key ID; rotation supports old and new keys during verification.
- CI secret scanning is a blocking gate.
- Break-glass credentials are vaulted, time-bound and audited.

---

# 4. Data protection, DPDP and evidence security

## 4.1 Data classification

| Class | Examples | Controls |
|---|---|---|
| Public | Approved catalogue fields | Integrity, publication approval |
| Internal | Ticket status, non-PII operational data | AuthN/AuthZ, audit |
| Confidential | Customer contacts, addresses, quotes/POs, stock | Encryption, role scope, retention |
| Restricted | Photos, GPS, voice/transcript, signatures, verification codes, service reports | Field encryption, strict scope, DLP, retention, audit |

## 4.2 DPDP controls

- **DPIA per surface** before build; legal sign-off before pilot.
- **Lawful basis and notice** for photos, GPS, voice, signatures and analytics; consent captured and withdrawable.
- **Data map** per field: purpose, class, retention, access roles, processor.
- **DSR workflow**: access/correction/deletion within 30 days; identity verification; audit.
- **Breach**: DPDP/DPB notification as notified; CERT-In 6-hour reporting; 180-day India log retention; runbook and tabletop.
- **Processors**: DPA, subprocessor list, residency, security assessment, exit plan for OCR/LLM, geocoder, SMS/WhatsApp/email, push.
- **Residency**: India primary and backup; cross-border only with approval.
- **DPO** named and published.

## 4.3 Retention

| Data | Retention | Owner |
|---|---|---|
| Tickets, service reports, quotes/POs | 8 years | Service/finance |
| Evidence photos, material slips | 7 years | Service |
| Voice transcripts | 90 days | Service |
| Audio recordings | 30 days (opt-in; default off) | Service |
| GPS/location | 1 year | Service |
| Notification payloads | 90 days | IT |
| Application logs | 90 days | IT |
| Security/audit logs | 180 days (security), audit 8 years | Security/audit |
| Backups | 35 days operational; 1 year monthly | IT |

Legal must confirm before pilot; deletion is audited and blocked by legal hold.

## 4.4 Evidence upload and storage

Mandatory flow:

1. Size cap by type (image 10 MiB, PDF 20 MiB, import 50 MiB), MIME allow-list, extension mismatch rejection.
2. AV scan + content disarm and reconstruction (CDR) before availability; infected files quarantined and never served.
3. Image re-encode and EXIF/GPS strip; PDF sanitise; no active content.
4. Store in a private bucket with encryption, versioning and object lock where required.
5. Serve through an authenticated proxy or signed URL ≤5 minutes; per-object authorisation; download audit.
6. No public bucket, guessable URL or direct storage host in the client.
7. Malware corpus and polyglot tests in CI; quarantine metrics and alerting.

## 4.5 Import/export

- Import: allow-listed columns, file type/size, dry run, row limit 10,000, formula escaping, role-gated, audited, rollback by batch.
- Export: role-gated, per-report allow-list, download audit, watermark/expiry where required, no PII in filenames or URLs.
- CSV formula injection: prefix `'` for cells starting with `= + - @`.
- DLP: no verification codes, tokens or unapproved PII.

---

# 5. Verification-code controls

| Control | Value |
|---|---|
| Format | Six digits, generated with a CSPRNG |
| Active codes | One active code per ticket; reissue invalidates the previous code |
| TTL | 15 minutes |
| Attempts | Maximum 5 wrong attempts, then locked |
| Rate limits | Per ticket 5 verifies/15 min; per IP 20/hour; per actor 10/hour |
| Recipient | Verified customer/centre contact; consent; delivery receipt |
| Separation of duties | Engineer cannot issue, view or reset the code; manager/service desk reissue only |
| Storage | HMAC/hash with key ID; never plaintext, logs, audit or persisted notification |
| Delivery | SMS/WhatsApp/email/phone by approved channel; provider payload may carry the code in transit but is not persisted |
| Lock/reissue | Manager reissue with reason and audit; fraud alert after repeated failures |
| Tests | No code in API/UI/logs/outbox records; brute-force lock; recipient mismatch; reissue invalidation |

**NTF-04 clarification:** “no code in payload” means no code in persisted notification records, logs, analytics or audit. The provider delivery request may contain the code over the approved channel; it is excluded from storage and logs.

---

# 6. Backend production contracts

## 6.1 Event contracts

All events use a CloudEvents 1.0 envelope:

| Field | Rule |
|---|---|
| `specversion` | `1.0` |
| `id` | UUID; idempotency key for consumers |
| `source` | Owning service (e.g. `anita.tkt`) |
| `type` | `<domain>.<aggregate>.<verb>.v1` |
| `subject` | Aggregate ID (ticket, centre, quotation) |
| `time` | UTC ISO 8601 |
| `datacontenttype` | `application/json` |
| `dataschema` | Registry schema URI/version |
| `traceparent` | W3C trace context |
| `data` | Payload; no PII beyond the minimum |

Rules:

- Partition key is the aggregate ID; ordering is guaranteed per aggregate.
- Retention ≥7 days; offset replay supported.
- Backward-compatible changes only within a major version; a breaking change creates `.v2` and a dual-publish window.
- Schema registry enforces compatibility; CI schema-diff blocks merge.
- Event payloads contain no verification codes, tokens, full customer contact data or signatures.
- Consumers are idempotent by `(consumer, event.id)`; inbox retention 30 days.

### Producer/consumer matrix

| Event | Producer | Consumers | Ordering key |
|---|---|---|---|
| `submission.created` | SUB | MST, AUD | submission_id |
| `extraction.completed` | SUB | MST, Dashboard | submission_id |
| `centre.proposed` | MST | NTF, Dashboard | centre_id |
| `centre.approved` | MST | TKT, NTF, RPT | centre_id |
| `equipment.created` | MST | TKT, CMP, RPT | equipment_id |
| `ticket.created` | TKT | NTF, RPT | ticket_id |
| `ticket.approved` | TKT | NTF, RPT | ticket_id |
| `ticket.assigned` | TKT | NTF | ticket_id |
| `ticket.status_changed` | TKT | NTF, RPT | ticket_id |
| `material.proposed` | INV | NTF, Dashboard | ticket_id |
| `material.decided` | INV | TKT, NTF, RPT | ticket_id |
| `quotation.issued` | COM | NTF, TKT, RPT | ticket_id |
| `quotation.approved` | COM | NTF, RPT | ticket_id |
| `po.received` | COM | INV, NTF, RPT | ticket_id |
| `parts.released` | COM | INV, TKT, RPT | ticket_id |
| `report.generated` | CMP | DOC, Dashboard, RPT | ticket_id |
| `ticket.completed` | CMP | NTF, RPT, TKT | ticket_id |
| `feedback.recorded` | CMP | NTF, RPT | ticket_id |
| `notification.requested` | All producers | NTF | notification_id |
| `notification.delivered` / `failed` | NTF | AUD, Dashboard | notification_id |
| `audit.recorded` | All | AUD | audit_id |
| `catalogue.published` | RPT | Website, Dashboard | product_code |

## 6.2 System of record and migration

| Phase | Extracted services | System of record | Monolith mode | Rollback |
|---|---|---|---|---|
| 0 | None | Monolith | All tables | N/A |
| 1 | IAM, DOC, NTF, AUD | New services for users/roles/teams, attachments, outbox, audit/idempotency | Other tables; calls new services | Feature flag to monolith; no dual write |
| 2 | SUB, MST | New services for submissions/extraction, centres/addresses/models/equipment | Remaining tables | Reverse CDC tested; else rollback forbidden |
| 3 | TKT, INV | New services for tickets/types, materials/ledger | COM/CMP/RPT remain | Reverse CDC or write-freeze |
| 4 | COM, CMP | New services for quotes/POs, verification/reports/feedback | RPT remains | Reverse CDC |
| 5 | RPT | Reports/catalogue | None | Read-only projection rebuild |

Rules:

- **One SoR per table at any time.** No dual writes.
- Migration uses Debezium CDC or a write-freeze window; the monolith remains SoR until the flag flip.
- Parity gate: ≤0.1% row divergence for 7 consecutive days, reconciled by primary key and checksum.
- Once a service is SoR, rollback requires a tested reverse-CDC path; otherwise roll forward only.
- Cutover is a change record with owner, evidence and a rollback rehearsal.
- Table ownership: `users/roles/teams` IAM; `attachments` DOC; `submissions` SUB; `centres/addresses/models/equipment` MST; `tickets/ticket_events/service_types/approval_rules` TKT; `materials/inventory_transactions/balances` INV; `quotations/POs/releases` COM; `verification_codes/service_reports/feedback` CMP; `outbox/templates` NTF; `reports/catalogue` RPT; `audit/idempotency/imports` AUD.

## 6.3 Sagas, outbox, inbox, DLQ and idempotency

### Saga instances

Add `saga_instance(saga_id, type, aggregate_id, step, state, deadline, attempts, last_error, version)`.

| Saga | Steps | Deadline | Compensation | Alert |
|---|---|---|---|---|
| CentreApproval | propose → approve → notify | 24 h human, 30 s sync | Reject/return proposal | 24 h + 5 min |
| TicketMaterial | create ticket → propose material → approve → quote → PO → release | 24 h | Release holds, reject quote, restore stock | Deadline + 5 min |
| Completion | verify → report → complete → notify | 30 s report, 24 h human | Reopen ticket, keep report draft | Deadline + 5 min |
| CatalogueSync | projection → CMS → publish | 5 min / 1 h | Retain last-good projection | Deadline + 5 min |

- Each step is idempotent by `(saga_id, step)`.
- Inventory uses `inventory_holds(hold_id, material_id, qty, ticket_id, expires_at, state)`; proposed quantity is not available quantity.
- Holds expire and emit a release event; a stuck saga is a P1 alert, not an average.
- Daily reconciliation: divergence >0 is P1.

### Outbox and inbox

```text
outbox(id, aggregate_id, event_type, payload, occurred_at, published_at,
       attempts, next_attempt_at, status)
inbox(consumer, event_id, processed_at)  unique(consumer, event_id)
dlq(id, event_id, consumer, payload, error, attempts, created_at, replayed_at)
```

- Relay: batch 100, poll 500 ms, `FOR UPDATE SKIP LOCKED`, at-least-once.
- Backoff: 1 m, 5 m, 30 m, 2 h, 6 h; 8 attempts → DLQ.
- Replay by event type/time; audit each replay.
- HTTP idempotency: `(actor_id, scope, key)` unique; request hash; 24 h; 409 while in flight; 422 same key different payload; stored response replayed.
- No code/token in event payload or DLQ.

## 6.4 Resilience parameters

| Dependency | Connect/read timeout | Retries | Circuit breaker | Bulkhead | Fallback |
|---|---|---|---|---|---|
| OCR/LLM | 5 s / 30 s | 2, full jitter, 10% budget | ≥50% errors over 20 requests → open 30 s, 3 half-open | OCR concurrency 4 per instance | Queue and manual review |
| Geocoder | 2 s / 5 s | 1 | Same pattern | 10 concurrent | Manual address |
| SMS/email/WhatsApp | 5 s / 10 s | 3 | Same pattern | Provider pool 20 | Queue/DLQ |
| Object storage | 2 s / 10 s | 2 | Same pattern | 20 concurrent | Local queue |
| Database | 1 s / 5 s | No retry on non-idempotent | Same pattern | Pool 20–50 | Read-only/degraded |
| Cache | 1 s | 1 | — | — | Bypass cache |

- Gateway deadline 10 s; service deadline 8 s; propagate remaining deadline.
- Retry budget ≤10% of traffic; no retry storm.
- Health: readiness fails only on hard dependencies; liveness never checks downstream; 30 s preStop drain; 60 s startup probe.

## 6.5 SLOs and error budgets

28-day window, 24×7. 99.9% budget = 40.3 min; 99.5% budget = 201.6 min.

| Service | SLI | Target | Burn alerts |
|---|---|---|---|
| IAM | Login/validate success and latency; P95 login ≤300 ms, validate ≤50 ms | 99.9% | 1 h 14.4×, 6 h 6×, 3 d 1× |
| Gateway | Edge availability; P95 overhead ≤20 ms | 99.9% | Same |
| SUB | Submit success ≤500 ms; extraction success ≥98%, P95 ≤8 s | 99.5% | Same |
| DOC | Upload ≤5 s; retrieval ≤1 s | 99.5% | Same |
| MST | Read P95 ≤300 ms | 99.5% | Same |
| TKT | Read ≤300 ms; write ≤500 ms | 99.5% | Same |
| INV | Balance read ≤300 ms; movement write ≤500 ms | 99.5% | Same |
| COM | Quote create ≤800 ms; PDF ≤5 s | 99.5% | Same |
| CMP | Code verify ≤300 ms; report ≤10 s | 99.5% | Same |
| NTF | Delivery ≥99% within 5 min; outbox age <1 min | 99% | Same |
| RPT | Report ≤30 s; catalogue sync ≤5 min | 99% | Same |
| AUD | Audit write ≤100 ms; query ≤1 s | 99.9% | Same |

- Error-budget policy: exhausted budget freezes non-critical releases until the budget recovers; exceptions require CAB approval.
- IAM degraded mode: cached JWKS and read-only access where safe; no new logins if the IdP is down.
- SLOs have a named owner, dashboard and alert route.

## 6.6 Capacity

Planning assumptions (validate in pilot): 500 users, 50 concurrent engineers, 20 dashboard users, 2,000 tickets/month, 100,000 attachments/year at 2 MB average, 5-year storage about 1 TB.

| Service | Baseline / peak RPS | Concurrency | HPA | DB pool |
|---|---|---|---|---|
| Gateway | 20 / 100 | 200 | CPU 70%, 2–10 | N/A |
| IAM | 5 / 30 | 100 | CPU 70%, 2–6 | 20 |
| SUB | 1 / 10 (burst) | 50 | Queue lag 30 s, 2–10 | 30 |
| MST | 10 / 40 | 100 | CPU 70%, 2–6 | 30 |
| TKT | 10 / 50 | 100 | CPU 70%, 2–10 | 40 |
| INV | 2 / 15 | 50 | CPU 70%, 2–6 | 30 |
| COM | 1 / 10 | 30 | CPU 70%, 2–6 | 30 |
| CMP | 1 / 10 | 30 | CPU 70%, 2–6 | 30 |
| NTF | 10 / 100 | 200 | Queue lag 30 s, 2–10 | 20 |
| RPT | 1 / 5 | 10 | CPU 70%, 1–4 | Read replica |
| AUD | 10 / 100 | 100 | CPU 70%, 2–6 | 30 |

Pass criterion: 2× peak for 60 min, errors <0.1%, P95 within SLO, no DLQ growth, DB connections <80%.

## 6.7 Backup and disaster recovery

| Tier | Services/data | Strategy | RPO | RTO |
|---|---|---|---|---|
| 1 | IAM, TKT, INV, AUD | Cross-region within India, PITR, immutable backups | 5 min | 2 h |
| 2 | NTF, RPT | Cross-region, daily + WAL | 1 h | 8 h |
| 3 | DOC/object storage | Versioning, cross-region replication, object lock | 15 min | 4 h |

- Backups encrypted; keys in KMS with separate custody.
- Quarterly restore drill with signed evidence: backup ID, restore duration, row counts/checksums, achieved RPO/RTO, owner.
- Consumer dedupe window ≥ backup RPO + outbox retention so producer restores do not duplicate side effects.
- DR runbook per tier; multi-AZ is HA, not DR.

## 6.8 Progressive delivery

- Canary 1% → 10% → 50% → 100%, 15 minutes each.
- Auto-abort if 5xx >1% or P95 >1.5× baseline.
- Migrations are a separate pre-deploy job using expand/contract across two releases.
- Feature flags expire within 90 days; kill switch per risky capability.
- Rollback ≤15 minutes, rehearsed per release.
- Production changes require two-person approval; break-glass is audited.

## 6.9 Contract testing

| Consumer | Provider | Mechanism | Gate |
|---|---|---|---|
| Android | IAM, TKT, INV, COM, CMP | Pact broker / OpenAPI fixtures | Merge-blocking |
| Dashboard | IAM, MST, TKT, INV, COM, CMP, RPT, AUD | Pact broker / OpenAPI | Merge-blocking |
| Services | All | OpenAPI `oasdiff` breaking check | Merge-blocking |
| Event consumers | Producers | Schema-registry compatibility | Merge-blocking |
| Website | RPT projection | JSON schema compatibility | Release gate |

## 6.10 Ownership and service count

- Start with **9 deployables** (IAM, DOC, MST, TKT, INV, CMP, NTF, AUD, GW); add SUB, COM and RPT when independent release cadence or scale justifies them. This is an ADR, not a permanent ceiling.
- Each service has a named owner, SLO, dashboard, alert route and runbook.
- Runbook template: overview, dependencies, dashboards/alerts, rollback/replay, escalation. P1 response 15 min; P2 4 h.
- RACI: service owner accountable; platform on-call responsible for infrastructure; security consulted; business owner informed for P1.

## 6.11 Cost, cache, audit and chaos

- Cost tags: service, environment, owner, cost centre; monthly budget with 80% alert.
- Unit metrics: LLM/OCR cost per extraction with token/call caps and fallback; storage cost per ticket.
- Cross-service cache TTL: centre 5 min, model 15 min, material 1 min, user 60 s; invalidation event; no cache of PII beyond need.
- Audit: hash chain or WORM/object lock, separate store, no delete API, audit-read role, write-failure alert, 8-year retention.
- Chaos/game day quarterly: provider outage, broker lag, DB failover. Pass: no data loss, SLO recovery ≤30 min, DLQ replay succeeds, post-mortem.

---

# 7. Android production controls

## 7.1 Module migration (Phase 0)

The baseline is one `:app` module with a flat package. Do **not** start feature work on the flat app.

1. Extract `:core:domain` as a pure `kotlin("jvm")` module first.
2. Add `:core:network`, `:core:database`, `:core:security`, `:core:ui`, `:core:testing`.
3. Add `:core:capture` (CameraX/ML Kit/barcode/location), `:core:session`, `:core:navigation`, `:core:notifications`.
4. Add `:feature:*` modules one at a time; move code behind package boundaries.
5. Freeze new code: no new classes in `:app` or cross-feature packages.
6. Add a Gradle task that fails on disallowed module edges.

## 7.2 Module graph and ownership

| Module | Owner | Responsibility | Allowed dependencies |
|---|---|---|---|
| `:app` | Android lead | DI, nav host, app shell | features, core |
| `:core:domain` | Domain lead | Entities, use cases, repository interfaces | Kotlin only |
| `:core:data` | Data lead | Shared repository implementations, mappers, sync coordinator | domain, network, database, security |
| `:core:network` | Data lead | Retrofit/OkHttp, DTOs, interceptors | domain (types only) |
| `:core:database` | Data lead | Room entities/DAOs, offline queue | domain |
| `:core:security` | Security lead | Token storage, 401 policy, pinning | domain |
| `:core:capture` | Capture lead | CameraX, ML Kit, barcode, location | domain, ui |
| `:core:session` | Auth lead | Session state, refresh, invalidation | domain, security |
| `:core:navigation` | Android lead | Type-safe routes, deep links | — |
| `:core:notifications` | Android lead | FCM, in-app notifications | domain |
| `:feature:*` | Feature owner | Screen, state, feature use cases | core only |

- Repository interfaces live in `:core:domain`; shared implementations in `:core:data`. Feature `data/` is only for feature-private data sources, not duplicate repositories.
- No feature-to-feature dependency; shared behaviour moves to a core module.
- `MainActivity` is thin: it hosts navigation and DI, not every route.

## 7.3 Endpoint and session policy

- Release endpoint is fixed from `BuildConfig`; the Settings override is debug-only.
- Certificate pinning with backup pins and rotation; a release test rejects any foreign host.
- Never send the Bearer token to a user-entered host.
- Session state: `Active`, `Expired`, `Revoked`, `SignOut`, `SwitchUser`.
- Single-flight refresh; on expiry preserve the queue for the same user and prompt re-login.
- Sign-out with pending work warns or blocks; switch user wipes local data and queue.
- Encrypted Room and secure storage; `FLAG_SECURE` on code/report screens; `allowBackup=false`.

## 7.4 Offline action graph

```text
PendingAction(id, type, dependsOn, clientId, idempotencyKey,
              payload, state, attempts, lastError, createdAt)
```

- Actions form a dependency graph (ticket create → observation/material/attachment); a barrier waits for the server ID.
- `clientId → serverId` map persists.
- Draft + outbox enqueue is one local transaction.
- WorkManager unique work per user, ordered, with retry 1 m, 5 m, 30 m, 2 h, 6 h, then dead-letter UI.
- 5xx-after-commit reconciliation queries by client message ID before retry.
- Conflict matrix: ticket completed, price changed, duplicate centre, role revoked; show resolution, never overwrite.
- Tests: process death, replay, 409 conflict, partial upload, logout cleanup.

## 7.5 Cache policy

| Screen | Policy |
|---|---|
| Ticket queue/detail | Cache-and-network with `lastSyncedAt` and stale banner |
| Material availability | 5-minute cache; refresh on open |
| Centre/equipment | 1-hour cache |
| Models | 24-hour cache |
| Verification code status | No cache |
| Service report | No cache; download on demand |

Online-only is acceptable only if explicitly marked in the screen specification.

## 7.6 State, DI, security, quality

- `UiState`: initial, loading, content, empty, error, stale; `SavedStateHandle` for forms; one-off effects not lossy.
- Map problem+JSON `fields`, `allowed_actions`, `request_id` to UI.
- DI: Hilt, defined scopes/qualifiers/dispatchers, environment modules; migrate `AppContainer`.
- Fitness functions: Konsist (domain purity, no feature-to-feature, ViewModels immutable state); detekt (no `Log`, no PII, no hardcoded strings); dependency-analysis; all in `check`.
- Tests: domain 90% coverage, repository fakes, Room+WorkManager process-death/replay/409 instrumentation, Compose state tests, OpenAPI fixture contract, Macrobenchmark cold start.
- CI: lint/detekt/ktlint, unit, instrumentation, contract, R8 enabled with mapping upload, baseline profile, target-36 checks (edge-to-edge, predictive back, FGS `dataSync`).
- Observability: Crashlytics/Sentry with PII scrubbing, startup trace, sync depth/oldest-pending/failure rate, sync freshness <5 min, request ID.
- Release: min-version endpoint, soft/hard update, rollout %, versionCode policy, Room migration for legacy queue removal.
- Device/OCR: named device matrix, bundled ML Kit for offline OCR, lab smoke, pilot exit criteria.
- Accessibility/localization: TalkBack critical flows, 200% font, 4.5:1 contrast, zero hardcoded strings, localized errors, INR/IST tests.
- Traceability: add Module/Owner/Test columns to each LLD row.

---

# 8. Dashboard production controls

## 8.1 Normative layers and boundaries

| Layer | Responsibility | May depend on |
|---|---|---|
| `app/` routes | Route entry, layouts, server components | features, application, ui |
| `features/*` | Feature UI, thin server actions, schemas | application, domain, ui |
| `application/` | Use cases and orchestration | domain, infrastructure ports |
| `domain/` | Types, policies, validation rules | nothing framework-specific |
| `infrastructure/` | API client, auth/session, repositories, BFF adapters | domain ports |
| `components/ui/` | Design system | no business logic |
| `lib/` | Shared utilities/errors | no feature-specific logic |

- Server actions live in `application/` (or are thin adapters in features that call application use cases), not in components.
- No `fetch`/`lib/api` import outside `infrastructure`/`application`.
- Enforce with `eslint-plugin-boundaries` or `dependency-cruiser`; run in CI; legacy violations burndown with a date.
- Feature ownership: approvals owns the queue shell; commercial owns quote/PO detail/actions; inventory owns part master; master-data/admin owns models. No cross-feature internal imports.

## 8.2 Session, BFF and authorisation

- Cookie: Secure, HttpOnly, SameSite=Lax/Strict, host-only, absolute 8 h, idle 30 min.
- Revocation ≤60 s via token version; rotate on password/role change.
- Server actions enforce role **and record scope**; page `requireRole` is not sufficient.
- CSRF: origin allow-list plus anti-CSRF token for non-GET; `returnTo` internal-only.
- BFF uses workload identity/token exchange, not a static service key; opaque actor ID rather than phone.
- Attachment proxy checks session, role and record; `private, no-store`.
- Admin MFA; quarterly access review.

## 8.3 Error, validation and URLs

- `AppError` + `ActionResult<T>`; status→UI table; `error.tsx`/`global-error.tsx`; request ID; no error text in URLs.
- Zod schema per feature; URL and FormData parsed with `safeParse`; field errors; `z.infer`; CI checks every action validates; OpenAPI drift check.
- `ListQuerySchema`: sort whitelist, limit 100, opaque cursor; invalid params redirect/normalize.
- Keyset pagination `(created_at, id)`; async `searchParams`; `useTransition`; back/forward/direct-URL/invalid-param tests.

## 8.4 Caching, accessibility and performance

- Session data `no-store`; reference data tagged TTL; `revalidateTag('ticket:{id}')` after decisions/corrections/imports; no cross-user cache.
- Accessibility: axe zero serious/critical; semantic tables with `aria-sort`; error summary/live region; focus after actions; dialog trap/restore; PDF alternatives.
- Performance: server components by default, `'use client'` only interactive leaves; route JS budgets; Lighthouse LCP/INP/CLS at 1280 and mobile; Suspense/loading; virtualize >100 rows; 10k-row test.

## 8.5 Testing, headers and uploads

- Vitest domain/application 90%; RTL forms; MSW API fakes; Playwright role projects/seeded fixtures; OpenAPI contract; proxy/action security tests; blocking a11y/perf.
- Nonce CSP, HSTS, nosniff, Referrer-Policy, frame-ancestors; `private,no-store` on proxy; upload validation (MIME/size/virus/EXIF); login/BFF rate limits; PII URL lint/test; export allow-list/download audit.
- CI: frozen lockfile, Node pin, env schema, ESLint boundaries, `tsc --noEmit`, dependency cycles, unit, build, Playwright, axe, size-limit, contract, header check.

## 8.6 Concurrency and commercial rules

- Mutations send `expected_version`/`If-Match`; 409 returns the current state for a diff; idempotency key is per intent and preserved on retry.
- Money in paise, server-only totals, explicit GST inclusive/exclusive rule; download audit; 10k-row import test.

---

# 9. Release and operational readiness

## 9.1 CI/CD gates

| Stage | Gate |
|---|---|
| Pre-commit/PR | Format, lint, type, unit, SAST, SCA, secret scan, license/SBOM |
| Build | Signed image, CycloneDX SBOM, container scan, provenance |
| Integration | Service tests, contract tests, migration test |
| Staging | DAST, load/soak, accessibility, E2E |
| Security | External VAPT/pen test, Android pentest, ASVS L2/OWASP API Top 10 |
| Production | Two-person approval, canary, smoke, rollback ready |

Vulnerability SLA: Critical 7 days, High 30 days, Medium 90 days; exception ≤14 days with risk acceptance. SBOM retained 12 months; images signed and verified by admission policy.

## 9.2 Incident response

- Severity: SEV1 customer/data outage, SEV2 major degradation, SEV3 limited, SEV4 minor.
- On-call: P1 15 min, P2 4 h; named rota and escalation.
- Comms: incident channel, status page, customer/business update cadence.
- Forensics: preserve logs/evidence; chain of custody.
- Regulatory: DPDP/DPB as notified; CERT-In 6-hour reporting; 180-day India logs.
- Quarterly tabletop; post-incident review within 5 business days with actions/owners.

## 9.3 Go/no-go scorecard

| Item | Evidence | Owner |
|---|---|---|
| Requirements and UAT | Signed UAT results | BA / business |
| Security | VAPT/pen test closed or accepted | Security |
| Privacy | DPIA, notice, consent, DSR tested | Legal/DPO |
| SLO/capacity | Load/soak within targets | SRE |
| DR/backup | Restore drill evidence | SRE |
| Migrations | Tested, rollback/forward plan | Backend lead |
| Accessibility | axe/manual zero critical | Frontend/QA |
| Observability | Dashboards, alerts, runbooks | SRE |
| Support | On-call, training, known issues | Service owner |
| Change | Two-person approval, rollback rehearsal | Release manager |

No evidence, no go-live.

---

# 10. Definition of Done and fitness functions

| Surface | Definition of Done |
|---|---|
| Backend service | SLO/dashboard/runbook; DB per service; contracts/tests; security checks; DR; load test; audit/PII scan |
| Android feature | Domain purity/no feature edges; state/error tests; offline/conflict; security storage; a11y; Macrobenchmark; contract |
| Dashboard feature | Layer boundaries; Zod validation; role/record tests; error/loading/empty; a11y/perf budgets; Playwright |
| Website | Allow-list projection; privacy scan; SEO/a11y/LCP; publish/unpublish; sync failure |

Architecture fitness functions (blocking CI):

1. No module/dependency cycle; allowed edges only.
2. Domain modules import no framework/transport.
3. No feature-to-feature import (Android/Dashboard).
4. Every write has an idempotency test.
5. Event schemas compatible; OpenAPI breaking check.
6. PII scan of logs/fixtures/URLs is clean.
7. SLO/alert/dashboard exist per service.
8. Backup restore and DR drill evidence current.
9. Vulnerability SLA not breached.
10. Access review current.

---

# 11. Aspirational-to-decision register

| Statement | Decision/evidence required |
|---|---|
| “Certificate pinning where stable” | Enforce pinning in release; backup pins and rotation test |
| “Refresh optional” | Decide refresh/revocation; implement or document re-login |
| “Proposed SLOs” | Owned SLO table §6.5; dashboards and alerts |
| “Restore tested quarterly” | Signed drill evidence with achieved RPO/RTO |
| “Load test at 2× target” | Capacity table §6.6; pass criteria |
| “Chaos tests” | Quarterly 3-scenario game day with pass criteria |
| “Tests retained” | Dashboard currently has no tests; add Vitest/Playwright |
| “Business hours” | Replace with 24×7 or a precise calendar |
| “Supported fleet” | Named device matrix and lab smoke |
| “Build time measured” | Budget and CI metric |
| “No PII logs” | Automated log/fixture scan |
| “Screenshot policy if required” | Enforce `FLAG_SECURE` on code/report screens |
| “Virus scan if required” | Mandatory AV/CDR before availability |
| “Service key” | Replace with workload identity; dev fallback only |
| “Where required” (retention/consent) | Data map, DPIA, retention table |

---

# 12. RACI and runbook template

| Activity | Responsible | Accountable | Consulted | Informed |
|---|---|---|---|---|
| Service design/SLO | Service owner | Architect | Security/SRE | Business |
| Security review | Security | CISO/architect | Service owner | Business |
| DPIA/DSR | DPO/legal | Business owner | Security/architect | Service owner |
| Release go/no-go | Release manager | Business owner | Security/SRE/QA | Service team |
| Incident | On-call | Service owner | Security/comms | Business |
| DR drill | SRE | IT head | Service owners | Business |
| Access review | IAM owner | Security | Managers | HR |

Runbook template: service overview and SLO; dependencies and dashboards; common alerts and first actions; rollback/replay/DLQ; escalation and contacts.

**Adoption rule:** the delta pack is production-ready only when every applicable control here has an owner, evidence and a release gate. Until then, the build may proceed only behind non-production flags.

