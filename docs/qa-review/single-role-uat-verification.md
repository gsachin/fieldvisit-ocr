# G07 Inventory — Single-Role UAT Verification Record (IU-011)

- **Review item:** IU-011 (workbook row 12, G07, P2, `g07-validate`), "Single-role UAT not proven".
- **Source criteria:** `docs/build-brds/delta/01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md` §3 role & permission matrix and §8 consolidated validation/UAT matrix (Access rows).
- **Recorded on:** 2026-12-24, branch `manual-qa-fix`, Batch 56.
- **Status:** **Partly fixed — automated single-role boundary evidence and CLI role-account fix recorded; live authenticated single-role UAT pending/blocked.**

> No live QA account roster, authenticated single-role browser session or manual UAT result is fabricated or claimed here. The live UAT rows remain **Pending** because no authorized sessions or approval to seed an isolated local stack were supplied, and passwords must not be sent in chat.

## 1. Live verification findings

- **Dashboard gate:** `dashboard/app/(app)/inventory/page.tsx` calls `requireRole(INVENTORY_ROLES)`. `requireRole`/`rolesAllow` pass when **any** session role matches (`session.roles.some`), so a dual-role session (`field_visitor` + `inventory_user`) passes `/inventory` because of `inventory_user` and cannot prove either single-role boundary (C2 confirmed).
- **Backend gates are endpoint-specific (as designed, C3):**
  - `require_actor` scoped reads permitted to field users with pricing/cost masked: `GET /v1/materials`, `GET /v1/materials/{id}`, `GET /v1/materials/by-barcode/{code}`, `GET /v1/materials/{id}/image`, `GET /v1/stock-locations`, `GET /v1/inventory/availability` (field callers kit-scoped).
  - `require_inventory` management/ledger routes: `GET /v1/inventory/transactions`, `/inventory/stock-summary`, `/inventory/balances`, `/inventory/holds`, `/inventory/pending-summary`, `/inventory/receipts`, `/inventory/transfers`, `/inventory/counts`, and material/location mutations (`POST/PATCH /v1/materials`, `POST/PATCH /v1/stock-locations`, etc.) deny field-only callers with 403 `FORBIDDEN`.
- **Root cause found in documented role seeding:** `identity.register` always grants `field_visitor`. `backend/app/cli.py create-user` appended requested `--role` values but left that default role attached, so the documented dev-seed command (`create-user --role inventory_user`, used by `dev_setup_seed.sh/.ps1` to seed “one account per role”) produced a dual-role `field_visitor + inventory_user` account. Fixed in Batch 56: `create-user` now sets the account's roles to **exactly** the requested `--role` list (removing implicit/extra links); repeated `--role` supports intentional multi-role accounts. `deploy/local/DEV_SETUP.md` now documents this exact-role seeding and how to resync an older dual-role dev account.

## 2. Automated verification recorded

Commands run 2026-12-24 from `backend/` (SQLite) and `dashboard/` unless noted.

| Check | Requirement | Automated evidence | Result |
|---|---|---|---|
| Exact single-role claims | Accounts must be exactly `inventory_user` or exactly `field_visitor`; dual-role documented separately. | `backend/tests/test_iu011_single_role_inventory_boundary.py::test_isolated_accounts_have_exact_role_claims`; `backend/tests/test_cli.py::test_create_user_sets_exact_requested_roles`. | Passed |
| `inventory_user`-only allowance | Inventory dashboard route + management/ledger/mutation endpoints allowed; price visible, cost hidden. | `dashboard/domain/access.test.ts` — "G07 single-role Inventory UAT boundary (IU-011)"; `backend/tests/test_iu011_single_role_inventory_boundary.py::test_inventory_user_only_can_use_inventory_management_endpoints`; `infrastructure/dashboard-guards.test.ts` (page/action gates use `INVENTORY_ROLES`). | Passed |
| `field_visitor`-only denial + scoped reads | Direct `/inventory` route/nav denied; materials/availability/stock-locations reads allowed with price/cost masked; ledger/summary/hold/receipt/transfer/count/mutation endpoints 403. | `dashboard/domain/access.test.ts` — same IU-011 test (direct `/inventory` and nested paths false, nav hidden); `backend/tests/test_iu011_single_role_inventory_boundary.py::test_field_visitor_only_has_scoped_reads_but_no_inventory_management`. | Passed |
| Dual-role non-discrimination | A dual-role pass is not proof of either single-role boundary. | `backend/tests/test_iu011_single_role_inventory_boundary.py::test_dual_role_account_passes_inventory_check_so_is_not_single_role_proof`; `domain/access.test.ts` asserts `rolesAllow(["field_visitor", "inventory_user"], INVENTORY_ROLES)` is true. | Passed |
| Existing role-isolation regression suites | Pricing matrix, commercial-field mutation denial, field ledger denial. | `backend/tests/test_mw05_pricing_visibility.py::test_material_pricing_matrix_across_roles_and_identity_modes`; `test_mw06_commercial_fields.py::test_non_inventory_roles_cannot_mutate_materials`; `test_inventory.py::test_field_user_cannot_read_the_inventory_ledger`; combined targeted run with new tests + `test_cli.py`: **17 passed**; full backend suite after Batch 56: **612 passed, 3 skipped** (491.41s, SQLite; 3 PostgreSQL tests skipped without `TEST_POSTGRES_DATABASE_URL`). | Passed |
| Dashboard baseline | Typecheck/lint/build/tests. | `npm run typecheck`, `npm run lint`, `npm run build`, `npm run test` results recorded in `remediation-progress.md` Batch 56 (same pre-existing unrelated `admin/models/actions.test.ts` failure). | Passed except known pre-existing failure |

No PostgreSQL/product-policy decision is required for this role-boundary check.

## 3. Pending live single-role UAT (not executed)

Run only with authorized single-role sessions or after explicit approval to run the documented `deploy/local/DEV_SETUP.md` setup/seed path on an isolated local stack (it migrates/seeds databases and creates accounts — do not run unapproved). Do not send passwords in chat.

### Step 1 — Verify exact role claims

| Identity | Expected `user.roles` from login / `/v1/users/{id}` | Actual recorded result | Status |
|---|---|---|---|
| Inventory-only account | exactly `["inventory_user"]` | — | **Pending** — no authorized session; reported QA account roster cannot be inspected (C1 blocked) |
| Field-only account | exactly `["field_visitor"]` | — | **Pending** — no authorized session |
| Dual-role account | explicitly contains both — excluded from single-role proof | — | **Pending** if used as negative control |

If a local dev account created before Batch 56 is dual-role, verify its roster and, on an isolated approved stack, rerun `python -m app.cli create-user --phone <phone> --name <name> --role <exact-role> --password <from .env>` (now exact) or reset the isolated stack; do not reuse a dual-role session as UAT proof.

### Step 2 — Authenticated dashboard direct-URL UAT

| Identity | Direct URL / action | Expected result | Status |
|---|---|---|---|
| `inventory_user`-only | Navigate directly to `/inventory`; check sidebar/nav | Inventory page loads; Inventory/Materials/Locations/Holds links visible | **Pending** — no authenticated browser session |
| `inventory_user`-only | Direct `/inventory/materials`, `/inventory/locations`, `/inventory/holds` | Allowed | **Pending** — no authenticated browser session |
| `field_visitor`-only | Navigate directly to `/inventory` and nested inventory management URLs | Redirected to `/no-access`; Inventory nav hidden; no master-data action controls | **Pending** — no authenticated browser session |
| Both (negative control) | Direct `/inventory` | Loads because of `inventory_user` role — confirms dual-role pass is non-discriminating, not evidence for either single-role case | **Pending** — optional negative control |

### Step 3 — Endpoint-specific API matrix with single-role sessions

| Identity | Endpoints | Expected | Status |
|---|---|---|---|
| `inventory_user`-only | `GET /v1/materials`, `/v1/materials/{id}`, `/v1/materials/by-barcode/{code}`, `/v1/stock-locations`, `/v1/inventory/availability`, `/v1/inventory/transactions`, `/v1/inventory/stock-summary`, `/v1/inventory/balances`, `/v1/inventory/holds`, `/v1/inventory/pending-summary`, `/v1/inventory/receipts`, `/v1/inventory/transfers`; `POST /v1/materials`; `PATCH /v1/materials/{id}` | 200/201/200; `price_visible=true`, `cost_visible=false` | **Pending live session** — automated SQLite matrix passed |
| `field_visitor`-only | `GET /v1/materials`, `/v1/materials/{id}`, `/v1/materials/by-barcode/{code}`, `/v1/stock-locations`, `/v1/inventory/availability` | 200; price/GST masked (`price_visible=false`, `unit_price_minor=null`), cost hidden; availability kit-scoped | **Pending live session** — automated SQLite matrix passed |
| `field_visitor`-only | `GET /v1/inventory/transactions`, `/inventory/stock-summary`, `/inventory/balances`, `/inventory/holds`, `/inventory/pending-summary`, `/inventory/receipts`, `/inventory/transfers`, `/inventory/counts`; `POST /v1/materials`; `PATCH /v1/materials/{id}` | 403 `FORBIDDEN` | **Pending live session** — automated SQLite matrix passed |

Record observer, date, environment/stack, exact login role arrays, URL/status results and evidence links before moving IU-011 from `Partly fixed` to `Fixed`.

## 4. Blockers to completing live UAT

1. No authorized accounts with exactly `inventory_user` and exactly `field_visitor` were supplied; `docs/qa-review/open-items.md` records this dependency and the seeded dual-role account observation.
2. Running `deploy/local/DEV_SETUP.md` setup/seed was not approved (it migrates/seeds databases and creates users); passwords must not be sent in chat.
3. No authenticated browser session/QA browser environment is available for direct-URL navigation evidence.


## 5. Re-verification - Batch 161 (2026-12-25)

Authenticated Playwright E2E was added/verified in `dashboard/tests/e2e/qa-inventory.spec.ts` against the rebuilt local Docker dev stack; **40/40 E2E tests passed** (`npm run test:e2e`, Chromium, ~2.7m), plus `npm run typecheck` and `npm run lint` pass. Real-browser evidence relevant to IU-011:

- Pure `field_visitor` account confirmed by sidebar role caption "Field visitor" (not dual-role): `/notifications` opens; `/inventory`, nested inventory routes, `/centres`, `/reports`, `/queue`, `/tickets` redirect to `/no-access?required=`.
- Field-visitor backend session: `GET /v1/materials` returns `price_visible=false`, `cost_visible=false`, `unit_price_minor=null`, `gst_rate_bp=null`; `/v1/stock-locations` and `/v1/inventory/availability` return 200; `/v1/inventory/transactions`, `/stock-summary`, `/balances`, `/holds`, `/pending-summary`, `/receipts`, `/transfers`, `/counts` return 403 `FORBIDDEN`.

Section 3 still applies for the `inventory_user`-only account: the live local inventory_user session is not proven to be exactly `["inventory_user"]` (dual-role seeded account; exact-role account resync requires explicit approval). Therefore live single-role `inventory_user` direct-URL/API UAT remains **Pending** and no manual UAT result is claimed. Tracked status remains `Partly fixed` (IU-011 Batch 161).
