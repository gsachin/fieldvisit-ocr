"""R-04 phase 1: new writes are FK-only and reads derive the display code."""

from __future__ import annotations

import uuid

from sqlalchemy import select

from app.db.models import InventoryTransaction, Material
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
        assert material_row.default_stock_location is None
        txn_row = db.get(InventoryTransaction, uuid.UUID(txn.json()["id"]))
        assert txn_row is not None
        assert txn_row.location_id is not None
        assert txn_row.stock_location is None


def test_legacy_string_still_renders_for_historical_rows(
    client, headers, mobile_user, grant_role
):
    factory = client.app.state.session_factory
    with factory() as db:
        db.add(
            Material(
                code="LEGACY-M1",
                name="Legacy part",
                unit="pcs",
                default_stock_location="OLD-STORE",
            )
        )
        db.commit()

    response = client.get(
        "/v1/materials", params={"q": "LEGACY-M1"}, headers=headers
    )
    assert response.status_code == 200, response.text
    items = response.json()["items"]
    assert len(items) == 1
    assert items[0]["default_stock_location"] == "OLD-STORE"
    assert items[0]["default_location_id"] is None
