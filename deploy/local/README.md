# Local Docker development stack

Runs PostgreSQL 16, the FastAPI backend and the Next.js dashboard on Docker
Desktop for local development and smoke testing.

This stack is **development only**: HTTP, dev credentials, no ClamAV, no
managed LLM and no production secrets.

## Ports

| Service | Host URL | Container |
|---|---|---|
| Dashboard | http://127.0.0.1:3000 | 3000 |
| Backend | http://127.0.0.1:18010 | 8010 |
| PostgreSQL | `127.0.0.1:55432` | 5432 |

Host ports 18010 and 55432 avoid the common local 8010/5432 listeners.

## First run

```bash
cd deploy/local
cp .env.example .env        # then change the dev credentials if you wish
docker compose --env-file .env -f docker-compose.dev.yml up -d --build
docker compose --env-file .env -f docker-compose.dev.yml ps
```

The backend entrypoint runs `python -m app.cli init-db` before uvicorn:

- applies Alembic migrations (`AUTO_CREATE_TABLES=false`);
- seeds roles and service types;
- creates the `SEED_ADMIN_*` dashboard account if it does not exist.

## Company GST settings

Quotation issue needs the seller GST state. A person must set
`COMPANY_STATE_CODE` (two-digit GST state code) or `COMPANY_GSTIN` in
`deploy/local/.env` before the backend starts. Both are passed through with
empty defaults, so the stack starts without them but quotation issue fails
until they are set. Keep real values only in the local `.env`, never in
tracked files.

Logs:

```bash
docker compose --env-file .env -f docker-compose.dev.yml logs -f backend
docker compose --env-file .env -f docker-compose.dev.yml logs -f dashboard
```

## Seed demo data

```bash
docker compose --env-file .env -f docker-compose.dev.yml exec backend \
  python -m app.cli seed-demo
```

The command is idempotent and creates:

- 3 centres with addresses, 2 equipment models and 2 equipment records;
- 3 tickets: pending approval, in progress, and completed with feedback;
- 3 materials and 5 inventory transactions (1 pending, 2 approved stock, 1 used, 1 rejected);
- 2 pending centre change requests for the approval queue.

Rerun it safely; use `--reset` to delete only the demo rows and recreate them:

```bash
docker compose --env-file .env -f docker-compose.dev.yml exec backend \
  python -m app.cli seed-demo --reset
```

## Smoke test

```bash
./smoke.sh
```

It checks `/health`, login, a JWT-authenticated read, the SLI metric endpoint
and the dashboard login page. For the browser smoke:

```bash
cd ../../dashboard
npm run smoke:local
```

The browser test logs in with `SEED_ADMIN_PHONE`/`SEED_ADMIN_PASSWORD`, verifies
that the local session cookie is not `Secure`, and visits the queue, centres,
tickets and inventory pages.

## Restart and reset

```bash
# restart
docker compose --env-file .env -f docker-compose.dev.yml restart

# delete containers and the local database/attachment volumes
docker compose --env-file .env -f docker-compose.dev.yml down -v
```

`down -v` is destructive and removes the local Postgres data and uploaded
attachments.

## Known limitations

- `/ready` still calls the configured LLM; without Ollama on
  `host.docker.internal:11434`, `/ready` returns 503. `/health` is the stack
  health check.
- The development signature scanner is used; ClamAV is not started.
- The dashboard uses `SESSION_COOKIE_SECURE=false` because the stack is HTTP.
  Do not copy that setting to production.
- Business data is not seeded beyond reference roles/service types and the
  admin. Use the app or API to create centres, tickets and inventory movements.
