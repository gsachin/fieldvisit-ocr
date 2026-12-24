# QA 564-bug remediation status

**Generated:** 2026-12-24  
**Baseline:** branch `manual-qa-fix`, HEAD `40b7c17` (Batch 19 / G04 stock-transfers P1)  
**Sources:** synced QA review workbook (`QA_564_bug_TODO_review.dev-review.xlsx`), latest-per-ID verdicts in `review_results.jsonl`, and implementation evidence in `remediation-progress.md`.

## Summary

| Status | Count | Meaning |
|---|---:|---|
| Fixed | 176 | P0 bug fixed and committed in a remediation batch (commit below). |
| Fixed by shared root | 23 | Non-P0 duplicate/root-related item addressed by a fixed P0 batch; verify and close. |
| Partly fixed | 17 | Related code shipped in a batch, but part of the bug/TODO remains open. |
| Implemented – PG run pending | 2 | PostgreSQL harness/assertions added; runtime execution pending a PostgreSQL run (skipped locally without TEST_POSTGRES_DATABASE_URL). |
| Open — P0 planned | 0 | QA P0 confirmed but not started yet. |
| Decision gate — P0 | 5 | QA P0 blocked on a product/security/finance policy decision. |
| Decision needed — parked | 61 | Latest review verdict Decision needed; awaiting PO/security/product decision, no code. |
| Open — P1 backlog | 38 | Confirmed/partly confirmed P1; not started in current waves. |
| Open — P2 backlog | 167 | Confirmed/partly confirmed P2; not started in current waves. |
| Open — P3 backlog | 30 | Confirmed/partly confirmed P3; not started in current waves. |
| Open — verification backlog | 19 | Verification-row follow-up (Verification priority) confirmed/partly confirmed; not started. |
| Closed — not a bug | 26 | Latest review verdict Not a bug; no code change required. |
| **Total** | **564** | |

## Commits by batch

| Batch | Commit | Scope | Bugs fixed |
|---|---|---|---|
| 1 | `f148af9` | Wave 1A integrity/security | IU-040, IU-048, MDA-263, MDA-269, MDA-299, RM-018, RM-029, RM-044, RM-019, RM-021 |
| 2 | `aefab59` | Wave 1C cycle-count save loss | MDA-211, MDA-220, MDA-234 |
| 3 | `587f21c` | G05 supplier receipts | IU-055, IU-059, MDA-149, MDA-150, MDA-151, MDA-152, MDA-153, MDA-180, MDA-181, MDA-182, MDA-183 |
| 4 | `9c4eba4` | G04 stock transfers | IU-015, IU-023, IU-028, IU-035, IU-041, MDA-192 |
| 5 | `cb0ebb7` | G09 centre queue/correction | MDA-073, MDA-074, MDA-075, MDA-076, MDA-077, MDA-078, MDA-090, MDA-096, MDA-097, MDA-098, MDA-099, MDA-100 |
| 6 | `57c195c` | G06 cycle-count scanner/recovery | MDA-210, MDA-217, MDA-218, MDA-219, MDA-222, MDA-232, MDA-233, IU-100, MDA-204, MDA-238, IU-102, MDA-208, MDA-209, MDA-213 |
| 7 | `2ad14c2` | G10 equipment model review | MDA-016, MDA-017, MDA-018, MDA-019, MDA-292 |
| 8 | `1e28f9d` | G12 commercial workspace | MDA-119, MDA-120, MDA-121, MDA-122 |
| 9 | `1996dfe` | G11 models and service types | MDA-037, MDA-038, MDA-039, MDA-040, MDA-041, MDA-053, MDA-054, MDA-055, MDA-056, MDA-057, MDA-024, MDA-030, MDA-031, MDA-032, MDA-034, MDA-028, MDA-052 |
| 10 | `8c9d2f8` | G07 inventory landing failure states | IU-003 |
| 11 | `0dd250c` | P1 security & integrity batch | MDA-013, MDA-207, MDA-239, MDA-240, MDA-241, MDA-300, RM-058, MDA-111, MDA-259 |
| 12 | `cd423d7` | G06 cycle-count lifecycle | IU-101, IU-105, IU-106, IU-108, IU-109, MDA-202, MDA-203, MDA-205, MDA-206, MDA-212, MDA-214, MDA-215, MDA-216, MDA-223, MDA-224, MDA-225, MDA-226, MDA-230, MDA-231, MDA-236, MDA-237, MDA-242, MDA-245 |
| 13 | `457cd9e` | G06 cycle-count save & validation | MDA-227, MDA-243, MDA-244 |
| 14 | `bed757a` | G06 cycle-count scan & accessibility | IU-107, MDA-228, MDA-229 |
| 15 | `57d7ac9` | G09 queue P1 batch | MDA-079, MDA-080, MDA-081, MDA-082, MDA-084, MDA-085, MDA-092, MDA-093, MDA-095, MDA-101, MDA-102, MDA-103, RM-001, RM-003, RM-004, RM-005, RM-008, RM-009, RM-010, RM-012, RM-020 |
| 16 | `43627cc` | G12 commercial P1 batch | MDA-107, MDA-114, MDA-115, MDA-123, MDA-124, MDA-125, MDA-126, MDA-127, MDA-128, MDA-129, RM-023, RM-026, RM-027, RM-028, RM-033, RM-034, RM-040, RM-041, RM-042, RM-045 |
| 17 | `bc6994e` | G13 reports P1 batch | IU-122, IU-124, MDA-277, MDA-279, MDA-281, RM-065, RM-067, RM-068, RM-075, RM-076, RM-078, RM-079, RM-081, RM-082, RM-083, RM-084 |
| 18 | `297fbc6` | G10 equipment-review P1 batch | MDA-020, MDA-021, MDA-022, MDA-023, MDA-026, MDA-027, MDA-293, MDA-295, MDA-296, MDA-303 |
| 19 | `40b7c17` | G04 stock-transfers P1 batch | IU-012, IU-013, IU-018, IU-021, IU-036, IU-038, IU-042, IU-044, IU-050, MDA-191 |

## Priority breakdown

| Priority | Total | Fixed | Fixed by shared root | Partly fixed | Implemented – PG run pending | Open — P0 planned | Decision gate — P0 | Decision needed — parked | Open — P1 backlog | Open — P2 backlog | Open — P3 backlog | Open — verification backlog | Closed — not a bug |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| P0 | 74 | 67 | 0 | 0 | 2 | 0 | 5 | 0 | 0 | 0 | 0 | 0 | 0 |
| P1 | 153 | 89 | 9 | 12 | 0 | 0 | 0 | 5 | 38 | 0 | 0 | 0 | 0 |
| P2 | 213 | 17 | 11 | 4 | 0 | 0 | 0 | 12 | 0 | 167 | 0 | 0 | 2 |
| P3 | 38 | 3 | 1 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 30 | 0 | 1 |
| V | 45 | 0 | 2 | 1 | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 18 | 23 |
| D | 41 | 0 | 0 | 0 | 0 | 0 | 0 | 40 | 0 | 0 | 0 | 1 | 0 |
| **Total** | **564** | **176** | **23** | **17** | **2** | **0** | **5** | **61** | **38** | **167** | **30** | **19** | **26** |

## All issues by status

Every one of the 564 reviewed IDs appears exactly once below. `Workbook row` is the Excel row in the synced `Bugs` sheet.

### Fixed (176)

| Bug ID | Row | Priority | Group | TODO | Title | Remediation note | Batch / commit |
|---|---:|---|---|---|---|---|---|
| IU-003 | 4 | P0 | G07 | `g07-build-inventory` | Failed data loads shown as empty | Per-fetch failure states with explicit error/retry banners; failed sections suppress false empty states and stock-entry actions (including header Record stock movement), while loaded rows stay visible; location/centre option lookup failures warn (Batch 10). | Batch 10 `8c9d2f8` |
| IU-012 | 13 | P1 | G04 | `g04-build-records` | Transfer grid wraps columns | Dedicated transfer list (7-col) and detail Lines (6-col) grids already applied in Batch 4; Batch 19 page tests assert header span count equals every row cell count and aligned data labels. | Batch 19 `40b7c17` |
| IU-013 | 14 | P1 | G04 | `g01-build-shell` | Transfer mobile overflow and unlabeled cards | Mobile data-label cards (Batch 4) and shared shell nav wrapping at <=860px (Batch 17) verified with page label assertions; visual 390/768/1024px scrollWidth measurement remains pending an authenticated browser. | Batch 19 `40b7c17` |
| IU-015 | 16 | P0 | G04 | `g04-build-wizard` | Misleading stock preview | Typed Short by N shortfall; dispatch blocked while short; server remains authoritative. | Batch 4 `9c4eba4` |
| IU-018 | 19 | P1 | G04 | `g04-build-records` | Totals mix units | Per-unit grouping already prevents mixed pcs/box totals in list, detail and dispatch summary (Batch 4 formatUnitQuantities); page tests verify 1 box · 2 pcs / transit per unit and no cross-unit units total. | Batch 19 `40b7c17` |
| IU-021 | 22 | P1 | G04 | `g04-build-records` | Cancelled line shows ambiguous "In" | Cancelled transfer Lines label the compensating source return ledger link Return to source instead of ambiguous In (received keeps Out/In); runbook RT-DASH-STK-06 updated and cancelled-detail test added. | Batch 19 `40b7c17` |
| IU-023 | 24 | P0 | G04 | `g04-build-wizard` | Preview clamps and hides | Shared shortfall/preview fix. | Batch 4 `9c4eba4` |
| IU-028 | 29 | P0 | G04 | `g04-build-wizard` | Recommendation: layout and preview first | Dedicated transfer list/Lines grids, data labels, per-unit totals; 390px browser measurement still pending. | Batch 4 `9c4eba4` |
| IU-035 | 36 | P0 | G04 | `g04-build-wizard` | Preview/summary misleading incl. condition | Condition-aware preview + expanded per-line dispatch summary; QA-104 fixture still unavailable. | Batch 4 `9c4eba4` |
| IU-036 | 37 | P1 | G04 | `g04-build-wizard` | Validation and stale error state | Transfer form uses noValidate with no native required/minLength bubbles; inline validation + error summary, line-index errors remap on remove (remapTransferLineErrors), failed-scan/availability warnings clear on add/edit and server state/field errors clear on edit; tests. | Batch 19 `40b7c17` |
| IU-038 | 39 | P1 | G04 | `g04-build-wizard` | Confirm dialog not pending-aware | Confirm dispatch dialog stays open with Confirm/Cancel disabled and Dispatching until the useActionState request resolves; synchronous submitting ref + stable idempotency key prevent double-click duplicate transfers; error closes dialog and shows inline state; tests. | Batch 19 `40b7c17` |
| IU-040 | 41 | P0 | G04 | `g04-build-integrity` | Condition bucket stock corruption | Per-condition bucket validation under locks; plus transfer bucket delta guard. | Batch 1 `f148af9` |
| IU-041 | 42 | P0 | G04 | `g04-build-wizard` | Preview hides shortage/missing row | Condition-aware selected-location preview; missing rows treated as 0. | Batch 4 `9c4eba4` |
| IU-042 | 43 | P1 | G04 | `g04-build-wizard` | Server fields/allowed_actions unmapped | Backend fields[] and allowed_actions mapped into normalized inline errors and resolution links/focus actions (reduce quantity, opening stock, adjustment, locations, serials, view/cancel transfer, create adjustment) across wizard, cancel form and detail error redirect; search/availability actions map API errors; tests. | Batch 19 `40b7c17` |
| IU-044 | 45 | P1 | G04 | `g04-build-wizard` | Wizard state bugs | Silent Add-line first-material insertion removed (lines added only via search/scan selection); removing a line remaps remaining inline errors; failed-scan warnings and stale server state.error/allowed actions clear on edit/add; unit/component tests for each. | Batch 19 `40b7c17` |
| IU-048 | 49 | P0 | G04 | `g04-build-integrity` | Recommendation: stock math and preview | Backend condition-bucket enforcement (Batch 1) + condition-aware transfer preview/blocking (Batch 4). | Batch 1 `f148af9` |
| IU-050 | 51 | P1 | G04 | `g04-build-wizard` | Recommendation: action/error feedback | Pending-aware confirm dialog retained until resolution, sticky tablet action bar CSS <=1024px, focusable error summary with field-focus links/scroll-to-summary, server fields + allowed_actions mapped to inline messages/links and errors cleared on edit; tests. | Batch 19 `40b7c17` |
| IU-055 | 56 | P0 | G05 | `g05-build-form` | Receipt preview uses wrong location | Receipt preview resolves selected location only; no fallback. | Batch 3 `587f21c` |
| IU-059 | 60 | P0 | G05 | `g05-build-form` | Gap: preview bug | Shared selected-location preview fix. | Batch 3 `587f21c` |
| IU-101 | 102 | P1 | G06 | `g06-build-lifecycle` | New count preselects a location | Explicit location required (no first-location preselect); category not preset; review confirmation before start; tests added. | Batch 12 `cd423d7` |
| IU-106 | 107 | P1 | G06 | `g06-build-lifecycle` | Recommendation: explicit location and review | Explicit location + Review before start panel (location/scope/mode/pre-flight line count) with required confirm-checkbox and disabled reason/aria. | Batch 12 `cd423d7` |
| IU-107 | 108 | P2 | G06 | `g06-build-scan` | Recommendation: faster counting | New/Used lines grouped under one material wrapper with group header/line count; sticky toolbar/actions from Batch 6; grouping and 40-line scanner tests. | Batch 14 `bed757a` |
| IU-108 | 109 | P2 | G06 | `g06-build-lifecycle` | Count filters and material search | List count-code search + created date range filters (backend/UI) and cursor-paged active materials beyond 200. | Batch 12 `cd423d7` |
| IU-122 | 123 | P1 | G13 | `g13-build-validation` | Report filters: carry-over and validation | Per-tab filter schema/sanitiser; compact 4-col filter bar with From/To side-by-side, date presets, active chips, Clear all, empty params dropped on submit and exports attached to the panel; supported filters surfaced as selects/searchable pickers with district selector; inline validation for malformed/reversed dates; tests. | Batch 17 `bc6994e` |
| IU-124 | 125 | P1 | G13 | `g13-build-results` | Report table layout/mobile | Report tables are semantic tables with caption/scope headers and data-label mobile cards; desktop fluid table in a focusable scroll region with hint and sticky first column; <=760px labelled stacked cards; shell nav wraps <=860px; jsdom/markup tests; 390/768/1024px browser measurement pending. | Batch 17 `bc6994e` |
| MDA-013 | 157 | P1 | G07 | `None (no locations task)` | Duplicate Engineer kits per user | One active engineer kit per user enforced in service (ENGINEER_KIT_ALREADY_EXISTS) and partial unique index migration 0043; inactive historical kits allowed; tests added. | Batch 11 `0dd250c` |
| MDA-016 | 160 | P0 | G10 | `g10-build-review` | Model review without nameplate photo | Nameplate thumbnail/link to /api/attachments/{id} or explicit No nameplate photo state; equipment-linked attachments readable by model review roles/creator (Batch 7). | Batch 7 `2ad14c2` |
| MDA-017 | 161 | P0 | G10 | `g10-build-review` | Decision loses queue context | Validated q/cursor returnTo, cursor pager, #review-queue redirect and named outcome banner with equipment/model label; Undo not supported by backend (Batch 7). | Batch 7 `2ad14c2` |
| MDA-018 | 162 | P0 | G10 | `g10-build-review` | Errors wipe review form | useActionState form with inline field errors, preserved decision/model/note, client link/reject validation and stable Idempotency-Key (Batch 7). | Batch 7 `2ad14c2` |
| MDA-019 | 163 | P0 | G10 | `g10-build-review` | Decisions unclear and easy to misclick | Outcome labels and consequence copy, Reject confirmation dialog, required reject note, catalogue picker disabled outside Link (Batch 7). | Batch 7 `2ad14c2` |
| MDA-020 | 164 | P1 | G10 | `g10-build-review` | Review queue pagination | Backend EquipmentList adds total_count/state_counts and order; dashboard adds cursor-trail Previous/Next paging (50/page) with explicit page range/total, truthful header total, and backend/page tests; item 101+ is reachable. | Batch 18 `297fbc6` |
| MDA-021 | 165 | P1 | G10 | `g10-build-review` | Review status tabs and history | Pending/Approved/Rejected/All tabs with counts; reviewed equipment shows outcome, reviewer, absolute reviewed time and note with no decision form for non-pending rows; backend state filter tests retained. Re-open/undo not offered because the review is intentionally one-way (MDA-299 guard). | Batch 18 `297fbc6` |
| MDA-022 | 166 | P1 | G10 | `g10-build-review` | Heavy model pickers | Master-detail layout renders a compact scan list plus one selected detail pane/form; model picker is a searchable brand-grouped combobox prefiltered to matching make with Show all brands, single-match preselect and keyboard selection, shown only for Link; catalogue loads once with degradation. | Batch 18 `297fbc6` |
| MDA-023 | 167 | P1 | G10 | `g10-build-review` | Oldest-first and staleness | Backend equipment list supports order=oldest|newest (default newest; dashboard pending defaults oldest-first, reviewed tabs newest-first) with direction-aware cursor; dashboard adds Oldest/Newest chips, >48h pending stale badge/highlight/cue and a best-effort pending equipment review nav badge for model reviewers. | Batch 18 `297fbc6` |
| MDA-026 | 170 | P1 | G10 | `g10-build-equipment` | Link to existing records | New read-only /equipment/[id] history page (MODEL_REVIEW_ROLES) surfaces GET /v1/equipment/{id}/history with equipment facts/nameplate, centre link, review outcome, linked tickets/materials/attachments/timeline; review detail links to it, and ticket/ticket-attachment links render only for ticket-approver roles. | Batch 18 `297fbc6` |
| MDA-027 | 171 | P1 | G10 | `g10-build-review` | Review polish (search, feedback, idempotency, deep links) | Search context text, Clear search in toolbar and empty state, tab/order/trail/equipment deep links in URL and returnTo (allow-listed), redirect preserves queue context, success banner focuses on mount and per-form idempotency key remains stable; tests cover context parsing/links/action. | Batch 18 `297fbc6` |
| MDA-037 | 181 | P0 | G11 | `g11-build-models` | Recommendation: add Create model | Create model panel using POST /v1/models, review deep-link prefill and master-data role gate alignment (Batch 9). | Batch 9 `1996dfe` |
| MDA-038 | 182 | P0 | G11 | `g11-build-models` | Recommendation: inline consequences | Verified inline consequence copy for Product code, Brand, Status and Publish on create/edit model forms (Batch 9). | Batch 9 `1996dfe` |
| MDA-039 | 183 | P0 | G11 | `g11-build-models` | Recommendation: per-model feedback | useActionState model forms with named inline saved/error state preserving values and position (Batch 9). | Batch 9 `1996dfe` |
| MDA-040 | 184 | P0 | G11 | `g11-build-models` | Recommendation: search, filters, pagination | URL-driven model search + All/Active/Inactive/Published tabs, backend active/website_published filters and 200-cap warning (Batch 9). | Batch 9 `1996dfe` |
| MDA-041 | 185 | P0 | G11 | `g11-build-models` | Recommendation: guard deactivation | Deactivation confirmation dialog with Used by N equipment records usage count; Cancel keeps active (Batch 9). | Batch 9 `1996dfe` |
| MDA-053 | 197 | P0 | G11 | `g11-build-service-types` | Name saved record and keep place | Named inline saved state (<Label> updated./created.) with focus in the same service-type panel (Batch 9). | Batch 9 `1996dfe` |
| MDA-054 | 198 | P0 | G11 | `g11-build-service-types` | Errors wipe typed input | Inline field errors and value retention, pending disabled buttons and optional create idempotency replay (Batch 9). | Batch 9 `1996dfe` |
| MDA-055 | 199 | P0 | G11 | `g11-build-service-types` | Checklist row editor | Checklist row editor with add/remove/reorder/Enter, N/50 counter, per-row 200-char/duplicate errors and engineers preview (Batch 9). | Batch 9 `1996dfe` |
| MDA-056 | 200 | P0 | G11 | `g11-build-service-types` | Explain fields | Backend-matching helper copy, label-based code suggestion, Will be saved as preview and client pattern check (Batch 9). | Batch 9 `1996dfe` |
| MDA-057 | 201 | P0 | G11 | `g11-build-service-types` | Unsaved edits silently lost / deactivation guard | Deactivation confirmation, dirty indicators/beforeunload and independent panels keeping other unsaved edits (Batch 9). | Batch 9 `1996dfe` |
| MDA-073 | 217 | P0 | G09 | `g09-build-queue` | Queue counts | Scoped per-status counts returned and shown in queue tabs/header. | Batch 5 `cb0ebb7` |
| MDA-074 | 218 | P0 | G09 | `g09-build-queue` | Queue pagination | Cursor pager (50/page) with Load older/Newest first; request 101+ reachable. | Batch 5 `cb0ebb7` |
| MDA-075 | 219 | P0 | G09 | `g09-build-queue` | Preserve queue context | Validated returnTo threaded through links/actions/redirects. | Batch 5 `cb0ebb7` |
| MDA-076 | 220 | P0 | G09 | `g09-build-queue` | Named outcome banner | Named outcome banner with centre/request links and back-to-pending count. | Batch 5 `cb0ebb7` |
| MDA-077 | 221 | P0 | G09 | `g09-build-queue` | Reviewer note lost on errors | useActionState DecisionForm with preserved note, inline errors, confirmations, stable idempotency key. | Batch 5 `cb0ebb7` |
| MDA-078 | 222 | P0 | G09 | `g09-build-duplicates` | Approve has no pre-flight | Server readiness pre-flight and checklist; Approve disabled on blockers. | Batch 5 `cb0ebb7` |
| MDA-079 | 223 | P1 | G09 | `g09-build-queue` | Decision facts in rows | Queue rows show changed-field chips, reason indicator and evidence count; decided tabs show Received, Decided by, relative decided age and decision/return note snippet; backend ProposalOut adds evidence_count and safe submission_summary (batched list prefetch). | Batch 15 `57d7ac9` |
| MDA-080 | 224 | P1 | G09 | `g09-build-queue` | Oldest-first ordering | Backend order=oldest|newest (422 invalid; pending defaults oldest-first, others newest-first) with direction-aware cursor; dashboard oldest-first pending default, order selector, Next page/Load older + reset labels, >48h old cue and UTC <time> tooltip. | Batch 15 `57d7ac9` |
| MDA-081 | 225 | P1 | G09 | `g09-build-queue` | Queue filters and search | Backend GET /v1/change-requests q searches centre name/code, district/locality, requester name/phone and request id (scoped); dashboard exposes Type, Search, Requester phone, Centre ID and Order filters with validation, active chips/clear all and filtered empty CTA. | Batch 15 `57d7ac9` |
| MDA-082 | 226 | P1 | G09 | `g09-build-queue` | Status-specific empty states | Status-specific subtitles and empty states (Queue is clear / No approved requests yet / Nothing returned for correction / No rejected requests yet) with View pending CTA; no new-proposal copy on decided tabs. | Batch 15 `57d7ac9` |
| MDA-084 | 228 | P2 | G09 | `g09-build-queue` | Pending nav badge | Pending centre-approvals badge on the sidebar nav link for approver roles using best-effort scoped /v1/change-requests counts with accessible label; layout/sidebar/nav changes. | Batch 15 `57d7ac9` |
| MDA-085 | 229 | P2 | G09 | `g09-build-queue` | Returned loop | Returned rows label Awaiting corrected resubmission vs New proposal received, link related resubmitted/returned requests and show return note inline; backend supersedes_request_id migration 0044 with tests. | Batch 15 `57d7ac9` |
| MDA-086 | 230 | P2 | G09 | `g09-build-queue` | Idempotent decisions | DecisionForm carries a stable per-form hidden idempotencyKey from Batch 5 so retries replay instead of regenerating; action fallback and oversize guard; action test verifies key forwarding. | Batch 5 `cb0ebb7` |
| MDA-090 | 234 | P0 | G09 | `g09-build-duplicates` | G2 approve blind to duplicates/readiness | Duplicate match readiness/checklist. | Batch 5 `cb0ebb7` |
| MDA-091 | 235 | P1 | G09 | `g09-build-correction` | G3 dashboard cannot feed queue | Centre detail Propose correction form, contact-verification panel and history delivered Batch 5 (MDA-098/MDA-099); write role gates aligned Batch 11 (RM-058); component/API tests present. | Batch 5 `cb0ebb7`; Batch 11 `0dd250c` |
| MDA-092 | 236 | P1 | G09 | `g09-build-queue` | G4 no queue volume management | Cursor paging + per-status counts delivered Batch 5; pending centre-approvals nav badge (best-effort scoped counts) added Batch 15; no silent truncation. | Batch 5 `cb0ebb7`; Batch 15 `57d7ac9` |
| MDA-093 | 237 | P2 | G09 | `g09-build-queue` | G5 no filtering/search | Queue exposes Type, search q (centre name/code, district/locality, requester, request id), requester phone, centre ID and order filters; backend adds q, order=oldest|newest, age_hours and submission summary; tests. | Batch 15 `57d7ac9` |
| MDA-095 | 239 | P1 | G09 | `g09-build-queue` | G7 decision trail holes | Centre reject/return/reject-duplicate note required server-side and dashboard, requester inbox recipient delivered Batch 5; returned/resubmitted pairing, inline return note and related links delivered Batch 15 (MDA-103); outcome centre link retained. | Batch 5 `cb0ebb7`; Batch 15 `57d7ac9` |
| MDA-096 | 240 | P0 | G09 | `g09-build-duplicates` | Implement duplicate resolution | Link/reject-as-duplicate decisions + acknowledgement gate/audit; merge resolution remains deferred. | Batch 5 `cb0ebb7` |
| MDA-097 | 241 | P0 | G09 | `g09-build-duplicates` | Implement readiness pre-check | Readiness blockers and stale-version check; approve gated. | Batch 5 `cb0ebb7` |
| MDA-098 | 242 | P0 | G09 | `g09-build-correction` | Build back-office correction and verification UI | Propose correction form + contact verification panel on centre detail. | Batch 5 `cb0ebb7` |
| MDA-099 | 243 | P0 | G09 | `g09-build-correction` | Prior requests and version panel | Previous requests/version/last approved/history panels. | Batch 5 `cb0ebb7` |
| MDA-100 | 244 | P0 | G09 | `g09-build-queue` | Close decision trail | Reject note required server-side; requester notification inbox delivery; outcome banner. | Batch 5 `cb0ebb7` |
| MDA-101 | 245 | P1 | G09 | `g09-build-queue` | Pagination + counts | Cursor pager with URL cursor/status/order and scoped counts Batch 5; pending nav badge for approver roles Batch 15; accurate totals/counts verified. | Batch 5 `cb0ebb7`; Batch 15 `57d7ac9` |
| MDA-102 | 246 | P1 | G09 | `g09-build-queue` | Filters, search, aging | Backend q + order=oldest|newest, age_hours, evidence_count and submission_summary; dashboard exposes API filters, chips, sort, 48h cue and absolute UTC tooltip with backend/component tests. FR-020 ageing report export remains conditional and was not added. | Batch 15 `57d7ac9` |
| MDA-103 | 247 | P1 | G09 | `g09-build-queue` | Returned-loop tracking | supersedes_request_id self-FK + migration 0044 with validated explicit or inferred returned-request link; list/detail return supersedes_request_id/superseded_by_request_id; returned rows show Awaiting corrected resubmission vs New proposal received, related request links and inline return note; tests. | Batch 15 `57d7ac9` |
| MDA-107 | 251 | P1 | G12 | `g12-build-workspace` | #1 Register read-only despite promise | Register explicitly labelled Read-only register with honest copy; quotation workspace actions on detail (issue/accept/reject/amend/PDF/send, PO capture/edit/approve, release/reverse) so title matches capability. | Batch 16 `43627cc` |
| MDA-114 | 258 | P1 | G12 | `g12-build-security` | #8 Row link dead-end for MDA | Register redirects master_data_admin to approval inbox; commercial detail/chain reads allow approval participants (assigned/decided/delegated step) so queued approvers can review documents without a ticket dead-end; tests. | Batch 16 `43627cc` |
| MDA-115 | 259 | P1 | G12 | `g12-build-security` | #9 MDA register effectively empty | Register gate/scope aligned: non-ticket-approver approver roles are redirected to /commercial/approvals instead of an empty register; backend register scope stays TICKET_APPROVER_ROLES; MDA approval participant read tested. | Batch 16 `43627cc` |
| MDA-119 | 263 | P0 | G12 | `g12-build-workspace` | Commercial detail destination | Quotation detail page /commercial/quotations/[id] with lines, GST split/totals, PDF proxy, approval chain, linked PO, deliveries and releases; role-safe secondary ticket link (Batch 8). | Batch 8 `1e28f9d` |
| MDA-120 | 264 | P0 | G12 | `g12-build-workspace` | Filter bar | Compact GET filter bar (q search, status, PO status, centre, engineer UUID, dates, value range), URL state, applied chips + Clear, validation and cursor-safe pagination; backend register q search (Batch 8). | Batch 8 `1e28f9d` |
| MDA-121 | 265 | P0 | G12 | `g12-build-workspace` | Conversion and ageing KPIs | Scoped /commercial/register/summary KPI/ageing endpoint + five-card KPI row (accepted, PO approved, converted, mismatches, expiring in 7 days) and accurate subtitle (Batch 8). | Batch 8 `1e28f9d` |
| MDA-122 | 266 | P0 | G12 | `g12-build-workspace` | Labels and empty states | Status-aware quote identifiers, version badge and filtered vs truly empty states with Clear filters CTA (Batch 8). | Batch 8 `1e28f9d` |
| MDA-123 | 267 | P1 | G12 | `g12-build-workspace` | Status tones | StatusPill adds issued=info, accepted=approved, expired=returned and PDF ready/pending/failed/not_generated tones; PO status rendered as its own pill (No PO yet included) in register and detail. | Batch 16 `43627cc` |
| MDA-124 | 268 | P1 | G12 | `g12-build-workspace` | Money display | Removed local/duplicate paise formatters; single formatInrFromPaise across register/KPIs/detail/export; Total/GST labels (no ambiguous incl. tax) and right-aligned value cells; tests. | Batch 16 `43627cc` |
| MDA-125 | 269 | P1 | G12 | `g12-build-workspace` | Mismatch direction | Shared mismatchLabel shows PO higher by / PO lower by / Matches quotation across register, PO detail, approval inbox and approval form; nonzero mismatches highlighted; sign tests. | Batch 16 `43627cc` |
| MDA-126 | 270 | P1 | G12 | `g12-build-workspace` | PDF state visibility | Register rows and detail show PDF status pills (failed/pending highlighted); detail shows pdf_error_code and Generate/Retry/Regenerate PDF action plus download when ready; backend QuotationOut adds pdf_error_code. | Batch 16 `43627cc` |
| MDA-127 | 271 | P1 | G12 | `g12-build-workspace` | Row accessibility | Register adopts ARIA table semantics (table/row/columnheader/cell, labelled table), 44px link targets and focus-visible styling; tests assert roles; live screen-reader pass pending browser. | Batch 16 `43627cc` |
| MDA-128 | 272 | P1 | G12 | `g12-build-workspace` | Mobile PO cell | Register PO cell has its own responsive .commercial-po-cell line (not .queue-age), wraps long PO/mismatch text; quote number uses 13px mono instead of 10px ticket-code; mobile stack layout; browser visual pending. | Batch 16 `43627cc` |
| MDA-129 | 273 | P1 | G12 | `g12-build-workspace` | Commercial navigation | CommercialNav sub-nav Register | Approval inbox (actionable count) | Finance export with aria-current on register/detail/approvals/finance; copy standardised to Quotation; backend ApprovalInboxList exposes actionable_count. | Batch 16 `43627cc` |
| MDA-149 | 293 | P0 | G05 | `g05-build-history` | Receipt and picker tables broken | Dedicated receipt/picker grids with data labels and mobile stacking. | Batch 3 `587f21c` |
| MDA-150 | 294 | P0 | G05 | `g05-build-form` | Materials beyond 200 unselectable | Material lookup pages catalogue beyond first 200 via backend cursor. | Batch 3 `587f21c` |
| MDA-151 | 295 | P0 | G05 | `g05-build-form` | Preview shows wrong location | Shared selected-location preview fix. | Batch 3 `587f21c` |
| MDA-152 | 296 | P0 | G05 | `g05-build-form` | Header values lost on Choose another material | Choose another material preserves draft fields. | Batch 3 `587f21c` |
| MDA-153 | 297 | P0 | G05 | `g05-build-form` | Keyboard/scanner flow differs from S10 | Removed quantity autofocus; Enter-next/Ctrl+Enter; 44px controls; single column. | Batch 3 `587f21c` |
| MDA-180 | 324 | P0 | G05 | `g05-build-history` | Priority list: responsive tables | Shared picker/receipts grid layout. | Batch 3 `587f21c` |
| MDA-181 | 325 | P0 | G05 | `g05-build-form` | Priority list: select by ID | Shared material cursor paging + truncation hints. | Batch 3 `587f21c` |
| MDA-182 | 326 | P0 | G05 | `g05-build-form` | Priority list: preview selected location | Shared selected-location preview fix. | Batch 3 `587f21c` |
| MDA-183 | 327 | P0 | G05 | `g05-build-form` | Priority list: persist draft | Shared draft-preserving picker links. | Batch 3 `587f21c` |
| MDA-191 | 335 | P1 | G04 | `g04-build-wizard` | Complete searchable material picker | New-transfer page loads active locations only (no 200-material/500-availability cap); wizard uses server-backed searchTransferMaterialsAction (/v1/materials?q=&limit=50 across code/name/part number/barcode) plus per-material loadTransferMaterialAvailabilityAction so any active material beyond the first page is selectable with loading/error/retry preview; actions/component tests. | Batch 19 `40b7c17` |
| MDA-192 | 336 | P0 | G04 | `g04-build-wizard` | Block insufficient stock | Shared transfer preview/shortfall fix. | Batch 4 `9c4eba4` |
| MDA-202 | 346 | P3 | G06 | `g06-build-lifecycle` | Walkthrough: list terminology | Cycle-count list page glossary explains variance adjustments, second-user approval, blind vs visible expected and adjustments column. | Batch 12 `cd423d7` |
| MDA-203 | 347 | P2 | G06 | `g06-build-lifecycle` | Walkthrough: empty list | Filtered empty shows No cycle counts match these filters with Clear filters + New count CTAs; unfiltered empty has New count CTA. | Batch 12 `cd423d7` |
| MDA-205 | 349 | P3 | G06 | `g06-build-lifecycle` | Walkthrough: zero adjustments noise | Draft/in-progress rows show Not submitted yet instead of zero adjustment counts; submitted/closed zero shows No adjustments. | Batch 12 `cd423d7` |
| MDA-206 | 350 | P2 | G06 | `g06-build-lifecycle` | Walkthrough: no pre-flight line count | Backend POST /v1/inventory/counts/preview (+ StockCountPreviewOut) and setup form show pre-flight material/line count before starting. | Batch 12 `cd423d7` |
| MDA-207 | 351 | P1 | G06 | `g06-build-lifecycle` | Walkthrough: recount not locked | Bad ?previous= blocks setup form; valid recount titled Recount of CNT-… with location/scope/blind locked in UI and backend (RECOUNT_LOCKED); tests added. | Batch 11 `0dd250c` |
| MDA-210 | 354 | P0 | G06 | `g06-build-scan` | Walkthrough: scanner loop broken | Scanner-first autofocus loop, sticky toolbar, Enter returns to scan, wedge burst redirect, multi-match notice. | Batch 6 `57c195c` |
| MDA-211 | 355 | P0 | G06 | `g06-build-save` | Walkthrough: save state missing | Per-line FIFO save queue; per-line saved/queued/failed/retry states; submit guard. | Batch 2 `aefab59` |
| MDA-214 | 358 | P3 | G06 | `g06-build-lifecycle` | Walkthrough: submitted result | Filtered pending link (Batch 11), Refresh status, auto-close copy distinction, tests. | Batch 12 `cd423d7` |
| MDA-217 | 361 | P0 | G06 | `g06-build-scan` | UX fix 1: scanner-first loop | Shared scanner loop + multi-match disambiguation; 40-line scanner-only loop tested. | Batch 6 `57c195c` |
| MDA-218 | 362 | P0 | G06 | `g06-build-scan` | UX fix 2: condition visibility | Prominent New / Used-collected condition badge in line heading. | Batch 6 `57c195c` |
| MDA-219 | 363 | P0 | G06 | `g06-build-scan` | UX fix 3: line action microcopy | Inline Counted zero / Not counted help + aria-describedby; status pill includes counted value. | Batch 6 `57c195c` |
| MDA-220 | 364 | P0 | G06 | `g06-build-save` | UX fix 4: never lose an edit | Shared queue/state fix with MDA-211. | Batch 2 `aefab59` |
| MDA-222 | 366 | P0 | G06 | `g06-build-lifecycle` | UX fix 6: stale-stock recovery | Snapshot timestamp, refresh preview/confirmation, structured stale cards/movements links, Recount needed markers. | Batch 6 `57c195c` |
| MDA-223 | 367 | P1 | G06 | `g06-build-lifecycle` | List page improvements | Filtered-empty + CTAs, blind match sub-label, adjustments hidden before submit, glossary/legend, code/date/location validation, locations error notice, sticky column, tests. | Batch 12 `cd423d7` |
| MDA-224 | 368 | P1 | G06 | `g06-build-lifecycle` | Submit dialog improvements | Submit dialog lists uncounted lines, shows non-blind variance summary, blind reveal wording on this screen, aria-describedby links. | Batch 12 `cd423d7` |
| MDA-225 | 369 | P1 | G06 | `g06-build-lifecycle` | Result screen improvements | Auto-close vs approved close copy, timeline, Refresh status, metadata/audit/filtered pending link from Batch 11; tests. | Batch 12 `cd423d7` |
| MDA-226 | 370 | P1 | G06 | `g06-build-lifecycle` | Setup copy and picker | Setup copy explains scope; selected chips/Remove; Select all visible/Clear; Enter exact barcode/part/code; picker error/retry; no-locations CTA; disabled reason/aria. | Batch 12 `cd423d7` |
| MDA-227 | 371 | P2 | G06 | `g06-build-save` | Count input validation drift | Strict decimal counted-quantity parsing (rejects 1e3/0x10/1.23456, allows comma-grouped digits, preserves 0/blank/1,000,000); backend rejects >3 decimals instead of silent rounding; lib/component/backend tests. | Batch 13 `457cd9e` |
| MDA-228 | 372 | P2 | G06 | `g06-build-scan` | Touch targets | 44px touch targets for count quantity input, scoped .btn controls (toolbar/dialog/line/picker) and material options; 360px clean-wrap visual measurement still pending authenticated browser. | Batch 14 `bed757a` |
| MDA-229 | 373 | P2 | G06 | `g06-build-scan` | Count accessibility | Per-line polite live region announces saving/saved/error/status; cancel textarea aria-describedby linked to error banner id and cleared on edit; tests. | Batch 14 `bed757a` |
| MDA-230 | 374 | P2 | G06 | `g06-build-lifecycle` | Cancel dialog wording | Cancel dialog Keep count open wording and reason/error cleared on close; draft uses same wording. | Batch 12 `cd423d7` |
| MDA-231 | 375 | P2 | G06 | `g06-build-lifecycle` | Copy table (screenshot) | Five copy updates: blind label, Found 0/Skip line, another inventory user must approve, Snapshot updated/recount, closed automatically. | Batch 12 `cd423d7` |
| MDA-232 | 376 | P0 | G06 | `g06-build-scan` | B-1 scanner loop | Duplicate scanner loop closed with MDA-210/MDA-217. | Batch 6 `57c195c` |
| MDA-233 | 377 | P0 | G06 | `g06-build-lifecycle` | B-2 blind "0 match" | Blind draft/in-progress list hides match count until submit; backend suppression tested. | Batch 6 `57c195c` |
| MDA-234 | 378 | P0 | G06 | `g06-build-save` | B-3 silent save loss/race | Duplicate root closed with MDA-211/MDA-220. | Batch 2 `aefab59` |
| MDA-237 | 381 | P1 | G06 | `g06-build-lifecycle` | B-6 200-material cap | New-count setup pages through all active materials via cursor (200/page) so material 201+ is selectable; tests added. | Batch 12 `cd423d7` |
| MDA-239 | 383 | P1 | G06 | `g06-build-lifecycle` | B-8 no audit/actor info | Count detail History audit panel + stock_count_session audit read allowlist; shows creator/started/snapshot/scope/previous and counted-by/time. | Batch 11 `0dd250c` |
| MDA-240 | 384 | P1 | G06 | `g06-build-lifecycle` | B-9 one-way traceability | Adjustment links back to cycle count; backend/UI pending filter by count_session_id; count result links to filtered pending list. | Batch 11 `0dd250c` |
| MDA-241 | 385 | P1 | G06 | `g06-build-lifecycle` | B-10 no approver pre-check | Additive other_approver_available on count sessions; submit dialog and submitted result warn when no other active approver exists. | Batch 11 `0dd250c` |
| MDA-242 | 386 | P1 | G06 | `g06-build-lifecycle` | B-11 list filter defects | Location UUID validation (no raw 422), locations lookup error notice, filtered-empty state, count-code/date filters. | Batch 12 `cd423d7` |
| MDA-243 | 387 | P2 | G06 | `g06-build-save` | B-12 non-idempotent creation | Required Idempotency-Key on POST /v1/inventory/counts (replay 201 Idempotent-Replay, 409 conflict, 400 missing); stable per-mount dashboard form key forwarded by createCountAction; tests. | Batch 13 `457cd9e` |
| MDA-244 | 388 | P2 | G06 | `g06-build-save` | B-13 validation drift | Same root as MDA-227: client strict parser + backend max-3-decimal validator; component invalid-entry no-PATCH test and backend 1.23456 422 / 1.234 exact tests. | Batch 13 `457cd9e` |
| MDA-245 | 389 | P2 | G06 | `g06-build-lifecycle` | B-14 stale result view | Refresh status link, closed outcome copy, cancel reason reset; tests. | Batch 12 `cd423d7` |
| MDA-263 | 407 | P0 | G08 | `None` | Role: Website Admin mismatch | website_admin excluded from centre roles/nav/pages and backend centre reads. | Batch 1 `f148af9` |
| MDA-269 | 413 | P0 | G08 | `None` | Medium: Website Admin conflict | Fixed with MDA-263 (duplicate). | Batch 1 `f148af9` |
| MDA-277 | 421 | P1 | G13 | `g13-build-validation` | Per-tab safe state | Per-tab sanitised filters with inline field errors and Clear filter actions; cross-tab/invalid values never reach the backend and raw backend strings are suppressed; tabs carry only dates; dashboard tests. | Batch 17 `bc6994e` |
| MDA-279 | 423 | P1 | G13 | `g13-build-results` | Results table fix | Semantic table/thead/tbody/th/td results with captions and data labels; role-gated ticket links for TICKET_APPROVER_ROLES; responsive labelled cards replace fixed inline grids; tests; browser 390px measurement pending. | Batch 17 `bc6994e` |
| MDA-281 | 425 | P1 | G13 | `g13-build-validation` | Actionable empty/error states | Distinct validation, no-data-yet, no-data-in-period, filtered-empty and page-beyond-results states with Widen dates/Clear all/Show all time/Previous page actions; friendly load error; header row-count meta hidden on errors; tests. | Batch 17 `bc6994e` |
| MDA-292 | 436 | P0 | G10 | `g10-build-review` | Equipment card lacks evidence | Card evidence context: nameplate photo/no-photo, asset/install/warranty/model, centre link/name, created-by, absolute saved/review context; EquipmentOut + migration 0042 created_by/centre_name fields (Batch 7). | Batch 7 `2ad14c2` |
| MDA-293 | 437 | P1 | G10 | `g10-build-review` | Ambiguous approve | Three explained radio decisions with outcome descriptions and no default selection; submit disabled until a choice and validation blocks empty decision; model combobox only appears for Link; reject reason required client/backend; button labels reflect the chosen decision; component/action tests. | Batch 18 `297fbc6` |
| MDA-295 | 439 | P1 | G10 | `g10-build-review` | Counts/pagination untruthful | Header total_count matches filters and state_counts shows the real pending backlog despite search; tabs show counts; no-match search shows the backlog and Clear search action; centre fallback is Centre unavailable instead of raw UUID; backend/page tests. | Batch 18 `297fbc6` |
| MDA-296 | 440 | P1 | G10 | `g10-build-review` | Feedback context and spoofable banner | Removed trust in URL reviewed/equipment_label/model_label params; action builds a 15-minute HMAC-SHA256 reviewed_token from the authoritative EquipmentOut response and the page renders/focuses a banner only for a valid unexpired token; spoofed URLs show nothing; friendly load errors; redirect preserves search/tab/order/trail; tests. | Batch 18 `297fbc6` |
| MDA-299 | 443 | P0 | G10 | `g10-build-security` | EQ-F-01 no state guard on review | Equipment review row lock, pending-state guard, reject note required, idempotency replay. | Batch 1 `f148af9` |
| MDA-300 | 444 | P1 | G10 | `g10-build-security` | EQ-F-02 nameplate access guard | Equipment-linked nameplate access restricted to model reviewers, equipment creator, submission owner and related ticket approvers; website_admin/inventory_user denied; tests added. | Batch 11 `0dd250c` |
| MDA-303 | 447 | P1 | G10 | `g10-build-security` | EQ-F-05 model create gate mismatch | POST /v1/models was already aligned to require_master_data with PATCH in Batch 9 (1996dfe, MDA-030/037); Batch 18 adds explicit regression tests: reporting_manager gets 403 on model create/update and pure master_data_admin can create/update; dashboard create UI/gate from Batch 9 remains. | Batch 9 `1996dfe`; Batch 18 `297fbc6` |
| RM-001 | 470 | P1 | G09 | `g09-build-queue` | Identify the approval work item | List/detail heading Update: Centre (CODE) / New centre: Centre (CODE), district on detail, Open centre record link, update MatchList copy no longer says new centre, tax labels GSTIN/PAN (masked)/PAN present (Yes/No) and stale-version warning before approval; tests. | Batch 15 `57d7ac9` |
| RM-003 | 472 | P2 | G09 | `g09-build-queue` | Status-aware tabs and empty states | Status-specific page subtitles, empty-state titles/bodies and tab counts cover pending/approved/returned/rejected and mention update requests; no waiting-for-decision/new-proposal copy on decided tabs; test. | Batch 15 `57d7ac9` |
| RM-004 | 473 | P1 | G09 | `g09-build-queue` | Safe decisions | Narrow <=1080px CSS orders Evidence/Possible duplicates before Decision with sticky decision actions; Approve now opens confirmation dialog with consequence copy; Reject/duplicate confirmations retained; reviewer note maxLength 2000 and required indicators; jsdom tests (390px visual pending). | Batch 15 `57d7ac9` |
| RM-005 | 474 | P1 | G09 | `g09-build-queue` | Decision feedback and recovery | decideAction maps backend fields to inline fieldErrors and codes to safe pending-state messages; DecisionForm renders Reference id, other field errors, stale/centre-code recovery link and preserves the reviewer note; 2000-char cap client/action/server; contextual outcome banner with centre link retained. | Batch 15 `57d7ac9` |
| RM-008 | 477 | P1 | G09 | `g09-build-duplicates` | Duplicates display-only (DB-05) | Link-to-existing, reject-as-duplicate, duplicate acknowledgement gate and readiness warning delivered Batch 5 with backend/DecisionForm tests; action mapping regression test added Batch 15; merge remains out of scope. | Batch 5 `cb0ebb7`; Batch 15 `57d7ac9` |
| RM-009 | 478 | P1 | G09 | `g09-build-queue` | Tax/mandatory fields invisible | Create/update diffs label GSTIN, PAN (masked), PAN present (rendered Yes/No) and address fields; readiness shows mandatory-field completeness before Approve; detail test covers labels/masked values. | Batch 15 `57d7ac9` |
| RM-010 | 479 | P1 | G09 | `g09-build-queue` | Queue scale gaps | Limit=50 cursor pager Batch 5; kind/requester/centre/q search, oldest/newest sort, 48h freshness cue and scoped total counts now exposed via backend q/order and dashboard filters. | Batch 5 `cb0ebb7`; Batch 15 `57d7ac9` |
| RM-012 | 481 | P1 | G09 | `g09-build-queue` | UTC timestamps instead of IST | formatDateTime now renders Asia/Kolkata (IST) globally (21:19Z -> 2 Dec 2026, 2:49 am) with UTC absolute title helper; tests cover IST rollover and tooltip. | Batch 15 `57d7ac9` |
| RM-018 | 487 | P0 | G09 | `g09-build-postgres` | Scope the row lock | Lock scoped with lazyload + SQL compile test; PostgreSQL runtime test present but skipped locally without PG URL. | Batch 1 `f148af9` |
| RM-020 | 489 | P1 | G09 | `g09-build-postgres` | Safe error message with request ID | ApiError preserves body request_id or X-Request-ID and allowed_actions; decideAction/DecisionForm show Reference id and state the decision was not saved and request remains pending without exposing transport/SQL details; action tests. | Batch 15 `57d7ac9` |
| RM-023 | 492 | P1 | G12 | `g12-build-workspace` | Commercial filters incomplete/silent fallback | Labelled filter bar covers quotation/PO status incl. Pending approval and No PO yet (po_status=none), search q, centre, engineer, date/value; active chips + clear all; invalid filters error instead of silent fallback; backend accepts none and centre code in q. | Batch 16 `43627cc` |
| RM-026 | 495 | P1 | G12 | `g12-build-workspace` | Commercial rows lead nowhere | Register rows open the quotation detail route; ticket link is secondary and only rendered for ticket-approver roles; detail shows lines/GST/PDF/approvals/PO/releases/delivery history. | Batch 16 `43627cc` |
| RM-027 | 496 | P1 | G12 | `g12-build-workspace` | Blind approval cards | Inbox review sheets show quotation lines/GST breakup/place of supply/customer GSTIN/terms/valid_until/version/requester/PDF state and PO lines/quote vs PO direction/exception reason/document link; backend inbox adds quotation_id/po_id/exception_reason, QuotationOut adds requester/engineer names. | Batch 16 `43627cc` |
| RM-028 | 497 | P1 | G12 | `None` | Decision safety in commercial inbox | Server requires non-blank approval reject reason (422); state-based approval action maps fields/codes + request ref, preserves reason, disables with Recording decision…, stable idempotency key; form confirms Reject and mismatch approval; tests. | Batch 16 `43627cc` |
| RM-029 | 498 | P0 | G12 | `g12-build-export` | Finance export silently widens | Strict shared finance export window validation; proxy rejects invalid bounds; download disabled. | Batch 1 `f148af9` |
| RM-033 | 502 | P1 | G12 | `g12-build-workspace` | Structure: inbox | Inbox adds document summary, chain stepper (current step), reason/consequence, outcome-specific confirmations/banner and Recently decided panel from backend recently_decided; actionable_count shown. | Batch 16 `43627cc` |
| RM-034 | 503 | P1 | G12 | `g12-build-export` | Structure: finance export | Finance export has audience/scope banner, preview summary for all/selected windows via preview=true, explicit all-dates confirmation before downloads, window gating, Total/GST labels, admin-only outbox monitor; tests. | Batch 16 `43627cc` |
| RM-040 | 509 | P1 | G12 | `g12-build-workspace` | COM-FN-01 quotation workspace | Quotation workspace actions: Issue, customer acceptance, customer rejection with required/persisted reason, amend, PDF generate/retry/regenerate, send signed link; delivery history refresh; rejection reason and PDF error visible; detail pre-approval review + inbox approve/reject. | Batch 16 `43627cc` |
| RM-041 | 510 | P1 | G12 | `g12-build-workspace` | COM-FN-02 PO, delivery, release | PO capture form prefilled from quote lines (editable lines/metadata), draft PO edit (blank PAN preserved), PO approve with mismatch direction/required exception reason/confirmation, release parts with remaining quantities or exception path and reverse approved releases; tests. | Batch 16 `43627cc` |
| RM-042 | 511 | P1 | G12 | `g12-build-workspace` | COM-FN-03 register incomplete | Register materializes lazy expiry before list/summary (audited quotation.expired), po_status filter uses latest PO consistently and supports none, q includes centre code; filters/chips/summary from Batch 8 retained; sort/back-paging remain P2 MDA-117/MDA-118. | Batch 16 `43627cc` |
| RM-044 | 513 | P0 | G12 | `None` | COM-FN-05 orphan approval steps | Sibling pending approval steps cancelled on rejection; stale batches closed/filtered. | Batch 1 `f148af9` |
| RM-045 | 514 | P1 | G12 | `None` | COM-FN-06 rationale not persisted | Approval reject reason enforced server-side; quotation rejection_reason persisted (migration 0045), returned in QuotationOut/audit and shown on detail; PO exception_reason returned in approval inbox payload/review sheet; backend/component tests. | Batch 16 `43627cc` |
| RM-058 | 527 | P1 | G08 | `None` | CEN-FN-02 role gates disagree with BRD | Centre read gates (Batch 1/5) plus write gates on proposals/change-requests (MASTER_DATA_ROLES + field_visitor) and dashboard correction master-data gate; role matrix tests. | Batch 11 `0dd250c` |
| RM-065 | 534 | P1 | G13 | `g13-build-validation` | Cross-tab filter carry-over | Tab switch links carry only date_from/date_to; cross-tab status values show inline validation for the target tab and never call the backend, eliminating Unknown status after switching tabs. | Batch 17 `bc6994e` |
| RM-067 | 536 | P1 | G13 | `g13-build-validation` | Reversed date validation | Backend reports/exports reject From > To with 422 VALIDATION_FAILED field errors; dashboard validates inline near From/To with aria-describedby and Clear dates action instead of an empty result; tests. | Batch 17 `bc6994e` |
| RM-068 | 537 | P1 | G13 | `g13-build-results` | Narrow width layout | Responsive report table/labelled card CSS with scroll hint, sticky first column and shell nav wrapping at narrow widths; tests added; 390/768/1024px browser measurement pending. | Batch 17 `bc6994e` |
| RM-075 | 544 | P1 | G13 | `g13-build-validation` | P0 plan: isolate tab filters | One sanitised per-tab filter set drives API queries, export hrefs, chips and presets; invalid filters disable exports and block API calls; tab switch carries only dates; tests. | Batch 17 `bc6994e` |
| RM-076 | 545 | P1 | G13 | `g13-build-validation` | P0 plan: validate date ranges | Reversed dates validated page+backend with inline field message linked to From/To inputs, Clear dates and a distinct error state; backend 422 and UI linkage tests. | Batch 17 `bc6994e` |
| RM-078 | 547 | P1 | G13 | `g13-validate` | P0 plan: regression tests | Added backend tests/test_g13_reports_p1.py (7 tests: date range, totals/scoping, unit-grouped quantities, option role/team scope, report role matrix, export cap headers/truncated flag, export filter parity) and 30 new dashboard tests across lib/component/proxy suites; browser e2e remains unrun. | Batch 17 `bc6994e` |
| RM-079 | 548 | P1 | G13 | `g13-build-results` | P1 plan: scope and counts | Backend adds total_count plus status/quantity aggregates; dashboard header shows total rows across pages, role scope statement, active filter chips/period and pager text Page X of Y showing X-Y of Z rows. | Batch 17 `bc6994e` |
| RM-081 | 550 | P1 | G13 | `g13-build-results` | P1 plan: manager filters | New scoped GET /v1/reports/options supplies centres/engineers/materials/models/service types; Visits exposes centre, engineer, service type, model and approval-state filters; Materials exposes centre, material and Recorded-by filters as searchable datalist pickers with label-to-ID mapping and option validation. | Batch 17 `bc6994e` |
| RM-082 | 551 | P1 | G13 | `g13-build-results` | P1 plan: totals | Visit totals return status_counts by status; material totals return quantity_totals grouped by unit and transaction_type; dashboard totals cards render per-unit breakdowns and never add quantities across unlike units; mixed-unit tests. | Batch 17 `bc6994e` |
| RM-083 | 552 | P1 | G13 | `g13-build-results` | P1 plan: small screens and attribution | Semantic table headers/caption, labelled mobile cards, Recorded by attribution for material submitter values and keyboard-focusable scroll region; browser visual/screen-reader validation pending. | Batch 17 `bc6994e` |
| RM-084 | 553 | P1 | G13 | `g13-build-results` | P1 plan: paging and export note | Cursor trail adds Previous/Next paging with explicit page/range/total text; export note explains all matching rows beyond the page and the 10,000-row cap; backend export responses add X-Export-Truncated/X-Export-Row-Cap/X-Export-Row-Count and JSON truncated, forwarded by the BFF proxy; tests. | Batch 17 `bc6994e` |

### Fixed by shared root (23)

| Bug ID | Row | Priority | Group | TODO | Title | Root / note | Batch / commit |
|---|---:|---|---|---|---|---|---|
| IU-100 | 101 | P1 | G06 | `g06-build-lifecycle` | Blind count shows "0 match" | Duplicate of MDA-233; blind list match sub-label fixed; verify/close. | Batch 6 `57c195c` |
| IU-102 | 103 | P2 | G06 | `g06-build-scan` | New/Used cards and actions scroll away | Condition badge + sticky toolbar/actions delivered by Batch 6; verify/close. | Batch 6 `57c195c` |
| IU-105 | 106 | P1 | G06 | `g06-build-lifecycle` | Recommendation: blind messaging | Duplicate of IU-100/MDA-233: blind list match count suppressed and hidden copy shown; verify/close. | Batch 6 `57c195c` |
| IU-109 | 110 | P2 | G06 | `g06-build-lifecycle` | Count audit visibility | Counted-by/time columns delivered in result report by MDA-239; verify/close. | Batch 11 `0dd250c` |
| MDA-024 | 168 | P1 | G10 | `g10-build-equipment` | Create catalogue model from review | Create model deep link from equipment review + prefilled create panel + master-data role gate delivered; verify/close. | Batch 9 `1996dfe` |
| MDA-028 | 172 | V | G11 | `g11-validate` | Model Brand/Family behaviour | Brand/Family helper copy added (Brand fills blank equipment Make; existing Make kept); verify/close. | Batch 9 `1996dfe` |
| MDA-030 | 174 | P1 | G11 | `g11-build-models` | No model create UI | Create model UI delivered on /admin/models with POST /v1/models role alignment; verify/close. | Batch 9 `1996dfe` |
| MDA-031 | 175 | P2 | G11 | `g11-build-models` | No model search/pagination | Search q + All/Active/Inactive/Published tabs + backend filters + 200-cap warning delivered; verify/close. | Batch 9 `1996dfe` |
| MDA-032 | 176 | P2 | G11 | `g11-build-models` | Save/error loses place | Inline useActionState saves/errors preserve position and name the model; verify/close. | Batch 9 `1996dfe` |
| MDA-034 | 178 | P2 | G11 | `g11-build-models` | Deactivate without warning | Deactivation confirmation with affected equipment count delivered; verify/close. | Batch 9 `1996dfe` |
| MDA-052 | 196 | V | G11 | `g11-build-service-types` | Service types: hidden backend rules | Helper copy for code normalisation, checklist caps/dedupe, approval rules and status delivered; verify/close. | Batch 9 `1996dfe` |
| MDA-094 | 238 | P2 | G09 | `g09-build-correction` | G6 no prior request/version context | Duplicate of MDA-099: Previous requests for this centre panel with version/last-approved change and audit link delivered Batch 5; verify/close. | Batch 5 `cb0ebb7` |
| MDA-111 | 255 | P1 | G12 | `None` | #5 pending_approval unfilterable | Fixed by Batch 8 (pending_approval register filters/chips); explicit backend filter test added Batch 11; verify/close. | Batch 8 `1e28f9d` |
| MDA-204 | 348 | P1 | G06 | `g06-build-lifecycle` | Walkthrough: "0 match" while blind | Duplicate of MDA-233/IU-100; fixed by shared root; verify/close. | Batch 6 `57c195c` |
| MDA-208 | 352 | P2 | G06 | `g06-build-scan` | Walkthrough: duplicate condition cards | Duplicate root of MDA-218; condition heading badge fixed; verify/close. | Batch 6 `57c195c` |
| MDA-209 | 353 | P2 | G06 | `g06-build-scan` | Walkthrough: unclear line actions | Helper text + pill value delivered by MDA-219; second-approver wording nuance to verify. | Batch 6 `57c195c` |
| MDA-212 | 356 | P2 | G06 | `g06-build-lifecycle` | Walkthrough: submit dialog gaps | Submit dialog uncounted list, variance summary, approver pre-check (Batch 11) and aria links delivered via MDA-224; verify/close. | Batch 12 `cd423d7` |
| MDA-213 | 357 | P2 | G06 | `g06-build-lifecycle` | Walkthrough: raw stale-stock errors | Duplicate root of MDA-222; structured stale line/movement details fixed; verify/close. | Batch 6 `57c195c` |
| MDA-215 | 359 | P3 | G06 | `g06-build-lifecycle` | Walkthrough: closed result | Count metadata (creator, started/snapshot times, scope, previous link, blind mode, counted-by) delivered by MDA-239; verify/close. | Batch 11 `0dd250c` |
| MDA-216 | 360 | P2 | G06 | `g06-build-lifecycle` | Walkthrough: no audit panel | Count History audit panel + stock_count_session allowlist, global /audit entity picker/link and tests (Batch 11/12); verify/close. | Batch 11 `0dd250c`; Batch 12 `cd423d7` |
| MDA-236 | 380 | P1 | G06 | `g06-build-lifecycle` | B-5 detached recount | MDA-207 recount lock: bad previous blocks form, valid recount titled/locked UI, backend rejects location/scope/blind overrides (RECOUNT_LOCKED); tests. | Batch 11 `0dd250c` |
| MDA-238 | 382 | P1 | G06 | `g06-build-lifecycle` | B-7 stale stock recovery | Refresh confirmation naming cleared counted lines fixed; snapshot-vs-current shown on stale cards; verify/close. | Batch 6 `57c195c` |
| MDA-259 | 403 | P1 | G08 | `g08-build-workflow` | Role: Master Data Admin centres | Correction form/verification/history built Batch 5 and role gates aligned Batch 11 (dashboard master-data gate + backend write gates); component/API tests present; verify/close. | Batch 5 `cb0ebb7`; Batch 11 `0dd250c` |

### Partly fixed (17)

| Bug ID | Row | Priority | Group | QA verdict | TODO | Title | Remediation status / note |
|---|---:|---|---|---|---|---|---|
| MDA-088 | 232 | P2 | G09 | Confirmed | `g09-build-queue` | Queue accessibility | Queue adds status nav aria-label Change request status, <time dateTime> with UTC title tooltips, row heading text and global focus-visible styling; moving focus to the outcome banner/next row after a decision remains open. |
| MDA-106 | 250 | P2 | G09 | Confirmed | `g09-build-queue` | Queue workflow polish | Tab-specific subtitles and empty states delivered Batch 15; queue position (3 of 12), Approve & next pending and keyboard focus management remain open. |
| MDA-185 | 329 | P1 | G05 | Confirmed | `g05-build-form` | Priority list: scanner/keyboard | Receipts Enter-next/autofocus/44px controls fixed (Batch 3); sticky actions/remaining bundle items open. |
| MDA-235 | 379 | P1 | G06 | Partly confirmed | `g06-build-lifecycle` | B-4 draft unreachable | Preview/line count and review delivered; draft-vs-immediate-start model and dead draft UI remain decision-gated under MDA-221/d-mda-221. |
| MDA-246 | 390 | P2 | G06 | Partly confirmed | `g06-build-save` | B-15 performance | List serialization batches locations/users/adjustments/lines (N+1 removed; query-count test); per-save full-session response and measurable performance target remain decision-gated (C4/C6). |
| MDA-248 | 392 | P1 | G06 | Partly confirmed | `g06-decisions` | Role: inventory_user cycle counts | Scanner/save fixes (Batches 2/6), count audit history, approver pre-check and traceability delivered (Batch 11); blind-count role policy and location-scoped visibility remain decisions. |
| MDA-265 | 409 | P1 | G08 | Confirmed | `g08-build-workflow` | High: correction and verification missing | Correction/contact verification UI delivered in G09; role policy/e2e and remaining details open. |
| MDA-274 | 418 | V | G08 | Confirmed | `g08-validate` | Acceptance: Website Admin denial or matrix change | website_admin removed from centre nav/page/reads (Batch 1); write-route role policy still open. |
| MDA-301 | 445 | P1 | G10 | Partly confirmed | `g10-build-security` | EQ-F-03 MDA ticket_count 0 | Equipment history is now surfaced for model reviewers via the new /equipment/[id] page with role-gated ticket/attachment links; backend history scope is unchanged, so master_data_admin still receives ticket_count 0 for linked tickets until the Wave-0 equipment-history role policy is decided. No policy was force-decided (Batch 18). |
| RM-011 | 480 | P1 | G09 | Partly confirmed | `g09-build-queue` | Reject without reason | Centre return/reject/reject-duplicate require a non-blank note server-side and in dashboard with tests; MP-07 cross-module policy for ticket/material rejects and BRD §3.1 reconciliation remain decision/documentation backlog. |
| RM-014 | 483 | P2 | G09 | Confirmed | `g09-validate` | Queue test coverage | Added backend search/order/age/evidence/supersedes tests and dashboard queue/decision/action/helper tests (420 total) covering filters, empty states, returned loop and error mapping; Playwright multi-role/cursor/mobile/a11y scenarios remain open. |
| RM-047 | 516 | P1 | G12 | Partly confirmed | `g12-build-export` | COM-FN-08 finance export scope | Preview GET with preview=true audited as finance_export_previewed (downloads finance_exported); outbox monitor hidden from non-admin UI; audience/scope banner added. Company-wide export scope/finance role gate (APPROVER_ROLES; no finance role) and backend outbox gate remain DEC-01 decision. |
| RM-052 | 521 | P1 | G08 | Confirmed | `g08-build-directory` | Misleading Verification label | Contact verification panel added (G09); Address verification relabel/primary details partly open. |
| RM-057 | 526 | P1 | G08 | Confirmed | `g08-build-workflow` | CEN-FN-01 correction loop | Propose correction form, history panels and contact verification UI built in G09; role policy/e2e open. |
| RM-059 | 528 | P1 | G08 | Confirmed | `g08-build-workflow` | CEN-FN-03 contact verification unusable | Contact verification panel built in G09 (status, issue/verify for approvers); role policy/resend details open. |
| RM-072 | 541 | P1 | G13 | Partly confirmed | `None` | Report API role-policy gap | Options endpoint gated to REPORT_VIEW_ROLES (403 for field_visitor/website_admin) with scoped engineer options (all for admin/inventory_user, self+team for reporting_manager, self otherwise) and role-matrix regression tests; existing /v1/reports/* and /v1/exports/* reads remain require_actor actor-scoped pending the RM-077 policy decision, so no negative role gate was applied to them (Batch 17). |
| WA-007 | 561 | P1 | G08 | Confirmed | `g08-build-workflow` | Centre correction request workflow missing | Correction form/history/contact verification built in G09; role enforcement and remaining tests open. |

### Implemented – PG run pending (2)

| Bug ID | Row | Priority | Group | QA verdict | TODO | Title | Remediation status / note |
|---|---:|---|---|---|---|---|---|
| RM-019 | 488 | P0 | G09 | Confirmed | `g09-build-postgres` | PostgreSQL integration test | PostgreSQL test harness + CI postgres service added; local runtime execution pending (no TEST_POSTGRES_DATABASE_URL). |
| RM-021 | 490 | P0 | G09 | Partly confirmed | `g09-build-postgres` | Post-fix verification | PostgreSQL post-fix assertions added; local runtime execution pending (no TEST_POSTGRES_DATABASE_URL). |

### Decision gate — P0 (5)

| Bug ID | Row | Priority | Group | QA verdict | TODO | Title | Remediation status / note |
|---|---:|---|---|---|---|---|---|
| MDA-184 | 328 | P0 | G05 | Decision needed | `g05-p0-policy` | Priority list: decide MDA posting policy | Receipt posting/cost-entry role policy decision needed (Wave 0 DEC). |
| MDA-221 | 365 | P0 | G06 | Partly confirmed | `g06-build-lifecycle` | UX fix 5: setup preview, draft, recount | Cycle-count draft/preview model + recount lock decision needed. |
| MDA-302 | 446 | P0 | G10 | Partly confirmed | `g10-build-security` | EQ-F-04 equipment API open to any actor | Equipment read-scope policy decision needed (Wave 0). |
| RM-039 | 508 | P0 | G12 | Confirmed | `g12-build-security` | Field visitor can write quotes/POs via API | Commercial write permission model decision needed (DEC-01/finance role). |
| RM-048 | 517 | P0 | G12 | Confirmed | `g12-build-security` | COM-FN-09 write permissions follow ticket edit | Commercial write permission model decision needed (DEC-01). |

### Decision needed — parked (61)

| Bug ID | Row | Priority | Group | QA verdict | TODO | Title | Remediation status / note |
|---|---:|---|---|---|---|---|---|
| IU-004 | 5 | P2 | G07 | Decision needed | `g07-build-inventory` | Ledger material and status filters | Awaiting PO/security/product decision; no code change started. |
| IU-008 | 9 | D | G07 | Decision needed | `d-iu-008` | Commercial field boundary handoff | Awaiting PO/security/product decision; no code change started. |
| IU-010 | 11 | P2 | G07 | Decision needed | `None` | Low stock is not an alert | Awaiting PO/security/product decision; no code change started. |
| IU-025 | 26 | D | G04 | Decision needed | `d-iu-025` | Transfer scoping, no draft, seed gaps | Awaiting PO/security/product decision; no code change started. |
| IU-045 | 46 | D | G04 | Decision needed | `d-iu-045` | Open transfer decisions | Awaiting PO/security/product decision; no code change started. |
| IU-062 | 63 | D | G05 | Decision needed | `d-iu-062` | Gap: cost/role policy contradiction | Awaiting PO/security/product decision; no code change started. |
| IU-065 | 66 | D | G05 | Decision needed | `d-iu-065` | Open product decisions | Awaiting PO/security/product decision; no code change started. |
| IU-074 | 75 | D | G05 | Decision needed | `d-iu-074` | Purchase-order matching | Awaiting PO/security/product decision; no code change started. |
| IU-075 | 76 | D | G05 | Decision needed | `d-iu-075` | Receipt evidence attachment | Awaiting PO/security/product decision; no code change started. |
| IU-076 | 77 | D | G05 | Decision needed | `d-iu-076` | Used/refurbished receipts | Awaiting PO/security/product decision; no code change started. |
| IU-077 | 78 | D | G05 | Decision needed | `d-iu-077` | Serialised/multi-line entry | Awaiting PO/security/product decision; no code change started. |
| IU-093 | 94 | D | G04 | Decision needed | `d-iu-093` | Global visibility and cancel authority | Awaiting PO/security/product decision; no code change started. |
| IU-095 | 96 | D | G04 | Decision needed | `d-iu-095` | Oversight access for reporting_manager | Awaiting PO/security/product decision; no code change started. |
| IU-096 | 97 | D | G04 | Decision needed | `d-iu-096` | Cancellation metadata exposure | Awaiting PO/security/product decision; no code change started. |
| IU-103 | 104 | D | G06 | Decision needed | `d-iu-103` | Count location scoping | Awaiting PO/security/product decision; no code change started. |
| IU-117 | 118 | P2 | G08 | Decision needed | `None` | Change-request role not enforced | Awaiting PO/security/product decision; no code change started. |
| IU-127 | 128 | P2 | G13 | Decision needed | `None` | Report/export API lacks role gate | Awaiting PO/security/product decision; no code change started. |
| IU-128 | 129 | P2 | G13 | Decision needed | `g13-build-results` | Invisible inventory scope asymmetry | Awaiting PO/security/product decision; no code change started. |
| IU-133 | 134 | P2 | G13 | Decision needed | `g13-decisions` | Totals, pagination, report families | Awaiting PO/security/product decision; no code change started. |
| IR-002 | 137 | D | G05 | Decision needed | `d-ir-002` | Inventory User cannot capture received cost | Awaiting PO/security/product decision; no code change started. |
| MDA-009 | 153 | V | G07 | Decision needed | `g07-decisions` | Kind rule: Stores | Awaiting PO/security/product decision; no code change started. |
| MDA-025 | 169 | P1 | G10 | Decision needed | `g10-build-review` | Group repeated free text | Awaiting PO/security/product decision; no code change started. |
| MDA-035 | 179 | P3 | G11 | Decision needed | `g11-build-models` | Published count can include inactive | Awaiting PO/security/product decision; no code change started. |
| MDA-089 | 233 | P1 | G09 | Decision needed | `g09-build-duplicates` | G1 duplicate handling display-only | Awaiting PO/security/product decision; no code change started. |
| MDA-118 | 262 | P3 | G12 | Decision needed | `g12-build-workspace` | #12 No sort/export; linked gaps | Awaiting PO/security/product decision; no code change started. |
| MDA-130 | 274 | P2 | G12 | Decision needed | `g12-build-workspace` | Efficiency features | Awaiting PO/security/product decision; no code change started. |
| MDA-131 | 275 | D | G12 | Decision needed | `d-mda-131` | Role: reporting_manager commercial | Awaiting PO/security/product decision; no code change started. |
| MDA-132 | 276 | D | G12 | Decision needed | `d-mda-132` | Role: master_data_admin commercial | Awaiting PO/security/product decision; no code change started. |
| MDA-134 | 278 | P2 | G12 | Decision needed | `g12-validate` | Role: inventory_user commercial | Awaiting PO/security/product decision; no code change started. |
| MDA-135 | 279 | P2 | G12 | Decision needed | `g12-build-workspace` | Role: field_visitor commercial | Awaiting PO/security/product decision; no code change started. |
| MDA-137 | 281 | D | G12 | Decision needed | `d-mda-137` | Role: proposed finance role | Awaiting PO/security/product decision; no code change started. |
| MDA-167 | 311 | D | G05 | Decision needed | `d-mda-167` | MDA cost role cannot record cost | Awaiting PO/security/product decision; no code change started. |
| MDA-168 | 312 | D | G05 | Decision needed | `d-mda-168` | Option A: allow MDA posting | Awaiting PO/security/product decision; no code change started. |
| MDA-169 | 313 | D | G05 | Decision needed | `d-mda-169` | Option B: cost review view | Awaiting PO/security/product decision; no code change started. |
| MDA-172 | 316 | P2 | G05 | Decision needed | `None` | Materials report lacks receipt references | Awaiting PO/security/product decision; no code change started. |
| MDA-173 | 317 | P1 | G05 | Decision needed | `g05-validate` | Role summary: inventory_user receipts | Awaiting PO/security/product decision; no code change started. |
| MDA-175 | 319 | D | G05 | Decision needed | `d-mda-175` | Role summary: master_data_admin receipts | Awaiting PO/security/product decision; no code change started. |
| MDA-176 | 320 | P2 | G05 | Decision needed | `None` | Role summary: reporting_manager receipts | Awaiting PO/security/product decision; no code change started. |
| MDA-188 | 332 | P1 | G05 | Decision needed | `None` | Priority list: report references | Awaiting PO/security/product decision; no code change started. |
| MDA-194 | 338 | D | G04 | Decision needed | `d-mda-194` | Receipt verification and discrepancy flow | Awaiting PO/security/product decision; no code change started. |
| MDA-195 | 339 | P3 | G04 | Decision needed | `None` | Notify destination team | Awaiting PO/security/product decision; no code change started. |
| MDA-196 | 340 | D | G04 | Decision needed | `d-mda-196` | Role: Master Data Admin transfers | Awaiting PO/security/product decision; no code change started. |
| MDA-197 | 341 | P1 | G04 | Decision needed | `g04-validate` | Role: Inventory User transfers | Awaiting PO/security/product decision; no code change started. |
| MDA-198 | 342 | P2 | G04 | Decision needed | `None` | Role: System Admin transfers | Awaiting PO/security/product decision; no code change started. |
| MDA-199 | 343 | D | G04 | Decision needed | `d-mda-199` | Role: Field Visitor kit receipt | Awaiting PO/security/product decision; no code change started. |
| MDA-200 | 344 | D | G04 | Decision needed | `d-mda-200` | Role: Reporting Manager oversight | Awaiting PO/security/product decision; no code change started. |
| MDA-249 | 393 | D | G06 | Decision needed | `d-mda-249` | Role: master_data_admin cycle counts | Awaiting PO/security/product decision; no code change started. |
| MDA-252 | 396 | D | G06 | Decision needed | `d-mda-252` | Role: field_visitor self-count | Awaiting PO/security/product decision; no code change started. |
| MDA-286 | 430 | D | G13 | Decision needed | `d-mda-286` | Gap: missing report families | Awaiting PO/security/product decision; no code change started. |
| MDA-289 | 433 | D | G14 | Decision needed | `d-mda-289` | Field visitor access to /notifications | Awaiting PO/security/product decision; no code change started. |
| RM-007 | 476 | D | G09 | Decision needed | `d-rm-007` | Approval scope for Reporting Manager | Awaiting PO/security/product decision; no code change started. |
| RM-013 | 482 | D | G09 | Decision needed | `d-rm-013` | Self-approval by dual-role user | Awaiting PO/security/product decision; no code change started. |
| RM-035 | 504 | D | G12 | Decision needed | `d-rm-035` | Role: Reporting Manager commercial | Awaiting PO/security/product decision; no code change started. |
| RM-036 | 505 | D | G12 | Decision needed | `d-rm-036` | Role: Master Data Admin commercial | Awaiting PO/security/product decision; no code change started. |
| RM-038 | 507 | D | G12 | Decision needed | `d-rm-038` | Role: Inventory User stock release | Awaiting PO/security/product decision; no code change started. |
| RM-043 | 512 | D | G12 | Decision needed | `d-rm-043` | COM-FN-04 inbox scope mismatch | Awaiting PO/security/product decision; no code change started. |
| RM-049 | 518 | D | G12 | Decision needed | `d-rm-049` | COM-FN-10 gates vs links | Awaiting PO/security/product decision; no code change started. |
| RM-073 | 542 | D | G13 | Decision needed | `d-rm-073` | DB-23 partially met | Awaiting PO/security/product decision; no code change started. |
| RM-077 | 546 | D | G13 | Decision needed | `d-rm-077` | P0 plan: direct API access policy | Awaiting PO/security/product decision; no code change started. |
| RM-080 | 549 | D | G13 | Decision needed | `d-rm-080` | P1 plan: date presets | Awaiting PO/security/product decision; no code change started. |
| RM-085 | 554 | D | G13 | Decision needed | `d-rm-085` | P2 plan: complete reporting scope + acceptance checks | Awaiting PO/security/product decision; no code change started. |

### Open — P1 backlog (38)

| Bug ID | Row | Priority | Group | QA verdict | TODO | Title | Remediation status / note |
|---|---:|---|---|---|---|---|---|
| IU-005 | 6 | P1 | G07 | Partly confirmed | `g07-build-inventory` | Ledger timezone mismatch | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-007 | 8 | P1 | G07 | Partly confirmed | `g07-build-inventory` | No second approver escalation | Decision-pending: existing warning names required role; contact link/name and sole-admin escalation recipient need DEC-08/second-approver assignment policy. |
| IU-056 | 57 | P1 | G05 | Partly confirmed | `g05-build-history` | Receipt tables and mobile | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-071 | 72 | P1 | G05 | Confirmed | `g05-build-history` | Mobile receipt list labels | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-099 | 100 | P1 | G06 | Confirmed | `g01-build-shell` | Cycle-count mobile overflow | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-104 | 105 | P1 | G06 | Confirmed | `g01-build-shell` | Recommendation: fix mobile layout | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-112 | 113 | P1 | G08 | Confirmed | `g08-build-directory` | Centre pagination | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-116 | 117 | P1 | G08 | Confirmed | `g08-build-workflow` | Correction workflow (AUD-15/DB-07) | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-001 | 145 | P1 | G07 | Confirmed | `None (no locations task)` | Locations require manual UUIDs | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-002 | 146 | P1 | G07 | Confirmed | `None (no locations task)` | Required link fields labelled optional | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-007 | 151 | P1 | G07 | Confirmed | `None (no locations task)` | Cannot edit location code/links | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-014 | 158 | P1 | G07 | Confirmed | `g07-build-inventory` | Movement page "Choose an active stock location" (screenshot) | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-042 | 186 | P1 | G11 | Confirmed | `g11-build-models` | Recommendation: table + editor | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-043 | 187 | P1 | G11 | Confirmed | `g11-build-models` | Recommendation: status clarity | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-044 | 188 | P1 | G11 | Confirmed | `g11-build-models` | Recommendation: validation UX | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-045 | 189 | P1 | G11 | Confirmed | `g11-build-models` | Recommendation: cross-links | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-046 | 190 | P1 | G11 | Confirmed | `g11-build-models` | Recommendation: title and import note | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-058 | 202 | P1 | G11 | Confirmed | `g11-build-service-types` | Summary list with expand | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-059 | 203 | P1 | G11 | Confirmed | `g11-build-service-types` | Header summary and filters | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-060 | 204 | P1 | G11 | Confirmed | `g11-build-service-types` | Immutable values as values | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-061 | 205 | P1 | G11 | Confirmed | `g11-build-service-types` | Impact before change | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-062 | 206 | P1 | G11 | Confirmed | `g11-build-service-types` | Banner persists on refresh | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-068 | 212 | P1 | G07 | Confirmed | `g07-build-import` | No row-level preview for materials | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-143 | 287 | P1 | G07 | Confirmed | `g07-build-materials` | 200-material cap makes materials unreachable | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-161 | 305 | P1 | G05 | Confirmed | `g05-build-history` | Date boundary bug | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-177 | 321 | P1 | G05 | Confirmed | `g05-build-integrity` | Trusted ?error=/?saved= state | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-186 | 330 | P1 | G05 | Confirmed | `g05-build-history` | Priority list: search, filter, pager, dates | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-187 | 331 | P1 | G05 | Confirmed | `g05-build-history` | Priority list: receipt detail and correction | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-255 | 399 | P1 | G08 | Partly confirmed | `g01-build-shell` | Centre narrow layout | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-256 | 400 | P1 | G08 | Confirmed | `g08-build-workflow` | Centre detail next steps | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-257 | 401 | P1 | G08 | Confirmed | `g08-build-directory` | Verification labels | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-306 | 450 | P1 | G14 | Confirmed | `g14-build` | Audit functional gaps | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-308 | 452 | P1 | G01 | Partly confirmed | `g01-build-shell` | NAV-UX-01 shell breaks | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-309 | 453 | P1 | G01 | Confirmed | `g01-build-shell` | NAV-UX-02 flat menu | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-311 | 455 | P1 | G01 | Confirmed | `g01-build-shell` | NAV-UX-04 no overview/badges | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-318 | 462 | P1 | G01 | Confirmed | `g01-build-shell` | Rec 1: responsive shell | Confirmed/partly confirmed; not started in current remediation waves. |
| RM-054 | 523 | P1 | G08 | Confirmed | `g08-build-directory` | Centre counts and scale | Confirmed/partly confirmed; not started in current remediation waves. |
| WA-003 | 557 | P1 | G08 | Confirmed | `g08-build-directory` | Centre counts and pagination | Confirmed/partly confirmed; not started in current remediation waves. |

### Open — P2 backlog (167)

| Bug ID | Row | Priority | Group | QA verdict | TODO | Title | Remediation status / note |
|---|---:|---|---|---|---|---|---|
| IU-001 | 2 | P2 | G07 | Partly confirmed | `g07-build-inventory` | Inventory first screen priority summary | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-002 | 3 | P2 | G07 | Partly confirmed | `g07-build-inventory` | Explain stock metrics | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-011 | 12 | P2 | G07 | Partly confirmed | `g07-validate` | Single-role UAT not proven | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-014 | 15 | P2 | G04 | Partly confirmed | `g04-build-wizard` | Wizard focus order and material picker | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-016 | 17 | P2 | G04 | Partly confirmed | `g04-build-wizard` | Native bubbles bypass inline validation | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-017 | 18 | P2 | G04 | Partly confirmed | `g04-build-records` | Detail lacks S9 timeline and audit link | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-019 | 20 | P2 | G04 | Confirmed | `g04-build-records` | List filters, counts, URL params | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-020 | 21 | P2 | G04 | Confirmed | `g04-build-records` | Functional gap: list filters | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-022 | 23 | P2 | G04 | Confirmed | `g04-build-records` | Multi-serial traceability lost | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-024 | 25 | P2 | G04 | Confirmed | `g04-build-records` | Missing S9 detail items | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-026 | 27 | P2 | G04 | Confirmed | `g04-build-wizard` | Robustness: flags, UUID, catch, caps | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-027 | 28 | P2 | G04 | Confirmed | `g04-validate` | Transfer page test coverage | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-029 | 30 | P2 | G04 | Confirmed | `g04-build-wizard` | Recommendation: safe self-explaining wizard | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-030 | 31 | P2 | G04 | Partly confirmed | `g04-build-records` | Recommendation: complete detail per S9 | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-031 | 32 | P2 | G04 | Confirmed | `g04-build-records` | Recommendation: filters and paging | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-033 | 34 | P2 | G04 | Partly confirmed | `g04-build-wizard` | Wizard not self-communicating | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-034 | 35 | P2 | G04 | Partly confirmed | `g04-build-wizard` | Focus, silent line add, exact-only scan | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-037 | 38 | P2 | G04 | Partly confirmed | `g01-build-shell` | Wizard layout/responsive | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-039 | 40 | P2 | G04 | Confirmed | `g04-build-wizard` | Wizard accessibility | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-043 | 44 | P2 | G04 | Confirmed | `g04-build-wizard` | Eager capped reference data | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-046 | 47 | P2 | G04 | Confirmed | `g04-build-integrity` | Reason length and pending dialog | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-047 | 48 | P2 | G04 | Confirmed | `g04-validate` | Wizard and condition tests missing | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-049 | 50 | P2 | G04 | Confirmed | `g04-build-wizard` | Recommendation: self-communicating wizard | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-051 | 52 | P2 | G04 | Confirmed | `g04-build-wizard` | Recommendation: scale and roles | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-053 | 54 | P2 | G05 | Partly confirmed | `g05-build-form` | Separate receipt entry from record search | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-054 | 55 | P2 | G05 | Confirmed | `g05-build-form` | Guided receipt form | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-057 | 58 | P2 | G05 | Confirmed | `g05-build-history` | Truthful filters, dates, counts | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-058 | 59 | P2 | G05 | Confirmed | `g05-build-form` | Rapid entry and trust details | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-060 | 61 | P2 | G05 | Confirmed | `g05-build-form` | Gap: Add another drops GRN line | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-061 | 62 | P2 | G05 | Confirmed | `g05-build-history` | Gap: list capability | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-067 | 68 | P2 | G05 | Confirmed | `g05-build-form` | Search-first material picker | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-069 | 70 | P2 | G05 | Confirmed | `g05-build-form` | Required references unmistakable | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-070 | 71 | P2 | G05 | Confirmed | `g05-build-form` | Explain irreversible posting | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-073 | 74 | P2 | G05 | Confirmed | `g05-build-form` | Duplicate serial has no recovery link | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-078 | 79 | P2 | G05 | Confirmed | `g05-build-history` | Visible correction path | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-079 | 80 | P2 | G04 | Partly confirmed | `g04-build-records` | Cancelled view not self-communicating | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-080 | 81 | P2 | G04 | Confirmed | `g04-build-records` | Cancelled header and lifecycle strip | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-081 | 82 | P2 | G04 | Confirmed | `g04-build-records` | Status tabs, chips, validation, filters | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-082 | 83 | P2 | G04 | Confirmed | `g04-build-records` | Three distinct empty states | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-083 | 84 | P2 | G04 | Partly confirmed | `g04-build-records` | Cancelled row columns | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-084 | 85 | P2 | G04 | Partly confirmed | `g04-build-records` | Cancelled detail closure | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-085 | 86 | P2 | G04 | Partly confirmed | `g04-build-records` | Cancelled view accessibility | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-086 | 87 | P2 | G04 | Confirmed | `g04-build-records` | Narrow filtering capability | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-087 | 88 | P2 | G04 | Confirmed | `g04-build-records` | Cancelled ordering by created_at | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-088 | 89 | P2 | G04 | Partly confirmed | `g04-build-records` | Cancelled ledger semantics | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-089 | 90 | P2 | G04 | Confirmed | `g04-build-records` | No timeline/audit for inventory_user | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-094 | 95 | P2 | G04 | Confirmed | `g04-build-records` | Read-only copy for master_data_admin | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-110 | 111 | P2 | G08 | Partly confirmed | `g08-build-directory` | Centre search (Inventory view) | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-111 | 112 | P2 | G08 | Confirmed | `g08-build-directory` | Trustworthy result count | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-113 | 114 | P2 | G08 | Confirmed | `g08-build-directory` | Centre table accessibility/mobile | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-115 | 116 | P2 | G08 | Confirmed | `g08-build-workflow` | Explain allowed centre actions | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-118 | 119 | P2 | G08 | Confirmed | `g08-build-workflow` | Verification UI only for approvers | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-119 | 120 | P2 | G08 | Confirmed | `g08-build-directory` | Name search, 100 cap | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-120 | 121 | P2 | G08 | Confirmed | `g08-build-workflow` | Change history (DB-06) | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-121 | 122 | P2 | G13 | Confirmed | `g13-build-results` | Reports first screen for Inventory User | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-123 | 124 | P2 | G13 | Confirmed | `g13-build-results` | Report summary and export clarity | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-125 | 126 | P2 | G13 | Confirmed | `g13-build-results` | Report labels and time | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-126 | 127 | P2 | G13 | Confirmed | `g13-build-results` | Report drill-down, paging, a11y | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-129 | 130 | P2 | G13 | Confirmed | `g13-build-results` | Unreachable backend filters | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-130 | 131 | P2 | G13 | Confirmed | `g13-build-validation` | Export truncation and validation | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-131 | 132 | P2 | G13 | Confirmed | `g13-build-results` | Role-aware drill-down | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-003 | 147 | P2 | G07 | Confirmed | `None (no locations task)` | Errors not tied to fields | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-004 | 148 | P2 | G07 | Confirmed | `None (no locations task)` | Values lost on failure | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-005 | 149 | P2 | G07 | Confirmed | `None (no locations task)` | Link fields unexplained | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-006 | 150 | P2 | G07 | Confirmed | `None (no locations task)` | Table shows raw UUIDs | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-008 | 152 | P2 | G07 | Confirmed | `None (no locations task)` | No search, filter or deactivate warning | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-012 | 156 | P2 | G07 | Confirmed | `None (no locations task)` | Recommendation: conditional selectors | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-063 | 207 | P2 | G11 | Confirmed | `g11-build-service-types` | Service type accessibility | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-064 | 208 | P2 | G11 | Confirmed | `g11-build-service-types` | Service type cross-links | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-065 | 209 | P2 | G11 | Confirmed | `g11-build-service-types` | Service type empty state | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-066 | 210 | P2 | G07 | Confirmed | `g07-build-import` | Import workflow steps | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-067 | 211 | P2 | G07 | Confirmed | `g07-build-import` | Import field guide | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-069 | 213 | P2 | G07 | Confirmed | `g07-build-import` | Import error help | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-070 | 214 | P2 | G07 | Partly confirmed | `g07-build-import` | Confirmation summary | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-071 | 215 | P2 | G07 | Confirmed | `g07-build-import` | Batch recovery | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-083 | 227 | P2 | G09 | Confirmed | `g09-build-queue` | Next pending loop | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-087 | 231 | P2 | G09 | Confirmed | `g09-build-queue` | Show requester notified | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-104 | 248 | P2 | G09 | Confirmed | `g09-build-queue` | Audit link per request | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-105 | 249 | P2 | G09 | Confirmed | `g09-build-queue` | Decision summary enrichment | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-108 | 252 | P2 | G12 | Confirmed | `g12-build-workspace` | #2 Filters missing | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-109 | 253 | P2 | G12 | Confirmed | `g12-build-workspace` | #3 Conversion not shown | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-110 | 254 | P2 | G12 | Confirmed | `g12-build-workspace` | #4 Weak ageing | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-112 | 256 | P2 | G12 | Confirmed | `g12-build-workspace` | #6 "Draft" mislabel | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-113 | 257 | P2 | G12 | Confirmed | `g12-build-workspace` | #7 Amended quotes look duplicate | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-116 | 260 | P2 | G12 | Confirmed | `g12-build-workspace` | #10 Misleading counts | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-133 | 277 | P2 | G12 | Confirmed | `g12-build-workspace` | Role: system_admin commercial | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-144 | 288 | P2 | G07 | Partly confirmed | `g07-build-materials` | Create/update errors lose data | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-145 | 289 | P2 | G07 | Confirmed | `g07-build-materials` | No next step after create | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-146 | 290 | P2 | G07 | Confirmed | `g07-build-materials` | Search and filters undiscoverable | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-148 | 292 | P2 | G07 | Confirmed | `g07-validate` | Usability not verified (static review) | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-155 | 299 | P2 | G05 | Confirmed | `g05-build-form` | Barcode auto-select, clickable row | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-157 | 301 | P2 | G05 | Confirmed | `g05-build-form` | Empty states with next action | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-158 | 302 | P2 | G05 | Confirmed | `g05-build-form` | Replace jargon | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-159 | 303 | P2 | G05 | Confirmed | `g05-build-form` | Load failure still renders form | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-160 | 304 | P2 | G05 | Confirmed | `g05-build-history` | No GRN/invoice search or location filter | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-163 | 307 | P2 | G05 | Partly confirmed | `g05-build-history` | Receipt detail uses approval wording | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-164 | 308 | P2 | G05 | Confirmed | `g05-build-history` | No correction path | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-166 | 310 | P2 | G05 | Confirmed | `g05-build-form` | MDA sees dead-end notice | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-174 | 318 | P2 | G05 | Confirmed | `g05-build-history` | Role summary: system_admin receipts | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-178 | 322 | P2 | G05 | Partly confirmed | `g05-build-form` | Receipt accessibility | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-179 | 323 | P2 | G05 | Confirmed | `g05-validate` | Receipt test coverage | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-189 | 333 | P2 | G05 | Partly confirmed | `g05-build-form` | Priority list: P2 bundle | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-190 | 334 | P2 | G04 | Confirmed | `g04-build-records` | Transfer work queue | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-193 | 337 | P2 | G04 | Confirmed | `g04-build-wizard` | Dispatch review detail | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-247 | 391 | P2 | G06 | Confirmed | `None` | B-16 reports cannot trace counts | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-250 | 394 | P2 | G06 | Partly confirmed | `g06-decisions` | Role: system_admin stuck counts | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-251 | 395 | P2 | G06 | Partly confirmed | `None` | Role: reporting_manager counts | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-253 | 397 | P2 | G08 | Confirmed | `g08-build-directory` | Centre directory workflow text | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-254 | 398 | P2 | G08 | Confirmed | `g08-build-directory` | Centre filters and clear | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-261 | 405 | P2 | G08 | Partly confirmed | `g08-build-workflow` | Role: System Admin centres | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-266 | 410 | P2 | G08 | Confirmed | `g08-build-directory` | Medium: incomplete lists | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-267 | 411 | P2 | G08 | Confirmed | `g08-build-directory` | Medium: inactive/merged unbrowsable | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-268 | 412 | P2 | G08 | Confirmed | `g08-build-workflow` | Medium: no change history | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-276 | 420 | P2 | G13 | Confirmed | `g13-build-validation` | Reports filter bar | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-278 | 422 | P2 | G13 | Confirmed | `g13-build-results` | Page state: summary, cap, timezone | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-280 | 424 | P2 | G13 | Confirmed | `g13-build-results` | Human labels | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-282 | 426 | P2 | G13 | Confirmed | `g13-build-results` | Navigation aids | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-283 | 427 | P2 | G13 | Partly confirmed | `g13-build-results` | Gap: 4 of 11 filters | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-284 | 428 | P2 | G13 | Partly confirmed | `g13-build-results` | Gap: asymmetric invisible scope | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-285 | 429 | P2 | G13 | Confirmed | `g13-build-validation` | Gap: export truncation and filename | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-287 | 431 | P2 | G13 | Confirmed | `g13-build-validation` | Gap: date semantics | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-288 | 432 | P2 | G13 | Confirmed | `g13-validate` | Gap: no dashboard report tests | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-290 | 434 | P2 | G14 | Partly confirmed | `g14-build` | DB-29 partial | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-291 | 435 | P2 | G14 | Confirmed | `g14-build` | Dismiss unrecoverable | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-294 | 438 | P2 | G10 | Confirmed | `g10-build-equipment` | Picker | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-297 | 441 | P2 | G10 | Confirmed | `g10-build-review` | Review history/recovery | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-298 | 442 | P2 | G10 | Partly confirmed | `g01-build-shell` | Layout and mobile | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-310 | 454 | P2 | G01 | Confirmed | `g01-build-shell` | NAV-UX-03 label mismatch | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-312 | 456 | P2 | G01 | Confirmed | `g01-build-shell` | NAV-UX-05 role caption | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-313 | 457 | P2 | G01 | Confirmed | `g01-build-shell` | NAV-UX-06 footer cut off | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-314 | 458 | P2 | G01 | Confirmed | `g01-build-shell` | NAV-UX-07 brand to /queue | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-315 | 459 | P2 | G01 | Confirmed | `g01-build-a11y` | NAV-UX-08 accessibility | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-316 | 460 | P2 | G01 | Confirmed | `g01-build-shell` | NAV-UX-09 duplicate headers | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-317 | 461 | P2 | G01 | Confirmed | `None` | NAV-UX-10 action clarity | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-319 | 463 | P2 | G01 | Confirmed | `g01-build-shell` | Rec 2: group menu | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-321 | 465 | P2 | G01 | Confirmed | `g01-build-shell` | Rec 4: overview and badges | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-323 | 467 | P2 | G01 | Confirmed | `g01-build-a11y` | Rec 6: height, brand, a11y | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-324 | 468 | P2 | G01 | Confirmed | `g01-build-shell` | Rec 7: header polish | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-325 | 469 | P2 | G01 | Confirmed | `g01-validate` | Rec 8: tests | Confirmed/partly confirmed; not started in current remediation waves. |
| RM-002 | 471 | P2 | G09 | Confirmed | `g09-build-queue` | Explain approvals page | Confirmed/partly confirmed; not started in current remediation waves. |
| RM-006 | 475 | P2 | G09 | Confirmed | `g01-build-shell` | Queue responsive and a11y | Confirmed/partly confirmed; not started in current remediation waves. |
| RM-022 | 491 | P2 | G12 | Confirmed | `g12-build-workspace` | Commercial shell and scope | Confirmed/partly confirmed; not started in current remediation waves. |
| RM-024 | 493 | P2 | G12 | Confirmed | `g12-build-workspace` | Honest empty states | Confirmed/partly confirmed; not started in current remediation waves. |
| RM-025 | 494 | P2 | G12 | Confirmed | `g12-build-workspace` | Register row facts and a11y | Confirmed/partly confirmed; not started in current remediation waves. |
| RM-030 | 499 | P2 | G12 | Confirmed | `g01-build-shell` | Commercial mobile/a11y | Confirmed/partly confirmed; not started in current remediation waves. |
| RM-031 | 500 | P2 | G12 | Confirmed | `g12-build-workspace` | Structure: header | Confirmed/partly confirmed; not started in current remediation waves. |
| RM-032 | 501 | P2 | G12 | Confirmed | `g12-build-workspace` | Structure: register | Confirmed/partly confirmed; not started in current remediation waves. |
| RM-046 | 515 | P2 | G12 | Partly confirmed | `g12-build-workspace` | COM-FN-07 rules/delegations UI | Confirmed/partly confirmed; not started in current remediation waves. |
| RM-050 | 519 | P2 | G12 | Confirmed | `g12-validate` | COM-FN-11 tests/docs | Confirmed/partly confirmed; not started in current remediation waves. |
| RM-051 | 520 | P2 | G08 | Confirmed | `g08-build-directory` | Centres page self-communicating (RM) | Confirmed/partly confirmed; not started in current remediation waves. |
| RM-053 | 522 | P2 | G08 | Confirmed | `g08-build-directory` | Centre search weaknesses | Confirmed/partly confirmed; not started in current remediation waves. |
| RM-055 | 524 | P2 | G08 | Confirmed | `g01-build-shell` | Centre mobile and a11y | Confirmed/partly confirmed; not started in current remediation waves. |
| RM-056 | 525 | P2 | G08 | Confirmed | `g08-build-directory` | Centre detail completeness | Confirmed/partly confirmed; not started in current remediation waves. |
| RM-060 | 529 | P2 | G08 | Confirmed | `g08-build-workflow` | CEN-FN-05 missing fields/history | Confirmed/partly confirmed; not started in current remediation waves. |
| RM-061 | 530 | P2 | G08 | Confirmed | `g08-build-directory` | CEN-FN-06/07/08 | Confirmed/partly confirmed; not started in current remediation waves. |
| RM-062 | 531 | P2 | G08 | Confirmed | `g08-validate` | CEN-FN-09 tests | Confirmed/partly confirmed; not started in current remediation waves. |
| RM-066 | 535 | P2 | G13 | Confirmed | `g13-build-results` | Results and scope clarity | Confirmed/partly confirmed; not started in current remediation waves. |
| RM-069 | 538 | P2 | G13 | Confirmed | `g13-build-results` | Recorded by and date basis | Confirmed/partly confirmed; not started in current remediation waves. |
| RM-070 | 539 | P2 | G13 | Confirmed | `g13-build-results` | Truthful export actions | Confirmed/partly confirmed; not started in current remediation waves. |
| RM-074 | 543 | P2 | G13 | Confirmed | `g13-build-results` | Filter capability incomplete | Confirmed/partly confirmed; not started in current remediation waves. |
| WA-001 | 555 | P2 | G08 | Confirmed | `g08-build-directory` | Centres page purpose and allowed actions | Confirmed/partly confirmed; not started in current remediation waves. |
| WA-002 | 556 | P2 | G08 | Confirmed | `g08-build-directory` | Centre search and filters | Confirmed/partly confirmed; not started in current remediation waves. |
| WA-004 | 558 | P2 | G08 | Confirmed | `g08-build-directory` | Centre list accessibility and mobile | Confirmed/partly confirmed; not started in current remediation waves. |
| WA-006 | 560 | P2 | G08 | Confirmed | `g08-build-directory` | Read-only verification status for Inventory User | Confirmed/partly confirmed; not started in current remediation waves. |
| WA-008 | 562 | P2 | G08 | Confirmed | `None` | Change-request route has no role check | Confirmed/partly confirmed; not started in current remediation waves. |
| WA-009 | 563 | P2 | G08 | Confirmed | `g08-build-directory` | Name-only search and ignored cursor | Confirmed/partly confirmed; not started in current remediation waves. |
| WA-010 | 564 | P2 | G08 | Confirmed | `g08-build-workflow` | Centre audit/change history | Confirmed/partly confirmed; not started in current remediation waves. |

### Open — P3 backlog (30)

| Bug ID | Row | Priority | Group | QA verdict | TODO | Title | Remediation status / note |
|---|---:|---|---|---|---|---|---|
| IU-006 | 7 | P3 | G07 | Partly confirmed | `g07-build-inventory` | Make "No minimum set" actionable | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-032 | 33 | P3 | G04 | Partly confirmed | `g04-build-records` | Recommendation: roles, seed, tests | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-052 | 53 | P3 | G04 | Partly confirmed | `g04-validate` | Recommendation: seed, decisions, tests | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-063 | 64 | P3 | G05 | Confirmed | `g05-build-integrity` | Gap: URL trust | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-066 | 67 | P3 | G05 | Confirmed | `g05-validate` | Receipt page tests | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-068 | 69 | P3 | G05 | Partly confirmed | `g05-build-form` | Disambiguate locations | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-072 | 73 | P3 | G05 | Confirmed | `g05-build-history` | History for reconciliation | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-090 | 91 | P3 | G04 | Confirmed | `g04-build-records` | URL/error trust | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-091 | 92 | P3 | G04 | Confirmed | `g04-build-records` | List N+1 performance | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-092 | 93 | P3 | G04 | Confirmed | `g04-validate` | Seed/runbook/test gap | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-114 | 115 | P3 | G08 | Partly confirmed | `g08-build-directory` | Actionable centre details | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-132 | 133 | P3 | G13 | Confirmed | `g13-build-validation` | Date/time semantics | Confirmed/partly confirmed; not started in current remediation waves. |
| IU-134 | 135 | P3 | G13 | Confirmed | `g13-validate` | Reports test coverage | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-033 | 177 | P3 | G11 | Confirmed | `g11-build-models` | 200 full forms | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-036 | 180 | P3 | G11 | Confirmed | `g11-build-models` | No model history link | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-072 | 216 | P3 | G07 | Confirmed | `g07-build-import` | Narrow import tables | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-117 | 261 | P3 | G12 | Confirmed | `g12-build-workspace` | #11 Forward-only paging | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-147 | 291 | P3 | G07 | Confirmed | `g07-build-materials` | Image replacement unclear | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-154 | 298 | P3 | G05 | Confirmed | `g05-build-form` | Session line counter | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-156 | 300 | P3 | G05 | Confirmed | `g05-build-form` | Supplier/GRN suggestions and duplicate hint | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-162 | 306 | P3 | G05 | Confirmed | `g05-build-history` | Pager has no way back | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-165 | 309 | P3 | G05 | Confirmed | `g05-build-history` | Cost column for cost roles | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-170 | 314 | P3 | G05 | Confirmed | `g05-build-history` | List hides cost from MDA | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-258 | 402 | P3 | G08 | Confirmed | `g08-build-directory` | Actionable empty states | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-307 | 451 | P3 | G14 | Confirmed | `g14-build` | Audit UX | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-320 | 464 | P3 | G01 | Confirmed | `g01-build-shell` | Rec 3: one vocabulary | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-322 | 466 | P3 | G01 | Partly confirmed | `g01-build-shell` | Rec 5: role identity | Confirmed/partly confirmed; not started in current remediation waves. |
| RM-063 | 532 | P3 | G13 | Confirmed | `g13-build-validation` | From/To on one row | Confirmed/partly confirmed; not started in current remediation waves. |
| RM-064 | 533 | P3 | G13 | Confirmed | `g13-build-validation` | District/Status on one row | Confirmed/partly confirmed; not started in current remediation waves. |
| WA-005 | 559 | P3 | G08 | Confirmed | `g08-build-directory` | Actionable centre details | Confirmed/partly confirmed; not started in current remediation waves. |

### Open — verification backlog (19)

| Bug ID | Row | Priority | Group | QA verdict | TODO | Title | Remediation status / note |
|---|---:|---|---|---|---|---|---|
| IU-009 | 10 | D | G07 | Partly confirmed | `d-iu-009` | Stock valuation not shown (DB-16) | Confirmed/partly confirmed; not started in current remediation waves. |
| IR-006 | 141 | V | G04 | Confirmed | `g04-validate` | Transfer wizard core behaviour | Confirmed/partly confirmed; not started in current remediation waves. |
| IR-009 | 144 | V | G04 | Confirmed | `g04-validate` | Restated scan and validation evidence | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-015 | 159 | V | G07 | Partly confirmed | `g07-validate` | Grid improvement reported as already done | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-136 | 280 | V | G12 | Partly confirmed | `g12-validate` | Role: website_admin commercial | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-138 | 282 | V | G07 | Confirmed | `g07-validate` | Materials capability: Inventory user | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-139 | 283 | V | G07 | Confirmed | `g07-validate` | Materials capability: Master data admin | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-140 | 284 | V | G07 | Confirmed | `g07-validate` | Materials capability: System admin | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-141 | 285 | V | G07 | Partly confirmed | `g07-validate` | Materials capability: Reporting manager | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-142 | 286 | V | G07 | Confirmed | `g07-validate` | Materials capability: Field visitor/website admin | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-171 | 315 | V | G05 | Confirmed | `g05-validate` | RM denied receipts correctly | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-201 | 345 | V | G04 | Confirmed | `g04-validate` | Role: Website Admin transfers | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-262 | 406 | V | G08 | Partly confirmed | `g08-validate` | Role: Inventory User centres read-only | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-270 | 414 | V | G08 | Partly confirmed | `g08-validate` | Acceptance: 375px | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-271 | 415 | V | G08 | Confirmed | `g08-validate` | Acceptance: search/filter/page | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-272 | 416 | V | G08 | Confirmed | `g08-validate` | Acceptance: MDA correction status | Confirmed/partly confirmed; not started in current remediation waves. |
| MDA-273 | 417 | V | G08 | Confirmed | `g08-validate` | Acceptance: verification distinct | Confirmed/partly confirmed; not started in current remediation waves. |
| RM-016 | 485 | V | G09 | Partly confirmed | `g09-validate` | Defects #4/#5/#19/#29 fixed | Confirmed/partly confirmed; not started in current remediation waves. |
| RM-071 | 540 | V | G13 | Confirmed | `g13-build-results` | RM report scope configured | Confirmed/partly confirmed; not started in current remediation waves. |

### Closed — not a bug (26)

| Bug ID | Row | Priority | Group | QA verdict | TODO | Title | Remediation status / note |
|---|---:|---|---|---|---|---|---|
| IU-064 | 65 | V | G05 | Not a bug | `g05-validate` | Gap: receipt role gates confirmed good | Independent review concluded no defect / already satisfied; no code change required. |
| IU-097 | 98 | V | G04 | Not a bug | `g04-validate` | Dual-role union access | Independent review concluded no defect / already satisfied; no code change required. |
| IU-098 | 99 | V | G06 | Not a bug | `g06-validate` | Cycle-count core and self-approval block | Independent review concluded no defect / already satisfied; no code change required. |
| IR-001 | 136 | V | G05 | Not a bug | `g05-validate` | Receipt role split | Independent review concluded no defect / already satisfied; no code change required. |
| IR-003 | 138 | V | G07 | Not a bug | `g07-validate` | Inventory page gate and backend role check | Independent review concluded no defect / already satisfied; no code change required. |
| IR-004 | 139 | V | G07 | Not a bug | `g07-validate` | Stock workflows and second-approver rule | Independent review concluded no defect / already satisfied; no code change required. |
| IR-005 | 140 | V | G04 | Not a bug | `g04-validate` | Transfer role gates (live verified) | Independent review concluded no defect / already satisfied; no code change required. |
| IR-007 | 142 | V | G04 | Not a bug | `g04-validate` | Receive/cancel, idempotency and audit | Independent review concluded no defect / already satisfied; no code change required. |
| IR-008 | 143 | V | G04 | Not a bug | `g04-validate` | Restated role gate evidence | Independent review concluded no defect / already satisfied; no code change required. |
| MDA-010 | 154 | V | G07 | Not a bug | `g07-validate` | Kind rule: Van | Independent review concluded no defect / already satisfied; no code change required. |
| MDA-011 | 155 | V | G07 | Not a bug | `g07-validate` | Kind rule: Engineer | Independent review concluded no defect / already satisfied; no code change required. |
| MDA-029 | 173 | V | G11 | Not a bug | `g11-validate` | Product code uniqueness | Independent review concluded no defect / already satisfied; no code change required. |
| MDA-047 | 191 | V | G11 | Not a bug | `g11-validate` | Service types: access gates | Independent review concluded no defect / already satisfied; no code change required. |
| MDA-048 | 192 | V | G11 | Not a bug | `g11-validate` | Service types: list includes inactive | Independent review concluded no defect / already satisfied; no code change required. |
| MDA-049 | 193 | V | G11 | Not a bug | `g11-validate` | Service types: create form | Independent review concluded no defect / already satisfied; no code change required. |
| MDA-050 | 194 | V | G11 | Not a bug | `g11-validate` | Service types: edit panels | Independent review concluded no defect / already satisfied; no code change required. |
| MDA-051 | 195 | V | G11 | Not a bug | `g11-build-service-types` | Service types: generic banners | Independent review concluded no defect / already satisfied; no code change required. |
| MDA-260 | 404 | P3 | G08 | Not a bug | `g08-validate` | Role: Reporting Manager centres | Independent review concluded no defect / already satisfied; no code change required. |
| MDA-264 | 408 | V | G08 | Not a bug | `g08-validate` | Role: Field Visitor centres | Independent review concluded no defect / already satisfied; no code change required. |
| MDA-275 | 419 | V | G08 | Not a bug | `g08-validate` | Acceptance: Field Visitor blocked, Android tested | Independent review concluded no defect / already satisfied; no code change required. |
| MDA-304 | 448 | P2 | G10 | Not a bug | `g10-build-equipment` | EQ-F-06 no equipment UI | Independent review concluded no defect / already satisfied; no code change required. |
| MDA-305 | 449 | V | G14 | Not a bug | `g14-validate` | Audit role gates | Independent review concluded no defect / already satisfied; no code change required. |
| RM-015 | 484 | V | G09 | Not a bug | `g09-validate` | Stale audit anchors | Independent review concluded no defect / already satisfied; no code change required. |
| RM-017 | 486 | V | G09 | Not a bug | `g09-build-postgres` | Not a permission issue | Independent review concluded no defect / already satisfied; no code change required. |
| RM-037 | 506 | P2 | G12 | Not a bug | `g12-validate` | Role: System Admin commercial | Independent review concluded no defect / already satisfied; no code change required. |
| WA-011 | 565 | V | G08 | Not a bug | `g08-build-workflow` | Contact verification stays approver-only | Independent review concluded no defect / already satisfied; no code change required. |

- Statuses reflect the code committed through `43627cc`; QA/browser visual checks at 390/768/1440px were not run because no authenticated browser session is available in this environment.
- All non-decision QA P0 items are now implemented; the remaining P0s are the five decision gates (`MDA-184`, `MDA-221`, `MDA-302`, `RM-039`, `RM-048`).
- Batch 1 PostgreSQL tests (`RM-018`, `RM-019`, `RM-021`) are wired for CI with a PostgreSQL service, but were skipped locally without `TEST_POSTGRES_DATABASE_URL`.
- The known pre-existing time-of-day reports test failure (`test_reports.py::test_visit_report_filters_by_status_district_and_dates`, IU-132) is unrelated to these batches.
- `Fixed by shared root` and `Partly fixed` rows are related follow-ups; close them only after QA re-check or completing the remaining note.
