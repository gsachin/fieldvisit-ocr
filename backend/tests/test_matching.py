from __future__ import annotations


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
