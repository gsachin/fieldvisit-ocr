# Regression Runbook — Dashboard · Service Tickets and Service Reports

| Item | Value |
|---|---|
| Runbook ID | `RB-DASH-TICKETS` |
| Platform | Dashboard web console (`http://127.0.0.1:3000`) |
| Module | Ticket queue (`/tickets`), ticket detail (`/tickets/<id>`), manager decisions, billing mode, service report panel |
| Application-code baseline | `9bb5b8e` (2026-12-20) |
| Traces to | FR-030–FR-040 tickets, US-011/012/013, UAT-09/10/25/26 |
| Related runbooks | `runbook-dashboard-access.md`, `runbook-android-service-tickets.md`, `runbook-android-completion.md` |

## 1. What you are testing

Managers and system admins review service tickets raised from the Android app. The dashboard lets
them **approve**, **return for correction** (note required) or **reject** a pending ticket, change
the ticket's **billing mode**, and inspect visit details, materials, evidence, history and the
tagged service report (PDF download/regenerate, signed-copy upload/download, amend).

**What the dashboard does NOT do:** creating tickets, starting/completing a visit, recording
materials, or job outcomes. Those happen in the Android app. A service report exists only after a
visit has been completed through the normal completion flow (Android **Complete visit**).

## 2. Before you start

### Accounts (both have ticket access)

| Role | Account | Password |
|---|---|---|
| `system_admin` | Local Admin (`+919812345678`) | `LocalDevPassw0rd!` |
| `reporting_manager` | Reporting Manager Dev (`+919700000001`) | `ManagerDevPassw0rd!` |

`master_data_admin`, `inventory_user`, `website_admin` and `field_visitor` must **not** be able to
open `/tickets` (checked in RT-DASH-TKT-08).

### Demo tickets

Run `seed-demo --reset` from `deploy/local` (commands in `runbook-index.md` §2.1) before the
ticket-decision cases. Demo data contains:

| Ticket | Status | Centre / equipment | Summary |
|---|---|---|---|
| `TKT-DEMO-0001` | Pending approval | Sunrise Multispeciality Clinic · Anita XRay 500 | X-ray tube fails during exposure; intermittent error |
| `TKT-DEMO-0002` | In progress | Green Valley Diagnostics · Anita Ultrasound U7 | Annual preventive service and probe check |
| `TKT-DEMO-0003` | Completed | Sunrise Multispeciality Clinic · Anita XRay 500 | AMC calibration visit; completion notes and 5/5 feedback |

**Decision cases use `TKT-DEMO-0001`.** Because one decision changes its status, run
`seed-demo --reset` before repeating RT-DASH-TKT-03, -04 or -05, or use a newly raised Android
ticket.

### Service report test data (for RT-DASH-TKT-06 and -07)

Complete one ticket end-to-end from Android first: sign in as Field Visitor Dev, raise a ticket,
have it approved (Reporting Manager Dev or Local Admin), start the visit, add a material if asked,
and complete the visit with evidence and owner verification (see `runbook-android-service-tickets.md`
and `runbook-android-completion.md`). Record the ticket code. That ticket's dashboard page will show
a **Service report** panel.

---

## 3. Test cases

### RT-DASH-TKT-01 — Ticket list, default filter and status tabs (P0)

- **Role:** `system_admin` (Local Admin)
- **Steps:**
  1. Sign in and click **Tickets** in the sidebar.
  2. Confirm the page title is **Service tickets** and the subtitle reads
     **Equipment visits waiting for a manager or already in progress.**
  3. Confirm filter links: **Pending approval**, **Approved**, **In progress**, **Completed**, **All**.
     **Pending approval** must be selected by default.
  4. Confirm the pending count and that `TKT-DEMO-0001` appears under **Pending approval**.
  5. Click **In progress** → confirm `TKT-DEMO-0002`.
  6. Click **Completed** → confirm `TKT-DEMO-0003`.
  7. Click **All** → confirm all three demo tickets appear.
- **Expected result:** Filters change the list and header count; each row shows ticket code,
  centre/equipment, service type + visitor, age and status pill. Clicking a row opens
  `/tickets/<id>`.
- **Evidence:** Screenshot of the Pending approval list and one filtered list.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-TKT-02 — Ticket detail shows complete visit information (P1)

- **Role:** `system_admin` (Local Admin)
- **Precondition:** Signed in; demo data seeded.
- **Steps:**
  1. Open **Tickets** → **All** → click `TKT-DEMO-0001`.
  2. Confirm page title `TKT-DEMO-0001`, breadcrumb **Service tickets / TKT-DEMO-0001**, status
     pill **Pending approval**.
  3. In **Visit details**, verify Centre link (opens the centre page), Service purpose,
     Billing mode **Customer billable**, Equipment with nameplate thumbnail (click opens
     `/api/attachments/<id>` in a new tab if present), Raised by, dates, Owner verification.
  4. Confirm the **Visit note** callout shows
     `X-ray tube fails during exposure; centre reports intermittent error.`
  5. Confirm **Billing mode** panel has a **Ticket billing mode** select
     (Customer billable / Warranty / Contract / Internal) and **Update billing mode** button.
  6. Confirm **Materials**, **Evidence**, **Feedback**, **History** panels (empty states are fine
     when there is no data, for example **No materials recorded for this visit.**).
  7. Open the **Manager decision** panel on the right: **Manager note**, **Approve visit**,
     **Return for correction**, **Reject**.
- **Expected result:** All panels load; centre link navigates; history shows the seeded
  **Ticket created** event; manager decision form is visible only while status is
  `pending_approval`.
- **Evidence:** Screenshot of the ticket detail.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-TKT-03 — Approve a pending ticket (P0)

- **Role:** `system_admin` (Local Admin)
- **Precondition:** Demo data reset (`TKT-DEMO-0001` is Pending approval).
- **Steps:**
  1. Open `TKT-DEMO-0001`.
  2. In **Manager note**, type `Approved for breakdown visit.`
  3. Click **Approve visit**.
  4. Confirm you return to **Service tickets** with green banner **Ticket approved.**
  5. Click **Approved** filter → open `TKT-DEMO-0001`.
  6. Confirm the status pill is **Approved**; the right panel now shows a read-only decision
     summary with status, your note, **Approval state** Approved and **Decided** time.
  7. In **History**, confirm an **Approved by manager** event appears with your note.
- **Expected result:** Status changes from Pending approval to Approved; manager decision form is
  replaced by the summary; the decision note and history event are recorded.
- **Evidence:** Queue banner; ticket detail with Approved status and history.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-TKT-04 — Return for correction requires a note (P0)

- **Role:** `system_admin` (Local Admin)
- **Precondition:** Demo data reset (`TKT-DEMO-0001` is Pending approval).
- **Steps:**
  1. Open `TKT-DEMO-0001`.
  2. Leave **Manager note** empty and click **Return for correction**.
  3. Confirm a red banner appears on the ticket page:
     **Add a note explaining what needs correction.**
  4. Confirm the ticket is still **Pending approval** and the decision form is still shown.
  5. Type `Add a clear fault description and photo of the error.` in **Manager note** and click
     **Return for correction**.
  6. Confirm you return to the list with green banner **Ticket returned for correction.**
  7. Click **All** → open `TKT-DEMO-0001`. Confirm the status pill reads **Awaiting Information**,
     the right panel shows the read-only decision summary (no decision buttons) with your note.
  8. Confirm the **History** shows **Returned for correction** with your note.
- **Expected result:** Empty note is rejected with the exact message; a note allows the return;
  the ticket becomes Awaiting Information and cannot be decided again from the UI.
- **Evidence:** Error banner; returned ticket detail with history.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-TKT-05 — Reject a pending ticket (P1)

- **Role:** `system_admin` (Local Admin)
- **Precondition:** Demo data reset (`TKT-DEMO-0001` is Pending approval).
- **Steps:**
  1. Open `TKT-DEMO-0001`.
  2. Type a manager note (optional) and click **Reject**.
  3. Confirm green banner **Ticket rejected.** on the list.
  4. Open **All** → `TKT-DEMO-0001`: status pill **Rejected**, read-only decision summary, history
     shows **Rejected by manager**.
- **Expected result:** Ticket status becomes Rejected; no further decision buttons are shown.
- **Evidence:** Ticket detail after rejection.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-TKT-06 — Change ticket billing mode (P1)

- **Role:** `system_admin` (Local Admin) — also `reporting_manager` can do this
- **Precondition:** Demo data seeded; `TKT-DEMO-0002` exists (In progress).
- **Steps:**
  1. Open **Tickets → In progress → TKT-DEMO-0002**.
  2. In **Billing mode**, note the current value (default **Customer billable**).
  3. Open the **Ticket billing mode** select and choose **Warranty**.
  4. Click **Update billing mode**.
  5. Confirm a green banner:
     **Ticket billing mode updated. The change is recorded in the audit trail and ticket history.**
  6. Confirm the **Visit details** field **Billing mode** now shows **Warranty**.
  7. Scroll to **History** and confirm a **Billing mode changed** event.
  8. Repeat and set it back to **Customer billable** so later material tests are unaffected.
- **Expected result:** Billing mode changes and persists; success banner and history event are
  shown; the audit trail records the change.
- **Evidence:** Banner + Visit details showing Warranty; History event.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-TKT-07 — Completed demo ticket shows completion notes and feedback (P1)

- **Role:** `system_admin` (Local Admin)
- **Precondition:** Demo data seeded.
- **Steps:**
  1. Open **Tickets → Completed → TKT-DEMO-0003**.
  2. Confirm **Completion notes** panel shows
     `Calibration completed; tube alignment checked.`
  3. Confirm **Feedback** panel shows
     `Rated 5 out of 5 — Quick and clear service.`
  4. Confirm **History** includes **Approved by manager**, **Status changed** / **Visit completed**.
- **Expected result:** Completion notes and feedback read correctly (em dash `—` between rating and
  comment); completed ticket has no manager decision buttons.
- **Evidence:** Screenshot of the panels.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-TKT-08 — Ticket access is limited to ticket approver roles (P0)

- **Role:** see steps
- **Steps:**
  1. Sign in as `master_data_admin` and open `/tickets` directly.
  2. Sign in as `inventory_user` and open `/tickets` directly.
  3. Sign in as `field_visitor` and open `/tickets` directly.
  4. Sign in as `reporting_manager` and confirm **Tickets** appears in the sidebar and opens.
- **Expected result:** Steps 1–3 show the **No access** page; step 4 opens **Service tickets**
  (showing tickets visible to the manager's scope).
- **Evidence:** Screenshot of one denial and the manager list.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-TKT-09 — Service report: panel, PDF download and regenerate (P0)

- **Role:** `system_admin` (Local Admin) or `reporting_manager`
- **Precondition:** A ticket has been completed through Android **Complete visit** (so a service
  report exists — see §2 "Service report test data"). Record its ticket code.
- **Steps:**
  1. Open **Tickets → Completed** → click that ticket code.
  2. Confirm a **Service report** panel appears with the report number and
     `PDF <status>` in the panel header.
  3. Read the rows: **Service Report No.**, **PDF template**, **PDF generated**, **Signed copy**.
  4. If the button **Download PDF** is shown, click it. Otherwise click **Generate PDF** first.
  5. If the status was not ready, after generation click **Download PDF**.
  6. Click **Regenerate PDF** (or **Generate PDF** if status was not ready).
- **Expected result:**
  - The panel loads with a report number and version details.
  - **Download PDF** opens/downloads a PDF without an error banner.
  - **Generate/Regenerate PDF** succeeds, refreshes the page and updates **PDF generated**;
    a green error-free page remains (no red banner).
- **Evidence:** Service report panel before/after; downloaded PDF file name.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-TKT-10 — Service report: signed-copy upload and download (P1)

- **Role:** `system_admin` (Local Admin)
- **Precondition:** Same completed ticket as RT-DASH-TKT-09. Have a small synthetic image or PDF
  file ready (for example a renamed screenshot `signed-test.pdf` or any test image).
- **Steps:**
  1. Open the ticket detail and find **Service report**.
  2. Without choosing a file, click **Upload signed copy**.
  3. Confirm a red banner **Choose the signed report scan to upload.**
  4. Choose your test file in **Signed customer copy (scan/photo)** and click **Upload signed copy**.
  5. Confirm the page reloads with **Signed copy** now showing a date/time and a button
     **Download signed copy** appears.
  6. Click **Download signed copy**.
- **Expected result:** Empty upload gives the exact error; a valid image/PDF upload succeeds,
  records the uploaded timestamp, and download returns the same file type without error.
- **Evidence:** Timestamp after upload; downloaded file.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-TKT-11 — Service report: amend creates a new version (P1)

- **Role:** `system_admin` (Local Admin)
- **Precondition:** Same completed ticket as RT-DASH-TKT-09. Note the current version shown in
  the amend label (for example `Amend report (v1 → keeps <report number>)`).
- **Steps:**
  1. In **Service report**, leave **Amend report**'s reason empty and click **Amend report**.
  2. Confirm a red banner **Give a reason for the amendment.**
  3. Enter reason `Corrected completion notes after customer call.` and optional corrected notes
     `Rechecked tube alignment; no further fault.`.
  4. Click **Amend report**.
  5. Confirm the page reloads without error and the report shows the next version (v1 → v2) with
     the same report number; **PDF generated** updates.
- **Expected result:** Empty reason is rejected; a valid amendment increments the report version,
  keeps the report number, and regenerates the PDF.
- **Evidence:** Error banner; panel showing new version.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-TKT-12 — Manager sees only tickets in their scope (P1)

- **Role:** `reporting_manager` (Reporting Manager Dev)
- **Precondition:** Team fixture from `runbook-index.md` §2.3 is set up; a ticket has been raised
  in Android by **Field Visitor Dev** (see `runbook-android-service-tickets.md`), and it is
  Pending approval.
- **Steps:**
  1. Sign in as Reporting Manager Dev, open **Tickets**.
  2. Confirm the new ticket raised by Field Visitor Dev appears in **Pending approval**.
  3. Confirm demo tickets assigned to Local Admin do **not** appear for this manager unless
     Field Visitor Dev is their team member/visitor.
  4. Open the new ticket and approve or return it using the steps above.
- **Expected result:** The team ticket is visible and decidable by its assigned manager; tickets
  outside the manager's assigned/team scope are not listed.
- **Evidence:** Ticket list showing the team ticket; decision result.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-TKT-13 — Out-of-scope service report downloads are denied (P0)

- **Role:** `reporting_manager` (Reporting Manager Dev), with `system_admin` for setup
- **Precondition:** The test lead prepares two completed tickets with generated PDFs: one for a
  member of Reporting Manager Dev's team (in-scope positive control) and one for a field user in a
  different team (out-of-scope case). Provision the second synthetic field account using the
  local setup process in `runbook-index.md` §2.2 (the dashboard user form does not set passwords);
  create a second team in **Teams**, make Local Admin its manager, and assign that field user in
  **Users**. Complete tickets using the Android service-ticket and completion runbooks. For the
  signed-copy check, upload a synthetic signed copy to the out-of-scope ticket. Keep a separate
  private browser window signed in as Local Admin for URL capture.
- **Steps:**
  1. In the Local Admin window, open the completed out-of-scope ticket and locate **Download PDF**.
     Right-click it and choose **Copy link address**. If testing signed copy, also copy the
     **Download signed copy** link after uploading the synthetic signed copy.
  2. In a separate private window signed in as Reporting Manager Dev, open the in-scope completed
     ticket and click **Download PDF**. Confirm that PDF opens/downloads successfully (positive
     control).
  3. Paste the copied out-of-scope PDF URL into the address bar and press Enter. Repeat with the
     signed-copy URL when prepared.
  4. Record the browser response/status. Confirm no PDF or signed-copy file is displayed or
    downloaded.
- **Expected result:** The in-scope positive control is available; requests for the other team's
  report files are denied (for example 403/404) and return no file content. A denial must not
  expose report bytes or redirect to an unrestricted download.
- **Evidence:** In-scope success; out-of-scope URL and denial/status without file content.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-TKT-14 — Out-of-scope evidence attachment is denied (P0)

- **Role:** `reporting_manager` (Reporting Manager Dev), with `system_admin` for setup
- **Precondition:** Use the out-of-scope completed ticket prepared for RT-DASH-TKT-13. It must
  have a nameplate or evidence attachment. Keep a separate private browser window signed in as
  Local Admin and a manager window signed in as Reporting Manager Dev.
- **Steps:**
  1. In the Local Admin window, open the ticket and click the nameplate/evidence thumbnail to
     open the image. Copy the resulting `/api/attachments/<id>` URL from the address bar.
  2. In the separate window, sign in as Reporting Manager Dev and paste the copied attachment URL
     into the address bar.
  3. Press Enter and record the browser response/status. Confirm the image is not displayed or
    downloaded.
- **Expected result:** The out-of-scope attachment request is denied (for example 403/404) and
  returns no image/file content. The denial must not disclose whether the attachment exists beyond
  the application's normal error response.
- **Evidence:** Attachment URL and denial/status without file content.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

---

## 4. Known limitations / do not report

- The dashboard cannot **create**, **start**, **complete** or **assign** tickets. There is no
  assignment/reassignment UI.
- Job outcomes (`complete`, `parts_awaited`, `under_observation`, `incomplete`) are set only in
  the Android completion screen; the dashboard shows them read-only when present.
- The dashboard does not expose the **service report version history list** (backend
  `GET /tickets/{id}/service-report/versions` exists but no UI).
- Service report contract fields for signatures/replacement photos are not part of this UI; only
  report metadata, PDF, signed copy and amend are present.
- Ticket reject does not require a note in the backend; only **Return for correction** requires it.
- The seeded completed ticket `TKT-DEMO-0003` has no service report because it is seeded directly;
  use a ticket completed through the Android flow to test the service report panel.
- Evidence thumbnails and downloaded PDFs are served through dashboard BFF proxy routes. Their
  record-level access is tested in RT-DASH-TKT-13 and -14; do not retry an out-of-scope URL with
  another role except the designated Local Admin setup account.

## 5. Sign-off

| Tester | Date | Build/commit | Passed | Failed | Blocked | Notes |
|---|---|---|---|---|---|---|
| | | | | | | |
