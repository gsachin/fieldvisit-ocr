# Regression Runbook — Android · Visit Completion, Owner Verification, Service Report and Feedback

| Item | Value |
|---|---|
| Runbook ID | `RB-AND-COMPLETION` |
| Platform | Anita Field Visit Android app |
| Module | Complete visit (`ticket/<id>/complete`), outcomes, completion evidence, owner verification code, service report (`ticket/<id>/service-report`), feedback |
| Application-code baseline | `9bb5b8e` (2026-12-20) |
| Traces to | US-011–US-013, FR completion/service report, UAT-09/10/25/26 |
| Related runbooks | `runbook-android-service-tickets.md`, `runbook-dashboard-tickets.md` |

## 1. What you are testing

When a ticket is **In progress**, the engineer closes it from **Complete visit**:

- **Job completed** — runs the full completion gate (completion notes, at least one completion
  evidence photo, **owner verification code** verified with the centre contact, all material
  movements approved/rejected, replacement photo for any replaced part, manager approval). On
  success the ticket becomes **Completed**, a service report is generated automatically and
  feedback becomes available.
- **Parts awaited / Under observation / Incomplete** — records a non-complete outcome; the ticket
  **stays open** (In progress) for follow-up and notifies the manager. Evidence and verification
  are not required for these outcomes.
- **Service report** — view metadata, generate/view the PDF, view pages in-app or open in a PDF
  app, and upload/replace the signed customer copy.
- **Feedback** — after completion, rate the visit 1–5 and add a comment.

## 2. Before you start

### Accounts and precondition

| Role | Account | Password |
|---|---|---|
| `field_visitor` | Field Visitor Dev (`+919876543210`) | `FieldDevPassw0rd!` |
| `reporting_manager` | Reporting Manager Dev (`+919700000001`) | `ManagerDevPassw0rd!` (approve ticket if needed) |

- Team fixture set up (`runbook-index.md` §2.3).
- Have an **In progress** ticket raised by Field Visitor Dev, with no proposed materials, or
  ensure every proposed material is approved/rejected on the dashboard before the complete case.
  If needed, complete `runbook-android-service-tickets.md` RT-AND-SVC-08 first.
- Have a small synthetic JPEG/PNG image on the device for completion evidence.
- **Owner verification code delivery in local dev:** the local environment uses the dev delivery
  channel. Depending on configuration the app may show the 6-digit code on screen (shown once),
  or send it to the masked centre contact (test lead can read it from the backend
  `dispatch-notifications` log). Ask the test lead which mode is active before
  RT-AND-CMP-04. The centre contact phone is the centre's recorded phone from the demo data
  (synthetic).

---

## 3. Test cases

### RT-AND-CMP-01 — Complete visit screen and outcome options (P0)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Precondition:** Signed in with an **In progress** ticket.
- **Steps:**
  1. Open **My tickets** → the in-progress ticket → tap **Complete visit**.
  2. Confirm screen title **Complete visit**, subtitle is the ticket code.
  3. Confirm **Visit** card shows Centre, Service, Equipment, **Owner verification**.
  4. Confirm **Visit outcome** card lists four radio options with helper text:
     - **Job completed** — *Finish the job — evidence and owner code required.*
     - **Parts awaited** — *Waiting for a part; the ticket stays open.*
     - **Under observation** — *Monitoring after the visit; the ticket stays open.*
     - **Incomplete** — *The job could not be finished; the ticket stays open.*
  5. With **Job completed** selected confirm the description
     **The job is finished. The completion checks below must pass.** and sections
     **Completion evidence** (**Attach completion photo**) and **Owner verification** are shown.
  6. Confirm the **Completion notes** field (label **Completion notes**, supporting text
     **Describe the work, checks and any follow-up.**) and button **Complete visit**.
  7. Tap each non-complete option and confirm:
     - **Completion evidence** and **Owner verification** cards disappear and the note
       **Evidence and owner verification are not required for this outcome.** appears.
     - A **Reason** field appears (**Reason** for Parts awaited/Incomplete, **Reason (optional)**
       for Under observation); **Follow-up date** appears for Parts awaited (optional) and Under
       observation (required).
     - The notes label becomes **Visit notes** and the button **Record outcome**; the helper text
       says **Recording an outcome keeps this ticket open. Your manager is notified.**
  8. Select **Job completed** again before leaving.
- **Expected result:** All four outcomes and their conditional fields render correctly; the
  complete outcome shows the gate sections; non-complete outcomes hide evidence/verification.
- **Evidence:** Screenshot of complete and one non-complete outcome state.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-CMP-02 — Non-complete outcome validation and record (P0/P1)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Precondition:** An **In progress** ticket with **no** proposed materials (or all decided).
- **Steps:**
  1. Open **Complete visit**. Select **Parts awaited**.
  2. Leave **Reason** empty and **Visit notes** empty; tap **Record outcome**.
  3. Confirm warning **Add completion notes describing the work.**
  4. Enter **Visit notes** `Awaiting replacement fuse from central store.`; leave reason empty;
     tap **Record outcome**. Confirm warning
     **Give a reason for this outcome. Your manager will see it.**
  5. Enter **Reason** `Fuse out of stock; part ordered.`; optionally choose **Follow-up date**
     (the button says **Choose follow-up date**, opens a date picker with **OK**/**Cancel**).
  6. Tap **Record outcome**.
  7. Confirm the screen returns to the ticket detail; status is still **In progress**; the detail
     shows **Outcome** `Parts awaited`, **Outcome reason** `Fuse out of stock; part ordered.` and
     the follow-up date if chosen; **Complete visit** is still available.
  8. Optional variant: select **Under observation**, fill notes, leave follow-up date unchosen,
     tap **Record outcome**; confirm warning
     **Choose a follow-up date for under observation.** Then choose a date and record.
- **Expected result:** Notes ≥3 characters are always required; Parts awaited/Incomplete require
  a reason; Under observation requires a follow-up date; recording a non-complete outcome keeps
  the ticket open, shows the outcome on the ticket, and notifies the manager.
- **Evidence:** Validation warning; ticket detail with outcome/reason/follow-up.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-CMP-03 — Completion gate blocks missing evidence and verification (P0)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Precondition:** An **In progress** ticket with manager approval and no pending (proposed)
  material movements; **no** completion evidence uploaded and owner not verified.
- **Steps:**
  1. Open **Complete visit** with **Job completed** selected.
  2. Leave **Completion notes** empty and tap **Complete visit**.
     Confirm warning **Add completion notes describing the work.**
  3. Enter **Completion notes** `Completed regression service; all checks passed.`
     (do **not** attach evidence, do **not** verify owner) and tap **Complete visit**.
  4. Confirm a warning/error appears and the screen shows what is still required, including
     **Still required: completion evidence, owner code verification** (or an equivalent
     server message listing missing completion checks).
  5. Confirm the ticket is **not** completed (still In progress on the ticket detail if you go back).
- **Expected result:** The server-side completion gate rejects completion and the app lists the
  missing items (`completion notes`, `completion evidence`, `owner code verification`,
  `material approvals`, `replacement photo`, `manager approval`). Nothing is marked completed.
- **Evidence:** Validation warning; **Still required** banner.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-CMP-04 — Attach completion evidence and verify owner code (P0)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Precondition:** Same ticket; small test image on device; know local code delivery mode (§2).
- **Steps:**
  1. On **Complete visit** (Job completed), in **Completion evidence** tap
     **Attach completion photo**. Allow photo access if prompted and select a test image.
  2. Confirm the text changes to **Uploading evidence…** and then **Evidence attached.**, and
     the button becomes **Replace photo**.
  3. In **Owner verification**, confirm the initial guidance and button **Get owner code**.
  4. Tap **Get owner code**.
  5. Depending on delivery mode, confirm one of:
     - A 6-digit code is displayed (shown once) with text
       **Show this code to the centre owner, then enter it below.** and
       **Expires <time>**, and button **Get a new code**; or
     - Text **A six-digit code is being sent to the centre contact ending <last digits>. Ask them
       to read it to you, then enter it below.** with **Delivery: <status>** and
       **Check code delivery** / **Request a new code** (when failed/expired).
  6. If the code was sent to the contact, obtain the code from the test lead (backend log) or
     tap **Check code delivery** to refresh status.
  7. In **Owner code** (placeholder `6 digits`), type a wrong 6-digit value (e.g. `000000`)
     — note only digits are accepted and max 6 digits. Tap **Verify code**.
  8. Confirm an error banner appears and the owner is not verified.
  9. Enter the correct 6-digit code and tap **Verify code**.
  10. Confirm the card shows **Owner verified.** and the **Visit** card's Owner verification
      changes to **Verified** (or verification status updates).
- **Expected result:** Completion photo uploads successfully; issuing produces a code or masked
  delivery; the code field accepts only 6 digits; a wrong code shows an error; the correct code
  verifies the owner. (In local dev, re-issuing shows **Get new code**; an old code should no
  longer verify.)
- **Evidence:** Evidence attached; issued code/delivery state (mask code digits in screenshots if
  required by your test lead); Owner verified.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-CMP-05 — Complete the visit successfully (P0)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Precondition:** Ticket has manager approval, all material movements approved/rejected (and a
  replacement photo if a `replaced` movement exists), completion evidence attached (RT-AND-CMP-04),
  owner verified (RT-AND-CMP-04), and valid completion notes.
- **Steps:**
  1. On **Complete visit** (Job completed) confirm **Completion notes** contains your notes
     (e.g. `Completed regression service; all checks passed.`).
  2. Tap **Complete visit**.
  3. Wait for the request to finish.
  4. Confirm you return to the ticket detail; status is **Completed**.
  5. Confirm the ticket detail now shows **Outcome** `Complete` (if shown), **Completion notes**,
     **Completion evidence** in evidence attachments (or the evidence panel), and cards
     **Service report** (**View service report**) and **Feedback**.
  6. Check **History** includes the completion event.
  7. On the dashboard (`runbook-dashboard-tickets.md`), open the ticket: status Completed and a
     **Service report** panel is present.
- **Expected result:** Completion succeeds only when all gates pass; ticket becomes Completed;
  service report is created automatically; the dashboard reflects the completed state.
- **Evidence:** Completed ticket detail; dashboard service report panel.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-CMP-06 — Service report: metadata, generate/view PDF and signed copy (P1)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Precondition:** Ticket is **Completed** (from RT-AND-CMP-05).
- **Steps:**
  1. On the completed ticket tap **View service report**.
  2. Confirm screen title **Service report**, subtitle the report number.
  3. Confirm the **Report** card shows **Report number**, **Version** `v1`, **Status**,
     **PDF** status (`Ready`, `Pending generation` or `Not generated`), **Template** (if any),
     **Generated** timestamp, **Signed copy** `Not uploaded`.
  4. In **Signed customer copy** confirm the text
     **No signed copy on file yet. Upload the customer's signed scan or PDF.** and button
     **Upload signed copy**.
  5. If **PDF** is `Ready`, tap **View PDF**; wait for rendering (spinner + **Rendering PDF…**).
     Confirm pages render as images with labels **Page 1 of N** and a button
     **Open in PDF app** appears (if a PDF viewer is installed it opens; otherwise an explanatory
     error is shown). If PDF is not ready, tap **Generate PDF**, then **View PDF**.
  6. Tap **Upload signed copy**, choose a small image or PDF file; confirm button shows
     **Uploading…** then changes to **Replace signed copy**, and **Signed copy** shows a timestamp.
  7. Confirm the note
     **The file goes through the same virus and content checks as other evidence.**
  8. Optional: tap **Replace signed copy** and upload another file; confirm timestamp updates.
- **Expected result:** Metadata is populated; generating/viewing the PDF renders pages or offers
  opening in a PDF app; signed-copy upload works for image/PDF and can be replaced.
- **Evidence:** Report metadata; rendered page; signed-copy timestamp.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-CMP-07 — Post-completion feedback (P1)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Precondition:** Completed ticket with no feedback yet.
- **Steps:**
  1. On the completed ticket detail, find the **Feedback** card showing
     **Ask the centre contact how the visit went.**
  2. Tap score `4`; enter **Comment (optional)** `Punctual and clear service.`
  3. Confirm **Send feedback** is enabled (it is disabled until a score 1–5 is selected).
  4. Tap **Send feedback**.
  5. Confirm the card shows **Rated 4 out of 5** and the comment
     `Punctual and clear service.`
  6. Reopen the ticket from **My tickets** and confirm the rating/comment persists; check the
     dashboard ticket detail **Feedback** panel shows the same.
- **Expected result:** Feedback is recorded once, persisted, and visible on the dashboard.
- **Evidence:** Feedback card before/after; dashboard Feedback panel.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

---

## 4. Known limitations / do not report

- Non-complete outcomes (`parts_awaited`, `under_observation`, `incomplete`) keep the ticket in
  progress; the ticket can be completed later (or another outcome recorded). This is intended.
- In local dev, owner-code SMS is not sent; the code may be shown on screen (delivery
  `show_to_owner`) or logged by the dev notification channel. Real SMS delivery is a production
  configuration item.
- The verification code is shown once and expires; re-issuing invalidates the old code. Repeated
  wrong attempts can lock the code — request a new code, do not file the lock as a defect.
- Completion requires **all material transactions** on the ticket to be approved or rejected; if a
  material proposal is still pending, approval on the dashboard is required first.
- A `replaced` material requires a replacement photo before completion (server gate).
- The service report page in the app does not expose version history or amend; use the dashboard
  service report panel (`runbook-dashboard-tickets.md`) for regenerate/signed-copy/amend.
- Owner verification recorded in the service report is evidence of the visit, not a legally valid
  e-signature.
- Feedback can be submitted only once per ticket after completion.

## 5. Sign-off

| Tester | Device/emulator | Date | Build | Passed | Failed | Blocked | Notes |
|---|---|---|---|---|---|---|---|
| | | | | | | | |
