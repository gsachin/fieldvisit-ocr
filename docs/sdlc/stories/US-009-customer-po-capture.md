> **Lens:** PO / TPO (technical ACs) / Architect (HLD, LLD) · **Engagement:** Brownfield · **Inputs:** `modules/MOD-04-commercial.md`, BRD FR-057, BR-14, `15-r1.2-backlog.md` R12-09

# US-009 — Customer PO capture and validation [Lens: PO]

- **Story:** As a field engineer, I want to capture the customer's PO details and image against the quotation, so that parts release is commercially backed.
- **Business value:** Prevents revenue leakage and unauthorized parts release; creates an auditable PO record.
- **Priority:** Must — depends on US-005; blocks US-010.

## Acceptance Criteria [Lens: PO]

```gherkin
Scenario: Capture a valid PO
  Given an Issued quotation
  When I capture PO number, date, value, billing/delivery address, PAN, GSTIN, contact, lines and document image
  Then the PO is stored Draft with the document linked through DOC

Scenario: PO number is mandatory and unique
  Given no PO number or an existing PO number for the customer
  When I submit
  Then the request fails with PO_NUMBER_REQUIRED or PO_DUPLICATE

Scenario: PO mismatch needs an exception
  Given the PO total differs from the quotation beyond tolerance
  When I submit
  Then the request fails with PO_MISMATCH
  And an authorised exception with reason is required

Scenario: Expired quotation cannot take a PO
  Given the quotation is Expired
  When I capture a PO
  Then the request fails with QUOTE_EXPIRED
```

Technical acceptance criteria [Lens: TPO]:

- **TAC-1:** PO capture p95 ≤ 500 ms; document image via DOC/S3, SHA-256 dedupe.
- **TAC-2:** PAN/GSTIN validation is deterministic; GSTIN state must match the quote.
- **TAC-3:** PO number is unique per customer; replay is idempotent.
- **TAC-4:** every PO create/approval/exception is audited.

## HLD — Architecture Slice [Lens: Architect]

```mermaid
flowchart LR
  AND[Android PO screen] -->|POST /v1/purchase-orders| API[COM API]
  API --> POS[PurchaseOrderService]
  POS --> Q[(quotations)]
  POS --> PO[(purchase_orders + lines)]
  POS --> DOC[DOC/S3 image]
  POS --> AUD[audit]
```

- **Components touched:** COM PO router/service, PO models, quote validation, DOC upload, audit, Android PO form, dashboard.
- **Interaction summary:** 1) load quote/centre; 2) validate PO fields/PAN/GSTIN; 3) compare totals to quote within tolerance; 4) store PO Draft + image; 5) audit; 6) return PO. Failure: 409/422, no release.

## LLD — Implementation Detail [Lens: Architect]

- **API:** `POST /v1/purchase-orders` (Draft), `PATCH /v1/purchase-orders/{id}` (Draft only).
- **Schema:** `purchase_orders(id, quotation_id, po_number, po_date, value_paise, billing_address, delivery_address, pan, gstin, contact, terms, document_attachment_id, status, approved_by/at)`; `po_lines(id, po_id, line_no, description, hsn_sac, quantity, rate_paise, gst_rate_bp, total_paise)`.
- **Validation:** PO number required/unique per customer; date ≤ today+7?; PAN 10 chars; GSTIN 15/state; total tolerance configured; quote Issued/Accepted and not expired.
- **Edge cases:** duplicate PO number; mismatch; missing image (document required by D-03); quote expired; PO value zero/negative; invalid GSTIN.
- **Test scenarios:** valid/mandatory/duplicate/mismatch/expired; image dedupe; idempotent replay; audit; UAT-24.

## Traceability

- Parent module: `MOD-04`
- Technical requirement: `TRD-14`
- Business requirement: `BRD-07` (FR-057; BR-14)
- Data gap: `GAP-06`
- Backlog: `R12-09`; work package `WP-24`; UAT-24
- Reconciliation: `REC-09` (customer PO ≠ procurement)

## Definition of Done

- [ ] AC-1…AC-4 and TAC-1…TAC-4 pass
- [ ] PO/GSTIN/PAN validation tests pass
- [ ] Document image/dedupe verified
- [ ] Audit and idempotency verified
