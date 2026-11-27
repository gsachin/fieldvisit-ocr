---
title: "Import Dry-Run Report"
subtitle: "Anita Field Service Platform — production-like master-data validation, reconciliation, timing and rollback"
author: "Data / Backend"
date: "Version 1.0 · 26 November 2026"
subject: "P0-22 dry-run evidence for centres, models, equipment, materials, prices and opening stock"
keywords: "import dry run, reconciliation, error report, timing, rollback, master data"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-35-DRYRUN |
| Document version | 1.0 |
| Status | **Implemented — synthetic production-like dry run; real client extract and product import path remain Gate 0 inputs** |
| Date | 26 November 2026 |
| Owner | Data / Backend |
| Scope | Validation, error report, reconciliation, timing and rollback for the P0-21 template pack |
| Harness | `scripts/run_import_dry_run.py` |
| Artifacts | `docs/build-brds/delta/import/dry-run/` |
| Related | Doc 34, Doc 33, Control Book §4.5, Phase 0 plan P0-22, Gate 0 criterion 6 |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | Data / Backend | Production-like defect-injected and clean dry runs; reconciliation, timing and rollback evidence |

---

# 1. Outcome

P0-22 proves the master-data import controls at production-like volume:

```text
synthetic extract -> validator -> 205 intentional row rejects -> error report
                  -> accepted + rejected = input -> 0 unexplained rows
                  -> staging batch + SHA-256 manifest -> rollback removed
clean extract     -> 18,050 accepted, 0 errors -> 0% rejection
```

| Measure | Defect-injected run | Clean run |
|---|---:|---:|
| Input rows | **18,050** | **18,050** |
| Accepted | 17,845 | **18,050** |
| Rejected rows | 205 | **0** |
| Error records | 210 | **0** |
| Warnings | 0 | 0 |
| Unexplained rows | **0** | **0** |
| Validation time | 2.264 s | 2.247 s |
| Throughput | 7,974 rows/s | 8,032 rows/s |
| Max RSS | 45.1 MB | 44.7 MB |
| Staging / rollback | 0.003 s / 0.001 s | 0.003 s / 0.001 s |
| Staging removed | **Yes** | **Yes** |

**Reconciliation:** every dataset satisfies `accepted + rejected = input`; the injected reject count matches the measured reject count exactly. The defect run intentionally rejects **1.14%** of rows to exercise the error path; the clean run rejects **0%**. The Gate 0 reconciliation criterion is about unexplained divergence, which is **0.00%** (target ≤0.5%).

---

# 2. Scope and non-goals

| In scope | Not in scope |
|---|---|
| Six-dataset production-like validation | A database import or product endpoint |
| Row-level error report and category breakdown | Real client data or legal sign-off |
| Accepted/rejected reconciliation | Building MST-08/AUD-05 import batches and rows |
| Validation timing and memory | Load testing the full API or database |
| Staging artifact and rollback rehearsal | Committing opening stock (INV-06) |
| Clean-run proof | Signing D-02 or D-05 |

The dataset is **synthetic by necessity**: no client extract is available in the repository. Values are generated deterministically; only the approved test identities appear. The real client extract remains required before Gate 0 sign-off.

---

# 3. Dataset profile

| Dataset | Input rows | Accepted | Rejected | Errors | Rejection % |
|---|---:|---:|---:|---:|---:|
| Models | 50 | 50 | 0 | 0 | 0.00% |
| Centres | 3,000 | 2,945 | 55 | 55 | 1.83% |
| Equipment | 6,000 | 5,945 | 55 | 55 | 0.92% |
| Materials | 1,500 | 1,475 | 25 | 25 | 1.67% |
| Prices | 3,000 | 2,965 | 35 | 40 | 1.17% |
| Opening stock | 4,500 | 4,465 | 35 | 35 | 0.78% |
| **Total** | **18,050** | **17,845** | **205** | **210** | **1.14%** |

Every file is below the Control Book 10,000-row limit. The largest is equipment at 6,000 rows.

## 3.1 Injected defects

| Dataset | Defect | Rows |
|---|---|---:|
| Centres | Invalid 6-digit PIN | 30 |
| Centres | Missing centre name | 15 |
| Centres | Duplicate `centre_code` | 10 |
| Equipment | Unknown `centre_code` reference | 30 |
| Equipment | `warranty_until` before `install_date` | 15 |
| Equipment | Missing both model code and model text | 10 |
| Materials | Missing name | 15 |
| Materials | Missing unit | 10 |
| Prices | Invalid GST rate | 15 |
| Prices | Duplicate `material_code` + `effective_from` | 10 |
| Prices | `effective_to` before `effective_from` | 10 |
| Opening stock | Unit differs from material unit | 15 |
| Opening stock | Zero quantity | 10 |
| Opening stock | Duplicate `opening_batch` | 10 |
| **Total rejected rows** | | **205** |

Five price rows have two errors: the date-order change also creates a duplicate combination with the material's other price row. That explains **210 error records across 205 rejected rows**.

The generator adjusts equipment references when a centre code is duplicated so the only reference errors are the 30 intentional unknown-centre rows. This prevents false cascades from corrupting the error report.

---

# 4. Error report

| Category | Errors | Share |
|---|---:|---:|
| Required value missing | 40 | 19.0% |
| Format (pattern, decimal, zero quantity) | 40 | 19.0% |
| Enum | 15 | 7.1% |
| Date order/invalid date | 25 | 11.9% |
| Duplicate | 35 | 16.7% |
| Broken reference | 30 | 14.3% |
| Cross-field (unit match, at-least-one identifier) | 25 | 11.9% |
| Header/global | 0 | 0.0% |
| Other | 0 | 0.0% |
| **Total** | **210** | **100%** |

The detailed report is [`error_report_v1.0.csv`](import/dry-run/error_report_v1.0.csv) with `dataset, file, row, column, category, message`. It contains row numbers and synthetic keys only, so a reviewer can correct a row without exposing client data in a terminal or ticket.

---

# 5. Reconciliation

| Check | Result |
|---|---|
| Header checks | 6/6 files exact |
| `accepted + rejected = input` | 6/6 datasets |
| Injected vs measured rejects | Exact match for all six datasets |
| Cross-file references | All expected; 30 intentional unknown-centre errors |
| Unique keys/combinations | Enforced; duplicates were injected and reported |
| Warnings | 0 duplicate equipment serials in the clean corpus |
| Unexplained row divergence | **0.00%** (Gate 0 target ≤0.5%) |
| Clean-run rejection | **0.00%** |

Expected rejects by dataset: centres 55, equipment 55, materials 25, prices 35, opening stock 35, models 0. The harness fails its `--check` when any dataset's rejected count differs from the injected plan or when the row counts do not add up.

---

# 6. Timing and resource use

| Stage | Defect run | Clean run |
|---|---:|---:|
| Validation | 2.264 s | 2.247 s |
| Staging (6 files + manifest) | 0.003 s | 0.003 s |
| Rollback (remove staging) | 0.001 s | 0.001 s |
| Total harness wall time | 2.271 s | 2.254 s |
| Throughput | 7,974 rows/s | 8,032 rows/s |
| Max RSS | 45.1 MB | 44.7 MB |

Measured on the local development machine with the CSV validator and no database. This is a rule and volume check, not a capacity benchmark; API and database timing belongs to MST-08 and P0-25.

---

# 7. Rollback evidence

| Evidence | Defect run | Clean run |
|---|---|---|
| Batch ID | `production-like-defects-20261127T041319Z` | `production-like-clean-20261127T041321Z` |
| Staged files | 6 | 6 |
| Staged rows | 18,050 | 18,050 |
| Batch manifest | SHA-256, sizes, counts | SHA-256, sizes, counts |
| Rollback action | Removed staging directory | Removed staging directory |
| Removal verified | Yes | Yes |
| Duration | 0.001 s | 0.001 s |
| Database writes | None | None |

The staging directory is disposable: the harness copies the six input files, writes `batch_manifest.json` with file hashes and counts, then removes the directory. This proves the batch artifact can be discarded, but it does **not** prove transactional rollback of product tables because MST-08/AUD-05 is not built.

---

# 8. Limitations and residual risks

| # | Limitation | Impact | Owner / next step |
|---|---|---|---|
| 1 | Synthetic values, not the real client extract | Real-data quirks and completeness are unproven | Data / client; DISC-048 |
| 2 | No `/v1/imports` endpoint or `import_batches`/`import_rows` tables | Product commit, audit log and transactional rollback are unexercised | MST-08/AUD-05 |
| 3 | Opening stock cannot be committed | Validation-only until INV-06 signed adjustment/opening batch | INV-06; DISC-047 |
| 4 | D-02/D-05 unresolved | CRM IDs and commercial fields cannot be accepted as real | Client decisions |
| 5 | Single local run | No multi-worker or database contention evidence | P0-24/P0-25 |
| 6 | Error corpus is deliberately defective | 1.14% rejection is a test signal, not a production quality forecast | Clean run is the quality baseline |

**Gate 0 position:** the dry-run report, 0% unexplained reconciliation and rollback rehearsal are evidence for Gate 0 criterion 6. The real client extract and the product import path remain open inputs before the gate closes.

---

# 9. Verification evidence

| Check | Result |
|---|---|
| Dry-run harness tests | 5 passed |
| Harness suite | 35 passed |
| Template validator | 6 datasets / 14 sample rows / 0 errors |
| Ownership checker | 22/22 tables owned |
| Backend tests | 138 passed |
| PII scan | 514 files / 0 findings |
| Artifacts | defect JSON, clean JSON, 210-row error CSV |

---

# 10. Next actions

| # | Action | Owner | Target |
|---|---|---|---|
| 1 | Obtain the real client extract and rerun both profiles | Data / client | Before Gate 0 |
| 2 | Build MST-08 import batches, dry-run report and audited commit | Backend | R1.2 |
| 3 | Add the signed opening batch under INV-06 | Backend / Stores | R1.2 |
| 4 | Add the dry-run report to the Gate 0 evidence pack | PO / QA | P0-28 |
| 5 | Re-run against PostgreSQL and the product endpoint when available | Data / Backend | MST-08 |

**Status:** P0-22 is complete as a production-like synthetic dry run. It does not import real data, does not prove the product commit path and does not replace the client extract required for Gate 0.
