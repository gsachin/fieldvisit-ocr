> **Lens:** TPO + Architect · **Decided by:** TPO (readiness), Architect (gaps), PO (scope) · **Inputs:** live repository, `backend/.venv`, WSL Ubuntu, `docs/sdlc/dry-run/*`, `architecture/*.json`, `contracts/*`, `deploy/*` · **Engagement:** Brownfield · **Date:** 2026-12-05

# Microservices Dry-Run Report — Re-validation of the ERPNext Decision

## 1. What was actually run

| # | Dry-run activity | Command / method | Result |
|---|---|---|---|
| 1 | Backend unit/integration suite | `backend/.venv/Scripts/python.exe -m pytest -q` | **145 passed, 2 failed** — both verification tests, caused by `backend/.env` setting `VERIFICATION_MAX_ATTEMPTS=3` while tests expect 5 |
| 2 | Same suite with documented value | `VERIFICATION_MAX_ATTEMPTS=5 ... pytest -q` | **147 passed, 3 warnings in 31.24s** — proves the 2 failures are environment drift, not code logic |
| 3 | Architecture boundaries | `python scripts/check_architecture_boundaries.py` | **PASS** — backend 90 modules, 0 new violations, 18 baseline exceptions; Android 57 Kotlin files / 21 Gradle modules, 0 new; dashboard 46 TS files, 0 new |
| 4 | API contract registry | Linux/WSL `python3 scripts/check_api_contract_registry.py` | **PASS** — 12 services (12 frozen), 49 implemented operations, 3 platform, 4 legacy, 56 total |
| 5 | Event contract registry | Linux/WSL `python3 scripts/check_event_contract_registry.py` | **PASS** — 22 families (22 frozen), 23 concrete types, 9 draft, 13 blocked, 22 catalogue rows |
| 6 | Contract parity | Windows venv `check_contract_parity.py` | **PASS** — 9 model groups match OpenAPI; "Contract parity OK" |
| 7 | OpenAPI freeze | Windows venv `check_openapi_contract.py --strict` | **PASS** — 46 paths, 56 operations, 81 schemas; 0 breaking, 0 additive, 0 warnings |
| 8 | Full gate sweep | WSL `docs/sdlc/dry-run/run-gates.sh` (18 scripts) | **18/18 pass** when the two app-importing checks are run with the venv that has `uvicorn`; logs in `docs/sdlc/dry-run/logs/` |
| 9 | Runtime smoke | `docs/sdlc/dry-run/runtime-smoke.sh` | **PASS** — health/openapi/metrics/login and authenticated `/v1/auth/me`, `/v1/inventory/balances`, `/v1/tickets`, `/v1/centres` all **200** |
| 10 | Gate 0 status | `check_gate0_scorecard.py`, `check_gate0_reentry.py` | **60% — NO-GO**; re-entry **NOT READY** (3 met, 0 partial, 2 open) |
| 11 | Microservices readiness | `docs/sdlc/dry-run/microservices_readiness.py` | **12 services, 22 events, 16 findings, 0 dependency cycles**; JSON/Markdown written |

**Environment:** Windows 11, Python 3.14.7 (venv), Node 24.19.0, Docker client 29.7.2 / Compose 5.4.0, WSL Ubuntu (Python 3.14.4). The Docker daemon was **not running** (`dockerDesktopLinuxEngine` pipe absent), so the Compose stack was not exercised; the runtime smoke used the same app with SQLite and uvicorn. This is a dry-run limitation, not a product result. The dry-run database and login token were deleted after the run; only the sanitized summary is retained.

## 2. Test and gate findings

### 2.1 Test environment drift — `DR-17`

| Item | Evidence |
|---|---|
| Symptom | `test_issue_and_verify_owner_code` and `test_failed_attempt_limit_locks_the_code` fail on the 3rd attempt because the code locks early |
| Root cause | `backend/.env` sets `VERIFICATION_MAX_ATTEMPTS=3` (matching BR-19); `backend/.env.example` and the tests expect `5`; the `Settings` fixture passes explicit values but not `verification_max_attempts`, so pydantic-settings reads `.env` |
| Proof | With `VERIFICATION_MAX_ATTEMPTS=5`, **147/147 pass** |
| Severity | Medium — local/CI environments with a checked-out `.env` can fail non-deterministically |
| Fix | IA-01 set `verification_max_attempts=5` explicitly in `tests/conftest.py` to make tests hermetic. The **3-vs-5 policy value was not resolved by that fix**; see `DR-20`, now closed by signed ADR-013 (5 attempts) with all artifacts aligned. |

### 2.2 Windows path separator bug — `DR-18`

| Item | Evidence |
|---|---|
| Symptom | `check_api_contract_registry.py` reports every contract as "unreferenced"; `check_event_contract_registry.py` reports every schema as unreferenced and a backslash `source_csv` mismatch |
| Root cause | `str(path.relative_to(root))` yields `contracts\openapi\iam.yaml` on Windows; the registry stores `contracts/openapi/iam.yaml`. Same issue in `event_contract_registry.py` (`source_csv`, schema directory) |
| Proof | Both checks **PASS** under WSL Linux; the Windows venv can run the app-importing checks but the registry checks are path-sensitive |
| Severity | Medium — Windows developers get false failures; Linux CI is unaffected |
| Fix | Use `.as_posix()` for registry comparisons at `scripts/api_contract_registry.py:537` and `scripts/event_contract_registry.py:216,624`; add a Windows smoke job |

### 2.3 OpenAPI default drift — `DR-19`

| Item | Evidence |
|---|---|
| Symptom | Re-generating `docs/openapi.json` for IA-08 changed `VerificationStatusOut.max_attempts.default` from `3` to `5` and reformatted the whole snapshot, producing an unrelated ~7,500-line diff |
| Root cause | `scripts/check_openapi_contract.py` compares schema shape but not `default` values; the committed snapshot carries `3`, the code default is `5`, and a full regeneration picks up the code value plus `sort_keys=True` formatting |
| Decision | IA-08 was re-applied to the committed snapshot as a **security-only** change (310 insertions); the default drift is recorded, not silently fixed |
| Severity | Medium — a consumer could rely on the documented default; a future regeneration could change it unnoticed |
| Fix | Add a `default` comparison to `schema_diff` (as an additive/breaking rule), decide the desired value, then regenerate in a separate reviewed change; do not bundle it with security metadata |
| Resolution (2026-12-05) | The policy default is aligned to **5** (ADR-013) in the snapshot and `cmp.yaml`; the source hash/registry are updated. The `schema_diff` default-comparison gap remains a tooling follow-up. |

### 2.4 Verification attempt default conflict — `DR-20`

| Item | Evidence |
|---|---|
| Symptom | The BRD, backend config, tests and OpenAPI snapshot disagree on the verification attempt limit |
| Evidence | At dry-run time, BRD **BR-19** said default **3**; `backend/.env` set `3`; `backend/.env.example`, `app/config.py` and `app/api_schemas/tickets.py` used **5**; tests assert **5**; the committed OpenAPI snapshot documented **3** |
| Root cause | The policy default was changed in code/tests without updating the BRD, `.env.example` or the snapshot; IA-01 made the tests hermetic at 5, which preserves the code value but not the policy |
| Impact | Lockout/customer experience differs by environment; a release could ship the wrong policy; the snapshot is already inconsistent |
| Severity | **Resolved** — was high for policy correctness, medium for release mechanics |
| Fix | D-04/ADR-013 confirms the attempt default (BR-19 says 3). Update `config.py`, `.env.example`, tests, `VerificationStatusOut`, and the OpenAPI snapshot together; add a test that the configured value equals the approved policy. Do not change it silently inside an unrelated security change. |
| Resolution (2026-12-05) | **Closed.** Signed ADR-013 and delta design Doc 32 specify **5 attempts**; P0-19/DISC-040 closed the reconciliation. Code, tests, Android DTOs and contracts already use 5. Aligned the bridge BR-19, `backend/README.md`, `docs/lld.md`, `contracts/openapi/cmp.yaml` and the OpenAPI snapshot to 5; snapshot hash and all 12 contract source hashes updated. `pytest` 154 pass; API contract check PASS. |

### 2.5 Gate sweep summary

| Gate | Result |
|---|---|
| API contract registry | PASS |
| Architecture boundaries | PASS |
| Consumer contracts | PASS |
| Contract parity | PASS |
| Decision log | PASS — 14/14 production ADRs, 8/8 business decisions |
| Event contract registry | PASS |
| Gate 0 re-entry | **NOT READY** — 3 met, 0 partial, 2 open; NO-GO |
| Gate 0 scorecard | **60% — NO-GO** |
| Governance register | PASS — 149 backlog rows, 9 RACI workstreams, 10 owned risks |
| Incident/DR runbooks | PASS |
| Infrastructure baseline | PASS |
| Master-data templates | PASS |
| OpenAPI contract | PASS |
| PII scan | PASS |
| Pilot plan | PASS — 10 engineers, 200 tickets, 5 devices |
| Release pipeline | PASS |
| SLO baseline | PASS |
| Table ownership | PASS |

**Gate 0 current status:** 14/14 production decisions signed, 8/8 business decisions signed, 12/12 service contracts frozen, 22/22 event families frozen, **staging deploy open**, 1 open critical item, decision **NO-GO**, re-entry **NO-GO**.

## 3. Runtime smoke result

| Endpoint | Result |
|---|---|
| `GET /health` | 200 |
| `GET /openapi.json` | 200 — 46 paths, 56 operations, 81 schemas |
| `GET /metrics` | 200 |
| `POST /v1/auth/login` | 200 |
| `GET /v1/auth/me` | 200 with Bearer token |
| `GET /v1/inventory/balances` | 200 |
| `GET /v1/tickets` | 200 |
| `GET /v1/centres?limit=5` | 200 |

The runtime smoke used a fresh SQLite database seeded with `init-db` and a `system_admin` user. It proves the monolith's external contract and auth path work end to end; it does **not** prove per-service isolation, because none exists yet.

## 4. Microservices readiness findings

The automated scan is in `docs/sdlc/dry-run/microservices-readiness.json` and `.md`. It found **12 logical services, 22 events, 0 dependency cycles, 16 findings**:

| ID | Severity | Finding | Evidence | Resolution |
|---|---|---|---|---|
| DR-01 | Blocker | One backend deployable and one PostgreSQL database; 12 service contracts are logical, not independently deployed | Compose = postgres/backend/dashboard; Helm = backend/dashboard; 1 RDS | Per-service image/chart/DB/probes/migration; strangler |
| DR-02 | Blocker | No API gateway implementation; `gw.yaml` has no paths; ingress disabled | `gw.yaml paths=0`; `ingress.enabled=false` | Gateway with OIDC, scopes, rate limits, WAF |
| DR-03 | Blocker | No workload identity or mTLS between services; static service key used locally | 0 mTLS/SPIFFE hits; `X-Service-Key` accepted | SPIFFE/mesh mTLS + short-lived tokens |
| DR-04 | High | No OpenAPI `securitySchemes` or global `security` in any of the 12 contracts | 0/12 contracts declare schemes | Add security schemes + scopes to every contract |
| DR-05 | High | No WebSocket/SSE realtime channel | 0 WebSocket hits in code roots | RT service with WSS/SSE and channel auth |
| DR-06 | High | No gRPC/protobuf contract for internal synchronous calls | 0 gRPC/protobuf hits | gRPC/protobuf with deadlines and mTLS |
| DR-07 | High | No inbound webhook receiver with HMAC/replay protection | No webhook route; only provider references | Signed webhook edge with replay cache |
| DR-08 | Blocker | Events are specified but not emitted; no Kafka/MSK, publisher or dispatcher; 13 blocked | 22 events, 13 blocked, 9 draft; no MSK; outbox no dispatcher | Kafka/MSK + outbox + DLQ + schema registry |
| DR-09 | High | Shared PostgreSQL and one Alembic chain; ownership is documentation, not runtime isolation | 1 RDS; 1 migration chain; 20 tables, 9 owners | Database/schema per service; per-service migrations/roles |
| DR-10 | High | Local-disk attachment storage makes the backend stateful; S3 adapter not wired | `LocalStorage`; S3 bucket exists, adapter absent | S3 adapter with SSE-KMS and signed URLs |
| DR-11 | High | HPA disabled by default; one backend deployment; no per-service scaling policy | Backend HPA=false, 2 replicas, max 6 | Per-service HPA/KEDA, PDB, node pools, load tests |
| DR-12 | Medium | In-process rate limiting; no Redis/ElastiCache | `rate_limit.py`; Terraform has no ElastiCache | Redis/gateway quotas |
| DR-13 | Medium | OTel hooks exist but no collector/stack; no per-service RED metrics/SLOs | OTel config only; Helm has no collector | Collector + Prometheus/Grafana/Tempo/Loki |
| DR-14 | Blocker | Gate 0 NO-GO; staging deploy/restore and re-score open | Scorecard 60%; re-entry 3 met, 2 open | Close staging/restore and re-score |
| DR-15 | Medium | Only one consumer manifest; no per-service consumer-driven contract tests | `contracts/consumers/dashboard.json` only | Pact/schema tests per service |
| DR-16 | Medium | Cross-service workflow has no saga/compensation runtime | No orchestrator/saga code; in-process transactions | Choreography + compensation; orchestrator if needed |

**Supporting counts:** 12 contracts, 0 with security schemes; 9 service codes own tables (COM, RPT and GW own 0 today); 13 blocked + 9 draft events; 0 WebSocket, gRPC, protobuf, Kafka, SPIFFE or mTLS hits in code roots; 6 outbox hits but no dispatcher; Terraform has EKS/RDS/S3 but **no MSK or ElastiCache**; Helm HPA disabled for both deployments.

## 5. Re-validation of the ERPNext decision

**The ERPNext verdict is unchanged.**

| Previous conclusion | Re-validation result |
|---|---|
| ERPNext modules cannot be extracted as standalone modules | **Confirmed** — they remain Frappe-app modules; the only standalone path is a separate ERPNext service or a reimplementation |
| Do not adopt ERPNext for the field-service core | **Confirmed** — the BRD's R1.2 scope is narrower and the `INV`/`COM`/`CMP` contracts already own it |
| Integrate finance/accounting only if D-06 funds billing | **Confirmed** — Gate 0 and the dry run add no reason to build a GL |
| Full replatform onto ERPNext is rejected | **Confirmed** — it would still reimplement the working field core and add a second runtime |
| Deployment shape: modular monolith | **Superseded by the 2026-12-05 directive** — the target is now microservices. The functional module boundaries and Option C scope remain; only the deployment style changes |

**What the microservices directive changes:** the microservices target makes the ERPNext integration *more* natural at the boundary — ERPNext becomes an external service behind an `ERP-CONN` service, never a module inside Anita — but it raises the platform cost and the number of readiness gaps that must close before production. It does not justify replaying ERPNext modules.

## 6. Go / No-Go for microservices

| Decision | Result |
|---|---|
| **Production microservices rollout** | **NO-GO** — DR-01, DR-02, DR-03, DR-08 and DR-14 are blockers; Gate 0 is NO-GO |
| **Sandbox microservices PoC** | **CONDITIONAL GO** — allowed after the platform foundation (gateway, identity, Kafka/Redis, per-service template) and before any production cutover |
| **Field-service functional delivery (R1.2)** | **GO on the current contract baseline** — `INV`, `COM`, `CMP`; do not wait for the full microservices migration to deliver R1.2 |
| **ERPNext adoption** | **NO-GO for replay/replatform; CONDITIONAL for finance integration** — only after OQ-08/D-06 and Gate 0 |

**Condition to flip to GO:** close DR-01…DR-04, DR-08, DR-09, DR-11 and DR-14, then pass a staging load/restore test at 2× NFR-10 for one hour with per-service SLOs. The target design and sequencing are in `09-microservices-architecture.md`.

## 7. Evidence files

| File | Purpose |
|---|---|
| `docs/sdlc/dry-run/runtime-smoke.sh` | Reproducible uvicorn smoke test |
| `docs/sdlc/dry-run/run-gates.sh` | Reproducible 18-gate sweep |
| `docs/sdlc/dry-run/gate-summary.txt` | Raw gate results; the two `rc=1` lines are the WSL uvicorn import gap, resolved by `windows-extra-checks.txt` |
| `docs/sdlc/dry-run/logs/` | Per-gate logs |
| `docs/sdlc/dry-run/windows-extra-checks.txt` | Contract parity and OpenAPI outputs run with the Windows venv |
| `docs/sdlc/dry-run/microservices_readiness.py` | Static readiness analyzer |
| `docs/sdlc/dry-run/microservices-readiness.json` | Machine-readable findings and service inventory |
| `docs/sdlc/dry-run/microservices-readiness.md` | Human-readable readiness snapshot |
| `docs/sdlc/dry-run/runtime-summary.md` | Sanitized runtime smoke results; the local database and token were deleted after the run |
