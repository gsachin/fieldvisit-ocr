# Independent second-pass review — merged summary

**Verified at:** HEAD `55cb443e24a0a9b165d4cc18aa72c075e369be25` (branch `manual-qa-fix`), read-only.
**Date:** 2026-12-23.

## 1. Scope

Total unique IDs independently re-verified: **139** (24.6% of the 564 IDs).

| Group | IDs | Report |
|---|---:|---|
| All P0 bugs, group 1 | 37 | `docs/qa-review/second_pass/p0_group1.md` |
| All P0 bugs, group 2 | 37 | `docs/qa-review/second_pass/p0_group2.md` |
| Special False-positive / Already-fixed / As-designed claims (10 IDs; 9 extra beyond P0 MDA-218) | 10 | `docs/qa-review/second_pass_special.md` |
| Random 10% sample, group 1 | 28 | `docs/qa-review/second_pass/random_group1.md` |
| Random 10% sample, group 2 | 28 | `docs/qa-review/second_pass/random_group2.md` |

Random sample: 56 IDs drawn with `random.seed(564)` from the 481 IDs outside the P0 and special sets.

- Random group 1: WA-005, MDA-029, IU-118, MDA-289, MDA-060, IU-042, MDA-042, MDA-127, MDA-294, MDA-072, MDA-021, IU-087, IU-107, RM-061, IU-062, MDA-320, MDA-155, RM-063, MDA-267, IR-001, MDA-006, IU-019, IU-112, MDA-287, IU-098, MDA-224, MDA-111, RM-015.
- Random group 2: MDA-169, RM-003, MDA-081, MDA-139, MDA-173, MDA-079, MDA-013, MDA-202, IU-058, MDA-307, IU-125, MDA-088, MDA-175, IR-003, MDA-311, MDA-284, IR-004, IU-045, IU-111, IU-043, MDA-116, IU-049, MDA-200, IU-002, MDA-163, MDA-254, MDA-134, RM-072.
- Special set (10): IU-004, IU-007, IU-008, IU-009, IU-010, IU-011, IU-116, MDA-015, MDA-218, RM-016.
- P0 sets (74): group 1 = IU-003, IU-015, IU-023, IU-028, IU-035, IU-040, IU-041, IU-048, IU-055, IU-059, MDA-016, MDA-017, MDA-018, MDA-019, MDA-037, MDA-038, MDA-039, MDA-040, MDA-041, MDA-053, MDA-054, MDA-055, MDA-056, MDA-057, MDA-073, MDA-074, MDA-075, MDA-076, MDA-077, MDA-078, MDA-090, MDA-096, MDA-097, MDA-098, MDA-099, MDA-100, MDA-119; group 2 = MDA-120, MDA-121, MDA-122, MDA-149, MDA-150, MDA-151, MDA-152, MDA-153, MDA-180, MDA-181, MDA-182, MDA-183, MDA-184, MDA-192, MDA-210, MDA-211, MDA-217, MDA-218, MDA-219, MDA-220, MDA-221, MDA-222, MDA-232, MDA-233, MDA-234, MDA-263, MDA-269, MDA-292, MDA-299, MDA-302, RM-018, RM-019, RM-021, RM-029, RM-039, RM-044, RM-048.

## 2. Outcome

- **Overall verdicts:** **139/139 AGREE.** No overall verdict changes.
  - P0 group 1: 37/37 AGREE.
  - P0 group 2: 37/37 AGREE (including Partly confirmed MDA-221/MDA-302/RM-021 and Decision needed MDA-184).
  - Special FP/AF/AD group: 10/10 item verdicts AGREE (5 False positive claims, 2 Already fixed, 4 As designed claims across IU-008/IU-009/IU-011).
  - Random groups 1 and 2: 56/56 AGREE.
- **Claim-level disagreements:** **2**, both the same issue:
  - **MDA-220 C2** and **MDA-234 C2** ("Enter+blur duplicate PATCH against stale closure"): first-pass `Confirmed` corrected to **`Not a bug`** (unsubstantiated over-inference). Live main-reviewer verification: `CycleCountSheet.tsx` sets `savingLineId` (`:117`) before awaiting `saveCountLineAction` (`:120-124`), so the committed in-flight render has `saving = savingLineId === line.id` (`:436`) and disables the saving input (`:504`); blur against that DOM hits the `persistLine` guard (`:105-106`). `focusNextLine` (`:140-154`) runs only after the await resolves (`:162-166`), when the DOM is still the saving render (state updates `:125-136` batched); after commit `line.counted_quantity` and `lineValues[lineId]` normalise to the same string (`:130-135`) so `raw.trim() !== lineCurrent` (`:512-519`) is false. No committed-render timing yields a duplicate PATCH. Static-only; runtime reproduction/component test required to reopen.
  - MDA-220 C4 basis narrowed to rely on C1 only (concurrent edits silently dropped / acceptance unmet); the duplicate-PATCH prong is withdrawn. Overall **MDA-220 remains Confirmed** (via C1) and **MDA-234 remains Confirmed** (via C1/C3).
- **Claim-level verdict totals after merge (564 IDs, 2,612 claims):** Confirmed 2,036; Partly confirmed 42; Not a bug 397; Decision needed 98; Blocked 28; False positive 5; Already fixed 2; As designed 4.
- **Overall totals unchanged (564):** Confirmed 409; Partly confirmed 67; Decision needed 62; Not a bug 26.

## 3. Corrections applied (verdicts unchanged unless noted)

All corrections were merged **append-only**: old JSONL lines were not edited or deleted; corrected full records were appended and the workbook copy was resynced from latest-per-ID records.

- **251 records appended** to `review_results.jsonl`:
  - **52 explicit correction IDs** (verdict/basis/factual/citation corrections plus MDA-124 data fix): MDA-220, MDA-234, MDA-294, IU-049, RM-072, MDA-079, RM-003, MDA-088, MDA-139, MDA-311, IU-125, MDA-116, MDA-254, IU-002, MDA-307, MDA-173, MDA-013, IU-045, MDA-081, MDA-287, MDA-099, MDA-041, MDA-038, MDA-098, IU-003, IU-040, MDA-016, MDA-056, MDA-120, MDA-122, MDA-152, MDA-192, MDA-210, MDA-211, MDA-233, MDA-263, MDA-292, RM-021, RM-029, RM-044, RM-019, RM-039, IU-004, IU-007, IU-008, IU-009, IU-010, IU-011, IU-116, MDA-015, RM-016, MDA-124.
  - **199 records** with only stale "Independent second-pass ... unavailable/failed before starting" status statements in `open_questions` / `corrected_feedback` replaced by completed-status references (no claims or verdicts changed).
- **Notable substantive corrections (verdicts unchanged):**
  - **MDA-294 C2/C5:** `GET /v1/models` returns a bare `list[ModelOut]` with limit max 200 and **no cursor/next_cursor** (`api/v1/masters.py:90-103`; `services/masters.py:213-236`); "ignores next_cursor" was wrong. Silent truncation beyond 200 and absence of tests remain Confirmed; fix needs backend pagination added (q search exists).
  - **MDA-099 C2:** narrowed — queue request detail omits version and last approved change; centre detail PageHeader *does* render `v{centre.version}` at `centres/[id]/page.tsx:60`, while its Record panel omits version and neither page shows last approved change. `CentreOut.approved_at` schema line corrected to 164.
  - **IU-049 C2:** dispatch copy already states immediate source removal and "in transit until received or cancelled" (`new/page.tsx:61`, `TransferWizard.tsx:495-497`); residual gaps are irreversibility/how-to detail, 3-step indicator and required markers.
  - **RM-072 C3 / related IDs:** existing tests assert `field_visitor` own-scoped report/export access (`test_mw13_security.py:450-469`, `test_reports.py:108-111`, `test_exports.py:72-102`), but no role-gate negative tests exist; related policy record is IU-127/RM-077, not MDA-127 (commercial-register a11y, unrelated).
  - **MDA-079 C1:** rows do read `proposed_values.changes/address` via `requestCentreName`/`requestDistrict` helpers (`lib/format.ts:25-39`) for title/district, but render no changed-field chips/reason/evidence count.
  - **MDA-098:** `disproof_attempted` corrected — 7 backend contact-verification tests exist (`test_centre_contact_verification.py:53-192`); dashboard tests are none; wording "public centre page" corrected to centre detail page (`INTERNAL_ROLES`).
  - **MDA-192 / MDA-210 / MDA-211:** added omitted DOCX provenance — P0 is "proposed by consolidator, not stated by QA" (consolidator-assigned).
  - **RM-019:** open question corrected — 5 GitHub workflows exist; `architecture.yml` runs `pytest backend/tests` with no PostgreSQL service, so the no-PostgreSQL-CI conclusion still holds.
  - **RM-039 C3:** approval-rule POST/PATCH use `require_approval_admin` (`MASTER_DATA_ROLES`; `deps.py:452-454`, routes `commercial.py:736,757`), not `require_actor`.
  - **RM-029:** `dashboard/lib/finance-export.test.ts` exists (6 lib tests; `:39-49` asserts invalid dates are dropped, encoding current defective behaviour); no component/e2e page/proxy tests. Citation and outbox-panel ranges fixed.
  - **IU-004 / IU-007 / IU-008 / IU-009 / IU-010 / IU-011 / IU-116 / MDA-015 / RM-016:** DOCX paragraph offsets, line-range/scope/wording corrections (details in `second_pass_special.md`). In particular MDA-015 C4 "False positive" applies only to the developer's diff assertion, not a no-defect finding; RM-016 "conflicts with RM-017" is inherited workbook wording (DOCX RM-017 is "Not a permission issue"; PostgreSQL failure evidence is RM-016's own Error/Cause block plus RM-018/RM-019).
  - **MDA-124:** pre-existing data-entry typo in `verdict_per_claim[0].claim_id` corrected from `C4` to `C1` (basis unchanged; verdict counts unchanged).
- **Citation drift fixes** applied across ~40 IDs (e.g., WA-005, IU-019, MDA-267, RM-061, MDA-289, MDA-320, RM-003, MDA-088, MDA-139, MDA-311, IU-125, MDA-116, MDA-254, IU-002, MDA-307, MDA-173, MDA-013, MDA-081, IU-045, MDA-016, MDA-056, MDA-120, MDA-122, MDA-152, MDA-233, MDA-263, MDA-292, RM-021, RM-029, RM-044, IU-003, IU-040, MDA-041, MDA-038). Full per-ID detail is in the five group reports.
- **No verdicts were overturned** beyond MDA-220 C2 and MDA-234 C2.

## 4. Post-merge validation (fresh reopen)

- `docs/qa-review/review_results.jsonl`: **865** non-empty lines, **0** parse errors, **564** unique IDs matching the original workbook ID set, all 12 required keys present, every claim has a valid verdict and non-empty basis, claim/verdict list lengths aligned, 0 record-validation errors.
- `docs/qa-review/QA_564_bug_TODO_review.dev-review.xlsx`: `Bugs` rows 2–565, **564** mapped rows, **6,204** `Dev:` cells filled, **0** sync mismatches vs latest-per-ID JSONL, max_row 565, max_col 28, 0 cells beyond column 28; original `Bugs!A:Q` **9,605** cells, **0 diffs** vs untouched source workbook `docs/QA_564_bug_TODO_review.xlsx`.
- Original workbook was not modified; no app code, tests, TODOs, configuration, accounts, seed data or persistent data were changed; no staging/commit was run.

## 5. Limits

- Second-pass verification was read-only static analysis: source, tests, migrations, SQL compile and DOCX/workbook cross-checks. No authenticated browser session, live PostgreSQL run, or pytest/vitest re-execution was performed by the second-pass reviewers; QA DOCX runtime logs are quoted as QA evidence and matched against static SQL/SQLAlchemy behaviour where noted.
- The two claim-level corrections are static-analysis outcomes; they are flagged in the records as requiring runtime reproduction/component test to reopen.
- Sensitive values (phone-like/customer example in original `Bugs!H524`, RM-055) were not reproduced in any report, record or log.
