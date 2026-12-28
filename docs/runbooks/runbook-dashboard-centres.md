# Regression Runbook — Dashboard · Centre Approvals and Centre Master

| Item | Value |
|---|---|
| Runbook ID | `RB-DASH-CENTRES` |
| Platform | Dashboard web console (`http://127.0.0.1:3000`) |
| Module | Centre approvals queue (`/queue`), request review and decision, submission evidence, approved centres (`/centres`) |
| Application-code baseline | `9bb5b8e` (2026-12-20) |
| Traces to | DB-01–DB-05 centre review, FR-010–FR-020, UAT-01…07 |
| Related runbooks | `runbook-dashboard-access.md`, `runbook-android-centre-capture.md` |

## 1. What you are testing

Field engineers propose new centres or centre updates from Android. Those requests arrive in the
dashboard **Approvals** queue. A reviewer checks the proposed values, submission evidence and
possible duplicate centres, then **approves**, **returns for correction** (a note is mandatory),
or **rejects** the request. Approving a new-centre request creates the centre in the approved
centre master at version 1; approving an update request changes the centre and increments its
version. Approved centres are searchable under **Centres**.

## 2. Before you start

### Accounts

| Role | Account | Password | Can use |
|---|---|---|---|
| `reporting_manager` | Reporting Manager Dev (`+919700000001`) | `ManagerDevPassw0rd!` | Queue, decisions, centres |
| `master_data_admin` | Master Data Admin Dev (`+447700900003`) | `MasterDataDevPassw0rd!` | Queue, decisions, centres |
| `system_admin` | Local Admin (`+919812345678`) | `LocalDevPassw0rd!` | Queue, decisions, centres |
| `inventory_user` | Inventory User Dev (`+447700900004`) | `InventoryDevPassw0rd!` | Centres only (queue denied) |
| `website_admin` | Website Admin Dev (`+447700900005`) | `WebsiteDevPassw0rd!` | Centres only (queue denied) |
| `field_visitor` | Field Visitor Dev (`+919876543210`) | `FieldDevPassw0rd!` | Neither (No access) |

### Test data reset (do this before each full run)

Ask the test lead to run:

```bash
cd deploy/local
docker compose --env-file .env -f docker-compose.dev.yml exec backend python -m app.cli seed-demo --reset
```

This recreates the two pending demo requests:

1. **Lakeview Polyclinic** — type **New centre**, district Mumbai Suburban, requested by Local Admin.
2. **Sunrise Multispeciality Clinic** — type **Update**, requested change: working hours
   `8:00-20:00` (current `9:00-18:00`).

Because approving/rejecting changes request state, reset the demo data before repeating the cases,
or use one request per case.

---

## 3. Test cases

### RT-DASH-CEN-01 — Queue list, status filters and navigation (P0)

- **Role:** `reporting_manager` (Reporting Manager Dev)
- **Steps:**
  1. Sign in. You land on **Centre approvals** (or click **Approvals** in the sidebar).
  2. Confirm the page title is **Centre approvals** and the subtitle reads
     **Proposed centres and updates waiting for a decision.**
  3. Confirm the status filter links read **Pending**, **Approved**, **Returned**, **Rejected**
     and **Pending** is highlighted.
  4. Confirm the two demo requests are listed with columns **Type**, **Centre**,
     **Requested by**, **Age**, **Status**.
     - `New centre` / Lakeview Polyclinic / Mumbai Suburban / Local Admin / Pending
     - `Update` / Sunrise Multispeciality Clinic / Mumbai Suburban / Local Admin / Pending
  5. Click **Approved**, then **Returned**, then **Rejected** and note the list (may be empty).
  6. Click **Pending** to return.
- **Expected result:**
  - Header shows the number of requests in the selected status.
  - Each row shows the correct type badge, centre name/district, requester, relative age and status pill.
  - Empty status shows **No requests in this queue** with a short explanation.
  - Clicking a row opens that request's detail page.
- **Evidence:** Screenshot of the pending queue; screenshot of one empty filter.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-CEN-02 — Review a new-centre request in detail (P0)

- **Role:** `master_data_admin` (Master Data Admin Dev)
- **Precondition:** Demo data reset; signed in.
- **Steps:**
  1. Open **Approvals** → click the **Lakeview Polyclinic** row.
  2. Check the top of the page: breadcrumb **Centre approvals / New centre**, title
     **Lakeview Polyclinic**, status pill **Pending**.
  3. In the **Proposed record** panel, check the table columns are **Field** and **Value** and
     confirm values include:
     - Centre name `Lakeview Polyclinic`, Owner `Dr. N. Shah`, Contact person `Reception`,
       Phones `+919812345678`, Services `amc, preventive`, Working hours `9:00-18:00`
     - Address line 1 `12 Lake Road`, Locality `Andheri East`, District `Mumbai Suburban`,
       State `Maharashtra`, PIN `400069`
     - Latitude / Longitude `19.1136 / 72.8697` (as recorded)
  4. In the **Evidence** panel, confirm either evidence thumbnails or **No evidence uploaded.**
     If a **Centre photo** thumbnail is present, click it: it must open `/api/attachments/<id>` in a new tab.
  5. If **OCR text** is present, click the **OCR text** summary to expand/collapse it.
  6. In **Possible duplicates**, confirm matches (with a percentage score bar) or the text
     **No close matches in the approved master. This looks like a new centre.**
  7. In the **Request** panel confirm **Requester**, **Received**, **Reason**
     (`New centre captured during a demo field visit.`) and **Request ID**.
  8. In the **Decision** panel confirm you see **Reviewer note**, **Approve**,
     **Return for correction** and **Reject**.
  9. If a **Submission** panel is shown, click **Open full submission** (tested in RT-DASH-CEN-08).
- **Expected result:** All panels load without a red error or yellow "sections could not be
  loaded" warning; values match the request; duplicate candidates (if any) link to `/centres/<id>`.
- **Evidence:** Screenshot of the full request page (scroll if needed).
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-CEN-03 — Approve a new-centre request and see the centre created (P0)

- **Role:** `master_data_admin` (Master Data Admin Dev)
- **Precondition:** Demo data reset; Lakeview Polyclinic request is Pending.
- **Steps:**
  1. Open **Approvals** → **Lakeview Polyclinic**.
  2. In **Decision → Reviewer note**, type `Checked signboard photo and address; approved.`
  3. Click **Approve**.
  4. Confirm you return to **Centre approvals** with a green banner **Request approved.**
  5. Click the **Approved** filter link and confirm the Lakeview request is listed as **Approved**.
  6. Open the **Lakeview Polyclinic** row again. Confirm the **Decision** panel now shows the
     status pill, your note, **Reviewer** (your name), **Decided** timestamp and a link
     **Open centre record**.
  7. Click **Open centre record**.
  8. Confirm the centre page title is **Lakeview Polyclinic**, status **active**, version **v1**,
     with the Address, Services, Contact and Record panels populated.
  9. Click **Centres** in the sidebar, search `Lakeview` and click **Search**. Confirm the centre
     appears in the list; click it to reopen the record.
- **Expected result:** Approval succeeds once; the request moves to Approved; a new centre exists
  in the master at version 1 with the proposed values; the decision note and reviewer are recorded.
- **Evidence:** Banner screenshot; approved request detail screenshot; centre detail screenshot.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-CEN-04 — Return for correction requires a reviewer note (P0)

- **Role:** `reporting_manager` (Reporting Manager Dev)
- **Precondition:** Demo data reset; use the **Update** request for Sunrise Multispeciality Clinic.
- **Steps:**
  1. Open **Approvals** → **Sunrise Multispeciality Clinic**.
  2. Leave **Reviewer note** empty and click **Return for correction**.
  3. Confirm a red banner appears on the request page:
     **Add a note explaining what needs correction.**
  4. Confirm the request is still **Pending** and the decision form is still shown.
  5. In **Reviewer note**, type `Please confirm the new closing time with the centre owner.`
  6. Click **Return for correction**.
  7. Confirm you return to the queue with green banner **Request returned.**
  8. Open the **Returned** filter; the request is listed with status **Returned**.
  9. Open it again; the **Decision** panel shows the status, your note, reviewer and decided time;
     there are no Approve/Return/Reject buttons.
  10. Open **Sunrise Multispeciality Clinic** under **Centres** and confirm its details were **not**
      changed by the return (working hours remain as before).
- **Expected result:** An empty note blocks the return with the exact error; a non-empty note
  returns the request; no centre data changes; the request cannot be decided twice from the UI.
- **Evidence:** Error banner screenshot; returned request detail screenshot.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-CEN-05 — Reject a request without creating or changing a centre (P1)

- **Role:** `system_admin` (Local Admin)
- **Precondition:** Demo data reset; use the **Lakeview Polyclinic** request.
- **Steps:**
  1. Open **Approvals** → **Lakeview Polyclinic**.
  2. Optionally type a reviewer note `Duplicate of an existing clinic.`
  3. Click **Reject**.
  4. Confirm green banner **Request rejected.** on the queue.
  5. Open **Rejected** filter and confirm the request is listed.
  6. Open **Centres**, search `Lakeview`, click **Search**: expect **No centres match that search**.
  7. Re-open the rejected request; confirm the decision panel is read-only summary and shows the
     rejection note (or **No reviewer note was recorded.**).
- **Expected result:** Rejection does not require a note; the request moves to Rejected; no centre
  is created; the rejected request cannot be decided again.
- **Evidence:** Queue banner; Centres search empty state.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-CEN-06 — Approve an update request increments the centre version (P0)

- **Role:** `master_data_admin` (Master Data Admin Dev)
- **Precondition:** Demo data reset. Note the current version of Sunrise Multispeciality Clinic
  in **Centres** (demo seeded centre is version 1).
- **Steps:**
  1. Open **Approvals** → **Sunrise Multispeciality Clinic** (type **Update**).
  2. In **Proposed record**, confirm the table has columns **Field**, **Current**, **Proposed**.
     Confirm the changed row **Working hours** shows `9:00-18:00` under Current and `8:00-20:00`
     under Proposed and carries the **changed** marker.
  3. Enter reviewer note `Confirmed new hours by phone.` and click **Approve**.
  4. Confirm banner **Request approved.**
  5. Open **Centres**, search `Sunrise`, open the centre.
  6. Confirm **Working hours** is now `8:00-20:00` and the header shows **v2**.
- **Expected result:** Update approval changes the centre, increments the version, and keeps the
  audit of the decision.
- **Evidence:** Diff table screenshot; centre detail showing v2 and new hours.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-CEN-07 — Centres master list, search and detail (P1)

- **Role:** `inventory_user` (Inventory User Dev) — also verify `website_admin`
- **Steps:**
  1. Sign in as Inventory User Dev and click **Centres** in the sidebar.
  2. Confirm title **Approved centres** and table columns **Centre**, **District**, **Phones**,
     **Version**, **Approved**.
  3. Type `CityCare` in **Search by centre name** and click **Search**.
  4. Confirm only CityCare Hospital is shown.
  5. Click the row and verify the detail page panels:
     - **Address**: Line 1, Line 2, Locality, District, State, PIN, Post office, Verification
     - **Services**
     - **Contact**: Owner, Contact, Phones, Hours, Centre code
     - **Record**: Centre ID, Approved, Coordinates
  6. Return to **Centres**, search `zzz-no-such-centre` and click **Search**.
  7. Clear the search with the browser Back button or by emptying the box and clicking **Search**.
- **Expected result:** Search filters by centre name; detail shows all populated fields (empty
  fields show `—`); no-match shows **No centres match that search**; clearing restores the list.
- **Evidence:** Filtered list; detail page; empty state.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-CEN-08 — Submission evidence page (P1)

- **Role:** `reporting_manager` (Reporting Manager Dev)
- **Precondition:** Demo data reset. A request/queue row that has a linked submission, or a
  submission created from the Android app (runbook-android-centre-capture).
- **Steps:**
  1. Open **Approvals** → open a request that shows a **Submission** panel.
  2. Click **Open full submission** (link in the Submission panel header).
  3. Confirm the page title (centre name or **Centre submission**) and breadcrumb
     **Centre approvals / Submission**.
  4. Check panels: **Extracted fields** (plus Address), **Evidence** (photo/document grid or
     **No evidence uploaded.**), optional **OCR text** collapsible, **Capture** (Message ID,
     Sender, Captured, Received, Location) and **Quality** (Missing fields, Warnings,
     Automatic clean-up).
  5. If an evidence image exists, click it; it opens in a new tab.
- **Expected result:** All sections load; optional 404 sections do not break the page; any failed
  section shows a yellow warning banner with a **Retry** link.
- **Evidence:** Screenshot of the submission page.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-CEN-09 — Role gates for approvals and centres (P1)

- **Role:** see steps
- **Steps:**
  1. Signed in as `inventory_user` (Inventory User Dev), open `/queue` directly.
  2. Signed in as `website_admin` (Website Admin Dev), confirm **Centres** is in the sidebar and
     opens; then open `/queue` directly.
  3. Signed in as `field_visitor` (Field Visitor Dev), confirm **Centres** is **not** in the
     sidebar; open `/centres` directly.
- **Expected result:**
  - Step 1: **No access** page.
  - Step 2: Centres opens for website_admin; `/queue` shows **No access**.
  - Step 3: `/centres` shows **No access**.
- **Evidence:** One screenshot per denial.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-CEN-10 - Sortable centre directory headers (T12/WEB-02, P1)

- **Role:** `master_data_admin` (Master Data Admin Dev)
- **Precondition:** Demo data reset (`seed-demo --reset`) so at least two pages of centres exist.
- **Steps:**
  1. Open **Centres** and confirm every data-column header (**Centre**, **District**,
     **Phones**, **Version**, **Approved**) is a button showing an uppercase label and a
     sort indicator, and that the first column starts with `aria-sort="none"`.
  2. Click **Centre** once: the URL gains `sort=name_asc`, the column shows
     `aria-sort="ascending"`, the **Sort by** select shows **Centre ascending**, and the
     rows are in A→Z order across **all** pages (click **Next** and confirm the order
     continues, with no row repeated or dropped).
  3. Click **Centre** again: `sort=name_desc`, `aria-sort="descending"`, Z→A across pages.
  4. Sort by **District** and by **Phones**: rows with an empty district/phone list sort
     **last** in both directions; page 2 still shows correct order (keyset cursor).
  5. Apply a search filter, then click a header to sort: the filter stays applied, the
     cursor/page restart from page 1 (no stale cursor), and the **Sort by** select shows
     **Column sort** for a column not in its preset list.
  6. Paste a URL with `?sort=bogus` in the address bar.
  7. Confirm header labels render uppercase visually while the DOM text stays mixed case
     (inspect one header), i.e. uppercase is CSS, not hard-coded text.
- **Expected result:**
  - Steps 1–5: sorting happens on the server (URL-driven), both directions work for every
    data column across two or more pages, empty values sort last, filters survive a sort.
  - Step 6: the list loads with a validation message for `sort` (no crash, no blank page).
  - Step 7: `text-transform: uppercase` in CSS; heading text in code is not capitals.
- **Evidence:** Screenshot of sorted page 1 and page 2; the `sort=bogus` error.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

---

## 4. Known limitations / do not report

- There is no dashboard UI to create a centre change request or verify centre contacts; those are
  backend APIs only. Centre requests are created from the Android app.
- There is no merge decision button on the dashboard UI; merge requests (if present via API) show
  in the queue as **Merge** but the decision form still offers only Approve / Return / Reject.
- Evidence photos open via the BFF proxy `/api/attachments/<id>`; they are read-only from this page.
- The reason text on a rejected/returned request is shown as recorded; no editing of a decided
  request is possible.
- The demo seed always re-creates the same two pending requests; approving both leaves the pending
  queue empty until `seed-demo --reset` is run.

## 5. Sign-off

| Tester | Date | Build/commit | Passed | Failed | Blocked | Notes |
|---|---|---|---|---|---|---|
| | | | | | | |
