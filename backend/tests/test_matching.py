from __future__ import annotations

import uuid

from app.db.models import Centre


def _set_centre_code(client, centre_id: str, code: str | None) -> None:
    factory = client.app.state.session_factory
    with factory() as db:
        centre = db.get(Centre, uuid.UUID(centre_id))
        assert centre is not None
        centre.centre_code = code
        db.commit()


def test_exact_phone_and_name_are_candidates(client, headers, approved_centre):
    response = client.post(
        "/v1/centres/match",
        json={
            "centre_name": "Shree Diagnostics",
            "phones": ["+919876543210"],
            "pin": "411001",
            "address_text": "12 MG Road Shivajinagar Pune",
            "latitude": 18.5204,
            "longitude": 73.8567,
        },
        headers=headers,
    )
    assert response.status_code == 200
    body = response.json()
    assert body["threshold"] == 0.55
    assert body["candidates"]

    candidate = body["candidates"][0]
    assert candidate["centre_id"] == approved_centre["id"]
    assert candidate["score"] >= 0.85
    assert "exact phone" in candidate["reasons"]
    assert "exact name" in candidate["reasons"]


def test_unrelated_centre_has_no_candidates(client, headers, approved_centre):
    response = client.post(
        "/v1/centres/match",
        json={
            "centre_name": "Green Valley Clinic",
            "phones": ["+919111111111"],
            "pin": "400001",
            "address_text": "Baner Road Pune",
        },
        headers=headers,
    )
    assert response.status_code == 200
    assert response.json()["candidates"] == []


def test_match_requires_service_key(client, approved_centre):
    response = client.post(
        "/v1/centres/match",
        json={"centre_name": "Shree Diagnostics"},
    )
    assert response.status_code == 401


def test_exact_centre_code_is_a_strong_candidate(
    client, headers, approved_centre
):
    _set_centre_code(client, approved_centre["id"], "AMS-PUNE-001")
    response = client.post(
        "/v1/centres/match",
        json={
            "centre_name": "Green Valley Clinic",
            "centre_code": "  ams-pune-001 ",
            "phones": ["+919111111111"],
            "pin": "400001",
            "address_text": "Baner Road Pune",
        },
        headers=headers,
    )
    assert response.status_code == 200, response.text
    candidates = response.json()["candidates"]
    assert len(candidates) == 1
    candidate = candidates[0]
    assert candidate["centre_id"] == approved_centre["id"]
    assert candidate["centre_code"] == "AMS-PUNE-001"
    assert candidate["score"] >= 0.95
    assert "exact centre code" in candidate["reasons"]


def test_unknown_centre_code_adds_no_candidate(client, headers, approved_centre):
    _set_centre_code(client, approved_centre["id"], "AMS-PUNE-001")
    response = client.post(
        "/v1/centres/match",
        json={
            "centre_name": "Green Valley Clinic",
            "centre_code": "ZZZ-999",
            "phones": ["+919111111111"],
            "pin": "400001",
            "address_text": "Baner Road Pune",
        },
        headers=headers,
    )
    assert response.status_code == 200, response.text
    assert response.json()["candidates"] == []


def test_conflicting_code_does_not_suppress_other_signals(
    client, headers, approved_centre
):
    _set_centre_code(client, approved_centre["id"], "AMS-PUNE-001")
    response = client.post(
        "/v1/centres/match",
        json={
            "centre_name": "Shree Diagnostics",
            "centre_code": "ZZZ-999",
            "phones": ["+919876543210"],
            "pin": "411001",
        },
        headers=headers,
    )
    assert response.status_code == 200, response.text
    candidate = response.json()["candidates"][0]
    assert candidate["score"] >= 0.90
    assert "exact phone" in candidate["reasons"]
    assert "exact name" in candidate["reasons"]
    assert "exact centre code" not in candidate["reasons"]
