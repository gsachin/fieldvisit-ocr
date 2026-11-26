---
title: "Backlog Import and Sprint 0 Baseline"
subtitle: "Anita Field Service Platform — import-ready backlog and Phase 0 sprint baseline"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Issue-tracker import, field mapping, validation and Sprint 0 scope"
keywords: "backlog import, CSV, Jira, Linear, sprint 0, Phase 0, field service"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-15-IMP |
| Document version | 1.0 |
| Status | **Import-ready — no tracker connected yet** |
| Date | 26 November 2026 |
| Source | Delivery Backlog v1.0, Estimate Review v1.0, Phase 0 Plan v1.0 |
| Owner | Delivery Lead / Product Owner |
| Artifacts | `import/backlog_import_v1.0.csv`, `import/phase0_import_v1.0.csv` |
| Related | [Delivery Backlog](10_Delivery_Backlog_v1.0.md), [Estimate Review](14_Estimate_Review_v1.0.md), [Phase 0 Plan](11_Phase_0_Plan_and_Estimates_v1.0.md), [WIP Tracker](07_Delivery_WIP_Tracker_v1.0.md) |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | Business Analysis / Product Owner | Backlog and Phase 0 CSV import, field mapping, validation and Sprint 0 baseline |

---

# 1. Purpose and artifacts

The 149 delivery items and the 30 Phase 0 tasks are now import-ready. The CSV files are the bridge between the reviewed documents and the issue tracker; they do not replace the backlog as the source of truth.

| Artifact | Rows | Content | SHA-256 |
|---|---:|---|---|
| `import/backlog_import_v1.0.csv` | 149 | Delivery items with release, module, owner, size, baseline/reviewed days, gate, status, blocker | `206c2c52d31fcca4801e3e391315096e5b2a31ccec48c6174f8db6488ae5e3df` |
| `import/phase0_import_v1.0.csv` | 30 | Phase 0 tasks with owner, days, dependency, week, status, Gate 0 | `dec1467a0231eae86aee43e5936b1eb80319ec8fcb43886af995197276d7b195` |

**Validated totals:** 149 delivery rows and **638 reviewed development days**; 30 Phase 0 rows and **160 person-days**. No customer data, credential or unredacted evidence is in either file.

---

# 2. Backlog CSV field mapping

| Column | Meaning | Source / rule |
|---|---|---|
| `External ID` | Stable ID from the delta LLD | DB-01…, IAM-01…, AND-01…, WEB-01… |
| `Issue Type` | `Story` for build work, `Task` for retained/decision | Derived from release |
| `Summary` | Short item title | Doc 10 §4 |
| `Description` | Source and acceptance reference | Generated; no PII |
| `Current State` | I/P/W/M/D | Doc 10 §4; frozen review state |
| `Release` | Retained / R1.1 / R1.2 / R2 / R3 / Decision | Doc 10 §4 |
| `Module` | Service, dashboard route or Android module | Doc 10 §4 |
| `Owner` | Role owner | Doc 10 §4 |
| `Size` | S/M/L/XL or — | Doc 10 §4 |
| `Baseline Days` | Original T-shirt estimate | 2/4/8/14; 0 for retained |
| `Reviewed Days` | Estimate after Doc 14 | 16 items adjusted; otherwise baseline |
| `Delta Days` | Reviewed − baseline | +40 total |
| `Gate/Test` | Acceptance/gate evidence | Doc 10 §4 |
| `Execution Status` | Retained / Todo / Blocked | Doc 10 §4 |
| `Blocker` | Decision or production decision blocking start | Parsed from status, e.g. `D-02, D-05` |
| `Priority` | P0 R1.1, P1 R1.2, P2 R2, P3 R3, Decision, Regression | Derived from release |
| `Labels` | Surface, release, status, module | Generated |
| `Source` | LLD path | Surface-specific delta LLD |

## 2.1 Phase 0 CSV field mapping

| Column | Meaning |
|---|---|
| `External ID` | P0-01…P0-30 |
| `Issue Type` | Story |
| `Summary` | Phase 0 task |
| `Owner` | Role owner |
| `Days` | Person-day estimate |
| `Depends On` | Predecessor task |
| `Sprint` | Phase0-W1…W4 |
| `Status` | Todo |
| `Gate` | Gate 0 |
| `Source` | Phase 0 Plan |

---

# 3. Import procedure

The tracker is not connected in this environment. These steps apply to Jira, Linear or GitHub Projects; map columns to the tool's import schema.

1. **Create the project** with key `ANITA` and issue types `Story`, `Task`, `Epic`, `Bug`.
2. **Create epics:** `Phase 0`, `R1.1 — Process parity`, `R1.2 — Inventory and commercial`, `R2 — Assurance and administration`, `R3 — Catalogue (optional)`, `Decision items`.
3. **Import the backlog CSV.** Map `External ID` to a unique text field; keep the ID in the issue summary or a dedicated field. Do not let the tracker generate an ID that replaces the LLD ID.
4. **Import the Phase 0 CSV.** Map `Sprint` to the Phase 0 weeks; set status `Todo`.
5. **Do not schedule blocked items.** A blocked issue stays in the backlog with its blocker label and is excluded from sprint filters.
6. **Create filters:**
   - `Release = R1.1 AND Execution Status != Blocked`
   - `Blocker is not empty`
   - `Release = R1.1 AND Gate = Gate A`
   - `Sprint = Phase0-W1`
7. **Verify counts** against the validation checklist in §4.
8. **Freeze the import:** record the import date, project URL, row counts and any mapping changes in the WIP tracker.

**Do not hand-edit the CSV.** If a line item changes, update Doc 10/14 first, then regenerate and re-import the affected row.

---

# 4. Validation checklist

| Check | Expected |
|---|---|
| Backlog rows | 149 |
| Unique External IDs | 149 |
| Current-state counts | 28 I / 52 P / 11 W / 54 M / 4 D |
| Execution counts | 28 Retained / 58 Todo / 63 Blocked |
| Release counts | 28 Retained / 52 R1.1 / 25 R1.2 / 24 R2 / 16 R3 / 4 Decision |
| Baseline days | 598 |
| Reviewed days | 638 |
| Phase 0 rows | 30 |
| Phase 0 days | 160 |
| Phase 0 weekly load | W1 38, W2 41, W3 40, W4 41 |
| PII/secrets in CSV | None |
| Formula injection | None; text fields quoted |
| Encoding | UTF-8 |

---

# 5. Sprint 0 baseline

**Sprint 0 = Phase 0.** It is a four-week foundation, not a feature sprint: 8 FTE, 160 person-days, 30 tasks, Gate 0.

| Week | Tasks | Person-days | Focus |
|---|---:|---:|---|
| W1 | 7 | 38 | ADR sign-off, API/event drafts, service boundary, threat model, IaC start, RACI/risk, pilot plan |
| W2 | 7 | 41 | Event catalogue, CI boundaries, contract tests, Android scaffold, dashboard boundaries, DPIA, SoR matrix |
| W3 | 7 | 40 | Observability, Android session/offline, dashboard session/tests, AV/CDR, secrets, PII scan |
| W4 | 9 | 41 | Verification design, import/dry run, CI/CD, SLOs, backup/restore, runbooks, Gate 0 review |
| **Total** | **30** | **160** | **Gate 0** |

## 5.1 Sprint 0 scope rule

- All 30 Phase 0 tasks are in scope.
- No ticket, completion, quotation, inventory or dashboard feature is in scope.
- The sprint is done when Gate 0 passes, not when tasks are closed.
- A task that starts building a feature is removed from Sprint 0 and returned to its release.

## 5.2 Sprint 0 start conditions

- A named squad is assigned (Architect, 2 backend, 1 Android, 1 frontend, SRE, QA, security, BA/PO).
- ADR and D-01/D-02/D-04/D-07 decision owners are available.
- The production-like data extract is requested.
- The project/issue tracker is live with both CSVs imported.

---

# 6. Release cadence (indicative)

Capacity is 8 FTE × 10 working days = **80 person-days per two-week sprint**. The funded P50 estimates include programming overhead, so the sprint counts are indicative, not commitments.

| Release | Funded P50 | Indicative sprints | Gate |
|---|---:|---:|---|
| Phase 0 | 160 | 2 (4 weeks) | Gate 0 |
| R1.1 | 414 | 5–6 | Gate A |
| R1.2 | 209 | 3 | Gate B |
| R2 | 178 | 2–3 | Gate C |
| R3 (optional) | 79 | 1–2 | Gate D |
| Decision (optional) | 85 | 1–2 | Decision |

Decision lag, UAT and stabilization are additional. Re-baseline after Gate 0 and at each release gate.

---

# 7. Change control

1. Doc 10 is the line-item source of truth; Doc 14 is the funding estimate; the tracker is a mirror.
2. A new item enters BRD v2.2/build BRD first, then Doc 10, then the CSV.
3. A discovered item gets a `DISC-###` ID in Doc 07. It does not silently become a new CSV row.
4. A blocked item moves to `Todo` only when the signed decision is recorded.
5. A line item is `Done` only with gate/test evidence; “merged” is not done.
6. Re-export the CSV after any change and record the new checksum.

---

# 8. WIP update

| Task | Status | Evidence |
|---|---|---|
| W3-05 Import backlog into issue tracker | **Done** | `backlog_import_v1.0.csv`, `phase0_import_v1.0.csv`; import procedure §3 |
| W3-06 Baseline sprint 0 scope | **Done** | Sprint 0 = Phase 0; 30 tasks / 160 days; §5 |

W3 is complete. The next internal task is **W4-04 Phase 0 kickoff**; W4-05 needs client SMEs and the UAT calendar, and W1-03B remains with client counsel.
