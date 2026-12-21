# MW-16 — Notification centre, per-user read state and delivery monitor

**Type:** Enhancement · **Severity:** Medium · **Platform:** Backend notification recipients/inbox + Dashboard `/notifications` · **Wave:** 4 (roadmap, after MW-10)  
**Decisions:** DEC-08 · **Depends on:** MW-10 (routing + recipients), DEC-08, MW-13 · **Blocks:** —  
**Screen blueprint:** S11 (master spec §6) · **Journeys:** J6 (master spec §5)  
**Applies:** UX-01, UX-07 (definitions master spec §2)  
**Index:** [00_Index_v1.0.md](00_Index_v1.0.md) · **Master spec:** [01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md](../01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md)

## Issue

Split from old MW-10. `MW-10` delivers approver routing, pending count endpoint and nav badge, which are the live approval signal. A dashboard notification centre/inbox, per-user read/dismiss state, submitter acknowledgement history and delivery/outbox monitor is a separate enhancement (DB-29/T13) — not required for the MW-10 fix. This issue defines that deferred capability so it is not mixed into the bug scope.

## Platform

Backend: recipient/inbox tables from `MW-10` (`notification_recipients`), new `GET /v1/notifications`, read/dismiss endpoints, outbox monitor endpoints, T13 dispatch integration hooks. Dashboard: new `/notifications` page, nav link/badge extension (beyond Inventory pending badge), `domain/types.ts`.

## Existing implementation of workflow

- `NotificationOutbox` (`backend/app/db/models/control.py`) stores phone, template, payload, status/attempts/next_attempt/sent/channel/provider/last_error; no user recipient/read state; outbox dispatch CLI (`dispatch-notifications`) exists; T13 push NOT STARTED.
- `MW-10` adds recipient user ids/roles, dedupe key, routing excluding submitter, pending-summary endpoint and nav Inventory badge; no inbox/list/read/dismiss UI.
- No `/notifications` route; no delivery monitor page; failures only visible via CLI/outbox query; no per-user acknowledgement of submission receipts.
- `MW-13` actor resolution needed so notification lists are per signed-in user.

## Expected workflow (resolved — DEC-08)

1. **Inbox API:** `GET /v1/notifications?status=unread|all&cursor=&limit=` returns only notifications addressed to resolved actor (recipient_user_id = actor.id; service caller no implicit scope); fields id, template_key, event, created_at, read_at, dismissed_at?, title/summary human-readable, entity links (transaction/ticket/material) only where actor has access, payload sanitized (no sensitive secrets/verification codes; payload policy per template). Unread count endpoint `GET /v1/notifications/unread-count`; mark read `POST /v1/notifications/{id}/read`; mark all read optional; dismiss/archive optional (soft `dismissed_at`, not delete). Idempotent actions; per-user state only, no cross-user modification (403/404).
2. **Approve/ack content:** approver notifications show movement/material/qty/location/ticket + age and link to `S6`; submitter sees submission receipt/acknowledgement events (`material_proposal_submitted`, `material_approved`/`material_rejected`) in their inbox; rejected status shows decision reason only if recipient is submitter/permitted; override notices to override recipients per MW-07/DEC-08. Expired/decided items show current status and link; no action buttons that bypass S6 decision rules (self-approval still blocked server-side).
3. **Delivery monitor (DB-29/T13):** admin (`system_admin`) view of outbox rows with status (pending/sent/failed), attempts, next_attempt, channel/provider, last_error_code, created/sent time, recipient mask (phone masked/PII policy), template; filters status/template/date; retry action? If retry allowed, `system_admin` only, audited, idempotent/dedupe respected; no payload secrets. Dashboard channel canonical; push delivery T13 may populate channel/status; failures clear and visible. No automatic resend loops beyond existing retry policy.
4. **UI `/notifications`:** nav link/bell for authenticated roles (maybe only roles with notifications); page tabs Unread/All, list with title, time, entity link, read/unread state, mark read/dismiss, pagination/load-more; empty state “You’re all caught up”; submitter acknowledgements shown; approver movements link to S6; accessible keyboard/list announcements. Unread count badge distinct from Inventory pending badge (or same bell combining; Inventory badge remains from MW-10). Role-gated; `/notifications` absent from nav for roles that cannot access? All authenticated roles can view own notifications.
5. **Data retention/privacy:** notification payload contains minimal references; no verification codes/secrets in UI/response; audit read? viewing own notifications not audited per message; read/dismiss changes timestamps only; admin monitor access audited? optional; retention aligned with outbox retention policy; phone masked in monitor (PII).
6. **T13 hook:** when push delivery ships, enqueue recipient rows for push channel; read state in-app independent of push delivery; failures don't block business transactions; dedupe key from MW-10 prevents duplicate inbox entries on retries.
7. **Out of scope:** approval routing/recipient selection/pending summary/badge (MW-10), business event generation changes (reuse MW-10/MW-07), SMS provider gateway changes beyond existing outbox.

## Missing / deviated items

- No inbox API/page/route; no per-user recipient/read/dismiss state; no unread count/list.
- No submitter acknowledgement inbox; notifications only phone outbox rows.
- No delivery monitor/filters/retry; outbox failures visible only via CLI/queries; no PII-safe recipient display.
- T13 push not started; no channel status view in UI.
- Old MW-10 bundled this epic; separated now.

## Validation steps

1. Approver receives routed proposal notification (MW-10) → sees unread count bell/nav, `/notifications` Unread list item with link to movement S6; mark read → unread count decrements, state persists across sessions; mark all/dismiss works.
2. Submitter logs in → notification inbox shows submission receipt/acknowledgement, not an approval request; after decision sees approved/rejected with status/link; cannot see other users’ notifications or mutate others’ state (403/404).
3. Notification link to entity user cannot access (e.g. role changed) → 403/removed; no data leak via payload/list.
4. Pagination/cursor and >100 notifications: list and unread count accurate; service caller without actor rejected (MW-13); user only sees own rows.
5. Dedupe: proposal/decision retry same idempotency key no duplicate notifications/inbox rows; reminder/escalation from MW-10 creates separate deduped event(s) as designed.
6. Admin outbox monitor: list/filter by status/template/date; PII-masked phone; failed row shows last_error_code/attempts; retry action (if enabled, system_admin only) audited/idempotent; non-admin denied.
7. T13 simulation: push channel failure marks outbox failed but inbox item remains; read state in-app independent; no business transaction rollback.
8. Security: response payload omits verification codes/secrets; HTML/script in names/descriptions escaped (XSS); CSRF/session protection on mark-read; audit access checks.
9. Accessibility/keyboard: `/notifications` tab/list operable, unread state announced, bell count accessible; axe clean.
10. Role negative: field/website can see own notifications only; no admin monitor access; nav link/bell appropriate.

## Measurable acceptance & usability test

- Approver sees and clears pending work from one inbox; submitter sees confirmation trail; no misleading notification recipient.
- Task usability: 5 users find unread approval, open linked movement and mark read in ≤30s, ≥4/5 unaided; admin locates a failed outbox row in ≤3 interactions.
- Automated tests: per-user isolation, unread count, read/dismiss idempotency, dedupe, PII masking, role gates, XSS/secret checks.

## Migration / rollout

- Requires MW-10 recipient table/outbox changes and MW-13 actor resolution; deploy Wave 4 after MW-10.
- Add inbox/read-state tables/routes + `/notifications` page; update OpenAPI/dashboard types; T13 integrates push later without schema rewrite.
- Backfill legacy outbox rows as legacy/no user recipient (not shown in user inbox); no fake historical read state.

## Traceability

DB-14/DB-29; FR-021a/021b; AUD-07/AUD-10; T13 NOT STARTED (push delivery); MP-01/WF-01; DEC-08.
