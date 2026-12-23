# QA 564-bug review — prioritized remediation plan

**Prepared:** 2026-12-24
**Basis:** committed QA review outputs at HEAD `55cb443e24a0a9b165d4cc18aa72c075e369be25` (branch `manual-qa-fix`): latest-per-ID records in `docs/qa-review/review_results.jsonl` (564 IDs, JSONL 865 lines), synced workbook `QA_564_bug_TODO_review.dev-review.xlsx`, second-pass merge (`second_pass/README.md`), and consolidated `final-report.md`. This plan is code-free: no application code, tests, configuration, data or TODO files have been changed yet.

## 0. Inputs and priority context

Priority labels below come from the original QA workbook (`Priority` column). They are QA/consolidator-assigned, not independently severity-scored; the independent second pass noted that several QA P0 rows are UX/feature/layout gaps while backend authority/integrity is intact. This plan therefore sequences by **security/data-integrity risk and user-impact first**, then P0 functional gaps, then UX/feature builds, while keeping every QA P0 tracked.

| Priority | Total | Confirmed | Partly confirmed | Decision needed | Not a bug |
|---|---:|---:|---:|---:|---:|
| P0 | 74 | 68 | 5 | 1 | 0 |
| P1 | 153 | 131 | 17 | 5 | 0 |
| P2 | 213 | 167 | 32 | 12 | 2 |
| P3 | 38 | 28 | 6 | 3 | 1 |
| V (verification) | 45 | 15 | 6 | 1 | 23 |
| D (decision) | 41 | 0 | 1 | 40 | 0 |
| **Total** | **564** | **409** | **67** | **62** | **26** |

Key constraints carried from the review:
- Fix only **verified claims** (Confirmed / confirmed prongs of Partly confirmed). Claims that are `False positive`, `Already fixed`, `As designed` or `Not a bug` must not be "fixed".
- Decision-gated items require a PO/security answer before implementation; see §5 and `final-report.md` §6.
- Independent second pass corrected MDA-220 C2 and MDA-234 C2: the "Enter+blur duplicate PATCH" claim is **withdrawn** (unsubstantiated static over-inference). Do not add a dedupe fix for it unless runtime reproduction shows it.
- Several visual/keyboard claims remain Blocked pending an authenticated browser session; PostgreSQL claims require a PostgreSQL run (SQLite cannot prove lock behaviour). No accounts may be created/seeded without approval; no passwords in chat/tickets.

## 1. Wave overview

| Wave | Scope | Count | Gate |
|---|---|---:|---|
| 0 | Decisions required before affected work (P0 decision items + policy gates) | 2 P0 items + cross-cutting decisions | PO/security |
| 1A | Backend security & data-integrity fixes (start now) | 10 P0 | None (confirm MDA-263 BRD policy) |
| 1B | Decision-gated P0 security fixes | 3 P0 | DEC-01 commercial role model; equipment read-scope policy |
| 1C | Cycle-count save-loss fix (data-loss, dashboard) | 3 P0 | Option (a) disable-all vs (b) per-line queue |
| 2 | P0 functional and workflow fixes in existing screens/builds | 56 P0 | Per workstream (see §4) |
| 3 | Decision-then-build P0 workflow items | 2 P0 | MDA-184 posting policy; MDA-221 setup model |
| 4 | P1/P2/P3 backlog (P1 security candidates first, then remaining) | 404 IDs | Per group/decision |

P0 reconciliation: 10 + 3 + 3 + 56 + 2 = **74**. All P0 IDs are mapped in the tables below.

---

## 2. Wave 0 — decisions and policy gates

| Item | Affected IDs | Decision / gate | Owner |
|---|---|---|---|
| Supplier-receipt posting/cost policy (`g05-p0-policy`) | MDA-184 (P0 Decision needed) | May `master_data_admin` post receipts / enter received cost, or keep `RECEIPT_ROLES = inventory_user/system_admin`? Resolve matrix vs MW-18 contradiction. | PO |
| Cycle-count setup model | MDA-221 (P0 Partly; C3 Decision needed) | Option A draft model (new form creates draft + preview) vs B/C alternatives; concrete gaps confirmed independently. | PO/UX |
| Commercial role model (`DEC-01`) | RM-039, RM-048 (and P1 RM-013, RM-035–038, RM-043, RM-049) | Which roles may create/update/issue/accept/reject/amend/PDF/send quotations/POs and approve releases; finance role definition. | PO + security |
| Equipment read-scope policy | MDA-302 (P0 Partly; C2 Decision needed) | Role allow-list and data scope for `GET /v1/equipment` and `/{id}` consistent with BRD (Website No; Android per-centre reads). | PO/architecture |
| Centre role policy confirmation | MDA-263, MDA-269 | Confirm BRD v1.0 matrix (Website No centre master; catalogue publication only) with no delta granting read-only centre access. | PO/security |
| P1 decision gates | RM-058, RM-072, RM-047, MDA-248, MDA-259, etc. | Role gates / report API policy / finance export scope decisions noted in `final-report.md` §6 and `open-items.md`. | PO/security |

No other Wave 0 decision blocks Wave 1A. Start Wave 1A immediately; open decisions in parallel.

---

## 3. Wave 1 — security and data integrity (16 P0)

### 3.1 Wave 1A — start now (10 P0)

| Bug | TODO | Verified defect | Proposed fix | Required tests / verification |
|---|---|---|---|---|
| **RM-018** | `g09-build-postgres` | `decide` locks change request with unrestricted `.with_for_update()` while `centre` is `lazy='joined'`, emitting LEFT OUTER JOIN ... FOR UPDATE; PostgreSQL raises `FeatureNotSupported`, so centre approvals fail before saving (QA live request log; SQL compiled against model). | Scope the lock: `options(lazyload(CentreChangeRequest.centre))` or `.with_for_update(of=CentreChangeRequest)` (keep row lock on request only); confirm emitted SQL has no outer-joined locked table. | PostgreSQL runtime test (RM-019) approving a pending request; SQL compile regression test; existing SQLite sequential tests retained. |
| **RM-019** | `g09-build-postgres` | Tests use `sqlite://` only (`conftest.py`); no PostgreSQL test harness/fixture; CI has no PostgreSQL service. | Add PostgreSQL test layer: configurable test database URL, PostgreSQL service/fixture (CI/local Docker), schema create, apply to locking/concurrency decision paths. | PostgreSQL suite runs for change-request approve/update/return paths; failure reproduces on pre-fix code and passes post-fix. |
| **RM-021** | `g09-build-postgres` | Post-fix verification static wiring confirmed, but runtime verification blocked on RM-018/RM-019. | After RM-018/019, add PostgreSQL assertions: approve create/update applies centre + address/version + audit in one transaction, concurrent decisions yield one success/409, notification enqueue recipient/template. | PostgreSQL integration assertions; keep SQLite tests; document evidence on RM-021 record tracker. |
| **IU-040** | `g04-build-integrity` | `create_stock_transfer` validates total availability but not per-`(material, condition)` bucket under the same locks; condition bucket stock can go negative/corrupt. | Validate requested quantity per condition bucket atomically under existing locks in `create_stock_transfer`; raise the established insufficient-stock conflict; no schema change expected. | Backend pytest: request exceeding one condition bucket rejected (new/used separate), total-available succeeds; concurrent/duplicate request checks; keep existing transfer tests green. |
| **IU-048** | `g04-build-integrity` | Umbrella for IU-040 stock math/preview; backend condition-bucket fix plus preview math. | Implement backend IU-040 first; then shared preview math in Wave 2 (IU-015/023/035/041/MDA-192). | Backend tests as IU-040; preview component tests tied to Wave 2. |
| **MDA-299** | `g10-build-security` | `review_equipment_model` has no row lock, no `model_review_state == pending` guard and no idempotency replay/save_result; retry/second review silently overwrites state/note/reviewer/time; reject accepts blank note. | Load equipment with row lock (verify PostgreSQL behaviour), require pending state else 409 conflict (e.g. `EQUIPMENT_REVIEW_STATE_CONFLICT`); require note for reject; add idempotency get_replay/save_result to route for `request_id`; preserve existing role gate. | Backend pytest: second review of reviewed item returns 409; replay same request_id returns prior result without overwrite; blank reject note rejected; role tests; PostgreSQL lock check. |
| **RM-044** | None → new `g12-build-approvals` task | Multi-step approval rejection sets entity draft/rejected but leaves sibling pending `ApprovalDecision` rows actionable; reissue creates new batch leaving stale pending rows; inbox filters only pending + earlier, no active-batch/entity-status check. | On any rejection, cancel/terminal-mark all other pending decisions in the batch; on reissue close/cancel stale batch rows; filter inbox to active batch/entity state; audit cancellation. | Backend tests: two-step approval rejection removes step 2 from inbox/decide; reissue new batch; stale rows not decidable; single-step existing test stays green. |
| **RM-029** | `g12-build-export` | Invalid date bounds are silently omitted by `buildFinanceExportQuery`, so `from=2026-02-31` exports all dates; page shows `windowError` but Download anchors stay active; proxy uses same helper with no window validation; `lib/finance-export.test.ts` currently asserts the drop. | Strict validation shared by page/lib/proxy: invalid format returns error/no query; disable or block download anchors when `windowError`; proxy returns 400/422 without calling backend on invalid/reversed bounds; add scope/audience note. | Update `lib/finance-export.test.ts` cases for reject invalid; component tests for disabled downloads; route/proxy tests for invalid/reversed/half-invalid; manual checks of all three QA cases. |
| **MDA-263** | None → new `g08-role-align` security task | `website_admin` is in `INTERNAL_ROLES` and gets centre nav/page access (`/centres`, `/centres/[id]`) while BRD v1.0 matrix/control book say Website No centre master access; backend centre reads use `require_actor`; no denial tests. | Confirm no BRD delta; align centre page/route/nav role sets (exclude `website_admin` from centre access; consider a centre-specific role set rather than broad `INTERNAL_ROLES`) and backend role gates per confirmed policy; update `access.test` expectations. | `domain/access.test` matrix updated; backend 403 tests for `website_admin` on centre routes (and allowed roles unaffected); nav tests; security sign-off. |
| **MDA-269** | None (duplicate MDA-263) | Duplicate of MDA-263 (Website Admin conflict). | Close together with MDA-263; same fix and tests. | Same as MDA-263. |

### 3.2 Wave 1B — decision-gated P0 security (3 P0)

| Bug | TODO | Verified defect | Proposed fix | Required tests | Gate |
|---|---|---|---|---|---|
| **RM-039** | `g12-build-security` | Quotation/PO write routes use `require_actor` + ticket-edit `_ensure_update` (`ensure_can_update`: admin/ticket visitor/assigned manager); `field_visitor`/`website_admin`/others could write commercial documents without commercial role; no negative role tests. | Replace ticket-edit-only gate on all quote/PO write routes (create/update/issue/accept/reject/amend/PDF/send) with explicit commercial permission model; align rules/delegations/admin gates; add denial tests for `field_visitor`/`website_admin` and allowed-role matrix. | Backend pytest role matrix (403 for field_visitor/website_admin; allowed commercial roles pass); update existing role tests. | DEC-01 + finance role decision (RM-013). |
| **RM-048** | `g12-build-security` | Same root as RM-039; commercial write permissions follow ticket-edit scope, not commercial roles; team-write policy undefined; read/write asymmetry. | Implement the approved commercial write model once for RM-039/RM-048/RM-035–038/RM-043/RM-049; document read/write matrix; add per-action permission tests. | Role/action permission matrix tests; team-scope tests per decision. | DEC-01. |
| **MDA-302** | `g10-build-security` | `GET /v1/equipment` list/detail depend only on `require_actor`; any active actor can read all equipment; `EquipmentOut` lacks created_by/centre name; BRD says Website No; Android uses per-centre reads. | Implement approved read-scope policy: role allow-list plus actor/team/centre scope on list/detail; include needed display fields (created_by/centre name) if approved; add negative role/scope tests. | Backend pytest 403/scope tests per role (`field_visitor`/`website_admin` etc.); Android contract check. | Equipment read-scope decision (Wave 0). |

### 3.3 Wave 1C — cycle-count silent edit loss (3 P0)

| Bug | TODO | Verified defect | Proposed fix | Required tests |
|---|---|---|---|---|
| **MDA-211** | `g06-build-save` | `persistLine` returns false and drops edits when another line is saving; no per-line unsaved/failed/Retry state; savedAt global and stale on failure. | Choose (a) disable all line inputs/buttons while any save is in flight with visible Saving status, or (b) per-line serialised save queue with dirty/Unsaved/Retry and per-line status; clear/scope `savedAt`; block submit while unsaved/failed. | Component tests (slow save on line A + edit line B persists); failure-state pill/retry tests; 390/768/1440 keyboard check. |
| **MDA-220** | `g06-build-save` | Same root: concurrent edits on other lines silently dropped during save round-trip; C2 duplicate Enter+blur PATCH is withdrawn (not a bug statically). | Same shared CycleCountSheet fix as MDA-211; do not add blur-dedupe unless runtime reproduction demonstrates duplicate PATCH. | Same tests; C4 acceptance verified on C1 only. |
| **MDA-234** | `g06-build-save` | Duplicate root of MDA-211/MDA-220 (same single-line lock); C2 withdrawn. | Same shared fix; close all three together. | Same tests (race coverage). |

---

## 4. Wave 2 — P0 functional and workflow fixes (56 P0)

Sequence within Wave 2 by user impact and shared-root efficiency: G05 receipts and G04 transfer preview fixes first (direct stock-impact errors), then G09 decision safety, then G06/G10/G12/G11 UX builds.

### 4.1 G05 Supplier receipts — `g05-build-form` / `g05-build-history` (11 P0)

| Bug | TODO | Verified gap | Proposed fix | Tests / notes |
|---|---|---|---|---|
| IU-055 | `g05-build-form` | Receipt preview uses wrong location. | Resolve preview row strictly by selected `locationId`; no fallback to `default_location_id`/`availability[0]`; explicit 0/unavailable copy when absent. | Component/unit tests for selected-location prediction. |
| IU-059 | `g05-build-form` | Same preview bug (duplicate IU-055/MDA-151). | Fix once with IU-055/MDA-151/MDA-182; close duplicates. | Same tests. |
| MDA-151 | `g05-build-form` | Same wrong-location fallback preview. | Same shared fix. | Same tests. |
| MDA-182 | `g05-build-form` | Priority-list duplicate of MDA-151. | Same shared fix. | Same tests. |
| MDA-150 | `g05-build-form` | Materials beyond first 200 unselectable (`/v1/materials?limit=200` catalog; search resolves only in catalog). | Add direct material-by-ID read endpoint or reliable search-result carry-through; remove silent 200 cap/truncation; picker/truncation hints; keep active filter. | Backend route tests + dashboard component tests with >200 catalog fixture. |
| MDA-181 | `g05-build-form` | Duplicate of MDA-150. | Same shared fix. | Same tests. |
| MDA-152 | `g05-build-form` | Header values lost on Choose another material (state only; link built from URL params). | Persist draft header (URL/sessionStorage or draft save) across material choice; truthful hint. | Component/unit tests for draft persistence. |
| MDA-183 | `g05-build-form` | Duplicate of MDA-152. | Same shared fix. | Same tests. |
| MDA-153 | `g05-build-form` | Keyboard/scanner flow: autoFocus Quantity (wedge misfocus), no Enter-next/Ctrl+Enter add-another, button sizes <44px, inline layout. | Set autofocus to scan input; implement Enter-to-next, Ctrl/Cmd+Enter add-another, 44px controls, single-column `.receipt-form` at narrow widths. | Component/e2e keyboard + scanner simulation; 390/768/1440 check. |
| MDA-149 | `g05-build-history` | Receipts/picker tables reuse 5-col `.ledger` grid for 7/4 cells; wrapping/squeezed button; mobile hides headers without labels. | Dedicated responsive grids (`.receipts-ledger`/`.receipt-picker` or shared responsive-table component) with mobile data-labels/overflow handling. | Component/e2e visual at 390/768/1440; no reliance on header-only labels. |
| MDA-180 | `g05-build-history` | Duplicate of MDA-149. | Same shared fix. | Same tests. |

### 4.2 G04 Stock transfers — `g04-build-wizard` (6 P0)

| Bug | TODO | Verified gap | Proposed fix | Tests / notes |
|---|---|---|---|---|
| IU-015 | `g04-build-wizard` | Preview clamps projected source at 0 and hides shortfall; server blocking already exists. | Replace clamp with typed "Short by N" shortfall; disable dispatch while any line short; keep server `TRANSFER_SOURCE_INSUFFICIENT` authoritative. | Component/unit tests; preview math tests. |
| IU-023 | `g04-build-wizard` | Same preview clamp/hide. | Shared fix with IU-015/041/MDA-192. | Same tests. |
| IU-041 | `g04-build-wizard` | Preview hides shortage/missing row. | Render source/destination projection for selected condition; missing availability row treated as 0 at selected location with explicit copy. | Same tests. |
| MDA-192 | `g04-build-wizard` | Duplicate root (no "Short by N"/disabled dispatch). | Same shared fix; close duplicate root. | Same tests. |
| IU-035 | `g04-build-wizard` | Partly confirmed: preview not condition-aware; QA-104 fixture Blocked. | Make preview condition-aware (selected condition projected); missing rows 0 for selected location. | Unit/component tests; QA fixture check optional if supplied. |
| IU-028 | `g04-build-wizard` | Partly confirmed: grid/mobile labels/preview/mixed-unit totals confirmed; 390px shell scroll Blocked. | Implement layout/mobile labels, preview math and mixed-unit handling; keep 390px shell overflow as Blocked pending authenticated browser measurement. | Component/e2e; browser viewport test when session available. |

### 4.3 G07 Inventory landing — `g07-build-inventory` (1 P0)

| Bug | TODO | Verified gap | Proposed fix | Tests / notes |
|---|---|---|---|---|
| IU-003 | `g07-build-inventory` | Failed data loads shown as empty; header CTA "Record stock movement" always shown. | Track per-fetch failure states; suppress empty-state text and destructive/entry CTAs on failure; render explicit error/retry banners for pending rows/summary, availability, low-stock summary, unassigned balances, ledger, locations, centres. | Component/unit tests injecting rejected fetches for each section. |

### 4.4 G09 Centre queue, duplicates, readiness, correction (12 P0)

| Bug | TODO | Verified gap | Proposed fix | Tests / notes |
|---|---|---|---|---|
| MDA-073 | `g09-build-queue` | `N pending` is `items.length` of first 100; no tab counts/backend counts. | Add scoped backend counts per status; truthful header/tabs. | Backend count tests + page tests. |
| MDA-074 | `g09-build-queue` | Queue truncates at 100; `next_cursor` unused; no pager. | Cursor pager preserving status/query in URL (Load older/Newer). | Page tests with paginated fixture. |
| MDA-075 | `g09-build-queue` | Context lost between queue list/detail/decision. | Thread validated `returnTo` (status/cursor/anchor) through links, breadcrumb/back, decision redirect. | Component/e2e navigation tests. |
| MDA-076 | `g09-build-queue` | Generic unnamed decision banner. | Use `DecisionResponse.centre_id`/request id to render named outcome + Open centre / Back to pending link. | Page/action test. |
| MDA-077 | `g09-build-queue` | Reviewer note wiped on errors; no inline errors/confirmation. | Refactor DecisionForm to preserve note on error with inline validation and confirmation for Reject/Return. | Component tests for error preservation/confirm. |
| MDA-100 | `g09-build-queue` | Reject note optional while return requires; notification lacks recipient_user_id/curated title; no centre link/idempotency test. | Enforce reject note server-side per decision; fix notification recipient/title; close trail tests. | Backend/action tests. |
| MDA-078 | `g09-build-duplicates` | Approve has no pre-flight blockers/side-effect warning/duplicate warning. | Surface server readiness data on detail; disable/confirm Approve per blockers; duplicate warning near Approve. | Component tests; backend readiness response. |
| MDA-090 | `g09-build-duplicates` | Duplicate of MDA-078 (approve blind to duplicates/readiness). | Shared fix with MDA-078/MDA-097. | Same tests. |
| MDA-096 | `g09-build-duplicates` | Duplicate resolution unimplemented (MatchList informational; no Link-to-centre/Reject-as-duplicate; merge path deferred). | Implement Link/Reject-as-duplicate actions, expose `duplicate_candidate_id`, backend endpoints and audit/notify; keep merge as decision/out of scope unless approved. | Backend action tests + component tests. |
| MDA-097 | `g09-build-duplicates` | No approval readiness pre-check endpoint/UI; Approve always enabled; failures appear after submit. | Add server/IPC readiness pre-check (mandatory fields, centre code availability, tax IDs, stale version, required checks) and gate Approve. | Backend endpoint tests + component tests. |
| MDA-098 | `g09-build-correction` | Centre detail lacks Propose correction form and contact-verification panel though APIs exist. | Add role-gated Propose correction form (allowed fields, current vs proposed) and contact-verification UI using existing routes. | Component/e2e tests; API contract unchanged. |
| MDA-099 | `g09-build-correction` | Queue detail lacks prior requests/version/last-approved/history link; centre detail only shows version in PageHeader. | Add "Previous requests for this centre" panel using `GET /v1/change-requests?centre_id=`; show version/last approved on Record panel; define version-history source/link. | Component tests + backend filter test. |

### 4.5 G06 Cycle counts UX — `g06-build-scan` / `g06-build-lifecycle` (7 P0)

| Bug | TODO | Verified gap | Proposed fix | Tests / notes |
|---|---|---|---|---|
| MDA-210 | `g06-build-scan` | Scanner loop broken: no scan-bar autofocus, toolbar not sticky, focus moves to next line not scan bar; short numeric barcodes accepted as counts. | Autofocus scan input on in-progress load; sticky toolbar/progress; Enter saves and returns focus to scan bar (or explicit mode); reject/redirect scan input arriving in qty field; 390/768/1440 responsive. | Component/e2e wedge-scan flow test. |
| MDA-217 | `g06-build-scan` | Same root as MDA-210 plus multi-match/substring search risk. | Shared scanner-first implementation; show multi-match disambiguation rather than first match; preserve search clearance rules. | Same tests + multi-match cases. |
| MDA-232 | `g06-build-scan` | Duplicate of MDA-210/MDA-217 (B-1 scanner loop). | Shared fix; close together. | Same tests. |
| MDA-218 | `g06-build-scan` | Condition only in muted meta/unit; risk counting into wrong condition bucket. | Prominent condition badge/pill in card heading (new vs used); keep unit label (already fixed). | Component test/visual check. |
| MDA-219 | `g06-build-scan` | Line action microcopy/status pill value absent (Counted zero/Not counted consequences unclear). | Inline consequence microcopy per action; status pill includes value/state; keep existing aria labels. | Component tests + accessibility check. |
| MDA-222 | `g06-build-lifecycle` | Stale-stock recovery: no snapshot timestamp/manual refresh; refresh clears counts silently; error banner raw details. | Show snapshot captured timestamp + manual Refresh with confirmation listing cleared count; human-readable stale error details. | Component tests; API behavior tests where needed. |
| MDA-233 | `g06-build-lifecycle` | Blind "0 match" leaks `match_count` sub-label while expected hidden. | Render match sub-label only when `reveal_expected` true; hide in blind in-progress. | Component/unit test for blind state. |

### 4.6 G10 Equipment model review UX — `g10-build-review` (5 P0)

| Bug | TODO | Verified gap | Proposed fix | Tests / notes |
|---|---|---|---|---|
| MDA-016 | `g10-build-review` | Review card shows no nameplate photo or no-photo state though API sends `nameplate_attachment_id`. | Add thumbnail via `/api/attachments/{id}` with full-size link/alt and explicit "No nameplate photo" state. | Component test + attachment access check. |
| MDA-017 | `g10-build-review` | Decision loses queue context (returnTo q/cursor/anchor). | Thread validated returnTo through review form/action redirect; restore list position. | Component/action tests. |
| MDA-018 | `g10-build-review` | Errors wipe review form values. | Refactor ModelReviewForm to `useActionState`/client validation preserving values and inline errors. | Component tests. |
| MDA-019 | `g10-build-review` | Decisions unclear/easy to misclick; reject note optional; picker always enabled. | Outcome labels, require reject note, reject confirmation, disable picker when not applicable. | Component tests. |
| MDA-292 | `g10-build-review` | Review card lacks evidence context (Make/Serial/Centre/Saved only; no created_by/warranty/asset/install fields). | Enrich card with nameplate thumbnail, asset/install/warranty/model fields, centre name fallback, reviewer context per available schema. | Component tests; backend field check. |

### 4.7 G12 Commercial workspace — `g12-build-workspace` (4 P0)

| Bug | TODO | Verified gap | Proposed fix | Tests / notes |
|---|---|---|---|---|
| MDA-119 | `g12-build-workspace` | Every register row links to `/tickets/{ticket_id}`; `master_data_admin` dead-ends (ticket page requires TICKET_APPROVER_ROLES); no commercial detail page. | Add commercial document detail route(s) or role-aware destination; link quotation/PO properly. | Route/page tests with role fixtures. |
| MDA-120 | `g12-build-workspace` | Register has two status chip strips only; no compact filter bar/search/date/value/centre/engineer filters or clear-all chips; backend lacks `q`. | Add compact filter bar + URL-persisted state + backend `q`/params as agreed; chips + Clear. | Component tests + backend filter tests. |
| MDA-121 | `g12-build-workspace` | No conversion/ageing KPI row; subtitle claims conversion; list API has items+next_cursor only. | Add scoped KPI/ageing summary API and UI row, or correct subtitle if PO rejects new API (needs scope decision); tests. | Backend summary tests + page tests. |
| MDA-122 | `g12-build-workspace` | Pending/amended quotes show "Draft"; no version badge; single generic empty state with no Clear CTA. | Label pending/approved/amended states accurately; version badge; status-aware empty states with Clear filters CTA. | Component tests. |

### 4.8 G11 Models and service types — `g11-build-models` / `g11-build-service-types` (10 P0)

| Bug | TODO | Verified gap | Proposed fix | Tests / notes |
|---|---|---|---|---|
| MDA-037 | `g11-build-models` | No Create model UI; review link/inline creation missing; create role gate inconsistency. | Consolidate MDA-024/030/037: admin create-model form + optional create-and-link in review; align role gate (`POST /v1/models`). | Component tests + backend role tests. |
| MDA-038 | `g11-build-models` | No inline consequence explanations on model form; Brand bullet must say fills Make only when blank. | Add helper text near fields per bullets; fix Brand wording. | Component/copy tests. |
| MDA-039 | `g11-build-models` | No per-model feedback/position/inline errors/value preservation. | One client form per model with `useActionState` inline errors, preserve values and focus/place. | Component tests. |
| MDA-040 | `g11-build-models` | No search/filter/pagination/URL state on admin models. | Search q, status tabs, URL params, cursor/pagination; align with `/v1/models` capability (add pagination if needed). | Component tests + backend model list query tests. |
| MDA-041 | `g11-build-models` | No deactivation confirmation, cancel or usage count. | Wrap deactivation in ConfirmActionForm with consequence/usage count from backend. | Component tests + backend count endpoint test. |
| MDA-053 | `g11-build-service-types` | Generic banners/lost place/no panel focus on service types. | Per-record updated anchor/panel focus, named banner, preserve scroll. | Component/action tests. |
| MDA-054 | `g11-build-service-types` | Errors wipe typed input; no inline errors/pending/idempotency. | Client/useActionState form preserving values + inline errors + pending + idempotency key. | Component tests. |
| MDA-055 | `g11-build-service-types` | Plain textarea checklist with silent trim/dedupe/limits; no counter/preview. | Checklist row editor with Add/Remove/reorder, Enter adds, limits/counters/preview. | Component tests. |
| MDA-056 | `g11-build-service-types` | Helper copy mismatches backend; no code suggestion/preview/client validation. | Update Code hint/pattern + prefill/preview per backend normalisation. | Component tests. |
| MDA-057 | `g11-build-service-types` | No deactivation confirmation; independent panel forms wipe other unsaved panels on save. | ConfirmActionForm with consequences; dirty tracking/unsaved guard across panels. | Component tests. |

---

## 5. Wave 3 — decision-then-build P0 items (2 P0)

| Bug | TODO | Confirmed gaps independent of decision | Decision needed | Implementation after decision |
|---|---|---|---|---|
| **MDA-184** | `g05-p0-policy` | `RECEIPT_ROLES = inventory_user/system_admin`; `master_data_admin` excluded from posting/cost entry though MW-18 implies cost role; contradiction real. | Decide receipt posting/cost-entry policy (Wave 0). | Apply chosen role set in dashboard `access.ts` + backend `deps.py`/receipt routes; tests for allowed/denied roles and cost visibility. |
| **MDA-221** | `g06-build-lifecycle` | New form has no preview/line count; draft model unreachable from UI; recount editable; stale error keeps previous form. | Choose draft/preview model (A draft + preview panel vs alternatives) and recount lock behavior. | Implement preview/line count, draft start path, recount lock, error-state handling; component/e2e tests. |

---

## 6. Wave 4 — P1/P2/P3 and verification/decision rows

- **P1 (153 rows; 148 Confirmed/Partly, 5 Decision needed):** after Wave 1, run a **P1 security/integrity batch** before broad UX work: IU-007 (second approver escalation), MDA-013 (duplicate Engineer kits per user), MDA-300 (EQ-F-02 nameplate access guard), RM-058 (centre role gates; overlaps MDA-263/269), RM-072 (report API role policy; decision), RM-047 (finance export scope), MDA-207 (recount not locked), MDA-248 (inventory_user cycle counts role), MDA-259 (MDA centres role), MDA-239/240/241 (audit/approver pre-checks), MDA-111 (pending_approval unfilterable). Then batch remaining P1 by TODO group — largest: `g06-build-lifecycle` (18), `g09-build-queue` (16), `g12-build-workspace` (15), `g01-build-shell` (8), `g13-build-results` (8), `g10-build-review` (8), `g08-build-workflow` (7), `g13-build-validation` (7).
- **P2 (213 rows; 199 Confirmed/Partly, 12 Decision needed, 2 Not a bug):** batch by module/TODO after P0/P1; many are UX/accessibility/consistency polish and can be grouped with adjacent P0/P1 fixes in the same component to avoid repeated edits.
- **P3 (38 rows; 34 Confirmed/Partly, 3 Decision needed, 1 Not a bug):** lowest priority; group into cleanup/polish passes.
- **V rows (45):** verification-only; 23 Not a bug (no change required), 15 Confirmed + 6 Partly confirmed represent real gaps found by verification QA items — fold into the same workstream tasks; 1 Decision needed. Not separately listed here; see latest JSONL records.
- **D rows (41):** 40 Decision needed + 1 Partly confirmed; these are the PO/security decision backlog in `final-report.md` §6 and `open-items.md`; resolve in parallel with Waves 1–2, no code until decided.

---

## 7. Prerequisites, test strategy and definition of done

### 7.1 Environment/data prerequisites (from `open-items.md`)
- **PostgreSQL:** required for RM-018/RM-019/RM-021 verification and any row-lock change (MDA-299, IU-040) where PostgreSQL semantics matter. Provision local/CI PostgreSQL service; do not claim lock fixes from SQLite tests alone.
- **Authenticated browser sessions:** `inventory_user`, `master_data_admin`, `reporting_manager`, `system_admin`, `website_admin`, `field_visitor` as needed for role and 390/768/1440px keyboard/visual checks. Do not create/seed accounts without explicit approval; never share passwords in chat or records.
- **QA fixtures/data:** >200 materials catalog, QA-104 condition fixture, transfer fixtures (van/engineer/serialised), stock_locations rows for IU-068; use isolated test databases/fixtures rather than production data.
- **Test harness:** backend `pytest`; dashboard `npm run typecheck`, `lint`, `test`, `build`; component/e2e coverage to be added alongside fixes (current dashboard vitest is node-env lib/domain/infra; Playwright only login-a11y).

### 7.2 Per-fix workflow
1. Write a failing regression test/reproduction first (backend test for API/service/DB; component/unit test for UI; PostgreSQL test for locks; browser check for layout/keyboard claims).
2. Implement the minimal fix in the owning module (backend service/route or dashboard page/action/component); avoid broad refactors outside the bug scope.
3. Run targeted tests, then the relevant full suite(s): backend `pytest -q`; dashboard `npm run typecheck`, `npm run lint`, `npm run test`, and `npm run build` when UI/routes change.
4. For shared roots, fix once and close all duplicate IDs together with cross-references (e.g., IU-055/IU-059/MDA-151/MDA-182; MDA-211/MDA-220/MDA-234; MDA-263/MDA-269; RM-039/RM-048; IU-040/IU-048; RM-018/RM-019/RM-021).
5. Record evidence per bug ID (commit, files, test names/results, browser/PG evidence). Do **not** rewrite historical review records; if a fix changes a previously recorded verdict or claim, append a corrected record in the review workflow rather than editing old lines.
6. For new TODO items (MDA-263, MDA-269, RM-044, etc.) add named tasks with acceptance criteria to the TODO register through the normal process; the review itself did not modify TODO files.

### 7.3 Definition of done (per bug)
- Confirmed defect(s) fixed in code with regression test(s) that fail before and pass after (or documented browser/PostgreSQL evidence where automation is not available).
- No regressions in related suites; role/scope tests updated if policy-gated; accessibility/keyboard criteria met where claimed.
- Duplicate/shared-root bugs closed together with evidence referencing the same fix.
- Blocked claims remain Blocked until required evidence (browser/PG/session/dataset) is actually captured; never mark them resolved by static reasoning alone.
- Decision-gated bugs remain open until the decision is recorded; then implement per decision and add tests.

## 8. Recommended execution order

1. **Batch 1 (backend integrity/security, no decision dependency):** RM-018 + RM-019 + RM-021 (PostgreSQL lock + test harness), IU-040 + IU-048 (condition bucket), MDA-299 (equipment review state guard), RM-044 (orphan approval steps), RM-029 (finance export validation), MDA-263 + MDA-269 (centre role alignment).
2. **Batch 2 (dashboard data-loss):** MDA-211 + MDA-220 + MDA-234 (cycle-count save loss; pick option (a) or (b)).
3. **Batch 3 (decision-gated security):** RM-039 + RM-048 after DEC-01; MDA-302 after equipment scope decision.
4. **Batch 4 (P0 functional):** G05 receipts group → G04 preview group → G09 decision-safety group → G06 scanner/UX → G10 review UX → G12 workspace → G11 master data; fold P1 security candidates alongside related items.
5. **Batch 5:** P1 by TODO group, then P2/P3; resolve decisions from `final-report.md` §6 in parallel.
