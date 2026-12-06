> **Lens:** PO / TPO (technical ACs) / Architect (HLD, LLD) · **Engagement:** Brownfield · **Inputs:** `modules/MOD-03-inventory.md`, BRD FR-051, `15-r1.2-backlog.md` R12-01

# US-001 — Part master commercial fields [Lens: PO]

- **Story:** As an inventory administrator, I want to maintain part number, price, GST, HSN/SAC, category, image, barcode, locations and minimum level, so that engineers select a complete, priced part instead of typing free text.
- **Business value:** Stops wrong-part issues, missing tax data and quotation rework at the customer site.
- **Priority:** Must — first in R1.2; COM quotation cannot be correct without it.

## Acceptance Criteria [Lens: PO]

```gherkin
Scenario: Create a complete part
  Given I am an inventory administrator
  When I create a part with part number, description, category, unit, sale price in paise, GST rate, HSN/SAC, barcode and minimum level
  Then the part is active and searchable
  And an audit row records the create with my actor and request ID

Scenario: Reject an incomplete taxable part
  Given I create a taxable part without HSN/SAC
  Then the request fails with HSN_REQUIRED
  And no part is persisted

Scenario: Reject a duplicate part number or barcode
  Given a part already exists with part number P-100 or barcode 8901234567890
  When I create another part with the same value
  Then the request fails with a unique-constraint error
  And the existing part is unchanged

Scenario: Price change is effective-dated
  Given a part has an effective price from 2027-01-01
  When finance sets a new price effective 2027-02-01
  Then a transaction approved on 2027-01-15 uses the old price
  And a transaction approved on 2027-02-02 uses the new price

Scenario: Part number is immutable after first movement
  Given a part has an approved stock movement
  When I try to change its part number
  Then the request fails with PART_NUMBER_IMMUTABLE
  And the ledger remains linked to the original part
```

Technical acceptance criteria [Lens: TPO]:

- **TAC-1:** `POST/PATCH /v1/materials` p95 ≤ 500 ms; validation errors return 422 with a stable error code.
- **TAC-2:** money is integer paise; GST rate is basis points; no floating point in the API or DB.
- **TAC-3:** every create/update writes an audit row with actor, request ID and before/after.
- **TAC-4:** a price/GST change never rewrites an approved ledger row; effective dates resolve at movement time.
- **TAC-5:** migration is reversible and preserves existing `materials` rows.

## HLD — Architecture Slice [Lens: Architect]

```mermaid
flowchart LR
  DASH[Dashboard/API client] -->|POST/PATCH /v1/materials| API[INV API]
  API --> SVC[MaterialService]
  SVC --> DB[(materials)]
  SVC --> AUD[audit_log]
  SVC --> DOC[DOC/S3 image]
```

- **Components touched:** `app/api/v1/inventory.py` (new master write routes), `app/services/inventory.py` (validation/effective dating), `app/db/models/inventory.py` (columns/indexes), `app/api_schemas/inventory.py`, Alembic migration, dashboard material form.
- **Interaction summary:** 1) authorize `inv:write` + master-data role; 2) validate part/GST/HSN/barcode; 3) persist with effective dates; 4) audit; 5) return the material. Failure: validation returns 422 and no row.

## LLD — Implementation Detail [Lens: Architect]

- **API:** `POST /v1/materials` and `PATCH /v1/materials/{id}` with `Idempotency-Key`; response includes `id`, `part_number`, effective price/GST.
- **Schema:** extend `materials` with `part_number` unique, `category`, `sale_price_paise`, `currency`, `gst_rate_bp`, `hsn_sac`, `image_key`, `barcode` unique, `minimum_level`, `active`, `effective_from`, `effective_to`; index `(active, category, part_number)`.
- **Validation:** part number pattern/immutability; barcode uniqueness/normalisation; HSN required for taxable; GST rate in configured list; price ≥ 0; image MIME via DOC.
- **Edge cases:** duplicate part/barcode → 409; missing HSN → 422; part number edit after movement → 409; image upload failure → material saved without image? No — image is required if configured; return 422.
- **Error handling:** `AppError` codes; no partial write; audit only on success.
- **Test scenarios:** unit validation matrix; migration up/down; API 201/409/422; audit row; effective-date resolution; UAT-21 data setup.

## Traceability

- Parent module: `MOD-03`
- Technical requirements: `TRD-01`, `TRD-08`
- Business requirement: `BRD-06` (FR-051)
- Data gap: `GAP-01`
- Backlog: `R12-01`; work package `WP-17`; UAT-21
- Reconciliation: `REC-05` (paise/tax representation)

## Definition of Done

- [ ] AC-1…AC-5 and TAC-1…TAC-5 pass
- [ ] Migration up/down and existing-row backfill verified
- [ ] API/contract tests and audit row verified
- [ ] Module doc/contract updated if fields change
