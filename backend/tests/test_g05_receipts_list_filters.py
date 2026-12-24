"""MDA-186 (dup MDA-160): receipt list reference search, location filter, total.

Covers:

* ``GET /v1/inventory/receipts`` ``q`` searches GRN and invoice references
  (case-insensitive partial match; whitespace trimmed; SQL wildcards escaped);
* ``location_id`` filters receipts by stock location;
* ``total_count`` reports the filtered total across cursor pages;
* combinations of filters apply together, and unknown references return no rows.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from app.db.models import InventoryTransaction
from tests.test_mw18_supplier_receipts import (
    _location,
    _material,
    _receipt,
)


def _set_created_at(client, transaction_id: str, value: datetime) -> None:
    factory = client.app.state.session_factory
    with factory() as db:
        row = db.get(InventoryTransaction, uuid.UUID(transaction_id))
        assert row is not None
        row.created_at = value
        db.commit()


def _seed(client, headers) -> dict:
    location_a = _location(client, headers, "RF-LOC-A", key="rf-loc-a")
    location_b = _location(client, headers, "RF-LOC-B", key="rf-loc-b")
    material = _material(
        client, headers, "RF-MAT-1", location_id=location_a["id"], key="rf-mat-1"
    )
    rows = {}
    specs = {
        "alpha": {
            "supplier": "MedSupply",
            "grn": "GRN-ALPHA-1",
            "location_id": location_a["id"],
            "created": datetime(2026, 12, 20, 10, 0, tzinfo=timezone.utc),
        },
        "beta": {
            "supplier": "MedSupply",
            "grn": None,
            "invoice": "INV-BETA-22",
            "include_grn": False,
            "location_id": location_b["id"],
            "created": datetime(2026, 12, 20, 9, 0, tzinfo=timezone.utc),
        },
        "gamma": {
            "supplier": "OtherSupply",
            "grn": "GRN-GAMMA-3",
            "location_id": location_a["id"],
            "created": datetime(2026, 12, 20, 8, 0, tzinfo=timezone.utc),
        },
    }
    for name, spec in specs.items():
        response = _receipt(
            client,
            headers,
            material_id=material["id"],
            location_id=spec["location_id"],
            key=f"rf-{name}",
            supplier=spec["supplier"],
            grn=spec["grn"],
            invoice=spec.get("invoice"),
            include_grn=spec.get("include_grn", True),
        )
        assert response.status_code == 201, response.text
        row = response.json()
        _set_created_at(client, row["id"], spec["created"])
        rows[name] = row
    return {
        "rows": rows,
        "location_a": location_a,
        "location_b": location_b,
        "material": material,
    }


def _receipts(client, headers, **params) -> dict:
    response = client.get(
        "/v1/inventory/receipts",
        params={**params, "limit": 50},
        headers=headers,
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_receipt_reference_search_matches_grn_and_invoice(
    client, headers, approved_centre
) -> None:
    seeded = _seed(client, headers)
    rows = seeded["rows"]

    by_grn = _receipts(client, headers, q="alpha")
    assert [item["id"] for item in by_grn["items"]] == [rows["alpha"]["id"]]
    assert by_grn["total_count"] == 1

    by_invoice = _receipts(client, headers, q="BETA-22")
    assert [item["id"] for item in by_invoice["items"]] == [rows["beta"]["id"]]

    trimmed = _receipts(client, headers, q="  gamma  ")
    assert [item["id"] for item in trimmed["items"]] == [rows["gamma"]["id"]]

    no_match = _receipts(client, headers, q="nothing-like-this")
    assert no_match["items"] == []
    assert no_match["total_count"] == 0

    # SQL wildcards are escaped, not treated as match-all patterns.
    wildcard = _receipts(client, headers, q="%")
    assert wildcard["items"] == []
    assert wildcard["total_count"] == 0


def test_receipt_location_filter_and_combined_filters(
    client, headers, approved_centre
) -> None:
    seeded = _seed(client, headers)
    rows = seeded["rows"]
    location_a = seeded["location_a"]
    location_b = seeded["location_b"]

    at_a = _receipts(client, headers, location_id=location_a["id"])
    assert [item["id"] for item in at_a["items"]] == [
        rows["alpha"]["id"],
        rows["gamma"]["id"],
    ]
    assert at_a["total_count"] == 2

    at_b = _receipts(client, headers, location_id=location_b["id"])
    assert [item["id"] for item in at_b["items"]] == [rows["beta"]["id"]]

    combined = _receipts(
        client,
        headers,
        q="grn",
        location_id=location_a["id"],
        supplier="Other",
    )
    assert [item["id"] for item in combined["items"]] == [rows["gamma"]["id"]]
    assert combined["total_count"] == 1

    bad_location = client.get(
        "/v1/inventory/receipts",
        params={"location_id": "not-a-uuid"},
        headers=headers,
    )
    assert bad_location.status_code == 422, bad_location.text


def test_receipt_total_count_round_trips_cursor_pages(
    client, headers, approved_centre
) -> None:
    seeded = _seed(client, headers)
    rows = seeded["rows"]

    first = client.get(
        "/v1/inventory/receipts",
        params={"supplier": "MedSupply", "limit": 1},
        headers=headers,
    )
    assert first.status_code == 200, first.text
    first_body = first.json()
    assert [item["id"] for item in first_body["items"]] == [rows["alpha"]["id"]]
    assert first_body["total_count"] == 2
    assert first_body["next_cursor"]

    second = client.get(
        "/v1/inventory/receipts",
        params={
            "supplier": "MedSupply",
            "limit": 1,
            "cursor": first_body["next_cursor"],
        },
        headers=headers,
    )
    assert second.status_code == 200, second.text
    second_body = second.json()
    assert [item["id"] for item in second_body["items"]] == [rows["beta"]["id"]]
    assert second_body["total_count"] == 2
    assert second_body["next_cursor"] is None

    # The general transaction list also reports the filtered total.
    txns = client.get(
        "/v1/inventory/transactions",
        params={"material_id": seeded["material"]["id"], "limit": 2},
        headers=headers,
    )
    assert txns.status_code == 200, txns.text
    assert txns.json()["total_count"] == 3


def test_receipt_records_search_matches_supplier_grn_line_and_material_code(
    client, headers, approved_centre
) -> None:
    """IU-053: receipts q searches supplier, GRN/line, invoice and material code."""
    location = _location(client, headers, "IU053-LOC", key="iu053-loc")
    material_a = _material(
        client, headers, "IU053-ALPHA", location_id=location["id"], key="iu053-alpha"
    )
    material_b = _material(
        client, headers, "IU053-BETA", location_id=location["id"], key="iu053-beta"
    )
    first = _receipt(
        client,
        headers,
        material_id=material_a["id"],
        location_id=location["id"],
        key="iu053-first",
        supplier="NorthMed Supplies",
        grn="GRN-IU053-1",
        grn_line_no="LINE-77",
    )
    assert first.status_code == 201, first.text
    second = _receipt(
        client,
        headers,
        material_id=material_b["id"],
        location_id=location["id"],
        key="iu053-second",
        supplier="SouthMed Traders",
        grn="GRN-IU053-2",
        invoice="INV-IU053-9",
    )
    assert second.status_code == 201, second.text
    first_id = first.json()["id"]
    second_id = second.json()["id"]

    by_supplier = _receipts(client, headers, q="northmed")
    assert [item["id"] for item in by_supplier["items"]] == [first_id]
    assert by_supplier["total_count"] == 1

    by_grn_line = _receipts(client, headers, q="line-77")
    assert [item["id"] for item in by_grn_line["items"]] == [first_id]
    assert by_grn_line["total_count"] == 1

    by_material_code = _receipts(client, headers, q="iu053-beta")
    assert [item["id"] for item in by_material_code["items"]] == [second_id]
    assert by_material_code["total_count"] == 1

    by_grn = _receipts(client, headers, q="GRN-IU053")
    assert [item["id"] for item in by_grn["items"]] == [second_id, first_id]
    assert by_grn["total_count"] == 2

    by_invoice = _receipts(client, headers, q="inv-iu053")
    assert [item["id"] for item in by_invoice["items"]] == [second_id]

    combined = _receipts(
        client,
        headers,
        q="northmed",
        supplier="North",
        location_id=location["id"],
    )
    assert [item["id"] for item in combined["items"]] == [first_id]
    assert combined["total_count"] == 1
