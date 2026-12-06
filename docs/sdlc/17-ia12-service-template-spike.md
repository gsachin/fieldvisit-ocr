> **Lens:** Architect + TPO + Platform/SRE · **Decided by:** Architect (template shape), TPO (acceptance), SRE (deployability) · **Inputs:** `09-microservices-architecture.md` §9–§12, ADR-015…ADR-021, `10-delivery-plan.md` IA-12 · **Status:** LOCAL SPIKE PASS — cluster deploy/rollback PENDING · **Date:** 2026-12-05

# IA-12 Report — Gateway + Service Template Spike

## 1. What was built

| Asset | Path | Purpose |
|---|---|---|
| Standalone service app | `services/_template/app/` | FastAPI app: `/health`, `/ready`, `/metrics`, protected `/v1/example`, service-only outbox dispatch |
| Transactional outbox | `services/_template/app/outbox.py` | `pending → sent` with attempts; idempotent dispatcher |
| OpenAPI contract | `services/_template/contracts/openapi.yaml` | `bearerAuth`/`serviceKey`, public overrides, service-only internal route |
| Tests | `services/_template/tests/` | 7 tests: probes, auth, idempotency, outbox dispatch, validation |
| Dockerfile | `services/_template/Dockerfile` | Python 3.12, non-root UID 10001, healthcheck |
| Service Helm chart | `deploy/helm/_template/` | 13 resources: Deployment, Service, SA, ConfigMap, HPA, PDB, NetworkPolicy, migration Job, ServiceMonitor, PrometheusRule, PeerAuthentication, RequestAuthentication, AuthorizationPolicy |
| Istio edge chart | `deploy/helm/istio-edge/` | 5 resources: Gateway, VirtualService, RequestAuthentication, AuthorizationPolicy, DestinationRule |
| Validator | `scripts/validate_service_template.py` | Files, OpenAPI security, Helm lint/template, rendered kinds, probes, read-only root FS |
| CI workflow | `.github/workflows/service-template.yml` | Unit tests, contract freshness, Helm lint/render, validator |

## 2. Commands executed and results

| Check | Command | Result |
|---|---|---|
| Unit tests | `python -m pytest -q` in `services/_template` | **7 passed** |
| OpenAPI freshness | `python scripts/export_openapi.py --check` | **current** |
| Service chart lint | `helm lint deploy/helm/_template` | **0 failed** |
| Service chart render | `helm template template-test ...` | **13 resources**, no `{{` leftovers |
| Edge chart lint | `helm lint deploy/helm/istio-edge` | **0 failed** |
| Edge chart render | `helm template edge-test ...` | **5 resources**, no leftovers |
| Template validator | `python scripts/validate_service_template.py` | **PASS (0 errors)** |
| Live app smoke | uvicorn + curl | health 200, ready 200, metrics 200, unauth 401, create 201, dispatch 1 then 0 |

Helm was downloaded to `D:/Guruji/tools/helm-3.16.4` from the official release, SHA-256 verified (`9bb114c…d6d36`), and used only for lint/template. It is outside the repo and not committed.

## 3. Acceptance against IA-12

| Acceptance criterion | Status | Evidence |
|---|---|---|
| Hello-world service with Helm | **PASS** | 13-resource chart renders; app tests pass |
| Probes | **PASS** | startup `/health`, liveness `/health`, readiness `/ready` in rendered Deployment |
| mTLS / service identity | **PARTIAL** | PeerAuthentication STRICT + AuthorizationPolicy + DestinationRule render; not applied to a cluster |
| Outbox | **PASS (local)** | App tests: dispatch 1, replay 0; transaction pattern in code |
| SLO | **PARTIAL** | PrometheusRule/ServiceMonitor render; no live Prometheus |
| CI | **PASS (file)** | Workflow added; not executed on GitHub |
| Standalone deploy in dev | **PENDING** | No Kubernetes cluster in this environment |
| Rollback proven | **PENDING** | No cluster/release to roll back |

## 4. Findings

| ID | Finding | Severity | Impact | Resolution | Owner |
|---|---|---|---|---|---|
| IA12-01 | No Kubernetes cluster is available, so `helm install`, canary and rollback cannot be executed | Blocker for full IA-12 | Deployability is proven only statically | Close Gate 0 staging access; install Istio + Argo; run the deploy/rollback drill | SRE |
| IA12-02 | Docker daemon is not running; the image was not built/pushed | Medium | No image digest for the chart | Build/push in CI; sign with cosign; pin digest | Platform |
| IA12-03 | Template auth uses a static `X-Service-Key` for local/pilot | Medium | Not production-safe | Replace with OIDC/workload identity per ADR-015/ADR-016 | Architect |
| IA12-04 | Outbox dispatcher is a simplified `pending → sent` loop | Medium | No lease/SKIP LOCKED/DLQ under concurrency | Add lease/`FOR UPDATE SKIP LOCKED`, backoff, DLQ before extraction | Backend lead |
| IA12-05 | Helm binary is local-only and not in CI | Low | Reproducibility gap | CI uses `azure/setup-helm@v4`; pin the version | Platform |

## 5. Security notes

- Local `X-Service-Key` is **not** a production credential; ADR-004/ADR-016 require workload identity/mTLS.
- The workload chart sets `readOnlyRootFilesystem: true`, non-root UID 10001, `automountServiceAccountToken: false`, dropped capabilities and a default-deny NetworkPolicy.
- AuthorizationPolicy allows public probes, JWT-authenticated `/v1/*` from the ingress gateway, and service-account-only `/internal/*`.
- The edge chart requires a JWT principal for `/v1/*` and uses `ISTIO_MUTUAL` to the service.
- No secret is committed; the Deployment reads the named Secret + ConfigMap.

## 6. Next actions to close IA-12

1. **IA-06/Gate 0**: provide staging EKS access; confirm Istio and Argo CD are installed.
2. Build/push/sign the template image; pin the digest in `values.yaml`.
3. `helm install` the service chart + edge chart in staging; verify:
   - `/health`, `/ready`, `/metrics` reachable through the gateway where allowed;
   - unauthenticated `/v1/example` returns 401; valid JWT returns 201;
   - mTLS STRICT (plaintext rejected);
   - outbox dispatch works; SLO alerts visible.
4. Run `helm rollback` and canary/Argo Rollouts; record MTTR.
5. Replace the local service key with workload identity in the staging path.
6. Mark IA-12 complete only after steps 3–4 produce evidence.

## 7. Evidence files

- `services/_template/README.md`, `RUNBOOK.md`
- `services/_template/contracts/openapi.yaml`
- `deploy/helm/_template/`, `deploy/helm/istio-edge/`
- `scripts/validate_service_template.py`
- `.github/workflows/service-template.yml`
- `docs/sdlc/16-team-budget-raci.md` (IA-11 approval pack)
