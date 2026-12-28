# Regression Runbook — Dashboard · Administration, Master Data and Bulk Import

| Item | Value |
|---|---|
| Runbook ID | `RB-DASH-ADMIN` |
| Platform | Dashboard web console (`http://127.0.0.1:3000`) |
| Module | Users (`/admin/users`), Teams (`/admin/teams`), Configuration (`/admin/config`), Models (`/admin/models`), Service types (`/admin/service-types`), Model review (`/equipment/review`), Bulk import (`/admin/import`) |
| Application-code baseline | `9bb5b8e` (2026-12-20) |
| Traces to | FR-001–FR-009 admin/IAM, T14 config, US-016 import, MW-12 bulk import, MW-15 projection health |
| Related runbooks | `runbook-dashboard-access.md`, `runbook-dashboard-materials.md` |

## 1. What you are testing

- **Users** — create/update staff accounts, roles, status, team membership (system admin only).
- **Teams** — create/update teams and assign the manager whose approvals/scope apply to members.
- **Configuration** — read-only environment settings, the editable **Company tax profile**
  (system admin only), mandatory centre fields, notification template registry, balance
  projection health panel (system admin only).
- **Models** — edit catalogue model names/descriptions/publication; product code is immutable
  (no create-model UI in the dashboard).
- **Service types** — create/edit visit purposes, checklist and whether manager approval is needed.
- **Model review** — decide pending free-text equipment models saved from the field app (link to
  catalogue, approve printed text, reject).
- **Bulk import** — CSV dry-run → confirm for **Materials & prices** and **Opening stock**, with
  all-or-nothing apply and downloadable error/result CSVs.

### Role access

| Page | `system_admin` | `master_data_admin` | Others |
|---|---:|---:|---:|
| `/admin/users`, `/admin/teams`, `/admin/config` | Yes | No (**No access**) | No |
| `/admin/models`, `/admin/service-types`, `/admin/import` | Yes | Yes | No |
| `/equipment/review` | Yes | Yes | No |

## 2. Before you start

### Accounts

| Role | Account | Password |
|---|---|---|
| `system_admin` | Local Admin (`+919812345678`) | `LocalDevPassw0rd!` |
| `master_data_admin` | Master Data Admin Dev (`+447700900003`) | `MasterDataDevPassw0rd!` |
| `reporting_manager` | Reporting Manager Dev (`+919700000001`) | `ManagerDevPassw0rd!` |
| `website_admin` | Website Admin Dev (`+447700900005`) | `WebsiteDevPassw0rd!` |

### Test data

- Run `seed-demo --reset` (see `runbook-index.md` §2.1). It creates demo models `MDL-DEMO-001`
  Anita XRay 500 and `MDL-DEMO-002` Anita Ultrasound U7, demo service types (AMC, breakdown,
  preventive etc.) and location `CENTRAL-STORE`.
- Use unique codes for new records (`REG-IMP-001`, `reg_check`). If a code exists from a previous
  run, use the next number or reset demo data.
- For CSV imports, prepare files in a plain text editor or spreadsheet; save as UTF-8 CSV.
  Headers must match the downloaded template exactly.
- **Company tax profile** (G1 / AND-05) is a single-row setting edited under
  **Administration → Configuration → Company tax profile**. Seller GST state resolves in this
  order: saved profile state → environment `COMPANY_STATE_CODE` → state derived from
  `COMPANY_GSTIN` → error. Saving a valid profile recalculates existing **draft** quotations
  (issued/accepted quotations keep their stored totals) and writes an audit entry
  `company_tax_profile.updated`. Use synthetic values for regression runs; never paste real
  company GST details into a shared or dev environment.

### Navigation

- Sign in as **Local Admin** to see all admin links in the sidebar grouped after the main links:
  **Audit**, **Model review**, **Models**, **Service types**, **Import**, **Users**, **Teams**,
  **Configuration**.
- Sign in as **Master Data Admin Dev** to see **Model review**, **Models**, **Service types**,
  **Import** (not Users/Teams/Configuration).

---

## 3. Test cases

### RT-DASH-ADM-01 — Users: create and update a staff account (P0)

- **Role:** `system_admin` (Local Admin)
- **Steps:**
  1. Click **Users** in the sidebar. Confirm title **Users**, subtitle
     **Staff accounts, roles and team membership. Role changes apply to the next request.**
  2. Under **New staff account**, enter:
     - **Phone** `+447700900010` (synthetic Ofcom drama-range number; use a unique number for your run)
     - **Name** `Regression User`
     - **Email** `regression.user@example.com`
     - **Employee code** `REG-EMP-01`
     - **Team** `No team`
     - Under **Roles** tick **Field visitor / service engineer**
  3. Click **Create user**.
  4. Confirm green banner **User created.** and a new card **Regression User** showing the phone,
     email, employee code and status pill **Active**.
  5. In that card change **Name** to `Regression User Updated`, **Status** to `suspended`,
     add a role tick **Reporting manager**, and click **Save changes**.
  6. Confirm green banner **User updated.** and the card shows the new name, status **Suspended**,
     and both roles ticked.
  7. Change **Status** back to `active` and untick **Reporting manager** (leave Field visitor);
     click **Save changes**. Confirm **User updated.**
- **Expected result:** User is created with the selected role/team; updates persist and show the
  success banner. (The dashboard create form does not set a password, so do **not** try to sign in
  with this new user — see §4.)
- **Evidence:** Created card; updated card.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-ADM-02 — Teams: create and update a team with a manager (P0)

- **Role:** `system_admin` (Local Admin)
- **Steps:**
  1. Click **Teams** in the sidebar. Confirm title **Teams**, subtitle
     **Teams and the manager whose approvals and scope apply to their members.**
  2. Under **New team**, enter **Name** `Regression Team 2`, choose **Manager**
     `Reporting Manager Dev`, click **Create team**.
  3. Confirm green banner **Team created.** and a card **Regression Team 2** showing
     `0 members` and the manager selected.
  4. Change **Name** to `Regression Team Two`, set **Manager** to `Local Admin`, click
     **Save changes**.
  5. Confirm green banner **Team updated.** and the card label reflects the new name and manager.
  6. Go to **Users**, find **Regression User** (from RT-DASH-ADM-01), set **Team** to
     `Regression Team Two`, save. Confirm **User updated.**
  7. Return to **Teams**: confirm `Regression Team Two` now shows `1 member`.
  8. Optional negative: submit **New team** with blank Name; browser validation blocks, or a red
     error **Enter a team name.** appears.
- **Expected result:** Team creation/update works with success banners; member count updates when
  a user is assigned to the team; manager dropdown lists active users.
- **Evidence:** Team created; updated member count.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-ADM-03 — Configuration: read-only environment settings, projection health and editable Company tax profile (P1)

- **Role:** `system_admin` (Local Admin)
- **Steps:**
  1. Click **Configuration** in the sidebar. Confirm title **Configuration** and subtitle
     **Environment-backed settings that require a deployment to change.**
  2. Confirm the banner **Mandatory fields and notification templates are read-only and come from
     the deployment environment and the reviewed template registry. The company tax profile below
     is editable by system administrators.**
  3. Confirm the **Balance projection health** panel is present with **Run check** and status
     (**Not checked** / **In sync**). Do not repair unless drift is present.
  4. Confirm the **Company tax profile** panel shows **Legal name**, **GSTIN**, **GST state**
     (required selector listing state code and name), **Address** and the **Save tax profile**
     button. When no profile has been saved, the fields start blank.
  5. Validation: clear **GST state** and click **Save tax profile**; confirm the inline error
     **Choose the company GST state.** and no success banner. Select a state (for example
     `27 - Maharashtra`), enter a synthetic GSTIN whose first two digits belong to another state,
     and confirm the inline error **GSTIN state code must match the selected GST state.** with no
     save. Enter a short GSTIN (for example `12345`) and confirm **GSTIN must be exactly 15 characters (currently 5).**
  6. Enter a synthetic legal name, a synthetic GSTIN whose first two digits match the selected
     state, a state and an address; click **Save tax profile**. Confirm the green banner
     **Company tax profile saved.** Reload the page: the saved values are still shown.
  7. Confirm **Mandatory centre fields** lists fields (for example `centre_name`, `phones`,
     `address.line1`, `address.pin`, `address.district`) and **Notification templates** shows the
     count of reviewed template keys and lists them, with no inputs or save buttons in those
     panels.
  8. As `master_data_admin` (or another non-admin role) open `/admin/config` directly; expect
     **No access**. The backend also refuses `GET`/`PUT /v1/admin/tax-profile` with
     `403 FORBIDDEN` for non-admins.
- **Expected result:** Configuration renders the read-only environment panels plus the editable
  Company tax profile for system admin only; validation errors appear inline; a valid save
  persists and shows the success banner; non-admins are denied. Saving a valid profile writes an
  audit entry `company_tax_profile.updated` (entity `company_tax_profile`) and recalculates
  existing draft quotations whose place of supply can now be resolved (CGST+SGST for same-state,
  IGST for other-state).
- **Evidence:** Saved profile banner and reloaded values; inline mismatch error; denial for
  master_data_admin.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-ADM-04 — Models: edit catalogue name/description/publication (P1)

- **Role:** `master_data_admin` (Master Data Admin Dev)
- **Steps:**
  1. Click **Models** in the sidebar. Confirm title **Models**, subtitle
     **Catalogue names, descriptions and website publication.**, and meta `X published of 2`.
  2. Confirm the demo models are listed (`Anita XRay 500`, `Anita Ultrasound U7`) each in a
     panel with a form.
  3. On **Anita XRay 500**: confirm **Product code** is disabled with hint
     **The product code cannot change.**
  4. Change **Public description** to `Regression test description.`, leave **Status** `Active`,
     tick **Publish to the website**, and click **Save changes**.
  5. Confirm green banner **Model updated.**
  6. Confirm the panel reloads with the new description and the **Publish to the website** box
     checked; header published count increases by 1.
  7. Revert the description to its previous text, untick publication, and save; confirm
     **Model updated.**
  8. Confirm there is **no Create model** button or form on the page.
- **Expected result:** Model edits persist and show the success banner; product code cannot be
  changed; there is no create-model UI.
- **Evidence:** Model updated banner; published count change.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-ADM-05 — Service types: create and update (P1)

- **Role:** `master_data_admin` (Master Data Admin Dev)
- **Steps:**
  1. Click **Service types**. Confirm title **Service types**, subtitle
     **The visit purposes a field user can choose, and whether they need approval.**
  2. Under **New service type**, enter **Code** `reg_check`, **Label** `Regression check`,
     **Checklist**:
     ```
     Verify power supply
     Check warning labels
     ```
     leave **Requires manager approval** ticked, click **Create service type**.
  3. Confirm green banner **Service type created.** and a card **Regression check** with
     status **Active** and checklist lines shown in its textarea.
  4. In that card change **Label** to `Regression check updated`, set **Status** `Inactive`,
     untick **Requires manager approval**, add a checklist line `Photograph nameplate`, click
     **Save changes**.
  5. Confirm green banner **Service type updated.** and the card shows the new label, status
     **Inactive**, checkbox unchecked, and updated checklist.
  6. Confirm the **Code** field on the card is disabled (cannot be changed).
  7. Try creating another service type with the same code `reg_check`; submit and confirm a red
     error banner (duplicate code) and no second card.
  8. Reactivate the service type (`Status` `Active`, tick **Requires manager approval**, save).
- **Expected result:** Service type create/update work; code is immutable after creation;
  duplicate code is rejected with a clear banner; checklist one-item-per-line parsing works.
- **Evidence:** Created/updated cards; duplicate error.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-ADM-06 — Model review queue (P0, conditional on pending equipment)

- **Role:** `master_data_admin` (Master Data Admin Dev)
- **Precondition:** At least one equipment record is pending model review. Create one from Android:
  in `runbook-android-service-tickets.md`, add equipment but type a free-text **Model** without
  selecting an approved catalogue model. If the queue shows **The queue is clear** and no pending
  equipment exists, mark this case `BLOCKED` and tell the test lead.
- **Steps:**
  1. Click **Model review** in the sidebar. Confirm title **Model review**, subtitle
     **Equipment saved with a free-text model waits here for a master-data decision.**
  2. Confirm the pending equipment card shows its model text as title, **Make**, **Serial number**,
     **Centre**, **Saved** age, and a decision form with **Decision**, **Catalogue model**,
     **Review note** and **Record review**.
  3. Test validation: choose **Decision** `Link to a catalogue model`, leave **Catalogue model**
     at **Choose a model…**, click **Record review**.
     Confirm red error **Choose a catalogue model to link.**
  4. Choose **Decision** `Approve the printed text`, enter **Review note**
     `Nameplate text is clear and matches the printed model.`, click **Record review**.
  5. Confirm green banner **Equipment approved as printed.** and the card disappears from the
     pending queue.
  6. Repeat with another pending equipment (if available): choose **Link to a catalogue model**,
     pick `Anita XRay 500 · MDL-DEMO-001`, add a note, click **Record review**; expect
     **Equipment linked to a catalogue model.** and removal from the queue.
  7. Test the search field **Search pending equipment** with a make/model/serial fragment and
     click **Search**; confirm filtering or **No pending equipment matches**.
- **Expected result:** The queue lists pending free-text equipment; linking requires a catalogue
  model; approve/reject/link decisions clear the item and show the matching success banner;
  search filters the queue.
- **Evidence:** Pending card; validation error; success banner.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-ADM-07 — Bulk import: materials CSV dry-run and confirm (P0)

- **Role:** `master_data_admin` (Master Data Admin Dev)
- **Steps:**
  1. Click **Import** in the sidebar. Confirm title **Bulk import**, subtitle
     **Load many materials or opening-stock balances from CSV with a mandatory dry-run,
     all-or-nothing apply and downloadable reports.**
  2. Confirm the two dataset cards: **Materials & prices** and **Opening stock**, each with a
     **Download … CSV template** button. Click **Download Materials & prices CSV template** and
     open it to see the exact header:
     `code,name,unit,description,category,part_number,barcode,hsn_sac,gst_rate_percent,sale_price_inr,chargeable,cost_price_inr,minimum_level,default_location_code,serialised,active`
  3. Click **Choose** on **Materials & prices** if not already selected. Confirm the **Mode**
     select offers **Create only — existing codes are errors** and
     **Upsert — update existing materials by code**; leave **Create only**.
  4. Create a CSV file `reg-materials.csv` with that exact header and one data row:
     `REG-IMP-001,Imported regression item,pcs,Imported via bulk import,Spares,PN-IMP-001,,90221400,18,0.00,false,50.00,4,CENTRAL-STORE,false,true`
  5. In **CSV file for Materials & prices**, choose the file and click **Upload & validate**.
  6. Confirm the **Import batch — Materials & prices** page shows status **Validated**, counts
     (Data rows 1, Materials to create 1, Materials to update 0, Skipped 0, Error rows 0) and a
     **Confirm import** panel with a **Confirm import** button.
  7. Click **Confirm import**. Confirm status becomes **Completed** and green banner
     **Import completed. 1 created, 0 updated, 0 skipped.**
  8. Confirm the **Result report** table shows the created row/reference, and links
     **Download result CSV** / **Download error CSV** work.
  9. Confirm the **No automatic undo** callout is shown; open **Materials** and search
     `REG-IMP-001`: it exists with unit `pcs`, minimum level `4`, default location `CENTRAL-STORE`.
- **Expected result:** Upload only validates (creates a dry-run batch); nothing changes until
  Confirm import; confirming applies all rows and shows completion counts/report; the material
  now exists.
- **Evidence:** Validated batch counts; completed banner; material card.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-ADM-08 — Bulk import: validation errors block confirm (P0)

- **Role:** `master_data_admin` (Master Data Admin Dev)
- **Precondition:** `REG-IMP-001` exists from RT-DASH-ADM-07.
- **Steps:**
  1. On **Import → Materials & prices** (Mode **Create only**), upload a CSV with the same header
     and two rows: one valid new code `REG-IMP-002` and one duplicate existing code `REG-IMP-001`.
  2. Click **Upload & validate**.
  3. Confirm the batch page shows status **Validated** but **Error rows** ≥ 1; the
     **Validation errors** panel lists the offending Line/Column/Code/Message/Value and says
     **Fix these rows in the CSV and upload a new file. Nothing is applied while any error exists.**
  4. Confirm the **Confirm import** panel/button is **not** shown.
  5. Click **Download error CSV**; confirm the error rows download.
  6. Confirm `REG-IMP-002` was **not** created (search Materials).
  7. Correct the CSV (remove or change the duplicate row), upload again with a new code/unique
     file, and confirm the new batch has Error rows 0 and Confirm import is available. Do not
     confirm unless you want the extra material.
- **Expected result:** Any validation error disables confirmation and blocks apply; error CSV
  downloads; no rows from an errored batch are applied (all-or-nothing dry-run).
- **Evidence:** Error table; download link.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-ADM-09 — Bulk import: opening stock CSV preview and post (P0)

- **Role:** `master_data_admin` (Master Data Admin Dev)
- **Precondition:** `REG-IMP-001` exists (from RT-DASH-ADM-07), location `CENTRAL-STORE` is active
  and `REG-IMP-001` has no movements at that location. Opening stock import requires
  `require_master_data` — master_data_admin is sufficient here (the import endpoint posts opening
  stock via import even though the single-movement opening form restricts to inventory_user/
  system_admin; see §4).
- **Steps:**
  1. Open **Import**, click **Choose** on the **Opening stock** card.
  2. Download the **Opening stock CSV template** and confirm the header:
     `material_code,location_code,quantity,condition,reason,received_cost_inr`
  3. Create `reg-opening.csv` with one row:
     `REG-IMP-001,CENTRAL-STORE,7,new,Opening stock import regression,0.00`
  4. Upload it and click **Upload & validate**.
  5. Confirm **Import batch — Opening stock** shows status **Validated**, counts and an
     **Opening stock preview** table with columns Line, Material, Location, Quantity,
     Current on hand, Projected on hand, Condition, Reason (`7` projected).
  6. Click **Confirm import**; confirm status **Completed** and banner
     **Import completed. 1 opening stock entry posted.**
  7. Open **Inventory → Stock on hand**: `REG-IMP-001` at `CENTRAL-STORE` shows on hand `7 pcs`,
     status/ledger with **Opening stock** approved movement.
  8. Try uploading the same opening stock CSV again; validate and confirm the batch shows
     validation errors (opening already posted / prior movement) and Confirm is unavailable.
- **Expected result:** Opening stock import previews projections, posts direct approved opening
  movements on confirm, and rejects a second opening for the same material/location.
- **Evidence:** Preview table; completed banner; stock row; duplicate error.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

### RT-DASH-ADM-10 — Admin access gates (P0)

- **Role:** see steps
- **Steps:**
  1. Sign in as `master_data_admin` and open `/admin/users`, `/admin/teams`, `/admin/config`
     directly — each must show **No access**.
  2. As `master_data_admin`, open `/admin/models`, `/admin/service-types`, `/admin/import`,
     `/equipment/review` — each must load.
  3. Sign in as `reporting_manager` and open `/admin/import` — **No access**.
  4. Sign in as `inventory_user` and open `/admin/models` — **No access**.
  5. Sign in as `website_admin` and open `/equipment/review` — **No access**.
- **Expected result:** Users/Teams/Configuration are system-admin only; Models, Service types,
  Import and Model review are master-data/system-admin only; other roles get **No access**.
- **Evidence:** Screenshots of two denials and one allowed page.
- **Result:** [ ] PASS [ ] FAIL [ ] BLOCKED — Defect ID: ________

---

## 4. Known limitations / do not report

- **Users** created from the dashboard have no password field; they cannot sign in until a
  password is set (create accounts with passwords via the backend CLI or Identity Provider).
  Do not report inability to log in as a dashboard-created user as a regression defect.
- There is **no create-model** form on **Models**; only edit existing models and publish flag.
- There is **no approval-rule or delegation management UI**; those are backend/API configuration.
- **Configuration** environment settings are read-only by design (T14 option B); environment
  changes require redeploy. The **Company tax profile** panel is the only runtime-editable
  configuration (system admin only).
- **Company tax profile** (G1 / AND-05):
  - Seller GST state resolution order: saved profile state → environment `COMPANY_STATE_CODE` →
    state derived from `COMPANY_GSTIN` → existing `COMMERCIAL_SELLER_NOT_CONFIGURED` error
    (**The office has not set the company GST state. Ask your administrator.**).
  - Saving a valid profile recalculates **draft** quotations only; issued and accepted quotations
    keep their stored totals. A draft created without a seller state shows the notice **GST not
    calculated — the company GST state has not been set yet.**
  - There is no delete endpoint for the profile: to fall back to environment values, an operator
    must remove the `company_tax_profile` row in the database (take a backup first).
  - The Playwright spec `dashboard/tests/e2e/qa-company-tax-profile.spec.ts` expects a clean
    local dev database with no `company_tax_profile` row and empty `COMPANY_STATE_CODE` /
    `COMPANY_GSTIN` in `deploy/local/.env`.
  - For real finance values in a target environment, follow
    `docs/qa-review/bugs/anita-handoff/anita-handoff/docs/handoff/T3-company-tax-profile-UAT-checklist.md`.
- Model review only lists equipment whose `model_review_state` is `pending`; equipment linked to a
  catalogue model on save does not appear.
- Bulk import:
  - Maximum 5 MB and 5,000 data rows per file; batches over 1,000 rows apply as a background job
    (status **Queued**/**Running**) and the page polls for completion.
  - There is **no automatic undo**; corrections use material edits or stock adjustments with audit.
  - Opening-stock import is allowed for master-data admins at the endpoint level (the page and
    action require master-data roles) even though direct single opening-stock entry is restricted
    to inventory_user/system_admin. Treat this as an informational quirk; follow the test steps.
  - CSV blank cells clear editable optional fields on upsert except GST, which keeps its stored
    value when blank.
- Service-type code is immutable; create a new service type if the code must change.

## 5. Sign-off

| Tester | Date | Build/commit | Passed | Failed | Blocked | Notes |
|---|---|---|---|---|---|---|
| | | | | | | |
