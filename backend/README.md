# Anita Extraction API

> **Current direction (1 November 2026).** The native Android app is the field client and calls the
> v1 API with a user JWT. The Next.js operations dashboard holds the service key server-side.
> Step 4 (models, equipment, service types, tickets and approvals) is implemented in the backend;
> the equipment and ticket screens are the next client increments.
>
> Design documents: [`../docs/hld.md`](../docs/hld.md), [`../docs/lld.md`](../docs/lld.md),
> [`../docs/brd-traceability.md`](../docs/brd-traceability.md).

A FastAPI service that owns extraction, validation, master data and the
centre-capture workflow. It sits between the Android app and an
OpenAI-compatible LLM.

```
Android app ──HTTPS──► Cloudflare Tunnel ──► this API (127.0.0.1:8010)
                                                   │
                                                   ▼
                                      local LLM (Ollama, llama.cpp,
                                      vLLM, LM Studio, MLX, or hosted)
```

## Field service API (v1)

Steps 4–5 add models, equipment, service types, tickets, approvals, materials, inventory,
owner-code verification, completion and feedback. Login and `/v1/auth/me` are public; every other
route accepts either `X-Service-Key` (dashboard BFF and admin scripts) or
`Authorization: Bearer <JWT>` (Android app). App requests resolve the actor from the token and
cannot act for another phone. Writes require an `Idempotency-Key`.

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/v1/auth/login` | App or dashboard sign-in; returns a JWT session |
| `GET` | `/v1/auth/me` | Resolve the current session user |
| `POST` | `/v1/users/resolve` | Map a sender or app phone to a user and roles |
| `POST` | `/v1/users/register` | Controlled registration |
| `GET` | `/v1/users/{id}` | User detail |
| `POST` | `/v1/submissions` | Store intake with message ID and location |
| `GET` / `PATCH` | `/v1/submissions/{id}` | Read or correct a submission |
| `GET` | `/v1/submissions/{id}/attachments` | List evidence for a submission |
| `POST` | `/v1/submissions/{id}/attachments` | Upload centre or equipment evidence |
| `POST` | `/v1/submissions/{id}/extract` | OCR + LLM centre or nameplate extraction |
| `GET` | `/v1/attachments/{id}` / `/content` | Authorised attachment access |
| `POST` | `/v1/address/resolve` | Reverse or forward address enrichment |
| `POST` | `/v1/centres/match` | Duplicate candidates with explainable scores |
| `POST` | `/v1/centres/proposals` | Propose a new centre |
| `GET` | `/v1/centres` / `/v1/centres/{id}` | Approved centre master |
| `POST` | `/v1/centres/{id}/change-requests` | Propose an update |
| `GET` | `/v1/change-requests` / `/{id}` | Review queue and before/after values |
| `POST` | `/v1/change-requests/{id}/decision` | Approve, reject or return |
| `GET` | `/v1/service-types` | Active service purposes and checklists |
| `GET` / `POST` | `/v1/models` | Search active models; create a model (approver) |
| `GET` / `POST` | `/v1/equipment` | List or register installed equipment |
| `GET` | `/v1/equipment/{id}` | Equipment detail |
| `POST` / `GET` | `/v1/tickets` | Create or list tickets (own tickets for field users) |
| `GET` | `/v1/tickets/{id}` | Ticket with event history |
| `PATCH` | `/v1/tickets/{id}/status` | Move a ticket through the lifecycle |
| `POST` | `/v1/tickets/{id}/decision` | Manager approves, rejects or returns |

Apply the schema:

```bash
alembic upgrade head
```

For local SQLite development, `python -m app.cli init-db` creates the schema
when `AUTO_CREATE_TABLES=true` and seeds roles and service types. Run it before
the first start, or let `run.ps1` do it.

Set `DATABASE_URL` to a PostgreSQL URL in production and set
`AUTO_CREATE_TABLES=false`. The default SQLite database and
`AUTO_CREATE_TABLES=true` are for local development only.

See [`../docs/lld.md`](../docs/lld.md) for payloads, error codes and the data
model. The dashboard consumes the change-request endpoints.

Create a dashboard account with a password and an approval role:

```bash
python -m app.cli create-user \
  --phone +919812345678 \
  --name "Meera Joshi" \
  --role master_data_admin
```

The CLI prompts for the password. Use `AUTO_ACTIVATE_REGISTRATION=false` if
accounts should start in `pending_verification` instead of active.

## Owner verification

`POST /v1/tickets/{id}/verification` returns a six-digit code once to the signed-in field user,
who shows it to the centre owner and enters it back. Only an HMAC of the code is stored; the
plaintext code is never written to audit, logs or the outbox. Codes expire after
`VERIFICATION_TTL_MINUTES` and lock after `VERIFICATION_MAX_ATTEMPTS`.

With `VERIFICATION_EXPOSE_CODE=false` (required in production) the code is instead delivered to
the centre contact (D-04): it is AES-GCM-encrypted onto a `verification_code_customer` outbox
row — ciphertext only, purged by the dispatcher on any terminal status — and the API returns
`delivery="customer_sms"` plus a masked recipient and delivery status, never the code or the
full phone number. Centres with no reachable phone get `409 NO_CUSTOMER_CONTACT` and no code is
issued. Send due rows with `python -m app.cli dispatch-notifications`; the channel is selected
by `VERIFICATION_DELIVERY_CHANNEL` (`none` queued-only, `log` local/staging fake, `sms` Phase 1
provider). See `docs/sdlc/24-d04-customer-code-delivery-scope.md`.

## Legacy endpoints (frozen)

These serve the legacy card/visit screens still compiled in the Android app and
remain frozen until those screens are removed.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/health` | Liveness and model/prompt metadata; no auth |
| `GET` | `/ready` | Checks the model server; `503` when unreachable |
| `GET` | `/v1/config` | Schema version, max input, model, prompt version |
| `POST` | `/v1/extract` | OCR text → nested customer record, warnings, and automatic fixes |
| `POST` | `/v1/visits` | Idempotent upsert of a visit record from the app |
| `GET` | `/v1/visits?limit=50` | Recent synced visits |
| `DELETE` | `/v1/visits/{id}` | Idempotent delete of a synced visit |

OpenAPI docs are available at `http://127.0.0.1:8010/docs`.

## Quick start

Requires Python 3.11.

```bash
cd backend
python3.11 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env
# edit .env: LLM_BASE_URL, LLM_MODEL, API_TOKENS
uvicorn app.main:app --host 127.0.0.1 --port 8010
```

Or use `./run.sh`, which creates the virtualenv and starts the service.

### Windows

`run.ps1` is the Windows equivalent. It creates `.venv`, installs the
requirements, copies `.env.example` to `.env` on first run, creates the
database configured by `DATABASE_URL` when it is missing, seeds roles and
service types, and then starts uvicorn:

```powershell
cd backend
powershell -ExecutionPolicy Bypass -File .\run.ps1
```

The same steps can be run manually:

```powershell
python -m venv .venv
. .venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
python -m app.cli init-db
python -m uvicorn app.main:app --host 127.0.0.1 --port 8010
```

`init-db` is idempotent: it creates tables only when they are missing, inserts
only missing role and service-type rows, and leaves existing data untouched.
Set `AUTO_CREATE_TABLES=false` to apply the Alembic migrations instead of
`create_all`.

To create a dashboard account during the first run, set these values in
`.env` before starting:

```dotenv
SEED_ADMIN_PHONE=+919812345678
SEED_ADMIN_NAME=Meera Joshi
SEED_ADMIN_PASSWORD=use-a-strong-password-of-10-or-more-chars
SEED_ADMIN_ROLES=system_admin
```

The account is created only when the phone does not already exist, so a later
password change is not overwritten. Remove `SEED_ADMIN_PASSWORD` from `.env`
after the first start. Without a seed admin, create an account with
`python -m app.cli create-user`.

```bash
curl http://127.0.0.1:8010/health
curl -X POST http://127.0.0.1:8010/v1/extract \
  -H 'Authorization: Bearer dev-token-change-me' \
  -H 'Content-Type: application/json' \
  -d '{"ocr_text":"Rahul Sharma\nSales Manager\n+91 98765 43210\n12 MG Road, Pune"}'
```

Example response:

```json
{
  "request_id": "f2a36752-a755-4a87-947d-9fb8bcfe83c6",
  "data": {
    "company": null,
    "contacts": [
      {
        "name": "Rahul Sharma",
        "designation": "Sales Manager",
        "phones": [],
        "mobiles": ["+91 98765 43210"],
        "emails": [],
        "fax": [],
        "websites": [],
        "addresses": [],
        "supported_services": []
      }
    ],
    "offices": [],
    "phone_numbers": ["+91 98765 43210"],
    "mobile_numbers": ["+91 98765 43210"],
    "fax_numbers": [],
    "emails": [],
    "addresses": ["12 MG Road, Pune"],
    "websites": [],
    "supported_services": [],
    "locality": null,
    "city": "Pune",
    "state": "Maharashtra",
    "country": "India",
    "verification": [],
    "warnings": [],
    "auto_fixes": ["Moved a mobile number from the phone field to the mobile field."],
    "name": "Rahul Sharma",
    "designation": "Sales Manager",
    "phone_number": "+91 98765 43210",
    "email": null,
    "address": "12 MG Road, Pune"
  },
  "meta": {
    "model": "llama3.2:3b",
    "prompt_version": "extract-v8",
    "latency_ms": 1840,
    "usage": {"prompt_tokens": 420, "completion_tokens": 96}
  }
}
```

## Configuration

Copy `.env.example` to `.env`. The main values:

| Variable | Default | Notes |
|---|---|---|
| `API_TOKENS` | `dev-token-change-me` | Comma-separated pilot bearer tokens |
| `REQUIRE_AUTH` | `true` | Set `false` only for local smoke tests |
| `LLM_BASE_URL` | `http://127.0.0.1:11434/v1` | Any OpenAI-compatible `/v1` endpoint |
| `LLM_MODEL` | `qwen2.5:1.5b-instruct` | Must be installed on the local runtime |
| `LLM_API_KEY` | `ollama` | Local runtimes often ignore this |
| `LLM_TIMEOUT_S` | `45` | Per-request model timeout |
| `LLM_MAX_TOKENS` | `512` | Enough for the nested customer JSON |
| `STRUCTURED_MODE` | `json_schema` | Falls back to `json_object` then plain JSON |
| `MAX_CONCURRENT` | `2` | Model calls allowed at once |
| `RATE_LIMIT_PER_MINUTE` | `30` | Per token/IP, in-memory for one worker |
| `VERIFICATION_TTL_MINUTES` | `15` | Owner-code lifetime |
| `VERIFICATION_MAX_ATTEMPTS` | `5` | Failed attempts before lockout (ADR-013) |
| `DATA_DIR` | `data` | SQLite visit store location |

## Pointing at a local model

**Ollama**

```bash
ollama serve
ollama pull qwen2.5:1.5b-instruct
# .env
LLM_BASE_URL=http://127.0.0.1:11434/v1
LLM_MODEL=qwen2.5:1.5b-instruct
LLM_API_KEY=ollama
```

**llama.cpp server**

```bash
llama-server -m /path/to/model.gguf --port 8080 --host 127.0.0.1
# .env
LLM_BASE_URL=http://127.0.0.1:8080/v1
LLM_MODEL=local
```

**vLLM**

```bash
vllm serve Qwen/Qwen2.5-1.5B-Instruct --host 127.0.0.1 --port 8000
# .env
LLM_BASE_URL=http://127.0.0.1:8000/v1
LLM_MODEL=Qwen/Qwen2.5-1.5B-Instruct
```

**MLX (Apple Silicon)**

```bash
mlx_lm.server --model mlx-community/Qwen2.5-1.5B-Instruct-4bit --port 8080
# .env
LLM_BASE_URL=http://127.0.0.1:8080/v1
LLM_MODEL=mlx-community/Qwen2.5-1.5B-Instruct-4bit
```

The API does not start or manage the model server. If no model is listening on
the configured URL, `/ready` reports `not_ready` and `/v1/extract` returns
`502`. The `aichatagent` service currently on port 8000 is a different
application and calls a remote OpenAI endpoint; it is not a local LLM server.

## Cloudflare Tunnel

**Quick tunnel (pilot, URL changes on every restart):**

```bash
cloudflared tunnel --url http://127.0.0.1:8010
```

Copy the printed `https://…trycloudflare.com` URL into the Android app's
Settings screen. This is exactly why the app exposes an editable endpoint.

**Named tunnel (production, stable hostname):**

```bash
cloudflared tunnel login
cloudflared tunnel create anita-api
cloudflared tunnel route dns anita-api api.anitamedical.com
```

Use `deploy/cloudflared.yml.example` as the config. Run it as a `launchd`
service so it restarts after a reboot. Keep the API bound to `127.0.0.1`; the
tunnel is the only public path.

Do not put a Cloudflare Access service token in the Android APK. Use a named
tunnel plus app-level bearer auth (or Firebase ID tokens) instead.

## Security notes

- The API binds to `127.0.0.1` by default; do not expose port 8010 on the LAN.
- No OCR text is written to logs. Logs contain request ID, path, status, and
  latency only.
- The pilot auth is a static bearer token. Before a wider rollout, replace
  `app/auth.py` with Firebase Admin ID-token verification and per-employee
  identity.
- Rate limiting is in-process. If you run multiple workers or replicas, move
  the counters to Redis.
- The SQLite store contains customer PII. Set file permissions, back it up, and
  apply the retention policy from the DPDP review.
- Pin the model and prompt version; store both with every extraction so
  accuracy can be compared across releases.

## Tests

```bash
cd backend
source .venv/bin/activate
pytest -q
```

The suite covers health, auth, extraction, input limits, rate limiting, visit
upsert/list, JSON fence parsing, and validation. It also covers the v1 centre
slice: identity, submissions, idempotency, attachments, centre extraction,
matching, proposals, approvals and audit. It uses a fake LLM, so no model server
is needed. Current count: 114 passing.

The v1 tests use an in-memory SQLite database with `StaticPool`; no external
services are required.

`test_contract_parity.py` also runs
`../scripts/check_contract_parity.py`, which compares the generated OpenAPI
schema with the Android data classes in `ApiModels.kt`. If either side adds or
renames a field, the suite fails until both are updated.

## Deploy as a macOS service

The API and tunnel can run under `launchd`:

- `deploy/com.anita.extraction-api.plist.example`
- `deploy/cloudflared.yml.example`

Replace the placeholder paths and `YOUR_USER`, then load the plist with
`launchctl bootstrap gui/$(id -u) <plist>`. Keep the Mac awake (`pmset` or
`caffeinate`) and put it on a UPS if it is the production host.
