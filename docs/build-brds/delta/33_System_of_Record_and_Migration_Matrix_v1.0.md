---
title: "System-of-Record and Migration Matrix"
subtitle: "Anita Field Service Platform — table ownership, extraction phases, rollback and migration evidence"
author: "Architect / Data lead"
date: "Version 1.0 · 26 November 2026"
subject: "P0-20 ownership and migration baseline for the Phase 0 monolith"
keywords: "system of record, table ownership, migration, rollback, PostgreSQL, service extraction"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-33-SOR |
| Document version | 1.0 |
| Status | **Implemented — ownership manifest, checker and migration rehearsal active** |
| Date | 26 November 2026 |
| Owner | Architect / Data lead |
| Scope | All current tables, planned tables, extraction phases, migration steps and rollback policy |
| Manifest | `architecture/table_ownership.json` |
| Checker | `scripts/check_table_ownership.py` |
| Related | Control Book §6.2, ADR-007, ADR-010, [Phase 0 Contract Baseline](17_Phase0_Contract_and_Boundary_Baseline_v1.0.md), [Secrets Design](31_Secrets_and_KMS_Design_v1.0.md), [Verification Controls](32_Verification_Code_Control_Design_v1.0.md) |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | Architect / Data lead | 22-table ownership matrix, 13 planned tables, extraction/rollback phases and rehearsal evidence |

---

# 1. Outcome

P0-20 makes data ownership explicit before any service is extracted:

```text
architecture/table_ownership.json -> reviewed table -> one owning service
                                  -> steward, class, retention, write path
CI -> scripts/check_table_ownership.py -> every model table is claimed exactly once
Alembic -> upgrade 0001 -> 0002 -> head -> downgrade base -> upgrade head -> no drift
```

| Result | Value |
|---|---:|
| Current tables | **22** |
| Tables with one owner | **22** |
| Services with domain tables | 9 (IAM, DOC, NTF, AUD, SUB, MST, TKT, INV, CMP) |
| Services with no current tables | 3 (GW no domain data; COM and RPT have planned tables) |
| Planned tables | **13** |
| Derived data sets | 1 (`inventory_balances`) |
| Ownership checker tests | 5 |

**Verification:** `python3 scripts/check_table_ownership.py` reports **22 tables, 22 owned, 0 unowned — PASSED**. A fresh SQLite database upgrades through `0001` and `0002` to **22 tables**, downgrades to base, upgrades again, and `alembic check` reports **no new upgrade operations**.

---

# 2. Scope and non-goals

| In scope | Not in scope |
|---|---|
| One owning service per current table | Physically separating databases or schemas now |
| Business steward, classification, retention and write path | Legal sign-off of retention periods |
| Planned tables for future services | Building quotation, report or catalogue features |
| Migration steps and rollback for the current Alembic history | Production data migration or the P0-22 import dry run |
| Machine-readable enforcement in CI | Database role/grant provisioning (P0-23) |
| Extraction-phase SoR and rollback rules | Service extraction code |

The ownership is **logical during Phase 0**: the monolith remains one database. Physical separation, credentials and grants follow the extraction phase and P0-23 infrastructure work.

---

# 3. Ownership model

| Role | Meaning | Current holder |
|---|---|---|
| **System of record (SoR)** | The only service allowed to write the table and the authority for its current values | Named service in the manifest |
| **Business steward** | Owns the meaning, quality and retention of the data | Named business role |
| **DDL owner** | Runs migrations and grants; never the runtime application role | Platform / DBA (P0-23) |
| **Runtime writer** | Application role with DML only on its own schema | Owning service |
| **Reader** | Reads through the service API, an event or the RPT projection; never a cross-service join | Consumers |

Rules:

1. **One writer.** A table has exactly one owning service and one write path. `write_path` must equal the owning service in the manifest.
2. **No dual writes.** During extraction the monolith remains SoR until the flag flip; CDC is one-way until rollback is required.
3. **No cross-service joins.** A consumer uses an API or an event, not another service's table.
4. **No shared tables.** Reference data is read via API or cached with TTL and invalidation.
5. **Data stays classified.** Every table has a class and retention rule; restricted data is encrypted and scope-limited.
6. **Migrations have an owner.** Each schema change names the service, the migration ID, the rollback type and the rehearsal evidence.

---

# 4. Current table ownership matrix

| Table | SoR | Steward | Class | Retention | Notes |
|---|---|---|---|---|---|
| `addresses` | MST | Master-data admin | Confidential | Life of centre + 8 years | Centre address master |
| `centres` | MST | Master-data admin | Confidential | Life of centre + 8 years | Centre CRM ID and status |
| `centre_change_requests` | MST | Master-data admin | Confidential | 8 years | Centre approval workflow |
| `models` | MST | Master-data admin | Public | Life of product | Public only when published |
| `equipment` | MST | Master-data admin | Confidential | Life of equipment + 8 years | Equipment CRM ID and serial |
| `submissions` | SUB | Service operations | Confidential | Linked ticket life + 8 years | OCR text may contain PII |
| `tickets` | TKT | Service operations | Confidential | 8 years | Primary operational record |
| `ticket_events` | TKT | Service operations | Internal | 8 years | Append-only timeline |
| `service_types` | TKT | Service operations | Internal | 8 years | Historical type snapshot on ticket |
| `approval_rules` | TKT | Service operations | Internal | 8 years | Rule configuration |
| `materials` | INV | Inventory controller | Internal | Life of material | Part master |
| `inventory_transactions` | INV | Inventory controller | Confidential | 8 years | Append-only ledger |
| `attachments` | DOC | Service operations / Security | Restricted | 7 years | Metadata; bytes in object storage |
| `verification_codes` | CMP | Service operations / Security | Restricted | 90 days after expiry/verification | HMAC hash and key ID only |
| `notifications_outbox` | NTF | Platform / notifications | Confidential | 90 days | Phone and payload are PII |
| `audit_log` | AUD | Security / audit | Restricted | 8 years | Append-only; no delete API |
| `idempotency_keys` | AUD | Platform | Confidential | 72 hours | Replay store; actor + operation scope |
| `users` | IAM | IAM admin | Confidential | Life of account + 8 years | Phone, name, password hash |
| `roles` | IAM | IAM admin | Internal | Life of platform | Role reference data |
| `user_roles` | IAM | IAM admin | Internal | Life of user | Audited assignment |
| `teams` | IAM | IAM admin | Internal | Life of platform | Team definitions |
| `team_members` | IAM | IAM admin | Internal | Life of team | Membership |

**Ownership counts:** IAM 5, MST 5, TKT 4, AUD 2, INV 2, DOC 1, SUB 1, NTF 1, CMP 1. COM, RPT and GW have no current tables.

## 4.1 Planned tables

| Service | Planned tables | Release |
|---|---|---:|
| COM | `quotations`, `quotation_lines`, `purchase_orders`, `po_lines`, `delivery_events` | R1.2 |
| CMP | `service_reports` | R1.1 |
| NTF | `notification_templates`, `delivery_receipts` | R1.1 |
| INV | `inventory_holds` | R1.2 |
| AUD | `import_batches` | R2 |
| RPT | `report_jobs`, `export_jobs`, `catalogue_sync_events` | R2/R3 |

A planned table cannot silently become real: the checker fails if a planned name collides with an existing model table, and it fails if a model table appears without a manifest entry.

## 4.2 Derived data

`inventory_balances` is **not** a table. Available, held and projected quantities are computed from `inventory_transactions` plus `inventory_holds`. If scale requires a materialised balance, it is a projection owned by INV, rebuilt from the ledger and never dual-written.

---

# 5. Service extraction and SoR phases

| Phase | Services extracted | Tables moving to the new SoR | Monolith mode | Rollback |
|---:|---|---|---|---|
| 0 | None | None | All 22 tables | N/A |
| 1 | IAM, DOC, NTF, AUD | `users`, `roles`, `user_roles`, `teams`, `team_members`; `attachments`; `notifications_outbox`; `audit_log`, `idempotency_keys` | Remaining tables stay; calls go to new services | Feature flag back to monolith; no dual write |
| 2 | SUB, MST | `submissions`; `centres`, `addresses`, `models`, `equipment`, `centre_change_requests` | Remaining tables stay | Reverse CDC tested; otherwise rollback forbidden |
| 3 | TKT, INV | `tickets`, `ticket_events`, `service_types`, `approval_rules`; `materials`, `inventory_transactions` | COM/CMP/RPT remain | Reverse CDC or write-freeze window |
| 4 | COM, CMP | Commercial tables; `verification_codes`, `service_reports` | RPT remains | Reverse CDC |
| 5 | RPT | Reports and catalogue projections | None | Read-only projection rebuild |

**Extraction gate:** parity ≤0.1% row divergence for seven consecutive days, reconciled by primary key and checksum, before the SoR flag flips. Once the service is SoR, rollback requires a tested reverse-CDC path; otherwise the change is forward-only.

**Deployment is not ownership.** SUB, COM and RPT own their data from first use even while their code runs inside the monolith (ADR-010).

---

# 6. Migration matrix and rollback

## 6.1 Current Alembic history

| Step | Type | Before | After | Downgrade | Data impact | Status |
|---|---|---|---|---|---|---|
| `0001` initial schema | Create | Empty database | 22 tables + `alembic_version` | `downgrade base` drops all tables | Full loss; only for empty/dev databases | **Rehearsed** |
| `0002` verification HMAC key ID | Expand | `verification_codes` without key ID | `hmac_key_id` nullable → backfilled → NOT NULL | Drop `hmac_key_id` | Active codes lose their key binding; reissue required; safe only within the 15-minute TTL or with restore | **Rehearsed** |

Rehearsal evidence on a fresh SQLite database:

```text
alembic upgrade head      -> 22 tables (0001 + 0002)
alembic downgrade base    -> only alembic_version remains
alembic upgrade head      -> 22 tables
alembic check             -> "No new upgrade operations detected."
```

Production policy:

- `0001` is **initial-only**. Once data exists, restore from backup rather than downgrading.
- `0002` is **forward-only after any code is issued**. Its downgrade is acceptable only within the TTL window or on a disposable environment.
- Every future migration uses expand/contract and names its rollback type below.

## 6.2 Future migration template

| Phase | Change | Rollback type allowed |
|---|---|---|
| Expand | Add nullable column/table/index | Reversible before data is written |
| Backfill | Populate in batches, idempotent | Reversible until consumers depend on it |
| Dual read/write | Only with an explicit cutover flag and parity check | Reversible with reverse CDC |
| Switch | Flip SoR flag or read path | Reverse CDC or forward-only with restore |
| Contract | Remove old column/table | Forward-only; never in the same release as switch |

Each migration record must include: migration ID, service, owner, expand/backfill/switch/contract step, row-count and checksum evidence, rehearsal date, rollback rehearsal result, and change-record link. A destructive `contract` step without a tested restore is not approved.

## 6.3 Rollback checklist

1. Confirm the service is not yet SoR, or a reverse-CDC path exists.
2. Freeze writes or drain the queue.
3. Capture row counts and checksums for every affected table.
4. Apply the downgrade or restore to a staging copy and verify the application.
5. Rehearse on production-like data (P0-22) and record the duration.
6. Flip back, replay or reconcile, verify parity and audit the change.
7. If any step fails, roll forward; do not improvise a data merge.

---

# 7. Ownership enforcement

## 7.1 Manifest

`architecture/table_ownership.json` is the reviewed source of truth. Each table entry declares:

- `table` — exact `__tablename__`;
- `service` — one of the 12 deployables;
- `steward` — business role;
- `classification` — Public, Internal, Confidential or Restricted;
- `retention` — from Control Book §4.3;
- `write_path` — must equal the owning service;
- `notes` — ownership edge cases.

## 7.2 Checker

`scripts/check_table_ownership.py` parses `__tablename__` assignments with AST, so it needs no database or backend dependencies. It fails when:

- a model table has no manifest entry;
- a manifest table is not in the models;
- a table is claimed twice;
- the service is unknown;
- the write path differs from the owner;
- the classification is missing or invalid;
- a planned table collides with an existing table;
- a service has no tables and has not declared `no_domain_data`.

It runs locally and in the contract-parity CI job. The five checker tests cover the current repository manifest, missing and unknown tables, planned-table collision and the no-domain-data rule.

---

# 8. Findings and decisions

| ID | Finding | Decision | Status |
|---|---|---|---|
| DISC-043 | `tickets.feedback_rating` and `feedback_text` are CMP business data in the TKT table. | TKT remains table SoR in the monolith; CMP defines the write contract before extraction. | Captured |
| DISC-044 | The Control Book names `inventory_balances`, but no table exists. | The ledger is the SoR; balances are derived, never dual-written. | Closed |
| DISC-045 | Migration `0002` downgrade drops key IDs and breaks active codes. | Treat `0002` as forward-only after any issue; restore or reissue instead. | Captured |
| DISC-046 | `notifications_outbox` is written directly by several domains, while NTF is the target owner. | Before NTF extraction, choose a notification API/inbox or per-producer outbox; no direct cross-service writes. | Captured |

Additional decisions:

- `attachments` keeps metadata in DOC and bytes in object storage; retention applies to both.
- `audit_log` is append-only and has no delete API; all services write through the AUD contract after extraction.
- `idempotency_keys` is a shared replay store owned by AUD; keys are scoped by actor and operation, never by a cross-service join.
- Cross-service foreign keys remain IDs only; no service reads another service's table.

---

# 9. Verification evidence

| Check | Result |
|---|---|
| Ownership checker | 22 tables, 22 owned, 0 unowned — PASSED |
| Ownership checker tests | 5 passed |
| Alembic upgrade 0001→0002 | 22 tables |
| Alembic downgrade to base | Only `alembic_version` remains |
| Alembic re-upgrade | 22 tables |
| Alembic drift check | No new upgrade operations |
| Backend tests | 138 passed |
| Harness tests | 25 passed after adding the ownership tests |
| PII scan | 494 files / 0 findings |

---

# 10. Next actions

| # | Action | Owner | Target |
|---|---|---|---|
| 1 | Build master-data templates and import validation against this matrix | Data / BA | P0-21 |
| 2 | Run the import dry run and reconcile row counts/checksums | Data / Backend | P0-22 |
| 3 | Define database roles, grants and per-service credentials | SRE / DBA | P0-23 |
| 4 | Add the ownership check to the release gate evidence | QA / PO | P0-28 |
| 5 | Resolve DISC-043/045/046 before the relevant extraction phase | Architect / Backend | Extraction gate |

**Status:** P0-20 is complete as a Phase 0 ownership and migration baseline. It does not create separate service databases or migrate production data; those follow P0-23 and the extraction phases.
