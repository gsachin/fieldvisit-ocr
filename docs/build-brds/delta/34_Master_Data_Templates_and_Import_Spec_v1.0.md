---
title: "Master-Data Templates and Import Specification"
subtitle: "Anita Field Service Platform — centres, models, equipment, materials, prices and opening stock"
author: "Data / Business Analysis"
date: "Version 1.0 · 26 November 2026"
subject: "P0-21 client-data templates, validation rules and dry-run contract"
keywords: "master data, import, templates, centres, equipment, materials, prices, opening stock, GST, HSN"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-34-MDT |
| Document version | 1.0 |
| Status | **Implemented — template pack and validator active; product import commit awaits MST-08/INV-06** |
| Date | 26 November 2026 |
| Owner | Data / Business Analysis |
| Scope | Six CSV datasets, field dictionary, validation, decision gates and P0-22 dry-run contract |
| Manifest | `architecture/master_data_templates.json` |
| Templates | `docs/build-brds/delta/import/master-data/` |
| Validator | `scripts/check_master_data_templates.py` |
| Related | Doc 33, Control Book §4.5, BRD FR-068, D-02, D-05, INV-06, MST-08 |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 26 Nov 2026 | Data / BA | Six-dataset template pack, field rules, decision gates, validator and P0-22 acceptance criteria |

---

# 1. Outcome

P0-21 provides a controlled way to collect and check Anita's master data before the import dry run:

```text
client extract -> six CSV templates -> header/type/reference checks
                                   -> owner review -> dry-run report -> commit (MST-08)
```

| Result | Value |
|---|---:|
| Datasets | **6** |
| Synthetic sample rows | **14** |
| Columns in the field dictionary | 67 |
| Validation errors on the sample pack | **0** |
| Validator tests | **5** |
| Dataset decision gates | D-02, D-05, R1.2/MST-06, INV-06 |

**Verification:** `python3 scripts/check_master_data_templates.py` reports **6 datasets, 14 rows, 0 errors — PASSED**. The harness suite reports **30 passing tests**, including five template tests. The check runs in CI after the table-ownership check.

The pack is **synthetic only**. It contains no client data and must never be used to commit real rows.

---

# 2. Scope and non-goals

| In scope | Not in scope |
|---|---|
| Six template files and the field dictionary | Building the `/v1/imports` API or import tables (MST-08) |
| Header, type, enum, date, decimal, uniqueness and reference validation | Committing data to production |
| Decision-gated columns and what to leave blank | Signing D-02 or D-05 |
| Opening-stock template and its ledger constraint | Implementing signed adjustments (INV-06) |
| Dry-run and commit contract for P0-22/MST-08 | Open-ticket migration |
| Synthetic sample rows | Real customer, centre, staff or stock data |

Open tickets are excluded from this pack. They belong to the ticket migration path (TKT-02) and P0-22 scope, not the master-data templates.

---

# 3. Template pack

| File | Dataset | Import order | Rows | Gate |
|---|---|---:|---:|---|
| `models_v1.0.csv` | Equipment models | 1 | 2 | — |
| `centres_v1.0.csv` | Centres and addresses | 2 | 2 | D-02 for CRM ID |
| `equipment_v1.0.csv` | Installed equipment | 3 | 2 | D-02; R1.2 for contract fields |
| `materials_v1.0.csv` | Part master | 4 | 2 | D-05 |
| `prices_v1.0.csv` | Effective-dated prices | 5 | 3 | D-05 |
| `opening_stock_v1.0.csv` | Opening balances | 6 | 3 | INV-06 |

## 3.1 Conventions

- UTF-8, comma-delimited, one header row, LF line endings, no BOM.
- Header names and order are fixed; the validator rejects a mismatch.
- Dates are `YYYY-MM-DD`; decimals use `.`; booleans are `true` or `false`.
- Lists use `|`: `phones`, `services`.
- Phones are E.164 India format: `+91` plus ten digits starting 6–9.
- Empty optional cells are empty; `NULL`, `NA` and `-` are not accepted as null.
- Values are trimmed. A completely empty row is skipped.
- Uniqueness is enforced by the validator, not by Excel or the client's export.

## 3.2 Import order and references

`models → centres → equipment → materials → prices → opening_stock`.

References are by business key, not internal UUID:

| Column | References |
|---|---|
| `equipment.centre_crm_id`, `equipment.centre_code` | `centres.centre_crm_id`, `centres.centre_code` |
| `equipment.model_product_code` | `models.product_code` |
| `prices.material_code` | `materials.material_code` |
| `opening_stock.material_code` | `materials.material_code` |

A row cannot reference a blank or missing key. At least one centre identifier and at least one model identifier are required for equipment.

---

# 4. Field dictionary

`Req` means a non-empty value is required. `Gate` names the decision or release that must land before the column can be imported.

## 4.1 Models

| Column | Req | Type / limit | Values / notes | Gate |
|---|---|---|---|---|
| `product_code` | Yes | String ≤80, unique | `^[A-Za-z0-9._-]+$`; internal model code | — |
| `name` | Yes | String ≤200 | Model name | — |
| `brand` | No | String ≤120 | | — |
| `family` | No | String ≤120 | | — |
| `active` | Yes | Boolean | `true` / `false` | — |
| `website_published` | Yes | Boolean | Public catalogue approval | — |
| `public_description` | No | String ≤2000 | Only with publication approval | — |

## 4.2 Centres

| Column | Req | Type / limit | Values / notes | Gate |
|---|---|---|---|---|
| `centre_crm_id` | No | String ≤60, unique | At least one of CRM ID or centre code | D-02 |
| `centre_code` | No | String ≤60, unique | Legacy/internal key | — |
| `centre_name` | Yes | String ≤200 | | — |
| `owner_name` | No | String ≤200 | | — |
| `contact_name` | No | String ≤200 | | — |
| `phones` | Yes | 1–10 E.164 numbers | `+91` + 10 digits, `|`-separated | — |
| `services` | No | ≤30 items, each ≤120 | `|`-separated | — |
| `working_hours` | No | String ≤200 | | — |
| `address_line1` | Yes | String ≤255 | | — |
| `address_line2` | No | String ≤255 | | — |
| `locality` | No | String ≤120 | | — |
| `district` | Yes | String ≤120 | | — |
| `state` | No | String ≤120 | | — |
| `pin` | Yes | 6 digits | `^\d{6}$` | — |
| `post_office` | No | String ≤120 | | — |
| `post_office_name` | No | String ≤120 | | — |
| `latitude` | No | Decimal −90…90, 6 dp | | — |
| `longitude` | No | Decimal −180…180, 6 dp | | — |
| `status` | Yes | Enum | `active`, `inactive`, `merged` | — |

## 4.3 Equipment

| Column | Req | Type / limit | Values / notes | Gate |
|---|---|---|---|---|
| `equipment_crm_id` | No | String ≤60, unique | Leave blank until D-02 | D-02 |
| `centre_crm_id` | No | Reference | `centres.centre_crm_id`; one centre key required | D-02 |
| `centre_code` | No | Reference | `centres.centre_code`; one centre key required | — |
| `model_product_code` | No | Reference | `models.product_code`; one model key required | — |
| `make` | No | String ≤120 | | — |
| `model_text` | No | String ≤200 | Free text when no model code | — |
| `serial_number` | No | String ≤120 | Duplicates warned, not rejected | — |
| `asset_ref` | No | String ≤120 | | — |
| `status` | Yes | Enum | `active`, `inactive` | — |
| `install_date` | No | Date | | — |
| `warranty_until` | No | Date | Must be ≥ `install_date` | — |
| `contract_status` | No | Enum | `warranty`, `amc`, `out_of_warranty` | R1.2/MST-06 |
| `contract_ref` | No | String ≤120 | | R1.2/MST-06 |
| `software_version` | No | String ≤60 | | R1.2/MST-06 |

## 4.4 Materials

| Column | Req | Type / limit | Values / notes | Gate |
|---|---|---|---|---|
| `material_code` | Yes | String ≤80, unique | `^[A-Za-z0-9._-]+$` | — |
| `part_number` | No | String ≤80, unique | Client part number | D-05 |
| `name` | Yes | String ≤200 | | — |
| `description` | No | String ≤1000 | | — |
| `category` | No | String ≤80 | | D-05 |
| `unit` | Yes | String ≤20 | `pcs`, `litre`, `set`, … | — |
| `active` | Yes | Boolean | | — |
| `default_stock_location` | No | String ≤120 | | — |
| `minimum_level` | No | Decimal ≥0, 3 dp | | D-05 |
| `barcode` | No | String ≤80, unique | Symbology confirmed with D-05 | D-05 |
| `image_ref` | No | String ≤255 | Client-supplied reference; no binary | D-05 |
| `hsn_sac` | No | 4–8 digits | | D-05 |

## 4.5 Prices

| Column | Req | Type / limit | Values / notes | Gate |
|---|---|---|---|---|
| `material_code` | Yes | Reference | `materials.material_code` | — |
| `currency` | Yes | Enum | `INR` | — |
| `sale_price_inr` | Yes | Decimal ≥0, 2 dp | Rupees; server converts to minor units | D-05 |
| `gst_rate_percent` | Yes | Enum | `0`, `5`, `12`, `18`, `28` | D-05 |
| `effective_from` | Yes | Date | Start of validity | D-05 |
| `effective_to` | No | Date | ≥ start; blank means open-ended | D-05 |
| `note` | No | String ≤200 | | — |

Unique combination: `material_code` + `effective_from`. A quotation stores the price snapshot used, so historical prices remain explainable.

## 4.6 Opening stock

| Column | Req | Type / limit | Values / notes | Gate |
|---|---|---|---|---|
| `opening_batch` | Yes | String ≤80, unique | Stores reconciliation reference | INV-06 |
| `material_code` | Yes | Reference | `materials.material_code` | — |
| `stock_location` | Yes | String ≤120 | Warehouse, van or site store | — |
| `quantity` | Yes | Decimal >0, 3 dp | Physical count | — |
| `unit` | Yes | String ≤20 | Must equal the material unit | — |
| `as_of_date` | Yes | Date | Count date | — |
| `valuation_inr` | No | Decimal ≥0, 2 dp | Stores valuation | D-05 |
| `remarks` | No | String ≤500 | | — |

Opening stock is a balance, not a ticket movement. The target implementation creates one approved opening batch per row, keyed by `opening_batch`, with an audit trail and a stores sign-off.

---

# 5. Decision gates

| Gate | Status | What to do now | What unblocks |
|---|---|---|---|
| **D-02** identifier hierarchy | Open | Leave `centre_crm_id` and `equipment_crm_id` blank; use `centre_code` internally | CRM ID import and uniqueness enforcement |
| **D-05** part master, prices, barcode and image | Open | Carry the columns; leave blank if the client cannot confirm; sample values are synthetic | Full part-master import and quotation price basis |
| **R1.2/MST-06** contract fields | Planned | Leave contract columns blank | Contract status/reference and software version |
| **INV-06** signed opening adjustment | Planned | Validate the template; do not commit | Opening-stock load and reconciliation |

**Rule:** a blank gated column is valid. A guessed CRM ID, tax rate, price, barcode or opening valuation is not.

Data-quality targets from D-05: at least 95% of active parts have part number, unit, GST, HSN and price; opening stock reconciles to the stores' physical count within 3%.

---

# 6. Validation rules

| Rule | Failure example |
|---|---|
| Exact header names and order | `centres_v1.0.csv: header mismatch` |
| Required value present | `centres_v1.0.csv:2:centre_name: required value is missing` |
| String length and pattern | `pin` not six digits |
| Boolean, integer and decimal format | `active` is `yes` |
| Decimal scale and range | `sale_price_inr` has three decimals |
| ISO date and date order | `warranty_until` before `install_date` |
| Enum membership | `status` is `suspended` |
| Unique column | duplicate `centre_code` |
| Unique combination | duplicate `material_code` + `effective_from` |
| Cross-file reference | equipment references an unknown `centre_code` |
| At-least-one rule | centre has neither CRM ID nor centre code |
| Unit match | opening-stock unit differs from the material unit |

Errors use `file:line:column: message`, so a row can be corrected without reproducing client data in terminal output. Duplicate equipment serials are warnings because MST-07 duplicate/merge is not built; they must be reviewed before commit.

Additional import guards from Control Book §4.5:

- Maximum 10,000 rows per file.
- Allow-listed columns only; reject unknown headers.
- Import is role-gated and audited.
- Export/report cells beginning `=`, `+`, `-` or `@` are prefixed with `'` to prevent CSV formula injection.
- No PII in filenames or report titles.

---

# 7. Dry-run and commit contract

The product import endpoint and `import_batches`/`import_rows` tables are not built (MST-08/AUD-05). P0-22 therefore proves the rules and timing offline; the commit path is exercised when MST-08 lands.

```text
extract -> validate -> dry-run report -> owner approval -> staged batch
        -> commit in one transaction -> audit -> reconcile -> rollback by batch
```

| Stage | Requirement |
|---|---|
| Parse | UTF-8, exact headers, row limit, no formulas executed |
| Validate | All §6 rules; no partial success |
| Dry run | Row totals, accepted/rejected counts, error file, duplicate warnings, cross-reference gaps |
| Approval | Data owner signs the batch; stores signs opening stock valuation |
| Stage | `import_batches` and `import_rows` with row hashes and error codes (planned) |
| Commit | All-or-nothing transaction; idempotent by batch key |
| Audit | Batch ID, actor, file hashes, counts, errors, commit time |
| Reconcile | Input rows = accepted + rejected; key counts match; opening stock vs physical count |
| Rollback | Delete or compensate the batch before downstream use; after use, reverse entries, never silent overwrite |

P0-22 must report: row counts per dataset, validation errors, duplicate warnings, reference gaps, elapsed time, memory/row-limit behaviour and a rollback rehearsal on a copy.

---

# 8. Verification evidence

| Check | Result |
|---|---|
| Template validator | 6 datasets, 14 synthetic rows, 0 errors — PASSED |
| Validator tests | 5 passed |
| Harness suite | 30 passed |
| CI | Template check added to the contract-parity job |
| PII scan | 506 files / 0 findings |
| Backend | 138 tests remain green; no schema/API change in P0-21 |

---

# 9. Residual risks and next actions

| # | Item | Owner | Target |
|---|---|---|---|
| 1 | MST-08 import API, batches/rows and audit | Backend | R1.2 |
| 2 | INV-06 signed opening/increase path | Backend / Stores | R1.2 |
| 3 | D-02 identifier format and CRM ID import | Service head / IT | R1.1 |
| 4 | D-05 part-master, price, GST, HSN, barcode and image rules | Stores / Finance | Before R1.2 |
| 5 | MST-06 equipment contract/software fields | Backend | R1.2 |
| 6 | Real client extract and P0-22 dry run | Data / Backend | P0-22 |

**Status:** P0-21 is complete as a template and validation contract. It does not import real data, does not sign D-02/D-05 and does not implement the product import path.
