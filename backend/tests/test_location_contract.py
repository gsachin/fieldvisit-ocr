"""R-04 phase 1: new writes are FK-only and reads derive the display code."""

from __future__ import annotations

import uuid

from sqlalchemy import inspect, select

from app.db.models import InventoryTransaction, Material, StockLocation
from tests.conftest import DASHBOARD_PASSWORD, MOBILE_PHONE
from tests.step5_support import in_progress_ticket


def _login_headers(client, phone: str) -> dict[str, str]:
    response = client.post(
        "/v1/auth/login",
        json={"phone": phone, "password": DASHBOARD_PASSWORD},
    )
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def _inventory_headers(client, mobile_user, grant_role) -> dict[str, str]:
    grant_role(MOBILE_PHONE, "inventory_user")
    return _login_headers(client, MOBILE_PHONE)


def test_new_material_and_transaction_write_fk_only(
    client, headers, approved_centre, mobile_headers, mobile_user, grant_role
):
    auth = _inventory_headers(client, mobile_user, grant_role)
    location = client.post(
        "/v1/stock-locations",
        json={"code": "FK-L1", "name": "FK store", "kind": "stores"},
        headers={**auth, "Idempotency-Key": "fk-location"},
    )
    assert location.status_code == 201, location.text
    material = client.post(
        "/v1/materials",
        json={
            "code": "FK-M1",
            "name": "FK part",
            "unit": "pcs",
            "default_location_id": location.json()["id"],
        },
        headers={**auth, "Idempotency-Key": "fk-material"},
    )
    assert material.status_code == 201, material.text
    assert material.json()["default_stock_location"] == "FK-L1"

    ticket = in_progress_ticket(
        client, headers, approved_centre["id"], mobile_headers, key="fk-ticket"
    )
    txn = client.post(
        f"/v1/tickets/{ticket['id']}/materials",
        json={
            "material_id": material.json()["id"],
            "transaction_type": "returned",
            "quantity": 1,
            "location_id": location.json()["id"],
        },
        headers={**mobile_headers, "Idempotency-Key": "fk-txn"},
    )
    assert txn.status_code == 201, txn.text
    assert txn.json()["stock_location"] == "FK-L1"

    factory = client.app.state.session_factory
    with factory() as db:
        material_row = db.scalar(select(Material).where(Material.code == "FK-M1"))
        assert material_row is not None
        assert material_row.default_location_id is not None
        txn_row = db.get(InventoryTransaction, uuid.UUID(txn.json()["id"]))
        assert txn_row is not None
        assert txn_row.location_id is not None

        # R-04 contract: the expand-phase strings are gone; the API values above
        # are derived from the FK.
        bind = db.get_bind()
        material_columns = {
            column["name"] for column in inspect(bind).get_columns("materials")
        }
        transaction_columns = {
            column["name"]
            for column in inspect(bind).get_columns("inventory_transactions")
        }
        assert "default_stock_location" not in material_columns
        assert "stock_location" not in transaction_columns


def test_legacy_free_text_location_is_rejected(
    client, headers, mobile_user, grant_role
):
    """DEC-05/MW-09: free-text default locations are no longer accepted."""
    auth = _inventory_headers(client, mobile_user, grant_role)
    created = client.post(
        "/v1/materials",
        json={
            "code": "LEGACY-M1",
            "name": "Legacy part",
            "unit": "pcs",
            "default_stock_location": "OLD-STORE",
        },
        headers={**auth, "Idempotency-Key": "legacy-material"},
    )
    assert created.status_code == 422, created.text
    assert created.json()["code"] == "LOCATION_ID_REQUIRED"

    locations = client.get(
        "/v1/stock-locations?include_inactive=true", headers=auth
    )
    assert locations.status_code == 200, locations.text
    assert not any(
        item["code"] == "OLD-STORE" for item in locations.json()["items"]
    )

    location = client.post(
        "/v1/stock-locations",
        json={"code": "LEGACY-OK", "name": "Legacy ok", "kind": "stores"},
        headers={**auth, "Idempotency-Key": "legacy-loc"},
    )
    assert location.status_code == 201, location.text
    material = client.post(
        "/v1/materials",
        json={
            "code": "LEGACY-M2",
            "name": "Legacy part 2",
            "unit": "pcs",
            "default_location_id": location.json()["id"],
        },
        headers={**auth, "Idempotency-Key": "legacy-material-2"},
    )
    assert material.status_code == 201, material.text
    assert material.json()["default_stock_location"] == "LEGACY-OK"

    updated = client.patch(
        f"/v1/materials/{material.json()['id']}",
        json={"default_stock_location": "OLD-STORE-2"},
        headers={**auth, "Idempotency-Key": "legacy-material-update"},
    )
    assert updated.status_code == 422, updated.text
    assert updated.json()["code"] == "LOCATION_ID_REQUIRED"

    locations_after = client.get(
        "/v1/stock-locations?include_inactive=true", headers=auth
    ).json()["items"]
    assert not any(item["code"] == "OLD-STORE-2" for item in locations_after)

    factory = client.app.state.session_factory
    with factory() as db:
        row = db.scalar(select(Material).where(Material.code == "LEGACY-M2"))
        assert row is not None
        assert row.default_location_id == uuid.UUID(location.json()["id"])
        stock_location = db.get(StockLocation, row.default_location_id)
        assert stock_location is not None
        assert stock_location.code == "LEGACY-OK"
