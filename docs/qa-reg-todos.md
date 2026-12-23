# QA regression backlog TODOs

**Status:** Source inventory checked; item-level verification across the 564-item backlog and implementation have not been completed. The separate R1 current-HEAD review is recorded in [qa-reg-todos-WIP-status.md](./qa-reg-todos-WIP-status.md).  
**Source:** [Enriched_QA_Regression_Backlog_v2.docx](./Enriched_QA_Regression_Backlog_v2.docx)  
**Approved release baseline:** [Dashboard BRD v1.0, §9](./build-brds/01_Dashboard_BRD_v1.0.md)  
**PO release clarification:** [Dashboard PO Rectification Addendum v1.0](./build-brds/delta/01_Dashboard_PO_Rectification_Addendum_v1.0.md)  
**Related defect state:** [Defect register, §§6–8](./sdlc/23-defect-register.md)

This is the repository record of the 151 session TODOs. Their full descriptions and prerequisite edges are in the session TODO tracker; keep this file and [qa-reg-todos-WIP-status.md](./qa-reg-todos-WIP-status.md) synchronized when task scope or status changes.

## 1. QA-readiness assessment

**The current TODO plan is capable of supporting QA closure, but it does not yet demonstrate that QA expectations are met.** For the 564-item source backlog, only source indexing has been completed; no source item is considered confirmed against the current application until its Gate 1 evidence is recorded. The separate R1 current-HEAD audit has revalidated AUD-01/02/03/04/07/17; see the WIP tracker for its evidence and remaining blockers.

QA closure requires all of the following:

1. Every source ID has a current-code verdict, evidence, role/scope, root cause or reason it is not reproducible, and a link to its canonical fix, decision, or verification-only task.
2. The source `Acceptance` and `Validation` statements are preserved and tested; draft TRD/LLD text and file references are not treated as verified facts.
3. Duplicate reports map to one implementation with all source IDs retained. Existing fixed defects are not re-filed.
4. Every `[D]` decision is recorded by the Product Owner before dependent implementation. Every `[V]` item is regression-tested without changes unless verification fails.
5. Gate 4 architecture/Product approval precedes production code; PostgreSQL, negative-role, concurrency, error/retry, responsive and accessibility evidence is captured for applicable changes.
6. First-release scope is signed against the approved BRD. The 564-item backlog spans multiple releases and must not be treated as one release commitment.

The group verification tasks require an independent second pass that attempts to falsify each finding. Until that work is complete, this plan is an execution framework—not a claim that the listed failures are live or that the proposed solutions are approved.

## 2. Source inventory verified

The DOCX contains 564 distinct item IDs, with no duplicate IDs. Every item maps to one of the 12 solution groups and contains a draft TRD, draft LLD, Acceptance, Validation and Record field.

| Group | Findings | Source priority counts (P0 / P1 / P2 / P3 / D / V) |
|---|---:|---|
| G01 | 18 | 0 / 4 / 12 / 2 / 0 / 0 |
| G04 | 77 | 8 / 11 / 36 / 6 / 9 / 7 |
| G05 | 69 | 12 / 9 / 25 / 9 / 11 / 3 |
| G06 | 63 | 11 / 21 / 23 / 4 / 3 / 1 |
| G07 | 46 | 1 / 9 / 20 / 3 / 2 / 11 |
| G08 | 57 | 2 / 14 / 28 / 4 / 0 / 9 |
| G09 | 55 | 15 / 20 / 15 / 0 / 2 / 3 |
| G10 | 25 | 7 / 14 / 4 / 0 / 0 / 0 |
| G11 | 38 | 10 / 11 / 6 / 3 / 0 / 8 |
| G12 | 60 | 8 / 22 / 19 / 2 / 8 / 1 |
| G13 | 50 | 0 / 17 / 23 / 4 / 5 / 1 |
| G14 | 6 | 0 / 1 / 2 / 1 / 1 / 1 |
| **Total** | **564** | **74 / 153 / 213 / 38 / 41 / 45** |

P0 provenance is mixed: 48 are marked “QA wrote P0,” 25 “proposed by consolidator, not stated by QA,” and IU-059 is marked High but retained as P0 because another report rated the same defect P0. Re-triage each P0 against reproduced impact and signed release scope; do not infer release-blocking status from the label alone.

## 3. Execution gates

| Gate | Exit evidence |
|---|---|
| 0 — Source index | Complete 564-ID inventory and group/priority/D/V mapping. Done; does not establish live behavior. |
| 1 — Verify | Reproduce each finding at current HEAD; trace UI/action/API/service/data/audit layers; attach exact evidence and a second-pass verdict. |
| 2 — Root cause | Group duplicates by shared cause; map every ID to a canonical solution, decision, V-only result or approved defer. |
| 3 — Architect consultation | Confirm API/role/data/Android/contract impact, dependencies, migration/rollback and test strategy with named accountable roles. |
| 4 — Design approval | Product and architecture sign off the affected workflow and item-to-task crosswalk before production code. |
| 5 — Implementation | Implement only confirmed findings and approved decisions; update directly related contracts/docs/tests. |
| 6 — Validation | Run each source Acceptance/Validation case, role negatives, applicable PostgreSQL tests, responsive/accessibility and regression. Record results per item. |
| 7 — Release | Go/no-go against signed release scope, deployment/rollback evidence and open-risk disposition. |

## 4. First release workstream

The BRD defines R1.1 as DB-01/02/07–13/20/21. R1.2 covers DB-15–19 and DB-27; R2 covers DB-23–26 and DB-29; R3 covers DB-28 and DB-30. The Product Owner must approve the actual item-ID crosswalk and exclusions before release work is committed.

The PO addendum says not to declare R1.1 complete while AUD-01, AUD-02, AUD-07 or AUD-17 idle-timeout gaps remain, and identifies WF-01/02/03/07/17 as release blockers. The current-HEAD review at `55cb443` is recorded in the WIP tracker: AUD-01/02/03 are corrected for the traced paths; AUD-07 and AUD-17 idle expiry remain partial; AUD-04's commercial-to-ticket dead link also remains and needs signed-scope disposition. No fixes are authorized by the audit task; confirmed items must proceed through the applicable decision and design gates.

R1.1 tasks:

| TODO | Accountable role | Deliverable / release evidence |
|---|---|---|
| `r1-current-head-audit` | QA/security reviewer | Revalidate AUD-01/02/03/04/07/17 against current HEAD; check defects §§6–8; independent falsification evidence. |
| `r1-scope-signoff` | Product Owner / Steering | Signed R1.1 item-ID scope, exclusions, decisions, owners, rollout and rollback. |
| `r1-decision-dec02` | Product Owner + Field Operations | Decide full DB-20 evidence or formally approve a scoped deferral and compensating controls. |
| `r1-decision-dec03` | Product Owner | Decide material-master and ticket-read role policy; publish role/page/API matrix. |
| `r1-decision-dec05` | Product Owner + Engineering | Decide assignment authority, reason/history and notification scope; state any push deferral. |
| `r1-design-signoff` | Solution architect + Product Owner | Approved R1.1 design, mapping to G01/G08/G09/G10, contracts, data/audit effects, rollout, rollback and tests. |
| `r1-wf01-read-scope` | Backend security engineer | Enforce end-user relationship scope on in-scope BFF reads; cross-team direct-ID/list tests. |
| `r1-wf02-file-proxies` | Dashboard BFF engineer | Enforce parent-record authorization, actor forwarding and safe cache/content headers on in-scope file proxies. |
| `r1-wf07-reasons` | Backend engineer | Enforce required decision reasons server-side for in-scope reject/return/amend operations; audit the reason. |
| `r1-wf17-session-expiry` | Dashboard identity engineer | Enforce 30-minute idle and 8-hour absolute expiry, aligned token behavior and logout/suspension tests. |
| `r1-ticket-workflows` | Backend ticket engineer | DB-10–13 search/pagination, assignment/reassignment with reason/history, and truthful status/completion/readiness workflow. |
| `r1-service-reports` | Backend service-report engineer | Approved DB-20/21 evidence, version/amendment and authorized download behavior. |
| `r1-uat` | QA lead | BRD R1.1 exit criteria, PO UAT-S1–S5/D1–D2 and DB-07–13/20–21 evidence across roles and negative cases. |
| `r1-deploy-readiness` | Release engineer | Production configuration, migration, monitoring, backup/restore and rollback evidence. |
| `r1-go-no-go` | Product Owner + Release owner | Go only with signed scope, required decisions, Gate 4, UAT, deploy readiness and no open release-blocking risks. |

R1.1 reuses G01/G08/G09/G10 work packages where they are canonical; it must not create duplicate fixes. Completion of R1.2/R2/R3 tasks is not an automatic R1.1 blocker.

## 5. Source-group work breakdown

Each group epic covers the exact source range shown. The `verify` task owns per-item evidence and independent second pass. The `design` task owns the root-cause crosswalk and approved Gate 4 solution. Build tasks are canonical implementation packages; validation closes the mapped item IDs. Role names are accountable roles, not assigned individuals.

| Group / source IDs | Epic and child TODO IDs |
|---|---|
| G01 — MDA-308–325 (18) | `g01-web-shell`; `g01-verify`, `g01-design`, `g01-build-shell`, `g01-build-a11y`, `g01-validate` |
| G04 — IU-012–052, IU-079–097, IR-005–009, MDA-190–201 (77) | `g04-stock-transfers`; `g04-verify`, `g04-decisions`, `g04-design`, `g04-build-integrity`, `g04-build-wizard`, `g04-build-records`, `g04-validate` |
| G05 — IU-053–078, IR-001/002, MDA-149–189 (69) | `g05-supplier-receipts`; `g05-verify`, `g05-decisions`, `g05-p0-policy`, `g05-design`, `g05-build-integrity`, `g05-build-form`, `g05-build-history`, `g05-validate` |
| G06 — IU-098–109, MDA-202–252 (63) | `g06-cycle-counts`; `g06-verify`, `g06-decisions`, `g06-design`, `g06-build-save`, `g06-build-scan`, `g06-build-lifecycle`, `g06-validate` |
| G07 — IU-001–011, IR-003/004, MDA-001–015, MDA-066–072, MDA-138–148 (46) | `g07-inventory-overview`; `g07-verify`, `g07-decisions`, `g07-design`, `g07-build-inventory`, `g07-build-import`, `g07-build-materials`, `g07-validate` |
| G08 — IU-110–120, MDA-253–275, RM-051–062, WA-001–011 (57) | `g08-centres`; `g08-verify`, `g08-decisions`, `g08-design`, `g08-build-workflow`, `g08-build-directory`, `g08-validate` |
| G09 — MDA-073–106, RM-001–021 (55) | `g09-centre-approvals`; `g09-verify`, `g09-decisions`, `g09-design`, `g09-build-postgres`, `g09-build-duplicates`, `g09-build-queue`, `g09-build-correction`, `g09-validate` |
| G10 — MDA-016–027, MDA-292–304 (25) | `g10-equipment-review`; `g10-verify`, `g10-decisions`, `g10-design`, `g10-build-review`, `g10-build-security`, `g10-build-equipment`, `g10-validate` |
| G11 — MDA-028–065 (38) | `g11-catalogue-types`; `g11-verify`, `g11-design`, `g11-build-models`, `g11-build-service-types`, `g11-validate` |
| G12 — MDA-107–137, RM-022–050 (60) | `g12-commercial`; `g12-verify`, `g12-decisions`, `g12-design`, `g12-build-security`, `g12-build-workspace`, `g12-build-export`, `g12-validate` |
| G13 — IU-121–134, MDA-276–288, RM-063–085 (50) | `g13-reports-exports`; `g13-verify`, `g13-decisions`, `g13-design`, `g13-build-validation`, `g13-build-results`, `g13-validate` |
| G14 — MDA-289–291, MDA-305–307 (6) | `g14-audit-notifications`; `g14-verify`, `g14-decisions`, `g14-design`, `g14-build`, `g14-validate` |

## 6. Cross-cutting and decision register

Cross-cutting TODOs:

| TODO | Purpose |
|---|---|
| `qa-baseline-564` | Source inventory and item mapping. Done; not code verification. |
| `qa-p0-triage` | Reassess all 74 P0s after group verification; preserve source provenance and assign release train/disposition. |
| `qa-decisions-41` | Roll up the 41 `[D]` decisions; do not block R1.1 for decisions outside its signed scope. |
| `qa-cross-role-regression` | Run full 564-item cross-role/responsive/regression coverage after group validation. |
| `qa-release-gates` | Close the complete backlog across release trains; separate from R1.1 go/no-go. |

There is one Product Owner TODO per source `[D]` item:

| Group | Individual decision TODOs |
|---|---|
| G04 | `d-iu-025`, `d-iu-045`, `d-iu-093`, `d-iu-095`, `d-iu-096`, `d-mda-194`, `d-mda-196`, `d-mda-199`, `d-mda-200` |
| G05 | `d-iu-062`, `d-iu-065`, `d-iu-074`, `d-iu-075`, `d-iu-076`, `d-iu-077`, `d-ir-002`, `d-mda-167`, `d-mda-168`, `d-mda-169`, `d-mda-175` |
| G06 | `d-iu-103`, `d-mda-249`, `d-mda-252` |
| G07 | `d-iu-008`, `d-iu-009` |
| G09 | `d-rm-007`, `d-rm-013` |
| G12 | `d-mda-131`, `d-mda-132`, `d-mda-137`, `d-rm-035`, `d-rm-036`, `d-rm-038`, `d-rm-043`, `d-rm-049` |
| G13 | `d-mda-286`, `d-rm-073`, `d-rm-077`, `d-rm-080`, `d-rm-085` |
| G14 | `d-mda-289` |

The 45 `[V]` items remain verification/regression-only in their group crosswalks. Do not change behavior for a `[V]` item unless reproduction demonstrates a defect and a separately approved fix is created.

## 7. Tracking rules

- Session TODO IDs are stable references; do not silently rename or merge them.
- Update status only when the stated deliverable and evidence are complete.
- When a finding is corrected, keep its original ID, first/second-pass verdict, canonical fix ID, tests and release disposition.
- When a task splits, add child IDs and dependencies, preserve the parent as an acceptance/coordination task, and update this register and the WIP file together.
- Never record credentials, tokens or customer PII in these documents or test evidence.
