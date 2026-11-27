from __future__ import annotations

import re
import threading
from collections import defaultdict

# Keep this policy aligned with architecture/slo_baseline.json. The backend
# test suite compares the two so drift fails CI.
SUCCESS_SLIS: dict[str, dict[str, float]] = {
    "IAM": {"login_success": 0.999},
    "GW": {"edge_availability": 0.999},
    "SUB": {"submit_success": 0.995, "extraction_success": 0.98},
    "DOC": {"upload_success": 0.995},
    "MST": {"read_success": 0.995},
    "TKT": {"request_success": 0.995},
    "INV": {"movement_success": 0.995},
    "COM": {"quote_success": 0.995},
    "CMP": {"completion_success": 0.995},
    "NTF": {"delivery_success": 0.99},
    "RPT": {"report_success": 0.99},
    "AUD": {"audit_success": 0.999},
}

# Seconds.
LATENCY_TARGETS: dict[tuple[str, str], float] = {
    ("IAM", "login_latency"): 0.300,
    ("IAM", "validate_latency"): 0.050,
    ("GW", "gateway_overhead"): 0.020,
    ("SUB", "submit_latency"): 0.500,
    ("SUB", "extraction_latency"): 8.000,
    ("DOC", "upload_latency"): 5.000,
    ("DOC", "retrieval_latency"): 1.000,
    ("MST", "read_latency"): 0.300,
    ("TKT", "read_latency"): 0.300,
    ("TKT", "write_latency"): 0.500,
    ("INV", "balance_read_latency"): 0.300,
    ("INV", "movement_write_latency"): 0.500,
    ("COM", "quote_create_latency"): 0.800,
    ("COM", "pdf_latency"): 5.000,
    ("CMP", "code_verify_latency"): 0.300,
    ("CMP", "report_latency"): 10.000,
    ("RPT", "report_latency"): 30.000,
    ("AUD", "audit_write_latency"): 0.100,
    ("AUD", "audit_query_latency"): 1.000,
}

# Seconds.
FRESHNESS_TARGETS: dict[tuple[str, str], float] = {
    ("NTF", "outbox_age"): 60.0,
    ("RPT", "catalogue_sync"): 300.0,
}

BUCKETS = (0.02, 0.05, 0.1, 0.2, 0.3, 0.5, 0.8, 1.0, 2.0, 5.0, 8.0, 10.0, 30.0, 60.0)
READ_METHODS = {"GET", "HEAD"}

Rule = tuple[re.Pattern[str], set[str] | None, str, str | None, str | None]

_RULES: list[Rule] = [
    (re.compile(r"^/v1/auth/login$"), {"POST"}, "IAM", "login_success", "login_latency"),
    (re.compile(r"^/v1/auth/me$"), READ_METHODS, "IAM", "login_success", "validate_latency"),
    (re.compile(r"^/v1/users(?:/.*)?$"), READ_METHODS, "IAM", "login_success", "validate_latency"),
    (re.compile(r"^/v1/users(?:/.*)?$"), None, "IAM", "login_success", None),
    (re.compile(r"^/v1/submissions$"), {"POST"}, "SUB", "submit_success", "submit_latency"),
    (re.compile(r"^/v1/submissions/[^/]+/extract$"), {"POST"}, "SUB", "extraction_success", "extraction_latency"),
    (re.compile(r"^/v1/submissions/[^/]+/attachments$"), {"POST"}, "DOC", "upload_success", "upload_latency"),
    (re.compile(r"^/v1/submissions/[^/]+/attachments$"), READ_METHODS, "DOC", None, "retrieval_latency"),
    (re.compile(r"^/v1/submissions(?:/.*)?$"), None, "SUB", "submit_success", None),
    (re.compile(r"^/v1/attachments/[^/]+/content$"), READ_METHODS, "DOC", None, "retrieval_latency"),
    (re.compile(r"^/v1/attachments/[^/]+$"), READ_METHODS, "DOC", None, "retrieval_latency"),
    (re.compile(r"^/v1/tickets/[^/]+/attachments$"), {"POST"}, "DOC", "upload_success", "upload_latency"),
    (re.compile(r"^/v1/tickets/[^/]+/attachments$"), READ_METHODS, "DOC", None, "retrieval_latency"),
    (re.compile(r"^/v1/tickets/[^/]+/verification$"), None, "CMP", "completion_success", "code_verify_latency"),
    (re.compile(r"^/v1/tickets/[^/]+/verify-code$"), {"POST"}, "CMP", "completion_success", "code_verify_latency"),
    (re.compile(r"^/v1/tickets/[^/]+/complete$"), {"POST"}, "CMP", "completion_success", "report_latency"),
    (re.compile(r"^/v1/tickets/[^/]+/feedback$"), {"POST"}, "CMP", "completion_success", "report_latency"),
    (re.compile(r"^/v1/tickets/[^/]+/materials(?:/.*)?$"), READ_METHODS, "INV", "movement_success", "balance_read_latency"),
    (re.compile(r"^/v1/tickets/[^/]+/materials(?:/.*)?$"), None, "INV", "movement_success", "movement_write_latency"),
    (re.compile(r"^/v1/tickets(?:/.*)?$"), READ_METHODS, "TKT", "request_success", "read_latency"),
    (re.compile(r"^/v1/tickets(?:/.*)?$"), None, "TKT", "request_success", "write_latency"),
    (re.compile(r"^/v1/materials(?:/.*)?$"), READ_METHODS, "INV", "movement_success", "balance_read_latency"),
    (re.compile(r"^/v1/materials(?:/.*)?$"), None, "INV", "movement_success", "movement_write_latency"),
    (re.compile(r"^/v1/inventory(?:/.*)?$"), READ_METHODS, "INV", "movement_success", "balance_read_latency"),
    (re.compile(r"^/v1/inventory(?:/.*)?$"), None, "INV", "movement_success", "movement_write_latency"),
    (re.compile(r"^/v1/centres(?:/.*)?$"), READ_METHODS, "MST", "read_success", "read_latency"),
    (re.compile(r"^/v1/centres(?:/.*)?$"), None, "MST", "read_success", None),
    (re.compile(r"^/v1/change-requests(?:/.*)?$"), READ_METHODS, "MST", "read_success", "read_latency"),
    (re.compile(r"^/v1/change-requests(?:/.*)?$"), None, "MST", "read_success", None),
    (re.compile(r"^/v1/equipment(?:/.*)?$"), READ_METHODS, "MST", "read_success", "read_latency"),
    (re.compile(r"^/v1/equipment(?:/.*)?$"), None, "MST", "read_success", None),
    (re.compile(r"^/v1/models(?:/.*)?$"), READ_METHODS, "MST", "read_success", "read_latency"),
    (re.compile(r"^/v1/models(?:/.*)?$"), None, "MST", "read_success", None),
    (re.compile(r"^/v1/service-types$"), READ_METHODS, "MST", "read_success", "read_latency"),
    (re.compile(r"^/v1/address/resolve$"), {"POST"}, "MST", "read_success", "read_latency"),
    (re.compile(r"^/v1/extract$"), {"POST"}, "SUB", "extraction_success", "extraction_latency"),
]


def route_sli(method: str, path: str) -> tuple[str, str | None, str | None] | None:
    """Map an HTTP route template to (service, success SLI, latency objective)."""
    method = method.upper()
    for pattern, methods, service, success_sli, latency_sli in _RULES:
        if methods is not None and method not in methods:
            continue
        if pattern.fullmatch(path):
            return service, success_sli, latency_sli
    return None


def _label(value: str) -> str:
    return value.replace("\\", "\\\\").replace('"', '\\"').replace("\n", "\\n")


class SliMetrics:
    """Prometheus SLI series defined by the P0-25 metric contract."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._requests: dict[tuple[str, str, str], int] = defaultdict(int)
        self._latency: dict[tuple[str, str], dict[str, object]] = {}
        self._freshness: dict[tuple[str, str], float] = {}

    def observe(
        self,
        service: str,
        success_sli: str | None,
        latency_sli: str | None,
        status_code: int,
        duration_seconds: float,
    ) -> None:
        result = "failure" if status_code >= 500 else "success"
        with self._lock:
            if success_sli:
                self._requests[(service, success_sli, result)] += 1
            if latency_sli:
                key = (service, latency_sli)
                bucket = self._latency.get(key)
                if bucket is None:
                    bucket = {
                        "buckets": [0 for _ in BUCKETS],
                        "sum": 0.0,
                        "count": 0,
                    }
                    self._latency[key] = bucket
                buckets = bucket["buckets"]
                assert isinstance(buckets, list)
                for index, bound in enumerate(BUCKETS):
                    if duration_seconds <= bound:
                        buckets[index] += 1
                bucket["sum"] = float(bucket["sum"]) + duration_seconds
                bucket["count"] = int(bucket["count"]) + 1

    def set_freshness(self, service: str, sli: str, seconds: float) -> None:
        with self._lock:
            self._freshness[(service, sli)] = max(0.0, float(seconds))

    def render_lines(self) -> list[str]:
        lines: list[str] = []
        lines += [
            "# HELP anita_slo_target_ratio Configured SLO target ratio.",
            "# TYPE anita_slo_target_ratio gauge",
        ]
        for service, slis in sorted(SUCCESS_SLIS.items()):
            for sli, target in sorted(slis.items()):
                lines.append(
                    f'anita_slo_target_ratio{{service="{_label(service)}",sli="{_label(sli)}"}} {target}'
                )

        lines += [
            "# HELP anita_slo_latency_target_seconds Configured latency objective.",
            "# TYPE anita_slo_latency_target_seconds gauge",
        ]
        for (service, sli), target in sorted(LATENCY_TARGETS.items()):
            lines.append(
                f'anita_slo_latency_target_seconds{{service="{_label(service)}",sli="{_label(sli)}"}} {target}'
            )

        lines += [
            "# HELP anita_slo_freshness_target_seconds Configured freshness objective.",
            "# TYPE anita_slo_freshness_target_seconds gauge",
        ]
        for (service, sli), target in sorted(FRESHNESS_TARGETS.items()):
            lines.append(
                f'anita_slo_freshness_target_seconds{{service="{_label(service)}",sli="{_label(sli)}"}} {target}'
            )

        with self._lock:
            requests = sorted(self._requests.items())
            latency = {key: dict(value) for key, value in self._latency.items()}
            freshness = sorted(self._freshness.items())

        if requests:
            lines += [
                "# HELP anita_sli_requests_total SLI requests by service, SLI and result.",
                "# TYPE anita_sli_requests_total counter",
            ]
            for (service, sli, result), count in requests:
                labels = (
                    f'service="{_label(service)}",sli="{_label(sli)}",result="{_label(result)}"'
                )
                lines.append(f"anita_sli_requests_total{{{labels}}} {count}")

        if latency:
            lines += [
                "# HELP anita_sli_duration_seconds SLI request duration.",
                "# TYPE anita_sli_duration_seconds histogram",
            ]
            for (service, sli), bucket in sorted(latency.items()):
                buckets = bucket["buckets"]
                assert isinstance(buckets, list)
                for bound, count in zip(BUCKETS, buckets):
                    labels = (
                        f'service="{_label(service)}",sli="{_label(sli)}",le="{bound}"'
                    )
                    lines.append(f"anita_sli_duration_seconds_bucket{{{labels}}} {count}")
                labels = f'service="{_label(service)}",sli="{_label(sli)}",le="+Inf"'
                lines.append(
                    f"anita_sli_duration_seconds_bucket{{{labels}}} {bucket['count']}"
                )
                base = f'service="{_label(service)}",sli="{_label(sli)}"'
                lines.append(f"anita_sli_duration_seconds_sum{{{base}}} {float(bucket['sum']):.6f}")
                lines.append(
                    f"anita_sli_duration_seconds_count{{{base}}} {int(bucket['count'])}"
                )

        if freshness:
            lines += [
                "# HELP anita_sli_freshness_seconds Age of the oldest pending item.",
                "# TYPE anita_sli_freshness_seconds gauge",
            ]
            for (service, sli), seconds in freshness:
                labels = f'service="{_label(service)}",sli="{_label(sli)}"'
                lines.append(f"anita_sli_freshness_seconds{{{labels}}} {seconds:.3f}")

        return lines
