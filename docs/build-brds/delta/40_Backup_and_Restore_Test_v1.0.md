---
title: "Backup and Restore Test"
subtitle: "Anita Field Service Platform — PostgreSQL PITR, object versions, evidence and timing"
author: "SRE / DBA"
date: "Version 1.0 · 26 November 2026"
subject: "P0-26 local PITR and object-storage restore rehearsal"
keywords: "backup, restore, PITR, WAL, PostgreSQL, object storage, versioning, RPO, RTO"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-40-DR |
| Document version | 1.0 |
| Status | **Implemented — local PITR and object-version drill; managed-cloud restore remains unproven** |
| Date | 26 November 2026 |
| Owner | SRE / DBA |
| Scope | WAL archiving, base backup, point-in-time restore, object version restore, timing and cleanup |
| Harness | `scripts/run_backup_restore_drill.py` |
| Evidence | `docs/build-brds/delta/dr/backup_restore_drill_v1.0.json` |
| Related | Control Book §6.7, Doc 36 (storage), Doc 37 (pipeline), Doc 33 (migration rollback) |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | SRE / DBA | Docker PostgreSQL 16 PITR drill, object version restore and CI evidence check |

---

# 1. Outcome

P0-26 proves the restore procedure on a local Dockerised stack:

```text
PostgreSQL 16 + WAL archive
  baseline -> base backup -> batch A -> recovery target -> batch B -> WAL switch
  restore base backup + archived WAL to target
  -> batch A present, batch B absent, checksum match, promoted
Object storage
  version 1 -> version 2 -> delete -> restore version 1 -> hash match
```

| Measure | Result |
|---|---:|
| PostgreSQL image | `postgres:16-alpine` |
| Base backup time | **1.948 s** |
| Archive wait | **0.153 s** |
| Archive lag / simulated RPO | **0.099 s** |
| Restore to promoted (RTO) | **0.918 s** |
| Baseline rows after restore | 10 |
| Batch A rows after restore | **10** |
| Batch B rows after restore | **0** |
| Batch A checksum match | **Yes** |
| Promote state | `pg_is_in_recovery = false` |
| Object versions restored | **2** (current and previous) |
| Object restore hash match | **Yes** |
| Cleanup | Containers and volumes removed |

**Evidence:** [`backup_restore_drill_v1.0.json`](dr/backup_restore_drill_v1.0.json). The report is validated by `--check-report` in the contract-parity CI job. The drill uses **no client data and no cloud resource**.

---

# 2. Scope and non-goals

| In scope | Not in scope |
|---|---|
| WAL archiving and base backup | Managed RDS automated backup/PITR |
| Point-in-time recovery to an explicit target | Cross-region replica and restore |
| Row counts and checksums | Encryption-at-rest/KMS custody proof |
| Object version restore | S3/MinIO API, object lock or replication |
| RTO/RPO measurement on the local drill | DNS/traffic switch and application-level RTO |
| Cleanup evidence | Backup schedule, retention automation or AWS Backup plan |

The drill is a **procedure rehearsal**. It does not replace the quarterly managed-cloud restore drill required by Control Book §6.7.

---

# 3. PostgreSQL PITR method

| Step | Action |
|---|---|
| 1 | Start PostgreSQL 16 with `wal_level=replica`, `archive_mode=on`, `archive_command='cp %p /archive/%f'` |
| 2 | Create the `drill` table and insert 10 baseline rows |
| 3 | Take a plain-format base backup with `pg_basebackup -Fp -X stream -c fast` |
| 4 | Insert 10 batch A rows; capture `clock_timestamp()` as the recovery target |
| 5 | Wait 0.5 s; insert 5 batch B rows after the target |
| 6 | Call `pg_switch_wal()` and wait until the switch segment is archived |
| 7 | Stop the source; copy the base backup to a fresh data volume |
| 8 | Add `recovery.signal` and `restore_command`, `recovery_target_time`, `recovery_target_action='promote'` |
| 9 | Start the restore instance with `archive_mode=off` and wait for promotion |
| 10 | Compare batch counts and batch A checksums with the source |

Results:

| Field | Value |
|---|---|
| Recovery target | `2026-11-27 07:07:35.798001+00` |
| Last replayed transaction | `2026-11-27 07:07:35.683929+00` |
| Archived switch segment | `000000010000000000000004` |
| Source counts | A=10, B=5, baseline=10 |
| Restored counts | A=10, baseline=10 |
| Batch A checksum (source / restored) | `3c806fc0698bead1e65dd4dfcc58b4cd` / same |
| Promoted | Yes |

The post-target batch B was intentionally **not** recovered, demonstrating that recovery stops at the target rather than replaying the latest WAL.

---

# 4. Object storage restore

The local drill emulates versioned object storage:

1. Write version 1 and copy it to the version store.
2. Overwrite with version 2 and copy it.
3. Delete the current object.
4. Restore version 1 from the version store.
5. Compare SHA-256.

| Field | Value |
|---|---|
| Versions | 2 |
| Deleted | Yes |
| Deleted hash | `5e7015d9d1119b72f60616205c5fadbc0de72653c0b962b730472dc78bfb2794` |
| Restored hash | `7d68a0809fc5c793f036f0b63770b5fb51b7555a508844358a5952fb7be8d09c` |
| Expected version-1 hash | same |
| Match | Yes |

Production uses S3 versioning, cross-region replication and object lock (Doc 36); those controls are **not** exercised by this local version copy.

---

# 5. Evidence and validation

The report contains:

- target time, archived segment, base-backup and archive-wait timings;
- RTO, archive lag/simulated RPO, source/restored counts and checksums;
- promote state and last replayed transaction;
- object version hashes and restore result;
- cleanup status and explicit limitations.

CI checks the committed report with:

```bash
python3 scripts/run_backup_restore_drill.py \
  --check-report docs/build-brds/delta/dr/backup_restore_drill_v1.0.json
```

The drill can be re-run with Docker:

```bash
python3 scripts/run_backup_restore_drill.py \
  --report-json docs/build-brds/delta/dr/backup_restore_drill_v1.0.json
```

---

# 6. Verification evidence

| Check | Result |
|---|---|
| PITR drill | PASSED |
| Batch B after target excluded | PASSED |
| Batch A checksum | PASSED |
| Object version restore | PASSED |
| Cleanup | PASSED |
| Evidence report validation | PASSED |
| Drill tests | 4 passed |
| Harness suite | 60 passed |
| Backend tests | 147 passed |
| PII scan | 608 files / 0 findings |

---

# 7. Control Book mapping

| Tier | Control Book target | Local drill | Status |
|---|---|---|---|
| 1 (IAM/TKT/INV/AUD) | RPO ≤5 min, RTO ≤2 h, cross-region India, PITR | PITR works; archive lag 0.099 s; RTO 0.918 s; local only | **Procedure proven; managed service unproven** |
| 2 (NTF/RPT) | RPO ≤1 h, RTO ≤8 h | Not separately drilled | Managed service work |
| 3 (DOC) | Versioning, cross-region, object lock, RPO 15 min/RTO 4 h | Filesystem version restore only | **Provider restore unproven** |

The local RTO/RPO numbers are **not** production guarantees: they exclude managed-service restore initiation, cross-region copy, DNS/TLS/ingress changes and application warm-up.

---

# 8. Limitations and residual risks

| # | Limitation | Impact | Owner / next step |
|---|---|---|---|
| 1 | Local Docker PostgreSQL, not managed RDS | RDS PITR, cross-region backup and IAM are unproven | SRE; DISC-056 |
| 2 | Filesystem object versions, not S3/MinIO | Object lock, versioning API and replication are unproven | SRE; DISC-056 |
| 3 | No encryption-at-rest/KMS custody test | Encryption and key separation not demonstrated by the drill | Security / SRE |
| 4 | No failure injection or concurrent write load | Peak/partial-failure behaviour untested | P0-26 follow-up |
| 5 | RPO measured as archive lag | Lost-transaction window not directly measured | P0-26 follow-up |
| 6 | Application not started against the restored schema | Application-level restore and contract checks not covered | P0-27 |
| 7 | No backup schedule/retention/AWS Backup plan | Automation and retention are configuration-only | P0-24/P0-27 |
| 8 | DNS/traffic switch excluded | Full service RTO is higher than the local drill | P0-27 |

---

# 9. Next actions

| # | Action | Owner | Target |
|---|---|---|---|
| 1 | Run the same drill against staging RDS and S3 | SRE / DBA | Environment activation |
| 2 | Configure AWS Backup/PITR, cross-region copy and object-lock retention | SRE | P0-24 |
| 3 | Add backup failure and restore-duration alerts | SRE | P0-25 |
| 4 | Write the tiered DR runbook and escalation | SRE / Security | P0-27 |
| 5 | Add a scheduled quarterly restore drill with signed evidence | SRE / DBA | Operations |
| 6 | Include the evidence in the Gate 0 pack | PO / QA | P0-28 |

**Status:** P0-26 is complete as a local PITR and object-version rehearsal. The managed-cloud restore, encryption and cross-region claims remain open until the client environment exists.
