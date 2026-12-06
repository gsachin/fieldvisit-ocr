> **Lens:** BA (Part A) · TPO + Architect (Part B) · **Inputs:** BRD v2.2 §6.9.2/§7.8/§9, `04-coverage-gap-analysis.md`, `05-modularization.md`, `09-microservices-architecture.md` · **Engagement:** Brownfield · **Defines:** TRD-11 … TRD-20

# Commercial — MOD-04

## Part A — Module BRD [Lens: BA]

### A.1 Module objectives

Let the engineer quote at the customer site, get the GST arithmetic right, capture the customer's purchase order, and release quoted parts only when the commercial conditions are met. The module owns quotation, customer PO and release decisions; it never owns the stock ledger (MOD-03) or the GL (external finance).

### A.2 Scoped requirements

| BRD group | Requirement IDs | What this module must deliver |
|---|---|---|
| BRD-07 | FR-055 | Quotation at site from Ticket ID + customer/centre CRM ID; service/part lines; HSN/SAC, qty, rate, discount, GST; CGST/SGST or IGST; totals, terms, validity; unique number; statuses |
| BRD-07 | FR-056 | Deliver by email and (if D-08) WhatsApp; record sender/recipient/channel/time/result; resend |
| BRD-07 | FR-057 | Customer PO: number (mandatory), date, value, addresses, PAN, GSTIN, contact, lines, image, terms; release only when quote + PO approved; warranty/AMC exception |
| BRD-07 | FR-058 | GST-compliant quotation PDF: logo, GSTIN, HSN/SAC, tax split, amount in words, validity, authorised signatory |
| BRD-07 | FR-059 | Quotation/PO register with filters by customer, centre, CRM ID, Ticket ID, engineer, date, value, status; conversion view |
| BRD-07 | FR-060 | Configurable approval workflow: sequential approvers, value/discount thresholds, delegation, audit; admin-editable |
| BRD-07 | FR-061 | Billing module only if D-06 approves; this module stops at quotation/PO/release and emits a finance request |

Gaps addressed: `GAP-05` (quotation model/PDF), `GAP-06` (customer PO/release), `GAP-07` (approval workflow), `GAP-14` (GSTIN/PAN/place of supply/e-invoice readiness).

### A.3 Module business rules

- **BR-14** — chargeable parts require an approved quotation and a recorded customer PO before release; warranty/AMC or goodwill release requires an authorised exception with reason and approver.
- **BR-17** — quotation totals equal line values minus discounts plus GST; GST is CGST/SGST or IGST by place of supply; money is minor units; rounding follows the approved template.
- **BR-25** — separation of duties applies to quotation approval and PO release where configured; a user may hold multiple roles but no role exceeds its data scope.
- **Local rule COM-01** — quotation number is unique, immutable and never reused; statuses are Draft → Issued → Accepted/Rejected/Expired.
- **Local rule COM-02** — a quotation is editable only in Draft; an Issued quotation is amended by a new version, not an in-place edit.
- **Local rule COM-03** — a PO must match the quotation's customer, GSTIN and line basis; a mismatch requires an explicit approved exception.
- **Local rule COM-04** — release is an idempotent COM decision; INV executes the movements; a failed INV call does not silently release.
- **Local rule COM-05** — GSTIN state code must match the place of supply; intra-state splits CGST/SGST, inter-state uses IGST.

### A.4 Actors

| Actor | Interaction |
|---|---|
| Field engineer | Creates quotation, captures PO image/details, requests release |
| Reporting manager | Approves quotation/discount/PO within thresholds; delegates |
| Finance/commercial | Maintains tax rates, HSN/SAC, price policy; approves exceptions |
| Inventory user | Sees release request; INV executes movements |
| Customer contact | Receives quotation; provides PO and verification |
| Auditor | Reads quotation/PO history, approvals and delivery log |

### A.5 Module acceptance criteria

1. An engineer can create, issue and PDF a quotation from a ticket at site; totals and GST are server-computed.
2. A GSTIN state mismatch or missing HSN/SAC blocks issue with a clear next action.
3. A customer PO can be captured against an issued quotation; parts release only after the quote and PO are approved (or an approved exception).
4. The register shows quote→PO conversion and filters; every status change is audited.
5. Replaying an issue/release request produces one quotation/release, not duplicates.

## Part B — Module TRD [Lens: TPO + Architect]

### TRD-11 — Quotation aggregate and numbering

Serve FR-055. Add `quotations` (id, number, ticket_id, centre_id, crm_id, engineer_id, status, currency INR, subtotal_paise, discount_paise, tax_paise, total_paise, terms, valid_until, version, issued_at) and `quotation_lines` (quotation_id, line_no, kind service/part, material_id nullable, description, hsn_sac, quantity numeric(12,3), rate_paise, discount_paise, gst_rate_bp, line_total_paise). Numbering is a database sequence per financial year (`QTN-YYYY-####`); unique and immutable. Status transitions are enforced server-side; Draft-only edits; issued amendments create a new version.

### TRD-12 — GST calculation and place of supply

Serve FR-055/FR-058/BR-17/GAP-14. A pure calculation module takes centre state, customer GSTIN, line HSN/SAC, quantity, rate, discount, GST rate and returns line/total paise plus CGST/SGST or IGST split. Rules: GSTIN 15 chars and state code match; intra-state → CGST+SGST, inter-state → IGST; HSN/SAC required on taxable lines; rounding per the approved template (half-up at invoice level; line totals recomputed server-side). No floating point. Unit tests cover intra/inter-state, zero-rated, discount, rounding and missing-GSTIN cases. Tax rates are effective-dated and owned by finance.

### TRD-13 — Quotation PDF and delivery log

Serve FR-056/FR-058. Generate a PDF from an approved template (logo, GSTIN, HSN/SAC, tax split, amount in words, validity, signatory). Store the PDF reference in DOC/S3; the API returns a signed download. `delivery_events` records channel (email/WhatsApp), recipient, sender, timestamp, provider message ID, status and resend count. Delivery is asynchronous via NTF; a failed send does not invalidate the quotation but surfaces `delivery_failed` with retry. PDF generation p95 ≤ 5 s (NFR-04); a queue handles bursts.

### TRD-14 — Customer PO model and validation

Serve FR-057. Add `purchase_orders` (id, quotation_id, po_number, po_date, value_paise, billing_address, delivery_address, pan, gstin, contact, terms, document_attachment_id, status, approved_by/at) and `po_lines` (po_id, line_no, description, hsn_sac, quantity, rate_paise, gst_rate_bp, total_paise). PO number is mandatory and unique per customer; PAN/GSTIN validated; document image stored via DOC; PO total must reconcile to quoted lines within an approved tolerance, else exception. The PO cannot be approved if the quotation is not Issued/Accepted or is expired.

### TRD-15 — Approval workflow and thresholds

Serve FR-060/BR-25. Replace the static `approval_rules` with a configurable workflow: rule (scope ticket/quotation/material, condition, threshold type/value, currency, sequential approvers, delegation, active). Approval decisions are append-only (`approval_decisions`) with actor, role, reason, request ID, before/after. A quote above the discount/value threshold cannot be Issued until the required approvers decide; delegation is time-boxed and audited. Admin APIs manage rules without code deploy; changes are audited.

### TRD-16 — Parts release and INV integration

Serve FR-057/BR-14/COM-04. Release requires quotation approved/issued and PO approved (or an approved warranty/AMC exception with reason/approver). COM writes a release/delivery record in `delivery_events` and emits `parts.released`; INV consumes and creates proposed/approved movements. If INV rejects (insufficient stock), COM marks `release_blocked` with the INV reason and does not retry blindly. Release is idempotent by `(quotation_id, po_id, line_no)`; a reversal creates a compensating release, never deletes.

### TRD-17 — Register, filters and conversion view

Serve FR-059. `GET /v1/commercial/register` filters by customer, centre, CRM ID, ticket, engineer, date range, value range, quotation status, PO status, stock location; returns quote→PO conversion and ageing. Cursor pagination; export in R2. No PII beyond the customer contact needed for the document; role-scoped visibility (BR-21).

### TRD-18 — Commercial events and contracts

Serve FR-055–FR-059 and the frozen registry. Publish `quotation.issued`, `quotation.approved`, `po.received`, `parts.released` with CloudEvents envelope and ordering key quotation/PO ID; consumers NTF/TKT/INV/RPT. The OpenAPI `securitySchemes`/`x-anita-security-notes` from IA-08 apply; contract changes are additive `/v1` and pass the registry/snapshot/consumer tests. New finance events (invoice/payment) are added only with ERP-CONN and D-06.

### TRD-19 — NFRs, scale and degradation

| NFR | Target |
|---|---|
| Quotation create/issue | p95 write ≤ 500 ms; offline queue on Android |
| PDF | p95 ≤ 5 s; async queue for bursts |
| Scale | 2,000 tickets/month; 500 users; **Assumed** quote lines ≤ 100 per quotation (confirm with service ops) |
| Consistency | quotation/PO strong within COM; release eventual with INV via event |
| Degradation | if PDF/NTF down, quotation stays Issued with `pdf_pending`/`delivery_pending`; release policy unaffected by notification failure |
| Observability | quote→PO conversion, approval ageing, PDF latency, delivery failures, release blocks |
| Security | role-gated approval; GSTIN/PAN confidential; no tax data in logs |

### TRD-20 — Error catalogue and idempotency

Serve FR-034/NFR-03. Errors: `GSTIN_INVALID`, `PLACE_OF_SUPPLY_MISMATCH`, `HSN_REQUIRED`, `QUOTE_EXPIRED`, `DISCOUNT_THRESHOLD`, `APPROVAL_REQUIRED`, `PO_NUMBER_REQUIRED`, `PO_MISMATCH`, `QUOTE_NOT_ISSUED`, `RELEASE_BLOCKED`, `STOCK_INSUFFICIENT`, `PDF_FAILED`, `DELIVERY_FAILED`. Every write requires an `Idempotency-Key`; replay returns the stored response; conflicting body returns 409. State transitions are audited; invalid transitions return 409 with current state.

### B.1 Technical constraints

FastAPI/Python, SQLAlchemy/PostgreSQL, Alembic, existing `COM` contract and event registry; integer paise; INR only for R1.2; PDF via the approved template; no GL/invoice creation. `REC-05` (money/tax representation) applies. Use the existing idempotency/audit primitives.

### B.2 APIs / interfaces

| Name | Direction | Style | Contract | AuthN/Z |
|---|---|---|---|---|
| `POST /v1/quotations` | exposed | REST | create Draft | `com:write` + idempotency |
| `POST /v1/quotations/{id}/issue` | exposed | REST | validate/GST/number | `com:write` + approval |
| `POST /v1/quotations/{id}/send` | exposed | REST | email/WhatsApp delivery | `com:write` |
| `GET /v1/quotations/{id}/pdf` | exposed | REST | signed PDF | `com:read` |
| `POST /v1/purchase-orders` | exposed | REST | capture PO + image | `com:write` |
| `POST /v1/purchase-orders/{id}/approve` | exposed | REST | approve/exception | `com:approve` |
| `POST /v1/releases` | exposed | REST | release quoted parts | `com:approve`/inventory |
| `GET /v1/commercial/register` | exposed | REST | filters/conversion | `com:read` |
| `quotation.issued`/`approved`, `po.received`, `parts.released` | published | event | CloudEvents v1 | producer COM |
| `parts.released` | consumed | event | by INV | consumer INV |

### B.3 Data model

```mermaid
erDiagram
  QUOTATIONS ||--o{ QUOTATION_LINES : contains
  QUOTATIONS ||--o| PURCHASE_ORDERS : converted_to
  PURCHASE_ORDERS ||--o{ PO_LINES : contains
  QUOTATIONS ||--o{ DELIVERY_EVENTS : sends
  TICKETS ||--o{ QUOTATIONS : raises
  MATERIALS ||--o{ QUOTATION_LINES : prices
  QUOTATIONS {
    uuid id PK
    string number UK
    uuid ticket_id FK
    uuid centre_id FK
    string status
    int total_paise
    date valid_until
    int version
  }
  PURCHASE_ORDERS {
    uuid id PK
    uuid quotation_id FK
    string po_number UK
    string gstin
    int value_paise
    string status
  }
```

### B.4 Edge cases and error handling

| Case | Behaviour |
|---|---|
| Missing/invalid GSTIN | 422 `GSTIN_INVALID`; quote can be saved Draft, not Issued |
| State mismatch | 422 `PLACE_OF_SUPPLY_MISMATCH`; no tax split |
| Missing HSN/SAC on taxable line | 422 `HSN_REQUIRED`; line cannot be issued |
| Discount/value over threshold | 409 `APPROVAL_REQUIRED`; route to approvers, preserve Draft |
| Expired quote | 409 `QUOTE_EXPIRED`; new version required |
| PO number duplicate | 409 `PO_NUMBER_REQUIRED`/`PO_DUPLICATE`; no release |
| PO total mismatch | 409 `PO_MISMATCH`; approved exception required |
| INV insufficient stock | `RELEASE_BLOCKED` with INV reason; no partial silent release |
| PDF/email down | Quote remains Issued with pending state; retry; no data loss |
| Replay | Idempotent response; no duplicate quote/PO/release |

### B.5 Tech stack choices

Reuse FastAPI/SQLAlchemy/PostgreSQL/Alembic and the existing COM contract; PDF generation in the COM worker (not a new service) for R1.2, with a queue for bursts. Decimal/paise arithmetic is application-level; no floats. NTF owns email/WhatsApp; DOC owns PDF/evidence storage. Runner-up was a synchronous email send inside the request (rejected: p95 and retry coupling).

### B.6 Tech debt accepted

- INR-only R1.2; multi-currency is out of scope until a finance decision.
- Synchronous PDF generation for the first release behind a queue; revisit if p95 > 5 s at 2× load.
- Tax rates are configured by finance, not fetched from a GST API; GSP/e-invoice is D-06.
- Quote amendments create versions rather than a full redline UI; accepted for R1.2.

## TPO Buildability Sign-off [Lens: TPO]

**TPO sign-off: buildable against Part A.** Risks: GST edge cases and template sign-off (D-03) are the main correctness risk — mitigate with golden tests and finance review; PO mismatch/exception is an abuse path — mitigate with approval + audit; release/stock coupling is a distributed-consistency risk — mitigate with idempotent events, blocking on INV response, and reconciliation. No blocker for R1.2.
