# MW-07 — Negative-stock override UX, separation of duties and exception policy

**Type:** Defect · **Severity:** High · **Platform:** Backend decision service + Dashboard movement detail/decision form · **Wave:** 2  
**Decisions:** DEC-01, DEC-09 · **Depends on:** MW-01 (resolution link/opening stock), MW-03 (zero stock), DEC-09 · **Blocks:** —  
**Screen blueprint:** S6 (master spec §6) · **Journeys:** J3 (master spec §5)  
**Applies:** UX-04, UX-06, UX-08 (definitions master spec §2)  
**Index:** [00_Index_v1.0.md](00_Index_v1.0.md) · **Master spec:** [01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md](../01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md)

## Issue

Backend supports negative-stock override (`allow_negative=true` + non-blank `override_reason` by `inventory_user`/`system_admin`, service bypass), but dashboard `MaterialDecisionForm`/action send only `{decision, comment, reviewer_phone}`. When a movement would take stock below zero, dashboard approvers dead-end on `NEGATIVE_STOCK_BLOCKED` with no path to an audited override or to record opening stock. The decision screen also lacks stock context, **does not prevent self-approval**, does not define the negative-balance exception policy/reason bounds/notification recipients, and trusts a client-computed projection without re-checking on submit. Mandatory reject reasons are split into `MW-17`; self-approval block is included here as separation-of-duties for decisions.

## Platform

Backend: `backend/app/api/v1/inventory.py` (`decide_inventory_transaction` 385–435; `OVERRIDE_ROLES` 55–59), `backend/app/services/inventory.py` (`decide_transaction` 1588–1780, locks transaction + material row), `backend/app/api_schemas/inventory.py` (`MaterialTxnDecision`). Dashboard: `components/MaterialDecisionForm.tsx`, `app/(app)/inventory/[id]/page.tsx`, `actions.ts`.

## Existing implementation of workflow

- `decide_transaction` locks transaction row then material row; computes projected = `on_hand + _signed(row)`; if negative and not (`allow_negative` + non-blank reason) raises `409 NEGATIVE_STOCK_BLOCKED` with `allowed_actions=[record_opening_stock, adjust_quantity, override_negative_stock]`; existing balance projection applied atomically on approve; audit `inventory.approved_with_override` stores `override_reason`, `projected_before`.
- `MaterialTxnDecision` schema: `allow_negative: bool=false`, `override_reason` max_length 500, validator requires non-blank if allow_negative; approve/reject comment optional max 2000; no min length; no self-approval check; no material-active check.
- `OVERRIDE_ROLES = {inventory_user, system_admin}`; route treats `auth.kind == "service"` as override authorised (`MW-13` removes implicit service bypass; service caller must resolve actor and role).
- Dashboard `MaterialDecisionForm` has comment textarea, approve/reject buttons; no projected stock card, no override checkbox/reason; maps `INVENTORY_TXN_ALREADY_DECIDED`/`FORBIDDEN`/generic errors but not `NEGATIVE_STOCK_BLOCKED` with links.
- `/inventory/[id]` shows movement facts/evidence and decision form; no stock impact card.
- Prior draft claimed “defect #3 fixed”; traceability should reference historical defect #3 (negative-stock lock/race) and #20 (concurrent decision) as regression guards, not “fixed” evidence.

## Expected workflow (resolved — DEC-09, DEC-01)

**Movement detail (`S6`) — show state before action (UX-04)**
1. **Stock impact card** computed server-side and refreshed: material, location, current on-hand, pending outgoing/proposed, held, available, movement quantity/type/direction, **projected on-hand after approval**; warning styling + icon/text when projected < 0; show “as of <time>”; refresh action. Client does not trust local projection; server re-computes under existing row locks on decision.
2. **Release/billable context** (if applicable): show ticket billing mode/chargeable status/release link or “No customer release required” per `MW-02`.
3. **Decision form:**
   - Approve: optional note ≤2000 chars.
   - Reject: mandatory reason 10–500 chars (`MW-17`) with preset chips + free text; field error inline.
   - **Override negative stock** section rendered only when projected < 0 AND caller role ∈ `OVERRIDE_ROLES` (`inventory_user`, `system_admin`; resolved actor, no implicit service bypass): checkbox “I approve taking stock below zero” + mandatory reason textarea 10–500 chars + helper “This will be audited, visible in history, and notified to inventory/system admins. Clear the negative balance with a receipt/adjustment before period close.” Confirmation summary before submit.
   - Non-override roles (`master_data_admin`, others) never see override controls; if submitted crafted `allow_negative=true` → `403 FORBIDDEN` with plain role message. Instead show resolution actions: **Record opening stock** (opens S5 prefilled material/location), **Adjust quantity** (if proposal edit supported; otherwise reject with reason + resubmit), **Reject with reason**.
4. **Separation of duties (DEC-09):** server rejects approval when `row.submitted_by == reviewer.id` with `409 SELF_APPROVAL_FORBIDDEN` (“You submitted this movement, so a different inventory approver must approve it. You can withdraw it with a reason.”); dashboard hides Approve/override for submitter and offers **Withdraw/Reject with reason** (allowed self-reject/withdraw with mandatory 10–500 reason; audit records actor/comment). Applies to all movement types/roles including system_admin/service actor.
5. **Override validation/policy:**
   - `allow_negative=true` requires `override_reason` trimmed length 10–500; reject length 10–500; enforce server schema + UI.
   - Server re-check under row locks: if on-hand/projection changed since page load, submit re-computes; if still negative without valid override → `409 NEGATIVE_STOCK_BLOCKED` with updated figures; if override valid, proceed and record `projected_before`, reason, actor. Add stale-preview `STOCK_CHANGED` response when figures differ materially from client-supplied expected projection if included in payload (optional `expected_projected` field); server remains authoritative.
   - **Negative-balance policy:** negative `on_hand` allowed only as audited exception; flagged in balances/availability/Inventory with “Negative stock — exception” status; holds cannot be created/approved at negative available; negative balance cannot receive new holds; next receipt/adjustment offsets it; no automatic clearing. Notify active `OVERRIDE_ROLES` users excluding actor (and system admins) per DEC-08; audit `inventory.approved_with_override`; exception visible in Material/Movement history/MW-11 and report.
   - Inactive material rule (`MW-09`): approval blocked `MATERIAL_INACTIVE`; reject/withdraw still allowed.
6. **Feedback:** success banner explicitly “Approved with negative-stock override by <name>” or “Movement approved/rejected”; error banners map codes with recovery actions; double-submit disabled + `Idempotency-Key` (existing route) ensures one decision; concurrent second decision shows already-decided refresh.

## Missing / deviated items

- No stock-impact/projected card or override checkbox/reason in dashboard; action doesn't send `allow_negative`/`override_reason`.
- `NEGATIVE_STOCK_BLOCKED` not mapped to actionable links; no opening-stock/stock-entry resolution link.
- No self-approval block in service/UI.
- Override/reject reason minimum length undefined; negative-balance lifecycle/clearing/notification policy undefined.
- Service caller implicitly treated as override-authorised (`auth.kind == "service"`).
- Reject mandatory reason split to `MW-17`; no duplicate scope here beyond referencing it.
- Historical regression guards: defect #3 (negative-stock concurrency lock), #20 (concurrent decision); keep tests green.

## Validation steps

1. `inventory_user` opens proposed consumption that exceeds on-hand → impact card shows negative projected with warning; override section visible; non-override `master_data_admin` sees resolution links only, no override.
2. Approve without override → `409 NEGATIVE_STOCK_BLOCKED`; UI shows explanation + Record opening stock/Reduce quantity/Reject links; no balance change.
3. Approve with override unchecked/blank/short reason (<10) → inline validation/no request; API 422.
4. Approve with override checked + reason 10–500 + confirmation → succeeds; on-hand becomes negative per policy; audit `inventory.approved_with_override` stores actor/reason/projected_before; notification queued to override recipients excluding actor; UI success names override; balance/availability show exception flag.
5. Crafted request as `master_data_admin` or field role with `allow_negative=true` → 403; as `inventory_user` → allowed with reason; as service caller without actor → rejected (`MW-13`).
6. Submit own proposal as `inventory_user` → Approve hidden/blocked `SELF_APPROVAL_FORBIDDEN`; Withdraw/Reject with reason succeeds and audit records withdrawal; another approver can approve.
7. Reject with blank/short reason → inline + server `REJECT_REASON_REQUIRED` (`MW-17`); valid reason succeeds, notification to submitter.
8. Concurrent/stale test: two approvers/receipts change stock between page load and submit → server re-checks under lock; no stale projection approved; `STOCK_CHANGED`/already-decided handled; double-submit yields one decision.
9. Negative-balance follow-up: new hold/receipt behavior; receipt/adjustment clears negative; negative exception listed/flagged; cannot create hold at negative available.
10. Inactive material approval → `MATERIAL_INACTIVE`; reject allowed.
11. Accessibility/keyboard: override section expandable, focused error summary, role=status/alert, confirmation dialog traps/restores focus.

## Measurable acceptance & usability test

- Consequence of approval (projected stock incl. negative value) visible before confirmation on every movement detail.
- Override discoverable only to `OVERRIDE_ROLES`; blocked state always offers a resolution path; no dead-end error page.
- Usability (master spec §2.4): inventory manager approves normal movement ≤60s/≤6 interactions; override with reason ≤90s/≤8 interactions; ≥4/5 unaided; zero unauthorised override/self-approval critical errors.
- Tests: self-approval, role matrix, reason lengths, recheck on submit, notification recipients, negative exception flag.

## Migration / rollout

- No schema migration required except tightening validators (`override_reason` min 10 when set; decision comment min 10 on reject in MW-17); existing historical override rows remain readable.
- Backfill/flag existing negative balances in report for cleanup before policy enforcement; do not auto-clear. Existing service callers must pass actor headers after `MW-13`.
- Deploy Wave 2 after `MW-01`; coordinate with `MW-17` and `MW-10` for notifications.

## Traceability

DB-14; FR-024/025; AUD-07/AUD-08; MP-07/MP-08; WF-07/WF-08; DEC-01, DEC-09, DEC-08; defect #3/#20 regression guards.
