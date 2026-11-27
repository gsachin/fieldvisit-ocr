# Master-data template pack v1.0

This pack is the client-data collection and import contract for centres, models,
equipment, materials, prices and opening stock. The field dictionary is
[`architecture/master_data_templates.json`](../../../../../architecture/master_data_templates.json);
the design rationale is [Doc 33 — System-of-Record and Migration Matrix](../../33_System_of_Record_and_Migration_Matrix_v1.0.md)
and the [Doc 34 — Master-Data Templates and Import Specification](../../34_Master_Data_Templates_and_Import_Spec_v1.0.md).

**Every row in this folder is synthetic.** The phone numbers are the approved
test identities, the names and addresses are examples and the barcodes are
placeholders. Never commit a real client extract here.

## Files

| File | Dataset | Import order | Gate |
|---|---|---:|---|
| [`models_v1.0.csv`](models_v1.0.csv) | Equipment models | 1 | — |
| [`centres_v1.0.csv`](centres_v1.0.csv) | Centres and addresses | 2 | D-02 for `centre_crm_id` |
| [`equipment_v1.0.csv`](equipment_v1.0.csv) | Installed equipment | 3 | D-02 for `equipment_crm_id`; R1.2 for contract fields |
| [`materials_v1.0.csv`](materials_v1.0.csv) | Part master | 4 | D-05 for part number, category, barcode, image and HSN |
| [`prices_v1.0.csv`](prices_v1.0.csv) | Effective-dated sale prices | 5 | D-05 |
| [`opening_stock_v1.0.csv`](opening_stock_v1.0.csv) | Opening balances | 6 | INV-06 |

## Format rules

- UTF-8, comma-delimited, one header row, LF line endings, no BOM.
- Dates use `YYYY-MM-DD`; decimals use `.`; booleans use `true` or `false`.
- Lists use `|` as the separator: `phones`, `services`.
- Phones use E.164 India format: `+91` followed by ten digits starting 6–9.
- Blank optional cells are empty, not `NULL`, `NA` or `-`.
- Header names and order are fixed; the validator rejects any mismatch.
- Rows are trimmed; an empty row is skipped.
- Unique fields and combinations are enforced by the validator, not by Excel.

## Decision-gated columns

| Gate | Columns | What must happen first |
|---|---|---|
| D-02 | `centre_crm_id`, `equipment_crm_id` | Confirm the identifier hierarchy, format and uniqueness; import/backfill |
| D-05 | `part_number`, `category`, `minimum_level`, `barcode`, `image_ref`, `hsn_sac`; all price fields | Confirm the item-master source, price/GST/HSN rules, barcode symbology and image source |
| R1.2/MST-06 | `contract_status`, `contract_ref`, `software_version` | Add the equipment contract/software schema |
| INV-06 | Opening-stock commit | Add a signed increase/opening batch to the ledger |

Leave a gated column blank if the gate is not signed. Do not invent a CRM ID,
price, tax rate or opening valuation.

## Validate

From the repository root:

```bash
python3 scripts/check_master_data_templates.py
python3 scripts/check_master_data_templates.py --data-dir /path/to/client/extract
python3 scripts/check_master_data_templates.py --json
```

The command checks headers, required values, types, enums, date order,
uniqueness, cross-file references and opening-stock units. Exit code `0` means
the pack is valid; `1` means at least one row or file must be corrected.

## Opening stock

Opening stock is a stores-reconciled balance as of a stated date. It is not a
ticket material movement. The target implementation creates one approved
opening batch per row with a reason and an auditable batch reference. Until
INV-06 introduces a signed increase/opening path, this file is template-only;
do not insert directly into `inventory_transactions`.

## Next step

P0-22 runs this pack and a production-like extract through the validator, writes
the error report, reconciles row counts and timing, and records the rollback
evidence before Gate 0.
