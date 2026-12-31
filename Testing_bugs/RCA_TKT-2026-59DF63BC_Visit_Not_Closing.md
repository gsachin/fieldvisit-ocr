# Root Cause Analysis — Visit Not Closing (Ticket TKT-2026-59DF63BC)

**Completion blocked with "Still required: replacement photo — Upload evidence for each replaced part."**

| Document control | Value |
|---|---|
| Document title | RCA — Visit not closing: ticket TKT-2026-59DF63BC |
| Version | 1.0 |
| Date | 31 December 2026 |
| Incident date/time | 31 December 2026, ~11:51–12:35 IST (06:21–07:05 UTC) |
| Ticket | TKT-2026-59DF63BC (ticket id `dacc640d-84fa-4732-9574-ef3ffed98690`) |
| Reported by | Field Visitor Dev (`+919876543210`) |
| Environment | Local dev stack (Android app → FastAPI backend `http://10.0.2.2:18010` → PostgreSQL `anita`) |
| Evidence | `Testing_bugs/WhatsApp Image 2026-12-31 at 12.35.19.jpeg`; backend container logs; database rows (tickets, inventory_transactions, attachments, verification_codes, ticket_events, audit_log) |
| Classification | **Partly missed step + application recovery gap**; backend validation is working as designed |
| Severity | Major — visit cannot be completed until the replacement evidence is linked to the approved replaced movement |
| Status | Root cause identified; ticket currently **In Progress** with outcome **Under Observation** (not closed) |

---

## 1. Executive summary

The visit could not be closed because the ticket has an **approved `Replaced` material movement (X-ray tube fuse 5A, MAT-DEMO-001) with no replacement photo linked to it**. The backend completion gate requires every approved `Replaced` transaction to carry `evidence_attachment_id` pointing to a photo on the ticket (business rule F-05 / BR-18 / FR-062: *"Upload evidence for each replaced part."*). The backend therefore correctly returned **HTTP 422 `COMPLETION_INCOMPLETE`** with `missing_fields: ["replacement_photo"]` on every "Complete visit" attempt.

The user later attached **four completion-evidence photos** and clicked **Complete visit** repeatedly — all rejected — because the gate checks the **replaced material transaction's own evidence link**, not the ticket's general completion-evidence photos. The Android completion screen shows the warning *"Still required: replacement photo / Upload evidence for each replaced part."* but offers **no action to attach a photo to the already-approved replaced movement**, and the backend has **no API to add or change evidence on an existing material transaction**. The ticket is therefore a dead end through the current UI/API.

**Root cause in one line:** the `Replaced` movement was submitted and approved without a replacement photo, and the app provides no way to add that photo afterwards — so the completion gate stays blocked.

**Is it an application gap or wrong steps?** **Both:**

1. **Step missed / not enforced at source:** when recording the `Replaced` movement in the Android **Add material** screen, the "Material slip" photo was not attached before **Submit for approval**; the app did not require it for `Replaced`, and the inventory approver approved the movement without evidence.
2. **Application gap (recovery):** no API/UI exists to attach replacement evidence to an existing transaction after saving/approval; the completion screen's warning has no upload control; the general completion photo cannot satisfy the rule; and the error message does not name the affected part.

The backend rule itself is behaving **as designed** (tests `test_replacement_without_evidence_blocks_completion` and `test_replacement_with_evidence_completes` in `backend/tests/test_completion_gates.py`). The gap is in prevention and recovery, not in the completion validation logic.

---

## 2. What the screenshot shows

![Screenshot — Android Complete visit screen for TKT-2026-59DF63BC showing warnings "Still required: replacement photo" and "Upload evidence for each replaced part."](Testing_bugs/WhatsApp Image 2026-12-31 at 12.35.19.jpeg)

- Ticket **TKT-2026-59DF63BC**, screen **Complete visit**.
- **Completion notes:** `done`.
- **COMPLETION EVIDENCE:** *"Evidence attached."* (button **Replace photo**).
- **OWNER VERIFICATION:** *"Owner verified."*
- Warning 1: **"Still required: replacement photo"**
- Warning 2: **"Upload evidence for each replaced part."**
- **Complete visit** button still enabled; subtitle: *"Completion checks notes, evidence, material approvals and the owner code."*
- No button on this screen to upload a photo for a replaced part.

The two warnings are the Android rendering of the backend 422 response (`ProblemBody.detail` = *"Upload evidence for each replaced part."* and `missing_fields` = `["replacement_photo"]`; Android displays `missing_fields` as *"Still required: replacement photo"* via `CompletionScreen.kt:440-448`, because `replacement_photo` is missing from `MISSING_LABELS` and falls back to replacing underscores).

---

## 3. Evidence collected

### 3.1 Ticket state (PostgreSQL, database `anita`)

| Field | Value |
|---|---|
| Ticket code / id | TKT-2026-59DF63BC / `dacc640d-84fa-4732-9574-ef3ffed98690` |
| Centre | CityCare Hospital |
| Service purpose | Breakdown |
| Equipment serial | 7654321 |
| Raised by | Field Visitor Dev (`2ec927ee-…`) |
| Status | **In Progress** |
| Approval state | Approved |
| Billing mode | contract (changed by reporting manager at 06:00:20 UTC) |
| Current job outcome | `under_observation`, reason "waiting for your the test", follow-up 2027-01-04 (recorded 07:09:37 UTC — after the failed attempts) |
| Completion notes (current) | "waiting testing" |
| Completed at | NULL (never completed) |

### 3.2 Ticket materials (inventory transactions)

| Transaction | Material | Type | Status | `evidence_attachment_id` | Decision |
|---|---|---|---|---|---|
| `bffd5f26-f938-4ee3-a12c-ed2bbc022ced` | MAT-DEMO-003 — Cooling fan assembly | Damaged 1 pcs | Approved | NULL | Approved 06:37:50 UTC with negative-stock override |
| `637d28c2-0dc8-482f-8afd-a8c0ff7a66b4` | MAT-DEMO-001 — X-ray tube fuse 5A | **Replaced** 1 pcs (new) | **Approved** | **NULL** | Approved 06:33:30 UTC **without evidence** |

The second row is the blocker. `_completion_missing()` (`backend/app/services/tickets.py:730-800`) counts approved `replaced` transactions where `evidence_attachment_id IS NULL`, or the attachment does not exist, or the attachment belongs to another ticket → adds `replacement_photo` to the missing list.

### 3.3 Attachments on the ticket

| Kind | File | Uploaded (UTC) |
|---|---|---|
| `completion_evidence` | evidence-4b11f93b-….jpg | 06:20:29 |
| `completion_evidence` | evidence-d941eed1-….jpg | 06:40:34 |
| `completion_evidence` | evidence-d4109978-….jpg | 06:41:19 |
| `completion_evidence` | evidence-8050426b-….jpg | 06:46:37 |

- **No `material_slip` / `other` attachment** was ever uploaded to this ticket.
- All four photos are `completion_evidence`. They satisfy only the general **completion evidence** gate. They do **not** satisfy the per-replaced-part evidence gate, which requires the approved `Replaced` transaction's `evidence_attachment_id` to point to an attachment of this ticket (allowed kinds for material evidence: `material_slip` or `other` — `MATERIAL_EVIDENCE_KINDS`, `backend/app/services/inventory.py:74`).

### 3.4 Other completion gates (all satisfied)

| Gate | State | Evidence |
|---|---|---|
| Completion notes | Present | Screenshot "done"; API note saved |
| Completion evidence photo | Present (4) | Attachments table; screenshot "Evidence attached." |
| Owner verification | Verified | `verification_codes`: result `verified`, verified_at 06:21:08 UTC; issued 06:20:47 UTC; screenshot "Owner verified." |
| Material approvals | All decided | Both transactions Approved |
| Manager approval | Approved | Event `ticket.approve` 05:57:50 UTC |
| Replacement photo | **MISSING** | Approved Replaced transaction has `evidence_attachment_id = NULL` |

Only **`replacement_photo`** was ever missing; this matches the repeated 422 responses.

### 3.5 Backend logs (container time = UTC; IST = UTC + 5:30)

| Time (UTC) | Time (IST) | Request / event | Result |
|---|---|---|---|
| 05:29:30 | 10:59:30 | Ticket created (pending approval) | 201 |
| 05:57:50 | 11:27:50 | Manager approved ticket | 200 |
| 06:00:20 | 11:30:20 | Billing mode → contract | 200 |
| 06:03:25 | 11:33:25 | Status → in_progress | 200 |
| 06:08:48 | 11:38:48 | Material proposed: Damaged MAT-DEMO-003 | 201 |
| 06:12:23 | 11:42:23 | Material proposed: **Replaced MAT-DEMO-001** (no evidence) | 201 |
| 06:20:29 | 11:50:29 | Attachment uploaded (`completion_evidence`) | 201 |
| 06:20:47 / 06:21:08 | 11:50:47 / 11:51:08 | Owner code issued and verified | 200 |
| 06:21:31 | 11:51:31 | `POST /v1/tickets/{id}/complete` | **422** |
| 06:33:30 | 12:03:30 | Inventory approves Replaced MAT-DEMO-001 (no evidence) | 200 |
| 06:37:50 | 12:07:50 | Inventory approves Damaged MAT-DEMO-003 (override) | 200 |
| 06:40:19 … 07:04:49 | 12:10:19 … 12:34:49 | `POST /v1/tickets/{id}/complete` repeated (10 more attempts) | **422 each** |
| 06:40:34, 06:41:19, 06:46:37 (+ later 200 replace responses) | 12:10:34 … 12:16:37 | More `completion_evidence` attachments uploaded | 201/200 |
| 07:08:06 | 12:38:06 | `POST /complete` outcome `parts_awaited` ("x ray cooling fan") | **200** (ticket stays open) |
| 07:09:37 | 12:39:37 | `POST /complete` outcome `under_observation` (follow-up 2027-01-04) | **200** (ticket stays open) |

- Total **POST `/complete` failures = 12 × 422** in the window 06:21:31–07:04:49 UTC (11:51–12:34 IST).
- The screenshot time **12:35:19 IST** falls just after the last 422 (12:34:49 IST) and matches the failed-attempt state exactly.
- Uvicorn access log confirms: `POST /v1/tickets/dacc640d…/complete → 422 Unprocessable Entity` repeatedly; request-level log `method=POST path=/tickets/{ticket_id}/complete status=422`.
- Later 200 responses are keep-open outcomes (`parts_awaited`, `under_observation`), not job completion — `job_outcome` in DB confirms.

### 3.6 Ticket events timeline

| Time (UTC) | Event | Detail |
|---|---|---|
| 05:29:30 | ticket.created | Breakdown at CityCare Hospital |
| 05:57:50 | ticket.approve | Manager approved |
| 06:00:20 | ticket.billing_mode_changed | customer_billable → contract |
| 06:03:25 | ticket.status_changed | approved → in_progress |
| 06:08:48 | ticket.material_proposed | damaged MAT-DEMO-003 |
| 06:12:23 | ticket.material_proposed | **replaced MAT-DEMO-001** (no evidence attachment) |
| 06:20:47 / 06:21:08 | verification issued / verified | owner code |
| 06:33:30 | ticket.material_approve | replaced MAT-DEMO-001 approved (no evidence) |
| 06:37:50 | ticket.material_approve | damaged MAT-DEMO-003 approved with override |
| 07:08:06 | ticket.outcome_recorded | parts_awaited |
| 07:09:37 | ticket.outcome_recorded | under_observation, follow-up 2027-01-04 |

---

## 4. Root cause analysis

### 4.1 Direct cause

1. When the field user recorded material usage, they added **X-ray tube fuse 5A (MAT-DEMO-001)** with Movement **Replaced** and **did not attach a "Material slip" photo** before submitting.
2. The Android material screen allowed submission without evidence (`MaterialScreen.kt` / `MaterialViewModel.kt`: validation requires only material + quantity; creating the `material_slip` attachment happens only if `evidencePath != null`, then is sent as `evidence_attachment_id`).
3. The inventory approver approved the `Replaced` transaction without evidence (`POST /v1/inventory/transactions/{id}/decision` → 200 at 06:33:30 UTC; backend approval does not require replacement evidence).
4. The completion gate (`_completion_missing` in `backend/app/services/tickets.py`) correctly requires every approved `REPLACED` transaction to have `evidence_attachment_id` referencing an attachment on the same ticket. It found NULL → returned `missing = ["replacement_photo"]` → `422 COMPLETION_INCOMPLETE` with message *"Upload evidence for each replaced part."*
5. The user attached **completion evidence** photos instead — those are a different gate and do not update the transaction's evidence link — so all subsequent Complete visits still failed.
6. The Android completion screen shows the requirement but has **no control** to attach evidence to the replaced movement; the backend has **no endpoint** to update `evidence_attachment_id` after creation (`create_ticket_material` is the only place it is set; no PATCH transaction route exists). Hence the ticket cannot be completed through the app or web UI once this state exists.

### 4.2 Five Whys

| Why? | Answer |
|---|---|
| Why did the visit not close? | Backend returned 422 `COMPLETION_INCOMPLETE` with `missing_fields: ["replacement_photo"]` on every Complete visit attempt. |
| Why was replacement photo missing? | The approved `Replaced` material transaction (MAT-DEMO-001) has `evidence_attachment_id = NULL`; no material-slip/replacement photo was attached when it was recorded. |
| Why wasn't it attached? | The Android Add material screen does not require evidence for a `Replaced` movement, and there is no clear mandatory prompt that this evidence is mandatory for closing the job. |
| Why couldn't it be fixed afterwards? | No API/UI/endpoint allows attaching or updating evidence on an existing material transaction after it is saved/approved; the completion screen only offers a general completion photo, which is a different gate. |
| Why was the gap not caught earlier? | The rule is tested at API level (`test_replacement_without_evidence_blocks_completion`) but the mobile flow lacks prevention (mandatory evidence on Replaced) and recovery (attach later), and the approval step allows approving an incomplete replaced movement without warning. |

### 4.3 Contributing factors

- The warning *"Still required: replacement photo / Upload evidence for each replaced part."* does not identify **which** material/part is affected and gives no action button.
- `MISSING_LABELS` in `CompletionScreen.kt` has no entry for `replacement_photo`, so it falls back to the raw label "replacement photo".
- Approval of the replaced movement by inventory does not warn/flag that completion will be blocked.
- The ticket also had a different Damaged movement requiring an override; that was handled, so the only blocker was replacement evidence.

---

## 5. Gap assessment — definition

| Aspect | Finding | Verdict |
|---|---|---|
| Completion validation rule | Backend refuses completion until every approved Replaced transaction has linked evidence; returns clear `missing_fields` (`replacement_photo`) | **Working as designed** (BR-18 / FR-062; test `test_replacement_without_evidence_blocks_completion`) — not a bug |
| User step at material entry | User did not attach "Material slip" photo when movement = Replaced | **Missed step** — but the app did not make it mandatory or obvious for Replaced |
| Material entry form | No validation requiring evidence for Replaced; no hint that evidence is required for completion | **Application gap (prevention)** |
| After approval recovery | No API or UI to add/replace evidence on an existing transaction; completion screen offers no replacement-photo upload; completion photo does not count | **Application gap (recovery) — primary defect** |
| Approval step | Inventory can approve a Replaced movement with no evidence; no warning shown | **Application gap (control / UX)** |
| Error message | Generic; does not name material(s) or where to fix | **UX gap** |
| Web dashboard fallback | No completion/outcome UI or material-evidence upload on web ticket page (tracked in the earlier gap-analysis document) | **Known gap** — office cannot resolve from web either |

**Conclusion:** the backend behaved correctly. The incident is caused by a missed evidence step combined with missing prevention/recovery in the app. The ticket cannot be completed today without a data correction.

---

## 6. Immediate remediation for this ticket

The ticket is currently **In Progress / Under Observation**, all materials approved, owner verified, completion notes and 4 completion photos present. Only the Replaced transaction lacks evidence.

### 6.1 Recommended for this testing ticket — fix the evidence link (dev admin)

No UI/API exists to do this today, so it requires a controlled dev data correction:

1. Upload a replacement photo as a ticket attachment with an allowed material-evidence kind (`material_slip` or `other`) — for example with the field user's token:
   `POST /v1/tickets/dacc640d-84fa-4732-9574-ef3ffed98690/attachments` form field `kind=material_slip` (or `other`) + `file=@replacement-photo.jpg`.
2. Link that attachment id to the approved Replaced transaction:
   ```sql
   UPDATE inventory_transactions
      SET evidence_attachment_id = '<new_attachment_id>'
    WHERE id = '637d28c2-0dc8-482f-8afd-a8c0ff7a66b4'
      AND ticket_id = 'dacc640d-84fa-4732-9574-ef3ffed98690'
      AND transaction_type = 'replaced';
   ```
3. In Android open the ticket → **Complete visit** → **Job completed**:
   - Completion notes are required (for example "Fuse replaced; job completed").
   - Completion evidence already attached.
   - Owner already verified.
   - Because the current job outcome is `under_observation`, the backend also requires a **reason** explaining why the follow-up is being closed; enter a reason (e.g. "Replacement verified; unit working normally").
   - Tap **Complete visit** → should return 200 and ticket becomes **Completed** with service report generated.

> Note: steps 1–2 are a workaround for the application gap; they are appropriate only for local/dev testing data. Do not perform direct DB edits in production without an audited admin procedure. Alternatively, treat this ticket as a rejected test and create a fresh ticket following the correct steps in §6.2 (recommended if you do not need to salvage this ticket).

### 6.2 Correct steps for a fresh test (so it does not happen again)

**When recording a Replaced material (Android → ticket → MATERIALS → Add):**

1. Choose the material and enter quantity.
2. Set **Movement** = **Replaced**.
3. **Before tapping Submit for approval**, scroll to **Material slip** and tap **Attach material slip** → choose/photo the replacement part photo. The field will change to show the file name and **Replace material slip**.
4. Tap **Submit for approval**. (The attachment is created as kind `material_slip` and sent as `evidence_attachment_id` on the movement.)
5. Wait for inventory to **Approve** the movement.

**Then close the visit:**

1. Open **Complete visit** → choose **Job completed**.
2. Enter **Completion notes** (≥ 3 characters) describing the work.
3. Attach **Completion evidence** photo (general visit completion photo).
4. Issue/get the 6-digit **Owner verification** code and tap verify (must show **Owner verified.**).
5. Ensure every material movement is **Approved or Rejected** (no Proposed).
6. Tap **Complete visit** → ticket becomes **Completed**.

**Important distinction:** *"Material slip" / replacement photo attached to the Replaced movement* and *"Completion evidence" photo on the ticket* are **different evidence**. Adding or replacing the completion photo does **not** fix a missing replacement photo.

**If no part was actually replaced:** do not choose **Replaced**; choose **Used**, **Damaged** or **Returned** as appropriate. Choosing Replaced creates the mandatory replacement-evidence obligation.

---

## 7. Recommended application fixes

| # | Priority | Fix | Layer / files | Why it prevents recurrence | Impact on other parts |
|---|---|---|---|---|---|
| F1 | **P0** | Make evidence **mandatory for `Replaced`** in the Add material form: disable/submit validation until a "Replacement photo / material slip" is attached; rename label to make it explicit for Replaced; keep optional for other movements | Android `ui/inventory/MaterialScreen.kt`, `MaterialViewModel.kt`; tests `MaterialFormTest.kt` | Stops creating a Replaced movement without evidence (prevents dead end at source) | Material form tests; no backend/API change (evidence already accepted) |
| F2 | **P0** | Add backend endpoint to **attach/replace evidence on an existing ticket material transaction** while the ticket is non-terminal and the actor is the ticket owner/assigned engineer/manager/system admin (allowed kinds `material_slip`/`other`); record audit (`ticket.material_evidence_added`) and ticket event; validate attachment belongs to ticket | Backend `api/v1/tickets.py` or `inventory.py` (e.g. `POST /v1/tickets/{ticket_id}/materials/{transaction_id}/evidence`), `services/tickets.py` / `inventory.py`; OpenAPI/contracts/tests | Provides the missing recovery path so an approved Replaced transaction can be corrected instead of blocking the ticket forever | New route + schema → update `docs/openapi.json`, `contracts/openapi/`, registry; run contract checks; no DB migration (`evidence_attachment_id` already exists); audit/notification |
| F3 | **P0** | On **Completion screen**, show a per-part "Replacement evidence required" card listing each blocking material (name/code) with an **Attach replacement photo** action (photo picker → upload kind `material_slip` → call F2 endpoint → refresh missing fields). Map `replacement_photo` in `MISSING_LABELS` | Android `ui/completion/CompletionScreen.kt`, `CompletionViewModel.kt`, `data/FieldRepository.kt`, `FieldApi.kt` | Turns the warning into an actionable fix; user can resolve without leaving the screen | Android API client/model; unit tests; depends on F2 |
| F4 | **P1** | In backend 422 response, include the blocking material details in `fields`/detail (material code/name/transaction id, e.g. "Replacement evidence missing for X-ray tube fuse 5A (MAT-DEMO-001)") while keeping the existing message text | Backend `services/tickets.py:_completion_missing` / `complete_ticket`; tests | User/office immediately know which part to photograph | Existing test asserts substring "Upload evidence for each replaced part." — keep it; add detailed fields; no breaking change |
| F5 | **P1** | Inventory approval step: show a clear warning on **Replaced** movements without evidence ("Completion will be blocked until replacement photo is attached") and provide an upload/attach option; decide whether to hard-block approval or allow with warning (current design/tests allow approval then block completion — see `test_replacement_without_evidence_blocks_completion`) | Dashboard `app/(app)/inventory/[id]/page.tsx`, `MaterialDecisionForm.tsx`; backend decision service; tests | Prevents approvers from approving an incomplete replacement silently | If hard-block chosen, update existing backend test/contract; otherwise warning only and rely on F2/F3 |
| F6 | **P1** | Web ticket detail: add completion readiness + **record outcome / complete** panel and replacement-evidence link/upload for managers/system admin (already proposed in `User_Manual/Ticket_Outcome_and_Assignment_Gap_Analysis_and_Solution_v1.0`) | Dashboard `app/(app)/tickets/[id]/page.tsx`, actions; backend readiness (existing `/complete`) | Office can unblock/close when engineer is unavailable | See earlier gap-analysis document for detailed steps/impact |
| F7 | **P2** | Documentation/training: update User Manual chapter 10 (Add material) — explicit "Replaced movement requires replacement photo/material slip" callout; chapter 11 (Complete visit) — explain the difference between completion evidence and replacement evidence; Appendix C add this error message and fix; add screenshot of filled Material slip for Replaced | `User_Manual/*.md/.docx`, `build_docx.py` | Testers know the correct steps and can distinguish the two evidence types | Documentation only |

---

## 8. Prevention checks / test cases to add

| # | Check | Expected |
|---|---|---|
| 1 | Android Add material: Movement = Replaced, no Material slip attached | Submit blocked / clear validation message "Attach the replacement photo" |
| 2 | Android Add material: Movement = Replaced with photo | Attachment kind `material_slip` uploaded, `evidence_attachment_id` set on proposed movement |
| 3 | Backend: Replaced movement without evidence, approved, then complete | 422 `COMPLETION_INCOMPLETE` with `missing_fields: ["replacement_photo"]` and material detail (existing test expanded) |
| 4 | Backend: attach evidence to already-approved Replaced transaction via new F2 endpoint, then complete | 200; ticket Completed; audit/event written |
| 5 | Android Completion screen: missing replacement photo | Lists blocking part + **Attach replacement photo** action; after upload + refresh the warning disappears and Complete visit succeeds |
| 6 | Approver view of Replaced movement without evidence | Warning visible (and upload allowed) |
| 7 | Replaced movement with completion-evidence photo only (no linked material evidence) | Still blocked — confirms gates remain distinct |
| 8 | Non-owner / unrelated role tries F2 endpoint | 403 |
| 9 | Completed/Rejected/Cancelled ticket tries F2 | 409 blocked |

---

## 9. References

| Item | Location |
|---|---|
| Screenshot evidence | `Testing_bugs/WhatsApp Image 2026-12-31 at 12.35.19.jpeg` |
| Completion gate logic (all checks incl. replacement) | `backend/app/services/tickets.py:730-800` (`_completion_missing`, replacement block ~770-795) |
| Completion messages | `backend/app/services/tickets.py:722-728` (`_COMPLETION_MESSAGES`, `"replacement_photo": "Upload evidence for each replaced part."`) |
| Complete ticket service | `backend/app/services/tickets.py:968-1160` |
| Tests for the replacement gate | `backend/tests/test_completion_gates.py:49-127` (`test_replacement_without_evidence_blocks_completion`, `test_replacement_with_evidence_completes`) |
| Material evidence validation (only at creation) | `backend/app/services/inventory.py:3420-3435`; `evidence_attachment_id` set at `inventory.py:3529`; `MATERIAL_EVIDENCE_KINDS` at `inventory.py:74` |
| Android Add material screen / slip UI | `android/app/src/main/java/com/anitamedical/fieldvisit/ui/inventory/MaterialScreen.kt:491-530` |
| Android material submit / evidence id | `.../ui/inventory/MaterialViewModel.kt:126-165` |
| Android complete screen / missing warnings | `.../ui/completion/CompletionScreen.kt:288-316, 440-448`; `MISSING_LABELS` `:60-66` |
| Android completion API | `.../data/FieldRepository.kt:286-301` (`completeTicket`); `.../data/FieldApi.kt` `/v1/tickets/{id}/complete` |
| BRD requirement | `docs/Anita_Medical_Field_Service_BRD_v2.2.md` — BR-18, FR-028 (revised), FR-062 (replacement photographs separate from general visit photos) |
| Related gap analysis document | `User_Manual/Ticket_Outcome_and_Assignment_Gap_Analysis_and_Solution_v1.0.docx` (no web completion UI / assignment) |

---

## 10. Appendix — Evidence queries used

```sql
-- Ticket state
SELECT id, code, status, approval_state, job_outcome, job_outcome_reason,
       completion_notes, completed_at, created_at
  FROM tickets WHERE code = 'TKT-2026-59DF63BC';

-- Materials on the ticket
SELECT transaction_type, condition, quantity, unit, status,
       evidence_attachment_id, reason, m.code, m.name
  FROM inventory_transactions it
  LEFT JOIN materials m ON m.id = it.material_id
 WHERE it.ticket_id = 'dacc640d-84fa-4732-9574-ef3ffed98690'
 ORDER BY it.created_at;

-- Attachments on the ticket
SELECT kind, original_filename, mime, created_at
  FROM attachments
 WHERE ticket_id = 'dacc640d-84fa-4732-9574-ef3ffed98690'
 ORDER BY created_at;

-- Owner verification
SELECT result, attempts, verified_at, created_at
  FROM verification_codes
 WHERE ticket_id = 'dacc640d-84fa-4732-9574-ef3ffed98690';
```

**Backend logs (filtered):**

```text
POST /v1/tickets/dacc640d-84fa-4732-9574-ef3ffed98690/complete   422  (repeated 12 times, 06:21:31–07:04:49 UTC)
POST /v1/tickets/dacc640d-84fa-4732-9574-ef3ffed98690/complete   200  (07:08:06 UTC parts_awaited, 07:09:37 UTC under_observation)
POST /v1/inventory/transactions/637d28c2-0dc8-482f-8afd-a8c0ff7a66b4/decision  200 (06:33:30 UTC, replaced approved, no evidence)
POST /v1/tickets/dacc640d-84fa-4732-9574-ef3ffed98690/attachments 201/200 (4 completion_evidence photos; no material_slip)
```

---

## 11. Implementation status — replacement evidence upload provision (delivered 31 December 2026)

The missing provision has been implemented and verified:

| Area | Delivered change |
|---|---|
| Backend API | New `POST /v1/tickets/{ticket_id}/materials/{transaction_id}/evidence` with body `{"evidence_attachment_id": "<uuid>"}` (`MaterialEvidenceUpdate`). Service `inventory.attach_ticket_material_evidence` links an existing ticket attachment (kind `material_slip` or `other`, must belong to the ticket) to a movement while the ticket is open (`approved`/`in_progress`/`awaiting_information`) and the movement is not rejected. Records ticket event `ticket.material_evidence` and audit `inventory.evidence_attached`. Idempotency-Key required. Returns the updated `MaterialTxnOut`. Updated `docs/openapi.json` (181 ops), `architecture/api_contract_registry.json` (INV), `contracts/openapi/inv.yaml` and `architecture/route_authorization_matrix.json`. |
| Android — Complete visit | New **Replacement evidence** card on the Complete visit screen lists every `Replaced` movement without evidence (proposed or approved): material name, code, quantity/unit and status, with an **Attach replacement photo** button. The button opens the Android photo picker, uploads a `material_slip` attachment to the ticket, then calls the new backend endpoint, updates the row in place and clears the `replacement_photo` warning when no replaced parts remain. Multiple replaced parts each get their own upload row. |
| Android — Add material (prevention) | When Movement = `Replaced`, the material-slip section is relabelled **Replacement photo / material slip** with the hint "Required for a Replaced movement" and `MaterialForm.missingFields()` now requires the photo before **Submit for approval** (error: "Enter replacement photo before saving."). |
| Tests | Backend: new `backend/tests/test_material_evidence_attach.py` (6 tests: attach after approval unblocks completion; attach to proposed movement then approve; replace existing evidence; owner/manager permission; foreign attachment rejection; rejected movement/closed ticket blocked) plus existing completion gates — all pass (10/10 targeted; full suite 723 passed, 1 route-matrix test fixed by adding the route). Android: `MaterialFormTest` and `CompletionOutcomeTest` extended — `:app:testDebugUnitTest` passes. Repo checks: OpenAPI strict, contract registry, service contract generation, architecture boundaries, PII — all pass. |
| Live verification | Rebuilt backend image and installed the updated debug APK on the emulator. Opened TKT-2026-59DF63BC → Complete visit: the **Replacement evidence** card displayed *X-ray tube fuse 5A · MAT-DEMO-001 · 1 pcs · Approved* with **Attach replacement photo**. Selecting a photo uploaded it (`kind=material_slip`) and linked it to transaction `637d28c2-0dc8-482f-8afd-a8c0ff7a66b4` (`evidence_attachment_id` set); event `ticket.material_evidence` and audit recorded; the app showed "Replacement photo attached." and the warning cleared. |

**Note:** live verification linked a replacement photo to the incident ticket, so TKT-2026-59DF63BC can now be closed with **Job completed** (a reason is still required because its current outcome is `under_observation`).

*End of RCA.*
