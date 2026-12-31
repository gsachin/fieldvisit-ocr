# Anita Field Service — User Manual and Standard Operating Procedures (SOP)

**Web Application and Android Field Application**

| Document control | Value |
|---|---|
| Document title | Anita Field Service — User Manual and SOP (Web + Android) |
| Version | 1.0 |
| Date | 31 December 2026 |
| Audience | New employees, field engineers, office staff, trainers, implementation and rollout teams |
| Applications covered | Web dashboard (Next.js operations console) and Android field application (debug build for training) |
| Local training URLs | Web: `http://127.0.0.1:3000` · API docs: `http://127.0.0.1:18010/docs` · Android server URL (emulator): `http://10.0.2.2:18010` |
| Manual basis | Live as-built application behaviour and screenshots captured from the local development stack |
| Companion documents | `docs/audit/dashboard-functional-audit.md`, `docs/build-brds/delta/01_Dashboard_PO_Rectification_Addendum_v1.0.md`, `Testing_doc_manual/Inventory_User_Manual_OE.md` |

> **How to use this manual.** Read Part 1 to understand the system and your role. Work through Part 2 to start the web application and Part 3 to start the Android application. Part 4 explains every web screen in the order office work happens. Part 5 is a ready-to-use SOP quick-reference catalogue for day-to-day operations. Part 6 holds the role matrix, status reference, troubleshooting, known limits and glossary. Every procedure is written as numbered steps and is linked to a screenshot captured from the live application.

**Simple-language rule:** In this manual, words shown in **bold** like **Sign in** or **Create draft quotation** are the exact text you will see on a button, link, field or menu. If you cannot see a button, your role does not have permission for that action, or you are on the wrong screen.

---

# Part 1 — Start Here: Overview, Roles and Preparation

## Chapter 1 — What Anita Field Service does

Anita Field Service is one connected system for managing medical-equipment service visits end to end. It has two applications that work together:

- **Android field application** — used by field engineers (role `field_visitor`) on a phone or tablet. It works at the customer's site: capture a new centre, raise a service ticket, record materials used, record the visit outcome and prepare a quotation draft.
- **Web dashboard (operations console)** — used by office roles in a browser. It approves centre requests and tickets, manages centres, inventory, quotations and purchase orders, reports, master data and users.

The normal business flow runs like this:

1. **Field captures a new centre** (Android) → the centre proposal goes to the **Centre approvals** queue.
2. **Manager / master-data admin / system admin approves or returns the proposal** (web). Approval creates or updates the approved centre record.
3. **Field raises a service ticket** at an approved centre and equipment (Android). Tickets that need a manager start as **Pending Approval**.
4. **Manager / system admin approves the ticket** (web). Work starts; the ticket moves to **In Progress**.
5. **Field records materials used, replaced, returned or damaged** (Android). Each material movement is **Proposed** and changes stock only after an inventory approver approves it (web).
6. **Field records the outcome** (Android). A completed job needs the owner verification code and completion evidence. The **Service report** is generated as a PDF. The customer can give feedback.
7. **Office reviews or raises **quotations** for the ticket** (web) → Accounts approves the commercial step → Inventory verifies stock → the quotation is issued and sent for customer acceptance → customer PO is captured → parts are released from stock.
8. **Finance handoff**: authorised approvers download the **Finance export** (CSV/JSON) of issued quotations, approved POs and parts releases.
9. **Supporting functions**: master data (models, service types, services), bulk import, reports and exports, notifications, audit trail, users/teams/config.

> **As-built note:** The public website/catalogue is planned but not live in this build. See Appendix D for the full as-built gaps list.

## Chapter 2 — Roles and responsibilities

The application has seven roles. One employee account normally holds exactly one role. The menu you see and the buttons you can press are controlled by your role.

| Role | Who this is | Main responsibility | Main tool | Home screen after login |
|---|---|---|---|---|
| `field_visitor` | Field engineer / service engineer | Capture centres, raise tickets, record material use, record outcome, view service report, prepare quotation drafts | Android app (web shows only Notifications) | `/notifications` (web) and Android home |
| `reporting_manager` | Reporting manager | Approve/return/reject centre proposals and service tickets; prepare quotations; reports; finance export | Web dashboard | `/queue` — Centre approvals |
| `master_data_admin` | Master-data administrator | Approve centres; maintain catalogue models, service types, services; model review queue; bulk import; centres; inventory view/decisions; reports; audit | Web dashboard | `/queue` — Centre approvals |
| `inventory_user` | Inventory / store user | Materials, stock locations, stock movements, decisions, receipts, transfers, holds, cycle counts, reports | Web dashboard | `/inventory` |
| `website_admin` | Website / content administrator | Currently only the notification inbox in this build (catalogue publication is planned) | Web dashboard | `/notifications` |
| `system_admin` | System administrator | Everything: all approvals, inventory, commercial, tickets, master data, audit, users, teams, configuration | Web dashboard | `/queue` — Centre approvals |
| `accounts` | Accounts user | Review and decide commercial approval steps for quotations/POs; finance export | Web dashboard | `/commercial/approvals` |

**One-role rule.** Each training account has exactly one role. If a screen says **No access**, your role is not allowed there — use an account with the correct role.

## Chapter 3 — Before you begin

### 3.1 What you need

- For the **web application**: a modern browser (Chrome, Edge, Firefox or Safari), the web address given by your administrator, and your phone number and password.
- For the **Android application**: an Android phone (minimum Android 8 / API 26) with the Anita Field Visit app installed, a working internet connection, and the **Server URL** given by your administrator. On the local training emulator the server URL is `http://10.0.2.2:18010`.

### 3.2 Local training accounts

These local development accounts are for training and testing only. **Never use these passwords on a shared or production system.**

| Role | Name | Phone | Password |
|---|---|---|---|
| `system_admin` | Local Admin | `+919812345678` | `LocalDevPassw0rd!` |
| `field_visitor` | Field Visitor Dev | `+919876543210` | `FieldDevPassw0rd!` |
| `reporting_manager` | Reporting Manager Dev | `+919700000001` | `ManagerDevPassw0rd!` |
| `master_data_admin` | Master Data Admin Dev | `+447700900003` | `MasterDataDevPassw0rd!` |
| `inventory_user` | Inventory User Dev | `+447700900004` | `InventoryDevPassw0rd!` |
| `website_admin` | Website Admin Dev | `+447700900005` | `WebsiteDevPassw0rd!` |
| `accounts` | Accounts User Dev | `+447700900006` | `AccountsDevPassw0rd!` |

### 3.3 Local training data used in the screenshots

Screenshots in this manual were taken from a local stack seeded with training data:

- **Centres**: Sunrise Multispeciality Clinic (`CTR-DEMO-001`), Green Valley Diagnostics (`CTR-DEMO-002`), CityCare Hospital (`CTR-DEMO-003`).
- **Equipment**: SN-DEMO-1001 (Anita XRay 500), SN-DEMO-1002 (Anita Ultrasound U7).
- **Tickets**: TKT-DEMO-0001 (Pending Approval), TKT-DEMO-0002 (In Progress), TKT-DEMO-0003 (Completed), plus ticket TKT-2026-C7055BDB created from the Android app.
- **Materials**: MAT-DEMO-001/002/003 and INV-001, INV-002, INV-SER-001.
- **Stock locations**: CENTRAL-STORE (stores) and VAN-01 (van).
- **Services**: SRV-AMC, SRV-DIAG, SRV-INST; service types amc, preventive, ad_hoc, breakdown, business_development, other.
- **Quotations**: one draft, one pending approval, plus a field-created draft.
- **Reference data**: 7 roles, 6 service types, one default quotation approval rule (approver role `accounts`).

Your own training data will differ in dates, IDs and reference numbers. The screens, fields and button names stay the same.

---

# Part 2 — Start the Web Application (Office Roles)

## Chapter 4 — Log in, reach your home page, and sign out

**Who this is for:** all web roles (`field_visitor` and `website_admin` only see Notifications on web).

### 4.1 Open the login page

1. Open your browser and go to the web address given by your administrator (local training: `http://127.0.0.1:3000`).
2. The login page opens. You see the Anita Medical brand, the message **"Every service visit starts with a verified centre."** and two fields: **Phone number** and **Password**.
3. Type your phone number in the **Phone number** field (include the country code, for example `+919812345678`).
4. Type your password in the **Password** field.
5. Click **Sign in**.

![Login page of the Anita Field Service web dashboard](screenshots/web/common-01-login-page.png)

**Result:** You land on the home page for your role (see the table in Chapter 2). A wrong phone or password shows an error message and you stay on the login page; check your details and try again.

### 4.2 Your home page by role

After login the application sends each role to a fixed home page:

| Role | Landing page | Screenshot |
|---|---|---|
| `reporting_manager`, `master_data_admin`, `system_admin` | Centre approvals (`/queue`) | see below and Chapter 15 |
| `accounts` | Commercial approval inbox (`/commercial/approvals`) | see below and Chapter 18 |
| `inventory_user` | Inventory dashboard (`/inventory`) | see below and Chapter 17 |
| `field_visitor`, `website_admin` | Notifications (`/notifications`) | see screenshot for field visitor below |

![Reporting manager home page — Centre approvals](screenshots/web/role-03-reporting-manager-home-queue.png)

![Accounts user home page — Approval inbox](screenshots/web/role-04-accounts-home-approvals.png)

![Inventory user home page — Inventory dashboard](screenshots/web/role-05-inventory-user-home.png)

![Master data admin home page — Centre approvals with the master-data menu](screenshots/web/role-06-master-data-home-queue.png)

![System admin home page — Centre approvals with the full menu](screenshots/web/role-07-system-admin-home-queue.png)

![Field visitor web home — Notifications (field work is done in the Android app)](screenshots/web/role-01-field-visitor-home.png)

### 4.3 No access page

If you open a web address your role is not allowed to use, the application shows the **No access** page. Nothing is changed. Go back or sign in with an account that has the correct role.

![No access page when a role opens a page it cannot use](screenshots/web/common-03-no-access.png)

### 4.4 Sign out

1. Look at the bottom of the left sidebar. You see your name and role.
2. Click **Sign out**.
3. You return to the login page. Always sign out on a shared computer.

## Chapter 5 — Understand the web console

### 5.1 The sidebar and menu groups

The left sidebar is the same across the web application. It has:

- The **Anita Medical — Operations console** brand at the top (click it to go to your home page).
- **Menu groups** — only groups with at least one link your role can use are shown:

| Group | Links (role-restricted) |
|---|---|
| **Work** | Centre approvals · Service tickets · Commercial register · Commercial approvals |
| **Inventory** | Inventory · Materials · Supplier receipts · Stock transfers · Cycle counts · Stock locations · Stock holds |
| **Master data** | Centre directory · Catalogue models · Service types · Services · Model review · Bulk import |
| **Insight** | Reports · Audit · Notifications |
| **Administration** | Users · Teams · Configuration |

- Small number badges next to **Centre approvals**, **Inventory**, **Model review** and **Notifications** show how many items are waiting.
- At the bottom: your **name**, your **role**, and **Sign out**.

### 5.2 Common screen elements

- **Page header** — the page title at the top, with a short explanation underneath.
- **Panels** — boxes with a title that group related fields, tables or actions.
- **Status pills** — coloured labels (Pending, Approved, Proposed, Draft, Completed, Rejected, etc.). Appendix B explains each status.
- **Filters** — search boxes, dropdowns, date fields and **Apply filters** / **Clear filters** buttons.
- **Empty states** — friendly messages such as *"No results for these filters"* when there is nothing to show.
- **Action buttons** — blue buttons perform the main action (Approve, Create, Submit, Save). Dangerous or reversible actions ask for confirmation or a note.
- **Error messages** — red banners or field messages tell you what to correct. Fix the field and submit again.

### 5.3 Notifications

Every signed-in role can open **Insight → Notifications**. Approval requests, decisions and acknowledgements appear in your personal inbox. The System admin also sees the **Delivery monitor** (outbox health). See Chapter 21 for the full procedure.

---

# Part 3 — Start the Android App and Do Field Work

The Android application is the field engineer's main tool. It is used for all work at the customer site. The web dashboard only shows Notifications to the `field_visitor` role.

## Chapter 6 — Install, configure and sign in

### 6.1 Install the app

1. Install the Anita Field Visit app (debug build for training: `android/app/build/outputs/apk/debug/app-debug.apk`) on the Android device.
2. Open the app from the launcher. The **Field service** login screen opens.

### 6.2 Enter the server and sign in

1. On the **Field service** screen, scroll to the **SERVER** card and type the **Server URL** given by your administrator.
   - Local emulator: `http://10.0.2.2:18010`
   - Local physical device (with `adb reverse tcp:18010 tcp:18010`): `http://127.0.0.1:18010`
   - Real environments: an `https://` address with no path, query or trailing slash, and a host approved by your administrator.
2. In the **ACCOUNT** card, type your **Phone number** (for example `+919876543210`) and **Password**.
3. Tap **Sign in**.
4. If you see **"Enter a valid HTTPS server URL without a path or query."** the URL is wrong or the host is not approved. Correct the URL. (The debug build allows local `http://` hosts `localhost`, `127.0.0.1` and `10.0.2.2`.)
5. If you see **"The phone number or password is incorrect."** re-enter your login details.

![Android login screen with Account and Server cards](screenshots/mobile/mobile-01-login.png)

![Android login screen filled with phone number, password and server URL](screenshots/mobile/mobile-02-login-filled.png)

**Result:** The home screen opens and greets you by name.

![Android home screen after sign-in as Field Visitor Dev](screenshots/mobile/mobile-03-home.png)

## Chapter 7 — The Android home screen

The home screen is the starting point for every field activity. It shows:

| Area | What it does |
|---|---|
| **Greeting and your name** | Confirms who is signed in. |
| **NEW CENTRE — Capture a centre** | Starts a new centre proposal (photo capture with on-device OCR, or manual entry). See Chapter 8. |
| **Installed equipment — Start a service ticket** | Choose an approved centre and equipment, then raise a service ticket. See Chapter 9. |
| **Installed equipment — My tickets** | Lists the service tickets you raised; open one to see details, add materials, complete the visit, view the service report and quotations. |
| **NEXT — My proposals** | Lists the centre requests you sent and their status. See Chapter 8. |
| **HOW A VISIT WORKS** | Short reminder: 1 Photograph the centre → 2 Confirm the details → 3 Send for approval. |
| **Settings (gear icon, top right)** | Account, server URL, connection test and sign out. See Chapter 14. |

## Chapter 8 — SOP FLD-01: Capture and submit a new centre request

**Purpose:** Create a new centre master record request from the field. **Owner:** `field_visitor`. **Result:** A pending change request appears in the web **Centre approvals** queue.

### 8.1 Start the capture

1. On the home screen, tap **Capture a centre**.
2. The first time, Android asks for camera permission: **"Allow Anita Field Visit to take pictures and record video?"** Tap **While using the app** to use the camera, or **Don't allow** to type the details manually.
3. With camera permission, the **Capture centre** screen opens. It shows the camera preview with the frame label **CENTRE PHOTO**, the instruction **"Place the signboard inside the frame"** and **"Avoid glare and keep the centre name readable."**, a **Torch** button, a **Gallery** option and the shutter button.

![Android Capture centre camera screen with the CENTRE PHOTO frame](screenshots/mobile/mobile-06-capture-centre.png)

4. Take a clear photo of the centre signboard, letterhead or service form, or choose an existing picture from **Gallery**. The app reads the photo on the device (OCR), extracts the fields and opens **Review centre**.

### 8.2 Enter details manually (no photo)

1. If camera access is not given, the **Camera access is needed** screen appears with **Allow camera**, **Enter details manually**, **Open app settings** and **Not now**.
2. Tap **Enter details manually**. The app creates a manual draft and opens **Review centre** with the subtitle **Manual entry**.

![Android Camera access is needed screen with Enter details manually](screenshots/mobile/mobile-07-camera-permission.png)

### 8.3 Fill and check the centre form

The **Review centre** screen shows a **STILL NEEDED** card at the top listing missing required fields. Required fields are **Centre name**, **Phone number**, **Address line 1**, **PIN** and **District**.

1. In the **CENTRE** card, fill:
   - **Centre name** (required) — the centre's display name.
   - **Owner** — doctor or owner name.
   - **Contact person** — reception or contact name.
   - **Phone** (required) — tap the field, type the number, then tap **Add phone** for more numbers (use **Remove phone** to delete one).
   - **Service** — type the service the centre offers (for example `amc`, `preventive`, `breakdown`); tap **Add service** for more (use **Remove service** to delete one).
   - **Working hours** — for example `9:00-18:00`.
   - **Centre code** — shown as information; the code is generated when the request is approved.
   - **GSTIN** / **PAN** — optional tax identity if available.
2. Scroll to the **ADDRESS** card and fill:
   - **Address line 1** (required), **Address line 2** (optional), **Locality / area**, **District** (required), **State**, **PIN** (required), **Post Office** (optional).
3. Scroll to **LOCATION** to confirm the map position. You can tap **Use PIN code location** (resolved from PIN) or **Use my location**.
4. Scroll to **Possible duplicates** and tap **Check for duplicates**. The app lists centres in the approved master that look similar with a match percentage. Compare the details; if this centre already exists, stop and report it instead of creating a duplicate.

![Android Review centre form — top with Centre section and Still needed card](screenshots/mobile/mobile-08-centre-review-form.png)

![Android Review centre form with centre name, owner, contact and phone filled](screenshots/mobile/mobile-09-centre-form-filled-top.png)

![Android Review centre form — address section filled](screenshots/mobile/mobile-10-centre-form-address-filled.png)

### 8.4 Submit the centre request

1. Tap **Submit for approval** at the bottom of the screen.
2. If any field is missing, the app shows the error on the field and keeps the list in **STILL NEEDED**. Fix the fields and submit again.
3. Wait for the **Submitted for approval** screen. It shows **REQUEST**, the status **pending**, the centre name and the request reference (for example `Request b2250922-...`). The master-data team will review it.

![Android Submitted for approval confirmation with request reference](screenshots/mobile/mobile-11-centre-submitted.png)

### 8.5 Follow your proposals

1. From the confirmation tap **Back to home**, then tap **My proposals**.
2. The list shows each request with its kind (**New centre** or **Update**), status (**Pending**, **Approved**, **Returned**, **Rejected**) and date. Tap **Refresh** to update.
3. Tap a request to open its detail: every field you sent for the centre, contact, address, services and map reference are shown. If a reviewer returns the request, open it and use the edit/resubmit action to correct and send it again.

![Android My proposals list showing the submitted centre request](screenshots/mobile/mobile-12-proposals-list.png)

![Android proposal detail screen](screenshots/mobile/mobile-13-proposal-detail.png)

**What happens next (web):** a `reporting_manager`, `master_data_admin` or `system_admin` reviews the request in **Centre approvals** (Chapter 15). Approving it creates or updates the centre record; returning it sends it back with a note.

## Chapter 9 — SOP FLD-02: Raise a service ticket for installed equipment

**Purpose:** Raise a visit request against equipment at an approved centre. **Owner:** `field_visitor`. **Result:** A service ticket is created; tickets that need approval wait for a manager.

1. On the home screen, tap **Start a service ticket**.
2. The **Service visit — Choose an approved centre** screen opens. Type in **Search centre** and tap **Search**, or pick a centre from the list (each card shows the centre name, address and phone).
3. Tap the centre. The **APPROVED CENTRE** screen shows the centre details, its services and the **INSTALLED EQUIPMENT** list.
4. To raise a ticket for existing equipment, tap **Start service ticket** on the equipment card (for example *Anita XRay 500 — SN-DEMO-1001*). To raise a ticket without equipment, tap **Create a ticket without equipment**.
5. To add a missing machine first, tap **Add equipment**. The app opens **Capture nameplate** (photo of the serial tag or manufacturer plate, or manual entry), then the equipment review screen; save it and the equipment appears in the centre's list.

![Android service centre search list of approved centres](screenshots/mobile/mobile-14-service-centre-search.png)

![Android approved centre screen with installed equipment and actions](screenshots/mobile/mobile-15-service-centre.png)

6. On the **New service ticket** screen, check **CENTRE** and **EQUIPMENT**, then choose **SERVICE PURPOSE**: **Ad-hoc service**, **AMC**, **Breakdown**, **Business development**, **Other** or **Regular / preventive service**. The note under the choices tells you whether manager approval is needed (for example *"This purpose needs manager approval before work starts."*).
7. Type a short description in **What is the visit for? (optional)** (for example *"X-ray tube fails during exposure; intermittent error."*).
8. Optionally tap **Add current location** to attach the visit location.
9. Tap **Create service ticket**.

![Android New service ticket screen with service purpose list](screenshots/mobile/mobile-16-new-ticket.png)

![Android New service ticket form with purpose and visit note filled](screenshots/mobile/mobile-17-new-ticket-filled.png)

10. The ticket detail screen opens with the ticket number and status **Pending Approval** (when manager approval is required). It shows the notice **"Waiting for a manager to approve this visit. Work can start after approval."**
11. A manager or system admin approves the ticket on the web (Chapter 16). On the phone, tap **Refresh**. The ticket becomes **Approved**, then **In Progress** when work starts, and the actions **Add material**, **Complete visit** and **View quotations** appear.

![Android ticket detail — Pending Approval waiting for manager](screenshots/mobile/mobile-18-ticket-detail.png)

![Android ticket detail — In Progress with actions](screenshots/mobile/mobile-19-ticket-detail-approved.png)

![Android ticket detail scrolled — Materials, Complete visit, Commercial actions](screenshots/mobile/mobile-19b-ticket-detail-actions.png)

**My tickets:** From the home screen tap **My tickets** to see the visits you raised (ticket number, status, centre, service and equipment, date). Tap any ticket to open its detail.

![Android My tickets list](screenshots/mobile/mobile-26-my-tickets.png)

## Chapter 10 — SOP FLD-03: Record material used on a visit

**Purpose:** Tell inventory which material was used, replaced, returned or damaged during the visit. **Owner:** `field_visitor`. **Result:** A **Proposed** stock movement is sent to inventory for approval. Stock does not change until it is approved.

1. Open the ticket from **My tickets** (or straight after creating it).
2. In the **MATERIALS** card, tap **Add**.
3. The **Add material** screen lists active materials with code and unit. Use **Search material** + **Find** or **Scan barcode** to locate one quickly, then tap the material row (a radio selection shows which material is selected).
4. Enter the **Quantity**.
5. Choose the **Movement**: **Used**, **Damaged**, **Returned**, **Replaced** or **Adjustment**.
6. Choose the **Condition**: **New** or **Used/collected**.
7. Optionally type a **Reason** (for example *"Fuse replaced during breakdown visit."*).
8. Tap **Attach material slip** (labelled **Attach replacement photo** when Movement = **Replaced**) to attach a photo or file of the material slip. **For a Replaced movement this photo is mandatory** and must be attached before submitting; the app blocks Submit with "Enter replacement photo before saving." until it is added.
9. Tap **Submit for approval**.
10. The **Submission receipt** screen confirms **"Material proposal submitted for approval"** with the material, quantity, **Status: Proposed** and a reference. Tap **Back to ticket**.

![Android Add material screen with search, scan barcode and material list](screenshots/mobile/mobile-20-add-material.png)

![Android Add material form filled with quantity, movement, condition and reason](screenshots/mobile/mobile-21-add-material-filled.png)

![Android material proposal submission receipt](screenshots/mobile/mobile-22-material-submitted.png)

**What happens next (web):** an inventory approver (`inventory_user` or `system_admin`; `master_data_admin` can also decide) approves or rejects the movement in **Inventory** (Chapter 17). Only after approval does stock on hand change. A material cannot be approved by the same person who submitted it.

## Chapter 11 — SOP FLD-04: Record the visit outcome and complete the visit

**Purpose:** Tell the system what happened at the visit. **Owner:** `field_visitor`. **Result:** The ticket is completed (or stays open for follow-up), and the service report is generated when the job is completed.

1. Open the ticket and tap **Complete visit** (visible once the ticket is Approved / In Progress).
2. The **Complete visit** screen shows the visit summary and **VISIT OUTCOME**. Choose one outcome:

| Outcome | What it means | What is needed |
|---|---|---|
| **Job completed** | The job is finished. | Completion evidence photo(s) and the owner verification code are required. The ticket closes as **Completed**. |
| **Parts awaited** | Waiting for a part; the ticket stays open. | Explain the reason. |
| **Under observation** | Monitoring after the visit; the ticket stays open. | Reason and a **follow-up date** are required. |
| **Incomplete** | The job could not be finished; the ticket stays open. | Reason/notes. |

3. For **Job completed**:
   - Tap **Attach completion photo** and add at least one photo of the finished work.
   - If any material was recorded with Movement **Replaced**, a **Replacement evidence** card lists each replaced part (for example *X-ray tube fuse 5A · MAT-DEMO-001 · Approved*) with an **Attach replacement photo** button. Tap it for **each** replaced part and choose a photo of the replaced part; wait for the file name to upload and the row to disappear. Completion stays blocked (*"Still required: replacement photo — Upload evidence for each replaced part."*) until every replaced part has a replacement photo. Completion photos are a different evidence type and do not satisfy this check.
   - Get the owner verification code from the customer contact (the owner code is issued from the ticket's **OWNER VERIFICATION** section; the field user shares the code with the owner) and enter the 6-digit code.
   - Fill **Completion notes** describing the work, checks and any follow-up.
4. For **Under observation**: fill **Reason** (optional), tap **Choose follow-up date** and pick a future date (for example 8 Jan 2027), and fill **Visit notes**.
5. Tap the action button at the bottom (**Record outcome** for the keep-open outcomes, or the completion button for **Job completed**). If a required field is missing, a message appears under the button (for example *"Choose a follow-up date for under observation."*). Fix it and tap again.

![Android Complete visit screen with VISIT OUTCOME options](screenshots/mobile/mobile-27-complete-visit.png)

![Android Complete visit form — Under observation with reason, follow-up date and visit notes](screenshots/mobile/mobile-28-complete-visit-filled.png)

6. After saving, the app returns to the ticket detail. The **OUTCOME**, **OUTCOME REASON**, **FOLLOW UP** and **COMPLETION NOTES** are shown.

![Android ticket detail after recording outcome](screenshots/mobile/mobile-29-outcome-recorded.png)

**Important rules (as built):**
- A **Job completed** outcome is only accepted when all material movements on the ticket are approved or rejected, completion evidence is attached and the owner verification code is verified.
- Closing an **Under observation** ticket with **Job completed** also asks for a reason explaining why the follow-up is being closed.
- For keep-open outcomes the ticket stays **In Progress** and the manager is notified.

## Chapter 12 — SOP FLD-05: View the service report and record customer feedback

**Purpose:** Give the customer the service report PDF and capture their feedback. **Owner:** `field_visitor`. **Result:** The report is viewed/downloaded; feedback is saved on the ticket.

1. Open a **Completed** ticket. Scroll down to the **SERVICE REPORT** card and tap **View service report**.
2. The **Service report** screen shows:
   - **REPORT NUMBER** (for example `SR-2026-941E0224`), **VERSION** (`v1`), **STATUS** (`Issued`), **PDF** (`Ready`), **TEMPLATE** and **GENERATED** date.
   - **SIGNED COPY** — **Not uploaded** until a signed scan is added.
3. Tap **View PDF** to open the generated report.
4. If the customer hands back a signed copy, tap **Upload signed copy**, choose a photo or PDF (the file passes the same virus and content checks as other evidence) and upload it. The **SIGNED COPY** status then updates.
5. To record feedback, scroll to the **FEEDBACK** card, tap a rating from **1** to **5**, optionally type a comment in **Comment (optional)**, and tap **Send feedback**.

![Android completed ticket detail](screenshots/mobile/mobile-31-ticket-completed.png)

![Android completed ticket scrolled — service report and feedback cards](screenshots/mobile/mobile-31b-ticket-completed-scrolled.png)

![Android Service report screen with report number, PDF status and signed copy upload](screenshots/mobile/mobile-32-service-report.png)

> **Note:** The service report is generated automatically when a ticket completes. On the web, the office can also download the PDF, upload a signed copy and amend the report (Chapter 16).

## Chapter 13 — SOP FLD-06: Prepare a quotation draft for the office

**Purpose:** Start a quotation from the field using master prices. **Owner:** `field_visitor`. **Result:** A **Draft** quotation is created for the ticket; the web office completes pricing, approval, stock verification and issue.

1. Open the ticket and tap **View quotations** in the **COMMERCIAL** card.
2. The **Quotations** screen lists quotations for this visit. If there are none it says **"No quotations for this visit yet..."**. Tap **New quotation**.
3. On the **New quotation** screen (subtitle **"Prices are set by the office"**):
   - **ADD A PART** — type in **Search materials** (for example `X-Ray`) and tap the matching material (for example `INV-001 · X-Ray Tube Fuse 5A`). The line is added from the material master. Set its **Quantity**.
   - **ADD A SERVICE** — type in **Search services** (for example `Annual`) and tap the matching service (for example `SRV-AMC · Annual Maintenance Visit`). The line is added from the service master. Set its **Quantity**.
4. You can remove a line with **Remove**.
5. Optionally choose **Valid until**, type an internal **Note for the office (optional)** (only the office sees it; it is never printed on the customer PDF), and attach up to 5 files with **Add files** (JPG, PNG, WebP, PDF or DOCX, 10 MB each).
6. Tap **Create draft quotation**.

![Android Quotations list for the ticket with New quotation](screenshots/mobile/mobile-23-ticket-quotations.png)

![Android New quotation form with Add a part and Add a service master searches](screenshots/mobile/mobile-24-quotation-form.png)

![Android New quotation form filled with a part line, a service line and an office note](screenshots/mobile/mobile-25-quotation-form-filled.png)

7. The **Draft** quotation detail opens. It shows **"Pricing is hidden until the office issues this quotation."**, **VERSION v1**, **PLACE OF SUPPLY (STATE CODE)** (for example `27`), **PDF Not Generated**, the lines you picked and **Edit draft lines**. The notice explains: **"Field users prepare drafts only. The web office submits the draft for Accounts approval, verifies stock and issues it to the customer."**

![Android Draft quotation detail with pricing hidden](screenshots/mobile/mobile-30-quotation-detail.png)

**What happens next (web):** the office (reporting manager or system admin) opens the draft in the Commercial register, confirms prices/GST/terms, submits it for Accounts approval, Inventory verifies stock, and the quotation is issued to the customer (Chapter 18).

## Chapter 14 — Android settings and troubleshooting

1. On the home screen, tap the **Settings** gear icon (top right).
2. The **Settings** screen shows:
   - **SIGNED IN** — your name, phone and role, and **Sign out** (removes the session from this device).
   - **SERVER** — connection status (**Not tested** / **Connected**), **Server URL**, **Test connection**, **Save server URL** and **Reset to build default**.
   - **DATA HANDLING** — captured photos are uploaded as evidence; location is captured only when you tap **Use my location**; the session token is stored on the device; centre records sync when a connection is available.

![Android Settings screen](screenshots/mobile/mobile-04-settings.png)

![Android Settings after Test connection — Connected](screenshots/mobile/mobile-05-settings-connection-tested.png)

| Problem | What to do |
|---|---|
| Login says *"Enter a valid HTTPS server URL without a path or query."* | Check the URL. Remove any path, query or trailing slash. Debug build allows `http://localhost`, `http://127.0.0.1` and `http://10.0.2.2` only. |
| Login says *"The phone number or password is incorrect."* | Re-type the phone with country code and the exact password. |
| Connection test fails | Check the server address, Wi-Fi/mobile data, and that the server is running. Tap **Test connection** again. |
| Proposals list is empty after submitting | Tap **Refresh**; pull the screen or reopen **My proposals**. |
| Ticket still shows Pending Approval | A manager has not decided yet. Open the web **Service tickets** page with a manager or admin account to approve (Chapter 16). |
| Cannot submit material | Check quantity, movement and condition. A serialised material needs a serial/part serial when prompted. |
| Cannot complete the job | Use **Job completed** only when all material movements are approved/rejected, a completion photo is attached, every Replaced part has a **Replacement evidence** photo and the owner code is verified; otherwise use **Under observation**, **Parts awaited** or **Incomplete**. |
| Camera does not open | Tap **Allow camera** on the **Camera access is needed** screen, or **Open app settings → Permissions → Camera → Allow**, or use **Enter details manually**. |

---

# Part 4 — Web Procedures by Work Area

Chapters follow the order of the business flow: approve the centre request, approve the service ticket, manage stock, then commercial documents, master data, reports, notifications and administration.

## Chapter 15 — Centre approvals and the centre directory

**Roles:** `reporting_manager`, `master_data_admin`, `system_admin` can approve centre requests. `inventory_user` can view the centre directory and centre details (read only).

### 15.1 The Centre approvals queue

1. Open **Work → Centre approvals**. The queue opens (`/queue`) and shows the number of **pending approvals**.
2. Use the tabs to switch between **Pending**, **Approved**, **Returned** and **Rejected**.
3. Narrow the list with **Search**, **Type** (All types / New centre / Update), **Requester phone**, **Centre ID**, **Order** (Oldest first / Newest first) and **Apply filters**.
4. Each row shows the request type, centre name and district, the reason, the requester, age, status and an arrow **›**. Click the row to open the request.

![Centre approvals queue with the pending centre requests](screenshots/web/work-01-queue-list.png)

### 15.2 Review a new-centre request

The request screen shows **Proposed record** (field / value table), **Approval readiness** checks (mandatory fields, tax IDs, centre code, centre version, possible duplicates) and the **Decision** panel.

1. Read every proposed field: centre name, centre code (blank means it will be generated on approval), owner, contact person, phones, services, working hours, GSTIN, PAN (masked), address lines, locality, district, state, PIN, post office and coordinates.
2. Read the **Approval readiness** checks. A **Warning** for **Possible duplicates** lists matching existing centres with a match percentage. If it is a duplicate, use the duplicate decision or link to the existing centre; if it is genuinely a new centre, tick **"I reviewed the possible duplicate and confirm this is a new centre."**
3. Write a **Reviewer note** when you return or reject (required). A note is optional for approval.
4. Click one of the decision buttons:
   - **Approve** — creates the approved centre record (or updates it for an update request; the version number increments).
   - **Return for correction** — requires a note; the request goes back to the requester to submit a fresh request.
   - **Reject** — requires a note; closes the request with no centre change.
   - **Reject as duplicate / Link to existing centre** — when a matching centre is selected.

![Review a new-centre request — proposed record, readiness checks and decision panel](screenshots/web/work-02-queue-change-create.png)

### 15.3 Review an update request

An **Update** request shows a **Current** vs **Proposed** comparison table (for example Working hours `9:00-18:00 → 8:00-20:00`). Use the same decision panel. **Open centre record** opens the approved centre page.

![Review an update request — Current vs Proposed comparison](screenshots/web/work-03-queue-change-update.png)

> **What approval does:** approving a new centre creates the centre and its address as an approved record; approving an update applies the change, increases the centre version and records the change in the centre's change-request history and audit trail. The requester receives a notification.

### 15.4 Centre directory

1. Open **Master data → Centre directory**.
2. Search by **Centre name**, **District** or **PIN code**, filter by **Status** (Active / Inactive / Merged), set **Sort** and click to apply.
3. The table lists centre, district, phones, version, approved date and last updated date. Click **Open ›** to view a centre.

![Centre directory list](screenshots/web/work-04-centres-directory.png)

### 15.5 Centre detail page

The centre page shows the approved record and history:

- **Header** — centre name, code, address line and PIN, status (**Active**) and version (**v1**).
- **Pending change request** — shown when a change request is waiting; use **Review in approval queue**.
- **Address** — address lines, locality, district, state, PIN, post office and **Address verification**.
- **Services** — the services offered (for example amc, breakdown, preventive).
- **Contact** — owner, contact person, phones, hours and centre code.
- **Tax identity** — GSTIN and masked PAN (the raw PAN is never shown).
- **Contact verification** — status, verified phone and **Phone to verify**; tap **Send verification code** to send a code only to that phone number.
- **Record** — centre ID, version, last approved, updated, coordinates.
- **Change requests** — the history of change requests for this centre, with status filters.
- **Propose correction** — only `master_data_admin` and `system_admin` can propose a correction (other roles see a read-only view).

![Centre detail page with pending change request, address, contact, tax and verification panels](screenshots/web/work-05-centre-detail.png)

![Second centre detail page](screenshots/web/work-06-centre-detail-second.png)

## Chapter 16 — Service tickets and service reports

**Roles:** `reporting_manager` and `system_admin` can open Service tickets and decide tickets. Field engineers use the Android app (Part 3). `master_data_admin` does not have the Service tickets menu.

> **Scope rule:** the ticket list and details show only tickets you raised, manage, or that your team recorded. If the list is empty, the ticket belongs to another manager/team or filter. The system admin sees all tickets.

### 16.1 Ticket list

1. Open **Work → Service tickets**.
2. Use the tabs **Pending approval**, **Approved**, **In progress**, **Completed** and **All**.
3. Each row shows the ticket code, centre and equipment, service purpose and visitor, age and status. Click the row to open the ticket.

![Service tickets list with status tabs](screenshots/web/ticket-01-list.png)

### 16.2 Decide a pending ticket

1. Open a ticket in **Pending Approval**.
2. Review **Visit details** (centre, service purpose, billing mode, equipment, raised by, raised/approved/started/completed times, owner verification, visit note), **Materials**, **Evidence**, **Feedback** and **History**.
3. Optionally change **Ticket billing mode** (Customer billable / Warranty / Contract / Internal) and click **Update billing mode**. Only a manager or system admin can change it; the change is recorded in ticket history and audit.
4. In the **Manager decision** card, type a **Manager note**. A note is required when returning or rejecting a ticket.
5. Click:
   - **Approve visit** — the ticket moves to **Approved** (work can start).
   - **Return for correction** — requires a note; sends the ticket back.
   - **Reject** — requires a note; closes the ticket as rejected.

![Pending ticket detail with manager decision buttons](screenshots/web/ticket-02-detail-pending-approval.png)

### 16.3 Track an in-progress ticket

An **In Progress** ticket shows the materials proposed or approved against the visit, the completion notes (once recorded), evidence, feedback and full history. Materials show their decision status (for example **Proposed**, **Approved**, **Rejected**).

![In-progress ticket detail with materials and history](screenshots/web/ticket-03-detail-in-progress.png)

### 16.4 Completed ticket and service report

A **Completed** ticket shows **Completion notes**, the **Feedback** rating and the history (completed). The **Service report** is generated automatically when the visit completes and is available from the ticket detail and from the service report endpoints (PDF download, signed-copy upload, amend and version list).

![Completed ticket detail with completion notes and feedback](screenshots/web/ticket-04-detail-completed.png)

**Service report actions on the ticket detail:** once a report exists, the **Service report** panel shows the report number, version, PDF status and signed-copy status, with actions to download the PDF, regenerate the PDF, upload the signed copy and amend the report. The report is stored as a versioned record.

## Chapter 17 — Inventory and stock operations

**Roles:** `inventory_user`, `master_data_admin` and `system_admin` can open the Inventory menus. Some actions are restricted:

- Opening stock and supplier receipts: `inventory_user` and `system_admin` only.
- Material pricing (sale price, GST, HSN/SAC) and cost: `master_data_admin` and `system_admin` only. `inventory_user` sees sale price/GST read-only and cannot see cost.
- Dispatch/receive/cancel transfers: `inventory_user` and `system_admin`.
- Decide movements (approve/reject): `inventory_user`, `master_data_admin`, `system_admin`. The submitter can never approve their own movement.
- Negative-stock override: `inventory_user` and `system_admin`.

### 17.1 Inventory dashboard

**Inventory → Inventory** shows pending material movements, stock on hand, filters and the ledger. Pending approval count and oldest age appear at the top. The **Projection health** panel (system admin only) lets you run a drift check comparing the balance projection with the immutable ledger.

![Inventory dashboard with pending movements, stock on hand and controls](screenshots/web/inventory-01-dashboard.png)

### 17.2 Materials master

1. **Inventory → Materials** lists the part master (code, name, category, pricing, GST, minimum level, stock status, image). Use tabs **All materials / Below minimum / No stock / All statuses / Active / Inactive / No image**, category and search (code, name, part number, barcode) to find a material.
2. Click **Add material** to create a new material: **Code** (immutable after creation), **Name**, **Unit**, **Category**, **Part number**, **Barcode**, pricing & tax (chargeable, sale price, GST %, HSN/SAC), stock rules (**Minimum level**, **Default location**, per-location minimums), description and image.
3. Click a material to open its detail: identity, stock by location (on hand, proposed, incoming pending, held, available, minimum, reorder, status, last movement), pricing & tax, description, stock rules and actions. Use **Edit** to change it, or **Deactivate** instead of deleting.
4. Each material row has quick actions **Record stock**, **Edit** and **Deactivate**.

![Materials list with stock status and filters](screenshots/web/inventory-02-materials-list.png)

![Add material form with identity, pricing, stock rules and image sections](screenshots/web/inventory-03-material-new.png)

![Material detail page with stock by location and pricing](screenshots/web/inventory-04-material-detail.png)

![Edit material form](screenshots/web/inventory-05-material-edit.png)

### 17.3 Stock locations

**Inventory → Stock locations** shows the **Location master** and the live **Availability** table (on hand, new, used/collected, held, available).

1. In **Add a location**, fill **Code**, **Name** and **Kind** (Stores / Van / Engineer) and click **Create location**. A van needs a warehouse store; an engineer kit needs a user; a store needs neither.
2. Use **Edit** / **Deactivate** on a location. Use the **Availability** filter (All / New / Used-collected) to see balances per material and location.

![Stock locations master and availability table](screenshots/web/inventory-06-stock-locations.png)

### 17.4 Record a stock movement and decide it

1. **Inventory → Inventory → Record stock movement** (or **Record stock** on a material row).
2. Choose the material from the list (search or scan a barcode).
3. Choose the movement type (opening stock posts immediately once per material and location; adjustments are proposed for a second inventory approver; used/damaged/returned/replaced are proposed), enter quantity, condition and reason as shown, then submit.
4. Open **Inventory** to see **Pending material movements**. Click a movement to open its detail: material, code, movement, condition, quantity, stock location, submitted by/at, ticket, decision, reason, commercial release, material slip, history and **Stock impact** (on hand, proposed, held, available).
5. On a proposed movement, the decision panel lets an authorised approver **Approve** or **Reject** (with a comment/reason). The system re-checks the projected stock when the decision is submitted. If stock would go negative, the override path requires `allow_negative` plus a non-blank override reason by an override-authorised role.

![Record stock movement — choose material](screenshots/web/inventory-07-record-stock.png)

![Stock movement detail with decision panel and stock impact](screenshots/web/inventory-08-movement-detail.png)

### 17.5 Supplier receipts

**Inventory → Supplier receipts** (inventory users and system admins) records stock received from a supplier against a GRN or invoice. It posts stock immediately — no approval is needed.

1. In **Record a receipt**, step 1 **Find the material**: scan/search or pick a material and click **Receive this material**.
2. Step 2 **Supplier + GRN/invoice**: enter supplier, GRN reference, invoice reference/date and location.
3. Step 3 **Check impact & save**: check the stock impact and save. Supplier, GRN and invoice values stay filled so you can record more materials quickly.
4. The **Recorded receipts** area lists past receipts with filters by supplier, material, search, etc.

![Supplier receipts page with receipt workflow and recorded receipts](screenshots/web/inventory-09-receipts.png)

### 17.6 Stock transfers

1. **Inventory → Stock transfers** lists transfers (Dispatched / in transit, Received, Cancelled) with filters and **New transfer**.
2. Click **New transfer**. Choose **Source location** and **Destination location**, add **Transfer lines** (scan or search material and quantity), type a **Reason** (10–500 characters), review the **Dispatch summary** and dispatch.
3. Dispatching reduces the source immediately and puts the quantity in transit until the destination receives it or the transfer is cancelled. Open a transfer to **Receive** it at the destination or **Cancel** it back to the source (stock-posting roles only).

![Stock transfers list](screenshots/web/inventory-10-transfers.png)

![New stock transfer form with source, destination, lines and reason](screenshots/web/inventory-11-transfer-new.png)

### 17.7 Stock holds

**Inventory → Stock holds** reserves stock for a job without consuming it. Holds reduce **available** stock, never **on-hand** stock. Fill **Material**, **Location**, **Quantity**, optional **Expires at** (default 30 days), **Source type** and **Source note**, then click **Create hold**. Active, released and expired holds are listed below.

![Stock holds page with the create form and list](screenshots/web/inventory-12-holds.png)

### 17.8 Cycle counts

1. **Inventory → Cycle counts** lists count sessions (Draft, Counting, Awaiting approval, Closed, Closed with rejections, Cancelled).
2. Click **New count**. Choose one **Stock location**, **Scope** (all active materials assigned/stocked, single category, or selected materials), optional **Note** and **Blind count** (required for inventory users; only a system admin can turn blind count off), review and start the count.
3. Counters enter counted quantities on the count sheet and submit. The difference (variance) becomes a **proposed adjustment**. Another inventory user (or system admin) must approve or reject each variance before stock changes. The submitter cannot approve their own adjustments.

![Cycle counts list with rules explanation](screenshots/web/inventory-13-cycle-counts.png)

![New cycle count setup form](screenshots/web/inventory-14-cycle-count-new.png)

## Chapter 18 — Commercial: quotations, approvals and finance export

**Roles:** `reporting_manager` and `system_admin` prepare and manage quotations. `accounts` approves commercial steps in the **Approval inbox** and handles the **Finance export**. Inventory roles verify stock when the quotation reaches that stage. See Chapter 2 for role homes.

### 18.1 Commercial register

1. Open **Work → Commercial register**. It is a read-only register of quotations with linked customer POs and conversion status.
2. The top cards show **Accepted**, **PO approved**, **Converted**, **Mismatches** and **Expiring in 7 days**.
3. Filter by **Search**, **Quotation status** (Draft, Pending approval, Commercial approved, Inventory verified, Issued, Accepted, Rejected, Expired), **PO status** (No PO yet, PO draft, PO pending approval, PO approved, PO rejected), **Centre**, **Engineer ID**, date range and min/max value; click **Apply filters** or **Clear filters**.
4. Each row shows the quotation number (or *Draft · no number yet*), version, PDF status, creation date, centre/ticket/CRM reference, total and GST, PO status, status pill and **›**. Click a row to open the quotation detail.

![Commercial register with KPIs, filters and quotation rows](screenshots/web/commercial-01-register-system-admin.png)

### 18.2 Create a draft quotation (web preparer)

1. From the register click **New quotation** (`/commercial/quotations/new`). Only `reporting_manager` and `system_admin` can prepare drafts; an accounts user sees a note that preparation is restricted (screenshot below).
2. In **Draft quotation** fill:
   - **Ticket (required)** — choose the ticket.
   - **Customer GSTIN** (optional) and **Valid until** (optional).
   - **Terms** and **Internal note for reviewers** (internal note never appears on the customer PDF).
   - **Contingency (₹)** — added after GST, outside the GST base.
3. In **Quotation lines**, click **Add part line** or **Add service line**. For a part line choose the **Material** from the master search; for a service line choose a service from the Service Master (the server applies the standard charge, GST, SAC/HSN; you can adjust deliberate overrides). Fill **Qty**, **Unit**, **Rate**, **Discount** and **GST %** as needed; remove a line with **Remove**.
4. Click **Create draft quotation**. The quotation is saved as **Draft** with a server-computed tax summary (CGST/SGST/IGST, totals, contingency).

![New quotation form](screenshots/web/commercial-02-new-quotation.png)

![Accounts user opening New quotation sees the preparation-restriction note](screenshots/web/commercial-08-new-quotation-accounts-restricted.png)

### 18.3 Quotation detail and lifecycle actions

The quotation detail page has a summary (status, version, PDF status, centre, ticket, requester, engineer, CRM reference, dates, GSTIN, place of supply, terms), **Quotation context** (internal note and field-captured files — read-only), **Quotation lines** with tax, **GST split and totals**, **Stock verification**, **Quotation approval chain**, **Linked purchase order**, **Delivery and send history** and **Parts releases**.

The **Quotation actions** panel changes with status:

| Stage | Who acts | Action on screen |
|---|---|---|
| Draft | Preparer (`reporting_manager`/`system_admin`) | **Save draft changes**, **Submit for approval**, **Amend to new version** |
| Pending Approval | `accounts` in **Approval inbox** | **Approve step** or **Reject step** (rejections need a reason) |
| Commercial approved | Inventory role | **Approve stock verification** or **Return with reason** (with stock snapshot per line) |
| Inventory verified | Preparer | **Issue to customer** (also generates the PDF; a quotation number is allocated on first issue), **Generate PDF** / **Regenerate PDF**, **Send signed link** |
| Issued | Preparer/Accounts | Record customer response: **accepted** / **rejected**; on acceptance the quotation becomes **Accepted** |
| Accepted | Preparer (`reporting_manager`/`system_admin`) | Capture the customer PO (see 18.5); Inventory role records **parts releases** for customer-billable chargeable consumption |

Key screens:

![Quotation detail — Draft with Submit for approval action, lines, totals and context](screenshots/web/commercial-04-quotation-detail-draft.png)

![Quotation detail — Pending approval (preparer view showing the approval chain)](screenshots/web/commercial-03-quotation-detail-pending.png)

![Quotation detail seen by the Accounts user with a link to the Approval inbox](screenshots/web/commercial-09-quotation-detail-accounts.png)

### 18.4 Accounts: review and decide in the Approval inbox

1. Open **Work → Commercial approvals** (`/commercial/approvals`). The Approval inbox lists quotation and purchase-order steps waiting on you, in chain order.
2. Each card shows the item (quotation or PO), age, value, step, centre/ticket, document status, requester, engineer, GSTIN, place of supply, valid until, PDF status, terms, internal note, lines with tax and totals, and the **Approval chain**.
3. Type an optional **Reason** (required to reject, optional to approve) and click **Approve step** or **Reject step**.
4. Decided items move to **Recently decided**.

![Accounts user Approval inbox with the pending quotation step](screenshots/web/role-04-accounts-home-approvals.png)

![Approval inbox — reporting manager view when nothing is waiting](screenshots/web/commercial-05-approvals-manager-empty.png)

> **Note:** The `system_admin` can open the Approval inbox page, but the approval step belongs to the **Accounts** role; a system admin sees *"Nothing waiting on you"* unless a rule targets their role. Use the `accounts` account to approve commercial steps.

### 18.5 Purchase orders and parts releases

- After a quotation is **Accepted**, the quotation detail exposes the linked purchase order section. The preparer records the customer PO (PO number, date, GSTIN, contact, billing/delivery address, terms, lines and document attachment). A PO is approved by the accounts role; mismatches between PO and quotation values must be explained.
- **Parts releases** (inventory roles) are recorded from the quotation detail for customer-billable chargeable consumption after the quotation is customer-accepted. Each release posts stock; a release can be **Reversed** with a reason.

### 18.6 Finance export

1. Open **Work → Commercial → Finance export** (the route is `/commercial/finance-export`; available to dashboard approver roles and accounts).
2. The page explains audience and scope: internal finance handoff, company-wide, including customer GSTINs, quotation values, approved POs and parts releases. No invoice or payment data is created.
3. Choose the **Handoff window** with **From (inclusive)** and **To (inclusive)** dates (leave both blank for all dates; for all dates you must first click **Confirm all-dates scope**).
4. Review the **Preview counts** and **Export summary** (quotations issued/accepted, approved purchase orders, parts releases, window).
5. Click **Download CSV** or **Download JSON**. CSV carries a `record_type` column (quotation / purchase_order / parts_release) with stable Anita IDs. Previews are recorded as preview events; downloads as exports.

![Finance export page with scope, window, preview counts and downloads](screenshots/web/commercial-10-finance-export-accounts.png)

## Chapter 19 — Master data and bulk import

**Roles:** `master_data_admin` and `system_admin`.

### 19.1 Catalogue models

1. Open **Master data → Catalogue models**. The list shows every model with **Model**, **Brand · Family**, **Status** (Active/Inactive · Published/Not published) and **Usage** (how many equipment records use it).
2. In **Create model**, fill **Product code** (permanent identifier; cannot be edited later), **Name**, **Brand**, **Family**, **Public description** (0/2000), **Status** (Active/Inactive) and tick **Publish to the website** if required, then click **Create model**. Publishing saves the flag and description; the public catalogue is not live yet.
3. Use **Search models** and the **All / Active / Inactive / Published** tabs to find a model. Use **Edit** to change a model and **History** to see its audit history. **Review equipment** opens the equipment linked to that model.

![Catalogue models page with create form and model list](screenshots/web/master-01-catalogue-models.png)

### 19.2 Service types

1. **Master data → Service types** lists the visit purposes a field engineer can choose on the Android app, whether each requires manager approval, the checklist items and how many tickets use each type.
2. In **New service type**, fill **Label** (shown to engineers) and **Code** (permanent; saved lower-case with spaces/hyphens converted to underscores), add **Checklist** items (up to 50 items, 200 characters each; use ↑/↓ to reorder, **Remove** to delete, **Add item** to add) and set **Requires manager approval** (on: new tickets start Pending Approval; off: start Approved unless an active approval rule still applies). Click **Create service type**.
3. Use the search, **Status** (All/Active/Inactive) and **Approval** filters. Each type shows **History** and **View reports**.

![Service types admin page](screenshots/web/master-02-service-types.png)

### 19.3 Services (billable Service Master)

1. **Master data → Services** lists the billable services engineers can add to a quotation.
2. In **New service**, fill **Name**, **Code**, **Description**, **SAC / HSN code**, **Standard charge (rupees)** and **GST rate (%)**, then click **Create service**. The server applies the standard charge, SAC/HSN and GST rate to every quotation line for this service; field users never see or enter the price.
3. Use the search and **Status** filters, and **History** on each service.

![Services admin page](screenshots/web/master-03-services.png)

### 19.4 Model review queue

**Master data → Model review** lists equipment saved from the field with a free-text model (no catalogue model). Use the **Pending**, **Approved**, **Rejected** and **All** tabs, sort oldest/newest and search. For each pending item, review the equipment details and either link it to a catalogue model (approve) or reject it with a note. The training data has no pending items, so the queue shows *"The queue is clear"*.

![Model review queue](screenshots/web/master-04-model-review.png)

### 19.5 Equipment history

Open **Review equipment** from a model or from the review queue. The **Equipment & service history** page shows the equipment header (make, model, serial), nameplate photo status, **Centre**, **Review state**, **Make**, **Serial number**, **Asset reference**, **Status**, **Installed**, **Warranty until**, **Printed model**, **Catalogue model** and the linked **Service history** tickets.

![Equipment and service history page](screenshots/web/master-05-equipment-history.png)

### 19.6 Bulk import

1. Open **Master data → Bulk import**. The page explains the six-step workflow: **1. Choose dataset → 2. Download & fill template → 3. Upload & validate → 4. Review errors / preview → 5. Confirm → 6. Results**.
2. Choose a dataset:
   - **Materials & prices** — create new materials (`create_only`) or update existing materials by code (`upsert`) with pricing, GST, chargeability, cost, minimum level and default location.
   - **Opening stock** — post direct opening stock for existing materials at existing active locations. Each material/location pair can be opened only once and must have no prior movements or pending proposals.
3. Click **Download Materials & prices CSV template** or **Download Opening stock CSV template** and fill it with the exact header and UTF-8 comma-separated format.
4. Upload the CSV and validate (dry run). Review the validation errors or preview; fix the CSV and upload again while errors remain.
5. Confirm the import. It is one all-or-nothing transaction with no automatic undo.
6. Download the result report or error report CSV and check the records. **Recent import batches** lists earlier batches with status and links to detail/result/error downloads.

![Bulk import page with dataset cards, workflow and recent batches](screenshots/web/master-06-bulk-import.png)

### 19.7 Audit

1. Open **Insight → Audit**. The page is a read-only, role-masked audit trail across permitted entities.
2. Use **Filters**: **Entity** (All permitted entities or one entity such as Material, Inventory Transaction, Centre, Model, Service Type, Equipment, Audit Log, etc.), **Entity ID**, **Action** (exact action or namespace prefix such as `material` or `material.*`), **Actor**, **Reason**, **From date (UTC)**, **To date (UTC)** and **Rows per page** (50 / 100 / 200). Click **Apply audit filters**.
3. The **Audit events** table lists the matching events. Click **Export filtered CSV** to download the same filtered, masked rows.
4. Audit events cannot be edited or deleted from the UI or API. Price/GST and cost/valuation values are masked according to your role. The documented retention policy is 7 years; automated purge/archival is not yet implemented.

![Audit page with filters and audit events](screenshots/web/master-07-audit.png)

## Chapter 20 — Reports and exports

**Roles:** `reporting_manager`, `master_data_admin`, `system_admin` and `inventory_user`.

1. Open **Insight → Reports**. The page has two tabs: **Visits** and **Materials**.
2. **Visits** filters: **Date range (UTC calendar days)** From/To, **District**, **Status** (Draft, Submitted, Pending Approval, Approved, In Progress, Awaiting Information, Completed, Rejected, Cancelled), **Approval state**, **Centre**, **Engineer**, **Service type**, **Model**. Use **Quick dates** (All time, Today, Last 7 days, This month), then **Apply filters** or **Clear all filters**.
3. **Materials** filters: date range, **Centre**, **Recorded by**, **Material**, **Transaction** (Used, Damaged, Field return, Replaced, Adjustment, Opening stock, Supplier receipt, Transfer out, Transfer in, Parts issue, Issue reversal), **Status** (Proposed, Approved, Rejected).
4. The header shows the number of rows in all pages. The explanation line shows the scope for your role (for example visits you recorded/manage/team visits; material transactions you or your team recorded). Inventory users see inventory-wide material transactions; other roles see their own/team scope.
5. Click **Download CSV** or **Download JSON** to export all rows matching the filters (maximum 10,000 rows). Exports include dated filenames and headers (`X-Export-Truncated`, `X-Export-Row-Count`, `X-Export-Row-Cap`, `X-Export-Scope`, `X-Export-Scope-Label`; the JSON body includes `row_count`, `row_cap`, `truncated`, `scope`). When truncated, narrow the filters.

![Reports — Visits tab with filters and export buttons](screenshots/web/reports-01-visits.png)

![Reports — Materials tab with filters and export buttons](screenshots/web/reports-02-materials.png)

## Chapter 21 — Notifications

**Roles:** every signed-in role has a personal inbox. The System admin also sees the delivery monitor.

1. Open **Insight → Notifications**. The header shows your unread count (for example *0 unread notifications*).
2. Use the tabs **Unread**, **All** and **Archived** to filter. Notifications include approval alerts, acknowledgements and delivery updates addressed to you.
3. Click **Mark read** on a notification, or **Mark all read** to clear the unread list.
4. **System admin only — Delivery monitor:** the lower panel shows outbox-wide delivery health: **Pending backlog**, **Oldest pending**, **Failed**, **Sent**, measured at the page load time. Use **Refresh delivery health** to reload. Filter by **Status** (All / Pending / Sent / Failed), **Template**, **From date** and **To date** and click **Apply delivery filters**. Recipient phones are masked; no payloads are shown.

![Notifications inbox for a manager role](screenshots/web/notifications-01-inbox-manager.png)

![Notifications page for System admin with the Delivery monitor](screenshots/web/notifications-02-system-admin.png)

## Chapter 22 — Administration: users, teams and configuration

**Roles:** `system_admin` only.

### 22.1 Users

1. Open **Administration → Users**. The page lists all staff accounts (for example 7 accounts) with status, phone, roles, team and actions.
2. The **Approval coverage** card checks inventory approver coverage: **Normal movements** (at least 2 active approvers among inventory user, master-data admin, system admin) and **Negative-stock overrides** (at least 2 active override approvers among inventory user, system admin). The status shows **Covered** when ready.
3. In **New staff account**, fill **Phone**, **Name**, **Email**, **Employee code**, choose a **Team** (No team or a team such as Field Operations) and tick the **Roles** the person needs: Field visitor / service engineer, Reporting manager, Master-data administrator, Inventory / store user, Website / content administrator, System administrator. Click **Create user**.
4. Open an existing account card to view/edit its details; click **Save changes**. Role changes apply to the next request.

![Administration — Users page with approval coverage and new staff account form](screenshots/web/admin-01-users.png)

### 22.2 Teams

1. Open **Administration → Teams**. The page lists teams and the manager whose approvals and scope apply to their members.
2. In **New team**, type a **Name**, choose a **Manager** (or No manager) and click **Create team**.
3. On an existing team card change the name or manager and click **Save changes**. The card shows the member count.

![Administration — Teams page](screenshots/web/admin-02-teams.png)

### 22.3 Configuration

1. Open **Administration → Configuration**. The page explains that mandatory fields and notification templates are read-only environment-backed settings that require a deployment to change.
2. **Company tax profile** is editable here: **Legal name**, **GSTIN**, **GST state** (select the state code and name from the list, for example 27 - Maharashtra) and address fields. Click **Save tax profile**. This profile determines the seller GST state and identity on quotations; when no profile is saved the deployment environment values are used.
3. The **Mandatory centre fields** and **Notification templates** panels list the current read-only configuration.

![Administration — Configuration page with company tax profile](screenshots/web/admin-03-configuration.png)

---

# Part 5 — SOP Quick-Reference Catalogue

Use these SOP cards as day-to-day checklists. Each card refers to the detailed chapter with screenshots.

## SOP-FLD-01 — Capture and submit a new centre request
- **Owner:** Field engineer (`field_visitor`) · **Tool:** Android app · **Details:** Chapter 8
- **Trigger:** A visit finds a centre that is not in the approved master.
- **Inputs:** Signboard/letterhead photo or manual details; centre name, phone, address line 1, district, PIN (required); owner, contact person, services, working hours optional.
- **Steps:** Home → **Capture a centre** → photo (or **Don't allow → Enter details manually**) → check **Review centre** fields → **Check for duplicates** → **Submit for approval** → note the request reference → **Back to home → My proposals** to track.
- **Expected result:** Request status **Pending**; appears in web **Centre approvals** queue; requester notified on decision.
- **Exceptions:** Missing required field → message under the field / **STILL NEEDED** list. Duplicate match found → do not submit; report the existing centre or let the reviewer link/reject as duplicate.
- **Evidence/audit:** Submission record, request reference, change-request history, audit trail.

## SOP-FLD-02 — Raise a service ticket for installed equipment
- **Owner:** Field engineer · **Tool:** Android app · **Details:** Chapter 9
- **Trigger:** A centre requests a visit; equipment is at an approved centre.
- **Inputs:** Approved centre, installed equipment (or add equipment by nameplate capture), service purpose, visit note.
- **Steps:** Home → **Start a service ticket** → search/choose centre → **Start service ticket** on the equipment (or **Create a ticket without equipment**) → choose **SERVICE PURPOSE** → enter **What is the visit for?** → **Create service ticket** → view ticket status; tap **Refresh** after manager approval.
- **Expected result:** Ticket created; **Pending Approval** when the purpose needs approval, otherwise **Approved**. Manager approves (Chapter 16, SOP-TKT-01); ticket becomes **In Progress**.
- **Exceptions:** No ticket appears under **My tickets** → check you are signed in as the right user and tap **Refresh**. Ticket stays Pending → manager has not decided.
- **Evidence/audit:** Ticket history events (created, approved, status changed, material proposed, outcome recorded, completed).

## SOP-FLD-03 — Record material used, returned, replaced or damaged
- **Owner:** Field engineer · **Tool:** Android app · **Details:** Chapter 10
- **Trigger:** Material is consumed, damaged, returned or replaced during the visit.
- **Inputs:** Material from the master list, quantity, movement, condition, optional reason and material slip photo.
- **Steps:** Open ticket → **MATERIALS → Add** → search/scan material → enter **Quantity** → choose **Movement** and **Condition** → optional **Reason**/**Attach material slip** → **Submit for approval** → confirm receipt → **Back to ticket**.
- **Expected result:** Movement **Proposed**; inventory approver decides in web **Inventory** (SOP-INV-01). Stock changes only after approval.
- **Exceptions:** Serialised material requires a serial/part serial. Negative projected stock is blocked unless an authorised override is used (web).
- **Evidence/audit:** Movement record, ticket history, audit log.

## SOP-FLD-04 — Record the visit outcome and complete the visit
- **Owner:** Field engineer · **Tool:** Android app · **Details:** Chapter 11
- **Trigger:** Visit finished, or work cannot continue at the site.
- **Inputs:** Outcome choice (**Job completed**, **Parts awaited**, **Under observation**, **Incomplete**), completion notes, completion photo (Job completed), owner verification code (Job completed), follow-up date (Under observation).
- **Steps:** Open ticket → **Complete visit** → choose **VISIT OUTCOME** → fill notes/reason → for **Job completed** attach completion photo and enter the owner verification code → for **Under observation** choose a follow-up date → tap the bottom action button.
- **Expected result:** **Job completed** → ticket **Completed**, service report generated. Other outcomes → ticket stays **In Progress** with outcome recorded; manager notified.
- **Exceptions:** *"Wait for all material transactions to be approved or rejected."* → inventory must decide proposed movements first. *"Choose a follow-up date for under observation."* → pick a date. *"Explain why the under-observation follow-up is being closed."* → add a reason when completing a follow-up ticket.
- **Evidence/audit:** Ticket events, completion evidence attachment, verification record, service report.

## SOP-FLD-05 — Service report and customer feedback
- **Owner:** Field engineer · **Tool:** Android app (web office can also view/download/upload/amend) · **Details:** Chapter 12, 16
- **Trigger:** Ticket is Completed.
- **Steps:** Open completed ticket → **SERVICE REPORT → View service report** → **View PDF** → optional **Upload signed copy** → in **FEEDBACK** choose 1–5 and optional comment → **Send feedback**.
- **Expected result:** Report PDF available with report number/version/status; signed copy (if uploaded) shown; feedback saved on the ticket.
- **Exceptions:** Report still shows not generated → wait/reload; the office can regenerate from the web ticket detail.
- **Evidence/audit:** Service report record and versions; feedback on ticket.

## SOP-FLD-06 — Prepare a quotation draft for the office
- **Owner:** Field engineer · **Tool:** Android app · **Details:** Chapter 13
- **Trigger:** Customer needs a commercial quotation for parts/services on the visit.
- **Inputs:** Ticket, part lines from material master, service lines from Service Master, quantities, optional office note and files.
- **Steps:** Open ticket → **COMMERCIAL → View quotations** → **New quotation** → add part/service via master search → set quantities → optional **Valid until**, **Note for the office**, **Add files** → **Create draft quotation**.
- **Expected result:** **Draft** quotation linked to the ticket; pricing hidden until the office issues it. Office picks it up in the Commercial register (SOP-COM-01).
- **Exceptions:** Cannot find a service/material → ask the master-data admin to activate it in the master.
- **Evidence/audit:** Quotation record, internal note/files for the office, audit trail.

## SOP-CEN-01 — Decide a centre proposal or update
- **Owner:** `reporting_manager`, `master_data_admin`, `system_admin` · **Tool:** Web · **Details:** Chapter 15
- **Trigger:** A pending request appears in **Centre approvals** (badge on the menu).
- **Steps:** Open **Work → Centre approvals** → open the request → read proposed values and **Approval readiness** → handle **Possible duplicates** (tick confirmation, link, or reject as duplicate) → write **Reviewer note** if returning/rejecting → click **Approve**, **Return for correction** or **Reject**.
- **Expected result:** Approve creates/updates the centre (code generated on approval; version increments on update); return/reject notifies the requester with the note. Centre page shows history.
- **Exceptions:** Missing mandatory fields/tax ID warnings in readiness → return for correction with a clear note.
- **Evidence/audit:** Change-request record, reviewer identity, centre version history, audit log.

## SOP-TKT-01 — Decide a pending service ticket
- **Owner:** `reporting_manager`, `system_admin` · **Tool:** Web · **Details:** Chapter 16
- **Trigger:** A ticket is **Pending Approval**.
- **Steps:** **Work → Service tickets → Pending approval** → open ticket → review details, materials, evidence, history → set **Ticket billing mode** if needed → type **Manager note** → **Approve visit**, **Return for correction** or **Reject**.
- **Expected result:** Approved ticket moves to **Approved** and the engineer can start work; returned/rejected ticket is closed/returned with the note.
- **Exceptions:** Ticket not visible → it belongs to another team/manager; use an admin account if needed.
- **Evidence/audit:** Ticket history event with actor and note; audit log.

## SOP-TKT-02 — Review completion and service report (office)
- **Owner:** `reporting_manager`, `system_admin` · **Tool:** Web · **Details:** Chapter 16
- **Trigger:** Ticket is **Completed**.
- **Steps:** Open the completed ticket → check **Completion notes**, **Feedback**, materials and history → service report panel: download PDF, regenerate PDF, upload signed copy or amend the report as required.
- **Expected result:** Correct service report and signed copy on record; ticket data consistent with the field outcome.
- **Exceptions:** Report missing → use regenerate; amend creates a new report version.
- **Evidence/audit:** Service report versions, audit trail.

## SOP-INV-01 — Decide a proposed material movement
- **Owner:** `inventory_user`, `master_data_admin`, `system_admin` (not the submitter) · **Tool:** Web · **Details:** Chapter 17.4
- **Trigger:** Pending material movement appears on the Inventory dashboard.
- **Steps:** **Inventory → Inventory** → open the pending movement → check material, movement, quantity, condition, ticket, stock impact → **Approve** or **Reject** with a comment.
- **Expected result:** Approve applies the signed quantity to the balance and condition buckets in one transaction; reject closes without stock change.
- **Exceptions:** Negative projected stock blocked (`NEGATIVE_STOCK_BLOCKED`) → reject, or override with `allow_negative` + non-blank override reason by an override-authorised role.
- **Evidence/audit:** Movement ledger, decision, audit log, ticket history.

## SOP-INV-02 — Record a supplier receipt
- **Owner:** `inventory_user`, `system_admin` · **Tool:** Web · **Details:** Chapter 17.5
- **Trigger:** Stock is received from a supplier with GRN/invoice.
- **Steps:** **Inventory → Supplier receipts** → **Receive this material** → enter supplier, GRN, invoice and location → check impact → save. Repeat per material (supplier/GRN/invoice stay filled).
- **Expected result:** Stock posts immediately; receipt appears in **Recorded receipts**.
- **Exceptions:** Serialised material needs serial numbers per unit. Wrong material → use the correct one; do not duplicate.
- **Evidence/audit:** Receipt record, ledger rows, audit log.

## SOP-INV-03 — Create and process a stock transfer
- **Owner:** `inventory_user`, `system_admin` (dispatch/receive/cancel) · **Tool:** Web · **Details:** Chapter 17.6
- **Trigger:** Stock must move between store, van or engineer kit.
- **Steps:** **Inventory → Stock transfers → New transfer** → source and destination → add material lines (scan/search, quantity) → reason (10–500 characters) → dispatch. At the destination open the transfer and **Receive**; or **Cancel** to return to source.
- **Expected result:** Dispatch reduces source and shows in-transit; receive adds to destination; cancel returns to source.
- **Exceptions:** Inactive location/material cannot be used. Serialised lines need serials.
- **Evidence/audit:** Transfer record and lines, movement rows, audit log.

## SOP-INV-04 — Place or release a stock hold
- **Owner:** Inventory roles (create); release per permission · **Tool:** Web · **Details:** Chapter 17.7
- **Trigger:** Stock must be reserved for a job without consuming it.
- **Steps:** **Inventory → Stock holds** → fill material, location, quantity, optional expiry, source type/note → **Create hold**. List shows active, released and expired holds; release when no longer needed.
- **Expected result:** **Available** stock reduces; **on-hand** does not change. Release restores available.
- **Evidence/audit:** Hold record, audit log.

## SOP-INV-05 — Run a cycle count
- **Owner:** Inventory user counts; a second inventory user or system admin approves variances · **Tool:** Web · **Details:** Chapter 17.8
- **Trigger:** Periodic physical stock verification.
- **Steps:** **Inventory → Cycle counts → New count** → choose location and scope → start count → enter counted quantities → submit → second approver approves/rejects each proposed variance adjustment.
- **Expected result:** Approved variances post as adjustments; session closes.
- **Exceptions:** Submitter cannot approve own variance; blind count hides expected until submit (system admin can turn off).
- **Evidence/audit:** Count session/lines, variance movements, audit log.

## SOP-COM-01 — Prepare and submit a quotation
- **Owner:** `reporting_manager`, `system_admin` · **Tool:** Web · **Details:** Chapter 18
- **Trigger:** A ticket needs a quotation (office decides from ticket/commercial workspaces or a field draft).
- **Steps:** **Work → Commercial register → New quotation** (or open the field draft) → choose ticket → add part/service lines from master → set qty/rate/discount/GST, terms, GSTIN, valid until, contingency → **Create draft quotation** / **Save draft changes** → **Submit for approval**.
- **Expected result:** Status **Pending Approval**; appears in the Accounts **Approval inbox**.
- **Exceptions:** Missing HSN/SAC on taxable lines blocks issue → correct the line. Draft can be **Amended to new version**.
- **Evidence/audit:** Quotation record/versions, audit trail.

## SOP-COM-02 — Accounts: approve or reject a commercial step
- **Owner:** `accounts` · **Tool:** Web · **Details:** Chapter 18.4
- **Trigger:** Card appears in **Commercial approvals** inbox.
- **Steps:** **Work → Commercial approvals** → review document summary, lines, totals and approval chain → type reason → **Approve step** or **Reject step**.
- **Expected result:** Approved step advances the quotation (to stock verification); rejection closes the step with the reason recorded. Decision appears in **Recently decided**.
- **Evidence/audit:** Approval decision record, audit trail.

## SOP-COM-03 — Stock verification, issue, send and customer acceptance
- **Owner:** Inventory role verifies stock; preparer issues/sends; customer response recorded by authorised user · **Tool:** Web · **Details:** Chapter 18.3
- **Trigger:** Quotation is **Commercial approved**.
- **Steps:** Inventory role opens quotation → **Approve stock verification** (or **Return with reason**) → preparer clicks **Issue to customer** (generates PDF, assigns number) → **Send signed link** → record customer response (accepted/rejected) → quotation becomes **Accepted** or **Rejected**.
- **Expected result:** Issued quotation has number, issued date and PDF ready; accepted quotation allows PO capture and parts releases.
- **Exceptions:** Company GST state not configured → system admin sets **Company tax profile** (Chapter 22.3). Expired validity → amend to a new version.
- **Evidence/audit:** Stock verification snapshot, approval chain, delivery/send history, PDF record, audit trail.

## SOP-COM-04 — Capture customer PO, approve PO and release parts
- **Owner:** Preparer (`reporting_manager`/`system_admin`) records PO; `accounts` approves PO; inventory role records/reverses parts release · **Tool:** Web · **Details:** Chapter 18.5
- **Trigger:** Quotation is **Accepted** and customer issues a PO.
- **Steps:** Open accepted quotation → Linked purchase order → capture PO number/date/GSTIN/contact/addresses/terms/lines/document → Accounts approves the PO step in Approval inbox → inventory role records **parts release** (quantity per part line) for customer-billable chargeable consumption; **Reverse release** with a reason if needed.
- **Expected result:** PO approved (mismatches require an explanation); release deducts stock; reversal restores.
- **Evidence/audit:** PO record and approval decisions, parts release rows and ledger movements, audit trail.

## SOP-COM-05 — Finance export handoff
- **Owner:** Authorised dashboard approver / `accounts` · **Tool:** Web · **Details:** Chapter 18.6
- **Trigger:** Period-end or finance request for commercial data.
- **Steps:** **Work → Commercial register → Finance export** → set handoff window From/To (or confirm all-dates) → review preview counts/summary → **Download CSV** or **Download JSON**.
- **Expected result:** File of issued/accepted quotations, approved POs and parts releases with stable IDs; preview/export events recorded.
- **Exceptions:** Missing GSTIN/place of supply exported as recorded → fix source record and re-export. No invoice data created.
- **Evidence/audit:** Export events and audit trail.

## SOP-MDM-01 — Maintain models, service types and services
- **Owner:** `master_data_admin`, `system_admin` · **Tool:** Web · **Details:** Chapter 19.1–19.3
- **Steps:** Use **Create model**, **New service type**, **New service**; edit/inactivate existing records; check **History**; use **View reports**/review links for usage.
- **Expected result:** Field app pickers and quotations use the updated master records.
- **Exceptions:** Codes are permanent; deactivate instead of deleting.

## SOP-MDM-02 — Review equipment models from the field
- **Owner:** `master_data_admin`, `system_admin` · **Tool:** Web · **Details:** Chapter 19.4–19.5
- **Trigger:** Equipment saved with a free-text model appears in **Model review → Pending**.
- **Steps:** Open **Master data → Model review** → open pending item → review equipment detail and history → link to the correct catalogue model (approve) or reject with a note.
- **Expected result:** Equipment linked to an approved model; queue count reduces.
- **Evidence/audit:** Equipment review state, reviewed by/at, audit log.

## SOP-MDM-03 — Bulk import materials or opening stock
- **Owner:** `master_data_admin`, `system_admin` · **Tool:** Web · **Details:** Chapter 19.6
- **Steps:** **Master data → Bulk import** → choose dataset → download template and fill → upload & validate (dry run) → review errors/preview → fix and re-upload if needed → **Confirm** → download result/error report CSV.
- **Expected result:** One all-or-nothing import batch with downloadable reports.
- **Exceptions:** Any validation error blocks apply. Opening stock only once per material/location with no prior movements/pending proposals. No automatic undo.

## SOP-MDM-04 — Review the audit trail
- **Owner:** `master_data_admin`, `system_admin` · **Tool:** Web · **Details:** Chapter 19.7
- **Steps:** **Insight → Audit** → set entity/action/actor/reason/date filters → **Apply audit filters** → review → **Export filtered CSV**.
- **Expected result:** Read-only, role-masked evidence of changes; exports mirror the table.
- **Exceptions:** Audit rows cannot be edited or deleted. Retention is 7 years by policy; purge/archival not automated.

## SOP-RPT-01 — Produce a visits or materials report/export
- **Owner:** `reporting_manager`, `master_data_admin`, `system_admin`, `inventory_user` · **Tool:** Web · **Details:** Chapter 20
- **Steps:** **Insight → Reports** → choose **Visits** or **Materials** → set filters/quick dates → **Apply filters** → review row count/scope → **Download CSV** or **Download JSON**.
- **Expected result:** Filtered export (max 10,000 rows) with truncated/scope headers.
- **Exceptions:** Export truncated → narrow filters. Empty list → check role scope and date range.

## SOP-ADM-01 — User and team administration
- **Owner:** `system_admin` · **Tool:** Web · **Details:** Chapter 22.1–22.2
- **Steps:** **Administration → Users** → check **Approval coverage** → **New staff account** → fill details, team, roles → **Create user**; edit existing account → **Save changes**. **Administration → Teams** → **New team** (name, manager) → **Create team** / edit → **Save changes**.
- **Expected result:** Staff can sign in with their role; teams route approvals/scope.
- **Exceptions:** Keep at least 2 active approvers for normal movements and negative-stock overrides (coverage card must stay **Covered**).

## SOP-ADM-02 — Maintain company tax profile and review configuration
- **Owner:** `system_admin` · **Tool:** Web · **Details:** Chapter 22.3
- **Steps:** **Administration → Configuration** → review read-only mandatory fields and notification templates → edit **Company tax profile** (legal name, GSTIN, GST state, address) → **Save tax profile**.
- **Expected result:** Quotations use the saved seller identity/state; missing profile falls back to environment values.

---

# Part 6 — Appendices

## Appendix A — Role permission matrix (as built)

Legend: ✓ = allowed in this build · – = not available to this role.

| Capability / screen | field_visitor | reporting_manager | master_data_admin | inventory_user | website_admin | system_admin | accounts |
|---|---|---|---|---|---|---|---|
| Web login and personal Notifications | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Android field app (centre capture, tickets, materials, outcome, report, quotation draft) | ✓ | – | – | – | – | – | – |
| Centre approvals queue and decisions | – | ✓ | ✓ | – | – | ✓ | – |
| Centre directory (view) | – | ✓ | ✓ | ✓ | – | ✓ | – |
| Propose centre correction | – | – | ✓ | – | – | ✓ | – |
| Contact verification panel (send code / approve) | – | ✓ | ✓ | – | – | ✓ | – |
| Service tickets list and manager decisions | – | ✓ | – | – | – | ✓ | – |
| Commercial register and New quotation (web preparer) | – | ✓ | – | – | – | ✓ | – (redirected to inbox) |
| Commercial Approval inbox / decide commercial steps | – | view only | – | – | – | ✓ (decides only if a rule targets system_admin) | ✓ |
| Inventory dashboard, Materials, Locations, Holds, Transfers, Cycle counts (view) | – | – | ✓ | ✓ | – | ✓ | – |
| Material movement decisions | – | – | ✓ | ✓ | – | ✓ | – |
| Material commercial pricing/cost edit | – | – | ✓ | – | – | ✓ | – |
| Opening stock, Supplier receipts, Transfer dispatch/receive, Parts release | – | – | – | ✓ | – | ✓ | – |
| Negative-stock override | – | – | – | ✓ | – | ✓ | – |
| Catalogue models, Service types, Services | – | – | ✓ | – | – | ✓ | – |
| Model review queue, Equipment history | – | – | ✓ | – | – | ✓ | – |
| Bulk import (Materials & prices, Opening stock) | – | – | ✓ | – | – | ✓ | – |
| Reports (Visits, Materials) + CSV/JSON export | – | ✓ | ✓ | ✓ | – | ✓ | – |
| Audit viewer + filtered CSV export | – | – | ✓ | – | – | ✓ | – |
| Notifications delivery monitor | – | – | – | – | – | ✓ | – |
| Users, Teams, Configuration (incl. tax profile) | – | – | – | – | – | ✓ | – |
| Finance export | – | ✓ | – | – | – | ✓ | ✓ |

> The matrix reflects the role sets in the live dashboard (`dashboard/domain/access.ts`) and the backend role gates. Where a page is reachable read-only, the action buttons still follow the stricter rule. When in doubt, try the action; the server checks the role again.

## Appendix B — Status reference

**Centre change request:** Pending (waiting for a decision) · Approved (centre created/updated) · Returned (sent back for correction) · Rejected (closed, no change).

**Centre record:** Active · Inactive · Merged. Version starts at v1 and increments on approved updates.

**Service ticket status:** Draft · Submitted · Pending Approval · Approved · In Progress · Awaiting Information · Completed · Rejected · Cancelled.

**Visit outcome (job outcome):** `complete` (Job completed — ticket closes) · `parts_awaited` (Parts awaited — ticket stays open) · `under_observation` (Under observation — follow-up date, ticket stays open) · `incomplete` (Incomplete — ticket stays open).

**Owner verification:** Not Issued → Issued (code sent/shown) → Verified (code entered correctly, within attempts/expiry).

**Material movement:** Proposed (awaiting decision, no stock change) → Approved (stock changes) or Rejected (no stock change). Movement types seen in the app: Used, Damaged, Returned, Replaced, Adjustment; web transaction filters also include Field return, Opening stock, Supplier receipt, Transfer out, Transfer in, Parts issue, Issue reversal.

**Stock transfer:** Dispatched / in transit → Received or Cancelled.

**Cycle count session:** Draft · Counting · Awaiting approval · Closed · Closed with rejections · Cancelled.

**Quotation:** Draft → Pending Approval → Commercial Approved → Inventory Verified → Issued → Accepted (or Rejected) / Expired. PDF status: Not Generated → Generated/Ready (regenerated on re-issue). Version increments with amendments (v1, v2...).

**Purchase order:** No PO yet · PO draft · PO pending approval · PO approved · PO rejected.

**Service report:** Generated automatically on completion; status such as Issued; PDF Ready; signed copy Not uploaded/Uploaded; versions listed over time.

**Import batch:** validation/dry-run states → applied/failed; result and error reports downloadable.

**Notifications:** Unread · Read · Archived per user; outbox delivery status Pending · Sent · Failed (system admin monitor).

## Appendix C — Common messages and fixes

| Message you may see | Where | What it means / what to do |
|---|---|---|
| *No access* | Any web page | Your role is not allowed on this screen. Use the correct role account or go back. |
| *Please sign in to continue* / redirected to login | Web | Your session ended. Sign in again. Always sign out at the end of the shift. |
| *You can only view your own or your team's tickets.* | Quotation/ticket pages | The record belongs to another team/manager. Ask the owner's manager or use a system-admin account for training. |
| *The phone number or password is incorrect.* | Android / web login | Re-type the phone with country code and the exact password. |
| *Enter a valid HTTPS server URL without a path or query.* | Android login | Correct the Server URL (no path/query/slash). Debug training build allows only local hosts over http. |
| *The quotation is awaiting Accounts approval...* | Quotation detail | Accounts must decide the step in the Approval inbox (Chapter 18.4). |
| *Web quotation preparation is restricted to reporting managers and system admins.* | New quotation (accounts) | Accounts users review and decide in the Approval inbox; they do not prepare drafts. |
| *Only web preparers (reporting manager or system admin) can set ...* | Field app quotation draft | Field users add master parts/services and quantities only; the office sets money headers. |
| *Pricing is hidden until the office issues this quotation.* | Android quotation draft | Normal for field users. The office sets prices and issues the document. |
| *Wait for all material transactions to be approved or rejected.* | Android complete visit | An inventory approver must decide every proposed movement on the ticket first. |
| *Still required: replacement photo* / *Upload evidence for each replaced part.* | Android complete visit | A `Replaced` material movement has no replacement photo linked to it. On the **Complete visit** screen open **Replacement evidence**, tap **Attach replacement photo** for each listed part and choose the photo; the warning clears when the upload succeeds. To prevent this in future, attach the replacement photo when recording the `Replaced` movement (Add material → **Material slip**). |
| *Choose a follow-up date for under observation.* | Android complete visit | Pick a future date using **Choose follow-up date**. |
| *Explain why the under-observation follow-up is being closed.* | Android/API complete visit | Add a reason when closing an under-observation ticket with **Job completed**. |
| *A note is required when returning or rejecting a ticket.* | Web ticket detail | Type the Manager note before clicking Return/Reject. |
| *Required when returning, rejecting or rejecting as a duplicate.* | Web centre request | Type the Reviewer note before returning/rejecting. |
| *NEGATIVE_STOCK_BLOCKED* | Web inventory decision | Approving would make stock negative. Reject, or use an authorised override with a reason. |
| *No stock transfers yet* / *No stock holds yet* / *No quotations yet* | Lists | Nothing recorded yet — use the New/Create button in the empty state. |
| *Nothing waiting on you* | Approval inbox | No approval step is currently assigned to your role/account. |
| *The queue is clear* | Model review | No equipment waiting for a model decision. |
| *No results for these filters* | Lists/reports | Clear or change filters. Check the scope note (own/team scope). |
| *PDF not generated* / *Not Generated* | Quotation/report | Generate the PDF from the quotation actions (or regenerate on the ticket detail). |
| *This host is not an approved Anita or Cloudflare endpoint.* | Android settings | Use the server URL issued by your administrator (approved host). |

## Appendix D — As-built scope, gaps and known limits

This manual documents the **live as-built application only**. The following points from the current build and the functional audit are known gaps or limits. They are listed so trainers do not promise features that are not available yet.

**Product / feature gaps**
- **Website catalogue is not live.** The **Publish to the website** flag and description on Catalogue models are saved, but the public website/catalogue surface is planned and not implemented.
- **No dedicated finance role.** Finance export access follows dashboard approver roles/accounts; no invoice or payment records are created (the page states this).
- **Reports are limited to Visits and Materials.** There are no ticket, quotation, PO, service-report or engineer reports; no PDF/Excel exports; no on-screen totals. Backend caps: 500 rows for report views, 10,000 rows for exports.
- **Ticket outcome is recorded from the Android app.** The web dashboard displays job outcome/completion details but has no UI to set the outcome; no ticket assignment/reassignment endpoint exists.
- **Android ships the field quotation variant only.** Field users add parts/services from the master and quantities; pricing, GST placement, approval and issue are done by the office on the web. Web quotation preparation is restricted to reporting managers and system admins.
- **No dashboard UI for some backend APIs:** centre contact-verification panel exists on the centre page; centre change-request creation from the web is via **Propose correction** for master-data/system admins; the Android app is the main route for centre-change proposals.
- **Negative-stock override:** the dashboard decision form does not expose negative-stock override fields in this build; overrides follow the backend API path (override-authorised roles, `allow_negative=true` + non-blank override reason).
- **Inventory manual vs live data:** `Testing_doc_manual/reset-baseline.ps1` creates a fixed inventory-focused baseline; it resets volumes, so do not run it on a shared training environment.
- **Audit retention:** 7 years is documented; automated purge/archival is not implemented. Audit rows are append-only and cannot be edited or deleted from UI/API.
- **Service report contract:** report versions exist; the report contract has no signature image, replacement-photo or missing-evidence fields beyond the signed-copy upload.
- **Session cookie policy:** an absolute (8h) and idle (30m) policy is defined in code but not enforced in this build; always sign out manually.
- **Model review queue:** equipment saved with a free-text model appears in **Model review**; in the training data the queue is empty.
- **Scope rules:** reporting managers/master-data admins see only their own/team tickets and quotations; the system admin sees all. Demo tickets created by the Local Admin account are therefore visible to the system admin, not to the reporting manager.
- **Security/scope audit findings:** dashboard BFF identity/record-scope findings are tracked in `docs/audit/dashboard-functional-audit.md` (AUD-01/AUD-02) and are being addressed separately; they do not change the steps in this manual.

## Appendix E — Local training setup and reset

These commands are for the local development stack on Windows. They change local data only.

**E.1 Clean baseline (fresh start, 7 accounts only)**
```powershell
powershell -ExecutionPolicy Bypass -File .\dev_setup_seed_v1.ps1 -Yes -SkipAndroid
```
This deletes the local database and attachment volumes (`docker compose down -v`), builds/starts the stack, runs migrations and `init-db` (roles, service types, default quotation approval rule) and creates the 7 training accounts. It never runs `seed-demo`.

**E.2 Add demo training data (centres, equipment, tickets, materials, stock, change requests)**
```powershell
docker compose --env-file deploy/local/.env -f deploy/local/docker-compose.dev.yml exec -T backend python -m app.cli seed-demo
```
Demo records: 3 centres (CTR-DEMO-001/002/003), 2 models, 2 equipment, 3 tickets (TKT-DEMO-0001 pending, 0002 in progress, 0003 completed), 3 materials (MAT-DEMO-001/002/003), 5 inventory transactions, 1 stock location (CENTRAL-STORE), 2 pending centre change requests.

**E.3 Inventory-focused baseline (materials INV-001/002/SER-001, VAN-01)**
```powershell
powershell -ExecutionPolicy Bypass -File .\Testing_doc_manual\reset-baseline.ps1
```
Resets the stack to a clean inventory baseline with CENTRAL-STORE, VAN-01 and the three INV-* materials (no transactions). For the screenshots in this manual, the training data also included service catalogue entries (`SRV-AMC`, `SRV-DIAG`, `SRV-INST`), a team (`Field Operations`) and quotations created through the application screens.

**E.4 URLs and endpoints**

| Item | Local value |
|---|---|
| Web dashboard | `http://127.0.0.1:3000` |
| Backend API / Swagger docs | `http://127.0.0.1:18010` / `http://127.0.0.1:18010/docs` |
| Health check | `http://127.0.0.1:18010/health` |
| PostgreSQL (host port) | `127.0.0.1:55432` (database `anita` / `anita_test`, user `anita`) |
| Android emulator server URL | `http://10.0.2.2:18010` |
| Physical Android device | `adb reverse tcp:18010 tcp:18010`, then server URL `http://127.0.0.1:18010` |

**E.5 Android app build/install (debug)**
```powershell
cd android
.\gradlew.bat :app:assembleDebug
adb install -r app\build\outputs\apk\debug\app-debug.apk
```
The debug build allows local `http` hosts (`localhost`, `127.0.0.1`, `10.0.2.2`); other hosts need `https://` on an approved host list.

## Appendix F — Glossary

| Term | Simple meaning |
|---|---|
| **Centre** | A customer site (clinic, hospital, diagnostic centre) where equipment is installed and service visits happen. |
| **Centre change request / proposal** | A request to create a new centre or update an approved centre; approved or returned by a reviewer. |
| **Submission** | The mobile/API record of captured field data (for example a centre capture). |
| **Change request** | The reviewable item created from a centre proposal or update (shown in the Centre approvals queue). |
| **Ticket (service ticket)** | A visit request for equipment at a centre; has a status and full history. |
| **Service purpose / service type** | Why the visit happens (AMC, preventive, breakdown, ad-hoc, business development, other); some need manager approval. |
| **Owner verification code** | A 6-digit code issued for the visit and confirmed with the customer/owner before a **Job completed** outcome. |
| **Service report** | The formal report (PDF, versioned) generated when a visit completes; includes number, version, status and signed-copy upload. |
| **Material master** | The list of parts/consumables with code, name, unit, pricing, GST, minimum levels and locations. |
| **Movement / transaction** | A record of stock change or proposed change: used, damaged, returned, replaced, adjustment, opening stock, supplier receipt, transfer, parts issue/reversal. |
| **Proposed / Approved / Rejected** | A movement's lifecycle: proposed (no stock change) → approved (stock changes) or rejected (no change). |
| **Stock hold** | A reservation of stock for a job; reduces available but not on-hand stock. |
| **Transfer** | Moving stock between stock locations (store, van, engineer kit). |
| **Cycle count** | Physical stock count; differences become proposed variance adjustments needing a second approver. |
| **Blind count** | A count where expected quantities/variance are hidden from the counter until submit. |
| **Quotation** | A commercial offer for parts/services on a ticket; goes through draft, approval, stock verification, issue, acceptance. |
| **PO (purchase order)** | The customer's order document linked to an accepted quotation. |
| **Parts release** | The inventory action that issues parts from stock against a customer-accepted quotation; can be reversed. |
| **Finance export** | A downloadable handoff (CSV/JSON) of issued/accepted quotations, approved POs and parts releases for finance. |
| **Approval inbox** | The accounts role's list of commercial steps waiting for a decision. |
| **Notification** | A message in your inbox about approval requests, decisions, acknowledgements or delivery updates. |
| **Audit trail** | A read-only, append-only record of changes and actions across permitted entities. |
| **Service Master / Services** | The billable service catalogue used to price quotation service lines (code, name, SAC/HSN, standard charge, GST). |
| **Catalogue model** | A master equipment model (product code, name, brand, family) used for equipment entry and model review. |
| **Model review** | The queue of equipment saved with a free-text model awaiting a master-data decision. |
| **Bulk import** | CSV upload workflow (Materials & prices or Opening stock) with mandatory dry-run validation and all-or-nothing apply. |

## Appendix G — Document control and revision history

| Version | Date | Author | Change summary |
|---|---|---|---|
| 1.0 | 31 December 2026 | Anita Field Service documentation team | First complete User Manual and SOP for the web dashboard and Android field application; 68 web screenshots and 32 mobile screenshots captured from the live local stack; as-built scope, roles, SOPs and gaps included. |

**Review cycle:** review after every release that changes screens, roles or field processes, or at least every quarter. **Document owner:** Operations / Training. **Feedback:** send corrections with the screen name and screenshot number to the product/training owner.

**Screenshot sources:** `User_Manual/screenshots/web/` and `User_Manual/screenshots/mobile/`. Capture scripts: `dashboard/scripts/capture-user-manual-web.mjs`, `User_Manual/scripts/mobile_util.py`.

*End of document.*
