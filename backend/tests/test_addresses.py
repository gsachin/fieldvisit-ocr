from __future__ import annotations


def test_forward_query_returns_manual_unverified(client, headers):
    response = client.post(
        "/v1/address/resolve",
        json={"query": "12 MG Road, Shivajinagar, Pune"},
        headers=headers,
    )
    assert response.status_code == 200
    body = response.json()
    assert body["source"] == "manual"
    assert body["verification_status"] == "unverified"
    assert body["address"]["line1"] == "12 MG Road, Shivajinagar, Pune"


def test_reverse_requires_a_configured_geocoder(client, headers):
    response = client.post(
        "/v1/address/resolve",
        json={"latitude": 18.5204, "longitude": 73.8567},
        headers=headers,
    )
    assert response.status_code == 503
    assert response.json()["code"] == "GEOCODER_NOT_CONFIGURED"
    assert response.json()["allowed_actions"] == ["enter_address_manually"]


def test_address_requires_one_mode(client, headers):
    response = client.post("/v1/address/resolve", json={}, headers=headers)
    assert response.status_code == 422
