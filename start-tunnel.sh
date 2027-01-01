#!/usr/bin/env bash
set -euo pipefail

PROXY_PORT="${PROXY_PORT:-18000}"
APP_TARGET="${APP_TARGET:-http://127.0.0.1:18010}"
DASH_TARGET="${DASH_TARGET:-http://127.0.0.1:3000}"
PROXY_ADDR="127.0.0.1:${PROXY_PORT}"

cleanup() {
  if [[ -n "${PROXY_PID:-}" ]] && kill -0 "$PROXY_PID" 2>/dev/null; then
    kill "$PROXY_PID" 2>/dev/null || true
  fi
  rm -f "${CADDYFILE:-}"
}
trap cleanup EXIT INT TERM

command -v cloudflared >/dev/null 2>&1 || {
  echo "Error: cloudflared is not installed or not in PATH." >&2
  exit 1
}

if command -v caddy >/dev/null 2>&1; then
  CADDYFILE="$(mktemp)"
  cat >"$CADDYFILE" <<EOF
{
  auto_https off
  admin off
}

http://${PROXY_ADDR} {
  handle_path /dashboard* {
    reverse_proxy ${DASH_TARGET}
  }
  handle {
    reverse_proxy ${APP_TARGET}
  }
}
EOF
  echo "Starting Caddy proxy on http://${PROXY_ADDR} (/ -> ${APP_TARGET}, /dashboard -> ${DASH_TARGET})"
  caddy run --config "$CADDYFILE" --adapter caddyfile >/tmp/caddy-tunnel.log 2>&1 &
  PROXY_PID=$!
else
  echo "Caddy not found; starting lightweight Python reverse proxy on http://${PROXY_ADDR}"
  python3 - "$PROXY_PORT" "$APP_TARGET" "$DASH_TARGET" <<'PY' >/tmp/pyproxy-tunnel.log 2>&1 &
import sys, urllib.request, urllib.error
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

port = int(sys.argv[1])
app_target = sys.argv[2].rstrip("/")
dash_target = sys.argv[3].rstrip("/")
HOP_BY_HOP = {"connection", "keep-alive", "proxy-authenticate", "proxy-authorization", "te", "trailers", "transfer-encoding", "upgrade"}

class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    def _proxy(self):
        path = self.path
        if path == "/dashboard" or path.startswith("/dashboard/"):
            rest = path[len("/dashboard"):] or "/"
            url = dash_target + rest
        else:
            url = app_target + path
        length = int(self.headers.get("Content-Length", "0") or "0")
        body = self.rfile.read(length) if length > 0 else None
        headers = {k: v for k, v in self.headers.items() if k.lower() not in HOP_BY_HOP and k.lower() != "host"}
        req = urllib.request.Request(url, data=body, headers=headers, method=self.command)
        try:
            with urllib.request.urlopen(req, timeout=30) as resp:
                data = resp.read()
                self.send_response(resp.status)
                for k, v in resp.headers.items():
                    if k.lower() not in HOP_BY_HOP and k.lower() != "transfer-encoding":
                        self.send_header(k, v)
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
        except urllib.error.HTTPError as e:
            data = e.read()
            self.send_response(e.code)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
        except Exception as e:
            msg = f"Upstream error: {e}".encode()
            self.send_response(502)
            self.send_header("Content-Length", str(len(msg)))
            self.end_headers()
            self.wfile.write(msg)
    def do_GET(self): self._proxy()
    def do_POST(self): self._proxy()
    def do_PUT(self): self._proxy()
    def do_DELETE(self): self._proxy()
    def do_PATCH(self): self._proxy()
    def do_HEAD(self): self._proxy()
    def do_OPTIONS(self): self._proxy()
    def log_message(self, *args): pass

ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
PY
  PROXY_PID=$!
fi

sleep 0.5
echo "Launching single cloudflared quick tunnel..."
exec cloudflared tunnel --url "http://${PROXY_ADDR}"
