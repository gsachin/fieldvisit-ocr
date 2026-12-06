> **Lens:** TPO + Architect · **Decided by:** Architect (boundaries), TPO (delivery shape) · **Inputs:** `04-coverage-gap-analysis.md`, `06-erpnext-feasibility-impact.md`, BRD v2.2, `architecture/boundaries.json`, `architecture/api_contract_registry.json` · **Engagement:** Brownfield · **Defines:** MOD-01 … MOD-07

# Modularization — Target Modules for the ERP-Adjacent Scope

## 1. Decomposition decision

**Target: microservices. Migration source: the existing modular monolith.** The 2026-12-05 directive requires independently deployable services, vertical and horizontal scaling, and explicit protocol contracts. The current FastAPI deployable is the strangler source; the module boundaries below are the service boundaries. Each module must become a standalone deployable with its own database/schema, OpenAPI/protobuf/event contracts, health and readiness probes, SLO, migration job and rollback — see `09-microservices-architecture.md` §9 and §12.

At 500 users and 2,000 tickets/month (NFR-10), scale does **not** require microservices. The choice is strategic and organizational; the operational cost is stated openly in `09-microservices-architecture.md` §14. The extraction path follows ADR-010 and is phased leaf-first so the monolith remains the fallback until each service is proven.

**Why the boundaries follow ERPNext modules only where the semantics match.** Stock maps to `INV`; Selling maps to `COM`; Quality and Maintenance partly map to `TKT`/`CMP`; Support maps to `TKT`; CRM maps to `MST`; Accounting is deliberately outside (a finance system). The boundaries are set by Anita's domain and contract baseline, not by ERPNext's module folders.

## 2. Module map

### MOD-01 — Master data (`MST`)

- **Responsibility:** centres, addresses, models, equipment, CRM identifiers and organisation grouping.
- **Owns:** `centres`, `addresses`, `models`, `equipment`, `centre_change_requests`.
- **Exposes / depends on:** centre and equipment APIs; `centre.*`, `equipment.created` events; depends on IAM and AUD.
- **Phase:** R1.1.

### MOD-02 — Service workflow (`TKT`)

- **Responsibility:** tickets, types, approval rules, assignment, job status, observations and PMS/AMC schedules.
- **Owns:** `tickets`, `ticket_events`, `service_types`, `approval_rules`, `maintenance_schedules`.
- **Exposes / depends on:** ticket APIs and lifecycle events; depends on MST, IAM, NTF and AUD.
- **Phase:** R1.1–R1.2.

### MOD-03 — Inventory (`INV`)

- **Responsibility:** part master, stock locations, signed ledger, availability and holds.
- **Owns:** `materials`, `inventory_transactions`, `inventory_holds`.
- **Exposes / depends on:** material, availability and ledger APIs; material events; depends on TKT, AUD and NTF.
- **Phase:** R1.2.

### MOD-04 — Commercial (`COM`)

- **Responsibility:** quotations, quotation lines, customer POs, PO lines, releases and the commercial register.
- **Owns:** `quotations`, `quotation_lines`, `purchase_orders`, `po_lines`, `delivery_events`.
- **Exposes / depends on:** quotation, PO and release APIs; commercial events; depends on MST, TKT, INV, AUD and NTF.
- **Phase:** R1.2.

### MOD-05 — Verification & reports (`CMP`)

- **Responsibility:** verification codes, service reports, feedback and equipment history.
- **Owns:** `verification_codes`, `service_reports`; feedback fields on tickets.
- **Exposes / depends on:** verification, close and report APIs; `report.generated`; depends on TKT, MST, DOC and AUD.
- **Phase:** R1.1–R1.2.

### MOD-06 — Integration foundation (`NTF`/`AUD`)

- **Responsibility:** outbox, CloudEvents publication, notification delivery, external references and reconciliation.
- **Owns:** `notifications_outbox`, `outbox_events`, `external_refs`, `audit_log`, `idempotency_keys`.
- **Exposes / depends on:** internal dispatcher and admin status APIs; used by all modules.
- **Phase:** R1.1.

### MOD-07 — Finance connector (conditional)

- **Responsibility:** adapter to an external finance system; invoice, payment and e-invoice exchange.
- **Owns:** mapping and checkpoint tables only; no financial ledger.
- **Exposes / depends on:** internal connector and admin reconciliation; depends on MOD-04 and MOD-06.
- **Phase:** R3, only if D-06.

## 3. Boundary rationale

- **MOD-01 vs MOD-02:** centres/equipment are long-lived masters; tickets are transactional. A ticket references a centre and equipment by ID, never copies master fields.
- **MOD-02 vs MOD-03:** tickets request material movements; `INV` owns stock state and approval. `TKT` never writes the ledger directly.
- **MOD-03 vs MOD-04:** `COM` owns price, quotation and customer PO; `INV` owns quantity and availability. A parts release is a `COM` decision executed as an `INV` movement.
- **MOD-04 vs MOD-07:** `COM` never talks to a finance API directly; it emits an event, and `MOD-07` owns the external protocol, retries and mapping.
- **MOD-05 vs MOD-02:** the completion gate belongs to `TKT`; verification and the service-report document belong to `CMP`.
- **MOD-06 is shared infrastructure, not a domain module.** It owns delivery mechanics and must not contain business rules.

These edges extend the allowed service edges in `architecture/boundaries.json`; the boundary checker must be updated in the same change as the code.

## 4. Module-to-ERPNext mapping

| ERPNext module | Anita module | Match |
|---|---|---|
| Stock | MOD-03 Inventory | Partial — parts, locations and ledger; no valuation/batches |
| Selling | MOD-04 Commercial | Partial — quotations and customer PO; no sales order/dispatch |
| Quality | MOD-02/05 checklists | Semantics mismatch — field checklist, not goods inspection |
| Maintenance | MOD-02 schedules | Partial — PMS/AMC schedules create tickets |
| Support | MOD-02 tickets | Covered by the field-service lifecycle |
| CRM | MOD-01 master data | Partial — centre master and imported CRM IDs; no pipeline |
| Accounting | MOD-07 connector | Not implemented; external finance only |
| Buying / Projects / HRMS / Manufacturing / POS | None | Not applicable |

## 5. Extraction path (why this is safe)

Each module has a service layer, an API router, its own tables and an event contract. Extraction is now the **target**, not an option: a module is moved behind the gateway without changing Android or the dashboard, using the phase sequence in `09-microservices-architecture.md` §12. The preconditions per service are a stable contract, an owned database/schema, an outbox, health/readiness, SLOs and a rollback path. The migration is a strangler: the monolith keeps serving until the extracted service passes reconciliation and load gates.

## 6. Boundary risks

| Risk | Mitigation |
|---|---|
| `COM` and `INV` both need part price and availability → duplicate reads | `COM` reads `INV` through its service contract; no shared table writes |
| `TKT` completion needs verification and service report → circular dependency | `TKT` calls `CMP` for verification status; `CMP` emits `report.generated`; no reverse write |
| `MOD-06` becomes a god module | Keep it transport-only; business rules stay in domain modules |
| Event ordering across quotation → PO → release | Partition by quotation/PO aggregate key; consumers idempotent |
| ERPNext connector leaks into domain services | Adapter interface in `app/integrations/`; services only emit events |
