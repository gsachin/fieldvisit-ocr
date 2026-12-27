# Regression Runbook — Android · Quotations and Customer Purchase Orders

| Item | Value |
|---|---|
| Runbook ID | `RB-AND-COMMERCIAL` |
| Platform | Anita Field Visit Android app |
| Module | Ticket quotations list, quotation draft/form/edit, issue/accept/reject/amend, capture customer PO, PO approval |
| Application-code baseline | `9bb5b8e` (2026-12-20) |
| Traces to | MOD-04 commercial (US-005–US-010), UAT-23/24/30 |
| Related runbooks | `runbook-android-service-tickets.md`, `runbook-dashboard-commercial.md` |

## 1. What you are testing

On an **approved**, **in progress** or **completed** ticket the engineer can create and manage
**quotations** and **customer purchase orders**:

1. Create a **draft quotation** with part lines (picked from the material master) and/or service
   lines. The server calculates tax and totals.
2. **Issue** the quotation (assigns a quotation number and fixes totals), **record customer
   acceptance**, **reject** or **amend** (creates a new draft version).
3. From an accepted quotation **capture the customer PO**; a manager approves the PO (a mismatch
   against the quotation requires an exception reason). Self-approval of your own PO is not
   allowed.

The dashboard only shows the **commercial register**, **approval inbox** and **finance export**
(see `runbook-dashboard-commercial.md`); creating/editing documents is Android-only.

## 2. Before you start

### Accounts

| Role | Account | Password | Used for |
|---|---|---|---|
| `field_visitor` | Field Visitor Dev (`+919876543210`) | `FieldDevPassw0rd!` | Create/edit/issue/accept quotation, capture PO |
| `reporting_manager` | Reporting Manager Dev (`+919700000001`) | `ManagerDevPassw0rd!` | Approve the PO captured by field visitor |

- Team fixture set up (`runbook-index.md` §2.3) so the reporting manager can see Field Visitor
  Dev's ticket.
- Use an **approved** or **in progress** ticket raised by Field Visitor Dev (from
  `runbook-android-service-tickets.md`).
- Material to quote: `MAT-DEMO-001` X-ray tube fuse 5A (pcs) or `MAT-DEMO-002` Ultrasound probe
  gel (bottle). Note: demo materials have no price; if your role cannot see a material price, the
  rate field is blank and you enter a negotiated rate (for example `150`).
- If an approval chain is configured for quotations/POs, issuing or approving a PO may move the
  document to **Pending approval** and require the dashboard **Approval inbox** or another
  approver. Ask the test lead whether approval rules are active. The steps below describe the
  default direct path and note the pending-approval state where it appears.

---

## 3. Test cases

### RT-AND-COM-01 — Open quotations for a ticket and empty state (P0)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Precondition:** Approved/in-progress/completed ticket raised by Field Visitor Dev with no
  quotations yet.
- **Steps:**
  1. Open **My tickets** → the ticket.
  2. In the **Commercial** card (text **Quotations and the customer PO for this visit.**) tap
     **View quotations**.
  3. Confirm title **Quotations**, subtitle **Commercial documents for this visit**.
  4. Confirm the empty message
     **No quotations for this visit yet. Create a draft, issue it to the customer, and record
     their acceptance before asking for a PO.**
  5. Confirm the **New quotation** button.
- **Expected result:** The quotations screen opens from the ticket and shows the empty state and
  **New quotation** action.
- **Evidence:** Empty quotations screen.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-COM-02 — Create a draft quotation with part and service lines (P0)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Precondition:** On the **Quotations** screen for the ticket.
- **Steps:**
  1. Tap **New quotation**. Confirm title **New quotation**, subtitle
     **Lines are priced by the server on save**.
  2. In **Add a part line**, type `fuse` in **Search materials** (placeholder
     **Code or name, e.g. CT filter**). Confirm matching results appear as
     `code · name` (for example `MAT-DEMO-001 · X-ray tube fuse 5A`).
  3. Tap the material result. Confirm a line appears with:
     - Description filled `X-ray tube fuse 5A`
     - HSN/SAC filled from the material (or blank if not set)
     - GST % `18` (or material GST; default 18)
     - **Quantity** empty — enter `2`
     - **Rate (₹)** prefilled if your role can see material price, otherwise empty — enter `150`
     - **Discount (₹, optional)** blank
     - **Valid until** (optional) — tap **Choose date**, pick a future date, tap **OK**
  4. Confirm line label **Line 1 · Part** (or service/part label from the app) and a **Remove**
     button exists.
  5. Tap **Add service line**. Confirm a second line appears; enter **Description**
     `On-site diagnostic labour`, **Quantity** `1`, **Rate (₹)** `500`, **GST %** `18`,
     **HSN/SAC** `998714`. Do not remove it.
  6. Test validation: clear **Line 1 Description** and tap **Create draft quotation**.
     Confirm a warning lists the missing field(s) (for example
     `Enter line 1 description before saving.` / `line 1 description, ...`) and no draft is saved.
  7. Restore the description `X-ray tube fuse 5A`.
  8. Tap **Create draft quotation**.
  9. Wait; confirm the **Quotation detail** screen opens for the new draft.
- **Expected result:** Picking a material fills description/HSN/GST/unit and (when permitted)
  rate; adding a service line works; validation blocks incomplete lines; creating saves a Draft
  quotation with server-calculated totals.
- **Evidence:** Filled quotation form; detail screen after save.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-COM-03 — Quotation detail totals and edit draft lines (P0)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Precondition:** Draft quotation from RT-AND-COM-02.
- **Steps:**
  1. On the quotation detail screen, confirm the card shows:
     - `Draft quotation` (no number yet) and status pill **Draft**
     - **Taxable value**, **CGST + SGST**, **IGST**, **Tax total**, and bold **Total ₹…**
     - **Version** `v1`, optional **Valid until**, **Place of supply (state code)**, **Customer
       GSTIN** (if centre has one), **PDF** status.
  2. Confirm the **Lines** card lists each line's description, quantity × rate, HSN/SAC, GST %,
     and line total; and the note
     **Line amounts exclude tax; totals above include GST as calculated on the server.**
  3. Confirm draft actions: **Issue quotation** and **Edit draft lines**, with the hint
     **Issuing fixes the totals and assigns the quotation number. Taxable lines need an HSN/SAC
     first.**
  4. Tap **Edit draft lines**. Confirm title **Edit draft quotation**, lines are prefilled.
  5. Change Line 1 **Quantity** to `3` (or rate to `160`), tap **Save draft changes**.
  6. Confirm you return to the quotation detail and totals recalculated on the server (line total
     and grand total changed); **Version** is still `v1`.
- **Expected result:** Server totals display correctly (tax split according to place of supply);
  draft lines can be edited and totals refresh; editing does not issue the quotation.
- **Evidence:** Detail totals before/after editing.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-COM-04 — Issue quotation, record acceptance, reject and amend (P0)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Precondition:** Draft quotation from RT-AND-COM-03 with HSN/SAC on all taxable lines.
- **Steps:**
  1. On the draft quotation tap **Issue quotation**.
  2. Confirm one of:
     - Direct path: status becomes **Issued**, a quotation number (for example `QT-…`) appears in
       the header, **Issued** timestamp appears, **PDF** status updates; or
     - Approval path: status becomes **Pending approval** with text
       **This quotation is waiting for manager approval. It can be issued once the approval
       completes.** (The test lead/dashboard approval inbox completes the step; reopen after.)
  3. For the issued quotation confirm actions: **Record customer acceptance**,
     **Capture customer PO**, **Reject quotation** card with **Reason (optional)** and
     **Reject quotation** button, and **Amend (new version)**.
  4. Tap **Record customer acceptance**. Confirm status becomes **Accepted**; actions now show
     **Capture customer PO** (or **View purchase order** if one exists) and
     **Amend (new version)**.
  5. Optional reject path: create a second quotation (repeat RT-AND-COM-02/03), issue it, enter a
     reason `Customer chose another vendor.` and tap **Reject quotation**. Confirm status
     **Rejected** and only **Amend (new version)** remains.
  6. On the rejected quotation tap **Amend (new version)**. Confirm a new **Draft** quotation
     opens with **Version** `v2` and the same lines prefilled; the earlier record remains history.
  7. Return to **Quotations** list and confirm the documents show their numbers/`Draft`, status
     pills, totals and version; a linked PO number/status if captured.
- **Expected result:** Issue assigns a number and freezes totals; acceptance/rejection/amend move
  the quotation through the expected statuses; amend creates a new draft version without
  destroying history.
- **Evidence:** Issued quotation; accepted quotation; amended v2 draft.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-COM-05 — Capture customer PO from an accepted quotation (P0)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Precondition:** An **Accepted** quotation with no purchase order yet (RT-AND-COM-04).
- **Steps:**
  1. On the accepted quotation tap **Capture customer PO**.
  2. Confirm title **Capture customer PO**, subtitle the quotation number.
  3. In **Customer purchase order** enter **PO number** `REG-PO-001`, optionally tap **PO date →
     Choose date**, pick today, tap **OK**.
  4. Confirm the PO lines are prefilled from the quotation lines with fields **Description**,
     **Quantity**, **Rate (₹)**, **Discount (₹, optional)**, **GST %**, **HSN/SAC**, **Remove**.
     Confirm **Add line** exists.
  5. Test validation: clear **PO number** and tap **Save purchase order**; confirm warning
     `Enter customer PO number before saving.` (or list of missing fields) and no PO is created.
  6. Restore **PO number** `REG-PO-001`. To test mismatch handling, change one line's
     **Rate (₹)** (for example from `150` to `140`) so the PO total differs from the quotation.
  7. Tap **Save purchase order**.
  8. Confirm the **Purchase order detail** opens with title `PO-…` (PO number), status **Draft**,
     **PO value**, **Quotation total**, **Mismatch** showing `₹…` (non-zero), PO date and
     **PO lines**.
  9. Confirm as a non-approver the text
     **A manager still needs to approve this PO before parts can be released against it.**
     and the helper **The PO value and any mismatch against the quotation are calculated on save.
     A manager approves the PO before parts can be released.**
- **Expected result:** PO is captured against the accepted quotation with server-calculated value
  and mismatch; missing PO number blocks save; the PO starts as Draft pending manager approval.
- **Evidence:** PO form; PO detail showing Draft + mismatch.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-COM-06 — Manager approves the PO (mismatch requires exception reason) (P0)

- **Role:** `reporting_manager` (Reporting Manager Dev)
- **Precondition:** Draft PO from RT-AND-COM-05 with a non-zero mismatch; ticket belongs to
  Reporting Manager Dev's team (team fixture).
- **Steps:**
  1. Sign out of Field Visitor Dev and sign in as Reporting Manager Dev.
  2. Open **My tickets** → **Ticket queue** → the ticket (Field Visitor Dev's ticket must be in
     your scope) → **View quotations** → open the accepted quotation → tap **View purchase order**.
  3. Confirm the PO detail shows the mismatch and the **Approve purchase order** card:
     text **This PO differs from the quotation by ₹… Approval needs a recorded exception reason.**,
     field **Exception reason**, button **Approve purchase order**, and note
     **You cannot approve a PO you captured yourself.**
  4. Leave **Exception reason** empty and tap **Approve purchase order**.
     Confirm a warning/error appears (exception reason required for a mismatched PO) and status
     stays Draft.
  5. Enter **Exception reason** `Customer negotiated a lower rate for the fuse.` and tap
     **Approve purchase order**.
  6. Confirm the page shows **Purchase order approved.** and status becomes **Approved**; the
     approval card disappears.
  7. Create a matched PO as a separate check if time permits (repeat RT-AND-COM-05 without
     changing rates): the approver should be able to approve without an exception reason.
- **Expected result:** Only an approver other than the capturer can approve; a mismatched PO
  requires an exception reason; approval moves the PO to Approved and shows the success message.
  Self-approval by the capturing user is not allowed (no approval card / backend rejects).
- **Evidence:** Mismatch approval error; approved PO detail.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-COM-07 — PO validation and access from the ticket list (P1)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Steps:**
  1. On an accepted quotation with a PO, return to **Quotations**: confirm the quotation card
     shows the PO number, PO status and any mismatch `Δ ₹…`, and version `v1`/`v2`.
  2. Return to the ticket detail; confirm the **Commercial** card is shown for statuses Approved,
     In progress and Completed, and **not** shown for Pending approval (pending tickets show the
     waiting message instead).
  3. On a nonexistent ticket/pending ticket for a field visitor, confirm **View quotations** is
     not available until the ticket is approved.
  4. Optional: as Field Visitor Dev on a PO captured by you, confirm there is no
     **Approve purchase order** card (only the "manager still needs to approve" text).
- **Expected result:** Quotation list reflects PO conversion, mismatch and version; commercial
  section is only offered from approved/in-progress/completed tickets; field users cannot approve
  POs.
- **Evidence:** Quotations list with PO; ticket detail commercial card state.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-COM-08 — Dashboard reflection (register and finance export) (P1)

- **Role:** `reporting_manager` (dashboard)
- **Precondition:** Quotation/PO created and approved in RT-AND-COM-04/06.
- **Steps:**
  1. On the dashboard (`runbook-dashboard-commercial.md`) open **Commercial** as Reporting
     Manager Dev.
  2. Confirm the quotation row shows its status (issued/accepted), value, PO number, PO status
     and mismatch `Δ ₹…` when present.
  3. Filter by **PO approved**; confirm the approved PO row appears; filter **PO draft**; confirm
     draft POs appear.
  4. Open **Finance export**, choose a window covering today, click **Show counts**; confirm the
     export summary includes the issued/accepted quotation and approved PO in its counts.
  5. Download CSV and confirm the records include the quotation/PO IDs from this run.
- **Expected result:** Dashboard register and finance export reflect Android commercial state.
- **Evidence:** Register row; finance export summary.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

---

## 4. Known limitations / do not report

- **Tax calculation is server-side only.** The Android form does not show live totals before
  saving; totals appear on the quotation/PO detail after save. Do not expect pre-save totals.
- **Company GST state (G1 / AND-05).** Issuing a quotation fails when the office has not set the
  company GST state. The app shows the backend message exactly:
  **The office has not set the company GST state. Ask your administrator.** The quotation stays
  **Draft**. Ask an administrator to set the company tax profile in the dashboard
  (Administration → Configuration → Company tax profile, see `runbook-dashboard-admin.md`) or to
  configure `COMPANY_STATE_CODE` / `COMPANY_GSTIN` for the deployment. After the profile is saved,
  reopen the quotation: existing draft totals are recalculated (same-state shows **CGST + SGST**,
  other-state shows **IGST**) and **Issue quotation** succeeds. A draft created with no seller
  state shows ₹0.00 tax until it is recalculated. The Android app has no hardcoded copy of this
  error; it displays the backend `detail`.
- **Material prices may be masked** for roles that cannot view pricing (including
  `field_visitor` in some configurations): the rate field is left blank and must be entered
  manually. The server still validates.
- HSN/SAC is needed on taxable lines before issuing; the draft edit screen lets you add it.
- Issuing requires the approval chain to complete when configured; **Pending approval** is a
  normal state, not an error.
- The PO approval screen is available to approver roles in the app; the backend rejects
  self-approval (a user cannot approve a PO they captured) and role-ineligible approvals. Use
  Reporting Manager Dev to approve Field Visitor Dev's PO.
- Changing PO rates creates a mismatch; approval requires an exception reason. There is no PO
  line-level receipt/release UI in Android; parts release happens elsewhere/backend.
- Quotations and POs cannot be deleted; rejected/expired documents remain as history and are
  amended into new versions.
- The quotation PDF is generated by the backend; the Android app shows the PDF status but does
  not render/email the quotation PDF in these screens.

## 5. Sign-off

| Tester | Device/emulator | Date | Build | Passed | Failed | Blocked | Notes |
|---|---|---|---|---|---|---|---|
| | | | | | | | |
