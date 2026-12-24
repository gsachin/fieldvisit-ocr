"""MDA-161: supplier-receipt date filters use a half-open UTC day range.

The receipts page (and the transaction list) previously sent
``date_to=<To>T23:59:59Z`` and the backend filtered ``created_at <= date_to``,
so receipts in the final sub-second of the To day (e.g. 23:59:59.500Z) were
excluded while ``T23:59:59Z`` itself was included.

Covers:

* ``date_to_exclusive`` on ``GET /v1/inventory/receipts`` and
  ``GET /v1/inventory/transactions``: ``created_at < date_to_exclusive`` with
  ``date_from`` inclusive, so a 23:59:59.5 record on the To day is included
  exactly once and next-day 00:00:00 is excluded;
* the legacy inclusive ``date_to`` behaviour is unchanged for existing
  callers;
* range validation (date_to + date_to_exclusive together, reversed range).
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from app.db.models import InventoryTransaction
from tests.test_mw13_security import _register_and_login
from tests.test_mw18_supplier_receipts import (
    _location,
    _material,
    _receipt,
)

INVENTORY_PHONE = "+919700000561"


def _set_created_at(client, transaction_id: str, value: datetime) -> None:
    factory = client.app.state.session_factory
    with factory() as db:
        row = db.get(InventoryTransaction, uuid.UUID(transaction_id))
        assert row is not None
        row.created_at = value
        db.commit()


def _seed_receipts(client, headers, register_user) -> dict[str, dict]:
    inventory_headers, _ = _register_and_login(
        client,
        register_user,
        INVENTORY_PHONE,
        name="MDA161 Inventory",
        roles=("inventory_user",),
        key="mda161-inv",
    )
    location = _location(client, headers, "MDA161-LOC", key="mda161-loc")
    material = _material(
        client, headers, "MDA161-MAT", location_id=location["id"], key="mda161-mat"
    )
    created = {}
    times = {
        "before_day": datetime(2026, 12, 19, 23, 59, 59, 999999, tzinfo=timezone.utc),
        "start_of_day": datetime(2026, 12, 20, 0, 0, 0, tzinfo=timezone.utc),
        "late": datetime(2026, 12, 20, 23, 59, 59, 500000, tzinfo=timezone.utc),
        "next_day": datetime(2026, 12, 21, 0, 0, 0, tzinfo=timezone.utc),
    }
    for name, moment in times.items():
        response = _receipt(
            client,
            inventory_headers,
            material_id=material["id"],
            location_id=location["id"],
            key=f"mda161-{name}",
            grn=f"GRN-MDA161-{name}",
        )
        assert response.status_code == 201, response.text
        row = response.json()
        _set_created_at(client, row["id"], moment)
        created[name] = row
    return {
        "receipts": created,
        "location": location,
        "material": material,
        "inventory_headers": inventory_headers,
    }


def test_receipt_date_to_exclusive_includes_2359595_once(
    client, headers, approved_centre, register_user
) -> None:
    seeded = _seed_receipts(client, headers, register_user)
    receipts = seeded["receipts"]
    material = seeded["material"]

    response = client.get(
        "/v1/inventory/receipts",
        params={
            "material_id": material["id"],
            "date_from": "2026-12-20T00:00:00Z",
            "date_to_exclusive": "2026-12-21T00:00:00Z",
            "limit": 50,
        },
        headers=headers,
    )
    assert response.status_code == 200, response.text
    ids = [item["id"] for item in response.json()["items"]]
    assert ids == [receipts["late"]["id"], receipts["start_of_day"]["id"]]
    assert len(ids) == len(set(ids))

    # Same half-open range on the general transaction list.
    txns = client.get(
        "/v1/inventory/transactions",
        params={
            "material_id": material["id"],
            "date_from": "2026-12-20T00:00:00Z",
            "date_to_exclusive": "2026-12-21T00:00:00Z",
            "limit": 50,
        },
        headers=headers,
    )
    assert txns.status_code == 200, txns.text
    assert [item["id"] for item in txns.json()["items"]] == ids

    # Legacy inclusive date_to keeps its existing behaviour (sub-second dropped).
    legacy = client.get(
        "/v1/inventory/receipts",
        params={
            "material_id": material["id"],
            "date_from": "2026-12-20T00:00:00Z",
            "date_to": "2026-12-20T23:59:59Z",
            "limit": 50,
        },
        headers=headers,
    )
    assert legacy.status_code == 200, legacy.text
    assert [item["id"] for item in legacy.json()["items"]] == [
        receipts["start_of_day"]["id"]
    ]


def test_transaction_date_range_validation_with_exclusive_end(
    client, headers, approved_centre
) -> None:
    both = client.get(
        "/v1/inventory/receipts",
        params={
            "date_to": "2026-12-20T23:59:59Z",
            "date_to_exclusive": "2026-12-21T00:00:00Z",
        },
        headers=headers,
    )
    assert both.status_code == 422, both.text
    both_body = both.json()
    assert both_body["code"] == "VALIDATION_FAILED"
    assert [field["field"] for field in both_body["fields"]] == [
        "date_to_exclusive"
    ]

    reversed_range = client.get(
        "/v1/inventory/transactions",
        params={
            "date_from": "2026-12-21T00:00:00Z",
            "date_to_exclusive": "2026-12-20T00:00:00Z",
        },
        headers=headers,
    )
    assert reversed_range.status_code == 422, reversed_range.text
    reversed_body = reversed_range.json()
    assert reversed_body["code"] == "VALIDATION_FAILED"
    assert reversed_body["fields"][0]["field"] == "date_from"
    assert "date_to_exclusive" in reversed_body["fields"][0]["message"]
