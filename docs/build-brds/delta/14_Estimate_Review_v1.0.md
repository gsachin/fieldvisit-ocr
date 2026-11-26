---
title: "Estimate Review"
subtitle: "Anita Field Service Platform — tech-lead review of the 149-item delivery estimate"
author: "Business Analysis / Product Owner"
date: "Version 1.0 · 26 November 2026"
subject: "Technical review of delivery estimates, reserves, programme envelope and capacity"
keywords: "estimate review, delivery, capacity, reserves, release plan, field service"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-14-ER |
| Document version | 1.0 |
| Status | **Reviewed estimate — for funding and sprint planning** |
| Date | 26 November 2026 |
| Review scope | 149 line items in Doc 10; R1.1–R3 and decision items |
| Review panel | Architect, backend lead, Android lead, frontend lead, QA lead, SRE, security (role review) |
| Baseline | 598 development days from the Delivery Backlog v1.0 |
| Related | [Delivery Backlog](10_Delivery_Backlog_v1.0.md), [Phase 0 Plan](11_Phase_0_Plan_and_Estimates_v1.0.md), [WIP Tracker](07_Delivery_WIP_Tracker_v1.0.md) |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | Business Analysis / Product Owner | Reviewed 149 items; 16 re-estimated +40 days; 12% delivery reserve; 35% programme overhead; P50/P80 |

---

# 1. Outcome

The 598-day baseline is a credible **development-only** estimate, but it understates integration, migration, security hardening and programme roles. The review:

- keeps all 149 line items and adds no scope;
- re-estimates **16 items** by **+40 days** (598 → **638 development days**);
- adds a **12% delivery reserve** for contract tests, migration rehearsals, UAT support, release hardening and security remediation (638 → **715 delivery days**);
- adds **35% programme overhead** for PM/BA, design, security, QA/UAT and DevOps (715 → **965 P50 person-days**);
- recommends a **P80 funding envelope of 1,110 person-days**;
- adds Phase 0 (160 days): **1,125 P50 / 1,270 P80 total programme**.

| Measure | Person-days |
|---|---:|
| Baseline development estimate | 598 |
| Reviewed development estimate | **638** |
| Delivery reserve (12%) | 77 |
| Delivery P50 | **715** |
| Programme overhead (35%) | 250 |
| **Programme P50** | **965** |
| P80 (+15%) | **1,110** |
| Phase 0 | 160 |
| **Total P50 including Phase 0** | **1,125** |
| **Total P80 including Phase 0** | **1,270** |

**This is not a schedule commitment.** Sixty-three delivery items remain blocked on named decisions, and decision lag is not in the estimate.

---

# 2. Method

1. Reviewed the top 30 items by size and every item with an external dependency, migration, PDF/GST, provider, security or cross-surface contract.
2. Checked the estimate against the contract order in Doc 12 and the security conditions in Doc 13.
3. Tested whether the T-shirt size still fits after the identifier model, offline queue, service report, GST/PDF and provider conditions were made explicit.
4. Did not re-estimate Implemented/Retained items; their regression effort is covered by the release reserve.
5. Did not estimate Decision items as committed scope. DB-30, COM-07, RPT-05 and WEB-13 remain outside the funded baseline.
6. Used a role review, not a timesheet exercise; estimates remain ranges.

---

# 3. Re-estimated items

| ID | Item | Baseline | Reviewed | Delta | Reason | Release |
|---|---|---:|---:|---:|---|---|
| TKT-02 | Identifier model and migration | 14 | 18 | +4 | Centre/equipment/ticket/report identifiers across four surfaces; backfill, uniqueness, rollback | R1.1 |
| AND-26 | Offline action graph and queue | 14 | 18 | +4 | Dependency graph, client IDs, replay, conflict UI, process-death tests | R1.1 |
| CMP-02 | Service report, number, template and PDF | 8 | 12 | +4 | Report template, numbering, signatures/stamp, replacement photos, versioning | R1.1 |
| COM-02 | GST split, amount in words, PDF | 8 | 12 | +4 | Place-of-supply rules, CGST/SGST/IGST, rounding, PDF template, finance tests | R1.2 |
| MST-02 | Centre CRM ID and backfill | 8 | 10 | +2 | Import, duplicate/exception handling, uniqueness after clean backfill | R1.1 |
| MST-08 | Master-data import | 8 | 10 | +2 | Templates, dry run, row errors, commit and rollback | R1.2 |
| NTF-02 | SMS/email/WhatsApp/push adapters | 8 | 10 | +2 | Provider adapters, consent/templates, delivery receipt, failover | R1.1 |
| DB-17 | Quotation screens and GST | 8 | 10 | +2 | Line editor, server totals, approval, PDF/download | R1.2 |
| DB-18 | PO and release screens | 8 | 10 | +2 | Mandatory PO fields, document, release state | R1.2 |
| COM-01 | Quotation tables and API | 8 | 10 | +2 | Numbering, state machine, lines, approval link | R1.2 |
| COM-04 | PO tables and API | 8 | 10 | +2 | Mandatory number/PAN/GSTIN/contact/document; link to quote | R1.2 |
| AND-15 | Observation screen and checklist | 8 | 10 | +2 | Configurable checklist, voice transcript, save/list, report inclusion | R1.1 |
| DOC-04 | Retention, legal hold and deletion | 8 | 10 | +2 | Deletion across DB/object store/backups, legal hold, audit | R2 |
| IAM-02 | Workload identity and token exchange | 8 | 10 | +2 | SPIFFE/mTLS, short-lived token, actor claim, production guard | R1.1 |
| RPT-01 | Report catalogue and queries | 8 | 10 | +2 | Catalogue, filters, freshness, role scope | R2 |
| DB-23 | Reports and export UI | 8 | 10 | +2 | Catalogue, filters, export job and download | R2 |
| **Total** | | **140** | **180** | **+40** | | |

The remaining 133 items keep their baseline size. No item is removed, merged or reclassified.

## 3.1 XL items

| ID | Baseline | Reviewed | Position |
|---|---:|---:|---|
| TKT-02 | XL (14) | 18 | Committed R1.1; highest migration risk |
| AND-26 | XL (14) | 18 | Committed R1.1; highest client-side risk |
| DB-30 | XL (14) | 14 | Decision — not committed |
| COM-07 | XL (14) | 14 | Decision — not committed |
| RPT-05 | XL (14) | 14 | Decision — not committed |
| WEB-13 | XL (14) | 14 | Decision — not committed |

The two committed XL items are re-estimated; the four decision items remain outside the committed baseline. An XL range is now treated as **14–18 days** depending on migration/integration scope.

---

# 4. Release rollup

| Release | Baseline | Reviewed | Delta | Delivery reserve (12%) | Delivery P50 | Programme overhead (35%) | Funded P50 | Share |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| R1.1 — process parity | 254 | 274 | +20 | 32.9 | 306.9 | 107.4 | 414.3 | 43% |
| R1.2 — inventory/commercial | 124 | 138 | +14 | 16.6 | 154.6 | 54.1 | 208.7 | 22% |
| R2 — assurance/admin | 112 | 118 | +6 | 14.2 | 132.2 | 46.3 | 178.4 | 18% |
| R3 — catalogue (optional) | 52 | 52 | 0 | 6.2 | 58.2 | 20.4 | 78.6 | 8% |
| Decision items | 56 | 56 | 0 | 6.7 | 62.7 | 22.0 | 84.7 | 9% |
| **Total** | **598** | **638** | **+40** | **76.6** | **714.6** | **250.1** | **964.7** | **100%** |

**Committed build (R1.1–R2):** 530 reviewed development days, 593.6 delivery days, **801.4 funded P50**.  
**Optional (R3 + decision):** 108 reviewed development days, 120.9 delivery days, **163.3 funded P50**.  
**Rounding:** totals are shown to one decimal; use 965 P50 and 1,110 P80 for funding.

---

# 5. Owner load

| Owner role | Baseline | Reviewed | Delta |
|---|---:|---:|---:|
| Backend | 258 | 276 | +18 |
| Frontend | 144 | 150 | +6 |
| Android | 80 | 80 | 0 |
| Backend lead | 50 | 60 | +10 |
| Android lead | 42 | 48 | +6 |
| Frontend lead | 20 | 20 | 0 |
| SRE | 4 | 4 | 0 |
| **Total** | **598** | **638** | **+40** |

The programme overhead adds 250 person-days across PM/BA, design, security, QA/UAT and DevOps. It is not assigned to a single line item.

---

# 6. Confidence and exclusions

| Item | Position |
|---|---|
| Confidence | ±30% at P50; P80 adds 15% |
| Decision-gated work | 63 items blocked; not committed |
| Decision lag | Not estimated; can add weeks |
| Data cleansing | Client responsibility; not included |
| Vendor licences and procurement | Not included |
| Penetration test and remediation | Security remediation is in the delivery reserve; external pen-test fees are not |
| Cloud consumption | Not included |
| UAT participants | Client responsibility |
| Change of scope | Not included; enters BRD v2.2 first |

The estimate is a **range**, not a fixed price. The P80 figure is the recommended funding level; the P50 figure is the planning target.

---

# 7. Capacity model

| Team size | Build P50 (days) | Build (weeks) | Phase 0 + build (days) | Total (weeks) | Indicative calendar |
|---:|---:|---:|---:|---:|---|
| 8 FTE | 121 | 24.1 | 141 | 28.1 | ~6.5 months |
| 10 FTE | 97 | 19.3 | 113 | 22.5 | ~5.2 months |
| 12 FTE | 81 | 16.1 | 94 | 18.7 | ~4.3 months |

Add decision lag, UAT and stabilization. A realistic commitment at 8–10 FTE is **6–8 months after the critical decisions**, including Phase 0. The capacity model assumes the team can work in parallel without violating the contract order in Doc 12.

**Committed scope (R1.1–R2)** is 801 funded P50; R3/decision work (163 P50) is optional and would extend the calendar if funded.

---

# 8. Risks to the estimate

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Identifier migration reveals dirty CRM data | High | High | Dry run P0-22; exception list; rollback; TKT-02 +4 |
| Offline queue conflict/replay defects | High | High | P0-10 spike; AND-26 +4; replay tests |
| GST/PDF rules differ from finance | High | High | D-03 sign-off; COM-02 +4; finance review |
| Service-report template/sign-off unclear | High | High | D-03/OQ-09; CMP-02 +4 |
| Provider onboarding/DPA delays | Medium | High | PD-11; start in Phase 0; adapter boundary |
| Security remediation after review | High | High | 12% delivery reserve; Gate 0 evidence |
| Decision lag on D-01/D-02/D-03/D-04/D-07 | High | High | Decision calendar; no build on blocked items |
| Team ramp-up and domain learning | Medium | Medium | Pairing; Phase 0; contract tests |
| Estimate optimism on dashboard/report breadth | Medium | Medium | Re-estimate at Gate 0; monthly variance |

---

# 9. Recommendations

1. **Accept 638 development days** as the reviewed line-item baseline; keep 598 as the original baseline for variance reporting.
2. **Fund 965 P50 / 1,110 P80** for delivery, plus **160 Phase 0**, giving **1,125 P50 / 1,270 P80** total.
3. **Ring-fence the 12% delivery reserve.** Do not reallocate it to new scope; it covers contract tests, migration rehearsal, UAT support, security remediation and release hardening.
4. **Do not schedule blocked items.** R1.1 starts only after D-01, D-02, D-04, D-07 and the critical ADRs; R1.2 after D-03/D-05; R3 after D-06.
5. **Re-estimate after Gate 0** and at each release gate. Record variance against this baseline; do not silently absorb overruns.
6. **Use the contract order in Doc 12** for sequencing. Parallelism is allowed only where producer contracts are frozen.
7. **Import the reviewed estimate into the issue tracker** with W3-05 and baseline sprint 0 with W3-06.

---

# 10. WIP update

| Task | Status | Evidence |
|---|---|---|
| W3-04 Tech-lead review of estimates | **Done** | This document |
| W3-05 Import backlog into issue tracker | Todo | 149 rows + reviewed estimate |
| W3-06 Baseline sprint 0 scope | Todo | Phase 0 only; no feature work |

**W3 outcome:** the estimate is reviewed and fundable at P50/P80; the backlog is ready to import. No delivery line item changes status because no build work has started.
