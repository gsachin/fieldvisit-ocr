> **Lens:** PO / TPO (technical ACs) / Architect (HLD, LLD) · **Engagement:** Brownfield · **Inputs:** `modules/MOD-03-inventory.md`, BRD FR-053, `15-r1.2-backlog.md` R12-03

# US-003 — Barcode lookup [Lens: PO]

- **Story:** As a field engineer, I want to scan a part barcode and get the exact part and availability, so that I do not type or guess a part number.
- **Business value:** Raises part-master hit rate, prevents wrong-part issues and speeds up material capture.
- **Priority:** Must — depends on US-001; used by material and quotation flows.

## Acceptance Criteria [Lens: PO]

```gherkin
Scenario: Known barcode
  Given part P-100 has barcode 8901234567890 and is active
  When I scan the barcode
  Then I receive P-100, description, image, price, GST and availability
  And the lookup takes less than 1 second p95

Scenario: Unknown barcode
  Given the barcode is not in the master
  When I scan it
  Then I receive 404 with allowed actions search and request_master_data
  And no stock item is created

Scenario: Duplicate barcode rejected
  Given barcode 8901234567890 belongs to P-100
  When I create P-200 with the same barcode
  Then the request fails with BARCODE_DUPLICATE
```

Technical acceptance criteria [Lens: TPO]:

- **TAC-1:** lookup p95 ≤ 1 s, including availability projection.
- **TAC-2:** barcode normalisation is case/space insensitive; the stored value is canonical.
- **TAC-3:** unknown barcode never creates a part or stock row.
- **TAC-4:** the API returns no pricing to an unauthorised role.

## HLD — Architecture Slice [Lens: Architect]

```mermaid
flowchart LR
  AND[Android camera] -->|GET /materials/by-barcode/{code}| API[INV API]
  API --> MAT[(materials)]
  API --> AVAIL[AvailabilityProjection]
```

- **Components touched:** INV router/service, material lookup index, Android scanner screen, API schema.
- **Interaction summary:** 1) normalise code; 2) lookup unique barcode; 3) attach effective price/GST and availability; 4) 404 with actions if unknown; 5) Android shows part/not-found state.

## LLD — Implementation Detail [Lens: Architect]

- **API:** `GET /v1/materials/by-barcode/{code}` → `200 MaterialWithAvailability` / `404 BARCODE_NOT_FOUND`.
- **Schema:** unique index on canonical `barcode`; no duplicate nulls (partial index where barcode is not null).
- **Normalisation:** trim, uppercase, remove spaces/hyphens only if the symbology allows; store canonical form.
- **Edge cases:** inactive part → 404 with `inactive` reason; barcode empty → 422; availability projection unavailable → return part with `availability_stale=true`.
- **Test scenarios:** known/unknown/duplicate/case variants; 1 s load; Android not-found UI; UAT-22.

## Traceability

- Parent module: `MOD-03`
- Technical requirement: `TRD-04`
- Business requirement: `BRD-06` (FR-053)
- Data gap: `GAP-10`
- Backlog: `R12-03`; work package `WP-19`; UAT-22
- Reconciliation: `REC-10` (Android feature modules)

## Definition of Done

- [ ] AC-1…AC-3 and TAC-1…TAC-4 pass
- [ ] Unique barcode index and normalisation tests pass
- [ ] Android scan/not-found states demoed
