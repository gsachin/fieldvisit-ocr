# Terraform infrastructure baseline

This is the P0-23 infrastructure-as-code skeleton for the Anita Field Service
platform. It defines the dev, test, staging and production environments in the
India region. **It is not applied**; PD-02, PD-06, PD-07, PD-09 and PD-11 are
unsigned and no client cloud accounts or state buckets exist yet.

The reviewed environment policy is [`infra/environments.json`](../environments.json).
`python3 scripts/check_infrastructure_baseline.py` must pass before any plan.

## Layout

```text
infra/terraform/
  bootstrap/                 # S3 state bucket + DynamoDB lock table
  modules/
    network/                 # VPC, subnets, NAT, flow logs, security groups, S3 endpoint
    data/                    # KMS, PostgreSQL, evidence bucket
    platform/                # EKS cluster, managed node group, core add-ons
    observability/           # log groups, KMS, alert topic
    stack/                   # composition of the four modules
  envs/
    dev|test|staging|prod/   # provider, backend example, variables, values
```

Each environment is a separate AWS account and state key. `modules/stack` is the
only composition root; the four environment roots are deliberately thin.

## Prerequisites

- AWS account with an OIDC/SSO role for Terraform; no long-lived access keys.
- Terraform 1.9.x (the CI job and Docker use 1.9.8).
- The environment policy approved in `infra/environments.json`.
- PD-02 (residency), PD-06 (orchestration), PD-07 (data stores), PD-09
  (observability) and PD-11 (providers) signed before `apply`.

## Bootstrap the state backend

`bootstrap/` uses local state because it creates the state bucket. Run it once
per environment account with a break-glass/admin role, then move its state to a
secure location or keep it in the controlled bootstrap account.

```bash
cd infra/terraform/bootstrap
terraform init
terraform apply \
  -var="region=ap-south-1" \
  -var="state_bucket_name=anita-tfstate-<env>-<account-id>" \
  -var="lock_table_name=anita-tfstate-lock"
```

## Plan an environment

```bash
cd infra/terraform/envs/dev
cp backend.hcl.example backend.hcl   # replace CHANGE-ME with the bucket/account values
terraform init -backend-config=backend.hcl
terraform plan -var-file=terraform.tfvars.json -out=dev.tfplan
```

Production requires a second approver and a saved plan reviewed before apply:

```bash
terraform apply dev.tfplan
```

Never commit `backend.hcl`, state, plans or credentials.

## Validate without cloud access

```bash
terraform fmt -check -recursive infra/terraform
terraform -chdir=infra/terraform/bootstrap init -backend=false
terraform -chdir=infra/terraform/bootstrap validate
for env in dev test staging prod; do
  terraform -chdir=infra/terraform/envs/$env init -backend=false
  terraform -chdir=infra/terraform/envs/$env validate
done
```

## Environment differences

| Control | dev / test | staging | prod |
|---|---|---|---|
| Data | Synthetic only | Synthetic only | Restricted |
| RDS | Single-AZ, small | Multi-AZ, deletion protection | Multi-AZ, 35-day backup |
| NAT | Single | Per-AZ | Per-AZ |
| Evidence | No object lock | Object lock | Object lock, 7-year retention |
| Kubernetes endpoint | Restricted CIDR | Restricted CIDR | Restricted CIDR |
| WAF | Off | On | On |
| Apply | One engineer | Two-person | Two-person |

## Out of scope here

- GitOps controllers, namespaces, quotas, network policies and service mesh
  (P0-24).
- Per-service databases and credentials (ADR-007 / extraction phases).
- DNS, certificates, WAF rule sets and VPN/Transit Gateway; these are supplied
  at apply time.
- Backup/restore drills (P0-26) and SLO/alert rules (P0-25).

Replace the documentation CIDR `203.0.113.0/24` with the approved office/VPN
range before any plan. The policy checker rejects the whole internet.
