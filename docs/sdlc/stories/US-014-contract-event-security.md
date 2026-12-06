> **Lens:** PO / TPO (technical ACs) / Architect (HLD, LLD) · **Engagement:** Brownfield · **Inputs:** `docs/sdlc/adr/ADR-015…021`, `08-microservices-dry-run-report.md`, `contracts/`, `15-r1.2-backlog.md` R12-14

# US-014 — Contract, event and security updates [Lens: PO]

- **Story:** As an architect, I want the R1.2 APIs/events and security metadata committed and tested, so that clients can integrate without a contract break.
- **Business value:** Keeps the frozen contract baseline trustworthy while R1.2 adds functionality.
- **Priority:** Must — cross-cutting; follows US-005/US-009/US-013.

## Acceptance Criteria [Lens: PO]

```gherkin
Scenario: Additive contract changes
  Given the frozen /v1 snapshot
  When the R1.2 operations/events are added
  Then the registry/snapshot/consumer tests pass
  And no breaking change is introduced

Scenario: Security metadata is present
  Given any service contract
  When it is generated
  Then it declares bearerAuth/serviceKey and global security
  And public endpoints override to no auth

Scenario: Event unblocking
  Given D-03 is signed
  When quotation/PO/report events are enabled
  Then the event registry status moves from blocked to draft/active with schema compatibility
```

Technical acceptance criteria [Lens: TPO]:

- **TAC-1:** every contract declares `components.securitySchemes` and global `security`; public/bearer-only overrides are correct.
- **TAC-2:** snapshot diff shows 0 breaking changes; additive changes are reviewed.
- **TAC-3:** every event has a CloudEvents schema, producer/consumer, ordering key and compatibility rule.
- **TAC-4:** consumer-driven contract tests run per service; no orphan contract/schema files.

## HLD — Architecture Slice [Lens: Architect]

```mermaid
flowchart LR
  CODE[FastAPI/Commerce/CMP] --> SNAP[docs/openapi.json]
  SNAP --> REG[api_contract_registry]
  SNAP --> CONT[contracts/openapi/*.yaml]
  EVT[event registry] --> SCH[contracts/events/*.schema.json]
  REG --> CI[contract checks]
  EVT --> CI
```

- **Components touched:** app OpenAPI, registry/snapshot, 12 service contracts, event registry/schemas, consumer manifests, CI checks.
- **Interaction summary:** 1) change source; 2) update snapshot (`--update`); 3) update registry SHA; 4) regenerate contracts; 5) unblock events with D-03; 6) run contract/consumer/parity gates.

## LLD — Implementation Detail [Lens: Architect]

- **Commands:** `check_openapi_contract.py --update/--strict`, `generate_service_openapi.py --write/--check`, `check_api_contract_registry.py`, `check_event_contract_registry.py`, `check_consumer_contracts.py`, `check_contract_parity.py`.
- **Security schemes:** `bearerAuth`, `serviceKey`; global security; public `/health`, `/ready`, `/v1/auth/login`; bearer-only `/v1/auth/me`, `/v1/config`, `/v1/extract`, `/v1/visits*`.
- **Events:** `quotation.issued/approved`, `po.received`, `parts.released`, `ticket.completed`, `report.generated`; schema compatibility backward-transitive.
- **Edge cases:** breaking change → `/v2`; duplicate operation assignment; event type collision; stale snapshot SHA.
- **Test scenarios:** contract CI; consumer manifest; event schema; security-scheme presence; no orphan files; UAT-23/24/25 traceability.

## Traceability

- Parent modules: `MOD-04`, `MOD-05`
- Technical requirements: `TRD-18`, `TRD-27`
- Business requirement: `BRD-07`, `BRD-08`
- Dry-run findings: `DR-04`, `DR-15`
- Backlog: `R12-14`; work packages `WP-28/29`; UAT-23/24/25
- Reconciliation: `REC-02`, `REC-06`

## Definition of Done

- [ ] AC-1…AC-3 and TAC-1…TAC-4 pass
- [ ] All contract/consumer/event checks pass
- [ ] Snapshot diff reviewed; 0 breaking
- [ ] Security schemes on 12/12 contracts
