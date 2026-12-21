# Regression Runbook — Dashboard · Inventory, Stock Movements, Holds, Locations

| Item | Value |
|---|---|
| Runbook ID | `RB-DASH-INVENTORY` |
| Platform | Dashboard web console (`http://127.0.0.1:3000`) |
| Module | Inventory (`/inventory`), record stock movement (`/inventory/new`), movement detail/decision (`/inventory/<id>`), stock holds (`/inventory/holds`), stock locations (`/inventory/locations`), projection health |
| Application-code baseline | `9bb5b8e` (2026-12-20) |
| Traces to | MW-01 (opening/adjustments), MW-02 (release gate), MW-03 (zero stock), MW-07 (negative override), MW-08 (minimums), MW-10 (pending signal), MW-11 (history), MW-13, MW-15 (projection health), MW-17 (reject reasons), UAT-08/12/21/22 |
| Related runbooks | `runbook-dashboard-materials.md`, `runbook-dashboard-stock-operations.md` |

## 1. What you are testing

The **Inventory** page is the stock control room:

- **Pending material movements** — proposed movements waiting for approval.
- **Stock on hand** — per material/location availability with minimum/reorder/status and filters.
- **Movement ledger** — every proposed/approved/rejected stock movement with filters.

You will test the full stock-movement lifecycle:

1. **Opening stock** — direct-posted once per material/location by `inventory_user` or `system_admin`.
2. **Adjustments** — always proposed; a **different** inventory-role user approves or rejects them.
3. **Negative stock** — blocked unless an authorised approver (`inventory_user` / `system_admin`,
   not the submitter) explicitly overrides with a reason and confirmation dialog.
4. **Reject/withdraw reasons** — mandatory, 10–500 characters.
5. **Holds** — reserve stock (reduce Available) without changing On hand.
6. **Locations** — master data for stores, vans and engineer kits.
7. **Projection health** — system-admin-only balance projection check/repair.

### Roles at a glance

| Role | Open Inventory | Post opening stock | Propose adjustment | Approve / reject movement | Negative-stock override | Holds / Locations | Projection health |
|---|---:|---:|---:|---:|---:|---:|---:|
| `inventory_user` | Yes | Yes | Yes | Yes (not own) | Yes (not own) | Yes | No |
| `master_data_admin` | Yes | **No** (option disabled) | Yes | Yes (not own) | **No** | Yes | No |
| `system_admin` | Yes | Yes | Yes | Yes (not own) | Yes (not own) | Yes | Yes |
| `reporting_manager` | No | — | — | — | — | — | — |
| `website_admin` | No | — | — | — | — | — | — |
| `field_visitor` | No | — | — | — | — | — | — |

## 2. Before you start

### Accounts

| Role | Account | Password |
|---|---|---|
| `inventory_user` | Inventory User Dev (`+447700900004`) | `InventoryDevPassw0rd!` |
| `master_data_admin` | Master Data Admin Dev (`+447700900003`) | `MasterDataDevPassw0rd!` |
| `system_admin` | Local Admin (`+919812345678`) | `LocalDevPassw0rd!` |
| `reporting_manager` | Reporting Manager Dev (`+919700000001`) | `ManagerDevPassw0rd!` |
| `website_admin` | Website Admin Dev (`+447700900005`) | `WebsiteDevPassw0rd!` |
| `field_visitor` | Field Visitor Dev (`+919876543210`) | `FieldDevPassw0rd!` |

### Test data preparation

1. Run `seed-demo --reset` (see `runbook-index.md` §2.1). Demo data includes `CENTRAL-STORE`
   (Central store), `MAT-DEMO-001` with 10 pcs on hand, `MAT-DEMO-002` with 5 bottles,
   `MAT-DEMO-003` with zero approved stock, and one pending proposed `used` movement on
   `TKT-DEMO-0002`.
2. Sign in as **Master Data Admin Dev**, open **Materials → Add material**, and create two clean
   test materials with Default location `CENTRAL-STORE · Central store`, Chargeable **unticked**:
   - `REG-INV-001` — Name `Regression stock item`, Unit `pcs`, Minimum level `5`, GST `18`.
   - `REG-INV-002` — Name `Regression override item`, Unit `pcs`, Minimum level blank, GST `18`.
   (If these codes already exist from an earlier run, use the next free number and adjust the
   material code in the steps.)

### Repeating cases

Movements change stock permanently. To repeat a clean run, ask the test lead to run
`seed-demo --reset` **and** recreate the two `REG-INV-*` materials, or use fresh material codes.
Submitted/approved movements cannot be deleted from the UI.

---

## 3. Test cases

### RT-DASH-INV-01 — Inventory overview, pending queue and sidebar badge (P0)

- **Role:** `master_data_admin` (Master Data Admin Dev)
- **Steps:**
  1. Sign in and click **Inventory** in the sidebar.
  2. Confirm page title **Inventory**, subtitle
     **Material movements waiting for approval, stock on hand and the current stock ledger.**
  3. Confirm header links/buttons: **Record stock movement**, **Materials**, **Receipts**,
     **Transfers**, **Cycle counts**, **Locations**, **Holds**, and a pending link
     **… pending · oldest …**. **Projection health** is **not** shown to master_data_admin.
  4. In **Pending material movements**, confirm the seeded proposed movement is listed
     (`MAT-DEMO-001` X-ray tube fuse 5A, `TKT-DEMO-0002`, `Used 2 pcs`, submitted by Local Admin,
     status **Proposed**).
  5. Confirm **Stock on hand** shows `MAT-DEMO-001` and `MAT-DEMO-002` with their locations,
     and **REG-INV-001/002** appear at zero stock (status **Out of stock** if minimum is set/zero).
  6. Confirm **Movement ledger** lists movements newest first with columns **When**, **Material**,
     **Movement**, **Ticket**, **Status**, **Submitted by**.
  7. Click the pending `MAT-DEMO-001` row; confirm it opens `/inventory/<id>`.
- **Expected result:** All three panels load; the pending movement is visible with correct
  quantity/status; clicking a row opens the movement detail; the sidebar **Inventory** badge shows
  the pending count when greater than zero.
- **Evidence:** Screenshot of the Inventory page with all panels visible.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-INV-02 — Stock on hand summary cards and filters (P1)

- **Role:** `inventory_user` (Inventory User Dev)
- **Steps:**
  1. Open **Inventory**.
  2. In **Stock on hand**, click each summary card in turn:
     - **Below minimum** (sub-label **Out of stock or below threshold · show rows**)
     - **Out of stock** (sub-label **Available at or below zero**)
     - **Below threshold only** (sub-label **Between zero and threshold**)
     - **In stock** (sub-label **At or above threshold**)
     - **No minimum set** (sub-label **Excluded from low-stock count**)
  3. After each click, confirm the **Status** filter shows the matching selection and the table
     rows match; click **Clear** to remove filters.
  4. Type `REG-INV-001` in **Material search**, choose **Location** `CENTRAL-STORE · Central store`,
     choose **Status** `All statuses`, **Stock view** `All stock`, click **Apply stock filters**.
  5. Change **Stock view** to `New for replacement`, apply, then to `Used collected`, apply, then
     clear.
  6. Create a quick check: create a material with **no default location** in Materials (or use an
     existing one) and return to Inventory with no filters applied.
- **Expected result:**
  - Summary cards display counts and clicking one filters the table; the active card is
    highlighted.
  - **Reorder total** is shown as a non-clickable summary card (sum of per-location shortfall).
  - Filters combine correctly; **Clear** resets all stock filters.
  - A material with no default location and stock rows appears under **No default location** with
    a **Set default location** link (unassigned section).
- **Evidence:** One filtered screenshot and the summary card strip.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-INV-03 — Movement ledger filters (P1)

- **Role:** `inventory_user` (Inventory User Dev)
- **Steps:**
  1. In **Movement ledger**, open the **Movement** select and confirm the options:
     **All movements**, **Used**, **Damaged**, **Returned**, **Replaced**, **Adjustment**,
     **Opening stock**, **Supplier receipt**, **Field return**, **Transfer out**, **Transfer in**.
  2. Choose **Opening stock** (if none exist yet, run RT-DASH-INV-04 first then return), click
     **Apply filters**; confirm only opening movements appear.
  3. Clear; choose **Location** `CENTRAL-STORE · Central store`, click **Apply filters**; confirm
     rows are at that location.
  4. Clear; set **From (UTC)** to today's date and **To (UTC)** to tomorrow's date; apply and confirm
     today's rows appear.
  5. Clear; choose **Movement** `Used`, **Centre** `Sunrise Multispeciality Clinic`, apply and
     confirm only matching movements are listed.
- **Expected result:** Filters apply and persist in the URL; **Clear** appears when a filter is
  active; if no rows match, the empty state **No movements match these filters** is shown.
- **Evidence:** Filtered ledger screenshot.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-INV-04 — Record opening stock (direct post) (P0)

- **Role:** `inventory_user` (Inventory User Dev)
- **Precondition:** `REG-INV-001` exists with default location `CENTRAL-STORE` and no movements.
- **Steps:**
  1. On **Inventory**, click **Record stock movement** (page title **Record stock movement**).
  2. In **Choose material**, type `REG-INV-001` in the search box and click **Search**.
  3. Confirm the result row shows name, `REG-INV-001`, unit `pcs`, default location
     `CENTRAL-STORE` and a **Select** button; click the row.
  4. Confirm **Selected material** details are shown and a **Change material** link exists.
  5. Leave **Movement kind** as **Opening stock** (description: *First stock at a location. Posts
     immediately once per material and location.*).
  6. Confirm **Location** defaults to `CENTRAL-STORE · Central store · stores`.
  7. Enter **Quantity (pcs)** `10`.
  8. Leave **Condition** `New`.
  9. Confirm there is **no** **Received cost price (₹)** field for inventory_user.
  10. In **Reason for opening stock**, click the preset chip **Opening stock at go-live**
      (or type your own reason of at least 10 characters).
  11. Check **Impact preview** on the right: Current on hand `0 pcs`, Opening quantity `+10 pcs`,
      Projected on hand `10 pcs`; no negative warning.
  12. Click **Record opening stock**.
- **Expected result:**
  - You are taken to the movement detail page with a green banner
    **Opening stock recorded — 10 pcs at CENTRAL-STORE.** followed by the new balance
    (on hand `10 pcs`, available `10 pcs`) and links **View in inventory**, **Record another**,
    **View material**.
  - The movement status is **Approved**, movement type **Opening stock**.
  - In **History** (sidebar or History panel) an opening audit event is present with the reason.
  - Back on **Inventory**, `REG-INV-001` on hand is `10 pcs`, status **In stock**; the Movement
    ledger contains an **Opening stock** row with status **Approved**.
- **Evidence:** Success banner; Inventory row/ledger; History panel.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-INV-05 — Opening stock can be posted only once per location (P1)

- **Role:** `inventory_user` (Inventory User Dev)
- **Precondition:** Opening stock already posted for `REG-INV-001` at `CENTRAL-STORE`.
- **Steps:**
  1. Open **Inventory → Record stock movement**.
  2. Select `REG-INV-001`; choose **Movement kind** **Opening stock**.
  3. Choose **Location** `CENTRAL-STORE · Central store`, enter Quantity `5`, enter reason
     `Second opening attempt for regression.`
  4. Click **Record opening stock**.
- **Expected result:** The form shows a red error banner
  **Opening stock has already been posted for this material at this location. Use an adjustment or
  supplier receipt instead.** with a **View material stock** link. No new movement is created and
  on hand stays `10 pcs`.
- **Evidence:** Error banner.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-INV-06 — Propose an adjustment and approve it as a second person (P0)

- **Role:** `inventory_user` submits; `master_data_admin` (or `system_admin`) approves
- **Precondition:** `REG-INV-001` has 10 pcs on hand at `CENTRAL-STORE`; `REG-INV-002` exists with
  0 on hand.
- **Steps:**
  1. **As Inventory User Dev:** open **Inventory → Record stock movement** → choose `REG-INV-001`.
  2. Select **Movement kind** **Adjustment — increase**
     (*Add stock after a count or correction. Creates a proposed movement for a second approver.*).
  3. Confirm Location `CENTRAL-STORE · Central store`; enter **Quantity (pcs)** `5`;
     Condition **New**; click reason preset **Physical count correction**.
  4. Confirm Impact preview shows Adjustment `+5 pcs` and Projected on hand `15 pcs`.
  5. Click **Submit increase for approval**.
  6. Confirm the movement detail shows a green banner
     **Adjustment submitted for approval — increase 5 pcs at CENTRAL-STORE.** and status **Proposed**.
  7. Confirm the panel says **A different inventory approver must approve it; stock changes only after approval.**
     and, on the right, the **Inventory decision** panel shows the callout
     **Second-person approval required** (*You submitted this movement, so a different inventory
     approver must approve it. You can withdraw it with a reason.*) with only **Withdraw movement**
     — no **Approve movement** button. Record the movement ID/URL (`/inventory/<id>`).
  8. Confirm **Inventory** on hand for `REG-INV-001` is still `10 pcs` in **Stock on hand**
     (pending proposal is shown in Proposed / Incoming pending, not posted).
  9. **Sign out** and sign in as **Master Data Admin Dev**. Open **Inventory** → click the new
     adjustment in **Pending material movements** (or open the recorded URL).
  10. In **Stock impact** confirm Current on hand `10 pcs`, This movement `+5 pcs`,
      Projected after approval `15 pcs`.
  11. In **Approval note (optional)**, type `Count sheet verified.` and click **Approve movement**.
  12. Confirm you return to **Inventory** with green banner **Material movement approved.**
  13. Open the movement again: status **Approved**, **Approved by** shows Master Data Admin Dev,
      **Approval note** shows your note; **Stock impact** Current on hand `15 pcs`.
  14. Confirm **Stock on hand** shows `15 pcs` and the Movement ledger has the adjustment as
      **Approved**.
- **Expected result:** Adjustment is proposed (not posted), cannot be approved by the submitter,
  and posts only after a different inventory-role user approves it. Stock, history and ledger update
  after approval.
- **Evidence:** Submission banner; submitter decision panel; approval banner; updated stock row.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-INV-07 — Adjustment decrease and rejection requires a reason (P0)

- **Role:** `inventory_user` submits; `master_data_admin` rejects
- **Precondition:** `REG-INV-001` has 15 pcs on hand at `CENTRAL-STORE`.
- **Steps:**
  1. **As Inventory User Dev:** **Inventory → Record stock movement** → select `REG-INV-001`.
  2. Choose **Movement kind** **Adjustment — decrease**. Note Condition defaults to **Used**.
  3. Enter **Quantity (pcs)** `2`; click reason preset **Damaged or lost stock**;
     click **Submit decrease for approval**.
  4. Confirm green banner
     **Adjustment submitted for approval — decrease 2 pcs at CENTRAL-STORE.** and status **Proposed**.
     Record the movement URL.
  5. **Sign out** and sign in as Master Data Admin Dev; open the movement.
  6. Leave **Reason for rejection** empty and click **Reject movement**.
  7. Confirm an inline red error appears:
     **Reason for rejecting must be at least 10 characters.** and nothing is submitted.
  8. Click the preset chip **Wrong quantity counted** (or type a reason of 10–500 characters).
  9. Click **Reject movement**.
  10. Confirm you return to **Inventory** with green banner **Material movement rejected.**
  11. Open the movement again: status **Rejected**; sidebar shows **Reason for rejection** with
      `Wrong quantity counted` and **Decided by** Master Data Admin Dev. Stock impact still shows
      current on hand `15 pcs`.
  12. Sign in as Inventory User Dev and confirm the same reason is visible and stock on hand is
      still `15 pcs`.
- **Expected result:** Decrease adjustment is proposed; rejecting without a reason is blocked inline
  (and would also be rejected by the server); a valid reason rejects the movement; stock is not
  changed; the reason is stored and shown to the submitter.
- **Evidence:** Inline error; rejected movement detail with reason.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-INV-08 — Submitter withdraws their own proposed movement (P1)

- **Role:** `inventory_user` (Inventory User Dev)
- **Precondition:** `REG-INV-001` has 15 pcs on hand. Submit a new **Adjustment — increase**
  of `4` pcs (reason `Withdraw test proposal`).
- **Steps:**
  1. On the newly submitted movement detail (as Inventory User Dev), leave
     **Reason for withdrawing (required, 10–500 characters)** empty and click **Withdraw movement**.
  2. Confirm inline error **Reason for rejecting must be at least 10 characters.**
  3. Type `Submitted by mistake during regression.` and click **Withdraw movement**.
  4. Confirm you return to **Inventory** with green banner **Material movement rejected.**
  5. Open the movement again: status **Rejected**; sidebar title **Reason for withdrawal** shows
     your text; **Decided by** shows Inventory User Dev (self-withdrawal); stock on hand unchanged
     at `15 pcs`.
- **Expected result:** A submitter cannot approve/decline someone else's way; they can withdraw
  their own proposal with a valid reason; the movement becomes Rejected and stock is unchanged.
- **Evidence:** Withdrawn movement detail with withdrawal reason.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-INV-09 — Negative stock is blocked for non-override approvers (P0)

- **Role:** `inventory_user` submits; `master_data_admin` tries to approve
- **Precondition:** Arrange a material with **1 pc** on hand at `CENTRAL-STORE` (for example
  `REG-INV-002`: post opening stock `1 pc` as Inventory User Dev).
- **Steps:**
  1. **As Inventory User Dev:** submit an **Adjustment — decrease** of `3` pcs on `REG-INV-002`
     at `CENTRAL-STORE` (reason `Negative stock block test`).
  2. Confirm the form allowed submission; the movement detail shows **Proposed**.
  3. **Sign out** and sign in as **Master Data Admin Dev**; open that movement.
  4. In **Stock impact** confirm the warning
     **Approving would take on hand to -2 pcs at CENTRAL-STORE.** and the hint says your role
     cannot override negative stock.
  5. Confirm there is **no** **Override negative stock** checkbox/section for this role.
  6. Click **Approve movement**.
  7. Confirm a red error banner appears (negative stock blocked message) with links
     **Record opening stock** / **Add stock by adjustment** and a note that you can reject the
     movement with a reason. The movement stays **Proposed** and stock on hand stays `1 pc`.
- **Expected result:** Approval that would drive stock below zero is blocked for a role without
  override authority; stock and status are unchanged; the banner explains how to resolve it.
- **Evidence:** Warning banner + red error after approve.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-INV-10 — Negative-stock override with reason and confirmation (P0)

- **Role:** `system_admin` (Local Admin) — an authorised override role, not the submitter
- **Precondition:** The same proposed decrease of `3` pcs on `REG-INV-002` (1 pc on hand) from
  RT-DASH-INV-09 is still **Proposed** (or submit a fresh one as Inventory User Dev).
- **Steps:**
  1. Sign in as **Local Admin** and open the proposed movement from **Inventory** pending queue.
  2. Confirm the sidebar **Inventory decision** shows the **Override negative stock** section with
     the warning **Approval would take stock below zero** and the projected summary
     (`on hand 1 pcs, movement -3 pcs, projected after approval -2 pcs`).
  3. Tick **I approve taking stock below zero**. Confirm the override reason field
     **Override reason (required, 10–500 characters)** and **Confirmation summary** appear.
  4. Leave the override reason empty and click **Approve movement**. Confirm inline error
     **Override reason must be at least 10 characters.**
  5. Type `Approved stock exception; stocktake follow-up planned.` and click **Approve movement**.
  6. Confirm a modal dialog **Confirm negative-stock override** appears with the stock summary,
     the reason and the warning that this is an audited negative-stock exception.
  7. Click **Cancel** first — dialog closes, movement stays Proposed.
  8. Click **Approve movement** again, then in the dialog click **Confirm override approval**.
  9. Confirm you return to **Inventory** with green banner
     **Approved with negative-stock override by Local Admin.**
  10. Open the movement again: status **Approved**, current on hand `-2 pcs`; **Stock impact**
      shows the yellow banner **Negative stock — exception** with the guidance about clearing it.
  11. Confirm `REG-INV-002` in **Stock on hand** shows status **Negative exception** and the
      **Materials** card shows the same exception; History shows the override event.
- **Expected result:** Override approval requires the checkbox, a 10–500 character reason and a
  final confirmation dialog; cancelling changes nothing; confirming posts the movement, takes on
  hand negative and is recorded as an audited exception.
- **Evidence:** Override section; confirmation dialog; success banner; negative exception row.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-INV-11 — Holds reserve stock without changing on-hand (P1)

- **Role:** `inventory_user` (Inventory User Dev)
- **Precondition:** `REG-INV-001` has 15 pcs on hand at `CENTRAL-STORE`; `REG-INV-002` is negative
  at `CENTRAL-STORE` (from RT-DASH-INV-10).
- **Steps:**
  1. Open **Inventory** and click **Holds** (or go to `/inventory/holds`).
  2. Confirm page title **Stock holds** and subtitle
     **Reserve stock for a job without consuming it. Holds reduce available stock, never on-hand.**
  3. In **Create a hold**, search `REG-INV-001` in **Find a material by code or name**, click
     **Search**, then choose **Material** `REG-INV-001 · Regression stock item`,
     **Location** `CENTRAL-STORE · Central store`, **Quantity** `4`,
     leave **Expires at (optional)** blank, **Source type** `manual`,
     **Source note (optional)** `Quotation Q-REG-1`.
  4. Click **Create hold**.
  5. Confirm banner
     **Hold created. Available stock is reduced until it is released or expires.**
  6. In the **Holds** table confirm a row for `REG-INV-001` at `CENTRAL-STORE`, quantity `4`,
     status **Active**, with expiry ~30 days ahead.
  7. Open **Inventory → Stock on hand** and confirm `REG-INV-001` at `CENTRAL-STORE`:
     On hand still `15 pcs`, Held `4`, Available `11 pcs`.
  8. Return to **Holds** and try to create a hold for `REG-INV-001` quantity `999`.
     Expect red banner **Not enough available stock for that hold. Reduce the quantity or record
     opening stock.**
  9. Try to create a hold for `REG-INV-002` at `CENTRAL-STORE` quantity `1`.
     Expect red banner **This material has negative on-hand stock at that location. Clear the
     negative balance with a receipt or adjustment before creating holds.**
  10. On the active `REG-INV-001` hold row, type `No longer needed` in **Release reason (optional)**
      and click **Release**.
  11. Confirm banner **Hold released. The reserved quantity is available again.**; row status
      becomes released (no Release form shown) and **Inventory** shows Held `0`, Available `15 pcs`,
      On hand `15 pcs`.
- **Expected result:** Holds reduce Available only; over-reserving and holding negative stock are
  blocked with the exact messages; release restores Available; on-hand never changes due to a hold.
- **Evidence:** Hold created banner + stock row; block error; release banner.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-INV-12 — Stock locations create, deactivate and availability view (P1)

- **Role:** `inventory_user` (Inventory User Dev)
- **Steps:**
  1. From **Inventory** click **Locations** (or `/inventory/locations`). Confirm page title
     **Stock locations**.
  2. In **Add a location** enter **Code** `REG-VAN-01`, **Name** `Regression van 1`,
     **Kind** `Van`, leave Engineer user id and Warehouse location id blank.
     Click **Create location**.
  3. Confirm banner **Location created.** and the Location master table shows `REG-VAN-01` /
     `Regression van 1`, kind `van`, status Active, with a **Deactivate** button.
  4. Click **Deactivate** on `REG-VAN-01`; confirm banner **Location updated.** and status
     **Inactive** with button **Activate**.
  5. Click **Activate**; confirm status **Active**.
  6. In the **Availability** panel click **New**, then **Used/collected**, then **All** and confirm
     the table columns Material, Location, On hand, New, Used/collected, Held, Available.
  7. Optional negative: try **Add a location** with blank Code/Name and submit; browser `required`
     validation prevents submit, or the page shows a red error.
- **Expected result:** Location create/deactivate/activate works with banners; availability view
  links filter the table; active location appears in subsequent movement location dropdowns.
- **Evidence:** Location created; deactivated state.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-INV-13 — Balance projection health check (system admin) (P1)

- **Role:** `system_admin` (Local Admin)
- **Steps:**
  1. Open **Inventory**. Confirm the **Balance projection health** panel appears above the
     pending movements panel (system admin only).
  2. Confirm the panel shows a status pill (for example **Not checked** or **In sync**),
     **Last checked**, and a **Run check** button.
  3. Click **Run check**. Confirm the status updates (normally **In sync** with
     `Projected balances match the immutable ledger. Repair stays unavailable while in sync.`).
  4. Confirm **Repair** is not shown / disabled while in sync.
  5. Sign in as `inventory_user` and open **Inventory**: the projection panel must not be shown.
- **Expected result:** System admin can run the read-only check; it reports in-sync on clean data
  and updates the last-checked time. Non-system-admin roles do not see the panel.
- **Evidence:** Panel before/after check.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-INV-14 — Projection drift repair (P2, conditional)

- **Role:** `system_admin` (Local Admin)
- **Precondition:** A **Drift detected** state must exist (only the test lead can arrange drift on a
  test database; do not attempt to create drift from the UI). If status is **In sync** or
  **Not checked**, mark this case `BLOCKED` / `NOTED` and stop.
- **Steps:**
  1. On **Inventory → Balance projection health**, click **Run check**; confirm the drift table
     lists Material, Location, Projected on hand, Ledger on hand, Difference (ledger − projected)
     and Other differing fields.
  2. Click **Repair**. In the dialog **Repair balance projection**, read the scope and consequence
     text (*Only projected balances are rebuilt from the immutable ledger; ledger movements are
     not changed. This action is audited.*).
  3. Enter a reason shorter than 10 characters and click **Confirm repair**; expect inline error
     about a repair reason of 10–500 characters.
  4. Enter `Rebuilt projection after regression drift check.` and click **Confirm repair**.
  5. Confirm green banner **Projection repaired — ledger unchanged; N balance(s) corrected.** and
     status becomes **In sync**.
- **Expected result:** Repair requires a valid reason and confirmation; it rebuilds projections
  only, leaves ledger movements untouched, and records the action in Audit.
- **Evidence:** Drift table; repair dialog; success banner.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED [ ] NOTED — Defect ID: ________

### RT-DASH-INV-15 — Inventory access and role restrictions (P0)

- **Role:** see steps
- **Steps:**
  1. Sign in as `reporting_manager`, open `/inventory`. Expect **No access**.
  2. Sign in as `website_admin`, open `/inventory`. Expect **No access**.
  3. Sign in as `field_visitor`, open `/inventory`. Expect **No access**.
  4. Sign in as `master_data_admin`, open **Inventory → Record stock movement** and select a
     material. Confirm **Opening stock** radio is disabled with the hint
     **Only inventory users or system admins can post opening stock.**
     and the form starts on **Adjustment — increase**.
  5. Sign in as `system_admin`, open **Record stock movement** and select a material. Confirm
     **Opening stock** is enabled and the **Received cost price (₹)** field is shown for openings.
- **Expected result:** Only the three inventory roles can open Inventory; master_data_admin cannot
  post opening stock; system_admin can; non-inventory roles see No access.
- **Evidence:** Denied page for one role; disabled opening option for master data; cost field for
  system admin.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

---

## 4. Known limitations / do not report

- Posted/approved/rejected movements cannot be deleted or edited; corrections are new adjustments.
- There is no button to change a submitted proposal's quantity; withdraw it (with a reason) and
  submit a new one.
- Opening stock can be posted only once per material/location and never needs a customer release.
- Adjustments never need a customer release. **Used/replaced** consumption of a **chargeable**
  material on a **customer-billable** ticket needs an approved quotation/PO release; that gate is
  enforced by the backend when proposing/approving ticket movements (see commercial scope). The
  dashboard movement form does not create releases.
- Holds reduce Available only; on-hand changes when an approved movement posts.
- Negative stock can still exist after an explicitly authorised override; the UI shows
  **Negative exception** and blocks new holds until cleared with a receipt or positive adjustment.
- Movement history on the detail page is read-only; the sidebar **Refresh** link reloads the page.
- The "No other approver available" warning appears only when the submitter was the only eligible
  approver; resolve by assigning another inventory/system admin user.
- Date filters for the movement ledger are UTC dates. A movement created late in the local day may
  appear on the next/previous UTC date.

## 5. Sign-off

| Tester | Date | Build/commit | Passed | Failed | Blocked | Notes |
|---|---|---|---|---|---|---|
| | | | | | | |
