# Anita Field Service — Inventory User Manual (OE)

**Operations & Inventory Console — Manual Testing, Data Entry and Verification Guide**

| Document control | Value |
|---|---|
| Document title | Inventory User Manual (OE) |
| Audience | Inventory users, master data administrators, system administrators, QA testers and UAT reviewers |
| Application | Anita Field Service dashboard (Next.js operations console + FastAPI backend) |
| Local dashboard URL | `http://127.0.0.1:3000` |
| Local backend URL | `http://127.0.0.1:18010` |
| Manual version | 1.0 |
| Date | 30 December 2026 |
| Baseline | Clean local baseline with 7 users, 2 stock locations, 3 materials and 0 inventory transactions |
| Companion documents | `docs/runbooks/runbook-dashboard-inventory.md`, `docs/runbooks/runbook-dashboard-stock-operations.md`, `docs/runbooks/runbook-dashboard-materials.md` |

> **How to use this manual.** Work through the sections in order on a freshly reset local baseline. Each workflow section explains the purpose, the roles allowed, field-by-field data-entry guidance, numbered steps, the expected on-screen result, a screenshot, and one or more test checks with pass/fail boxes. Section 5 is a complete end-to-end acceptance scenario with the expected balances after every step. Section 8 is a print-ready test execution checklist.

---

## 1. Getting started

### 1.1 Purpose and scope

This manual covers the **Inventory** menu of the Anita Field Service operations console: materials master data, stock locations, opening stock, adjustments and approvals, supplier receipts, stock transfers, stock holds, cycle counts, and the stock on hand / movement ledger.

It is written for manual testing from a clean baseline. All screenshots were captured from the local development stack in this document's environment. The exact reference numbers (movement IDs, transfer codes, count codes, dates and times) will differ on each run; the **field names, codes, balances, statuses and messages** are the expected values to check.

Out of scope: centre approvals, tickets, commercial quotations/POs, service reports, field Android application, and user administration. Those are covered by their own runbooks and manuals.

### 1.2 Local accounts

Use the following seeded development accounts for testing. All accounts are active on a fresh baseline.

| Role | Display name | Phone | Password | Inventory access |
|---|---|---|---|---|
| `inventory_user` | Inventory User Dev | `+447700900004` | `InventoryDevPassw0rd!` | Full stock operations; cannot edit commercial pricing; cannot see cost |
| `master_data_admin` | Master Data Admin Dev | `+447700900003` | `MasterDataDevPassw0rd!` | Can view Inventory; can propose and approve/reject movements; cannot post opening stock or supplier receipts; cannot dispatch/receive transfers; can maintain materials including commercial pricing |
| `system_admin` | Local Admin | `+919812345678` | `LocalDevPassw0rd!` | Full access including opening stock, receipts, transfers, overrides, projection health, admin close of cycle counts |
| `reporting_manager` | Reporting Manager Dev | `+919700000001` | `ManagerDevPassw0rd!` | No Inventory menu access |
| `website_admin` | Website Admin Dev | `+447700900005` | `WebsiteDevPassw0rd!` | No Inventory menu access |
| `field_visitor` | Field Visitor Dev | `+919876543210` | `FieldDevPassw0rd!` | No Inventory menu access |
| `accounts` | Accounts User Dev | `+447700900006` | `AccountsDevPassw0rd!` | No Inventory menu access |

> Passwords are local development credentials only. Never reuse them in a shared or production environment.

### 1.3 Clean baseline test data

A freshly reset baseline contains the following master data and zero inventory transactions. Always confirm this state before starting an acceptance run.

| Record | Code | Details |
|---|---|---|
| Stock location | `CENTRAL-STORE` | Central store; kind `stores`; active |
| Stock location | `VAN-01` | Field Service Van 1; kind `van`; warehouse `CENTRAL-STORE`; active |
| Material | `INV-001` | X-Ray Tube Fuse 5A; unit `pcs`; non-serialised; minimum level 5; default location `CENTRAL-STORE`; cost ₹100.00; sale price ₹0.00; non-chargeable |
| Material | `INV-002` | Ultrasound Probe Gel; unit `bottle`; non-serialised; minimum level 3; default location `CENTRAL-STORE`; cost ₹200.00; sale price ₹0.00; non-chargeable |
| Material | `INV-SER-001` | Digital Detector Panel; unit `pcs`; **serialised**; minimum level 1; default location `CENTRAL-STORE`; cost ₹2,000.00; sale price ₹0.00; non-chargeable |

On-hand stock: **0** for all materials at all locations. Ledger: **0 movements**. Pending movements: **0**. Receipts: **0**. Transfers: **0**. Holds: **0**. Cycle counts: **0**.

### 1.4 Resetting the local environment for a fresh run

Inventory movements are permanent from the UI. To repeat a test run, reset the local development stack and recreate the baseline. This is a test-lead / developer action performed from the repository root on Windows.

```powershell
powershell -ExecutionPolicy Bypass -File ".\Testing_doc_manual\reset-baseline.ps1"
```

The reset script (`Testing_doc_manual/reset-baseline.ps1`) stops the local Compose stack, removes the local database volume, rebuilds the containers, recreates the seven accounts, creates the two stock locations and three materials listed in Section 1.3, and verifies that `inventory_transactions` is empty. The stack is ready when the backend and dashboard containers report `healthy`.

> **Do not** create test data on top of an old run if you want a clean baseline. Reset first, or use new material codes for each run. After a reset, container-generated record IDs change; refer to records by their business codes.

### 1.5 Signing in

1. Open `http://127.0.0.1:3000` in a supported browser (desktop viewport at least 1280 px wide recommended).
2. You are redirected to **Sign in** (`/login`).
3. Enter the account phone number with country code and the password, then click **Sign in**.
4. On success, the dashboard opens. The left sidebar shows the modules allowed for the signed-in role, and the current role appears under the user's name at the bottom of the sidebar.

![Figure 1 — Login page with phone number and password fields.](inventory_screenshots/01-login.png)

Expected result:

- Valid credentials open the dashboard; the account name and role are shown in the sidebar.
- Invalid credentials keep you on the login page with an error message.
- A role without Inventory permission (for example `reporting_manager`) does not see the Inventory menu and is redirected to **No access** if it opens `/inventory` directly.
- The session cookie is HTTP-only. Use **Sign out** at the bottom of the sidebar before switching to another account; never keep two roles signed in on the same browser profile.

### 1.6 Roles and permissions for Inventory

| Capability | `inventory_user` | `master_data_admin` | `system_admin` | Other roles |
|---|---:|---:|---:|---:|
| Open Inventory dashboard, materials, locations, ledger | Yes | Yes | Yes | No |
| Create / edit material identity and stock fields | Yes | Yes | Yes | No |
| Edit commercial fields (chargeable, price, GST, HSN, cost) | No — locked / hidden | Yes | Yes | No |
| Post opening stock | Yes | No (option disabled) | Yes | No |
| Propose adjustment (increase / decrease) | Yes | Yes | Yes | No |
| Approve / reject a movement | Yes, not own | Yes, not own | Yes, not own | No |
| Negative-stock override on approval | Yes, not own | No | Yes, not own | No |
| View receipts | Yes | Yes | Yes | No |
| Record a supplier receipt | Yes | No — read-only list | Yes | No |
| View transfers | Yes | Yes | Yes | No |
| Dispatch / receive / cancel transfer | Yes | No — read-only list / restriction callout | Yes | No |
| Create, count, submit and cancel cycle counts | Yes | Yes | Yes | No |
| Approve / reject cycle-count variance adjustments | Yes, not own | Yes, not own | Yes, not own | No |
| Turn off blind count for a new cycle count | No | No | Yes | No |
| Admin close a stuck submitted cycle count | No | No | Yes | No |
| Projection health (balance check / repair) | No | No | Yes | No |

> **Second-person rule.** Any proposed stock change — an adjustment, a cycle-count variance, or a negative-stock override — must be approved by a **different user** who holds an inventory role. The submitter sees a **Second-person approval required** callout and can only withdraw the movement. Hiding a button or menu link is never a security control; the backend enforces the role and user rules.

---

## 2. Inventory concepts and navigation

### 2.1 Inventory dashboard overview

Open **Inventory** from the left sidebar. The dashboard has three panels:

1. **Pending material movements** — proposed movements waiting for approval. Shows the row material, movement type and quantity, submitting user and current status. A cycle-count filter can narrow this panel to variances from one count session.
2. **Stock on hand** — availability read model per material and location, with summary cards and filters.
3. **Movement ledger** — every proposed, approved and rejected stock movement, newest first.

![Figure 2 — Fresh baseline Inventory dashboard with no pending movements, zero stock and an empty ledger.](inventory_screenshots/02-inventory-dashboard.png)

Header actions available to inventory roles are **Record stock movement**, **Materials**, **Receipts**, **Transfers**, **Cycle counts**, **Locations**, and **Holds**. A pending count link appears when proposed movements exist. **Projection health** is visible only to `system_admin`.

The sidebar Inventory menu contains:

- **Inventory** — dashboard, stock on hand and movement ledger.
- **Materials** — part master data.
- **Supplier receipts** — GRN / supplier receipt entry and recorded receipts list.
- **Stock transfers** — transfers between active locations.
- **Cycle counts** — physical count sessions and variance proposals.
- **Stock locations** — stores, vans and engineer kits.
- **Stock holds** — reservations that reduce available stock.

### 2.2 Stock metrics — what the numbers mean

The Stock on hand panel includes an on-screen **How to read stock metrics** guide. Use these definitions when checking test results.

| Metric | Meaning | Changes when |
|---|---|---|
| **On hand** | Physical quantity recorded for the material and condition at the location. Holds do not reduce on hand. | Opening stock, receipts, approved adjustments, transfer dispatch/receipt, approved cycle-count variances |
| **Available** | On hand minus outgoing quantities that are not yet posted: active holds, proposed/approved-but-not-applied outgoing adjustments, and in-transit outgoing transfers. Never lower than zero. | Holds, proposed movements, transfers in transit, any posted movement |
| **Proposed** | Pending outgoing quantity awaiting approval; already deducted from Available but not from On hand. | Adjustment or cycle-count variance submitted / decided |
| **Held** | Active hold quantity reserving stock. Reduces Available but not On hand. | Hold created, released or expired |
| **Incoming pending** | Incoming quantity awaiting approval; counted only once approved. | Proposed incoming adjustment submitted / decided |
| **In transit** | Quantity dispatched but not yet received at the destination. | Transfer dispatch / receive / cancel |
| **Minimum level** | Effective per-location override if set, otherwise the material's global minimum. Blank means **No minimum set**. | Material edit or per-location override |
| **Reorder / Reorder total** | Per-location shortfall against the effective minimum for the location. Reorder total sums shortfalls across rows. | Stock changes relative to minimum |
| **Status** | `Out of stock` (available at or below zero), `Below minimum` (below threshold only), `In stock` (available at or above threshold), `No minimum set` (no effective minimum configured; not a stockout) | Stock or minimum changes |

Status filters and the summary cards are: **Below minimum** (includes out of stock), **Out of stock**, **Below threshold only**, **In stock**, **No minimum set**, and **All statuses**. **Stock view** filters by condition/status such as all stock, new for replacement, or used collected.

> **Blind-count safety.** During an in-progress blind cycle count, expected quantities and live variances are hidden from the counter. The snapshot is revealed only after **Submit count**. Only a `system_admin` can create a non-blind count, and that choice is recorded in the audit history.

### 2.3 Movement types and posting behaviour

| Movement | Created from | Posting behaviour | Approval |
|---|---|---|---|
| **Opening stock** | Record stock movement → Opening stock | Posts immediately and is approved at creation. Allowed once per material and location. | None |
| **Adjustment — increase / decrease** | Record stock movement → Adjustment | Creates a **Proposed** movement; stock changes only after approval. | Second-person approval |
| **Supplier receipt** | Supplier receipts → choose material → Save receipt | Posts immediately as an approved receipt. No sales order or customer release needed. | None |
| **Transfer out** | Stock transfers → New transfer → Confirm dispatch | Posts immediately: source on-hand reduced, quantity in transit. | None |
| **Transfer in** | Transfer detail → Receive transfer | Posts immediately at the destination and clears in transit. | None |
| **Transfer cancel** | Transfer detail → Cancel transfer | Returns dispatched stock and serials to the source with a compensating ledger movement. | None |
| **Cycle-count variance** | Cycle count → Submit count | Creates one **Proposed** adjustment per counted variance; stock changes only after approval. | Second-person approval |

Conditions are **New** and **Used / collected**. Cycle counts always create lines for both conditions for each counted material (two lines per material). Adjustments default to **New** for an increase and **Used / collected** for a decrease; confirm the condition before submitting because the movement ledger records it.

### 2.4 Serialised materials — core rules

Serialised materials (baseline: `INV-SER-001` Digital Detector Panel) have stricter rules than non-serialised materials:

1. **Receipts:** a serialised part must be received **one serial per receipt line with quantity exactly 1**. Entering quantity `2` (or any quantity other than 1) is rejected, and the quantity field shows **Serialised parts must be received one per line with quantity 1.** Receive multiple units as separate receipts, each with its own unique serial.
2. **Serial format:** the serial must be a non-blank string of at most 120 characters. It is trimmed and must not duplicate a serial already active in stock.
3. **Opening stock:** a serialised opening line requires exactly one serial. Example baseline value: `SN-OPEN-001`.
4. **Transfers:** the transfer line quantity must equal the number of serials entered, one serial per unit. Each serial must currently be available at the **source** location. A serial that is not at the source is rejected with **SERIAL_NOT_AT_SOURCE** and the message `Serial <serial> of <code> is not available at <source>.` This validation is intentional and must remain enabled.
5. **Serial in transit:** a serial already dispatched on another transfer cannot be dispatched again until that transfer is received or cancelled.
6. **Holds and adjustments:** serials may be referenced on adjustments; holds reserve quantity, not individual serials.
7. **Locking:** once stock, holds or pending movements exist for a material, **Unit** and **Serialised part** are locked on the material edit form with an explanatory hint.

### 2.5 Data-entry standards

Use these standards for every test run so records are searchable and auditable.

| Data item | Rule | Good example | Avoid |
|---|---|---|---|
| Material code | Unique, short uppercase identifier with hyphens; code cannot change after creation | `INV-001`, `SPL-FILTER-10` | Code reused for a different part or edited after creation |
| Material name | Clear descriptive part name, no trailing spaces | `X-Ray Tube Fuse 5A` | Vague names such as `test` |
| Unit | Base stocking unit: `pcs`, `bottle`, `box`, `pack` | `pcs` | Mixing units for the same part |
| Quantity | Positive number up to 1,000,000 with at most 3 decimal places | `20`, `2.5` | `0`, negative values, more than 3 decimals |
| Movement reason | 10–500 characters; state why and reference the source document or count | `Opening stock at go-live`, `Damaged in transit - claim CLM-014` | `test`, `stock`, fewer than 10 characters |
| Supplier name | Required, at most 120 characters | `MedSupply India` | Blank or abbreviated single letter |
| GRN / invoice reference | At least one of GRN or invoice is required; each up to 80 characters | `GRN-2026-1001` / `INV-2026-1001` | Both blank |
| Invoice date | Optional; valid calendar date | `2026-12-30` | Invalid or future date when the receipt is for a past delivery |
| GRN line number | Optional, up to 40 characters; use when one GRN has multiple material lines | `1` | Reusing a line number for a different material on the same GRN |
| Receipt note | Optional free text, up to 500 characters | `Received against GRN-2026-1001.` | Leaving out discrepancies or damage details |
| Serial number | Non-blank, up to 120 characters, one per unit | `SN-DET-001`, `SN-OPEN-001` | Blank, duplicated serials, quantity > 1 for a serialised receipt |
| Transfer reason | 10–500 characters | `Van restock for field visit week 01` | `move`, fewer than 10 characters |
| Transfer cancellation reason | Required, 10–500 characters | `Van did not depart; stock stays in store.` | Blank reason |
| Hold quantity / expiry | Positive quantity within available stock; expiry must be in the future; blank expiry defaults to 30 days | `4`, expiry blank | Holding more than Available |
| Hold source note | Optional, up to 80 characters; source type up to 30 characters | `Quotation Q-2026-1042` | Free-text longer than the field limit |
| Cycle-count note | Optional, up to 1,000 characters | `Quarterly stock verification count` | Omitting the shift or count purpose when multiple counts run in a day |
| Reject / withdraw reason | 10–500 characters; mandatory | `Wrong quantity counted` | Blank or short reasons |
| Approval note | Optional, up to 500 characters; recorded in audit | `Count sheet verified against physical stock.` | No evidence note when overriding or approving a material variance |

### 2.6 Screen tour from the clean baseline

The following baseline screens show the empty state of each module before Section 5 transactions are recorded. Use them as visual references for the initial test state.

![Figure 3 — Materials list at baseline: three active materials, one page.](inventory_screenshots/03-materials-list.png)

![Figure 4 — Add material form. For an inventory user the pricing section is locked and the cost field is hidden.](inventory_screenshots/04-new-material-form.png)

![Figure 5 — Stock locations at baseline: CENTRAL-STORE and VAN-01.](inventory_screenshots/05-stock-locations.png)

![Figure 6 — Supplier receipts at baseline: search panel and empty recorded receipts list.](inventory_screenshots/06-receipts-empty.png)

![Figure 7 — Stock transfers at baseline: no transfers recorded.](inventory_screenshots/07-transfers-empty.png)

![Figure 8 — New stock transfer wizard before source, destination and lines are added.](inventory_screenshots/08-new-transfer-form.png)

![Figure 9 — Stock holds at baseline: create-hold form and empty holds table.](inventory_screenshots/09-stock-holds.png)

![Figure 10 — Cycle counts at baseline: no count sessions.](inventory_screenshots/10-cycle-counts-list.png)

![Figure 11 — New cycle count setup form at baseline.](inventory_screenshots/11-new-cycle-count-form.png)

---

## 3. Master data workflows

### 3.1 Materials

**Navigation:** Inventory → **Materials** (`/inventory/materials`).

**Purpose:** maintain the part master used by field visits, stock movements, receipts, transfers and cycle counts. Materials are never deleted; they are deactivated and reactivated.

#### 3.1.1 View and search materials

1. Open **Materials**. Confirm the title **Materials**, the **Add material** action, and the count of active materials.
2. Confirm the baseline cards for `INV-001`, `INV-002` and `INV-SER-001`, including name, code, unit, stock status, chargeable pill, category, minimum and serialised indicator.
3. Type a code or name in **Search by code or name** and click **Search**; **Clear** restores the list.
4. Use the stock filter chips **All materials**, **Below minimum** and **No stock** to narrow cards.

**Expected result:** three baseline cards are listed; search and chips filter the cards; an unmatched search shows **No materials match**; an inventory user sees pricing fields locked but can read stock fields.

#### 3.1.2 Create or edit a material

1. Click **Add material** (or open a material and click **Edit**).
2. Complete **Identity**: Code, Name, Unit, Category, Part number, Barcode. Code is immutable after creation and shows **The code cannot change** on edit.
3. Pricing & tax:
   - `inventory_user`: fields are locked and the cost field is hidden; a hint explains only master-data or system admins can edit commercial pricing.
   - `master_data_admin` / `system_admin`: tick **Chargeable part** only when the part is customer-billable; a chargeable part needs a sale price above ₹0 and a customer release for billable consumption. Enter GST rate as a percentage (18 for 18%), HSN/SAC, and cost price where valuation is required.
4. **Stock rules**: set **Minimum level** (global fallback), **Default location**, and optional **Per-location minimums**. A blank minimum means **No minimum set**.
5. **Description & image**: description and optional JPEG/PNG/WebP image up to 5 MB. Tick **Serialised part** only before any stock exists; once ledger history exists the field locks.
6. Click **Create material** or **Save changes**.

**Expected result:** a green **Material created** or **Material updated** banner appears; the material card and detail reflect the saved values; duplicates for code, barcode or part number are rejected with a clear red banner (for example **A material with that code already exists**); invalid price/GST values show inline errors and do not submit.

> **Data-entry tip.** Create new test materials with unique codes such as `INV-TEST-001` and a distinct barcode and part number. Leave **Chargeable part** unticked unless you are testing commercial fields. Use the default location `CENTRAL-STORE` so the material appears in stock and cycle-count pickers.

### 3.2 Stock locations

**Navigation:** Inventory → **Stock locations** (`/inventory/locations`).

**Purpose:** maintain stores, vans and engineer kits where stock can be held. Only active locations can be selected for opening stock, receipts, transfers, holds and cycle counts.

1. Open **Stock locations**. Confirm the baseline rows `CENTRAL-STORE` (Central store, kind `stores`) and `VAN-01` (Field Service Van 1, kind `van`, warehouse Central store), both active.
2. Create a location with a unique code, name and kind; a van can reference a warehouse location.
3. Deactivate a location only after testing and avoid deactivating `CENTRAL-STORE` or `VAN-01` during the main scenario because later workflows expect both active.

**Expected result:** the new location appears in the list immediately; inactive locations disappear from active-only pickers but remain visible in historical records; the backend rejects duplicate codes and invalid warehouse references.

---

## 4. Stock workflows — step-by-step operation and testing

### 4.1 Opening stock

**Navigation:** Inventory → **Record stock movement** (`/inventory/new`).

**Roles:** `inventory_user` and `system_admin` only. For `master_data_admin`, the Opening stock option is disabled and a hint explains that only inventory users or system admins can post opening stock.

**When to use:** to enter the first physical quantity of a material at a location at go-live or after a new location is opened. Opening stock posts immediately and is allowed **once per material and location**. Use a supplier receipt or an adjustment for later increases.

#### 4.1.1 Choose the material

1. Click **Record stock movement**. The page title is **Record stock movement** and shows **Choose material**.
2. Search for the material code (for example `INV-001`) and click **Search**.
3. Click the material row/result to select it. The form opens with the material callout and a **Change material** link.

![Figure 12 — Choosing a material for a stock movement; search result for INV-001.](inventory_screenshots/12-opening-stock-select-material.png)

#### 4.1.2 Complete the opening stock form

1. Leave **Movement kind** as **Opening stock** (description: *First stock at a location. Posts immediately once per material and location.*).
2. Choose **Location** — for baseline use `CENTRAL-STORE · Central store · stores`.
3. Enter **Quantity**. Example: `20` for `INV-001` (unit `pcs`).
4. Leave **Condition** as `New` for the baseline scenario.
5. For a serialised material, enter **Part serial** (for example `SN-OPEN-001`). Quantity must be exactly `1` for a serialised opening line; for non-serialised materials the serial field is not shown.
6. Confirm the **Impact preview** panel shows Current on hand `0`, Opening quantity and Projected on hand.
7. Enter a **Reason for opening stock** of 10–500 characters, for example `Opening stock at go-live` (a preset chip is available).
8. Click **Record opening stock**.

![Figure 13 — Opening stock form completed for INV-001: 20 pcs at CENTRAL-STORE with reason.](inventory_screenshots/13-opening-stock-form-filled.png)

**Expected result:**

- The browser opens the movement detail page (`/inventory/<id>`) with a green banner **Opening stock recorded — 20 pcs at CENTRAL-STORE.** and the new balance (on hand `20 pcs`, available `20 pcs`), plus links **View in inventory**, **Record another**, and **View material**.
- Movement status is **Approved** and movement type is **Opening stock**.
- The **History** panel records the opening event with your reason and actor.
- On the Inventory dashboard, `INV-001` at `CENTRAL-STORE` shows on hand `20 pcs` and status **In stock** (minimum 5).
- The Movement ledger contains an **Opening stock** row with status **Approved**.

![Figure 14 — Opening stock success detail banner, approved status and impact summary.](inventory_screenshots/14-opening-stock-success.png)

#### 4.1.3 Test checks — opening stock

| ID | Role | Steps | Expected result | Result |
|---|---|---|---|---|
| T-OS-01 | `inventory_user` | Post opening stock: `INV-001`, `CENTRAL-STORE`, quantity `20`, condition `New`, reason `Opening stock at go-live`. | Green banner; status Approved; on hand 20 pcs; ledger row created. | [ ] PASS [ ] FAIL |
| T-OS-02 | `inventory_user` | Post opening stock: `INV-002`, `CENTRAL-STORE`, quantity `8`, reason `Opening stock at go-live`. | Success; on hand 8 bottles. | [ ] PASS [ ] FAIL |
| T-OS-03 | `inventory_user` | Post opening stock: `INV-SER-001`, `CENTRAL-STORE`, quantity `1`, serial `SN-OPEN-001`, reason `Opening stock at go-live`. | Success; serialised opening recorded; on hand 1 pc. | [ ] PASS [ ] FAIL |
| T-OS-04 | `inventory_user` | Repeat opening stock for `INV-001` at `CENTRAL-STORE` with quantity `5`. | Blocked with **Opening stock has already been posted for this material at this location. Use an adjustment or supplier receipt instead.** On hand unchanged. | [ ] PASS [ ] FAIL |
| T-OS-05 | `master_data_admin` | Open Record stock movement and select any material. | Opening stock option disabled with hint that only inventory users or system admins can post opening stock. | [ ] PASS [ ] FAIL |
| T-OS-06 | `inventory_user` | Enter reason shorter than 10 characters. | Inline error **Reason must be at least 10 characters.** No movement created. | [ ] PASS [ ] FAIL |
| T-OS-07 | `inventory_user` | Enter quantity `0` or a negative value. | Inline validation error; no movement created. | [ ] PASS [ ] FAIL |
| T-OS-08 | `inventory_user` | Post a serialised opening line without a serial. | Inline error **Scan or enter the part serial.** No movement created. | [ ] PASS [ ] FAIL |

> **Verification.** After the three opening entries, the Movement ledger should contain exactly three opening rows, all **Approved**, and the Stock on hand panel should show on hand `20`, `8`, `1` for `INV-001`, `INV-002`, `INV-SER-001` respectively at `CENTRAL-STORE`.

---

### 4.2 Supplier receipts

**Navigation:** Inventory → **Supplier receipts** (`/inventory/receipts`).

**Roles:** `inventory_user` and `system_admin` can record receipts. `master_data_admin` sees the recorded list in read-only mode with a **Read-only receipts list** callout and no entry form.

**When to use:** whenever stock arrives from a supplier against a delivery note (GRN) or invoice. A receipt posts immediately as an approved `received` movement and never requires customer release or approval. Posted receipts cannot be edited or deleted; if a mistake is found, open the receipt detail and use **Record correction as adjustment** so a second person approves the correction.

#### 4.2.1 Find the material and open the receipt form

1. Open **Supplier receipts**. Under **Find material**, type the material code (for example `INV-001` or scan the barcode) and click **Scan / search**.
2. If the search returns multiple candidates, click **Receive this material** on the matching row. A unique match opens the form directly.
3. Confirm the material callout shows `INV-001 · X-Ray Tube Fuse 5A · Unit pcs` and a **Choose another material** link. For a serialised material the callout adds `serialised (one serial per receipt)`.

#### 4.2.2 Complete and save a non-serialised receipt

1. **Material & location:** choose **Stock location**, for example `CENTRAL-STORE · Central store`. Only active locations are listed.
2. **Quantity received (required, pcs):** enter the delivered quantity, for example `5`.
3. **Supplier name (required):** enter `MedSupply India`.
4. **GRN reference** and/or **Invoice reference:** at least one is required. Enter `GRN-2026-1001` (and optionally `INV-2026-1001`). Each reference is up to 80 characters.
5. Optional: **Invoice date** (calendar picker), **GRN line no.** (for multi-line GRNs), and **Note (optional)** such as `Received against GRN-2026-1001.`
6. Check **Stock impact preview** on the right; it updates with projected on hand after this receipt.
7. Click **Save receipt** to post and open the movement detail. Use **Save & add another** to post and return to the entry form with supplier, GRN, invoice, invoice date, line number and location preserved for rapid multi-material entry.

![Figure 15 — Non-serialised supplier receipt form completed for INV-001, quantity 5, supplier MedSupply India, GRN GRN-2026-1001.](inventory_screenshots/15-receipt-form-filled.png)

**Expected result:**

- Green banner on the movement detail: **Supplier receipt recorded — MedSupply India GRN GRN-2026-1001: 5 pcs of X-Ray Tube Fuse 5A at CENTRAL-STORE.** followed by the new on-hand balance.
- Movement type **Supplier receipt**, status **Approved**, supplier/GRN/invoice fields shown, **Submitted by** your account.
- **Stock impact preview** and the detail show on hand increased from 20 to 25 pcs at `CENTRAL-STORE`; available is 25 pcs (no holds at this point).
- The recorded receipts list shows a new row with **When**, **Supplier**, **Reference**, **Material**, **Qty**, **Location**, and **View** link.

![Figure 16 — Supplier receipt success detail for INV-001 with received banner and approved status.](inventory_screenshots/16-receipt-success.png)

#### 4.2.3 Serialised receipt — the quantity 1 rule

The baseline serialised material is `INV-SER-001` Digital Detector Panel.

1. Open a receipt for `INV-SER-001`.
2. Choose location `CENTRAL-STORE`.
3. Enter **Part serial** `SN-DET-001`.
4. Enter **Quantity received** `2` deliberately to test the guard. Complete supplier `MedSupply India`, GRN `GRN-2026-1002`, line number `1`, note `Serialised detector panel receipt.`
5. Click **Save receipt**.

**Expected result:** the form does not post; the quantity field shows the inline error **Serialised parts must be received one per line with quantity 1.** (the same text is also shown as a persistent field hint for serialised parts), and no movement is created. The backend also rejects a serialised receipt with quantity ≠ 1 with HTTP `422`, code `VALIDATION_FAILED`, field `quantity`.

![Figure 17 — Serialised receipt rejected client-side when quantity is 2; the quantity error and helper hint both state the quantity 1 rule.](inventory_screenshots/17-serialised-receipt-qty-error.png)

6. Change **Quantity received** to `1`. Confirm the error clears and the **Stock impact preview** shows the projected increase of 1 pc.
7. Click **Save receipt**.

![Figure 18 — Serialised receipt form corrected to quantity 1 with serial SN-DET-001.](inventory_screenshots/18-serialised-receipt-form-filled.png)

**Expected result:**

- Green banner **Supplier receipt recorded — MedSupply India GRN GRN-2026-1002: 1 pc of Digital Detector Panel at CENTRAL-STORE.**
- On hand for `INV-SER-001` at `CENTRAL-STORE` increases from 1 to 2 pcs.
- Re-entering the same serial `SN-DET-001` on another receipt is rejected with the duplicate serial guard (`SERIAL_ALREADY_RECEIVED`), and the same supplier + GRN + line combination is rejected by duplicate-receipt guards (`RECEIPT_DUPLICATE`).
- Receiving two serials for two units requires two separate receipt submissions, each with quantity `1` and a distinct serial (for example `SN-DET-001`, `SN-DET-002`).

![Figure 19 — Serialised receipt success detail for INV-SER-001 with serial SN-DET-001.](inventory_screenshots/19-serial-receipt-success.png)

![Figure 20 — Recorded supplier receipts list showing both receipts with supplier, reference, material, quantity, location and View link.](inventory_screenshots/20-receipts-list.png)

#### 4.2.4 Test checks — supplier receipts

| ID | Role | Steps | Expected result | Result |
|---|---|---|---|---|
| T-SR-01 | `inventory_user` | Record receipt for `INV-001`, `CENTRAL-STORE`, qty `5`, supplier `MedSupply India`, GRN `GRN-2026-1001`. | Approved receipt; on hand 20 → 25 pcs; listed in recorded receipts. | [ ] PASS [ ] FAIL |
| T-SR-02 | `inventory_user` | Record receipt for `INV-SER-001`, qty `2`, serial `SN-DET-001`. | Blocked with **Serialised parts must be received one per line with quantity 1.** No movement created. | [ ] PASS [ ] FAIL |
| T-SR-03 | `inventory_user` | Change quantity to `1` and save. | Approved receipt; on hand 1 → 2 pcs; serial recorded. | [ ] PASS [ ] FAIL |
| T-SR-04 | `inventory_user` | Submit a receipt with supplier blank and both GRN and invoice blank. | Inline errors for supplier and reference; no movement created. | [ ] PASS [ ] FAIL |
| T-SR-05 | `inventory_user` | Use **Save & add another** with valid fields; observe next form. | Receipt posted; green saved banner with **View receipt**; supplier/GRN/invoice/line/location preserved for next material. | [ ] PASS [ ] FAIL |
| T-SR-06 | `inventory_user` | Try a serialised receipt without a serial. | Inline error **Scan or enter the part serial.** No movement created. | [ ] PASS [ ] FAIL |
| T-SR-07 | `inventory_user` | Try a receipt with the same GRN, line and supplier again. | Rejected as duplicate; no stock change. | [ ] PASS [ ] FAIL |
| T-SR-08 | `master_data_admin` | Open Supplier receipts. | Read-only list and callout; no entry form. | [ ] PASS [ ] FAIL |
| T-SR-09 | `inventory_user` | Correct a posted receipt via **Record correction as adjustment** from its detail. | Adjustment is proposed (not posted) and requires a second person to approve. | [ ] PASS [ ] FAIL |

---

### 4.3 Stock transfers

**Navigation:** Inventory → **Stock transfers** (`/inventory/transfers`).

**Roles:** `inventory_user` and `system_admin` can create, dispatch, receive and cancel transfers. `master_data_admin` sees a read-only list and a restriction callout at `/inventory/transfers/new`.

**How it works:** a transfer moves stock between active locations. **Dispatch** immediately reduces source on-hand and records the quantity in transit. **Receive** adds all lines at the destination atomically and clears in transit (no partial receipt). **Cancel** before receipt returns stock and serials to the source with a compensating movement and requires a cancellation reason of 10–500 characters.

#### 4.3.1 Dispatch a transfer

1. Open **Stock transfers** and click **New transfer** (`/inventory/transfers/new`).
2. Under **Source location** choose `CENTRAL-STORE · Central store (stores)`.
3. Under **Destination location** choose `VAN-01 · Field Service Van 1 (van) · warehouse Central store`. Source and destination must be different.
4. In **Scan barcode or type code, name or part number**, type or scan `INV-001` and press Enter or click **Add scanned line**. The exact match adds a line card with quantity `1`.
5. Set the line **Quantity (required) (pcs)** to `3`, **Condition** `New`.
6. Confirm the line preview shows the source projection (on hand 25 → 22 pcs after dispatch) and destination projection (VAN-01 0 → 3 pcs after receipt).
7. Enter **Reason (required, 10–500 characters)**: `Van restock for field visit week 01`.
8. Confirm **Dispatch summary** shows the route `CENTRAL-STORE → VAN-01`, one line, and the material, quantity, condition and serials (if any).
9. Click **Dispatch transfer**. In the **Confirm transfer dispatch** dialog verify route, line and reason, then click **Confirm dispatch**.

![Figure 21 — New stock transfer wizard filled: CENTRAL-STORE to VAN-01, INV-001 quantity 3 at New condition, reason entered, stock preview visible.](inventory_screenshots/21-transfer-wizard-filled.png)

![Figure 22 — Confirm transfer dispatch modal summarising route, line, quantities and reason.](inventory_screenshots/22-transfer-confirm-dialog.png)

**Expected result:**

- You are taken to the transfer detail page with a green banner **Transfer dispatched. Stock left the source and is in transit until received at the destination or cancelled.**, status **Dispatched**, and an in-transit pill showing `3 pcs in transit`.
- `CENTRAL-STORE` on hand for `INV-001` drops from 25 to 22 pcs; `VAN-01` does not have on-hand stock yet.
- The transfer lines show quantity `3`, condition `New`, in-transit `3`, and an **Out** ledger link to the transfer-out movement detail.
- The Movement ledger has a **Transfer out** row, status **Approved**, at `CENTRAL-STORE`.

![Figure 23 — Transfer dispatched detail page with dispatched banner, status, timeline, lines and receive/cancel panels.](inventory_screenshots/23-transfer-dispatched.png)

#### 4.3.2 Receive a dispatched transfer

1. On the dispatched transfer detail, click **Receive transfer** in the right sidebar.
2. In the **Confirm transfer receipt** dialog verify lines, quantities and serials, then click **Confirm receive**.
3. Confirm the green banner **Transfer received. Stock was added at the destination and cleared from in-transit.** and status **Received**.
4. Confirm the in-transit pill is gone, the lines show in-transit `—` and both **Out** and **In** ledger links, and the receive/cancel panels are replaced by the note **This transfer has been received. Corrections after receipt use an adjustment or a transfer back.**
5. Check the Inventory dashboard: `VAN-01` now shows `INV-001` on hand `3 pcs`, and `CENTRAL-STORE` remains at `22 pcs`.

![Figure 24 — Transfer received detail with received banner, status Received, timeline and Out/In ledger links.](inventory_screenshots/24-transfer-received.png)

#### 4.3.3 Serialised transfer validation — `SERIAL_NOT_AT_SOURCE`

1. Start **New transfer** with source `CENTRAL-STORE`, destination `VAN-01`.
2. Add `INV-SER-001`, quantity `1`, condition `New`, **Part serials** `SN-WRONG-999` (a serial that does not exist at the source; alternatively use `SN-OPEN-001` after it was already moved/removed elsewhere if you want the same effect).
3. Enter reason `Serial validation demonstration transfer` (at least 10 characters).
4. Click **Dispatch transfer**, then in the dialog click **Confirm dispatch**.

**Expected result:** dispatch is rejected by the backend with `SERIAL_NOT_AT_SOURCE`. The wizard shows a red banner **Serial SN-WRONG-999 of INV-SER-001 is not available at CENTRAL-STORE.** with **Suggested fixes** links **Scan another serial** and **View stock at locations**. No transfer is created and source stock is unchanged. This is intentional per MW-19: serials must be validated against the source location and the check must not be weakened.

![Figure 25 — Serialised transfer dispatch rejected with SERIAL_NOT_AT_SOURCE and suggested recovery actions.](inventory_screenshots/25-transfer-serial-error.png)

> **Correct serial test.** Dispatch `INV-SER-001` with serial `SN-OPEN-001` (present at source) from `CENTRAL-STORE` to `VAN-01`, then receive it; or cancel before receipt to confirm the serial returns to source. A serial already in transit cannot be dispatched on a second transfer until the first is received or cancelled.

#### 4.3.4 Test checks — stock transfers

| ID | Role | Steps | Expected result | Result |
|---|---|---|---|---|
| T-TR-01 | `inventory_user` | Dispatch `INV-001` qty `3` from `CENTRAL-STORE` to `VAN-01` with a valid reason and confirm dialog. | Dispatched banner; source 25 → 22; in-transit 3; no destination on-hand yet. | [ ] PASS [ ] FAIL |
| T-TR-02 | `inventory_user` | Receive the dispatched transfer. | Received banner; `VAN-01` on hand 3; in-transit cleared; status Received. | [ ] PASS [ ] FAIL |
| T-TR-03 | `inventory_user` | Try to dispatch `INV-SER-001` with serial `SN-WRONG-999` from `CENTRAL-STORE`. | Rejected with `SERIAL_NOT_AT_SOURCE`; red banner names the serial, material and source; no transfer created. | [ ] PASS [ ] FAIL |
| T-TR-04 | `inventory_user` | Enter the same source and destination. | Blocked with **Choose a destination different from the source.** | [ ] PASS [ ] FAIL |
| T-TR-05 | `inventory_user` | Add no lines and click Dispatch transfer. | Blocked with **Add at least one material line.** | [ ] PASS [ ] FAIL |
| T-TR-06 | `inventory_user` | Enter a reason shorter than 10 characters. | Blocked with **Reason must be at least 10 characters.** | [ ] PASS [ ] FAIL |
| T-TR-07 | `inventory_user` | Add two identical material/condition lines. | Blocked with **Duplicate material and condition; merge the lines.** | [ ] PASS [ ] FAIL |
| T-TR-08 | `inventory_user` | Dispatch a new transfer of `INV-002` qty `1` to `VAN-01`, then cancel it with a reason of 10–500 characters and confirm. | Cancelled banner; stock returned to source; cancellation reason shown; ledger shows return movement. | [ ] PASS [ ] FAIL |
| T-TR-09 | `inventory_user` | Return to a received transfer detail. | Receive and cancel panels are gone; informational note shown; no further action possible. | [ ] PASS [ ] FAIL |
| T-TR-10 | `master_data_admin` | Open Stock transfers and `/inventory/transfers/new`. | Read-only transfers list; **Transfer dispatch is restricted** callout on new page; no dispatch controls. | [ ] PASS [ ] FAIL |

---

### 4.4 Adjustments and second-person approval

**Navigation:** Inventory → **Record stock movement**; movement detail `/inventory/<id>`; pending queue on **Inventory**.

**Roles:** any inventory role (`inventory_user`, `master_data_admin`, `system_admin`) can propose an adjustment. A **different** inventory-role user approves or rejects it.

**When to use:** to correct stock after a physical check, damage, loss or return correction. Adjustments are **always proposed**; stock on hand changes only after approval.

#### 4.4.1 Propose an adjustment

1. Open **Record stock movement** and select `INV-001`.
2. Choose **Movement kind**: **Adjustment — increase** (to add stock) or **Adjustment — decrease** (to remove stock). Note that a decrease defaults Condition to `Used / collected`; confirm or change it as appropriate.
3. Choose **Location** `CENTRAL-STORE · Central store`.
4. Enter **Quantity** (for example `2`).
5. Enter a **Reason** of 10–500 characters, for example `Physical count correction` for an increase or `Damaged or lost stock` for a decrease. Preset chips are available.
6. Check the **Impact preview**: it shows the signed movement (for example `+2 pcs`), current on hand and projected on hand.
7. Click **Submit increase for approval** or **Submit decrease for approval**.

![Figure 26 — Adjustment increase form completed: INV-001, CENTRAL-STORE, +2 pcs, reason Physical count correction, impact preview.](inventory_screenshots/26-adjustment-form-filled.png)

**Expected result:**

- The movement detail opens with a green banner **Adjustment submitted for approval — increase 2 pcs at CENTRAL-STORE.** (or decrease) and status **Proposed**.
- The **Inventory decision** panel shows **Second-person approval required** because you are the submitter: a different inventory approver must approve it, and you can only **Withdraw movement** with a reason.
- Stock on hand is unchanged; the pending quantity appears in the **Proposed** column (outgoing) or **Incoming pending** (incoming) and the sidebar **Inventory** badge shows pending count.
- The Movement ledger has a **Proposed** adjustment row.

![Figure 27 — Adjustment submitted detail viewed by the submitter: Proposed status, second-person approval callout, withdraw action only.](inventory_screenshots/27-adjustment-submitted.png)

#### 4.4.2 Approve as a second person

1. Sign out and sign in as `master_data_admin` (Master Data Admin Dev) or `system_admin` (Local Admin). The submitter must not approve their own movement.
2. Open **Inventory** → **Pending material movements**, and click the proposed adjustment (or open its detail URL).
3. Review **Stock impact**: Current on hand, This movement and Projected after approval.
4. Optionally enter an **Approval note** (up to 500 characters), for example `Count sheet verified against physical stock.`
5. Click **Approve movement**.

![Figure 28 — Approver view of the proposed adjustment with approval note and Approve movement / Reject movement actions.](inventory_screenshots/28-adjustment-approver-view.png)

**Expected result:**

- You return to **Inventory** with a green banner **Material movement approved.**
- Re-opening the movement shows status **Approved**, **Approved by** the approver, the approval note, and updated stock impact. On hand for `INV-001` at `CENTRAL-STORE` changes from 22 to 24 pcs.
- The ledger row changes to **Approved** and the Stock on hand row reflects 24 pcs.

![Figure 29 — Approved adjustment detail with Approved status, approver, note and updated stock impact.](inventory_screenshots/29-adjustment-approved-detail.png)

#### 4.4.3 Reject an adjustment with a reason

1. As `inventory_user`, submit an **Adjustment — decrease** for `INV-001`, `CENTRAL-STORE`, quantity `2`, reason `Damaged or lost stock`.
2. Sign in as `master_data_admin`, open the movement, leave **Reason for rejection** blank and click **Reject movement**.
3. Confirm the inline error **Reason for rejecting must be at least 10 characters.** and that nothing is submitted.
4. Enter a valid reason such as `Wrong quantity counted` (or click the preset chip) and click **Reject movement**.

**Expected result:**

- You return to **Inventory** with a green banner **Material movement rejected.**
- The movement detail shows status **Rejected**, **Reason for rejection** and **Decided by** the approver; stock impact shows current on hand unchanged at 24 pcs.
- The ledger row changes to **Rejected** and the pending queue no longer contains the movement.

![Figure 30 — Rejected adjustment detail showing Rejected status, rejection reason and unchanged stock.](inventory_screenshots/30-adjustment-rejected-detail.png)

> **Negative stock and override.** If approving a decrease would take on-hand stock below zero, the backend blocks it with `NEGATIVE_STOCK_BLOCKED`. Only an authorised approver (`inventory_user` or `system_admin`, not the submitter; `master_data_admin` cannot override) sees the **Override negative stock** checkbox after the projected negative warning, and must enter a 10–500 character override reason and confirm **Confirm override approval** in a dialog. An approved override is recorded as an audited exception. Never use override to hide a data-entry error.

#### 4.4.4 Test checks — adjustments

| ID | Role | Steps | Expected result | Result |
|---|---|---|---|---|
| T-ADJ-01 | `inventory_user` | Submit adjustment increase `INV-001` `CENTRAL-STORE` qty `2`, reason `Physical count correction`. | Proposed; green submitted banner; on hand unchanged; submitter sees Second-person approval required; only Withdraw available. | [ ] PASS [ ] FAIL |
| T-ADJ-02 | `master_data_admin` | Open the proposed movement, enter approval note and approve. | Approved banner; status Approved; on hand 22 → 24 pcs; ledger updated. | [ ] PASS [ ] FAIL |
| T-ADJ-03 | `inventory_user` | Submit adjustment decrease `INV-001` `CENTRAL-STORE` qty `2`, reason `Damaged or lost stock`. | Proposed; on hand unchanged; condition defaults to Used / collected (confirm before submit). | [ ] PASS [ ] FAIL |
| T-ADJ-04 | `master_data_admin` | Reject the movement with empty reason. | Inline error **Reason for rejecting must be at least 10 characters.** Nothing submitted. | [ ] PASS [ ] FAIL |
| T-ADJ-05 | `master_data_admin` | Reject with reason `Wrong quantity counted`. | Rejected banner; status Rejected; on hand remains 24 pcs; reason and decider shown. | [ ] PASS [ ] FAIL |
| T-ADJ-06 | `inventory_user` | Open your own proposed movement and check decision panel. | No Approve button; Second-person approval required callout; withdraw requires a reason. | [ ] PASS [ ] FAIL |
| T-ADJ-07 | `inventory_user` | Open the approved movement and confirm stock impact. | Current on hand equals 24 pcs, movement +2, approved by Master Data Admin Dev with note. | [ ] PASS [ ] FAIL |
| T-ADJ-08 | `master_data_admin` | Submit a decrease large enough to project negative, then approve it as the same or another approver. | Negative stock blocked unless an authorised non-submitter overrides with reason and confirmation; `master_data_admin` cannot override. | [ ] PASS [ ] FAIL |

---

### 4.5 Stock holds

**Navigation:** Inventory → **Stock holds** (`/inventory/holds`).

**Roles:** all inventory roles can create and release holds. A hold reserves stock: it reduces **Available** and increases **Held**, but **does not change On hand**.

#### 4.5.1 Create a hold

1. Open **Stock holds**. In **Create hold**, choose **Material** `INV-001 · X-Ray Tube Fuse 5A`.
2. Choose **Stock location** `CENTRAL-STORE · Central store`.
3. Enter **Quantity** `4`. The quantity must be positive and cannot exceed Available stock.
4. Leave **Expiry** blank to use the default 30-day expiry, or choose a future date and time. An expiry in the past is rejected.
5. Optionally set **Source type** (default `manual`, max 30 characters) and **Source note** (max 80 characters) — example `Quotation Q-2026-1042`.
6. Click **Create hold**.

![Figure 31 — Stock holds create form filled: INV-001 at CENTRAL-STORE, quantity 4, source note Quotation Q-2026-1042.](inventory_screenshots/31-hold-form-filled.png)

**Expected result:**

- Green banner **Hold created. Available stock is reduced until it is released or expires.**
- The active hold appears in the holds table with material, location, quantity `4`, status active/held, expiry and source note.
- In **Inventory → Stock on hand**, `INV-001` at `CENTRAL-STORE` shows On hand `24`, Held `4`, Available `20`, Proposed `0`.

![Figure 32 — Stock holds page after creating the hold, showing the green created banner and active hold row.](inventory_screenshots/32-hold-created.png)

![Figure 33 — Stock on hand panel showing On hand 24, Held 4 and Available 20 for INV-001 at CENTRAL-STORE.](inventory_screenshots/33-hold-stock-reserved.png)

#### 4.5.2 Insufficient available stock and release

1. On **Stock holds**, attempt a new hold for `INV-001`, `CENTRAL-STORE`, quantity `999` (greater than available) and click **Create hold**.

**Expected result:** red error banner **Not enough available stock for that hold. Reduce the quantity or record opening stock.** No hold is created and stock is unchanged. If the material has negative on-hand stock at the location, the backend instead blocks holds with `NEGATIVE_STOCK_HOLD_BLOCKED` and asks you to clear the negative balance first.

![Figure 34 — Hold creation rejected because quantity 999 exceeds available stock.](inventory_screenshots/34-hold-error-insufficient.png)

2. Return to **Stock holds**, find the active hold for `INV-001`, enter a **Release reason (optional)** such as `No longer needed` and click **Release**.

**Expected result:** green banner **Hold released. The reserved quantity is available again.** The hold shows released status with timestamp and reason; Available at `CENTRAL-STORE` returns from 20 to 24; On hand stays 24. Releasing an already released/expired hold returns `HOLD_NOT_ACTIVE` (**This hold is no longer active.**).

![Figure 35 — Stock holds after release: released banner, released hold history and no active holds.](inventory_screenshots/35-hold-released.png)

#### 4.5.3 Test checks — holds

| ID | Role | Steps | Expected result | Result |
|---|---|---|---|---|
| T-HOLD-01 | `inventory_user` | Create hold `INV-001` `CENTRAL-STORE` qty `4`, note `Quotation Q-2026-1042`. | Created banner; Held 4, Available 20, On hand 24; hold listed. | [ ] PASS [ ] FAIL |
| T-HOLD-02 | `inventory_user` | During active hold, open Inventory → Stock on hand. | On hand 24, Held 4, Available 20; stock status In stock (Available ≥ minimum 5). | [ ] PASS [ ] FAIL |
| T-HOLD-03 | `inventory_user` | Create hold qty `999`. | Error **Not enough available stock for that hold. Reduce the quantity or record opening stock.** No hold created. | [ ] PASS [ ] FAIL |
| T-HOLD-04 | `inventory_user` | Release the active hold with reason `No longer needed`. | Released banner; Available returns to 24; Holds page shows released hold. | [ ] PASS [ ] FAIL |
| T-HOLD-05 | `inventory_user` | Set expiry in the past and create hold. | Error **The expiry must be in the future.** No hold created. | [ ] PASS [ ] FAIL |
| T-HOLD-06 | `inventory_user` | Create a hold then try to release it a second time. | Error **This hold is no longer active.** | [ ] PASS [ ] FAIL |

---

### 4.6 Cycle counts

**Navigation:** Inventory → **Cycle counts** (`/inventory/cycle-counts`).

**Roles:** all inventory roles can create, count, submit and cancel a cycle count. Only `system_admin` can turn off blind count and administratively close a stuck submitted count. Variance adjustments require a second approver.

**How it works:** a count snapshots expected stock for one active location and a scope (all active materials at/assigned to the location, one category, or selected materials). Lines are created for **New** and **Used / collected** conditions for each material (two lines per material). Counted vs expected differences become **proposed variance adjustments**; submitting the count reveals expected/actual/variance and creates the proposals. Stock never posts directly from a count. The count closes automatically once all linked variance adjustments are approved or rejected.

#### 4.6.1 Create and start a count

1. Open **Cycle counts** and click **New count** (`/inventory/cycle-counts/new`).
2. **Stock location (active only):** choose `CENTRAL-STORE · Central store (stores)`.
3. **Scope:** choose **Selected materials**, **Single material category**, or **All active materials assigned to or stocked at this location**. For the baseline scenario choose **Selected materials**.
4. In **Search or scan materials** type `INV-001`. Tick the checkbox for `INV-001 · X-Ray Tube Fuse 5A`; a selected chip shows `1 selected`.
5. **Note (optional):** enter `Quarterly stock verification count` (up to 1,000 characters).
6. **Blind count** is ticked and cannot be disabled for `inventory_user`/`master_data_admin` (hint: only a system administrator can turn off blind count). Leave it ticked.
7. Review the **Review before start** box: Location `CENTRAL-STORE · Central store`, Scope `1 selected material`, Counting mode **Hide system stock from the counter (blind count)**, Lines to be created `1 material · 2 lines (New + Used/collected)`.
8. Tick **I have reviewed the final location, scope, counting mode and line count before starting.**
9. Click **Start count**.

![Figure 36 — New cycle count setup completed for CENTRAL-STORE, scope Selected materials, INV-001 selected, note entered, review checked.](inventory_screenshots/36-cycle-count-setup-filled.png)

**Expected result:**

- The count detail page opens with a code such as `CNT-2026-XXXXXXXX`, subtitle including `COUNTING · blind count`, and a sheet with two lines for `INV-001`: **NEW** and **USED / COLLECTED**.
- Expected quantities and live variances are hidden (blind count). Progress reads `0/2 lines counted`. **Submit count** is disabled until at least one line is counted.
- The count timeline records **Count created**, **Counting started** and **Expected stock snapshot recorded**.

#### 4.6.2 Count lines on the blind sheet

1. In the **NEW** line, enter the physically counted quantity in **Counted quantity (pcs)** — for the baseline scenario enter `21` — and press Enter (or move focus away to blur and autosave). Enter saves and returns focus to the scan bar so a barcode scanner cannot type into the next quantity field. **Alt+Enter** saves and moves to the next line.
2. Wait for the line pill to read **Counted** and the status to show it is saved. Repeat for the **USED / COLLECTED** line: enter `0` and press Enter. Alternatively use **Found 0** to record a verified zero; **Skip line** excludes an uncounted line from submission.
3. Confirm the progress reads `2/2 lines counted` and **Submit count** is enabled.
4. The **Scan barcode or search code/name, press Enter** bar can filter the visible lines; **Find line** jumps to the matching line.

> **Scanner-first entry.** Enter saves and returns to the scan bar by design. For keyboard-only row-by-row entry hold **Alt** and press **Enter**. Leaving the field saves automatically. Avoid typing a quantity without confirming it is in the correct counted-quantity box.

![Figure 37 — Blind count sheet after both lines are counted: 2/2 counted, New line counted 21, Used/collected line counted 0, Submit count enabled.](inventory_screenshots/37-cycle-count-blind-sheet.png)

#### 4.6.3 Submit the count and review variances

1. Click **Submit count**. In the confirmation dialog **Submit count <code>**, review the counted vs uncounted line summary and the blind-count note.
2. Click **Submit count** in the dialog.

![Figure 38 — Submit count confirmation dialog showing counted line summary and blind-count note.](inventory_screenshots/38-cycle-count-submit-dialog.png)

**Expected result:**

- The result callout changes to **Awaiting approval** with text **Count submitted — another inventory user must approve 1 variance adjustment** (or the number of variances).
- The report table reveals **Expected**, **Counted**, **Variance**, **Result**, **Counted by** and the linked **Adjustment**:
  - `INV-001` **New**: Expected `24 pcs`, Counted `21 pcs`, Variance `-3`, Result **Variance**, Adjustment **Proposed** with **View adjustment** link.
  - `INV-001` **Used / collected**: Expected `0 pcs`, Counted `0 pcs`, Variance `0`, Result **Match**, no adjustment.
- Stock on hand is unchanged at 24 pcs until the proposed adjustment is approved.
- History records **Inventory count submitted** and **Inventory count variance proposed**.

![Figure 39 — Cycle count submitted and awaiting approval, with expected/actual/variance revealed and proposed variance adjustment.](inventory_screenshots/39-cycle-count-submitted.png)

#### 4.6.4 Second-person approval and automatic closure

1. Sign out and sign in as `master_data_admin` or `system_admin`.
2. Open **Inventory**; the pending panel can be filtered by this count using the count link or `/inventory?count=<count-id>`. Open the proposed variance adjustment from the pending queue.
3. Review stock impact (current on hand `24 pcs`, movement `-3 pcs`, projected `21 pcs`).
4. Optionally add an approval note and click **Approve movement**.
5. Open **Cycle counts** and reopen the count session.

**Expected result:**

- Movement approved; on hand for `INV-001` at `CENTRAL-STORE` becomes `21 pcs`.
- The count session closes automatically with status **Closed** and callout **Count closed — 1 variance adjustment approved by another inventory user (1 approved, 0 rejected).**
- The report table shows Adjustment **Approved** for the New line; the Used/collected line remains **Match**.
- Count timeline ends with **Closed** by the approver and audit history records the closure.
- If the only variance is **rejected** (with a mandatory 10–500 character reason), the count closes as **Closed with rejections** and stock does not change.

![Figure 40 — Cycle count closed after second-person approval: closed callout, variance approved, audit timeline.](inventory_screenshots/40-cycle-count-closed.png)

#### 4.6.5 Cancel, recount and other count checks

| Feature | How to test | Expected result |
|---|---|---|
| Cancel a count | On an in-progress count click **Cancel count**, enter a reason (10–500 characters) and confirm. | Count becomes **Cancelled** with reason; no adjustments created; no stock change. |
| Recount | On a closed count click **Start recount** (or **New count** linked to previous). Location, scope and blind setting are locked to the previous count. | New count created; previous session remains immutable; new expected snapshot recorded. |
| Refresh snapshot | On an in-progress count click **Refresh snapshot**; review the preview of cleared count entries; confirm. | Snapshot refreshed to current stock; affected counted lines cleared and flagged for recount; notice shown. |
| Blind restriction | As `inventory_user` try to untick blind count. | Checkbox disabled with hint that only a system administrator can turn off blind count. |
| Non-blind (system admin) | As `system_admin`, untick **Blind count** on a new count and start. | Expected quantities and live variances are visible during counting; choice recorded in audit. |
| Validation | Start a count without location/scope/materials or without ticking the review checkbox. | Start count disabled or error shown; no session created. |
| Admin close (system admin) | On a stuck submitted count use **Admin close count**, enter a mandatory reason and confirm. | Remaining proposed adjustments are rejected with audit note; count moves to **Closed with rejections**; stock unchanged. |

#### 4.6.6 Test checks — cycle counts

| ID | Role | Steps | Expected result | Result |
|---|---|---|---|---|
| T-CC-01 | `inventory_user` | Create count: `CENTRAL-STORE`, scope `Selected materials`, `INV-001`, note, review ticked, Start count. | Sheet with 2 lines (New, Used/collected); blind mode hides expected; 0/2 counted; Submit disabled. | [ ] PASS [ ] FAIL |
| T-CC-02 | `inventory_user` | Count New line `21`, Used/collected line `0`; wait for saved state. | 2/2 counted; lines show Counted; Submit enabled. | [ ] PASS [ ] FAIL |
| T-CC-03 | `inventory_user` | Submit count and confirm dialog. | Awaiting approval; Expected 24, Counted 21, Variance -3; Proposed adjustment link; stock unchanged. | [ ] PASS [ ] FAIL |
| T-CC-04 | `master_data_admin` | Open the proposed variance adjustment and approve it. | Approved; on hand 24 → 21 pcs. | [ ] PASS [ ] FAIL |
| T-CC-05 | `master_data_admin` | Reopen the count session. | Closed; 1 approved, 0 rejected; timeline shows Closed; report shows Approved adjustment. | [ ] PASS [ ] FAIL |
| T-CC-06 | `inventory_user` | Create a second count with a variance, submit, have a different user reject the adjustment with reason `Wrong quantity counted`. | Count becomes Closed with rejections; stock unchanged. | [ ] PASS [ ] FAIL |
| T-CC-07 | `inventory_user` | Create a count and click Cancel count with a valid reason. | Cancelled; no adjustments; stock unchanged. | [ ] PASS [ ] FAIL |
| T-CC-08 | `inventory_user` | Use **Found 0** on a line and submit. | Line recorded as counted zero; if expected is 0 it is a match with no adjustment. | [ ] PASS [ ] FAIL |
| T-CC-09 | `system_admin` | Start a non-blind count (uncheck blind count). | Expected stock visible during counting; audit records non-blind mode. | [ ] PASS [ ] FAIL |

---

## 5. End-to-end acceptance scenario (clean baseline walkthrough)

This is the complete script used to capture the workflow screenshots in this manual. Run it from a freshly reset baseline (Section 1.4). After every step compare stock on hand and recent ledger rows with the expected values.

**Signed-in role sequence:** Inventory User Dev (`inventory_user`) for steps 1–6 and 9–11; Master Data Admin Dev (`master_data_admin`) for steps 7–8; Inventory User Dev again for step 12.

| Step | Action | Expected stock after step | Expected ledger / status |
|---|---|---|---|
| 0 | Confirm baseline | All materials 0 on hand; 0 ledger rows | 0 pending; 0 receipts; 0 transfers; 0 holds; 0 counts |
| 1 | Opening stock: `INV-001` `CENTRAL-STORE` qty `20` New, reason `Opening stock at go-live` | `INV-001` CENTRAL 20 | Opening Approved (1) |
| 2 | Opening stock: `INV-002` `CENTRAL-STORE` qty `8` New, same reason | `INV-002` CENTRAL 8 | Opening Approved (2) |
| 3 | Opening stock: `INV-SER-001` `CENTRAL-STORE` qty `1` New serial `SN-OPEN-001`, same reason | `INV-SER-001` CENTRAL 1 | Opening Approved (3) |
| 4 | Supplier receipt: `INV-001` `CENTRAL-STORE` qty `5`, supplier `MedSupply India`, GRN `GRN-2026-1001`, invoice `INV-2026-1001`, note | `INV-001` CENTRAL 25 | Receipt Approved (4) |
| 5 | Serialised receipt: `INV-SER-001` qty `2` serial `SN-DET-001` → blocked; change qty to `1`, GRN `GRN-2026-1002`, line `1` → save | `INV-SER-001` CENTRAL 2 | Rejected attempt creates no row; Receipt Approved (5) |
| 6 | Transfer dispatch: `INV-001` qty `3` New, `CENTRAL-STORE` → `VAN-01`, reason `Van restock for field visit week 01` | `INV-001` CENTRAL 22; VAN in transit 3 (on hand 0) | Transfer out Approved (6); transfer Dispatched |
| 7 | Receive the transfer as `inventory_user` (or later as any transfer role) | `INV-001` CENTRAL 22; VAN-01 on hand 3 | Transfer in Approved (7); transfer Received |
| 8 | Serialised transfer attempt: `INV-SER-001` qty 1 serial `SN-WRONG-999`, `CENTRAL-STORE` → `VAN-01`, confirm dispatch | No change (`INV-SER-001` CENTRAL 2) | Rejected `SERIAL_NOT_AT_SOURCE`; no transfer row |
| 9 | As `inventory_user`, submit adjustment increase `INV-001` `CENTRAL-STORE` qty `2`, reason `Physical count correction` | `INV-001` CENTRAL 22 (proposed +2) | Adjustment increase Proposed (8) |
| 10 | As `master_data_admin`, approve with note `Count sheet verified against physical stock.` | `INV-001` CENTRAL 24 | Adjustment increase Approved |
| 11 | As `inventory_user`, submit adjustment decrease `INV-001` `CENTRAL-STORE` qty `2`, reason `Damaged or lost stock`; as `master_data_admin`, reject with reason `Wrong quantity counted` | `INV-001` CENTRAL 24 | Adjustment decrease Proposed → Rejected (9) |
| 12 | As `inventory_user`, create hold `INV-001` `CENTRAL-STORE` qty `4`, note `Quotation Q-2026-1042` | On hand 24, Held 4, Available 20 | Hold active |
| 13 | Attempt hold qty `999` | Rejected; no change | Error banner **Not enough available stock for that hold...** |
| 14 | Release the hold with reason `No longer needed` | On hand 24, Held 0, Available 24 | Hold released |
| 15 | Create cycle count: `CENTRAL-STORE`, scope `Selected materials`, `INV-001`, note `Quarterly stock verification count`, blind, review ticked, Start count | Snapshot expected New 24, Used 0 | Count Counting; 2 lines |
| 16 | Count New `21`, Used/collected `0`; submit count | On hand 24; variance -3 proposed | Count Awaiting approval; Adjustment decrease Proposed (10) |
| 17 | As `master_data_admin`, approve the cycle-count variance adjustment | `INV-001` CENTRAL 21 | Count Closed (1 approved, 0 rejected) |
| 18 | Review Inventory dashboard, Stock on hand and Movement ledger | `INV-001` CENTRAL 21, VAN 3; `INV-002` CENTRAL 8; `INV-SER-001` CENTRAL 2 | 0 pending; 10 ledger movements (3 opening, 2 receipts, 2 transfer, 2 adjustment, 1 cycle-count adjustment) |

> **Expected final dashboard at step 18.** Summary: Pending approvals 0; Below minimum 1 (VAN-01 reorder shortfall 2 pcs for `INV-001` minimum 5); Out of stock 0; Below threshold only 1; In stock 3; No minimum set 0; Reorder total 2. `INV-001` at `CENTRAL-STORE` status **In stock** (Available 21 ≥ Min 5); `INV-001` at `VAN-01` status **Below minimum** (Available 3 < Min 5); `INV-002` at `CENTRAL-STORE` status **In stock** (Available 8 ≥ Min 3); `INV-SER-001` at `CENTRAL-STORE` status **In stock** (Available 2 ≥ Min 1).

![Figure 41 — Inventory dashboard after the full scenario: stock on hand rows, summary cards, and ten ledger movements.](inventory_screenshots/41-inventory-dashboard-with-stock.png)

### 5.1 Ledger and report verification

1. **Stock on hand filter:** In Inventory → Stock on hand choose Location `CENTRAL-STORE`, Status `All statuses`, Stock view `All stock`, click **Apply stock filters**. Confirm `INV-001` on hand 21, `INV-002` 8, `INV-SER-001` 2. Change Location to `VAN-01` and confirm `INV-001` on hand 3 and status **Below minimum**.
2. **Summary cards:** Click **Below minimum** and confirm the table shows only rows below their effective minimum (VAN-01 `INV-001`); click **In stock** and confirm the remaining three rows. Click **Clear** to reset.
3. **Movement ledger filter:** In **Movement ledger**, choose Movement **Opening stock** and click **Apply filters**. Confirm only the three opening rows appear (20 pcs `INV-001`, 8 bottles `INV-002`, 1 pc `INV-SER-001`), all **Approved**.

![Figure 42 — Movement ledger filtered to Opening stock, showing the three approved opening rows.](inventory_screenshots/42-ledger-filter-opening.png)

![Figure 43 — Stock transfers list after the dispatched-and-received transfer and rejected serial attempt.](inventory_screenshots/43-transfers-list.png)

![Figure 44 — Cycle counts list after the session is closed, showing status Closed and adjustment counts.](inventory_screenshots/44-cycle-counts-list.png)

4. **Other ledger filters:** Filter by **Supplier receipt** (2 approved rows), **Location** `VAN-01` (transfer in), and **Centre** or date range. Confirm filters persist in the URL; **Clear** resets them; an unmatched filter shows **No movements match these filters**.
5. **Movement detail drill-down:** Click any ledger row or a transfer **Out**/**In** link to open the movement detail; confirm type, quantity, status, actor, reason, supplier/GRN or count provenance, and History panel.
6. **Pending queue:** Confirm Pending material movements shows **No material movements waiting** after all approvals and rejections.
7. **Exports/reports:** Inventory roles with report access can verify stock and material usage from **Reports**; Inventory approval decisions are audited and should be reconciled against the movement ledger before sign-off.

---

## 6. Field-by-field data-entry reference

### 6.1 Record stock movement (opening and adjustments)

| Field | Control | Required | Rules / limit | Example | Notes |
|---|---|---|---|---|---|
| Material | Material search | Yes | Must be an active material | `INV-001` | Choose once; use Change material to switch |
| Movement kind | Radio | Yes | `Opening stock`, `Adjustment — increase`, `Adjustment — decrease` | `Adjustment — increase` | Opening stock is hidden/disabled for roles that cannot post it; opening allowed once per material + location |
| Location | Select | Yes | Must be active | `CENTRAL-STORE` | Defaults to material default location when allowed |
| Quantity | Text/decimal | Yes | Positive; max 1,000,000; ≤3 decimals | `20`, `2`, `2.5` | Serialised opening quantity must be 1 and needs a serial |
| Condition | Select | Yes | `New` or `Used / collected` | `New` | Default: New for opening/increase; Used for decrease |
| Part serial | Text | Serialised only | Non-blank; ≤120 chars | `SN-OPEN-001` | One serial per serialised opening unit |
| Reason | Textarea | Yes | 10–500 characters | `Opening stock at go-live` | Recorded in audit; presets available |
| Received cost price | Text | No | Amount with at most 2 decimals; only for authorised cost roles | `100.00` | Hidden from inventory users; blank snapshots standard cost |

### 6.2 Supplier receipt

| Field | Required | Rules / limit | Example |
|---|---|---|---|
| Material | Yes | Active material selected from search | `INV-001` |
| Stock location | Yes | Active location | `CENTRAL-STORE` |
| Part serial | Yes for serialised | Non-blank; ≤120 chars; unique among active stock; quantity must be 1 | `SN-DET-001` |
| Quantity received | Yes | Positive; ≤1,000,000; ≤3 decimals; **must equal 1 for serialised** | `5` / `1` |
| Supplier name | Yes | ≤120 characters | `MedSupply India` |
| GRN reference | Conditional | At least one of GRN or invoice; ≤80 chars | `GRN-2026-1001` |
| Invoice reference | Conditional | At least one of GRN or invoice; ≤80 chars | `INV-2026-1001` |
| Invoice date | No | Valid date; must not be invalid | `2026-12-30` |
| GRN line no. | No | ≤40 characters | `1` |
| Note | No | ≤500 characters | `Received against GRN-2026-1001.` |
| Received cost price | No | Cost role only; amount ≤2 decimals | `100.00` |

### 6.3 Stock transfer

| Field | Required | Rules / limit | Example |
|---|---|---|---|
| Source location | Yes | Active; not equal to destination | `CENTRAL-STORE` |
| Destination location | Yes | Active; not equal to source | `VAN-01` |
| Material line | Yes | At least one line; active material; duplicate material+condition blocked | `INV-001` |
| Quantity per line | Yes | Positive; ≤1,000,000; ≤3 decimals; cannot exceed source available after considering other lines | `3` |
| Condition per line | Yes | `New` or `Used / collected` | `New` |
| Part serials | Yes for serialised lines | One per unit, comma or space separated; serial count must equal quantity; serials must be available at source | `SN-OPEN-001` |
| Reason | Yes | 10–500 characters | `Van restock for field visit week 01` |
| Cancellation reason | Yes when cancelling | 10–500 characters | `Van did not depart; stock stays in store.` |

### 6.4 Stock hold

| Field | Required | Rules / limit | Example |
|---|---|---|---|
| Material | Yes | Active material | `INV-001` |
| Stock location | Yes | Active location | `CENTRAL-STORE` |
| Quantity | Yes | Positive; ≤1,000,000; cannot exceed Available; blocked on negative on-hand | `4` |
| Expiry | No | Valid future date/time; blank = 30 days | `2027-01-15T17:00` |
| Source type | No | ≤30 characters; default `manual` | `quotation` |
| Source note / id | No | ≤80 characters | `Quotation Q-2026-1042` |
| Release reason | No | ≤500 characters | `No longer needed` |

### 6.5 Cycle count

| Field | Required | Rules / limit | Example |
|---|---|---|---|
| Stock location | Yes | Active location; locked on recount | `CENTRAL-STORE` |
| Scope | Yes | `all`, `category`, `materials`; inactive materials excluded; 2 lines per material (New + Used/collected) | `materials` |
| Category | Yes when scope = category | Existing active material category | `Spare Parts` |
| Material selection | Yes when scope = materials | At least one active material | `INV-001` |
| Note | No | ≤1,000 characters | `Quarterly stock verification count` |
| Blind count | Forced for non-system-admin | Checked = hide expected/variance until submit | Checked |
| Review confirmation | Yes | Must be ticked before start | Ticked |
| Counted quantity | Per line | Non-negative; up to 3 decimal places | `21`, `0` |
| Found 0 / Skip line | Per line | Found 0 records counted zero; Skip excludes from submit | Found 0 |
| Submit | At least 1 counted line | Confirmation dialog required | Submit count |
| Cancel reason | Yes when cancelling | 10–500 characters | `Wrong location selected` |
| Admin close reason | Yes for `system_admin` | 10–500 characters | `Submitter is the only approver available` |

### 6.6 Movement decision (approval / rejection)

| Field | Required | Rules / limit | Example |
|---|---|---|---|
| Approval note | No | ≤500 characters; recorded in audit | `Count sheet verified against physical stock.` |
| Reason for rejection | Yes | 10–500 characters; preset chips available | `Wrong quantity counted` |
| Withdraw reason | Yes | 10–500 characters | `Duplicate entry` |
| Override negative stock | Conditional | Only for authorised non-submitter; requires override reason 10–500 chars and confirmation dialog | `Count verified; supplier delivery due today` |

---

## 7. Troubleshooting and common messages

| Symptom / message | Likely cause | Correct action |
|---|---|---|
| **Opening stock has already been posted for this material at this location. Use an adjustment or supplier receipt instead.** | Opening stock already exists for that material + location | Use an adjustment (second-person approval) or supplier receipt; do not reset unless repeating the entire test |
| Opening stock option disabled | Signed in as `master_data_admin` (or other non-opening role) | Sign in as `inventory_user` or `system_admin` |
| **Serialised parts must be received one per line with quantity 1.** | Serialised receipt entered with quantity ≠ 1 (client or backend 422 `VALIDATION_FAILED` on field `quantity`) | Receive one unit per receipt line with quantity exactly 1 and a unique serial |
| **A serial number is already in stock / SERIAL_ALREADY_RECEIVED** | Serial already exists among active stock | Use a new unique serial; for returns/transfers use the correct flow |
| **Serial <serial> of <code> is not available at <source>.** (`SERIAL_NOT_AT_SOURCE`) | Transfer serial does not exist at the source or was already moved/transferred | Scan/enter a serial that is currently available at the source; check source stock via **View stock at locations**. Do not bypass serial validation |
| `SERIAL_IN_TRANSIT` | Serial is already dispatched on another open transfer | Receive or cancel the original transfer before dispatching the serial again |
| `RECEIPT_DUPLICATE` | Same supplier + GRN + line combination already recorded | Open the existing receipt; if correction is needed use **Record correction as adjustment** |
| **Not enough available stock for that hold. Reduce the quantity or record opening stock.** | Hold quantity exceeds Available (on hand minus holds/outgoing pending/in-transit) | Reduce hold quantity or check Available; release other holds; record stock through a receipt or approved adjustment |
| **This material has negative on-hand stock at that location...** (`NEGATIVE_STOCK_HOLD_BLOCKED`) | Location has negative balance | Clear the negative balance with a receipt or approved adjustment before creating holds |
| **Choose a destination different from the source.** | Transfer source and destination are the same | Select a different active destination location |
| **Add at least one material line.** | Transfer dispatched with no lines | Add a material line |
| **Reason must be at least 10 characters.** / **Reason must be 500 characters or fewer.** | Movement or transfer reason outside 10–500 characters | Enter a descriptive reason within limits |
| **Duplicate material and condition; merge the lines.** | Two transfer lines repeat the same material and condition | Merge them into one line or use the opposite condition where applicable |
| **Reason for rejecting must be at least 10 characters.** | Reject clicked with empty/short reason | Enter 10–500 characters or use a preset chip |
| **Second-person approval required** | You submitted the movement | Sign in as a different inventory-role user to approve/reject; submitter may withdraw with reason |
| `NEGATIVE_STOCK_BLOCKED` | Approval would take on-hand below zero and no override was applied | Correct the quantity or reason; only an authorised non-submitter may override with audited reason and confirmation |
| **Not enough available stock at the source location...** / source insufficient | Transfer quantity exceeds source availability | Reduce quantity or record opening stock/receipt; check holds and pending movements |
| **This transfer is not in a dispatched state.** / `TRANSFER_NOT_DISPATCHED` | Trying to receive or cancel a transfer that is not dispatched | Refresh the detail page; received/cancelled transfers cannot be actioned again |
| **This hold is no longer active.** / `HOLD_NOT_ACTIVE` | Hold already released or expired | Refresh the Holds page |
| **Only a system administrator can turn off blind count.** | Non-admin attempted non-blind count | Keep blind count ticked or ask a system administrator to create the count |
| **The expiry must be in the future.** / **The expiry date is not valid.** | Hold expiry blank/invalid/past | Leave blank for 30 days or choose a future date/time |
| Count closed with rejections | All remaining variance adjustments rejected | Review rejection reasons in ledger/history; start a new count if stock needs recount |
| Stuck submitted count (submitter is only approver) | No other active inventory approver available | System admin uses **Admin close count** with reason; remaining proposals rejected, stock unchanged |
| Page shows **No access** or redirects to login | Role lacks Inventory permission or session expired | Use an inventory-role account from Section 1.2; sign in again |
| Dashboard or API unreachable | Local container not healthy | Run the reset script in Section 1.4; wait for containers to report `healthy`; verify `http://127.0.0.1:3000` and `http://127.0.0.1:18010` |

---

## 8. Test execution checklist and sign-off

Use this sheet as the summary record for an acceptance run. Mark each row PASS / FAIL / BLOCKED and record defect IDs and evidence file names.

| Section | Test IDs | Primary roles | Evidence screenshots | Result | Defect / notes |
|---|---|---|---|---|---|
| 1. Sign-in and roles | Access checks; role navigation | all roles | Figures 1, 2 | [ ] PASS [ ] FAIL | |
| 2. Master data — materials | Create/edit/locked pricing/serialised | `master_data_admin`, `inventory_user` | Figures 3, 4 | [ ] PASS [ ] FAIL | |
| 3. Master data — locations | Baseline locations; add location | inventory roles | Figure 5 | [ ] PASS [ ] FAIL | |
| 4. Opening stock | T-OS-01 to T-OS-08 | `inventory_user`, `master_data_admin` | Figures 12–14 | [ ] PASS [ ] FAIL | |
| 5. Supplier receipts | T-SR-01 to T-SR-09 | `inventory_user`, `master_data_admin` | Figures 6, 15–20 | [ ] PASS [ ] FAIL | |
| 6. Stock transfers | T-TR-01 to T-TR-10 | `inventory_user`, `master_data_admin` | Figures 7, 8, 21–25, 43 | [ ] PASS [ ] FAIL | |
| 7. Adjustments and approvals | T-ADJ-01 to T-ADJ-08 | `inventory_user`, `master_data_admin` | Figures 26–30 | [ ] PASS [ ] FAIL | |
| 8. Stock holds | T-HOLD-01 to T-HOLD-06 | inventory roles | Figures 9, 31–35 | [ ] PASS [ ] FAIL | |
| 9. Cycle counts | T-CC-01 to T-CC-09 | `inventory_user`, `master_data_admin`, `system_admin` | Figures 10, 11, 36–40, 44 | [ ] PASS [ ] FAIL | |
| 10. End-to-end balances and ledger | Section 5 steps 0–18; final dashboard | `inventory_user`, `master_data_admin` | Figures 41, 42 | [ ] PASS [ ] FAIL | |
| 11. Data-entry / validation / troubleshooting checks | Negative cases in each table | inventory roles | inline messages | [ ] PASS [ ] FAIL | |

### 8.1 Acceptance criteria

- Clean baseline restored and verified before the run: 7 users, 2 stock locations, 3 materials, **0** inventory transactions.
- All direct-post workflows (opening stock, supplier receipt, transfer dispatch/receive, hold create/release) post immediately and appear in the ledger with status **Approved**.
- All proposed workflows (adjustment increase/decrease, cycle-count variance) remain **Proposed** until a different inventory-role user approves them; rejection requires a 10–500 character reason; stock changes only after approval.
- Serialised receipt quantity must be exactly `1`; serials are non-blank, ≤120 characters and unique where required; wrong/unavailable transfer serials are rejected with `SERIAL_NOT_AT_SOURCE` and no stock or transfer change occurs.
- Final expected balances after Section 5: `INV-001` CENTRAL-STORE **21 pcs** (In stock), `INV-001` VAN-01 **3 pcs** (Below minimum; reorder shortfall 2), `INV-002` CENTRAL-STORE **8 bottles** (In stock), `INV-SER-001` CENTRAL-STORE **2 pcs** (In stock). Pending approvals **0**; ledger movements **10**; active holds **0**; transfers **1 received** (plus the rejected serial attempt not created); cycle counts **1 closed**, **0** pending adjustments.
- All screenshots/evidence captured without console/page errors; no unresolved defects, or defects recorded with ID and workaround.

### 8.2 Execution record

| Field | Value |
|---|---|
| Tester name | |
| Date and environment | Local stack `http://127.0.0.1:3000` / `http://127.0.0.1:18010` |
| Baseline verified (0 transactions)? | [ ] Yes [ ] No |
| Accounts verified (7)? | [ ] Yes [ ] No |
| Overall result | [ ] PASS [ ] FAIL [ ] BLOCKED |
| Defects raised (IDs) | |
| Notes / deviations | |
| Tester signature | |

> **After testing.** If you need to hand the environment over in a clean state, run the reset script from Section 1.4 again and verify via the database or API that `inventory_transactions` is empty. Do not leave screenshot or test transactions in a delivered baseline.

---

## Appendix A — Screenshot index

All images in this manual are stored in `Testing_doc_manual/inventory_screenshots/` and are embedded in the Word version. Screenshots 01–11 were captured from the clean baseline; 12–44 were captured during the end-to-end scenario in Section 5.

| Figure | File | What it shows |
|---|---|---|
| 1 | `01-login.png` | Sign-in page |
| 2 | `02-inventory-dashboard.png` | Fresh Inventory dashboard (pending, stock on hand, ledger) |
| 3 | `03-materials-list.png` | Baseline materials list |
| 4 | `04-new-material-form.png` | Add material form (inventory user view, pricing locked) |
| 5 | `05-stock-locations.png` | Baseline stock locations |
| 6 | `06-receipts-empty.png` | Supplier receipts baseline empty state |
| 7 | `07-transfers-empty.png` | Stock transfers baseline empty state |
| 8 | `08-new-transfer-form.png` | New stock transfer wizard initial state |
| 9 | `09-stock-holds.png` | Stock holds baseline empty state |
| 10 | `10-cycle-counts-list.png` | Cycle counts baseline empty list |
| 11 | `11-new-cycle-count-form.png` | New cycle count setup form initial state |
| 12 | `12-opening-stock-select-material.png` | Choose material for stock movement |
| 13 | `13-opening-stock-form-filled.png` | Opening stock form filled |
| 14 | `14-opening-stock-success.png` | Opening stock success detail |
| 15 | `15-receipt-form-filled.png` | Non-serialised receipt form filled |
| 16 | `16-receipt-success.png` | Receipt success detail |
| 17 | `17-serialised-receipt-qty-error.png` | Serialised receipt quantity 2 error |
| 18 | `18-serialised-receipt-form-filled.png` | Serialised receipt corrected to qty 1 |
| 19 | `19-serial-receipt-success.png` | Serialised receipt success detail |
| 20 | `20-receipts-list.png` | Recorded receipts list with rows |
| 21 | `21-transfer-wizard-filled.png` | Transfer wizard filled |
| 22 | `22-transfer-confirm-dialog.png` | Confirm transfer dispatch dialog |
| 23 | `23-transfer-dispatched.png` | Transfer dispatched detail |
| 24 | `24-transfer-received.png` | Transfer received detail |
| 25 | `25-transfer-serial-error.png` | Serialised transfer `SERIAL_NOT_AT_SOURCE` error |
| 26 | `26-adjustment-form-filled.png` | Adjustment increase form filled |
| 27 | `27-adjustment-submitted.png` | Adjustment submitted (submitter view) |
| 28 | `28-adjustment-approver-view.png` | Adjustment approver view |
| 29 | `29-adjustment-approved-detail.png` | Adjustment approved detail |
| 30 | `30-adjustment-rejected-detail.png` | Adjustment rejected detail |
| 31 | `31-hold-form-filled.png` | Hold create form filled |
| 32 | `32-hold-created.png` | Hold created banner and row |
| 33 | `33-hold-stock-reserved.png` | Stock on hand showing held/reserved quantity |
| 34 | `34-hold-error-insufficient.png` | Hold error for insufficient available stock |
| 35 | `35-hold-released.png` | Hold released |
| 36 | `36-cycle-count-setup-filled.png` | Cycle count setup filled |
| 37 | `37-cycle-count-blind-sheet.png` | Blind count sheet with counted lines |
| 38 | `38-cycle-count-submit-dialog.png` | Submit count dialog |
| 39 | `39-cycle-count-submitted.png` | Count awaiting approval with variance |
| 40 | `40-cycle-count-closed.png` | Count closed after approval |
| 41 | `41-inventory-dashboard-with-stock.png` | Inventory dashboard after full scenario |
| 42 | `42-ledger-filter-opening.png` | Movement ledger filtered to Opening stock |
| 43 | `43-transfers-list.png` | Stock transfers list after scenario |
| 44 | `44-cycle-counts-list.png` | Cycle counts list after scenario |

## Appendix B — Glossary

| Term | Meaning |
|---|---|
| GRN | Goods Receipt Note — supplier delivery reference; at least one of GRN or invoice is required on a receipt |
| Opening stock | First stock posted for a material at a location; one-time direct posting |
| Adjustment | Proposed increase or decrease requiring second-person approval before stock changes |
| Movement ledger | Chronological audit list of all stock movements (proposed, approved, rejected) |
| Available | On hand minus active holds, outgoing proposed/approved pending movements and in-transit stock; never below zero |
| Held | Active hold quantity reserving available stock without changing on hand |
| In transit | Dispatched transfer quantity not yet received or cancelled |
| Cycle count | Physical inventory count session; counted vs expected variances become proposed adjustments |
| Blind count | Count mode hiding expected quantities and variances until submit; mandatory except for system-admin non-blind counts |
| Second-person approval | Rule requiring a different inventory-role user to approve/reject a proposed stock change or negative override |
| Override | Audited exception allowing an authorised non-submitter approver to approve a negative projected stock movement with a reason and confirmation |
| `SERIAL_NOT_AT_SOURCE` | Validation error when a transfer serial is not currently available at the source location |
| `SERIAL_ALREADY_RECEIVED` | Duplicate/guard error when a serial is already held in active stock |
| `RECEIPT_DUPLICATE` | Duplicate-receipt guard for the same supplier/GRN/line combination |
| `HOLD_EXCEEDS_AVAILABLE` | Error when a hold quantity is greater than available stock |
| `NEGATIVE_STOCK_HOLD_BLOCKED` | Error blocking holds on a location with negative on-hand balance |
| `NEGATIVE_STOCK_BLOCKED` | Error blocking an approval that would take stock below zero unless overridden |
| `PROJECTION_HEALTH` | System-admin check/repair of balance projections (not visible to other roles) |

---

*End of manual — Anita Field Service Inventory User Manual (OE), version 1.0, 30 December 2026.*
