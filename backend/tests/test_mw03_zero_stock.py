"""MW-03: zero-stock visibility via the left-join read model.

A newly created active material must be visible in stock views without
writing an ``inventory_balances`` row: availability returns a zero row at its
active default location, balances shows the default-location or ``Unassigned``
zero summary, stock status/effective minimum are derived on read, stale flags
are gone, and list endpoints support bounded cursor pagination.
"""

from __future__ import annotations

import uuid

from sqlalchemy import func, select

from app.db.models import InventoryBalance, Material
from tests.step5_support import add_material, approve_material, in_progress_ticket, seed_stock


def _location(client, headers, code: str, *, key: str):
    response = client.post(
        "/v1/stock-locations",
        json={"code": code, "name": code, "kind": "stores"},
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _material(
    client,
    headers,
    code: str,
    *,
    key: str,
    location_id: str | None = None,
    minimum_level: float | None = None,
    barcode: str | None = None,
):
    body: dict[str, object] = {"code": code, "name": code, "unit": "pcs"}
    if location_id is not None:
        body["default_location_id"] = location_id
    if minimum_level is not None:
        body["minimum_level"] = minimum_level
    if barcode is not None:
        body["barcode"] = barcode
    response = client.post(
        "/v1/materials",
        json=body,
        headers={**headers, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _availability(client, headers, **params):
    response = client.get(
        "/v1/inventory/availability", params=params, headers=headers
    )
    assert response.status_code == 200, response.text
    return response.json()


def _balances(client, headers, **params):
    response = client.get("/v1/inventory/balances", params=params, headers=headers)
    assert response.status_code == 200, response.text
    return response.json()


def _balance_row_count(client, material_id: str) -> int:
    factory = client.app.state.session_factory
    with factory() as db:
        return int(
            db.scalar(
                select(func.count())
                .select_from(InventoryBalance)
                .where(InventoryBalance.material_id == uuid.UUID(material_id))
            )
            or 0
        )


def test_new_material_zero_row_without_db_write(client, headers, approved_centre):
    location = _location(client, headers, "ZS-L1", key="zs-l1")
    material = _material(
        client,
        headers,
        "ZS-M1",
        key="zs-m1",
        location_id=location["id"],
        minimum_level=5,
        barcode="ZS10001",
    )
    assert _balance_row_count(client, material["id"]) == 0

    body = _availability(client, headers, material_id=material["id"])
    # MW-15: availability reports honest unknown projection status before any
    # drift check, without writing a balance row.
    assert body["projection_status"] == "unknown"
    assert body["projection_checked_at"] is None
    assert body["next_cursor"] is None
    assert len(body["items"]) == 1
    row = body["items"][0]
    assert row["location_code"] == "ZS-L1"
    assert row["on_hand"] == 0
    assert row["proposed"] == 0
    assert row["held"] == 0
    assert row["available"] == 0
    assert row["new_quantity"] == 0
    assert row["used_collected_quantity"] == 0
    assert row["effective_minimum"] == 5.0
    assert row["stock_status"] == "out_of_stock"
    assert row["last_activity_at"] is None

    # Search filter includes the zero row too.
    by_part = _availability(client, headers, part="ZS-M1")
    assert [item["material_id"] for item in by_part["items"]] == [material["id"]]

    # Balances includes the same default-location zero row.
    balances = _balances(client, headers, material_id=material["id"])
    assert len(balances["items"]) == 1
    assert balances["items"][0]["stock_location"] == "ZS-L1"
    assert balances["items"][0]["on_hand"] == 0
    assert balances["items"][0]["proposed"] == 0

    # No zero row was persisted.
    assert _balance_row_count(client, material["id"]) == 0

    # Barcode scan returns the zero availability row and no stale flag.
    scanned = client.get(
        "/v1/materials/by-barcode/ZS10001", headers=headers
    )
    assert scanned.status_code == 200, scanned.text
    scan_body = scanned.json()
    assert "availability_stale" not in scan_body
    assert scan_body["projection_status"] == "unknown"
    assert scan_body["projection_checked_at"] is None
    assert len(scan_body["availability"]) == 1
    assert scan_body["availability"][0]["on_hand"] == 0
    assert scan_body["availability"][0]["stock_status"] == "out_of_stock"


def test_no_default_location_is_unassigned_in_balances_only(
    client, headers, approved_centre
):
    material = _material(client, headers, "ZS-NODEF", key="zs-nodef")
    assert _balance_row_count(client, material["id"]) == 0

    # Availability does not invent a NULL-location row.
    availability = _availability(client, headers, material_id=material["id"])
    assert availability["items"] == []

    # Balances shows the summary Unassigned zero row.
    balances = _balances(client, headers, material_id=material["id"])
    assert len(balances["items"]) == 1
    assert balances["items"][0]["stock_location"] == "Unassigned"
    assert balances["items"][0]["on_hand"] == 0
    assert _balances(
        client, headers, material_id=material["id"], include_zero="false"
    )["items"] == []

    # Setting a default location makes the zero row appear there.
    location = _location(client, headers, "ZS-DEF", key="zs-def")
    patched = client.patch(
        f"/v1/materials/{material['id']}",
        json={"default_location_id": location["id"]},
        headers={**headers, "Idempotency-Key": "zs-nodef-default"},
    )
    assert patched.status_code == 200, patched.text
    rows = _availability(client, headers, material_id=material["id"])["items"]
    assert [(row["location_code"], row["on_hand"]) for row in rows] == [
        ("ZS-DEF", 0)
    ]
    balanc_rows = _balances(client, headers, material_id=material["id"])["items"]
    assert [(row["stock_location"], row["on_hand"]) for row in balanc_rows] == [
        ("ZS-DEF", 0)
    ]
    assert _balance_row_count(client, material["id"]) == 0


def test_first_stock_replaces_zero_row_without_duplicate(
    client, headers, approved_centre, mobile_headers
):
    location = _location(client, headers, "ZS-STK", key="zs-stk")
    material = _material(
        client,
        headers,
        "ZS-M2",
        key="zs-m2",
        location_id=location["id"],
        minimum_level=5,
    )
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="zs-t1"
    )
    seed_stock(
        client,
        headers,
        mobile_headers,
        ticket["id"],
        material["id"],
        quantity=10,
        key="zs-stock",
    )

    rows = _availability(client, headers, material_id=material["id"])["items"]
    assert len(rows) == 1
    assert rows[0]["on_hand"] == 10
    assert rows[0]["available"] == 10
    assert rows[0]["new_quantity"] == 10
    assert rows[0]["stock_status"] == "in_stock"
    assert rows[0]["effective_minimum"] == 5.0

    balances = _balances(client, headers, material_id=material["id"])["items"]
    assert [(row["stock_location"], row["on_hand"]) for row in balances] == [
        ("ZS-STK", 10)
    ]
    assert _balance_row_count(client, material["id"]) == 1


def test_default_location_change_keeps_explicit_location_stock(
    client, headers, approved_centre, mobile_headers
):
    location_a = _location(client, headers, "ZS-A", key="zs-a")
    location_b = _location(client, headers, "ZS-B", key="zs-b")
    material = _material(client, headers, "ZS-M3", key="zs-m3")
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="zs-t2"
    )
    proposed = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        transaction_type="returned",
        quantity=3,
        location_id=location_a["id"],
        key="zs-t2-stock",
    )
    assert proposed.status_code == 201, proposed.text
    approve_material(client, headers, proposed.json()["id"], key="zs-t2-stock-ok")

    before = _availability(client, headers, material_id=material["id"])["items"]
    assert [(row["location_code"], row["on_hand"]) for row in before] == [
        ("ZS-A", 3)
    ]

    patched = client.patch(
        f"/v1/materials/{material['id']}",
        json={"default_location_id": location_b["id"]},
        headers={**headers, "Idempotency-Key": "zs-m3-default"},
    )
    assert patched.status_code == 200, patched.text

    rows = _availability(client, headers, material_id=material["id"])["items"]
    assert [(row["location_code"], row["on_hand"]) for row in rows] == [
        ("ZS-A", 3),
        ("ZS-B", 0),
    ]
    assert rows[0]["stock_status"] == "no_minimum_set"
    # MW-08/DEC-03: no effective minimum (null) is no_minimum_set even at zero.
    assert rows[1]["stock_status"] == "no_minimum_set"
    balances = _balances(client, headers, material_id=material["id"])["items"]
    assert [(row["stock_location"], row["on_hand"]) for row in balances] == [
        ("ZS-A", 3),
        ("ZS-B", 0),
    ]


def test_inactive_material_excluded_unless_include_inactive(
    client, headers, approved_centre, mobile_headers
):
    location = _location(client, headers, "ZS-OFF", key="zs-off")
    material = _material(
        client,
        headers,
        "ZS-M4",
        key="zs-m4",
        location_id=location["id"],
    )
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="zs-t3"
    )
    seed_stock(
        client,
        headers,
        mobile_headers,
        ticket["id"],
        material["id"],
        quantity=4,
        key="zs-t3-stock",
    )
    # MW-09 blocks deactivating a material that still has stock; model a
    # legacy inactive-with-stock row directly to verify inactive exclusion.
    with client.app.state.session_factory() as db:
        row = db.get(Material, uuid.UUID(material["id"]))
        assert row is not None
        row.active = False
        db.commit()

    assert _availability(client, headers, material_id=material["id"])["items"] == []
    assert _balances(client, headers, material_id=material["id"])["items"] == []

    included = _availability(
        client,
        headers,
        material_id=material["id"],
        include_inactive="true",
    )["items"]
    assert [(row["location_code"], row["on_hand"]) for row in included] == [
        ("ZS-OFF", 4)
    ]
    included_balances = _balances(
        client,
        headers,
        material_id=material["id"],
        include_inactive="true",
    )["items"]
    assert [(row["stock_location"], row["on_hand"]) for row in included_balances] == [
        ("ZS-OFF", 4)
    ]


def test_stock_status_boundaries_and_pending_hold_effects(
    client, headers, approved_centre, mobile_headers
):
    location = _location(client, headers, "ZS-BND", key="zs-bnd")
    material = _material(
        client,
        headers,
        "ZS-M5",
        key="zs-m5",
        location_id=location["id"],
        minimum_level=5,
    )
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="zs-t4"
    )
    seed_stock(
        client,
        headers,
        mobile_headers,
        ticket["id"],
        material["id"],
        quantity=5,
        key="zs-bnd-stock",
    )
    at_min = _availability(client, headers, material_id=material["id"])["items"][0]
    assert at_min["available"] == 5
    assert at_min["stock_status"] == "in_stock"

    pending = add_material(
        client,
        mobile_headers,
        ticket["id"],
        material["id"],
        quantity=1,
        key="zs-bnd-pending",
    )
    assert pending.status_code == 201, pending.text
    below = _availability(client, headers, material_id=material["id"])["items"][0]
    assert below["proposed"] == 1
    assert below["available"] == 4
    assert below["stock_status"] == "below_minimum"

    rejected = client.post(
        f"/v1/inventory/transactions/{pending.json()['id']}/decision",
        json={"decision": "reject", "comment": "Not used here.", "reviewer_phone": "+919812345678"},
        headers={**headers, "Idempotency-Key": "zs-bnd-reject"},
    )
    assert rejected.status_code == 200, rejected.text
    recovered = _availability(client, headers, material_id=material["id"])["items"][0]
    assert recovered["available"] == 5
    assert recovered["stock_status"] == "in_stock"

    hold = client.post(
        "/v1/inventory/holds",
        json={
            "material_id": material["id"],
            "location_id": location["id"],
            "quantity": 1,
        },
        headers={**headers, "Idempotency-Key": "zs-bnd-hold"},
    )
    assert hold.status_code == 201, hold.text
    held_row = _availability(client, headers, material_id=material["id"])["items"][0]
    assert held_row["held"] == 1
    assert held_row["available"] == 4
    assert held_row["stock_status"] == "below_minimum"
    assert held_row["on_hand"] == 5

    # MW-08/DEC-03: no effective minimum (null) is no_minimum_set even at
    # zero stock (excluded from low-stock filter/count).
    no_min_location = _location(client, headers, "ZS-NOMIN", key="zs-nomin")
    no_min = _material(
        client,
        headers,
        "ZS-M6",
        key="zs-m6",
        location_id=no_min_location["id"],
    )
    zero_row = _availability(client, headers, material_id=no_min["id"])["items"][0]
    assert zero_row["effective_minimum"] is None
    assert zero_row["stock_status"] == "no_minimum_set"
    positive = add_material(
        client,
        mobile_headers,
        ticket["id"],
        no_min["id"],
        transaction_type="returned",
        quantity=2,
        location_id=no_min_location["id"],
        key="zs-m6-stock",
    )
    assert positive.status_code == 201, positive.text
    approve_material(client, headers, positive.json()["id"], key="zs-m6-stock-ok")
    positive_row = _availability(
        client, headers, material_id=no_min["id"]
    )["items"][0]
    assert positive_row["effective_minimum"] is None
    assert positive_row["stock_status"] == "no_minimum_set"

    # Threshold 0: zero is out_of_stock; any stock is in_stock.
    zero_min_location = _location(client, headers, "ZS-ZERO", key="zs-zero")
    zero_min = _material(
        client,
        headers,
        "ZS-M7",
        key="zs-m7",
        location_id=zero_min_location["id"],
        minimum_level=0,
    )
    zero_min_row = _availability(
        client, headers, material_id=zero_min["id"]
    )["items"][0]
    assert zero_min_row["effective_minimum"] == 0.0
    assert zero_min_row["stock_status"] == "out_of_stock"
    in_stock_min0 = add_material(
        client,
        mobile_headers,
        ticket["id"],
        zero_min["id"],
        transaction_type="returned",
        quantity=1,
        location_id=zero_min_location["id"],
        key="zs-m7-stock",
    )
    assert in_stock_min0.status_code == 201, in_stock_min0.text
    approve_material(client, headers, in_stock_min0.json()["id"], key="zs-m7-stock-ok")
    row_min0 = _availability(
        client, headers, material_id=zero_min["id"]
    )["items"][0]
    assert row_min0["stock_status"] == "in_stock"


def test_views_exclude_zero_rows_and_location_filter_validation(
    client, headers, approved_centre, mobile_headers
):
    location = _location(client, headers, "ZS-VIEW", key="zs-view")
    empty_material = _material(
        client,
        headers,
        "ZS-M8",
        key="zs-m8",
        location_id=location["id"],
    )
    stocked = _material(
        client,
        headers,
        "ZS-M9",
        key="zs-m9",
        location_id=location["id"],
    )
    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="zs-t5"
    )
    seed_stock(
        client,
        headers,
        mobile_headers,
        ticket["id"],
        stocked["id"],
        quantity=2,
        key="zs-view-stock",
    )

    assert _availability(
        client, headers, view="new_for_replacement", material_id=empty_material["id"]
    )["items"] == []
    assert _availability(
        client, headers, view="used_collected", material_id=empty_material["id"]
    )["items"] == []
    new_view = _availability(client, headers, view="new_for_replacement")
    assert [item["material_id"] for item in new_view["items"]] == [stocked["id"]]

    other_location = _location(client, headers, "ZS-OTHER", key="zs-other")
    filtered = _availability(
        client, headers, location_id=other_location["id"]
    )
    assert filtered["items"] == []

    unknown = client.get(
        "/v1/inventory/availability",
        params={"location_id": "00000000-0000-0000-0000-000000000001"},
        headers=headers,
    )
    assert unknown.status_code == 422, unknown.text
    assert unknown.json()["code"] == "VALIDATION_FAILED"


def test_availability_and_materials_cursor_pagination_no_cartesian(
    client, headers, approved_centre
):
    locations = [
        _location(client, headers, "ZS-PA", key="zs-pa"),
        _location(client, headers, "ZS-PB", key="zs-pb"),
    ]
    codes = []
    for index in range(12):
        code = f"ZS-P{index:02d}"
        codes.append(code)
        material = _material(
            client,
            headers,
            code,
            key=f"zs-p-{index:02d}",
            location_id=locations[index % 2]["id"],
        )
    # A no-default material appears in materials list, not availability.
    _material(client, headers, "ZS-PX", key="zs-px")

    # 12 materials × 2 locations -> exactly 12 zero rows (no cartesian).
    first = _availability(client, headers, limit=5)
    assert len(first["items"]) == 5
    assert first["next_cursor"]
    seen: list[tuple[str, str]] = []
    page = first
    while True:
        seen.extend((item["material_code"], item["location_code"]) for item in page["items"])
        if not page["next_cursor"]:
            break
        page = _availability(client, headers, limit=5, cursor=page["next_cursor"])
    assert len(seen) == 12
    assert len(set(seen)) == 12
    assert seen == sorted(seen)
    assert {code for code, _ in seen} == set(codes)
    assert all(location in {"ZS-PA", "ZS-PB"} for _, location in seen)

    # Materials list keyset cursor covers all 13 materials including ZS-PX.
    first_materials = client.get(
        "/v1/materials",
        params={"limit": 5, "include_inactive": "true"},
        headers=headers,
    )
    assert first_materials.status_code == 200, first_materials.text
    material_page = first_materials.json()
    assert len(material_page["items"]) == 5
    assert material_page["next_cursor"]
    seen_codes: list[str] = []
    while True:
        seen_codes.extend(item["code"] for item in material_page["items"])
        if not material_page["next_cursor"]:
            break
        response = client.get(
            "/v1/materials",
            params={
                "limit": 5,
                "include_inactive": "true",
                "cursor": material_page["next_cursor"],
            },
            headers=headers,
        )
        assert response.status_code == 200, response.text
        material_page = response.json()
    assert len(seen_codes) == 13
    assert len(set(seen_codes)) == 13
    assert "ZS-PX" in seen_codes

    invalid = client.get(
        "/v1/inventory/availability",
        params={"cursor": "not-a-cursor"},
        headers=headers,
    )
    assert invalid.status_code == 422
    assert invalid.json()["code"] == "VALIDATION_FAILED"
