# Anita Service Template

A standalone, runnable microservice skeleton that demonstrates the platform contract for every Anita service:

- `GET /health`, `GET /ready`, `GET /metrics`
- `POST /v1/example` (JWT or `X-Service-Key`) with `Idempotency-Key`
- transactional **outbox** table + idempotent dispatcher
- `POST /internal/outbox/dispatch` (service credential only)
- OpenAPI 3.1 with `bearerAuth`/`serviceKey`, public overrides and global security
- Dockerfile (non-root, read-only root filesystem)
- Helm chart: probes, HPA, PDB, NetworkPolicy, migration Job, ServiceMonitor, PrometheusRule, Istio PeerAuthentication/RequestAuthentication/AuthorizationPolicy
- Istio edge chart: Gateway, VirtualService, JWT RequestAuthentication, mTLS DestinationRule

## Layout

```
services/_template/
  app/main.py          FastAPI app and auth/OpenAPI
  app/outbox.py        outbox model + dispatcher
  tests/               pytest suite
  contracts/openapi.yaml
  scripts/export_openapi.py
deploy/helm/_template/      one chart per service
deploy/helm/istio-edge/     north-south gateway/JWT/mTLS spike
```

## Run locally

```bash
cd services/_template
python -m venv .venv
.venv/Scripts/python.exe -m pip install -r requirements-dev.txt   # Windows
# .venv/bin/python -m pip install -r requirements-dev.txt          # Linux/macOS
TEMPLATE_SERVICE_API_KEY=test-service-key \
TEMPLATE_JWT_SECRET=test-jwt-secret-32-bytes-minimum \
TEMPLATE_JWT_ISSUER=test-issuer \
.venv/Scripts/python.exe -m uvicorn app.main:app --port 8080
```

```bash
curl -s localhost:8080/health
curl -s localhost:8080/ready
curl -s localhost:8080/metrics
curl -s -X POST localhost:8080/v1/example \
  -H 'Content-Type: application/json' \
  -H 'X-Service-Key: test-service-key' \
  -H 'Idempotency-Key: demo-1' \
  -d '{"message":"hello"}'
curl -s -X POST localhost:8080/internal/outbox/dispatch -H 'X-Service-Key: test-service-key'
```

## Tests and contract

```bash
cd services/_template
.venv/Scripts/python.exe -m pytest -q
.venv/Scripts/python.exe scripts/export_openapi.py --check
```

## Container and Helm

```bash
docker build -t anita-service-template:0.1.0 services/_template
helm lint deploy/helm/_template
helm template template-test deploy/helm/_template --namespace anita
helm lint deploy/helm/istio-edge
helm template edge-test deploy/helm/istio-edge --namespace anita
```

## Security model

- Local/pilot: `X-Service-Key` or a user JWT (`HS256`, issuer-checked).
- Production: replace the static key with workload identity/mTLS (ADR-004/ADR-016); the Helm chart enforces Istio `STRICT` mTLS and a deny-by-default AuthorizationPolicy.
- The gateway chart requires a JWT principal for `/v1/*`; public `/health` and `/ready` are allowed for probes.
- No secret is committed; the Deployment reads `TEMPLATE_*` from a ConfigMap and the named Secret.

## Outbox semantics

The template implements the minimum pattern: one row per event, `pending → sent`, attempts counted, dispatcher idempotent. A production service adds `FOR UPDATE SKIP LOCKED`/lease, retry/backoff, DLQ and a Kafka publisher; the row contract and tests are the starting point.

## Production TODOs before extraction

- Replace the toy auth with the platform OIDC/workload identity.
- Add the real database/migration chain; the template uses `Base.metadata.create_all` for the spike.
- Add Kafka publisher + schema registry and a DLQ.
- Add the service-specific OpenAPI/event contracts and consumer tests.
- Add the SLO dashboard and runbook to the service's on-call rotation.
- Add image signing/SBOM and Argo Rollouts canary.
