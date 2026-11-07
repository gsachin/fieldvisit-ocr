$ErrorActionPreference = "Stop"

# Run from the backend directory so .env, requirements.txt and data/ resolve.
# Usage: powershell -ExecutionPolicy Bypass -File .\run.ps1
Set-Location $PSScriptRoot

# Use PYTHON_BIN when set, otherwise the Windows launcher, then python on PATH.
$PythonBin = if ($env:PYTHON_BIN) {
    $env:PYTHON_BIN
} elseif (Get-Command "py" -ErrorAction SilentlyContinue) {
    "py"
} else {
    "python"
}

# Create the virtual environment if it does not exist.
if (-not (Test-Path ".venv")) {
    Write-Host "Creating virtual environment with $PythonBin..."
    & $PythonBin -m venv .venv
    if ($LASTEXITCODE -ne 0) {
        throw "Failed to create the virtual environment with '$PythonBin'."
    }
}

# Activate the virtual environment.
if (-not (Test-Path ".venv\Scripts\Activate.ps1")) {
    throw "Virtual environment activation script not found. Delete .venv and rerun this script."
}
. .venv\Scripts\Activate.ps1

# Install dependencies.
Write-Host "Installing requirements..."
& python -m pip install -q -r requirements.txt
if ($LASTEXITCODE -ne 0) {
    throw "Failed to install requirements."
}

# Create .env on first run so the service has a stable configuration file.
if (-not (Test-Path ".env")) {
    if (-not (Test-Path ".env.example")) {
        throw ".env is missing and .env.example was not found."
    }
    Copy-Item ".env.example" ".env"
    Write-Host "Created .env from .env.example. Review SERVICE_API_KEY, JWT_SECRET and LLM_* before exposing the API."
}

# Create the database configured by DATABASE_URL when it is missing and seed
# roles, service types and the optional SEED_ADMIN_* account. The command is
# idempotent, so it is safe to run on every start.
Write-Host "Checking database and seed data..."
& python -m app.cli init-db
if ($LASTEXITCODE -ne 0) {
    throw "Database initialization failed."
}

$Port = if ($env:PORT) { $env:PORT } else { 8010 }

Write-Host "Starting uvicorn on http://127.0.0.1:$Port ..."
& python -m uvicorn app.main:app --host 127.0.0.1 --port $Port
