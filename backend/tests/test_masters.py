from __future__ import annotations

from typing import Any

from tests.conftest import ADMIN_PHONE


def _service_type(client, headers, code: str) -> dict[str, Any]:
    response = client.get("/v1/service-types", headers=headers)
    assert response.status_code == 200, response.text
    return next(item for item in response.json() if item["code"] == code)


def _create_model(
    client,
    headers,
    *,
    code: str = "ANITA-CT-64",
    name: str = "Anita CT 64",
) -> dict[str, Any]:
    response = client.post(
        "/v1/models",
        json={
            "product_code": code,
            "name": name,
            "brand": "Anita",
            "family": "CT",
            "public_description": "64-slice CT scanner",
            "website_published": True,
        },
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE},
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_service_types_are_listed(client, headers):
    response = client.get("/v1/service-types", headers=headers)
    assert response.status_code == 200, response.text
    codes = {item["code"]: item for item in response.json()}
    assert {"amc", "breakdown", "business_development"} <= set(codes)
    assert codes["amc"]["requires_approval"] is True
    assert codes["business_development"]["requires_approval"] is False


def test_model_is_created_and_searchable(client, headers, approved_centre):
    created = _create_model(client, headers)
    assert created["product_code"] == "ANITA-CT-64"
    assert created["website_published"] is True

    response = client.get("/v1/models", params={"q": "Anita CT"}, headers=headers)
    assert response.status_code == 200, response.text
    assert [item["id"] for item in response.json()] == [created["id"]]

    missing = client.get("/v1/models", params={"q": "Siemens"}, headers=headers)
    assert missing.status_code == 200
    assert missing.json() == []


def test_duplicate_model_code_is_rejected(client, headers, approved_centre):
    _create_model(client, headers)
    response = client.post(
        "/v1/models",
        json={"product_code": "anita-ct-64", "name": "Duplicate"},
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE},
    )
    assert response.status_code == 409, response.text
    assert response.json()["code"] == "MODEL_ALREADY_EXISTS"


def test_equipment_is_created_against_a_centre_and_model(
    client, headers, approved_centre
):
    model = _create_model(client, headers)
    response = client.post(
        "/v1/equipment",
        json={
            "centre_id": approved_centre["id"],
            "make": "Anita",
            "model_id": model["id"],
            "serial_number": "AMS-2024-778812",
            "install_date": "2024-04-12",
        },
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE, "Idempotency-Key": "eq-1"},
    )
    assert response.status_code == 201, response.text
    equipment = response.json()
    assert equipment["model_id"] == model["id"]
    assert equipment["model_name"] == "Anita CT 64"
    assert equipment["model_text"] == "Anita CT 64"
    assert equipment["serial_number"] == "AMS-2024-778812"
    assert equipment["status"] == "active"

    listing = client.get(
        "/v1/equipment",
        params={"centre_id": approved_centre["id"]},
        headers=headers,
    )
    assert listing.status_code == 200, listing.text
    assert [item["id"] for item in listing.json()["items"]] == [equipment["id"]]


def test_duplicate_serial_at_the_same_centre_is_rejected(
    client, headers, approved_centre
):
    model = _create_model(client, headers)
    body = {
        "centre_id": approved_centre["id"],
        "model_id": model["id"],
        "serial_number": "AMS-2024-778812",
    }
    first = client.post(
        "/v1/equipment",
        json=body,
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE, "Idempotency-Key": "eq-a"},
    )
    assert first.status_code == 201, first.text

    second = client.post(
        "/v1/equipment",
        json=body,
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE, "Idempotency-Key": "eq-b"},
    )
    assert second.status_code == 409, second.text
    assert second.json()["code"] == "EQUIPMENT_ALREADY_EXISTS"


def test_equipment_requires_a_model(client, headers, approved_centre):
    response = client.post(
        "/v1/equipment",
        json={"centre_id": approved_centre["id"], "serial_number": "AMS-1"},
        headers={**headers, "X-Actor-Phone": ADMIN_PHONE, "Idempotency-Key": "eq-1"},
    )
    assert response.status_code == 422, response.text
    assert response.json()["code"] == "VALIDATION_FAILED"
