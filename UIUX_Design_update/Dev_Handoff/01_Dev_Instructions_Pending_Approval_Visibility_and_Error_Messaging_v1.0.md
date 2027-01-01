# Development instructions — pending-approval visibility & error messaging

**Document:** `01_Dev_Instructions_Pending_Approval_Visibility_and_Error_Messaging_v1.0.md`  
**Version:** 1.0 · **Date:** 2027-01-01  
**From:** UX design (reviewer feedback on Flow 09 Android + web flows)  
**To:** Development team — Dashboard (Next.js), Android, Backend/API, QA  
**Status:** **UX decisions are final.** This document states *what the user experience must do*. The development team owns technical design, API contract shape, sequencing, estimates and the development plan.

### Related files

| What | Where |
|---|---|
| Clickable mockups (visual source of truth, SAMPLE DATA only) | `UIUX_Design_update/previews/mockups/index.html` |
| Flow 09 Android — steps 6, 7, 9, 10, 11, 12, 13 | `previews/mockups/flow-09-android-field-app/index.html` |
| Web flows — pending cards & failure messages | Flows 02, 04, 05, 06, 07 (`previews/mockups/flow-0*/index.html`) |
| Plan register item (tracking) | `UX_Master_Plan_Flowwise_LLM_v2.1.md` — **A24** |
| Reviewer feedback logs | `previews/mockups/flow-0*/feedback.md` |
| Project rules / existing behaviour | `CLAUDE.md` |

**Mockup rule:** the mockups are design artefacts. Nothing in this instruction authorises changing business rules, permissions, validations, statuses, pricing, stock logic or approval sequences. Only presentation and read-only status information are in scope, plus whatever API fields the development team agrees are needed to supply that information.

---

## 1. Scope

### In scope

1. **Pending-approval visibility (web + Android):** after a user submits anything for approval — and while it is pending — the UI must clearly answer:
   - **Where is it?** — current stage/step, e.g. `Step 1 of 1 · Approval decision`, `Step 2 of 6 · Manager approval`.
   - **Who has it now?** — the named approver and role when the system knows one; otherwise the role queue.
   - **How long?** — submitted date/time and waiting duration.
   - **What happens next?** — what approval does, and what return/rejection means.
   - **What can I do now?** — who to contact if urgent and which reference to share (ticket, movement, request/PO code).
2. **No-approver-available state:** where a second/eligible approver does not exist (self-approval rules), the user must see why it is blocked and who to contact (system admin).
3. **Plain-language error messaging (web + Android):** every error must state **what happened → why → what to do next**, keep the user’s input/draft, and offer Retry where retrying is safe.

### Out of scope (do not change here)

- Bulk queue decisions **A20–A23** (separate approval and plan).
- Android bottom navigation **A16** (concept only, not approved), Android sorting **A17** (deferred), new Android dependencies **A19** (not approved).
- Backend search/sort gaps **A1–A3**, **A14** sorting, read-only config **T14**.
- Any change to approval chains, role checks, stock rules, pricing, service-report rules, OCR, offline/Room/SyncWorker logic, OIDC, or audit semantics.
- New routes, renamed statuses, new workflow states or new validation rules.

---

## 2. Final UX decisions (non-negotiable)

These are the rules stakeholders should see. If a technical constraint appears to conflict, raise it — do not silently drop the rule.

| ID | Decision | Why it must not be compromised |
|---|---|---|
| **UX-24-01** | **Never show a bare “Pending”.** Every pending surface (confirmation, list card, detail card) shows stage + holder + waiting time + next step. | “Pending approval” alone was the reviewer’s complaint — users cannot act on it. |
| **UX-24-02** | **Standard pending-status block.** Anatomy: (1) headline `Waiting with …`, (2) stage/step + role, (3) progress tracker `Submitted ✓ → Pending (current) → next state`, (4) submitted/waited, (5) what happens next, (6) if urgent / who to contact + reference. | One pattern everywhere reduces learning cost and makes follow-up obvious. |
| **UX-24-03** | **Holder rule — named person when known, role queue otherwise.** If the system knows an assigned or eligible approver, show `Name · Role` (e.g. `Arjun Deshmukh · Reporting manager`). If the queue is role-based, show the role queue (e.g. `Reporting manager approval queue`) — never invent or fake a named approver. | Honest information builds trust; named contact enables faster follow-up where data allows. |
| **UX-24-04** | **Do not block delivery on named-approver data.** The role-queue fallback is a complete, acceptable UX. A named approver and contact details are an enhancement when the data is legally/technically available. | Core value (stage, waiting time, next step, contact guidance) already works with role queues. |
| **UX-24-05** | **Contact guidance without privacy leakage.** Show contact details only when the signed-in role is already allowed to see them under existing access rules. Otherwise use plain guidance: “Contact {name or role} and share {reference}.” Never expose a personal phone/email to an unauthorised role. | Reviewer asked to help users call; privacy and role boundaries still apply. |
| **UX-24-06** | **No-approver state is an explicit blocked state.** When nobody eligible can approve (for example the submitter is the only inventory approver), show a warning card: what is blocked, why (you cannot approve your own request / no other active inventory approver), what to do (contact system admin). Do not leave it looking like a normal pending item. | Otherwise the item silently waits forever. Backend already exposes `other_approver_available` / `no_approver_available`. |
| **UX-24-07** | **Waiting time is factual.** Show server timestamps and elapsed waiting time. Do **not** invent SLAs or promises (“usually reviewed in 2 days”) unless Product Owner approves that policy wording. | False expectations damage trust. |
| **UX-24-08** | **Pending block appears immediately after submit** (confirmation screen/modal/banner) **and remains** on list + detail until a final decision (approved / returned / rejected / issued / completed). Replace it with the final outcome when decided. | The reviewer asked “after submitting where did it go”. |
| **UX-24-09** | **Every error uses What happened → Why → What to do.** Headline says what failed; a line says why (specific cause); an action/line says how to fix or what to do next. Optional safe reference only. | User must be able to fix it or contact the right person without guessing. |
| **UX-24-10** | **No generic-only errors.** “Something went wrong”, “Error 500”, raw codes, stack traces or tokens are not acceptable as the primary message. | Generic errors force blind retries and support calls. |
| **UX-24-11** | **Preserve user work on error.** Typed values, photos and drafts stay; never clear a form because a submit failed. For offline/draft flows, state clearly “saved on this device” vs “submitted/synced” — do not claim submitted when only queued. | Losing field-captured work is the most damaging error experience. |
| **UX-24-12** | **Retry semantics.** Offer `Try again` for transient failures (offline, timeout, upload drop, server hiccup). Do not offer meaningless Retry for validation, permission, session-expired or no-approver states — give the corrective action instead (fix field, sign in, ask admin). | Retry only helps when the same action can succeed next time. |
| **UX-24-13** | **Error placement.** Field validation appears inline under the field (and in a form-level summary if more than one); action failures appear next to the action and at the top of the affected panel/screen; whole-screen failures (e.g. My tickets cannot load) use a full state. | Errors must be visible where the user is looking. |
| **UX-24-14** | **Stage labels must match real rules.** Use `Step 1 of 1 · Approval decision` for centre proposals (single role-queue decision). Ticket stepper is the 6-stage UI map of existing ticket state. Commercial chain steps come from `ApprovalChainOut`. Do not invent extra approval levels. | Misleading stages send users to the wrong person. |
| **UX-24-15** | **Accessibility and platform conventions.** Status changes announced politely (`role="status"` / `aria-live="polite"`); errors announced assertively (`role="alert"` / live region) with focus moved to the summary or first invalid field. Icon + text always; contrast AA; Android ≥48dp touch targets, keyboard-safe forms, light + dark tokens; web keyboard operable. | Status and errors are critical information — they must be perceivable by all users. |
| **UX-24-16** | **Calm, direct, non-blaming tone.** Use plain words and the user’s nouns (material name, centre name, ticket code). No “Invalid input” scolding. | Field users and office staff use this under time pressure. |

---

## 3. Information the UI needs (UX data requirements)

This section states **what the interface must be able to display**. Field names, payload shape, caching and whether data is computed in backend or frontend are for the development team to decide and record in the API contract.

### 3.1 What exists today (verified in code)

| Area | Existing facts the UI can rely on |
|---|---|
| Material movement (`InventoryTransaction`) | `status`, `submitted_by`, `submitted_by_name`, `approved_by`, `approved_by_name`, timestamps, `no_approver_available`, `other_approver_available` (submit pre-check and pending summary `no_approver_pending_count`), location, quantity, movement kind, ticket link. Queue is role-based (`INVENTORY_ROLES`), and a different inventory approver must decide. |
| Centre proposal / change request (`ProposalOut`) | `status`, `kind`, `created_at`, `decided_at`, `requester_name`, `requester_phone`, `decision_comment`, `reviewer_user_id`/`reviewer_name` (only after decision), `age_hours`, `evidence_count`, `submission_id`, duplicate/readiness fields. Queue is role-based (reporting manager / master data admin / system admin). |
| Service ticket (`TicketOut`) | `status`, `approval_state`, `manager_user_id` (no display name), timestamps (`created_at`, `submitted_at`, `approved_at`, …), `visitor_name`, service type, centre, equipment, events. Ticket list is scoped to team/manager for app users. |
| Ticket materials | Movement status per material; completion blocked while any material is pending inventory. Manager role cannot open inventory movements (`INVENTORY_ROLES` gate) — show movement reference as plain text only. |
| Commercial approval (`ApprovalChainOut` / `ApprovalDecisionOut`) | `entity_type`, `entity_id`, `entity_status`, `batch`, `sequence_no`, `approver_role`, `status`, `decided_by`, `on_behalf_of`, `reason`, timestamps. Named user display requires a lookup or additional field. |
| Error handling | Backend raises typed domain errors (for example `NEGATIVE_STOCK_BLOCKED`) and HTTP statuses; dashboard actions/client and Android repositories already branch on outcomes. Stable code → plain copy mapping is needed in the client. |

### 3.2 Information required per item

| Item | Must display | Data status / gap |
|---|---|---|
| **Centre proposal / correction** | Stage `Step 1 of 1 · Approval decision`; role queue label; optional named eligible/assigned reviewer + role; submitted time + waiting duration; next after approve/return/reject; reference (request ID e.g. `CR-1001`); contact guidance. | Status, created time, role queue and request ID exist. **Gap:** no pending approver name (reviewer set after decision) and no queue-size/eligible-approver list. Fallback: role queue + “contact the reporting manager / master data admin”. |
| **Service ticket** | Stage/step derived from `approval_state` + status (manager approval is step 2 of 6); holder `manager` (named if available) + role; submitted/waiting; if approved next state; reference (`TKT-…`); pending material list with movement ref, status, submitted time and inventory queue holder. | Stage, status, timestamps, ticket code, material status exist. **Gaps:** manager display name (only `manager_user_id`); material movement ref/approver holder in ticket detail payload; inventory availability flags for the pending movement. Fallback: “Reporting manager approval queue”, “Inventory approval queue”. |
| **Material movement (submitter view)** | Stage `Step 1 of 1 · Inventory approval`; rule “another active inventory approver must decide — you cannot approve your own request”; role queue + optional named eligible approver; what approve/reject does; movement/ticket reference; no-approver warning from availability flags. | Status, flags, submitter/approver names after decision exist. **Gap:** eligible approver display name(s) for pending state. Fallback: role queue + “sample/eligible approvers”. |
| **Commercial quotation / PO** | Chain step `Step X of Y · {approver_role} approval`; batch/sequence; holder role + optional display name; time in step; next after approval (e.g. inventory stock verification, issue, parts release); document reference (`Q-…`, `PO-…`); mismatch/exception status. | Chain step, role, status, sequence exist. **Gap:** pending step user display name/contact. Fallback: role label + Accounts/Inventory queue wording. |
| **Error states** | Stable cause category, user-safe explanation, corrective action, retry eligibility, optional safe reference. | Existing validation messages and some error codes exist. **Gap:** consistent mapping for network/offline/timeout/session/permission/conflict/no-approver/upload-failure; Android needs reliable offline vs timeout vs server-error distinction. |

**Do not wait for perfect names before shipping the UX.** Role-queue wording satisfies the reviewer requirement; add named approvers where data is straightforward and permitted.

---

## 4. Screen-by-screen requirements

For every screen: use the mockup step named below as the visual target. Copy shown there is approved direction; minor wording polish is allowed if meaning and anatomy stay intact. Keep SAMPLE DATA terms only in mockups — production uses real record values.

### 4.1 Web — Dashboard (Next.js)

#### Flow 02 Inventory operations (mockup steps 12 and 15)

- **Cycle count submit confirmation (step 12):** after (or in the final confirmation of) submit, show the after-submit card:
  - `Waiting with Inventory approval queue`
  - `Step 1 of 1 · Another active inventory approver must decide — you cannot approve your own count adjustments`
  - What was submitted (number of adjustments, e.g. `2 proposed adjustments`), who holds it (other active inventory approvers; named approver only if available), what approval does (`stock changes and ledger updates`), what rejection means (`stock stays unchanged; reason shown to you`), contact guidance.
  - If `other_approver_available === false`, show the blocking warning before/at submit: no other active inventory approver exists; stock will not change; contact system admin.
- **Record stock movement (step 15):** adjustment side panel includes the same after-submit card with movement-specific details (material, quantity, projected stock after approval). Opening stock posts immediately — no pending card.
- **After submit:** the created proposed movement must show `no_approver_available` state when set (queue and detail), not only in the pre-submit warning.
- **Existing link:** Flow 01 mockup + live dashboard already have no-approver help in inventory pages — keep consistent wording and icon + text.

#### Flow 04 Centre approval (mockup steps 6 and 11)

- **Request detail (step 6):** above the Decision panel show the pending-status block:
  - `Waiting with Reporting manager approval queue` (or assigned reviewer if known)
  - `Step 1 of 1 · Approval decision · {name · role when known}`
  - Submitted time + requester + waiting duration (from `created_at` / server time)
  - Current holder: authorised approver roles for centre approval
  - Next after approval: centre record created/updated · requester notified
  - If urgent: contact guidance + request reference (`CR-…`).
  - Hide this block on returned/rejected/approved final states or replace with final outcome.
- **Submission view (step 11):** show the same information in an `Approval status` panel (requester/approver visible state), plus audit trail unchanged.
- **Bulk result / partial failure:** failure message must name a concrete reason (already returned, readiness/duplicate check failed, not permitted) with Retry only when safe.

#### Flow 05 Centre directory (mockup step 5)

- **Propose correction (step 5):** side panel `What happens next` keeps the three steps and shows an after-submit pending card: waiting with Centre approvals, step 1 of 1, holder role queue + optional named reviewer, what happens on approval/return/rejection, contact guidance + request ID.
- If a pending change request already exists for the centre, reuse the same status display instead of “No pending change request”.

#### Flow 06 Service tickets (mockup steps 6 and 7)

- **Ticket detail (step 6, pending):** under the workflow stepper show the pending-status block:
  - `Waiting with Reporting manager approval queue` (or manager name + role when available)
  - `Step 2 of 6 · Manager approval · {name · role when known}`
  - Submitted time, requester (engineer), waiting duration
  - Current holder: reporting manager approvers for the team/scope
  - If approved: visit moves to In progress, engineer can start
  - If urgent: contact guidance + ticket code.
- **Materials gate (step 7, in progress with pending material):**
  - Warning banner names the material and the blocking rule.
  - Pending-status block (warn variant): `1 material waiting with Inventory approval queue`, step `4 of 6 · Inventory approval`, movement ref (e.g. `TX-…`), sample/real approver if available, submitted time, what decision unblocks, contact guidance.
  - Manager cannot open inventory movements: show references as plain text, never dead links.
  - If the movement has `no_approver_available`, add the “No other inventory approver available — contact system admin” warning.
- **Bulk result:** concrete failure reasons retained.

#### Flow 07 Commercial (mockup steps 6 and 8)

- **New quotation (step 6):** side panel shows `After you submit: where it goes` — approval chain steps in order (roles and sample/real names where available), current holder (e.g. Step 2 of 2 · Accounts user approval), after-approval path (issued → signed link → acceptance → PO → parts release), and “If held up: open Approval chain on the quotation to see the current step and who holds it”.
- **PO review (step 8):** PO approval chain panel shows the pending-status block (warn variant where mismatch requires exception): `Waiting on Accounts user approval`, `Step 1 of 1 · PO approval · {name · role when known}`, submitted time/waiting, what approval unlocks (parts release), contact guidance + PO reference. Mismatch exception reason remains required.
- **Quotation detail (step 7):** when the chain is pending, highlight the current step and holder with the same block; completed chain stays as timeline. Keep existing pricing/masking and lifecycle rules untouched.
- **Approval inbox cards:** already show `Step X of Y · role approval · age`; keep.

#### Flow 01 Materials, Flow 03 Sign-in & shell, Flow 08 Admin & insight

- **Flow 01:** keep concrete partial-failure reasons; keep no-approver availability help in queue/detail consistent with Flow 02. No new screen.
- **Flow 03:** keep existing error pattern: sign-in error names what is wrong + what to do without revealing whether an account exists; No access explains current/allowed roles; 404 explains possible causes and next steps.
- **Flow 08:** bulk import dry-run errors already show row, problem, how to fix; preserve when touching import screens.

### 4.2 Android — Field app (Flow 09, steps 6, 7, 9, 10, 11, 12, 13)

| Screen | Required UX |
|---|---|
| **After submit — centre proposal** (new state after `ProposalSubmit`, step 6) | Success card with submitted time and sync state (`synced ✓`), pending-status card (`Waiting with Reporting manager`, `Arjun Deshmukh · Reporting manager` when known, else role queue, `Step 1 of 1`), tracker `Submitted ✓ → Pending approval → Centre created`, waiting time, what happens on approve/return/reject, if-urgent contact guidance, offline note (`Queued on this device` until sync completes). Buttons back/home or View proposals. |
| **My proposals** (step 7) | Pending card carries holder + role + step + waiting time + concise contact hint; returned card names reviewer and shows note + Edit & resubmit; approved card names approver/role + date. |
| **My tickets** (step 9) | Pending ticket card shows holder (`Waiting with Arjun Deshmukh · Reporting manager · Step 1 of 1 · 12 min ago`) + contact hint. In-progress card shows approver and a warning strip for pending material (`1 material waiting with Inventory · Priya Nair · submitted 1 h ago`; role queue if name unknown). Completed shows approver + report ready. |
| **My tickets loading / slow / error** (step 10) | Keep labelled loading + slow-network hint. Error states state **Why** (offline / session expired / timeout / no permission) and **What to do**; offline error `Try again`; preserve already-loaded list with inline warning on refresh failure. |
| **Ticket detail** (step 11) | Warning banner names pending material. Pending-status block (warn): `Waiting with Inventory approval queue`, sample/real approver + role, step 1 of 1, submitted time, `Submitted ✓ → Pending approval → Approved / Rejected`, self-approval rule (“you cannot approve your own request”), contact guidance + movement reference to share. Completion stays disabled until decided. |
| **Add material** (step 12) | After-submit card explains holder/queue, self-approval rule, offline sync, and no-other-approver case. Replacement photo required for Replaced movement. |
| **Error reasons** (step 13) | **Form error:** summary banner (“Couldn’t submit — 1 field needs attention. Nothing was sent; your draft is saved on this device.”) + inline field error under replacement photo with what/why/how to fix. **Submit error:** `Couldn’t submit proposal` with Why (connection dropped during upload) + What to do (draft/photos saved, reconnect and Try again) + `Try again` + `Keep working`. **Other errors:** no other inventory approver available (blocked — contact system admin), session expired (sign in again; drafts stay), centre may already exist (open similar centre or continue if different). |
| **Other screens** | Login/Settings keep existing behaviour; no bottom-nav change (A16 pending); no sorting added (A17 deferred); no new dependencies (A19). |

**Android behaviour constraints:** preserve existing routes, ViewModels’ business logic, Room drafts, SyncWorker, OCR/CameraX, OIDC, EndpointValidator and role masking. Status/errors are additions to state rendering and copy; where a needed datum is absent from current API models, Android dev and Backend dev agree the contract change. Offline queued ≠ submitted: never show “Submitted” before the server accepts, and replace queued state automatically after successful sync.

---

## 5. Error message standard

### 5.1 Anatomy

```text
[What happened — short headline, plain words]
Why: [specific cause in the user's context]
What to do: [one clear action or path; button where applicable]
```

Rules:
- Use the user’s language and nouns: “Replacement photo required”, not “Validation error (400)”.
- Keep the primary message short; move detail to one helper sentence if needed.
- One recovery path per error where possible; two maximum (e.g. `Try again` + `Keep working`).
- Never reveal internals: no stack traces, SQL, tokens, raw JSON, internal IDs beyond safe business references (`TKT-…`, `TX-…`, `CR-…`, `PO-…`, `Q-…`, material code).
- Do not reveal whether hidden/unauthorised records exist (permission errors stay generic about the record, specific about the role/action).
- Localisation-ready strings; no string concatenation that breaks grammar/translation.
- Log diagnostics for developers (console/telemetry/backend logs), not on-screen.

### 5.2 Error taxonomy & approved patterns

| Case | What happened (headline) | Why | What to do | Placement / action | Retry? |
|---|---|---|---|---|---|
| Device offline while loading list | Couldn’t load tickets | This device has no internet connection | Reconnect to Wi-Fi or mobile data, then tap Try again. Existing tickets stay visible. | Full-state card + inline warning on refresh failure | Yes |
| Submit/upload interrupted | Couldn’t submit proposal / Couldn’t upload photo | Connection dropped while sending (e.g. 2 of 3 photos uploaded) | Draft and photos are saved on this device. Reconnect and tap Try again. | Inline card on form/screen | Yes + Keep working |
| Server timeout / unreachable | Server didn’t respond / Couldn’t load … | The server took too long or cannot be reached | Your data is safe. Tap Try again in a moment. | Card/banner | Yes |
| Session expired | Session expired | You were signed out or your session timed out | Sign in again to continue. Unsent drafts stay on this device. | Banner/card + Sign in | No |
| Permission / role denied | You can’t open this / Your role can’t … | Current role does not include this action or record scope | Ask your manager/administrator if you need access. | Page state or inline banner | No |
| Field validation (single) | Couldn’t submit — 1 field needs attention | e.g. Replacement photo required — Replaced movement needs a photo of the replaced part | Attach a photo to continue (or change movement type). | Summary banner + inline under field; focus first invalid field | No (fix) |
| Field validation (multiple) | Couldn’t save — N fields need attention | List of concise causes | Fix highlighted fields. | Summary at top + inline under each field | No (fix) |
| No eligible approver | Can’t be approved yet — no other inventory approver is available | You can’t approve your own request and no other active inventory approver exists | Ask your system admin to add another inventory approver. Stock will not change until approved. | Warning card on pending item + pre-submit warning | No |
| Duplicate / possible duplicate | Centre may already exist | Similar centre “Sunrise Diagnostic Centre” (CEN-PUN-0142) found in Pune | Open the existing centre, or continue if this is genuinely a different centre. | Warning block on review step | No |
| Already decided / chain conflict | Not approved — this item was already decided / waiting for an earlier step | Another approver acted first or previous chain step is pending | Refresh the list to see the latest status; retry only the steps that remain pending. | Per-item result in bulk panel/queue | Conditional Retry |
| Negative stock blocked | Not approved — stock changed since the queue loaded | Approving would make projected stock negative for this location | Open the movement for override review or adjust quantity. No stock was changed. | Queue/detail block + overwrite only with authorised override | No / open detail |
| PO mismatch | PO value differs from the quotation total | PO ₹… vs quotation ₹… (difference ₹…) | Enter the exception reason before approving; mismatch steps are never bulk-approved. | Inline warning next to approval panel | No (reason required) |
| Bulk import rows | Import blocked until N error rows are fixed | Row-level problems (unit missing, code exists, quantity ≤ 0) | Download error CSV, fix rows, upload again. No rows imported. | Dry-run table + CSV action | Re-upload |
| Login failure | Phone number or password is incorrect | Details didn’t match | Check both and try again. | Inline on login; keep phone, clear password, focus password | Manual |

**Error-code mapping:** the development team maps existing backend error codes (e.g. `NEGATIVE_STOCK_BLOCKED`), HTTP status outcomes and client exceptions to the categories above. Where a code has no specific mapping yet, show a still-useful fallback that names the failed action, says the cause could not be identified, and offers Retry/support path — not “Something went wrong”. Keep developer details in logs.

---

## 6. Visual & component implementation notes

### Web (dashboard)

- Use the existing tokens/components; do not introduce new libraries or external fonts.
- Approved pending-status block: `.pending-box` (default teal-tinted) and `.pending-box--warn` (amber warning) in `_shared/mockup.css`; structure: header icon + title + stage line; 2×2 info grid (Submitted / Current holder / Next / If urgent); optional note row. Inside side panels it sits above the decision panel.
- Status pills continue to use icon + text; preserve existing status tone mapping (D1 pending confirmation).
- Two-column grids stack on narrower screens; no horizontal overflow at 1280–1440px; print/PDF not required for live pages.
- Waiting duration: compute from server timestamps; show both absolute time where useful (`01 Jan 2027, 09:12 IST`) and relative (`2 days ago` / `2 days`). Refresh on page load/navigation; do not use client-only date assumptions without timezone handling.
- Keep existing role gates, server actions and permission checks. Pending cards are read-only presentation; no new actions other than existing navigation (e.g. open request/centre). Do not add a “Call” button unless the product already has an approved telephony/contact mechanism — text guidance is the approved UX.

### Android

- Material 3 + Manrope + `material-icons-core` only (no new icon packs or Compose test/instrumentation dependencies — A19).
- Approved components in `_shared/mockup.css`: `.m-where` (default teal) / `.m-where--warn`, `.m-field-error`, `.m-error-card`, existing `.m-banner-warn` / `.m-banner-error`. Implement as reusable Compose composables using `AnitaTheme` / `LocalAnitaColors` (light + dark), not hardcoded colours.
- Touch targets ≥48dp; keyboard-safe forms (`imePadding`, scroll, bring-into-view) already part of shared form pattern; do not regress login/Settings fit.
- Status/error announcements for TalkBack: `liveRegion` / semantics; errors associated with fields; focus moves to error summary or first invalid field on submit failure.
- Strings in `strings.xml` with placeholders; do not embed names/times concatenated in code.
- Offline/sync: queued state must be distinct from submitted/synced and update after sync; error copy says saved on device where true.

---

## 7. Acceptance criteria (definition of done)

### UX acceptance — pending visibility

- [ ] After every submission that enters approval (centre proposal/correction, ticket, material movement/adjustment, quotation/PO), the confirmation immediately shows stage, holder (name+role or role queue), submitted time, next step and contact guidance.
- [ ] Pending items in list and detail views repeat the same status; no screen shows only “Pending” / “Pending approval” without holder/stage/next step where the design specifies a card.
- [ ] Named approver is shown only when provided by real data; otherwise role queue wording is used consistently. No placeholder names appear in production.
- [ ] No-approver state (`other_approver_available === false` / `no_approver_available`) is explained with cause and system-admin action; stock/items remain visibly blocked, not silently normal.
- [ ] Waiting time uses real timestamps; no invented SLA text unless PO-approved.
- [ ] Final status replaces the pending block; returned/rejected includes the reviewer note/reason.
- [ ] Ticket detail/materials gate respects role restrictions (manager sees plain movement reference, not a broken link).
- [ ] Android offline queued state is visually/textually distinct from submitted/synced.

### UX acceptance — errors

- [ ] Every error path shows What happened + Why + What to do (or an approved equivalent that names cause and corrective action). No generic-only message; no raw code/stack trace/token as primary text.
- [ ] Validation errors appear inline under fields and in summary when multiple; focus moves appropriately; invalid state announced to assistive tech.
- [ ] Submit/upload failure keeps user input/photos/draft; retry works; offline “Keep working” path leaves draft safe.
- [ ] Session expired, permission denied, timeout, no-approver, already-decided, negative-stock, PO mismatch and duplicate-centre scenarios have plain-language messages and correct action/no-Retry behaviour.
- [ ] Login error preserves phone number and does not reveal account existence.
- [ ] Errors use calm, non-blaming language and do not leak restricted data.

### Technical guardrails

- [ ] No business rule, permission, validation, status, pricing, stock, report or audit logic changed.
- [ ] API contract changes (if any) are agreed by Backend + Dashboard + Android, documented, and covered by tests; role-scoping of approver display/contact data is privacy-reviewed.
- [ ] Web: responsive, keyboard operable, no horizontal overflow; Android: light/dark tokens, 48dp targets, keyboard-safe, no new dependencies (A19).
- [ ] Existing tests pass; new tests cover status fallback (role queue vs named), no-approver, offline/timeout/session/validation errors, draft preservation and retry.

---

## 8. QA scenarios (minimum)

1. **Named approver available** — pending card shows name + role + step + waiting time + contact guidance.
2. **Role queue only** — pending card shows role queue headline and guidance; no blank/placeholder name.
3. **No approver available** — inventory adjustment/cycle count with no other inventory approver: pre-submit warning + flagged pending state + system-admin guidance.
4. **After submit** — confirmation visible immediately; returning to list/detail still shows pending status; after decision final outcome replaces it.
5. **Offline Android load** — My tickets error says Why (no internet) + What to do; Retry works after reconnect; existing list survives refresh failure.
6. **Offline/upload failure on submit** — form values/photos kept; draft saved; Try again and Keep working behave correctly; queued chip distinct from synced.
7. **Validation errors** — single field (replacement photo) and multiple fields: summary + inline + focus + screen reader announcement.
8. **Session expiry / permission** — appropriate non-retry guidance; drafts preserved; no data leakage.
9. **Bulk partial failure** — concrete reason per failed item, Retry only where meaningful, approved items not reversed (unchanged A20–A23 pattern).
10. **Long names / narrow widths / dark mode / large text** — pending card and error text wrap without clipping or overflow; contrast remains AA.
11. **Commercial mismatch/chain order** — PO mismatch shows pending holder/waiting time; chain-order failure says which earlier step is pending.
12. **Regression** — existing Flow 01–09 mockup checks still pass; changes in live app do not introduce new external dependencies or change statuses.

---

## 9. Mockup traceability

| Flow | Mockup steps showing this instruction |
|---|---|
| Flow 01 Materials | 1–15 unchanged visually; approval summary documents error-reason and no-approver rule |
| Flow 02 Inventory | Step 12 Submit count (after-submit card), Step 15 Stock movement (pending card + contact/no-approver) |
| Flow 03 Sign in & shell | Login error (step 3), no-access/404 (steps 6–7) — existing pattern retained |
| Flow 04 Centre approval | Step 6 Request detail (pending status box), Step 11 Submission view (approval status panel), bulk result failure copy |
| Flow 05 Centre directory | Step 5 Propose correction (after-submit card) |
| Flow 06 Service tickets | Step 6 Ticket detail (pending status box), Step 7 Materials gate (inventory pending + movement ref), partial-failure copy |
| Flow 07 Commercial | Step 6 New quotation (where it goes), Step 7 Quotation detail (chain), Step 8 PO mismatch (pending block) |
| Flow 08 Master data & insight | Step 5 Bulk import dry run (errors already explain problem + fix) |
| Flow 09 Android | Step 6 Submitted status, Step 7 Proposals, Step 9 My tickets, Step 10 Loading/error states, Step 11 Ticket detail, Step 12 Add material, Step 13 Error reasons, Step 16 Approval summary |

**Tracking:** plan register **A24** — UX decision taken; implementation instruction issued. Development team to provide technical plan, API contract decisions (if any) and delivery sequencing.

---

## 10. Handover note — what the development team owns

- **UX is fixed:** the patterns above and in the mockups are the approved target; any deviation that removes stage/holder/waiting/next-step/contact or the What → Why → What-to-do error anatomy compromises the design and should be raised before implementation.
- **Engineering owns:** data sourcing (including whether named approver/contact can be exposed safely), API contract changes, component architecture, state handling, timeout thresholds, error-code mapping approach, test strategy, and the development/release plan.
- **Suggested dependency order (not binding):** agree data availability per section 3 → shared pending-status + error components per platform → web flows → Android → QA matrix → backlog items A20–A23 separately. If named-approver data is delayed, ship the role-queue version — it is complete UX, not a temporary hack.
