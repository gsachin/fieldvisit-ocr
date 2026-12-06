> **Lens:** PO / TPO (technical ACs) / Architect (HLD, LLD) · **Engagement:** Brownfield · **Inputs:** `modules/MOD-05-completion-reports.md`, BRD FR-064/FR-027/FR-067, BR-07/BR-13/BR-19/BR-27, `15-r1.2-backlog.md` R12-13

# US-013 — Close Job, outcomes and verification delivery [Lens: PO]

- **Story:** As a field engineer, I want to close the job with the customer code and an explicit outcome, so that the visit is verified and the ticket is not left ambiguous.
- **Business value:** Ensures customer sign-off, correct job outcome and a defensible close record.
- **Priority:** Must — depends on US-011/US-012; final R1.2 field step.

## Acceptance Criteria [Lens: PO]

```gherkin
Scenario: Valid code closes
  Given the gate is ready and the customer provides the valid six-digit code
  When I close the job with outcome Complete
  Then the ticket is completed, the report is linked and the customer/manager are notified

Scenario: Invalid, expired or locked code
  Given the code is wrong, expired or locked
  When I submit it
  Then the result is failed/expired/locked with the allowed action
  And the code is not exposed in the response or logs

Scenario: Parts Awaited and Under Observation
  Given the outcome is Parts Awaited
  Then the ticket stays open and the reason is recorded
  Given the outcome is Under Observation
  Then a follow-up date and outcome are mandatory before close

Scenario: Close is idempotent and not reversible without amendment
  Given a ticket is closed
  When the close is replayed
  Then the recorded outcome is returned and no duplicate report is created
  When a manager amends
  Then a new report version and audit row are created

Scenario: Attempt policy matches the approved ADR-013 value
  Given the approved policy is 5 attempts (signed ADR-013)
  When the customer enters a wrong code up to the limit
  Then the code locks at the configured limit
```

Technical acceptance criteria [Lens: TPO]:

- **TAC-1:** code stored as HMAC only; raw code never in logs, events, audit or API responses.
- **TAC-2:** attempt/expiry/lock/reissue per D-04/BR-19; rate-limited per ticket/IP.
- **TAC-3:** close is idempotent per ticket; a replay never creates a second report/event.
- **TAC-4:** close/amend p95 ≤ 500 ms; notification failure does not lose the close.

## HLD — Architecture Slice [Lens: Architect]

```mermaid
flowchart LR
  AND[Android close] -->|POST /tickets/{id}/close| API[CMP API]
  API --> VER[VerificationService]
  API --> RS[ReportService]
  API --> NTF[NTF masked delivery]
  API --> AUD[audit]
```

- **Components touched:** CMP close/verification endpoints, verification code model, report link, NTF, audit, Android close screen.
- **Interaction summary:** 1) evaluate gate; 2) verify code; 3) record outcome/reason/follow-up; 4) link report; 5) notify; 6) audit; 7) replay returns recorded state.

## LLD — Implementation Detail [Lens: Architect]

- **API:** `POST /v1/tickets/{id}/close` with `{outcome, reason?, follow_up_date?, code}`; `POST /v1/tickets/{id}/verification` issue; `POST /v1/tickets/{id}/verify-code`.
- **State:** Complete/Incomplete/Under Observation/Parts Awaited; invalid transition → 409; Parts Awaited/Under Observation keep ticket open.
- **Verification:** HMAC hash, expiry, attempts/max, lock, reissue invalidates prior; masked delivery status only.
- **Edge cases:** missing gate item; code wrong/expired/locked; reissue race; under-observation no follow-up; manager amendment.
- **Test scenarios:** code matrix; outcomes; replay; amendment; no raw code in logs/events; UAT-09/10/26.

## Traceability

- Parent module: `MOD-05`
- Technical requirements: `TRD-24`, `TRD-25`
- Business requirement: `BRD-08` (FR-064, FR-027, FR-067; BR-07/13/19/27)
- Data gap: `GAP-15`
- Backlog: `R12-13`; work package `WP-27`; UAT-26
- Reconciliation: `REC-08`; `DR-20` resolved by signed ADR-013 (5 attempts)

## Definition of Done

- [ ] AC-1…AC-5 and TAC-1…TAC-4 pass
- [ ] Code/attempt/lock/reissue tests pass
- [ ] Close/amend audit and report version verified
- [x] `DR-20` resolved — signed ADR-013 sets 5 attempts (2026-12-05)
