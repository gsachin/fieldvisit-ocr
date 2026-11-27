from __future__ import annotations

import json
import logging
import re
import threading
import time
from collections import defaultdict
from datetime import datetime, timezone
from typing import Any

from app.slo import SliMetrics, route_sli

REQUEST_ID_RE = re.compile(r"^[A-Za-z0-9._:-]{1,128}$")
TRACEPARENT_RE = re.compile(r"^[0-9a-f]{2}-([0-9a-f]{32})-([0-9a-f]{16})-[0-9a-f]{2}$")
_SECRET_PATTERNS = (
    re.compile(r"(?i)Authorization\s*:\s*(?:Bearer\s+)?[A-Za-z0-9._~+/-]+"),
    re.compile(r"(?i)(cookie|service[_ -]?key|jwt[_ -]?secret|hmac[_ -]?secret|token)\s*[=:]\s*[^\s,;]+"),
    re.compile(r"(?i)Bearer\s+[A-Za-z0-9._~+/-]+"),
)


def valid_request_id(value: str | None) -> str | None:
    if value and REQUEST_ID_RE.fullmatch(value):
        return value
    return None


def trace_id_from_header(value: str | None) -> str | None:
    if not value:
        return None
    match = TRACEPARENT_RE.fullmatch(value.strip().lower())
    if not match:
        return None
    trace_id = match.group(1)
    return None if set(trace_id) == {"0"} else trace_id


def _label(value: str) -> str:
    return value.replace("\\", "\\\\").replace('"', '\\"').replace("\n", "\\n")


class Metrics:
    """Small Prometheus-compatible registry.

    The labels are deliberately bounded: method, route template and status.
    Never use a raw URL path for a 404; the caller passes ``unmatched``.
    """

    def __init__(self, sli: SliMetrics | None = None) -> None:
        self._lock = threading.Lock()
        self._sli = sli or SliMetrics()
        self._requests: dict[tuple[str, str, str], int] = defaultdict(int)
        self._duration_sum: dict[tuple[str, str], float] = defaultdict(float)
        self._duration_count: dict[tuple[str, str], int] = defaultdict(int)
        self._errors: dict[str, int] = defaultdict(int)
        self._inflight = 0
        self._started_at = time.time()

    def increment_inflight(self) -> None:
        with self._lock:
            self._inflight += 1

    def observe(
        self,
        *,
        method: str,
        path: str,
        status_code: int,
        duration_seconds: float,
        sli_path: str | None = None,
    ) -> None:
        status = str(status_code)
        with self._lock:
            self._inflight = max(0, self._inflight - 1)
            self._requests[(method, path, status)] += 1
            self._duration_sum[(method, path)] += duration_seconds
            self._duration_count[(method, path)] += 1
            if status_code >= 500:
                self._errors[status] += 1

        target = route_sli(method, sli_path or path)
        if target is not None:
            service, success_sli, latency_sli = target
            self._sli.observe(
                service,
                success_sli,
                latency_sli,
                status_code,
                duration_seconds,
            )

    def set_sli_freshness(self, service: str, sli: str, seconds: float) -> None:
        self._sli.set_freshness(service, sli, seconds)

    def render(self) -> str:
        with self._lock:
            requests = sorted(self._requests.items())
            durations = sorted(self._duration_sum.items())
            errors = sorted(self._errors.items())
            inflight = self._inflight
            uptime = max(0.0, time.time() - self._started_at)

        lines = [
            "# HELP anita_http_requests_total HTTP requests by method, route and status.",
            "# TYPE anita_http_requests_total counter",
        ]
        for (method, path, status), count in requests:
            labels = f'method="{_label(method)}",path="{_label(path)}",status="{_label(status)}"'
            lines.append(f"anita_http_requests_total{{{labels}}} {count}")

        lines += [
            "# HELP anita_http_request_duration_seconds HTTP request duration by method and route.",
            "# TYPE anita_http_request_duration_seconds summary",
        ]
        for (method, path), total in durations:
            labels = f'method="{_label(method)}",path="{_label(path)}"'
            count = self._duration_count[(method, path)]
            lines.append(f"anita_http_request_duration_seconds_sum{{{labels}}} {total:.6f}")
            lines.append(f"anita_http_request_duration_seconds_count{{{labels}}} {count}")

        lines += [
            "# HELP anita_http_errors_total HTTP 5xx responses by status.",
            "# TYPE anita_http_errors_total counter",
        ]
        for status, count in errors:
            lines.append(f'anita_http_errors_total{{status="{_label(status)}"}} {count}')

        lines += [
            "# HELP anita_http_inflight_requests Requests currently being processed.",
            "# TYPE anita_http_inflight_requests gauge",
            f"anita_http_inflight_requests {inflight}",
            "# HELP anita_process_uptime_seconds Process uptime.",
            "# TYPE anita_process_uptime_seconds gauge",
            f"anita_process_uptime_seconds {uptime:.3f}",
        ]
        lines += self._sli.render_lines()
        lines.append("")
        return "\n".join(lines)


class JsonFormatter(logging.Formatter):
    """Structured JSON log line; request fields are added via ``extra``."""

    _fields = (
        "event",
        "request_id",
        "trace_id",
        "method",
        "path",
        "status",
        "duration_ms",
    )

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "ts": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": redact_secret_text(record.getMessage()),
        }
        for field in self._fields:
            value = getattr(record, field, None)
            if value is not None:
                payload[field] = value
        if record.exc_info:
            payload["exception"] = redact_secret_text(self.formatException(record.exc_info))
        return json.dumps(payload, separators=(",", ":"), ensure_ascii=True)


def configure_logging(level: str = "INFO", json_logs: bool = False) -> None:
    handler = logging.StreamHandler()
    if json_logs:
        handler.setFormatter(JsonFormatter())
    else:
        handler.setFormatter(
            logging.Formatter("%(asctime)s %(levelname)s %(name)s %(message)s")
        )
    root = logging.getLogger()
    if not root.handlers:
        root.addHandler(handler)
    root.setLevel(level.upper())


def redact_secret_text(value: str) -> str:
    redacted = value
    for pattern in _SECRET_PATTERNS:
        redacted = pattern.sub("[REDACTED]", redacted)
    return redacted
