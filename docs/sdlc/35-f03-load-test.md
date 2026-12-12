> **Lens:** QA + Backend + SRE · **Inputs:** US-002 TAC-1, US-003 TAC-1, NFR-10, R-06/T6 · **Status:** MEASURED — BREACH · **Date:** 2026-12-12

# F-03 — Availability and barcode load test

## Environment

| Item | Value |
|---|---|
| Database | PostgreSQL 16 (`postgres:16-alpine`, throwaway container, `127.0.0.1:15432`) |
| Migrations | `0001`–`0019` applied successfully (exit 0) |
| App | single `uvicorn` worker, `127.0.0.1:18012`, service auth |
| Driver | `pg8000` (pure Python). Production uses `psycopg`; **this host’s Application Control policy blocks the psycopg libpq DLL** |
| Load driver | `scripts/load/availability_load.py` (httpx) |
| Seed | 50 materials, 10,000 approved transactions spread over 30 days, 1 store location |
| Target | 2× NFR-10 = 1,000 virtual users |
| Duration | 60 seconds (the BRD’s 1-hour soak was **not** run) |

## Results

### Valid 50-concurrency run (no errors)

| Endpoint | p50 | p95 | p99 |
|---|---|---|---|
| Availability | 1,663.52 ms | **2,200.56 ms** | 2,878.26 ms |
| Barcode | 1,727.93 ms | **2,660.09 ms** | 2,886.85 ms |

- Throughput: 31.9 req/s; errors: 0.
- Both thresholds (300 ms / 1,000 ms) are breached by a wide margin.

### 1,000 virtual users (5 s think time, 200 HTTP connections)

| Metric | Result |
|---|---|
| Completed requests | 36 |
| Errors (pool timeout / client timeout) | **998** |
| Availability p95 (successes) | **38,398 ms** |
| Barcode p95 (successes) | **38,944 ms** |
| Throughput | 0.6 req/s |

- The failures are dominated by `QueuePool limit ... connection timed out (30 s)` at pool 40+40, then 30 s client timeouts. Timed-out requests are counted as errors, not in p95.
- A second profile with 1,000 simultaneous requests (no think time) produced **0 successful requests** and 2,000 errors — the stack cannot absorb 1,000 in-flight sync requests at this worker/pool size.

Raw evidence: `docs/sdlc/load-f03-result.json`.

## Decision

**Materialise balances** for availability/barcode. The measured p95 is far above 300 ms / 1 s even at 50 concurrent users; a live scan over a 30-day ledger does not meet the threshold. Design and proposal: `36-f03-balance-materialisation.md` (T15).

**Additional required follow-ups (not part of the materialisation itself):**
1. DB pool sizing and worker concurrency must be tuned for the deployment (the pool is now configurable via `DB_POOL_SIZE` / `DB_MAX_OVERFLOW`, defaults unchanged).
2. Re-run on production-like workers/DB, with `psycopg`, and a **1-hour** soak.
3. The availability projection should avoid per-row ORM loads; materialisation or a set-based aggregate is needed.

## Limitations / NOT VERIFIED

- 1-hour soak at 2× NFR-10: **NOT VERIFIED**.
- Production driver (`psycopg`) and multi-worker deployment: **NOT VERIFIED**.
- Results are hardware-specific and include `pg8000`/single-worker overhead; the breach is large enough that the direction is unambiguous, but the exact production p95 is unknown.
- The write path (holds/serial approvals) was not load-tested.
