---
title: "CI/CD Pipeline and Gates"
subtitle: "Anita Field Service Platform — build, scan, sign, deploy, migrate and roll back"
author: "SRE / QA"
date: "Version 1.0 · 26 November 2026"
subject: "P0-24 release pipeline, security gates, environment promotion and rollback"
keywords: "CI/CD, GitHub Actions, GHCR, SBOM, Trivy, cosign, Helm, EKS, OIDC, rollback"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-37-CICD |
| Document version | 1.0 |
| Status | **Implemented — validated pipeline and chart; deploy jobs dormant until accounts exist** |
| Date | 26 November 2026 |
| Owner | SRE / QA |
| Scope | Build, test, scan, sign, deploy, migration, promotion and rollback |
| Workflows | `.github/workflows/{architecture,image,release,rollback}.yml` |
| Actions | `.github/actions/{deploy,rollback}/action.yml` |
| Chart | `deploy/helm/anita-platform` |
| Checker | `scripts/check_release_pipeline.py` |
| Related | Doc 36, Control Book §6.8/§9.1, Doc 20, Doc 33 |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | SRE / QA | Release, image and rollback workflows, Helm chart, image builds and policy checker |

---

# 1. Outcome

P0-24 turns the validated infrastructure into a release pipeline:

```text
PR -> architecture workflow -> tests, boundaries, contracts, PII, infra, Helm, Android
main -> image workflow -> build -> SBOM -> Trivy -> sign -> GHCR digest
      -> release workflow -> dev -> test -> staging -> production
      -> Helm pre-upgrade migration -> atomic deploy -> smoke
      -> rollback workflow -> previous or named Helm revision
```

| Result | Value |
|---|---:|
| Workflows | **4** — architecture, image, release, rollback |
| Composite actions | 2 — deploy, rollback |
| Container images | 2 — backend, dashboard |
| Helm chart | 1 — `anita-platform` |
| Deploy environments (protection configured in settings) | **4** — dev, test, staging, production |
| Pipeline policy tests | **6** |
| Harness tests | **47** |

**Verification:** the policy checker passes; both container images build; the backend image imports the app (14 routes); the dashboard image builds; `helm lint` passes; the chart renders 391 lines; `./gradlew testDebugUnitTest assembleDebug` succeeds. **No environment deployment has run** because no cloud account, cluster or OIDC role exists (DISC-049/DISC-051).

---

# 2. Scope and non-goals

| In scope | Not in scope |
|---|---|
| PR gates and release pipeline | Cloud account creation or cluster provisioning |
| Image build, SBOM, vulnerability scan and keyless signing | VAPT, DAST, load/soak and Android pentest |
| OIDC-based deploy and rollback actions | GitHub Environment protection rules (configured in settings) |
| Helm chart, migration hook, probes and PDBs | Argo Rollouts/Flagger canary controller |
| Android unit tests and debug assemble | Android release signing and Play upload |
| Pipeline policy enforcement | SLO/alert rules (P0-25) and backup drills (P0-26) |

---

# 3. Gate model

| Stage | Gate | Implemented in |
|---|---|---|
| Pre-commit / PR | Boundaries, contracts, backend, dashboard, PII, templates, infrastructure, Helm, release policy, Android | `architecture.yml` |
| Build | Signed image, SBOM, vulnerability scan, provenance | `image.yml` |
| Integration | Backend tests, contract tests, migration validation | `architecture.yml` + chart hook |
| Staging | Deploy + smoke, environment protection | `release.yml` + environment settings |
| Security | Trivy CRITICAL/HIGH blocking; external VAPT remains | `image.yml`; P0-28 |
| Production | Two-person environment approval, atomic Helm, smoke, rollback ready | `release.yml` + environment settings |

The PR workflow is the merge gate. The release workflow triggers only after **Architecture boundaries** completes successfully on `main`; a failed test run cannot publish an image.

---

# 4. Image pipeline

`image.yml` is reusable and called once per component:

| Step | Tool | Evidence |
|---|---|---|
| Build and push | Buildx + `docker/build-push-action@v6` | Image tagged by commit SHA |
| Digest | Build output | Immutable `sha256:` reference |
| SBOM | `anchore/sbom-action@v0` | SPDX JSON artifact per component |
| Scan | `aquasecurity/trivy-action@0.28.0` | CRITICAL/HIGH block the release |
| Sign | `sigstore/cosign-installer@v3` + keyless `cosign sign` | GitHub OIDC identity, no long-lived key |

Images are published to `ghcr.io/<owner>/anita-backend` and `ghcr.io/<owner>/anita-dashboard` under the lower-cased repository owner. The release workflow consumes only the digest, never a mutable tag.

**Container hardening:** both images run as UID/GID 10001, use a read-only root filesystem with writable `emptyDir` mounts, drop all capabilities, set `allowPrivilegeEscalation: false`, and enable `RuntimeDefault` seccomp. The dashboard build uses placeholders only for the build step; runtime secrets come from Kubernetes secrets.

**Packaging finding:** the first backend image failed to import because `pypdf` was present only in the local virtual environment. `pypdf>=6,<7` was added to `requirements.txt`; the rebuilt image imports the app with 14 routes (DISC-050, closed).

---

# 5. Deploy pipeline

The release workflow has four jobs with literal GitHub environments:

| Environment | Target approval | Deploy |
|---|---|---|
| dev | One engineer | Helm upgrade, rollout status, optional smoke |
| test | One engineer | Same |
| staging | Two-person environment rule | Same |
| production | Two-person environment rule | Same |

The approval column is the **target configuration**; GitHub Environment protection rules are not yet created (see §11).

The deploy action:

1. Assumes an AWS role through GitHub OIDC (`role-to-assume`, no static keys).
2. Updates kubeconfig for the environment EKS cluster.
3. Runs `helm upgrade --install ... --atomic --wait --timeout 15m`.
4. Waits for backend and dashboard rollouts.
5. Calls `<smoke-url>/health` when a smoke URL is configured.

The Helm chart runs `alembic upgrade head` as a **pre-install/pre-upgrade hook**. A failed migration aborts the release before pods are replaced. Destructive migrations still follow the Doc 33 expand/contract and forward-only policy; the pipeline does not auto-approve them.

Deploy jobs are gated by the repository variable `DEPLOY_ENABLED`. Until it is `true`, images build and sign but no environment is touched. This keeps the repository honest while DISC-049 remains open.

## 5.1 Required configuration

| Scope | Name | Purpose |
|---|---|---|
| Repository variable | `DEPLOY_ENABLED` | Enable deploy jobs |
| Environment variable | `AWS_ROLE_ARN` | OIDC deploy role |
| Environment variable | `AWS_REGION` | AWS region (`ap-south-1`) |
| Environment variable | `EKS_CLUSTER_NAME` | Cluster name |
| Environment variable | `K8S_NAMESPACE` | Namespace |
| Environment variable | `SMOKE_URL` | Optional public base URL |
| Kubernetes secret | `anita-backend-secrets` | `DATABASE_URL`, `JWT_SECRET`, `SERVICE_API_KEY`, HMAC and provider keys |
| Kubernetes secret | `anita-dashboard-secrets` | `JWT_SECRET`, `SERVICE_API_KEY`, `WORKLOAD_IDENTITY_TOKEN` where used |

GitHub Environment protection rules (required reviewers, wait timer, deployment branches) are configured in repository settings; they are not expressive enough to live in the workflow file. Staging and production must require two reviewers before the first deploy.

---

# 6. Rollback

`rollback.yml` is a manual workflow with `environment`, optional `revision` and required `reason` inputs. Each environment has a job with its literal environment, so a production rollback requires the production protection rule.

```text
rollback environment=prod revision=42 reason=SEV2 P95 regression
  -> configure AWS OIDC -> kubeconfig -> helm rollback anita 42 --wait --timeout 10m
  -> rollout status backend and dashboard
```

A blank revision rolls back to the previous Helm revision. The deploy action also uses `--atomic`, so a failed upgrade automatically rolls back to the last known-good release. The rollback reason is printed in the job log and should be linked to the incident record.

---

# 7. Helm chart

`deploy/helm/anita-platform` contains:

| Object | Purpose |
|---|---|
| Backend Deployment/Service | FastAPI on port 8010; `/health` probes |
| Dashboard Deployment/Service | Next.js standalone on port 3000; `/login` probes |
| Migration Job | Helm pre-install/pre-upgrade hook |
| ConfigMaps | Non-secret environment; `AUTO_CREATE_TABLES=false` |
| Ingress (optional) | `/v1` and `/health` to backend; `/` to dashboard |
| PodDisruptionBudgets | One pod available |
| HPAs (optional) | CPU-based scaling when metrics-server exists |
| ServiceAccount | Token automount disabled |

Both deployments use rolling updates with `maxUnavailable: 0`, resource requests/limits, non-root security contexts, and writable `emptyDir` mounts only where needed. The backend data volume is ephemeral in this baseline; DOC/object-storage extraction replaces it before production.

Secrets are **not** templated into the chart. Creating and rotating `anita-backend-secrets` and `anita-dashboard-secrets` is a platform/secret-manager responsibility (P0-18).

---

# 8. Android CI

The architecture workflow now has an `android` job:

- Temurin Java 21, Android SDK and Gradle setup.
- `./gradlew testDebugUnitTest assembleDebug`.

This closes **DISC-039**: Android build and unit tests are no longer local-only. Release APK signing, Play App Bundle upload and device-farm tests remain release work.

---

# 9. Pipeline policy enforcement

`scripts/check_release_pipeline.py` runs in the contract-parity job and fails when:

- a required workflow, deploy environment or rollback job is missing;
- an action is not pinned to a version tag or commit SHA;
- the image workflow lacks build, SBOM, scan or signing;
- the migration hook or Helm chart files are missing;
- a Dockerfile does not run as a non-root user;
- static cloud credentials appear in a workflow;
- the Android job is removed from CI.

The checker has six tests. The infrastructure CI job also runs `helm lint` and `helm template`.

---

# 10. Verification evidence

| Check | Result |
|---|---|
| Release pipeline policy | PASSED |
| Pipeline policy tests | 6 passed |
| Harness suite | 47 passed |
| Backend image build | Success |
| Backend container import | App loaded, 14 routes |
| Dashboard image build | Success |
| Helm lint | 1 chart, 0 failed |
| Helm render | 391 lines |
| Android unit tests + debug assemble | Success |
| Backend tests | 138 passed |
| PII scan | 586 files / 0 findings |
| Terraform baseline | Previously validated; unchanged |
| Cloud deployment | **Not performed** |

---

# 11. Limitations and residual risks

| # | Limitation | Impact | Owner / next step |
|---|---|---|---|
| 1 | Deploy, migration and rollback jobs are dormant | No end-to-end deployment or rollback has run | SRE / client IT; DISC-051 |
| 2 | No GitHub Environment protection rules yet | Two-person approval is not enforced until configured | Repo admins |
| 3 | Argo Rollouts/Flagger canary not installed | Helm atomic rollback only; no 1→10→50→100% canary | P0-24 follow-up / GitOps |
| 4 | Signature admission policy not installed | Signed images are not yet enforced at the cluster | Platform / Security |
| 5 | Android release signing/Play upload absent | Only debug assemble and unit tests | R1.1 mobile release |
| 6 | Image pull secret for private GHCR not created | Cluster cannot pull images until configured | SRE |
| 7 | VAPT, DAST, load/soak and Android pentest not in pipeline | Security/staging evidence incomplete | P0-28 |
| 8 | Backend attachment storage is ephemeral | Data loss on pod replacement until DOC/S3 extraction | DOC extraction |
| 9 | Destructive migration approval is manual | Pipeline could apply an unsafe migration if reviewed poorly | Doc 33 / release gate |

---

# 12. Next actions

| # | Action | Owner | Target |
|---|---|---|---|
| 1 | Create GitHub Environments and protection rules | Repo admin / PO | Before first deploy |
| 2 | Supply AWS OIDC roles, cluster, namespace and secrets | Client IT / SRE | P0-24 activation |
| 3 | Run a dev deploy and rollback rehearsal | SRE | Gate 0 environment evidence |
| 4 | Install Argo Rollouts/Flagger and a canary policy | Platform | P0-24 follow-up |
| 5 | Install cosign admission verification (Kyverno) | Security | Before production |
| 6 | Add Android release signing and Play delivery | Android lead | R1.1 |
| 7 | Add VAPT/DAST/load gates to the release scorecard | Security / QA | P0-28 |
| 8 | Define SLO dashboards and alerts | SRE | P0-25 |

**Status:** P0-24 is complete as a validated pipeline, chart and policy. It does not deploy any environment; the first end-to-end deployment and rollback rehearsal remain Gate 0 evidence.
