# Master-data import dry-run artifacts v1.0

These files are the P0-22 evidence for a production-like master-data dry run.
The source rows are **synthetic**; no client data is present.

| File | What it is |
|---|---|
| [`master_data_dry_run_defect_v1.0.json`](master_data_dry_run_defect_v1.0.json) | Defect-injected run: 18,050 rows, 205 rejected, 210 errors, reconciliation and timing |
| [`master_data_dry_run_clean_v1.0.json`](master_data_dry_run_clean_v1.0.json) | Clean run: 18,050 rows, 0 rejected, 0 errors, reconciliation and timing |
| [`error_report_v1.0.csv`](error_report_v1.0.csv) | The 210 synthetic row errors from the defect run, with category and message |

Reproduce from the repository root:

```bash
python3 scripts/run_import_dry_run.py --profile production-like --check \
  --report-json docs/build-brds/delta/import/dry-run/master_data_dry_run_defect_v1.0.json \
  --error-csv docs/build-brds/delta/import/dry-run/error_report_v1.0.csv

python3 scripts/run_import_dry_run.py --profile production-like --clean --check \
  --report-json docs/build-brds/delta/import/dry-run/master_data_dry_run_clean_v1.0.json

python3 scripts/run_import_dry_run.py --profile small --check
```

The harness creates the extract and a disposable staging batch in a temporary
directory, validates it, stages the six files with a SHA-256 manifest, removes
the staging directory and records the rollback result. It never writes to the
application database.

See [Doc 35 — Import Dry-Run Report](../../35_Import_Dry_Run_Report_v1.0.md) for
the analysis and P0-23 handoff. The real client extract and the product import
commit path remain Gate 0 inputs.
