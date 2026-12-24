# Decisions needed

Open product/ops/security decisions discovered during the 74-task loop. Do not guess policy.


## d-mda-221 / MDA-235 — Cycle-count setup model (draft-then-start vs immediate-start)

- **Status:** OPEN — blocks MDA-235 (Batch 89 parked as `Decision needed — parked`) and duplicate P0 `MDA-221` (CSV `Decision gate — P0`).
- **Priority:** P1 (MDA-235) / P0 duplicate deadline on MDA-221; G06 build lifecycle, `g06-build-lifecycle`.
- **Owner:** PO/UX product owner.
- **Current live behaviour (verified this session):** Dashboard `createCountAction` always sends `start: true` (`dashboard/app/(app)/inventory/cycle-counts/actions.ts:101-104`) and redirects to the started count; the setup form already shows a server-computed pre-flight review/line counts (`CycleCountCreateForm.tsx:594-666`, backend `POST /v1/inventory/counts/preview`, `api/v1/inventory.py:1351-1361`) and recount title/lock/bad-`?previous=` blocking are delivered. Backend still supports draft creation (`StockCountCreate.start` defaults `False`, `api_schemas/inventory.py:788`; `create_count_session` creates `status="draft"` unless `payload.start`, `services/inventory.py:8708-8759`) and `/counts/{id}/start`. Draft UI remains for API-created/existing drafts: list `Draft` status filter (`lib/cycle-counts.ts:23-31`, `cycle-counts/page.tsx:164-176`), `CycleCountSheet.tsx:1104-1145` Draft count panel + `Start count` → `startCountAction` (`actions.ts:208-238`).
- **Question to decide:** Pick ONE setup model, record it, and make dashboard/API/UI consistent:
  - **Model A — draft-then-start:** dashboard setup creates a draft (`start:false`), shows review/preview, and the user clicks `Start count` (existing `/counts/{id}/start`, draft panel and Draft status filter); update copy/tests accordingly, including how retry/idempotency behaves across the two steps.
  - **Model B — immediate-start with preview:** keep the review/preview on the setup screen and submit `start:true` as today; decide the fate of the `Draft` status filter, `CycleCountSheet` draft panel/`Start count`, and `startCountAction` — either keep them explicitly for API-created/pre-existing drafts or remove them. If removed, decide whether the backend draft creation path (`start:false`) also remains for API callers or is retired/deprecated.
- **Constraints / facts to preserve:** `INVENTORY_ROLES` gate (`inventory_user`, `master_data_admin`, `system_admin`); preview is read-only and returns only location/scope/material_count/line_count (no expected quantities or variance values, so blind count secrecy is preserved); non-admin blind-off is blocked (`BLIND_COUNT_FORBIDDEN`); recount locks location/scope/blind server-side; Android has no cycle-count API consumer. No schema/API decision should be guessed.
- **Recommendation:** PO picks Model A or Model B and explicitly states whether API-created drafts remain supported; implement the chosen model in one follow-up batch (dashboard flow/tests; backend only if API draft path changes), then close MDA-235, MDA-221 and preview duplicate MDA-206 review notes. Until then keep status `Decision needed — parked`; do not mark `Resolved per decision`.
- **Evidence:** `docs/qa-review/loop-state/task-2-MDA-235.md`; targeted this session: backend `tests/test_mw20_cycle_counts.py` 14 passed; dashboard `CycleCountPages/Sheet/actions/lib-cycle-counts` 70 passed. No browser/Playwright or PostgreSQL runtime available.


## d-iu-103 / IU-103 — Cycle-count location-scoped visibility (pre-existing parked decision referenced by MDA-248)

- **Status:** OPEN / already parked in tracker (`IU-103` = `Decision needed — parked`); not newly discovered by the loop, retained here because closing MDA-248 as `Fixed` explicitly leaves this scope question unresolved.
- **Owner:** PO/security/product (coordinate with inventory/transfer/receipt visibility decisions IU-065, IU-093, IU-095).
- **Current live behaviour:** all `INVENTORY_ROLES` (`inventory_user`, `master_data_admin`, `system_admin`) can list/view/operate cycle counts for all locations; `list_count_sessions` and `get_count_session` (`backend/app/services/inventory.py:9535,9541`) apply no actor/location restriction; dashboard pages/actions require `INVENTORY_ROLES` only. No general user-location assignment/authority model exists (engineer/van links are not an inventory assignment model).
- **Question to decide:** (a) keep global cross-location count access for all inventory roles and document it in MW-20/role matrix, (b) restrict count list/detail/create/start/submit/cancel to locations assigned to the user (requires defining the assignment source/authority), or (c) apply different scoping for read-only roles/approvers. Record options, impact, decider and date; add server-side enforcement + role/scope tests if restrictions are chosen.
- **Recommendation:** do not guess; keep IU-103 parked until PO/security records a decision. Do not reopen MDA-248 for this separate RBAC/scope policy.
- **Evidence:** tracker row IU-103 and `docs/qa-review/review_results.jsonl` IU-103 (prior review); `docs/qa-review/loop-state/task-3-MDA-248.md`. No code change.
