"""US-002 — stock locations and derived availability."""

from __future__ import annotations

from sqlalchemy import select

from app.db.models import User
from tests.conftest import ADMIN_PHONE, SERVICE_KEY
from tests.step5_support import (
    add_material,
    approve_material,
    in_progress_ticket,
)

ADMIN_HEADERS = {
    "X-Service-Key": SERVICE_KEY,
    "X-Actor-Phone": ADMIN_PHONE,
}


def _location(client, *, code, name=None, kind="stores", key, **extra):
    response = client.post(
        "/v1/stock-locations",
        json={"code": code, "name": name or code, "kind": kind, **extra},
        headers={**ADMIN_HEADERS, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _material(client, *, code, location_id=None, part_number=None, category=None, key):
    body = {
        "code": code,
        "name": code,
        "unit": "pcs",
    }
    if location_id is not None:
        body["default_location_id"] = location_id
    if part_number is not None:
        body["part_number"] = part_number
    if category is not None:
        body["category"] = category
    response = client.post(
        "/v1/materials",
        json=body,
        headers={**ADMIN_HEADERS, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _availability(client, **params):
    response = client.get("/v1/inventory/availability", params=params, headers=ADMIN_HEADERS)
    assert response.status_code == 200, response.text
    return response.json()


def test_availability_math_and_views(client, headers, approved_centre, mobile_headers):
    location = _location(client, code="L1-SITE", name="L1 Site", key="us2-loc-1")
    material = _material(
        client, code="US2-M1", location_id=location["id"], key="us2-mat-1"
    )
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="us2-t1"
    )

    seeded = add_material(
        client, mobile_headers, ticket["id"], material["id"],
        transaction_type="returned", quantity=10, key="us2-seed",
    )
    assert seeded.status_code == 201, seeded.text
    approve_material(client, headers, seeded.json()["id"], key="us2-seed-approve")

    pending_use = add_material(
        client, mobile_headers, ticket["id"], material["id"],
        quantity=2, key="us2-use",
    )
    assert pending_use.status_code == 201, pending_use.text

    body = _availability(
        client, material_id=material["id"], location_id=location["id"]
    )
    assert "stale" not in body
    assert body.get("next_cursor") is None
    row = body["items"][0]
    assert row["location_code"] == "L1-SITE"
    assert row["on_hand"] == 10
    assert row["proposed"] == 2
    assert row["held"] == 0
    assert row["available"] == 8
    assert row["new_quantity"] == 10
    assert row["used_collected_quantity"] == 0

    # No approved consumption yet, so the used/collected view is empty.
    assert _availability(
        client, material_id=material["id"], view="used_collected"
    )["items"] == []
    # The new-for-replacement view includes the stock.
    assert len(
        _availability(client, material_id=material["id"], view="new_for_replacement")[
            "items"
        ]
    ) == 1

    approve_material(client, headers, pending_use.json()["id"], key="us2-use-approve")

    after = _availability(client, material_id=material["id"])["items"][0]
    assert after["on_hand"] == 8
    assert after["proposed"] == 0
    assert after["available"] == 8
    assert after["new_quantity"] == 10
    assert after["used_collected_quantity"] == 2

    used_view = _availability(
        client, material_id=material["id"], view="used_collected"
    )["items"]
    assert [item["used_collected_quantity"] for item in used_view] == [2]

    # TAC-2: the projection reconciles with the derived ledger balances.
    balances = client.get(
        "/v1/inventory/balances",
        params={"material_id": material["id"]},
        headers=ADMIN_HEADERS,
    ).json()["items"]
    same_location = [b for b in balances if b["stock_location"] == "L1-SITE"][0]
    assert same_location["on_hand"] == after["on_hand"]


def test_inactive_and_unknown_locations_are_rejected(
    client, headers, approved_centre, mobile_headers
):
    warehouse = _location(
        client, code="L2-WH", kind="stores", key="us2-wh-2"
    )
    location = _location(
        client,
        code="L2-VAN",
        kind="van",
        key="us2-loc-2",
        warehouse_location_id=warehouse["id"],
    )
    material = _material(
        client, code="US2-M2", location_id=location["id"], key="us2-mat-2"
    )
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="us2-t2"
    )

    deactivated = client.patch(
        f"/v1/stock-locations/{location['id']}",
        json={"active": False},
        headers={**ADMIN_HEADERS, "Idempotency-Key": "us2-loc-2-off"},
    )
    assert deactivated.status_code == 200, deactivated.text
    assert deactivated.json()["active"] is False

    blocked = add_material(
        client, mobile_headers, ticket["id"], material["id"], key="us2-inactive"
    )
    assert blocked.status_code == 422, blocked.text
    assert blocked.json()["code"] == "LOCATION_INACTIVE"

    unknown = client.post(
        f"/v1/tickets/{ticket['id']}/materials",
        json={
            "material_id": material["id"],
            "transaction_type": "used",
            "quantity": 1,
            "reason": "probe",
            "stock_location": "NO-SUCH-LOCATION",
        },
        headers={**mobile_headers, "Idempotency-Key": "us2-unknown"},
    )
    assert unknown.status_code == 422, unknown.text
    assert unknown.json()["code"] == "LOCATION_UNKNOWN"

    activation = client.patch(
        f"/v1/stock-locations/{location['id']}",
        json={"active": True},
        headers={**ADMIN_HEADERS, "Idempotency-Key": "us2-loc-2-on"},
    )
    assert activation.status_code == 200
    allowed = add_material(
        client, mobile_headers, ticket["id"], material["id"], key="us2-reactivated"
    )
    assert allowed.status_code == 201, allowed.text


def test_availability_filters_by_part_and_category(
    client, headers, approved_centre, mobile_headers
):
    location = _location(client, code="L3-STORE", key="us2-loc-3")
    material = _material(
        client,
        code="US2-M3",
        location_id=location["id"],
        part_number="PN-US2-3",
        category="Filters",
        key="us2-mat-3",
    )
    other = _material(
        client,
        code="US2-M4",
        location_id=location["id"],
        part_number="PN-US2-4",
        category="Tubes",
        key="us2-mat-4",
    )
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="us2-t3"
    )
    for material, quantity, key in ((material, 4, "us2-f3"), (other, 1, "us2-f4")):
        seeded = add_material(
            client, mobile_headers, ticket["id"], material["id"],
            transaction_type="returned", quantity=quantity, key=key,
        )
        assert seeded.status_code == 201, seeded.text
        approve_material(client, headers, seeded.json()["id"], key=f"{key}-a")

    by_part = _availability(client, part="us2-3")["items"]
    assert [item["material_code"] for item in by_part] == ["US2-M3"]

    by_category = _availability(client, category="filters")["items"]
    assert [item["material_code"] for item in by_category] == ["US2-M3"]

    assert _availability(client, part="does-not-exist")["items"] == []

    bad_view = client.get(
        "/v1/inventory/availability",
        params={"view": "everything"},
        headers=ADMIN_HEADERS,
    )
    assert bad_view.status_code == 422
    assert bad_view.json()["code"] == "VALIDATION_FAILED"


def test_stock_location_master_crud(client, register_user, grant_role):
    register_user(phone=ADMIN_PHONE, name="Inventory Admin", key="us2-admin")
    grant_role(ADMIN_PHONE, "master_data_admin")
    factory = client.app.state.session_factory
    with factory() as db:
        admin_row = db.scalar(select(User).where(User.phone == ADMIN_PHONE))
        assert admin_row is not None
        admin_id = str(admin_row.id)
    warehouse = _location(
        client, code="L4-WH", name="Central warehouse", kind="stores", key="us2-wh-4"
    )
    location = _location(
        client,
        code="L4-ENG",
        name="Engineer Kit",
        kind="engineer",
        key="us2-loc-4",
        user_id=admin_id,
    )
    assert location["kind"] == "engineer"

    duplicate = client.post(
        "/v1/stock-locations",
        json={"code": "l4-eng", "name": "Duplicate"},
        headers={**ADMIN_HEADERS, "Idempotency-Key": "us2-loc-4-dup"},
    )
    assert duplicate.status_code == 409, duplicate.text
    assert duplicate.json()["code"] == "LOCATION_ALREADY_EXISTS"

    renamed = client.patch(
        f"/v1/stock-locations/{location['id']}",
        json={
            "name": "Engineer Kit A",
            "kind": "van",
            "user_id": None,
            "warehouse_location_id": warehouse["id"],
        },
        headers={**ADMIN_HEADERS, "Idempotency-Key": "us2-loc-4-update"},
    )
    assert renamed.status_code == 200, renamed.text
    assert renamed.json()["name"] == "Engineer Kit A"
    assert renamed.json()["kind"] == "van"

    listed = client.get("/v1/stock-locations", headers=ADMIN_HEADERS).json()["items"]
    assert any(item["code"] == "L4-ENG" for item in listed)

    client.patch(
        f"/v1/stock-locations/{location['id']}",
        json={"active": False},
        headers={**ADMIN_HEADERS, "Idempotency-Key": "us2-loc-4-off"},
    )
    active_only = client.get("/v1/stock-locations", headers=ADMIN_HEADERS).json()["items"]
    assert all(item["code"] != "L4-ENG" for item in active_only)
    all_items = client.get(
        "/v1/stock-locations",
        params={"include_inactive": True},
        headers=ADMIN_HEADERS,
    ).json()["items"]
    assert any(item["code"] == "L4-ENG" and item["active"] is False for item in all_items)
