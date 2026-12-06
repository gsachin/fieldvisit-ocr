> **Lens:** TPO + Architect · **Decided by:** TPO (feasibility), Architect (integration design), PO (scope and accepted gaps) · **Inputs:** `00-product-intent.md`, BRD v2.2, HLD/LLD, backend/dashboard/Android code, `architecture/*.json`, `contracts/*`, user-provided ERPNext architecture overview, ERPNext v16 public docs · **Engagement:** Brownfield · **Date:** 2026-12-05

# ERPNext Module Replay / Integration — Feasibility & Impact Study

## 1. Executive decision

**Bottom line.** ERPNext modules cannot be "replayed as standalone modules" in the sense the brief implies. In ERPNext, Stock, Selling, Accounting and the rest are **module folders inside one Frappe application**; they share one MariaDB database, Redis, worker pool, permission model and `bench` runtime. There is no supported way to extract Stock alone and run it beside the Anita platform. The real choice is therefore:

1. **Integrate** ERPNext as a separate back-office over its REST/webhook boundary, or
2. **Reimplement** the needed slices inside the existing Anita stack.

**Recommendation.** Use **Option C — standalone modular extension of Anita** for the field-service capabilities (inventory, commercial/quotations, maintenance scheduling, quality checklists, support). Add **Option D — a narrow external finance/GST integration** only if D-06 funds billing. Keep **Option B — a constrained ERPNext back-office** as a fallback if Anita already runs ERPNext or a corporate mandate requires it. Reject **Option A — a full replatform onto ERPNext**.

> **2026-12-05 re-validation (executed dry run).** The ERPNext verdict stands: `08-microservices-dry-run-report.md` re-ran the tests, 18 repository gates, a live API smoke test and a 12-service readiness scan. The deployment target is now **microservices** per the 2026-12-05 directive; `09-microservices-architecture.md` defines the standalone services, protocols, security and scaling. The modular-monolith language in §7.1 and §11 describes the **migration source** and the R1.2 delivery shape, not the end state. ERPNext remains an external system behind `ERP-CONN`, never a module inside an Anita service.

Why: the BRD's R1.2 scope is narrower than ERPNext's modules (no supplier procurement, no accounting, no sales orders/dispatch, no warehouse valuation); the project has already specified the matching `INV`, `COM` and `CMP` modules and frozen their contracts and events; the operational scale (500 users, 2,000 tickets/month) does not justify a second ERP runtime; and ERPNext cannot serve the offline Android field flow that is the product's differentiator.

**What would change this answer**

| Trigger | Effect |
|---|---|
| Anita already operates ERPNext for finance/stock | Option B becomes cheaper; still keep field-service masters and tickets in Anita |
| D-06 makes billing/e-invoicing mandatory | Option D moves from conditional to in-scope; choose the finance system by existing estate, not module breadth |
| Finance requires FIFO/moving-average valuation or multi-warehouse | Re-open ERPNext Stock as a candidate for the financial ledger only |
| Corporate IT mandates a single ERP | Option B with a strict SoR split; do not replatform the field core |

## 2. Feasibility frame

### 2.1 What "replay as a standalone module" can and cannot mean

| Interpretation | Feasible? | Why |
|---|---|---|
| Extract the ERPNext Stock/Selling/etc. code and deploy it as an independent service | **No** | ERPNext module code depends on Frappe framework, DocType metadata, MariaDB schema, permissions, hooks, Redis and workers. It is one application, not a set of services |
| Run ERPNext as a separate system and call its modules over REST | **Yes** | REST `/api/resource/...`, whitelisted RPC methods and webhooks are supported; the boundary is HTTP, not code |
| Reimplement the behaviour of selected ERPNext modules on the Anita stack | **Yes, with effort** | Requires domain design, schema, contracts, UI and tests; no ERPNext code involved |
| Use ERPNext DocTypes as a library inside FastAPI | **No** | Different ORM, database dialect, permission model and runtime |

**Consequence:** the study treats "replay" as *reimplement the behaviour*, and "integrate" as *run ERPNext separately and exchange data*. It does not assume module-level extraction.

### 2.2 Platform comparison

| Dimension | Anita today | ERPNext v16 |
|---|---|---|
| Runtime | FastAPI (Python), uvicorn, one monolith deployable | Frappe/Python + Node Socket.IO + Gunicorn, `bench` |
| Database | PostgreSQL 16 (SQLite in local dev) | MariaDB 11.8, one database per site |
| Cache/queue | None; in-process rate limit; PostgreSQL outbox table | Redis cache, queue, pub/sub; background workers |
| Auth | HS256 JWT for users + `X-Service-Key` for the dashboard BFF; flat roles; ADR-004 requires workload identity in production | Frappe users/roles; API key + secret or session; role permissions per DocType |
| API style | Versioned `/v1` REST, 12 frozen OpenAPI contracts, 49 implemented operations | `/api/resource/{DocType}`, `/api/method/...`; no native idempotency key |
| Events | 22 frozen CloudEvents schemas, not yet emitted; notification outbox has no dispatcher | Frappe hooks, scheduler, webhooks; no native outbox/idempotent consumer |
| Deployment | Docker Compose locally; Helm (backend + dashboard, 2 replicas); RDS PostgreSQL; no Redis/Kafka/worker deployed | Bench + MariaDB + Redis + Node + workers + nginx; separate backup/upgrade lifecycle |
| Licence | Proprietary/client project | ERPNext GPLv3; Frappe framework MIT; `bench` GPLv3; Frappe/ERPNext trademarks |
| Release cadence | Controlled by the project | v16.0 Jan 2026; v16.50 Oct 2026; monthly minor/major releases; v16 supported to end-2029 |
| Scale fit | 500 users / 2,000 tickets/month per NFR-10 | Far above this scale; operational footprint is the cost, not the ceiling |

**Evidence classification:** Anita facts are **Code-observed** (`backend/`, `deploy/`, `contracts/`, `architecture/`). ERPNext facts are **User-provided** (pasted architecture) plus **Document-observed** (public docs, December 2026). Licence and release facts are **Document-observed** (see §12).

### 2.3 Decision criteria

| Criterion | Weight | Why it matters here |
|---|---|---|
| Fit to BRD R1.2 / R3 | 25% | The goal is the specified field-service scope, not generic ERP breadth |
| Time to first value | 15% | R1.1/R1.2 dates are the business commitment |
| Total cost of ownership | 15% | Includes infrastructure, upgrades, skills and integration maintenance |
| Delivery and technical risk | 15% | Frozen contracts, Gate 0 NO-GO, small team |
| Operational burden | 10% | A second runtime is a permanent cost |
| Data ownership / integrity | 10% | Duplicate masters and dual stock ledgers are the classic ERP-integration failure |
| Field / offline UX | 5% | Offline Android is a hard requirement (NFR-03, FR-066) |
| Licensing / lock-in | 5% | GPLv3 and upgrade surface |

## 3. Current-state baseline (what the answer must fit)

**Backend.** 20 live tables, one PostgreSQL database, one FastAPI deployable. Implemented domains: identity/users/roles/teams; centre/address master with change requests; equipment/models; submissions and OCR extraction; tickets with approval and lifecycle events; materials and a per-ticket signed inventory ledger with derived balances; verification codes; feedback; attachments; audit log; idempotency keys. See `backend/app/db/models/*.py`, `backend/app/services/*.py`, `architecture/table_ownership.json`.

**Planned but absent.** Quotations and quotation lines, purchase orders and PO lines, delivery events, inventory holds, service reports, notification templates/delivery receipts, import/report/export jobs, catalogue sync events. See `architecture/table_ownership.json` (R1.1–R3 entries). Commercial (`COM`) and reporting (`RPT`) have frozen contracts but zero implemented operations; their event families are frozen but blocked on D-03/D-06.

**Contracts.** 12 service OpenAPI files, all `frozen` at 2026-11-27; 49 implemented operations in the registry, 56 in the committed snapshot; 22 event families; one consumer manifest (`contracts/consumers/dashboard.json`); Android model parity checked directly against `ApiModels.kt`. Additive changes require a snapshot update; breaking changes require `/v2`.

**Runtime reality.** Local Compose runs Postgres, backend and dashboard only. Helm runs two backend replicas and two dashboard replicas. No Redis, Kafka, worker or separate service deployment exists. S3 is provisioned in Terraform but the backend still uses local disk storage. Gate 0 is recorded **NO-GO / NOT READY** on staging and restore evidence, despite the later contract freeze.

**Android reality.** The 10 feature modules are Gradle scaffolds with no Kotlin files; the working UI/data/sync code lives in `:app`. The v1 centre flow requires connectivity; the Room/WorkManager offline queue is legacy and not wired to v1. The offline action graph exists in `core:domain` but has no adapter. Any new field capability is therefore an `:app` change plus a planned offline-queue change, not a drop-in feature-module addition.

**Decisions that constrain the design.** ADR-001 single tenant; ADR-002 India primary/backup; ADR-004 workload identity and no static shared key in production; ADR-005 Kafka + schema registry as the target event platform; ADR-007 PostgreSQL per service and no cross-service joins; ADR-014 billing out of scope. These are signed with conditions and remain the governing architecture.

## 4. Module-by-module feasibility

**Lens:** TPO (fit and effort) + Architect (integration shape). Effort bands are indicative, derived from BRD scope; they are not commitments.

| ID | ERPNext module | Anita equivalent | Fit | Verdict |
|---|---|---|---|---|
| ERP-01 | Stock | `INV` — materials, per-ticket ledger, derived balances | Partial | **Extend `INV`; do not adopt ERPNext Stock now** |
| ERP-02 | Buying | None; FR-057 is a *customer* PO | None | **Not applicable; do not adopt** |
| ERP-03 | Selling | `COM` — quotations, customer PO, releases | Partial / narrower | **Build `COM`; do not adopt ERPNext Selling** |
| ERP-04 | Accounting | None; billing optional (FR-061, D-06) | Conditional | **Integrate external finance only if D-06** |
| ERP-05 | Quality | `TKT`/`CMP` — checklists, verification, completion | Semantics mismatch | **Build field checklists; do not adopt ERPNext Quality** |
| ERP-06 | Maintenance | `TKT` — PMS/AMC ticket types; no schedule entity | Partial | **Extend `TKT` with schedules; no ERPNext Maintenance** |
| ERP-07 | Support | `TKT` — full ticket lifecycle | Covered | **Keep `TKT`; no ERPNext Support** |
| ERP-08 | CRM | `MST` — centre master and imported CRM IDs | Partial | **Keep `MST`; no CRM product** |
| ERP-09 | Projects | None | None | **Do not adopt** |
| ERP-10 | HRMS | IAM only | None | **Do not adopt** |
| ERP-11 | India Compliance | `COM` GST fields; e-invoice only if billing | Conditional | **GST in `COM`; GSP/India Compliance only if D-06** |
| ERP-12 | Assets | `MST` equipment register | Partial | **Extend equipment; no ERPNext Assets** |
| ERP-13 | Manufacturing / Subcontracting / POS | None | None | **Do not adopt** |
| ERP-14 | Website / Portal | `RPT` catalogue sync (R3); public marketing site | Not applicable | **Do not adopt; keep controlled catalogue sync** |

### ERP-01 — Stock (partial; extend `INV`)

ERPNext Stock covers items, warehouses, batches/serials, stock entries, reorder levels, valuation (FIFO/moving average), landed cost and quality inspection. Anita needs a narrower thing: a part master with price/GST/HSN/barcode/image, per-location availability, a ticket-linked ledger that changes stock only on approval, serial numbers on serialised parts, and an auditable negative-stock override (FR-023–FR-025, FR-050–FR-054). The proposed/approved movement model is custom to Anita; ERPNext's Stock Entry does not model "engineer proposes, inventory approves" without custom DocTypes. **Verdict: extend `INV`.** Adopt ERPNext Stock only if finance later requires statutory valuation or multi-warehouse stock, which BRD v2.2 does not.

### ERP-02 — Buying (not applicable)

ERPNext Buying is supplier procurement: suppliers, RFQs, purchase orders, goods receipt, supplier invoices. The BRD's "purchase order" is the **customer's** PO captured against an Anita quotation to release parts (FR-057). There is no supplier, GRN, incoming QC or accounts-payable requirement in scope. **Verdict: do not adopt.** If procurement is added later, it belongs to finance/procurement, not to the field-service product.

### ERP-03 — Selling (partial; build `COM`)

ERPNext Selling covers quotations, sales orders, delivery notes, pricing rules and sales invoices. Anita needs quotations created **at the customer site, offline-capable**, linked to a Ticket ID and Customer/Centre CRM ID, with HSN/SAC, discount, GST (CGST/SGST or IGST by place of supply), totals, terms, validity, PDF, delivery log and a quotation/PO register (FR-055–FR-059). ERPNext can produce quotations, but its order-to-delivery model and desk/API workflow do not match offline field creation or the ticket/verification lifecycle. The `COM` contract already exists with exactly the required surface. **Verdict: build `COM` in R1.2.**

### ERP-04 — Accounting (conditional; integrate, never build)

ERPNext Accounting is a full GL: chart of accounts, journals, invoices, payments, taxes, multi-currency, banking, budgets and statements. The BRD excludes accounting integration until the system of record is confirmed (IN-09, OQ-08) and makes billing optional (FR-061, D-06, ADR-014). Building a GL would be a multi-quarter distraction with statutory risk. **Verdict: if D-06 funds billing, integrate an external finance system** — ERPNext Accounts if Anita already runs ERPNext, otherwise the finance team's existing system (commonly Tally or Zoho Books in this segment). Keep Anita as the operational SoR; finance remains the financial SoR.

### ERP-05 — Quality (semantics mismatch; build checklists)

ERPNext Quality Inspection is attached to purchase receipts, delivery notes and work orders for manufactured/purchased goods. Anita's "quality" is a field-service checklist (contrast leakage, mishandling, excess reuse, photograph taken) plus the customer-held verification code and completion gate (FR-027/028/048). These are different problems. **Verdict: extend the existing `service_types.checklist` JSON into structured, configurable visit checklists in `TKT`/`CMP`; do not adopt ERPNext Quality.**

### ERP-06 — Maintenance (partial; extend `TKT`)

ERPNext Maintenance schedules and visits link to Assets and generate maintenance work. Anita already has PMS/AMC/preventive ticket types and an equipment register; what is missing is a schedule entity that materialises preventive tickets. Adding ERPNext Maintenance would create a second visit-execution system beside the Android ticket flow. **Verdict: add a `maintenance_schedules` table and a scheduler that creates `TKT` tickets; no ERPNext Maintenance.**

### ERP-07 — Support (covered; keep `TKT`)

ERPNext Support/Helpdesk manages issues, SLAs and warranty claims. Anita's tickets already carry approval, assignment, job status, parts, observations, completion gate, verification and feedback — the field-service semantics ERPNext Support does not model. **Verdict: keep `TKT`; add SLA/ageing fields and a warranty/AMC flag if the BRD confirms them.**

### ERP-08 — CRM (partial; keep `MST`)

ERPNext CRM manages leads, opportunities and campaigns. Anita's "CRM ID" is an imported identifier for a customer/centre or an installed asset (§5.5); the centre master, duplicate matching and change-request approval already implement the needed master-data behaviour. There is no lead-pipeline requirement. **Verdict: keep `MST`; do not introduce a CRM product.** If sales pipeline becomes a requirement, integrate a CRM rather than adding it to the field app.

### ERP-09 — Projects (not applicable)

Tickets are the unit of work; timesheets, project costing and task boards are not requirements. **Verdict: do not adopt.**

### ERP-10 — HRMS (not applicable)

Users, roles and teams are IAM data. Payroll, leave and attendance are outside the BRD and belong to the company's HR system. **Verdict: do not adopt.**

### ERP-11 — India Compliance (conditional)

The India Compliance app provides GST, e-invoicing and e-way bill behaviour for ERPNext documents; it must track the ERPNext major version (v16 line, e.g., v16.6.x) and upgrades must move in lockstep. Anita needs GST **calculation and quotation/PO fields** now (FR-055–FR-058); e-invoicing is only a possibility under FR-061/D-06. **Verdict: implement GST maths and templates in `COM`; use a GSP or India Compliance only if billing is funded.** If ERPNext Accounts is chosen, India Compliance is the natural companion — with the version-lockstep and upgrade-testing cost.

### ERP-12 — Assets (partial; extend equipment)

ERPNext Assets handles fixed-asset capitalisation, depreciation and maintenance. Anita's equipment register is the operational installed base (serial, warranty, install date, contract status). Depreciation is finance's job. **Verdict: extend the equipment master with the R1.1 fields; do not adopt ERPNext Assets.**

### ERP-13 — Manufacturing / Subcontracting / POS (not applicable)

No BOM, work order, subcontracting or retail counter requirement exists. **Verdict: do not adopt.**

### ERP-14 — Website / Portal (not applicable)

ERPNext's website and portal provide customer/supplier login and simple e-commerce. Anita's website is a public marketing destination that may receive approved catalogue data (FR-031/FR-032, R3); the BRD explicitly forbids exposing visits, contacts, verification codes or stock movements. Customer self-service is out of scope. **Verdict: do not adopt; keep the controlled catalogue sync in `RPT`.**

## 5. Where the pasted ERPNext advice diverges from the BRD

The rows below correspond one-to-one to `CV-01`…`CV-08` in `04-coverage-gap-analysis.md` §6, where the evidence and resolution are recorded.

| Advice item | Advice | BRD reality | Consequence |
|---|---|---|---|
| A (CV-01) | "Core set is Stock, Buying, Selling, Accounting, Quality, Maintenance, Support plus India Compliance" | No supplier procurement, no accounting, no sales-order/dispatch; Selling is site quotation + customer PO; Quality is field checklists | Do not size the programme as an ERP implementation |
| B (CV-02) | "Modules are standard apps on the framework" | Modules share one Frappe runtime and MariaDB; they are not independently deployable | "Replay as standalone modules" becomes reimplementation, not extraction |
| C (CV-03) | "Maintenance covers service schedules and visits — useful for equipment AMC" | Anita already executes visits as tickets; adding ERPNext Maintenance creates two execution systems | Add schedules to `TKT`, not a second visit engine |
| D (CV-04) | "CRM: leads, opportunities, campaigns" | CRM ID is an imported business identifier; no pipeline requirement | Keep `MST`; no CRM product |
| E (CV-05) | "Quality: inspections, goals, procedures, non-conformance" | Quality is a visit checklist + customer verification + completion gate | Build field checklists; ERPNext Quality is a goods-inspection model |
| F (CV-06) | "India Compliance: GST, e-invoicing, e-way bill" | GST quotation fields now; e-invoice only if billing is funded (FR-061/D-06) | GST in `COM`; GSP conditional |
| G (CV-07) | "Custom apps leave core untouched, so upgrades stay clean" | Custom DocTypes, scripts, hooks and print formats are upgrade surface; v16 changes hooks/APIs and ships monthly | Budget regression testing per ERPNext release if adopted |
| H (CV-08) | "Standard v16 stack" | ERPNext v16 needs Python 3.14, Node 24, MariaDB 11.8; Anita runs FastAPI/Postgres/Next.js | A hybrid adds a second runtime and skill set |

The full contradiction register and gap list are in `04-coverage-gap-analysis.md` (`CV-01`…`CV-08`, `GAP-01`…`GAP-15`).

## 6. Options analysis

### Option A — Full replatform onto ERPNext

Replace the Anita backend with ERPNext plus a custom Frappe app for tickets, OCR intake, verification and the Android API; keep Android as a client.

- **Buys:** one ERP platform; finance, stock, buying, selling, HRMS available if configured.
- **Costs:** reimplements the field-service core that already works (OCR intake, centre matching, approval, verification, completion gating, offline queue); requires Frappe/MariaDB/bench skills; GPLv3 distribution review; 9–15 months; high regression risk; Gate 0 already NO-GO.
- **Verdict: reject.** The product's differentiators are exactly the parts ERPNext does not provide.

### Option B — Hybrid: ERPNext as a separate back-office

Run ERPNext v16 alongside Anita. ERPNext owns finance and statutory stock valuation; Anita owns operational masters, tickets, service stock ledger, quotations and customer POs. Integrate over REST/webhooks with an outbox, mapping table and reconciliation.

- **Buys:** ERP-grade accounting/GST and, if needed, purchasing/HR without rebuilding them; a future path to a single corporate ERP.
- **Costs:** second runtime (MariaDB, Redis, Node, workers, bench); identity bridge; duplicate master data unless ownership is strict; integration foundation (outbox, mapping, reconciliation, DLQ); monthly ERPNext upgrades with India Compliance lockstep; 0.25–0.5 FTE ongoing; 28–40 person-weeks initial.
- **Wins when:** Anita already runs ERPNext; finance requires ERP-grade controls; corporate IT mandates one ERP; procurement/HR must be integrated.
- **Verdict: acceptable fallback, not the default.**

### Option C — Standalone modular extension of Anita (recommended)

Deliver the needed ERP-adjacent capabilities in the existing FastAPI/PostgreSQL/Next.js/Android stack, as bounded modules: `MST`, `TKT`, `INV`, `COM`, `CMP`, plus a shared integration/outbox foundation.

- **Buys:** one runtime, one identity, one contract baseline, one audit/idempotency model; offline field flow preserved; no GPL or second-stack risk; incremental delivery against R1.2.
- **Costs:** building quotation/GST/PDF and inventory depth; no GL (by design); requires disciplined module boundaries and contract updates; 20–30 person-weeks for R1.2.
- **Verdict: recommended.**

### Option D — External finance/GST integration (conditional add-on)

When D-06 funds billing, add a finance connector: Anita sends invoice requests/quotation/PO references; the finance system returns invoice numbers, payment status and e-invoice IRN; Anita never duplicates the GL.

- **Buys:** statutory compliance without building accounting; finance keeps its own controls.
- **Costs:** 8–12 person-weeks plus vendor/GSP configuration; mapping and reconciliation; ongoing reconciliation ownership.
- **Verdict: recommended only if D-06 is approved. Complementary to C, not an alternative.**

### Scoring

Scores are 1–5 (5 best), derived by the TPO/Architect from the evidence above; weights from §2.3. They are decision aids, not measurements.

| Criterion (weight) | A Replatform | B Hybrid | C Standalone | D Finance add-on |
|---|---:|---:|---:|---:|
| BRD fit (25%) | 1 | 3 | 5 | 4 |
| Time to first value (15%) | 1 | 2 | 4 | 4 |
| TCO (15%) | 1 | 2 | 4 | 4 |
| Delivery/technical risk (15%) | 1 | 2 | 4 | 3 |
| Operational burden (10%) | 1 | 2 | 5 | 4 |
| Data ownership/integrity (10%) | 2 | 3 | 5 | 3 |
| Field/offline UX (5%) | 1 | 3 | 5 | 4 |
| Licensing/lock-in (5%) | 2 | 2 | 5 | 3 |
| **Weighted score** | **1.15** | **2.40** | **4.55** | **3.70** |

**Decision:** **C now; D when D-06 is approved; B only on the triggers in §1; A rejected.**

**Microservices note (2026-12-05):** if Option C is delivered as the target microservices architecture (`09-microservices-architecture.md`), the TCO/risk scores for C fall materially — the platform foundation and 14-service migration add 9–15 months and 1–2 FTE ongoing. The ERPNext verdict does not change; the functional R1.2 slice can still ship on the monolith/contract boundary first.

## 7. Recommended target architecture

### 7.1 System view

```mermaid
flowchart TB
  subgraph CH["Channels"]
    APP["Android field app"]
    DASH["Next.js operations console"]
  end
  subgraph API["Anita FastAPI monolith"]
    GW["API /v1<br/>JWT + service identity"]
    MST["MST - master data"]
    TKT["TKT - service workflow"]
    INV["INV - spare-parts ledger"]
    COM["COM - quotations and customer PO"]
    CMP["CMP - verification and reports"]
    OUT["Outbox + event publisher"]
    AUD["AUD - audit and idempotency"]
  end
  PG[("PostgreSQL 16")]
  subgraph EXT["Optional external boundary - only after D-06"]
    FIN["Finance / ERP<br/>invoices, GL, payments"]
    GSP["GSP / e-invoice"]
  end
  APP -->|"HTTPS /v1"| GW
  DASH -->|"BFF, service identity"| GW
  GW --> MST
  GW --> TKT
  GW --> INV
  GW --> COM
  GW --> CMP
  MST --> PG
  TKT --> PG
  INV --> PG
  COM --> PG
  CMP --> PG
  AUD --> PG
  COM --> OUT
  TKT --> OUT
  INV --> OUT
  OUT -->|"HTTPS + idempotency"| FIN
  FIN --> GSP
  FIN -->|"invoice/payment status"| OUT
```

**Deployment shape (re-validated 2026-12-05):** the target is microservices per the directive; the diagram above is the migration source. `08-microservices-dry-run-report.md` and `09-microservices-architecture.md` define the standalone services, REST/WebSocket/gRPC/webhook/event contracts, zero-trust security and per-service scaling. At 500 users and 2,000 tickets/month, the monolith already meets the scale; microservices are a strategic choice with a materially higher operational cost. `COM` must exist as a contract before R1.2 even while it runs in the monolith (ADR-010).

### 7.2 Module map (target)

Module definitions, ownership and boundary rationale are in `05-modularization.md` (`MOD-01`…`MOD-07`). Summary:

| Module | Owns | Key additions | Depends on |
|---|---|---|---|
| Master data (`MST`) | Centres, addresses, models, equipment, CRM IDs, org/customer group | Customer/Centre CRM ID, Equipment CRM ID, contract status, software version, organisation grouping (R1.1) | IAM, AUD |
| Service workflow (`TKT`) | Tickets, types, approval rules, assignment, job status, observations | PMS/AMC schedules, reassignment, job status/incompletion reasons, structured checklists | MST, IAM, NTF, AUD |
| Inventory (`INV`) | Part master, stock locations, ledger, availability, holds | Price/GST/HSN/category/image/barcode, serials, locations, negative-stock override, availability views | TKT, AUD, NTF |
| Commercial (`COM`) | Quotations, quotation lines, customer POs, PO lines, releases, register | GST maths, numbering, status machines, PDF, delivery log, PO capture/release | MST, INV, TKT, AUD, NTF |
| Verification & reports (`CMP`) | Verification codes, service reports, feedback/history | Service report PDF, close-job, delivery channel, checklist output | TKT, MST, DOC, AUD |
| Integration foundation (NTF/AUD) | Outbox, event publication, notification delivery, external refs, reconciliation | Dispatcher, CloudEvents publisher, retries/DLQ, mapping table, reconciliation job | All modules |
| Finance connector (conditional) | Finance system adapter, invoice/payment/e-invoice exchange | Idempotent create/lookup, status sync, reconciliation | Commercial, integration foundation |

### 7.3 Data ownership matrix (the anti-duplication contract)

| Data domain | Operational SoR | Financial SoR | Sync direction | Conflict rule |
|---|---|---|---|---|
| Centres / customers | **Anita (`MST`)** | Mirror only if finance requires a customer record | Anita → external | Anita wins; external edits rejected or reconciled |
| Equipment / installed base | **Anita (`MST`)** | Optional asset mirror | Anita → external | Anita wins |
| Materials / parts | **Anita (`INV`)** | Item mirror for purchasing/valuation if ERP adopted | Anita → external | Anita wins item identity; external may add finance attributes |
| Sale price / discount | **Anita (`COM`)** | — | Anita → external on invoice request | Anita wins; finance approves thresholds |
| GST rate / HSN / tax rules | Anita stores the effective values | **Finance/tax** (statutory) | External → Anita for rate updates | Finance wins tax rates; Anita wins application |
| Operational stock ledger | **Anita (`INV`)** | — | Anita → external as consumption/reference | Anita wins operational quantities |
| Financial stock valuation | — | **External** (if ERP adopted) | External only | Never dual-write; reconcile periodically |
| Quotations / customer POs | **Anita (`COM`)** | Mirror/reference | Anita → external | Anita wins |
| Invoices / payments / GL | Reference only | **External** | External → Anita for status | External wins financial state |
| Tickets / service reports / verification | **Anita (`TKT`/`CMP`)** | — | Not exported | Anita wins; no external equivalent |

**Rule:** every synced row carries an `external_refs` mapping (`entity_type`, `local_id`, `external_system`, `external_id`, unique). No module writes another system's financial state, and no external system writes Anita's operational masters without an approved reconciliation path.

### 7.4 Critical flow — quotation to parts release (with failure leg)

```mermaid
sequenceDiagram
  autonumber
  actor ENG as Field engineer
  participant APP as Android app
  participant API as Anita API
  participant COM as COM
  participant INV as INV
  participant OUT as Outbox
  participant FIN as Finance system (optional)
  ENG->>APP: Create quotation at site (offline-capable)
  APP->>API: POST /v1/quotations (idempotency key)
  API->>COM: Validate ticket, centre, lines, GST
  COM->>COM: Calculate CGST/SGST or IGST, totals in paise
  COM->>API: Quotation Draft → Issued
  API-->>APP: Quotation number + PDF reference
  ENG->>APP: Capture customer PO
  APP->>API: POST /v1/purchase-orders (quotation_id, PO no, image)
  API->>COM: Validate PO against quotation and approval
  COM->>INV: Request parts release
  INV->>INV: Check availability; create proposed movements
  INV->>API: Release approved lines; negative stock blocked
  COM->>OUT: quotation.issued / po.received / parts.released
  alt Finance integration enabled
    OUT->>FIN: Invoice request (idempotent external ref)
    FIN-->>OUT: Invoice number + status
    OUT->>COM: Attach invoice reference
  else Finance down or not enabled
    OUT->>OUT: Retry with backoff; operator alert after threshold
    Note over OUT,COM: Parts release policy must not depend on finance availability
  end
```

**Failure rule:** parts release is an operational decision; it must not block on a finance system outage. Invoice creation is asynchronous and reconciled. This is the opposite of a synchronous ERP call chain and is why the outbox is mandatory.

## 8. Impact analysis

### 8.1 Impact summary

| Area | Option C — standalone | Option B — hybrid ERPNext | Severity |
|---|---|---|---|
| API / contracts | ~18–22 additive `/v1` operations; snapshot/registry updates; commercial events already exist | Same plus external integration endpoints/webhooks and new sync events | Medium |
| Database | ~7 new tables + material/equipment columns; Alembic 0003+ | Same plus mapping/reconciliation tables; MariaDB schema and naming-series mapping | Medium |
| Master data / SoR | Clean: Anita owns all operational masters | Dual ownership unless §7.3 is enforced; reconciliation overhead | High |
| Events / outbox | Build the missing dispatcher/publisher once | Same, plus external consumers, retries, DLQ, webhook receiver | High |
| Android | Quote, barcode, material availability, offline queue | Same; no direct ERP calls; no field-UX gain from ERP | Medium |
| Dashboard | Commercial register, inventory view, sync status | Plus mapping/error and reconciliation views | Medium |
| Identity / security | Reuse JWT/service identity; add roles | Bridge two identity systems; ERPNext API keys conflict with ADR-004 | High |
| Ops / infra | Same runtime; add a worker for schedules/outbox | New MariaDB/Redis/Node/bench stack, backups, monthly upgrades, 0.25–0.5 FTE | High |
| Testing / gates | GST golden tests, PDF, negative stock, offline replay | Plus ERPNext sandbox, integration contracts, reconciliation, upgrade regression | High |
| Cost / skills | Existing stack; 20–30 person-weeks for R1.2 | 28–40 person-weeks initial; new Frappe/MariaDB skills | High |
| Licensing / compliance | No new licence | GPLv3 review; India Compliance version lockstep; DPDP duplication | Medium |

### 8.2 API and contract impact

- **Baseline:** 12 frozen service contracts, 49 implemented operations in the registry, 56 operations in `docs/openapi.json`, 22 event families, one consumer manifest. Freeze rules: additive changes need a snapshot update; breaking changes need `/v2`; consumer manifests are minimums; no customer data/tokens in fixtures.
- **Option C:** add `COM` operations (`/v1/quotations`, `/quotations/{id}/send`, `/quotations/{id}/pdf`, `/purchase-orders`, `/releases`, `/commercial/register`), `INV` operations (`/materials/by-barcode/{code}`, `/availability`, `/inventory/variance`, signed adjustments), `CMP` operations (`/service-reports`, `/tickets/{ticket_id}/close`). The `COM` events (`quotation.issued`, `quotation.approved`, `po.received`, `parts.released`) already exist but are blocked on D-03; unblock them rather than inventing new names.
- **Option B:** additionally add an integration namespace or internal endpoints for ERPNext sync, plus event families for invoice/status exchange. ERPNext becomes an external consumer, not a contract owner. Do not expose ERPNext's raw DocType API to Android or the browser.
- **Gate impact:** every new path/operation requires registry + snapshot + CI checks (`check_api_contract_registry.py`, `check_openapi_contract.py --strict`, `check_event_contract_registry.py`, `check_consumer_contracts.py`, `check_contract_parity.py`). Budget 2–4 days per contract wave, not per endpoint.

### 8.3 Database and migration impact

New tables (derived from BRD §9.1): `quotations`, `quotation_lines`, `purchase_orders`, `po_lines`, `inventory_holds`, `service_reports`, `import_batches`, plus `maintenance_schedules`, `external_refs` (conditional). Columns added: material commercial fields (price, GST rate, HSN/SAC, category, image, barcode, minimum level, active), transaction serial/commercial links, equipment CRM ID/contract/software fields, centre CRM ID/sales tax details.

Data rules that affect schema: money in **paise** (integer), quantities `numeric(12,3)`, prices effective-dated, GSTIN 15 characters with state-code validation, HSN/SAC required on taxable lines, part number immutable after first movement, serial number required for Breakdown/Installation, negative stock blocked unless an authorised override is recorded, audit columns on every master.

**Option B adds:** `external_refs`, sync state, inbound/outbound checkpoints and reconciliation snapshots. ERPNext uses naming series (e.g., `SAL-ORD-2026-00001`) and decimal currency; Anita uses UUIDs and paise. The connector must translate both ways without float rounding.

### 8.4 Master data and system of record

This is the highest-risk area in any ERP integration. The BRD explicitly defers the system-of-record decision (OQ-08) and keeps local masters/ledger as the interim record. Option C preserves that interim model and makes the later decision cheap. Option B forces the decision before the integration is built: who owns centres/customers, materials/items, prices, tax rates, stock quantities and stock valuation. §7.3 is the proposed contract. **If the business cannot sign that matrix, Option B should not start.**

### 8.5 Identity, security and privacy

- **Option C:** reuse the existing JWT + service-key model and roles (`field_visitor`, `reporting_manager`, `master_data_admin`, `inventory_user`, `website_admin`, `system_admin`). Add `commercial_user` and `finance_viewer` only if D-06 requires them; role changes touch `deps.py`, tests and dashboard gates.
- **Option B:** ERPNext has its own users, roles and API keys. Static API keys conflict with ADR-004 (workload identity, no static shared key in production). The hybrid needs a token broker/gateway or a scoped exception, plus actor propagation (`X-Actor-Phone`/`X-Actor-Id`) so audit rows name the real person. Customer contacts and GSTIN/PAN are duplicated: DPDP purpose limitation, retention and deletion must cover both systems. Audit correlation must span the boundary.
- **Common:** GSTIN/PAN are confidential business data, not personal data, but still need access control and 8-year retention (BRD §9.4). No verification code, token or full contact data in events (event registry policy).

### 8.6 Events, outbox and integration runtime

The current backend has no event publisher and no outbox dispatcher; `notifications_outbox` rows are written but never sent. Therefore **any** external integration requires foundational work:

- Outbox table + dispatcher with retries, backoff, dead-letter and operator alerting.
- CloudEvents 1.0 envelope, idempotent consumers keyed by `(consumer, event.id)`, ordering by aggregate key.
- External mapping table and reconciliation job.
- Inbound webhook receiver with signature verification and replay protection (Option B).
- A thin custom Frappe app for idempotent upserts/lookups (Option B); ERPNext's REST create is not idempotent, so retries can duplicate documents.

This is `GAP-12`; it is net-new in both options but smaller in Option C because only notifications and internal events are needed now.

### 8.7 Android impact

- Feature modules are scaffolds; the working app is in `:app`. New screens should follow the working `:app` pattern until the feature modules are populated.
- Option C adds: quotation creation/review (scaffold exists), barcode scanning, material availability by location, price/GST display, PO document capture. The offline queue adapter is an R1.1 dependency; without it, quotation creation at an intermittent site is unreliable.
- Option B adds no field UX; Android must never call ERPNext directly (no offline support, different auth, different error semantics). The same Anita API mediates everything.
- Release impact: one app release, one API version, one test matrix.

### 8.8 Dashboard impact

- Working pattern: `dashboard/app/(app)/<route>/page.tsx` + `actions.ts`, calling `apiGet/apiPost`; role gates via `requireRole`; feature folders are README-only.
- Option C adds: commercial register (`/commercial`), quotation/PO detail, material availability/inventory view, service-report download, integration/outbox status for admins.
- Option B adds: mapping resolution queue, sync error queue, reconciliation report. The BFF currently uses `service_key` locally and a `workload_identity` mode in Helm that is not end-to-end wired; the hybrid should not rely on the unwired path.
- Accessibility (WCAG 2.1 AA) and 1280px+ support apply to every new screen.

### 8.9 Operations and infrastructure impact

| Item | Option C | Option B |
|---|---|---|
| Runtime | Existing backend + dashboard; add a worker process for schedules/outbox (or a periodic job) | ERPNext bench + MariaDB 11.8 + Redis + Node 24 + workers + nginx |
| Database | Existing PostgreSQL 16 | PostgreSQL + MariaDB; two backup/restore regimes |
| Deploy | Existing Helm; one migration job | Two deploy pipelines; ERPNext upgrade window |
| Upgrades | Project-controlled | ERPNext monthly minors + v16 major line; India Compliance lockstep |
| Monitoring | Existing OTel/Prometheus hooks; add outbox lag alert | Extend to ERPNext health, queue depth, MariaDB, worker lag |
| Skills | FastAPI/Postgres/Next/Kotlin | Plus Frappe/MariaDB/bench/Redis ops |
| Ongoing effort | Low | 0.25–0.5 FTE |

The current environment is not yet production-complete: no Redis/Kafka/worker, S3 adapter not wired, observability stack not deployed, Gate 0 NO-GO. Adding ERPNext on top would compound those gaps.

### 8.10 Testing and gate impact

- **Option C:** GST calculation golden tests (intra-state vs inter-state, rounding, paise), quotation/PO PDF snapshots, negative-stock and override tests, approval workflow tests, barcode lookup, offline replay (1,000-action idempotency test), migration up/down, contract parity, Android model parity.
- **Option B:** all of the above plus ERPNext sandbox provisioning, connector contract tests, duplicate-prevention tests, reconciliation tests, failure injection (ERPNext down, slow, 5xx, duplicate webhook), upgrade regression per ERPNext release, and a data-migration dry run.
- **Gate 0:** remains NO-GO on staging/restore and re-score. No ERPNext production integration should start before the gate closes; a sandbox PoC is acceptable but not a production commitment.

### 8.11 Cost, schedule and skills

Indicative, derived from BRD scope and the current codebase; validate with the delivery team. Excludes R1.1 work, vendor licence/support fees and the microservices platform migration (`09-microservices-architecture.md` §14: 9–15 months, 1–2 FTE ongoing).

| Path | Initial effort | Calendar | Ongoing | Confidence |
|---|---|---|---|---|
| C — R1.2 standalone (`INV` + `COM` + `CMP` slice) | 20–30 person-weeks | 3–5 months with 1–2 devs + QA | Low | Medium |
| D — finance/GST connector (if D-06) | 8–12 person-weeks + vendor setup | 2–3 months | 0.1–0.2 FTE reconciliation | Medium |
| B — ERPNext hybrid (integration + ERPNext config/data) | 28–40 person-weeks | 5–8 months | 0.25–0.5 FTE + upgrades | Low–Medium |
| A — full replatform | 9–15 months | 12+ months | High | Low |

The largest uncertainty in B is not ERPNext configuration; it is the integration foundation (outbox, identity, mapping, reconciliation) and the dual-master operating model.

### 8.12 Licensing and compliance

- **ERPNext is GPLv3**; the Frappe framework is MIT; `bench` is GPLv3; Frappe/ERPNext are registered trademarks. Internal use behind an API boundary is the safest posture. Embedding ERPNext code in a distributed product, or distributing modifications, triggers copyleft obligations. Obtain legal review before any distribution or white-label use.
- **India Compliance** is a separate app on the v16 branch (e.g., v16.6.x); it must match the ERPNext major version and be upgraded in lockstep. Mismatches cause migration failures.
- **DPDP Act 2023:** customer contacts, photographs, GPS and voice are personal data; a hybrid duplicates some of it in ERPNext. Purpose limitation, consent, retention and deletion must cover both systems.
- **Data residency:** ADR-002 requires India primary/backup (`ap-south-1`, backup `ap-south-2`). ERPNext hosting must comply.
- **Records:** quotations, POs, invoices and audit rows are 8-year records (BRD §9.4); the finance system's retention must not undercut that.

## 9. Change register

**Lens:** TPO (what/why) + Architect (where). Effort: S ≤ 1 week, M 1–3 weeks, L 3–6 weeks, XL > 6 weeks (per item, one engineer).

| ID | Change | Why | Area | Effort | Depends on | Done when |
|---|---|---|---|---|---|---|
| CHG-01 | Ratify the SoR split (Anita operational, finance financial) and record it against OQ-08 | Prevents dual ownership before any integration | Governance | S | PO/finance | Decision log entry + signed matrix |
| CHG-02 | Extend `materials` with price, GST rate, HSN/SAC, category, image, barcode, min level, active; add location master | FR-051, FR-025 | DB/API | M | CHG-01 | Migration + API + validation tests |
| CHG-03 | Add serial number and commercial links to inventory transactions; signed negative-stock override | FR-024/025 | DB/API | M | CHG-02 | Ledger tests pass |
| CHG-04 | Build `COM` quotations/lines, numbering, status machine, GST maths, PDF, send log, register | FR-055/056/058/059 | Service/API | L | CHG-01, CHG-02 | Quote-to-PDF E2E + GST golden tests |
| CHG-05 | Build customer PO capture, PO lines, document evidence, approval and parts release | FR-057 | Service/API | L | CHG-04 | PO-linked release E2E |
| CHG-06 | Add availability views (new/used, by location) and barcode lookup | FR-050/053 | API/Android | M | CHG-02 | Barcode lookup ≤1s; availability matches ledger |
| CHG-07 | Add PMS/AMC schedule entity + scheduler that creates tickets | FR-042–FR-047 | Service | M | CHG-01 | Scheduled ticket created and audited |
| CHG-08 | Generate service report PDF and close-job flow | FR-063/064 | Service/API | M | CHG-04 | Report PDF + completion gate E2E |
| CHG-09 | Build outbox dispatcher, CloudEvents publisher, retries/DLQ, metrics | GAP-12, NFR-03 | Platform | L | CHG-01 | Replay test, DLQ alert, no duplicate events |
| CHG-10 | Update contract registry, OpenAPI snapshot, event schemas/status, consumer manifest, Android parity | Contract freeze | Contracts/CI | M | CHG-04…09 | All contract CI checks pass |
| CHG-11 | Add dashboard commercial register, inventory view, service-report download, outbox status | FR-030/054/059 | Dashboard | M | CHG-04/05/09 | Role-gated pages + browser smoke |
| CHG-12 | Add Android quote, barcode, availability, PO capture; wire offline queue | FR-053/055/066 | Android | L | CHG-04/05/06 | Offline replay on device |
| CHG-13 | Build controlled import/dry-run for prices, GST, HSN and opening stock | FR-068 | Service/API | M | CHG-02 | Dry-run report + error rows |
| CHG-14 | Add GSTIN/PAN capture, place-of-supply validation, tax-rate effective dating | FR-057/058 | DB/API | M | CHG-04 | Validation tests + finance sign-off |
| CHG-15 | If D-06: build finance connector (ERPNext Accounts or Tally/Zoho) + GSP, with `external_refs` and reconciliation | FR-061, IN-09 | Integration | L | CHG-09/10/14 | Invoice created exactly once; reconciliation report |
| CHG-16 | If a corporate ERPNext mandate: run a staging PoC with §7.3 ownership matrix; no production cutover before Gate 0 | Risk control | Architecture | M | CHG-01, Gate 0 | PoC exit criteria met |

## 10. Risks and open questions

### 10.1 Risk register

| ID | Risk | Likelihood | Impact | Mitigation | Owner |
|---|---|---|---|---|---|
| RISK-01 | Dual master data (centres/customers, materials/items) drifts | High (B) | High | §7.3 ownership matrix; `external_refs`; reconciliation | Architect |
| RISK-02 | Duplicate stock movements or invoices on retry | Medium (B) | High | Idempotency keys + external refs + custom Frappe upsert | TPO |
| RISK-03 | Contract-freeze breach | Medium | Medium | Additive `/v1`; snapshot/registry/CI; no raw ERPNext API exposure | Architect |
| RISK-04 | ERPNext upgrade drift (monthly + India Compliance lockstep) | High (B) | High | Pin versions; staging; upgrade runbook; regression suite | Ops |
| RISK-05 | GPLv3 / trademark exposure | Low–Medium | Medium | Legal review; HTTP boundary; no code embedding | PO/Legal |
| RISK-06 | No Frappe/MariaDB ops skill | High (B) | High | Hire/train or managed hosting; budget 0.25–0.5 FTE | TPO |
| RISK-07 | Identity duplication / static API keys violate ADR-004 | High (B) | High | Token broker/workload identity; no static key in prod | Architect |
| RISK-08 | GST/e-invoice mismatch | Medium (D) | High | Golden tests; CA review; GSP sandbox; place-of-supply tests | BA/Finance |
| RISK-09 | Field UX regression (offline, scanning) | Medium | High | Never call ERPNext from Android; keep Anita API; offline replay tests | Architect |
| RISK-10 | Cost/schedule overrun | Medium (B) | High | Phase gates tied to OQ-08/D-06; Option C increments | PO |
| RISK-11 | DPDP/data-residency breach from duplicated PII | Low–Medium (B) | High | India hosting; DPA; retention/deletion in both systems | Security |
| RISK-12 | ERPNext customisation becomes unmaintainable | Medium (B) | Medium | Thin custom app; no core patches; upgrade tests | Architect |

### 10.2 Open questions

| ID | Question | Why it matters | Owner | Gate |
|---|---|---|---|---|
| OQ-ERP-01 | Does Anita already run ERPNext, Tally or another finance system? | Determines whether Option B/D is cheap or greenfield | Anita IT / Finance | Before decision |
| OQ-ERP-02 | Is billing/e-invoicing funded under D-06? | Activates Option D and GST/e-invoice scope | Business owner / Finance | R3 |
| OQ-ERP-03 | Who owns product/material/inventory/contract masters (OQ-08)? | The SoR matrix cannot be signed without it | Anita IT / Finance | Before any integration |
| OQ-ERP-04 | Is multi-warehouse or FIFO/moving-average valuation required? | The only strong reason to adopt ERPNext Stock | Stores / Finance | R1.2 |
| OQ-ERP-05 | Is supplier procurement (not customer PO) in scope? | Activates ERPNext Buying consideration | Finance / Stores | R2/R3 |
| OQ-ERP-06 | What is the GST/e-invoice volume and GSP preference? | Sizing and vendor choice for Option D | Finance / IT | R3 |
| OQ-ERP-07 | Does the team have Frappe/MariaDB production experience or appetite to acquire it? | Hybrid feasibility | Delivery lead | Before Option B |
| OQ-ERP-08 | Is there a corporate mandate for a single ERP? | Can override the technical recommendation | Business owner / IT | Before Option B |

## 11. Phased recommendation

| Phase | Scope | Exit |
|---|---|---|
| **Phase 0 — Decide (2–3 weeks)** | Close OQ-08, D-06, OQ-ERP-01/07/08; sign the SoR matrix; confirm no ERPNext/Tally estate | Signed decision log; Option C/D/B selected |
| **Phase 1 — R1.2 functional slice (3–5 months)** | `INV` commercial fields + locations + serials; `COM` quotations/GST/PDF/customer PO/release; `CMP` service report; outbox foundation; contracts/events; dashboard/Android. Delivered on the monolith/contract boundary; extracted as services after stabilization (`09-microservices-architecture.md` §12) | Quote-to-release E2E; GST golden tests; contract CI green; pilot |
| **Phase 2 — R2 assurance** | Notification delivery, imports, reports/exports, audit viewer, offline queue hardening | NFR/acceptance gates |
| **Phase 3 — R3 conditional** | Finance connector + GSP if D-06; catalogue sync if funded | Invoice exactly-once; reconciliation; e-invoice sandbox |
| **Contingency** | If a corporate ERPNext mandate appears, run the Option B staging PoC with §7.3; no production cutover before Gate 0 and a signed SoR matrix | PoC exit criteria |

**Do not** start by installing ERPNext. Start by deciding OQ-08 and D-06, then deliver the R1.2 slice that is already specified. That keeps the ERP option open without paying its cost before the business needs it.

## 12. Evidence register

| Fact | Classification | Source |
|---|---|---|
| ERPNext modules are DocType bundles in one Frappe app sharing MariaDB/Redis/workers | User-provided + Document-observed | Pasted architecture overview; [ERPNext docs](https://docs.frappe.io/erpnext) |
| ERPNext is GPLv3; Frappe framework MIT; `bench` GPLv3; trademarks | Document-observed | [Frappe License & Trademark](https://docs.frappe.io/legal/others/license-and-trademark) |
| ERPNext v16.0 released Jan 2026; v16.50 Oct 2026; v16 supported to end-2029; needs Python 3.14, Node 24, MariaDB 11.8 | Document-observed | [v16.0 release](https://newreleases.io/project/github/frappe/erpnext/release/v16.0.0#1), [v16.50 announcement](https://frappe.io/blog/product-updates/announcing-framework-erpnext-and-hrms-v1650), Dec 2026 |
| India Compliance has an active v16 branch (v16.6.x) and must match the ERPNext major line | Document-observed | [India Compliance v16.6.2](https://newreleases.io/project/github/resilient-tech/india-compliance/release/v16.6.2), [install docs](https://docs.indiacompliance.app/docs/getting-started/installation#self-hosted) |
| 20 live tables; 12 services; 49 implemented operations; 22 event families; 12 frozen contracts; one consumer manifest | Code-observed | `backend/app/db/models/`, `architecture/api_contract_registry.json`, `architecture/event_contract_registry.json`, `contracts/` |
| No event publisher / outbox dispatcher; notifications never sent | Code-observed | `backend/app/services/notifications.py`, `backend/app/db/models/control.py` |
| Inventory balances are derived; no locations master, price/GST/HSN, barcode, serials | Code-observed | `backend/app/db/models/inventory.py`, `backend/app/services/inventory.py` |
| No quotation, PO, accounting, procurement, quality-inspection, maintenance-schedule entities | Code-observed | `backend/app/db/models/`, `architecture/table_ownership.json` |
| R1.2 scope: part master, price/GST/HSN, availability, barcode, quotation/GST/PDF, customer PO/release, register | Document-observed | BRD §4.1 R1.2, FR-050–FR-059 |
| ERP/CRM/inventory integration out of scope until SoR confirmed; local masters/ledger interim | Document-observed | BRD §4.2, IN-09, OQ-08 |
| Billing optional; ADR-014 excludes invoices/payments | Document-observed | BRD FR-061, D-06; `architecture/decision_log.json` ADR-014 |
| Scale 500 users / 2k tickets/month / 100k attachments/year | Document-observed | BRD NFR-10 |
| Contract freeze 2026-11-27; additive changes require snapshot update | Document-observed | `architecture/api_contract_registry.json`, `contracts/README.md` |
| Gate 0 NO-GO on staging/restore | Document-observed | `docs/build-brds/delta/42_Phase_0_Gate_0_Review_v1.0.md` |
| Android feature modules are scaffolds; v1 offline queue not wired | Code-observed | `android/settings.gradle.kts`, `android/README.md` |
| Deployment is Postgres + backend + dashboard; no Redis/Kafka/worker | Code-observed | `deploy/local/docker-compose.dev.yml`, `deploy/helm/anita-platform/` |
| Effort bands 20–30 / 8–12 / 28–40 person-weeks | Derived (not measured) | Scope sizing from BRD + code; validate with delivery team |
| Existing finance stack unknown | Unknown | Repo-wide search found no ERPNext/Tally/HRMS reference |

## Appendix A — ERPNext DocType ↔ Anita entity mapping

| ERPNext DocType | Anita entity | Mapping quality | Note |
|---|---|---|---|
| Customer | `centres` (+ organisation group) | Partial | Centre is the operating unit; customer/org grouping is OQ-30 |
| Address | `addresses` | Good | Keep Anita as owner |
| Item | `materials` (parts) and `models` (equipment catalogue) | Partial | Two Anita concepts map to one ERPNext Item; do not merge |
| Warehouse | stock location (to be added) | Partial | Anita locations are engineer/van/stores, not valuation warehouses |
| Serial No | `equipment.serial_number`, part serial on transaction | Partial | Equipment serial and part serial are different |
| Asset | `equipment` | Partial | No depreciation in Anita |
| Quotation | `COM.quotations` | Good for lines/totals; workflow differs | ERPNext quotation is not offline/ticket-bound |
| Sales Order | Customer PO (`COM.purchase_orders`) | Semantics mismatch | ERPNext SO is a sales commitment; Anita captures the customer's PO document |
| Purchase Order | None | Not applicable | ERPNext PO is supplier procurement |
| Sales Invoice | FR-061 (future) | Conditional | Finance SoR if D-06 |
| Payment Entry | None | Not applicable | Finance only |
| Quality Inspection | Visit checklist (`service_types.checklist`) | Semantics mismatch | Goods inspection vs field checklist |
| Maintenance Schedule | PMS/AMC schedule (to be added) | Partial | Could be a source of schedules, not execution |
| Issue | `tickets` | Partial | Helpdesk model lacks field gating/offline |
| Lead / Opportunity | None | Not applicable | No pipeline requirement |
| Employee | `users` | Partial | HR/payroll out of scope |

## Appendix B — Integration failure modes (Option B/D)

| Failure | Detection | Behaviour | Recovery |
|---|---|---|---|
| Finance system down | Timeout/5xx from connector | Outbox retries with backoff; parts release proceeds; operator alert after threshold | Replay from outbox; idempotent external ref |
| Duplicate create (retry after timeout) | External lookup by `external_ref` | Custom Frappe upsert returns existing document | No duplicate invoice/stock entry |
| ERPNext master changed manually | Reconciliation diff | Exception queue; no silent overwrite | Owner resolves; audit |
| Webhook duplicate/out-of-order | Event id + aggregate ordering key | Idempotent consumer; stale event ignored | Replay window 7 days |
| GST rate mismatch | Golden test/reconciliation | Block invoice creation; alert | Finance corrects rate; retry |
| ERPNext upgrade breaks API | Staging regression | Production pinned; no auto-upgrade | Roll back/patch connector |
| Identity token expired/revoked | 401/403 | Circuit breaker; alert; no data loss | Token broker refresh |

## Appendix C — Effort assumptions

- One senior backend engineer plus shared QA/design; Android and dashboard work in parallel where possible.
- Excludes R1.1 (identifier model, service report, offline queue) even though some items are prerequisites.
- Excludes vendor licence/support, GSP fees and infrastructure cost.
- Assumes the §7.3 ownership matrix is signed before integration work; otherwise add 2–4 weeks of discovery.
- Assumes no ERPNext customisation beyond a thin idempotent API app; core patches add unbounded upgrade cost.
