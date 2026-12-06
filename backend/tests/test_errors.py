from __future__ import annotations

from fastapi.testclient import TestClient
from pydantic import BaseModel


def test_validation_errors_use_problem_json(client):
    response = client.post("/v1/auth/login", json={})
    assert response.status_code == 422, response.text
    assert response.headers["content-type"].startswith("application/problem+json")
    body = response.json()
    assert body["code"] == "VALIDATION_FAILED"
    assert body["status"] == 422
    assert body["fields"]
    assert body["request_id"]


def test_unhandled_exception_uses_problem_json_without_leaking_detail(client):
    # Cleanup (ex-#1): server faults must follow the same problem+json
    # contract as client errors, with a request_id and no internal detail.
    @client.app.get("/__test_boom")
    def _boom():
        raise RuntimeError("synthetic-boom-marker")

    quiet = TestClient(client.app, raise_server_exceptions=False)
    response = quiet.get("/__test_boom")
    assert response.status_code == 500, response.text
    assert response.headers["content-type"].startswith("application/problem+json")
    body = response.json()
    assert body["code"] == "INTERNAL_ERROR"
    assert body["status"] == 500
    assert body["request_id"]
    assert "synthetic-boom-marker" not in response.text


def test_response_validation_failure_is_500_problem_json(client):
    class _Shaped(BaseModel):
        count: int

    @client.app.get("/__test_bad_shape", response_model=_Shaped)
    def _bad_shape():
        return {"count": "not-an-int"}

    quiet = TestClient(client.app, raise_server_exceptions=False)
    response = quiet.get("/__test_bad_shape")
    assert response.status_code == 500, response.text
    assert response.headers["content-type"].startswith("application/problem+json")
    assert response.json()["code"] == "INTERNAL_ERROR"


def test_unknown_route_uses_problem_json(client, headers):
    response = client.get("/v1/does-not-exist", headers=headers)
    assert response.status_code == 404, response.text
    assert response.headers["content-type"].startswith("application/problem+json")
    body = response.json()
    assert body["code"] == "NOT_FOUND"
    assert body["status"] == 404
