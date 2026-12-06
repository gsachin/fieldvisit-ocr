> **Lens:** PO / TPO (technical ACs) / Architect (HLD, LLD) · **Engagement:** Brownfield · **Inputs:** `modules/MOD-05-completion-reports.md`, BRD FR-028, BR-18, `15-r1.2-backlog.md` R12-11

# US-011 — Completion gate with outstanding items [Lens: PO]

- **Story:** As a field engineer, I want the app to tell me exactly what is missing before I close, so that I can fix it at the site instead of reopening later.
- **Business value:** Increases first-visit completion and service-report compliance; prevents premature closure.
- **Priority:** Must — depends on US-006/US-010; blocks close/report.

## Acceptance Criteria [Lens: PO]

```gherkin
Scenario: Gate lists every outstanding item
  Given job status is Complete but the service report, replacement photo, material approval and customer code are missing
  When I request completion
  Then the response is not ready with an ordered outstanding list and a next action for each

Scenario: Gate is ready when all conditions are met
  Given every required item is present and approved
  When I request completion
  Then the response is ready

Scenario: Manager override
  Given an exception is required
  When a manager overrides with a reason
  Then the override is audited and visible in the report
  And the gate can proceed
```

Technical acceptance criteria [Lens: TPO]:

- **TAC-1:** evaluator p95 ≤ 100 ms; pure function over the ticket aggregate (no hidden writes).
- **TAC-2:** outstanding items are ordered and machine-readable (code + message + next action).
- **TAC-3:** override requires manager role + reason; audit before/after.
- **TAC-4:** gate result is reproducible for the same input; no client-side bypass.

## HLD — Architecture Slice [Lens: Architect]

```mermaid
flowchart LR
  AND[Android close screen] -->|GET /tickets/{id}/completion| API[CMP API]
  API --> GATE[CompletionGate]
  GATE --> TKT[(ticket)]
  GATE --> INV[(materials)]
  GATE --> DOC[(report/photos)]
  GATE --> VER[(verification)]
  GATE --> AUD[audit]
```

- **Components touched:** CMP gate service/endpoint, ticket/material/report/verification reads, dashboard close view, audit.
- **Interaction summary:** 1) load aggregate; 2) evaluate each condition in order; 3) return ready/outstanding; 4) override path with reason; 5) close endpoint consumes the result.

## LLD — Implementation Detail [Lens: Architect]

- **API:** `GET /v1/tickets/{id}/completion` → `{ready, outstanding: [{code, message, next_action, severity}]}`.
- **Condition codes:** `JOB_STATUS`, `COMPLETION_NOTES`, `SERVICE_REPORT`, `REPLACEMENT_PHOTO`, `MATERIAL_APPROVAL`, `MANAGER_APPROVAL`, `CUSTOMER_CODE`, `UNDER_OBSERVATION_FOLLOW_UP`.
- **Override:** `POST /v1/tickets/{id}/completion/override` with reason; role `reporting_manager`/`system_admin`.
- **Edge cases:** missing ticket → 404; parts awaited → stay open; under observation without follow-up date → blocked; report pending → blocked or warn per D-03.
- **Test scenarios:** each code individually; combinations; ready; override; audit; UAT-25.

## Traceability

- Parent module: `MOD-05`
- Technical requirement: `TRD-21`
- Business requirement: `BRD-08` (FR-028; BR-18)
- Data gap: `GAP-08`
- Backlog: `R12-11`; work package `WP-26`; UAT-25
- Reconciliation: `REC-08`

## Definition of Done

- [ ] AC-1…AC-3 and TAC-1…TAC-4 pass
- [ ] Every condition code unit-tested
- [ ] Override/audit test passes
- [ ] Android/dashboard show the outstanding list
