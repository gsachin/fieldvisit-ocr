> **Lens:** PO / TPO (technical ACs) / Architect (HLD, LLD) · **Engagement:** Brownfield · **Inputs:** `modules/MOD-03-inventory.md`, OQ-08, `09-microservices-architecture.md` §7, `15-r1.2-backlog.md` R12-17

# US-017 — Reconciliation and cutover playbook [Lens: PO]

- **Story:** As a delivery lead, I want a reconciliation/cutover playbook for the inventory/commercial data, so that the pilot does not run on two sources of truth.
- **Business value:** Prevents stock/price divergence during the legacy-to-Anita transition and gives a safe rollback.
- **Priority:** Should — depends on US-016 and OQ-08.

## Acceptance Criteria [Lens: PO]

```gherkin
Scenario: Reconciliation detects divergence
  Given the legacy extract and the Anita ledger
  When reconciliation runs
  Then row counts and checksums are compared and divergences are listed

Scenario: Cutover has a rollback
  Given cutover is approved
  When a reconciliation threshold fails
  Then the playbook stops, the fallback is used and the owner is notified

Scenario: No dual-write without outbox
  Given a write during migration
  Then it is captured by the outbox and replayed once, not written twice
```

Technical acceptance criteria [Lens: TPO]:

- **TAC-1:** reconciliation is read-only, repeatable and deterministic.
- **TAC-2:** divergence report includes entity, key, legacy value, Anita value and owner.
- **TAC-3:** cutover/rollback steps are executable and time-boxed.
- **TAC-4:** no dual-write path exists without outbox/idempotency.

## HLD — Architecture Slice [Lens: Architect]

```mermaid
flowchart LR
  LEGACY[Legacy extract] --> REC[Reconciliation job]
  ANITA[(Anita ledger/master)] --> REC
  REC --> REPORT[Divergence report]
  REPORT --> GATE{Cutover gate}
  GATE -->|pass| CUT[Cutover]
  GATE -->|fail| ROLL[Rollback/fallback]
```

- **Components touched:** reconciliation job/script, import batches, inventory ledger, master data, cutover runbook, audit.
- **Interaction summary:** 1) export legacy; 2) compare counts/checksums; 3) classify divergence; 4) fix/approve; 5) cut over behind a flag; 6) rollback if threshold fails.

## LLD — Implementation Detail [Lens: Architect]

- **Data:** compare `materials`, `inventory_transactions`, `centres`, `equipment`; keys by part number/ID; checksum by row hash.
- **Criteria:** 0 unexplained rows; variance <0.1% for masters; 0 stock-direction mismatches; all divergences owned.
- **Cutover:** feature flag, read-only window, outbox drain, dual-run period, rollback steps.
- **Edge cases:** missing legacy key; duplicate; negative legacy balance; partial extract; clock skew.
- **Test scenarios:** divergence detection; rollback drill; outbox replay; dry-run on synthetic data; UAT-21/23.

## Traceability

- Parent module: `MOD-03`
- Technical requirement: `TRD-10`
- Business requirement: `BRD-09` / OQ-08 system-of-record decision
- Backlog: `R12-17`; work package `WP-33`; UAT-21/23
- Reconciliation: `REC-03`, `REC-09`

## Definition of Done

- [ ] AC-1…AC-3 and TAC-1…TAC-4 pass
- [ ] Divergence report and rollback drill evidence
- [ ] Cutover criteria signed by PO/TPO
- [ ] No dual-write without outbox
