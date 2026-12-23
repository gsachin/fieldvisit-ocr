# QA 564-bug review — consolidated final report

**Date:** 2026-12-23
**Repository/branch/HEAD:** `gsachin/fieldvisit-ocr`, `manual-qa-fix`, `55cb443e24a0a9b165d4cc18aa72c075e369be25` (reviewed read-only)
**Sources:** `docs/Enriched_QA_Regression_Backlog_v2.docx`, original `docs/QA_564_bug_TODO_review.xlsx`, TODO files `docs/qa-reg-todos.md` / `docs/qa-reg-todos-WIP-status.md`, live source/tests.
**Outputs:** latest-per-ID records in `docs/qa-review/review_results.jsonl`; Dev columns 18–28 in `docs/qa-review/QA_564_bug_TODO_review.dev-review.xlsx`; details in `review_progress.md`, `open-items.md`, `continuation-handoff.md`, `second_pass/README.md`.

## 0. Coverage, verdicts and validation

- **564/564 IDs reviewed** (IU-001–IU-134, IR-001–IR-009, MDA-001–MDA-325, RM-001–RM-085, WA-001–WA-011), one bug at a time in workbook order, claim-by-claim.
- **Independent second pass completed** for 139 unique IDs (74 P0s + 9 special extra FP/AF/AD IDs + 56 random 10% sample, seed 564): **139/139 overall verdicts agree**; 2 claim-level corrections (MDA-220 C2, MDA-234 C2 duplicate Enter+blur PATCH → Not a bug). See `docs/qa-review/second_pass/README.md`.
- **Overall verdicts (564):** Confirmed **409**, Partly confirmed **67**, Decision needed **62**, Not a bug **26**.
- **Claim verdicts (2,612):** Confirmed **2,036**; Partly confirmed **42**; Not a bug **397**; Decision needed **98**; Blocked **28**; False positive **5**; Already fixed **2**; As designed **4**.
- **Final validation (fresh reopen):** JSONL 865 non-empty lines, 0 parse errors, 564 unique IDs matching the original workbook ID set, 0 record-validation errors; workbook copy rows 2–565, 6,204 `Dev:` cells, 0 sync mismatches, no cells beyond column 28; original `Bugs!A:Q` 9,605 cells 0 diffs vs untouched source workbook.
- **Limits:** static read-only verification (source/tests/migrations/SQL compile/DOCX/workbook). No authenticated browser session, live PostgreSQL run, or pytest/vitest re-execution; QA DOCX runtime logs quoted as QA evidence. No app code, tests, TODOs, configuration, accounts, seed or persistent data changed; original workbook untouched; sensitive values not reproduced.

---

## 1. False positive claims (5 claims / 5 IDs)

| Bug | Claim | What was disproved / scope |
|---|---|---|
| IU-004 | C4 | A `Clear` link already exists and resets all currently supported ledger filters (type/location/centre/from/to/cursor). This disproves only the narrow "no clear-all control" assertion; new filters/chips remain Decision needed. |
| IU-010 | C1 | The narrow on-page non-actionability claim is disproved: the Below-minimum card links to filtered rows (`stock_status=low`) and replenishment rows provide Record stock. Off-page proactive alert request remains Decision needed. |
| IU-116 | C3 | Overbroad "no diff anywhere": approver queue detail builds proposed-vs-current diff rows from previous/proposed values (`queue/[id]/page.tsx` `updateRows`/`createRows`). Gap is real for requesters and centre list/detail pages only. |
| MDA-015 | C4 | Developer diff assertion unsubstantiated: `git status --porcelain` clean for inventory page/globals.css; no commit/diff for the claimed fresh grid improvement; typecheck/lint pass does not substantiate it. C2/C3 confirm live layout defects. |
| RM-016 | C4 | Claim that defect #19 is fixed on PostgreSQL is false: unrestricted `with_for_update()` on `select(CentreChangeRequest)` with `centre` relationship `lazy='joined'` emits LEFT OUTER JOIN; PostgreSQL rejects FOR UPDATE on nullable outer-join side (`FeatureNotSupported`), so approval fails before saving. |

Related non-FP outcomes: Already fixed IU-007 C2 and MDA-218 C3; As designed IU-008 C1/C3, IU-009 C3, IU-011 C3 (see §2–§3).

## 2. Already fixed claims (2 claims / 2 IDs)

| Bug | Claim | Evidence | Residual |
|---|---|---|---|
| IU-007 | C2 | Commit `9bb5b8e` added the no-approver UI notice; same code remains at HEAD (`inventory/[id]/page.tsx:160,211-218`, `inventory/page.tsx:486-490`; backend sets `no_approver_available` + audit). | Other claims on the bug may remain. |
| MDA-218 | C3 | Unit is already shown next to the input: `CycleCountSheet.tsx:489-492` label `Counted quantity ({line.unit})`; meta `:457` `Unit: {line.unit}`. | Does not satisfy new-vs-used distinctness (other claims remain Confirmed). |

## 3. As designed claims (4 claims / 3 IDs)

| Bug | Claim(s) | Basis |
|---|---|---|
| IU-008 | C1, C3 | Materials Inventory role matrix makes `inventory_user` commercial fields read-only (MDA/system_admin edit); API cost/valuation masking uses `COST_ROLES`. Dashboard PO DEC-03 remains pending, so not a final cross-document policy resolution. |
| IU-009 | C3 | Approved role policy and API restrict cost/valuation fields to `COST_ROLES` (`master_data_admin`/`system_admin`); landing valuation is intentionally not shown. |
| IU-011 | C3 | Approved matrix excludes `field_visitor` from Inventory management routes while allowing scoped field materials/availability reads; role sets and route gates reflect that distinction (`GET /v1/materials` and `/v1/stock-locations` are unscoped `require_actor` reads with prices/cost masked; availability/barcode reads are kit-scoped). |

## 4. Wrong or partly wrong earlier feedback (10 IDs)

| Bug | Correction to earlier feedback |
|---|---|
| IU-001 | Earlier `Not a bug` verdict for the sidebar observation suppressed a genuine product-choice question; sidebar/navigation work maps to G01 if PO requests links. |
| IU-002 | Earlier "unproven" was too skeptical: first-pass Covered is supported by the actual G07 description/dependencies; separate existing overlap/reorder explanations from missing Available/Proposed definitions. |
| IU-003 | Earlier Covered overstates the task description: lookup-option failure and always-visible stock CTA are not explicitly spelled out. |
| IU-004 | Earlier Decision needed classification is appropriate, but its C4 False positive needed the exact QA wording and the distinction between a current `Clear` link and wiring future filters into it. |
| IU-005 | Earlier coverage assessment undercounted `g07-build-inventory`, which explicitly includes timezone and is backed by per-ID design/validation tasks. |
| IU-006 | Earlier Covered overstates explicit task scope; previous False positive for the general no-route claim narrowed to Not a bug because QA did not make that claim; missing row shortcut remains. |
| IU-010 | Earlier False positive was not adequately bounded: it disproves only on-page actionability, not the conditional off-page alert request; recommendation to add `d-iu-010` remains supported. |
| IU-011 | Earlier note that no task creates accounts is literal but not a blocker: `DEV_SETUP` documents one account per role; tracker must still require confirming role claims and recording both direct-URL outcomes. |
| IU-017 | Earlier note that `inventory_user` cannot open `/audit` is not a blocker to embedding existing AuditHistory: entity audit endpoint `/v1/audit/entities/{entity}/{id}` is separately authorized by `require_inventory`. |
| IU-019 | Earlier task-name-only `Covered` conclusion was premature: source/destination/material filters already exist in backend; code/actor/date search and totals/paging need backend work under `g04-build-records` (Backend contributor). |

## 5. Missing tasks (29 IDs)

Workbook `TODO None` / `Missing task` (no owning task or acceptance in repo TODO files).

| Bug | Missing task / coverage gap |
|---|---|
| IU-117 | Change-request submitter role policy/enforcement task and 403 negative tests (after decision). |
| IU-127 | Report/export backend role-gate task and role-matrix tests (after policy decision). |
| MDA-001 | Location form pickers for users/active stores (no locations task). |
| MDA-002 | Per-Kind required/optional labels and relevant link fields. |
| MDA-003 | Map backend `fields[]`/validation errors to field-level errors (aria-invalid/describedby). |
| MDA-004 | Preserve entered values after failed location create. |
| MDA-005 | Per-Kind inline guidance/helper copy for link fields. |
| MDA-006 | Expose linked user/warehouse names in `StockLocationOut`/table. |
| MDA-007 | Edit-location flow (PATCH; clarify `code` immutability). |
| MDA-008 | Search/q + active/inactive filter; blocked-location disable/confirmation. |
| MDA-012 | Umbrella G07 locations build task (selectors/errors/preserve/display/edit/search). |
| MDA-013 | Duplicate active engineer location data audit + uniqueness constraint/migration (P1). |
| MDA-111 | `pending_approval` status support/tests in approvals (TODO None). |
| MDA-172 | Report fields for receipts (supplier/GRN/invoice/line/location) + RM scope decision/task. |
| MDA-176 | Material report/CSV receipt refs + RM receipt scope task. |
| MDA-188 | Report/export receipt refs + RM visibility decision/task. |
| MDA-195 | Destination transfer notifications/reminders task/decision (if approved). |
| MDA-198 | Destination notifications/overdue visibility task (depends MDA-195/MDA-190). |
| MDA-247 | Reports count-adjustment trace fields (reason/count session/code) task. |
| MDA-251 | Reports count trace + RM inventory-visibility decision/documentation. |
| MDA-263 | Website Admin centre role-alignment security task + backend denial test. |
| MDA-269 | Website Admin centre role-alignment (duplicate MDA-263; no task). |
| MDA-317 | Queue filters/search + decision safety/confirmation task. |
| RM-028 | Approval reject-reason server enforcement/inline recovery/confirmation task. |
| RM-044 | Orphan approval step cancellation / multi-step rejection test task. |
| RM-045 | Reject-reason server enforcement/persistence/inbox exposure task. |
| RM-058 | Website Admin / change-request / contact-verification role alignment + tests. |
| RM-072 | Backend report/export role policy + role-matrix tests task. |
| WA-008 | Change-request submitter role policy/backend enforcement/negative tests. |

## 6. Decisions needed (by ID)

Full question text is in each latest JSONL record (`Decision needed` claim basis / corrected feedback) and in `open-items.md` ("Product and acceptance decisions").

### 6a. Overall verdict = Decision needed (62 IDs)

| Bug | Decision subject |
|---|---|
| IU-004 | Ledger material/status filters + active chips scope beyond S4/WF-09. |
| IU-008 | Commercial field edit rights ownership (DEC-03 vs Materials matrix). |
| IU-010 | Proactive off-page low-stock alerts vs in-page actions. |
| IU-025 | Transfer receive/cancel scoping and draft state (d-iu-025). |
| IU-045 | Transfer destination/owner scoping, draft status, receive/cancel policy. |
| IU-062 | G05 receipt cost/role policy contradiction (d-iu-062). |
| IU-065 | Receipt cost role policy (`master_data_admin` vs `system_admin`). |
| IU-074 | Receipt evidence capture / PO matching scope. |
| IU-075 | Optional document-level evidence capture scope (outside MVP?). |
| IU-076 | Used/refurbished goods receipt workflow for the role. |
| IU-077 | Multi-line GRN / bulk serial scanning scope (d-iu-077). |
| IU-093 | MVP intended scope/documentation (DEC-01) and backend scoping. |
| IU-095 | `reporting_manager` oversight access. |
| IU-096 | Cancellation metadata exposure to read-only `master_data_admin`. |
| IU-103 | Count location scoping. |
| IU-117 | Centre change-request submitter role policy (`INTERNAL_ROLES` vs approver). |
| IU-127 | Report/export API role policy (field-app exception vs `require_roles`). |
| IU-128 | Whether pure `inventory_user` needs the Visits tab. |
| IU-133 | Report totals and new report families scope agreement. |
| IR-002 | Cost handoff confirmation (d-ir-002). |
| MDA-009 | Whether Stores may be parented by Stores. |
| MDA-025 | Bulk grouping/linking scope (new scope?). |
| MDA-035 | Inactive+Published rule. |
| MDA-089 | Duplicate-resolution implementation case / stale audit DB-05 status. |
| MDA-118 | Commercial register sorting/CSV scope ("Scope agreed"). |
| MDA-130 | Commercial optional ideas only if approved. |
| MDA-131 | `reporting_manager` commercial role (d-mda-131). |
| MDA-132 | Commercial role policy (d-mda-132; DEC-01/DEC-03). |
| MDA-134 | Inventory/commercial link placement (keep out of `/commercial`?). |
| MDA-135 | Owner read-only panel new scope. |
| MDA-137 | Proposed finance role (d-mda-137). |
| MDA-167 | MDA cost role (d-mda-167). |
| MDA-168 | Cost capture role option (d-mda-168). |
| MDA-169 | Read-only review experience option (d-mda-169). |
| MDA-172 | RM oversight/receipt fields and scope (d-mda-172). |
| MDA-173 | Historical cost snapshot for RM receipts. |
| MDA-175 | Cost-role decision (d-mda-175). |
| MDA-176 | Material report receipt refs + RM scope. |
| MDA-184 | P0 supplier-receipt posting policy (`g05-p0-policy`). |
| MDA-188 | RM visibility decision for receipt refs to reports. |
| MDA-194 | Per-line receipt verification/serial scanning policy (d-mda-194). |
| MDA-195 | Destination transfer notifications (TODO None). |
| MDA-196 | Transfer read-only vs posting role vs request workflow (d-mda-196). |
| MDA-197 | Per-line receipt/verify policy dependency on MDA-194. |
| MDA-198 | Destination notifications/overdue visibility (depends MDA-195). |
| MDA-199 | Field Visitor role policy (d-mda-199). |
| MDA-200 | Role decision (d-mda-200). |
| MDA-249 | Count-variance valuation columns optional or document exclusion. |
| MDA-252 | `field_visitor` self-count van/kit stock policy. |
| MDA-286 | Finance role decision + totals before new report families. |
| MDA-289 | Notification role policy conflict (baseline vs MW-16). |
| RM-007 | Reporting Manager approval scope (all requesters vs team). |
| RM-013 | Least-privilege finance role model (MP-05). |
| RM-035 | Reporting Manager commercial role (d-rm-035). |
| RM-036 | Master Data Admin commercial role (d-rm-036). |
| RM-038 | Inventory User stock release role (d-rm-038). |
| RM-043 | Approval inbox scope mismatch (COM-FN-04, d-rm-043). |
| RM-049 | Gates vs links (COM-FN-10, d-rm-049). |
| RM-073 | BRD DB-23 reporting/export scope. |
| RM-077 | Direct report/export API access policy (d-rm-077). |
| RM-080 | Date presets / explicit All time state (d-rm-080). |
| RM-085 | Complete reporting scope/acceptance checks (DB-23). |

### 6b. Decision-needed claims inside other overall verdicts (27 IDs)

IU-001 (C3, C6); IU-006 (C5); IU-007 (C4); IU-009 (C2); IU-021 (C4); IU-030 (C4); IU-032 (C4); IU-052 (C2); IU-084 (C2); IU-088 (C2); MDA-221 (C3); MDA-235 (C5); MDA-246 (C6); MDA-248 (C9); MDA-250 (C5); MDA-251 (C4); MDA-261 (C4); MDA-283 (C4); MDA-284 (C5); MDA-290 (C4); MDA-301 (C3); MDA-302 (C2); MDA-322 (C4); RM-011 (C4); RM-046 (C2); RM-047 (C4); RM-072 (C3).

## 7. Blocked claims (28 claims / 26 IDs)

What is needed to resolve each blocked claim:

| Bug | Claim | Needed evidence |
|---|---|---|
| IU-001 | C2 | Authenticated `inventory_user` session + representative data for above-the-fold visual check. |
| IU-002 | C3 | Authenticated browser session for visual adjacency/wrapping/keyboard/screen-reader check. |
| IU-005 | C2 | Deployment runtime timezone/configuration. |
| IU-006 | C4 | QA dataset/session for reported 25 items and fixture dominance (no seed run). |
| IU-011 | C1 | Live account roster, authenticated session, or QA run evidence for the reported account's roles. |
| IU-013 | C1 | Running 390px browser viewport + authenticated session for the 640px scroll-width claim. |
| IU-014 | C3 | QA dataset, live browser, material ordering (`MAT-DEMO-003`, `104`). |
| IU-016 | C1 | Real browser submission for native-bubble behavior + authenticated session. |
| IU-018 | C3 | QA transfer fixture/catalog data + authenticated app session. |
| IU-025 | C5 | QA seeded data (no seed/live QA environment read). |
| IU-028 | C3 | Authenticated Chromium session at 390px (`scrollWidth` vs viewport). |
| IU-034 | C3 | QA environment material list/order. |
| IU-034 | C5 | QA opening-stock dataset and meaning of `104`. |
| IU-035 | C4 | QA dataset identifying `QA-104` with 50 new + 2 used. |
| IU-036 | C2 | Authenticated browser for Chromium native-bubble wording/inline messages. |
| IU-037 | C1 | Chromium render at 390px for 640px `scrollWidth`. |
| IU-037 | C3 | QA material code/name and viewport rendering. |
| IU-056 | C4 | Authenticated Chromium measurements at ≤860px and 390/768/1440px. |
| IU-068 | C3 | QA/dev `stock_locations` rows (id, code, name, kind, active, usage) + data-cleanup decision. |
| IU-083 | C7 | Authenticated Chromium at 390px `scrollWidth` measurement. |
| MDA-228 | C4 | Authenticated browser at ≤820px for wrapping behavior (static CSS supports wrapping). |
| MDA-246 | C4 | Large-scale seeded dataset and authenticated/performance environment for payload/latency measurement. |
| MDA-255 | C4 | Authenticated browser at 390/768/1440px measuring `document.scrollWidth` on `/centres`. |
| MDA-270 | C4 | Authenticated browser at 375px measuring `scrollWidth` for list/detail. |
| MDA-279 | C5 | Authenticated browser at 390px measuring page overflow on `/reports`. |
| MDA-298 | C4 | Authenticated browser at 390px `scrollWidth` (and confirm QA's 1146px width). |
| MDA-308 | C2 | Browser measurement confirming QA's 50px page overflow at 1024px. |
| RM-021 | C4 | Dependency RM-018 lock fix landed + PostgreSQL verification. |

## 8. Notes on interpretation

- A claim-level `False positive` / `Already fixed` / `As designed` verdict does not change the bug's overall verdict; for example MDA-015 C4 is False positive (diff assertion) while its layout defects C2/C3 are Confirmed and overall is Partly confirmed.
- The second-pass corrections MDA-220 C2 and MDA-234 C2 moved two Confirmed claims to `Not a bug` (duplicate Enter+blur PATCH unsubstantiated statically); overall MDA-220 and MDA-234 remain Confirmed via concurrent-edit loss (C1).
- Missing tasks and decisions are recorded in the latest JSONL records (`task_coverage`, `corrected_feedback`, `related_ids`) and in `open-items.md`; this report lists them by ID as required by the review protocol.
