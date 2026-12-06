> **Lens:** PO · **Decided by:** PO (scope), TPO (feasibility) · **Inputs:** BRD v2.2, HLD/LLD, backend/dashboard/Android code, `architecture/*.json`, contract registries · **Engagement:** Brownfield · **Defines:** AS-01 … AS-06

# Decision Intent — ERPNext Module Replay / Integration

## Stage 0 — Engagement classification

| Item | Finding | Evidence |
|---|---|---|
| Classification | **Brownfield / partial** — a working three-surface product with a frozen contract baseline, not a blank slate | 20 live tables; 12 frozen service contracts; 22 frozen event families; Android + Next.js clients |
| Product intent | Already fixed by BRD v2.2; **not re-derived here** | `docs/Anita_Medical_Field_Service_BRD_v2.2.md` |
| Decision question | Should ERPNext modules (Stock, Buying, Selling, Accounting, Quality, Maintenance, Support, CRM, Projects, HRMS, India Compliance, Assets) be **replayed as standalone modules** in the Anita stack, **integrated** as a separate ERPNext back-office, or **not adopted**? | User request + pasted ERPNext architecture overview |
| Decisions this study informs | **OQ-08** (system of record for product/material/inventory/contracts) and **D-06** (billing / catalogue funding) | BRD §17 |
| Scope of this engagement | Feasibility, option analysis, required changes, impact analysis, recommendation | User request |
| Architecture directive | **Target microservices** — independently deployable, vertically/horizontally scalable, REST/WebSocket/gRPC/webhook/event contracts with secure authenticated communication; the current monolith is the migration source | User directive 2026-12-05; `09-microservices-architecture.md` |
| Out of scope | Implementation, vendor selection, legal opinion, committed estimates, full 11-stage delivery plan | Explicit scope choice |

## 1. Problem

Anita Medical Systems supplies and services medical imaging equipment and accessories across hospitals, diagnostic centres and clinics in multiple cities and states. The delivered platform (R1) covers centre capture and approval, equipment, tickets, materials, verification, completion and feedback. The next release, R1.2, must add part-master commercial data (price, GST, HSN/SAC, barcode, image), stock availability by location, site quotations with GST, customer PO capture and parts release. Billing is a later, optional decision (FR-061, D-06).

The business question is whether to deliver those capabilities by adopting ERPNext modules, by integrating ERPNext as a back-office, or by extending the existing Anita stack. The wrong choice creates duplicate master data, a second operational runtime, contract churn and a field client that cannot work offline — while the right choice keeps the field-service differentiators and satisfies the R1.2 requirements.

## 2. Product Intent

Deliver R1.2 inventory and commercial capability on the existing Anita platform, with one system of record per data domain, while keeping the door open to an external finance system for invoices, payments and e-invoicing if D-06 funds billing. ERPNext is evaluated as an integration or reimplementation candidate, not as a replacement for the field-service core.

## 3. Target Users & Personas

| Persona | Role in this decision | Primary need |
|---|---|---|
| Field engineer | Uses Android to capture visits, materials and quotations at site | Offline-capable quotation/material flows; one app, no ERP login |
| Reporting manager | Approves tickets, quotations, discounts and material decisions | Clear queues, thresholds, audit trail |
| Inventory / stores | Approves movements, maintains part master, reconciles stock | Accurate availability, locations, negative-stock control |
| Master-data admin | Owns centres, equipment, models and CRM IDs | Clean masters, import/dry-run, duplicate detection |
| Finance / commercial | Owns GST rates, HSN/SAC, pricing policy and billing | Correct GST, quotation/PO records, invoice reconciliation |
| Customer / hospital | Receives quotation and service report; provides verification code | Timely, correct documents; no operational data exposure |
| Anita IT / delivery | Operates the platform and integrates finance | One runtime where possible; clear ownership and support |

## 4. Success Metrics

| Metric | Type | Target | Source |
|---|---|---|---|
| First-visit completion | North Star | ≥ 85% | BRD §3.6 |
| Service-report compliance | Guardrail | ≥ 98% of completed tickets | BRD §3.6 |
| Inventory variance | Guardrail | < 3% | BRD §3.6 |
| Quotation turnaround | Guardrail | Same visit | BRD §3.6 |
| Duplicate-centre rate | Guardrail | < 2% | BRD §3.6 |
| P95 read / write latency | Guardrail | ≤ 300 ms / ≤ 500 ms | NFR-04 |
| Availability / RPO / RTO | Guardrail | 99.5% / ≤ 15 min / ≤ 4 h | NFR-06 |
| Scale | Guardrail | 500 users, 2,000 tickets/month, 100k attachments/year | NFR-10 |

## 5. MVP Scope

| MVP In | MVP Out |
|---|---|
| Module fit against BRD and live code | Replacing the field-service core |
| Options: replatform, hybrid, standalone, finance integration | Supplier procurement, GRN, incoming QC |
| Required changes and impact analysis | Sales orders, dispatch, POS |
| Risks and effort bands | General ledger, AP/AR, payroll |
| Decision triggers for revisiting ERPNext | Full delivery plan and story breakdown |
| R1.2 `INV` part-master and availability slice | Committed estimates or vendor contracts |
| R1.2 `COM` quotation, GST, customer PO and release slice | Legal advice on GPLv3 obligations |
| `CMP` service report and close-job | Production ERPNext before OQ-08 and Gate 0 |
| `MOD-06` outbox/dispatcher foundation | |
| Contract, dashboard and Android changes | |

## 6. Non-goals

- Building a general ledger, accounts payable/receivable or payroll.
- Supplier procurement, goods receipt, incoming QC, sales orders, dispatch or POS.
- Replacing the field-service core (OCR intake, centre matching, tickets, verification, completion).
- A full 11-stage delivery plan, story breakdown or committed estimate.
- Legal advice on GPLv3 obligations.
- Any production ERPNext integration before OQ-08 is signed and Gate 0 is closed.

## 7. Assumptions

| ID | Assumption | Classification | Why it is safe to proceed |
|---|---|---|---|
| AS-01 | Anita's current finance stack is unknown; no ERPNext, Tally or HRMS reference exists anywhere in the repo | Code-observed + Unknown | The study presents a conditional branch for an existing ERPNext estate |
| AS-02 | The delivery team is fluent in FastAPI/PostgreSQL/Next.js/Kotlin and has no evidenced Frappe/MariaDB production skill | Code-observed + Assumed | Skills are treated as a cost/risk factor, not a blocker |
| AS-03 | The BRD's customer PO is **not** supplier procurement; there is no GRN, incoming QC, sales-order or dispatch requirement | Document-observed | BRD §4.2, §7.7–7.8; `docs/build-brds/delta/33_System_of_Record_and_Migration_Matrix_v1.0.md` |
| AS-04 | Billing (FR-061) remains optional under D-06 / ADR-014 | Document-observed | BRD §7.8; `architecture/decision_log.json` ADR-014 |
| AS-05 | NFR-10 volume is authoritative for capacity and does not justify a heavy ERP runtime | Document-observed | BRD §10 |
| AS-06 | Single-tenant, India-resident deployment remains mandatory | Document-observed | ADR-001, ADR-002 |
