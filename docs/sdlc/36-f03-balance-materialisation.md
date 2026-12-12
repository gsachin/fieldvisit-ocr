> **Lens:** Backend + Data + SRE · **Inputs:** F-03 (`35-f03-load-test.md`), US-002/US-003 TAC-1, US-004 (T6), R-04 phase 1 (T7), MOD-03 TRD-03, NFR-10 · **Status:** IMPLEMENTED + TESTED; **AC-7 load target NOT MET in this harness** (see §10) · **Date:** 2026-12-13 · **Tree:** 2026-12-13 implementation

# F-03 follow-up — materialised inventory balances

## 1. Why

The F-03 load test measured the current availability/barcode reads on PostgreSQL 16 with a 30-day ledger (50 materials, 10,000 approved transactions):

| Run | Availability p95 | Barcode p95 | Target |
|---|---|---|---|
| 50 concurrent, 0 think | 2,200 ms | 2,660 ms | 300 ms / 1,000 ms |
| 1,000 users, 5 s think | 38,398 ms | 38,944 ms (998 errors) | 300 ms / 1,000 ms |

The recorded decision is **materialise the availability/barcode projection**. This document is the design + proposal; implementation starts only after approval.

## 2. Root cause (code-level)

| # | Cost | Where |
|---|---|---|
| 1 | Every availability call loads **all** `APPROVED` + `PROPOSED` ledger rows for the filter and folds them in Python | `inventory_service.availability` (`backend/app/services/inventory.py:1431`) |
| 2 | `balances` additionally does one `db.get(Material, …)` **per ledger row** (N+1) | `inventory_service.balances` (`:1132`, loop at `:1151`) |
| 3 | Barcode lookup reuses the same projection, so a single scan costs a ledger scan of that material's history | `material_with_availability` (`:587`) |
| 4 | `expire_due_holds` selects **all active holds** on every read and `commit()`s mid-request when one has expired | `:1215-1245` |
| 5 | Location metadata and *all* holds are loaded per call | `availability` (`:1496-1512`) |
| 6 | With slow requests holding a connection for ~38 s, the worker threadpool + pool saturate; later requests queue and time out | `db/session.py` pool (5+10 defaults), single `uvicorn` worker, AnyIO threadpool |

Rows 1–5 are algorithmic and are fixed by materialisation. Row 6 is a symptom: at 5 s think time and a ~50 ms response, in-flight concurrency is ≈ 10, well inside one worker's threadpool; the pool/worker tuning called out in `35` stays a separate follow-up, not a substitute for this work.

## 3. Design

### 3.1 Table `inventory_balances` (derived read model, INV-owned)

| Column | Type | Notes |
|---|---|---|
| `material_id` | UUID FK → `materials.id` | part of the key |
| `location_id` | UUID FK → `stock_locations.id`, **nullable** | part of the key; `NULL` = "no resolved location" bucket (legacy/`Unassigned`) |
| `on_hand` | Numeric(12,3) | signed sum of **approved** rows |
| `new_quantity` | Numeric(12,3) | approved positive deltas (replacements/additions) |
| `used_quantity` | Numeric(12,3) | approved negative deltas, stored positive |
| `proposed_signed` | Numeric(12,3) | signed sum of **proposed** rows (raw; `proposed = max(0, -proposed_signed)` stays a read-time rule) |
| `last_activity_at` | timestamptz null | max ledger `created_at` folded in |
| `updated_at` | timestamptz | maintenance stamp |

Keys/indexes:
- `uq_inventory_balances_material_location` — unique `(material_id, location_id)` (NULLs are distinct, so it applies to resolved rows only).
- `uq_inventory_balances_material_null_location` — unique `(material_id)` `WHERE location_id IS NULL` (partial index; PG and SQLite both support it).
- `ix_inventory_balances_location_material` — `(location_id, material_id)` for the engineer-kit / location-scoped listing.
- `ix_inventory_holds_material_location_status` — `(material_id, location_id, status)` for the `held` aggregate.
- `ix_inventory_holds_status_expires` — `(status, expires_at)` so the lazy expiry scan stops reading every active hold.

Holds stay live (a small, indexed aggregate) rather than materialised: holds change on create/release/expire from three code paths, and `held` never affects on-hand. Storing it would add a fourth write path for no read win.

`location_id` stays nullable so unresolved historical rows are **not hidden**. The null bucket is one row per material; holds can never target it, so `held = 0` there. The T7 verifier already reports unmapped strings; this keeps a visible, rebuildable row instead of silently dropping stock.

### 3.2 Write model — one writer, same transaction

The ledger remains the only source of truth; `inventory_balances` is a projection maintained **inside the same DB transaction** as the ledger change. No dual-write of API responses, no reconciliation on read.

| Trigger | Delta | Function |
|---|---|---|
| Proposal created | `proposed_signed += signed` | `create_ticket_material` (`:699`) after the row is added, only on the "new row" branch (never on an idempotent replay) |
| Approved | `proposed_signed -= signed`, `on_hand += signed`, and `new_quantity += signed` when `signed > 0` else `used_quantity += -signed` | `decide_transaction` (`:1009`) after the status transition |
| Rejected | `proposed_signed -= signed` | same |
| Material default location changed | recompute that material's buckets from the ledger | `update_material` (`:464`) when the default-location FK changes |
| Seed / import | rebuild | `app/cli.py` seed paths (5 insert sites) call the rebuild |

Lock order stays **ledger row → material row → balance row**, matching the existing `decide_transaction` comment (`:1035-1042`). New balance writes take the material `FOR UPDATE` lock first (add the same lock to `create_ticket_material`), so concurrent proposals/approvals for one material serialise. SQLite ignores `FOR UPDATE`; the tests are not concurrent, and the existing suite already relies on this.

The `decide_transaction` negative-stock guard switches from the per-location ledger scan (`_on_hand`) to the balance row read, under the same material lock — this is the path that becomes cheap for approvals too. If a balance row is missing for a key that the ledger says exists (only possible after manual DB surgery), the guard falls back to the ledger scan for that call and logs a `inventory_balance.missing` audit note; the rebuild fixes it.

### 3.3 Read model

| Endpoint | Change |
|---|---|
| `GET /v1/inventory/availability` | one query: `inventory_balances` ⟕ `materials` ⟕ `stock_locations`, filters pushed into SQL (`material_id`, `part`/`category` on `materials`, location code), `held` from a grouped holds subquery, `available = max(0, on_hand - max(0, -proposed_signed) - held)`. Response fields and sort/limit semantics unchanged |
| `GET /v1/materials/by-barcode/{code}` | unchanged code; the projection it calls is now O(rows for that material) |
| `GET /v1/inventory/balances` | reads the same projection; `stock_location` filter matches `StockLocation.code` case-insensitively (legacy string match retained as fallback for unresolvable rows) |
| `GET /v1/inventory/transactions` | unchanged; still reads the ledger |

`expire_due_holds` gets the indexed `WHERE status='active' AND expires_at <= now` predicate so the common case reads zero rows; it still commits only when it actually expires something.

No OpenAPI/contract change: every response schema keeps its fields (`stale` stays `false`; the projection is transactionally maintained, not eventually consistent).

### 3.4 Backfill, rebuild and drift detection

- **Migration `0020_inventory_balances`**: create the table/indexes, then backfill inside the migration with `op.get_bind()` (the `0015` pattern): batch-read `APPROVED`/`PROPOSED` rows joined to `materials`, resolve `location_id = txn.location_id or material.default_location_id or NULL`, fold per key, bulk insert. 10k rows backfill in one pass; the code uses `yield_per(1000)` so a larger production ledger is memory-bounded.
- **`python -m app.cli rebuild-inventory-balances [--material-id …] [--check]`**: recomputes from the ledger and upserts. `--check` recomputes in memory and compares to the table, exit 1 on drift (the `check_legacy_locations.py` pattern). This is the operational escape hatch after any manual data fix.
- **Load/test seeding**: `scripts/load/availability_load.py` inserts ledger rows directly, so it must call the rebuild after seeding (otherwise the re-run measures an empty projection).
- `architecture/table_ownership.json`: move `inventory_balances` from `derived` into `tables` (INV, "Inventory controller", Internal, retention "rebuildable cache — life of material", notes "derived read model; ledger remains authoritative; rebuild via CLI; never written by any other service").

### 3.5 Deliberately out of scope

- **Commercial parts-release guard stays ledger-based** (`commercial._on_hand_for_release`, `:1697`). It is a low-frequency write path, and COM has no allowed service edge to INV, so switching it would mean either a new boundary edge or duplicated projection logic. Correctness stays with the ledger.
- **T7 destructive column drop** stays deferred (Q3).
- **1-hour soak and production drivers** stay unverified until a production-like run.
- **Availability pagination** (`limit` applied post-sort) is unchanged; a cursor is a separate contract change.

## 4. Acceptance criteria

| ID | Criterion |
|---|---|
| AC-1 | No API/contract change: OpenAPI strict stays 83/102/142, 0 breaking / 0 additive; response shapes identical |
| AC-2 | Parity: for a mixed fixture (approved, proposed, negative, adjusted, returned, null-location, multiple locations, active/expired holds) the materialised availability equals a from-ledger recompute, field for field |
| AC-3 | Incremental correctness: create/approve/reject/hold/release/expire move only the intended buckets; a rejected proposal restores `available`; `held` never changes `on_hand` |
| AC-4 | Barcode lookup returns the same availability as the endpoint for that material |
| AC-5 | Migration `0020` up/down/up on a seeded SQLite DB; backfill row count equals the number of distinct (material, resolved location) keys in the ledger |
| AC-6 | `rebuild-inventory-balances --check` exits 0 after the suite; a planted drift (hand-edited `on_hand`) exits 1 and `--rebuild` restores |
| AC-7 | Availability p95 ≤ 300 ms and barcode p95 ≤ 1,000 ms at 2× NFR-10 (1,000 users, 5 s think, 200 connections, 60 s) on PostgreSQL 16, with **0** pool/timeout errors |
| AC-8 | Existing 316 backend / 144 script tests stay green; architecture boundary reports no new violation; doc-counts `--check` clean |

## 5. Verification plan

1. New `backend/tests/test_inventory_balance_projection.py` (≈8 tests) for AC-2…AC-6 + the material-default-location re-key.
2. Full backend suite + `scripts/tests` + OpenAPI strict + doc-counts `--check`.
3. Throwaway PostgreSQL 16: migrations `0001`–`0020`, then the load script re-run twice (50-concurrency profile and the 1,000-user profile) with `DB_POOL_SIZE=10`, `DB_MAX_OVERFLOW=10`, 4 `uvicorn` workers; results appended to `35-f03-load-test.md` and `docs/sdlc/load-f03-result.json`.
4. Update `35` with before/after numbers and keep the unverified list honest (1-hour soak, psycopg, write path).

## 6. Risks

| Risk | Mitigation |
|---|---|
| Drift between ledger and projection | Single writer + same transaction; parity test; `--check` CLI; missing-row audit fallback in the negative guard |
| Concurrent approvals double-apply | Status transition is one-way and already guarded; material row lock serialises; balance update is relative (`+=`) under that lock |
| Migration runtime on a large production ledger | Batched `yield_per` backfill; table is additive; downgrade drops only the cache |
| SQLite/PG upsert differences | Read-modify-write under the material lock (no dialect-specific `ON CONFLICT`); partial unique index created with both `postgresql_where` and `sqlite_where` |
| Unresolved rows hidden | Null-location bucket per material, shown as `Unassigned`; T7 verifier keeps reporting the data gap |
| Projection read changes legacy string matching | Keep the case-insensitive code match plus a legacy-string fallback; existing location tests are the regression gate |

## 7. Rollback

Revert the read switch (two functions) and drop the table via `alembic downgrade 0019`; the ledger is untouched, so behaviour and data return to the current derived scan. No data migration to undo.

## 8. Open decisions (need approval)

1. **Key shape** — `(material_id, location_id)` with a `NULL` "unresolved" bucket (recommended; no fake location row, nothing hidden) vs a synthetic `Unassigned` `stock_locations` row vs dropping unresolved rows.
2. **Rebuild surface** — CLI only (recommended, no contract change) vs an admin-only `POST /v1/inventory/balances/rebuild` endpoint.
3. **Load re-run scope** — the two 60-second profiles now (recommended, gives the AC-7 proof) vs also running the 1-hour soak in this slice (adds wall-clock time and needs a dedicated window).
4. **Pool/worker defaults** — keep `DB_POOL_SIZE=5` / `DB_MAX_OVERFLOW=10` in code and document `10/10 + 4 workers` as the load/deploy recommendation (recommended) vs raise the code defaults (changes every environment).
5. **Latent defects noticed while reading (pre-existing, not caused by this task)** — fix inside T15 or log them for a separate ticket:
   - `commercial._on_hand_for_release` sums **unsigned** `quantity` for all approved rows, so `USED`/`DAMAGED`/`REPLACED` movements *increase* the release guard's on-hand (overstates stock, weakens the negative-stock guard). `inventory._signed` is the correct semantics.
   - `inventory._proposed_at` treats every proposed row as outgoing (`max(0, -sum(quantity))`), so a pending positive adjustment is counted as a hold.
   - `expire_due_holds` scans all active holds on every read and commits mid-request.

   Recommendation: fix the first (correctness, small, testable) and the third (read-path cost) in T15; log the second for the inventory backlog.

## 9. Proposed execution order (after approval)

1. Model + migration `0020` + ownership registry.
2. Write hooks in `create_ticket_material` / `decide_transaction` / `update_material` (+ lock in create).
3. Read switch in `availability` / `balances` / negative guard; `expire_due_holds` predicate.
4. Rebuild CLI + load-seed hook; parity and drift tests.
5. Migration up/down/up; full suites; contract + doc-counts.
6. PostgreSQL load re-run (both profiles); update `35` report and raw JSON.

Estimated effort: ~1–1.5 days including the load re-run. Risk: medium (new table + read-path switch), fully reversible.

## 10. Implementation and results (2026-12-13)

### What landed

| Area | Change |
|---|---|
| Model | `inventory_balances` (`InventoryBalance`) keyed `(material_id, location_id)` with the partial unique index for the NULL bucket and `(location_id, material_id)` for kit-scoped reads |
| Migration | `0020_inventory_balances` — table + indexes + batched ledger backfill (the `0015` pattern); adds `ix_inventory_holds_status_expires_at` |
| Write path | `create_ticket_material` (proposal), `decide_transaction` (approve/reject), `update_material` (default-location move) maintain the row in the ledger transaction; lock order ledger → material → balance |
| Read path | `availability` and `balances` read the projection; holds are a correlated scalar subquery (one statement), location validation moved to the empty-result path; `material_with_barcode` reuses it |
| Rebuild/check | `python -m app.cli rebuild-inventory-balances [--material-id] [--check]`; seed demo and the load script rebuild after direct ledger writes |
| Fixes | `commercial._on_hand_for_release` now signs used/damaged/replaced movements; `expire_due_holds` filters `status + expires_at` instead of scanning all active holds |
| Registries | `inventory_balances` moved from `derived` to an owned INV table; dashboard `inventory/locations` layer exceptions baselined |

### Verification

- New `backend/tests/test_inventory_balance_projection.py` — **7 tests**: parity with a from-ledger recompute (AC-2), reject restores pending (AC-3), unresolved-location bucket, default-location re-key, drift detect/repair (AC-6), CLI surface, migration `0020` up/down/up with backfill (AC-5).
- Full backend **323 passed**; `scripts/tests` **144 passed**; OpenAPI strict **PASS** 83/102/142, 0 breaking / 0 additive (AC-1); table ownership 39/39 owned; architecture: no new violations (the 4 backend commercial/tickets edges are the pre-existing baseline).
- Migration `0020` applied with `0001`–`0020` on PostgreSQL 16 and exercised up/down/up on SQLite.

### Load re-run (50 concurrent, 60 s, PostgreSQL 16, psycopg, 4 workers)

| Metric | Before materialisation (T11) | After (T15) |
|---|---|---|
| Throughput | 31.9 rps | **128 rps** |
| Availability p95 | 2,200 ms | **1,167 ms** |
| Barcode p95 | 2,660 ms | **1,205 ms** |
| Errors | 0 | 0 |

Raw: `docs/sdlc/load-f03-t15-50c.json`, `docs/sdlc/load-f03-t15-1000u.json`.

### AC status

AC-1…AC-6 **met**. **AC-7 is NOT met** in this harness: 1,167 ms > 300 ms and 1,205 ms > 1,000 ms at 50 concurrency.

### Why AC-7 is still missed (measured, not guessed)

The projection removed the algorithmic cost — `availability` now does 2–3 indexed reads and costs ~3 ms of service CPU (profiled: 0.2 ms/query with psycopg; the old path folded 10,000 ledger rows). The residual is **per-request CPU in the HTTP layer on a single Windows/WSL box**:

- `/health` (async, no DB): ~2 ms CPU/request; `/v1/service-types` (sync, 1 query): ~5.9 ms; `availability`: ~11 ms. The ~6 ms fixed cost of any sync endpoint dominates and is not attributable to the projection.
- The API container saturates at ~3.1 of 6 cores (`docker stats`) at ~190 rps; 4 uvicorn workers with 40-thread sync pools plus Postgres and the driver share one 6-core host.
- Pool sizing interacts badly with the 40-thread sync pool: the default 5+10 per worker produces `QueuePool ... timed out (30 s)` under 200 in-flight requests. `DB_POOL_SIZE=40`, `DB_MAX_OVERFLOW=10` with `max_connections=300` removes the timeout but the VM still cannot absorb 1,000 no-think requests; the 1,000-user/5 s-think profile is unstable across pool configurations (47 → 3.8 rps) and is not usable evidence.

**Conclusion:** materialisation is necessary but not sufficient for the 300 ms target. The remaining work is deployment-level (production-like Linux runner with psycopg, more CPU/workers, pool/threadpool alignment, and a 1-hour soak) and, if still short, reducing per-request framework cost (e.g. response-model slimming) — both outside this slice. The measured 4× throughput / ~2× p95 improvement is the defensible result.

### Profile of the residual CPU (2026-12-13)

A cProfile run over 200 in-process requests to `/v1/inventory/availability` (SQLite, 1 balance row) shows the remaining time is framework plumbing, not inventory logic:

| Slice | Share |
|---|---|
| FastAPI/Starlette route matching across the mounted routers | ~2 ms/request (largest single item; ~190 route comparisons per request) |
| SQLAlchemy statement/cache-key/coercion work | ~0.6 ms/request |
| SQLite/psycopg execute | ~0.3 ms/request |
| asyncio/thread-lock/context plumbing | remainder |
| `inventory.availability` itself | ~3 ms CPU (4 → 2 queries after the hold subquery change) |

So there is no cheap endpoint-level fix left: the projection removed the ledger cost, and the next meaningful lever is route/model overhead or a faster runtime/deployment, tracked as follow-up rather than silently expanding T15.
