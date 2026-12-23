# Second-pass verification — P0 group 2 (37 IDs)

**Verified at:** HEAD `55cb443e24a0a9b165d4cc18aa72c075e369be25` (branch `manual-qa-fix`), read-only.
**Inputs checked:** latest JSONL record per ID in `docs/qa-review/review_results.jsonl`, original workbook `docs/QA_564_bug_TODO_review.xlsx` (`Bugs` sheet rows; all 37 are Priority P0), DOCX `docs/Enriched_QA_Regression_Backlog_v2.docx` entries, dev-review workbook sync (37/37 Dev: overall/task coverage/evidence match latest JSONL, 0 mismatches), and live dashboard/backend source and tests. No app code, tests, TODOs, data, workbooks or JSONL were modified.
**Result:** 37/37 overall verdicts AGREE; 2 claim-level DISAGREE (MDA-220 C2, MDA-234 C2 — same duplicate-PATCH claim; overall verdicts still stand).

## Summary

- **AGREE overall/documented claims: 37/37** — MDA-120, MDA-121, MDA-122, MDA-149, MDA-150, MDA-151, MDA-152, MDA-153, MDA-180, MDA-181, MDA-182, MDA-183, MDA-184, MDA-192, MDA-210, MDA-211, MDA-217, MDA-218, MDA-219, MDA-220 (overall), MDA-221, MDA-222, MDA-232, MDA-233, MDA-234 (overall), MDA-263, MDA-269, MDA-292, MDA-299, MDA-302, RM-018, RM-019, RM-021, RM-029, RM-039, RM-044, RM-048.
- **DISAGREE (claim-level only):**
  - **MDA-220 C2** — "Enter+blur duplicate PATCH" is over-inferred/unsubstantiated. During the save the saving line's input is disabled by `saving = savingLineId === line.id` (`CycleCountSheet.tsx:436,504`), so the committed render's `onBlur` closure has `savingLineId !== null` and `persistLine` returns false at `:106`; once the save commits, `line.counted_quantity` and `lineValues` are both normalised to the same value so `raw.trim() !== lineCurrent` (`:512-519`) is false. No render timing exists where blur sees `savingLineId === null` with a stale counted value. Proposed correction: **C2 = Not a bug / unsubstantiated** (static-only; requires runtime reproduction to reopen). MDA-220 C4 stays **Confirmed** on the C1 grounds alone (concurrent edits dropped / acceptance unmet); drop the duplicate-PATCH prong.
  - **MDA-234 C2** — same claim, same correction: **C2 = Not a bug / unsubstantiated**; C3 ("Race test" absent), C4 (citations), C5 stand; overall remains Confirmed via C1.
- **P0 severity provenance:** DOCX states "proposed by consolidator, not stated by QA" for MDA-192, MDA-210, MDA-211, MDA-263, MDA-269, MDA-292, MDA-299, MDA-302, RM-018, RM-019, RM-021, RM-029, RM-039, RM-044, RM-048; "QA wrote P0" for the remaining 22. First-pass records the consolidator provenance for most; it omits it for **MDA-192, MDA-210, MDA-211** (and does not flag that consolidator-P0 UX fixes are not QA-stated). Many QA-P0s in this set are UX/feature/layout gaps (MDA-120–122, MDA-149–153, MDA-180–183, MDA-210–222, MDA-232–234) while backend authority/integrity is intact; the strongest independent P0 justifications are MDA-211/220/234 (silent count-sheet edit loss), MDA-263/269 (RBAC mismatch), MDA-299 (review overwrite/no state guard/idempotency), MDA-302 (unscoped equipment read), RM-018/019/021 (PostgreSQL lock breaks centre approvals), RM-029 (finance export silently widens), RM-039/048 (field_visitor commercial writes), RM-044 (orphan approval steps). P0 is QA/consolidator-assigned in all cases rather than independently derived.
- **Shared roots/duplicates (correctly preserved, not over-counted):** MDA-180=MDA-149; MDA-181=MDA-150; MDA-182=MDA-151; MDA-183=MDA-152; MDA-192↔IU-015/023/035/041; MDA-210↔MDA-217↔MDA-232; MDA-211↔MDA-220↔MDA-234; MDA-218↔MDA-208/IU-102; MDA-219↔MDA-209; MDA-221/222 ↔ MDA-206/207/212/213/214; MDA-233↔MDA-204/IU-100; MDA-269=MDA-263; MDA-299↔MDA-293; RM-018↔RM-016/RM-017; RM-019↔RM-018; RM-021 depends on RM-018/RM-019; RM-029↔RM-022/023; RM-039↔RM-048; RM-044 = COM-FN-05.
- **Citation errors found (minor; none change a verdict):**
  1. **MDA-120** — filterHref cited `page.tsx:61-67` (actual `:59-65`; logic `:61-65`), Next page link cited `:175-186` (actual `:177-186`), searchParams type cited `:27` (actual `:29`).
  2. **MDA-122** — `CommercialRegisterItemOut.version` cited `api_schemas/commercial.py:303` (actual `:307`; 303 is `status`).
  3. **MDA-152** — C1 basis cites `SupplierReceiptForm.tsx:65/:66/:63` for supplierName/grnReference/locationId (actual `:84/:85/:82`); evidence range `:63-66` is props, not state (`:82-90`). (MDA-183's range `:63-90` does cover the state lines.)
  4. **MDA-211 C1 / MDA-220 C3** — `savedAt` state cited `CycleCountSheet.tsx:52` (actual `:58`; 52 is `lineValues`).
  5. **MDA-233 C5** — test range `:240-290` for `variance_count == 0`; assertion is at `test_mw20_cycle_counts.py:294`.
  6. **MDA-263 C1** — `centres/page.tsx:13` for `requireRole(INTERNAL_ROLES)`; actual `:17` (13 is `searchParams`).
  7. **MDA-292 C3** — dashboard `Equipment` type cited `types.ts:167-187`; interface ends `:186`.
  8. **RM-021 C1/evidence** — single `db.commit()` cited `services/centres.py:887`; actual `:876` (file has 878 lines); notification/audit range `:851-865` is actually `:842-876`.
  9. **RM-029** — `downloadHref` cited `page.tsx:81-86` (actual `:77-82`); Download CSV/JSON anchors cited `:142-147` (actual `:135-140`); outbox panel cited `:198-206` (title `:194-195`, aside `:198-200`, metrics `:210-227`).
  10. **RM-044 C3** — `_next_batch` cited `services/commercial.py:764-780` (that is `get_approval_chain`); actual `_next_batch` is `:694-701`.
  11. **RM-019 open question** — says "no `.github/workflows` found in repo?"; 5 workflows exist; `architecture.yml` runs `pytest backend/tests` with no PostgreSQL service, so the no-PostgreSQL-CI conclusion still holds.
  12. **RM-039 C3 parenthetical** — approval-rule POST/PATCH use `require_approval_admin` (`MASTER_DATA_ROLES`, `deps.py:452-454`; routes `commercial.py:736,757`), not `require_actor`; core write-route claim unaffected.
  13. **RM-029 task coverage** — hedge "lib unit tests maybe?" resolved: `dashboard/lib/finance-export.test.ts` exists (6 tests) and `:39-49` explicitly asserts invalid dates are dropped (encodes current drop behaviour); no component/e2e page/proxy tests.

---

## G12 — Commercial register (MDA-120–122)

### MDA-120 — Filter bar
- **First-pass overall:** Confirmed (C1–C5 Confirmed, High).
- **Second-pass:** AGREE.
- **Key live evidence:** `dashboard/app/(app)/commercial/page.tsx:87-108` only two `.filters` chip strips; `:59-65` `filterHref` preserves only status/po_status; `:177-186` Next link carries only those + cursor; `:29` searchParams only status/po_status/cursor. Backend `backend/app/api/v1/commercial.py:568-584` accepts ticket_id/centre_id/engineer_id/crm_id/status/po_status/from_date/to_date/min_value/max_value/limit/cursor, no `q`. No component/e2e filter tests (`dashboard/vitest.config.ts` node-env lib/domain/infra/application only; e2e only `login-a11y.spec.ts`).
- **Notes:** Workbook row 264 P0 / `g12-build-workspace` Covered; QA wrote P0. Citation offsets noted above. Overlap MDA-108/117 correct; missing filter bar is a UX/feature gap rather than data/security (P0 magnitude debatable).

### MDA-121 — Conversion and ageing KPIs
- **First-pass overall:** Confirmed (C1–C5 Confirmed, High).
- **Second-pass:** AGREE.
- **Key live evidence:** `commercial/page.tsx:69-78` PageHeader/meta, `:80-109` toolbar, no KPI row; subtitle `:71` still claims "conversion". `backend/app/api_schemas/commercial.py:318-320` `CommercialRegisterList` = items + next_cursor only; route `api/v1/commercial.py:568-622` returns only those; no summary/KPI route in route list (`:107-882`). No tests.
- **Notes:** Workbook row 265 P0; QA wrote P0. Subtitle vs KPI gap confirmed; P0 magnitude debatable (copy `Do not claim before data exists`). Overlaps MDA-107/109.

### MDA-122 — Labels and empty states
- **First-pass overall:** Confirmed (C1–C5 Confirmed, High).
- **Second-pass:** AGREE.
- **Key live evidence:** `commercial/page.tsx:146` `{item.number ?? "Draft"}`; `:120-127` single `EmptyState title="No quotations match"`; `components/ui/EmptyState.tsx:1-14` accepts title/body only (no CTA); no `item.version` render; backend number assigned only in `services/commercial.py:858-860`, pending status set `:1128-1133`, amended draft `:1265-1275`; `StatusPill.tsx:5,75`; `CommercialRegisterItemOut.version` at `api_schemas/commercial.py:307` (cited 303).
- **Notes:** Workbook row 266 P0; QA wrote P0. Label/empty-state polish; P0 magnitude debatable. Overlaps MDA-112/120.

---

## G05 — Supplier receipts (MDA-149–153, duplicates 180–183, policy 184)

### MDA-149 — Receipt and picker tables broken
- **First-pass overall:** Confirmed (C1–C4 Confirmed, High).
- **Second-pass:** AGREE.
- **Key live evidence:** `dashboard/app/globals.css:1572-1579` 5-track `.ledger-head,.ledger-row`; `:1825-1852` `@media (max-width:760px)` hides head, 2-col rows, no generated labels; receipts/picker markup `inventory/receipts/page.tsx:402-430` (4 cells) and `:531-578` (7 cells); no `.receipts-ledger`/`.receipt-picker`/`data-label` anywhere under dashboard; no component/e2e tests.
- **Notes:** Workbook row 293 P0; QA wrote P0. First-pass correctly corrected QA's stale mobile range (`1836-1863` → `1825-1852`) and QA's inaccurate "unlike .stock-ledger" (no `.stock-ledger` mobile labels either). P0 (table broken/wrap) arguably P1 UX, but QA P0.

### MDA-150 — Materials beyond 200 unselectable
- **First-pass overall:** Confirmed (C1–C5 Confirmed, High).
- **Second-pass:** AGREE.
- **Key live evidence:** `receipts/page.tsx:79-83` `/v1/materials?limit=200`; `:95-101` `catalog.find` or "not active or could not be found"; `:102-108` search `limit=50`; `:263` `catalog.slice(0,50)`; `:172-176` materialHref lacks `q`; `:468-479` filter maps catalog. `backend/app/api/v1/inventory.py` route inventory has no GET `/materials/{id}` (only `/materials`, `/by-barcode/{code}`, `/location-minimums`, `/image`).
- **Notes:** Workbook row 294 P0; QA wrote P0. Functional blocker for >200-item catalog; no backend by-ID route verified. Correctly linked MDA-143/149.

### MDA-151 — Preview shows wrong location
- **First-pass overall:** Confirmed (C1–C4 Confirmed, High).
- **Second-pass:** AGREE.
- **Key live evidence:** `SupplierReceiptForm.tsx:98-104` `stockRow = find(locationId) ?? find(default_location_id) ?? availability[0] ?? null`; `:108-114` previewLocation/projected; `:456-477` renders stockRow values; `receipts/page.tsx:140-151` availability fetched per material across locations. No tests.
- **Notes:** Workbook row 295 P0; QA wrote P0. Wrong-location preview is a real trust/safety-adjacent defect (backend still posts selected locationId); P0 defensible. Same root MDA-182.

### MDA-152 — Header values lost on Choose another material
- **First-pass overall:** Confirmed (C1–C4 Confirmed, High).
- **Second-pass:** AGREE.
- **Key live evidence:** `SupplierReceiptForm.tsx:82-90` React state; `:201-203` Choose another material uses `chooseAnotherHref`; `receipts/page.tsx:162-184` draftParams/chooseAnotherHref from URL only; `:388-391` hint promises preservation; `receipts/actions.ts:107-123` sets query only after successful save. Citation error on state lines as above.
- **Notes:** Workbook row 296 P0; QA wrote P0. Draft-loss UX; P0 magnitude debatable. Same root MDA-183.

### MDA-153 — Keyboard/scanner flow differs from S10
- **First-pass overall:** Confirmed (C1–C6 Confirmed, High).
- **Second-pass:** AGREE.
- **Key live evidence:** `SupplierReceiptForm.tsx:254` `autoFocus` on quantity; `:207-213` inline auto-fit grid; `:476-489` submit order Save receipt then Save & add another; no `onKeyDown`/metaKey/ctrlKey anywhere in file; `globals.css:1109-1122` `.btn` no min-height/44px (only `.count-qty-input` gets 44px at `:2533`); no `.receipt-form` CSS rule; no tests.
- **Notes:** Workbook row 297 P0; QA wrote P0. "~41px" is a CSS-derived estimate (no browser measurement) — acceptable as stated but not measured. Scanner misfocus affects wedge-scanner tablet persona; P0 defensible/debatable.

### MDA-180 — Priority list: responsive tables
- **First-pass overall:** Confirmed (C1–C2 Confirmed, High).
- **Second-pass:** AGREE (duplicate of MDA-149).
- **Key live evidence:** Same as MDA-149 (`globals.css:1572-1579,1825-1852`; `receipts/page.tsx:402-430,531-578`; no dedicated classes/labels/overflow). No tests.
- **Notes:** Workbook row 324 P0; QA wrote P0. Duplicate root correctly recorded.

### MDA-181 — Priority list: select by ID
- **First-pass overall:** Confirmed (C1–C2 Confirmed, High).
- **Second-pass:** AGREE (duplicate of MDA-150).
- **Key live evidence:** Same as MDA-150 (`receipts/page.tsx:79-101,263,468-479`; no GET `/material/{id}`).
- **Notes:** Workbook row 325 P0; QA wrote P0. Duplicate root correctly recorded.

### MDA-182 — Priority list: preview selected location
- **First-pass overall:** Confirmed (C1–C2 Confirmed, High).
- **Second-pass:** AGREE (duplicate of MDA-151).
- **Key live evidence:** Same as MDA-151 (`SupplierReceiptForm.tsx:98-114,456-470`).
- **Notes:** Workbook row 326 P0; QA wrote P0. Duplicate root correctly recorded.

### MDA-183 — Priority list: persist draft
- **First-pass overall:** Confirmed (C1–C2 Confirmed, High).
- **Second-pass:** AGREE (duplicate of MDA-152).
- **Key live evidence:** Same as MDA-152 (`receipts/page.tsx:162-185,338,388-391`; `SupplierReceiptForm.tsx:82-90,201`; `actions.ts:107-123`). Citation range `63-90` broad but includes state lines.
- **Notes:** Workbook row 327 P0; QA wrote P0. Duplicate root correctly recorded.

### MDA-184 — Priority list: decide MDA posting policy
- **First-pass overall:** Decision needed (C1 Confirmed, C2 Decision needed, C3 Confirmed, High).
- **Second-pass:** AGREE.
- **Key live evidence:** `dashboard/domain/access.ts:36` `RECEIPT_ROLES = ["inventory_user","system_admin"]`; `backend/app/api/deps.py:38-43` `RECEIPT_ROLES = OPENING_STOCK_ROLES`; `api/v1/inventory.py:633-654` `require_receipt` + cost field gate; `receipts/page.tsx:56-58` canRecord; MW-18 `:61` "Cost role (`master_data_admin`/`system_admin`) enters received cost"; master spec `:106` master_data_admin "No (unless inventory role)" Record supplier receipt; `backend/tests/test_mw18_supplier_receipts.py:263-378` only system_admin can post with cost, inventory_user non-null cost rejected and null stored.
- **Notes:** Workbook row 328 P0, Coverage `Decision needed`; QA wrote P0. Overall Decision needed is appropriate (policy contradiction real; no decision recorded). Citation accurate.

---

## G04 — Stock transfers (MDA-192)

### MDA-192 — Block insufficient stock
- **First-pass overall:** Confirmed (C1–C4 Confirmed, High).
- **Second-pass:** AGREE.
- **Key live evidence:** `dashboard/components/TransferWizard.tsx:34-41` submit disabled only while pending; `:434-448` renders `Math.max(0, Number((srcAvailable - qty).toFixed(3)))` with no "Short by N"/warning/block; no shortage string in component; backend authority intact `backend/app/services/inventory.py:3355-3376` `TRANSFER_SOURCE_INSUFFICIENT`; `dashboard/lib/transfers.test.ts` 5 helper tests only; e2e only login-a11y.
- **Notes:** Workbook row 336 P0; DOCX explicitly says QA priority basis "proposed by consolidator, not stated by QA" — first-pass omitted this provenance (evidence only says "new P0 MDA-192"). Duplicate root IU-015/023/035/041 correct. Server protects stock; P0 is consolidator-assigned UX blocking, debatable.

---

## G06 — Cycle counts (MDA-210–222, 232–234)

### MDA-210 — Walkthrough: scanner loop broken
- **First-pass overall:** Confirmed (C1–C8 Confirmed, High).
- **Second-pass:** AGREE.
- **Key live evidence:** `CycleCountSheet.tsx:140-154` focusNextLine → next visible line qty input, fallback scan only at end; `:156-167` Enter persists then focusNextLine; `:169-198` handleScan focuses/selects qty; `:368-378` scan input no autoFocus; imports only `useRef/useState` (`:4`) no useEffect/window keydown; `globals.css:2391-2402` toolbar not sticky (only `.sidebar:83` sticky); `lib/cycle-counts.ts:149-168` parse errors/>1,000,000; short numeric barcodes become counted quantity. MW-20 `:26,:33,:49,:59` requirements 2/6 and validation 1/11 verified. No tests.
- **Notes:** Workbook row 354 P0; DOCX says consolidator-proposed P0 (not QA) — first-pass omitted origin. UX scanner loop high for tablet persona but P0 debatable; same root MDA-217/MDA-232.

### MDA-211 — Walkthrough: save state missing
- **First-pass overall:** Confirmed (C1–C6 Confirmed, High).
- **Second-pass:** AGREE.
- **Key live evidence:** `CycleCountSheet.tsx:105-106` returns false on `busy || savingLineId !== null`; `:381-391` global Saving/Saved/Autosaves status; `:58` savedAt state (cited `:52`); `:136` savedAt update; `:504,529,545` only saving line disabled; `:511-519,531-557` callers ignore false; `:558-562` only transient "Saving…"; errors only global banner `:272-294`; no per-line failed/unsaved/Retry; no tests.
- **Notes:** Workbook row 355 P0; DOCX consolidator-proposed P0 (not noted). C3 silent edit drop is genuine data-loss risk — strongest P0 justification in G06. Citation savedAt `:52`→`:58`. Same root MDA-220/234.

### MDA-217 — UX fix 1: scanner-first loop
- **First-pass overall:** Confirmed (C1–C7 Confirmed, High).
- **Second-pass:** AGREE.
- **Key live evidence:** Same focus/sticky evidence (`CycleCountSheet.tsx:140-198,347-398`; `globals.css:2391-2402`, only `.sidebar:83` sticky); `:169-198` + `lib/cycle-counts.ts:132-147` substring search → exact ?? `matches[0]` (`:182`), clears search (`:192`), no N-matches prompt; QA's stale `globals.css:2450-2480` correctly flagged (actual `.count-line-title`/`.count-line-meta` at `:2454-2478`). No tests.
- **Notes:** Workbook row 361 P0; QA wrote P0. Duplicate root with MDA-210 correctly counted once; adds multi-match requirement.

### MDA-218 — UX fix 2: condition visibility
- **First-pass overall:** Confirmed (C1,C2,C4–C6 Confirmed; C3 Already fixed; High).
- **Second-pass:** AGREE.
- **Key live evidence:** `CycleCountSheet.tsx:447-449` title only code · name; `:455-457` condition muted meta + unit; `:524` aria-label includes condition; one card per line `:434-565`; backend creates new+used lines per material `inventory.py:8019-8034`; CSS `:2454-2468` title 14px/600 vs meta muted 12px; unit already in label `CycleCountSheet.tsx:489-492` and meta `:457` (C3 "Already fixed" reasonable for the narrow unit sub-request). No tests.
- **Notes:** Workbook row 362 P0; QA wrote P0. Duplicate root MDA-208/IU-102; risk of counting into wrong condition bucket supports P0 arguability.

### MDA-219 — UX fix 3: line action microcopy
- **First-pass overall:** Confirmed (C1–C7 Confirmed, High).
- **Second-pass:** AGREE.
- **Key live evidence:** `CycleCountSheet.tsx:489-557` no inline consequence copy/title/aria-describedby on Counted zero/Not counted; only conditional hint `:413-417` and submit dialog `:779-791`; pill `:450-453` passes only `lineStatusLabel(status)`; `lib/cycle-counts.ts:32-37,47-49` static labels no value; backend status logic `inventory.py:7738-7768`; label test `lib/cycle-counts.test.ts:34-36` only. No component/e2e.
- **Notes:** Workbook row 363 P0; QA wrote P0. Acceptance "Status pill reflects state" is ambiguous: pill does reflect state category (Match/Variance/Counted/Not counted); value suffix and self-explaining copy are absent, so "only partly met" (C5) is defensible. Duplicate root MDA-209; UX P0 debatable.

### MDA-220 — UX fix 4: never lose an edit
- **First-pass overall:** Confirmed (C1–C6 Confirmed, High).
- **Second-pass:** **Overall AGREE; DISAGREE C2** (C4 basis partly unsupported).
- **Key live evidence:** C1 confirmed (`CycleCountSheet.tsx:105-106,436,504,529,545,505-557`: single-flight guard + per-line disable; other-line edits/buttons update `lineValues` then silently return false). C3 confirmed (`:272-294` global banner only; typed value retained `:505-510`; pill unchanged `:450-453`; savedAt not cleared `:58,381-391`; no "Not saved/Retry" `:434-565`). C5/C6 confirmed (no UI tests; backend `test_mw20_cycle_counts.py` API only). **C2 disagreement:** blur on Enter-focus-move cannot produce duplicate PATCH as described — the saving input is disabled (`saving` at `:436` → `:504`) during the in-flight save, so the committed render's `onBlur` closure holds `savingLineId !== null` and `persistLine` exits at `:106`; after commit both `line.counted_quantity` and `lineValues` normalise to the same string so `raw.trim() !== lineCurrent` (`:512-519`) is false. No committed render combines `savingLineId === null` with a stale counted value at blur time. Proposed correction: C2 = **Not a bug/unsubstantiated**; C4 = **Confirmed via C1 only** (acceptance "Concurrent edits all persisted" unmet; drop "one PATCH each" duplicate claim). Citation: savedAt `:52`→`:58`.
- **Notes:** Workbook row 364 P0; QA wrote P0. C1 silent loss justifies P0; same root MDA-211/234.

### MDA-221 — UX fix 5: setup preview, draft, recount
- **First-pass overall:** Partly confirmed (C1,C2,C4–C8 Confirmed; C3 Decision needed; High).
- **Second-pass:** AGREE (overall Partly confirmed defensible; alternative "Confirmed + Decision needed sub-item" also valid).
- **Key live evidence:** `CycleCountCreateForm.tsx:127-282` fields only, no preview/line-count; `:111-125` recount callout, `:130-143/:152-163/:259-273` editable (no disable/lock); `new/page.tsx:71-73` static "New cycle count"; `:96-114` previous error banner still renders form with `previous=null`; `actions.ts:79-88` `start: true`, `:107` redirect; backend `api_schemas/inventory.py:743-754` start default False, `CycleCountSheet.tsx:302-343` draft panel unreachable from UI; list filter includes draft `lib/cycle-counts.ts:8-16` / `page.tsx:117`; tests `test_mw20_cycle_counts.py:269,579-589`; no dashboard UI tests.
- **Notes:** Workbook row 365 P0, Coverage Partly / unclear; QA wrote P0. All factual claims supported; only model choice is a PO decision. Citation ranges close enough.

### MDA-222 — UX fix 6: stale-stock recovery
- **First-pass overall:** Confirmed (C1–C7 Confirmed, High).
- **Second-pass:** AGREE.
- **Key live evidence:** `CycleCountSheet.tsx:345-398` toolbar no `snapshot_at`/snapshot time; detail `[id]/page.tsx:46-70` shows Created only; refresh only via stale error banner `:282-293` → `handleRefresh:214-228` no confirm/cleared count; banner `:272-294` plain `<li>` details; backend messages `inventory.py:8346-8369` (code/condition/expected, raw movement uuid); refresh clears counted `:8201-8210` silently, `StockCountSession` has no cleared ids (`types.ts:1053-1094,1073` has snapshot_at only); test `test_mw20_cycle_counts.py:596` API only; no UI tests.
- **Notes:** Workbook row 366 P0; QA wrote P0. Duplicate root MDA-213; P0 for recovery transparency debatable but QA-assigned.

### MDA-232 — B-1 scanner loop
- **First-pass overall:** Confirmed (C1–C7 Confirmed, High).
- **Second-pass:** AGREE (duplicate of MDA-210/217).
- **Key live evidence:** Same as MDA-210/217 (`CycleCountSheet.tsx:140-198,368-378`; `globals.css:2391-2402`; `lib/cycle-counts.ts:149-168`; no tests). QA's `globals.css:2450` stale citation correctly corrected.
- **Notes:** Workbook row 376 P0; QA wrote P0. Duplicate root correctly recorded.

### MDA-233 — B-2 blind "0 match"
- **First-pass overall:** Confirmed (C1–C5 Confirmed, High).
- **Second-pass:** AGREE.
- **Key live evidence:** `inventory/cycle-counts/page.tsx:209-218` renders "Hidden (blind)" (`:210-212`) then unconditional `{item.match_count} match` (`:215-217`); backend `inventory.py:7738-7742` reveal_expected false for blind in_progress, `:7745` matches=0, `:7769-7774` increments only when reveal_expected → match_count 0; `test_mw20_cycle_counts.py:240-294` asserts hidden expected/variance & variance_count 0, only post-submit `match_count == 3` (`:351`); no UI tests.
- **Notes:** Workbook row 377 P0; QA wrote P0 (vs MDA-204 P1) — priority inconsistency correctly flagged. Duplicate root MDA-204/IU-100. Minor test range drift `:240-290` → assert `:294`.

### MDA-234 — B-3 silent save loss/race
- **First-pass overall:** Confirmed (C1–C5 Confirmed, High).
- **Second-pass:** **Overall AGREE; DISAGREE C2**.
- **Key live evidence:** C1 confirmed (`CycleCountSheet.tsx:105-106,436,504,529,545,505-557` silent drop of other-line edits during save). C3 confirmed (no component/e2e race test; backend `test_mw20_cycle_counts.py` API only). C4 citations `:105-138` and `:494-560` accurate (saving span ends `:562`; minor). C5 duplicate root MDA-211/220 confirmed. **C2 disagreement:** same as MDA-220 C2 — no duplicate blur PATCH path exists in the current code/timing; propose C2 = **Not a bug/unsubstantiated**.
- **Notes:** Workbook row 378 P0; QA wrote P0. C1 silent loss justifies P0. Same root MDA-211/220.

---

## G08 — Centres RBAC (MDA-263, 269)

### MDA-263 — Role: Website Admin mismatch
- **First-pass overall:** Confirmed (C1–C6 Confirmed, High).
- **Second-pass:** AGREE.
- **Key live evidence:** `dashboard/domain/access.ts:65-70` INTERNAL_ROLES includes `website_admin`; `:118` NAV `/centres`; `:157` ROUTE_ACCESS `/centres`; `access.test.ts:198` expects home `/centres`; `centres/page.tsx:17` and `centres/[id]/page.tsx:19` `requireRole(INTERNAL_ROLES)`; BRD v1.0 `:94,:103` (Centre master Website No; Model/equipment Website No); control book `:138` Website "—"; backend `centres.py:38-42,93-95,125-128` `require_actor` (any active user, `deps.py:366-381`), `:55-90,:135-174` `require_client`+`resolve_actor` no role gate; only contact-verification writes `require_approver`. No role-alignment task in `docs/qa-reg-todos.md`; no backend denial test.
- **Notes:** Workbook row 407 P0, TODO None / Missing task; DOCX consolidator-proposed P0 (first-pass evidence notes consolidator). RBAC policy conflict + approved BRD deny target supports P0 plausibility. Citation `centres/page.tsx:13`→`:17`. Duplicate root MDA-269.

### MDA-269 — Medium: Website Admin conflict
- **First-pass overall:** Confirmed (C1–C6 Confirmed, High).
- **Second-pass:** AGREE (duplicate of MDA-263).
- **Key live evidence:** Same as MDA-263 (`access.ts:65-70,118,157`; `access.test.ts:198`; BRD `:94,:103`; control book `:138`; backend unguarded reads). Workbook row 413 P0, TODO None / Missing task, comment "Website admin policy, P0; decision exists, no build"; DOCX finding text says "Medium" while heading/consolidator P0 (C6 correctly notes).
- **Notes:** Policy decision already in BRD/control book; build/task absent; no denial tests. Duplicate root correctly preserved.

---

## G10 — Equipment review and API scope (MDA-292, 299, 302)

### MDA-292 — Equipment card lacks evidence
- **First-pass overall:** Confirmed (C1–C6 Confirmed, High).
- **Second-pass:** AGREE.
- **Key live evidence:** `equipment/review/page.tsx:113-138` card shows only title model_text, Make, Serial, Centre, Saved relativeAge; `:40` centres `limit=200`; `:127-130` centre plain text fallback UUID; `ModelReviewForm.tsx:50-55` placeholder asks nameplate; `api_schemas/masters.py:88-105` `nameplate_attachment_id:100`, asset/install/warranty/model fields, no created_by; `services/masters.py:330-339,342-363` serializer; `tickets/[id]/page.tsx:238-249` thumbnail pattern; `domain/types.ts:167-186` Equipment type; no UI tests.
- **Notes:** Workbook row 436 P0 / `g10-build-review` Covered; DOCX consolidator-proposed P0 (noted in C6). Evidence/context gap is UX; P0 magnitude debatable. Citation `types.ts:167-187`→`:186` (trivial). Overlaps MDA-016–027; same created_by gap MDA-302.

### MDA-299 — EQ-F-01 no state guard on review
- **First-pass overall:** Confirmed (C1–C6 Confirmed, High).
- **Second-pass:** AGREE.
- **Key live evidence:** `backend/app/services/masters.py:585-644` `review_equipment_model` calls `get_equipment` (`:366-370` `db.get`, no `with_for_update`), no `model_review_state == "pending"` check, overwrites state/note/reviewer/time `:628-631`; route `api/v1/masters.py:213-230` has no idempotency get_replay/save_result (request_id only); `ModelReviewRequest.note` optional `api_schemas/masters.py:108-113`; reject branch `:625-629` accepts blank note; dashboard action `equipment/review/actions.ts:22-29` validates only decision/link modelId; `test_masters.py:374-445` single approve/reject + role test only, no second-review/idempotency test.
- **Notes:** Workbook row 443 P0, Coverage Partly / unclear (`g10-build-security`); DOCX consolidator-proposed P0 (noted C6). Silent overwrite/no pending guard/idempotency is data-integrity relevant; P0 defensible. Overlaps MDA-293.

### MDA-302 — EQ-F-04 equipment API open to any actor
- **First-pass overall:** Partly confirmed (C1,C3,C4,C5 Confirmed; C2 Decision needed; High).
- **Second-pass:** AGREE (overall Partly confirmed defensible).
- **Key live evidence:** `api/v1/masters.py:144-162` list / `:203-210` get use `Depends(require_actor)` only; `services/masters.py:527-582` `list_equipment` has only optional centre_id/q/model_review_state/cursor filters, no actor/role scope; `deps.py:366-381` require_actor accepts any active actor (field_visitor/website_admin included); `EquipmentOut` `api_schemas/masters.py:88-105` lacks created_by/created_by_name/centre_name/reviewer name (`model_reviewed_by` UUID only); BRD `:104` Model/equipment Website No; Android `FieldApi.kt:94-101` + `FieldRepository.kt:150-151` per-centre read; no role/scope negative tests in `test_masters.py` (equipment tests create/review only).
- **Notes:** Workbook row 446 P0 / `g10-build-security` Covered; DOCX consolidator-proposed P0 (noted C5). Data-exposure/scope gap is security-relevant; P0 plausible; C2 scope policy decision correct (Android per-centre usage vs BRD). Overlaps MDA-263/269.

---

## G09 — Centre approval queue/PostgreSQL (RM-018, 019, 021)

### RM-018 — Scope the row lock
- **First-pass overall:** Confirmed (C1–C4 Confirmed, High).
- **Second-pass:** AGREE.
- **Key live evidence:** `services/centres.py:664-670` `select(CentreChangeRequest).where(id==...).with_for_update()` (no `of=`/options/lazyload); `db/models/master.py:192-194` nullable `centre_id`, `:219` `centre: Mapped[Centre | None] = relationship("Centre", lazy="joined")`; `services/centres.py:671-676` PENDING check / 409 INVALID_STATE_TRANSITION; QA psycopg `FeatureNotSupported` request `6cbb9094-5cfa-415f-a4e5-376e4afeba18` confirmed in DOCX RM-016 section (not RM-018); tests SQLite only (`conftest.py:95-107`).
- **Notes:** Workbook row 487 P0 / `g09-build-postgres` Covered; DOCX consolidator-proposed P0 (C4 notes). Blocks centre approvals on PostgreSQL → P0 justified. Accurate citations; overlap RM-016/017/019.

### RM-019 — PostgreSQL integration test
- **First-pass overall:** Confirmed (C1–C4 Confirmed, High).
- **Second-pass:** AGREE (test-task P0 is a proxy for RM-018).
- **Key live evidence:** `backend/tests/conftest.py:95-107` `create_engine("sqlite://")` + `database_url="sqlite://"`; `test_medium_low_defects.py:7-8` comment that race locks are PostgreSQL DB-level and only sequential paths asserted; grep no PostgreSQL test module/fixture; CI `.github/workflows/architecture.yml:47` runs `pytest backend/tests` with no PostgreSQL service.
- **Notes:** Workbook row 488 P0 / `g09-build-postgres` Covered; DOCX consolidator-proposed P0 (C4 notes). Open question "no .github/workflows found?" is incorrect (5 workflows exist; none provision PostgreSQL). P0 as a test task is only defensible via RM-018 blocker; otherwise P1. Duplicate dependency RM-018.

### RM-021 — Post-fix verification
- **First-pass overall:** Partly confirmed (C1–C3 Confirmed, C4 Blocked, High).
- **Second-pass:** AGREE.
- **Key live evidence:** `services/centres.py:686-754` approve CREATE creates Address (`CONFIRMED`) + Centre (`ACTIVE`), links `request.centre_id`, audit `centre.created`; `:842-864` sets status/reviewer/decided_at and enqueues `centre_proposal_{status}` (approved) to requester; `:866-876` audit `change_request.approved` + single `db.commit()` at `:876`; return note guard `:677-681`; dashboard `queue/[id]/actions.ts:22` return-comment check + random UUID key `:37`, `DecisionForm.tsx:43` hint; `api/v1/change_requests.py:104-135` idempotency replay/save_result; C4 Blocked on RM-018 lock failure + RM-019 absent PG test.
- **Notes:** Workbook row 490 P0 / `g09-build-postgres` Covered; DOCX consolidator-proposed P0 (C4 notes). Static wiring confirmed; PG verification genuinely blocked. Citation `db.commit` `:887`→`:876`.

---

## G12 — Finance export, commercial security/approvals (RM-029, 039, 044, 048)

### RM-029 — Finance export silently widens
- **First-pass overall:** Confirmed (C1–C8 Confirmed, High).
- **Second-pass:** AGREE.
- **Key live evidence:** `commercial/finance-export/page.tsx:38-45` windowError for invalid/reversed dates but `:135-140` CSV/JSON anchors stay active; `downloadHref:77-82`; `lib/finance-export.ts:8-24` `buildFinanceExportQuery` silently omits invalid bounds (from absent → all dates); proxy `app/api/commercial/finance-export/route.ts:24-37` APPROVER_ROLES + same helper, no window validation; backend `api/v1/commercial.py:643-649` 422 inverted; `require_finance_reader = APPROVER_ROLES` (`deps.py:455-457`); `build_finance_export` `services/commercial.py:2495-2500` no actor/centre filter (all-centre); page has no company-wide/audience statement; outbox panel `page.tsx:194-199,210-254` D-03 jargon.
- **Notes:** Workbook row 498 P0 / `g12-build-export` Covered; DOCX consolidator-proposed P0 (C8 notes). Export widening/all-dates exposure supports P0. Citation offsets listed; `lib/finance-export.test.ts` exists and `:39-49` asserts invalid-date dropping (design encoding), so task coverage should confirm lib tests exist (no component/e2e). Overlaps RM-022/023.

### RM-039 — Field visitor can write quotes/POs via API
- **First-pass overall:** Confirmed (C1–C5 Confirmed, High).
- **Second-pass:** AGREE.
- **Key live evidence:** `dashboard/domain/access.ts:149` `/commercial` APPROVER_ROLES (field_visitor/website_admin blocked in UI); `api/v1/commercial.py:81-88` `_ensure_update` → `tickets.ensure_can_update` (`services/tickets.py:251-262`: admin, ticket visitor, or assigned manager only — no commercial role); all listed write routes (`commercial.py:162-173,207-220,234-246,268-279,292-304,318-330,347-358,385-398,465-478,519-532`) use `require_actor` + `_ensure_update`; PO approve/release/reverse use `require_ticket_approver` (`:116,411-416,441-445,882-887`); no field_visitor/website_admin negative quote/PO tests in `test_commercial_*.py` (`test_mw06_commercial_fields.py:188-227` is materials only).
- **Notes:** Workbook row 508 P0 / `g12-build-security` Covered; DOCX consolidator-proposed P0 (C5 notes). Authorization gap P0 defensible. Minor C3 parenthetical: rule POST/PATCH use `require_approval_admin` (MASTER_DATA_ROLES), rules list/inbox/decide require_actor. Same root RM-048; overlaps DEC-01/RM-035–038.

### RM-044 — COM-FN-05 orphan approval steps
- **First-pass overall:** Confirmed (C1–C5 Confirmed, High).
- **Second-pass:** AGREE.
- **Key live evidence:** `services/commercial.py:878-985` `decide_approval`: rejection branch `:965-976` sets `entity.status="draft"`, audits, does not touch sibling pending batch rows (`:956-964`); inbox `:2753-2867` filters `status=="pending"` + `~earlier_pending` only (no entity status/latest-batch predicate); `_next_batch` `:694-701` increments max batch, callers `:1132-1133,:1624-1625` create new batch leaving stale pending rows; existing test `test_commercial_slice_c.py:168-203` single-step reject + reissue only.
- **Notes:** Workbook row 513 P0, TODO None / Missing task; DOCX consolidator-proposed P0 (C5 notes). Orphan approval steps are integrity-relevant; P0 defensible. Citation: `_next_batch` cited `:764-780` (actually `get_approval_chain`; real `:694-701`).

### RM-048 — COM-FN-09 write permissions follow ticket edit
- **First-pass overall:** Confirmed (C1,C2,C4,C5 Confirmed; C3 Partly confirmed; High).
- **Second-pass:** AGREE.
- **Key live evidence:** Same route/_ensure_update evidence as RM-039 (`commercial.py:81-88,162-532`; `tickets.py:251-262`); `tickets.py:231-249` `ensure_can_view` allows approver team read via `team_user_ids`, while `:251-262` `ensure_can_update` has no team branch (RM read/write asymmetry confirmed); no per-action permission matrix tests in commercial test files.
- **Notes:** Workbook row 517 P0 / `g12-build-security` Covered; DOCX consolidator-proposed P0 (C5 notes). C3 Partly confirmed with team-write policy decision is appropriate; overlaps RM-039/DEC-01. Overall Confirmed stands (field_visitor write + RM asymmetry + missing matrix tests confirmed).
