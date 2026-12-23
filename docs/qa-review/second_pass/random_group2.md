# Independent second-pass verification — random group 2 (28 IDs)

- Repo: `D:\Guruji\fieldvisit-ocr-local`, branch `manual-qa-fix`, HEAD `55cb443e24a0a9b165d4cc18aa72c075e369be25`.
- Read-only verification: latest JSONL record per ID, original `docs/Enriched_QA_Regression_Backlog_v2.docx` entry, dev-review workbook row (checked against original workbook row), and live code/tests. No browser, E2E, or backend test execution (test bodies inspected; first-pass run claims not re-executed).
- Sample: MDA-169, RM-003, MDA-081, MDA-139, MDA-173, MDA-079, MDA-013, MDA-202, IU-058, MDA-307, IU-125, MDA-088, MDA-175, IR-003, MDA-311, MDA-284, IR-004, IU-045, IU-111, IU-043, MDA-116, IU-049, MDA-200, IU-002, MDA-163, MDA-254, MDA-134, RM-072.

## Summary

- **AGREE: 28/28** (overall verdict and every claim verdict supported).
- **DISAGREE: 0**.
- **Basis/citation corrections (no verdict change):** IU-049 C2 basis overstates missing dispatch explanation; RM-072 C3 basis overlooks existing positive field_visitor report/export tests and mislabels MDA-127; MDA-079 C1 basis says rows do not read `proposed_values.changes/address` but helpers do read them for title/district; several line references are drifted (see per-bug notes and list below).
- **Citation errors (notable):**
  - RM-003: `queue/page.tsx` refs wrong — subtitle 43-50→57; meta 52-61→58-63; tabs 68-84→78-87; empty state 88-96→100-107.
  - MDA-088: `queue/page.tsx` 143→135-137, 67-73→66-75, 77-88≈78-88; `queue/[id]/page.tsx` 238-240→249-251, 236-238→alert 260-264 / status 265-273.
  - MDA-079: `queue/page.tsx` 110-118→111-118; `ProposalOut` 113-130→114-130; `serialize_request` 259-284→255-279.
  - MDA-139: `new/page.tsx` 25-26→22-23; `[id]/edit/page.tsx` 47-48→45-46; `access.ts:18`→19 (MASTER_DATA_ROLES).
  - MDA-311: `queue/page.tsx` 52-61→58-63.
  - IU-125: C4 basis `stock-movement.ts:105-119`→`movementTypeLabel` 96-109.
  - MDA-116: `services/commercial.py:2421-2423`→register return 2418-2419; `page.tsx:40`→41; next-page 175-186→177-186.
  - MDA-254: `centres/page.tsx:31-34`→fetch 25-28; form 45-56→50-60; empty copy 76-77→78.
  - IU-002: `inventory/page.tsx:816-835`→820-836; headers 761-765→761-766 (cards off by ~1).
  - MDA-307: `audit/page.tsx` 89-94→87-95; aside 107-110→106-112.
  - RM-072: `reports/page.tsx:61`→63; related `IU-127/MDA-127`→MDA-127 is commercial-register a11y (unrelated); matching decision record is RM-077.
  - MDA-173: `SupplierReceiptForm.tsx:63-90`→state 82-90; `cli.py:621-660`→622-662.
  - MDA-013: migrations live under `backend/migrations/versions/` (not `alembic/versions`); line refs otherwise correct.
- **Shared-root/duplicates confirmed:** IU-043≈IU-026 C4; IU-049 is umbrella over IU-029/033/036/037/044; IU-045≈IU-025/032; MDA-173 rolls up MDA-150/151/152/160/164/172; MDA-175/MDA-169 share G05 cost-policy decisions; RM-072 shares root with IU-127 and RM-077 (not MDA-127).

---

## MDA-169 — first pass: Decision needed — second pass: AGREE
- C1 Confirmed, C2 Decision needed, C3 Confirmed supported.
- Live: `dashboard/app/(app)/inventory/receipts/page.tsx:541-577` renders When/Supplier/Reference/Material/Qty/Location/Open only; `canViewCost` used only for the entry form (`:58,337`). Backend list returns `received_cost_price_minor` (nullable) + `material_id` (`backend/app/services/inventory.py:1731-1733`; `api_schemas/inventory.py:498-545`, fields at 502/533). No decision record: `docs/qa-review/open-items.md:102` lists d-mda-167/175/184 etc. as PO-pending; MW-18:61 and role matrix :106 confirm the policy contradiction.
- Citation notes: refs accurate.

## RM-003 — first pass: Confirmed — second pass: AGREE
- C1-C4 supported. Live: static subtitle `dashboard/app/(app)/queue/page.tsx:57`; status only affects query `:42-45`, tabs `:78-87`, meta label `:58-63`; single `EmptyState` `:100-107`; tabs have no counts; backend returns only items+next_cursor (`backend/app/services/centres.py:548-554`).
- Citation notes: most `queue/page.tsx` line refs in basis/evidence drifted (see list). Verdict unaffected.

## MDA-081 — first pass: Confirmed — second pass: AGREE
- C1-C3 confirmed, C4 acceptance-not-defect supported. Live: queue page reads only status/decided/error and calls `/v1/change-requests?status=...&limit=100` (`queue/page.tsx:30,42-45,77-89`); backend accepts kind/centre_id/requester_phone (`backend/app/api/v1/change_requests.py:36-45`; filters in `services/centres.py:520-536`) but no `q` exists; no chips/clear UI.
- Citation notes: minor (`change_requests.py:34-45`≈36-45).

## MDA-139 — first pass: Confirmed — second pass: AGREE
- C1/C2 Not a bug, C3 Confirmed test gap supported. Live: `access.ts:15,19,28`; materials pages guard `INVENTORY_ROLES` (`materials/page.tsx:54`, `[id]/page.tsx:61`, `new/page.tsx:21-23`, `[id]/edit/page.tsx:44-46`); `MaterialForm.tsx:234,269,364-405` enables commercial/cost for MDA/SA; backend `deps.py:431-433`, `services/inventory.py:118-123,260-280`; tests `test_mw06_commercial_fields.py:41,133,188`, `test_mw04_material_pricing.py:271-380`. No dashboard component/e2e test exercises MaterialForm role props (test inventory is helper/guard/domain only; e2e only `login-a11y.spec.ts`).
- Citation notes: new/edit page lines off by 2-3; `access.ts:18`→19. Overall "Confirmed" refers only to C3 test gap.

## MDA-173 — first pass: Decision needed — second pass: AGREE
- C1-C4 supported. Live: linked cases remain open — MDA-150 (`receipts/page.tsx:79-101`, catalog limit 200 and in-catalog lookup), MDA-151 (`SupplierReceiptForm.tsx:97-114` fallback to default/availability[0]), MDA-152 (state `SupplierReceiptForm.tsx:82-90`, `chooseAnotherHref` link `:201`, page hint `:388-391`), MDA-160 (`receipts/page.tsx:457-498` supplier/material/date only; `api/v1/inventory.py:693-722`), MDA-164 (no correction/void path in `inventory/[id]/page.tsx`; `inventory/new/page.tsx:30-35` has no reason param), MDA-172 (`api_schemas/reports.py:33-50`; `services/reports.py:318-336`; `reports/page.tsx:295-317` no receipt refs). C2: `services/inventory.py:2916-2922,2942` cost snapshot None for inventory_user; non-null cost blocked (`:223-233,260-280`); valuation ignores null snapshots and falls back to material cost (`:738-782` docstring/query). C3/C4 decision + incomplete validation supported.
- Citation notes: `SupplierReceiptForm.tsx:63-90`→state 82-90. Overall is roll-up; linked P0s are separately Confirmed.

## MDA-079 — first pass: Confirmed — second pass: AGREE
- C1/C2 confirmed, C3 acceptance supported. Live: rows render only kind/centre/requester/age/status/chevron (`queue/page.tsx:111-145`); `ProposalOut` (`api_schemas/centres.py:114-130`) and `serialize_request` (`services/centres.py:255-279`) include proposed_values/previous_values/reason/reviewer/decided data but no attachment/evidence count; decided tabs still say Age and show no decider/comment.
- Citation notes: small line drift (see list). C1 basis says rows "do not read proposed_values.changes/address" — helpers `requestCentreName/requestDistrict` do read them (`dashboard/lib/format.ts:25-39`) for title/district, but no chips/reason/evidence count renders; verdict unaffected.

## MDA-013 — first pass: Confirmed — second pass: AGREE
- C1-C4 supported. Live: `create_location`/`update_location` only validate links (`services/inventory.py:364-427,466-511,514-608`); no duplicate engineer-kit query; `engineer_location_id` `.limit(1)` (`:429-439`) used by `_field_location_scope` (`api/v1/inventory.py:90-93`); model only unique `code` (`db/models/inventory.py:50-70`); no unique constraint in any migration (0015:106 unique code; 0019:25-45 indexes only); tests single kit only (`test_location_links.py:148-162`).
- Citation notes: migration path should be `backend/migrations/versions/`; line refs correct.

## MDA-202 — first pass: Confirmed — second pass: AGREE
- C1-C3 supported. Live: subtitle `cycle-counts/page.tsx:72`; row labels `:186-214` (`blind` / `Hidden (blind)`); caption `:160-163`; empty-state body `:152-156`; grep finds no help/glossary/hint on list page. No component/e2e tests for cycle-count list UX (only helper tests `lib/cycle-counts.test.ts` and guard tests; e2e only login).
- Citation notes: accurate.

## IU-058 — first pass: Confirmed — second pass: AGREE
- C1-C7 supported. Live: `receipts/actions.ts:107-123` redirect omits `grn_line_no` (page supports it `:45,169,344`; no auto-increment); `inventory/[id]/page.tsx:274-275` plain `/inventory/receipts` link; `SupplierReceiptForm.tsx:24-45,479-490` both buttons show "Saving…"; `actions.ts:79-92` drops `ApiError.fields` (state `fieldErrors` stays from `INITIAL_SUPPLIER_RECEIPT_STATE`, `lib/supplier-receipts.ts:245-250`), while action-side validation populates inline errors `:46-55`; `receipts/page.tsx:301-305` and `[id]/page.tsx:318-322` render `error` verbatim; saved banner `:229-261` lacks transaction_type check and catch claims "Supplier receipt recorded."
- Citation notes: accurate (`main.py:417-444` 422 field mapping confirmed; `api.ts:108-125,166-187` fields populated).

## MDA-307 — first pass: Confirmed — second pass: AGREE
- C1-C6 supported. Live: static callout `audit/page.tsx:87-95`, hints `:106-112,211-216`; export button/hint `AuditExportButton.tsx:73-99` (no "all pages/all matching" wording); CSS `globals.css:2084-2095` min-width 1040px overflow-x only, no audit media/stack rules; pager `:257-285` only Newest first/Older events (keyset cursor only); backend export exports all matching without cursor and 422s above cap (`api/v1/audit.py:79-107`; `services/inventory.py:7411-7443`). No audit UI tests.
- Citation notes: callout/aside refs off by 1-2 lines.

## IU-125 — first pass: Confirmed — second pass: AGREE
- C1-C5 supported, C6 acceptance. Live: materials join User on `submitted_by` as `engineer_name` (`services/reports.py:272-273,332-333`), UI headers `Engineer` and `Engineer` (`reports/page.tsx:292,313`); bare `—` `:301,312`; lowercase status selects `:163-167,192-196` vs `StatusPill` Title Case (`StatusPill.tsx:66-77`, `format.ts:48-53`); verification plain text `:274`; TXN_TYPES `adjustment` only `:28-38`, label `movementTypeLabel(type,1)` `:181-185` → "Adjustment increase" (`stock-movement.ts:96-109`), backend single `ADJUSTMENT` enum (`enums.py:116-129`) and sign-agnostic filter (`services/reports.py:293-297`); `formatDateTime` no timeZone/label (`format.ts:3-11`), headers `Created` `:248,293`.
- Citation notes: C4 basis `stock-movement.ts:105-119`→96-109.

## MDA-088 — first pass: Confirmed — second pass: AGREE
- C1/C3/C4/C5 confirmed, C2 Not a bug supported. Live: role-less `<div className="filters" aria-label="Filter by status">` (`queue/page.tsx:78-88`); plain relativeAge spans (`queue/page.tsx:135-137`, `queue/[id]/page.tsx:249-251`); no `<time>` on queue; banners carry roles (`queue/page.tsx:66-75`, `queue/[id]/page.tsx:261,266`) but no focus management/tabIndex/ref anywhere; global `:focus-visible` (`globals.css:60-63`) and only `outline:none` is `.field` inputs (`globals.css:950-960`); redirect after decision `queue/[id]/actions.ts:48,53`; no queue tests.
- Citation notes: several line refs drifted (see list).

## MDA-175 — first pass: Decision needed — second pass: AGREE
- C1-C3 supported. Live: MDA in `COST_ROLES`/`INVENTORY_ROLES`, excluded from `RECEIPT_ROLES` (`access.ts:15,28,36`; `deps.py:38-45`); list/detail GET use `require_inventory`, POST uses `require_receipt` (`api/v1/inventory.py:641,695,840`); detail `include_cost=cost_visible` (`:845-849`) and renders Received cost (`inventory/[id]/page.tsx:485-491`); receipts list hides cost (`receipts/page.tsx:541-577`); read-only callout lacks role context (`:435-441`); docs MW-18:61 vs role matrix :106 confirm contradiction; no recorded decision.
- Citation notes: accurate.

## IR-003 — first pass: Not a bug — second pass: AGREE
- C1-C3 supported with nuance. Live: `inventory/page.tsx:93` requireRole(INVENTORY_ROLES); `access.ts:15`; `deps.py:366-422` require_actor/require_roles/ensure_roles reload DB roles; inventory routes use role dependencies (e.g., `api/v1/inventory.py:431-433,641,733,789,865-870`). Shared field-app reads intentionally `require_actor` (`:98,123,923,1030`), correctly called out in basis/OpenQ; tests exist (`tests/test_inventory.py:252`, `test_mw06_commercial_fields.py:188`).
- Citation notes: acceptance wording broader than shared-read routes; first pass scoped it rather than overclaiming.

## MDA-311 — first pass: Confirmed — second pass: AGREE
- C1-C5 supported. Live: `homeRouteForRoles` returns first visible link (`access.ts:206-209`; callers root/login/callback/no-access; tests `access.test.ts:197-202`); no overview route under `dashboard/app/(app)`; NavLinks badges only `/inventory` and `/notifications` (`NavLinks.tsx:22-37`), layout fetches only pending-summary/unread-count (`layout.tsx:19-44`); queue sort `created_at desc` (`services/centres.py:517-519`) with no oldest cue; meta count + 10.5px label (`queue/page.tsx:58-63`, `globals.css:238-253`); equipment review page-local pending meta (`equipment/review/page.tsx:59-62`).
- Citation notes: `queue/page.tsx:52-61`→58-63.

## MDA-284 — first pass: Partly confirmed — second pass: AGREE
- C1-C7 supported. Live: `report_scope` admin = system_admin/master_data_admin, approver = reporting_manager (`api/v1/reports.py:23-37`); visits non-admin own+managed+team (`services/reports.py:139-145`); materials can_see_all = admin or inventory_user (`api/v1/reports.py:95-96`) and non-admin filter submitted_by actor/team (`services/reports.py:278-282`); `TICKET_APPROVER_ROLES` excludes MDA (`deps.py:25-28`; tickets gate `tickets/[id]/page.tsx:91`); reports page no scope label and no ticket links (`reports/page.tsx:99-107,257,301`); no UI scope/default tests.
- Citation notes: accurate.

## IR-004 — first pass: Not a bug — second pass: AGREE
- C1-C3 supported. Live: role sets `deps.py:28-45`; route gates `api/v1/inventory.py:458,542,591,641,733,789,865-870`; dashboard role controls (`inventory/page.tsx:93-95`, `inventory/new/page.tsx:39,360`, transfers actions `requireRole(TRANSFER_ROLES)`); self-approval blocked for approve (`services/inventory.py:5049-5055`), own reject/withdraw allowed with 10–500 reason by design (`:5024-5047`); tests exist (`test_mw01_adjustments.py:580`, `test_mw07_negative_override.py:719`, `test_mw20_cycle_counts.py:527`).
- Citation notes: accurate; test execution not re-run.

## IU-045 — first pass: Decision needed — second pass: AGREE
- C1-C6 supported. Live: role sets `deps.py:38-45,442-445`; transfer route gates `api/v1/inventory.py:458,501,528,542,591`; service uses actor only for attribution in create/receive/cancel (`services/inventory.py:3406-3407,3563-3600,3707+`); model statuses only dispatched/received/cancelled default dispatched (`db/models/inventory.py:135-138`); create sets dispatched immediately (`services/inventory.py:3400-3409`); condition accepted and posted (`:3413-3484`) while availability check is total-only (`:3355-3376`) and preview ignores condition (`TransferWizard.tsx:382-398,434-447`); seed only CENTRAL-STORE + 3 non-serialised materials (`cli.py:622-662`).
- Citation notes: `cli.py:621-660`≈622-662.

## IU-111 — first pass: Confirmed — second pass: AGREE
- C1-C3 supported. Live: fetch `limit=100&status=active` `centres/page.tsx:25-28`, no next_cursor usage; meta `{items.length}` + "active" `:41-45`; on error data null → 0 active shown alongside error banner `:29-32,63-70`; `CentreList` only items/next_cursor (`api_schemas/centres.py:167-169`).
- Citation notes: accurate.

## IU-043 — first pass: Confirmed — second pass: AGREE
- C1-C5 supported. Live: `transfers/new/page.tsx:30-41` fetches materials?limit=200 and availability?limit=500, ignores next_cursor; full arrays passed as props `:93-97`; types include pricing/cost fields (`domain/types.ts:909-934`) and full availability (`:754-786`); `materialsError` never set in catch `:26,42-45` then false warning `:49-51,74-78`; fetches run before `!canTransfer` branch `:80-99`; backend supports q/part/cursor with caps 200/500 (`api/v1/inventory.py:96-115,1028-1059`).
- Citation notes: accurate.

## MDA-116 — first pass: Confirmed — second pass: AGREE
- C1-C4 supported. Live: meta shows only `items.length` + status `commercial/page.tsx:72-77` (limit 50 `:41`), PO filter tabs exist separately `:98-108`, bottom "Next page" `:177-186`; schema only items+next_cursor (`api_schemas/commercial.py:318-320`); service returns items/next_cursor at `services/commercial.py:2418-2419`; test covers cursor only (`test_commercial_slice_b.py:234-246`); no dashboard component/e2e tests for register meta.
- Citation notes: `services/commercial.py:2421-2423`→2418-2419; page line 40→41.

## IU-049 — first pass: Confirmed — second pass: AGREE
- C1-C8 supported. Live: Panel title "Transfer lines" `transfers/new/page.tsx:89-98`; no stepper; autoFocus scan `TransferWizard.tsx:288`; scan exact-only `:86-102`; Add line inserts `materials[0]` `:293-303`; native location selects no owner `:208-263`; no noValidate/aria-describedby `:191-199`; index-keyed errors / Remove doesn't remap `:400-408`; scanError not cleared by Add line; state.error not cleared on edit; no scoped `.transfer-lines/.decision-form` CSS in globals; no component tests.
- Citation notes: C2 basis overstates missing "what happens when you dispatch" copy — `TransferWizard.tsx:495-497` and `new/page.tsx:61` already state immediate source removal and "in transit until received or cancelled"; residual gaps are irreversibility/how-to detail, 3-step indicator, and required markers. Verdict unaffected.

## MDA-200 — first pass: Decision needed — second pass: AGREE
- C1-C3 supported. Live: transfers pages require `INVENTORY_ROLES` (`transfers/page.tsx:30`, `new/page.tsx:22`, `[id]/page.tsx:35`) and backend GET/mutations `require_inventory`/`require_transfer` (`api/v1/inventory.py:458,501,528,542,591`); RM outside both (`access.ts:15,39`); nav hidden (`access.ts:108-112`); RM in REPORT_VIEW_ROLES (`access.ts:58-63`); reports TXN_TYPES include transfer types (`reports/page.tsx:28-38`); RM material scope own+team submitted_by (`services/reports.py:278-282`); no decision recorded; guardrail no posting rights holds.
- Citation notes: accurate.

## IU-002 — first pass: Partly confirmed — second pass: AGREE
- C1/C5 Not a bug, C2/C4 Partly confirmed, C3 Blocked supported. Live: Below minimum hint "Out of stock or below threshold · show rows" + aria-label "(out of stock or below minimum)" (`inventory/page.tsx:644-653`); Out of stock hint `:665-670`; No minimum set hint "Excluded from low-stock count" `:716-721` (does not say threshold unconfigured); Reorder total defined `:722-728`; table headers `Available / Min`, `Proposed`, `Held`, `Reorder` `:761-766` with raw values `:820-836` and no plain-language definitions for Available/Proposed/Held; backend low_stock = below_minimum + out_of_stock (`services/inventory.py:5724-5727`).
- Citation notes: small line offsets (see list).

## MDA-163 — first pass: Partly confirmed — second pass: AGREE
- C1-C5 supported. Live: header StatusPill `inventory/[id]/page.tsx:198-209`; received status approved → "Approved" (`StatusPill.tsx`/`statusLabel`); summary "Approved by"/"Decided" `:441-448`; received banner only when `received=1` `:253-262`; details supplier/GRN/invoice `:455-478`; Material slip panel always rendered `:587-604`; Inventory decision panel renders for non-proposed with "Stock is updated from this approved movement." and "Decided by" `:824-875`; no "Posted"/"Recorded by" strings; no component/e2e tests.
- Citation notes: accurate (C3 partly correct).

## MDA-254 — first pass: Confirmed — second pass: AGREE
- C1-C6 supported. Live: backend `GET /v1/centres` params q/district/pin/status/limit/cursor (`api/v1/centres.py:93-122`); q only `Centre.centre_name.ilike`, district ilike, pin exact, keyset cursor (`services/centres.py:369-404`); no phone/code; dashboard fetch `limit=100&status=active` + q only (`centres/page.tsx:25-28`), single search input `:50-60`, no filters/clear, ignores next_cursor; empty-state copy mentions clearing `:78`; no backend filter tests (only `test_centres.py:24` empty list) and no UI tests.
- Citation notes: page line refs drifted (fetch 31-34→25-28; form 45-56→50-60).

## MDA-134 — first pass: Decision needed — second pass: AGREE
- C1-C4 supported. Live: `/commercial`, approvals, finance-export pages require `APPROVER_ROLES` (`commercial/page.tsx:31`, `approvals/page.tsx:49`, `finance-export/page.tsx:32`); nav roles `access.ts:96`; finance export route gate `app/api/commercial/finance-export/route.ts:24-26`; backend finance/outbox `require_finance_reader` (`api/v1/commercial.py:631,689`; `deps.py:455-456`), register/approval-inbox `require_actor` with actor/team scoping (`:569-570,600-608,703-706`; `services/commercial.py:2325-2331`); inventory detail commercial-release panel derived fields only `inventory/[id]/page.tsx:515-585`; holds manual source `holds/actions.ts:70-71`; pricing visibility `services/inventory.py:243-257,1731-1733`; no price exposure in inventory surface (caveat: register API own-visitor rows include totals).
- Citation notes: accurate.

## RM-072 — first pass: Partly confirmed — second pass: AGREE
- C1/C2/C4 confirmed; C3 Decision needed supported. Live: dashboard gate `reports/page.tsx:63` requireRole(REPORT_VIEW_ROLES); proxy gate `app/api/exports/[kind]/route.ts:39`; `REPORT_VIEW_ROLES` `access.ts:58-63`; backend reports/export routes depend only `require_actor` (`api/v1/reports.py:43,83`; `api/v1/exports.py:40,99`); `report_scope` scopes own/team/admin but never rejects roles (`api/v1/reports.py:23-37`; `services/reports.py:139-145,278-282`). No backend role-policy gate and no negative 403 tests.
- Citation notes: `reports/page.tsx:61`→63. C3 basis "tests missing" is overstated: existing tests explicitly assert field_visitor (outside REPORT_VIEW_ROLES) gets own-scoped 200 data on `/v1/reports/visits` and `/v1/exports/visits` (`tests/test_mw13_security.py:450-469`; `tests/test_reports.py:108-111`; `tests/test_exports.py:72-102` via `mobile_headers`), so field-app access is currently exercised/expected, not wholly untested; there are no role-gate negative tests for website_admin/field_visitor 403. Related-ID error: "MDA-127" is the commercial register a11y item; the matching policy decision record is RM-077 (and IU-127). Verdict unchanged.
