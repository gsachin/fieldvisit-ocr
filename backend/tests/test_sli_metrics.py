from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

from app.db.models import NotificationOutbox
from app.slo import FRESHNESS_TARGETS, LATENCY_TARGETS, SUCCESS_SLIS, SliMetrics, route_sli


def test_route_mapping_covers_the_current_surface() -> None:
    assert route_sli("POST", "/v1/auth/login") == ("IAM", "login_success", "login_latency")
    assert route_sli("GET", "/v1/tickets") == ("TKT", "request_success", "read_latency")
    assert route_sli("POST", "/v1/tickets") == ("TKT", "request_success", "write_latency")
    assert route_sli("POST", "/v1/submissions") == ("SUB", "submit_success", "submit_latency")
    assert route_sli("POST", "/v1/submissions/{submission_id}/extract") == (
        "SUB",
        "extraction_success",
        "extraction_latency",
    )
    assert route_sli("POST", "/v1/tickets/{ticket_id}/attachments") == (
        "DOC",
        "upload_success",
        "upload_latency",
    )
    assert route_sli("GET", "/v1/attachments/{attachment_id}") == (
        "DOC",
        None,
        "retrieval_latency",
    )
    assert route_sli("GET", "/v1/tickets/{ticket_id}/materials") == (
        "INV",
        "movement_success",
        "balance_read_latency",
    )
    assert route_sli("POST", "/v1/tickets/{ticket_id}/verify-code") == (
        "CMP",
        "completion_success",
        "code_verify_latency",
    )
    assert route_sli("GET", "/v1/centres") == ("MST", "read_success", "read_latency")
    assert route_sli("GET", "/metrics") is None
    assert route_sli("GET", "/v1/visits") is None


def test_policy_matches_the_architecture_manifest() -> None:
    manifest_path = Path(__file__).resolve().parents[2] / "architecture" / "slo_baseline.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

    success: dict[str, dict[str, float]] = {}
    latency: dict[tuple[str, str], float] = {}
    freshness: dict[tuple[str, str], float] = {}
    for service, spec in manifest["services"].items():
        success[service] = {sli["id"]: float(sli["target"]) for sli in spec["slis"]}
        for objective in spec.get("latency_objectives", []):
            latency[(service, objective["id"])] = objective["p95_ms"] / 1000.0
        for objective in spec.get("freshness_objectives", []):
            freshness[(service, objective["id"])] = float(objective["max_seconds"])

    assert success == SUCCESS_SLIS
    assert latency == LATENCY_TARGETS
    assert freshness == FRESHNESS_TARGETS


def test_metrics_endpoint_exposes_sli_series(
    client, headers, register_user
) -> None:
    from tests.conftest import ADMIN_PHONE

    register_user(phone=ADMIN_PHONE, name="Meera Joshi", key="reg-sli-admin")
    response = client.get("/v1/service-types", headers=headers)
    assert response.status_code == 200, response.text

    body = client.get("/metrics").text

    assert (
        'anita_sli_requests_total{service="MST",sli="read_success",result="success"}'
        in body
    )
    assert 'anita_sli_duration_seconds_bucket{service="MST",sli="read_latency",le="' in body
    assert 'anita_slo_target_ratio{service="TKT",sli="request_success"} 0.995' in body
    assert 'anita_slo_latency_target_seconds{service="IAM",sli="login_latency"} 0.3' in body
    assert 'anita_slo_freshness_target_seconds{service="NTF",sli="outbox_age"} 60.0' in body
    assert 'anita_sli_freshness_seconds{service="NTF",sli="outbox_age"}' in body


def test_outbox_age_is_reported(client) -> None:
    factory = client.app.state.session_factory
    with factory() as db:
        db.add(
            NotificationOutbox(
                phone="+919876543210",
                template_key="slo-test",
                payload={},
                created_at=datetime.now(timezone.utc) - timedelta(seconds=120),
            )
        )
        db.commit()

    body = client.get("/metrics").text

    line = next(
        line
        for line in body.splitlines()
        if line.startswith('anita_sli_freshness_seconds{service="NTF",sli="outbox_age"}')
    )
    assert float(line.rsplit(" ", 1)[1]) >= 100


def test_failure_result_is_counted() -> None:
    metrics = SliMetrics()
    metrics.observe("TKT", "request_success", None, 500, 0.1)

    body = "\n".join(metrics.render_lines())

    assert 'result="failure"' in body
