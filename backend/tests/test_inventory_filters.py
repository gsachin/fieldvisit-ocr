"""US-MM-09 / FR-054: additive ledger filters."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from tests.conftest import ADMIN_PHONE, SERVICE_KEY
from tests.step5_support import add_material, in_progress_ticket

ADMIN_HEADERS = {
    "X-Service-Key": SERVICE_KEY,
    "X-Actor-Phone": ADMIN_PHONE,
}


def _utc(value: str) -> datetime:
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    return parsed if parsed.tzinfo is not None else parsed.replace(tzinfo=timezone.utc)


def _location(client, *, code: str, key: str) -> dict[str, Any]:
    response = client.post(
        "/v1/stock-locations",
        json={"code": code, "name": code, "kind": "stores"},
        headers={**ADMIN_HEADERS, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _material(
    client, *, code: str, location_id: str, key: str
) -> dict[str, Any]:
    response = client.post(
        "/v1/materials",
        json={
            "code": code,
            "name": code,
            "unit": "pcs",
            "default_location_id": location_id,
        },
        headers={**ADMIN_HEADERS, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _list(client, **params: Any) -> list[dict[str, Any]]:
    response = client.get(
        "/v1/inventory/transactions",
        params=params,
        headers=ADMIN_HEADERS,
    )
    assert response.status_code == 200, response.text
    return response.json()["items"]


def _seed(client, headers, approved_centre, mobile_headers):
    location_a = _location(client, code="FLT-A", key="flt-a")
    location_b = _location(client, code="FLT-B", key="flt-b")
    material = _material(
        client, code="FLT-M1", location_id=location_a["id"], key="flt-m1"
    )
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="flt-ticket"
    )
    returned = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        transaction_type="returned",
        quantity=5,
        location_id=location_a["id"],
        key="flt-returned",
    )
    used = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        transaction_type="used",
        quantity=1,
        location_id=location_b["id"],
        key="flt-used",
    )
    damaged = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        transaction_type="damaged",
        quantity=2,
        location_id=location_a["id"],
        key="flt-damaged",
    )
    for response in (returned, used, damaged):
        assert response.status_code == 201, response.text
    return location_a, location_b, material, returned.json(), used.json(), damaged.json()


def test_transaction_type_and_location_filters(
    client, headers, approved_centre, mobile_headers
):
    location_a, location_b, material, returned, used, damaged = _seed(
        client, headers, approved_centre, mobile_headers
    )

    used_rows = _list(client, transaction_type="used")
    assert [row["id"] for row in used_rows] == [used["id"]]

    at_a = _list(client, location_id=location_a["id"])
    assert {row["id"] for row in at_a} == {returned["id"], damaged["id"]}

    combined = _list(
        client,
        transaction_type="used",
        location_id=location_b["id"],
    )
    assert [row["id"] for row in combined] == [used["id"]]


def test_centre_and_date_filters(client, headers, approved_centre, mobile_headers):
    _, _, material, returned, used, damaged = _seed(
        client, headers, approved_centre, mobile_headers
    )

    at_centre = _list(client, centre_id=approved_centre["id"])
    assert {row["id"] for row in at_centre} == {
        returned["id"],
        used["id"],
        damaged["id"],
    }
    assert _list(client, centre_id=str(uuid.uuid4())) == []

    created = _utc(returned["created_at"])
    window_from = (created - timedelta(minutes=1)).isoformat()
    window_to = (created + timedelta(minutes=1)).isoformat()
    in_window = _list(
        client,
        material_id=material["id"],
        date_from=window_from,
        date_to=window_to,
    )
    assert len(in_window) == 3

    future = (created + timedelta(minutes=5)).isoformat()
    assert _list(client, material_id=material["id"], date_from=future) == []


def test_filter_validation(client, headers, approved_centre, mobile_headers):
    _seed(client, headers, approved_centre, mobile_headers)

    bad_type = client.get(
        "/v1/inventory/transactions",
        params={"transaction_type": "refurbished"},
        headers=ADMIN_HEADERS,
    )
    assert bad_type.status_code == 422, bad_type.text

    bad_range = client.get(
        "/v1/inventory/transactions",
        params={
            "date_from": "2026-12-13T10:00:00+00:00",
            "date_to": "2026-12-12T10:00:00+00:00",
        },
        headers=ADMIN_HEADERS,
    )
    assert bad_range.status_code == 422, bad_range.text
