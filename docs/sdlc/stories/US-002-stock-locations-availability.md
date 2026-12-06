> **Lens:** PO / TPO (technical ACs) / Architect (HLD, LLD) · **Engagement:** Brownfield · **Inputs:** `modules/MOD-03-inventory.md`, BRD FR-025/FR-050, `15-r1.2-backlog.md` R12-02

# US-002 — Stock locations and availability [Lens: PO]

- **Story:** As a field engineer, I want to see on-hand, proposed and held quantities for my stock location, split into New for replacement and Used/Collected, so that I know what I can use before I promise it.
- **Business value:** Reduces return trips and wrong-part commitments; makes the spare-parts position visible before the visit.
- **Priority:** Must — follows US-001; required for material selection and quotation lines.

## Acceptance Criteria [Lens: PO]

```gherkin
Scenario: Engineer sees availability by location
  Given material M has 10 approved on-hand at location L1 and 2 proposed
  When I request availability for L1 and the new-for-replacement view
  Then the response shows on_hand 10, proposed 2, available 8

Scenario: Used/collected view
  Given returned/used items exist at location L1
  When I request the used-collected view
  Then the response separates used/collected quantities from new stock

Scenario: Balance reconciles to the ledger
  Given a 30-day ledger with approvals and reversals
  When the projection is rebuilt
  Then every material/location balance equals the sum of approved ledger rows

Scenario: Inactive location cannot receive a new movement
  Given location L2 is inactive
  When I propose a movement at L2
  Then the request fails with LOCATION_INACTIVE
```

Technical acceptance criteria [Lens: TPO]:

- **TAC-1:** availability p95 ≤ 300 ms at 2× NFR-10.
- **TAC-2:** projection is derived from the append-only ledger and rebuildable; no silent balance edits.
- **TAC-3:** location deactivation is the only removal; historical transactions retain the location.
- **TAC-4:** a stale projection returns `stale=true`; it never returns a negative available quantity.

## HLD — Architecture Slice [Lens: Architect]

```mermaid
flowchart LR
  AND[Android] -->|GET /inventory/availability| API[INV API]
  DASH[Dashboard] -->|same| API
  API --> PROJ[AvailabilityProjection]
  PROJ --> LEDGER[(inventory_transactions)]
  PROJ --> HOLDS[(inventory_holds)]
  PROJ --> LOC[(stock_locations)]
```

- **Components touched:** INV router/service, `stock_locations` model, availability query, dashboard inventory page, Android material list.
- **Interaction summary:** 1) resolve actor/location; 2) sum approved ledger rows + proposed + holds; 3) filter by view; 4) return on_hand/proposed/held/available + `stale`; 5) reject movements at inactive locations.

## LLD — Implementation Detail [Lens: Architect]

- **API:** `GET /v1/inventory/availability?material_id=&category=&part=&location_id=&view=new_for_replacement|used_collected`.
- **Schema:** `stock_locations(id, code unique, name, kind stores/van/engineer, active)`; `materials.default_location_id`; `inventory_transactions.location_id` FK.
- **Query:** approved movements (used/damaged/replaced negative; returned positive; adjusted signed) + open proposed + active holds; group by material/location.
- **Edge cases:** unknown/inactive location → 422; material not found → 404; no rows → zero quantities; stale cache → `stale=true`.
- **Test scenarios:** unit projection math; integration 30-day ledger rebuild; inactive location; p95 load; UAT-21.

## Traceability

- Parent module: `MOD-03`
- Technical requirements: `TRD-02`, `TRD-03`
- Business requirement: `BRD-06` (FR-025, FR-050)
- Data gaps: `GAP-02`, `GAP-03`
- Backlog: `R12-02`; work packages `WP-17/18/19`; UAT-21
- Reconciliation: `REC-04` (derived balances)

## Definition of Done

- [ ] AC-1…AC-4 and TAC-1…TAC-4 pass
- [ ] Projection rebuild equals ledger sum in test
- [ ] API/Android/dashboard contract updated
- [ ] Load test at 2× NFR-10 passes
