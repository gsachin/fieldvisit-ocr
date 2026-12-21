# Regression Runbook — Dashboard · Notifications and Audit Viewer

| Item | Value |
|---|---|
| Runbook ID | `RB-DASH-NOTIF-AUDIT` |
| Platform | Dashboard web console (`http://127.0.0.1:3000`) |
| Module | Notifications inbox and delivery monitor (`/notifications`), global audit viewer and CSV export (`/audit`) |
| Application-code baseline | `9bb5b8e` (2026-12-20) |
| Traces to | MW-11 (audit history API), MW-14 (global audit viewer), MW-16 (notification inbox/delivery monitor), FR-070 audit, UAT-28/30 |
| Related runbooks | `runbook-dashboard-materials.md`, `runbook-dashboard-inventory.md` |

## 1. What you are testing

- **Notifications** (`/notifications`) — every signed-in user has a personal inbox of approval
  alerts, decisions and acknowledgements. Users can mark one/all read or dismiss notifications.
  Notification state is per user. System admins additionally see a **Delivery monitor** with
  masked recipients, filters and a retry action for failed delivery rows.
- **Audit** (`/audit`) — a read-only, append-only audit trail. Master-data and system admins can
  search/filter events, expand masked before/after JSON, copy request IDs and export the filtered
  events as CSV. System admins see all entities; master-data admins see permitted entities only.
  Price/GST and cost/valuation values are masked by role; sensitive recipient/contact fields are
  removed for non-system-admin readers.

## 2. Before you start

### Accounts

| Role | Account | Password | Notifications | Delivery monitor | Audit |
|---|---|---|---:|---:|---:|
| `field_visitor` | Field Visitor Dev (`+919876543210`) | `FieldDevPassw0rd!` | Yes (own inbox) | No | No |
| `inventory_user` | Inventory User Dev (`+447700900004`) | `InventoryDevPassw0rd!` | Yes | No | No |
| `reporting_manager` | Reporting Manager Dev (`+919700000001`) | `ManagerDevPassw0rd!` | Yes | No | No |
| `website_admin` | Website Admin Dev (`+447700900005`) | `WebsiteDevPassw0rd!` | Yes | No | No |
| `master_data_admin` | Master Data Admin Dev (`+447700900003`) | `MasterDataDevPassw0rd!` | Yes | No | Yes (permitted entities) |
| `system_admin` | Local Admin (`+919812345678`) | `LocalDevPassw0rd!` | Yes | Yes | Yes (all entities) |

### Test data

1. Run `seed-demo --reset` (see `runbook-index.md` §2.1). Demo data includes inventory movements
   and centre requests that generate notifications and audit events.
2. If an account's inbox is empty, perform an action that notifies it first:
   - Inventory User Dev submits a proposed stock adjustment → inventory/system admins and
     approvers receive an approval notification.
   - Field Visitor Dev raises a ticket via Android → assigned manager receives a ticket approval
     notification; the field user receives a receipt notification.
   - A centre proposal approved/returned/rejected notifies the requester.
3. For audit data, perform at least one material edit, stock movement, or ticket decision (any
   earlier runbook); otherwise only the seeded events (if any) will appear.

---

## 3. Test cases

### RT-DASH-NA-01 — Notifications inbox: tabs, read and dismiss (P1)

- **Role:** any authenticated role with at least one notification (for example `inventory_user`)
- **Precondition:** Signed in as Inventory User Dev and at least one notification exists for this
  user. (If empty, ask the test lead to generate one by proposing an adjustment as another user
  and approving/rejecting, or create an action that notifies you.)
- **Steps:**
  1. Click **Notifications** in the sidebar (or open `/notifications`).
  2. Confirm title **Notifications**, subtitle
     **Your approval alerts, acknowledgements and delivery updates.**, and meta
     `N unread notification(s)`.
  3. Confirm the **Inbox** panel aside says
     **Only notifications addressed to you · state is per user**, and tabs **Unread (N)** (active)
     and **All**.
  4. If a notification is present, confirm it shows title, summary, **Unread** pill, created
     timestamp + relative age, optional **Current status**, entity link(s), and buttons
     **Mark read** / **Dismiss**.
  5. Click **Mark read** on one notification.
  6. Confirm green banner **Notification marked read.** and the item moves out of **Unread** into
     **All** with pill **Read**, read timestamp and no **Mark read** button.
  7. Click **All**, find a notification, click **Dismiss**.
  8. Confirm green banner **Notification dismissed.** and the item disappears from the list.
- **Expected result:** Only the signed-in user's notifications appear; **Mark read** changes only
  that item to Read with a banner; **Dismiss** hides/archives it (never deletes audit); the
  sidebar **Notifications** badge reflects unread count when > 0.
- **Evidence:** Unread list; marked-read banner; dismissed banner.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-NA-02 — Mark all read and empty states (P1)

- **Role:** `system_admin` (Local Admin) or any user with unread notifications
- **Steps:**
  1. Open **Notifications → Unread**. If unread count is 0, ask the test lead to trigger a
     notification to this user (for example a proposed movement) or use another account.
  2. Click **Mark all read**.
  3. Confirm green banner **All notifications marked read.**
  4. Confirm the **Unread** tab shows **You're all caught up** and unread count is 0; the
     **Mark all read** button is gone.
  5. Click **All** and confirm previously unread items now show **Read**.
  6. If the **All** inbox is empty (fresh account with no notifications), confirm **No notifications yet**
     is shown.
- **Expected result:** Mark-all-read completes and clears the unread count; empty states render
  clearly for both tabs; the sidebar badge disappears at 0 unread.
- **Evidence:** Banner and empty unread tab.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-NA-03 — Delivery monitor (system admin only): filters and retry (P1)

- **Role:** `system_admin` (Local Admin)
- **Steps:**
  1. Open **Notifications** as Local Admin. Confirm the header meta includes a **Delivery monitor**
     link and the page has a **Delivery monitor** panel at the bottom.
  2. Confirm panel aside **System admin only · recipient phones masked · no payloads**.
  3. Confirm filters: **Status** (All statuses / Pending / Sent / Failed), **Template**
     (placeholder `e.g. material_pending_approval`), **From date**, **To date**,
     **Apply delivery filters** and (when active) **Clear**.
  4. Apply **Status** `Failed`; confirm the table shows only failed rows with columns **Created**,
     **Recipient**, **Template / event**, **Status**, **Attempts**, **Next attempt**,
     **Channel / provider**, **Last error**, **Sent**, **Action**. Recipient phones must be
     masked (for example `+91…34`), and no message payload is shown.
  5. If a **Failed** row has a **Retry** button, click it. Confirm dialog
     **Retry notification delivery** with **Retry delivery**; confirm and expect green banner
     **Delivery retry queued.** (or an informative error if it is no longer retryable).
  6. Confirm a **Sent** row shows `—` in the Action column (sent rows cannot be retried).
  7. Clear filters (set Status back to All statuses, empty Template/dates, apply).
  8. If there are no delivery rows at all, confirm the empty state **No delivery rows match** and
     mark this case `NOTED` after recording filters still work.
  9. **Sign in as `inventory_user`** (or `master_data_admin`) and open **Notifications**:
     confirm the **Delivery monitor** panel and link are **not** shown.
- **Expected result:** Delivery monitor is visible and filtered only for system admin; recipients
  are masked; no payloads; failed rows can be retried via confirmation; other roles never see the
  monitor (backend also enforces system-admin access).
- **Evidence:** Delivery monitor table; retry dialog; non-admin notifications page without monitor.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED [ ] NOTED — Defect ID: ________

### RT-DASH-NA-04 — Notification page access (P1)

- **Role:** see steps
- **Steps:**
  1. Sign out and open `/notifications` (unauthenticated). Expect redirect to `/login`.
  2. Sign in as each of `field_visitor`, `website_admin`, `reporting_manager`, `inventory_user`,
     `master_data_admin`, `system_admin`; confirm **Notifications** appears in the sidebar and
     `/notifications` opens for all six roles.
  3. Confirm each role's inbox is scoped to that user (items addressed to another user do not
     appear).
- **Expected result:** All authenticated roles can open their own inbox; unauthenticated access
  redirects to login; the delivery monitor remains system-admin only.
- **Evidence:** Inbox screenshot for two roles showing different/own items.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-NA-05 — Audit viewer: filters and event details (P0)

- **Role:** `system_admin` (Local Admin)
- **Precondition:** At least one audited action exists (stock movement, material edit, decision,
  etc. from earlier runbooks).
- **Steps:**
  1. Click **Audit** in the sidebar (`/audit`). Confirm title **Audit**, subtitle
     **Read-only, role-masked audit trail across permitted entities.**, and the callout
     **Append-only audit trail** explaining 7-year retention and role masking.
  2. Confirm the **Filters** panel: **Entity** select (default **All permitted entities**),
     **Entity ID** (placeholder `UUID`), **Action** (placeholder `e.g. material or material.updated`),
     **Actor** (placeholder `Name, phone or user ID`), **From date (UTC)**, **To date (UTC)**,
     **Rows per page** (50 / 100 / 200), **Apply audit filters**, and **Reset filters** when active.
  3. Confirm the **Audit events** table columns: **Time**, **Actor**, **Action**, **Entity**,
     **Summary**, **Request ID**, **Details**.
  4. Choose **Entity** `Material`, set **Action** `material`, click **Apply audit filters**.
     Confirm material audit events appear (newest first) and the URL carries the filters.
  5. Clear/choose Entity **All permitted entities**, set **Action** `material.updated` (or another
     action from your earlier edits), apply; confirm matching events.
  6. Set **Actor** to `Inventory User Dev` (or the name of the actor who made a movement) and
     apply; confirm only that actor's events show.
  7. Set **From date (UTC)** and **To date (UTC)** to today; apply; confirm events from today show.
  8. Click **Details** on an event row. Confirm the row expands with links (for example
     **View material**, **View movement**, **Ticket …**), **Raw action code**, **Before (masked)**
     and **After (masked)** JSON panels and **Copy** buttons for before/after; clicking **Copy**
     shows **Copied**. Click **Hide** to collapse.
  9. Click a **Copy** button next to a Request ID; confirm **Copied** appears.
  10. Click **Reset filters** and confirm the full list returns.
- **Expected result:** Filters work together and are bookmarkable; event rows show time (local
  display with UTC tooltip on hover), actor with roles/masked phone, action, entity link/id,
  summary, request ID and expandable masked before/after JSON. Copy buttons copy values.
- **Evidence:** Filtered audit table; expanded event detail.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-NA-06 — Audit filter validation (P1)

- **Role:** `system_admin` (Local Admin)
- **Steps:**
  1. In **Entity ID** enter `not-a-uuid`; click **Apply audit filters**.
     Confirm red banner **Enter a valid entity ID (UUID), or clear the entity ID filter.**
     and no events table is shown; the export area shows a hint to fix the filter error.
  2. Clear Entity ID; set **From date (UTC)** to today and **To date (UTC)** to yesterday;
     apply. Confirm red banner **The start date must be on or before the end date.**
  3. Set **Action** to a string over 80 characters; apply. Confirm red banner
     **The action filter must be 80 characters or fewer.**
  4. Click **Reset filters** and confirm the error clears and events load.
- **Expected result:** Invalid filters show plain-language red banners and do not query/export; a
  Reset filters link clears the URL and restores the default list.
- **Evidence:** One validation banner screenshot.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-NA-07 — Audit CSV export applies filters and masking (P1)

- **Role:** `system_admin` (Local Admin), then `master_data_admin`
- **Precondition:** A filter with at least one event (for example Entity `Material`, Action
  `material`).
- **Steps:**
  1. With filters applied, click **Export filtered CSV** in the **Audit events** panel.
  2. While loading the button shows **Preparing export…**; then the browser downloads a CSV and
     the hint **Export downloaded.** appears.
  3. Open the CSV: confirm it contains the filtered events (same columns/data as the table), and
     price/GST/cost values are masked as they are for your role.
  4. Set an invalid filter (e.g. Entity ID `bad`) and confirm the export button is replaced by
     **Fix the filter error before exporting.**
- **Expected result:** Export downloads a private, non-cacheable CSV of the same filtered, masked
  events (max 10,000 rows); export errors appear in red next to the button; invalid filters cannot
  be exported.
- **Evidence:** Downloaded CSV and success hint.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-NA-08 — Audit role scope and masking (P0)

- **Role:** `master_data_admin` then lower roles
- **Steps:**
  1. Sign in as **Master Data Admin Dev**, open **Audit**.
  2. Confirm Entity select contains only permitted master-data/inventory entities (Material,
     Inventory Transaction, Inventory Balance, Inventory Hold, Stock Location, Stock Transfer,
     Import Batch, Centre, Model, Service Type, Equipment, Audit Log) and **not** Ticket, User,
     Quotation, Purchase Order, Submission, etc.
  3. Open a material audit event's details. Confirm price/GST values are visible (master data can
     view them) but sensitive recipient/contact fields are removed.
  4. Type `/audit?entity=ticket` in the address bar and press Enter. Confirm red banner
     **This audit entity is not available for your role.**
  5. Sign in as `reporting_manager` and open `/audit`; expect **No access**.
  6. Sign in as `inventory_user` and open `/audit`; expect **No access**.
  7. Sign in as `website_admin` and open `/audit`; expect **No access**.
  8. Sign in as `field_visitor` and open `/audit`; expect **No access**.
  9. Sign in as **Local Admin** and confirm the Entity select includes the wider set including
     Ticket, User, Submission, Quotation, Purchase Order, etc.
- **Expected result:** Audit page is restricted to `master_data_admin` and `system_admin`; the
  master-data entity picker/URL allow-list rejects other entities; system admin sees all entities;
  masking follows role.
- **Evidence:** Master-data entity list; forbidden entity error; one lower-role denial.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

---

## 4. Known limitations / do not report

- Audit events are append-only and cannot be edited or deleted from UI/API.
- Notification state (read/dismissed) is **per user**; dismissed notifications are archived, not
  deleted.
- The delivery monitor does **not** show message payloads and always masks recipient phones;
  retry is only offered for **Failed** rows.
- Local dev notification delivery may be gated or logged only; outbox rows can remain **Pending**
  without being sent. Do not treat pending rows in local dev as a defect unless the test lead
  enabled a delivery channel.
- Audit filter dates are UTC dates; the table shows local time with a UTC tooltip.
- Audit history tabs on material/movement detail pages are the entity-specific view (MW-11); the
  global `/audit` viewer is MW-14 and has the same masking rules.
- There is no export for notifications; only audit CSV export exists.

## 5. Sign-off

| Tester | Date | Build/commit | Passed | Failed | Blocked | Notes |
|---|---|---|---|---|---|---|
| | | | | | | |
