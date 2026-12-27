# T3 — Company tax profile (AND-05): 100% completion plan

## T3 plan basis

- **Task:** T3 — Company tax profile (AND-05)
- **Branch:** `fix/t3`
- **Base:** `manual-qa-fix` at `cbc15f0`
- **T3 implementation commit:** `6d9c28c` — `fix(commercial): editable company tax profile and seller GST state (T3)`
- **Status document:** `T3-company-tax-profile-status.md` (commit `24c426f`)
- **Work order:** `anita-bugfix.md` — T3 and group G1
- **Plan date:** 27 December 2026
- **Goal:** close every open T3 item with reproducible evidence, integrate T1 + T3 without losing the “after T1” dependency, leave no required verification or operational setup unowned, and track pre-existing repository debt as separate cleanup workstreams so the final release gate can be fully green.
- **Execution notes (2026-12-28):** agent-side verification, cleanup workstreams (CLEAN-01/02/03 and the E2E nav-badge cleanup) and the final green gate on `manual-qa-fix` are recorded in `T3-company-tax-profile-status.md` §7–§8. T3 is DEFERRED pending person UAT with real finance values (all agent-side work is complete and pushed on `manual-qa-fix`).

This plan does not add or invent production GST data. Real GSTIN and state code values must be supplied by the business/finance owner in each environment. Test fixtures must be synthetic and must not be committed as literal PII-shaped values where the PII guardrail rejects them.

## 1. What is already implemented and evidenced

| Area | Current state | Evidence in status document |
|---|---|---|
| Database/model | Single-row `company_tax_profile` model and migration `0048` revising `0047`; fixed singleton UUID; upgrade creates table, downgrade drops it | §1; backend full suite |
| Admin API | `GET` and `PUT /v1/admin/tax-profile`; system-admin only; validation; audited upsert | §2; backend tests |
| Seller state | Profile → environment state → environment GSTIN state → existing `COMMERCIAL_SELLER_NOT_CONFIGURED` error; all `_seller_state_code` callers updated | §3; backend tests |
| Commercial behaviour | PDF seller identity profile-first with env fallback; draft GST recalculation on profile save; issued/accepted totals unchanged; draft “GST not calculated” notice | §3–4; backend and dashboard tests |
| Dashboard | Administration → Configuration tax profile panel/form; inline GSTIN/state mismatch; server action role gate; quotation detail notice; updated seller error copy | §4; 20 targeted tests |
| Contracts/metadata | OpenAPI snapshot, 12 service contracts, API registry, route authorization matrix, table ownership, boundary baseline | §2, §6; all contract checks passed |
| Tests already run | Backend `638 passed, 3 skipped`; dashboard typecheck/lint pass; targeted T3 tests 20 pass; full dashboard 868 pass / 2 known failures | §6 |

## 2. What is incomplete (gap analysis)

The T3 code-level “Done when” checks are covered by the current tests. T3 is not yet fully closed because the following evidence, integration, and separate cleanup gates remain.

| Gap ID | Gap | Type | Current evidence / reason | Required completion deliverable |
|---|---|---|---|---|
| T3-G01 | Playwright/E2E for the new tax-profile admin UI, inline mismatch, draft notice, and web issue flow not run | T3 verification | Status §C “NOT RUN” | New/updated Playwright spec or documented UAT evidence plus passing run against integrated stack |
| T3-G02 | Android build/tests and Android issue-error/tax verification not run | T3 verification | Status §C “NOT RUN”; code inspection shows backend detail propagates, but no execution evidence | Android unit/build run and manual/automated evidence that exact error and intra/inter-state issue work from Android |
| T3-G03 | Compose/Helm verification of GST env pass-through not run on a branch containing T1 | T3 integration dependency | `fix/t3` is cut from `cbc15f0` and does not include T1 commit `0997d78`; compose on `fix/t3` has no `COMPANY_STATE_CODE`/`COMPANY_GSTIN` pass-through | Integrated branch containing T1 + T3; `docker compose config` and Helm render checks showing empty defaults and shell-provided values |
| T3-G04 | Migration `0048` not exercised on PostgreSQL | T3 verification | Only backend test fixtures/SQLite paths run; status §C | PostgreSQL upgrade from `0047`→`0048`, singleton CRUD/audit, and downgrade `0048`→`0047` evidence |
| T3-G05 | Final all-checks-green release gate | T3 closure + separate cleanup dependency | Two known dashboard test failures, 7 PII findings, 2 architecture violations prevent a clean repo gate | Separate cleanup branches `CLEAN-01`–`CLEAN-03` completed, then full verification on integrated branch |
| T3-G06 | T3 not merged; task branches remain separate | T3 closure | `fix/t3` not merged into `manual-qa-fix`; T1/T2/T3 not integrated together | Review, merge order, integration verification, merge record, branch cleanup |
| T3-G07 | Deployment/operational setup and runbook not confirmed | T3 operational closure | Status §D says confirm runbook; no real business values supplied | Updated commercial/admin runbooks + administrator saves real profile or environment values are set; UAT issue from web and Android |
| T3-G08 | Status document not closed with final evidence | T3 documentation | Status document still describes pending items | Completed closure section with commands, results, dates, commit hashes, and environment/UAT evidence |
| CLEAN-01 | 7 pre-existing PII-scan findings in `test_mw11_audit_history.py` and `test_mw14_audit_viewer_export.py` | Separate cleanup task | Status §A; unrelated files | Separate branch/commit replacing literal GSTIN-shaped fixtures with synthetic runtime values; `check_pii.py --all` passes without weakening the scanner |
| CLEAN-02 | 2 pre-existing dashboard architecture boundary violations | Separate cleanup task | Status §B; files untouched by T3 | Separate branch/commit fixing `app/(app)/centres/[id]/actions.test.ts` and `components/LocationCreateForm.tsx` boundary violations; strict module check passes |
| CLEAN-03 | 2 known baseline dashboard test failures | Separate cleanup task | `EquipmentReviewPage.test.ts` and `admin/models/actions.test.ts` | Separate branch/commit making full `npm run test` pass without deleting/loosening assertions |
| BACKLOG-01 | Optional tax-profile audit-history UI, pagination/search, or other non-required follow-ups | Not required for T3 | Status §D marks optional; work order only requires audited API | Explicit product decision/backlog ticket; not a blocker for T3 closure |

### Important scope clarification

- **T3 closure** means T3 code + required verification + integration + operational handoff + updated status evidence.
- **CLEAN-01/02/03** are separate branch/commit tasks because they touch unrelated existing files. They are still included in this plan as release-gate dependencies so no red check is left unexplained or unresolved.
- **BACKLOG-01** is explicitly optional and must be accepted or rejected by the product owner; it is not part of “100% T3” unless the product owner changes scope.

## 3. Definition of 100% done for T3

T3 is 100% complete only when all of the following are true and recorded in the status document:

1. Every work-order requirement has an explicit pass/fail result with link to code/test/evidence.
2. All T3 acceptance cases pass: profile over environment; environment fallback; neither set; GSTIN/state mismatch; non-admin refused; CGST+SGST; IGST; draft recalculation; issued/accepted unchanged; “GST not calculated” notice.
3. Admin API/security checks pass: non-admin GET/PUT refused, system-admin allowed, audit entry written, OpenAPI/route matrix/table ownership current.
4. Web UI is exercised end-to-end: admin saves profile, invalid GSTIN/state rejected inline, draft notice disappears after recalculation, issue succeeds for intra-state and inter-state.
5. Android is built and exercised: exact seller error is displayed when neither profile nor env config exists; intra-state CGST+SGST and inter-state IGST issue paths are verified.
6. Integrated branch includes T1 + T3 (and T2 where applicable), and compose/Helm checks show empty GST defaults with shell/environment override.
7. PostgreSQL migration `0048` upgrade and downgrade are verified with no existing migration edited.
8. Operational runbook is updated and a named administrator/business owner has saved real company profile values or configured environment values in the target environment; no real values are committed.
9. Final verification is green on the integrated branch:
   - backend full tests
   - dashboard typecheck, lint, full unit tests
   - Playwright/E2E
   - Android build/tests
   - OpenAPI/API registry/route matrix/table ownership/contract parity/generated service contracts/doc counts
   - PII check
   - architecture boundary strict-module check
10. Merge to `manual-qa-fix` is complete in the agreed order, branch state is recorded, and `T3-company-tax-profile-status.md` is updated to **COMPLETE** with final command outputs and commit hashes.

## 4. Execution plan

### Phase 0 — Freeze and prepare integration (owner: backend/dashboard lead)

Actions:

1. Confirm no uncommitted changes on `fix/t3`; preserve implementation commit `6d9c28c` and status/plan document commits.
2. Record current branch heads:
   - `fix/t0`: `cbc15f0` (no changes)
   - `fix/t1`: `0997d78`
   - `fix/t2`: `d880f79`
   - `fix/t3`: T3 commits after `6d9c28c`
3. Create a temporary integration branch from `manual-qa-fix` (for example `qa/t3-integration`) and merge/cherry-pick T1, T2, T3 plus cleanup branches as they complete. Use task branches for fixes; do not mix unrelated fixes into `fix/t3`.
4. Confirm test credentials/environment for local stack and Android; do not commit secrets or real GST values.

Exit criteria:

- Integration branch contains T1 + T3 and builds/starts; branch heads and planned merge order documented.

### Phase 1 — Web E2E and dashboard verification (owner: dashboard engineer + QA)

Actions:

1. Add or run Playwright coverage for:
   - system admin opens `/admin/config`, edits Legal name/GSTIN/GST state/Address and saves; success confirmation shown and values persist on reload.
   - GSTIN whose first two digits differ from selected state is rejected inline; no API save occurs.
   - non-admin role cannot access/save the profile.
   - draft quotation detail shows “GST not calculated” when seller state is absent.
   - after saving a valid profile, an existing draft recalculates and the notice is gone; CGST+SGST for same-state and IGST for other-state are shown.
   - issue from the web quotation detail succeeds once profile/state is valid (or fails with exact seller message when neither profile nor env state exists).
2. Use synthetic runtime-assembled GSTIN/state test values; never commit real business GSTIN or literal values that trip `check_pii.py`.
3. Run targeted spec first, then full E2E suite:
   - `cd dashboard`
   - `npm run test:e2e -- tests/e2e/<new-or-existing-tax-profile-spec>`
   - `npm run test:e2e`
4. If the existing E2E harness cannot seed a quotation in the needed state, add the minimum helper/fixture using existing QA auth/API helpers; if that exceeds scope, stop and record a scope decision before changing app code.
5. Re-run `npm run typecheck`, `npm run lint`, and `npm run test`.

Exit criteria:

- Playwright results recorded (passed/failed count, command, date, build/commit).
- T3 dashboard tests remain passing; no new failures beyond documented pre-existing `CLEAN-03` until that cleanup lands.
- Screenshots/traces or test names retained in evidence if a failure occurs; no test skipped/loosened.

### Phase 2 — Android build and acceptance verification (owner: Android engineer + QA)

Actions:

1. Build and run Android tests on the integrated branch:
   - from `android/`: run the project Gradle build/test commands used by the repository baseline (for example `./gradlew testDebugUnitTest` or the existing baseline task).
   - Record the exact command and result; if the Android toolchain is unavailable, mark **NOT RUN** and block T3 completion until it is run on a machine with the toolchain.
2. Verify the Android commercial issue flow against a backend test environment:
   - neither profile nor env seller state: tapping Issue shows exactly “The office has not set the company GST state. Ask your administrator.” via the backend problem detail.
   - after admin saves profile: intra-state draft shows/issues with CGST+SGST; inter-state draft shows/issues with IGST.
   - verify no Android hardcoded old error string masks the backend detail; check `problemMessage` path and repository error mapping.
3. If verification reveals Android code/test changes are required, raise a scope note (Android files were not in the T3 work-order file list) before editing; if approved, implement on a dedicated commit/branch and include Android tests. If no code change is needed, record “verified by execution + code inspection; no Android source change”.
4. If a focused Android unit test can cover the error mapping without expanding scope, add it only after confirming the work-order file limit and record the decision.

Exit criteria:

- Android build/test command result recorded.
- Manual/automated evidence for exact error text and CGST+SGST/IGST issue from Android recorded.
- No untested claim; status doc states clearly what was executed vs inspected.

### Phase 3 — Compose/Helm integration with T1 (owner: platform/deployment engineer)

Actions:

1. Run on integration branch containing T1 `0997d78` and T3:
   - `cd deploy/local`
   - `docker compose config` (with shell/env values set for `COMPANY_STATE_CODE`/`COMPANY_GSTIN`, and again with both unset/empty)
   - confirm `backend.environment` includes both variables with empty defaults and shell-provided values when set.
2. Verify Helm render on T1 + T3:
   - render `deploy/helm/anita-platform` with default values and with overrides;
   - confirm `backend-configmap.yaml` / `values.yaml` carry the two variables with empty defaults and no invented real values.
3. Start local stack if Docker is available:
   - run backend migrations including `0048`;
   - exercise `GET/PUT /v1/admin/tax-profile` through the running stack and verify audit.
4. If Docker/Helm is unavailable in the environment, record **NOT RUN** with reason and do not mark T3 complete until the check is run in an environment where it is available, or the product owner explicitly accepts a documented manual verification alternative.

Exit criteria:

- Compose/Helm command outputs recorded; variables show empty defaults and proper pass-through.
- Running stack migration reaches `0048`; profile API works in the containerized environment.

### Phase 4 — PostgreSQL migration verification (owner: backend engineer / DBA)

Actions:

1. Start a disposable PostgreSQL database at revision `0047` (or restore a staging copy at `0047`).
2. Run upgrade to `0048`:
   - verify table `company_tax_profile` exists with columns/constraints matching model and migration (`id` UUID PK, `state_code CHAR(2) NOT NULL`, nullable `legal_name`/`gstin`/`address`/`updated_by`, `updated_at`, FK behavior).
3. Exercise:
   - insert/update via `PUT /v1/admin/tax-profile`, read via `GET`;
   - confirm only singleton row can be managed through service path;
   - verify audit row and quotation draft recalculation behavior against PostgreSQL;
   - verify decimal/money fields remain integer paise where applicable.
4. Run downgrade to `0047` on the disposable database:
   - verify `company_tax_profile` is dropped and no other table/data is damaged;
   - re-upgrade to `0048` and verify clean repeat.
5. Record migration revision before/after and command output. Never edit existing migrations.

Exit criteria:

- PostgreSQL upgrade/downgrade/re-upgrade results recorded.
- No schema drift or unexpected data destruction.

### Phase 5 — Separate cleanup workstreams (owners: assigned cleanup engineers)

Execute on separate branches from the appropriate base, one task per branch/commit. Do not fold these into `fix/t3`.

#### CLEAN-01 — PII guardrail cleanup

- Branch: `fix/cleanup-pii` (base: `manual-qa-fix` or integration base after T3 merge, as agreed).
- Files: `backend/tests/test_mw11_audit_history.py`, `backend/tests/test_mw14_audit_viewer_export.py`.
- Actions:
  - replace literal GSTIN-shaped test fixtures flagged at the line numbers recorded in the status document with runtime-assembled synthetic values (same pattern as `test_company_tax_profile.py`);
  - do not add an allowlist or weaken PII patterns;
  - run `backend/.venv/Scripts/python scripts/check_pii.py --all`;
  - run affected backend tests and backend full suite.
- Commit suggestion: `chore(tests): use synthetic GSTIN fixtures for PII guardrail`.
- Exit criteria: PII check exit 0, no real/synthetic PII-shaped literal findings, tests pass.

#### CLEAN-02 — Dashboard architecture boundary cleanup

- Branch: `fix/cleanup-dashboard-boundaries`.
- Files: `dashboard/app/(app)/centres/[id]/actions.test.ts`, `dashboard/components/LocationCreateForm.tsx`, and the matching baseline entries in `architecture/boundaries.json` after the code fix.
- Actions:
  - remove the test’s direct forbidden import of `infrastructure/api` by using an allowed test seam/boundary or extracting an allowed application-layer helper;
  - remove `LocationCreateForm`’s forbidden import from the app action module via an allowed component/domain boundary;
  - remove now-unnecessary baseline exceptions, then run `backend/.venv/Scripts/python scripts/check_architecture_boundaries.py --strict-modules`;
  - run dashboard typecheck, lint, and affected/full tests.
- Commit suggestion: `refactor(dashboard): restore strict module boundaries`.
- Exit criteria: strict boundary check exits 0 (or only documented baseline exceptions not owned by these files; target is zero known violations).

#### CLEAN-03 — Baseline dashboard test failures

- Branch: `fix/cleanup-dashboard-baseline-tests`.
- Files: `dashboard/components/EquipmentReviewPage.test.ts`, `dashboard/app/(app)/admin/models/actions.test.ts` (plus only the source files needed if implementation truly changed, with justification).
- Actions:
  - diagnose each failure against current live implementation expectations;
  - update stale expectations without deleting, skipping, or loosening assertions;
  - if a source defect is found, stop and report rather than just changing tests;
  - run targeted tests then `npm run test`.
- Commit suggestion: `test(dashboard): align baseline component/action tests`.
- Exit criteria: `npm run test` passes fully with no skipped/removed assertions.

### Phase 6 — Final integrated verification and merge (owner: release lead)

Prerequisites: Phases 1–5 complete on integration branch with all cleanup branches merged or explicitly accepted by product owner.

Run from repository root/integrated branch:

```powershell
# Backend
cd backend
.venv\Scripts\python -m pytest tests -q

# Dashboard
cd ..\dashboard
npm run typecheck
npm run lint
npm run test
npm run build
npm run test:e2e

# Repo contract/guardrail checks (from repository root)
cd ..
backend\.venv\Scripts\python scripts\check_openapi_contract.py --strict
backend\.venv\Scripts\python scripts\check_api_contract_registry.py
backend\.venv\Scripts\python scripts\check_route_authorization_matrix.py
backend\.venv\Scripts\python scripts\check_table_ownership.py
backend\.venv\Scripts\python scripts\check_contract_parity.py
backend\.venv\Scripts\python scripts\generate_service_openapi.py --check
backend\.venv\Scripts\python scripts\update_doc_counts.py --check
backend\.venv\Scripts\python scripts\check_architecture_boundaries.py --strict-modules
backend\.venv\Scripts\python scripts\check_pii.py --all
```

Also record:

- Android build/test command result from Phase 2.
- Docker Compose/Helm outputs from Phase 3.
- PostgreSQL migration evidence from Phase 4.
- Any environment-specific **NOT RUN** with owner, reason, and acceptance decision.

Merge actions:

1. Merge in order preserving task boundaries: T1 → T2 → T3 (or agreed integration order) into `manual-qa-fix`; T0 has no changes.
2. Confirm commits remain one task per branch/commit and no unrelated files are included.
3. Delete or retain branches per repository policy; record final `git log --oneline` and merge commit hashes.
4. Re-run a fast sanity smoke on `manual-qa-fix` after merge if merge changed integration state.

Exit criteria:

- All commands above pass (or approved documented exception for anything truly unavailable); no known unrelated failures remain.
- `manual-qa-fix` contains T1 + T2 + T3 + cleanup commits; final commit hashes recorded.
- No uncommitted changes and no untracked temporary artifacts.

### Phase 7 — Operational runbook and UAT (owner: product owner + operations/finance admin)

Actions:

1. Update existing runbooks:
   - `docs/runbooks/runbook-dashboard-admin.md` — where system admin edits Administration → Configuration → Company tax profile; validation rules; audit note; fallback order.
   - `docs/runbooks/runbook-dashboard-commercial.md` and/or `docs/runbooks/commercial.md` — seller state resolution, draft recalculation, “GST not calculated” meaning, issuing requirements, and error remediation.
   - `docs/runbooks/runbook-android-commercial.md` — exact user-facing seller-state error and what to ask administrator.
   - deployment docs already updated by T1; ensure they say values may be supplied via env fallback or saved profile, and must not be committed.
2. Business/finance owner supplies real company legal name, GSTIN, state code and address for the target environment; administrator saves them in the UI or sets environment variables. **Never commit those values.**
3. UAT on staging/target environment:
   - system admin saves profile; confirm audit entry.
   - draft with no seller state shows warning; after save, draft totals update.
   - same-state quotation shows CGST+SGST and issues from Android and web.
   - other-state quotation shows IGST and issues from Android and web.
   - non-admin cannot access/modify tax profile.
4. Record UAT users/roles, date, environment/build, quotation IDs (redact personal data), and results.

Exit criteria:

- Updated runbooks merged.
- Named owner confirms real values configured in target environment.
- UAT evidence attached/linked; no real GST data in git.

### Phase 8 — Close documentation and handoff (owner: T3 owner)

Actions:

1. Update `T3-company-tax-profile-status.md`:
   - add “Completion evidence” section with command outputs, dates, commit hashes, environment, and links to UAT/migration/E2E evidence;
   - mark each gap `T3-G01`–`T3-G08` and `CLEAN-01`–`CLEAN-03` as closed with reference;
   - record final decision for `BACKLOG-01`;
   - change top status from pending to **COMPLETE** (or explicitly list any accepted residual risk approved by product owner).
2. Update this plan document with actual completion notes or link to closure evidence; do not rewrite history of prior commits.
3. Commit documentation update with a clear docs commit message (for example `docs(t3): record T3 completion evidence`).
4. Hand off to product owner with final summary under the required headings if reporting back in the original task format.

Exit criteria:

- Status document contains no unowned pending item.
- Every item from §2 has one of: closed with evidence, product-owner-approved deferral, or explicit out-of-scope decision.

## 5. Requirement-to-evidence traceability checklist

Use this checklist during closure; fill in actual evidence references in the status document.

| Requirement / gap | Evidence required | Status |
|---|---|---|
| Single-row table + migration `0048` after `0047` | Migration file, model, table ownership check, PostgreSQL upgrade/downgrade output | Pending PG evidence (T3-G04) |
| `GET`/`PUT /v1/admin/tax-profile` system-admin only, audited | Backend tests, route matrix, OpenAPI, audit assertion, E2E admin/non-admin | Backend done; E2E pending (T3-G01) |
| Profile over environment | Backend CGST+SGST/IGST tests; Android/web issue evidence | Backend done; device/web E2E pending (T3-G01/G02) |
| Environment fallback | Backend test; compose/Helm env pass-through check | Backend done; deployment check pending (T3-G03) |
| Neither set → existing seller error | Backend exact detail test; Android and web display evidence | Backend/dashboard unit done; Android/web execution pending (T3-G01/G02) |
| GSTIN/state mismatch rejected inline | Backend 422 test; dashboard unit/action tests; Playwright inline check | Backend/unit done; E2E pending (T3-G01) |
| Non-admin refused | Backend 403 test; dashboard action/page tests; E2E role check | Backend/unit done; E2E pending (T3-G01) |
| CGST+SGST and IGST | Backend calculation tests; web + Android issue verification | Backend done; E2E/Android pending (T3-G01/G02) |
| Recalculate existing drafts; keep issued/accepted totals | Backend recalculation tests; E2E draft notice/recalculation; manual check | Backend done; E2E/pending (T3-G01) |
| “GST not calculated” on draft with no seller state | Dashboard component test; Playwright notice check | Component done; E2E pending (T3-G01) |
| Every `_seller_state_code` caller updated | Code search/review evidence; commercial tests | Done in implementation; include final diff review evidence |
| Contracts and metadata current | OpenAPI/registry/route matrix/ownership/contract parity/generated contracts/doc counts | Passed; re-run final (T3-G05) |
| No regression in backend/dashboard/Android | Full suite outputs + Android build/tests | Backend/full dashboard partial; Android NOT RUN; cleanup failures pending (T3-G02/G05/CLEAN-03) |
| Clean guardrails | `check_pii.py --all`, strict boundary check | Failing pre-existing; cleanup pending (CLEAN-01/02) |
| Deployment readiness | Compose config, Helm render, running stack migration/API check | Pending (T3-G03/G04) |
| Operational setup/UAT | Runbooks updated; real target values configured by owner; UAT evidence | Pending (T3-G07) |
| Merge and closure | Merged commits, branch heads, updated status/plan docs | Pending (T3-G06/G08) |

## 6. Risk register and controls

| Risk | Impact | Control / mitigation |
|---|---|---|
| Running `fix/t3` alone misses T1 env pass-through | Environment fallback may appear broken in Compose/Helm | Verify only on integrated T1+T3 branch; record merge order |
| Real GSTIN/state committed in tests/docs | PII/security violation | Use runtime-assembled synthetic fixtures; `check_pii` final gate; never commit real values |
| E2E tries to use real finance data | Data/PII leak | Seed synthetic data in test DB; operational real values only in target environment |
| Android detail mapping differs from backend | User sees generic error instead of exact message | Execute Android issue flow; inspect `problemMessage`/`ApiException` path; add test only with scope approval |
| Migration downgrade on shared DB | Data loss if run on non-disposable DB | Only run downgrade on disposable/staging copy; backup and confirm target URL before commands |
| Cleanup branches conflict with T1/T3 changes | Merge delays | Keep cleanup changes scoped to unrelated test/component files; rebase as needed and re-run checks |
| Existing baseline failures mask new regressions | False green/red uncertainty | Record baseline; compare failures before/after; cleanup branches bring suite fully green |
| Helm/Docker/Android toolchain unavailable locally | Required verification not executable | Mark NOT RUN honestly; run in CI/toolchain environment or obtain explicit product-owner acceptance before declaring 100% |

## 7. Suggested execution sequence and ownership summary

1. **Lead/QA prep** — Phase 0 (integration branch, branch heads, environment readiness).
2. **Dashboard + QA** — Phase 1 (Playwright/E2E and dashboard verification).
3. **Android + QA** — Phase 2 (Android build/tests and issue UAT).
4. **Platform** — Phase 3 (compose/Helm integration with T1 + running stack).
5. **Backend/DBA** — Phase 4 (PostgreSQL `0048` upgrade/downgrade).
6. **Cleanup owners** — Phase 5 in parallel where possible (`CLEAN-01`, `CLEAN-02`, `CLEAN-03`).
7. **Release lead** — Phase 6 final verification and merge.
8. **Product owner + Ops/Finance admin** — Phase 7 runbooks and real-environment UAT.
9. **T3 owner** — Phase 8 close status/plan documents and hand off.

If any step fails twice for the same reason, requires rewriting/deleting data, requires changing files beyond the agreed T3/cleanup scope, or cannot run a required check, stop and record the decision/blocker in the status document rather than claiming completion.
