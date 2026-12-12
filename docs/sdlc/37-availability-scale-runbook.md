> **Lens:** SRE + QA + Backend · **Inputs:** F-03 / T15 (`35-f03-load-test.md`, `36-f03-balance-materialisation.md`), NFR-10, US-002/003 TAC-1 · **Status:** RUNBOOK — AC-7 open · **Date:** 2026-12-13

# Availability/barcode scale runbook (AC-7)

Why this exists: T15 materialised `inventory_balances` and measured **128 rps / p95 1.17 s** at 50 concurrency (was 31.9 rps / 2.2 s), but the 300 ms / 1 s target could not be evidenced on the single Windows/WSL box. This runbook is the repeatable way to produce that evidence on a production-like runner, with the measured failure modes called out so they are not rediscovered.

## 1. Acceptance

| Profile | Requirement |
|---|---|
| 50 concurrent, 0 think, 60 s | availability p95 ≤ 300 ms, barcode p95 ≤ 1,000 ms, **0** errors |
| 2× NFR-10 = 1,000 users, 5 s think, 200 connections, 60 s | same p95, **0** errors |
| Soak | the 1,000-user profile for **1 hour** with no error-rate drift and flat RSS |

Attach the raw JSON plus the container/host sizing to `35-f03-load-test.md`.

## 2. Environment that counts as evidence

| Item | Requirement |
|---|---|
| OS / runtime | Linux (staging cluster or VM), not Windows/WSL |
| Driver | **psycopg** (production driver); pg8000 results are direction-only |
| Database | PostgreSQL 16, same instance class as production, `max_connections` ≥ 2× the app's total pool |
| App | ≥ 4 uvicorn workers, `AUTO_CREATE_TABLES=false`, `WARMUP_ON_START=false` |
| Load driver | **not** on the API host (separate box/container); otherwise the driver competes for CPU |
| Data | `scripts/load/availability_load.py` seed (50 materials, 10,000 approved rows/30 days), then the rebuild runs automatically |

T15 measured these as the limiting factors on a single shared host: ~3.1 of 6 cores at ~190 rps, and `QueuePool ... timed out (30 s)` whenever the sync threadpool (40/worker) exceeded the DB pool.

## 3. Sizing rules (from the measured failures)

1. **Pool per worker ≥ the sync threadpool.** FastAPI runs `def` endpoints in a 40-thread pool per worker, and each in-flight request holds a session. A 5+10 pool per worker starves at ~25 in-flight → 30 s checkout timeouts.
   - Recommended: `DB_POOL_SIZE=40`, `DB_MAX_OVERFLOW=10` per worker, or cap in-flight with `uvicorn --limit-concurrency 40`.
2. **`max_connections` ≥ workers × (pool + overflow) × 1.2.** Example: 4 workers × 50 = 200 → set `max_connections=300`.
3. **Workers ≈ 1–2 × vCPU**, not more; the API is CPU-bound in the framework layer (~6 ms fixed per sync request in T15's profile), so oversubscribing workers only adds context switching.
4. **Driver host separate.** A co-located load generator steals the cores the API needs.
5. **Keep-alive** stays on; the load script reuses connections (`--connections`).

## 4. Commands

```bash
# 1. Database
docker run -d --name f03-pg -e POSTGRES_PASSWORD=loadtest -e POSTGRES_DB=anita \
  -p 127.0.0.1:15432:5432 -c max_connections=300 postgres:16-alpine

# 2. Migrations (now includes 0020_inventory_balances)
cd backend
DATABASE_URL=postgresql+psycopg://postgres:loadtest@127.0.0.1:15432/anita \
  python -c "from alembic.config import Config; from alembic import command; \
  c=Config('alembic.ini'); c.set_main_option('script_location','migrations'); command.upgrade(c,'head')"

# 3. API (4 workers, pool aligned with the threadpool)
DATABASE_URL=postgresql+psycopg://postgres:loadtest@127.0.0.1:15432/anita \
SERVICE_API_KEY=loadtest-key AUTO_CREATE_TABLES=false WARMUP_ON_START=false \
DB_POOL_SIZE=40 DB_MAX_OVERFLOW=10 LOG_LEVEL=WARNING \
uvicorn app.main:app --host 0.0.0.0 --port 8010 --workers 4

# 4. Profiles (from the load-driver box)
python scripts/load/availability_load.py --database-url postgresql+psycopg://... \
  --base-url http://<api>:8010 --service-key loadtest-key \
  --concurrency 50 --connections 50 --seconds 60 --report load-50c.json

python scripts/load/availability_load.py ... --concurrency 1000 --connections 200 \
  --think-ms 5000 --seconds 3600 --report load-1000u-1h.json
```

The script reseeds and calls `recompute_balances` before driving; do not seed while traffic is running.

## 5. Reading the result

- **Errors > 0** → check the API log for `QueuePool ... timed out` first (pool/threadpool misalignment), then `max_connections`.
- **p95 high, CPU low** → the driver or the DB link is the bottleneck; move the driver off-host and check `docker stats`.
- **p95 high, CPU pinned** → per-request framework cost; add workers only while vCPU allows, otherwise this is the ceiling.
- **Barcode slower than availability** → one extra barcode index lookup; if the gap is large, check the index (`ix_materials_barcode_canonical`).

## 6. Current reference numbers (not acceptance evidence)

| Run | Result |
|---|---|
| T11, 50 concurrent, pg8000, 1 worker | 31.9 rps, availability p95 2,201 ms |
| T15, 50 concurrent, psycopg, 4 workers, pool 40+10 | **128 rps, p95 1,167 ms, 0 errors** |
| T15, 1,000 users/5 s think | unstable across pool sizes (3.8–47 rps), dominated by pool starvation — not usable evidence |

## 7. Do not claim

- Any p95 measured on the Windows/WSL single box as production latency.
- A 1,000-user pass produced with `--think-ms 0` (that is 1,000 simultaneous in-flight requests, a different test).
- Availability correctness from load results alone; parity is covered by `tests/test_inventory_balance_projection.py`.
