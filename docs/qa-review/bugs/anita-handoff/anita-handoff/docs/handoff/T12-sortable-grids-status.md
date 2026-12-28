# T12 — Sortable grids and uppercase headers (WEB-02): status

## T12 status snapshot

- **Task:** T12 — Sortable grids and uppercase headers (WEB-02)
- **Work order:** `anita-bugfix.md` — "### T12. Sortable grids and uppercase headers (WEB-02)"
- **Implementation commit:** `e32bd45` — `feat(centres): add sortable DataTable headers and centre sorts (T12, WEB-02)` (branch `fix/t12`, parent `7b98728` = `manual-qa-fix` head)
- **Integration branch:** `integrate/T12` — T12 implementation `e32bd45` plus documentation commits on top (exact hashes recorded in the closure report and `git log integrate/T12`); fast-forward relationship to `manual-qa-fix`, no merge commit needed; T1 `0997d78` already contained in `manual-qa-fix` via `0f07b70`
- **Verification branch/worktree:** `Temp/opencode/fieldvisit-ocr-t12` (git worktree; the main checkout was left untouched on `fix/t13` with its uncommitted T13 work)
- **Completion plan:** none exists for T12 (the T3 plan/status documents are T3-specific and were not reused)
- **Merge state:** NOT merged into `manual-qa-fix` — waiting for "APPROVE MERGE"
- **T12 status:** **NOT CLOSED** — all agent-side checks below passed; merge approval and person UAT remain (see "Still pending")

## What T12 changed

- `backend/app/services/centres.py` — `CENTRE_SORTS` allow-list extended from 5 to 14 sorts
  (`newest`, `oldest`, `name_asc/desc`, `updated`, `updated_asc`, `district_asc/desc`,
  `phones_asc/desc`, `version_asc/desc`, `approved_asc/desc`); keyset-cursor helpers with
  `_invalid_cursor_error()`; nullable-text and first-phone normalised sort keys; address join
  only when a district sort is requested.
- `backend/tests/test_t12_centre_sorts.py` — both directions for every sort across multiple
  pages (limit 2 and limit 1), equal-key/empty-value placement last, filter+sort combined,
  invalid sort → 422 `VALIDATION_FAILED` on field `sort`, invalid/malformed cursor → 422 on
  field `cursor`.
- `dashboard/components/ui/DataTable.tsx` (+ tests) — header buttons, `aria-sort`, sort
  indicator; `dashboard/app/(app)/centres/page.tsx` uses it with URL-driven sorting;
  `dashboard/app/globals.css` uppercases headers with `text-transform` (no literal capitals
  in heading text; verified by grep).
- `dashboard/tests/e2e/qa-centres-shell.spec.ts` — `[T12/WEB-02]` spec: uppercase sort
  buttons driven by the URL, `aria-sort` none→ascending→descending, sort select sync,
  filter survival, cursor reset, `Column sort` preset fallback.
- Server-driven only: no client-side `.sort()` on loaded rows (grep verified).
- `docs/sdlc/22-codebase-status-review.md`, `docs/sdlc/plan-state.md` — count/status rows.

## Verification results (2026-12-28, `integrate/T12` `e32bd45`)

| Check | Result | Command | Evidence |
|---|---|---|---|
| Backend full suite | PASS | `cd backend; python -m pytest tests -q --tb=short` | `650 passed, 4 skipped, 9 warnings in 947.19s`, exit 0 |
| Backend T12 tests | PASS | `python -m pytest tests/test_t12_centre_sorts.py -q` | `2 passed in 3.54s` |
| Dashboard typecheck | PASS | `cd dashboard; npm run typecheck` | exit 0 |
| Dashboard lint | PASS | `cd dashboard; npm run lint` | exit 0 |
| Dashboard unit tests | PASS | `cd dashboard; npm run test` | `Test Files 117 passed (117)`, `Tests 889 passed (889)` |
| Dashboard production build | PASS | `cd dashboard; npm run build` | exit 0 (after `npm ci` — a node_modules junction broke webpack resolution; environment artifact, not code) |
| OpenAPI contract strict | PASS | `python scripts/check_openapi_contract.py --strict` | 144 paths, 175 operations, 231 schemas; 0 breaking/additive, 0 warnings |
| API contract registry | PASS | `python scripts/check_api_contract_registry.py` | 12 services (12 frozen), 168 implemented, 3 platform, 4 legacy, 175 total |
| Route authorization matrix | PASS | `python scripts/check_route_authorization_matrix.py` | 176 routes classified; no service-context auth bypass patterns |
| Table ownership | PASS | `python scripts/check_table_ownership.py` | 52 tables, 52 owned, 0 unowned |
| Contract parity | PASS | `python scripts/check_contract_parity.py` | Contract parity OK |
| Generated service OpenAPI | PASS | `python scripts/generate_service_openapi.py --check` | 12 files current |
| Doc counts | PASS | `python scripts/update_doc_counts.py --check` | documentation counts match the tree |
| Architecture boundaries strict | PASS | `python scripts/check_architecture_boundaries.py --strict-modules` | Backend/Android/Dashboard 0 new violations; 159 dashboard baseline exceptions |
| PII scan | PASS | `python scripts/check_pii.py --all` | 1653 candidate files, 0 findings |
| Alembic heads (T12 branch) | PASS | inspection of `backend/migrations/versions/` | single head `0050`, linear chain `0001→0050`; `0048` follows `0047`; T12 adds no migration; `0051_service_catalogue.py` is untracked T13 WIP, not on this branch |
| Compose GST pass-through (T1) | PASS | `docker compose --env-file … -f docker-compose.dev.yml config` with env unset, then `COMPANY_STATE_CODE=27 COMPANY_GSTIN=TESTONLYGSTIN01` | unset: `COMPANY_GSTIN: ""`, `COMPANY_STATE_CODE: ""`; set: values pass through; exit 0 both runs |
| Helm render + lint (T1) | PASS | `helm template anita-platform deploy/helm/anita-platform` defaults and `--set-string` overrides; `helm lint` | defaults `COMPANY_STATE_CODE: ""` / `COMPANY_GSTIN: ""`; overrides render `27` / `TESTONLYGSTIN01`; lint `1 chart(s) linted, 0 failed` (Helm v4.3.3 from `Temp\helm-tool`) |
| PostgreSQL migration round-trip | PASS | disposable `postgres:16-alpine` on `127.0.0.1:55439`; `alembic upgrade 0047` → `0048` → insert synthetic row → `downgrade 0047` → `upgrade head` | at 0048: table + columns (`state_code char(2) NOT NULL`, PK, FK `updated_by→users.id ON DELETE SET NULL`) correct; synthetic row count 1; downgrade dropped table, version `0047`; re-upgrade to `0050` recreated table (count 0). Disposable container removed after run |
| Playwright T12 spec | PASS | `npx playwright test tests/e2e/qa-centres-shell.spec.ts -g "T12"` | `1 passed (16.3s)` — `[T12/WEB-02] centre directory headers are uppercase sort buttons driven by the URL` |
| Playwright full suite | PASS | `cd dashboard; npm run test:e2e` | `44 passed (4.0m)`, exit 0, 0 skipped. (First run showed 18 skipped because the fresh worktree lacked gitignored `deploy/local/.env` for `system_admin` bootstrap; after copying the env file — gitignored, never committed — all 44 ran and passed) |
| Server-side refusal (T12 analogue) | PASS | `curl http://127.0.0.1:18010/v1/centres?sort=name_asc` with no credentials and with `X-Service-Key: wrong-key` | HTTP 401 `UNAUTHORIZED` both times — authentication is enforced before sort handling; invalid sort → 422 (unit-tested) |
| Android build/tests | PASS (regression) | `cd android; .\gradlew.bat testDebugUnitTest assembleDebug` | `BUILD SUCCESSFUL in 5m 56s`; 15 result XMLs, 77 tests, 0 failures/errors/skipped; `app-debug.apk` produced. T12 changes no Android file — run as regression only |
| Android emulator GST issue flows | NOT RUN | — | Those flows belong to T3/T6 (tax profile/quotation issue) and were already verified on `integrate/t3`; T12 touches no commercial or Android code, so no GST/issue flow applies to this task |

Environment observed: Windows 11; Python 3.14.7 venv; Node 24; Docker 29.7.2 (dev stack
rebuilt from the T12 worktree: `anita-dev-backend-1`, `anita-dev-dashboard-1` healthy,
Alembic `0050`); Playwright 1.64.1 Chromium; Helm v4.3.3 in `Temp\helm-tool`.

## Constraint checks (work order "Do not")

- Not browser-only sorting: grep shows no `.sort(` on loaded rows in the centres page or
  DataTable; all sorting is server-side via the `sort` URL parameter.
- Headings not changed to capitals in code: header labels stay mixed case in the DOM;
  uppercase is applied by `text-transform: uppercase` in `globals.css`.
- Existing `sort` values (`newest`, `oldest`, `name_asc`, `name_desc`, `updated`) kept in the
  allow-list; `updated_desc` deliberately not added (select offers `updated` only).
- No test deleted, skipped or weakened; no assertion changed.

## Still pending

- **Agent can do:** none — everything above is complete on `integrate/T12`.
- **Needs a person:**
  1. Reply **APPROVE MERGE** to merge `integrate/T12` into `manual-qa-fix`, after which the
     Phase-2a checks are rerun on the merge commit and its hash is recorded here.
  2. Person UAT with the runbook case `RT-DASH-CEN-10` (`docs/runbooks/runbook-dashboard-centres.md`)
     and `T12-sortable-grids-UAT-checklist.md`.
- **Out of scope:** BACKLOG-01; converting other lists to `DataTable` (work order: "one list
  per later session" — centres only for T12).
