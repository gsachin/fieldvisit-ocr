# Regression Runbook — Dashboard · Access, Session and Role Navigation

| Item | Value |
|---|---|
| Runbook ID | `RB-DASH-ACCESS` |
| Platform | Dashboard web console (`http://127.0.0.1:3000`) |
| Module | Sign in / sign out, role-based menu, direct-URL access control |
| Application-code baseline | `9bb5b8e` (2026-12-20) |
| Traces to | DB-02 role matrix, DB-15 navigation, MW-06, UAT-28 |
| Related runbooks | `runbook-index.md`, `runbook-dashboard-admin.md` |

## 1. What you are testing

The dashboard is the internal operations console. Every user signs in with a phone number and
password and receives a role. The role decides:

1. which links appear in the left sidebar, and
2. which pages can be opened by typing the page URL directly.

You will sign in with each of the six test roles and check both. Logging out must remove access.

## 2. Before you start

- Start the local stack and confirm `http://127.0.0.1:18010/health` shows `"status":"ok"`.
- Have the six test accounts from `runbook-index.md` §2.2 ready.
- Open a **private/incognito browser window** at `http://127.0.0.1:3000`.
- Tip: to enter a page URL directly, click the browser address bar, type the full URL
  (for example `http://127.0.0.1:3000/tickets`) and press **Enter**.

### Roles and login landing page

| Role | Account | Landing page after sign-in |
|---|---|---|
| `system_admin` | Local Admin (`+919812345678`) | `/queue` (Centre approvals) |
| `reporting_manager` | Reporting Manager Dev (`+919700000001`) | `/queue` |
| `master_data_admin` | Master Data Admin Dev (`+447700900003`) | `/queue` |
| `inventory_user` | Inventory User Dev (`+447700900004`) | `/inventory` |
| `website_admin` | Website Admin Dev (`+447700900005`) | `/centres` |
| `field_visitor` | Field Visitor Dev (`+919876543210`) | `/notifications` |

### Expected sidebar links per role

| Sidebar link | Path | `system_admin` | `reporting_manager` | `master_data_admin` | `inventory_user` | `website_admin` | `field_visitor` |
|---|---|---:|---:|---:|---:|---:|---:|
| Approvals | `/queue` | Yes | Yes | Yes | No | No | No |
| Tickets | `/tickets` | Yes | Yes | No | No | No | No |
| Commercial | `/commercial` | Yes | Yes | Yes | No | No | No |
| Inventory | `/inventory` | Yes | No | Yes | Yes | No | No |
| Materials | `/inventory/materials` | Yes | No | Yes | Yes | No | No |
| Receipts | `/inventory/receipts` | Yes | No | Yes | Yes | No | No |
| Transfers | `/inventory/transfers` | Yes | No | Yes | Yes | No | No |
| Cycle counts | `/inventory/cycle-counts` | Yes | No | Yes | Yes | No | No |
| Centres | `/centres` | Yes | Yes | Yes | Yes | Yes | No |
| Reports | `/reports` | Yes | Yes | Yes | Yes | No | No |
| Notifications | `/notifications` | Yes | Yes | Yes | Yes | Yes | Yes |
| Audit | `/audit` | Yes | No | Yes | No | No | No |
| Model review | `/equipment/review` | Yes | No | Yes | No | No | No |
| Models | `/admin/models` | Yes | No | Yes | No | No | No |
| Service types | `/admin/service-types` | Yes | No | Yes | No | No | No |
| Import | `/admin/import` | Yes | No | Yes | No | No | No |
| Users | `/admin/users` | Yes | No | No | No | No | No |
| Teams | `/admin/teams` | Yes | No | No | No | No | No |
| Configuration | `/admin/config` | Yes | No | No | No | No | No |

---

## 3. Test cases

### RT-DASH-ACC-01 — Valid sign-in and landing page (P0)

- **Role:** `system_admin` (Local Admin)
- **Precondition:** You are signed out and on `http://127.0.0.1:3000/login`.
- **Steps:**
  1. Confirm the page shows the heading **Sign in** and the text **Use the operations account issued to you.**
  2. In **Phone number**, type `+919812345678`.
  3. In **Password**, type `LocalDevPassw0rd!`.
  4. Click **Sign in**.
  5. Look at the sidebar bottom-left: your name and role labels are shown.
- **Expected result:**
  - You are taken to the **Centre approvals** page (`/queue`).
  - Sidebar shows **Local Admin** and **System admin**.
  - All 19 sidebar links in the table above are shown for `system_admin`.
- **Evidence:** Screenshot of the landing page with the sidebar visible.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-ACC-02 — Wrong password and invalid input (P1)

- **Role:** none (signed out)
- **Steps:**
  1. On `/login`, enter phone `+919812345678` and password `WrongPassword1!`, click **Sign in**.
  2. Record the red error banner text.
  3. Enter an invalid phone such as `12345` and any password, click **Sign in**.
- **Expected result:**
  - Step 1: stays on `/login` with a red banner **The phone number or password is incorrect.**
  - Step 3: stays on `/login` with a red validation banner (phone format error) and no session is created.
  - You are never logged in.
- **Evidence:** Screenshot of each red banner.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-ACC-03 — Sign out clears the session (P0)

- **Role:** `system_admin`
- **Precondition:** Signed in from RT-DASH-ACC-01.
- **Steps:**
  1. In the sidebar bottom, click **Sign out**.
  2. Confirm you return to the **Sign in** page.
  3. Type `http://127.0.0.1:3000/tickets` in the address bar and press Enter.
- **Expected result:**
  - After step 1 you are on `/login`.
  - Step 3 redirects back to `/login` (no ticket data is shown).
- **Evidence:** Screenshot after step 3 showing the login page.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-ACC-04 — Sidebar links match the role (P0)

- **Role:** all six roles
- **Precondition:** Run once per account in the table in §2.
- **Steps:**
  1. Sign out, then sign in with the next account.
  2. Note the landing page URL after sign-in.
  3. Compare the sidebar links, in order, with the **Expected sidebar links per role** table.
  4. Sign out and repeat for each role.
- **Expected result:**
  - Landing page and sidebar links match the table exactly for all six roles.
  - No role sees a link it cannot open.
  - Note: links such as **Locations** (`/inventory/locations`) and **Holds** (`/inventory/holds`) are
    not in the sidebar; they are opened from buttons/links inside the **Inventory** page.
- **Evidence:** One screenshot per role of the sidebar + landing page.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-ACC-05 — Direct URL to a forbidden page shows No access (P0)

- **Role:** all roles (use the matrix below)
- **Precondition:** Signed in with the stated role.
- **Steps:**
  1. Type the "Open this URL" address into the browser address bar and press Enter.
  2. Confirm the **No access** page appears.
  3. Click **Go to your workspace** (if shown) and confirm it returns to a page your role can use.
- **Expected result:** The page shows title **No access**, the message **Your account cannot open this page.**,
  the required role and your current role, and buttons **Go to your workspace** (when you have one)
  and **Sign in with another account**. No restricted data is visible.
- **Test matrix (run at least these; repeat for rows you are assigned):**

| Role signed in | Open this URL (forbidden) | Expected |
|---|---|---|
| `field_visitor` | `/queue` | No access page |
| `field_visitor` | `/centres` | No access page |
| `website_admin` | `/inventory` | No access page |
| `website_admin` | `/tickets` | No access page |
| `inventory_user` | `/tickets` | No access page |
| `inventory_user` | `/queue` | No access page |
| `inventory_user` | `/commercial` | No access page |
| `inventory_user` | `/audit` | No access page |
| `reporting_manager` | `/admin/users` | No access page |
| `reporting_manager` | `/inventory` | No access page |
| `master_data_admin` | `/tickets` | No access page |
| `master_data_admin` | `/admin/users` | No access page |
| `system_admin` | `/admin/materials` | “This page could not be found” (404; legacy route removed) |

- **Evidence:** Screenshot of at least the first denied URL per role.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-ACC-06 — Allowed direct URLs that are not in the sidebar (P1)

- **Role:** `inventory_user` (Inventory User Dev)
- **Steps:**
  1. Sign in as Inventory User Dev.
  2. In the address bar enter `http://127.0.0.1:3000/inventory/locations` and press Enter.
  3. Enter `http://127.0.0.1:3000/inventory/holds` and press Enter.
  4. Click **Inventory** in the sidebar and use the **Locations** and **Holds** links at the top.
- **Expected result:**
  - Both pages open (titles **Stock locations** and **Stock holds**).
  - The links inside the Inventory page reach the same pages.
- **Evidence:** Screenshot of each page title.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-ACC-07 — Refresh keeps you signed in (P1)

- **Role:** `reporting_manager` (Reporting Manager Dev)
- **Precondition:** Signed in as Reporting Manager Dev.
- **Steps:**
  1. Open `/queue`.
  2. Press the browser Refresh (F5 / Cmd-R).
  3. Close the tab and open `http://127.0.0.1:3000/queue` again in the same browser window.
- **Expected result:** You remain signed in both times and see **Centre approvals**, not the login page.
- **Evidence:** Screenshot after reopen.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-ACC-08 — OIDC sign-in button appears only when configured (P2, conditional)

- **Role:** none
- **Precondition:** Ask the test lead whether `OIDC` is configured on the dashboard.
- **Steps:**
  1. Open `/login` in a private window.
  2. If password fields **Phone number** and **Password** appear, the stack is in password mode —
     mark this case `NOTED` (OIDC not configured) and stop.
  3. If **Sign in with identity provider** appears instead, click it.
- **Expected result:** In OIDC mode, clicking the button redirects to the identity provider's
  login page. The password form is hidden. Complete sign-in only if the test lead provided an
  IdP test account.
- **Evidence:** Screenshot of the login page.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED [ ] NOTED — Defect ID: ________

---

## 4. Known limitations / do not report

- There is no idle-timeout logout; the session cookie lasts up to 8 hours from sign-in.
- A signed-in user who manually opens `/login` is sent to `/queue`; a role that cannot open
  `/queue` then sees **No access**. Use **Sign out** to switch accounts.
- `/admin/materials` is an old bookmark path and shows 404; use `/inventory/materials`.
- Navigation links are hidden by role, but hiding a link is not the security control —
  the pages themselves enforce the same roles (tested in RT-DASH-ACC-05).

## 5. Sign-off

| Tester | Date | Build/commit | Passed | Failed | Blocked | Notes |
|---|---|---|---|---|---|---|
| | | | | | | |
