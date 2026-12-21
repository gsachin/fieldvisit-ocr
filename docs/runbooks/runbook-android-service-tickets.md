# Regression Runbook — Android · Service Centres, Equipment and Tickets

| Item | Value |
|---|---|
| Runbook ID | `RB-AND-SERVICE` |
| Platform | Anita Field Visit Android app |
| Module | Approved-centre search, installed equipment + nameplate capture, new service ticket, My tickets / Ticket queue, ticket detail, manager decision, start visit |
| Application-code baseline | `9bb5b8e` (2026-12-20) |
| Traces to | FR-025–FR-035 equipment/tickets, US-001–US-004, UAT-01…07 |
| Related runbooks | `runbook-android-access.md`, `runbook-android-materials.md`, `runbook-dashboard-tickets.md` |

## 1. What you are testing

A field engineer searches for an **approved centre**, adds an **installed equipment** record
(nameplate photo/OCR or manual entry, optionally matched to an approved model or typed as
free text), raises a **service ticket** with a service purpose and optional location, and opens the
ticket to **start the visit**. A manager (`reporting_manager` or `system_admin`) sees their queue
and can **approve**, **return for correction** or **reject** a pending ticket in the app.

> Ticket approval routing: a ticket raised by a field user goes to that user's team manager.
> Complete the one-time **team fixture** in `runbook-index.md` §2.3 before testing manager
> decisions: Reporting Manager Dev is manager of `Regression Team`, and Field Visitor Dev is a
> member of it.

## 2. Before you start

### Accounts

| Role | Account | Password | Used for |
|---|---|---|---|
| `field_visitor` | Field Visitor Dev (`+919876543210`) | `FieldDevPassw0rd!` | Create equipment/tickets, start visit |
| `reporting_manager` | Reporting Manager Dev (`+919700000001`) | `ManagerDevPassw0rd!` | Manager decision in app (Ticket queue) |

### Test data

- Run `seed-demo --reset` (see `runbook-index.md` §2.1). Demo centres include
  **Sunrise Multispeciality Clinic** (`CTR-DEMO-001`) with equipment **Anita XRay 500**.
- Complete the team fixture (`runbook-index.md` §2.3).
- Use synthetic serial/asset values such as `REG-SN-001`, `REG-ASSET-01`.

### Camera vs manual entry

Nameplate capture uses the same camera screen as centre capture. If automatic extraction is not
available, deny camera permission to reach **Enter details manually**, or type the details on the
**Confirm equipment** screen after using Gallery. Both paths end at **Confirm equipment**.

---

## 3. Test cases

### RT-AND-SVC-01 — Home entry and approved-centre search (P0)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Steps:**
  1. On the home screen confirm the cards/buttons **Capture a centre**, **Start a service ticket**,
     **My tickets**, **My proposals**.
  2. Tap **Start a service ticket**.
  3. Confirm screen title **Service visit**, subtitle **Choose an approved centre**, field
     **Search centre** (placeholder **Name, phone or town**) and **Search** button.
  4. Type `Sunrise` and tap **Search**. Confirm **Sunrise Multispeciality Clinic** appears with
     address summary and phones.
  5. Type `zzzz-no-centre` and tap **Search**. Confirm the message
     **No approved centres matched. Try another name, or ask the master-data team to approve the
     centre first.**
  6. Clear and search `Sunrise`; tap the centre card.
  7. On the centre screen confirm title is the centre name, subtitle the address summary, section
     **Approved centre** with name/address/phones/services, section **Installed equipment**,
     **Add equipment** link, and button **Create a ticket without equipment**.
  8. Confirm demo equipment cards (for example **Anita XRay 500**) each have a **Start service
     ticket** button.
- **Expected result:** Approved-centre search only returns approved centres; no-match shows the
  explanatory message; opening a centre shows its master details and installed equipment.
- **Evidence:** Search result and centre screen screenshots.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-SVC-02 — Capture and save equipment with catalogue model link (P0)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Precondition:** On a centre screen (for example Sunrise Multispeciality Clinic).
- **Steps:**
  1. Tap **Add equipment**.
  2. Confirm the capture screen shows title **Capture nameplate**, subtitle
     **Serial tag or manufacturer plate**, frame label **NAMEPLATE**,
     **Place the nameplate inside the frame**, **Keep the make, model and serial number readable.**
  3. Either capture/select a nameplate photo (Gallery/shutter) or use **Enter details manually**
     from the camera-permission screen.
  4. Confirm the **Confirm equipment** screen opens with title **Confirm equipment**, subtitle
     **Check the nameplate before saving**; fields **Make**, **Model**, **Serial number**,
     **Asset reference (optional)**, and the **Approved model master** card with **Search models**
     (placeholder **Name or product code**) and **Find**.
  5. Before filling all required fields, tap **Save equipment**; confirm the warning
     **Enter make, model, serial number before saving.** and no save happens.
  6. Fill **Make** `Anita`, **Serial number** `REG-SN-001`, **Asset reference** `REG-ASSET-01`.
  7. In **Search models** type `XRay`, tap **Find**; tap the result
     **Anita XRay 500 · Anita Medical · MDL-DEMO-001**. Confirm **Make** becomes `Anita Medical`,
     **Model** fills with `Anita XRay 500` and supporting text
     **Matched to Anita XRay 500 · MDL-DEMO-001**.
  8. Tap **Save equipment**.
  9. Confirm you return to the centre screen and the new equipment card shows the model/name,
     `Anita Medical · S/N REG-SN-001 · Asset REG-ASSET-01` and a **Start service ticket** button.
- **Expected result:** Equipment is saved against the centre; catalogue model link fills model
  details; missing make/model/serial blocks save with the listed message.
- **Evidence:** Confirm equipment screen; new equipment card.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-SVC-03 — Save equipment with free-text model (pending review) (P1)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Precondition:** On a centre screen with equipment.
- **Steps:**
  1. Tap **Add equipment** → manual entry path (or capture).
  2. On **Confirm equipment**, fill **Make** `Regression`, **Model** `REG Free Text Model 9000`,
     **Serial number** `REG-SN-002`; do **not** select a model from **Approved model master**.
  3. Tap **Save equipment**.
  4. Confirm you return to the centre screen; the equipment card shows
     `REG Free Text Model 9000`, details line with make/serial, and the label
     **Model pending review**.
  5. (Cross-platform) On the dashboard sign in as Master Data Admin Dev → **Model review**; the
     new equipment appears in the pending queue (`runbook-dashboard-admin.md` RT-DASH-ADM-06).
- **Expected result:** Free-text equipment saves and is visibly marked **Model pending review**;
  it appears in the dashboard model review queue.
- **Evidence:** Equipment card with **Model pending review**.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-SVC-04 — Create a service ticket (P0)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Precondition:** On the centre screen; the team fixture is set up (so your manager is
  Reporting Manager Dev).
- **Steps:**
  1. On an equipment card (or via **Create a ticket without equipment**) tap
     **Start service ticket**.
  2. Confirm title **New service ticket**, subtitle centre name, **Visit** card with Centre and
     Equipment (or **No equipment selected**), **Service purpose** card with service-type chips
     (including AMC, Breakdown, Preventive), field **What is the visit for? (optional)**, and
     **Location** card.
  3. Select a service purpose (for example **AMC**). Confirm the hint says either
     **This purpose needs manager approval before work starts.** or
     **This purpose does not need approval.**
  4. In **What is the visit for? (optional)** type
     `Regression ticket: check output and safety.`
  5. In **Location** tap **Add current location** (optional; allow permission if prompted).
     Confirm either a captured location label and **Update location** button, or an error message
     (acceptable on emulator without location).
  6. Confirm **Create service ticket** is enabled while a purpose is selected.
  7. Tap **Create service ticket**.
  8. Wait; confirm the ticket detail screen opens with a ticket code (for example `TKT-…`),
     status **Pending approval** (or **Approved** if the purpose needs no approval), centre,
     service purpose, equipment and visit note.
- **Expected result:** One ticket is created and opens its detail screen. For an approval-required
  purpose the status is **Pending approval** and the field user sees the text
  **Waiting for a manager to approve this visit. Work can start after approval.** (no decision
  buttons for the field user).
- **Evidence:** New service ticket form; created ticket detail.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-SVC-05 — My tickets list and ticket detail sections (P1)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Steps:**
  1. Return to the home screen (back arrow(s)) and tap **My tickets**.
  2. Confirm the screen title is **My tickets**, subtitle **Service visits you have raised**, with
     **Refresh** in the top bar.
  3. Confirm your new ticket appears as a card (code, status, centre, service) along with the
     older tickets you raised.
  4. Tap your new ticket. Confirm the detail screen shows the header code/status, info rows
     **Centre**, **Service**, **Equipment**, **Raised by**, **Owner verification**, **Visit note**,
     **Raised**; **Materials** card (**No materials recorded for this visit.** or list), and
     **History** section with events (for example ticket created).
  5. Confirm the buttons visible match the status:
     - Pending approval + field user: **Waiting for a manager to approve this visit…** (no buttons).
     - Approved: **Start visit**.
     - In progress: **Complete visit**, Materials **Add** link, **View quotations** card.
     - Completed: **View service report** and **Feedback** card.
- **Expected result:** The list shows only tickets in your scope; the detail screen shows accurate
  fields and status-appropriate actions.
- **Evidence:** My tickets list; ticket detail.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-SVC-06 — Manager decision in the app: approve (P0)

- **Role:** `reporting_manager` (Reporting Manager Dev)
- **Precondition:** Team fixture set up; a ticket raised by Field Visitor Dev is **Pending
  approval** (from RT-AND-SVC-04). Signed in as Reporting Manager Dev.
- **Steps:**
  1. From home tap **My tickets**. Because this account has an approver role, confirm the screen
     title is **Ticket queue** with subtitle **Tickets across the field team**.
  2. Confirm the Field Visitor Dev ticket appears in the list (manager's team/assigned scope).
  3. Open the ticket. Confirm the **Manager decision** card shows **Comment (optional)**,
     **Approve visit**, **Return for correction**, **Reject ticket**.
  4. In **Comment (optional)** type `Approved — proceed with the visit.`
  5. Tap **Approve visit**.
  6. Confirm the status changes to **Approved**, the decision card is gone, and **Start visit**
     appears.
  7. Check **History** for the approval event with your comment.
- **Expected result:** The manager sees team tickets and can approve a pending ticket in the app;
  the ticket status and history update; subsequent actions become available.
- **Evidence:** Ticket queue; approved ticket detail.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-SVC-07 — Manager returns or rejects a pending ticket (P1)

- **Role:** `reporting_manager` (Reporting Manager Dev)
- **Precondition:** At least one pending ticket raised by Field Visitor Dev that is **not** the
  ticket you just approved (raise a second ticket as Field Visitor Dev following RT-AND-SVC-04).
- **Steps:**
  1. As Reporting Manager Dev open **My tickets → Ticket queue** and open the pending ticket.
  2. Enter comment `Please add the exact fault code.` and tap **Return for correction**.
  3. Confirm the ticket status becomes **Awaiting information** and the decision card is replaced
     by the waiting/decision text.
  4. Raise a third ticket as Field Visitor Dev (pending approval). Open it as Reporting Manager
     Dev, type a comment `Duplicate ticket.` and tap **Reject ticket**.
  5. Confirm status becomes **Rejected**.
- **Expected result:** Return moves the ticket to Awaiting information; Reject moves it to Rejected;
  the field user sees the outcome/comment in the ticket detail and history.
- **Evidence:** Returned and rejected ticket details.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-SVC-08 — Start visit (P0)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Precondition:** An **Approved** ticket raised by Field Visitor Dev (from RT-AND-SVC-06).
- **Steps:**
  1. Sign in as Field Visitor Dev; open **My tickets** → the approved ticket.
  2. Tap **Start visit**.
  3. Confirm the status changes to **In progress**.
  4. Confirm the **Complete visit** button appears; the **Materials** card now shows an **Add**
     action; the **Commercial** card with **View quotations** appears.
  5. Confirm **History** shows the start/status event.
- **Expected result:** The visit starts, ticket becomes In progress, and material/completion/
  quotation actions become available.
- **Evidence:** In-progress ticket detail.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-SVC-09 — Field user cannot decide tickets (P1)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Steps:**
  1. Sign in as Field Visitor Dev and raise or open a **Pending approval** ticket (yours).
  2. Confirm the ticket detail does **not** show **Approve visit**, **Return for correction** or
     **Reject ticket**; it shows the waiting message instead.
  3. Confirm the list screen title is **My tickets** (not **Ticket queue**).
- **Expected result:** The manager decision card is shown only to approver roles; the field user
  sees a read-only waiting state.
- **Evidence:** Pending ticket detail as field visitor.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-SVC-10 — Master-data role cannot decide a ticket (P1, role-mismatch check)

- **Role:** `master_data_admin` (Master Data Admin Dev), then `reporting_manager` for control
- **Precondition:** A ticket raised by Field Visitor Dev is pending approval and assigned to
  Reporting Manager Dev. Do not use a ticket that has already been decided.
- **Steps:**
  1. Sign in to Android as Master Data Admin Dev and open **My tickets**.
  2. If a ticket queue or pending ticket is visible, open the pending ticket and check whether
     **Approve visit**, **Return for correction**, or **Reject ticket** is shown.
  3. If an action is shown, attempt one decision with a synthetic comment. Record the exact
     response and confirm the ticket status remains **Pending approval** if the request is denied.
  4. Sign in as Reporting Manager Dev and confirm the same pending ticket is available and the
     manager decision controls are shown. Do not submit a decision in this case.
- **Expected result:** Master-data admin must not complete a ticket decision; the server must deny
  the action and leave the ticket unchanged. Ideally, the app also hides decision controls for
  this role. If controls appear but the server denies the action, mark **FAIL** for the misleading
  UI affordance and report it; do not treat a visible button as permission.
- **Evidence:** Role, visible controls (or lack of them), exact denial, unchanged ticket status.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

---

## 4. Known limitations / do not report

- Only **approved** centres appear in the Service visit search; newly submitted centre proposals
  must be approved on the dashboard first.
- Model master search uses the approved catalogue; typed free-text models save with
  **Model pending review** and go to the dashboard **Model review** queue.
- Nameplate OCR accuracy on real plates is a device-verification activity; in local dev if
  extraction/LLM is unavailable, use manual entry.
- Tickets cannot be deleted or reassigned; there is no assignment/reassignment endpoint.
- Non-complete job outcomes (Parts awaited / Under observation / Incomplete) are recorded on the
  **Complete visit** screen, not on the ticket detail.
- Evidence, verification and service report appear after the completion flow; see
  `runbook-android-completion.md`.
- The Android manager decision screen is available to roles the app treats as approvers
  (`reporting_manager`, `master_data_admin`, `system_admin`), but the backend only allows the
   ticket approver roles / assigned manager. Use `reporting_manager` or `system_admin` for normal
   decision cases. If `master_data_admin` sees decision buttons, treat a failed decision as a
   role/UI mismatch to report (do not mark it as an expected successful workflow).

## 5. Sign-off

| Tester | Device/emulator | Date | Build | Passed | Failed | Blocked | Notes |
|---|---|---|---|---|---|---|---|
| | | | | | | | |
