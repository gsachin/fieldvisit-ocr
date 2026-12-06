# Service Template Runbook

## SLOs

| Signal | Target |
|---|---|
| Availability | 99.5% |
| p95 latency | < 500 ms for `/v1/*`; < 100 ms for probes |
| Error rate | < 1% 5xx over 5 minutes |
| Outbox age | p95 < 60 s; no pending row > 15 minutes |

## First response

1. `GET /health` — process alive.
2. `GET /ready` — database reachable; 503 means the DB path is down.
3. `GET /metrics` — `template_requests_total`, `template_request_errors_total`.
4. Check pod events/logs: `kubectl -n <ns> logs deploy/<release> --tail=200`.
5. Check the ServiceMonitor target: `up{namespace="<ns>"} == 0` means scrape failure, not necessarily app failure.

## Common failures

| Symptom | Likely cause | Action |
|---|---|---|
| `/ready` 503 | DB unreachable / credentials | Check Secret, NetworkPolicy egress, Aurora status |
| 401 on `/v1/*` | Missing/expired JWT or wrong service key | Check issuer/JWKS, clock skew, key rotation |
| 403 on `/internal/*` | Caller not in `internalServiceAccounts` | Add the service account; do not widen to all |
| 429/high latency | HPA not scaling / DB saturation | Check HPA events, DB connections, p95 |
| Outbox pending grows | Dispatcher down / publisher failing | Check `/internal/outbox/dispatch`, logs, attempts; replay is safe |
| Migration Job failed | Schema/credential/permission | Inspect hook job logs; rollback to prior revision |
| 5xx after deploy | Bad image/config | `helm rollback <release> <revision>`; canary should catch it |

## Rollback

```bash
helm history <release> -n <ns>
helm rollback <release> <revision> -n <ns>
kubectl -n <ns> rollout status deploy/<release>
```

Database rollback follows the expand/contract rule; never run a destructive down-migration in production without TPO/Architect approval.

## Security

- The local `X-Service-Key` is not a production credential. Production uses mTLS/workload identity (ADR-004/ADR-016).
- Do not log tokens, verification codes or customer contact data.
- Rotate the JWT signing key and the service secret through the managed secret store; restart pods after rotation.
- A 403 storm after an IdP change is a policy/config issue, not a reason to disable AuthorizationPolicy.

## On-call handover

Include: current release/revision, open alerts, outbox lag, error-budget burn, recent changes, and the next rollback step.
