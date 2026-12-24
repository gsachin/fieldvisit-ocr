# Task 2 — MDA-235 (workbook row 379, G06, priority P1)

## Step 1. Understand

### Source evidence
- CSV row 379: `MDA-235, 379, G06, P1, Partly confirmed, g06-build-lifecycle, B-4 draft unreachable`, prior status `Partly fixed`, batch blank, commit blank, note: "Preview/line count and review delivered; draft-vs-immediate-start model and dead draft UI remain decision-gated under MDA-221/d-mda-221."
- `docs/qa-review/review_results.jsonl` MDA-235:
  - C1 (Confirmed): `createCountAction` always sends `start: true`, so the dashboard never creates a draft session.
  - C2 (Confirmed): UI still implements draft state — list `Draft` status filter, `CycleCountSheet` draft panel with `Start count`, and draft-related list rendering — unreachable from dashboard creation.
  - C3 (Confirmed): no scope/line-count preview before the snapshot is taken at start.
  - C4 (Confirmed): backend supports both paths — `StockCountCreate.start` defaults false (draft) and starts only when `start` is true.
  - C5 (Decision needed): resolving "draft unreachable" requires a PO decision between the draft-then-start model and immediate-start model, removing the dead one; no decision is recorded.
  - C6 (Confirmed): acceptance outcome "Resolved per decision" is unmet; workbook row coverage Partly / unclear, review comment "Draft decision".
  - C7 (Confirmed): no dashboard component/e2e test for draft creation/Start panel; backend `test_mw20_cycle_counts.py` covers API semantics.
  - C8 (Confirmed): duplicate of MDA-221 (P0 Partly confirmed); preview duplicate MDA-206 (P2 Fixed Batch 12 `cd423d7`).
- Related rows: `MDA-221` is still `Decision gate — P0` in the tracker; `MDA-206` is `Fixed`, Batch 12, commit `cd423d7` ("Backend POST /v1/inventory/counts/preview and setup form show pre-flight material/line count before starting").

### Restated problem
The dashboard setup form now shows a server-computed pre-flight review (location, scope, counting mode, material/line counts) and immediate start works; earlier MDA-221 recount title/lock/bad-`?previous=` gaps are also fixed in the tree. What remains is the unrecorded product decision named by the issue: dashboard creation always uses immediate start (`start: true`) while the draft lifecycle/UI/filter remain for drafts created through the API, and there is no recorded PO choice between the draft-then-start model and the immediate-start model (or the fate of the Draft UI/filter and API draft path).

### Acceptance criteria (per source issue)
1. A recorded PO decision chooses one setup model: draft-then-start or immediate-start with computed preview.
2. The dashboard creation/start flow is consistent with the chosen model; the unchosen model's dead UI/filter is removed or explicitly scoped.
3. The pre-flight review/line counts and recount behavior remain intact (already delivered for MDA-206/MDA-221 implementable prongs).
4. Outcome recorded as "Resolved per decision" only after the model decision exists.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Database / migrations | `backend/app/db/models/inventory.py` `StockCountSession` (`status` supports `draft`), no model change in issue scope. | Draft and in-progress rows are persistable and all API-created drafts remain valid rows. | No schema gap; removing draft capability would need a data/API decision. |
| API / schemas / services | `backend/app/api_schemas/inventory.py:777-788` `StockCountCreate.start: bool = False`; `backend/app/services/inventory.py:8708-8759` `create_count_session` creates `status="draft"` (:8742) and only calls `_start_count_session` when `payload.start` (:8749-8756). `backend/app/api/v1/inventory.py:1324-1410` `list_inventory_counts`, `POST /inventory/counts/preview` (:1351-1361), `GET /inventory/counts/{id}` (:1364-1376), `POST /inventory/counts/{id}/start` (:1379-1397), line update (:1400-1410) all gated `require_inventory`; `preview_count_scope` services `:8678`; `start_count_session` `:8834`. | Backend deliberately supports both draft creation and immediate start, plus a preview endpoint and `/start`. | No backend/API gap; inability to pick model is product policy, not backend. |
| Web dashboard | `dashboard/app/(app)/inventory/cycle-counts/new/page.tsx:137-156` renders review/recount title; `components/CycleCountCreateForm.tsx:78-144` loads `previewCountSetupAction`; preview panel `:594-666` shows Location, Scope, Counting mode, Lines to be created and review checkbox; submit `:677-695`. `actions.ts:63-143` `createCountAction` posts `/v1/inventory/counts` with `start: true` (:101-104), redirects to detail (:141-142); `previewCountSetupAction` `:145-206`; `startCountAction` `:208-238`. `lib/cycle-counts.ts:23-31` `COUNT_STATUS_OPTIONS` still includes `{ value: "draft", label: "Draft" }` rendered at `page.tsx:164-176`; list draft handling `page.tsx:338-343`; `components/CycleCountSheet.tsx:719-732` `handleStart` calls `startCountAction`; draft panel `:1104-1145` with `Start count` button. | Preview and recount lock are live. Dashboard still cannot create a draft (always `start:true`); Draft filter/draft panel/Start button remain reachable only for API-created or pre-existing draft sessions. | **Decision gap:** choose and document draft-then-start vs immediate-start model and the fate of Draft UI/filter; then make flow consistent (no dead model). |
| Mobile / Android | `android/` has no `inventory/counts` API usage (`grep -rn "inventory/counts\\|cycle.count\\|stock.*count" android` found only unrelated material-form test strings); Android capture flows do not consume cycle-count draft sessions. | No Android consumer of draft/start path. | None; no Android change expected regardless of model. |
| Tests / contracts / docs | Backend `backend/tests/test_mw20_cycle_counts.py` covers draft create (:281), start (:287-309), recount draft (:597-607), cancel (:925-945), preview; run this session **14 passed**. Dashboard `components/CycleCountPages.test.ts` (15), `components/CycleCountSheet.test.ts` (25), `actions.test.ts` (14), `lib/cycle-counts.test.ts` (16) — run this session **70 passed**; `actions.test.ts:124-161` asserts `start:true`; `CycleCountPages.test.ts:80-82` includes a draft row; `dashboard-guards.test.ts:102-104` gates create/start actions to `INVENTORY_ROLES`. | Preview, recount, and start-action tests pass, but no dashboard test asserts a dashboard-created draft or a draft Start panel; tests currently encode both paths as live. | Decision must precede test/behaviour changes; parking records the gate with evidence. |

### Evidence commands run this session
- Backend: `cd backend && .../fieldvisit-venv312/bin/python -m pytest tests/test_mw20_cycle_counts.py -q` → **14 passed** (13.23s, 2 dependency deprecation warnings).
- Dashboard: `cd dashboard && npx vitest run components/CycleCountPages.test.ts components/CycleCountSheet.test.ts app/(app)/inventory/cycle-counts/actions.test.ts lib/cycle-counts.test.ts` → **4 files, 70 tests passed** (2.06s).
- No decision record: searched `docs/` for `d-mda-221`, `model A`, `model B`, `immediate-start`; only remediation/audit docs and decision-backlog notes exist. `docs/qa-review/loop-state/decisions-needed.md` has no MDA-235/MDA-221 entry yet. `docs/build-brds/01_Dashboard_BRD_v1.0.md` has no cycle-count draft/immediate model rule; the Materials PO+UX spec lists cycle counts (`MW-20`) as a deferred story (`S13`) without prescribing draft vs immediate start.

## Step 3. Options

1. **Option A — record Decision needed and park (recommended).** Keep the live preview/recount improvements and current dashboard immediate-start behaviour; do not delete the draft backend/UI or switch dashboard creation to `start:false` without a PO choice. Append the explicit model question and options to `docs/qa-review/loop-state/decisions-needed.md`; update tracker row to `Decision needed — parked` with Batch 89 and no code commit. Pros: no invented product policy, no dead-code removal that could hide API-created drafts or break API consumers, no untested workflow switch. Cons: acceptance "Resolved per decision" remains open until PO decides; the `Draft` filter and `CycleCountSheet` draft panel remain present but reachable only via API-created drafts.
2. **Option B — choose immediate-start and delete draft UI/filter.** Keep `start:true`, remove/relabel the Draft list filter and the `Draft count` panel/`Start count` button (and possibly decide API draft path fate). Pros: matches current dashboard creation and removes unreachable UI. Cons: makes the product choice unilaterally; removing the filter would hide API-created drafts and `startCountAction` remains test-covered; API draft creation still exists unless backend changes, leaving an inconsistent or dead API path.
3. **Option C — choose draft-then-start.** Change `createCountAction` to send `start:false`, redirect to the detail page draft panel where the user reviews and starts; keep Draft filter. Pros: makes draft UI/filter reachable and preserves the review step. Cons: changes the primary setup flow to two-step without PO approval; preview panel currently says "Start count" and setup already has a review checkbox; requires updating tests and may affect idempotency/retry UX.
4. **Option D — implement both via a user toggle.** Adds product surface/choices not requested and contradicts the issue instruction to pick one model and remove the dead one.

## Step 4. Recommend

- [x] Option chosen: **Option A — `Decision needed — parked` (Batch 89, no code change)**.
- [x] Listed **buildable now**: none for the blocking prong; already delivered preview/recount/previous-blocking changes remain untouched and verified by targeted backend/dashboard tests. The remaining change is gated on a PO/UX product model choice.
- [x] Listed **needs a human decision**: choose model A (draft-then-start: dashboard creates draft, preview/review, then Start count via existing `/start`/panel/status filter) vs model B (immediate-start with computed preview before submitting `start:true`); decide whether Draft status filter/draft panel/`startCountAction` remain for API-created drafts or are removed; if removed, decide API draft path fate. Recorded in `docs/qa-review/loop-state/decisions-needed.md` as `d-mda-221`/MDA-235. Browser/Playwright and PostgreSQL runtime remain unavailable.

## Step 5. Independent review

- Independent reviewer (`ses_d55f86147ffep8dxA5aMApOGdt`) returned **APPROVE** on the decision-needed park recommendation. No `applies` failure modes.
- Failure modes checked as **handled**:
  - Parking must not falsely close the P1: tracker uses `Decision needed — parked`, not `Fixed`; acceptance 4 remains unmet until a PO decision exists.
  - Unilaterally deleting the Draft UI/filter would hide or strand API-created draft rows, which remain operable via list filter, draft panel and `startCountAction`.
  - Switching `createCountAction` to `start:false` would unilaterally choose draft-then-start and change the tested immediate workflow (`actions.test.ts:141,161`).
  - Preview/recount regressions from parking: code and targeted tests confirm the preview endpoint/form and recount title/lock/previous-blocking remain live and unchanged.
  - Permission/scope: dashboard count pages/actions require `INVENTORY_ROLES`; backend `require_inventory` resolves the actor and fails closed (`401 ACTOR_REQUIRED`) with no service-mode role bypass; preview returns only location/scope/material/line counts, not expected quantities or variances, so blind-count secrecy is not weakened.
- Acceptance criteria:
  - AC1 recorded PO decision: **NOT MET / decision genuinely required**. No decision record exists; `open-items.md:205` and `remediation-plan.md:35,47` name the G06 setup model as a PO/UX decision; BRD v1.0 has no cycle-count draft/immediate rule; MW-20 draft wording is compatible with either model; DEC-01/04 cover adjustment approval, not setup.
  - AC2 consistent dashboard flow / unchoosen UI scoped: **NOT MET, blocked on AC1**. Current state is usable for API-created drafts but still inconsistent with the issue's "remove the dead one" demand until the model and API-draft fate are recorded.
  - AC3 pre-flight review/line counts and recount behavior intact: **MET now and preserved by parking** (backend preview endpoint/service, form review/confirmation gate, recount title/locks, bad-`?previous=` blocking).
  - AC4 outcome "Resolved per decision": **NOT MET; cannot honestly be marked resolved**. `Decision needed — parked` with explicit decision record is the accurate status.
- Correction applied from review: `CycleCountSheet.test.ts` has no draft-panel-specific test; draft row/filter rendering is covered in `CycleCountPages.test.ts`, draft status/helpers in `lib/cycle-counts.test.ts`, and `start:true` payloads in `actions.test.ts`. C7's core point (no dedicated dashboard-created draft/draft Start panel test) remains true.
- Edge cases verified: API-created/existing drafts stay usable; Android has no cycle-count consumer; BFF/service callers resolve actors and enforce inventory roles; null/empty setup validates; non-admin blind-off is blocked server-side (`BLIND_COUNT_FORBIDDEN`); recount locks location/scope/blind server-side.
- Root cause recorded: unrecorded product-model decision plus historical implementation of both lifecycle paths without a governance gate. Parking records the gate accurately but does not resolve it; only PO decision plus consistent implementation/tests can.

## Step 6. Impact analysis and dry run

- No code, API, schema, migration, contract, component, action or test change; behavior is exactly the current tree.
- Existing preview/line count and recount fixes are preserved.
- API-created draft rows can still be listed, filtered as Draft, opened, started via the draft panel/`startCountAction` (where allowed), and cancelled; no existing consumer is broken.
- Dashboard-created counts still start immediately after the reviewed setup; `createCountAction` still sends `start:true`.
- Rollback: docs-only; reverting the record commit restores tracker/progress/ledger/task/decisions state with zero runtime impact.

## Step 7. Implement and validate

- Implementation: no code change (decision-gated). Recorded explicit decision request in `docs/qa-review/loop-state/decisions-needed.md`.
- Targeted validation run this session:
  - Backend: `python -m pytest tests/test_mw20_cycle_counts.py -q` → **14 passed**.
  - Dashboard: `npx vitest run components/CycleCountPages.test.ts components/CycleCountSheet.test.ts app/(app)/inventory/cycle-counts/actions.test.ts lib/cycle-counts.test.ts` → **70 passed**.
- Acceptance criteria recorded: AC1/AC2/AC4 blocked on PO decision; AC3 pass and preserved.
- Not run/unavailable: authenticated browser/Playwright and PostgreSQL runtime.

## Step 8. Commit the code

- No code commit (outcome `Decision needed — parked`); tracker `commit` field remains blank.

## Step 9. Record, verify, commit

- Tracker row `MDA-235` (row 379): status `Decision needed — parked`, batch `Batch 89`, commit unchanged (blank), note appended preserving prior note.
- Progress log: Batch 89 entry appended.
- Ledger row 2 updated to `DECISION`, batch 89, commit `none`, attempts 1.
- CSV validation: 522 rows × 11 columns, original order, CRLF, only intended row changed.
- Commit 2: `docs(qa): record MDA-235 batch 89` (docs-only closeout; tracker, progress, ledger, task file, decisions-needed).
