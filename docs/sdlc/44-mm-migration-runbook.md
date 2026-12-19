# Material Management — Migration Rehearsal Runbook (0025 / 0026)

> **Lens:** Architect + DBA + Ops · **Status:** READY FOR REHEARSAL · **Date:** 2026-12-13
> **Scope:** `0025_material_master_fields` (part-number unique index, material/image fields) and `0026_inventory_condition` (condition column + balance rebuild) on a staging copy before production.
> **Rule:** rehearse on a copy, never first on production. Attach the evidence listed in §6.

## 1. Preflight (before touching the target)

1. Take a database snapshot/backup and record the restore command.
2. Record baseline counts: materials, inventory_transactions, inventory_balances, inventory_holds.
3. Run the read-only checker on the copy:
   ```
   backend/.venv/Scripts/python.exe scripts/mm_migration_check.py --database-url <staging-url> --check
   ```
   - Duplicate part numbers must be **0** before 0025.
   - Balance drift must be **0** before relying on 0026.
   - Active holds with NULL expiry are reported as a warning (see §4).
4. Export the duplicate part-number list (the checker prints the first 20; use SQL for the full list) and remediate on the master data before the rehearsal.

## 2. Migration 0025 — material master fields

1. Run `alembic upgrade 0025` on the copy.
2. Confirm the partial unique index exists:
   ```
   ix_materials_part_number_unique on materials(part_number) WHERE part_number IS NOT NULL
   ```
3. Confirm the new columns exist: `description`, `minimum_level`, `image_storage_key`, `image_mime`, `image_sha256`, `image_updated_at`.
4. If the index creation fails, stop: the duplicate report is the blocker. Do not drop the index to force the migration.

## 3. Migration 0026 — condition + balance rebuild

1. Measure wall-clock time and lock behaviour while running `alembic upgrade 0026` on the copy.
2. Confirm every `inventory_transactions.condition` is `new` or `used`; the checker reports the distribution.
3. Run the projection parity check:
   ```
   backend/.venv/Scripts/python.exe -m app.cli rebuild-inventory-balances --check
   ```
   (or `--database-url`/the configured environment) and confirm zero drift.
4. Re-run:
   ```
   scripts/mm_migration_check.py --database-url <staging-url> --check --strict
   ```
   `--strict` also fails on active NULL-expiry holds, so only use it after the §4 decision/backfill.
5. Reconcile row counts: no balance row may reference a missing material/location; the transaction count must be unchanged.

## 4. Legacy NULL-expiry holds (decision required)

The 30-day default applies to **new** holds. Active holds created before the policy still have `expires_at = NULL`.

- **Option A — backfill:** set `expires_at = created_at + 30 days` for active NULL-expiry holds. Holds older than 30 days are then expired by the existing lazy-expiry path. This can release stock that operations expected to keep reserved.
- **Option B — leave:** keep the existing holds indefinitely and rely on manual release.

The checker reports the count and oldest created_at. A backfill is **not** automatic; the inventory controller must choose A or B and record the decision before `--strict` can pass. If A is chosen, perform it in a reviewed, audited maintenance step and re-run the checker.

## 5. Rollback

1. `alembic downgrade 0025` restores the old sign-based buckets and drops `condition`; verify the checker no longer sees a condition column and the balance drift is zero under the old projection.
2. If the downgrade or restore is unsafe, restore the pre-migration snapshot and record the data-loss window.
3. Re-upgrade only after the cause is fixed and the preflight is clean again.

## 6. Evidence to attach

- Pre/post `mm_migration_check` output (duplicates, condition distribution, drift, legacy holds).
- Baseline and post-migration row counts.
- `alembic current`, `alembic check`, and the 0026 upgrade duration/lock note.
- `rebuild-inventory-balances --check` output (zero drift).
- Rollback result (downgrade + re-upgrade or snapshot restore).
- The §4 hold decision and, if A, the backfill audit.

## 7. Production cutover checklist

- [ ] Duplicate part numbers = 0 and index created.
- [ ] Condition distribution is only new/used; no invalid rows.
- [ ] Balance drift = 0; row counts reconciled.
- [ ] Legacy-hold decision recorded (A or B).
- [ ] Backup/restore rehearsed; rollback tested.
- [ ] UAT-21/22, S3 round trip, Gate 0 and release evidence attached.
- [ ] No open P0 readiness gaps from `43-mm-production-readiness.md`.
