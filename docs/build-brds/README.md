# Build BRD pack

Build-level split of the consolidated **BRD v2.2** into four surface BRDs plus a program index.

| Document | Markdown | Word |
|---|---|---|
| 00 Program Index — allocation, contracts, sequencing | [`00_Program_Index_v1.0.md`](00_Program_Index_v1.0.md) | [`00_Program_Index_v1.0.docx`](00_Program_Index_v1.0.docx) |
| 01 Dashboard — operations console | [`01_Dashboard_BRD_v1.0.md`](01_Dashboard_BRD_v1.0.md) | [`01_Dashboard_BRD_v1.0.docx`](01_Dashboard_BRD_v1.0.docx) |
| 02 Backend Microservices — APIs, services, data ownership | [`02_Backend_Microservices_BRD_v1.0.md`](02_Backend_Microservices_BRD_v1.0.md) | [`02_Backend_Microservices_BRD_v1.0.docx`](02_Backend_Microservices_BRD_v1.0.docx) |
| 03 Android App — field application | [`03_Android_App_BRD_v1.0.md`](03_Android_App_BRD_v1.0.md) | [`03_Android_App_BRD_v1.0.docx`](03_Android_App_BRD_v1.0.docx) |
| 04 Website / Catalogue Portal — public catalogue (R3, optional) | [`04_Website_Catalogue_Portal_BRD_v1.0.md`](04_Website_Catalogue_Portal_BRD_v1.0.md) | [`04_Website_Catalogue_Portal_BRD_v1.0.docx`](04_Website_Catalogue_Portal_BRD_v1.0.docx) |

**Source baseline:** [`docs/Anita_Medical_Field_Service_BRD_v2.2.docx`](../Anita_Medical_Field_Service_BRD_v2.2.docx) and its [Markdown source](../Anita_Medical_Field_Service_BRD_v2.2.md). The consolidated BRD remains the business source of truth; the build BRDs are delivery contracts and add no new scope.

**Delta design:** current-state review, partial/wrong/missing classification, and the HLD/LLD for each surface are in [`delta/`](delta/README.md). Production decisions, threat model, SLOs, resilience, DPDP, CI/CD and release gates are in the [Production Readiness Control Book](delta/06_Production_Readiness_Control_Book_v1.0.md).

**Execution:** the living [Delivery WIP Tracker](delta/07_Delivery_WIP_Tracker_v1.0.md) controls tasks, decisions and discoveries. The [Delivery Backlog](delta/10_Delivery_Backlog_v1.0.md) holds all 149 line items with owners, estimates and gates; the [Phase 0 Plan](delta/11_Phase_0_Plan_and_Estimates_v1.0.md) is the four-week foundation before R1.1. The [ADR Technical Review](delta/12_ADR_Technical_Review_v1.0.md) records the cross-module contract checks and the two amendments required before sign-off. The [Security and Legal Review](delta/13_ADR_Security_Legal_Review_v1.0.md) records the 14 security findings and 10 legal issues that gate the pilot. The [Estimate Review](delta/14_Estimate_Review_v1.0.md) sets the reviewed development estimate at 638 days and the funding envelope at 965 P50 / 1,110 P80. The [Backlog Import and Sprint 0](delta/15_Backlog_Import_and_Sprint0_v1.0.md) package provides the 149-item and 30-task CSVs and baselines Sprint 0 as Phase 0. The [Phase 0 Kickoff Pack](delta/16_Phase0_Kickoff_Pack_v1.0.md) is ready for the squad and client decision owners. The [Contract and Boundary Baseline](delta/17_Phase0_Contract_and_Boundary_Baseline_v1.0.md) starts Sprint 0 with 9 first-cut services, 3 later services and 22 events; external blockers are parked in WIP §9. The [CI Boundary Checks](delta/18_CI_Boundary_Checks_v1.0.md) enforce those edges in GitHub Actions. The [Contract Test Harness](delta/19_Contract_Test_Harness_v1.0.md) adds an OpenAPI snapshot, breaking-change gate and dashboard consumer manifest. The [Observability Baseline](delta/20_Observability_Baseline_v1.0.md) adds request IDs, structured logs, Prometheus metrics and trace context. The [Android Module Scaffold](delta/21_Android_Module_Scaffold_v1.0.md) creates 21 Gradle modules and enables strict module-boundary checks. The [Android Secure Session](delta/22_Android_Secure_Session_v1.0.md) adds Keystore encryption, 401 session clearing, host allow-listing and certificate-pinning configuration. The [Android Offline Action Graph](delta/23_Android_Offline_Action_Graph_v1.0.md) is the queue/dependency/conflict spike; its Room/WorkManager adapter and other follow-ups are parked in WIP §10. The [Dashboard Layer Boundaries](delta/24_Dashboard_Layer_Boundaries_v1.0.md) scaffold moves domain, infrastructure and UI, with a 35-edge CI ratchet for the remaining app-to-infrastructure imports. The [Dashboard Session and BFF Spec](delta/25_Dashboard_Session_BFF_Spec_v1.0.md) defines cookie, workload identity, CSRF, attachment-proxy and revocation controls. The [Dashboard Validation and Test Baseline](delta/26_Dashboard_Validation_Test_Baseline_v1.0.md) adds Zod, Vitest, Playwright axe, ESLint and CI gates. The [Threat Model](delta/27_Threat_Model_v1.0.md) records 25 STRIDE threats and the treatment gates; the machine-readable register is [`threat_register_v1.0.csv`](delta/security/threat_register_v1.0.csv). The [DPIA and DPDP Assessment](delta/28_DPIA_and_DPDP_Assessment_v1.0.md) records 14 processing activities and 14 privacy risks; DPO/legal sign-off remains before pilot. The [AV/CDR Evidence Pipeline](delta/29_AV_CDR_Pipeline_v1.0.md) scans and disinfects new uploads. The [PII Scan and Redaction Controls](delta/30_PII_Scan_and_Redaction_Controls_v1.0.md) add a pre-commit and CI guardrail for customer identifiers and credentials, with a 475-file / 0-finding baseline.

## Surface split

| Surface | Primary consolidated FRs | Count |
|---|---|---:|
| Android app | FR-001, 004, 006, 007, 010, 013–015, 017, 018, 023, 024, 028, 029, 040, 041, 043–048, 050, 052, 053, 055, 062, 064, 066 | 29 |
| Backend | FR-002, 003, 005, 008, 009, 011, 012, 019, 021, 022, 025, 027, 032–034, 037, 042, 056, 058, 060, 063, 067, 068 | 23 |
| Dashboard | FR-016, 020, 026, 030, 035, 036, 038, 039, 049, 051, 054, 057, 059, 061, 065 | 15 |
| Website / Catalogue | FR-031 | 1 |
| **Total** | **FR-001–FR-068** | **68** |

Every requirement has one primary surface and zero or more supporting surfaces. The full 68-row matrix is Appendix A of the Program Index.

## Other portals

- **Website / Catalogue Portal** — build in R3, subject to D-06 and OQ-13.
- **Customer / Owner Verification Portal** — not needed now; the customer receives a six-digit code and has no login.
- **Dealer / Partner Portal** — out of scope.
- **Admin / Configuration Console** — part of the Dashboard.
- **Billing / Finance Portal** — part of the Dashboard if FR-061 is approved.

## Build order

1. Contracts and identity.
2. Master data.
3. Ticket and field execution.
4. Inventory and commercial.
5. Completion and service report.
6. Assurance and administration.
7. Catalogue (R3).

## Change control

A new or changed business requirement goes to the consolidated v2.2 first, then to the affected build BRD(s) and this index. Do not resolve business decisions inside a build BRD. The full decision and open-question list is in the Program Index and v2.2 Chapter 17.
