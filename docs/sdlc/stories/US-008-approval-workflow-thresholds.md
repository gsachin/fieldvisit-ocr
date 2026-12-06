> **Lens:** PO / TPO (technical ACs) / Architect (HLD, LLD) · **Engagement:** Brownfield · **Inputs:** `modules/MOD-04-commercial.md`, BRD FR-060, BR-25, `15-r1.2-backlog.md` R12-08

# US-008 — Configurable approval workflow [Lens: PO]

- **Story:** As a business administrator, I want to configure sequential approvers and value/discount thresholds without a code change, so that commercial control matches policy.
- **Business value:** Enforces separation of duties and prevents unauthorized discounts/releases.
- **Priority:** Must — depends on US-005/US-009; required before production.

## Acceptance Criteria [Lens: PO]

```gherkin
Scenario: Discount above threshold
  Given a quotation discount exceeds the configured threshold
  When the engineer issues it
  Then it enters pending approval with the required approvers
  And it cannot be Issued until every approver decides

Scenario: Sequential approval
  Given two approvers are required in order
  When the first approves
  Then the second is notified and the quote remains pending
  When the second approves
  Then the quote becomes approved and audited

Scenario: Delegation is time-boxed
  Given an approver delegates for a date range
  When a decision is taken in that range
  Then the delegate is recorded as the actor with the original approver
  And the delegation expires automatically

Scenario: Admin edits a rule without deploy
  Given I am an administrator
  When I change a threshold
  Then the new rule applies to new requests and the change is audited
```

Technical acceptance criteria [Lens: TPO]:

- **TAC-1:** threshold evaluation is deterministic for money in paise and discount percentages.
- **TAC-2:** approval decisions are append-only and idempotent.
- **TAC-3:** rule evaluation p95 ≤ 100 ms; no full table scan per request.
- **TAC-4:** delegate/original approver are both recorded in audit.

## HLD — Architecture Slice [Lens: Architect]

```mermaid
flowchart LR
  API[COM/TKT/INV API] --> WF[ApprovalWorkflow]
  WF --> RULES[(approval_rules)]
  WF --> DEC[(approval_decisions)]
  WF --> NTF[NTF]
  WF --> AUD[audit]
```

- **Components touched:** approval rules CRUD, evaluator, decisions, notifications, audit, COM/TKT/INV calls.
- **Interaction summary:** 1) load active rules; 2) evaluate value/discount/type; 3) create pending decisions; 4) notify approvers; 5) record decision; 6) allow transition when all required decisions pass.

## LLD — Implementation Detail [Lens: Architect]

- **API:** admin `POST/PATCH /v1/approval-rules`; decisions `POST /v1/approvals/{id}/decision`.
- **Schema:** `approval_rules(id, scope, condition, threshold_type, threshold_value, currency, sequence, active)`; `approval_decisions(id, rule_id, entity_type/id, approver_id, delegate_id, decision, reason, decided_at)`.
- **Evaluation:** ordered sequence; threshold comparison in paise/bp; delegation lookup by date; no rule → default policy.
- **Edge cases:** overlapping rules; expired delegation; approver inactive; self-approval blocked; admin edits mid-flow (apply to new requests only).
- **Test scenarios:** threshold/sequence/delegation/admin; idempotent decision; audit; 100 ms load; UAT-23.

## Traceability

- Parent module: `MOD-04`
- Technical requirement: `TRD-15`
- Business requirement: `BRD-07` (FR-060; BR-25)
- Data gap: `GAP-07`
- Backlog: `R12-08`; work packages `WP-25`, `CHG-07`; UAT-23
- Reconciliation: `REC-02`

## Definition of Done

- [ ] AC-1…AC-4 and TAC-1…TAC-4 pass
- [ ] Rule CRUD/evaluation/audit tests pass
- [ ] Delegation expiry test passes
- [ ] Admin change demoed without deploy
