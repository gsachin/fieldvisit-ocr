> **Lens:** PO / TPO (technical ACs) / Architect (HLD, LLD) · **Engagement:** Brownfield · **Inputs:** `modules/MOD-03-inventory.md`, BRD FR-024/FR-025, BR-15, `15-r1.2-backlog.md` R12-04

# US-004 — Ledger controls, serials, holds and negative-stock override [Lens: PO]

- **Story:** As an inventory user, I want every material movement to be append-only, direction-correct and protected against negative stock, so that the ledger is defensible and the stock count is real.
- **Business value:** Meets inventory variance <3% and makes every part traceable to a ticket, serial and approver.
- **Priority:** Must — core of INV; blocks PO/release correctness.

## Acceptance Criteria [Lens: PO]

```gherkin
Scenario: Status determines direction
  Given a part has 10 on hand
  When Used 2, Damaged 1, Returned 1 and Replaced 1 are approved
  Then the balance is 10 - 2 - 1 + 1 - 1 = 7
  And Adjusted requires a reason and may increase or decrease

Scenario: Serialised part requires a serial
  Given a part is serialised
  When I propose a Used movement without a serial
  Then the request fails with SERIAL_REQUIRED
  And no movement is created

Scenario: Duplicate serial within a centre
  Given serial SN-1 is already used at centre C1
  When I propose SN-1 again at C1 without a replacement reason
  Then the request fails with SERIAL_ALREADY_USED

Scenario: Negative stock is blocked
  Given the projected balance is 1
  When I approve a Used movement of 2
  Then the request fails with NEGATIVE_STOCK and allowed action override
  And the ledger is unchanged

Scenario: Authorised override is audited
  Given I have inventory_user or system_admin and a reason
  When I approve the override
  Then the movement is recorded with actor, reason, request ID and approver
  And the audit row shows before/after

Scenario: Hold reserves quantity and expires
  Given a quotation holds 2 units until 10:00
  When I request availability before 10:00
  Then 2 units are held and unavailable for other releases
  When the hold expires
  Then the 2 units are released and the expiry is audited
```

Technical acceptance criteria [Lens: TPO]:

- **TAC-1:** approval uses a row lock or serialisable transaction per material/location; no lost update.
- **TAC-2:** approval is idempotent by transaction ID; replay returns the stored result.
- **TAC-3:** a reversal creates a new row; no update/delete of an approved movement.
- **TAC-4:** 1,000-action replay produces no duplicate or lost movement.

## HLD — Architecture Slice [Lens: Architect]

```mermaid
flowchart LR
  TKT[TKT/COM] -->|propose| API[INV API]
  API --> TX[(inventory_transactions)]
  API --> HOLD[(inventory_holds)]
  API --> LOCK[Row lock / serialisable]
  API --> AUD[audit_log]
```

- **Components touched:** INV service, transaction/hold models, approval endpoint, audit, availability projection.
- **Interaction summary:** 1) validate role/status/quantity/serial; 2) lock material+location; 3) compute projected balance; 4) reject negative unless override; 5) append row + audit; 6) hold reserve/expire.

## LLD — Implementation Detail [Lens: Architect]

- **API:** `POST /v1/inventory/transactions` (propose), `POST /v1/inventory/transactions/{id}/decision` (approve/reject/override).
- **Schema:** `inventory_transactions` append-only with `status`, `type`, `quantity numeric(12,3)`, `part_serial`, `reason`, `evidence_attachment_id`, `location_id`, `approved_by/at`; `inventory_holds` with `expires_at`, `status`.
- **Approval:** `SELECT ... FOR UPDATE` on material/location balance source; idempotency key; audit before/after.
- **Edge cases:** concurrent approvals → second gets 409 with current state; duplicate serial; hold expiry; adjusted without reason; negative override without second approver.
- **Test scenarios:** direction matrix; serial uniqueness; negative/override; concurrent approvals; hold expiry; 1,000 replay; UAT-08.

## Traceability

- Parent module: `MOD-03`
- Technical requirements: `TRD-05`, `TRD-06`, `TRD-08`
- Business requirement: `BRD-06` (FR-024, FR-025; BR-15)
- Data gap: `GAP-04`
- Backlog: `R12-04`; work package `WP-18`; UAT-08
- Reconciliation: `REC-05`

## Definition of Done

- [ ] AC-1…AC-6 and TAC-1…TAC-4 pass
- [ ] Concurrency/replay tests pass
- [ ] Audit before/after verified
- [ ] Availability projection reconciles
