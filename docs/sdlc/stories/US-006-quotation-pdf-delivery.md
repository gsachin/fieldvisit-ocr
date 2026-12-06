> **Lens:** PO / TPO (technical ACs) / Architect (HLD, LLD) · **Engagement:** Brownfield · **Inputs:** `modules/MOD-04-commercial.md`, BRD FR-056/FR-058, `15-r1.2-backlog.md` R12-06

# US-006 — Quotation PDF and delivery log [Lens: PO]

- **Story:** As a field engineer, I want to send the customer a GST-compliant quotation PDF and see whether it was delivered, so that I can follow up without leaving the site.
- **Business value:** Same-visit quotation delivery; a recorded delivery result prevents "we never received it" disputes.
- **Priority:** Must — depends on US-005; required for UAT-23.

## Acceptance Criteria [Lens: PO]

```gherkin
Scenario: Generate the PDF
  Given an Issued quotation with a GST breakup
  When I request the PDF
  Then the PDF contains the logo, GSTIN, HSN/SAC, CGST/SGST or IGST, amount in words, validity and signatory
  And the PDF is stored and downloadable via a signed URL

Scenario: Email delivery is logged
  Given the customer contact has an email
  When I send the quotation
  Then a delivery event records sender, recipient, channel, time and provider result
  And a failed send shows delivery_failed with a resend action

Scenario: PDF failure does not lose the quote
  Given the PDF worker is down
  When I issue the quotation
  Then the quotation remains Issued with pdf_pending
  And a retry generates the PDF without a duplicate quotation
```

Technical acceptance criteria [Lens: TPO]:

- **TAC-1:** PDF p95 ≤ 5 s; a queue absorbs bursts; retries are idempotent.
- **TAC-2:** the template version is stamped in the PDF/metadata; a later template change does not silently rewrite an issued PDF.
- **TAC-3:** delivery never blocks quote issue; failure is visible and retryable.
- **TAC-4:** signed download URL expires (default 300 s) and is authorization-scoped.

## HLD — Architecture Slice [Lens: Architect]

```mermaid
flowchart LR
  API[COM API] -->|issue/send| QS[QuotationService]
  QS --> PDF[PDF worker]
  PDF --> DOC[DOC/S3]
  QS --> NTF[NTF]
  NTF --> DEL[(delivery_events)]
  API -->|GET /pdf| DOC
```

- **Components touched:** COM PDF endpoint, template renderer, DOC/S3 adapter, NTF send, delivery log, dashboard download.
- **Interaction summary:** 1) load immutable quote snapshot; 2) render PDF from the approved template; 3) store in DOC/S3; 4) send via NTF; 5) record delivery result; 6) retry on failure.

## LLD — Implementation Detail [Lens: Architect]

- **API:** `GET /v1/quotations/{id}/pdf` (signed URL or stream), `POST /v1/quotations/{id}/send`.
- **Data:** `delivery_events(id, quotation_id, channel, recipient, sender, provider_message_id, status, sent_at, attempts)`; PDF attachment via DOC with SHA-256.
- **Template:** versioned file; fields from Appendix J; amount in words; CGST/SGST/IGST; signatory.
- **Edge cases:** missing customer email → 422 with next action; provider down → `delivery_failed`, retry; PDF worker down → `pdf_pending`; quote not Issued → 409.
- **Test scenarios:** PDF golden snapshot; send/resend; provider failure; signed URL; no duplicate launch; UAT-23.

## Traceability

- Parent module: `MOD-04`
- Technical requirements: `TRD-13`, `TRD-18`
- Business requirement: `BRD-07` (FR-056, FR-058)
- Data gap: `GAP-05`
- Backlog: `R12-06`; work package `WP-23`; UAT-23
- Reconciliation: `REC-08` (notification dispatcher)

## Definition of Done

- [ ] AC-1…AC-3 and TAC-1…TAC-4 pass
- [ ] PDF golden test + delivery log verified
- [ ] NTF failure/retry demoed
- [ ] Signed URL access control tested
