# Regression Runbook — Dashboard · Supplier Receipts, Transfers and Cycle Counts

| Item | Value |
|---|---|
| Runbook ID | `RB-DASH-STOCK-OPS` |
| Platform | Dashboard web console (`http://127.0.0.1:3000`) |
| Module | Supplier receipts (`/inventory/receipts`), stock transfers (`/inventory/transfers`), cycle counts (`/inventory/cycle-counts`) |
| Application-code baseline | `9bb5b8e` (2026-12-20) |
| Traces to | MW-18 (supplier receipts/GRN), MW-19 (stock transfers), MW-20 (cycle counts), UAT-08/12 |
| Related runbooks | `runbook-dashboard-inventory.md`, `runbook-dashboard-materials.md` |

## 1. What you are testing

Three stock-control workflows that sit beside the core Inventory ledger:

1. **Supplier receipts (GRN)** — record stock received from a supplier. Posts immediately as an
   approved `received` movement; never needs a customer release and never requires approval.
2. **Stock transfers** — move stock between active locations. **Dispatch** removes stock from the
   source and marks it in transit. **Receive** adds it at the destination (all lines at once; no
   partial receipt). **Cancel** before receipt returns stock/serials to the source.
3. **Cycle counts** — physical count of one location and scope. Expected stock is snapshotted;
   counted vs expected differences become **proposed variance adjustments** for a different
   inventory approver. Stock never changes directly from a count.

### Role rules

| Action | `inventory_user` | `system_admin` | `master_data_admin` |
|---|---:|---:|---:|
| Record supplier receipt | Yes | Yes | No — page is read-only (**Read-only receipts list**) |
| View receipts | Yes | Yes | Yes |
| Dispatch / receive / cancel transfer | Yes | Yes | No — read-only list / restriction callout |
| View transfers | Yes | Yes | Yes |
| Create / count / submit / cancel cycle count | Yes | Yes | Yes (inventory role) |
| Approve/reject cycle-count variance adjustments | Yes (not own) | Yes (not own) | Yes (not own) |

## 2. Before you start

### Accounts

| Role | Account | Password |
|---|---|---|
| `inventory_user` | Inventory User Dev (`+447700900004`) | `InventoryDevPassw0rd!` |
| `system_admin` | Local Admin (`+919812345678`) | `LocalDevPassw0rd!` |
| `master_data_admin` | Master Data Admin Dev (`+447700900003`) | `MasterDataDevPassw0rd!` |

### Test data preparation

1. Run `seed-demo --reset` (see `runbook-index.md` §2.1).
2. Prepare two materials at `CENTRAL-STORE`: `REG-INV-001` (10 pcs on hand) and `REG-INV-002`
   (0 on hand) — create them as described in `runbook-dashboard-inventory.md` §2 and post opening
   stock 10 pcs for `REG-INV-001` (and 5 pcs for `REG-INV-002` if you want two receipt lines).
3. Create a second active location for transfers: sign in as Inventory User Dev → **Inventory →
   Locations** → **Add a location**: Code `REG-VAN-01`, Name `Regression van 1`, Kind `Van`,
   click **Create location**. Expect **Location created.**
4. For transfer/receive you will need both locations active (`CENTRAL-STORE` and `REG-VAN-01`).

Stock movements created here are permanent; use a fresh `seed-demo --reset` + new material codes
for a clean second run.

---

## 3. Test cases

### RT-DASH-STK-01 — Record a supplier receipt (GRN) — direct post (P0)

- **Role:** `inventory_user` (Inventory User Dev)
- **Steps:**
  1. Open **Inventory** → click **Receipts** (or `/inventory/receipts`).
  2. Confirm page title **Supplier receipts** and subtitle starts
     **Record stock received from a supplier against a GRN or invoice.**
  3. In **New supplier receipt**, type `REG-INV-001` in the search box and click
     **Scan / search**.
  4. From the matching row click **Receive this material** (or select it). Confirm the
     **New supplier receipt** form opens with the material callout
     `REG-INV-001 · Regression stock item`.
  5. Select **Stock location** `CENTRAL-STORE · Central store`.
  6. Enter **Quantity received (pcs)** `5`.
  7. Enter **Supplier name** `Regression Medical Supplies`.
  8. Enter **GRN reference** `GRN-REG-1001` (leave **Invoice reference** blank or enter
     `INV-REG-1001`), optionally set **Invoice date** to today, **GRN line no.** `1`.
  9. Confirm there is **no** **Received cost price (₹)** field for inventory_user (cost is hidden
     for this role).
  10. In **Note (optional)** enter `Received against GRN-REG-1001.`
  11. Check **Stock impact preview** updates with projected on hand after this receipt.
  12. Click **Save receipt**.
- **Expected result:**
  - You are taken to the movement detail page with a green banner
    **Supplier receipt recorded — Regression Medical Supplies GRN GRN-REG-1001: 5 pcs of
    Regression stock item at CENTRAL-STORE.** plus the new on-hand balance.
  - Movement type **Supplier receipt**, status **Approved**, supplier/GRN/invoice fields shown.
  - **Inventory → Stock on hand** on hand increased by 5; Movement ledger shows a
    **Supplier receipt** row; material history includes the receipt event.
- **Evidence:** Success banner; Inventory row; movement detail.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-STK-02 — Receipt validation and Save & add another (P1)

- **Role:** `inventory_user` (Inventory User Dev)
- **Steps:**
  1. On **Receipts**, choose material `REG-INV-001` → **Receive this material**.
  2. Leave **Supplier name** blank and both GRN and Invoice reference blank; enter Quantity `1`;
     click **Save & add another**.
     Confirm inline field errors (supplier required; GRN or invoice reference required) and no
     movement created.
  3. Fill **Supplier name** `Regression Medical Supplies`, **GRN reference** `GRN-REG-1002`,
     **Quantity** `2`, choose location `CENTRAL-STORE · Central store`,
     and click **Save & add another**.
  4. Confirm the page returns to **New supplier receipt** with a green banner
     **Receipt recorded — Regression Medical Supplies GRN-REG-1002: …** and a **View receipt**
     link, and the supplier/GRN/location values are pre-filled for the next material.
  5. Search `REG-INV-002` and click **Scan / search**; choose it and confirm the preserved
     supplier/GRN/location are present. Click **Choose another material** if you need to switch.
  6. Click **Save receipt** to finish.
- **Expected result:** Required fields produce inline errors and no post; **Save & add another**
  posts the receipt and returns to the entry form with preserved supplier/GRN/invoice/location for
  rapid entry; **View receipt** opens the movement detail.
- **Evidence:** Inline errors; saved banner with preserved fields.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-STK-03 — Recorded receipts list and filters (P1)

- **Role:** `master_data_admin` (Master Data Admin Dev) — also verify `inventory_user`
- **Steps:**
  1. Sign in as Master Data Admin Dev and open **Inventory → Receipts**.
  2. Confirm the yellow callout **Read-only receipts list** explains that only inventory users or
     system admins can record receipts; the entry form is not shown.
  3. In **Recorded supplier receipts**, confirm columns **When**, **Supplier**, **Reference**,
     **Material**, **Qty**, **Location**, **Open**, and the recorded receipts appear.
  4. Type `Regression Medical` in **Supplier** and click **Filter receipts**; confirm only matching
     rows appear.
  5. Choose material `REG-INV-001` in **Material**, set **From** / **To** dates around today and
     click **Filter receipts**; confirm filtering works. Click **Clear**.
  6. Click **View** on a row; confirm the movement detail opens.
- **Expected result:** Read-only view works for master_data_admin; filters narrow results and
  **Clear** resets them; empty state shows **No receipts match these filters**; **View** opens the
  movement.
- **Evidence:** Filtered receipts list.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-STK-04 — Dispatch a stock transfer (P0)

- **Role:** `inventory_user` (Inventory User Dev)
- **Precondition:** `CENTRAL-STORE` has at least 3 pcs of `REG-INV-001`; `REG-VAN-01` exists and
  is active.
- **Steps:**
  1. Open **Inventory → Transfers** (`/inventory/transfers`). Confirm title **Stock transfers**
     and button **New transfer**.
  2. Click **New transfer** (title **New stock transfer**).
  3. Under **Source location** choose `CENTRAL-STORE · Central store (stores)`.
  4. Under **Destination location** choose `REG-VAN-01 · Regression van 1 (van)`.
  5. In **Add transfer lines**, type `REG-INV-001` in **Scan barcode or type material code**
     and press Enter (or click **Add scanned line**). Confirm a line card appears with Material
     `REG-INV-001 · Regression stock item`, Quantity `1`.
  6. Set that line's **Quantity** to `3`, **Condition** `New`. Confirm the preview text shows
     Source available → after dispatch and Destination on hand → after receipt.
  7. In **Reason (required, 10–500 characters)** type `Van restock for regression visit.`
  8. Confirm **Dispatch summary** shows `CENTRAL-STORE → REG-VAN-01 · 1 line.`
  9. Click **Dispatch transfer**. In the dialog **Confirm transfer dispatch** verify route, line
     (code, quantity, condition) and reason; click **Confirm dispatch**.
  10. Confirm the detail page shows green banner
      **Transfer dispatched. Stock left the source and is in transit until received at the
      destination or cancelled.**, status **Dispatched**, and a pill `3 in transit`.
  11. Open another tab to **Inventory → Stock on hand**:
      - `CENTRAL-STORE` shows on hand reduced by 3 (for example 10 → 7) with outgoing in-transit.
      - `REG-VAN-01` does **not** have the stock on hand yet (it is in transit).
  12. Back on the transfer detail, confirm **Lines** shows the material, qty, condition, serials
      (if serialised), in transit qty, and **Out** ledger link; the **Out** link opens the transfer-out
      movement detail.
- **Expected result:** Dispatch requires source ≠ destination, at least one line, a 10–500 char
  reason and a confirmation dialog. Dispatching reduces source on-hand immediately, records stock
  in transit, and does not yet add stock at the destination.
- **Evidence:** Confirmation dialog; dispatched detail; source stock row.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-STK-05 — Receive a dispatched transfer (P0)

- **Role:** `inventory_user` (Inventory User Dev) or `system_admin`
- **Precondition:** A transfer is in status **Dispatched** (from RT-DASH-STK-04).
- **Steps:**
  1. Open **Transfers** and click the dispatched transfer code (or use the detail page).
  2. In the right sidebar **Receive transfer** panel, click **Receive transfer**.
  3. In the dialog **Confirm transfer receipt**, verify lines and click **Confirm receive**.
  4. Confirm green banner
     **Transfer received. Stock was added at the destination and cleared from in-transit.**
     and status **Received**; the in-transit pill is gone.
  5. Confirm **Lines** now shows **In transit** as `—` and both **Out** and **In** ledger links.
     Click **In** to open the transfer-in movement detail (status Approved).
  6. Go to **Inventory → Stock on hand** and confirm `REG-VAN-01` now has the material with
     on hand increased by 3 and no in-transit amount; `CENTRAL-STORE` remains reduced.
  7. Confirm the **Receive transfer** and **Cancel transfer** panels are gone after receipt and
     the page says **This transfer is received. Corrections after receipt use an adjustment or a
     transfer back.**
- **Expected result:** Receiving adds all lines at the destination atomically and clears in
  transit. A received transfer cannot be received or cancelled again.
- **Evidence:** Received banner; stock at destination; transfer detail.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-STK-06 — Cancel a dispatched transfer and return stock to source (P1)

- **Role:** `inventory_user` (Inventory User Dev)
- **Precondition:** `CENTRAL-STORE` has stock of `REG-INV-001`; dispatch a new transfer of `1 pc`
  to `REG-VAN-01` (repeat RT-DASH-STK-04 steps 1–9) and leave it in **Dispatched** status.
- **Steps:**
  1. On the dispatched transfer detail, in **Cancel transfer** leave
     **Cancellation reason (required)** empty and click **Cancel transfer**.
  2. Confirm inline error **Explain why the transfer is being cancelled.**
  3. Type `Van did not depart; stock stays in store.` and click **Cancel transfer**.
  4. Confirm dialog **Confirm transfer cancellation** and click **Confirm cancellation**.
  5. Confirm green banner
     **Transfer cancelled. Stock and serials were returned to the source location.**
     and status **Cancelled**; **Cancellation reason** callout shows your reason.
  6. Confirm **Inventory → Stock on hand** shows source on-hand restored and destination unchanged;
     **Lines** shows the **Out** ledger link and an unambiguous **Return to source** compensating
     ledger link (no generic **In** label on a cancelled transfer).
  7. Open **Transfers** and filter **Status** to `Cancelled`, click **Filter**; confirm the
     cancelled transfer is listed. Clear the filter.
- **Expected result:** Cancellation requires a reason and confirmation; dispatched stock is
  returned to the source; the transfer cannot be received or cancelled again.
- **Evidence:** Cancelled banner; restored stock; filtered list.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-STK-07 — Transfer validation and read-only roles (P1)

- **Role:** `inventory_user`, then `master_data_admin`
- **Steps:**
  1. As Inventory User Dev open **Transfers → New transfer**.
  2. Choose the **same** location for source and destination (`CENTRAL-STORE` both), add one line,
     enter a valid reason, click **Dispatch transfer**. Expect error
     **Choose a destination different from the source.**
  3. Fix the destination to `REG-VAN-01`; remove all lines (click **Remove line**); click
     **Dispatch transfer**. Expect error **Add at least one material line.**
  4. Add a line; enter a reason shorter than 10 characters; click **Dispatch transfer**.
     Expect error **Reason must be at least 10 characters.**
  5. Add two lines of the same material and condition and try to dispatch. Expect error
     **Duplicate material and condition; merge the lines.**
  6. Click **Cancel** to leave the wizard without dispatching.
  7. Sign in as **Master Data Admin Dev**: open **Transfers** — confirm callout
     **Read-only transfers list** and that **New transfer** is not shown. Open
     `/inventory/transfers/new` directly — confirm the callout **Transfer dispatch is restricted**.
- **Expected result:** All invalid drafts are blocked with the listed messages and no transfer is
  created; master_data_admin can view transfers but cannot dispatch/receive/cancel.
- **Evidence:** Two validation messages; read-only callout.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-STK-08 — Create and count a cycle count session (blind count) (P0)

- **Role:** `inventory_user` (Inventory User Dev)
- **Precondition:** `CENTRAL-STORE` has `REG-INV-001` with a known on-hand quantity (record it,
  for example 15 pcs). Note: count lines are created for both **New** and **Used / collected**
  conditions.
- **Steps:**
  1. Open **Inventory → Cycle counts** (`/inventory/cycle-counts`). Confirm title
     **Cycle counts** and subtitle ends
     **stock never posts directly from a count.** Click **New count**.
  2. On **New cycle count** (panel **Count setup**):
     - **Stock location (active only)** choose `CENTRAL-STORE · Central store (stores)`.
     - **Scope** choose `Selected materials`.
     - In **Search or scan materials**, type `REG-INV-001`; tick the checkbox for
       `REG-INV-001 · Regression stock item`. Confirm `1 selected` shows.
     - **Note (optional)** enter `Regression cycle count`.
     - Leave **Blind count — hide expected quantities and variances until submit** ticked.
     - Click **Start count**.
  3. Confirm the detail page title **Cycle count <code>**, subtitle including `blind count`, the
     text **Blind count — expected quantities and variances stay hidden until submit.**, and a
     line list containing `REG-INV-001` under **New** and **Used / collected** conditions.
  4. Confirm the progress text shows `0/2 lines counted`, expected quantities are **not** shown
     (blind), and **Submit count** is disabled with hint
     **Count at least one line (enter 0 or use Counted zero) to submit.**
  5. In the **New** line, enter counted quantity **13** and press Enter (or tap elsewhere to blur).
     Wait for the status text `Saved <time>` and the line pill **Counted**.
  6. In the **Used / collected** line, click **Counted zero**. Confirm it is saved as counted.
  7. Test search: type `REG-INV-001` in **Scan barcode or search code/name, press Enter** and
     click **Find line**; confirm both lines match; clear the search.
  8. Confirm progress shows `2/2 lines counted` and **Submit count** is enabled.
  9. Click **Submit count**. In the dialog **Submit count <code>**, confirm the counted vs
     uncounted line summary and the blind-count note; click **Submit count**.
  10. Confirm the count result appears with status **Awaiting approval**, the callout
      **Count submitted — awaiting second-person approval for 1 variance adjustment**, and the
      report table revealing **Expected**, **Counted**, **Variance** (`-2`), **Result**
      **Variance**, and a linked **Adjustment** pill **Proposed** with **View adjustment**.
- **Expected result:** Starting a count snapshots expected stock and opens an in-progress sheet;
  blind mode hides expected/variance during counting; counts autosave; submit requires at least
  one counted line and a confirmation; submitting reveals variances, creates proposed adjustment(s)
  and leaves stock unchanged until approval.
- **Evidence:** Counting sheet (blind); submit dialog; submitted result with variance/adjustment.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-STK-09 — Second-person approval of count variance; count closes (P0)

- **Role:** `system_admin` (Local Admin) or `master_data_admin` (different user from submitter)
- **Precondition:** Session from RT-DASH-STK-08 is **Awaiting approval** with one proposed
  variance adjustment.
- **Steps:**
  1. Sign out and sign in as Local Admin (or Master Data Admin Dev).
  2. Open **Inventory → Pending material movements**. Confirm the proposed adjustment for
     `REG-INV-001` created by the count appears (decrease 2 pcs).
  3. Open it; confirm **Inventory decision** allows approval (and note optional); click
     **Approve movement**.
  4. Confirm green banner **Material movement approved.**
  5. Open **Inventory → Cycle counts**; open the count session again (or click **All cycle
     counts**). Confirm status is **Closed** (or **Closed with rejections** if the only variance
     was rejected), the report table shows the adjustment **Approved**, and the callout says
     **Count closed. No variance adjustments are awaiting a decision.**
  6. Repeat a variant with a rejected variance if you have time: create a second count with a
     variance, sign in as a different approver and **Reject movement** with a reason of 10–500
     characters; the count should end **Closed with rejections** and stock must not change.
  7. Confirm stock on hand for `REG-INV-001` changed only after approval (by the adjustment
     quantity, not by the raw counted figure).
- **Expected result:** The count closes automatically once all linked variance adjustments are
  decided; stock changes only through approved adjustments; rejected variances leave stock
  unchanged and mark the count **Closed with rejections**.
- **Evidence:** Count closed result; adjustment status; stock before/after.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-STK-10 — Cancel a count and start a recount (P1)

- **Role:** `inventory_user` (Inventory User Dev)
- **Precondition:** Ability to start a count (RT-DASH-STK-08 steps 1–2).
- **Steps:**
  1. Start a new count on `CENTRAL-STORE` for `REG-INV-001` (as in RT-DASH-STK-08).
  2. Click **Cancel count**. Confirm dialog **Cancel count <code>** explains no adjustments will
     be created.
  3. Leave **Cancellation reason (required)** empty and click **Cancel count** in the dialog;
     confirm an error is shown (reason required) and the count stays open.
  4. Enter `Started wrong scope.` and click **Cancel count** in the dialog.
  5. Confirm the sheet shows notice **Count cancelled — no adjustments were created.** and status
     **Cancelled**; callout shows the cancellation reason; no adjustments appear in Inventory.
  6. Open a **Closed** (or **Closed with rejections**) count from RT-DASH-STK-09 and click
     **Start recount**.
  7. Confirm you are on **New cycle count** with a callout **Recount linked to <previous code>**
     and a **View previous count** link; the location/scope are pre-filled. Click **Start count**
     to begin the recount (optional).
- **Expected result:** Cancelling requires a reason and confirmation, creates no adjustments, and
  keeps the cancelled session traceable. A closed count can be recounted from the previous count,
  which stays immutable.
- **Evidence:** Cancel dialog error; cancelled banner; recount linked callout.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

---

## 4. Known limitations / do not report

- Transfers do not support partial receipt; receive all lines or cancel before receipt.
- Transfer cancellation is only available while status is **Dispatched** (before receipt). After
  receipt, corrections use an adjustment or a transfer back.
- Receipts are one material per form submission; use **Save & add another** to keep supplier/GRN/
  location values for multiple lines. GRN line number is a short text field only.
- Receipts post directly; there is no approval step and no customer-release requirement.
- Cycle count sessions are one location per session; recounting is only offered for **Closed** and
  **Closed with rejections** sessions.
- The **Draft** status and a separate "Start count" step exist in the UI model, but the normal
  **New count → Start count** path creates the session already in progress (there is no dashboard
  path that leaves a count in Draft).
- Variance adjustments are ordinary inventory movements; approve/reject them on their movement
  detail page (see `runbook-dashboard-inventory.md`). There is no separate "count approval" screen.
- Counts create lines for both **New** and **Used / collected** conditions; a line left uncounted
  is excluded from submission.

## 5. Sign-off

| Tester | Date | Build/commit | Passed | Failed | Blocked | Notes |
|---|---|---|---|---|---|---|
| | | | | | | |
