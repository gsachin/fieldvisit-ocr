---
title: "ADR Technical Review"
subtitle: "Anita Field Service Platform — cross-module contract and architecture review of PD-01–PD-14"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Technical review of the production decision ADRs and the contracts between backend services and client projects"
keywords: "ADR review, contracts, microservices, Android, dashboard, events, architecture"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-12-AR |
| Document version | 1.0 |
| Status | **Technical review complete — conditional pass** |
| Date | 26 November 2026 |
| Review scope | ADR-001–ADR-014 and the contracts between backend services, Android, dashboard and website |
| Reviewed against | Control Book v1.0; Architecture Addendum v1.0; Backend LLD v1.0; Dashboard/Android/Website LLDs; build BRDs 00–04 |
| Owner | Architect / Product Owner |
| Next review | W1-03 security and legal review; W1-04 decision workshop |
| Related | [ADR Pack](08_Production_Decision_ADR_Pack_v1.0.md), [WIP Tracker](07_Delivery_WIP_Tracker_v1.0.md), [Backend LLD](02_Backend_Delta_LLD_v1.0.md) |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | Business Analysis / Product Owner | Technical review of 14 ADRs; 2 amendments, 7 conditions, 5 consistent; cross-module contract matrix |

---

# 1. Outcome

**Verdict: conditional pass.** None of the 14 ADRs is rejected. The target architecture is coherent, but two ADRs need amendment before sign-off and seven need conditions recorded. Five are consistent as written.

| Verdict | ADRs | Count |
|---|---|---:|
| **Amend before sign-off** | ADR-001, ADR-010 | 2 |
| **Consistent with conditions** | ADR-002, ADR-003, ADR-004, ADR-005, ADR-006, ADR-011, ADR-012 | 7 |
| **Consistent as written** | ADR-007, ADR-008, ADR-009, ADR-013, ADR-014 | 5 |
| **Rejected** | — | 0 |

**What changed as a result of this review:**

1. ADR-001 no longer adds an optional `tenant_id` to the v1 schema. Single-tenant is the decision; a future shared SaaS model needs a new ADR and DPIA.
2. ADR-010 now separates **functional ownership** from **deployment extraction**: COM owns commercial data from R1.2 even while it remains inside the monolith.
3. Conditions were added to ADR-003, ADR-005, ADR-006 and ADR-012 for token exchange, event residency/retention, mesh dependency and event-log retention.
4. A direct contradiction was corrected in the Backend LLD: IAM-02 and GW-04 were listed in the no-delta register although they are Partial because production workload identity is not implemented.

---

# 2. Review method

Each ADR was checked against nine criteria:

| Criterion | Question |
|---|---|
| C-01 Ownership | Is there one owner for each contract and each data set? |
| C-02 Dependency direction | Do consumers depend on producers, never the reverse? |
| C-03 Identity and authorisation | Can every call be attributed to a user, workload and scope? |
| C-04 Data and migration | Is the system of record explicit, with a tested rollback? |
| C-05 Event compatibility | Is the event envelope versioned, ordered and replayable? |
| C-06 Security and privacy | Are secrets, PII, evidence and retention controlled? |
| C-07 Operability | Are SLOs, telemetry, runbooks and failure modes defined? |
| C-08 Cost and reversibility | Is the operational cost understood and the decision reversible? |
| C-09 Traceability | Does each ADR map to build items, Phase 0 tasks and a release gate? |

A finding is **blocking** only if it prevents a contract from being frozen or a security control from being tested. Style issues are not recorded.

---

# 3. ADR findings

| ADR | Verdict | Finding | Condition / amendment applied | Linked items |
|---|---|---|---|---|
| ADR-001 Tenancy | **Amend** | The optional `tenant_id` guardrail adds schema and authorisation complexity without a funded shared-SaaS model. It also weakens the single-tenant decision. | Removed `tenant_id` from the v1 schema. Document the tenant boundary in the threat model; revisiting shared SaaS requires a new ADR and DPIA. | PD-01; P0-14 |
| ADR-002 Residency | Conditions | The decision covers primary data but not telemetry, provider sandboxes, backups or support access. | Add a data-flow/subprocessor map to the DPIA, including observability and provider regions; no production data in non-approved sandboxes. | PD-02; P0-15; PD-11 |
| ADR-003 Identity | Conditions | The BFF token exchange, opaque actor claim and Android refresh/revocation path are not specified. The current actor-phone pattern must not survive. | Specify token exchange and actor claim in P0-02; Android refresh/rotation and 401 policy in P0-09; no client-supplied actor identity. | IAM-02/06; GW-04; AND-01/27 |
| ADR-004 Service identity | Conditions | SPIFFE/mTLS requires a mesh or equivalent; the ADR does not name the dependency. Local development and certificate rotation are undefined. | Record the mesh dependency; define local certificates and rotation. If ADR-006 chooses a non-mesh platform, ADR-004 must be re-evaluated before sign-off. | IAM-02; GW-04; P0-05 |
| ADR-005 Event platform | Conditions | Kafka is recommended, but the SNS/SQS fallback must preserve ordering, replay and schema compatibility; event retention and residency are not stated. | Add schema registry as mandatory in both options; event retention ≥7 days; India region; no PII beyond the minimum. | GW-01; AUD-04; P0-03 |
| ADR-006 Orchestration | Conditions | Managed Kubernetes is recommended, but the ECS/Fargate fallback conflicts with SPIFFE unless an equivalent mesh is available. | State that the fallback re-opens ADR-004; require network policy, signed images and GitOps in either option. | PD-06; P0-05 |
| ADR-007 Data stores | Consistent | One database per service, object storage and RPT projection are coherent. No cross-service joins; reporting reads a projection. | None. Enforce no shared database credentials and no cross-service schema access in CI. | RPT-01/02; P0-04 |
| ADR-008 Secrets | Consistent | KMS/Vault, rotation and HMAC key ID are coherent. | Ensure the old key remains valid only for the active code TTL window; audit key use. | CMP-01; P0-18 |
| ADR-009 Observability | Consistent | OpenTelemetry and 90/180-day retention align with the control book. | Redact PII in logs/traces; control metric cardinality; include outbox/DLQ dashboards. | GW-05; P0-07 |
| ADR-010 Service count | **Amend** | The 9-deployable first cut is sound, but it could be read as COM having no ownership until extraction. COM is needed in R1.2. | Clarify that functional ownership starts now; extraction is deferred. The COM contract must exist before R1.2 even if COM runs in the monolith. | COM-01–06; PD-10 |
| ADR-011 Providers | Conditions | The approved-provider panel is sound, but DPA, residency, failover and exit are not acceptance criteria; WhatsApp depends on D-08. | Add provider acceptance checklist: DPA, India residency, SLA, failover, exit/deletion, no training on customer data. WhatsApp only after D-08. | SUB-03/04/06; NTF-02; D-08 |
| ADR-012 Retention | Conditions | Retention is defined per record, but event-log and replay retention are not aligned; events may carry PII. | Align event retention and replay window with the record retention; minimise PII in events; include event store in deletion/legal hold. | DOC-04; AUD-04; PD-12 |
| ADR-013 Verification | Consistent | Six digits, 15 minutes, five attempts, one active code, manager reissue and no engineer display are coherent. | Add delivery receipt and no-code-in-event test; per-ticket/IP/actor limits. | CMP-01; NTF-04; AND-21 |
| ADR-014 Billing | Consistent | Deferral is consistent with D-06 and the R3 gate. | Do not add invoice/payment fields to the quotation/PO contract by stealth. | DB-30; COM-07; D-06 |

---

# 4. Cross-module contract matrix

This is the contract chain the build must follow. A consumer is not built against a producer until the producer contract is frozen and tested.

| # | Contract | Producer / owner | Consumers | Artifact and version | Compatibility rule | ADR | Status |
|---:|---|---|---|---|---|---|---|
| 1 | User session and identity | IAM | Dashboard BFF, Android, all services | OIDC/JWT; opaque actor claim; 15-min access / 8-h refresh | Additive claims only; revoke on deactivate; admin MFA | ADR-003 | Condition: token exchange spec |
| 2 | Workload identity | GW / platform | All services | SPIFFE ID + mTLS; short-lived service token | Trust domain fixed; certificate rotation; no static key in prod | ADR-004/006 | Condition: mesh decision |
| 3 | Gateway and error contract | GW | Android, Dashboard, Website | OpenAPI 3.x; problem+JSON; request ID; cursor pagination | `/v1` additive; breaking change `/v2` + sunset | ADR-010 | Aligned |
| 4 | Identifier contract | MST / TKT / CMP | All clients, documents, reports | `centre_crm_id`, `equipment_crm_id`, `ticket_id`, `service_report_no` | Immutable; unique; never reused; fixed regex | ADR-007/010 | Aligned; blocked on D-02 |
| 5 | Job-status contract | TKT | Android, Dashboard, CMP | Enum: Parts Awaited, Incomplete, Under Observation, Complete | Additive enum only in v2; one label matrix | ADR-010 | Aligned; blocked on D-07 |
| 6 | Completion and verification | CMP / NTF | Android, Dashboard, AUD | Code status/verify; report number; delivery receipt | One active code; no code in payload; immutable report number | ADR-013 | Aligned; blocked on D-04 |
| 7 | Master data | MST | TKT, INV, COM, Android, Dashboard | Centre/equipment/model APIs; CRM IDs; contract/SW | Cache TTL + invalidation event; no cross-DB read | ADR-007 | Aligned |
| 8 | Inventory | INV | TKT, COM, Android, Dashboard | Material, availability, signed ledger, price snapshot | No negative stock without authorised override; idempotent movement | ADR-007/010 | Aligned; blocked on D-05 |
| 9 | Commercial | COM | INV, NTF, TKT, Android, Dashboard | Quotation, PO, release, GST PDF, register | Issued quote/PO immutable; versioned; no billing fields | ADR-010/014 | Aligned; blocked on D-03 |
| 10 | Service report | CMP / DOC | Android, Dashboard, RPT | Report number, template version, PDF, photos, signatures | Report number immutable; reissue adds version | ADR-007 | Aligned; blocked on D-03 |
| 11 | Notifications | NTF | All producers | `notification.requested` / `delivered` / `failed`; templates | Idempotent send; no code persisted; provider receipt | ADR-011/013 | Aligned; blocked on PD-11/D-08 |
| 12 | Integration events | All producers | All consumers | CloudEvents 1.0; 22-event matrix; schema registry | Major version for breaking change; replay supported | ADR-005 | Condition: retention/residency |
| 13 | Audit and idempotency | AUD | All services | `audit.recorded`; actor+scope+key idempotency | Immutable audit; cross-actor reuse conflicts; TTL cleanup | ADR-008/009 | Aligned |
| 14 | Reporting and catalogue | RPT | Dashboard, Website | Read-model/projection; allow-listed catalogue | No operational data; freshness stated; projection rebuild | ADR-007/014 | Aligned; R3 blocked on D-06 |
| 15 | Retention and deletion | DOC / AUD | All services | Retention class; legal hold; deletion job | Event store included; deletion audited; backup expiry aligned | ADR-012 | Condition: event retention |

## 4.1 Contract dependency order

The contracts must be frozen in this order. Building a consumer earlier creates rework.

| Order | Contract set | Why first | Can start before decisions? |
|---:|---|---|---|
| 1 | IAM/session, gateway/error, audit/idempotency | Every service and client uses them; stable domain | Yes, except actor-claim detail |
| 2 | Master data + identifier | Ticket, completion, commercial and documents all carry these IDs | No — D-02 |
| 3 | Ticket + job status | Completion, Android and dashboard flows depend on them | No — D-01/D-07 |
| 4 | Inventory + commercial | Quote/PO/release depend on part master and ticket | No — D-03/D-05 |
| 5 | Completion + notification | Report and customer code depend on ticket, documents and NTF | No — D-03/D-04 |
| 6 | Reporting + catalogue | Read models consume events from all prior contracts | No — D-06 |

**Rule:** a producer contract is frozen before its consumer sprint starts. Android and dashboard do not invent fields; they consume the published schema and raise a change request if a field is missing.

---

# 5. Document corrections applied

| Document | Section | Correction | Reason |
|---|---|---|---|
| `02_Backend_Delta_LLD_v1.0.md` | §19 No-delta register | Removed IAM-02 and GW-04 from the implemented list; added an explicit Partial note | Contradicted the status summary and ADR-004; static service key is not production workload identity |
| `08_Production_Decision_ADR_Pack_v1.0.md` | ADR-001 | Removed optional `tenant_id` from v1; future SaaS needs a new ADR/DPIA | Single-tenant decision; avoids unfunded schema complexity |
| `08_Production_Decision_ADR_Pack_v1.0.md` | ADR-010 | Added functional-ownership clarification for COM/SUB/RPT | 9 deployables is an extraction order, not a data-ownership delay |
| `08_Production_Decision_ADR_Pack_v1.0.md` | ADR-003, 005, 006, 012 | Added conditions for token exchange, event residency/retention, mesh dependency and event-log retention | Cross-module contract and privacy gaps |
| `08_Production_Decision_ADR_Pack_v1.0.md` | Version history | Recorded the technical review and amendments | Traceability |

No change was made to BRD v2.2 or the build BRDs. Business decisions D-01–D-08 remain open with the client.

---

# 6. Open conditions and owners

| ID | Condition | Owner | Due | Blocks |
|---|---|---|---|---|
| CON-01 | Accept ADR-001 amendment (no `tenant_id` in v1) | Architect / business owner | ADR sign-off | P0-04 |
| CON-02 | Accept ADR-010 functional-ownership clarification | Architect / delivery | ADR sign-off | COM contract, R1.2 |
| CON-03 | Specify BFF token exchange, actor claim and Android refresh | IAM / Security | P0-02 | GW-04, AND-01/27 |
| CON-04 | Confirm mesh/platform; if not Kubernetes, re-evaluate ADR-004 | Platform / IT | ADR-006 sign-off | IAM-02, P0-05 |
| CON-05 | Confirm event retention, India region and schema registry | Architect / Security | P0-03 | Events, AUD-04 |
| CON-06 | Align event store with retention/legal hold and PII minimisation | Legal / Security | PD-12 | DOC-04, AUD-04 |
| CON-07 | Sign D-02 identifier formats and migration | Client service head / IT | Before R1.1 | TKT-02, MST-02/04, CMP-02 |
| CON-08 | Sign D-07 job-status labels | Client service head | Before R1.1 | TKT-03/06, CMP-03/06 |
| CON-09 | Sign D-04 code delivery | Client service operations | Before R1.1 | CMP-01, NTF-04, AND-21 |
| CON-10 | Sign D-03 templates | Client finance / service | Before R1.1 report | CMP-02, COM-01–04 |
| CON-11 | Sign D-01 ticket types | Client service head | Before R1.1 | TKT-01, AND-11/12 |
| CON-12 | Sign D-05 part master | Client stores / finance | Before R1.2 | INV-01/02, DB-15 |
| CON-13 | Sign D-08 WhatsApp delivery | Client business owner / IT | Before R1.2 | COM-03, NTF-02 |

---

# 7. Recommendation

1. **W1-02 conditional pass** is recorded. The ADR pack is ready for W1-03 security/legal review and W1-04 decision workshop, with the 2 amendments applied.
2. **Do not freeze identifier, job-status, completion or commercial contracts** before D-02, D-07, D-03 and D-04 are signed. The IAM/gateway/audit skeleton may proceed because it is not blocked by a business decision.
3. **Freeze contracts in the order in §4.1.** Android and dashboard consumers follow the producer schema; they do not pre-empt it.
4. **Carry the 13 open conditions into the WIP tracker.** CON-01/CON-02 are closed by accepting the amended ADRs; CON-03–CON-06 are Phase 0 tasks; CON-07–CON-13 are client decisions.
5. **Re-review after the decision workshop** only if an ADR changes. The contract matrix is the baseline for P0-02.

---

# 8. Evidence

- [Production Readiness Control Book](06_Production_Readiness_Control_Book_v1.0.md) — PD-01–PD-14, §3–§9.
- [Production Architecture Addendum](05_Production_Architecture_Addendum_v1.0.md) — §2 service ownership, communication, data and API lifecycle.
- [Backend Delta LLD](02_Backend_Delta_LLD_v1.0.md) — §2 wrong fixes, §15–§19 schema/API/event/no-delta.
- [Dashboard Delta LLD](01_Dashboard_Delta_LLD_v1.0.md), [Android Delta LLD](03_Android_Delta_LLD_v1.0.md), [Website Delta LLD](04_Website_Delta_LLD_v1.0.md).
- Build BRDs 00–04 and BRD v2.2.
- Current code baseline: backend 114 tests; Android 0.9.0; dashboard build/smoke.

**No customer data, credential or unredacted evidence was used in this review.**
