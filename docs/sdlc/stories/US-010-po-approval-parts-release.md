> **Lens:** PO / TPO (technical ACs) / Architect (HLD, LLD) · **Engagement:** Brownfield · **Inputs:** `modules/MOD-04-commercial.md`, `modules/MOD-03-inventory.md`, BRD FR-057, BR-14, `15-r1.2-backlog.md` R12-10

# US-010 — PO approval and parts release [Lens: PO]

- **Story:** As an inventory user, I want to release quoted parts only after the quotation and PO are approved, so that no chargeable part leaves stock without commercial cover.
- **Business value:** Protects revenue and stock; enforces warranty/AMC exception control; gives a traceable release record.
- **Priority:** Must — depends on US-004, US-005, US-009.

## Acceptance Criteria [Lens: PO]

```gherkin
Scenario: Release after approvals
  Given the quotation and PO are approved
  When I release the quoted lines
  Then a parts.released event is emitted
  And INV creates the proposed/approved movements
  And the release is idempotent by quotation, PO and line

Scenario: Warranty/AMC exception
  Given there is no PO but an approved warranty/AMC exception with a reason and approver
  When I release the line
  Then the release is allowed and the exception is audited

Scenario: Insufficient stock
  Given INV reports insufficient stock
  When I release
  Then the release is release_blocked with the INV reason
  And no partial silent release occurs

Scenario: Replay does not duplicate
  Given a release already succeeded
  When the same request is replayed
  Then the stored response is returned and no second movement is created
```

Technical acceptance criteria [Lens: TPO]:

- **TAC-1:** release is idempotent by `(quotation_id, po_id, line_no)`; no duplicate INV movement.
- **TAC-2:** `parts.released` is a CloudEvents v1 event with ordering key quotation/PO ID.
- **TAC-3:** no partial silent release; blocked lines are explicit and actionable.
- **TAC-4:** release and exception are audited with actor, reason and request ID.

## HLD — Architecture Slice [Lens: Architect]

```mermaid
sequenceDiagram
  participant UI as Dashboard/Android
  participant COM as COM
  participant INV as INV
  participant K as Outbox/Kafka
  UI->>COM: POST /v1/releases
  COM->>COM: validate quote + PO/exception
  COM->>K: parts.released
  K->>INV: consume
  INV-->>COM: accepted/blocked
  COM-->>UI: release result
```

- **Components touched:** COM release service, delivery/release record, outbox/event, INV consumer, audit, dashboard.
- **Interaction summary:** 1) validate quote/PO approvals; 2) create release record; 3) emit event; 4) INV executes movements; 5) record accepted/blocked; 6) replay returns stored result.

## LLD — Implementation Detail [Lens: Architect]

- **API:** `POST /v1/releases` with `{quotation_id, po_id, lines[], exception_reason?}`; idempotency key.
- **Data:** release record in `delivery_events` (kind=release); link to `inventory_transactions`; event `parts.released` payload includes quote/PO/line IDs.
- **Compensation:** rejection/rollback creates a reversing release/stock movement, never deletes.
- **Edge cases:** no PO and no exception → 409; quote not approved → 409; PO not approved → 409; insufficient stock → `RELEASE_BLOCKED`; INV timeout → pending + retry; duplicate line.
- **Test scenarios:** approvals; exception; insufficient; replay; event schema; compensation; UAT-24.

## Traceability

- Parent modules: `MOD-04`, `MOD-03`
- Technical requirement: `TRD-16`
- Business requirement: `BRD-07` (FR-057; BR-14)
- Data gap: `GAP-06`
- Backlog: `R12-10`; work package `WP-24`; UAT-24
- Reconciliation: `REC-09`

## Definition of Done

- [ ] AC-1…AC-4 and TAC-1…TAC-4 pass
- [ ] Release/replay/compensation tests pass
- [ ] Event registry/schema updated
- [ ] No-PO block and exception audit verified
