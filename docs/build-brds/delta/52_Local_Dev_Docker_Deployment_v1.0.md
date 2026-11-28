---
title: "Local Dev Docker Deployment"
subtitle: "Anita Field Service Platform — PostgreSQL, backend and dashboard on Docker Desktop"
author: "SRE / Backend"
date: "Version 1.0 · 27 November 2026"
subject: "Local development stack, smoke evidence and the Postgres driver fix"
keywords: "Docker Desktop, local development, PostgreSQL, FastAPI, Next.js, smoke test"
lang: en-IN
---

# Document control

| Item | Detail |
|---|---|
| Document ID | DELTA-52-LOCAL |
| Document version | 1.0 |
| Status | **Local Docker stack running with demo data — API and browser smoke pass** |
| Date | 27 November 2026 |
| Owner | SRE / Backend |
| Compose | `deploy/local/docker-compose.dev.yml` |
| Env template | `deploy/local/.env.example` |
| Smoke | `deploy/local/smoke.sh`, `dashboard/scripts/smoke-local.mjs` |
| Related | Doc 23 (Postgres readiness), Doc 37 (CI/CD), Doc 40 (DR), Doc 51 (re-entry) |

## Version history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 27 Nov 2026 | SRE / Backend | Local Docker stack, PostgreSQL migration/admin seed, API and browser smoke evidence |

---

# 1. Outcome

A repeatable local stack now runs the actual deployment artifacts on Docker Desktop:

```text
Docker Desktop
  ├── postgres:16-alpine      127.0.0.1:55432
  ├── anita-backend:dev-local 127.0.0.1:18010 (FastAPI)
  └── anita-dashboard:dev-local 127.0.0.1:3000 (Next.js)
```

| Check | Result |
|---|---|
| Compose stack | **3/3 healthy** |
| PostgreSQL migrations | **0001 → 0002 applied** |
| Seed data | 6 roles, 6 service types |
| Admin account | `+919812345678`, `system_admin`, created by `init-db` |
| Demo data | 3 centres, 2 equipment, 3 tickets, 3 materials, 5 inventory transactions, 2 pending change requests |
| Backend `/health` | **200 ok** |
| Backend `/ready` | **200 ready** (host Ollama on `qwen2.5:1.5b-instruct`) |
| Admin login | **JWT issued** |
| Authenticated reads | tickets, centres, inventory balances **200** |
| SLI metrics | `anita_sli_requests_total` present |
| Dashboard login page | **HTTP 200** |
| Browser login and pages | queue/centres/tickets/inventory rendered; session cookie non-Secure |
| Backend tests | **147 passed** |
| Script harness | **131 passed** |
| Dashboard unit tests | **9 passed** (6 domain + 3 session policy) |

**Verdict:** the local development stack is usable for API and UI testing against PostgreSQL. This is local Docker evidence, not a managed staging deployment and does not close Gate 0 RE-04.

---

# 2. Fixes required for the stack

## 2.1 PostgreSQL driver was missing

`backend/requirements.txt` did not include a PostgreSQL driver. SQLAlchemy cannot open `postgresql+psycopg://` without it, so every Postgres deployment would fail at startup. Added:

```text
psycopg[binary]>=3.2,<4
```

The rebuilt backend image applied both Alembic migrations and seeded the database. Recorded as **DISC-058**.

## 2.2 Local HTTP session cookie

The dashboard production image sets `Secure` cookies, which is correct for HTTPS but blocks a local HTTP login. `sessionCookieOptions()` now honours an explicit `SESSION_COOKIE_SECURE` override:

- production default: `Secure=true`;
- local stack: `SESSION_COOKIE_SECURE=false`;
- tests cover production default, local override and development override.

This is a local-only switch; the compose file sets it, and the production Helm values do not.

---

# 3. Stack layout

| Service | Image | Host port | Container port | Health |
|---|---|---:|---:|---|
| PostgreSQL | `postgres:16-alpine` | 55432 | 5432 | `pg_isready` |
| Backend | `anita-backend:dev-local` | 18010 | 8010 | `/health` |
| Dashboard | `anita-dashboard:dev-local` | 3000 | 3000 | `/login` |

Host ports 18010 and 55432 avoid existing local listeners on 8010 and 5432.

## 3.1 Backend environment

| Variable | Local value / behaviour |
|---|---|
| `DATABASE_URL` | `postgresql+psycopg://anita:…@postgres:5432/anita` |
| `AUTO_CREATE_TABLES` | `false` — migrations are authoritative |
| `SERVICE_API_KEY` / `REQUIRE_SERVICE_AUTH` | local dev key; service auth on |
| `JWT_SECRET` / `JWT_ISSUER` | shared with the dashboard BFF |
| `SEED_ADMIN_*` | first-run admin created by `init-db` |
| `AV_REQUIRED` | `false` — development signature scanner |
| `WARMUP_ON_START` | `false` — no startup model call |
| `LLM_BASE_URL` | `http://host.docker.internal:11434/v1` |

The backend entrypoint is:

```text
python -m app.cli init-db && uvicorn app.main:app --host 0.0.0.0 --port 8010
```

`init-db` is idempotent: it applies migrations only when the schema is missing, seeds missing reference rows, and leaves an existing admin password unchanged.

## 3.3 Demo data

```bash
docker compose --env-file .env -f docker-compose.dev.yml exec backend \
  python -m app.cli seed-demo
```

`seed-demo` uses fixed UUIDs and demo codes, so reruns fill only missing rows:

| Dataset | Rows |
|---|---:|
| Centres + addresses | 3 + 3 |
| Equipment models + equipment | 2 + 2 |
| Tickets (pending, in progress, completed) | 3 |
| Ticket events | 8 |
| Materials | 3 |
| Inventory transactions (pending/approved/rejected) | 5 |
| Pending centre change requests | 2 |

`seed-demo --reset` deletes only the demo rows and recreates them. It does not touch the admin or reference data. Verified counts after a rerun and after `--reset`: centres 3, tickets 3, materials 3, inventory transactions 5, pending change requests 2.

## 3.2 Dashboard environment

| Variable | Local value |
|---|---|
| `API_BASE_URL` | `http://backend:8010` |
| `SERVICE_API_KEY` | same as backend |
| `JWT_SECRET` / `JWT_ISSUER` | same as backend |
| `BFF_IDENTITY_MODE` | `service_key` |
| `SESSION_COOKIE_SECURE` | `false` for local HTTP |

---

# 4. Runbook

```bash
cd deploy/local
cp .env.example .env        # change dev credentials if desired
docker compose --env-file .env -f docker-compose.dev.yml up -d --build
docker compose --env-file .env -f docker-compose.dev.yml ps
./smoke.sh
```

Browser smoke:

```bash
cd ../../dashboard
PHONE='+919812345678' PASSWORD='LocalDevPassw0rd!' npm run smoke:local
```

Reset (destructive):

```bash
docker compose --env-file .env -f docker-compose.dev.yml down -v
```

Logs:

```bash
docker compose --env-file .env -f docker-compose.dev.yml logs -f backend
```

---

# 5. Verification evidence

## 5.1 Startup

- Alembic: `Running upgrade -> 0001`, `Running upgrade 0001 -> 0002`, “Applied Alembic migrations”.
- Seed: “Seed data ready: 6 roles, 6 service types.”
- Admin: “Created admin user +919812345678 (Local Admin) with roles: system_admin.”
- Demo seed: “Demo data ready: 3 addresses, 3 centres, 2 equipment, 3 tickets, 3 materials, 5 inventory transactions, 2 pending change requests.”
- Backend: “Application startup complete. Uvicorn running on http://0.0.0.0:8010.”
- Dashboard: “Ready in 116ms.”

## 5.2 API smoke

```text
== backend health ==
Anita Extraction API 0.1.0
== admin login ==
token received
== authenticated reads ==
tickets, centres and inventory balances: OK
== SLI metrics ==
anita_sli_requests_total present
== dashboard login page ==
dashboard login: HTTP 200
LOCAL STACK SMOKE PASSED
```

## 5.3 Browser smoke

```text
login: session cookie set (non-Secure for local HTTP)
queue: Centre approvals
centres: Approved centres
tickets: Service tickets
inventory: Inventory
LOCAL DASHBOARD SMOKE PASSED
```

Screenshots are written to `deploy/local/screenshots/` and are gitignored.

## 5.4 Seeded data readback

Authenticated API reads after the seed:

| Endpoint | Items |
|---|---:|
| `/v1/centres` | 3 |
| `/v1/tickets` | 3 |
| `/v1/inventory/transactions?status=proposed` | 1 |
| `/v1/inventory/balances` | 2 |
| `/v1/change-requests?status=pending` | 2 |

The browser smoke renders the approval queue, centre master, ticket queue and
inventory with the seeded data.

---

# 6. Security and scope

- `.env` contains dev-only credentials and is gitignored. `.env.example` is the only committed template.
- The stack binds to `127.0.0.1` only.
- HTTP and `SESSION_COOKIE_SECURE=false` are local-only; production keeps Secure cookies and TLS.
- The development scanner is not ClamAV; uploads are not a production AV test.
- The LLM is the host Ollama; if it is stopped, `/ready` returns 503 while `/health` stays 200.
- No client data is loaded; the database contains reference data, the local admin and the synthetic demo rows.

---

# 7. Gate 0 effect

This stack proves the artifacts can run together on PostgreSQL locally. It does **not** close RE-04:

- no client AWS accounts, EKS, managed RDS or S3;
- no managed PITR/version restore;
- no TLS/ingress/DNS;
- no staging deployment evidence.

Gate 0 remains **NO-GO** with staging/restore as the open critical item. This document is local readiness evidence for the deployment path, not a substitute for staging.

---

# 8. Limitations and next actions

| # | Limitation | Next action |
|---|---|---|
| 1 | Local Docker only | Run the same stack against staging EKS/RDS/S3 |
| 2 | No ClamAV | Deploy a scanning service or managed AV |
| 3 | Demo data only | Use the app/API for real flows; `seed-demo --reset` refreshes the synthetic set |
| 4 | Host Ollama dependency | Point `LLM_BASE_URL` at a shared dev model or mock |
| 5 | No TLS | Use a local proxy or staging ingress for HTTPS cookie testing |
| 6 | No managed DR | Repeat Doc 40 against RDS/S3 after accounts exist |

**Status:** local development is running and verified. Staging and managed restore remain the Gate 0 blockers.
