# Anita Field Service — Android + Backend + Dashboard

> **Status (1 November 2026).** The PDF BRD (Android app) is the source of truth. The field client
> is the native Android app in [`android/`](android/), the API is in [`backend/`](backend/), and the
> operations console is in [`dashboard/`](dashboard/). The WhatsApp DOCX is an alternate draft.
> Design documents: [`docs/hld.md`](docs/hld.md), [`docs/lld.md`](docs/lld.md),
> [`docs/brd-traceability.md`](docs/brd-traceability.md).

```
Android app (CameraX, ML Kit, Room, WorkManager, user JWT)
        │
        ▼
FastAPI v1 API ─── PostgreSQL
   ├── OCR → LLM extraction → validation
   ├── centre masters, change requests, audit
   ├── tickets, approvals, inventory (later steps)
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
| [`android/`](android/) | Native Kotlin/Compose field app | 0.8.0; centre flow plus service visit, nameplate/equipment and tickets; 24 unit tests |
| [`backend/`](backend/) | FastAPI field-service API | 93 tests pass; centre, equipment, model and ticket/approval backend done |
| [`dashboard/`](dashboard/) | Next.js operations console | Login, approval queue, evidence, duplicates, centre master; browser smoke passes |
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

## Verified

- **Backend:** 93 tests pass, covering identity, auth, submissions, idempotency,
  attachments, centre and nameplate extraction, matching, proposals, decisions,
  models, equipment, tickets, approvals, audit and outbox.
- **Migrations:** `0001_initial` upgrades and downgrades cleanly; `alembic check`
  reports no drift.
- **Dashboard:** `npm run build` passes; `npm run smoke` signs in with Chrome,
  approves a centre proposal through the real API and checks the centre master.
- **Android:** 0.8.0 builds; 24 unit tests pass. Emulator verification on
  1 November 2026 covered sign-in, camera capture, extraction fallback, centre
  review, proposal submission, My proposals and entry into the service-visit
  flow (approved-centre search and equipment screen).

## What works today

- Backend intake records, evidence upload, centre OCR extraction and correction.
- Address enrichment provider interface, duplicate matching with explainable scores.
- Proposed versus approved centre master, change requests, approve/reject/return,
  audit trail and notification outbox.
- Operations console: approval queue, proposal detail, current-versus-proposed
  values, evidence preview, duplicate candidates, centre search and detail.
- Android: login and JWT session, CameraX capture, ML Kit Latin/Devanagari OCR,
  centre submission and photo upload, extraction, review, duplicate check,
  proposal submission and My proposals.
- Android step 4: approved-centre search, installed-equipment list, nameplate
  capture and extraction, model-master search, equipment save, service ticket
  creation, My tickets, ticket history and manager approve/reject/return.
- Backend step 4: model master and search, equipment registration with serial
  duplicate detection, service types, nameplate extraction (`nameplate-v1`),
  ticket creation with approval-rule evaluation, manager approve/reject/return,
  state transitions, ticket events, audit and notification outbox. The old
  card/visit screens remain compiled but are not in navigation.

## Not yet implemented

The dashboard ticket queue is the next client increment. An offline queue and
push notifications are also pending. Steps 5–6: materials and inventory ledger,
owner-code verification, completion and feedback, reports, catalogue publication
and admin configuration.
## Security notes

- Replace `SERVICE_API_KEY` and `JWT_SECRET` before sharing the environment.
- The service key is server-only. The Android app uses a user JWT; the dashboard
  BFF holds the service key.
- Passwords use Argon2id. Verification codes are hashed.
- Images and GPS are personal data: apply the DPDP notice and retention policy
  before a production pilot.

## Next increments

1. Dashboard ticket queue and ticket detail with approval actions.
2. Offline queue and push notifications for the Android v1 flow.
3. Full device walkthrough of the nameplate and ticket flow.
4. Materials, inventory, owner code and completion (step 5).
5. Reports, catalogue and admin configuration (step 6).
