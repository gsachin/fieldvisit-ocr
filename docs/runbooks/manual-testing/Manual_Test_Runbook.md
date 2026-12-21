# Manual Test Runbook — Material Management & Functional Backlog

> **Branch:** `feat/windows-db-bootstrap`
> **Date:** 2026-12-19
> **Scope:** manual verification of every functionality changed in the material
> management (MM) and functional backlog work, including migrations 0023–0026,
> backend APIs, dashboard pages, Android flows, dev setup script and the
> material-image ETag/304 fix.
> **Out of scope / not built yet:** FR-011 address links (T10), FR-031 catalogue
> projection (T11), FR-032 catalogue sync (T12), FR-021b push/in-app delivery
> (T13), audit viewer, material requests/imports/low-stock alerts.

---

## 0. Test session setup

### 0.1 URLs and services

| Service | URL |
|---|---|
| Dashboard | `http://127.0.0.1:3000` |
| Backend API | `http://127.0.0.1:18010` |
| Backend API docs | `http://127.0.0.1:18010/docs` |
| Backend health | `http://127.0.0.1:18010/health` |
| Backend readiness | `http://127.0.0.1:18010/ready` (503 if host Ollama is not running) |
| PostgreSQL | `127.0.0.1:55432` — DB `anita` / `anita_test`, user `anita` |

Start/validate the stack from the repository root:

```powershell
Set-Location D:\Guruji\fieldvisit-ocr-local
powershell -ExecutionPolicy Bypass -File .\dev_setup_seed.ps1 -Yes -SkipAndroid
```

For Android testing run `dev_setup_seed.ps1 -Yes` (or build with
`cd android; .\gradlew.bat :app:assembleDebug`).

### 0.2 Seeded accounts

| Role | Phone | Password | Use for |
|---|---|---|---|
| `system_admin` | `+919812345678` | `LocalDevPassw0rd!` | Users, teams, configuration, all admin/report screens |
| `field_visitor` | `+919876543210` | `FieldDevPassw0rd!` | Android field flows, ticket creation, submissions, own-scope reports |
| `reporting_manager` | `+919700000001` | `ManagerDevPassw0rd!` | Ticket approvals, team-scoped reports |
| `master_data_admin` | `+447700900003` | `MasterDataDevPassw0rd!` | Model review, materials, models, service types, inventory approvals |
| `inventory_user` | `+447700900004` | `InventoryDevPassw0rd!` | Inventory movements, holds, material images, material reports |
| `website_admin` | `+447700900005` | `WebsiteDevPassw0rd!` | Base navigation / negative role checks |

Dev-only credentials from `deploy/local/.env.example`:
`+919812345678 / LocalDevPassw0rd!`.

### 0.3 Helper functions (run once per PowerShell session)

Run from the repository root. These helpers wrap Docker/psql and the API:

```powershell
Set-Location D:\Guruji\fieldvisit-ocr-local
$Base = "http://127.0.0.1:18010"
$Run = "MT-" + (Get-Date -Format "yyyyMMdd-HHmmss")

function Dc { docker compose --env-file deploy/local/.env -f deploy/local/docker-compose.dev.yml @args }
function Psql([string]$Sql) { Dc exec -T postgres psql -U anita -d anita -v ON_ERROR_STOP=1 -c $Sql }

function Login([string]$Phone, [string]$Password) {
    $body = @{ phone = $Phone; password = $Password } | ConvertTo-Json -Compress
    return (Invoke-RestMethod -Uri "$Base/v1/auth/login" -Method Post -ContentType "application/json" -Body $body).access_token
}

function Api {
    param(
        [string]$Method,
        [string]$Path,
        [string]$Token,
        $Body = $null,
        [string]$IdempotencyKey = $null
    )
    $headers = @{ Authorization = "Bearer $Token" }
    if ($IdempotencyKey) { $headers["Idempotency-Key"] = $IdempotencyKey }
    $request = @{ Uri = "$Base$Path"; Method = $Method; Headers = $headers; TimeoutSec = 30 }
    if ($null -ne $Body) {
        $request["ContentType"] = "application/json"
        $request["Body"] = ($Body | ConvertTo-Json -Depth 12 -Compress)
    }
    return Invoke-RestMethod @request
}

$AdminToken     = Login "+919812345678" "LocalDevPassw0rd!"
$FieldToken     = Login "+919876543210" "FieldDevPassw0rd!"
$ManagerToken   = Login "+919700000001" "ManagerDevPassw0rd!"
$MasterToken    = Login "+447700900003" "MasterDataDevPassw0rd!"
$InventoryToken = Login "+447700900004" "InventoryDevPassw0rd!"
$WebsiteToken   = Login "+447700900005" "WebsiteDevPassw0rd!"
```

Create a small valid PNG for upload tests:

```powershell
New-Item -ItemType Directory -Force "$PWD\tmp-manual-test" | Out-Null
$PngPath = "$PWD\tmp-manual-test\sample.png"
$pngBase64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
[IO.File]::WriteAllBytes($PngPath, [Convert]::FromBase64String($pngBase64))
```

### 0.4 Lookup current reference IDs

```powershell
$ServiceTypes = (Api GET "/v1/service-types?include_inactive=true" $AdminToken)
$ServiceTypes | Format-Table code, label, requires_approval, active
$StApproval  = ($ServiceTypes | Where-Object code -eq "ad_hoc").id
$StNoApproval = ($ServiceTypes | Where-Object code -eq "business_development").id

$Centres = (Api GET "/v1/centres?limit=200" $AdminToken).items
$Centres | Format-Table centre_code, centre_name, id
$CentreId = ($Centres | Where-Object centre_code -eq "CTR-DEMO-001").id

$Locations = (Api GET "/v1/stock-locations?include_inactive=true" $InventoryToken).items
$Locations | Format-Table code, name, kind, id
$CentralStoreId = ($Locations | Where-Object code -eq "Central store").id
```

> **Note:** always pass unique `Idempotency-Key` values on mutating calls
> (`$Run + "-<test-id>"`). The API returns `400 IDEMPOTENCY_KEY_REQUIRED` when
> a required key is missing.

### 0.5 Role capability matrix (expected)

| Capability | field_visitor | reporting_manager | master_data_admin | inventory_user | website_admin | system_admin |
|---|---|---|---|---|---|---|
| Create ticket (`POST /v1/tickets`) | yes | yes | yes | yes | yes | yes |
| Approve ticket (`POST /v1/tickets/{id}/decision`) | no | yes | no* | no | no | yes |
| Add material movement to ticket | own/assigned | assigned | system/own | system/own | system/own | yes |
| Approve movement (`/inventory/transactions/{id}/decision`) | no | no | yes | yes | no | yes |
| Create/update material, upload image | no | no | yes | yes | no | yes |
| Read material image (`GET .../image`) | yes | yes | yes | yes | yes | yes |
| Holds (`/inventory/holds`) | no | no | yes | yes | no | yes |
| Service types / models writes | no | no (model create only via API?) | yes | no | no | yes |
| Users / teams / admin config | no | no | no | no | no | yes |
| Dashboard Reports page | no | yes | yes | yes | no | yes |

`*` reporting_manager is the default ticket approver role unless an active
`ApprovalRule` names another approver role; `system_admin` is always allowed.

---

## 1. Environment, stack and database migrations

### ENV-01 — Stack health and dev setup validator

**Steps**
1. Run `powershell -ExecutionPolicy Bypass -File .\dev_setup_seed.ps1 -Check`.
2. Run `Invoke-RestMethod http://127.0.0.1:18010/health`.
3. Run `Invoke-WebRequest http://127.0.0.1:3000/login -UseBasicParsing | Select-Object StatusCode`.
4. Run `Dc ps`.

**Check / expected result**
- `-Check` reports `deploy/local/.env exists`, `backend/.venv present`,
  `Docker daemon reachable`, `sdkmanager found`, and exits 0.
- `/health` returns `status: ok`, `service: Anita Extraction API`.
- Dashboard `/login` returns HTTP 200.
- `postgres`, `backend` and `dashboard` are `Up (healthy)`.

### ENV-02 — Alembic head and schema 0023–0026

**Steps**
1. `Dc exec -T backend alembic current`
2. For both databases (`anita`, `anita_test`):
   ```powershell
   Psql "SELECT version_num FROM alembic_version;"
   ```
3. Check new columns:
   ```powershell
   Psql "SELECT table_name || '.' || column_name FROM information_schema.columns WHERE table_schema='public' AND (table_name, column_name) IN (VALUES ('attachments','equipment_id'), ('equipment','model_review_state'), ('equipment','model_review_note'), ('equipment','model_reviewed_by'), ('equipment','model_reviewed_at'), ('materials','description'), ('materials','minimum_level'), ('materials','image_storage_key'), ('materials','image_mime'), ('materials','image_sha256'), ('materials','image_updated_at'), ('inventory_transactions','condition')) ORDER BY 1;"
   ```
4. Check the unique part-number index and condition values:
   ```powershell
   Psql "SELECT indexname, indexdef FROM pg_indexes WHERE indexname='ix_materials_part_number_unique';"
   Psql "SELECT condition, count(*) FROM inventory_transactions GROUP BY condition ORDER BY condition;"
   ```

**Check / expected result**
- Both DBs are at `0026`.
- All 12 columns exist.
- `ix_materials_part_number_unique` exists and is a `CREATE UNIQUE INDEX ... WHERE (part_number IS NOT NULL)`.
- Only `new` and `used` condition rows exist (no NULLs/other values).

### ENV-03 — Balance projection parity

**Steps**
1. `Dc exec -T backend python -m app.cli rebuild-inventory-balances --check`
2. Run the read-only migration checker from the host venv (the script is not
   baked into the backend image):
   ```powershell
   $pgPass = (Get-Content deploy/local/.env | Where-Object { $_ -match '^POSTGRES_PASSWORD=' }) -replace '^POSTGRES_PASSWORD=', ''
   $encoded = [uri]::EscapeDataString($pgPass)
   $url = "postgresql+psycopg://anita:$encoded@127.0.0.1:55432/anita"
   backend\.venv\Scripts\python.exe scripts\mm_migration_check.py --database-url $url --check
   ```

**Check / expected result**
- CLI prints `inventory balances match the ledger` and exits 0.
- Checker reports 0 duplicate part numbers, 0 invalid condition rows, 0 balance-drift rows.

### ENV-04 — Dev setup migration preflight and stale-schema upgrade

**Steps**
1. Verify `dev_setup_seed.ps1` contains the 0025 duplicate preflight before
   `alembic upgrade head` in `New-Databases` and before backend start in
   `Install-DockerStack`.
2. On a disposable copy (or optional local test), add a duplicate
   `part_number` to two materials in a scratch DB and run the script; it must
   stop with the duplicate list, not an Alembic traceback.
3. Confirm the backend `init-db` now runs pending Alembic migrations even when
   the schema already exists (`AUTO_CREATE_TABLES=false`).

**Check / expected result**
- Duplicate part numbers fail preflight with
  `migration 0025 cannot create the unique part-number index` and the SQL
  duplicate list.
- Re-running the setup on an older-schema database upgrades it and reports
  `Applied pending Alembic migrations to the existing database.` (backend
  container logs).
- `backend/.venv/Scripts/python.exe -m pytest backend/tests/test_cli.py -q`
  includes `test_init_db_upgrades_an_existing_stale_schema` and passes.

### ENV-05 — Docker Desktop stopped/start wait (optional, affects dev machine)

**Steps**
1. Confirm `Ensure-Docker` uses `Test-DockerDaemon` with
   `$ErrorActionPreference = "Continue"` and starts
   `Docker Desktop.exe` before polling up to 300 s.
2. If safe to restart Docker Desktop during your test window: quit Docker
   Desktop, run `dev_setup_seed.ps1 -Yes -SkipAndroid`, and watch the output.

**Check / expected result**
- Script prints `Docker daemon is not running; starting Docker Desktop`,
  progress lines, then `Docker daemon is ready`, and continues to build/start.
- No `NativeCommandError` halt occurs from `docker info` while the daemon is
  down.

---

## 2. Authentication, roles and dashboard navigation

### AUTH-01 — Login all seeded accounts (API + dashboard)

**Steps**
1. In PowerShell run `Login` for each of the six accounts (already done in
   helpers).
2. Open `http://127.0.0.1:3000/login`; sign in as `system_admin`.
3. Repeat for each role (use private window or sign out/in).

**Check / expected result**
- `POST /v1/auth/login` returns HTTP 200 with `access_token` and `user.roles`.
- Each role's login succeeds; dashboard shows the sidebar user name and role.

### AUTH-02 — Dashboard nav visibility per role

**Steps**
1. As `field_visitor`, inspect the sidebar links.
2. As `reporting_manager`, inspect links.
3. As `master_data_admin`, inspect links.
4. As `inventory_user`, inspect links.
5. As `system_admin`, inspect links.

**Check / expected result**
- `field_visitor` / `website_admin`: only **Approvals, Tickets, Commercial,
  Inventory, Centres**.
- `reporting_manager` + `inventory_user`: add **Reports**.
- `master_data_admin`: base + **Reports** + **Model review, Models, Materials,
  Service types**; no **Users/Teams/Configuration**.
- `system_admin`: all links including **Users, Teams, Configuration**.

### AUTH-03 — Unauthenticated and wrong-role API/dashboard access

**Steps**
1. `curl.exe -s -i http://127.0.0.1:18010/v1/users` (no token).
2. `Api GET "/v1/users" $FieldToken` (expect error).
3. `Api GET "/v1/admin/config" $MasterToken`.
4. As `field_visitor` in dashboard, browse directly to `/admin/materials`,
   `/equipment/review`, `/reports`, `/admin/users`.

**Check / expected result**
- No token → `401 UNAUTHORIZED`.
- `field_visitor` GET `/v1/users` → `403 FORBIDDEN`.
- `master_data_admin` GET `/v1/admin/config` → `403 FORBIDDEN`.
- Dashboard direct URLs redirect to `/no-access` (or forbidden page) for
  unauthorized roles.

### AUTH-04 — Role changes and suspended accounts take effect immediately

**Steps** (performed in section 13 IAM; mark after IAM tests)
1. Admin suspends an existing active user via `PATCH /v1/users/{id}`.
2. Use that user's previously issued token for `GET /v1/auth/me`.
3. Reactivate the user and log in again.

**Check / expected result**
- Suspended user's existing token is rejected on the next request.
- After re-activation login works.
- Admin cannot change own roles/status (`403`/forbidden message).

---

## 3. Centre duplicate matching by centre code (FR-009)

### MATCH-01 — Exact centre code returns an explainable candidate

**Steps**
1. The endpoint requires an authenticated session. Call with any signed-in
   user token:
   ```powershell
   $match = Api POST "/v1/centres/match" $FieldToken @{
       centre_code = "  ctr-demo-001  "
       centre_name = "Completely Different Name"
   }
   $match.candidates | Format-List
   ```
2. Inspect the candidate with `centre_code` `CTR-DEMO-001`.

**Check / expected result**
- Candidate present with `centre_code = "CTR-DEMO-001"`, `score >= 0.95`,
  `reasons` contains `exact centre code`.
- A conflicting/unknown code does not suppress a strong name/phone candidate
  (test with `centre_code = "NO-SUCH-CODE"` + exact existing centre name).

### MATCH-02 — Dashboard and Android show the centre code

**Steps**
1. Dashboard (any role that sees matches, or open a submission/match screen)
   verify `MatchList` renders `Code: <centre_code>` when present.
2. Android: sign in as `field_visitor`, use centre capture/review flow, enter a
   centre code/name, review duplicate matches.

**Check / expected result**
- The match row shows the candidate centre code under the name/phone.
- Exact-code match shows reason text containing `exact centre code`.

### MATCH-03 — Unknown code adds no false candidate

**Steps**
1. Call `Api POST "/v1/centres/match" $FieldToken @{ centre_code = "UNKNOWN-999" }`.
2. Call with no auth header: `Invoke-RestMethod`/`curl.exe -s -i -X POST "$Base/v1/centres/match" -H "Content-Type: application/json" -d '{"centre_code":"UNKNOWN-999"}'` → expect `401 UNAUTHORIZED`.

**Check / expected result**
- Response has `candidates: []` (or only candidates matched by other supplied
  fields). No candidate is invented from an unknown code.

---

## 4. Equipment nameplate photo link (FR-013)

### EQ-01 — Link a nameplate attachment at equipment creation

**Steps**
1. Create a submission as `field_visitor`:
   ```powershell
   $sub = Api POST "/v1/submissions" $FieldToken @{
       message_id = "$Run-eq-sub"
       sender_phone = "+919876543210"
       kind = "equipment"
       ocr_text = "ANITA XRAY 500 SN-$Run"
   } "$Run-eq-sub-idem"
   $sub.id
   ```
2. Upload a `serial_photo` to the submission (use a real small image file):
   ```powershell
   $attRaw = curl.exe -s -X POST "$Base/v1/submissions/$($sub.id)/attachments" `
       -H "Authorization: Bearer $FieldToken" `
       -H "Idempotency-Key: $Run-eq-att" `
       -F "kind=serial_photo" `
       -F "file=@$PngPath;type=image/png"
   $att = $attRaw | ConvertFrom-Json
   $att.id
   ```
3. Create a catalogued model (as `master_data_admin`) and equipment with the
   attachment:
   ```powershell
   $model = Api POST "/v1/models" $MasterToken @{
       product_code = "MDL-$Run"
       name = "Runbook Test Model"
       brand = "Anita Medical"
       family = "Imaging"
   }
   $eq = Api POST "/v1/equipment" $FieldToken @{
       centre_id = $CentreId
       model_id = $model.id
       serial_number = "SN-$Run"
       nameplate_attachment_id = $att.id
   } "$Run-eq-create"
   ```
4. `Api GET "/v1/equipment/$($eq.id)" $FieldToken`.

**Check / expected result**
- Equipment response has `nameplate_attachment_id = $att.id`,
  `model_review_state = "not_required"`.
- `GET /v1/attachments/$($att.id)` returns `equipment_id = $eq.id` and retains
  `submission_id = $sub.id`.
- DB audit has `equipment.nameplate_linked` for that equipment id.

### EQ-02 — Nameplate validation rules (negative path)

**Steps** (use `$FieldToken` / `$InventoryToken` / upload variations)
1. Upload a `centre_photo` attachment to a submission; try creating equipment
   with that attachment id.
2. Try creating equipment with a random/missing UUID as
   `nameplate_attachment_id`.
3. Reuse `$att.id` on a second equipment record (new serial).
4. Have a different user (`$InventoryToken`) try to create equipment with
   `$FieldToken`'s attachment.

**Check / expected result**
- Wrong kind → `422 VALIDATION_FAILED` field `nameplate_attachment_id`.
- Missing attachment → `422 VALIDATION_FAILED`.
- Reused attachment → `409 NAMEPLATE_ALREADY_LINKED`.
- Another user's photo → `403 FORBIDDEN`.

### EQ-03 — Ticket detail shows the nameplate photo

**Steps**
1. Create a ticket as `field_visitor` on `$CentreId` / `$eq.id` (use
   `business_development` to skip approval, or approve it first):
   ```powershell
   $t = Api POST "/v1/tickets" $FieldToken @{
       centre_id = $CentreId
       equipment_id = $eq.id
       service_type_id = $StNoApproval
       summary = "Nameplate display test $Run"
       visitor_phone = "+919876543210"
   } "$Run-eq-ticket"
   ```
2. Open `http://127.0.0.1:3000/tickets/$($t.id)` as `system_admin` (or the
   assigned manager).

**Check / expected result**
- Ticket's **Equipment** section shows a **Nameplate** thumbnail/link to
  `/api/attachments/<equipment.nameplate_attachment_id>` and the image loads.
- Without a linked nameplate the section shows only the equipment label.

### EQ-04 — Android nameplate capture links on save

**Steps**
1. In Android as `field_visitor`, open **Start a service ticket** → centre →
   **Add equipment** → nameplate capture/review.
2. Save the equipment from the confirm screen.

**Check / expected result**
- Equipment created/updated via API has `nameplate_attachment_id` set (verify
  `GET /v1/equipment?centre_id=...`).
- Photo is visible on ticket detail in the dashboard.

---

## 5. Unknown-model review (FR-015)

### MODEL-01 — Free-text equipment is flagged pending

**Steps**
1. Create equipment with `model_text` only (no `model_id`) as any signed-in
   user:
   ```powershell
   $ft = Api POST "/v1/equipment" $FieldToken @{
       centre_id = $CentreId
       make = "Anita"
       model_text = "UNKNOWN MODEL $Run"
       serial_number = "SN-FT-$Run"
   } "$Run-ft-create"
   ```
2. Fetch `Api GET "/v1/equipment/$($ft.id)" $FieldToken`.

**Check / expected result**
- Equipment has `model_id = null`,
  `model_review_state = "pending"`, `model_reviewed_by = null`,
  `model_reviewed_at = null`.
- Equipment created with a catalogued `model_id` (from section 4) has
  `model_review_state = "not_required"`.

### MODEL-02 — Dashboard review queue and list filter

**Steps**
1. Sign in to dashboard as `master_data_admin`.
2. Open **Model review** (`/equipment/review`); search by serial/model text.
3. Also call:
   ```powershell
   (Api GET "/v1/equipment?model_review_state=pending&limit=100" $MasterToken).items | Format-Table id, serial_number, model_text, model_review_state
   (Api GET "/v1/equipment?model_review_state=bogus" $MasterToken)
   ```

**Check / expected result**
- Pending free-text equipment appears in `/equipment/review` (queue count
  increases).
- Valid filter returns pending rows; invalid state returns `422
  VALIDATION_FAILED`.
- `field_visitor` API call to review endpoint returns `403 FORBIDDEN`;
  `master_data_admin`/`system_admin` menues show **Model review**.

### MODEL-03 — Review decision `link`

**Steps**
1. As `master_data_admin` call:
   ```powershell
   $reviewed = Api POST "/v1/equipment/$($ft.id)/model-review" $MasterToken @{
       decision = "link"
       model_id = $model.id
       note = "Matched to catalogue model $Run"
   }
   ```
   Or use the dashboard Model review form: choose the model, note, submit
   **Link**.
2. `Psql "SELECT action, before, after FROM audit_log WHERE action='equipment.model_reviewed' ORDER BY created_at DESC LIMIT 1;"`

**Check / expected result**
- Response has `model_id = $model.id`, `model_text = model.name`,
  `model_review_state = "approved"`, `model_review_note`, `model_reviewed_by`,
  `model_reviewed_at` set.
- Audit row `equipment.model_reviewed` has before `pending` → after `approved`.
- Equipment disappears from pending queue.

### MODEL-04 — Review decisions `approve_text` and `reject`

**Steps**
1. Create a second free-text equipment (as in MODEL-01).
2. Call `POST /v1/equipment/{id}/model-review` with
   `{ "decision": "approve_text", "note": "Printed text is acceptable" }`.
3. Create a third free-text equipment; call with
   `{ "decision": "reject", "note": "Not an Anita model" }`.
4. Negative decisions: `decision = "link"` without `model_id` → expect `422
   VALIDATION_FAILED` field `model_id`; `decision = "link"` with a random
   inactive/unknown model UUID → `422 VALIDATION_FAILED`.
5. Try review with `$FieldToken` → `403`.

**Check / expected result**
- `approve_text` sets state `approved` while `model_id` remains null.
- `reject` sets state `rejected` and stores the note.
- Missing/unavailable model id for `link` → `422 VALIDATION_FAILED`.
- Non-master-data user → `403 FORBIDDEN`.

> `approve_text` requires the equipment to have non-empty `model_text`;
> equipment created through the API always has model text (catalogued models
> copy `model.name`), so the empty-text error is covered by backend unit tests
> rather than manual setup.

---

## 6. Material master and images (MM-B/C/D/E)

### MAT-01 — Create and update material master fields

**Steps**
1. Create a test stock location (as `$InventoryToken`):
   ```powershell
   $loc = Api POST "/v1/stock-locations" $InventoryToken @{
       code = "LOC-$Run"
       name = "Runbook Test Store"
       kind = "stores"
   } "$Run-loc"
   ```
2. Create a material with the new fields:
   ```powershell
   $mat = Api POST "/v1/materials" $MasterToken @{
       code = "MAT-$Run"
       name = "Runbook Test Part $Run"
       description = "Created by manual runbook $Run"
       unit = "pcs"
       category = "Test"
       part_number = "PN-$Run"
       barcode = "BC$Run"
       minimum_level = 2
       default_location_id = $loc.id
   } "$Run-mat"
   ```
3. Patch description / minimum_level / part_number / active etc. (PATCH
   requires an `Idempotency-Key`):
   ```powershell
   $mat2 = Api PATCH "/v1/materials/$($mat.id)" $MasterToken @{
       description = "Updated description"
       minimum_level = 5
   } "$Run-mat-patch-1"
   ```
4. Verify via GET `/v1/materials?q=MAT-$Run` and dashboard **Admin →
   Materials** (`/admin/materials`) as `master_data_admin` / `system_admin`.

**Check / expected result**
- Create returns 201 with `description`, `minimum_level`, `has_image = false`,
  `part_number`, `barcode`.
- PATCH updates fields and records audit `material.updated`.
- Dashboard Materials page lists the material, searchable by code/name, shows
  minimum level/description/location, and supports edit/deactivate/reactivate.

### MAT-02 — Duplicate and validation rules

**Steps**
1. Create another material with the same `part_number` `PN-$Run` → expect
   conflict.
2. Create another material with the same `barcode` `BC$Run` → expect conflict.
3. PATCH `$mat.id` with `minimum_level = -1` (with a fresh Idempotency-Key)
   → expect validation error.
   `Api PATCH "/v1/materials/$($mat.id)" $MasterToken @{ minimum_level = -1 } "$Run-mat-neg"`
4. PATCH `$mat.id` with `{ "code": "CHANGED" }` → expect 422 (code immutable,
   unknown field).
   `Api PATCH "/v1/materials/$($mat.id)" $MasterToken @{ code = "CHANGED" } "$Run-mat-code"`
5. PATCH as `$FieldToken` → expect `403 FORBIDDEN`.
   `Api PATCH "/v1/materials/$($mat.id)" $FieldToken @{ name = "No" } "$Run-mat-field"`

**Check / expected result**
- Duplicate part number → `409 PART_NUMBER_DUPLICATE`.
- Duplicate barcode → `409 BARCODE_DUPLICATE`.
- Negative minimum → `422 VALIDATION_FAILED`.
- Code change attempt → `422 VALIDATION_FAILED` (extra field forbidden).
- Field visitor write → `403 FORBIDDEN`.

### MAT-03 — Material image upload and metadata

**Steps**
1. Upload a PNG as `$MasterToken` (or `inventory_user`):
   ```powershell
   $imgRaw = curl.exe -s -X PUT "$Base/v1/materials/$($mat.id)/image" `
       -H "Authorization: Bearer $MasterToken" `
       -F "file=@$PngPath;type=image/png"
   $img = $imgRaw | ConvertFrom-Json
   $img.has_image
   ```
2. Check DB metadata:
   ```powershell
   Psql "SELECT code, image_storage_key, image_mime, image_sha256, image_updated_at FROM materials WHERE code='MAT-$Run';"
   ```
3. Upload via dashboard **Admin → Materials → Edit → Image** as
   `master_data_admin`, then remove the image via the dashboard.

**Check / expected result**
- Upload response `has_image = true`; DB `image_storage_key` is
  `materials/<material_uuid>/<sha256>.png`, MIME `image/png`, `image_sha256`
  matches `Get-FileHash -Algorithm SHA256 $PngPath`.
- Audit `material.image_updated` recorded with operation `upload` / `delete`.
- Dashboard thumbnail updates immediately after upload and disappears after
  remove.

### MAT-04 — Material image validation errors

**Steps**
1. Prepare small negative fixtures:
   ```powershell
   $GifPath = "$PWD\tmp-manual-test\sample.gif"
   [IO.File]::WriteAllBytes($GifPath, [Text.Encoding]::ASCII.GetBytes("GIF89a-not-accepted"))
   $SpoofPath = "$PWD\tmp-manual-test\fake.png"
   [IO.File]::WriteAllText($SpoofPath, "not-a-png")
   $BigPath = "$PWD\tmp-manual-test\big.png"
   [IO.File]::WriteAllBytes($BigPath, [byte[]](1..(5*1024*1024 + 1) | ForEach-Object { 0 }))
   ```
2. Upload GIF (`curl.exe -X PUT ... -F "file=@$GifPath;type=image/gif"`) → expect 415.
3. Upload `$SpoofPath` with `type=image/png` → expect 422.
4. Upload `$BigPath` with `type=image/png` → expect 413.
5. Upload with `$FieldToken` → expect 403.
6. `GET` the image without a token → expect 401.

**Check / expected result**
- Unsupported MIME → `415 MATERIAL_IMAGE_INVALID`.
- Spoofed signature → `422 MATERIAL_IMAGE_INVALID`.
- Oversized → `413 MATERIAL_IMAGE_TOO_LARGE`.
- Field visitor PUT/DELETE → `403 FORBIDDEN`; anonymous GET → `401 UNAUTHORIZED`.

### MAT-05 — Private image GET headers and ETag/304 handling

**Steps**
1. Upload `$PngPath` to `$mat.id` (if not already present).
2. Fetch headers:
   ```powershell
   $sha = (Get-FileHash -Algorithm SHA256 $PngPath).Hash.ToLowerInvariant()
   $etag = '"' + $sha + '"'
   curl.exe -s -i "$Base/v1/materials/$($mat.id)/image" -H "Authorization: Bearer $FieldToken"
   ```
3. Conditional requests with matching, weak, multi-tag and wildcard validators:
   ```powershell
   curl.exe -s -i "$Base/v1/materials/$($mat.id)/image" -H "Authorization: Bearer $FieldToken" -H "If-None-Match: $etag"
   curl.exe -s -i "$Base/v1/materials/$($mat.id)/image" -H "Authorization: Bearer $FieldToken" -H "If-None-Match: W/$etag"
   curl.exe -s -i "$Base/v1/materials/$($mat.id)/image" -H "Authorization: Bearer $FieldToken" -H "If-None-Match: `"other`, $etag"
   curl.exe -s -i "$Base/v1/materials/$($mat.id)/image" -H "Authorization: Bearer $FieldToken" -H "If-None-Match: *"
   ```
4. Stale validator:
   ```powershell
   curl.exe -s -i "$Base/v1/materials/$($mat.id)/image" -H "Authorization: Bearer $FieldToken" -H "If-None-Match: `"stale`""
   ```
5. Replace the image with a different PNG, then retry with the old `$etag`.
6. Delete the image (`Api DELETE "/v1/materials/$($mat.id)/image" $MasterToken`),
   then GET with the old `$etag`.

**Check / expected result**
- 200 response includes `Content-Type: image/png`, `ETag: "$sha"`,
  `Cache-Control: private, max-age=300`,
  `X-Content-Type-Options: nosniff`.
- Matching strong/weak/multi/`*` `If-None-Match` returns **HTTP 304** with empty
  body and the same ETag/cache/nosniff headers.
- Stale validator returns **200** with full image.
- After replacing the image, old ETag returns **200** with the new bytes/ETag.
- After delete, GET with old ETag returns **404** (never 304 for missing object).

### MAT-06 — Barcode lookup exposes `has_image`

**Steps**
1. Update/create a material with barcode `BCLOOK-$Run`.
2. `Api GET "/v1/materials/by-barcode/BCLOOK-$Run" $FieldToken` before image →
   `has_image = false`.
3. Upload an image → lookup again → `has_image = true`.

**Check / expected result**
- `has_image` toggles false → true; image bytes are only fetched from the
  private image endpoint; no `image_storage_key` appears in responses.

### MAT-07 — Android material image display and cache

**Steps**
1. Sign in to Android as `field_visitor`; open a ticket that is in progress
   (create/approve one using API as in section 7 if needed) → **Add material**.
2. Search for `MAT-$Run` (has image) and `MAT-DEMO-001` (no image).
3. Observe thumbnail beside material; open material; go back/reopen.
4. Watch backend logs while opening the same material image twice:
   `Dc logs --tail=50 backend`

**Check / expected result**
- Material with image shows thumbnail; material without image shows `—`
  placeholder.
- Repeated image load sends `If-None-Match`; backend returns **304** and the
  Android cache reuses bytes (see `GET .../image` log status).
- Replacing the image in dashboard changes ETag; Android downloads new image on
  next load.

---

## 7. Ticket, inventory movements and condition buckets (DG-MM-01)

### INV-01 — Create and approve a ticket (manual opening-stock path)

**Steps**
1. As `field_visitor`, create a ticket with an approval-required service type:
   ```powershell
   $ticket = Api POST "/v1/tickets" $FieldToken @{
       centre_id = $CentreId
       service_type_id = $StApproval
       summary = "Runbook inventory ticket $Run"
       visitor_phone = "+919876543210"
   } "$Run-ticket-create"
   ```
2. Verify status is `pending_approval`.
3. As `reporting_manager` (or `system_admin`) approve:
   ```powershell
   $ticket = Api POST "/v1/tickets/$($ticket.id)/decision" $ManagerToken @{
       decision = "approve"
       comment = "Approved for runbook test"
   } "$Run-ticket-approve"
   ```
4. Move to in progress as `field_visitor` (PATCH requires an Idempotency-Key):
   ```powershell
   $ticket = Api PATCH "/v1/tickets/$($ticket.id)/status" $FieldToken @{
       status = "in_progress"
       note = "Starting work"
   } "$Run-ticket-start"
   ```
5. Try adding a material while ticket is still `pending_approval` on a second
   ticket (before approval) → expect conflict.

**Check / expected result**
- Ticket progresses `pending_approval → approved → in_progress`; ticket
  history/audit shows events and notifications are queued.
- Adding material to a `pending_approval` ticket → `409 INVALID_TICKET_TRANSITION`.
- Dashboard ticket page shows **Approve visit / Return for correction / Reject**
  for pending tickets to `reporting_manager`/`system_admin`; after decision
  shows approval summary.

### INV-02 — Default and explicit condition on movements

**Steps** (use the in-progress `$ticket`; create a dedicated material for
clean numbers via `POST /v1/materials` with `unit_price_minor = 0` and default
location `$loc.id`)
```powershell
$cmat = Api POST "/v1/materials" $MasterToken @{
    code = "COND-$Run"
    name = "Condition Test Part $Run"
    unit = "pcs"
    default_location_id = $loc.id
} "$Run-cmat"

function Add-Move($Type, $Qty, $Condition = $null, $Direction = "increase", $Reason = "Runbook test") {
    $b = @{
        material_id = $cmat.id
        transaction_type = $Type
        quantity = $Qty
        direction = $Direction
        reason = $Reason
        location_id = $loc.id
    }
    if ($Condition) { $b.condition = $Condition }
    Api POST "/v1/tickets/$($ticket.id)/materials" $FieldToken $b ("$Run-move-" + [guid]::NewGuid().ToString("N"))
}
function Approve-Move($Id) {
    Api POST "/v1/inventory/transactions/$Id/decision" $InventoryToken @{ decision = "approve" } ("$Run-approve-$Id")
}
```
1. Add `returned` qty 10 with no condition; check response `condition = "new"`
   and status `proposed`.
2. Check availability before approval:
   `Api GET "/v1/inventory/availability?material_id=$($cmat.id)" $FieldToken`
3. Approve it; record `on_hand`, `new_quantity`, `used_collected_quantity`.
4. Add `used` qty 3 with no condition → response `condition = "used"`; check
   availability before approval (on_hand unchanged, available reduced); approve.
5. Add `used` qty 2 with explicit `condition = "new"`; approve.
6. Add `adjustment` qty 5 increase (no condition → default `new`); approve.
7. Add `adjustment` qty 1 decrease with reason `"Shrinkage"` (default →
   `used`); approve.
8. Negative checks: add with `condition = "broken"` → `422`; add
   `adjustment` decrease without reason → `422`; add `used` with
   `direction = "decrease"` → `422`.

**Check / expected result**

| Step | Action (approved) | on_hand | new_quantity | used_collected_quantity |
|---|---|---:|---:|---:|
| 1-3 | returned 10, default `new` | 10 | 10 | 0 |
| 4 | used 3, default `used` | 7 | 10 | 3 |
| 5 | used 2, explicit `new` | 5 | 8 | 3 |
| 6 | adjustment +5, default `new` | 10 | 13 | 3 |
| 7 | adjustment −1, default `used` | 9 | 13 | 4 |

- Before approving step 4, `on_hand` stays 10, `available` is 7 (`10 − proposed
  3`), and `used_collected_quantity` is still 0.
- `GET /v1/inventory/availability?material_id=...` reflects the table; view
  `?view=new_for_replacement` includes the material while `new_quantity > 0`;
  `?view=used_collected` includes it while `used_collected_quantity > 0`.
- Unknown condition → `422 VALIDATION_FAILED` field `condition`.
- Decrease adjustment without reason → `422`; non-adjustment decrease → `422`.

### INV-03 — Reject and pending movement semantics

**Steps**
1. Add another `used` qty 1; do not approve.
2. As inventory user reject:
   `Api POST "/v1/inventory/transactions/$id/decision" $InventoryToken @{ decision = "reject"; comment = "Not used" } "$Run-reject"`.
3. Check balances/availability and transaction status.

**Check / expected result**
- Status becomes `rejected`; projected balances/on-hand unchanged; rejected
  row appears in transaction list/ledger.
- Approving/rejecting the same transaction again returns `409
  INVENTORY_TXN_ALREADY_DECIDED`.

### INV-04 — Approving movement requires inventory role

**Steps**
1. Add a proposed movement as field visitor.
2. Try approving with `$FieldToken` and `$ManagerToken` → expect `403`.
3. Try approving with `$MasterToken` or `$InventoryToken` → succeeds.

**Check / expected result**
- `field_visitor` and `reporting_manager` get `403 FORBIDDEN`; inventory roles
  (`inventory_user`, `master_data_admin`, `system_admin`) succeed.

### INV-05 — Availability dashboard views

**Steps**
1. Open dashboard **Inventory → Locations** as `inventory_user`.
2. View the availability table; click **All**, **New**, **Used/collected** links
   (`/inventory/locations?view=new_for_replacement` and
   `?view=used_collected`).

**Check / expected result**
- Availability table shows columns **On hand, New, Used/collected, Held,
  Available**.
- New view lists only rows with `new_quantity > 0`; used view lists only rows
  with `used_quantity > 0`; All shows all balances.
- On hand / Available match API and DB.

### INV-06 — Ledger filters API

**Steps**
1. Call:
   ```powershell
   Api GET "/v1/inventory/transactions?transaction_type=used&limit=100" $InventoryToken
   Api GET "/v1/inventory/transactions?location_id=$($loc.id)&limit=100" $InventoryToken
   Api GET "/v1/inventory/transactions?centre_id=$CentreId&limit=100" $InventoryToken
   Api GET "/v1/inventory/transactions?date_from=2020-01-01T00:00:00Z&date_to=2030-01-01T00:00:00Z&limit=100" $InventoryToken
   ```
2. Negative:
   ```powershell
   Api GET "/v1/inventory/transactions?transaction_type=bogus" $InventoryToken
   Api GET "/v1/inventory/transactions?date_from=2030-01-01T00:00:00Z&date_to=2020-01-01T00:00:00Z" $InventoryToken
   ```

**Check / expected result**
- Each filter returns matching transactions with `condition` present.
- Unknown type → `422 VALIDATION_FAILED` field `transaction_type`.
- Inverted date range → `422` field `date_from`.

### INV-07 — Ledger filters dashboard

**Steps**
1. As `inventory_user` open **Inventory** (`/inventory`).
2. Use **Movement ledger** filter form: select movement `used`, location
   `Runbook Test Store`, centre `Sunrise Multispeciality Clinic`, date range
   covering today; click **Apply filters**.
3. Click **Older movements** if present; click **Clear**.

**Check / expected result**
- URL includes filter params; ledger table shows only matching rows; row displays
  condition (e.g. `Used condition`).
- Malformed URL values are dropped with an error banner / no crash; inverted
  dates are blocked client-side with an error.
- Paging preserves filters; Clear resets.

### INV-08 — Movement decision dashboard UI

**Steps**
1. Create a new proposed movement on a ticket.
2. As `inventory_user`, open **Inventory**, click pending movement, enter
   inventory note, click **Approve movement** or **Reject**.
3. Verify with `Psql "SELECT transaction_type, condition, quantity, status FROM inventory_transactions ORDER BY created_at DESC LIMIT 5;"`.

**Check / expected result**
- Approve updates balance/on-hand and shows `Stock is updated from this
  approved movement`.
- Reject leaves stock unchanged and shows rejection summary.
- Non-inventory user cannot see/use decision controls; server re-checks role.

### INV-09 — Opening stock for an existing material (e.g. `Guruji`)

**Steps**
1. Create a ticket as in INV-01, approve and move to `in_progress`.
2. Add material `p000000` (`Guruji`) as `adjustment`, `direction=increase`,
   `quantity=10`, `condition=new`, reason `"Opening stock"`; approve it with
   inventory user.
3. Open dashboard **Inventory → Stock on hand** (`/inventory`).

**Check / expected result**
- `Guruji` now has an `inventory_balances` row with `on_hand = 10` and is visible
  in **Stock on hand**.
- Before the approved transaction it does not appear in Stock on hand (balance
  rows only exist once ledger activity is recorded).

### INV-10 — Balance rebuild parity after tests

**Steps**
1. `Dc exec -T backend python -m app.cli rebuild-inventory-balances --check`

**Check / expected result**
- Prints `inventory balances match the ledger`; exit code 0.

---

## 8. Stock holds and default TTL (DG-MM-06)

### HOLD-01 — Create hold without expiry defaults to 30 days

**Steps** (material with available stock, e.g. `$cmat`; location `$loc.id` or
`$CentralStoreId`)
```powershell
$before = (Get-Date).ToUniversalTime()
$hold = Api POST "/v1/inventory/holds" $InventoryToken @{
    material_id = $cmat.id
    location_id = $loc.id
    quantity = 2
    source_type = "manual"
    source_id = "Runbook hold $Run"
} "$Run-hold-1"
$hold
```
1. Check `expires_at` against `$before` (about +30 days).
2. Check availability:
   `Api GET "/v1/inventory/availability?material_id=$($cmat.id)" $InventoryToken`.
3. `Psql "SELECT status, quantity, expires_at FROM inventory_holds WHERE id='$($hold.id)';"`

**Check / expected result**
- `status = active`, `expires_at` is ~30 days after creation.
- Availability `held = 2`, `available` reduced by 2, `on_hand` unchanged.
- DB row matches response.

### HOLD-02 — Dashboard holds UI create/list/release

**Steps**
1. As `inventory_user` open **Inventory → Holds** (`/inventory/holds`).
2. Search for a material, select location, quantity 1, leave **Expires at**
   blank, source type `manual`, note `Runbook UI hold`, click **Create hold**.
3. Find the hold in the **Holds** panel; enter release reason
   `Runbook release`; click **Release**.
4. Re-check availability.

**Check / expected result**
- New hold appears as active with expiry ~30 days out.
- After release status shows `released`, released timestamp/reason shown; the
  **Release** button is replaced with `No action`.
- `held` returns to 0 and `available` returns to previous value; on-hand never
  changed.

### HOLD-03 — Explicit future expiry and past expiry validation

**Steps**
1. Create hold with `expires_at` = now + 1 hour → success.
2. Create hold with `expires_at` = now − 1 hour → expect 422.
3. Create hold with quantity greater than available → expect 409
   `HOLD_EXCEEDS_AVAILABLE`.

**Check / expected result**
- Future expiry stored exactly (to timezone precision).
- Past expiry → `422 VALIDATION_FAILED` field `expires_at`.
- Over-available → `409 HOLD_EXCEEDS_AVAILABLE`.

### HOLD-04 — Role gate

**Steps**
1. `Api POST "/v1/inventory/holds" $FieldToken @{ material_id=$cmat.id; location_id=$loc.id; quantity=1 } "$Run-hold-field"` → 403.
2. As `field_visitor`, browse dashboard `/inventory/holds` → no access.

**Check / expected result**
- `403 FORBIDDEN`; dashboard redirects to no-access.

---

## 9. Notifications coverage (FR-021a)

### NTF-01 — Submission creates `submission_received`

**Steps**
1. Create a submission as `field_visitor`:
   ```powershell
   $sub2 = Api POST "/v1/submissions" $FieldToken @{
       message_id = "$Run-ntf-sub"
       sender_phone = "+919876543210"
       kind = "centre"
       ocr_text = "TEST CENTRE $Run"
   } "$Run-ntf-sub-idem"
   ```
2. Check outbox:
   ```powershell
   Psql "SELECT template_key, phone, payload, status FROM notifications_outbox WHERE payload::text LIKE '%$($sub2.id)%' ORDER BY created_at DESC;"
   ```
3. Replay the same `message_id` with a *different* `Idempotency-Key`; expect 200
   duplicate response; check outbox row count is still 1 for that submission.

**Check / expected result**
- 201 response created; one outbox row with `template_key = submission_received`,
  `phone = +919876543210`, payload has `submission_id`, `kind`, `status` only.
- Duplicate submission creates no second `submission_received` row.
- Payload contains no OCR text.

### NTF-02 — Failed verification queues `verification_failed` without leaking code

**Steps**
1. Create/approve/move a ticket to `in_progress` as in INV-01 (or use `$ticket`
   already in progress).
2. Issue a verification code as `field_visitor`:
   ```powershell
   $ver = Api POST "/v1/tickets/$($ticket.id)/verification" $FieldToken $null "$Run-verify-issue"
   $ver | Format-List
   ```
3. Submit a wrong code (`000000` unless the issued code happens to be that):
   ```powershell
   $bad = Api POST "/v1/tickets/$($ticket.id)/verify-code" $FieldToken @{ code = "000000" }
   $bad | Format-List
   ```
4. Check outbox:
   ```powershell
   Psql "SELECT template_key, phone, payload, status FROM notifications_outbox WHERE template_key='verification_failed' ORDER BY created_at DESC LIMIT 3;"
   ```

**Check / expected result**
- Issue returns code (dev config exposes it), `expires_at` ~15 min,
  `max_attempts = 5`.
- Wrong code returns `verified = false`, result `failed`, attempts remaining
  decreases.
- One new `verification_failed` outbox row for the ticket visitor; payload has
  `ticket_id`, `ticket_code`, `result`, `attempts`; the issued code string is
  **not** in the payload.
- Correct code (if tested) verifies without queuing `verification_failed`.

### NTF-03 — New templates listed in admin configuration

**Steps**
1. `Api GET "/v1/admin/config" $AdminToken` and inspect
   `notification_template_keys`.
2. As `system_admin`, open dashboard **Configuration** (`/admin/config`).

**Check / expected result**
- Both `submission_received` and `verification_failed` appear in the template
  key list (27 keys total in current seed); dashboard lists them read-only.

---

## 10. Reports and exports (FR-030 / FR-035)

### RPT-01 — Visit report and filters

**Steps**
1. As `system_admin` (or `master_data_admin`) call:
   ```powershell
   $visits = Api GET "/v1/reports/visits?limit=100" $AdminToken
   $visits.items.Count
   $dist = Api GET "/v1/reports/visits?district=Mumbai%20Suburban&limit=100" $AdminToken
   $dist.items | Format-Table ticket_code, centre_name, district, status
   $done = Api GET "/v1/reports/visits?status=completed&limit=100" $AdminToken
   $done.items | Format-Table ticket_code, status
   ```
2. In dashboard as `reporting_manager`/`master_data_admin`/`inventory_user`/`system_admin`, open **Reports** → **Visits** tab; apply From/To/District/Status filters.

**Check / expected result**
- Response has `items` and `next_cursor`.
- District `Mumbai Suburban` returns only that district's tickets (demo has 2).
- Status `completed` returns completed tickets only (demo has 1).
- Rows include `ticket_code`, `status`, `approval_state`, `centre_name`,
  `district`, `engineer_name`, `service_type`, `model_name`,
  `equipment_serial`, `created_at`, `completed_at`, `verification`.
- Invalid status/approval_state → `422 VALIDATION_FAILED`.

### RPT-02 — Material report and filters

**Steps**
1. Call:
   ```powershell
   $mrep = Api GET "/v1/reports/materials?limit=100" $AdminToken
   $mrep.items[0] | Format-List
   $used = Api GET "/v1/reports/materials?transaction_type=used&status=approved&limit=100" $AdminToken
   $used.items | Format-Table material_code, transaction_type, status, quantity
   ```
2. Dashboard **Reports → Materials** tab; filter transaction type/status.

**Check / expected result**
- Rows include transaction id, ticket code, material code/name, type, quantity,
  unit, status, centre name, engineer name, created/approved timestamps.
- Filters match only requested `transaction_type`/`status`; invalid enum values
  → `422`.

### RPT-03 — Report scoping by role

**Steps**
1. With `$FieldToken`, call `/v1/reports/visits?limit=100` → expect only
   tickets where the field visitor is `visitor_user_id`.
2. With `$ManagerToken`, call `/v1/reports/visits?limit=100` after assigning
   the field visitor to the manager's team (section 13) → sees own/team tickets.
3. With `$InventoryToken` / `$AdminToken` / `$MasterToken`, call visit and
   material reports → admin/master sees all; inventory user sees all material
   rows and own visit rows.
4. With `$WebsiteToken` call dashboard `/reports` and API report.

**Check / expected result**
- `field_visitor` sees only own tickets (dashboard `/reports` itself is not in
  their nav and returns no-access).
- `reporting_manager` sees own + assigned-manager + team-member tickets.
- `master_data_admin`/`system_admin` see all; `inventory_user` sees all material
  rows.
- `website_admin` API visit report returns own scope (likely empty), dashboard
  `/reports` forbidden.

### RPT-04 — Cursor pagination

**Steps**
1. `Api GET "/v1/reports/visits?limit=1" $AdminToken` → inspect `next_cursor`.
2. Call with `cursor=<next_cursor>&limit=1`; verify different ticket row and
   no duplicates.

**Check / expected result**
- First page has 1 row + `next_cursor`; second page returns the next row and
  preserves ordering (newest first).

### RPT-05 — CSV and JSON exports (API + dashboard)

**Steps**
1. API CSV:
   ```powershell
   curl.exe -s -D - "$Base/v1/exports/visits?format=csv" -H "Authorization: Bearer $AdminToken" | Select-Object -First 30
   ```
2. API JSON:
   ```powershell
   Api GET "/v1/exports/visits?format=json" $AdminToken | Format-List
   Api GET "/v1/exports/materials?format=json" $AdminToken | Format-List
   ```
3. Dashboard as `system_admin`: open `/reports`, click **Download CSV** and
   **JSON preview** for both tabs.
4. As `field_visitor` open dashboard `/reports` or fetch
   `/api/exports/visits?format=csv` directly.

**Check / expected result**
- CSV response `Content-Type: text/csv`, `Content-Disposition:
  attachment; filename="visits-all-all.csv"` (or date-specific), header row has
  the report columns, values match report rows.
- JSON preview has `items`, `row_count`, `row_cap = 10000`.
- Dashboard export links proxy through `/api/exports/{visits|materials}` with
  filtered query; response `Cache-Control: private, no-store`.
- `field_visitor` dashboard export → `403 Forbidden`; unauthenticated →
  `401/redirect`.

### RPT-06 — Report audit entries

**Steps**
```powershell
Psql "SELECT action, entity, after FROM audit_log WHERE action IN ('report.viewed','report.exported') ORDER BY created_at DESC LIMIT 10;"
```

**Check / expected result**
- Each report view adds `report.viewed` with report name/filters/row_count.
- Each export adds `report.exported` with report name/filters/row_count/row_cap.

---

## 11. Admin — service types (FR-036a)

### ADM-ST-01 — Create, normalize and update service type

**Steps**
1. As `master_data_admin` create:
   ```powershell
   $st = Api POST "/v1/service-types" $MasterToken @{
       code = "  Field-Test  "
       label = "  Field test visit "
       requires_approval = $true
       checklist = @("Check power", "Check power", " Check network ")
   }
   $st | Format-List
   ```
2. Patch label/requires_approval/checklist/active:
   ```powershell
   $st2 = Api PATCH "/v1/service-types/$($st.id)" $MasterToken @{
       label = "Field test revised"
       requires_approval = $false
       checklist = @("New checklist item")
   }
   ```
3. Dashboard as `master_data_admin`: **Admin → Service types** (`/admin/service-types`);
   verify new form and edit card for the item.

**Check / expected result**
- Created code normalized to `field_test`, label trimmed, checklist trimmed and
  deduplicated to `["Check power","Check network"]`.
- PATCH updates fields and records `service_type.updated` audit.
- Dashboard lists the new service type and allows edit/deactivate.

### ADM-ST-02 — Duplicate/invalid code and role gate

**Steps**
1. Create with code `FIELD_TEST` → expect conflict.
2. Create with code `!!` → expect validation error.
3. Create/patch as `$FieldToken` → expect forbidden.
4. Deactivate `$st.id` via PATCH `{ "active": false }`; then GET:
   ```powershell
   Api GET "/v1/service-types" $AdminToken
   Api GET "/v1/service-types?include_inactive=true" $AdminToken
   ```
5. PATCH unknown id → 404.

**Check / expected result**
- Duplicate → `409 SERVICE_TYPE_ALREADY_EXISTS`; invalid → `422
  VALIDATION_FAILED` field `code`; field visitor → `403 FORBIDDEN`.
- Default GET hides inactive; `include_inactive=true` includes it with
  `active=false`.
- Unknown id → `404 NOT_FOUND`.

---

## 12. Admin — model update and publication (FR-036b)

### ADM-MOD-01 — Edit allow-listed model fields

**Steps**
1. As `master_data_admin` create a model (or use `$model` from section 4):
   ```powershell
   $m2 = Api POST "/v1/models" $MasterToken @{
       product_code = "MDL-ADMIN-$Run"
       name = "Admin Model $Run"
       brand = "Anita"
       family = "Imaging"
       public_description = "Initial"
       website_published = $false
   }
   $m3 = Api PATCH "/v1/models/$($m2.id)" $MasterToken @{
       name = "Admin Model Updated"
       brand = "Anita Medical"
       family = "Radiology"
       public_description = "Published description"
       website_published = $true
       active = $true
   }
   ```
2. Dashboard as `master_data_admin` open **Admin → Models**
   (`/admin/models`); edit name/brand/family/description/status/published and
   submit.

**Check / expected result**
- PATCH response reflects updated fields; `model.updated` audit recorded with
  before/after.
- Dashboard shows `Product code` read-only/disabled and updates text after save.

### ADM-MOD-02 — Immutable fields and role gate

**Steps**
1. `Api PATCH "/v1/models/$($m2.id)" $MasterToken @{ product_code = "CHANGED" }` → 422.
2. `Api PATCH "/v1/models/$($m2.id)" $FieldToken @{ name = "Hacked" }` → 403.
3. `Api PATCH "/v1/models/<random-uuid>" $MasterToken @{ name = "Missing" }` → 404.

**Check / expected result**
- Product code change → `422 VALIDATION_FAILED` (extra field forbidden).
- Field visitor → `403 FORBIDDEN`; unknown id → `404 NOT_FOUND`.

---

## 13. Admin — users, roles and teams (FR-036c)

### ADM-IAM-01 — List users and create a staff account

**Steps**
1. As `system_admin` list users:
   ```powershell
   $users = Api GET "/v1/users?limit=200" $AdminToken
   $users.Count
   ```
2. Create a new active user with a dynamic unique phone:
   ```powershell
   $newPhone = "+9198" + (Get-Random -Minimum 10000000 -Maximum 99999999)
   $newUser = Api POST "/v1/users" $AdminToken @{
       phone = $newPhone
       name = "Runbook Test User $Run"
       email = "runbook-$Run@example.com"
       employee_code = "EMP-$Run"
       status = "active"
       roles = @("inventory_user")
   } "$Run-user-create"
   ```
3. Replay create with same idempotency key/body or list `GET /v1/users?q=Runbook` to verify presence.
4. Dashboard as `system_admin`: **Admin → Users** (`/admin/users`), create user via form.

**Check / expected result**
- List includes the 6 seeded accounts and the new user with roles/team fields.
- Created user has `status=active`, role `inventory_user`, no team; idempotent
  create returns same user.
- Unknown role → `422 VALIDATION_FAILED` field `roles`; duplicate phone/email/
  employee_code → `409` conflict.
- Audit `user.created`.
- Known limitation: admin-created user has no password until set separately
  (e.g. CLI `create-user --password`), so password login is not expected yet.

### ADM-IAM-02 — Update user, self-protection and suspension

**Steps**
1. PATCH new user roles/team/status:
   ```powershell
   $updated = Api PATCH "/v1/users/$($newUser.id)" $AdminToken @{
       name = "Runbook Test User Updated"
       roles = @("inventory_user", "field_visitor")
       status = "suspended"
   }
   ```
2. Attempt self role/status change using the admin's own id:
   ```powershell
   $adminId = ($users | Where-Object phone -eq "+919812345678").id
   Api PATCH "/v1/users/$adminId" $AdminToken @{ roles = @("field_visitor") }
   ```
   (expect forbidden).
3. For the suspension test, use `$FieldToken`'s user: find field user id in
   `$users` (phone `+919876543210`), PATCH status `suspended`, then call
   `Api GET "/v1/auth/me" $FieldToken`; then PATCH status back to `active` and
   log in again to refresh `$FieldToken`.
4. `Psql "SELECT action, before, after FROM audit_log WHERE entity='user' ORDER BY created_at DESC LIMIT 5;"`

**Check / expected result**
- Updates persist and `user.updated` audit records before/after.
- Admin self role/status change → `403`.
- Suspended user's existing token is rejected immediately; re-activated login
  works.

### ADM-IAM-03 — Teams create/update and manager validation

**Steps**
1. Find reporting manager id:
   ```powershell
   $managerId = (($users | Where-Object phone -eq "+919700000001").id)
   $team = Api POST "/v1/teams" $AdminToken @{
       name = "Runbook Team $Run"
       manager_user_id = $managerId
   } "$Run-team-create"
   ```
2. PATCH team name/manager:
   ```powershell
   $team2 = Api PATCH "/v1/teams/$($team.id)" $AdminToken @{
       name = "Runbook Team Updated $Run"
   }
   ```
3. Create team with random manager UUID → expect 422.
4. Dashboard `system_admin` **Admin → Teams** (`/admin/teams`): verify team
   card with manager/member count and create/update form.
5. Field visitor calls `Api GET "/v1/teams" $FieldToken` → 403.

**Check / expected result**
- Team created/updated with manager name; member_count starts 0; audit
  `team.created` / `team.updated`.
- Unknown/non-active manager id → `422 VALIDATION_FAILED` field
  `manager_user_id`.
- Dashboard shows team and allows manager selection; field visitor forbidden.

### ADM-IAM-04 — Assign user to team and verify manager scope

**Steps**
1. PATCH field visitor user with `team_id = $team.id`:
   ```powershell
   $fieldUserId = ($users | Where-Object phone -eq "+919876543210").id
   $null = Api PATCH "/v1/users/$fieldUserId" $AdminToken @{ team_id = $team.id }
   ```
2. Verify team member_count = 1 via `Api GET "/v1/teams" $AdminToken`.
3. Create a new ticket as field visitor (section INV-01, unapproved or approved)
   and check as reporting manager:
   `Api GET "/v1/reports/visits?limit=100" $ManagerToken`.
4. Clear team assignment later if desired:
   `Api PATCH "/v1/users/$fieldUserId" $AdminToken @{ team_id = $null }`.

**Check / expected result**
- Team `member_count` increments; user `team` shows the team.
- New ticket created by the field visitor gets `manager_user_id` = reporting
  manager (team manager), and the manager can view/approve it and see it in
  reports/team scope.
- Team-manager permissions apply per existing ticket decision rules.

### ADM-IAM-05 — User list filters

**Steps**
1. `Api GET "/v1/users?q=Runbook&limit=50" $AdminToken`
2. `Api GET "/v1/users?limit=2" $AdminToken`

**Check / expected result**
- Search matches name/phone/employee_code; limit respected (≤ 200 max).

---

## 14. Admin — configuration surface (FR-036d)

### ADM-CFG-01 — Read-only environment configuration

**Steps**
1. As `system_admin` call:
   ```powershell
   $cfg = Api GET "/v1/admin/config" $AdminToken
   $cfg | Format-List
   ```
2. Open dashboard **Configuration** (`/admin/config`).
3. Check API as `$MasterToken` and `$ManagerToken` → expect `403`.

**Check / expected result**
- Response has `mandatory_centre_fields` (default 5: `centre_name`, `phones`,
  `address.line1`, `address.pin`, `address.district`),
  `notification_template_keys` (27 keys including `submission_received` and
  `verification_failed`), `runtime_editable = false`, `source = "environment"`.
- Dashboard shows the read-only banner and both lists; there is no edit form.
- Non-system-admin users get `403 FORBIDDEN` / no-access page.

---

## 15. Android field app manual checks

> Install the debug APK at
> `android\app\build\outputs\apk\debug\app-debug.apk`
> (`adb install -r ...`). Emulator server URL: `http://10.0.2.2:18010`; for a
> physical device run `adb reverse tcp:18010 tcp:18010` and use
> `http://127.0.0.1:18010`.

### AND-01 — Login and ticket creation

**Steps**
1. Open app → Settings/server URL if needed → sign in as `+919876543210` /
   `FieldDevPassw0rd!`.
2. From Home tap **Start a service ticket** → choose
   `Sunrise Multispeciality Clinic` → choose equipment (or **Add equipment**).
3. Tap **Start service ticket** / **New service ticket**; choose a service
   purpose; enter summary; tap **Create service ticket**.
4. Check **My tickets** list and open the created ticket.

**Check / expected result**
- Login succeeds; ticket appears in My tickets with status
  `pending_approval` (approval-required purpose) or `approved`
  (`business_development`).
- API `GET /v1/tickets` shows the ticket with the correct centre/equipment/
  service type and `visitor_user_id`.

### AND-02 — Centre code on duplicate matches

**Steps**
1. In centre capture/review flow trigger duplicate matching (e.g. capture a
   centre signboard or use review search).
2. Confirm a match candidate with a known centre code appears.

**Check / expected result**
- Match row shows `Code: CTR-DEMO-001` (or candidate's code) and reasons
  include `exact centre code` when the code matches.

### AND-03 — Nameplate capture and equipment save

**Steps**
1. On a centre screen tap **Add equipment** → capture nameplate → confirm
   extracted fields → save.
2. Check API equipment response / dashboard ticket detail.

**Check / expected result**
- Equipment saved with `nameplate_attachment_id` pointing to uploaded
  `serial_photo`; dashboard ticket page shows **Nameplate** thumbnail.
- Free-text model equipment shows pending review state after save (if shown in
  app; verify via API `model_review_state = pending`).

### AND-04 — Add material movement with condition chips

**Steps**
1. Open a ticket in `approved` or `in_progress` status → **Add material**.
2. Search `COND-$Run`; tap **Use this part** / select result.
3. Enter quantity 1; choose movement type `used` → observe condition chip
   defaults to **Used/collected**; switch movement type to `returned` →
   defaults to **New**; choose adjustment → increase defaults **New**,
   decrease defaults **Used/collected**; override a chip manually.
4. Attach a material slip (optional) and tap **Add material**.
5. Approve the proposed transaction in dashboard as `inventory_user`.

**Check / expected result**
- Movement created as `proposed` with chosen `condition`; Android message says
  an inventory user must approve before stock changes.
- Dashboard **Inventory** pending list shows it; approving updates balances and
  condition buckets (verify API/DB).

### AND-05 — Material image display, placeholder and cache/304

**Steps**
1. Search/select material with image (`MAT-$Run`) and material without image
   (`MAT-DEMO-001`).
2. Watch thumbnail while searching; reopen material after leaving.
3. Check backend logs `Dc logs --tail=50 backend` for image GETs.

**Check / expected result**
- Image material shows thumbnail; no-image material shows `—` placeholder.
- First image fetch is `200`; repeat load sends `If-None-Match` and receives
  `304`, reusing cache; a replaced image gets a new ETag and downloads `200`.

### AND-06 — Model review visibility (if displayed in app)

**Steps**
1. Create free-text equipment from app/API.
2. Open the equipment/ticket view in app; if state is shown, verify `pending`.
3. Review it in dashboard **Model review**; reopen app view.

**Check / expected result**
- Pending state is visible or API reflects `pending`; after dashboard review,
  state changes to `approved`/`rejected`.

---

## 16. Negative, security and edge checks

| ID | Check | Steps | Expected |
|---|---|---|---|
| SEC-01 | Unauthenticated API | Request any protected endpoint without `Authorization` / `X-Service-Key` | `401 UNAUTHORIZED` |
| SEC-02 | Service key wrong | Send `X-Service-Key: wrong` | `401 UNAUTHORIZED` |
| SEC-03 | Idempotency missing | `POST /v1/tickets` or `/v1/materials` without `Idempotency-Key` | `400 IDEMPOTENCY_KEY_REQUIRED` |
| SEC-04 | Role escalation | field_visitor attempts `/v1/service-types`, `/v1/models` PATCH, `/v1/users`, `/v1/teams`, `/v1/admin/config`, image PUT/DELETE | `403 FORBIDDEN` |
| SEC-05 | IDOR submissions | User A uploads attachment; capture attachment id; user B can't read `/v1/submissions/{id}` / `/v1/attachments/{id}` | `403 FORBIDDEN` |
| SEC-06 | Image content spoof | Upload non-image bytes with `image/png` MIME | `422 MATERIAL_IMAGE_INVALID` |
| SEC-07 | Oversized upload | Upload > 5 MB image | `413 MATERIAL_IMAGE_TOO_LARGE` |
| SEC-08 | Negative stock guard | Approve outgoing movement greater than on-hand without `allow_negative` | Conflict/validation error; with inventory override and reason if role allows |
| SEC-09 | Verification code leak | After NTF-02 inspect outbox payload | Issued code absent from payload |
| SEC-10 | Report audit | View/export reports then query `audit_log` | `report.viewed` / `report.exported` rows exist |

---

## 17. Cleanup, reset and troubleshooting

### 17.1 Cleanup of test records

- Soft-deactivate test materials via `PATCH /v1/materials/{id}` `{ "active":
  false }`; deactivate test service types via PATCH `{ "active": false }`.
- Remove temporary local files in `tmp-manual-test/` (do not commit).
- To restore a clean environment, reset the local volumes (**destructive**:
  deletes local DB and attachments):
  ```powershell
  Dc down -v
  powershell -ExecutionPolicy Bypass -File .\dev_setup_seed.ps1 -Yes -SkipAndroid
  ```
- `dev_setup_seed.ps1 -ResetDemo` recreates only the demo rows.

### 17.2 Useful diagnostics

```powershell
Dc ps
Dc logs --tail=100 backend
Dc exec -T backend alembic current
Dc exec -T backend python -m app.cli rebuild-inventory-balances --check
Psql "SELECT version_num FROM alembic_version;"
Psql "SELECT m.code, b.on_hand, b.new_quantity, b.used_quantity, b.proposed_signed FROM inventory_balances b JOIN materials m ON m.id=b.material_id ORDER BY m.code;"
Psql "SELECT template_key, phone, status, created_at FROM notifications_outbox ORDER BY created_at DESC LIMIT 10;"
```

Common issues:
- Backend unhealthy after rebuild on an old volume: the DB schema was behind
  code. The fixed `init-db` upgrades existing schemas; alternatively run
  `Dc exec -T backend alembic upgrade head`.
- Migration 0025 failure: duplicate `materials.part_number` values exist;
  resolve them (see `docs/sdlc/44-mm-migration-runbook.md`) and rerun.
- `422` / `409` responses: inspect `code`, `fields` / `allowed_actions` in JSON
  body; ensure unique `Idempotency-Key`, valid role and required fields.
- `/ready` returning 503 is expected when Ollama is not running; `/health` is
  the stack health signal.

---

## 18. Final sign-off checklist

Copy this table into your test evidence log and mark each test:

| Area | IDs | Result (Pass/Fail) | Evidence / Notes |
|---|---|---|---|
| Environment & migrations | ENV-01 … ENV-05 | ☐ | |
| Auth & roles | AUTH-01 … AUTH-04 | ☐ | |
| Centre code matching | MATCH-01 … MATCH-03 | ☐ | |
| Nameplate link | EQ-01 … EQ-04 | ☐ | |
| Model review | MODEL-01 … MODEL-04 | ☐ | |
| Material master & images | MAT-01 … MAT-07 | ☐ | |
| Ticket/inventory condition | INV-01 … INV-10 | ☐ | |
| Holds & TTL | HOLD-01 … HOLD-04 | ☐ | |
| Notifications | NTF-01 … NTF-03 | ☐ | |
| Reports & exports | RPT-01 … RPT-06 | ☐ | |
| Service type admin | ADM-ST-01 … ADM-ST-02 | ☐ | |
| Model admin | ADM-MOD-01 … ADM-MOD-02 | ☐ | |
| Users/teams admin | ADM-IAM-01 … ADM-IAM-05 | ☐ | |
| Admin configuration | ADM-CFG-01 | ☐ | |
| Android | AND-01 … AND-06 | ☐ | |
| Security/negative | SEC-01 … SEC-10 | ☐ | |

**Tester:** __________________  **Date:** ____________  **Branch/commit:** `feat/windows-db-bootstrap` / `9a36027` + working tree
