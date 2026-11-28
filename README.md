# Anita Field Service — Android + Backend + Dashboard

> **Status (26 November 2026).** The consolidated business baseline is
> [`docs/Anita_Medical_Field_Service_BRD_v2.2.docx`](docs/Anita_Medical_Field_Service_BRD_v2.2.docx)
> (Markdown source alongside it). It supersedes the client-issued v2.1 update, v2.0 and the
> 22 October v1.0 editions, and incorporates the 11 November demo feedback, the 25 November
> reference-app screens and the v2.1 annexures. The field client is the native Android app in
> [`android/`](android/), the API is in [`backend/`](backend/), and the operations console is in
> [`dashboard/`](dashboard/).
> Design documents: [BRD v2.2](docs/Anita_Medical_Field_Service_BRD_v2.2.md),
> [build BRD pack](docs/build-brds/README.md),
> [delta HLD/LLD pack](docs/build-brds/delta/README.md),
> [`docs/hld.md`](docs/hld.md), [`docs/lld.md`](docs/lld.md),
> [`docs/brd-traceability.md`](docs/brd-traceability.md),
> [BRD version archive](docs/archive/brd/README.md).
> Execution: [WIP tracker](docs/build-brds/delta/07_Delivery_WIP_Tracker_v1.0.md)
> · [149-item delivery backlog](docs/build-brds/delta/10_Delivery_Backlog_v1.0.md)
> · [Phase 0 plan](docs/build-brds/delta/11_Phase_0_Plan_and_Estimates_v1.0.md)
> · [Secrets and KMS design](docs/build-brds/delta/31_Secrets_and_KMS_Design_v1.0.md)
> · [Verification-code control design](docs/build-brds/delta/32_Verification_Code_Control_Design_v1.0.md)
> · [System-of-record and migration matrix](docs/build-brds/delta/33_System_of_Record_and_Migration_Matrix_v1.0.md)
> · [Master-data templates](docs/build-brds/delta/34_Master_Data_Templates_and_Import_Spec_v1.0.md)
> · [Import dry-run report](docs/build-brds/delta/35_Import_Dry_Run_Report_v1.0.md)
> · [Infrastructure as code and environments](docs/build-brds/delta/36_Infrastructure_as_Code_and_Environments_v1.0.md)
> · [CI/CD pipeline and gates](docs/build-brds/delta/37_CICD_Pipeline_and_Gates_v1.0.md)
> · [SLO and alert baseline](docs/build-brds/delta/38_SLO_and_Alert_Baseline_v1.0.md)
> · [OTel exporter, dashboards and SLO alerts](docs/build-brds/delta/39_OTel_Exporter_Dashboards_and_SLO_Alerts_v1.0.md)
> · [Backup and restore test](docs/build-brds/delta/40_Backup_and_Restore_Test_v1.0.md)
> · [Incident and DR runbooks](docs/build-brds/delta/41_Incident_Response_and_DR_Runbooks_v1.0.md)
> · [Phase 0 Gate 0 review](docs/build-brds/delta/42_Phase_0_Gate_0_Review_v1.0.md)
> · [Backlog, RACI and risk register](docs/build-brds/delta/43_Backlog_RACI_and_Risk_Register_v1.0.md)
> · [Pilot plan and device matrix](docs/build-brds/delta/44_Pilot_Plan_and_Device_Matrix_v1.0.md)
> · [Phase 0 code completeness audit](docs/build-brds/delta/45_Phase_0_Code_Completeness_Audit_v1.0.md)
> · [API contract registry and service OpenAPI](docs/build-brds/delta/46_API_Contract_Registry_v1.0.md)
> · [Event contract registry and CloudEvents schemas](docs/build-brds/delta/47_Event_Contract_Registry_v1.0.md)
> · [Decision log and ADR sign-off pack](docs/build-brds/delta/48_Decision_Log_and_ADR_Signoff_v1.0.md)
> · [Contract freeze record](docs/build-brds/delta/49_Contract_Freeze_Record_v1.0.md)
> · [Event contract freeze record](docs/build-brds/delta/50_Event_Contract_Freeze_Record_v1.0.md)
> · [Gate 0 re-entry pack](docs/build-brds/delta/51_Gate_0_Reentry_Pack_v1.0.md)
> · [Local dev Docker deployment](docs/build-brds/delta/52_Local_Dev_Docker_Deployment_v1.0.md).

```
Android app (CameraX, ML Kit, Room, WorkManager, user JWT)
        │
        ▼
FastAPI v1 API ─── PostgreSQL
   ├── OCR → LLM extraction → validation
   ├── centre masters, change requests, audit
   ├── tickets, approvals, inventory
   └── notification outbox → push / in-app
        ▲
        │ service key (dashboard BFF)
Next.js operations console
        │
        ▼
Approved catalogue → website (step 6)
```

## Projects

| Path | What it is | Status |
|---|---|---|
| [`android/`](android/) | Native Kotlin/Compose field app | 0.9.0; centre, equipment, tickets, materials, completion and feedback; 35 unit tests |
| [`backend/`](backend/) | FastAPI field-service API | 138 tests pass; centre, equipment, tickets, inventory, verification and completion backend done |
| [`dashboard/`](dashboard/) | Next.js operations console | Login, centre/ticket/inventory queues, decisions, centre master; browser smoke passes |
| [`docs/`](docs/) | Design baseline and reuse assessment | HLD, LLD, BRD traceability, feasibility |
| `anitamedical_v1.py` | Original Colab/Streamlit prototype | Reference only |

## Backend quick start

```bash
cd backend
python3.11 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env          # set SERVICE_API_KEY, JWT_SECRET, LLM_*
alembic upgrade head
pytest -q
uvicorn app.main:app --host 127.0.0.1 --port 8010
```

SQLite is the development default. Set `DATABASE_URL` to a PostgreSQL URL and
`AUTO_CREATE_TABLES=false` for production; use Alembic for schema changes.

On Windows, run `backend\run.ps1` instead. It creates `.venv`, installs the
requirements, copies `.env.example` to `.env` when missing, creates the
configured database and seeds reference data (`python -m app.cli init-db`),
then starts uvicorn. Set `SEED_ADMIN_PHONE`, `SEED_ADMIN_NAME`,
`SEED_ADMIN_PASSWORD` and `SEED_ADMIN_ROLES` in `.env` to create the first
dashboard account during that run.

## Field app

The app sign-in uses the same phone/password account as the dashboard:

```bash
cd backend
python -m app.cli create-user \
  --phone +919812345678 \
  --name "Rahul Sharma" \
  --role field_visitor
```

The Android client must send `Authorization: Bearer <JWT>`; it must never embed
`SERVICE_API_KEY`. The existing app still targets the frozen `/v1/extract` and
`/v1/visits` endpoints and the old static token; the v1 centre flow is the next
client increment.

## Dashboard quick start

```bash
cd dashboard
cp .env.example .env.local   # same JWT_SECRET and SERVICE_API_KEY as backend
npm install
npm run dev
```

Open http://localhost:3000 and sign in with an operations account.

## Local Docker dev stack

Run PostgreSQL 16, the backend and the dashboard together on Docker Desktop:

```bash
cd deploy/local
cp .env.example .env
docker compose --env-file .env -f docker-compose.dev.yml up -d --build
docker compose --env-file .env -f docker-compose.dev.yml exec backend python -m app.cli seed-demo
./smoke.sh
```

Dashboard: http://127.0.0.1:3000 · Backend: http://127.0.0.1:18010.
The stack is development-only (HTTP, dev credentials, no ClamAV). See
[deploy/local/README.md](deploy/local/README.md) and
[Doc 52](docs/build-brds/delta/52_Local_Dev_Docker_Deployment_v1.0.md).

For a one-command machine setup (prerequisites, Docker, databases, dev users,
Android SDK and Gradle), see
[deploy/local/DEV_SETUP.md](deploy/local/DEV_SETUP.md).

## Verified

- **Backend:** 138 tests pass, covering identity, auth, submissions, idempotency,
  attachments, centre and nameplate extraction, matching, proposals, decisions,
  models, equipment, tickets, approvals, materials, inventory balances,
  owner-code verification, completion, feedback, audit and outbox.
- **Migrations:** `0001_initial` upgrades and downgrades cleanly; `alembic check`
  reports no drift.
- **Dashboard:** `npm run build` passes; `npm run smoke` signs in with Chrome,
  approves a centre proposal through the real API and checks the centre master.
- **Android:** 0.9.0 builds; 35 unit tests pass. Emulator verification on
  1 November 2026 covered sign-in, centre capture/review, centre and equipment
  search, ticket creation and approval, start visit, material proposal,
  completion evidence, owner-code verification, the completion gate and
  feedback.

## What works today

- Backend intake records, evidence upload, centre OCR extraction and correction.
- Address enrichment provider interface, duplicate matching with explainable scores.
- Proposed versus approved centre master, change requests, approve/reject/return,
  audit trail and notification outbox.
- Operations console: centre approval queue, proposal detail,
  current-versus-proposed values, evidence preview, duplicate candidates,
  centre search and detail, service-ticket queue, ticket history and decisions.
- Android: login and JWT session, CameraX capture, ML Kit Latin/Devanagari OCR,
  centre submission and photo upload, extraction, review, duplicate check,
  proposal submission and My proposals.
- Android step 4: approved-centre search, installed-equipment list, nameplate
  capture and extraction, model-master search, equipment save, service ticket
  creation, My tickets, ticket history and manager approve/reject/return.
- Backend step 4: model master and search, equipment registration with serial
  duplicate detection, service types, nameplate extraction (`nameplate-v1`),
  ticket creation with approval-rule evaluation, manager approve/reject/return,
  state transitions, ticket events, audit and notification outbox.
- Backend step 5: material master, ticket material line items, proposed/approved
  inventory ledger and balances, inventory decisions, ticket evidence, owner
  code issue/verify with expiry and attempt limits, completion gate, feedback
  and equipment history.
- Android step 5: start visit, add material with slip, completion notes and
  evidence, owner code, completion and feedback.
- Dashboard step 5: inventory queue and approval, stock balances, ticket
  materials, evidence, completion and feedback.
- The old card/visit screens remain compiled but are not in navigation.

## Not yet implemented

An offline queue and push notifications are the next client increments. Step 6:
reports, exports, catalogue publication/sync and admin configuration. The owner
code is shown once in the app for the owner to read back; SMS/push delivery to
the owner must replace this before production.
## Security notes

- Replace `SERVICE_API_KEY` and `JWT_SECRET` before sharing the environment.
- The service key is server-only. The Android app uses a user JWT; the dashboard
  BFF holds the service key.
- Passwords use Argon2id. Verification codes are hashed.
- Images and GPS are personal data: apply the DPDP notice and retention policy
  before a production pilot.

## Next increments

1. Offline queue and push notifications for the Android v1 flow.
2. Owner-code delivery by SMS/push instead of showing it in the field app.
3. Full device walkthrough of nameplate capture with real OCR.
4. Reports, catalogue and admin configuration (step 6).
