# Task 71 — RM-060 (workbook row 529, G08, priority P2)

## Step 1. Understand

### Source evidence
- Tracker RM-060 (`Partly fixed`, Batch 70): existing `CentreOut` includes `updated_at`/`version`/`approved_at` and detail renders records/history/audit link; `approved_by`/`created_by`/`source_submission_id` and GSTIN/PAN UI remain open backend/type extension; tests for existing fields present (GSTIN/PAN UI/type delivered Batch 157 `322e5dd`).
- Latest `review_results.jsonl` RM-060 overall `Confirmed`:
  - C1 `CentreOut`/serializer omitted `approved_by`, created/updated timestamps and `source_submission_id` (schema now has `updated_at`/`approved_at`/`gstin`/`pan_masked`/`post_office_name`; `approved_by`, `created_at`, `source_submission_id` still absent).
  - C2 dashboard `Centre` type omitted returned `gstin`/`pan_masked`; `CentreAddress` type included `post_office_name` (type/UI delivered Batch 157 `322e5dd`; QA post_office_name type claim partly inaccurate).
  - C3 no centre history endpoint exists (routes expose list/get/contact-verification; generic `/audit/entities/{entity}/{entity_id}`/audit page covers change history? Centre detail links `/audit?entity=centre&entity_id=...`; no dedicated `/centres/{id}/history`).
  - C4 `Contract tests` acceptance unmet; consolidator note; overlaps RM-056 and MDA-306.
- Live: backend CentreOut/CentreAddressOut expose updated_at/approved_at/version/gstin/pan_masked/post_office_name and PAN masking; dashboard Centre type now includes gstin/pan_masked and detail renders header/tax identity/post-office (Batch 157); centre detail links audit/version history and change-request history panel; audit entity route/page used.

### Restated problem
Most contract fields and UI consumption are live; remaining items are additive backend contract fields `approved_by`/`created_by`/`created_at`/`source_submission_id` (with actor/visibility/masking policy and OpenAPI/registry/doc-count refresh) and deciding whether a dedicated centre history endpoint is needed vs existing audit entity/link and change-request history. Linked to `d-rm-056` actor metadata decision; no code this task.

### Acceptance criteria
1. `CentreOut`/serializer includes approved_by/created/updated timestamps/source_submission_id + gstin/pan_masked — PARTIAL: `updated_at`/`approved_at`/`version`/`gstin`/`pan_masked`/`post_office_name` live; `approved_by`/`created_at`/`source_submission_id` absent — DECISION/API extension (`d-rm-060`, linked `d-rm-056`).
2. Dashboard type/UI consumes gstin/pan_masked/post_office_name — PASS (Batch 157 `322e5dd`; `CentreDetail.test.ts` 16 tests; targeted centre suites 25 passed).
3. Centre history endpoint or extended audit entity scope — PARTIAL/DECISION: detail links `/audit?entity=centre&entity_id=...` and renders change-request history; no dedicated `/centres/{id}/history`; decide API extension (`d-rm-060`).
4. Contract/component tests for these fields/history — PARTIAL: dashboard tests cover fields/history link; backend contract tests for absent actor/source fields/history endpoint blocked on decision; full backend passes.
5. Browser/e2e verification — NOT VERIFIED/BLOCKED.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: additive contract fields/joins; source_submission_id/created_by/approved_by columns exist in models? (centre/submission/approval fields relate to change requests); schema migration only if not present. | Confirm model columns and additive serialization after decision |
| API / schemas / services | `backend/app/api_schemas/centres.py:188-220` CentreOut/CentreAddressOut; `services/centres.py` serialize centre (fields/masking); audit entity route/centre audit link; no `/centres/{id}/history` route | Exposes updated_at/approved_at/version/gstin/pan_masked/post_office_name; missing approved_by/created_at/source_submission_id; no dedicated history endpoint. | API contract extension and history endpoint decision (`d-rm-060`) |
| Web dashboard | `dashboard/app/(app)/centres/[id]/page.tsx` header/tax/post-office/record/history/audit link; `dashboard/domain/types.ts` Centre gstin/pan_masked; `CentreDetail.test.ts` | Consumes existing fields; shows change-request history + audit/version link; no actor/source submission fields. | Add actor/source fields/history endpoint after backend decision; browser checks |
| Mobile | — | Android unaffected. | None |
| Tests / contracts / docs | `CentreDetail.test.ts` (16), `CentresPage.test.ts` (7), `CentresNarrowLayout.test.ts` (2), centre lib tests; backend full suite | Targeted this session (from Batch 157): centre suites **3 files, 25 passed**; full dashboard **856 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped** (no code change). | Contract tests for absent fields/history blocked; browser unavailable |

## Step 3. Options

1. **Verify delivered fields/UI/history links as PARTLY; record missing CentreOut fields and history endpoint decision in `d-rm-060` linking `d-rm-056` (chosen).** No code change.
2. **Add approved_by/created_at/source_submission_id to CentreOut/serializer/OpenAPI now.** Requires deciding actor/name visibility policy, masking/role rules, lookup joins, OpenAPI/registry/route-matrix/doc-count refresh, dashboard types/rendering/tests; overlaps `d-rm-056`; rejected without decision.
3. **Add dedicated `/centres/{id}/history` endpoint now.** Requires defining payload/events/versions/actors, audit/scope/permissions and OpenAPI/tests; existing audit page + change-request history already give visibility; decision needed.
4. **Expose raw PAN/source IDs broadly.** Raw PAN prohibited; source submission ID visibility/role policy undecided; rejected.

## Step 4. Recommend

- [x] Option 1 chosen: existing fields/type/UI verified; missing actor/source fields and dedicated history endpoint await backend/product decision.
- [x] Buildable now: none remaining without contract/visibility decision.
- [x] Human/API decision: `d-rm-060` (coordinating `d-rm-056`) — additive CentreOut fields approved_by/created_at/source_submission_id and actor/name visibility, and whether dedicated centre history endpoint is needed vs audit link/change-request history; verify browser.
- [x] Environment limitation: authenticated browser/e2e 390/768/1440px, PostgreSQL runtime, Android device not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read RM-060 verdict, CentreOut/schema, centre detail page/type/tests, audit link and existing `d-rm-056` decision.
- Failure mode 1: claiming actor/source fields/history endpoint delivered — explicitly absent/DECISION; handled.
- Failure mode 2: gstin/pan_masked UI still missing — delivered Batch 157 with masked PAN and tests; handled.
- Failure mode 3: duplicate decision — links existing `d-rm-056` and records RM-060 contract/history specifics once; handled.
- Permissions/scope/PII unchanged (no code change; PAN masked; role gates unchanged). Verdict: **APPROVE** for PARTLY.

## Step 6: Impact analysis and dry run

- Callers/consumers: `/centres/[id]` detail/API/audit link; no change this task.
- Normal case: detail shows header code/district/PIN, tax identity masked, post office name, record version/approved/updated IST/coordinates, change-request history and audit link.
- Edge case: missing gstin/pan/post_office render `—`; no raw PAN; no dedicated history endpoint until decided.
- Unauthorized: CENTRE_ROLES gate unchanged.
- Rollback: no code change.

## Step 7: Implement and validate

- No code change.
- Same-session Batch 157 targeted centre suites `npx vitest run components/CentreDetail.test.ts components/CentresPage.test.ts components/CentresNarrowLayout.test.ts` -> **3 files, 25 passed**; full dashboard **856 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**.
- Acceptance: AC1 PARTIAL/DECISION, AC2 PASS, AC3 PARTIAL/DECISION, AC4 PARTIAL (UI tests pass; absent-field contract tests blocked), AC5 NOT VERIFIED/BLOCKED.
- Not run: authenticated browser/e2e 390/768/1440px, PostgreSQL runtime, Android device.

## Step 8: Commit the code

- No new code commit this task; dashboard type/UI fields already committed Batch 157 `322e5dd`. Tracker commit field left unchanged (blank) for this verification.

## Step 9. Record, verify, commit

- Update only RM-060 CSV row: status remains `Partly fixed`, batch `Batch 158`, commit unchanged blank, append Batch 158 verification.
- Append `d-rm-060` cross-reference decision entry to decisions-needed.md linking `d-rm-056`.
- Append Batch 158 to remediation-progress.md; ledger row 71 -> PARTLY / Batch 158 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only RM-060 row changed.
- Commit docs; resume task 72, RM-061, batch 159.
