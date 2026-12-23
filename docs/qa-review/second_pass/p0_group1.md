# Second-pass verification — P0 group 1 (37 IDs)

**Verified at:** HEAD `55cb443e24a0a9b165d4cc18aa72c075e369be25` (branch `manual-qa-fix`), read-only.
**Inputs checked:** latest JSONL record per ID in `docs/qa-review/review_results.jsonl` (latest line wins for IU-003, IU-023, MDA-038, MDA-098), original workbook `docs/QA_564_bug_TODO_review.xlsx` (`Bugs` sheet rows), DOCX `docs/Enriched_QA_Regression_Backlog_v2.docx` entries, and live dashboard/backend source, tests, migrations and git history.
**Result:** 37/37 overall verdicts AGREE; 0 DISAGREE. All 37 are P0 in the DOCX and workbook. No app code, tests, TODOs, data, workbooks or JSONL were modified.

## Summary

- **AGREE: 37** — IU-003, IU-015, IU-023, IU-028, IU-035, IU-040, IU-041, IU-048, IU-055, IU-059, MDA-016, MDA-017, MDA-018, MDA-019, MDA-037, MDA-038, MDA-039, MDA-040, MDA-041, MDA-053, MDA-054, MDA-055, MDA-056, MDA-057, MDA-073, MDA-074, MDA-075, MDA-076, MDA-077, MDA-078, MDA-090, MDA-096, MDA-097, MDA-098, MDA-099, MDA-100, MDA-119.
- **DISAGREE: 0.** No overall verdict or claim verdict required reversal. One claim needs scope wording corrected (MDA-099 C2, see citation/evidence notes) without changing the Confirmed outcome.
- **P0 severity provenance:** DOCX marks IU-003/015/023/028/035/040/041/048/055 and MDA-090 as “proposed by consolidator, not stated by QA”; IU-059 as QA High retained P0 because another report rates the same defect P0; the remaining 27 IDs are “QA wrote P0”. The workbook `Priority` column is P0 for all 37. First-pass generally anchors P0 to the workbook/DOCX rather than inventing severity; that is acceptable, but the consolidator-proposed subset is not independently reproduced by either pass.
- **Citation/evidence errors found (none change a verdict):**
  1. MDA-099 C2 basis/evidence: says `centre/[id]/page.tsx` “omits version”; live page renders `v{centre.version}` in the PageHeader meta at `dashboard/app/(app)/centres/[id]/page.tsx:60`. The Record panel (`:160-177` area) omits it, and `/queue/[id]` omits version/last-approved. Also `CentreOut.approved_at` is line 164, not 166 (`backend/app/api_schemas/centres.py:160,164`).
  2. MDA-041 C2 basis: cites `serialize_model` at `services/masters.py:270+`; actual `serialize_model` is `backend/app/services/masters.py:200-211`.
  3. MDA-038 C5 basis: cites create-equipment Brand fallback at `:55`; actual expression is `backend/app/services/masters.py:484` (line 55 is `list_service_types`).
  4. MDA-098 `disproof_attempted`: says “contact verification none” for tests; its own C5 basis and live file have 7 tests in `backend/tests/test_centre_contact_verification.py:53-192` (probably meant dashboard tests none).
  5. Minor range drifts: IU-003 ledger empty state cited `1068-1084` but `EmptyState` is `:1074-1086`; IU-040 availability math cited `:6466-6480` but computed at `backend/app/services/inventory.py:6483-6496`; MDA-016 review page `dl` is `:118-135` and form `:136` (cited `117-133/134`); MDA-056 second approval call site is `services/tickets.py:384` with status set `:394-403` (cited `:421`, which is the audit event payload).
- **Shared-root handling:** first-pass correctly linked without silently closing: IU-015/023/035/040/041/048 (G04 preview/condition family; IU-023 keeps its unit-test acceptance, IU-040 the backend bucket defect); IU-055/059 (same `SupplierReceiptForm` fallback; IU-059 keeps regression-test acceptance); MDA-090/096/097/078 (G09 duplicate/readiness family); MDA-098/099 and MDA-100/076/077/083/095; MDA-039/040/041 vs MDA-031/032/034. No duplicate re-filing observed.

---

## G07 / G04 / G05 — Inventory and transfers

### IU-003 — Failed data loads shown as empty
- **First-pass overall:** Confirmed (C1–C4 Confirmed, C5 Not a bug).
- **Second-pass:** AGREE.
- **Key live evidence:** `dashboard/app/(app)/inventory/page.tsx:176-199` `Promise.allSettled` reads; `:201-224` error messages; `:226-230` rejected pending → `{items: [], next_cursor: null}`; `:247-262` rejected stock/ledger → empty arrays; `:266-281` lookup `catch` clears `locations`/`centres` with no warning; `:292-294` header “Record stock movement” always rendered; `:342-349`, `:619-630`, `:360-367` error banners; `:407-419` “No material movements waiting”; `:737-753` “No stock recorded yet.” + `Record stock movement`/`Add material` actions; `:1074-1086` “No ledger movements yet”. No named test forces these fetches to fail (dashboard tests are lib-only; e2e only `login-a11y.spec.ts`).
- **Notes:** Workbook row 4 P0 / G07 / `g07-build-inventory`; DOCX P0 is consolidator-proposed (not QA-stated). C2’s “include the header action in scope” is a scope-clarification point (header CTA is unconditionally rendered); first-pass open question already flags whether it must be hidden. Cited range `1068-1084` drifts from actual `1074-1086`.

### IU-015 — Misleading stock preview
- **First-pass overall:** Confirmed (C1–C4 Confirmed, C5 Partly confirmed).
- **Second-pass:** AGREE.
- **Key live evidence:** `dashboard/components/TransferWizard.tsx:125-131` `availabilityFor` exact material+location lookup; `:322-329` missing availability defaults to 0 and preview uses total `srcRow.available`; `:434-448` preview only when `srcRow || dstRow`, renders `available … → after dispatch ${Math.max(0, Number((srcAvailable - qty).toFixed(3)))}` with no shortfall branch or as-of timestamp. Server guard exists: `backend/app/services/inventory.py:3357-3378` raises `TRANSFER_SOURCE_INSUFFICIENT`; test `backend/tests/test_mw19_stock_transfers.py:395-456` exercises 409/no transfer.
- **Notes:** Workbook row 16 P0 (consolidator-proposed); overlaps IU-023/035/041 correctly preserved. First-pass correctly avoids implying over-available dispatch is accepted server-side.

### IU-023 — Preview clamps and hides
- **First-pass overall:** Confirmed (C1–C3 Confirmed, C4 Not a bug).
- **Second-pass:** AGREE.
- **Key live evidence:** Same `TransferWizard.tsx:434-448` clamp and `{srcRow || dstRow ? … : null}` hide; `:125-131`; `dashboard/lib/transfers.test.ts:10-135` has only 5 validation/error-mapping tests (no preview); `dashboard/tests/e2e/login-a11y.spec.ts` is the only e2e spec; `git log -- dashboard/components/TransferWizard.tsx` shows only `9bb5b8e`.
- **Notes:** Workbook row 24 P0; retained as separate ID for the DOCX acceptance “Unit tests for insufficient and both-rows-missing”. Correctly linked to IU-015 shared root cause.

### IU-028 — Recommendation: layout and preview first
- **First-pass overall:** Partly confirmed (C1/C2/C4/C5 Confirmed, C3 Blocked, C6 Not a bug).
- **Second-pass:** AGREE.
- **Key live evidence:** `dashboard/app/globals.css:1572-1579` shared 5-track `.ledger-head, .ledger-row`; `:1825-1838` `max-width:760px` hides header and sets 2-col rows; no transfer-specific ledger class or `data-label` in `dashboard/app/(app)/inventory/transfers/page.tsx:139-199` (7 headers/7 spans) or `transfers/[id]/page.tsx:203-255` (6 headers/6 spans); raw mixed-unit sums at `transfers/page.tsx:148-157,180-185` and `transfers/[id]/page.tsx:65-68,79-85`; preview behavior at `TransferWizard.tsx:322-329,434-448`.
- **Notes:** Workbook row 29 P0, coverage “Partly / unclear”. C3 Blocked for 390px scrollWidth without an authenticated browser is the correct disposition; no transfer-page component tests exist (`dashboard/lib/transfers.test.ts` covers helpers only).

### IU-035 — Preview/summary misleading incl. condition
- **First-pass overall:** Partly confirmed (C1–C3/C5–C7 Confirmed, C4 Blocked, C8 Not a bug).
- **Second-pass:** AGREE.
- **Key live evidence:** `TransferWizard.tsx:434-448` ignores `line.condition` and only uses `srcRow.available`; `:488-499` Dispatch summary shows only route + line count + stock-effect sentence; `:529-537` confirm dialog lists code/quantity/unit/condition but no per-unit totals. Backend `inventory.py:3343-3378` aggregates `requested_by_material` by material only and compares to total `available` (`stock_state_at_location` `:1920-1961`); dispatch posts condition and calls `_apply_balance_delta(..., signed_condition=True)` `:3474-3484`; `:4021-4077` adjusts `used_quantity += approved` without non-negative guard; test `test_mw19_stock_transfers.py:395-530` covers total-availability 409 and directional used bucket only.
- **Notes:** Workbook row 36 P0 (consolidator-proposed). C4 Blocked for exact QA-104 fixture is appropriate; arithmetic `2 + (-30) = -28` is deterministic from code. Correctly paired with IU-040.

### IU-040 — Condition bucket stock corruption
- **First-pass overall:** Confirmed (C1–C5 Confirmed, C6 Not a bug).
- **Second-pass:** AGREE.
- **Key live evidence:** `inventory.py:3343-3345` sums by material only; `:3357-3378` compares total `available`; `:1920-1961` available = `max(0, on_hand - proposed - held)`; `:3474-3484` dispatch delta with `signed_condition=True`; `:4021-4077` (used branch `:4062-4067`) no floor; availability serializes raw bucket values `:6483-6496,6528-6531`; `InventoryBalance` model `backend/app/db/models/inventory.py:615-672` and migrations `0020_inventory_balances.py`, `0026_inventory_condition.py` have no non-negative bucket constraint; `test_inventory_condition_buckets.py` has no transfer-overdraw test; `test_mw19_stock_transfers.py:395-530` no bucket-overdraw test.
- **Notes:** Workbook row 41 P0 (“highest data risk”, consolidator-proposed). P0 data-integrity justification is sound. First-pass correctly limits conclusion to code trace (no QA DB inspected for existing negative rows).

### IU-041 — Preview hides shortage/missing row
- **First-pass overall:** Confirmed (C1/C2 Confirmed, C3 Not a bug).
- **Second-pass:** AGREE.
- **Key live evidence:** `TransferWizard.tsx:125-131`, `:322-329`, `:434-448`; no shortage/blocking state, no missing-row rendering when both rows null; backend total guard `inventory.py:3357-3378`, condition-bucket gap per IU-040; no wizard component/e2e tests (`dashboard/lib/transfers.test.ts` helper-only; only `login-a11y.spec.ts`).
- **Notes:** Workbook row 42 P0; correct duplicate-umbrella classification with IU-015/IU-023; P0 consolidator-proposed.

### IU-048 — Recommendation: stock math and preview
- **First-pass overall:** Confirmed (C1–C5 Confirmed, C6 Not a bug).
- **Second-pass:** AGREE.
- **Key live evidence:** `TransferWizard.tsx:434-448` conditional preview/clamp and bucket-blind math; `:488-499` count-only summary; `:529-537` per-line confirm list without per-unit totals; `inventory.py:3343-3378,3413-3484,4021-4077,6483-6496`; `dashboard` grep for `allowed_actions` returns no matches (ApiError/transfer mapping drops them); backend tests `test_mw19_stock_transfers.py` have no condition-enforcement case.
- **Notes:** Workbook row 49 P0 (`g04-build-integrity`); correct umbrella for IU-035/040/041/042/018. P0 consolidator-proposed; no independent browser/DB run.

### IU-055 — Receipt preview uses wrong location
- **First-pass overall:** Confirmed (C1–C3 Confirmed, C4 Not a bug).
- **Second-pass:** AGREE.
- **Key live evidence:** `dashboard/components/SupplierReceiptForm.tsx:98-104` fallback chain `find(location_id===locationId) ?? find(default_location_id) ?? availability[0] ?? null`; `:106-114` preview label/projected; `:456-477` renders that row or generic unavailable text, no `on-hand 0 → projected = quantity` branch for missing selected location and no as-of timestamp. `dashboard/app/(app)/inventory/receipts/page.tsx:139-151` fetches availability by `material_id` across locations (`limit=200&include_inactive=true`).
- **Notes:** Workbook row 56 P0 (consolidator-proposed); linked to IU-059/MDA-151. Correct.

### IU-059 — Gap: preview bug
- **First-pass overall:** Confirmed (C1/C2 Confirmed, C3 Not a bug).
- **Second-pass:** AGREE.
- **Key live evidence:** Same `SupplierReceiptForm.tsx:98-104,456-477`; `git log -- dashboard/components/SupplierReceiptForm.tsx` = only `9bb5b8e`; `dashboard/vitest.config.ts:3-13` node-env + `domain/application/infrastructure/lib` includes only; `dashboard/lib/supplier-receipts.test.ts:25,115` helper-only describes; no test references `SupplierReceiptForm` (only guard-map reference to inventory page); e2e only `login-a11y.spec.ts`.
- **Notes:** Workbook row 60 P0; DOCX notes QA wrote High, kept P0 because another report rates the same defect P0. Acceptance “Regression test added.” correctly unmet. Same root cause as IU-055, fix once.

---

## G10 — Equipment model review

### MDA-016 — Model review without nameplate photo
- **First-pass overall:** Confirmed (C1/C3 Not a bug / positive premise, C2 Confirmed).
- **Second-pass:** AGREE.
- **Key live evidence:** `dashboard/app/(app)/equipment/review/page.tsx:10-14,67-75,118-136` shows only title/kv/form; `dashboard/components/ModelReviewForm.tsx:21-62` labels/selects/note only; no `nameplate_attachment_id`, `<img>`, `/api/attachments/`, full-size link or “No nameplate photo” state. Backend field: `backend/app/api_schemas/masters.py:84,100`; `backend/app/services/masters.py:330-345` `_nameplate_attachment_id`, `:342-368` `serialize_equipment`; access: `backend/app/api/v1/submissions.py:43-91,318-365` and `dashboard/app/api/attachments/[id]/route.ts:15-25` (getSession + `hasRole(INTERNAL_ROLES)` + actor forwarded); test `backend/tests/test_masters.py:188-220` exists.
- **Notes:** Workbook row 160 P0 (QA P0). First-pass open question is valid: `_ensure_attachment_access` has no equipment branch, so an equipment-only nameplate attachment with no submission/ticket/inventory reference would 403 even for master_data_admin/system_admin; typical submission-linked photo (as in test) works. Note CLAUDE.md §6 stating the proxy checks only `getSession()` is stale versus live HEAD (live route checks `INTERNAL_ROLES`).

### MDA-017 — Decision loses queue context
- **First-pass overall:** Confirmed (C1–C3 Confirmed, C4 Not a bug).
- **Second-pass:** AGREE.
- **Key live evidence:** `dashboard/app/(app)/equipment/review/actions.ts:20,23-28,44,48` bare `/equipment/review?error=…` / `?reviewed=…`; `ModelReviewForm.tsx:24-26` only hidden `equipmentId`; `review/page.tsx:32-45` fetch with `q` only (`limit=100`, no cursor) and `:67-75` generic “Equipment …” banner from `REVIEWED` map; no Undo. Reference notifications pattern exists (`dashboard/app/(app)/notifications/actions.ts:25-31,45`; `notifications/page.tsx:100-125,195-215`).
- **Notes:** Workbook row 161 P0 (QA P0). Correct.

### MDA-018 — Errors wipe review form
- **First-pass overall:** Confirmed (C1/C2 Confirmed, C3 Not a bug).
- **Second-pass:** AGREE.
- **Key live evidence:** `review/actions.ts:20,23-28,44` redirects; `ModelReviewForm.tsx:17-62` is client but uncontrolled `<form action={reviewModelAction}>` with `defaultValue="link"`, model default `""`, no `useActionState`, no client `link requires model` check, no inline errors/aria-invalid; `review/page.tsx:72-76` page-level error banner only (plus `:94-98` load error).
- **Notes:** Workbook row 162 P0 (QA P0). Correct.

### MDA-019 — Decisions unclear and easy to misclick
- **First-pass overall:** Confirmed (C1–C3 Confirmed, C4 Not a bug).
- **Second-pass:** AGREE.
- **Key live evidence:** `ModelReviewForm.tsx:29-33` generic labels; `:36-56` model select always enabled with hint `Required when linking; ignored for approve or reject.`; note `<input>` no `required`/validation; `review/actions.ts:16-17` trims note only, no reject-note branch; `backend/app/services/masters.py:585-640` reject else `state = REJECTED` accepts blank note; `ModelReviewRequest.note` optional `backend/app/api_schemas/masters.py:108-113`; no `ConfirmActionForm` in form.
- **Notes:** Workbook row 163 P0, coverage “Partly / unclear”. First-pass correctly keeps the reject-note policy as a decision (`if adopted`), not an unconditional defect. P0 is QA-assigned.

---

## G11 — Catalogue models and service types

### MDA-037 — Recommendation: add Create model
- **First-pass overall:** Confirmed (C1–C3 Confirmed, C4 Not a bug).
- **Second-pass:** AGREE.
- **Key live evidence:** `dashboard/app/(app)/admin/models/` has only `page.tsx` and `actions.ts`; actions exports only `updateModelAction` (PATCH `/v1/models/{id}`); page `:62-141` edit forms only, no create panel/button. Backend POST exists `backend/app/api/v1/masters.py:106-121` with `require_approver`; `ModelCreate` `backend/app/api_schemas/masters.py:48-57`; `create_model` `backend/app/services/masters.py:239-281`; create success/duplicate tests `backend/tests/test_masters.py:52-78`; no negative-role test for POST /models. `equipment/review` and `ModelReviewForm` have no link/inline create.
- **Notes:** Workbook row 181 P0 (QA P0). Role-gate inconsistency (`require_approver` includes reporting_manager vs `MASTER_DATA_ROLES`) is accurately flagged. Correct duplicate consolidation with MDA-024/MDA-030.

### MDA-038 — Recommendation: inline consequences
- **First-pass overall:** Confirmed (C1 Confirmed, C2–C4/C6 Not a bug, C5 Confirmed with qualification).
- **Second-pass:** AGREE.
- **Key live evidence:** `admin/models/page.tsx:70-125` has only hints at `:73` (“product code cannot change”) and `:111-113` (public description shown when published); no Active/Inactive or Brand hints and no full bullets. Backend facts verified: `services/masters.py:439-447` rejects inactive model on equipment create; `:213-236` list filters active by default; `:603-611` link sets `row.make = model.brand` only when Make blank; `:484` create uses `payload.make or model.brand`; `:200-211,296-309` publish fields persisted; `tests/test_admin.py:194-201` product_code PATCH 422; `ModelReviewForm.tsx:41` renders `name · product_code`.
- **Notes:** Workbook row 182 P0 (QA P0). First-pass correctly qualifies the Brand bullet (fills Make only when blank). Citation error: `:55` should be `:484` for create-equipment brand fallback.

### MDA-039 — Recommendation: per-model feedback
- **First-pass overall:** Confirmed (C1–C3 Confirmed, C4 Not a bug).
- **Second-pass:** AGREE.
- **Key live evidence:** `admin/models/actions.ts:10-47` redirects `?updated=1` / `?error=…` with no id/anchor; `admin/models/page.tsx:12-16` params only `error/updated`; `:46-55` fixed “Model updated.” / page banner; `:62-141` per-model server-rendered forms, no Panel id/anchor, no `useActionState`, uncontrolled `defaultValue` fields.
- **Notes:** Workbook row 183 P0 (QA P0). Correct overlap with MDA-032.

### MDA-040 — Recommendation: search, filters, pagination
- **First-pass overall:** Confirmed (C1/C2 Confirmed, C3 Not a bug).
- **Second-pass:** AGREE.
- **Key live evidence:** `admin/models/page.tsx:12-29` searchParams lacks q/filter; fetch hardcoded `/v1/models?limit=200&include_inactive=true`; no search input/tabs/pager/cap notice; header `:40-42` “{published} published of {models.length}”. Backend `backend/app/api/v1/masters.py:90-103` returns `list[ModelOut]`, limit default 50 max 200, only q/include_inactive, no cursor/total; `services/masters.py:213-236` `.limit(limit)` bare list.
- **Notes:** Workbook row 184 P0 (QA P0). Correct umbrella with MDA-031.

### MDA-041 — Recommendation: guard deactivation
- **First-pass overall:** Confirmed (C1/C2 Confirmed, C3 Not a bug).
- **Second-pass:** AGREE.
- **Key live evidence:** `admin/models/page.tsx:68-141` plain per-model form with Status select `:116-125`; `admin/models/actions.ts:10-47` PATCHes active immediately; no `ConfirmActionForm` usage (component exists at `dashboard/components/ConfirmActionForm.tsx:34`); `ModelOut` `backend/app/api_schemas/masters.py:37-45` has no usage count; `serialize_model` `services/masters.py:200-211`; no usage/equipment_count query in masters service/API/page.
- **Notes:** Workbook row 185 P0 (QA P0). Citation error: `serialize_model` is `services/masters.py:200-211`, not `:270+`.

### MDA-053 — Name saved record and keep place
- **First-pass overall:** Confirmed (C1–C3 Confirmed, C4 Not a bug).
- **Second-pass:** AGREE.
- **Key live evidence:** `dashboard/app/(app)/admin/service-types/actions.ts:47,81` redirects `?created=1`/`?updated=1`; `:23-27,57-61,40-44,74-78` error redirects; `admin/service-types/page.tsx:47-61` fixed banners; `:108-166` Panels with `key` only, no `id`/anchor/focus/useActionState.
- **Notes:** Workbook row 197 P0 (QA P0). Correct; C3’s “typed values lost on redirect” verified for uncontrolled forms.

### MDA-054 — Errors wipe typed input
- **First-pass overall:** Confirmed (C1/C2 Confirmed, C3 Not a bug).
- **Second-pass:** AGREE.
- **Key live evidence:** `admin/service-types/actions.ts:23-44,57-78` redirect errors, discard `ApiError.fields`; `page.tsx:57-61` page-level error banner; uncontrolled inputs (`:72-95,122-158`); submit buttons plain (`:100-104,159-162`) with no pending/disabled state; `apiPost`/`apiPatch` called without idempotency key (`actions.ts:30-39,64-73`); backend duplicate check `services/masters.py:118-135` `SERVICE_TYPE_ALREADY_EXISTS`; test `tests/test_admin.py:43-49`.
- **Notes:** Workbook row 198 P0 (QA P0). No backend idempotency replay on POST /service-types; first-pass correctly notes this.

### MDA-055 — Checklist row editor
- **First-pass overall:** Confirmed (C1/C2 Confirmed, C3 Not a bug).
- **Second-pass:** AGREE.
- **Key live evidence:** `admin/service-types/page.tsx:87-95,141-150` plain textarea (`One item per line`); `actions.ts:10-15` newline split/trim/filter; backend `_service_checklist` `services/masters.py:91-110` drops blanks, dedupes, rejects >200 chars; `ServiceTypeCreate/Update.checklist` max_length 50 `api_schemas/masters.py:19-34`; no counter/preview/editor component.
- **Notes:** Workbook row 199 P0 (QA P0). Correct.

### MDA-056 — Explain fields
- **First-pass overall:** Confirmed (C1–C3 Confirmed, C4 Not a bug).
- **Second-pass:** AGREE.
- **Key live evidence:** `admin/service-types/page.tsx:70-81` Code hint only “Lower-case letters, digits or underscores; cannot be changed later.”; no prefill/preview/client pattern; `:96-99,151-158` approval checkbox with no helper; `:130-139` Status select with no helper. Backend truth: `services/masters.py:70-88` lowercases/spaces-hyphens→underscores; `tickets.py:85-110,102` `requires_approval` includes active approval-rule override; ticket creation sets pending/approved at `:384-403`; `services/masters.py:50-57` active-only default list; `tickets.py:827,885-887` stored service type/label/checklist retained.
- **Notes:** Workbook row 200 P0, coverage “Partly / unclear” (QA P0). First-pass correctly leaves approval-rule wording to a product decision (MDA-052). Minor imprecision: `tickets.py:421` is the audit event payload, not the status assignment.

### MDA-057 — Unsaved edits silently lost / deactivation guard
- **First-pass overall:** Confirmed (C1–C3 Confirmed, C4 Not a bug).
- **Second-pass:** AGREE.
- **Key live evidence:** `admin/service-types/page.tsx:108-166` server-rendered independent uncontrolled forms, Status select `:130-139`, no `ConfirmActionForm`/dirty/beforeunload/single-editor client state; `actions.ts:50-82` PATCH then `revalidatePath` + redirect `?updated=1` reloads all forms; `ConfirmActionForm` exists as reference (`dashboard/components/ConfirmActionForm.tsx:34`).
- **Notes:** Workbook row 201 P0 (QA P0). Correct overlap with MDA-053/054 and models MDA-034/041.

---

## G09 — Centre approval queue, duplicates, decisions and corrections

### MDA-073 — Queue counts
- **First-pass overall:** Confirmed (C1/C2 Confirmed, C3 Not a bug).
- **Second-pass:** AGREE.
- **Key live evidence:** `dashboard/app/(app)/queue/page.tsx:30-45` searchParams only status/decided/error, fetch `/v1/change-requests?status=${status}&limit=100`, `next_cursor` ignored; `:58-63` meta renders `{items.length}` as `N {status}`; `:78-88` tab links with no counts. Backend `backend/app/api/v1/change_requests.py:34-74` returns `{items, next_cursor}`; `ChangeRequestList` `api_schemas/centres.py:197-200` has no counts.
- **Notes:** Workbook row 217 P0 (QA P0). Correct.

### MDA-074 — Queue pagination
- **First-pass overall:** Confirmed (C1 Confirmed, C2 Not a bug).
- **Second-pass:** AGREE.
- **Key live evidence:** `queue/page.tsx:42-45` hardcoded `limit=100`, no cursor read/render; backend cursor filter/return exists `services/centres.py:507-560` and `api/v1/change_requests.py:34-74`; `ChangeRequestList.next_cursor` schema `:197-200`; no pager links in page.
- **Notes:** Workbook row 218 P0 (QA P0). Correct.

### MDA-075 — Preserve queue context
- **First-pass overall:** Confirmed (C1/C2 Confirmed, C3 Not a bug).
- **Second-pass:** AGREE.
- **Key live evidence:** `queue/page.tsx:120-124` row links `/queue/${item.id}` with no query; `queue/[id]/page.tsx:169` searchParams only `error`; `:195-197` back link and `:241-243` breadcrumb bare `/queue`; `queue/[id]/actions.ts:19,23-25,48,53` redirects error to `/queue?error=…` or `/queue/${id}?error=…` and success to `/queue?decided=${decision}`; no `returnTo` anywhere in queue files.
- **Notes:** Workbook row 219 P0 (QA P0). Correct.

### MDA-076 — Named outcome banner
- **First-pass overall:** Confirmed (C1/C2 Confirmed, C3 Not a bug).
- **Second-pass:** AGREE.
- **Key live evidence:** `queue/page.tsx:19-23,66-70` `DECIDED` map → “Request approved/returned/rejected.”; `queue/[id]/actions.ts:29-38` `apiPost<DecisionResponse>` result unused; `:53` bare redirect; backend returns `centre_id` in `DecisionResponse` `api_schemas/centres.py:210-212` and route `api/v1/change_requests.py:88-137`; no centre name/link, remaining count or Next pending in banner.
- **Notes:** Workbook row 220 P0 (QA P0). Correct.

### MDA-077 — Reviewer note lost on errors
- **First-pass overall:** Confirmed (C1–C3 Confirmed, C4 Not a bug).
- **Second-pass:** AGREE.
- **Key live evidence:** `dashboard/components/DecisionForm.tsx:30-60` uncontrolled textarea, no state/useActionState/aria error, plain submit buttons; `queue/[id]/actions.ts:18-25,48` redirects; `queue/[id]/page.tsx:260-264` page-level error banner; backend `services/centres.py:673-681` comment required only for `return`; reject comment optional; `INVALID_STATE_TRANSITION` check `:664-671`.
- **Notes:** Workbook row 221 P0, coverage “Partly / unclear” (QA P0). First-pass correctly treats required-reject-note as policy consideration. Browser scroll-to-top is inferred from full navigation and not directly reproduced.

### MDA-078 — Approve has no pre-flight
- **First-pass overall:** Confirmed (C1–C3 Confirmed, C4 Not a bug).
- **Second-pass:** AGREE.
- **Key live evidence:** `queue/[id]/page.tsx:169-234` loads request/submission/attachments/matches only; `:338-344` DecisionForm with no readiness summary; `DecisionForm.tsx:31-58` plain buttons; `MatchList.tsx` advisory links/scores only; backend `services/centres.py:687-745` create-branch `_mandatory_error`/`_validate_tax_ids`/centre-code uniqueness, `:767-775` `STALE_CHANGE_REQUEST`; `_apply_update` `:570-624` clears primary contact verification when phones change and verified number dropped; no warning/checklist in dashboard.
- **Notes:** Workbook row 222 P0, coverage “Partly / unclear” (QA P0). Correct; claim C2 is precise in basis (conditioned on phones change/dropped number).

### MDA-090 — G2 approve blind to duplicates/readiness
- **First-pass overall:** Confirmed (C1–C4 Confirmed).
- **Second-pass:** AGREE.
- **Key live evidence:** `services/centres.py:687-745` create branch never queries duplicate candidates; only centre-code conflict `:737-741`; `:767-775` stale conflict; `queue/[id]/page.tsx:356-364` MatchList panel informational; `DecisionForm.tsx` plain Approve; no preflight computation/checklist; tests `backend/tests/test_centres.py:191,278` (`MANDATORY_FIELDS_MISSING`), `backend/tests/test_medium_low_defects.py:90` (`CENTRE_CODE_EXISTS`), `:128` (`STALE_CHANGE_REQUEST`); no dashboard queue component/e2e tests.
- **Notes:** Workbook row 234 P0. DOCX marks P0 consolidator-proposed, not QA-stated — first-pass keeps P0 from workbook without noting that provenance; no independent reproduction. Overlaps MDA-078/096/097 correctly linked.

### MDA-096 — Implement duplicate resolution
- **First-pass overall:** Confirmed (C1–C6 Confirmed).
- **Second-pass:** AGREE.
- **Key live evidence:** `MatchList.tsx` takes only `candidates`/`currentCentreId`, renders name link/score/reasons/address; `queue/[id]/page.tsx:356-364`; `domain/types.ts:54` types `duplicate_candidate_id`; stored at `services/centres.py:325-326`, never surfaced in dashboard (grep only that type line). `DecisionForm.tsx` offers only approve/return/reject; `services/centres.py:833-838` else branch raises `UNSUPPORTED_REQUEST_KIND`; `enums.py:75-78` has `MERGE`; no `duplicate_of_*`, link/merge field in schemas (`api_schemas/centres.py:114-130,202-212`), models or OpenAPI; no threshold logic in `MatchList`/queue/centres; no merge/duplicate tests in `backend/tests`.
- **Notes:** Workbook row 240 P0 (QA P0). Correct; depends on MDA-089/090.

### MDA-097 — Implement readiness pre-check
- **First-pass overall:** Confirmed (C1–C5 Confirmed).
- **Second-pass:** AGREE.
- **Key live evidence:** `queue/[id]/page.tsx:175-234,338-344`; `DecisionForm.tsx:9-27,31-58` `disabled={pending}` only; backend centre routes `api/v1/centres.py:38,55,93,125,135,194,224,250` — no readiness/preflight endpoint; decision-time checks in `services/centres.py:687-745,767-775`; `/v1/centres/match` covers duplicates only; no preflight schema/response or dashboard component/e2e tests.
- **Notes:** Workbook row 241 P0, coverage “Partly / unclear” (QA P0). Correct; overlaps MDA-078/090.

### MDA-098 — Build back-office correction and verification UI
- **First-pass overall:** Confirmed (C1/C2/C4/C5 Confirmed, C3 Not a bug).
- **Second-pass:** AGREE.
- **Key live evidence:** `dashboard/app/(app)/centres/[id]/page.tsx:12-45,50-180` read-only panels (Address/Services/Contact/Record), no form/action/buttons; dashboard grep finds no `/v1/centres/{id}/change-requests` POST caller and no `contact-verification`/`ContactVerification` usage; backend routes exist `api/v1/centres.py:135` (`require_client`, `resolve_actor(request, db, payload.requested_by_phone)`), `:194-224` issue/verify (`require_approver`), `:250-260` GET (`require_actor`); contact verification returns `ContactVerificationOut`, not a queue item; contact tests `test_centre_contact_verification.py` has 7 test functions (`:53,84,100,116,127,159,192`); change-request creation tests `test_centres.py:81,112,123,140,227,254`.
- **Notes:** Workbook row 242 P0, coverage “Partly / unclear” (QA P0). Evidence error: `disproof_attempted` says “contact verification none” for tests while its own C5 and the repo have 7 backend tests (dashboard tests are indeed none). Also “public centre page” wording is loose (it is the internal centre detail page, `INTERNAL_ROLES`). Correct duplicate-risk link to IU-116/G08.

### MDA-099 — Prior requests and version panel
- **First-pass overall:** Confirmed (C1–C6 Confirmed).
- **Second-pass:** AGREE overall; claim-level correction noted for C2 evidence.
- **Key live evidence:** `queue/[id]/page.tsx` loads only request/submission/attachments/matches (`:177-234`) and renders panels at `:338-389`; no `centre_id` list fetch, previous-requests panel, `version`/`centre_version`, or history link (grep `version` hits none in queue detail). `backend/app/api/v1/change_requests.py:37-67` supports `centre_id` filter (all statuses when omitted); `ProposalOut` exposes `previous_values.centre_version` (`services/centres.py:476`); `CentreOut` version/approved_at `api_schemas/centres.py:160,164`; no centre version-history route in `api/v1/centres.py`; audit entities only. `centres/[id]/page.tsx:60` renders `v{centre.version}` in PageHeader; Record panel has no version/last-approved (`:157-177`); no prior requests or history link. No `centre_id` filter test (tests use `centre_id` only in `/centres/{id}/change-requests` paths) and no dashboard component/e2e tests.
- **Notes:** Workbook row 243 P0, coverage “Partly / unclear” (QA P0). C1/C3/C5/C6 supported. C2 as applied to the queue request detail is supported, but the first-pass basis/evidence overstates that `centre/[id]/page.tsx` “omits version” — the page header shows `v{centre.version}` at line 60 (Record panel omits it). If “detail page” in the DOCX is read to include `/centres/[id]`, C2 should be narrowed to “queue detail omits version; centre detail Record panel omits version; neither shows last approved change.” `approved_at` schema line is 164, not 166.

### MDA-100 — Close decision trail
- **First-pass overall:** Confirmed (C1–C6 Confirmed).
- **Second-pass:** AGREE.
- **Key live evidence:** `api_schemas/centres.py:202-207` `DecisionRequest.comment` optional; `services/centres.py:673-681` comment required only for `return`; `DecisionForm.tsx:31-58` optional textarea; `actions.ts:29-53` passes `comment || null`, discards `DecisionResponse.centre_id`, uses `crypto.randomUUID()` inside action (`:37`), redirects `/queue?decided=${decision}`. Enqueue `services/centres.py:852-864` omits `recipient_user_id`; `notifications.py:78-122` supports it, inbox filters `recipient_user_id == actor.id` (`:725-748`); `BUILT_IN_APPROVAL_TITLES` `:485-493` only material keys; title fallback `:655-669`; centre templates exist `integrations/notifications/templates.py:89-100`; only caller setting recipient is `inventory.py:4864-4872`; no Next pending or centre link in banner; no tests for reject-note/inbox centre decision.
- **Notes:** Workbook row 244 P0, coverage “Partly / unclear” (QA P0). Correct; overlaps MDA-095/076/077/083/085/086/087.

### MDA-119 — Commercial detail destination
- **First-pass overall:** Confirmed (C1–C4 Confirmed).
- **Second-pass:** AGREE.
- **Key live evidence:** `dashboard/app/(app)/commercial/page.tsx:139-143` wraps every row in `<Link href={/tickets/${item.ticket_id}}>`; `tickets/[id]/page.tsx:91` requires `TICKET_APPROVER_ROLES`, so `master_data_admin` (allowed by `APPROVER_ROLES` on commercial page) dead-ends. Dashboard commercial dir has only `page.tsx`, `approvals/*`, `finance-export/*` — no `/quotes/[id]` or `/purchase-orders/[id]` page/calls to quotation/PO/deliveries/approvals/releases. Backend routes exist `api/v1/commercial.py:187-220,347-383,441-463,550-566,855-882`; no UI/component/e2e tests.
- **Notes:** Workbook row 263 P0 (QA P0). Correct overlap with MDA-107/114.
