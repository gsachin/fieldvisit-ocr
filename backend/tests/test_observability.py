from __future__ import annotations


def test_request_id_is_generated_and_echoed(client):
    response = client.get("/health")

    assert response.status_code == 200
    request_id = response.headers.get("X-Request-ID")
    assert request_id
    assert len(request_id) <= 128


def test_valid_request_id_is_preserved(client):
    response = client.get("/health", headers={"X-Request-ID": "req-123"})

    assert response.headers["X-Request-ID"] == "req-123"


def test_invalid_request_id_is_replaced(client):
    invalid = "x" * 300
    response = client.get("/health", headers={"X-Request-ID": invalid})

    assert response.headers["X-Request-ID"] != invalid
    assert len(response.headers["X-Request-ID"]) <= 128


def test_traceparent_is_echoed(client):
    trace_id = "a" * 32
    span_id = "b" * 16
    response = client.get(
        "/health",
        headers={"traceparent": f"00-{trace_id}-{span_id}-01"},
    )

    assert response.headers["X-Trace-ID"] == trace_id


def test_metrics_endpoint_reports_http_requests(client):
    client.get("/health")

    response = client.get("/metrics")

    assert response.status_code == 200
    body = response.text
    assert "anita_http_requests_total" in body
    assert 'method="GET"' in body
    assert 'path="/health"' in body
    assert 'status="200"' in body
    assert "anita_http_request_duration_seconds_count" in body


def test_metrics_endpoint_is_not_in_openapi(client):
    spec = client.get("/openapi.json").json()

    assert "/metrics" not in spec["paths"]
