# T15 — Deduct stock on material issue (WEB-03): status

## T15 status snapshot

- **Task:** T15 — Deduct stock on material issue (WEB-03). After T14.
- **Work order:** `anita-bugfix.md` — "### T15. Deduct stock on material issue (WEB-03).
  After T14" (spec G2 fix step 5, §5.2 `POST /v1/releases`, WEB-03 accept).
- **Design note (approved/signed):** `T15-stock-deduction-design.md` — all Q1–Q11
  recommendations approved on 2026-12-28; checklist and signature block completed.
- **Branch:** `fix/t15` (cut from `manual-qa-fix` @ `6411585`, T14 merged); not pushed.
- **Commits on `fix/t15`:**
  - `e375dc8` — design note for approval (source of truth), later marked approved.
  - `2cc3d4e` — **PR 1** backend ledger/migration/services, contracts/OpenAPI, route
    matrix, tests, doc counts.
  - `d4688c4` — **PR 2** dashboard release role gate, copy/error mappings, movement
    labels/filters, tests.
  - **PR 3** (this docs/evidence commit) — runbook, approved design note, this status
    document.
- **Alembic:** migration `0053_material_issue_stock_deduction.py` after
  `0052_quotation_lifecycle_t14.py` (single head `0053`).

## What T15 changed

### Ledger and persistence (design Q1, Q3, Q9)

- New `InventoryTxnType` values: `issued` (release stock-out, negative ledger sign) and
  `issue_reversed` (stock-in restoration on reversal, positive sign). Both participate in
  directional condition-bucket handling (`SIGNED_CONDITION_TYPES`, same as transfers) and
  default to `new` condition; release issue rows are always stored with `condition="new"`.
- `inventory_transactions.stock_prepaid` (bool, NOT NULL default false): set true on
  `used`/`replaced` rows linked to a stock-posted release. `_signed(row)` returns 0 for
  these rows, so every stock reader (projection, buckets, availability, valuation, holds,
  cycle-count expectations, drift check, serial state) treats them as zero stock effect
  while raw `quantity` still drives release consumption capacity, reports and audit.
- `parts_releases.stock_posted_at` (nullable timestamp): set in the same transaction as
  the `issued` row; NULL marks pre-T15 legacy releases, blocked rows and reversal rows.
- Migration `0053`: adds columns, swaps the `inventory_txn_type` check constraint, creates
  partial unique indexes `ux_inventory_issued_release_nonserial` (one non-serialised
  `issued` row per release) and `ux_inventory_issued_release_serial` (one serialised
  `issued` row per release/serial). No backfill/rewrite; downgrade refuses with
  `RuntimeError` while any `issued`/`issue_reversed` row or non-null `stock_posted_at`
  exists.
- Architecture: added the reviewed `commercial -> inventory` allowed service edge
  (`architecture/boundaries.json`); commercial delegates release stock checks/posting to
  inventory service functions so stock maths has one owner.

### Release, use, return, reversal and repeated requests

- `POST /v1/releases` (`create_parts_releases` + `inventory_service.create_release_issue`)
  now checks quote capacity with the T15 net rule, locks materials in sorted id order,
  checks approved on-hand **and** new-condition stock (plus requested serials for
  serialised materials), then creates each approved `PartsRelease`, one approved `issued`
  ledger row per release (one per serial when `ReleaseLineIn.part_serials` is supplied),
  sets `stock_posted_at`, and updates the balance projection in the same transaction.
  Blocked releases still persist a `blocked` row and raise `RELEASE_BLOCKED` with no
  ledger/balance change. Role gate stays `require_parts_release`
  (`inventory_user` + `system_admin`); idempotency uses the existing mandatory
  `Idempotency-Key` claim/replay (same-key replay returns stored response and deducts
  nothing further; a new-key repeat beyond quote capacity returns `RELEASE_EXCEEDS_QUOTE`).
- `POST /v1/tickets/{id}/materials` consumption on a stock-posted release sets
  `stock_prepaid=true` and has zero stock effect on proposal/approval; remaining capacity
  is `Q − U_nonrejected − R_unused_nonrejected`, where `U` counts `used`/`replaced` rows
  and `R_unused` counts `returned` rows with `condition="new"`. The issue `issued` row is
  not counted by `_consumed_qty_for_release`, closing the trap where posting an ordinary
  used movement at issue would block the engineer's later usage entry; approvals also no
  longer deduct a second time. Rejecting a proposed consumption frees capacity without
  stock change.
- Linked returns on stock-posted releases inherit the issue location (explicit conflicting
  location is rejected 422), cannot target reversed releases, and are bounded:
  - `RETURN_EXCEEDS_RELEASE` when total linked returns exceed `Q` or a `new`/unused return
    exceeds unconsumed quantity;
  - `RETURN_EXCEEDS_CONSUMPTION` when a `used`/collected return exceeds consumed quantity.
  - Unused (`new`) returns restore `new` stock once and free release/quote capacity;
    used (`used`) returns restore `used` stock once without freeing capacity.
- Reversal refuses while any proposed linked consumption/return exists
  (`409 RELEASE_HAS_PENDING_MOVEMENTS`). Otherwise it writes the compensating `reversed`
  release row and, when `restore = Q − approved consumed − approved unused returned > 0`,
  creates approved `issue_reversed` row(s) at the original issue location/condition and
  updates the balance projection once in the same transaction. Consumed quantity remains
  counted against the quotation cap (`_released_net_qty`: active stock-posted release =
  `Q − approved unused returns`; reversed stock-posted release = approved consumed;
  legacy release unchanged). Same-key reverse replay returns the stored response; a new
  key after reversal returns `RELEASE_ALREADY_REVERSED`.
- Legacy pre-T15 releases (`stock_posted_at IS NULL`) receive no backfill: linked
  consumption still deducts once at approval (`stock_prepaid=false`), reversal keeps its
  old rule (restores zero stock), and legacy return rules are unchanged. Existing ledger rows default `stock_prepaid=false`; legacy-shaped
  projection/balance drift remains reproducible.

### Read models, contracts, dashboard and tests

- `serialize_transaction`/`MaterialTxnOut` add `stock_prepaid`; `PartsReleaseOut` adds
  `stock_posted_at`; `ReleaseLineIn` adds optional `part_serials`. OpenAPI snapshot
  (148 paths/180 operations/237 schemas), registry sha, 12 service contract files, route
  authorization matrix scope text and doc counts updated in the same change. The frozen
  `parts.released` event payload is unchanged.
- Dashboard: added `PARTS_RELEASE_ROLES` (`inventory_user`, `system_admin`) and used it
  for release/reverse server actions and release panel visibility; updated reversal/role
  hints and error mappings (`RELEASE_HAS_PENDING_MOVEMENTS`, `RELEASE_BLOCKED`,
  `RELEASE_ALREADY_POSTED`); added "Parts issue"/"Issue reversal" labels and direct-post
  handling in stock movement formatting and material report type filters/options; added
  optional `stock_prepaid`/`stock_posted_at` types.
- Runbook `docs/runbooks/commercial.md` updated with T15 diagnostics, recovery and
  guarded rollback notes.

## Deliberate existing-test updates (design §9)

| Test | Old expectation | T15 expectation |
|---|---|---|
| `backend/tests/test_mw02_billable_release_gate.py::test_parts_release_consumption_linkage_and_return_reference` | Release left stock unchanged; direct returns unbounded (two returns for Q1); reversal succeeded with pending `used` | Release deducts stock and sets `stock_posted_at`; consumption is `stock_prepaid`; used return links release; second return exceeds release (`RETURN_EXCEEDS_RELEASE`); pending movements block reversal (`RELEASE_HAS_PENDING_MOVEMENTS`); decide then reverse restores only unconsumed stock |
| `backend/tests/test_commercial_slice_c.py::test_release_blocked_record_reversal_and_txn_linkage` | Release wrote no ledger; reversal succeeded while a `used` proposal was pending and changed no stock | Release deducts stock 10 → 8; pending `used` blocks reversal; reject proposal then reversal restores 2 (on-hand 10); re-release deducts 2 again (on-hand 8) |
| `backend/tests/test_commercial_quotations.py` `_seed_stock_db` + release tests | Direct ledger seed left `InventoryBalance` stale; release did not assert on-hand | Helper rebuilds projection (`recompute_balances`) from the seed; release tests assert `stock_posted_at`, on-hand deduction, same-key replay no second deduction, and `stock_prepaid` consumption |
| Dashboard release/detail/guard/stock-movement tests | Release/reverse gate mirrored ticket-approver roles; reversal hint said stock untouched; movement helpers had no `issued`/`issue_reversed`; release panel showed reversal form to all roles | Gate mirrors `PARTS_RELEASE_ROLES`; hints state stock restoration and pending-movement rule; movement helpers label/sign/direct-post the new types; release panel hides actions without the role |

No test was deleted, skipped or weakened; new T15 tests in
`backend/tests/test_t15_stock_deduction.py` (11 tests) cover issue, trap/use, rejected
consumption, unused/used returns and bounds, reversal/pending/quote retention, full worked
chain, legacy release, serialised release, role gates and migration 0053 up/down/up with
downgrade guard.

## Verification evidence

| Check | Result | Command / notes |
|---|---|---|
| Backend full suite | PASS — 683 passed, 4 skipped (687 collected) | `cd backend; python -m pytest -q` |
| New T15 tests | PASS — 11 passed | `cd backend; python -m pytest -q tests/test_t15_stock_deduction.py` |
| Script tests | PASS — 170 passed | `pytest -q scripts/tests` |
| OpenAPI strict | PASS — 148 paths, 180 operations, 237 schemas, 0 breaking, 3 additive (`MaterialTxnOut.stock_prepaid`, `PartsReleaseOut.stock_posted_at`, `ReleaseLineIn.part_serials`) | `scripts/check_openapi_contract.py --strict` |
| API contract registry | PASS — 12 services, 173 implemented operations, 3 platform, 4 legacy, 180 total | `scripts/check_api_contract_registry.py` |
| Service OpenAPI contracts | PASS — 12 files current | `scripts/generate_service_openapi.py --check` |
| Contract parity | PASS | `scripts/check_contract_parity.py` |
| Architecture boundaries strict | PASS — backend 127 modules 0 new/25 baseline; Android 75 files/21 modules 0 new; dashboard 323 files 0 new/168 baseline | `scripts/check_architecture_boundaries.py --strict-modules` |
| PII scan | PASS — 1673 files, 0 findings | `scripts/check_pii.py --all` |
| Doc counts | PASS — backend 687, script 170, OpenAPI 148/180/237 | `scripts/update_doc_counts.py --check` |
| Dashboard unit tests | PASS — 118 files, 903 tests | `cd dashboard; npm run test -- --run` |
| Dashboard typecheck / lint / build | PASS | `npm run typecheck`, `npm run lint`, `npm run build` |
| Android unit tests / debug build | PASS | `cd android; ./gradlew :app:testDebugUnitTest`, then `./gradlew :app:assembleDebug` (no Android code changed; additive API fields ignored) |
| Migration 0053 | PASS on SQLite (upgrade/downgrade/upgrade + guard + legacy row preserved) | `test_migration_0053_round_trip_and_downgrade_guard`; PostgreSQL runtime verification still pending (see below) |

**Backend full suite:** `python -m pytest -q` → `683 passed, 4 skipped, 29 warnings in
939.77s (0:15:39)` (exit 0; the 4 skips are pre-existing).

## Pending / follow-ups (outside T15 acceptance or noted as pending)

- **Playwright e2e** not run (no local dev stack; same T14 pending state, including the stale
  pre-T14 `qa-company-tax-profile.spec.ts`).
- **PostgreSQL migration 0053 runtime** not executed locally (SQLite migration test passed;
  staging/PostgreSQL up/down check and backup first, as with T14 0052).
- **Legacy pre-T15 releases are not backfilled**: historical releases have
  `stock_posted_at NULL` and keep consumption-at-approval behaviour; if operations wants
  historical stock corrected, post audited adjustments/openings (no silent rewrite).
- **Damaged movement overlap (design Q8)** remains out of T15 scope: a `damaged` movement
  recorded for material already issued under a release still deducts at approval; tracked
  as a follow-up.
- **Dashboard inventory-user page access** remains the T14 pending surface: the release/
  reverse server actions and ReleasePanel now mirror the backend `inventory_user`/
  `system_admin` gate, but the quotation detail page still requires `COMMERCIAL_ROLES`
  (reporting_manager/system_admin/accounts) and the backend quotation GET view scope; a
  dedicated release/issue queue page is a separate Q11 UI decision.
- **Reversal of approved damaged/other direct movements** and any general stock-movement
  simplification remain out of scope.
