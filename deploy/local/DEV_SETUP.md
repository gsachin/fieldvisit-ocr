# One-command development setup

Two entrypoints drive the same setup:

| Host | Entrypoint |
|---|---|
| macOS | `./dev_setup_seed.sh` |
| Linux (Debian/Ubuntu, Fedora) | `./dev_setup_seed.sh` |
| WSL | `./dev_setup_seed.sh` |
| Native Windows 10/11 | `powershell -ExecutionPolicy Bypass -File .\dev_setup_seed.ps1` |

A single Bash script cannot install Docker Desktop and the Android SDK reliably
on native Windows, so Windows uses the PowerShell script. Both scripts perform
the same steps and re-validate each step after it completes.

Windows also has a clean-baseline variant, `dev_setup_seed_v1.ps1`, for testers
who need an empty database (see [Clean-baseline Windows variant](#clean-baseline-windows-variant-v1)).

## What the script does

1. **Checks the machine** — OS, architecture, CPU, memory, free disk, network,
   elevation/WSL availability, and the installed versions of Git, curl, Python,
   Node, Java, Docker, Compose, adb, sdkmanager and psql.
2. **Installs missing prerequisites** — Homebrew on macOS, apt/dnf packages on
   Linux, or winget packages on Windows. Existing tools are upgraded only with
   `--upgrade` / `-Upgrade`.
3. **Installs Docker** — Docker Desktop on macOS and Windows, Docker Engine +
   Compose plugin on Linux. On macOS it starts Docker Desktop and waits for the
   daemon.
4. **Builds and starts the stack** — `docker compose build --pull` and
   `docker compose up -d`, then waits for PostgreSQL, backend and dashboard
   health.
5. **Creates and migrates databases** — the `anita` application database and an
   `anita_test` database; Alembic migrations and reference rows are applied to
   both. The schema is asserted through migration `0054` (columns, indexes,
   check constraints and the `attachments.quotation_id` foreign key).
6. **Seeds demo data** — centres, equipment, tickets, materials, inventory
   movements and pending change requests. `--reset-demo` / `-ResetDemo`
   recreates only the demo rows. The Windows v1 script skips this step entirely.
7. **Seeds one account per role** — `system_admin`, `field_visitor`,
   `reporting_manager`, `master_data_admin`, `inventory_user`, `website_admin`,
   `accounts`. Each dev account receives exactly its single listed role.
8. **Verifies every account** — each account logs in through `/v1/auth/login`
   and must receive HTTP 200 with exactly the expected role.
9. **Installs the Android SDK** — command-line tools, platform-tools, the
   compile SDK and build-tools. It writes `android/local.properties`, exports
   `ANDROID_HOME`/`ANDROID_SDK_ROOT` for the current session and the user, and
   adds the SDK paths to the shell profile or user PATH.
10. **Runs Gradle** — `./gradlew --version` and
    `./gradlew :app:assembleDebug`, which downloads the Gradle distribution,
    plugins and dependencies, then verifies the debug APK exists.

Every phase ends with an explicit validation section. Failures stop the script
with a non-zero exit instead of continuing with a half-configured machine.

## Clean-baseline Windows variant (v1)

`dev_setup_seed_v1.ps1` is a Windows-only variant for testers who need an
empty database. It runs the same prerequisite, Docker, database and Android
steps as `dev_setup_seed.ps1`, but:

- **Never runs `seed-demo`** — no centres, equipment, tickets, materials, stock
  locations, inventory movements, quotations or purchase orders are created.
- **Deletes local data volumes by default** with `docker compose down -v
  --remove-orphans` before building the stack, so each run starts from a clean
  baseline. Pass `-KeepVolumes` to preserve the database and attachment
  volumes; the clean-data validation then fails if any business data exists.
- **Seeds only the seven single-role dev accounts** listed below.
- **Validates the clean baseline**: every non-reference table is checked empty
  in both `anita` and `anita_test`; `anita` must hold 7 roles, 6 service types,
  the default quotation approval rule (`approver_role=accounts`, seeded by
  migration `0052`), 7 users and 7 role links; the report, export, material,
  centre, stock-location and inventory APIs must return 0 rows.

The clean database contains only the 7 roles, 6 service types, the default
quotation approval rule, the 7 dev accounts (one role each) and the
audit/check rows written by account creation and validation.

## Run

macOS / Linux / WSL:

```bash
./dev_setup_seed.sh --check          # report only, no changes
./dev_setup_seed.sh --yes            # install, seed and build
./dev_setup_seed.sh --yes --skip-android
./dev_setup_seed.sh --yes --reset-demo --with-emulator
```

Windows (elevated PowerShell is recommended for Docker Desktop):

```powershell
powershell -ExecutionPolicy Bypass -File .\dev_setup_seed.ps1 -Check
powershell -ExecutionPolicy Bypass -File .\dev_setup_seed.ps1 -Yes
powershell -ExecutionPolicy Bypass -File .\dev_setup_seed.ps1 -Yes -SkipAndroid
powershell -ExecutionPolicy Bypass -File .\dev_setup_seed.ps1 -Yes -ResetDemo -WithEmulator
```

Windows clean baseline (v1; wipes local database and attachment volumes first
unless `-KeepVolumes` is passed):

```powershell
powershell -ExecutionPolicy Bypass -File .\dev_setup_seed_v1.ps1 -Check
powershell -ExecutionPolicy Bypass -File .\dev_setup_seed_v1.ps1 -Yes -SkipAndroid
powershell -ExecutionPolicy Bypass -File .\dev_setup_seed_v1.ps1 -Yes -SkipAndroid -KeepVolumes
```

## Options

| Bash | PowerShell | Meaning |
|---|---|---|
| `--check` | `-Check` | Report only; make no changes |
| `--yes`, `-y` | `-Yes` | Assume yes for install prompts |
| `--upgrade` | `-Upgrade` | Upgrade managed tools already installed |
| `--skip-docker` | `-SkipDocker` | Do not touch Docker, databases or accounts |
| `--skip-android` | `-SkipAndroid` | Do not install or configure Android |
| `--skip-android-build` | `-SkipAndroidBuild` | Configure Android but skip Gradle |
| `--reset-demo` | `-ResetDemo` | Recreate the demo rows only |
| `--with-emulator` | `-WithEmulator` | Install an API 36 image and create an AVD |
| — | `-SkipTunnels` | Dev (ps1 only): do not start/refresh the dev Cloudflare tunnels |
| — | `-KeepVolumes` | Windows v1 only: keep existing database/attachment volumes (v1 wipes them by default) |
| `--help`, `-h` | `Get-Help .\dev_setup_seed.ps1 -Detailed` | Help |

## Independent testing instance

A separate testing copy can run at the same time as this dev stack from
`D:\Guruji\fieldvisit-ocr-testing` (compose project `anita-testing`). It has
its own PostgreSQL container/volume, attachments volume, image tags, env file
and ports, so dev and testing do not interfere:

| Resource | Dev | Testing |
|---|---|---|
| Dashboard | `http://127.0.0.1:3000` | `http://127.0.0.1:3001` |
| Backend | `http://127.0.0.1:18010` | `http://127.0.0.1:18011` |
| PostgreSQL | `127.0.0.1:55432` | `127.0.0.1:55433` |

- `sync_to_testing.ps1` (repo root) copies updated backend, dashboard and base
  compose files into the testing folder. Add `-Rebuild` to also rebuild and
  restart the testing stack; `-DryRun` shows what would change. The testing
  `_testing\` folder (env, compose override, setup script) is never touched.
- `D:\Guruji\fieldvisit-ocr-testing\_testing\setup-testing.ps1` starts,
  validates, resets (`-ResetData`) or loads demo data (`-SeedDemo`) in the
  testing stack. By default the testing database is a clean baseline with the
  seven single-role dev accounts.
- Cloudflare quick tunnels for testing (URLs change per start; stored in
  `_testing\.env`): `_testing\http-tunnels.ps1` exposes the testing dashboard
  (3001 → `PUBLIC_DASHBOARD_URL`) and backend (18011 → `PUBLIC_BACKEND_URL`);
  `_testing\db-tunnel.ps1` exposes testing PostgreSQL (`tcp://127.0.0.1:55433`
  → `DB_TUNNEL_URL`, used by `db-connect.ps1`). Both scripts support
  `-Status`, `-Restart` and `-Stop`.
- `setup-testing.ps1` starts/reuses the testing Cloudflare tunnels
  automatically (dashboard, backend, PostgreSQL) unless `-SkipTunnels` is
  passed; the tunnel scripts reuse any existing tunnel for the same port
  instead of recreating it.
- Full details: `D:\Guruji\fieldvisit-ocr-testing\Testing_Version_Detail.md`.

## Cloudflare tunnels (dev)

`dev_setup_seed.ps1` starts/refreshes three Cloudflare quick tunnels after the
stack is up (skip with `-SkipTunnels`). The URLs are written to
`deploy/local/.env` and printed in the setup summary:

| Service | Local target | Env key (`deploy/local/.env`) |
|---|---|---|
| Dashboard | `http://127.0.0.1:3000` | `PUBLIC_DASHBOARD_URL` |
| Backend API | `http://127.0.0.1:18010` | `PUBLIC_BACKEND_URL` |
| PostgreSQL | `tcp://127.0.0.1:55432` | `DB_TUNNEL_URL` |

Existing tunnels for the same local port are reused, not recreated (including
ones started outside the script). Manage all three with `.\tunnels.ps1`
(start/reuse by default, `-Status`, `-Restart`, `-Stop`), or manage only the
dev PostgreSQL tunnel with `.\db-tunnel.ps1` (`-Status`, `-Restart`, `-Stop`).

`db-connect.ps1` uses `DB_TUNNEL_URL` by default when it is set in
`deploy/local/.env`, so dev SQL runs through the tunnel without extra flags:

```powershell
powershell -ExecutionPolicy Bypass -File .\db-tunnel.ps1            # start/reuse dev DB tunnel; updates DB_TUNNEL_URL
powershell -ExecutionPolicy Bypass -File .\db-tunnel.ps1 -Status
powershell -ExecutionPolicy Bypass -File .\db-connect.ps1 -Sql "SELECT count(*) FROM centres;"
powershell -ExecutionPolicy Bypass -File .\db-connect.ps1 -TunnelUrl "https://<dev-db-tunnel-host>" -Sql "SELECT 1;"
```

Quick-tunnel URLs change on every start and are public/unauthenticated — stop
them with `tunnels.ps1 -Stop` (or `db-tunnel.ps1 -Stop` for the DB tunnel
only) when not needed.

## Dev accounts

These are local development accounts only. Change them before sharing the
database or the stack.

| Role | Phone | Password |
|---|---|---|
| `system_admin` | from `deploy/local/.env` (`SEED_ADMIN_PHONE`) | from `.env` (`SEED_ADMIN_PASSWORD`) |
| `field_visitor` | `+919876543210` | `FieldDevPassw0rd!` |
| `reporting_manager` | `+919700000001` | `ManagerDevPassw0rd!` |
| `master_data_admin` | `+447700900003` | `MasterDataDevPassw0rd!` |
| `inventory_user` | `+447700900004` | `InventoryDevPassw0rd!` |
| `website_admin` | `+447700900005` | `WebsiteDevPassw0rd!` |
| `accounts` | `+447700900006` | `AccountsDevPassw0rd!` |

The `+4477009000xx` numbers are from the UK Ofcom drama range reserved for
fictional use, not real subscribers. The two Indian numbers are the project's
approved synthetic fixtures.

Role accounts are seeded with exactly the single role shown in the table
(`python -m app.cli create-user --role <role>` removes the implicit
`field_visitor` role from self-registration unless it is explicitly requested).
If an older local stack has a dual-role dev account, verify `user.roles` from
login and resync it on the isolated dev stack with `create-user --role <role>`
or reset the stack before role-scoped UAT.

The default `.env.example` admin credentials are:

```text
+919812345678 / LocalDevPassw0rd!
```

## URLs

| Service | URL |
|---|---|
| Dashboard | `http://127.0.0.1:3000` |
| Backend API docs | `http://127.0.0.1:18010/docs` |
| Backend health | `http://127.0.0.1:18010/health` |
| PostgreSQL | `127.0.0.1:55432` — databases `anita` and `anita_test`, user `anita` |
| Android emulator server URL | `http://10.0.2.2:18010` |
| Physical Android device | `adb reverse tcp:18010 tcp:18010`, then `http://127.0.0.1:18010` |

## Run SQL against the databases

`db-connect.ps1` runs psql via Docker using a connection URL/connection string
(no local psql install required). Each environment has its own copy, defaulting
to that environment:

| Environment | Script | Default |
|---|---|---|
| Dev | `.\db-connect.ps1` (repo root) | dev postgres, port 55432 |
| Testing | `D:\Guruji\fieldvisit-ocr-testing\_testing\db-connect.ps1` | testing postgres, port 55433 |

```powershell
# Dev database (default for the dev-repo copy)
powershell -ExecutionPolicy Bypass -File .\db-connect.ps1 -Sql "SELECT count(*) FROM centres;"

# Testing database / anita_test database
powershell -ExecutionPolicy Bypass -File .\db-connect.ps1 -Target testing -Sql "SELECT 1;"
powershell -ExecutionPolicy Bypass -File .\db-connect.ps1 -Target testing -Database anita_test -Sql "SELECT 1;"

# Any server by connection URL / connection string
powershell -ExecutionPolicy Bypass -File .\db-connect.ps1 -Url "postgresql://anita:<password>@127.0.0.1:55432/anita" -Sql "SELECT 1;"
powershell -ExecutionPolicy Bypass -File .\db-connect.ps1 -Url "postgresql+psycopg://anita:<password>@127.0.0.1:55433/anita_test" -Sql "SELECT 1;"

# Run a .sql file, CSV output, or interactive psql (no -Sql/-File)
powershell -ExecutionPolicy Bypass -File .\db-connect.ps1 -File .\query.sql
powershell -ExecutionPolicy Bypass -File .\db-connect.ps1 -Sql "SELECT 1;" -Csv
powershell -ExecutionPolicy Bypass -File .\db-connect.ps1
```

URLs for `127.0.0.1:55432` (dev) and `127.0.0.1:55433` (testing) run psql inside
that stack's postgres container; other hosts use the `postgres:16-alpine` psql
image. `GET`/write SQL, `-File` scripts and psql meta-commands are supported.

### Connection strings and DB connect steps (DEV/TEST ONLY -- never production)

Connection-string generation exists only for the **dev** and **testing**
environments. There is no production target: `-Target` accepts only `dev` or
`testing`, so `-Target prod` is rejected.

| Item | Dev | Testing |
|---|---|---|
| Script | `D:\Guruji\fieldvisit-ocr-local\db-connect.ps1` | `D:\Guruji\fieldvisit-ocr-testing\_testing\db-connect.ps1` |
| DB host/port | `127.0.0.1:55432` | `127.0.0.1:55433` |
| Databases | `anita`, `anita_test` | `anita`, `anita_test` |
| DB user | `anita` | `anita` |
| DB password | `POSTGRES_PASSWORD` in `deploy\local\.env` | `POSTGRES_PASSWORD` in `_testing\.env` |
| Tunnel env key | `DB_TUNNEL_URL` in `deploy\local\.env` | `DB_TUNNEL_URL` in `_testing\.env` |

**Step 1 - Start the stack and DB tunnel (safe to re-run; reuses an existing tunnel):**

```powershell
# Dev
powershell -ExecutionPolicy Bypass -File .\db-tunnel.ps1
# Testing (from D:\Guruji\fieldvisit-ocr-testing\_testing)
powershell -ExecutionPolicy Bypass -File .\db-tunnel.ps1
```

`db-tunnel.ps1` starts `cloudflared tunnel --url tcp://127.0.0.1:<55432|55433>`,
stores the generated URL as `DB_TUNNEL_URL` in that env's `.env`, and does not
recreate a tunnel that is already running for the same port.

**Step 2 - Generate the connection strings (DB user, password, URIs, steps):**

```powershell
# Dev
powershell -ExecutionPolicy Bypass -File .\db-connect.ps1 -ShowConnectionString
powershell -ExecutionPolicy Bypass -File .\db-connect.ps1 -ShowConnectionString -Database anita_test

# Testing (from _testing)
powershell -ExecutionPolicy Bypass -File .\db-connect.ps1 -ShowConnectionString
powershell -ExecutionPolicy Bypass -File .\db-connect.ps1 -ShowConnectionString -Database anita_test
```

Example of what is printed (dev; real password is read from the env `.env`):

```text
================ DEV ENVIRONMENT ONLY -- NEVER FOR PRODUCTION ================
DB host/port:   127.0.0.1:55432  (local Docker container)
DB name:        anita
DB user:        anita
DB password:    <POSTGRES_PASSWORD from deploy/local/.env>

Connection strings (local container):
  PostgreSQL URI : postgresql://anita:<password>@127.0.0.1:55432/anita
  SQLAlchemy     : postgresql+psycopg://anita:<password>@127.0.0.1:55432/anita

Connection string via Cloudflare DB tunnel (remote):
  Tunnel URL     : https://<tunnel-host>.trycloudflare.com
  PostgreSQL URI : postgresql://anita:<password>@<tunnel-host>.trycloudflare.com/anita
  Manual bridge  : cloudflared access tcp --hostname <tunnel-host>.trycloudflare.com --url 127.0.0.1:15432
  Then connect   : postgresql://anita:<password>@127.0.0.1:15432/anita
```

**Step 3 - Run SQL through the tunnel (default when `DB_TUNNEL_URL` is set):**

```powershell
powershell -ExecutionPolicy Bypass -File .\db-connect.ps1 -Sql "SELECT count(*) FROM centres;"
powershell -ExecutionPolicy Bypass -File .\db-connect.ps1 -Database anita_test -Sql "SELECT 1;"
```

**Step 4 - Run SQL locally without the tunnel (explicit URL):**

```powershell
powershell -ExecutionPolicy Bypass -File .\db-connect.ps1 -Url "postgresql://anita:<password>@127.0.0.1:55432/anita" -Sql "SELECT 1;"
```

**Step 5 - Use psql or a DB tool through the tunnel manually:**

```powershell
cloudflared access tcp --hostname <tunnel-host>.trycloudflare.com --url 127.0.0.1:15432
# then in the DB tool / psql:
# postgresql://anita:<password>@127.0.0.1:15432/anita
```

**Step 6 - From another machine (requires `cloudflared` installed):**

```powershell
powershell -ExecutionPolicy Bypass -File db-connect.ps1 -TunnelUrl "https://<tunnel-host>.trycloudflare.com" -Url "postgresql://anita:<password>@tunnel/anita" -Sql "SELECT 1;"
```

The setup summary also prints the DB user, password and connection strings in
the **Database connection (DEV ONLY -- NEVER PROD)** block for dev and
**Database connection (TESTING ONLY -- NEVER PROD)** for testing.

> **DEV/TEST ONLY:** these credentials and connection strings must never be
> used for production.

Remote / Cloudflare tunnel connections:

```powershell
# Cloudflare tunnel exposing PostgreSQL over TCP/Access (local cloudflared access tcp listener)
powershell -ExecutionPolicy Bypass -File .\db-connect.ps1 -TunnelUrl "https://db-tunnel.example.com" -Sql "SELECT 1;"
powershell -ExecutionPolicy Bypass -File .\db-connect.ps1 -TunnelUrl "https://db-tunnel.example.com" -ServiceTokenId $env:CF_ACCESS_CLIENT_ID -ServiceTokenSecret $env:CF_ACCESS_CLIENT_SECRET -Sql "SELECT 1;"

# Direct remote PostgreSQL server
powershell -ExecutionPolicy Bypass -File .\db-connect.ps1 -Url "postgresql://anita:<password>@db.example.com:5432/anita" -Sql "SELECT 1;"
```

Set `DB_TUNNEL_URL=https://<host>` in the environment's `.env` to make the
tunnel the default instead of localhost. Cloudflare quick tunnels with an
**HTTP** origin (`cloudflared tunnel --url http://...`) only forward HTTP; for
PostgreSQL use a **TCP** quick tunnel (`cloudflared tunnel --url
tcp://127.0.0.1:55433`) or a named/Access tunnel. The testing instance's
tunnel is managed by `_testing\db-tunnel.ps1` (start / `-Status` / `-Restart`
/ `-Stop`), which updates `DB_TUNNEL_URL` in `_testing\.env` automatically.

## Delta behavior on reruns

The scripts do not rebuild or reinstall everything on every run:

- **Tools** are installed only when missing. `--upgrade` / `-Upgrade` upgrades
  the managed tools that are already installed.
- **Docker images**: `postgres:16-alpine` is pulled only when absent (or when
  upgrading). `docker compose build` uses the layer cache, so only changed
  source layers rebuild. `--upgrade` also pulls updated base images.
- **Databases** are created only when absent. Alembic `upgrade head` runs on
  both `anita` and `anita_test`, applying only pending migrations; the script
  reports the before/after revision. `anita_test` receives the schema,
  reference rows and the bootstrap admin, but no demo rows or role-dev accounts;
  it is intended for integration tests that need a separate database.
- **Demo rows** are checked first. `seed-demo` runs only when a seed count is
  below the expected minimum; `--reset-demo` recreates only the demo rows. The
  Windows v1 script never seeds demo rows and wipes data volumes by default
  unless `-KeepVolumes` is passed.
- **Schema checks** assert migrations through `0054` (columns, unique and
  non-unique indexes, check constraints and the `attachments.quotation_id`
  foreign key) in both `anita` and `anita_test`.
- **Dev accounts** are checked by logging in and confirming the account holds
  exactly the one expected role. An account is created or repaired only when
  the login fails or the role set does not match; valid accounts are left
  untouched.
- **Android SDK packages** are checked on disk. Only missing platform-tools,
  platform and build-tools packages are downloaded. The emulator and system
  image are handled the same way with `--with-emulator`.
- **Gradle** runs incrementally; the wrapper and dependencies are reused.

## Idempotency and safety

- `.env` is created only when missing; an existing file is never overwritten.
- Demo seeding is idempotent and `--reset-demo` deletes only demo rows.
- Account seeding updates the password and ensures exactly the single
  requested role, so reruns restore the documented credentials.
- `dev_setup_seed.sh` and `dev_setup_seed.ps1` never delete Docker volumes. To
  reset the whole stack manually:
  `docker compose --env-file deploy/local/.env -f deploy/local/docker-compose.dev.yml down -v`.
  The Windows v1 script (`dev_setup_seed_v1.ps1`) deletes the database and
  attachment volumes by default (`down -v --remove-orphans`) unless
  `-KeepVolumes` is passed.
- Existing shell profile content is preserved; only the marked
  `# >>> anita dev env >>>` block is replaced.
- Existing `android/local.properties` keys are preserved; only `sdk.dir` is
  replaced.
- The script installs missing tools and leaves installed tools alone unless
  `--upgrade` / `-Upgrade` is passed.

## Host notes

### macOS

- Homebrew is installed if missing. Xcode Command Line Tools must already be
  present (`xcode-select --install`).
- Docker Desktop is installed with `brew install --cask docker` and started.
- Docker Desktop licensing is the organisation's responsibility.

### Linux and WSL

- Debian/Ubuntu and Fedora are supported. The script installs Docker Engine and
  the Compose plugin from Docker's repository.
- `sudo` is required for package and Docker installation. Adding the user to
  the `docker` group takes effect after a new login; the current run may use
  `sudo docker`.
- For WSL, Docker Desktop's WSL integration is the recommended path. A Docker
  Engine installed inside the distro also works where systemd is available.

### Windows

- Windows 10 2004+ or Windows 11, PowerShell 5.1+, winget and WSL2.
- Run PowerShell as Administrator for the Docker Desktop install. Docker may
  require a reboot or a new shell after WSL2 is enabled.
- If scripts are blocked, use `-ExecutionPolicy Bypass` as shown above.
- Java, Git, Python, Node, jq, Docker Desktop and the Android command-line
  tools are installed with winget. The Android SDK is placed under
  `%LOCALAPPDATA%\Android\Sdk` unless `ANDROID_HOME` is already set.

## Troubleshooting

| Symptom | Fix |
|---|---|
| Docker daemon not ready | Start Docker Desktop, wait for “Engine running”, re-run |
| Windows asks for WSL2/reboot | Complete the WSL2 install, reboot, re-run |
| `sdkmanager` fails | Confirm Java 17+ (`java -version`) and re-run |
| `/ready` returns 503 | Start the host Ollama model or point `LLM_BASE_URL` elsewhere |
| Android cannot reach the backend | Emulator: `http://10.0.2.2:18010`; device: `adb reverse tcp:18010 tcp:18010` |
| Gradle build runs out of disk | Free space; the SDK, Gradle cache and Docker images need roughly 15–20 GB |
| Docker commands need sudo on Linux | Log out and back in after the `docker` group change, or re-run |

This stack is development-only: HTTP, development credentials, a signature-only
AV scanner and a host Ollama dependency. It is local readiness evidence, not a
staging deployment and not a Gate 0 closure.
