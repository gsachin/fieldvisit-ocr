# Regression Runbook — Dashboard · Commercial Register, Approval Inbox and Finance Export

| Item | Value |
|---|---|
| Runbook ID | `RB-DASH-COMMERCIAL` |
| Platform | Dashboard web console (`http://127.0.0.1:3000`) |
| Module | Commercial register (`/commercial`), approval inbox (`/commercial/approvals`), finance export and outbox (`/commercial/finance-export`) |
| Application-code baseline | `9bb5b8e` (2026-12-20) |
| Traces to | MOD-04 commercial (US-005–US-010), MOD-07 Phase 0 finance handoff, UAT-23/24/30 |
| Related runbooks | `runbook-android-commercial.md`, `runbook-dashboard-tickets.md` |

## 1. What you are testing

The dashboard commercial module is **review and handoff only**:

- **Commercial register** — read-only list of quotations with their PDF status, value and
  purchase-order conversion state, filtered by quotation status / PO status, with pagination.
- **Approval inbox** — quotation/PO approval steps waiting on the signed-in approver, in chain
  order. Approve or reject a step.
- **Finance export** — read-only manual handoff of commercial facts (quotations, approved POs,
  parts releases) as CSV/JSON with date window; plus the commercial outbox counts. No invoice or
  payment data is created.

Quotation/PO creation, editing, PDF issue, customer acceptance and PO capture/release happen in
the **Android app** (`runbook-android-commercial.md`). Use Android to create data for the register
and approval cases.

## 2. Before you start

### Accounts

| Role | Account | Password | Can open |
|---|---|---|---|
| `reporting_manager` | Reporting Manager Dev (`+919700000001`) | `ManagerDevPassw0rd!` | Register, approval inbox, finance export, ticket links |
| `system_admin` | Local Admin (`+919812345678`) | `LocalDevPassw0rd!` | All of the above |
| `master_data_admin` | Master Data Admin Dev (`+447700900003`) | `MasterDataDevPassw0rd!` | Register, approval inbox, finance export (ticket detail link gives No access) |
| `inventory_user` | Inventory User Dev (`+447700900004`) | `InventoryDevPassw0rd!` | **No access** |
| `website_admin` | Website Admin Dev (`+447700900005`) | `WebsiteDevPassw0rd!` | **No access** |
| `field_visitor` | Field Visitor Dev (`+919876543210`) | `FieldDevPassw0rd!` | **No access** |

### Test data

- Run `seed-demo --reset` (see `runbook-index.md` §2.1). Demo data has no quotations.
- For register/approval data, create at least one quotation (and optionally a customer PO) from
  Android on an approved/in-progress ticket — see `runbook-android-commercial.md`.
- Approval inbox items appear only if a quotation/PO approval chain reaches your role. If your
  test environment has no approval rules configured, RT-DASH-COM-03 can be `BLOCKED`; ask the
  test lead. Never create approval rules through SQL.

### Company GST state and quotation tax (G1 / AND-05)

- **Where to set it:** `system_admin` sets the single-row company tax profile under
  **Administration → Configuration → Company tax profile** (legal name, GSTIN, required GST state,
  address). See `runbook-dashboard-admin.md` RT-DASH-ADM-03.
- **Environment fallback:** when no profile row is saved, the backend uses
  `COMPANY_STATE_CODE`; if that is empty, it derives the state from the first two digits of
  `COMPANY_GSTIN`. Precedence is: saved profile → `COMPANY_STATE_CODE` → `COMPANY_GSTIN` →
  error. In `deploy/local/docker-compose.dev.yml` both variables pass through with empty
  defaults; never commit real values. Helm exposes the same two variables through the backend
  ConfigMap.
- **Error:** when neither the profile nor the environment provides a seller state, issuing a
  quotation fails with **The office has not set the company GST state. Ask your administrator.**
  A draft created without a seller state keeps taxable-only totals and its detail page shows
  **GST not calculated — the company GST state has not been set yet.**
- **How to clear it:** a system admin saves a valid company tax profile (state required; GSTIN
  optional, but if present its first two digits must match the state). Saving the profile
  recalculates existing **draft** quotations immediately: same-state drafts show CGST and SGST,
  other-state drafts show IGST. Issued and accepted quotations keep their stored totals. If a
  profile row exists, the environment values are ignored until the row is removed (no delete
  endpoint; an operator must remove it with a backup first).
- **Migration rollback:** migration `0048_company_tax_profile.py` revises `0047`. On a disposable
  or backed-up target, `alembic downgrade 0047` drops `company_tax_profile` (profile data is
  lost); `alembic upgrade head` re-creates the empty table. Draft quotations keep their stored
  totals until recalculated.

---

## 3. Test cases

### RT-DASH-COM-01 — Commercial register loads with filters and links (P1)

- **Role:** `reporting_manager` (Reporting Manager Dev)
- **Steps:**
  1. Sign in and click **Commercial** in the sidebar.
  2. Confirm title **Commercial register**, subtitle
     **Quotations, customer POs and conversion across your scope.**, and links
     **Finance export →** and **Approval inbox →**.
  3. Confirm quotation filters: **All quotes**, **draft**, **issued**, **accepted**, **rejected**,
     **expired**; and PO filters: **Any PO**, **PO draft**, **PO approved**, **PO rejected**.
  4. Click each filter in turn and confirm the selection highlights and the list updates.
     If there are no quotations, confirm the empty state **No quotations match**.
  5. If a quotation exists (created from Android), confirm its row shows quotation number (or
     **Draft**), `PDF <status>`, centre + ticket + age, value `₹…` with `incl. tax ₹…`, PO number
     (or `—`), PO status/mismatch, and a status pill.
  6. With filters set to **All quotes** + **Any PO**, click a quotation row with a ticket code.
- **Expected result:** Filters change results and keep their selection; the list and empty state
  render correctly; clicking a row opens the linked ticket detail (`/tickets/<id>`) for the
  reporting manager (a ticket approver role). If a **Next page →** link is shown, clicking it loads
  the next page with the same filters.
- **Evidence:** Register page; one filtered state.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-COM-02 — Register reflects quotation and PO state from Android (P1)

- **Role:** `reporting_manager` (Reporting Manager Dev)
- **Precondition:** Complete the Android commercial flow for a ticket (create draft quotation →
  issue → optional accept → capture PO). Record the quotation number and PO number.
- **Steps:**
  1. Open **Commercial**.
  2. Find the quotation; confirm status matches Android (issued/accepted), PDF status text, total
     and tax match the quotation screen.
  3. If a PO was captured, confirm the PO number and status (`draft` or `approved`) show on the
     row; if the PO differs from the quotation, confirm a `Δ ₹…` mismatch amount shows.
  4. Click **PO draft** / **PO approved** filters and confirm the row appears only in the matching
     filter; click **Any PO** to reset.
  5. Click the quotation row: confirm the linked ticket detail opens (for reporting_manager).
- **Expected result:** Register values match the Android documents; PO status and mismatch display
  correctly; filters isolate by PO state.
- **Evidence:** Register row with PO; filtered list.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-COM-03 — Approval inbox: approve a step (P0, conditional)

- **Role:** an approver whose role has a pending step (for example `reporting_manager` or
  `system_admin`)
- **Precondition:** A quotation or PO has a pending approval step assigned to your role (created
  via Android/approval rules by the test lead). If **Nothing waiting on you** is shown and no
  step exists, mark this case `BLOCKED` and tell the test lead.
- **Steps:**
  1. From **Commercial** click **Approval inbox →** (or open `/commercial/approvals`).
  2. Confirm title **Approval inbox** and subtitle
     **Quotation and purchase-order steps waiting on you, in chain order.**
  3. Confirm each card shows document title (PO number, quotation number, or
     **Quotation (number assigned on approval)**), **Value** (with mismatch `Δ ₹…` for a PO if
     any), **Step** number · approver role (and delegated-by if any), **Centre / ticket** link and
     **Document** type/status.
  4. On a pending step, enter an optional reason in **Reason (required to reject)** (for example
     `Checked margin and GST.`) and click **Approve step**.
  5. Confirm you return to the inbox with green banner **Step approved.**
  6. Confirm that step is gone from your inbox; if the chain had another later step, it should now
     become available to that step's approver (check with the test lead).
  7. Open the related quotation/PO in Android and confirm the approval status advanced.
- **Expected result:** Approving succeeds, shows the banner, removes the step from the actionable
  inbox and advances the approval chain; the document state updates.
- **Evidence:** Inbox card; approved banner; related document status.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-COM-04 — Approval inbox: reject requires a reason (P0, conditional)

- **Role:** an approver with a pending step (same precondition as RT-DASH-COM-03)
- **Steps:**
  1. On a pending inbox step, leave **Reason (required to reject)** empty and click **Reject step**.
  2. Confirm a red banner appears:
     **Add a reason for rejecting this step.**
  3. Enter a reason longer than 500 characters and click **Reject step**.
     Confirm the red banner **Keep the reason under 500 characters.**
  4. Enter a valid reason (for example `Amount differs from the agreed quotation.`) and click
     **Reject step**.
  5. Confirm you return to the inbox with green banner
     **Step rejected — the document returns to draft.**
  6. Confirm the rejected step is no longer actionable; the related quotation/PO returns to draft
     (check in Android or the register).
- **Expected result:** Rejection without a reason or with an over-long reason is blocked; a valid
  rejection returns the document to draft and removes the inbox step.
- **Evidence:** Empty-reason error; rejected banner.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-COM-05 — Approval inbox empty state (P1)

- **Role:** `master_data_admin` (Master Data Admin Dev) — or any approver with no pending steps
- **Steps:**
  1. Open `/commercial/approvals`.
  2. If items are present, ask the test lead for an account with no pending steps; do not decide
     them just to clear the inbox.
  3. Confirm the empty state shows **Nothing waiting on you** and the explanation that steps
     appear when a colleague submits a quotation or PO whose chain reaches your role.
- **Expected result:** Empty inbox renders clearly with a link back to the **Commercial register**.
- **Evidence:** Empty inbox screenshot.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-COM-06 — Finance export window validation and summary preview (P0)

- **Role:** `reporting_manager` (Reporting Manager Dev)
- **Steps:**
  1. From **Commercial** click **Finance export →** (`/commercial/finance-export`). Confirm title
     **Finance export** and the note that amounts stay in paise as recorded and no invoice data is
     created here.
  2. In **Handoff window**, set **From (inclusive)** to today's date and **To (inclusive)** to
     yesterday's date; click **Show counts**.
  3. Confirm a red banner **From must be on or before To.** and no summary panel appears.
  4. Set **From** to yesterday's date and **To** to today's date; click **Show counts**.
  5. Confirm the **Export summary** panel appears with:
     - **Quotations (issued/accepted)** count and total incl. tax
     - **Approved purchase orders** count and value
     - **Parts releases** count (incl. reversals)
     - **Window** date range; **Generated** timestamp in the panel aside.
  6. Clear both dates and click **Show counts** again (exports all dates).
- **Expected result:** Invalid window is rejected with the exact message; valid window previews
  counts and totals; blank window previews all dates; summary matches the commercial records you
  created.
- **Evidence:** Validation banner; summary panel.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-COM-07 — Finance export downloads (CSV and JSON) (P0)

- **Role:** `reporting_manager` (Reporting Manager Dev)
- **Precondition:** Same page as RT-DASH-COM-06.
- **Steps:**
  1. Set a valid **From** / **To** window (or leave both blank).
  2. Click **Download CSV**. Confirm the browser downloads a CSV file (check the downloads list).
  3. Open the CSV in a text editor/spreadsheet: confirm a `record_type` column exists with values
     such as `quotation`, `purchase_order`, `parts_release`, and stable Anita IDs are present.
  4. Click **Download JSON**. Confirm the JSON file downloads and opens as a valid JSON document
     with the same window/counts.
  5. Repeat the CSV download with one row of data in the window (after creating a quotation) and
     confirm it contains that record.
- **Expected result:** Both formats download without an error page; CSV has the documented
  `record_type` column; JSON is valid; counts match the preview; amounts stay in paise as stated.
- **Evidence:** Downloaded file names; screenshot of CSV header/record_type.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-COM-08 — Commercial outbox panel is read-only (P2)

- **Role:** `reporting_manager` (Reporting Manager Dev)
- **Steps:**
  1. On `/commercial/finance-export`, scroll to **Commercial outbox**.
  2. Note the panel aside: **Publication enabled** or **Publication gated off (D-03)**.
  3. Confirm either **No commercial events recorded yet.** is shown, or the panel shows
     **Pending**, **Published**, **Oldest pending** and a table with columns
     **Event type**, **Pending**, **Published**, **Failed**, **Oldest pending**.
  4. Confirm there is no button to publish, retry, edit or delete events on this page.
  5. Click **← Commercial register** at the bottom; confirm it returns to `/commercial`.
- **Expected result:** Outbox counts render read-only; no publish action exists; back link works.
- **Evidence:** Outbox panel screenshot.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-COM-09 — Role gates for commercial pages (P0)

- **Role:** see steps
- **Steps:**
  1. Sign in as `inventory_user` and open `/commercial`, `/commercial/approvals`, and
     `/commercial/finance-export`.
  2. Sign in as `website_admin` and open `/commercial`.
  3. Sign in as `field_visitor` and open `/commercial/finance-export`.
  4. Sign in as `master_data_admin` and open `/commercial` (expect register loads).
  5. As `master_data_admin`, open `/commercial/approvals` and `/commercial/finance-export`.
- **Expected result:** Steps 1–3 show **No access** for each URL. Steps 4–5 load for
  master_data_admin (inbox/register/finance export are allowed by role; note §4 about ticket
  links).
- **Evidence:** One denial per role; master_data_admin register.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-COM-10 — Quotation detail: “GST not calculated” notice, profile recalculation and issue (P0)

- **Role:** `system_admin` (Local Admin) for configuration; any role allowed on the commercial
  register for viewing the quotation.
- **Precondition:** A fresh local/dev environment with no saved `company_tax_profile` row and
  empty `COMPANY_STATE_CODE` / `COMPANY_GSTIN`. Create at least one draft quotation without a
  seller state (for example from Android on an approved/in-progress ticket) and note its ID.
  Use synthetic GSTIN/state values only.
- **Steps:**
  1. Open `/commercial/quotations/<id>` (from the commercial register row). Confirm status
     **Draft** and the notice **GST not calculated — the company GST state has not been set yet.**
  2. In **Quotation actions** click **Issue quotation**. Confirm a red error banner with
     **The office has not set the company GST state. Ask your administrator.** and the quotation
     stays **Draft**.
  3. Sign in as `system_admin`, open **Administration → Configuration → Company tax profile**,
     enter a synthetic profile with a GST state matching the customer's state (intra-state) and
     click **Save tax profile**. Confirm **Company tax profile saved.**
  4. Reload the quotation detail. Confirm the notice is gone, CGST and SGST are shown with the
     correct tax on the taxable value, and **Total (INR)** includes the tax.
  5. Repeat with a second draft whose place of supply is a different state (inter-state): confirm
     the notice is gone and IGST is shown (CGST/SGST are `₹0.00`).
  6. Click **Issue quotation** on the intra-state draft. Confirm you return to
     `/commercial/quotations/<id>?done=issued` with green banner
     **Quotation issued and number assigned.**, status pill **Issued** and a quotation number.
  7. Reload both drafts via `GET /v1/quotations/<id>` (or the register): confirm `status` is
     `draft`/`issued` as expected and stored tax fields are unchanged for already-issued rows.
- **Expected result:** Drafts without a seller state show “GST not calculated” and cannot be
  issued; saving a valid profile recalculates draft totals (CGST+SGST or IGST); web issue then
  succeeds and assigns a number. Non-admin users cannot save the profile (see
  `runbook-dashboard-admin.md` RT-DASH-ADM-03).
- **Evidence:** Notice before/after; inline issue error; recalculated totals; issued header.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

---

## 4. Known limitations / do not report

- There is **no dashboard UI** to create/edit quotations or POs, generate/send quote PDFs, record
  acceptance, capture parts releases or manage approval rules/delegations. Those live in the
  Android app or backend APIs. The quotation detail page
  (`/commercial/quotations/<id>`, linked from the register) is read/action-only: it shows totals,
  the “GST not calculated” notice when applicable, and the **Issue quotation** action.
- Quotation tax uses the resolved seller GST state (company tax profile first, then environment
  fallback, see §2). Changing the profile does not alter issued/accepted quotations.
- `master_data_admin` is allowed on the commercial register/finance export, but commercial
  register rows link to `/tickets/<id>`, which is restricted to `reporting_manager` and
  `system_admin`. If master_data_admin clicks a row they will see **No access** — record `NOTED`,
  do not file as a new regression defect unless the test lead says otherwise.
- Finance export is read-only facts for manual finance entry; there is no finance role, invoice,
  payment or ERP connector in this baseline.
- The outbox publish state is controlled by deployment configuration (D-03); do not expect events
  to change from this page.
- CSV/JSON exports are capped at 10,000 rows (backend); date window defaults to all dates when
  blank.

## 5. Sign-off

| Tester | Date | Build/commit | Passed | Failed | Blocked | Notes |
|---|---|---|---|---|---|---|
| | | | | | | |
