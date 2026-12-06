> **Lens:** PO / TPO (technical ACs) / Architect (HLD, LLD) · **Engagement:** Brownfield · **Inputs:** `modules/MOD-03-inventory.md`, BRD FR-068, `15-r1.2-backlog.md` R12-16

# US-016 — Import dry-run for prices, GST and opening stock [Lens: PO]

- **Story:** As a master-data admin, I want a dry-run import for parts, prices, GST, HSN and opening stock, so that I can fix errors before touching production.
- **Business value:** Safe migration of the real part master; prevents corrupt prices, HSN or opening balances.
- **Priority:** Must — depends on US-001.

## Acceptance Criteria [Lens: PO]

```gherkin
Scenario: Dry-run reports row errors
  Given a CSV with invalid/missing fields
  When I run the dry-run
  Then I receive row-level errors and no data is committed

Scenario: Commit creates opening stock correctly
  Given a valid dry-run is approved
  When I commit
  Then opening stock creates adjustment transactions, not silent balances
  And the batch is audited and resumable

Scenario: Re-running is safe
  Given a batch was partially processed
  When I resume
  Then processed rows are not duplicated
```

Technical acceptance criteria [Lens: TPO]:

- **TAC-1:** dry-run/commit are idempotent by batch/file SHA; no partial commit on error.
- **TAC-2:** every row validates part number, price, GST, HSN, barcode, location, opening quantity.
- **TAC-3:** opening stock creates an `opening` adjustment with audit; no direct balance write.
- **TAC-4:** import p95 ≤ 5 s for 10k rows; resumable after interruption.

## HLD — Architecture Slice [Lens: Architect]

```mermaid
flowchart LR
  ADMIN[Master-data admin] -->|POST /v1/imports| API[INV/MST API]
  API --> BATCH[(import_batches)]
  API --> VAL[CSV validator]
  VAL --> DRY[Dry-run report]
  API --> LEDGER[(inventory_transactions)]
  API --> AUD[audit]
```

- **Components touched:** import endpoint/service, import_batches, CSV validation, INV opening-stock, audit, dashboard import UI.
- **Interaction summary:** 1) upload/hash file; 2) parse/validate rows; 3) dry-run report; 4) approve; 5) commit in a transaction/batch; 6) opening stock adjustment; 7) audit/resume.

## LLD — Implementation Detail [Lens: Architect]

- **API:** `POST /v1/imports` (dry-run), `POST /v1/imports/{id}/commit`, `GET /v1/imports/{id}`.
- **Schema:** `import_batches(id, source, file_sha256, row_count, error_count, status, approver_id, committed_at)`; row errors stored with line/column/message.
- **Validation:** reuse US-001 rules; location exists/active; opening quantity ≥0; no duplicate part/barcode in file or DB.
- **Edge cases:** partial file; duplicate rows; unknown location; invalid GST/HSN; resume after crash; huge file.
- **Test scenarios:** dry-run errors; no partial commit; opening adjustment; resume; 10k load; UAT-21 data setup.

## Traceability

- Parent module: `MOD-03`
- Technical requirement: `TRD-07`
- Business requirement: `BRD-12` (FR-068)
- Data gap: `GAP-11`
- Backlog: `R12-16`; work package `WP-32`; UAT-21
- Reconciliation: `REC-04`

## Definition of Done

- [ ] AC-1…AC-3 and TAC-1…TAC-4 pass
- [ ] Dry-run/commit/resume tests pass
- [ ] Opening stock appears as an adjustment + audit
- [ ] 10k-row load test passes
