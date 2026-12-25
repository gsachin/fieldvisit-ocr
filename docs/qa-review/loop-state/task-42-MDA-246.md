# Task 42 — MDA-246 (workbook row 390, G06, priority P2)

## Step 1. Understand

### Source evidence
- Tracker MDA-246 (`Partly fixed`, batch blank): list serialization batches locations/users/adjustments/lines (N+1 removed; query-count test); per-save full-session response and measurable performance target remain decision-gated (C4/C6).
- Latest `review_results.jsonl` MDA-246 overall `Partly confirmed`:
  - C1 PATCH `/v1/inventory/counts/{id}/lines/{line_id}` returns entire session (all lines), and dashboard action returns full session to client.
  - C2 list serialization ran per-session queries (N+1 family) with `include_lines=False`.
  - C3 each save transfers/re-renders full session payload client-side, scaling with total lines; saves on Enter/blur/zero-skip (typing local only).
  - C4 actual payload size/latency at scale not measured (Blocked: no large dataset/perf environment).
  - C5 acceptance `Payload measured` unmet: no benchmark/performance test/payload assertion.
  - C6 measurable performance target/threshold and response-shape choice (changed line only vs session summary/full session) unresolved (Decision needed).
  - C7 no backend test asserts partial line response or batched list queries (batched query-count test now added), no dashboard perf test.
  - C8 QA priority basis note only.
- Live remediation: `serialize_count_session` accepts `prefetch` and `list_count_sessions` batches locations/users/lines/adjustments; `test_count_list_batches_queries_across_sessions` asserts ≤8 SQL statements for 6 sessions with lines/counts (passes). Line PATCH still returns full `serialize_count_session` with `include_lines=True` default; dashboard `saveCountLineAction` still returns full session; no measured target/payload benchmark.

### Restated problem
The N+1 list serialization defect is fixed and covered by a query-count test. The per-line save still returns and re-applies the complete count session, but whether to change the API response shape (e.g. changed line + counters/revision vs full session for optimistic UI) and what measurable performance target/threshold applies (payload KB, latency, max lines, list query cap) are unresolved product/architecture decisions. Measuring real payload/latency at scale is blocked by absence of a large seeded dataset/perf environment.

### Acceptance criteria
1. Line PATCH returns full session and dashboard applies full session — OPEN behaviour as described; response-shape change — DECISION NEEDED (`d-mda-246`).
2. List serialization N+1 removed via batched prefetch; query-count test asserts bounded statements — PASS (`services/inventory.py` prefetch/list batching; `test_mw20_cycle_counts.py::test_count_list_batches_queries_across_sessions` passed: 1 test).
3. Per-save payload re-render scaling — OPEN linked to C1/C6 response-shape decision (saves on Enter/blur/buttons unchanged; large-count measurement blocked).
4. Actual payload size and latency at scale measured — BLOCKED (no >200-material count/perf environment; not fabricated).
5. Measurable performance target/threshold and response-shape choice — DECISION NEEDED (`d-mda-246`).
6. Tests: list query-count coverage PASS; partial-response/load benchmark/dashboard perf tests — DECISION/BLOCKED until contract/target defined.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: query batching/perf contract; no schema change. | None |
| API / schemas / services | `backend/app/api/v1/inventory.py:1401-1422` (`update_inventory_count_line` returns `serialize_count_session(db, session, actor_id=...)` full lines); `services/inventory.py:8302+` (`serialize_count_session` accepts `prefetch` batching locations/users/lines/adjustments; single-session callers default full serialization); `list_count_sessions` prefetch batching; `backend/tests/test_mw20_cycle_counts.py:1551-1607` query-count test ≤8 statements | List N+1 resolved; line PATCH full-session response remains. | Response-shape and measurable target decision; scale measurement env |
| Web dashboard | `dashboard/app/(app)/inventory/cycle-counts/actions.ts` (`saveCountLineAction` returns full session + revalidates count paths); `components/CycleCountSheet.tsx` (`persistLine`/`applySession` replaces full state on save) | Full-session response applied client-side per save; UI correctness tests exist; no perf measurement. | Update client apply if partial response chosen; benchmark tests after target |
| Mobile | — | Android has no cycle-count API consumer; unaffected. | None |
| Tests / contracts / docs | `backend/tests/test_mw20_cycle_counts.py` includes `test_count_list_batches_queries_across_sessions` (passed this session); no partial-response or payload/latency benchmark; dashboard CycleCount tests functional only | Targeted this session: backend query-count test **1 passed**; full backend baseline **632 passed, 3 skipped**; full dashboard baseline **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only). | Performance tests blocked on target/scale environment |

## Step 3. Options

1. **Accept N+1/batching fix as PARTLY; record response-shape + measurable performance target decision in `d-mda-246` (chosen).** No code change.
2. **Change PATCH response to changed line + counters/revision now.** Requires API/schema/OpenAPI changes, optimistic UI/state reconciliation, conflict/stale revision handling, audit and component/backend tests; architecture/product decision needed.
3. **Set arbitrary target and add synthetic benchmark now.** No authoritative threshold/max payload/latency/line-count target recorded; benchmark with synthetic data would freeze guessed numbers and may not represent production; decision required.
4. **Measure current payload/latency in this environment.** No representative large-seeded count/dataset or perf environment; blocked, not rejected.

## Step 4. Recommend

- [x] Option 1 chosen: list batching query-count test and lifecycle/save correctness verified; response shape/target decisions remain open.
- [x] Buildable now: none remaining without contract/performance target and scale environment.
- [x] Human decision needed: `d-mda-246` — choose measurable target(s) (e.g. line PATCH response size, latency budget at N lines, list query cap/page size) and response shape (full session vs changed line + summary counters/revision + dashboard reconciliation), plus measurement method/environment.
- [x] Environment limitation: representative large-count seeded data/performance environment and authenticated browser not available; payload not measured.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read MDA-246 verdict, current `update_inventory_count_line` route, `serialize_count_session` prefetch docstring/list_count_sessions and query-count test.
- Failure mode 1: claiming payload measured/performance target set — explicitly BLOCKED/DECISION; no measurements invented; handled.
- Failure mode 2: claiming N+1 fix only on comment — query-count test passed (≤8 statements for 6 sessions), prefetch code reviewed; handled.
- Failure mode 3: line PATCH silently changed — route still serializes full session default; documented as open C1 decision; handled.
- Permissions/scope/PII unchanged (no code change; INVENTORY_ROLES count endpoints unchanged). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `PATCH /v1/inventory/counts/{id}/lines/{line_id}`, dashboard cycle-count save action/sheet, `GET /v1/inventory/counts` list; no change this task.
- Normal case: list page loads with bounded queries; saving a line persists value and returns updated session; UI reflects counts/status.
- Edge case: large all-scope count (2 lines/material) payload/latency remains unmeasured; no regression to functional save flow.
- Unauthorized: count routes `INVENTORY_ROLES` unchanged; no new response fields/PII.
- Rollback: no code change; existing MDA-246 batching code preserved.

## Step 7. Implement and validate

- No code change.
- Ran backend `.venv\Scripts\python.exe -m pytest tests/test_mw20_cycle_counts.py::test_count_list_batches_queries_across_sessions -q` -> **1 passed**.
- Same-session full suites: full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**; typecheck/lint/build unchanged since Batch 121.
- Acceptance: AC1 DECISION, AC2 PASS, AC3 DECISION/BLOCKED, AC4 BLOCKED, AC5 DECISION, AC6 PARTIAL.
- Not run: scale payload/latency measurement, performance benchmark at representative >200-material count, authenticated browser/e2e, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only MDA-246 CSV row: status remains `Partly fixed`, batch `Batch 129`, commit unchanged blank, append Batch 129 verification.
- Append `d-mda-246` decision entry to decisions-needed.md.
- Append Batch 129 to remediation-progress.md; ledger row 42 -> PARTLY / Batch 129 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only MDA-246 row changed.
- Commit docs; resume task 43, MDA-261, batch 130.
