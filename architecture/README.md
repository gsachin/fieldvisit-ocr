# Architecture boundaries

`scripts/check_architecture_boundaries.py` enforces the Phase 0 dependency rules for the backend, Android app and dashboard. It is a ratchet: known monolith/legacy edges are recorded in `boundaries.json`; a new forbidden edge fails CI.

## Run

```bash
python3 scripts/check_architecture_boundaries.py
python3 scripts/check_architecture_boundaries.py --scope backend
python3 scripts/check_architecture_boundaries.py --print-baseline
```

`--strict-modules` makes the Android single-module warning a failure. Use it only after the `:core:*` and `:feature:*` modules exist.

## Rules

- **Backend:** API schemas must not depend on services/HTTP/DB sessions; DB must not depend on services/HTTP/schemas; services must not depend on HTTP routes/DTOs or `app.main`; provider adapters and extraction must not depend on services/DB/HTTP; service-to-service edges are allow-listed; cycles fail.
- **Android:** `data`, `db`, `sync`, `ocr`, `location` and `util` must not import `ui`; feature-to-feature imports are allow-listed; module extraction is a warning until the target modules exist.
- **Dashboard:** `components` must not import `app`; `lib` must not import `app`/`components`; client components must not import `lib/api` or `lib/auth`; dashboard features must not import another feature.

## Baseline policy

`boundaries.json` records exact known exceptions. Do not add a baseline entry to make a new violation pass. Fix the edge or move the shared type/port to a neutral module. The baseline must shrink as the monolith and single-module app are extracted.

## CI

`.github/workflows/architecture.yml` runs the boundary check on every pull request and on `main`, alongside the backend/Android contract-parity check.
