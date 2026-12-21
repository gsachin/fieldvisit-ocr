# Regression Runbook — Dashboard · Materials Master

| Item | Value |
|---|---|
| Runbook ID | `RB-DASH-MATERIALS` |
| Platform | Dashboard web console (`http://127.0.0.1:3000`) |
| Module | Materials (`/inventory/materials`), add/edit material, pricing/GST/cost, minimums, image, lifecycle, material history |
| Application-code baseline | `9bb5b8e` (2026-12-20) |
| Traces to | MW-03, MW-04, MW-05, MW-06, MW-08, MW-09, MW-11, DEC-02, UAT-21 |
| Related runbooks | `runbook-dashboard-inventory.md`, `runbook-dashboard-access.md` |

## 1. What you are testing

The **Materials** page is the part master used by field visits and stock movements: identity
(code, name, unit, category, part number, barcode), commercial details (chargeable flag, sale
price, GST, HSN/SAC, cost price), stock rules (minimum level, default location, per-location
override) and image. Materials are **never deleted** — they are deactivated and reactivated.

Role rules you are verifying:

| Role | Open `/inventory/materials` | Edit stock fields | Edit commercial fields (chargeable, price, GST, HSN, cost) | See cost/valuation |
|---|---:|---:|---:|---:|
| `inventory_user` | Yes | Yes | No — fields locked/omitted | No |
| `master_data_admin` | Yes | Yes | Yes | Yes |
| `system_admin` | Yes | Yes | Yes | Yes |
| `reporting_manager` | No (**No access**) | — | — | — |
| `website_admin` | No (**No access**) | — | — | — |
| `field_visitor` | No (**No access**) | — | — | — |

## 2. Before you start

### Accounts

| Role | Account | Password |
|---|---|---|
| `master_data_admin` | Master Data Admin Dev (`+447700900003`) | `MasterDataDevPassw0rd!` |
| `inventory_user` | Inventory User Dev (`+447700900004`) | `InventoryDevPassw0rd!` |
| `system_admin` | Local Admin (`+919812345678`) | `LocalDevPassw0rd!` |
| `reporting_manager` | Reporting Manager Dev (`+919700000001`) | `ManagerDevPassw0rd!` |
| `website_admin` | Website Admin Dev (`+447700900005`) | `WebsiteDevPassw0rd!` |
| `field_visitor` | Field Visitor Dev (`+919876543210`) | `FieldDevPassw0rd!` |

### Test data

- Run `seed-demo --reset` once (see `runbook-index.md` §2.1). It creates active stock location
  `CENTRAL-STORE` (Central store) and demo materials `MAT-DEMO-001`, `MAT-DEMO-002`, `MAT-DEMO-003`.
- Use unique codes for new materials: `REG-MAT-001`, `REG-MAT-002`, … If a code already exists
  from an earlier run, either use the next number or ask the test lead to reset the demo data.
- A small test image (JPEG/PNG/WebP, ≤5 MB) for the image cases.

### Navigation reminder

- Left sidebar → **Materials** opens `/inventory/materials`.
- The older address `/admin/materials` does not exist (shows 404); always use `/inventory/materials`.

---

## 3. Test cases

### RT-DASH-MAT-01 — Materials list, search and stock filters (P0)

- **Role:** `master_data_admin` (Master Data Admin Dev)
- **Steps:**
  1. Click **Materials** in the sidebar.
  2. Confirm the page title is **Materials** and the header shows **Add material**, an **Inventory**
     link, and a count `X active of Y`.
  3. Confirm the three demo materials are listed (`MAT-DEMO-001` X-ray tube fuse 5A,
     `MAT-DEMO-002` Ultrasound probe gel, `MAT-DEMO-003` Cooling fan assembly) and each card shows
     image/placeholder, name, code, stock status, chargeable pill, category, minimum and status.
  4. Type `MAT-DEMO-001` in **Search by code or name** and click **Search**.
  5. Click **Clear**.
  6. Click the stock filter chips **All materials**, **Below minimum**, **No stock** in turn.
- **Expected result:**
  - Search narrows the cards to matching code/name; **Clear** restores the full list.
  - The active chip is highlighted and the list filters by stock status
    (`Below minimum` = locations below minimum; `No stock` = out-of-stock locations).
  - If nothing matches, the empty state shows **No materials match** with a hint.
- **Evidence:** Screenshot of the list and one filtered result.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-MAT-02 — Create a non-chargeable material (P0)

- **Role:** `master_data_admin` (Master Data Admin Dev)
- **Steps:**
  1. On **Materials**, click **Add material** (page title **Add material**).
  2. Under **Identity**, fill:
     - **Code** `REG-MAT-001`
     - **Name** `Regression filter kit`
     - **Unit** `pcs`
     - **Category** `Spares`
     - **Part number** `PN-REG-001`
     - **Barcode** `8900000000017`
  3. Under **Pricing & tax**, leave **Chargeable part** unchecked. Leave **Sale price (₹)** empty.
     Enter **GST rate (%)** `18`, **HSN/SAC** `90221400`, **Cost price (₹)** `100`.
  4. Under **Stock rules**, enter **Minimum level** `5` and choose **Default location**
     `CENTRAL-STORE · Central store`.
  5. Under **Description & image**, enter Description `Synthetic regression material`,
     leave **Serialised part** unchecked, and optionally choose a small test image in **Image**.
  6. Click **Create material**.
- **Expected result:**
  - You return to `/inventory/materials` with a green banner **Material created.**
  - `REG-MAT-001` appears in the list with a **Non-chargeable** pill, `₹0.00 · GST 18%`,
    `Min 5`, and status **Active**.
  - If an image was chosen, the card shows its thumbnail.
  - In the material detail, **Pricing & tax** shows Chargeable `Non-chargeable`,
    Sale price `₹0.00`, GST rate `18%`, HSN/SAC `90221400`, Cost price `₹100.00`, and
    Stock valuation (if cost set and stock exists).
- **Evidence:** Success banner; new card; detail panel.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-MAT-03 — Create a chargeable material with commercial fields (P0)

- **Role:** `master_data_admin` (Master Data Admin Dev)
- **Steps:**
  1. Click **Add material**.
  2. Fill Identity: Code `REG-MAT-002`, Name `Regression x-ray fuse`, Unit `pcs`,
     Category `Spares`.
  3. Under **Pricing & tax**, tick **Chargeable part**. Enter **Sale price (₹)** `150.50`,
     **GST rate (%)** `18`, **HSN/SAC** `90221400`, **Cost price (₹)** `90.25`.
  4. Stock rules: **Minimum level** `3`, **Default location** `CENTRAL-STORE · Central store`.
  5. Click **Create material**.
- **Expected result:**
  - Green banner **Material created.** followed by the chargeable note:
    **Chargeable part — customer-billable consumption will require an approved release.**
    with a **Release policy help** expandable.
  - The card shows a **Chargeable** pill and `₹150.50 · GST 18%`.
  - The detail page shows sale price `₹150.50`, GST `18%`, cost `₹90.25`.
- **Evidence:** Banner + card.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-MAT-04 — Pricing validation blocks invalid values inline (P1)

- **Role:** `master_data_admin` (Master Data Admin Dev)
- **Precondition:** On **Add material**; no need to submit successfully.
- **Steps (try each, then correct the field before moving on):**
  1. Enter Code `REG-MAT-003`, Name `Validation test`, Unit `pcs`.
  2. Tick **Chargeable part**, leave **Sale price (₹)** blank, click **Create material**.
     Expect inline error **Enter a sale price above ₹0 or untick Chargeable part.** and no page change.
  3. Untick **Chargeable part**, type `10` in **Sale price (₹)**, click **Create material**.
     Expect inline error **Sale price must be ₹0 for a non-chargeable part.**
  4. Enter **Sale price (₹)** `-5`. Expect **Amount cannot be negative.**
  5. Enter **Sale price (₹)** `12.345`. Expect **Enter an amount with at most 2 decimal places.**
  6. Enter **GST rate (%)** `101`. Expect **GST rate must be between 0% and 100%.**
  7. Enter **GST rate (%)** `18.123`. Expect **Enter a GST rate with at most 2 decimal places.**
  8. Enter **Cost price (₹)** `abc`. Expect **Enter a valid amount using digits and a decimal point.**
- **Expected result:** Each invalid value shows the inline red message under the field, the first
  invalid field receives focus, and the form is not submitted (URL stays `/inventory/materials/new`,
  no banner on the list page). Correcting the field clears its error.
- **Evidence:** Screenshot of two inline errors (for example steps 2 and 6).
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-MAT-05 — Duplicate code, barcode and part number are rejected (P1)

- **Role:** `master_data_admin` (Master Data Admin Dev)
- **Precondition:** `REG-MAT-001` exists from RT-DASH-MAT-02.
- **Steps:**
  1. Open **Add material**. Enter Code `REG-MAT-001`, Name `Duplicate code test`, Unit `pcs`,
     untick Chargeable, enter GST `18`. Click **Create material**.
  2. Confirm the red banner on the Materials list reads
     **A material with that code already exists.**
  3. Open **Add material**. Enter Code `REG-MAT-005`, Name `Duplicate barcode test`, Unit `pcs`,
     untick Chargeable, Barcode `8900000000017`, GST `18`. Submit.
  4. Confirm the red banner reads **Another material already uses that barcode.**
  5. Repeat with Code `REG-MAT-006`, Name `Duplicate part number test`, Part number `PN-REG-001`,
     GST `18`. Submit.
  6. Confirm the red banner reads **Another material already uses that part number.**
- **Expected result:** Each duplicate is rejected with the exact message; no duplicate material is
  created (search the list to confirm).
- **Evidence:** Screenshot of each error banner.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-MAT-06 — Inventory user edits stock fields but commercial fields are locked (P0)

- **Role:** `inventory_user` (Inventory User Dev)
- **Precondition:** `REG-MAT-002` exists from RT-DASH-MAT-03; signed in as Inventory User Dev.
- **Steps:**
  1. Click **Materials** in the sidebar (page must open — inventory user has access).
  2. Find `REG-MAT-002` and click **Edit** (or open the detail then **Edit**).
  3. Check the **Pricing & tax** section:
     - **Chargeable part**, **Sale price (₹)**, **GST rate (%)** and **HSN/SAC** are disabled/greyed.
     - The sale price and GST labels show **· Locked**.
     - There is **no Cost price field**.
     - A hint reads **Only master-data or system admins can edit commercial pricing. Your role can update stock fields.**
  4. Change **Name** to `Regression x-ray fuse updated`, **Minimum level** to `4`,
     **Category** to `Electrical`, and click **Save changes**.
  5. Confirm green banner **Material updated.**
  6. Open `REG-MAT-002` detail and confirm Name/Min/Category changed and the commercial values
     are still Sale price `₹150.50`, GST `18%`, Chargeable **Chargeable** (unchanged).
- **Expected result:** Inventory user can edit stock/identity fields and save; commercial fields
  are visibly locked and omitted from the save; existing pricing is preserved. No cost/valuation
  is shown to inventory user anywhere.
- **Evidence:** Locked pricing section; success banner; detail page.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-MAT-07 — Inventory user can create a material without pricing (P1)

- **Role:** `inventory_user` (Inventory User Dev)
- **Steps:**
  1. On **Materials**, click **Add material**.
  2. Confirm pricing fields are locked/hidden and there is no cost field.
  3. Fill Code `REG-MAT-004`, Name `Inventory user material`, Unit `box`, Category `Consumables`,
     Minimum level `2`, Default location `CENTRAL-STORE · Central store`.
  4. Click **Create material**.
- **Expected result:** Material is created with banner **Material created.**; it is
  **Non-chargeable**, sale price `₹0.00`, and no cost line is visible.
- **Evidence:** Success banner and card.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-MAT-08 — Edit locks: code, unit and serialised (P0)

- **Role:** `master_data_admin` (Master Data Admin Dev)
- **Precondition:** `REG-MAT-001` exists with no stock movements.
- **Steps:**
  1. Open `REG-MAT-001` detail → click **Edit**.
  2. Confirm **Code** is disabled with hint **The code cannot change.**
  3. Change **Unit** from `pcs` to `pack`, tick **Serialised part**, and click **Save changes**.
  4. Confirm banner **Material updated.**
  5. Open `REG-MAT-001` detail: Unit shows `pack`, Serialised shows `Yes`.
  6. Now record an opening stock or adjustment for `REG-MAT-001` (see `runbook-dashboard-inventory.md`
     RT-DASH-INV-04; opening 1 unit at CENTRAL-STORE is enough), then return to **Edit**.
  7. Confirm **Unit** is now disabled with the label **Unit · Locked** and the hint
     **Unit cannot change because stock or ledger history exists for this material…**.
  8. Confirm **Serialised part** is disabled with **· Locked** and the hint
     **Serial tracking cannot change while stock, holds or pending movements exist. Resolve items first.**
- **Expected result:** Before history, unit and serialised can be edited. Once stock/ledger history
  exists, both fields lock and explain why; saving other fields (for example Name) still works and
  does not change the locked values.
- **Evidence:** Edit page before and after stock exists.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-MAT-09 — Global and per-location minimum levels (P1)

- **Role:** `master_data_admin` (Master Data Admin Dev)
- **Precondition:** `REG-MAT-001` exists; signed in as master data admin.
- **Steps:**
  1. Open `REG-MAT-001` → **Edit**.
  2. Set **Minimum level** `5`.
  3. Expand **Per-location minimums (optional)**. In the field for
     `CENTRAL-STORE · Central store`, enter `8`.
  4. Click **Save changes**. Confirm banner **Material updated.**
  5. Open `REG-MAT-001` detail. In **Stock by location** confirm **Min** shows `8` with source
     label **Location override** and **Reorder** reflects the shortfall (or `—` when stock meets
     the minimum).
  6. Edit again: clear the CENTRAL-STORE override to blank, keep global minimum `5`, save.
  7. Confirm detail shows **Min** `5` with source **Global minimum**.
  8. Edit again: clear **Minimum level** to blank, save; confirm detail shows **Min** `—` and
     status **No minimum set** (once stock exists) with **Reorder** `—`.
- **Expected result:** Global minimum applies by default; a per-location value overrides it and is
  labelled **Location override**; clearing the override falls back to **Global minimum**; blank
  global minimum shows **No minimum set**.
- **Evidence:** Detail panels at steps 5, 7 and 8.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-MAT-10 — Material image upload, replace and remove (P1)

- **Role:** `master_data_admin` (Master Data Admin Dev)
- **Precondition:** `REG-MAT-001` has no image yet; prepare 2 small test images (JPEG/PNG/WebP).
- **Steps:**
  1. Open `REG-MAT-001` → **Edit**. Choose image 1 in **Image** and click **Save changes**.
  2. Confirm banner **Material updated.** and the list/detail shows the image thumbnail and an
     **Image** panel on detail.
  3. Edit again, choose image 2, save; confirm the image is replaced (different picture).
  4. Return to the list (or detail **Actions** panel) and click **Remove image**.
  5. In the dialog **Remove material image?**, click **Remove image**.
  6. Confirm banner **Material updated.** and the card shows **No image** / the detail **Image**
     panel is gone.
  7. Optional negative: upload a file larger than 5 MB and save; expect a red error banner
     **The image must be 5 MB or smaller.** (or the client blocks it before upload).
- **Expected result:** Upload/replace/remove work; confirmation dialog is required before removal;
  material record itself is kept after removing the image.
- **Evidence:** Detail before/after; remove dialog screenshot.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-MAT-11 — Deactivate and reactivate lifecycle guards (P0)

- **Role:** `master_data_admin` (Master Data Admin Dev)
- **Precondition:** Create a clean material `REG-MAT-007` with no stock/movements/holds. Also have
  `REG-MAT-001` with stock (from RT-DASH-MAT-08/09).
- **Steps:**
  1. On **Materials**, find `REG-MAT-007` and click **Deactivate**.
  2. Confirm dialog title **Deactivate material?**, read the explanation, click
     **Deactivate material**.
  3. Confirm banner **Material updated.** and the card status pill is **Inactive**; the card no
     longer shows **Record stock**.
  4. Click **Reactivate** on `REG-MAT-007`; in **Reactivate material?** click **Reactivate material**.
  5. Confirm card status returns to **Active** and **Record stock** is shown again.
  6. Open `REG-MAT-007` detail when inactive (repeat deactivate if needed) and confirm the yellow
     banner **Inactive — not selectable for new stock movements.**
  7. On the list, click **Deactivate** on `REG-MAT-001` (which has stock on hand). In the dialog,
     confirm the warning **Resolve these items before changing status** lists the on-hand stock
     (for example `1 pack on hand at CENTRAL-STORE`) and the **Deactivate material** button is
     disabled.
  8. Click **Cancel** to close the dialog.
- **Expected result:** A material with no stock/holds/pending movements can be deactivated and
  reactivated. A material with stock (or active holds, or proposed movements) cannot be deactivated:
  the dialog lists the blockers and the confirm button is disabled. History is preserved on
  deactivation.
- **Evidence:** Clean deactivate/reactivate; blocked dialog with stock blocker.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-MAT-12 — Material detail overview, stock summary and history tab (P0)

- **Role:** `master_data_admin` (Master Data Admin Dev)
- **Precondition:** `REG-MAT-001` has stock and at least one edit; `REG-MAT-002` exists.
- **Steps:**
  1. Open `REG-MAT-001` from **Materials**. Confirm breadcrumb **Materials / REG-MAT-001**.
  2. Confirm header buttons: **Record opening stock** (master_data_admin does **not** see this
     button — only inventory_user/system_admin see it), **Adjust stock**, **Edit**.
  3. Confirm the **Stock summary** callout shows On hand, Pending proposals, Active holds,
     Below minimum locations and Last movement.
  4. Confirm tabs **Overview** and **History**.
  5. On **Overview**, check **Identity**, **Stock by location** ledger columns
     (Location, On hand, Proposed, Incoming pending, Held, Available, Min, Reorder, Status,
     Last movement), **Pricing & tax**, **Description**, **Stock rules**, **Image** (if any) and
     **Actions**.
  6. Click the **History** tab. Confirm the **Material history** panel lists events newest first
     (for example `material.created`, `material.updated`, `inventory.opening`).
  7. Click one event row to expand it. Confirm **Before**, **After** JSON and a **Request ID** with
     a **Copy** button; expand again to collapse.
  8. Confirm **History** also appears on a movement detail page with the same controls (optional).
- **Expected result:** Detail tabs load without error; stock figures match the movements; history
  is read-only, expandable, shows before/after and request ID copy. Price/GST and cost are masked
  per role (cost not shown to inventory user).
- **Evidence:** Overview tab; expanded History event.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-MAT-13 — Material access is limited to inventory roles (P0)

- **Role:** see steps
- **Steps:**
  1. Sign in as `reporting_manager`, open `/inventory/materials` directly.
  2. Sign in as `website_admin`, open `/inventory/materials` directly.
  3. Sign in as `field_visitor`, open `/inventory/materials` directly.
  4. Sign in as `inventory_user`, confirm **Materials** is in the sidebar and opens.
  5. Sign in as `system_admin`, confirm **Materials** is in the sidebar and opens.
- **Expected result:** Steps 1–3 show **No access**; steps 4–5 open **Materials**. The page guard
  and the sidebar agree.
- **Evidence:** One screenshot per denial; sidebar for inventory_user.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

---

## 4. Known limitations / do not report

- Materials cannot be deleted; deactivation/reactivation is the supported lifecycle.
- A material without a default location is still allowed; it appears as **Unassigned** in stock
  views and prompts **Set default location** before opening stock.
- The old path `/admin/materials` is gone (404). Use `/inventory/materials`.
- Unit and serialised flags lock permanently while stock/ledger/hold/pending history exists —
  create a new material if a different unit is needed.
- Changing a material's price does not rewrite existing quotations or transactions; they keep
  their captured prices.
- Image/price/cost masking is enforced by the backend as well as the UI. A forged request from an
  inventory user with commercial fields should be rejected (not a UI test).
- Material list stock filters work from the availability read model; a material with no default
  location and no stock rows does not appear under **No stock** until a location is set.

## 5. Sign-off

| Tester | Date | Build/commit | Passed | Failed | Blocked | Notes |
|---|---|---|---|---|---|---|
| | | | | | | |
