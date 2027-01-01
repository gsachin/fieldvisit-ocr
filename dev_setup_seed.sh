#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# Anita Field Service - dev machine setup, Docker stack, database seed and
# Android toolchain bootstrap for macOS, Linux and WSL.
#
# Native Windows: run dev_setup_seed.ps1 from an elevated PowerShell instead.
#
# The script is idempotent. It installs only missing prerequisites by default;
# pass --upgrade to upgrade the tools it manages. It never deletes database
# volumes unless you run `docker compose ... down -v` yourself.
# ---------------------------------------------------------------------------
set -Eeuo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
COMPOSE_DIR="$ROOT_DIR/deploy/local"
COMPOSE_FILE="$COMPOSE_DIR/docker-compose.dev.yml"
ENV_FILE="$COMPOSE_DIR/.env"
ANDROID_DIR="$ROOT_DIR/android"
BACKEND_DIR="$ROOT_DIR/backend"
BACKEND_VENV="$BACKEND_DIR/.venv"
BACKEND_VENV_PYTHON="$BACKEND_VENV/bin/python"
BACKEND_REQUIREMENTS="$BACKEND_DIR/requirements-dev.txt"
ANDROID_CMDLINE_TOOLS_VERSION="${ANITA_CMDLINE_TOOLS_VERSION:-11076708}"

# Optional public URL for the dev backend, e.g. a cloudflared quick tunnel.
# Override with ANITA_PUBLIC_URL. Quick-tunnel URLs change on every restart.
PUBLIC_TUNNEL_URL="${ANITA_PUBLIC_URL:-https://hill-inner-designer-interest.trycloudflare.com}"
PUBLIC_TUNNEL_URL="${PUBLIC_TUNNEL_URL%/}"

CHECK_ONLY=0
ASSUME_YES=0
UPGRADE=0
SKIP_DOCKER=0
SKIP_ANDROID=0
SKIP_ANDROID_BUILD=0
RESET_DEMO=0
WITH_EMULATOR=0

DOCKER_PREFIX=""
SDKMANAGER=""
JAVA_HOME_DETECTED=""
COMPILE_SDK=36

# Dev-only accounts created by this script (never use outside a dev machine).
FIELD_PHONE="+919876543210"
FIELD_PASSWORD="FieldDevPassw0rd!"
MANAGER_PHONE="+919700000001"
MANAGER_PASSWORD="ManagerDevPassw0rd!"
MASTER_PHONE="+447700900003"          # Ofcom drama range, not a real subscriber
MASTER_PASSWORD="MasterDataDevPassw0rd!"
INVENTORY_PHONE="+447700900004"        # Ofcom drama range
INVENTORY_PASSWORD="InventoryDevPassw0rd!"
WEBSITE_PHONE="+447700900005"          # Ofcom drama range
WEBSITE_PASSWORD="WebsiteDevPassw0rd!"
ACCOUNTS_PHONE="+447700900006"         # Ofcom drama range
ACCOUNTS_PASSWORD="AccountsDevPassw0rd!"

if [ -t 1 ]; then
  BOLD="$(printf '\033[1m')"
  GREEN="$(printf '\033[32m')"
  YELLOW="$(printf '\033[33m')"
  RED="$(printf '\033[31m')"
  RESET="$(printf '\033[0m')"
else
  BOLD=""; GREEN=""; YELLOW=""; RED=""; RESET=""
fi

trap 'code=$?; if [ "$code" -ne 0 ]; then printf "\n%s[FAILED]%s exit %s\n" "$RED" "$RESET" "$code" >&2; fi' ERR

section() { printf '\n%s== %s ==%s\n' "$BOLD" "$*" "$RESET"; }
info()    { printf '%s[ok]%s %s\n' "$GREEN" "$RESET" "$*"; }
warn()    { printf '%s[warn]%s %s\n' "$YELLOW" "$RESET" "$*"; }
die()     { printf '%s[error]%s %s\n' "$RED" "$RESET" "$*" >&2; exit 1; }
have()    { command -v "$1" >/dev/null 2>&1; }

usage() {
  cat <<'EOF'
Usage: ./dev_setup_seed.sh [options]

Checks the machine, installs missing prerequisites, starts the local Docker
stack, creates and seeds the databases and dev users, then sets up the Android
SDK and downloads Gradle dependencies.

Options:
  --check                Report only; make no changes.
  --yes, -y              Assume "yes" for install prompts.
  --upgrade              Upgrade tools that are already installed.
  --skip-docker          Do not touch Docker, databases or accounts.
  --skip-android         Do not install or configure the Android SDK.
  --skip-android-build   Configure Android but do not run gradlew assemble.
  --reset-demo           Recreate the demo rows (demo rows only).
  --with-emulator        Install an API 36 emulator image and create an AVD.
  -h, --help             Show this help.

Supported:
  macOS (Homebrew), Debian/Ubuntu and Fedora Linux, and WSL.
  Native Windows: run dev_setup_seed.ps1 (PowerShell 5.1+).

Examples:
  ./dev_setup_seed.sh --check
  ./dev_setup_seed.sh --yes
  ./dev_setup_seed.sh --yes --skip-android
  ./dev_setup_seed.sh --yes --reset-demo --with-emulator
EOF
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --check) CHECK_ONLY=1 ;;
    --yes|-y) ASSUME_YES=1 ;;
    --upgrade) UPGRADE=1 ;;
    --skip-docker) SKIP_DOCKER=1 ;;
    --skip-android) SKIP_ANDROID=1 ;;
    --skip-android-build) SKIP_ANDROID_BUILD=1 ;;
    --reset-demo) RESET_DEMO=1 ;;
    --with-emulator) WITH_EMULATOR=1 ;;
    -h|--help) usage; exit 0 ;;
    *) die "Unknown option: $1 (use --help)" ;;
  esac
  shift
done

confirm() {
  if [ "$ASSUME_YES" -eq 1 ]; then
    return 0
  fi
  if [ ! -t 0 ]; then
    die "This step needs confirmation. Re-run with --yes."
  fi
  printf '%s [y/N] ' "$1"
  read -r answer
  case "$answer" in
    y|Y|yes|YES) return 0 ;;
    *) return 1 ;;
  esac
}

run() {
  printf '+ %s\n' "$*"
  if [ "$CHECK_ONLY" -eq 1 ]; then
    return 0
  fi
  "$@"
}

detect_platform() {
  case "$(uname -s)" in
    Darwin) OS="macos" ;;
    Linux)
      if grep -qiE '(microsoft|wsl)' /proc/version 2>/dev/null; then
        OS="wsl"
      else
        OS="linux"
      fi
      ;;
    MINGW*|MSYS*|CYGWIN*)
      die "Native Windows detected. Run: powershell -ExecutionPolicy Bypass -File .\\dev_setup_seed.ps1"
      ;;
    *)
      die "Unsupported OS: $(uname -s). Supported: macOS, Linux, WSL, native Windows via .ps1."
      ;;
  esac
  ARCH="$(uname -m)"
}

cpu_count() {
  if [ "$OS" = "macos" ]; then
    sysctl -n hw.ncpu 2>/dev/null || echo "unknown"
  elif have nproc; then
    nproc
  else
    getconf _NPROCESSORS_ONLN 2>/dev/null || echo "unknown"
  fi
}

memory_gb() {
  if [ "$OS" = "macos" ]; then
    local bytes
    bytes="$(sysctl -n hw.memsize 2>/dev/null || echo 0)"
    echo $((bytes / 1024 / 1024 / 1024))
  else
    local kb
    kb="$(awk '/MemTotal/ {print $2}' /proc/meminfo 2>/dev/null || echo 0)"
    echo $((kb / 1024 / 1024))
  fi
}

machine_report() {
  section "Machine"
  printf 'Host:       %s\n' "$(hostname)"
  printf 'User:       %s\n' "${USER:-unknown}"
  printf 'OS:         %s (%s)\n' "$OS" "$(uname -r)"
  printf 'Arch:       %s\n' "$ARCH"
  printf 'CPU cores:  %s\n' "$(cpu_count)"
  printf 'Memory:     %s GB\n' "$(memory_gb)"
  if [ "$OS" = "macos" ]; then
    printf 'macOS:      %s\n' "$(sw_vers -productVersion 2>/dev/null || echo unknown)"
    if xcode-select -p >/dev/null 2>&1; then
      info "Xcode Command Line Tools: $(xcode-select -p)"
    else
      warn "Xcode Command Line Tools not found (xcode-select --install)."
    fi
  else
    if [ -r /etc/os-release ]; then
      # shellcheck disable=SC1091
      . /etc/os-release
      printf 'Distro:     %s\n' "${PRETTY_NAME:-unknown}"
    fi
    if [ "$OS" = "wsl" ]; then
      printf 'WSL:        %s\n' "${WSL_DISTRO_NAME:-yes}"
    fi
  fi
  printf 'Repo:       %s\n' "$ROOT_DIR"
  printf 'Disk free:  %s\n' "$(df -Pk "$ROOT_DIR" | awk 'NR==2 {printf "%.1f GB", $4/1024/1024}')"
  local free_kb
  free_kb="$(df -Pk "$ROOT_DIR" | awk 'NR==2 {print $4}')"
  if [ "${free_kb:-0}" -lt 20971520 ]; then
    warn "Less than 20 GB free. Docker images, the Android SDK and Gradle caches may not fit."
  fi
  if curl -fsI --max-time 10 https://github.com >/dev/null 2>&1; then
    info "Network: github.com reachable"
  else
    warn "Network check failed. Installs and image pulls may fail."
  fi
}

tool_version() {
  case "$1" in
    git) git --version 2>/dev/null | head -1 ;;
    curl) curl --version 2>/dev/null | head -1 ;;
    python3) python3 --version 2>/dev/null ;;
    node) node --version 2>/dev/null ;;
    npm) npm --version 2>/dev/null | sed 's/^/v/' ;;
    java) java -version 2>&1 | head -1 ;;
    docker) docker --version 2>/dev/null ;;
    adb) adb version 2>/dev/null | head -1 ;;
    sdkmanager) "$SDKMANAGER" --version 2>/dev/null | head -1 ;;
    psql) psql --version 2>/dev/null ;;
    *) echo "" ;;
  esac
}

software_report() {
  section "Installed software (relevant to this repo)"
  SDKMANAGER="$(find_sdkmanager || true)"
  printf '%-14s %-48s %s\n' "Tool" "Path" "Version"
  printf '%-14s %-48s %s\n' "----" "----" "-------"
  local cmd path version
  for cmd in git curl python3 node npm java docker adb sdkmanager psql; do
    if [ "$cmd" = "sdkmanager" ] && [ -n "$SDKMANAGER" ]; then
      printf '%-14s %-48s %s\n' "$cmd" "$SDKMANAGER" "present"
    elif have "$cmd"; then
      path="$(command -v "$cmd")"
      version="$(tool_version "$cmd" | tr -d '\r')"
      printf '%-14s %-48s %s\n' "$cmd" "$path" "$version"
    else
      printf '%-14s %-48s %s\n' "$cmd" "-" "MISSING"
    fi
  done
  if have docker && docker compose version >/dev/null 2>&1; then
    printf '%-14s %-48s %s\n' "docker compose" "docker compose" "$(docker compose version 2>/dev/null | head -1)"
  else
    printf '%-14s %-48s %s\n' "docker compose" "-" "MISSING"
  fi
  if have brew; then
    printf '%-14s %-48s %s\n' "homebrew" "$(command -v brew)" "$(brew --version 2>/dev/null | head -1)"
  fi
}

find_sdkmanager() {
  local candidate
  for candidate in \
    "${ANDROID_HOME:-}/cmdline-tools/latest/bin/sdkmanager" \
    "${ANDROID_HOME:-}/cmdline-tools/bin/sdkmanager" \
    "$HOME/Library/Android/sdk/cmdline-tools/latest/bin/sdkmanager" \
    "$HOME/Android/Sdk/cmdline-tools/latest/bin/sdkmanager"; do
    if [ -n "$candidate" ] && [ -x "$candidate" ]; then
      printf '%s' "$candidate"
      return 0
    fi
  done
  if have sdkmanager; then
    command -v sdkmanager
    return 0
  fi
  return 1
}

check_readiness() {
  section "Readiness"
  if [ -f "$ENV_FILE" ]; then
    info "deploy/local/.env exists"
  else
    warn "deploy/local/.env will be created from .env.example"
  fi
  if [ -f "$ANDROID_DIR/gradlew" ]; then
    info "Android Gradle wrapper present"
  else
    warn "android/gradlew is missing"
  fi
  if [ -x "$ANDROID_DIR/gradlew" ]; then
    info "android/gradlew is executable"
  fi
  if [ -f "$ANDROID_DIR/local.properties" ]; then
    printf 'local.properties: %s\n' "$(tr '\n' ' ' < "$ANDROID_DIR/local.properties")"
  fi
  if [ -x "$BACKEND_VENV_PYTHON" ]; then
    info "backend/.venv present"
  else
    warn "backend/.venv is missing; run without --check to create it"
  fi
  if have docker; then
    if docker info >/dev/null 2>&1; then
      info "Docker daemon reachable"
    elif sudo -n docker info >/dev/null 2>&1; then
      info "Docker daemon reachable with sudo"
    else
      warn "Docker installed but the daemon is not reachable"
    fi
  else
    warn "Docker is not installed"
  fi
  SDKMANAGER="$(find_sdkmanager || true)"
  if [ -n "$SDKMANAGER" ]; then
    info "sdkmanager: $SDKMANAGER"
  else
    warn "sdkmanager not found; the script will download the Android command-line tools"
  fi
  section "Check complete"
  printf 'No changes were made. Run without --check to install and seed.\n'
}

ensure_xcode_clt() {
  if xcode-select -p >/dev/null 2>&1; then
    return 0
  fi
  warn "Xcode Command Line Tools are required for Homebrew and the Android build."
  warn "Run: xcode-select --install"
  die "Re-run this script after the Command Line Tools finish installing."
}

ensure_homebrew() {
  if have brew; then
    info "Homebrew already installed"
    return 0
  fi
  warn "Homebrew is required to install the macOS prerequisites."
  if ! confirm "Install Homebrew now?"; then
    die "Homebrew is required. Install it from https://brew.sh and re-run."
  fi
  run env NONINTERACTIVE=1 /bin/bash -c \
    "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
  if [ -x /opt/homebrew/bin/brew ]; then
    eval "$(/opt/homebrew/bin/brew shellenv)"
  elif [ -x /usr/local/bin/brew ]; then
    eval "$(/usr/local/bin/brew shellenv)"
  else
    die "Homebrew installation did not produce a brew executable."
  fi
}

brew_ensure_formula() {
  local name="$1"
  if brew list --formula "$name" >/dev/null 2>&1; then
    if [ "$UPGRADE" -eq 1 ] && [ -n "$(brew outdated --formula "$name" 2>/dev/null)" ]; then
      run brew upgrade "$name"
    else
      info "$name already installed"
    fi
  else
    run brew install "$name"
  fi
}

brew_ensure_cask() {
  local name="$1"
  if brew list --cask "$name" >/dev/null 2>&1; then
    if [ "$UPGRADE" -eq 1 ] && [ -n "$(brew outdated --cask "$name" 2>/dev/null)" ]; then
      run brew upgrade --cask "$name"
    else
      info "$name already installed"
    fi
  else
    run brew install --cask "$name"
  fi
}

ensure_mac_tool() {
  local formula="$1" command_name="$2"
  if have "$command_name"; then
    if [ "$UPGRADE" -eq 1 ] &&
       brew list --formula "$formula" >/dev/null 2>&1 &&
       [ -n "$(brew outdated --formula "$formula" 2>/dev/null)" ]; then
      run brew upgrade "$formula"
    else
      info "$command_name already installed at $(command -v "$command_name")"
    fi
  else
    brew_ensure_formula "$formula"
  fi
}

install_base_prereqs() {
  section "Base prerequisites"
  if [ "$OS" = "macos" ]; then
    ensure_xcode_clt
    ensure_homebrew
    ensure_mac_tool git git
    ensure_mac_tool curl curl
    ensure_mac_tool jq jq
    ensure_mac_tool node node
    if ! have python3; then
      brew_ensure_formula python
    fi
  elif have apt-get; then
    run sudo apt-get update
    run sudo apt-get install -y git curl jq unzip python3 ca-certificates
    if ! have node; then
      run sudo apt-get install -y nodejs npm
    fi
  elif have dnf; then
    run sudo dnf install -y git curl jq unzip python3
    if ! have node; then
      run sudo dnf install -y nodejs npm
    fi
  else
    die "No supported package manager found (expected brew, apt-get or dnf)."
  fi
  if ! have python3; then
    die "python3 is required to build request bodies and verify logins."
  fi
}

validate_base_prereqs() {
  section "Validate base prerequisites"
  local cmd missing=0
  for cmd in git curl python3; do
    if have "$cmd"; then
      info "$cmd: $(tool_version "$cmd" | head -1)"
    else
      warn "$cmd is still missing"
      missing=1
    fi
  done
  [ "$missing" -eq 0 ] || die "Base prerequisites are incomplete."
  if have node; then
    info "node: $(tool_version node)"
  else
    warn "node/npm is missing; host dashboard development will not work (Docker still builds it)."
  fi
  if have jq; then
    info "jq: $(jq --version 2>/dev/null)"
  fi
}

initialize_backend_venv() {
  # Host-side test environment. The Docker stack has its own Python image;
  # this venv is what runs `backend/.venv/bin/python -m pytest tests`.
  section "Backend virtualenv"
  if [ ! -x "$BACKEND_VENV_PYTHON" ]; then
    info "Creating backend/.venv"
    if ! python3 -m venv "$BACKEND_VENV" || [ ! -x "$BACKEND_VENV_PYTHON" ]; then
      die "Failed to create backend/.venv with python3. Delete a partial .venv and retry."
    fi
  else
    info "backend/.venv already exists"
  fi

  info "Installing backend requirements-dev.txt"
  "$BACKEND_VENV_PYTHON" -m pip install --disable-pip-version-check -q -r "$BACKEND_REQUIREMENTS" \
    || die "Failed to install backend/requirements-dev.txt into backend/.venv."
  "$BACKEND_VENV_PYTHON" -m pytest --version >/dev/null 2>&1 \
    || die "pytest is not runnable in backend/.venv after installation."
  info "backend/.venv is ready for pytest"
}

java_major() {
  java -version 2>&1 | awk -F'"' '/version/ {print $2}' | awk -F. '{
    if ($1 == "1") print $2; else print $1
  }'
}

set_java_home() {
  if [ "$OS" = "macos" ] && [ -x /usr/libexec/java_home ]; then
    JAVA_HOME_DETECTED="$(/usr/libexec/java_home -v 17 2>/dev/null || /usr/libexec/java_home 2>/dev/null || true)"
  elif have java; then
    local java_bin
    java_bin="$(command -v java)"
    JAVA_HOME_DETECTED="$(cd "$(dirname "$java_bin")/.." && pwd)"
  fi
  if [ -n "$JAVA_HOME_DETECTED" ]; then
    export JAVA_HOME="$JAVA_HOME_DETECTED"
    info "JAVA_HOME=$JAVA_HOME"
  fi
}

ensure_java() {
  section "Java 17+"
  local major="0"
  if have java; then
    major="$(java_major || echo 0)"
  fi
  if [ "${major:-0}" -ge 17 ] 2>/dev/null; then
    info "Java $major already installed"
    set_java_home
    return 0
  fi
  warn "Java 17 or newer is required for the Android build."
  if [ "$OS" = "macos" ]; then
    brew_ensure_cask temurin@17
  elif have apt-get; then
    run sudo apt-get install -y openjdk-17-jdk
  elif have dnf; then
    run sudo dnf install -y java-17-openjdk-devel
  else
    die "Install JDK 17 manually and re-run."
  fi
  set_java_home
}

validate_java() {
  section "Validate Java"
  have java || die "java is not on PATH after installation."
  local major
  major="$(java_major || true)"
  if [ "${major:-0}" -lt 17 ] 2>/dev/null; then
    die "Java 17+ is required; found major version ${major:-unknown}."
  fi
  info "Java major version $major"
  set_java_home
  if [ -n "$JAVA_HOME_DETECTED" ] && [ -x "$JAVA_HOME_DETECTED/bin/java" ]; then
    info "JAVA_HOME points at a working JDK"
  else
    warn "JAVA_HOME could not be resolved; Gradle may still find java on PATH."
  fi
}

install_docker_linux() {
  section "Docker Engine (Linux)"
  if have apt-get; then
    run sudo apt-get update
    run sudo apt-get install -y ca-certificates curl gnupg
    run sudo install -m 0755 -d /etc/apt/keyrings
    if [ ! -f /etc/apt/keyrings/docker.gpg ]; then
      curl -fsSL "https://download.docker.com/linux/${ID:-ubuntu}/gpg" \
        | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
      sudo chmod a+r /etc/apt/keyrings/docker.gpg
    fi
    if [ ! -f /etc/apt/sources.list.d/docker.list ]; then
      printf 'deb [arch=%s signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/%s %s stable\n' \
        "$(dpkg --print-architecture)" "${ID:-ubuntu}" "${VERSION_CODENAME:-stable}" \
        | sudo tee /etc/apt/sources.list.d/docker.list >/dev/null
    fi
    run sudo apt-get update
    run sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  elif have dnf; then
    run sudo dnf -y install dnf-plugins-core
    run sudo dnf config-manager --add-repo https://download.docker.com/linux/fedora/docker-ce.repo
    run sudo dnf install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  else
    die "Install Docker Engine and the Compose plugin manually, then re-run."
  fi
  run sudo usermod -aG docker "${USER:-$(id -un)}"
  if have systemctl; then
    run sudo systemctl enable --now docker
  elif have service; then
    run sudo service docker start
  fi
  warn "Docker group membership applies after a new login. This run may use sudo."
}

docker_cmd() {
  if [ -n "$DOCKER_PREFIX" ]; then
    # shellcheck disable=SC2086
    $DOCKER_PREFIX docker "$@"
  else
    docker "$@"
  fi
}

wait_for_docker() {
  local i=0
  while [ "$i" -lt 60 ]; do
    if docker_cmd info >/dev/null 2>&1; then
      info "Docker daemon ready"
      return 0
    fi
    i=$((i + 1))
    sleep 3
  done
  return 1
}

ensure_docker() {
  section "Docker"
  if [ "$OS" = "macos" ]; then
    if ! have docker; then
      warn "Docker Desktop is required to run the local stack."
      if ! confirm "Install Docker Desktop with Homebrew?"; then
        die "Install Docker Desktop from https://www.docker.com/products/docker-desktop/ and re-run."
      fi
      brew_ensure_cask docker
    fi
    if ! docker info >/dev/null 2>&1; then
      info "Starting Docker Desktop..."
      open -a Docker >/dev/null 2>&1 || die "Could not start Docker Desktop. Start it manually and re-run."
      if ! wait_for_docker; then
        die "Docker daemon did not become ready. Open Docker Desktop and re-run."
      fi
    fi
  else
    if ! have docker; then
      install_docker_linux
    fi
    if ! docker info >/dev/null 2>&1; then
      if have systemctl; then
        sudo systemctl enable --now docker >/dev/null 2>&1 || true
      elif have service; then
        sudo service docker start >/dev/null 2>&1 || true
      fi
      if ! docker info >/dev/null 2>&1; then
        if sudo docker info >/dev/null 2>&1; then
          DOCKER_PREFIX="sudo"
          warn "Using sudo for Docker commands until the docker group is active."
        fi
      fi
    fi
    if ! docker_cmd info >/dev/null 2>&1; then
      die "Docker daemon is not reachable. Start Docker (or Docker Desktop for WSL) and re-run."
    fi
  fi
  if ! docker_cmd compose version >/dev/null 2>&1; then
    die "Docker Compose v2 is required. Install the Compose plugin and re-run."
  fi
  info "Docker Compose available"
}

validate_docker() {
  section "Validate Docker"
  docker_cmd info >/dev/null 2>&1 || die "Docker daemon check failed after setup."
  local compose_version
  compose_version="$(docker_cmd compose version 2>/dev/null | head -1)"
  [ -n "$compose_version" ] || die "Docker Compose check failed after setup."
  info "$compose_version"
  if docker_cmd image inspect postgres:16-alpine >/dev/null 2>&1; then
    info "postgres:16-alpine image present"
  else
    warn "postgres:16-alpine not present yet; the stack build will pull it."
  fi
}

download_android_cmdline_tools() {
  local os_tag zip_name url tmpdir
  case "$OS" in
    macos) os_tag="mac" ;;
    linux|wsl) os_tag="linux" ;;
    *) die "Unsupported OS for Android command-line tools: $OS" ;;
  esac
  zip_name="commandlinetools-${os_tag}-${ANDROID_CMDLINE_TOOLS_VERSION}_latest.zip"
  url="https://dl.google.com/android/repository/${zip_name}"
  tmpdir="$(mktemp -d)"
  info "Downloading $url"
  curl -fL --retry 3 --connect-timeout 20 -o "$tmpdir/$zip_name" "$url"
  unzip -q "$tmpdir/$zip_name" -d "$tmpdir"
  mkdir -p "$ANDROID_HOME/cmdline-tools"
  rm -rf "$ANDROID_HOME/cmdline-tools/latest"
  mv "$tmpdir/cmdline-tools" "$ANDROID_HOME/cmdline-tools/latest"
  rm -rf "$tmpdir"
  SDKMANAGER="$ANDROID_HOME/cmdline-tools/latest/bin/sdkmanager"
  [ -x "$SDKMANAGER" ] || die "The Android command-line tools archive did not contain sdkmanager."
  info "Installed sdkmanager at $SDKMANAGER"
}

ensure_android_sdk() {
  section "Android SDK"
  if [ -n "${ANDROID_HOME:-}" ]; then
    :
  elif [ "$OS" = "macos" ]; then
    ANDROID_HOME="$HOME/Library/Android/sdk"
  else
    ANDROID_HOME="$HOME/Android/Sdk"
  fi
  export ANDROID_HOME
  export ANDROID_SDK_ROOT="$ANDROID_HOME"
  mkdir -p "$ANDROID_HOME"

  SDKMANAGER="$(find_sdkmanager || true)"
  if [ -z "$SDKMANAGER" ]; then
    download_android_cmdline_tools
  else
    info "Using sdkmanager at $SDKMANAGER"
  fi

  info "Accepting Android SDK licenses"
  set +o pipefail
  yes | "$SDKMANAGER" --sdk_root="$ANDROID_HOME" --licenses >/dev/null 2>&1 || true
  set -o pipefail

  local compile_sdk packages
  compile_sdk="$(awk -F= '/compileSdk[[:space:]]*=/{gsub(/[^0-9]/,"",$2); print $2; exit}' \
    "$ANDROID_DIR/app/build.gradle.kts" 2>/dev/null || true)"
  compile_sdk="${compile_sdk:-36}"
  COMPILE_SDK="$compile_sdk"

  packages=()
  if [ ! -x "$ANDROID_HOME/platform-tools/adb" ]; then
    packages+=("platform-tools")
  fi
  if [ ! -d "$ANDROID_HOME/platforms/android-${compile_sdk}" ]; then
    packages+=("platforms;android-${compile_sdk}")
  fi
  if [ ! -d "$ANDROID_HOME/build-tools/${compile_sdk}.0.0" ]; then
    packages+=("build-tools;${compile_sdk}.0.0")
  fi
  if [ "${#packages[@]}" -eq 0 ]; then
    info "Android SDK packages already present; no download"
  else
    info "Installing missing Android packages: ${packages[*]}"
    "$SDKMANAGER" --sdk_root="$ANDROID_HOME" "${packages[@]}"
  fi

  if [ "$WITH_EMULATOR" -eq 1 ]; then
    setup_emulator "$compile_sdk"
  fi
}

validate_android_sdk() {
  section "Validate Android SDK"
  [ -n "$ANDROID_HOME" ] && [ -d "$ANDROID_HOME" ] || die "ANDROID_HOME is not a directory."
  [ -x "$SDKMANAGER" ] || die "sdkmanager is missing after installation."
  [ -x "$ANDROID_HOME/platform-tools/adb" ] || die "platform-tools/adb is missing."
  [ -d "$ANDROID_HOME/platforms/android-$COMPILE_SDK" ] || die "platforms;android-$COMPILE_SDK is missing."
  [ -d "$ANDROID_HOME/build-tools/$COMPILE_SDK.0.0" ] || die "build-tools;$COMPILE_SDK.0.0 is missing."
  info "sdkmanager: $SDKMANAGER"
  info "adb: $ANDROID_HOME/platform-tools/adb"
  info "platform: android-$COMPILE_SDK"
  info "build-tools: $COMPILE_SDK.0.0"
  if [ "$WITH_EMULATOR" -eq 1 ]; then
    local avdmanager
    avdmanager="$(dirname "$SDKMANAGER")/avdmanager"
    if [ -x "$avdmanager" ] && "$avdmanager" list avd 2>/dev/null | grep -q "Name: anita_api_${COMPILE_SDK}"; then
      info "AVD anita_api_${COMPILE_SDK} present"
    else
      warn "Emulator AVD anita_api_${COMPILE_SDK} was not created."
    fi
  fi
}

setup_emulator() {
  local compile_sdk="$1" abi avdmanager image needed
  if [ "$ARCH" = "arm64" ] || [ "$ARCH" = "aarch64" ]; then
    abi="arm64-v8a"
  else
    abi="x86_64"
  fi
  image="system-images;android-${compile_sdk};google_apis;${abi}"
  needed=()
  if [ ! -x "$ANDROID_HOME/emulator/emulator" ]; then
    needed+=("emulator")
  fi
  if [ ! -d "$ANDROID_HOME/system-images/android-${compile_sdk}/google_apis/${abi}" ]; then
    needed+=("$image")
  fi
  if [ "${#needed[@]}" -eq 0 ]; then
    info "Emulator and $image already present; no download"
  else
    info "Installing missing emulator packages: ${needed[*]}"
    "$SDKMANAGER" --sdk_root="$ANDROID_HOME" "${needed[@]}"
  fi
  avdmanager="$(dirname "$SDKMANAGER")/avdmanager"
  [ -x "$avdmanager" ] || { warn "avdmanager not found; emulator image installed but AVD not created."; return 0; }
  if ! "$avdmanager" list avd 2>/dev/null | grep -q "Name: anita_api_${compile_sdk}"; then
    info "Creating AVD anita_api_${compile_sdk}"
    printf 'no\n' | "$avdmanager" create avd \
      -n "anita_api_${compile_sdk}" \
      -k "$image" \
      -d pixel_7 \
      --force
  else
    info "AVD anita_api_${compile_sdk} already exists"
  fi
}

shell_rc_file() {
  case "$(basename "${SHELL:-sh}")" in
    zsh) printf '%s' "$HOME/.zshrc" ;;
    bash) printf '%s' "$HOME/.bashrc" ;;
    *) printf '%s' "$HOME/.profile" ;;
  esac
}

write_android_env() {
  local rc begin end tmp
  rc="$(shell_rc_file)"
  begin="# >>> anita dev env >>>"
  end="# <<< anita dev env <<<"
  touch "$rc"
  tmp="$(mktemp)"
  awk -v begin="$begin" -v end="$end" '
    $0 == begin { skip = 1; next }
    $0 == end { skip = 0; next }
    !skip { print }
  ' "$rc" > "$tmp"
  {
    printf '%s\n' "$begin"
    printf 'export ANDROID_HOME="%s"\n' "$ANDROID_HOME"
    printf 'export ANDROID_SDK_ROOT="%s"\n' "$ANDROID_HOME"
    printf 'export PATH="%s/platform-tools:%s/emulator:$PATH"\n' "$ANDROID_HOME" "$ANDROID_HOME"
    if [ -n "$JAVA_HOME_DETECTED" ]; then
      printf 'export JAVA_HOME="%s"\n' "$JAVA_HOME_DETECTED"
    fi
    printf '%s\n' "$end"
  } >> "$tmp"
  mv "$tmp" "$rc"
  info "Updated $rc (Anita block only)"
}

write_local_properties() {
  local file tmp
  file="$ANDROID_DIR/local.properties"
  tmp="$(mktemp)"
  if [ -f "$file" ]; then
    awk '!/^[[:space:]]*sdk\.dir[[:space:]]*=/' "$file" > "$tmp"
  fi
  printf 'sdk.dir=%s\n' "$ANDROID_HOME" >> "$tmp"
  mv "$tmp" "$file"
  info "Set sdk.dir=$ANDROID_HOME in android/local.properties"
}

configure_android_project() {
  section "Android project"
  write_android_env
  write_local_properties
  chmod +x "$ANDROID_DIR/gradlew" 2>/dev/null || true
}

validate_android_project() {
  section "Validate Android project"
  local rc
  rc="$(shell_rc_file)"
  [ -x "$ANDROID_DIR/gradlew" ] || die "android/gradlew is not executable."
  grep -qF "export ANDROID_HOME=\"$ANDROID_HOME\"" "$rc" || die "Android environment block is missing from $rc."
  grep -qF "sdk.dir=$ANDROID_HOME" "$ANDROID_DIR/local.properties" || die "android/local.properties does not point at $ANDROID_HOME."
  info "gradlew executable"
  info "ANDROID_HOME exported in $rc"
  info "local.properties sdk.dir verified"
}

build_android() {
  section "Gradle dependencies and debug build"
  warn "The first Gradle run downloads the wrapper, plugins and dependencies (can take 10+ minutes)."
  (
    cd "$ANDROID_DIR"
    ./gradlew --version
    ./gradlew :app:assembleDebug --console=plain
  )
  info "Android debug build completed"
}

validate_android_build() {
  section "Validate Android build"
  local apk
  apk="$ANDROID_DIR/app/build/outputs/apk/debug/app-debug.apk"
  [ -f "$apk" ] || die "Debug APK was not produced at $apk."
  info "APK: $apk ($(du -h "$apk" | awk '{print $1}'))"
  if [ -x "$ANDROID_HOME/platform-tools/adb" ]; then
    info "adb: $("$ANDROID_HOME/platform-tools/adb" version 2>/dev/null | head -1)"
  fi
}

env_get() {
  local key="$1"
  [ -f "$ENV_FILE" ] || return 0
  awk -v key="$key" 'index($0, key "=") == 1 {
    sub(/^[^=]*=/, "");
    sub(/\r$/, "");
    print;
    exit
  }' "$ENV_FILE" | sed -e 's/^"//' -e 's/"$//'
}

ensure_env_file() {
  section "Local environment"
  if [ ! -f "$ENV_FILE" ]; then
    cp "$COMPOSE_DIR/.env.example" "$ENV_FILE"
    chmod 600 "$ENV_FILE"
    info "Created deploy/local/.env from .env.example"
  else
    info "Using existing deploy/local/.env"
  fi
  local key value
  for key in POSTGRES_PASSWORD SERVICE_API_KEY JWT_SECRET SEED_ADMIN_PHONE SEED_ADMIN_PASSWORD; do
    value="$(env_get "$key")"
    [ -n "$value" ] || die "$key is empty in deploy/local/.env"
  done
  # Secret length policy (cleanup ex-#28): production signing/verifier
  # secrets must be at least 32 characters; enforce the same floor locally
  # so a dev key cannot silently become an invalid production key.
  for key in SERVICE_API_KEY JWT_SECRET; do
    value="$(env_get "$key" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//')"
    [ "${#value}" -ge 32 ] || die "$key in deploy/local/.env must be at least 32 characters; update it (see deploy/local/.env.example)"
  done
}

dc() {
  docker_cmd compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" "$@"
}

wait_for_healthy() {
  local service="$1" id status i
  id="$(dc ps -q "$service")"
  [ -n "$id" ] || die "No container found for service $service"
  i=0
  while [ "$i" -lt 80 ]; do
    status="$(docker_cmd inspect --format \
      '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' \
      "$id" 2>/dev/null || echo missing)"
    case "$status" in
      healthy)
        info "$service is healthy"
        return 0
        ;;
      unhealthy)
        die "$service is unhealthy. Run: docker compose --env-file deploy/local/.env -f deploy/local/docker-compose.dev.yml logs $service"
        ;;
    esac
    i=$((i + 1))
    sleep 3
  done
  die "Timed out waiting for $service (last status: ${status:-unknown})"
}

build_and_start_stack() {
  section "Docker images and stack"
  if [ "$UPGRADE" -eq 0 ] && docker_cmd image inspect postgres:16-alpine >/dev/null 2>&1; then
    info "postgres:16-alpine already present; skipping pull"
  else
    dc pull postgres || warn "Could not pull postgres:16-alpine; using the local cache if present."
  fi
  if [ "$UPGRADE" -eq 1 ]; then
    dc build --pull
  else
    dc build
  fi
  # Start only postgres first and bring anita up to date before the backend
  # container starts. init-db runs on backend startup and selects every User
  # column, so an existing volume behind the current migrations would crash
  # the backend before it ever becomes healthy (and the migration step later
  # in this script would never run).
  dc up -d postgres
  wait_for_healthy postgres
  confirm_part_number_preflight anita
  confirm_centre_code_preflight anita
  dc run --rm --no-deps backend alembic upgrade head
  dc up -d
  wait_for_healthy postgres
  wait_for_healthy backend
  wait_for_healthy dashboard
}

validate_stack() {
  section "Validate Docker stack"
  local service id status code
  for service in postgres backend dashboard; do
    id="$(dc ps -q "$service")"
    [ -n "$id" ] || die "Service $service has no container."
    status="$(docker_cmd inspect --format \
      '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' \
      "$id" 2>/dev/null || true)"
    [ "$status" = "healthy" ] || die "Service $service is not healthy (status: ${status:-unknown})."
    info "$service: healthy"
  done
  docker_cmd image inspect anita-backend:dev-local >/dev/null 2>&1 || die "Backend image is missing."
  docker_cmd image inspect anita-dashboard:dev-local >/dev/null 2>&1 || die "Dashboard image is missing."
  info "Application images present"

  curl -fsS http://127.0.0.1:18010/health | python3 -c '
import json, sys
data = json.load(sys.stdin)
assert data.get("status") == "ok", data
print("backend /health:", data.get("service"), data.get("version"))
'
  code="$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/login)"
  [ "$code" = "200" ] || die "Dashboard /login returned HTTP $code."
  info "dashboard /login: HTTP 200"

  code="$(login_status "$(env_get SEED_ADMIN_PHONE)" "$(env_get SEED_ADMIN_PASSWORD)")"
  [ "$code" = "200" ] || die "Admin login failed during stack validation (HTTP $code)."
  info "admin login: HTTP 200"

  curl -fsS http://127.0.0.1:18010/metrics | grep 'anita_sli_requests_total' >/dev/null \
    || die "SLI metric anita_sli_requests_total is missing."
  info "SLI metrics present"
  code="$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:18010/ready || true)"
  if [ "$code" = "200" ]; then
    info "backend /ready: HTTP 200"
  else
    warn "backend /ready returned HTTP ${code:-000}; the host Ollama model may not be running."
  fi
}

url_encode() {
  python3 -c 'import sys, urllib.parse; print(urllib.parse.quote(sys.argv[1], safe=""))' "$1"
}

get_test_database_url() {
  local pg_password encoded
  pg_password="$(env_get POSTGRES_PASSWORD)"
  encoded="$(url_encode "$pg_password")"
  printf 'postgresql+psycopg://anita:%s@postgres:5432/anita_test' "$encoded"
}

db_scalar() {
  local db="$1" sql="$2"
  dc exec -T postgres psql -U anita -d "$db" -v ON_ERROR_STOP=1 -tAc "$sql" \
    | tr -d '\r' | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//'
}

alembic_head() {
  local raw line
  raw="$(dc exec -T backend alembic heads 2>/dev/null || true)"
  line="$(printf '%s\n' "$raw" | tr -d '\r' | awk '/\(head\)/ {print; exit}')"
  if [ -n "$line" ]; then
    printf '%s' "$line" | sed -E 's/^[[:space:]]*([0-9a-z]+).*/\1/'
  fi
}

confirm_part_number_preflight() {
  # Migration 0025 adds a partial unique index on materials.part_number and
  # refuses to run while duplicates exist. Check first so an existing dev
  # database gets an actionable message instead of an Alembic traceback.
  local db="$1" has_column count list_sql details
  # Query information_schema first: PostgreSQL analyses every branch of a CASE
  # at parse time, so referencing materials.part_number before migration 0025
  # has run would fail even when the column is absent.
  has_column="$(db_scalar "$db" "SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'materials' AND column_name = 'part_number'" | tr -d '[:space:]')"
  if [ "${has_column:-0}" -lt 1 ] 2>/dev/null; then
    info "Database ${db}: no duplicate material part numbers (0025 preflight)"
    return 0
  fi
  count="$(db_scalar "$db" "SELECT count(*) FROM (SELECT part_number FROM materials WHERE part_number IS NOT NULL GROUP BY part_number HAVING count(*) > 1) AS duplicates" | tr -d '[:space:]')"
  count="${count:-0}"
  if [ "$count" -gt 0 ] 2>/dev/null; then
    list_sql="SELECT part_number || ' (' || count(*) || ')' FROM materials WHERE part_number IS NOT NULL GROUP BY part_number HAVING count(*) > 1 ORDER BY part_number LIMIT 20"
    details="$(db_scalar "$db" "$list_sql" | awk 'NF {printf "%s%s", sep, $0; sep=", "}')"
    die "Database $db has $count duplicated part number(s); migration 0025 cannot create the unique part-number index. Resolve them first (see docs/sdlc/44-mm-migration-runbook.md and scripts/mm_migration_check.py --check). Duplicates: $details"
  fi
  info "Database ${db}: no duplicate material part numbers (0025 preflight)"
}

confirm_centre_code_preflight() {
  # Migration 0050 adds a case-insensitive unique index on centres.centre_code
  # and refuses to run while duplicate codes exist. Check first so an existing
  # dev database gets an actionable message instead of an Alembic traceback.
  local db="$1" has_column count list_sql details
  has_column="$(db_scalar "$db" "SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'centres' AND column_name = 'centre_code'" | tr -d '[:space:]')"
  if [ "${has_column:-0}" -lt 1 ] 2>/dev/null; then
    info "Database ${db}: no duplicate centre codes (0050 preflight skipped)"
    return 0
  fi
  count="$(db_scalar "$db" "SELECT count(*) FROM (SELECT lower(trim(centre_code)) AS code FROM centres WHERE centre_code IS NOT NULL AND trim(centre_code) <> '' GROUP BY lower(trim(centre_code)) HAVING count(*) > 1) AS duplicates" | tr -d '[:space:]')"
  count="${count:-0}"
  if [ "$count" -gt 0 ] 2>/dev/null; then
    list_sql="SELECT min(trim(centre_code)) || ' (' || count(*) || ')' FROM centres WHERE centre_code IS NOT NULL AND trim(centre_code) <> '' GROUP BY lower(trim(centre_code)) HAVING count(*) > 1 ORDER BY 1 LIMIT 20"
    details="$(db_scalar "$db" "$list_sql" | awk 'NF {printf "%s%s", sep, $0; sep=", "}')"
    die "Database $db has $count case-insensitive duplicate centre code group(s); migration 0050 cannot create the unique centre-code index. Resolve them first. Duplicates: $details"
  fi
  info "Database ${db}: no duplicate centre codes (0050 preflight)"
}

assert_database_schema() {
  local db="$1" missing_sql missing index_sql index_count bad_condition
  local constraint_sql constraint_count index_name migration must_be_unique spec
  local attachment_kind_sql attachment_kind_count attachment_link_sql attachment_link_count
  missing_sql="SELECT COALESCE(string_agg(e.table_name || '.' || e.column_name, ', ' ORDER BY e.table_name, e.column_name), '')
FROM (VALUES
('addresses','post_office'),('addresses','post_office_name'),
('attachments','equipment_id'),('attachments','quotation_id'),
('centre_code_counters','state_code'),('centre_code_counters','last_sequence'),
('company_tax_profile','legal_name'),('company_tax_profile','gstin'),('company_tax_profile','state_code'),
('equipment','model_review_state'),('equipment','model_review_note'),('equipment','model_reviewed_by'),('equipment','model_reviewed_at'),
('inventory_transactions','condition'),('inventory_transactions','stock_prepaid'),
('materials','description'),('materials','minimum_level'),('materials','image_storage_key'),('materials','image_mime'),('materials','image_sha256'),('materials','image_updated_at'),
('parts_releases','stock_posted_at'),
('quotation_lines','service_id'),
('quotations','contingency_paise'),('quotations','stock_verification'),('quotations','description'),
('service_catalogue','code'),('service_catalogue','standard_charge_paise'),('service_catalogue','gst_rate_bp')
) AS e(table_name, column_name)
WHERE NOT EXISTS (SELECT 1 FROM information_schema.columns c WHERE c.table_schema = 'public' AND c.table_name::text = e.table_name AND c.column_name::text = e.column_name)"
  missing="$(db_scalar "$db" "$missing_sql")"
  if [ -n "$missing" ]; then
    die "Database $db is missing expected columns (current migrations through 0054): $missing"
  fi
  for spec in \
    "ix_materials_part_number_unique|0025|unique" \
    "uq_centres_centre_code_lower|0050|unique" \
    "uq_quotations_number_version|0052|unique" \
    "ux_inventory_issued_release_nonserial|0053|unique" \
    "ux_inventory_issued_release_serial|0053|unique" \
    "ix_attachments_quotation_id|0054|plain"; do
    index_name="${spec%%|*}"
    migration="${spec#*|}"
    migration="${migration%%|*}"
    must_be_unique="${spec##*|}"
    index_sql="SELECT count(*) FROM pg_indexes WHERE schemaname = 'public' AND indexname = '$index_name'"
    if [ "$must_be_unique" = "unique" ]; then
      index_sql="$index_sql AND indexdef ILIKE 'CREATE UNIQUE INDEX%'"
    fi
    index_count="$(db_scalar "$db" "$index_sql" | tr -d '[:space:]')"
    if [ "${index_count:-0}" -lt 1 ] 2>/dev/null; then
      if [ "$must_be_unique" = "unique" ]; then
        die "Database $db is missing the unique index $index_name (migration $migration)."
      fi
      die "Database $db is missing the index $index_name (migration $migration)."
    fi
  done
  constraint_sql="SELECT count(*) FROM pg_constraint WHERE conname = 'inventory_txn_type' AND pg_get_constraintdef(oid) LIKE '%issued%' AND pg_get_constraintdef(oid) LIKE '%issue_reversed%'"
  constraint_count="$(db_scalar "$db" "$constraint_sql" | tr -d '[:space:]')"
  if [ "${constraint_count:-0}" -lt 1 ] 2>/dev/null; then
    die "Database $db is missing the T15 inventory_txn_type check values (issued, issue_reversed) (migration 0053)."
  fi
  attachment_kind_sql="SELECT count(*) FROM pg_constraint WHERE conname = 'attachment_kind' AND pg_get_constraintdef(oid) LIKE '%quotation_note%'"
  attachment_kind_count="$(db_scalar "$db" "$attachment_kind_sql" | tr -d '[:space:]')"
  if [ "${attachment_kind_count:-0}" -lt 1 ] 2>/dev/null; then
    die "Database $db is missing the CQW attachment_kind value 'quotation_note' (migration 0054)."
  fi
  attachment_link_sql="SELECT count(*) FROM pg_constraint WHERE conname = 'fk_attachments_quotation_id_quotations' AND contype = 'f'"
  attachment_link_count="$(db_scalar "$db" "$attachment_link_sql" | tr -d '[:space:]')"
  if [ "${attachment_link_count:-0}" -lt 1 ] 2>/dev/null; then
    die "Database $db is missing the attachments.quotation_id foreign key (migration 0054)."
  fi
  bad_condition="$(db_scalar "$db" "SELECT count(*) FROM inventory_transactions WHERE condition IS NULL OR condition NOT IN ('new', 'used')" | tr -d '[:space:]')"
  if [ "${bad_condition:-0}" -gt 0 ] 2>/dev/null; then
    die "Database $db has $bad_condition inventory transaction(s) without a valid condition (new/used)."
  fi
  info "Database ${db}: schema through 0054 present (columns, indexes, T15 enum values, condition values, attachment kinds, quotation link)"
}

assert_balance_projection() {
  local db="$1" test_url="${2:-}"
  local -a dc_args=(exec -T)
  if [ -n "$test_url" ]; then
    dc_args+=(-e "DATABASE_URL=$test_url")
  fi
  if ! dc "${dc_args[@]}" backend python -m app.cli rebuild-inventory-balances --check >/dev/null 2>&1; then
    warn "$db inventory balance projection differs from the ledger; rebuilding"
    dc "${dc_args[@]}" backend python -m app.cli rebuild-inventory-balances
    if ! dc "${dc_args[@]}" backend python -m app.cli rebuild-inventory-balances --check >/dev/null 2>&1; then
      die "Database $db inventory balance projection still differs from the ledger after rebuild."
    fi
  fi
  info "${db}: inventory balance projection matches the ledger"
}

clear_demo_balance_projection() {
  # seed-demo --reset deletes the demo materials, but inventory_balances keeps
  # a foreign key to materials (no cascade). Clear the derived projection for
  # the demo materials first; seed-demo rebuilds it with recompute_balances.
  local sql
  sql="DELETE FROM inventory_balances WHERE material_id IN (SELECT id FROM materials WHERE code IN ('MAT-DEMO-001', 'MAT-DEMO-002', 'MAT-DEMO-003'))"
  db_scalar anita "$sql" >/dev/null
  info "Cleared inventory balance rows for demo materials before reset"
}

create_databases() {
  section "Databases and migrations"
  local db
  for db in anita anita_test; do
    if ! dc exec -T postgres psql -U anita -d postgres -tAc \
      "SELECT 1 FROM pg_database WHERE datname='$db'" | grep '1' >/dev/null; then
      dc exec -T postgres createdb -U anita "$db"
      info "Created database $db"
    else
      info "Database $db already exists"
    fi
  done

  # Migration 0025 (part-number unique index) and migration 0050 (centre-code
  # unique index) refuse to run while duplicates exist; preflight both
  # databases before upgrading.
  for db in anita anita_test; do
    confirm_part_number_preflight "$db"
    confirm_centre_code_preflight "$db"
  done

  local before after test_url
  before="$(dc exec -T backend alembic current 2>/dev/null | tail -1)"
  dc exec -T backend alembic upgrade head
  after="$(dc exec -T backend alembic current 2>/dev/null | tail -1)"
  if [ "$before" = "$after" ]; then
    info "anita already at migration ${after:-unknown}; no migration applied"
  else
    info "anita migrated ${before:-empty} -> ${after:-unknown}"
  fi

  test_url="$(get_test_database_url)"
  before="$(dc exec -T -e "DATABASE_URL=$test_url" backend alembic current 2>/dev/null | tail -1)"
  dc exec -T -e "DATABASE_URL=$test_url" backend alembic upgrade head
  after="$(dc exec -T -e "DATABASE_URL=$test_url" backend alembic current 2>/dev/null | tail -1)"
  if [ "$before" = "$after" ]; then
    info "anita_test already at migration ${after:-unknown}; no migration applied"
  else
    info "anita_test migrated ${before:-empty} -> ${after:-unknown}"
  fi

  dc exec -T backend python -m app.cli init-db
  dc exec -T -e "DATABASE_URL=$test_url" backend python -m app.cli init-db
  info "Reference data ensured in anita and anita_test"
}

validate_databases() {
  section "Validate databases"
  local db exists count version current_token head test_url
  head="$(alembic_head)"
  test_url="$(get_test_database_url)"
  for db in anita anita_test; do
    exists="$(dc exec -T postgres psql -U anita -d postgres -tAc \
      "SELECT 1 FROM pg_database WHERE datname='$db'" | tr -d '[:space:]')"
    [ "$exists" = "1" ] || die "Database $db does not exist."
    count="$(dc exec -T postgres psql -U anita -d "$db" -tAc \
      "SELECT count(*) FROM information_schema.tables WHERE table_schema='public'" | tr -d '[:space:]')"
    [ "${count:-0}" -gt 0 ] 2>/dev/null || die "Database $db has no tables."
    version="$(dc exec -T postgres psql -U anita -d "$db" -tAc \
      "SELECT version_num FROM alembic_version" | tr -d '\r' | awk 'NF {print $1; exit}')"
    [ -n "$version" ] || die "Database $db has no alembic_version."
    current_token="$(printf '%s' "$version" | awk '{print $1}')"
    if [ -n "$head" ] && [ "$current_token" != "$head" ]; then
      die "Database $db is at migration $current_token but the backend head is $head."
    fi
    assert_database_schema "$db"
    if [ "$db" = "anita_test" ]; then
      assert_balance_projection "$db" "$test_url"
    else
      assert_balance_projection "$db"
    fi
    printf '  %-12s %3s tables, migration %s\n' "$db" "$count" "$version"
  done
  info "Both databases are migrated"
}

seed_database() {
  section "Seed data"
  if [ "$RESET_DEMO" -eq 1 ]; then
    info "Recreating demo rows (--reset-demo)"
    clear_demo_balance_projection
    dc exec -T backend python -m app.cli seed-demo --reset
  elif demo_seed_needed; then
    info "Some demo rows are missing; adding only those rows"
    dc exec -T backend python -m app.cli seed-demo
  else
    info "Demo rows already complete; no seed changes"
  fi
  seed_users
  verify_databases
  validate_seed_data
  verify_users
  validate_feature_endpoints
}

seed_user() {
  local phone="$1" name="$2" role="$3" password="$4"
  info "Seeding $role ($phone)"
  dc exec -T backend python -m app.cli create-user \
    --phone "$phone" \
    --name "$name" \
    --role "$role" \
    --password "$password"
}

login_has_role() {
  # Requires EXACTLY the one requested role. init-db creates the admin with
  # an implicit field_visitor role plus system_admin; create-user strips the
  # extra role, so a dual-role account is re-seeded to a single-role account.
  local phone="$1" password="$2" role="$3" body
  body="$(python3 - "$phone" "$password" <<'PY'
import json
import sys
print(json.dumps({"phone": sys.argv[1], "password": sys.argv[2]}))
PY
)"
  curl -s -X POST "http://127.0.0.1:18010/v1/auth/login" \
    -H 'Content-Type: application/json' \
    -d "$body" \
    | python3 -c '
import json
import sys
role = sys.argv[1]
try:
    data = json.load(sys.stdin)
except Exception:
    sys.exit(1)
user = data.get("user") or {}
roles = user.get("roles") or []
sys.exit(0 if len(roles) == 1 and roles[0] == role else 1)
' "$role"
}

ensure_dev_user() {
  local phone="$1" name="$2" role="$3" password="$4"
  if login_has_role "$phone" "$password" "$role"; then
    info "$role account already present; no change"
    return 0
  fi
  seed_user "$phone" "$name" "$role" "$password"
  if ! login_has_role "$phone" "$password" "$role"; then
    die "Seeded $role ($phone) but login/role verification failed."
  fi
  info "$role account verified"
}

seed_users() {
  section "Dev accounts"
  local admin_phone admin_name admin_password
  admin_phone="$(env_get SEED_ADMIN_PHONE)"
  admin_name="$(env_get SEED_ADMIN_NAME)"
  admin_password="$(env_get SEED_ADMIN_PASSWORD)"
  admin_name="${admin_name:-Local Admin}"

  ensure_dev_user "$admin_phone" "$admin_name" system_admin "$admin_password"
  ensure_dev_user "$FIELD_PHONE" "Field Visitor Dev" field_visitor "$FIELD_PASSWORD"
  ensure_dev_user "$MANAGER_PHONE" "Reporting Manager Dev" reporting_manager "$MANAGER_PASSWORD"
  ensure_dev_user "$MASTER_PHONE" "Master Data Admin Dev" master_data_admin "$MASTER_PASSWORD"
  ensure_dev_user "$INVENTORY_PHONE" "Inventory User Dev" inventory_user "$INVENTORY_PASSWORD"
  ensure_dev_user "$WEBSITE_PHONE" "Website Admin Dev" website_admin "$WEBSITE_PASSWORD"
  ensure_dev_user "$ACCOUNTS_PHONE" "Accounts User Dev" accounts "$ACCOUNTS_PASSWORD"

  ADMIN_PHONE_SUMMARY="$admin_phone"
  ADMIN_PASSWORD_SUMMARY="$admin_password"
}

verify_databases() {
  validate_databases
}

seed_counts() {
  dc exec -T postgres psql -U anita -d anita -tAc "
    SELECT
      (SELECT count(*) FROM centres),
      (SELECT count(*) FROM equipment),
      (SELECT count(*) FROM tickets),
      (SELECT count(*) FROM materials),
      (SELECT count(*) FROM inventory_transactions),
      (SELECT count(*) FROM centre_change_requests),
      (SELECT count(*) FROM users),
      (SELECT count(*) FROM roles)
  " | tr -d '[:space:]'
}

demo_seed_needed() {
  local counts centres equipment tickets materials transactions change_requests users roles
  counts="$(seed_counts)"
  IFS='|' read -r centres equipment tickets materials transactions change_requests users roles <<< "$counts"
  if [ "${centres:-0}" -lt 3 ] 2>/dev/null ||
     [ "${equipment:-0}" -lt 2 ] 2>/dev/null ||
     [ "${tickets:-0}" -lt 3 ] 2>/dev/null ||
     [ "${materials:-0}" -lt 3 ] 2>/dev/null ||
     [ "${transactions:-0}" -lt 5 ] 2>/dev/null ||
     [ "${change_requests:-0}" -lt 2 ] 2>/dev/null; then
    return 0
  fi
  return 1
}

validate_seed_data() {
  section "Validate seed data"
  local counts centres equipment tickets materials transactions change_requests users roles
  counts="$(seed_counts)"
  IFS='|' read -r centres equipment tickets materials transactions change_requests users roles <<< "$counts"
  [ "${centres:-0}" -ge 3 ] 2>/dev/null || die "Expected at least 3 centres, found ${centres:-0}."
  [ "${equipment:-0}" -ge 2 ] 2>/dev/null || die "Expected at least 2 equipment rows, found ${equipment:-0}."
  [ "${tickets:-0}" -ge 3 ] 2>/dev/null || die "Expected at least 3 tickets, found ${tickets:-0}."
  [ "${materials:-0}" -ge 3 ] 2>/dev/null || die "Expected at least 3 materials, found ${materials:-0}."
  [ "${transactions:-0}" -ge 5 ] 2>/dev/null || die "Expected at least 5 inventory transactions, found ${transactions:-0}."
  [ "${change_requests:-0}" -ge 2 ] 2>/dev/null || die "Expected at least 2 change requests, found ${change_requests:-0}."
  [ "${users:-0}" -ge 7 ] 2>/dev/null || die "Expected at least 7 users, found ${users:-0}."
  [ "${roles:-0}" -ge 7 ] 2>/dev/null || die "Expected at least 7 roles, found ${roles:-0}."
  printf '  %-24s %s\n' "centres" "$centres"
  printf '  %-24s %s\n' "equipment" "$equipment"
  printf '  %-24s %s\n' "tickets" "$tickets"
  printf '  %-24s %s\n' "materials" "$materials"
  printf '  %-24s %s\n' "inventory transactions" "$transactions"
  printf '  %-24s %s\n' "change requests" "$change_requests"
  printf '  %-24s %s\n' "users" "$users"
  printf '  %-24s %s\n' "roles" "$roles"
  local accounts_role
  accounts_role="$(db_scalar anita "SELECT count(*) FROM roles WHERE code = 'accounts'" | tr -d '[:space:]')"
  if [ "${accounts_role:-0}" -lt 1 ] 2>/dev/null; then
    die "Reference role 'accounts' is missing (T14 commercial approver role)."
  fi
  local condition_counts new_count used_count
  condition_counts="$(db_scalar anita "SELECT (count(*) FILTER (WHERE condition = 'new'))::text || '|' || (count(*) FILTER (WHERE condition = 'used'))::text FROM inventory_transactions")"
  IFS='|' read -r new_count used_count <<< "$condition_counts"
  new_count="${new_count:-0}"
  used_count="${used_count:-0}"
  printf '  %-24s %s\n' "transactions new" "$new_count"
  printf '  %-24s %s\n' "transactions used" "$used_count"
  if [ "$new_count" -lt 1 ] || [ "$used_count" -lt 1 ]; then
    die "Expected at least one new and one used inventory transaction in the demo data."
  fi
  info "Demo data and dev accounts present"
}

login_status() {
  local phone="$1" password="$2" body
  body="$(python3 - "$phone" "$password" <<'PY'
import json
import sys
print(json.dumps({"phone": sys.argv[1], "password": sys.argv[2]}))
PY
)"
  curl -s -o /dev/null -w '%{http_code}' \
    -X POST "http://127.0.0.1:18010/v1/auth/login" \
    -H 'Content-Type: application/json' \
    -d "$body"
}

verify_login() {
  local role="$1" phone="$2" password="$3" code
  code="$(login_status "$phone" "$password")"
  if [ "$code" != "200" ]; then
    die "Login verification failed for $role ($phone): HTTP $code"
  fi
  info "$role login verified"
}

verify_users() {
  section "Login verification"
  verify_login system_admin "${ADMIN_PHONE_SUMMARY:-$(env_get SEED_ADMIN_PHONE)}" "${ADMIN_PASSWORD_SUMMARY:-$(env_get SEED_ADMIN_PASSWORD)}"
  verify_login field_visitor "$FIELD_PHONE" "$FIELD_PASSWORD"
  verify_login reporting_manager "$MANAGER_PHONE" "$MANAGER_PASSWORD"
  verify_login master_data_admin "$MASTER_PHONE" "$MASTER_PASSWORD"
  verify_login inventory_user "$INVENTORY_PHONE" "$INVENTORY_PASSWORD"
  verify_login website_admin "$WEBSITE_PHONE" "$WEBSITE_PASSWORD"
  verify_login accounts "$ACCOUNTS_PHONE" "$ACCOUNTS_PASSWORD"
}

validate_feature_endpoints() {
  section "Validate new API surfaces"
  local admin_phone admin_password output line
  admin_phone="$(env_get SEED_ADMIN_PHONE)"
  admin_password="$(env_get SEED_ADMIN_PASSWORD)"
  if ! output="$(python3 - "$admin_phone" "$admin_password" "$ACCOUNTS_PHONE" <<'PY'
import json
import sys
import urllib.request

BASE = "http://127.0.0.1:18010"
phone, password, accounts_phone = sys.argv[1], sys.argv[2], sys.argv[3]
lines = []


def fail(message):
    print(message)
    sys.exit(1)


def call(path, body=None, token=None):
    headers = {}
    data = None
    if body is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(body).encode("utf-8")
    if token:
        headers["Authorization"] = "Bearer " + token
    request = urllib.request.Request(BASE + path, data=data, headers=headers)
    with urllib.request.urlopen(request, timeout=15) as response:
        return json.loads(response.read().decode("utf-8"))


try:
    login = call("/v1/auth/login", {"phone": phone, "password": password})
except Exception as exc:
    fail("Admin login failed during feature validation: %s" % exc)
token = login.get("access_token") if isinstance(login, dict) else None
if not token:
    fail("Admin login returned no access token.")


def get(path):
    try:
        return call(path, token=token)
    except Exception as exc:
        fail("GET %s failed: %s" % (path, exc))


try:
    spec = call("/openapi.json")
except Exception as exc:
    fail("Could not read /openapi.json: %s" % exc)
paths = spec.get("paths") or {}
for path in [
    "/v1/users", "/v1/teams", "/v1/admin/config", "/v1/admin/tax-profile",
    "/v1/reports/visits", "/v1/reports/materials",
    "/v1/exports/visits", "/v1/exports/materials",
    "/v1/materials/{material_id}/image",
    "/v1/equipment/{equipment_id}/model-review",
    "/v1/service-catalogue",
    "/v1/approval-rules",
    "/v1/quotations/{quotation_id}/verify-stock",
    "/v1/quotations/{quotation_id}/send-for-acceptance",
    "/v1/releases", "/v1/releases/{release_id}/reverse",
    "/v1/tickets/{ticket_id}/materials/{transaction_id}/evidence",
]:
    if path not in paths:
        fail("OpenAPI schema is missing path %s." % path)
lines.append("OpenAPI includes current admin, commercial, release, report, export, material-image, model-review and replacement-evidence paths")

users = get("/v1/users?limit=200")
if isinstance(users, dict):
    users = users.get("items") or []
if not any(isinstance(user, dict) and user.get("phone") == phone for user in users):
    fail("GET /v1/users did not include the seeded system admin.")
if not any(isinstance(user, dict) and user.get("phone") == accounts_phone for user in users):
    fail("GET /v1/users did not include the seeded accounts user.")
lines.append("GET /v1/users: %d account(s)" % len(users))

get("/v1/teams")
lines.append("GET /v1/teams: ok")

config = get("/v1/admin/config")
if not isinstance(config, dict) or config.get("runtime_editable") is not False:
    fail("GET /v1/admin/config must report runtime_editable=false.")
mandatory = config.get("mandatory_centre_fields") or []
if len(mandatory) < 1:
    fail("GET /v1/admin/config returned no mandatory centre fields.")
templates = config.get("notification_template_keys") or []
if "submission_received" not in templates or "verification_failed" not in templates:
    fail("GET /v1/admin/config is missing the new notification templates.")
lines.append("GET /v1/admin/config: %d mandatory field(s), %d notification template(s)" % (len(mandatory), len(templates)))

tax_profile = get("/v1/admin/tax-profile")
if not isinstance(tax_profile, dict) or "state_code" not in tax_profile:
    fail("GET /v1/admin/tax-profile did not return the tax profile shape.")
lines.append("GET /v1/admin/tax-profile: ok")

service_catalogue = get("/v1/service-catalogue?include_inactive=true")
if not isinstance(service_catalogue, list):
    fail("GET /v1/service-catalogue did not return a list.")
lines.append("GET /v1/service-catalogue: %d service(s)" % len(service_catalogue))

quotation_rules = get("/v1/approval-rules?scope=quotation&active_only=true")
if not isinstance(quotation_rules, list):
    fail("GET /v1/approval-rules did not return a list.")
if not any(
    isinstance(rule, dict) and rule.get("approver_role") == "accounts"
    for rule in quotation_rules
):
    fail("No active quotation approval rule targets accounts (T14 migration 0052); configure one before using quotations.")
lines.append("GET /v1/approval-rules: %d active quotation rule(s)" % len(quotation_rules))

service_types = get("/v1/service-types?include_inactive=true")
if isinstance(service_types, dict):
    service_types = service_types.get("items") or []
codes = {item.get("code") for item in service_types if isinstance(item, dict)}
for code in ["amc", "preventive", "breakdown"]:
    if code not in codes:
        fail("Reference service type '%s' is missing." % code)
lines.append("GET /v1/service-types: %d type(s)" % len(service_types))

models = get("/v1/models?limit=200")
if isinstance(models, dict):
    models = models.get("items") or []
if not any(isinstance(model, dict) and model.get("product_code") == "MDL-DEMO-001" for model in models):
    fail("Demo model MDL-DEMO-001 is missing.")
lines.append("GET /v1/models: %d model(s)" % len(models))

pending = get("/v1/equipment?model_review_state=pending&limit=1")
if not isinstance(pending, dict) or "items" not in pending:
    fail("GET /v1/equipment model-review filter returned no items list.")
lines.append("GET /v1/equipment?model_review_state=pending: ok")

visits = get("/v1/reports/visits?limit=100")
if not isinstance(visits, dict) or "items" not in visits:
    fail("GET /v1/reports/visits returned no items list.")
visit_items = visits.get("items") or []
if len(visit_items) < 3:
    fail("GET /v1/reports/visits returned fewer than the 3 demo tickets.")
lines.append("GET /v1/reports/visits: %d row(s)" % len(visit_items))

export = get("/v1/exports/visits?format=json")
try:
    row_count = int(export.get("row_count") or 0) if isinstance(export, dict) else 0
except (TypeError, ValueError):
    row_count = 0
if not isinstance(export, dict) or "row_count" not in export or row_count < 3:
    fail("GET /v1/exports/visits did not return the demo tickets.")
lines.append("GET /v1/exports/visits (JSON): %d row(s)" % row_count)

print("\n".join(lines))
PY
)"; then
    die "${output:-Feature endpoint validation failed.}"
  fi
  while IFS= read -r line; do
    [ -n "$line" ] && info "$line"
  done <<< "$output"
}

print_summary() {
  section "Ready"
  if [ "$SKIP_DOCKER" -eq 0 ]; then
    printf 'Dashboard:       http://127.0.0.1:3000\n'
    printf 'Backend API:     http://127.0.0.1:18010/docs\n'
    printf 'Health:          http://127.0.0.1:18010/health\n'
    if [ -n "$PUBLIC_TUNNEL_URL" ]; then
      printf 'Public tunnel:   %s\n' "$PUBLIC_TUNNEL_URL"
      printf 'Public API docs: %s/docs\n' "$PUBLIC_TUNNEL_URL"
    fi
    printf 'PostgreSQL:      127.0.0.1:55432  (database anita / anita_test, user anita)\n'
    printf 'Android emulator server URL: http://10.0.2.2:18010\n'
    printf 'Physical device: adb reverse tcp:18010 tcp:18010, then http://127.0.0.1:18010\n'
    printf 'New areas:       /commercial, /commercial/approvals, /commercial/finance-export, /inventory, /equipment/review, /reports\n'
    printf 'Admin (scoped):  /admin/users, /admin/teams, /admin/models, /admin/service-types, /admin/services, /admin/config\n'
    printf '\n%sDev accounts (dev-only; change before sharing)%s\n' "$BOLD" "$RESET"
    printf '%-20s %-20s %s\n' "Role" "Phone" "Password"
    printf '%-20s %-20s %s\n' "----" "-----" "--------"
    printf '%-20s %-20s %s\n' "system_admin" "${ADMIN_PHONE_SUMMARY:-$(env_get SEED_ADMIN_PHONE)}" "${ADMIN_PASSWORD_SUMMARY:-$(env_get SEED_ADMIN_PASSWORD)}"
    printf '%-20s %-20s %s\n' "field_visitor" "$FIELD_PHONE" "$FIELD_PASSWORD"
    printf '%-20s %-20s %s\n' "reporting_manager" "$MANAGER_PHONE" "$MANAGER_PASSWORD"
    printf '%-20s %-20s %s\n' "master_data_admin" "$MASTER_PHONE" "$MASTER_PASSWORD"
    printf '%-20s %-20s %s\n' "inventory_user" "$INVENTORY_PHONE" "$INVENTORY_PASSWORD"
    printf '%-20s %-20s %s\n' "website_admin" "$WEBSITE_PHONE" "$WEBSITE_PASSWORD"
    printf '%-20s %-20s %s\n' "accounts" "$ACCOUNTS_PHONE" "$ACCOUNTS_PASSWORD"
  else
    warn "Docker setup skipped. The stack and accounts were not changed."
  fi
  if [ "$SKIP_ANDROID" -eq 0 ]; then
    printf '\nAndroid SDK:     %s\n' "$ANDROID_HOME"
    printf 'Open the project: %s\n' "$ANDROID_DIR"
    printf 'Build again:      cd android && ./gradlew :app:assembleDebug\n'
  else
    warn "Android setup skipped."
  fi
  printf '\nDev-only note: local HTTP, dev credentials, development AV scanner and\n'
  printf 'host Ollama. Do not treat this stack as staging or production evidence.\n'
}

main() {
  detect_platform
  machine_report
  software_report

  if [ "$CHECK_ONLY" -eq 1 ]; then
    check_readiness
    exit 0
  fi

  install_base_prereqs
  validate_base_prereqs
  initialize_backend_venv

  if [ "$SKIP_ANDROID" -eq 0 ]; then
    ensure_java
    validate_java
  fi

  if [ "$SKIP_DOCKER" -eq 0 ]; then
    ensure_docker
    validate_docker
  fi

  if [ "$SKIP_ANDROID" -eq 0 ]; then
    ensure_android_sdk
    validate_android_sdk
    configure_android_project
    validate_android_project
  fi

  if [ "$SKIP_DOCKER" -eq 0 ]; then
    ensure_env_file
    build_and_start_stack
    validate_stack
    create_databases
    validate_databases
    seed_database
    validate_stack
  fi

  if [ "$SKIP_ANDROID" -eq 0 ] && [ "$SKIP_ANDROID_BUILD" -eq 0 ]; then
    build_android
    validate_android_build
  fi

  print_summary
}

main "$@"
