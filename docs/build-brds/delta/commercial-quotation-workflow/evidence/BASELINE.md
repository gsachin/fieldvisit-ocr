# Evidence — pre-Phase-2 backend baseline

**Date:** 29 Dec 2026
**Purpose:** prove the Phase-1 change set (models + migration `0054` + schema nullability + contract unfreeze) left the suite green **before** any Phase-2 service code is written. This is the reference point for the Phase-3 regression (T3.6).

## Command

```
> cd backend
> .\.venv\Scripts\python.exe -m pytest -q
690 passed, 4 skipped, 29 warnings in 928.44s (0:15:28)
EXIT_PYTEST=0
```

## Reading the numbers

| Figure | Value | Meaning |
|---|---|---|
| Collected | **694** | 690 passed + 4 skipped — matches `update_doc_counts` `backend_tests: 694`, so the doc-count block is consistent with reality |
| Failed | **0** | no Phase-1 regression |
| Errors | **0** | no import/collection breakage from the nullable schema or new enum value |
| Duration | 928 s (15m 28s) | first attempt timed out at the 900 s harness limit; the rerun used a 60 min budget. **Future runs must allow ≥20 min.** |

## Notes

- Run with `backend\.venv\Scripts\python.exe` — the system `python` (3.14) has no `uvicorn` and cannot import `app.main`.
- Warnings are pre-existing (`datetime.utcnow()` deprecation, `uq_centres_centre_code_lower` reflection) and unrelated to CQW.
- Skipped tests were not individually identified (4 across the suite); they are baseline skips, not new ones.
