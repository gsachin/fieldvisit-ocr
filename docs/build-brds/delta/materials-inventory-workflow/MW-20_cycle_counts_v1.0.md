# MW-20 — Cycle counts / stock counts with variance adjustment

**Type:** Enhancement · **Severity:** Medium · **Platform:** Backend count session/API + Dashboard count UI · **Wave:** 4 (roadmap R1.1/R1.2)  
**Decisions:** DEC-01 (adjustments propose → second-person approve), DEC-04 · **Depends on:** MW-01 (adjustment framework), MW-08 (thresholds optional) · **Blocks:** —  
**Screen blueprint:** S5, S13 `/inventory/cycle-counts` (master spec §6) · **Journeys:** inventory count (extends J2) · **Applies:** UX-01, UX-04, UX-05 (definitions master spec §2)  
**Index:** [00_Index_v1.0.md](00_Index_v1.0.md) · **Master spec:** [01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md](../01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md)

## Issue

Cycle counts are absent: stores cannot run a physical count for a location/scope (scanner-first count sheet), compare counted quantity with expected system on-hand, or generate variance corrections without manually creating individual adjustments. In field-service stock locations (stores, vans, engineer kits), periodic counts are needed to detect loss/shrinkage/miscounts. This enhancement adds count sessions, scanner/keyboard count entry, variance calculation and **proposed adjustment** creation that follows DEC-01 four-eyes approval; it never posts adjustments directly.

## Platform

Backend: new models `stock_count_sessions`/`stock_count_lines` (migration), `backend/app/services/inventory.py` count service reusing `adjustment` movement creation/propose logic, `backend/app/api/v1/inventory.py` routes `/v1/inventory/counts*`, schemas, audit. Dashboard: `/inventory/cycle-counts` list + count sheet UI (`S5` variant), nav link under Inventory; links from Inventory/locations.

## Existing implementation of workflow

- `adjustment` transactions exist (`MW-01` adds standalone stock-entry UI/API with propose→approve and mandatory reason), but there is no count session, snapshot, scan-count capture, variance report or bulk variance adjustment generation.
- `inventory_balances`/availability provide expected on-hand/condition; `InventoryTxnType` lacks count-specific type (uses `adjustment` direction increase/decrease with reason).
- `/inventory` has ledger/balance/holds/locations; no cycle count list/page.
- `MW-01` DEC-01 requires all adjustments to be proposed and approved by a different user holding an `INVENTORY_ROLES` role; count variances must obey this.

## Expected workflow (resolved — enhancement scope)

1. **Count session lifecycle:** `draft` (optional scope setup) → `in_progress` (counting) → `submitted` (variances calculated, proposed adjustments generated or awaiting submit) → `closed`/`cancelled`. Session fields: id/code, location_id (active; single location per session MVP), scope (all active materials at location or selected categories/material list), blind_count boolean (default true: counter does not see expected quantity; configurable by inventory lead), created_by/at, started_at, submitted_by/at, closed_by/at, note.
2. **Snapshot & count entry:** snapshot expected quantities (on_hand by condition new/used per material) at start; count UI lists expected scope materials with search/scan; scanner-first: scan barcode → material line focused, enter counted quantity, Enter next; allow uncounted lines (treated as count not done vs zero? Define: only materials explicitly counted are evaluated for variance; uncounted lines marked “Not counted” and excluded unless user marks “Counted zero”; blind mode hides expected). Keyboard/touch/tablet per master spec §1. Save progress locally/API (`PATCH count line`) with autosave/idempotent updates; session resume.
3. **Variance calculation:** for submitted count, for each counted line: `variance = counted_qty - expected_on_hand` (per condition; if multiple conditions, count per condition: new/used). Lines with variance 0 show “Match”; positive variance → proposed `adjustment` increase; negative → proposed `adjustment` decrease with reason `Cycle count <code> variance`; no direct condition conversion in MVP (count per condition separately). If expected stock changes due to movements/holds during count: show stale snapshot warning; define policy: counts should be done with no concurrent stock mutation or re-snapshot? MVP: at submit, compare current on-hand vs snapshot; if changed → `COUNT_STOCK_CHANGED` listing movements since snapshot; user must refresh/re-count affected lines before submit (no silent adjustment against stale expected). Holds don't change on_hand but do affect available; variance uses on_hand.
4. **Adjustment generation/approval:** submitting a count with variances creates **one proposed `adjustment` transaction per material/condition variance** (reason includes count code/line; evidence link/reference count id), grouped by `count_session_id`; uses standard `MW-01` adjustment workflow; **approver must be a different user holding an `INVENTORY_ROLES` role** (`SELF_APPROVAL_FORBIDDEN`), cannot be count submitter; approve/reject individually or bulk approve? MVP individual decision via S6 with link back to count; count session `closed` when all variance adjustments decided (or `closed_with_rejections`; rejected variance leaves stock unchanged and recorded in count report). No direct posting; no self-approval; rejected adjustments don't auto-retry.
5. **Reports/audit:** count detail shows expected vs counted vs variance per line, status of linked adjustments, submitter/approver actors/times, recount option (create new session or reopen? MVP: create new count session linked `previous_count_id` for recount; closed sessions immutable). Audit `inventory_count.started/submitted/variance_proposed/closed/cancelled` plus adjustment audits. Export count sheet/result CSV (formula-injection escaping if export implemented; defer export to later if out of scope, but state safe if included).
6. **UI (`/inventory/cycle-counts`):**
   - List: sessions with status, location, code, counts (lines/variance), created/submitted/closed, links; **New count** primary.
   - New session form: location picker (active only; default preselected), scope (all materials/category/materials multi-select searchable+scanner), blind count toggle (policy-controlled), note; Start count.
   - Count sheet: sticky progress “X/Y counted”; scanner/search input; lines with counted qty input (touch numeric keypad), “Counted zero” action, uncounted state; blind mode hides expected/variance until submit; save/autosave indicator; Submit count disabled until at least one counted? Allow submit with uncounted excluded with confirmation summary.
   - Submit confirmation: summary variance count/quantities, warning that proposed adjustments need second-person approval, link to session result; after submit, result view shows variances + linked adjustment statuses + “Awaiting approval” state; no approve here (approver uses S6, cannot be submitter).
   - Accessibility/keyboard/scanner/tablet per master spec §1/§2.4.
7. **Roles & constraints:** `inventory_user`, `master_data_admin`, `system_admin` can create/start/count/submit; adjustment approval follows DEC-01 — any **different** user holding an `INVENTORY_ROLES` role (`inventory_user`, `master_data_admin`, `system_admin`) with self-approval blocked (`SELF_APPROVAL_FORBIDDEN`); negative override remains `OVERRIDE_ROLES` only. Inactive material/location excluded; zero expected materials can be counted for found stock.
8. **Out of scope / defer:** multi-location single session, weighted/ABC cycle schedules, blind re-count workflow automation, automatic write-off approvals, count-based financial postings — roadmap later; note explicitly.

## Missing / deviated items

- No count session/line models, snapshot, scan-count UI, variance calculation, linked adjustment generation or report.
- No scanner-first count sheet/autosave/blind mode or stale-count handling.
- No link from count variance to proposed adjustment and second-person approval/none-self approval.
- No recount/cancel/closed immutability or audit events.
- Prior pack did not list cycle counts; new enhancement added.

## Validation steps

1. Create count session for Central store all materials blind=true; start → count sheet lists active materials at location (no expected quantities visible); scanner scan material → line focused, enter count, Enter advances.
2. Count sheet autosave/resume across reload; uncounted lines remain “Not counted”; “Counted zero” explicitly marks zero.
3. Submit with variances: +2 and -1 lines → two proposed `adjustment` transactions (increase 2, decrease 1) with reason containing count code; count session status submitted/awaiting approval; expected/current stale check passes; stock unchanged until approval.
4. Self-approval: submitter cannot approve their variance adjustments (`SELF_APPROVAL_FORBIDDEN`); another inventory_user/system_admin opens S6 from count detail/link and approves; on-hand updates; session closes when all decided; rejected variance leaves stock and count shows rejected/closed_with_rejections.
5. Zero-variance count: no adjustments proposed; submit/close flow; report shows Match lines; audit clean.
6. Stale expected: movement occurs after snapshot before submit → `COUNT_STOCK_CHANGED` lists movement/material; submit blocked until affected line refreshed/re-counted; no adjustment created against stale expected.
7. Blind off (if allowed): expected/variance visible during count; permission/policy respected; toggle audit.
8. Recount: create new session linked to previous; previous closed immutable; differences traceable.
9. Cancel session before submit requires reason; draft/in-progress canceled; no adjustments; audit.
10. Roles: field/reporting/website denied page/API; MDA/inventory/system allowed; service caller actor resolution (`MW-13`); inactive location/material excluded.
11. Scanner/keyboard/tablet: complete 20-line count without mouse; touch targets; accessible progress/announcements; axe clean.
12. Ledger/audit: adjustments appear in ledger as `adjustment` with count reference; audit events for count lifecycle + adjustment decisions; `rebuild-inventory-balances --check` passes.

## Measurable acceptance & usability test

- Stores controller completes a 20-line blind count on tablet+scanner in ≤5 minutes (after first use), ≥4/5 unaided; scanner entry works without mouse; zero critical errors (wrong qty/location/self-approval).
- Variance adjustments never post directly and never self-approve; result explains each variance and linked adjustment status in ≤1 screen.
- Automated tests: variance math per condition, stale detection, adjustment proposal/linking, self-approval block, closed immutability, audit, role gates.

## Migration / rollout

- Add count session/line tables and adjustment link `count_session_id`/`count_line_id` nullable on transactions; no existing data rewrite.
- Requires MW-01 adjustment API/UI and DEC-01; deploy Wave 4 as roadmap enhancement R1.1/R1.2 (not go-live blocker).
- Add nav link under Inventory (`MW-06` map); schemas/OpenAPI/dashboard types; optional count export later with CSV injection safety.

## Traceability

DB-14/DB-16 (stock integrity/cycle count expectation); FR-023/050; AUD-10; MP-09/WF-09; DEC-01, DEC-04.
