# Role-Wise UI Testing Guide — Web & Mobile Application

> **Date:** 2026-12-19
> **Application:** Anita Medical Field Service — Web Operations Console
> (`http://127.0.0.1:3000`) and Android Field Service app
> (`com.anitamedical.fieldvisit.debug`).
> **Purpose:** Role-wise UI manual testing using the actual screenshots of every
> screen, with step-by-step actions and pass/fail checks.
> **Screenshot data:** captured against the local dev stack with demo records
> (including pending ticket `TKT-2026-ED87FB2B`, active ticket
> `TKT-2026-69A01A6F`, team `Field Team A`, hold on `Ultrasound probe gel`, and
> an uploaded image on `X-ray tube fuse 5A`).

---

## 1. Seeded accounts and environment

| Role | Phone | Password | Web dashboard | Mobile app |
| --- | --- | --- | --- | --- |
| `field_visitor` | `+919876543210` | `FieldDevPassw0rd!` | Login only; shows **No access** (field work is done on the mobile app) | Primary user: capture centre, add equipment, create ticket, add material |
| `reporting_manager` | `+919700000001` | `ManagerDevPassw0rd!` | Centre approvals, ticket approvals, commercial, centres, reports | Approver: ticket queue and approve/return/reject |
| `master_data_admin` | `+447700900003` | `MasterDataDevPassw0rd!` | Centre approvals, commercial, inventory, model review, material/model/service-type admin, reports | Approver view in app (ticket actions depend on approval rules) |
| `inventory_user` | `+447700900004` | `InventoryDevPassw0rd!` | Inventory movements approval, holds, locations, centres, reports/exports | Field-style ticket + material flows; no web admin |
| `website_admin` | `+447700900005` | `WebsiteDevPassw0rd!` | Centres list/detail only (all other pages no-access) | Field-style app; no approver actions |
| `system_admin` | `+919812345678` | `LocalDevPassw0rd!` | All pages including users, teams and configuration | Approver: ticket queue and decisions |

### 1.1 Starting the stack

```powershell
cd D:\Guruji\fieldvisit-ocr-local
powershell -ExecutionPolicy Bypass -File .\dev_setup_seed.ps1 -Yes
```

Verify before testing:

- [ ] `http://127.0.0.1:18010/health` returns `status: ok`.
- [ ] `http://127.0.0.1:3000/login` opens the web login page.
- [ ] Android app is installed on the emulator/device:
  `adb install -r android\app\build\outputs\apk\debug\app-*.apk`.
- [ ] Emulator server URL: `http://10.0.2.2:18010`; physical device:
  `adb reverse tcp:18010 tcp:18010` and server URL `http://127.0.0.1:18010`.

---

## 2. Role access matrix (Web + Mobile)

### 2.1 Web dashboard access by role

| Screen / URL | field_visitor | reporting_manager | master_data_admin | inventory_user | website_admin | system_admin |
| --- | --- | --- | --- | --- | --- | --- |
| `/login` | yes | yes | yes | yes | yes | yes |
| `/queue` (centre approvals) | no-access | yes | yes | no-access | no-access | yes |
| `/tickets` (ticket approvals) | no-access | yes | no-access | no-access | no-access | yes |
| `/commercial`, `/commercial/*` | no-access | yes | yes | no-access | no-access | yes |
| `/inventory`, `/inventory/[id]` | no-access | no-access | yes | yes | no-access | yes |
| `/inventory/holds` | no-access | no-access | yes | yes | no-access | yes |
| `/inventory/locations` | no-access | no-access | yes | yes | no-access | yes |
| `/centres`, `/centres/[id]` | no-access | yes | yes | yes | yes | yes |
| `/reports` (visits/materials/exports) | no-access | yes | yes | yes | no-access | yes |
| `/equipment/review` | no-access | no-access | yes | no-access | no-access | yes |
| `/admin/materials` | no-access | no-access | yes | no-access | no-access | yes |
| `/admin/models` | no-access | no-access | yes | no-access | no-access | yes |
| `/admin/service-types` | no-access | no-access | yes | no-access | no-access | yes |
| `/admin/users` | no-access | no-access | no-access | no-access | no-access | yes |
| `/admin/teams` | no-access | no-access | no-access | no-access | no-access | yes |
| `/admin/config` | no-access | no-access | no-access | no-access | no-access | yes |

> **Important:** The sidebar shows base navigation links (Approvals, Tickets,
> Commercial, Inventory, Centres) to all signed-in users, but each page enforces
> its own role check and redirects unauthorized users to `/no-access`. The role
> links for Reports / Model review / Master data / System admin are shown only
> when the role matches.

### 2.2 Mobile app access by role

| Mobile capability | field_visitor | reporting_manager | master_data_admin | inventory_user | website_admin | system_admin |
| --- | --- | --- | --- | --- | --- | --- |
| Capture centre / proposals | yes | yes | yes | yes | yes | yes |
| Service ticket creation | yes | yes | yes | yes | yes | yes |
| Add material on ticket (condition chips) | yes | yes | yes | yes | yes | yes |
| Material image thumbnail / cache | yes | yes | yes | yes | yes | yes |
| "Ticket queue" approver UI (approve/return/reject) | no | yes | yes | no | no | yes |
| "My tickets" field UI | yes | no (queue) | no (queue) | yes | yes | no (queue) |

---

## 3. Shared login screens

### 3.1 Web login

![Web login](screenshots/web/common/login.png)

**Steps to test**
1. Open `http://127.0.0.1:3000/login`.
2. Enter a seeded phone number and password.
3. Click **Sign in**.

**Check**
- [ ] Valid credentials redirect to `/queue` (or `/no-access` for roles without
  an operations role such as `field_visitor` / `website_admin`).
- [ ] Invalid credentials show an error banner and stay on `/login`.
- [ ] The sidebar after login shows the signed-in user's name and role labels.

### 3.2 Mobile login & server URL

![Mobile login](screenshots/mobile/common/login.png)

**Steps to test**
1. Launch the **Anita Medical Field service** app.
2. Enter **Phone number**, **Password**, and **Server URL**
   (`http://10.0.2.2:18010` on emulator).
3. Tap **Sign in**.
4. Reopen the app after login; the session should persist.

**Check**
- [ ] Valid login opens the **Field service** home screen with the user's name
  greeting.
- [ ] Invalid password shows an error banner under the account card.
- [ ] Invalid server URL shows a validation error.
- [ ] Session persists across app restart until **Sign out**.

---

## 4. Role: Field Visitor (`field_visitor`)

### 4.1 Web UI (expected limited access)

![Field visitor web no-access](screenshots/web/field_visitor/no-access.png)

**Steps to test**
1. Sign in at `http://127.0.0.1:3000/login` with `+919876543210` /
   `FieldDevPassw0rd!`.
2. Observe the landing page `/no-access`.
3. Try opening `/tickets`, `/inventory`, `/reports`, `/admin/materials`,
   `/equipment/review` directly.

**Check**
- [ ] After login the page shows **No access** — “Your account does not include
  an operations role.”
- [ ] All direct URLs redirect to `/no-access`.
- [ ] Sidebar shows the Field Visitor name/role and sign out works.

> Field visitors perform operational work in the **Android mobile app** below.

### 4.2 Mobile UI — Home screen

![Field visitor home](screenshots/mobile/field_visitor/01-home.png)

**Screen contents:** greeting with user name, **Capture a centre**,
**Start a service ticket**, **My tickets**, **My proposals**, **Settings** gear,
and a “How a visit works” guide.

**Steps to test**
1. Login as field visitor.
2. Tap **Capture a centre** — verify camera/gallery/context flow opens (permission
   prompt on first use); cancel/back to return home.
3. Tap **My proposals** — verify the proposals list loads without error; back.
4. Tap the **Settings** gear (tested in 4.2.9).

**Check**
- [ ] Home shows “Field Visitor Dev” and all buttons respond without crash.
- [ ] Settings gear opens Settings screen.
- [ ] Capture flow starts (camera screen / manual entry) and back returns home.

### 4.2.1 Approved service centres

![Field visitor service centres](screenshots/mobile/field_visitor/02-service-centres.png)

**Steps**
1. From Home tap **Start a service ticket**.
2. Observe approved centres (CityCare Hospital, Green Valley Diagnostics,
   Sunrise Multispeciality Clinic).
3. Type `Sunrise` in **Search centre** and tap **Search**; clear/re-test.

**Check**
- [ ] Centres load with name, address and phone.
- [ ] Search filters the list; empty result shows an empty state.
- [ ] Tapping a centre opens the centre detail screen.

### 4.2.2 Centre detail and installed equipment

![Field visitor centre detail](screenshots/mobile/field_visitor/03-centre-detail.png)

**Steps**
1. Open **Sunrise Multispeciality Clinic**.
2. Inspect **Approved centre** card (address, phone, services) and **Installed
  equipment**.
3. Tap **Refresh** to reload; tap **Add equipment** to open nameplate capture;
   back.
4. Tap **Start service ticket** (on equipment card) or
   **Create a ticket without equipment**.

**Check**
- [ ] Centre details and installed equipment (e.g. `Anita XRay 500`,
  `SN-DEMO-1001`) display.
- [ ] **Start service ticket** opens **New service ticket** with equipment
  preselected.
- [ ] **Create a ticket without equipment** opens the same screen with no
  equipment.
- [ ] **Add equipment** opens nameplate capture → review → save; new equipment
  appears after refresh.

### 4.2.3 New service ticket

![Field visitor new ticket](screenshots/mobile/field_visitor/04-new-service-ticket.png)

**Steps**
1. Choose a **Service purpose** chip (e.g. **Breakdown**, **AMC**,
   **Business development**).
2. Observe helper text: approval-required purposes show “This purpose needs
   manager approval before work starts.”; `Business development` shows no
   approval needed.
3. Enter optional **What is the visit for?** summary.
4. Optionally tap **Add current location**; grant permission if prompted.
5. Tap **Create service ticket**.

**Check**
- [ ] Visit card shows the selected centre and equipment.
- [ ] Choosing a purpose updates the approval note.
- [ ] **Create service ticket** is enabled only after selecting a purpose.
- [ ] On success the app navigates to the created ticket detail; ticket appears
  in **My tickets** with status `Pending Approval` (approval-required) or
  `Approved` (`Business development`).
- [ ] API/DB check: ticket appears for `Field Visitor Dev` and, when the user is
  in a team, `manager_user_id` is the team's reporting manager.

### 4.2.4 My tickets list

![Field visitor tickets list](screenshots/mobile/field_visitor/05-tickets-list.png)

**Steps**
1. Back to Home → tap **My tickets**.
2. Observe ticket cards with code, status pill, centre, service/equipment and
   created time.
3. Tap **Refresh**.

**Check**
- [ ] Tickets created by this user are listed newest first.
- [ ] Status pills show `In Progress`, `Pending Approval`, etc.
- [ ] Tapping a card opens ticket detail.

### 4.2.5 Ticket detail

![Field visitor ticket detail](screenshots/mobile/field_visitor/06-ticket-detail.png)

**Steps**
1. Open the in-progress ticket (`TKT-2026-69A01A6F` in screenshots).
2. Inspect centre, service, equipment, raised by, owner verification, visit note,
   raised timestamp, materials, **Complete visit**, commercial section and
   history.
3. Verify **Approve visit/Return/Reject** buttons are **not** visible for a
   non-approver field visitor.
4. Tap **Add** next to **MATERIALS**.

**Check**
- [ ] All ticket fields match the created ticket.
- [ ] Material list shows existing proposed/approved movements with status
  (`Proposed` etc.).
- [ ] Manager decision controls are hidden for field visitor.
- [ ] **Complete visit** is available when ticket is in progress; completion
  flow enforces notes/evidence/owner verification as designed.
- [ ] **Add** opens the Add material screen.

### 4.2.6 Add material — search, image thumbnail, condition chips

![Material search](screenshots/mobile/field_visitor/07-material-search.png)

**Steps**
1. In **Add material**, observe active materials list.
2. Search a material by code/name or tap **Scan barcode**.
3. Select **X-ray tube fuse 5A** (has uploaded image in screenshots) and verify
   thumbnail; select a material without image (e.g. `Cooling fan assembly`) and
   verify the `—` placeholder.
4. Observe **Condition** chips **New** / **Used/collected** default behaviour while
   switching **Movement** types (`Used`, `Damaged`, `Returned`, `Replaced`,
   `Adjustment`).

![Material form with image and condition](screenshots/mobile/field_visitor/08-material-form-with-image.png)

**Steps to complete a movement**
1. Enter **Quantity**.
2. Choose **Movement**:
   - `Used` / `Damaged` / `Replaced` → condition defaults to **Used/collected**.
   - `Returned` → condition defaults to **New**.
   - `Adjustment` → **Increase** defaults New; **Decrease** defaults
     Used/collected and requires **Reason**.
3. Override the condition chip manually if needed.
4. Optionally attach a **Material slip** photo (`Attach material slip`).
5. Tap **Add material**.

**Check**
- [ ] Material list shows image thumbnail for materials with `has_image=true`
  and placeholder for others.
- [ ] Selecting a material shows it in the form header with image.
- [ ] Changing movement type resets condition to the correct default; manual chip
  selection overrides it.
- [ ] Adjustment decrease without reason is blocked (reason required).
- [ ] On success the movement is created as **Proposed** with a message that an
  inventory user must approve before stock changes; it appears under ticket
  **MATERIALS**.
- [ ] Repeated image loads reuse cache and backend logs show `304` after the
  first `200`.

### 4.2.7 Settings & server diagnostics

![Field visitor settings](screenshots/mobile/field_visitor/09-settings.png)

**Steps**
1. Home → gear icon **Settings**.
2. Verify signed-in name, phone and roles.
3. Tap **Test connection**, **Save server URL**, **Reset to build default**.
4. Tap **Sign out**; confirm login screen appears and session is cleared.

**Check**
- [ ] Signed-in account and role labels are correct.
- [ ] **Test connection** reports success against `http://10.0.2.2:18010`.
- [ ] Sign out clears session and returns to login; reopening app requires login.

---

## 5. Role: Reporting Manager (`reporting_manager`)

### 5.1 Web UI

#### 5.1.1 Centre approvals queue

![Reporting manager queue](screenshots/web/reporting_manager/centre-approvals-queue.png)

**Steps**
1. Login as `+919700000001` / `ManagerDevPassw0rd!`.
2. Land on **Approvals** (`/queue`).
3. Filter queue status tabs (Pending / Approved / Rejected) and click a request.

**Check**
- [ ] Pending centre change requests are listed with kind, centre, requester,
  age and status.
- [ ] Clicking opens `/queue/{id}` detail.

#### 5.1.2 Centre approval detail

![Reporting manager queue detail](screenshots/web/reporting_manager/centre-approval-detail.png)

**Steps**
1. Open a pending request.
2. Review proposed/previous values, comments and attachments if any.
3. Approve/Reject or return based on the form; test with a disposable request or
   inspect only.

**Check**
- [ ] Detail shows proposed vs previous fields and decision form.
- [ ] Decision updates request status and records audit.
- [ ] Approved create request creates centre master (per existing flow).

#### 5.1.3 Tickets list & ticket decision

![Reporting manager tickets](screenshots/web/reporting_manager/tickets-list.png)

**Steps**
1. Open **Tickets** (`/tickets`), default filter **Pending approval**.
2. Switch status filters (Approved, In progress, Completed, All).
3. Click a pending ticket.

**Check**
- [ ] Pending tickets from field users appear (e.g. `TKT-2026-ED87FB2B`).
- [ ] Filters change list contents; empty state appears when none match.
- [ ] Ticket row shows centre/equipment, service/visitor, age, status.

![Reporting manager ticket decision](screenshots/web/reporting_manager/ticket-decision.png)

**Steps**
1. On a `Pending Approval` ticket, enter a **Manager note**.
2. Test **Return for correction** without note → should require a note / show
   validation.
3. Test **Approve visit** on a disposable pending ticket (or approve the demo
   ticket when ready).
4. Check ticket history/status and field user app.

**Check**
- [ ] Manager decision panel shows **Approve visit**, **Return for correction**,
  **Reject**.
- [ ] Approve moves ticket to `Approved`; return requires note and returns to
  pending; reject ends ticket.
- [ ] Ticket history records decision and note; notifications queued.
- [ ] Non-approver roles cannot decide (role gate + manager assignment rule).

#### 5.1.4 Commercial screens

![Commercial](screenshots/web/reporting_manager/commercial.png)

![Commercial approvals](screenshots/web/reporting_manager/commercial-approvals.png)

![Commercial finance export](screenshots/web/reporting_manager/commercial-finance-export.png)

**Steps**
1. Open **Commercial** and inspect quotations/POs list.
2. Open **Approvals** tab and inspect pending commercial approvals.
3. Open **Finance export** and download/export as supported.

**Check**
- [ ] Pages load without error and show role-gated data.
- [ ] Approval actions record decisions; finance export produces expected file.
- [ ] Non-approver roles are redirected to `/no-access`.

#### 5.1.5 Centres

![Centres](screenshots/web/reporting_manager/centres.png)

![Centre detail](screenshots/web/reporting_manager/centre-detail.png)

**Steps**
1. Open **Centres** (`/centres`), search/list centres.
2. Open a centre detail; inspect contact verification and linked equipment/tickets.

**Check**
- [ ] Approved centres list renders with codes/names.
- [ ] Detail shows centre info and related actions; forbidden actions hidden or
  rejected.

#### 5.1.6 Reports (Visits)

![Reports visits](screenshots/web/reporting_manager/reports-visits.png)

**Steps**
1. Open **Reports** (`/reports`), tab **Visits**.
2. Apply From/To dates, District (`Mumbai Suburban`), Status (`completed`).
3. Click **Download CSV** and **JSON preview**.

**Check**
- [ ] Rows respect filters and manager scope (own + assigned + team tickets).
- [ ] CSV downloads with headers; JSON preview shows `items`, `row_count`,
  `row_cap`.
- [ ] **Next page** appears when more rows exist and preserves filters.
- [ ] Report view/export adds `report.viewed` / `report.exported` audit rows.

### 5.2 Mobile UI — Reporting Manager (approver)

#### 5.2.1 Home

![Manager mobile home](screenshots/mobile/reporting_manager/01-home.png)

**Steps**
1. Login as reporting manager on mobile.
2. Verify greeting shows `Reporting Manager Dev` and navigation buttons.

**Check**
- [ ] Same field home is usable; session role is reporting manager.

#### 5.2.2 Ticket queue (approver)

![Manager mobile ticket queue](screenshots/mobile/reporting_manager/02-ticket-queue.png)

**Steps**
1. Tap **My tickets**; title should be **Ticket queue** with subtitle
   “Tickets across the field team”.
2. Verify tickets show **visitor name** as well as centre/service/status.
3. Tap **Refresh**.

**Check**
- [ ] Non-approver sees “My tickets”; approver sees “Ticket queue”.
- [ ] Queue includes tickets from team/field users with visitor names.

#### 5.2.3 Approve / return / reject ticket

![Manager mobile ticket decision](screenshots/mobile/reporting_manager/03-ticket-decision.png)

**Steps**
1. Open pending ticket `TKT-2026-ED87FB2B`.
2. Enter **Comment (optional)**.
3. Tap **Approve visit**, or test **Return for correction** / **Reject ticket**
   with a disposable ticket.
4. Re-check ticket status in list/detail and web dashboard.

**Check**
- [ ] Pending ticket shows **Manager decision** card with Approve/Return/Reject.
- [ ] Return requires a comment.
- [ ] After decision status pill updates and ticket leaves pending queue.
- [ ] Web dashboard reflects the same decision (shared backend).

#### 5.2.4 Settings

![Manager mobile settings](screenshots/mobile/reporting_manager/04-settings.png)

**Steps**
1. Back → Settings gear.
2. Verify account name, phone and roles (`Field visitor · Reporting manager`).
3. Test connection / server URL / sign out.

**Check**
- [ ] Role labels include Reporting manager.
- [ ] Connection test and sign out work.

---

## 6. Role: Master Data Admin (`master_data_admin`)

### 6.1 Web UI

#### 6.1.1 Centre approvals

![Master data queue](screenshots/web/master_data_admin/centre-approvals-queue.png)

![Master data queue detail](screenshots/web/master_data_admin/centre-approval-detail.png)

**Steps**
1. Login as `+447700900003` / `MasterDataDevPassw0rd!`.
2. Open **Approvals**, filter and open a pending centre request.
3. Approve or reject a test request; verify centre created/updated.

**Check**
- [ ] Master data admin can access `/queue` and `/queue/{id}`.
- [ ] Approval/rejection records status and audit; contact/address validation
  errors are shown clearly.

#### 6.1.2 Commercial pages

![Master data commercial](screenshots/web/master_data_admin/commercial.png)

![Master data commercial approvals](screenshots/web/master_data_admin/commercial-approvals.png)

![Master data commercial finance export](screenshots/web/master_data_admin/commercial-finance-export.png)

**Steps**
1. Open **Commercial**, **Approvals**, **Finance export**.
2. Verify lists load and role actions are available as configured.

**Check**
- [ ] Pages load; approvals/export work.
- [ ] Ticket approval pages (`/tickets`) are **not** accessible for master data
  admin unless role is added by policy (expect `/no-access`).

#### 6.1.3 Inventory, holds and locations

![Master data inventory](screenshots/web/master_data_admin/inventory.png)

![Master data inventory movement](screenshots/web/master_data_admin/inventory-movement.png)

![Master data inventory holds](screenshots/web/master_data_admin/inventory-holds.png)

![Master data inventory locations](screenshots/web/master_data_admin/inventory-locations.png)

**Steps**
1. Open **Inventory**: verify pending movements, movement ledger, filters and
   stock on hand; filter by movement/location/centre/date.
2. Open a proposed movement; test **Approve movement** / **Reject** with note.
3. Open **Inventory → Holds**; create a hold (blank expiry → 30 days; future
   expiry; release with reason); verify availability `held` changes, `on_hand`
   unchanged.
4. Open **Inventory → Locations**; switch **All / New / Used-collected** and
   verify availability columns.

**Check**
- [ ] Ledger filters and stock on hand render correctly (e.g. `X-ray tube fuse
  5A`, `Ultrasound probe gel`, `Cooling fan assembly`).
- [ ] Approve updates on_hand/new/used; reject leaves stock unchanged.
- [ ] Holds list shows active hold with expiry around 30 days when blank;
  release sets status/reason and restores available.
- [ ] Condition views filter rows correctly; no console/API errors.

#### 6.1.4 Centres (shared)

![Master data centres](screenshots/web/master_data_admin/centres.png)

![Master data centre detail](screenshots/web/master_data_admin/centre-detail.png)

**Steps:** Open **Centres** → open a centre → check details/equipment/history.

**Check**
- [ ] List/detail load; centre fields and equipment visible; navigation works.

#### 6.1.5 Reports

![Master data reports visits](screenshots/web/master_data_admin/reports-visits.png)

![Master data reports materials](screenshots/web/master_data_admin/reports-materials.png)

**Steps**
1. Open **Reports**, tab **Visits**: apply date/district/status filters; download
   CSV / JSON preview.
2. Switch tab **Materials**: filter transaction type/status; download CSV / JSON.

**Check**
- [ ] Both tabs show data with correct columns.
- [ ] Filters and exports work; CSV header/filename; JSON `row_count`/`row_cap`.
- [ ] Audit entries created for views/exports.

#### 6.1.6 Model review queue (unknown models)

![Master data model review](screenshots/web/master_data_admin/equipment-model-review.png)

**Steps**
1. Open **Model review** (`/equipment/review`); search pending equipment.
2. For a pending item choose **Link to a catalogue model** + model, or
   **Approve text** / **Reject**; add **Review note**; click **Record review**.
3. Verify item leaves pending queue and equipment shows new review state/note.

**Check**
- [ ] Pending free-text equipment list shows make/centre/serial/saved age.
- [ ] Linking sets `model_id`, `model_text`, state `approved`, reviewer/timestamp;
  `approve_text`/`reject` update state accordingly.
- [ ] Audit `equipment.model_reviewed` records before/after.
- [ ] Invalid decision/empty link model shows error.

#### 6.1.7 Material master & image

![Admin materials](screenshots/web/master_data_admin/admin-materials.png)

**Steps**
1. Open **Materials** (`/admin/materials`).
2. Search by code/name (`MAT-DEMO`, `Guruji`).
3. **Add a material**: fill code, name, unit, category, part number, barcode,
   HSN/SAC, GST basis points, minimum level, default location, description,
   serialised, image; submit.
4. Edit an existing material: change description/minimum level/category/part
   number/barcode/location; save; test duplicate part number/barcode errors and
   negative minimum validation.
5. Upload/replace image (JPEG/PNG/WebP ≤ 5 MB); observe thumbnail, remove image.
6. Toggle active/deactivate and verify barcode lookup behavior for inactive
   material.

**Check**
- [ ] Material list/search shows code, name, unit, min level, location, image
  and active state.
- [ ] Create/update persisted with audit; code immutable on edit.
- [ ] Duplicate part number → “Another material already uses this part number”;
  duplicate barcode/negative minimum show clear errors.
- [ ] Image upload shows thumbnail immediately; invalid type/signature/size
  rejected with messages; remove clears image.
- [ ] `Guruji` (`p000000`) is visible in Materials master even though it has no
  stock balance yet; it appears in Stock on hand only after an approved
  movement.

#### 6.1.8 Model admin

![Admin models](screenshots/web/master_data_admin/admin-models.png)

**Steps**
1. Open **Models** (`/admin/models`).
2. Edit a model: name, brand, family, public description, status, website
   published; submit.
3. Verify product code is read-only/immutable.

**Check**
- [ ] Changes save and audit `model.updated`.
- [ ] Product code cannot be modified; invalid/empty name rejected.
- [ ] Published count updates when toggling website published.

#### 6.1.9 Service type admin

![Admin service types](screenshots/web/master_data_admin/admin-service-types.png)

**Steps**
1. Open **Service types** (`/admin/service-types`).
2. Create a new service type with code/label/checklist/requires approval.
3. Edit label/checklist/requires approval/status; deactivate and verify it is
   hidden from default service-type list (but visible with include-inactive API).

**Check**
- [ ] Code normalizes to lower snake case and is immutable after create.
- [ ] Duplicate/invalid code shows error.
- [ ] Updated fields save and audit `service_type.updated`.
- [ ] New service types appear on mobile/API where active.

### 6.2 Mobile UI — Master Data Admin

![Master data mobile home](screenshots/mobile/master_data_admin/01-home.png)

![Master data mobile ticket queue](screenshots/mobile/master_data_admin/02-ticket-queue.png)

![Master data mobile settings](screenshots/mobile/master_data_admin/03-settings.png)

**Steps**
1. Login as `+447700900003` / `MasterDataDevPassw0rd!`.
2. Observe home and **My tickets** label (approver role shows **Ticket queue**).
3. Open **Settings**; confirm role labels (`Field visitor · Master data`).
4. Test connection + sign out.

**Check**
- [ ] Approver UI appears for master data admin; ticket decisions succeed only
  when backend approval rules allow that role (default ticket approver is
  reporting_manager / system_admin).
- [ ] Settings shows correct roles and connection test succeeds.

---

## 7. Role: Inventory User (`inventory_user`)

### 7.1 Web UI

#### 7.1.1 Inventory overview

![Inventory user inventory](screenshots/web/inventory_user/inventory.png)

**Steps**
1. Login as `+447700900004` / `InventoryDevPassw0rd!`.
2. Observe **Pending material movements**, **Movement ledger** filters,
   **Stock on hand**.
3. Filter ledger by movement type (`Used`), location, centre, date range; click
   **Apply filters**, **Older movements**, **Clear**.

**Check**
- [ ] Pending movements show material, ticket, movement, submitter, age, status.
- [ ] Ledger shows condition (e.g. “Used condition” / “New condition”) and filters
  apply correctly; malformed/inverted filters show error/validation.
- [ ] Stock on hand lists material rows with on_hand/proposed/last movement.
- [ ] Direct URL `/inventory/holds` and `/inventory/locations` links work.

#### 7.1.2 Movement decision

![Inventory user movement decision](screenshots/web/inventory_user/inventory-movement.png)

**Steps**
1. Click a proposed movement row.
2. Review material, quantity, condition, ticket, evidence/reason.
3. Add **Inventory note** and click **Approve movement** or **Reject** on a
   disposable movement.
4. Verify ledger/balance and audit.

**Check**
- [ ] Movement detail shows all fields including condition and stock location.
- [ ] Approve changes stock/balance and shows approved summary; reject leaves
  stock unchanged.
- [ ] Already-decided notice appears if decision repeated; role gate enforced.

#### 7.1.3 Holds

![Inventory user holds](screenshots/web/inventory_user/inventory-holds.png)

**Steps**
1. Open **Inventory → Holds**.
2. Search material (`probe` / `fuse`), choose material + location, quantity,
   optional expiry, source type/note; click **Create hold**.
3. Verify hold appears; create blank-expiry hold and check expiry ≈ +30 days.
4. Release a hold with reason; verify status/reason.

**Check**
- [ ] Holds panel shows material, location, quantity, status, expiry/created,
  release form for active holds.
- [ ] Blank expiry defaults to 30 days; past expiry rejected; over-available
  shows “Not enough available stock…” error.
- [ ] Release updates status to `released`, records reason, restores available;
  on-hand never changes.
- [ ] Empty state shows “No stock holds yet” when no holds.

#### 7.1.4 Stock locations & availability

![Inventory user locations](screenshots/web/inventory_user/inventory-locations.png)

**Steps**
1. Open **Inventory → Locations**.
2. Inspect **Stock locations** and **Availability** panels.
3. Toggle **All / New / Used-collected** view links.
4. Create/edit a location (name, kind, active, engineer/warehouse link if
   applicable) and save.

**Check**
- [ ] Stock locations list loads; create/update works and validates duplicate
  code/kind.
- [ ] Availability shows On hand, New, Used/collected, Held, Available and
  updates with view filters.

#### 7.1.5 Centres and reports

![Inventory user centres](screenshots/web/inventory_user/centres.png)

![Inventory user centre detail](screenshots/web/inventory_user/centre-detail.png)

![Inventory user reports visits](screenshots/web/inventory_user/reports-visits.png)

![Inventory user reports materials](screenshots/web/inventory_user/reports-materials.png)

**Steps**
1. Open **Centres** and a centre detail.
2. Open **Reports** → Visits and Materials; filter by dates/status/transaction
   type; click **Download CSV** and **JSON preview**.
3. Verify exports include expected rows and content.

**Check**
- [ ] Centres list/detail load.
- [ ] Visits report shows own-scope rows for inventory user; Materials report
  shows all inventory transactions (inventory role sees all material rows).
- [ ] Exports produce CSV/JSON and add audit rows.

### 7.2 Mobile UI — Inventory User

![Inventory user mobile home](screenshots/mobile/inventory_user/01-home.png)

![Inventory user mobile tickets](screenshots/mobile/inventory_user/02-my-tickets.png)

![Inventory user mobile settings](screenshots/mobile/inventory_user/03-settings.png)

**Steps**
1. Login as `+447700900004` / `InventoryDevPassw0rd!`.
2. Verify home, **My tickets** (non-approver label), ticket create/detail, and
   material screen condition chips.
3. Open **Settings**; verify roles (`Field visitor · Inventory`), test connection,
   sign out.

**Check**
- [ ] Non-approver mobile UI shows **My tickets** (not Ticket queue).
- [ ] Field flows (ticket, add material, image cache) work with inventory role.
- [ ] Stock approvals remain on web dashboard (`/inventory`).

---

## 8. Role: System Admin (`system_admin`)

System admin can access every page of every other role plus user/team/config
admin. Use the sections above for shared pages; below are the full screenshot
set and unique admin tests.

### 8.1 Web UI — approvals, tickets and commercial

![System admin queue](screenshots/web/system_admin/centre-approvals-queue.png)

![System admin queue detail](screenshots/web/system_admin/centre-approval-detail.png)

![System admin tickets](screenshots/web/system_admin/tickets-list.png)

![System admin ticket decision](screenshots/web/system_admin/ticket-decision.png)

![System admin commercial](screenshots/web/system_admin/commercial.png)

![System admin commercial approvals](screenshots/web/system_admin/commercial-approvals.png)

![System admin commercial finance export](screenshots/web/system_admin/commercial-finance-export.png)

**Steps / checks**
1. Open **Approvals** and a request detail; approve/reject a disposable request.
2. Open **Tickets**, pending and other status filters; open pending ticket;
   approve/return/reject with note; verify history and notifications.
3. Open **Commercial**, **Approvals**, **Finance export**; verify data/actions.

**Check**
- [ ] All pages load under system admin; decisions persist and audit.
- [ ] Ticket approval works even without team assignment (system admin override).

### 8.2 Web UI — inventory, centres and reports

![System admin inventory](screenshots/web/system_admin/inventory.png)

![System admin inventory movement](screenshots/web/system_admin/inventory-movement.png)

![System admin inventory holds](screenshots/web/system_admin/inventory-holds.png)

![System admin inventory locations](screenshots/web/system_admin/inventory-locations.png)

![System admin centres](screenshots/web/system_admin/centres.png)

![System admin centre detail](screenshots/web/system_admin/centre-detail.png)

![System admin reports visits](screenshots/web/system_admin/reports-visits.png)

![System admin reports materials](screenshots/web/system_admin/reports-materials.png)

**Check**
- [ ] Inventory approval/holds/locations/ledger and reports/exports work as in
  earlier sections (system admin has inventory + report access).
- [ ] System admin sees all report rows (no actor scoping cuts).

### 8.3 Web UI — model review & master data

![System admin model review](screenshots/web/system_admin/equipment-model-review.png)

![System admin materials](screenshots/web/system_admin/admin-materials.png)

![System admin models](screenshots/web/system_admin/admin-models.png)

![System admin service types](screenshots/web/system_admin/admin-service-types.png)

**Check**
- [ ] Same checks as master data admin section: review/record model decisions,
  create/edit material and image, edit model, create/edit service type.
- [ ] Verify audit entries in DB (`audit_log`) for each change.

### 8.4 Web UI — users, teams and configuration (system admin only)

#### 8.4.1 Users

![System admin users](screenshots/web/system_admin/admin-users.png)

**Steps**
1. Open **Users** (`/admin/users`).
2. Create a new staff account: phone, name, email, employee code, team, roles;
   submit.
3. Edit an existing user: name/status/team/roles; try removing your own
   admin role or suspending yourself (should be blocked).
4. Suspend a test user, verify their existing session is rejected on next
   request; re-activate and log in.
5. Test duplicate phone/email/employee code and unknown role errors.

**Check**
- [ ] New user appears in list with roles/team and audit `user.created`.
- [ ] Self role/status change rejected.
- [ ] Suspended user cannot continue session; reactivation works.
- [ ] Validation/conflict messages clear.
- [ ] Known limitation: admin-created user has no password until set separately
  (`create-user --password`), so password login is expected to fail initially.

#### 8.4.2 Teams

![System admin teams](screenshots/web/system_admin/admin-teams.png)

**Steps**
1. Open **Teams** (`/admin/teams`).
2. Create team with name and manager (select reporting manager).
3. Edit name/manager; verify member counts when assigning users to team via
   Users page.
4. Assign field visitor to team, then verify reporting manager can see/approve
   their tickets and reports; unassign as needed.

**Check**
- [ ] Team created/updated with manager name; audit `team.created`/`team.updated`.
- [ ] Member count reflects assigned users; invalid manager rejected.
- [ ] Team manager sees team tickets in approvals/reports.

#### 8.4.3 Configuration

![System admin configuration](screenshots/web/system_admin/admin-config.png)

**Steps**
1. Open **Configuration** (`/admin/config`).
2. Verify read-only banner and panels: **Mandatory centre fields** and
   **Notification templates**.
3. Check presence of `submission_received` and `verification_failed` in template
   list; verify no edit controls exist.

**Check**
- [ ] Mandatory fields list matches environment (default 5 fields).
- [ ] Template keys list includes new notification templates (27 keys current).
- [ ] Page is read-only (`runtime_editable=false`); non-system-admin API returns
  `403`.

### 8.5 Mobile UI — System Admin

![System admin mobile home](screenshots/mobile/system_admin/01-home.png)

![System admin mobile ticket queue](screenshots/mobile/system_admin/02-ticket-queue.png)

![System admin mobile ticket decision](screenshots/mobile/system_admin/03-ticket-decision.png)

![System admin mobile settings](screenshots/mobile/system_admin/04-settings.png)

**Steps**
1. Login as `+919812345678` / `LocalDevPassw0rd!`.
2. Open **My tickets** → **Ticket queue**; open pending ticket; test decision.
3. Open **Settings**; verify role labels, connection test, sign out.

**Check**
- [ ] Approver queue and decision UI work; web/DB reflect decision.
- [ ] Settings shows system admin role and connection test succeeds.

---

## 9. Role: Website Admin (`website_admin`)

### 9.1 Web UI

![Website admin centres](screenshots/web/website_admin/centres.png)

![Website admin centre detail](screenshots/web/website_admin/centre-detail.png)

![Website admin no-access tickets](screenshots/web/website_admin/no-access-tickets.png)

**Steps**
1. Login as `+447700900005` / `WebsiteDevPassw0rd!`.
2. After login the app redirects from `/queue` to `/no-access` because centre
   approvals require an approver role.
3. Open **Centres** (`/centres`) and a centre detail — accessible.
4. Try `/tickets`, `/queue`, `/inventory`, `/reports`, `/admin/materials` —
   expect `/no-access`.

**Check**
- [ ] Centres list and centre detail load (website_admin is in `INTERNAL_ROLES`
  for centres).
- [ ] Tickets/commercial/inventory/admin pages redirect to `/no-access`.
- [ ] Sidebar shows base links but access is denied by page role gates.

### 9.2 Mobile UI — Website Admin

![Website admin mobile home](screenshots/mobile/website_admin/01-home.png)

![Website admin mobile tickets](screenshots/mobile/website_admin/02-my-tickets.png)

![Website admin mobile settings](screenshots/mobile/website_admin/03-settings.png)

**Steps**
1. Login as `+447700900005` / `WebsiteDevPassw0rd!`.
2. Verify home, **My tickets** (non-approver), ticket creation/detail.
3. Settings: verify roles (`Field visitor · Website`), test connection, sign out.

**Check**
- [ ] Non-approver UI shown; field ticket/material flows work.
- [ ] Settings role/connection/sign-out work.

---

## 10. End-to-end role handoff test (recommended sequence)

This sequence exercises the complete material-management workflow across roles
and can be run after the individual role checks:

1. **field_visitor (Mobile):** create a ticket for a centre →
   `pending_approval` (or approved for `business_development`).
2. **reporting_manager (Web or Mobile):** approve the ticket.
3. **field_visitor (Mobile):** move ticket to in-progress (web/API or mobile
   status actions), add a **Used** material with condition **Used/collected** and
   quantity 1; optionally attach material slip.
4. **inventory_user (Web):** open Inventory → pending movement → approve.
5. **inventory_user (Web):** verify Stock on hand, availability New/Used columns,
   ledger condition badge, filters; create and release a hold.
6. **master_data_admin (Web):** open Material master, verify/update material,
   image upload/removal; review a pending free-text equipment model.
7. **master_data_admin / inventory_user / reporting_manager / system_admin
   (Web):** open Reports → filter Visits/Materials → Download CSV / JSON preview.
8. **system_admin (Web):** verify users/teams assignment and read-only
   Configuration; check audit log entries for the actions above.

**Final DB sanity checks**

```powershell
# Inventory balances vs ledger
docker compose --env-file deploy/local/.env -f deploy/local/docker-compose.dev.yml exec -T backend python -m app.cli rebuild-inventory-balances --check
# Schema head
docker compose --env-file deploy/local/.env -f deploy/local/docker-compose.dev.yml exec -T backend alembic current
# Audit / notifications sample
docker compose --env-file deploy/local/.env -f deploy/local/docker-compose.dev.yml exec -T postgres psql -U anita -d anita -c "SELECT action, entity, created_at FROM audit_log ORDER BY created_at DESC LIMIT 10;"
docker compose --env-file deploy/local/.env -f deploy/local/docker-compose.dev.yml exec -T postgres psql -U anita -d anita -c "SELECT template_key, phone, status, created_at FROM notifications_outbox ORDER BY created_at DESC LIMIT 10;"
```

---

## 11. Role-wise sign-off checklist

| Role | Web tested | Mobile tested | Notes / defects |
| --- | --- | --- | --- |
| `field_visitor` | ☐ | ☐ | |
| `reporting_manager` | ☐ | ☐ | |
| `master_data_admin` | ☐ | ☐ | |
| `inventory_user` | ☐ | ☐ | |
| `system_admin` | ☐ | ☐ | |
| `website_admin` | ☐ | ☐ | |

**Tester:** ____________________  **Date:** ____________  **Build/commit:** ____________

---

## 12. Screenshot index

All screenshots live under `screenshots/`:

- **Web (`screenshots/web/`)**
  - `common/login.png`
  - `field_visitor/no-access.png`
  - `reporting_manager/`: `centre-approvals-queue`, `centre-approval-detail`,
    `tickets-list`, `ticket-decision`, `commercial`, `commercial-approvals`,
    `commercial-finance-export`, `centres`, `centre-detail`, `reports-visits`
  - `master_data_admin/`: `centre-approvals-queue`, `centre-approval-detail`,
    `commercial`, `commercial-approvals`, `commercial-finance-export`,
    `inventory`, `inventory-movement`, `inventory-holds`, `inventory-locations`,
    `centres`, `centre-detail`, `reports-visits`, `reports-materials`,
    `equipment-model-review`, `admin-materials`, `admin-models`,
    `admin-service-types`
  - `inventory_user/`: `inventory`, `inventory-movement`, `inventory-holds`,
    `inventory-locations`, `centres`, `centre-detail`, `reports-visits`,
    `reports-materials`
  - `system_admin/`: all of the above plus `admin-users`, `admin-teams`,
    `admin-config`
  - `website_admin/`: `centres`, `centre-detail`, `no-access-tickets`
- **Mobile (`screenshots/mobile/`)**
  - `common/login.png`
  - `field_visitor/`: `01-home`, `02-service-centres`, `03-centre-detail`,
    `04-new-service-ticket`, `05-tickets-list`, `06-ticket-detail`,
    `07-material-search`, `08-material-form-with-image`, `09-settings`
  - `reporting_manager/`: `01-home`, `02-ticket-queue`, `03-ticket-decision`,
    `04-settings`
  - `master_data_admin/`: `01-home`, `02-ticket-queue`, `03-settings`
  - `inventory_user/`: `01-home`, `02-my-tickets`, `03-settings`
  - `system_admin/`: `01-home`, `02-ticket-queue`, `03-ticket-decision`,
    `04-settings`
  - `website_admin/`: `01-home`, `02-my-tickets`, `03-settings`

## 13. Notes / known limitations observed

- Dashboard sidebar base links are visible to all roles; only the role-allowed
  pages render, others redirect to `/no-access`.
- `field_visitor` has no web operations pages; use the Android app for field
  workflows. `website_admin` web access is limited to Centres.
- Admin-created users have no password until set through CLI/credential flow;
  password login is a known gap for newly admin-created users.
- Mobile approver UI is shown for `reporting_manager`, `master_data_admin`, and
  `system_admin`; actual ticket decision permission on the backend follows
  active approval rules (default `reporting_manager`, with `system_admin`
  override).
- Mobile stock movements created by field users are **Proposed** until approved
  by `inventory_user` / `master_data_admin` / `system_admin` on the web
  dashboard.
- For the ETag/304 material image cache: first image request returns 200, repeat
  requests with matching `If-None-Match` return 304; replacing the image changes
  the ETag and downloads the new bytes.
