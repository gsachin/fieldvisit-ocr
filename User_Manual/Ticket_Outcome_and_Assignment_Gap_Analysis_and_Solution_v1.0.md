# Ticket Outcome Recording and Ticket Assignment — Gap Analysis, Recommended Solution and Change Plan

**As-built gap review, solution proposal and implementation plan**

| Document control | Value |
|---|---|
| Document title | Ticket Outcome Recording and Ticket Assignment — Gap Analysis and Solution Proposal |
| Version | 1.0 |
| Date | 31 December 2026 |
| Status | Proposal for product/engineering decision (not yet implemented) |
| Audience | Product Owner / TPO, engineering (backend, dashboard, Android), QA/UAT, operations and training |
| Scope | Service ticket completion / job outcome on the web dashboard, and ticket assignment / reassignment (engineer handover, routing and ownership) |
| Application baseline | Live as-built application (web dashboard, FastAPI backend, Android field app) |
| References | `docs/audit/dashboard-functional-audit.md` (AUD-06), `docs/sdlc/23-defect-register.md` (#9, #10, #16), `docs/sdlc/pending-functional-tasks.md` (T13), FR-039, FR-047, DB-12, DB-13, DB-21, BR-07, BR-18 |
| Related manual | `User_Manual/Anita_Field_Service_User_Manual_and_SOP_v1.0.docx`, Appendix D |

---

## 1. Executive summary

The User Manual Appendix D records this as-built limitation:

> "Ticket outcome is recorded from the Android app. The web dashboard displays job outcome/completion details but has no UI to set the outcome; no ticket assignment/reassignment endpoint exists."

This sentence describes **two separate gaps**:

1. **Job outcome / visit completion can only be recorded from the Android app.** The backend supports recording outcomes and completing a ticket, and the Android app uses those endpoints, but the web ticket page only *shows* the outcome after the field engineer records it.
2. **Tickets cannot be assigned or reassigned to another engineer.** A ticket is permanently tied to the engineer who created it (`visitor_user_id`) and to the manager derived from that engineer's team at creation time (`manager_user_id`). There is no API, UI, event or notification to hand a ticket to someone else.

**Recommended solution:**

- **A. Web "Visit completion" panel** on `/tickets/[id]` that reuses the existing backend `POST /v1/tickets/{id}/complete` service (same gates: owner verification code, completion evidence, material approvals, replacement photos) and shows a backend-computed completion readiness checklist.
- **B. Explicit assignment/reassignment**: add `Ticket.assigned_user_id` (separate from creator `visitor_user_id` and manager `manager_user_id`), a `POST /v1/tickets/{id}/assign` endpoint with mandatory reason, event, audit and notification, updated view/update scope, a manager-scoped assignee list endpoint, and a web **Assignment** panel on the ticket detail page.

Both changes preserve the existing fixed ticket authorization rules (defect #9 fix: `master_data_admin` has no ticket access, managers are team-scoped, only the assigned manager decides) and reuse the existing notification outbox/in-app inbox.

---

## 2. What the statement means in plain language

- **Ticket outcome**: the result recorded at the end of a visit — `Job completed`, `Parts awaited`, `Under observation` or `Incomplete` — with completion notes, reason, follow-up date, owner verification and completion evidence.
- **Android-only in practice**: the field engineer's Android app has the screen and buttons to record this; the office web dashboard shows the result but has no form to record or change it.
- **No assignment**: there is no "Assigned to" field or button anywhere. The engineer who raised the ticket remains the engineer on the ticket. A manager cannot hand it to another engineer or to another team.

---

## 3. Current state — how tickets work today

### 3.1 Ticket data model (relevant fields)

| Field | Meaning | Where set / used |
|---|---|---|
| `visitor_user_id` | Engineer who **created/raised** the ticket; also the field engineer's ownership key for view/update | Set to creator in `create_ticket` |
| `manager_user_id` | **Approval manager**: manager of the first team the creator belongs to (`_manager_for`, `backend/app/services/tickets.py:76-82`). If the creator is in no team → NULL | Computed once at creation; never updated |
| `status` | Ticket lifecycle: Draft, Submitted, Pending Approval, Approved, In Progress, Awaiting Information, Completed, Rejected, Cancelled | Ticket service |
| `job_outcome` | `complete`, `incomplete`, `under_observation`, `parts_awaited` | `POST /v1/tickets/{id}/complete` |
| `job_outcome_reason`, `follow_up_date` | Reason for a non-complete outcome; follow-up date for `under_observation` | Same |
| `completion_notes` | Completion notes recorded with the outcome | Same |
| `outcome_recorded_at`, `outcome_recorded_by` | When and by whom the outcome was recorded | Same |
| `completed_at` | Set only for `complete` outcome | Same |
| `feedback_rating`, `feedback_text` | Customer feedback | `POST /v1/tickets/{id}/feedback` |

Source: `backend/app/db/models/service.py:92-161`.

### 3.2 Who can see and do what (as built)

| Role | Ticket list / detail scope | Actions |
|---|---|---|
| Field engineer (`field_visitor`) | Tickets where `visitor_user_id = self` (own tickets only) | Create ticket, add material, upload evidence, issue/verify owner code, record outcome/complete, feedback, prepare quotation draft (Android) |
| Reporting manager (`reporting_manager`) | `manager_user_id = self` OR creator is a member of a team they manage (`team_user_ids_for_manager`); decisions allowed only when `manager_user_id = self` (or system admin) | Approve / Return / Reject a pending ticket; update billing mode; service report actions |
| System admin (`system_admin`) | All tickets | Same as reporting manager plus admin access |
| Master data admin | No ticket access (defect #9 fixed) | — |
| Inventory user, accounts, website admin | No ticket access | — |

Source: `backend/app/services/tickets.py:224-263, 459-499`; `backend/app/api/v1/tickets.py:325-341`.

### 3.3 Backend completion endpoint and gates (already implemented)

`POST /v1/tickets/{id}/complete` accepts `outcome`, `completion_notes`, `reason`, `follow_up_date` (`backend/app/api/v1/tickets.py:595-643` → `backend/app/services/tickets.py:968`).

| Rule | Behaviour |
|---|---|
| Status guard | Only an **In Progress** ticket can be completed. A Completed ticket returns unchanged for `complete`; other outcome changes return `JOB_ALREADY_CLOSED`; other statuses return `INVALID_TICKET_TRANSITION`. |
| `complete` gates | Completion notes; at least one completion-evidence photo; verified owner verification code; all material transactions approved or rejected; replacement photo evidence for each replaced part; manager approval. On success: status becomes **Completed**, `job_outcome = complete`, service report record created, PDF generated (best-effort). |
| Non-complete outcomes | `parts_awaited` and `incomplete` require a reason; `under_observation` requires a follow-up date. Ticket stays **In Progress**; outcome fields saved; manager notified if `manager_user_id` is set. |
| Under-observation close | Completing a ticket whose previous outcome was `under_observation` requires a reason explaining why the follow-up is being closed. |
| Authorization | `require_actor` + `_ensure_update` = ticket creator, assigned manager, or system admin. |
| Supporting endpoints | Owner verification: `GET/POST /v1/tickets/{id}/verification`, `POST /v1/tickets/{id}/verify-code`. Evidence upload: `POST /v1/tickets/{id}/attachments` (`kind = completion_evidence`). Feedback: `POST /v1/tickets/{id}/feedback`. |

The backend rule set is complete and tested (`test_completion.py`, `test_completion_gates.py`, `test_close_job_outcomes.py`).

### 3.4 Android app — the only completion UI

- `CompletionScreen.kt` + `CompletionViewModel.kt` are the only screen wired to `GET /verification`, `POST /verification`, `POST /verify-code`, evidence upload and `POST /complete`.
- The engineer chooses the outcome, fills notes/reason/follow-up date, attaches completion photo, issues and verifies the owner code, and records the outcome.
- The Android app also shows approve / return / reject buttons to a signed-in approver on pending tickets (`ServiceScreens.kt:959-988`).

### 3.5 Web dashboard — read-only for outcome and completion

- `/tickets/[id]` (`dashboard/app/(app)/tickets/[id]/page.tsx`) displays **Job outcome** (with follow-up date and reason) only if `ticket.job_outcome` is already set (`page.tsx:284-298`), plus **Completion notes**, materials, evidence, feedback, history and the Service report panel.
- The only ticket actions on the web are in `dashboard/app/(app)/tickets/[id]/actions.ts`:
  - Manager decision: **Approve visit / Return for correction / Reject** (`TicketDecisionForm`, pending approval only).
  - **Update billing mode**.
  - Service report actions: regenerate PDF, upload signed copy, amend.
- There is **no** web form or action to: record an outcome, complete a ticket, upload completion evidence, issue/verify the owner code, add materials or send feedback.
- `outcome_recorded_by` exists in the database but is not returned by `serialize_ticket`, so even "who recorded it" is not displayed on the web.

---

## 4. Gap 1 detail — outcome and completion recorded only from Android

**Fact:** The web dashboard is read-only for the outcome. Even though a reporting manager or system admin passes the backend `_ensure_update` check for an assigned ticket, there is no screen that calls the verification, evidence or completion endpoints.

**Consequences:**

- If the field engineer's phone is unavailable, offline, lost, they are on leave, or data must be corrected, operations cannot close or correct the visit from the web. The office must ask the engineer or call the API by hand.
- Managers cannot see a **completion-readiness checklist** (missing notes, missing evidence, owner code not verified, pending material approvals, missing replacement photos) before deciding what to chase — the DB-21 gap.
- The office cannot correct an outcome (for example mark a wrongly submitted outcome, or close an under-observation follow-up when the engineer is unavailable).
- The web ticket page and the field app can appear inconsistent: the outcome displays only after the engineer submits it from the phone.

**Traceability:** AUD-06 in `docs/audit/dashboard-functional-audit.md`; DB-13 (job status/outcome/reason/follow-up/ageing) and DB-21 (completion readiness); FR-047. Defect #16 (owner-code issue role) and #12/#18-related completion gate items are adjacent.

---

## 5. Gap 2 detail — no assignment or reassignment

### 5.1 How ownership is currently determined

- `visitor_user_id` is the engineer who created the ticket and is the only field-engineer ownership key.
- `manager_user_id` is computed once at creation from the creator's team (`_manager_for`). It is never updated.
- **No `assigned_user_id` / assignee column exists.**
- **No assignment endpoint exists.** `PATCH /v1/tickets/{id}/status` explicitly rejects direct `completed`; there is no assign route or schema.
- **No assignment UI** on web or Android; no `ticket.assigned` event; no audit action; no notification template.

### 5.2 Scope and routing rules (as built)

| Actor | Can view ticket when | Can update / complete when | Can decide when |
|---|---|---|---|
| System admin | Always | Always | Always |
| Reporting manager | `manager_user_id = self` OR creator is in a team they manage | `manager_user_id = self` | `manager_user_id = self` |
| Field engineer | `visitor_user_id = self` | `visitor_user_id = self` | — |
| Other roles | Never (master data admin has no ticket access) | — | — |

If the creator is in no team, `manager_user_id` is NULL. For such a ticket any reporting manager passes the decision role check, **but no reporting manager can view it** (view scope needs `manager_user_id = self` or team membership). Only the **system admin** can see and decide it.

### 5.3 Observed example from the training data

During User Manual screenshot capture:

- Demo tickets were created by `Local Admin` (system admin account), so they were not linked to `Reporting Manager Dev`.
- The reporting manager account saw an **empty Service tickets list** and **"Ticket unavailable"** on ticket details, while the system admin saw every ticket.
- The `Field Operations` team existed with **0 members**; a field engineer not added to a team creates tickets that no reporting manager can see.

### 5.4 Consequences

- Cannot hand a ticket to another engineer (shift change, leave, sickness, wrong engineer, escalation, workload balancing).
- Cannot correct routing when the creator is not in the right team.
- Combined with Gap 1, a ticket whose engineer is unavailable can get stuck for managers — the manager cannot complete it and cannot assign it to someone who can.
- No reason, history or notification for who is responsible (DB-12 requires assign/reassign **with reason, history and notification**).
- Field engineer's **My tickets** on Android is effectively "tickets I created", not "tickets I am responsible for".

**Traceability:** AUD-06; DB-12 (assign/reassign engineer with reason, history, notify), FR-039; T13 (push notification delivery NOT STARTED — in-app notification inbox/outbox already works). Defect #9 (ticket authorization scope) is FIXED — any change must preserve its tests: `test_master_data_admin_cannot_decide_ticket`, `test_only_assigned_manager_can_decide`.

---

## 6. How the two gaps interact

| Scenario | Current behaviour | Impact |
|---|---|---|
| Engineer's phone lost or offline at site end | Only the engineer can complete from Android; web has no completion form | Visit stays In Progress; service report not generated |
| Engineer on leave; follow-up ticket needs closing | Manager cannot complete or reassign | Ticket stuck; manager cannot progress it |
| Field engineer not added to a team | Ticket has `manager_user_id = NULL` | No reporting manager can see it; only system admin |
| Manager wants to hand a ticket to another engineer | No assignee field or endpoint | Impossible without changing the creator in the database |
| Reporting manager wants to see team's work | Only sees tickets of team members | Team membership must be configured correctly in Admin → Users, and reassignment is impossible if it is wrong |

---

## 7. Recommended solution

### 7.1 Design principles

1. **One source of truth for completion rules** — keep all gates in the backend `complete_ticket` service; the web panel only calls the existing endpoint and displays backend-computed readiness.
2. **Separate three facts** — *who raised the ticket* (`visitor_user_id`), *who approves it* (`manager_user_id`), *who is assigned to do it* (`assigned_user_id`).
3. **Preserve the defect #9 authorization fix** — `master_data_admin` has no ticket access; managers stay team-scoped; only the assigned manager decides; system admin retains global access.
4. **Auditable and notifiable** — every assignment/outcome records actor, reason, event and notification.
5. **Android remains the normal field path; web is the office fallback and correction path.**

### 7.2 Solution A — Web "Visit completion" panel on `/tickets/[id]`

**Who can use it:** `reporting_manager` (only the ticket's assigned manager, the same rule as the manager decision) and `system_admin`. Enforced in the page, the Next server action and the backend.

**What the panel shows:**

- A **Completion readiness** checklist computed by the backend from the same logic as `_completion_missing()`:
  - Completion notes present
  - At least one completion-evidence photo attached
  - Owner verification status: Not issued / Pending / Verified / Locked / Expired
  - Material transactions: all approved or rejected (list any still Proposed)
  - Replacement photo evidence present for each replaced part
  - Manager approval complete
- Current ticket status, job outcome (if already recorded), who recorded it and when.

**What the panel lets the manager do (all using existing backend endpoints):**

1. **Attach completion photo** → `POST /v1/tickets/{id}/attachments` with `kind=completion_evidence`.
2. **Issue owner code** → `POST /v1/tickets/{id}/verification`; then **Verify owner code** → `POST /v1/tickets/{id}/verify-code` with the 6-digit code.
3. **Record outcome / complete visit** — choose **Job completed**, **Parts awaited**, **Under observation** or **Incomplete**; fill **Completion notes**, **Reason** and **Follow-up date** as applicable; submit → `POST /v1/tickets/{id}/complete`.
4. On **Job completed** the backend still blocks completion if any gate is missing, returning the same messages as Android. On keep-open outcomes the ticket stays In Progress and the manager is notified as before.

**Backend additions (small):**

- Add `completion_readiness` to the ticket detail response (computed by `_completion_missing`, e.g. `{missing: [...], messages: {...}}`), so the UI cannot drift from the server gate.
- Return `outcome_recorded_by_name` (and optionally `assigned_user_name`) in `serialize_ticket` for transparency.
- Add `source` (`web` / `android`) to the outcome/completion ticket event payload and audit record.

**Why:** managers and operations can close, correct and chase visits; the office no longer depends on the engineer's phone; readiness answers "what is still missing?" (DB-21). No new business rules are introduced.

### 7.3 Solution B — Explicit assignment and reassignment

**Data model:**

- Add **`Ticket.assigned_user_id`** — nullable UUID FK to `users.id` (`ON DELETE SET NULL`), indexed. It means "the engineer expected to do the visit".
- Keep `visitor_user_id` as the immutable creator (raised by) and `manager_user_id` as the approving manager.
- Migration backfills existing tickets: `assigned_user_id = visitor_user_id`.
- `create_ticket` sets `assigned_user_id = creator` (self-assigned by default).

**New API:** `POST /v1/tickets/{id}/assign` (or `PATCH /assignment`) with body:

| Field | Rule |
|---|---|
| `assigned_user_id` | Required UUID of an active user with the `field_visitor` role |
| `reason` | Required non-blank text (recommended 5–500 characters) — gives the DB-12 reason/history |

**Authorization and rules:**

- `system_admin`: can assign any non-terminal ticket to any active `field_visitor`.
- `reporting_manager`: can assign only tickets they can already view/decide (assigned manager or team-managed); target engineer must be an active `field_visitor` in a team they manage.
- Terminal tickets (Completed, Rejected, Cancelled) → 409 `TICKET_CLOSED`.
- Assigning to the same engineer → 409 no-op error.
- On assignment: set `assigned_user_id`; **derive `manager_user_id` from the new assignee's team** when the assignee belongs to a team with a manager; otherwise keep the existing manager so the ticket is never orphaned.
- Write a `ticket.assigned` ticket event with `from_user_id`, `to_user_id`, `reason`; write an audit record (`ticket.assigned`, before/after); enqueue a `ticket_assigned` notification to the new assignee (in-app/outbox works now; push delivery is T13).
- Idempotency-Key required on the POST, like other ticket mutations.

**Scope changes** (`ensure_can_view`, `ensure_can_update`, `list_tickets`):

- Field engineer: access tickets where `assigned_user_id = self` (fallback to `visitor_user_id` only for legacy NULL rows).
- Reporting manager: `manager_user_id = self` **or** the visitor/assignee is in a team they manage.
- System admin: all tickets.
- After reassignment, the **new engineer** sees the ticket in Android **My tickets** (same `/v1/tickets` list call); the **old engineer** loses access (access follows assignment; history keeps who originally raised it).

**Assignee list for managers:** add a small scoped endpoint `GET /v1/tickets/assignable-engineers` returning only `{id, name, team_name}` for active `field_visitor` users — system admin sees all; reporting manager sees members of teams they manage. Reason: `GET /v1/users` is system-admin-only and returns admin/PII fields (`backend/app/api/v1/iam.py:26-33`), so it cannot be reused by managers.

**Web dashboard changes:**

- **Assignment panel** on `/tickets/[id]`: current assigned engineer and manager, dropdown of assignable engineers, mandatory **Reason** field, button **Assign ticket / Reassign engineer**. Visible to `TICKET_APPROVER_ROLES`; server action repeats the role gate.
- Add **Assigned to** column on `/tickets` list.
- Add `ticket.assigned` to the dashboard event label map (`EVENT_LABELS`) so history reads "Ticket assigned".
- Server action calls `POST /v1/tickets/{id}/assign` with `crypto.randomUUID()` as `Idempotency-Key` (same pattern as `decideTicketAction`).

**Android changes (minimal):**

- Add `assignedUserId` / `assignedUserName` to the ticket model and display "Assigned to" on the ticket detail/list (check Kotlin serialization unknown-key config; the backend list change makes assigned tickets appear automatically).
- Event label map: add `ticket.assigned`.

**Why:** gives explicit ownership, handover, absence cover and correct routing, with reason/history/notification as DB-12 requires, without corrupting creator or manager history.

### 7.4 Why this is the best fit

- **Reuses the vetted completion engine** — no duplicate validation; all gates (owner code, evidence, material approvals, replacement photos) remain enforced regardless of channel.
- **Clean data model** — creator, approver and assignee are three separate facts; no mutation of `visitor_user_id`.
- **Fixes orphan routing** at the same time: assignment derives the manager from the assignee's team.
- **Preserves the fixed authorization rules** (defect #9) and keeps the manager/team scope model intact.
- **Uses existing plumbing** — ticket events, audit log, notification outbox/in-app inbox, idempotency, role gates.
- **Backward compatible** — migration backfills assignee; existing field tickets continue to work.

### 7.5 Alternatives considered and rejected

| Alternative | Why rejected |
|---|---|
| Let web managers overwrite `visitor_user_id` to reassign | Destroys who raised the ticket, breaks audit/history and existing scope/decision tests built around creator ownership |
| Duplicate completion validation in the dashboard | Rules drift between web and Android; gates must stay server-side |
| Make the web the only completion path | Field engineers work on-site; Android completion is the intended primary flow |
| Give managers access to `/v1/users` for the assign dropdown | Endpoint is system-admin-only and exposes phone/PII; use a minimal scoped assignee endpoint |
| Add assignment without changing list/view scope | New assignee would not see the ticket; the feature would be cosmetic |
| Add a separate "assignment" role or reassign whole teams | Over-engineered; reporting manager + system admin already govern ticket decisions |

---

## 8. Concrete change plan

### 8.1 Backend and database

| # | Change | Files / areas | Reason |
|---|---|---|---|
| B1 | Migration: add `tickets.assigned_user_id` FK + index; backfill `= visitor_user_id` | new Alembic migration; `backend/app/db/models/service.py` | Explicit ownership with backward compatibility |
| B2 | Add assignment service `assign_ticket()` — guards, manager re-derivation, `ticket.assigned` event, audit, notification | `backend/app/services/tickets.py` | Single business-rules location |
| B3 | `create_ticket` sets `assigned_user_id = actor.id`; `ensure_can_view`, `ensure_can_update`, `list_tickets` include assignee; manager team scope covers assignee | `backend/app/services/tickets.py` | New engineer sees the ticket; old engineer loses it |
| B4 | Add `TicketAssignRequest`; `POST /v1/tickets/{id}/assign`; `GET /v1/tickets/assignable-engineers`; extend `TicketOut` with `assigned_user_id`, `assigned_user_name`, `outcome_recorded_by_name`, `completion_readiness` | `backend/app/api/v1/tickets.py`, `backend/app/api_schemas/tickets.py` | API contract for assignment and readiness |
| B5 | Add `ticket_assigned` notification template | `backend/app/integrations/notifications/templates.py` | Assignee is informed (in-app/outbox; push is T13) |
| B6 | Add `source` (`web`/`android`) to completion event/audit payload | `backend/app/services/tickets.py` | Channel auditability |
| B7 | Add `GET /v1/tickets/{id}` readiness computed with `_completion_missing` | `backend/app/services/tickets.py` | UI and gate stay in sync (DB-21) |
| B8 | No change to completion gates; confirm owner-code issue policy (defect #16 / BR-07) when exposing manager issue on web | `backend/app/api/v1/tickets.py` | Web managers need issue/verify; align with BR-07 role rules |

### 8.2 Dashboard (Next.js)

| # | Change | Files / areas | Reason |
|---|---|---|---|
| D1 | **Visit completion** panel: readiness checklist, evidence upload, owner-code issue + verify, outcome form, complete action | `dashboard/app/(app)/tickets/[id]/page.tsx`, new form component, `actions.ts` | Closes DB-13 / DB-21 / AUD-06 UI |
| D2 | **Assignment** panel: engineer dropdown (scoped), reason field, assign/reassign action | `dashboard/app/(app)/tickets/[id]/page.tsx`, new component, `actions.ts` | Closes DB-12 / FR-039 UI |
| D3 | Add `ticket.assigned` to `EVENT_LABELS`; add "Assigned to" column on `/tickets` | `page.tsx`, `tickets/page.tsx` | History and list visibility |
| D4 | Extend `Ticket` type with assigned fields, readiness and recorded-by; validate forms with zod; repeat `requireRole(TICKET_APPROVER_ROLES)` in every action; pass `crypto.randomUUID()` idempotency keys | `dashboard/domain/types.ts`, `domain/schemas.ts`, `actions.ts` | Type-safety, defense in depth, idempotency |
| D5 | Keep `master_data_admin` excluded from ticket pages and actions | unchanged role constants | Preserve defect #9 fix |

### 8.3 Android

| # | Change | Reason |
|---|---|---|
| A1 | Add `assignedUserId` / `assignedUserName` to ticket model and show "Assigned to" on detail/list | Visibility of assignment; check serializer ignore-unknown-keys setting |
| A2 | Add `ticket.assigned` event label | History readable |
| A3 | No change to completion flow (still primary field path) | Field UX unchanged |

### 8.4 Tests, contracts and documentation

| # | Change | Reason |
|---|---|---|
| T1 | Backend tests: assign permissions (admin/manager/other role/target validation), terminal ticket block, reason required, manager re-derivation, no-op, event+audit+notification, list/view scope for assignee after reassignment; readiness matches `_completion_missing`; completion via manager actor | Prove rules and prevent regression |
| T2 | Keep/extend defect #9 tests (`test_master_data_admin_cannot_decide_ticket`, `test_only_assigned_manager_can_decide`) | Protect fixed authorization |
| T3 | Dashboard action tests (role gate, validation, redirect errors) and component tests | UI regression |
| T4 | Android model/unit test updates | Serialization compatibility |
| T5 | Update `docs/openapi.json`, `contracts/openapi/` ticket fragment, `architecture/api_contract_registry.json`; run `check_openapi_contract.py --strict`, `check_api_contract_registry.py`, `check_architecture_boundaries.py --strict-modules`, `check_pii.py --all`, `generate_service_openapi.py --check` | Repo contract/architecture gates |
| T6 | Update audit traceability (`AUD-06` status), `docs/sdlc/pending-functional-tasks.md` / defect register mapping (DB-12, DB-13, DB-21, FR-039, FR-047), and `User_Manual` Appendix D + Chapter 16/22 screenshots after delivery | Keep docs truthful |
| T7 | PII check for assignable-engineers endpoint (no phone/email returned) | No new PII exposure |

---

## 9. Suggested delivery phases

| Phase | Scope | Outcome |
|---|---|---|
| **Phase 1** | Solution A: backend readiness + `outcome_recorded_by_name` + web Visit completion panel (evidence, owner code, outcome, complete) + tests | Managers/operations can complete, correct and chase visits from the web; closes DB-13/DB-21/AUD-06 UI gap |
| **Phase 2** | Solution B: `assigned_user_id` migration + assign API + scope updates + assignee list + web Assignment panel + notifications/audit/events + Android display + tests | Tickets can be handed over; orphan routing fixed; closes DB-12/FR-039 |
| **Phase 3** | Polish: assign from ticket list/queue, push notifications (T13), mobile assign action for managers, align defect #16 owner-code issuance policy, refresh manual screenshots | Full operational maturity |

---

## 10. Decisions required before coding

| # | Decision | Recommended answer |
|---|---|---|
| 1 | After reassignment, should the previous engineer keep read-only access to the ticket? | No — access follows the assignee; creator stays in history; manager/admin retain access |
| 2 | Can a reporting manager assign to any field engineer, or only to engineers in teams they manage? | Only engineers in teams they manage; system admin can assign to any active field engineer |
| 3 | When a manager records an outcome from the web, is an extra note mandatory? | Completion notes / reason rules stay as backend requires; optional office note recorded in the event |
| 4 | Should a reporting manager be able to issue the owner verification code from the web? | Yes — matches BR-07 manager/service-desk role; do this together with defect #16 alignment for the Android issue path |
| 5 | Should assignment be allowed while the ticket is Pending Approval? | Yes — assignment helps route approval; only block Completed/Rejected/Cancelled |
| 6 | What happens to `manager_user_id` when the new assignee has no team? | Keep the existing manager; never orphan a ticket |

---

## 11. Traceability and references

| Item | Where |
|---|---|
| Gap statement | `User_Manual/Anita_Field_Service_User_Manual_and_SOP_v1.0.md` — Appendix D |
| Audit finding | `docs/audit/dashboard-functional-audit.md` — AUD-06 (assignment, outcome/completion UI, readiness) |
| Defect register | `docs/sdlc/23-defect-register.md` — #9 ticket authorization **FIXED**; #10 evidence after terminal **FIXED**; #16 verification issue/reissue role **OPEN** |
| Backlog / tasks | `docs/sdlc/pending-functional-tasks.md` — T13 push/in-app notification delivery NOT STARTED; T7 admin users/teams DONE |
| Requirements | DB-12 (assign/reassign with reason, history, notify), DB-13 (job status/outcome/reason/follow-up/ageing), DB-21 (completion readiness), FR-039, FR-047 |
| Backend code | `backend/app/db/models/service.py:92-161`; `backend/app/services/tickets.py:76-82, 224-263, 459-499, 730-1160`; `backend/app/api/v1/tickets.py:325-341, 595-643` |
| Dashboard code | `dashboard/app/(app)/tickets/[id]/page.tsx`, `actions.ts`, `components/TicketDecisionForm.tsx`; `dashboard/app/(app)/tickets/page.tsx` |
| Android code | `android/app/src/main/java/com/anitamedical/fieldvisit/ui/completion/CompletionScreen.kt`, `CompletionViewModel.kt`, `ui/service/ServiceScreens.kt` |

---

## 12. Acceptance criteria for the recommended solution

**Web completion panel**

- A reporting manager (assigned manager) or system admin opens an In Progress ticket and sees the completion readiness checklist with accurate missing items.
- They can attach a completion photo, issue and verify the owner code, choose an outcome, and submit; the ticket outcome, status, history and service report match the backend rules exactly.
- Submitting **Job completed** while any gate is missing is blocked with the same messages as Android.
- Submitting **Parts awaited**, **Under observation** (with follow-up date) or **Incomplete** keeps the ticket In Progress and records the outcome/reason.
- `master_data_admin`, inventory, accounts and website roles still cannot open tickets.
- Outcome history/audit shows who recorded it, when, and via which channel.

**Assignment**

- Reporting manager (assigned manager) or system admin can assign an active field engineer with a mandatory reason; the ticket detail and list show the assigned engineer.
- The assignee sees the ticket in Android **My tickets** and can work/complete it; the previous assignee no longer sees it.
- Assigning to an engineer in another team sets the approving manager from that engineer's team; a ticket never becomes orphaned.
- Completed/Rejected/Cancelled tickets cannot be reassigned; same-engineer assignment is rejected; missing reason is rejected.
- `ticket.assigned` appears in ticket history and audit; the new assignee receives an in-app notification.
- Existing ticket authorization and decision tests remain green.

*End of document.*
