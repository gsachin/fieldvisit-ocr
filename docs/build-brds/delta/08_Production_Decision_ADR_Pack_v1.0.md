---
title: "Production Decision ADR Pack"
subtitle: "Anita Field Service Platform — 14 production decisions for the architecture review board"
author: "Business Analysis / Product Owner"
date: "Version 1.1 · 27 November 2026"
subject: "Architecture decision records for production identity, data, events, deployment, retention and verification"
keywords: "ADR, production architecture, microservices, security, DPDP, SLO, field service"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-08-ADR |
| Document version | 1.1 |
| Status | **Signed conditionally — 14/14 ADRs accepted with review conditions on 27 November 2026** |
| Date | 27 November 2026 |
| Source | Production Readiness Control Book v1.0, PD-01–PD-14 |
| Owner | Product Owner / Architect |
| Approval | Named decision owner per ADR; Architecture Review Board records the outcome |
| Technical review | [Doc 12](12_ADR_Technical_Review_v1.0.md) — conditional pass; 2 amendments, 7 conditions, 5 consistent |
| Security/legal review | [Doc 13](13_ADR_Security_Legal_Review_v1.0.md) — security conditional pass; legal pending counsel |
| Related | [Control Book](06_Production_Readiness_Control_Book_v1.0.md), [Architecture Addendum](05_Production_Architecture_Addendum_v1.0.md), [WIP Tracker](07_Delivery_WIP_Tracker_v1.0.md), [Decision Log](48_Decision_Log_and_ADR_Signoff_v1.0.md) |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | Business Analysis / Product Owner | Initial 14 ADRs, recommended decisions and sign-off record |
| 1.0 | 26 Nov 2026 | Business Analysis / Product Owner | Technical review: ADR-001 and ADR-010 amended; conditions added to ADR-002/003/005/006/011/012 (Doc 12) |
| 1.0 | 26 Nov 2026 | Business Analysis / Product Owner | Security/legal review: 14 security findings and 10 legal issues recorded (Doc 13); no ADR rejected |
| 1.1 | 27 Nov 2026 | Anita business owner | All 14 ADRs accepted with conditions; sign-off recorded in Doc 48 |

---

# 1. Purpose and method

The control book records **what production requires**. This pack turns each requirement into a decision that a named owner can accept, reject or condition. The recommendation is the author's; it is not a decision.

## 1.1 Decision quality bar

An ADR is ready to sign only when:

1. the decision is stated as a single sentence;
2. the operational consequence and cost are stated;
3. the rejected options and why they were rejected are recorded;
4. the security, privacy and availability consequences are explicit;
5. the owner, date and conditions are recorded;
6. the affected build items and Phase 0 tasks are linked.

## 1.2 How to run the workshop

| Step | Time | Output |
|---|---|---|
| Walk the summary table | 15 min | Confirm which ADRs are in scope for the session |
| Take each ADR | 10 min | Accept, reject, defer or condition; record the reason |
| Resolve conflicts | 15 min | One decision per topic; no parallel standards |
| Confirm costs and owners | 10 min | Funding and operational owner for each accepted ADR |
| Sign the record | 5 min | §4 sign-off table completed |

**Quorum:** Product Owner, Architect, Security lead, Anita IT representative. Finance and legal attend PD-02, PD-08, PD-11 and PD-12.

---

# 2. Decision summary

| ADR | Decision | Recommended decision | Owner | Gate | Status |
|---|---|---|---|---|---|
| ADR-001 | Tenancy model | Single-tenant deployment per Anita; optional `tenant_id` only if shared SaaS is funded | Business owner / architect | Before R1.1 | Signed (condition) |
| ADR-002 | Data residency | India primary and backup; no offshore processing without DPIA and DPA | Anita IT / legal | Before R1.1 | Signed (condition) |
| ADR-003 | Identity provider and tokens | Managed OIDC; RS256/ES256; 15-min access, 8-h refresh; admin MFA | Anita IT | R1.1 | Signed (condition) |
| ADR-004 | Service identity | mTLS/SPIFFE workload identity; short-lived tokens; no static shared key in production | Architect / IT | R1.1 | Signed (condition) |
| ADR-005 | Event platform | Kafka with schema registry; SNS/SQS fallback only if Phase 0 proves no Kafka operating capacity | Architect | R1.1 | Signed (condition) |
| ADR-006 | Orchestration | Managed Kubernetes with GitOps; one deployable per service | Anita IT | R1.1 | Signed (condition) |
| ADR-007 | Data stores | PostgreSQL per service; object storage for evidence/reports; Redis only on measured need | Architect | R1.1 | Signed (condition) |
| ADR-008 | Secrets and keys | Cloud KMS/Vault; rotation; HMAC key ID for verification codes | Security / IT | R1.1 | Signed (condition) |
| ADR-009 | Observability | OpenTelemetry traces/metrics/logs; managed backend; 90-day hot logs, 180-day security logs | IT / SRE | R1.1 | Signed (condition) |
| ADR-010 | Service count | First cut: IAM, DOC, MST, TKT, INV, CMP, NTF, AUD, GW; add SUB, COM, RPT later | Architect / delivery | R1.1 | Signed (condition) |
| ADR-011 | External providers | Approved OCR/LLM, geocoder, SMS, email, WhatsApp and push providers with DPA, residency, SLA and exit plan | Anita IT / legal | R1.1–R1.2 | Signed (condition) |
| ADR-012 | Retention | Audit 8 y; tickets/reports 8 y; evidence 7 y; transcripts 90 d; audio 30 d; GPS 1 y; app logs 90 d; security logs 180 d | Legal / service head | Before pilot | Signed (condition) |
| ADR-013 | Verification policy | 6 digits, 15-min TTL, 5 attempts, one active code, manager reissue, per-ticket/IP limits | Service head / security | R1.1 | Signed (condition) |
| ADR-014 | Billing scope | Deferred unless D-06 funds it | Business owner | R3 | Signed (condition) |

**Status count:** 0 proposed, 14 conditionally accepted, 0 rejected, 0 deferred.

---

# 3. Architecture decision records

## ADR-001 — Tenancy model

| Field | Detail |
|---|---|
| Status | Signed (condition) |
| Owner | Business owner / architect |
| Needed by | Before R1.1 |
| Decision | Single-tenant deployment per Anita; no `tenant_id` in the v1 schema. Document the tenant boundary; revisit only if a shared SaaS model is funded. |
| Context | Anita operates one field-service organisation. A shared multi-tenant model adds isolation, key-management, noisy-neighbour and DPDP obligations that are not funded or required. |
| Options | **A.** Single-tenant per deployment (recommended). **B.** Shared multi-tenant from day one. **C.** Single-tenant now, but add `tenant_id` to every table (rejected for v1). |
| Recommendation | **A.** Deploy single-tenant; do not add `tenant_id` to v1. Document the tenant boundary so a future shared model has a migration path. Do not build tenant onboarding, per-tenant keys or tenant billing. |
| Consequences | Lowest operational and security complexity; one environment per customer; a future SaaS model requires a schema migration, new isolation tests and a new ADR/DPIA. |
| Guardrails | No cross-tenant query path; tenant boundary documented in the threat model; no tenant onboarding or per-tenant keys; a future shared model requires a new ADR and DPIA. |
| Evidence | Control Book PD-01, §4.1; Architecture Addendum §2 |

## ADR-002 — Data residency

| Field | Detail |
|---|---|
| Status | Signed (condition) |
| Owner | Anita IT / legal |
| Needed by | Before R1.1 |
| Decision | Primary and backup data remain in an India region; no offshore processing without a DPIA and DPA. |
| Context | Customer names, phone numbers, addresses, equipment serials and signatures are personal data. Vendors may process OCR, LLM, email, SMS, push or analytics outside India. |
| Options | **A.** India-only region and India-only subprocessors (recommended). **B.** India primary with approved offshore subprocessors under DPA/DPIA. **C.** Global default. |
| Recommendation | **A** for primary, backup and evidence; **B** only for a named subprocessor approved in writing after DPIA. |
| Consequences | Vendor choice is constrained; latency and cost may be higher; exit and data-deletion terms must be contractual. |
| Guardrails | Data-flow map includes telemetry, provider sandboxes, backups and support access; subprocessor register; no production data in non-approved vendor sandboxes; residency test in Phase 0. |
| Evidence | Control Book PD-02, §4.2; DPIA in Phase 0 P0-15 |

## ADR-003 — Identity provider and token policy

| Field | Detail |
|---|---|
| Status | Signed (condition) |
| Owner | Anita IT |
| Needed by | R1.1 |
| Decision | Use a managed OIDC identity provider; sign access tokens with RS256 or ES256; 15-minute access token, 8-hour refresh token; MFA for administrators. |
| Context | The current backend issues JWTs and the dashboard uses an HTTP-only cookie with a BFF. Android stores a token. Production needs refresh, revocation, MFA and a stable identity source. |
| Options | **A.** Managed OIDC provider (recommended). **B.** Self-hosted Keycloak. **C.** Keep the current in-house JWT issuer and add refresh/revocation. |
| Recommendation | **A.** Keep the backend as a resource server; the provider owns authentication, MFA and session policy. |
| Consequences | New vendor dependency and cost; simpler security operations; requires user migration and role mapping. |
| Guardrails | Short access lifetime; refresh rotation; revocation on deactivate; no token in logs; admin MFA; emergency admin account in a break-glass process. The BFF uses token exchange and an opaque actor claim; Android implements refresh/rotation and the 401 policy; no client-supplied actor identity. |
| Evidence | Control Book PD-03, §3.1; IAM-06, AND-01/27, DB-01 |

## ADR-004 — Service identity and trust

| Field | Detail |
|---|---|
| Status | Signed (condition) |
| Owner | Architect / IT |
| Needed by | R1.1 |
| Decision | Use mTLS with SPIFFE workload identity and short-lived service tokens; the static service key is a development/pilot fallback only and cannot be enabled in production. |
| Context | The dashboard BFF currently uses a static service key and actor phone. A shared static key cannot prove workload identity, is hard to rotate and collapses the audit trail. |
| Options | **A.** mTLS/SPIFFE with short-lived tokens (recommended). **B.** Static service key with network allow-list. **C.** Signed service JWT only, no mTLS. |
| Recommendation | **A.** Each deployable gets a SPIFFE identity; the gateway validates mTLS and forwards an opaque actor ID; services re-check role and scope. |
| Consequences | Requires a service mesh or equivalent, certificate rotation and local development certificates; higher platform complexity, stronger production posture. |
| Guardrails | Production configuration check fails if the static key is set; certificates rotate automatically; actor ID is opaque and cannot be forged by the client; audit includes workload identity. |
| Evidence | Control Book PD-04, §3.2; IAM-02, GW-04 |

## ADR-005 — Event platform and schema registry

| Field | Detail |
|---|---|
| Status | Signed (condition) |
| Owner | Architect |
| Needed by | R1.1 |
| Decision | Use Kafka with a schema registry for integration events; use SNS/SQS only if Phase 0 proves the team cannot operate Kafka. |
| Context | The platform needs at least 22 event types, ordering, replay, outbox/inbox, sagas and dead-letter handling. The current outbox is write-only. |
| Options | **A.** Kafka with schema registry (recommended). **B.** SNS/SQS + EventBridge with a schema registry. **C.** Database polling only. |
| Recommendation | **A.** Kafka gives ordering, replay and consumer isolation for the ticket/completion/inventory flows. Managed MSK reduces operational load. |
| Consequences | Higher platform cost and Kafka skills; schema compatibility discipline; local development needs containers. |
| Guardrails | CloudEvents envelope; mandatory schema registry in both options; compatibility mode; DLQ and replay runbook; outbox/inbox; no event without an owner and retention policy. Events stay in the India region, retain ≥7 days and carry no PII beyond the minimum. |
| Evidence | Control Book PD-05, §6.1, §6.3; Architecture Addendum §4 |

## ADR-006 — Orchestration and deployment

| Field | Detail |
|---|---|
| Status | Signed (condition) |
| Owner | Anita IT |
| Needed by | R1.1 |
| Decision | Use managed Kubernetes with GitOps; one deployable per service; no shared deployment unit for independent services. |
| Context | The target is 9 first-cut deployables with independent scaling and failure domains. The current monolith is a single deployment. |
| Options | **A.** Managed Kubernetes + GitOps (recommended). **B.** Managed container service (ECS/Fargate) + GitOps. **C.** Virtual machines with systemd. |
| Recommendation | **A.** Kubernetes supports mTLS/SPIFFE, per-service scaling, canary and policy enforcement. If Anita IT has no Kubernetes capability, **B** is the fallback and ADR-004 must be re-evaluated. |
| Consequences | Platform skills and cost; stronger isolation and progressive delivery; requires namespace, policy and cost controls. |
| Guardrails | One namespace per environment; resource quotas; network policies; no latest tags; signed images; GitOps reconciliation; rollback tested. SPIFFE requires a service mesh or equivalent; the ECS/Fargate fallback re-opens ADR-004 before sign-off. |
| Evidence | Control Book PD-06, §6.8, §9.1 |

## ADR-007 — Data stores and ownership

| Field | Detail |
|---|---|
| Status | Signed (condition) |
| Owner | Architect |
| Needed by | R1.1 |
| Decision | PostgreSQL per service; object storage for evidence and reports; Redis only when a measured need is proven. |
| Context | The current monolith has 22 tables in one database. Data ownership must be explicit before extraction; evidence and PDFs are large objects. |
| Options | **A.** Database per service (recommended). **B.** Shared database with schema-per-service. **C.** Shared database and shared tables. |
| Recommendation | **A.** Each service owns its schema; cross-service reads use APIs or events, not joins. |
| Consequences | Distributed transactions are replaced by sagas; reporting needs a projection; operational overhead increases. |
| Guardrails | No cross-service database credentials; no shared tables; migrations owned per service; backup/restore per service; reporting via RPT projection only. |
| Evidence | Control Book PD-07, §6.2, §6.10; Architecture Addendum §2 |

## ADR-008 — Secrets and key management

| Field | Detail |
|---|---|
| Status | Signed (condition) |
| Owner | Security / IT |
| Needed by | R1.1 |
| Decision | Use cloud KMS or Vault for secrets; rotate; use a key ID with the verification-code HMAC so keys can rotate without invalidating active codes. |
| Context | The dashboard currently uses a static service key; the verification code uses an HMAC secret. Secrets in environment files or images are not acceptable in production. |
| Options | **A.** Cloud KMS + secret manager (recommended). **B.** Self-hosted Vault. **C.** Encrypted environment files. |
| Recommendation | **A.** Use the cloud provider's KMS/secret manager; Vault only if multi-cloud or on-premise requires it. |
| Consequences | Rotation and audit become manageable; application startup depends on the secret manager; local development needs a safe emulator. |
| Guardrails | No secret in git, image or log; rotation runbook; break-glass procedure; HMAC key ID stored with the code; old keys retained only for the TTL window. |
| Evidence | Control Book PD-08, §3.5, §5; CMP-01 |

## ADR-009 — Observability and telemetry

| Field | Detail |
|---|---|
| Status | Signed (condition) |
| Owner | IT / SRE |
| Needed by | R1.1 |
| Decision | Use OpenTelemetry for traces, metrics and logs; a managed observability backend; 90-day hot logs and 180-day security logs. |
| Context | Health/ready endpoints exist but metrics, traces and alerting are limited. SLOs and incident response cannot operate without telemetry. |
| Options | **A.** OpenTelemetry + managed backend (recommended). **B.** Vendor-specific agents. **C.** Logs only. |
| Recommendation | **A.** Instrument gateway and services; propagate request ID and trace context; define per-service SLIs. |
| Consequences | Telemetry cost and cardinality control; faster diagnosis; requires dashboards and on-call ownership. |
| Guardrails | No PII in logs or trace attributes; sampling policy; retention; alert routing; dashboards for outbox/DLQ, latency, errors and saturation. |
| Evidence | Control Book PD-09, §6.5, §9.1; GW-05 |

## ADR-010 — Service count and extraction order

| Field | Detail |
|---|---|
| Status | Signed (condition) |
| Owner | Architect / delivery |
| Needed by | R1.1 |
| Decision | Start with 9 deployables: IAM, DOC, MST, TKT, INV, CMP, NTF, AUD, GW. Add SUB, COM and RPT when contracts and cadence justify them. |
| Context | The current monolith has 47 `/v1` operations and 22 tables. Extracting 12 services at once would multiply delivery and operational risk. |
| Options | **A.** 9 first-cut services, then 3 (recommended). **B.** All 12 immediately. **C.** Keep the monolith and defer extraction. |
| Recommendation | **A.** Extract behind contracts and a strangler facade; keep the monolith as the working system until each service passes contract and SLO tests. |
| Consequences | Some services remain logically grouped at first; extraction is sequenced; reporting and commercial follow the core flow. COM owns commercial data from R1.2 and SUB/RPT own their data from first use, even while they run inside the monolith. |
| Guardrails | No big-bang rewrite; each extraction has a rollback; data ownership matrix; contract tests; no shared database. Deployment extraction is not a data-ownership delay: the owning contract exists before the consumer is built. |
| Evidence | Control Book PD-10, §6.10; Architecture Addendum §1 |

## ADR-011 — External providers

| Field | Detail |
|---|---|
| Status | Signed (condition) |
| Owner | Anita IT / legal |
| Needed by | R1.1–R1.2 |
| Decision | Use approved providers for OCR/LLM, geocoder, SMS, email, WhatsApp and push, each with DPA, India residency, SLA, failover and exit plan. |
| Context | The app and backend depend on OCR/LLM and need SMS/email/push for the customer code and notifications. Provider choice affects privacy, cost, delivery and availability. |
| Options | **A.** Approved-provider panel with contracts and failover (recommended). **B.** Single provider per channel. **C.** Build in-house. |
| Recommendation | **A.** Two SMS providers where delivery is critical; one email provider with a fallback relay; FCM for push; India-resident OCR; LLM only with a DPA and no training on customer data. WhatsApp only under D-08. |
| Consequences | Procurement and integration work; higher resilience; per-message cost and template approval. |
| Guardrails | Provider acceptance checklist: DPA, India residency, SLA, failover, exit/deletion terms, no training on customer data. No PII in URLs; template allow-list; delivery receipt; failover test. WhatsApp only after D-08. |
| Evidence | Control Book PD-11, §4.2; SUB-03/04/06, NTF-02, AND-06/25 |

## ADR-012 — Retention and deletion

| Field | Detail |
|---|---|
| Status | Signed (condition) |
| Owner | Legal / service head |
| Needed by | Before pilot |
| Decision | Retain audit 8 years; tickets and reports 8 years; evidence 7 years; transcripts 90 days; audio 30 days; GPS 1 year; app logs 90 days; security logs 180 days. |
| Context | DPDP requires purpose limitation, minimisation and deletion. Operational and statutory needs differ by record type. |
| Options | **A.** Tiered retention as stated (recommended). **B.** Retain everything indefinitely. **C.** Delete all operational data after 1 year. |
| Recommendation | **A.** Apply legal hold and deletion approval; purge derived copies and caches on the same schedule. |
| Consequences | Storage cost is controlled; deletion jobs and legal hold must be built; some analytics history is shortened. |
| Guardrails | Retention class on every record; deletion request/approval/job/audit; backup expiry aligned; no PII in logs beyond the retention window. Event log and replay retention align with the record retention; events are included in legal hold/deletion and carry no PII beyond the minimum. |
| Evidence | Control Book PD-12, §4.3; DOC-04 |

## ADR-013 — Customer verification policy

| Field | Detail |
|---|---|
| Status | Signed (condition) |
| Owner | Service head / security |
| Needed by | R1.1 |
| Decision | Use a 6-digit code, 15-minute TTL, 5 attempts, one active code per ticket, manager reissue, and per-ticket/IP rate limits; the engineer never sees the code. |
| Context | The current app issues and displays the code to the engineer, which defeats customer confirmation. The code proves the customer accepted the work. |
| Options | **A.** Customer-held code delivered by SMS/WhatsApp/email (recommended). **B.** Customer signature on the device. **C.** Manager override only. |
| Recommendation | **A.** Deliver to the customer contact through an approved channel; store only a hash; show status/attempts/expiry to the engineer, never the code. |
| Consequences | Requires a verified customer contact and a delivery channel; some visits may need a manager reissue; offline completion must wait for verification or use an approved exception. |
| Guardrails | One active code; attempt lockout; reissue audit; no code in logs/payloads/screens; delivery receipt; fraud tests; manager override reason. |
| Evidence | Control Book PD-13, §5; CMP-01, NTF-04, AND-21 |

## ADR-014 — Billing scope

| Field | Detail |
|---|---|
| Status | Signed (condition) |
| Owner | Business owner |
| Needed by | R3 |
| Decision | Defer invoicing, payments and credit notes unless D-06 funds the module. |
| Context | Billing is not required for the field-service flow and has accounting, tax and reconciliation obligations. The v2.2 BRD records it as a decision, not a committed requirement. |
| Options | **A.** Defer (recommended). **B.** Build a minimal invoice view. **C.** Integrate an accounting package. |
| Recommendation | **A.** Keep quotation/PO/release in R1.2; revisit billing when D-06 is funded. |
| Consequences | No invoice/payment tracking in the platform; finance continues in the current system. |
| Guardrails | Do not add billing tables or screens by stealth; any future build needs an ADR, accounting sign-off and reconciliation tests. |
| Evidence | Control Book PD-14; DB-30, COM-07 |

---

# 4. Sign-off record

| ADR | Decision owner | Decision (accept / reject / condition) | Date | Conditions / reason |
|---|---|---|---|---|
| ADR-001 | Business owner / architect | Accept with conditions | 2026-11-27 | Doc 12 conditions; Doc 48 chat attestation |
| ADR-002 | Anita IT / legal | Accept with conditions | 2026-11-27 | Doc 12 conditions; Doc 48 chat attestation |
| ADR-003 | Anita IT | Accept with conditions | 2026-11-27 | Doc 12 conditions; Doc 48 chat attestation |
| ADR-004 | Architect / IT | Accept with conditions | 2026-11-27 | Doc 12 conditions; Doc 48 chat attestation |
| ADR-005 | Architect | Accept with conditions | 2026-11-27 | Doc 12 conditions; Doc 48 chat attestation |
| ADR-006 | Anita IT | Accept with conditions | 2026-11-27 | Doc 12 conditions; Doc 48 chat attestation |
| ADR-007 | Architect | Accept with conditions | 2026-11-27 | Doc 12 conditions; Doc 48 chat attestation |
| ADR-008 | Security / IT | Accept with conditions | 2026-11-27 | Doc 12 conditions; Doc 48 chat attestation |
| ADR-009 | IT / SRE | Accept with conditions | 2026-11-27 | Doc 12 conditions; Doc 48 chat attestation |
| ADR-010 | Architect / delivery | Accept with conditions | 2026-11-27 | Doc 12 conditions; Doc 48 chat attestation |
| ADR-011 | Anita IT / legal | Accept with conditions | 2026-11-27 | Doc 12 conditions; Doc 48 chat attestation |
| ADR-012 | Legal / service head | Accept with conditions | 2026-11-27 | Doc 12 conditions; Doc 48 chat attestation |
| ADR-013 | Service head / security | Accept with conditions | 2026-11-27 | Doc 12 conditions; Doc 48 chat attestation |
| ADR-014 | Business owner | Accept with conditions | 2026-11-27 | Doc 12 conditions; Doc 48 chat attestation |

**Recording rule:** an accepted ADR updates the control book and the WIP tracker on the same day. A rejected ADR must name the replacement decision; a deferred ADR must name an owner and a date.

**Signature record (27 Nov 2026):** all 14 ADRs were accepted with conditions by the Anita business owner via chat attestation. The machine-readable record is `architecture/decision_log.json`; see Doc 48. PD-02, PD-08, PD-11 and PD-12 remain subject to client counsel/DPO sign-off.

---

# 5. Consequences for the build

| If accepted | Build effect |
|---|---|
| ADR-001–ADR-004 | Gate 0 and R1.1 identity/session work can start; IAM-02, GW-04 and AND-01/27 unblock |
| ADR-005–ADR-007 | Event registry, service extraction and data ownership can be baselined; GW-01/AUD-04 unblock |
| ADR-008–ADR-009 | Secrets, HMAC rotation and observability can be built; CMP-01 and GW-05 unblock |
| ADR-010 | The 9-service extraction order is fixed; functional ownership starts now, while SUB/COM/RPT may remain deployed in the monolith until their extraction gate |
| ADR-011 | OCR, SMS, email and push integrations can be procured; NTF-02 and SUB-03 unblock |
| ADR-012 | DOC-04 retention and deletion can be designed |
| ADR-013 | CMP-01, NTF-04 and AND-21 can be built; the engineer-display path is removed |
| ADR-014 | R3 billing remains out of committed scope |

**No ADR is a substitute for a business decision.** D-01, D-02, D-03, D-04, D-05 and D-07 remain with the client and are recorded in [Doc 09](09_Business_Decision_Briefs_v1.0.md).

---

# 6. Security and legal review

The [Security and Legal Review](13_ADR_Security_Legal_Review_v1.0.md) records 14 security findings and 10 legal issues.

- **Security:** conditional pass; 0 critical, 5 high, 7 medium, 2 low. The five high findings — object-level authorisation, admin MFA/session revocation, service identity, event payload security and evidence AV/CDR — must have Gate 0 evidence.
- **Legal:** pending client counsel. DPDP role map, notice/consent, DSR, breach notification, residency/subprocessors, retention, code/signature evidence, SMS/WhatsApp and vendor contracts need written decisions before pilot.
- **No ADR is rejected.** An ADR accepted without its security condition is incomplete.

The combined sign-off ORDER is: technical review (Doc 12) → security review (Doc 13, complete) → legal review (Doc 13, pending) → decision workshop → ADR signature.
