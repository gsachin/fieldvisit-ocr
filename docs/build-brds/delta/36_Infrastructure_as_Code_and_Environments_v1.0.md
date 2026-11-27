---
title: "Infrastructure as Code and Environments"
subtitle: "Anita Field Service Platform — dev, test, staging and production in India"
author: "SRE / Architect"
date: "Version 1.0 · 26 November 2026"
subject: "P0-23 environment topology, Terraform baseline, state, security and apply gates"
keywords: "infrastructure as code, Terraform, environments, India region, VPC, EKS, PostgreSQL, S3, KMS"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-36-INFRA |
| Document version | 1.0 |
| Status | **Implemented — validated Terraform skeleton and environment policy; no cloud apply** |
| Date | 26 November 2026 |
| Owner | SRE / Architect |
| Scope | Four environments, network/data/platform/observability modules, state, CI validation and apply gates |
| Manifest | `infra/environments.json` |
| Terraform | `infra/terraform/` |
| Checker | `scripts/check_infrastructure_baseline.py` |
| Related | ADR-002/006/007/009, Control Book §6.7/§6.8/§9.1, Doc 33, Doc 34/35 |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | SRE / Architect | Four-environment Terraform baseline, manifest checker and validation evidence |

---

# 1. Outcome

P0-23 defines and validates the infrastructure baseline:

```text
infra/environments.json -> reviewed environment policy
infra/terraform/bootstrap -> S3 state bucket + DynamoDB lock
modules/network/data/platform/observability -> stack -> envs/dev|test|staging|prod
CI -> policy checker + terraform fmt + terraform validate
```

| Result | Value |
|---|---:|
| Environments | **4** — dev, test, staging, production |
| Terraform modules | **5** — network, data, platform, observability, stack |
| Environment roots | **4** |
| India regions | Primary `ap-south-1`; production backup `ap-south-2` |
| Checker tests | **6** |
| Terraform validation | Bootstrap and all four environments: **valid** |
| Cloud apply | **None** — accounts and decisions are not available |

**Verification:**

```text
python3 scripts/check_infrastructure_baseline.py
  -> 4 environments, 4 required modules, PASSED
terraform fmt -check -recursive infra/terraform
  -> clean
terraform init -backend=false + validate
  -> bootstrap, dev, test, staging, prod: Success! The configuration is valid.
```

---

# 2. Scope and non-goals

| In scope | Not in scope |
|---|---|
| Four-environment account and network topology | Creating cloud accounts or applying infrastructure |
| Terraform modules, state backend and tags | DNS, certificates, VPN/Transit Gateway and WAF rule sets |
| Environment policy and drift checks | Per-service databases and credentials |
| India residency and production safeguards | GitOps controllers, namespaces, quotas and service mesh |
| CI format/validate and manifest checks | Backup/restore drill (P0-26) and SLO alerts (P0-25) |
| Apply and two-person approval policy | Database migration jobs in the pipeline (P0-24) |

No production data exists in dev, test or staging. The `203.0.113.0/24` admin CIDR is a documentation placeholder and must be replaced with the approved office/VPN range before any plan.

---

# 3. Decisions and gates

| Decision | Current state | Effect on this baseline |
|---|---|---|
| PD-02 data residency | Proposed | All primary, backup, state and logs target India regions |
| PD-06 orchestration | Proposed | The platform module uses managed Kubernetes (ADR-006 recommendation); ECS fallback changes this module and reopens ADR-004 |
| PD-07 data stores | Proposed | PostgreSQL and object storage only; no shared database |
| PD-09 observability | Proposed | CloudWatch log groups and SNS topic are placeholders for the managed OTel backend |
| PD-11 providers | Proposed | External OCR/LLM/SMS/WhatsApp providers are not in this layer |
| ADR-007 data stores | Proposed | One database now; per-service databases follow extraction |

**No `terraform apply` is allowed until PD-02, PD-06, PD-07, PD-09 and PD-11 are signed, cloud accounts exist and the state buckets are created.** The code is a validated skeleton, not an approved production deployment.

---

# 4. Environment matrix

| Control | dev | test | staging | production |
|---|---|---|---|---|
| AWS account | `anita-dev` | `anita-test` | `anita-staging` | `anita-prod` |
| Region | ap-south-1 | ap-south-1 | ap-south-1 | ap-south-1 |
| Backup region | ap-south-1 | ap-south-1 | ap-south-1 | **ap-south-2** |
| Data | Synthetic | Synthetic | Synthetic | Restricted |
| Production data | Never | Never | Never | Yes |
| AZs | 2 | 2 | 2 | **3** |
| NAT | Single | Single | Per-AZ | Per-AZ |
| RDS | Single-AZ, `db.t3.micro` | Single-AZ, `db.t3.micro` | Multi-AZ, `db.t3.medium` | Multi-AZ, `db.r6g.large` |
| Backup retention | 7 days | 7 days | 14 days | **35 days** |
| Deletion protection | Off | Off | On | **On** |
| PITR | Off | On | On | **On** |
| Evidence bucket | No object lock | No object lock | Object lock | Object lock, 7-year retention |
| Application logs | 14 days | 30 days | 90 days | 90 days |
| Security logs | 30 days | 60 days | 180 days | 180 days |
| WAF | Off | Off | On | On |
| Apply approval | One engineer | One engineer | Two-person | **Two-person** |
| State key | `envs/dev/terraform.tfstate` | `envs/test/terraform.tfstate` | `envs/staging/terraform.tfstate` | `envs/prod/terraform.tfstate` |

The manifest is the reviewed source; each environment's `terraform.tfvars.json` must match it exactly. The checker rejects drift.

---

# 5. Topology

```text
Internet / field devices / dashboard
              │  TLS, WAF (staging, prod)
              ▼
        API gateway / ingress (P0-24)
              │  private subnets
              ▼
   EKS managed node group (one deployable per service in target)
       │              │                 │
       ▼              ▼                 ▼
  PostgreSQL       S3 evidence       Kafka/events
  (private, KMS)   (private, KMS)    (P0-24, PD-05)
       │
       ▼
  CloudWatch logs + SNS alerts → managed OTel backend (PD-09)

Separate AWS accounts: dev | test | staging | prod
No production data or credentials in lower environments.
```

Each environment has its own VPC, subnets, NAT gateways, security groups, RDS instance, evidence bucket, KMS keys, EKS cluster and log groups. The VPC has public subnets only for NAT and future ingress; application and data subnets are private. An S3 gateway endpoint keeps evidence traffic inside the VPC.

---

# 6. Terraform layout

```text
infra/terraform/
  bootstrap/              # S3 state bucket + DynamoDB lock, local state
  modules/
    network/              # VPC, public/private subnets, NAT, flow logs, SG, S3 endpoint
    data/                 # KMS, RDS PostgreSQL, private evidence bucket
    platform/             # EKS cluster, managed node group, vpc-cni/kube-proxy/coredns
    observability/        # KMS, application/security log groups, SNS alerts
    stack/                # composition root for the four modules
  envs/
    dev/                  # provider, S3 backend example, variables, tfvars
    test/
    staging/
    prod/
```

- **One state key per environment** in a separate account and bucket.
- **Remote state:** S3 versioning, encryption and public-access block; DynamoDB lock table with PITR.
- **Bootstrap:** `bootstrap/` creates the state bucket and lock table using local state. Its state is kept in the controlled bootstrap account, not committed.
- **Naming:** resource prefix `anita-<env>`; state bucket names end in `CHANGE-ME` until accounts exist.
- **Tags:** `service`, `environment`, `owner`, `cost_centre`; default tags applied by the provider and repeated on resources.
- **Provider:** AWS `~> 5.0`; Terraform `>= 1.6`; CI and local validation use 1.9.8.
- **No static credentials:** the provider must use an assumed OIDC/SSO role; access keys are forbidden.

---

# 7. Security and data controls

| Control | Implementation |
|---|---|
| Network isolation | Private application/data subnets; NAT egress; S3 gateway endpoint |
| Kubernetes endpoint | Private access on; public access restricted to `admin_cidrs` and never `0.0.0.0/0` |
| Database privacy | `publicly_accessible = false`; PostgreSQL reachable only from the app security group |
| Object storage | Public access blocked, bucket-owner enforced, versioned, KMS-encrypted, TLS-only policy |
| Object lock | Staging and production evidence buckets |
| Encryption | Separate KMS keys for database, evidence and logs; rotation enabled |
| Secrets | RDS managed master password in AWS Secrets Manager; no password in code |
| Flow logs | VPC flow logs to CloudWatch |
| Logs | Application and security log groups with retention; KMS-encrypted |
| Alerts | Encrypted SNS topic per environment; subscriptions added at deployment |
| Deletion protection | RDS deletion protection in staging and production; final snapshot |
| Residency | Primary, backup, state and logs in India regions |
| Data separation | Synthetic-only lower environments; no production data or credentials |
| Approval | Two-person apply for staging and production; break-glass audited |

The security conditions SEC-03 (service identity), SEC-07 (telemetry PII/region) and SEC-08 (providers) remain open in Doc 13. This baseline provides the platform controls they depend on; it does not close them.

---

# 8. CI validation and apply workflow

The `infrastructure` CI job runs on every pull request and push to main:

1. `python3 scripts/check_infrastructure_baseline.py`
2. `terraform fmt -check -recursive infra/terraform`
3. `terraform init -backend=false` and `terraform validate` for bootstrap and each environment.

Apply workflow (after accounts and decisions):

```text
bootstrap state bucket -> terraform init -backend-config=backend.hcl
                       -> terraform plan -var-file=terraform.tfvars.json
                       -> review saved plan
                       -> one-person (dev/test) or two-person (staging/prod) apply
                       -> GitOps reconciles workloads
                       -> drift detection and scheduled plan
```

The pipeline (P0-24) adds OIDC role assumption, signed-image checks, migration jobs, canary and rollback. No human applies production from a laptop.

---

# 9. Verification evidence

| Check | Result |
|---|---|
| Environment policy checker | 4 environments, PASSED |
| Checker tests | 6 passed |
| Terraform format | `terraform fmt -check -recursive` clean |
| Bootstrap validation | Success |
| dev validation | Success |
| test validation | Success |
| staging validation | Success |
| prod validation | Success |
| Harness suite | 41 passed |
| Backend tests | 138 passed |
| PII scan | 558 files / 0 findings |
| Cloud apply | **Not performed** |

---

# 10. Limitations and residual risks

| # | Limitation | Impact | Owner / next step |
|---|---|---|---|
| 1 | No client AWS accounts, DNS, VPN, certificates or state buckets | Plan/apply cannot run; CI validates syntax and policy only | Client IT / SRE; DISC-049 |
| 2 | PD-02/06/07/09/11 unsigned | EKS, PostgreSQL, observability and provider choices are provisional | Decision owners |
| 3 | ECS fallback not implemented | ADR-006 option B would change the platform module and reopen ADR-004 | Architect |
| 4 | Sizing is a baseline, not a load test | Capacity and cost may change | P0-25 / P0-30 |
| 5 | WAF rules, DNS, certificates and VPN are not in this layer | Ingress is incomplete until deployment | P0-24 |
| 6 | No backup/restore drill | PITR and cross-region backup claims are unproven | P0-26 |
| 7 | No GitOps/namespace/quota/policy layer | Workload isolation and progressive delivery remain | P0-24 |

**Main residual:** this is a validated skeleton, not a deployed environment. The Gate 0 environment evidence requires an actual dev plan/apply and a signed decision record.

---

# 11. Next actions

| # | Action | Owner | Target |
|---|---|---|---|
| 1 | Obtain cloud accounts, OIDC roles, state buckets and the approved admin CIDR | Client IT / SRE | Before P0-24 apply |
| 2 | Sign PD-02/06/07/09/11 and confirm EKS or ECS | Decision owners | Before R1.1 |
| 3 | Build the CI/CD pipeline, GitOps and environment promotion | SRE | P0-24 |
| 4 | Add DNS, certificates, WAF rules and VPN/Transit Gateway | SRE | P0-24 |
| 5 | Add namespaces, quotas, network policies and service mesh/SPIFFE | Platform / Security | P0-24 |
| 6 | Run the backup/restore drill | SRE / DBA | P0-26 |

**Status:** P0-23 is complete as a validated IaC and environment baseline. It does not create or change any cloud resource.
