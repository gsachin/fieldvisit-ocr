---
title: "Business Requirements Document"
subtitle: "Anita Medical Field Service Platform — Android app, operations dashboard and service APIs"
author: "Business Analysis / Product Owner"
date: "Version 2.0 · 26 November 2026"
subject: "Consolidated business requirements for the Anita Medical Systems field service platform"
keywords: "field service, CRM ID, Android, inventory, quotation, service report, BRD"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document title | Business Requirements Document — Anita Medical Field Service Platform |
| Document version | 2.0 |
| Status | For client review and sign-off |
| Date | 26 November 2026 |
| Client | Anita Medical Systems Pvt. Ltd. |
| Prepared by | Business Analysis / Product Owner |
| Supersedes | `Anita_Medical_BRD_Android.docx` v1.0 (22 October 2026) and `Anita_Medical_PMC_Demo_BRD.docx` v1.0 with Appendix B demo comments (11 November 2026) |
| Related documents | `hld.md`, `lld.md`, `brd-traceability.md`, `openapi.json`, `brd-use-case-flow.html` |
| Distribution | Anita business owner, service operations, IT, stores, website owner; Cognizant delivery team |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 0.1 | 22 Oct 2026 | Business Analysis | Initial WhatsApp-led functional requirements report |
| 1.0 | 22 Oct 2026 | Business Analysis | Android-led edition issued as the implementation baseline |
| 1.1 | 11 Nov 2026 | Business Analysis | Prototype demo with Mr. Akhilesh Verma; Appendix B review comments added to the PMC demo copy |
| 2.0 | 26 Nov 2026 | Business Analysis / Product Owner | Consolidated BRD: single channel decision, demo feedback converted into requirements, legacy-app screen references, measurable NFRs, implementation status, gap review and release roadmap |

## Review basis

This revision was prepared from four evidence sources:

1. **Document review.** Both v1.0 editions (WhatsApp and Android) and the Appendix B review table from the 11 November 2026 demo.
2. **Solution review.** The backend API, database models and migrations, the Next.js operations dashboard, the Android field app, the OpenAPI snapshot and the design documents in `docs/`.
3. **Verification.** The backend test suite was re-run on 26 November 2026: **114 tests passed**. The Android and dashboard results are taken from the project's recorded verification (Android 0.9.0, 30 unit tests; dashboard build and Chrome smoke) and were not re-run for this document.
4. **Process reference.** Seven screenshots dated 25 November 2026 of Anita's existing field application, supplied as the behavioural reference for ticket types, creation paths, job status, service report, close-job and engineer reassignment.

## How to read this document

Each functional requirement has an ID, a priority, a source and an implementation status:

| Status | Meaning |
|---|---|
| **Implemented** | Working in the current build and covered by a test or recorded verification |
| **Partial** | A working path exists, but a required field, branch, surface or control is missing |
| **Planned** | Designed or agreed for a named release; not built |
| **Decision** | Cannot be specified until Anita makes a business decision |

Priorities use MoSCoW: **Must**, **Should**, **Could**, and **Won't this release**. A requirement marked Must is a release gate; a release cannot be signed off with an open Must.

## Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| Business owner |  |  |  |
| Service operations owner |  |  |  |
| IT / solution architect |  |  |  |
| Inventory / stores owner |  |  |  |
| Finance / commercial owner |  |  |  |
| Website / catalogue owner |  |  |  |

---

# 1. Executive summary

Anita Medical Systems services diagnostic imaging and medical equipment installed at hospitals, diagnostic centres and clinics. Field work is currently coordinated through a legacy Android application, spreadsheets and phone calls. The platform described here replaces that with three connected surfaces:

- a **native Android app** for service engineers, used on site and often with poor connectivity;
- an **operations dashboard** for managers, master-data, stores and administrators;
- a **service API** that owns master data, approval workflows, the CRM ID lifecycle, inventory, quotations and the audit trail.

Steps 1–5 of the platform are built and verified: sign-in, centre capture with OCR, duplicate detection and approval; equipment and model registration; CRM-style service tickets with manager approval; material line items and an approved inventory ledger; owner-code verification, completion and feedback; and the supporting dashboard queues. The current build has 22 database tables, 47 versioned API operations and 114 passing backend tests.

The 11 November 2026 demo added a second wave of requirements that the v1.0 documents do not yet control: **CRM ID** as the business identifier, the full ticket-type catalogue, PMS tickets without equipment, survey and new-installation flows, job status and parts requests, engineer reassignment, part numbers and images, barcode scanning, quotation and purchase-order workflow with GST, service-report generation, customer-held six-digit verification, voice input, address auto-fill and role-based access to all records. Those items are now requirements in this document, not appendix notes.

**What this revision changes**

1. **One channel decision.** The platform is Android-led. The WhatsApp edition is withdrawn from current scope and retained only as a possible future intake channel. The document title, scope and requirements now match the build.
2. **One controlled requirement set.** The 36 v1 requirements are retained and, where needed, revised; 32 new requirements cover the demo feedback and the legacy-app screens. Every requirement carries priority, source and status.
3. **One identifier.** The CRM ID becomes the only customer-facing and operational identifier for a service job, replacing "Ticket ID" on every screen, report, email and notification.
4. **Complete commercial and completion flows.** Quotation with GST, customer PO, parts release, service report, replacement photographs and customer verification are specified as end-to-end flows.
5. **Measurable acceptance.** NFRs have targets, UAT scenarios cover the new scope, and releases have explicit exit criteria.

**What the review found**

The v1.0 documents are a sound functional baseline but are not a complete BRD. The most material findings are: the WhatsApp/Android channel conflict; two divergent v1.0 editions; demo feedback that never became requirements; no CRM ID definition; a ticket-type catalogue that does not match Anita's current app; no quotation, PO, service-report or customer-code delivery design; an incomplete role model; and no implementation status. Chapter 2 records all findings and how this revision disposes of each.

The built solution is stronger than the documents suggest: the separation of proposals from approved master data, idempotency, audit trail, role-based API access and the completion gate are well designed. The main **product** gaps are process parity with Anita's current app (CRM ID, ticket types, job status, reassignment), the commercial workflow (quotation/PO), the service report, customer-held verification, and the inventory master (part numbers, images, barcodes).

**Decisions required before build can complete**

| ID | Decision | Blocks |
|---|---|---|
| D-01 | Confirm the ticket-type catalogue and the mapping of PMS, AMC and preventive service | FR-017, FR-044, FR-060 |
| D-02 | Confirm CRM ID source, format and whether existing CRM IDs are imported | FR-042, FR-068 |
| D-03 | Approve quotation and PO scope; provide the quotation and service-report templates | FR-055–FR-063 |
| D-04 | Confirm who provides the six-digit code and how it reaches the customer | FR-027 |
| D-05 | Confirm part-master source, part-number standard and barcode symbology | FR-051–FR-053 |
| D-06 | Confirm whether the website catalogue and billing module are funded | FR-031, FR-032, FR-061 |

**Recommended sequence**

- **R1.1 — Process parity (next):** CRM ID, ticket types, creation by CRM ID and city, PMS without equipment, survey, new installation, job status and parts request, reassignment, observations, service report, customer-held code.
- **R1.2 — Inventory and commercial:** part master with images and barcodes, availability lists, quotation/PO/email, configurable approvals, inventory dashboard.
- **R2 — Assurance and administration:** reports, exports, audit viewer, notification delivery, offline queue, admin configuration and user management.
- **R3 — Optional:** website catalogue/sync and billing, subject to D-06.

---

# 2. Review of the partial BRD and the current solution

## 2.1 Review method

The review asked four questions:

1. **Is the document complete and internally consistent?** Are scope, roles, processes, requirements, data, NFRs and acceptance coherent, and does the document have a controlled version?
2. **Does it reflect the business as it actually operates?** The demo comments and the legacy-app screenshots are the evidence of current practice.
3. **Does it match what has been built?** Every requirement was checked against the API, the dashboard, the Android app and the tests.
4. **Can it be signed off and tested?** Each requirement needs a priority, an owner, an acceptance condition and a status.

## 2.2 Findings on the partial BRD

| ID | Finding | Evidence and impact | Disposition in v2.0 |
|---|---|---|---|
| F-01 | **Channel conflict.** The PMC demo BRD is titled "WhatsApp-Based" and specifies WhatsApp Business intake, while the Android edition and the entire built solution are app-based. | Two incompatible intake designs; ambiguous scope for the reader and the vendor. | Chapter 4 records the Android decision; WhatsApp is out of current scope and appears only in the source history. |
| F-02 | **Two documents carry the same version 1.0.** The Android and PMC editions diverge in title, workflow and FR-001 wording, and neither has a revision history. | No single controlled baseline; appendix comments live only in one copy. | This v2.0 supersedes both; version history and source register added. |
| F-03 | **Demo feedback was not converted into requirements.** Appendix B rows 3–17 have no requirement ID, priority, owner, acceptance criteria or status; rows 18–19 are blank; "Billing module" has no requirement text. | The client's 11 November asks are unowned and untestable. | Converted to specific FRs with status and source (Appendix A); billing logged as decision D-06. |
| F-04 | **CRM ID is undefined.** Appendix B asks to rename "Ticket ID" to "CRM ID" but does not define format, uniqueness, source, reuse or relationship to the internal ticket code. | A rename without data rules would create duplicate or unstable identifiers. | FR-042 and BR-10 define the identifier rules; D-02 resolves source and format. |
| F-05 | **Ticket-type mismatch.** v1.0 lists AMC, regular/preventive, ad-hoc, breakdown, business development; Anita's current app shows Breakdown, PMS, New Installation, Sales and Survey; the built seed uses the v1.0 list. | The product cannot reproduce the client's current ticket menu. | FR-017 revised with a proposed complete catalogue; D-01 confirms it. |
| F-06 | **Missing business processes.** No survey, new installation, sales visit, parts request, engineer reassignment, quotation/PO, service report or close-job process. | These are core daily workflows in the reference app. | Chapters 6 and 7 add stages and FR-039, FR-043–FR-047, FR-055–FR-064. |
| F-07 | **Incomplete role model.** No customer/owner actor although the verification code belongs to the customer; no engineer-assignment role; "all users access all CRM IDs" conflicts with least privilege. | Security and approval design cannot be validated. | Chapter 5 adds roles, an RBAC matrix and an approval matrix; FR-037 resolves "all users" as role-based. |
| F-08 | **NFRs are not measurable.** "Agree measurable targets" is itself the requirement; no availability, recovery, retention, scale or accessibility targets. | Cannot be tested or accepted. | Chapter 10 sets targets; open values carry an owner and release gate. |
| F-09 | **No implementation status or traceability to the build.** The document reads as greenfield and does not distinguish delivered, partial and planned scope. | Stakeholders cannot see what they are signing off or paying for. | Status column on every FR; Chapter 14 maps the build and Appendix C lists the API surface. |
| F-10 | **Referenced attachments are missing.** Appendix B refers to "attached sample" quotation and "attached format" service report; the DOCX contains no embedded files. | FR-058 and FR-063 cannot be specified or accepted. | Open question OQ-09; release gate for R1.1/R1.2. |
| F-11 | **Data model omits the new scope.** No quotation, PO, service report, observation/voice, job status, assignment, ticket-type or part-master fields. | New requirements have no data design. | Chapter 9 adds the logical entities and marks current tables. |
| F-12 | **Terminology is inconsistent.** Ticket/visit/service request/CRM ID; centre/site/hospital/client; material/spare/part; owner/customer; "Compleat", "Apprroval", "ENTRE". | Ambiguity in requirements and test cases. | Glossary (Appendix E) and canonical terms applied throughout. |
| F-13 | **Traceability cites verification that does not exist.** `brd-traceability.md` maps planned S6 requirements to `test_reports.py`, `test_catalogue.py` and `test_admin.py`; those test files are absent from the repository. | The document implies coverage that has not been built or verified. | Status in this document separates Planned from Implemented; the traceability document should be regenerated from the requirement status in Chapter 7 and the coverage table in §2.4. |

## 2.3 Findings on the implemented solution

The solution review was factual: routes, models, screens and tests were inspected, and the backend suite was executed. The findings below are defects or omissions relative to the business need, not criticism of code quality.

| ID | Severity | Finding | Current behaviour | Required change |
|---|---|---|---|---|
| G-01 | High | **CRM ID is not implemented.** | Tickets carry an internal code such as `TKT-2026-1A2B3C4D`; the app and dashboard label it "Ticket". | FR-042; FR-018 revised |
| G-02 | High | **Ticket types do not match the client's process.** | Seed types are AMC, preventive, ad-hoc, breakdown, business development, other. PMS, New Installation, Sales and Survey are absent. | FR-017; D-01 |
| G-03 | High | **No quotation, PO or commercial release.** | No tables, endpoints or screens for quotations, GST, email, PO or parts release. | FR-055–FR-059 |
| G-04 | High | **No service report.** | Completion stores free-text notes and a generic evidence photo; no report is generated or required in the client's format. | FR-062, FR-063 |
| G-05 | High | **The verification code is not customer-held.** | The engineer taps "issue" in the app and the six-digit code is displayed in that same app. | FR-027 revised; deliver to customer, never to the engineer's screen |
| G-06 | High | **Part master is too thin for field use.** | Material has code, name, unit and default location only; no part number, description, image, barcode or category. | FR-051–FR-053 |
| G-07 | High | **No engineer assignment.** | `visitor_user_id` is the creator; there is no assigned-engineer field, reassignment endpoint or UI. | FR-039 |
| G-08 | High | **No job status or parts-request state.** | Ticket status has `awaiting_information` but no job outcome, parts request, reason or follow-up date. | FR-047 |
| G-09 | High | **No Survey or New Installation flow, and no by-CRM-ID/by-city creation.** | Tickets are created from an approved centre and optional equipment only. | FR-043–FR-046 |
| G-10 | High | **Offline capture is not wired to the v1 flow.** | Room and WorkManager exist for the retired visit flow; the centre/equipment/ticket flow is online-only and holds drafts in memory. | FR-066 |
| G-11 | Medium | **Material availability is not visible in the field.** | Engineers can search the master and add a line; they cannot see on-hand stock, "new for replacement" or "used/collected" categories. Balances are dashboard-only. | FR-050, FR-054 |
| G-12 | Medium | **Approval rules are ticket-type only.** | `requires_approval` and simple service-type rules; no material value/quantity, quotation value or multi-level approval. | FR-019, FR-060 |
| G-13 | Medium | **Notifications are not delivered.** | A transactional outbox is written; there is no push, SMS, email or acknowledgement. Owner code relies on in-app display. | FR-067 |
| G-14 | Medium | **Address and voice assistance are incomplete.** | Reverse geocoding interface exists; no pre-fill from an existing centre, no dashboard correction, no voice input. | FR-040, FR-041, FR-048 |
| G-15 | Medium | **Stock adjustment is one-directional.** | `used`, `damaged` and `replaced` are negative; `returned` and `adjustment` are positive. A downward adjustment cannot be recorded. | FR-024, FR-025 revised |
| G-16 | Medium | **Reports, exports, catalogue and admin UI are absent.** | Step 6 is designed but not built; audit rows have no viewer; user provisioning is CLI-only. | FR-030, FR-035, FR-036, FR-038, FR-065 |
| G-17 | Medium | **Field session handling needs hardening.** | JWT is stored unencrypted in DataStore; a 401 does not clear the session or return to sign-in. | NFR-01 |
| G-18 | Medium | **Nameplate photo is not linked to the equipment record.** | The photo is stored against the submission as `serial_photo`; the equipment row has no attachment reference. | FR-013 |
| G-19 | Low | **Dashboard lists are capped and unsearchable.** | Every list requests `limit=100` (or 50) and ignores `next_cursor`; tickets and inventory have no search. | FR-030, FR-049 |
| G-20 | Low | **Stale documentation and dead screens remain.** | DESIGN.md describes the retired card/visit flow; legacy screens are compiled but unreachable. | Documentation cleanup; not a release gate |

## 2.4 Coverage at a glance

| Requirement set | Total | Implemented | Partial | Planned / Proposed | Decision |
|---|---:|---:|---:|---:|---:|
| v1.0 functional requirements (FR-001–FR-036) | 36 | 15 | 17 | 4 | 0 |
| New in v2.0 (FR-037–FR-068) | 32 | 0 | 12 | 19 | 1 |
| **Total** | **68** | **15** | **29** | **23** | **1** |

The 15 fully implemented v1 requirements cover identity, intake, evidence storage, OCR extraction and correction, proposed-versus-approved separation, duplicate matching, address and centre masters, model search, the approval queue, material evidence and equipment history. The partial set is dominated by process parity and commercial scope, which is why R1.1 and R1.2 are proposed before the reporting layer.

## 2.5 What the review confirms is working well

- **Proposal separation.** Extracted data never overwrites approved master data; change requests preserve before/after values and version history.
- **Idempotency and audit.** Mutating calls require idempotency keys, and governed actions write an audit row and ticket event in the same transaction.
- **Completion gate.** The server refuses completion with an explicit list of missing steps, which is the right pattern for field use.
- **Security boundaries.** The Android app uses a user JWT and never holds the service key; the dashboard BFF holds the service key; passwords use Argon2id; verification codes are hashed.
- **Test depth.** 114 backend tests cover the happy path and the important failure paths, including invalid transitions, replay and completion blocking.

---

# 3. Business context and objectives

## 3.1 Company and operating context

Anita Medical Systems Pvt. Ltd. supplies and services medical imaging equipment and accessories. The public product catalogue includes ultrasound gel, Apollo RT pressure injectors (CT and cath-lab), X-ray accessories, Microbar products, pressure-injector syringes and tubing, protective apparel and Fuji CR imaging systems. The installed base sits in hospitals, diagnostic centres and clinics, often across multiple cities and states.

Field service is delivered by company engineers, supported by service managers, stores and master-data staff. Work is triggered by breakdowns, preventive maintenance schedules, AMC contracts, new installations, sales visits and site surveys. Each visit produces evidence, a service report, material consumption and, where chargeable, a quotation and customer purchase order.

The public website is a marketing destination. It must never expose operational data, customer contacts, verification codes or inventory.

## 3.2 The current field process (reference app)

The seven reference screens show a stable operating model that the new platform must reproduce:

| Reference | What it shows | Process implication |
|---|---|---|
| Ticket Type | Five buttons: Breakdown, PMS, New Installation, Sales, Survey | The ticket-type catalogue is a first-class business choice, not a free-text field |
| Create Ticket — By CRM ID | City, Hospital, Machine, CRM ID (e.g. `PR1102`), reason; Submit | Existing customers are found through a CRM ID and the installed machine |
| Create Ticket — By City | CRM ID, Hospital, Machine, reason; Submit | Work can also be found by city → hospital → machine when the CRM ID is unknown |
| Survey | Existing/New tabs; search by hospital name, machine name and city; Request for Approval | Surveys can target an existing or a new site and require approval |
| New Installation | Existing/New tabs; client name, machine name, city; Request for Approval | Installations can be for an existing or a new client and require approval |
| Observation | Editable observations; job status Parts Request / Incomplete / Complete; service report picture; Close Job | Observations, parts requests, job outcome and close-job are separate controls |
| Search Engineer — Reassign | Search and select an engineer (e.g. "Rohan Kumar") | Managers can reassign a job after creation |

The new platform should improve this model, not merely clone it: the same steps should be faster, work offline, validate data at entry, and feed dashboards and reports automatically.

## 3.3 Pain points

| Area | Current pain | Business effect |
|---|---|---|
| Identity and history | Work is tracked by ticket number and scattered documents | Customers and managers cannot trace a machine's full service history |
| Data capture | Free-text addresses, part numbers and observations | Duplicate centres, wrong parts, weak reporting |
| Parts | Part numbers typed manually; no images or barcode | Wrong part issued, return trips, stock mismatch |
| Approval | Ad-hoc phone/email approvals | No audit trail, slow turnaround, unclear accountability |
| Commercial | Quotations prepared away from site; PO follow-up manual | Revenue leakage, delayed parts release, disputed GST |
| Completion | Paper service report and verbal verification | Missing evidence, disputed visits, no customer sign-off |
| Inventory | Stock updated after the fact; damaged/returned parts unclear | Stock-outs, excess stock, unexplained variance |
| Visibility | No single operational dashboard | Managers cannot see ageing work, engineer load or repeat failures |
| Compliance | Photos, GPS, contacts and voice notes lack retention rules | DPDP exposure and inconsistent deletion |

## 3.4 Vision and channel decision

**Vision.** One field-service platform in which every job has a CRM ID, every action is attributed and auditable, every part is traceable, every chargeable job has an approved quotation and PO, and every completed visit has a customer-verified service report.

**Channel decision.** The field client is the native Android app. This is consistent with the 22 October Android BRD, the existing Anita application and the implemented solution. The WhatsApp Business intake described in the PMC draft is **withdrawn from current scope**; it may be reconsidered later as an additional intake channel for site photographs, but it must not be assumed in design, pricing or acceptance.

**Why Android.** Offline capture, camera control and on-device OCR, structured forms, secure per-user sessions, barcode scanning, voice input and device location are all first-class requirements. A chat channel cannot reliably deliver them, and maintaining two intake designs would double the control surface.

## 3.5 Business objectives

| ID | Objective | Measure of success |
|---|---|---|
| BO-01 | Capture every centre and installed asset once, with clean master data | Duplicate-centre rate < 2%; ≥ 95% of new centres approved without rework |
| BO-02 | Give every service job a single, traceable CRM ID | 100% of visits linked to a CRM ID; zero orphan tickets |
| BO-03 | Make field capture fast and reliable, including offline | ≤ 5 minutes from arrival to submitted ticket; zero lost drafts |
| BO-04 | Enforce approval without slowing service | ≥ 90% of approvals decided within the agreed SLA; full audit trail |
| BO-05 | Make parts consumption accurate and traceable | Inventory variance < 3%; ≥ 90% of parts identified by scan or master search |
| BO-06 | Quote and release chargeable parts at the customer site | Quotation issued on the same visit; PO-linked release within one working day |
| BO-07 | Close every visit with a customer-verified service report | ≥ 98% of completed CRM IDs have a service report and verification code |
| BO-08 | Give managers real-time operational visibility | Dashboard freshness < 1 minute; ageing and backlog visible daily |
| BO-09 | Protect personal and operational data | No PII in logs; retention policy applied; role-based access verified |
| BO-10 | Publish only approved catalogue data | 100% of published products approved; zero internal records exposed |

## 3.6 Key performance indicators

| KPI | Definition | Baseline | Target | Source |
|---|---|---|---|---|
| First-visit completion | CRM IDs completed on the first visit / all completed | To be baselined in pilot | ≥ 85% | Ticket events |
| Mean time to approval | Submitted → manager decision | To be baselined | ≤ 2 working hours | Ticket events |
| Mean time to close | CRM ID created → completed | To be baselined | ≤ 24 hours for breakdown | Ticket timestamps |
| Service-report compliance | Completed CRM IDs with report / completed | To be baselined | ≥ 98% | Attachments |
| Inventory variance | Absolute variance / closing stock | To be baselined | < 3% | Inventory ledger |
| Part master hit rate | Lines selected from master / all lines | To be baselined | ≥ 95% | Material transactions |
| Quotation turnaround | Quotation created → sent | To be baselined | Same visit | Quotation timestamps |
| PO conversion | Quotations with PO / quotations issued | To be baselined | To be agreed | Quotation/PO register |
| Duplicate-centre rate | Rejected duplicate proposals / new proposals | To be baselined | < 2% | Change requests |
| Offline recovery | Queued actions synced without loss | Not applicable | 100% | Sync log |

Baselines will be captured during the pilot; targets are release gates for R2 unless marked otherwise.

---

# 4. Scope

## 4.1 In scope

### R1 — Delivered baseline (steps 1–5)

- Android sign-in, session and role-aware field home.
- Centre photograph capture, on-device OCR, LLM extraction, correction and evidence storage.
- Address enrichment interface and verification status.
- Duplicate detection with explainable scores.
- Proposed centre creation/update, approval, rejection, return for correction, version history and audit.
- Approved centre search and detail.
- Equipment nameplate capture and extraction, model lookup and registration.
- Service tickets with type, approval-rule evaluation, manager approve/reject/return, lifecycle transitions and event history.
- Material master, ticket material line items with evidence, proposed/approved inventory ledger and balances.
- Owner-code issue and verification with expiry and attempt limits.
- Completion gate, feedback and equipment service history.
- Operations dashboard: centre approvals, tickets, inventory decisions, centre master, submissions and evidence.
- Notification outbox, audit log and idempotency.

### R1.1 — Process parity (next release)

- CRM ID as the single business identifier on every surface.
- Complete ticket-type catalogue: Breakdown, PMS, AMC, New Installation, Sales, Survey, Ad-hoc, Business development, Other.
- Ticket creation by CRM ID, by city, without equipment (PMS), for survey and for new installation.
- Job status: Parts Request, Incomplete, Complete; reason and follow-up.
- Engineer assignment and reassignment.
- Visit observations in text and voice.
- Service report upload/generation and replacement photographs.
- Customer-held six-digit verification code.
- Address auto-fill from existing master or coordinates, with dashboard correction.
- Role-based visibility of CRM IDs, materials and related records.

### R1.2 — Inventory and commercial

- Part master with part number, description, image, barcode and category.
- Material availability lists: new for replacement, used/collected, by location.
- Barcode scanning in the Android app.
- Material inventory dashboard.
- Quotation creation at site, GST calculation, PDF, email to customer.
- Customer PO capture and parts release.
- Quotation/PO register and status.
- Configurable approval workflow for CRM ID, quotation and material.

### R2 — Assurance and administration

- Reports and exports (Chapter 12).
- Audit-trail viewer.
- Push/SMS/email notification delivery and acknowledgement.
- Offline queue and conflict handling for the v1 flow.
- Dashboard administration: users, roles, teams, ticket types, approval rules, templates, material categories, quotation templates, retention.
- Bulk import of masters and opening balances.

### R3 — Optional, subject to decision

- Website catalogue publication and sync.
- Billing module (invoices, payments, credit notes) if approved under D-06.

## 4.2 Out of scope

- WhatsApp Business intake, message templates, webhook handling and conversation state. Withdrawn from current scope.
- Automated medical-device control, remote diagnosis or clinical decision support.
- ERP/CRM/inventory integration until the system of record is confirmed. Local masters and ledger are the interim record.
- Warranty adjudication, contract creation and pricing policy beyond the fields required to quote.
- Payment collection, payment gateway, credit control and accounting integration.
- Public display of visits, customer contacts, verification codes or stock movements.
- iOS, tablet-specific layouts and MDM rollout.
- Electronic signature with legal validity (a captured signature image may be attached if the client requires it).
- WhatsApp/SMS marketing and customer self-service.

## 4.3 Assumptions

1. Anita will provide a current extract of centres, installed equipment, models, materials, opening stock and open CRM IDs for migration.
2. Anita will provide the quotation template, service-report format, GST rates, HSN/SAC codes, terms and conditions, and email sender identity.
3. Field devices are Android smartphones with a working camera, GPS and enough storage for offline queueing.
4. Connectivity is intermittent but available at least once per shift; offline actions sync when connectivity returns.
5. The existing CRM ID remains the business identifier; if the new system must generate IDs, Anita will approve the format.
6. Customers can receive a six-digit code by SMS, WhatsApp or a phone call to the service desk; the delivery channel will be confirmed.
7. The website/CMS owner will approve publication fields and the sync mechanism before R3.
8. English is the system language; Hindi and Marathi OCR/voice are required where configured.
9. The pilot will run with a small engineer group before full rollout.

## 4.4 Dependencies

| Dependency | Owner | Needed by |
|---|---|---|
| Master-data extract and data-quality review | Anita service operations / stores | R1.2 |
| Quotation and service-report templates; GST configuration | Anita finance / service operations | R1.1–R1.2 |
| CRM ID format and migration mapping | Anita service operations / IT | R1.1 |
| SMS/email provider and sender IDs | Anita IT | R1.1 |
| DPDP notice, consent and retention policy | Anita legal / IT | Before pilot |
| Licensed geocoder and OCR/LLM provider decision | Anita IT / Cognizant | Before production |
| Device fleet and app distribution (private Play/MDM) | Anita IT | Before pilot |
| Website CMS access and publication owner | Anita marketing | R3 |

## 4.5 Constraints

- The platform must work on the existing Android device fleet and intermittent networks.
- Customer-facing documents must carry Anita's branding, GST details and authorised signatory.
- Personal data (photographs, GPS, contacts, voice) is subject to India's DPDP Act and Anita's retention policy.
- The existing legacy app remains the operational reference until R1.1 is accepted; both must not be used for the same job in parallel.
- Release dates and effort require estimation after D-01 to D-06 are answered.

---

# 5. Stakeholders, roles and access

## 5.1 Stakeholders

| Stakeholder | Interest | Involvement |
|---|---|---|
| Business owner | Service revenue, customer satisfaction, cost to serve | Approves scope, priorities and UAT |
| Service operations head | Engineer productivity, SLA, escalation | Owns process, ticket types, approval matrix |
| Reporting managers / supervisors | Queue, assignment, approvals, team performance | Daily dashboard users; UAT |
| Field service engineers | Fast capture, offline use, clear next action | Daily app users; pilot group |
| Master-data administrator | Centre, address and model quality | Approves proposals; resolves duplicates |
| Inventory / stores | Stock accuracy, part identification, returns | Owns part master and stock policy |
| Finance / commercial | Quotation, GST, PO, billing | Approves quotation rules and templates |
| Website / content administrator | Approved catalogue publication | Owns public fields and CMS |
| System administrator | Users, roles, integrations, audit, retention | Owns configuration and security |
| Customer / hospital owner | Service evidence and verification | Provides the six-digit code; no system login |
| Anita IT | Devices, network, integrations, security | Infrastructure and provider decisions |
| Cognizant delivery | Analysis, build, test, support | Delivers releases and evidence |

## 5.2 System roles

| Role | Code (current) | Responsibilities | Mobile access | Dashboard access |
|---|---|---|---|---|
| Field service engineer | `field_visitor` | Capture centres, equipment and visits; record observations, parts and quotations; complete with evidence and code | Full field app | None (field only) |
| Reporting manager / supervisor | `reporting_manager` | Assign and reassign work; approve/reject/return CRM IDs; monitor team | Ticket decisions | Team queue, tickets, reports |
| Master-data administrator | `master_data_admin` | Approve centre/address/model changes; resolve duplicates | None | Centre and model master, approvals |
| Inventory / stores user | `inventory_user` | Maintain part master; approve material movements; reconcile stock | Material lookup (optional) | Inventory, balances, reports |
| Finance / commercial approver | **New — to confirm** | Approve quotations and discounts; monitor PO conversion | None | Quotations, PO register |
| Website / content administrator | `website_admin` | Approve publishable catalogue fields; monitor sync | None | Catalogue only |
| System administrator | `system_admin` | Users, roles, teams, configuration, audit, retention, integrations | None | All administrative screens |
| Customer / owner | **External** | Receive and provide the verification code; receive service report | No login | No access |

A user may hold more than one role. The system resolves all roles for the phone number and grants the union of permissions; the dashboard must show only the modules the role permits.

## 5.3 Access principles

1. **Least privilege.** A role receives the minimum data and actions needed for its work.
2. **Scope by relationship.** A field engineer sees CRM IDs they created or are assigned; a manager sees their team; inventory sees all stock; administrators see all records; website administrators see catalogue records only.
3. **Server-side enforcement.** The API enforces scope; hiding a menu is not a control.
4. **No customer access.** Customers do not receive accounts; the six-digit code and the service report are the only customer-facing artifacts.
5. **Audited administration.** Role, team and permission changes are audited with before/after values.
6. **Deactivation, not deletion.** Users are suspended, preserving history and audit references.

## 5.4 Approval authority matrix

| Object | Initiator | Approver(s) | Escalation | Evidence retained |
|---|---|---|---|---|
| New centre | Field engineer | Master-data admin or reporting manager | Service operations head | Photos, OCR text, proposed values, duplicate candidates, decision |
| Centre update | Field engineer | Master-data admin | Service operations head | Before/after values, reason, decision |
| CRM ID (ticket) | Field engineer | Reporting manager if the ticket type/rule requires it | Service operations head | Type, reason, location, photos, decision |
| Material movement | Field engineer | Inventory user | Stores head / service operations | Part, quantity, status, slip, decision |
| Quotation | Field engineer / commercial | Reporting manager and finance approver above threshold | Business owner | Lines, GST, discount, decision |
| PO and parts release | Commercial / stores | Finance approver (value), inventory (stock) | Business owner | PO document, value, quotation link, release |
| Survey / New Installation | Field engineer | Reporting manager; master-data admin for new centre | Service operations head | Survey/installation data, approval, created master records |
| Catalogue publication | Website admin | Website owner / marketing | Business owner | Approved fields, publication flag, sync log |

Thresholds for quotation and discount approval are a business decision (OQ-10) and must be configurable.

---

# 6. End-to-end business process

## 6.1 Process overview

```
 S1 Access & identity
      │
      ▼
 S2 Centre & address master ──► approval ──► approved centre
      │
      ▼
 S3 Equipment & installed base ──► model master ──► approved asset
      │
      ▼
 S4 CRM ID creation ──► approval ──► assigned engineer
      │
      ▼
 S5 Visit execution ──► observations ──► parts request ──► quotation ──► PO
      │                                                        │
      ▼                                                        ▼
 S6 Completion ──► service report ──► customer code ──► Close Job
      │
      ▼
 S7 Feedback & customer communication
      │
      ▼
 S8 Reporting, catalogue & administration
```

| Stage | Purpose | Primary actor | System output | Approval |
|---|---|---|---|---|
| S1 Access and identity | Authenticate the user and resolve role, team and data scope | Engineer, manager, admin | Session, role claims | None |
| S2 Centre and address | Create or update the customer site and address master | Engineer, master-data admin | Proposed or approved centre | Yes for new/update |
| S3 Equipment and installed base | Record the machine, serial and model at the centre | Engineer, master-data admin | Approved equipment record, model link | Model review if unknown |
| S4 CRM ID creation | Raise the service job with type, reason and assignment | Engineer, manager | CRM ID, approval state, assignment | Per rule |
| S5 Visit execution | Capture observations, parts, quotation and customer PO | Engineer, manager, stores, finance | Observations, material lines, quotation, PO | Material, quotation, PO |
| S6 Completion | Prove the work, obtain customer verification and close | Engineer, customer | Service report, photos, verification record, completed CRM ID | Completion gate |
| S7 Feedback and communication | Capture satisfaction and send brochure/thanks | Engineer, customer | Rating, comment, outbound message | None |
| S8 Reporting and administration | Monitor operations, publish catalogue, configure the system | Managers, admins | Reports, exports, catalogue, audit | Per object |

## 6.2 Stage detail

### S1 — Access and identity

- The engineer signs in with the registered phone number and password; the API returns a JWT with roles and team.
- The app restores the session on launch; an expired or revoked token returns the user to sign-in without exposing data.
- The dashboard uses an HTTP-only session cookie; the BFF holds the service key.
- A deactivated user cannot sign in; existing sessions are rejected on the next request.
- Every action is attributed to the authenticated user; the app never sends an actor identity in the body.

### S2 — Centre and address master

- The engineer photographs the signboard or service card; on-device OCR runs first, with a server OCR fallback.
- The app creates a submission with a client message ID, phone, capture time, location (if available) and OCR text; the original image is uploaded as evidence.
- The API extracts owner, phone, centre name, services, hours and address fields; it returns warnings, auto-fixes and missing fields.
- The engineer corrects values, confirms the location and requests duplicate matching.
- If a duplicate is found, the engineer reviews the existing centre and either abandons the duplicate or requests an update.
- A new centre or an update becomes a **proposal**; it does not change the approved master until a reviewer decides.
- Approval creates or updates the centre and address, increments the version and writes audit and notification records.
- Rejection closes the proposal with a reason; return for correction lets the engineer amend and resubmit.

### S3 — Equipment and installed base

- From an approved centre, the engineer selects an existing machine or captures a nameplate.
- Extraction proposes make, model and serial; the engineer confirms or corrects them.
- If the model is not in the master, the engineer searches approved models or records model text; unmatched models are flagged for master-data review.
- Serial numbers are checked for duplicates within the centre; a duplicate requires confirmation and review.
- Saving the equipment links it to the centre, model and nameplate evidence.
- An installation creates the equipment record as part of completion, with install date, serial, model and warranty where available.

### S4 — CRM ID creation

- The engineer chooses a creation path: by existing CRM ID, by city → hospital → machine, from a centre's equipment list, as a PMS job without equipment, as a survey, as a new installation, or as a sales visit.
- The engineer selects the ticket type and enters a mandatory reason for the visit.
- The system checks for an open CRM ID on the same machine and type and warns before creating a duplicate.
- Approval rules evaluate the ticket type, centre/contract, material and quotation thresholds; if approval is required the CRM ID enters `pending_approval`, otherwise it is immediately `approved`.
- The manager may assign or reassign an engineer; the assigned engineer is notified and sees the CRM ID in their queue.
- The CRM ID is immutable and is used on every screen, report, email, service report and customer communication.

### S5 — Visit execution

- The engineer starts the visit, which records the start time and location.
- Observations are captured as text and optionally voice, with photos before and after the work.
- If parts are needed, the engineer sets job status **Parts Request**, records the required parts, and optionally prepares a quotation.
- Material lines are added from the inventory master (search, scan or availability list), with status, quantity, unit, reason and evidence.
- Chargeable parts require a quotation with GST; the quotation is approved per the configured threshold, sent to the customer by email, and tracked until a PO is received.
- Parts are released only against an approved quotation and a recorded PO, or under an approved warranty/AMC exception with a reason.
- Inventory approval updates the stock ledger; the engineer sees the status of each line.
- The engineer can set job status **Incomplete** with a reason and follow-up date, or **Complete** when the work is finished.

### S6 — Completion and verification

- The engineer uploads or generates the service report in Anita's format, including observations, work done, parts, readings/checklist, photos and signatures where required.
- Replacement photographs are attached as completion evidence.
- Before completion the system validates: job status Complete; completion notes; service report; replacement photos; all material movements decided; manager approval where required; customer verification.
- The customer or service centre provides a six-digit code through the agreed channel. The engineer enters it; the code is validated against the CRM ID, expiry and attempt limit.
- On success the CRM ID becomes `completed`, equipment history is appended, and the customer and manager are notified.
- **Close Job** is the explicit user action that performs this gate; it must never be a silent status change.

### S7 — Feedback and communication

- After completion the customer feedback request is recorded (rating 1–5 and optional comment).
- The system sends a thank-you and the equipment brochure to the customer contact through the configured channel.
- Feedback is visible to managers; it does not reopen the CRM ID.
- If feedback is mandatory before closure, this is configured as a completion gate; the default is feedback after completion.

### S8 — Reporting, catalogue and administration

- Managers see ageing, backlog, approval turnaround, engineer load, first-visit completion and repeat failures.
- Stores see availability, consumption, returns, damage and variance.
- Finance sees quotations, PO conversion and pending approvals.
- Administrators maintain users, roles, teams, ticket types, approval rules, templates and retention.
- The website receives only approved, publishable catalogue fields; internal records never enter the export.

## 6.3 CRM ID lifecycle

The CRM ID is the business identifier of one service job. It is created once, never reused, and remains readable after closure. Its internal UUID is an implementation detail and must not be shown to users.

| Status | Meaning | Set by | Allowed next status |
|---|---|---|---|
| Draft | Created locally or on the server but not submitted | Engineer | Submitted, Cancelled |
| Submitted | Sent for triage or approval routing | Engineer / system | Pending approval, Approved, Cancelled |
| Pending approval | Waiting for a manager or rule-based approver | System | Approved, Awaiting information (returned), Rejected, Cancelled |
| Approved | Cleared to start work; may be assigned | Manager / system | In progress, Cancelled |
| In progress | Engineer has started the visit | Engineer | Awaiting information, Completed, Cancelled |
| Awaiting information | Parts requested, customer unavailable, returned for correction or another blocker | Engineer / manager | In progress (resume), Pending approval (resubmit), Cancelled |
| Completed | Work finished, verified and closed | Engineer / system | Terminal |
| Rejected | Approval refused; no work may proceed | Approver | Terminal |
| Cancelled | Withdrawn before completion | Engineer / manager | Terminal |

**Return for correction** is an approval outcome, not a ticket status: the approval state becomes `returned`, the CRM ID is editable, and resubmission returns it to `pending_approval`. Rejection is terminal and requires a new CRM ID if work is still needed.

**Transition rules**

- Only an `approved` or `submitted` CRM ID can start.
- Only an `in_progress` CRM ID can be completed.
- A CRM ID in `pending_approval` cannot be started or completed.
- A completed or cancelled CRM ID cannot be edited; corrections are made through a new linked CRM ID or a manager amendment with audit.
- Every transition writes a ticket event with actor, time, from/to status and comment.
- Invalid transitions return a conflict error with the allowed next actions.

## 6.4 Job status and parts requests

Job status describes the field outcome independently of the approval lifecycle. It is mandatory at completion.

| Job status | When used | Required fields | Effect on CRM ID |
|---|---|---|---|
| Parts Request | Parts are required before the job can continue | Part lines, reason, expected date; optional quotation | CRM ID moves to `awaiting_information`; parts release tracked |
| Incomplete | Work could not be finished (site not ready, customer unavailable, further visit needed) | Reason, follow-up date, next action | CRM ID remains open; manager alerted |
| Complete | Work is finished and ready for the completion gate | Completion notes, service report, replacement photos | Enables `Close Job` |

A parts request must not silently close the job. It remains open until the parts are issued and the engineer resumes, or the request is cancelled with a reason. Ageing parts requests appear on the manager dashboard (RS-08).

## 6.5 Ticket type catalogue

The catalogue below is **proposed** and requires confirmation under D-01. It reconciles the v1.0 list, Anita's current app and the demo feedback.

| Ticket type | Purpose | Centre required | Equipment required | Approval default | Customer code | Completion evidence |
|---|---|---|---|---|---|---|
| Breakdown | Repair a machine that has failed | Yes | Yes | Yes | Yes | Service report, replacement photos, code |
| PMS / Preventive maintenance | Scheduled maintenance, with or without a specific machine | Yes | Optional | Yes (configurable) | Yes | Service report, checklist, code |
| AMC visit | Contracted maintenance visit | Yes | Yes | Configurable by contract | Yes | Service report, checklist, code |
| New Installation | Install a new machine for an existing or new client | Yes (existing or new) | New record | Yes | Yes | Installation report, photos, serial/model, code |
| Sales visit | Sales or relationship visit; opportunity capture | Yes | Optional | Configurable | Proposed: No | Visit notes; no service report unless configured |
| Survey | Site survey for an existing or new hospital | Yes (existing or new) | Optional | Yes | Proposed: No | Survey form/report and photos |
| Ad-hoc service | One-off service not covered by a contract | Yes | Optional | Yes | Yes | Service report, code |
| Business development | New business development visit | Yes | Optional | No (current seed) | Proposed: No | Visit notes |
| Other | Configurable catch-all | Configurable | Configurable | Yes | Configurable | Configurable |

Each ticket type also defines: the checklist, mandatory fields, whether a quotation is required, whether a PO is required for parts, the approval rule, the default SLA and whether the customer code is required. These are configuration, not code (FR-036, FR-060).

## 6.6 Creation paths

| Path | Entry point | Required data | Outcome |
|---|---|---|---|
| By CRM ID | Search an existing CRM ID | CRM ID, centre, machine, reason, type | CRM ID linked to existing customer and machine |
| By city | City → hospital → machine | City, hospital, machine, reason, type | CRM ID created for an existing centre/machine, or a link to create the centre |
| From centre | Approved centre → equipment list | Centre, equipment, reason, type | CRM ID for that asset |
| PMS without equipment | Centre → "Create a ticket without equipment" | Centre, type, reason | CRM ID with no equipment link (FR-044) |
| Survey — existing | Survey → Existing | Hospital search, machine, city, reason | Survey CRM ID linked to the centre |
| Survey — new | Survey → New | Hospital name, machine, city, contact details, photos | Survey CRM ID plus proposed centre |
| New installation — existing | New Installation → Existing | Client/centre, machine, city, reason | Installation CRM ID linked to the centre |
| New installation — new | New Installation → New | Client name, machine, city, contact details | Installation CRM ID plus proposed centre/equipment |
| Sales visit | Ticket Type → Sales | Centre/client, purpose, follow-up | Sales CRM ID, no equipment required |

All paths validate mandatory fields, warn on an open CRM ID for the same machine and type, capture location and timestamp, and evaluate approval rules before returning the new CRM ID.

## 6.7 Evidence, time and location rules

| Rule | Requirement |
|---|---|
| Time | Store server received time, device capture time, user-reported visit time and completion time separately. All timestamps are UTC; the UI displays IST. |
| Location | Capture latitude, longitude and accuracy where available. Never invent a missing location; allow manual address confirmation and mark the source. |
| Photographs | Store the original image with MIME check, size cap, upload time and linked record. Thumbnails may be derived; originals are retained. |
| Evidence types | Centre photo, serial/nameplate photo, material slip, completion evidence, replacement photo, service report, quotation/PO document, voice note. |
| Immutability | Original evidence is never edited or overwritten. Corrections create a new version or a new attachment. |
| Retention | Retention is per evidence type and configured (NFR-02). Deletion requires authorisation and audit. |
| Offline | Queued evidence keeps its capture time and a client message ID; sync must be idempotent and must not duplicate records. |

## 6.8 Exception flows

| Exception | System behaviour | User action |
|---|---|---|
| Unreadable photograph | Extraction returns warnings and missing fields; the image is retained | Retake, correct manually or abandon the submission |
| No GPS in photo | Location is marked unavailable; no coordinate is invented | Share device location or confirm the address manually |
| Duplicate centre | Candidate list with score and reasons; no silent overwrite | Open the existing centre, request an update or abandon |
| Unknown model | Model text is recorded and flagged for review | Search approved models or request a new model |
| Part not in master | Line cannot be added against a stock item | Search again, scan, or request a new part from stores |
| Barcode not recognised | Scan result is shown as unknown | Search by name/part number or request master-data review |
| Insufficient stock | Availability is shown; issue is blocked or requires stores override | Raise a request or quotation; wait for stock |
| Quotation rejected | CRM ID continues if the work is non-chargeable; parts not released | Revise the quotation or escalate |
| PO not received | Parts remain unreleased; job status can be Parts Request | Follow up with the customer; record the PO when received |
| Code invalid or expired | Attempt is logged; completion is blocked | Request a new code; manager override only with reason and audit |
| Customer unavailable | Job status Incomplete with reason and follow-up date | Reschedule and create a follow-up CRM ID |
| Offline during capture | Draft and evidence queue locally; sync retries | Continue; resolve conflicts at sync |
| Approval timeout | CRM ID remains pending; ageing alert to the manager | Escalate or remind the approver |
| Service-report template missing | Completion cannot require an unavailable format | Attach the signed report or use the approved fallback |

---

# 7. Functional requirements

## 7.1 Conventions and changes from v1.0

The 36 v1.0 requirements are retained. Where v2.0 changes their wording, the ID is marked **(revised)** and the change is listed below. New requirements use FR-037 onward.

| Requirement | Change in v2.0 | Reason |
|---|---|---|
| FR-013 | Nameplate evidence must link to the equipment record, not only the submission | Solution finding G-18 |
| FR-016 | Model master administration must be available in the dashboard | Solution finding G-16 |
| FR-017 | Ticket types expanded to the full catalogue, with per-type rules | D-01, demo, reference app |
| FR-018 | Creation paths include by CRM ID, by city, without equipment, survey and installation | Reference app, demo #14 |
| FR-019 | Approval rules extend to material quantity/value and quotation value/discount | Demo #15 |
| FR-022 | Adds job status, assignment, cancellation and reopen rules | Reference app |
| FR-024 | Adds part number/description/image and the five material statuses | Demo #3, #4 |
| FR-025 | Defines stock direction per status and signed adjustments | Demo #4, solution finding G-15 |
| FR-027 | Code is customer-held and never displayed to the engineer before verification | Demo #11, solution finding G-05 |
| FR-028 | Completion gate includes job status, service report and replacement photos | Demo #10, #12 |
| FR-029 | Clarifies completion versus feedback closure and brochure delivery | v1.0 inconsistency |
| FR-030 | Adds quotation, PO, job status and engineer filters | New scope |
| FR-036 | Configuration covers ticket types, quotation templates, approval workflows and retention | New scope |
| FR-034 | Exception handling extends to parts, barcodes, offline and commercial failures | New scope |

## 7.2 Access, users and roles

| ID | Requirement | Priority | Source | Status |
|---|---|---|---|---|
| FR-002 | The system shall map a phone number to an authorised user and role set, or start a controlled registration and verification flow. One phone may hold multiple roles; the union of permissions applies. | Must | v1 §6 | Implemented |
| FR-037 | The system shall enforce role- and relationship-based visibility for CRM IDs, materials and related information: engineers see records they created or are assigned; managers see their team; inventory users see all stock; administrators see all records; website administrators see catalogue data only. Dashboard navigation and API responses shall apply the same scope. | Must | Demo #13 | Partial |
| FR-038 | Authorised administrators shall create, edit, deactivate and re-activate users; assign roles, teams and managers; reset passwords; and view last sign-in. A dashboard screen shall replace CLI-only provisioning, and every change shall be audited. | Must | v1 FR-036 | Partial |
| FR-039 | A manager shall assign a CRM ID to an engineer and reassign it with a mandatory reason. The system shall notify both engineers, retain assignment history and update each engineer's queue. Field engineers shall not reassign work to themselves unless the configuration allows it. | Must | Reference app | Planned |

## 7.3 Centre and address master

| ID | Requirement | Priority | Source | Status |
|---|---|---|---|---|
| FR-001 | The system shall receive centre photographs and structured intake from the Android app, associating each record with the sender, a client-generated message ID, received time and workflow. | Must | v1 §6 | Implemented |
| FR-003 | The system shall store the original image or a secure file reference with upload metadata, message ID and linked record ID. | Must | v1 §6 | Implemented |
| FR-004 | The system shall capture GPS coordinates and timestamp from image metadata or a device location share. It shall not assume every image contains GPS, and missing location shall be recorded as unavailable. | Must | v1 §6 | Implemented |
| FR-005 | The system shall suggest district, locality, post office, post-office name and PIN using a configured address/geocoding source, and mark every suggested value as unverified until confirmed. | Must | v1 §6 | Partial |
| FR-006 | The system shall extract owner name, contact number, centre name, services, working hours/slot, visit date/time and address fields from the centre photograph where legible. | Must | v1 §6 | Implemented |
| FR-007 | The system shall present extracted fields to the engineer and allow correction before submission; corrections shall be stored with the original extracted values. | Must | v1 §6 | Implemented |
| FR-008 | The system shall keep extracted submissions separate from approved master data until review and approval are complete. | Must | v1 §6 | Implemented |
| FR-009 | The system shall search for duplicate centres using configurable name, phone, address, PIN, coordinates and centre-code rules, returning explainable scores and reasons. | Must | v1 §6 | Implemented |
| FR-010 | For a likely match, the system shall show the existing details and allow the engineer to request an update. It shall retain prior values, requester, timestamps and the reviewer decision, and apply changes only after approval. | Must | v1 §6 | Partial |
| FR-011 | The system shall maintain a reusable address master with a unique ID and structured fields, linked to centres, equipment and visits where practical. | Must | v1 §6 | Implemented |
| FR-012 | The system shall maintain a unique centre ID with name, owner/contact, phones, address link, coordinates, services, hours, status and audit history. | Must | v1 §6 | Implemented |
| FR-040 | When a centre already exists, the app shall pre-fill address and contact fields from the approved master. For a new centre, it shall pre-fill district, locality, post office and PIN from device coordinates or the entered PIN. Authorised dashboard users shall be able to correct address fields after capture, with the correction recorded as a change request. | Must | Demo #16 | Partial |
| FR-041 | The app shall support voice-to-text for address fields and other text inputs, with on-screen review and explicit confirmation before save. Voice shall be optional; the engineer must always be able to type. Transcripts and any retained audio shall follow the privacy and retention rules. | Must | Demo #17 | Planned |

## 7.4 Equipment and installed base

| ID | Requirement | Priority | Source | Status |
|---|---|---|---|---|
| FR-013 (revised) | The system shall accept and store an equipment nameplate, serial-number or service-tag photograph against the ticket **and** the equipment record, so the evidence can be retrieved from the asset history. | Must | v1 §6 | Partial |
| FR-014 | The system shall extract visible serial number, make and model from the nameplate and ask the engineer to confirm the result before saving. | Must | v1 §6 | Implemented |
| FR-015 | If model details are missing or unclear, the system shall offer searchable approved models and manual model text, and flag unknown models for master-data review. | Must | v1 §6 | Implemented |
| FR-016 (revised) | The system shall maintain a model master with model ID, product code/name, brand/make, product family, active status, public description and website publication fields. Authorised users shall be able to create and edit models in the dashboard. | Must | v1 §6 | Partial |

## 7.5 CRM ID and ticket management

| ID | Requirement | Priority | Source | Status |
|---|---|---|---|---|
| FR-017 (revised) | The system shall provide a configurable ticket-type catalogue including at minimum Breakdown, PMS/Preventive maintenance, AMC, New Installation, Sales, Survey, Ad-hoc service, Business development and Other. Each type shall define whether a centre and equipment are required, whether approval is required, the checklist and completion evidence, whether a quotation or PO is required and whether customer verification is required. | Must | v1 §6, demo, reference app | Partial |
| FR-018 (revised) | The system shall create a unique CRM ID linked to the centre, optional equipment, engineer, ticket type, reason, photos, location and timestamps. Creation shall support existing CRM ID, city → hospital → machine, centre → equipment, PMS without equipment, survey, new installation and sales visit paths. | Must | v1 §6, reference app | Partial |
| FR-019 (revised) | The system shall evaluate configurable approval rules at ticket creation and at material/quotation release, based on ticket type, centre/contract, material category, quantity or value, quotation value or discount, and requester role. Rules and approvers shall be configurable without code change. | Must | v1 §6, demo #15 | Partial |
| FR-020 | The system shall provide an approval queue showing ticket details, photos, proposed changes, history and comments, and shall support approve, reject and return-for-correction. | Must | v1 §6 | Implemented |
| FR-021 | The system shall notify the engineer and manager about submission, approval, rejection, correction, completion, verification failure and parts status through configured channels. | Must | v1 §6 | Partial |
| FR-022 (revised) | The system shall support the statuses Draft, Submitted, Pending approval, Approved, In progress, Awaiting information, Completed, Rejected and Cancelled; enforce valid transitions; record every event; support cancellation with a reason; and expose the current job status (Parts Request, Incomplete, Complete). | Must | v1 §6, reference app | Partial |
| FR-042 | The system shall use the **CRM ID** as the single business identifier for a service job on the app, dashboard, reports, exports, emails, notifications and service report. It shall be unique, immutable, never reused, displayed without an internal prefix, and searchable. Internal UUIDs and legacy ticket codes shall not be shown as the primary identifier. | Must | Demo #1 | Planned |
| FR-043 | The app shall create a CRM ID by searching an existing CRM ID or by selecting city → hospital → machine, in addition to creation from a centre. Both paths shall pre-fill all known fields and require a reason. | Must | Reference app | Planned |
| FR-044 | The system shall create a PMS ticket (CRM ID) without associating it with an equipment record. The centre is still required, and the type-specific completion and approval rules apply. | Must | Demo #14 | Partial |
| FR-045 | The system shall support a Survey workflow with Existing and New tabs. Existing shall search by hospital name, machine and city; New shall capture hospital details, contact and photos. Both shall request approval and produce a survey CRM ID and, for a new site, a proposed centre. | Must | Reference app | Planned |
| FR-046 | The system shall support a New Installation workflow with Existing and New client tabs. New shall capture client name, machine, city and contact details and propose a centre. On completion, the equipment record shall be created or updated with serial, model and installation date. Both paths shall request approval. | Must | Reference app | Planned |
| FR-047 | The system shall record job status as Parts Request, Incomplete or Complete. Parts Request shall capture the required parts, reason and expected date, keep the CRM ID open and expose ageing. Incomplete shall require a reason and follow-up date. Complete shall enable the completion gate. | Must | Reference app | Planned |
| FR-049 | The system shall search and filter CRM IDs by CRM ID, hospital/centre name, city, machine/model, engineer, ticket type, status, approval state and date range on both the app and the dashboard. | Must | Reference app, v1 FR-030 | Partial |

## 7.6 Visit execution and observations

| ID | Requirement | Priority | Source | Status |
|---|---|---|---|---|
| FR-048 | The system shall capture visit observations as structured text and optional voice, timestamped and linked to the CRM ID, equipment and engineer. Voice notes shall be transcribed, shown for confirmation and editable before save; the original audio reference and transcript shall be retained per policy. Observations shall appear in the service report and equipment history. | Must | Demo #9, #17, reference app | Partial |

## 7.7 Materials and inventory

| ID | Requirement | Priority | Source | Status |
|---|---|---|---|---|
| FR-023 | The system shall accept photographs of issue slips and of used, damaged, returned or replaced materials, with upload timestamps and ticket links. | Must | v1 §6 | Implemented |
| FR-024 (revised) | Material line items shall capture the part number, description, quantity, unit, material status (Used, Damaged, Returned, Replaced, Adjusted), reason, evidence, stock location and submitting user. Part details shall come from the inventory master, not free text. | Must | v1 §6, demo #3, #4 | Partial |
| FR-025 (revised) | The system shall maintain a traceable inventory ledger and change stock only when a movement is approved. Used, Damaged and Replaced shall decrease stock; Returned shall increase stock; Adjusted shall support either direction with a mandatory reason and approval. Balances shall be available by material, category and stock location, and negative stock shall be blocked unless an authorised override is recorded. | Must | v1 §6, demo #4 | Partial |
| FR-050 | The app and dashboard shall display available materials by name, tag/category and part number, with separate views for **New for replacement** and **Used/Collected**, showing on-hand and proposed quantities for the engineer's stock location. | Must | Demo #2 | Planned |
| FR-051 | The inventory master shall hold part number, description, category, unit, image, barcode, stock locations, minimum level and active status. Selecting a part shall auto-populate its description, unit and image instead of requiring manual entry. | Must | Demo #3 | Planned |
| FR-052 | The app shall display the part image in the material list and the selected-part view to help the engineer identify the correct spare. | Should | Demo #3 | Planned |
| FR-053 | The app shall scan a barcode or QR code with the device camera and retrieve the matching part from the inventory master. If no match exists, it shall show a clear not-found state and offer search or a master-data request; manual part-number entry shall not be the primary path. | Must | Demo #5 | Planned |
| FR-054 | The dashboard shall provide a material inventory view with availability by location, proposed and approved movements, consumption, returns, damage, adjustments, minimum-level alerts and export. | Must | Demo #8 | Partial |

## 7.8 Quotation and purchase order

| ID | Requirement | Priority | Source | Status |
|---|---|---|---|---|
| FR-055 | The engineer shall create a quotation at the customer site from the CRM ID, with service and part lines, quantity, rate, discount, applicable GST (CGST/SGST or IGST by place of supply), totals and terms. The quotation shall be saved with a unique number and status (Draft, Issued, Accepted, Rejected, Expired). | Must | Demo #6 | Planned |
| FR-056 | The system shall email the quotation to the customer contact from the CRM ID, record the sender, recipient, time and delivery result, and allow resend. | Must | Demo #6 | Planned |
| FR-057 | The system shall capture the customer purchase order (number, date, value, document image) against the quotation and release the quoted parts only when the quotation and PO are approved. Without a PO, parts shall be released only under an approved warranty/AMC exception with a reason. | Must | Demo #6 | Planned |
| FR-058 | The system shall generate the final quotation as a PDF using Anita's approved template, including logo, GST details, HSN/SAC, tax breakup, amount in words and authorised signatory. | Must | Demo #7 | Planned |
| FR-059 | The system shall maintain a quotation and PO register with filters by customer, centre, CRM ID, engineer, date, value and status, and shall show conversion from quotation to PO. | Must | Demo #6 | Planned |
| FR-060 | The system shall provide a configurable approval workflow for CRM IDs, quotations and materials, including sequential approvers, value/discount thresholds, delegation and audit. The workflow shall be editable by an administrator without code change. | Must | Demo #15 | Partial |
| FR-061 | If approved, the system shall provide a billing module covering tax invoices, payment status, credit notes and outstanding balances linked to quotations and POs. Scope, GST invoicing, numbering and accounting integration require a business decision. | Could | Demo #18 | Decision |

## 7.9 Completion, verification and service report

| ID | Requirement | Priority | Source | Status |
|---|---|---|---|---|
| FR-027 (revised) | At completion the system shall require a six-digit verification code provided by the customer or service centre, not generated for or displayed to the engineer. The code shall be bound to the CRM ID, centre and expiry, stored only as a hash, limited by attempts, and never exposed in logs, notifications or the engineer's screen before entry. | Must | v1 §6, demo #11 | Partial |
| FR-028 (revised) | The system shall prevent completion when job status is not Complete, completion notes, the service report, replacement photographs, material approvals, manager approval or customer verification are missing, and shall explain each outstanding item with the next action. | Must | v1 §6, demo #10, #12 | Partial |
| FR-062 | The engineer shall upload the service report and replacement photographs as completion evidence. The service report may be generated by the system or uploaded as a signed document; replacement photographs shall be separate from the general visit photos. | Must | Demo #10 | Partial |
| FR-063 | The system shall generate the visit/service report as a PDF in Anita's approved format on completion, containing CRM ID, customer/centre, machine and serial, complaint, observations, work done, parts, readings/checklist, engineer, times, photos and customer acknowledgement. The generated report shall be stored against the CRM ID and downloadable from the dashboard. | Must | Demo #12 | Planned |
| FR-064 | The app shall provide an explicit **Close Job** action. It shall run the completion gate, show the outstanding items, require the customer code, record the outcome (Complete/Incomplete with reason) and notify the customer and manager. Closing shall be audited and shall not be reversible without a manager amendment. | Must | Reference app | Partial |

## 7.10 Feedback and equipment history

| ID | Requirement | Priority | Source | Status |
|---|---|---|---|---|
| FR-026 | The system shall append each service visit, purpose, work summary, material use, attachments, approval and completion timestamp to the equipment history. | Must | v1 §6 | Implemented |
| FR-029 (revised) | After completion the system shall record customer feedback (rating 1–5 and optional comment), send a thank-you and the equipment brochure to the customer contact through the configured channel, and keep feedback visible to managers. Feedback shall not change the completed status; if Anita requires feedback before closure, it shall be a configurable gate. | Must | v1 §6 | Partial |

## 7.11 Dashboard, reports and audit

| ID | Requirement | Priority | Source | Status |
|---|---|---|---|---|
| FR-030 (revised) | The dashboard shall filter visits, CRM IDs, quotations and material data by date, district, centre, engineer, model, ticket type, job status, approval state, quotation/PO status and stock location. Filters shall be combinable and exportable. | Must | v1 §6, demo | Planned |
| FR-035 | The system shall allow authorised users to export filtered visit, inventory, quotation and PO reports in agreed formats (PDF, Excel/CSV). | Should | v1 §6 | Planned |
| FR-065 | The dashboard shall provide an audit-trail viewer for authorised administrators, showing actor, time, action, entity, before/after values, request ID and related record. Audit rows shall be searchable and exportable and shall not be editable. | Should | v1 FR-033 | Partial |

## 7.12 Website catalogue

| ID | Requirement | Priority | Source | Status |
|---|---|---|---|---|
| FR-031 | The system shall display only approved, publishable catalogue fields on the website. It shall not expose internal visits, private phone numbers, verification codes, quotations, POs or inventory transactions. | Must | v1 §6 | Planned |
| FR-032 | The system shall provide controlled catalogue sync with last-sync status, error logging, retry and an audit of published changes. | Should | v1 §6 | Planned |

## 7.13 Administration and configuration

| ID | Requirement | Priority | Source | Status |
|---|---|---|---|---|
| FR-036 (revised) | Authorised administrators shall maintain ticket types, mandatory fields per type, checklists, approval rules and workflows, user-manager/team mapping, notification and email templates, quotation templates, material categories, stock locations, verification policy and retention settings without code change. | Should | v1 §6, demo #15 | Partial |
| FR-068 | The system shall support controlled bulk import of centres, addresses, models, equipment, materials, opening stock and open CRM IDs, with validation, a dry-run report, error rows and an audited import log. | Must | Solution review | Planned |

## 7.14 Platform, audit and notifications

| ID | Requirement | Priority | Source | Status |
|---|---|---|---|---|
| FR-033 | The system shall log creation, edits, approval decisions, inventory movements, code attempts, quotation/PO events and integration events with actor, time and before/after values. | Must | v1 §6 | Partial |
| FR-034 (revised) | The system shall handle unreadable images, missing GPS, unknown models, duplicate centres, unknown parts, insufficient stock, failed delivery, approval timeout, code failure and integration outages with a clear user message and next action. | Must | v1 §6 | Partial |
| FR-066 | The Android app shall queue captures, material lines, observations and completion actions when offline, persist them across app restarts, and sync idempotently when connectivity returns. Conflicts shall be surfaced to the engineer, never silently discarded. | Must | v1 NFR-03, solution review | Planned |
| FR-067 | The system shall deliver notifications through push, SMS and email as configured, with delivery status, retry and acknowledgement. The six-digit customer code shall use a channel the customer can access without the engineer's device. | Must | v1 FR-021, solution review | Partial |

---

# 8. Business rules

| ID | Rule | Enforcement |
|---|---|---|
| BR-01 | OCR, geocoding and voice transcription are assistive. The engineer must be able to correct every extracted value, and critical master-data changes require approval. | Extraction warnings, editable forms, change requests |
| BR-02 | Original evidence and the values submitted at capture are preserved for audit, subject to the retention policy. | Immutable attachments, submission payloads, audit log |
| BR-03 | A duplicate must never silently overwrite an approved centre, equipment or model. Updates use a change request with before/after values and version history. | Change-request workflow |
| BR-04 | Geocoded and voice-derived values are suggestions until confirmed; unavailable or low-confidence values are marked, never invented. | Verification status, warnings |
| BR-05 | Centre, equipment and CRM ID are separate entities. Many CRM IDs may relate to one machine; one CRM ID relates to one visit. | Foreign keys and ticket rules |
| BR-06 | Stock never changes because a slip, photo or voice note was uploaded. Only an approved material movement changes the ledger. | Inventory approval |
| BR-07 | Customer verification is independent of manager approval and inventory approval. The code is hashed, attempt-limited and never shown to the engineer before entry. | Verification service, delivery channel |
| BR-08 | Internal visits, contacts, quotations, POs, codes and stock movements never appear in public catalogue output. | Publication allow-list, projection |
| BR-09 | Server received time, device capture time, user-reported visit time and completion time are stored separately. All timestamps are UTC; the UI displays IST. | Schema and API |
| BR-10 | The CRM ID is the single business identifier. It is unique, immutable, never reused, human-readable and displayed on every screen, report, email and document. Internal UUIDs and legacy `TKT-` codes are not displayed as the primary identifier. | Database constraint, UI labels, document templates |
| BR-11 | The ticket type determines required fields, whether equipment is required, approval, checklist, quotation/PO, customer code and completion evidence. Changing a type after creation requires manager authority and audit. | Ticket-type configuration |
| BR-12 | PMS, Sales, Survey and Business development may exist without equipment, but always require a centre or a proposed centre. Breakdown requires an equipment record, existing or created during the visit; New Installation creates the equipment record at completion. | Validation |
| BR-13 | A Parts Request keeps the CRM ID open. It cannot be completed while parts are outstanding, and it appears in ageing reports until issued, cancelled or converted to a quotation/PO. | Job status and completion gate |
| BR-14 | Chargeable parts require an approved quotation and a recorded customer PO before release. Warranty/AMC or goodwill release requires an authorised exception with a reason and approver. | Quotation/PO workflow |
| BR-15 | Stock direction is determined by material status: Used, Damaged and Replaced decrease; Returned increases; Adjusted may increase or decrease with a mandatory reason. Negative stock is blocked unless an authorised override is recorded. | Inventory ledger |
| BR-16 | The inventory master is authoritative for part number, description, unit, image and barcode. Stock items cannot be added as free text. | Material validation |
| BR-17 | Quotation totals equal line values minus discounts plus GST. GST is split as CGST/SGST or IGST according to place of supply. Money is stored in minor units; rounding follows the approved quotation template. | Quotation calculation |
| BR-18 | Completion requires job status Complete, completion notes, service report, replacement photographs, all material movements decided, manager approval where required and customer verification. Any exception requires a manager override with a reason and audit. | Completion gate |
| BR-19 | The six-digit code expires after the configured period (default 15 minutes) and allows a configured number of attempts (default 3). Reissue resets attempts and invalidates the previous code; reissue is audited. | Verification service |
| BR-20 | Voice and OCR results must be confirmed by the user before they become business data. Audio, transcripts and photos follow the retention and consent policy. | UI confirmation, retention job |
| BR-21 | Visibility is role- and relationship-based. Engineers see their own or assigned CRM IDs, managers their team, inventory users all stock, administrators all records; customers have no system access. | API authorisation and dashboard gates |
| BR-22 | Feedback is recorded after completion, once per CRM ID. It never reopens the CRM ID. The brochure and thank-you go only to the customer contact, never to internal users. | Feedback service |
| BR-23 | Survey and New Installation master-data changes follow the centre approval workflow. A new site is not created as an approved centre merely because a survey was requested. | Change request |
| BR-24 | Every governed action writes an audit row with actor, timestamp, before/after values, reason and request ID in the same transaction. Audit rows are immutable. | Audit service |
| BR-25 | A user may hold multiple roles; the union of permissions applies, but no role may exceed its defined data scope. Separation of duties applies to quotation approval and PO release where configured. | RBAC and approval rules |

---

# 9. Data requirements

## 9.1 Logical data model

The current schema has 22 tables. The table below marks what exists and what R1.1/R1.2 must add.

| Entity | Purpose and key fields | Current state |
|---|---|---|
| User, Role, UserRole | Identity, phone, name, employee code, status, password hash, roles, last sign-in | Exists: `users`, `roles`, `user_roles` |
| Team, TeamMember | Engineer-manager mapping and assignment scope | Exists: `teams`, `team_members`; **no API or seed** |
| Submission | Raw capture record: kind, sender, message ID, OCR text, extraction, status, location, timestamps | Exists: `submissions` |
| Attachment | Evidence: kind, file reference, MIME, size, hash, linked submission/ticket, upload time | Exists: `attachments` |
| Address | Structured address, coordinates, source and verification status | Exists: `addresses` |
| Centre | Approved site: name, code, owner/contact, phones, address, coordinates, services, hours, status, version | Exists: `centres` |
| CentreChangeRequest | Proposed create/update, before/after values, requester, reviewer, decision | Exists: `centre_change_requests` |
| Model | Product/model master: product code, name, brand, family, description, publication flag | Exists: `models` |
| Equipment | Installed asset: centre, make, model, serial, asset ref, status, install date, warranty | Exists: `equipment`; nameplate link missing |
| TicketType (ServiceType) | Ticket catalogue: code, label, active, approval flag, checklist, per-type rules | Exists: `service_types`; catalogue incomplete |
| Ticket (CRM ID) | CRM ID, centre, equipment, assigned engineer, type, status, approval state, job status, reason, summary, location, timestamps | Exists: `tickets`; **CRM ID, assignment and job status missing** |
| TicketEvent | Immutable lifecycle event with actor, from/to, comment, payload | Exists: `ticket_events` |
| ApprovalRule | Rule: service type/type, condition, approver role, priority, active | Exists: `approval_rules`; **no API/seed** |
| VisitObservation | Text, transcript, audio attachment, author, timestamp, visibility | **New** |
| Material | Part master: part number, code, name, description, category, unit, image, barcode, stock locations, minimum level, active | Exists: `materials`; **part number/image/barcode/category missing** |
| InventoryTransaction | Material movement: material, ticket, status, quantity, unit, reason, evidence, stock location, approver, quotation/PO link | Exists: `inventory_transactions`; **commercial links and signed adjustment missing** |
| StockBalance | On-hand and proposed by material/location (currently computed) | Computed: `/v1/inventory/balances`; no materialised balance |
| VerificationCode | Ticket, centre, code hash, expiry, attempts, max attempts, result, verified time, delivery channel | Exists: `verification_codes`; **delivery channel missing** |
| Quotation, QuotationLine | Quotation number, CRM ID, customer, lines, discount, GST, totals, status, PDF, email log | **New** |
| PurchaseOrder, POLine | PO number, date, value, document, quotation link, approval, release status | **New** |
| ServiceReport | CRM ID, template version, generated PDF, signed upload, customer acknowledgement, times, checklist | **New** |
| Feedback | Rating, comment, submitted at, channel | Exists as ticket fields |
| NotificationOutbox | Recipient, template, payload, channel, status, attempts, next attempt, sent time | Exists; **channel and dispatcher missing** |
| AuditLog | Entity, entity ID, action, actor, before/after, request ID, timestamp | Exists: `audit_log` |
| IdempotencyKey | Scope, key, request hash, stored response, expiry | Exists |
| ImportBatch | Source, file hash, row counts, errors, status, approver | **New** (FR-068) |
| CatalogueSyncEvent | Publication batch, fields, status, error, retry count, timestamps | **New** (FR-032) |
| ExportJob | Report, filters, format, requester, status, file reference | **New** (FR-035) |
| Invoice, Payment | Billing only if FR-061 is approved | **Not designed** |

## 9.2 Relationships

- Address 1 → N Centres; Centre 1 → N Equipment; Centre 1 → N Tickets.
- Model 1 → N Equipment; Equipment 1 → N Tickets; Equipment 1 → N Observations.
- Ticket 1 → N Attachments, 1 → N MaterialTransactions, 1 → N Observations, 1 → N Quotations, 1 → 1 ServiceReport, 1 → 1 VerificationCode.
- Quotation 1 → 0..1 PurchaseOrder; PurchaseOrder 1 → N POLines; POLine 0..N → MaterialTransactions (release links).
- Ticket N → 1 User (assigned engineer) and N → 1 User (creator); both are retained.
- Every master row carries `created_at`, `updated_at`, `version` where applicable, `approved_at` and `approved_by`.

## 9.3 Data quality rules

| Data | Rule |
|---|---|
| Phone | E.164, normalised; one phone may map to one user with multiple roles |
| PIN | Six digits; validated against the address source where available |
| GSTIN | 15-character format; state code must match place of supply |
| HSN/SAC | Required on taxable quotation lines; validated against the configured list |
| Serial number | Required for Breakdown and Installation; duplicate warning within a centre; globally unique only if OQ-07 confirms |
| Part number | Unique in the inventory master; immutable after first stock movement |
| Barcode | Unique; one symbology family (to be confirmed in D-05) |
| Money | Stored in paise; no floating point; totals recomputed server-side |
| Quantity | `numeric(12,3)`, greater than zero |
| CRM ID | Unique, immutable, not reused; approved format from D-02 |
| Dates | ISO 8601; UTC storage; IST display |
| Attachments | MIME allow-list (JPEG, PNG, WebP, PDF), 10 MiB cap, SHA-256 dedupe |
| Master completeness | ≥ 95% of active centres have address, PIN, district and at least one phone |

## 9.4 Retention (proposed — confirm with Anita legal)

| Data class | Retention | Owner | Notes |
|---|---|---|---|
| Centre, address, equipment, model master | Life of the asset + 3 years | Master-data admin | Inactive records retained for history |
| CRM ID, ticket events, service reports | 8 years | Service operations | Matches service and warranty defensibility |
| Quotations, POs, invoices | 8 years | Finance | GST record-keeping |
| Photographs and evidence | 3 years after completion, or per contract | Service operations | DPDP review |
| Voice recordings and transcripts | 1 year, unless attached to a dispute | Service operations | Consent required |
| GPS and location | 1 year after completion | Service operations | Minimise precision where possible |
| Audit log | 8 years | System admin | Immutable |
| Notification payloads | 90 days | System admin | No codes or sensitive content |
| Application logs | 90 days | IT | No PII |
| Deleted user accounts | Suspended, not deleted | System admin | Retain references |

---

# 10. Non-functional requirements

| ID | Area | Requirement | Acceptance |
|---|---|---|---|
| NFR-01 | Security | Role-based access, least privilege, TLS 1.2+, Argon2id passwords, hashed verification codes, encrypted device token storage, protected service key, audit logging. | 100% of endpoints enforce authentication; no service key in the app; token storage encrypted; security review passed |
| NFR-02 | Privacy | DPDP notice, purpose limitation, consent for voice and photographs, retention schedule, access and deletion workflow, no PII in logs. | Notice live before pilot; deletion completed within 30 days of an approved request; log scan finds no PII |
| NFR-03 | Reliability | Idempotent writes, unique client message IDs, transactional outbox, offline queue, retry with backoff, no duplicate tickets or stock movements. | Replay tests pass; offline capture survives restart; zero duplicate records in a 1,000-action replay |
| NFR-04 | Performance | P95 API reads ≤ 300 ms; writes ≤ 500 ms; extraction ≤ 8 s excluding model latency; quotation PDF ≤ 5 s; barcode lookup ≤ 1 s; dashboard list ≤ 2 s. | Load test at target volume |
| NFR-05 | Usability | A new CRM ID can be created in ≤ 5 minutes; common actions reachable in ≤ 3 taps from the field home; offline status is always visible; errors state the next action. | Usability test with 8 engineers; task success ≥ 90% |
| NFR-06 | Availability and recovery | 99.5% availability during 07:00–22:00 IST; RPO ≤ 15 minutes; RTO ≤ 4 hours; continuous database archiving or 15-minute incremental backup plus a daily full backup; quarterly restore test. | Monitoring evidence; successful restore drill |
| NFR-07 | Auditability | 100% of governed actions audited with before/after, actor, reason and request ID; audit immutable for the retention period. | Sample audit reconstruction for 20 random actions |
| NFR-08 | Data quality | Validators for phone, PIN, GSTIN, HSN/SAC, serial, part number, barcode, quantity and money; duplicate matching explainable. | Validation tests; master completeness ≥ 95% |
| NFR-09 | Compatibility | The app builds with minSdk 26 (Android 8.0) and targetSdk 36; the supported pilot fleet and minimum OS version must be confirmed (OQ-28). Camera, GPS and barcode scanning must be available; the dashboard supports Chrome and Edge (last two versions) at 1280 px and above. | Device matrix passed; browser matrix passed |
| NFR-10 | Scalability | Support 500 named users, 2,000 CRM IDs per month, 100,000 attachments per year and 5-year data retention without redesign. | Volume test at 2× target for 1 hour |
| NFR-11 | Maintainability | Ticket types, approval rules, templates, categories and retention are configurable without code; API is versioned; migrations are reversible. | Change a rule in UAT without a release; migration up/down passes |
| NFR-12 | Accessibility and language | Dashboard meets WCAG 2.1 AA; field app supports English UI with Hindi/Marathi OCR and voice input; IST display. | Accessibility audit; language test |
| NFR-13 | Operability | Health and readiness endpoints; structured logs with request ID; alerting for failed syncs, outbox backlog, approval ageing and integration errors. | Runbook and alert test |

Targets marked in NFR-04 and NFR-06 are proposed; Anita must confirm them during sign-off (OQ-18). Where a target is not confirmed, the release gate uses the proposed value.

---

# 11. Integrations and dependencies

| ID | Integration | Purpose | Decision required | Status |
|---|---|---|---|---|
| IN-01 | Android distribution and push (FCM, private Play/MDM) | Deliver and update the field app; push notifications | Distribution model, version policy, device fleet | Design agreed; push not built |
| IN-02 | OCR | On-device ML Kit; server fallback (PaddleOCR candidate) | Provider, languages, confidence thresholds, cost | On-device implemented; server provider optional |
| IN-03 | LLM extraction | Structure OCR text into centre/nameplate fields | Provider, model, data residency, cost, fallback | OpenAI-compatible interface implemented; provider TBD |
| IN-04 | Geocoder | Reverse geocode and postal-field enrichment | Licensed provider for production | Interface implemented; Nominatim development only |
| IN-05 | Email | Send quotations and service reports to customers | Provider, sender identity, templates, bounce handling | Not built |
| IN-06 | SMS | Deliver the six-digit code and critical notifications | Provider, DLT registration, sender ID, cost | Not built |
| IN-07 | WhatsApp Business | Optional future intake channel | De-scoped; revisit after R2 | Out of scope |
| IN-08 | Website/CMS | Publish approved catalogue data | CMS, source of truth, fields, sync frequency, owner | Not built |
| IN-09 | ERP/accounting | Stock, pricing, invoicing and payments | System of record, API, data ownership | Not planned; local ledger interim |
| IN-10 | Maps/device geocoder | Show location and resolve a readable address on device | Google Play services availability on the fleet | Implemented on device |
| IN-11 | Barcode/QR | Identify parts from the device camera | Symbology, label printing, part-master data | Not built |

Integration failures must be visible and recoverable: retries, error queues, last-success status and an operator alert. The platform must not lose captured evidence when an integration is down.

---

# 12. Reports and dashboard

## 12.1 Operational dashboard

The dashboard is the internal operations console. It must show only the modules permitted by the signed-in user's role and must be usable at 1280 px without horizontal scrolling.

| Dashboard area | Purpose | Current state |
|---|---|---|
| Approvals | Centre proposals and CRM ID approvals with ageing, evidence and decisions | Centre and ticket queues exist |
| Tickets / CRM IDs | Search, filter, assign, reassign, view history, materials, quote and completion | List and detail exist; search, assignment and commercial views missing |
| Inventory | Part master, availability, movements, approvals, balances and variance | Movement approval and balances exist; master and availability views missing |
| Centres | Approved centre master, address, duplicates and change history | List and detail exist; correction and merge missing |
| Quotations and POs | Create/view, approve, send, record PO, release parts | Not built |
| Reports | Filtered operational and financial reports, export | Not built |
| Administration | Users, roles, teams, ticket types, approval rules, templates, retention | CLI only; not built |
| Audit | Searchable audit trail with before/after | Data exists; viewer not built |
| Catalogue | Publication flags, sync status and errors | Not built |

## 12.2 Report catalogue

| ID | Report | Audience | Filters | Status |
|---|---|---|---|---|
| RS-01 | Visit summary and trend | Service operations | Date, district, centre, engineer, model, ticket type, status | Planned |
| RS-02 | Pending approvals and ageing | Managers, service head | Date, approver, type, age, status | Partial (queues only) |
| RS-03 | Equipment service history | Managers, engineers | Serial, model, centre, date | Implemented (API), no dashboard report |
| RS-04 | Material consumption, returns and damage | Stores, managers | Date, part, category, engineer, centre, status | Planned |
| RS-05 | Inventory availability and minimum-level alerts | Stores | Location, category, part, below-minimum | Partial (balances only) |
| RS-06 | Stock variance and reconciliation | Stores, finance | Period, location, part, variance | Planned |
| RS-07 | Quotation register and ageing | Finance, managers | Date, customer, engineer, status, value | Planned |
| RS-08 | PO register and quotation conversion | Finance, managers | Date, customer, quotation, status, value | Planned |
| RS-09 | Engineer productivity and workload | Managers | Engineer, period, type, completion, first-visit | Planned |
| RS-10 | Parts-request ageing | Managers, stores | Date, centre, part, age, status | Planned |
| RS-11 | Service-report and verification compliance | Service head, audit | Period, engineer, centre, missing evidence | Planned |
| RS-12 | Survey and installation pipeline | Sales, service head | Period, city, status, type | Planned |
| RS-13 | Centre, address and model data quality | Master data | District, completeness, duplicate score, age | Partial (queues) |
| RS-14 | Notification, sync and integration errors | IT, administrators | Date, channel, status, integration | Planned |
| RS-15 | Audit and exception report | Audit, administrators | Actor, entity, action, date, outcome | Planned |

All reports must state their data freshness, filters, totals and export format. Financial reports must reconcile to the quotation/PO register and the inventory ledger.

---

# 13. Acceptance and UAT scenarios

| ID | Scenario | Expected result | Requirements | Readiness |
|---|---|---|---|---|
| UAT-01 | New centre photograph | Fields are extracted where possible, presented for correction and saved as proposed data; the approved master is unchanged. | FR-001–FR-008 | Automated coverage exists |
| UAT-02 | No GPS in photograph | The app asks for location or manual address; no coordinate is invented; the source is recorded. | FR-004, FR-040 | Automated coverage exists |
| UAT-03 | Address enrichment and correction | Suggestions show verification status; the engineer corrects them; the dashboard can correct the approved address through a change request. | FR-005, FR-040 | Partial |
| UAT-04 | Duplicate centre | Existing summary and score are shown; an update is proposed; no approved value changes before the decision. | FR-009, FR-010 | Automated coverage exists |
| UAT-05 | Unknown model | Approved model search or manual model text is offered; the unmatched model is queued for review. | FR-015, FR-016 | Automated coverage exists |
| UAT-06 | Ticket type and reason | The chosen type and mandatory reason are stored against a new CRM ID; per-type rules apply. | FR-017, FR-018 | Partial |
| UAT-07 | Manager approval | The CRM ID appears in the correct manager queue; approve, reject and return decisions are logged and notified. | FR-020, FR-021 | Automated coverage exists |
| UAT-08 | Material consumption | The slip and line are linked; stock changes only after inventory approval; the balance is correct. | FR-023–FR-025 | Automated coverage exists |
| UAT-09 | Invalid or expired code | Completion is blocked; the failed attempt is logged; reissue is offered; the lock state is visible. | FR-027 | Automated coverage exists |
| UAT-10 | Successful completion | Required fields, evidence, approvals and code are validated; the CRM ID completes and the participants are notified. | FR-028, FR-064 | Automated coverage exists |
| UAT-11 | Website privacy | Only approved catalogue fields appear publicly; internal visits, contacts, codes and stock never appear. | FR-031 | Not built |
| UAT-12 | Retry and idempotency | Repeating a create, decision or material request does not create a duplicate CRM ID or stock movement. | NFR-03 | Automated coverage exists |
| UAT-13 | CRM ID presentation | The CRM ID appears on app, dashboard, reports, emails and service report; no internal `TKT-` code is shown as the identifier; IDs are unique and not reused. | FR-042 | Not built |
| UAT-14 | Ticket-type catalogue | Each configured type shows the correct fields, equipment requirement and approval rule; inactive types are hidden. | FR-017 | Partial |
| UAT-15 | Creation by CRM ID and by city | Both paths pre-fill known data and create a CRM ID with the correct centre and machine; a duplicate open CRM ID warns. | FR-043, FR-049 | Not built |
| UAT-16 | PMS without equipment | A PMS CRM ID is created against a centre with no equipment and follows the PMS completion rules. | FR-044 | Partial |
| UAT-17 | Survey existing and new | Existing search finds the hospital; New captures the site and requests approval; a survey CRM ID and proposed centre are produced. | FR-045 | Not built |
| UAT-18 | New installation existing and new | Existing links to the client; New proposes a centre; approval is requested; completion creates the equipment with serial, model and install date. | FR-046 | Not built |
| UAT-19 | Job status and parts request | Parts Request keeps the CRM ID open and visible in ageing; Incomplete requires a reason and follow-up; Complete enables closure. | FR-047 | Not built |
| UAT-20 | Reassign engineer | The manager reassigns with a reason; both engineers are notified; queues and assignment history update. | FR-039 | Not built |
| UAT-21 | Part availability and image | The engineer sees "New for replacement" and "Used/Collected" lists with on-hand quantities and the selected part image. | FR-050–FR-052 | Not built |
| UAT-22 | Barcode scan | Scanning a valid barcode selects the correct part; an unknown barcode shows a not-found state and offers search. | FR-053 | Not built |
| UAT-23 | Quotation with GST | A quotation is created at site with correct CGST/SGST or IGST, generated as a PDF and emailed; the register records the status. | FR-055, FR-056, FR-058, FR-059 | Not built |
| UAT-24 | PO and parts release | A PO is recorded against the quotation; approved parts are released; release without a PO is blocked unless an exception is approved. | FR-057 | Not built |
| UAT-25 | Service report and photographs | Close Job requires the service report and replacement photographs; the generated report contains the visit data in the approved format. | FR-062, FR-063 | Partial |
| UAT-26 | Customer-held code | The customer receives the code through the agreed channel; the engineer cannot see it beforehand; entry succeeds or locks correctly. | FR-027, FR-067 | Partial |
| UAT-27 | Voice input | The engineer dictates an address or observation, reviews the transcript, corrects it and saves; the audio reference follows policy. | FR-041, FR-048 | Not built |
| UAT-28 | Role-based visibility | An engineer cannot see another engineer's unassigned records; a manager sees the team; inventory sees stock; the website administrator sees no operational records. | FR-037, FR-038 | Partial |
| UAT-29 | Offline capture and sync | Captures made offline survive an app restart, sync once, and do not duplicate; a conflict is surfaced. | FR-066 | Not built |
| UAT-30 | Reports, export and audit | Filters produce correct totals; export matches the screen; the audit viewer reconstructs a sampled action. | FR-030, FR-035, FR-065 | Not built |

**Acceptance rule.** A UAT scenario passes only when the expected result is observed on the target surface (app, dashboard or API), the evidence is attached, and no Must requirement in the scenario remains partial. A scenario marked "Automated coverage exists" still requires a business UAT run before release sign-off.

**Pilot acceptance.** Before full rollout: 10 engineers, 2 weeks, at least 200 CRM IDs across Breakdown, PMS, Survey and Installation; zero data loss; inventory variance < 3%; service-report compliance ≥ 98%; user satisfaction ≥ 4/5.

---

# 14. Current solution review

## 14.1 Verified baseline

| Item | Evidence (26 November 2026) |
|---|---|
| Backend | FastAPI application with 56 HTTP operations across 45 paths: 47 `/v1` domain operations, 3 runtime routes, 4 frozen legacy routes and 2 documentation routes; 22 database tables; Alembic revision `0001_initial` |
| Backend tests | **114 passed** in 15.08 s (`pytest -q`) |
| Android | Version 0.9.0; 14 navigation destinations; 30 unit tests reported by the project README (not re-run for this review) |
| Dashboard | Next.js App Router; 11 pages plus a root redirect and 1 attachment proxy route; 4 navigation items; build and Chrome smoke reported by the project README (not re-run for this review) |
| API contract | `docs/openapi.json` snapshot; backend/Android parity check exists |
| Data | SQLite development default; PostgreSQL target; local content-addressed attachment storage |

## 14.2 Backend and API

| Route group | Operations | What is implemented |
|---|---|---|
| Runtime | `/health`, `/ready`, `/v1/config` | Liveness, readiness (LLM-aware) and runtime config |
| Auth and identity | `/v1/auth/login`, `/v1/auth/me`, `/v1/users/resolve`, `/register`, `/{id}` | Phone/password sign-in, JWT, role resolution, controlled registration |
| Legacy extraction | `/v1/extract`, `/v1/visits`, `/v1/visits/{id}` | Frozen pilot card/visit flow; not used by the v1 field app |
| Submissions | create, get, patch, attachments, extract | Intake, correction, evidence, centre/nameplate extraction |
| Address and centres | address resolve, match, proposals, centres list/detail, change request | Enrichment interface, duplicate scoring, proposed/approved centre master |
| Change requests | list, detail, decision | Approve, reject, return; before/after values; audit and outbox |
| Masters | service types, models, equipment | Read/create masters, equipment registration, serial duplicate check |
| Tickets | create, list, detail, status, decision, attachments, materials, verification, verify-code, complete, feedback | CRM-style lifecycle, approvals, evidence, materials, code, completion and feedback |
| Inventory | materials, transactions, decisions, balances | Material master, proposed/approved ledger, computed balances |
| Equipment history | `/v1/equipment/{id}/history` | Visits, materials, evidence, completion and feedback |

**Implemented controls**

- Service-key or user-JWT authentication; actor resolution; role gates for approvals and inventory.
- Request IDs, problem+JSON errors with `allowed_actions` and `missing_fields`; cursor pagination.
- Idempotency keys on 18 write/action scopes with request hashing and replay protection.
- Audit rows and ticket events for governed actions; transactional notification outbox.
- Attachment MIME allow-list, 10 MiB cap, SHA-256 content addressing and authenticated retrieval.
- Verification code: six digits, HMAC-SHA256 hash, 15-minute default expiry, 3 attempts, lock and reissue.

**Not implemented in the backend**

- Notification dispatch (outbox rows only; `sent`/`failed` never set).
- Reports, exports, catalogue publication/sync, administrative configuration APIs and user administration over HTTP.
- CRM ID, assignment/reassignment, job status, ticket types beyond the seed, survey/installation/sales flows.
- Quotation, PO, service report, observations/voice, part number/image/barcode and material availability.
- Material-slip extraction, merge change requests, service-checklist enforcement and automatic equipment creation from a nameplate.
- Negative-stock guard, retention/deletion workflow and password reset/revocation.
- OCR and geocoding are disabled by default (`OCR_PROVIDER=passthrough`, `GEOCODER_PROVIDER=null`); production providers are an open decision.

## 14.3 Dashboard

| Screen | What works | Main gap |
|---|---|---|
| Sign-in | Phone/password, HTTP-only session cookie, role claim validation | No password reset or self-service |
| Approvals queue and detail | Centre proposals, diffs, evidence, duplicates, approve/reject/return | No submission list; list capped at 100; no pagination |
| Tickets queue and detail | CRM-style list, ticket facts, materials, evidence, history, approve/reject/return | No search, assignment, job status, quotation or service report |
| Inventory | Pending movements, approve/reject, balances | No part master, availability, variance or history |
| Centres | Search, approved master, address and audit view | Read-only; no correction or merge |
| Submissions | Read-only OCR/extraction/evidence review | Reachable only from a queue row |
| Navigation | Approvals, Tickets, Inventory, Centres | Not role-filtered; no reports, admin, audit or catalogue |

## 14.4 Android field app

| Screen | What works | Main gap |
|---|---|---|
| Sign-in and settings | Phone/password, server URL, session, sign-out | Token unencrypted; 401 does not clear the session |
| Field home | Capture centre, start ticket, my tickets, my proposals | No assignment queue, offline indicator or barcode entry point |
| Centre capture and review | CameraX, gallery, ML Kit OCR, extraction, correction, location, duplicates, proposal | Update/merge proposal not exposed; no voice/address pre-fill |
| My proposals | Status and reviewer comment | No detail screen |
| Service centre and equipment | Approved-centre search, installed equipment, nameplate capture/extraction, model search, save | Nameplate photo not linked to the equipment; no edit |
| New ticket | Centre/equipment, service-type chips, summary, location | No CRM ID, ticket-type catalogue, by-city/by-CRM-ID path, PMS type, assignment or reason field |
| My tickets / queue | List, status, centre, service, visitor | No search, filters, assignment, job status or pagination |
| Ticket detail | Approve/reject/return, start visit, materials, completion, feedback | No reassign, cancel, observations, quotation, parts request or service report |
| Material | Search, quantity, five movement types, reason, slip | No availability, part image, barcode or stock location |
| Completion | Notes, evidence, code issue/display/verify, gate | Code is engineer-visible; no service report, replacement photos or Close Job outcome |
| Legacy screens | Card/visit screens still compiled | Unreachable from navigation; stale design document |

## 14.5 Coverage by surface

| Capability | Backend | Dashboard | Android |
|---|---|---|---|
| Centre capture, extraction, approval | Complete | Complete | Complete for create; update missing |
| Equipment and model | Complete | Model read only | Complete capture; evidence link missing |
| Ticket lifecycle and approvals | Complete for seeded types | Complete | Complete for start/decision/complete |
| CRM ID, ticket types, assignment, job status | Missing | Missing | Missing |
| Materials and inventory | Ledger complete | Approval and balances | Line entry complete; availability missing |
| Quotation, PO, service report | Missing | Missing | Missing |
| Completion and verification | Complete gate; code delivery wrong | View only | Complete gate; code visible to engineer |
| Reports, exports, admin, audit viewer | Missing | Missing | Not applicable |
| Notifications | Outbox only | In-app queues | No push |
| Offline | Idempotent API | Not applicable | Not wired for v1 |

## 14.6 Control and readiness observations

| ID | Observation | Impact | Recommendation |
|---|---|---|---|
| C-01 | Ticket and inventory decisions made with the service key do not re-check the chosen reviewer's role in the service layer; centre decisions do. | A compromised service key could record an unauthorised reviewer. | Enforce reviewer role in the service layer for all decision types; keep the service key server-only. |
| C-02 | Business endpoints are not rate-limited; only login and legacy extraction have limits. | Abuse or runaway clients could exhaust the API. | Add per-actor/IP rate limits and payload quotas. |
| C-03 | Idempotency records are keyed by `(scope, key)` without user scoping. | A colliding key could replay another caller's stored response. | Scope the key by actor and route. |
| C-04 | FastAPI `/docs`, `/redoc` and `/openapi.json` are unauthenticated. | Schema exposure eases reconnaissance. | Disable or protect in production. |
| C-05 | Verification code delivery is `show_to_owner`; the app displays the code. | The engineer can self-verify, defeating customer confirmation. | Deliver to the customer; remove code display from the engineer flow. |
| C-06 | JWT is stored in plain DataStore and cannot be revoked; no password reset or logout endpoint. | Device loss or staff exit leaves a valid session. | Encrypted storage, short-lived tokens with refresh, revocation and password reset. |
| C-07 | No retention/deletion workflow for attachments, submissions or personal data. | DPDP non-compliance. | Implement retention policy, deletion approval and audit. |
| C-08 | No negative-stock guard and no materialised balance. | Stock can go negative and balances may drift under load. | Block negative stock, add opening balances and reconciliation. |

---

# 15. Delivery roadmap

No dates are assigned until D-01 to D-06 are resolved and the scope is estimated. The sequence is chosen to close the client's demo commitments and operational risk before adding reporting breadth.

| Release | Scope | Exit criteria | Dependencies |
|---|---|---|---|
| **R1 — Delivered baseline** (steps 1–5, 1 Nov 2026) | Centre capture and approval; equipment; ticket lifecycle and approvals; materials and inventory; verification, completion and feedback; dashboard queues | 114 backend tests pass; Android and dashboard flows verified; UAT-01–UAT-10, UAT-12 pass | Completed |
| **R1.1 — Process parity** | FR-042 CRM ID; FR-017 ticket types; FR-043 creation paths; FR-044 PMS without equipment; FR-045 Survey; FR-046 New Installation; FR-047 job status; FR-039 reassignment; FR-048 observations; FR-062/063 service report; FR-027 customer code; FR-040/041 address and voice; FR-037 role visibility | UAT-13–UAT-20, UAT-25–UAT-28 pass; no regression in R1; pilot-ready on 10 devices | D-01, D-02, D-04, OQ-09, OQ-11, OQ-16, OQ-17 |
| **R1.2 — Inventory and commercial** | FR-050–FR-054 part master, availability, barcode and dashboard; FR-055–FR-059 quotation, GST, email, PO and register; FR-019/FR-060 configurable approvals; FR-068 import | UAT-21–UAT-24 pass; GST output reviewed by finance; part master ≥ 95% complete; stock variance < 3% in pilot | D-03, D-05, OQ-07, OQ-09, OQ-10, OQ-19 |
| **R2 — Assurance and administration** | FR-030, FR-035 reports and exports; FR-065 audit viewer; FR-067 notification delivery; FR-066 offline queue; FR-036/FR-038 administration and user management; FR-033 audit completeness | UAT-29, UAT-30 pass; NFR-04/06 measured; security review closed; retention policy live | R1.1, R1.2; OQ-14, OQ-18 |
| **R3 — Optional** | FR-031/FR-032 catalogue publication and sync; FR-061 billing | Catalogue privacy test passes; billing scope and accounting reconciliation signed off | D-06; OQ-13, OQ-21 |

**Sequencing rationale**

1. **Process parity first.** Without CRM ID, the correct ticket types, job status and reassignment, the field team would keep using the legacy app alongside the new one.
2. **Commercial next.** Quotation, PO and part master carry the revenue and inventory benefit and depend on templates and master data.
3. **Assurance after the data is trustworthy.** Reports over incomplete data create false confidence; notifications and offline close operational risk.
4. **Catalogue and billing last.** Both are optional, externally dependent and not required for field adoption.

---

# 16. Risks and controls

| ID | Risk | Likelihood | Impact | Mitigation | Owner |
|---|---|---|---|---|---|
| R-01 | Demo feedback expands scope without re-baselining time or cost | High | High | This document fixes the scope; change control after sign-off; release gates | Business owner / delivery |
| R-02 | Centre, equipment and part master data are incomplete or inconsistent | High | High | Bulk import with dry run (FR-068); data-quality report (RS-13); master-data owner | Anita operations |
| R-03 | Quotation and service-report templates, GST rates or HSN/SAC codes arrive late | High | High | Release gate; use a provisional template only with written approval | Anita finance |
| R-04 | Customers do not provide or cannot receive the six-digit code | Medium | High | Multi-channel delivery (SMS/WhatsApp/call); manager override with audit; pilot | Service operations |
| R-05 | Offline capture loses drafts or duplicates work on sync | Medium | High | Durable queue (FR-066), client message IDs, idempotency, conflict UI | Delivery |
| R-06 | Part numbers, barcodes or images are missing from the master | High | High | Import template; barcode printing plan; image capture sprint; fallback search | Stores |
| R-07 | OCR/LLM accuracy is poor on real signboards and nameplates | Medium | Medium | On-device OCR plus server fallback; correction UI; confidence thresholds; pilot | Delivery |
| R-08 | Device fragmentation, old Android versions or storage limits | Medium | Medium | Supported-device list; MDM; app size and cache limits; device test matrix | Anita IT |
| R-09 | Personal data (photos, GPS, voice) is retained without consent or policy | Medium | High | DPDP notice, consent, retention and deletion (NFR-02); legal review before pilot | Anita legal |
| R-10 | SMS/email/geocoder provider delays or costs exceed budget | Medium | Medium | Provider selection early; abstraction layer; manual fallback | Anita IT |
| R-11 | Legacy and new apps are used in parallel, producing conflicting records | High | Medium | Cutover plan; freeze legacy writes per centre; reconciliation report | Service operations |
| R-12 | Engineers resist the new process or are not trained | Medium | High | Pilot champions; 3-tap design; training; feedback loop; KPI visibility | Service head |
| R-13 | Stock reconciliation is disputed because opening balances are wrong | High | Medium | Opening-balance import and sign-off; variance report; physical count before go-live | Stores / finance |
| R-14 | Service key or internal role is misused | Low | High | Server-only key, rotation, role re-checks, rate limits, audit alerts | IT / security |
| R-15 | GST or quotation calculation errors create compliance exposure | Medium | High | Server-side calculation, finance UAT, template review, audit of issued quotes | Finance |

---

# 17. Open questions and decisions

| ID | Question | Why it matters | Owner | Gate |
|---|---|---|---|---|
| OQ-01 | Who is the "visitor": service engineer, sales representative, dealer or customer? Can one phone hold multiple roles? | Role model, assignment and data scope | Service operations | R1.1 |
| OQ-02 | Which document captures a centre: signboard, business card, service form or another document? | Extraction schema and sample training | Service operations | R1.1 |
| OQ-03 | Does a new centre or update need manager approval, master-data approval or both? | Approval matrix and queue design | Service head | R1.1 |
| OQ-04 | Which centre fields are mandatory and in what format? | Validation and completion of centre capture | Master data | R1.1 |
| OQ-05 | Which source is authoritative for district, post office and PIN? | Address quality and licensing | IT | R1.1 |
| OQ-06 | What defines a duplicate, and what distance threshold applies? | Matching precision | Master data | R1.1 |
| OQ-07 | Is there an existing centre/equipment/material register to import, and who owns its quality? Must a serial number be unique within a centre or globally, and how are replacements handled? | Migration, equipment identity and R1.2 readiness | Anita IT / stores | R1.2 |
| OQ-08 | What is the system of record for product, material, inventory and contracts? | ERP integration and ledger authority | Anita IT / finance | R3 |
| OQ-09 | Where are the quotation sample and service-report format referenced in Appendix B? | FR-058 and FR-063 cannot be built without them | Anita finance / service | R1.1–R1.2 |
| OQ-10 | What are the quotation and discount approval thresholds, and who is the finance approver? | Approval workflow and separation of duties | Finance | R1.2 |
| OQ-11 | Who generates the six-digit code, how is it delivered, what is its expiry and is it one-time? | Customer verification control | Service operations | R1.1 |
| OQ-12 | When does stock change: at engineer entry or inventory approval? How are Replaced, Returned and Adjusted reconciled? | Inventory accuracy and audit | Stores / finance | R1.2 |
| OQ-13 | Which model/product fields are public, and which CMS receives them? | Catalogue scope and privacy | Marketing / website | R3 |
| OQ-14 | Expected users, regions, languages, support hours, SLA, retention and export needs? | NFR sizing and operations | Anita IT | R2 |
| OQ-15 | Are privacy notices and consent defined for photographs, GPS and voice? | DPDP compliance before pilot | Anita legal | R1.1 |
| OQ-16 | Confirm the ticket-type catalogue and the mapping of PMS, AMC and preventive service. What is the scope of a Sales visit? | Core process design | Service head | R1.1 |
| OQ-17 | Is the CRM ID imported from an existing CRM or generated here? What format, and is it reused? | Identifier design and migration | Service head / IT | R1.1 |
| OQ-18 | Confirm performance, availability, RPO/RTO and pilot volume targets. | NFR acceptance | Anita IT | R2 |
| OQ-19 | What is the part-master source, part-number standard, barcode symbology, image source and minimum levels? | FR-051–FR-053 | Stores | R1.2 |
| OQ-20 | Can managers reassign any job? Can engineers claim unassigned jobs? Is assignment team-based or individual? | FR-039 and queue design | Service head | R1.1 |
| OQ-21 | Is the billing module in scope? Does it need accounting integration, e-invoicing or payment status? | FR-061 and R3 | Finance / business owner | R3 |
| OQ-22 | Do Survey and New Installation approvals create the centre/equipment immediately or only on completion? | Master-data integrity | Service head / master data | R1.1 |
| OQ-23 | Which languages must voice support, what consent is shown, and how long is audio retained? | FR-041/FR-048 and privacy | Service head / legal | R1.1 |
| OQ-24 | Appendix B asks for all users to access all CRM IDs and materials; is that role-based access within scope, or genuinely all users? | Security and confidentiality | Business owner | R1.1 |
| OQ-25 | What is the cutover plan for the legacy app, and how are open legacy tickets migrated? | Operational continuity | Service operations / IT | Pilot |
| OQ-26 | Does the service report require a customer signature, stamp or photograph of the signed copy? | FR-063 and completion evidence | Service head | R1.1 |
| OQ-27 | Which SMS and email providers, sender IDs and DLT registrations are available? | FR-056/FR-067 | Anita IT | R1.1 |
| OQ-28 | What is the supported Android device list and minimum OS version? | NFR-09 and testing | Anita IT | Pilot |

---

# 18. Sign-off and next steps

## 18.1 Approval criteria

This BRD is ready for sign-off when:

1. D-01 to D-06 are answered or explicitly deferred with an owner and date.
2. The ticket-type catalogue (FR-017), CRM ID rules (FR-042) and approval matrix (Chapter 5) are confirmed.
3. Quotation and service-report templates are supplied.
4. The DPDP notice and retention policy are approved for the pilot.
5. R1.1 scope and acceptance criteria are accepted; R1.2 and R2 are acknowledged as directional.

## 18.2 Sign-off

| Role | Name | Signature | Date |
|---|---|---|---|
| Business owner |  |  |  |
| Service operations head |  |  |  |
| Finance / commercial owner |  |  |  |
| IT / solution architect |  |  |  |
| Inventory / stores owner |  |  |  |
| Website / catalogue owner |  |  |  |

## 18.3 Next steps

1. Circulate this document and collect decisions on D-01 to D-06 within five working days.
2. Run a requirements walkthrough with service operations, stores and finance; resolve OQ-09, OQ-16, OQ-17, OQ-19 and OQ-24 first.
3. Baseline the KPIs in Chapter 3 with one month of legacy-app data.
4. Freeze R1.1 scope and produce an estimate and test plan.
5. Prepare the master-data import template and data-quality report.
6. Confirm the pilot group, devices and cutover approach.

---

# Appendix A — Requirement source map

| Source | Requirement IDs |
|---|---|
| v1.0 BRD (22 Oct 2026) | FR-001–FR-036 (FR-005, 013, 016–019, 022, 024, 025, 027–030, 033, 034, 036 revised) |
| Demo feedback #1 — CRM ID | FR-042 |
| Demo feedback #2 — material list by name/tag | FR-050 |
| Demo feedback #3 — part number, description and image | FR-051, FR-052 |
| Demo feedback #4 — material status and consumption | FR-024, FR-025 |
| Demo feedback #5 — barcode scanning | FR-053 |
| Demo feedback #6 — quotation and PO workflow | FR-055, FR-056, FR-057, FR-059 |
| Demo feedback #7 — final quotation format | FR-058 |
| Demo feedback #8 — material dashboard | FR-054 |
| Demo feedback #9 — text and voice comments | FR-048 |
| Demo feedback #10 — service report and replacement photos | FR-062 |
| Demo feedback #11 — six-digit verification | FR-027 |
| Demo feedback #12 — service report on completion | FR-063 |
| Demo feedback #13 — access to CRM IDs and materials | FR-037 |
| Demo feedback #14 — PMS without equipment | FR-044 |
| Demo feedback #15 — configurable approval workflow | FR-019, FR-060 |
| Demo feedback #16 — address auto-fill and web correction | FR-040 |
| Demo feedback #17 — voice-enabled data entry | FR-041 |
| Demo feedback #18 — billing module | FR-061 |
| Reference app screens (25 Nov 2026) | FR-039 (reassign), FR-043 (by CRM ID/by city), FR-045 (survey), FR-046 (installation), FR-047 (job status), FR-049 (search), FR-064 (Close Job) |
| Solution review (26 Nov 2026) | FR-038 (user admin), FR-065 (audit viewer), FR-066 (offline), FR-067 (notification delivery), FR-068 (import), FR-013 (nameplate link) |

# Appendix B — Reference app screens

The seven screens dated 25 November 2026 show Anita's existing field application. They are process evidence, not a UI specification for the new app.

| Reference | Screen | Observed content | Requirements |
|---|---|---|---|
| B-1 | Ticket Type | Breakdown, PMS, New Installation, Sales, Survey | FR-017 |
| B-2 | Create Ticket — By CRM ID | City, Hospital, Machine, CRM ID (`PR1102`), Reason, Submit | FR-018, FR-042, FR-043 |
| B-3 | Create Ticket — By City | CRM ID select, Hospital, Machine, Reason, Submit | FR-018, FR-043 |
| B-4 | Survey | Existing/New; search by hospital name; machine name; city; Request for Approval | FR-045 |
| B-5 | New Installation | Existing/New; client name; machine name; city; Request for Approval | FR-046 |
| B-6 | Observation | Editable observations; job status Parts Request/Incomplete/Complete; service report picture; Click to Close Job | FR-047, FR-048, FR-062, FR-064 |
| B-7 | Search Engineer — Reassign | Engineer search and selection | FR-039 |

The reference app shows misspellings ("Apprroval", "Edi") on production screens; the new app must use approved spelling and pass a content review.

# Appendix C — Current API surface

| Group | Paths (prefix `/v1`) | Notes |
|---|---|---|
| Runtime | `/health`, `/ready`, `/v1/config` | Readiness is LLM-aware |
| Auth | `/auth/login`, `/auth/me` | Public login; JWT for the rest |
| Identity | `/users/resolve`, `/users/register`, `/users/{id}` | Service access; no user administration |
| Legacy | `/extract`, `/visits`, `/visits/{id}` | Frozen; not in the v1 app |
| Submissions | `/submissions`, `/{id}`, `/{id}/attachments`, `/{id}/extract` | Idempotent create, patch and upload |
| Attachments | `/attachments/{id}`, `/{id}/content` | Authenticated content |
| Address/centres | `/address/resolve`, `/centres/match`, `/centres/proposals`, `/centres`, `/centres/{id}`, `/centres/{id}/change-requests` | Proposed versus approved |
| Change requests | `/change-requests`, `/{id}`, `/{id}/decision` | Approver/service |
| Masters | `/service-types`, `/models`, `/equipment`, `/equipment/{id}` | Model create; equipment create |
| Tickets | `/tickets`, `/{id}`, `/{id}/status`, `/{id}/decision`, `/{id}/attachments`, `/{id}/materials`, `/{id}/verification`, `/{id}/verify-code`, `/{id}/complete`, `/{id}/feedback` | Core lifecycle |
| Inventory | `/materials`, `/inventory/transactions`, `/{id}`, `/{id}/decision`, `/inventory/balances` | Computed balances |
| History | `/equipment/{id}/history` | Visits, materials, evidence, completion |

The generated OpenAPI document at `/openapi.json` is the contract of record. Appendix C is an orientation map, not a replacement.

# Appendix D — Product catalogue reference

The public sitemap lists X-ray ultrasonic gel, Apollo RT CT dual-head pressure injector APO 200, Apollo RT cath-lab injector RT-150, X-ray accessories, Microbar products, pressure-injector syringe/tubing, doctor protective apparel, Apollo RT CT single-head pressure injector APO 100 and Fuji CR imaging systems. This list is a starting reference for the model master; it must be validated against Anita's internal product and installed-equipment records before import.

Source: https://www.anitamedicalsystems.com/sitemap.html

# Appendix E — Glossary

| Term | Meaning in this document |
|---|---|
| **CRM ID** | The unique, customer-facing business identifier of one service job. Displayed everywhere; replaces "Ticket ID". |
| **Ticket** | Internal implementation entity that carries a CRM ID. The two terms are not interchangeable in user-facing text. |
| **Ticket type / service purpose** | The category of work: Breakdown, PMS, AMC, New Installation, Sales, Survey, Ad-hoc, Business development, Other. |
| **Job status** | The field outcome: Parts Request, Incomplete, Complete. Distinct from the approval lifecycle. |
| **Centre** | The customer site (hospital, diagnostic centre or clinic) where equipment is installed. "Site" and "hospital" are synonyms in conversation but "centre" is the canonical term. |
| **Equipment / machine / asset** | An installed device identified by make, model and serial number. |
| **Material / part / spare** | A stock item in the inventory master. "Part" is preferred in the field; "material" is the data entity. |
| **Material status** | Used, Damaged, Returned, Replaced or Adjusted. Determines stock direction. |
| **Owner / customer** | The person at the centre who confirms the visit and provides the verification code. |
| **Verification code** | Six-digit code provided by the customer/centre to confirm the visit. Hashed at rest. |
| **Proposal / change request** | A proposed centre, address or model change awaiting approval. |
| **Approval state** | Not required, pending, approved, rejected or returned. Applies to tickets and change requests. |
| **Return for correction** | An approval outcome that lets the requester amend and resubmit; not a rejection. |
| **Quotation** | A priced offer of service/parts with GST, issued to the customer. |
| **PO** | The customer's purchase order accepting a quotation and authorising parts release. |
| **Service report** | The visit report in Anita's approved format, generated or uploaded at completion. |
| **Close Job** | The explicit completion action that runs the completion gate and records the outcome. |
| **Evidence** | A photograph, document, signature image, voice note or transcript attached to a record. |
| **DPDP** | India's Digital Personal Data Protection Act, 2023. |
| **RBAC** | Role-based access control. |
| **PMS** | Preventive Maintenance Service. |
| **AMC** | Annual Maintenance Contract. |
| **GST / HSN / SAC** | Goods and Services Tax; Harmonised System of Nomenclature; Services Accounting Code. |

# Appendix F — Review evidence

| Evidence | Location |
|---|---|
| Partial BRD (WhatsApp) with Appendix B | `docs/Anita_Medical_PMC_Demo_BRD.docx` |
| Partial BRD (Android) | `docs/Anita_Medical_BRD_Android.docx` |
| Reference app screenshots | `docs/WhatsApp Image 2026-11-25 at 20.53.09*.jpeg`, `20.53.10*.jpeg`, `20.53.11*.jpeg` |
| High-level design | `docs/hld.md` |
| Low-level design | `docs/lld.md` |
| Existing traceability | `docs/brd-traceability.md` |
| QA use-case map | `docs/brd-use-case-flow.html` |
| OpenAPI snapshot | `docs/openapi.json` |
| Backend code | `backend/app/` |
| Dashboard code | `dashboard/app/`, `dashboard/components/` |
| Android code | `android/app/src/main/java/com/anitamedical/fieldvisit/` |
| Test result | `backend` `pytest -q` — 114 passed, 26 November 2026 |

---

*End of document.*
