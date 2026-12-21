# Regression Runbook — Dashboard · Reports and Exports

| Item | Value |
|---|---|
| Runbook ID | `RB-DASH-REPORTS` |
| Platform | Dashboard web console (`http://127.0.0.1:3000`) |
| Module | Reports (`/reports`) — Visits and Materials tabs, filters, CSV/JSON exports |
| Application-code baseline | `9bb5b8e` (2026-12-20) |
| Traces to | FR reporting/exports, UAT-30 (partial), DB-22 |
| Related runbooks | `runbook-dashboard-access.md`, `runbook-dashboard-tickets.md` |

## 1. What you are testing

The **Reports** page shows scoped visit and material-usage rows for a selected period and exposes
CSV and JSON downloads for the same filters. Reports are **read-only** and have **no on-screen
totals**; the header shows the number of rows on the current page. Reports support cursor
pagination, with up to 500 rows per page; exports have a separate 10,000-row cap. Views and
exports are recorded in the audit log.

- **Visits** tab — one row per ticket/visit in scope.
- **Materials** tab — one row per material transaction in scope.
- Filters: From/To dates (based on ticket/transaction creation date), District + Status (Visits),
  Transaction type + Status (Materials).

## 2. Before you start

### Accounts

| Role | Account | Password | Reports access |
|---|---|---|---|
| `reporting_manager` | Reporting Manager Dev (`+919700000001`) | `ManagerDevPassw0rd!` | Yes |
| `master_data_admin` | Master Data Admin Dev (`+447700900003`) | `MasterDataDevPassw0rd!` | Yes |
| `inventory_user` | Inventory User Dev (`+447700900004`) | `InventoryDevPassw0rd!` | Yes |
| `system_admin` | Local Admin (`+919812345678`) | `LocalDevPassw0rd!` | Yes |
| `website_admin` | Website Admin Dev (`+447700900005`) | `WebsiteDevPassw0rd!` | **No access** |
| `field_visitor` | Field Visitor Dev (`+919876543210`) | `FieldDevPassw0rd!` | **No access** |

### Test data

Run `seed-demo --reset` (see `runbook-index.md` §2.1) before this runbook. Demo data provides
3 tickets (pending, in progress, completed) and 5 material movements, so both tabs have rows.
Use today's date as the report From/To range unless you intentionally test an empty range.

---

## 3. Test cases

### RT-DASH-RPT-01 — Reports page, tabs and default view (P0)

- **Role:** `reporting_manager` (Reporting Manager Dev)
- **Steps:**
  1. Sign in, click **Reports** in the sidebar.
  2. Confirm title **Reports**, subtitle
     **Visits and material usage for the selected period. Date basis is the ticket/transaction
     creation date.**, and row count meta `N rows`.
  3. Confirm tabs **Visits** (selected) and **Materials**.
  4. Confirm the **Filters** panel shows **From**, **To**, **District**, **Status** (visits mode),
     and **Apply filters**.
  5. Confirm buttons **Download CSV** and **JSON preview** appear under the filters.
  6. Confirm the visits table columns: **Ticket**, **Status**, **Centre**, **Engineer**,
     **Service**, **Equipment**, **Created**, **Verification**.
  7. Click the **Materials** tab.
  8. Confirm filters now show **From**, **To**, **Transaction**, **Status** (materials mode) and
     the table columns: **Ticket**, **Material**, **Type**, **Qty**, **Status**, **Centre**,
     **Engineer**, **Created**.
- **Expected result:** Both tabs load; the demo tickets appear on Visits and the demo movements
  appear on Materials; header row count matches the rows shown.
- **Evidence:** Screenshot of each tab.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-RPT-02 — Visits report filters and empty state (P0)

- **Role:** `reporting_manager` (Reporting Manager Dev)
- **Steps:**
  1. On the **Visits** tab, set **From** to today's date and **To** to today's date; click
     **Apply filters**.
  2. Confirm the seeded tickets/visits appear (if demo data was created in UTC or earlier, widen
     From to 7 days ago and apply).
  3. Choose **Status** `completed` and click **Apply filters**; confirm only completed visits show
     (for demo data: `TKT-DEMO-0003`).
  4. Type `Mumbai` in **District** and click **Apply filters**; confirm only visits at centres in
     that district show (or an empty result if none match).
  5. Set **From** to a far future date (for example `2030-01-01`) and **To** `2030-01-02`; apply.
  6. Confirm the empty message **No rows match these filters.** and `0 rows` in the header.
  7. Change the date range back to today and click **Apply filters**; confirm `All` is not an
     option in Status — choose the blank **Any status** option to see all statuses again.
- **Expected result:** Date, district and status filters apply correctly; the chosen filters stay
  selected after reload; no-match shows the empty message and zero rows; the URL contains the
  selected filter values (bookmarkable).
- **Evidence:** Filtered visits list; empty state.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-RPT-03 — Materials report filters (P0)

- **Role:** `inventory_user` (Inventory User Dev)
- **Steps:**
  1. Open **Reports** and click the **Materials** tab.
  2. Leave **From** / **To** blank and **Transaction** / **Status** on **Any type** /
     **Any status**; click **Apply filters**. Confirm seeded material movements show.
  3. Set **Transaction** to **Used** and **Status** to `approved`; apply.
     Confirm only approved **Used** rows show (`TKT-DEMO-0003` gel usage for demo data).
  4. Set **Status** to `proposed` and **Transaction** to **Any type**; apply.
     Confirm only proposed rows show (demo proposed `used` movement on `TKT-DEMO-0002`).
  5. Set **Status** to `rejected`; apply. Confirm the demo rejected damaged movement appears.
  6. Set **Transaction** to **Supplier receipt** and clear status; apply. Confirm any receipts you
     created (see stock operations runbook) appear; otherwise empty state.
  7. Set a future date range; apply and confirm **No rows match these filters.**
- **Expected result:** Transaction and status filters combine correctly; movement type labels read
  naturally (for example **Used**, **Damaged**, **Field return**, **Supplier receipt**); empty
  results show the expected message; row count updates.
- **Evidence:** Filtered materials list; one empty state.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-RPT-04 — CSV export downloads filtered rows (P0)

- **Role:** `reporting_manager` (Reporting Manager Dev) or `inventory_user`
- **Precondition:** On **Reports**, apply a filter that returns at least one row (for example
  Visits with a wide date range, or Materials with status `approved`).
- **Steps:**
  1. With the filtered results visible, click **Download CSV**.
  2. Confirm a CSV file downloads in the browser.
  3. Open the CSV: confirm it contains a header row and one row per visible report row (same ticket
     codes/materials), respecting the filters currently applied in the page.
  4. Switch to the **Materials** tab, apply a filter (for example **Transaction** `used`), click
     **Download CSV**, and confirm the downloaded file contains only those material rows.
  5. Resize the browser window to a narrow width (mobile-like) and confirm the buttons and filters
     remain usable (no page horizontal breakage).
- **Expected result:** CSV downloads succeed for both tabs and reflect the active filters; no
  private/customer data beyond the allowed report fields appears; browser download errors are
  not present.
- **Evidence:** Downloaded CSV files (and a screenshot of the filter state used).
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-RPT-05 — JSON preview link (P1)

- **Role:** `reporting_manager` (Reporting Manager Dev)
- **Steps:**
  1. On **Reports**, apply a filter with rows (for example Visits, last 7 days).
  2. Right-click **JSON preview** (or click it) and open in a new tab.
  3. Confirm the response is valid JSON (browser shows JSON text or downloads a `.json` file)
     containing rows that match the current filters. Do not expect a large export to equal only
     the currently displayed page: exports can include later report pages up to their own cap.
  4. Return to Reports and confirm the tab and filters are unchanged.
- **Expected result:** JSON export opens/downloads with valid JSON for the same filtered dataset;
  no error page or login redirect.
- **Evidence:** Screenshot of the JSON response opened in the browser.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-RPT-06 — Reports access by role (P0)

- **Role:** see steps
- **Steps:**
  1. Sign in as `master_data_admin` and open **Reports**; confirm it loads.
  2. Sign in as `system_admin` and open **Reports**; confirm it loads.
  3. Sign in as `inventory_user` and open **Reports**; confirm it loads.
  4. Sign in as `website_admin` and open `/reports` directly; expect **No access**.
  5. Sign in as `field_visitor` and open `/reports` directly; expect **No access**.
- **Expected result:** The four report-view roles (`reporting_manager`, `master_data_admin`,
  `system_admin`, `inventory_user`) can open Reports; `website_admin` and `field_visitor` get the
  **No access** page. The **Reports** sidebar link appears only for allowed roles.
- **Evidence:** Screenshot of one denial; sidebar for an allowed role.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-RPT-07 — Scope per role (P1, informational)

- **Role:** `reporting_manager` vs `inventory_user` vs `system_admin`
- **Precondition:** Demo data seeded; a ticket in the field visitor's team (optional).
- **Steps:**
  1. As Reporting Manager Dev, open **Reports → Visits** with a wide date range; note which
     tickets appear (`TKT-DEMO-*` are owned by Local Admin; a manager sees tickets in their
     assigned/team scope).
  2. As Inventory User Dev, open **Reports → Materials** with a wide date range; confirm material
     rows are listed (inventory users see material movement scope).
  3. As Local Admin (system_admin), open **Reports → Visits** and **Materials**; confirm all demo
     rows appear.
- **Expected result:** Rows are scoped by the signed-in role/relationship. If a role sees a
  narrower or wider set than its scope rule predicts, record the ticket codes and role in a
  defect (scope leak or missing rows).
- **Evidence:** Row lists (ticket/material codes) per role.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED [ ] NOTED — Defect ID: ________

---

## 4. Known limitations / do not report

- Reports show **no on-screen totals or subtotals** and have **no PDF or Excel** export — CSV and
  JSON only.
- There are no ticket/quotation/PO/service-report/engineer reports in this baseline; only
  **Visits** and **Materials** tabs exist.
- Reports return at most 500 rows per page and use a **Next page** cursor link; exports can include
   more than the current page and cap separately at 10,000 rows. Do not treat the page row count as
   the total matching records.
- Date basis is the ticket/transaction **creation** date, not completion/decision date.
- Date filters are submitted as calendar dates; the backend treats them as UTC boundaries.
- **JSON preview** is a plain link; depending on browser settings JSON may display inline or
  download.
- There is no scheduled/emailed report delivery.

## 5. Sign-off

| Tester | Date | Build/commit | Passed | Failed | Blocked | Notes |
|---|---|---|---|---|---|---|
| | | | | | | |
