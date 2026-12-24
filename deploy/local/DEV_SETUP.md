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
   both.
6. **Seeds demo data** — centres, equipment, tickets, materials, inventory
   movements and pending change requests. `--reset-demo` recreates only the
   demo rows.
7. **Seeds one account per role** — `system_admin`, `field_visitor`,
   `reporting_manager`, `master_data_admin`, `inventory_user`, `website_admin`.
8. **Verifies every account** — each account logs in through `/v1/auth/login`
   and must receive HTTP 200.
9. **Installs the Android SDK** — command-line tools, platform-tools, the
   compile SDK and build-tools. It writes `android/local.properties`, exports
   `ANDROID_HOME`/`ANDROID_SDK_ROOT` for the current session and the user, and
   adds the SDK paths to the shell profile or user PATH.
10. **Runs Gradle** — `./gradlew --version` and
    `./gradlew :app:assembleDebug`, which downloads the Gradle distribution,
    plugins and dependencies, then verifies the debug APK exists.

Every phase ends with an explicit validation section. Failures stop the script
with a non-zero exit instead of continuing with a half-configured machine.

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
| `--help`, `-h` | `Get-Help .\dev_setup_seed.ps1 -Detailed` | Help |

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
  below the expected minimum; `--reset-demo` recreates only the demo rows.
- **Dev accounts** are checked by logging in and confirming the role. An
  account is created or repaired only when the login fails or the role is
  missing; valid accounts are left untouched.
- **Android SDK packages** are checked on disk. Only missing platform-tools,
  platform and build-tools packages are downloaded. The emulator and system
  image are handled the same way with `--with-emulator`.
- **Gradle** runs incrementally; the wrapper and dependencies are reused.

## Idempotency and safety

- `.env` is created only when missing; an existing file is never overwritten.
- Demo seeding is idempotent and `--reset-demo` deletes only demo rows.
- Account seeding updates the password and ensures the role, so reruns
  restore the documented credentials.
- Docker volumes are never deleted by the script. To reset the whole stack:
  `docker compose --env-file deploy/local/.env -f deploy/local/docker-compose.dev.yml down -v`.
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
