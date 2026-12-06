> **Lens:** PO / TPO (technical ACs) / Architect (HLD, LLD) · **Engagement:** Brownfield · **Inputs:** `modules/MOD-05-completion-reports.md`, BRD FR-063, BR-26, `15-r1.2-backlog.md` R12-12

# US-012 — Service report PDF and numbering [Lens: PO]

- **Story:** As a service manager, I want a Service Report No. and a PDF in Anita's format for every completed ticket, so that the visit is defensible and downloadable.
- **Business value:** Meets the 98% service-report compliance target and replaces the paper report.
- **Priority:** Must — depends on US-011.

## Acceptance Criteria [Lens: PO]

```gherkin
Scenario: One report per completed ticket
  Given a ticket is completed
  When the report is generated
  Then it receives one unique Service Report No.
  And the PDF contains customer, equipment/CRM IDs, contract/SW, problem, observations, action, parts/serials, status/reason, times and signatures/stamp

Scenario: Reissue keeps the number and adds a version
  Given a report exists
  When a correction is issued
  Then the Service Report No. is unchanged
  And a new version is linked to the prior version

Scenario: PDF failure is retryable
  Given the PDF worker is down
  When completion is recorded
  Then the ticket is completed with report_pending
  And a retry produces exactly one report
```

Technical acceptance criteria [Lens: TPO]:

- **TAC-1:** report number is unique, issued once per ticket; version increments only.
- **TAC-2:** the report snapshot is immutable after issue; later ticket edits do not rewrite it.
- **TAC-3:** PDF p95 ≤ 5 s; generation is retryable/idempotent.
- **TAC-4:** PDF/signed copy is access-controlled; signatures are evidence, not a legally valid e-signature.

## HLD — Architecture Slice [Lens: Architect]

```mermaid
flowchart LR
  CLOSE[CMP close] --> RS[ReportService]
  RS --> SNAP[(service_reports snapshot)]
  RS --> PDF[PDF worker]
  PDF --> DOC[DOC/S3]
  RS --> AUD[audit]
```

- **Components touched:** CMP report service/models, PDF template, DOC/S3, close flow, dashboard download.
- **Interaction summary:** 1) build snapshot from ticket/equipment/parts; 2) allocate number; 3) render PDF; 4) store; 5) link to ticket; 6) retry pending without reissuing the number.

## LLD — Implementation Detail [Lens: Architect]

- **API:** `GET /v1/tickets/{id}/service-report`, `GET /v1/service-reports/{id}` (metadata + signed download).
- **Schema:** `service_reports(id, report_number unique, ticket_id unique, version, status, ticket_snapshot JSONB, pdf_attachment_id, signed_upload_id, generated_at)`; `service_report_versions(report_id, version, snapshot, pdf, created_at)`.
- **Numbering:** sequence per D-03 format (e.g., `SR-YYYY-######`); issue once; reissue adds version.
- **PDF fields:** Appendix I; parts with serials; job status/reason; start/end; signatures/stamp.
- **Edge cases:** PDF failure → `report_pending`; missing signature/stamp → block/warn per D-03; ticket amendment → new version; duplicate close → same report.
- **Test scenarios:** PDF golden; numbering; reissue/version; failure/retry; access control; UAT-25.

## Traceability

- Parent module: `MOD-05`
- Technical requirements: `TRD-22`, `TRD-23`
- Business requirement: `BRD-08` (FR-063; BR-26)
- Data gap: `GAP-08`
- Backlog: `R12-12`; work package `WP-26`; UAT-25
- Reconciliation: `REC-08`

## Definition of Done

- [ ] AC-1…AC-3 and TAC-1…TAC-4 pass
- [ ] PDF golden test and versioning test pass
- [ ] DOC/S3 storage + signed download verified
- [ ] Report number uniqueness under concurrency
