> **Lens:** BA (Part A) · TPO + Architect (Part B) · **Inputs:** BRD v2.2 §7.7/§9, `04-coverage-gap-analysis.md`, `05-modularization.md`, `09-microservices-architecture.md`, existing `materials`/`inventory_transactions` code · **Engagement:** Brownfield · **Defines:** TRD-01 … TRD-10

# Inventory — MOD-03

## Part A — Module BRD [Lens: BA]

### A.1 Module objectives

Make the spare-parts master trustworthy, make availability visible to the engineer before the visit, and make every stock change traceable to an approved ticket movement. The module is the operational stock ledger; it is not a valuation/warehouse ERP. Financial valuation and GL remain outside Anita (see `06-erpnext-feasibility-impact.md`).

### A.2 Scoped requirements

| BRD group | Requirement IDs | What this module must deliver |
|---|---|---|
| BRD-06 | FR-023 | Material issue/used/damaged/returned/replaced evidence with timestamps and ticket link |
| BRD-06 | FR-024 | Part number, description, serial (if serialised), quantity, unit, status, reason, evidence, location, submitter; master-sourced details |
| BRD-06 | FR-025 | Append-only ledger; stock changes only on approval; direction by status; balances by material/category/location; negative-stock override |
| BRD-06 | FR-050 | Availability views: New for replacement vs Used/Collected; on-hand and proposed by location |
| BRD-06 | FR-051 | Part master: price, GST rate, HSN/SAC, category, image, barcode, locations, minimum level, active |
| BRD-06 | FR-052 | Part image in list and selected-part view |
| BRD-06 | FR-053 | Barcode/QR scan lookup; not-found state; search/master-data request |
| BRD-06 | FR-054 | Dashboard inventory view: availability, proposed/approved movements, consumption, returns, damage, adjustments, min-level alerts, export |

Gaps addressed: `GAP-01` (commercial fields), `GAP-02` (locations), `GAP-03` (availability/balances), `GAP-04` (serials/links/override), `GAP-10` (barcode), `GAP-11` (import).

### A.3 Module business rules

- **BR-06** — uploading a slip/photo never changes stock; only an approved movement does.
- **BR-15** — Used, Damaged and Replaced decrease; Returned increases; Adjusted may go either way with a mandatory reason and approval; negative stock is blocked unless an authorised override is recorded.
- **BR-16** — the inventory master is authoritative for part number, description, unit, sale price, GST rate, HSN/SAC, image and barcode; free-text stock items are rejected.
- **Local rule INV-01** — part number is unique and immutable after the first approved stock movement.
- **Local rule INV-02** — sale price and GST rate are effective-dated; a historical transaction keeps the values used at approval.
- **Local rule INV-03** — an approval is idempotent per transaction ID; re-approving returns the stored result, never a second movement.
- **Local rule INV-04** — holds reserve quantity for a quotation/PO and expire; expiry releases the hold and is audited.

### A.4 Actors

| Actor | Interaction |
|---|---|
| Field engineer | Searches/scans parts, sees availability, proposes material lines, captures evidence |
| Inventory user / stores | Maintains the master, approves/rejects movements, resolves negative-stock exceptions |
| Reporting manager | Approves material lines where the approval rule requires it |
| Commercial/finance | Maintains price/GST/HSN, approves price changes |
| Master-data admin | Imports/updates the part master and locations |
| Auditor | Reads the ledger, approvals and override reasons |

### A.5 Module acceptance criteria

1. An engineer can find a part by name, part number or barcode and see on-hand/proposed quantity for their location.
2. No stock changes until an authorised inventory user approves the movement; replaying the approval creates no duplicate.
3. A negative balance is impossible without an override row naming actor, reason, request ID and approver.
4. Balances reconcile to the sum of approved ledger rows for every material/location in a 30-day test.
5. A part with missing price/GST/HSN cannot be added to a taxable quotation line.

## Part B — Module TRD [Lens: TPO + Architect]

### TRD-01 — Part master commercial model

Serve FR-051/GAP-01. Extend `materials` with `part_number` (unique), description, category, unit, sale_price_paise, currency, gst_rate_bp, hsn_sac, image_key, barcode (unique), minimum_level, active, effective_from/effective_to. Prices are integer paise; GST rate is basis points; effective-dated. Validate HSN/SAC presence for taxable parts, GST rate in the configured list, and part-number immutability after first approved movement. The API returns the effective price/GST for a movement timestamp.

### TRD-02 — Stock location model

Serve FR-025/FR-051/GAP-02. Add `stock_locations` (id, code, name, kind: stores/van/engineer, active) and replace the free-text location on material/transaction with a foreign key. Engineer locations are linked to a user; stores locations to a warehouse. A location cannot be deleted while referenced; deactivation is the only removal. Default location on a part is a display hint, never a ledger shortcut.

### TRD-03 — Availability projection and API

Serve FR-050/FR-054/GAP-03. Provide `GET /v1/inventory/availability` with filters material/category/part/location/view (`new_for_replacement`, `used_collected`), returning on-hand, proposed, held and available. Start with the existing derived sum over approved ledger rows plus open proposed rows/holds; materialise a balance row only when measured p95 > 300 ms or the ledger exceeds the agreed threshold. The projection must be rebuildable from the ledger.

### TRD-04 — Barcode lookup

Serve FR-053/GAP-10. `GET /v1/materials/by-barcode/{code}` returns the active part and current availability, 404 with `allowed_actions: ["search","request_master_data"]` when unknown. Barcode is unique; normalise case/whitespace. The Android scanner calls this endpoint; manual entry remains a fallback, not the primary path.

### TRD-05 — Material ledger, serials and holds

Serve FR-024/FR-025/GAP-04. Keep `inventory_transactions` append-only; add part_serial, quotation_id/po_id links, approval actor/time, reason, evidence attachment, and location FK. Add `inventory_holds` (material, location, quantity, source_type/id, expires_at, status). One transaction row per movement; reversal creates a new reversing row, never deletes/edits. Serialised parts require a serial and reject duplicate use per centre unless a replacement reason is recorded.

### TRD-06 — Negative-stock override and approvals

Serve FR-025/BR-15. On approval, compute the projected balance under a row lock/serialisable transaction per material/location. If negative, reject with `409 NEGATIVE_STOCK` and `allowed_actions: ["override"]`; an override requires `inventory_user`/`system_admin`, a reason and a second approver if configured, and writes an audit row with before/after. Proposed transactions are idempotent by transaction ID; approval consumes an idempotency key.

### TRD-07 — Import and dry-run

Serve FR-068/GAP-11. An import batch validates CSV rows (part number, description, category, unit, price, GST, HSN, barcode, locations, min level, opening stock) in dry-run mode, returns row-level errors, and commits only after approval. Opening stock creates an `opening` adjustment transaction, not a silent balance. The import log is audited and resumable.

### TRD-08 — Events, audit and contracts

Serve FR-033/NFR-03 and the frozen event registry. Publish `material.proposed` and `material.decided` (already in the registry) with CloudEvents envelope; consumers NTF/TKT/RPT. Every master change, approval, override and import writes an audit row with actor, request ID, before/after. No verification code/token/PII in events. Contract changes are additive `/v1`; snapshot/registry/consumer tests must pass.

### TRD-09 — NFRs, scale and degradation

| NFR | Target |
|---|---|
| Availability read | p95 ≤ 300 ms; barcode lookup ≤ 1 s |
| Approval write | p95 ≤ 500 ms; no lost/duplicate movement in 1,000-action replay |
| Scale | 500 users, 2,000 tickets/month, 100k attachments/year, 5-year ledger |
| Consistency | strong per material/location; ledger is append-only |
| Degradation | if projection is stale/unavailable, serve last computed balance with `stale=true`; block approvals only if the ledger write path is down |
| Observability | approval latency, negative-stock rejections, hold expiry, import errors, ledger/projection divergence |
| Security | role-gated writes; evidence via DOC/S3; no PII in logs/events |

### TRD-10 — Brownfield reconciliation and migration

Reuse `materials`, `inventory_transactions`, `INV` service/router, audit/idempotency and attachments. Refactor the free-text `stock_location` into the location FK; backfill existing rows with a `legacy` location and flag them for master-data cleanup. Net-new: locations, holds, commercial fields, serials, availability API, barcode, import. Accepted debt: derived balances (revisit on latency), no valuation/batches/multi-warehouse. Migration is expand/contract; no destructive column drop until the backfill is verified.

### B.1 Technical constraints

FastAPI/Python, SQLAlchemy 2.0, PostgreSQL 16, Alembic; existing `INV` service and `/v1` contract; no new runtime. Images/evidence go through DOC/S3; money is integer paise; timestamps UTC. `REC-04`/`REC-05` apply.

### B.2 APIs / interfaces

| Name | Direction | Style | Contract | AuthN/Z |
|---|---|---|---|---|
| `GET /v1/materials` | exposed | REST | list/search/filter | JWT/service + `inv:read` |
| `POST/PATCH /v1/materials` | exposed | REST | create/update master | `inv:write` + master-data role |
| `GET /v1/materials/by-barcode/{code}` | exposed | REST | lookup + availability | `inv:read` |
| `GET /v1/inventory/availability` | exposed | REST | on-hand/proposed/held | `inv:read` |
| `POST /v1/inventory/transactions` | exposed | REST | propose movement | `inv:write` + idempotency |
| `POST /v1/inventory/transactions/{id}/decision` | exposed | REST | approve/reject/override | `inv:approve` |
| `material.proposed` / `material.decided` | published | event | CloudEvents v1 | producer INV |
| `parts.released` / `po.received` | consumed | event | from COM | consumer INV |

### B.3 Data model

```mermaid
erDiagram
  MATERIALS ||--o{ INVENTORY_TRANSACTIONS : moves
  MATERIALS ||--o{ INVENTORY_HOLDS : reserves
  STOCK_LOCATIONS ||--o{ INVENTORY_TRANSACTIONS : at
  TICKETS ||--o{ INVENTORY_TRANSACTIONS : consumes
  QUOTATIONS ||--o{ INVENTORY_TRANSACTIONS : releases
  MATERIALS {
    uuid id PK
    string part_number UK
    string barcode UK
    int sale_price_paise
    int gst_rate_bp
    string hsn_sac
    string category
    bool active
  }
  INVENTORY_TRANSACTIONS {
    uuid id PK
    uuid material_id FK
    uuid location_id FK
    uuid ticket_id FK
    string status
    numeric quantity
    string part_serial
    string reason
    uuid approved_by
  }
```

### B.4 Edge cases and error handling

| Case | Behaviour |
|---|---|
| Unknown barcode | 404 + `search`/`request_master_data` actions; no free-text stock item |
| Missing price/GST/HSN on taxable use | 422; block quotation line, allow non-taxable/internal issue only |
| Negative projected stock | 409 `NEGATIVE_STOCK`; override path with role/reason/second approver |
| Duplicate serial in centre | 409 `SERIAL_ALREADY_USED`; replacement reason required |
| Concurrent approvals | Row lock; second approver gets 409 rejected with current state; idempotent replay returns original |
| Expired hold | Release + audit; quotation/PO cannot rely on it |
| Import error rows | Dry-run report; no partial commit; resumable batch |
| Projection divergence | Reconciliation job rebuilds from ledger; alert if difference > 0 |

### B.5 Tech stack choices

Existing FastAPI/SQLAlchemy/PostgreSQL/Alembic; no new datastore. Integer paise and numeric(12,3) quantity follow BRD §9.3. Barcode normalisation is application-level because the symbology is D-05. S3 via DOC for images/evidence; no local disk on the service path.

### B.6 Tech debt accepted

- Derived availability until measured latency requires materialisation (TPO: simpler and always reconciles).
- No batch/serial valuation, multi-warehouse or landed cost; finance owns valuation.
- Barcode symbology and label printing remain D-05/vendor decisions; the API accepts the scanned string.

## TPO Buildability Sign-off [Lens: TPO]

**TPO sign-off: buildable against Part A.** Risks: the negative-stock override is the highest abuse path (mitigate with dual approval + audit); derived balances may hit latency at 5-year volume (mitigate with a rebuildable projection); data cleanup of free-text locations is a migration risk (mitigate with a `legacy` location and dry-run). No blocker for R1.2.
