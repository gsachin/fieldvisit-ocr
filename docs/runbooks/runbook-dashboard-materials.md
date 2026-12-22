# Regression Runbook — Dashboard · Materials Master

| Item | Value |
|---|---|
| Runbook ID | `RB-DASH-MATERIALS` |
| Platform | Dashboard web console (`http://127.0.0.1:3000`) |
| Module | Materials (`/inventory/materials`), add/edit material, pricing/GST/cost, minimums, image, lifecycle, material history |
| Application-code baseline | `55cb443` (2026-12-21) |
| Traces to | MW-03, MW-04, MW-05, MW-06, MW-08, MW-09, MW-11, DEC-02, UAT-21 |
| Related runbooks | `runbook-dashboard-inventory.md`, `runbook-dashboard-access.md` |

## 1. What you are testing

The **Materials** page is the part master used by field visits and stock movements: identity
(code, name, unit, category, part number, barcode), commercial details (chargeable flag, sale
price, GST, HSN/SAC, cost price), stock rules (minimum level, default location, per-location
override) and image. Materials are **never deleted** — they are deactivated and reactivated.

### Plain-language guide: what is a material and what do its fields mean?

In team shorthand, **MM (Materials Management)** is the material/part master covered here;
**IM (Inventory Management)** is the stock quantities and movements covered by the linked
Inventory runbook. A **material** is the reusable record that identifies a part before anyone can
receive, issue, count, transfer or adjust its stock. Create or edit the record here; record
quantities on the Inventory pages. For example, `REG-MAT-001` is a material master record, while
an opening entry of `10 pcs` at `CENTRAL-STORE` is an inventory movement. See
[runbook-dashboard-inventory.md](./runbook-dashboard-inventory.md) for the stock movement
workflows and validations.

| Material field/type | Meaning and when to use it | Where it is used |
|---|---|---|
| **Code** | Unique, human-readable identifier used to find the same part consistently. Choose it when creating the record; it cannot be edited later. | Materials search, movement forms, receipts, transfers and history. |
| **Name / description** | Name identifies the part in lists and forms; description adds optional detail for testers and operators. | Materials detail and wherever the material is selected. |
| **Unit** | The unit in which every quantity is recorded (for example `pcs`, `box`, `bottle`). Choose it carefully: it locks after stock/ledger history exists. | Quantity labels, balances, movements and reports. |
| **Category** | Optional free-text grouping (for example `Spares` or `Consumables`); it is not a movement type. | Shown on Materials; category-scoped filtering is available in cycle counts, not in the Materials list search. |
| **Part number / barcode** | Optional alternate identifiers. Barcode search accepts the canonicalized value (case-insensitive; spaces/hyphens are ignored by lookup). | Material search, barcode lookup and scan-to-select in stock workflows. |
| **Chargeable / non-chargeable** | A chargeable part has a sale price above ₹0. A customer release is required only for a `used` or `replaced` movement of that part on a customer-billable ticket, unless an approved release already covers the use. Opening stock, receipts, adjustments, damage, returns and transfers do not require a customer release. A non-chargeable part has sale price ₹0. | Pricing & tax on the material; qualifying ticket-linked consumption. This flag does not itself post stock. |
| **Serialised / non-serialised** | A serialised part is tracked by individual serial number, so applicable stock workflows require serial capture. The setting can change only when there is no approved/proposed movement, no non-zero or proposed balance, and no active hold. An approved movement remains in the ledger, so the field can stay locked even after stock is later reduced to zero. | Material setup and applicable movement/receipt/transfer forms; see the Inventory and Stock Operations runbooks for each workflow. |
| **Condition: New / Used** | Condition is a stock bucket, not a material type. Use New for new stock and Used for used/collected stock. A movement type can move either condition where the form permits it. | Availability views, movement records and cycle-count lines. |
| **GST / HSN-SAC / cost price** | GST is entered as a percentage; HSN/SAC is an optional tax code. Cost is internal valuation data, not a customer sale price; it is shown only to authorised cost roles. | Pricing & tax and stock valuation; cost is omitted for inventory users. |
| **Minimum level / default location** | Minimum is the replenishment threshold; a per-location minimum overrides the global fallback. Default location is a convenience default, not a restriction on where stock can exist. | Below-minimum/reorder indicators and preselected location in stock forms. |
| **Image** | Optional JPEG, PNG or WebP reference image. It can be replaced or removed without deleting the material. | Materials list and material detail. |

Role rules you are verifying:

| Role | Open `/inventory/materials` | Edit stock fields | See sale price/GST/HSN | Edit commercial fields (chargeable, price, GST, HSN, cost) | Upload/remove image | Deactivate/reactivate | See cost/valuation |
|---|---:|---:|---:|---:|---:|---:|---:|
| `inventory_user` | Yes | Yes | Yes — read-only | No — fields locked/omitted from save | Yes | Yes, subject to lifecycle blockers | No |
| `master_data_admin` | Yes | Yes | Yes | Yes | Yes | Yes, subject to lifecycle blockers | Yes |
| `system_admin` | Yes | Yes | Yes | Yes | Yes | Yes, subject to lifecycle blockers | Yes |
| `reporting_manager` | No (**No access**) | — | — | — | — | — | — |
| `website_admin` | No (**No access**) | — | — | — | — | — | — |
| `field_visitor` | No (**No access**) | — | — | — | — | — | — |

All three Materials roles can request image and lifecycle actions. Stock, active holds, or
proposed movements can still block deactivation; the role table describes permission, not a
guarantee that every material can be deactivated.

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
- Use the fixed codes in the cases below for a clean run. If any already exist from an earlier run,
  ask the test lead to reset the demo data. If reset is unavailable, use the next free code and
  update every matching reference in dependent cases; record the substitutions so the evidence
  remains traceable.
- Test files for image cases: a small JPEG/PNG/WebP, a valid image exactly 5 MiB, an image larger
  than 5 MiB, and a non-image file. Ask the test lead for an exact-size fixture if needed.

### Navigation reminder

- Left sidebar → **Materials** opens `/inventory/materials`.
- The older address `/admin/materials` does not exist (shows 404); always use `/inventory/materials`.

---

## 3. Test cases

Follow the sequence below to test empty/reference data first, create the dependent material
records, then add stock/history and test the lifecycle/detail views. Test-case IDs remain stable
for bug/evidence references; their numeric suffix is an identifier, not the execution order.

| Execution order | Test case | Why this order |
|---:|---|---|
| 1 | RT-DASH-MAT-01 — List, search and filters | Capture the seeded baseline before creating more records. |
| 2 | RT-DASH-MAT-13 — Access restrictions | Verify role access before editing master data. |
| 3 | RT-DASH-MAT-04 — Pricing validation | Invalid-only checks; does not require a saved material. |
| 4 | RT-DASH-MAT-15 — Commercial validation matrix | Finish pricing boundary checks before creating priced records. |
| 5 | RT-DASH-MAT-14 — Identity/stock-rule boundaries | Validate limits and create a fresh, independent material. |
| 6 | RT-DASH-MAT-02 — Create non-chargeable material | Creates `REG-MAT-001` for the duplicate and stock tests. |
| 7 | RT-DASH-MAT-05 — Duplicate identifiers | Requires the code, barcode and part number from step 6. |
| 8 | RT-DASH-MAT-03 — Create chargeable material | Creates `REG-MAT-002` for role-edit and pricing checks. |
| 9 | RT-DASH-MAT-18 — Admin edits existing commercial details | Uses `REG-MAT-002`; restores its original values before the inventory-user edit. |
| 10 | RT-DASH-MAT-06 — Inventory-user edit | Requires the chargeable material from step 9. |
| 11 | RT-DASH-MAT-07 — Inventory-user create | Independent create-role check; use its unique code. |
| 12 | RT-DASH-MAT-08 — Edit locks | Adds approved stock/ledger history to `REG-MAT-001`; later cases must expect the locked state. |
| 13 | RT-DASH-MAT-09 — Minimum levels | Uses the material and stock history from step 12. |
| 14 | RT-DASH-MAT-10 — Image lifecycle | Replaces/removes an image without changing stock/master identity. |
| 15 | RT-DASH-MAT-16 — Image validation | Requires a saved material and test files; record image state at the end. |
| 16 | RT-DASH-MAT-11 — Deactivation lifecycle | Uses a clean material and the stocked material from earlier steps. |
| 17 | RT-DASH-MAT-17 — Deactivation blocker details | Requires separate materials with stock, a hold, a pending movement, and a zero-stock pending-only case. |
| 18 | RT-DASH-MAT-12 — Detail and history | Inspect the accumulated data and events after edits and inventory activity. |

Execution-order steps 12–13 and 17–18 depend on inventory state; step 15 (RT-DASH-MAT-16) is
image testing and does not require stock. Keep separate materials for the stock, hold and
pending-only deactivation checks. Use the linked Inventory runbook procedures identified in
RT-DASH-MAT-17. If a required precondition cannot be prepared, mark that case blocked rather than
weakening its expected result.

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
  - Search narrows the cards by code or name; **Clear** restores the full list. Search by barcode
    and part number is checked after RT-DASH-MAT-02 creates a material with those identifiers.
    Category is not a Materials-list search field.
  - After a clean `seed-demo --reset`, **All materials** shows the three demo materials;
    **Below minimum** and **No stock** show no materials. The demo materials have no effective
    minimum, so their status is **No minimum set**; even the zero-stock demo material is not
    returned by **No stock**. This chip matches rows whose status is `out_of_stock`, which requires
    a minimum to be set.
  - The active chip is highlighted. Later, RT-DASH-MAT-09 verifies an actual below-minimum row.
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
     leave **Serialised part** unchecked, and leave **Image** blank. Image upload is tested later
     so RT-DASH-MAT-10 starts from a known no-image state.
  6. Click **Create material**.
- **Expected result:**
  - You return to `/inventory/materials` with a green banner **Material created.**
  - `REG-MAT-001` appears in the list with a **Non-chargeable** pill, `₹0.00 · GST 18%`,
    `Min 5`, stock status **Out of stock**, and material status **Active**.
  - The card shows the no-image placeholder because this test leaves Image blank.
  - Click the new material card to open its detail. **Pricing & tax** shows Chargeable `Non-chargeable`,
    Sale price `₹0.00`, GST rate `18%`, HSN/SAC `90221400`, Cost price `₹100.00`, and
    Stock valuation `₹0.00`: the material has a cost but no on-hand stock yet.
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
  - This note is about qualifying customer-billable ticket consumption, not every stock
    movement. RT-DASH-MAT-18 tests edits to the saved commercial details.
  - The card shows a **Chargeable** pill and `₹150.50 · GST 18%`.
  - The detail page shows sale price `₹150.50`, GST `18%`, cost `₹90.25`.
- **Evidence:** Banner + card.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-MAT-04 — Pricing validation blocks invalid values inline (P1)

- **Role:** `master_data_admin` (Master Data Admin Dev)
- **Precondition:** On **Add material**; no need to submit successfully.
- **Steps:** These client-side pricing errors are checked when **Create material** is submitted,
  not while typing. For every invalid value below, click **Create material**, note the message,
  then correct that field before testing the next one. Do not submit after the final correction.
  1. Enter Code `REG-MAT-003`, Name `Validation test`, Unit `pcs`.
  2. Tick **Chargeable part**, leave **Sale price (₹)** blank, click **Create material**.
     Expect inline error **Enter a sale price above ₹0 or untick Chargeable part.** and no page change.
  3. Untick **Chargeable part**, type `10` in **Sale price (₹)**, click **Create material**.
     Expect inline error **Sale price must be ₹0 for a non-chargeable part.** Correct Sale price to `0`.
  4. Enter **Sale price (₹)** `-5`, click **Create material**. Expect **Amount cannot be negative.**
     Correct Sale price to `0`.
  5. Enter **Sale price (₹)** `12.345`, click **Create material**. Expect
     **Enter an amount with at most 2 decimal places.** Correct Sale price to `0`.
  6. Enter **GST rate (%)** `101`, click **Create material**. Expect
     **GST rate must be between 0% and 100%.** Correct GST to `18`.
  7. Enter **GST rate (%)** `18.123`, click **Create material**. Expect
     **Enter a GST rate with at most 2 decimal places.** Correct GST to `18`.
  8. Enter **Cost price (₹)** `abc`, click **Create material**. Expect
     **Enter a valid amount using digits and a decimal point.** Correct Cost price to `0`.
- **Expected result:** Each invalid value shows the inline red message under the field, the first
  invalid field receives focus, and the form is not submitted (URL stays `/inventory/materials/new`,
  no banner on the list page). Correcting a field clears its displayed error; validation of its new
  value occurs on the next submit.
- **Evidence:** Screenshot of two inline errors (for example steps 2 and 6).
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-MAT-05 — Duplicate code, barcode and part number are rejected (P1)

- **Role:** `master_data_admin` (Master Data Admin Dev)
- **Precondition:** `REG-MAT-001` exists from RT-DASH-MAT-02.
- **Steps:**
  1. Open **Add material**. Enter Code `reg-mat-001` (lowercase), Name `Duplicate code test`,
     Unit `pcs`, untick Chargeable, enter GST `18`, then click **Create material**.
  2. Confirm the red banner on the Materials list reads
     **A material with that code already exists.**
  3. Open **Add material**. Enter Code `REG-MAT-005`, Name `Duplicate barcode test`, Unit `pcs`,
     untick Chargeable, Barcode `89-0000 0000-017`, GST `18`. Submit. This formatted value
     canonicalizes to the existing barcode `8900000000017`.
  4. Confirm the red banner reads **Another material already uses that barcode.**
  5. Repeat with Code `REG-MAT-006`, Name `Duplicate part number test`, Part number `PN-REG-001`,
     GST `18`. Submit.
  6. Confirm the red banner reads **Another material already uses that part number.**
  7. Search the Materials list for `PN-REG-001`; confirm `REG-MAT-001` is returned. Clear, then
     search for barcode `8900000000017`; confirm the same material is returned. Clear the search.
- **Expected result:** Each duplicate is rejected with the exact message; no duplicate material is
  created. The Materials search also finds the existing material by part number and barcode.
  The lower-case code and formatted barcode are duplicates because code comparison is
  case-insensitive and barcode lookup removes spaces/hyphens and normalizes case. Create failures
  return to the Materials list; entered values are not preserved, so re-enter values for the next
  attempt.
- **Evidence:** Screenshot of each error banner and the two identifier-search results.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-MAT-06 — Inventory user edits stock fields but commercial fields are locked (P0)

- **Role:** `inventory_user` (Inventory User Dev)
- **Precondition:** `REG-MAT-002` exists from RT-DASH-MAT-03; signed in as Inventory User Dev.
- **Steps:**
  1. Click **Materials** in the sidebar (page must open — inventory user has access).
  2. Find `REG-MAT-002` and click **Edit** (or open the detail then **Edit**).
  3. Check the **Pricing & tax** section:
     - **Chargeable part**, **Sale price (₹)**, **GST rate (%)** and **HSN/SAC** are disabled/greyed.
     - Only the **Sale price (₹)** label includes **· Locked**; GST and HSN/SAC inputs are
       disabled but their labels do not show that suffix.
     - There is **no Cost price field**.
     - A hint reads **Only master-data or system admins can edit commercial pricing. Your role can update stock fields.**
  4. Change **Name** to `Regression x-ray fuse updated`, **Minimum level** to `4`,
     **Category** to `Electrical`, and click **Save changes**.
  5. Confirm green banner **Material updated.**
  6. Still signed in as the inventory user, open `REG-MAT-002` detail. Confirm the **Pricing & tax**
     section is visible and shows Sale price `₹150.50`, GST `18%`, Chargeable **Chargeable**
     (unchanged), while Cost price/valuation is absent. This role can view sale price/GST but
     cannot edit those fields.
  7. Open the material's **History** tab and expand a `material.created` or `material.updated`
     event. Confirm sale price/GST may be visible, but no cost or valuation amount is revealed.
     The JSON may include cost-related keys with `null`; a null is not a leak. Do not report this
     as a defect unless an actual cost amount is shown.
- **Expected result:** Inventory user can edit stock/identity fields and save; commercial fields
  are visible read-only and omitted from the save; existing pricing is preserved. No cost/valuation
  amount is shown to inventory user anywhere, including expanded history.
- **Evidence:** Locked pricing section; success banner; detail page; expanded inventory-user history.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-MAT-07 — Inventory user can create a material without pricing (P1)

- **Role:** `inventory_user` (Inventory User Dev)
- **Steps:**
  1. On **Materials**, click **Add material**.
  2. Confirm **Chargeable part**, Sale price, GST and HSN/SAC are visible but disabled; only the
     Sale price label shows **· Locked**. Confirm there is no Cost price field.
  3. Fill Code `REG-MAT-004`, Name `Inventory user material`, Unit `box`, Category `Consumables`,
     Minimum level `2`, Default location `CENTRAL-STORE · Central store`.
  4. Click **Create material**.
  5. Open the created material's detail page and check **Pricing & tax**.
- **Expected result:** Material is created with banner **Material created.**; it is
  **Non-chargeable** with sale price `₹0.00` visible to the inventory user; GST and HSN/SAC are
  unset and display as `—` on detail. No cost field/line or valuation is visible. Commercial
  fields retain their unset/default state; this UI test does not inspect the request payload.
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
  6. Sign out and sign in as `inventory_user` or `system_admin`; a `master_data_admin` alone
     cannot post opening stock. Open **Inventory → Record stock movement**, select `REG-MAT-001`
     (not the Inventory runbook's separate `REG-INV-001` sample), and record opening stock of
     `1 pack` at `CENTRAL-STORE` with a valid reason and serial `SER-REG-001`. Follow
     [runbook-dashboard-inventory.md](./runbook-dashboard-inventory.md), RT-DASH-INV-04, adapting
     its material, quantity and serial to these values. Then return to **Materials → Edit** as
     `master_data_admin`.
  7. Confirm **Unit** is now disabled with the label **Unit · Locked** and the hint
     **Unit cannot change because stock or ledger history exists for this material…**.
  8. Confirm **Serialised part** is disabled with **· Locked**. An approved opening movement is
     ledger history, so this setting stays locked even if the stock is later reduced to zero. The
     displayed hint mentions stock, holds and pending movements; the approved movement is the
     additional reason in this test.
- **Expected result:** Before history, unit and serialised can be edited. Once stock/ledger history
  exists, both fields lock and explain why; saving other fields (for example Name) still works and
  does not change the locked values. Do not expect the serialised field to unlock on this material
  after an approved movement.
- **Evidence:** Edit page before and after stock exists.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-MAT-09 — Global and per-location minimum levels (P1)

- **Role:** `master_data_admin` (Master Data Admin Dev)
- **Precondition:** `REG-MAT-001` exists; signed in as master data admin.
- **Steps:**
  1. Open `REG-MAT-001` → **Edit**.
  2. Set **Minimum level** `5.125` to check the supported three-decimal input step.
  3. Expand **Per-location minimums (optional)**. In the field for
     `CENTRAL-STORE · Central store`, enter `8`.
  4. Click **Save changes**. Confirm banner **Material updated.**
  5. Open `REG-MAT-001` detail. In **Stock by location** confirm **Min** shows `8` with source
     label **Location override**, **Available** is `1 pack`, **Reorder** is `7`, and status is
     **Below minimum**. This expected figure assumes there are no active holds or proposed
     outgoing movements. Available is `max(0, on-hand − proposed outgoing − held)`; pending
     incoming does not count as available. Reorder is `max(0, effective minimum − available)`.
  6. Edit again: enter `1.2345` for the CENTRAL-STORE override and try to save. The browser's
     `step="0.001"` constraint should block submission; expect no success banner and the form to
     remain open. Replace it with `1.125`, save, and confirm **Min** `1.125`, **Available**
     `1 pack` and **Reorder** `0.125`.
  7. Edit again: set the CENTRAL-STORE override to `2.5`; save. Confirm **Min** `2.5`,
     **Available** `1 pack` and **Reorder** `1.5`.
  8. Edit again: set the CENTRAL-STORE override to `1000000`; save. Confirm **Min** `1000000`
     and **Reorder** `999999`.
  9. Edit again: set the CENTRAL-STORE override to `1`; save. Since Available is also `1 pack`,
     confirm status **In stock** and **Reorder** `0` (available equals the minimum).
  10. Set the override to `0`; save. Confirm **Min** `0`, source **Location override**, status
     **In stock** and **Reorder** `0`. This is an explicit zero threshold, not a cleared override.
  11. Set the override to `8`; save, then edit once more and clear that override to blank.
  12. Confirm detail falls back to **Min** `5.125` with source **Global minimum** and **Reorder**
     `4.125`.
  13. Edit again: set global **Minimum level** to `0`, save; confirm **Min** `0`, source
     **Global minimum**, status **In stock** and **Reorder** `0`.
  14. Edit again: clear **Minimum level** to blank, save; confirm detail shows **Min** `—` and
     status **No minimum set** (once stock exists) with **Reorder** `—`.
  15. Optional inactive-location check (requires a test-lead-prepared empty location): while that
      second location is active, set a `2.5` override for it on `REG-MAT-001`, then deactivate the
      empty location using [runbook-dashboard-inventory.md](./runbook-dashboard-inventory.md),
      RT-DASH-INV-12. Return to this material's edit page. Confirm the override is still displayed
      as inactive and retained, and its hint says it is excluded from evaluation. Do not try to set
      a new non-null override while the location is inactive; the backend rejects that change.
      Reactivate the location or leave it for the test lead's cleanup.
- **Expected result:** Global minimum applies by default; a per-location value overrides it and is
  labelled **Location override**; clearing the override falls back to **Global minimum**; blank
  global minimum shows **No minimum set**. Equality with the minimum is **In stock**; a positive
  available quantity below a positive minimum is **Below minimum**. Global and location-level
  minimums of `0` are explicit zero thresholds, not “unset.” Per-location minimum accepts the exact
  `1,000,000` upper boundary and three-decimal quantities. The browser blocks a value inconsistent
  with the `0.001` input step; this manual check does not prove an API-level decimal-precision rule.
- **Evidence:** Detail panels at steps 5–14; inactive override edit field if the optional setup is
  available.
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
  7. Optional negative: choose a file larger than `5,242,880` bytes and click **Save changes**.
     Expect to remain on Edit with the error **The image must be 5 MB or smaller.** and no image
     upload; RT-DASH-MAT-16 checks the exact byte boundary.
- **Expected result:** Upload/replace/remove work; confirmation dialog is required before removal;
  material record itself is kept after removing the image.
- **Evidence:** Detail before/after; remove dialog screenshot.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-MAT-11 — Deactivate and reactivate lifecycle guards (P0)

- **Role:** `master_data_admin` (Master Data Admin Dev)
- **Precondition:** Create clean `REG-MAT-007` (or the next mapped code) with valid identity,
  Chargeable unchecked, default location `CENTRAL-STORE`, and no stock, movements or holds. The
  default location ensures **Record stock** is available after reactivation. Also have
  `REG-MAT-001` with stock (from RT-DASH-MAT-08/09).
- **Steps:**
  1. On **Materials**, find `REG-MAT-007` and click **Deactivate**.
  2. Confirm dialog title **Deactivate material?**, read the explanation, click
     **Deactivate material**.
  3. Confirm banner **Material updated.** and the card status pill is **Inactive**; the card no
     longer shows **Record stock**.
  4. While it is inactive, open its detail and confirm the yellow banner
     **Inactive — not selectable for new stock movements.** Open **Inventory → Record stock
     movement**, search for `REG-MAT-007`, and confirm it is not offered as a material. Cancel or
     leave the form without submitting anything.
  5. Return to Materials. Click **Reactivate** on `REG-MAT-007`; in **Reactivate material?** click
     **Reactivate material**.
  6. Confirm the card status returns to **Active** and **Record stock** is shown again.
  7. On the list, click **Deactivate** on `REG-MAT-001` (which has stock on hand). In the dialog,
     confirm the warning **Resolve these items before changing status** lists the on-hand stock
     (for example `1 pack on hand at CENTRAL-STORE`) and the **Deactivate material** button is
     disabled.
  8. Click **Cancel** to close the dialog.
- **Expected result:** `REG-MAT-007` can be deactivated/reactivated because it has no blockers;
  while inactive it is not selectable for a new movement. `REG-MAT-001` is blocked by on-hand
  stock. Active-hold and proposed-movement blockers are checked separately in RT-DASH-MAT-17.
  History is preserved on deactivation.
- **Evidence:** Clean deactivate/reactivate; blocked dialog with stock blocker.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-MAT-12 — Material detail overview, stock summary and history tab (P0)

- **Role:** `master_data_admin` (Master Data Admin Dev)
- **Precondition:** `REG-MAT-001` has stock and at least one edit; `REG-MAT-002` exists.
- **Steps:**
  1. Open `REG-MAT-001` from **Materials**. Confirm breadcrumb **Materials / REG-MAT-001**.
  2. Confirm `master_data_admin` does **not** see **Record opening stock** (only `inventory_user`
     and `system_admin` can post it). Confirm **Adjust stock** and **Edit** are available.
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
  is read-only, expandable, shows before/after and request ID copy. Inventory users can see
  sale price/GST but not edit them; cost/valuation is hidden from inventory users.
- **Evidence:** Overview tab; expanded History event.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-MAT-13 — Material access is limited to inventory roles (P0)

- **Role:** see steps
- **Steps:**
  1. As `master_data_admin`, open the detail page for seeded `MAT-DEMO-001` and copy its URL and
     the corresponding **Edit** URL. These are the two direct URLs to reuse below.
  2. For each of `reporting_manager`, `website_admin` and `field_visitor`, try these URLs directly:
     `/inventory/materials`, `/inventory/materials/new`, the copied material detail URL and its
     copied edit URL.
  3. Sign in as `inventory_user`, `master_data_admin` and `system_admin` in turn. Confirm
     **Materials** is in the sidebar and `/inventory/materials` opens.
- **Expected result:** Each restricted role gets **No access** on the list, create, detail and edit
  pages; each allowed role can open the list. A denied page must not reveal material contents.
- **Evidence:** Screenshot of one denial per restricted URL type and the allowed-role list page.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-MAT-14 — Identity and stock-rule validation boundaries (P1)

- **Role:** `master_data_admin` (Master Data Admin Dev)
- **Precondition:** Open **Materials → Add material**. Use a fresh code for the final successful
  creation, or cancel without creating the record.
- **Steps:**
  1. Leave **Code**, **Name** and **Unit** blank and submit. Confirm the browser/action requires
     the required identity fields and no material is created.
  2. For each field, enter the maximum permitted length (Code 80 characters, Name 200, Unit 20,
     Category 80, Part number 80, Barcode 80 and Description 2,000), then try to type one more
     character. Confirm the extra character is not accepted by the form. The ordinary browser UI
     cannot prove that a forged over-limit API request is rejected.
  3. Enter a valid identity. Set **Minimum level** to `-1`; confirm the browser/action rejects a
     negative threshold. Clear the field and confirm blank is allowed (meaning no global minimum).
  4. Expand **Per-location minimums**. Try `-1` and `1000001` for an active location; the browser's
     minimum/maximum constraints must block submission. Per-location overrides allow `0` through
     `1,000,000`; the `0.001` input step and accepted fractional values are tested on
     `REG-MAT-001` in RT-DASH-MAT-09. Enter `0` here and confirm it is accepted as an explicit
     zero threshold; then clear it to use the global fallback. This manual UI case does not prove
     an API-level precision constraint.
  5. Choose **No default location** and confirm it is allowed. If a location is assigned, select
     an active location from the list; do not enter a location name or free text.
  6. Before the successful save, set a unique barcode to `89-0000 0000-145` (or another unique
     value containing both a space and a hyphen). Leave optional GST, HSN/SAC and Cost price blank.
     Submit a valid material with code `REG-MAT-008` (or the next free unique code) and confirm
     the saved values are preserved on its detail page: Non-chargeable, Sale price `₹0.00`, and
     GST, HSN/SAC and Cost price unset. Then open **Inventory → Record stock movement**, search
     for the normalized barcode `8900000000145`, and confirm the result is the same active
     material. Do not submit a movement.
- **Expected result:** Required identity and length constraints are enforced; global/per-location
  thresholds cannot be negative; per-location thresholds cannot exceed 1,000,000; blank global
  minimum means unset; blank per-location minimum means fallback/clear; no default location is
  allowed. There is no application-level global-minimum upper limit to test (the database column
  still has finite storage precision). The tester can tell that a browser length limit blocks extra
  typing; API validation is not claimed by this manual case.
- **Evidence:** Required-field block; threshold errors; saved detail; normalized-barcode search result.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-MAT-15 — Complete commercial-field validation matrix (P1)

- **Role:** `master_data_admin` for pricing validation; `inventory_user` for the final read-only
  role check.
- **Precondition:** Open **Add material** and enter valid identity fields. Test one invalid field at
  a time; do not submit a form with invalid pricing.
- **Steps:**
  1. **Chargeability / sale price:** with **Chargeable part** selected, leave Sale price blank and
     submit; expect **Enter a sale price above ₹0 or untick Chargeable part.** Set the price to
     `0`, submit, and confirm it still fails. Set a positive price before continuing.
  2. Untick **Chargeable part**, enter Sale price `10`, and submit; expect
     **Sale price must be ₹0 for a non-chargeable part.** Set Sale price to `0`, tick
     **Chargeable part** again, and set Sale price to `12.34` before the next test.
  3. With the part chargeable and all other commercial fields valid, test Sale price `-1`,
     `abc`, `12.345` and `10,00,000.01` one at a time, submitting after each; expect respectively
     **Amount cannot be negative.**, **Enter a valid amount using digits and a decimal point.**,
     **Enter an amount with at most 2 decimal places.** and **Sale price cannot exceed
     ₹10,00,000.00.** For accepted values, set Sale price to `12.34`, `₹1,000.00` and then
     `10,00,000.00`; for each value set GST to the deliberate invalid value `100.01` and submit.
     Confirm no Sale price error appears and no material is created. Restore GST to `18` before
     the next test. The parser removes currency symbols, commas and whitespace; it does not check
     whether comma grouping is conventional.
  4. **GST rate:** test `-1`, `abc`, `18.123` and `100.01` one at a time, submitting after each;
     expect respectively **GST rate cannot be negative.**, **Enter a valid GST rate using digits
     and a decimal point.**, **Enter a GST rate with at most 2 decimal places.** and **GST rate
     must be between 0% and 100%.** For accepted values `0`, `18`, `18%`, `18.25` and `100`, pair
     each with invalid Cost price `abc`, submit, and confirm there is no GST error and no material
     is created. Restore Cost price to `90.25`, then clear GST and confirm blank is allowed by
     pairing it with Cost price `abc` and confirming there is no GST error. Before testing Cost
     price, restore GST to `18` and Cost price to `90.25`.
  5. **Cost price:** with GST restored to `18`, test Cost price `-1`, `abc` and `12.345` one at a
     time, submitting after each; expect **Amount cannot be negative.**, **Enter a valid amount
     using digits and a decimal point.** and **Enter an amount with at most 2 decimal places.**
     For `0` and a positive two-decimal value such as `90.25`, pair each with invalid GST `100.01`,
     submit, and confirm there is no Cost price error. Blank means **Not set**.
  6. **HSN/SAC:** enter exactly 20 characters and confirm they remain in the field; try a
     21st character and confirm the browser limit prevents it. Clear the field to confirm blank is
     allowed. This checks the form's `maxLength`, not a forged API request.
  7. Discard the unsaved master-admin form, sign in as `inventory_user`, and open **Add material**.
     Confirm the chargeability, sale-price, GST and HSN/SAC controls are disabled, sale price/GST
     remain visible read-only, and no cost field is available. This is a create-form role check;
     preserving existing commercial values during an edit is verified in RT-DASH-MAT-06 after the
     admin edit in RT-DASH-MAT-18.
- **Expected result:** Chargeability and sale price must agree; sale price must be greater than
  zero when chargeable and zero when non-chargeable, capped at ₹10,00,000.00 with at most two
  decimal places; GST is optional and 0–100% with at most
  two decimals; cost is optional, non-negative and at most two decimals; HSN/SAC is optional and
  at most 20 characters. Invalid values remain on the form with an inline field error; no material
  is created or updated.
- **Evidence:** Inline errors for chargeable price, amount format, GST range and cost; role-specific
  locked view.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-MAT-16 — Image format, size and optional behavior (P1)

- **Role:** `master_data_admin` (Master Data Admin Dev)
- **Precondition:** A valid material record and test files: JPEG, PNG, WebP; a valid image exactly
  `5,242,880` bytes; a valid image of `5,242,881` bytes; and a non-image file renamed to `.jpg`.
  Use `REG-MAT-001` after its image has been removed in RT-DASH-MAT-10. Ask the test lead for
  valid exact-size fixtures if they are not already available.
- **Steps:**
  1. Open `REG-MAT-001` → **Edit** and click **Save changes** without choosing an image. Confirm
     the update succeeds and the UI shows **No image** or the image placeholder.
  2. Upload a supported JPEG, PNG and WebP one at a time, saving each replacement. Confirm each
     is accepted and shown.
  3. Upload the valid image that is exactly `5,242,880` bytes. Confirm it is accepted.
  4. Try a non-image file renamed to `.jpg` whose selected-file MIME is `image/jpeg` (ask the test
     lead to prepare the fixture if necessary). This checks that the server rejects bytes that are
     not actually an image even though the declared type is supported. If the browser reports an
     unsupported MIME type, that checks only the dashboard's MIME validation, not server content
     sniffing. Then try the valid image of `5,242,881` bytes. Confirm each is blocked with an error;
     the previously saved image remains available.
  5. Replace a valid image and remove it through the confirmation dialog. Confirm the material
     record remains active and searchable after image removal.
- **Expected result:** Image is optional; JPEG/PNG/WebP images up to and including `5,242,880`
  bytes can be stored. `5,242,881` bytes and content that is not a valid image are rejected. The UI
  may describe the cap as “5 MB”; acceptance is based on the byte count. A failed upload does not
  falsely show a successful replacement. Removing an image does not remove the material.
- **Evidence:** Accepted image; rejected file/oversize error; image after removal.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-MAT-17 — Deactivation dialogs identify stock, hold and pending blockers (P1)

- **Role:** `master_data_admin` (Master Data Admin Dev)
- **Precondition:** As `inventory_user`, create three separate active, non-chargeable,
  non-serialised materials with default location `CENTRAL-STORE`: `REG-MAT-009`,
  `REG-MAT-010`, and `REG-MAT-011` (or the next free codes). Post opening stock of 5 pcs for each.
  Create an active 1-piece hold for `REG-MAT-010` and submit an increase adjustment of 1 pc for
  `REG-MAT-011` with a valid reason; leave it **Proposed**. Also create active, non-chargeable,
  non-serialised `REG-MAT-012` with the same default location but **no stock**; propose an
  increase adjustment of 1 pc and leave it **Proposed**. For the procedures, follow
  [runbook-dashboard-inventory.md](./runbook-dashboard-inventory.md): RT-DASH-INV-04 for each
  opening, RT-DASH-INV-11 for the hold, and RT-DASH-INV-06 through the proposal step for each
  adjustment (stop before approval). Use the matching material and quantity above. Then sign in
  as the master data admin for the deactivation checks.
- **Steps:**
  1. In the Materials list, open **Deactivate** for the material with stock. Confirm the dialog
     names the location/quantity and disables confirmation.
  2. Repeat for the material with an active hold. Confirm the dialog lists both the on-hand stock
     and active hold and prevents deactivation.
  3. Repeat for the material with a proposed movement. Confirm the dialog lists both the on-hand
     stock and proposed movement and prevents deactivation.
  4. Release the hold on `REG-MAT-010`. Reopen its deactivation dialog and confirm the hold is no
     longer listed, while on-hand stock still blocks deactivation.
  5. Approve or reject the pending movement on `REG-MAT-011`. Reopen its deactivation dialog and
     confirm the pending movement is no longer listed, while on-hand stock still blocks
     deactivation.
  6. Open the deactivation dialog for zero-stock `REG-MAT-012`. Confirm the proposed movement is
     named and blocks deactivation without an on-hand-stock or hold blocker. As a different
     `INVENTORY_ROLES` user, reject that proposal with the required reason. Reopen the dialog and
     confirm the pending blocker is gone; with no stock or hold, `REG-MAT-012` can now be
     deactivated and reactivated.
  7. Open clean `REG-MAT-007` from RT-DASH-MAT-11 and confirm it remains Active/selectable after
     the earlier reactivation.
- **Expected result:** Each dialog names applicable on-hand, active-hold or proposed-movement
  blockers. Releasing the hold or resolving a proposal removes only that blocker; remaining stock
  still prevents deactivation. The zero-stock pending-only material proves that a proposal alone
  blocks deactivation. The clean material's deactivate/reactivate lifecycle remains available.
- **Evidence:** Each blocker dialog; blocker list after hold release and movement decision;
  successful deactivate/reactivate from RT-DASH-MAT-11.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-MAT-18 — Admin edits commercial details and rejects an invalid combination (P1)

- **Role:** `master_data_admin` (Master Data Admin Dev)
- **Precondition:** `REG-MAT-002` exists from RT-DASH-MAT-03 with Chargeable selected, Sale price
  `₹150.50`, GST `18%`, HSN/SAC `90221400` and Cost price `₹90.25`. Do this before RT-DASH-MAT-06,
  which checks that the inventory user preserves these restored values.
- **Steps:**
  1. Open `REG-MAT-002` → **Edit**. Change Sale price to `175`, GST to `12`, HSN/SAC to
     `90221000` and Cost price to `95`. Keep **Chargeable part** selected and save.
  2. Confirm **Material updated.** and the detail page shows the four changed values.
  3. Edit again, untick **Chargeable part** while Sale price remains `175`, and click
     **Save changes**. Expect the inline error **Sale price must be ₹0 for a non-chargeable part.**
     The form must remain on the edit page without a success banner.
  4. In a separate browser tab, open the material detail and confirm the saved record is still
     chargeable with Sale price `₹175.00`, GST `12%`, HSN/SAC `90221000` and Cost price `₹95.00`.
     This confirms the invalid form submission did not persist the mismatch.
  5. Return to the edit tab, restore **Chargeable part** to selected and restore Sale price
     `150.50`, GST `18`, HSN/SAC `90221400` and Cost price `90.25`; save.
  6. Confirm **Material updated.** and verify the original four values are restored before moving
     to RT-DASH-MAT-06.
- **Expected result:** A master data admin can update existing commercial fields. The UI rejects
  a non-chargeable material with a positive sale price and does not persist that invalid state.
  The seed values are restored so later role-preservation and history checks have a known baseline.
  This is a dashboard form check, not a forged-request/backend enforcement test.
- **Evidence:** Successful update; inline mismatch error; detail values before and after restoration.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

---

## 4. Validation and coverage reference

Use this table as a checklist when selecting a material test case. “Optional” means the form may be
saved without the field; it does not mean malformed values should be accepted. On create, use a
fresh code for each successful save. On edit, verify unchanged fields remain unchanged when a
different field is corrected.

| Entry / material type | Validation / behavior to cover | Case(s) |
|---|---|---|
| Code | Required on create, up to 80 characters, unique; immutable on edit. | RT-DASH-MAT-05, 08, 14 |
| Name and unit | Required; name up to 200 characters, unit up to 20. Unit locks after stock/ledger history. | RT-DASH-MAT-08, 14 |
| Category / part number / barcode / description | Optional; max lengths 80 / 80 / 80 / 2,000. Part number and barcode must be unique when supplied. Barcode lookup normalizes spaces/hyphens and case. | RT-DASH-MAT-05, 14 |
| Chargeable material | Sale price required and strictly above ₹0; up to ₹10,00,000.00, max two decimal places. Eligible billable ticket consumption can need an approved commercial release. | RT-DASH-MAT-03–05, 15, 18 |
| Non-chargeable material | Sale price must be ₹0; inventory_user creation uses the default non-chargeable state. | RT-DASH-MAT-02, 07, 15, 18 |
| GST / HSN-SAC / cost | GST optional 0–100% with at most two decimals; HSN/SAC optional up to 20 characters; optional cost non-negative with at most two decimals. Cost is role-masked. | RT-DASH-MAT-02–06, 15, 18 |
| Global minimum / default location | Minimum can be blank or zero/positive; form input step is 0.001 and there is no application-level maximum validation. Default location can be blank or chosen from available locations. A material without a default location is still valid. | RT-DASH-MAT-09, 14 |
| Per-location minimum | Blank clears/falls back to global; value 0–1,000,000; browser input step is 0.001; inactive location overrides are retained but not evaluated. | RT-DASH-MAT-09, 14 |
| Serialised material | Setting locks if an approved/proposed movement, a non-zero/proposed balance or an active hold exists. An approved movement can keep it locked after quantity returns to zero. Applicable stock workflows require serial capture. | RT-DASH-MAT-08; inventory/stock-operations runbooks |
| Image | Optional; JPEG/PNG/WebP, maximum 5,242,880 bytes inclusive; replace/remove does not delete material. | RT-DASH-MAT-10, 16 |
| Active / inactive lifecycle | Deactivation blocked while on-hand stock, active holds or proposed movements exist; reactivation restores active selection. | RT-DASH-MAT-11, 17 |
| Role/access and history | Inventory roles may edit stock fields; inventory users can view sale price/GST read-only but cannot edit them; only master-data/system admins may edit commercial fields or see cost/valuation; history is read-only and auditable. | RT-DASH-MAT-06, 07, 12, 13, 15 |

The Materials form and server action validate before calling the API; the backend also enforces
material constraints and role restrictions. A UI error alone is not proof of backend enforcement.
Forged requests, authorization bypass and API-only tests are intentionally not part of this manual
dashboard runbook.

## 5. Known limitations / do not report

- Materials cannot be deleted; deactivation/reactivation is the supported lifecycle.
- A material without a default location is still allowed. If it has no balance row, Inventory can
  show a zero row in its unassigned section with **Set default location**; stock at a named
  location remains under that named location. The Materials availability list does not invent
  stock rows for an unassigned material with no stock.
- The old path `/admin/materials` is gone (404). Use `/inventory/materials`.
- The Materials list search covers code, name, barcode and part number; it does not filter by
  category.
- Unit locks if a non-rejected transaction or any balance row exists; do not assume a rejected
  proposal unlocks it if a balance row remains. The serialised flag locks when an approved or
  proposed movement, a non-zero or proposed balance, or an active hold exists; an approved
  movement can keep it locked even after stock returns to zero. Treat these as separate field
  rules rather than assuming both fields unlock when on-hand quantity is zero.
- Changing a material's price does not rewrite existing quotations or transactions; they keep
  their captured prices.
- An amount such as `10,00,000.00` is accepted by the dashboard's rupee parser; it strips commas
  before numeric validation rather than validating comma grouping.
- Per-location minimum has a 1,000,000 maximum. The global minimum has no application-level
  maximum validation (the database column still has finite storage precision); do not report the
  absence of a UI/business-rule global maximum as a defect.
- Price/cost visibility is filtered by the backend, and image operations are role-gated there as
  well as in the UI. A forged request from an inventory user with commercial fields should be
  rejected (not a UI test).
- Material list stock filters work from the availability read model; a material with no default
  location and no stock rows does not appear under **No stock** until a location is set.

## 6. Sign-off

| Tester | Date | Build/commit | Passed | Failed | Blocked | Notes |
|---|---|---|---|---|---|---|
| | | | | | | |
