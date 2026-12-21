# MW-10 — Approval Notification Routing and Server-Count Pending Badge

**Type:** Implementation record + updated approval-notification workflow · **Date:** 2026-12-20 · **Issue:** MW-10 (Gate 3)  
**Decisions:** DEC-08 (recipient routing, fallback, badge, SLA), DEC-09 (second-person decisions)  
**Depends on:** [MW-01.3 read model/navigation](mw-01-3-read-model-navigation.md) (pending-summary slice), [MW-07 negative-stock override](mw-07-negative-stock-override.md), [MW-13 security](mw-13-ux-revalidation.md) (resolved actor)  
**Specs:** [MW-10 issue](../../build-brds/delta/materials-inventory-workflow/MW-10_approval_notifications_dashboard_signal_v1.0.md) · [Master spec](../../build-brds/delta/01_Materials_Inventory_Workflow_PO_UX_Rectification_v1.0.md) (J3, J6, S4, DEC-08) · [Functional workflow guide](../../build-brds/delta/materials-inventory-workflow/mw-functional-wf.md)  
**Tests:** `backend/tests/test_mw10_approval_notifications.py`, `dashboard/lib/inventory-stock.test.ts`, `android/app/src/test/java/com/anitamedical/fieldvisit/data/ServiceContractTest.kt`

---

## 1. Resolved rules and behaviour

| Area | Rule | Result / error |
|---|---|---|
| **Outbox recipient model** | Migration `0036` extends `notifications_outbox`: `phone` becomes nullable for legacy phone-only rows; adds `event`, `recipient_user_id` (FK users, `SET NULL`), `recipient_phone`, and unique `dedupe_key`; indexes on event/recipient. `inventory_transactions` adds `override_required` and `no_approver_available` booleans (default false). Existing rows remain legacy phone-only and dispatchable. | Schema `0036` |
| **Proposal routing** | On proposed ticket material or adjustment creation, active users with a decision role in `INVENTORY_ROLES` (`inventory_user`, `master_data_admin`, `system_admin`) are recipients, **excluding the submitter**. If the movement would require negative-stock override at submission (`on_hand + signed movement < 0`), only active `OVERRIDE_ROLES` (`inventory_user`, `system_admin`) excluding the submitter are targeted. If the recipient set is empty, fall back to active `system_admin` users excluding the submitter. | Per-recipient outbox rows |
| **No other approver** | If the submitter is the only eligible active approver/admin, no `material_pending_approval` row is created; `inventory_transactions.no_approver_available=true` and audit `inventory.pending_no_approver` records the notice. Dashboard displays “No other approver available — assign another inventory approver.” | `no_approver_available` + audit |
| **Submitter receipt** | The submitter never receives `material_pending_approval`. They receive a `material_proposal_submitted` receipt notification (`recipient_user_id=submitter`) and dashboard/Android UI confirmation (“Material proposal submitted for approval”). | Receipt row + UI |
| **Copy** | Approver copy: “material {code} ({qty} {unit}) {ticket/location context} needs approval.” Reminder/escalation templates: `material_approval_reminder` / `material_approval_escalation`; submitter receipt: `material_proposal_submitted`. Templates are rendered through the reviewed registry. | `MESSAGE_TEMPLATES` |
| **Dedupe / idempotency** | Every routed row has `dedupe_key = event:transaction_id:recipient_user_id` (unique) and `event`. Proposal/decision idempotent retries do not create duplicate rows; repeated reminder/escalation job runs do not duplicate rows. | Unique `dedupe_key` |
| **Pending summary / badge** | `GET /v1/inventory/pending-summary` (resolved-actor `INVENTORY_ROLES`) returns `pending_count`, `oldest_age_minutes`, `override_pending_count`, `no_approver_pending_count`, all SQL-counted (not capped by list limits). Sidebar **Inventory** badge shows the exact count (the earlier `99+` cap was replaced) for inventory roles only; `/inventory` header/pending table shows count/age plus override/no-approver notices and paginates through all pending rows. | Exact counts >100 |
| **Reminder / escalation SLA** | New `process_inventory_approval_reminders` service + CLI `python -m app.cli inventory-approval-reminders [--now ISO]`: still-proposed movements get one reminder per eligible recipient after **4 business hours** and escalation to active `system_admin` users (excluding submitter) after **24 business hours**. Business hours default Mon–Fri 09:00–18:00 in `ORG_TIMEZONE` (default `Asia/Kolkata`), configurable via `INVENTORY_BUSINESS_DAY_START/END/DAYS`, `INVENTORY_APPROVAL_REMINDER_HOURS`, `INVENTORY_APPROVAL_ESCALATION_HOURS`. Weekends/non-business time do not count. | Job idempotent |
| **Decision notifications** | On approve/reject, submitter gets one `material_approved`/`material_rejected` row with `recipient_user_id`, phone, dedupe key and transaction link fields; rejection includes reason. Override approvals copy `material_negative_override` to active `OVERRIDE_ROLES`/system admins excluding actor and submitter (MW-07 policy), with recipient/dedupe fields. Pending approval/reminder/escalation rows for the decided movement are marked `failed` with `TRANSACTION_DECIDED`; dispatcher also defensively skips gated rows whose transaction is not proposed (`TRANSACTION_NOT_PENDING`) so approvers get no post-decision spam. | Decision rows + cancellation |
| **Channel / phone fallback** | Dashboard badge and `/inventory` pending table are canonical and independent of phone delivery. If a recipient has no phone, the proposal still succeeds and the outbox records a `failed` row (`NO_RECIPIENT_PHONE`) plus audit `inventory.notification_skipped_no_phone`; dispatcher never calls the provider with a missing number. T13 push/SMS delivery remains out of scope. | Failed row + audit |
| **Roles / security** | Pending summary and routing use MW-13 resolved actors; field/website roles get `403`; workload caller without actor gets `401 ACTOR_REQUIRED`. Submitter is excluded from approval requests even when they hold an approver role; `master_data_admin` receives normal approval notices but is excluded from override-required requests. | `403` / `401` |
| **Dashboard S4** | `/inventory` header link, pending panel aside (override/no-approver counts), no-approver warning banner, row hints “Override required to approve” / “No other approver available — assign another inventory approver”, and detail-page no-approver banner. Nav badge shows exact count and stays hidden for non-inventory roles. | UI |
| **Android receipt** | Material screen shows a submission receipt after saving (“Material proposal submitted for approval”, material/qty/unit, status Proposed, reference, stock-changes-after-approval note, Back to ticket) instead of silently popping back. Wire model includes additive `override_required` / `no_approver_available`. | UI |

## 2. Updated workflow diagrams

### 2.1 Proposal recipient routing (DEC-08)

```mermaid
flowchart TD
    A["Ticket material or adjustment proposed<br/>(resolved actor)"] --> B["Compute projected = on_hand + signed movement"]
    B --> C{"projected < 0?"}
    C -->|Yes| D["override_required = true<br/>eligible roles = OVERRIDE_ROLES<br/>(inventory_user, system_admin)"]
    C -->|No| E["override_required = false<br/>eligible roles = INVENTORY_ROLES<br/>(inventory_user, master_data_admin, system_admin)"]
    D --> F["Active users in eligible roles<br/>excluding submitter"]
    E --> F
    F --> G{"Recipients found?"}
    G -->|Yes| H["Enqueue material_pending_approval per recipient<br/>dedupe_key=event:txn:user"]
    G -->|No| I["Fallback: active system_admin<br/>excluding submitter"]
    I --> J{"Fallback recipients?"}
    J -->|Yes| H
    J -->|No| K["no_approver_available = true<br/>audit inventory.pending_no_approver<br/>UI notice: assign another approver"]
    H --> L["Enqueue material_proposal_submitted receipt to submitter<br/>(never material_pending_approval to submitter)"]
    K --> L
    H --> M["Pending summary counts (SQL)<br/>pending / override / no_approver"]
    K --> M
    L --> N["Android/Dashboard submitter receipt"]
    M --> O["Sidebar exact badge + /inventory header & table"]
```

### 2.2 Reminder/escalation lifecycle, decision cleanup and dispatch guard

```mermaid
sequenceDiagram
    autonumber
    participant J as inventory-approval-reminders job
    participant DB as Database
    participant A as Approver (INVENTORY_ROLES)
    participant S as Decision service
    participant D as dispatch-notifications
    participant P as Provider (log/SMS)

    J->>DB: Load proposed transactions
    J->>J: Business hours elapsed in ORG_TIMEZONE<br/>(Mon–Fri 09:00–18:00 default)
    alt >= 4 business hours
        J->>DB: Enqueue material_approval_reminder per eligible recipient<br/>(dedupe event:txn:user; repeat run no-op)
    end
    alt >= 24 business hours
        J->>DB: Enqueue material_approval_escalation to active system_admin<br/>(excluding submitter; dedupe)
    end
    A->>S: Decide approve/reject
    S->>DB: Update transaction status; cancel pending gated rows<br/>(FAILED TRANSACTION_DECIDED)
    S->>DB: Enqueue material_approved/rejected to submitter<br/>+ override notice if override used
    D->>DB: Claim pending outbox rows
    alt event in approval gate set
        D->>DB: Check target transaction is still proposed
        alt not proposed/missing
            D->>DB: Mark FAILED TRANSACTION_NOT_PENDING (no send)
        else still proposed
            D->>P: Send to phone/recipient_phone
        end
    else recipient phone missing
        D->>DB: Mark FAILED NO_RECIPIENT_PHONE (no send)
    else normal/code/decision row
        D->>P: Send (code rows decrypt/purge)
    end
```

## 3. Implementation summary

### Backend
- `app/db/models/control.py` — `NotificationOutbox` recipient columns
  (`event`, `recipient_user_id`, `recipient_phone`, unique `dedupe_key`,
  nullable `phone`).
- `app/db/models/inventory.py` — `InventoryTransaction.override_required`,
  `no_approver_available`.
- `migrations/versions/0036_notification_recipients.py` — batch alter
  outbox/transaction tables, backfill-safe downgrade.
- `app/integrations/notifications/templates.py` — updated
  `material_pending_approval` copy + new `material_proposal_submitted`,
  `material_approval_reminder`, `material_approval_escalation` templates.
- `app/services/notifications.py` — recipient/dedupe/event enqueue,
  phone-less dispatch guard, approval-gate stale-row skip.
- `app/services/inventory.py` — recipient role selection + fallback,
  per-recipient dedupe/phone audit helper, proposal notification routing for
  ticket materials and adjustments, submitter receipt, decision/override
  notifications with recipient fields, pending-row cancellation, pending
  summary counts, business-hours SLA helper and
  `process_inventory_approval_reminders`.
- `app/api_schemas/inventory.py` — additive `PendingSummaryOut` counts and
  `MaterialTxnOut` flags; `app/config.py`, `backend/.env.example` — business
  hours/SLA settings.
- `app/cli.py` — `inventory-approval-reminders [--now]` job command.
- `docs/openapi.json`, `contracts/openapi/*.yaml`,
  `architecture/api_contract_registry.json` (115 paths / 143 operations / 181
  schemas; 136 implemented operations), route matrix pending-summary scope.

### Dashboard
- `domain/types.ts` — `PendingSummary` override/no-approver counts;
  `MaterialTransaction` routing flags.
- `lib/inventory-stock.ts` + tests — exact pending badge count (replaces 99+
  cap) and no-approver notice text helper.
- `app/(app)/inventory/page.tsx` — override/no-approver counts in pending
  panel aside, no-approver warning banner, row-level override/no-approver
  hints; existing cursor pagination/count remain server-counted.
- `app/(app)/inventory/[id]/page.tsx` — proposed no-approver warning banner.
- Sidebar badge already role-filtered to `INVENTORY_ROLES` and reads the
  SQL-counted pending summary.

### Android
- `MaterialScreen.kt` — explicit submission receipt screen after saving with
  material/qty/unit/status/reference and stock-changes-after-approval note;
  button label “Submit for approval”.
- `ServiceModels.kt` + contract test — additive `override_required` /
  `no_approver_available` fields on `MaterialTxnOut`.

## 4. Traceability and validation evidence

| Spec validation step | Evidence |
|---|---|
| 1. Field proposal routes to active `INVENTORY_ROLES` excluding submitter; submitter receipt; no approver template to submitter | `test_normal_proposal_routes_to_inventory_roles_and_receipt_to_submitter`; Android receipt UI |
| 2. Submitter only active admin → no approver row; `inventory.pending_no_approver` audit; UI notice | `test_no_other_approver_sets_flag_audits_and_surfaces_in_summary`; dashboard row/banner/detail notice |
| 3. Override-required routes only `OVERRIDE_ROLES` excluding submitter; MDA excluded from override but receives normal | `test_override_required_routes_only_to_override_roles_and_normal_to_inventory` |
| 4. Nav badge exact count; `/inventory` header/table agree; decision decrements; hidden for field/website | Backend `pending_summary` tests (including count after decision in existing MW-01.3 tests), dashboard exact-badge helper test + role-filtered nav; row hints |
| 5. >100 pending accurate and paginated | Existing `test_pending_summary_returns_true_count_above_100` (exact count now displayed by badge) |
| 6. Reminder 4 business hours / escalation 24 business hours / dedupe / skip after decision | `test_reminder_escalation_business_hours_dedupe_and_decision_cancellation`; business-hours calendar unit assertions |
| 7. Decision approve/reject submitter notice; override notice recipients; no duplicate on idempotent retry | `test_decision_notifications_recipient_fields_dedupe_and_idempotent_retry`; `test_override_approval_notice_fields_and_recipients`; existing MW-07/MW-17 tests |
| 8. Phone-less recipient appears in dashboard count; outbox skips phone with failed status/audit; proposal succeeds | `test_phoneless_recipient_skips_phone_channel_with_failed_row_and_audit` |
| 9. Outbox failure/status visible; dashboard works without T13 | Failed rows `NO_RECIPIENT_PHONE` / `TRANSACTION_NOT_PENDING` / `TRANSACTION_DECIDED`; pending summary/badge independent; existing CLI dispatch; T13 not required |
| 10. Role negative: field/website 403; MDA/inventory 200; workload no actor 401 | `test_override_required_routes_only_to_override_roles_and_normal_to_inventory`; existing MW-01.3 role test |
| 11. Dedupe: idempotent proposal/decision retries and reminder rerun create no duplicate rows | Proposal replay test, decision retry test, reminder rerun assertions; unique `dedupe_key` |

DB-14, DB-29; FR-021a/021b; AUD-07/AUD-10; T13 NOT STARTED; WF-01/WF-08; DEC-08, DEC-09.

## 5. Verification

- Backend: `backend/tests/test_mw10_approval_notifications.py` — **8 tests**
  covering normal routing/receipt/idempotent retry, admin-only no approver
  fallback/audit/summary, override-required routing vs normal routing + role
  gates, business-hours reminder/escalation/dedupe/cancellation/dispatcher
  stale gate, decision and rejection notification fields/idempotent retry,
  override notice recipient fields, phone-less failed row/audit/dispatch
  safety, business-hours calendar and migration 0036 upgrade/downgrade.
  Full backend suite: **507 passed** under `TZ=UTC` (two pre-existing
  date-window tests fail only when local date differs from backend UTC date).
- Dashboard: **168 tests passed in 21 files**, `npm run typecheck`,
  `npm run lint`, `npm run build` passed.
- Android: `./gradlew :app:testDebugUnitTest` — **BUILD SUCCESSFUL**.
- Scripts/contracts: script tests **170 passed**; OpenAPI strict (115 paths /
  143 operations / 181 schemas), API contract registry (12 services, 136
  implemented operations), service contracts current, contract parity,
  architecture boundaries, PII scan, route authorization matrix (144 routes),
  table ownership (46 tables), consumer contracts, doc counts.

## 6. Notes and deferred items

- **In-app inbox/read state/delivery monitor** remain deferred to **MW-16**
  (per spec); this issue delivers recipient routing, per-user outbox mapping,
  dedupe, decision notifications, exact pending badge/header counts and SLA
  reminder/escalation job.
- **Push/SMS delivery (T13)**: phone outbox rows are queued and the existing
  `dispatch-notifications` CLI / fake log provider can render them; production
  SMS vendor registration remains T13/PD-11. The dashboard badge and pending
  table remain canonical without phone delivery.
- **Business hours defaults**: Mon–Fri 09:00–18:00 in `ORG_TIMEZONE`
  (`Asia/Kolkata`), configurable via env (`INVENTORY_BUSINESS_DAY_START`,
  `INVENTORY_BUSINESS_DAY_END`, `INVENTORY_BUSINESS_DAYS`,
  `INVENTORY_APPROVAL_REMINDER_HOURS`, `INVENTORY_APPROVAL_ESCALATION_HOURS`).
  No external scheduler is added; run `python -m app.cli
  inventory-approval-reminders` on the operations schedule (idempotent).
- **Legacy outbox rows** created before 0036 have `event`/`dedupe_key` null,
  retain phone, and dispatch as before; they are not retroactively routed.
- **No-approver flag / override flag** are computed at submission time and
  exposed on transaction API responses; decision-time projection checks
  (MW-07) remain authoritative if stock changes between proposal and review.
