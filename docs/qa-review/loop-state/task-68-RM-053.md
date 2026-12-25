# Task 68 — RM-053 (workbook row 522, G08, priority P2)

## Step 1. Understand

### Source evidence
- Tracker RM-053 (`Partly fixed`, Batch 70): backend centre q and district searches now escape LIKE wildcards (literal `%` and `_`) via autoescape, whitespace trimmed/casefold; `max_length=200` query validation retained; backend tests cover literal `%`/`_` and district/pin/all. Broader q across centre code/phones remains a scope decision; browser tests pending.
- Latest `review_results.jsonl` RM-053 overall `Confirmed`:
  - C1 centre search name-only; queries for district/code/PIN/phone returned 0 rows (district/PIN filters now exposed separately; broader q across code/phones remains decision).
  - C2 no visible District/PIN filters or Clear control (now visible District/PIN/status/sort filters + Clear filters delivered Batch 70).
  - C3 wildcard characters `%`/`_` unescaped (now autoescape literal; backend test passes).
  - C4 long query not handled: input no maxLength, backend 422 raw banner (now input maxLength/parse clamp + backend max_length with friendly error handled in page/lib tests).
  - C5 `% is literal; long query handled` acceptance unmet; consolidator P2.
- Live: centres page labelled search filters Centre name/District/PIN/status/sort + Clear filters; backend literal wildcard search test; dashboard `CentresPage`/`centres-list` tests pass.

### Restated problem
Wildcard escaping, long-query handling, visible District/PIN filters and Clear control are delivered and tested. The only open search improvement is broadening `q` to match centre code/district/PIN/phones in addition to name (currently users must use dedicated district/PIN fields; code/phone search returns none), which is a scope/contract decision; authenticated browser tests unavailable.

### Acceptance criteria
1. Centre q search matches name (and optional broader fields) — name + separate district/PIN filters PASS; broader q across centre code/phone — DECISION NEEDED (`d-rm-053`; backend list `q` remains name-only by design/scope).
2. Visible District/PIN filters and Clear control on centres page — PASS (Batch 70; `centres/page.tsx`, `CentresPage.test.ts`).
3. Wildcards `%`/`_` treated literally — PASS (autoescape backend; `test_g08_centre_counts_sort.py::test_centre_search_treats_like_wildcards_literally` 1 passed).
4. Long query handled with maxLength/friendly validation — PASS (page/library parsing and backend `max_length=200`; component/lib tests pass).
5. Tests — PASS (dashboard CentresPage 7 + centres-list 5 -> 2 files 12 passed; backend wildcard test 1 passed; full dashboard 856 passed/1 pre-existing; full backend 632 passed/3 skipped); browser/e2e NOT VERIFIED.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | — | Not affected: search predicate/UX; no schema change unless broader q indexes. | None |
| API / schemas / services | `backend/app/api/v1/centres.py` q max_length=200, district/pin filters; `services/centres.py` list_centres q name ILIKE autoescape literal; test `test_g08_centre_counts_sort.py:177` literal `%`/`_` | Wildcard-safe name search + district/pin filters; q does not match centre_code/phones. | Broaden q fields semantic decision (`d-rm-053`) |
| Web dashboard | `dashboard/app/(app)/centres/page.tsx` filters/search/clear/labels; `lib/centres-list.ts` parse/limit helpers; `CentresPage.test.ts` (7), `centres-list.test.ts` (5) | Visible Centre name/District/PIN/status/sort filters + Clear filters; input length handled; literal wildcard copy hint present. | Broader q copy/backend if chosen; browser/e2e checks |
| Mobile | — | Android unaffected. | None |
| Tests / contracts / docs | CentresPage 7 + centres-list 5 = 12 passed; backend wildcard test 1 passed | Targeted this session; full baselines unchanged (no code change). | Broader q tests blocked; browser/e2e unavailable |

## Step 3. Options

1. **Accept wildcard/long-query/filter fixes as PARTLY; record broader q scope in `d-rm-053` (chosen).** No code change.
2. **Broaden q to match centre code/district/PIN/phones now.** Requires deciding search fields, matching semantics/format normalization (phone digits/format, code case), index/performance, result relevance and hint copy; backend/API/UI tests. Product decision (`d-rm-053`). Rejected without decision.
3. **Client-side search over loaded page.** Untruthful for paginated data; rejected.
4. **No change.** Current name+district+PIN controls may suffice; document under decision.

## Step 4. Recommend

- [x] Option 1 chosen: escaping/length/filter UX verified; broader q fields scope awaits `d-rm-053` decision.
- [x] Buildable now: none remaining without search-field scope decision.
- [x] Human decision needed: `d-rm-053` — broaden q to include centre code/district/phone(s), normalization/escaping semantics, copy/hint and tests, or document name+district+PIN filters as final; authenticated browser verification.
- [x] Environment limitation: authenticated browser/e2e 390/768/1440px search/filter verification not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read RM-053 verdict, centres page filters/search hints, backend list_centres predicate/test and lib helpers.
- Failure mode 1: claiming code/phone search works — explicitly name-only; DECISION; handled.
- Failure mode 2: wildcard escaping claimed without test — backend literal wildcard test passed; handled.
- Failure mode 3: long query still 422 raw — page clamps input maxLength/parse and backend validation retained; helper tests pass; handled.
- Permissions/scope/PII unchanged (no code change; CENTRE_ROLES gate). Verdict: **APPROVE** for PARTLY.

## Step 6: Impact analysis and dry run

- Callers/consumers: `/centres` search/filters; no code change.
- Normal case: Centre name partial case-insensitive search escapes literal `%`/`_`; District/PIN filters separate; Clear filters resets; overlong text clamped maxLength 200.
- Edge case: query `%` returns only names containing literal `%`; no wildcard match-all.
- Unauthorized: centre role gate unchanged.
- Rollback: no code change.

## Step 7: Implement and validate

- No code change.
- Ran dashboard `npx vitest run components/CentresPage.test.ts lib/centres-list.test.ts` -> **2 files, 12 passed**.
- Ran backend `pytest tests/test_g08_centre_counts_sort.py::test_centre_search_treats_like_wildcards_literally -q` -> **1 passed**.
- Same-session full suites: full dashboard **856 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**.
- Acceptance: AC1 name+separate filters PASS / broader q DECISION, AC2 PASS, AC3 PASS, AC4 PASS, AC5 PASS tests / browser NOT VERIFIED.
- Not run: authenticated browser/e2e 390/768/1440px search/filter verification, PostgreSQL runtime, Android device.

## Step 8: Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only RM-053 CSV row: status remains `Partly fixed`, batch `Batch 155`, commit unchanged blank, append Batch 155 verification.
- Append `d-rm-053` decision entry to decisions-needed.md.
- Append Batch 155 to remediation-progress.md; ledger row 68 -> PARTLY / Batch 155 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only RM-053 row changed.
- Commit docs; resume task 69, RM-055, batch 156.
