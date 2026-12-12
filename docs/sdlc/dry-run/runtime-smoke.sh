#!/usr/bin/env bash
# Local runtime smoke test. Run from Git Bash on Windows:
#   DRY_RUN_ADMIN_PASSWORD='<local-only>' bash docs/sdlc/dry-run/runtime-smoke.sh
# The password is a local dry-run credential, never a production secret.
set -u
ROOT=/d/Guruji/fieldvisit-ocr
RUN="$ROOT/docs/sdlc/dry-run/runtime"
mkdir -p "$RUN"
cd "$ROOT/backend" || exit 2

: "${DRY_RUN_ADMIN_PHONE:=$(printf '+91%s%s' '9999' '000001')}"
: "${DRY_RUN_ADMIN_PASSWORD:?Set DRY_RUN_ADMIN_PASSWORD for the local dry run}"

export DATABASE_URL="sqlite:///D:/Guruji/fieldvisit-ocr/docs/sdlc/dry-run/runtime/dryrun.db"
export AUTO_CREATE_TABLES=true
export WARMUP_ON_START=false
export DATA_DIR="D:/Guruji/fieldvisit-ocr/docs/sdlc/dry-run/runtime/data"
export ATTACHMENT_DIR="D:/Guruji/fieldvisit-ocr/docs/sdlc/dry-run/runtime/attachments"
export SERVICE_API_KEY="dry-run-service-key"
export JWT_SECRET="dry-run-jwt-secret-32-bytes-minimum"
export VERIFICATION_MAX_ATTEMPTS=5

SEED_ADMIN_PHONE="$DRY_RUN_ADMIN_PHONE" SEED_ADMIN_PASSWORD="$DRY_RUN_ADMIN_PASSWORD" \
  ./.venv/Scripts/python.exe -m app.cli init-db > "$RUN/init-db.log" 2>&1

./.venv/Scripts/python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8011 \
  > "$RUN/uvicorn.log" 2>&1 &
PID=$!
cleanup() { kill "$PID" 2>/dev/null || true; }
trap cleanup EXIT

BASE=http://127.0.0.1:8011
HEALTH_CODE=$(curl -sS --retry 40 --retry-connrefused --retry-delay 1 \
  -o "$RUN/health.json" -w "%{http_code}" "$BASE/health")
echo "health=$HEALTH_CODE"

curl -sS -o "$RUN/openapi.json" -w "openapi=%{http_code}\n" "$BASE/openapi.json"
curl -sS -o "$RUN/metrics.txt" -w "metrics=%{http_code}\n" "$BASE/metrics"

LOGIN_CODE=$(curl -sS -o "$RUN/login.json" -w "%{http_code}" \
  -H 'Content-Type: application/json' \
  -d "{\"phone\":\"$DRY_RUN_ADMIN_PHONE\",\"password\":\"$DRY_RUN_ADMIN_PASSWORD\"}" \
  "$BASE/v1/auth/login")
echo "login=$LOGIN_CODE"

TOKEN=$(./.venv/Scripts/python.exe -c \
  "import json,sys;print(json.load(open(sys.argv[1],encoding='utf-8')).get('access_token',''))" \
  "$RUN/login.json" 2>/dev/null)

for path in "/v1/auth/me" "/v1/inventory/balances" "/v1/tickets" "/v1/centres?limit=5"; do
  name=$(echo "$path" | tr '/?=&' '____')
  code=$(curl -sS -o "$RUN/response${name}.json" -w "%{http_code}" \
    -H "Authorization: Bearer $TOKEN" "$BASE$path")
  echo "${path}=${code}"
done

./.venv/Scripts/python.exe - "$RUN/openapi.json" <<'PY'
import json, sys
spec = json.load(open(sys.argv[1], encoding="utf-8"))
ops = sum(len(v) for v in spec.get("paths", {}).values())
print(f"openapi_paths={len(spec.get('paths', {}))} openapi_operations={ops} schemas={len(spec.get('components', {}).get('schemas', {}))}")
PY
