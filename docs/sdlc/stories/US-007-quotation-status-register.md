> **Lens:** PO / TPO (technical ACs) / Architect (HLD, LLD) · **Engagement:** Brownfield · **Inputs:** `modules/MOD-04-commercial.md`, BRD FR-059, `15-r1.2-backlog.md` R12-07

# US-007 — Quotation status and register [Lens: PO]

- **Story:** As a manager or finance user, I want a filterable quotation/PO register with conversion status, so that I can see what is quoted, accepted and released.
- **Business value:** Makes quotation conversion and revenue leakage visible; supports audit and follow-up.
- **Priority:** Must — depends on US-005 and US-009.

## Acceptance Criteria [Lens: PO]

```gherkin
Scenario: Valid status transitions
  Given a Draft quotation
  When it is issued, accepted, rejected or expired
  Then the status follows Draft → Issued → Accepted/Rejected/Expired
  And an invalid transition returns 409 with the current state

Scenario: Register filters
  Given quotations and POs exist across centres, dates and statuses
  When I filter by centre, CRM ID, ticket, engineer, date, value or status
  Then only matching records are returned with quote→PO conversion

Scenario: Role-scoped visibility
  Given I am a field visitor
  When I open the register
  Then I only see records within my data scope (BR-21)
```

Technical acceptance criteria [Lens: TPO]:

- **TAC-1:** register p95 ≤ 2 s at 2× NFR-10; cursor pagination.
- **TAC-2:** filters are indexed and combinable; no full-table scan on the hot path.
- **TAC-3:** status transitions are enforced server-side; no client can skip a state.
- **TAC-4:** the response contains no data outside the actor's role scope.

## HLD — Architecture Slice [Lens: Architect]

```mermaid
flowchart LR
  DASH[Dashboard register] -->|GET /commercial/register| API[COM API]
  API --> Q[(quotations)]
  API --> PO[(purchase_orders)]
  API --> RPT[conversion projection]
```

- **Components touched:** COM register endpoint, indexes, dashboard page, role gate.
- **Interaction summary:** 1) authorize/scope actor; 2) apply filters; 3) join quote→PO conversion; 4) paginate; 5) return rows.

## LLD — Implementation Detail [Lens: Architect]

- **API:** `GET /v1/commercial/register?customer_id=&centre_id=&crm_id=&ticket_id=&engineer_id=&from=&to=&min_value=&max_value=&quote_status=&po_status=&cursor=`.
- **Indexes:** `(centre_id, created_at)`, `(ticket_id)`, `(status, created_at)`, `(po_number)`.
- **Status machine:** Draft → Issued → Accepted/Rejected/Expired; invalid → 409.
- **Edge cases:** no results; large value range; user without finance role sees no totals? Define role-scoped fields; invalid status filter → 422.
- **Test scenarios:** transition matrix; filters; pagination; role scope; 2 s load; UAT-23.

## Traceability

- Parent module: `MOD-04`
- Technical requirement: `TRD-17`
- Business requirement: `BRD-07` (FR-059)
- Backlog: `R12-07`; work package `WP-25`; UAT-23
- Reconciliation: `REC-02` (COM contract)

## Definition of Done

- [ ] AC-1…AC-3 and TAC-1…TAC-4 pass
- [ ] Filters/pagination tests pass
- [ ] Role-scope test passes
- [ ] Dashboard register demoed
