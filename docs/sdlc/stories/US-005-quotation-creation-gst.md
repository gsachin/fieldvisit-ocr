> **Lens:** PO / TPO (technical ACs) / Architect (HLD, LLD) · **Engagement:** Brownfield · **Inputs:** `modules/MOD-04-commercial.md`, BRD FR-055/FR-058, BR-17, `15-r1.2-backlog.md` R12-05

# US-005 — Create and issue a quotation with GST [Lens: PO]

- **Story:** As a field engineer, I want to create a quotation from the ticket with service/part lines and correct GST, so that the customer gets a compliant quote at the site.
- **Business value:** Removes off-site quotation delay and GST disputes; supports same-visit quote and parts release.
- **Priority:** Must — follows US-001/US-004; gateway to PO/release.

## Acceptance Criteria [Lens: PO]

```gherkin
Scenario: Intra-state quotation
  Given the centre state code is 27 and the customer GSTIN state is 27
  When I issue a quotation with taxable lines
  Then the tax split is CGST + SGST
  And the totals are recomputed server-side in paise

Scenario: Inter-state quotation
  Given the centre state code is 27 and the customer GSTIN state is 29
  When I issue the quotation
  Then the tax split is IGST

Scenario: GSTIN state mismatch
  Given the GSTIN state code does not match the place of supply
  When I issue the quotation
  Then the request fails with PLACE_OF_SUPPLY_MISMATCH
  And the quotation remains Draft

Scenario: Missing HSN/SAC on a taxable line
  Given a taxable line has no HSN/SAC
  When I issue the quotation
  Then the request fails with HSN_REQUIRED

Scenario: Unique number and Draft-only edit
  Given a quotation is Issued
  When I try to edit a line in place
  Then the request fails with QUOTE_NOT_DRAFT
  And an amendment creates a new version with a new audit row
```

Technical acceptance criteria [Lens: TPO]:

- **TAC-1:** issue p95 ≤ 500 ms; totals recomputed server-side; no client-supplied total is trusted.
- **TAC-2:** money is integer paise; GST arithmetic is deterministic across intra/inter-state, discount and rounding cases.
- **TAC-3:** quotation number is unique/immutable; issue is idempotent.
- **TAC-4:** every status change is audited with before/after and actor.

## HLD — Architecture Slice [Lens: Architect]

```mermaid
flowchart LR
  AND[Android quote screen] -->|POST /v1/quotations| API[COM API]
  API --> QS[QuotationService]
  QS --> GST[GST calculator]
  QS --> DB[(quotations + lines)]
  QS --> MST[MST centre/GSTIN]
  QS --> AUD[audit]
```

- **Components touched:** COM router/service, quotation models, GST calculator, MST centre read, audit, API schemas.
- **Interaction summary:** 1) validate ticket/centre/lines; 2) resolve place of supply; 3) calculate lines/tax/totals; 4) assign number and status Issued; 5) audit; 6) return quote. Failure keeps Draft.

## LLD — Implementation Detail [Lens: Architect]

- **API:** `POST /v1/quotations` (Draft), `POST /v1/quotations/{id}/issue`.
- **Schema:** `quotations(id, number unique, ticket_id, centre_id, crm_id, status, subtotal_paise, discount_paise, tax_paise, total_paise, valid_until, version)`; `quotation_lines(id, quotation_id, line_no, kind, material_id, description, hsn_sac, quantity numeric(12,3), rate_paise, discount_paise, gst_rate_bp, line_total_paise)`.
- **GST:** `calculate(lines, centre_state, gstin) -> {subtotal, cgst, sgst, igst, total}`; GSTIN 15 chars/state match; intra → CGST+SGST, inter → IGST.
- **Edge cases:** expired quote; discount over threshold; zero-rated line; missing GSTIN (Draft only); line quantity ≤0; duplicate material line allowed with distinct line numbers.
- **Test scenarios:** intra/inter; discount/rounding; mismatch/HSN; unique number; Draft-only edit; idempotent issue; UAT-23.

## Traceability

- Parent module: `MOD-04`
- Technical requirements: `TRD-11`, `TRD-12`, `TRD-18`
- Business requirement: `BRD-07` (FR-055, FR-058; BR-17)
- Data gaps: `GAP-05`, `GAP-14`
- Backlog: `R12-05`; work packages `WP-21/22`; UAT-23
- Reconciliation: `REC-05`

## Definition of Done

- [ ] AC-1…AC-5 and TAC-1…TAC-4 pass
- [ ] GST golden tests (intra/inter/discount/rounding) pass
- [ ] Quote number/status audit verified
- [ ] Contract/event registry updated if response changes
