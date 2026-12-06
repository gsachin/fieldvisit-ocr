# ADR-021 — Deployment and CI/CD for Independently Deployable Services

- **Status:** Proposed — ARB decision required
- **Date:** 2026-12-05
- **Owners:** Architect, Platform/SRE
- **Related:** ADR-006 (orchestration), ADR-010 (service extraction); `09-microservices-architecture.md` §9, §12; `08-microservices-dry-run-report.md` DR-01/DR-11/DR-15

## Context

The current repo has one backend image, one dashboard image, one Helm chart, one Alembic migration job and a sequential GitHub Actions release. The microservices target needs 14 independently deployable services, per-service migrations, progressive delivery, rollback and contract gates.

## Options

| Option | Pros | Cons |
|---|---|---|
| **EKS + Helm + Argo CD + Argo Rollouts + GitHub Actions CI** | Existing EKS/Helm; GitOps; canary/blue-green; rollback; one chart per service; drift detection | Argo learning curve; two systems (CI + CD) to wire |
| GitHub Actions deploy via Helm | Simple, already present | No GitOps drift detection; manual rollback; secrets in CI |
| Flux CD | GitOps, lightweight | Less rollout UI/analysis than Argo Rollouts |
| Spinnaker | Powerful pipelines | Heavy; overkill at this scale |
| ECS/Fargate | Managed containers | Rewrites platform assumptions; EKS already provisioned |

## Decision

Use **EKS + Helm** for packaging, **Argo CD** for GitOps sync and **Argo Rollouts** for canary/blue-green:
- One Helm chart per service; an umbrella chart pins versions per environment.
- CI in GitHub Actions: lint, unit, contract/schema checks, security scan (Trivy), SBOM, cosign image signing, push to GHCR/ECR.
- CD via Argo CD; production sync requires a signed image digest and a change record.
- Migrations run as a pre-sync Job per service; expand/contract only; rollback plan per migration.
- Health/readiness/startup probes; PDB; HPA/KEDA; NetworkPolicy; ServiceAccount; resource requests/limits.
- Progressive delivery: canary 5% → 25% → 100% with SLO analysis; automatic rollback on error/latency burn.
- Environments: dev, test, staging, prod; India `ap-south-1`, backup `ap-south-2`.
- No service is "done" until it deploys and rolls back alone.

## Rationale

The repo already uses Helm and GitHub Actions; adding Argo CD/Rollouts turns deployment into a declarative, auditable process without a platform rewrite. One chart per service enforces the standalone-deployable contract; canary rollback reduces blast radius during extraction.

## Consequences

- **Positive:** independent deploy/rollback, GitOps audit, canary safety, contract gates per service.
- **Negative:** Argo CD/Rollouts operations; image/registry/secret wiring; per-service migration discipline.
- **Security:** signed images, SBOM, pinned digests, least-privilege deploy role, no long-lived cloud keys.
- **Operations:** deployment SLO (change failure rate, MTTR); rollback runbook; environment parity.

## Rollout

1. Add Argo CD/Rollouts to staging; deploy the existing backend as one app.
2. Create the service template chart; deploy a hello-world service with canary/rollback.
3. Add per-service CI contract/security gates; block unsigned images.
4. Move backend/dashboard to GitOps; retire the sequential release job.
5. Extract services leaf-first with the same template.

## Acceptance

- [ ] Every service has its own image, chart, migration Job, probes, PDB, HPA/KEDA and rollback.
- [ ] Argo CD reports no drift; production sync requires a signed digest.
- [ ] Canary analysis auto-rolls back on SLO burn.
- [ ] Contract/security gates block a bad image.
- [ ] Deploy/rollback drill passes in staging; MTTR measured.
