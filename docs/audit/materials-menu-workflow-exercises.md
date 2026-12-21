# Materials Menu — Interactive Real-Time Workflow Exercises

**Purpose:** hands-on, real-stack exercises for the dashboard **Materials** menu (`/admin/materials`) and its linked inventory/material workflows. Each exercise is a live checkpoint: perform the action, capture what actually happens, compare against the as-built expectation (live code at `HEAD e7bd264`) and the PO-rectified target (addendum `MP-01`–`MP-14`, `WF-04`/`WF-08`/`WF-09`). No application code is changed by these exercises.

**References:** `docs/audit/dashboard-functional-audit.md` (`AUD-04`, `AUD-07`, `AUD-08`, `AUD-09`, `AUD-10`, `AUD-16`), `docs/build-brds/delta/01_Dashboard_PO_Rectification_Addendum_v1.0.md` (`MP-06`, `MP-08`, `WF-04`, `WF-08`, `WF-09`), `.claude/skills/inventory-materials/SKILL.md`.

---

## 0. Start here — environment & ground truth

### 0.1 Stack status check (run first)
```bash
cd /Users/aiwork/codebase/fieldvisit-ocr
curl -s http://127.0.0.1:18010/health
curl -s -o /dev/null -w 'dashboard:%{http_code}\n' http://127.0.0.1:3000/login
docker ps --format '{{.Names}}\t{{.CreatedAt}}\t{{.Status}}' | grep anita
```
**Important live finding (2026-12-19):** the running local containers (`anita-dev-backend-1`, `anita-dev-dashboard-1`) were built **2026-11-28** and expose only **46 OpenAPI paths** (live `/v1/materials` returns old shape without `unit_price_minor`; `/v1/stock-locations` 404). The repository `HEAD e7bd264` has **97 paths** and the newer materials/locations/holds/override code. **Rebuild before treating live UI/API results as evidence for this audit:**

```bash
cd deploy/local
cp -n .env.example .env        # local-only dev credentials
docker compose --env-file .env -f docker-compose.dev.yml up -d --build
docker compose --env-file .env -f docker-compose.dev.yml exec backend python -m app.cli seed-demo --reset
./smoke.sh
```
Dashboard: `http://127.0.0.1:3000` · Backend: `http://127.0.0.1:18010` · Admin login from `.env`: `+919812345678` / `LocalDevPassw0rd!` (local dev only).

### 0.2 Create exercise role users
Run inside the backend container (or from `backend/` with the app env):
```bash
cd deploy/local
docker compose --env-file .env -f docker-compose.dev.yml exec backend \
  python -m app.cli create-user --phone +915000000001 --name "Ex Master Data" --role master_data_admin --password 'ExercisePass1!'
docker compose --env-file .env -f docker-compose.dev.yml exec backend \
  python -m app.cli create-user --phone +915000000002 --name "Ex Inventory User" --role inventory_user --password 'ExercisePass1!'
docker compose --env-file .env -f docker-compose.dev.yml exec backend \
  python -m app.cli create-user --phone +915000000003 --name "Ex Reporting Mgr" --role reporting_manager --password 'ExercisePass1!'
docker compose --env-file .env -f docker-compose.dev.yml exec backend \
  python -m app.cli create-user --phone +915000000004 --name "Ex Field Visitor" --role field_visitor --password 'ExercisePass1!'
```
For API checks get a token:
```bash
TOKEN=$(curl -fsS -X POST http://127.0.0.1:18010/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"phone":"+919812345678","password":"LocalDevPassw0rd!"}' \
  | python3 -c 'import json,sys; print(json.load(sys.stdin)["access_token"])')
```
Score each exercise: **PASS (as-built matches expected)** · **PASS (rectified)** · **FAIL / GAP (record evidence)** · **BLOCKED**.

---

## Exercise set A — Menu visibility & role gates (Materials entry point)

### M-01 — Which roles see the Materials menu link?
- **Actor:** each of the six roles (`system_admin`, `master_data_admin`, `inventory_user`, `reporting_manager`, `website_admin`, `field_visitor`).
- **Steps:** log in each role; inspect left nav (`NavLinks`); record whether "Materials" appears; then open `/admin/materials` directly.
- **As-built expectation:** Materials link renders only for `master_data_admin` and `system_admin` (`NavLinks.tsx` master links). Direct `/admin/materials`: master_data_admin/system_admin render list (h1 "Materials"); other roles redirect `/no-access` (note: base links Tickets/Commercial/Inventory/Approvals/Centres still render for all roles — see M-02).
- **Rectified target (WF-03/04):** no dead base links; `inventory_user` either sees Materials (if DEC-03=A, recommended) or does not see inventory-related dead ends; nav and page gate match.
- **Checkpoint:** capture screenshot/URL per role. Record PASS/GAP: `AUD-04`, `AUD-03`, `DB-02`, `DB-15`.

### M-02 — `inventory_user` vs Materials master (role mismatch lab)
- **Actor:** `inventory_user`.
- **Steps:** (1) open `/admin/materials` — observe `/no-access`; (2) with `inventory_user` token call `POST /v1/materials` with a valid body (below) — observe whether backend accepts; (3) try dashboard create form.
  ```bash
  curl -s -o /tmp/iu_mat.json -w 'status:%{http_code}\n' -X POST http://127.0.0.1:18010/v1/materials \
    -H "Authorization: Bearer $IU_TOKEN" -H 'Content-Type: application/json' \
    -H "Idempotency-Key: $(uuidgen 2>/dev/null || python3 -c 'import uuid;print(uuid.uuid4())')" \
    -d '{"code":"MAT-EX-ROLE1","name":"Exercise role material","unit":"pcs","unit_price_minor":12345,"gst_rate_bp":1800}'
  ```
- **As-built expectation:** backend allows `inventory_user` (`require_inventory_or_service`) but dashboard page/actions deny (`MASTER_DATA_ROLES`) — the mismatch. If backend returns 201, deactivate the created row afterwards via admin token `PATCH {"active": false}`.
- **Rectified target:** DEC-03 resolves; recommended allow `INVENTORY_ROLES` on materials master (matches backend + DB-15); or explicitly restrict backend if business chooses otherwise.
- **Checkpoint:** `AUD-04`, `AUD-09`, `MP-06`, `WF-04`.

### M-03 — `master_data_admin` can create/edit; cannot be in `system_admin`-only pages
- **Actor:** `master_data_admin`.
- **Steps:** open `/admin/materials`, open `/admin/users` direct, open `/inventory`.
- **As-built expectation:** Materials allowed; `/admin/users` → `/no-access`; `/inventory` allowed because `master_data_admin` ∈ `INVENTORY_ROLES`.
- **Rectified target:** consistent role matrix; no misleading menu links.
- **Checkpoint:** `AUD-04`.

---

## Exercise set B — Material master create/update lifecycle

### M-04 — Create material with full fields (price excluded as-built)
- **Actor:** `master_data_admin` or `system_admin` (dashboard); `inventory_user` via API only if M-02 shows backend allows.
- **Steps (dashboard `/admin/materials`):** fill form fields: Code `MAT-EX-001`, Name `Exercise X-ray fuse`, Unit `pcs`, Category `Spares`, Part number `PN-EX-001`, Barcode `8900000000017`, HSN/SAC `90221400`, GST rate (bp) `1800`, Minimum level `5`, Default stock location (active location from list), Description, Serialised unchecked/checked, optional JPEG/PNG/WebP image ≤5 MB. Submit; verify success banner `?created=1` and new row visible (include inactive filter/search `q=MAT-EX-001`).
- **API equivalent:**
  ```bash
  KEY=$(python3 -c 'import uuid;print(uuid.uuid4())')
  curl -s -X POST http://127.0.0.1:18010/v1/materials \
    -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' -H "Idempotency-Key: $KEY" \
    -d '{"code":"MAT-EX-001","name":"Exercise X-ray fuse","unit":"pcs","category":"Spares","part_number":"PN-EX-001","barcode":"8900000000017","hsn_sac":"90221400","gst_rate_bp":1800,"minimum_level":5,"description":"Exercise item"}' | python3 -m json.tool
  ```
- **As-built expectation:** create works; `unit_price_minor` defaults to 0 and is returned by API but **no sale-price input exists in the dashboard form** (`admin/materials/page.tsx` fields; actions `readFields` omit it). Image failure after successful create surfaces `?created=1&error=...Material created, but the image failed...` (honest partial-failure banner).
- **Rectified target:** sale price (`unit_price_minor`, rupees↔paise conversion) editable and visible to authorised roles; check `WF-08`.
- **Checkpoint:** `AUD-09`, `MP-06`, `DB-15`, `FR-051/052`.

### M-05 — Validation & duplicate code behaviour
- **Steps:** submit create with blank name/unit/code; negative or non-integer GST; blank/invalid minimum level; duplicate code `MAT-DEMO-001`; then API attempt to send `code` in `PATCH` (`{"code":"X"}`) and `unit_price_minor: null`.
- **As-built expectation:** dashboard validates required name/unit/code, GST integer 0–10000, minimum ≥0; backend returns error (verify duplicate response code/message); `PATCH` with `code` or null for non-nullable allowed fields → 422; sending both `default_location_id` and `default_stock_location` → 422.
- **Rectified target:** duplicate code yields clear 409/validation message; dashboard surfaces backend error without false success.
- **Checkpoint:** error contract (defect #1 fixed — confirm), `MP-07` spirit (no silent failure).

### M-06 — Update material incl. price via API (dashboard gap)
- **Steps:** via API `PATCH /v1/materials/{id}` with `Idempotency-Key`:
  ```bash
  ID=<material id>
  curl -s -X PATCH "http://127.0.0.1:18010/v1/materials/$ID" \
    -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
    -H "Idempotency-Key: $(python3 -c 'import uuid;print(uuid.uuid4())')" \
    -d '{"unit_price_minor":15000,"gst_rate_bp":1200,"minimum_level":10,"barcode":"8900000000017"}' | python3 -m json.tool
  ```
  Then reopen dashboard edit form: confirm no price field is shown/editable and saving from dashboard omits price (price preserved or cleared? observe — `readFields` does not include `unit_price_minor`, so it is not sent; confirm).
- **As-built expectation:** API persists price; dashboard cannot change/display `unit_price_minor`; dashboard edit payload omits price.
- **Rectified target:** `WF-08` — price field on form; update round-trip preserves/changes price; audit distinguishes price change.
- **Checkpoint:** `AUD-09`.

### M-07 — Deactivate / reactivate material
- **Steps:** click toggle on `MAT-EX-001`; verify banner; verify `GET /v1/materials?include_inactive=true` and `q=MAT-EX-001` shows `active:false`; verify inactive item excluded from default active lists/holds selects; toggle back.
- **As-built expectation:** `PATCH /v1/materials/{id}` `{active: toggle}` with `Idempotency-Key`; success `?updated=1`; active filter respected.
- **Rectified target:** unchanged; ensure role matrix message correct.
- **Checkpoint:** `DB-15`.

### M-08 — Image upload, replace and delete
- **Steps:** create/select material; upload small PNG/JPEG/WebP via edit form; observe image via UI and via `/api/materials/{id}/image` proxy (session cookie); try invalid file type and >5 MB; delete image.
- **As-built expectation:** `uploadImage` calls `PUT /v1/materials/{id}/image` via `apiPutForm` **without `Idempotency-Key`** (backend route does not require it); delete via `DELETE /v1/materials/{id}/image` no key; proxy `/api/materials/[id]/image` checks `getSession()` only, forwards phone, sets private/no-store/nosniff/ETag; delete when none returns friendly error on 404.
- **Rectified target:** consistent file authorisation/scope (`WF-02` applies record scope; material image is master data so role scope check is enough, verify cache headers).
- **Checkpoint:** `AUD-02` (adjacent proxy check), image validation.

### M-09 — Search & pagination in Materials admin
- **Steps:** search `q=MAT-EX`; observe list refresh; count items; check whether >200 materials exist/pagination controls.
- **As-built expectation:** dashboard forwards `q` search and `limit=200&include_inactive=true`; backend limits 200; no cursor UI (`MaterialList` has no next_cursor).
- **Rectified target:** cursor/load-more if >200 materials needed; state honest total.
- **Checkpoint:** `DB-15` completeness.

---

## Exercise set C — Materials in inventory workflows (ledger, holds, availability)

### M-10 — Material movement decision (approve/reject comment policy)
- **Actor:** `inventory_user` / `master_data_admin` / `system_admin` on `/inventory/[id]`.
- **Setup:** create a proposed material transaction for `MAT-EX-001` via API `POST /v1/inventory/transactions` (or existing proposed demo txn from seed-demo); inspect in `/inventory` proposed list and open detail.
- **Steps:** approve with blank comment; reject with blank comment; return observation whether action requires comment.
- **As-built expectation:** `MaterialDecisionForm` sends `{decision, comment, reviewer_phone}` with `Idempotency-Key`; **no comment required for approve or reject** in action or backend (`material decision` schema comment optional); backend error `INVENTORY_TXN_ALREADY_DECIDED` mapped; success redirect `/inventory?decided=<decision>`; approve applies balance/condition bucket atomically.
- **Rectified target (WF-07):** reject requires non-blank reason server-side; approve comment optional; audit stores reason.
- **Checkpoint:** `AUD-07`, `DB-14`, `MP-07`.

### M-11 — Negative projected stock & override lab
- **Steps:** prepare a movement that would take the material/location on-hand below zero (e.g. approve a `used`/negative adjustment exceeding balance, or issue more than available — follow `INVENTORY_TXN_CREATE` schema/enums). Attempt approval from dashboard.
- **As-built expectation:** blocked `NEGATIVE_STOCK_BLOCKED`; **no override fields in `MaterialDecisionForm`**, so dashboard cannot pass `allow_negative`/`override_reason`; as a non-override role the API must also block.
- **API override test (verify role gate):**
  ```bash
  curl -s -X POST "http://127.0.0.1:18010/v1/inventory/transactions/$TXN" \
    -H "Authorization: Bearer $INV_TOKEN" -H 'Content-Type: application/json' \
    -H "Idempotency-Key: $(python3 -c 'import uuid;print(uuid.uuid4())')" \
    -d '{"decision":"approve","comment":"override drill","allow_negative":true,"override_reason":"Stock count correction approved"}' | python3 -m json.tool
  ```
- **Rectified target (WF-08):** dashboard exposes override checkbox + required reason for override-authorised roles (`inventory_user`, `system_admin`), audited; non-authorised denied. If override used, reconcile balance afterwards via compensating movement for clean demo data.
- **Checkpoint:** `AUD-08`, `MP-08`, `DB-14`, defect #3 fixed regression.

### M-12 — Stock locations + availability from the Materials menu flow
- **Steps:** open `/inventory/locations` (linked from inventory; Materials edit uses active locations dropdown); create a location (`stores`/`van`/`engineer`; `user_id`/`warehouse_location_id` raw UUID inputs); toggle inactive; use availability view filters (`view=new_for_replacement|used_collected`); try selecting inactive location on material edit (should be prevented/backend `LOCATION_INACTIVE` rule; dashboard omits unchanged original location).
- **As-built expectation:** `GET /v1/stock-locations?include_inactive=true` + `GET /v1/inventory/availability?limit=200`; create/toggle send `Idempotency-Key`; availability cap 200 no cursor; raw UUID typing.
- **Rectified target (WF-09):** pickers for user/warehouse; pagination/overview and min-level/value visibility.
- **Checkpoint:** `AUD-10`, `DB-16`.

### M-13 — Holds against material & location
- **Steps:** open `/inventory/holds`; create hold on `MAT-EX-001` + active location with quantity >0 and future expiry; try quantity ≤0, past expiry, missing source type (action rejects); verify material list excludes inactive; release hold with optional reason.
- **As-built expectation:** create/release send `Idempotency-Key`; available reduces but on-hand unchanged; validation client/action-side plus backend.
- **Rectified target:** unchanged core; ensure material picker handles >200 materials via search (existing search endpoint).
- **Checkpoint:** `DB-16`, inventory holds contract.

### M-14 — Materials API/BFF scoping under dashboard identity
- **Steps:** login as `reporting_manager` (not in `INVENTORY_ROLES`) and as `inventory_user`; call `GET /v1/materials`, `GET /v1/inventory/transactions`, `GET /v1/inventory/balances` both with user JWT and through dashboard (BFF); compare row sets and price visibility.
- **As-built expectation:** dashboard pages for RM redirect `/no-access` on `/inventory`; backend service context (BFF/workload) can return unscoped data to handlers that skip actor resolution (see `AUD-01`); `unit_price_minor` visibility varies by role helper in `inventory.py` — record which roles see price.
- **Rectified target (WF-01/02):** reads resolve actor and scope; price visible only to authorised roles; no BFF widening.
- **Checkpoint:** `AUD-01`, `AUD-02`, `MP-01/02`, price-visibility policy decision.

---

## Pass/Fail evidence sheet

| ID | Exercise | Actor/Role | As-built observed | Rectified expected? | Verdict | Evidence (URL/curl/screenshot) | Findings mapped |
|---|---|---|---|---|---|---|---|
| M-01 | Menu visibility | all 6 roles | | | | | AUD-03/04 |
| M-02 | inventory_user role split | inventory_user | | | | | AUD-04/09 |
| M-03 | MDA gates | master_data_admin | | | | | AUD-04 |
| M-04 | Create material | MDA/admin | | | | | AUD-09 |
| M-05 | Validation/duplicates | MDA | | | | | error contract |
| M-06 | Price update | MDA | | | | | AUD-09 |
| M-07 | Toggle active | MDA | | | | | DB-15 |
| M-08 | Image lifecycle | MDA | | | | | AUD-02 adj. |
| M-09 | Search/pagination | MDA | | | | | DB-15 |
| M-10 | Decision comment | inventory roles | | | | | AUD-07 |
| M-11 | Negative override | inventory/system | | | | | AUD-08 |
| M-12 | Locations/availability | inventory roles | | | | | AUD-10 |
| M-13 | Holds | inventory roles | | | | | DB-16 |
| M-14 | Scope/price visibility | RM vs inventory | | | | | AUD-01/02 |

## Interactive cadence

Work one exercise at a time. For each, report: role used, URL/command, observed response/UI, whether it matched the as-built expectation above, and any delta. Update the evidence sheet; when a delta is a new bug (not already in `docs/sdlc/23-defect-register.md` §6–§8), add it to the defect register or note it against the mapped `AUD-*`/`WB-*` workflow instead of duplicating.

Suggested order for a first live session: **0.1 rebuild check → M-01 → M-02 → M-04 → M-06 → M-10 → M-11 → M-12 → M-14**.
