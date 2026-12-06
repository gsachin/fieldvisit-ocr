# ADR-017 — Event Backbone and Schema Registry

- **Status:** Proposed — ARB decision required
- **Date:** 2026-12-05
- **Owners:** Architect, Platform/SRE
- **Related:** ADR-005 (event platform), ADR-007 (data stores); `09-microservices-architecture.md` §5.3, §7; `08-microservices-dry-run-report.md` DR-08

## Context

The project has 22 frozen CloudEvents families but no broker, publisher or dispatcher. The microservices target needs at-least-once domain events, ordering by aggregate key, schema compatibility, replay and a DLQ. ADR-005 selects Kafka + schema registry; this ADR chooses the managed implementation.

## Options

| Option | Pros | Cons |
|---|---|---|
| **Amazon MSK Serverless + AWS Glue Schema Registry** | Managed Kafka, IAM auth, TLS, no broker sizing; Glue supports JSON Schema/Avro; India region; scale-up path to MSK provisioned | MSK Serverless quotas/throughput limits; Glue registry less feature-rich than Apicurio/Confluent |
| MSK provisioned | Full control, higher throughput | Broker/ops overhead; overkill at 500 users/2k tickets per month |
| Confluent Cloud | Strong schema registry/connect | Cost, vendor lock-in, data-processing review |
| Redpanda | Kafka-compatible, simple ops | New vendor/ops skill; India availability check |
| SNS/SQS | Managed, cheap | No log replay/ordering key semantics across topics; ADR-005 fallback only |

## Decision

Use **Amazon MSK Serverless** with **AWS Glue Schema Registry**, CloudEvents 1.0 JSON payloads:
- One topic family per domain (`submission`, `centre`, `ticket`, `material`, `commercial`, `notification`, `audit`, `report`, `catalogue`); aggregate key = ordering key.
- IAM/SASL authentication + TLS; per-service topic ACLs; no anonymous access.
- Schema registry compatibility: **backward-transitive**; a breaking change creates `.v2` with dual publish.
- Transactional outbox per service; dispatcher with exponential backoff, DLQ, replay window 7 days; consumers idempotent by `(consumer, event.id)`.
- 13 blocked event families stay blocked until D-01/D-02/D-03/D-04/D-06/D-07 are signed; no bypass.
- If MSK Serverless limits are hit, migrate to MSK provisioned with the same topics/ACLs; no application change.

## Rationale

MSK Serverless removes broker capacity management at a scale that does not justify provisioned Kafka, while preserving the ADR-005 Kafka contract and replay semantics. Glue Schema Registry is native to the AWS estate and sufficient for JSON Schema compatibility; Apicurio remains a fallback if Glue constraints bite.

## Consequences

- **Positive:** managed broker, IAM auth, replay, schema compatibility, no Kafka ops at current scale.
- **Negative:** Serverless quotas; Glue registry feature limits; AWS dependency (already ADR-002).
- **Security:** TLS + IAM/SASL; per-topic ACLs; no PII/secrets in events; audit producer identity.
- **Operations:** monitor consumer lag, outbox age, DLQ depth; scale consumers with KEDA; document topic ownership.

## Rollout

1. Provision MSK Serverless + Glue registry in staging; create topics/ACLs.
2. Add outbox tables and dispatcher to one service (AUD or NTF).
3. Publish one event family end to end; verify replay/idempotency/DLQ.
4. Add families as their decisions unblock; keep the monolith publishing through the same adapter.
5. Load test at 2× NFR-10; document failover/retention.

## Acceptance

- [ ] Topics, ACLs, retention, replication and schema compatibility documented.
- [ ] Outbox is transactional with the domain write; no lost/duplicate event in replay tests.
- [ ] Consumers idempotent; DLQ alerting and replay runbook tested.
- [ ] No PII, token or verification code in any event.
- [ ] 2× load test passes with consumer lag within SLO.
