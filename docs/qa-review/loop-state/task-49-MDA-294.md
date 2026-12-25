# Task 49 — MDA-294 (workbook row 438, G10, priority P2)

## Step 1. Understand

### Source evidence
- Tracker MDA-294 (`Partly fixed`, Batch 74): `ModelReviewForm` already provides searchable brand-grouped combobox listing name/product_code/brand with keyboard selection and Show all brands toggle (tests ModelReviewForm); remaining server-side q typeahead + cursor pagination beyond limit=200 and Create model and link flow with prefilled context are still open.
- Latest `review_results.jsonl` MDA-294 overall `Confirmed`:
  - C1 catalogue picker was native `<select>` of up to 200 models without search/brand/family (combobox now delivered).
  - C2 model list loading silently truncated at limit=200; ignores next_cursor / no warning; backend `GET /v1/models` returns bare list with q/limit<=200 no cursor/next_cursor (still server-side no cursor).
  - C3 no `Create model and link` action/no model-create UI (admin model create UI now exists with prefilled `?name=#create-model` deep link from review page; integrated auto-return/link flow still absent).
  - C4 acceptance `No silent truncation` unmet for >200 server models.
  - C5 no component/e2e tests (component/action/page tests now exist; no >200 server typeahead/create-and-link tests).
  - C6 priority/overlap MDA-022 note.
- Live: `ModelReviewForm` searchable combobox with brand grouping, keyboard selection, Show all brands, single-match preselect, inline errors, unavailable-catalogue message; `equipment/review/page.tsx` still fetches `/v1/models?limit=200` once and filters active; admin `/admin/models` has `ModelCreateForm` with `initialName` from `?name=`; review page links to `/admin/models?name=...&...#create-model`.

### Restated problem
The picker UX and model-create admin form are delivered and tested. Remaining gaps: backend `GET /v1/models` has `q` and `limit` (max 200) but no cursor/total, so the review page cannot guarantee reachability of >200 active models and cannot show server-side truncation; search is client-side over loaded models only. Also creating a model from review context requires navigating to admin models, creating, then returning to manually link rather than an integrated create-and-link action; role/ownership/scope for automated linking needs decision.

### Acceptance criteria
1. Searchable brand-grouped model combobox with keyboard selection, brand toggle and name/code/brand context — PASS (ModelReviewForm 11 tests; `ModelReviewForm.tsx` combobox lines ~300-410).
2. No silent truncation beyond 200 models: server-side q typeahead + cursor pagination or complete loading/total warning — PARTIAL/DECISION NEEDED (`d-mda-294`; backend `/v1/models` returns bare list, no cursor/total; page fetches one limit=200 page; form reports counts only within loaded page).
3. Create model and link flow with prefilled context — PARTIAL: admin model create form exists with prefilled name and review-page deep link `/admin/models?name=...#create-model`; integrated return-and-link automation not present — DECISION NEEDED (`d-mda-294`; decide scope/roles/workflow).
4. Acceptance `No silent truncation` — NOT fully met until C2 decision/implementation.
5. Component tests — PASS (ModelReviewForm 11, EquipmentReviewPage 9, review actions 6 -> targeted 3 files 26 passed); no >200 server search/cursor/create-and-link tests or browser/e2e.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: list/search contract/UI; no schema change needed for cursor (order by name/id/code) unless chosen. | None |
| API / schemas / services | `backend/app/api/v1/masters.py:117-133`; `services/masters.py:257-` `list_models` accepts `q`, `limit` 1-200, active/include_inactive; returns list only | Backend q search exists per request but no cursor/total response; dashboard page requests single limit=200 page. | Cursor/total response or dedicated search endpoint decision + API tests |
| Web dashboard | `dashboard/components/ModelReviewForm.tsx:64-105,300-410`; `dashboard/app/(app)/equipment/review/page.tsx:68-84,540-555`; `dashboard/app/(app)/admin/models/page.tsx:74-80`; `components/ModelCreateForm.tsx`; `actions.ts` | Review form filters/group loaded active models locally with keyboard combobox; page loads `/v1/models?limit=200` once, warns only when load fails; review page links to admin model create prefilled name; admin create form/action saves model. | Server-side typeahead/pagination beyond 200; integrated create-and-link return flow |
| Mobile | — | Android unaffected. | None |
| Tests / contracts / docs | `ModelReviewForm.test.ts` (11), `EquipmentReviewPage.test.ts` (9), `equipment/review/actions.test.ts` (6) | Targeted this session: dashboard **3 files, 26 passed**. Full dashboard 853 passed/1 pre-existing; full backend 632 passed/3 skipped (no code change). | Server >200 search/cursor and create-and-link tests blocked; browser/e2e unavailable |

## Step 3. Options

1. **Accept combobox + prefilled model-create link as PARTLY; record server pagination and integrated create-and-link scope in `d-mda-294` (chosen).** No code change.
2. **Add server-side typeahead/cursor pagination now.** Requires changing `GET /v1/models` response from list to paginated object (breaking API/OpenAPI/client consumers incl admin models/location pickers/options) or adding search endpoint; decide compatibility/order/total semantics and combobox async state/accessibility; API/product decision needed.
3. **Implement integrated Create model and link flow now.** Requires deciding which roles can create models (MODEL_REVIEW_ROLES vs MASTER_DATA_ROLES), atomicity/return context (create then review link vs single action), idempotency, audit, validation of equipment make/serial prefill, and whether direct link endpoint exists; security/workflow decision needed.
4. **Load all models by looping limit=200 pages client-side.** Backend has no cursor to iterate; offset/order unstable; rejected without API contract.

## Step 4. Recommend

- [x] Option 1 chosen: picker and model-create UI/deep link live and tested; remaining server reachability/create-and-link decisions recorded.
- [x] Buildable now: none remaining without API/workflow decisions.
- [x] Human decision needed: `d-mda-294` — server-side model search/cursor contract (or complete-load warning) and integrated create-and-link role/workflow/return context; coordinate MDA-022 overlap.
- [x] Environment limitation: authenticated browser/e2e 390/768/1440px keyboard verification, PostgreSQL runtime, Android device not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read MDA-294 verdict, ModelReviewForm combobox, review page model fetch/deep link, admin model create form, backend list_models signature and tests.
- Failure mode 1: claiming no silent truncation resolved for >200 — server still returns only limit=200 page without total/cursor; explicitly PARTIAL/DECISION; handled.
- Failure mode 2: claiming integrated Create model and link exists — only prefilled deep link to admin models form; no auto-return/link; explicitly PARTIAL/DECISION; handled.
- Failure mode 3: combobox tests insufficient/stale — ran 3 files 26 tests passing incl keyboard/click/search/brand toggle/error/catalogue unavailable; handled.
- Permissions/scope/PII unchanged (no code change; role gates/admin model create unchanged). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/equipment/review` model picker and `/admin/models` create form; backend `/v1/models`; no change this task.
- Normal case: reviewer selects Link, searches by name/code/brand, shows all brands if make filter hides model, keyboard selects/links; if model missing, follows prefilled create link, creates model, returns to review and links manually.
- Edge case: >200 active models cannot all be selected; catalogue load failure disables Link with explanation while approve printed text/reject work.
- Unauthorized: review/admin gates unchanged.
- Rollback: no code change.

## Step 7. Implement and validate

- No code change.
- Ran dashboard `npx vitest run components/ModelReviewForm.test.ts components/EquipmentReviewPage.test.ts "app/(app)/equipment/review/actions.test.ts"` -> **3 files, 26 passed**.
- Same-session full suites: full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**.
- Acceptance: AC1 PASS, AC2 PARTIAL/DECISION, AC3 PARTIAL/DECISION, AC4 NOT fully met, AC5 PASS tests / browser NOT VERIFIED.
- Not run: authenticated browser/e2e 390/768/1440px keyboard, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only MDA-294 CSV row: status remains `Partly fixed`, batch `Batch 136`, commit unchanged blank, append Batch 136 verification.
- Append `d-mda-294` decision entry to decisions-needed.md.
- Append Batch 136 to remediation-progress.md; ledger row 49 -> PARTLY / Batch 136 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only MDA-294 row changed.
- Commit docs; resume task 50, MDA-297, batch 137.
