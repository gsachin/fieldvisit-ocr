# MW-16 — Notification Inbox, Per-User Read State and Delivery Monitor

**Type:** Implementation record + updated notification workflow · **Date:** 2026-12-20 · **Issue:** MW-16 (Gate 4)  
**Decisions:** DEC-08 (routing, dedupe, dashboard signal; per-user inbox/read state and delivery monitor separated from MW-10)  
**Depends on:** [MW-10 approval notifications](mw-10-approval-notifications.md) (recipient rows, event/dedupe), [MW-13 security](mw-13-ux-revalidation.md) (resolved actor), [MW-05 pricing masking](mw-05-pricing-masking.md) (sensitive-key policy)  
**Specs:** [MW-16 issue](../../build-brds/delta/materials-inventory-workflow/MW-16_notification_centre_v1.0.md) · [Master spec](../../build-brds/delta/01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md) (S11, J6, DEC-08) · [Functional workflow guide](../../build-brds/delta/materials-inventory-workflow/mw-functional-wf.md)  
**Tests:** `backend/tests/test_mw16_notification_inbox.py`, `dashboard/lib/notifications.test.ts`

---

## 1. Resolved rules and behaviour

| Area | Rule | Result |
|---|---|---|
| **Inbox model / state** | Routed notifications remain one immutable `notifications_outbox` row per recipient (`recipient_user_id`, `event`, `dedupe_key` from MW-10). Migration `0039` adds `notification_inbox_states` keyed uniquely by `(notification_id, user_id)` with `read_at` / `dismissed_at` timestamps (soft state, created lazily). No message copy or secrets are duplicated into state rows; legacy phone-only rows (`recipient_user_id NULL`) and code templates never enter user inboxes. | Per-user state without deleting outbox rows |
| **Inbox API & actor isolation** | `GET /v1/notifications?status=unread\|all&cursor=&limit=` and `GET /v1/notifications/unread-count` use MW-13 `require_actor` and filter strictly by `recipient_user_id = actor.id`. Every authenticated role can read its own inbox; service/workload callers must present an actor or receive `401 ACTOR_REQUIRED`; no implicit service scope. Cursor pagination is newest-first (`created_at DESC, id DESC`), limit default 50/max 200. `status=unread` excludes read/dismissed; `status=all` excludes dismissed by default (archived rows can be requested with `include_dismissed=true`). List also returns accurate `unread_count` across all pages. | Own rows only |
| **Read / dismiss actions** | `POST /v1/notifications/{id}/read`, `POST /v1/notifications/read-all`, and `POST /v1/notifications/{id}/dismiss` are idempotent. `read` sets `read_at` once; `dismiss` sets `dismissed_at` once and never deletes the outbox row; repeated calls return the same timestamp. Unknown/legacy/code rows return `404 NOT_FOUND`; another user's row returns `403 FORBIDDEN`. Viewing/read/dismiss are not audited per message; timestamps only. | Idempotent, per-user |
| **Sanitized response** | Each inbox item returns `id`, `template_key`, `event`, `created_at`, `read_at`, `dismissed_at`, `unread`, human `title`/`summary`, sanitized `payload`, accessible `entity_links`, resolved ids (`transaction_id`/`ticket_id`/`material_id`) and `current_status`. Sensitive payload keys (`code`, `verification_code`, ciphertext/key/reference, OTP, password, tokens, secrets, phone/email/PAN/GSTIN) are stripped recursively on read; code templates are excluded from the inbox entirely. Reason fields on rejected events are kept only for the submitter or inventory decision roles. XSS-shaped strings stay inert JSON data; the dashboard renders them as React text (no `dangerouslySetInnerHTML`). | No secrets/PII leaks |
| **Entity links & access** | Links are generated from the linked ledger row and actor role/ownership: movement (`/inventory/{id}`) and material (`/inventory/materials/{id}`) links only for inventory-view roles; ticket (`/tickets/{id}`) links only when the actor passes both the dashboard ticket-page role gate and backend ticket scope (admin, own, assigned manager or managed team). Inaccessible entity ids are also removed from the sanitized payload. Summaries resolve the current transaction status so decided/expired items show “Current status: approved/rejected” and link to S6, with no approve/reject shortcut that bypasses S6 rules. | Least-privilege links |
| **Approver / submitter copy** | Approver events (`material_pending_approval`, reminder, escalation) show material/qty/unit, ticket/location context and link to the movement detail (S6). Submitter events (`material_proposal_submitted`, `material_approved`, `material_rejected`) appear as acknowledgements; rejection reasons are shown only where permitted. Negative-stock override notices reach override recipients with reason and approved status. | Honest, role-aware copy |
| **Delivery monitor (system_admin)** | `GET /v1/notifications/outbox` is `system_admin` only, with filters `status` (`pending/sent/failed`), `template` (or `template_key`), `date_from`/`date_to` (date or ISO date-time, UTC day handling) and cursor/limit pagination. Rows expose id, template/event, delivery status, attempts, next attempt, channel/provider, last error code, created/sent times, recipient user/name and masked phone (`***` + last 3 digits). Payloads, raw phones, dedupe keys and code ciphertext are never returned. Legacy phone-only rows appear with masked phone. | Masked, filterable monitor |
| **Retry** | `POST /v1/notifications/outbox/{id}/retry` is `system_admin` only. Failed rows reset to `pending`, attempts `0`, `last_error_code`/next-attempt/provider cleared, keeping the same outbox row and `dedupe_key` (no duplicate inbox item). Sent rows return `409 NOT_RETRYABLE`; pending rows are an idempotent no-op; unknown ids `404`. Each failed→pending transition writes audited `notification.outbox_retried` (`entity=notification_outbox`, actor, request id, before/after delivery metadata only, no payload/phone). No automatic resend loop beyond the dispatcher’s existing policy. | Audited, idempotent retry |
| **T13 independence** | In-app inbox/read state is derived from outbox rows independently of delivery status/channel. When push delivery ships it can write recipient rows with channel/provider; a failed delivery (e.g. provider error after retries) leaves the inbox item unread/readable and does not roll back business transactions. | Delivery failure never erases inbox |
| **Dashboard `/notifications`** | All authenticated roles (`AUTHENTICATED_ROLES`/`requireRole`) get a truthful sidebar **Notifications** link with its own unread-count badge from `GET /v1/notifications/unread-count` (separate from the MW-10 Inventory pending badge). Page tabs **Unread (N)** / **All**, list items with title, summary, created time + relative age, unread/read pill, current status, read time and accessible entity links; **Mark read**, **Dismiss**, **Mark all read**, Load more/Newest cursor controls; empty state “You’re all caught up”; success/error banners `role="status"`/`role="alert"`; pending-disabled buttons. System admins additionally see the **Delivery monitor** panel (filters, masked table, Retry confirmation dialog) on the same page; non-admins never see it and direct API calls return 403. | S11 inbox + admin monitor |
| **Retention / privacy** | Table ownership records `notification_inbox_states` as NTF Confidential with 90-day retention aligned with `notifications_outbox`; no purge job added in this slice. | Documented retention |

## 2. Updated workflow diagrams

### 2.1 Routed notification → inbox item, read state and monitor

```mermaid
flowchart TD
    E["Business event (MW-10 routing, dedupe key)"] --> O["notifications_outbox row<br/>recipient_user_id · event · payload · status"]
    O --> I["GET /v1/notifications<br/>require_actor (MW-13)"]
    I --> F{"recipient_user_id = actor.id?<br/>not legacy / not code template"}
    F -->|No| H["Not in this inbox"]
    F -->|Yes| S["Sanitize payload + resolve current ledger status<br/>links only where actor has access"]
    S --> L["Inbox list: unread/read, title, summary,<br/>age, links, current status"]
    L --> A{"User action"}
    A -->|Mark read| ST1["notification_inbox_states.read_at (idempotent)"]
    A -->|Dismiss| ST2["notification_inbox_states.dismissed_at (soft)"]
    A -->|Mark all| ST3["read_at for all active unread rows"]
    O --> D["dispatch-notifications / T13 channel"]
    D -->|sent| DS["outbox status=sent"]
    D -->|failed after attempts| DF["outbox status=failed + last_error_code"]
    DS --> M["Admin delivery monitor (system_admin)<br/>masked phone · no payload"]
    DF --> M
    DF -. "delivery failure does not erase inbox item" .-> L
```

### 2.2 Per-user read/dismiss sequence

```mermaid
sequenceDiagram
    autonumber
    participant U as Signed-in user (any role)
    participant P as /notifications page + server action
    participant API as /v1/notifications
    participant SVC as notifications service
    participant DB as notifications_outbox + notification_inbox_states

    U->>P: Open Unread tab / Mark read / Dismiss
    P->>P: requireRole(AUTHENTICATED_ROLES) + local redirect guard
    P->>API: POST /v1/notifications/{id}/read (or /dismiss or /read-all)
    API->>SVC: require_actor resolved user (missing actor 401)
    SVC->>DB: Load row; recipient must equal actor.id (foreign 403, unknown 404)
    alt already acted
        SVC-->>P: Return existing read_at/dismissed_at (idempotent 200)
    else first action
        SVC->>DB: Insert/update state row for (notification_id, user_id)
        SVC-->>P: Updated inbox item
    end
    P->>P: revalidate /notifications · redirect back with notice/error
    P-->>U: Updated list, unread count and nav badge (never alters outbox status)
```

### 2.3 Admin delivery monitor and retry

```mermaid
sequenceDiagram
    autonumber
    participant A as System admin
    participant P as /notifications Delivery monitor
    participant API as /v1/notifications/outbox
    participant SVC as notifications service
    participant DB as notifications_outbox + audit_log

    A->>P: Filter status/template/date (≤3 interactions to locate failed row)
    P->>API: GET /v1/notifications/outbox?status=failed&template=…&date_from=…
    API->>SVC: require_system_admin resolved actor (non-admin 403, no actor 401)
    SVC->>DB: Bounded cursor query; batch-load recipient names
    SVC-->>P: Masked phone, attempts, last_error_code, channel/provider, times; no payload
    A->>P: Retry failed row → confirm dialog
    P->>API: POST /v1/notifications/outbox/{id}/retry
    SVC->>DB: Load row; sent→409 NOT_RETRYABLE, pending→idempotent no-op
    SVC->>DB: failed→pending, attempts=0, clear error/next_attempt, keep dedupe key
    SVC->>DB: Insert audit notification.outbox_retried (metadata only, request_id)
    SVC-->>P: Updated pending row
```

## 3. Implementation summary

### Backend
- `app/db/models/control.py` + `__init__.py` — `NotificationInboxState`
  (`notification_id`, `user_id` unique pair, soft `read_at`/`dismissed_at`).
- `migrations/versions/0039_notification_inbox_states.py` — creates table,
  indexes and cascade FKs; reversible downgrade;
  `architecture/table_ownership.json` updated (48 tables).
- `app/services/notifications.py` —
  `unread_notification_count`, `list_inbox`, `mark_notification_read`,
  `mark_all_notifications_read`, `dismiss_notification`,
  `list_notification_outbox`, `retry_outbox_notification`; batched related
  entity/recipient loading; payload sanitizer; role/ownership link policy;
  human title/summary/current status; outbox masking and retry audit.
- `app/api_schemas/notifications.py` — inbox item/list, unread/read-all,
  outbox item/list schemas.
- `app/api/v1/notifications.py` + router mount — 7 OpenAPI routes;
  `require_actor` for inbox and `require_system_admin` for monitor/retry.
- `architecture/boundaries.json` — allowed service edges
  `notifications → audit/pagination` and backend error baseline entry.
- `docs/openapi.json`, `contracts/openapi/*.yaml`,
  `architecture/api_contract_registry.json` (127 paths / 155 operations / 196
  schemas; 148 implemented operations), route matrix (156 routes), registry
  partition test updated to 155.

### Dashboard
- `domain/access.ts` + `infrastructure/auth.ts` — `AUTHENTICATED_ROLES`,
  `/notifications` nav link and route access; access and guard tests updated.
- `domain/types.ts` — inbox item/list, unread count, outbox item/list types.
- `lib/notifications.ts` + tests — tab/cursor/filter parsing and query
  builders, safe local return paths + notice/error redirects, unread badge
  formatting/accessible labels, error mapping, recipient mask labels.
- `app/(app)/notifications/actions.ts` — server actions repeating role gates
  (all-auth for read/read-all/dismiss; `SYSTEM_ADMIN_ROLES` for retry),
  calling backend actor-scoped API, revalidating `/notifications`.
- `app/(app)/notifications/page.tsx` — inbox tabs/list/actions/pagination and
  system-admin delivery monitor with filters, masked table and retry confirm.
- `components/PendingSubmitButton.tsx` — pending-disabled submit button.
- `components/NavLinks.tsx`, `components/Sidebar.tsx`, `app/(app)/layout.tsx`
  — distinct unread notification badge fetched best-effort for every
  session alongside the existing Inventory pending badge.
- `components/StatusPill.tsx` — sent tone; `app/globals.css` — inbox/monitor
  list, toolbar and responsive table styles.
- `architecture/boundaries.json` — dashboard baseline updated to 127
  exceptions (new page/action infrastructure imports).

### Android
- No Android changes required for MW-16 (dashboard inbox/read state and admin
  monitor; existing Android notification/SMS paths unchanged).

## 4. Traceability and validation evidence

| Spec validation step | Evidence |
|---|---|
| 1. Approver receives routed proposal → unread count, Unread item, link to S6; mark read decrements/persists; mark all/dismiss works | `test_inbox_isolation_mark_read_dismiss_and_links` (unread count, link `/inventory/{id}`, read/read-all/dismiss idempotency, DB state, dismiss leaves outbox row); dashboard badge/helper tests |
| 2. Submitter inbox shows acknowledgement; after decision sees approved/rejected with status/link; cannot see others or mutate others | `test_decision_acknowledgement_current_status_and_reason_visibility` (receipt + rejection reason/current status; override notice); isolation and cross-user 403 in prior test |
| 3. Link to entity user cannot access → removed; no leak via payload/list | Link policy tests: field submitter gets no links/entity ids; website recipient of rejection gets reason stripped and no transaction link/id; role-based gating in service |
| 4. Pagination/cursor >100 accurate unread count; service caller without actor rejected; own rows only | `test_pagination_over_100_and_unread_count_accuracy` (125 rows 3 pages, count 125, isolate other user, invalid filters 422); `test_inbox_isolation_...` workload parity/401 |
| 5. Dedupe: idempotent proposal/decision retry creates no duplicate inbox rows; reminder/escalation dedupe from MW-10 intact | `test_inbox_isolation_...` proposal replay same idempotency key keeps one receipt row; existing `test_mw10_approval_notifications.py` rerun green |
| 6. Admin monitor list/filter status/template/date; masked phone; failed shows attempts/error; retry audited/idempotent; non-admin denied | `test_outbox_monitor_filters_masking_retry_audit_and_role_gates` (all filters, masking/no payload, 403/401 gates, retry transition + audit + idempotency, sent 409, workload actor) |
| 7. T13 simulation: delivery failure → outbox failed but inbox remains; read state independent; no business rollback | `test_t13_delivery_failure_keeps_inbox_item_and_read_state_independent` (failing provider 3 attempts → failed, transaction stays proposed, inbox read works, outbox remains failed) |
| 8. Response omits codes/secrets; XSS-shaped names inert; CSRF/session protection on mark-read; audit checks | `test_inbox_payload_sanitization_excludes_codes_and_secrets` (nested secrets/codes/phone stripped, code template excluded/404, raw XSS string returned as JSON data rendered as React text, legacy row hidden); server actions use requireRole + POST action semantics |
| 9. Accessibility/keyboard: tabs/list operable, unread announced, bell count accessible | Native links/buttons/forms, `PendingSubmitButton` pending disabled, StatusPill icon+text, notice/error live roles, badge `aria-label` (`N unread notifications`), ConfirmActionForm native dialog focus trap/restore |
| 10. Role negative: field/website see own notifications only; no monitor access; nav link/bell appropriate | Access tests for all six roles `/notifications` nav/route; backend 403 monitor/retry for inventory/MDA/field; field/website own inbox 200; system_admin monitor only |

DB-14/DB-29; FR-021a/FR-021b; AUD-07/AUD-10; MP-01/WF-01; DEC-08.

## 5. Verification

- Backend: `backend/tests/test_mw16_notification_inbox.py` — **7 tests**
  covering isolation/links/read/dismiss/read-all/workload parity, decision
  acknowledgements/current status/reason visibility/override notices, payload
  sanitization/code-template/legacy exclusion, >100 pagination and unread
  accuracy, outbox monitor filters/masking/retry audit/role gates, T13
  failure/read-state independence, migration 0039 up/down. Targeted MW-10 +
  MW-13 regressions **21 passed**. Full backend suite: **531 passed** under
  `TZ=UTC` (two pre-existing local-vs-UTC date-window tests require UTC).
- Dashboard: **191 tests passed in 24 files**, `npm run typecheck`,
  `npm run lint`, `npm run build` passed.
- Android: not changed for MW-16.
- Scripts/contracts: script tests **170 passed**; OpenAPI strict (127 paths /
  155 operations / 196 schemas), API contract registry (12 services, 148
  implemented operations, 155 total), service contracts current, contract
  parity, architecture boundaries (126 backend modules / 25 backend baseline
  exceptions / 127 dashboard baseline exceptions, 0 new), PII scan (0
  findings), route authorization matrix (156 routes), table ownership (48
  tables), consumer contracts, doc counts.

## 6. Notes and deferred items

- **T13 push/SMS delivery** remains out of scope: no FCM provider or device
  token model is added. Outbox rows already carry channel/provider/status and
  inbox rows derive from outbox rows, so push delivery can be added without an
  inbox schema rewrite; failures never erase in-app items.
- **Retry policy** reuses the dispatcher’s existing bounded retry/backoff;
  admin retry resets one failed row to pending (attempts 0) with the same
  dedupe key and an audit record. No automatic resend loop is added. Failed
  verification-code rows whose ciphertext was purged will still fail delivery
  if retried; they are surfaced for admin visibility rather than regenerated.
- **Archived rows** are soft-hidden from active/all tabs by default and remain
  queryable with `include_dismissed=true`; no delete endpoint exists.
- **Retention** for inbox state and outbox is documented as 90 days in table
  ownership; a purge job is not added in this slice (same as prior outbox
  retention policy).
- **Browser axe/E2E** were not run in this environment; accessibility uses
  native controls/links/table, status live roles, pending-disabled buttons and
  a native `<dialog>` confirmation for delivery retry.
