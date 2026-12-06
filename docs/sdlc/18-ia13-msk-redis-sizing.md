> **Lens:** SRE + Architect + TPO · **Decided by:** Architect (topology), SRE (sizing/cost), TPO (feasibility) · **Inputs:** ADR-017, `09-microservices-architecture.md` §5.3/§8, NFR-10, `infra/terraform/modules/data` · **Status:** SIZING + IaC READY — no plan/apply, no PR (local fork has no remote) · **Date:** 2026-12-05

# IA-13 — MSK/Glue/Redis Sizing and IaC

## 1. Inputs and assumptions

| Input | Value | Source |
|---|---|---|
| Named users | 500 | NFR-10 |
| Tickets/month | 2,000 (~91/day over 22 working days) | NFR-10 |
| Attachments/year | 100,000 | NFR-10 |
| Event families | 22 | event registry |
| Events per ticket | **Assumed 15** across created/approved/assigned/status/materials/notifications/audit | Derived |
| Notification/audit multiplier | **Assumed 2×** domain events | Assumed |
| Event payload | **Assumed 2 KB** average | Assumed |
| Peak factor | **Assumed 10× average** for bursts | Assumed |
| Retention | 7 days (event contract policy) | event registry |

Derived volume: ~1.4k domain events/day; ~3k events/day with notifications/audit; peak ~30k events/day (~0.35 events/s average, **~10 events/s burst**). At 2 KB/event, ~20 KB/s burst; 7-day retention ~420 MB raw, **< 5 GB with replication/overhead**.

## 2. Kafka/MSK sizing

| Item | Decision | Rationale |
|---|---|---|
| Product | **Amazon MSK Serverless** | ADR-017; no broker sizing at current volume; scale-up path to MSK provisioned |
| Topics | 9 domain topics (`submission`, `centre`, `ticket`, `material`, `commercial`, `notification`, `audit`, `report`, `catalogue`) | 22 families grouped by aggregate |
| Partitions | 3 default; **6** for `ticket` and `audit` | Headroom for consumer parallelism; ordering key = aggregate ID |
| Retention | 7 days | Replay window in the event policy |
| Auth | IAM SASL on **9098**, TLS | No static Kafka credentials |
| Schema registry | **AWS Glue Schema Registry** (`aws_glue_registry`) | Backward-transitive JSON Schema compatibility |
| Throughput ceiling | MSK Serverless ingress/egress quotas are far above 20 KB/s; confirm the current ap-south-1 quota at provisioning | Avoid claiming a limit that may change |
| Fallback | MSK provisioned, 2 brokers, `kafka.m5.large`, same topics/ACLs | If Serverless quota or feature gap blocks |

**Storage:** < 5 GB for 7 days at the assumed volume; MSK Serverless manages broker storage. No tiered-storage decision is needed at this scale.

## 3. Redis/ElastiCache sizing

| Item | Decision | Rationale |
|---|---|---|
| Product | **ElastiCache Redis replication group** | Mature, Multi-AZ, TLS, at-rest encryption |
| Nodes | 2 × `cache.t4g.micro` (staging/pilot); `cache.t4g.medium` if evictions > 1% | 2 nodes enable Multi-AZ/failover |
| Use | Session/cache, rate limits, realtime presence, short-lived idempotency cache | Not the source of truth |
| Memory | Active set **< 1 GB**; 2 GB headroom | 500 users × small keys; presence is ephemeral |
| Eviction | `allkeys-lru` (set in the client/config; not in the replication group) | Cache must evict, not fail writes |
| Persistence | Not required for R1.2; presence/quotas are reconstructible | Loss degrades to gateway limits/polling |
| Network | Private subnets; SG ingress 6379 only from the app SG | No public endpoint |
| TLS | Transit encryption enabled; client must use TLS | Backend Redis client not implemented yet (DR-12) |

## 4. Cost estimate (Assumed — validate with AWS Pricing Calculator)

| Item | Monthly USD (staging + prod) | Assumption |
|---|---:|---|
| MSK Serverless | 200–800 | low throughput, 2 clusters or 1 shared |
| Glue Schema Registry | 10–50 | 22 schemas, few versions |
| ElastiCache Redis (2 × micro per env) | 100–400 | 2 environments, Multi-AZ in prod |
| Data transfer/NAT | 50–150 | low event/API volume |
| **Total** | **360–1,400** | excludes EKS/Aurora/S3/observability (separate budget lines) |

The IA-11 cloud range ($2,000–6,000/month) already includes an MSK/Redis allowance; this estimate narrows the event/cache portion. Budget approval remains a human gate.

## 5. IaC changes

Added to `infra/terraform/modules/data` (same module as RDS/S3; no new required module):

| Resource | Purpose | Default |
|---|---|---|
| `aws_msk_serverless_cluster.events` | Kafka event backbone | **disabled** (`enable_eventing=false`) |
| `aws_glue_registry.events` | Schema registry | disabled with eventing |
| `aws_security_group.eventing` | IAM SASL 9098 from app SG | disabled with eventing |
| `aws_elasticache_replication_group.cache` | Redis | **disabled** (`enable_cache=false`) |
| `aws_elasticache_subnet_group.cache` | Private subnets | disabled with cache |
| `aws_security_group.cache` | 6379 from app SG | disabled with cache |

New variables: `vpc_id`, `app_security_group_id`, `enable_eventing`, `enable_cache`, `redis_node_type`, `redis_num_cache_clusters`, `redis_engine_version`. Stack passes them; defaults keep dev/test cost-free. Outputs: `msk_bootstrap_brokers_sasl_iam`, `schema_registry_arn`, `redis_primary_endpoint`, `redis_port`.

**Enable after cost approval** (example in `envs/staging/main.tf` / `envs/prod/main.tf`):

```hcl
module "stack" {
  # ...
  enable_eventing          = true
  enable_cache             = true
  redis_num_cache_clusters = 2
  redis_node_type          = "cache.t4g.micro"
}
```

## 6. Validation

| Check | Result |
|---|---|
| `terraform fmt -check` on changed modules | PASS |
| `terraform init -backend=false` (dev) | PASS — AWS provider 5.100.0 |
| `terraform validate` (dev, modules wired) | **PASS** |
| `check_infrastructure_baseline.py` | PASS |
| `terraform plan` / `apply` | **NOT RUN** — no AWS credentials/backend in this environment |
| PR opened | **NOT POSSIBLE** — local fork has no remote by design |

## 7. Findings

| ID | Finding | Severity | Resolution |
|---|---|---|---|
| IA13-01 | No AWS credentials/backend, so no plan/apply or real cost confirmation | Medium | Run plan in the staging account after IA-06/Gate 0 access |
| IA13-02 | Eventing/cache are disabled by default to avoid unapproved spend | Low (intentional) | Enable per environment after budget approval |
| IA13-03 | MSK Serverless quotas/features must be confirmed in `ap-south-1` | Medium | Confirm at provisioning; fallback to MSK provisioned 2 brokers |
| IA13-04 | Redis TLS client is not implemented; DR-12 remains open | Medium | Add Redis client with TLS/pooling in the platform foundation |
| IA13-05 | Schema registry exists but no schemas are registered yet | Medium | Register the 22 CloudEvents schemas with compatibility checks |
| IA13-06 | Local fork has no remote, so "open PR" is a prepared change, not a live PR | Low | Push to the private remote when approved |

## 8. PR-ready description

**Title:** `feat(infra): add MSK Serverless, Glue registry and ElastiCache Redis (disabled by default)`

**Summary:** Adds the event backbone and cache to the data module behind `enable_eventing`/`enable_cache`; wires VPC/app-SG inputs through the stack; outputs bootstrap brokers, registry ARN and Redis endpoint. Defaults are false to keep the IaC cost-neutral until IA-13 budget approval.

**Validation:** `terraform fmt -check`, `terraform init -backend=false`, `terraform validate`, infrastructure baseline check.

**Risk/rollback:** resources are count-gated; disabling the flags removes them on the next apply. Confirm MSK Serverless availability and Redis TLS client before enabling production.
