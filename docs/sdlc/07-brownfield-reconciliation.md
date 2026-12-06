> **Lens:** TPO + Architect · **Decided by:** TPO (asset disposition), Architect (integration shape) · **Inputs:** `06-erpnext-feasibility-impact.md`, live code, BRD v2.2, contract/event registries, deploy config · **Engagement:** Brownfield

# Brownfield Reconciliation — ERPNext Feasibility

## 1. Asset classification

| Asset | Class | Disposition | Evidence |
|---|---|---|---|
| FastAPI monolith + service layer | **Reusable** | Keep; add `COM`, extend `INV`/`MST`/`TKT`/`CMP` | `backend/app/services/`, `backend/app/api/v1/` |
| PostgreSQL schema + Alembic | **Refactor** | Add R1.2 tables/columns; money in paise; GSTIN/HSN | `backend/migrations/versions/`, BRD §9 |
| JWT + service-key auth | **Reusable** | Keep; add roles only if D-06 | `backend/app/api/deps.py` |
| Idempotency + audit | **Reusable** | Extend to new write paths; audit is manual today | `backend/app/api/idempotency.py`, `backend/app/services/audit.py` |
| Inventory ledger | **Refactor** | Add commercial fields, locations, serials, holds, availability | `backend/app/services/inventory.py`, `backend/app/db/models/inventory.py` |
| Ticket lifecycle | **Reusable** | Keep; add PMS/AMC schedules, assignment, job status | `backend/app/services/tickets.py` |
| Master data | **Refactor** | Add CRM IDs, contract/software fields, org grouping | `backend/app/db/models/master.py`, BRD §5.5 |
| Verification/completion | **Reusable** | Add delivery channel and service-report PDF | `backend/app/services/verification.py`, `backend/app/services/tickets.py` |
| Notification outbox | **Debt → refactor** | Rows written, never dispatched; build dispatcher before any external sync | `backend/app/services/notifications.py` |
| Event contracts | **Debt → activate** | 22 families frozen but not emitted; 13 blocked on D-01/D-02/D-03/D-04/D-06/D-07 | `architecture/event_contract_registry.json` |
| Android `:app` | **Reusable/refactor** | Add quote/barcode/availability/PO; wire offline queue | `android/app/.../MainActivity.kt` |
| Android feature modules | **Debt** | Empty scaffolds; do not mistake for implemented modules | `android/settings.gradle.kts` |
| Dashboard `app/(app)` pages | **Reusable** | Add commercial/inventory/sync pages | `dashboard/app/(app)/` |
| Dashboard feature folders | **Debt** | README-only boundaries; no code | `dashboard/features/*/README.md` |
| Contract registry + CI checks | **Reusable** | Add operations/events; keep freeze discipline | `architecture/api_contract_registry.json`, `.github/workflows/architecture.yml` |
| Deployment (Compose/Helm/Terraform) | **Reusable** | Option C: same; Option B: add ERPNext stack | `deploy/`, `infra/terraform/` |
| S3 storage adapter | **Debt** | Terraform bucket exists, backend uses local disk | `backend/app/integrations/storage/local.py` |
| Observability | **Debt** | Config exists, stack not deployed | `deploy/observability/`, Helm chart |

## 2. Reconciliation notes

### REC-01 — ERPNext modules are not independently deployable

- **Conflict:** the brief asks to "integrate as standalone modules"; ERPNext Stock/Selling/Accounting are module folders in one Frappe app sharing MariaDB, Redis, workers and `bench`.
- **Decision:** follow the platform reality — treat "standalone" as either a separate ERPNext service over HTTP or a reimplementation on the Anita stack. Do not plan a code-level extraction.
- **Lens:** Architect
- **Affected artifacts:** `06-erpnext-feasibility-impact.md` §2.1, §4, §6.

### REC-02 — The contract baseline already owns the commercial surface

- **Conflict:** an ERPNext Selling integration would introduce a second quotation/PO model, while `contracts/openapi/com.yaml` and the events `quotation.issued`, `quotation.approved`, `po.received`, `parts.released` already define Anita's intended surface (frozen 2026-11-27, blocked on D-03).
- **Decision:** build `COM`; do not let ERPNext become the quotation/PO system of record. If ERPNext is adopted later, it consumes Anita events.
- **Lens:** Architect + TPO
- **Affected artifacts:** `06-erpnext-feasibility-impact.md` §8.2, §9 (CHG-04/05/10).

### REC-03 — BRD explicitly defers ERP integration

- **Conflict:** adopting ERPNext now would pre-empt OQ-08 (system of record) and contradict BRD §4.2 ("ERP/CRM/inventory integration until the system of record is confirmed").
- **Decision:** this study informs OQ-08; no production integration before the decision is signed. A sandbox PoC is allowed.
- **Lens:** PO + TPO
- **Affected artifacts:** `00-product-intent.md`, `06-erpnext-feasibility-impact.md` §8.4, §11.

### REC-04 — Inventory balances are derived, not materialised

- **Conflict:** ERPNext Stock assumes a stock ledger with valuation; Anita computes balances from an append-only transaction ledger on read.
- **Decision:** keep the derived model for R1.2; materialise only if measured latency or reporting requires it. Do not import ERPNext valuation semantics.
- **Lens:** Architect
- **Affected artifacts:** `06-erpnext-feasibility-impact.md` §8.3; `04-coverage-gap-analysis.md` GAP-03.

### REC-05 — Money, quantity and tax representations differ

- **Conflict:** Anita stores money in paise and quantities as `numeric(12,3)`; ERPNext stores currency decimals and UOM conversions.
- **Decision:** Anita remains authoritative for paise/precision; the connector performs explicit integer conversion and never uses floats. GSTIN/HSN are added to Anita masters regardless of path.
- **Lens:** Architect + TPO
- **Affected artifacts:** `06-erpnext-feasibility-impact.md` §8.3, §8.11; CHG-14.

### REC-06 — No event publisher or outbox dispatcher exists

- **Conflict:** the design assumes reliable event publication; the code writes notification rows but never sends them, and event contracts are not emitted.
- **Decision:** build the dispatcher before any external integration (Option C or B). This is `GAP-12` and CHG-09.
- **Lens:** Architect
- **Affected artifacts:** `06-erpnext-feasibility-impact.md` §8.6; `04-coverage-gap-analysis.md` GAP-12.

### REC-07 — Two identity models, one production constraint

- **Conflict:** Anita uses JWT + service key; ERPNext uses its own users/API keys. ADR-004 forbids static shared keys in production and requires workload identity.
- **Decision:** Option B needs a token broker/gateway or a scoped, time-boxed exception; never expose ERPNext API keys to Android or the browser.
- **Lens:** Architect + Security
- **Affected artifacts:** `06-erpnext-feasibility-impact.md` §8.5; RISK-07.

### REC-08 — Notifications are a stub, and quotations need delivery

- **Conflict:** FR-056 requires quotation email/WhatsApp delivery with delivery results; the notification outbox has no dispatcher or templates.
- **Decision:** implement delivery in R2 regardless of path; a quotation PDF without delivery does not satisfy FR-056.
- **Lens:** TPO
- **Affected artifacts:** `06-erpnext-feasibility-impact.md` §9 (CHG-11); `04-coverage-gap-analysis.md` GAP-15.

### REC-09 — "Purchase order" means customer PO, not procurement

- **Conflict:** ERPNext Buying is supplier procurement; BRD FR-057 captures the customer's PO to release parts.
- **Decision:** map customer PO to `COM.purchase_orders`; do not create suppliers/GRN. Revisit only if OQ-ERP-05 confirms procurement.
- **Lens:** BA + TPO
- **Affected artifacts:** `06-erpnext-feasibility-impact.md` ERP-02, Appendix A; CV-01.

### REC-10 — Android feature modules are scaffolds

- **Conflict:** the architecture names 10 feature modules, but only `core` modules have code; the working app is in `:app`, and the v1 offline queue is not wired.
- **Decision:** deliver new field screens in `:app` following the working pattern; do not claim feature-module completeness. Offline queue is a prerequisite for site quotation reliability.
- **Lens:** Architect
- **Affected artifacts:** `06-erpnext-feasibility-impact.md` §8.7, CHG-12.

### REC-11 — The deployment has no ERP-grade side-car stack

- **Conflict:** ERPNext assumes Redis, workers, MariaDB and `bench`; the current stack has Postgres, backend, dashboard and Helm only. Gate 0 is NO-GO on staging/restore.
- **Decision:** Option B must budget the full runtime and close Gate 0 first; Option C adds only an outbox worker.
- **Lens:** Architect + Ops
- **Affected artifacts:** `06-erpnext-feasibility-impact.md` §8.9, §8.10; RISK-04, RISK-06.

### REC-12 — Scale does not justify an ERP runtime

- **Conflict:** NFR-10 is 500 users / 2,000 tickets/month; ERPNext's operational footprint is sized for much larger estates.
- **Decision:** use scale as a disqualifier for Option A and a cost penalty for Option B, not as a reason to distribute Anita.
- **Lens:** TPO
- **Affected artifacts:** `06-erpnext-feasibility-impact.md` §6 scoring, §8.11.

### REC-13 — Deployment style directive: microservices target

- **Conflict:** the prior architecture recommended a modular monolith because the current scale does not require distributed services; the 2026-12-05 directive requires completely modular, standalone-deployable microservices with vertical/horizontal scaling and explicit protocol contracts.
- **Decision:** the target is microservices (`09-microservices-architecture.md`); the current monolith is the strangler migration source, not the end state. The functional boundaries and ERPNext verdict are unchanged. The dry run (`08-microservices-dry-run-report.md`) records the platform gaps that must close first.
- **Lens:** Architect + TPO
- **Affected artifacts:** `05-modularization.md` §1, `06-erpnext-feasibility-impact.md` §7.1/§11, `08-microservices-dry-run-report.md`, `09-microservices-architecture.md`.

## 3. Debt touched (resolve-now vs accept)

| Debt | Decision | Why |
|---|---|---|
| Notification dispatcher missing | **Resolve now** (CHG-09) | Required by FR-056/FR-067 and any integration |
| Event publisher missing | **Resolve now** (CHG-09) | Frozen events cannot stay decorative |
| S3 adapter missing | **Accept for R1.2**, resolve before production evidence scale | Not on the ERP decision path |
| Android offline queue unwired | **Resolve in R1.1** | Site quotation and material capture depend on it |
| Gate 0 NO-GO | **Resolve before production integration** | No ERP cutover on an unproven environment |
| Dashboard workload-identity path unwired | **Accept for pilot**, resolve before production | Service-key mode is local/pilot only per ADR-004 |
| Dashboard feature folders empty | **Accept** | Working pattern is `app/(app)`; do not block delivery on refactoring |

## 4. Completion bar

This reconciliation covers every service, client and deployment asset the ERPNext decision touches. No artifact proposes diverging from the existing stack without a `REC-xx` note and a concrete problem statement. The recommended Option C reuses the existing stack; Option B diverges only behind `REC-01`, `REC-07`, `REC-11` and `REC-12`.
