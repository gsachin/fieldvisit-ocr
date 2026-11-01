# Anita Operations Console

Internal dashboard for centre approvals, service tickets and master data. It is a Next.js
server-rendered app that talks to the backend through a server-side BFF. The
browser never sees the service key.

## Run it

```bash
# from backend/
alembic upgrade head
python -m app.cli create-user \
  --phone +919812345678 \
  --name "Meera Joshi" \
  --role master_data_admin
```

```bash
# from dashboard/
cp .env.example .env.local   # set the same JWT secret as backend/.env
npm install
npm run dev
```

Open http://localhost:3000. The login uses the phone number and password from
the CLI command.

## What is implemented

- Sign in with phone and password; HTTP-only session cookie.
- Approval queue for pending, approved, returned and rejected requests.
- Proposal detail with current-versus-proposed values, evidence, OCR text,
  duplicate candidates and approve/reject/return.
- Service-ticket queue with status filters, visit detail, event history and
  manager approve/reject/return.
- Submission review with attachment preview.
- Approved centre search and detail.
- Attachment proxy so files stay behind the service key.

## Environment

| Variable | Purpose |
|---|---|
| `API_BASE_URL` | Backend base URL |
| `SERVICE_API_KEY` | Shared service secret; matches the backend |
| `JWT_SECRET` | Verifies the session token; matches the backend |
| `JWT_ISSUER` | Must match the backend issuer |
| `SESSION_COOKIE` | Cookie name, default `anita_session` |

The service key and JWT secret are server-only. Do not prefix them with
`NEXT_PUBLIC_`.

## Verify

```bash
npm run build
PHONE=+919812345678 PASSWORD='the-account-password' npm run smoke
```

The smoke test needs the backend and dashboard running, at least one ticket,
and Google Chrome (override `CHROME_PATH` if it is elsewhere). It signs in,
approves a pending centre proposal when one exists, checks the centre master,
opens the ticket queue and ticket detail, and approves a pending ticket when one
exists. It writes screenshots to `screenshots/`. It is a local verification
tool; do not run it against production data.
