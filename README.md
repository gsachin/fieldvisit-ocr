# Anita Field Service — Backend + Dashboard

> **Status (1 November 2026).** The Android app is retired. The platform is an external
> WhatsApp bot, this FastAPI backend, and the internal operations console in
> [`dashboard/`](dashboard/). Design documents:
> [`docs/hld.md`](docs/hld.md), [`docs/lld.md`](docs/lld.md),
> [`docs/brd-traceability.md`](docs/brd-traceability.md). The Android material below is
> kept as a historical reference.

```
WhatsApp bot (external, owns conversation)
        │  service key + actor phone
        ▼
FastAPI v1 API ─── PostgreSQL
   ├── OCR → LLM extraction → validation
   ├── centre masters, change requests, audit
   ├── tickets, approvals, inventory (later steps)
   └── notification outbox → bot
        ▲
        │  JWT session
Next.js operations console
        │
        ▼
Approved catalogue → website (step 6)
```

## Projects

| Path | What it is | Status |
|---|---|---|
| [`backend/`](backend/) | FastAPI field-service API | 62 tests pass; centre-capture slice complete |
| [`dashboard/`](dashboard/) | Next.js operations console | Login, approval queue, evidence, duplicates, centre master; browser smoke passes |
| [`docs/`](docs/) | Design baseline and reuse assessment | HLD, LLD, BRD traceability, feasibility |
| [`android/`](android/) | Retired Kotlin/Compose field app | Historical reference only |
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

## Dashboard quick start

Create an operations account:

```bash
cd backend
python -m app.cli create-user \
  --phone +919812345678 \
  --name "Meera Joshi" \
  --role master_data_admin
```

Run the console:

```bash
cd dashboard
cp .env.example .env.local   # same JWT_SECRET and SERVICE_API_KEY as backend
npm install
npm run dev
```

Open http://localhost:3000 and sign in with the phone number and password.

The browser never receives the service key. Server components call the API
through a BFF; the session is an HTTP-only JWT cookie.

## Verified

- **Backend:** 62 tests pass, covering identity, auth, submissions, idempotency,
  attachments, centre extraction, matching, proposals, decisions, audit and outbox.
- **Migrations:** `0001_initial` upgrades and downgrades cleanly; `alembic check`
  reports no drift.
- **Dashboard:** `npm run build` passes; `npm run smoke` signs in with Chrome,
  approves a centre proposal through the real API, checks the centre master and
  writes screenshots to `dashboard/screenshots/`.

## What works today

- WhatsApp intake records, evidence upload, centre OCR extraction and correction.
- Address enrichment provider interface, duplicate matching with explainable scores.
- Proposed versus approved centre master, change requests, approve/reject/return,
  audit trail and notification outbox.
- Operations console: approval queue, proposal detail, current-versus-proposed
  values, evidence preview, duplicate candidates, centre search and detail.

## Not yet implemented

Steps 4–6 of the BRD: equipment and model master, tickets and approval rules,
material line items and inventory ledger, owner-code verification, completion and
feedback, reports, catalogue publication and sync, and admin configuration.
The database tables exist; the endpoints and screens come next.

## Security notes

- Replace `SERVICE_API_KEY` and `JWT_SECRET` before sharing the environment.
- Passwords use Argon2id. Verification codes are hashed.
- No OCR text or phone numbers are written to application logs.
- Images and GPS are personal data: apply the DPDP notice and retention policy
  before a production pilot.
- The dashboard cookie is HTTP-only, same-site, and secure in production.

## Android history

The former Android app (CameraX, ML Kit, Room, WorkManager) is retained for
reference under [`android/`](android/README.md). Its endpoints (`/v1/extract`,
`/v1/visits`) remain mounted but frozen. They are not part of the current product.

## Next increments

1. Equipment and model master, service types and ticket lifecycle (step 4).
2. Material line items, inventory ledger, owner code and completion (step 5).
3. Reports, catalogue publication and admin configuration (step 6).
4. Replace the OCR passthrough with the chosen provider and the null geocoder with
   a licensed address source.
