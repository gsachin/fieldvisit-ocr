# MW-10 — Approval notification routing and server-count pending badge

**Type:** Defect · **Severity:** Medium · **Platform:** Backend notifications/outbox + Dashboard nav/Inventory · **Wave:** 3  
**Decisions:** DEC-08 · **Depends on:** DEC-08 (closed), DEC-09 (decision rules) · **Blocks:** MW-16 (notification centre)  
**Screen blueprint:** S4, nav links (master spec §6) · **Journeys:** J3, J6 (master spec §5)  
**Applies:** UX-01, UX-07 (definitions master spec §2)  
**Index:** [00_Index_v1.0.md](00_Index_v1.0.md) · **Master spec:** [01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md](../01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md)

## Issue

`create_ticket_material` enqueues `material_pending_approval` to `phone=actor.phone` — the **submitter**, not inventory approvers — while the message says “needs approval”. Push delivery is not started (T13), dashboard has no notification centre, and approvers get no signal to act: they must manually open `/inventory`, whose pending list is capped at `limit=100` with no count endpoint. This issue is narrowed to **routing + server-count pending badge** (MVP); notification centre/inbox/read-state/delivery monitor is split into `MW-16`.

## Platform

Backend: `backend/app/services/inventory.py` (`create_ticket_material` 1210–1235, `decide_transaction` ~1735), `backend/app/db/models/control.py` (`NotificationOutbox` 123–159, phone-only), `backend/app/integrations/notifications/templates.py`, new pending-summary endpoint/router/services, outbox dispatch CLI (`dispatch-notifications`). Dashboard: `NavLinks.tsx`, `app/(app)/inventory/page.tsx` header/pending table.

## Existing implementation of workflow

- On proposal (`services/inventory.py:1211-1234`): audit `inventory.proposed`, ticket event `ticket.material_proposed`, and `notifications.enqueue(db, phone=actor.phone, template_key="material_pending_approval", payload={ticket, material, quantity, unit})` — recipient is the submitter.
- On decision (~1735): `material_approved` or `material_rejected` enqueued to submitter phone.
- `NotificationOutbox` stores `phone` (required), template key, payload JSON, status/attempts/next_attempt/created/sent/channel/provider/last_error_code; no user_id/recipient role mapping, no read state, no per-recipient dedupe key.
- Dashboard `/inventory` header shows count from pending proposed transactions fetched with `limit=100`; no nav badge; `/notifications` route absent; T13 push NOT STARTED; outbox dispatch CLI exists.
- BFF/service auth bypass (`MW-13`) affects role resolution for pending lists; must be fixed before badge counts trusted.

## Expected workflow (resolved — DEC-08, DEC-09)

1. **Recipient definition:** active users with a decision role in `INVENTORY_ROLES` (`inventory_user`, `master_data_admin`, `system_admin`), **excluding the submitter user id** (`actor.id`). If the movement would require negative-stock override (projected < 0 at submission context? compute if determinable; otherwise route on decision-time requirement / tag override-needed where available), route only to active users in `OVERRIDE_ROLES` (`inventory_user`, `system_admin`) excluding submitter. If recipient set is empty, fallback to active `system_admin` users excluding submitter; if still empty (actor is only admin), no outbox row and create a visible system warning/audit `inventory.pending_no_approver` (dashboard UI displays “No other approver available — assign another inventory approver”). Never send approval request to submitter.
2. **Recipient mapping:** add recipient columns/table to outbox (or `notification_recipients`): `recipient_user_id` (nullable for legacy phone-only), `recipient_phone` optional, `dedupe_key` unique, `event`, `created_at`; `phone` becomes nullable or kept via recipient phone. Pending approval notification copy to approver: “Ticket TCK-… needs material approval: MAT-… × qty unit. Open pending movements.” Submitter gets a **submission receipt** confirmation in UI (toast/banner) and optionally a separate acknowledgement notification template (`material_proposal_submitted`, not “needs approval”).
3. **Pending count endpoint:** `GET /v1/inventory/pending-summary` (role-gated `INVENTORY_ROLES`, resolved actor via MW-13) returns `{pending_count, oldest_age_minutes, override_pending_count?}` computed by SQL count (not capped list); optionally extend transactions list response with `total_count`/`pending_count` consistent. Dashboard `/inventory` header uses endpoint + current pending table; nav **Inventory** shows count badge for `INVENTORY_ROLES` users, refreshed on navigation/refresh (optional polling 60s if config allows), hidden for other roles. If pending >100, table pagination/“View all pending” works, count accurate.
4. **SLA / reminders / escalation:** reminder outbox event after 4 business hours (configurable `inventory_approval_reminder_hours=4`) if still proposed; escalation to active `system_admin` users after 24 business hours (configurable) if still proposed/unresolved; dedupe per `(transaction_id, recipient_user_id, event)` so retries/re-runs don't duplicate; reminder/escalation cancelled/marked irrelevant once decided (dispatch skip if transaction status != proposed). Business hours defined in org timezone (configurable; default Asia/Kolkata) and documented.
5. **Decision notifications:** on approve/reject, enqueue `material_approved`/`material_rejected` to **submitter** user/phone with transaction link; on override approval, copy override notice to active `OVERRIDE_ROLES`/system admins per `MW-07` policy (dedupe same event); no approver spam after decision.
6. **Channel/fallback:** dashboard badge + `/inventory` pending table is canonical and always works even when phone outbox pending/failing (T13 push not implemented); phone outbox remains best-effort/optional until T13; no assumption that phone exists (users without phone still get dashboard badge; if phone missing skip channel record with audit/status not blocking proposal). Outbox failures visible via existing CLI/count; full monitor `MW-16`.
7. **Dedupe/idempotency:** creating proposal retry with same idempotency key does not duplicate notification rows; decision retry same key no duplicate; reminder job idempotent.
8. **Validation of roles:** `master_data_admin` receives normal approval notice (can approve/reject normal movements) but override-required movements route only to `OVERRIDE_ROLES`; copy does not claim MDA can override. (MDA notified for normal, excluded from override-required set.)

## Missing / deviated items

- Pending approval recipient is submitter instead of approvers; no submitter acknowledgement distinction.
- No recipient user/role mapping, dedupe key, read state (read state deferred to MW-16).
- No pending count endpoint; list capped at 100; no nav badge; no polling/refresh signal.
- No SLA reminder/escalation; no business-hours definition; no phone-less user fallback.
- Old MW-10 notification centre bundled; split to `MW-16` (out of scope here).
- Service/BFF identity can bypass role gating on pending endpoints until `MW-13`.

## Validation steps

1. Field user submits material proposal → UI shows submission receipt; outbox rows target active `INVENTORY_ROLES` users excluding submitter (verify IDs/phones), not submitter; no row targets submitter with `material_pending_approval`.
2. If submitter is only inventory role/admin → no approver outbox row; audit `inventory.pending_no_approver`; UI/system surfaces notice.
3. Override-required proposal → recipients only active `OVERRIDE_ROLES` excluding submitter; `master_data_admin` not targeted; normal proposal targets MDA but not override copy.
4. Inventory approver logs in → nav Inventory badge shows exact count; `/inventory` header/pending table agrees; decision by another approver decrements count; badge hidden for field/website roles.
5. Seed >100 pending proposals → pending-summary `pending_count` >100 accurate; table paginates/links; badge shows true count (not capped 100).
6. Reminder/escalation job (clock-controlled/test): after 4 business hours one reminder per recipient; after 24h one escalation to system_admin; running job repeatedly no duplicates; after decision jobs skip.
7. Decision approve/reject → submitter receives one `material_approved`/`material_rejected` notification; override approval enqueues override notice to override/system recipients excluding actor per MW-07; no duplicate on idempotent retry.
8. User without phone in recipient set still appears in dashboard badge; outbox skips phone channel without blocking proposal and records status/audit.
9. Outbox dispatch CLI failure/status visible; dashboard still works; T13 not required for badge/list.
10. Role negative: field/website cannot call pending-summary (403); `master_data_admin`/inventory roles can; service caller without actor rejected (MW-13).
11. Dedupe: retry proposal/decision with same idempotency key no duplicate rows; reminder dedupe key unique.

## Measurable acceptance & usability test

- Correct approver alerted; submitter gets clear submission receipt; approver sees count without hunting.
- Automated tests for recipient selection matrix, fallback, dedupe, reminder/escalation, count endpoint >100; badge count matches SQL count.
- Usability: field engineer submits and sees receipt ≤30s; inventory approver identifies pending count and opens oldest item in ≤2 interactions; ≥4/5 unaided.

## Migration / rollout

- Add recipient user/event/dedupe columns/table and make phone nullable; backfill legacy outbox rows as legacy/no recipient; existing phone-only rows remain dispatchable.
- Add pending-summary endpoint and OpenAPI; update dashboard nav/header; feature flag if needed.
- Deploy after `MW-13` (actor role resolution) and with/after `MW-01`/`MW-17` where UI uses pending actions; notification centre later `MW-16`.

## Traceability

DB-14, DB-29; FR-021a/021b; AUD-07/AUD-10; T13 NOT STARTED; WF-01/WF-08; DEC-08, DEC-09.
