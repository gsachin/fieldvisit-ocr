# Expert Handoff Prompt — Continue the QA Remediation Safely

## Mission

Continue implementation of the verified QA remediation in the Anita Field Service repository. Work through one next task at a time, from the live QA tracker, implement code and tests, verify it, update tracking evidence, and stop after completing the selected item.

Do not improvise product policy, reclassify defects, edit historical review records, or claim completion without evidence.

## Required workspace

- Repository (Windows): `D:\Guruji\fieldvisit-ocr-local` (Git Bash available; primary shell PowerShell).
- Branch: `manual-qa-fix`, tracking `origin/manual-qa-fix`; HEAD at handoff: `1674ebeb736502764e5cd056528e3f7a9a85fcbb` (`fixes`, includes Batch 84/MDA-251; Batches 27–84 committed).
- Batch 84 is committed in `1674ebe`. Current uncommitted changes are documentation updates to `docs/qa-review/continuation-handoff.md` and this prompt; preserve them and do not discard, reset, stash, or overwrite them.
- Primary tracker: `docs/qa-review/remediation-status.csv` (522 data rows, 11 columns, CRLF, UTF-8).
- Detailed status: `docs/qa-review/remediation-status.md` — **stale/inconsistent vs CSV**; leave unchanged unless fully reconciled and report the follow-up.
- Progress: `docs/qa-review/remediation-progress.md` (Batch 1–84 entries; Batch 84 committed in `1674ebe`).
- Materials usability/accessibility verification record: `docs/qa-review/materials-usability-verification.md` (automated evidence recorded; manual persona/browser/scanner/screen-reader/Android rows Pending/blocked).
- Single-role Inventory UAT verification record: `docs/qa-review/single-role-uat-verification.md` (automated single-role boundary evidence + CLI exact-role fix; live authenticated single-role UAT rows Pending/blocked).
- Review evidence: `docs/qa-review/review_results.jsonl` (read-only; never edit).
- Historical workbooks/xlsx and `docs/build-brds/01_Dashboard_BRD_v1.0.md`: read-only; never edit.
- Project guide: `CLAUDE.md`
- Domain skill instructions:
  - `.claude/skills/dashboard-nextjs-bff/SKILL.md`
  - `.claude/skills/centre-master-data-reports/SKILL.md`
  - `.claude/skills/inventory-materials/SKILL.md`
  - `.claude/skills/commercial-mod04/SKILL.md`
  - `.claude/skills/completion-service-reports/SKILL.md`
  - `.claude/skills/audit-methodology/SKILL.md`
  - `.claude/skills/security-rbac-identity/SKILL.md`
  - `.claude/skills/tpo-product-delivery/SKILL.md`

Load only the skill(s) relevant to the selected bug. Read the local skill file before editing code in that area.

## Start procedure — mandatory

1. Run:
   - `git --no-pager status --short --branch`
   - `git --no-pager diff --stat`
   - `git --no-pager log -5 --oneline`
2. Do not discard, reset, stash, or overwrite uncommitted changes (Batch 84 is committed in `1674ebe`; current uncommitted changes are handoff-documentation updates only).
3. Read `docs/qa-review/remediation-status.csv` and identify open P1 rows in workbook/CSV order.
4. Open P1/P2 status history (no Open P1 rows remain): `IU-007` (row 8, second-approver escalation policy DEC-08) was completed in Batch 82 (`Fixed`) using the global 2-approver coverage policy, guard, recovery and escalation/assignment links; `IU-116` (previously row 180) was completed in Batch 39; `MDA-003` (row 147), `MDA-004` (row 148), `MDA-005` (row 149), `MDA-006` (row 150) and `MDA-008` (row 152) were completed in Batches 44–48; `MDA-012` (row 156) is `Partly fixed` in Batch 49 with remaining prongs decision-gated on MDA-001/MDA-009; `MDA-144` (row 288) and `MDA-145` (row 289) were completed in Batches 50–51; `MDA-146` (row 290) was completed in Batch 52; `MDA-148` (row 292) is `Partly fixed` in Batch 53 (automated persona/accessibility coverage + pending manual verification record; manual sessions blocked on QA accounts/devices); `IU-001` (row 2, P2) is `Partly fixed` in Batch 54 (first-screen priority summary delivered; above-fold browser verification pending; no-minimum/sidebar decisions open); `IU-002` (row 3, P2) is `Partly fixed` in Batch 55 (stock metric definitions + No minimum set clarification delivered; rendered browser/AT verification pending); `IU-011` (row 12, P2) is `Partly fixed` in Batch 56 (automated single-role Inventory boundary matrix + CLI `create-user` exact-role fix & record delivered; live authenticated single-role UAT pending/blocked); `IU-014` (row 15, P2) was completed in Batch 57 (Source-first focus order; server-searchable explicit material picker already present from MDA-191/IU-043). Batches 58–81 completed the remaining independent G04/G05/G06/G07/G08/G09/G12/G13/G14 rows; Batch 82 completed `IU-007` (approver coverage guard/recovery + admin coverage panel + escalation links) with the user-directed global 2-approver policy; Batch 83 completed `MDA-250` (system-admin audited close for stuck submitted counts + blind-off restricted to system_admin, with migration 0047); Batch 84 completed `MDA-251` (option B: keep reporting-manager own+team material scope, document exclusion of inventory-wide receipts/transfers/other inventory-user count adjustments in API/route-matrix/Reports UI, with scope tests). Remaining open items are the 3 decision-gated P2 rows (`MDA-284`, `MDA-290`, `RM-046`), parked/decision-gate rows, and verification backlog; no Open P1 or actionable P2/P3 row remains.
5. Before implementation, inspect the matching row and latest review claims in `docs/qa-review/review_results.jsonl` for that bug ID.
6. Do not start a bug marked `Decision needed — parked`, `Decision gate — P0`, `Open — P2 backlog`, `Open — P3 backlog`, `Open — verification backlog`, or `Closed — not a bug` unless the user explicitly instructs it.
7. Confirm that the selected bug is not already implemented in live code. Search source and tests before editing — several recent reviews were stale vs live code (e.g. MDA-256/MDA-257 gaps had mostly been delivered in Batches 5/11).

## Current continuation context

Committed through `1674ebe` (Batches 27–84, with Batch 84 committed in `1674ebe` on top of `5ebec94`); tracker and progress updated for each:

- Batch 27: MDA-143 G07 materials 200-cap paging + by-ID read (`GET /v1/materials/{material_id}`, `total_count`, cursor pager in dashboard).
- Batch 28: MDA-161 G05 supplier receipts UTC date boundary (`date_to_exclusive`, UTC labels/hint, inline validation).
- Batch 29: MDA-177 G05 trusted `?error=`/`?saved=` state (removed free-text error banner; verified saved confirmation row only).
- Batch 30: MDA-186 + shared-root MDA-160 G05 receipts search/location filter/pager (`reference`/`q`/`location_id`, `total_count`, filter trail).
- Batch 31: MDA-187 + shared-root MDA-163/MDA-164 G05 movement detail wording and receipt correction prefill.
- Batch 32: MDA-255 + shared-root IU-113 G08 centre narrow layout (restored ≤860px mobile shell, semantic table/stacked cards).
- Batch 33: MDA-256 G08 centre detail pending change-request diff panel (shared `lib/change-request-diff.ts`).
- Batch 34: MDA-257 + shared-root IU-118 G08 centre verification labels (`Address verification`, readable statuses).
- Batch 35: MDA-306 G14 audit functional gaps (entity link mapping, `reason` derived field/filter/export column + UI filter/display, corrected retention callout, IST hint/tests; OpenAPI snapshot refreshed).
- Batch 36: MDA-309 G01 grouped/role-filtered collapsible sidebar navigation (`NAV_GROUPS`, `visibleNavGroups`, persisted collapse state, active-group auto-expand, group icons/aria wiring, Locations/Holds links gated by `INVENTORY_ROLES`, Model review/Import placement; frontend-only, no backend/contract changes).
- Batch 37: MDA-311 G01 **Partly fixed** — C4 queue header meta (`queueMetaLabel`, `.queue-meta-count` hierarchy), C1 explicit `ROLE_HOME`/`ROLE_HOME_PRIORITY` replacing first-visible-link home heuristic; C2/C3 verified already live (queue/equipment-review/nav badges, oldest-first queue option, >48h age cue); dedicated per-role overview/landing page remains product-decision gated.
- Batch 38: RM-054 G08 **Partly fixed** — backend `GET /v1/centres` `total_count` + allow-listed `sort` (newest/updated/name_asc/name_desc/oldest) with sort-specific keyset cursors, `CentreOut.updated_at`; dashboard honest count (`Showing X–Y of Z`), sort selector, Updated column, error-safe count; status tabs/inactive-merged role visibility remain decision-gated (MDA-267/RM-061). OpenAPI additive refresh done (139/169/221).
- Batch 39: IU-116 G08 fixed — centre detail change-request history now renders scoped status tabs/counts, status filter + forward cursor pager, requester/reviewer who/when, pending-not-on-page notice, retryable error state (no false empty), and distinct `Updated` row; new `lib/centre-requests.ts`.
- Batch 40: MDA-185 G05 fixed — sticky receipt form action bar + sessionStorage-backed per-actor/receipt-deduped session line counter (`This session: N receipt lines recorded …`), only from trusted saved confirmations; new `lib/receipt-session.ts`, `components/ReceiptSessionCount.tsx`.
- Batch 41: RM-052 G08 verified fixed (already delivered Batch 34) — added `CentreDetail.test.ts` regression asserting distinct `Address verification` vs `Contact verification` labels/values; no production code change.
- Batch 42: MDA-265 + shared-root `RM-057`/`RM-059`/`WA-007` G08 verified fixed via shared root — added `centres/[id]/actions.test.ts` (6 tests) and expanded `CentreDetail.test.ts` (14 total) covering correction/verification workflow, role gates, payload/idempotency, field errors and expired/resend status; no production code change.
- Batch 43: RM-011 G09 fixed — MP-07/UAT-D1 ticket decision rationale enforcement: backend `ticket_service.decide` now rejects blank/whitespace `return`/`reject` notes (422 `VALIDATION_FAILED`, field `comment`; `TicketDecision` schema unchanged), dashboard `decideTicketAction` blocks blank return/reject with per-decision messages, and `TicketDecisionForm` hint names both return and reject; existing centre/material/commercial reject-reason enforcement verified. New `tickets/[id]/actions.test.ts` (5 tests) + `TicketDecisionForm.test.ts` (1 test), `test_tickets.py` +1; `docs/sdlc` doc counts refreshed (604 backend).
- Batch 44: MDA-003 G07 fixed — location create form fields errors tied to fields: `createLocationAction` returns `LocationFormState.fieldErrors` (maps backend `fields[]` `user_id`/`warehouse_location_id` to id field keys, normalizes Pydantic UUID text, attaches duplicate-code/active-kit conflicts) via `useActionState` instead of `?error=` redirect; `LocationCreateForm` renders inline field errors with `aria-invalid`/`aria-describedby`, focuses first invalid link and preserves typed values; new `lib/location-form.ts`, `lib/location-form.test.ts` (8), `components/LocationCreateForm.test.ts` (4), `locations/actions.test.ts` (7), backend `tests/test_g07_location_field_errors.py` (2); doc counts 606 backend.
- Batch 45: MDA-004 G07 verified fixed by shared root (MDA-003 Batch 44) — action-state create flow keeps controlled code/name/kind/engineer-user/van-warehouse values across local and backend failures without redirecting; added `LocationCreateForm.test.ts` +2 (6 total) van/warehouse and engineer/duplicate-code preservation tests + `actions.test.ts` no-redirect conflict assertion; test-only, no production/backend change.
- Batch 46: MDA-005 G07 fixed — link fields explained per Kind in `LOCATION_LINK_HELP` (Stores no link; Engineer user UUID — not code/name/phone; Van active-Stores picker by code·name — not typed code such as ND-STORE) on create and edit forms with `aria-describedby`, Engineer field relabelled `Engineer user UUID`; new `LocationsPage.test.ts` (2) + `LocationCreateForm` guidance test (7 total); engineer active-user picker remains MDA-001 Partly fixed.
- Batch 47: MDA-006 G07 fixed — `StockLocationOut`/serializer add additive `user_name`, `warehouse_location_code`, `warehouse_location_name` (batch lookups in `serialize_locations`; list/create/update responses updated; audit snapshots keep base serializer); dashboard `locationLinkDisplay` + table render linked names and `CODE · Name` (fallbacks, never raw UUID) and keep visible location code as own identifier; new `test_g07_location_display_names.py` (2), `LocationsPage.test.ts` +1 (3 total), `lib/location-form.test.ts` +2 (10 total); OpenAPI snapshot additive refresh + registry sha + 12 service contracts + doc counts 608 backend.
- Batch 48: MDA-008 G07 fixed — locations master gains search (`q` code/name/kind/linked names) + All/Active/Inactive chips via new `lib/locations-list.ts` (view preserved, filtered count, empty state, Clear), ConfirmActionForm deactivation/activation dialogs with blocker warning copy, and blocked-deactivation callout from `LOCATION_HAS_STOCK`/`LOCATION_HAS_TRANSIT` + allow-listed `allowed_actions` links (`view_location_stock` → `/inventory?stock_location=<id>#stock-on-hand`, `transfer_stock`, `view_transfers`); `LocationsPage.test.ts` +3 (6 total), `actions.test.ts` +3 (10 total), new `lib/locations-list.test.ts` (6); backend unchanged/OpenAPI unchanged.
- Batch 49: MDA-012 G07 **Partly fixed** (umbrella MDA-001–MDA-008) — new `LocationEditForm` (action passed as prop; no new boundary edge) with kind-dependent selectors, immutable-code hint, current-link names, inline field errors/focus/preserved values; `updateLocationAction` returns action-state errors (`validateLocationUpdateInput` + shared mapping) and clears conflicting links on Kind changes via `previousKind`; new `LocationEditForm.test.ts` (4), `lib/location-form.test.ts` +1 (11 total), `actions.test.ts` +4 (14 total), `LocationsPage.test.ts` updated (6 total); remaining prongs decision-gated (Engineer active-user dropdown/search = MDA-001; Stores parent-store policy = MDA-009).
- Batch 50: MDA-144 G07 fixed — `conflict()` accepts fields/extra; material duplicate conflicts (create/update/IntegrityError) return field message + `existing_material_id`/`existing_material_code`; new `lib/material-form.ts` (state with `values`/`fieldErrors`/`conflict`, extractors, error mapping, focus order); `createMaterialAction`/`updateMaterialAction` return action-state errors with preserved values (no error redirect); `MaterialForm` uses `useActionState` with controlled fields, inline errors/aria/focus and conflict banner linking the existing material; backend `test_g07_material_duplicate_fields.py` (2), dashboard `lib/material-form.test.ts` (9) + `MaterialForm.test.ts` (4) + `materials/actions.test.ts` (7); doc counts 610 backend.
- Batch 51: MDA-145 G07 fixed — `createMaterialAction` success/partial-failure redirect carries validated `created_id`; materials success callout offers `View material`, `Add another`, and role-gated `Record opening stock` (OPENING_STOCK_ROLES; created material active) or `Adjust stock` fallback for other inventory roles, keeping chargeable help and an invalid/missing-id `Add another` fallback; `/inventory/new` now reads requested material via `GET /v1/materials/{id}` and rejects inactive/404/network errors instead of scanning `/v1/materials?limit=200`, so created items beyond row 200 are not dead ends; dashboard tests `MaterialsPages.test.ts` (+3, 10 total) + `InventoryNewPrefill.test.ts` (+1, 4 total) + `materials/actions.test.ts` created_id expectation; backend/contracts unchanged.
- Batch 52: MDA-146 G07 fixed — materials search input auto-focused with placeholder/aria-label naming barcode scan and code/name/part number plus hint explaining searchable fields and keyboard-wedge Enter-to-search; added category select (distinct trimmed loaded-page categories, case-insensitive, selected retained) and Active-status chips (`All statuses`/`Active`/`Inactive`) applied to the loaded page like the stock filter; `q`/`stock`/`category`/`status` preserved across chip/pager links and search hidden inputs, Clear resets all, filtered count/hint and empty state added; helper + page tests `lib/materials-list.test.ts` (+2, 7 total), `MaterialsPages.test.ts` (+4, 14 total); backend/contracts unchanged.
- Batch 53: MDA-148 G07 **Partly fixed** — verification-only usability/accessibility task: added automated persona/accessibility regression coverage in `MaterialForm.test.ts` (+2, 6 total: inventory_user read-only pricing/cost hidden/stock fields enabled, master_data_admin pricing edit payload), `MaterialsPages.test.ts` (+2, 16 total: detail sale/GST vs cost/valuation + opening-stock vs Adjust fallback; role=status assertion), `materials/actions.test.ts` (+3, 10 total: master_data_admin create/update commercial payloads, inventory_user forged commercial fields stripped), `domain/access.test.ts` (+1, 32 total: field_visitor/website_admin Materials nav/route exclusion); added `docs/qa-review/materials-usability-verification.md` recording automated evidence and the pending manual protocol (per-persona tasks/budgets from spec §2.4, 390/768/1440, keyboard-only, axe, screen-reader, scanner hardware, Android navigation) with explicit Pending/blocked rows (no authenticated QA accounts/safe data, authenticated browser session, scanner/AT or Android device; per `open-items.md`); no manual usability results fabricated; production/backend/contracts unchanged.
- Batch 54: IU-001 G07 **Partly fixed** — `/inventory` now renders a compact `Inventory priority summary` ahead of detail panels/admin projection panel: **Pending approvals** card (server `pending_count` + oldest age; explicit loaded-rows fallback when server summary fails; "Pending unavailable" when both fail; rows-unavailable hint) linked to `#pending-approvals`, and **Below minimum** card using the existing `low_stock` metric (`out_of_stock + below_minimum`, matching Below minimum/Needs replenishment) linking to `stock_status=low` with active/aria-current state and honest unavailable hint on failure; primary Record stock movement, six secondary header links, detailed stock-summary cards and panels unchanged; no no-minimum-set priority card (C3 decision-pending) and no sidebar change (C6 decision); CSS `.inventory-priority-summary`/`.priority-summary-card` responsive; tests `InventoryLandingPage.test.ts` (+3, 16 total); backend/contracts unchanged.
- Batch 55: IU-002 G07 **Partly fixed** — added always-visible "How to read stock metrics" help panel (`role=note`, `aria-labelledby`, semantic `<dl>`) in the Stock on hand panel after stock summary cards and before the stock table with backend/DEC-03-aligned definitions for On hand, Available, Proposed, Held, Reorder / Reorder total, Below minimum count overlap, Out of stock, Below threshold only, In stock and No minimum set; changed No minimum set card hint to "No threshold configured — not a stockout indicator" while preserving Below minimum overlap hint/aria-label and Reorder total hint; no metric/status semantics changed; CSS `.stock-metric-help`/`.stock-metric-definitions`; tests `InventoryLandingPage.test.ts` (+2, 18 total: accessible definitions/summary hints and rendered row formula alignment); backend/contracts unchanged.
- Batch 56: IU-011 G07 **Partly fixed** — root cause found: `identity.register` grants `field_visitor` by default and `backend/app/cli.py create-user` only appended requested roles, so documented one-account-per-role dev seeding (`create-user --role inventory_user`) produced dual-role accounts; fixed `create-user` to set exactly the requested `--role` list (removes implicit/extra links; repeated `--role` allowed) + CLI regression test `test_cli.py::test_create_user_sets_exact_requested_roles`; added backend `tests/test_iu011_single_role_inventory_boundary.py` (4 tests: exact role claims, inventory_user-only allowed reads/mutations, field_visitor-only permitted scoped reads with price/cost masked and 403 FORBIDDEN on management/ledger/mutation endpoints, dual-role union non-discrimination); added dashboard `domain/access.test.ts` explicit IU-011 test (+1, 33 total) for direct `/inventory`/nested routes/nav + dual-role semantics; added `docs/qa-review/single-role-uat-verification.md` recording automated evidence, pending live authenticated single-role UAT matrix and blockers (authorized exact-role sessions or approved isolated seed; no passwords in chat) and updated `deploy/local/DEV_SETUP.md` with exact-role seeding note; doc counts refreshed to 615 backend tests; OpenAPI unchanged.
- Batch 57: IU-014 G04 fixed — live re-verification found C2/C4/C5 already delivered by MDA-191/IU-043 (server-searchable picker via `searchTransferMaterialsAction`, explicit result buttons, no silent Add line, no scan autofocus); added `sourceSelectRef` + mount effect focusing `#transfer-source` so initial focus follows Source -> Destination -> lines; tests `TransferWizard.test.ts` (+2, 15 total: Source-first focus/DOM order/no autofocus; numeric `104` exact barcode/part-number beyond 200 results); targeted 41 passed; browser QA fixture/browser limitation noted; backend/contracts unchanged.

- Batch 58: IU-016 G04 verified fixed via shared root — added explicit `TransferWizard` regression coverage for `noValidate`/no native `required`/`minlength`, client inline errors with `aria-invalid`/`aria-describedby`, server field-error mapping and top summary; test-only.
- Batch 59: IU-017 + shared-root IU-024 G04 fixed — transfer detail Status timeline (Created → Dispatched → Received/Cancelled with actor/time/reason) and embedded role-masked audit History panel with cursor pager/retry; state-specific cancelled/received copy and `StatusPill` received tone; tests added.
- Batch 60: IU-026 G04 fixed — allowlisted transfer error codes only (untrusted `?error=` ignored), detail success banners require matching status, non-UUID detail paths render friendly invalid-link state without API call; action redirects use `error_code` allowlist.
- Batch 61: IU-022 G04 fixed — additive per-serial `out_transactions`/`in_transactions` links on transfer lines and per-serial ledger links + Return to source on detail; backend + dashboard tests; OpenAPI refreshed.
- Batch 62: IU-019/IU-020 + shared-root IU-031/IU-081/IU-086 G04 fixed/partly — transfer list source/destination/material filters, status allowlist, UUID/cursor validation and visible errors, trusted load errors, filter-preserving pager/empty states; new `lib/transfers-list.ts`.
- Batch 63: IU-046 + IU-087 G04 fixed — `StockTransferCreate.reason` trims and requires 10–500 chars server-side; cancelled transfers sort/paginate by `cancelled_at` (stable cursor); backend tests; OpenAPI refreshed.
- Batch 64: IU-037 + IU-039 G04 fixed — wizard hint/error aria associations, unique Remove labels, live preview region, scoped responsive CSS; no duplicate list link.
- Batch 65: many G04 rows fixed/partly — wizard step indicator/required markers/irreversibility+receive+cancel guidance; list lifecycle strip, filter-aware headings, cancel reason, EmptyState actions, trusted errors, 44px targets; detail custom not-found/role-aware copy (`TransferWizard`, `TransfersPages` tests).
- Batch 66: G05 supplier receipts bundle — field-level errors + focus/preserved values, pending intents/disabled states, required hints, correction warning/link, duplicate/serial codes expose `existing_receipt_id`, `Record another receipt` prefill, load/no-location guidance; backend `test_mw18` + dashboard form/page tests.
- Batch 67: G05 receipt search-first picker — barcode lookup independent of text matches, unique barcode/result auto-select, picker only ambiguous, clearer labels and stretched row link; tests updated (`MDA-155`/`IU-067` fixed).
- Batch 68: G13 reports — dated JSON export Content-Disposition, `Download JSON`, movement type label for ticketless material rows, restored deleted report CSS; helper/page/backend tests; tracker batch.
- Batch 69: G12 commercial register — quote age/valid/expired labels, CRM/PO value, truthful pager count, register CSS restored; tests added.
- Batch 70: G08 centres — literal-safe wildcard search, visible labelled q/district/pin/status/sort filters and clear/empty states, role-aware detail guidance, restored all missing CSS blocks from pre-`20d93f6` (G10/G11/G12/G09/MW-11..20; G04 old block skipped as superseded); backend wildcard test + CentresPage/list/narrow/detail tests.
- Batch 71: G09 queue — masked requester phone in success banner/decision summary, resulting centre version/phone-change note, system-admin request audit link, `How decisions work`, nav label `Centre approvals`, tests; backend audit policy preserved.
- Batch 72: G07 import — workflow stepper, prerequisite notice, collapsible field guide (16 material/6 opening columns), error-code help/groups, opening location totals at confirm/retry, report-only error CSV label; import CSS + tests.
- Batch 73: G01 shell/nav — nav labels aligned to H1s, humanized role labels, Sidebar brand home/aria-label, AppLayout skip link/focusable main, sidebar scroll/focus styles; tests `Sidebar.test.ts`/`AppLayout.test.ts`.
- Batch 74: G04 dispatch detail — wizard summary/confirm dialog show serials and source/destination before→after stock previews; stale G04/G10/G05 re-verification; tests.
- Batch 75: MDA-291 G14 fixed — notifications Archived tab (`status=archived` dismissed rows) + idempotent own-user `POST /v1/notifications/{notification_id}/restore` clearing `dismissed_at`; Restore action/Dismissed pill/notice/empty state; backend `test_mw16` 8 + dashboard notifications tests.
- Batch 76: WA-003/WA-005 G08 fixed — verified centre cursor pagination/counts/error-state (`1–100 of N`, no false 0 active) and added actionable centre detail (`tel:` links, valid-coordinate directions link, verification help text, readable service tags, graceful absent data); `lib/centre-detail.ts` + detail tests.
- Batch 77: MDA-083 G09 fixed — approver-only pending detail queue context (`queue_position`, `queue_total`, `next_pending_request_id` oldest-first) rendered as `Queue 3 of 12` and **Next pending request** link / last-item note; backend `test_g09_queue` + `QueuePages` tests.
- Batch 78: MDA-247 G06 fixed — material report/exports expose `reason`/`count_session_id`/`count_code` (outer join `stock_count_sessions`); CSV columns added; reports UI Cycle count/Reason columns with inventory-role cycle-count link; backend/dashboard tests. RM scope remains MDA-251.
- Batch 79: MDA-071 G07 fixed — `GET /v1/imports?limit=` recent summaries (newest first, total_count, master-data only) + landing **Recent import batches** panel with status-aware reopen actions and All import batches link; backend `test_mw12` + `AdminImportPage` tests.
- Batch 80: MDA-287 G13 fixed — verified/documented UTC calendar-day filters + IST display/UTC hover labels, reversed-range rejection, added UTC-midnight boundary tests for visits/materials reports and export.
- Batch 81: MDA-113 G12 fixed — migration `0046` adds `quotations.parent_quotation_id`; amend sets parent and blocks re-amending superseded source (`409 QUOTE_ALREADY_AMENDED`); contract/register expose parent id/number/version + superseded-by id/version/is_superseded; register shows Revised from/Superseded by links, detail chain callout, hides Amend on superseded versions; backend amend-chain test + commercial dashboard tests; OpenAPI refreshed to 141/171/224.
- Batch 82: IU-007 G07 fixed — added global active-approver coverage endpoint `GET /v1/admin/approval-coverage` (system_admin; normal/override counts + active approver names/roles), backend guard returning 409 `APPROVER_COVERAGE_REQUIRED` when a user update would remove/suspend an active approver below two active normal or two active override approvers (name/team edits remain allowed), and automatic recovery of orphaned proposed movements when another active approver is created/activated/assigned (clears `no_approver_available`, enqueues deduped approval notifications, audits `inventory.no_approver_resolved`). Admin Users page shows approval coverage panel/warning/active approvers and `#new-staff-account`; inventory list/detail no-approver notices link system admins to assign another approver and give inventory users a withdraw/escalation route. Tests: backend `test_iu007_approver_coverage.py` (2) plus admin/MW10/identity 37 passed; dashboard coverage/guidance/admin page/current suites; OpenAPI refreshed to 142/172/226; dashboard PII fixtures cleaned (7 pre-existing backend GSTIN findings remain).
- Batch 83: MDA-250 G06 fixed — adopted policy grounded in DEC-01 four-eyes rule and system-admin ownership: (1) only `system_admin` may create/start a non-blind count or linked recount of a non-blind count (`403 BLIND_COUNT_FORBIDDEN` for other inventory roles; default blind stays on) with dashboard toggle restricted to system_admin; (2) new system-admin `POST /v1/inventory/counts/{count_id}/admin-close` (Idempotency-Key required; mandatory 10–500 char audit note) closes a stuck `submitted` count: remaining PROPOSED variance adjustments are rejected with that note, proposed reservations released, stock unchanged; already-approved adjustments stay posted; status `closed_with_rejections`; new `admin_closed_by/at/admin_close_reason` fields + `inventory_count.admin_closed` audit. Count detail shows recovery guidance/timeline note/summary/admin close dialog; migration `0047` adds recovery columns. MDA-248 note updated (blind-off policy delivered; location-scoped visibility still decision-gated IU-103). Tests: backend `test_mda250_admin_recovery_blind_policy.py` (3) + `test_mw20_cycle_counts.py` (14) = 17 passed; dashboard cycle-count tests 70 + guards 59 passed; OpenAPI refreshed to 143/173/227.
- Batch 84: MDA-251 G06 fixed — adopted option B (documented inventory-only scope; no RM scope widening): existing report_scope stays admin/inventory all rows, reporting_manager own+team-submitted rows. Documented exclusion of inventory-wide supplier receipts, stock transfers and cycle-count adjustments submitted by other inventory users in API OpenAPI descriptions (`GET /v1/reports/materials`, `GET /v1/exports/materials`), route-matrix scope, Reports page scope note and Materials empty-state help. MDA-247 trace fields (`reason/count_session_id/count_code`) regression-covered for in-scope RM rows in report/CSV/JSON; RM denied count API (403). Tests: backend `test_g13_reports_p1` new MDA-251 scope test; reports/exports 21 passed. Dashboard `lib/reports`/`ReportsPage` 24 passed. OpenAPI counts unchanged 143/173/227 (new description sha `3e628b02d8590a427fdf917b798c20c8efb1a9587c29165411125cf71f37134a`).

Tracker state after Batch 84 (522 rows total):

| Status | Count |
|---|---|
| Fixed | 287 |
| Fixed by shared root | 48 |
| Partly fixed | 72 |
| Closed — not a bug | 26 |
| Decision gate — P0 | 5 |
| Decision needed — parked | 61 |
| Implemented — PG run pending | 2 |
| Open — P1 backlog | 0 |
| Open — P2 backlog | 3 |
| Open — P3 backlog | 0 |
| Open — verification backlog | 18 |

The last selected bug was `MDA-251`, Batch 84 (fixed).

**What remains open / pending (after Batch 84):**

- **No open P1 or actionable P2/P3 rows remain.** `MDA-251` is fixed via the Batch 84 documented policy; `MDA-250` and `IU-007` were fixed in Batches 83 and 82.
- **`Open — P2 backlog` (3 rows, all decision-gated):** `MDA-284` G13 asymmetric report/export scope label/default policy (remaining prongs: inventory_user default tab, master_data_admin ticket drill-down, full scope metadata; manager material scope policy is documented by Batch 84/MDA-251); `MDA-290` G14 notification health metrics measures; `RM-046` G12 approval rules/delegations/chain UI + DEC-01 role decision. These require explicit PO/product decisions.
- **`Open — verification backlog` (18 rows, manual/account/device dependent):** `IR-006`, `IR-009`, `MDA-015`, `MDA-136`, `MDA-138`–`MDA-142`, `MDA-171`, `MDA-201`, `MDA-262`, `MDA-270`–`MDA-273`, `RM-016`, `IU-009`; these need authenticated single-role/browser/device sessions or ledger/valuation decisions. Pending protocols/blockers are recorded in `docs/qa-review/materials-usability-verification.md` and `docs/qa-review/single-role-uat-verification.md`; do not fabricate manual results.
- **Other queues:** `Decision needed — parked` 61 total (includes the 3 P2 rows plus older decision-gated IDs), `Decision gate — P0` 5 (`MDA-184`, `MDA-221`, `MDA-302`, `RM-039`, `RM-048`), `Implemented — PG run pending` 2 (`RM-019`, `RM-021`). `Partly fixed` 72 rows retain documented pending prongs or manual verification.
- **Next selection guidance:** remaining work requires an explicit product/security decision (3 P2 rows, parked/decision-gate rows), authenticated QA accounts/browser/device access (verification backlog), or an explicit new user instruction. Do not start parked/decision-gated/verification rows without direction.

## Scope for the selected bug

Perform only the selected bug or its documented shared-root duplicate IDs.

Allowed shared-root handling:

- Fix duplicate IDs together only when the review evidence identifies the same implementation root.
- Add cross-references in the tracker note.
- Do not silently close a duplicate as fixed when only one of several prongs was implemented.

## Fact-grounded implementation procedure

Before editing:

1. Inspect live backend route, service, schema and model files.
2. Inspect dashboard page, action, component, type and helper files.
3. Trace both UI and backend enforcement.
4. Identify existing tests and add a failing regression test before the fix when practical.
5. Distinguish `UI-only`, `server-action-only`, `backend-enforced`, or `absent`.
6. Check role gates on page, server action, and backend route.
7. Check pagination, cursor, date, scope, idempotency and error mapping.

While editing:

- Make the smallest code change that satisfies the verified bug.
- Preserve existing uncommitted work.
- Do not edit `review_results.jsonl` or the historical QA workbook.
- Do not overwrite `01_Dashboard_BRD_v1.0.md`.
- Do not invent backend APIs or product decisions.
- Use existing components/helpers/routes instead of broad refactors.
- If a required behavior is decision-gated, stop and report the exact unresolved question.
- If authenticated-browser or PostgreSQL evidence is unavailable, mark it as unverified rather than resolved.

## Verification commands (Windows)

Backend, from `backend/` using `backend\.venv\Scripts\python.exe` (Git Bash path `./.venv/Scripts/python.exe`):

```text
.venv\Scripts\python.exe -m pytest tests\test_<target>.py -q
.venv\Scripts\python.exe -m pytest tests -q
```

(Full backend suite takes about 8–9 minutes; use a long timeout or background run.)

Dashboard, from `dashboard/`:

```text
npm run typecheck
npm run lint
npm run test
npm run build
```

Run targeted tests first. Run relevant full suites after the targeted pass.

Root contract checks after backend/OpenAPI or route changes (from repo root, Git Bash):

```text
backend/.venv/Scripts/python.exe scripts/check_openapi_contract.py --strict
backend/.venv/Scripts/python.exe scripts/check_api_contract_registry.py
backend/.venv/Scripts/python.exe scripts/check_architecture_boundaries.py --strict-modules
backend/.venv/Scripts/python.exe scripts/check_contract_parity.py
backend/.venv/Scripts/python.exe scripts/check_route_authorization_matrix.py
backend/.venv/Scripts/python.exe scripts/check_pii.py --all
backend/.venv/Scripts/python.exe scripts/generate_service_openapi.py --check
backend/.venv/Scripts/python.exe scripts/update_doc_counts.py --check
```

Contract refresh workflow when backend schemas/routes change:

1. `check_openapi_contract.py --update` (review diff; additive-only expected).
2. Compute new SHA-256 of `docs/openapi.json` and update `architecture/api_contract_registry.json` `source.sha256` (and operation/path counts if changed).
3. Update `architecture/route_authorization_matrix.json` scope text for changed routes.
4. `generate_service_openapi.py --write` (regenerates all 12 `contracts/openapi/*.yaml` with embedded source sha).
5. After final tests, `update_doc_counts.py --write` (updates `docs/sdlc/plan-state.md` and `docs/sdlc/22-codebase-status-review.md`).

Current baseline after Batch 84: OpenAPI 143 paths / 173 operations / 227 schemas; registry source sha `3e628b02d8590a427fdf917b798c20c8efb1a9587c29165411125cf71f37134a` (refreshed in Batch 84 for Materials report/export scope descriptions; counts unchanged); doc counts 630 backend tests / 170 script tests / 227 schemas; 12 service contracts current; route authorization matrix 174 routes / 173 operations.

Do not claim contract checks passed unless they were actually run after the final changes.

## Known pre-existing failures / caveats (do not attribute to the selected bug)

- Dashboard full `npm run test`: latest recorded run after Batch 84 — **833 passed, 1 failed** in `app/(app)/admin/models/actions.test.ts` ("updates one model and returns <Name> updated."), present since `b0ff181`/`1996dfe`; `npm run build`, `npm run lint`, `npm run typecheck` pass.
- `check_architecture_boundaries.py --strict-modules`: same 2 pre-existing dashboard violations — `components/LocationCreateForm.tsx -> app/(app)/inventory/locations/actions` (from `20d93f6`) and `app/(app)/centres/[id]/actions.test.ts -> infrastructure/api` (Batch 42); Batch 66 receipts test import fixed in Batch 81 follow-up so no new edges.
- `check_pii.py --all`: 7 pre-existing findings, all backend test GSTIN literals in `test_mw11_audit_history.py`/`test_mw14_audit_viewer_export.py`; dashboard synthetic test phones in `CentresNarrowLayout.test.ts`, `centre-detail.test.ts` and `queue.test.ts` were changed to allowed/constructed values in Batch 82.
- `pytest scripts/tests`: rerun in Batch 84 — 169 passed, 1 pre-existing failure (`test_api_contract_registry.py::test_partition_covers_every_snapshot_operation_once` hardcodes `163` operations while snapshot now has 173; unrelated stale test constant).
- Backend full-suite latest recorded run after Batch 84: **627 passed, 3 skipped** in 498.30s (8m 18s, SQLite; 3 PostgreSQL tests skipped without `TEST_POSTGRES_DATABASE_URL`; 630 collected matches doc counts). Root contract checks pass; `pytest scripts/tests` rerun in Batch 84 is 169 passed / 1 pre-existing hardcoded-163 snapshot-count failure (snapshot is now 173 operations).
- No authenticated browser session and no PostgreSQL runtime in this environment; backend tests run on SQLite (3 PostgreSQL tests skipped without `TEST_POSTGRES_DATABASE_URL`). RM-019/RM-021 stay `Implemented — PG run pending`.
- `remediation-status.md` global counts are stale (CSV has 522 rows; summary counts/sections not reconciled; commit `20d93f6` also dropped 42 IDs and left some P2 rows marked `Open — P1 backlog`).
- No `middleware.ts`; role gates are per-page and repeated in server actions plus backend.

## Definition of done

The selected bug is complete only when:

- All confirmed claims for the selected bug are fixed or the remaining prongs are explicitly blocked.
- A regression test exists and passes where automation is possible.
- Targeted dashboard/backend tests pass.
- Relevant type/lint/build checks pass.
- No related role, scope or data-integrity regression is introduced.
- Browser/PostgreSQL/deployment limitations are stated when not run.
- The live CSV tracker is updated for the selected bug only.
- No historical review JSONL/wizard rows are edited.

## Tracker update protocol

1. Update `docs/qa-review/remediation-status.csv` after implementation (preserve CRLF/UTF-8, 11 columns, row order; only the selected bug + documented shared-root rows).
2. Use one of:
   - `Fixed`
   - `Fixed by shared root`
   - `Partly fixed`
   - `Open — P1 backlog`
   - `Open — P2 backlog`
   - `Open — P3 backlog`
   - `Decision needed — parked`
3. Set `batch` to the next sequential batch number (next after Batch 84 is **Batch 85**).
4. Leave `commit` blank unless the task was actually committed.
5. Write a concise `remediation_note` containing:
   - what changed,
   - test evidence,
   - any browser/PostgreSQL limitation.
6. Append a batch entry to `docs/qa-review/remediation-progress.md`.
7. Do not increment global fixed counts in `remediation-status.md` unless you have also reconciled every affected section and count. If unsure, leave it unchanged and report that follow-up is needed.
8. Validate the CSV afterwards with `csv.DictReader` (522 rows, 11 columns) and check `git diff` shows only intended rows.

## Output expected after the task

Return a compact completion report containing:

- Selected bug ID(s).
- Live-code evidence reviewed.
- Files changed.
- Backend/UI behavior fixed.
- Tests run and exact pass/fail result.
- Any limitations or blockers.
- Exact tracker updates made.
- Suggested next bug ID.

Do not provide an oversized explanation. Do not say `done` unless the evidence is complete.

## Anti-hallucination checks

Before the final response, verify:

- The selected bug ID exists in the tracker and review JSONL.
- The implementation is actually present in live source, not only in a test or documentation claim.
- Test expectations match the code that was changed.
- The dashboard role gate matches the backend route gate.
- No query parameter or response field was claimed but silently dropped.
- Any browser-only claim remains `pending browser verification`.
- Any PostgreSQL concurrency claim remains `pending PostgreSQL verification` if SQLite was the only runtime evidence.
- Any product decision remains explicitly unresolved.

## Stop condition

Stop after completing or blocking the selected bug. Do not continue to another bug in the same run unless the user explicitly says to continue.
