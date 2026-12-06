# Runtime Smoke Summary (sanitized)

**Date:** 2026-12-05 · **Machine:** Windows 11 · **Python:** 3.14.7 (backend venv) · **Node:** 24.19.0 · **Server:** uvicorn on `127.0.0.1:8011`

The dry-run database, admin token and response bodies were **deleted after the run**; no credential or session token is stored in this repository. The reproducible script is `runtime-smoke.sh`; the admin password is supplied through `DRY_RUN_ADMIN_PASSWORD` and is never committed.

| Check | Result |
|---|---|
| `GET /health` | 200 |
| `GET /openapi.json` | 200 — 46 paths, 56 operations, 81 schemas |
| `GET /metrics` | 200 |
| `POST /v1/auth/login` | 200 |
| `GET /v1/auth/me` | 200 |
| `GET /v1/inventory/balances` | 200 |
| `GET /v1/tickets` | 200 |
| `GET /v1/centres?limit=5` | 200 |

**Setup:** fresh SQLite database created by `python -m app.cli init-db`; one `system_admin` user seeded; `WARMUP_ON_START=false`; `VERIFICATION_MAX_ATTEMPTS=5`.

**Limitation:** Docker Desktop's Linux engine was not running, so the Compose stack (`postgres` + `backend` + `dashboard`) was not exercised. The same application process was run directly with SQLite; this validates the API/auth path but not the container topology or PostgreSQL-specific behaviour.
