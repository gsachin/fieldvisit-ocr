> **Lens:** BA · **Decided by:** BA, confirmed by PO · **Inputs:** `00-product-intent.md`, BRD v2.2, HLD/LLD, live code · **Engagement:** Brownfield · **Defines:** BRD-01 … BRD-13

# BRD — Anita Field Service Platform (R1.2 bridge baseline)

This bridge BRD imports the approved BRD v2.2 into the SDLC ID space. It does not invent new requirements; it assigns `BRD-01…13` to the existing requirement groups so the coverage matrix, use cases and stories resolve.

## 0. Discovery Matrix — first completeness gate

| Dimension | Questions | Evidence | Gaps |
|---|---|---|---|
| Personas | Who uses the platform? | Document-observed: `00-product-intent.md` §3; BRD §5.1 (7 personas) | None; customer is an external actor, not a login |
| Actors | Who interacts with the system? | Document-observed: BRD §5.1/§5.2; RBAC roles in code | OQ-01 role model; OQ-24 visibility scope |
| Business goals | Why does it exist? | Document-observed: BRD §3.5 (BO-01…BO-10) | None |
| Capabilities | What must it do? | Document-observed: BRD §7 (FR-001…FR-068) | R1.2 gaps GAP-01…GAP-15 |
| Workflows | How does work move end-to-end? | Document-observed: BRD §6 (S1…S8) | OQ-08 system of record; OQ-10 approval thresholds |
| States | What states can entities enter? | Code-observed: `backend/app/db/models/enums.py`; BRD §6.4 | D-07 job-status labels |
| Data | What data is required? | Code-observed: `docs/lld.md` §3; BRD §9 | OQ-07/08 master-data ownership |
| Integrations | What external systems exist? | Document-observed: BRD IN-01…IN-11 | IN-09 ERP/accounting not planned; IN-05/06 providers TBD |
| Security | What can go wrong? | Document-observed: NFR-01/02; ADR-004; code auth | ADR-004 workload identity not wired in production |
| Failure | What happens when dependencies fail? | Document-observed: FR-034; code outbox/retry | Notification dispatcher missing (GAP-12) |
| Scale | What happens at 10×/100×? | Document-observed: NFR-10 (500 users, 2k tickets/month) | No 10× load evidence; platform foundation pending |
| Compliance | What constraints exist? | Document-observed: DPDP, GST, ADR-002 India residency | D-03 GST templates; D-06 billing; DPIA sign-off |
| Operations | How is it monitored/recovered? | Code-observed: Helm/OTel/Prometheus; Gate 0 | Gate 0 NO-GO; staging/restore evidence open |

## 1. Objectives

| Objective | Measure | Source |
|---|---|---|
| BO-01 Clean centre master | Duplicate rate <2%; ≥95% approved without rework | BRD §3.5 |
| BO-02 Traceable ticket | 100% linked to CRM ID + unique Ticket ID | BRD §3.5 |
| BO-05 Accurate parts | Inventory variance <3%; ≥90% parts by scan/master | BRD §3.5 |
| BO-06 Quote/release at site | Same-visit quote; PO-linked release ≤1 working day | BRD §3.5 |
| BO-07 Verified completion | ≥98% completed tickets with report + code | BRD §3.5 |
| BO-09 Protect data | No PII in logs; retention applied; RBAC verified | BRD §3.5 |

## 2. Scope

| In scope | Out of scope |
|---|---|
| Centre/equipment master, tickets, visits, material ledger, quotations/customer POs, service reports, feedback, dashboard, notifications, audit | WhatsApp inbound intake; device control/remote diagnosis; ERP/CRM integration until OQ-08; billing unless D-06; payment collection; website public operations data; iOS/tablet; legally valid e-signature; marketing |

## 3. Stakeholders

| Stakeholder | Role | Responsibility | Interest |
|---|---|---|---|
| Field engineer | Field actor | Capture, visit, materials, quote, complete | Fast offline flow |
| Reporting manager | Approver | Ticket/quote/material decisions, reassignment | Control + visibility |
| Inventory/stores | Stock owner | Part master, approvals, reconciliation | Accurate stock |
| Master-data admin | Master owner | Centres, equipment, models, import | Clean masters |
| Finance/commercial | Tax/billing owner | GST, HSN/SAC, pricing, billing decision | Compliant documents |
| Service operations/QA | Process owner | Service report, feedback, pilot | Compliance |
| Customer/hospital | External actor | Provides code, PO, signature | Timely service/docs |
| Anita IT/auditor | Operator/assurer | Environments, audit, security | Recoverability, evidence |

## 4. Business Requirements

### BRD-01 — Access, users and roles
The platform shall authenticate users, assign roles/teams, enforce least-privilege visibility and keep an auditable session/role model. Maps to FR-002, FR-037–FR-039.

### BRD-02 — Centre and address master
The platform shall capture, match, approve and version customer/centre and address records, with explainable duplicate detection and CRM IDs. Maps to FR-001, FR-003–FR-012, FR-040–FR-041.

### BRD-03 — Equipment and installed base
The platform shall register installed equipment with serial, model, CRM ID, contract status, software version and warranty/install dates. Maps to FR-013–FR-016.

### BRD-04 — Tickets, identifiers and service workflow
The platform shall create, approve, assign, reassign and track tickets across the configured type catalogue, with unique Ticket IDs and lifecycle events. Maps to FR-017–FR-022, FR-042–FR-047, FR-049.

### BRD-05 — Visit execution and observations
The platform shall capture structured observations, configurable checklists, voice/transcript confirmation and visit evidence against the ticket and equipment. Maps to FR-048.

### BRD-06 — Materials and inventory
The platform shall maintain a part master with price/GST/HSN/barcode, availability by location, and an append-only ledger that changes stock only on approval, including serials, holds and negative-stock override. Maps to FR-023–FR-025, FR-050–FR-054.

### BRD-07 — Quotation, customer PO and billing
The platform shall create GST-compliant quotations at site, deliver/PDF them, capture the customer PO, release quoted parts only under approval, and keep a quotation/PO register; billing is optional under D-06. Maps to FR-055–FR-061.

### BRD-08 — Completion, verification and service report
The platform shall gate completion on notes, evidence, report, material/manager approvals and a customer-held code, then issue a service report and record the outcome. Maps to FR-027–FR-028, FR-062–FR-064.

### BRD-09 — Feedback and equipment history
The platform shall record post-completion feedback and maintain a read-only equipment history of visits, materials, evidence and reports. Maps to FR-026, FR-029.

### BRD-10 — Dashboard, reports and audit viewer
The platform shall provide role-scoped operational queues, filters, reports/exports and an audit-trail viewer. Maps to FR-030, FR-035, FR-065.

### BRD-11 — Website catalogue
The platform shall publish only approved catalogue fields to the website and never expose operational or personal data. Maps to FR-031–FR-032.

### BRD-12 — Administration and configuration
The platform shall allow administrators to configure ticket types, checklists, approval rules, templates, categories, prices, locations and retention without code deploy, and to import masters with dry-run. Maps to FR-036, FR-068.

### BRD-13 — Platform, audit, notifications and offline
The platform shall audit governed actions, deliver notifications with status/retry, and support an offline field queue that syncs idempotently with conflict surfacing. Maps to FR-033–FR-034, FR-066–FR-067.

## 5. Business Rules

| Rule | Condition → Action | Source |
|---|---|---|
| BR-06 | A slip/photo never changes stock; only an approved movement does | BRD §8 |
| BR-07 | Customer verification is independent of manager/inventory approval; code is hashed and attempt-limited | BRD §8 |
| BR-14 | Chargeable parts need an approved quotation + customer PO, or an authorised warranty/AMC exception | BRD §8 |
| BR-15 | Status determines stock direction; negative stock is blocked unless an authorised override is recorded | BRD §8 |
| BR-17 | Quote totals equal line values minus discount plus GST; GST split by place of supply; money in minor units | BRD §8 |
| BR-18 | Completion requires status, notes, report, photos, material/manager approval and customer verification | BRD §8 |
| BR-19 | Verification code expires (default 15 min) with an approved attempt limit of **5** (signed ADR-013; BRD v2.2's default-3 text is superseded — `DR-20` resolved) | BRD §8; ADR-013 |
| BR-26 | Service Report No. issued once per completed ticket; reissues add a version | BRD §8 |

## 6. Evidence Register

| Fact | Value | Classification | Evidence |
|---|---|---|---|
| AS-01: Finance/ERP estate | Unknown; no ERPNext/Tally/HRMS reference in repo | Unknown | Repo-wide scan; `06` OQ-ERP-01 |
| AS-02: Team skills | FastAPI/Postgres/Next/Kotlin; no Frappe/MariaDB production evidence | Code-observed + Assumed | Repo stack; `16` team model |
| AS-03: Customer PO is not supplier procurement | Customer PO captured against quote; no GRN/incoming QC | Document-observed | BRD §4.2, §7.7–7.8 |
| AS-04: Billing optional | FR-061 Could/Decision; D-06; ADR-014 excludes invoices/payments | Document-observed | BRD §7.8; decision log |
| AS-05: Volume | 500 users, 2,000 tickets/month, 100k attachments/year | Document-observed | BRD NFR-10 |
| AS-06: Tenancy/residency | Single tenant; India primary/backup | Document-observed | ADR-001, ADR-002 |
| Requirement count | 68 FRs, 13 NFRs, 11 integrations | Document-observed | BRD §7, §10, §11 |
| Contract baseline | 12 service contracts, 22 event families, frozen 2026-11-27 | Code-observed | `architecture/*.json`, `contracts/` |
| Inventory gap | Price/GST/HSN/barcode/locations/serials absent | Code-observed | `backend/app/db/models/inventory.py` |
| Gate 0 | 60% NO-GO; staging/restore open | Document-observed | `architecture/gate0_scorecard.json` |

## 7. Assumptions

- `AS-01` — Finance/ERP estate unknown; validate via OQ-ERP-01.
- `AS-02` — Delivery team is fluent in the existing stack and needs Frappe/MariaDB training if ERPNext is adopted.
- `AS-03` — The BRD’s customer PO is not supplier procurement.
- `AS-04` — Billing remains optional under D-06.
- `AS-05` — NFR-10 volume is authoritative for capacity.
- `AS-06` — Single-tenant, India-resident deployment remains mandatory.

## 8. Constraints

- Android minSdk 26/targetSdk 36; intermittent connectivity; offline queue required.
- DPDP Act 2023, retention/deletion, no PII in logs; India data residency (ADR-002).
- GST/HSN/SAC and quotation/PO templates must be approved (D-03).
- No production ERP/CRM integration until OQ-08; local masters/ledger are interim.
- Contract freeze: additive `/v1`; breaking change creates `/v2`.
- Gate 0 NO-GO blocks production/pilot.

## 9. Dependencies

- Master-data extract and quality (Anita service operations/stores).
- GST rates, HSN/SAC, quotation/service-report templates (Finance).
- Identifier hierarchy and migration mapping (D-02/OQ-17).
- SMS/email/WhatsApp providers and sender IDs (D-08/OQ-27).
- DPDP notice/consent/retention (Anita legal).
- Licensed geocoder/OCR/LLM providers.
- Device fleet and distribution.
- Staging/cloud accounts and Gate 0 evidence.

## 10. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Gate 0 slip | M | H | Staging/restore runbook; weekly gate review |
| OQ-08/D-06 delay | M | H | M0 decision pack; deadline 2026-12-11 |
| Data quality/import | M | H | Dry-run, reconciliation, owners |
| GST/PDF template wrong | M | H | D-03 sign-off, golden tests, finance review |
| Offline queue not ready | M | H | R1.1 dependency; device tests |
| Notification delivery missing | M | M | NTF dispatcher; service-desk fallback |
| PII/DPDP breach | L | H | DPIA, PII scan, retention, access control |

## 11. Success Criteria

- Duplicate-centre rate <2%; ≥95% new centres approved without rework.
- 100% tickets linked to CRM ID + Ticket ID.
- Inventory variance <3%; part-master hit rate ≥95%.
- Same-visit quotation; PO-linked release ≤1 working day.
- ≥98% completed tickets with service report + customer code.
- 0 PII findings; RBAC/audit reconstruction passes.

## 12. Compliance / Regulatory Notes

DPDP Act 2023 applies to photographs, GPS, contacts and voice; retention/deletion must be signed off. GST/e-invoice is quotation/PO correctness now; e-invoicing is D-06. ADR-002 restricts processing to India (`ap-south-1`, backup `ap-south-2`). No CDSCO/medical-device-control requirement is in scope.
