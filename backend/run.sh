#!/usr/bin/env bash
set -euo pipefail

# Run from the backend directory so .env, requirements.txt and data/ resolve.
# Usage: ./run.sh
cd "$(dirname "$0")"

# Use PYTHON_BIN when set, otherwise python3, then python on PATH.
if [ -n "${PYTHON_BIN:-}" ]; then
  PYTHON_BIN="$PYTHON_BIN"
elif command -v python3 >/dev/null 2>&1; then
  PYTHON_BIN="python3"
else
  PYTHON_BIN="python"
fi

# Create the virtual environment if it does not exist.
if [ ! -d .venv ]; then
  echo "Creating virtual environment with $PYTHON_BIN..."
  if ! "$PYTHON_BIN" -m venv .venv; then
    echo "Failed to create the virtual environment with '$PYTHON_BIN'." >&2
    exit 1
  fi
fi

# Activate the virtual environment.
if [ ! -f .venv/bin/activate ]; then
  echo "Virtual environment activation script not found. Delete .venv and rerun this script." >&2
  exit 1
fi
# shellcheck disable=SC1091
source .venv/bin/activate

# Install dependencies.
echo "Installing requirements..."
if ! python -m pip install -q -r requirements.txt; then
  echo "Failed to install requirements." >&2
  exit 1
fi

# Create .env on first run so the service has a stable configuration file.
if [ ! -f .env ]; then
  if [ ! -f .env.example ]; then
    echo ".env is missing and .env.example was not found." >&2
    exit 1
  fi
  cp .env.example .env
  echo "Created .env from .env.example. Review SERVICE_API_KEY, JWT_SECRET and LLM_* before exposing the API."
fi

# Create the database configured by DATABASE_URL when it is missing and seed
# roles, service types and the optional SEED_ADMIN_* account. The command is
# idempotent, so it is safe to run on every start.
echo "Checking database and seed data..."
if ! python -m app.cli init-db; then
  echo "Database initialization failed." >&2
  exit 1
fi

PORT="${PORT:-8010}"
echo "Starting uvicorn on http://127.0.0.1:${PORT} ..."
exec python -m uvicorn app.main:app --host 127.0.0.1 --port "$PORT"
