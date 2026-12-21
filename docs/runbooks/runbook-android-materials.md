# Regression Runbook — Android · Material Usage on a Visit

| Item | Value |
|---|---|
| Runbook ID | `RB-AND-MATERIALS` |
| Platform | Anita Field Visit Android app |
| Module | Add material to an in-progress ticket: search, barcode scan, availability, movement type, condition, material slip, submit proposal, submission receipt |
| Application-code baseline | `9bb5b8e` (2026-12-20) |
| Traces to | US-001–US-004, US-008, MW-01, MW-02, MW-05, MW-10, UAT-08/12/21/22 |
| Related runbooks | `runbook-android-service-tickets.md`, `runbook-dashboard-inventory.md`, `runbook-dashboard-materials.md` |

## 1. What you are testing

On an **In progress** ticket the field engineer adds materials used, damaged, returned or
replaced on the visit (or an adjustment). The app:

- searches the active material master by code/name/part number, or scans a barcode and shows
  stock availability per location (on hand / held / available);
- warns when a barcode is unknown;
- lets the engineer choose movement type, condition, optional adjustment direction and reason,
  quantity and an optional **material slip** photo;
- submits the movement as **Proposed** to the dashboard inventory team and shows a
  **Proposal submitted** receipt screen.

Stock changes **only after a different inventory approver approves the proposal** on the
dashboard. The field app shows Proposed / Approved / Rejected status on the ticket.

## 2. Before you start

### Accounts and precondition ticket

| Role | Account | Password |
|---|---|---|
| `field_visitor` | Field Visitor Dev (`+919876543210`) | `FieldDevPassw0rd!` |
| `inventory_user` | Inventory User Dev (`+447700900004`) | `InventoryDevPassw0rd!` (dashboard approver test) |

- Run `seed-demo --reset` (see `runbook-index.md` §2.1) so the active materials exist:
  `MAT-DEMO-001` X-ray tube fuse 5A (`pcs`, barcode **empty** in demo), `MAT-DEMO-002`
  Ultrasound probe gel (`bottle`), `MAT-DEMO-003` Cooling fan assembly (`pcs`).
- For the barcode case you need a material **with a barcode** and stock rows. Create one in the
  dashboard as Master Data Admin Dev: **Materials → Add material** →
  Code `REG-MAT-SCAN`, Name `Regression scan fuse`, Unit `pcs`, Chargeable unticked, GST `18`,
  Barcode `8900000000017`, Default location `CENTRAL-STORE`, and post opening stock (for example
  10 pcs) via `runbook-dashboard-inventory.md`. Alternatively ask the test lead to provide a
  material with a known barcode; scan the barcode by typing it in the scanner's manual field.
- Have an **In progress** ticket raised by Field Visitor Dev (see
  `runbook-android-service-tickets.md` RT-AND-SVC-08). Keep its ticket code.

---

## 3. Test cases

### RT-AND-MAT-01 — Open Add material and search the material master (P0)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Precondition:** Signed in with an **In progress** ticket.
- **Steps:**
  1. Open **My tickets** → the in-progress ticket.
  2. In the **Materials** card tap **Add**.
  3. Confirm screen title **Add material**, subtitle
     **Stock used, damaged or returned on this visit**.
  4. In **Search material** type `fuse` and tap **Find**.
  5. Confirm matching materials appear as rows with thumbnail placeholder/image, name and
     `code · unit` (for example `X-ray tube fuse 5A` / `MAT-DEMO-001 · pcs`).
  6. Type `zzzz` and tap **Find**; confirm **No materials matched.**
  7. Clear, search `MAT-DEMO-001`, and tap the result row.
  8. Confirm the selected material card shows its name and `MAT-DEMO-001 · pcs`, with a
     **Choose another material** link.
- **Expected result:** Active materials are searchable; selecting a material locks it into the
  form; no-results message is shown for unknown text.
- **Evidence:** Search results; selected material screen.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-MAT-02 — Barcode scan: known barcode, unknown barcode and manual entry (P0/P1)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Precondition:** On **Add material** screen (no material selected yet). A material with
  barcode `8900000000017` exists with stock at `CENTRAL-STORE` (`REG-MAT-SCAN` from §2).
- **Steps:**
  1. Tap **Scan barcode**.
  2. If camera permission is not granted, confirm the permission screen text
     **Camera permission is needed to scan a barcode.** / **You can still type the barcode
     printed on the label.** and buttons **Allow camera** / **Close**.
  3. With the camera preview open, confirm the text **Point the camera at the part barcode.**
     and the manual **Barcode** field with **Look up** (or **Find part** on the permission
     screen).
  4. Type `8900000000017` in **Barcode** and tap **Look up** (or point the camera at a barcode
     image if you have one).
  5. Confirm **Add material** shows the scanned result:
     - `Scanned: Regression scan fuse`, `REG-MAT-SCAN · 8900000000017`
     - one or more availability lines such as
       `CENTRAL-STORE: on 10 · held 0 · available 10`
     - button **Use this part**.
  6. Tap **Use this part**; confirm the material becomes the selected material.
  7. Tap **Choose another material**, tap **Scan barcode** again, and enter an unknown barcode
     `9999999999999`; tap **Look up**.
  8. Confirm warning **No part matches this barcode. Ask master data to add or correct it.**
  9. Tap **Cancel** on the scanner to return to search; confirm the unknown barcode did not
     select a material.
- **Expected result:** Known barcode returns the active part with per-location availability;
  **Use this part** selects it; unknown barcode shows the exact not-found message; manual entry
  works without camera permission.
- **Evidence:** Scanned result with availability; unknown-barcode warning.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-MAT-03 — Submit a 'used' material proposal with material slip (P0)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Precondition:** On **Add material** for the in-progress ticket; a small test image exists on
  the device for the material slip.
- **Steps:**
  1. Select `MAT-DEMO-001` X-ray tube fuse 5A (search or scan).
  2. In **Quantity** enter `2`. Confirm supporting text shows `Unit: pcs`.
  3. Confirm the **Movement** chips are **Used**, **Damaged**, **Returned**, **Replaced**,
     **Adjustment**; **Used** is selected by default.
  4. Confirm **Condition** chips **New** / **Used/collected** show **Used/collected** selected by
     default for Used.
  5. Confirm the reason field label is **Reason (optional)**; enter
     `Two fuses used during regression visit.`
  6. In **Material slip**, confirm **No material slip attached.** and button
     **Attach material slip**. Tap it, allow photo access if asked, and choose a small test image.
  7. Confirm the card shows the selected file name, **Replace material slip** and **Remove**.
  8. Confirm **Submit for approval** is enabled. Tap it.
  9. Wait; confirm the **Proposal submitted** screen appears with subtitle
     **Waiting for inventory approval**, card **Submission receipt**:
     - **Material proposal submitted for approval**
     - `X-ray tube fuse 5A · 2 pcs` (or code/unit as returned)
     - `Status: Proposed · Reference <8-character id>`
     - the note that stock changes only after approval.
  10. Tap **Back to ticket**. Confirm the **Materials** card lists the material with quantity and
      status **Proposed**.
- **Expected result:** The movement is proposed (not approved); a clear receipt screen confirms
  submission; the material slip uploads (no error); stock on the dashboard does not change until
  approval.
- **Evidence:** Form with slip attached; Proposal submitted receipt; ticket Materials row.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-MAT-04 — Movement types, condition defaults and adjustment reason validation (P1)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Precondition:** On **Add material** with a material selected (use `MAT-DEMO-002` for this case
  so it does not duplicate the Used case).
- **Steps:**
  1. Enter **Quantity** `1`.
  2. Tap each **Movement** chip and observe the default **Condition**:
     - **Used** → **Used/collected**
     - **Damaged** → **Used/collected**
     - **Replaced** → **Used/collected**
     - **Returned** → **New**
  3. Choose **Adjustment**. Confirm the **Adjustment direction** chips **Increase** / **Decrease**
     appear; **Increase** is selected and condition defaults **New**.
  4. Tap **Decrease**. Confirm condition defaults to **Used/collected** and the reason label
     changes to **Reason (required)**.
  5. Leave the reason empty and tap **Submit for approval**.
  6. Confirm a warning banner **Enter reason before saving.** appears and no receipt screen opens.
  7. Type `Count correction: one bottle returned to store.` and tap **Submit for approval**.
  8. Confirm the **Proposal submitted** receipt appears; tap **Back to ticket** and confirm the
     row is **Proposed**.
- **Expected result:** Default condition follows movement type/direction; adjustment shows
  Increase/Decrease; reason is required for adjustment decrease and blocked with the exact
  message before saving; valid submission yields the receipt.
- **Evidence:** Adjustment form with reason error; receipt.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-MAT-05 — Submit disabled until material and quantity are valid (P1)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Steps:**
  1. On **Add material** with no material selected, enter a quantity; confirm
     **Submit for approval** is disabled.
  2. Select a material but leave **Quantity** empty; confirm **Submit for approval** is disabled.
  3. Enter quantity `0` or `abc`; confirm **Submit for approval** remains disabled.
  4. Enter quantity `1`; confirm the button becomes enabled. Do not submit (use back arrow).
- **Expected result:** The submit button enables only when a material is selected and quantity is
  a positive number.
- **Evidence:** Disabled and enabled button states.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-MAT-06 — Proposal approval on dashboard reflects in Android (P0)

- **Role:** `field_visitor` (Field Visitor Dev) + dashboard approver
  (`inventory_user` / `master_data_admin` / `system_admin`)
- **Precondition:** At least one proposed movement from RT-AND-MAT-03 exists on your ticket.
- **Steps:**
  1. On the dashboard (see `runbook-dashboard-inventory.md` RT-DASH-INV-06), sign in as a
     different inventory approver (for example **Master Data Admin Dev** if the field user's
     proposal was submitted by Field Visitor Dev; any eligible approver other than the submitter).
  2. Open the proposed movement from **Inventory → Pending material movements** and approve it.
  3. Return to the Android app (Field Visitor Dev), open the ticket detail, and tap **Refresh**.
  4. Confirm the material row now shows status **Approved** (instead of Proposed).
  5. Optional: repeat with a rejected proposal; confirm the row shows **Rejected**.
  6. Confirm the dashboard stock on hand reflects the approved quantity (not the proposed
     quantity beforehand).
- **Expected result:** Android shows the final status of each movement after refresh; stock
  changes only after dashboard approval.
- **Evidence:** Android ticket materials list after refresh; dashboard movement detail.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-AND-MAT-07 — Material slip replace/remove (P2)

- **Role:** `field_visitor` (Field Visitor Dev)
- **Precondition:** On **Add material** with material selected and a slip attached (or attach one).
- **Steps:**
  1. With a slip attached, tap **Replace material slip** and choose a different image.
     Confirm the file name changes.
  2. Tap **Remove**; confirm the card returns to **No material slip attached.** and
     **Attach material slip** button.
  3. Leave without submitting (back arrow/choose another).
- **Expected result:** Replacing and removing the slip works locally; no upload happens until
  **Submit for approval**.
- **Evidence:** Attached/replaced state; removed state.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

---

## 4. Known limitations / do not report

- The field app only **proposes** movements. Approve/reject, opening stock, adjustments from the
  inventory dashboard, receipts, transfers and cycle counts are dashboard-only workflows.
- A **chargeable** material used/replaced on a **customer-billable** ticket needs an approved
  quotation/PO parts release on the ticket before the backend accepts the movement (backend
  release gate, MW-02). If submission fails with a commercial-release error, check the ticket's
  billing mode and quotation/PO state in `runbook-android-commercial.md`; this is expected.
- `returned`, `damaged`, `adjustment`, opening, receipts and transfers never need a customer
  release.
- Replacement parts require a replacement photo before the **complete** outcome can be submitted
  (completion gate); attach the slip photo during material entry.
- The material slip is an optional ticket attachment (`material_slip`); the app does not crop or
  OCR it.
- Barcode scanning uses the device camera; in the emulator type the barcode manually. Formatted
  barcodes with spaces/dashes are normalised by the backend lookup.
- `mat-demo` materials have no barcode/image; use `REG-MAT-SCAN` for barcode tests.

## 5. Sign-off

| Tester | Device/emulator | Date | Build | Passed | Failed | Blocked | Notes |
|---|---|---|---|---|---|---|---|
| | | | | | | | |
