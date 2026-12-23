# Independent Second-Pass Verification — Random 10% Group 1

Repo: `D:\Guruji\fieldvisit-ocr-local`, branch `manual-qa-fix`, HEAD `55cb443e24a0a9b165d4cc18aa72c075e369be25`.
Scope: 28 sampled IDs. Method: read the latest-per-ID record in `docs/qa-review/review_results.jsonl`, the source entry in `docs/Enriched_QA_Regression_Backlog_v2.docx`, the original workbook row (`docs/QA_564_bug_TODO_review.xlsx`), and verified live code/tests/docs at HEAD. Also checked the synced dev-review workbook overall verdict for all 28 against latest JSONL: 28/28 match. Read-only; no application/test/config/data files changed.

Result summary: 28 AGREE, 0 DISAGREE. One factual-basis correction (MDA-294 C2/C5, verdict unchanged). Citation offsets/errors are listed per bug; the most material are WA-005, IU-019, MDA-267, RM-061, MDA-289, MDA-320, and MDA-294.

---

## WA-005
- First-pass overall: **Confirmed** (C1-C5 Confirmed).
- Second-pass: **AGREE**.
- Live evidence: `dashboard/app/(app)/centres/[id]/page.tsx:128-133` phones are plain `centre.phones.join(", ")` (no `tel:`); `:155-162` coordinates plain `lat, long` or `—` (no map link); `:98-99` raw `centre.address.verification_status`; `:104-114` services rendered as raw `<li>{service}</li>`; empty states `:111-113`, `:130-132`, `:157-160`. DOCX WA-005 P3 acceptance `Each renders correctly with and without data.`; workbook row 559 `g08-build-directory`/Covered/`Detail actions`.
- Citation notes: **stale line numbers**: C1 basis cites `:121-125` (actual `:128-133`, those lines are Owner/Contact); C2 basis cites `:140-149` (actual `:155-162`, those lines are Centre code/Record start); evidence range `:98-149` omits coordinates at `:155-162`. C3 `:98-99` and C4 `:104-113` (panel ends 114) are fine.

## MDA-029
- First-pass overall: **Not a bug** (C1-C3 Not a bug).
- Second-pass: **AGREE**.
- Live evidence: `backend/app/services/masters.py:246-257` trims code and checks `func.lower(product_code) == casefold` then raises 409 `MODEL_ALREADY_EXISTS`; `backend/app/db/models/master.py:226` unique+index on `product_code`; `backend/tests/test_masters.py:67-75` duplicates `ANITA-CT-64` as lowercase and asserts 409 (helper default at `:21-26`); `dashboard/components/ModelReviewForm.tsx:41` option text `{model.name} · {model.product_code}`; `dashboard/app/(app)/admin/models/page.tsx:72` shows product_code.
- Citation notes: test cited `:71-79` but actual test is `:67-75` (minor offset). DB unique constraint exists (`master.py:226`), resolving the open question.

## IU-118
- First-pass overall: **Confirmed** (C1/C3 Confirmed; C2/C4 Not a bug).
- Second-pass: **AGREE**.
- Live evidence: `backend/app/api/v1/centres.py:194-221` issue POST and `:224-247` verify POST require approver (`:203`, `:232`); `:250-260` GET requires `require_actor` (`:256`). Grep of `dashboard` for `contact-verification` returns no matches; centre detail only renders raw `verification_status` at `dashboard/app/(app)/centres/[id]/page.tsx:98-99`. `dashboard/domain/access.ts:65-70` INTERNAL_ROLES includes `inventory_user`. Existing `docs/audit/dashboard-functional-audit.md:246-254` (AUD-15) confirms missing contact-verification UI.
- Citation notes: accurate.

## MDA-289
- First-pass overall: **Decision needed** (C1-C4 Confirmed; C5 Decision needed).
- Second-pass: **AGREE**.
- Live evidence: `dashboard/app/(app)/notifications/page.tsx:55` `requireRole(AUTHENTICATED_ROLES)`; `dashboard/domain/access.ts:49-56` includes `field_visitor`; `dashboard/domain/access.test.ts:197` asserts field_visitor home `/notifications` (via `access.ts:206-209` first visible nav link); `docs/build-brds/01_Dashboard_BRD_v1.0.md:96` says field visitor/engineer no dashboard access; `docs/build-brds/delta/materials-inventory-workflow/MW-16_notification_centre_v1.0.md:26,29` permits all authenticated roles with own-recipient scope; `backend/app/api/v1/notifications.py:1-8,37-56` uses `require_actor`, service scopes `recipient_user_id` (`backend/app/services/notifications.py:734,998`); decision `d-mda-289` open at `docs/qa-reg-todos.md:131`.
- Citation notes: `docs/qa-reg-todos.md:126` is wrong; actual G14 row is `:131`. `notifications.py:140,:156` are the service-call lines inside the mark-read/dismiss handlers (decorators at `:128-131`, `:144-147`). `access.ts :48-55` vs actual `:49-56` (trivial).

## MDA-060
- First-pass overall: **Confirmed** (C1 Confirmed; C2 Not a bug).
- Second-pass: **AGREE**.
- Live evidence: `dashboard/app/(app)/admin/service-types/page.tsx:114-119` renders Code as `<input value={item.code} disabled />`; create-form hint only at `:79-81`; no copy button/tag/tooltip anywhere on the page; same disabled pattern at `dashboard/app/(app)/admin/models/page.tsx:71-73` (MDA-043).
- Citation notes: accurate.

## IU-042
- First-pass overall: **Confirmed** (C1/C2 Confirmed; C3 Not a bug).
- Second-pass: **AGREE**.
- Live evidence: `dashboard/infrastructure/api.ts:108-125` ApiError holds status/code/fields only; `:166-187` parses `fields`; `dashboard/app/(app)/inventory/transfers/new/actions.ts:81-99` returns only `{error, code}`; `dashboard/lib/transfers.ts:134-195` `TransferErrorMapping` is `{message, code}`; `dashboard/components/TransferWizard.tsx:68-71` effectiveErrors, `:195-199` top banner; detail receive/cancel `dashboard/app/(app)/inventory/transfers/[id]/actions.ts:26-51,75-106` message-only. Grep `allowed_actions` in `dashboard` returns 0 hits. Backend emits actions: `backend/app/services/inventory.py:3364-3376`, `:3580-3585`, `:3600-3609`, `:3725-3733`; `backend/app/main.py:436-443`.
- Citation notes: `api.ts:164-185` (actual `toApiError` `:166-187`); `new/actions.ts:81-113` (catch/return is `:81-99`, rest is revalidate/redirect); `main.py:437-441` (`allowed_actions` at `:442`). Minor offsets only.

## MDA-042
- First-pass overall: **Confirmed** (C1 Confirmed; C2 Not a bug).
- Second-pass: **AGREE**.
- Live evidence: `dashboard/app/(app)/admin/models/page.tsx:23-26` fetches `/v1/models?limit=200&include_inactive=true`; `:38-42` only aggregate `{published} published of {models.length}`; `:62-141` renders one `<Panel>` with full edit form per model; no table/drawer/expand/single-editor state. Duplicate/extension of MDA-033 (Confirmed) confirmed.
- Citation notes: accurate (`:62-139` vs actual form map ends `:141`; immaterial).

## MDA-127
- First-pass overall: **Partly confirmed** (C1/C4/C5 Confirmed; C2 Not a bug; C3 Partly confirmed).
- Second-pass: **AGREE**.
- Live evidence: `dashboard/app/(app)/commercial/page.tsx:131` `queue-head` has `aria-hidden="true"`; `:140-172` each row is a `<Link className="queue-row">` with no aria-label/table semantics. `dashboard/app/globals.css:60-63` global `:focus-visible` applies (no override); `:408-435,1452-1460` queue rules have no explicit 44px/min-height; `.queue-head` hidden below breakpoint `:1452-1454`. No commercial component/e2e tests (vitest config node env for domain/application/infrastructure/lib only; Playwright only `login-a11y.spec.ts`).
- Citation notes: accurate. Note the "only 44px rule" phrasing overlooks non-interactive `.material-thumb` 44px at `globals.css:602-603` (does not affect the claim).

## MDA-294
- First-pass overall: **Confirmed** (C1-C6 Confirmed).
- Second-pass: **AGREE**, with a factual correction to the C2/C5 basis (verdicts unchanged).
- Live evidence: `dashboard/components/ModelReviewForm.tsx:35-48` native `<select name="modelId">`, options `:41` `{model.name} · {model.product_code}` only (no search/combobox/brand/family); `dashboard/app/(app)/equipment/review/page.tsx:39` calls `/v1/models?limit=200`, `:43` filters active, no count/truncation warning; `dashboard/app/(app)/equipment/review/actions.ts` only exports `reviewModelAction`; no model-create UI (`admin/models/page.tsx` is edit-only); no component/e2e tests.
- Correction / citation notes: first-pass says the page "ignores next_cursor" and describes "backend materials/models list ... with cursor" / "backend model list pagination". False: `GET /v1/models` returns a bare `list[ModelOut]` with no cursor/next_cursor (`backend/app/api/v1/masters.py:90-103`), and `backend/app/services/masters.py:213-236` has no cursor (q search and limit<=200 only). Silent truncation beyond 200 is still real and confirmed; the fix needs backend pagination added (q search already exists), and C5 should say "backend model list has no cursor pagination", not "pagination not exercised".

## MDA-072
- First-pass overall: **Confirmed** (C1 Confirmed; C2 Not a bug).
- Second-pass: **AGREE**.
- Live evidence: `dashboard/app/globals.css:1731-1750` fixed min-widths 820px/980px/760px for error/preview/result tables; base `.table` is only `overflow-x: auto` (`:533-537`); no responsive/import media rules (grep `.import-*-table` returns only those 6 lines); `dashboard/app/(app)/admin/import/page.tsx:302-322` error table, `:336-368` preview table, `:430-452` result table, each header `aria-hidden="true"` with bare spans; no scroll cue.
- Citation notes: accurate (result table extends to `:452` vs cited `:448`).

## MDA-021
- First-pass overall: **Confirmed** (C1-C3 Confirmed; C4 Not a bug).
- Second-pass: **AGREE**.
- Live evidence: `backend/app/api/v1/masters.py:144-162` accepts `model_review_state`; `backend/app/services/masters.py:527-553` validates and filters only when supplied; `backend/app/api_schemas/masters.py:86-105` EquipmentOut has `model_reviewed_by` UUID, note, `model_reviewed_at`, no reviewer name; `backend/app/services/masters.py:585-644` review has no state guard; `dashboard/app/(app)/equipment/review/page.tsx:21` only q/error/reviewed params, `:32-35` hardcodes `model_review_state=pending&limit=100`, `:113-137` cards show no outcome/note/reviewer/reviewed_at.
- Citation notes: serializer cited `:352-363` (review fields at `:358-361`); EquipmentOut fields cited `:94-105` (class starts `:86`). Minor.

## IU-087
- First-pass overall: **Confirmed** (C1-C3 Confirmed; C4 Not a bug).
- Second-pass: **AGREE**.
- Live evidence: `backend/app/services/inventory.py:3522-3524` orders by `created_at desc, id desc` for all statuses; cursor `:3541-3559` only created_at/id; route `backend/app/api/v1/inventory.py:499-520` has no sort param; `dashboard/app/(app)/inventory/transfers/page.tsx:28` params status/cursor/error, `:94-99` always says `newest first`, `:102-122` status filter only, `:208-218` Next only; `backend/tests/test_mw19_stock_transfers.py:324-331` asserts membership only.
- Citation notes: accurate.

## IU-107
- First-pass overall: **Confirmed** (C1/C2 Confirmed; C3 Not a bug).
- Second-pass: **AGREE**.
- Live evidence: `backend/app/services/inventory.py:7496` `COUNT_CONDITIONS = ("new","used")`; `:8020-8035` one line per material×condition; `dashboard/components/CycleCountSheet.tsx:347-412` toolbar holds progress/search/actions, `:434-...` each line is a separate `.count-line-card` repeating material title; `dashboard/app/globals.css:2391-2402` toolbar not sticky; only `.sidebar` is sticky (`:82-85`). Duplicate/umbrella of IU-102 (Confirmed) confirmed.
- Citation notes: toolbar cited `:345-405` (actual `:347-412`); cards cited `:434-541` (starts at `:434`). Minor.

## RM-061
- First-pass overall: **Confirmed** (C1-C5 Confirmed).
- Second-pass: **AGREE**.
- Live evidence: `dashboard/app/(app)/centres/page.tsx:12-20` only q, `:25-28` `status=active&limit=100`, `:49-61` search only; `backend/app/api/v1/centres.py:100-111` supports status active/inactive/merged default active; `backend/app/services/centres.py:382-383` status equality; `dashboard/app/(app)/centres/[id]/page.tsx:25` only GET centre, no change-request fetch/link; `dashboard/lib/format.ts:3-11` Intl without `timeZone`; approved_at formatted at `centres/page.tsx:107` and `centres/[id]/page.tsx:153`; backend filter exists at `backend/app/api/v1/change_requests.py:42,63-68`.
- Citation notes: **wrong line**: C2 basis/evidence cites `centres/[id]/page.tsx:137` for `formatDateTime(centre.approved_at)`; actual is `:153` (`:137` is the Hours row close). "UTC rather than IST" depends on ambient server TZ because no `timeZone` is set; the defect vs the BRD IST requirement stands (shared RM-012).

## IU-062
- First-pass overall: **Decision needed** (C1-C3 Confirmed; C4 Decision needed; C5 Not a bug).
- Second-pass: **AGREE**.
- Live evidence: `dashboard/domain/access.ts:28` COST_ROLES `[master_data_admin, system_admin]`, `:36` RECEIPT_ROLES `[inventory_user, system_admin]`; `backend/app/api/deps.py:38-43` RECEIPT_ROLES=OPENING_STOCK_ROLES, `:438-441` require_receipt; `backend/app/services/inventory.py:118-123` COST_ROLES, `:260-288` commercial-field message; `backend/app/api/v1/inventory.py:633-654` require_receipt before commercial check; `dashboard/lib/supplier-receipts.ts:184-190` cost error copy; `dashboard/app/(app)/inventory/receipts/page.tsx:56-58,435-441`; `MW-18_supplier_receipts_grn_v1.0.md:61` and `docs/audit/mw-18-supplier-receipts.md:21` contradiction; tests `test_mw18_supplier_receipts.py:546-576` (mda POST 403/list 200), `:282-344`; `access.test.ts:96-101`; `d-iu-062` at `docs/qa-reg-todos.md:125`.
- Citation notes: accurate.

## MDA-320
- First-pass overall: **Confirmed** (C1-C4 Confirmed).
- Second-pass: **AGREE**.
- Live evidence: `dashboard/domain/access.ts:93-141` NAV_LINKS labels; destination H1s verified: Centre approvals, Service tickets, Commercial register, Supplier receipts, Stock transfers, Approved centres, Bulk import => 7/19 mismatches; `dashboard/domain/access.test.ts:148-168` exact href arrays per role, `:176-194` activeNavHref, `:196-210` home mapping (no label-vs-H1 assertions); `docs/runbooks/runbook-dashboard-access.md:30-63` landing table and 19-row sidebar table (section 2 starts `:22`).
- Citation notes: access.test refs slightly shifted: master_data list cited `:150-161` (actual `:148-164`); system_admin equality cited `:162-164` (actual `:165-167`); activeNavHref test cited `:171-190` (actual `:176-194`). NAV_LINKS cited `:93-135` ends before Configuration (`:136-140`). No verdict impact.

## MDA-155
- First-pass overall: **Confirmed** (C1-C4 Confirmed).
- Second-pass: **AGREE**.
- Live evidence: `dashboard/app/(app)/inventory/receipts/page.tsx:102-137` text search `:104-108`, barcode `/by-barcode` fallback only inside `if (candidates.length === 0)` `:109-132`, auto-select only single match `:122-125`; picker rows `:409-430` are divs with no handler, only inner `<Link>Receive this material</Link>` `:421-426`; no receipt-picker component/e2e tests (vitest node lib/domain/infrastructure/application; e2e only login-a11y).
- Citation notes: accurate (`:402-430` covers ledger including header).

## RM-063
- First-pass overall: **Confirmed** (C1/C2 Confirmed).
- Second-pass: **AGREE**.
- Live evidence: `dashboard/app/(app)/reports/page.tsx:128-147` form.decision-form has separate `div.field` blocks for From `:130-138` and To `:139-147` with no row/grid wrapper; `dashboard/app/globals.css:938-943` `.field` is flex-column block with margin-bottom; grep `decision-form` in CSS returns none, so fields stack on desktop.
- Citation notes: accurate.

## MDA-267
- First-pass overall: **Confirmed** (C1-C6 Confirmed).
- Second-pass: **AGREE**.
- Live evidence: `dashboard/app/(app)/centres/page.tsx:12-20` only q, `:25-28` `/v1/centres?limit=100&status=active`, `:49-61` search-only toolbar, no status control; `backend/app/api/v1/centres.py:94-122` supports status active/inactive/merged default active; `backend/app/services/centres.py:382-383`; `dashboard/domain/access.ts:65-70` INTERNAL_ROLES includes website_admin/inventory_user (MDA-263 confirmed); no backend list status-filter test (`grep /v1/centres?` in tests returns 0); no dashboard centres filter tests.
- Citation notes: **wrong lines**: C1 basis/evidence cites `centres/page.tsx:31-34` as the active query; actual is `:25-28` (`:31-34` is error catch/closing). Search form cited `:45-56` vs actual `:49-61`. Other cites accurate.

## IR-001
- First-pass overall: **Not a bug** (C1-C4 Not a bug).
- Second-pass: **AGREE**.
- Live evidence: `backend/app/api/deps.py:30-45,438-441` RECEIPT_ROLES inventory_user/system_admin; `backend/app/api/v1/inventory.py:633-654` require_receipt; `backend/app/services/inventory.py:2794+` direct-post received/new-only; `backend/tests/test_mw18_supplier_receipts.py:154,263,379` (functions at 154/263/379/609/796), `:546-576` field/RM/mda POST 403, mda list 200; no `website_admin` test in file; `dashboard/app/(app)/inventory/receipts/page.tsx:56-58,317-322,435-441`; `actions.ts:29-30,59`; `SupplierReceiptForm.tsx:433-438` cost-hidden copy; `access.test.ts:96-101`.
- Citation notes: `SupplierReceiptForm.tsx:432-437` -> actual `:433-438`; page callout `:432-442` -> `:435-441`; non-material offsets. Missing explicit website_admin test confirmed.

## MDA-006
- First-pass overall: **Confirmed** (C1-C3 Confirmed; C4 Not a bug).
- Second-pass: **AGREE**.
- Live evidence: `dashboard/app/(app)/inventory/locations/page.tsx:154-189` table; `:170` `User ${location.user_id}`, `:172` raw `warehouse_location_id`, `:175` own id only in hidden input; `backend/app/api_schemas/inventory.py:12-20` StockLocationOut IDs only; `backend/app/services/inventory.py:352-361` serializer IDs only; overlaps MDA-001 (Confirmed).
- Citation notes: accurate.

## IU-019
- First-pass overall: **Confirmed** (C1-C6 Confirmed; C7 Not a bug).
- Second-pass: **AGREE**.
- Live evidence: `dashboard/app/(app)/inventory/transfers/page.tsx:26-29` params status/cursor/error; `:33-35` allowlist; `:36-38` query status/cursor only; `:79-83` renders `params.error` verbatim; `:102-122` status select only; `:94-100` page-local `{n} shown · newest first`; `:208-218` Next page only; `backend/app/api/v1/inventory.py:499-520` accepts source/destination/material; `backend/app/services/inventory.py:3502-3547` filters those + rejects invalid status; `backend/app/api_schemas/inventory.py:292-295` incl. next_cursor; `dashboard/domain/types.ts:458-461`; `backend/tests/test_mw19_stock_transfers.py:324-331` status+material only.
- Citation notes: **wrong lines**: error banner cited `page.tsx:68-72` -> actual `:79-83` (`:68-72` is meta/New transfer links); status filter form cited `:105-135` -> actual `:102-122` (`:105-135` spills into options/empty state); params range `:23-42` vs actual `:26-38`. Core claims verified; C5 correctly conditional on empty unfiltered result.

## IU-112
- First-pass overall: **Confirmed** (C1 Confirmed; C2 Not a bug).
- Second-pass: **AGREE**.
- Live evidence: `dashboard/app/(app)/centres/page.tsx:12-20` q only; `:25-28` `limit=100&status=active`, no `cursor`/`next_cursor` usage or pager (grep cursor 0); `backend/app/api/v1/centres.py:94-122` accepts limit/cursor; `backend/app/api_schemas/centres.py:167-169` CentreList next_cursor; `backend/app/services/centres.py:390-403` cursor encode/next_cursor.
- Citation notes: accurate.

## MDA-287
- First-pass overall: **Confirmed** (C1-C6 Confirmed).
- Second-pass: **AGREE**.
- Live evidence: `backend/app/services/reports.py:38-43` UTC midnight `_start`/`_end_exclusive`; `:146-149` visits on `Ticket.created_at`; `:283-286` materials on `InventoryTransaction.created_at`; `backend/app/api/v1/exports.py:42-43,101-102` pass same date params to report funcs; `dashboard/lib/format.ts:3-11` Intl en-IN no timeZone; `reports/page.tsx:66-72` reads dates unvalidated, `:130-147` date inputs, `:101` creation-date basis subtitle, no IST/TZ label anywhere (grep 0); no reversed-range validation; `backend/tests/test_reports.py:59-73` basic date filters only (no TZ-boundary test).
- Citation notes: accurate. Clarify C5: basic date filter tests exist, but no timezone/boundary-direction test, so acceptance `Boundary test.` unmet.

## IU-098
- First-pass overall: **Not a bug** (C1-C3 Not a bug).
- Second-pass: **AGREE**.
- Live evidence: `backend/app/api/v1/inventory.py:1222-1375` all MW-20 count routes use `require_inventory` (`:1231,1248,1270,1283,1304,1323,1339,1359`); `backend/app/api/deps.py:30-36` INVENTORY_ROLES; `backend/app/services/inventory.py:5049-5055` raises `SELF_APPROVAL_FORBIDDEN` when `row.submitted_by == reviewer.id`; `backend/tests/test_mw20_cycle_counts.py:430+` variance lifecycle, `:522-527` asserts 409 self-approval; `:755-805` role-gate loop checks website/manager only despite comment naming field (no field user/assertion) — minor gap confirmed.
- Citation notes: guard cited `:5047-5054` vs actual `:5049-5055` (trivial). Test execution claims not re-run (read-only pass); test code exists as cited.

## MDA-224
- First-pass overall: **Confirmed** (C1-C3/C5-C8 Confirmed; C4 Partly confirmed).
- Second-pass: **AGREE**.
- Live evidence: `dashboard/components/CycleCountSheet.tsx:770-817` submit dialog; `:778-798` only numeric counted/uncounted count, generic proposed-adjustment paragraph and blind copy, no uncounted list or non-blind variance totals; `:792-797` blind copy lacks "on this screen"; `:393-400` Submit button no aria-describedby; `:413-418` hint has no id; grep `no_approver` in cycle-counts = 0; backend `services/inventory.py:4917-4957` sets `no_approver_available` during proposal creation, called at `:8449-8455` (post-submit only); `/inventory` pending uses signal at `dashboard/app/(app)/inventory/page.tsx:242-245,486`; `types.ts:1044,1087-1088`; `test_mw10_approval_notifications.py:356-391` post-submit only. Duplicate root MDA-212 confirmed.
- Citation notes: accurate (backend `:4918-4957` starts one line later at `:4917-4957`; immaterial).

## MDA-111
- First-pass overall: **Confirmed** (C1 Not a bug; C2-C5 Confirmed).
- Second-pass: **AGREE**.
- Live evidence: `backend/app/services/commercial.py:1128-1142` quotation `pending_approval` at `:1130`, `:1620-1629` PO `pending_approval` at `:1622`; `backend/app/api/v1/commercial.py:564-565` `_QUOTATION_STATUSES`/`_PO_STATUSES` omit it; `:585-596` reject with 422 `VALIDATION_FAILED`; `dashboard/app/(app)/commercial/page.tsx:11-12` chips omit; `:33-38` params fallback to `all`; `backend/tests/test_commercial_slice_b.py:248-251` only bogus status; no test filters `pending_approval`. Workbook row 255 `Missing task`/TODO None confirmed.
- Citation notes: dashboard param validation cited `:37-42` -> actual `:33-38`; slice_b cited `:249` (test begins `:248`). Minor.

## RM-015
- First-pass overall: **Not a bug** (C1-C3 Confirmed; C4 Partly confirmed).
- Second-pass: **AGREE**.
- Live evidence: `backend/app/api/v1/change_requests.py:36-72` list uses `require_actor` + requester scoping for non-approvers; `:75-88` detail forbids non-approver others; `backend/tests/test_mw13_security.py:430-445` parity assertions; `dashboard/app/api/attachments/[id]/route.ts:11-36` session + `hasRole(INTERNAL_ROLES)`, calls `fetchAttachmentContent(id, session.phone)` `:25`, `privateFileHeaders` `:28`; `dashboard/infrastructure/api.ts:296-306` forwards actor + no-store; `backend/app/api/v1/submissions.py:318-352` require_actor + `_ensure_attachment_access` (`:59-91`), content headers private/no-store/nosniff `:349-350`; `docs/audit/dashboard-functional-audit.md:97-105,107-115` AUD-01/02 wording remains stale; `docs/qa-reg-todos-WIP-status.md` confirms AUD-01/02 corrected at HEAD. Workbook row 484 V/Not a bug.
- Citation notes: route.ts cited `:14-39` (handler actual `:11-36`); submissions cited `:318-355` / guard `:59-97` (actual `:318-352` / `:59-91`); audit cited `:97-113` (AUD-01 ends `:105`; AUD-02 `:107-115`). Non-material. Claim-taxonomy note: C1-C3 use "Confirmed" for verified-true positive assertions while overall is "Not a bug"; substance is correct and consistent with the verification-only status.

---

## Citation errors and factual corrections (consolidated)
1. **WA-005**: C1 `centres/[id]/page.tsx:121-125` -> `:128-133`; C2 `:140-149` -> `:155-162`; evidence `:98-149` misses coords `:155-162`.
2. **IU-019**: error banner `transfers/page.tsx:68-72` -> `:79-83`; status filter form `:105-135` -> `:102-122`.
3. **MDA-267**: active-query citation `centres/page.tsx:31-34` -> `:25-28`; search form `:45-56` -> `:49-61`.
4. **RM-061**: centre-detail approved_at `centres/[id]/page.tsx:137` -> `:153`.
5. **MDA-294 (factual basis, verdict unchanged)**: `/v1/models` has no `next_cursor`/cursor (`api/v1/masters.py:90-103`; `services/masters.py:213-236`); "ignores next_cursor" and "backend model list pagination" are wrong; silent truncation at limit 200 remains Confirmed.
6. **MDA-289**: `docs/qa-reg-todos.md:126` -> `:131`; notifications endpoint line refs `:140/:156` are service calls (decorators `:128-131/:144-147`).
7. **MDA-320**: `access.test.ts` refs `:150-161` -> `:148-164`, `:162-164` -> `:165-167`, `:171-190` -> `:176-194`; `NAV_LINKS` ends `:141`.
8. Minor offsets only: MDA-029 test `:67-75`; IU-042 `api.ts:166-187`, `actions.ts:81-99`, `main.py:442`; MDA-111 dashboard `:33-38`, test `:248-251`; IR-001 `SupplierReceiptForm.tsx:433-438`; IU-098 guard `:5049-5055`; IU-107 toolbar `:347-412`; MDA-021 serializer `:358-361`; RM-015 route `:11-36`, submissions `:318-352`/`:59-91`; MDA-072 result table to `:452`.
