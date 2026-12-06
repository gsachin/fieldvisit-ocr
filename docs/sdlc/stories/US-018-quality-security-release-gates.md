> **Lens:** PO / TPO (technical ACs) / Architect (HLD, LLD) · **Engagement:** Brownfield · **Inputs:** `10-delivery-plan.md` §11, `modules/MOD-03…05`, NFR-01…NFR-04, `15-r1.2-backlog.md` R12-18

# US-018 — Quality, security and release gates [Lens: PO]

- **Story:** As a QA/security lead, I want the R1.2 release gates automated, so that GST, stock, offline and PII regressions cannot ship.
- **Business value:** Makes the pilot/production release defensible and repeatable; protects customers and revenue.
- **Priority:** Must — depends on US-001…US-017.

## Acceptance Criteria [Lens: PO]

```gherkin
Scenario: GST/PDF golden tests
  Given a suite of intra/inter-state, discount and rounding cases
  When the release pipeline runs
  Then every case matches the approved totals and PDF snapshot

Scenario: Negative-stock and offline replay
  Given negative-stock and 1,000-action offline scenarios
  When the suite runs
  Then no negative balance, duplicate movement or lost draft is found

Scenario: Security/PII gate
  Given the PII scan and role/audit tests
  When the release is evaluated
  Then no high finding and no raw verification code in logs/events/audit

Scenario: DPDP/GPL evidence
  Given the release checklist
  Then DPIA/retention and GPL/legal evidence are attached or the release is blocked
```

Technical acceptance criteria [Lens: TPO]:

- **TAC-1:** all contract/security/boundary checks pass; 0 breaking changes.
- **TAC-2:** GST/PDF golden, negative-stock, offline replay and idempotency suites are release-blocking.
- **TAC-3:** PII scan finds 0 high findings; no raw code/token in logs/events/audit.
- **TAC-4:** DPDP/DPIA and GPL/legal evidence is attached; otherwise release is blocked.

## HLD — Architecture Slice [Lens: Architect]

```mermaid
flowchart LR
  CODE[PR] --> CI[CI gates]
  CI --> UNIT[unit/contract]
  CI --> GOLD[GST/PDF golden]
  CI --> OFF[offline replay]
  CI --> SEC[PII/security]
  CI --> LEGAL[DPDP/GPL evidence]
  CI --> RELEASE[Release]
```

- **Components touched:** CI workflows, backend/Android/dashboard test suites, contract checks, PII scan, security review, release checklist.
- **Interaction summary:** 1) PR runs unit/contract; 2) nightly/ release runs golden/offline/load; 3) PII/security scan; 4) evidence attached; 5) release blocked on failure.

## LLD — Implementation Detail [Lens: Architect]

- **Backend:** pytest suites (154+), contract checks, GST golden, ledger/negative, idempotency, replay.
- **Android:** offline replay/restart/conflict; device matrix smoke.
- **Dashboard:** role/browser smoke.
- **Security:** PII scan, secret scan, dependency scan, code review; no raw code in logs.
- **Release evidence:** checklist with test report links, PII result, DPIA/retention, GPL/legal, Gate 0.
- **Test scenarios:** golden intra/inter/discount/rounding; negative/override; 1,000 replay; PII; contract; load 2× NFR-10.

## Traceability

- Parent modules: `MOD-03`, `MOD-04`, `MOD-05`
- Technical requirements: `TRD-09`, `TRD-19`, `TRD-28`
- Business requirement: NFR-01…NFR-04, NFR-07
- Backlog: `R12-18`; work packages `WP-34/35`; pilot/UAT
- Reconciliation: `REC-12`

## Definition of Done

- [ ] AC-1…AC-4 and TAC-1…TAC-4 pass
- [ ] CI gates are release-blocking
- [ ] Evidence pack attached
- [ ] No P1/P2 or high security finding
