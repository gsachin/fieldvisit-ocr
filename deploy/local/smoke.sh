#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck disable=SC1091
source "$SCRIPT_DIR/.env"

BACKEND="${BACKEND_URL:-http://127.0.0.1:18010}"
DASHBOARD="${DASHBOARD_URL:-http://127.0.0.1:3000}"
PHONE="${SEED_ADMIN_PHONE:?SEED_ADMIN_PHONE is required}"
PASSWORD="${SEED_ADMIN_PASSWORD:?SEED_ADMIN_PASSWORD is required}"

json_login="$(python3 - "$PHONE" "$PASSWORD" <<'PY'
import json
import sys
print(json.dumps({"phone": sys.argv[1], "password": sys.argv[2]}))
PY
)"

echo "== backend health =="
curl -fsS "$BACKEND/health" | python3 -c 'import json,sys; data=json.load(sys.stdin); assert data["status"] == "ok"; print(data["service"], data["version"])'

echo "== admin login =="
TOKEN="$(curl -fsS -X POST "$BACKEND/v1/auth/login" \
  -H 'Content-Type: application/json' \
  -d "$json_login" | python3 -c 'import json,sys; print(json.load(sys.stdin)["access_token"])')"
test -n "$TOKEN"
echo "token received"

echo "== authenticated reads =="
curl -fsS "$BACKEND/v1/tickets?limit=5" -H "Authorization: Bearer $TOKEN" >/dev/null
curl -fsS "$BACKEND/v1/centres?limit=5" -H "Authorization: Bearer $TOKEN" >/dev/null
curl -fsS "$BACKEND/v1/inventory/balances" -H "Authorization: Bearer $TOKEN" >/dev/null
echo "tickets, centres and inventory balances: OK"

echo "== SLI metrics =="
curl -fsS "$BACKEND/metrics" | grep -q 'anita_sli_requests_total'
echo "anita_sli_requests_total present"

echo "== dashboard login page =="
code="$(curl -fsS -o /dev/null -w '%{http_code}' "$DASHBOARD/login")"
test "$code" = "200"
echo "dashboard login: HTTP $code"

echo "LOCAL STACK SMOKE PASSED"
