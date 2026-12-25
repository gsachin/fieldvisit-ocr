# Task 33 — MDA-012 (workbook row 156, G07, priority P2)

## Step 1. Understand

### Source evidence
- Tracker MDA-012 (`Partly fixed`, Batch 49): umbrella of MDA-001–MDA-008; C2/C3/C5 edit-flow delivered (`LocationEditForm.tsx` kind-dependent selectors, immutable code hint, linked names, inline errors with aria/focus/preserved values; updateLocationAction field errors and kind-change link clearing); C1 Stores/Van selectors live; C4 names Batch 47; C6 search/filter/deactivation warning Batch 48; C2/C3 create-form Batches 44-45. Residual: Engineer active-user picker was blocked in Batch 49 but fixed by MDA-001 Batch 88 (`9e86a4c`, reuses `/v1/reports/options`); Stores parent-store clarification remains decision-gated by `MDA-009`; browser/PostgreSQL not verified.
- Latest `review_results.jsonl` MDA-012 overall `Confirmed`:
  - C1 raw ID boxes to conditional selectors: Stores no required link + parent-store clarification; Van required active Stores dropdown; Engineer required active user dropdown/search with names.
  - C2 field-specific validation errors.
  - C3 entered values kept after errors.
  - C4 linked names in table not raw UUIDs.
  - C5 edit flow for correcting links.
  - C6 search/filtering and warning before deactivation.
  - C7 `Criteria above pass` acceptance criterion only.

### Restated problem
MDA-012 is the umbrella recommendation for G07 stock-location forms. All constituent fixes except the Stores parent-store policy question (tracked separately as parked decision `MDA-009`) are now live: conditional kind selectors including active-engineer picker (Batch 88), inline/preserved errors, friendly names/codes, edit flow, search/filter and deactivation confirmation/warnings. The Stores hint states no link is needed, but whether Stores may have a parent Stores location (single-level vs hierarchy) is an open product decision.

### Acceptance criteria
1. Conditional selectors by kind: Stores shows no required link field with hint `Stores need no user or warehouse link.`; Van requires active Stores select by code/name; Engineer requires active engineer select by name/employee code (loaded from role-safe `/v1/reports/options`) — PASS for selectors (`LocationCreateForm.tsx`, `LocationEditForm.tsx`; tests); Stores parent-store hierarchy clarification — DECISION NEEDED (`MDA-009`, cross-ref `d-mda-012`).
2. Field-specific validation errors with aria-invalid/aria-describedby/role=alert and focus — PASS (Batch 44/49; dashboard tests).
3. Entered values preserved after validation/server errors — PASS (Batch 45/49; dashboard tests).
4. Table shows linked user/warehouse names/codes, not raw UUIDs — PASS (Batch 47; `locationLinkDisplay`, backend joined fields; backend/dashboard tests).
5. Edit flow for name/kind/kind-specific links with immutable code — PASS (Batch 24/49; `LocationEditForm`, `updateLocationAction`, tests).
6. Search/filter and deactivation warning/confirmation plus backend guards surfaced — PASS (Batch 48; locations page/actions tests).
7. Targeted tests pass — PASS.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | `stock_locations` schema; unique active engineer-kit index from MDA-013; no new schema this task | Links persisted and validated; Stores currently no link fields. | Parent-store hierarchy would require decision/migration/schema validation if chosen (`MDA-009`) |
| API / schemas / services | `backend/app/services/inventory.py` `_validate_location_links`, location create/update/list; `api_schemas/inventory.py`; `GET /v1/reports/options` active engineer options; backend location tests | Validates active user/stores links, wrong-kind, duplicates; returns joined names/codes; PATCH supports name/kind/links/active; options endpoint supplies active engineers for picker. | Stores parent-store rule not defined (decision) |
| Web dashboard | `dashboard/app/(app)/inventory/locations/page.tsx`; `actions.ts`; `components/LocationCreateForm.tsx:194-290`; `components/LocationEditForm.tsx:46-...`; `lib/location-form.ts` (`LOCATION_LINK_HELP`, `locationLinkDisplay`, field error helpers) | Kind-dependent selects, Stores hint, active engineer/Van Stores pickers, inline errors/focus/value preservation, create/edit flows, friendly table names, search/filter and deactivation warnings/confirmation live. | Parent-store clarification copy/behavior awaits MDA-009; browser/e2e not run |
| Mobile | — | Not affected: dashboard stock-location management; Android unaffected. | None |
| Tests / contracts / docs | `dashboard/components/LocationCreateForm.test.ts` (7), `LocationEditForm.test.ts` (5), `LocationsPage.test.ts` (7), `lib/location-form.test.ts` (11), `app/(app)/inventory/locations/actions.test.ts` (14); backend `test_inventory_locations.py`, `test_location_links.py`, `test_g07_location_field_errors.py` | Targeted this session: dashboard **5 files, 44 passed**; backend **9 passed**. Full dashboard 852 passed/1 pre-existing; full backend 632 passed/3 skipped (no code change). | Parent-store rules/tests blocked on MDA-009; browser checks pending |

## Step 3. Options

1. **Verify umbrella delivery and keep PARTLY linked to parked `MDA-009` + browser verification (chosen).** No code change; all buildable constituent fixes from MDA-001–008 are live.
2. **Decide/implement Stores parent-store hierarchy now.** Requires product/security choice (single-level vs hierarchy vs prohibited), backend validation/schema/unique constraints, API fields, UI clarification and tests; open `MDA-009` parked decision — not guessed.
3. **Replace active-engineer select with dedicated server-search endpoint.** Current `/v1/reports/options` supplies active engineers with minimal fields (id/name/employee_code) under REPORT_VIEW_ROLES; no scale requirement/decision for another endpoint; not needed.
4. **Add more client-side validation duplication.** Backend already validates links and actions surface field errors; not needed.

## Step 4. Recommend

- [x] Option 1 chosen: all concrete location selector/error/value/name/edit/search/deactivation fixes are live; remaining policy is Stores parent-store clarification (`MDA-009`).
- [x] Buildable now: none remaining without MDA-009 policy decision.
- [x] Human decision needed: `MDA-009` / `d-mda-012` — whether a Stores location may have a parent Stores location (single-level vs hierarchy vs prohibited), validation/UI/copy and tests if allowed.
- [x] Environment limitation: authenticated 390/768/1440px browser/keyboard verification and PostgreSQL runtime not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read MDA-012 verdict, tracker umbrella notes, current create/edit forms, page/actions/lib and tests.
- Failure mode 1: Engineer still raw UUID field — create/edit forms use required active-engineer `<select name="userId">` fed from `/v1/reports/options`; hint explains name/employee code; tests assert no UUID text input; handled.
- Failure mode 2: values lost or errors page-only after failed submit — actions return action-state fieldErrors; forms retain values, focus first error, aria-describedby; tests cover; handled.
- Failure mode 3: raw UUIDs displayed in table — `locationLinkDisplay` uses joined user/warehouse names/codes with readable fallback; backend tests cover serializer; handled.
- Failure mode 4: claiming Stores parent-store hierarchy resolved — explicitly kept DECISION under `MDA-009`/`d-mda-012`; hint only states no link needed; handled.
- Permissions/scope/PII unchanged (no code change; page INVENTORY_ROLES; options endpoint returns minimal fields; no API change). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/inventory/locations` create/edit/toggle flows; backend stock-locations; no change this task.
- Normal case: create Van -> choose active Stores by label; create Engineer -> choose active engineer; create Stores -> no link fields with hint; edit kinds/links preserves code immutability.
- Edge case: invalid/duplicate/wrong-kind/inactive link -> inline field error + preserved values + focus; deactivation blocked by stock/transit -> visible reason; search/filter narrows table.
- Unauthorized: page/actions remain INVENTORY_ROLES; no widening.
- Rollback: no code change; existing batches preserved.

## Step 7. Implement and validate

- No code change.
- Ran dashboard `npx vitest run components/LocationCreateForm.test.ts components/LocationEditForm.test.ts components/LocationsPage.test.ts lib/location-form.test.ts "app/(app)/inventory/locations/actions.test.ts"` -> **5 files, 44 passed**.
- Ran backend `.venv\Scripts\python.exe -m pytest tests/test_inventory_locations.py tests/test_location_links.py tests/test_g07_location_field_errors.py -q` -> **9 passed**.
- Same-session full suites: full dashboard **852 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**.
- Acceptance: AC1 PASS for selectors / DECISION for Stores parent-store clarification, AC2 PASS, AC3 PASS, AC4 PASS, AC5 PASS, AC6 PASS, AC7 PASS.
- Not run: authenticated browser 390/768/1440px verification, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only MDA-012 CSV row: status remains `Partly fixed`, batch `Batch 120`, commit unchanged blank, append Batch 120 verification.
- Append `d-mda-012 / MDA-009` cross-reference decision entry to decisions-needed.md.
- Append Batch 120 to remediation-progress.md; ledger row 33 -> PARTLY / Batch 120 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only MDA-012 row changed.
- Commit docs; resume task 34, MDA-088, batch 121.
