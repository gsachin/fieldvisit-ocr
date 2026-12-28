# T13 — Service Master and picker (AND-03): status

## T13 status snapshot

- **Task:** T13 — Service Master and picker (AND-03); decisions D1, D2 answered 2026-12-28
  (see `blocked-decisions-brief.md` and the Decisions table in `anita-bugfix.md`).
- **Work order:** `anita-bugfix.md` — "### T13. Service Master and picker (AND-03)".
- **Implementation commit:** `38ddd88` on branch `fix/t13`, parent `7b98728` (= `manual-qa-fix`
  at the time). **Commit-subject note:** the subject reads `T12 completed` but the content is
  entirely T13 (verified: service catalogue migration/backend/dashboard/Android/contracts);
  T12's own code is `e32bd45` on `fix/t12`. The mislabel is recorded here rather than
  rewritten (no history rewrite on shared branches).
- **Alembic:** adds `0051_service_catalogue.py` after `0050_centre_code_counters.py`
  (single head `0051` on the merged branch).
- **Merge state:** merged into `manual-qa-fix` on 2026-12-28 after approval:
  T12 fast-forwarded first (`7b98728` → `e9e3224`), then `fix/t13` merged as **`fde4103`**
  (doc-count conflicts in `docs/sdlc/plan-state.md` and `22-codebase-status-review.md`
  resolved mechanically by regenerating counts: backend 662, OpenAPI 146/178/234).
- **Verification fixes on `manual-qa-fix`:**
  - `ef311a9` — recorded T13's six `admin/services` boundary edges in
    `architecture/boundaries.json` (same shape as the baselined `admin/config`,
    `admin/models`, `admin/service-types` pages and their sibling form components).
  - `ce2f75b` — bumped the snapshot operation count lock in
    `scripts/tests/test_api_contract_registry.py` from 163 to 178 (the lock was last bumped
    by `9bb5b8e`; every handoff task since added snapshot operations without running
    `scripts/tests`, so the stale lock went unnoticed. The real partition assertions —
    exact set equality and no duplicate assignment — pass unchanged).
- **T13 status:** see "Status" at the end.

## What T13 changed

- **Data:** new table `service_catalogue` (`0051`): `code` unique, `name`, `description`,
  `sac_code`, `standard_charge_paise` (integer, ≥ 0), `gst_rate_bp` (0–10000), `active`.
  Deliberately separate from `service_types` (ticket-purpose labels with no commercial
  fields). Registered in `architecture/table_ownership.json` (COM service; 53 tables owned).
- **Backend API:**
  - `GET /v1/service-catalogue?q=` — signed-in callers; active services only; at most 20
    rows; charge/GST masked for field users (`PRICE_ROLES`), full values for master-data/
    system admins.
  - `POST /v1/service-catalogue`, `PATCH /v1/service-catalogue/{id}` — master-data/system
    admin (or service), audited, idempotent create; codes normalised and unique.
  - Quotation lines accept `service_id`; on create **and** update the server snapshots
    description, SAC/HSN, standard charge and GST rate from the catalogue and ignores every
    client-supplied price field (D1: the server prices). Free-text lines without `service_id`
    remain valid for field users (scope C).
- **Dashboard:** `/admin/services` catalogue admin (list + create + edit forms), nav entry
  and `domain/access.ts` role entries for master-data/system admins; server actions repeat
  the role gate; `lib/service-catalogue-admin.ts` holds payload/validation helpers.
- **Android:** service search API call (`FieldApi`/`FieldRepository`), `ServiceModels.kt`
  DTOs, service picker in the quotation form (`CommercialForms`/`QuotationFormScreen`/
  `CommercialViewModel`) with **no price inputs** — quantity only; server sets rate and tax.
- **Contracts:** `docs/openapi.json` +2 paths / +3 operations (146/178/234), `mst.yaml`
  regenerated, API contract registry (+3 operations, 178 total), route authorisation matrix
  (179 routes), table ownership — all updated in the implementation commit per contract
  protocol.
- **Tests:** `backend/tests/test_t13_service_catalogue.py` (473 lines) covers admin CRUD +
  audit, 403 role gates, price masking, ≤20 active-row search, master-data-only full list,
  the T13 "Done when" acceptance (`test_field_user_cannot_set_price_on_a_service_line`:
  hostile `rate_paise`/`discount_paise`/`gst_rate_bp`/`hsn_sac`/`description` overwritten by
  catalogue values on POST and PATCH, totals recomputed at 18% GST), active-service
  requirement, and free-text line validity; Android `CommercialFormsTest` additions;
  dashboard unit tests for access/nav/forms.

## Verification results (2026-12-28, `manual-qa-fix` after `fde4103`)

| Check | Result | Command | Evidence |
|---|---|---|---|
| Backend full suite | PASS | `cd backend; .venv/Scripts/python -m pytest tests -q --tb=short` | `658 passed, 4 skipped, 26 warnings in 942.52s`, exit 0 (662 total = doc counts) |
| Scripts suite | PASS (after `ce2f75b`) | `backend/.venv/Scripts/python -m pytest scripts/tests -q` | `170 passed in 95.18s`; before the lock bump: 1 failed / 169 passed (`assert len(operations) == 163` vs actual 178) |
| Dashboard typecheck | PASS | `cd dashboard; npm run typecheck` | exit 0 |
| Dashboard lint | PASS | `cd dashboard; npm run lint` | exit 0 (`--max-warnings=0`) |
| Dashboard unit tests | PASS | `cd dashboard; npm run test` | `Test Files 117 passed (117)`, `Tests 891 passed (891)` |
| Dashboard production build | PASS | `docker compose … up -d --build` (image build runs `next build`) | Next.js build compiled; `/admin/services` route present in route table |
| OpenAPI contract strict | PASS | `backend/.venv/Scripts/python scripts/check_openapi_contract.py --strict` | 146 paths, 178 operations, 234 schemas; 0 breaking/additive, 0 warnings |
| API contract registry | PASS | `backend/.venv/Scripts/python scripts/check_api_contract_registry.py` | 12 services (12 frozen), 171 implemented, 3 platform, 4 legacy, 178 total |
| Route authorization matrix | PASS | `backend/.venv/Scripts/python scripts/check_route_authorization_matrix.py` | 179 routes classified; no service-context auth bypass patterns |
| Table ownership | PASS | `backend/.venv/Scripts/python scripts/check_table_ownership.py` | 53 tables, 53 owned, 0 unowned |
| Contract parity | PASS | `backend/.venv/Scripts/python scripts/check_contract_parity.py` | Contract parity OK |
| Generated service OpenAPI | PASS | `backend/.venv/Scripts/python scripts/generate_service_openapi.py --check` | 12 files current |
| Doc counts | PASS | `backend/.venv/Scripts/python scripts/update_doc_counts.py --check` | backend_tests 662, script_tests 170, openapi 146/178/234 |
| Architecture boundaries strict | PASS (after `ef311a9`) | `backend/.venv/Scripts/python scripts/check_architecture_boundaries.py --strict-modules` | Backend 0 new / 25 baseline; Android 0 new; Dashboard 0 new / 165 baseline (6 T13 edges recorded); before the fix: 6 new `admin/services` violations |
| PII scan | PASS | `backend/.venv/Scripts/python scripts/check_pii.py --all` | 1662 candidate files, 0 findings |
| Android build/tests | PASS | `cd android; .\gradlew.bat testDebugUnitTest assembleDebug` | `BUILD SUCCESSFUL in 4m 2s`; 15 result XMLs, **81 tests, 0 failures/errors** |
| Dev stack rebuild (merged tree) | PASS | `cd deploy/local; docker compose --env-file .env -f docker-compose.dev.yml up -d --build backend dashboard` | images rebuilt; containers healthy; `alembic current` → `0051 (head)` (single head) |
| Playwright full suite | PASS (2nd run) | `cd dashboard; npm run test:e2e` | `44 passed (3.1m)`, exit 0. 1st run: 40 passed / 3 failed / 1 did not run (see fixes 3–4 below); all three causes addressed, 2nd run fully green |

Environment observed: Windows 11; backend venv Python 3.14.7; Node 24; Docker Desktop
(`%LOCALAPPDATA%\Programs\DockerDesktop`) with the `anita-dev` stack rebuilt from the merged
checkout; Playwright Chromium.

## Fixes made during verification

1. `ef311a9` — `architecture/boundaries.json`: recorded the six T13 dashboard edges
   (`admin/services` actions/page → `infrastructure/api|auth`; `ServiceCatalogue*Form`
   components → `admin/services/actions`). No test, rule or baseline count was weakened —
   the entries match the exact shape already baselined for every sibling admin page.
   Re-run: boundaries check PASSED (0 new, 165 baseline).
2. `ce2f75b` — `scripts/tests/test_api_contract_registry.py`: count lock 163 → 178. The
   partition assertions (exact set equality, no duplicate assignment) were not changed and
   pass; `check_api_contract_registry.py` validates the same invariant independently.
   Re-run: scripts suite 170 passed.
3. `9324c7d` — `dashboard/tests/e2e/qa-centres-shell.spec.ts`: added `/admin/services` to
   the expected nav links for `system_admin` and `master_data_admin` in the `[MDA-325] each
   role lands on its home` spec (exact-list assertion). T13 intentionally added the nav
   entry (the unit tests `NavLinks.test.ts` and `access.test.ts` were updated the same
   way in the implementation commit); the e2e spec was never re-run against the new nav
   because T13 had no e2e environment. This aligns the expectation with approved
   behaviour — no assertion was removed or relaxed. Re-run: test passed (24.2s).
4. Environment (no code change): the dev database contained one leftover
   `company_tax_profile` row (`state_code 27`) from an earlier session's run of
   `qa-company-tax-profile.spec.ts` — that spec is `mode: "serial"` and test 2 saves the
   profile without cleanup, while test 1 requires no profile row (its own message:
   "E2E requires a clean local dev database with no company tax profile row"). The row
   was deleted from the disposable local dev database (`DELETE FROM company_tax_profile`,
   1 row → 0); both tax-profile tests then passed. **Pre-existing spec-design quirk
   observed, not fixed here (out of T13 scope):** after any run where that test 2 passes,
   the DB is dirty again and the next full e2e run needs the same cleanup.
5. The `[MDA-325] shell fits 390/768/1024/1440` test failed its first run with a 90 s
   timeout inside an axe `page.evaluate` (the test loops 7 roles × 4 widths + 14 axe
   scans in one 90 s budget) while the scripts suite was running concurrently on the
   same machine. Re-run on an idle machine: passed (1.0 m). No timeout, coverage or
   assertion was changed.

No application code was changed during verification; no test was deleted, skipped or
weakened.

## Still pending

- **Agent can do:** none — all verification rows above are complete, including the
  Playwright suite (44/44 on the 2nd run after fixes 3–5).
- **Needs a person:**
  1. Enter the real service data (code/name/SAC/charge/GST) — the work order explicitly
     states "A person enters the service data"; no rates were invented.
  2. UAT: pick a service on Android, confirm the server prices the line and the quotation
     issues with the expected GST; confirm the `/admin/services` admin screen for
     master-data/system admins and refusal for other roles.
- **Out of scope:** BACKLOG-01; web quotation preparation and the lifecycle changes (T14);
  stock deduction on issue (T15).

## Status

**T13: agent-side verification complete on `manual-qa-fix` (`fde4103` + `ef311a9` +
`ce2f75b`); person steps above outstanding — NOT CLOSED until service data is entered and
UAT is confirmed.**
