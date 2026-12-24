# Task 7 — RM-054 (workbook row 523, G08, priority P1)

## Step 1. Understand

### Source evidence
- CSV row RM-054 is `Partly fixed`, Batch 38, no commit. Its prior note says filtered totals/sort/cursor/freshness/count-unavailable and paging were delivered; status filtering and inactive/merged visibility were left linked to MDA-267/RM-061.
- `review_results.jsonl` RM-054 is Confirmed. Claims at review time: C1 cursor paging/status filter absent; C2 page length mislabeled active count; C3 no sort/freshness indicator; C4 required outcome is “Correct counts under search.”
- Corrected feedback calls for filtered totals, sort options/keyset cursors, updated/freshness metadata, truthful X–Y of N count, filters/search, cursor controls and tests.
- Related tracker facts: IU-112, MDA-254, MDA-266 and MDA-267 are Fixed (status filter implementation delivered in MDA-267/Batch 70); RM-061 remains Partly fixed with role/browser caveats.

### Restated problem
The original directory had capped/unpaged results and misleading counts. Batches 20, 38 and 70 added cursor continuation, filtered `total_count`, sort/freshness, truthful count copy, status/district/PIN filters, escaped search, and Clear. The filtered total is implemented and tested. Two limitations remain: inactive/merged visibility by role is not settled; and the ordinal X–Y label is based on a separately editable `page` parameter, not an API-confirmed offset. Data mutations between cursor requests can also shift results because paging is not snapshot-consistent. Outcome: PARTLY, not Fixed.

### Acceptance criteria
1. API returns filtered total across pages, allow-listed sort/keyset cursors and updated metadata — PASS for implementation.
2. Dashboard shows truthful filtered total and count-unavailable on failure — PARTIAL: total/error label are correct; ordinal range can mislabel for a mismatched page/cursor or data mutation.
3. Dashboard preserves filters across cursor paging and offers sort/status/Updated/Clear — PASS for delivered controls. Role-specific inactive/merged visibility remains an open policy question.
4. Automated backend and dashboard tests cover filtered counts, cursor/sort, filters and failures — PASS for automated coverage (tests rerun below).
5. Related IDs coordinated; policy question and browser/PostgreSQL caveats recorded — PARTIAL: decision and caveats are recorded; browser and PostgreSQL runtime remain unverified.

## Step 2. Trace the code

| Layer | Files | Current behavior and gap |
|---|---|---|
| API/schema | `backend/app/api/v1/centres.py:93-124`, `backend/app/api_schemas/centres.py:203-227` | GET list accepts q/district/PIN/status/sort/limit/cursor and returns items, next_cursor, total_count. Non-empty statuses are enum-validated. |
| Service/model | `backend/app/services/centres.py:901-1033`, `backend/app/db/models/master.py` Centre timestamps | Count uses same filters; q/district are case-insensitive escaped contains; PIN exact; allow-listed newest/oldest/name asc/name desc/updated sorts have corresponding cursors; updated_at serialized. Not snapshot pagination. |
| Dashboard | `dashboard/app/(app)/centres/page.tsx:36-299`, `dashboard/domain/access.ts`, `dashboard/lib/centres-list.ts:1-144` | Role-gated directory sends filters and cursor, uses filtered total, count-unavailable on load error, status/sort selectors, Updated column, Clear, More centres. X–Y uses URL page independently from cursor. |
| Mobile | Android centre lookup/proposal surfaces | No centre-directory dashboard behavior is changed. No mobile code/contract change. |
| Tests/contracts/docs | `backend/tests/test_g08_centre_counts_sort.py`, `tests/test_centres.py`, `tests/test_centre_roles.py`; dashboard `CentresPage.test.ts`, `centres-list.test.ts`, `CentresNarrowLayout.test.ts`, `access.test.ts`, `dashboard-guards.test.ts` | Existing tests cover count/filter/cursor/sort/failure/role behavior. No authenticated browser or PostgreSQL verification. Existing API contract unchanged in this task. |

Role distinction: route uses `require_centre_read`; dashboard uses `CENTRE_ROLES`. No permission or PII scope is changed. MDA-267 is Fixed for delivery of the status filter, not proof of the separate role-specific inactive/merged visibility policy. `open-items.md` now states that distinction; `d-rm-054` records the question.

## Step 3. Options

1. **PARTLY close by verification; no code change (chosen).** Filtered counts/search/sort/cursor/status implementation is live and passing. Keep PARTLY because role policy and ordinal range/snapshot limitations remain. No unnecessary API redesign.
2. **Fixed by verification.** Rejected: would overstate role policy and range correctness.
3. **Change API/UI to bind cursor to offset or return an authoritative range; decide role visibility.** This is new contract/UI work and requires product/security scope; do not invent it under RM-054.

## Step 4. Recommend

- [x] Chosen: PARTLY, docs/verification-only Batch 94.
- [x] Buildable now: none; relevant count/filter behavior is already implemented.
- [x] Human decision: should inactive/merged centres be visible to all current centre-read roles or restricted by role? Recorded as `d-rm-054` in `decisions-needed.md`. Suggestion: retain current gates unless PO/Security approves a narrower matrix; do not widen access.

## Step 5. Independent review

- Reviewer: fresh read-only Explore sub-agent; it did not edit files or claim tests were run.
- First verdict REVISE: identified crafted/stale page+cursor mismatch and concurrent data mutation as range/paging failure modes; verified count-unavailable handling and escaped LIKE wildcards as handled.
- Second verdict REVISE: found duplicate/conflicting G08 open-items wording, ambiguous inherited CSV note, incomplete Step 9, and missing recorded CSV integrity result. Corrected the duplicate open-items line; retained old CSV note and appended explicit clarification that MDA-267/Batch 70 delivered the filter while role visibility remains open; completed tracker/progress/ledger and CSV checks.
- Third verdict **APPROVE** for PARTLY: reviewer confirmed distinction between shipped filter and open policy, accepted bounded cursor/range caveats, and required only the documentation record commit. Reviewer did not run tests; test evidence below is from this task session.
- Failure modes: (a) manually mismatched page/cursor can mislabel range — applies, normal More centres link preserves both; (b) inserts/deletes/updated sort edits can shift rows across cursor pages — applies, no snapshot; (c) failed request shown as zero — handled by count-unavailable helper/page test; (d) `%`/`_` wildcard search miscounts — handled by autoescaped contains and literal-wildcard test.
- Permission/scope/PII unchanged; no role or data exposure claims are broadened.

## Step 6. Impact analysis and dry run

- No code, API, schema, migration, contract, dashboard, action or test changes. Docs-only record changes: RM-054 CSV row, Batch 94 progress entry, ledger row 7, this task, `d-rm-054`, and one G08 open-items clarification. No production data used.
- Normal: centre-name search + active status → API filters both rows and total; verified by backend/page tests.
- Edge: hand-edit page independently of cursor or mutate data between cursor requests → total remains query-filtered, range/traversal is not snapshot-stable; recorded PARTLY.
- Unauthorized: website_admin list request/page → denied by existing API/dashboard gates; existing role tests cover denial. This task changes no gate, scope, fields or PII.
- Rollback: revert documentation record commit; no runtime effect.

## Step 7. Implement and validate

- Implementation: no code change; verified existing Batch 20/38/70 delivery.
- Backend command: `/private/var/folders/9m/_1y_bg9s3_b8snm7_f0mft3r0000gp/T/opencode/fieldvisit-venv312/bin/python -m pytest tests/test_g08_centre_counts_sort.py tests/test_centres.py tests/test_centre_roles.py -q` from backend → **15 passed**, 2 deprecation warnings.
- Dashboard command: `npx vitest run components/CentresPage.test.ts lib/centres-list.test.ts components/CentresNarrowLayout.test.ts domain/access.test.ts infrastructure/dashboard-guards.test.ts` from dashboard → **5 files, 105 passed**.
- CSV integrity check: 522 rows, 11 columns, unique IDs, UTF-8 without BOM, CRLF retained, row order preserved; only RM-054 row differs from HEAD.
- Not run: authenticated 390/768/1440 browser/Playwright checks; PostgreSQL runtime. SQLite does not prove PostgreSQL behavior.
- AC disposition: AC1 PASS implementation; AC2 PARTIAL range caveat; AC3 PASS controls with policy open; AC4 PASS automated tests; AC5 PARTIAL because browser/PostgreSQL evidence remains outstanding.

## Step 8. Commit the code

- No code commit; no code files changed. Tracker commit field remains blank.
- Final independent reviewer APPROVED PARTLY. Explicit-path documentation record commit is the final required action.

## Step 9. Record, verify, commit

- RM-054 row 523 remains `Partly fixed`, batch 94, commit blank. Original Batch 38 note is preserved and appended with test evidence plus status-filter/role-policy clarification.
- Batch 94 progress appended; ledger row 7 is PARTLY / batch 94 / commit none / attempts 1; `d-rm-054` added; G08 open-items wording reconciled.
- CSV check verified 522 x 11, unique IDs, CRLF, row order and only RM-054 changed.
- After this explicit-path documentation commit, task 7 is terminal. Resume with frozen ledger task 8, RM-072, batch 95.
