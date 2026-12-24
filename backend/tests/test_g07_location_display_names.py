"""G07 / MDA-006: stock-location payloads include linked display names.

The dashboard table renders people and stores by name/code instead of raw
UUIDs, so user_name and warehouse_location_code/name are part of the additive
StockLocationOut contract.
"""

from __future__ import annotations

from sqlalchemy import select

from app.db.models import User
from tests.conftest import ADMIN_PHONE, MOBILE_PHONE, SERVICE_KEY

ADMIN_HEADERS = {
    "X-Service-Key": SERVICE_KEY,
    "X-Actor-Phone": ADMIN_PHONE,
}


def _post(client, key: str, **overrides):
    body = {"code": f"G07N-{key}", "name": key, "kind": "stores", **overrides}
    response = client.post(
        "/v1/stock-locations",
        json=body,
        headers={**ADMIN_HEADERS, "Idempotency-Key": key},
    )
    assert response.status_code == 201, response.text
    return response.json()


def _seed_actor(client, register_user, grant_role, key: str) -> str:
    register_user(phone=ADMIN_PHONE, name="G07 Names Admin", key=key)
    grant_role(ADMIN_PHONE, "inventory_user")
    factory = client.app.state.session_factory
    with factory() as db:
        mobile = db.scalar(select(User).where(User.phone == MOBILE_PHONE))
        assert mobile is not None
        return str(mobile.id)


def test_location_list_includes_linked_user_and_warehouse_names(
    client, mobile_user, register_user, grant_role
):
    engineer_id = _seed_actor(client, register_user, grant_role, "g07n-admin-1")
    store = _post(client, "store", name="Central Store")
    engineer = _post(
        client, "engineer", name="Engineer Kit", kind="engineer", user_id=engineer_id
    )
    van = _post(
        client,
        "van",
        name="North Van",
        kind="van",
        warehouse_location_id=store["id"],
    )

    listed = client.get("/v1/stock-locations", headers=ADMIN_HEADERS)
    assert listed.status_code == 200, listed.text
    by_id = {item["id"]: item for item in listed.json()["items"]}

    assert by_id[engineer["id"]]["user_name"] == "Field User"
    assert by_id[engineer["id"]]["warehouse_location_code"] is None
    assert by_id[engineer["id"]]["warehouse_location_name"] is None
    assert by_id[van["id"]]["user_name"] is None
    assert by_id[van["id"]]["warehouse_location_code"] == store["code"]
    assert by_id[van["id"]]["warehouse_location_name"] == "Central Store"
    assert by_id[store["id"]]["user_name"] is None
    assert by_id[store["id"]]["warehouse_location_code"] is None


def test_location_create_and_update_return_linked_display_names(
    client, mobile_user, register_user, grant_role
):
    engineer_id = _seed_actor(client, register_user, grant_role, "g07n-admin-2")
    store = _post(client, "store-a", name="Store A")
    store_b = _post(client, "store-b", name="Store B")

    engineer = _post(
        client, "eng", name="Tech Kit", kind="engineer", user_id=engineer_id
    )
    assert engineer["user_name"] == "Field User"
    assert engineer["warehouse_location_code"] is None

    van = _post(
        client,
        "van-a",
        name="Van A",
        kind="van",
        warehouse_location_id=store["id"],
    )
    assert van["user_name"] is None
    assert van["warehouse_location_code"] == "G07N-store-a"
    assert van["warehouse_location_name"] == "Store A"

    # Renaming the linked store is reflected by the location payloads.
    renamed = client.patch(
        f"/v1/stock-locations/{store['id']}",
        json={"name": "Store A Renamed"},
        headers={**ADMIN_HEADERS, "Idempotency-Key": "g07n-rename"},
    )
    assert renamed.status_code == 200, renamed.text

    # Re-linking the van to Store B updates the returned warehouse fields.
    moved = client.patch(
        f"/v1/stock-locations/{van['id']}",
        json={"warehouse_location_id": store_b["id"]},
        headers={**ADMIN_HEADERS, "Idempotency-Key": "g07n-move"},
    )
    assert moved.status_code == 200, moved.text
    assert moved.json()["warehouse_location_code"] == "G07N-store-b"
    assert moved.json()["warehouse_location_name"] == "Store B"

    listed = client.get("/v1/stock-locations", headers=ADMIN_HEADERS)
    assert listed.status_code == 200, listed.text
    by_id = {item["id"]: item for item in listed.json()["items"]}
    assert by_id[van["id"]]["warehouse_location_name"] == "Store B"
    assert by_id[engineer["id"]]["user_name"] == "Field User"
