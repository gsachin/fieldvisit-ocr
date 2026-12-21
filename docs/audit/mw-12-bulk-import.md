# MW-12 — Bulk Materials + Opening-Stock Import

**Type:** Implementation record + updated import workflow · **Date:** 2026-12-20 · **Issue:** MW-12 (Gate 1 go-live data-load gate)  
**Decisions:** DEC-06 (all-or-nothing transactional apply, modes, templates, idempotency), DEC-01/DEC-04 (opening stock direct-post), DEC-05 (lifecycle guards), DEC-07 (CSV formula-injection escaping)  
**Depends on:** [MW-01.1 opening stock](mw-01-1-opening-stock.md), [MW-09 lifecycle guardrails](mw-09-lifecycle-guardrails.md), [MW-04 pricing](mw-04-material-pricing.md)  
**Specs:** [MW-12 issue](../../build-brds/delta/materials-inventory-workflow/MW-12_bulk_materials_opening_stock_import_v1.0.md) · [Master spec](../../build-brds/delta/01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md) (J5, S12, §7) · [Functional workflow guide](../../build-brds/delta/materials-inventory-workflow/mw-functional-wf.md)  
**Tests:** `backend/tests/test_mw12_bulk_import.py`, `dashboard/lib/imports.test.ts`

---

## 1. Resolved scope and behaviour

Datasets covered: **Materials & prices** (`materials`) and **Opening stock** (`opening_stock`) —
the materials/opening-stock subset of DB-27; other DB-27 datasets remain separate roadmap items.
Entry `/admin/import`; role gate `MASTER_DATA_ROLES` (`master_data_admin`, `system_admin`), repeated on
every dashboard action and backend route via the MW-13 resolved actor.

- **Templates:** CSV UTF-8 (BOM accepted), comma delimiter, exact ordered header row. Materials columns:
  `code,name,unit,description,category,part_number,barcode,hsn_sac,gst_rate_percent,sale_price_inr,chargeable,cost_price_inr,minimum_level,default_location_code,serialised,active`.
  Opening-stock columns: `material_code,location_code,quantity,condition,reason,received_cost_inr`.
  Downloadable via `GET /v1/imports/templates/{dataset}` and dashboard `/api/imports/templates/{dataset}`
  (`private, no-store`, `nosniff`).
- **File limits:** `.csv` UTF-8, max 5 MB, max 5,000 data rows; non-CSV/empty/invalid UTF-8/oversize/too-many
  rejected with `IMPORT_FILE_INVALID`, `IMPORT_FILE_EMPTY`, `IMPORT_TOO_MANY_ROWS` (422) or
  `IMPORT_FILE_TOO_LARGE` (413). Header mismatch is stored as a batch error (`IMPORT_HEADER_INVALID`,
  line 1, column `header`) so the error CSV is downloadable and confirm stays disabled.
- **Modes:** materials `create_only` (default; existing code/barcode/part number errors) or `upsert`
  (updates existing by code; validates uniqueness against other materials and runs MW-09 lifecycle guards
  row-level: `MATERIAL_UNIT_LOCKED`, `MATERIAL_SERIALISED_LOCKED`, `MATERIAL_HAS_STOCK`/`HOLDS`/`PENDING_TXNS`;
  unchanged rows become `skip`). Opening stock is `create_only` only; `upsert`/unknown/uppercase modes return
  `422 IMPORT_MODE_INVALID`; unknown dataset `422 IMPORT_DATASET_INVALID`.
- **Dry-run (`POST /v1/imports/dry-run`):** validates every row (required fields/lengths, exact decimal
  parsing with scale/bounds, `chargeable` ↔ sale-price invariant, GST %→bp, sale/cost INR→paise,
  location code must exist and be active — no auto-create, duplicate code/barcode/part number within the
  file and against the DB, opening material/location existence and active state, duplicate
  `(material_code, location_code)` rows within the file rejected — not summed, opening eligibility, and
  per-row projected on-hand preview). Only `import_batches` / `import_batch_rows` / `import_batch_errors`
  metadata and `import.validated` audit are written; no material or ledger/balance rows.
- **Opening eligibility:** material must exist and be active, not serialised (bulk serial entry is post-MVP;
  record individually), have no proposed transactions anywhere, no approved non-opening movement anywhere,
  and no approved movement (including prior opening) at the target location; otherwise per-row
  `OPENING_STOCK_ALREADY_POSTED`. Blank reason defaults to `Opening stock import`; explicit reason must be
  10–500 chars; condition defaults `new`; optional `received_cost_inr` captured as
  `received_cost_price_minor` (gate is `MASTER_DATA_ROLES` = `COST_ROLES`).
- **All-or-nothing apply (`POST /v1/imports/{batch_id}/confirm`):**
  - Confirm requires zero errors (`409 IMPORT_HAS_ERRORS` otherwise); completed batches refuse a new
    idempotency key (`409 IMPORT_ALREADY_APPLIED`); in-progress batches `409 IMPORT_IN_PROGRESS`.
  - `Idempotency-Key` is bound to `batch_id + file_sha256 + mode + dataset`; replay returns the **current**
    batch result with `Idempotent-Replay: true` and writes no duplicate rows/audit.
  - ≤1,000 rows apply synchronously in one request transaction and return `200 completed`; >1,000 rows
    return `202` with status `queued`, run a background apply in **one** transaction, and are polled via
    `GET /v1/imports/{batch_id}` (dashboard auto-refreshes until terminal).
  - Apply reuses `inventory_service.create_material` / `update_material` / `create_opening_stock` with
    `commit=False` in one transaction; any failure rolls back every business row, marks the batch `failed`
    with `error_message`, writes `import.failed`, and returns `409 IMPORT_APPLY_FAILED`. The same batch can
    be retried atomically after failure (including the same key after abandoned claim).
  - Row-level audit rows (`material.created`, `material.updated`, `inventory.opening`) carry
    `request_id = import:{batch_id}`; summary audits are `import.validated`, `import.completed`,
    `import.failed`.
- **Reports:** error CSV (`line,column,code,message`) and completed result CSV
  (`line,action,reference,status,message`), both role-gated, `private, no-store`, `nosniff`, with
  formula-injection escaping (`=`, `+`, `-`, `@`, tab, CR prefixed with `'`). Result CSV/result rows are
  available only after completion. No automatic undo endpoint/button; corrections use material edits or
  stock adjustments with audit; opening re-import is rejected.
- **Dashboard (`/admin/import`, S12):** dataset cards with template download links, mode selector
  (materials), accessible drag/drop + keyboard file picker, client-side size/extension checks, upload &
  validate to a dry-run batch page, summary counts, error table + error CSV download, opening preview
  table (current → projected on-hand), confirm form with consequence summary and stable idempotency key,
  async status poller, result panel/table with result CSV download and Materials/Inventory links. Nav
  **Import** link appears for `MASTER_DATA_ROLES` only.

## 2. Updated workflow diagrams

### 2.1 Upload → dry-run → confirm → result

```mermaid
flowchart TD
    A["/admin/import (MASTER_DATA_ROLES)"] --> B["Choose dataset + download CSV template"]
    B --> C["Upload CSV (5 MB / 5,000 rows) + mode"]
    C --> D["Server action dryRunImportAction<br/>requireRole MASTER_DATA_ROLES"]
    D --> E["POST /v1/imports/dry-run<br/>resolve actor + require_master_data"]
    E --> F{"File limits / header valid?"}
    F -->|file too large / empty / rows >5000| F1["413/422 error banner<br/>no batch applied"]
    F -->|header mismatch| F2["Batch validated with IMPORT_HEADER_INVALID<br/>confirm disabled"]
    F -->|valid header| G["Validate every row<br/>materials: create/update/skip/error<br/>opening: preview current → projected"]
    G --> H["Store import_batches / rows / errors + audit import.validated<br/>NO business writes"]
    H --> I["Batch page: counts + errors table + error CSV<br/>+ opening preview"]
    I --> J{"error_count = 0?"}
    J -->|no| K["Fix CSV and upload a new batch<br/>confirm not shown"]
    J -->|yes| L["Confirm form: consequence summary + Idempotency-Key"]
    L --> M["POST /v1/imports/{batch_id}/confirm"]
    M --> N{"row_count <= 1000?"}
    N -->|yes| O["Apply one transaction<br/>200 completed"]
    N -->|no| P["202 queued → background apply<br/>GET status polling"]
    O --> Q["Result report: counts, result rows/CSV, links<br/>no automatic undo"]
    P --> Q
```

### 2.2 All-or-nothing apply, idempotency and rollback

```mermaid
sequenceDiagram
    autonumber
    participant U as Admin UI
    participant API as POST /v1/imports/{id}/confirm
    participant ID as idempotency_keys
    participant DB as Database
    participant INV as inventory service (commit=False)

    U->>API: Idempotency-Key (bound batch+file hash)
    API->>ID: get_replay / claim
    alt completed key replay
        API->>DB: Load current batch result
        API-->>U: 200 current result + Idempotent-Replay: true
    else new key
        API->>DB: Validate status/errors
        alt <= 1000 rows
            API->>DB: status=running (same tx)
            loop every staged row (create/update/opening/skip)
                API->>INV: apply with commit=False + row audit
                INV->>DB: flush material / opening + balance
            end
            API->>DB: status=completed + audit import.completed + save idempotency result
            API->>DB: COMMIT (all rows + status)
            API-->>U: 200 completed batch result
        else > 1000 rows
            API->>DB: status=queued + 202 queued response + idempotency record
            API->>DB: background worker applies in one transaction
            U->>API: poll GET /v1/imports/{id}
        end
        Note over API,DB: On any error: ROLLBACK all business rows,<br/>mark batch failed + audit import.failed, 409 IMPORT_APPLY_FAILED;<br/>same batch may be retried atomically.
    end
```

### 2.3 Materials validation and mode rules

```mermaid
flowchart TD
    A["Materials CSV row"] --> B{"code/name/unit valid?<br/>lengths; exact decimals; boolean"}
    B -->|no| E1["Row errors:<br/>IMPORT_ROW_INVALID / VALIDATION_FAILED"]
    B -->|yes| C{"chargeable ↔ sale price"}
    C -->|true & price=0 or false & price>0| E1
    C -->|consistent| D{"default_location_code"}
    D -->|blank| F{"create_only or upsert?"}
    D -->|unknown| E2["LOCATION_UNKNOWN<br/>no auto-create"]
    D -->|inactive| E3["LOCATION_INACTIVE"]
    D -->|active| F
    F -->|create_only| G{"code/barcode/part unique<br/>within file and DB?"}
    G -->|no| E4["MATERIAL_ALREADY_EXISTS /<br/>BARCODE_DUPLICATE / PART_NUMBER_DUPLICATE"]
    G -->|yes| H["Staged action: create"]
    F -->|upsert existing| I{"MW-09 guards<br/>(unit/serialised/active)"}
    I -->|blocked| E5["MATERIAL_UNIT_LOCKED /<br/>MATERIAL_SERIALISED_LOCKED /<br/>MATERIAL_HAS_*"]
    I -->|allowed| J{"Any field changed?"}
    J -->|no| K["Staged action: skip"]
    J -->|yes| L["Staged action: update"]
```

### 2.4 Opening-stock eligibility and projected preview

```mermaid
flowchart LR
    A["Opening CSV row<br/>material_code, location_code, quantity, condition, reason, received_cost_inr"] --> B{"material exists & active?<br/>location exists & active?"}
    B -->|no| X1["MATERIAL_NOT_FOUND / MATERIAL_INACTIVE /<br/>LOCATION_UNKNOWN / LOCATION_INACTIVE"]
    B -->|yes| C{"duplicate (material,location) in file?"}
    C -->|yes| X2["IMPORT_DUPLICATE_KEY<br/>rows rejected, not summed"]
    C -->|no| D{"material serialised?"}
    D -->|yes| X3["IMPORT_ROW_INVALID<br/>record serialised opening individually"]
    D -->|no| E{"pending transaction anywhere OR<br/>approved non-opening movement anywhere OR<br/>any approved movement at location?"}
    E -->|yes| X4["OPENING_STOCK_ALREADY_POSTED"]
    E -->|no| F["Valid: current on_hand at location<br/>projected = current + quantity"]
    F --> G["Dry-run preview table<br/>Confirm → direct-post opening rows<br/>reason default 'Opening stock import' + audit"]
```

## 3. Implementation summary

### Backend
- `app/db/models/imports.py` + migration `0030_import_batches.py` — `import_batches`,
  `import_batch_rows`, `import_batch_errors`; ownership moved from planned to AUD tables in
  `architecture/table_ownership.json` (43 tables owned, 6 planned).
- `app/api_schemas/imports.py` — `ImportBatchOut`, `ImportErrorOut`, `ImportPreviewRowOut`,
  `ImportResultRowOut`.
- `app/services/imports.py` — CSV parsing/validation, templates, dry-run staging, batch serializer,
  atomic `apply_import_batch`, `queue_batch`/`run_import_apply_in_session` background worker,
  error/result CSV with formula-injection escaping.
- `app/services/inventory.py` — optional `commit: bool = True` on `create_material`,
  `update_material`, `create_opening_stock`; public lifecycle wrappers
  `material_unit_locked`, `material_serialisation_locked`, `check_material_activation_change`
  reused by import dry-run. Existing callers unchanged.
- `app/api/v1/imports.py` — 6 routes (`GET /templates/{dataset}`, `POST /dry-run`,
  `GET /{batch_id}`, `POST /{batch_id}/confirm`, `GET /{batch_id}/errors.csv`,
  `GET /{batch_id}/result.csv`) behind `require_master_data`; confirm idempotency scope
  `imports.confirm`; CSV responses `private, no-store`, `nosniff`.
- `architecture/route_authorization_matrix.json` (133 routes classified), service-contract registry
  (125 implemented operations), OpenAPI (106 paths / 132 operations / 169 schemas),
  `contracts/openapi/*.yaml` regenerated; boundaries baseline/allowed edges for the new `imports`
  service.

### Dashboard
- `domain/types.ts` — `ImportBatch`, `ImportError`, `ImportPreviewRow`, `ImportResultRow`.
- `lib/imports.ts` + tests — dataset/mode/status/action labels, file-selection validation, error
  mapping, confirm consequence summaries.
- `components/ImportUploadForm.tsx`, `components/ImportConfirmForm.tsx`,
  `components/ImportStatusPoller.tsx` — drag/drop + keyboard upload with client validation,
  confirm consequence panel with stable idempotency key, async status polling.
- `app/(app)/admin/import/page.tsx` + `actions.ts` — S12 page with `requireRole(MASTER_DATA_ROLES)`
  on page and both actions; dataset cards/templates, dry-run summary/counts, error table + error
  CSV, opening preview, confirm/retry, async progress, result panel/result CSV + links, no-undo copy.
- `app/api/imports/templates/[dataset]/route.ts`, `app/api/imports/[batchId]/{errors,result}/route.ts`
  — role-gated binary proxies forwarding actor and preserving `private, no-store`, `nosniff`
  headers; allow-listed dataset/UUID validation.
- `domain/access.ts` — nav **Import** link for `MASTER_DATA_ROLES`; `/admin/import` route gate now
  backed by a real page. `next.config.ts` server-action body limit `6mb` for the 5 MB CSV upload.
- CSS for import cards, dropzone and error/preview/result tables; guard tests cover the page and
  action role gate.

## 4. Coordination with later stories

- Other DB-27 datasets (centres, addresses, equipment, models, tickets) remain separate roadmap
  items; this import covers materials and opening stock only.
- **MW-18** supplier receipts remain distinct from opening-stock import; **MW-19** transfers and
  **MW-20** cycle counts use their own ledgers.
- **MW-11/MW-14** history/audit viewers must surface `import.*` events and row-level audit entries
  with `request_id = import:{batch_id}`.
- **MW-08** low-stock alerts evaluate imported materials through the same availability read model.
- Manual/task usability testing with the Master Data Admin persona was not run in this environment.

## 5. Verification

- Backend: `backend/tests/test_mw12_bulk_import.py` — **7 tests**: templates + role/workload gates +
  mode/dataset validation; materials dry-run/confirm/audit/replay/result CSV/duplicate re-upload;
  row validation boundaries, error CSV formula escaping, header mismatch, file/row limits;
  upsert create/update/skip with MW-09 lifecycle guards; opening-stock preview/eligible posts/
  duplicate pair/blocking rules; injected mid-apply failure rollback + same-batch retry; >1,000-row
  async queued/completed background apply. Full backend suite: **464 passed**.
  Migration 0030 upgrade/downgrade verified on SQLite.
- Dashboard: **133 tests passed in 17 files**; `typecheck`, `lint`, `build` passed.
- Contracts/checks: OpenAPI strict (106 paths / 132 operations / 169 schemas), API contract registry
  (125 implemented operations), service contracts current, contract parity, consumer contracts,
  architecture boundaries, table ownership, PII scan, route authorization matrix (133 routes),
  script tests (170), doc counts.
- Manual browser drag/drop + >1,000-row UI polling and Master Data Admin usability sessions were
  **not** run in this environment.
