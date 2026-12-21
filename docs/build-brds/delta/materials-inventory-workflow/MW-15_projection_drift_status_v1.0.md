# MW-15 — Projection drift status and admin-only repair

**Type:** Enhancement · **Severity:** Low · **Platform:** Backend drift-check/repair service + Dashboard admin panel · **Wave:** 4  
**Decisions:** DEC-07 · **Depends on:** MW-11 (audit history for repair trail), MW-03 (projection_status), MW-13 · **Blocks:** —  
**Screen blueprint:** S4 / S12 admin panel (master spec §6) · **Applies:** UX-03, UX-04, UX-07 (definitions master spec §2)  
**Index:** [00_Index_v1.0.md](00_Index_v1.0.md) · **Master spec:** [01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md](../01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md)

## Issue

Split from old MW-11. `inventory_balances` is a projection of ledger movements; drift is only checkable via CLI (`python -m app.cli rebuild-inventory-balances [--material-id …] [--check]`), and responses previously lied with `availability_stale: false`. There is no UI status showing whether projection matches the ledger, no last-check time, and no audited admin repair path. This issue adds a **read-only drift status** and **admin-only, reasoned repair** with audit; it does not create movements or change ledger semantics.

## Platform

Backend: `backend/app/services/inventory.py` (`recompute_balances` 1507, `rebuild-inventory-balances` CLI in `backend/app/cli.py` ~783, `decide_transaction` drift audit `inventory_balance.missing`), new routes `GET /v1/inventory/projection-status` and `POST /v1/inventory/projection-repair` (or service invoked with audit), projections. Dashboard: `/inventory`/`/admin/config` admin panel (S4/S12), `MW-03` `projection_status` field.

## Existing implementation of workflow

- `recompute_balances` rebuilds balances from ledger; CLI `python -m app.cli rebuild-inventory-balances [--material-id …] [--check]` reports drift/repairs; not exposed via API/UI.
- `availability_stale` returned `false` unconditionally in availability schema (`AvailabilityList.stale`, `MaterialWithAvailability.availability_stale`); `MW-03` removes it in favor of honest `projection_status` when this issue ships.
- `decide_transaction` audits `inventory_balance.missing` when a balance row is missing and ledger on_hand non-zero; no periodic drift check.
- No `system_admin` drift UI, last check time, diff preview or audited repair reason.
- Historical repair via CLI is not visible in dashboard/audit history.

## Expected workflow (resolved — DEC-07)

1. **Drift check service/endpoint:** `GET /v1/inventory/projection-status` (`system_admin` only; optional `material_id`/`location_id` filters) compares projected balances (`inventory_balances`: on_hand/proposed/condition buckets) against ledger-derived values (`inventory_transactions` approved/proposed net) for requested scope; returns `{checked_at, in_sync, checked_materials, drift_count, items:[{material_id, material_code, location_id, location_code, balance_on_hand, ledger_on_hand, balance_proposed, ledger_proposed, difference}]}` with pagination/limit if large; read-only, safe, bounded query. If no drift, `in_sync=true`, `drift_count=0`.
2. **Projection status in availability:** when MW-03 ships, `projection_status` = result of last drift check within TTL (e.g. 24h) or `unknown` if none; never false `in_sync` without check; show “Projection last checked <time>” in admin panel, not necessarily every user screen. `availability_stale` removed (MW-03).
3. **Repair (admin-only):** `POST /v1/inventory/projection-repair` (or `/projection-status/{material_id}/repair` etc.) `system_admin` only, JSON body `{material_id?, location_id?, reason (10–500 chars), expected_drift_version?}`; server recomputes balances from ledger for scope in one transaction under row locks, does not modify ledger rows/quantities (projection only), returns before/after diff summary; requires non-blank reason; `expected` precondition prevents repairing unseen/changed drift (`DRIFT_CHANGED` 409 → refresh). Audit `inventory.projection_repaired` with actor, reason, scope, before/after differences, request_id; visible in `/audit` (MW-14) and material history (MW-11). If no drift, `409 NO_DRIFT_DETECTED` (no-op). On success UI states “Projection repaired — ledger unchanged; <N> balances corrected.”
4. **UI (system_admin only):** panel/link from `/inventory` or admin config: status card (**In sync** / **Drift detected: N items** / **Not checked**; last checked time; **Run check** button), drift table with differences, **Repair** action opens confirmation dialog showing scope/reason input 10–500 chars + consequence copy (“Only projected balances are rebuilt from the immutable ledger; ledger movements are not changed. This action is audited.”), button disabled while pending/idempotent; non-admin roles do not see panel/buttons and crafted API returns 403. No repair button when in sync. Repair does not run automatically on check; never auto-heal silently.
5. **Scheduling/ops:** drift check can run on demand and via scheduled job/CLI (existing CLI check remains); no automatic repair. Store last check result/time (small table or cache) to drive `projection_status`; audit check? optional no write for read, but record last-check metadata.
6. **Performance/safety:** bounded scope (default max 200 material-location pairs per page or queue check; full check background job if large); use existing `rebuild-inventory-balances --check` logic; repair only `system_admin` with resolved actor (MW-13). Negative/inconsistent ledger is not “fixed” by repair; it reports and preserves exception.
7. **No duplicate scope:** no movement creation UI here (MW-01/18/19), no global audit viewer/export (MW-14), no history tab (MW-11).

## Missing / deviated items

- No projection-status API/UI, last-check metadata or honest `projection_status`; `availability_stale` always false (handled MW-03/MW-15).
- Repair only via CLI, unaudited in dashboard; no reason, diff preview, precondition or role gate.
- No admin panel/nav link; no scheduled check status/drift table.
- Old MW-11 bundled movement creation; removed from this doc.

## Validation steps

1. As `system_admin`, run check on in-sync dataset → `in_sync=true`, drift_count 0, checked_at set; UI shows In sync/last checked; no repair action.
2. Simulate drift (test fixture/update balance row only, not ledger) → check returns drift item with balance vs ledger difference; `projection_status` stale for affected scope; UI shows drift count/table.
3. As non-admin (`master_data_admin`, inventory_user, field) → no panel; `GET /projection-status` and repair API return 403.
4. Repair as system_admin with blank/short reason → 422; valid reason + confirm → balances rebuilt from ledger in one transaction, ledger rows unchanged, before/after diff returned, audit `inventory.projection_repaired` with reason/diffs; subsequent check in_sync=true; material history/audit event visible (MW-11/14).
5. Concurrency: drift changes between check and repair (`expected` mismatch) → `DRIFT_CHANGED` 409, UI refreshes; no silent repair. Two concurrent repairs serialize; second sees no drift `NO_DRIFT_DETECTED`.
6. No drift repair → 409 `NO_DRIFT_DETECTED`, no audit repair event, no data change.
7. Audit failure/persistence injection → transaction rolls back, no partial balance update.
8. BFF/workload actor resolution (MW-13): system_admin via dashboard can check/repair; service caller without actor denied.
9. Large dataset check bounded/paginated/background without timeout; last check time displayed; no N+1.
10. Accessibility: admin panel keyboard operable, confirmation dialog traps/restores focus, result/diff announced.

## Measurable acceptance & usability test

- System admin can confirm projection health and repair a known drift in ≤3 interactions after opening panel, with clear ledger-unchanged message and audit trail; unauthorised roles never see controls.
- Task usability: 4/5 admin users complete drift check + repair scenario with reason and confirm consequences unaided.
- Automated tests: drift detection diff accuracy, role gates, reason/precondition, rollback, audit, in-sync/no-drift cases.

## Migration / rollout

- Add last-check metadata table/cache + repair endpoint; reuse CLI logic; no ledger migration.
- Deploy Wave 4 after MW-03 (projection_status) and MW-11/14 (audit visibility); run initial check before/after `MW-09`/`MW-12` migrations per master spec §9.
- Document runbook: CLI remains fallback for ops; UI repair audited; no auto-repair scheduler.

## Traceability

DB-16/DB-24; FR-050/065; AUD-18; MP-13; WF-17/WF-18; DEC-07; DEC-05 migration check.
