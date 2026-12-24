# Task 3 — MDA-248 (workbook row 392, G06, priority P1)

## Step 1. Understand

### Source evidence
- CSV row 392: `MDA-248, 392, G06, P1, Partly confirmed, g06-decisions, Role: inventory_user cycle counts`, prior status `Partly fixed`, batch blank, commit blank, note: "Scanner/save fixes (Batches 2/6), count audit history, approver pre-check and traceability delivered (Batch 11); blind-off restricted to system_admin delivered in Batch 83/MDA-250 (server + UI); location-scoped visibility remains a decision (IU-103)."
- `docs/qa-review/review_results.jsonl` MDA-248 (recorded before Batches 83/MDA-250 and later G06 fixes):
  - C1 (Confirmed): `inventory_user` works today for the full cycle-count lifecycle (create/start/count/submit/cancel/recount) and can approve other users' variance adjustments.
  - C2 (Confirmed): `inventory_user` can view all locations' sessions; location-scoped visibility is an open policy item `d-iu-103`.
  - C3 (Confirmed): scanner loop (B-1) and silent save loss (B-3) gaps exist.
  - C4 (Partly confirmed): cannot approve own adjustments by design (`SELF_APPROVAL_FORBIDDEN`); cannot see own is overstated — pending/own material movements are viewable, only decision is blocked.
  - C5 (Confirmed): `inventory_user` could switch off blind count despite MW-20 "configurable by inventory lead" — no role/policy gate existed at review time.
  - C6 (Confirmed): no other-approver warning.
  - C7 (Confirmed): no audit panel on count detail.
  - C8 (Confirmed): 200-material cap on picker.
  - C9 (Decision needed): policy decision required on who may switch blind off; acceptance "Policy tested" unmet at review time.
  - C10 (Confirmed): backend tests exercised `inventory_user` lifecycle, second-user approval and self-approval denial, and showed `inventory_user` creating blind-off count.
  - Corrected feedback demanded: confirm PO blind-off policy, enforce server-side, expose control only to permitted roles, audit policy, add backend role/policy and component tests; fix linked P0 scanner/save defects; add approver pre-check warning, History panel with audit allowlist, server-backed >200 material picker; correct own-adjustment wording to cannot approve (view allowed).
  - Open questions at review time: blind-off policy; whether inventory_user count visibility should be location-scoped; wording; policy tests.
- Related rows: `MDA-250` is `Fixed`, Batch 83 (`cd423d7`? tracker commit blank in previous print; note documents blind-off + admin recovery and tests). `MDA-210/211/216/217/220/221/225/232/234/237/239/241` are linked fixes; `IU-103` is already `Decision needed — parked` (Count location scoping, awaiting PO/security/product decision, no code change started).

### Restated problem
At review time, the `inventory_user` cycle-count role walkthrough exposed policy ambiguity (who can disable blind count), linked UX defects (scanner/save/approver warning/audit/material paging), and a separate open location-scoping question. The question now is whether all implementable prongs and policy tests for MDA-248 are live, leaving only the already-parked separate decision IU-103 for location scoping, so the row can be closed as Fixed without hiding the open decision.

### Acceptance criteria (derived from source feedback)
1. Blind-count policy is decided and tested: only permitted role(s) may create/start a non-blind count or linked recount; default blind remains on; server rejects non-permitted roles; UI hides/locks the toggle; audit captures policy-related blind setting.
2. Leading `inventory_user` lifecycle and second-approver enforcement work, including own-adjustment approval denial and correct wording (view allowed, approve denied).
3. Linked gaps are fixed: scanner loop, silent save loss, other-approver pre-check warning, count detail History/audit panel with allowlist, server-backed material picker beyond 200 materials.
4. Location-scoped count visibility remains visible as a separate decision if not decided; no policy is invented in code.

## Step 2. Trace the code

| Layer | Files and lines | Current behaviour | Gap |
|---|---|---|---|
| Roles / auth | `backend/app/api/deps.py:30` `INVENTORY_ROLES` includes `inventory_user`, `master_data_admin`, `system_admin`; `require_inventory` `:447-449`; all count routes `backend/app/api/v1/inventory.py:1273-1530` use `require_inventory`. Dashboard pages/actions require `requireRole(INVENTORY_ROLES)` and guards test it (`dashboard/infrastructure/dashboard-guards.test.ts:102-104`; `CycleCountPages.test.ts` role UI tests). | `inventory_user` has full lifecycle create/start/count/submit/cancel/recount; admin-close is system_admin; no location scoping (`services/inventory.py:9535` `get_count_session`, `:9541` `list_count_sessions` no actor/location restriction). | Lifecycle/prong works as approved; location scoping is the separate parked decision `IU-103`/`d-iu-103`. |
| Policy: blind-off / self-approval | Backend `backend/app/services/inventory.py:8716-8734` rejects `blind_count=false` unless actor has `BLIND_COUNT_OFF_ROLE_CODES` (`system_admin`) with `403 BLIND_COUNT_FORBIDDEN`; `test_mda250_admin_recovery_blind_policy.py:170-246` covers non-admin create/recount denied, default blind allowed, system_admin non-blind allowed, non-admin blind recount allowed. Self-approval denied `services/inventory.py:5554` `SELF_APPROVAL_FORBIDDEN`; `test_mw20_cycle_counts.py:541-545` covers it, second-user approval `:547+`. Dashboard `new/page.tsx:24` passes `canDisableBlind = session.roles.includes("system_admin")`; `CycleCountCreateForm.tsx:248,565-591` disables/locks blind control for non-admins and emits hidden blind value; `CycleCountPages.test.ts:634-713` asserts non-admin lock, admin toggle, non-admin non-blind recount block. Own-adjustment wording `page.tsx:130-132` and `CycleCountSheet.tsx:1557,1969` says submitter cannot approve own variance adjustments / another inventory user must approve. | Blind-off policy decided (system_admin only, grounded in DEC-01 four-eyes/ownership per Batch 83), enforced server-side and UI, audit records `blind_count`, tests exist; self-approval constraint enforced and wording corrected. | None for the policy acceptance; "inventory lead" role was rejected in favour of system_admin policy, documented in Batch 83/MDA-250. |
| Linked UX: scanner/save, approver warning, audit, material paging | `CycleCountSheet.tsx`: scanner-first queue/wedge handling and focus (`:252,383,600-654`), autosave/per-line handling; `CycleCountSheet.test.ts:478-790` scanner/recovery tests; `other_approver_available` warning in submit dialog/result (`CycleCountSheet.tsx:1607-1613,1972-1977`; `CycleCountSheet.test.ts:791-860`; backend `test_mw20_cycle_counts.py:1153-1193`); count detail History panel `[id]/page.tsx:54-152` fetches `/v1/audit/entities/stock_count_session/{id}`; audit allowlist `services/inventory.py:7143` `AUDIT_INVENTORY_ENTITIES` includes `stock_count_session` (`:7151`), tests `test_mw20_cycle_counts.py:1195+`; material picker pages `/v1/materials` cursor up to 100 pages `new/page.tsx:41-74` (MDA-237/IU-108) tested in `CycleCountPages.test.ts` (material 201+ selectable). | Scanner/save fixes, approver pre-check, History panel/allowlist, and >200 material paging are live and test-covered (Batches 2/6/11 + later). | None confirmed this session; location scoping untouched and parked under IU-103. |

### Evidence commands run this session (current HEAD `43937a4`, no code changes for task)
- Backend: `python -m pytest tests/test_mda250_admin_recovery_blind_policy.py tests/test_mw20_cycle_counts.py -q` → **17 passed** (15.03s, 2 dependency deprecation warnings); `test_mw20_cycle_counts.py` alone 14 passed in Task 2 run.
- Dashboard: `npx vitest run components/CycleCountPages.test.ts components/CycleCountSheet.test.ts app/(app)/inventory/cycle-counts/actions.test.ts lib/cycle-counts.test.ts infrastructure/dashboard-guards.test.ts` → **5 files, 129 tests passed** (2.12s).
- No decision exists for `d-iu-103` in repo (tracker row IU-103 remains `Decision needed — parked`, no code change started); no new decision is needed for blind-off because Batch 83/MDA-250 recorded system_admin policy.

## Step 3. Options

1. **Option A — close MDA-248 as `Fixed`, no code change (recommended).** All implementable prongs of the role walkthrough are live and test-covered: blind-off policy decided and tested server/UI, lifecycle/self-approval enforced, scanner/save/approver warning/audit/material paging fixed. Keep the separate location-scoping decision explicitly tracked under `IU-103` (`Decision needed — parked`), noting it is not silently decided by closing MDA-248. Pros: accurate acceptance "Policy tested" now met; removes stale duplicate gate from loop worklist; no code risk. Cons: `inventory_user` still sees all locations; this is a disclosed open decision (`IU-103`), not a hidden regression.
2. **Option B — mark `Decision needed — parked` (MDA-248 itself).** Would treat remaining location-scoping question as blocking the whole row. Cons: duplicates already-parked `IU-103`, and hides that the specific policy deliverable and all code prongs are complete/tested; however could be chosen if location scoping is considered part of MDA-248's acceptance.
3. **Option C — implement location-scoped visibility now.** Not allowed without PO/security policy: requires defining user-location assignment/authority model, scope rules for create/list/detail/start/submit/cancel, and coordination with transfer/receipt visibility (IU-065/093/095); existing schema/RBAC does not define assignment. Would invent policy.
4. **Option D — leave status `Partly fixed` with no code change.** Honest only if an identified buildable prong remains; none confirmed. If location scoping is viewed as part of this row, Option B is more truthful than leaving stale Partly fixed.

## Step 4. Recommend

- [x] Option A chosen: **`Fixed` outcome with no code change**, preserving `IU-103` as the explicit open decision for location-scoped count visibility.
- [x] Listed **buildable now**: nothing left for identified concrete prongs; targeted backend 17 and dashboard 129 tests pass; no API/contracts change.
- [x] Listed **needs a human decision**: location-scoped cycle-count visibility (`IU-103` / `d-iu-103`) remains parked pending PO/security/product; not newly decided here. Browser/Playwright and PostgreSQL runtime remain unavailable.

## Step 5. Independent review

- Independent reviewer (`ses_d55f3d8c7ffeVRWbLSX8FiCuv3`) returned **APPROVE** on closing MDA-248 as `Fixed` (no code change), conditional on the closure note explicitly retaining the `IU-103`/`d-iu-103` pointer so location-scoped visibility is not hidden. No `applies` failure modes.
- Failure modes checked as **handled**:
  - Closing Fixed could hide unresolved C2 location visibility: `get_count_session` (`services/inventory.py:9535`) and `list_count_sessions` (`:9541`) still have no actor/location scoping and no user-location assignment model exists; this remains separately tracked in CSV row `IU-103` (`Decision needed — parked`) and is explicitly cited in the closure note. Implementing scoping now would invent policy.
  - Blind-off enforcement: `create_count_session` (`services/inventory.py:8716-8734`, role constant `:143` `BLIND_COUNT_OFF_ROLE_CODES = {system_admin}`) rejects non-admin `blind_count=false` with `403 BLIND_COUNT_FORBIDDEN`; recounts inherit/reject mismatch (`:8667-8675`); no update path can alter `blind_count`; UI toggle is locked/emits hidden on for non-admins (`CycleCountCreateForm.tsx:248,565-591`; `new/page.tsx:24`; `actions.ts:88-113`); admin-close is `require_system_admin` (`api/v1/inventory.py:222-228`). Minor nuance: `start_count_session` (`:8834`) has no blind/role check, so a non-admin could start a non-blind draft explicitly created by a system_admin without `start:true`; this is not a blind switch-off bypass and the dashboard always sends `start:true` on create. Noted as optional wording/hardening elsewhere, not a blocker for MDA-248.
  - Audit History scope: `/v1/audit/entities/{entity}/{entity_id}` requires `require_inventory` (`api/v1/audit.py:128-171`), limits `global_scope=False` callers to `AUDIT_INVENTORY_ENTITIES` (`services/inventory.py:7143-7157,7652-7659`) which includes `stock_count_session`; `website_admin` denied. All inventory roles can read count history for any count, consistent with existing global count visibility tracked in IU-103; no new cross-role leak.
  - Own-adjustment wording/rule: `SELF_APPROVAL_FORBIDDEN` (`services/inventory.py:5554`; count submit sets `submitted_by=actor.id` `:9319`); wording now says cannot approve own adjustments while viewing remains allowed (`cycle-counts/page.tsx:131-132`; `CycleCountSheet.tsx:1263,1557`); tested `test_mw20_cycle_counts.py:541-547`.
  - Material picker: `new/page.tsx:41-74` cursor-pages `/v1/materials` up to 100×200 rows; material 201+ selectable test `CycleCountPages.test.ts:397-438`. Residual 100-page ceiling (>20k materials) is a non-blocking scale edge.
- Acceptance criteria:
  - Policy decided/tested: **MET** — system_admin-only blind-off documented in Batch 83/MDA-250, enforced server-side and via UI, audited via `blind_count` audit events (`test_mw20_cycle_counts.py:435-445`), tested `test_mda250_admin_recovery_blind_policy.py:170-246`, `CycleCountPages.test.ts:634-713`, `lib/cycle-counts.test.ts:508-511`.
  - Lifecycle / self-approval / wording: **MET** — `INVENTORY_ROLES` includes `inventory_user` (`deps.py:30`); count lifecycle routes except admin-close gated `require_inventory` (`api/v1/inventory.py:1273-1530`); tests `test_mw20_cycle_counts.py:251,448+,541-547`.
  - Linked gaps: **MET** — scanner/save tests `CycleCountSheet.test.ts:478-790`; approver pre-check `CycleCountSheet.tsx:1607-1613,1972-1977` + tests `:791-860` + backend `test_mw20:1153-1193`; History panel `[id]/page.tsx:54-152` + allowlist `services/inventory.py:7143-7157` + backend test `:1195+` (no dedicated component test for the History panel; backend/route behaviour covered); material 201+ paging as above.
  - Location decision surfaced: **MET conditional on note retention** — IU-103 remains parked; closure note explicitly cites it.
- Root cause vs symptom: blind-off gap was undecided role policy + missing server-side gate, fixed at the root (policy, server enforcement, UI, audit, tests); self-approval wording and linked UX gaps were fixed at component/endpoint roots; location visibility is a distinct RBAC/scope root already isolated in IU-103.
- Permission/scope/PII: all dashboard count pages/actions use `INVENTORY_ROLES` (admin-close `SYSTEM_ADMIN_ROLES`); backend `require_inventory` resolves real active actors via `require_actor` with no service-kind bypass; audit history allowlist role-gated; no new PII/scope surface from closing row.
- Edge cases: non-admin blind recount allowed/remains blind; non-admin recount of non-blind denied; admin close idempotent/reasoned/stock-unchanged; missing actor fails closed; pre-Batch-83 existing rows remain operable/cancelable/closeable; Android no cycle-count consumer.
- Backward compatibility: no code/schema/API/migration change; only docs/tracker updates at HEAD `43937a4`. Reviewer verified findings statically; targeted tests were run by implementer this session.

## Step 6. Impact analysis and dry run

- No runtime/code change; tracker/progress/ledger/task/decisions docs only.
- Closing MDA-248 does not change role gates, blind-count behavior, lifecycle, audit, or contract surfaces. Existing API-created non-blind drafts/system_admin closed recovery remain intact.
- Residual open policy explicitly preserved: IU-103 remains `Decision needed — parked`; loop-state decisions-needed records `d-iu-103` as referenced/parked, not newly decided.

## Step 7. Implement and validate

- Implementation: no code change; verification-only closure on the already-delivered Batch 83/MDA-250 policy and earlier G06 fixes.
- Validation run this session at HEAD `43937a4`:
  - Backend: `python -m pytest tests/test_mda250_admin_recovery_blind_policy.py tests/test_mw20_cycle_counts.py -q` → **17 passed** (15.03s).
  - Dashboard: `npx vitest run components/CycleCountPages.test.ts components/CycleCountSheet.test.ts app/(app)/inventory/cycle-counts/actions.test.ts lib/cycle-counts.test.ts infrastructure/dashboard-guards.test.ts` → **5 files, 129 tests passed** (2.12s).
- Acceptance criteria: 1–3 MET, with IU-103 pointer retained per review; not run/unavailable: authenticated browser/Playwright, PostgreSQL runtime.

## Step 8. Commit the code

- No code commit (validation/closure only); tracker `commit` field remains blank.

## Step 9. Record, verify, commit

- Tracker row `MDA-248` (row 392): status `Fixed`, batch `Batch 90`, commit unchanged (blank), note appended preserving prior note and citing IU-103/d-iu-103 as separate parked decision.
- Progress log: Batch 90 entry appended.
- Ledger row 3 updated to `FIXED`, batch 90, commit `none`, attempts 1.
- `decisions-needed.md`: append concise referenced-decision entry for `d-iu-103` (pre-existing parked decision) without claiming a new decision or code change.
- CSV validation: 522 rows × 11 columns, original order, CRLF, only intended row changed.
- Commit 2: `docs(qa): record MDA-248 batch 90` (docs-only closeout; tracker, progress, ledger, task file, decisions-needed).
