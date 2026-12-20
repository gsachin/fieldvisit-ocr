# MW-12 — Bulk materials + opening-stock import (roadmap, go-live data-load gate)

**Type:** Enhancement (planned roadmap DB-27, now explicit owner/scope) · **Severity:** Medium · **Platform:** Backend import API/job + Dashboard `/admin/import` · **Wave:** 1 go-live gate (when thresholds met)  
**Decisions:** DEC-06 (policy, owner, template, idempotency) · **Depends on:** MW-01 opening-stock service/API, MW-09 lifecycle guards, DEC-06 · **Blocks:** go-live data load when >50 materials or >100 opening-stock rows  
**Screen blueprint:** S12 (master spec §6); import form detail below · **Journeys:** J5 (master spec §5)  
**Applies:** UX-03, UX-05, UX-08 (definitions master spec §2)  
**Index:** [00_Index_v1.0.md](00_Index_v1.0.md) · **Master spec:** [01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md](../01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md)

## Issue

DB-27 requires importing centres, addresses, equipment, models, materials, prices, opening stock and open tickets with dry-run, error rows and audit. No `/admin/import` UI or backend import API exists; materials/opening stock must be entered one by one. A go-live initial data load cannot rely on manual entry at scale: opening stock is a go-live prerequisite, yet the old pack placed bulk import last with no owner. This issue is classified **Enhancement** (roadmap, not a defect), has an assigned owner (Delivery Manager + Master Data Admin approver), and resolves the prior policy conflict as **all-or-nothing transactional apply** under **DEC-06**.

## Platform

Backend: new import router/service under `backend/app/api/v1` (e.g. `/v1/imports`), migration/job/status tables, CSV parser + dry-run validator, reuse material create/update and opening-stock service (`MW-01`), audit. Dashboard: `/admin/import` page + actions (`S12`), role gate `master_data_admin`/`system_admin`.

## Existing implementation of workflow

- No `/admin/import` route; no import router in `backend/app/api/v1/__init__.py`; no templates/job status/error-file handling.
- No `opening` movement type until `MW-01`; materials creation via `POST /v1/materials` with idempotency; existing `MW-01` opening-stock direct-post service is the required target.
- Pending tasks T1–T14 do not include import implementation (DB-27 roadmap R1.2); prior doc cited external Delta docs 34/35 that are not in this pack and was inconsistent on partial writes/idempotency/opening stock rules.
- No automatic undo or batch/reversal report; no owner recorded previously.

## Expected workflow (resolved — DEC-06)

**Scope for this issue:** datasets **Materials & prices** and **Opening stock** for materials (other DB-27 datasets remain separate roadmap items; cross-reference DB-27 without claiming full coverage). Entry: `/admin/import` (`S12`), gate `master_data_admin`/`system_admin`; Delivery Manager owns business data preparation/timeline, Master Data Admin approves import, Backend Lead owns engineering.

**Template specification**
- CSV UTF-8 (BOM optional accepted), comma delimiter, header row required, max file size 5 MB, max 5,000 data rows; reject non-CSV/oversized/empty file with clear error.
- **Materials template columns:** `code` (required, ≤80, unique), `name` (required, ≤200), `unit` (required), `description`, `category`, `part_number`, `barcode`, `hsn_sac`, `gst_rate_percent` (0–100, up to 2 decimals → bp), `sale_price_inr` (≥0 up to 2 decimals → paise), `chargeable` (`true/false`; validation: true requires sale >0, false requires sale =0), `cost_price_inr` (optional; blank = not set), `minimum_level` (optional ≥0), `default_location_code` (optional, must match existing active location code; unknown → row error, no auto-create), `serialised` (`true/false`, default false), `active` (`true/false`, default true). Templates downloadable from UI; header names exact.
- **Opening-stock template columns:** `material_code` (must exist), `location_code` (must exist active), `quantity` (>0), `condition` (`new|used`, default new), `reason` (default `Opening stock import` if blank; max 500), `received_cost_inr` (optional ≥0 → paise snapshot). Opening stock applies direct-post `opening` (DEC-01) per row with reason + audit; eligibility: material has **no approved non-opening ledger movement and no proposed transactions** at that location/material (`OPENING_STOCK_ALREADY_POSTED` per row). Existing material with approved opening already at location also rejected (opening once).
- **Modes:** Materials upload choose `create_only` (default; existing code/barcode/part number errors) or `upsert` (explicit confirm; updates existing by code, validates barcode/part uniqueness against others); Opening stock only create-opening (no upsert). Mode displayed and included in dry-run/audit.

**Dry-run (required before confirm)**
1. Upload → server parses fully and validates every row; stores dry-run batch result keyed by `batch_id`; UI shows summary counts (rows total/create/update/skip/error), table of errors with line number/column/message/value, downloadable error CSV (line, column, code, message) with CSV formula-injection escaping; no DB business rows written (batch/job audit metadata only).
2. **All-or-nothing rule:** confirm button enabled only when error count = 0. If errors exist, user must fix file/download errors and upload a new batch; there is no partial-import path.
3. Opening stock preview shows per-row projected on-hand after posting and validation errors; duplicate `(material_code, location_code)` rows within same file → error (not summed silently) unless template explicitly documents summing? Resolve: duplicate key rows rejected with row error; user must combine lines.

**Apply / idempotency / jobs**
- Confirm requires batch idempotency key generated per dry-run/batch (client sends `Idempotency-Key`; server also binds batch_id + file hash). Replay with same key returns same batch result, no duplicate writes. Re-upload same file is a new batch but opening-stock rows fail `OPENING_STOCK_ALREADY_POSTED` (safe no duplicates); materials create_only duplicate code errors; upsert updates same values idempotently by code with audit.
- Apply is one DB transaction for the whole batch (≤1,000 rows synchronous; >1,000 rows runs async job but still applies in a single transaction/serialized staging-to-apply barrier so no partial commit). Job status endpoint `GET /v1/imports/{batch_id}` returns `validated|queued|running|completed|failed|cancelled` with counts/result/error; UI polls until terminal; if process crashes during apply, rollback leaves no partial rows and job marked failed/retryable with same batch (all-or-nothing).
- Result report: counts created/updated/opening posted, batch id, actor/time, link to Materials/Inventory filtered; downloadable result CSV; audit `import.validated`, `import.completed`/`import.failed` with batch metadata, not one audit row per material? Define both: summary audit + material-specific audit rows for created/updated/opening posted (reuse material/opening audit with request/job id). Result visible in Material History (`MW-11`).
- **No automatic undo.** Corrections after import use adjustment/transfer/material edit with audit; reversal report/download helps identify rows; re-import opening not allowed; materials upsert can fix master fields.

**UI (`S12`)**
- Dataset cards: **Materials & prices**, **Opening stock**; template download links; file picker (drag/drop + keyboard); mode selector for materials; Upload & validate → dry-run summary/errors table/error CSV download; if zero errors, Confirm import button with consequence summary (“Creates N materials / posts opening stock for M material-location pairs. This cannot be undone automatically.”) + idempotency; progress/status for async; result panel with links and “Download result CSV”. Empty/error states plain language; role gate page/actions; double-submit disabled.

## Missing / deviated items

- No backend import endpoints, validators, templates, batch/job status, idempotency or audit; no opening-stock integration.
- No dashboard import page, dry-run preview, error download, confirm/consequence step, progress/result report.
- Prior policy ambiguity removed; this spec fixes all-or-nothing, modes, idempotency, opening eligibility and no-undo.
- Owner/timeline previously missing; assigned now (Delivery Manager + Master Data Admin; engineering Backend Lead; DEC-06).
- Prior external references removed; traceability below uses repo IDs only.
- Whole DB-27 datasets beyond materials/opening stock remain roadmap, not claimed here.

## Validation steps

1. Upload valid Materials CSV 3 rows (`create_only`) → dry-run shows 3 create, 0 errors; confirm → 3 materials appear with exact price/GST/chargeable/cost/min/default location; audit `import.completed` + material created entries; result CSV downloadable.
2. Upload file with duplicate code, bad GST (`18.001`/`101`), negative price, chargeable=true with 0 price, unknown location code, invalid boolean → dry-run lists each row/column error with line numbers; error CSV downloads and escapes `=cmd` formulas; Confirm disabled; DB unchanged.
3. Fix file and upload new batch → error count 0; confirm; apply transaction; opening stock preview shows projected on-hand; result counts correct.
4. Materials `upsert`: existing code updates permitted fields, preserves immutable code/unit if stock exists (`MW-09` guard errors row-level in dry-run); new codes create; unknown mode/uppercase invalid 422.
5. Opening-stock import valid for new materials → direct-post `opening` rows with reason/audit; Inventory shows balances; repeat same file new batch → dry-run/report row errors `OPENING_STOCK_ALREADY_POSTED`; no duplicate stock. Material with prior approved movement or pending transaction → row error `OPENING_STOCK_ALREADY_POSTED`; no posting.
6. Duplicate `(material_code, location_code)` rows in same opening file → row errors; no summing/post.
7. Idempotency: confirm same batch/key twice / network retry → one apply, result replay identical; concurrent confirm attempts serialize/one applies; audit single completed event.
8. All-or-nothing failure injection (e.g. DB failure mid-apply) → zero rows created/posted; job/batch marked failed; retry same batch applies atomically.
9. Async: upload >1,000 rows (within 5,000 limit) → status queued/running/completed polled in UI; counts/report correct; large file >5 MB or >5,000 rows rejected clearly.
10. Role negative: `inventory_user`/RM/field cannot see `/admin/import` or call import API (redirect/403); service caller without actor rejected (MW-13); actions repeat role gate.
11. No undo: verify no undo endpoint/button; result report/reversal guidance shown; corrections via adjustment/edit work; opening re-import rejected.

## Measurable acceptance & usability test

- Non-technical Master Data Admin can upload, understand errors, fix and confirm via template + dry-run without engineering help; errors are specific/downloadable; result report states exactly what changed.
- Task usability (master spec §2.4): 3-row valid materials import + opening-stock import each completed unaided ≥4/5 by MDA group within 5 minutes excluding file prep; error comprehension ≥4/5.
- Automated tests for template validation, all-or-nothing rollback, idempotency, opening eligibility, CSV injection escaping, role gates, async status.

## Migration / rollout

- Requires `MW-01` opening-stock service/API and `MW-09` guards (so imported updates enforce lifecycle rules) and `MW-05` masking for UI price display.
- Schedule Wave 1 go-live gate when >50 materials or >100 opening-stock rows (DEC-06); Delivery Manager owns data prep/upload schedule, MDA approves; if below thresholds manual UI entry acceptable with documented plan.
- Tables: import batch/job/row error (or staging) with retention; no change to core ledger beyond `opening` rows; run `rebuild-inventory-balances --check` after go-live import.

## Traceability

DB-27 (materials/opening-stock subset); FR-068; AUD-17/AUD-18 (audit/import gaps); MP-13; WF-18; DEC-06, DEC-01, DEC-04, DEC-05; defect #7 idempotency pattern reused.
