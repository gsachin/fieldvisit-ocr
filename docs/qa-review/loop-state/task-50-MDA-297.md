# Task 50 — MDA-297 (workbook row 441, G10, priority P2)

## Step 1. Understand

### Source evidence
- Tracker MDA-297 (`Partly fixed`, Batch 74): equipment review tabs Pending/Approved/Rejected/All with counts, reviewer name, review note, reviewed/rejected dates and linked model details are live (tests `EquipmentReviewPage`); `equipment/[id]/history` (now `/equipment/[id]` page) provides service history/audit events. Explicit reopen/change decision with mandatory reason/review-audit view for reviewed items remains open.
- Latest `review_results.jsonl` MDA-297 overall `Confirmed`:
  - C1 originally only pending items visible; approved/rejected vanished with no reviewer/note/history view (tabs/history now delivered).
  - C2 backend fields `model_review_state`/note/reviewed_by/reviewed_at and list filtering exist; audit `equipment.model_reviewed`; reviewer name now resolved (`model_reviewed_by_name` used on page).
  - C3 no undo/correct/reopen path for reviewed equipment; review endpoint previously lacked pending-only guard (MDA-299 added pending-state guard, so re-review now rejected) and no correction UI/semantics.
  - C4 acceptance `Visible` unmet; no component/e2e tests (component tests now exist; browser/e2e absent).
  - C5 priority/overlap AUD-16 history page note.
- Live: `/equipment/review` has status tabs with counts, search/order/cursor paging, reviewed item details (reviewer name, note, time, linked model, history link); `/equipment/[id]` service history/audit page exists; backend review model enforces pending-state guard (MDA-299) and only pending can be decided.

### Restated problem
Review history visibility and tabs are delivered/tested, and reviewed-item details/history page are accessible. There is no recovery/reopen/change-decision workflow: once reviewed, the review is final via pending-only guard, with no explicit reason/audit path for correcting a mistaken model review. Whether to support reopen/correction (and how: immutable review history rows vs single-row update + audit, permissions/reason, state machine) needs product/architecture decision.

### Acceptance criteria
1. Pending/Approved/Rejected/All tabs with counts and reviewed item visibility (reviewer/note/dates/model) — PASS (Batch 74; `EquipmentReviewPage` 9 tests).
2. Backend supports review state fields/filter/audit and reviewer name resolution — PASS (`EquipmentOut`, `list_equipment` state filter, `equipment.model_reviewed` audit, `model_reviewed_by_name` in page).
3. Equipment history/audit view — PASS (`/equipment/[id]` page + `EquipmentHistoryPage` 4 tests; page links to equipment & service history).
4. Explicit reopen/change-decision path with mandatory reason and audit — DECISION NEEDED (`d-mda-297`; pending-only guard MDA-299 intentionally blocks re-review; no endpoint/UI/state semantics for reopen/correction).
5. Component tests — PASS (EquipmentReviewPage 9, ModelReviewForm 11, review actions 6, EquipmentHistoryPage 4 -> targeted **4 files, 30 passed**); authenticated browser/e2e NOT VERIFIED.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | Equipment model review fields on equipment row; audit table events for `equipment.model_reviewed` | Stores single current review state/note/reviewer/time; audit records decisions. | Reopen/correction history model (immutable decision rows vs audit-only) requires decision/migration if chosen |
| API / schemas / services | `backend/app/api_schemas/masters.py` EquipmentOut review fields; `services/masters.py` list_equipment state filter, review_equipment_model pending-state guard (MDA-299), reviewer name resolution, audit `equipment.model_reviewed`; `api/v1/masters.py` review/list/history routes | Only pending review can be decided; approved/rejected visible via list filters; no reopen/correct endpoint or reason semantics. | Reopen/correction API/state/permissions decision |
| Web dashboard | `dashboard/app/(app)/equipment/review/page.tsx` tabs/counts/search/order/cursor/reviewed details/history link; `dashboard/components/ModelReviewForm.tsx` pending decision form; `dashboard/app/(app)/equipment/[id]/page.tsx` service/audit history; `EquipmentHistoryPage.test.ts` | Review tabs show Pending/Approved/Rejected/All with counts/reviewer/note/dates/model; decided items show summary without decision form; history link/page shows audit/service history; no reopen/correct control. | Reopen/correct UI/action after decision; browser/e2e validation |
| Mobile | — | Android unaffected. | None |
| Tests / contracts / docs | `EquipmentReviewPage.test.ts` (9), `ModelReviewForm.test.ts` (11), `equipment/review/actions.test.ts` (6), `EquipmentHistoryPage.test.ts` (4); backend full suite | Targeted this session: **4 files, 30 passed**. Full dashboard 853 passed/1 pre-existing; full backend 632 passed/3 skipped (no code change). | Reopen/correction tests blocked; browser/e2e unavailable |

## Step 3. Options

1. **Accept history/tabs as PARTLY; record reopen/change-decision decision in `d-mda-297` (chosen).** No code change.
2. **Implement reopen/change decision now.** Requires deciding permissions (review roles), mandatory reason, whether reviewed decisions are immutable history rows (migration) or update row + audit, pending-only guard exception semantics, effect on linked equipment/model state and notes, concurrency/idempotency and tests; product/architecture decision needed.
3. **Add a generic edit/clear review button reusing review endpoint.** Backend pending-state guard rejects it; weakening guard silently would break MDA-299 audit/integrity; rejected without decision.
4. **Leave no recovery path and document finality.** Valid if product accepts final reviews; record via decision.

## Step 4. Recommend

- [x] Option 1 chosen: review history visibility, tabs and auditor/service history are live/tested; correction/reopen semantics need decision.
- [x] Buildable now: none remaining without state/history-architecture decision.
- [x] Human decision needed: `d-mda-297` — should reviewed equipment be reopenable/correctable; if yes define role permission, mandatory reason, immutable history vs current-row update, state transitions/audit, UI and tests; if no document finality. Coordinate AUD-16/DB-09 and MDA-299 pending guard.
- [x] Environment limitation: authenticated browser/e2e 390/768/1440px, PostgreSQL runtime, Android device not run.

## Step 5. Independent review

- Reviewer: self-review (no sub-agent spawned); re-read MDA-297 verdict, review page tabs/details, equipment history page, backend review guard/list filter and tests.
- Failure mode 1: claiming reopen/correction exists — explicitly DECISION; backend pending guard blocks and no UI; handled.
- Failure mode 2: history visibility incomplete — tabs Pending/Approved/Rejected/All + counts, reviewer name/note/dates, history link/page and audit view verified; tests pass; handled.
- Failure mode 3: tests stale — ran 4 files 30 passed; handled.
- Permissions/scope/PII unchanged (no code change; MODEL_REVIEW_ROLES/equipment history scope unchanged). Verdict: **APPROVE** for PARTLY.

## Step 6. Impact analysis and dry run

- Callers/consumers: `/equipment/review`, `/equipment/[id]`, backend equipment list/review/history; no change this task.
- Normal case: reviewer sees pending queue/counts, decides; reviewed item appears in Approved/Rejected/All tabs with note/reviewer/date/model; equipment history page shows service/audit events; decided items show summary not form.
- Edge case: stale/concurrent review on already-decided item is rejected by pending guard; history page handles missing/404 sections gracefully.
- Unauthorized: review/admin/history gates unchanged; no new actions.
- Rollback: no code change.

## Step 7. Implement and validate

- No code change.
- Ran dashboard `npx vitest run components/EquipmentReviewPage.test.ts components/ModelReviewForm.test.ts "app/(app)/equipment/review/actions.test.ts" components/EquipmentHistoryPage.test.ts` -> **4 files, 30 passed**.
- Same-session full suites: full dashboard **853 passed, 1 failed** (pre-existing `admin/models/actions.test.ts` only); full backend **632 passed, 3 skipped**.
- Acceptance: AC1 PASS, AC2 PASS, AC3 PASS, AC4 DECISION, AC5 tests PASS / browser NOT VERIFIED.
- Not run: authenticated browser/e2e 390/768/1440px, PostgreSQL runtime, Android device.

## Step 8. Commit the code

- No code commit: verification/record-only; tracker commit field left unchanged (blank).

## Step 9. Record, verify, commit

- Update only MDA-297 CSV row: status remains `Partly fixed`, batch `Batch 137`, commit unchanged blank, append Batch 137 verification.
- Append `d-mda-297` decision entry to decisions-needed.md.
- Append Batch 137 to remediation-progress.md; ledger row 50 -> PARTLY / Batch 137 / commit none / attempts 1.
- Re-read CSV: 522 rows, 11 columns, same order, CRLF; only MDA-297 row changed.
- Commit docs; resume task 51, MDA-298, batch 138.
