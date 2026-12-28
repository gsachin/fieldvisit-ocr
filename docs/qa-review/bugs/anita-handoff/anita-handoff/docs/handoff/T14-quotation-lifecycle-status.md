# T14 — Quotation lifecycle and web preparation (WEB-03): status

## T14 status snapshot

- **Task:** T14 — Quotation lifecycle and web preparation (WEB-03); decisions D1, D3, D4, D6,
  D7 recorded 2026-12-28 (see `blocked-decisions-brief.md` and the Decisions table in
  `anita-bugfix.md`).
- **Work order:** `anita-bugfix.md` — "### T14. Quotation lifecycle and web preparation
  (WEB-03)".
- **Design note (approved/signed):** `T14-quotation-lifecycle-design.md` — Q1=A, Q2=rewrite,
  Q3=keep `issue` name, Q4=reuse `require_inventory`, Q5=rule admin → `system_admin`,
  Q6=release/reverse gate → `inventory_user`+`system_admin`, Q7=mandatory reject remarks;
  checklist and signature block completed (PR 5 commit).
- **Branch:** `fix/t14` (cut from `manual-qa-fix` @ `0e1742e`); not merged.
- **Commits on `fix/t14`:**
  - `b05fdd4` — design note for approval (source of truth).
  - `f8e8848` — **subject reads `T12` but the content is the T14 backend core**
    (accounts role seed: `RoleCode.ACCOUNTS`, `Role.seed_rows`, OpenAPI role note,
    `PREPARER_ROLES`/`PARTS_RELEASE_ROLES`/gates in `deps.py`, migration
    `0052_quotation_lifecycle_t14.py`, model columns/constraint, service state machine
    submit/verify/send-for-acceptance/no-auto-issue, schemas, PDF contingency/grand total,
    partial test updates, approved design-note header, throwaway `backend/_t14_inspect.py`).
    Mislabel recorded here rather than rewritten (same pattern recorded for T13).
  - `1e976c1` — **PR 1** backend lifecycle + contracts/tests (completion): contingency
    guard tightened (field users cannot set or clear), migration 0052 downgrade aligned with
    documented configuration rule behaviour + duplicate-number guard extracted, new
    `backend/tests/test_t14_quotation_lifecycle.py` (14 tests), §14 test updates + consequence
    updates, OpenAPI snapshot (148 paths/180 operations/237 schemas), API contract registry
    (+ COM operations, sha/counts), 12 service contracts regenerated, route authorization
    matrix (181 routes), doc counts + operation-count lock (178 → 180), throwaway script
    removed.
  - `1482308` — **PR 2** dashboard lifecycle + web preparation (accounts/commercial roles,
    submit/verify-return/issue-to-customer actions, draft create/edit form, contingency,
    stock snapshot, revision history, register status filters/contingency, approvals gate,
    finance-export BFF gate, nav/home, tests, boundary baseline edges).
  - `690363b` — **PR 3** Android labels/states, removal of field issue and PO-approval
    actions, mandatory customer reject reason, acceptance label.
  - `1159d88` — **PR 4** runbook update (commercial lifecycle/errors/rollback); stale model
    docstring was already corrected in `f8e8848`.
  - PR 5 commit — this status document + completed approval checklist/signature in the
    design note.
- **Alembic:** migration `0052_quotation_lifecycle_t14.py` after `0051_service_catalogue.py`
  (single head `0052`).

## What T14 changed

### State machine and gates

`draft` → submit (`POST /v1/quotations/{id}/issue`, reporting_manager/system_admin + ticket
update scope) → `pending_approval` → Accounts decision (`accounts` role or active delegate;
self-approval blocked) → `commercial_approved` → inventory stock verification
(`POST /v1/quotations/{id}/verify-stock`, `require_inventory`; approve → `inventory_verified`,
return with mandatory reason → `draft`) → send-for-acceptance
(`POST /v1/quotations/{id}/send-for-acceptance`, reporting_manager/system_admin + ticket
update scope; allocates number for a first revision, stamps `issued_at`, emits
`quotation.issued`, generates PDF) → `issued` → `accepted` / `rejected` (mandatory customer
remarks server-side) / `expired` (existing lazy expiry on issued|accepted). Amend remains
issued/expired → new draft row with `version+1`, `parent_quotation_id`, inherited `number`
and copied `contingency_paise`.

- **No auto-issue:** the old no-rule → issued branch is deleted. No matching active
  quotation rule (or a deactivated rule set) yields `422 APPROVAL_NOT_CONFIGURED`; stale
  pending decisions are only cancelled after a matching rule is confirmed and the request
  rolls back cleanly on refusal.
- **Roles/configuration:** `accounts` role seeded at runtime (label "Accounts user",
  OpenAPI role note updated); approval-rule admin = `system_admin` (Q5); parts
  release/reverse gate = `inventory_user` + `system_admin` (Q6); finance export/outbox
  readers include `accounts`; quotation-scope rules validate `approver_role == accounts` on
  create and update; create/edit drafts remain scope-gated and contingency is
  preparer-only (non-preparer non-zero refused on create; any explicit change refused on
  update so field users cannot clear it).
- **Inventory verification:** point-in-time snapshot per material line (requested /
  available / shortage, location, verifier, timestamp), service-only quotations record
  zero material lines and pass, return requires a reason; audited as
  `quotation.stock_verified` with the decision + snapshot; no hold, reservation or
  inventory-ledger row is written.
- **Numbering/revisions:** uniqueness moved from `quotations.number` to
  `(number, version)`; first revisions allocate from `QuotationNumberCounter` only at
  send-for-acceptance, later revisions inherit the number and never touch the counter;
  migration aborts loudly if duplicate numbers exist at upgrade (guard tested).
- **Contingency (D6):** `contingency_paise` is outside the GST base; GST is computed from
  lines only; grand total = `total_paise + contingency_paise`; shown separately on
  quotation detail, approvals review, register rows and the PDF template (v2, contingency
  line + grand total + amount words of grand total).
- **In-flight rows:** no status/number/total backfill. Existing `pending_approval` batches
  keep snapshotted approver roles and complete into `commercial_approved`; `issued`,
  `accepted`, `rejected`, `expired` keep status/number/totals.
- **Migration 0052:** adds `contingency_paise` (NOT NULL default 0) and
  `stock_verification` (JSON/JSONB, nullable), swaps the unique constraint, rewrites active
  quotation rules to `accounts`, and seeds a default active accounts rule only when no
  active quotation rule exists. Downgrade restores the old unique constraint (only when no
  revision shares a number — documented limitation) and leaves rule configuration
  untouched (consistent with the migration docstring).
- **Field-user pricing scope:** per the recorded decision ("Keep T13 scope C"), PR 1
  enforces only the new contingency restriction for field users; free-text/material
  client-side rates remain valid. The full D1 "server prices everything" lock for
  material/free-text lines remains a follow-up (out of T14 PR 1 scope).

### API / contract delta

- New: `POST /v1/quotations/{id}/verify-stock` (require_inventory),
  `POST /v1/quotations/{id}/send-for-acceptance` (reporting_manager/system_admin).
- Narrowed: `POST /v1/quotations/{id}/issue` is submit-for-approval only (Q3).
- `QuotationOut` adds `contingency_paise` and typed `stock_verification`; register items
  add `contingency_paise`; `QuotationStatusRequest.reason` is required (reject route);
  register status filters accept `commercial_approved` and `inventory_verified`; role
  gates for approval-rules, finance readers, releases/reverse changed as above.
- `docs/openapi.json` 146 → 148 paths, 178 → 180 operations, 234 → 237 schemas; registry
  sha updated and COM operations +2; all 12 service contracts regenerated; route
  authorization matrix 179 → 181 routes; doc counts 676 backend / 170 scripts.

### Surfaces

- **Dashboard (PR 2):** `ACCOUNTS_ROLES`/`COMMERCIAL_ROLES`; master_data_admin removed
  from commercial pages/finance export; commercial pages, approvals decide action and
  finance-export BFF route use `COMMERCIAL_ROLES`; accounts nav links (Commercial register,
  Commercial approvals) and role home `/commercial/approvals`; new
  `/commercial/quotations/new` page + `QuotationForm` and create/update draft actions;
  detail lifecycle actions submit / verify-approve / verify-return / issue-to-customer /
  accept / reject (reason required) / amend / PDF / send, Accounts inbox entry point for
  accounts; contingency edit + totals + stock verification panel + revision history;
  register two new status filters + contingency/grand total + New quotation link;
  approvals review shows contingency/grand total. Note: `/commercial*` page gate is the
  approved commercial union; the verify-stock action gate mirrors backend
  `require_inventory`, so in the dashboard UI it is available to `system_admin` (member of
  both sets) while `inventory_user` can call the backend endpoint directly.
- **Android (PR 3):** `commercial_approved`/`inventory_verified` labels/tones; mobile
  issue action and issue/PO-approve API wrappers removed (D1); PO approval UI replaced
  with web-office guidance; customer reject reason required in UI + ViewModel; acceptance
  label "Field visitor recorded customer acceptance".
- **Docs (PR 4):** `docs/runbooks/commercial.md` updated; model docstring already fixed.

## Existing tests deliberately updated (approved §14 + consequences)

No test was deleted, skipped, weakened or loosened. Each update follows an approved
decision in `T14-quotation-lifecycle-design.md`:

| Test file | Update |
|---|---|
| `test_commercial_slice_c.py` | §14: chain completion lands in `commercial_approved`; quotation rules target `accounts`; submit as preparer; unmatched/threshold-miss rule → 422 `APPROVAL_NOT_CONFIGURED`; outbox event checked at send-for-acceptance; multi-step/stale-batch cases use accounts decisions; delegation test for accounts. |
| `test_approval_inbox.py` | §14: quotation rules target accounts; inbox/sequence assertions run as accounts; reporting_manager and admin no longer see quotation steps; delegation test uses accounts; own-document test uses an accounts+field_visitor creator; final status `commercial_approved`. |
| `test_commercial_slice_b.py` | §14: PDF at issue → PDF at send-for-acceptance; issued via full chain; template version v2; register pagination second quote issued via full chain. |
| `test_commercial_quotations.py` | §14 (in `f8e8848`): issue calls replaced with full chain; amend inherits parent number. |
| `test_company_tax_profile.py` | Consequence: seller-not-configured check submitted as preparer (role gate precedes seller check); issued via full chain after profile save. |
| `test_event_contract_payloads.py` | Consequence: `quotation.issued` emitted by send-for-acceptance (full chain); unused helper import removed. |
| `test_g12_commercial.py` | Consequence: register search/summary quotes issued via full chain. |
| `test_g12_commercial_p1.py` | §14: issue→approve→issued → verify + send-for-acceptance; approval rejection rules target accounts; MDA approver read preserved by simulating a pre-T14 in-flight snapshot chain (§9) and asserting final `commercial_approved`, then completing verify+send before PO capture. |
| `test_mw02_billable_release_gate.py` | Consequence: `_accepted_quote_with_po` issues via full chain. |
| Dashboard `commercial/quotations/[id]/actions.test.ts`, `approvals/actions.test.ts`, `CommercialDetailPage.test.ts`, `CommercialRegisterPage.test.ts`, `CommercialApprovalInboxPage.test.ts`, `CommercialFinanceExportPage.test.ts`, `CommercialWorkspaceForms.test.ts` | §14/§12: submit redirect `done=submitted`; new action tests + refused-user tests; labels "Submit for approval", "Field visitor recorded customer acceptance"; mocks updated to `COMMERCIAL_ROLES`/`INVENTORY_ROLES`; new tests for stock verification controls, snapshot, revision history, accounts entry, contingency/register options. |
| `dashboard/domain/access.test.ts`, `infrastructure/dashboard-guards.test.ts`, `components/NavLinks.test.ts` | §12: new commercial role mapping, nav entries and priority; master_data_admin commercial access removed; new page/action guard mappings. |
| `dashboard/tests/e2e/qa-centres-shell.spec.ts` | Nav expectations updated for commercial roles (not executed; see pending). |

## Verification results (2026-12-28, `fix/t14` tip before this status commit)

Environment: Windows 11; backend venv Python 3.14.7; Node/npm local; Android Gradle
wrapper; SQLite test DB (no PostgreSQL runtime); no authenticated browser/e2e stack.

| Check | Result | Command | Evidence |
|---|---|---|---|
| Backend full suite | PASS | `cd backend; ./.venv/Scripts/python -m pytest tests -q --tb=short` | `672 passed, 4 skipped, 28 warnings in 937.80s (0:15:37)`; 676 collected = doc counts. (A test-only amend-expired assertion added after collection started was verified separately: `test_send_for_acceptance_rechecks_expiry_and_lazy_expiry_stays` 1 passed in 2.33s.) |
| New T14 lifecycle tests | PASS | `pytest tests/test_t14_quotation_lifecycle.py -q` | `14 passed in 25.80s` (transition matrix, roles, self-approval, verify-stock snapshot/shortage/return/service-only/no side effects, contingency, numbering/revision/duplicate constraint, expiry/send recheck, in-flight snapshot, migration 0052 up/down/up + seed + duplicate guard, totals preserved) |
| Adapted commercial tests (backend) | PASS | pooled run | `58 passed in 76.46s` |
| Scripts suite | PASS | `./backend/.venv/Scripts/python -m pytest scripts/tests -q` | `170 passed in 20.56s` (operation-count lock bumped to 180) |
| OpenAPI contract strict | PASS | `scripts/check_openapi_contract.py --strict` | 148 paths, 180 operations, 237 schemas; 0 breaking/additive/warnings |
| API contract registry | PASS | `scripts/check_api_contract_registry.py` | 12 services (12 frozen), 173 implemented, 3 platform, 4 legacy, 180 total |
| Route authorization matrix | PASS | `scripts/check_route_authorization_matrix.py` | 181 routes classified (180 OpenAPI operations covered); no service-context bypass patterns |
| Contract parity | PASS | `scripts/check_contract_parity.py` | Contract parity OK |
| Generated service OpenAPI | PASS | `scripts/generate_service_openapi.py --check` | 12 files current |
| Table ownership | PASS | `scripts/check_table_ownership.py` | 53 tables, 53 owned, 0 unowned |
| Doc counts | PASS | `scripts/update_doc_counts.py --check` | backend_tests 676, script_tests 170, openapi 148/180/237 |
| Architecture boundaries strict | PASS (after recording 3 dashboard edges in PR 2) | `scripts/check_architecture_boundaries.py --strict-modules` | Backend 0 new / 25 baseline; Android 0 new; Dashboard 0 new / 168 baseline (3 T14 edges recorded in same shape as sibling pages/components) |
| PII scan | PASS | `scripts/check_pii.py --all` | 1667 candidate files, 0 findings |
| Migration 0052 round trip | PASS | scratch SQLite + `tests/test_t14_quotation_lifecycle.py` migration tests | upgrade 0051 → 0052 → downgrade 0051 → upgrade 0052 succeeded; duplicate-number guard raises `RuntimeError`; rule rewrite/seed asserted; in-flight rows preserved across upgrade |
| `alembic check` (scratch SQLite) | PASS for T14 scope | scratch DB upgraded to head | No `quotations` diffs; only pre-existing unrelated `stock_transfers` unique-constraint/index drift reported |
| Dashboard typecheck | PASS | `cd dashboard; npm run typecheck` | exit 0 |
| Dashboard lint | PASS | `npm run lint` | exit 0 (`--max-warnings=0`) |
| Dashboard unit tests | PASS | `npm run test` | 118 files, 902 tests passed (includes new QuotationForm/parser tests, T14 action/gate tests, detail/register/nav/access updates) |
| Dashboard production build | PASS | `npm run build` | compiled successfully (route table includes `/commercial/quotations/new`) |
| Android unit tests + debug build | PASS | `cd android; .\\gradlew.bat testDebugUnitTest assembleDebug` | `BUILD SUCCESSFUL`; 16 result XMLs, 83 tests, 0 failures/errors/skipped |
| Playwright e2e | NOT RUN | `npm run test:e2e` | No dev stack/authenticated browser session in this environment; `qa-centres-shell.spec.ts` nav expectations updated, `qa-company-tax-profile.spec.ts` still encodes the pre-T14 direct "Issue quotation" flow and needs updating when e2e is run |

## Still pending

- **Needs a person (post-deploy):**
  1. Assign the new `accounts` role to the right users (no existing user's roles change
     automatically; admin Users screen supports role assignment).
  2. Review/activate quotation approval rules if the seeded default rule is not desired
     (migration 0052 seeds one only when no active quotation rule exists; system_admin
     administers rules).
  3. UAT the live flow: draft (Android or web) → web submit → Accounts approve → inventory
     verify (or return) → issue to customer → customer acceptance/rejection with reason;
     confirm the PDF shows the contingency line and grand total.
- **Agent follow-ups / known limitations:**
  1. Playwright `qa-company-tax-profile.spec.ts` must be updated for the T14 chain
     (submit for approval, Accounts approval, stock verification, send-for-acceptance)
     and the full e2e suite re-run against the dev stack.
  2. PostgreSQL runtime verification of migration 0052 (SQLite verified) — `alembic check`
     on SQLite also shows pre-existing unrelated `stock_transfers` drift.
  3. Full D1 server-pricing lock for material/free-text lines (field users currently may
     still send client rates; only contingency is restricted in PR 1, per the recorded
     "keep T13 scope C" decision).
  4. Dashboard `/commercial*` pages use the approved commercial role union; `inventory_user`
     reaches verify-stock via the backend endpoint but not the commercial detail page;
     adding a dedicated inventory verification surface is not part of the approved §12
     constant.
- **Out of scope:** T15 stock deduction on material issue; approval-rules/delegations admin
  UI (RM-046 decision); contingency tax rate (explicitly deferred by D6).

## Status

**T14: agent-side implementation and verification complete on `fix/t14` (PR 1–PR 5
commits); not merged into `manual-qa-fix`; person steps above outstanding — NOT CLOSED
until the dev stack/e2e + UAT and role assignment are completed.**
