# ADR-018 — Database per Service (Logical First, Physical on Measured Need)

- **Status:** Proposed — ARB decision required
- **Date:** 2026-12-05
- **Owners:** Architect, DBA/Platform, Security
- **Related:** ADR-007 (data stores and ownership), ADR-010 (service extraction); `09-microservices-architecture.md` §7; `08-microservices-dry-run-report.md` DR-09

## Context

All 20 live tables share one PostgreSQL database and one Alembic chain. Table ownership is documented but not enforced at runtime. The microservices target requires each service to own its data and evolve independently. Two hard constraints: the current scale (500 users, 2,000 tickets/month) does not justify 12+ database clusters, and Gate 0/DR-09 require runtime isolation, not just documentation.

## Options

| Option | Pros | Cons |
|---|---|---|
| **Aurora PostgreSQL, logical database/schema + role per service; physical cluster split on measured need** | Real isolation of grants/connections/migrations; low cost at current scale; reversible | Shared cluster is a noisy-neighbour/blast-radius risk until split |
| One Aurora/RDS cluster per service | Strong isolation, independent scaling/backup | 12–14 clusters at current scale is expensive and operationally heavy |
| One shared database/schema | Simplest | No isolation; violates ADR-007/DR-09; rejected |
| DynamoDB per service | Managed, per-service tables | Different query model; reporting/relations harder; migration cost |

## Decision

Adopt **Aurora PostgreSQL with a logical database (or schema) and a dedicated role per service** as the first step:
- `iam`, `mst`, `tkt`, `inv`, `com`, `cmp`, `sub`, `doc`, `ntf`, `aud`, `rpt`, `erp` each get its own schema, role, migration job and connection pool.
- No cross-schema grants; no cross-service joins; data moves through APIs/events.
- Each service owns its Alembic history and schema version; migrations are expand/contract.
- **Physical split triggers** (any one): p95 DB saturation > 70% for a week, > 100 GB per service, a compliance/tenancy requirement, a noisy-neighbour incident, or a service needing an incompatible Postgres version/extension.
- When a trigger is hit, move that service to a dedicated Aurora cluster using logical replication + cutover; `INV`, `AUD` and `COM` are the first candidates.
- Read replicas: `MST`/`RPT` first; `TKT`/`INV` only after write/read split is measured.

## Rationale

Logical isolation delivers the ownership and migration boundaries the architecture needs now without paying for 12 clusters. It is a real boundary (separate roles/grants/connections), not a documentation-only one. The split path is designed in advance, so physical isolation is an operational step, not a re-architecture.

## Consequences

- **Positive:** per-service migrations/roles, no cross-service joins, low cost, clear split path.
- **Negative:** shared cluster remains a blast radius until split; connection pooling must be per service; noisy-neighbour risk.
- **Security:** per-service DB role; TLS; IAM auth; no shared credentials; audit DDL.
- **Operations:** PgBouncer per service; backup/restore per cluster; test the split runbook before it is needed.

## Rollout

1. Create schemas/roles in staging; move one service (AUD) first.
2. Add per-service migration job and remove cross-schema grants.
3. Move MST/TKT/INV/COM/CMP/SUB/DOC/NTF/IAM/RPT in dependency order.
4. Add read replicas for MST/RPT; monitor saturation.
5. Rehearse an INV split to a dedicated cluster; document cutover/rollback.

## Acceptance

- [ ] Every service has a private schema, role, migration history and connection pool.
- [ ] No cross-service DB grants or joins; CI/architecture test enforces it.
- [ ] Restore test per schema/cluster passes.
- [ ] Split runbook rehearsed for INV; RPO/RTO recorded.
- [ ] Connection/saturation alerts per service.
