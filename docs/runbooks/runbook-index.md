# Regression Test Runbooks — Index and First-Time Tester Guide

| Item | Value |
|---|---|
| Document | Regression runbook pack (manual test execution) |
| Version | 1.1 (reviewed against live navigation and workflows) |
| Date | 2026-12-20 |
| Application-code baseline | `9bb5b8e` (includes MW-01–MW-20 materials/inventory rectification) |
| Audited source commit | `67f6454` (runbook pack only; application code baseline remains `9bb5b8e`) |
| Audience | Manual testers running regression for the first time |
| Scope | Dashboard operations console (desktop browser) and Anita Field Visit Android app |

These runbooks are **execution scripts for manual regression testing**, not incident-response runbooks.
The incident runbooks remain in `docs/runbooks/*.md` (`inventory.md`, `ticket.md`, etc.). The
application-code baseline is the snapshot these cases were checked against; always record the
actual build/commit under test. Older audit snapshots are not a current test oracle—verify expected
navigation and behavior against this pack and the tested build.

---

## 1. Runbook map

| Runbook file | Platform | What it covers | Main roles |
|---|---|---|---|
| `runbook-dashboard-access.md` | Dashboard | Sign in/out, role navigation, direct-URL access denial | All six roles |
| `runbook-dashboard-centres.md` | Dashboard | Centre approval queue, approve/return/reject, submissions, approved centres | `reporting_manager`, `master_data_admin`, `system_admin` |
| `runbook-dashboard-tickets.md` | Dashboard | Ticket decisions, billing mode, service report PDF/signed copy/amend | `reporting_manager`, `system_admin` |
| `runbook-dashboard-materials.md` | Dashboard | Material master create/edit, pricing, minimums, lifecycle locks, history | `master_data_admin`, `inventory_user`, `system_admin` |
| `runbook-dashboard-inventory.md` | Dashboard | Stock on hand, opening stock, adjustments, second-person approval, negative-stock override, holds, locations, projection health | `inventory_user`, `master_data_admin`, `system_admin` |
| `runbook-dashboard-stock-operations.md` | Dashboard | Supplier receipts (GRN), stock transfers, cycle counts | `inventory_user`, `system_admin` (read: `master_data_admin`) |
| `runbook-dashboard-commercial.md` | Dashboard | Commercial register, approval inbox, finance export and outbox | `reporting_manager`, `master_data_admin`, `system_admin` |
| `runbook-dashboard-reports.md` | Dashboard | Visits/Materials reports, filters, CSV/JSON exports | `reporting_manager`, `master_data_admin`, `inventory_user`, `system_admin` |
| `runbook-dashboard-admin.md` | Dashboard | Users, teams, configuration/projection health, models, service types, model review, bulk import | `system_admin`, `master_data_admin` |
| `runbook-dashboard-notifications-audit.md` | Dashboard | Per-user notification inbox, delivery monitor/retry, global audit viewer and CSV export | All roles (inbox), `system_admin` (delivery monitor), `master_data_admin`/`system_admin` (audit) |
| `runbook-android-access.md` | Android | Install/launch, server URL, sign in/out, connection test, settings | `field_visitor` (and other roles) |
| `runbook-android-centre-capture.md` | Android | Capture/photograph centre, OCR or manual entry, review, duplicate check, submit proposal, My proposals | `field_visitor` |
| `runbook-android-service-tickets.md` | Android | Approved-centre search, equipment nameplate, new ticket, ticket list/detail, manager decision, start visit | `field_visitor`, `reporting_manager` |
| `runbook-android-materials.md` | Android | Add material to a visit: search/scan barcode, availability, movement type, condition, material slip, submit; proposed receipt | `field_visitor` |
| `runbook-android-completion.md` | Android | Complete visit outcomes, evidence, owner verification code, completion gate, service report PDF/signed copy, feedback | `field_visitor` |
| `runbook-android-commercial.md` | Android | Quotation draft/issue/accept/reject/amend, customer PO capture and approval | `field_visitor`, `reporting_manager` |

---

## 2. Before you start — environment

### 2.1 Local development stack

| Item | Value |
|---|---|
| Dashboard URL | `http://127.0.0.1:3000` |
| Backend API health | `http://127.0.0.1:18010/health` (should show `status: ok`) |
| Backend API docs (optional) | `http://127.0.0.1:18010/docs` |
| Android emulator server URL | `http://10.0.2.2:18010` |
| Android physical device server URL | Run `adb reverse tcp:18010 tcp:18010` on the laptop, then use `http://127.0.0.1:18010` in the app |

If the stack is not running, the test lead runs this from the repository root:

```bash
cd deploy/local
cp -n .env.example .env          # first time only
docker compose --env-file .env -f docker-compose.dev.yml up -d --build
docker compose --env-file .env -f docker-compose.dev.yml exec backend python -m app.cli seed-demo --reset
./smoke.sh
```

`seed-demo --reset` deletes and recreates **only demo rows** (3 centres, 2 equipment records,
3 demo tickets, 3 demo materials, 5 demo inventory movements, 2 pending centre requests). It never
deletes accounts. Use it when you need a clean starting point.

### 2.2 Test accounts (local dev only)

These accounts are created by `./dev_setup_seed.sh` (see `deploy/local/DEV_SETUP.md`). Use only
these synthetic accounts and synthetic test data. **Never enter real customer/patient data.**

| Role | Name shown in app | Phone | Password |
|---|---|---|---|
| `system_admin` | Local Admin | `+919812345678` | `LocalDevPassw0rd!` |
| `field_visitor` | Field Visitor Dev | `+919876543210` | `FieldDevPassw0rd!` |
| `reporting_manager` | Reporting Manager Dev | `+919700000001` | `ManagerDevPassw0rd!` |
| `master_data_admin` | Master Data Admin Dev | `+447700900003` | `MasterDataDevPassw0rd!` |
| `inventory_user` | Inventory User Dev | `+447700900004` | `InventoryDevPassw0rd!` |
| `website_admin` | Website Admin Dev | `+447700900005` | `WebsiteDevPassw0rd!` |

If an account is missing or you changed your local `.env`, ask the test lead to re-run
`./dev_setup_seed.sh --yes` or create it with the backend CLI:

```bash
docker compose --env-file deploy/local/.env -f deploy/local/docker-compose.dev.yml \
  exec backend python -m app.cli create-user \
  --phone +919876543210 --name "Field Visitor Dev" \
  --role field_visitor --password 'FieldDevPassw0rd!'
```

### 2.3 One-time team fixture (needed for ticket approval tests)

A ticket raised by a field user is routed to that user's team manager. Set this up once:

1. Sign in to the dashboard as **Local Admin** (`+919812345678`).
2. Left sidebar → **Teams**.
3. In **New team**, enter Name `Regression Team`, set Manager to **Reporting Manager Dev**,
   click **Create team**. Expect banner **Team created.**
4. Left sidebar → **Users**. Find the card **Field Visitor Dev**.
5. In that card set **Team** to `Regression Team` and click **Save changes**.
   Expect banner **User updated.**
6. Sign out.

Repeat this after a full database wipe (`docker compose ... down -v`).

### 2.4 Demo data you can rely on

| Item | Value |
|---|---|
| Centres | `CTR-DEMO-001` Sunrise Multispeciality Clinic, `CTR-DEMO-002` Green Valley Diagnostics, `CTR-DEMO-003` CityCare Hospital |
| Equipment | Anita XRay 500, Anita Ultrasound U7 |
| Tickets | `TKT-DEMO-0001` (pending approval), `TKT-DEMO-0002` (in progress), `TKT-DEMO-0003` (completed + feedback) |
| Materials | `MAT-DEMO-001` X-ray tube fuse 5A, `MAT-DEMO-002` Ultrasound probe gel, `MAT-DEMO-003` Cooling fan assembly |
| Stock | Location `CENTRAL-STORE` Central store; approved stock on MAT-DEMO-001 (10 pcs) and MAT-DEMO-002 (5 bottles); 1 proposed movement; 1 rejected movement |
| Approvals | 2 pending centre requests: new centre "Lakeview Polyclinic" and an update to Sunrise Multispeciality Clinic |

Screens may show timestamps in your local timezone; ledger/audit date filters use **UTC**
(explained in the relevant runbook).

---

## 3. How to execute a test case

Every test case has the same layout:

- **ID** — unique reference such as `RT-DASH-MAT-01`. Use it in screenshots, bug titles and your result log.
- **Role** — which account to sign in with. Sign out and sign in again whenever the role changes.
- **Priority** — `P0` = stop-the-release check, `P1` = core workflow, `P2` = secondary/edge case.
- **Precondition** — data or state that must exist first.
- **Steps** — what to click/tap, in order. UI labels appear in **bold** exactly as seen on screen.
- **Expected result** — what a correct build must show or do.
- **Evidence** — the screenshot or file name to attach.
- **Result** — mark `[x]` on PASS / FAIL / BLOCKED and record the defect ID.

### 3.1 Rules for testers

1. **One fresh browser profile/window** for dashboard work. Use the browser's normal refresh
   (F5 / Cmd-R) after actions that redirect if the page looks stale.
2. **Use Incognito/Private windows** when switching accounts quickly, or use **Sign out** in the
   left sidebar bottom. The dashboard stores the session in an HTTP-only cookie.
3. **Wait for the button to stop saying `Saving…`, `Submitting…`, `Validating…`, etc.**
   before recording the result.
4. **Read banners carefully.** Green banner = success; red banner = error. Take the screenshot
   with the banner visible.
5. **Do not fix data with SQL or APIs.** If a precondition is missing, follow the runbook's
   setup steps or mark the case BLOCKED and tell the test lead.
6. **Record exact text** for any error message. Do not paraphrase error messages in defects.
7. **If something behaves differently from the Expected result**, mark FAIL and record a defect.
   If it matches a "Known limitation / do not report" note in that runbook, record it as
   `NOTED` instead of FAIL.
8. **Never use real customer PII.** Names like "Lakeview Polyclinic", "Dr. N. Shah", codes like
   `REG-MAT-001` are synthetic and safe.

### 3.2 Suggested execution order

1. `runbook-dashboard-access.md` (confirms your accounts work)
2. `runbook-dashboard-admin.md` (team fixture and test setup pages)
3. `runbook-dashboard-centres.md` and `runbook-dashboard-tickets.md`
4. `runbook-dashboard-materials.md` → `runbook-dashboard-inventory.md` → `runbook-dashboard-stock-operations.md`
5. `runbook-dashboard-commercial.md`, `runbook-dashboard-reports.md`, `runbook-dashboard-notifications-audit.md`
6. Android: `runbook-android-access.md` → `runbook-android-centre-capture.md` →
   `runbook-android-service-tickets.md` → `runbook-android-materials.md` → `runbook-android-completion.md` → `runbook-android-commercial.md`

Cross-platform flows (for example, completing a visit in Android then downloading the service
report on the dashboard) state the dependency in the Precondition.

### 3.3 Result codes

| Code | Meaning |
|---|---|
| `PASS` | All expected results matched. |
| `FAIL` | An expected result was not met; attach evidence and a defect ID. |
| `BLOCKED` | You could not execute because a precondition/environment was unavailable (say why). |
| `NOTED` | Known limitation listed in the runbook; no defect needed. |

### 3.4 Defect report minimum content

| Field | Example |
|---|---|
| Title | `[Dashboard][Materials] Save price field rejects 18.5% GST` |
| Runbook + Test ID | `runbook-dashboard-materials.md / RT-DASH-MAT-04` |
| Build | Git commit (`git rev-parse --short HEAD`) or APK version |
| Environment | Local dev stack, browser + version, or device model + Android version |
| Account/role | `master_data_admin` (+447700900003) |
| Precondition / test data | Material `REG-MAT-004` |
| Steps | Exact clicks |
| Expected | From runbook |
| Actual | Exact text / behaviour |
| Evidence | `RT-DASH-MAT-04-fail.png` (and video for Android if helpful) |
| Severity | S1 Release blocker, S2 Major, S3 Minor, S4 Cosmetic |

Suggested evidence file naming: `RT-DASH-MAT-04-pass-01.png` or `RT-AND-MAT-03-fail.mp4`.
Store evidence in the shared test evidence folder agreed with the test lead, not in the repo.

---

## 4. Known platform limitations (do not report as regression defects in this baseline)

These are **not implemented by design** in this baseline. If a test looks for them, record `NOTED`.

- Dashboard has **no** quotation/PO creation, edit, PDF, send, or parts-release UI. It has the
  commercial register, approval inbox and read-only finance export only.
- Dashboard has **no** ticket completion/outcome action and **no** ticket assignment/reassignment.
  Tickets are completed in the Android app.
- Dashboard has **no** UI for centre change requests (`POST /v1/centres/{id}/change-requests`)
  or centre contact verification; these exist as backend APIs only.
- Dashboard has **no** dedicated equipment list/detail/history page. Equipment is viewed on the
  ticket detail (nameplate thumbnail) and reviewed at **Model review** (`/equipment/review`).
- Dashboard reports/exports support **CSV and JSON only** (no PDF/Excel), have no on-screen totals,
  and paginate report results (up to 500 rows per page); exports have a separate 10,000-row cap.
- Dashboard has **no** finance role, billing, invoice, payment or website/catalogue screens.
- The dashboard **session idle timeout is not enforced** (only the 8-hour absolute cookie expiry).
  Do not test an idle logout.
- Android v1 flows are **online**; the older Room/WorkManager offline queue is not connected to
  the v1 centre/ticket flows.
- Android push notifications and OTP sign-in are not implemented; owner code delivery may be
  logged by the local dev environment rather than sent by SMS.
- Dashboard notifications, audit viewer, and bulk import are implemented in this baseline; use
  their linked runbooks rather than treating them as missing modules.
- The legacy dashboard route `/admin/materials` no longer exists; the canonical route is
  `/inventory/materials`.
- The local dev stack uses HTTP and dev credentials. Do not test HTTPS redirects, real SMS,
  virus scanning (ClamAV) or LLM OCR availability here.

---

## 5. Test execution summary (print or copy to your test log)

| Item | Record |
|---|---|
| Tester name | |
| Date | |
| Build / commit | |
| Environment | Local dev (`127.0.0.1:3000` / `127.0.0.1:18010`) |
| Browser + version | |
| Android device/emulator + API level | |
| Runbooks executed | |
| Total cases / Passed / Failed / Blocked / Noted | |
| Release recommendation | ☐ Go ☐ Conditional ☐ No-go |
| Notes / open defects | |
